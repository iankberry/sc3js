// The land round the city that the Neighbors window's map shows: the game makes a picture 256 by
// 256 of heights, the city's own ground in the middle and the rest made up from its edges by
// splitting squares (SIMDIRT.DLL, class 0x43010716: 0x10018e24 reads the city, 0x10018f79 makes
// the picture), every time from the same seed, so the same city always has the same neighbours'
// land.  Pure: no page, no window.  docs/ui/NEIGHBORS-NOTES.md says what was read.

// The picture's size, and where the city's own ground lies in it (86 by 86 from 85).
export const REGION = 256;
export const REGION_CITY = 86;
export const REGION_CITY_AT = 85;

// A point not yet given a height.
const UNSET = 0x7fff;

// The height the game gives the land beyond an edge of the city that is under water.
const SEA = -20;

// The seed the picture is made from, always the same (+0x10, set at 0x10018f2b).
export const REGION_SEED = 0x83010c56;

// The game's random numbers (SIMDIRT.DLL 0x10025bd8): a linear congruence over 64 bits whose
// low half is kept and whose bits 16 to 47 are what it gives.
export class RegionRandom {
  constructor(seed) {
    this.state = seed >>> 0;
  }
  next() {
    const v = BigInt(this.state) * 0x41c64e6dn + 0x3039n;
    this.state = Number(v & 0xffffffffn);
    return Number((v >> 16n) & 0xffffffffn);
  }
  // A number from 0 to n - 1 (0x1001bba8); nothing for 0.
  below(n) {
    if (!n) {
      return 0;
    }
    return this.next() % n;
  }
  // A number between lo and hi, more often near the middle (0x1001bc58): the smaller of two draws
  // up to half the span, on either side of the middle.
  between(lo, hi) {
    const half = Math.trunc((hi - lo) / 2);
    const a = this.below(half);
    const b = this.below(half);
    let m = Math.min(a, b);
    if (this.below(2)) {
      m = -m;
    }
    return m + half + lo;
  }
}

// A value as the game keeps it: a signed byte.
const signedByte = (v) => ((v & 0xff) << 24) >> 24;

// A new point between two (0x10019708): their mean, moved by a random amount up to `reach` either
// way; the game makes the part below the mean two thirds as deep.
function regionBetween(random, a, b, reach) {
  const mean = Math.trunc((signedByte(a) + signedByte(b)) / 2);
  const lo = Math.max(mean - reach, -127);
  const hi = Math.min(mean + reach, 127);
  if (lo < hi - 2) {
    const v = signedByte(random.between(lo, hi));
    return v >= 0 ? v : Math.trunc((v * 2) / 3);
  }
  return Math.trunc((lo + hi) / 2);
}

