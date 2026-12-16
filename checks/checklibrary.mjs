// The library of cities kept in the browser, without a browser (game/files/library-layout.js,
// formats/city-preview.js, app/save-file.js's record; docs/ui/CITY-LIBRARY-NOTES.md).
//  1. The rules.  An autosave's row says the time it was written (the day and month before it
//     when not today, the year when not this year); "ago" in words; five autosaves kept, the
//     oldest written over but never the one the open city came from; one due after three of the
//     city's months or five minutes with a change, never within a minute, at once when the page
//     is put away, never without a change; the newest autosave offered unless its city was saved
//     after it; names that are empty or hold a character no file name may are refused; a file
//     brought in keeps its name, numbered where a saved city has it; the settings window's Saved
//     cities page says a city's size, when it was saved and its record's figures; the zip of
//     every saved city reads back and is named by the day.
//  2. The folders.  Cities of the library are listed under Cities in a folder of their own,
//     autosaves in a folder inside it, the newest first; a city taken out is not listed.
//  3. The record.  The day of the year and the month and day turn into each other for every day
//     of four years (one a leap year, one not as 1900 was); a record written anew for every city
//     of the folder reads back with the figures written and the same map, and the city's file
//     with it reads as before everywhere else.
//  4. The window.  Our row of buttons stands below every control of the game's window as
//     measured, which is 40 taller for it, its buttons apart; the Save As texts are in the game's tables; the
//     Preferences' autosave tick stands in the General Options box, clear of the game's two.
// usage: node checks/checklibrary.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import {
  PREVIEW_ENTRY,
  dayOfYear,
  monthAndDay,
  readPreview,
  writePreview,
} from '../src/formats/city-preview.js';
import { parseFont, textWidth } from '../src/formats/fbf.js';
import { makeZip, zipCrc32 } from '../src/formats/zip.js';
import { IXF } from '../src/formats/ixf.js';
import { parseTextTable } from '../src/formats/text-table.js';
import {
  AUTOSAVE_SLOTS,
  LIBRARY_FOLDER,
  LIBRARY_WORDS,
  agoWords,
  cityLine,
  zipName,
  autosaveDue,
  autosaveSlot,
  autosaveToOffer,
  autosavesOver,
  freeName,
  libraryPath,
  nameFault,
  rowLabel,
  splitFileName,
  bytesWords,
  whenWords,
} from '../src/game/files/library-layout.js';
import {
  LOAD_AT,
  LOAD_BEYOND,
  OTHER_FILE_WORDS,
  SAVE_TABLE,
  SAVE_TEXT,
  cityFolders,
  folderRows,
} from '../src/game/files/load-layout.js';
import { AUTOSAVE_WORDS, PREFS_AT, PREFS_OURS } from '../src/game/settings/preferences-layout.js';
import { checker } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);

