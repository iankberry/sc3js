// The round trip through the port's own files: a city played here, saved as the page saves it
// (app/save-aside.js, City.toFile) and opened again, must come back as it was left, and what the
// port writes must keep the shape of the game's own files.  No game is run: this is the part of
// the round trip that can be checked without it (docs/reviews/ROUND-TRIP-NOTES.md).
//  1. The petitioners' queue (city/petition-queue.js): every file's record read and written back
//     byte for byte (but the door's handles, which the game makes afresh); a neighbour's offer or
//     complaint has the game's argument for its kind of deal, and an offer the names the game gave
//     it, worked out from the offer.
//  2. The police's and the fire service's strikes (city/service-strikes.js): found in every city;
//     a strike written and read back.
//  3. Play, save, open again: four cities, each played for two months with a power plant built,
//     petitions filed and answered, a police strike, ordinances, a loan and the taxes changed,
//     then saved and opened again.  Everything the port reads from a file must be what it was:
//     date, funds, buildings with their st words, dates and own figures, networks, neighbours,
//     taxes and funding, ordinances, loans, rewards, the advisers' lists, residents, history,
//     the petitioners' queue, the strikes, garbage and traffic.  Then the same again from the
//     file the first save wrote, which must come out byte for byte the same (but for which
//     topics the advisers still hear and which petitions are wanted, both marked afresh as a city
//     opens, by the game too).
//  3b. The litter flag: with garbage left in the streets, each filler with garbage on its tile
//     carries bit 0x100 of its st word, and the file keeps it.
//  3c. A new city: made here from a terrain it gets the game's list of records, each record where
//     the game's own terrain of that size has it; played, saved and opened again it keeps its
//     petitions and its strike.
//  4. The file's shape (as the game's loader reads it, sc3kre re/analysis/formats/CITY_SAVE.md):
//     the container's entries in order and within the file, the packed data's lengths, the list
//     of records sorted as the game sorts it, each record where the list says, and every record
//     whose layout is known read whole; checked on every file of the game's and on every file
//     written in 3.
// usage: node checks/checkroundtrip.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { keepAside } from '../src/app/save-aside.js';
import { City } from '../src/city/city.js';
import { directoryOrder, recordEnd } from '../src/city/directory.js';
import { readNeighbors } from '../src/city/neighbors.js';
import { makeCity } from '../src/city/new-city.js';
import {
  DEAL_ARGUMENT,
  PETITION_RECORD,
  dealNames,
  packPetitionQueue,
  readPetitionQueue,
} from '../src/city/petition-queue.js';
import { readStrikes, writeStrikes } from '../src/city/service-strikes.js';
import { FIRST_TERRAIN, generateTerrain } from '../src/city/terrain-generator.js';
import { Editor } from '../src/edit/editor.js';
import { chosenSets } from '../src/game/start/new-city-layout.js';
import { IXF } from '../src/formats/ixf.js';
import { refpack } from '../src/formats/refpack.js';
import { LITTER_FLAG } from '../src/sim/utilities/garbage.js';
import { LANDFILL_ZONE, TILE_MOST } from '../src/sim/utilities/landfill.js';
import {
  COMPLAINT_PETITIONS,
  OFFER_PETITIONS,
  PETITION_HELD,
  PETITION_TIMED,
  dealPetition,
} from '../src/sim/advisers/petitioners.js';
import { Sim } from '../src/sim/sim.js';
import { same } from './compare.mjs';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
const cities = files.filter((f) => /\.sc3$/i.test(f));
const hex = (n) => '0x' + (n >>> 0).toString(16);
const listStart = (city) => city.view.getUint32(4, true);
const recordOf = (city, key) => {
  const entry = city.directory.find(
    (one) =>
      one.type === key.type && one.group >>> 0 === key.group && one.instance === key.instance,
  );
  return entry
    ? { start: entry.offset, end: recordEnd(city.directory, entry.offset, listStart(city)) }
    : null;
};

