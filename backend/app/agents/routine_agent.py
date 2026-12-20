"""Explainable file rules inferred from operator-approved examples. No file contents required."""
import re
from collections import defaultdict
from pathlib import PurePosixPath as Path


def keywords(name):
    split = re.sub(r"([a-z])([A-Z])", r"\1 \2", name)
    return {w.removesuffix("s") for w in re.findall(r"[^\W\d_]{3,}", split.casefold())
            if len(w.removesuffix("s")) >= 3}


def pattern(step):
    """Keep the source stem variable and learn its surrounding text and folder."""
    source, target = Path(step["source"]), Path(step["target"])
    if source.suffix != target.suffix or target.stem.count(source.stem) != 1:
        return None
    prefix, _, suffix = target.stem.partition(source.stem)
    if source == target:
        return None
    action = "copy" if step["action"] == "copy" else (
        "rename" if source.parent == target.parent else "move"
    )
    return action, str(target.parent), prefix, suffix


def can_automate(rule, parent, extension, common_words, count):
    """Only authorize reversible, unambiguous transformations with repeated evidence."""
    if not rule or not extension or not common_words or count < 2:
        return False
    action, folder, prefix, suffix = rule
    same_folder = str(parent).casefold() == folder.casefold()
    if action == "rename":
        return same_folder and bool(prefix or suffix)
    return action in {"move", "copy"} and not same_folder


def suggest(files, examples, feedback=()):
    """Prefer exact examples, then specific shared words. Abstain on conflicting rules."""
    groups = defaultdict(list)
    corrections = {e["source"].casefold() for e in feedback}
    for e in [*(x for x in examples if x["source"].casefold() not in corrections), *feedback]:
        path = Path(e["source"])
        groups[path.parent, path.suffix.casefold()].append(
            (path, pattern(e), keywords(path.stem), path.as_posix().casefold() in corrections)
        )
    proposals, skipped = [], []
    for name in sorted(files, key=str.casefold):
        source = Path(name)
        pool = groups[source.parent, source.suffix.casefold()]
        words = keywords(source.stem)
        matches = defaultdict(list)
        for original, rule, tokens, corrected in pool:
            overlap = tokens & words
            if original == source or overlap:
                rank = (original == source, corrected, len(overlap))
                matches[rank].append((original, rule, overlap))
        if matches:
            exact, corrected, _ = rank = max(matches)
            best = matches[rank]
            reason = "Saved correction" if corrected else "Exact example" if exact else "Shared filename"
        elif len({p for p, *_ in pool}) >= 2 and not set.intersection(*(r[2] for r in pool)):
            best = [(p, rule, set()) for p, rule, _, _ in pool]
            reason = "Repeated file type"
        else:
            skipped.append({"path": name, "reason": "No matching example"})
            continue

        rules = {r for _, r, _ in best}
        if len(rules) != 1 or None in rules:
            message = "Conflicting examples" if len(rules) > 1 else "Use exact replay for this name"
            skipped.append({"path": name, "reason": message})
            continue
        action, folder, prefix, suffix = rules.pop()
        stem = source.stem.casefold()
        if (prefix and stem.startswith(prefix.casefold())) or (suffix and stem.endswith(suffix.casefold())):
            skipped.append({"path": name, "reason": "Already named this way"})
            continue
        target = Path(folder, prefix + source.stem + suffix + source.suffix)
        tokens = sorted(set.union(*(m[2] for m in best)))
        support = {p for p, r, *_ in pool if r == (action, folder, prefix, suffix)}
        common = set.intersection(*(r[2] for r in pool))
        automatic = (
            len(support) == len(pool) and common <= words
            and can_automate((action, folder, prefix, suffix), source.parent,
                             source.suffix, common, len(support))
        )
        proposals.append({
            "support": len(support), "compared": len(pool), "automatic": automatic,
            "action": action, "source": name, "target": str(target),
            "evidence": reason + (" · " + ", ".join(tokens) if tokens else ""),
            "examples": [str(p) for p, _, _ in best[:3]],
        })
    return proposals, skipped
