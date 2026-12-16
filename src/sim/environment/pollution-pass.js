// The pollution layer's day (SIMECO.DLL 0x10008249, called once a day through 0x1000821a; read
// from the code, docs/systems/AIR-POLLUTION-NOTES.md has the addresses).
//
// The game does not go over the whole map at once.  It keeps a list of every square of 2 x 2
// tiles in a shuffled order (0x1000a3eb) and each day takes the next squares from it: the map's
// squares over UpdatePeriod (30), so every square has its turn once in 30 days, on a day of its
// own.  At its turn a square's air and water move one step toward what their sources make
// (air-pollution.js airSquare, water-pollution.js foulSquare).  When the list is done it is
// shuffled anew.  A saved city does not keep the list: the game starts a new one when a city is
// opened, as is done here.
import { mulberry } from '../random.js';

// The days between two countings of what the city's sources add to every square.  The game keeps
// those sums up to date building by building; here they are added up afresh when the city has
// changed, no more often than this (and at each turn of a month), which a square's own turn
// once in 30 days hides.
const SUMS_DAYS = 5;

// Methods of Sim (see ./sim.js).
export const pollutionPass = {
  // Sets the pass up as the simulation starts: a new shuffled list, the water's month opened
  // (water-pollution.js foulOpen) and nothing counted yet for the air's.
  startPollution(seed) {
    this.dirt = {
      rnd: mulberry(seed >>> 0),
      order: null,
      at: 0,
      water: this.foulOpen(),
      air: null,
      seen: null,
      since: this.day,
      airRun: 0,
    };
  },

  // The squares the pass takes in a day (0x10006031): the map's tiles over four times
  // UpdatePeriod, at least one.
  pollutionShare() {
    return Math.max(1, Math.trunc((this.N * this.N) / (4 * this.tuning.pollutionPeriod)));
  },

  // The list of the map's squares in a new shuffled order (0x1000a3eb).
  pollutionOrder() {
    const dirt = this.dirt;
    const half = this.N >> 1;
    const order = dirt.order || new Uint32Array(half * half);
    for (let k = 0; k < order.length; k++) {
      order[k] = k;
    }
    for (let k = order.length - 1; k > 0; k--) {
      const other = Math.floor(dirt.rnd() * (k + 1));
      const kept = order[k];
      order[k] = order[other];
      order[other] = kept;
    }
    dirt.order = order;
    dirt.at = 0;
  },

  // The turn of a month: the water's month is closed, with what the treatment plants took, and a
  // new one opened; the air's total of the month becomes the history's figure.
  pollutionTurn() {
    const dirt = this.dirt;
    this.foulClose(dirt.water);
    dirt.water = this.foulOpen();
    dirt.air = null;
    this.airTotal = dirt.airRun;
    dirt.airRun = 0;
    dirt.seen = this.stamp();
    dirt.since = this.day;
  },

  // The pass's day: the next squares of the list have their turn, water and air.  Returns how
  // many tiles with a building had litter come or go (the picture changes).
  pollutionDay() {
    const dirt = this.dirt;
    const half = this.N >> 1;
    const stamp = this.stamp();
    if (dirt.seen !== stamp && this.day - dirt.since >= SUMS_DAYS) {
      dirt.water.sums = this.foulSums();
      dirt.air = null;
      dirt.seen = stamp;
      dirt.since = this.day;
    }
    dirt.water.laws = this.foulLaws();
    if (!dirt.air) {
      dirt.air = this.airSums();
    }
    const laws = this.airLaws();
    const flags = this.network().flags;
    const garbage = !!this.dump;
    if (garbage) {
      this.garbageDayOpen();
    }
    for (let left = this.pollutionShare(); left > 0; left--) {
      if (!dirt.order || dirt.at >= dirt.order.length) {
        this.pollutionOrder();
      }
      const k = dirt.order[dirt.at++];
      const sx = k % half;
      const sy = (k - sx) / half;
      this.foulSquare(sx, sy, dirt.water);
      // the square's month of garbage, made and got rid of (garbage-pass.js); after the water,
      // which takes what lay on the tiles before
      if (garbage) {
        this.garbageSquare(sx, sy);
      }
      const air = this.squareAir(sx, sy, dirt.air[k], laws, flags);
      dirt.airRun += air;
      this.airSquare(sx, sy, air);
    }
    this.grimy = null;
    if (garbage) {
      this.garbageDayClose();
      return this.dump.turned;
    }
    return 0;
  },
};
