// Writing a city back in the game's format: the big chunk serialized, the records joined, the
// whole file packed (methods of City, see ./city.js; docs/formats/CITY-WRITING-NOTES.md describes
// the file).
import { refpackCompress } from '../formats/refpack.js';
import { ADVISER_ORDER, adviserEntry, packAdviserList } from './adviser-lists.js';
import { packDirectory } from './directory.js';
import { packNeighbors } from './neighbors.js';
import { PETITION_RECORD, packPetitionQueue } from './petition-queue.js';
import { writeResidents } from './residents.js';
import { packRewards } from './rewards.js';
import { STATE_ENTRY, stateEntryOf } from './scenario-state.js';
import { OVERLAY_ENTRY } from './extension-overlay.js';
import { replacementSetRecord, SET_ENTRY } from './replacement-set.js';
import { writeStrikes } from './service-strikes.js';
import { writeParadeRecord } from './parade-record.js';
import { writeBooks } from './books.js';
import { writeBudgetSums } from './budget-sums.js';
import { writeHistory } from './history.js';
import { LAYER_RECORD, NEIGHBORS_HEAD, NET_LISTS, newRecord, withName } from './city-records.js';

// A building's record as the file had it, with its st word as the building has it now (a copy
// only where the word changed).
function withState(record, building) {
  if (building.stAt === undefined) {
    return record;
  }
  const view = new DataView(record.buffer, record.byteOffset, record.byteLength);
  if (view.getUint32(building.stAt, true) === building.st >>> 0) {
    return record;
  }
  const copy = record.slice();
  new DataView(copy.buffer).setUint32(building.stAt, building.st >>> 0, true);
  return copy;
}

// The record the game's Load window reads (formats/city-preview.js), written anew on saving only
// for a city that says how (`previewRecord`, a new city's).
const PREVIEW_TYPE = 0x62f42635;

// The record of the three add-on sets a city uses: the building set, the flora set and the
// landscape, each a number of 32 bits (0 for the game's own).  The game's is number 1 of the type
// (in the entry's group field); another of the type is a mod's own and is kept as it is.
const SETS_TYPE = 0x4525a6e2;

// The sets record for `sets` ({ building, flora, landscape }, hex ids or null), `length` long.
function setsRecord(sets, length) {
  const out = new Uint8Array(Math.max(12, length));
  const view = new DataView(out.buffer);
  [sets.building, sets.flora, sets.landscape].forEach((id, i) => {
    view.setUint32(4 * i, id ? parseInt(id, 16) >>> 0 : 0, true);
  });
  return out;
}

