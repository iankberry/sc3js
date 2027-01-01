// A saved city (.sc3), starter town (.st3), terrain (.sct) or scenario (.snr): reading one, the
// layers and lists the rest of the code works on, and writing it back in the game's format.
// docs/formats/SAVED-CITY-NOTES.md and docs/formats/CITY-WRITING-NOTES.md describe the file.
import { IXF } from '../formats/ixf.js';
import { refpack } from '../formats/refpack.js';
import { findAdviserLists } from './adviser-lists.js';
import { dateOf, dayOf } from './calendar.js';
import { readDirectory, recordEnd } from './directory.js';
import { NEIGHBORS_VERSION, readNeighbors } from './neighbors.js';
import { PETITION_RECORD, readPetitionQueue } from './petition-queue.js';
import { findParadeRecord, readParadeRecord } from './parade-record.js';
import { findResidents, readResidents } from './residents.js';
import { findRewards } from './rewards.js';
import { anyTag, overlayEntryOf, packOverlay, readOverlay, tagFits } from './extension-overlay.js';
import { findStrikeRecords, readStrikes } from './service-strikes.js';
import { CARD_TYPE, cardDateAt, cardNamesAt } from './city-records.js';
import { cityWriting } from './city-writing.js';
import { crimeRecord, findCrimeRecord, ownCrimeRecord } from './crime-record.js';
import { auraRecord, findAuraRecord, ownAuraRecord } from './aura-record.js';
import { extend } from '../util/extend.js';
import { readReplacementSet, SET_ENTRY } from './replacement-set.js';
import { readBudgetSums } from './budget-sums.js';
import { isMapSize } from './map-sizes.js';

// The kinds of zone the budget's record keeps a tax rate for, the number of each one's valve and
// the bytes of each (taxRateAt).
const TAXED = ['r', 'c', 'i'];
const TAX_VALVE = [3000, 5000, 8000];
const TAX_BYTES = 109;
// The departments the same record keeps the funding of, in its order, and the bytes of each
// (fundingAt).
const FUNDED = [
  ['education', 0x02922a5d],
  ['health', 0x42922a6c],
  ['fire', 0x62963928],
  ['roads', 0x8290f605],
  ['police', 0xa2963983],
  ['transit', 0xc290f609],
];
const FUNDED_BYTES = 117;
// Where the number of loans is in the budget's record, counted from the funds, the bytes of a
// loan, of what follows the loans and the most loans a record may hold (see loans).
// The record of the game's graphs, which ends with the national population (nationalPop).
const NATIONAL_GROUP = 0xe11bddf6;
const LOANS_AT = 1253;
const LOAN_BYTES = 25;
const LOAN_TAIL = 64;
const LOANS_MOST = 64;
// The bytes the land value layer keeps after its map: where its pass stands, the average and its
// sums, and the average's history.
const VALUE_TAIL = 154;
// The bits of x and of y in a building's or a network piece's position word: eleven each, x from
// bit 0 and y from bit 11, so a map may be 2,048 tiles a side (the game's own are 256 at most).
const POS_XY = 0x7ff;

