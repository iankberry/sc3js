// The extras of the main menu and the settings window (COMPLETION-INVENTORY item 13), without a
// browser:
//  1. The credits (game/start/credits-layout.js): the rows the shell makes of SC3StringsCredits,
//     where the logo and the column go on three screens, how fast the roll goes (SC3Tune.ini's
//     figure), and when it ends.
//  2. The languages (app/language.js): which files a page reads in each, that the interface's
//     texts, fonts and keys come in the language chosen, and that a building is named by its
//     record's text (property 0x6d) in that language, falling back on English and then on the
//     record's own name; English (UK)'s lanes keep the cars to the left.
// Texts are compared by number and length, never quoted.  docs/ui/CREDITS-NOTES.md and
// docs/ui/LANGUAGES-NOTES.md say what was read where.
// usage: node checks/checkextras.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENGLISH,
  LANGUAGES,
  language,
  languageOf,
  languageRank,
  readInLanguage,
  setLanguage,
} from '../src/app/language.js';
import { Assets } from '../src/assets/assets.js';
import { parseIni, parsePak } from '../src/formats/settings.js';
import { parseTextTable } from '../src/formats/text-table.js';
import {
  CREDITS_HEADINGS,
  CREDITS_NAMES_FROM,
  CREDITS_PACE,
  CREDIT_STYLE,
  creditRowTop,
  creditRows,
  creditsEnded,
  creditsPlace,
  creditsRollOn,
} from '../src/game/start/credits-layout.js';
import { UiArt } from '../src/gameui/art.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let fails = 0;
const check = checker('columns', () => fails++);

// a file of the game whatever the case of its name's letters (the languages' folders differ)
function find(...parts) {
  let at = GAME;
  for (const part of parts) {
    const name = fs.readdirSync(at).find((one) => one.toLowerCase() === part.toLowerCase());
    if (!name) {
      return null;
    }
    at = path.join(at, name);
  }
  return at;
}

// ----- 1. the credits -----
const creditsFile = find('Apps', 'Res', 'Text', 'ENGLISH', 'SC3StringsCredits.IXF');
const table = parseTextTable(new Uint8Array(fs.readFileSync(creditsFile)));
const text = (n) => table.get(n) || '';
check(table.size === 378, 'SC3StringsCredits holds 378 texts', table.size);
let headings = 0;
let named = 0;
for (let n = 1; n < CREDITS_HEADINGS; n++) {
  headings += table.has(n) ? 1 : 0;
  named += table.has(n + CREDITS_NAMES_FROM) ? 1 : 0;
}
check(
  headings === CREDITS_HEADINGS - 1 && named === CREDITS_HEADINGS - 1,
  'every heading 1 to 0xbc has its names 0xc7 further on',
  { headings, named },
);
const rows = creditRows(text);
const styles = {};
for (const row of rows) {
  styles[row.style] = (styles[row.style] || 0) + 1;
}
check(rows.length === 280, 'the credits roll 280 rows', rows.length);
check(
  !styles[CREDIT_STYLE.skip] && Object.keys(styles).every((style) => /^[1-4]$/.test(style)),
  'every row is laid out by one of the four styles shown (5 is left out)',
  styles,
);
check(
  rows.every((row) => !/^[1-5]/.test(row.left) || row.style !== CREDIT_STYLE.heading),
  'no row shows a style character as a word',
  rows.filter((row) => /^[1-5]/.test(row.left)).length,
);

// the logo and the column on three screens
const places = [
  [640, 480, { logo: [141, 20], column: { x: 45, y: 159, w: 550, h: 301 } }],
  [800, 600, { logo: [221, 20], column: { x: 125, y: 159, w: 550, h: 421 } }],
  [1024, 768, { logo: [333, 20], column: { x: 237, y: 159, w: 550, h: 505 } }],
];
for (const [w, h, want] of places) {
  const got = creditsPlace(w, h);
  check(
    JSON.stringify(got) === JSON.stringify(want),
    'on a screen of ' + w + ' x ' + h + ' the logo and the column go where the shell puts them',
    got,
  );
}

