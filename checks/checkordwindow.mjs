// Checks the game page's Ordinances window without a browser (game/city-hall/ordinance-layout.js;
// docs/ui/ORDINANCES-NOTES.md).
//  1. The texts: the title, the two headings, the total's label and the seven advisers' names
//     are in the game's tables and as wide as on film in the window's fonts.
//  2. The measures, against the film's window of 1988 (Longplay #1 part 11: 7 advisers and 38
//     ordinances): the first bar and the first rows where the film has them, how far the list
//     scrolls, the thumb at the three places the film shows it, and where the window opens on a
//     screen the film's size.
//  3. The order, in a city with all 42 ordinances on offer (Berlin, 2067): the advisers as on film
//     and under each its ordinances by their numbers, which is the film's order (part 21) row for
//     row; a city offers only what is on offer, and an adviser with nothing on offer has no bar.
//  4. The figures: money as the film writes it, the colours of a cost and of the total, and the
//     list's rows keep the simulation's own monthly money for each ordinance.
//  5. What a point of the list is: a tick box and its name, an adviser's button, the rest of a row,
//     nothing outside the list.
// The game's words are named by table and number, never quoted.
// usage: node checks/checkordwindow.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import {
  ADVISER_NAME,
  COST_COLOUR,
  NAME_FONT,
  ORDINANCE_AT,
  ORDINANCE_FONT,
  ORDINANCE_TEXT,
  costColour,
  ordinanceHeight,
  ordinanceHit,
  ordinanceMoney,
  ordinanceMost,
  ordinanceOpensAt,
  ordinanceRows,
  ordinanceThumb,
  totalColour,
} from '../src/game/city-hall/ordinance-layout.js';
import { UiArt } from '../src/gameui/art.js';
import { Paint } from '../src/gameui/paint.js';
import { ADVISERS } from '../src/sim/city-hall/ordinances.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let failed = 0;
const check = checker('plain', () => failed++);

const assets = loadAssets(GAME);
const art = new UiArt();
const textFolder = path.join(GAME, 'Apps/Res/Text/ENGLISH');
for (const name of fs.readdirSync(textFolder)) {
  if (UiArt.wants('game/Apps/Res/Text/ENGLISH/' + name)) {
    art.addFile(
      'game/Apps/Res/Text/ENGLISH/' + name,
      new Uint8Array(fs.readFileSync(path.join(textFolder, name))),
    );
  }
}
const paint = new Paint(art);
const words = (number) => art.text('sc3stringswindow', number);
const simWords = (number) => (assets.simText.get(number) || '').trim();
const wide = (font, text) => paint.width(font, text);

// 1. the texts, as wide as on film (MAIN9 for all but the ordinances' names)
{
  const film = { title: 0, name: 59, cost: 128, total: 81 };
  for (const [part, number] of Object.entries(ORDINANCE_TEXT)) {
    const text = words(number);
    check(
      !!text && (!film[part] || wide(ORDINANCE_FONT, text) === film[part]),
      'the window has its ' + part + (film[part] ? ', ' + film[part] + ' wide' : ''),
      text && wide(ORDINANCE_FONT, text),
    );
  }
  const names = ADVISERS.map(([adviser]) => simWords(ADVISER_NAME[adviser]));
  check(
    names.every(Boolean) && wide(ORDINANCE_FONT, names[0]) === 94,
    'the seven advisers have their names, the first 94 wide as on film',
    names.join(' | '),
  );
  check(
    paint.line(ORDINANCE_FONT) === 14 && paint.line(NAME_FONT) === 14,
    'both fonts set their lines 14 apart',
  );
}

