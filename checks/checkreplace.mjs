// Customize Your City without a browser: the user-made buildings the game ships drawn
// (Apps/BARender/BAT.DAT), the game's list of buildings that may be replaced, a city's set of
// replacements and its record in the city's file (docs/systems/CUSTOMIZE-NOTES.md).
//  1. BAT.DAT: 15 user-made buildings, each with a name, an architect, a lot of 1 to 5 tiles and a
//     table of 20 pictures (5 zooms by 4 views), every one of which is there and reads.
//  2. The list ([ReplaceableBuildings] of SC3CityScheme.ini): 338 kinds, every one an occupant the
//     game's files have; of the placed buildings the library, the incinerator and every power
//     plant are on it and the pumping station and the subway station are not (the Query windows
//     on film).
//  3. The record: every city of the game's that has it has it empty (16 bytes); a set of pairs is
//     written in the order of the game's map (by the occupant's key) and read back the same.
//  4. In Madison: a kind put in place of by a user-made building answers with its table and name,
//     its own record stays as it was, the Query window offers Replace and names the architect;
//     the scene draws the user-made building's picture where the kind stands; saved and opened
//     again the city keeps the pair, and taken away again it is drawn as before.
//  5. A starter town (whose file has no record) gets the record when saved, and opens again.
//  6. The information boxes' words: a value too long for its room goes on in lines, broken
//     between words (a word longer than a line broken at the edge); a short one is one line.
// usage: node checks/checkreplace.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BAT_GROUP } from '../src/assets/user-buildings.js';
import { City } from '../src/city/city.js';
import {
  SET_ENTRY,
  readReplacementSet,
  replacementSetRecord,
  setReplacement,
} from '../src/city/replacement-set.js';
import { Editor } from '../src/edit/editor.js';
import { wrapWords } from '../src/game/buildings/replacement-layout.js';
import { IXF } from '../src/formats/ixf.js';
import { queryAt } from '../src/query/query.js';
import { Scene } from '../src/render/scene.js';
import { Sim } from '../src/sim/sim.js';
import { checker, cityFiles } from './kit.mjs';
import { loadAssets } from './render-node.mjs';
const root = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let fails = 0;
const check = checker('plain', () => fails++);
const assets = loadAssets(root);

// ----- 1. BAT.DAT -----
const users = assets.userBuildingsOf();
const tables = users.map((one) => assets.spriteTable(one.table));
const pictures = tables.map((table) =>
  table ? table.entries.filter((entry) => entry && assets.sprite(entry.sprite)).length : 0,
);
check(
  users.length === 15 &&
    users.every((one) => one.name && one.architect && one.lot >= 1 && one.lot <= 5) &&
    users.every((one) => one.table[1] === BAT_GROUP),
  'BAT.DAT has 15 user-made buildings, each named, with an architect and a lot of 1 to 5 tiles',
  users.map((one) => [one.name, one.architect, one.lot]),
);
check(
  tables.every((table) => table && table.entries.length === 20) && pictures.every((n) => n === 20),
  'each has a table of 20 pictures, every one there and read',
  pictures,
);
const bySize = [1, 2, 3, 4, 5].map((size) => assets.userBuildingsOf(size).length);
console.log('     by lot size, 1 to 5:', bySize.join(', '));

// ----- 2. the list -----
const list = assets.replaceableList();
const name = (id) => assets.buildingName(0x57e, id);
check(
  list.size === 338 &&
    [...list.values()].every(
      (row) =>
        (row.type === 0x207edc0e || row.type === 0x220055e1) &&
        assets.ownOccupant(0x57e, row.number),
    ),
  'the list has 338 kinds, every one an occupant of the game’s files',
  list.size,
);
const named = (words) =>
  [...list.keys()].filter((id) => words.test(name(id))).map((id) => name(id));
const plants = named(/Power Plant|Solar Power/);
check(
  named(/^Library$/).length === 1 && named(/^Incinerator$/).length === 1 && plants.length === 7,
  'the library, the incinerator and the seven power plants are on it',
  [named(/^Library$/), named(/^Incinerator$/), plants],
);

const notOn = new Map();
for (const file of cityFiles(path.join(root, 'Cities'), /\.sc3$/i)) {
  for (const b of new City(new Uint8Array(fs.readFileSync(file))).buildings) {
    const called = name(b.id);
    if (/^Pumping Station$|^Subway Station$/.test(called)) {
      notOn.set(called, assets.isReplaceable(b.id));
    }
  }
}
check(
  notOn.size >= 2 && [...notOn.values()].every((on) => !on),
  'the pumping station and the subway station are not (' + [...notOn.keys()].join(', ') + ')',
  [...notOn],
);

// ----- 3. the record -----
const cities = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3)$/i);
let withRecord = 0;
let empty = 0;
let without = 0;
for (const file of cities) {
  const ixf = new IXF(new Uint8Array(fs.readFileSync(file)));
  const entry = ixf.entries.find(
    (e) =>
      e.type === SET_ENTRY.type && e.group === SET_ENTRY.group && e.number === SET_ENTRY.number,
  );
  if (!entry) {
    without++;
    continue;
  }
  withRecord++;
  const data = ixf.get(entry);
  if (data.length === 16 && readReplacementSet(data).replacements.size === 0) {
    empty++;
  }
}
check(
  withRecord > 0 && empty === withRecord,
  'every city of the game’s with the record has it empty, 16 bytes (' +
    withRecord +
    ' with it, ' +
    without +
    ' without)',
  [withRecord, empty],
);
const set = readReplacementSet(null);
setReplacement(set, 0x9035, users[2].number);
setReplacement(set, 0x10, users[0].number, 0x220055e1);
setReplacement(set, 0x5, users[1].number);
const bytes = replacementSetRecord(set);
const back = readReplacementSet(bytes);
const view = new DataView(bytes.buffer);
const keys = [0, 1, 2].map((k) => [
  view.getUint32(16 + 24 * k, true),
  view.getUint32(24 + 24 * k, true),
]);
check(
  bytes.length === 16 + 3 * 24 &&
    view.getUint32(12, true) === 3 &&
    JSON.stringify(keys) ===
      JSON.stringify([
        [0x207edc0e, 0x5],
        [0x207edc0e, 0x9035],
        [0x220055e1, 0x10],
      ]) &&
    JSON.stringify([...back.replacements].sort()) ===
      JSON.stringify([...set.replacements].sort()) &&
    back.types.get(0x10) === 0x220055e1,
  'a set is written in the order of the game’s map (type, then number) and read back the same',
  keys,
);

