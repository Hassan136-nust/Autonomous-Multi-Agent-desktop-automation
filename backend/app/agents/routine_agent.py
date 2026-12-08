"""Infer file organization preferences from operator-approved examples."""
import re
from pathlib import PurePosixPath


def keywords(name):
    return {
        word.rstrip("s")
        for word in re.findall(r"[a-z]{3,}", name.casefold())
        if len(word.rstrip("s")) >= 3
    }


def pattern(step):
    source, target = PurePosixPath(step["source"]), PurePosixPath(step["target"])
    if source.parent != target.parent and source.name == target.name:
        return "move", str(target.parent)
    if source.parent == target.parent and target.name.endswith(source.name):
        prefix = target.name[:-len(source.name)]
        if prefix:
            return "rename", prefix
    return None


def suggest(files, examples, feedback=()):
    """Prefer matching filename words. Broader extension rules need two examples."""
    proposals = []
    unmatched = 0
    learned_sources = {example["source"] for example in feedback}
    training = [*(e for e in examples if e["source"] not in learned_sources), *feedback]
    for path in sorted(files, key=str.casefold):
        source = PurePosixPath(path)
        matches = {3: [], 2: [], 1: []}
        example_words = []
        for example in training:
            original = PurePosixPath(example["source"])
            rule = pattern(example)
            if not rule or original.parent != source.parent or original.suffix.lower() != source.suffix.lower():
                continue
            if original.stem.casefold() == source.stem.casefold() or keywords(original.stem) & keywords(source.stem):
                matches[3 if example["source"] in learned_sources else 2].append(rule)
            matches[1].append(rule)
            example_words.append(keywords(original.stem))
        broad_match = len(example_words) >= 2 and not set.intersection(*example_words)
        evidence = matches[3] or matches[2] or (matches[1] if broad_match else [])
        if not evidence or len(set(evidence)) != 1:
            unmatched += 1
            continue
        action, destination = evidence[0]
        if action == "rename" and source.name.casefold().startswith(destination.casefold()):
            continue
        target = PurePosixPath(destination, source.name) if action == "move" else source.with_name(destination + source.name)
        if str(target) != path:
            reason = "Saved correction" if matches[3] else "Similar filename" if matches[2] else "Repeated file-type pattern"
            proposals.append({"action":action, "source":path, "target":str(target), "evidence":f"{reason} · {len(evidence)} example(s)"})
    return proposals, unmatched
