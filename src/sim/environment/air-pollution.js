// SimCity 3000 Unlimited - air pollution: what it is on every square of the map and how it moves
// from month to month.  docs/systems/AIR-POLLUTION-NOTES.md has the rules, where each was read in
// the game's code and how they fit the saved cities.
//
// The game keeps the air's pollution beside the water's, for every square of 2 x 2 tiles, and a
// saved city has it (City.pollutionWord, bits 15 to 29).  Once in 30 days each square moves toward
// a quarter of what its sources add to its four tiles, with the traffic on its roads and highways,
// by at most an eighth of MaxAirPolluteForUI either way (SIMECO.DLL 0x10008249, the pass that also
// moves the water; read with sc3kre's notes, sc3kre re/analysis/SIMECO.md).  The pass takes a
// thirtieth of the squares each day (pollution-pass.js).
import { LANDFILL_ZONE } from '../utilities/landfill.js';
import { HIGHWAY_TILE, ROAD_TILE } from '../transport/traffic.js';
import { pollutionSums } from './water-pollution.js';

// A square's air pollution is bits 15 to 29 of its number in the file.
export const AIR_SHIFT = 15;
const AIR_MOST = 0x7fff;
export const AIR_BITS = AIR_MOST << AIR_SHIFT;

// The most a square's air may move at its turn either way is MaxAirPolluteForUI over this
// (0x1000827b: shifted right by 3).
const STEP_SHARE = 8;

// The car smogging ordinance takes its percentage of a tile's traffic air over this, a quarter of
// what the percentage says (0x100087aa divides by 400, not 100).
const SMOG_SHARE = 400;

// The zones whose tiles the leaf burning ban counts: light and medium homes, not dense ones
// (0x10008695).
const LEAF_ZONES = new Set([1, 2]);

// A whole number as the game's code leaves it after a division: cut toward nothing.
const toZero = (v) => Math.trunc(v);

// Where a square's air heads for, from its squareAir: a quarter of it, between 0 and 32,767.
export const airTarget = (air) => Math.min(AIR_MOST, Math.max(0, toZero(air / 4)));

// Methods of Sim (see ./sim.js).
export const airPollution = {
  // Air pollution on a tile, 0 to 32,767, as the game keeps it for the tile's square.  The water's
  // is foulAt (water-pollution.js).
  airAt(x, y) {
    return (this.city.pollutionWord(x >> 1, y >> 1) & AIR_BITS) >>> AIR_SHIFT;
  },

  // The traffic the air counts on a tile: the busier of what the game shows on its road and on its
  // highway, where it has one (SimTransit.dll 0x10006d17 asked for roads and highways); railways
  // and the subway count nothing.
  airTraffic(flags, x, y) {
    const k = y * this.N + x;
    const f = flags[k];
    let t = f & ROAD_TILE ? this.jam.shown[0][k] : 0;
    if (f & HIGHWAY_TILE) {
      t = Math.max(t, this.jam.shown[1][k]);
    }
    return t;
  },

  // What the pass makes of one square's air before it moves: the sum of its sources less
  // the clean air ordinance and the polluters' fee, one after the other; less the leaf burning
  // ban's share for each tile of light or medium homes and landfill gas recovery's for each tile
  // of landfill; plus each tile's traffic x TrafficAirFactor, less car smogging's share of it.
  // `sum` is the square's figure from pollutionSums, `laws` the ordinances' percentages in force
  // (0 for one not in force).  The game heads for a quarter of this, between 0 and 32,767.
  squareAir(sx, sy, sum, laws, flags) {
    const { city } = this;
    let air = sum;
    air += toZero((air * laws.cleanAir) / -100);
    air += toZero((air * laws.polluterFee) / -100);
    const after = air;
    let counted = 0;
    for (let k = 0; k < 4; k++) {
      if (city.zoneAt(sx * 2 + (k & 1), sy * 2 + (k >> 1)) !== LANDFILL_ZONE) {
        counted++;
      }
    }
    const factor = this.tuning.trafficAir;
    for (let k = 0; k < 4; k++) {
      const x = sx * 2 + (k & 1);
      const y = sy * 2 + (k >> 1);
      const zone = city.zoneAt(x, y);
      if (laws.leaves && LEAF_ZONES.has(zone)) {
        air += toZero((laws.leaves * after) / (counted * -100));
      } else if (laws.gas && zone === LANDFILL_ZONE) {
        air += toZero((laws.gas * air) / ((counted - 4) * 100));
      }
      const traffic = this.airTraffic(flags, x, y);
      air += traffic * factor;
      if (laws.smog && traffic) {
        air -= Math.floor((laws.smog * traffic * factor) / SMOG_SHARE);
      }
    }
    return air;
  },

  // The ordinances' percentages that act on the air, 0 for one not in force.
  airLaws() {
    const by = (key, figure) => (this.enacted(key) ? figure : 0);
    const { air, landfillAir, trafficAir } = this.ordSettings;
    return {
      cleanAir: by('cleanAir', air.cleanAir),
      polluterFee: by('polluterFee', air.polluterFee),
      leaves: by('leaves', air.leaves),
      gas: by('gas', landfillAir.gas),
      smog: by('smog', trafficAir.smog),
    };
  },

  // What the city's sources add to the air of every square (pollutionSums).
  airSums() {
    const { city, N } = this;
    return pollutionSums(
      N,
      city.buildings,
      (x, y) => city.floraAt(x, y),
      this.tuning.air,
      this.auraSettings.parents,
    );
  },

  // squareAir for every square of the city as it stands: Int32Array, a square's figure at
  // sy * (N / 2) + sx.
  airMade() {
    const half = this.N >> 1;
    const sums = this.airSums();
    const laws = this.airLaws();
    const flags = this.network().flags;
    const made = new Int32Array(half * half);
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        const k = sy * half + sx;
        made[k] = this.squareAir(sx, sy, sums[k], laws, flags);
      }
    }
    return made;
  },

  // One square's turn in the pass over the air (0x10008249; the game goes over a thirtieth of the
  // map's squares each day, pollution-pass.js): it moves toward a quarter of `air`, its squareAir,
  // between 0 and 32,767, by at most an eighth of MaxAirPolluteForUI.
  airSquare(sx, sy, air) {
    const city = this.city;
    const step = Math.floor(this.tuning.airMost / STEP_SHARE);
    const target = airTarget(air);
    const word = city.pollutionWord(sx, sy);
    const now = (word & AIR_BITS) >>> AIR_SHIFT;
    const next =
      now < target ? now + Math.min(target - now, step) : now - Math.min(now - target, step);
    if (next !== now) {
      city.setPollutionWord(sx, sy, ((word & ~AIR_BITS) | (next << AIR_SHIFT)) >>> 0);
    }
  },

  // The whole map's pass over the air at once, as a month of the game's days makes it: every
  // square has its turn once.  Returns the city's total of squareAir, what the game adds to its
  // history.
  airMonth() {
    const half = this.N >> 1;
    const made = this.airMade();
    let total = 0;
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        const air = made[sy * half + sx];
        total += air;
        this.airSquare(sx, sy, air);
      }
    }
    // kept for the history's pollution figure (history.js)
    this.airTotal = total;
    return total;
  },
};
