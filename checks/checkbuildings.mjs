// Checks the game page's building windows without a browser (game/buildings/building-lists.js and
// game/buildings/building-layout.js; docs/ui/BUILDING-WINDOWS-NOTES.md).
//  1. The texts: the five titles, the five lines for an empty list and the windows' own labels
//     are in the game's tables, and the titles and the label are as wide as on film.
//  2. The measures: the list's rows and widths, the scroll bar's thumb, where a picture goes, where
//     the window opens at the film's screen size, and how a long name is cut.
//  3. Power, water and waste: the adviser's order, only what the year has brought (Farmsville in
//     1904), everything with `invented`, the nuclear plant gone under the Nuclear Free Zone; each
//     row's price and figure as the film shows them.
//  4. Rewards: unlocked and not standing, by the kind's number, which is the order of every list on
//     film; a free reward has no price line; a reward that stands is not listed.
//  5. Landmarks: every one, by its building's number, the first eleven as on film; one that stands
//     is marked, says so and shows its city.
//  6. Every row of every window in a few cities: a name, a pointer of the game's, a picture that
//     fits the box, words that fit above the window's bottom.
// The game's words are named by table and number, never quoted.
// usage: node checks/checkbuildings.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import {
  BUILDING_AT,
  BUILDING_FACE,
  BUILDING_FONT,
  buildingFits,
  buildingList,
  buildingOpensAt,
  buildingThumb,
  buildingZoom,
  cutName,
  picturePlace,
} from '../src/game/buildings/building-layout.js';
import {
  BUILDING_TEXT,
  BUILDING_WINDOWS,
  buildingFacts,
  buildingPointer,
  buildingRows,
  buildingWords,
  costWords,
  rowOpenedOn,
} from '../src/game/buildings/building-lists.js';
import { queryPictures } from '../src/game/frame/query-layout.js';
import { UiArt } from '../src/gameui/art.js';
import { Paint } from '../src/gameui/paint.js';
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
const measure = (text) => paint.width(BUILDING_FONT, text);
const words = (number) => buildingWords(art, number);
const pointers = new Set(
  fs
    .readdirSync(path.join(GAME, 'Apps/Res/UI/Shared/Cursors'))
    .map((name) => name.toLowerCase().replace(/\.[^.]+$/, '')),
);

