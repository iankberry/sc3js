// A city's neighbours as a saved city keeps them: the four cities around the map, the deals in
// force with them and on offer from them, and the tiles where a road, a rail line, a power line, a
// water pipe, a highway or the subway is connected to one.  docs/systems/NEIGHBOR-NOTES.md describes the
// object and the rules of the game it belongs to.

// The six kinds of connection, in the order of a neighbour's six counts in the file.
export const LINK_KINDS = ['road', 'rail', 'power', 'pipes', 'highway', 'subway'];

// The order of the six lists of connected tiles at the end of the object.
const LIST_ORDER = ['rail', 'road', 'pipes', 'power', 'highway', 'subway'];

// The version number the neighbours object carries in its header.
export const NEIGHBORS_VERSION = 0x1f9;

// The six kinds of deal, by the numbers the game knows them by.
export const BUY_POWER = 0;
export const SELL_POWER = 1;
export const BUY_WATER = 2;
export const SELL_WATER = 3;
export const EXPORT_GARBAGE = 4;
export const IMPORT_GARBAGE = 5;

// Reads the neighbours object from the unpacked city data between `at` and `end`:
//   { head, list, deals, offers, links }
// `head` is its first 20 bytes, kept as they are.  `list` has the four neighbours, each { name,
// mayor, pop, most, land, counts, dealing }: `land` is false for a neighbour across the water,
// `counts` has how many tiles of each kind of connection lead to it, and `dealing[kind]` is 1
// while a deal of that kind is in force with it.  `deals` (in force) and `offers` are lists of
// { name, text, size, monthly, neighbour, kind, months, penalty, least, rate, year }.  `links` has,
// for each kind of connection, the connected tiles as numbers x << 16 | y (x and y as in the
// city's network lists).  Returns null where the bytes are not such an object.
export function readNeighbors(raw, view, at, end) {
  let o = at + 20;
  const fits = (bytes) => o + bytes <= end;
  const u32 = () => {
    if (!fits(4)) {
      throw new RangeError('short');
    }
    o += 4;
    return view.getUint32(o - 4, true);
  };
  const u8 = () => {
    if (!fits(1)) {
      throw new RangeError('short');
    }
    return raw[o++];
  };
  const text = () => {
    const length = u32();
    if (length > 255 || !fits(length)) {
      throw new RangeError('short');
    }
    o += length;
    return String.fromCharCode(...raw.subarray(o - length, o));
  };
  try {
    const out = { head: raw.slice(at, at + 20), list: [], deals: [], offers: [], links: {} };
    for (let n = 0; n < 4; n++) {
      const neighbour = { name: text(), mayor: text(), pop: u32(), most: u32(), land: u8() !== 0 };
      neighbour.counts = {};
      for (const kind of LINK_KINDS) {
        neighbour.counts[kind] = u32();
      }
      neighbour.dealing = [u8(), u8(), u8(), u8(), u8(), u8()];
      out.list.push(neighbour);
    }
    for (const list of [out.deals, out.offers]) {
      for (let count = u32(); count > 0; count--) {
        list.push({
          name: text(),
          text: text(),
          size: u32(),
          monthly: u32(),
          neighbour: u8(),
          kind: u8(),
          months: u32() | 0,
          penalty: u32(),
          least: u32(),
          rate: u32(),
          year: u32(),
        });
      }
    }
    for (const kind of LIST_ORDER) {
      const tiles = (out.links[kind] = []);
      for (let count = u32(); count > 0; count--) {
        tiles.push(u32());
      }
    }
    return o === end ? out : null;
  } catch (error) {
    if (error instanceof RangeError) {
      return null;
    }
    throw error;
  }
}

// The bytes of a neighbours object, as readNeighbors() reads them.
export function packNeighbors(neighbors) {
  const bytes = [...neighbors.head];
  const u32 = (value) =>
    bytes.push(value & 255, (value >>> 8) & 255, (value >>> 16) & 255, value >>> 24);
  const text = (string) => {
    u32(string.length);
    for (let i = 0; i < string.length; i++) {
      bytes.push(string.charCodeAt(i) & 255);
    }
  };
  for (const neighbour of neighbors.list) {
    text(neighbour.name);
    text(neighbour.mayor);
    u32(neighbour.pop);
    u32(neighbour.most);
    bytes.push(neighbour.land ? 1 : 0);
    for (const kind of LINK_KINDS) {
      u32(neighbour.counts[kind]);
    }
    bytes.push(...neighbour.dealing);
  }
  for (const list of [neighbors.deals, neighbors.offers]) {
    u32(list.length);
    for (const deal of list) {
      text(deal.name);
      text(deal.text);
      u32(deal.size);
      u32(deal.monthly);
      bytes.push(deal.neighbour, deal.kind);
      u32(deal.months);
      u32(deal.penalty);
      u32(deal.least);
      u32(deal.rate);
      u32(deal.year);
    }
  }
  for (const kind of LIST_ORDER) {
    u32(neighbors.links[kind].length);
    for (const tile of neighbors.links[kind]) {
      u32(tile);
    }
  }
  return Uint8Array.from(bytes);
}

// Which of the four neighbours a tile on the edge of a map of N x N tiles leads to, 0 to 3, by the
// game's own rule (SIMMISC.DLL 0x10016f13): the edge x = 0 is neighbour 0's, y = 0 neighbour 1's,
// x = N - 1 neighbour 2's and y = N - 1 neighbour 3's; a corner is the one's whose test below it
// meets first.  -1 for a tile that is not on the edge.
export function neighborOf(N, x, y) {
  if (x === 0 && y !== N - 1) {
    return 0;
  }
  if (y === 0 && x !== 0) {
    return 1;
  }
  if (x === N - 1 && y !== 0) {
    return 2;
  }
  return y === N - 1 ? 3 : -1;
}

// Whether a tile is connected to a neighbour by a kind of connection.
export function isLinked(neighbors, kind, x, y) {
  return !!neighbors && neighbors.links[kind].includes(((x << 16) | y) >>> 0);
}

// Makes a tile on the edge a connection of a kind, as the game does (0x10016df0): the tile joins
// the kind's list and the neighbour it leads to counts one more.  Returns the neighbour's number,
// or -1 where nothing was done (no neighbours, not on the edge, connected already).
export function addLink(neighbors, N, kind, x, y) {
  const to = neighbors ? neighborOf(N, x, y) : -1;
  if (to < 0 || isLinked(neighbors, kind, x, y)) {
    return -1;
  }
  neighbors.links[kind].push(((x << 16) | y) >>> 0);
  neighbors.list[to].counts[kind]++;
  return to;
}

// Takes a tile's connection of a kind away again (0x10016e7e).  Returns whether there was one.
export function dropLink(neighbors, N, kind, x, y) {
  if (!isLinked(neighbors, kind, x, y)) {
    return false;
  }
  const tiles = neighbors.links[kind];
  tiles.splice(tiles.indexOf(((x << 16) | y) >>> 0), 1);
  const to = neighborOf(N, x, y);
  if (to >= 0 && neighbors.list[to].counts[kind] > 0) {
    neighbors.list[to].counts[kind]--;
  }
  return true;
}
