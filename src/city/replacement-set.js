// The city's set of replaced buildings (Customize Your City), as a city file keeps it: a record of
// the file itself, not of the city's data, written by SIMINIT.DLL 0x10006328 and read by
// 0x100059d7.  docs/systems/CUSTOMIZE-NOTES.md has the rules.
//
// The record (the IXF entry 0x79f4702d, 0, 0x99f47014) is a key of three 32-bit numbers, all 0,
// then a 32-bit count, then for each replaced building two keys of three numbers each (type,
// group, number): the occupant's own ({0x207edc0e or 0x220055e1, 0x57e, its number}) and the
// user-made building's override record ({0x856cd19a, 0xba1dbf1e, its number} in BAT.DAT).  The
// pairs come in the order of the game's map, by the occupant's key.  Every city the game ships
// has the empty record, 16 bytes.
import { BAT_GROUP, OVERRIDE_TYPE } from '../assets/user-buildings.js';
import { IXF } from '../formats/ixf.js';

// The entry's numbers in the port's IXF reader's order (type, group, number).
export const SET_ENTRY = { type: 0x79f4702d, group: 0, number: 0x99f47014 };
// The type of the occupant records of OccupantAttribs.IXF, the one a pair names when the port has
// no other (the add-on's records are 0x220055e1).
export const OCCUPANT_TYPE = 0x207edc0e;
const REPLACED_GROUP = 0x57e;

// Reads the record's bytes into { replacements: Map(occupant number -> user-made building's
// number), types: Map(occupant number -> its record's type), others: pairs the port cannot use
// (a key it does not know the shape of), kept as they were }.
export function readReplacementSet(bytes) {
  const replacements = new Map();
  const types = new Map();
  const others = [];
  if (!bytes || bytes.length < 16) {
    return { replacements, types, others };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(12, true);
  for (let k = 0; k < count && 16 + 24 * k + 24 <= bytes.length; k++) {
    const at = 16 + 24 * k;
    const key = [];
    for (let i = 0; i < 6; i++) {
      key.push(view.getUint32(at + 4 * i, true));
    }
    if (key[1] === REPLACED_GROUP && key[3] === OVERRIDE_TYPE && key[4] === BAT_GROUP) {
      replacements.set(key[2], key[5]);
      types.set(key[2], key[0]);
    } else {
      others.push(key);
    }
  }
  return { replacements, types, others };
}

// The record's bytes for a set: { replacements, types, others } as readReplacementSet gives it.
export function replacementSetRecord(set) {
  const pairs = [...set.others];
  for (const [id, number] of set.replacements) {
    pairs.push([
      set.types.get(id) || OCCUPANT_TYPE,
      REPLACED_GROUP,
      id,
      OVERRIDE_TYPE,
      BAT_GROUP,
      number,
    ]);
  }
  // the game's map is ordered by the occupant's key: type, then group, then number
  pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const out = new Uint8Array(16 + 24 * pairs.length);
  const view = new DataView(out.buffer);
  view.setUint32(12, pairs.length, true);
  pairs.forEach((pair, k) => pair.forEach((n, i) => view.setUint32(16 + 24 * k + 4 * i, n, true)));
  return out;
}

// Puts a user-made building (its number in BAT.DAT) in place of an occupant, or with `number`
// null takes it away again.  `type` is the occupant record's type, from the game's list.
export function setReplacement(set, id, number, type = OCCUPANT_TYPE) {
  if (number === null || number === undefined) {
    set.replacements.delete(id);
    set.types.delete(id);
    return;
  }
  set.replacements.set(id, number);
  set.types.set(id, type);
}

// A set with nothing replaced.
export const emptyReplacementSet = () => ({
  replacements: new Map(),
  types: new Map(),
  others: [],
});

// Takes everything out of a set (SIMINIT.DLL 0x10004f9f, the game's Clear Set: every override
// dropped and the map emptied).
export function clearReplacementSet(set) {
  set.replacements.clear();
  set.types.clear();
  set.others.length = 0;
}

// Adds the pairs of `from` to `into`, as the game reads a set from another city's file into its
// own (SIMINIT.DLL 0x100057f9 reads with 0x100059d7 without emptying first, so a pair of `from`
// wins and the rest of `into` stays).  `has(number)` says whether a user-made building is there to
// use: the game drops a pair whose building is not in BAT.DAT (0x10005b95).  Pairs whose shape
// the port does not know are left out.  Returns how many pairs were put in.
export function mergeReplacementSet(into, from, has = () => true) {
  let count = 0;
  for (const [id, number] of from.replacements) {
    if (!has(number)) {
      continue;
    }
    into.replacements.set(id, number);
    into.types.set(id, from.types.get(id) || OCCUPANT_TYPE);
    count++;
  }
  return count;
}

// Takes out of a set every pair whose user-made building `has(number)` says is no longer there, as
// the game does after its Building List Editor takes buildings off the list (SIMINIT.DLL
// 0x10006c35 reverts each such pair through its slot 0xac).  Returns how many were taken out.
export function pruneReplacementSet(set, has) {
  let count = 0;
  for (const [id, number] of [...set.replacements]) {
    if (!has(number)) {
      set.replacements.delete(id);
      set.types.delete(id);
      count++;
    }
  }
  return count;
}

// The set a city file keeps, from the file's bytes (an IXF file): an empty set where it has none.
export function replacementSetOfFile(bytes) {
  const file = new IXF(bytes);
  const entry = file.entries.find(
    (one) =>
      one.type === SET_ENTRY.type &&
      one.group === SET_ENTRY.group &&
      one.number === SET_ENTRY.number,
  );
  return readReplacementSet(entry ? file.get(entry) : null);
}