const files = [];
const walk = (folder) => {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (/\.(sc3|st3)$/i.test(full)) {
      files.push(full);
    }
  }
};
walk(path.join(GAME, 'Cities'));
files.sort();
const open = (word, opts = {}) => {
  const file = files.find((one) => path.basename(one).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(file)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  editor.free = true;
  const sim = new Sim(city, editor, { seed: 7, ...opts });
  return { city, editor, sim };
};
const kinds = (rows) => rows.map((row) => row.item.fam).join(' ');
const facts = (kind, row, sim) => buildingFacts(kind, row, art, assets, sim);
const filled = (number, value) => words(number).replace('%s', value);

// 1. the texts
{
  // the titles' widths in the title's font and the label's in the windows', as on film
  const wide = { power: 162, water: 185, waste: 288, landmarks: 205, rewards: 195 };
  for (const spec of BUILDING_WINDOWS) {
    const title = words(spec.title);
    check(
      !!title && !!words(spec.none) && paint.width('title12', title) === wide[spec.kind],
      'the ' + spec.kind + ' window has its title, ' + wide[spec.kind] + ' wide, and its line',
      paint.width('title12', title),
    );
  }
  check(measure(words(BUILDING_TEXT.available)) === 113, 'the label over the list is 113 wide');
  check(
    [BUILDING_TEXT.power, BUILDING_TEXT.water, BUILDING_TEXT.tons].every((number) =>
      words(number).includes('%s'),
    ) && !!costWords(art),
    'the three figures have a place for their number, and the price has its label',
  );
  check(measure(words(BUILDING_TEXT.placed)) === 89, 'the words for a placed landmark are 89 wide');
  check(measure(costWords(art) + '$8,500') === 75, 'a price of 8,500 with its label is 75 wide');
  check(paint.line(BUILDING_FONT) === BUILDING_AT.line, 'the font sets its lines 14 apart');
}

// 2. the measures
{
  check(buildingFits() === 11, 'eleven rows show');
  const plain = buildingList(7);
  const long = buildingList(12);
  check(!plain.scrolls && plain.w === 166 && plain.room === 162, 'seven rows: 166 wide, no bar');
  check(long.scrolls && long.w === 170 && long.room === 166, 'twelve rows: 170 wide and a bar');
  check(
    buildingThumb(0, 100) === 72 && buildingThumb(100, 100) === 188 && buildingThumb(0, 0) === 72,
    'the thumb runs from 72 to 188',
  );
  check(
    Math.abs(buildingThumb(4, 145) - 75) <= 1 && Math.abs(buildingThumb(118, 145) - 166) <= 1,
    'and stands where the film has it part of the way down',
    buildingThumb(4, 145) + ' ' + buildingThumb(118, 145),
  );
  // the film's oil plant (128 x 167) at (30, 45); a small picture in the middle
  check(picturePlace(128, 167).join() === '30,45', 'a picture of 128 x 167 goes to (30, 45)');
  check(picturePlace(80, 49).join() === '54,104', 'one of 80 x 49 to (54, 104)');
  check(
    buildingZoom([[32, 40], [64, 80], [128, 160], [256, 320], null]) === 2 &&
      buildingZoom([null, null, [64, 106], [128, 212], null]) === 2 &&
      buildingZoom([null, null, [300, 300], null, null]) === 2 &&
      buildingZoom([null, null, null, null, null]) === -1,
    'the largest picture that fits the box is shown',
  );
  check(BUILDING_FACE.join() === '136,181', 'the box has room for 136 x 181');
  check(buildingOpensAt(1920, 1080).join() === '641,201', 'on the film it opens at (641, 201)');
  const small = buildingOpensAt(640, 480);
  check(
    small[0] >= 0 && small[1] >= 0 && small[0] + BUILDING_AT.w <= 640 && small[1] + 412 <= 480,
    'and at 640 x 480 it is on the screen',
    small.join(),
  );
  // a name that fits is whole; a longer one is cut so that it and three full stops fit, and no
  // letter more would
  const name = 'W'.repeat(40);
  const cut = cutName(measure, name, 162);
  check(cutName(measure, 'WWW', 162) === 'WWW', 'a short name is whole');
  check(
    cut.endsWith('...') &&
      measure(cut) <= 162 &&
      measure(cut.slice(0, -3) + 'W...') > 162 &&
      name.startsWith(cut.slice(0, -3)),
    'a long one is cut to fit with its three full stops',
    cut,
  );
}
// the row a window opens on: the one it was left on, the last if the list is shorter now, the
// first if it was never opened, none with nothing to list
const opensOn = [
  rowOpenedOn(undefined, 4),
  rowOpenedOn(0, 4),
  rowOpenedOn(2, 4),
  rowOpenedOn(5, 3),
  rowOpenedOn(1, 1),
  rowOpenedOn(0, 0),
  rowOpenedOn(3, 0),
];
check(
  opensOn.join() === '0,0,2,2,0,-1,-1',
  'a window opens on the row it was left on, on the last where the list is shorter, on the first at first',
  opensOn,
);

// 3. power, water and waste
{
  const farm = open('Farmsville');
  check(kinds(buildingRows('power', farm.editor, farm.sim)) === '12111 12112', '1904: coal, oil');
  check(kinds(buildingRows('water', farm.editor, farm.sim)) === '12810 12840', '1904: pump, tower');
  check(buildingRows('waste', farm.editor, farm.sim).length === 0, '1904: nothing for waste');
  const all = open('Farmsville', { invented: true });
  const power = buildingRows('power', all.editor, all.sim);
  check(
    kinds(power) === '12111 12112 12113 12115 12118 12117 12114 12116',
    'everything invented: coal, oil, gas, nuclear, wind, solar, microwave, fusion, as on film',
    kinds(power),
  );
  const water = buildingRows('water', all.editor, all.sim);
  check(kinds(water) === '12810 12840 12820 12830', 'pump, tower, treatment, desalinization');
  const waste = buildingRows('waste', all.editor, all.sim);
  check(kinds(waste) === '12851 12852 12853', 'recycling, incinerator, Waste to Energy');
  all.sim.laws.get('nuclearFree').offered = true;
  all.sim.setOrdinance('nuclearFree', true);
  check(
    !buildingRows('power', all.editor, all.sim).some((row) => row.item.fam === 12115),
    'the Nuclear Free Zone takes the nuclear plant off the list',
  );
  all.sim.setOrdinance('nuclearFree', false);
  // the lines as the film shows them: the price with a comma, the figure without
  const line = (rows, fam, kind) =>
    facts(
      kind,
      rows.find((row) => row.item.fam === fam),
      all.sim,
    );
  const expect = (kind, rows, fam, cost, figureText, figure, what) => {
    const got = line(rows, fam, kind);
    check(
      got.second === costWords(art) + cost &&
        got.figure === (figureText ? filled(figureText, figure) : '') &&
        !!got.words &&
        !got.placed,
      what + ': ' + cost + (figure ? ', ' + figure : ', no figure'),
      JSON.stringify([got.second, got.figure]),
    );
  };
  expect('power', power, 12112, '$8,500', BUILDING_TEXT.power, '7000', 'the oil plant');
  expect('power', power, 12114, '$30,000', BUILDING_TEXT.power, '14000', 'the microwave plant');
  expect('power', power, 12116, '$50,000', BUILDING_TEXT.power, '50000', 'the fusion plant');
  expect('water', water, 12810, '$300', BUILDING_TEXT.water, '1500', 'the pumping station');
  expect('water', water, 12820, '$15,000', 0, '', 'the treatment plant');
  expect('waste', waste, 12851, '$5,000', 0, '', 'the recycling center');
  expect('waste', waste, 12852, '$7,500', BUILDING_TEXT.tons, '4500', 'the incinerator');
  expect('waste', waste, 12853, '$25,000', BUILDING_TEXT.tons, '5250', 'Waste to Energy');
  // the oil plant's words in three lines of the film's widths
  const lines = paint.wrap(BUILDING_FONT, line(power, 12112, 'power').words, BUILDING_AT.wrap);
  check(
    lines.map(measure).join() === '250,227,243',
    "the oil plant's words wrap as on film: lines of 250, 227 and 243",
    lines.map(measure).join(),
  );
  // the last row's name is cut as on film: 23 letters and the full stops
  const names = waste.map((row) => cutName(measure, row.item.name, buildingList(3).room));
  check(
    names[2].length === 26 && names[2].endsWith('...') && names[0] === waste[0].item.name,
    "the longest waste building's name is cut after 23 letters",
    names[2],
  );
}

// 4. rewards
{
  const { editor, sim, city } = open('Farmsville');
  check(
    buildingRows('rewards', editor, sim).length === 0,
    'Farmsville: every reward it has stands',
  );
  // every reward and deal unlocked, with none standing: the list is in the order of the kinds
  for (const reward of sim.rewards.values()) {
    reward.unlocked = true;
  }
  city.buildings = city.buildings.filter((building) => !sim.rewards.has(building.fam));
  sim.rewardStamp = -1;
  const rows = buildingRows('rewards', editor, sim);
  const order = rows.map((row) => row.item.fam);
  check(
    rows.length === sim.rewards.size && order.every((fam, i) => !i || order[i - 1] < fam),
    'all ' + rows.length + ' unlocked: listed by the number of their kind',
  );
  // the order every list on film has: Stock Exchange, Mayor's House, Defense Contractor, Medical
  // Research Center, Science Center, Geyser Park, Performing Arts Center, Country Club, Stadium
  const film = [1002, 10110, 11001, 13872, 13874, 14003, 14170, 14370, 14600];
  check(
    order.filter((fam) => film.includes(fam)).join() === film.join(),
    'which is the order of the rewards on film',
  );
  // on film these show a price and these none
  const priced = [14003, 14370, 14600, 13872, 12350, 14325, 20002, 14550, 11001, 13874];
  const free = [13871, 14170, 1002, 10110, 13005, 10120, 14150, 19004];
  const second = (fam) => {
    const row = rows.find((one) => one.item.fam === fam);
    return row ? facts('rewards', row, sim).second : null;
  };
  check(
    priced.every((fam) => (second(fam) || '').startsWith(costWords(art) + '$')),
    'the ten rewards with a price on film have one',
    priced.filter((fam) => !second(fam)).join(),
  );
  check(
    free.every((fam) => second(fam) === ''),
    'the eight without have none, the prison among them',
    free.filter((fam) => second(fam) !== '').join(),
  );
  check(
    second(14550) === costWords(art) + '$5,000' &&
      second(11001) === costWords(art) + '$25,000' &&
      second(13874) === costWords(art) + '$75,000',
    'the Lighthouse 5,000, the Defense Contractor 25,000, the Science Center 75,000',
  );
  check(
    rows.every((row) => !!facts('rewards', row, sim).words && !facts('rewards', row, sim).figure),
    'every reward has its words and none a figure',
  );
  // one that stands is not listed; a deal locks again once it is built
  const saved = open('Seoul');
  const offered = buildingRows('rewards', saved.editor, saved.sim).map((row) => row.item.fam);
  check(
    offered.join() === '10110,10120,13005,20001,20002',
    'Seoul, Korea: the five the city may build and has not',
    offered.join(),
  );
}

// 5. landmarks
{
  const { editor, sim, city } = open('Seoul');
  const rows = buildingRows('landmarks', editor, sim);
  const ids = rows.map((row) => row.item.id);
  check(
    rows.length > 90 && ids.every((id, i) => !i || ids[i - 1] < id),
    rows.length + ' landmarks, by the number of the building',
  );
  // the film's first eleven rows: San Francisco City Hall down to the first World Trade Center
  const film = [
    0x251c, 0x251d, 0x251e, 0x2523, 0x2524, 0x2526, 0x2527, 0x252a, 0x252c, 0x252e, 0x252f,
  ];
  check(ids.slice(0, 11).join() === film.join(), 'the first eleven are the film’s');
  const shape = buildingList(rows.length);
  const seventh = cutName(measure, rows[6].item.name, shape.room);
  check(
    shape.scrolls && seventh.length === 25 && seventh.endsWith('...'),
    'the seventh name is cut after 22 letters in the list with a scroll bar',
    seventh,
  );
  const standing = new Set(
    city.buildings.filter((b) => b.fam >= 18000 && b.fam < 19000).map((b) => b.id),
  );
  check(
    standing.size > 0 && rows.every((row) => row.placed === standing.has(row.item.id)),
    standing.size + ' of them stand in Seoul and are marked',
  );
  const placed = facts(
    'landmarks',
    rows.find((row) => row.placed),
    sim,
  );
  const free = facts(
    'landmarks',
    rows.find((row) => !row.placed),
    sim,
  );
  check(
    placed.placed && placed.words === words(BUILDING_TEXT.placed) && !!placed.second,
    'a landmark that stands says so under its city',
  );
  check(
    !free.placed && free.words === '' && !!free.second && !free.figure,
    'one that does not shows its city and nothing more',
  );
  check(
    rows.every((row) => !!facts('landmarks', row, sim).second),
    'every landmark has a city',
    rows
      .filter((row) => !facts('landmarks', row, sim).second)
      .map((row) => row.item.id.toString(16))
      .join(),
  );
}

// 6. every row of every window in a few cities
for (const word of ['Farmsville', 'Seoul', 'Berlin', 'Madison']) {
  const { editor, sim } = open(word, { invented: true });
  for (const reward of sim.rewards.values()) {
    reward.unlocked = true;
  }
  const bad = [];
  let count = 0;
  for (const spec of BUILDING_WINDOWS) {
    for (const row of buildingRows(spec.kind, editor, sim)) {
      count++;
      const say = facts(spec.kind, row, sim);
      const pictures = queryPictures(assets, { id: row.item.id, typ: row.item.typ });
      const sizes = pictures.map((picture) => {
        const sprite = picture ? assets.sprite(picture.name) : null;
        return sprite ? [sprite.w * picture.scale, sprite.h * picture.scale] : null;
      });
      const zoom = buildingZoom(sizes);
      const lines = paint.wrap(BUILDING_FONT, say.words, BUILDING_AT.wrap);
      const why = !say.name
        ? 'no name'
        : !pointers.has(buildingPointer(spec.kind, row.item.fam))
          ? 'no pointer'
          : zoom < 0
            ? 'no picture'
            : sizes[zoom][0] > BUILDING_FACE[0] || sizes[zoom][1] > BUILDING_FACE[1]
              ? 'a picture too large'
              : BUILDING_AT.words[1] + lines.length * BUILDING_AT.line > BUILDING_AT.stripBottom
                ? 'too many lines'
                : measure(say.second) > BUILDING_AT.figure[0] - BUILDING_AT.second[0] && say.figure
                  ? 'a price that runs into the figure'
                  : '';
      if (why) {
        bad.push(row.item.name + ': ' + why);
      }
    }
  }
  check(
    !bad.length,
    word + ': ' + count + ' rows, each with a name, a pointer, a picture that fits and its words',
    bad.slice(0, 6).join('; '),
  );
}

console.log(failed ? failed + ' FAILED' : 'all passed');
process.exit(failed ? 1 : 0);
