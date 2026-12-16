// The year's books the Charts window draws its two pies from, as a saved city keeps them:
//  - the power layer's (SIMUTIL.DLL, saved at 0x100045ec): the power each kind of plant gave in
//    each of the last 12 months, and what was sold to neighbours, in a ring of 12 rows of 10
//    (0 the neighbours, then the plants by kind: 1 coal, 2 fusion, 3 gas, 4 microwave, 5 nuclear,
//    6 oil, 7 solar, 8 waste to energy, 9 wind), the row of this month, and the 12 months' sums;
//  - the pollution layer's (SIMECO.DLL, saved at 0x10006abb): the garbage made, taken in, sent
//    out, recycled, burned in incinerators, burned for power and buried in each month of the year
//    (Jan to Dec, 64-bit), and the 12 months' sums.
// docs/ui/HISTORY-NOTES.md says where they were read; every bundled city's sums agree with its
// months.
import { recordBody } from './history.js';
import { directoryStart, recordEnd } from './directory.js';

// The plant kinds the power ring keeps, by building family (the ring's columns).
export const PLANT_COLUMN = new Map([
  [12111, 1],
  [12116, 2],
  [12113, 3],
  [12114, 4],
  [12115, 5],
  [12112, 6],
  [12117, 7],
  [12853, 8],
  [12118, 9],
]);

// The garbage books' columns, in the order they are kept.
export const GARBAGE_COLUMNS = [
  'made',
  'imported',
  'exported',
  'recycled',
  'burned',
  'toEnergy',
  'buried',
];

const POWER_GROUP = 0xe0afdf68;

const POLLUTION_GROUP = 0xc0a81498;

// Where the garbage books lie in the pollution layer's record: the sums 3 N^2 + 37 bytes in, the
// months 270 bytes after them.
const BOOK_SUMS_AT = (N) => 3 * N * N + 37;

const BOOK_MONTHS_AFTER = 270;

// A record's body [from, to], or null.
function bodyOf(city, group) {
  const { raw, view, directory } = city;
  const entry = directory ? directory.find((e) => e.group === group) : null;
  if (!entry) {
    return null;
  }
  const end = recordEnd(directory, entry.offset, directoryStart(raw, view));
  return recordBody(raw, view, entry.offset, end);
}

const u64 = (view, at) => view.getUint32(at, true) + view.getUint32(at + 4, true) * 2 ** 32;

function setU64(view, at, value) {
  const v = Math.max(0, Math.round(value));
  view.setUint32(at, v % 2 ** 32, true);
  view.setUint32(at + 4, Math.floor(v / 2 ** 32), true);
}

// Fresh books: { power: { slot, ring (12 x 10) }, garbage: { months (12 x 7) } }.
function freshBooks() {
  return {
    power: { slot: 0, ring: Array.from({ length: 12 }, () => new Array(10).fill(0)) },
    garbage: { months: Array.from({ length: 12 }, () => new Array(7).fill(0)) },
  };
}

// A column's sum over the 12 months.
export const columnSum = (rows, k) => rows.reduce((sum, row) => sum + row[k], 0);

// The books a city keeps, or fresh ones where it keeps none (or keeps them where they are not
// found: the sums must agree with the months).  `places` says where each was read, -1 where not.
export function readBooks(city) {
  const books = freshBooks();
  const places = { power: -1, garbage: -1 };
  const { view } = city;
  const power = bodyOf(city, POWER_GROUP);
  if (power && power[0] + 524 <= power[1]) {
    const at = power[0];
    const slot = view.getUint32(at, true);
    const ring = [];
    for (let r = 0; r < 12; r++) {
      const row = [];
      for (let k = 0; k < 10; k++) {
        row.push(view.getUint32(at + 4 + (r * 10 + k) * 4, true));
      }
      ring.push(row);
    }
    let agrees = slot < 12;
    for (let k = 0; k < 10 && agrees; k++) {
      agrees = columnSum(ring, k) >>> 0 === view.getUint32(at + 484 + k * 4, true);
    }
    if (agrees) {
      books.power = { slot, ring };
      places.power = at;
    }
  }
  const garbage = bodyOf(city, POLLUTION_GROUP);
  const N = city.N;
  if (garbage && garbage[0] + BOOK_SUMS_AT(N) + BOOK_MONTHS_AFTER + 672 <= garbage[1]) {
    const sums = garbage[0] + BOOK_SUMS_AT(N);
    const from = sums + BOOK_MONTHS_AFTER;
    const months = [];
    for (let m = 0; m < 12; m++) {
      const row = [];
      for (let k = 0; k < 7; k++) {
        row.push(u64(view, from + (m * 7 + k) * 8));
      }
      months.push(row);
    }
    let agrees = true;
    for (let k = 0; k < 7 && agrees; k++) {
      agrees = columnSum(months, k) === u64(view, sums + k * 8);
    }
    if (agrees) {
      books.garbage = { months };
      places.garbage = sums;
    }
  }
  return { books, places };
}

// Writes the books back where they were read (a city whose books were not found keeps its bytes).
export function writeBooks(city, books, places) {
  const { view } = city;
  if (places.power >= 0) {
    const at = places.power;
    const { slot, ring } = books.power;
    view.setUint32(at, slot, true);
    ring.forEach((row, r) =>
      row.forEach((v, k) => view.setUint32(at + 4 + (r * 10 + k) * 4, v >>> 0, true)),
    );
    for (let k = 0; k < 10; k++) {
      view.setUint32(at + 484 + k * 4, columnSum(ring, k) >>> 0, true);
    }
  }
  if (places.garbage >= 0) {
    const sums = places.garbage;
    const from = sums + BOOK_MONTHS_AFTER;
    const { months } = books.garbage;
    months.forEach((row, m) => row.forEach((v, k) => setU64(view, from + (m * 7 + k) * 8, v)));
    for (let k = 0; k < 7; k++) {
      setU64(view, sums + k * 8, columnSum(months, k));
    }
  }
}