// ----- 1. the rules -----
const at = (y, m, d, h, min) => new Date(y, m - 1, d, h, min).getTime();
const today = at(2026, 12, 5, 16, 0);
check(
  whenWords(at(2026, 12, 5, 15, 4), today) === '3:04 PM' &&
    whenWords(at(2026, 12, 5, 0, 30), today) === '12:30 AM' &&
    whenWords(at(2026, 12, 4, 12, 0), today) === 'Dec 4 12:00 PM' &&
    whenWords(at(2025, 1, 2, 9, 15), today) === 'Jan 2 2025 9:15 AM',
  'an autosave says when: the time, the day before it when not today, the year when not this year',
  [whenWords(at(2026, 12, 4, 12, 0), today), whenWords(at(2025, 1, 2, 9, 15), today)],
);
check(
  rowLabel({ name: 'Raxville', auto: true, savedAt: at(2026, 12, 5, 15, 4) }, today) ===
    'Raxville, 3:04 PM' && rowLabel({ name: 'Raxville', auto: false }, today) === 'Raxville',
  'an autosave’s row is its name and when; a saved city’s its name',
);
check(
  agoWords(today - 10000, today) === 'just now' &&
    agoWords(today - 60000, today) === '1 minute ago' &&
    agoWords(today - 25 * 60000, today) === '25 minutes ago' &&
    agoWords(today - 3 * 3600000, today) === '3 hours ago' &&
    agoWords(today - 4 * 86400000, today) === '4 days ago',
  '“ago” in words',
);
check(
  bytesWords(640) === '640 bytes' &&
    bytesWords(1024) === '1 KB' &&
    bytesWords(312 * 1024 + 300) === '312 KB' &&
    bytesWords(1.4 * 1024 * 1024) === '1.4 MB' &&
    bytesWords(452 * 1024 * 1024) === '452 MB' &&
    bytesWords(2.25 * 1024 ** 3) === '2.25 GB',
  'a size in words',
  [bytesWords(312 * 1024 + 300), bytesWords(1.4 * 1024 * 1024), bytesWords(2.25 * 1024 ** 3)],
);
const keptCity = {
  name: 'Raxville',
  savedAt: at(2026, 12, 4, 12, 0),
  figures: { population: 12345, funds: 52000, day: 1, year: 1923, mayor: '', name: 'Raxville' },
  size: 312 * 1024,
};
check(
  cityLine(keptCity, today) ===
    'saved Dec 4 12:00 PM · 1923 · population 12,345 · §52,000 · 312 KB' &&
    cityLine({ ...keptCity, figures: null, size: 0 }, today) === 'saved Dec 4 12:00 PM',
  'a saved city’s line: when, its year, population and funds, its size',
  cityLine(keptCity, today),
);
check(
  zipName(today) === 'SC3JS cities 2026-12-05.zip',
  'the zip of every saved city is named by the day',
  zipName(today),
);
{
  // a zip of two cities read back: each file's header, name, bytes and CRC, and the directory
  const first = new Uint8Array(5000).map((_, i) => (i * 31) & 0xff);
  const second = new TextEncoder().encode('Ciudad “2”');
  const zip = makeZip([
    { name: 'Raxville.sc3', bytes: first, at: today },
    { name: 'Café.sc3', bytes: second, at: today },
  ]);
  const view = new DataView(zip.buffer);
  const end = zip.length - 22;
  const read = [];
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const size = view.getUint32(local + 18, true);
    const start = local + 30 + view.getUint16(local + 26, true);
    read.push({
      name: new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength)),
      crc: view.getUint32(at + 16, true) === zipCrc32(zip.subarray(start, start + size)),
      bytes: zip.subarray(start, start + size),
      utf8: (view.getUint16(at + 8, true) & 0x800) !== 0,
    });
    at += 46 + nameLength;
  }
  check(
    view.getUint32(end, true) === 0x06054b50 &&
      read.map((one) => one.name).join() === 'Raxville.sc3,Café.sc3' &&
      read.every((one) => one.crc && one.utf8) &&
      read[0].bytes.every((b, i) => b === first[i]) &&
      read[1].bytes.length === second.length &&
      zipCrc32(new TextEncoder().encode('123456789')) === 0xcbf43926,
    'a zip of cities reads back: names in UTF-8, bytes stored as they are, CRCs right',
    read.map((one) => [one.name, one.crc]),
  );
}
const autos = (n) =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, auto: true, savedAt: 1000 + i * 10 }));
const five = autos(AUTOSAVE_SLOTS);
check(
  AUTOSAVE_SLOTS === 5 &&
    autosaveSlot(autos(4)) === null &&
    autosaveSlot(five) === 1 &&
    autosaveSlot(five, 1) === 2 &&
    autosaveSlot([...five, { id: 9, auto: false, savedAt: 1 }]) === 1,
  'five autosaves kept: a new one while fewer, then over the oldest, never the open city’s own',
);
check(
  String(autosavesOver(autos(7))) === '2,1' && autosavesOver(five).length === 0,
  'autosaves beyond five (the oldest) are taken out',
  autosavesOver(autos(7)),
);
const last = { at: 0, month: 100 };
const due = (dt, months, changed = true, hidden = false) =>
  autosaveDue(last, { at: dt, month: 100 + months, changed }, hidden);
