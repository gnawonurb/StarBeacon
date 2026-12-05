// random.js — deterministic seeded randomness for StarBeacon.
//
// Every random choice in the game (star placement, planet colours, dust
// fields, dark zones, beacon positions) flows from one seeded generator,
// so the same seed always builds the same star map. That is what makes the
// screenshots reproducible and the playtests repeatable.

/** Turn an arbitrary string into a 32-bit seed. */
export function seedFromText(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * mulberry32 — a small, fast, well-behaved seeded PRNG.
 * Returns a function that yields a float in [0, 1) on every call.
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small toolbox wrapped around one seeded stream. */
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    /** A float in [0, 1). */
    next,
    /** A float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** An integer in [min, max] (inclusive). */
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    /** One element of an array, uniformly. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    /** True with probability p. */
    chance(p) {
      return next() < p;
    },
  };
}
