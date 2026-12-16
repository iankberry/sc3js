// Fire: where fires start, how one grows, spreads and dies, what the fire
// stations and the units sent out do about it, and what is left afterwards.
//
// The rules are the game's own, read from its code (Apps/SIMDSTR.DLL for the fire itself,
// SIMSERV.DLL for flammability and for what a dispatched unit adds to the stations' cover), with
// the numbers of Apps/Sys/SYS.PAK (SimTune.INI, SC3DisasterLayer.ini, SC3FireLayer.ini,
// SC3Tune.ini, SC3BuildingLayer.ini) and held against the flammability map the game keeps in its
// saved cities.  docs/systems/FIRE-NOTES.md has the addresses and says which parts are a reading
// and which are estimates.  In short:
//  - Everything that stands on a tile has a flammability of its own (property 0x6e of a building or
//    a tree).  Without water it burns a quarter more readily; two ordinances take 10 and 25 in 100
//    off.
//  - A fire sits on one building or one clump of trees and has three sizes.  Every 10 to 40 ticks
//    it takes a step: it grows when a number drawn from 0 to 254 is above the fire protection of
//    its tile, and shrinks otherwise.  A small fire that shrinks is out; a big one that grows burns
//    its building down.  After ten steps a fire only grows.
//  - Protection is the fire stations' cover (200 within 25 tiles at full funding, less on a small
//    budget or on strike) plus 225 within 4 tiles of every unit the player has sent out.
//  - At each step it may set light to each neighbour, by a chance of 20, 50 or 95 in 100 for the
//    three sizes, less under protection; and to anything more flammable than 100 that stands two
//    tiles off, which is how it crosses a road to trees and to buildings without water.
//  - No more than 20 fires spread at a time.
//  - With disasters on, a fire starts by itself every 48 to 240 months.
import { BURNED_TREE, FLORA_TYPE, isBurnedTree } from '../city/city.js';
import { HEAP } from '../edit/tables.js';
import { parseIni } from '../formats/settings.js';
import { mulberry } from '../sim/random.js';

// The state the game gives a building that has burnt down (SC3BuildingLayer.ini: "Fire Damaged";
// 8 is "Destroyed", what the other disasters leave).
export const BURNT = 16;

export const WRECKED = 8;

// The game's number for the fire disaster, the key of its line in SC3DisasterLayer.ini.
const FIRE_KEY = '0x621cda33';

// The fire's own figures in SimTune.INI [Tunables], by their keys there, each with the value the
// game's code falls back on.  SIMDSTR.DLL 0x1000613e reads them.
const TUNABLES = {
  waitLeast: ['0x047df002', 5],
  waitMost: ['0x647df00f', 30],
  stepLeast: ['0xc47df01a', 10],
  stepMost: ['0xa47df024', 40],
  catches: ['0x647df02b', 50],
  jumps: ['0x647df032', 150],
  spreadLeast0: ['0x247df038', 0],
  spreadMost0: ['0xa47df03e', 20],
  spreadLeast1: ['0x047df044', 0],
  spreadMost1: ['0xe47df04a', 50],
  spreadLeast2: ['0x047df051', 0],
  spreadMost2: ['0xa47df05a', 95],
  inTrees: ['0x047df061', 10],
};

// A fire that has taken this many steps grows at every further one, whatever protects its tile
// (SIMDSTR.DLL 0x10006820).
const STEPS_FOUGHT = 10;

// The game's fire protection and flammability are bytes.
export const BYTE_MOST = 255;

// At most this many of the things that stand on one side, two tiles off, catch at one step
// (SIMDSTR.DLL 0x100060e9).
const JUMPS_A_SIDE = 6;

// ----- estimates (not in the game's files or code) -----
// How long one tick of a fire lasts, in seconds of the player's own time: a fire burns on while
// the clock is stopped.  A fire that burns something down takes three steps, about 80 ticks for a
// building and 60 for trees.  The longplay's fire of 1906, in trees with no fire station in the
// city, burnt for 47 seconds, and for its fire of 2070, which left ashes, the game held the clock
// for 45: about half a second a tick.
export const FIRE_TICK = 0.5;