check(
  !due(30000, 12) &&
    due(61000, 3) &&
    !due(61000, 2) &&
    due(5 * 60000, 0) &&
    !due(5 * 60000, 12, false) &&
    due(1000, 0, true, true) &&
    !due(1000, 0, false, true),
  'an autosave is due after three months or five minutes with a change, never within a minute, at once when hidden, never without a change',
);
const saved = (id, name, savedAt) => ({ id, name, auto: false, savedAt });
const auto = (id, name, savedAt, from = null) => ({ id, name, auto: true, savedAt, from });
check(
  autosaveToOffer([]) === null &&
    autosaveToOffer([saved(1, 'Rax', 10), auto(2, 'Rax', 20, 1)]).id === 2 &&
    autosaveToOffer([saved(1, 'Rax', 30), auto(2, 'Rax', 20, 1)]) === null &&
    autosaveToOffer([saved(1, 'Renamed', 30), auto(2, 'Rax', 20, 1)]) === null &&
    autosaveToOffer([saved(1, 'Other', 30), auto(2, 'Rax', 20), auto(3, 'Rax', 25)]).id === 3,
  'the newest autosave is offered unless its city was saved after it',
);
check(
  nameFault('') === 'empty' &&
    nameFault('  ') === 'empty' &&
    nameFault('a/b') === 'invalid' &&
    nameFault('what?') === 'invalid' &&
    nameFault('x'.repeat(65)) === 'invalid' &&
    nameFault('Raxville (edited) 2') === '',
  'names that are empty, too long or hold a character no file name may are refused',
);
const kept = [saved(1, 'Raxville', 1), saved(2, 'raxville (2)', 2), auto(3, 'Seoul', 3)];
check(
  freeName('Raxville', kept) === 'Raxville (3)' &&
    freeName('Seoul', kept) === 'Seoul' &&
    JSON.stringify(splitFileName('Raxville (edited).sc3')) ===
      '{"name":"Raxville (edited)","ending":"sc3"}' &&
    splitFileName('Berlin.SCT').ending === 'sct',
  'a file brought in keeps its name and ending, numbered where a saved city has the name',
  [freeName('Raxville', kept), splitFileName('Berlin.SCT')],
);

// ----- 2. the folders -----
const cities = [
  { path: 'game/Cities/Farmsville.sc3' },
  { path: 'game/Cities/StarterTowns/Town.st3' },
];
const library = [
  { id: 1, name: 'My Town', ending: 'sc3', auto: false, savedAt: 5 },
  { id: 2, name: 'My Town', ending: 'sc3', auto: true, savedAt: at(2026, 12, 5, 9, 0) },
  { id: 3, name: 'My Town', ending: 'sc3', auto: true, savedAt: at(2026, 12, 5, 11, 0) },
  { id: 4, name: 'Gone', ending: 'sc3', auto: false, savedAt: 6 },
];
for (const city of library) {
  cities.push({
    path: libraryPath(city, rowLabel(city, today)),
    library: city,
    gone: city.id === 4,
  });
}
const { folders } = cityFolders(cities);
const top = folderRows(folders, '').map((row) => row.text);
const inLibrary = folderRows(folders, LIBRARY_FOLDER).map((row) => row.text);
const inAutos = folderRows(folders, LIBRARY_FOLDER + '/Autosaves').map((row) => row.text);
check(
  top.join() === 'Saved in Browser,StarterTowns,Farmsville' &&
    inLibrary.join() === ',Autosaves,My Town' &&
    inAutos.join() === ',My Town, 11:00 AM,My Town, 9:00 AM',
  'the library is a folder under Cities, its autosaves a folder inside it, the newest first; a city taken out is not listed',
  [top, inLibrary, inAutos],
);

// ----- 3. the record -----
const wrongDays = [];
for (const year of [1900, 1999, 2000, 2067]) {
  const length = year % 4 === 0 && year !== 1900 ? 366 : 365;
  for (let day = 1; day <= length; day++) {
    const [m, d] = monthAndDay(day, year);
    if (dayOfYear(m, d, year) !== day) {
      wrongDays.push([year, day, m, d]);
    }
  }
}
check(
  wrongDays.length === 0,
  'the day of the year and the month and day turn into each other',
  wrongDays.slice(0, 5),
);
const citiesDir = path.join(root, 'Cities');
const files = fs.existsSync(citiesDir)
  ? fs.readdirSync(citiesDir).filter((name) => /\.sc3$/i.test(name))
  : [];
const wrongRecords = [];
let written = 0;
for (const name of files) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(citiesDir, name)));
  const before = readPreview(bytes);
  if (!before || !before.figures) {
    continue;
  }
  const city = new City(bytes);
  const old = new IXF(bytes);
  const entry = old.entries.find((one) => one.type === PREVIEW_ENTRY);
  const record = old.get(entry);
  // the old record's picture after the names, as it was
  const view = new DataView(record.buffer, record.byteOffset, record.byteLength);
  const mayorEnd = 40 + view.getUint32(36, true);
  const pictureAt = mayorEnd + 4 + view.getUint32(mayorEnd, true);
  const figures = {
    population: 123456,
    funds: -4321,
    day: 200,
    year: 2101,
    mayor: before.figures.mayor + ' Jr',
    name: before.figures.name,
  };
  const out = city.toFile({
    preview: writePreview(record.subarray(0, 16), figures, record.subarray(pictureAt)),
  });
  const after = readPreview(out);
  const plain = new IXF(city.toFile());
  const rewritten = new IXF(out);
  const othersSame = plain.entries.every((one, i) => {
    if (one.type === PREVIEW_ENTRY) {
      return true;
    }
    const a = plain.get(one);
    const b = rewritten.get(rewritten.entries[i]);
    return a.length === b.length && a.every((v, k) => v === b[k]);
  });
  const samePicture =
    after.picture &&
    before.picture &&
    after.picture.w === before.picture.w &&
    after.picture.px.every((v, k) => v === before.picture.px[k]);
  if (JSON.stringify(after.figures) !== JSON.stringify(figures) || !samePicture || !othersSame) {
    wrongRecords.push([name, after.figures, samePicture, othersSame]);
  }
  written++;
}
check(
  written >= 10 && wrongRecords.length === 0,
  'a record written anew for each of the folder’s ' +
    written +
    ' cities reads back with its figures and map, the rest of the file as it was',
  wrongRecords,
);

