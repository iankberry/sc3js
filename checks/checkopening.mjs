// The opening screens of the game page, without a browser: their layout and rules
// (game/start/opening-layout.js, game/files/load-layout.js, formats/city-preview.js) against the
// game's own pictures, texts and city files.
//  1. The pictures.  The title picture is 640 x 480 and the menu's backdrop 800 x 600; every
//     button's sheet is four of its pictures across and two down, the exit door's second sheet
//     the same; each button and its words lie on the 800 x 600 screen, the words in the game's
//     own text and in SERIF17; the maker's sign is a sheet like a button's.
//  2. Fitting a window.  The whole scale is the largest at which 800 x 600 fits; at 800 x 600
//     every button goes where it was measured, on a larger desk the same distance from the
//     middle.
//  3. The record a city file shows.  Every file of game/Cities has one: a city or a scenario its
//     figures and a square map, a tile a pixel; a terrain a square map and no figures; a starter
//     town a view 162 by 152.  Berlin's figures are the ones the game's window shows on film
//     (2/9/2067), Farmsville's the city's own.  Bytes that are no file of the game give nothing.
//  4. The folders.  The game's cities sort into the folder itself, Scenarios, StarterTowns and
//     Terrains; the top folder lists its folders and then its files in the alphabet's order and
//     has no row for the folder above; a folder under it has that row first.
//  5. The small map.  A map of four colours, one a quarter, stands on its corner with the map's
//     top left corner at the right and its bottom left at the top (as fitted to the film);
//     nothing is drawn outside the diamond; the diamond is half of the box.
//  6. The windows' own things.  The load window's font has a small picture for a folder, the
//     folder above and each of the four kinds of file; the windows' texts are in the tables
//     (Load Saved City, Loading..., the tips' title, Next Tip and at least 50 tips); the round
//     button, the llama and the empty map are the sizes the kit takes them for.
//  7. The commands.  Save, Save As, the three Load commands and Exit are in the game's toolbar
//     list (MenuItem.INI) with the numbers the page listens for, each once, and each is on a
//     button under the Settings menu.
// usage: node checks/checkopening.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILE_KIND, monthAndDay, readPreview } from '../src/formats/city-preview.js';
import { textWidth } from '../src/formats/fbf.js';
import { FILE_COMMANDS, ROOT_MENU, parseMenuItems } from '../src/formats/menu-items.js';
import { parsePak } from '../src/formats/settings.js';
import {
  FILE_ICON,
  LOAD_AT,
  LOAD_FOLDER,
  LOAD_MAP,
  LOAD_TABLE,
  LOAD_TEXT,
  cityFolders,
  figureLines,
  folderRows,
  mapDiamond,
} from '../src/game/files/load-layout.js';
import {
  MENU_BACKDROP,
  MENU_BUTTONS,
  MENU_LABEL,
  MENU_LOGO,
  MENU_SCREEN,
  MENU_SHEET,
  TITLE_PICTURE,
  placeOnDesk,
  wholeScale,
} from '../src/game/start/opening-layout.js';
import { UI_FILE, UiArt } from '../src/gameui/art.js';
import { PIECES } from '../src/gameui/pieces.js';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let fails = 0;
const check = checker('columns', () => fails++);

const art = new UiArt();
for (const folder of ['Apps/Res/UI/Shared', 'Apps/Res/Text/ENGLISH']) {
  for (const name of fs.readdirSync(path.join(GAME, folder))) {
    const file = 'game/' + folder + '/' + name;
    if (UiArt.wants(file) && !fs.statSync(path.join(GAME, folder, name)).isDirectory()) {
      art.addFile(file, new Uint8Array(fs.readFileSync(path.join(GAME, folder, name))));
    }
  }
}

