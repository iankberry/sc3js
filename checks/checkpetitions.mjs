// The petitioners' window of the game page: its words, pictures and measures
// (docs/ui/PETITIONS-NOTES.md).
//  1. PetitionerExtraInfo.INI read: each petition's face and adviser.
//  2. Every reward and deal that comes with a petition has its heading, name and words; those the
//     City Planner gives without asking have no buttons, the others two; each has a face of 92 by
//     115 among the advisers' pictures, an adviser with words for the Impact Analysis where it
//     names one, and a green headline (priority 4, or 3 for three of them; underlined) with
//     words, the Holidays' in their own tables.
//  3. The measures agree with film: the Haunted House's title cut with "...", Dismiss Petitioner's
//     and Impact Analysis' lines, the Stadium's words 16 lines (13 show) and the Defense
//     Contractor's scrolling; the Haunted House's words and analysis break where the film's do;
//     the round button is four frames of 26 by 25.
//  4. The names put into the words.
// The game's words are read by table and number, never quoted, except the film's title.
// usage: node checks/checkpetitions.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADVISER_PEOPLE, facePicture, PLAIN_MOOD } from '../src/game/advisers/adviser-layout.js';
import { TICKER_DATA, newsKey, readTickerData } from '../src/game/news/newscast.js';
import {
  NOTE_AT,
  PETITION_AT,
  PETITION_PARTS,
  PETITION_TICKER,
  PETITION_WORDS,
  centredCapitals,
  cutTitle,
  petitionLines,
  petitionTable,
  petitionWords,
  petitionerFace,
  readPetitionerInfo,
} from '../src/game/advisers/petition-layout.js';
import { UI_FILE, UiArt } from '../src/gameui/art.js';
import { Paint } from '../src/gameui/paint.js';
import { PIECES } from '../src/gameui/pieces.js';
import { readRewards } from '../src/sim/city-hall/rewards.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let failed = 0;
const check = checker('json', () => failed++);

const assets = loadAssets(GAME);
const art = new UiArt();
for (const folder of ['Apps/Res/Text/ENGLISH', 'Apps/Res/UI/Shared']) {
  for (const name of fs.readdirSync(path.join(GAME, folder))) {
    const file = 'game/' + folder + '/' + name;
    if (UiArt.wants(file)) {
      art.addFile(file, new Uint8Array(fs.readFileSync(path.join(GAME, folder, name))));
    }
  }
}
const paint = new Paint(art);
const ini = assets.ini;
const data = readTickerData(TICKER_DATA.map((name) => ini.get(name) || []));
const HOLIDAYS_FROM = 300;
const words = (part, n) => art.text(petitionTable(part, n >= HOLIDAYS_FROM), n);
const wrap = (text, wide) => paint.wrap('main9', text, wide);

// 1. who comes with each petition
const info = readPetitionerInfo(ini);
const seen = (n) => info.get(n) || {};
check(
  seen(148).face === 6 && seen(148).adviser === 'health',
  'the Stadium’s petitioner: face 6, the health adviser',
  seen(148),
);
check(
  seen(139).face === 17 &&
    seen(139).adviser === 'planner' &&
    seen(16).face === 13 &&
    seen(16).adviser === 'environment' &&
    seen(300).face === 4 &&
    seen(300).adviser === 'health',
  'the Lighthouse’s, the disposal plant’s and the Haunted House’s (from the Holidays file)',
  [seen(139), seen(16), seen(300)],
);
const tables = PETITION_PARTS.flatMap((part) => [true, false].map((h) => petitionTable(part, h)));
check(
  tables.filter((name) => art.texts.has(name)).length >= 19,
  'the petitioners’ text tables are read',
  tables.filter((name) => !art.texts.has(name)),
);

