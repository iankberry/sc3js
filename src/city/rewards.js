// Where a saved city keeps its rewards and business deals: the City Planner's own record
// (SIMADV.DLL, save 0x100073b3, load 0x100071ed).  docs/systems/REWARDS-NOTES.md has the layout.
//
// The record is one object of the unpacked city data: its head (a version, then the mark), a
// count, then for each reward or deal that is unlocked or built the key of the building it is
// (type 0x207edc0e, group 0x57e, its number) and two bytes, built and unlocked.  The game writes
// only those with a byte set; a key it does not know is skipped when the city is read.

// The key's first two parts: every building's.
const BUILDING_TYPE = 0x207edc0e;

const BUILDING_GROUP = 0x57e;

// The record's place in the file's list of records at its end, under which the City Planner keeps
// it: the city layer interface and the City Planner's own class.
const LAYER = 0x206c6e7c;

const CITY_PLANNER = 0xc28d0b6e;

// The bytes of one entry: the key's three numbers, then built and unlocked.
const ENTRY = 14;

// Whether an entry is the game's own: a building's key and two bytes of 0 or 1.
function gameEntry(raw, view, at) {
  return (
    view.getUint32(at, true) === BUILDING_TYPE &&
    view.getUint32(at + 4, true) === BUILDING_GROUP &&
    raw[at + 12] <= 1 &&
    raw[at + 13] <= 1
  );
}

// Whether an entry is one a mod adds to the record: sc3kre's landmark locks (LANDMARK_LOCKS.md in
// its re/analysis) put a landmark unlocked by its rules here as the landmark's key, 0 and 'L'.
// The game skips any key that is not a reward's, and so do the City Planner's rules here.
const modEntry = (raw, at) => raw[at + 12] === 0 && raw[at + 13] === 0x4c;

// Whether the object between `start` and `end` reads as the City Planner's record.  `known` says
// the list of records names it: then any entry goes, as the game passes over any it does not
// know; looked for by its shape, every entry must be the game's own or a mod's of that shape.
function looksLikeRecord(raw, view, start, end, known = false) {
  if (start + 12 > end) {
    return false;
  }
  const count = view.getUint32(start + 8, true);
  if (end - start !== 12 + count * ENTRY) {
    return false;
  }
  for (let k = 0; k < count && !known; k++) {
    const at = start + 12 + k * ENTRY;
    if (!gameEntry(raw, view, at) && !modEntry(raw, at)) {
      return false;
    }
  }
  return true;
}

// Finds the City Planner's record in the unpacked city data: { start, end, items }, items being
// [{ id, built, unlocked }] in the file's order, or null when the file has none.  The list of
// records at the end of the file says where it is in a file the game wrote; a file an older build
// of this port wrote may have moved it without rewriting the list, so then the objects are looked
// through for one of its shape.  An empty record is too common a shape to be found that way: in
// data without a list (a city an older build of this port made from a terrain, whose pattern
// keeps an empty one) it is found by its place, the object just before the City Planner's own
// list of topics, as the game keeps it in every one of its files (`plannerList`, where that list
// starts).
export function findRewards(raw, view, marks, plannerList = -1) {
  const endOf = (mark) => {
    const i = marks.indexOf(mark);
    return i >= 0 && i + 1 < marks.length ? marks[i + 1] : raw.length;
  };
  let start = -1;
  const last = marks[marks.length - 1];
  for (let at = last; at + 16 <= raw.length; at++) {
    if (view.getUint32(at, true) === LAYER && view.getUint32(at + 4, true) === CITY_PLANNER) {
      const to = view.getUint32(at + 12, true);
      if (marks.includes(to) && looksLikeRecord(raw, view, to, endOf(to), true)) {
        start = to;
      }
      break;
    }
  }
  if (start < 0 && plannerList > 0) {
    const k = marks.indexOf(plannerList);
    if (k > 0 && looksLikeRecord(raw, view, marks[k - 1], plannerList)) {
      start = marks[k - 1];
    }
  }
  if (start < 0) {
    for (const mark of marks) {
      const end = endOf(mark);
      if (view.getUint32(mark + 8, true) > 0 && looksLikeRecord(raw, view, mark, end)) {
        start = mark;
        break;
      }
    }
  }
  if (start < 0) {
    return null;
  }
  const end = endOf(start);
  const items = [];
  const others = [];
  for (let at = start + 12; at < end; at += ENTRY) {
    if (gameEntry(raw, view, at)) {
      items.push({ id: view.getUint32(at + 8, true), built: raw[at + 12], unlocked: raw[at + 13] });
    } else {
      others.push(raw.slice(at, at + ENTRY));
    }
  }
  return { start, end, items, others };
}

// The record's bytes for these entries ([{ id, built, unlocked }]), with the head it had, and
// after them the entries that are not the game's (record.others) as the file had them, where the
// mod that wrote them puts its own.
export function packRewards(raw, record, items) {
  const others = record.others || [];
  const out = new Uint8Array(12 + (items.length + others.length) * ENTRY);
  const view = new DataView(out.buffer);
  out.set(raw.subarray(record.start, record.start + 8));
  view.setUint32(8, items.length + others.length, true);
  others.forEach((entry, k) => out.set(entry, 12 + (items.length + k) * ENTRY));
  items.forEach((item, k) => {
    const at = 12 + k * ENTRY;
    view.setUint32(at, BUILDING_TYPE, true);
    view.setUint32(at + 4, BUILDING_GROUP, true);
    view.setUint32(at + 8, item.id >>> 0, true);
    out[at + 12] = item.built ? 1 : 0;
    out[at + 13] = item.unlocked ? 1 : 0;
  });
  return out;
}
