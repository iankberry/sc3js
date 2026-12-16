// The game's Load City window as data and rules, with no page in it, so the checks read it in
// Node: where its parts go, which texts and small pictures it uses, how the game folder's cities
// are listed by folder, how a city's map is turned into the window's diamond, and the lines of
// figures.  load-window.js builds the window from these; docs/ui/OPENING-SCREENS-NOTES.md, "Load
// Saved City", says what was measured.
import { monthAndDay } from '../../formats/city-preview.js';

// A city file's ending: a city, a starter town, a terrain, a scenario (the same four as
// app/state.js lists).
const CITY_ENDING = /\.(sc3|st3|sct|snr)$/i;

// The window's texts, all of SC3StringsWindow.
export const LOAD_TABLE = 'sc3stringswindow';

export const LOAD_TEXT = {
  city: 0x220,
  starter: 0x2cf,
  terrain: 0x24c,
  fileName: 0x222,
  population: 0x223,
  funds: 0x224,
  date: 0x225,
  cityName: 0x229,
  mayorName: 0x22a,
  lookIn: 0x286,
  showStats: 0x287,
};

// The texts of the window as the game's Save As, and of its questions: the title is
// SC3StringsWindow's, the rest SC3StringsMessage's ("File Exists!", "Overwrite existing file?",
// "City Save Failed.", the name not valid, Yes, No, OK).
export const SAVE_TABLE = 'sc3stringsmessage';

export const SAVE_TEXT = {
  title: 0x226,
  exists: 0xd,
  overwrite: 0xc,
  failed: 0x2e,
  invalid: 0x27,
  yes: 0x1b,
  no: 0x1c,
  ok: 0x19,
};

// The small pictures of the load and save windows' font, by the character each is.  The folder,
// the folder above and the city are as on film; the other three are not on film and are taken
// from what each picture shows, an estimate.
export const FILE_ICON = { folder: 6, up: 12, sc3: 18, snr: 19, st3: 17, sct: 16 };

// The window as measured (in its own pixels).
export const LOAD_AT = {
  w: 478,
  h: 353,
  map: [18, 43],
  lookIn: [202, 42],
  folders: [252, 40, 215],
  list: [252, 70, 215, 175],
  fileName: [190, 263],
  field: [252, 260, 214, 19],
  figures: [22, 247, 14],
  stats: [22, 328],
  ok: [425, 310],
  // beyond the game: the button that opens a city file from anywhere on the computer, under the
  // File Name field and left of the tick (a place of ours; the game has no such button)
  other: [252, 309],
};

// Beyond the game: a row of our own buttons under the window as measured, for the cities kept in
// the browser (game/files/library.js): Export and Delete.  The window is that much taller than the
// game's; nothing of the game's moves.
export const LOAD_BEYOND = { h: 393, row: [252, 349], gap: 6 };

// The words on that button, ours: the game has no text for it.
export const OTHER_FILE_WORDS = 'Open Other File...';

// The endings the computer's file window offers for it: the game's four kinds of city file.
export const OTHER_FILE_ACCEPT = '.sc3,.st3,.sct,.snr';

// The small map's box is this many pixels square; a city's map is turned to stand on its corner
// inside it.
export const LOAD_MAP = 194;

// The folder under "Cities" each kind of file is kept in.
export const LOAD_FOLDER = {
  city: '',
  starter: 'StarterTowns',
  terrain: 'Terrains',
  scenario: 'Scenarios',
};

// The window as the game's Load Scenario: its title, and the author's heading, SEStringsUI's (2,
// 0x2c0).  As on film (a speedrun) the rest is the Load window's, but in place of a city's map
// and figures: the scenario's picture (163 x 152) on paper at the top left, its description (its
// level and playing time are in its words) in MAIN10 navy on paper under it, the words 6 in, their
// first capitals 11 down, 16 apart; "Author: ..." in grey under the File Name; no Show City Stats.
// Our own buttons (Open Other File, Export) go in our row under the window, where the author
// stands in the game's.
export const SCENARIO_LOAD = {
  table: 'sestringsui',
  title: 2,
  author: 0x2c0,
  picture: [11, 69, 165, 154],
  card: [11, 230, 165, 110],
  words: { font: 'main10', inset: 6, capitals: 11, line: 16, room: 8, ink: '#1b174e' },
  authorAt: [253, 323],
  authorInk: '#717198',
};

