// The game's terrain generator, as SIMDIRT.DLL makes the ground of a new city (cISC3DirtGenerator,
// vtable 0x10020be8; Generate is slot 7, 0x10017c2d).  Ported step by step from the code, with its
// own random numbers, so that the same seed gives the same map as the game's generator would.
// docs/ui/NEW-CITY-NOTES.md has the addresses of every step.
//
// The generator works on the corners of the map: (N + 1) x (N + 1) of them for a map of N x N tiles,
// in rows `i` of `j`, each a byte: the height of the land, the height of the water, the trees (0 to
// 255) and whether the water there is salt.  `generateTerrain` returns them in that order, row
// after row (index i * (N + 1) + j), which is the order the city file keeps the land and water in.

// The features of the Terrain Edit screen's "Pick Features" picture, as the generator's switches.
export const COAST_J0 = 0x01; // the coast along the corners j = 0
export const COAST_IMAX = 0x02; // along i = N
export const COAST_JMAX = 0x04; // along j = N
export const COAST_I0 = 0x08; // along i = 0
export const RIVER_ACROSS_I = 0x10; // a river from the side i = 0 to the side i = N
export const RIVER_ACROSS_J = 0x20; // a river from the side j = 0 to the side j = N
export const LAKE = 0x40; // the middle lowered (and a fuller sea)
export const MOUNTAIN = 0x80; // the middle raised
export const COASTS = [COAST_J0, COAST_IMAX, COAST_JMAX, COAST_I0];

// What the New City Options window's OK button asks for before the Terrain Edit screen opens (SIMUI
// 0x1005eb40): hills, water and trees of 64 each, a lake and a river.
export const FIRST_TERRAIN = {
  hills: 0x40,
  water: 0x40,
  trees: 0x40,
  features: LAKE | RIVER_ACROSS_J,
};

// The control grid of 5 x 5 corners the land starts from, by feature (tables at 0x10024858,
// 0x10024878 and 0x10024898, one number for each of the eight switches, a bit for each of the 25
// points): `LOWER` points start 0x60 less a quarter of the map's side, `ACROSS` points are set to
// the average of their neighbours along i, `ALONG` points along j.
const LOWER = [0x1f, 0x1084210, 0x1f00000, 0x108421, 0, 0, 0x1000, 0];
const ACROSS = [0xf, 0, 0xf00000, 0, 0, 0, 0, 0];
const ALONG = [0, 0x84210, 0, 0x8421, 0, 0, 0, 0];

// How the land above the sea is pressed flatter by difficulty (0x10024828: three divisors and
// whether the heights are then rounded to even steps), easy, medium and hard.
const PRESS = [
  { divisors: [12, 6, 3], even: true },
  { divisors: [10, 5, 3], even: false },
  { divisors: [6, 3, 2], even: false },
];

// ----- the game's random numbers (0x10025bc0) -----
// One generator for everything but the trees' angles, which come from a second number kept beside
// it; both are set from the seed.
class DirtRandom {
  constructor(seed) {
    this.state = seed >>> 0;
    this.second = seed >>> 0;
  }
  // 0x1001bb6b: the next number, 32 bits of the 48-bit product
  next() {
    const q = BigInt(this.state) * 0x41c64e6dn + 0x3039n;
    this.state = Number(q & 0xffffffffn);
    return Number((q >> 16n) & 0xffffffffn);
  }
  // 0x1001bba8: 0 to n - 1
  below(n) {
    n >>>= 0;
    if (n === 0) {
      return 0;
    }
    if (n < 0xffffff) {
      return this.next() % n;
    }
    for (;;) {
      const v = this.next();
      const mask = 2 ** (31 - Math.clz32(v) + 1) - 1;
      if ((v & mask) >>> 0 <= n) {
        return (v & mask) >>> 0;
      }
    }
  }
  // 0x1001bc23: lo to hi - 1
  range(lo, hi) {
    return lo + this.below(hi - lo);
  }
  // 0x1001bc58: lo to hi, gathered in the middle (the smaller of two draws, either side)
  middle(lo, hi) {
    const half = Math.trunc((hi - lo) / 2);
    const a = this.below(half);
    const b = this.below(half);
    let m = Math.min(a, b);
    if (this.below(2)) {
      m = -m;
    }
    return lo + half + m;
  }
  // 0x1001bca4: lo to hi - 1, gathered at lo (the smaller of two draws)
  low(lo, hi) {
    const a = this.below(hi - lo);
    const b = this.below(hi - lo);
    return lo + Math.min(a, b);
  }
  // 0x1001bd1b: a fraction between lo and hi from the second number (0x1001bcd9)
  between(lo, hi) {
    if (this.second === 0) {
      this.second = 0x12345678;
    }
    this.second = Math.imul(this.second, 0x278dde6d) >>> 0;
    return this.second * 2.3283064365387e-10 * (hi - lo) + lo;
  }
}

