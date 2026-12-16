// The game's files must read the same whatever order they arrive in, and every record must be found
// under its own name.
// A record is named by the type of its file and a number; the numbers alone are shared between
// files (416 pictures in the main folder have a namesake in another file), and
// Occupant/HOLIDAYF.IXF gives three ordinary lot fillers a holiday record under their own names.
// Kept by number alone, which picture or record won depended on the order the files were read in:
// read in a browser's order, two Prehistoric Llama Shrines in Farmsville were drawn as a holiday
// park three tiles wide, over the road and rail beside them.
//  1. Nothing is stored twice: no record takes another's place.
//  2. Read forwards and backwards, every table holds the same records.
//  3. Every occupant's table of pictures is found, and every picture it lists, in the file the
//  table names.
//  4. The holiday records stand in for the three fillers whatever the order, as in the game (the
//     holiday file's segment is in front of the ordinary one): in both orders the fillers are the
//     holiday records under their ordinary names, and every building of every city is drawn with
//     the same occupant.
// usage: node checks/checkfiles.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const B = loadAssets(root, true);
// 1
must(
  !assets.clashes.length && !B.clashes.length,
  'records stored twice: ' + assets.clashes.concat(B.clashes).slice(0, 8).join(', '),
);
// 2
let records = 0;
const stores = (X) => [['main', X.base], ['holiday', X.seasonal], ...X.sets];
const sa = stores(assets);
const sb = new Map(stores(B));
must(sa.length === sb.size, 'the two orders give different add-on sets');
for (const [name, st] of sa) {
  const other = sb.get(name);
  must(other, 'set ' + name + ' is missing read backwards');
  for (const kind of ['sprites', 'info', 'tkb', 'bin']) {
    must(
      st[kind].size === other[kind].size,
      name +
        ' ' +
        kind +
        ': ' +
        st[kind].size +
        ' records forwards, ' +
        other[kind].size +
        ' backwards',
    );
    for (const [k, d] of st[kind]) {
      const e = other[kind].get(k);
      must(
        e && same(d, e),
        name + ' ' + kind + ' ' + k + ' differs with the order the files are read in',
      );
      records++;
    }
  }
}
// 3
let occupants = 0;
let pictures = 0;
for (const setKey of [null, ...assets.sets.keys()]) {
  assets.use({ building: setKey, flora: setKey });
  for (const key of (setKey ? assets.sets.get(setKey) : assets.base).tkb.keys()) {
    const [typ, id] = key.split(':').map(Number);
    const occupant = assets.occupant(typ, id);
    const ref = occupant && occupant.get(0x67);
    if (!ref) {
      continue;
    }
    occupants++;
    const what =
      (occupant.get(0x64) || ['?'])[0] + ' (' + typ.toString(16) + ':' + id.toString(16) + ')';
    const table = assets.spriteTable(ref[0]);
    must(table, 'no table of pictures for ' + what);
    for (const e of table.entries) {
      must(
        assets.find('sprites', e.sprite),
        what +
          ' lists picture ' +
          e.num.toString(16) +
          ' of file type ' +
          e.type.toString(16) +
          ', which is not there',
      );
      pictures++;
    }
  }
}
// 4
const FILLERS = { 0xbd8: 'Garden', 0xfc2: 'Prehistoric Llama Shrine', 0xfbb: "Tarmac o' Plenty" };
const HOLIDAY_RECORDS = {
  0xbd8: 'Gingerbread House',
  0xfc2: 'Holiday Filler 1',
  0xfbb: 'Holiday Filler 2',
};
must(
  assets.seasonal.tkb.size === 3 &&
    Object.keys(FILLERS).every((id) => assets.seasonal.tkb.has(0x57e + ':' + id)),
  'HOLIDAYF.IXF should hold the holiday records of three fillers, got ' +
    [...assets.seasonal.tkb.keys()],
);
const files = cityFiles(path.join(root, 'Cities'));
let buildings = 0;
let fillers = 0;
let setFillers = 0;
for (const f of files) {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  B.use(city.sets);
  for (const [id, name] of Object.entries(FILLERS)) {
    for (const X of [assets, B]) {
      // the holiday record is the one used, as in the game, and it keeps the ordinary name; a
      // building set of the city's own with a record for the filler comes first (its segment is
      // registered last of all)
      const first = X.active.find((st) => st.tkb.has(0x57e + ':' + id));
      if (first !== X.seasonal) {
        setFillers++;
        continue;
      }
      must(
        X.occupant(0x57e, +id).get(0x64)[0] === HOLIDAY_RECORDS[id] &&
          X.buildingName(0x57e, +id) === name,
        'occupant ' +
          (+id).toString(16) +
          ' should be the record ' +
          HOLIDAY_RECORDS[id] +
          ' named ' +
          name +
          ', is ' +
          X.occupant(0x57e, +id).get(0x64)[0] +
          ' named ' +
          X.buildingName(0x57e, +id),
      );
    }
  }
  for (const building of city.buildings) {
    const ia = assets.shownAs(building);
    const ib = B.shownAs(building);
    const oa = assets.occupant(building.typ, ia);
    const ob = B.occupant(building.typ, ib);
    buildings++;
    if (FILLERS[building.id]) {
      fillers++;
    }
    must(
      ia === ib &&
        !oa === !ob &&
        (!oa || (oa.get(0x64)[0] === ob.get(0x64)[0] && same(oa.get(0x67)[0], ob.get(0x67)[0]))),
      path.basename(f) +
        ': the building at ' +
        building.x +
        ',' +
        building.y +
        ' is drawn differently with the order the files are read in',
    );
  }
}
console.log(
  'ok: ' +
    records +
    ' records the same read forwards and backwards, none stored twice; ' +
    occupants +
    ' occupants find their tables and all ' +
    pictures +
    ' pictures; ' +
    buildings +
    ' buildings in ' +
    files.length +
    ' cities drawn alike (' +
    fillers +
    ' of them the three fillers with a holiday record; ' +
    setFillers +
    " times a building set's own record came first)",
);
