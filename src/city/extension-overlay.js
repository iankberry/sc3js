// What a city file keeps of the port's pieces beyond the game (app/extensions.js): a record of its
// own beside the game's, which SimCity 3000 passes over.  docs/systems/EXTENSIONS-NOTES.md.
//
// The game opens a city by asking its file for the records it wants by their keys (SIMCITY.DLL
// 0x1000351e); its reader puts every row of the file's list in a table and checks none of them
// (GZResource 0x1000cfee), so a record with a key it never asks for is never read.  The key below
// is used by no file in the game's folder (checked against all 649 of its IXF files, 201,237
// rows).  The game's own save writes the city into a new file and copies it over the old one
// (SIMINIT 0x1000a10a), so a city saved in the game comes back without this record: the stamp
// tells a record from a city changed since apart, and the game page offers to put the zones back
// from the copy it kept (game/frame/zone-tags-kept.js).
//
// The record, little-endian words:
//   'SC3X' (0x58334353), a 16-bit version (1) and a 16-bit kind (1, zone tags)
//   the map's size N
//   the stamp: FNV-1a of every tile's industrial zone code (9 to 11, else 0), row by row
//   the number of runs, then each run as one word: its length in tiles, and its tag in the top byte
// The runs cover the map row by row (y, then x along the row), N x N tiles in all.

// The record's key.
export const OVERLAY_ENTRY = { type: 0x6a3e0c17, group: 0x0ec5e001, number: 0 };

const OVERLAY_MAGIC = 0x58334353;
const OVERLAY_VERSION = 1;
const OVERLAY_ZONE_TAGS = 1;
const OVERLAY_HEAD = 20;

// What an industrial tile may be tagged as: nothing (the game's own zone), clean works only, or
// farms only.
export const TAG = { none: 0, clean: 1, farm: 2 };

// The industrial zone codes (sim/rules.js kindOfZone): light, medium and dense.
const TAG_LIGHT_INDUSTRY = 9;
const TAG_DENSE_INDUSTRY = 11;

// Whether a tag may stand on a tile with this zone code: clean on any of the three industrial zones,
// farms on light industry only (the game's farms are all of the light density).
export const tagFits = (tag, code) =>
  tag === TAG.clean
    ? code >= TAG_LIGHT_INDUSTRY && code <= TAG_DENSE_INDUSTRY
    : tag === TAG.farm
      ? code === TAG_LIGHT_INDUSTRY
      : false;

// The file's row of the record, or undefined.
export const overlayEntryOf = (ixf) =>
  ixf.entries.find(
    (entry) =>
      entry.type === OVERLAY_ENTRY.type &&
      entry.group === OVERLAY_ENTRY.group &&
      entry.number === OVERLAY_ENTRY.number,
  );

// The stamp of a city's industrial zones: FNV-1a over each tile's industrial code, row by row.
export function industryStamp(city) {
  const N = city.N;
  let hash = 0x811c9dc5;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const code = city.zoneAt(x, y);
      hash ^= code >= TAG_LIGHT_INDUSTRY && code <= TAG_DENSE_INDUSTRY ? code : 0;
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  }
  return hash >>> 0;
}

// Whether any tile of the city carries a tag that fits its zone.
export function anyTag(city) {
  const tags = city.zoneTags;
  const N = city.N;
  for (let i = 0; i < tags.length; i++) {
    if (tags[i] && tagFits(tags[i], city.zoneAt(i % N, Math.floor(i / N)))) {
      return true;
    }
  }
  return false;
}

// The record for a city as it stands: its tags as runs, a tag where the zone under it no longer
// takes it written as none.
export function packOverlay(city) {
  const N = city.N;
  const tags = city.zoneTags;
  const runs = [];
  let tag = -1;
  let length = 0;
  for (let i = 0; i < N * N; i++) {
    const t = tags[i] && tagFits(tags[i], city.zoneAt(i % N, Math.floor(i / N))) ? tags[i] : 0;
    if (t === tag && length < 0xffffff) {
      length++;
    } else {
      if (length) {
        runs.push(length | (tag << 24));
      }
      tag = t;
      length = 1;
    }
  }
  if (length) {
    runs.push(length | (tag << 24));
  }
  const bytes = new Uint8Array(OVERLAY_HEAD + 4 * runs.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, OVERLAY_MAGIC, true);
  view.setUint16(4, OVERLAY_VERSION, true);
  view.setUint16(6, OVERLAY_ZONE_TAGS, true);
  view.setUint32(8, N, true);
  view.setUint32(12, industryStamp(city), true);
  view.setUint32(16, runs.length, true);
  runs.forEach((run, k) => view.setUint32(OVERLAY_HEAD + 4 * k, run >>> 0, true));
  return bytes;
}

// Reads a record (`bytes`) for a city: { status, tags, dropped }.  status is 'kept' where the
// city's industrial zones are as they were when the record was written, 'changed' where they are
// not (the tags are kept only on tiles whose zone still takes them; `dropped` counts the others),
// and 'unreadable' for a record this reader cannot read (another version, a damaged one): no tags,
// and the record is written back as it came.
export function readOverlay(bytes, city) {
  const N = city.N;
  const tags = new Uint8Array(N * N);
  const unreadable = { status: 'unreadable', tags, dropped: 0 };
  if (bytes.length < OVERLAY_HEAD) {
    return unreadable;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(16, true);
  if (
    view.getUint32(0, true) !== OVERLAY_MAGIC ||
    view.getUint16(4, true) !== OVERLAY_VERSION ||
    view.getUint16(6, true) !== OVERLAY_ZONE_TAGS ||
    view.getUint32(8, true) !== N ||
    bytes.length !== OVERLAY_HEAD + 4 * count
  ) {
    return unreadable;
  }
  let at = 0;
  for (let k = 0; k < count; k++) {
    const run = view.getUint32(OVERLAY_HEAD + 4 * k, true);
    const length = run & 0xffffff;
    const tag = run >>> 24;
    if (at + length > N * N || (tag !== TAG.none && tag !== TAG.clean && tag !== TAG.farm)) {
      return unreadable;
    }
    if (tag) {
      tags.fill(tag, at, at + length);
    }
    at += length;
  }
  if (at !== N * N) {
    return unreadable;
  }
  const status = view.getUint32(12, true) === industryStamp(city) ? 'kept' : 'changed';
  let dropped = 0;
  for (let i = 0; i < tags.length; i++) {
    if (tags[i] && !tagFits(tags[i], city.zoneAt(i % N, Math.floor(i / N)))) {
      tags[i] = 0;
      dropped++;
    }
  }
  return { status, tags, dropped };
}