// ----- 1. the petitioners' queue -----
let queues = 0;
let petitions = 0;
let dealsNamed = 0;
for (const f of files) {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  const where = path.basename(f);
  if (!city.directory) {
    continue;
  }
  const record = recordOf(city, PETITION_RECORD);
  must(record, where + ': no petitioners record');
  const queue = readPetitionQueue(city.raw, city.view, record.start, record.end);
  must(queue, where + ': the petitioners record does not read');
  must(city.petitionRecord && city.petitionRecord.queue.length === queue.length, where + ': City');
  const packed = packPetitionQueue(queue);
  const old = city.raw.slice(record.start, record.end);
  // the door's handles aside (offset 8 of each petition), the bytes come back as they were
  const view = new DataView(old.buffer);
  const packedView = new DataView(packed.buffer);
  let at = 24;
  for (const one of queue) {
    must(
      !one.answered || view.getUint32(at + 8, true) === 0,
      where + ': a handle on an answered petition',
    );
    view.setUint32(at + 8, 0, true);
    packedView.setUint32(at + 8, 0, true);
    at += 24 + one.names.reduce((sum, name) => sum + 20 + name.name.length, 0);
  }
  must(same(packed, old), where + ': the petitioners record changed when written back');
  queues++;
  petitions += queue.length;
  // a neighbour's offer or complaint: the argument and the names from the deal
  for (const one of queue) {
    const about = dealPetition(one.number);
    if (!about || (about.is !== 'offer' && about.is !== 'complaint')) {
      continue;
    }
    must(
      one.arg === DEAL_ARGUMENT[about.kind],
      where + ': ' + hex(one.number) + ' argument ' + hex(one.arg),
    );
    const all = city.neighbors;
    const deal =
      all && (about.is === 'offer' ? all.offers : all.deals).find((d) => d.kind === about.kind);
    if (deal && !one.answered && about.is === 'offer') {
      must(
        JSON.stringify(dealNames(deal)) === JSON.stringify(one.names),
        where + ': ' + hex(one.number) + ' names ' + JSON.stringify(one.names),
      );
      dealsNamed++;
    }
  }
}
must(OFFER_PETITIONS.length === 6 && COMPLAINT_PETITIONS.length === 6, 'deal kinds');
must(dealsNamed >= 8, 'only ' + dealsNamed + ' deals named');
console.log(
  '1. petitioners: ' +
    queues +
    ' files, ' +
    petitions +
    ' petitions read and written back as they were; ' +
    dealsNamed +
    " neighbours' offers have the game's argument and names",
);

// ----- 2. the strikes -----
let found = 0;
for (const f of cities) {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  if (!city.directory || !city.buildings.length) {
    continue;
  }
  must(
    city.strikePlaces.police && city.strikePlaces.fire,
    path.basename(f) + ': no strike records',
  );
  found++;
}
{
  const city = new City(new Uint8Array(fs.readFileSync(cities.find((f) => /Berlin/.test(f)))));
  must(
    city.savedStrikes.police.on === false && city.savedStrikes.police.days === 801,
    "Berlin's police: " + JSON.stringify(city.savedStrikes.police),
  );
  const raw = city.raw.slice();
  const view = new DataView(raw.buffer);
  writeStrikes(raw, view, city.strikePlaces, { fire: 12 });
  const back = readStrikes(raw, view, city.strikePlaces);
  must(back.fire.on && back.fire.days === 12, 'a fire strike written and read back');
  must(!back.police.on && back.police.days === 801, 'the police kept their days');
}
console.log(
  '2. strikes: both records in ' +
    found +
    " cities; Berlin's police off after 801 days; a strike written and read back",
);

