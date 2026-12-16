// Small helpers for numbers.

// v kept within lo to hi.
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
