/** Takes pictures to look at. `bun run tests/look.ts [out folder]` */
import { mkdir } from "node:fs/promises";
import puppeteer from "puppeteer-core";
import { answer, build } from "../build.ts";
import { CHAPTERS } from "../src/beats.ts";
import { SITE } from "../src/site.ts";
const out = process.argv[2] ?? "dist-look"; await mkdir(out, { recursive: true });
const site = `${out}/site`; await build(site, { analytics: "" });
const server = Bun.serve({ port: 0, fetch: (r) => answer(site, r) });
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/chromium", headless: true, pipe: true });
type Size = [name: string, width: number, height: number, dark?: boolean];
const SIZES: Size[] = [["desk", 1280, 800], ["phone", 390, 664], ["dark", 1280, 800, true]];
async function page([name, width, height, dark]: Size, own = b, hash = "") {
  const p = await (await own.createBrowserContext()).newPage();
  p.on("pageerror", (e) => console.log(name, "ERROR", String(e))); p.on("console", (m) => m.type() === "error" && console.log(name, m.text()));
  await p.setViewport({ width, height }); if (dark) await p.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
  await p.goto(server.url.href + hash); await p.waitForSelector(".top"); return p;
}
const jobs: Promise<void>[] = [];
for (const size of SIZES) jobs.push((async () => {
  const name = size[0], p = await page(size), shot = (n: string) => p.screenshot({ path: `${out}/${name}-${n}.png` });
  await Bun.sleep(1000); await shot("1-home");
  await p.evaluate(() => document.querySelector(".faq")!.scrollIntoView({ behavior: "instant" as any, block: "center" })); await Bun.sleep(1500); await p.click(".ask:nth-of-type(2) button"); await Bun.sleep(900); await shot("2-faq");
  for (const [n, h] of [["how", "download-instagram-followers/"], ["how3", "download-instagram-followers/3/"], ["how6", "download-instagram-followers/6/"], ["upload", "upload/"]]) { await p.goto("about:blank"); await p.goto(server.url.href + h); await Bun.sleep(1400); await shot(`3-${n}`); }
  await p.goto(`${server.url.href}download-instagram-followers/`); await p.evaluate(() => document.querySelector(".all")!.scrollIntoView({ behavior: "instant" as any })); await Bun.sleep(500); await shot("3-all");
  await p.goto(server.url.href); await Bun.sleep(400);
  await p.evaluate(() => ([...document.querySelectorAll("button")].find((x) => x.innerText === "See an example")!).click()); await Bun.sleep(6500); await shot("4-list"); await p.reload(); await Bun.sleep(1200); await shot("5-gone");
})());
// The film on a phone, a frame every second. A browser per step: background tabs run slow.
CHAPTERS.forEach((c, ch) => jobs.push((async () => {
  const own = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/chromium", headless: true, pipe: true }), p = await page(SIZES[1]!, own, `download-instagram-followers/${ch ? ch + 1 + "/" : ""}`);
  await p.waitForSelector(".phone");
  const t0 = Date.now();
  for (let k = 0; k * 1000 < c.ms; k++) { await Bun.sleep(Math.max(0, t0 + k * 1000 + 800 - Date.now())); await (await p.$(".phone"))!.screenshot({ path: `${out}/film-${ch + 1}-${String(k).padStart(2, "0")}.png` }); }
  await own.close();
})()));
// The picture shown when the link is shared.
jobs.push((async () => {
  const p = await page(["share", 1200, 630]);
  await p.evaluate((name) => { document.querySelector(".top")!.remove(); document.querySelector(".cta")!.remove(); const h = document.querySelector<HTMLElement>(".hero")!; h.style.minHeight = "630px"; h.style.padding = "0"; const t = document.createElement("strong"); t.textContent = name; t.style.cssText = "font-size:44px;letter-spacing:-.04em"; h.append(t); }, SITE.name);
  await Bun.sleep(1000); await p.screenshot({ path: "static/share.png" });
})());
await Promise.all(jobs);
await b.close(); server.stop(true);
