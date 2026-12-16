// Garbage: what every building throws away each month, and where it goes.
//
// The rules are the game's own, read from its code (Apps/SIMECO.DLL for the garbage itself,
// SIMRCI.DLL for the landfill, SIMMISC.DLL for the deals with neighbours), with the numbers of
// Apps/Sys/SYS.PAK (SC3Pollution.ini, SC3Tune.ini, NeighborDeals.ini) and held against what the
// game keeps about garbage in its saved cities.  docs/systems/GARBAGE-NOTES.md has the addresses
// and says which parts are a reading and which are estimates.  In short:
//  - Every tile of an occupied building makes its kind's figure a month, in units of a tenth of a
//    ton.  Six ordinances each take a small percentage off.
//  - Recycling centers take a share of everybody's garbage before anything else: 45 in 100 for
//    the 50,000 people each one serves.
//  - What is left goes to the Waste to Energy plants, then to the incinerators, then to the
//    landfill, then to a neighbour who has agreed to take it (neighbors.js).  The game lets a last
// 500 tons a
//    month vanish.  Anything beyond that stays where it was made and is offered again next month.
//  - A landfill tile holds 3,276.7 tons and loses 4.9 in 100 of what it holds every 30 days; a
//    heap stands on every tile that holds anything.  Which tiles are used and the order they are
//    filled in is in landfill.js.
import { EXPORT_GARBAGE, IMPORT_GARBAGE } from '../../city/neighbors.js';
import { HEAP } from '../../edit/tables.js';
import { IN_USE, TILE_MOST } from './landfill.js';
import { mulberry } from '../random.js';
import { OCCUPIED, kindOfFam } from '../rules.js';

// The bit of a building's st word that says garbage lies on a filler (see the monthly pass).
export const LITTER_FLAG = 0x100;

// The families of the three buildings that deal with garbage (the heap on a landfill tile is HEAP
// in edit/tables.js).
export const RECYCLER = 12851;

export const INCINERATOR = 12852;

export const WASTE_TO_ENERGY = 12853;

// The game's units in a ton: the Query window's 4,500 tons a month are the incinerator's 1,500 a
// day for 30 days, in tenths.
export const UNITS_A_TON = 10;

// The days in the game's garbage month: a burner's setting is what it takes in a day, and the
// game goes through a thirtieth of the map's tiles every day (SIMRCI.DLL 0x100316d4), so every
// tile makes its garbage, and every landfill tile rots, once in 30 days.
const PASS_DAYS = 30;

// The ordinances that take a percentage off the garbage of every tile, and those that take it off
// tiles in one kind of zone (SIMECO.DLL 0x10008249), by zone code.
const EVERYWHERE = ['presort', 'tires'];

const BY_ZONE = { 1: 'compost', 2: 'compost', 5: 'paper', 6: 'paper', 7: 'paper' };
for (const code of [9, 10, 11, 15]) {
  BY_ZONE[code] = 'wasteTax';
}

// ----- estimates (not in the game's files or code) -----
// How far from a road an incinerator or a recycling center still works: the 6 tiles the survey
// measures.  In the saved cities incinerators 5 tiles from a road are burning.
// The game goes through a thirtieth of the map every day, in an order made by chance.  Here the
// whole map is done on the first of the month, also in an order made by chance, so garbage that
// finds no room is left in a different part of town each month.
// The ages the game counts for a recycling center's milk containers: the children up to 4
// (SIMECO.DLL 0x10003cd2).
const JUG_AGES = [0, 4];
// What garbage lying in the street does: land value takes it by the game's GarbagePolluteFactor
// (land-value.js), and the people living on such tiles count as living in the worst pollution.

// The garbage figures of an empty city.
const noGarbage = () => ({
  made: 0,
  recycled: 0,
  toEnergy: 0,
  burned: 0,
  buried: 0,
  exported: 0,
  imported: 0,
  vanished: 0,
  left: 0,
  lying: 0,
  lyingTiles: 0,
  littered: 0,
  rate: 0,
  centres: 0,
  capacity: { toEnergy: 0, burned: 0, landfill: 0 },
  held: 0,
  landfillTiles: 0,
  turned: 0,
});

