// The Landscape menu's Raise Terrain, Lower Terrain, Level Terrain and Place Water (edit/terrain.js,
// docs/systems/TERRAIN-TOOLS-NOTES.md), without a browser.
//  1. The prices are the game's: RaiseTerrain, LowerTerrain and LevelTerrain 25 and
//     DecorativeWater 150 in the budget's special costs, Demolish 5.
//  2. In every city that has open ground: a click of Raise Terrain on a level tile with nothing
//     round it lifts its four corners one step and nothing else when the ground round is within 3
//     of it, for $25 (the longplay's "$25 a click"); Lower Terrain puts it back for $25.  Where the
//     ground round has to be eased, every corner moved is within 4 of its eight neighbours that
//     were within 4 before, and the price is the corners' quarter-prices summed ring by ring.
//  3. A tile beside anything built, diagonally too, cannot be raised or lowered: its corners touch
//     the building's tile.  Trees on the tiles round are cleared at $5 a tile.
//  4. Ground lowered under the sea's level fills with the sea, and a whirlpool within 5 tiles
//     refuses a raise but not Place Water.
//  5. Level Terrain brings every corner of a dragged stretch to the height of the first tile's
//     corner (x + 1, y), and costs a quarter of 25 for each unit any corner moved, with the
//     easing round it.
//  6. Place Water on a dry tile with nothing built round it costs $150 for four dry corners, sets
//     the water at each dry corner to the land there, leaves the land, makes the tile wet, takes
//     the zones of the nine tiles away and clears their trees; a wet tile is refused.
//  7. A stroke the city cannot pay for changes nothing.  Undo gives back the city's bytes, and a
//     changed city is saved and read back with its land and water as they were left.
//  8. Pipes and the subway under ground the tools move follow it (edit/underground.js
//     settleUnder): a line sunk in the middle and then levelled over lies on the level ground in
//     pieces that fit it; opening a city leaves the game's own lines as they are.
// usage: node checks/checkterrain.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { TERRAIN_WHY, WHIRL_REACH } from '../src/edit/terrain.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = fs
  .readdirSync(path.join(root, 'Cities'))
  .filter((f) => /\.sc3$/i.test(f))
  .sort()
  .map((f) => path.join(root, 'Cities', f));
let failures = 0;
const must = (ok, what) => {
  if (!ok) {
    failures++;
    console.log('FAIL', what);
  }
};
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};

// 1. the prices
{
  const city = open(files[0]);
  const editor = new Editor(city, assets);
  for (const [name, price] of [
    ['RaiseTerrain', 25],
    ['LowerTerrain', 25],
    ['LevelTerrain', 25],
    ['DecorativeWater', 150],
    ['Demolish', 5],
  ]) {
    must(editor.special(name) === price, `${name} costs ${editor.special(name)}, not ${price}`);
  }
}

// the heights of the corners of a rectangle of tiles and one round it
const cornersAround = (city, x0, y0, x1, y1, pad) => {
  const out = [];
  for (let cy = y0 - pad; cy <= y1 + 1 + pad; cy++) {
    for (let cx = x0 - pad; cx <= x1 + 1 + pad; cx++) {
      if (cx >= 0 && cy >= 0 && cx <= city.N && cy <= city.N) {
        out.push([cx, cy, city.landAt(cx, cy)]);
      }
    }
  }
  return out;
};

// whether nothing is built, planted or wet on the tiles of a rectangle
const open3 = (editor, x0, y0, x1, y1) =>
  editor
    .rectTiles(x0, y0, x1, y1)
    .every(
      ([x, y]) =>
        !editor.buildingAt(x, y) &&
        !editor.pieceAt(x, y) &&
        !editor.city.floraAt(x, y) &&
        !editor.wet(x, y),
    ) && editor.rectTiles(x0, y0, x1, y1).length === (x1 - x0 + 1) * (y1 - y0 + 1);

const tally = { raised: 0, eased: 0, refused: 0, levelled: 0, watered: 0, flooded: 0 };

