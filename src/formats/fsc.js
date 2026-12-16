// The game's ambience scripts (.fsc files under Sound/Sfx/ZONES): text, one grid of sound cells
// to a file, which the sound engine's script player walks through to make a background of many
// small sounds (AUDIO.DLL, the loader at 0x1000ea5e; docs/sound/SOUND-FORMATS-NOTES.md).
//
// A file opens with "version 7" (or 6, whose cells lack the stereo column), then a line of
// numbers for the whole grid, then one line for each cell, row by row and within a row column by
// column.  Lines starting with # are the game's own headings.  A cell whose file is NONE is
// empty.  After a cell's file come the cells it may not play with, each written "(column,row)".
import { soundPath } from './audio-table.js';

// The numbers of a grid's line, in the order the file writes them.
const GRID_FIELDS = [
  // how loud the whole grid is, 0 to 1024
  'volume',
  // never other than 0; it turns on a way of choosing cells the game's files do not use
  'priority',
  // the fewest and most cells playing at once (before the density scales them)
  'fewest',
  'most',
  'rows',
  'columns',
  // beats a minute, and beats a bar
  'tempo',
  'beatsPerBar',
  // how many columns and rows each way from the chosen one the player may pick from
  'spanColumns',
  'spanRows',
  // where the player starts, in thousandths of the columns and rows (garbage in version 6 files)
  'startColumn',
  'startRow',
  // more cells playing at once the further right and further down the player is
  'moreByColumn',
  'moreByRow',
];

// The numbers of a cell's line before its file.  `stereo` is there in version 7 only.
const CELL_FIELDS = [
  'volume',
  // whether the volume is shaken (used only by a fade in, which no cell has)
  'randomVolume',
  // left to right and front to back, 0 to 1024 with 512 the middle (every cell has 512)
  'leftRight',
  'frontBack',
  // whether the sound is put at a place picked by a coin: in front, behind, left or right
  'randomPlace',
  'fadeIn',
  'fadeOut',
  'delay',
  'randomDelay',
  // how many beats a looping cell counts before it may stop, and whether it loops
  'loopBeats',
  'looping',
  'quantise',
  // how likely the cell is to be picked, 0 to 20; 20 is always when free
  'chance',
  // the lowest and highest pitch it is played at, in semitones from its own
  'pitchLow',
  'pitchHigh',
  'fast',
  // a group: no two cells of the same group (other than 0) play at once
  'group',
  'stereo',
];

// the most rows and columns the game's player holds (its cells are kept 64 to a row)
const GRID_MOST = 64;

// The highest chance a cell may have; the game puts a higher one down to this.
const CHANCE_MOST = 20;

// A script as { version, ...GRID_FIELDS, cells } where cells[row * columns + column] is a cell
// ({ ...CELL_FIELDS, file, exclusions: [[column, row], ...] }) or null.  `file` is the path from
// the Sound folder as the table's files are written (sound path of `folder` + the cell's name).
export function parseFsc(text, folder = '') {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
  const versionLine = /^version\s+(\d+)/i.exec(lines[0] || '');
  if (!versionLine) {
    throw new Error('not an ambience script: no version line');
  }
  const version = +versionLine[1];
  const numbers = lines[1].split(/\s+/).map(Number);
  const script = { version };
  GRID_FIELDS.forEach((name, i) => {
    script[name] = numbers[i] | 0;
  });
  script.rows = Math.max(1, Math.min(GRID_MOST, script.rows));
  script.columns = Math.max(1, Math.min(GRID_MOST, script.columns));
  const fields = version >= 7 ? CELL_FIELDS : CELL_FIELDS.filter((name) => name !== 'stereo');
  const base = folder ? soundPath(folder).replace(/\/?$/, '/') : '';
  script.cells = [];
  for (let i = 0; i < script.rows * script.columns; i++) {
    const line = lines[2 + i];
    const values = line ? line.split(/\s+/) : [];
    const name = values[fields.length];
    if (!name || name.toUpperCase() === 'NONE') {
      script.cells.push(null);
      continue;
    }
    const cell = { stereo: 0 };
    fields.forEach((field, k) => {
      cell[field] = +values[k] | 0;
    });
    cell.chance = Math.max(0, Math.min(CHANCE_MOST, cell.chance));
    cell.file = base + soundPath(name);
    cell.exclusions = [];
    for (const word of values.slice(fields.length + 1)) {
      const pair = /^\((-?\d+),(-?\d+)\)$/.exec(word);
      if (pair) {
        cell.exclusions.push([+pair[1], +pair[2]]);
      }
    }
    script.cells.push(cell);
  }
  return script;
}
