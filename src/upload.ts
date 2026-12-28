import type { Upload } from "./lists.ts";

export const fromInput = (files: FileList): Upload[] => [...files].map((f) => ({ path: f.webkitRelativePath || f.name, blob: f }));

/** Safari on a Mac unzips downloads by itself, so people end up dropping a folder. Walk into it. */
export async function fromDrop(data: DataTransfer): Promise<Upload[]> {
  // Entries must be taken before the first await, the browser empties the list after that.
  const entries = [...data.items].map((i) => i.webkitGetAsEntry?.()).filter((e) => e != null);
  if (!entries.length) return fromInput(data.files);
  const out: Upload[] = [];
  const walk = async (e: FileSystemEntry): Promise<void> => {
    if (e.isFile) { out.push({ path: e.fullPath, blob: await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no)) }); return; }
    const reader = (e as FileSystemDirectoryEntry).createReader();
    for (;;) { // hands out at most 100 at a time
      const some = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
      if (!some.length) return;
      for (const x of some) await walk(x);
    }
  };
  for (const e of entries) await walk(e);
  return out;
}
