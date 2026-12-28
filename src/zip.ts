/**
 * Reads single files out of a ZIP without loading the rest. A full Instagram export can be gigabytes of
 * photos, so only the index at the end and the few files asked for are ever read.
 */
export class ZipError extends Error {}

const u64 = (v: DataView, at: number) => Number(v.getBigUint64(at, true));
const view = async (file: Blob, from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer());

export const isZip = async (file: Blob) => {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return head[0] === 0x50 && head[1] === 0x4b && (head[2] === 3 || head[2] === 5);
};

export async function readZip(file: Blob, want: (path: string) => boolean): Promise<{ paths: string[]; files: { path: string; text: string }[] }> {
  const tailAt = Math.max(0, file.size - 65_557);
  const tail = await view(file, tailAt, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new ZipError("no index: the download is probably unfinished");

  let size = tail.getUint32(end + 12, true), at = tail.getUint32(end + 16, true);
  if (at === 0xffffffff || size === 0xffffffff) { // over 4 GB
    if (end < 20 || tail.getUint32(end - 20, true) !== 0x07064b50) throw new ZipError("bad large index");
    const rec = await view(file, u64(tail, end - 12), u64(tail, end - 12) + 56);
    size = u64(rec, 40); at = u64(rec, 48);
  }

  const dir = await view(file, at, at + size), paths: string[] = [], hits: { path: string; method: number; packed: number; local: number }[] = [];
  for (let p = 0; p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50;) {
    const nameLen = dir.getUint16(p + 28, true), extraLen = dir.getUint16(p + 30, true);
    const path = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLen));
    paths.push(path);
    if (want(path)) {
      if (dir.getUint16(p + 8, true) & 1) throw new ZipError("password protected");
      let packed = dir.getUint32(p + 20, true), local = dir.getUint32(p + 42, true);
      for (let x = p + 46 + nameLen, stop = x + extraLen; x + 4 <= stop; x += 4 + dir.getUint16(x + 2, true)) {
        if (dir.getUint16(x, true) !== 1) continue;
        let q = x + 4;
        if (dir.getUint32(p + 24, true) === 0xffffffff) q += 8;
        if (packed === 0xffffffff) { packed = u64(dir, q); q += 8; }
        if (local === 0xffffffff) local = u64(dir, q);
        break;
      }
      hits.push({ path, method: dir.getUint16(p + 10, true), packed, local });
    }
    p += 46 + nameLen + extraLen + dir.getUint16(p + 32, true);
  }

  const files = await Promise.all(hits.map(async ({ path, method, packed, local }) => {
    const head = await view(file, local, local + 30);
    if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) throw new ZipError("damaged");
    const from = local + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    const body = file.slice(from, from + packed);
    if (method !== 0 && method !== 8) throw new ZipError("unknown compression");
    try {
      return { path, text: method === 0 ? await body.text() : await new Response(body.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() };
    } catch { throw new ZipError("damaged"); }
  }));
  return { paths, files };
}