// The Load window's record with new names: after its 16 bytes of head and five numbers, the
// mayor's name and the city's, each a length of 32 bits and its letters (formats/city-preview.js).
function previewRenamed(record, { name, mayor }) {
  const view = new DataView(record.buffer, record.byteOffset, record.byteLength);
  const at = 16 + 20;
  if (record.length < at + 8) {
    return record;
  }
  const mayorEnd = at + 4 + view.getUint32(at, true);
  if (mayorEnd + 4 > record.length) {
    return record;
  }
  const nameEnd = mayorEnd + 4 + view.getUint32(mayorEnd, true);
  if (nameEnd > record.length) {
    return record;
  }
  const text = (words) => {
    const out = new Uint8Array(4 + words.length);
    new DataView(out.buffer).setUint32(0, words.length, true);
    out.set(
      Uint8Array.from(words, (ch) => ch.charCodeAt(0) & 255),
      4,
    );
    return out;
  };
  const parts = [record.subarray(0, at), text(mayor), text(name), record.subarray(nameEnd)];
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

// Methods of City (see ./city.js).
export const cityWriting = {
  // ----- writing -----
  // The unpacked city data with the building and network sections rebuilt from this.buildings and
  // this.nets, the neighbours from this.neighbors and the residents by age from this.residents.
  // Everything else is carried over byte for byte (the tree and zone planes are edited in place).
  serialize() {
    const raw = this.raw;
    const marks = this.marks;
    // the budget's sums of money, over the bytes they were read from (./budget-sums.js)
    if (this.budgetBook) {
      writeBudgetSums(this, this.budgetBook);
    }
    // the strikes, over the bytes they were read from
    if (this.strikeDays) {
      writeStrikes(raw, this.view, this.strikePlaces, this.strikeDays);
    }
    // the parade's scheduler, over the record it was read from (city/parade-record.js)
    if (this.paradeState) {
      writeParadeRecord(raw, this.view, this.paradeAt, this.paradeState);
    }
    if (this.residents) {
      writeResidents(raw, this.view, this.residentsEnd, this.residents, this.room);
    }
    // the history, over the places it was read from (city/history.js)
    if (this.history) {
      writeHistory(this, this.history);
    }
    // the year's books of power and garbage, likewise (city/books.js)
    if (this.chartBooks) {
      writeBooks(this, this.chartBooks.books, this.chartBooks.places);
    }
    // each building's last trip, over its whole lot as the game writes it (SimTransit.dll
    // 0x10006a72), where it is not already what the file says; a tile with no building keeps its
    // bits
    if (this.trafficAt >= 0) {
      for (const building of this.buildings) {
        if (
          building.trip === undefined ||
          this.tripAt(building.x, building.y) === (building.trip ? 0 : 1)
        ) {
          continue;
        }
        for (let j = 0; j < (building.d || 1); j++) {
          for (let i = 0; i < (building.w || 1); i++) {
            this.setTrip(building.x + i, building.y + j, building.trip);
          }
        }
      }
    }
    const parts = [];
    const u32 = (...values) => {
      const bytes = new Uint8Array(4 * values.length);
      const view = new DataView(bytes.buffer);
      values.forEach((size, i) => view.setUint32(4 * i, size >>> 0, true));
      return bytes;
    };
    parts.push(raw.subarray(0, marks[1] + 8)); // terrain, then the building list's header
    // one built here: with the date it was built where it has one, and its own figures where it
    // has any (newRecord); a name typed over in the Query window goes into either (withName)
    for (const building of this.buildings) {
      parts.push(
        building.recordStart !== undefined
          ? withName(
              withState(raw.subarray(building.recordStart, building.recordEnd), building),
              building,
            )
          : newRecord(building),
      );
    }
    parts.push(
      raw.subarray(marks[2], marks[2] + 8),
      u32(this.buildings.length),
      raw.subarray(marks[2] + 12, marks[3]),
    );
    const head = raw.subarray(this.countsMark, this.countsMark + 8);
    // the part each network list was written as (none for an empty one), and the parts that
    // stand where a record of the file started: for the list of records
    const netParts = [null, null, null];
    const stands = new Map();
    for (const list of this.nets) {
      if (!list.length) {
        continue;
      }
      const bytes = new Uint8Array(8 + 8 * list.length);
      netParts[this.nets.indexOf(list)] = bytes;
      const view = new DataView(bytes.buffer);
      bytes.set(head, 0);
      list.forEach((size, i) => {
        view.setUint32(8 + 8 * i, size.pos >>> 0, true);
        view.setUint32(12 + 8 * i, ((size.hi << 16) | size.id) >>> 0, true);
      });
      parts.push(bytes);
    }
    parts.push(head, u32(this.nets[0].length, this.nets[1].length, this.nets[2].length));
    // the rest as it was, with the City Planner's record rebuilt where it is when there is
    // anything to write into it (it lies after the networks and the neighbours in every file)
    const record = this.rewardRecord;
    const rest = (from) => {
      if (record && this.rewardItems && record.start >= from) {
        const packed = packRewards(raw, record, this.rewardItems);
        stands.set(packed, record.start);
        parts.push(raw.subarray(from, record.start), packed, raw.subarray(record.end));
      } else {
        parts.push(raw.subarray(from));
      }
    };
    if (this.neighbors) {
      // (two records: the object's head with the 20 bytes kept as they are, then the
      // neighbours' own)
      const packed = packNeighbors(this.neighbors);
      const own = packed.subarray(NEIGHBORS_HEAD);
      stands.set(own, this.neighborsMark + 8 + NEIGHBORS_HEAD);
      parts.push(
        raw.subarray(this.countsMark + 20, this.neighborsMark + 8),
        packed.subarray(0, NEIGHBORS_HEAD),
        own,
      );
      rest(this.neighborsEnd);
    } else {
      rest(this.countsMark + 20);
    }
    return this.joinRecords(parts, netParts, stands);
  },
  // Joins the parts of the unpacked data serialize() made, with the advisers' lists written from
  // this.adviserTopics and the list of records at the end written again, so that every record is
  // where the list says (./directory.js).  `netParts` are the parts of the three network lists,
  // `stands` the parts that took the place of a record, with where that record started.  Data
  // that came without a list that holds goes out without one, as it came.
  joinRecords(parts, netParts, stands) {
    const raw = this.raw;
    const directory = this.directory;
    const listStart = directory ? this.view.getUint32(4, true) : raw.length;
    // each part with where its bytes were in the file's data (-1: bytes made here)
    let segs = parts.map((bytes) => ({
      bytes,
      from: bytes.buffer === raw.buffer ? bytes.byteOffset - raw.byteOffset : -1,
      stands: stands.has(bytes) ? stands.get(bytes) : -1,
    }));
    // puts `bytes` in the place of the file's bytes from `start` to `end`
    const replace = (start, end, bytes) => {
      const at = segs.findIndex(
        (seg) => seg.from >= 0 && seg.from <= start && seg.from + seg.bytes.length >= end,
      );
      if (at < 0) {
        return false;
      }
      const seg = segs[at];
      segs.splice(
        at,
        1,
        { bytes: seg.bytes.subarray(0, start - seg.from), from: seg.from, stands: -1 },
        { bytes, from: -1, stands: start },
        { bytes: seg.bytes.subarray(end - seg.from), from: end, stands: -1 },
      );
      return true;
    };
    // the loans' part of the budget's record, which grows or shrinks with the loans
    const loans = this.packLoans();
    if (loans) {
      replace(loans.start, loans.end, loans.bytes);
    }
    if (directory) {
      // without the old list at the end, and with the two numbers at the start made again
      replace(listStart, raw.length, new Uint8Array(0));
      replace(0, 8, new Uint8Array(8));
    }
    // the advisers' lists: each in the place of the file's, or after the last record
    const added = [];
    // the petitioners' queue likewise
    if (this.petitionQueue) {
      const bytes = packPetitionQueue(this.petitionQueue);
      const record = this.petitionRecord;
      if (!(record && replace(record.start, record.end, bytes)) && directory) {
        const seg = { bytes, from: -1, stands: -1 };
        added.push({ ...PETITION_RECORD, seg });
        segs.splice(
          segs.findIndex((one) => one.stands === listStart),
          0,
          seg,
        );
      }
    }
    if (this.adviserTopics) {
      const lists = this.adviserLists || {};
      for (const who of ADVISER_ORDER) {
        const topics = this.adviserTopics[who] || (lists[who] ? lists[who].topics : []);
        const bytes = packAdviserList(topics);
        if (lists[who] && replace(lists[who].start, lists[who].end, bytes)) {
          continue;
        }
        const seg = { bytes, from: -1, stands: -1 };
        added.push({ ...adviserEntry(who), seg });
        if (directory) {
          // before the (emptied) place of the old list
          segs.splice(
            segs.findIndex((one) => one.stands === listStart),
            0,
            seg,
          );
        } else {
          segs.push(seg);
        }
      }
    }
    segs = segs.filter((seg) => seg.bytes.length || seg.stands === listStart);
    let size = 0;
    for (const seg of segs) {
      seg.at = size;
      size += seg.bytes.length;
    }
    let list = null;
    if (directory) {
      // where each record starts now: a network list by its part, a record whose place was taken
      // by the part that stands there, any other by the kept bytes it starts in
      const entries = [];
      let lost = false;
      for (const entry of directory) {
        const net = entry.group === NET_LISTS && entry.type === LAYER_RECORD ? entry.instance : 0;
        if (net >= 1 && net <= 3) {
          continue;
        }
        const seg =
          segs.find((one) => one.stands === entry.offset) ||
          segs.find(
            (one) =>
              one.from >= 0 &&
              one.from <= entry.offset &&
              entry.offset < one.from + one.bytes.length,
          );
        if (!seg) {
          lost = true;
          break;
        }
        entries.push({
          ...entry,
          offset: seg.at + (seg.stands === entry.offset ? 0 : entry.offset - seg.from),
        });
      }
      for (const { seg, ...entry } of added) {
        entries.push({ ...entry, offset: seg.at });
      }
      netParts.forEach((bytes, k) => {
        const seg = bytes && segs.find((one) => one.bytes === bytes);
        if (seg) {
          entries.push({ type: LAYER_RECORD, group: NET_LISTS, instance: k + 1, offset: seg.at });
        }
      });
      if (!lost) {
        list = packDirectory(entries);
        const head = new DataView(segs[0].bytes.buffer);
        head.setUint32(0, entries.length, true);
        head.setUint32(4, size, true);
      } else {
        // a record whose start is not to be found (none of the game's files has one): the old
        // list goes out as it was
        segs[0].bytes.set(raw.subarray(0, 8));
        list = raw.subarray(listStart);
      }
    }
    const out = new Uint8Array(size + (list ? list.length : 0));
    for (const seg of segs) {
      out.set(seg.bytes, seg.at);
    }
    if (list) {
      out.set(list, size);
    }
    return out;
  },
  // A complete city file: the original container with the big chunk replaced.  `preview`, where
  // given, is the Load window's record to write in place of the one the file had (app/save-file.js
  // writes the city's figures and map into it).
  toFile({ preview = null } = {}) {
    const file = this.ixf;
    const raw = this.serialize();
    const packed = refpackCompress(raw);
    const old = file.get(this.bigEntry);
    const chunk = new Uint8Array(24 + packed.length);
    const chunkView = new DataView(chunk.buffer);
    chunk.set(old.subarray(0, 12));
    chunkView.setUint32(12, packed.length + 4, true);
    chunkView.setUint32(16, raw.length, true);
    chunkView.setUint32(20, packed.length + 4, true);
    chunk.set(packed, 24);
    // the scenario in progress (city/scenario-state.js), in the place of the record the file had
    // or as an entry added at the end of the list
    const stateEntry = this.scenarioState || this.scenarioOver ? stateEntryOf(file) : null;
    const added = [];
    if (this.scenarioState && !stateEntry) {
      added.push({ ...STATE_ENTRY, data: this.scenarioState });
    }
    // the beyond-the-game record (./extension-overlay.js): in the place of the file's, or added
    const overlay = this.overlayData();
    const overlayEntry = this.overlayEntry;
    if (overlay && !overlayEntry) {
      added.push({ ...OVERLAY_ENTRY, data: overlay });
    }
    // the set of replaced buildings (./replacement-set.js), written as the game's save writes it
    // whatever it holds; a file without the record gets one
    const replacementSet = replacementSetRecord(this.replacementSet);
    const replacementEntry = this.replacementEntry;
    if (!replacementEntry) {
      added.push({ ...SET_ENTRY, data: replacementSet });
    }
    const order = file.entries
      .map((e, i) => ({ entry: e, index: i }))
      .filter(
        (slot) =>
          slot.entry.length ||
          slot.entry === replacementEntry ||
          (slot.entry === stateEntry && this.scenarioState) ||
          (slot.entry === overlayEntry && overlay),
      )
      .sort((a, b) => a.entry.offset - b.entry.offset);
    const rows = file.entries.length;
    const listEnd = 4 + 20 * rows;
    const first = order.length ? order[0].entry.offset : file.bytes.length;
    for (const slot of order) {
      slot.data =
        slot.entry === this.bigEntry
          ? chunk
          : slot.entry === this.cardEntry
            ? this.card
            : slot.entry === stateEntry
              ? this.scenarioState || new Uint8Array(0)
              : slot.entry === overlayEntry
                ? overlay
                : slot.entry === replacementEntry
                  ? replacementSet
                  : slot.entry.type === PREVIEW_TYPE && preview
                    ? preview
                    : slot.entry.type === PREVIEW_TYPE && this.previewRecord
                      ? this.previewRecord()
                      : slot.entry.type === PREVIEW_TYPE && this.renamed
                        ? previewRenamed(file.get(slot.entry), this.renamed)
                        : slot.entry.type === SETS_TYPE &&
                            slot.entry.group === 1 &&
                            this.setsChanged
                          ? setsRecord(this.sets, slot.entry.length)
                          : file.get(slot.entry);
    }
    added.forEach((one, k) => order.push({ entry: one, index: rows + k, data: one.data }));
    // the list of entries grows by a row for each entry added; what follows the rows before the
    // first entry's bytes (the empty row that ends the list) follows them still
    const grow = 20 * added.length;
    const head = first + grow;
    let size = head;
    for (const slot of order) {
      size += slot.data.length;
    }
    const out = new Uint8Array(size);
    const outView = new DataView(out.buffer);
    out.set(file.bytes.subarray(0, Math.min(listEnd, first)));
    if (first > listEnd) {
      out.set(file.bytes.subarray(listEnd, first), listEnd + grow);
    }
    let offset = head;
    for (const slot of order) {
      out.set(slot.data, offset);
      const row = 4 + 20 * slot.index;
      if (slot.index >= rows) {
        outView.setUint32(row, slot.entry.type, true);
        outView.setUint32(row + 4, slot.entry.group, true);
        outView.setUint32(row + 8, slot.entry.number, true);
      }
      outView.setUint32(row + 12, offset, true);
      outView.setUint32(row + 16, slot.data.length, true);
      offset += slot.data.length;
    }
    return out;
  },
};
