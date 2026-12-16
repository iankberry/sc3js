// The part of the asset library that reads the user-made buildings of Customize Your City and the
// game's list of the buildings they may replace.  docs/systems/CUSTOMIZE-NOTES.md has the rules.
//
// A user-made building is drawn by the Building Architect into the game's pictures once, when it
// is put on the Building List; the game keeps those pictures in Apps/BARender/BAT.DAT and never
// draws a building itself.  BAT.DAT is an IXF file like the game's sprite files: for each building
// a table of pictures (record 0x6300, 5 zooms by 4 views, as every building's), its pictures, and
// an override record (0x856cd19a) that says what it replaces with: the size of its lot, the key of
// its table, its name and its architect (SIMGEOM.DLL's override class, made at 0x10012a59).  The
// game as shipped has 15 of the 17 buildings of its Buildings folder there.
//
// Which buildings may be replaced is the [ReplaceableBuildings] list of SC3CityScheme.ini
// (SIMINIT.DLL 0x10004e42 reads each line's key as type, group and number; the text after '=' is a
// remark), and a building may be replaced only by one whose lot is as wide as its own
// (SIMINIT.DLL 0x100053be keeps the user-made buildings whose lot equals the size asked for).
import { gameNumber } from '../formats/settings.js';

// The type and group the override records and their tables are filed under in BAT.DAT.
export const BAT_GROUP = 0xba1dbf1e;
export const OVERRIDE_TYPE = 0x856cd19a;
// The two types of the occupant records the list names (OccupantAttribs.IXF's and the add-on's);
// the port files both under the group 0x57e.
const OCCUPANT_GROUP = 0x57e;

// Reads one override record: a byte, the lot's width; the key of the table of pictures (type,
// group, number); then four texts, each a 32-bit length and its letters (name, architect and two
// more, empty but for a space in one of the fifteen); and last a 32-bit number, the building's own
// (the same as the record's for 13 of the 15; sc3kre re/analysis/BLD_FORMAT.md).
export function parseOverride(bytes, number) {
  if (bytes.length < 13) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 13;
  const text = () => {
    if (at + 4 > bytes.length) {
      return '';
    }
    const length = view.getUint32(at, true);
    const end = Math.min(bytes.length, at + 4 + length);
    let out = '';
    for (let i = at + 4; i < end; i++) {
      out += String.fromCharCode(bytes[i]);
    }
    at = end;
    return out;
  };
  const table = [view.getUint32(1, true), view.getUint32(5, true), view.getUint32(9, true)];
  const name = text();
  const architect = text();
  const third = text();
  const fourth = text();
  const own = at + 4 <= bytes.length ? view.getUint32(at, true) : 0;
  return {
    number,
    key: [OVERRIDE_TYPE, BAT_GROUP, number],
    lot: bytes[0],
    table,
    name,
    architect,
    texts: [third, fourth],
    own,
  };
}

// Methods of Assets (see ./assets.js).
export const userBuildingLoading = {
  // Apps/BARender/BAT.DAT: the tables and pictures go into the main store with every other
  // picture (their type, 0xba1dbf1e, is BAT.DAT's own), the override records into userBuildings.
  addUserBuildings(ixf) {
    for (const entry of ixf.entries) {
      if (entry.type !== BAT_GROUP || entry.number !== OVERRIDE_TYPE) {
        continue;
      }
      const one = parseOverride(ixf.get(entry), entry.group);
      if (one) {
        this.userBuildings.set(entry.group, one);
        this.batBuildings.set(entry.group, one);
      }
    }
  },
  // The user-made buildings whose lot is `size` tiles wide (every one when `size` is not given), in
  // the order of their numbers: the order the game's own Building Replacement window lists them
  // in (a screenshot of it: Dupont House, Garvey Plaza, Hotel Splash, North Shore Cannery,
  // GuestHouse Building, Proton Building, which is BAT.DAT's 2 x 2 buildings by number).
  userBuildingsOf(size) {
    return [...this.userBuildings.values()]
      .filter((one) => size === undefined || one.lot === size)
      .sort((a, b) => a.number - b.number);
  },
  // The buildings that may be replaced: a Map from the occupant's number to { type, group,
  // number, remark }, from SC3CityScheme.ini's [ReplaceableBuildings], read once.
  replaceableList() {
    if (this.replaceableMap) {
      return this.replaceableMap;
    }
    const out = new Map();
    let inside = false;
    for (const line of this.ini.get('sc3cityscheme.ini') || []) {
      const heading = line.match(/^\s*\[(.+?)\]/);
      if (heading) {
        inside = heading[1] === 'ReplaceableBuildings';
        continue;
      }
      const match = inside && line.match(/^\s*([^=;]+?)\s*=\s*(.*)$/);
      if (!match) {
        continue;
      }
      const [type, group, number] = match[1].split(',').map(gameNumber);
      if (group === OCCUPANT_GROUP) {
        out.set(number >>> 0, { type: type >>> 0, group, number: number >>> 0, remark: match[2] });
      }
    }
    if (this.ini.size) {
      this.replaceableMap = out;
    }
    return out;
  },
  // Whether the game lets a building of this occupant number be replaced (IsReplaceableBuilding,
  // SIMINIT.DLL 0x10005963: its key is on the list).
  isReplaceable(id) {
    return this.replaceableList().has(id >>> 0);
  },
  // The user-made building a city has put in place of an occupant, or null.
  replacementOf(id) {
    const number = this.replacements && this.replacements.get(id >>> 0);
    return (number !== undefined && this.userBuildings.get(number)) || null;
  },
  // Puts a city's set of replacements in use: a Map from occupant number to the number of the
  // user-made building (city/replacement-set.js).  The game's occupant then answers with the
  // user-made building's pictures and name, as SIMGEOM.DLL's occupant record does once its
  // override is set (0x10022ff1 sets it; the table 0x10022749, the name 0x10022813 and the
  // architect 0x1002301d ask the override first).  Everything else about the building stays its
  // own.
  useReplacements(replacements) {
    const before = this.replacementsShown || new Map();
    const after = replacements || new Map();
    let changed = false;
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      if (before.get(id) !== after.get(id)) {
        this.cache.delete(OCCUPANT_GROUP + ':' + id);
        changed = true;
      }
    }
    this.replacements = after;
    if (changed || !this.replacementsShown) {
      this.replacementsShown = new Map(after);
    }
  },
  // The occupant record as the game sees it with its override: a copy with the user-made
  // building's table of pictures in property 0x67 and its name in 0x64 (0x6d, the name's text in
  // the game's tables, is left out, so that the name read is the override's).
  overridden(record, one) {
    const copy = new Map(record);
    copy.set(0x67, [one.table]);
    copy.delete(0x6d);
    copy.set(0x64, [one.name]);
    copy.override = one;
    return copy;
  },
};