// ----- 3. play, save, open again -----
const open = (bytes) => {
  const city = new City(bytes);
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 11 });
  return { city, editor, sim };
};
const save = ({ city, sim }) => {
  keepAside(city, sim);
  return city.toFile();
};
// Everything the port reads from a file, as plain data.
const picture = ({ city, sim }) => {
  const N = city.N;
  const garbage = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      garbage.push(city.garbageWord(x, y));
    }
  }
  const planes = city.trafficPlanes();
  return {
    day: sim.day,
    funds: city.funds,
    buildings: city.buildings.map((b) => ({
      pos: b.pos,
      flags: b.flags,
      fam: b.fam,
      cls: b.cls,
      typ: b.typ,
      id: b.id,
      st: b.st,
      year: b.year,
      yday: b.yday,
      props: b.props ? [...b.props].sort((p, q) => p[0] - q[0]) : null,
      trip: b.trip,
    })),
    nets: city.nets.map((list) => list.map((s) => [s.pos, s.hi, s.id])),
    neighbors: city.neighbors,
    taxes: sim.taxRates,
    funding: sim.funding,
    ordinances: sim.ordinances(),
    loans: city.loans,
    rewards: [...sim.rewards].map(([fam, r]) => [fam, r.unlocked, r.built]),
    // the advisers' lists as the file has them (a topic read is dropped as the game opens a city;
    // the advisers look at the city as it opens, which marks what they still hear)
    topics: Object.fromEntries(
      Object.entries(sim.topicsToSave()).map(([who, list]) => [
        who,
        list.filter((t) => !t.read).map((t) => ({ ...t, heard: null, handle: null })),
      ]),
    ),
    // the residents, with the desks, seats and beds as the last month worked them out
    residents: city.residents && { ...city.residents, room: city.room || city.residents.room },
    // the history's values (a graph that scales itself has its scale worked out again as a city
    // is read, by the game too: city/history.js)
    history: Object.fromEntries(
      Object.entries(sim.history.series).map(([key, kept]) => [
        key,
        [kept.months, kept.years, kept.decades],
      ]),
    ),
    books: sim.chartBooks,
    petitions: sim.petitionsToSave().map((one) => ({ ...one, wanted: true })),
    door: sim.petitions
      .filter((p) => p.kind === 'petition')
      .map((p) => p.number)
      .sort((a, b) => a - b),
    strikeDays: sim.strikeDays,
    garbage,
    traffic: planes ? [...planes.shown, ...planes.today].map((p) => [...p]) : null,
  };
};
// The first place two pictures differ, or null.
const differ = (a, b, at = '') => {
  if (a === b) {
    return null;
  }
  if (typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b)) {
    return null;
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
    return at + ': ' + JSON.stringify(a)?.slice(0, 80) + ' / ' + JSON.stringify(b)?.slice(0, 80);
  }
  if (a instanceof Map || b instanceof Map) {
    return differ(a instanceof Map ? [...a] : a, b instanceof Map ? [...b] : b, at);
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const found = differ(a[key], b[key], at + '.' + key);
    if (found) {
      return found;
    }
  }
  return null;
};
// A flat place for a building of `item`, or null.
const spot = (editor, city, item) => {
  for (let y = 4; y < city.N - 8; y += 3) {
    for (let x = 4; x < city.N - 8; x += 3) {
      if (editor.whyNotBuild(item, x, y) === null) {
        return [x, y];
      }
    }
  }
  return null;
};
const played = [];
for (const word of ['Farmsville', 'Craterville', 'Madison', 'Berlin']) {
  const f = cities.find((p) => path.basename(p).startsWith(word));
  const one = open(new Uint8Array(fs.readFileSync(f)));
  const { city, editor, sim } = one;
  const what = [];
  sim.step();
  // a power plant built here
  const plant = editor.catalogue().find((i) => i.fam === 12111);
  city.funds = Math.max(city.funds || 0, 1e6);
  const at = spot(editor, city, plant);
  if (at) {
    must(editor.build(plant, at[0], at[1]) === null, word + ': the plant was refused');
    what.push('plant');
  }
  // petitions: one held and asked for, one timed, an ordinance's answered
  sim.petition(0x2f, PETITION_HELD, 12);
  sim.petition(0x3b, PETITION_TIMED, 24);
  sim.petition(0x69, PETITION_HELD, 120);
  sim.answerPetition('p' + 0x69, true);
  // a police strike, the taxes, an ordinance and a loan
  sim.strikeDays.police = 5;
  sim.strikes.police = 0;
  sim.taxRates = { ...sim.taxRates, c: 9 };
  sim.setOrdinance('smoke', !sim.enacted('smoke'));
  if (sim.mayBorrow && sim.mayBorrow()) {
    sim.issueLoan(10000);
    what.push('loan');
  }
  for (let day = 0; day < 62; day++) {
    sim.step();
    sim.stillWanted(0x2f);
  }
  const placed = city.buildings.find((b) => b.fam === 12111 && b.recordStart === undefined);
  if (at) {
    must(
      placed && placed.props && placed.props.get(0x2351faf9) > 0,
      word + ': the new plant has no lifespan',
    );
  }
  // the advisers look at the city as it opens; they look at it here too, so that both sides have
  // seen it as it stands (their last look of the month may be weeks old, and a topic's advice
  // may have changed since)
  sim.adviserRules();
  const before = picture(one);
  const bytes = save(one);
  const again = open(bytes);
  const after = picture(again);
  // a building with no trip of its own reads the last trip its first tile keeps, from whatever
  // stood there before: the file keeps trips by the tile, as the game's does
  before.buildings.forEach((b, i) => {
    if (b.trip === undefined && after.buildings[i]) {
      after.buildings[i].trip = undefined;
    }
  });
  const change = differ(before, after);
  must(!change, word + ': changed on the round trip at ' + change);
  must(after.strikeDays.police === sim.strikeDays.police, word + ': the strike');
  must(
    after.petitions.some((p) => p.number === 0x69 && p.answered),
    word + ': the answered petition',
  );
  const twice = save(again);
  // the second trip, from the file the first one wrote, is byte for byte the same but for what
  // the advisers still hear (their look as the city opens marks it) and which petitions are
  // wanted (all are as a city opens, 0x10022fd2)
  const first = new City(bytes);
  const second = new City(twice);
  const lists = (city) =>
    JSON.stringify(
      Object.values(city.adviserLists).map((list) =>
        list.topics.map((t) => ({ ...t, heard: null })),
      ),
    );
  must(lists(first) === lists(second), word + ": the advisers' lists differ on the second trip");
  const queue = (city) =>
    JSON.stringify(city.petitionRecord.queue.map((one) => ({ ...one, wanted: null })));
  must(queue(first) === queue(second), word + ': the petitioners differ on the second trip');
  must(first.raw.length === second.raw.length, word + ': the second save has another size');
  for (const list of [...Object.values(first.adviserLists), first.petitionRecord]) {
    first.raw.fill(0, list.start, list.end);
    second.raw.fill(0, list.start, list.end);
  }
  if (!same(first.raw, second.raw)) {
    const k = first.raw.findIndex((v, i) => v !== second.raw[i]);
    const e = first.directory
      .filter((one) => one.offset <= k)
      .sort((p, q) => q.offset - p.offset)[0];
    throw new Error(
      word +
        ': the second save differs at ' +
        k +
        ' in ' +
        hex(e.group) +
        '/' +
        e.instance +
        '+' +
        (k - e.offset) +
        ' ' +
        first.raw[k] +
        ' ' +
        second.raw[k],
    );
  }
  played.push({ word, bytes, what: what.join('+'), petitions: after.petitions.length });
}
console.log(
  '3. play, save, open: ' +
    played.map((p) => p.word + ' (' + p.what + ', ' + p.petitions + ' petitions)').join(', ') +
    ' come back as they were left, and save again byte for byte',
);

