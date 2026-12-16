// The aura the game keeps (SIMMISC.DLL: the layer's day 0x10002d0b, its round's end 0x10002b98;
// methods of City, see ./city.js).  docs/systems/PARKS-NOTES.md, "The aura's pass".
//
// The aura is in the twelfth record after the tile grid: two planes of a byte a tile, 24 bytes,
// the ordinances (a count and six bytes each), then the map, a signed byte for each square of
// 4 x 4 tiles (a square's byte at (N / 4 - 1 - cx) * N / 4 + cy), then where the layer's pass
// stands: the sweep it is in (a byte, 0 to 15), the tile its next square starts at (x, y: two
// 32-bit numbers), this round's sum (each square's aura times the tiles that count in it) and
// count, and a signed byte, the city's aura from the last whole round (the mayor's approval).
// The aura's history follows.  A file without the record keeps the map and the pass in arrays
// of its own, which are not saved.

const AURA_STATE_BYTES = 18;

// Where the map is (an offset into the data), or -1.
export function findAuraRecord(city) {
  const N = city.N;
  const across = N >> 2;
  const g = city.marks.indexOf(city.gridMark);
  const at = city.marks[g + 12];
  const end = city.marks[g + 13];
  if (at === undefined || end === undefined || end - at < 2 * N * N + across * across) {
    return -1;
  }
  const rest = at + 8 + 2 * N * N;
  const laws = city.view.getUint32(rest + 24, true);
  const mapAt = rest + 28 + laws * 6;
  return laws < 64 && mapAt + across * across + AURA_STATE_BYTES <= end ? mapAt : -1;
}

// Methods of City.
export const auraRecord = {
  // The aura the game keeps for a square of 4 x 4 tiles, -127 to 127 (0: nothing counts there,
  // or never worked out).  What is written is saved with the city.
  auraSquare(cx, cy) {
    const across = this.N >> 2;
    const k = (across - 1 - cx) * across + cy;
    return this.ownAura ? this.ownAura.map[k] : this.view.getInt8(this.auraMapAt + k);
  },
  setAuraSquare(cx, cy, value) {
    const across = this.N >> 2;
    const k = (across - 1 - cx) * across + cy;
    if (this.ownAura) {
      this.ownAura.map[k] = value;
    } else {
      this.view.setInt8(this.auraMapAt + k, value);
    }
  },
  // Where the aura's pass stands: { phase, x, y, sum, count, city }.
  auraState() {
    if (this.ownAura) {
      return { ...this.ownAura.state };
    }
    const at = this.auraMapAt + (this.N >> 2) * (this.N >> 2);
    const view = this.view;
    return {
      phase: this.raw[at],
      x: view.getUint32(at + 1, true),
      y: view.getUint32(at + 5, true),
      sum: view.getInt32(at + 9, true),
      count: view.getUint32(at + 13, true),
      city: view.getInt8(at + 17),
    };
  },
  setAuraState(state) {
    if (this.ownAura) {
      this.ownAura.state = { ...state };
      return;
    }
    const at = this.auraMapAt + (this.N >> 2) * (this.N >> 2);
    const view = this.view;
    this.raw[at] = state.phase;
    view.setUint32(at + 1, state.x, true);
    view.setUint32(at + 5, state.y, true);
    view.setInt32(at + 9, state.sum, true);
    view.setUint32(at + 13, state.count >>> 0, true);
    view.setInt8(at + 17, state.city);
  },
};

// The arrays a city without the record keeps instead: no aura yet, the pass at its first sweep's
// first square.
export function ownAuraRecord(N, first) {
  const across = N >> 2;
  return {
    map: new Int8Array(across * across),
    state: { phase: 0, x: first[0], y: first[1], sum: 0, count: 0, city: 0 },
  };
}
