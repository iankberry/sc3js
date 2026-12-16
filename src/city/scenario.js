// A scenario's own records, read from its .SNR file: the city file every other city is, with a
// header, the script's routines, the colours of its ticker lines, a picture, a description and an
// author added (docs/systems/SCENARIO-NOTES.md, docs/formats/SCENARIO-FILES-NOTES.md).  Plain: it
// runs in a browser and in Node.
import { parseIni } from '../formats/settings.js';

// The entries a scenario adds, by type (and number where one type holds two).
export const SCENARIO_ENTRY = {
  header: 0xc3de4d66,
  routine: 0x23dfae8c,
  ticker: 0xa48461a3,
  picture: 0x19a6cea1,
  pictureNumber: 0x62b9da24,
  card: 0x26e732e0,
  author: 0x2026960b,
};

// The script's routines' class: the second of the three numbers the header's third line gives,
// and the one cmdSubRoutine and cmdRepeatRegular name before a routine's group.
export const ROUTINE_CLASS = 0x23dfae5f;

// The commands' names by number: SC3ScenarioLayer.ini in SYS.PAK, section
// CommandNameToIdMapping (the game's interpreter takes the numbers from it too: SCENARIO.DLL
// 0x1000b1f9).  Returns Map(number -> name without its "cmd"), empty where the file is missing.
export function readCommandNames(assets) {
  const names = new Map();
  const lines = assets && assets.ini ? assets.ini.get('sc3scenariolayer.ini') : null;
  const section = parseIni(lines || []).CommandNameToIdMapping;
  for (const [name, value] of section || []) {
    const number = parseInt(value, 10);
    if (!isNaN(number)) {
      names.set(number, name.replace(/^cmd/, ''));
    }
  }
  return names;
}

// The bytes of an entry as Windows-1252 text, a character a byte.
const entryText = (bytes) => {
  let text = '';
  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }
  return text;
};

// A whole number as the game's script reader takes it (sscanf "%d"): the leading digits of a word,
// so "2.5" is 2.
const scriptWhole = (word) => {
  const n = parseInt(word, 10);
  return isNaN(n) ? 0 : n;
};

// Reads one routine's text: "; Script Code", the number of commands, then each command as a line
// "time opcode count ;" and one line "isVar value" for each of its arguments.  Returns
// [{ time, op, args: [{ isVar, value }] }].
function parseRoutine(bytes) {
  const lines = entryText(bytes)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith(';'));
  const count = scriptWhole(lines[0]);
  const commands = [];
  let at = 1;
  while (at < lines.length && commands.length < count) {
    const words = lines[at++].replace(/;\s*$/, '').trim().split(/\s+/);
    const command = { time: scriptWhole(words[0]), op: scriptWhole(words[1]), args: [] };
    const argc = scriptWhole(words[2]);
    for (let k = 0; k < argc && at < lines.length; k++) {
      const [flag, value] = lines[at++].split(/\s+/);
      command.args.push({ isVar: scriptWhole(flag) !== 0, value: scriptWhole(value) });
    }
    commands.push(command);
  }
  return commands;
}

// Reads the scenario's ticker lines, which are SC3TickerData.INI's in shape with the table's
// number in decimal: "table , number = priority, red, green, blue, f5, f6, f7, clickable,
// repeats".  Returns Map(number -> { table, number, priority, colour, clickable, repeats }).
function parseTickerLines(bytes) {
  const lines = new Map();
  const hex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  for (const line of entryText(bytes).split(/\r?\n/)) {
    const match = line.match(/^\s*(-?\d+)\s*,\s*(\d+)\s*=\s*([-\d,\s]+)/);
    if (!match) {
      continue;
    }
    const f = match[3].split(',').map((n) => parseInt(n, 10));
    if (f.length < 9 || f.some(isNaN)) {
      continue;
    }
    const number = parseInt(match[2], 10);
    lines.set(number, {
      table: parseInt(match[1], 10) >>> 0,
      number,
      priority: f[0],
      colour: '#' + hex(f[1]) + hex(f[2]) + hex(f[3]),
      clickable: f[7] !== 0,
      repeats: f[8],
    });
  }
  return lines;
}

const bytesView = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

// The author's name: a length word and the letters.  The length runs past the entry's end in the
// shipped files ("Maxis" in an entry five bytes long), so the letters are read from the file, as
// the text tables' are (formats/text-table.js).
function authorOf(ixf, entry) {
  const bytes = ixf.bytes;
  const at = entry.offset;
  if (entry.length < 4) {
    return '';
  }
  const length = bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
  return entryText(bytes.subarray(at + 4, Math.min(bytes.length, at + 4 + length))).replace(
    /\0+$/,
    '',
  );
}

// Reads a scenario's records from its file (formats/ixf.js IXF), or null for a file that is no
// scenario.  Returns:
//   table       the number of the scenario's text table (an IXF file of Apps/Res/Text/<language>
//               whose entries have this type), its name string 1, its description 0
//   main        the group of the main routine
//   presenter   { id, adviser } the greeting's presenter: an adviser's number when `adviser`
//   routines    Map(group -> commands, parseRoutine)
//   ticker      the scenario's own ticker lines (parseTickerLines)
//   picture     the picture's bytes (a BMP) or null
//   card        the three words of the entry beside the picture: the text table and two figures
//               (1 to 9 and 1 to 5) whose meaning was not read
//   author      the author's name or ''
// The description the Load window shows is string 0 of the text table, the name string 1.
export function readScenario(ixf) {
  const header = ixf.entries.find((entry) => entry.type === SCENARIO_ENTRY.header);
  if (!header) {
    return null;
  }
  const lines = entryText(ixf.get(header))
    .split(/\r?\n/)
    .map((line) => line.trim());
  // "SNR", the source city's path, "class type main", "table 1", "presenter flag", "table"
  const numbers = (line) => (line || '').split(/\s+/).map(scriptWhole);
  const [, , main] = numbers(lines[2]);
  const [table] = numbers(lines[3]);
  const [presenter, adviser] = numbers(lines[4]);
  const scenario = {
    table: table >>> 0,
    source: lines[1] || '',
    main,
    presenter: { id: presenter >>> 0, adviser: adviser === 1 },
    routines: new Map(),
    ticker: new Map(),
    picture: null,
    card: null,
    author: '',
  };
  for (const entry of ixf.entries) {
    const bytes = ixf.get(entry);
    if (entry.type === SCENARIO_ENTRY.routine) {
      scenario.routines.set(entry.group, parseRoutine(bytes));
    } else if (entry.type === SCENARIO_ENTRY.ticker) {
      scenario.ticker = parseTickerLines(bytes);
    } else if (
      entry.type === SCENARIO_ENTRY.picture &&
      entry.number === SCENARIO_ENTRY.pictureNumber
    ) {
      scenario.picture = bytes;
    } else if (entry.type === SCENARIO_ENTRY.picture && entry.number === SCENARIO_ENTRY.card) {
      // three words: the text table again and two figures whose meaning was not read
      const word = (k) => (bytes.length >= k * 4 + 4 ? bytesView(bytes).getUint32(k * 4, true) : 0);
      scenario.card = [word(0), word(1), word(2)];
    } else if (entry.number === SCENARIO_ENTRY.author && !scenario.author) {
      scenario.author = authorOf(ixf, entry);
    }
  }
  return scenario;
}
