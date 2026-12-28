import { build } from "../build.ts";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compare, fromHtml, fromJson, listKind, readExport, type Upload } from "../src/lists.ts";
import { example } from "../src/example.ts";
import { BEATS, CHAPTERS } from "../src/beats.ts";

const T = 1_700_000_000, names = (l: { name: string }[]) => l.map((p) => p.name).sort();
const follower = (n: string) => ({ title: "", media_list_data: [], string_list_data: [{ href: `https://www.instagram.com/${n}`, value: n, timestamp: T }] });
const followingNew = (n: string) => ({ title: n, string_list_data: [{ href: `https://www.instagram.com/_u/${n}`, timestamp: T }] });
const followingOld = (n: string) => ({ title: "", media_list_data: [], string_list_data: [{ href: `https://www.instagram.com/${n}`, value: n, timestamp: T }] });
const J = JSON.stringify;
const problem = (u: Upload[]) => readExport(u).then(() => "none", (e) => e.problem ?? String(e));
const up = (path: string, body: string): Upload => ({ path, blob: new Blob([body]) });

let dir: string;
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), "moots-")); });
afterAll(() => rm(dir, { recursive: true, force: true }));
/** Made by a real zip tool, not by our own code. */
async function zip(files: Record<string, string | Uint8Array>, how: "deflate" | "store" = "deflate"): Promise<Upload> {
  const id = crypto.randomUUID(), root = join(dir, id);
  for (const [p, body] of Object.entries(files)) await Bun.write(join(root, p), body);
  await Bun.$`bsdtar --format zip --options zip:compression=${how} -cf ${dir}/${id}.zip ${Object.keys(files)}`.cwd(root).quiet();
  return { path: "instagram-me-2026-12-28.zip", blob: Bun.file(`${dir}/${id}.zip`) };
}
const AT = "connections/followers_and_following/";

describe("reading Instagram's layouts", () => {
  test("2026 following.json, username in title", () => expect(names(fromJson(J({ relationships_following: [followingNew("a.b"), followingNew("c_d")] })))).toEqual(["a.b", "c_d"]));
  test("older following.json, username in value", () => expect(names(fromJson(J({ relationships_following: [followingOld("a.b")] })))).toEqual(["a.b"]));
  test("followers, a bare array", () => expect(fromJson(J([follower("Me.2")]))).toEqual([{ name: "me.2", at: T * 1000 }]));
  test("username only in the link", () => expect(names(fromJson(J([{ title: "", string_list_data: [{ href: "https://www.instagram.com/_u/only.link" }] }])))).toEqual(["only.link"]));
  test("a title that isn't a username is skipped for the link", () => expect(names(fromJson(J([{ title: "Your followers!", string_list_data: [{ href: "https://www.instagram.com/real" }] }])))).toEqual(["real"]));
  test("HTML with and without _u, with dates", () => {
    const got = fromHtml(`<div><a target="_blank" href="https://www.instagram.com/_u/one">one</a></div><div>Aug 01, 2023 3:06 pm</div><a href="https://www.instagram.com/two">two</a><a href="https://example.com/three">x</a>`);
    expect(names(got)).toEqual(["one", "two"]); expect(new Date(got[0]!.at!).getFullYear()).toBe(2023); expect(got[1]!.at).toBeNull();
  });
  test("only the two lists are read, not their neighbours", () => {
    for (const p of [`${AT}followers_1.json`, `x/${AT}followers_12.html`, `${AT}following.json`, "followers_1 (1).json", "following(2).json"]) expect(listKind(p)).toBeDefined();
    for (const p of [`${AT}following_hashtags.json`, `${AT}recently_unfollowed_profiles.json`, `${AT}close_friends.json`, "my_followers.json.txt"]) expect(listKind(p)).toBeUndefined();
  });
});

describe("whole exports", () => {
  const followers1 = J([follower("ann"), follower("bob")]), followers2 = J([follower("cat")]);
  const following = J({ relationships_following: ["ann", "cat", "dan", "Eve"].map(followingNew) });
  const want = ["dan", "eve"];
  for (const how of ["deflate", "store"] as const) test(`zip, ${how}, split followers, photos ignored`, async () => {
    const z = await zip({ [`${AT}followers_1.json`]: followers1, [`${AT}followers_2.json`]: followers2, [`${AT}following.json`]: following, [`${AT}following_hashtags.json`]: "{}", "media/a.jpg": crypto.getRandomValues(new Uint8Array(60_000)) }, how);
    const r = await readExport([z]);
    expect(names(r.people)).toEqual(want); expect([r.following, r.followers, r.mutuals]).toEqual([4, 3, 2]);
  });
  test("lists spread over two zips", async () => expect(names((await readExport([await zip({ [`${AT}followers_1.json`]: followers1 }), await zip({ [`${AT}followers_2.json`]: followers2, [`${AT}following.json`]: following })])).people)).toEqual(want));
  test("loose files, as iPhones and Safari unpack them", async () => expect(names((await readExport([up("followers_1.json", followers1), up("followers_2.json", followers2), up("following.json", following)])).people)).toEqual(want));
  test("HTML export", async () => {
    const page = (l: string[]) => l.map((n) => `<a href="https://www.instagram.com/${n}">${n}</a>`).join("");
    expect(names((await readExport([await zip({ [`${AT}followers_1.html`]: page(["ann", "bob", "cat"]), [`${AT}following.html`]: page(["ann", "dan"]) })])).people)).toEqual(["dan"]);
  });
  test("20,000 people in well under a second", async () => {
    const many = Array.from({ length: 20_000 }, (_, i) => `u${i}`), t = performance.now();
    const r = await readExport([up("followers_1.json", J(many.filter((_, i) => i % 2).map(follower))), up("following.json", J({ relationships_following: many.map(followingNew) }))]);
    expect(r.people.length).toBe(10_000); expect(performance.now() - t).toBeLessThan(1000);
  });
  test("every way it can be the wrong file", async () => {
    expect(await problem([up("cat.jpg", "meow")])).toBe("notExport");
    expect(await problem([up("followers_1.json", "not json"), up("following.json", following)])).toBe("notExport");
    expect(await problem([await zip({ "media/a.txt": "x" })])).toBe("noLists");
    expect(await problem([up("following.json", following)])).toBe("noFollowers");
    expect(await problem([up("followers_1.json", followers1)])).toBe("noFollowing");
    expect(await problem([up("followers_1.json", "[]"), up("following.json", following)])).toBe("emptyFollowers");
    const cut = await zip({ [`${AT}followers_1.json`]: followers1, [`${AT}following.json`]: following });
    expect(await problem([{ ...cut, blob: cut.blob.slice(0, cut.blob.size - 60) }])).toBe("badZip");
  });
});

