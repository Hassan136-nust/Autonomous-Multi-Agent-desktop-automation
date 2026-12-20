"""Local tray watcher. The user selects and confirms one scoped file rule."""
import json
import os
import re
from pathlib import Path
from threading import Event

MAX_BYTES = 32 * 1024 * 1024
EXCLUDED = re.compile(r"(?:^|[._-])(?:env|venv|secrets?|credentials?|tokens?|private[_-]?key|service[_-]?account)(?:[._-]|$)", re.I)


def checked(folder, relative):
    current = folder
    if relative == ".":
        return current
    for name in relative.split("/"):
        if (not name or name.startswith(".") or name.endswith((" ", ".")) or
                re.search(r'[<>:"|?*\\\x00-\x1f]', name) or EXCLUDED.search(name)):
            raise ValueError("Invalid folder in rule.")
        current = current / name
        if (current.is_symlink() or getattr(current, "is_junction", lambda: False)()
                or not current.is_dir() or not current.resolve().is_relative_to(folder)):
            raise ValueError("Choose existing folders without links.")
    return current


class Watch:
    def __init__(self, folder, policy):
        self.root = Path(folder).resolve(strict=True)
        self.action, self.dest, self.prefix, self.suffix = policy["rule"]
        self.src = policy["folder"]
        self.ext = policy["extension"]
        self.words = set(policy["words"])
        if (self.action not in {"copy", "move", "rename"} or policy["count"] < 2 or not self.words
                or not all(re.fullmatch(r"[\w .()-]{0,128}", part) for part in (self.prefix, self.suffix))
                or self.prefix.startswith(".")
                or not all(w.isalpha() and len(w) >= 3 for w in self.words)
                or self.ext not in {".txt",".pdf",".md",".csv",".jpg",".jpeg",".png",".docx",".xlsx",".pptx"}):
            raise ValueError("Choose an eligible document or image rule.")
        same = checked(self.root, self.src).samefile(checked(self.root, self.dest))
        if self.action == "rename":
            if not same or not (self.prefix or self.suffix):
                raise ValueError("Renames need a prefix or suffix in the same folder.")
        elif same:
            raise ValueError("Choose different folders.")
        self.known = set(self.files())
        self.previous = {}

    def files(self):
        result = {}
        for file in checked(self.root, self.src).iterdir():
            if (file.name.startswith(".") or file.suffix.casefold() != self.ext or
                    EXCLUDED.search(file.name) or file.is_symlink() or not file.is_file()):
                continue
            stem = file.stem.casefold()
            if ((self.prefix and stem.startswith(self.prefix.casefold())) or
                    (self.suffix and stem.endswith(self.suffix.casefold()))):
                continue
            split = re.sub(r"([a-z])([A-Z])", r"\1 \2", file.stem)
            words = {w.removesuffix("s") for w in re.findall(r"[^\W\d_]{3,}", split.casefold())}
            stat = file.stat()
            if self.words <= words and stat.st_size <= MAX_BYTES and stat.st_nlink == 1:
                result[file] = (stat.st_size, stat.st_mtime_ns)
        return result

    def tick(self, stop):
        files = self.files()
        self.known.intersection_update(files)
        for source, stamp in files.items():
            if stop.is_set():
                break
            if source in self.known or self.previous.get(source) != stamp:
                continue
            name = self.prefix + source.stem + self.suffix + source.suffix
            if (EXCLUDED.search(name) or len(name) > 255 or
                    re.fullmatch(r"(?i:con|aux|prn|nul|com[1-9]|lpt[1-9])", name.split(".")[0])):
                continue
            dest = checked(self.root, self.dest) / name
            with source.open("rb") as stream:
                data = stream.read(MAX_BYTES + 1)
            if len(data) != stamp[0] or source.stat().st_mtime_ns != stamp[1]:
                continue
            try:
                if stop.is_set():
                    break
                if self.action == "copy":
                    with dest.open("xb") as out:
                        out.write(data)
                else:
                    # Windows rename fails if a target exists. Never replace another file.
                    if source.is_symlink() or source.read_bytes() != data:
                        continue
                    if os.name == "nt":
                        source.rename(dest)
                    else:
                        os.link(source, dest, follow_symlinks=False)
                        if not source.samefile(dest) or dest.read_bytes() != data:
                            raise OSError("Verification failed. Check " + dest.name)
                        source.unlink()
            except FileExistsError:
                self.known.add(source)
                yield "Already exists · " + dest.name
                continue
            if dest.read_bytes() != data:
                raise OSError("File verification failed. Check " + dest.name)
            if self.action == "copy":
                self.known.add(source)
            yield "Verified " + self.action + " · " + dest.name
        self.previous = files


def launch(stop, notify):
    import tkinter as tk
    from tkinter import filedialog, messagebox
    ui = tk.Tk()
    ui.withdraw()
    try:
        name = filedialog.askopenfilename(title="Select your Pip rule", filetypes=[("Pip rule","*.json")])
        if not name:
            return
        if Path(name).stat().st_size > 8192:
            raise ValueError("Invalid rule size.")
        policy = json.loads(Path(name).read_text(encoding="utf8"))
        folder = filedialog.askdirectory(title="Choose the working folder")
        if not folder:
            return
        watch = Watch(folder, policy)
        effect = "Originals stay in place." if watch.action == "copy" else "The original path will change. No browser undo."
        prompt = (f"{watch.action.title()} new {watch.ext} files matching all words {', '.join(sorted(watch.words))}?\n"
                  f"From {watch.root / watch.src}\nTo {watch.root / watch.dest} / {watch.prefix}{{name}}{watch.suffix}{watch.ext}\n"
                  f"Up to 32 MiB each. {effect} Stop from the tray. "
                  "This local rule stays active independently of browser edits or logout.")
        if not messagebox.askyesno("Enable Pip watch?", prompt):
            return
        notify("Pip is watching " + folder)
        while not stop.wait(3):
            for message in watch.tick(stop):
                notify(message)
    except Exception as exc:
        messagebox.showerror("Pip watch stopped", str(exc))
    finally:
        ui.destroy()