// ----- 3b. the litter flag -----
// Farmsville with its landfill full: garbage is left in the streets, and every filler with
// garbage on its tile carries bit 0x100 of its st word (SIMRCI.DLL 0x100182cd), which is saved.
let littered = 0;
let fillers = 0;
{
  const f = cities.find((p) => path.basename(p).startsWith('Farmsville'));
  const one = open(new Uint8Array(fs.readFileSync(f)));
  const { city, editor, sim } = one;
  const N = city.N;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (city.zoneAt(x, y) === LANDFILL_ZONE) {
        if (sim.heldAt(x, y)) {
          city.setGarbageWord(x, y, 0x8000 | TILE_MOST);
        } else {
          city.setGarbageWord(x, y, 0);
          city.setZone(x, y, 0);
        }
      }
    }
  }
  editor.changes++;
  // the landfill read again from its tiles (garbage-pass.js)
  sim.landfillReread();
  // to the start of the second month: the flags as the month's garbage left them
  for (let months = 0, day = 0; months < 2 && day < 80; day++) {
    months += sim.step().month ? 1 : 0;
  }
  for (const b of city.buildings) {
    if (!assets.isFiller(b.id)) {
      continue;
    }
    fillers++;
    const flagged = !!(b.st & LITTER_FLAG);
    must(
      flagged === city.litterAt(b.x, b.y),
      'Farmsville: a filler flagged ' + flagged + ' at ' + b.x + ',' + b.y,
    );
    littered += flagged ? 1 : 0;
  }
  must(littered > 0, 'Farmsville: no filler littered');
  const again = new City(save(one));
  const flags = (c) => c.buildings.filter((b) => b.st & LITTER_FLAG).length;
  must(flags(again) === littered, 'Farmsville: the litter flags were not saved');
}
console.log(
  '3b. litter: Farmsville with a full landfill flags ' +
    littered +
    ' of ' +
    fillers +
    ' fillers with garbage on their tile, and the flags are saved',
);

// ----- 3c. a new city -----
// A city made here from a terrain gets the list of records the game keeps (new-city.js
// withDirectory): laid out at 192 tiles from a terrain of 256, every record stands where it
// stands in the game's own terrain of 192, counted within its object (two objects hold lists of
// their own, whose lengths differ); then one of 128 tiles is played, saved and opened again with
// its petitions and its strike.
const terrains = files
  .filter((f) => /\.sct$/i.test(f))
  .map((f) => new City(new Uint8Array(fs.readFileSync(f))));
const pattern = terrains.find((t) => t.N === 256);
const made = (N) =>
  makeCity(pattern, {
    name: 'Roundtrip',
    mayor: 'Mayor',
    disasters: true,
    autoBudget: false,
    size: N,
    difficulty: 1,
    year: 1950,
    sets: chosenSets({ landscape: 0, trees: 2, buildings: 1 }),
    ground: generateTerrain({ size: N, seed: 4242, ...FIRST_TERRAIN, difficulty: 2 }),
    random: () => 0.3,
  });