// ---------- Saved city ----------
export class City {
  // Reads a saved city (.sc3), starter town (.st3) or scenario from its bytes: the map's grids, the
  // networks, the buildings with their own figures, the date and the funds.  `unpacked`, when
  // given, is the unpacked city data to use in place of the file's (a new city, city/new-city.js).
  constructor(bytes, unpacked = null) {
    const file = (this.ixf = new IXF(bytes));
    const cityEntry = (this.bigEntry = file.entries.find(
      (entry) => entry.type === 0x035f62a4 && entry.group === 1,
    ));
    // add-on sets this city uses: three slots = building set, flora set, landscape (land colours).
    // The game's record is number 1 of its kind; a mod may keep a record of its own beside it
    // under the same type (sc3kre's building styles, 0x5354594c), which is not the sets.
    this.sets = { building: null, flora: null, landscape: null };
    const setsEntry = file.entries.find((entry) => entry.type === 0x4525a6e2 && entry.group === 1);
    if (setsEntry) {
      const data = file.get(setsEntry);
      const setId = (i) => {
        if (i * 4 + 4 > data.length) {
          return null;
        }
        const value =
          (data[i * 4] |
            (data[i * 4 + 1] << 8) |
            (data[i * 4 + 2] << 16) |
            (data[i * 4 + 3] << 24)) >>>
          0;
        return value ? value.toString(16).padStart(8, '0') : null;
      };
      this.sets = { building: setId(0), flora: setId(1), landscape: setId(2) };
    }
    // the city's data, packed, after 24 bytes of which the fifth word is its size unpacked: the
    // whole size, where the packed data itself has room for 24 bits of it (a map of 896 tiles or
    // more unpacks to over 16 MB)
    const packed = file.get(cityEntry);
    const whole = packed[16] | (packed[17] << 8) | (packed[18] << 16) | (packed[19] << 24);
    const raw = (this.raw = unpacked || refpack(packed, 24, whole >>> 0));
    const view = (this.view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength));
    const marks = (this.marks = []);
    for (let i = 4; i + 4 <= raw.length; i++) {
      if (raw[i] === 0xef && raw[i + 1] === 0xbe && raw[i + 2] === 0xad && raw[i + 3] === 0xde) {
        marks.push(i - 4);
      }
    }
    let gridMark = -1;
    for (const mark of marks) {
      const sizeA = view.getUint32(mark + 8, true);
      const sizeB = view.getUint32(mark + 12, true);
      if (raw[mark] === 3 && sizeA === sizeB && isMapSize(sizeA)) {
        gridMark = mark;
        this.N = sizeA;
        break;
      }
    }
    if (gridMark < 0) {
      throw new Error('map grid not found');
    }
    this.gridMark = gridMark;
    const N = this.N;
    const cornersAcross = N + 1;
    let terrainAt = marks[0] + 8;
    // "DirtBag Start" label in terrain-only files
    if (raw[marks[0] + 2] === 3) {
      terrainAt += 4 + view.getUint32(terrainAt, true);
    }
    terrainAt += 4;
    // height of each tile corner
    this.land = raw.subarray(terrainAt, terrainAt + cornersAcross * cornersAcross);
    // water surface height at each corner
    this.water = raw.subarray(
      terrainAt + cornersAcross * cornersAcross,
      terrainAt + 2 * cornersAcross * cornersAcross,
    );
    // The water tiles the game keeps closed to ships (the DirtBag's blocked cells, SIMDIRT
    // BlockCell 0x1000e470): after the water heights one byte, the sea's level, then a bit a tile,
    // row by row in building coordinates.  In the game's own cities the bits are the pier bases
    // and the marinas' tiles (docs/systems/PORTS-NOTES.md); this build sets them as the game does,
    // where it builds a pier base or a marina, and never clears them (`setBlocked`).
    const blockedAt = terrainAt + 2 * cornersAcross * cornersAcross + 1;
    this.blocked =
      blockedAt + (N * N) / 8 <= (marks[1] === undefined ? raw.length : marks[1])
        ? raw.subarray(blockedAt, blockedAt + (N * N) / 8)
        : null;
    const tilesAt = gridMark + 16;
    // per tile: tree kind (high nibble) and count (low nibble)
    this.flora = raw.subarray(tilesAt, tilesAt + N * N);
    this.zone = raw.subarray(tilesAt + N * N, tilesAt + 2 * N * N); // per tile: zone code
    // the terrain and tile grids are stored turned a quarter-turn relative to building/road
    // coordinates
    this.landAt = (file, y) => this.land[(N - file) * cornersAcross + y];
    this.waterAt = (file, y) => this.water[(N - file) * cornersAcross + y];
    this.floraAt = (file, y) => this.flora[(N - 1 - file) * N + y];
    this.zoneAt = (file, y) => this.zone[(N - 1 - file) * N + y];
    // buildings
    this.buildings = [];
    let at = marks[1] + 8;
    const end = marks[2];
    while (at + 28 <= end) {
      const recordStart = at;
      const building = {
        pos: view.getUint32(at, true),
        flags: view.getUint32(at + 4, true),
        fam: view.getUint32(at + 8, true),
        cls: view.getUint32(at + 12, true),
        typ: view.getUint32(at + 16, true),
        id: view.getUint32(at + 20, true),
      };
      at += 24;
      if (building.flags & 0x00200000) {
        const count = view.getUint32(at, true);
        at += 4;
        building.name = String.fromCharCode(...raw.subarray(at, at + count));
        // the name as the record has it: one typed over in the Query window is written anew
        // (city-writing.js, withName)
        building.fileName = building.name;
        at += count;
      }
      // the year it was built and the day of that year (1 to 366)
      if (building.flags & 0x00400000) {
        building.year = view.getUint32(at, true);
        building.yday = view.getUint32(at + 4, true);
        at += 8;
      }
      building.st = view.getUint32(at, true);
      // where the st word stands in the record: a record kept as the file had it is saved with
      // the word as it is now (Make Historical changes it on any building)
      building.stAt = at - recordStart;
      at += 4;
      // the building's own figures, each a key and a number (a power plant's lifespan in months, a
      // pump's capacity ...)
      if (building.flags & 0x00800000) {
        const count = view.getUint32(at, true);
        at += 4;
        building.props = new Map();
        for (let k = 0; k < count; k++) {
          building.props.set(view.getUint32(at, true), view.getUint32(at + 4, true));
          at += 8;
        }
      }
      // texts of its own, each a key and a string (a stadium's team)
      if (building.flags & 0x01000000) {
        let count = view.getUint32(at, true);
        at += 4;
        building.texts = new Map();
        while (count--) {
          const length = view.getUint32(at + 4, true);
          building.texts.set(
            view.getUint32(at, true),
            String.fromCharCode(...raw.subarray(at + 8, at + 8 + length)),
          );
          at += 8 + length;
        }
      }
      if (building.flags & 0x02000000) {
        const count = view.getUint32(at, true);
        at += 4 + 8 * count;
      }
      building.x = building.pos & POS_XY;
      building.y = (building.pos >>> 11) & POS_XY;
      building.z = (building.pos >>> 22) & 0xff;
      building.w = building.flags & 0x3f;
      building.d = (building.flags >>> 6) & 0x3f;
      building.recordStart = recordStart;
      building.recordEnd = at; // where this record sits in the unpacked data
      this.buildings.push(building);
    }
    if (at !== end) {
      throw new Error('building list did not parse cleanly');
    }
    // network lists (8-byte records): 0 surface (roads, rail, highways, power lines), 1 water
    // pipes, 2 subway.  A list is only written when it has records; the object after the lists
    // holds the three counts.
    this.nets = [[], [], []];
    // the counts object sits just before the tile grid
    const countsIndex = marks.indexOf(gridMark) - 1;
    if (countsIndex < 3 || raw[marks[countsIndex]] !== 4) {
      throw new Error('network counts not found');
    }
    this.countsMark = marks[countsIndex];
    let listIndex = 3;
    for (let k = 0; k < 3; k++) {
      const count = view.getUint32(marks[countsIndex] + 8 + 4 * k, true);
      if (!count) {
        continue;
      }
      if (listIndex >= countsIndex || marks[listIndex + 1] - marks[listIndex] - 8 !== count * 8) {
        throw new Error('network list ' + k + ' does not match its count');
      }
      for (let recordAt = marks[listIndex] + 8; recordAt < marks[listIndex + 1]; recordAt += 8) {
        const pos = view.getUint32(recordAt, true);
        const value = view.getUint32(recordAt + 4, true);
        this.nets[k].push({
          pos,
          x: pos & POS_XY,
          y: (pos >>> 11) & POS_XY,
          z: (pos >>> 22) & 0xff,
          id: value & 0xffff,
          hi: value >>> 16,
        });
      }
      listIndex++;
    }
    if (listIndex !== countsIndex) {
      throw new Error('network lists did not parse cleanly');
    }
    // City funds: a signed 32-bit number in the version-9 object that follows the tile grid, 165
    // bytes after that object's 6.25 bytes per tile.  The next two numbers are 0 and 3 in every
    // bundled file, which is how the place is checked.
    // The same object starts with the traffic on every tile (docs/systems/TRAFFIC-NOTES.md): three
    // planes of N x N bytes as the game last showed them (roads and rails, highways, the subway), a
    // bit for every tile and the history of the city's average traffic (N x N / 4 + 145 bytes),
    // then the same three planes as they stand today, with this month's trips added.
    this.fundsAt = -1;
    this.trafficAt = -1;
    for (let i = marks.indexOf(gridMark) + 1; i < marks.length; i++) {
      const mark = marks[i];
      const end = i + 1 < marks.length ? marks[i + 1] : raw.length;
      const at = mark + 8 + N * N * 6 + (N * N) / 4 + 165;
      if (raw[mark] === 9 && raw[mark + 1] === 0) {
        if (
          at + 12 <= end &&
          view.getUint32(at + 4, true) === 0 &&
          view.getUint32(at + 8, true) === 3
        ) {
          this.fundsAt = at;
          this.trafficAt = mark + 8;
        }
        break;
      }
    }
    // Each building's last trip as the file keeps it for the building's first tile (tripAt): true
    // where it arrived, false where it failed, left out where none was tried.  The simulation
    // keeps it there (sim/transport/traffic.js) and the zone developers read it
    // (sim/growth/developer.js): an abandoned building is lived in again only after a trip that
    // arrived.  serialize() writes it back.
    if (this.trafficAt >= 0) {
      for (const building of this.buildings) {
        const trip = this.tripAt(building.x, building.y);
        if (trip !== 2) {
          building.trip = trip === 0;
        }
      }
    }
    // Today's date is in the simulator's own record (`cardDateAt`), from which the game sets its
    // clock when it opens the file.  The three small objects after the funds object are lists
    // (`count`, then records that start with a Julian day); in most bundled cities the first
    // record of all three is today as well, but in some it is an earlier day (Berlin's lists say
    // 3 January 2067 and its record 9 February, the date the game's Load window shows), so they
    // are not the date.  A version-2 one has one more number in front.  Starter towns do not have
    // them.  A file saved with the date in those lists alone may hold a later day there than in
    // the record, so a later day there is taken as today.
    this.dayAt = [];
    this.cardEntry = file.entries.find((entry) => entry.type === CARD_TYPE) || null;
    // the user-made buildings put in place of the game's (Customize Your City,
    // ./replacement-set.js): replacements maps an occupant's number to the user-made building's
    this.replacementEntry =
      file.entries.find(
        (entry) =>
          entry.type === SET_ENTRY.type &&
          entry.group === SET_ENTRY.group &&
          entry.number === SET_ENTRY.number,
      ) || null;
    this.replacementSet = readReplacementSet(
      this.replacementEntry ? file.get(this.replacementEntry) : null,
    );
    this.replacements = this.replacementSet.replacements;
    this.card = this.cardEntry ? file.get(this.cardEntry).slice() : null;
    this.cardDayAt = this.card ? cardDateAt(this.card) : -1;
    for (
      let i = marks.indexOf(gridMark) + 1, entry = Math.min(marks.length - 1, i + 6);
      i < entry;
      i++
    ) {
      const mark = marks[i];
      const length = marks[i + 1] - mark - 8;
      const count = length >= 36 ? view.getUint32(mark + 8, true) : 0;
      const isDay = (value) => value > 2400000 && value < 2600000;
      if (
        view.getUint16(mark, true) !== 1 ||
        count < 1 ||
        count > 64 ||
        length !== 4 + 32 * count ||
        !isDay(view.getUint32(mark + 12, true))
      ) {
        continue;
      }
      const day = view.getUint32(mark + 12, true);
      this.dayAt = [mark + 12];
      for (let k = i + 1; k <= i + 2 && k < marks.length - 1; k++) {
        const at = marks[k] + (view.getUint16(marks[k], true) === 2 ? 16 : 12);
        if (at + 4 <= marks[k + 1] && view.getUint32(at, true) === day) {
          this.dayAt.push(at);
        }
      }
      break;
    }
    // Pollution and garbage.  The game's pollution layer is a version-3 object after the tile grid
    // (docs/systems/GARBAGE-NOTES.md, docs/systems/WATER-POLLUTION-NOTES.md): a 32-bit number for
    // every square of 2 x 2 tiles, which is the pollution of its air and of its water (N x N bytes
    // in all), 37 bytes, then a 16-bit number for every tile, which is where the garbage is.  A
    // file made by the terrain editor has a label in front.  A file without the object keeps both
    // in arrays of its own, which are not saved.
    this.garbageAt = -1;
    this.pollutionAt = -1;
    for (let i = marks.indexOf(gridMark) + 1; i < marks.length; i++) {
      const mark = marks[i];
      const end = i + 1 < marks.length ? marks[i + 1] : raw.length;
      let at = mark + 8;
      if (view.getUint16(mark, true) !== 3 || end - at < 37 + 6 * N * N + 1029) {
        continue;
      }
      // "Pollution Layer Start"
      if (view.getUint32(at, true) === 21 && raw[at + 4] === 0x50) {
        at += 25;
      }
      this.pollutionAt = at;
      this.garbageAt = at + 37 + N * N;
      break;
    }
    this.ownGarbage = this.garbageAt < 0 ? new Uint16Array(N * N) : null;
    this.ownPollution = this.pollutionAt < 0 ? new Uint32Array((N * N) >> 2) : null;
    // Land value.  The game's land value layer is a version-1 object after the tile grid
    // (docs/systems/LAND-VALUE-NOTES.md): a byte for every square of 2 x 2 tiles, the square's land
    // value as the layer last worked it out, then 154 bytes of where its rolling pass stands.  A
    // file without the object keeps both in arrays of its own, which are not saved.
    this.valueAt = -1;
    for (let i = marks.indexOf(gridMark) + 1; i < marks.length; i++) {
      const mark = marks[i];
      const end = i + 1 < marks.length ? marks[i + 1] : raw.length;
      if (view.getUint16(mark, true) === 1 && end - mark - 8 === ((N * N) >> 2) + VALUE_TAIL) {
        this.valueAt = mark + 8;
        break;
      }
    }
    this.ownValue = this.valueAt < 0 ? new Uint8Array(((N * N) >> 2) + VALUE_TAIL) : null;
    // The neighbours, the deals with them and the tiles connected to them (./neighbors.js): the
    // object after the tile grid whose version is 505, or null in a file without one.  It is
    // written back from this.neighbors, so what is changed there is saved with the city.
    this.neighbors = null;
    this.neighborsMark = -1;
    for (let i = marks.indexOf(gridMark) + 1; i < marks.length && !this.neighbors; i++) {
      if (view.getUint16(marks[i], true) === NEIGHBORS_VERSION) {
        const end = i + 1 < marks.length ? marks[i + 1] : raw.length;
        this.neighbors = readNeighbors(raw, view, marks[i] + 8, end);
        if (this.neighbors) {
          this.neighborsMark = marks[i];
          this.neighborsEnd = end;
        }
      }
    }
    // The residents by age (./residents.js), or null in a file without them.  What is changed in
    // this.residents is written back over the same bytes when the city is saved; this.room, when
    // set, has the desks, seats and beds the game keeps beside them.
    const residentsAt = findResidents(raw, view, marks);
    this.residentsEnd = residentsAt ? residentsAt[1] : -1;
    this.residents = residentsAt ? readResidents(raw, view, residentsAt[0], residentsAt[1]) : null;
    this.room = null;
    // The list of the data's records at its end (./directory.js), or null in data without one
    // that holds (a city an older build of this port made from a terrain).  It is written again
    // when the city is saved, so that each record is where the list says.
    this.directory = readDirectory(raw, view);
    // The crime layer's record (./crime-record.js): the map of squares it keeps, its pass and
    // its list of squares, or arrays of its own (not saved) in data without the record.
    {
      const g = marks.indexOf(gridMark);
      this.crimeRecordAt = findCrimeRecord(
        raw,
        view,
        N,
        this.directory,
        this.directory ? view.getUint32(4, true) : raw.length,
        g >= 0 && g + 15 < marks.length ? [marks[g + 14], marks[g + 15]] : null,
      );
      this.ownCrime = this.crimeRecordAt ? null : ownCrimeRecord(N);
    }
    // The aura's map and its pass (./aura-record.js), or arrays of its own (not saved).
    this.auraMapAt = findAuraRecord(this);
    this.ownAura = this.auraMapAt < 0 ? ownAuraRecord(N, [4, 8]) : null;
    // The advisers' lists of topics (./adviser-lists.js): { utilities: { start, end, topics },
    // ... } or null in a file without them.  When this.adviserTopics is set ({ utilities: [topics],
    // ... }) the lists are written from it when the city is saved.
    this.adviserLists = findAdviserLists(
      raw,
      view,
      marks,
      this.directory,
      this.directory ? view.getUint32(4, true) : raw.length,
    );
    this.adviserTopics = null;
    // The rewards and business deals that are unlocked or built (./rewards.js), or null in a file
    // without the City Planner's record.  When this.rewardItems is set ([{ id, built, unlocked }])
    // the record is written from it when the city is saved.  (After the advisers' lists: in data
    // without a list of records the City Planner's is found by its place before its own list.)
    this.rewardRecord = findRewards(
      raw,
      view,
      marks,
      this.adviserLists && this.adviserLists.planner ? this.adviserLists.planner.start : -1,
    );
    this.rewardItems = null;
    // The petitioners' queue (./petition-queue.js): this.petitionRecord { start, end, queue } or
    // null in data without it.  When this.petitionQueue is set (as readPetitionQueue gives one)
    // the record is written from it when the city is saved, or added where the data has none.
    this.petitionRecord = null;
    if (this.directory) {
      const listStart = view.getUint32(4, true);
      const entry = this.directory.find(
        (one) =>
          one.type === PETITION_RECORD.type &&
          one.group >>> 0 === PETITION_RECORD.group &&
          one.instance === PETITION_RECORD.instance,
      );
      if (entry) {
        const end = recordEnd(this.directory, entry.offset, listStart);
        const queue = readPetitionQueue(raw, view, entry.offset, end);
        this.petitionRecord = queue ? { start: entry.offset, end, queue } : null;
      }
    }
    this.petitionQueue = null;
    // The parade's scheduler (./parade-record.js): this.paradeSaved as the file keeps it, or null
    // in data without the record (a starter town).  When this.paradeState is set the record is
    // written from it when the city is saved.
    this.paradeAt = findParadeRecord(
      this.directory,
      this.directory ? view.getUint32(4, true) : raw.length,
    );
    this.paradeSaved = readParadeRecord(raw, view, this.paradeAt);
    this.paradeState = null;
    // the scenario in progress to write on saving (city/scenario-state.js packScenarioState), or
    // null to keep the file's own record as it was (app/save-aside.js sets it)
    this.scenarioState = null;
    this.scenarioOver = false;
    // The police's and the fire service's strikes (./service-strikes.js): this.savedStrikes {
    // police: { on, days }, fire: ... } as the file keeps them.  When this.strikeDays is set ({
    // police: days of a strike that is on, ... }) they are written back when the city is saved.
    this.strikePlaces = findStrikeRecords(
      this.directory,
      this.directory ? view.getUint32(4, true) : raw.length,
    );
    this.savedStrikes = readStrikes(raw, view, this.strikePlaces);
    this.strikeDays = null;
    // The zones of the port's beyond-the-game piece (./extension-overlay.js): a tag for each tile,
    // y * N + x, from the file's own record where it has one, whether the piece is on or not (with
    // it off they are kept and written back, and nothing reads them).  this.overlay says how the
    // record was found: 'none', 'kept', 'changed' (zones changed since; `dropped` tags that no
    // longer fit were let go) or 'unreadable'.
    this.zoneTags = new Uint8Array(N * N);
    this.overlayEntry = overlayEntryOf(file);
    this.overlay = { status: 'none', dropped: 0 };
    if (this.overlayEntry) {
      const read = readOverlay(file.get(this.overlayEntry), this);
      this.zoneTags = read.tags;
      this.overlay = { status: read.status, dropped: read.dropped };
    }
  }
  // What the game keeps about garbage on a tile, a 16-bit number: the low 15 bits are the garbage
  // lying there in tenths of a ton (what a landfill tile holds, or what is left in the street
  // anywhere else), the top bit marks a landfill tile that is in use.  In the file a tile's number
  // is at (N - 1 - x) * N + y, as in the tile planes; what is written is saved with the city.
  garbageWord(x, y) {
    const k = (this.N - 1 - x) * this.N + y;
    return this.ownGarbage ? this.ownGarbage[k] : this.view.getUint16(this.garbageAt + 2 * k, true);
  }
  // Whether garbage lies on a tile that is no landfill in use: any at all, the game's
  // `GarbagePollutedThreshold` of 1 (SC3Pollution.ini; SIMECO.DLL 0x10008eab).  It is what puts
  // piles of garbage on a lot's lawns and yards (Assets.shownAs).
  litterAt(x, y) {
    const word = this.garbageWord(x, y);
    return word > 0 && word < 0x8000;
  }
  // Writes a tile's garbage number.
  setGarbageWord(x, y, word) {
    const k = (this.N - 1 - x) * this.N + y;
    if (this.ownGarbage) {
      this.ownGarbage[k] = word;
    } else {
      this.view.setUint16(this.garbageAt + 2 * k, word, true);
    }
  }
  // What the game keeps about the pollution of a square of 2 x 2 tiles, a 32-bit number: the low
  // 15 bits are the water's pollution, the next 15 the air's, bit 30 marks salt water (the sea a
  // map was given along its edges; SIMECO.DLL 0x10008d90 to 0x10008e0d).  `sx` and `sy` count
  // squares.  In the file a square's number is at (N / 2 - 1 - sx) * N / 2 + sy; what is written
  // is saved with the city.
  pollutionWord(sx, sy) {
    const half = this.N >> 1;
    const k = (half - 1 - sx) * half + sy;
    return this.ownPollution
      ? this.ownPollution[k]
      : this.view.getUint32(this.pollutionAt + 4 * k, true);
  }
  // Writes a square's pollution number.
  setPollutionWord(sx, sy, word) {
    const half = this.N >> 1;
    const k = (half - 1 - sx) * half + sy;
    if (this.ownPollution) {
      this.ownPollution[k] = word >>> 0;
    } else {
      this.view.setUint32(this.pollutionAt + 4 * k, word >>> 0, true);
    }
  }
  // The land value the game keeps for a square of 2 x 2 tiles, 0 to 255 (0: never worked out).
  // `sx` and `sy` count squares; in the file a square's byte is where its pollution number is
  // among those (pollutionWord).  What is written is saved with the city.
  valueSquare(sx, sy) {
    const half = this.N >> 1;
    const k = (half - 1 - sx) * half + sy;
    return this.ownValue ? this.ownValue[k] : this.raw[this.valueAt + k];
  }
  // Writes a square's land value.
  setValueSquare(sx, sy, value) {
    const half = this.N >> 1;
    const k = (half - 1 - sx) * half + sy;
    if (this.ownValue) {
      this.ownValue[k] = value;
    } else {
      this.raw[this.valueAt + k] = value;
    }
  }
  // Where the land value layer's rolling pass stands, as the game keeps it after the map
  // (SIMRCI.DLL 0x1001deca; sim/growth/land-value.js): { phase, x, y, average, lastSum, sum, count
  // }. `phase` is which of its 16 sweeps it is in, `x` and `y` the tile its next square starts at,
  // `average` the city's average land value from the last whole round (what the tax is worked out
  // from), `lastSum` that round's sum, `sum` and `count` this round's so far.
  valueState() {
    const bytes = this.ownValue || this.raw;
    const at = (this.ownValue ? 0 : this.valueAt) + ((this.N * this.N) >> 2);
    const view = new DataView(bytes.buffer, bytes.byteOffset + at, VALUE_TAIL);
    return {
      phase: view.getUint8(0),
      x: view.getUint32(1, true),
      y: view.getUint32(5, true),
      average: view.getUint8(9),
      lastSum: view.getInt32(10, true),
      sum: view.getInt32(14, true),
      count: view.getUint32(18, true),
    };
  }
  // Writes where the land value layer's pass stands.
  setValueState(state) {
    const bytes = this.ownValue || this.raw;
    const at = (this.ownValue ? 0 : this.valueAt) + ((this.N * this.N) >> 2);
    const view = new DataView(bytes.buffer, bytes.byteOffset + at, VALUE_TAIL);
    view.setUint8(0, state.phase);
    view.setUint32(1, state.x, true);
    view.setUint32(5, state.y, true);
    view.setUint8(9, state.average);
    view.setInt32(10, state.lastSum, true);
    view.setInt32(14, state.sum, true);
    view.setUint32(18, state.count, true);
  }
  // Sets one of a building's own figures (building.props).  A building read from a file that has
  // the figure in its record gets it written there too, so it is saved with the city; no figure is
  // added to a record that has none.  One built here is saved with all it has.
  setProp(building, key, value) {
    if (!building.props) {
      building.props = new Map();
    }
    building.props.set(key, value >>> 0);
    // one built here is written with its figures (newRecord), under the flag that says so
    if (building.recordStart === undefined) {
      building.flags = (building.flags | 0x00800000) >>> 0;
      return;
    }
    if (!(building.flags & 0x00800000)) {
      return;
    }
    let at = building.recordStart + 24;
    if (building.flags & 0x00200000) {
      at += 4 + this.view.getUint32(at, true);
    }
    if (building.flags & 0x00400000) {
      at += 8;
    }
    at += 4;
    const count = this.view.getUint32(at, true);
    for (let k = 0; k < count; k++) {
      if (this.view.getUint32(at + 4 + 8 * k, true) === key) {
        this.view.setUint32(at + 8 + 8 * k, value >>> 0, true);
        return;
      }
    }
  }
  // The traffic the file keeps, or null in a file that keeps none: { shown, today }, each the
  // three planes [roads and rails, highways, subway] of N x N bytes, a tile's byte at
  // (N - 1 - x) * N + y as in the tile planes.  They are parts of the file's own bytes, so what is
  // written into them is saved with the city.
  trafficPlanes() {
    if (this.trafficAt < 0) {
      return null;
    }
    const size = this.N * this.N;
    const plane = (at) => this.raw.subarray(at, at + size);
    const today = this.trafficAt + 3 * size + size / 4 + 145;
    return {
      shown: [0, 1, 2].map((i) => plane(this.trafficAt + i * size)),
      today: [0, 1, 2].map((i) => plane(today + i * size)),
    };
  }
  // Where a tile's bits sit in the two planes of a bit a tile that the traffic object keeps after
  // its three shown planes (SimTransit.dll: written 0x10004e98, read 0x10006965): first whether
  // the last trip from the tile arrived, then whether one was tried.  A plane is N rows of N bits,
  // a row in 32-bit words, low bit first, rows turned as in the tile planes ((N - 1 - x), then y).
  // Checked against the game's saved cities: the tiles of their homes, shops and factories carry
  // the bit for a trip tried, and a trip that arrived is never marked where none was tried.
  tripBit(x, y) {
    const { N } = this;
    const arrived = this.trafficAt + 3 * N * N + (N - 1 - x) * (N >> 3) + (y >> 3);
    return { arrived, tried: arrived + ((N * N) >> 3), mask: 1 << (y & 7) };
  }
  // The last trip from a tile as the game reads it (SimTransit.dll 0x10006965): 0 it arrived, 1 it
  // failed, 2 none was tried (also in a file that keeps no traffic).
  tripAt(x, y) {
    if (this.trafficAt < 0) {
      return 2;
    }
    const { arrived, tried, mask } = this.tripBit(x, y);
    return !(this.raw[tried] & mask) ? 2 : this.raw[arrived] & mask ? 0 : 1;
  }
  // Marks a tile's last trip as tried, and as arrived or failed.
  setTrip(x, y, ok) {
    const { arrived, tried, mask } = this.tripBit(x, y);
    this.raw[tried] |= mask;
    this.raw[arrived] = ok ? this.raw[arrived] | mask : this.raw[arrived] & ~mask;
  }
  // The city's ordinances as the file keeps them, or null: [{ id, at }], one for each of the game's
  // ordinances by the number the game knows it by (Apps/Sys/SYS.PAK, Ordinances.ini), in the
  // file's own order.  The byte at `at` is 1 while the ordinance is in force, the byte after it 1
  // once it is on offer.  They are the file's own bytes, so what is written there is saved with
  // the city.  The table is in a version-2 object after two planes of N x N bytes and 24 more
  // bytes: a count (42 in every bundled file), then six bytes for each ordinance
  // (docs/systems/ORDINANCE-RULES-NOTES.md).
  ordinanceTable() {
    const { raw, view, marks, N } = this;
    for (let i = 0; i < marks.length; i++) {
      const mark = marks[i];
      const end = i + 1 < marks.length ? marks[i + 1] : raw.length;
      const at = mark + 8 + 2 * N * N + 24;
      if (view.getUint16(mark, true) !== 2 || at + 4 > end) {
        continue;
      }
      const count = view.getUint32(at, true);
      if (count < 1 || count > 96 || at + 4 + 6 * count > end) {
        continue;
      }
      const table = [];
      for (let k = 0; k < count; k++) {
        const entry = at + 4 + 6 * k;
        if (raw[entry + 4] > 1 || raw[entry + 5] > 1 || !view.getUint32(entry, true)) {
          break;
        }
        table.push({ id: view.getUint32(entry, true), at: entry + 4 });
      }
      if (table.length === count) {
        return table;
      }
    }
    return null;
  }
  // The game's demand valves as the file keeps them, or null in a file that keeps none: for each
  // of 3000, 3001, 5000, 5001, 8000 and 8001 (SC3ValveLayer.ini's numbers) the start of its record
  // of 41 bytes.  The records are near the start of three objects of their own, a valve and the
  // one that caps it in each (docs/systems/DEMAND-VALVES-NOTES.md).
  valveRecords() {
    if (this.valvesAt !== undefined) {
      return this.valvesAt;
    }
    const { raw, view, marks } = this;
    const found = {};
    for (const mark of marks) {
      for (let at = mark + 8; at < mark + 96 && at + 82 <= raw.length; at++) {
        const id = view.getInt32(at, true);
        if (
          (id === 3000 || id === 5000 || id === 8000) &&
          !found[id] &&
          view.getInt32(at + 41, true) === id + 1
        ) {
          found[id] = at;
          found[id + 1] = at + 41;
        }
      }
    }
    this.valvesAt = found[3000] && found[5000] && found[8000] ? found : null;
    return this.valvesAt;
  }
  // One valve as the file keeps it, or null: { supply, demand, adding, asking, economy, tax, cap,
  // value, startSupply, startDemand }.  `supply` and `demand` are last month's; `adding` and
  // `asking` what has been added this month so far, which begin from `startSupply` and
  // `startDemand`; `economy` and `tax` what the economy and the tax rate add to the valve, as a
  // share of its range; `cap` the percent of the range taken off its top; `value` where the
  // valve stands (the bar, -2000 to 2000).
  valveAt(id) {
    const records = this.valveRecords();
    const at = records && records[id];
    if (!at) {
      return null;
    }
    const v = this.view;
    return {
      supply: v.getInt32(at + 4, true),
      demand: v.getInt32(at + 8, true),
      adding: v.getInt32(at + 12, true),
      asking: v.getInt32(at + 16, true),
      economy: v.getFloat32(at + 20, true),
      tax: v.getFloat32(at + 24, true),
      cap: v.getUint8(at + 28),
      value: v.getInt32(at + 29, true),
      startSupply: v.getInt32(at + 33, true),
      startDemand: v.getInt32(at + 37, true),
    };
  }
  // Writes the figures given of one valve into the file; nothing in a file that keeps none.
  setValve(id, fields) {
    const records = this.valveRecords();
    const at = records && records[id];
    if (!at) {
      return;
    }
    const v = this.view;
    const put = { supply: 4, demand: 8, adding: 12, asking: 16, value: 29 };
    for (const key in put) {
      if (fields[key] !== undefined) {
        v.setInt32(at + put[key], fields[key], true);
      }
    }
    if (fields.economy !== undefined) {
      v.setFloat32(at + 20, fields.economy, true);
    }
    if (fields.tax !== undefined) {
      v.setFloat32(at + 24, fields.tax, true);
    }
    if (fields.cap !== undefined) {
      v.setUint8(at + 28, fields.cap);
    }
  }
  // The demand valves' layer's map of the city as the file keeps it, or null in a file that keeps
  // no valves: a byte for each tile, what stood there at the last month's end (SIMRCI.DLL
  // 0x1002f5af writes it, 0x1002efe8 makes it last month's, 0x1002e9da hands it out).  They are the
  // file's own bytes, a row for each x from the far side back: the byte of tile (x, y) is at (N - 1
  // - x) * N + y. The map opens the layer's own object, three before the first valve's: a header of
  // 8 bytes, this map, then this month's, which a file always keeps empty
  // (docs/systems/TRIPS-NOTES.md).
  valveMap() {
    if (this.valveMapAt !== undefined) {
      return this.valveMapAt;
    }
    const { raw, view, marks, N } = this;
    const records = this.valveRecords();
    this.valveMapAt = null;
    if (records) {
      let first = marks.length - 1;
      while (first > 0 && marks[first] > records[3000]) {
        first--;
      }
      const mark = marks[first - 3];
      if (
        first - 3 > marks.indexOf(this.gridMark) &&
        view.getUint16(mark, true) === 2 &&
        marks[first - 2] - mark >= 8 + 2 * N * N
      ) {
        this.valveMapAt = raw.subarray(mark + 8, mark + 8 + N * N);
      }
    }
    return this.valveMapAt;
  }
  // What the zone developers count as demand already met, by valve ({ 3000: n, 5000: n, 8000: n }),
  // as the file keeps it, or {} where it keeps none.  It follows the zone layer's two grids (trees
  // and zones): a count, then that many pairs of valve and figure (SIMRCI.DLL 0x10031cdd reads
  // them, GetFilledDemand 0x100336fc hands them out; docs/systems/ZONE-DEVELOPER-NOTES.md).
  filledDemand() {
    const { raw, view, N } = this;
    const at = this.gridMark + 16 + 2 * N * N;
    const out = {};
    if (at + 4 > raw.length) {
      return out;
    }
    const count = view.getInt32(at, true);
    if (count < 1 || count > 16 || at + 4 + 8 * count > raw.length) {
      return out;
    }
    for (let i = 0; i < count; i++) {
      const id = view.getInt32(at + 4 + 8 * i, true);
      if (id < 1000 || id > 20000) {
        return {};
      }
      out[id] = view.getInt32(at + 8 + 8 * i, true);
    }
    return out;
  }
  // Whether the file keeps the clock's own lists of days.  A starter town does not: it has never
  // been run.
  get hasClock() {
    return this.dayAt.length > 0;
  }
  // Julian day number (2415021 = 1 Jan 1900): the day of the year and the year the simulator's
  // record keeps, or the day in the lists where that is later or the record does not read.
  get day() {
    const listed = this.dayAt.length ? this.view.getUint32(this.dayAt[0], true) : null;
    if (this.cardDayAt < 0) {
      return listed;
    }
    const view = new DataView(this.card.buffer, this.card.byteOffset, this.card.byteLength);
    const day =
      dayOf(view.getUint32(this.cardDayAt + 4, true), 1, 1) +
      view.getUint32(this.cardDayAt, true) -
      1;
    return listed !== null && listed > day ? listed : day;
  }
  // The year the city was founded, as the simulator's record keeps it after the date (the day of
  // the year, the year, a figure, then this: SIMCITY.DLL 0x100038e6 reads it and 0x10003a13 hands
  // it to the city), or null where the record does not read.  The game's cities say 1900, 1950 or
  // 2000, the start years of the New City window.
  get founded() {
    if (this.cardDayAt < 0 || this.cardDayAt + 16 > this.card.length) {
      return null;
    }
    const view = new DataView(this.card.buffer, this.card.byteOffset, this.card.byteLength);
    const year = view.getUint32(this.cardDayAt + 12, true);
    return year >= 1 && year < 10000 ? year : null;
  }
  // The date is written to the simulator's record and to the lists.
  set day(value) {
    for (const at of this.dayAt) {
      this.view.setUint32(at, value, true);
    }
    if (this.cardDayAt >= 0) {
      const view = new DataView(this.card.buffer, this.card.byteOffset, this.card.byteLength);
      const year = dateOf(value).y;
      view.setUint32(this.cardDayAt, value - dayOf(year, 1, 1) + 1, true);
      view.setUint32(this.cardDayAt + 4, year, true);
    }
  }
  // The city's and the mayor's names and the two switches of the game's City Options (disasters,
  // the automatic budget) as the simulator's record keeps them, or null where it does not read.
  get choices() {
    const at = cardNamesAt(this.card);
    if (at < 0) {
      return null;
    }
    const view = new DataView(this.card.buffer, this.card.byteOffset, this.card.byteLength);
    const text = (from) => {
      const length = view.getUint32(from, true);
      return String.fromCharCode(...this.card.subarray(from + 4, from + 4 + length));
    };
    const name = text(at);
    const mayorAt = at + 4 + view.getUint32(at, true);
    const mayor = text(mayorAt);
    const switches = mayorAt + 4 + view.getUint32(mayorAt, true) + 16;
    return {
      name,
      mayor,
      disasters: this.card[switches] !== 0,
      autoBudget: this.card[switches + 1] !== 0,
    };
  }
  // Writes the names and the switches into the simulator's record (the game's City Options):
  // { name, mayor, disasters, autoBudget }, any of them.  The Load window's record says the new
  // names when the city is saved.
  setChoices(changes) {
    const now = this.choices;
    if (!now) {
      return;
    }
    const next = { ...now, ...changes };
    const at = cardNamesAt(this.card);
    const view = new DataView(this.card.buffer, this.card.byteOffset, this.card.byteLength);
    const mayorAt = at + 4 + view.getUint32(at, true);
    const rest = mayorAt + 4 + view.getUint32(mayorAt, true);
    const text = (words) => {
      const out = new Uint8Array(4 + words.length);
      new DataView(out.buffer).setUint32(0, words.length, true);
      out.set(
        Uint8Array.from(words, (ch) => ch.charCodeAt(0) & 255),
        4,
      );
      return out;
    };
    const parts = [this.card.subarray(0, at), text(next.name), text(next.mayor)];
    const tail = this.card.slice(rest);
    tail[16] = next.disasters ? 1 : 0;
    tail[17] = next.autoBudget ? 1 : 0;
    parts.push(tail);
    const card = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
    let offset = 0;
    for (const part of parts) {
      card.set(part, offset);
      offset += part.length;
    }
    this.card = card;
    this.cardDayAt = cardDateAt(card);
    this.renamed = { name: next.name, mayor: next.mayor };
  }
  // The city's money, or null in a file that keeps none.
  // The national population the Neighbors window shows: the last number of the record the game's
  // graphs keep (SIMMISC 0x1002776c saves it, group 0xe11bddf6, field +0xa0), or null where the
  // file has no such record.  The port reads it and does not change it.
  get nationalPop() {
    const entry = this.directory && this.directory.find((e) => e.group === NATIONAL_GROUP);
    if (!entry) {
      return null;
    }
    const end = recordEnd(this.directory, entry.offset, this.view.getUint32(4, true));
    return end - entry.offset >= 4 ? this.view.getUint32(end - 4, true) : null;
  }
  // The nation grows month by month with the history (sim/history.js); nothing is written in a
  // file that keeps no such record.
  set nationalPop(value) {
    const entry = this.directory && this.directory.find((e) => e.group === NATIONAL_GROUP);
    if (!entry) {
      return;
    }
    const end = recordEnd(this.directory, entry.offset, this.view.getUint32(4, true));
    if (end - entry.offset >= 4) {
      this.view.setUint32(end - 4, Math.max(0, Math.min(2 ** 32 - 1, value)) >>> 0, true);
    }
  }
  get funds() {
    return this.fundsAt < 0 ? null : this.view.getInt32(this.fundsAt, true);
  }
  // Nothing is written in a file that keeps no funds.
  set funds(value) {
    if (this.fundsAt >= 0) {
      this.view.setInt32(this.fundsAt, value, true);
    }
  }
  // The tax rates, percent: { r, c, i }, or null in a file that keeps none.  The budget's record
  // (SIMMISC.DLL saves it at 0x10007519) goes on after the funds with the number 3 and, for each
  // kind of zone, 109 bytes: the number of its valve (3000 homes, 5000 shops, 8000 industry), its
  // rate in a byte (the one the game's GetTaxRate answers, 0x1000520b) and thirteen sums of money
  // (what it brought in, month by month).
  taxRateAt(kind) {
    const k = TAXED.indexOf(kind);
    const at = this.fundsAt + 12 + k * TAX_BYTES;
    return k >= 0 &&
      this.fundsAt >= 0 &&
      at + TAX_BYTES <= this.raw.length &&
      this.view.getUint32(at, true) === TAX_VALVE[k]
      ? at + 4
      : -1;
  }
  get taxRates() {
    const out = {};
    for (const kind of TAXED) {
      const at = this.taxRateAt(kind);
      if (at < 0) {
        return null;
      }
      out[kind] = this.raw[at];
    }
    return out;
  }
  // Nothing is written in a file that keeps none.
  set taxRates(rates) {
    for (const kind of TAXED) {
      const at = this.taxRateAt(kind);
      if (at >= 0 && rates[kind] >= 0) {
        this.raw[at] = Math.min(255, Math.round(rates[kind]));
      }
    }
  }
  // The departments' funding, percent: { education, health, fire, roads, police, transit }, or
  // null in a file that keeps none.  After the taxes the budget's record has the number 6 and, for
  // each department, 117 bytes: its number, its funding in a byte and fourteen sums of money.
  fundingAt(k) {
    const at = this.fundsAt + 12 + TAXED.length * TAX_BYTES + 4 + k * FUNDED_BYTES;
    return this.fundsAt >= 0 &&
      this.taxRateAt(TAXED[0]) >= 0 &&
      at + FUNDED_BYTES <= this.raw.length &&
      this.view.getUint32(at, true) === FUNDED[k][1]
      ? at + 4
      : -1;
  }
  get funding() {
    const out = {};
    for (let k = 0; k < FUNDED.length; k++) {
      const at = this.fundingAt(k);
      if (at < 0) {
        return null;
      }
      out[FUNDED[k][0]] = this.raw[at];
    }
    return out;
  }
  // Nothing is written in a file that keeps none.
  set funding(paid) {
    for (let k = 0; k < FUNDED.length; k++) {
      const at = this.fundingAt(k);
      const pct = paid[FUNDED[k][0]];
      if (at >= 0 && pct >= 0) {
        this.raw[at] = Math.min(255, Math.round(pct));
      }
    }
  }
  // The city's loans, or null in a file that keeps none.  After the departments the budget's
  // record (SIMMISC.DLL 0x10007519) keeps two sums and the twelve months' pairs of sums (208
  // bytes), then the number of loans and 25 bytes for each (LOAN_BYTES): the month it was taken out
  // in a byte (1 to 12), the year it matures, its amount, what is to be paid in all, what is still
  // owed, what has been paid and the monthly payment.  Then come what the loans cost this year (8
  // bytes), what they cost in each month of the last twelve (12 x 4 bytes, by the month, January
  // first) and what is borrowed (8 bytes).  London keeps ten loans of $25,000 taken out in November
  // 1990. Returns { list, year, months, borrowed }, the object the simulation keeps and changes; a
  // change of the list moves what follows it, so serialize() writes the whole part again.
  get loans() {
    if (this.loanBook !== undefined) {
      return this.loanBook;
    }
    this.loanBook = null;
    const at = this.fundsAt + LOANS_AT;
    if (this.fundingAt(FUNDED.length - 1) < 0 || at + 4 > this.raw.length) {
      return null;
    }
    const view = this.view;
    const count = view.getUint32(at, true);
    const end = at + 4 + count * LOAN_BYTES + LOAN_TAIL;
    if (count > LOANS_MOST || end > this.raw.length) {
      return null;
    }
    const i64 = (o) => view.getUint32(o, true) + view.getInt32(o + 4, true) * 2 ** 32;
    const list = [];
    for (let k = 0; k < count; k++) {
      const o = at + 4 + k * LOAN_BYTES;
      list.push({
        month: this.raw[o],
        year: view.getInt32(o + 1, true),
        amount: view.getInt32(o + 5, true),
        total: view.getInt32(o + 9, true),
        owed: view.getInt32(o + 13, true),
        paid: view.getInt32(o + 17, true),
        monthly: view.getInt32(o + 21, true),
      });
    }
    const tail = at + 4 + count * LOAN_BYTES;
    const months = [];
    for (let m = 0; m < 12; m++) {
      months.push(view.getInt32(tail + 8 + 4 * m, true));
    }
    this.loanBook = { list, year: i64(tail), months, borrowed: i64(tail + 56) };
    this.loansSpan = [at, end];
    return this.loanBook;
  }
  // The budget's sums of money: each row's months and year so far, as the file keeps them
  // (./budget-sums.js), or null in a file that keeps no whole budget's record.  The object the
  // simulation keeps and changes (sim/sim.js); serialize() writes it back.
  get budgetSums() {
    if (this.budgetBook === undefined) {
      this.budgetBook = this.loans ? readBudgetSums(this) : null;
    }
    return this.budgetBook;
  }
  // The loans' part of the budget's record as the loans stand now (see loans), with where it is in
  // the file, or null where the file keeps none.
  packLoans() {
    const book = this.loanBook;
    if (!book || !this.loansSpan) {
      return null;
    }
    const bytes = new Uint8Array(4 + book.list.length * LOAN_BYTES + LOAN_TAIL);
    const view = new DataView(bytes.buffer);
    const i64 = (o, value) => {
      const v = Math.round(value);
      view.setUint32(o, v >>> 0, true);
      view.setInt32(o + 4, Math.floor(v / 2 ** 32), true);
    };
    view.setUint32(0, book.list.length, true);
    book.list.forEach((loan, k) => {
      const o = 4 + k * LOAN_BYTES;
      bytes[o] = loan.month;
      [loan.year, loan.amount, loan.total, loan.owed, loan.paid, loan.monthly].forEach((v, i) =>
        view.setInt32(o + 1 + 4 * i, v, true),
      );
    });
    const tail = 4 + book.list.length * LOAN_BYTES;
    i64(tail, book.year);
    book.months.forEach((v, m) => view.setInt32(tail + 8 + 4 * m, v, true));
    i64(tail + 56, book.borrowed);
    return { start: this.loansSpan[0], end: this.loansSpan[1], bytes };
  }
  // Writes one tile's zone code (the grids are stored turned: see zoneAt).  A tile whose code
  // changes loses its beyond-the-game tag (setZoneTag).
  setZone(x, y, code) {
    const at = (this.N - 1 - x) * this.N + y;
    if (this.zone[at] !== code) {
      this.zoneTags[y * this.N + x] = 0;
    }
    this.zone[at] = code;
  }
  // A tile's beyond-the-game tag (./extension-overlay.js TAG): 0 where it has none, or where its
  // zone no longer takes it.
  zoneTagAt(x, y) {
    const tag = this.zoneTags[y * this.N + x];
    return tag && tagFits(tag, this.zoneAt(x, y)) ? tag : 0;
  }
  // Tags a tile (0 to take its tag away); a tag its zone does not take is not set.
  setZoneTag(x, y, tag) {
    this.zoneTags[y * this.N + x] = tag && tagFits(tag, this.zoneAt(x, y)) ? tag : 0;
  }
  // The beyond-the-game record to write (./extension-overlay.js): the tags where a tile has one, or
  // where the file had a record (no tags now: an empty one, so the city is known to have been saved
  // here since); null to write none (a city that never had a tag is written as the game would).
  // A record this reader could not read is written back as it came.
  overlayData() {
    if (anyTag(this)) {
      return packOverlay(this);
    }
    if (!this.overlayEntry) {
      return null;
    }
    return this.overlay.status === 'unreadable'
      ? this.ixf.get(this.overlayEntry)
      : packOverlay(this);
  }
  // Writes one tile's tree code.
  setFlora(x, y, code) {
    this.flora[(this.N - 1 - x) * this.N + y] = code;
  }
  // The occupant number of the trees on a tile (see floraId), or null where there are none.
  treeIdAt(x, y) {
    const code = this.floraAt(x, y);
    return code ? floraId(code, tileCoin(x, y, PICTURE_TOSS)) : null;
  }
  // Whether the city file marks the tile as closed to ships (see `blocked` above).
  blockedAt(x, y) {
    const k = y * this.N + x;
    return !!this.blocked && (this.blocked[k >> 3] & (1 << (k & 7))) !== 0;
  }
  // Closes a tile to ships, as the game's BlockCell (SIMDIRT.DLL 0x1000e470) does for a pier base
  // (SIMGEOM.DLL AddPier 0x10011d9d) and over a marina (0x10007cd7).  Nothing in the game opens a
  // tile again: a bulldozed marina leaves its bits (nine such tiles in the game's own cities).
  setBlocked(x, y) {
    const k = y * this.N + x;
    if (this.blocked && x >= 0 && y >= 0 && x < this.N && y < this.N) {
      this.blocked[k >> 3] |= 1 << (k & 7);
    }
  }
  // The height of the sea: the height most corners of the map have their water at (0 for a map with
  // no water).  The file keeps the game's own figure in the byte after the water heights, the same
  // as this count in every bundled file; here it is counted the first time it is asked for, and
  // kept as the game keeps its own (the Landscape tools put water back to it, edit/terrain.js).
  seaLevel() {
    if (this.sea === undefined) {
      const counts = new Uint32Array(256);
      for (const level of this.water) {
        counts[level]++;
      }
      let sea = 0;
      for (let level = 1; level < 256; level++) {
        if (counts[level] > counts[sea]) {
          sea = level;
        }
      }
      this.sea = sea;
    }
    return this.sea;
  }
  // where corner (x, y) sits in this.land
  landIndex(x, y) {
    return (this.N - x) * (this.N + 1) + y;
  }
  // Writes the height of one corner of the land.
  setLand(x, y, height) {
    this.land[this.landIndex(x, y)] = height;
  }
}

