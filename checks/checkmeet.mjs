// Checks the Meet window's measures, words and faces, and the globe button's words, without a
// browser (game/advisers/meet-layout.js; docs/ui/MEET-NOTES.md).
//  1. The texts: the window's title and its two headings are in the window's table; the globe
//     button's tip and message are in SEStringsUI, its answers in the messages' table.
//  2. The measures: 383 wide for seven advisers (52 each and 19), 354 tall; the faces 52 apart from
//     19; the list from (19, 164) to 5 short of the right edge and down to 348; the band at 130.
//  3. The seven advisers are each once in the row, finance first and utilities last (film).
//  4. Every adviser has a small face, 45 x 56, in each of the moods 1 to 5, and none in 0 or 6:
//     the plain mood (3) is always there to fall back on.
//  5. The window first opens in the middle of the desk, and never off its top or left.
// The game's words are named by table and number, never quoted.
// usage: node checks/checkmeet.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADVISER_CLASS } from '../src/city/adviser-lists.js';
import { ADVISER_PEOPLE, PLAIN_MOOD } from '../src/game/advisers/adviser-layout.js';
import {
  MEET_AT,
  MEET_ORDER,
  MEET_WORDS,
  meetBand,
  meetFaceX,
  meetList,
  meetOpensAt,
  meetWidth,
  smallFace,
} from '../src/game/advisers/meet-layout.js';
import { UI_FILE, UiArt } from '../src/gameui/art.js';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let failed = 0;
const check = checker('json', () => failed++);

const art = new UiArt();
for (const folder of ['Apps/Res/Text/ENGLISH', 'Apps/Res/UI/Shared']) {
  for (const name of fs.readdirSync(path.join(GAME, folder))) {
    const file = 'game/' + folder + '/' + name;
    if (UiArt.wants(file)) {
      art.addFile(file, new Uint8Array(fs.readFileSync(path.join(GAME, folder, name))));
    }
  }
}

// 1. the texts
{
  const own = Object.values(MEET_WORDS);
  check(
    own.every((number) => !!art.text('sc3stringswindow', number)),
    'the Meet window’s title and its two headings are in the window’s table',
    own.filter((number) => !art.text('sc3stringswindow', number)),
  );
  check(
    !!art.text('sestringsui', 0x190) &&
      !!art.text('sestringsui', 0x1f9) &&
      !!art.text('sc3stringsmessage', 0x19) &&
      !!art.text('sc3stringsmessage', 7),
    'the globe button’s tip and message are in SEStringsUI; OK and Cancel in the messages’ table',
  );
}

// 2. the measures
{
  const w = meetWidth(MEET_ORDER.length);
  check(w === 383 && MEET_AT.h === 354, 'the window is 383 x 354 for seven advisers', [
    w,
    MEET_AT.h,
  ]);
  check(
    MEET_ORDER.every((who, place) => meetFaceX(place) === 19 + 52 * place) &&
      meetFaceX(6) + MEET_AT.faces.w + 7 === w,
    'the faces stand 52 apart from 19, the last 7 from the right edge',
    MEET_ORDER.map((who, place) => meetFaceX(place)),
  );
  check(
    JSON.stringify(meetList(w)) === JSON.stringify([19, 164, w - 24, 184]) &&
      JSON.stringify(meetBand(w)) === JSON.stringify([4, 130, w - 8, 7]),
    'the list from (19, 164) to 5 short of the right edge and down to 348; the band at 130, 7 tall',
    [meetList(w), meetBand(w)],
  );
}

// 3. the order
check(
  new Set(MEET_ORDER).size === 7 &&
    MEET_ORDER.every((who) => ADVISER_CLASS[who] && ADVISER_PEOPLE[who]) &&
    MEET_ORDER[0] === 'finance' &&
    MEET_ORDER[6] === 'utilities',
  'each of the seven advisers once, finance first and utilities last',
  MEET_ORDER,
);

// 4. the small faces
{
  const wrong = [];
  for (const who of MEET_ORDER) {
    const face = ADVISER_PEOPLE[who].face;
    for (let mood = 0; mood <= 6; mood++) {
      const picture = art.picture(UI_FILE.advisors, smallFace(face, mood));
      const wanted = mood >= 1 && mood <= 5;
      const ok = wanted
        ? !!picture && picture.w === MEET_AT.faces.w && picture.h === MEET_AT.faces.h
        : !picture;
      if (!ok) {
        wrong.push([who, mood, picture && [picture.w, picture.h]]);
      }
    }
  }
  check(
    wrong.length === 0 && PLAIN_MOOD >= 1 && PLAIN_MOOD <= 5,
    'every adviser has a small face, 45 x 56, in the moods 1 to 5 and none in 0 or 6',
    wrong,
  );
}

// 5. where it opens
{
  const w = meetWidth(7);
  const [x, y] = meetOpensAt(1280, 800, w);
  const [sx, sy] = meetOpensAt(320, 240, w);
  check(
    x === Math.round((1280 - w) / 2) && y === Math.round((800 - 354) / 2) && sx === 0 && sy === 0,
    'it first opens in the middle of the desk, never off its top or left',
    [x, y, sx, sy],
  );
}

if (failed) {
  console.log(failed + ' failed');
  process.exit(1);
}
console.log('all passed');
