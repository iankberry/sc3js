// A small seeded random number generator, so that a town grown twice from the same seed is the same
// town.

// A random number generator that gives the same run for the same seed (Mulberry32): a function
// returning 0 to 1.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
