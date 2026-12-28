import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Pair, Count, Icon, stillness } from "./bits.tsx";
import { confetti } from "./confetti.ts";
import { example } from "./example.ts";
import { Phone, ZipIcon, useFilm } from "./Film.tsx";
import { ExportError, readExport, type Person, type Problem, type Result, type Upload } from "./lists.ts";
import { between, EXPORT_URL, PAGES, SITE, type Page, type Route } from "./site.ts";
import { fromDrop, fromInput } from "./upload.ts";

const N = SITE.name;
type Trouble = Problem | "other" | "gone";
const PROBLEMS: Record<Trouble, [string, ComponentChildren]> = {
  gone: ["Your list is gone", <>Lists aren't saved. Drop your ZIP again to get it back.</>],
  notExport: ["That's not the export", <>Look for a file that starts with <b>instagram-</b> and ends in <b>.zip</b>.</>],
  noLists: ["Your lists aren't in there", <>Make a new export and tick <b>Followers and following</b> under Customize information.</>],
  noFollowers: ["The followers file is missing", <>Only the people you follow are in there. Drop the whole ZIP, or add <b>followers_1.json</b> too.</>],
  noFollowing: ["The following file is missing", <>Only your followers are in there. Drop the whole ZIP, or add <b>following.json</b> too.</>],
  emptyFollowers: ["The followers list is empty", <>This usually means the date range was too short. Make a new export with <b>All time</b>.</>],
  badZip: ["That ZIP won't open", <>The download may have been cut off. Download it again from Instagram, then drop it here.</>],
  other: ["That didn't work", <>Try choosing the file again. If it's in iCloud or Google Drive, save it to your device first.</>],
};

/** A list and what's been done with it. It lives in memory only: closing or reloading the page forgets it. */
interface Work { result: Result | null; keep: string[]; done: string[] }
const fresh = (result: Result | null): Work => ({ result, keep: [], done: [] });

/** Which page the address means. Moving between pages never reloads, so a list survives it and everything works offline. */
export function route(): Route {
  const [last, before] = location.pathname.replace(/index\.html$/, "").split("/").filter(Boolean).reverse(), n = Number(last);
  if (before === PAGES.how.path && STEPS[n - 1]) return { page: "how", step: n - 1 };
  return { page: (Object.keys(PAGES) as Page[]).find((p) => p !== "home" && PAGES[p].path === last) ?? "home", step: 0 };
}
const isPlainClick = (e: MouseEvent) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.button);

export function App({ start }: { start: Route }) {
  const [mine, setMine] = useState(() => fresh(null));
  /** The example, only while it's being looked at, so it never replaces a real list. */
  const [demo, setDemo] = useState(() => (start.page === "example" ? fresh(example()) : null));
  const [{ page, step }, setAt] = useState(start);
  const setRoute = useCallback((r: Route) => { setDemo((d) => (r.page === "example" ? d ?? fresh(example()) : null)); setAt(r); }, []);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<Trouble | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const party = useCallback(() => confetti(canvas.current, 130), []);

  const work = demo ?? mine, update = (patch: Partial<Work>) => (demo ? setDemo : setMine)({ ...work, ...patch });
  const go = useCallback((to: Page) => {
    if (to !== "upload") setProblem(null);
    const from = route();
    if (to !== from.page) history.pushState(null, "", between(from, { page: to, step: 0 }));
    setRoute(route()); scrollTo({ top: 0, behavior: "instant" });
  }, []);
  const goStep = useCallback((step: number) => { history.pushState(null, "", between(route(), { page: "how", step })); setRoute(route()); scrollTo({ top: 0, behavior: "smooth" }); }, []);
  useEffect(() => {
    const sync = () => setRoute(route());
    addEventListener("popstate", sync); addEventListener("hashchange", sync);
    return () => { removeEventListener("popstate", sync); removeEventListener("hashchange", sync); };
  }, []);

  useEffect(() => { document.title = pageTitle({ page, step }); }, [page, step]);

  const finish = async (work: Promise<Result>) => {
    setProblem(null); setReading(true); scrollTo({ top: 0, behavior: "instant" });
    try {
      const [result] = await Promise.all([work, new Promise((r) => setTimeout(r, stillness() ? 300 : 1900))]);
      if (!result.example) setMine(fresh(result));
      go(result.example ? "example" : "list"); setTimeout(party, 250);
    } catch (e) {
      if (!(e instanceof ExportError)) console.error(e);
      go("upload"); setProblem(e instanceof ExportError ? e.problem : "other");
    }
    setReading(false);
  };
  const read = (uploads: Upload[]) => { if (uploads.length) void finish(readExport(uploads)); };

  useEffect(() => {
    let depth = 0;
    const files = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => { if (files(e)) { depth++; setOver(true); } };
    const out = (e: DragEvent) => { if (files(e) && --depth <= 0) { depth = 0; setOver(false); } };
    const hover = (e: DragEvent) => { if (files(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); depth = 0; setOver(false); void fromDrop(e.dataTransfer!).then(read, () => { go("upload"); setProblem("other"); }); };
    addEventListener("dragenter", enter); addEventListener("dragleave", out); addEventListener("dragover", hover); addEventListener("drop", drop);
    return () => { removeEventListener("dragenter", enter); removeEventListener("dragleave", out); removeEventListener("dragover", hover); removeEventListener("drop", drop); };
  }, []);
  const inExample = !!demo && !reading;
  useEffect(() => {
    if (!inExample) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") go("home"); };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [inExample]);

  const link = (to: Page) => ({ href: between({ page, step }, { page: to, step: 0 }), onClick: (e: MouseEvent) => { if (isPlainClick(e)) { e.preventDefault(); go(to); } } });
  return (
    <>
      <header class={`top ${inExample ? "stay" : ""}`}>
        <a class="wordmark" {...link("home")}>{N}</a>
        {reading ? null
          : inExample ? <button type="button" class="btn small close" onClick={() => go("home")}>Close example {Icon.close()}</button>
          : mine.result ? page !== "list" && <a class="btn small" {...link("list")}>Back to my list</a>
          : page === "upload" || page === "list" ? <a class="btn small quiet" {...link("how")}>How to get this file</a>
          : <a class="btn small" {...link("upload")}>Add Instagram file</a>}
      </header>
      <input ref={input} type="file" class="hide" multiple accept=".zip,.json,.html,application/zip" aria-label="Choose your Instagram export" tabIndex={-1}
        onChange={(e) => { const el = e.currentTarget; read(fromInput(el.files!)); el.value = ""; }} />
      {reading ? <Reading />
        : page === "how" ? <How step={step} goStep={goStep} toUpload={link("upload")} />
        : page === "upload" || (page === "list" && !mine.result) ? <Add choose={() => input.current!.click()} problem={page === "list" ? "gone" : problem} toHow={link("how")} />
        : page === "home" ? <Home toHow={link("how")} demo={() => void finish(Promise.resolve(example()))} />
        : <List key={work.result!.at} work={work} update={update} party={party} toHow={link("how")} />}
      {over && <div class="over"><Pair kind="together" mood="happy" /><strong>Drop it</strong></div>}
      <canvas ref={canvas} class="confetti" aria-hidden="true" />
    </>
  );
}
interface Link { href: string; onClick: (e: MouseEvent) => void }

/** Eyes that follow the pointer. */
const watch = (e: PointerEvent & { currentTarget: HTMLElement }) => {
  const el = e.currentTarget, r = el.querySelector(".pair")!.getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) / d;
  el.style.setProperty("--lx", String(dx * k)); el.style.setProperty("--ly", String(dy * k));
};

function Home({ toHow, demo }: { toHow: Link; demo: () => void }) {
  return (
    <main>
      <section class="hero" onPointerMove={watch}>
        <Pair mood="look" />
        <h1>Who's not following you&nbsp;back?</h1>
        <div class="cta"><a class="btn big" {...toHow}>See who's not</a><button type="button" class="btn big quiet" onClick={demo}>See an example</button></div>
      </section>
      <Faq />
      <footer class="foot"><span>{N} isn't made by or connected to Instagram or Meta.</span><a href={SITE.repo} target="_blank" rel="noopener noreferrer">Code on GitHub</a></footer>
    </main>
  );
}

const QUESTIONS: [string, string][] = [
  ["How do I see who doesn't follow me back on Instagram?", `Instagram has no list for this, but it lets you download your followers and following. Add that file here and ${N} compares the two, then shows everyone who doesn't follow you back.`],
  ["Do I need to log in or install an app?", "No. It's free, it runs in your browser, and it never asks for your password."],
  ["Can this get my account banned?", `${N} never touches your account. Many unfollow apps log in as you, or click around Instagram for you, and Instagram doesn't allow that. ${N} only reads a file Instagram gave you, and you do the unfollowing yourself. Just don't rush through hundreds at once, because Instagram can limit people who unfollow very fast, even by hand.`],
  ["Who can see my list?", "Only you. Your file is read on your own device and never uploaded. You can check: turn on airplane mode, then drop your ZIP. It still works. Your list isn't saved either, so it's gone when you close or reload the page. The site does count visits, and how far people get in the steps, with Cloudflare. Your file and your list are never part of that."],
  ["How long does Instagram take?", "With only Followers and following ticked, usually minutes, sometimes a few hours. Instagram emails you when it's ready."],
  ["Someone on my list does follow me", "They may have followed you after the export was made, or turned their account off for a while. If lots of people look wrong, the date range probably wasn't All time."],
  ["Why no profile pictures?", "Instagram's export only has usernames and dates. Tap someone to see their profile."],
  [`What does "${N}" mean?`, "Short for mutuals: people who follow each other."],
];
function Faq() {
  const box = useRef<HTMLElement>(null), [seen, setSeen] = useState(stillness()), [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.2 });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  return (
    <section class={`faq ${seen ? "seen" : ""}`} ref={box}>
      <h2>Good to know</h2>
      {QUESTIONS.map(([q, a], i) => (
        <div class={`ask ${open === i ? "open" : ""}`} key={q} style={{ "--i": i }}>
          <h3><button type="button" id={`q${i}`} aria-expanded={open === i} aria-controls={`a${i}`} onClick={() => setOpen(open === i ? null : i)}>{q}<i /></button></h3>
          <div class="answer" id={`a${i}`} role="region" aria-labelledby={`q${i}`}><div><p>{a}</p></div></div>
        </div>
      ))}
    </section>
  );
}

/** Links from Reels open inside Instagram, where downloads and file pickers are unreliable. */
export const inApp = () => typeof navigator !== "undefined" && /Instagram|FBAN|FBAV/.test(navigator.userAgent);
function InApp() {
  const [copied, setCopied] = useState(false);
  if (!inApp()) return null;
  return (
    <section class="inapp">
      <p><b>You're in Instagram's browser.</b> Open this page in Safari or Chrome so you can drop your file in later. Tap ••• at the top, then Open in browser.</p>
      <button type="button" class="btn small" onClick={() => void navigator.clipboard.writeText(location.href.split("#")[0]!).then(() => setCopied(true), () => {})}>{copied ? "Copied" : "Copy link"}</button>
    </section>
  );
}

export const STEPS: [title: string, body: () => ComponentChildren, action?: () => ComponentChildren][] = [
  ["Open the export page", () => <p>It's in Instagram's settings, under <b>Meta Account</b>. Some people still see <b>Accounts Center</b>.</p>,
    () => <p><a class="btn" href={EXPORT_URL} target="_blank" rel="noopener noreferrer">Open it for me {Icon.out()}</a></p>],
  ["Create an export", () => <p>Tap <b>Create export</b>, pick your Instagram profile, then <b>Export to device</b>.</p>],
  ["Pick just your followers", () => <p>Open <b>Customize information</b> and tap <b>Clear all</b> on every section. Under Connections, tick <b>Followers and following</b>, then save.</p>],
  ["Set the date to All time", () => <p>Open <b>Date range</b> and pick <b>All time</b>. Don't skip this one. Last year leaves out older followers, and your list comes out wrong.</p>],
  ["Set the format to JSON", () => <p>Open <b>Format</b>, pick <b>JSON</b>, then save.</p>],
  ["Start the export", () => <p>Tap <b>Start export</b>. Instagram may ask for your password again. Then wait for its email, usually minutes, sometimes a few hours.</p>],
  ["Download it, drop it here", () => <p>Go back to the export page and tap <b>Download</b>. You have four days. Then bring the ZIP here, no need to unzip it.</p>],
];

export const pageTitle = ({ page, step }: Route) => (page === "how" && step ? `Step ${step + 1}: ${STEPS[step]![0]} | ${N}` : PAGES[page].title);

function How({ step, goStep, toUpload }: { step: number; goStep: (n: number) => void; toUpload: Link }) {
  const stage = useRef<HTMLDivElement>(null), film = useFilm(step, stage), [title, body, action] = STEPS[step]!, last = step === STEPS.length - 1;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "ArrowRight" && !last) goStep(step + 1);
      if (e.key === "ArrowLeft" && step > 0) goStep(step - 1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [step, last]);
  return (
    <main class="how">
      <InApp />
      <div class="stage" ref={stage}>
        <div class="words" key={step} aria-live="polite"><h2>{title}</h2><div class="body">{body()}{action?.()}</div></div>
        <div class="phonebox">
          <Phone beat={film.beat} cut={film.cut} />
        </div>
        <nav class="turn" aria-label="Steps">
          <button type="button" class="text" disabled={step === 0} onClick={() => goStep(step - 1)}>{Icon.back()}Previous</button>
          <span class="num">{step + 1} of {STEPS.length}</span>
          {last ? <a class={`text ${film.played ? "nudge" : ""}`} {...toUpload}>Add file{Icon.next()}</a>
            : <button type="button" class={`text ${film.played ? "nudge" : ""}`} onClick={() => goStep(step + 1)}>Next{Icon.next()}</button>}
        </nav>
      </div>
      <section class="all">
        <h1>How to download your Instagram followers list</h1>
        <p>Instagram has no list of who doesn't follow you back, but it does let you download your followers and following. Here are all seven steps in one place.</p>
        <ol>{STEPS.map(([t, b]) => <li key={t}><h3>{t}</h3>{b()}</li>)}</ol>
        <a class="btn big" {...toUpload}>Add Instagram file</a>
      </section>
    </main>
  );
}

function Add({ choose, problem, toHow }: { choose: () => void; problem: Trouble | null; toHow: Link }) {
  return (
    <main class="add">
      <InApp />
      <div class={`drop ${problem ? "bad" : ""}`} onClick={choose} onPointerMove={watch}>
        <Pair key={problem} mood={problem ? "sad" : "look"} />
        {problem ? <div role="alert"><h1>{PROBLEMS[problem][0]}</h1><p>{PROBLEMS[problem][1]}</p></div>
          : <div><h1>Drop your ZIP here</h1><p>It's the file Instagram gave you. Its name starts with <b>instagram-</b>.</p></div>}
        <button type="button" class="btn big">{problem ? "Try another file" : "Choose a file"}</button>
      </div>
      <p class="after">Already unzipped? Drop the folder, or choose <b>followers_1.json</b> and <b>following.json</b> together. Don't have it yet? <a {...toHow}>Get it from Instagram</a></p>
    </main>
  );
}

function Reading() {
  const [p, setP] = useState(0);
  useEffect(() => { const a = setTimeout(() => setP(0.55), 60), b = setTimeout(() => setP(1), 950); return () => { clearTimeout(a); clearTimeout(b); }; }, []);
  return (
    <main class="reading">
      <div class="eat"><ZipIcon big /></div>
      <div class="track" role="progressbar" aria-label="Reading your list" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
        <div class="rail"><i style={{ transform: `scaleX(${p})` }} /></div>
        <Pair kind="race" progress={p} mood={p === 1 ? "happy" : "look"} />
      </div>
      <p role="status">Comparing your lists</p>
    </main>
  );
}

type Filter = "left" | "kept" | "done";
type Sort = "new" | "old" | "az";
const PAGE = 60, LEAVE = 560;
const month = (t: number) => new Date(t).toLocaleDateString([], { month: "short", year: "numeric" });

function List({ work, update, party, toHow }: { work: Work; update: (p: Partial<Work>) => void; party: () => void; toHow: Link }) {
  const r = work.result!, keep = useMemo(() => new Set(work.keep), [work.keep]), done = useMemo(() => new Set(work.done), [work.done]);
  const [filter, setFilter] = useState<Filter>("left");
  const [sort, setSort] = useState<Sort>("new");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const more = useRef<HTMLLIElement>(null), dated = r.people.some((p) => p.at);

  const where = (p: Person): Filter => (done.has(p.name) ? "done" : keep.has(p.name) ? "kept" : "left");
  const counts = useMemo(() => r.people.reduce((c, p) => { c[where(p)]++; return c; }, { left: 0, kept: 0, done: 0 }), [r, keep, done]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/^@/, "");
    const l = r.people.filter((p) => (where(p) === filter || leaving.has(p.name)) && p.name.includes(needle));
    return sort === "az" || !dated ? l.sort((a, b) => a.name.localeCompare(b.name)) : l.sort((a, b) => ((b.at ?? 0) - (a.at ?? 0)) * (sort === "new" ? 1 : -1));
  }, [r, keep, done, filter, sort, q, leaving]);

  useEffect(() => {
    if (!more.current) return;
    const io = new IntersectionObserver(([e]) => { if (e!.isIntersecting) setLimit((l) => l + PAGE); }, { rootMargin: "600px" });
    io.observe(more.current);
    return () => io.disconnect();
  }, [limit, shown.length]);

  const away = (name: string, patch: Partial<Work>) => {
    setLeaving((s) => new Set(s).add(name)); update(patch);
    setTimeout(() => setLeaving((s) => { const n = new Set(s); n.delete(name); return n; }), LEAVE);
  };
  const tickOff = (name: string) => { away(name, { done: [...work.done, name] }); if (counts.left === 1) party(); };
  const putBack = (name: string) => away(name, { done: work.done.filter((d) => d !== name) });
  const star = (name: string) => { const next = { keep: keep.has(name) ? work.keep.filter((k) => k !== name) : [...work.keep, name] }; if (done.has(name)) update(next); else away(name, next); };

  const clear = counts.left === 0;
  return (
    <main class="list">
      {r.example && <p class="note">This is a made-up account. <a {...toHow}>Get your own list</a></p>}
      {r.narrow && <div class="note warn" role="alert"><b>This list may be wrong.</b> Everything in your export is from the last year, so older followers could be missing. If your account is older than that, make a new export with the date range on <b>All time</b>.</div>}
      <div class="score">
        <div><h1><Count value={counts.left} from={0} /></h1><p>{clear ? "left. All mutuals from here." : `${counts.left === 1 ? "person doesn't" : "people don't"} follow you back`}</p></div>
        <Pair mood={clear ? "happy" : "side"} kind={clear ? "together" : "apart"} />
      </div>
      <p class="sub">You follow {r.following.toLocaleString()}. {r.mutuals.toLocaleString()} follow you back.</p>
      <div class="tools">
        <label class="search">{Icon.search()}<input type="search" placeholder="Search" aria-label="Search people" autocapitalize="off" autocorrect="off" spellcheck={false} value={q} onInput={(e) => { setQ(e.currentTarget.value); setLimit(PAGE); }} /></label>
        {dated && <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.currentTarget.value as Sort)}><option value="new">Newest</option><option value="old">Oldest</option><option value="az">A to Z</option></select>}
        <div class="chips" role="group" aria-label="Show">{([["left", "To check"], ["kept", "Kept"], ["done", "Unfollowed"]] as const).map(([id, label]) =>
            <button type="button" key={id} aria-pressed={filter === id} onClick={() => { setFilter(id); setLimit(PAGE); }}>{label}{counts[id] > 0 && <small class="num"> {counts[id].toLocaleString()}</small>}</button>)}</div>
      </div>
      <ul class="rows" key={filter + sort}>
        {shown.slice(0, limit).map((p, i) => {
          const url = `https://www.instagram.com/${encodeURIComponent(p.name)}/`, open = () => { if (filter !== "done") setOpened((s) => new Set(s).add(p.name)); };
          const link = r.example ? {} : { href: url, target: "_blank", rel: "noopener noreferrer" };
          return (
            <li key={p.name} class={`row ${leaving.has(p.name) ? "leaving" : ""}`} style={{ "--i": Math.min(i % PAGE, 14) }}>
              <div class="inner">
                <a class="person" {...link} onClick={open}>
                  <span class={`avatar tint${[...p.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 4, 0)}`}>{p.name.replace(/[._]/g, "")[0]?.toUpperCase() ?? "?"}</span>
                  <span class="who"><strong>{p.name}</strong>{p.at && <small>Since {month(p.at)}</small>}</span>
                </a>
                <button type="button" class={`icon star ${keep.has(p.name) ? "on" : ""}`} aria-pressed={keep.has(p.name)} aria-label={`Keep ${p.name}`} title="Keep following" onClick={() => star(p.name)}>{Icon.star(keep.has(p.name))}</button>
                {filter === "done" ? <button type="button" class="pill" onClick={() => putBack(p.name)}>Put back</button>
                  : opened.has(p.name) ? <button type="button" class="pill go" key="done" onClick={() => tickOff(p.name)} aria-label={`I unfollowed ${p.name}`}>Unfollowed?</button>
                  : <a class="pill" key="open" {...link} role={r.example ? "button" : undefined} tabIndex={0} onClick={open} aria-label={`Open ${p.name} on Instagram`}>Open {Icon.out()}</a>}
              </div>
            </li>
          );
        })}
        {limit < shown.length && <li ref={more} class="more" />}
      </ul>
      {!shown.length && <p class="none">{q ? "Nobody by that name." : filter === "kept" ? "Star the people you want to keep following. They'll wait here." : filter === "done" ? "Open someone, unfollow them on Instagram, then tick them off here." : "Nobody left to check."}</p>}
    </main>
  );
}
