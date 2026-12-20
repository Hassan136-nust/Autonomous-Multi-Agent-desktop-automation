"""Rule-based GitHub repair agent. Its tools transform text without executing repository code."""
import ast
import json
import re

from fastapi import HTTPException


def unique_fields(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError("A setting name appears twice.")
        obj[key] = value
    return obj


def merge_settings(current, changes):
    result = current.copy() if isinstance(current, dict) else {}
    for key, value in changes.items():
        if value is None:
            result.pop(key, None)
        elif isinstance(value, dict):
            result[key] = merge_settings(result.get(key), value)
        else:
            result[key] = value
    return result


def settings_change(source, block):
    try:
        original = json.loads(source, object_pairs_hook=unique_fields)
        requested = json.loads(block, object_pairs_hook=unique_fields)
        if not isinstance(original, dict) or not isinstance(requested, dict):
            raise ValueError("The file and requested settings must both be JSON objects.")
        updated = merge_settings(original, requested)
        indent = re.search(r'^([ \t]+)"', source, re.MULTILINE)
        def encode(obj):
            return json.dumps(obj, indent=indent[1] if indent else 2, ensure_ascii=False, allow_nan=False)
        candidate = encode(updated)
        if encode(original) == candidate:
            raise HTTPException(422, "This file already has the requested settings.")
        if "\r\n" in source:
            candidate = candidate.replace("\n", "\r\n")
        if source.endswith("\n"):
            candidate += "\r\n" if source.endswith("\r\n") else "\n"
        if encode(json.loads(candidate)) != encode(updated):
            raise ValueError("The saved settings did not match the requested update.")
        candidate.encode("utf-8")
    except (ValueError, RecursionError) as exc:
        raise HTTPException(422, "Check the JSON in the file and the issue. " + str(exc))
    def describe(changes, parent=""):
        for key, value in changes.items():
            name = f"{parent}.{key}" if parent else key
            if isinstance(value, dict) and value:
                yield from describe(value, name)
            elif value is None:
                yield f"Remove {name} if present."
            elif isinstance(value, dict):
                yield f"Ensure {name} is a settings group."
            else:
                yield f"Set {name} to {json.dumps(value, ensure_ascii=False)}."
    summary = " ".join(describe(requested))
    return candidate, summary, "The updated file matches the requested settings and parses as JSON."


def shared_collection_fix(source, path):
    """Handle unannotated parameters directly mutated in a top-level function."""
    lines = source.splitlines(keepends=True)
    for fn in ast.parse(source).body:
        if not isinstance(fn, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        body = fn.body[1:] if ast.get_docstring(fn, clean=False) is not None else fn.body
        if not body or body[0].lineno <= fn.lineno:
            continue
        params = fn.args.posonlyargs + fn.args.args
        defaults = list(zip(reversed(params), reversed(fn.args.defaults)))
        defaults.extend(zip(fn.args.kwonlyargs, fn.args.kw_defaults))
        for param, default in defaults:
            if param.annotation or not isinstance(default, (ast.Dict, ast.List)):
                continue
            literal = ast.get_source_segment(source, default)
            if literal not in ("[]", "{}"):
                continue
            name = param.arg
            mutated = any(
                isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Call)
                and isinstance(method := stmt.value.func, ast.Attribute)
                and isinstance(method.value, ast.Name) and method.value.id == name
                and method.attr in ("append", "extend", "update", "setdefault")
                for stmt in body
            )
            if not mutated:
                continue
            start = body[0]
            first_line = min([start.lineno] + [d.lineno for d in getattr(start, "decorator_list", [])])
            insertion = first_line - 1
            if insertion <= default.end_lineno - 1:
                continue
            line = lines[default.lineno - 1].encode()
            adjusted = lines.copy()
            adjusted[default.lineno - 1] = (line[:default.col_offset] + b"None" + line[default.end_col_offset:]).decode()
            indent = re.match(r"[ \t]*", lines[insertion])[0]
            newline = "\r\n" if "\r\n" in source else "\n"
            unit = "\t" if "\t" in indent else "    "
            adjusted.insert(insertion, f"{indent}if {name} is None:{newline}{indent}{unit}{name} = {literal}{newline}")
            candidate = "".join(adjusted)
            compile(candidate, path, "exec")
            return candidate, (f"{fn.name} can reuse data from an earlier call. Give each call a fresh "
                               f"{'list' if literal == '[]' else 'dictionary'} when {name} is omitted or None. "
                               "Passing in an existing collection still uses that collection."), "Python compilation passed"
    return None


def repair(source, path, issue_body=""):
    if re.search(r"^```(?:orbii|huntr|orrery)-settings\b", issue_body, re.MULTILINE):
        blocks = re.findall(r"^```(?:orbii|huntr|orrery)-settings[ \t]*\r?\n(.*?)^```[ \t]*\r?$", issue_body, re.MULTILINE | re.DOTALL)
        if len(blocks) != 1 or not path.endswith(".json"):
            raise HTTPException(422, "Use one complete orbii-settings block in the issue and choose a JSON file.")
        return settings_change(source, blocks[0])
    if path.endswith(".json"):
        try:
            json.loads(source)
        except json.JSONDecodeError:
            candidate = re.sub(r'("(?:\\.|[^"\\])*")|,(\s*[}\]])', lambda m: m[1] or m[2], source)
            try:
                json.loads(candidate)
            except ValueError:
                raise HTTPException(422, "This JSON error needs a manual fix.")
            return candidate, "An extra comma stops this file from loading. Remove trailing commas so the app can read its settings.", "JSON validation passed"
    elif path.endswith(".py"):
        try:
            compile(source, path, "exec")
        except SyntaxError as err:
            if err.msg == "expected ':'" and err.lineno:
                lines = source.splitlines(keepends=True)
                i = err.lineno - 1
                line = lines[i].rstrip("\r\n")
                lines[i] = line + ":" + lines[i][len(line):]
                candidate = "".join(lines)
                try:
                    compile(candidate, path, "exec")
                except SyntaxError:
                    raise HTTPException(422, "This Python error needs a manual fix.")
                return candidate, f"Line {err.lineno} needs a colon before its block. Add it so Python can read the file.", "Python compilation passed"
        else:
            fix = shared_collection_fix(source, path)
            if fix:
                return fix
    raise HTTPException(422, "No automatic fix found. To change JSON settings, add the settings request shown in the workspace to the issue description.")