for (const file of files) {
  const name = path.basename(file);
  const city = open(file);
  const editor = new Editor(city, assets);
  if (!editor.priced) {
    continue;
  }
  city.funds = 1e9;
  const N = city.N;
  const sea = city.seaLevel();
  const start = city.serialize().slice();
  // a level dry tile with nothing on the nine tiles round it, the ground within 3 of it, well
  // above the sea; and one where the ground round is steeper
  let calm = null;
  let steep = null;
  let beside = null;
  let roomy = null;
  for (let y = 6; y < N - 6 && !(calm && steep && beside && roomy); y++) {
    for (let x = 6; x < N - 6 && !(calm && steep && beside && roomy); x++) {
      const c = editor.corners(x, y);
      // room to level a 3 x 3 stretch round (x, y): the easing round it stays on open ground
      if (!roomy && c[0] > sea + 6 && open3(editor, x - 3, y - 3, x + 3, y + 3)) {
        roomy = [x, y];
      }
      if (c.some((h) => h !== c[0]) || c[0] <= sea + 2 || c[0] > 250) {
        continue;
      }
      if (!beside && editor.buildingAt(x + 1, y + 1) && open3(editor, x, y, x, y)) {
        beside = [x, y];
      }
      if (!open3(editor, x - 1, y - 1, x + 1, y + 1)) {
        continue;
      }
      const round = cornersAround(city, x, y, x, y, 1);
      const most = Math.max(...round.map((q) => Math.abs(q[2] - c[0])));
      if (!calm && most <= 3 && cornersAround(city, x, y, x, y, 2).every((q) => q[2] > sea)) {
        calm = [x, y];
      } else if (!steep && most === 4) {
        steep = [x, y];
      }
    }
  }
  // 2. raise and lower a calm tile
  if (calm) {
    const [x, y] = calm;
    const before = cornersAround(city, x, y, x, y, 3);
    const plan = editor.planTerrain('raise', calm, calm);
    must(plan.ok && plan.cost === 25, `${name}: raising (${x}, ${y}) costs ${plan.cost}, not 25`);
    must(plan.land.size === 4, `${name}: raising (${x}, ${y}) moves ${plan.land.size} corners`);
    must(editor.terraform(plan), `${name}: (${x}, ${y}) not raised`);
    for (const [cx, cy, h] of before) {
      const corner = cx >= x && cx <= x + 1 && cy >= y && cy <= y + 1;
      must(
        city.landAt(cx, cy) === h + (corner ? 1 : 0),
        `${name}: corner (${cx}, ${cy}) at ${city.landAt(cx, cy)} after the raise, was ${h}`,
      );
    }
    const back = editor.planTerrain('lower', calm, calm);
    must(back.ok && back.cost === 25, `${name}: lowering (${x}, ${y}) costs ${back.cost}`);
    editor.terraform(back);
    must(
      before.every(([cx, cy, h]) => city.landAt(cx, cy) === h),
      `${name}: lowering did not give back the ground raised`,
    );
    tally.raised++;
  }
  // the easing round a tile whose neighbours are 4 off already
  if (steep) {
    const [x, y] = steep;
    const before = new Map(
      cornersAround(city, x, y, x, y, 8).map(([cx, cy, h]) => [cy * (N + 1) + cx, h]),
    );
    const h = city.landAt(x, y);
    const kind = cornersAround(city, x, y, x, y, 1).some((q) => q[2] === h - 4) ? 'raise' : 'lower';
    const plan = editor.planTerrain(kind, steep, steep);
    must(plan.land.size > 4, `${name}: ${kind} at (${x}, ${y}) eases nothing`);
    if (plan.ok) {
      editor.terraform(plan);
      for (const [k, h] of before) {
        const cx = k % (N + 1);
        const cy = (k - cx) / (N + 1);
        if (city.landAt(cx, cy) === h) {
          continue;
        }
        for (const [dx, dy] of [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
          [1, 1],
          [-1, -1],
          [1, -1],
          [-1, 1],
        ]) {
          const n = (cy + dy) * (N + 1) + cx + dx;
          if (before.has(n) && Math.abs(before.get(n) - h) <= 4) {
            must(
              Math.abs(city.landAt(cx + dx, cy + dy) - city.landAt(cx, cy)) <= 4,
              `${name}: corner (${cx}, ${cy}) left more than 4 from (${cx + dx}, ${cy + dy})`,
            );
          }
        }
      }
      editor.undo();
      tally.eased++;
    }
  }
  // 3. beside a building
  if (beside) {
    for (const kind of ['raise', 'lower']) {
      const plan = editor.planTerrain(kind, beside, beside);
      must(!plan.ok && plan.why === TERRAIN_WHY.built, `${name}: ${kind} beside a building`);
      must(!editor.terraform(plan), `${name}: ${kind} beside a building changed the city`);
    }
    tally.refused++;
  }
  // 4. a whirlpool: refuses within 5 tiles, not further; Place Water goes on
  if (calm) {
    const [x, y] = calm;
    const near = [{ x: x + WHIRL_REACH + 0.5, y: y + 0.5 }];
    const far = [{ x: x + WHIRL_REACH + 1.5, y: y + 0.5 }];
    must(
      editor.planTerrain('raise', calm, calm, near).why === TERRAIN_WHY.whirlpool,
      `${name}: a whirlpool 5 tiles off does not stop a raise`,
    );
    must(
      editor.planTerrain('raise', calm, calm, far).ok,
      `${name}: a whirlpool 6 tiles off stops a raise`,
    );
    must(
      editor.planTerrain('water', calm, calm, near).ok,
      `${name}: a whirlpool stops Place Water`,
    );
  }
  // 5. level a 3 x 3 stretch round an open tile, dragged from its far corner
  if (roomy) {
    const [x, y] = roomy;
    const from = [x + 1, y + 1];
    const to = [x - 1, y - 1];
    const plan = editor.planTerrain('level', from, to);
    const height = city.landAt(x + 2, y + 1);
    let units = 0;
    for (let cy = y - 1; cy <= y + 2; cy++) {
      for (let cx = x - 1; cx <= x + 2; cx++) {
        units += Math.abs(city.landAt(cx, cy) - height);
      }
    }
    if (units) {
      must(plan.ok, `${name}: levelling round (${x}, ${y}) refused: ${plan.why}`);
      must(
        plan.cost >= Math.floor((25 * units) / 4),
        `${name}: levelling costs ${plan.cost}, under ${Math.floor((25 * units) / 4)}`,
      );
      editor.terraform(plan);
      for (let cy = y - 1; cy <= y + 2; cy++) {
        for (let cx = x - 1; cx <= x + 2; cx++) {
          must(city.landAt(cx, cy) === height, `${name}: corner (${cx}, ${cy}) not levelled`);
        }
      }
      tally.levelled++;
    } else {
      must(plan.why === TERRAIN_WHY.same, `${name}: level ground levelled`);
    }
  }
  // 6. Place Water
  if (calm) {
    const [x, y] = calm;
    const was = editor.corners(x, y);
    city.setZone(x + 1, y, 1);
    city.setFlora(x - 1, y + 1, 0x31);
    const dry = [0, 0, 0, 0].filter(
      (_, i) => was[i] > city.waterAt(x + [0, 1, 1, 0][i], y + [0, 0, 1, 1][i]),
    ).length;
    const plan = editor.planTerrain('water', calm, calm);
    must(
      plan.ok && plan.cost === Math.floor((150 * dry) / 4) + 5,
      `${name}: water at (${x}, ${y}) costs ${plan.cost} with ${dry} dry corners and a tree`,
    );
    editor.terraform(plan);
    must(editor.wet(x, y), `${name}: (${x}, ${y}) is not wet after Place Water`);
    must(same(editor.corners(x, y), was), `${name}: Place Water moved the land`);
    must(city.zoneAt(x + 1, y) === 0, `${name}: Place Water left a zone beside it`);
    must(city.floraAt(x - 1, y + 1) === 0, `${name}: Place Water left a tree beside it`);
    const again = editor.planTerrain('water', calm, calm);
    must(!again.ok && again.why === TERRAIN_WHY.water, `${name}: water placed on water`);
    // a building round the tile refuses it
    if (beside) {
      must(
        editor.planTerrain('water', beside, beside).why === TERRAIN_WHY.built,
        `${name}: water placed beside a building`,
      );
    }
    editor.undo();
    tally.watered++;
  }
  // ground lowered under the sea fills with it: lower a calm tile near the sea until it is under
  if (calm && city.landAt(calm[0], calm[1]) - sea <= 6) {
    for (let i = 0; i < 12 && city.landAt(calm[0], calm[1]) >= sea; i++) {
      const plan = editor.planTerrain('lower', calm, calm);
      if (!plan.ok) {
        break;
      }
      editor.terraform(plan);
    }
    if (city.landAt(calm[0], calm[1]) < sea) {
      must(editor.wet(calm[0], calm[1]), `${name}: ground under the sea is dry`);
      must(city.waterAt(calm[0], calm[1]) === sea, `${name}: the water is not at the sea's level`);
      tally.flooded++;
    }
  }
  // 7. no money, saving, and undo
  if (calm) {
    const back = new City(city.toFile());
    must(same(back.land, city.land) && same(back.water, city.water), `${name}: not saved as left`);
    const funds = city.funds;
    const tile = [calm[0], calm[1]];
    const paid = editor.planTerrain('raise', tile, tile);
    if (paid.ok) {
      city.funds = paid.cost - 1;
      const plan = editor.planTerrain('raise', tile, tile);
      must(!plan.ok && /not enough money/.test(plan.why), `${name}: a raise the city cannot pay`);
      must(!editor.terraform(plan), `${name}: a raise the city cannot pay changed the city`);
    }
    city.funds = funds;
    while (editor.undo()) {
      // back to the start
    }
    city.funds = 1e9;
    must(same(city.serialize(), start), `${name}: undo did not give back the city's bytes`);
  }
}
// 8. Pipes and the subway follow the ground the tools move.  The game asks only what is on the
// surface, and every pipe and piece of subway it saved sits at the height of its tile's first
// corner, with a slope piece only on a slope.  A line laid across open ground, sunk in the middle
// with Lower Terrain and then levelled over, is left on the level ground in pieces that fit it,
// at its height; undo puts it back.  Opening a city leaves the game's own lines as they are.
const onGround = (editor, line, tiles) =>
  tiles.every(([x, y]) => {
    const piece = editor.lineAt(line, x, y);
    const h = editor.corners(x, y);
    const flat = Math.min(...h) === Math.max(...h);
    return !piece || (piece.z === h[0] && (!flat || !line.slopeIds.has(piece.id)));
  });
