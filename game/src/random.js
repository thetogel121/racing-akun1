// Deterministic seeded random numbers (mulberry32). The track decor, the
// obstacles and every staged screenshot come from one fixed seed, so the same
// seed always builds the same canyon.
export function makeRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick a value in [min, max) from a seeded stream. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one element of an array from a seeded stream. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length) % items.length];
}