// 2. every reward and deal that comes with a petition
const { rewards, deals } = readRewards(assets);
const GIFTS = new Set([1002, 10110, 10120, 13005, 13871, 14150, 14170]);
let petitions = 0;
for (const item of [...rewards.values(), ...deals.values()]) {
  const n = item.petition;
  if (!n) {
    continue;
  }
  petitions++;
  const label = item.key + ' (petition ' + n + ')';
  const gift = GIFTS.has(item.fam);
  check(
    !!words('heading', n) &&
      !!words('name', n) &&
      !!words('message', n) &&
      (gift
        ? !words('button1', n) && !words('button2', n)
        : !!words('button1', n) && !!words('button2', n) && !!words('reaction1', n)),
    label + ': heading, name, words and ' + (gift ? 'no buttons' : 'two buttons and answers'),
  );
  const who = seen(n);
  const face = art.picture(UI_FILE.advisors, petitionerFace(who.face));
  check(
    face && face.w === PETITION_AT.face[2] && face.h === PETITION_AT.face[3],
    label + ': the face is 92 by 115',
    face && [face.w, face.h],
  );
  if (!gift) {
    check(
      !who.adviser ||
        (!!ADVISER_PEOPLE[who.adviser] &&
          !!words('advice', n) &&
          !!art.picture(UI_FILE.advisors, facePicture(who.adviser, PLAIN_MOOD))),
      label + ': its adviser (' + who.adviser + ') has words for the Impact Analysis',
    );
  }
  const group = PETITION_TICKER.came[n >= HOLIDAYS_FROM ? 'holidays' : 'plain'];
  const line = data.get(newsKey(group, n));
  check(
    line &&
      line.clickable &&
      (n >= HOLIDAYS_FROM || ([3, 4].includes(line.priority) && line.colour === '#20ff2f')) &&
      !!words('ticker', n),
    label + ': its headline is underlined, with words' + (n < HOLIDAYS_FROM ? ', green' : ''),
    line,
  );
}
check(petitions === 23, 'twenty-three rewards and deals come with a petition', petitions);

// 3. measures against film
const title = cutTitle(words('heading', 300), (text) => paint.width('title12', text));
check(
  title === 'Teens Call For Haunted House For Hallow...',
  'the Haunted House’s title is cut as on film',
  title,
);
check(
  centredCapitals(318, 28, 2) === 321 && centredCapitals(297, 48, 2) === 310,
  'Dismiss Petitioner’s capitals at 321 and 335, Impact Analysis’ at 310, as on film',
);
check(
  (art.text('sc3stringswindow', PETITION_WORDS.dismiss) || '').split(' ').length === 2 &&
    (art.text('sc3stringswindow', PETITION_WORDS.impact) || '').split(' ').length === 2 &&
    !!art.text('sc3stringswindow', PETITION_WORDS.takeAction),
  'the window’s own words: two lines each for Dismiss Petitioner and Impact Analysis',
);
const stadium = petitionLines(
  petitionWords(words('message', 148), { city: 'Raxville' }),
  true,
  wrap,
);
check(
  stadium.scrolls && stadium.lines.length === 16 && stadium.fits === 13 && stadium.tall === 202,
  'the Stadium’s words: 16 lines in the short paper, 13 show, so they scroll',
  stadium,
);
const contractor = petitionLines(words('message', 143), true, wrap);
check(contractor.scrolls, 'the Defense Contractor’s words scroll, as on film', contractor.lines);
const statue = petitionLines(words('message', 7), false, wrap);
check(
  !statue.scrolls && statue.tall === 291 && statue.fits === 20,
  'the Statue’s words fit the long paper',
  statue,
);
// cut 26 narrower than the paper: the film's breaks (city JoJo City, no mayor's name needed)
const jojo = { city: 'JoJo City', mayor: '' };
const haunted = petitionLines(petitionWords(words('message', 300), jojo), true, wrap);
check(
  !haunted.scrolls &&
    haunted.lines.length === 13 &&
    haunted.lines[6].endsWith('JoJo City') &&
    haunted.lines[7].endsWith('where we'),
  'the Haunted House’s words: 13 lines, none scrolling, broken as on film',
  haunted.lines,
);
const noteWide = NOTE_AT.paper.w - NOTE_AT.words.room;
const analysis = wrap(words('advice', 300), noteWide);
check(
  analysis.length === 5 && analysis[0].endsWith('might get'),
  'the Haunted House’s analysis: 5 lines, the first ending "might get" as on film',
  analysis,
);
const bulb = art.picture(PIECES.bulb.file, PIECES.bulb.number);
check(
  bulb && bulb.w === PIECES.bulb.w * PIECES.bulb.frames && bulb.h === PIECES.bulb.h,
  'the round button is four frames of 26 by 25',
  bulb && [bulb.w, bulb.h],
);

// 4. names
check(
  petitionWords('Mayor %YOURNAME%, %YOURNAME% of %YOURCITY%: %X%', {
    city: 'Raxville',
    mayor: '',
  }) === 'Mayor, Mayor of Raxville:' &&
    petitionWords('Mayor %YOURNAME% pays %X%', { city: 'R', mayor: 'Ian' }, '$400') ===
      'Mayor Ian pays $400',
  'the names put in: "Mayor" where the city has no mayor’s name, the money a deal pays',
);

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