// 2. the measures, with the film's 1988 list: 4, 4, 4, 9, 11, 5 and 1 ordinances
{
  const counts = [4, 4, 4, 9, 11, 5, 1];
  const list = [];
  ADVISERS.forEach(([adviser], group) => {
    for (let i = 0; i < counts[group]; i++) {
      list.push({ key: 'k' + group + '-' + i, id: i, adviser, on: false, monthly: -1 });
    }
  });
  const rows = ordinanceRows(list, ADVISERS);
  const [, viewY, , viewH] = ORDINANCE_AT.view;
  const shown = (row) => viewY + row.top;
  check(
    rows.length === 45 && shown(rows[0]) === 63 && shown(rows[1]) + 2 === 91,
    'the first bar is at 63 and the first tick box at 91, as on film',
    [rows.length, shown(rows[0]), shown(rows[1]) + 2],
  );
  check(
    shown(rows[5]) === 161 && shown(rows[6]) + 2 === 189 && shown(rows[10]) === 259,
    'the second bar at 161, its first tick box at 189, the third bar at 259',
    [shown(rows[5]), shown(rows[6]) + 2, shown(rows[10])],
  );
  check(
    shown(rows[10]) + ORDINANCE_AT.adviser === viewY + viewH,
    'two groups of four and a bar fill what the list shows, as on film',
  );
  check(
    ordinanceHeight(rows) === 874 && ordinanceMost(rows) === 648,
    'the rows are 874 tall with their margins, and scroll 648 pixels',
    [ordinanceHeight(rows), ordinanceMost(rows)],
  );
  check(
    ordinanceThumb(0, 648) === 79 &&
      ordinanceThumb(182, 648) === 126 &&
      ordinanceThumb(280, 648) === 152 &&
      ordinanceThumb(648, 648) === 249,
    'the thumb is at 79, 126 and 152 at 0, 182 and 280 pixels down, as on film, and ends at 249',
    [0, 182, 280, 648].map((top) => ordinanceThumb(top, 648)),
  );
  // on film the row of Pro-Reading (the last under the second adviser) stands at 59 when the list
  // is 182 down, and the row of Crossing Guards (the last under the third) at 59 when 280 down
  check(
    shown(rows[9]) - 182 === 59 && shown(rows[14]) - 280 === 59,
    'scrolled 182 and 280 pixels down, the rows stand where the film has them',
    [shown(rows[9]) - 182, shown(rows[14]) - 280],
  );
  const [x, y] = ordinanceOpensAt(1920, 1080);
  check(x === 368 && y === 25, 'on a screen of 1920 x 1080 it opens where the film has it', [x, y]);
  const small = ordinanceOpensAt(640, 480);
  check(
    small[0] >= 0 && small[1] >= 0 && small[0] + ORDINANCE_AT.w <= 640,
    'at 640 x 480 it opens on the screen',
    small,
  );
}

// a city as the page has it
const cityFile = (name) => {
  const folder = path.join(GAME, 'Cities');
  const found = fs.readdirSync(folder).find((file) => file.startsWith(name));
  return path.join(folder, found);
};
const open = (name) => {
  const city = new City(new Uint8Array(fs.readFileSync(cityFile(name))));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { seed: 7 });
  return { city, editor, sim };
};

// 3. the order
{
  const { sim } = open('Berlin');
  const list = sim.ordinances();
  const rows = ordinanceRows(list, ADVISERS);
  // the film's window in 2059, top to bottom (Longplay #1 part 21, 2:18 to 2:32), by the short
  // names sim/city-hall/ordinances.js gives the ordinances, an adviser's bar by its place in
  // ADVISERS
  const film = [
    '#0',
    'saveWater',
    'savePower',
    'stairs',
    'meters',
    '#1',
    'cpr',
    'clinics',
    'sports',
    'nuclearFree',
    'reading',
    'smoking',
    '#2',
    'detectors',
    'watch',
    'curfew',
    'guards',
    '#3',
    'leaves',
    'gas',
    'compost',
    'paper',
    'presort',
    'lawns',
    'cleanAir',
    'wasteTax',
    'smog',
    'tires',
    '#4',
    'polluterFee',
    'electronics',
    'shelters',
    'aerospace',
    'tourists',
    'market',
    'corps',
    'jobFair',
    'quake',
    'cable',
    'cleanIndustry',
    'biotech',
    '#5',
    'parking',
    'carpool',
    'shuttle',
    'subsidy',
    'altDays',
    '#6',
    'gambling',
  ];
  const ours = rows.map((row) =>
    row.kind === 'adviser'
      ? '#' + ADVISERS.findIndex(([adviser]) => adviser === row.adviser)
      : row.law.key,
  );
  check(list.length === 42, 'Berlin has all 42 ordinances on offer', list.length);
  const differ = ours.findIndex((text, i) => text !== film[i]);
  check(
    ours.length === film.length && differ < 0,
    'the advisers and the ordinances under each are in the film’s order, row for row',
    differ < 0 ? ours.length : differ + ': ' + ours[differ] + ' / ' + film[differ],
  );
  check(
    rows.every((row) => row.kind !== 'law' || row.law.monthly === sim.lawMoney(row.law.key)),
    'every row has the simulation’s own monthly money for its ordinance',
  );
  // a city that offers few: only those, and no bar for an adviser with none
  const young = open('Farmsville').sim;
  const few = young.ordinances();
  const fewRows = ordinanceRows(few, ADVISERS);
  const bars = fewRows.filter((row) => row.kind === 'adviser');
  check(
    few.length < 42 &&
      fewRows.length - bars.length === few.length &&
      bars.every((bar, i) => {
        const next = fewRows[fewRows.indexOf(bar) + 1];
        return next && next.kind === 'law' && (i === 0 || bar.top > bars[i - 1].top);
      }),
    'a young city lists only what is on offer, and every bar has an ordinance under it',
    [few.length, bars.length],
  );
}