const settled = { opened: 0, levelled: 0 };
for (const file of files) {
  const name = path.basename(file);
  const city = open(file);
  const lines = JSON.stringify([city.nets[1], city.nets[2]]);
  const editor = new Editor(city, assets);
  must(JSON.stringify([city.nets[1], city.nets[2]]) === lines, `${name}: opening it moved a pipe`);
  settled.opened++;
  if (!editor.priced || !editor.pipeReady || settled.levelled >= 4) {
    continue;
  }
  city.funds = 1e9;
  const N = city.N;
  const sea = city.seaLevel();
  let spot = null;
  for (let y = 8; y < N - 8 && !spot; y++) {
    for (let x = 8; x < N - 16 && !spot; x++) {
      if (editor.corners(x, y)[0] > sea + 8 && open3(editor, x - 4, y - 4, x + 10, y + 4)) {
        spot = [x, y];
      }
    }
  }
  if (!spot) {
    continue;
  }
  const start = city.serialize().slice();
  const [x0, y] = spot;
  for (const line of [editor.lines.pipe, editor.lines.subway]) {
    if (!line.ready) {
      continue;
    }
    const tiles = [0, 1, 2, 3, 4, 5, 6].map((i) => [x0 + i, y]);
    const laid = editor.layLine(line, tiles, true);
    must(laid.ok, `${name}: ${line.noun} not laid at (${x0}, ${y}): ${laid.why}`);
    for (let i = 0; i < 3; i++) {
      editor.terraform(editor.planTerrain('lower', [x0 + 3, y], [x0 + 3, y]));
    }
    must(
      editor.corners(x0 + 3, y)[0] < editor.corners(x0, y)[0],
      `${name}: the ground under the ${line.noun} was not lowered`,
    );
    const sunk = tiles.filter(([x]) => {
      const h = editor.corners(x, y);
      return Math.max(...h) - Math.min(...h) <= 2;
    });
    must(
      onGround(editor, line, sunk),
      `${name}: the ${line.noun} did not follow the lowered ground`,
    );
    const plan = editor.planTerrain('level', [x0 - 1, y - 1], [x0 + 7, y + 1]);
    must(plan.ok, `${name}: levelling over the ${line.noun} refused: ${plan.why}`);
    editor.terraform(plan);
    const height = city.landAt(x0, y - 1);
    must(
      tiles.every(([x]) => {
        const piece = editor.lineAt(line, x, y);
        return piece && piece.z === height && !line.slopeIds.has(piece.id);
      }),
      `${name}: the ${line.noun} levelled over is not level at ${height}`,
    );
    must(
      onGround(editor, line, tiles),
      `${name}: the ${line.noun} levelled over is off the ground`,
    );
    must(!editor.refitLine(line, tiles), `${name}: the ${line.noun} levelled over does not fit`);
  }
  while (editor.undo()) {
    // back to the start
  }
  city.funds = 1e9;
  must(same(city.serialize(), start), `${name}: undo did not put the lines and ground back`);
  settled.levelled++;
}
console.log(
  `lines under the ground: ${settled.opened} cities opened as saved, levelled over in ${settled.levelled}`,
);
must(settled.levelled >= 3, 'too few cities to level a line over');
console.log(
  `terrain: ${files.length} cities; raised and lowered in ${tally.raised}, eased in ${tally.eased}, ` +
    `refused beside a building in ${tally.refused}, flooded in ${tally.flooded}, levelled in ` +
    `${tally.levelled}, water placed in ${tally.watered}`,
);
must(tally.raised >= 10 && tally.levelled >= 3 && tally.watered >= 10, 'too few cities tried');
if (failures) {
  console.log(failures + ' failures');
  process.exit(1);
}
console.log('all terrain checks passed');