// The files the window can show: every city file of the game folder (state.cities) by the
// folder it is in under "Cities" ('' for that folder itself), each { name, ext, index }.  Also
// returns the name the top folder has on the disk.  A file opened from elsewhere on the computer
// (`picked`) is not in the game folder and is not listed, nor is a city taken out of the browser's
// library (`gone`).  An autosave of the library carries `newest`, when it was written: its folder
// lists the newest first (folderRows).
export function cityFolders(cities) {
  const folders = new Map([['', []]]);
  let top = 'Cities';
  cities.forEach((entry, index) => {
    if (entry.picked || entry.gone) {
      return;
    }
    const parts = entry.path.replace(/\\/g, '/').split('/');
    const file = parts.pop();
    const from = parts.findIndex((part) => /^cities$/i.test(part));
    if (from >= 0) {
      top = parts[from];
    }
    const folder = from >= 0 ? parts.slice(from + 1).join('/') : '';
    // every folder on the way down is there, even one that holds only folders
    const steps = folder ? folder.split('/') : [];
    for (let depth = 1; depth <= steps.length; depth++) {
      const key = steps.slice(0, depth).join('/');
      if (!folders.has(key)) {
        folders.set(key, []);
      }
    }
    const ext = (CITY_ENDING.exec(file) || ['', ''])[1].toLowerCase();
    const newest = entry.library && entry.library.auto ? entry.library.savedAt : null;
    folders.get(folder).push({ name: file.replace(CITY_ENDING, ''), ext, index, newest });
  });
  return { folders, top };
}

// The rows of one folder as the window lists them: the folder above (in every folder but the
// top one), the folders in it, then its files, each group in the alphabet's order (a folder of
// autosaves: the newest first).
export function folderRows(folders, at) {
  const rows = [];
  if (at) {
    rows.push({ kind: 'up', text: '', icon: FILE_ICON.up });
  }
  const inside = [...folders.keys()]
    .filter((key) => key && key.split('/').slice(0, -1).join('/') === at)
    .sort((a, b) => a.localeCompare(b));
  for (const key of inside) {
    rows.push({ kind: 'folder', text: key.split('/').pop(), icon: FILE_ICON.folder, folder: key });
  }
  const files = [...(folders.get(at) || [])].sort((a, b) =>
    a.newest || b.newest ? (b.newest || 0) - (a.newest || 0) : a.name.localeCompare(b.name),
  );
  for (const file of files) {
    rows.push({
      kind: 'file',
      text: file.name,
      icon: FILE_ICON[file.ext] || FILE_ICON.sc3,
      index: file.index,
    });
  }
  return rows;
}

// A city's map as the window shows it: turned to stand on its corner in a box of 194, each pixel
// of the box taking the nearest tile's colour (fitted to the film: the map's top left corner is
// the diamond's right corner and its bottom left corner the top one).  `picture` is { w, h, px }
// with w equal to h.
export function mapDiamond(picture) {
  const size = picture.w;
  const out = new Uint32Array(LOAD_MAP * LOAD_MAP);
  const middle = (LOAD_MAP - 1) / 2;
  for (let y = 0; y < LOAD_MAP; y++) {
    for (let x = 0; x < LOAD_MAP; x++) {
      const across = (x - middle) / LOAD_MAP;
      const down = (y - middle) / LOAD_MAP;
      const u = Math.floor((across + down + 0.5) * size);
      const v = Math.floor((down - across + 0.5) * size);
      if (u >= 0 && v >= 0 && u < size && v < size) {
        out[y * LOAD_MAP + x] = picture.px[(size - 1 - u) * size + v];
      }
    }
  }
  return { w: LOAD_MAP, h: LOAD_MAP, px: out };
}

// The figures of a city's record as the window's five lines.
export function figureLines(art, figures) {
  const text = (number, value) => art.text(LOAD_TABLE, number).replace('%s', value);
  const [month, day] = monthAndDay(figures.day, figures.year);
  // the fonts draw '$' as the simoleon (tools.js gameMoney)
  const funds = (figures.funds < 0 ? '-$' : '$') + Math.abs(figures.funds).toLocaleString('en-US');
  return [
    text(LOAD_TEXT.population, figures.population.toLocaleString('en-US')),
    text(LOAD_TEXT.funds, funds),
    text(LOAD_TEXT.date, month + '/' + day + '/' + figures.year),
    art.text(LOAD_TABLE, LOAD_TEXT.mayorName) + ' ' + figures.mayor,
    art.text(LOAD_TABLE, LOAD_TEXT.cityName) + ' ' + figures.name,
  ];
}
