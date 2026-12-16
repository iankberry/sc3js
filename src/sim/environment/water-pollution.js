// SimCity 3000 Unlimited - polluted water: what it is on every square of the map, what it does to
// a pump, and what a water treatment plant takes off it.  docs/systems/WATER-POLLUTION-NOTES.md has the
// rules, where each was read in the game's code and how they fit the saved cities.
//
// The game keeps the water's pollution for every square of 2 x 2 tiles, and a saved city has it
// (City.pollutionWord).  Once in 30 days each square moves toward a quarter of what its sources
// add to its four tiles, quickly up and slowly down; the treatment plants take their share off
// on the way.  A pump gives less the more polluted its square is.
import { dateOf, dayOf } from '../../city/calendar.js';
import { FLORA, forKind } from '../growth/aura.js';
import { TILE_MOST } from '../utilities/landfill.js';
import { OCCUPIED } from '../rules.js';
import { tilesApart } from './trees.js';

// the three kinds of building that give water, and the treatment plant
export const PUMP = 12810;
export const WATER_TOWER = 12840;
export const DESALINATION = 12830;
export const TREATMENT = 12820;

// A square's water pollution is the low 15 bits of its number in the file; bit 30 marks salt water.
const FOUL_BITS = 0x7fff;
const SALT_BIT = 0x40000000;

// The months of a pass over the map are taken as 30 days, as the game's are: a treatment plant
// takes its daily figure 30 times in a month (SIMUTIL.DLL 0x100015ac).
const TREATMENT_DAYS = 30;

// How much of a rise or fall a square may make at its turn: a twelfth of the game's
// MaxWaterPolluteForUI up, a hundred and twentieth down (SIMECO.DLL 0x10008aab, 0x1000825c).
const RISE_SHARE = 12;
const FALL_SHARE = 120;

// Garbage on a tile adds this much to its water at the most, at a full tile (SIMECO.DLL
// 0x10008758).
const GARBAGE_FOULS = 8;

// The figures a treatment plant keeps among its own in a saved city: what it can take in a day
// today, what it has taken this month, what it took last month, whether it is worn out.
const TREATS_TODAY = 0x0351d624;
const TREATED_SO_FAR = 0x0351d625;
const TREATED_LAST = 0x0351d626;

// The ordinances that take a percentage off the water's pollution, in the order the game applies
// them.
const FOUL_LAWS = ['corps', 'polluterFee', 'lawns'];

// A whole number as the game's code leaves it after a division: cut toward nothing.
const whole = (v) => Math.trunc(v);

// what the trees added last time, by the table's figure for trees: { stand, sums } (pollutionSums)
const treeShares = new WeakMap();
// what the buildings added last time, by the table: { N, keys, figures, sums } (pollutionSums)
const buildingShares = new WeakMap();
const same = (a, b) => {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
};

