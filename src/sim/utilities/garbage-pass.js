// Garbage, day by day, as the game shares it out (SIMECO.DLL 0x10008249, the pollution layer's
// day, and SIMRCI.DLL 0x10019de1, the landfill's own developer; read from the code,
// docs/systems/GARBAGE-NOTES.md "From the game's code" has the addresses).
//
// The game does not deal with a month of garbage at once.  Each day the pollution layer takes the
// next squares of 2 x 2 tiles from its shuffled list (pollution-pass.js), and at a square's turn
// its tiles' month of garbage is made and got rid of there and then:
//  - The square's garbage is what its buildings make in a month (the layer keeps it square by
//    square); the ordinances take their percentages off, those by the kind of zone tile by tile
//    as the tiles are gone through.
//  - Each tile that is not landfill takes its share, the square's garbage over the tiles that are
//    not landfill.  The recycling centers take their share of it, the garbage already lying on
//    the tile is added, and the sum is got rid of: the Waste to Energy plants, the incinerators,
//    the landfill while it has room, a neighbour that takes the city's garbage, then up to the
//    month's 500 tons that simply vanish.  What is left lies on the tile.
//  - A burner takes 30 days of its setting in a month, square after square, until it is full;
//    the month's count starts again at the turn of the month.
//  - The landfill only takes garbage in: it waits there until the landfill's developer visits a
//    landfill tile (a thirtieth of the map's tiles a day, developer.js zoneDay), which rots the
//    tile and buries everything that waits from the landfill's start outwards (landfill.js).
//    The room the landfill offers is its tiles' room less what waits.
//  - A neighbour's garbage comes a thirtieth a day; what finds no room is put to wait in the
//    landfill all the same, which then owes room, and the squares visited take the debt onto
//    their tiles as they go.
// The month's figures (garbage.js this.trash) are the sums of the days, closed at the turn of
// the month.
import { EXPORT_GARBAGE, IMPORT_GARBAGE } from '../../city/neighbors.js';
import { BLD_CLS, BLD_TYP, FAR, HEAP } from '../../edit/tables.js';
import { INCINERATOR, LITTER_FLAG, WASTE_TO_ENERGY } from './garbage.js';
import { IN_USE, LANDFILL_ZONE, TILE_MOST, landfillRing } from './landfill.js';
import { OCCUPIED, kindOfFam } from '../rules.js';

// The days of the garbage month: a neighbour's garbage comes in a thirtieth a day (SIMECO.DLL
// 0x10008249, the deal's size / 30).
const DEAL_DAYS = 30;

// The most debt the landfill keeps at the end of a day (0x10008249: 0x9ffec).
const MOST_OWED = 0x9ffec;

// The record flags of a heap as the game writes them: one tile.
const HEAP_FLAGS = 0x28100041;

// The heap the game puts up on a tile that is buried into and has none (SIMRCI.DLL 0x10019f97),
// unturned; the landfill's tiling rules then change it and its neighbours (heapTiles).
const NEW_HEAP = 0x2716;

// The direction of the tile itself in the tiling rules.
const SELF = 255;

// A heap's record as the game writes one, at a tile and a height, with its picture and turn.
const newHeap = (x, y, z, id, turn) => ({
  pos: (x | (y << 11) | (z << 22) | (turn << 30)) >>> 0,
  flags: HEAP_FLAGS,
  fam: HEAP,
  cls: BLD_CLS,
  typ: BLD_TYP,
  id,
  st: OCCUPIED,
  x,
  y,
  z,
  w: 1,
  d: 1,
});

// The ordinances that take a percentage off the garbage of every tile, and those that take it off
// tiles in one kind of zone (SIMECO.DLL 0x10008249), by zone code.
const ON_ALL = ['presort', 'tires'];

const ON_ZONE = { 1: 'compost', 2: 'compost', 5: 'paper', 6: 'paper', 7: 'paper' };
for (const code of [9, 10, 11, 15]) {
  ON_ZONE[code] = 'wasteTax';
}