// The game stops its clock for a disaster for at most MaxEmergencyDuration (8) of some unit.  Read
// as minutes of the player's time: the longplay's last part holds the clock for the eight minutes
// its disasters last.
const HOLD_SECONDS = 60;

// Everything the fire reads from the settings files, in one object.
function readFire(assets) {
  const ini = (name) => parseIni(assets.ini.get(name) || []);
  const whole = (section, key, fallback) => {
    const v = section && section.get(key);
    return v === undefined || isNaN(parseInt(v, 10)) ? fallback : parseInt(v, 10);
  };
  const tune = ini('simtune.ini').Tunables;
  const read = {};
  let found = 0;
  for (const name in TUNABLES) {
    const [key, fallback] = TUNABLES[name];
    if (tune && tune.has(key)) {
      found++;
    }
    read[name] = whole(tune, key, fallback);
  }
  const disasters = ini('sc3disasterlayer.ini');
  const layer = ini('sc3firelayer.ini').TuningParameters;
  const flammability = ini('sc3tune.ini').FlammabilityLayer;
  // "[FireDisaster] 0x621cda33=20,62": the most fires that still spread, and the number of the
  // ticker's headline
  const line = ((disasters.FireDisaster && disasters.FireDisaster.get(FIRE_KEY)) || '').split(',');
  return {
    ok: found > 0,
    // months between two fires that start by themselves
    wait: [read.waitLeast, read.waitMost],
    // ticks between two steps of a fire
    step: [read.stepLeast, read.stepMost],
    // the least flammability that catches fire at all, and the flammability above which a fire
    // reaches something two tiles away
    catches: read.catches,
    jumps: read.jumps,
    // the chance in 100 that a fire of each size lights a neighbour at a step: [under full
    // protection, with none]
    spread: [
      [read.spreadLeast0, read.spreadMost0],
      [read.spreadLeast1, read.spreadMost1],
      [read.spreadLeast2, read.spreadMost2],
    ],
    // of 100 fires that start by themselves, how many start in trees
    inTrees: read.inTrees,
    most: parseInt(line[0], 10) || 20,
    // SC3FireLayer.ini: a unit sent out protects this far around itself, by this much
    unit: {
      radius: whole(layer, 'DispatchRadius', 4),
      effect: whole(layer, 'DispatchEffect', 225),
    },
    // SC3Tune.ini [FlammabilityLayer]: percent off for each ordinance, percent on without water
    leaves: whole(flammability, 'LeafBurningBanOrdEffect', 10),
    detectors: whole(flammability, 'SmokeDetectorsOrdEffect', 25),
    dry: whole(flammability, 'NoWaterEffect', 25),
    // SC3DisasterLayer.ini: how long the clock is held for a disaster
    hold: whole(disasters.MiscDisasterTunables, 'MaxEmergencyDuration', 8),
  };
}

// A whole number from `least` up to but not including `most`, as the game draws one.
export const between = (rnd, least, most) =>
  most > least ? least + Math.floor(rnd() * (most - least)) : least;