// ----- 1. the pictures -----
const sizeOf = (number) => {
  const picture = art.picture(UI_FILE.main, number);
  return picture ? [picture.w, picture.h] : null;
};
check(
  String(sizeOf(TITLE_PICTURE.number)) === String([TITLE_PICTURE.w, TITLE_PICTURE.h]) &&
    TITLE_PICTURE.w === 640 &&
    TITLE_PICTURE.h === 480,
  'the title picture is 640 x 480',
  sizeOf(TITLE_PICTURE.number),
);
check(
  String(sizeOf(MENU_BACKDROP)) === String([MENU_SCREEN.w, MENU_SCREEN.h]) &&
    MENU_SCREEN.w === 800 &&
    MENU_SCREEN.h === 600,
  "the menu's backdrop is 800 x 600",
  sizeOf(MENU_BACKDROP),
);
const down = MENU_SHEET.frames / MENU_SHEET.across;
const sheetOf = (spec) => String([spec.w * MENU_SHEET.across, spec.h * down]);
const serif = art.font(MENU_LABEL.font);
check(serif && serif.line > 0, "the menu's words have their font (SERIF17)", MENU_LABEL.font);
const wrongButtons = [];
for (const spec of MENU_BUTTONS) {
  if (String(sizeOf(spec.number)) !== sheetOf(spec)) {
    wrongButtons.push([spec.name, 'sheet', sizeOf(spec.number)]);
  }
  if (spec.clicked && String(sizeOf(spec.clicked)) !== sheetOf(spec)) {
    wrongButtons.push([spec.name, 'second sheet', sizeOf(spec.clicked)]);
  }
  if (
    spec.x < 0 ||
    spec.y < 0 ||
    spec.x + spec.w > MENU_SCREEN.w ||
    spec.y + spec.h > MENU_SCREEN.h
  ) {
    wrongButtons.push([spec.name, 'off the screen']);
  }
  const words = art.text(...spec.text);
  const wide = serif ? textWidth(serif, words) : 0;
  if (
    !words ||
    spec.label[0] < 0 ||
    spec.label[1] < 0 ||
    spec.label[0] + wide > MENU_SCREEN.w ||
    spec.label[1] + (serif ? serif.line : 0) > MENU_SCREEN.h
  ) {
    wrongButtons.push([spec.name, 'words', words, wide]);
  }
}
check(
  MENU_BUTTONS.length === 7 && !wrongButtons.length,
  'seven buttons: each sheet four pictures by two, each button and its words on the screen',
  wrongButtons,
);
check(
  new Set(MENU_BUTTONS.map((spec) => spec.name)).size === 7 &&
    new Set(MENU_BUTTONS.map((spec) => spec.number)).size === 7,
  'no two buttons share a name or a picture',
  MENU_BUTTONS.map((spec) => spec.name),
);
check(
  String(sizeOf(MENU_LOGO.number)) === sheetOf(MENU_LOGO) &&
    MENU_LOGO.rest < MENU_SHEET.frames &&
    MENU_LOGO.x + MENU_LOGO.w <= MENU_SCREEN.w &&
    MENU_LOGO.y + MENU_LOGO.h <= MENU_SCREEN.h,
  "the maker's sign is a sheet like a button's, on the screen",
  sizeOf(MENU_LOGO.number),
);

// ----- 2. fitting a window -----
const SCALES = [
  [640, 480, 1],
  [800, 600, 1],
  [1280, 800, 1],
  [1599, 1199, 1],
  [1600, 1200, 2],
  [1920, 1080, 1],
  [2560, 1440, 2],
  [3024, 1964, 3],
  [3840, 2160, 3],
  [5120, 2880, 4],
];
const wrongScales = SCALES.filter(([w, h, scale]) => wholeScale(w, h) !== scale).map(([w, h]) => [
  w,
  h,
  wholeScale(w, h),
]);
check(!wrongScales.length, 'the whole scale is the largest at which 800 x 600 fits', wrongScales);
const things = [...MENU_BUTTONS, MENU_LOGO];
const atHome = things.filter(
  (spec) => String(placeOnDesk(800, 600, spec)) !== String([spec.x, spec.y]),
);
check(!atHome.length, 'on a desk of 800 x 600 everything is where it was measured', atHome);
const moved = things.filter((spec) => {
  const [x, y] = placeOnDesk(1920, 1080, spec);
  return x !== spec.x + 560 || y !== spec.y + 240;
});
check(!moved.length, 'on a desk of 1920 x 1080 everything is 560 right and 240 down', moved);

