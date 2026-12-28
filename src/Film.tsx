import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { BEATS, CHAPTERS, type Beat, type Screen } from "./beats.ts";
import { Count, Icon, Pair, stillness } from "./bits.tsx";
import { example } from "./example.ts";
import { SITE } from "./site.ts";

/** The film shows the same made-up account as "See an example". */
const DEMO = example();

export interface Player { beat: Beat; cut: boolean; /** The step has played through at least once. */ played: boolean }

/** Plays one step on a loop, with a soft cut before it starts over. Moving between steps is up to the person. */
export function useFilm(ch: number, stage: { current: HTMLElement | null }): Player {
  const calm = stillness(), { from, to } = CHAPTERS[ch]!;
  const [i, setI] = useState(calm ? to : from);
  const [cut, setCut] = useState(false);
  const [played, setPlayed] = useState(calm);
  const [seen, setSeen] = useState(false);
  const last = useRef(ch);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), { threshold: 0.3 });
    io.observe(stage.current!);
    return () => io.disconnect();
  }, []);

  // A new step. Going on from where the film stands needs no cut, anything else would play screens backwards.
  useLayoutEffect(() => {
    if (last.current === ch) return;
    const flows = BEATS[i]!.ch === last.current && i === from - 1;
    last.current = ch;
    setPlayed(calm);
    if (calm) { setI(to); return; }
    if (flows) { setCut(false); setI(from); } else setCut(true);
  }, [ch]);

  // While cut to blank, jump to the start and let everything settle out of sight.
  useEffect(() => {
    if (!cut) return;
    const a = setTimeout(() => setI(from), 260), b = setTimeout(() => setCut(false), 1000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [cut, from]);

  useEffect(() => {
    if (calm || !seen || cut || i < from || i > to) return;
    let live = true;
    const t = setTimeout(() => { if (!live) return; if (i === to) { setPlayed(true); setCut(true); } else setI(i + 1); }, BEATS[i]!.ms);
    return () => { live = false; clearTimeout(t); };
  }, [i, seen, cut, from, to]);

  return { beat: BEATS[i]!, cut, played };
}

const ORDER: Screen[] = ["profile", "settings", "center", "info", "export", "pick", "where", "confirm", "custom", "date", "format", "password", "moots"];

/** Greyed-out filler. Only what you need to tap has words on it. */
const Bars = ({ n, w = [62, 44, 70, 52, 38] }: { n: number; w?: number[] }) => <>{Array.from({ length: n }, (_, i) => <div class="p-row ghost" key={i}><b /><i style={{ width: `${w[i % w.length]}%` }} /></div>)}</>;
const Row = ({ t, children, value, good }: { t: string; children: ComponentChildren; value?: string; good?: boolean }) => (
  <div class={`p-row real ${good ? "good" : ""}`} data-t={t}><span>{children}{value && <small key={value}>{value}</small>}</span><Chevron /></div>
);
const Chevron = () => <svg viewBox="0 0 12 20" width="8" height="14" aria-hidden="true"><path d="M2 2l8 8-8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></svg>;
const Tick = ({ on, delay = 0 }: { on: boolean; delay?: number }) => <u class={`tick ${on ? "on" : ""}`} style={{ transitionDelay: `${delay}ms` }}>{Icon.tick()}</u>;
const Option = ({ t, on, children }: { t?: string; on: boolean; children: ComponentChildren }) => <div class="p-row real" data-t={t}><span>{children}</span><u class={`radio ${on ? "on" : ""}`} /></div>;
const Blank = ({ w }: { w: number }) => <div class="p-row ghost"><i style={{ width: `${w}%` }} /><u class="radio" /></div>;

export function Phone({ beat, cut }: { beat: Beat; cut: boolean }) {
  const glass = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState({ x: 150, y: 640 });
  const now = ORDER.indexOf(beat.screen);

  // Offsets ignore transforms, so this finds where a button will rest even while its screen is still sliding in.
  useLayoutEffect(() => {
    const el = beat.at && glass.current!.querySelector<HTMLElement>(`[data-screen="${beat.screen}"] [data-t="${beat.at}"]`);
    if (!el) { if (!beat.at) setSpot((p) => ({ x: p.x, y: 640 })); return; }
    const small = el.offsetWidth < 100;
    let x = el.offsetWidth * (small ? 0.5 : 0.72), y = el.offsetHeight * (el.tagName === "EM" && el.closest(".p-scroll") ? 0.92 : 0.6) - (el.closest(".p-scroll") ? beat.scroll : 0);
    for (let n: HTMLElement | null = el; n && n !== glass.current; n = n.offsetParent as HTMLElement | null) { x += n.offsetLeft; y += n.offsetTop; }
    setSpot({ x, y });
  }, [beat.at, beat.screen, beat.scroll]);

  const page = (name: Screen, title: string | null, body: ComponentChildren) => {
    const at = ORDER.indexOf(name);
    return (
      <div class={`p-page s-${name} ${at === now ? "now" : at < now ? "past" : "next"}`} data-screen={name}>
        {title && <header>{Icon.back()}<strong>{title}</strong></header>}
        {body}
      </div>
    );
  };
  /** One block of "Choose specific info to export". Its link flips to "Select all" once cleared, like the real one. */
  const section = (n: number, title: string, body: (on: boolean) => ComponentChildren) => {
    const on = beat.cleared < n;
    return <div class="p-sec"><h5>{title}<em data-t={`clear${n}`}>{on ? "Clear all" : "Select all"}</em></h5>{body(on)}</div>;
  };
  const ghosts = (w: number[]) => (on: boolean) => <>{w.map((p, i) => <div class="p-row ghost" key={p}><i style={{ width: `${p}%` }} /><Tick on={on} delay={i * 90} /></div>)}</>;

  return (
    <div class="phone" aria-hidden="true">
      <div class="glass" ref={glass}><div class={`cutaway ${cut ? "cut" : ""}`}>
        {page("profile", null, <>
          <header><strong>you</strong><span class="burger" data-t="menu"><i /><i /><i /></span></header>
          <div class="p-me"><Pair small kind="solo" /><span><b>48</b>posts</span><span><b>{DEMO.followers}</b>followers</span><span><b>{DEMO.following}</b>following</span></div>
          <div class="p-grid">{Array.from({ length: 12 }, (_, i) => <i key={i} class={`tint${(i * 7 + (i >> 2)) % 4}`} />)}</div>
        </>)}
        {page("settings", "Settings and activity", <><div class="p-find" /><Row t="center">Meta Account</Row><Bars n={7} /></>)}
        {page("center", "Meta Account", <><Bars n={3} w={[30, 48, 58]} /><Row t="info">Your information and permissions</Row><Bars n={3} /></>)}
        {page("info", "Your information and permissions", <><Bars n={1} w={[36]} /><Row t="export">Export your information</Row><Bars n={4} w={[56, 72, 44]} /></>)}
        {page("export", "Export your information", <>
          <div class="p-btn" data-t="create">Create export</div>
          {(beat.waiting || beat.ready) && <div class={`p-file ${beat.ready ? "ready" : "waiting"}`}>
            {beat.ready ? <><ZipIcon /><span>Your export<small>Ready</small></span><em data-t="download">Download</em></>
              : <><span class="clock"><i /></span><span>Requested<small>Being prepared for export</small></span></>}
          </div>}
        </>)}
        {page("pick", "Choose a profile", <><div class="p-row real" data-t="you"><Pair small kind="solo" /><span>you<small>Instagram</small></span><Chevron /></div><div class="p-row ghost"><b class="round" /><i style={{ width: "46%" }} /></div></>)}
        {page("where", "Choose where to export", <><Row t="device">Export to device</Row><div class="p-row ghost"><i style={{ width: "62%" }} /></div></>)}
        {page("confirm", "Confirm your export", <>
          <Row t="custom" value={beat.only ? "Followers and following" : "All available information"} good={beat.only}>Customize information</Row>
          <Row t="date" value={beat.all ? "All time" : "Last year"} good={beat.all}>Date range</Row>
          <Row t="format" value={beat.json ? "JSON" : "HTML"} good={beat.json}>Format</Row>
          <div class="p-row ghost"><i style={{ width: "42%" }} /></div>
          <div class="p-btn" data-t="start">Start export</div>
        </>)}
        {page("custom", "Choose specific info to export", <>
          <div class="p-scroll"><div style={{ transform: `translateY(${-beat.scroll}px)` }}>
            {section(1, "Your Instagram activity", ghosts([42, 34]))}
            {section(2, "Personal information", ghosts([54, 46]))}
            {section(3, "Connections", (on) => <><div class="p-row ghost"><i style={{ width: "30%" }} /><Tick on={on} /></div><div class="p-row real" data-t="tick"><span>Followers and following</span><Tick on={on || beat.ticked} /></div></>)}
            {section(4, "Logged information", ghosts([50, 38, 60, 44, 36]))}
          </div></div>
          <div class="p-btn" data-t="save-custom">Save</div>
        </>)}
        {page("date", "Date range", <><Blank w={34} /><Option on={!beat.all}>Last year</Option><Blank w={42} /><Option t="all" on={beat.all}>All time</Option><div class="p-btn" data-t="save-date">Save</div></>)}
        {page("format", "Format", <><Option on={!beat.json}>HTML</Option><Option t="json" on={beat.json}>JSON</Option><div class="p-btn" data-t="save-format">Save</div></>)}
        {page("password", "Re-enter your password", <>
          <div class={`p-pass ${beat.typed ? "typed" : ""}`}>{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ transitionDelay: `${i * 110}ms` }} />)}</div>
          <div class="p-btn" data-t="continue">Continue</div>
        </>)}
        {page("moots", null, <div class={`p-moots ${beat.result ? "result" : ""} ${beat.zip}`}>
          <strong class="wordmark">{SITE.name}</strong>
          <div class="p-drop"><Pair kind={beat.zip === "in" ? "together" : "apart"} mood={beat.zip === "in" ? "happy" : "look"} /></div>
          <div class="p-list">
            <b class="n">{beat.result ? <Count value={DEMO.people.length} from={0} /> : 0}</b><p>people don't follow you back</p>
            {DEMO.people.slice(0, 4).map(({ name: n }, i) => <div class="p-row" key={n} style={{ "--i": i }}><span class={`avatar tint${i}`}>{n[0]!.toUpperCase()}</span><span>{n}</span><em>Open</em></div>)}
          </div>
        </div>)}
        <div class={`p-mail ${beat.mail ? "in" : ""}`}><span class="env">{Icon.mail()}</span><span><b>Your export is ready</b>From Instagram</span></div>
        <span data-at={beat.at} class={`finger ${beat.at ? "" : "off"} ${beat.tap ? "tap" : ""}`} style={{ transform: `translate(${spot.x}px, ${spot.y}px)` }}><i /></span>
      </div></div>
      <div class={`p-zip ${cut ? "none" : beat.zip}`}><ZipIcon big /></div>
    </div>
  );
}

export const ZipIcon = ({ big }: { big?: boolean }) => (
  <svg class="zipicon" viewBox="0 0 48 56" width={big ? 84 : 30} height={big ? 98 : 35} aria-hidden="true">
    <path d="M8 1h23l16 16v31a7 7 0 01-7 7H8a7 7 0 01-7-7V8a7 7 0 017-7z" fill="#FFCB2E" /><path d="M31 1l16 16H36a5 5 0 01-5-5z" fill="#E5A800" />
    <text x="24" y="43" text-anchor="middle" font-size="15" font-weight="850" fill="#14172B">ZIP</text>
  </svg>
);
