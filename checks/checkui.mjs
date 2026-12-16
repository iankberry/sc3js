// The files the game's interface is drawn from (gameui/art.js and the decoders in formats/),
// without a browser.  The pictures themselves stay out of the repository: what is compared is how
// many there are, their sizes, and a checksum of all their pixels.
//  1. Pictures.  The 14 files of Apps/Res/UI/Shared hold 711 pictures; 710 are 16-bit colour and
//     decode to exactly their header's size, one (in DLG.IXF) is 8-bit and is left alone.  Every
//     toolbar button of MenuItem.INI's second level has a picture of its own number, 144 x 36.
//  2. The kit's pieces are the sizes the kit cuts them by (gameui/pieces.js).
//  3. Fonts.  The eight .FBF files are exactly the size their layout gives; each has a glyph for
//     every letter and digit; the widths of a line in each are the ones measured on film.
//  4. Texts.  The six tables the interface's windows use are read; a few are compared by length
//     only, so no text of the game is written here.
//  5. Pointers.  All 96 have both files, are 32 x 32 (one picture is 4 x 4, the blank one), and
//     a hot spot inside the picture.
//  6. How many files the interface reads, so that a copy of the game kept in a browser can be
//     known to be short when that grows (app/game-files.js, COPY_HOLDS).
// usage: node checks/checkui.mjs [game folder]  (default: game/ at the top of the repository)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { textWidth } from '../src/formats/fbf.js';
import { parsePak, wholeSection } from '../src/formats/settings.js';
import { parseTextTable } from '../src/formats/text-table.js';
import { UI_FILE, UiArt } from '../src/gameui/art.js';
import { PIECES } from '../src/gameui/pieces.js';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let fails = 0;
const check = checker('columns', () => fails++);

// every file under a folder, as paths from the game folder with forward strokes
function walk(folder, found = []) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      walk(full, found);
    } else {
      found.push(path.relative(GAME, full).split(path.sep).join('/'));
    }
  }
  return found;
}

const art = new UiArt();
const files = [
  ...walk(path.join(GAME, 'Apps/Res/UI/Shared')),
  ...walk(path.join(GAME, 'Apps/Res/Text')),
];
const wanted = files.filter((file) => UiArt.wants('game/' + file)).sort();
for (const file of wanted) {
  art.addFile('game/' + file, new Uint8Array(fs.readFileSync(path.join(GAME, file))));
}

// ----- 1. pictures -----
const names = Object.keys(UI_FILE);
let pictures = 0;
let decoded = 0;
let eightBit = 0;
let wrongSize = 0;
const hash = crypto.createHash('sha256');
const perFile = {};
for (const name of names) {
  const list = art.list(UI_FILE[name]).sort((a, b) => a[0] - b[0]);
  perFile[name] = list.length;
  for (const [number, size] of list) {
    pictures++;
    if (size.format !== 7) {
      eightBit++;
      continue;
    }
    const picture = art.picture(UI_FILE[name], number);
    if (
      !picture ||
      picture.w !== size.w ||
      picture.h !== size.h ||
      picture.px.length !== size.w * size.h
    ) {
      wrongSize++;
      continue;
    }
    decoded++;
    hash.update(new Uint8Array(picture.px.buffer, picture.px.byteOffset, picture.px.byteLength));
  }
}
console.log('pictures by file:', JSON.stringify(perFile));
check(pictures === 711, 'the 14 files hold 711 pictures', pictures);
check(decoded === 710 && wrongSize === 0, '710 decode to the size their header gives', {
  decoded,
  wrongSize,
});
check(
  eightBit === 1 && art.list(UI_FILE.dialogs).some(([, size]) => size.format === 3),
  'one picture, in DLG.IXF, is 8-bit and is left alone',
  eightBit,
);
const pixels = hash.digest('hex').slice(0, 16);
check(
  pixels === 'a24c4669f77b051c',
  'the pixels of all 710 are the ones first decoded (checksum)',
  pixels,
);

// the toolbar's second level: every button of MenuItem.INI has a picture of its own number
const pak = parsePak(new Uint8Array(fs.readFileSync(path.join(GAME, 'Apps/Sys/SYS.PAK'))));
const menu = pak.get('menuitem.ini');
check(
  !!menu,
  'SYS.PAK holds MenuItem.INI',
  [...pak.keys()].filter((k) => /menu/.test(k)),
);
if (menu) {
  const buttons = wholeSection(menu, 'SC3MenuBtnDefs');
  const frame = new Map(art.list(UI_FILE.frame));
  const numbers = buttons
    .map((pair) => parseInt(pair[0], 16))
    .filter((number) => number >= 0x2001 && number < 0x10000000);
  const withPicture = numbers.filter((number) => frame.has(number));
  const right = withPicture.filter(
    (number) => frame.get(number).w === 144 && frame.get(number).h === 36,
  );
  console.log(
    'MenuItem.INI: ' +
      buttons.length +
      ' buttons, ' +
      withPicture.length +
      ' with a picture of their number',
  );
  check(
    right.length === 54,
    '54 toolbar buttons have a 144 x 36 picture of their own number',
    right.length,
  );
}

