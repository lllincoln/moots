/** Turns an Instagram export into "who doesn't follow you back". Runs entirely in the browser. */
import { ZipError, isZip, readZip } from "./zip.ts";

export interface Person { name: string; /** When the follow started, in ms, if the export says. */ at: number | null }
export interface Result {
  at: number; following: number; followers: number; mutuals: number; people: Person[];
  /** Everything in the export is about a year old at most: probably not "All time", so the list may be wrong. */
  narrow: boolean; example?: boolean;
}
export interface Upload { path: string; blob: Blob }
export type Problem = "notExport" | "noLists" | "noFollowers" | "noFollowing" | "emptyFollowers" | "badZip";
export class ExportError extends Error { constructor(readonly problem: Problem) { super(problem); } }

const FILE = /(?:^|\/)(followers|following)(?:_\d+)?(?: ?\(\d+\))?\.(json|html?)$/i;
const NAME = /^[a-z0-9._]{1,30}$/i;
const LINK = /instagram\.com\/(?:_u\/)?([a-z0-9._]{1,30})\/?(?:[?#]|$)/i;
const DAY = 86_400_000;

export const listKind = (path: string) => FILE.exec(path)?.[1]?.toLowerCase() as "followers" | "following" | undefined;

/**
 * Instagram has moved the username around: it was in string_list_data[].value everywhere, and since early 2026
 * following.json has it in `title` instead. Check every place it has been.
 */
function fromEntry(e: any): Person | null {
  const d = Array.isArray(e?.string_list_data) ? e.string_list_data[0] : undefined;
  const name = [d?.value, e?.title, LINK.exec(String(d?.href ?? e?.href ?? ""))?.[1]].find((n) => typeof n === "string" && NAME.test(n));
  if (!name) return null;
  const s = Number(d?.timestamp);
  return { name: name.toLowerCase(), at: s > 0 ? s * 1000 : null };
}

export function fromJson(text: string): Person[] {
  const data = JSON.parse(text.replace(/^\uFEFF/, ""));
  const rows = Array.isArray(data) ? data : Object.values(data ?? {}).find(Array.isArray);
  return ((rows as unknown[]) ?? []).map(fromEntry).filter((p) => p !== null);
}

/** The HTML export is a page of profile links, each followed by a date written out as text. */
export function fromHtml(html: string): Person[] {
  const out: Person[] = [], links = [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>/gi)];
  links.forEach((m, i) => {
    const name = LINK.exec(m[1]!)?.[1];
    if (!name) return;
    const after = html.slice(m.index + m[0].length, links[i + 1]?.index).replace(/<[^>]+>/g, " ");
    const at = Date.parse(/[A-Z][a-z]{2} \d{1,2}, \d{4}/.exec(after)?.[0] ?? "");
    out.push({ name: name.toLowerCase(), at: Number.isNaN(at) ? null : at });
  });
  return out;
}

export function compare(following: Person[], followers: Person[], now = Date.now()): Result {
  const mine = new Map(following.map((p) => [p.name, p])), theirs = new Set(followers.map((p) => p.name));
  const people = [...mine.values()].filter((p) => !theirs.has(p.name));
  const dates = [...following, ...followers].flatMap((p) => p.at ?? []);
  return {
    at: now, following: mine.size, followers: theirs.size, mutuals: mine.size - people.length, people,
    narrow: dates.length > 0 && dates.reduce((a, b) => Math.min(a, b)) > now - 372 * DAY,
  };
}

/** Accepts the ZIP, several ZIPs, the unzipped folder, or just the loose files. */
export async function readExport(uploads: Upload[]): Promise<Result> {
  const found: { path: string; text: string }[] = [];
  let sawZip = false;
  for (const { path, blob } of uploads) {
    if (listKind(path)) found.push({ path, text: await blob.text() });
    else if (await isZip(blob)) {
      sawZip = true;
      try { found.push(...(await readZip(blob, (p) => !!listKind(p))).files); }
      catch (e) { if (e instanceof ZipError) throw new ExportError("badZip"); throw e; }
    }
  }
  if (!found.length) throw new ExportError(sawZip || uploads.length > 3 ? "noLists" : "notExport");

  const lists = { followers: [] as Person[], following: [] as Person[] }, seen = new Set<string>();
  for (const { path, text } of found) {
    const kind = listKind(path)!;
    seen.add(kind);
    try { lists[kind].push(...(/\.json$/i.test(path) ? fromJson(text) : fromHtml(text))); }
    catch { throw new ExportError("notExport"); }
  }
  if (!seen.has("followers")) throw new ExportError("noFollowers");
  if (!seen.has("following")) throw new ExportError("noFollowing");
  // Without followers, everybody would look like they don't follow back. Never show that.
  if (!lists.followers.length && lists.following.length) throw new ExportError("emptyFollowers");
  return compare(lists.following, lists.followers);
}
