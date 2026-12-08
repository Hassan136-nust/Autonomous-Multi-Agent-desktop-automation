"""Run a small, explicitly supported class of Python regression cases in a child process."""
import ast
import asyncio
import json
import operator
import subprocess
import sys
from pathlib import Path


OPS = {ast.Lt: operator.lt, ast.LtE: operator.le, ast.Gt: operator.gt,
       ast.GtE: operator.ge, ast.Eq: operator.eq, ast.NotEq: operator.ne}


def predicate(source, name):
    functions = [f for f in ast.parse(source).body if isinstance(f, ast.FunctionDef) and f.name == name]
    if len(functions) != 1:
        raise ValueError("Choose a top-level function present in both revisions.")
    fn = functions[0]
    args = fn.args
    body = fn.body[1:] if ast.get_docstring(fn) is not None else fn.body
    if (fn.decorator_list or len(args.args) != 1 or args.posonlyargs or args.kwonlyargs or args.vararg
            or args.kwarg or len(body) != 1 or not isinstance(body[0], ast.Return)):
        raise ValueError("The isolated checker supports one integer argument and a single return comparison.")
    expr = body[0].value
    if not isinstance(expr, ast.Compare) or len(expr.ops) != 1 or type(expr.ops[0]) not in OPS:
        raise ValueError("Use a function that returns a numeric comparison.")
    def operand(node):
        if isinstance(node, ast.Name) and node.id == args.args[0].arg:
            return lambda x: x
        if isinstance(node, ast.Constant) and type(node.value) is int:
            return lambda x: node.value
        raise ValueError("Only the argument and integer constants are supported.")
    left, right = operand(expr.left), operand(expr.comparators[0])
    return lambda x: OPS[type(expr.ops[0])](left(x), right(x))


def evaluate(before, after, function, cases):
    old, new = predicate(before, function), predicate(after, function)
    rows = [{**c, "before":old(c["input"]), "after":new(c["input"])} for c in cases]
    verified = all(r["after"] == r["expected"] for r in rows) and any(r["before"] != r["expected"] for r in rows)
    return {"cases":rows, "verified":verified}


async def run_cases(before, after, function, cases):
    try:
        proc = await asyncio.to_thread(subprocess.run,
            [sys.executable, "-I", "-S", str(Path(__file__).resolve())],
            input=json.dumps([before, after, function, cases]).encode(),
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=5)
    except subprocess.TimeoutExpired:
        raise ValueError("The isolated regression check timed out.")
    if proc.returncode:
        raise ValueError("The isolated checker could not read this function.")
    result = json.loads(proc.stdout)
    if "error" in result:
        raise ValueError(result["error"])
    return result


if __name__ == "__main__":
    try:
        print(json.dumps(evaluate(*json.load(sys.stdin))))
    except (ValueError, SyntaxError, RecursionError) as exc:
        print(json.dumps({"error":str(exc)}))
