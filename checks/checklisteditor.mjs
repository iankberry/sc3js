// The Building List Editor without a browser (game/buildings/list-editor-layout.js, formats/bld.js,
// assets/made-buildings.js; the window itself is tests/game-listeditor.mjs;
// docs/systems/CUSTOMIZE-NOTES.md).
//  1. The game's building files: each of the Buildings folder reads to a lot of 1 to 4 tiles, a
//     name, an architect and a picture of 200 x 200; each of those BAT.DAT has by number has its
//     lot and name there; two are not on BAT.DAT's list (the Tutorial House, Zweikky Unpainted).
//  2. A building made from its file: 20 pictures, four zooms by four views and the nearest the
//     third's drawn twice as large, the lot's width at each zoom; in the first view as large as
//     BAT.DAT's (its height within 2 pixels or 2%) and covering what BAT.DAT's covers (97% or
//     more in the mean at the third zoom).  Put on the list it is answered by its number; taken off, a building of
//     BAT.DAT is gone; the list as BAT.DAT has it comes back with nothing changed.
//  3. The lists' rules: the Active List by name byte by byte, Add's place and its question, the
//     Look in list by name with the case aside, the size's words; what the tick keeps; the pairs
//     of a city set whose building is gone are taken out.
//  4. The window as the code places it: the tick at (0x1d1, 0x134) standing on the plate along
//     the bottom, inside the window; every part inside it.
//  5. Beyond the game, files from elsewhere (app/building-list.js): a building file picked is
//     taken into Other Files and one that is not is refused; the kept list reads one put on from
//     there by its place in Other Files.
// usage: node checks/checklisteditor.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  OTHER_FOLDER,
  isOtherPath,
  otherBuildingFiles,
  takeOtherFiles,
  useKeptBuildingList,
} from '../src/app/building-list.js';
import { madePictures } from '../src/assets/made-buildings.js';
import { emptyReplacementSet, pruneReplacementSet } from '../src/city/replacement-set.js';
import { parseBld } from '../src/formats/bld.js';
import {
  EDITOR_AT,
  activeEntries,
  activeWords,
  addPlace,
  buildingFileRows,
  changedList,
  nameLess,
  sizeWords,
} from '../src/game/buildings/list-editor-layout.js';
import { checker } from './kit.mjs';
import { loadAssets } from './render-node.mjs';
const root = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let fails = 0;
const check = checker('plain', () => fails++);
const assets = loadAssets(root);
assets.use(null);

// ----- 1. the building files -----
const folder = path.join(root, 'Buildings');
const names = fs.existsSync(folder)
  ? fs.readdirSync(folder).filter((name) => /\.bld$/i.test(name))
  : [];
const files = names.map((name) => ({
  name,
  bld: parseBld(new Uint8Array(fs.readFileSync(path.join(folder, name)))),
}));
check(
  files.length >= 15 &&
    files.every(
      ({ bld }) =>
        bld &&
        bld.lot >= 1 &&
        bld.lot <= 4 &&
        bld.name &&
        bld.architect &&
        bld.picture &&
        bld.picture.w === 200 &&
        bld.picture.h === 200,
    ),
  'every building file reads to a lot of 1 to 4 tiles, a name, an architect and a picture of 200 x 200',
  files.map(({ name, bld }) => [name, bld && [bld.lot, bld.name, bld.picture && bld.picture.w]]),
);
const onBat = files.filter(({ bld }) => assets.batBuildings.has(bld.number));
check(
  onBat.length >= 13 &&
    onBat.every(({ bld }) => {
      const one = assets.batBuildings.get(bld.number);
      return one.lot === bld.lot && one.name === bld.name;
    }),
  'the files BAT.DAT has by number have its lot and name there (' + onBat.length + ')',
  onBat.map(({ bld }) => [bld.name, assets.batBuildings.get(bld.number).name]),
);
const batNames = new Set([...assets.batBuildings.values()].map((one) => one.name));
const offList = files.filter(({ bld }) => !batNames.has(bld.name)).map(({ bld }) => bld.name);
check(
  offList.sort().join() === 'Tutorial House,Zweikky Unpainted',
  'two of the files are not on BAT.DAT’s list: the Tutorial House and Zweikky Unpainted',
  offList,
);