// ----- 2. the kit's pieces -----
let pieceFaults = 0;
for (const [name, piece] of Object.entries(PIECES)) {
  const picture = art.picture(piece.file, piece.number);
  // a piece cut from inside bigger frames (the back arrow) has its frames `step` apart and its
  // cut `from` a corner of each
  const [fromX, fromY] = piece.from || [0, 0];
  const wide = (piece.step || piece.w) * piece.frames;
  const tall = piece.from ? piece.h + fromY : piece.h;
  const ok =
    picture &&
    picture.w === wide &&
    (piece.from ? picture.h >= tall && fromX + piece.w <= piece.step : picture.h === tall);
  if (!ok) {
    pieceFaults++;
    console.log(
      '  piece',
      name,
      'expects',
      wide,
      'x',
      tall,
      'found',
      picture && [picture.w, picture.h],
    );
  }
}
check(
  pieceFaults === 0,
  'every piece the kit uses is in the files at the size the kit cuts it by (' +
    Object.keys(PIECES).length +
    ' pieces)',
  pieceFaults,
);

// ----- 3. fonts -----
const FONTS = {
  main9: { line: 14, sheet: 42 },
  main10: { line: 16, sheet: 48 },
  system9: { line: 14, sheet: 28 },
  title9: { line: 18, sheet: 54 },
  title12: { line: 23, sheet: 92 },
  serif17: { line: 29, sheet: 145 },
  systemloadsave: { line: 17, sheet: 51 },
  systemloadsavebat: { line: 16, sheet: 48 },
};
for (const [name, want] of Object.entries(FONTS)) {
  const font = art.font(name);
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const drawn =
    font &&
    [...letters].every((c) => {
      const glyph = font.glyphs[c.charCodeAt(0)];
      return (
        glyph.right > glyph.left &&
        glyph.advance > 0 &&
        glyph.right <= font.width &&
        glyph.bottom <= font.height
      );
    });
  check(
    font && font.width === 640 && font.height === want.sheet && font.line === want.line && drawn,
    name + ': a 640 x ' + want.sheet + ' sheet, lines of ' + want.line + ', every letter and digit',
    font && [font.width, font.height, font.line, drawn],
  );
}
// Widths measured on the longplay (docs/ui/GAME-PAGE-NOTES.md): a height in MAIN9, a building's
// name in MAIN10, the word on the Query window's pill button in TITLE9.  The words are the game's
// own, fetched by number so that none is written here.
const queryFile = path.join(GAME, 'Apps/Res/Text/ENGLISH/SC3StringsQuery.IXF');
const queryTexts = fs.existsSync(queryFile)
  ? parseTextTable(new Uint8Array(fs.readFileSync(queryFile)))
  : new Map();
check(queryTexts.size > 400, 'the Query texts are in the folder', queryTexts.size);
const widths = [
  ['ten digits in MAIN9', 'main9', '0123456789', 68],
  [
    'a height of 26 (Query text 3) in MAIN9',
    'main9',
    (queryTexts.get(3) || '').replace('%s', '26'),
    60,
  ],
  ["the hospital's name (GUI text 0x5a) in MAIN10", 'main10', art.text('sc3stringsgui', 0x5a), 47],
  [
    "the Replace button's word (SEStringsUI text 0x12c) in TITLE9",
    'title9',
    art.text('sestringsui', 0x12c),
    48,
  ],
];
for (const [what, font, text, want] of widths) {
  const got = textWidth(art.font(font), text);
  check(got === want, what + ' is ' + want + ' pixels wide, as on film', got);
}

// ----- 4. texts -----
const TABLES = {
  sc3stringswindow: 462,
  sc3stringsgui: 135,
  sc3stringsmenu: 8,
  sc3stringsmessage: 47,
  sc3stringsapp: 91,
  sestringsui: 137,
};
for (const [table, count] of Object.entries(TABLES)) {
  const texts = art.texts.get(table);
  check(texts && texts.size === count, table + ' has ' + count + ' texts', texts && texts.size);
}
check(
  art.text('sc3stringswindow', 0x62).length === 4 && art.text('sc3stringswindow', 0xffffff) === '',
  'a text is found by its number, and a number the table lacks gives nothing',
  art.text('sc3stringswindow', 0x62).length,
);

// ----- 5. pointers -----
let pointers = 0;
let badPointers = 0;
for (const name of art.pointerFiles.keys()) {
  pointers++;
  const pointer = art.pointer(name);
  const ok =
    pointer &&
    ((pointer.w === 32 && pointer.h === 32) || name === 'blank') &&
    pointer.hotX < pointer.w &&
    pointer.hotY < pointer.h;
  if (!ok) {
    badPointers++;
    console.log('  pointer', name, pointer && [pointer.w, pointer.h, pointer.hotX, pointer.hotY]);
  }
}
check(
  pointers === 96 && badPointers === 0,
  '96 pointers, each with both files, 32 x 32, its hot spot inside',
  { pointers, badPointers },
);
const arrow = art.pointer('arrow');
check(
  arrow && arrow.hotX === 0 && arrow.hotY === 0 && arrow.px[0] !== 0,
  'the arrow points with its top left pixel',
  arrow && [arrow.hotX, arrow.hotY],
);

// ----- 6. how many files -----
// A copy of the game kept in a browser holds the files the pages read on the day it was made.
// (Every language's texts are kept, so that a change of language needs no new copy:
// app/language.js.) When the pages come to read more, a copy made before is short of them, and the
// game page says so by the number kept with the copy: so when this count grows, raise COPY_HOLDS in
// app/game-files.js with it.
check(
  wanted.length === 675,
  'the interface reads 675 files of the game’s UI and Text folders, every language’s and the scenarios’ (a new one calls for a higher COPY_HOLDS in app/game-files.js)',
  wanted.length,
);

console.log(fails ? fails + ' FAILED' : 'all passed', '(' + wanted.length + ' files read)');
process.exit(fails ? 1 : 0);
