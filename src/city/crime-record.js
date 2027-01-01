// The crime layer's record (SIMSERV.DLL: saved by 0x100073b0, read by 0x100071d5; methods of
// City, see ./city.js).  docs/systems/SERVICES-NOTES.md, "Crime as the game keeps it".
//
// After its head the record holds, in this order:
//   a byte for every square of 2 x 2 tiles, the square's crime as the layer last worked it out,
//     a square's byte at (N / 2 - 1 - sx) * N / 2 + sy as in the other maps of squares;
//   the tile the pass works out next (two 32-bit numbers, x then y, both even);
//   this round's sum of crime and count (each square that some building makes crime in adds four
//     times its crime, and 4);
//   a byte, the city's average crime at the end of the last round (the strike rule's, the
//     history's and the advisers' figure);
//   the crime history (city/history.js, 132 bytes);
//   the list of squares the pass goes through: a 32-bit number, a byte, a 32-bit number, the
//     squares' bounds (four 32-bit numbers), the count twice, then a 16-bit number for every
//     square in the list's order, the square's y in the low byte and its x in the high;
//   and what follows (a plane of squares, the table of building kinds), not read here.
// A file without the record keeps the map, the pass and the list in arrays of its own, which are
// not saved.

// the record's group in the list of records
const CRIME_GROUP = 0x20a7ae7f;

// bytes between the map and the list's first square
const STATE_BYTES = 17;
const HISTORY_BYTES = 132;
const LIST_HEAD = 30;

// Where the record's parts are: { map, state, list } (offsets into the data), or null where the
// data has no record of that shape.
export function findCrimeRecord(raw, view, N, directory, listStart, gridMarks) {
  const H = N >> 1;
  const fits = (from, to) => {
    const list = from + H * H + STATE_BYTES + HISTORY_BYTES + LIST_HEAD;
    return to - from >= H * H + STATE_BYTES + HISTORY_BYTES + LIST_HEAD + 2 * H * H &&
      view.getUint32(list - 8, true) === H * H &&
      view.getUint32(list - 4, true) === H * H
      ? { map: from, state: from + H * H, list }
      : null;
  };
  if (directory) {
    const entry = directory.find((one) => one.group >>> 0 === CRIME_GROUP);
    if (entry) {
      let end = listStart;
      for (const other of directory) {
        if (other.offset > entry.offset && other.offset < end) {
          end = other.offset;
        }
      }
      return fits(entry.offset + 8, end);
    }
  }
  // data without a list of records: the 15th record after the tile grid's mark
  return gridMarks ? fits(gridMarks[0] + 8, gridMarks[1]) : null;
}

// Methods of City.
export const crimeRecord = {
  // The crime the game keeps for a square of 2 x 2 tiles, 0 to 255.  What is written is saved
  // with the city.
  crimeSquare(sx, sy) {
    const half = this.N >> 1;
    const k = (half - 1 - sx) * half + sy;
    return this.ownCrime ? this.ownCrime.map[k] : this.raw[this.crimeRecordAt.map + k];
  },
  setCrimeSquare(sx, sy, value) {
    const half = this.N >> 1;
    const k = (half - 1 - sx) * half + sy;
    if (this.ownCrime) {
      this.ownCrime.map[k] = value;
    } else {
      this.raw[this.crimeRecordAt.map + k] = value;
    }
  },
  // Where the crime layer's pass stands: { x, y, sum, count, average }.
  crimeState() {
    if (this.ownCrime) {
      return { ...this.ownCrime.state };
    }
    const at = this.crimeRecordAt.state;
    const view = this.view;
    return {
      x: view.getUint32(at, true),
      y: view.getUint32(at + 4, true),
      sum: view.getUint32(at + 8, true),
      count: view.getUint32(at + 12, true),
      average: this.raw[at + 16],
    };
  },
  setCrimeState(state) {
    if (this.ownCrime) {
      this.ownCrime.state = { ...state };
      return;
    }
    const at = this.crimeRecordAt.state;
    const view = this.view;
    view.setUint32(at, state.x, true);
    view.setUint32(at + 4, state.y, true);
    view.setUint32(at + 8, state.sum >>> 0, true);
    view.setUint32(at + 12, state.count >>> 0, true);
    this.raw[at + 16] = state.average & 255;
  },
  // The pass's list of squares, in its order: a Uint16Array (y | x << 8) that is the city's own
  // (written back with setCrimeOrder).
  crimeOrder() {
    const half = this.N >> 1;
    if (this.ownCrime) {
      return this.ownCrime.order;
    }
    const out = new Uint16Array(half * half);
    const at = this.crimeRecordAt.list;
    for (let k = 0; k < out.length; k++) {
      out[k] = this.view.getUint16(at + 2 * k, true);
    }
    return out;
  },
  setCrimeOrder(order) {
    if (this.ownCrime) {
      this.ownCrime.order = order;
      return;
    }
    const at = this.crimeRecordAt.list;
    for (let k = 0; k < order.length; k++) {
      this.view.setUint16(at + 2 * k, order[k], true);
    }
  },
};

// The arrays a city without the record keeps instead: no crime yet, the pass at the first
// square, the list in rows.
export function ownCrimeRecord(N) {
  const half = N >> 1;
  const order = new Uint16Array(half * half);
  for (let x = 0, k = 0; x < half; x++) {
    for (let y = 0; y < half; y++) {
      // a byte each, as the file has them: on a map over 512 tiles the pass keeps a list of its
      // own (sim/services/crime-pass.js)
      order[k++] = (y & 255) | ((x & 255) << 8);
    }
  }
  return {
    map: new Uint8Array(half * half),
    state: { x: 0, y: 0, sum: 0, count: 0, average: 0 },
    order,
  };
}
