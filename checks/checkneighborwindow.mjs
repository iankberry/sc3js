// The Neighbors Map window without a browser (game/city-hall/region-map.js,
// game/city-hall/neighbor-layout.js, city/city.js nationalPop; docs/ui/NEIGHBORS-NOTES.md).
//  1. The land round the city (SIMDIRT class 0x43010716): made twice from the same city it is the
//     same; every point has a height a signed byte holds; the middle 86 x 86 (but its outer ring)
//     is the city's own ground (height over water) as the game samples it; beyond an edge whose middle is under
//     water lies the game's sea (-20); the game's random numbers follow its rule.
//  2. The national population: every one of the game's cities keeps one, at the end of its record;
//     Frankfurt's is 70,841,792 (the manual's picture of the window, taken later in the same
//     city, shows 70,463,149).
//  3. The layout: a click at each label's place picks that neighbour, the middle is the city, the
//     map's corners and outside it nothing; the compass's letters by the game's turn; the window
//     opens at 50,50 and stays on a small screen.
//  4. The deals' rows: Berlin's garbage from Upper Marazan, Moscow's power from Marcello and
//     Frankfurt's offer read as the game's words with the simoleon and the rate's unit; what the
//     city pays is less than nothing, what it is paid more.
//  5. Every word of the window is the game's own, by its number.
// usage: node checks/checkneighborwindow.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { parseTextTable } from '../src/formats/text-table.js';
import { budgetMoney } from '../src/game/city-hall/budget-layout.js';
import {
  NEIGHBOR_AT,
  NEIGHBOR_OWN_WORDS,
  NEIGHBOR_TEXT,
  SPOTS,
  compassLetters,
  dealCells,
  dealMonthly,
  neighborOpensAt,
  popWords,
  spotAt,
} from '../src/game/city-hall/neighbor-layout.js';
import {
  REGION,
  REGION_CITY,
  REGION_CITY_AT,
  REGION_SEED,
  RegionRandom,
  regionHeights,
} from '../src/game/city-hall/region-map.js';
import { checker, cityFiles } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);
const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i);
const named = (word) => files.find((f) => path.basename(f).startsWith(word));
const readCity = (file) => new City(new Uint8Array(fs.readFileSync(file)));
const groundOf = (city) => ({
  N: city.N,
  land: (x, y) => city.landAt(x, y),
  water: (x, y) => city.waterAt(x, y),
});
const table = parseTextTable(
  new Uint8Array(fs.readFileSync(path.join(root, 'Apps/Res/Text/ENGLISH/SC3StringsWindow.IXF'))),
);
const words = (number) => table.get(number);

// 1. the land round the city
{
  const random = new RegionRandom(REGION_SEED);
  // the game's rule worked by hand: s * 0x41c64e6d + 0x3039 over 64 bits, bits 16 to 47 out
  let s = BigInt(REGION_SEED);
  let agree = true;
  for (let k = 0; k < 1000; k++) {
    const v = s * 0x41c64e6dn + 0x3039n;
    s = v & 0xffffffffn;
    if (random.next() !== Number((v >> 16n) & 0xffffffffn)) {
      agree = false;
    }
  }
  check(agree, 'the region’s random numbers follow the game’s rule');
  const spread = new RegionRandom(1);
  let inside = true;
  for (let k = 0; k < 2000; k++) {
    const v = spread.between(-2, 10);
    inside &&= v >= -2 && v <= 10;
  }
  check(inside, 'a number between two lies between them');

  let same = true;
  let bytes = true;
  let middle = true;
  let seas = true;
  let bad = null;
  for (const word of ['Frankfurt', 'Berlin', 'London', 'Moscow', 'Madrid']) {
    const file = named(word);
    if (!file) {
      continue;
    }
    const city = readCity(file);
    const ground = groundOf(city);
    const a = regionHeights(ground);
    const b = regionHeights(ground);
    if (a.length !== REGION * REGION || !a.every((v, k) => v === b[k])) {
      same = false;
      bad = [word, 'same'];
    }
    if (!a.every((v) => v >= -128 && v <= 127)) {
      bytes = false;
      bad = [word, 'bytes'];
    }
    // (its outermost ring is the sea's or the border's where the game's fills reach it)
    for (let i = 1; i < REGION_CITY - 1; i++) {
      for (let j = 1; j < REGION_CITY - 1; j++) {
        const tx = Math.floor((i * city.N) / REGION_CITY);
        const ty = Math.floor((j * city.N) / REGION_CITY);
        const v = Math.max(0, Math.min(255, city.landAt(tx, ty) - city.waterAt(tx, ty)));
        const want = ((v & 0xff) << 24) >> 24;
        if (a[(i + REGION_CITY_AT) * REGION + j + REGION_CITY_AT] !== want) {
          middle = false;
          bad = [word, 'middle', i, j];
        }
      }
    }
    // the edge of the picture beyond a wet edge of the city is sea
    const wet = (x, y) => city.waterAt(x, y) > city.landAt(x, y);
    const N = city.N;
    const sides = [
      [wet(0, N >> 1), (k) => a[k]],
      [wet(N - 2, N >> 1), (k) => a[(REGION - 1) * REGION + k]],
      [wet(N >> 1, 0), (k) => a[k * REGION]],
      [wet(N >> 1, N - 2), (k) => a[k * REGION + REGION - 1]],
    ];
    for (const [sea, at] of sides) {
      if (sea && at(REGION >> 1) !== -20) {
        seas = false;
        bad = [word, 'sea'];
      }
    }
  }
  check(same, 'the same city makes the same land twice', bad);
  check(bytes, 'every height is a signed byte', bad);
  check(middle, 'the middle 86 x 86 is the city’s own ground over its water', bad);
  check(seas, 'beyond an edge whose middle is under water lies the game’s sea', bad);
}