// ----- 2. a building made from its file -----
// how much of two pictures' cover is shared, the pictures put on their anchors
const shared = (a, b) => {
  let both = 0;
  let either = 0;
  const w = Math.max(a.w, b.w);
  const top = Math.max(a.oy, b.oy);
  const bottom = Math.max(a.h - a.oy, b.h - b.oy);
  const at = (s, x, y) =>
    x < s.w && y + s.oy >= 0 && y + s.oy < s.h ? s.px[(y + s.oy) * s.w + x] >>> 24 : 0;
  for (let y = -top; y < bottom; y++) {
    for (let x = 0; x < w; x++) {
      const p = at(a, x, y);
      const q = at(b, x, y);
      both += p && q ? 1 : 0;
      either += p || q ? 1 : 0;
    }
  }
  return either ? both / either : 0;
};
let sized = true;
let covers = 0;
for (const { bld } of onBat) {
  const bat = assets.batBuildings.get(bld.number);
  const table = assets.spriteTable(bat.table);
  const made = madePictures(bld.lot, bld.picture);
  for (let zoom = 0; zoom < 4; zoom++) {
    const theirs = assets.sprite(table.entries[zoom * 4].sprite);
    const ours = made[zoom * 4];
    if (ours.w !== theirs.w || Math.abs(ours.h - theirs.h) > Math.max(2, 0.02 * theirs.h)) {
      sized = false;
    }
  }
  covers += shared(assets.sprite(table.entries[12].sprite), made[12]);
}
covers /= Math.max(1, onBat.length);
check(
  sized,
  'in the first view a made building is as large as BAT.DAT’s at every zoom (its height within 2 pixels or 2%)',
);
check(
  covers >= 0.97,
  'and covers what BAT.DAT’s covers (' +
    covers.toFixed(3) +
    ' in the mean at the third zoom; 0.97 asked)',
  covers,
);
const tutorialFile = files.find(({ bld }) => bld.name === 'Tutorial House');
const made = tutorialFile && assets.madeBuilding(tutorialFile.bld, 'Buildings/Tutorial House.bld');
const madeTable = made && assets.spriteTable(made.table);
const widths = madeTable
  ? madeTable.entries.map((entry) => (assets.sprite(entry.sprite) || {}).w)
  : [];
check(
  madeTable &&
    madeTable.entries.length === 20 &&
    widths.join() === '8,8,8,8,16,16,16,16,32,32,32,32,64,64,64,64,64,64,64,64' &&
    madeTable.entries.slice(16).every((entry) => entry.flag === 2) &&
    assets.sprite(madeTable.entries[1].sprite).px[0] ===
      assets.sprite(madeTable.entries[0].sprite).px[7],
  'a made building has 20 pictures, the lot’s width at each zoom, the nearest the third’s drawn twice as large, the second view the first turned over',
  widths,
);
const dupont = [...assets.batBuildings.values()].find((one) => one.name === 'Dupont House');
assets.useBuildingList([dupont.number], [made]);
check(
  !assets.userBuildings.has(dupont.number) &&
    assets.userBuildings.get(made.number) === made &&
    assets.userBuildingsOf(1).includes(made),
  'put on the list it is answered by its number; a building of BAT.DAT taken off is gone',
);
assets.useBuildingList();
check(
  assets.userBuildings.size === assets.batBuildings.size && !assets.userBuildings.has(made.number),
  'with nothing changed the list is BAT.DAT’s again',
);

