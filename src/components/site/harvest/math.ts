import { clamp } from "../frame";

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** How far `x` has come from `a` to `b`, 0 to 1. */
export const ramp = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
/** Starts and stops gently. */
export const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export const random = (n: number) => Math.floor(Math.random() * n);

/** A repeatable random number, so a letter holds still between beats. */
export function luck(a: number, b: number) {
  let x = Math.imul(a + 374761393, 668265263) ^ Math.imul(b + 1274126177, 2246822519);
  x = Math.imul(x ^ (x >>> 13), 3266489917);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function shuffle<T>(list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
