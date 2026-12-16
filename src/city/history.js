// The city's history as a saved city keeps it: the sixteen figures the game's Graphs window draws,
// each with its last 12 months, 10 years and 10 decades.  docs/ui/HISTORY-NOTES.md has what was
// read in the game's code and where each one is kept.
//
// Each figure is one object of the game's own (SIMMISC.DLL 0x10033556, one copy in every DLL),
// kept by the part of the simulation it belongs to and saved inside that part's record
// (0x10033e90 / 0x10033f5b): 12 months, 10 years and 10 decades of 32-bit whole numbers, newest
// first, then the figure the graph is drawn against (its "scale"): 33 numbers, 132 bytes.

// The bytes of one figure in a saved city.
const SERIES_BYTES = 132;

// How many months, years and decades a figure keeps.
export const KEPT = { months: 12, years: 10, decades: 10 };

// The sixteen figures in the order of the Graphs window's tick boxes (three to a row, the manual
// p. 68), each with:
//   group   the record (the class of the part of the simulation) it is saved in
//   at      where it starts: [from, bytes], from 'start' (after the record's head) or 'end' (before
//           the record's end), bytes a number or a function of the map's side N
//   fixed   the figure a fixed graph is drawn against (its values are held to it), or
//   least   the least a graph that scales itself is drawn against (SIMMISC 0x10033885: the
//           greatest of the 32 values x 1.1, rounded, not below this)
// Where each was read is in HISTORY-NOTES.md.
export const SERIES = [
  { key: 'approval', group: 0xc259c02d, at: ['end', 132], fixed: 260 },
  { key: 'pollution', group: 0xc0a81498, at: ['start', (N) => 3 * N * N + 119], fixed: 100 },
  { key: 'crime', group: 0x20a7ae7f, at: ['start', (N) => (N * N) / 4 + 17], fixed: 260 },
  { key: 'residents', group: 0xc106c4f5, at: ['start', 86], least: 10000 },
  { key: 'education', group: 0xc106c4f5, at: ['start', 218], fixed: 150 },
  { key: 'health', group: 0xc106c4f5, at: ['start', 350], fixed: 89 },
  { key: 'landValue', group: 0xc0ab8a88, at: ['end', 132], fixed: 260 },
  { key: 'traffic', group: 0x029ca804, at: ['start', (N) => (13 * N * N) / 4 + 13], fixed: 220 },
  { key: 'funds', group: 0xa11bcc54, at: ['end', 556], least: 200 },
  { key: 'citySize', group: 0xe11bddf6, at: ['end', 664], least: 100000 },
  { key: 'commerce', group: 0xe11bddf6, at: ['end', 532], least: 10000 },
  { key: 'industry', group: 0xe11bddf6, at: ['end', 400], least: 10000 },
  { key: 'unemployment', group: 0xe11bddf6, at: ['end', 268], fixed: 100 },
  { key: 'nationalPop', group: 0xe11bddf6, at: ['end', 136], least: 10000 },
  { key: 'power', group: 0xe0afdf68, at: ['start', 524], least: 10 },
  { key: 'water', group: 0x02bf0033, at: ['end', 196], fixed: 100 },
];

// The factor a graph that scales itself is drawn against (SIMMISC 0x1003c648: 1.1 as a float).
export const SCALE_FACTOR = Math.fround(1.1);

// The record a figure is kept in, by group, in a city's list of records (city.directory).
const historyRecord = (city, group) =>
  city.directory ? city.directory.find((entry) => entry.group === group) || null : null;

// A record's own bytes, without its head and the labels a few of the game's files put round it
// ("Residential Layer Start" ... "Residential Layer End": a length and the words): [start, end].
// The head is 8 bytes: two 16-bit numbers and 0xDEADBEEF.
export function recordBody(raw, view, start, end) {
  let from = start + 8;
  let to = end;
  const label = (at) => {
    const n = at + 4 <= raw.length ? view.getUint32(at, true) : 0;
    if (n < 4 || n > 64 || at + 4 + n > raw.length) {
      return null;
    }
    let words = '';
    for (let k = 0; k < n; k++) {
      const c = raw[at + 4 + k];
      if (c < 32 || c > 126) {
        return null;
      }
      words += String.fromCharCode(c);
    }
    return words;
  };
  const first = label(from);
  if (first && / Start$/.test(first)) {
    from += 4 + first.length;
  }
  // the closing label: its length stands just before its words, which end the record
  for (let n = 8; n <= 40; n++) {
    const at = to - n - 4;
    if (at >= from && view.getUint32(at, true) === n) {
      const words = label(at);
      if (words && / End$/.test(words)) {
        to = at;
        break;
      }
    }
  }
  return [from, to];
}