// the pace: SC3Tune.ini's own figure is the code's
const pak = parsePak(new Uint8Array(fs.readFileSync(find('Apps', 'Sys', 'SYS.PAK'))));
const tune = parseIni(pak.get('sc3tune.ini'));
check(
  Number(tune.CreditsTunables && tune.CreditsTunables.get('ScrollRateInPixelsPerMinute')) ===
    CREDITS_PACE.perMinute,
  'SC3Tune.ini rolls the credits 1500 pixels a minute',
  tune.CreditsTunables && [...tune.CreditsTunables],
);
const roll = { rolled: 0, since: 0 };
const steps = [creditsRollOn(roll, 30), creditsRollOn(roll, 40), creditsRollOn(roll, 80)];
check(
  steps.join() === '0,1,1' && roll.rolled === 2 && roll.since === 80,
  'a pixel every 40 thousandths of a second, none before',
  [steps, roll],
);
const late = { rolled: 0, since: 0 };
const big = creditsRollOn(late, 1000);
check(
  big === 4 && late.since === 1000,
  'after a long frame the roll moves at most 4 pixels and the time starts again',
  [big, late],
);
const minute = { rolled: 0, since: 0 };
for (let t = 16; t <= 60000; t += 16) {
  creditsRollOn(minute, t);
}
check(
  Math.abs(minute.rolled - 1500) <= 2,
  'at 60 frames a second the credits roll 1500 pixels a minute',
  minute.rolled,
);

// rows and the end
const line = 29;
const column = creditsPlace(1024, 768).column.h;
check(
  creditRowTop(0, 0, column, line) === column + 20,
  'the first row starts 20 below the column',
  creditRowTop(0, 0, column, line),
);
const ends = (column + 50 - 20 + rows.length * line) | 0;
check(
  !creditsEnded(rows.length, ends, column, line) &&
    creditsEnded(rows.length, ends + 1, column, line),
  'the roll ends once its last row is 50 past the column’s top',
  ends,
);
check(
  creditRowTop(rows.length - 1, ends + 1, column, line) + line <= 0,
  'and by then the last row is out of the column',
  creditRowTop(rows.length - 1, ends + 1, column, line),
);

// ----- 2. the languages -----
const folders = fs.readdirSync(find('Apps', 'Res', 'Text'));
check(
  LANGUAGES.length === 7 &&
    LANGUAGES.every((one) => folders.some((f) => f.toLowerCase() === one.folder.toLowerCase())),
  'the seven languages of the installer each have a folder of texts',
  folders,
);
check(
  language() === ENGLISH &&
    setLanguage('nonsense') === ENGLISH &&
    setLanguage('german') === 'GERMAN',
  'English to begin with, English for a name not one of the seven, a folder found whatever its case',
  language(),
);
check(
  languageOf('game/Apps/Res/Text/GERMAN/SC3StringsGUI.IXF') === 'german' &&
    languageOf('game/Apps/Res/Hotkeys/English-UK.IXF') === 'english-uk' &&
    languageOf('game/Apps/Res/SSimData/FRENCH/TRBLKATT.IXF') === 'french' &&
    languageOf('game/Apps/Res/SSimData/VATTRIB.IXF') === '' &&
    languageOf('game/Apps/Res/UI/Shared/MAIN.IXF') === '',
  'a file’s language is its folder’s; files the same in every language have none',
  null,
);
check(
  languageRank('GERMAN') === 2 && languageRank('english') === 1 && languageRank('FRENCH') === 0,
  'the language chosen is worth most, then English, then none other',
  null,
);
check(
  readInLanguage('game/Apps/Res/Text/GERMAN/x.ixf') &&
    readInLanguage('game/Apps/Res/Text/ENGLISH/x.ixf') &&
    !readInLanguage('game/Apps/Res/Text/DUTCH/x.ixf') &&
    readInLanguage('game/Apps/Res/UI/Shared/MAIN.IXF'),
  'a page reads the language chosen and English, and not the others',
  null,
);