// ----- 3. the lists' rules -----
const rows = activeEntries(assets.userBuildings);
check(
  rows.length === assets.batBuildings.size &&
    rows.every((row, i) => i === 0 || !nameLess(row.name, rows[i - 1].name)) &&
    nameLess('HiTech Lab', 'Hotel Splash') &&
    nameLess('Zz', 'a'),
  'the Active List is by name, byte by byte (capitals first)',
  rows.map((row) => row.name),
);
const hotel = addPlace(rows, 'Hotel Splash');
const tutorial = addPlace(rows, 'Tutorial House');
check(
  hotel.same &&
    rows[hotel.index].name === 'Hotel Splash' &&
    !tutorial.same &&
    (tutorial.index === rows.length || nameLess('Tutorial House', rows[tutorial.index].name)) &&
    nameLess(rows[tutorial.index - 1].name, 'Tutorial House'),
  'Add finds a row of the same name to ask about, or the place before the first greater name',
  [hotel, tutorial],
);
check(
  activeWords({ name: 'Tutorial House', added: true }) === '+ Tutorial House' &&
    activeWords(rows[0]) === rows[0].name &&
    sizeWords('Size:', 3) === 'Size: 3x3',
  'a building put on and not yet kept is marked “+ ”; the size reads “Size: 3x3”',
);
const fileRows = buildingFileRows([
  { path: 'game/Buildings/b.bld' },
  { path: 'game/Buildings/A.BLD' },
  { path: 'game/Buildings/c house.bld' },
]);
check(
  fileRows.map((row) => row.name).join() === 'A,b,c house',
  'the Look in list is by name with the case aside, each without “.bld”',
  fileRows.map((row) => row.name),
);
const bat = new Set([1, 2, 3]);
const kept = changedList(
  { added: [{ path: 'x.bld', number: 9 }], removed: [] },
  new Set([2, 9]),
  [{ path: 'y.bld', number: 3 }],
  bat,
);
check(
  JSON.stringify(kept) === JSON.stringify({ added: [{ path: 'y.bld', number: 3 }], removed: [2] }),
  'the tick keeps BAT.DAT’s buildings taken off and the files put on; one put on before and taken off goes',
  kept,
);
const set = emptyReplacementSet();
set.replacements.set(10, 2);
set.replacements.set(11, 3);
set.types.set(10, 1);
check(
  pruneReplacementSet(set, (number) => number !== 2) === 1 &&
    !set.replacements.has(10) &&
    !set.types.has(10) &&
    set.replacements.get(11) === 3,
  'the pairs of a set whose building is gone are taken out, the rest stay',
);

// ----- 4. the window -----
const at = EDITOR_AT;
const inside = ([x, y, w, h]) => x >= 4 && y >= 0 && x + w <= at.w - 4 && y + (h || 0) <= at.h - 4;
check(
  at.tick[0] + 42 + 6 === at.w &&
    at.h - 4 - at.foot === at.tick[1] - 1 &&
    [
      at.activeLabel,
      at.active,
      at.frame,
      [at.size[0], at.size[1], at.size[2], 10],
      [at.add.x, at.add.y, at.add.w, at.add.h],
      at.lookInLabel,
      [...at.folders, 19],
      at.files,
      [...at.other, 130, 22],
    ].every(inside) &&
    at.other[0] + 130 < at.tick[0],
  'the tick at (0x1d1, 0x134) stands on the plate along the bottom; every part is inside the window',
  at,
);

// ----- 5. files from elsewhere -----
if (files.length) {
  const tower = fs.readFileSync(path.join(folder, files[0].name));
  const taken = await takeOtherFiles([
    new File([tower], 'My Tower.bld'),
    new File(['not a building'], 'notes.bld'),
  ]);
  const listedOther = (await otherBuildingFiles()).map((file) => file.path);
  check(
    taken.files.length === 1 &&
      taken.files[0].path === OTHER_FOLDER + '/My Tower.bld' &&
      isOtherPath(taken.files[0].path) &&
      !isOtherPath('Buildings/My Tower.bld') &&
      taken.refused.join() === 'notes.bld' &&
      listedOther.join() === OTHER_FOLDER + '/My Tower.bld',
    'a building file picked is taken into Other Files; one that is not is refused',
    [taken, listedOther],
  );
  const made = await useKeptBuildingList(assets, [], {
    added: [
      { path: OTHER_FOLDER + '/My Tower.bld', number: files[0].bld.number >>> 0 },
      { path: OTHER_FOLDER + '/Gone.bld', number: 1 },
    ],
    removed: [],
  });
  check(
    made.length === 1 &&
      made[0].name === files[0].bld.name &&
      made[0].path === OTHER_FOLDER + '/My Tower.bld',
    'the kept list reads a building put on from Other Files; one no longer kept is left out',
    made.map((one) => [one.name, one.path]),
  );
  assets.useBuildingList();
}

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
