/** Drives the built site in real Chromium and Firefox. Every request the page makes is counted. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { answer, build } from "../build.ts";
import { BEATS, CHAPTERS } from "../src/beats.ts";

const tmp = await mkdtemp(join(tmpdir(), "moots-e2e-"));
await build(join(tmp, "site")); // its own copy, so a running `bun run dev` is left alone
const dir = "connections/followers_and_following", day = 86_400, now = Math.floor(Date.now() / 1000);
const follower = (n: string, at: number) => ({ title: "", media_list_data: [], string_list_data: [{ href: `https://www.instagram.com/${n}`, value: n, timestamp: at }] });
const followed = (n: string, at: number) => ({ title: n, string_list_data: [{ href: `https://www.instagram.com/_u/${n}`, timestamp: at }] });
async function folder(name: string, followers: string[], following: string[], oldest = 1500) {
  const at = (i: number) => now - (oldest - i) * day, root = join(tmp, name);
  await Bun.write(join(root, dir, "followers_1.json"), JSON.stringify(followers.map((n, i) => follower(n, at(i)))));
  await Bun.write(join(root, dir, "following.json"), JSON.stringify({ relationships_following: following.map((n, i) => followed(n, at(i))) }));
  await Bun.write(join(root, dir, "following_hashtags.json"), "{}"); await Bun.write(join(root, "media/x.jpg"), crypto.getRandomValues(new Uint8Array(30_000)));
  await Bun.$`bsdtar --format zip -cf ${tmp}/${name}.zip connections media`.cwd(root).quiet();
  return `${tmp}/${name}.zip`;
}
const good = await folder("good", ["ann", "bob", "cat"], ["ann", "dan", "eve.x", "cat", "f_f"]);
const narrow = await folder("narrow", ["ann"], ["ann", "dan"], 300), hollow = await folder("hollow", [], ["ann"]);
await Bun.write(join(tmp, "cat.jpg"), "meow");
const WANT = ["dan", "eve.x", "f_f"];

let failed = 0;
function serve() {
  const log: string[] = [];
  const server = Bun.serve({ port: 0, async fetch(r) { log.push(new URL(r.url).pathname); return answer(`${tmp}/site`, r); } });
  return { log, server, url: server.url.href };
}
const click = (p: Page, re: RegExp) => p.evaluate((src) => { const el = [...document.querySelectorAll<HTMLElement>("button, a, .pill")].find((b) => new RegExp(src).test(b.innerText.trim() || b.getAttribute("aria-label") || "")); if (!el) throw new Error(`nothing says ${src}`); el.click(); }, re.source);
const names = (p: Page) => p.evaluate(() => [...document.querySelectorAll(".row:not(.leaving) .who strong")].map((e) => (e as HTMLElement).innerText));
const says = async (p: Page, re: RegExp, ms = 8000) => { const end = Date.now() + ms; let t = ""; while (Date.now() < end) { t = await p.evaluate(() => document.body.innerText); if (re.test(t)) return true; await Bun.sleep(60); } return false; };
const give = async (p: Page, ...files: string[]) => { await (await p.$<"input">('input[type="file"]' as any))!.uploadFile(...files); };

type Check = (name: string, ok: boolean, extra?: unknown) => void;
type Scene = [name: string, run: (p: Page, site: ReturnType<typeof serve>, check: Check, kind: string) => Promise<void>, opts?: { url?: string; only?: string; ua?: string; size?: [number, number] }];
const SCENES: Scene[] = [
  ["read a zip with the internet gone", async (p, site, check) => {
    const before = site.log.length; site.server.stop(true);
    await give(p, good); check("finds the list", await says(p, /people don't follow you back/)); await Bun.sleep(400);
    check("exactly the right people", (await names(p)).sort().join() === WANT.join(), await names(p));
    check("made no requests", site.log.length === before, site.log.slice(before));
  }],
  ["work through the list", async (p, _site, check) => {
    await give(p, good); await says(p, /people don't follow you back/); await Bun.sleep(500);
    check("links go to the right profile, in a new tab", await p.$eval(".row .pill", (a) => a.getAttribute("href") === `https://www.instagram.com/${a.closest(".row")!.querySelector("strong")!.textContent}/` && a.getAttribute("target") === "_blank"));
    const top = (await names(p))[0]!;
    // The link itself would leave the test and open Instagram, so only its own click handler runs.
    await p.evaluate(() => { document.addEventListener("click", (e) => (e.target as Element).closest('a[target="_blank"]') && e.preventDefault(), true); });
    await click(p, /^Open/); check("asks after opening", await says(p, /Unfollowed\?/));
    await click(p, /^Unfollowed\?/); await Bun.sleep(900);
    check("ticked off", !(await names(p)).includes(top) && (await names(p)).length === 2, await names(p));
    await p.click(".star"); await Bun.sleep(900); check("kept one", (await names(p)).length === 1);
    check("counts both", await says(p, /Kept 1/) && await says(p, /Unfollowed 1/));
    await click(p, /^Unfollowed 1/); await Bun.sleep(200); check("shows who was unfollowed", (await names(p)).join() === top);
    await click(p, /^Put back/); await Bun.sleep(900); await click(p, /^To check/); await Bun.sleep(200); check("put back", (await names(p)).includes(top));
    await p.click(".wordmark"); await Bun.sleep(300); await click(p, /^See an example/); await says(p, /made-up/); await Bun.sleep(400); await p.keyboard.press("Escape"); await Bun.sleep(300);
    await click(p, /^Back to my list/); await Bun.sleep(700); check("the example doesn't replace a real list", (await names(p)).includes(top) && await says(p, /Kept 1/), await names(p));
    check("nothing is saved on the device", await p.evaluate(async () => localStorage.length + sessionStorage.length + document.cookie.length + (await indexedDB.databases()).length === 0 && history.state === null));
    await p.reload(); check("a reload forgets the list and says so", await says(p, /Lists aren't saved/) && !(await p.$(".row")));
    check("and that isn't counted as a list", await p.evaluate(() => location.pathname) === "/upload/");
    await give(p, good); await says(p, /people don't follow you back/); await Bun.sleep(300); check("a list has its own address", await p.evaluate(() => location.pathname) === "/list/");
  }],
  ["wrong files get a useful answer", async (p, _s, check) => {
    await give(p, join(tmp, "cat.jpg")); check("not an export", await says(p, /That's not the export/));
    await give(p, hollow); check("empty followers never shows a list", await says(p, /followers list is empty/) && !(await p.$(".row")));
    await give(p, join(tmp, "good", dir, "following.json")); check("missing half", await says(p, /followers file is missing/));
    await give(p, join(tmp, "good", dir, "following.json"), join(tmp, "good", dir, "followers_1.json")); check("loose files work", await says(p, /people don't follow you back/));
    await give(p, narrow); check("warns when the export only covers last year", await says(p, /This list may be wrong/));
  }],
  ["drop an unzipped folder", async (p, _s, check) => {
    const cdp = await p.createCDPSession(), data = { items: [], files: [join(tmp, "good")], dragOperationsMask: 1 };
    for (const type of ["dragEnter", "dragOver"] as const) await cdp.send("Input.dispatchDragEvent", { type, x: 300, y: 300, data });
    check("says drop it", await says(p, /Drop it/)); await cdp.send("Input.dispatchDragEvent", { type: "drop", x: 300, y: 300, data });
    check("reads it", await says(p, /people don't follow you back/)); await Bun.sleep(300); check("right people", (await names(p)).sort().join() === WANT.join());
  }, { only: "chrome" }],
  ["the page can't send data anywhere", async (p, site, check) => {
    const n = site.log.length;
    const got = await p.evaluate(async () => { const t = async (f: () => Promise<unknown>) => { try { await f(); return "sent"; } catch { return "blocked"; } };
      return [await t(() => fetch("/x?fetch")), await t(() => new Promise((ok, no) => { const i = new Image(); i.onload = ok; i.onerror = no; i.src = "https://example.com/x.png"; })), await t(() => new Promise((ok, no) => { const x = new XMLHttpRequest(); x.onload = ok; x.onerror = no; x.open("GET", "/x?xhr"); x.send(); }))]; });
    check("fetch, other sites' images and XHR are blocked", got.every((g) => g === "blocked") && site.log.length === n, [got, site.log.slice(n)]);
  }],
  ["the example", async (p, _s, check) => {
    await click(p, /^See an example/); check("opens", await says(p, /made-up account/)); check("isn't counted as a real list", await p.evaluate(() => location.pathname) === "/example/"); await Bun.sleep(1300);
    await p.evaluate(() => scrollTo({ top: 900, behavior: "instant" as any })); await Bun.sleep(150);
    check("the close button is still on screen after scrolling", await p.$eval(".close", (b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= 80 && r.height >= 40; }));
    check("doesn't link to real accounts", await p.evaluate(() => !document.querySelector('.row a[href*="instagram.com"]')));
    check("isn't saved", await p.evaluate(() => localStorage.length === 0));
    await p.click(".close"); check("closes to the home page", await says(p, /Who's not/));
    await click(p, /^See an example/); await says(p, /made-up/); await Bun.sleep(400); await p.keyboard.press("Escape"); check("escape closes it too", await says(p, /Who's not/));
    await click(p, /^See an example/); await says(p, /made-up/); await Bun.sleep(400); await click(p, /^Get your own list/); check("leads to the guide", await says(p, /Open the export page/));
  }],
  ["fits small phones, warns inside Instagram", async (p, site, check) => {
    const wide = () => p.evaluate(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll("main *")].filter((e) => !e.closest(".glass, .steps > li:not(.on)") && getComputedStyle(e).visibility !== "hidden" && e.getBoundingClientRect().right > w + 1).map((e) => e.className || e.tagName).slice(0, 5); });
    check("home fits", (await wide()).length === 0, await wide());
    for (const h of ["download-instagram-followers/", "download-instagram-followers/3/", "upload/"]) { await p.goto("about:blank"); await p.goto(site.url + h); await Bun.sleep(900); check(`${h} fits`, (await wide()).length === 0, await wide()); check(`${h} has the in-app note`, await says(p, /You're in Instagram's browser/)); }
    await p.goto(site.url); await Bun.sleep(300);
    await click(p, /^See an example/); await says(p, /made-up/); await Bun.sleep(1200); check("list fits", (await wide()).length === 0, await wide());
  }, { size: [320, 640], ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0.0.0" }],
  ["moving between pages", async (p, site, check) => {
    const at = () => p.evaluate(() => location.pathname + location.hash), h1 = () => p.$eval(".words h2, h1", (h) => (h as HTMLElement).innerText.replace(/\s+/g, " "));
    check("the footer links to the code", await p.evaluate(() => (document.querySelector(".foot a") as HTMLAnchorElement).href === "https://github.com/lllincoln/moots"));
    check("home is one full screen", await p.evaluate(() => document.querySelector(".faq")!.getBoundingClientRect().top >= innerHeight));
    await click(p, /^See who's not/); await Bun.sleep(300); check("the main button opens the guide", (await at()) === "/download-instagram-followers/" && (await h1()) === "Open the export page");
    check("the guide fits without scrolling", await p.evaluate(() => document.querySelector(".stage")!.getBoundingClientRect().bottom <= innerHeight + 1));
    check("can't go before the first step", await p.$eval(".turn button", (b) => (b as HTMLButtonElement).disabled));
    const top = () => p.$eval(".turn", (t) => Math.round(t.getBoundingClientRect().top)), tops = [await top()];
    for (let i = 0; i < 6; i++) { await click(p, /^Next/); await Bun.sleep(700); tops.push(await top()); }
    check("Next stays in the same place on every step", new Set(tops).size === 1, tops); for (let i = 0; i < 6; i++) { await click(p, /^Previous/); await Bun.sleep(80); }
    await click(p, /^Next/); await Bun.sleep(200); await p.keyboard.press("ArrowRight"); await Bun.sleep(200); check("next and arrow keys", (await at()) === "/download-instagram-followers/3/");
    await p.reload(); await p.waitForSelector(".words"); check("a reload keeps the step", (await h1()) === "Pick just your followers");
    await click(p, /^Previous/); await Bun.sleep(200); check("previous", (await at()) === "/download-instagram-followers/2/");
    for (let i = 0; i < 5; i++) { await click(p, /^Next/); await Bun.sleep(80); }
    await p.evaluate(() => (document.querySelector(".turn a") as HTMLElement).click()); await Bun.sleep(300); check("the last step leads to the upload page", (await at()) === "/upload/" && (await h1()) === "Drop your ZIP here");
    // The page goes back by itself: Firefox's driver waits for a load that an in-page Back never makes.
    const back = async () => { await p.evaluate(() => history.back()); await Bun.sleep(400); };
    await back(); check("back returns to the last step", (await at()) === "/download-instagram-followers/7/");
    await back(); check("back again goes a step back", (await at()) === "/download-instagram-followers/6/" && (await h1()) === "Start the export");
    check("the tab icon is found on every page", site.log.every((x) => !x.endsWith("icon.svg") || x === "/icon.svg"), site.log.filter((x) => x.endsWith("icon.svg")));
    await p.click(".wordmark"); await Bun.sleep(300); check("the logo leads home", (await h1()).startsWith("Who's not"));
    await click(p, /^Add Instagram file/); await Bun.sleep(300); check("the header button opens the upload page", (await at()) === "/upload/");
  }],
  ["search engines and slow phones: pages work before any code runs", async (p, site, check) => {
    const noise: string[] = []; p.on("console", (m) => { if (["error", "warn"].includes(m.type())) noise.push(m.text()); });
    for (const path of ["", "download-instagram-followers/", "download-instagram-followers/5/", "upload/", "list/"]) {
      const raw = await (await fetch(site.url + path)).text(), before = await p.evaluate((s) => new DOMParser().parseFromString(s, "text/html").querySelector("#app")!.innerHTML, raw);
      await p.goto(site.url + path); await Bun.sleep(150); const after = await p.$eval("#app", (a) => (a as HTMLElement).innerHTML);
      const shape = (s: string) => s.replace(/<[^>]*>/g, (t) => t.split(/[ >]/)[0] + ">").replace(/\s+/g, " ");
      check(`/${path} is the same before and after the code runs`, before.length > 500 && shape(before) === shape(after), [before.length, after.length]);
    }
    check("nothing complains", noise.length === 0, noise);
    await p.goto(site.url + "download-instagram-followers/"); await p.evaluate(() => (document.querySelector(".top .btn") as HTMLElement).click()); await Bun.sleep(300);
    check("the tab's title follows the page", (await p.title()).startsWith("Add your Instagram file"), await p.title());
    const lost = await p.goto(site.url + "no/such/page"); check("unknown addresses are a real 404", lost!.status() === 404 && await says(p, /Nothing here/));
    await p.evaluate(() => (document.querySelector("main a") as HTMLElement).click()); await Bun.sleep(700); check("and lead home", await says(p, /Who's not/));
  }],
  ["questions open and close", async (p, _s, check) => {
    await p.evaluate(() => document.querySelector(".faq")!.scrollIntoView({ behavior: "instant" as any })); await Bun.sleep(1600);
    const tall = () => p.evaluate(() => [...document.querySelectorAll(".answer")].map((a) => Math.round(a.getBoundingClientRect().height)));
    check("slid into view", await p.$eval(".ask", (a) => getComputedStyle(a).opacity === "1")); check("all closed", (await tall()).every((h) => h === 0), await tall());
    await p.click(".ask button"); await Bun.sleep(150); const mid = (await tall())[0]!; await Bun.sleep(700); const full = (await tall())[0]!;
    check("opens smoothly", mid > 0 && mid < full && full > 40, [mid, full]);
    await p.click(".ask:nth-of-type(2) button"); await Bun.sleep(900); const h = await tall(); check("opening one closes the other", h[0] === 0 && h[1]! > 20, h);
  }],
  ...[[1], [2], [3], [4], [5], [6], [7]].map((steps): Scene => [`the film, step ${steps.join(" and ")}: every tap lands on its button`, async (p, site, check) => {
    for (const n of steps) {
      await p.goto(`${site.url}download-instagram-followers/${n > 1 ? n + "/" : ""}`); await p.waitForSelector(".phone");
      await p.evaluate(() => {
        const seen: Record<string, boolean> = ((window as any).seen = {}); (window as any).cuts = 0; let was = false;
        const look = () => {
          const f = document.querySelector<HTMLElement>(".finger.tap"), cut = !!document.querySelector(".cut"); if (cut && !was) (window as any).cuts++; was = cut;
          if (f?.dataset.at === "save-custom") (window as any).checks = [...document.querySelectorAll(".tick")].filter((t) => +getComputedStyle(t.querySelector("svg")!).opacity > .1).map((t) => t.parentElement!.innerText.trim());
          if (f && !cut) {
            const at = f.dataset.at!, el = document.querySelector(`.p-page.now [data-t="${at}"]`), r = el?.getBoundingClientRect(), c = f.querySelector("i")!.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2;
            const box = (el?.closest(".p-scroll") ?? document.querySelector(".glass")!).getBoundingClientRect();
            seen[at] = !!r && x > r.left && x < r.right && y > r.top && y < r.bottom && r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
          }
          requestAnimationFrame(look);
        }; look();
      });
      const c = CHAPTERS[n - 1]!; await Bun.sleep(c.ms + 1500);
      const { seen, cuts } = await p.evaluate(() => ({ seen: (window as any).seen, cuts: (window as any).cuts })), want = [...new Set(BEATS.slice(c.from, c.to + 1).filter((b) => b.tap).map((b) => b.at!))];
      check(`step ${n}: all ${want.length} taps hit`, want.every((t) => seen[t]), want.filter((t) => !seen[t]));
      check(`step ${n}: starts over by itself`, cuts >= 1, cuts);
      if (n === 3) { const left = await p.evaluate(() => (window as any).checks); check("only Followers and following is left checked", left?.length === 1 && left[0] === "Followers and following", left); }
    }
  }, { size: [390, 664] }]),
];

const launch = (kind: string): Promise<Browser> => kind === "chrome"
  ? puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/chromium", headless: true, pipe: true })
  : puppeteer.launch({ browser: "firefox", executablePath: process.env.FIREFOX ?? "/usr/bin/firefox", headless: true });

const grep = process.argv.find((a) => a.startsWith("--grep="))?.slice(7) ?? "";
const jobs = (["chrome", "firefox"] as const).flatMap((kind) => SCENES.filter(([n, , o]) => n.includes(grep) && (!o?.only || o.only === kind)).map((s) => [kind, s] as const));
jobs.sort((a, b) => Number(b[1][0].startsWith("the film")) - Number(a[1][0].startsWith("the film"))); // longest first
await Promise.all(Array.from({ length: 9 }, async () => { // a browser each, so no page is ever in the background
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const [kind, [name, run, opts]] = j, out = [`${kind}: ${name}`], site = serve(), b = await launch(kind);
    const check: Check = (what, ok, extra) => { out.push(`  ${ok ? "ok  " : "FAIL"} ${what}${ok || extra === undefined ? "" : `  ${JSON.stringify(extra)}`}`); if (!ok) failed++; };
    try {
      const p = await b.newPage(); p.on("pageerror", (e) => { if (!(name.includes("can't send") && /blocked the loading/.test(String(e)))) check("no page errors", false, String(e)); });
      // The visit counter is swapped for an empty file, so test runs aren't counted.
      await p.setRequestInterception(true);
      p.on("request", (q) => void (/cloudflareinsights/.test(q.url()) ? q.respond({ status: 200, contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: "" }) : q.continue()).catch(() => {}));
      if (opts?.ua) await p.setUserAgent({ userAgent: opts.ua }); await p.setViewport({ width: opts?.size?.[0] ?? 1280, height: opts?.size?.[1] ?? 800 });
      await p.goto(site.url); await p.waitForSelector(".hero"); await Bun.sleep(300); await run(p, site, check, kind);
    } catch (e) { check("ran", false, String(e)); } finally { await b.close(); site.server.stop(true); }
    console.log(out.join("\n"));
  }
}));
await rm(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} failed` : "\nall passed"); process.exit(failed ? 1 : 0);
