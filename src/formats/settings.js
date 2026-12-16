// The game's settings files, which are text: the .PAK archive they sit in (Apps/Sys/SYS.PAK), ini
// sections, the price list, the building states and the building families.
import { IXF, isIXF } from './ixf.js';

// Apps/Sys/SYS.PAK holds the game's settings files: u32 count, then for each file u32 name length,
// name, u32 offset.  A file runs to the next file's offset.  Each file is u32 line count, then u32
// length + text for every line.
export function parsePak(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(0, true);
  const files = [];
  const out = new Map();
  let at = 4;
  for (let i = 0; i < count; i++) {
    const length = view.getUint32(at, true);
    at += 4;
    let name = '';
    for (let k = 0; k < length; k++) {
      name += String.fromCharCode(bytes[at + k]);
    }
    at += length;
    files.push([name, view.getUint32(at, true)]);
    at += 4;
  }
  files.forEach(([name, start], i) => {
    const end = i + 1 < count ? files[i + 1][1] : bytes.length;
    const lines = [];
    let at = start + 4;
    for (let left = view.getUint32(start, true); left > 0 && at + 4 <= end; left--) {
      const length = view.getUint32(at, true);
      at += 4;
      let text = '';
      for (let k = 0; k < length && at + k < end; k++) {
        text += String.fromCharCode(bytes[at + k]);
      }
      at += length;
      lines.push(text);
    }
    out.set(name.split(/[\\/]/).pop().toLowerCase(), lines);
  });
  return out;
}

// SC3BudgetLayer.ini ("SimCity 3000 Costly Business"): what things cost.
// [SpecialCosts] has zoning, dezoning and demolition by name; [BuildingPlacementCosts] has a price
// for each kind of building or network piece, keyed by the kind number an occupant carries in
// property 0x65.
export function parseCosts(lines) {
  const special = {};
  const place = new Map();
  let section = '';
  for (const line of lines) {
    const heading = line.match(/^\s*\[(.+?)\]/);
    if (heading) {
      section = heading[1];
      continue;
    }
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(-?\d+)/);
    if (!match) {
      continue;
    }
    if (section === 'SpecialCosts') {
      special[match[1]] = +match[2];
    } else if (section === 'BuildingPlacementCosts') {
      place.set(+match[1], +match[2]);
    }
  }
  return { special, place };
}

// One section's lines whole, as [key, value] pairs: some files use ';' between the entries of a
// list, which parseIni takes for the start of a remark.  A value ends at the first space.
export function wholeSection(lines, section) {
  const out = [];
  let inside = false;
  for (const line of lines || []) {
    const heading = line.match(/^\s*\[(.+?)\]/);
    if (heading) {
      inside = heading[1] === section;
      continue;
    }
    const match = inside && line.match(/^\s*([^=;\s][^=]*?)\s*=\s*(\S+)/);
    if (match) {
      out.push([match[1], match[2]]);
    }
  }
  return out;
}

// One section's lines as [key, text] pairs with everything after the '=' kept, remarks and all:
// the game hands the whole of it to whatever reads the line, and gameNumber shows why that matters.
export function rawSection(lines, section) {
  const out = [];
  let inside = false;
  for (const line of lines || []) {
    const heading = line.match(/^\s*\[(.+?)\]/);
    if (heading) {
      inside = heading[1] === section;
      continue;
    }
    const match = inside && line.match(/^\s*([^=;\s][^=]*?)\s*=(.*)$/);
    if (match) {
      out.push([match[1], match[2]]);
    }
  }
  return out;
}

// A number as the game reads one out of a settings line (SIMRCI.DLL 0x1003b5ce): text that starts
// 0x is hexadecimal, and so is any text with one of the letters a to f in it, in either case,
// anywhere; everything else is decimal.  The reading stops at the first character that is not a
// digit of that base.  A remark left on the end of a line is part of the text, so the last number
// of "5001:0:18   Low density" is read as 0x18, 24, while "3001:0:22" with nothing after it is 22.
export function gameNumber(text) {
  const t = String(text === undefined ? '' : text);
  const hex = /^\s*[+-]?0x/i.test(t) || /[a-f]/i.test(t);
  const match = hex ? t.match(/^\s*([+-]?)(?:0x)?([0-9a-f]+)/i) : t.match(/^\s*([+-]?)([0-9]+)/);
  if (!match) {
    return 0;
  }
  const n = parseInt(match[2], hex ? 16 : 10);
  return match[1] === '-' ? -n : n;
}

// A settings file as { section: Map(key -> value text) }; text after a ';' or a tab is a remark.
// Keys keep their spelling.
export function parseIni(lines) {
  const out = {};
  let section = null;
  for (const line of lines || []) {
    const heading = line.match(/^\s*\[(.+?)\]/);
    if (heading) {
      section = out[heading[1]] || (out[heading[1]] = new Map());
      continue;
    }
    const match = line.match(/^\s*([^=;\s][^=]*?)\s*=\s*(.*)$/);
    if (!match || !section) {
      continue;
    }
    section.set(match[1], match[2].split(/\s*;|\t/)[0].trim());
  }
  return out;
}

// SC3BuildingLayer.ini [DefaultBuildingData]: "<state>:<lot
// side>:<kind>=<class>:<type>:<occupant>+..." names the occupants that stand in for a building in
// that state.  A line ending :F is the stand-in for a filler (kept under
// "<state>:<side>:<kind>:F") and one ending :G for a filler with garbage lying on its tile (kept
// under "...:G": SIMGEOM.DLL 0x1000463b reads the letter, and G sets both marks); a later line for
// the same key adds to the choices.
export function parseStates(lines) {
  const out = new Map();
  const section = parseIni(lines).DefaultBuildingData;
  if (!section) {
    return out;
  }
  for (const line of lines) {
    const match = line.match(/^\s*(\d+):(\d+):(\d+)(:[FG])?\s*=\s*([^;]+)/);
    if (!match) {
      continue;
    }
    const ids = match[5]
      .trim()
      .split('+')
      .map((part) => +part.trim().split(':')[2])
      .filter((id) => id > 0);
    const key = match[1] + ':' + match[2] + ':' + match[3] + (match[4] || '');
    out.set(key, (out.get(key) || []).concat(ids));
  }
  return out;
}

// Apps/Res/BUILDFAM.IXF: the building families the game's zone developers build from, one short
// text for each: "LandUse: <kind>", then a "Key: <type>,<class>,<occupant>,<weight>" line for every
// building and every filler (lawn, yard, parking lot) in the family.  Returns Map(family number ->
// { id, use, name, members: [{ id, weight }] }).
export function parseFamilies(bytes) {
  const out = new Map();
  if (!isIXF(bytes)) {
    return out;
  }
  const file = new IXF(bytes);
  for (const entry of file.entries) {
    const data = file.get(entry);
    let text = '';
    for (let i = 0; i < data.length; i++) {
      text += String.fromCharCode(data[i]);
    }
    if (!text.startsWith('TXT!')) {
      continue;
    }
    const use = text.match(/LandUse:\s*(\d+)/);
    const members = [];
    for (const match of text.matchAll(/Key:\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g)) {
      members.push({ id: +match[3], weight: +match[4] || 1 });
    }
    out.set(entry.group, {
      id: entry.group,
      use: use ? +use[1] : 0,
      name: text.split(/\r?\n/)[0].slice(4).trim(),
      members,
    });
  }
  return out;
}
