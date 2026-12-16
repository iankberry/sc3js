// Land value as the game's land value layer keeps it (SIMRCI.DLL 0x1001deca and the functions
// round it, read from the code; docs/systems/LAND-VALUE-NOTES.md has every address and the fit).
//
// The layer keeps one figure, 1 to 255, for every square of 2 x 2 tiles, and a saved city has the
// map (city.valueSquare).  Each day it works out a sixtieth of the squares afresh, in 16 sweeps
// that each take every fourth square both ways, so the whole map is gone over in 60 days and a
// change is seen everywhere near it within days.  When the 16 sweeps are done it takes stock:
// the value at the city's centre for today's population, what stands around every square, and
// the city's average land value, which the tax is worked out from until the next round ends.
//
// Everything that asks what land is worth (the zone developers, the Query window, the data map)
// reads the map, as in the game: land just zoned keeps the little it was worth as empty country
// until the pass comes round to it, which is why new zones start with the cheapest buildings.
import { FLORA, forKind } from './aura.js';
import { OCCUPIED, RCI, VALUE_MOD_MOST, VALUE_PASSES, VALUE_SQUARE } from '../rules.js';

// The most a square's air, water pollution or garbage can be, the far end of the game's scale for
// what they take off (0x1001e467), and the same for crime (0x1001e5a4).
const POLLUTION_TOP = 0x7fff;
const CRIME_TOP = 255;

// The kind of land value a zone takes (0x1001e2dd): homes, shops (with the airport and zone 22)
// or industry (with the seaport); any other tile is valued from 1 with the general map.
const LAND_KIND = new Map([
  [1, 'r'],
  [2, 'r'],
  [3, 'r'],
  [5, 'c'],
  [6, 'c'],
  [7, 'c'],
  [14, 'c'],
  [22, 'c'],
  [9, 'i'],
  [10, 'i'],
  [11, 'i'],
  [15, 'i'],
]);

// The four maps of what stands around: for homes, shops, industry and land of no kind.
const VALUE_MAPS = ['r', 'c', 'i', 'a'];

// The tile each of the pass's 16 sweeps starts at (the table at 0x10057a00).  A sweep takes the
// square there and every fourth square after it along x, then along y.
export const VALUE_SWEEPS = [
  [4, 4],
  [0, 6],
  [2, 0],
  [4, 6],
  [6, 4],
  [0, 0],
  [2, 2],
  [6, 2],
  [2, 6],
  [0, 2],
  [6, 0],
  [2, 4],
  [4, 2],
  [6, 6],
  [4, 0],
  [0, 4],
];

// The tiles between a sweep's squares.
const VALUE_SWEEP_STEP = 8;

// The game's water reach is in squares: it halves WaterEffectRadius as it reads it, and holds it
// to this (0x1001b54d).
const WATER_REACH_MOST = 126;

// The height at which the hill bonus is whole, in times the height land must pass to have any
// (0x1001e1c9).
const HILL_FULL = 8;

// The game works in single-precision numbers; rounding as it does keeps the figures its own.
const f32 = Math.fround;

// A number rounded as the game's code rounds (to the nearest, a half to the even one).
const rounded = (v) => {
  const r = Math.round(v);
  return Math.abs(v % 1) === 0.5 ? 2 * Math.round(v / 2) : r;
};

// What one of the game's city-wide effects (air, water pollution, garbage, crime) adds to a tile's
// factor, from the setting { over, under }, its threshold `from` and the figure on the tile: under
// `from` a share of `under`, the whole of it at nothing; over `overFrom` a share of `over` (below
// nothing), the whole of it at `top`.
const effect = (value, { over, under }, from, top, overFrom = from) =>
  value < from
    ? f32(((from - value) * f32(under)) / from)
    : value > overFrom
      ? f32(((value - from) * f32(over)) / (top - from))
      : 0;

