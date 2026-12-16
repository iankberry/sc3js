// The ticker's triggered headlines on the game page: which the game sends, and when
// (docs/ui/HEADLINES-NOTES.md).
//  1. Every headline the game sends has words (the Holidays' in their own file) and a ticker line
//     in table 0x42c1ed2d; the landmarks' twelve name the landmark, the birthdays none.
//  2. Every kind of building with a headline is in the catalogue but the arcology, which the game
//     names and never ships; the rule for each: always, only
//     the first of its kind, the bus stop's first and tenth, the Holidays' one of three, a
//     landmark's one of twelve with its name; nothing for anything else.
//  3. Birthdays by the years since the city was founded; the year the game's cities were founded
//     in, read from their simulator's record.
//  4. What a city sends as it opens: a new city's welcome kept, a saved city's waking up once and
//     "Simulation Paused" kept, a starter town "Simulation Paused" only.
// The flow on the ticker as the clock stops and runs is tests/game-headlines.mjs; a building's and a
// landmark's put down by hand, tests/game-buildings.mjs.
// The game's words are read by table and number, never quoted.
// usage: node checks/checkheadlines.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { FILE_KIND_ENTRY } from '../src/formats/city-preview.js';
import {
  BIRTHDAY_HEADLINE,
  BUS_STOP,
  BUS_STOP_HEADLINE,
  FOUNDED_UNREAD,
  HOLIDAY_HEADLINES,
  LANDMARK_COUNT,
  LANDMARK_FIRST,
  OPENED,
  PAUSED_LINE,
  PLACED_HEADLINE,
  TRIGGERED,
  WAKING,
  WELCOME_FIRST,
  WELCOME_LAST,
  birthdayHeadline,
  isLandmarkKind,
  openingHeadlines,
  placedHeadline,
} from '../src/game/news/headlines.js';
import { TICKER_DATA, newsKey, readTickerData } from '../src/game/news/newscast.js';
import { UiArt } from '../src/gameui/art.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let failed = 0;
const check = checker('json', () => failed++);
const hex = (n) => '0x' + n.toString(16);

const assets = loadAssets(GAME);
const art = new UiArt();
const TEXT = 'Apps/Res/Text/ENGLISH';
for (const name of fs.readdirSync(path.join(GAME, TEXT))) {
  const file = 'game/' + TEXT + '/' + name;
  if (UiArt.wants(file)) {
    art.addFile(file, new Uint8Array(fs.readFileSync(path.join(GAME, TEXT, name))));
  }
}
const data = readTickerData(TICKER_DATA.map((name) => assets.ini.get(name) || []));
const words = (n) =>
  art.text('sc3stringsnewstickertriggered', n) ||
  art.text('sc3holidaysstringsnewstickertriggered', n);

// 1. words and ticker lines
const sent = new Set([
  ...Object.values(PLACED_HEADLINE).map((one) => one.number),
  ...Object.values(BUS_STOP_HEADLINE),
  ...Object.values(HOLIDAY_HEADLINES).flat(),
  ...Array.from({ length: LANDMARK_COUNT }, (_, i) => LANDMARK_FIRST + i),
  ...Object.values(BIRTHDAY_HEADLINE),
  ...Array.from({ length: WELCOME_LAST - WELCOME_FIRST + 1 }, (_, i) => WELCOME_FIRST + i),
  ...WAKING,
  PAUSED_LINE,
]);
const wordless = [...sent].filter((n) => !words(n)).map(hex);
check(!wordless.length, sent.size + ' headlines the game sends all have words', wordless);
const lineless = [...sent].filter((n) => !data.get(newsKey(TRIGGERED, n))).map(hex);
check(!lineless.length, 'and all have a ticker line in table 0x42c1ed2d', lineless);
const landmarks = Array.from({ length: LANDMARK_COUNT }, (_, i) => LANDMARK_FIRST + i);
check(
  landmarks.every((n) => /%LANDMARK%/.test(words(n))),
  'the landmarks’ twelve all name the landmark',
  landmarks.filter((n) => !/%LANDMARK%/.test(words(n))).map(hex),
);
check(
  Object.values(HOLIDAY_HEADLINES)
    .flat()
    .every((n) => !art.text('sc3stringsnewstickertriggered', n) && n >= 1000),
  'the Holidays’ six are numbered from 1000, in their own file',
);
const paused = data.get(newsKey(TRIGGERED, PAUSED_LINE));
check(
  paused && paused.priority === 1 && paused.repeats === 0,
  '“Simulation Paused” goes in the first queue and stays until taken off',
  paused,
);

