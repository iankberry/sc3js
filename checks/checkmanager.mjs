// The Building Replacement Manager without a browser (game/buildings/manager-layout.js; the window
// itself is tests/game-manager.mjs; docs/systems/CUSTOMIZE-NOTES.md).
//  1. The window's buildings: every one of the 338 kinds of the game's list, each with a lot of 1
//     to 5 tiles and a picture; the five kinds of the filters by the game's tree of kinds and its
//     reward list: the zones' buildings are homes, shops and industry, the rewards' buildings
//     (Mayor's House, City Hall, the Stadium) are rewards, the hospital and the power plants the
//     rest; the 25 filters share the 338 out, none twice.
//  2. The count's words and the strip's parts as the game places them: 0x267 wide, as tall as its
//     arrows (132), the four arrows in a column at its right, the current picture under the
//     frame's lower box; the row rolls half the way at a time and gets there.
//  3. The set: Clear Set empties it; Import Set adds another file's pairs (theirs win, the rest
//     stay), leaving out a user-made building BAT.DAT does not have; a city file with no record
//     gives an empty set.
// usage: node checks/checkmanager.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import {
  clearReplacementSet,
  emptyReplacementSet,
  mergeReplacementSet,
  replacementSetOfFile,
  setReplacement,
} from '../src/city/replacement-set.js';
import {
  KIND_FILTERS,
  MANAGER_AT,
  SET_KIND,
  SET_STRIP,
  SIZE_FILTERS,
  cellX,
  filteredEntries,
  kindsOf,
  replaceableEntries,
  scrollOf,
  scrollStep,
  setCountWords,
  stripPlaces,
} from '../src/game/buildings/manager-layout.js';
import { checker, cityFiles } from './kit.mjs';
import { loadAssets } from './render-node.mjs';
const root = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let fails = 0;
const check = checker('plain', () => fails++);
const assets = loadAssets(root);