// ----- 3. the record a city file shows -----
// every file under a folder, as full paths
function walk(folder, found = []) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      walk(full, found);
    } else {
      found.push(full);
    }
  }
  return found;
}
const cityFiles = walk(path.join(GAME, 'Cities')).filter((file) =>
  /\.(sc3|st3|sct|snr)$/i.test(file),
);
const records = new Map();
const wrongRecords = [];
for (const file of cityFiles) {
  const record = readPreview(new Uint8Array(fs.readFileSync(file)));
  const name = path.relative(GAME, file);
  records.set(name.replace(/\\/g, '/'), record);
  const ending = path.extname(file).toLowerCase();
  const picture = record && record.picture;
  const square = picture && picture.w === picture.h && [128, 192, 256].includes(picture.w);
  let right;
  if (ending === '.sc3' || ending === '.snr') {
    const figures = record && record.figures;
    right =
      record &&
      record.kind === FILE_KIND.city &&
      square &&
      figures &&
      figures.name &&
      figures.mayor &&
      figures.year >= 1900 &&
      figures.day >= 1 &&
      figures.day <= 365;
  } else if (ending === '.sct') {
    right = record && record.kind === FILE_KIND.terrain && square && !record.figures;
  } else {
    right =
      record &&
      record.kind === FILE_KIND.starter &&
      !record.figures &&
      picture &&
      picture.w === 162 &&
      picture.h === 152;
  }
  if (!right) {
    wrongRecords.push([name, record && record.kind, record && record.figures]);
  }
}
check(
  cityFiles.length >= 50 && !wrongRecords.length,
  'every file of game/Cities has its record (' + cityFiles.length + ' files)',
  wrongRecords,
);
const berlin = records.get('Cities/Berlin, Germany.sc3');
check(
  berlin &&
    JSON.stringify(berlin.figures) ===
      JSON.stringify({
        population: 794278,
        funds: 117006,
        day: 40,
        year: 2067,
        mayor: berlin.figures.mayor,
        name: 'Berlin',
      }) &&
    berlin.picture.w === 256,
  "Berlin's figures and a map of 256",
  berlin && berlin.figures,
);
const farmsville = records.get('Cities/Farmsville.sc3');
check(
  farmsville &&
    farmsville.figures.name === 'Farmsville' &&
    farmsville.figures.population === 36172 &&
    farmsville.figures.year === 1904 &&
    farmsville.picture.w === 192,
  "Farmsville's figures and a map of 192",
  farmsville && farmsville.figures,
);
check(
  String(monthAndDay(40, 2067)) === '2,9' &&
    String(monthAndDay(1, 2067)) === '1,1' &&
    String(monthAndDay(31, 2067)) === '1,31' &&
    String(monthAndDay(32, 2067)) === '2,1' &&
    String(monthAndDay(365, 2067)) === '12,31' &&
    String(monthAndDay(137, 1905)) === '5,17' &&
    String(monthAndDay(137, 1904)) === '5,16' &&
    String(monthAndDay(366, 1904)) === '12,31' &&
    String(monthAndDay(60, 1900)) === '3,1',
  'day 40 of 2067 is 2/9 as on film; day 1 is 1/1 and day 365 12/31; a leap year has its 29 February',
  [40, 1, 31, 32, 365].map((day) => monthAndDay(day, 2067)),
);
if (berlin) {
  const lines = figureLines(art, berlin.figures);
  check(
    lines.length === 5 &&
      lines[0].includes('794,278') &&
      lines[1].includes('$117,006') &&
      lines[2].includes('2/9/2067') &&
      lines[3].endsWith(berlin.figures.mayor) &&
      berlin.figures.mayor.length > 2 &&
      lines[4].endsWith('Berlin') &&
      lines.every((line) => !line.includes('%')),
    "Berlin's five lines of figures in the game's words",
    lines,
  );
}
const cut = new Uint8Array(fs.readFileSync(path.join(GAME, 'Cities/Farmsville.sc3'))).slice(0, 64);
check(
  readPreview(new Uint8Array(100)) === null && readPreview(new Uint8Array(0)) === null,
  'bytes that are no file of the game give no record',
);
let cutGave;
try {
  cutGave = readPreview(cut);
} catch (error) {
  cutGave = String(error);
}
check(cutGave === null || typeof cutGave === 'object', 'a file cut short does not stop the page', [
  cutGave,
]);

// ----- 4. the folders -----
const listed = cityFiles.map((file) => ({ path: 'game/' + path.relative(GAME, file) }));
const { folders, top } = cityFolders(listed);
check(
  top === 'Cities' &&
    String([...folders.keys()].sort()) === String(['', 'Scenarios', 'StarterTowns', 'Terrains']),
  'the cities sort into the folder itself, Scenarios, StarterTowns and Terrains',
  [top, [...folders.keys()]],
);
const topRows = folderRows(folders, '');
const kindsInOrder = topRows.map((row) => row.kind).join(' ');
const sortedNames = (rows) =>
  rows.every((row, index) => !index || rows[index - 1].text.localeCompare(row.text) <= 0);