// ----- 4. the window -----
const row = [...LOAD_BEYOND.row, 1, 33];
// the lowest of the game's own controls (and our Open Other File beside them): the tick, the
// Show City Stats box, the button
const lowest = Math.max(LOAD_AT.ok[1] + 25, LOAD_AT.stats[1] + 15, LOAD_AT.other[1] + 33);
check(
  row[1] >= lowest + 4 && row[1] + row[3] <= LOAD_BEYOND.h - 8 && LOAD_BEYOND.h - LOAD_AT.h === 40,
  'our row of buttons stands below every control of the game’s window, which is 40 taller for it',
  [row, lowest, LOAD_BEYOND],
);
const textDir = path.join(root, 'Apps/Res/Text/ENGLISH');
const haveText = fs.existsSync(path.join(textDir, 'MAIN9.FBF'));
if (haveText) {
  const title = parseFont(new Uint8Array(fs.readFileSync(path.join(textDir, 'TITLE9.FBF'))));
  const main = parseFont(new Uint8Array(fs.readFileSync(path.join(textDir, 'MAIN9.FBF'))));
  // a pill is its words and 25 wide, at least 54 (gameui/controls.js)
  const pill = (words) => Math.max(54, textWidth(title, words) + 25);
  const exportEnd = LOAD_BEYOND.row[0] + pill(LIBRARY_WORDS.export);
  const deleteEnd = exportEnd + LOAD_BEYOND.gap + pill(LIBRARY_WORDS.delete);
  check(
    deleteEnd <= LOAD_AT.w - 8 &&
      LOAD_AT.other[0] + pill(OTHER_FILE_WORDS) < LOAD_AT.ok[0] &&
      LOAD_AT.other[0] + pill(LIBRARY_WORDS.exportOpen) < LOAD_AT.ok[0],
    'Export and Delete fit side by side; Open Other File and Export to File end left of the tick',
    [exportEnd, deleteEnd, LOAD_AT.w],
  );
  const table = (name) =>
    parseTextTable(new Uint8Array(fs.readFileSync(path.join(textDir, name + '.IXF'))));
  const windowWords = table('SC3StringsWindow');
  const messageWords = table('SC3StringsMessage');
  const missing = Object.entries(SAVE_TEXT).filter(([key, n]) =>
    key === 'title' ? !windowWords.get(n) : !messageWords.get(n),
  );
  check(
    SAVE_TABLE === 'sc3stringsmessage' &&
      missing.length === 0 &&
      messageWords.get(SAVE_TEXT.invalid).includes('%s'),
    'the Save As window’s title and its questions are the game’s texts',
    missing,
  );
  const [gx, gy, gw, gh] = PREFS_AT.lavender[2];
  const [ax, ay] = PREFS_OURS.autosave;
  const gameTicks = PREFS_AT.ticks.filter(([, , , y]) => y >= gy && y < gy + gh);
  const words = (key) => windowWords.get({ tips: 0x293, disasters: 0x21f }[key]) || '';
  const widest = Math.max(...gameTicks.map(([, key, x]) => x + 18 + textWidth(main, words(key))));
  check(
    ax > widest &&
      ax + 18 + textWidth(main, AUTOSAVE_WORDS) <= gx + gw - 4 &&
      ay >= gy &&
      ay + 15 <= gy + gh,
    'the Preferences’ autosave tick stands in the General Options box, right of the game’s two',
    [ax, widest, textWidth(main, AUTOSAVE_WORDS)],
  );
} else {
  console.log('SKIP the window’s words (no text folder in ' + textDir + ')');
}

console.log(failures ? failures + ' FAILED' : 'all passed');
process.exit(failures ? 1 : 0);