// What every source of a city adds to its squares of 2 x 2 tiles, as the game adds it up (SIMECO.DLL
// 0x10009929): Int32Array, a square's figure at sy * (N / 2) + sx, the sum over its four tiles.
// Every occupied building whose kind, or the nearest kind above it in the game's tree, is in
// `table` (kind -> [amount, reach]) adds its amount to each tile it stands on, and to each tile
// within its reach `amount x (reach - distance + 1) / (reach + 1)`, cut to a whole number; the
// distance is from its walls, the longer way plus half the shorter.  A building going up, an
// abandoned one and a ruin add nothing.  A tile of trees is a source like any other (kind 300).
// It gives the saved sums of the water and of the air to the unit.
export function pollutionSums(N, buildings, floraAt, table, parents) {
  const half = N >> 1;
  const sums = new Int32Array(half * half);
  const shares = new Map();
  const sharesOf = (amount, reach) => {
    const key = amount * 64 + reach;
    let list = shares.get(key);
    if (!list) {
      list = new Int32Array(2 * reach + 2);
      for (let distance = 0; distance <= reach; distance++) {
        list[distance] = whole((amount * (reach - distance + 1)) / (reach + 1));
      }
      shares.set(key, list);
    }
    return list;
  };
  const add = (x, y, width, depth, [amount, reach], into = sums, times = 1) => {
    const share = sharesOf(amount, reach);
    const x1 = Math.min(N - 1, x + width - 1 + reach);
    const y1 = Math.min(N - 1, y + depth - 1 + reach);
    for (let ty = Math.max(0, y - reach); ty <= y1; ty++) {
      const dy = ty < y ? y - ty : ty >= y + depth ? ty - y - depth + 1 : 0;
      const row = (ty >> 1) * half;
      for (let tx = Math.max(0, x - reach); tx <= x1; tx++) {
        const dx = tx < x ? x - tx : tx >= x + width ? tx - x - width + 1 : 0;
        const distance = tilesApart(dx, dy);
        if (distance <= reach) {
          into[row + (tx >> 1)] += times * share[distance];
        }
      }
    }
  };
  const trees = table.get(FLORA);
  if (trees) {
    // the trees' share is the same while the trees are: kept, by where trees stand, from the last
    // time (the sums are whole numbers, so adding the trees' share first changes nothing)
    const stand = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        stand[y * N + x] = floraAt(x, y) ? 1 : 0;
      }
    }
    const kept = treeShares.get(trees);
    if (kept && kept.stand.length === stand.length && same(kept.stand, stand)) {
      sums.set(kept.sums);
    } else {
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          if (stand[y * N + x]) {
            add(x, y, 1, 1, trees);
          }
        }
      }
      treeShares.set(trees, { stand, sums: sums.slice() });
    }
  }
  // the buildings' share: what they added last time, less what of it has gone and with what is
  // new (whole numbers again, so the order they are added in changes nothing).  Each source is
  // kept as one number: its place, its size and its figure (by its place in `figures`)
  let kept = buildingShares.get(table);
  if (!kept || kept.N !== N) {
    kept = { N, keys: new Float64Array(0), figures: [], sums: new Int32Array(half * half) };
    buildingShares.set(table, kept);
  }
  const figures = kept.figures;
  const list = [];
  for (const building of buildings) {
    const figure = (building.st & 255) === OCCUPIED && forKind(table, parents, building.fam);
    if (figure) {
      let f = figures.indexOf(figure);
      if (f < 0) {
        f = figures.push(figure) - 1;
      }
      const size = (building.w || 1) * 64 + (building.d || 1);
      list.push(((f * 4096 + size) * 1024 + building.y) * 1024 + building.x);
    }
  }
  const keys = Float64Array.from(list);
  if (keys.length !== kept.keys.length || !same(keys, kept.keys)) {
    const counts = new Map();
    for (const key of kept.keys) {
      counts.set(key, (counts.get(key) || 0) - 1);
    }
    for (const key of keys) {
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    for (const [key, times] of counts) {
      if (times) {
        const x = key % 1024;
        const y = Math.floor(key / 1024) % 1024;
        const size = Math.floor(key / 1048576) % 4096;
        const f = Math.floor(key / 4294967296);
        add(x, y, Math.floor(size / 64), size % 64, figures[f], kept.sums, times);
      }
    }
    kept.keys = keys;
  }
  for (let i = 0; i < sums.length; i++) {
    sums[i] += kept.sums[i];
  }
  return sums;
}

// Whether a tile is a pond: all four of its corners lie exactly at the water's height, which is
// what the game's Place Water tool leaves.
const pondAt = (city, x, y) =>
  x >= 0 &&
  y >= 0 &&
  x < city.N &&
  y < city.N &&
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].every(([dx, dy]) => city.landAt(x + dx, y + dy) === city.waterAt(x + dx, y + dy));

// Whether a pump counts a tile as water: one with a corner at or under the water.  Round a pond
// the game counts one row more, the three tiles two rows before the pond in y.  That row is not
// read from the game's code: it is what the answers kept in the saved cities ask for (73 pumps
// in five cities stand so, in rows three tiles from their ponds, and give all their water).
const waterTile = (city, editor, x, y) =>
  editor.touchesWater(x, y) ||
  pondAt(city, x - 1, y + 2) ||
  pondAt(city, x, y + 2) ||
  pondAt(city, x + 1, y + 2);

