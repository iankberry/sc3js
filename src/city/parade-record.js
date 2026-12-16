// Where a saved city keeps its parade's scheduler (SIMDSTR.DLL: the parade's save 0x1002027f;
// disasters/parade.js has what the game does with it).
//
// One record of 46 bytes, type 0xe1f6abe2 under the parade's class 0xc4c90997, instance 0, in every
// city of the game's Unlimited edition (none in the starter towns):
//
//   head     the version 2, the number 2, the mark
//   u32      the scheduler's state (1 ready; 13 to 18 the petition asked; 19 agreed; 0 held)
//   u8       a parade under way (1) or not
//   u32      the config (0: the one line the country's settings have)
//   u32 u32  the tile the parade starts from
//   u8       its heading (0 toward x-1, 8 toward y-1, 0x10 toward x+1, 0x18 toward y+1)
//   u32 x 4  the first and last tiles of its street (x0, y0, x1, y1)
//   u32      the month of the last parade, as the year times 12 and the month (1 to 12)
//
// Craterville keeps a petition asked (state 17) and Seoul a parade in November 1957.  A file whose
// parade never looked for a street keeps 0xcd in its place (Berlin): it is written back as read.

// The record's type, class and instance.
export const PARADE_RECORD = { type: 0xe1f6abe2, group: 0xc4c90997, instance: 0 };

const PARADE_HEAD = [2, 0, 2, 0, 0xef, 0xbe, 0xad, 0xde];

const PARADE_SIZE = 46;

// Where each figure is, from the record's start.
const PARADE_AT = {
  state: 8,
  running: 12,
  config: 13,
  x: 17,
  y: 21,
  dir: 25,
  x0: 26,
  y0: 30,
  x1: 34,
  y1: 38,
  last: 42,
};

// The headings the game keeps.
const PARADE_HEADINGS = new Set([0, 8, 0x10, 0x18]);

// The record's place in the data, or -1: `directory` the data's list of records, `listStart` where
// the list begins.
export function findParadeRecord(directory, listStart) {
  if (!directory) {
    return -1;
  }
  const entry = directory.find(
    (one) =>
      one.type >>> 0 === PARADE_RECORD.type &&
      one.group >>> 0 === PARADE_RECORD.group &&
      one.instance === PARADE_RECORD.instance,
  );
  if (!entry) {
    return -1;
  }
  let end = listStart;
  for (const other of directory) {
    if (other.offset > entry.offset && other.offset < end) {
      end = other.offset;
    }
  }
  return end - entry.offset === PARADE_SIZE ? entry.offset : -1;
}

// The scheduler the record at `at` keeps: { state, running, config, route, last }, `route` { x, y,
// dir, x0, y0, x1, y1 } or null where the street's figures are none the game writes (never
// looked for).  Null where the bytes are no such record.
export function readParadeRecord(raw, view, at) {
  if (at < 0 || at + PARADE_SIZE > raw.length) {
    return null;
  }
  if (PARADE_HEAD.some((byte, k) => raw[at + k] !== byte)) {
    return null;
  }
  const u32 = (k) => view.getUint32(at + PARADE_AT[k], true);
  const route = {
    x: u32('x'),
    y: u32('y'),
    dir: raw[at + PARADE_AT.dir],
    x0: u32('x0'),
    y0: u32('y0'),
    x1: u32('x1'),
    y1: u32('y1'),
  };
  const sane =
    PARADE_HEADINGS.has(route.dir) &&
    route.x0 <= route.x1 &&
    route.y0 <= route.y1 &&
    route.x1 < 65536 &&
    route.y1 < 65536 &&
    (route.x0 < route.x1 || route.y0 < route.y1);
  return {
    state: u32('state'),
    running: raw[at + PARADE_AT.running] !== 0,
    config: u32('config'),
    route: sane ? route : null,
    last: u32('last'),
  };
}

// Writes the scheduler into the record at `at`, in place: `parade` as readParadeRecord gives it
// (a street of null leaves the file's figures as they were).
export function writeParadeRecord(raw, view, at, parade) {
  if (at < 0 || !parade) {
    return;
  }
  const set = (k, v) => view.setUint32(at + PARADE_AT[k], v >>> 0, true);
  set('state', parade.state);
  raw[at + PARADE_AT.running] = parade.running ? 1 : 0;
  set('config', parade.config || 0);
  if (parade.route) {
    for (const k of ['x', 'y', 'x0', 'y0', 'x1', 'y1']) {
      set(k, parade.route[k]);
    }
    raw[at + PARADE_AT.dir] = parade.route.dir;
  }
  set('last', parade.last);
}
