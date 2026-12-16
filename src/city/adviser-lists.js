// Where a saved city keeps each adviser's list of topics (SIMADV.DLL: every adviser's save
// 0x1001d310 and load 0x1001d251, the list's 0x10002b6b and 0x10002bfe, a topic's 0x10002d32 and
// 0x10002e5d).  docs/ui/ADVISER-TOPICS-NOTES.md has the layout and what the game does with it.
//
// One record for each adviser, of type 0x013dee82, under the adviser's own class, instance 11:
//
//   head     the version 1, the number 2, the mark
//   u32      1 (the adviser's version)
//   u32      the number of topics
//   u32 u32  1, 1 (the list's and the topic's versions)
//   topics   each: the message's number, the headline's handle on the ticker (0 with none on it),
//            the slot, then five bytes (1 for an invention; one always 0; the life; the age; the
//            flags: 1 read, 2 kept, 4 renews, 8 heard at the last look), then the number of names
//            to put into its words and those names
//   a name   a number, a text (its length, its letters: "%X%"), two numbers, a value

// The record's type, and its instance under each adviser's class.
const ADVISER_LIST = 0x013dee82;

const LIST_INSTANCE = 11;

// The advisers' classes, in the order the simulator makes them (SIMCITY.DLL 0x10006480), which is
// the order of their records in every file of the game's and of their looks.
export const ADVISER_CLASS = {
  utilities: 0x022e288e,
  health: 0xc28d0f40,
  safety: 0x828d0a2f,
  environment: 0x828d04eb,
  planner: 0xc28d0b6e,
  transportation: 0x028d0fc5,
  finance: 0x628d0c45,
};

export const ADVISER_ORDER = Object.keys(ADVISER_CLASS);

const HEAD = [1, 0, 2, 0, 0xef, 0xbe, 0xad, 0xde];

const FLAG = { read: 1, keep: 2, renew: 4, heard: 8 };

// The topics of the record between `start` and `end`, or null where the bytes are no list:
// [{ advice, handle, slot, invention, spare, life, age, read, keep, renew, heard, names }], `names`
// the bytes of the names to put into the words (kept as they are) or null.
export function readAdviserList(raw, view, start, end) {
  if (start + 24 > end || HEAD.some((byte, k) => raw[start + k] !== byte)) {
    return null;
  }
  if (
    view.getUint32(start + 8, true) !== 1 ||
    view.getUint32(start + 16, true) !== 1 ||
    view.getUint32(start + 20, true) !== 1
  ) {
    return null;
  }
  const count = view.getUint32(start + 12, true);
  const topics = [];
  let at = start + 24;
  for (let k = 0; k < count; k++) {
    if (at + 21 > end) {
      return null;
    }
    const flags = raw[at + 16];
    const names = view.getUint32(at + 17, true);
    const topic = {
      advice: view.getUint32(at, true),
      handle: view.getUint32(at + 4, true),
      slot: view.getUint32(at + 8, true),
      invention: raw[at + 12] === 1,
      spare: raw[at + 13],
      life: raw[at + 14],
      age: raw[at + 15],
      read: !!(flags & FLAG.read),
      keep: !!(flags & FLAG.keep),
      renew: !!(flags & FLAG.renew),
      heard: !!(flags & FLAG.heard),
      names: null,
    };
    at += 21;
    const from = at;
    for (let n = 0; n < names; n++) {
      if (at + 8 > end) {
        return null;
      }
      at += 8 + view.getUint32(at + 4, true) + 12;
      if (at > end) {
        return null;
      }
    }
    if (names) {
      topic.names = { count: names, bytes: raw.slice(from, at) };
    }
    topics.push(topic);
  }
  return at === end ? topics : null;
}

// The record's bytes for a list of topics (as readAdviserList gives them).
export function packAdviserList(topics) {
  let size = 24;
  for (const topic of topics) {
    size += 21 + (topic.names ? topic.names.bytes.length : 0);
  }
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  bytes.set(HEAD, 0);
  view.setUint32(8, 1, true);
  view.setUint32(12, topics.length, true);
  view.setUint32(16, 1, true);
  view.setUint32(20, 1, true);
  let at = 24;
  for (const topic of topics) {
    view.setUint32(at, topic.advice >>> 0, true);
    view.setUint32(at + 4, topic.handle >>> 0, true);
    view.setUint32(at + 8, topic.slot >>> 0, true);
    bytes[at + 12] = topic.invention ? 1 : 0;
    bytes[at + 13] = topic.spare || 0;
    bytes[at + 14] = Math.min(255, topic.life || 0);
    bytes[at + 15] = Math.min(255, topic.age || 0);
    bytes[at + 16] =
      (topic.read ? FLAG.read : 0) |
      (topic.keep ? FLAG.keep : 0) |
      (topic.renew ? FLAG.renew : 0) |
      (topic.heard ? FLAG.heard : 0);
    view.setUint32(at + 17, topic.names ? topic.names.count : 0, true);
    at += 21;
    if (topic.names) {
      bytes.set(topic.names.bytes, at);
      at += topic.names.bytes.length;
    }
  }
  return bytes;
}