test("an export limited to last year is flagged, an older one isn't", () => {
  const now = T * 1000, day = 86_400_000, p = (d: number) => [{ name: "x", at: now - d * day }];
  expect(compare(p(300), p(364), now).narrow).toBe(true); expect(compare(p(300), p(900), now).narrow).toBe(false);
  expect(compare([{ name: "x", at: null }], [], now).narrow).toBe(false);
});
test("the example has no duplicate people", () => { const e = example(); expect(new Set(names(e.people)).size).toBe(e.people.length); expect(e.following).toBe(212); expect(e.narrow).toBe(false); });

test("the film goes through every step in order, slowly enough to follow", () => {
  expect(CHAPTERS.length).toBe(7);
  for (const [i, c] of CHAPTERS.entries()) { expect(BEATS.slice(c.from, c.to + 1).every((b) => b.ch === i)).toBe(true); expect(BEATS[c.to]!.ms).toBeGreaterThan(2000); }
  for (const [i, b] of BEATS.entries()) if (b.tap) expect(BEATS[i - 1]!.ms).toBeGreaterThanOrEqual(1300); // time to see where it's about to tap
  expect(BEATS.find((b) => b.at === "tick")!.cleared).toBe(4); // clear everything first, then tick the one
  expect(BEATS.find((b) => b.at === "start")).toMatchObject({ only: true, all: true, json: true });
  expect(BEATS.at(-1)).toMatchObject({ result: true });
});

describe("what search engines get", () => {
  const read = async (out: string, f: string) => Bun.file(`${out}/${f}`).text(), one = (s: string, re: RegExp) => s.match(re)?.[1];
  test("with an address: canonical links, sitemap, preview picture, site name", async () => {
    const out = `${await mkdtemp(join(tmpdir(), "moots-seo-"))}/x`; await build(out, { url: "https://example.com/", analytics: "abc123" });
    const home = await read(out, "index.html"), how = await read(out, "download-instagram-followers/index.html"), text = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    expect(one(home, /rel="canonical" href="([^"]+)"/)).toBe("https://example.com/"); expect(one(how, /rel="canonical" href="([^"]+)"/)).toBe("https://example.com/download-instagram-followers/");
    expect(home).toContain("https://example.com/share.png");
    for (const s of [home, how]) { expect(s).toContain(`src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "abc123"}'`); expect(s).toContain("connect-src https://cloudflareinsights.com;"); }
    for (const s of [home, how]) { expect(one(s, /<title>([^<]+)/)!.length).toBeLessThanOrEqual(65); expect(one(s, /name="description" content="([^"]+)"/)!.length).toBeLessThanOrEqual(160); expect(s.match(/<h1/g)!.length).toBe(1); expect(s).not.toContain("noindex"); }
    expect(one(home, /<title>([^<]+)/)).not.toBe(one(how, /<title>([^<]+)/));
    expect(text(home)).toContain("lets you download your followers and following"); for (const s of ["Create an export", "Set the date to All time", "Set the format to JSON", "You have four days"]) expect(text(how)).toContain(s);
    expect(home).toMatch(/<a [^>]*href="\.\/download-instagram-followers\/"/);
    const ld = JSON.parse(one(home, /ld\+json">(.+?)<\/script>/)!); expect(ld["@graph"].map((x: any) => x["@type"])).toEqual(["WebSite", "WebApplication"]); expect(JSON.stringify(ld)).not.toMatch(/aggregateRating|"review"/i);
    for (const f of ["upload/index.html", "list/index.html", "example/index.html", "download-instagram-followers/7/index.html", "404.html"]) expect(await read(out, f)).toContain('content="noindex"');
    const map = await read(out, "sitemap.xml"); expect([...map.matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => m[1])).toEqual(["https://example.com/", "https://example.com/download-instagram-followers/"]);
    expect(await read(out, "robots.txt")).toContain("Sitemap: https://example.com/sitemap.xml");
    await rm(join(out, ".."), { recursive: true });
  });
  test("without an address nothing points to a made-up one", async () => {
    const out = `${await mkdtemp(join(tmpdir(), "moots-seo-"))}/x`; await build(out, { url: "", analytics: "" });
    expect(await read(out, "index.html")).not.toMatch(/canonical|og:image|ld\+json|cloudflare/); expect(await read(out, "index.html")).toContain("connect-src 'none'"); expect(await Bun.file(`${out}/sitemap.xml`).exists()).toBe(false);
    await rm(join(out, ".."), { recursive: true });
  });
});