// Methods of Sim (see ./sim.js).
export const burning = {
  // Nothing burns in a city just opened: the fires the game keeps in a saved city are not read.
  // `on` says whether fires start by themselves, which is the game's Disasters option.
  startFires(seed, on) {
    this.fireSettings = readFire(this.editor.assets);
    this.fireRnd = mulberry(seed >>> 0);
    this.disasters = !!on;
    // what is burning: one entry for each building or clump of trees
    this.fires = [];
    // ticks of fire since the city was opened
    this.fireClock = 0;
    this.fireOf = new Map();
    // the units the player has sent out, oldest first: [x, y]
    this.crews = [];
    // while a disaster holds the clock: how many ticks it has done so
    this.alarm = null;
    // fires of the last month, for the stations' Query windows: [day, x, y]
    this.fireLog = [];
    // what the fires have burnt down since the city was opened, and how much of that before the
    // fires that burn now began
    this.burntDown = { buildings: 0, trees: 0 };
    this.outbreak = { buildings: 0, trees: 0 };
    this.fireWait = between(this.fireRnd, ...this.fireSettings.wait);
  },

  // ----- flammability -----
  // What the fire ordinances and water do to a flammability on a tile, as the game works it out
  // for its Flammability map (SIMSERV.DLL 0x1000c608): the leaf burning ban and mandatory smoke
  // detectors take their percentages off, no water adds its own, and the result stays a byte.
  flammable(own, x, y) {
    if (!(own > 0)) {
      return 0;
    }
    const set = this.fireSettings;
    let off = 0;
    if (this.enacted('leaves')) {
      off += set.leaves;
    }
    if (this.enacted('detectors')) {
      off += set.detectors;
    }
    if (this.watered[y * this.N + x] !== 1) {
      off -= set.dry;
    }
    if (off >= 100) {
      return 0;
    }
    return Math.min(BYTE_MOST, own - Math.trunc((own * off) / 100));
  },
  // How readily a building burns, 0 to 255.  An abandoned building or one being built has the
  // number of the picture that stands in for it, as the saved maps show; ashes and rubble have
  // none.
  flammability(building) {
    const assets = this.editor.assets;
    const occupant = assets.occupant(0x57e, assets.shownAs(building));
    const own = occupant && occupant.get(0x6e);
    return this.flammable(own ? own[0] : 0, building.x, building.y);
  },
  // How readily the trees of a tile burn.
  treeFlammability(x, y) {
    const id = this.city.treeIdAt(x, y);
    const tree = id === null ? null : this.editor.assets.occupant(FLORA_TYPE, id);
    const own = tree && tree.get(0x6e);
    return this.flammable(own ? own[0] : 0, x, y);
  },
  // What stands on a tile and can burn: { building } or { tree: true }, with its first tile, or
  // null.  A building's place is its first corner, as the game takes it.  The heaps of a landfill
  // are left out (an estimate: they are the landfill's own record of what it holds, garbage.js).
  burnable(x, y) {
    if (x < 0 || y < 0 || x >= this.N || y >= this.N) {
      return null;
    }
    const index = this.editor.buildingIndex[y * this.N + x];
    if (index) {
      const building = this.city.buildings[index - 1];
      if (building.fam === HEAP) {
        return null;
      }
      return { building, x: building.x, y: building.y, w: building.w || 1, d: building.d || 1 };
    }
    // a burned tree has nothing left to burn
    const trees = this.city.floraAt(x, y);
    return trees && !isBurnedTree(trees) ? { tree: true, x, y, w: 1, d: 1 } : null;
  },
  // The flammability of what burnable() found.
  flammabilityOf(thing) {
    return thing.building
      ? this.flammability(thing.building)
      : this.treeFlammability(thing.x, thing.y);
  },

  // ----- protection -----
  // The fire protection of a tile, 0 to 255: the cover of the fire stations (services.js; it
  // shrinks with the department's funding and on strike) and the game's DispatchEffect within its
  // DispatchRadius of every unit sent out (SIMSERV.DLL 0x1000aeba).
  protection(x, y) {
    const { radius, effect } = this.fireSettings.unit;
    let total = this.serviceSettings.ok ? this.services().fire[y * this.N + x] : 0;
    for (const [ux, uy] of this.crews) {
      if (Math.hypot(ux - x, uy - y) <= radius) {
        total += effect;
      }
    }
    return Math.min(BYTE_MOST, total);
  },
  // How many units there are to send: one for every fire station at work and a volunteer one (the
  // manual, pp. 23 and 108).
  unitsToSend() {
    let stations = 0;
    for (const building of this.services().stations.keys()) {
      if (building.fam === 13002) {
        stations++;
      }
    }
    return stations + 1;
  },
  // Sends a unit to a tile.  With all of them out, the one sent first moves there, as in the game.
  // Units are only sent while an emergency is on (the game's rule, SIMDSTR.DLL 0x10008126: a fire,
  // or any other disaster, wreck.js emergencyOn), and go home when the last fire is out or no
  // emergency is left (wreck.js unitsHome).
  dispatch(x, y) {
    if (!this.emergencyOn() || x < 0 || y < 0 || x >= this.N || y >= this.N) {
      return false;
    }
    const most = this.unitsToSend();
    while (this.crews.length >= most) {
      this.crews.shift();
    }
    this.crews.push([x, y]);
    return true;
  },

  // ----- starting -----
  // Sets light to what stands on a tile, as a fire of size 0 to 2.  Nothing catches under the
  // game's least flammability, or twice (SIMDSTR.DLL 0x10005e59).  Returns the fire or null.
  ignite(x, y, size = 0) {
    const thing = this.burnable(x, y);
    if (!thing) {
      return null;
    }
    const key = thing.building || thing.y * this.N + thing.x;
    if (this.fireOf.has(key) || this.flammabilityOf(thing) < this.fireSettings.catches) {
      return null;
    }
    if (thing.building) {
      const state = thing.building.st & 255;
      if (state === BURNT || state === WRECKED) {
        return null;
      }
    }
    const fire = {
      ...thing,
      key,
      size,
      steps: 0,
      ticks: 0,
      wait: between(this.fireRnd, ...this.fireSettings.step),
      lit: this.fireClock,
    };
    this.fires.push(fire);
    this.fireOf.set(key, fire);
    this.fireLog.push([this.day, thing.x, thing.y]);
    // the first fire stops the clock, unless a riot holds it already (riot.js)
    if (this.fires.length === 1) {
      if (!this.alarm) {
        this.alarm = { ticks: 0 };
      }
      this.outbreak = { ...this.burntDown };
    }
    return fire;
  },
  // Starts a fire somewhere, as the game does by itself and from its Disasters menu (SIMDSTR.DLL
  // 0x10005000): in trees for the game's share of fires and in a building otherwise, at the first
  // one that catches on a way that winds outwards from a tile picked at random; failing that, at
  // anything that burns.  Nothing starts while more than the game's 20 fires burn.  Returns the
  // fire or null.
  startFire() {
    const set = this.fireSettings;
    if (this.fires.length > set.most) {
      return null;
    }
    const wantTrees = this.fireRnd() * 100 < set.inTrees;
    return this.fireNear(wantTrees ? 'tree' : 'building') || this.fireNear(null);
  },
  // The tiles around a tile picked at random, nearest first, until something of the kind asked for
  // (or of any kind) catches fire.
  fireNear(kind) {
    const N = this.N;
    const x0 = between(this.fireRnd, 0, N);
    const y0 = between(this.fireRnd, 0, N);
    for (let ring = 0; ring < N; ring++) {
      for (let dy = -ring; dy <= ring; dy++) {
        const edge = Math.abs(dy) === ring;
        for (let dx = -ring; dx <= ring; dx += edge ? 1 : 2 * ring || 1) {
          const thing = this.burnable(x0 + dx, y0 + dy);
          if (!thing || (kind === 'tree' && !thing.tree) || (kind === 'building' && thing.tree)) {
            continue;
          }
          const fire = this.ignite(x0 + dx, y0 + dy);
          if (fire) {
            return fire;
          }
        }
      }
    }
    return null;
  },
  // Once a month, with disasters on: the months until the next fire that starts by itself run
  // down, and when they are up one starts and the next wait is drawn (SIMDSTR.DLL 0x100064f6: 48
  // to 240 ticks of the disasters' own clock, read as months).  Returns the fire or null.
  fireMonth() {
    while (this.fireLog.length && this.fireLog[0][0] < this.day - 30) {
      this.fireLog.shift();
    }
    if (!this.disasters || --this.fireWait > 0) {
      return null;
    }
    this.fireWait = between(this.fireRnd, ...this.fireSettings.wait);
    return this.startFire();
  },

  // ----- burning -----
  // Everything a fire can reach at a step: what touches its building's sides and corners, and of
  // what stands two tiles off only things more flammable than the game's second mark (trees, and
  // buildings without water), at most six to a side.
  fireReach(fire) {
    const out = [];
    const seen = new Set([fire.key]);
    const add = (x, y, far) => {
      const thing = this.burnable(x, y);
      if (!thing) {
        return false;
      }
      const key = thing.building || thing.y * this.N + thing.x;
      if (seen.has(key) || (far && this.flammabilityOf(thing) <= this.fireSettings.jumps)) {
        return false;
      }
      seen.add(key);
      out.push(thing);
      return true;
    };
    const { x, y, w, d } = fire;
    for (let j = -1; j <= d; j++) {
      for (let i = -1; i <= w; i++) {
        if (i < 0 || j < 0 || i >= w || j >= d) {
          add(x + i, y + j, false);
        }
      }
    }
    // the four sides two tiles off, each with one of the corners
    const sides = [
      [x + w + 1, y - 2, 0, 1, d + 3],
      [x - 2, y - 1, 0, 1, d + 3],
      [x - 1, y + d + 1, 1, 0, w + 3],
      [x - 2, y - 2, 1, 0, w + 3],
    ];
    for (const [sx, sy, dx, dy, length] of sides) {
      let caught = 0;
      for (let i = 0; i < length && caught < JUMPS_A_SIDE; i++) {
        if (add(sx + dx * i, sy + dy * i, true)) {
          caught++;
        }
      }
    }
    return out;
  },
  // One step of a fire (SIMDSTR.DLL 0x1000677c).  It grows when a number from 0 to 254 is above
  // its tile's protection, and always once it has taken ten steps.  The next step comes sooner the
  // more flammable the thing is when the fire grows, and later when it shrinks.  Before it changes
  // size it tries each thing in reach, by its size's chance less the protection's share of it.
  // Returns 'out' or 'burnt' when the fire has ended.
  fireStep(fire) {
    const set = this.fireSettings;
    const rnd = this.fireRnd;
    fire.steps++;
    fire.ticks = 0;
    const cover = this.protection(fire.x, fire.y);
    const grows = fire.steps >= STEPS_FOUGHT || Math.floor(rnd() * BYTE_MOST) > cover;
    const burns = this.flammabilityOf(fire);
    const [least, most] = set.step;
    const pace = BYTE_MOST - set.catches > 0 ? (most - least) / (BYTE_MOST - set.catches) : 0;
    fire.wait = Math.trunc(grows ? most - burns * pace : least + burns * pace);
    const [low, high] = set.spread[fire.size];
    const chance = Math.trunc(high - (cover * (high - low)) / BYTE_MOST);
    if (chance > 0 && this.fires.length <= set.most) {
      for (const thing of this.fireReach(fire)) {
        if (Math.floor(rnd() * 100) < chance) {
          this.ignite(thing.x, thing.y);
        }
      }
    }
    if (grows) {
      if (fire.size < 2) {
        fire.size++;
        return null;
      }
      this.burnDown(fire);
      return 'burnt';
    }
    if (fire.size > 0) {
      fire.size--;
      return null;
    }
    return 'out';
  },
  // What a fire leaves.  A building keeps its record and gets the game's "Fire Damaged" state, for
  // which the game draws ashes of its size (SC3BuildingLayer.ini) and the Query window says
  // "(Destroyed)" with what clearing costs; the state is written into the record the file gave it,
  // so the city is saved as the game would save it.  Where trees burned the game puts its "Burned
  // Tree", whatever kind they were, and the tile's byte is written as the game writes it.
  // What it costs is the fires' own count for the Public Safety adviser's report (reports.js).
  burnDown(fire) {
    this.fireTally = this.fireTally || { lost: 0, cost: 0 };
    this.wreckingBy(this.fireTally, () => this.leaveAshes(fire));
  },
  leaveAshes(fire) {
    const building = fire.building;
    if (!building) {
      this.afterDisaster();
      this.city.setFlora(fire.x, fire.y, BURNED_TREE);
      this.burntDown.trees++;
      this.wreckedTrees();
      return;
    }
    this.ruin(building, BURNT);
    this.burntDown.buildings++;
  },
  // Whether what a fire burns has been cleared away under it: the bulldozer puts a fire out, and
  // a strip cleared ahead of one stops it.
  fireGone(fire) {
    if (!fire.building) {
      const trees = this.city.floraAt(fire.x, fire.y);
      return !trees || isBurnedTree(trees);
    }
    const index = this.editor.buildingIndex[fire.y * this.N + fire.x];
    return !index || this.city.buildings[index - 1] !== fire.building;
  },
  // One tick of every fire.  Returns { lit, out, burnt, over, lost }: fires started, fires put
  // out, buildings and trees burnt down, whether the last fire has just ended and, when it has,
  // what burnt down since the first of them started ({ buildings, trees }).  After a tick that
  // burnt something down the city's power, water and people are out of date until the next day
  // is run or survey() is called: the page calls it, once for all the ticks of a frame.
  fireTick() {
    const result = { lit: 0, out: 0, burnt: 0, over: false, lost: null };
    if (!this.fires.length) {
      return result;
    }
    this.fireClock++;
    const before = this.fires.length;
    const burning = this.fires.slice();
    for (const fire of burning) {
      const gone = this.fireGone(fire);
      if (!gone && fire.ticks++ < fire.wait) {
        continue;
      }
      const end = gone ? 'out' : this.fireStep(fire);
      if (end) {
        this.fires.splice(this.fires.indexOf(fire), 1);
        this.fireOf.delete(fire.key);
        result[end]++;
      }
    }
    result.lit = this.fires.length - before + result.out + result.burnt;
    if (this.alarm && ++this.alarm.ticks > this.holdTicks()) {
      this.alarm = null;
    }
    if (!this.fires.length) {
      // the units go home and the clock runs again, unless a riot rages (riot.js)
      this.crews.length = 0;
      if (!this.raging() && !this.stormy()) {
        this.alarm = null;
      }
      result.over = true;
      result.lost = {
        buildings: this.burntDown.buildings - this.outbreak.buildings,
        trees: this.burntDown.trees - this.outbreak.trees,
      };
    }
    return result;
  },
  // The most ticks the game holds its clock for a disaster: its MaxEmergencyDuration.
  holdTicks() {
    return (this.fireSettings.hold * HOLD_SECONDS) / FIRE_TICK;
  },
  // Whether the game is holding the clock: from the first fire until the last is out, or while a
  // riot rages (riot.js), and no longer than its MaxEmergencyDuration (SIMDSTR.DLL 0x100082b1).
  clockHeld() {
    return !!this.alarm;
  },
  // Fires that started within a station's reach in the last 30 days, for its Query window.
  firesNear(building) {
    const figures = this.services().stations.get(building);
    if (!figures) {
      return 0;
    }
    const lastX = building.x + (building.w || 1) - 1;
    const lastY = building.y + (building.d || 1) - 1;
    let count = 0;
    for (const [day, x, y] of this.fireLog) {
      const dx = x < building.x ? building.x - x : x > lastX ? x - lastX : 0;
      const dy = y < building.y ? building.y - y : y > lastY ? y - lastY : 0;
      if (day >= this.day - 30 && Math.hypot(dx, dy) <= figures.radius) {
        count++;
      }
    }
    return count;
  },
};
