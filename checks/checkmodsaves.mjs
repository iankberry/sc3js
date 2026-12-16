// Cities saved by the game with sc3kre's mods (github.com/nanofives/sc3kre) open here as the game
// opens them, and what the mods keep in them is written back as it came.
//  1. Building styles: the mods keep a record of their own beside the game's record of the add-on
//     sets, with the same type and another number (0x5354594c), put before it in the list here.
//     The city's sets are still the game's record's; changed and saved, the game's record takes the
//     new sets and the mods' record comes out byte for byte as it went in.
//  2. Landmark locks: the mods add entries to the City Planner's record of rewards, a landmark's
//     key with the bytes 0 and 'L', which the game passes over.  A city with one opens with the
//     record found, the rewards as they were and the entry set aside; the simulation's rewards
//     written back keep the entry at the end, and the city read again has it still.
// usage: node checks/checkmodsaves.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { packRewards } from '../src/city/rewards.js';
import { Editor } from '../src/edit/editor.js';
import { IXF } from '../src/formats/ixf.js';
import { Sim } from '../src/sim/sim.js';
import { same } from './compare.mjs';
import { checker, cityFiles } from './kit.mjs';
import { loadAssets } from './render-node.mjs';

const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
let fails = 0;
const check = checker('plain', () => fails++);
const read = (f) => new Uint8Array(fs.readFileSync(f));
const u32s = (...values) => {
  const out = new Uint8Array(4 * values.length);
  values.forEach((v, i) => new DataView(out.buffer).setUint32(4 * i, v >>> 0, true));
  return out;
};

// An IXF file of these entries ({ type, group, number, data }), in this order.
function ixfOf(entries) {
  const first = 4 + 20 * entries.length + 20;
  const out = new Uint8Array(entries.reduce((n, e) => n + e.data.length, first));
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x80c381d7, true);
  let offset = first;
  entries.forEach((e, i) => {
    const at = 4 + 20 * i;
    view.setUint32(at, e.type, true);
    view.setUint32(at + 4, e.group, true);
    view.setUint32(at + 8, e.number, true);
    view.setUint32(at + 12, offset, true);
    view.setUint32(at + 16, e.data.length, true);
    out.set(e.data, offset);
    offset += e.data.length;
  });
  return out;
}

// A reward as the record reads it: its two bytes as numbers.
const asRead = (item) => ({
  id: item.id,
  built: item.built ? 1 : 0,
  unlocked: item.unlocked ? 1 : 0,
});

const SETS = 0x4525a6e2;
const STYLES = 0x5354594c;
const cities = cityFiles(path.join(root, 'Cities'), /\.sc3$/i).filter(
  (f) => !/[\\/](Scenarios|StarterTowns|Terrains)[\\/]/i.test(f),
);

// ----- 1. the building styles' record -----
{
  const file = cities.find((f) => /Berlin/.test(f)) || cities[0];
  const bytes = read(file);
  const game = new City(bytes);
  const ixf = new IXF(bytes);
  // the mods' record (sc3kre re/analysis/STYLESETS_FORMAT.md 2): its magic, the picked set, the
  // mode, the second block's magic, the stock boxes and no added styles
  const styles = u32s(0x53505031, 0xe523f3fb, 1, 0x32455353, 7, 0);
  const entries = [];
  for (const e of ixf.entries) {
    if (e.type === SETS && e.group === 1) {
      entries.push({ type: SETS, group: STYLES, number: e.number, data: styles });
    }
    entries.push({ ...e, data: ixf.get(e) });
  }
  const modded = ixfOf(entries);
  const city = new City(modded);
  check(
    JSON.stringify(city.sets) === JSON.stringify(game.sets),
    'the sets are the game record’s, not the mods’ (' + JSON.stringify(game.sets) + ')',
    city.sets,
  );
  city.sets = { building: 'e523f3fb', flora: null, landscape: null };
  city.setsChanged = true;
  const written = new IXF(city.toFile());
  const theirs = written.entries.find((e) => e.type === SETS && e.group === STYLES);
  const ours = written.entries.find((e) => e.type === SETS && e.group === 1);
  check(!!theirs && same(written.get(theirs), styles), 'the mods’ record is written as it came');
  check(
    !!ours &&
      new DataView(written.get(ours).buffer).getUint32(written.get(ours).byteOffset, true) ===
        0xe523f3fb,
    'the game’s record takes the new building set',
  );
  check(
    new City(written.bytes).sets.building === 'e523f3fb',
    'read again, the city has the new set',
  );
}

// ----- 2. the landmark locks' entries in the City Planner's record -----
{
  // the mods' entry (sc3kre re/analysis/LANDMARK_LOCKS.md 1): a building's key with a landmark's
  // number, built 0, unlocked 'L'
  const entry = new Uint8Array(14);
  entry.set(u32s(0x207edc0e, 0x57e, 0x5c3e0001));
  entry[13] = 0x4c;
  let tried = 0;
  for (const file of cities) {
    const plain = new City(read(file));
    const record = plain.rewardRecord;
    if (!record || !record.items.length) {
      continue;
    }
    tried++;
    const where = path.basename(file);
    // the file as the mods would save it: the game's entries, then theirs
    plain.rewardRecord = { ...record, others: [entry] };
    plain.rewardItems = record.items;
    const city = new City(plain.toFile());
    const found = city.rewardRecord;
    check(!!found, where + ': the record is found with the mods’ entry in it');
    if (!found) {
      continue;
    }
    check(
      JSON.stringify(found.items) === JSON.stringify(record.items) &&
        found.others.length === 1 &&
        same(found.others[0], entry),
      where + ': the rewards are the game’s entries, the mods’ one set aside',
      { items: found.items.length, others: found.others.length },
    );
    // the simulation reads the same rewards as from the file without the entry
    assets.use(city.sets);
    const base = new City(read(file));
    new Sim(base, new Editor(base, assets), { invented: true, seed: 7 });
    new Sim(city, new Editor(city, assets), { invented: true, seed: 7 });
    check(
      JSON.stringify(city.rewardItems) === JSON.stringify(base.rewardItems),
      where + ': the simulation keeps the rewards it reads without the entry',
      [city.rewardItems, base.rewardItems],
    );
    const packed = packRewards(city.raw, found, city.rewardItems);
    check(
      same(packed.subarray(packed.length - 14), entry) &&
        new DataView(packed.buffer).getUint32(8, true) === city.rewardItems.length + 1,
      where + ': written back, the mods’ entry is at the record’s end and counted',
    );
    const again = new City(city.toFile());
    check(
      !!again.rewardRecord &&
        again.rewardRecord.others.length === 1 &&
        same(again.rewardRecord.others[0], entry) &&
        JSON.stringify(again.rewardRecord.items) === JSON.stringify(city.rewardItems.map(asRead)),
      where + ': saved and read again, the entry is still there',
    );
    if (tried === 3) {
      break;
    }
  }
  check(tried > 0, 'a saved city with a reward to try it on', tried);
}

console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