extend(City, cityWriting);
extend(City, crimeRecord);
extend(City, auraRecord);

// Trees.  A tile's tree byte has the kind in its high half (1 wetlands, 2 palm, 3 deciduous, 4
// pine) and the size in its low half.  Each size of each kind is an entry of its own in the game's
// table of occupants (type 80f48961), with a name ("Two Pine Trees") and a flammability.
export const FLORA_TYPE = 0x80f48961;

// The biggest a tree grows, and the size the game's table keeps for a burned tree.
export const TREE_BIGGEST = 6;
const TREE_BURNED = 8;

// The byte the game writes for a tree that a fire burned down.  Whatever burned, the game puts the
// one "Burned Tree" there (SIMGEOM.DLL 0x10013c2f), and that entry's first place in its table is
// under the wetlands.
export const BURNED_TREE = (1 << 4) | TREE_BURNED;

// The game's table of trees (SIMGEOM.DLL 0x100303c8), by kind: the entry of size 0, with sizes 1
// to 6 following it one by one (`steps`; the wetlands have one picture for every size), the second
// entry the game may draw instead (for the biggest size, or for wetlands of any size but 0) and the
// burned one.  The names are the game's for the standard tree set.
const FLORA_TABLE = {
  // "Wetlands"
  1: { first: 0x1b8e, steps: 0, second: 0x1b8f, secondFrom: 1, burned: 0x1b91 },
  // "Tiny Palm Tree" to "Five Palm Trees", "Five Huge Palm Trees"
  2: { first: 0x1b80, steps: 1, second: 0x1b8d, secondFrom: TREE_BIGGEST, burned: 0x23f0 },
  // "Small Deciduous Tree" to "Four Deciduous Trees", "Variation on a Theme of Deciduous Trees"
  3: { first: 6, steps: 1, second: 0x1b90, secondFrom: TREE_BIGGEST, burned: 0x1b91 },
  // "Small Pine Tree" to "Five Big Pine Trees", "Five Huge Pine Trees"
  4: { first: 0x1b58, steps: 1, second: 0x1b8c, secondFrom: TREE_BIGGEST, burned: 0x23f1 },
};

