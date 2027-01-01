// The crime layer's day (SIMSERV.DLL 0x10007b4e; docs/systems/SERVICES-NOTES.md, "Crime as the
// game keeps it").
//
// The game does not work out crime for the whole map when something changes.  It keeps a map of
// squares of 2 x 2 tiles (saved with the city, city/crime-record.js) and each day works out the
// next squares of a shuffled list afresh: the map's tiles over four times UpdatePeriod (40), so
// every square has its turn once in 40 days.  What is read of crime (the Query window, land
// value, the aura, the data map) is that kept map.  A square's figure is the rule of
// services.js serviceMaps.  The round adds up four times the crime of every square some building
// makes crime in, and 4; when the list is done the city's average crime is that sum over the
// count (in a byte), the list is shuffled anew and a new round starts.  The average is what the
// strike rule, the history and the Public Safety adviser read.
//
// Where the list stands is not in the file: the pass goes on after the square it was to work out
// next (an estimate; the game's list keeps no place of its own).
//
// The game's list names a square in two bytes, so it can name 256 squares a side: a map of 512
// tiles.  On a larger map (docs/formats/BIG-MAPS-NOTES.md) the file's list has the right count
// but its squares are wrapped into that corner.  There the pass walks a list of its own that
// names every square, and the city's list is written wrapped, as such a file has it.

import { mulberry } from '../random.js';

// The squares along a side the game's list can name.
const LIST_SPAN = 256;

// Methods of Sim (see ./sim.js).
export const crimePass = {
  // The squares the crime layer works out in a day (0x10006aca): the map's tiles over four times
  // UpdatePeriod.
  crimeShare() {
    return Math.max(1, Math.trunc((this.N * this.N) / (4 * this.serviceSettings.crimePeriod)));
  },

  // The kept crime on every tile (each of a square's four tiles has the square's figure), a
  // Uint8Array indexed y * N + x, made from the city's map once and kept up as squares are
  // written.
  crimeTiles() {
    if (!this.keptCrime || this.keptCrime.length !== this.N * this.N) {
      const N = this.N;
      const tiles = new Uint8Array(N * N);
      for (let sy = 0; sy < N >> 1; sy++) {
        for (let sx = 0; sx < N >> 1; sx++) {
          const v = this.city.crimeSquare(sx, sy);
          const k = 2 * sy * N + 2 * sx;
          tiles[k] = tiles[k + 1] = tiles[k + N] = tiles[k + N + 1] = v;
        }
      }
      this.keptCrime = tiles;
    }
    return this.keptCrime;
  },

  // A square's kept crime written, in the city and in crimeTiles.
  keepCrime(sx, sy, value) {
    const N = this.N;
    const tiles = this.crimeTiles();
    const k = 2 * sy * N + 2 * sx;
    tiles[k] = tiles[k + 1] = tiles[k + N] = tiles[k + N + 1] = value;
    this.city.setCrimeSquare(sx, sy, value);
  },

  // The city's average crime from the last whole round (the byte the game keeps).
  crimeMean() {
    return this.serviceSettings.ok ? this.city.crimeState().average : 0;
  },

  // The layer's day: the next `squares` of the list worked out afresh.
  crimeDay(squares = this.crimeShare()) {
    if (!this.serviceSettings.ok) {
      return;
    }
    const city = this.city;
    const half = this.N >> 1;
    const fresh = this.services();
    const state = city.crimeState();
    // a square in the list: x in the high part, y in the low, a byte each in the game's list
    const wide = half > LIST_SPAN;
    const shift = wide ? 16 : 8;
    const mask = wide ? 0xffff : 255;
    if (!this.crimeList) {
      this.crimeList = wide ? this.crimeWideList() : city.crimeOrder();
      // go on after the square the file says is next (a list of our own starts at its head)
      this.crimeNext = wide
        ? 0
        : 1 +
          this.crimeList.findIndex((e) => e >> 8 === state.x >> 1 && (e & 255) === state.y >> 1);
    }
    const order = this.crimeList;
    for (let done = 0; done < squares; done++) {
      const sx = Math.min(half - 1, state.x >> 1);
      const sy = Math.min(half - 1, state.y >> 1);
      const value = fresh.crime[2 * sy * this.N + 2 * sx];
      this.keepCrime(sx, sy, value);
      if (fresh.made[sy * half + sx]) {
        state.sum += 4 * value;
        state.count += 4;
      }
      if (this.crimeNext >= order.length) {
        // the list is done: a new order, and the round's average (0x10007a59)
        this.crimeShuffle(order);
        state.average = state.count ? Math.trunc(state.sum / state.count) & 255 : 0;
        state.sum = 0;
        state.count = 0;
        this.crimeNext = 0;
      }
      const next = order[this.crimeNext++];
      state.x = (next >>> shift) * 2;
      state.y = (next & mask) * 2;
    }
    city.setCrimeState(state);
  },

  // The list shuffled anew (the game's 0x1000830e, a shuffle by its own random numbers) and
  // written back to the city.  The pass has random numbers of its own, so that the rest of the
  // simulation draws the same as before.
  crimeShuffle(order) {
    if (!this.crimeRnd) {
      this.crimeRnd = mulberry((this.day * 131 + this.N) >>> 0);
    }
    for (let k = order.length - 1; k > 0; k--) {
      const other = Math.floor(this.crimeRnd() * (k + 1));
      const kept = order[k];
      order[k] = order[other];
      order[other] = kept;
    }
    // a list of our own goes to the city as the game would have it: each square in two bytes
    this.city.setCrimeOrder(
      order instanceof Uint32Array
        ? Uint16Array.from(order, (e) => (((e >>> 16) & 255) << 8) | (e & 255))
        : order,
    );
  },

  // The list of a map too large for the game's: every square once (x << 16 | y), shuffled.
  crimeWideList() {
    const half = this.N >> 1;
    const order = new Uint32Array(half * half);
    for (let x = 0, k = 0; x < half; x++) {
      for (let y = 0; y < half; y++) {
        order[k++] = (x << 16) | y;
      }
    }
    this.crimeShuffle(order);
    return order;
  },

  // One whole round at once: every square worked out as the city stands, and the average with it.
  // For the checks, and for a city just begun.
  crimeRound() {
    if (!this.serviceSettings.ok) {
      return;
    }
    const half = this.N >> 1;
    const fresh = this.services();
    const state = this.city.crimeState();
    let sum = 0;
    let count = 0;
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        const value = fresh.crime[2 * sy * this.N + 2 * sx];
        this.keepCrime(sx, sy, value);
        if (fresh.made[sy * half + sx]) {
          sum += value;
          count++;
        }
      }
    }
    state.average = count ? Math.trunc(sum / count) & 255 : 0;
    state.sum = 0;
    state.count = 0;
    this.city.setCrimeState(state);
  },
};