check(
  /^(folder ){3}(file ?)+$/.test(kindsInOrder) &&
    sortedNames(topRows.filter((row) => row.kind === 'folder')) &&
    sortedNames(topRows.filter((row) => row.kind === 'file')) &&
    topRows.filter((row) => row.kind === 'file').length === folders.get('').length &&
    topRows.some((row) => row.text === 'Farmsville' && row.icon === FILE_ICON.sc3),
  'the top folder: three folders, then its cities, each in order, no folder above',
  kindsInOrder,
);
check(
  topRows.every((row) => row.kind !== 'file' || listed[row.index].path.includes(row.text)),
  "each file's row leads to its own file",
);
const wrongInside = [];
for (const [kind, folder, icon] of [
  ['starter', LOAD_FOLDER.starter, FILE_ICON.st3],
  ['terrain', LOAD_FOLDER.terrain, FILE_ICON.sct],
  ['scenario', 'Scenarios', FILE_ICON.snr],
]) {
  const rows = folderRows(folders, folder);
  const files = rows.slice(1);
  if (
    rows[0].kind !== 'up' ||
    rows[0].icon !== FILE_ICON.up ||
    !files.length ||
    !files.every((row) => row.kind === 'file' && row.icon === icon) ||
    !sortedNames(files)
  ) {
    wrongInside.push([kind, rows.slice(0, 3)]);
  }
}
check(
  !wrongInside.length && LOAD_FOLDER.city === '',
  'each folder under it: the folder above first, then its files with their own small picture',
  wrongInside,
);
const deep = cityFolders([
  { path: 'game/Cities/Mine/Old/One.sc3' },
  { path: 'game\\CITIES\\Two.SC3' },
  { path: 'Loose.sc3' },
]);
check(
  String([...deep.folders.keys()]) === String(['', 'Mine', 'Mine/Old']) &&
    deep.folders.get('').length === 2 &&
    folderRows(deep.folders, 'Mine')
      .map((row) => row.kind + ':' + row.text)
      .join() === 'up:,folder:Old' &&
    deep.folders.get('').some((file) => file.name === 'Two' && file.ext === 'sc3'),
  'a folder that holds only folders is listed; either stroke and either case of letters is read',
  [...deep.folders.keys()],
);

// ----- 5. the small map -----
// a map of four colours, a quarter each: 1 top left, 2 top right, 3 bottom left, 4 bottom right
const SIZE = 64;
const quarters = new Uint32Array(SIZE * SIZE);
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    quarters[y * SIZE + x] = 1 + (x >= SIZE / 2 ? 1 : 0) + (y >= SIZE / 2 ? 2 : 0);
  }
}
const diamond = mapDiamond({ w: SIZE, h: SIZE, px: quarters });
const at = (x, y) => diamond.px[y * LOAD_MAP + x];
const half = (LOAD_MAP - 1) / 2;
let outside = 0;
let inside = 0;
const seen = new Set();
for (let y = 0; y < LOAD_MAP; y++) {
  for (let x = 0; x < LOAD_MAP; x++) {
    const value = at(x, y);
    const far = Math.abs(x - half) + Math.abs(y - half);
    if (value) {
      inside++;
      seen.add(value);
      if (far > half + 1) {
        outside++;
      }
    }
  }
}
check(
  diamond.w === LOAD_MAP && diamond.h === LOAD_MAP && LOAD_MAP === 194 && PIECES.noMap.w === 194,
  'the small map is a box of 194, the size of the empty map',
  [diamond.w, diamond.h],
);
check(
  outside === 0 && seen.size === 4 && Math.abs(inside - (LOAD_MAP * LOAD_MAP) / 2) < LOAD_MAP * 2,
  'the map stands on its corner: all four quarters, half of the box, nothing outside the diamond',
  [outside, [...seen], inside],
);
// the four corners of the diamond: left, top, right, bottom
const corners = [at(20, 97), at(97, 20), at(173, 97), at(97, 173)];
check(
  String(corners) === '4,3,1,2',
  "the map's top left corner is the diamond's right corner and its bottom left the top one",
  corners,
);

