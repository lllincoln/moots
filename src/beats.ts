/**
 * The how-to film, as data. Each beat is one still of the phone; CSS animates between them.
 * Follows Instagram's real screens as of December 2026. To update it, edit the script below and the screens in Film.tsx.
 */
export type Screen = "profile" | "settings" | "center" | "info" | "export" | "pick" | "where" | "confirm" | "custom" | "date" | "format" | "password" | "moots";
export interface Beat {
  ch: number; screen: Screen;
  /** Where the finger is (a data-t name in Film.tsx), and whether it is pressing. */
  at: string | null; tap: boolean; ms: number;
  /** How many sections of "Customize information" are cleared, how far it is scrolled, and whether the right box is ticked. */
  cleared: number; scroll: number; ticked: boolean;
  only: boolean; all: boolean; json: boolean; typed: boolean; waiting: boolean; mail: boolean; ready: boolean;
  zip: "none" | "out" | "in"; result: boolean;
}
export const BEATS: Beat[] = [];
let s: Beat = {
  ch: 0, screen: "profile", at: null, tap: false, ms: 0, cleared: 0, scroll: 0, ticked: false, only: false, all: false, json: false,
  typed: false, waiting: false, mail: false, ready: false, zip: "none", result: false,
};
const show = (ms: number, patch: Partial<Beat> = {}) => { s = { ...s, tap: false, ...patch, ms }; BEATS.push(s); };
/** Move the finger there, let people read what it points at, then press. */
const tap = (at: string, ms = 1700) => { show(ms, { at }); s = { ...s, tap: true, ms: 420 }; BEATS.push(s); };
const END = 2600;

// 1. Open the export page
show(1200);
tap("menu"); show(900, { screen: "settings" });
tap("center"); show(900, { screen: "center" });
tap("info"); show(900, { screen: "info" });
tap("export"); show(END, { screen: "export", at: null });
// 2. Create an export
show(900, { ch: 1 });
tap("create"); show(900, { screen: "pick" });
tap("you"); show(900, { screen: "where" });
tap("device"); show(END, { screen: "confirm", at: null });
// 3. Only followers and following
show(900, { ch: 2 });
tap("custom"); show(1200, { screen: "custom" });
tap("clear1"); show(800, { cleared: 1 });
tap("clear2", 1300); show(600, { cleared: 2 });
show(1300, { scroll: 268, at: null });
tap("clear3", 1400); show(600, { cleared: 3 });
tap("clear4", 1300); show(600, { cleared: 4 });
tap("tick"); show(1100, { ticked: true });
tap("save-custom"); show(END, { screen: "confirm", only: true, at: null });
// 4. All time
show(900, { ch: 3 });
tap("date"); show(1200, { screen: "date" });
tap("all"); show(900, { all: true });
tap("save-date"); show(END, { screen: "confirm", at: null });
// 5. JSON
show(900, { ch: 4 });
tap("format"); show(1200, { screen: "format" });
tap("json"); show(900, { json: true });
tap("save-format"); show(END, { screen: "confirm", at: null });
// 6. Start it
show(900, { ch: 5 });
tap("start"); show(1200, { screen: "password", at: null });
show(1300, { typed: true });
tap("continue"); show(2600, { screen: "export", waiting: true, at: null });
show(3200, { mail: true });
// 7. Download it, drop it here
show(1500, { ch: 6, mail: false, waiting: false, ready: true });
tap("download"); show(1800, { zip: "out", at: null });
show(1600, { screen: "moots" });
show(1900, { zip: "in" });
show(4500, { result: true });

export interface Chapter { from: number; to: number; ms: number }
export const CHAPTERS: Chapter[] = [];
BEATS.forEach((b, i) => { const c = (CHAPTERS[b.ch] ??= { from: i, to: i, ms: 0 }); c.to = i; c.ms += b.ms; });
