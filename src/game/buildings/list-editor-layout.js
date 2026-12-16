// Where things go in the game's Building List Editor (Customize Your City), which the Edit List
// buttons of the Building Replacement Manager and the Building Replacement window open, and the
// rules of its two lists.  Read from SIMUI.DLL: the places from 0x10027b24, the window's parts
// from 0x1002ae96, the lists from 0x1002a5f9 (Active List) and 0x1002933f (Look in), Add from
// 0x10028673, Remove from 0x10028b15, the tick from 0x1002a7dc.  docs/systems/CUSTOMIZE-NOTES.md
// says what was read and what is an estimate.  Nothing here touches the page.

// The window's texts (SEStringsUI), by their numbers.
export const EDITOR_TEXT = {
  title: 0x13b,
  active: 0x13c,
  lookIn: 0x13d,
  remove: 0x13e,
  add: 0x13f,
  size: 0x133,
};

// Its questions, the Building Architect's own (BAMBEStringsMain, group 0x9a0884ad): each a title
// and its words.  Add asks before it puts a building in place of one of the same name
// (0x10028673), Remove before it takes one off (0x10028b15), both Yes or No; the tick before it
// changes the list, OK or Cancel (0x1002a7dc).
export const QUESTION_TABLE = 'bambestringsmain';

export const EDITOR_QUESTION = {
  sameTitle: 0xd,
  same: 0xe,
  removeTitle: 0x22,
  remove: 0x23,
  changeTitle: 0xf,
  change: 0x25,
};

// The window, in its own pixels; rectangles are [x, y, w, h] (the code's are corners, the right
// and bottom outside).  The code does not give the window's size: it is the tick's place, 0x1d1
// across and 0x134 down, with the room the game's other windows leave beside and under theirs
// (6 right of the tick, 4 under the plate it stands on), an estimate that fits a screenshot.
export const EDITOR_AT = {
  w: 0x1d1 + 42 + 6,
  h: 0x155 + 4,
  // the plate the tick stands on: as tall as the tick and 2 more, its bottom at 0x155 (the code
  // puts it at 0x155 less that)
  foot: 32 + 2,
  // "Active List" and its list
  activeLabel: [0x14, 0x28, 200 - 0x14, 0x37 - 0x28],
  active: [0x14, 0x3c, 200 - 0x14, 0xff - 0x3c],
  // the chosen building's picture, 100 x 100 at (0xd2, 0x3d), in a frame a pixel bigger all round
  picture: { x: 0xd2, y: 0x3d, w: 100, h: 100 },
  frame: [0xd1, 0x3c, 0x66, 0x66],
  // "Size: 3x3", in the middle of a line 100 wide at (0xd2, 0xa8)
  size: [0xd2, 0xa8, 100],
  // Add, the arrow pointing at the Active List (SYS.IXF 0xfa3a81ca, four states of 80 x 54)
  add: { x: 0xda, y: 0xc1, number: 0xfa3a81ca, w: 80, h: 54 },
  // Remove, 0x78 wide, in the middle under the Active List ((0xb4 - its width) / 2 + 0x14 across)
  removeW: 0x78,
  removeMiddle: [0x14, 0xb4],
  removeY: 0x108,
  // "Look in", the folders above it and the folder's files
  lookInLabel: [0x140, 0x28, 500 - 0x140, 0x37 - 0x28],
  folders: [0x140, 0x3c, 500 - 0x140],
  files: [0x140, 0x5a, 500 - 0x140, 0x129 - 0x5a],
  // the tick
  tick: [0x1d1, 0x134],
  // beyond the game: our Open Other File, under the Look in list and left of the tick, as the
  // Load City window's is (a place of ours; the game browses the computer's folders instead)
  other: [0x140, 0x135],
};

// The endings the computer's file window offers for Open Other File: the Building Architect's
// building files.
export const OTHER_BUILDING_ACCEPT = '.bld';

// The small pictures of the Look in list, characters of its font as the Load City window's are:
// a folder, the folder above, a building file (0x1002933f: 6, 0xc, 0x12).
export const EDITOR_ICON = { folder: 6, up: 12, building: 0x12 };

// A building put on the list and not yet drawn is listed with this in front of its name
// (0x10028673, the text at 0x100be4f4).
export const ADDED_MARK = '+ ';

// The size of a lot in words, after the window's "Size:" (0x10028dba: " %dx%d").
export const sizeWords = (label, lot) => label + ' ' + lot + 'x' + lot;

// The order the lists keep: the names compared byte by byte (0x1000c92d, 0x1000cafe), as the
// game's strings compare.
export function nameLess(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = a.charCodeAt(i) - b.charCodeAt(i);
    if (d) {
      return d < 0;
    }
  }
  return a.length < b.length;
}

// The Active List as the window opens: every user-made building on the list, by name (0x1002a5f9
// puts each before the first whose name is greater).  Each row is { number, name, lot, one },
// `one` the building as the asset library has it.
export function activeEntries(userBuildings) {
  const out = [];
  for (const one of userBuildings.values()) {
    const row = { number: one.number, name: one.name, lot: one.lot, one, added: false };
    const at = out.findIndex((other) => nameLess(row.name, other.name));
    out.splice(at < 0 ? out.length : at, 0, row);
  }
  return out;
}

// Where Add puts a building of this name (0x10028673): the first row of the same name, which it
// asks to replace, or else before the first row whose name is greater.  Returns { index, same }.
export function addPlace(rows, name) {
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].name === name) {
      return { index: i, same: true };
    }
    if (nameLess(name, rows[i].name)) {
      return { index: i, same: false };
    }
  }
  return { index: rows.length, same: false };
}

// A row's words in the Active List.
export const activeWords = (row) => (row.added ? ADDED_MARK : '') + row.name;

// The Look in list: the building files of the folder, by name with the case aside (the order the
// folder gives them in Windows), each { path, name } with its name the file's less ".bld".
export function buildingFileRows(files) {
  return files
    .map((file) => {
      const last = file.path.replace(/\\/g, '/').split('/').pop();
      return { path: file.path, name: last.replace(/\.bld$/i, ''), file };
    })
    .sort((a, b) => {
      const x = a.name.toUpperCase();
      const y = b.name.toUpperCase();
      return x < y ? -1 : x > y ? 1 : 0;
    });
}

// What the tick changes on the kept list ({ added: [{ path, number }], removed: [number] },
// app/building-list.js): `taken` the numbers of buildings taken off, `put` the buildings put on
// ({ path, number }), `batNumbers` the numbers BAT.DAT has.  A building taken off leaves `added`
// if it was put on from a file before, and BAT.DAT's building of its number goes into `removed`;
// a building put on takes the place of any of its number in `added`.  Returns the new list.
export function changedList(kept, taken, put, batNumbers) {
  let added = kept.added.slice();
  const removed = new Set(kept.removed);
  for (const number of taken) {
    added = added.filter((one) => one.number !== number);
    if (batNumbers.has(number)) {
      removed.add(number);
    }
  }
  for (const one of put) {
    added = added.filter((other) => other.number !== one.number);
    added.push({ path: one.path, number: one.number });
  }
  return { added, removed: [...removed] };
}