// ----- 6. the windows' own things -----
const loadFont = art.font('systemloadsave');
const smallPictures = Object.entries(FILE_ICON).filter(([, code]) => {
  const glyph = loadFont && loadFont.glyphs[code];
  return !glyph || glyph.right - glyph.left < 12 || glyph.bottom - glyph.top !== 17;
});
check(
  loadFont && loadFont.coloured && loadFont.line === 17 && !smallPictures.length,
  "the load window's font is in colour, 17 high, with the six small pictures",
  smallPictures,
);
const lackTexts = Object.entries(LOAD_TEXT).filter(([, number]) => !art.text(LOAD_TABLE, number));
check(
  !lackTexts.length &&
    new Set(
      [LOAD_TEXT.city, LOAD_TEXT.starter, LOAD_TEXT.terrain].map((n) => art.text(LOAD_TABLE, n)),
    ).size === 3 &&
    /%s/.test(art.text(LOAD_TABLE, LOAD_TEXT.population)),
  "the load window's texts are in the table",
  lackTexts,
);
check(
  LOAD_AT.list[0] + LOAD_AT.list[2] <= LOAD_AT.w &&
    LOAD_AT.list[1] + LOAD_AT.list[3] <= LOAD_AT.h &&
    LOAD_AT.map[0] + LOAD_MAP < LOAD_AT.folders[0] &&
    LOAD_AT.map[1] + LOAD_MAP <= LOAD_AT.figures[1] &&
    LOAD_AT.figures[1] + 5 * LOAD_AT.figures[2] <= LOAD_AT.stats[1] &&
    LOAD_AT.ok[0] < LOAD_AT.w &&
    LOAD_AT.ok[1] < LOAD_AT.h,
  "the load window's parts lie inside it, none on another",
  LOAD_AT,
);
check(
  art.text(LOAD_TABLE, 0x2dc).endsWith('...') &&
    art.text(LOAD_TABLE, 0x2dd).endsWith('...') &&
    art.text(LOAD_TABLE, 0x2dc) !== art.text(LOAD_TABLE, 0x2dd),
  "the filling box's two titles",
  [art.text(LOAD_TABLE, 0x2dc), art.text(LOAD_TABLE, 0x2dd)],
);
const tips = [];
for (let number = 1; number <= 0x3a; number++) {
  if (art.text('sc3stringstod', number)) {
    tips.push(number);
  }
}
check(
  tips.length >= 50 &&
    new Set([0x3b, 0x3c, 0x3d].map((n) => art.text('sc3stringstod', n))).size === 3 &&
    [0x3b, 0x3c, 0x3d].every((n) => art.text('sc3stringstod', n).length > 3),
  "the tips' table: its title, Next Tip, the tick box's words and " + tips.length + ' tips',
  tips.length,
);
check(
  art.text('sc3stringsgui', 0xa3).length > 2 &&
    ['sc3stringsmessage'].every((table) =>
      [0x16, 0x1f, 0x19, 7, 0x1b, 0x1c].every((n) => art.text(table, n).length > 1),
    ),
  "the Exit question's title, the two questions and their four answers",
  art.text('sc3stringsgui', 0xa3),
);
const wrongPieces = ['round', 'llama', 'noMap'].filter((name) => {
  const piece = PIECES[name];
  const picture = art.picture(piece.file, piece.number);
  return !picture || picture.w !== piece.w * piece.frames || picture.h !== piece.h;
});
check(
  !wrongPieces.length,
  'the round button, the llama and the empty map are the sizes the kit takes them for',
  wrongPieces,
);

// ----- 7. the commands -----
const pak = parsePak(new Uint8Array(fs.readFileSync(path.join(GAME, 'Apps/Sys/SYS.PAK'))));
const items = parseMenuItems(pak.get('menuitem.ini'));
// every menu that can be reached from one, itself among them
const reach = (menu, found = new Set()) => {
  if (found.has(menu) || !items.menus.has(menu)) {
    return found;
  }
  found.add(menu);
  for (const button of items.menus.get(menu).buttons) {
    const spec = items.buttons.get(button);
    if (spec && spec.menu) {
      reach(spec.menu, found);
    }
  }
  return found;
};
const roots = items.menus.get(ROOT_MENU).buttons.map((button) => items.buttons.get(button));
// the eighth of the nine: "Change Settings & Exit"
const settingsMenu = roots[7] && roots[7].menu;
const underSettings = new Set();
for (const menu of reach(settingsMenu)) {
  for (const button of items.menus.get(menu).buttons) {
    underSettings.add(items.buttons.get(button).command);
  }
}
const wrongCommands = [];
for (const [name, [sends, param]] of Object.entries(FILE_COMMANDS)) {
  const found = [...items.commands].filter(
    ([, command]) => command.sends === sends && command.param === param,
  );
  if (found.length !== 1 || !found[0][1].on || !underSettings.has(found[0][0])) {
    wrongCommands.push([name, found.map(([number]) => number.toString(16))]);
  }
}
check(
  !wrongCommands.length && Object.keys(FILE_COMMANDS).length === 7,
  "Save, Save As, three Loads, New City and Exit are in the game's list, each once, under Settings",
  wrongCommands,
);

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
