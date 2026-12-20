/** Browser-owned handles keep local file bytes out of the API and database. */
type Writer = {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
};
type LocalFile = {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<Writer>;
};
export type Folder = {
  kind: "directory";
  name: string;
  values(): AsyncIterable<LocalFile | Folder>;
  getDirectoryHandle(
    name: string,
    options?: { create: boolean },
  ): Promise<Folder>;
  getFileHandle(
    name: string,
    options?: { create: boolean },
  ): Promise<LocalFile>;
  removeEntry(name: string): Promise<void>;
};
export type FileStamp = { path: string; digest: string };
export type Step = {
  action: "copy" | "move" | "rename";
  source: string;
  target: string;
};
export type Planned = Step & {
  digest: string | null;
  reason: string;
  evidence?: string;
  examples?: string[];
  support?: number;
  compared?: number;
  automatic?: boolean;
};

const excluded =
  /(?:^|[._-])(?:env|venv|secrets?|credentials?|tokens?|private[_-]?key|service[_-]?account)(?:[._-]|$)|\.(?:pem|p12|pfx|key)$/i;
function allowed(part: string) {
  return (
    !!part &&
    !part.startsWith(".") &&
    !/[. ]$/.test(part) &&
    !/[<>?"|*]/.test(part) &&
    !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(part) &&
    !/[\\/:]/.test(part) &&
    !excluded.test(part) &&
    !["node_modules", "__pycache__"].includes(part)
  );
}
export async function pickFolder(): Promise<Folder> {
  if (window.self !== window.top)
    throw new Error(
      "Open Desktop Routines in a browser tab to grant access to a local folder.",
    );
  const picker = (
    window as Window & {
      showDirectoryPicker?: (options: object) => Promise<Folder>;
    }
  ).showDirectoryPicker;
  if (!picker)
    throw new Error(
      "Open this workspace in desktop Edge or Chrome to choose a local folder.",
    );
  const folder = await picker.call(window, {
    mode: "readwrite",
    id: "orrery-routine",
  });
  if (!allowed(folder.name))
    throw new Error(
      "Choose a project folder outside hidden or credential directories.",
    );
  return folder;
}
async function digest(file: File) {
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function snapshot(
  root: Folder,
  progress?: (path: string, count: number) => void,
): Promise<FileStamp[]> {
  const files: FileStamp[] = [];
  let total = 0;
  async function visit(folder: Folder, prefix: string) {
    for await (const handle of folder.values()) {
      if (!allowed(handle.name)) continue;
      const path = prefix + handle.name;
      if (path.length > 512)
        throw new Error("Choose a folder with shorter paths.");
      if (handle.kind === "directory") {
        await visit(handle, path + "/");
        continue;
      }
      const file = await handle.getFile();
      total += file.size;
      if (
        files.length >= 500 ||
        file.size > 32 * 1024 * 1024 ||
        total > 128 * 1024 * 1024
      )
        throw new Error(
          "Choose a smaller folder (500 files, 32 MiB per file, 128 MiB total).",
        );
      files.push({ path, digest: await digest(file) });
      progress?.(path, files.length);
    }
  }
  await visit(root, "");
  return files;
}
async function parent(root: Folder, path: string, create = false) {
  const parts = path.split("/");
  if (!parts.every(allowed))
    throw new Error("This path is excluded from routines.");
  const name = parts.pop()!;
  let dir = root;
  for (const part of parts)
    dir = await dir.getDirectoryHandle(part, { create });
  return { dir, name };
}
export async function applyStep(
  root: Folder,
  step: Planned,
  phase?: (label: string) => void,
) {
  if (!step.digest || step.reason)
    throw new Error("Preview the routine again.");
  const src = await parent(root, step.source);
  const original = await src.dir.getFileHandle(src.name);
  const file = await original.getFile();
  if ((await digest(file)) !== step.digest)
    throw new Error("Source changed: " + step.source);
  const dest = await parent(root, step.target, true);
  try {
    await dest.dir.getFileHandle(dest.name);
    throw new Error("Destination already exists: " + step.target);
  } catch (e) {
    if (!(e instanceof DOMException && e.name === "NotFoundError")) throw e;
  }
  phase?.("Writing copy");
  const target = await dest.dir.getFileHandle(dest.name, { create: true });
  const writer = await target.createWritable();
  try {
    await writer.write(file);
    await writer.close();
  } catch (e) {
    await writer.abort().catch(() => {});
    throw e;
  }
  phase?.("Verifying copy");
  if ((await digest(await target.getFile())) !== step.digest)
    throw new Error("Copy verification failed: " + step.target);
  if (step.action !== "copy") {
    if (
      (await digest(
        await (await src.dir.getFileHandle(src.name)).getFile(),
      )) !== step.digest
    )
      throw new Error("Source changed after copying. Both files were kept.");
    const latest = await dest.dir.getFileHandle(dest.name);
    if ((await digest(await latest.getFile())) !== step.digest)
      throw new Error("Destination changed. Original file kept.");
    await src.dir.removeEntry(src.name);
  }
}

// Only undo a verified operation in the same open folder. A modified or missing
// original must never cause us to delete the user's remaining copy.
export async function undoStep(root: Folder, step: Planned) {
  if (step.action !== "copy") {
    await applyStep(root, {
      ...step,
      source: step.target,
      target: step.source,
    });
    return;
  }
  for (const path of [step.source, step.target]) {
    const { dir, name } = await parent(root, path);
    const handle = await dir.getFileHandle(name);
    if ((await digest(await handle.getFile())) !== step.digest)
      throw new Error("File changed. Kept both copies of " + step.source);
  }
  const { dir, name } = await parent(root, step.target);
  await dir.removeEntry(name);
}