// ----- 1. the window's buildings -----
const kinds = kindsOf(assets);
const entries = replaceableEntries(assets, kinds);
check(
  entries.length === 338 &&
    entries.every((entry) => entry.lot >= 1 && entry.lot <= 5 && entry.table) &&
    new Set(entries.map((entry) => entry.id)).size === 338,
  'the window has the 338 kinds of the game’s list, each with a lot of 1 to 5 tiles and a picture',
  entries.length,
);
const byName = (words) => entries.filter((entry) => words.test(assets.ownName(0x57e, entry.id)));
const kindOfName = (words) => [...new Set(byName(words).map((entry) => entry.kind))];
check(
  kinds.rewards.size === 19 && kinds.rewards.has(10110) && kinds.rewards.has(14600),
  'the reward kinds are the 19 of Advisor-CityPlanner.ini’s [REWARD_BUILDINGS]',
  [...kinds.rewards],
);
check(
  String(kindOfName(/^Mayor's House$/)) === String([SET_KIND.rewards]) &&
    String(kindOfName(/^City Hall$/)) === String([SET_KIND.rewards]) &&
    String(kindOfName(/^Stadium$/)) === String([SET_KIND.rewards]) &&
    String(kindOfName(/^Hospital$/)) === String([SET_KIND.others]) &&
    String(kindOfName(/Power Plant/)) === String([SET_KIND.others]),
  'Mayor’s House, City Hall and the Stadium are rewards; the hospital and the power plants the rest',
  [kindOfName(/^Mayor's House$/), kindOfName(/^Hospital$/), kindOfName(/Power Plant/)],
);
const zoned = (kind) =>
  entries
    .filter((entry) => entry.kind === kind)
    .every((entry) => {
      const fam = (assets.ownOccupant(0x57e, entry.id).get(0x65) || [0])[0];
      return kind === 0
        ? fam >= 3000 && fam < 5000
        : kind === 1
          ? fam >= 5000 && fam < 8000
          : fam >= 8000 && fam < 10000;
    });
check(
  zoned(SET_KIND.homes) && zoned(SET_KIND.shops) && zoned(SET_KIND.industry),
  'homes, shops and industry are the buildings of the three zones’ kinds',
);
let shared = 0;
const table = [];
for (let kind = 0; kind < KIND_FILTERS.length; kind++) {
  const row = [];
  for (let size = 1; size <= SIZE_FILTERS.length; size++) {
    const shown = filteredEntries(entries, kind, size);
    shared += shown.length;
    row.push(shown.length);
  }
  table.push(row.join(' '));
}
check(shared === 338, 'the 25 filters share the 338 out, none twice', shared);
console.log('     by kind (rows) and size (columns):', table.join(' / '));

// ----- 2. the count and the strip -----
check(
  setCountWords('%x%  of %y% Buildings Selected', 9, 338) === '9  of 338 Buildings Selected',
  'the count puts the buildings shown and all of them in the game’s words',
);
const places = stripPlaces();
check(
  places.x === 0x10 &&
    places.y === 0xe4 &&
    places.w === 0x267 &&
    places.h === 132 &&
    places.arrows.map((arrow) => [arrow.x, arrow.y].join(',')).join(' ') ===
      '587,230 587,262 587,294 587,326' &&
    places.arrows.map((arrow) => arrow.step).join(',') === '-1,-4,4,1',
  'the strip: 0x267 wide at (0x10, 0xe4), 132 high; one back, four back, four on, one on at its right',
  places,
);
check(
  cellX(places, 5, scrollOf(5)) === MANAGER_AT.frame.x + 12 &&
    places.cellY === MANAGER_AT.frame.y + 202 &&
    places.cellY + SET_STRIP.cell <= places.row.y + places.row.h,
  'the current picture fills the frame’s lower box, inside the strip’s row',
  [cellX(places, 5, scrollOf(5)), places.cellY],
);
let scroll = 0;
const steps = [];
for (let i = 0; i < 12 && scroll !== scrollOf(4); i++) {
  scroll = scrollStep(scroll, scrollOf(4));
  steps.push(scroll);
}
check(
  steps[0] === scrollOf(4) / 2 && scroll === scrollOf(4) && steps.length < 12,
  'the row rolls half the way at a time and gets there',
  steps,
);
check(SET_STRIP.repeatMs === 300, 'a held arrow steps every 300 ms at the most');

// ----- 3. the set -----
const users = assets.userBuildingsOf();
const ids = [...assets.replaceableList().keys()];
const set = emptyReplacementSet();
setReplacement(set, ids[0], users[0].number);
setReplacement(set, ids[1], users[1].number);
const other = emptyReplacementSet();
setReplacement(other, ids[1], users[2].number);
setReplacement(other, ids[2], users[3].number);
setReplacement(other, ids[3], 0x12345678);
const added = mergeReplacementSet(set, other, (number) => assets.userBuildings.has(number));
check(
  added === 2 &&
    set.replacements.get(ids[0]) === users[0].number &&
    set.replacements.get(ids[1]) === users[2].number &&
    set.replacements.get(ids[2]) === users[3].number &&
    !set.replacements.has(ids[3]),
  'Import Set adds the other set’s pairs, theirs winning, and leaves out a building BAT.DAT lacks',
  [...set.replacements],
);
clearReplacementSet(set);
check(set.replacements.size === 0 && set.types.size === 0, 'Clear Set empties the set');
// a city file with a pair, read back as a set; a file with no record, an empty set
const starter = cityFiles(path.join(root, 'Cities')).find((file) => /\.st3$/i.test(file));
const city = new City(new Uint8Array(fs.readFileSync(starter)));
setReplacement(city.replacementSet, ids[0], users[0].number);
const fromFile = replacementSetOfFile(city.toFile());
const none = replacementSetOfFile(new Uint8Array(fs.readFileSync(starter)));
check(
  fromFile.replacements.get(ids[0]) === users[0].number && none.replacements.size === 0,
  'a city file’s set reads back from its bytes; a starter town without the record gives none',
  [path.basename(starter), [...fromFile.replacements], none.replacements.size],
);

console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