// ----- 4. Madison -----
const madisonFile = path.join(root, 'Cities', 'Madison, WI.sc3');
const city = new City(new Uint8Array(fs.readFileSync(madisonFile)));
assets.use(city.sets, city.replacements);
const standing = city.buildings.filter(
  (b) => (b.st & 255) === 1 && (b.w || 1) === 2 && assets.isReplaceable(b.id),
);
const kinds = new Map();
for (const b of standing) {
  kinds.set(b.id, (kinds.get(b.id) || []).concat([b]));
}
const [id, ofKind] = [...kinds].sort((a, b) => b[1].length - a[1].length)[0];
const one = assets.userBuildingsOf(2)[0];
const ownTable = assets.occupant(0x57e, id).get(0x67)[0];
const ownName = name(id);
const sim = new Sim(city, new Editor(city, assets), { assets });
setReplacement(city.replacementSet, id, one.number, list.get(id).type);
assets.use(city.sets, city.replacements);
const record = assets.occupant(0x57e, id);
check(
  record.get(0x67)[0] === one.table &&
    name(id) === one.name &&
    assets.ownOccupant(0x57e, id).get(0x67)[0][2] === ownTable[2] &&
    assets.ownName(0x57e, id) === ownName,
  ofKind.length +
    ' buildings of a kind (' +
    ownName +
    ') put in place of by ' +
    one.name +
    ': the kind answers with its table and name, its own record as it was',
  [record.get(0x67), name(id)],
);
const answer = queryAt(sim, ofKind[0].x, ofKind[0].y, {});
const architect = answer.rows.find((row) => row.id === 'architect');
check(
  answer.replaceable &&
    answer.name === one.name &&
    architect &&
    architect.value === one.architect &&
    architect.label === assets.uiText.get(0x132),
  'the Query window offers Replace, names it and ends with its architect',
  [answer.replaceable, answer.name, architect],
);
const tableNames = (key) => {
  const table = assets.spriteTable(key);
  return new Set(table ? table.entries.filter(Boolean).map((entry) => entry.sprite) : []);
};
const sceneNames = () =>
  new Set(new Scene(city, assets, 2, 0, {}).build().flatMap((item) => [item.picture, item.bare]));
const inScene = sceneNames();
const userNames = tableNames(one.table);
const ownNames = tableNames(ownTable);
check(
  [...userNames].some((n) => inScene.has(n)) && ![...ownNames].some((n) => inScene.has(n)),
  'the scene draws the user-made building’s pictures where the kind stands, and none of its own',
  [
    [...userNames].filter((n) => inScene.has(n)).length,
    [...ownNames].filter((n) => inScene.has(n)),
  ],
);
const saved = city.toFile();
const reopened = new City(saved);
check(
  reopened.replacements.get(id) === one.number && reopened.replacements.size === 1,
  'saved and opened again, the city keeps the pair',
  [...reopened.replacements],
);
setReplacement(city.replacementSet, id, null);
assets.use(city.sets, city.replacements);
const after = sceneNames();
check(
  JSON.stringify(assets.occupant(0x57e, id).get(0x67)[0]) === JSON.stringify(ownTable) &&
    name(id) === ownName &&
    [...ownNames].some((n) => after.has(n)) &&
    ![...userNames].some((n) => after.has(n)),
  'taken away again, the kind is its own and drawn as before',
  name(id),
);

// ----- 5. a starter town -----
const starter = cities.find((file) => /\.st3$/i.test(file));
if (starter) {
  const town = new City(new Uint8Array(fs.readFileSync(starter)));
  const had = !!town.replacementEntry;
  const written = new IXF(town.toFile());
  const entry = written.entries.find(
    (e) =>
      e.type === SET_ENTRY.type && e.group === SET_ENTRY.group && e.number === SET_ENTRY.number,
  );
  const again = new City(town.toFile());
  check(
    !had && entry && written.get(entry).length === 16 && again.replacements.size === 0,
    'a starter town gets the record, empty, when saved (' + path.basename(starter) + ')',
    [had, entry && entry.length],
  );
}

// ----- 6. the information boxes' words -----
const sixEach = (text) => text.length * 6;
const wrapped = [
  wrapWords('Kankakee Jr. High School', 110, sixEach),
  wrapWords('Hotel Splash', 110, sixEach),
  wrapWords('Supercalifragilisticexpialidocious', 60, sixEach),
  wrapWords('', 110, sixEach),
];
check(
  JSON.stringify(wrapped) ===
    JSON.stringify([
      ['Kankakee Jr. High', 'School'],
      ['Hotel Splash'],
      ['Supercalif', 'ragilistic', 'expialidoc', 'ious'],
      [''],
    ]) && wrapped.flat().every((line) => sixEach(line) <= 110),
  'a value too long for its box goes on in lines, broken between words; a short one is one line',
  wrapped,
);

console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
