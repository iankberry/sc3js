// What the city file's writing (./city-writing.js) and reading (./city.js) share: record types and
// the building records and the simulator's record as the game writes them.

// The type of the record most of the simulator's parts save under, and the class of the three
// network lists (instances 1 to 3; an empty list has no record), for the list of records.
export const LAYER_RECORD = 0x206c6e7c;

export const NET_LISTS = 0x2147c2dd;

// The bytes at the start of the neighbours' object, after its head, that are a record of their
// own (./neighbors.js keeps them as they are).
export const NEIGHBORS_HEAD = 20;

// The simulator's own record in a city file (entry 617e198d, number 4001), which the game reads
// when it opens the file (SIMCITY.DLL 0x1000351e): a version and the mark every object has, in a
// version-3 one a label, five numbers, who saved it, the map's three sizes, the city's and the
// mayor's names, then the day of the year (1 on 1 January), the year, a number, the year the city
// began and three switches.  The game sets its clock from the day and the year (0x1000546b).
export const CARD_TYPE = 0x617e198d;

// The record of a building made here, as the game writes one (SIMGEOM.DLL 0x1001d611): where it
// stands, its flags, family, class, type and id, the year and the day of the year it was built
// (flag 00400000), its st word, then its own figures, each a key and a number (flag 00800000),
// for those it has: the figures the game keeps on such a building (a power plant's lifespan, a
// jail's inmates ...) that the simulation set (City.setProp, Sim.dateNew).
export function newRecord(building) {
  const dated = !!(building.flags & 0x00400000);
  const props = building.props && building.props.size ? [...building.props] : [];
  const flags = props.length ? building.flags | 0x00800000 : building.flags & ~0x00800000;
  const head = [building.pos, namedFlags(flags, building.name), building.fam, building.cls];
  head.push(building.typ, building.id);
  const words = [];
  if (dated) {
    words.push(building.year, building.yday);
  }
  words.push(building.st);
  if (props.length) {
    words.push(props.length);
    for (const [key, value] of props) {
      words.push(key, value);
    }
  }
  return joinRecord(wordBytes(head), nameBytes(building.name), wordBytes(words));
}

// The flag of a building record that says a name of the building's own follows its id: the name
// a player typed over its Query window's (SIMGEOM.DLL's record, SAVED-CITY-NOTES.md), a length of
// 32 bits and its letters, one byte each.
export const NAMED = 0x00200000;

// A record's flags with NAMED set where the building has a name of its own, cleared where not.
const namedFlags = (flags, name) => (name ? flags | NAMED : flags & ~NAMED) >>> 0;

const wordBytes = (words) => {
  const bytes = new Uint8Array(4 * words.length);
  const view = new DataView(bytes.buffer);
  words.forEach((word, i) => view.setUint32(4 * i, word >>> 0, true));
  return bytes;
};

// The name's part of a record: none for a building without one.
const nameBytes = (name) => {
  if (!name) {
    return new Uint8Array(0);
  }
  const bytes = new Uint8Array(4 + name.length);
  new DataView(bytes.buffer).setUint32(0, name.length, true);
  for (let i = 0; i < name.length; i++) {
    bytes[4 + i] = name.charCodeAt(i) & 0xff;
  }
  return bytes;
};

const joinRecord = (...parts) => {
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
};

// A building's record as the file had it (`record`), with the name the building has now where it
// was typed over since: the head's flag set or cleared and the name's part put in place of the old
// one.  The rest of the record is as it was.
export function withName(record, building) {
  const was = building.fileName || '';
  const now = building.name || '';
  if (was === now) {
    return record;
  }
  const view = new DataView(record.buffer, record.byteOffset, record.byteLength);
  const head = record.slice(0, 24);
  new DataView(head.buffer).setUint32(4, namedFlags(view.getUint32(4, true), now), true);
  const rest = record.subarray(24 + (was ? 4 + was.length : 0));
  return joinRecord(head, nameBytes(now), rest);
}

// Where the city's name is in the simulator's record (the mayor's follows it), or -1.
export function cardNamesAt(card) {
  if (!card || card.length < 12) {
    return -1;
  }
  const view = new DataView(card.buffer, card.byteOffset, card.byteLength);
  const after = (at) => (at + 4 <= card.length ? at + 4 + view.getUint32(at, true) : card.length);
  if (view.getUint32(4, true) !== 0xdeadbeef) {
    return -1;
  }
  let at = 8;
  if (view.getUint16(2, true) >= 3) {
    at = after(at);
  }
  at = after(at + 20) + 12;
  return after(after(at)) + 16 + 2 <= card.length ? at : -1;
}

// Where the day of the year is in that record (the year follows it), or -1 if it does not read.
export function cardDateAt(card) {
  const view = new DataView(card.buffer, card.byteOffset, card.byteLength);
  // the place after a text: a length of 32 bits and its letters
  const after = (at) => (at + 4 <= card.length ? at + 4 + view.getUint32(at, true) : card.length);
  if (card.length < 12 || view.getUint32(4, true) !== 0xdeadbeef) {
    return -1;
  }
  let at = 8;
  if (view.getUint16(2, true) >= 3) {
    at = after(at);
  }
  at = after(at + 20);
  at = after(after(at + 12));
  if (at + 8 > card.length) {
    return -1;
  }
  const day = view.getUint32(at, true);
  const year = view.getUint32(at + 4, true);
  return day >= 1 && day <= 366 && year >= 1 && year < 10000 ? at : -1;
}
