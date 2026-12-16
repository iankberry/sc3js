// A new city as the game's New City Options window and Terrain Edit screen make it
// (city/terrain-generator.js, city/new-city.js, game/start/new-city-layout.js;
// docs/ui/NEW-CITY-NOTES.md), without a browser.
//  1. The generator: the same seed and settings give the same ground and another seed other
//     ground; every size gives (N + 1)^2 corners; the sea is where the water stands; a coast
//     picked leaves the middle of its edge under water and the edge across from it dry; a lake
//     gives more water than none; hard ground is pressed flatter than easy.
//  2. Every terrain of the folder is a pattern, and laying one out again at its own size gives
//     every object its own length; a pattern of 256 tiles laid out at 192 gives the objects of a
//     terrain of 192 their lengths.
//  3. A city of each of the four sizes is made from a pattern: its size, the funds of its
//     difficulty, 1 January of its start year, four neighbours with names all different, of 2,000
//     to 14,999 people; written and read back, its record says a city with its name, mayor, funds
//     and date and holds its map, and its sets are those chosen.
//  4. The made city runs: its simulation starts and a month goes by with no error.
//  5. The Pick Features picture: with the view not turned its four edges are the generator's four
//     coasts as the map has them; turned, each side names another edge, all four still different;
//     a river across the screen changes switch with every quarter turn.  The sliders' knobs go
//     from the top (255) to the bottom (0) and back.
// usage: node checks/checknewcity.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { dayOf } from '../src/city/calendar.js';
import { CITY_SIZES, START_FUNDS, isTemplate, layOut, makeCity } from '../src/city/new-city.js';
import {
  COAST_I0,
  COAST_IMAX,
  COAST_J0,
  COAST_JMAX,
  FIRST_TERRAIN,
  LAKE,
  RIVER_ACROSS_I,
  RIVER_ACROSS_J,
  generateTerrain,
} from '../src/city/terrain-generator.js';
import { Editor } from '../src/edit/editor.js';
import { FILE_KIND, readPreview } from '../src/formats/city-preview.js';
import { parseTextTable } from '../src/formats/text-table.js';
import {
  chosenSets,
  coastOn,
  featuresOf,
  knobTop,
  knobValue,
} from '../src/game/start/new-city-layout.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);
// a plain random number of our own, the same on every run
const seeded = (seed) => () => {
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  return (seed >>> 8) / 0x1000000;
};
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// ----- 1. the generator -----
const ground = (size, more = {}) =>
  generateTerrain({ size, seed: 4242, ...FIRST_TERRAIN, difficulty: 2, ...more });
{
  const a = ground(128);
  const b = ground(128);
  const c = ground(128, { seed: 4243 });
  check(
    same(a.land, b.land) && same(a.water, b.water) && same(a.trees, b.trees),
    'the same seed and settings give the same ground',
  );
  check(!same(a.land, c.land), 'another seed gives other ground');
  for (const size of CITY_SIZES) {
    const g = ground(size);
    const C = size + 1;
    check(
      g.corners === C && g.land.length === C * C && g.water.length === C * C,
      'a map of ' + size + ' has ' + C + ' x ' + C + ' corners',
      [g.corners, g.land.length],
    );
  }
  // where the water is above the land it stands at the sea's height or above
  const wetAtSea = a.water.every((w, i) => w <= a.land[i] || w >= a.sea);
  check(wetAtSea, 'water stands at the sea or above it', a.sea);
  const C = 129;
  const wet = (g, i, j) => g.water[i * C + j] > g.land[i * C + j];
  const coastJ0 = ground(128, { features: COAST_J0 });
  check(
    wet(coastJ0, 64, 0) && !wet(coastJ0, 64, 128),
    'a coast along j = 0 is under water at the middle of that edge and dry across the map',
  );
  const water = (g) => g.water.reduce((n, w, i) => n + (w > g.land[i] ? 1 : 0), 0);
  const plain = ground(128, { features: 0 });
  const lake = ground(128, { features: LAKE });
  check(water(lake) > water(plain), 'a lake gives more water than none', [
    water(lake),
    water(plain),
  ]);
  const spread = (g) => {
    const dry = g.land.filter((h, i) => h >= g.water[i]);
    return Math.max(...dry) - Math.min(...dry);
  };
  const hills = { hills: 0xc0, features: 0 };
  // easy presses the land the most (the divisors 12, 6 and 3, and even steps), hard the least
  check(
    spread(ground(128, { ...hills, difficulty: 1 })) <
      spread(ground(128, { ...hills, difficulty: 3 })),
    'easy ground is flatter than hard',
  );
}

// ----- 2. the patterns -----
const terrainDir = path.join(root, 'Cities', 'Terrains');
const terrains = fs
  .readdirSync(terrainDir)
  .filter((f) => /\.sct$/i.test(f))
  .sort()
  .map((f) => new City(new Uint8Array(fs.readFileSync(path.join(terrainDir, f)))));
const lengths = (city) =>
  city.marks.map((m, i) => (i + 1 < city.marks.length ? city.marks[i + 1] : city.raw.length) - m);