// 2. buildings
const city = new City(new Uint8Array(fs.readFileSync(path.join(GAME, 'Cities', 'Farmsville.sc3'))));
const catalogue = new Editor(city, assets).catalogue();
const kinds = [...Object.keys(PLACED_HEADLINE).map(Number), BUS_STOP];
const missing = kinds.filter((fam) => !catalogue.some((item) => item.fam === fam));
// the arcology's kind (1001) is named in the game's code and CitySim.ini, but no building of it
// comes with the game
check(
  missing.join() === '1001',
  kinds.length - 1 + ' kinds of building with a headline are in the catalogue (not the arcology)',
  missing,
);
const fixed = () => 0;
const always = Object.entries(PLACED_HEADLINE).filter(([, one]) => !one.first);
check(
  always.every(
    ([fam, one]) =>
      placedHeadline(+fam, 1, fixed).number === one.number &&
      placedHeadline(+fam, 7, fixed).number === one.number,
  ),
  always.length + ' kinds send theirs whenever one is put down',
);
const firsts = Object.entries(PLACED_HEADLINE).filter(([, one]) => one.first);
check(
  firsts.length === 8 &&
    firsts.every(
      ([fam, one]) =>
        placedHeadline(+fam, 1, fixed).number === one.number && !placedHeadline(+fam, 2, fixed),
    ),
  '8 kinds (pump, recycling, incinerator, fire, school, police, hospital, college) only the first',
  firsts.length,
);
check(
  placedHeadline(BUS_STOP, 1, fixed).number === 0x20a &&
    placedHeadline(BUS_STOP, 10, fixed).number === 0x20b &&
    [2, 9, 11, 20].every((n) => !placedHeadline(BUS_STOP, n, fixed)),
  'the bus stop: the first and the tenth only',
);
check(
  [0, 1, 2].map((r) => placedHeadline(20001, 1, () => r).number).join() === '1000,1003,1004' &&
    [0, 1, 2].map((r) => placedHeadline(20002, 5, () => r).number).join() === '1006,1007,1008',
  'the Holidays’ two buildings: one of three at random, every time',
);
const landmarkItem = catalogue.find((item) => isLandmarkKind(item.fam));
check(
  !!landmarkItem &&
    placedHeadline(landmarkItem.fam, 1, () => 11).number === LANDMARK_FIRST + 11 &&
    placedHeadline(landmarkItem.fam, 3, () => 0).landmark === true,
  'a landmark: one of twelve at random, with its name, every time',
  landmarkItem && landmarkItem.fam,
);
const quiet = catalogue.filter(
  (item) =>
    !PLACED_HEADLINE[item.fam] &&
    item.fam !== BUS_STOP &&
    !HOLIDAY_HEADLINES[item.fam] &&
    !isLandmarkKind(item.fam),
);
check(
  quiet.length > 50 && quiet.every((item) => !placedHeadline(item.fam, 1, fixed)),
  quiet.length + ' other kinds in the catalogue send nothing',
);

// 3. birthdays and the year founded
check(
  birthdayHeadline(1910, 1900) === 0x1f4 &&
    birthdayHeadline(2000, 1900) === 0x1f7 &&
    birthdayHeadline(3900, 1900) === 0x1fb &&
    birthdayHeadline(1911, 1900) === 0 &&
    birthdayHeadline(1900, 1900) === 0,
  'birthdays at 10, 100 and 2000 years; none at 11 or 0',
);
const founded = {};
const kinds2 = {};
for (const file of fs.readdirSync(path.join(GAME, 'Cities')).filter((f) => /\.sc3$/i.test(f))) {
  const one = new City(new Uint8Array(fs.readFileSync(path.join(GAME, 'Cities', file))));
  founded[file] = one.founded;
  const entry = one.ixf.entries.find((e) => e.type === FILE_KIND_ENTRY);
  kinds2[file] = entry && entry.length ? one.ixf.get(entry)[0] : 0;
}
console.log('     founded: ' + JSON.stringify(founded));
console.log('     file kind: ' + JSON.stringify(kinds2));
check(
  Object.values(founded).every((y) => Number.isInteger(y) && y >= 1800 && y <= 2100),
  'every city of the game says a year it was founded in',
  founded,
);
check(
  founded['Berlin, Germany.sc3'] === 1900 &&
    founded['Europolis.sc3'] === 2000 &&
    founded['Seoul, Korea.sc3'] === 1950,
  'Berlin founded in 1900, Europolis in 2000, Seoul in 1950',
);
const towns = path.join(GAME, 'Cities', 'StarterTowns');
const townKinds = fs
  .readdirSync(towns)
  .filter((f) => /\.st3$/i.test(f))
  .map((f) => {
    const one = new City(new Uint8Array(fs.readFileSync(path.join(towns, f))));
    const entry = one.ixf.entries.find((e) => e.type === FILE_KIND_ENTRY);
    return entry && entry.length ? one.ixf.get(entry)[0] : 0;
  });
check(
  Object.values(kinds2).every((k) => k === OPENED.saved) &&
    townKinds.length >= 10 &&
    townKinds.every((k) => k === 5),
  'the game’s cities say they are saved cities (3), its starter towns 5',
  [kinds2, townKinds],
);
check(FOUNDED_UNREAD === 1900, 'a city whose record says none is founded in 1900');

// 4. opening
const made = openingHeadlines(OPENED.made, fixed);
check(
  made.kept.length === 15 && made.kept[0] === 0x64 && !made.once.length,
  'a new city: its 15 welcome lines, all kept, no “Simulation Paused”',
  made,
);
const saved = openingHeadlines(OPENED.saved, () => 5);
check(
  saved.once.join() === String(0x2f2) && saved.kept.join() === String(PAUSED_LINE),
  'a saved city: one waking line at random, then “Simulation Paused” kept',
  saved,
);
const other = openingHeadlines(0, fixed);
check(
  !other.once.length && other.kept.join() === String(PAUSED_LINE),
  'anything else: “Simulation Paused” only',
  other,
);

console.log(failed ? failed + ' FAILED' : 'all passed');
process.exit(failed ? 1 : 0);