// The names a topic's words take, as a topic keeps them (topic.names: { count, bytes }), from
// [{ kind, name, first, second, value }] (each: the kind, the mark in the words, "%X%", two
// numbers, the value; the game's kinds: 2 a number, 3 a sum of money, 4 a neighbour), or null for
// none.
export function packTopicNames(names) {
  if (!names || !names.length) {
    return null;
  }
  const size = names.reduce((sum, name) => sum + 20 + name.name.length, 0);
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const name of names) {
    const length = name.name.length;
    view.setUint32(at, name.kind >>> 0, true);
    view.setUint32(at + 4, length, true);
    for (let k = 0; k < length; k++) {
      bytes[at + 8 + k] = name.name.charCodeAt(k) & 0xff;
    }
    view.setUint32(at + 8 + length, (name.first || 0) >>> 0, true);
    view.setUint32(at + 12 + length, (name.second || 0) >>> 0, true);
    view.setUint32(at + 16 + length, (name.value || 0) >>> 0, true);
    at += 20 + length;
  }
  return { count: names.length, bytes };
}

// The names a topic keeps (topic.names), as [{ kind, name, first, second, value }]; [] for none
// or for bytes that do not hold them.  The value is read signed.
export function readTopicNames(names) {
  const out = [];
  if (!names || !names.bytes) {
    return out;
  }
  const bytes = names.bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  for (let n = 0; n < names.count; n++) {
    if (at + 8 > bytes.length) {
      return [];
    }
    const length = view.getUint32(at + 4, true);
    if (at + 20 + length > bytes.length) {
      return [];
    }
    out.push({
      kind: view.getUint32(at, true),
      name: String.fromCharCode(...bytes.subarray(at + 8, at + 8 + length)),
      first: view.getUint32(at + 8 + length, true),
      second: view.getUint32(at + 12 + length, true),
      value: view.getInt32(at + 16 + length, true),
    });
    at += 20 + length;
  }
  return out;
}

// Finds the advisers' lists in a city's unpacked data: { utilities: { start, end, topics }, ... }
// for each adviser whose record is there, or null where there is none.  With the list of records
// (`directory`, ./directory.js) each is found under its adviser's class.  Without it (a city this
// viewer made from a terrain) they are the data's objects that read as lists, where there are
// seven: in the game's order, as in every file of the game's.
export function findAdviserLists(raw, view, marks, directory, listStart) {
  const out = {};
  if (directory) {
    for (const who of ADVISER_ORDER) {
      const entry = directory.find(
        (one) =>
          one.type === ADVISER_LIST &&
          one.group === ADVISER_CLASS[who] &&
          one.instance === LIST_INSTANCE,
      );
      if (!entry) {
        continue;
      }
      let end = listStart;
      for (const other of directory) {
        if (other.offset > entry.offset && other.offset < end) {
          end = other.offset;
        }
      }
      const topics = readAdviserList(raw, view, entry.offset, end);
      if (topics) {
        out[who] = { start: entry.offset, end, topics };
      }
    }
    return Object.keys(out).length ? out : null;
  }
  const found = [];
  marks.forEach((mark, k) => {
    const end = k + 1 < marks.length ? marks[k + 1] : raw.length;
    const topics = readAdviserList(raw, view, mark, end);
    if (topics) {
      found.push({ start: mark, end, topics });
    }
  });
  if (found.length !== ADVISER_ORDER.length) {
    return null;
  }
  ADVISER_ORDER.forEach((who, k) => {
    out[who] = found[k];
  });
  return out;
}

// The directory entry of an adviser's list.
export const adviserEntry = (who) => ({
  type: ADVISER_LIST,
  group: ADVISER_CLASS[who],
  instance: LIST_INSTANCE,
});