// 2. the national population
{
  const missing = [];
  for (const file of files) {
    const pop = readCity(file).nationalPop;
    if (!(pop > 0)) {
      missing.push(path.basename(file));
    }
  }
  check(missing.length === 0, 'every city keeps a national population', missing);
  const frankfurt = named('Frankfurt');
  const pop = frankfurt && readCity(frankfurt).nationalPop;
  check(
    pop === 70841792 && popWords(pop) === '70,841,792',
    'Frankfurt’s national population is 70,841,792',
    pop,
  );
}

// 3. the layout
{
  const picks = SPOTS.map((spot) => {
    const [x, y] = NEIGHBOR_AT.label[spot];
    return spotAt(x + NEIGHBOR_AT.labelWide / 2, y + 20);
  });
  const [lx, ly, lw] = NEIGHBOR_AT.land;
  const [mx, my] = NEIGHBOR_AT.label.middle;
  check(
    picks.join() === SPOTS.join() &&
      spotAt(mx + NEIGHBOR_AT.labelWide / 2, my + 20) === 'middle' &&
      spotAt(lx + lw / 2, ly + 5) === null &&
      spotAt(lx + 5, ly + lw / 2) === null &&
      spotAt(lx + 2, ly + 2) === null &&
      spotAt(lx + lw + 5, ly + lw / 2) === null,
    'a click on each neighbour’s place picks it, the middle is the city, the corners nothing',
    picks,
  );
  const letters = [0, 1, 2, 3].map((t) =>
    compassLetters(t)
      .map((n) => words(n))
      .join(''),
  );
  check(
    letters.join() === 'NWSE,ENWS,SENW,WSEN',
    'the compass’s letters go round with the game’s turn (top, left, bottom, right)',
    letters,
  );
  check(
    neighborOpensAt(1280, 800).join() === '50,50' && neighborOpensAt(400, 470).join() === '28,25',
    'the window opens at 50,50 and stays on a small screen',
  );
}

// 4. the deals' rows
{
  const rows = [];
  for (const [word, list] of [
    ['Berlin', 'deals'],
    ['Moscow', 'deals'],
    ['Frankfurt', 'offers'],
  ]) {
    const file = named(word);
    const all = file && readCity(file).neighbors;
    const deal = all && all[list][0];
    if (deal) {
      rows.push(dealCells(deal, dealMonthly(deal, deal.least), budgetMoney, words).join(' | '));
    }
  }
  check(
    rows.join('\n') ===
      [
        'Gives you garbage | $9/100 Tons | $1,071',
        'Sells you power | $12/1000 MW-h | -$504',
        'Gives you garbage | $8/100 Tons | $360',
      ].join('\n'),
    'the deals’ rows: what the deal does, its rate and unit, the month’s money (Frankfurt’s as the manual has it)',
    rows,
  );
}

// 5. the words
{
  const missing = Object.entries(NEIGHBOR_OWN_WORDS).filter(
    ([number, text]) => table.get(+number) !== text,
  );
  const used = [
    NEIGHBOR_TEXT.title,
    ...NEIGHBOR_TEXT.heads,
    NEIGHBOR_TEXT.nationalPop,
    NEIGHBOR_TEXT.city,
    NEIGHBOR_TEXT.discuss,
    ...NEIGHBOR_TEXT.letters,
    ...NEIGHBOR_TEXT.kinds,
    ...NEIGHBOR_TEXT.units,
  ].filter((n) => !(n in NEIGHBOR_OWN_WORDS));
  check(
    missing.length === 0 && used.length === 0,
    'every word of the window is the game’s own, by its number',
    { missing, used },
  );
}
console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
