/** A made-up account, for trying moots out and for filming it without showing anyone's real username. */
import { compare, type Person, type Result } from "./lists.ts";
const first = ["maya", "leo", "zoe", "kai", "nina", "theo", "ivy", "omar", "luca", "ruby", "jude", "aria", "finn", "noor", "cleo", "eli"];
const last = ["banks", "okafor", "lin", "reyes", "hart", "silva", "moss", "patel", "stone", "vega", "cruz"];
const person = (i: number, now: number): Person => ({ name: `${first[i % 16]}.${last[(i * 7) % 11]}${(i * 37) % 90 + 10}`, at: now - (20 + i * 9.7) * 86_400_000 });

export function example(now = Date.now()): Result {
  const following = Array.from({ length: 212 }, (_, i) => person(i, now));
  const followers = [...following.filter((_, i) => i % 7 !== 3), ...Array.from({ length: 74 }, (_, i) => person(300 + i, now))];
  return { ...compare(following, followers, now), example: true };
}
