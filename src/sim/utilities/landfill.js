// The landfill: which of its tiles take garbage, and the order they are filled in.
//
// Read from the game's code (Apps/SIMRCI.DLL, the landfill's own zone developer;
// docs/systems/GARBAGE-NOTES.md has the addresses) and held against the landfills in the game's
// saved cities.  In short:
//  - The game goes through a thirtieth of the map's tiles every day, in an order made by chance,
//    so every tile has its turn once in 30 days.  At its turn a landfill tile loses 4.9 in 100 of
//    what it holds, and garbage that waits is buried.  Here the month stands for those 30 days.
//  - A landfill tile is used only as part of a block of 2 by 2 landfill tiles.
//  - Garbage is buried from a start tile outwards: the start itself, then the square rings around
//    it one after the other, every tile to the brim before the next.  The start is the middle of
//    the rectangle of landfill around the tile whose turn it was when the first garbage came.
import { HEAP } from '../../edit/tables.js';

// The zone code of a landfill.
export const LANDFILL_ZONE = 17;

// The most garbage one tile holds, on a landfill or in the street, and the bit the game sets for a
// landfill tile in use (city.js, garbageWord).
export const TILE_MOST = 32767;

// A square with this much garbage or more counts as one where garbage has piled up
// (cISC3PollutionLayer::IsGarbageAccumulated, SIMECO.DLL 0x10008eab, the threshold at 0x1002026c):
// the sound engine hears such a landfill square as the landfill and Query answers it with the
// trees' general sound (sound/ambience.js, sound/buildings.js).
export const GARBAGE_PILED = 16000;

export const IN_USE = 0x8000;

// ----- estimates (not in the game's files or code) -----
// How far from a road a landfill tile still works: the 6 tiles the survey measures.  The game
// asks its zone layer two questions about the tile that were not followed to their end.  In the
// saved cities landfill tiles in use lie up to 6 tiles from a road (one row in Berlin at 7).
// The rectangle of landfill around a tile: the game asks its zone layer for it; here the tile's
// row of landfill, and the rows above and below for as long as they are landfill from end to end.
// The start in a city read from a file: the game keeps its list of starts somewhere in the file
// that was not found, so each landfill gets one start, worked out from what its tiles hold
// (landfillStartsOf).  A landfill the game filled from two starts goes on from the fuller one.

// The tiles of the square ring at a distance around a tile, in the order the game goes through
// them (SIMRCI.DLL 0x1001a62f): down the west side, along the south, up the east, back along the
// north.  At distance 0 it is the tile itself.
export function landfillRing(cx, cy, r) {
  if (!r) {
    return [[cx, cy]];
  }
  const out = [];
  for (let y = cy - r + 1; y <= cy + r; y++) {
    out.push([cx - r, y]);
  }
  for (let x = cx - r + 1; x <= cx + r; x++) {
    out.push([x, cy + r]);
  }
  for (let y = cy + r - 1; y >= cy - r; y--) {
    out.push([cx + r, y]);
  }
  for (let x = cx + r - 1; x >= cx - r; x--) {
    out.push([x, cy - r]);
  }
  return out;
}