// The heights of the picture, as the game makes them.  `ground` gives `N` and `land(x, y)` and
// `water(x, y)`, a corner's height and its water's, in the game's own terrain order (regionGround):
// the first of the two is the picture's down, the second its across.  Returns an Int16Array of
// REGION * REGION, row by row.
export function regionHeights(ground) {
  const size = REGION;
  const map = new Int16Array(size * size).fill(UNSET);
  const get = (x, y) => map[y * size + x];
  const set = (x, y, v) => {
    map[y * size + x] = v;
  };
  const W = ground.N;
  const H = ground.N;
  // the city's own ground: its height over its water, 0 to 255
  for (let i = 0; i < REGION_CITY; i++) {
    for (let j = 0; j < REGION_CITY; j++) {
      const tx = Math.floor((i * W) / REGION_CITY);
      const ty = Math.floor((j * H) / REGION_CITY);
      const v = Math.max(0, Math.min(255, ground.land(tx, ty) - ground.water(tx, ty)));
      set(j + REGION_CITY_AT, i + REGION_CITY_AT, signedByte(v));
    }
  }
  const random = new RegionRandom(REGION_SEED);
  // beyond each edge whose middle is under water lies sea, a triangle out to the picture's
  // corners; beyond the others, the edge's own heights on the picture's border
  const wet = (x, y) => ground.water(x, y) > ground.land(x, y);
  // the rows of the city's ground the game copies out: 86 and 169
  const first = REGION_CITY_AT + 1;
  const far = REGION_CITY_AT + REGION_CITY - 2;
  const sides = [
    [wet(0, H >> 1), (k, s) => [s, k], (k) => [k, 0, k, first]],
    [wet(W - 2, H >> 1), (k, s) => [s, size - 1 - k], (k) => [k, size - 1, k, far]],
    [wet(W >> 1, 0), (k, s) => [k, s], (k) => [0, k, first, k]],
    [wet(W >> 1, H - 2), (k, s) => [size - 1 - k, s], (k) => [size - 1, k, far, k]],
  ];
  for (const [sea, cell, copy] of sides) {
    if (sea) {
      for (let k = 0; size - k > 170; k++) {
        for (let s = k; s < size - k; s++) {
          const [x, y] = cell(k, s);
          set(x, y, SEA);
        }
      }
    } else {
      for (let k = first; k < first + REGION_CITY; k++) {
        const [x, y, fx, fy] = copy(k);
        set(x, y, get(fx, fy));
      }
    }
  }
  // the corners, then the squares split again and again
  for (const [x, y] of [
    [0, 0],
    [0, size - 1],
    [size - 1, 0],
    [size - 1, size - 1],
  ]) {
    if (get(x, y) === UNSET) {
      set(x, y, signedByte(random.between(-2, 10)));
    }
  }
  regionSplit(random, get, set, 0, 0, size - 1, size - 1);
  return map;
}

// Fills the square from (x0, y0) to (x1, y1) (0x1001945b): the middles of its sides and its
// centre, then its four quarters.
function regionSplit(random, get, set, x0, y0, x1, y1) {
  for (;;) {
    if (x0 + 1 >= x1 && y0 + 1 >= y1) {
      return;
    }
    let mx = (x0 + x1) >> 1;
    if ((x0 + x1) & 1 && random.below(2)) {
      mx++;
    }
    let my = (y0 + y1) >> 1;
    if ((y0 + y1) & 1 && random.below(2)) {
      my++;
    }
    const reach = Math.trunc(Math.min(x1 - x0, y1 - y0) / 2);
    if (get(x0, my) === UNSET) {
      set(x0, my, regionBetween(random, get(x0, y0), get(x0, y1), reach));
    }
    if (get(x1, my) === UNSET) {
      set(x1, my, regionBetween(random, get(x1, y0), get(x1, y1), reach));
    }
    if (get(mx, y0) === UNSET) {
      set(mx, y0, regionBetween(random, get(x0, y0), get(x1, y0), reach));
    }
    if (get(mx, y1) === UNSET) {
      set(mx, y1, regionBetween(random, get(x0, y1), get(x1, y1), reach));
    }
    if (get(mx, my) === UNSET) {
      set(
        mx,
        my,
        random.below(2)
          ? regionBetween(random, get(x0, y0), get(x1, y1), reach)
          : regionBetween(random, get(x0, y1), get(x1, y0), reach),
      );
    }
    regionSplit(random, get, set, x0, y0, mx, my);
    regionSplit(random, get, set, mx, y0, x1, my);
    regionSplit(random, get, set, x0, my, mx, y1);
    x0 = mx;
    y0 = my;
  }
}

// Which of the twelve colours a height has (0x1001932c): water at or below nothing, then a step
// for every two up to 10, then a step for every 25.6.
export function regionShade(v) {
  const h = signedByte(v);
  if (h <= 0) {
    return 0;
  }
  if (h < 10) {
    return Math.trunc(h / 2) + 1;
  }
  return Math.min(Math.trunc((h * 10) / 256) + 5, 11);
}

// The row of the Maps picture 0x21 whose first twelve pixels are the colours.
export const REGION_COLOURS_ROW = 3;