// One of the game's smoothing passes over a map of squares (0x1001d3f1): every square becomes the
// average of itself and those of the eight round it that are on the map, in place, so a square
// already done this pass counts at its new figure.  The game goes along x and, within each x,
// along y, both upward; it sums into 16 bits and divides as C does, toward nothing.
const smoothPass = (grid, across) => {
  for (let x = 0; x < across; x++) {
    for (let y = 0; y < across; y++) {
      let sum = 0;
      let count = 0;
      for (let nx = Math.max(0, x - 1); nx <= Math.min(across - 1, x + 1); nx++) {
        for (let ny = Math.max(0, y - 1); ny <= Math.min(across - 1, y + 1); ny++) {
          sum += grid[ny * across + nx];
          count++;
        }
      }
      grid[y * across + x] = Math.trunc(((sum << 16) >> 16) / count);
    }
  }
};

const fourMaps = (size) => ({
  r: new Int16Array(size),
  c: new Int16Array(size),
  i: new Int16Array(size),
  a: new Int16Array(size),
});

// Methods of Sim (see ./sim.js).
export const landValues = {
  // The layer as the simulation starts (0x1001d25c): what stands around every square, the value
  // at the centre, the water near every square and the height hills start at.  A city read from a
  // file goes on from where its pass stood; one without the layer's map has the whole map worked
  // out at once.
  startValues() {
    const { city, N } = this;
    this.lv = {
      across: Math.ceil(N / VALUE_SQUARE),
      seen: null,
      crime: null,
    };
    this.valueStock();
    this.valueWater();
    const state = city.valueState();
    const sweep = VALUE_SWEEPS[state.phase];
    const sound =
      sweep &&
      state.x < N &&
      state.y < N &&
      state.x % VALUE_SWEEP_STEP === sweep[0] &&
      state.y % VALUE_SWEEP_STEP === sweep[1];
    if (!sound) {
      city.setValueState({
        phase: 0,
        x: VALUE_SWEEPS[0][0],
        y: VALUE_SWEEPS[0][1],
        average: 0,
        lastSum: 0,
        sum: 0,
        count: 0,
      });
    }
    this.average = city.valueState().average;
    if (city.ownValue && this.ready) {
      this.valueRound();
    }
  },

  // What every occupant adds to the squares of 4 x 4 tiles it stands on, before smoothing
  // (0x1001d3f1, 0x1001d840): { r, c, i, a }, a square's figure at by * across + bx.  The game's
  // table gives a figure for a tile of each kind (a park +50 for homes, a coal plant -90, a tree
  // +5, a road +1, a highway -8 for homes), or of the nearest kind above it in the game's tree of
  // kinds.  A building counts while it is in use, once for each tile; every tile of trees and
  // every piece of road, rail, highway, power line or pipe counts always.
  valueRaw() {
    const { city, tuning, N } = this;
    const { across } = this.lv;
    const land = tuning.land;
    const parents = this.auraSettings.parents;
    const raw = fourMaps(across * across);
    const add = (x, y, row) => {
      const k = ((y / VALUE_SQUARE) | 0) * across + ((x / VALUE_SQUARE) | 0);
      raw.r[k] += row.r;
      raw.c[k] += row.c;
      raw.i[k] += row.i;
      raw.a[k] += row.a;
    };
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED) {
        continue;
      }
      const row = forKind(land.by, parents, building.fam);
      if (!row) {
        continue;
      }
      const width = building.w || 1;
      const depth = building.d || 1;
      for (let j = 0; j < depth; j++) {
        for (let i = 0; i < width; i++) {
          add(building.x + i, building.y + j, row);
        }
      }
    }
    const rows = (this.lv.netRows ||= new Map());
    for (const list of city.nets) {
      for (const piece of list) {
        let row = rows.get(piece.id);
        if (row === undefined) {
          row = forKind(land.by, parents, this.familyOf(piece.id)) || null;
          rows.set(piece.id, row);
        }
        if (row) {
          add(piece.x, piece.y, row);
        }
      }
    }
    const trees = land.by.get(FLORA);
    if (trees) {
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          if (city.floraAt(x, y)) {
            add(x, y, trees);
          }
        }
      }
    }
    return raw;
  },

  // The middle of the built-up city as the game keeps it (SIMGEOM.DLL 0x100039a8): the average
  // place of its buildings by the tile, in whole tiles, whatever state they are in; the middle of
  // the map while there are none.  The game adds a building's place a little oddly (for one of
  // odd width or depth it adds part of a tile more), which is copied.
  valueCentre() {
    const { city, N } = this;
    let sumX = 0;
    let sumY = 0;
    let tiles = 0;
    for (const building of city.buildings) {
      const w = building.w || 1;
      const d = building.d || 1;
      const area = w * d;
      tiles += area;
      sumX += (building.x + ((w - 1) >> 1)) * area + (w & 1 ? ((w - 1) * d) >> 1 : 0);
      sumY += (building.y + ((d - 1) >> 1)) * area + (d & 1 ? ((d - 1) * w) >> 1 : 0);
    }
    return tiles
      ? { x: Math.floor(sumX / tiles), y: Math.floor(sumY / tiles) }
      : { x: N >> 1, y: N >> 1 };
  },

  // The layer's stock-taking, at the start and each time the 16 sweeps are done (0x1001d616):
  //  - top: each kind's value at the centre for today's population, the game's table with a
  //    straight line between its steps cut to a whole number (0x1001d344); slope: how fast it
  //    falls to the kind's value in empty country, reached at `reach` tiles;
  //  - smooth: what stands around every square of 4 x 4 tiles, added up (valueRaw) and smoothed
  //    twice (smoothPass); then: the same before smoothing, kept so that what is built or taken
  //    away before the next stock-taking can be added as it is (valueAround);
  //  - hillFrom: the height above the sea a square must pass for the hill bonus, the mean height
  //    of the map's dry land cut to a whole number (SIMDIRT.DLL 0x1000eab0).
  valueStock() {
    const { city, tuning, N, lv } = this;
    const land = tuning.land;
    const pop = this.population();
    lv.top = {};
    lv.reach = {};
    lv.slope = {};
    for (const kind of RCI) {
      const steps = land.centre[kind];
      let top = steps[steps.length - 1].value;
      for (let k = 0; k < steps.length; k++) {
        if (steps[k].pop > pop) {
          const lo = steps[Math.max(0, k - 1)];
          const hi = steps[k];
          top =
            lo === hi
              ? hi.value
              : lo.value +
                Math.trunc((Math.abs(hi.value - lo.value) * (pop - lo.pop)) / (hi.pop - lo.pop));
          break;
        }
      }
      lv.top[kind] = top;
      lv.reach[kind] = Math.max(1, Math.trunc((land.reach[kind] * N) / 100));
      lv.slope[kind] = f32((land.base[kind] - top) / lv.reach[kind]);
    }
    const raw = this.valueRaw();
    lv.then = raw;
    lv.smooth = fourMaps(lv.across * lv.across);
    for (const key of VALUE_MAPS) {
      lv.smooth[key].set(raw[key]);
      for (let pass = 0; pass < VALUE_PASSES; pass++) {
        smoothPass(lv.smooth[key], lv.across);
      }
    }
    lv.mods = lv.smooth;
    lv.centre = this.valueCentre();
    lv.seen = this.stamp();
    const sea = city.seaLevel();
    let sum = 0;
    let count = 0;
    for (let y = 0; y <= N; y++) {
      for (let x = 0; x <= N; x++) {
        const height = city.landAt(x, y);
        if (height > city.waterAt(x, y)) {
          sum += height - sea;
          count++;
        }
      }
    }
    lv.hillFrom = count ? Math.trunc(sum / count) & 255 : 0;
  },

  // How far every square of 2 x 2 tiles is from water, in squares, as far as the water's effect
  // reaches (0x1001e6f6): a square with water on any of its tiles is at 0, the squares round it,
  // corner to corner too, at 1.  The game works this out as the simulation starts and each month.
  valueWater() {
    const { editor, N, lv } = this;
    const half = N >> 1;
    const reach = Math.min(WATER_REACH_MOST, this.tuning.land.waterReach >> 1);
    const distance = new Uint8Array(half * half).fill(255);
    const queue = [];
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        const x = sx * 2;
        const y = sy * 2;
        if (
          editor.touchesWater(x, y) ||
          editor.touchesWater(x + 1, y) ||
          editor.touchesWater(x, y + 1) ||
          editor.touchesWater(x + 1, y + 1)
        ) {
          distance[sy * half + sx] = 0;
          queue.push(sy * half + sx);
        }
      }
    }
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i];
      const next = distance[k] + 1;
      if (next > reach) {
        continue;
      }
      const sx = k % half;
      const sy = (k - sx) / half;
      for (let ny = Math.max(0, sy - 1); ny <= Math.min(half - 1, sy + 1); ny++) {
        for (let nx = Math.max(0, sx - 1); nx <= Math.min(half - 1, sx + 1); nx++) {
          const q = ny * half + nx;
          if (distance[q] > next) {
            distance[q] = next;
            queue.push(q);
          }
        }
      }
    }
    lv.water = distance;
    lv.waterReach = reach;
  },

  // Brings what stands around every square up to date after the city has changed (0x1001d840):
  // between two stock-takings the game adds what a new building, tree or road adds to its own
  // square as it is, and takes off what a removed one added, without smoothing.  Here that is the
  // smoothed map of the last stock-taking plus the difference between what stands now and what
  // stood then.  The middle of the built-up city moves with every building at once.
  valueAround() {
    const lv = this.lv;
    const stamp = this.stamp();
    if (lv.seen === stamp) {
      return lv;
    }
    lv.seen = stamp;
    const raw = this.valueRaw();
    const mods = fourMaps(lv.across * lv.across);
    for (const key of VALUE_MAPS) {
      const to = mods[key];
      const smooth = lv.smooth[key];
      const now = raw[key];
      const then = lv.then[key];
      for (let k = 0; k < to.length; k++) {
        to[k] = smooth[k] + now[k] - then[k];
      }
    }
    lv.mods = mods;
    lv.centre = this.valueCentre();
    return lv;
  },

  // What water and height add to a square of 2 x 2 tiles, in percent of its value (0x1001e15c):
  // WaterEffect on a square with water, a quarter less for each square away and nothing past the
  // water's reach of three squares; and HillEffect for a square higher above the sea than the
  // map's dry land is on average, growing in a straight line to the whole of it at eight times
  // that height.  The square's height is that of its first corner.
  waterAndHill(sx, sy) {
    const { city, tuning, lv } = this;
    const land = tuning.land;
    const reach = lv.waterReach;
    const d = lv.water[sy * (this.N >> 1) + sx];
    let bonus = d <= reach ? Math.trunc(((reach - d + 1) * land.water) / (reach + 1)) : 0;
    const height = (city.landAt(sx * 2, sy * 2) - city.seaLevel()) & 255;
    if (height > lv.hillFrom) {
      const full = lv.hillFrom * HILL_FULL || 1;
      bonus += Math.trunc((land.hill * Math.min(height, full)) / full);
    }
    return bonus;
  },

  // The kind the game takes for the tiles of a square that have no zone (0x1001e2dd): that of the
  // square's zoned tiles, shops before homes before industry; 0 for a square with none.
  squareZone(sx, sy) {
    const city = this.city;
    let zone = 0;
    for (let k = 0; k < 4; k++) {
      const kind = LAND_KIND.get(city.zoneAt(sx * 2 + (k & 1), sy * 2 + (k >> 1)));
      if (kind === 'c') {
        zone = 5;
      } else if (kind === 'r' && zone !== 5) {
        zone = 1;
      } else if (kind === 'i' && !zone) {
        zone = 9;
      }
    }
    return zone;
  },

  // What a tile is worth as the game works it out (0x1001deca), for land of `kind` ('r', 'c', 'i',
  // or none: land valued from 1):
  //   the kind's value at the middle of the city, falling in a straight line to its value in empty
  //   country at a share of the map's width (80% for homes, 60% for shops, all of it for
  //   industry) measured the game's way from the middle of what is built, plus 1;
  //   raised by water and height (waterAndHill), rounded;
  //   times 1 + what stands around (the kind's map, a percentage held between -150 and 150) +
  //   the air, the water's pollution, garbage and crime, each by the game's setting (a bonus
  //   under its threshold, a loss over it) - the whole where the tile is radioactive + 5% with
  //   homeless shelters; rounded.
  // The figure is not held to 1..255 here: the game adds it to the average as it is.  `parts`,
  // when given, is filled with each of those in points of land value.
  tileValue(kind, x, y, parts) {
    const { city, tuning, N } = this;
    const land = tuning.land;
    const lv = this.valueAround();
    const dx = Math.abs(lv.centre.x - x);
    const dy = Math.abs(lv.centre.y - y);
    const away = dy < dx ? (dy >> 1) + dx : (dx >> 1) + dy;
    const edge = kind ? land.base[kind] : 0;
    const base =
      (kind ? (away <= lv.reach[kind] ? rounded(away * lv.slope[kind]) + lv.top[kind] : edge) : 0) +
      1;
    const lift = this.waterAndHill(x >> 1, y >> 1);
    const raised = rounded(base * f32(f32(f32(lift) * f32(0.01)) + 1));
    const square = ((y / VALUE_SQUARE) | 0) * lv.across + ((x / VALUE_SQUARE) | 0);
    const around = lv.mods[kind || 'a'][square];
    const near = f32(Math.max(-VALUE_MOD_MOST, Math.min(VALUE_MOD_MOST, around)) * f32(0.01));
    const f = land.factors;
    // the game holds the air's and the water's thresholds in a byte: the air's 400 is read as 144
    // (0x1001dd35), and the water's loss starts above the air's threshold, not its own (0x1001e4bc)
    const airFrom = f.air.from & 255;
    const foulFrom = f.water.from & 255;
    const radiation = this.radioactive(x, y) ? f32(f.radiation.over) : 0;
    const air = effect(this.airAt(x, y), f.air, airFrom, POLLUTION_TOP);
    const foul = effect(this.foulAt(x, y), f.water, foulFrom, POLLUTION_TOP, airFrom);
    // the garbage is the tile's figure whether it lies in the street or on a landfill (0x1001e52d)
    const garbage = effect(
      city.garbageWord(x, y) & POLLUTION_TOP,
      f.garbage,
      f.garbage.from,
      POLLUTION_TOP,
    );
    const crime = this.serviceSettings.ok
      ? effect((lv.crime || this.crimeTiles())[y * N + x], f.crime, f.crime.from, CRIME_TOP)
      : 0;
    const laws = f32(this.lawTotal(this.ordSettings.landValue) / 100);
    const pollution = f32(f32(f32(f32(radiation + air) + foul) + garbage));
    if (parts) {
      Object.assign(parts, {
        base: edge,
        centre: base - 1 - edge,
        water: raised - base,
        near: raised * near,
        air: raised * air,
        foul: raised * foul,
        garbage: raised * garbage,
        crime: raised * crime,
        radiation: raised * radiation,
      });
    }
    return rounded((crime + pollution + near + laws + 1) * raised);
  },

  // A square's land value worked out afresh, 1 to 255 (0x1001deca): the mean of its four tiles,
  // each for its own zone's kind or, without a zone, for the square's (squareZone), cut to a
  // whole number.  `tally`, when given, has every tile of a zone or of a zoned square added to
  // its sum and count as it is, for the city's average.
  squareValue(sx, sy, tally) {
    const city = this.city;
    const shared = this.squareZone(sx, sy);
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const x = sx * 2 + (k & 1);
      const y = sy * 2 + (k >> 1);
      const zone = city.zoneAt(x, y) || shared;
      const value = this.tileValue(LAND_KIND.get(zone), x, y);
      sum += value;
      if (tally && zone) {
        tally.sum += value;
        tally.count++;
      }
    }
    return Math.max(1, Math.min(255, Math.trunc(sum / 4)));
  },

  // The squares the layer works out in a day: the map's squares over UpdatePeriod (0x1001dc60).
  valueShare() {
    return Math.trunc((this.N * this.N) / (4 * this.tuning.land.period));
  },

  // The layer's day (0x1001deca): the next squares of its sweep are worked out and written into
  // the map, and their tiles added to the round's sum.  When the 16 sweeps are done the city's
  // average is that sum over its count (not under nothing), the tax's figure until the next round
  // ends, and stock is taken (valueStock).  The game keeps the average in a byte without holding
  // it to 255; here it is held (docs/reviews/SC3KRE-NOTES.md).
  valueDay(squares = this.valueShare()) {
    const { city, N, lv } = this;
    const state = city.valueState();
    const tally = { sum: state.sum, count: state.count };
    // the crime the layer reads is the crime layer's kept map (crime-pass.js)
    lv.crime = this.serviceSettings.ok ? this.crimeTiles() : null;
    for (let done = 0; done < squares; done++) {
      const sx = state.x >> 1;
      const sy = state.y >> 1;
      city.setValueSquare(sx, sy, this.squareValue(sx, sy, tally));
      state.x += VALUE_SWEEP_STEP;
      if (state.x < N) {
        continue;
      }
      state.x = VALUE_SWEEPS[state.phase][0];
      state.y += VALUE_SWEEP_STEP;
      if (state.y < N) {
        continue;
      }
      state.phase++;
      if (state.phase === VALUE_SWEEPS.length) {
        state.phase = 0;
        state.average = tally.count
          ? Math.min(255, Math.trunc(Math.max(0, tally.sum) / tally.count))
          : 0;
        state.lastSum = tally.sum;
        tally.sum = 0;
        tally.count = 0;
        this.average = state.average;
        this.valueStock();
        lv.crime = this.serviceSettings.ok ? this.crimeTiles() : null;
      }
      [state.x, state.y] = VALUE_SWEEPS[state.phase];
    }
    lv.crime = null;
    state.sum = tally.sum;
    state.count = tally.count;
    city.setValueState(state);
  },

  // One whole round of the layer at once: every square worked out as the city stands, and the
  // average with it.  For a city that has no map of the game's, and for the checks.
  valueRound() {
    const half = this.N >> 1;
    const state = this.city.valueState();
    state.phase = 0;
    [state.x, state.y] = VALUE_SWEEPS[0];
    state.sum = 0;
    state.count = 0;
    this.city.setValueState(state);
    this.valueStock();
    this.valueDay(half * half);
  },

  // Land value at a tile, 0 to 255: what the game's map holds for its square, as the layer's
  // getter hands it to everyone who asks (0x1001d720, slot 0x34 of the map interface).  `kind` is
  // not looked at: the map has one figure, worked out for the zone that was on the land when the
  // pass came by.  A square the pass has never been to (a starter town, the tutorial's town, a
  // square of a map the pass has not reached since) is 0, as in the game: every class is built
  // for 1 or more, so nothing new goes up there and a class built for 2 or more is abandoned,
  // until the pass comes by (SIMRCI 0x1002908a, 0x100293e4, the lot's tile test 0x100333e3).
  // `parts`, when given, is filled with what makes up the tile's value today for `kind`
  // (tileValue).
  landValue(kind, x, y, parts) {
    if (parts) {
      this.tileValue(kind, x, y, parts);
    }
    return this.city.valueSquare(x >> 1, y >> 1);
  },

  // The city's average land value worked out afresh as the game's round would have it today
  // (0x1001e5ff, 0x1001d616): the mean over every tile that has a zone or lies in a square with
  // one, each at its value as it is.  The game keeps the last round's (this.average); this one is
  // for the checks.  0 for a city with no zones.
  averageValue() {
    const half = this.N >> 1;
    const tally = { sum: 0, count: 0 };
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        this.squareValue(sx, sy, tally);
      }
    }
    return tally.count ? Math.min(255, Math.trunc(Math.max(0, tally.sum) / tally.count)) : 0;
  },
};
