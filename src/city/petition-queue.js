// Where a saved city keeps the petitioners' queue (SIMADV.DLL: the petitioner manager's save
// 0x1001e98d and the queue's 0x1002427b, a petition's 0x10024430 and a name's 0x1002a175; the
// load 0x10024316 and 0x1002455d).  docs/ui/PETITIONS-NOTES.md has what the game does with it.
//
// One record of type 0x206c6e7c under the manager's class 0x02619041, instance 0, in every file of
// the game's (24 bytes, an empty queue, in the starter towns and terrains):
//
//   head     the version 1, the number 2, the mark
//   u32      1 (the manager's version)
//   u32      the number of petitions
//   u32 u32  1, 1 (the queue's version, twice)
//   each     the petition's number; its argument (a constant of the code that filed it: for a
//            neighbour's deal the kind's, DEAL_ARGUMENT); the door's handle (0 for one answered:
//            the game makes it afresh when the city is opened, 0x10022fd2); a number always 0;
//            a byte always 0; the life in weeks; the age; the flags (1 answered, 2 kept, 4 timed,
//            8 wanted); then the number of names to put into its words and those names
//   a name   a number (its kind: 4 a neighbour, 3 or 2 a figure), a text (its length, its
//            letters: "%NEIGHBOR%"), two numbers (the first is the neighbour for a neighbour) and
//            the figure

// The record's type, class and instance.
export const PETITION_RECORD = { type: 0x206c6e7c, group: 0x02619041, instance: 0 };

const QUEUE_HEAD = [1, 0, 2, 0, 0xef, 0xbe, 0xad, 0xde];

const QUEUE_FLAG = { answered: 1, kept: 2, timed: 4, wanted: 8 };

// The argument the game files a neighbour's petition with, by kind of deal (buy power, sell
// power, buy water, sell water, export garbage, import garbage; SIMADV.DLL 0x1001a85f to
// 0x1001b3db, checked against every petition about a deal in the game's files).
export const DEAL_ARGUMENT = [
  0x83248fd7, 0x63248ea7, 0x232493d6, 0xc3249313, 0x63249696, 0x232494cf,
];

// The queue of the record between `start` and `end`, or null where the bytes are no queue:
// [{ number, arg, keep, life, age, answered, wanted, names }], `keep` 'held', 'timed' or 'kept'
// (as sim/advisers/petitioners.js names them), `names` [{ kind, name, first, second, value }].
export function readPetitionQueue(raw, view, start, end) {
  if (start + 24 > end || QUEUE_HEAD.some((byte, k) => raw[start + k] !== byte)) {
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
  const queue = [];
  let at = start + 24;
  for (let k = 0; k < count; k++) {
    if (at + 24 > end) {
      return null;
    }
    const flags = raw[at + 19];
    const one = {
      number: view.getUint32(at, true),
      arg: view.getUint32(at + 4, true),
      keep: flags & QUEUE_FLAG.kept ? 'kept' : flags & QUEUE_FLAG.timed ? 'timed' : 'held',
      life: raw[at + 17],
      age: raw[at + 18],
      answered: !!(flags & QUEUE_FLAG.answered),
      wanted: !!(flags & QUEUE_FLAG.wanted),
      names: [],
    };
    const names = view.getUint32(at + 20, true);
    at += 24;
    for (let n = 0; n < names; n++) {
      if (at + 8 > end) {
        return null;
      }
      const length = view.getUint32(at + 4, true);
      if (length > 255 || at + 20 + length > end) {
        return null;
      }
      one.names.push({
        kind: view.getUint32(at, true),
        name: String.fromCharCode(...raw.subarray(at + 8, at + 8 + length)),
        first: view.getUint32(at + 8 + length, true),
        second: view.getUint32(at + 12 + length, true),
        value: view.getUint32(at + 16 + length, true),
      });
      at += 20 + length;
    }
    queue.push(one);
  }
  return at === end ? queue : null;
}

// The record's bytes for a queue as readPetitionQueue() gives it.  The door's handle is written
// as a count from 1 for each petition not answered, as the game's are (it makes them anew when it
// opens the city).
export function packPetitionQueue(queue) {
  let size = 24;
  for (const one of queue) {
    size += 24;
    for (const name of one.names || []) {
      size += 20 + name.name.length;
    }
  }
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  bytes.set(QUEUE_HEAD, 0);
  view.setUint32(8, 1, true);
  view.setUint32(12, queue.length, true);
  view.setUint32(16, 1, true);
  view.setUint32(20, 1, true);
  let at = 24;
  let handle = 0;
  for (const one of queue) {
    view.setUint32(at, one.number >>> 0, true);
    view.setUint32(at + 4, (one.arg || 0) >>> 0, true);
    view.setUint32(at + 8, one.answered ? 0 : ++handle, true);
    bytes[at + 17] = Math.max(0, Math.min(255, one.life || 0));
    bytes[at + 18] = Math.max(0, Math.min(255, one.age || 0));
    bytes[at + 19] =
      (one.answered ? QUEUE_FLAG.answered : 0) |
      (one.keep === 'kept' ? QUEUE_FLAG.kept : 0) |
      (one.keep === 'timed' ? QUEUE_FLAG.timed : 0) |
      (one.wanted ? QUEUE_FLAG.wanted : 0);
    const names = one.names || [];
    view.setUint32(at + 20, names.length, true);
    at += 24;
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
  }
  return bytes;
}

// The names the game puts into a neighbour's offer of a deal (`deal` as city/neighbors.js reads
// one), by the game's own files (checks/checkroundtrip.mjs): a deal the city buys by (buy power
// or water, export garbage) shows the rate, the least a month and the penalty; one it sells by
// (sell power or water, import garbage) the money a month, the size and the penalty, the size of
// imported garbage in tens (three offers; sold water in one; sold power in none, taken as water).
export function dealNames(deal) {
  const selling = deal.kind % 2 === 1;
  const size = deal.kind === 5 ? Math.round(deal.size / 10) : deal.size;
  return [
    { kind: 4, name: '%NEIGHBOR%', first: deal.neighbour, second: 0, value: 0 },
    { kind: 3, name: '%Y%', first: 0, second: 0, value: selling ? deal.monthly : deal.rate },
    selling
      ? { kind: 2, name: '%X%', first: 0, second: 0, value: size }
      : { kind: 3, name: '%W%', first: 0, second: 0, value: deal.least },
    { kind: 3, name: '%Z%', first: 0, second: 0, value: deal.penalty },
  ];
}