// Methods of Sim (see ./sim.js).
export const landfilling = {
  // Whether a tile is zoned as landfill.
  landfillAt(x, y) {
    const N = this.N;
    return x >= 0 && y >= 0 && x < N && y < N && this.city.zoneAt(x, y) === LANDFILL_ZONE;
  },

  // Whether a landfill tile is part of a block of 2 by 2 landfill tiles, without which the game
  // does not use it (SIMRCI.DLL 0x1001aa11).
  landfillBlock(x, y) {
    for (const dx of [-1, 1]) {
      if (!this.landfillAt(x + dx, y)) {
        continue;
      }
      for (const dy of [-1, 1]) {
        if (this.landfillAt(x, y + dy) && this.landfillAt(x + dx, y + dy)) {
          return true;
        }
      }
    }
    return false;
  },

  // What a tile is to the landfill: 2 for one that can take garbage (zoned as landfill in a block
  // of 2 by 2, a road within reach, nothing but a heap on it), 1 for one that only holds what it
  // has (its road or its block is gone, or something else stands on it), 0 for any other tile.
  landfillState(x, y) {
    const { city, editor } = this;
    const k = y * this.N + x;
    if (
      city.zoneAt(x, y) !== LANDFILL_ZONE ||
      this.roadDist[k] === 255 ||
      !this.landfillBlock(x, y)
    ) {
      const word = city.garbageWord(x, y);
      return word & IN_USE && word & TILE_MOST ? 1 : 0;
    }
    const index = editor.buildingIndex[k];
    return !editor.pieceIndex[k] && (!index || city.buildings[index - 1].fam === HEAP) ? 2 : 1;
  },

  // The landfill as it stands today, in units: { capacity, held, tiles }.  The capacity is the
  // game's 32,767 for every tile that can take garbage, which is how its saved cities count it.
  landfillNow() {
    const N = this.N;
    const out = { capacity: 0, held: 0, tiles: 0 };
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const state = this.landfillState(x, y);
        if (state) {
          out.tiles++;
          out.held += this.city.garbageWord(x, y) & TILE_MOST;
          out.capacity += state === 2 ? TILE_MOST : 0;
        }
      }
    }
    return out;
  },

  // The keys of the landfill tiles that hang together with a tile, side by side.
  landfillRegion(key) {
    const N = this.N;
    const region = new Set([key]);
    const todo = [key];
    while (todo.length) {
      const k = todo.pop();
      const x = k % N;
      const y = (k / N) | 0;
      for (const [i, j] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        if (this.landfillAt(i, j) && !region.has(j * N + i)) {
          region.add(j * N + i);
          todo.push(j * N + i);
        }
      }
    }
    return region;
  },

  // The key of the tile in the middle of the rectangle of landfill around a tile, where the game
  // starts to bury (SIMRCI.DLL 0x1001a447), or -1 where that rectangle is not 2 tiles each way.
  // How the rectangle is cut is an estimate (see the top of this file).
  landfillMiddle(key) {
    const N = this.N;
    const x = key % N;
    const y = (key / N) | 0;
    let x0 = x;
    let x1 = x;
    while (this.landfillAt(x0 - 1, y)) {
      x0--;
    }
    while (this.landfillAt(x1 + 1, y)) {
      x1++;
    }
    const whole = (j) => {
      for (let i = x0; i <= x1; i++) {
        if (!this.landfillAt(i, j)) {
          return false;
        }
      }
      return true;
    };
    let y0 = y;
    let y1 = y;
    while (whole(y0 - 1)) {
      y0--;
    }
    while (whole(y1 + 1)) {
      y1++;
    }
    if (x1 === x0 || y1 === y0) {
      return -1;
    }
    return (y0 + ((y1 - y0) >> 1)) * N + x0 + ((x1 - x0) >> 1);
  },

  // Where the landfills of a city read from a file are taken to have started.  In each landfill
  // it is one of the fullest tiles (those within one month's rot of the fullest): the one from
  // which the most tiles in the game's order are as full, since the game fills in that order.
  landfillStartsOf(amount) {
    const N = this.N;
    const decay = this.tuning.garbage.decay;
    const starts = [];
    const seen = new Set();
    for (let k = 0; k < amount.length; k++) {
      if (seen.has(k) || !amount[k] || !this.landfillAt(k % N, (k / N) | 0)) {
        continue;
      }
      const region = this.landfillRegion(k);
      let most = 0;
      for (const tile of region) {
        seen.add(tile);
        most = Math.max(most, amount[tile]);
      }
      const full = most - Math.max(1, Math.round(most * decay));
      // how many tiles from a start on, in the game's order, are full
      const run = (start) => {
        let n = 0;
        for (let r = 0, any = true; any; r++) {
          any = false;
          for (const [x, y] of landfillRing(start % N, (start / N) | 0, r)) {
            const tile = y * N + x;
            if (x < 0 || y < 0 || x >= N || y >= N || !region.has(tile)) {
              continue;
            }
            if (amount[tile] < full) {
              return n;
            }
            any = true;
            n++;
          }
        }
        return n;
      };
      let best = -1;
      let length = 0;
      for (const tile of [...region].sort((a, b) => amount[b] - amount[a] || a - b)) {
        if (amount[tile] < full) {
          break;
        }
        const n = run(tile);
        if (n > length) {
          length = n;
          best = tile;
        }
      }
      starts.push(best);
    }
    return starts;
  },
};