// A number rounded as the game's x87 code rounds (to the nearest, a half to the even one).
function roundHalfEven(value) {
  const floor = Math.floor(value);
  const part = value - floor;
  if (part > 0.5) {
    return floor + 1;
  }
  if (part < 0.5) {
    return floor;
  }
  return floor % 2 === 0 ? floor : floor + 1;
}

// The month's running figures, all in units.
const freshRun = () => ({
  made: 0,
  recycled: 0,
  toEnergy: 0,
  burned: 0,
  buried: 0,
  exported: 0,
  imported: 0,
  vanished: 0,
  left: 0,
  rotted: 0,
  turned: 0,
});

// Methods of Sim (see ./sim.js).
export const garbagePass = {
  // ----- the month -----
  // Opens a garbage month: the burners' counts, the 500 tons that may vanish and the recycling
  // centers' share (worked out at the turn of the month, SIMECO.DLL 0x10007a9e -> 0x10007fd4).
  // The landfill's room and what waits in it go on from month to month.
  garbageOpen() {
    const { rate, centres } = this.recycling();
    this.dump = {
      run: freshRun(),
      turned: 0,
      burnt: new Map(),
      burners: [],
      first: 0,
      grace: this.tuning.garbage.grace,
      rate,
      centres,
      sources: null,
      seen: -1,
    };
    if (!this.tip) {
      this.tip = { waiting: 0, free: this.landfillFree() };
    }
    if (!this.landfillStarts) {
      this.landfillStarts = this.landfillStartsNow();
    }
  },

  // Where the city's landfills are taken to have started, from what their tiles hold
  // (landfill.js landfillStartsOf: the game keeps its list somewhere in the file not found).
  landfillStartsNow() {
    const N = this.N;
    const amount = new Uint16Array(N * N);
    for (let i = 0; i < amount.length; i++) {
      amount[i] = this.city.garbageWord(i % N, (i / N) | 0) & TILE_MOST;
    }
    return this.landfillStartsOf(amount).filter((start) => start >= 0);
  },

  // Reads the landfill again from its tiles, as if the city had just been opened: nothing waits,
  // the free room is that of the tiles marked in use, and the starts are found anew.  For a city
  // whose garbage was changed from outside the simulation (the checks do).
  landfillReread() {
    this.tip = { waiting: 0, free: this.landfillFree() };
    this.landfillStarts = this.landfillStartsNow();
  },

  // The room of every landfill tile in use, in units: what the game's landfill counts as free
  // (its +0x10, kept up as tiles are marked, rot and are filled).
  landfillFree() {
    const N = this.N;
    let free = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const word = this.city.garbageWord(x, y);
        if (word & IN_USE) {
          free += TILE_MOST - (word & TILE_MOST);
        }
      }
    }
    return free;
  },

  // The room the landfill offers: its free room less what waits to be buried (SIMECO.DLL
  // 0x1000a344).  Below nothing when more waits than there is room.
  landfillRoom() {
    return this.tip.free - this.tip.waiting;
  },

  // Closes the month: the day-by-day sums become the month's figures (this.trash, this.burnt),
  // turned among them (tiles with a building whose litter came or went), and a new month is
  // opened.
  garbageClose() {
    const dump = this.dump;
    const out = { ...this.trash, ...dump.run };
    out.rate = dump.rate;
    out.centres = dump.centres;
    out.capacity = { toEnergy: 0, burned: 0, landfill: 0 };
    for (const fam of [WASTE_TO_ENERGY, INCINERATOR]) {
      for (const building of this.city.buildings) {
        if (building.fam === fam) {
          out.capacity[fam === INCINERATOR ? 'burned' : 'toEnergy'] += this.burnerRoom(building);
          if (!dump.burnt.has(building)) {
            dump.burnt.set(building, 0);
          }
        }
      }
    }
    this.burnt = dump.burnt;
    this.trash = out;
    this.garbageLook(out);
    this.trashStamp++;
    this.folk = null;
    this.garbageOpen();
  },

  // What the tiles hold today, into the month's figures: lying and lyingTiles, held,
  // landfillTiles, the landfill's capacity and the share of people who live with garbage at the
  // door (littered).
  garbageLook(out) {
    const { city, N } = this;
    out.lying = 0;
    out.lyingTiles = 0;
    out.held = 0;
    out.landfillTiles = 0;
    let open = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const state = this.landfillState(x, y);
        const units = city.garbageWord(x, y) & TILE_MOST;
        if (state) {
          out.landfillTiles++;
          out.held += units;
          open += state === 2 ? 1 : 0;
        } else if (units) {
          out.lying += units;
          out.lyingTiles++;
        }
      }
    }
    out.capacity.landfill = open * TILE_MOST;
    let homes = 0;
    let dirty = 0;
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED || kindOfFam(building.fam) !== 'r') {
        continue;
      }
      const units = this.units(building, 'r');
      homes += units;
      for (let j = 0, found = false; j < (building.d || 1) && !found; j++) {
        for (let i = 0; i < (building.w || 1) && !found; i++) {
          if (this.lyingAt(building.x + i, building.y + j) > 0) {
            found = true;
            dirty += units;
          }
        }
      }
    }
    out.littered = homes ? dirty / homes : 0;
  },

  // A filler keeps whether garbage lies on it in bit 0x100 of its st word, which the game saves
  // and draws by (SIMRCI.DLL 0x100182cd sets and clears it on the zone developer's visit;
  // SIMGEOM.DLL 0x100048a1 picks the picture by it).  Here it follows the tile's garbage word as
  // soon as the square's turn writes it, so the mark and the garbage never disagree.  Counts a
  // tile with a building on which garbage began to lie or lies no more (the picture changes).
  litterTurn(x, y, was, now) {
    if (was === now) {
      return;
    }
    const { city, editor, N } = this;
    const index = editor.buildingIndex[y * N + x];
    if (!index) {
      return;
    }
    this.dump.run.turned++;
    this.dump.turned++;
    const building = city.buildings[index - 1];
    if (building.x === x && building.y === y && editor.assets.isFiller(building.id)) {
      building.st = ((building.st & ~LITTER_FLAG) | (now ? LITTER_FLAG : 0)) >>> 0;
    }
  },

  // ----- the day -----
  // The garbage's part of the pollution layer's day, before the squares: the burners' room for
  // the rest of the month, and a thirtieth of a neighbour's garbage.
  garbageDayOpen() {
    const dump = this.dump;
    dump.turned = 0;
    const stamp = this.stamp();
    if (dump.seen !== stamp) {
      dump.sources = this.garbageSources();
      dump.seen = stamp;
    }
    // the burners in the order they are asked (0x100094a2): Waste to Energy plants, then
    // incinerators, each with 30 days of its setting less what it took this month (0x100013b3)
    dump.burners.length = 0;
    dump.first = 0;
    for (const fam of [WASTE_TO_ENERGY, INCINERATOR]) {
      for (const building of this.city.buildings) {
        if (building.fam === fam) {
          const left = this.burnerRoom(building) - (dump.burnt.get(building) || 0);
          if (left > 0) {
            dump.burners.push({ building, left });
          }
        }
      }
    }
    const deal = this.dealOf ? this.dealOf(IMPORT_GARBAGE) : null;
    if (deal) {
      const units = Math.trunc(deal.size / DEAL_DAYS);
      dump.run.imported += units;
      this.tip.waiting += units - this.garbageDispose(units);
    }
  },

  // What every square of four tiles makes in a month, in units: what the game's layer keeps for
  // each square (0x100095e7), the figure of every tile of an occupied building.
  garbageSources() {
    const half = this.N >> 1;
    const source = new Int32Array(half * half);
    for (const building of this.city.buildings) {
      const makes = this.tuning.trash.get(building.fam);
      if (!makes || (building.st & 255) !== OCCUPIED) {
        continue;
      }
      for (let j = 0; j < (building.d || 1); j++) {
        for (let i = 0; i < (building.w || 1); i++) {
          const x = (building.x + i) >> 1;
          const y = (building.y + j) >> 1;
          if (x < half && y < half) {
            source[y * half + x] += makes;
          }
        }
      }
    }
    return source;
  },

  // Gets rid of an amount (SIMECO.DLL 0x100094a2): the Waste to Energy plants, the incinerators,
  // the landfill while it has room (the garbage waits there to be buried), a neighbour that takes
  // the city's garbage (any amount), then what is left of the month's amount that may vanish.
  // Returns how much was got rid of.
  garbageDispose(units) {
    const dump = this.dump;
    const run = dump.run;
    if (units <= 0) {
      return 0;
    }
    let left = units;
    const burners = dump.burners;
    while (left > 0 && dump.first < burners.length) {
      const burner = burners[dump.first];
      const take = Math.min(burner.left, left);
      burner.left -= take;
      left -= take;
      dump.burnt.set(burner.building, (dump.burnt.get(burner.building) || 0) + take);
      run[burner.building.fam === INCINERATOR ? 'burned' : 'toEnergy'] += take;
      if (!burner.left) {
        dump.first++;
      }
    }
    if (left > 0) {
      const room = this.landfillRoom();
      if (room > 0) {
        const take = Math.min(room, left);
        this.tip.waiting += take;
        left -= take;
      }
    }
    if (left > 0 && this.dealOf && this.dealOf(EXPORT_GARBAGE)) {
      run.exported += left;
      left = 0;
    }
    if (left > 0 && dump.grace > 0) {
      const gone = Math.min(dump.grace, left);
      dump.grace -= gone;
      run.vanished += gone;
      left -= gone;
    }
    return units - left;
  },

  // A square's turn (SIMECO.DLL 0x10008249): its month of garbage is made and got rid of, tile by
  // tile.  sx, sy: the square, in squares.
  garbageSquare(sx, sy) {
    const { city, N } = this;
    const dump = this.dump;
    const run = dump.run;
    const laws = this.ordSettings.garbage;
    const x0 = sx * 2;
    const y0 = sy * 2;
    // the tiles that are not landfill; a tile that was marked as landfill in use and is not
    // landfill any more loses its mark, and the landfill a tile's room
    let count = 0;
    const was = [false, false, false, false];
    for (let t = 0; t < 4; t++) {
      const x = x0 + (t & 1);
      const y = y0 + (t >> 1);
      if (city.zoneAt(x, y) === LANDFILL_ZONE) {
        continue;
      }
      was[t] = city.litterAt(x, y);
      const word = city.garbageWord(x, y);
      if (word & IN_USE) {
        city.setGarbageWord(x, y, word & TILE_MOST);
        this.tip.free -= TILE_MOST;
      }
      count++;
    }
    let made = dump.sources ? dump.sources[sy * (N >> 1) + sx] : 0;
    for (const key of ON_ALL) {
      if (this.enacted(key)) {
        made += Math.trunc((((made << 16) >> 16) * laws[key]) / -100);
      }
    }
    for (let t = 0; t < 4; t++) {
      const x = x0 + (t & 1);
      const y = y0 + (t >> 1);
      if (city.zoneAt(x, y) === LANDFILL_ZONE) {
        continue;
      }
      const key = ON_ZONE[city.zoneAt(x, y)];
      if (key && this.enacted(key)) {
        made += Math.trunc((((made << 16) >> 16) * laws[key]) / (count * -100));
      }
      const share = Math.trunc(((made << 16) >> 16) / count);
      let units = share;
      run.made += share;
      // the recycling centers' share: rounded on the first tile of the square, a half less on
      // the others (0x10008249 takes 0.5 off past the first tile)
      if (dump.rate > 0 && units > 0) {
        let part = Math.fround(units * Math.fround(dump.rate));
        if (part > 0.5 && t > 0) {
          part = Math.fround(part - 0.5);
        }
        const recycled = Math.min(units, roundHalfEven(part));
        run.recycled += recycled;
        units -= recycled;
      }
      const lying = city.garbageWord(x, y) & TILE_MOST;
      units += lying;
      let rest = units - this.garbageDispose(units);
      let word = 0;
      if (rest > 0) {
        if (rest < 0x8000) {
          const room = this.landfillRoom();
          if (room < 0 && rest < TILE_MOST) {
            // the landfill owes room: the tile takes a share of the debt
            let debt = share < -room ? (made === 0 ? 1 : share) : -room;
            if (debt + rest > TILE_MOST) {
              debt = TILE_MOST - rest;
            }
            this.tip.waiting -= debt;
            rest += debt;
          }
          word = rest;
        } else {
          word = TILE_MOST;
          this.tip.waiting += rest - TILE_MOST;
        }
      }
      run.left += Math.max(0, word - lying);
      city.setGarbageWord(x, y, word);
      this.litterTurn(x, y, was[t], word > 0);
    }
  },

  // The garbage's part of the day's end: a landfill that owes room has what it can of the debt
  // got rid of elsewhere, and keeps no more than MOST_OWED of it.
  garbageDayClose() {
    const room = this.landfillRoom();
    if (room >= 0) {
      return;
    }
    const owed = -room;
    let gone = this.garbageDispose(owed);
    if (owed - gone > MOST_OWED) {
      gone += owed - gone - MOST_OWED;
    }
    this.tip.waiting -= gone;
  },

  // ----- the landfill's developer -----
  // A landfill tile's visit (SIMRCI.DLL 0x10019de1): it rots (0x1001a549), is marked in use or
  // not (0x1001accb), and everything that waits is buried from the landfill's starts outwards
  // (landfill.js).  Returns true when a heap was put up or taken away.
  landfillVisit(x, y) {
    const { city, N } = this;
    const k = y * N + x;
    const tip = this.tip;
    const state = this.landfillState(x, y);
    let word = city.garbageWord(x, y);
    let held = word & TILE_MOST;
    let changed = false;
    // it rots: a share of what it holds, at least one unit
    if (held) {
      const cut = Math.max(
        1,
        roundHalfEven(Math.fround(held * Math.fround(this.tuning.garbage.decay))),
      );
      held = Math.max(0, held - cut);
      this.dump.run.rotted += cut;
      if (word & IN_USE) {
        tip.free += cut;
      }
      if (!held) {
        changed = this.heapGone(x, y) || changed;
        if (this.landfillStarts) {
          this.landfillStarts = this.landfillStarts.filter((start) => start !== k);
        }
      }
      word = (word & IN_USE) | held;
    }
    // marked in use while it can be used; a tile's room joins the landfill's or leaves it
    if (state && !(word & IN_USE)) {
      word |= IN_USE;
      tip.free += TILE_MOST - held;
    } else if (!state && word & IN_USE) {
      word &= TILE_MOST;
      tip.free -= TILE_MOST - held;
    }
    city.setGarbageWord(x, y, word);
    // everything that waits is buried; then the heaps of the visited tile and of the tiles buried
    // into are tiled (the visited tile goes on the list first, at every visit)
    this.buried = [k];
    if (tip.waiting > 0) {
      changed = this.buryWaiting(k, state === 2) || changed;
    }
    changed = this.heapTiles(this.buried) || changed;
    this.buried = null;
    return changed;
  },

  // Buries what waits from every start in turn, then, while some still waits, from a new start
  // in the middle of the landfill around the visited tile (SIMRCI.DLL 0x10019de1, 0x1001a447).
  buryWaiting(k, usable) {
    if (!this.landfillStarts) {
      this.landfillStarts = this.landfillStartsNow();
    }
    let changed = false;
    let begun = false;
    const begin = () => {
      begun = true;
      const middle = this.landfillMiddle(k);
      const start = middle >= 0 ? middle : k;
      if (!this.landfillStarts.includes(start)) {
        this.landfillStarts.push(start);
      }
      return start;
    };
    if (!this.landfillStarts.length && usable) {
      begin();
    }
    for (let i = 0; i < this.landfillStarts.length && this.tip.waiting > 0; i++) {
      changed = this.buryFrom(this.landfillStarts[i]) || changed;
      if (i === this.landfillStarts.length - 1 && this.tip.waiting > 0 && !begun && usable) {
        begin();
      }
    }
    return changed;
  },

  // Buries what waits from one start: the start, then the square rings around it, each tile that
  // can take garbage to the brim, until a ring holds no tile of that landfill.  A heap goes up on
  // a tile that takes garbage and has none.
  buryFrom(start) {
    const { city, N } = this;
    const tip = this.tip;
    const region = this.landfillRegion(start);
    const cx = start % N;
    const cy = (start / N) | 0;
    let changed = false;
    for (let r = 0, any = true; any && tip.waiting > 0; r++) {
      any = false;
      for (const [x, y] of landfillRing(cx, cy, r)) {
        const k = y * N + x;
        if (x < 0 || y < 0 || x >= N || y >= N || !region.has(k)) {
          continue;
        }
        any = true;
        if (tip.waiting <= 0) {
          break;
        }
        const word = city.garbageWord(x, y);
        if (!(word & IN_USE) || this.landfillState(x, y) !== 2) {
          continue;
        }
        const room = TILE_MOST - (word & TILE_MOST);
        if (room <= 0) {
          continue;
        }
        const take = Math.min(room, tip.waiting);
        city.setGarbageWord(x, y, word + take);
        tip.waiting -= take;
        tip.free -= take;
        this.dump.run.buried += take;
        if (this.buried) {
          this.buried.push(k);
        }
        changed = this.heapUp(x, y) || changed;
      }
    }
    return changed;
  },

  // Puts the new heap on a landfill tile with nothing on it (SIMRCI.DLL 0x10019f5f: a tile with
  // no occupant, or one the game may build over).  Returns true when one went up.
  heapUp(x, y) {
    const { city, editor, N } = this;
    const k = y * N + x;
    if (this.heapsMade.has(k) || editor.pieceIndex[k] || !this.use.has(NEW_HEAP)) {
      return false;
    }
    const index = editor.buildingIndex[k];
    if (index) {
      // only a heap taken away earlier the same day leaves room for a new one
      const building = city.buildings[index - 1];
      if (building.fam !== HEAP || !building.gone) {
        return false;
      }
    }
    city.setFlora(x, y, 0);
    this.heapsMade.set(k, newHeap(x, y, city.landAt(x, y), NEW_HEAP, 0));
    return true;
  },

  // The heap that stands on a tile today, put up today or before, or null.
  heapAt(k) {
    const made = this.heapsMade.get(k);
    if (made) {
      return made;
    }
    const index = this.editor.buildingIndex[k];
    const building = index ? this.city.buildings[index - 1] : null;
    return building && building.fam === HEAP && !building.gone ? building : null;
  },

  // Gives the heap on a tile another picture and turn.  One that stood before today is taken
  // away and a new one put up in its place.  Returns true when it changed.
  heapSet(k, id, turn) {
    const heap = this.heapAt(k);
    if (!heap || (heap.id === id && heap.pos >>> 30 === turn) || !this.use.has(id)) {
      return false;
    }
    const pos = ((heap.pos & 0x3fffffff) | (turn << 30)) >>> 0;
    if (this.heapsMade.get(k) === heap) {
      heap.id = id;
      heap.pos = pos;
      return true;
    }
    // (the trip the tile last made stays with it: the file keeps trips by the tile)
    heap.gone = true;
    const made = newHeap(heap.x, heap.y, heap.z, id, turn);
    if (heap.trip !== undefined) {
      made.trip = heap.trip;
    }
    this.heapsMade.set(k, made);
    return true;
  },

  // The heaps' pictures by the landfill's tiling rules (Apps/Res/TilingRules/LandfillRules1-6.txt
  // and LandfillStartRule.txt; SIMRCI.DLL 0x1001a074).  The tile visited and the tiles buried into
  // in the visit are gone through in order of x, then y, a tile on the list twice twice.  For each, the heaps within two tiles of it are looked at, each
  // as its picture and turn in the direction it lies (the complex rules' directions, 255 the tile
  // itself).  The rules of set 1 are tried in their order, then those of set 2 and so on; the
  // first whose every condition finds its heap in its direction is used.  When no set has one,
  // the start rule is tried, which turns a new block of 2 by 2 heaps into the first picture of
  // the landfill.  The rule's writes put their heaps, picture and turn, on the tiles in their
  // directions.  Returns true when a heap changed.
  heapTiles(keys) {
    const { sets, start } = this.editor.assets.landfillRules || {};
    if (!keys.length || !sets || !sets.length) {
      return false;
    }
    const N = this.N;
    const order = [...keys].sort((a, b) => (a % N) - (b % N) || a - b);
    const near = new Map();
    let changed = false;
    for (const k of order) {
      const x = k % N;
      const y = (k - x) / N;
      near.clear();
      const self = this.heapAt(k);
      if (self) {
        near.set(SELF, (self.id << 8) | (self.pos >>> 30));
      }
      FAR.forEach(([dx, dy], dir) => {
        const nx = x + dx;
        const ny = y + dy;
        const heap = nx >= 0 && ny >= 0 && nx < N && ny < N ? this.heapAt(ny * N + nx) : null;
        if (heap) {
          near.set(dir, (heap.id << 8) | (heap.pos >>> 30));
        }
      });
      const fits = (rule) => rule.cond.every(([dir, code]) => near.get(dir) === code);
      let rule = null;
      for (const set of sets) {
        rule = (set || []).find(fits) || null;
        if (rule) {
          break;
        }
      }
      if (!rule || !rule.out.length) {
        rule = (start || []).find(fits) || null;
      }
      if (!rule) {
        continue;
      }
      for (const [dir, code] of rule.out) {
        const [dx, dy] = dir === SELF ? [0, 0] : FAR[dir];
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < N && ny < N) {
          changed = this.heapSet(ny * N + nx, code >> 8, code & 3) || changed;
        }
      }
    }
    return changed;
  },

  // Takes the heap off a landfill tile that holds nothing any more.  Returns true when one went.
  heapGone(x, y) {
    const { city, editor, N } = this;
    const k = y * N + x;
    if (this.heapsMade.delete(k)) {
      return true;
    }
    const index = editor.buildingIndex[k];
    const building = index ? city.buildings[index - 1] : null;
    if (!building || building.fam !== HEAP || building.gone) {
      return false;
    }
    building.gone = true;
    return true;
  },

  // The heaps put up and taken away in a day go into the city's list at the day's end (the zone
  // developers' day does the same for its buildings).  Returns how many changed.
  heapsSettle() {
    const { city, editor } = this;
    const made = [...this.heapsMade.values()];
    this.heapsMade.clear();
    const kept = city.buildings.filter((building) => !(building.gone && building.fam === HEAP));
    const gone = city.buildings.length - kept.length;
    if (!made.length && !gone) {
      return 0;
    }
    city.buildings = kept.concat(made);
    editor.reindex();
    editor.undoStack.length = 0;
    editor.redoStack.length = 0;
    return made.length + gone;
  },
};