// Methods of Sim (see ./sim.js).
export const garbageHandling = {
  // ----- the city's garbage -----
  // Sets up the figures of a first look at the city's garbage, which changes nothing.  The deals
  // with a neighbour that send garbage away or bring some in are in neighbors.js.
  startGarbage() {
    this.burnt = new Map();
    this.trashStamp = 0;
    this.trash = noGarbage();
    this.landfillStarts = null;
    // the day-by-day share (garbage-pass.js): the month's running sums, what waits in the
    // landfill and its room, the heaps put up or taken away today
    this.dump = null;
    this.tip = null;
    this.heapsMade = new Map();
  },

  // Garbage lying on a tile that is no landfill, in units.
  lyingAt(x, y) {
    const word = this.city.garbageWord(x, y);
    return word & IN_USE ? 0 : word;
  },

  // What a landfill tile holds, in units: 0 on a tile that is no landfill in use.
  heldAt(x, y) {
    const word = this.city.garbageWord(x, y);
    return word & IN_USE ? word & TILE_MOST : 0;
  },

  // Whether a road is within reach of any tile of a building.
  byRoad(building) {
    const N = this.N;
    for (let j = 0; j < (building.d || 1); j++) {
      for (let i = 0; i < (building.w || 1); i++) {
        if (this.roadDist[(building.y + j) * N + building.x + i] !== 255) {
          return true;
        }
      }
    }
    return false;
  },

  // What a Waste to Energy plant or an incinerator can take in a month today, in units: the
  // game's daily figure for 30 days, less with age (SIMECO.DLL 0x10002353), nothing for one that
  // is not occupied or has no road, and nothing for an incinerator without power.
  burnerRoom(building) {
    const daily = this.tuning.holds.burns.get(building.fam);
    if (
      !daily ||
      (building.st & 255) !== OCCUPIED ||
      !this.byRoad(building) ||
      (building.fam === INCINERATOR && !this.lit(building))
    ) {
      return 0;
    }
    return Math.round(daily * PASS_DAYS * this.vigour(building));
  },

  // The share of everybody's garbage the recycling centers take, 0 to 0.45, and how many of them
  // are working (SIMECO.DLL 0x10007fd4).  Each working center takes its percentage of the garbage
  // of the people it serves; both figures fall with age.  Centers are counted until they serve
  // everybody, and the share is of the whole population or of the people served, whichever is
  // more.
  recycling() {
    const { recycles, serves } = this.tuning.garbage;
    const pop = this.stats.pop;
    let served = 0;
    let taken = 0;
    let centres = 0;
    for (const building of this.city.buildings) {
      if (
        building.fam !== RECYCLER ||
        (building.st & 255) !== OCCUPIED ||
        !this.lit(building) ||
        !this.byRoad(building)
      ) {
        continue;
      }
      centres++;
      if (served < pop || served === 0) {
        const vigour = this.vigour(building);
        const reach = Math.round(serves * vigour);
        served += reach;
        taken += (recycles * vigour * reach) / 100;
      }
    }
    return { rate: served > 0 ? taken / Math.max(pop, served) : 0, centres };
  },

  // A look at a month of garbage, which changes nothing: what every tile would make, with the
  // recycling and the ordinances taken off and the rest sent to the burners, the landfill and
  // the neighbour, all at once.  The figures of a city just opened or after a deal began or
  // ended, until the first month the days fill in (garbage-pass.js) is closed.
  // Fills this.trash (all in units a month):
  //   made, recycled, toEnergy, burned, buried, exported, vanished, left (found no room this
  //   month), imported; lying and lyingTiles (all the garbage in the streets), littered (the share
  //   of the people living on such tiles), rate (recycling, 0 to 0.45), centres,
  //   capacity { toEnergy, burned, landfill }, held (in the landfill today), landfillTiles,
  //   turned (0)
  // and this.burnt, what each burner would take.
  garbageMonth() {
    const { city, N, tuning } = this;
    const size = N * N;
    const half = N >> 1;
    const out = noGarbage();
    const settings = tuning.garbage;
    const laws = this.ordSettings.garbage;
    // every tile: what lies or is held there, and what it is to the landfill
    const amount = new Uint16Array(size);
    const landfill = new Uint8Array(size);
    const open = new Uint8Array(size);
    let tiles = 0;
    let room = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const k = y * N + x;
        amount[k] = city.garbageWord(x, y) & TILE_MOST;
        const state = this.landfillState(x, y);
        if (state) {
          landfill[k] = 1;
          out.landfillTiles++;
          if (state === 2) {
            open[k] = 1;
            tiles++;
          }
        }
      }
    }
    for (let k = 0; k < size; k++) {
      room += open[k] ? TILE_MOST - amount[k] : 0;
    }
    // what every square of four tiles makes
    const source = new Int32Array(half * half);
    for (const building of city.buildings) {
      const makes = tuning.trash.get(building.fam);
      if (!makes || (building.st & 255) !== OCCUPIED) {
        continue;
      }
      for (let j = 0; j < (building.d || 1); j++) {
        for (let i = 0; i < (building.w || 1); i++) {
          source[((building.y + j) >> 1) * half + ((building.x + i) >> 1)] += makes;
        }
      }
    }
    // the burners, in the order the city lists them: Waste to Energy plants are filled first
    const burners = [];
    this.burnt = new Map();
    for (const fam of [WASTE_TO_ENERGY, INCINERATOR]) {
      for (const building of city.buildings) {
        if (building.fam === fam) {
          const most = this.burnerRoom(building);
          out.capacity[fam === INCINERATOR ? 'burned' : 'toEnergy'] += most;
          this.burnt.set(building, 0);
          if (most > 0) {
            burners.push({ building, left: most });
          }
        }
      }
    }
    let first = 0;
    const burn = (units) => {
      while (units > 0 && first < burners.length) {
        const burner = burners[first];
        const take = Math.min(burner.left, units);
        burner.left -= take;
        units -= take;
        this.burnt.set(burner.building, this.burnt.get(burner.building) + take);
        out[burner.building.fam === INCINERATOR ? 'burned' : 'toEnergy'] += take;
        if (!burner.left) {
          first++;
        }
      }
      return units;
    };
    let buried = 0;
    const bury = (units) => {
      const take = Math.min(room, units);
      room -= take;
      buried += take;
      return units - take;
    };
    let grace = settings.grace;
    const exporting = !!this.dealOf(EXPORT_GARBAGE);
    // Gets rid of an amount; returns what found no room (SIMECO.DLL 0x100094a2).
    const dispose = (units) => {
      units = bury(burn(units));
      if (units > 0 && exporting) {
        out.exported += units;
        return 0;
      }
      const gone = Math.min(grace, units);
      grace -= gone;
      out.vanished += gone;
      return units - gone;
    };
    const { rate, centres } = this.recycling();
    out.rate = rate;
    out.centres = centres;
    const everywhere = EVERYWHERE.filter((key) => this.enacted(key)).map((key) => laws[key]);
    // the squares that have something, in an order made by chance
    const squares = [];
    for (let c = 0; c < half * half; c++) {
      const x = (c % half) * 2;
      const y = ((c / half) | 0) * 2;
      const k = y * N + x;
      if (source[c] > 0 || amount[k] || amount[k + 1] || amount[k + N] || amount[k + N + 1]) {
        squares.push(c);
      }
    }
    const rnd = mulberry((this.day * 2654435761) >>> 0);
    for (let i = squares.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [squares[i], squares[j]] = [squares[j], squares[i]];
    }
    const four = [];
    for (const c of squares) {
      const x0 = (c % half) * 2;
      const y0 = ((c / half) | 0) * 2;
      four.length = 0;
      for (const k of [y0 * N + x0, y0 * N + x0 + 1, (y0 + 1) * N + x0, (y0 + 1) * N + x0 + 1]) {
        if (!landfill[k]) {
          four.push(k);
        }
      }
      if (!four.length) {
        continue;
      }
      let made = source[c];
      for (const percent of everywhere) {
        made -= Math.trunc((made * percent) / 100);
      }
      for (const k of four) {
        const key = BY_ZONE[city.zoneAt(k % N, (k / N) | 0)];
        if (key && this.enacted(key)) {
          made -= Math.trunc((made * laws[key]) / (100 * four.length));
        }
      }
      out.made += made;
      const share = Math.trunc(made / four.length);
      for (const k of four) {
        const recycled = Math.round(share * rate);
        out.recycled += recycled;
        const was = amount[k];
        const stays = dispose(share - recycled + was);
        amount[k] = Math.min(TILE_MOST, stays);
        out.left += Math.max(0, amount[k] - was);
      }
    }
    // a neighbour's garbage: burned first, then buried; what finds no room is tipped out in town
    const deal = this.dealOf(IMPORT_GARBAGE);
    if (deal) {
      out.imported = deal.size;
      let rest = bury(burn(deal.size));
      for (const c of squares) {
        if (rest <= 0) {
          break;
        }
        const k = ((c / half) | 0) * 2 * N + (c % half) * 2;
        if (!landfill[k]) {
          const take = Math.min(TILE_MOST - amount[k], rest);
          amount[k] += take;
          rest -= take;
          out.left += take;
        }
      }
    }
    out.buried = buried;
    for (let k = 0; k < size; k++) {
      if (landfill[k]) {
        out.held += amount[k];
      } else if (amount[k]) {
        out.lying += amount[k];
        out.lyingTiles++;
      }
    }
    out.capacity.landfill = tiles * TILE_MOST;
    // the share of the people who live with garbage at the door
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
          const k = (building.y + j) * N + building.x + i;
          if (!landfill[k] && amount[k] > 0) {
            found = true;
            dirty += units;
          }
        }
      }
    }
    out.littered = homes ? dirty / homes : 0;
    this.trash = out;
    this.trashStamp++;
    this.folk = null;
  },

  // What a garbage building took in last month, in units: a burner what it burned, a working
  // recycling center its share of what was recycled, a heap on a landfill tile that can take
  // garbage its tile's share of what was buried.  It is what sends the garbage trucks to it
  // (motion/trucks.js).
  carted(building) {
    const fam = building.fam;
    if (fam === HEAP) {
      const { buried, capacity } = this.trash;
      const open = this.landfillState(building.x, building.y) === 2;
      return open && capacity.landfill ? (buried * TILE_MOST) / capacity.landfill : 0;
    }
    if (fam === RECYCLER) {
      const working =
        (building.st & 255) === OCCUPIED && this.lit(building) && this.byRoad(building);
      return working && this.trash.centres ? this.trash.recycled / this.trash.centres : 0;
    }
    return this.burnt.get(building) || 0;
  },

  // The Query window's two figures for a recycling center: whether the city's centers take the
  // full share of its garbage (the game's test: the share in whole percent is at least the
  // setting's 45), and the milk containers this one handles in a month (see JUG_AGES).
  recyclerFigures(building) {
    const working = (building.st & 255) === OCCUPIED && this.lit(building) && this.byRoad(building);
    return {
      adequate: Math.round(this.recycling().rate * 100) >= this.tuning.garbage.recycles,
      jugs: working
        ? Math.round(
            (Math.round(this.stats.pop * this.ageShare(...JUG_AGES)) *
              this.tuning.garbage.recycles *
              this.vigour(building)) /
              100,
          )
        : 0,
    };
  },
};