// ----- the generator -----
// `options`: { size (tiles on a side), seed (a 32-bit number; the game takes the clock's), hills,
// water and trees (0 to 255), features (the switches above), difficulty (1 easy, 2 medium, 3 hard) }.
// Returns { size, corners, land, water, trees, salt, sea }: four Uint8Arrays of corners and the sea's
// height.
export function generateTerrain(options) {
  const size = options.size;
  const C = size + 1;
  const random = new DirtRandom(options.seed);
  const hills = options.hills & 0xff;
  const wet = options.water & 0xff;
  const flags = options.features & 0xff;
  const land = new Uint8Array(C * C);
  const water = new Uint8Array(C * C);
  const trees = new Uint8Array(C * C);
  const salt = new Uint8Array(C * C);
  const at = (i, j) => i * C + j;

  // 0x10017a09 and 0x10017a69: a height between the given ones, give or take `spread`, by the
  // gathered draw; kept from 16 to 240
  const between = (values, scale, spread) => {
    if (scale < 2) {
      return values[0];
    }
    const lo = Math.max(...values) - spread;
    const hi = Math.min(...values) + spread;
    const v = lo < hi ? random.middle(lo, hi + 1) : Math.trunc((lo + hi) / 2);
    return Math.min(240, Math.max(16, v));
  };

  // the 5 x 5 control points
  let lower = 0;
  let across = 0;
  let along = 0;
  for (let k = 0; k < 8; k++) {
    if (flags & (1 << k)) {
      lower |= LOWER[k];
      across |= ACROSS[k];
      along |= ALONG[k];
    }
  }
  const qi = size >> 2;
  const qj = size >> 2;
  const q = size >> 2;
  for (let k = 0; k < 25; k++) {
    const v = lower & (1 << k) ? 0x60 - q : 0x60;
    land[at((k % 5) * qi, Math.trunc(k / 5) * qj)] = between([v, v], 16, 15);
  }
  if (flags & MOUNTAIN) {
    const v = 2 * q + 0x60;
    land[at(2 * qi, 2 * qj)] = between([v, v], 16, 15);
  }
  for (let k = 0; k < 25; k++) {
    const i = (k % 5) * qi;
    const j = Math.trunc(k / 5) * qj;
    if (across & (1 << k)) {
      land[at(i + (qi >> 1), j)] = (land[at(i, j)] + land[at(i + qi, j)]) >> 1;
    }
    if (along & (1 << k)) {
      land[at(i, j + (qj >> 1))] = (land[at(i, j)] + land[at(i, j + qj)]) >> 1;
    }
  }

  // 0x100177b7: the rest by halving the square again and again, filling only corners still 0
  const halve = (i0, j0, i1, j1, scale, depth) => {
    let im = (i0 + i1) >>> 1;
    if (Math.abs(i1 - i0) & 1) {
      im += random.below(2) ? 1 : 0;
    }
    let jm = (j0 + j1) >>> 1;
    if (Math.abs(j0 - j1) & 1) {
      jm += random.below(2) ? 1 : 0;
    }
    const h00 = land[at(i0, j0)];
    const h01 = land[at(i0, j1)];
    let h0m = land[at(i0, jm)];
    const h10 = land[at(i1, j0)];
    const h11 = land[at(i1, j1)];
    let h1m = land[at(i1, jm)];
    let hm0 = land[at(im, j0)];
    let hm1 = land[at(im, j1)];
    const hmm = land[at(im, jm)];
    const spread = scale - 1;
    if (h0m === 0) {
      h0m = land[at(i0, jm)] = between([h00, h01], scale, spread);
    }
    if (h1m === 0) {
      h1m = land[at(i1, jm)] = between([h10, h11], scale, spread);
    }
    if (hm0 === 0) {
      hm0 = land[at(im, j0)] = between([h00, h10], scale, spread);
    }
    if (hm1 === 0) {
      hm1 = land[at(im, j1)] = between([h01, h11], scale, spread);
    }
    if (hmm === 0) {
      land[at(im, jm)] = between([h0m, h1m, hm0, hm1], scale, spread);
    }
    if (depth > 0) {
      const s = scale >>> 1;
      halve(i0, j0, im, jm, s, depth - 1);
      halve(i0, jm, im, j1, s, depth - 1);
      halve(im, j0, i1, jm, s, depth - 1);
      halve(im, jm, i1, j1, s, depth - 1);
    }
  };
  // eight halvings reach every corner of a map of up to 512 tiles.  A larger one, which only a
  // copy of the game changed for such maps makes, is halved once more there, or three corners in
  // four would be left at nothing (docs/formats/BIG-MAPS-NOTES.md)
  halve(0, 0, size, size, size, size > 512 ? 9 : 8);

  // the sea: a height under which a share of the corners lies, by the water slider and the coasts
  const counts = new Uint32Array(256);
  let sea = 0xff;
  for (const h of land) {
    counts[h]++;
    if (sea >= h) {
      sea = (h - 1) & 0xff;
    }
  }
  let share = 1;
  for (let k = 0; k < 4; k++) {
    if (flags & (1 << k)) {
      share += 2;
    }
  }
  if (flags & LAKE) {
    share += 3;
  }
  const total = C * C;
  let target = Math.trunc(Math.trunc((total * Math.max(wet, 4) * share) / 256) / 6);
  if (wet >= 0x80) {
    target = Math.trunc((9 * total) / 10);
  }
  target = Math.max(1, target);
  for (let h = 0, sum = 0; h < 256; h++) {
    sum += counts[h];
    if (sum >= target) {
      sea = h;
      break;
    }
  }
  water.fill(sea);

  // three heights above the sea that share out the land by the hills slider
  const r = 1 - Math.sqrt((hills / (flags & MOUNTAIN ? 128 : 256)) * 0.5);
  const step = (from, want) => {
    let sum = 0;
    for (let h = from + 1; h < 256; h++) {
      sum += counts[h];
      if (sum >= want) {
        return h;
      }
    }
    return 0xff;
  };
  const l1 = step(sea, Math.trunc(total * r));
  const l2 = step(l1, Math.trunc(total * r * r * r));
  const l3 = step(l2, Math.trunc(total * r * r * r * r));

  // 0x10017af6: the land above the sea pressed flatter, the more the easier the game
  const press = PRESS[options.difficulty - 1] || PRESS[0];
  const base = (sea + 2) & 0xff;
  const [d0, d1, d2] = press.divisors;
  const b1 = (Math.trunc((l1 - base) / d0) + base) & 0xff;
  const b2 = (Math.trunc((l2 - l1) / d1) + b1) & 0xff;
  const b3 = (Math.trunc((l3 - l2) / d2) + b2) & 0xff;
  for (let k = 0; k < land.length; k++) {
    const h = land[k];
    if (h < base) {
      continue;
    }
    if (h < l1) {
      land[k] = Math.trunc((h - base) / d0) + base;
    } else if (h < l2) {
      land[k] = Math.trunc((h - l1) / d1) + b1;
    } else if (h < l3) {
      land[k] = Math.trunc((h - l2) / d2) + b2;
    } else {
      land[k] = h + ((b3 - l3) & 0xff);
    }
  }

  // 0x100185c8: along each coast the land goes down to the sea in a shelf of random width
  const shelf = (bit, edge, inward) => {
    if (!(flags & bit)) {
      return;
    }
    let width = 3;
    for (let n = 0; n < C; n++) {
      if (land[edge(n)] <= sea) {
        continue;
      }
      const r = random.middle(0, 7);
      if (r > width) {
        width++;
      } else if (r < width) {
        width--;
      }
      for (let w = width, t = 0; w > 0; w--, t++) {
        const k = inward(n, t);
        const cap = (sea - w + 3) & 0xff;
        if (land[k] > cap) {
          land[k] = cap;
        }
      }
    }
  };
  shelf(
    COAST_J0,
    (n) => at(n, 0),
    (n, t) => at(n, t),
  );
  shelf(
    COAST_IMAX,
    (n) => at(C - 1, n),
    (n, t) => at(C - 1 - t, n),
  );
  shelf(
    COAST_JMAX,
    (n) => at(n, C - 1),
    (n, t) => at(n, C - 1 - t),
  );
  shelf(
    COAST_I0,
    (n) => at(0, n),
    (n, t) => at(t, n),
  );

  // 0x100187da: a river along a curve through two random points, cut into the land
  if (flags & (RIVER_ACROSS_I | RIVER_ACROSS_J)) {
    let depth = Math.trunc((Math.trunc(Math.sqrt(C) * 0.5) * (wet + 0x40)) / 0x80);
    if (depth >= sea) {
      depth = sea - 1;
    }
    let depthA = depth;
    let depthB = depth;
    const p = [];
    const deeper = (point) => Math.max(sea - land[at(point[0], point[1])], depth);
    if (flags & RIVER_ACROSS_J) {
      p[0] = [random.range(C >>> 2, (3 * C) >>> 2), 0];
      p[3] = [random.range(C >>> 2, (3 * C) >>> 2), C - 1];
      p[1] = [random.range(C >>> 3, (7 * C) >>> 3)];
      p[1][1] = random.range(C >>> 3, (7 * C) >>> 3);
      p[2] = [random.range(C >>> 3, (7 * C) >>> 3)];
      p[2][1] = random.range(C >>> 3, (7 * C) >>> 3);
      if (flags & COAST_J0) {
        depthA = deeper(p[0]);
      }
      if (flags & COAST_JMAX) {
        depthB = deeper(p[3]);
      }
    }
    if (flags & RIVER_ACROSS_I) {
      p[0] = [0, random.range(C >>> 2, (3 * C) >>> 2)];
      p[3] = [C - 1, random.range(C >>> 2, (3 * C) >>> 2)];
      p[1] = [random.range(C >>> 3, (7 * C) >>> 3)];
      p[1][1] = random.range(C >>> 3, (7 * C) >>> 3);
      p[2] = [random.range(C >>> 3, (7 * C) >>> 3)];
      p[2][1] = random.range(C >>> 3, (7 * C) >>> 3);
      if (flags & COAST_I0) {
        depthA = deeper(p[0]);
      }
      if (flags & COAST_IMAX) {
        depthB = deeper(p[3]);
      }
    }
    // 0x10018b57: the land capped from the river's bed outwards, rising 2 a corner under the sea
    // and 1 above it
    const carve = (i, j, di, dj, d) => {
      let cap = (sea - d) & 0xff;
      do {
        const k = at(i, j);
        if (land[k] > cap) {
          land[k] = cap;
        }
        i += di;
        j += dj;
        cap = (cap + (cap < sea ? 2 : 1)) & 0xff;
      } while (i >= 0 && j >= 0 && i < C && j < C && cap < 0xfc);
    };
    // 0x10018c30: 1,024 points along the curve; four times as many on a map of more than 512
    // tiles, as the changed game has them (there the river came out in dashes with fewer)
    const ramp = size > 512 ? 12 : 10;
    const POINTS = 1 << ramp;
    const dt = 1 / POINTS;
    let t = dt;
    let last = null;
    for (let n = 0; n < POINTS; n++, t += dt) {
      const t2 = t * t;
      const t3 = t2 * t;
      const w0 = 1 - 3 * t + 3 * t2 - t3;
      const w1 = 3 * t - 6 * t2 + 3 * t3;
      const w2 = 3 * t2 - t3 * 3;
      const i = Math.trunc(p[0][0] * w0 + p[1][0] * w1 + p[2][0] * w2 + p[3][0] * t3);
      const j = Math.trunc(p[2][1] * w2 + p[0][1] * w0 + p[3][1] * t3 + p[1][1] * w1);
      if (last && last[0] === i && last[1] === j) {
        continue;
      }
      last = [i, j];
      const bed = ((((depthB - depthA) * n) >>> ramp) + depthA) & 0xff;
      carve(i, j, -1, 0, (random.range(0, 3) + bed) & 0xff);
      carve(i, j, 1, 0, (random.range(0, 3) + bed) & 0xff);
      carve(i, j, 0, -1, (random.range(0, 3) + bed) & 0xff);
      carve(i, j, 0, 1, (random.range(0, 3) + bed) & 0xff);
    }
  }

  // 0x100181d6: salt water in from each coast, until five corners of dry land have been passed
  const reach = (wet * C) >>> 8;
  const saltIn = (bit, cell) => {
    if (!(flags & bit)) {
      return;
    }
    for (let n = 0; n < C; n++) {
      let left = 5;
      for (let t = 0, more = reach; more !== 0; t++) {
        const k = cell(n, t);
        if (water[k] < land[k] - 1) {
          left--;
        }
        salt[k] = 1;
        more--;
        if (left === 0) {
          break;
        }
      }
    }
  };
  saltIn(COAST_J0, (n, t) => at(n, t));
  saltIn(COAST_IMAX, (n, t) => at(C - 1 - t, n));
  saltIn(COAST_JMAX, (n, t) => at(n, C - 1 - t));
  saltIn(COAST_I0, (n, t) => at(t, n));

  // 0x10018427: trees in round clumps of random size, on dry corners only, thinner by salt water
  const trees3 = options.trees & 0xff;
  const clumps = (trees3 * C * C) >>> 16;
  const widest = Math.max(trees3 >> 2, 2);
  for (let c = 0; c < clumps; c++) {
    const ci = random.below(C);
    const cj = random.below(C);
    const radius = random.middle(0, widest);
    const count = radius > 1 ? random.middle(0, radius * radius) : 1;
    for (let n = 0; n < count; n++) {
      const d = radius > 1 ? random.below(radius) : 0;
      const angle = random.between(0, 6.2832);
      const i = Math.trunc(Math.cos(angle) * d) + ci;
      const j = Math.trunc(Math.sin(angle) * d) + cj;
      if (i < 0 || i >= C || j < 0 || j >= C) {
        continue;
      }
      const k = at(i, j);
      if (land[k] > water[k]) {
        trees[k] = random.low(0, salt[k] ? 0x80 : 0x100);
      }
    }
  }

  // easy games: the land above the shore in even steps
  if (press.even) {
    for (let k = 0; k < land.length; k++) {
      const h = land[k];
      if (h > sea + 2) {
        land[k] = (((h - sea - 2) & 0xfe) + sea + 2) & 0xff;
      }
    }
  }
  return { size, corners: C, land, water, trees, salt, sea };
}