// How a pump or a desalination plant of `width` by `depth` tiles at (x, y) stands to its water
// (SIMUTIL.DLL 0x1000f771, 0x1000f57d): 0 beside it, 1 two tiles from it, 3 without any.  A pump
// wants fresh water on the ring of tiles round the tile it is listed at, or failing that on the
// ring two tiles out; a desalination plant wants salt water on the ring round its tiles.  A saved
// city keeps the answer with each pump, and this gives it for all but one of the 1,865 pumps.
export function standsToWater(city, editor, fam, x, y, width, depth) {
  const N = city.N;
  const ring = (x0, y0, x1, y1, salt) => {
    const found = (tx, ty) =>
      tx >= 0 &&
      ty >= 0 &&
      tx < N &&
      ty < N &&
      waterTile(city, editor, tx, ty) &&
      ((city.pollutionWord(tx >> 1, ty >> 1) & SALT_BIT) !== 0) === salt;
    for (let tx = x0; tx <= x1; tx++) {
      if (found(tx, y0) || found(tx, y1)) {
        return true;
      }
    }
    for (let ty = y0; ty <= y1; ty++) {
      if (found(x0, ty) || found(x1, ty)) {
        return true;
      }
    }
    return false;
  };
  if (fam === DESALINATION) {
    return ring(x - 1, y - 1, x + width, y + depth, true) ? 0 : 3;
  }
  return ring(x - 1, y - 1, x + 1, y + 1, false)
    ? 0
    : ring(x - 2, y - 2, x + 2, y + 2, false)
      ? 1
      : 3;
}