check(
  terrains.length > 0 && terrains.every(isTemplate),
  'every terrain of the folder is a pattern',
);
check(
  terrains.every((t) =>
    same(
      layOut(t, t.N, seeded(1)).map((o) => o.length),
      lengths(t),
    ),
  ),
  'each laid out again at its own size gives every object its own length',
);
const big = terrains.find((t) => t.N === 256);
const middling = terrains.filter((t) => t.N === 192).map(lengths);
if (big && middling.length > 1) {
  // the objects whose length differs between the terrains of 192 themselves hold lists that
  // grow with what is on the map, and are left out
  const fixed = middling[0].map((n, i) => middling.every((l) => l[i] === n));
  const laid = layOut(big, 192, seeded(2)).map((o) => o.length);
  const wrong = laid
    .map((n, i) => (fixed[i] && n !== middling[0][i] ? i : -1))
    .filter((i) => i >= 0);
  check(
    wrong.length === 0 && fixed.filter(Boolean).length >= laid.length - 3,
    'a pattern of 256 laid out at 192 gives the lengths of the terrains of 192',
    wrong,
  );
}

// ----- 3. made cities -----
const simText = parseTextTable(
  new Uint8Array(fs.readFileSync(path.join(root, 'Apps/Res/Text/ENGLISH/SC3StringsSim.IXF'))),
);
const choice = {
  name: 'Testville',
  mayor: 'Mayor Test',
  disasters: true,
  autoBudget: false,
  landscape: 0,
  trees: 2,
  buildings: 1,
};
const made = {};
CITY_SIZES.forEach((size, k) => {
  const difficulty = (k % 3) + 1;
  const year = [1900, 1950, 2000, 1950][k];
  const city = makeCity(big, {
    ...choice,
    size,
    difficulty,
    year,
    sets: chosenSets(choice),
    ground: ground(size, { difficulty }),
    words: (n) => simText.get(n),
    random: seeded(size),
  });
  made[size] = city;
  const list = city.neighbors ? city.neighbors.list : [];
  check(
    city.N === size &&
      city.funds === START_FUNDS[difficulty] &&
      city.day === dayOf(year, 1, 1) &&
      list.length === 4 &&
      new Set(list.map((n) => n.name)).size === 4 &&
      list.every((n) => n.name && n.mayor && n.pop >= 2000 && n.pop < 15000),
    'a city of ' + size + ': size, funds, 1 January ' + year + ', four neighbours',
    [city.N, city.funds, city.day, list.map((n) => [n.name, n.pop])],
  );
  const bytes = city.toFile();
  const back = new City(bytes);
  const record = readPreview(bytes);
  check(
    back.N === size &&
      back.funds === city.funds &&
      record &&
      record.kind === FILE_KIND.city &&
      record.figures &&
      record.figures.name === choice.name &&
      record.figures.mayor === choice.mayor &&
      record.figures.year === year &&
      record.figures.funds === city.funds &&
      record.picture &&
      record.picture.w === size,
    '  written and read back, with its record',
    [back.N, back.funds, record && record.figures],
  );
  check(
    back.sets && back.sets.flora === 'c55a6d84' && back.sets.building === 'e523f3fb',
    '  with the sets chosen',
    back.sets,
  );
});

// ----- 4. it runs -----
{
  const assets = loadAssets(root);
  const city = made[128];
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  let month = false;
  let error = null;
  try {
    for (let i = 0; i < 40 && !month; i++) {
      month = !!sim.step().month;
    }
  } catch (e) {
    error = e;
  }
  check(
    month && !error && Number.isFinite(city.funds),
    'the made city runs a month',
    String(error),
  );
}

// ----- 5. the Pick Features picture -----
{
  const sides = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'];
  check(
    same(
      sides.map((side) => coastOn(side, 0)),
      [COAST_J0, COAST_IMAX, COAST_JMAX, COAST_I0],
    ),
    'not turned, the four edges are the coasts at y = 0, x = 0, y = N and x = N',
  );
  for (let rot = 1; rot < 4; rot++) {
    const coasts = sides.map((side) => coastOn(side, rot));
    check(
      new Set(coasts).size === 4 && coasts[0] !== coastOn('topLeft', rot - 1),
      'turned ' + rot + ': four different coasts, each side another edge',
      coasts,
    );
  }
  const river = { coasts: {}, middle: 2 };
  check(
    featuresOf(river, 0) === RIVER_ACROSS_J && featuresOf(river, 1) === RIVER_ACROSS_I,
    'a river across the screen changes switch with a quarter turn',
  );
  check(
    featuresOf({ coasts: {}, middle: null }, 0, FIRST_TERRAIN.features) === FIRST_TERRAIN.features,
    'until the middle is clicked it is the first terrain’s lake and river',
  );
  check(
    knobValue(knobTop(255)) === 255 &&
      knobValue(knobTop(0)) === 0 &&
      knobTop(255) < knobTop(0) &&
      Math.abs(knobValue(knobTop(0x40)) - 0x40) <= 3,
    'the knobs go from the top (255) to the bottom (0) and back',
  );
}

console.log(failures ? failures + ' FAILED' : 'all passed');
process.exit(failures ? 1 : 0);