// 4. the figures
{
  check(
    ordinanceMoney(-2156) === '-$2,156' &&
      ordinanceMoney(0) === '$0' &&
      ordinanceMoney(18) === '$18' &&
      ordinanceMoney(-459) === '-$459',
    'money as the film writes it: -§2,156, §0, §18, -§459 (MAIN9 draws "$" as the simoleon)',
  );
  const glyph = art.font('main9').glyphs[0x24];
  check(
    glyph.right - glyph.left === 6 && glyph.advance === 9,
    'MAIN9 has the simoleon where "$" is, 6 wide and 9 on',
  );
  check(
    wide(ORDINANCE_FONT, ordinanceMoney(-53)) === 27 &&
      wide(ORDINANCE_FONT, ordinanceMoney(-14)) === 25 &&
      wide(ORDINANCE_FONT, ordinanceMoney(-459)) === 34,
    'the film’s -§53, -§14 and -§459 are 27, 25 and 34 wide',
  );
  check(
    costColour(false, -53) === COST_COLOUR.off &&
      costColour(false, 10) === COST_COLOUR.off &&
      costColour(true, -14) === COST_COLOUR.cost &&
      costColour(true, 0) === COST_COLOUR.paid &&
      costColour(true, 18) === COST_COLOUR.paid &&
      totalColour(-459) === COST_COLOUR.cost &&
      totalColour(0) === COST_COLOUR.paid,
    'grey when not in force; in force red for a cost and black for nothing or an income; the total red when it costs',
  );
}

// 5. what a point of the list is
{
  const adviser = ADVISERS[0][0];
  const list = [
    { key: 'a', id: 2, adviser, on: false, monthly: -5, text: 0 },
    { key: 'b', id: 1, adviser, on: true, monthly: -7, text: 0 },
  ];
  const rows = ordinanceRows(list, ADVISERS);
  const nameW = () => 60;
  const at = (x, y, top = 0) => {
    const hit = ordinanceHit(rows, top, x, y, nameW);
    return hit ? (hit.row.kind === 'law' ? hit.row.law.key : 'bar') + ':' + hit.part : 'none';
  };
  check(
    at(12, 70) === 'bar:' &&
      at(330, 75) === 'bar:bubble' &&
      at(10, 95) === 'b:tick' &&
      at(60, 95) === 'b:tick' &&
      at(90, 95) === 'b:' &&
      at(340, 95) === 'b:' &&
      at(10, 113) === 'a:tick' &&
      at(10, 140) === 'none' &&
      at(10, 30) === 'none',
    'the bar, its button, a tick box and its name, the rest of a row, below the rows, above the list',
    [at(12, 70), at(330, 75), at(10, 95), at(60, 95), at(90, 95), at(10, 113), at(10, 140)],
  );
  check(at(10, 77, 18) === 'b:tick', 'scrolled 18 down, the first ordinance is 18 higher');
}

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
