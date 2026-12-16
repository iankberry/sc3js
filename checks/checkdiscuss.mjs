// Checks the advisers' Discuss window and its pages of help without a browser
// (game/advisers/discuss-layout.js, sim/city-hall/ordinances.js; docs/ui/ADVISER-DISCUSS-NOTES.md).
//  1. The texts: the window's words ("Discuss:", the three rows of its drop-down, Review
//     Ordinances), the seven advisers' long names and the titles of their pages of briefings and
//     of ordinances are in the game's tables.
//  2. Every briefing in the lists, every ordinance's briefing and every starter town's page has a
//     title and words in the advisers' help tables, and the help tables have no page the lists
//     leave out.
//  3. Every ordinance has a briefing, and each files under the adviser Ordinances.ini gives it.
//  4. The starter towns: each of the ten files names its town by the number the City Planner's
//     page is chosen by, and the page is that town's; a city or a terrain is no starter town.
//  5. The ordinance briefings of a city: those on offer as it starts, under each adviser in the
//     order of the ordinances' numbers; one that comes on offer later is added at the end, once.
//  6. The page's lines: every line of the longest page, and how far it scrolls; a short page does
//     not scroll.
// The game's words are named by table and number, never quoted.
// usage: node checks/checkdiscuss.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADVISER_CLASS } from '../src/city/adviser-lists.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { FILE_KIND_ENTRY } from '../src/formats/city-preview.js';
import { IXF } from '../src/formats/ixf.js';
import { ADVISER_AT } from '../src/game/advisers/adviser-layout.js';
import {
  BRIEFINGS,
  DISCUSS_LABEL,
  DISCUSS_MODES,
  DISCUSS_TITLE,
  HELP_TABLE,
  PAGE_AT,
  PAGE_TITLE,
  STARTER_BRIEFING,
  briefingsFor,
  discussMood,
  pageLines,
  pageMost,
  starterTown,
} from '../src/game/advisers/discuss-layout.js';
import { UiArt } from '../src/gameui/art.js';
import { Paint } from '../src/gameui/paint.js';
import { ORDINANCE_BRIEFING, readOrdinances } from '../src/sim/city-hall/ordinances.js';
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
const title = (number) => art.text(HELP_TABLE.title, number);
const text = (number) => art.text(HELP_TABLE.text, number);
const advisers = Object.keys(ADVISER_CLASS);

// 1. the texts
{
  const own = [DISCUSS_LABEL, PAGE_AT.review, ...DISCUSS_MODES.map((mode) => mode.words)];
  check(
    own.every((number) => !!words(number)),
    'the window’s words, its drop-down’s three rows and Review Ordinances are in the window’s table',
    own.filter((number) => !words(number)).map((n) => n.toString(16)),
  );
  check(
    advisers.every((who) => simWords(DISCUSS_TITLE[who])),
    'every adviser’s long name, the Discuss window’s title, is in the simulation’s texts',
  );
  check(
    advisers.every((who) => words(PAGE_TITLE[who].briefings) && words(PAGE_TITLE[who].ordinances)),
    'every adviser’s titles over a page of briefings and over a page of ordinances are in the window’s table',
  );
  check(
    simWords(DISCUSS_TITLE.health) !== words(0x73),
    'the HEA adviser’s Discuss window has the long name, not the topic window’s short title',
  );
}

// 2. the pages
const ordinancePages = Object.values(ORDINANCE_BRIEFING);
const listed = new Set([
  ...Object.values(BRIEFINGS).flat(),
  ...ordinancePages,
  ...STARTER_BRIEFING.filter(Boolean),
]);
{
  const missing = [...listed].filter((number) => !title(number) || !text(number));
  check(
    missing.length === 0,
    'every page the lists hold (' + listed.size + ') has a title and words in the help tables',
    missing.map((n) => n.toString(16)),
  );
  const helpFile = fs
    .readdirSync(textFolder)
    .find((name) => name.toLowerCase() === 'sc3stringsadvisorhelp.ixf');
  const ixf = new IXF(new Uint8Array(fs.readFileSync(path.join(textFolder, helpFile))));
  const inFile = new Set(ixf.entries.map((entry) => entry.group));
  const unlisted = [...inFile].filter((number) => !listed.has(number));
  check(
    unlisted.length === 0 && inFile.size === listed.size,
    'the help table has no page the lists leave out',
    unlisted.map((n) => n.toString(16)),
  );
}

// 3. every ordinance has a briefing, under its own adviser
const settings = readOrdinances(assets);
{
  const without = settings.list.filter((law) => !ORDINANCE_BRIEFING[law.key]);
  check(
    settings.list.length === 42 && without.length === 0,
    'every one of the 42 ordinances has a briefing',
    without.map((law) => law.key),
  );
  check(
    new Set(ordinancePages).size === ordinancePages.length,
    'no two ordinances share a briefing',
  );
  // the pages each adviser's handler of the offer's message files, as read from SIMADV.DLL
  // (docs/ui/ADVISER-DISCUSS-NOTES.md)
  const span = (first, last) => Array.from({ length: last - first + 1 }, (_, k) => first + k);
  const filed = {
    finance: [0x1f],
    planner: [...span(1, 10), 29, 32],
    health: span(40, 45),
    environment: [11, ...span(20, 28)],
    safety: span(50, 53),
    transportation: span(60, 64),
    utilities: span(70, 73),
  };
  const handler = (page) => Object.keys(filed).find((who) => filed[who].includes(page));
  const wrong = settings.list.filter(
    (law) => ADVISER_CLASS[handler(ORDINANCE_BRIEFING[law.key])] !== law.adviser,
  );
  check(
    wrong.length === 0,
    'each briefing is filed by the adviser Ordinances.ini puts its ordinance under',
    wrong.map((law) => law.key),
  );
}

