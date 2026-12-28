import { useEffect, useRef, useState } from "preact/hooks";

export const stillness = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Mood = "happy" | "look" | "side" | "sleep" | "sad";
/** The two blobs. You are blue, they are orange. They overlap when it's mutual. */
export function Pair({ mood = "look", kind = "apart", progress, small }: { mood?: Mood; kind?: "together" | "apart" | "race" | "solo"; progress?: number; small?: boolean }) {
  return (
    <div class={`pair ${kind} ${mood} ${small ? "small" : ""}`} style={progress === undefined ? undefined : { "--p": progress }} aria-hidden="true">
      <div class="bodies"><i class="blob you" /><i class="blob them" /></div>
      <div class="faces"><i class="blob you"><b /><b /></i><i class="blob them"><b /><b /></i></div>
    </div>
  );
}

/** Counts to `value` instead of jumping. */
export function Count({ value, from: first = value }: { value: number; from?: number }) {
  const [shown, setShown] = useState(first), from = useRef(first);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (stillness()) { from.current = value; setShown(value); return; }
    const t0 = performance.now(); let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 900));
      from.current = Math.round(start + (value - start) * (1 - (1 - k) ** 3));
      setShown(from.current);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span class="num">{shown.toLocaleString()}</span>;
}

const svg = (d: string, extra: { fill?: string } = {}) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" {...extra}><path d={d} /></svg>
);
export const Icon = {
  search: () => svg("M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4"),
  star: (on: boolean) => svg("M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z", { fill: on ? "currentColor" : "none" }),
  next: () => svg("M9 5l7 7-7 7"),
  close: () => svg("M6 6l12 12M18 6L6 18"),
  back: () => svg("M15 5l-7 7 7 7"),
  tick: () => svg("M6 12.5l4 4L18 8"),
  out: () => svg("M8 16L17 7M9 7h8v8"),
  mail: () => svg("M4 6h16v12H4zM4 7l8 6 8-6"),
};