let placed = 0;
{
  const city = made(192);
  const own = terrains.find((t) => t.N === 192);
  must(
    city.directory && city.directory.length === own.directory.length,
    'a new city has no list of records',
  );
  const within = (c) => {
    const end = listStart(c);
    return c.directory.map((e) => {
      const i = c.marks.filter((m) => m <= e.offset).length - 1;
      const next = i + 1 < c.marks.length ? c.marks[i + 1] : end;
      return {
        group: e.group,
        instance: e.instance,
        i,
        at: e.offset - c.marks[i],
        length: next - c.marks[i],
      };
    });
  };
  const ours = within(city);
  const game = within(own);
  ours.forEach((one, k) => {
    const theirs = game[k];
    must(
      one.group === theirs.group && one.instance === theirs.instance && one.i === theirs.i,
      'record ' + k,
    );
    if (one.length === theirs.length) {
      must(one.at === theirs.at, 'record ' + hex(one.group) + '/' + one.instance + ' out of place');
      placed++;
    }
  });
}
{
  const city = made(128);
  const one = open(city.toFile());
  must(
    one.city.petitionRecord && one.city.strikePlaces.police,
    'a new city keeps no petitioners or strikes',
  );
  one.sim.step();
  one.sim.petition(0x2f, PETITION_HELD, 12);
  one.sim.strikeDays.fire = 3;
  const again = open(save(one));
  must(again.city.directory, 'a new city lost its list of records when saved');
  must(
    again.sim.queued(0x2f) && again.sim.strikeDays.fire === 3,
    'a new city lost its petitions or strike',
  );
  played.push({ word: 'a new city of 128', bytes: save(again), what: 'new', petitions: 1 });
}
console.log(
  '3c. new city: ' +
    placed +
    " records laid out at 192 stand where the game's terrain of 192 has them; one of 128 keeps its petitions and its strike",
);

// ----- 4. the file's shape -----
// The records whose layout is known, each read whole by its reader.
const readers = [
  { key: PETITION_RECORD, read: (c, r) => readPetitionQueue(c.raw, c.view, r.start, r.end) },
];
const shape = (bytes, where) => {
  const file = new IXF(bytes);
  // the container: entries within the file, in order, none overlapping
  const order = file.entries.filter((e) => e.length).sort((a, b) => a.offset - b.offset);
  let end = 0;
  for (const entry of order) {
    must(
      entry.offset >= end && entry.offset + entry.length <= bytes.length,
      where + ': an entry out of place',
    );
    end = entry.offset + entry.length;
  }
  const city = new City(bytes);
  // the packed data: its three lengths agree, and it unpacks to its stated size
  const chunk = file.get(city.bigEntry);
  const cv = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  must(cv.getUint32(12, true) === chunk.length - 20, where + ': the packed length');
  must(cv.getUint32(20, true) === chunk.length - 20, where + ': the second packed length');
  must(
    refpack(chunk.subarray(24)).length === cv.getUint32(16, true),
    where + ': the unpacked length',
  );
  if (!city.directory) {
    return 0;
  }
  // the list of records: in the game's order, each record where it says, the records end to end
  const entries = city.directory;
  for (let k = 1; k < entries.length; k++) {
    must(
      directoryOrder(entries[k - 1], entries[k]) < 0,
      where + ': the list is out of order at ' + k,
    );
  }
  const starts = entries.map((e) => e.offset).sort((a, b) => a - b);
  must(starts[0] === 8, where + ': the first record');
  must(city.view.getUint32(0, true) === entries.length, where + ': the count');
  // records the port reads with a reader of its own
  for (const { key, read } of readers) {
    const record = recordOf(city, key);
    if (record) {
      must(read(city, record), where + ': ' + hex(key.group) + ' does not read');
    }
  }
  if (city.neighborsMark !== undefined && city.neighbors) {
    must(
      readNeighbors(city.raw, city.view, city.neighborsMark + 8, city.neighborsEnd),
      where + ': the neighbours do not read',
    );
  }
  must(Object.keys(city.strikePlaces).length === 2 || !city.buildings.length, where + ': strikes');
  return entries.length;
};
let shaped = 0;
for (const f of files) {
  shape(new Uint8Array(fs.readFileSync(f)), path.basename(f));
  shaped++;
}
for (const p of played) {
  shape(p.bytes, p.word + ' as saved here');
  shaped++;
}
console.log(
  '4. shape: ' +
    shaped +
    " files (the game's " +
    files.length +
    ' and the ' +
    played.length +
    ' saved here) as the game lays them out',
);
console.log('round trip: all checks passed');