// 4. the starter towns
{
  const folder = path.join(GAME, 'Cities/StarterTowns');
  const towns = fs.readdirSync(folder).filter((name) => /\.st3$/i.test(name));
  const wrong = towns.filter((name) => {
    const ixf = new IXF(new Uint8Array(fs.readFileSync(path.join(folder, name))));
    const town = starterTown(ixf, FILE_KIND_ENTRY);
    const page = STARTER_BRIEFING[town];
    const planner = briefingsFor('planner', town);
    return (
      !page ||
      !(title(page) || '').includes(name.replace(/\.st3$/i, '')) ||
      planner[planner.length - 1] !== page ||
      planner.length !== BRIEFINGS.planner.length + 1
    );
  });
  check(
    towns.length === 10 && wrong.length === 0,
    'each of the ten starter towns gives the City Planner the page on that town, after their own five',
    wrong.join(', '),
  );
  const others = [
    path.join(GAME, 'Cities/Berlin, Germany.sc3'),
    path.join(GAME, 'Cities/Terrains/Berlin, Germany.sct'),
  ];
  check(
    others.every(
      (file) => starterTown(new IXF(new Uint8Array(fs.readFileSync(file))), FILE_KIND_ENTRY) === 0,
    ) && briefingsFor('planner', 0).length === BRIEFINGS.planner.length,
    'a city and a terrain are no starter town, and the planner has only their own five there',
  );
  check(
    briefingsFor('finance', 2).length === BRIEFINGS.finance.length,
    'no other adviser has a page on the starter town',
  );
}

// 5. a city's ordinance briefings
{
  const open = (file) => {
    const city = new City(new Uint8Array(fs.readFileSync(path.join(GAME, 'Cities', file))));
    return new Sim(city, new Editor(city, assets), { seed: 7 });
  };
  const sim = open('Berlin, Germany.sc3');
  const laws = [...sim.laws.values()];
  const bad = advisers.filter((who) => {
    const id = ADVISER_CLASS[who];
    const want = laws
      .filter((law) => law.offered && law.adviser === id)
      .sort((a, b) => (a.id >>> 0) - (b.id >>> 0))
      .map((law) => ORDINANCE_BRIEFING[law.key]);
    return JSON.stringify(sim.ordinanceBriefings(id)) !== JSON.stringify(want);
  });
  check(
    laws.every((law) => law.offered) && bad.length === 0,
    'Berlin (all 42 on offer): every adviser’s ordinance briefings in the order of the ordinances’ numbers',
    bad.join(', '),
  );
  const town = new City(
    new Uint8Array(fs.readFileSync(path.join(GAME, 'Cities/StarterTowns/Riverfront.st3'))),
  );
  const fresh = new Sim(town, new Editor(town, assets), { seed: 7 });
  const later = [...fresh.laws.values()].find((law) => !law.offered);
  const before = later ? fresh.ordinanceBriefings(later.adviser) : [];
  if (later) {
    later.offered = true;
    fresh.briefLaw(later);
    fresh.briefLaw(later);
  }
  const after = later ? fresh.ordinanceBriefings(later.adviser) : [];
  check(
    !!later &&
      !before.includes(ORDINANCE_BRIEFING[later.key]) &&
      after.length === before.length + 1 &&
      after[after.length - 1] === ORDINANCE_BRIEFING[later.key],
    'Riverfront: an ordinance that comes on offer later is added at the end of its adviser’s list, once',
    later && later.key,
  );
  const offered = [...fresh.laws.values()].filter((law) => law.offered).length;
  const total = advisers.reduce(
    (sum, who) => sum + fresh.ordinanceBriefings(ADVISER_CLASS[who]).length,
    0,
  );
  check(
    total === offered,
    'Riverfront: one briefing for each ordinance on offer (' + offered + ')',
    total,
  );
}

// 6. the page's lines
{
  const wrap = (font, line, wide) => paint.wrap(font, line, wide);
  const longest = [...listed].sort((a, b) => text(b).length - text(a).length)[0];
  const lines = pageLines(title(longest), text(longest), wrap, ADVISER_AT.wide - PAGE_AT.bar);
  const most = pageMost(lines);
  const cut = paint.wrap('main9', text(longest), ADVISER_AT.wide - PAGE_AT.bar);
  check(
    lines.length === cut.length + 1 &&
      lines.every((line) => paint.width(line.font, line.text) <= 221),
    'the longest page keeps every line, none wider than the room the scroll bar leaves',
    lines.length + ' ' + cut.length,
  );
  const [, paperY, , paperH] = ADVISER_AT.paper;
  const last = lines[lines.length - 1].capitals - most * ADVISER_AT.line;
  check(
    most > 0 &&
      last - 3 + ADVISER_AT.line <= paperY + paperH - 1 &&
      last - 3 + 2 * ADVISER_AT.line > paperY + paperH - 1,
    'scrolled to the end, its last line is the paper’s last',
    most,
  );
  const short = [...listed].sort((a, b) => text(a).length - text(b).length)[0];
  check(
    pageMost(pageLines(title(short), text(short), wrap)) === 0,
    'the shortest page does not scroll',
  );
  check(
    discussMood([], 3) === 3 && discussMood([1, 2, 2], 3) === 1 && discussMood([4, 5], 3) === 4,
    'the face: the plain one with nothing unread, else the moods’ average rounded down',
  );
}

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