// The greatest of a figure's 32 values.
const greatest = (one) => Math.max(0, ...one.months, ...one.years, ...one.decades);

// The figure a graph that scales itself is drawn against now (SIMMISC 0x10033885): the greatest
// value times 1.1, rounded (the processor rounds a half to even), held below 2^32 and not below
// the least.
export function autoScale(one, least) {
  const v = Math.min(greatest(one) * SCALE_FACTOR, 2 ** 32 - 1);
  const floor = Math.floor(v);
  const half = v - floor;
  const rounded = half > 0.5 || (half === 0.5 && floor % 2 === 1) ? floor + 1 : floor;
  return Math.max(least, rounded);
}

// Where each figure is in a city's unpacked data, or -1 where its record is missing or does not
// hold one that makes sense (its scale is not the fixed one, or is below the least of one that
// scales itself, or a value is over a fixed scale).  { key: at }
export function findHistory(city) {
  const out = {};
  const { raw, view, N } = city;
  const listStart = city.directory ? view.getUint32(4, true) : 0;
  for (const one of SERIES) {
    out[one.key] = -1;
    const entry = historyRecord(city, one.group);
    if (!entry) {
      continue;
    }
    let end = listStart;
    for (const other of city.directory) {
      if (other.offset > entry.offset && other.offset < end) {
        end = other.offset;
      }
    }
    const [from, to] = recordBody(raw, view, entry.offset, end);
    const bytes = typeof one.at[1] === 'function' ? one.at[1](N) : one.at[1];
    const at = one.at[0] === 'start' ? from + bytes : to - bytes;
    if (at < from || at + SERIES_BYTES > to) {
      continue;
    }
    const scale = view.getUint32(at + SERIES_BYTES - 4, true);
    let ok = one.fixed ? scale === one.fixed : scale >= one.least;
    for (let k = 0; ok && k < 32; k++) {
      const v = view.getUint32(at + 4 * k, true);
      if (one.fixed && v > one.fixed) {
        ok = false;
      }
    }
    if (ok) {
      out[one.key] = at;
    }
  }
  return out;
}

// A figure with nothing kept yet: every value 0, drawn against its fixed scale or its least.
function freshSeries(one) {
  return {
    months: new Array(KEPT.months).fill(0),
    years: new Array(KEPT.years).fill(0),
    decades: new Array(KEPT.decades).fill(0),
    scale: one.fixed || one.least,
  };
}

// The city's history: { key: { months, years, decades, scale } } for all sixteen, newest first,
// each read from the file where it keeps one and fresh where it does not, `places`, where each
// was read (findHistory), and `asRead`, each figure as it was read (so that one nothing has
// changed is not written back with its scale worked out again).  A figure that scales itself has its scale worked out again as the game
// does when it reads one (0x10033e90 ends by calling 0x10033885).
export function readHistory(city) {
  const places = findHistory(city);
  const series = {};
  const asRead = {};
  for (const one of SERIES) {
    const at = places[one.key];
    if (at < 0) {
      series[one.key] = freshSeries(one);
      continue;
    }
    const u32 = (k) => city.view.getUint32(at + 4 * k, true);
    const kept = {
      months: Array.from({ length: KEPT.months }, (_, k) => u32(k)),
      years: Array.from({ length: KEPT.years }, (_, k) => u32(KEPT.months + k)),
      decades: Array.from({ length: KEPT.decades }, (_, k) => u32(KEPT.months + KEPT.years + k)),
      scale: u32(32),
    };
    if (!one.fixed) {
      kept.scale = autoScale(kept, one.least);
    }
    series[one.key] = kept;
    asRead[one.key] = JSON.stringify(kept);
  }
  return { series, places, asRead };
}

// Writes the history back over the places it was read from (the same 132 bytes each, so every
// record keeps its size).  A figure the file had no place for, or that is as it was read, is not
// written: a city saved before a month has passed keeps its bytes.
export function writeHistory(city, history) {
  const { view } = city;
  for (const one of SERIES) {
    const at = history.places[one.key];
    const kept = history.series[one.key];
    if (at === undefined || at < 0 || !kept) {
      continue;
    }
    if (history.asRead && history.asRead[one.key] === JSON.stringify(kept)) {
      continue;
    }
    const values = [...kept.months, ...kept.years, ...kept.decades, kept.scale];
    values.forEach((v, k) =>
      view.setUint32(at + 4 * k, Math.max(0, Math.min(2 ** 32 - 1, Math.round(v))) >>> 0, true),
    );
  }
}