// Methods of Sim (see ./sim.js).
export const waterPollution = {
  // ----- polluted water -----
  // Sets up what the water's pollution needs before the first month: the treatment plants' last
  // month from the city's file, and a look at what the city makes today, which changes nothing.
  startFoul() {
    this.foul = { made: 0, cleaned: 0, room: 0, plants: 0, lastMade: 0, lastCleaned: 0 };
    for (const building of this.city.buildings) {
      if (building.fam === TREATMENT && building.props) {
        this.foul.lastCleaned += building.props.get(TREATED_LAST) || 0;
      }
    }
  },

  // Water pollution on a tile: the figure of its square.
  foulAt(x, y) {
    return this.city.pollutionWord(x >> 1, y >> 1) & FOUL_BITS;
  },

  // Whether the water on a tile is salt water.
  saltAt(x, y) {
    return (this.city.pollutionWord(x >> 1, y >> 1) & SALT_BIT) !== 0;
  },

  // A building's age in whole months as the game counts it, this month less the month it was
  // built in (SIMUTIL.DLL 0x10001757), or null where nothing says when it was built.
  monthsOld(building) {
    const born =
      building.year !== undefined
        ? dayOf(building.year, 1, 1) + Math.max(1, building.yday || 1) - 1
        : building.born;
    if (born === undefined) {
      return null;
    }
    const from = dateOf(born);
    const now = dateOf(this.day);
    return Math.max(0, (now.y - from.y) * 12 + now.m - from.m);
  },

  // What is left of a figure at a building's age, in whole numbers as the game works it out: all
  // of it until the decline starts, then less in a straight line, nothing at the end of its life
  // (SIMUTIL.DLL 0x1000f771 for a pump, 0x100025a3 for a treatment plant).
  wornTo(building, full) {
    const range = this.span(building);
    const months = this.monthsOld(building);
    if (!range || months === null || months < range.decline) {
      return full;
    }
    if (months >= range.life) {
      return 0;
    }
    return Math.max(
      0,
      full - whole(((months - range.decline) * full) / (range.life - range.decline)),
    );
  },

  // How a pump or a desalination plant stands to its water today (standsToWater).
  waterBy(building) {
    return standsToWater(
      this.city,
      this.editor,
      building.fam,
      building.x,
      building.y,
      building.w || 1,
      building.d || 1,
    );
  },

  // Whether any pump, tower or desalination plant with power gives another amount today than
  // the last survey counted: the water under it grew dirtier or cleaner, or it is a month older.
  pumpsMoved() {
    for (const [building, gave] of this.output) {
      if (this.tuning.water.make.has(building.fam) && this.lit(building)) {
        if (this.waterGiven(building) !== gave) {
          return true;
        }
      }
    }
    return false;
  },

  // What a pump, a water tower or a desalination plant with power gives today, by the game's
  // rule and in its whole numbers (SIMUTIL.DLL 0x1000f771).  A pump two tiles from the water
  // gives the game's WaterPumpDistanceFactor in percent (20), one without water nothing; the
  // pollution of the water under it takes its share, all of it at MaxWaterPolluteForUI (11,000);
  // then age.
  waterGiven(building) {
    const { tuning } = this;
    let gives = tuning.water.make.get(building.fam) || 0;
    if (building.fam !== WATER_TOWER) {
      const by = this.waterBy(building);
      if (by === 3) {
        return 0;
      }
      if (by === 1) {
        gives = whole((tuning.water.far * gives) / 100);
      }
    }
    const most = tuning.foulMost;
    const foul = this.foulAt(building.x, building.y);
    gives = most > foul ? whole(((most - foul) * gives) / most) : 0;
    return this.wornTo(building, gives);
  },

  // The share of its full output that polluted water leaves a pump, 1 to 0.
  foulShare(building) {
    const most = this.tuning.foulMost;
    return Math.max(0, most - this.foulAt(building.x, building.y)) / most;
  },

  // Whether a treatment plant is joined to the pipes: water, or a pipe that could carry it, comes
  // to the tile it is listed at.  The game asks its water layer the same of that tile, for the
  // plant's work and for the Query window's row (SIMUTIL.DLL 0x10002619, 0x100021b7).
  piped(building) {
    return this.watered[building.y * this.N + building.x] !== 0;
  },

  // What a water treatment plant can take off the water in a day today (SIMUTIL.DLL 0x100025a3):
  // the game's OptimalPollutionCap (60,000), less with age; nothing without power, away from the
  // pipes or when it is not occupied.
  treatsToday(building) {
    if ((building.st & 255) !== OCCUPIED || !this.lit(building) || !this.piped(building)) {
      return 0;
    }
    return this.wornTo(building, this.tuning.holds.treats);
  },

  // What the Query window says of a treatment plant: { capacity, usage } a day, the usage being
  // what it took in the last month it worked through.
  treatmentFigures(building) {
    return {
      capacity: this.treatsToday(building),
      usage: Math.round(
        ((building.props && building.props.get(TREATED_LAST)) || 0) / TREATMENT_DAYS,
      ),
    };
  },

  // The pass over the water (SIMECO.DLL 0x10008249).  The game goes over a thirtieth of the
  // map's squares each day (pollution-pass.js) and keeps the month's figures as it goes; here
  // that is foulOpen as a month begins, foulSquare for each square whose turn it is, and
  // foulClose as the month ends.  For every square of 2 x 2 tiles:
  //   - what its sources add (pollutionSums), less the percentage of each ordinance in force, one
  //     after another;
  //   - garbage lying on its tiles adds a little;
  //   - the treatment plants take what they have room for.  When they had too little room last
  //     month for all the city made, every square is cleaned by last month's share and not the
  //     first squares wholly;
  //   - a quarter of what is left is where the square is headed, and it moves there by at most
  //     the pass's rise or fall.  A square that falls to nothing stays at 1 while it or the
  //     square before it in either direction was above 1.
  // What was taken is counted to the plants in the order the city lists them as the month ends.
  //
  // foulOpen: a month's figures as it begins: { sums, laws, plants, room, left, made, cleaned,
  // rise, fall, lastMade, lastCleaned }.
  foulOpen() {
    const { city, tuning } = this;
    const plants = [];
    let room = 0;
    for (const building of city.buildings) {
      if (building.fam === TREATMENT) {
        const most = this.treatsToday(building) * TREATMENT_DAYS;
        plants.push({ building, most });
        room += most;
      }
    }
    const before = this.foul;
    return {
      sums: this.foulSums(),
      laws: this.foulLaws(),
      plants,
      room,
      left: room,
      made: 0,
      cleaned: 0,
      rise: Math.floor(tuning.foulMost / RISE_SHARE),
      fall: Math.floor(tuning.foulMost / FALL_SHARE),
      lastMade: before.lastMade,
      lastCleaned: before.lastCleaned,
    };
  },

  // What the city's sources add to the water of every square (pollutionSums).
  foulSums() {
    const { city, N, tuning } = this;
    const floraAt = (x, y) => city.floraAt(x, y);
    return pollutionSums(N, city.buildings, floraAt, tuning.foul, this.auraSettings.parents);
  },

  // The percentages the ordinances in force take off the water's pollution, in the game's order.
  foulLaws() {
    return FOUL_LAWS.filter((key) => this.enacted(key)).map(
      (key) => this.ordSettings.foul[key] || 0,
    );
  },

  // One square's turn in the pass (see above).  With `keep` false the square is left as it is and
  // only the month's figures are counted.
  foulSquare(sx, sy, pass, keep = true) {
    const city = this.city;
    let water = pass.sums[sy * (this.N >> 1) + sx];
    for (const percent of pass.laws) {
      water += whole((water * percent) / -100);
    }
    for (let k = 0; k < 4; k++) {
      const lying = city.garbageWord(sx * 2 + (k & 1), sy * 2 + (k >> 1)) & TILE_MOST;
      water += Math.floor((lying * GARBAGE_FOULS) / TILE_MOST);
    }
    pass.made += water;
    if (pass.left > 0 && water > 0) {
      let take = pass.left;
      if (pass.lastMade > 0 && pass.lastCleaned > 0 && pass.left <= pass.lastCleaned) {
        take = Math.round((pass.lastCleaned / pass.lastMade) * water) || 1;
      }
      take = Math.min(take, water, pass.left);
      pass.cleaned += take;
      water -= take;
      pass.left -= take;
    }
    if (!keep) {
      return;
    }
    const foulOf = (x, y) => city.pollutionWord(x, y) & FOUL_BITS;
    const target = Math.min(FOUL_BITS, Math.max(0, whole(water / 4)));
    const word = city.pollutionWord(sx, sy);
    const now = word & FOUL_BITS;
    let next = now;
    if (now < target) {
      next = now + Math.min(target - now, pass.rise);
    } else if (now > target) {
      next = now - Math.min(now - target, pass.fall);
      if (
        next === 0 &&
        (now > 1 || (sx > 0 && foulOf(sx - 1, sy) > 1) || (sy > 0 && foulOf(sx, sy - 1) > 1))
      ) {
        next = 1;
      }
    }
    if (next !== now) {
      city.setPollutionWord(sx, sy, ((word & ~FOUL_BITS) | next) >>> 0);
    }
  },

  // A month's end: what was taken is counted to the plants, and the month's figures become
  // this.foul: made, cleaned, room (the plants', for the month), plants (working), and lastMade
  // and lastCleaned for the month after.
  foulClose(pass) {
    const city = this.city;
    let given = pass.cleaned;
    for (const plant of pass.plants) {
      const took = Math.min(plant.most, given);
      given -= took;
      city.setProp(plant.building, TREATS_TODAY, plant.most / TREATMENT_DAYS);
      city.setProp(plant.building, TREATED_SO_FAR, 0);
      city.setProp(plant.building, TREATED_LAST, took);
    }
    this.foul = {
      made: pass.made,
      cleaned: pass.cleaned,
      room: pass.room,
      plants: pass.plants.filter((plant) => plant.most > 0).length,
      lastMade: pass.made,
      lastCleaned: pass.cleaned,
    };
    this.grimy = null;
    return this.foul;
  },

  // The whole map's pass at once, as a month of the game's days makes it: every square has its
  // turn once.  With `keep` false nothing is changed: it is the first look at a city, for the
  // figures.  Returns this.foul.
  foulMonth(keep = true) {
    const half = this.N >> 1;
    const pass = this.foulOpen();
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        this.foulSquare(sx, sy, pass, keep);
      }
    }
    if (!keep) {
      // a city just read: what it made, for the share the plants take when they are short
      this.foul = {
        made: pass.made,
        cleaned: pass.cleaned,
        room: pass.room,
        plants: pass.plants.filter((plant) => plant.most > 0).length,
        lastMade: pass.made,
        lastCleaned: pass.lastCleaned,
      };
      return this.foul;
    }
    return this.foulClose(pass);
  },
};