// The occupant number of a tile's tree code, or null for a code that is no tree.  Where the table
// has two entries the game tosses a coin each time it makes the tree (so again each time a city is
// loaded: the byte does not keep the toss); `second` is how the coin fell.  Size 7 is drawn as
// size 6, and sizes 8 and 9 are the burned tree.
export const floraId = (code, second = false) => {
  const kind = FLORA_TABLE[code >> 4];
  const size = code & 15;
  if (!kind || size > TREE_BURNED + 1) {
    return null;
  }
  if (size >= TREE_BURNED) {
    return kind.burned;
  }
  if (second && size >= kind.secondFrom) {
    return kind.second;
  }
  return kind.first + kind.steps * Math.min(size, TREE_BIGGEST);
};

// The kind of tree (2 palm, 3 deciduous, 4 pine) record `id` is one of the sizes of, or null for
// wetlands and the burned trees, which belong to no one kind.
export const kindOfTree = (id) => {
  for (const kind of [2, 3, 4]) {
    const { first, second } = FLORA_TABLE[kind];
    if ((id >= first && id <= first + TREE_BIGGEST) || id === second) {
      return kind;
    }
  }
  return null;
};

// Whether a tree code is a burned tree.
export const isBurnedTree = (code) => (code & 15) >= TREE_BURNED;

// A coin for a tile, heads or tails by the tile alone: the page's stand-in where the game tosses
// one for a tile's trees, so that a city looks the same each time it is opened.  `toss` tells one
// use of the coin from another.
export const tileCoin = (x, y, toss = 0) => {
  let mixed = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b) ^ Math.imul(toss + 1, 0xc2b2ae35);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x2c1b3c6d);
  mixed = Math.imul(mixed ^ (mixed >>> 12), 0x297a2d39);
  return ((mixed ^ (mixed >>> 15)) & 1) === 1;
};

// Which of a tile's two pictures the page draws (see tileCoin).
const PICTURE_TOSS = 1;