// the interface in every language: each takes its own tables, fonts and keys over English's
function interfaceIn(folder) {
  setLanguage(folder);
  const art = new UiArt();
  const walk = (at, found = []) => {
    for (const entry of fs.readdirSync(at, { withFileTypes: true })) {
      const full = path.join(at, entry.name);
      if (entry.isDirectory()) {
        walk(full, found);
      } else {
        found.push('game/' + path.relative(GAME, full).split(path.sep).join('/'));
      }
    }
    return found;
  };
  const files = [
    ...walk(find('Apps', 'Res', 'Text')),
    ...walk(find('Apps', 'Res', 'Hotkeys')),
  ].filter((file) => UiArt.wants(file) && readInLanguage(file));
  // English last, so that the language chosen must win by its rank and not by coming last
  files.sort((a, b) => languageRank(languageOf(a)) - languageRank(languageOf(b))).reverse();
  for (const file of files) {
    art.addFile(file, new Uint8Array(fs.readFileSync(path.join(GAME, file.slice(5)))));
  }
  return art;
}
const english = interfaceIn(ENGLISH);
let differ = 0;
for (const one of LANGUAGES) {
  const art = interfaceIn(one.folder);
  const menu = art.text('sc3stringsmenu', 1);
  const window = art.text('sc3stringswindow', 0x62);
  const same =
    menu === english.text('sc3stringsmenu', 1) && window === english.text('sc3stringswindow', 0x62);
  if (!same) {
    differ++;
  }
  check(
    art.texts.get('sc3stringswindow') &&
      art.texts.get('sc3stringswindow').size > 400 &&
      menu.length > 0,
    one.name + ': the windows’ and menus’ texts are read',
    art.texts.get('sc3stringswindow') && art.texts.get('sc3stringswindow').size,
  );
}
check(differ >= 4, 'the other languages’ words are their own, not English’s', differ);

// the buildings' names: the record's text in the language chosen
const occupantKeys = (assets) => new Set(assets.active.flatMap((set) => [...set.tkb.keys()]));
setLanguage(ENGLISH);
const englishAssets = loadAssets(GAME);
let byText = 0;
let byOwnName = 0;
let differOwn = 0;
for (const key of occupantKeys(englishAssets)) {
  const [typ, id] = key.split(':').map(Number);
  const record = englishAssets.occupant(typ, id);
  const own = record && record.get(0x64) ? String(record.get(0x64)[0]) : '';
  const name = englishAssets.buildingName(typ, id);
  if (record && record.get(0x6d)) {
    byText++;
    if (name !== own) {
      differOwn++;
    }
  } else if (name === own) {
    byOwnName++;
  }
}
check(
  byText > 600 && differOwn > 20,
  'most buildings name a text of their own, and some of those differ from the record’s own name',
  { byText, differOwn, byOwnName },
);
setLanguage('GERMAN');
const germanAssets = loadAssets(GAME);
let translated = 0;
for (const key of occupantKeys(englishAssets)) {
  const [typ, id] = key.split(':').map(Number);
  if (germanAssets.buildingName(typ, id) !== englishAssets.buildingName(typ, id)) {
    translated++;
  }
}
check(translated > 300, 'in German most buildings have German names', translated);
setLanguage(ENGLISH);
check(
  Object.values(germanAssets.nameLang).every((lang) => lang === 'german') &&
    Object.values(englishAssets.nameLang).every((lang) => lang === 'english'),
  'each reads the names of its own language',
  [germanAssets.nameLang, englishAssets.nameLang],
);
check(
  Assets.wants('game/Apps/Res/SSimData/English-UK/TRBLKATT.IXF'),
  'the lanes of every language are wanted',
  null,
);
// English (UK)'s lanes: the same lanes in the same places, each straight one run the other way
// (the two down the middle of a piece stay as they are), so that the cars keep to the left
// (where the game folder has the English (UK) files: not every copy does)
if (find('Apps', 'Res', 'SSimData', 'English-UK', 'VPATHATT.IXF')) {
  setLanguage('English-UK');
  const uk = loadAssets(GAME);
  setLanguage(ENGLISH);
  let straight = 0;
  let reversed = 0;
  for (const [group, lane] of englishAssets.lanePaths) {
    const other = uk.lanePaths.get(group);
    if (new Set(lane.xs).size !== 1 || Math.abs(lane.xs[0] - 0.5) < 0.05 || !other) {
      continue;
    }
    straight++;
    const n = lane.zs.length - 1;
    reversed +=
      other.xs[0] === lane.xs[0] && other.zs[0] === lane.zs[n] && other.zs[n] === lane.zs[0]
        ? 1
        : 0;
  }
  check(
    uk.laneLang.vpathatt === 'english-uk' && straight > 0 && reversed === straight,
    'in English (UK) every straight lane off the middle of its piece runs the other way: the cars keep to the left',
    { lang: uk.laneLang, straight, reversed },
  );
} else {
  console.log('SKIP English (UK)’s lanes: not in this copy of the game');
}

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
