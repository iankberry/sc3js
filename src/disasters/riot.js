// Riots: when the people of a city riot, where, how many at once, how long a
// riot lasts and what the police and the units the player sends do about it.
//
// The rules are the game's own, read from its code (Apps/SIMDSTR.DLL for the riot itself,
// SIMMISC.DLL for the figure that sets it off, SIMSERV.DLL for the police), with the numbers of
// Apps/Sys/SYS.PAK (SimTune.INI, SC3DisasterLayer.ini, SC3Police.ini).  docs/systems/RIOT-NOTES.md has the
// addresses and says which parts are a reading and which are estimates.  In short:
//  - What sets a riot off is a figure the game keeps with its population counts: half the share of
//    workers without a job, in percent (100 when there are no jobs at all).  Below 8 there are no
//    riots.  From 8 up, a riot comes after 300 months at 8 and sooner the higher it is, down to 48
//    months at 100.
//  - When the time is up, one to three riots break out at once: more the less the people like
//    their city (its aura).  No more than three riot at a time.
//  - A riot starts at the first building, on a way that runs row by row from a tile picked at
//    random, within 40 tiles of it, that stands where the aura is below 50.
//  - It first gathers for 80 ticks.  A riot that broke out by itself and finds that things have
//    got better by then comes to nothing.  Then it rages: the game holds the clock, and it lasts
//    240 ticks where the police do not reach and less the stronger they are, down to 20 ticks
//    under the strongest police there is.  Every unit of police the player sends adds the game's
//    200 to the police within 4 tiles of it, as a fire unit does for fire.
//  - Rioters set fire to the buildings they pass (this is where the game hands over to its street
//    code; how often is this project's estimate).
import { HEAP } from '../edit/tables.js';
import { parseIni } from '../formats/settings.js';
import { mulberry } from '../sim/random.js';
import { BURNT, BYTE_MOST, WRECKED, between } from './fire.js';

// The game's number for the riot disaster, the key of its line in SC3DisasterLayer.ini.
const RIOT_KEY = '0x4296380e';

// The riot's own figures in SimTune.INI [Tunables], by their keys there, each with the value the
// game's code falls back on.  SIMDSTR.DLL 0x1000dd72 reads them.
const RIOT_TUNABLES = {
  least: ['0x6484a25d', 10],
  soonest: ['0x2484a264', 0],
  latest: ['0x6484a26a', 0],
  aura: ['0x4484a270', 50],
  reach: ['0x4484a278', 40],
  longest: ['0xe484a27d', 180],
  shortest: ['0xa484a283', 0],
  crowdLeast: ['0x2484a289', 100000],
  crowdMost: ['0x2484a290', 300000],
  warning: ['0x2484a29e', 0],
  gathering: ['0x2484a2a5', 80],
  cost: ['0x4484a2ac', 5],
};

// The wait between two riots is drawn between these shares of the one the figure gives, at every
// tick of the riots' clock (SIMDSTR.DLL 0x1000e02d: 0.8 and 1.2).
const WAIT_SPREAD = [0.8, 1.2];

// A riot that rages looks at the police around it every eighth tick (SIMDSTR.DLL 0x1000e8ae).
const POLICE_LOOK = 8;

// The share of the city's aura that turns into riots at once: the aura moved to 0..256 and taken
// from 1 (SIMDSTR.DLL 0x1000d246: 1/256 and 1.0).
const AURA_SPAN = 256;

// The building family of a police station (sim/services/services.js).
const POLICE_FAMILY = 13130;

// ----- estimates (not in the game's files or code) -----
// How often a rioting crowd tries to set something alight, in ticks, and the chance in 100 that it
// does at each try; the reach of a try from the building the riot is at, in tiles.  The game's
// street code calls back to SIMDSTR.DLL 0x1000e2ec to light a fire where the crowd is; how often
// is not in the riot's code.  Of the five riots of the second longplay, two came with a fire.
const RIOT_FIRE_STEP = 40;
const RIOT_FIRE_CHANCE = 15;
const RIOT_FIRE_REACH = 2;

// Everything the riots read from the settings files, in one object.
function readRiots(assets) {
  const ini = (name) => parseIni(assets.ini.get(name) || []);
  const whole = (section, key, fallback) => {
    const v = section && section.get(key);
    return v === undefined || isNaN(parseInt(v, 10)) ? fallback : parseInt(v, 10);
  };
  const tune = ini('simtune.ini').Tunables;
  const read = {};
  let found = 0;
  for (const name in RIOT_TUNABLES) {
    const [key, fallback] = RIOT_TUNABLES[name];
    if (tune && tune.has(key)) {
      found++;
    }
    read[name] = whole(tune, key, fallback);
  }
  const disasters = ini('sc3disasterlayer.ini');
  const police = ini('sc3police.ini').TuningParameters;
  // "[RiotDisaster] 0x4296380e=3,63": the most riots at once, and the number of the headline
  const line = ((disasters.RiotDisaster && disasters.RiotDisaster.get(RIOT_KEY)) || '').split(',');
  return {
    ok: found > 0,
    // the least figure that sets riots off, and the months between riots at that figure and at
    // 100
    least: read.least,
    wait: [read.soonest, read.latest],
    // a riot starts where the aura is below this, within this many tiles of a tile picked at
    // random
    aura: read.aura,
    reach: read.reach,
    // ticks of a riot: gathering, then raging for between the longest (no police) and the
    // shortest (the most police there is)
    gathering: read.gathering,
    longest: read.longest,
    shortest: read.shortest,
    // ticks before a riot gathers (0: at once), and what it costs a tick while it rages
    warning: read.warning,
    cost: read.cost,
    most: parseInt(line[0], 10) || 1,
    headline: parseInt(line[1], 10) || 0,
    // SC3Police.ini: a unit sent out adds this much police within this many tiles of it
    unit: {
      radius: whole(police, 'DispatchRadius', 4),
      effect: whole(police, 'DispatchEffect', 200),
    },
  };
}

// Methods of Sim (see ./sim.js).
export const rioting = {
  // Nobody riots in a city just opened: the riots the game keeps in a saved city are not read.
  startRiots(seed) {
    this.riotSettings = readRiots(this.editor.assets);
    this.riotRnd = mulberry(seed >>> 0);
    // the riots of now, oldest first
    this.riots = [];
    // months since the last riot broke out by itself
    this.riotClock = 0;
    // the police units the player has sent out, oldest first: [x, y]
    this.squads = [];
    // riots since the city was opened, and buildings set alight by rioters
    this.riotCount = 0;
    this.riotFires = 0;
  },

  // ----- what sets riots off -----
  // The game's figure for unrest, 0 to 100 (SIMMISC.DLL 0x100287a1, read by SIMDSTR.DLL
  // 0x1000d3bf): half the share of the workers who have no job, in percent; 100 where there are
  // workers and no jobs at all, 0 where there are no workers.  Workers are the residents over the
  // game's JobToResFactor, as everywhere in this project.
  unrest() {
    const stats = this.stats;
    if (!stats) {
      return 0;
    }
    const workers = Math.round(stats.pop / this.tuning.world.perJob);
    const jobs = stats.jobs;
    if (!(workers > 0) || jobs >= workers) {
      return 0;
    }
    if (!(jobs > 0)) {
      return 100;
    }
    return Math.floor((50 * (workers - jobs)) / workers);
  },
  // The months the game waits for the next riot at a figure for unrest: 300 at 8, 48 at 100
  // (SIMDSTR.DLL 0x1000df36, 0x1000e005).
  riotWait(unrest) {
    const set = this.riotSettings;
    const [soonest, latest] = set.wait;
    const slope = 100 - set.least > 0 ? (latest - soonest) / (100 - set.least) : 0;
    return Math.max(soonest, Math.trunc((100 - unrest) * slope) + soonest);
  },
  // How many riots break out together: more the lower the city's aura, at least one and no more
  // than there is room for (SIMDSTR.DLL 0x1000d246).
  riotsAtOnce() {
    const most = this.riotSettings.most;
    const aura = Math.max(-128, Math.min(127, Math.round(this.cityAura())));
    const n = Math.trunc((1 - (aura + 128) / AURA_SPAN) * (most - this.riots.length));
    return Math.max(1, Math.min(most, n));
  },

  // ----- the police -----
  // How strongly the police hold a tile, 0 to 255: the police cover the services work out (with
  // the game's penalty while prisoners have nowhere to go, where the jails are simulated) and the
  // game's DispatchEffect within its DispatchRadius of every unit sent out (SIMSERV.DLL, as for
  // the fire units).
  policeAt(x, y) {
    const { radius, effect } = this.riotSettings.unit;
    let total = 0;
    if (this.policeEffectAt) {
      total = this.policeEffectAt(x, y);
    } else if (this.serviceSettings.ok) {
      total = this.services().police[y * this.N + x];
    }
    for (const [ux, uy] of this.squads) {
      if (Math.hypot(ux - x, uy - y) <= radius) {
        total += effect;
      }
    }
    return Math.min(BYTE_MOST, Math.max(0, total));
  },
  // How many police units there are to send: one for every police station at work and one more
  // (the manual, p. 108: "stations plus one").
  squadsToSend() {
    let stations = 0;
    for (const building of this.services().stations.keys()) {
      if (building.fam === POLICE_FAMILY) {
        stations++;
      }
    }
    return stations + 1;
  },
  // Sends a police unit to a tile.  With all of them out, the one sent first moves there.  Units
  // are only sent while there is a riot or an emergency is on (the game's rule, SIMDSTR.DLL
  // 0x10008143: any disaster, wreck.js emergencyOn), and go home when the last riot is over and no
  // emergency is left (wreck.js unitsHome).
  sendSquad(x, y) {
    if (
      !(this.riots.length || this.emergencyOn()) ||
      x < 0 ||
      y < 0 ||
      x >= this.N ||
      y >= this.N
    ) {
      return false;
    }
    const most = this.squadsToSend();
    while (this.squads.length >= most) {
      this.squads.shift();
    }
    this.squads.push([x, y]);
    return true;
  },

  // ----- starting -----
  // What a riot may break out at, on a tile: a building that stands, with its first tile.  (The
  // game asks for a flag of the building's kind, SIMDSTR.DLL 0x1001f91b; the heaps of a landfill
  // and what has burnt or fallen are left out here.)
  riotable(x, y) {
    if (x < 0 || y < 0 || x >= this.N || y >= this.N) {
      return null;
    }
    const index = this.editor.buildingIndex[y * this.N + x];
    if (!index) {
      return null;
    }
    const building = this.city.buildings[index - 1];
    const state = building.st & 255;
    if (building.fam === HEAP || state === BURNT || state === WRECKED) {
      return null;
    }
    return building;
  },
  // Starts a riot as the game does (SIMDSTR.DLL 0x1000da7f): from a tile picked at random, row by
  // row over the square 40 tiles round it, wrapping at its edges, at the first building that
  // stands where the aura is below 50.  `self` says that the riot broke out by itself, rather
  // than from the Disasters menu.  Returns the riot or null.
  startRiot(self = false) {
    const set = this.riotSettings;
    if (this.riots.length >= set.most) {
      return null;
    }
    const N = this.N;
    const rnd = this.riotRnd;
    const x0 = between(rnd, 0, N);
    const y0 = between(rnd, 0, N);
    const left = Math.max(0, x0 - set.reach);
    const top = Math.max(0, y0 - set.reach);
    const right = Math.min(N - 1, x0 + set.reach);
    const bottom = Math.min(N - 1, y0 + set.reach);
    const across = right - left + 1;
    const down = bottom - top + 1;
    for (let j = 0; j < down; j++) {
      const y = top + ((y0 - top + j) % down);
      for (let i = 0; i < across; i++) {
        const x = left + ((x0 - left + i) % across);
        if (this.auraAt(x, y) >= set.aura) {
          continue;
        }
        const building = this.riotable(x, y);
        if (building && !this.riots.some((riot) => riot.building === building)) {
          return this.beginRiot(building, self);
        }
      }
    }
    return null;
  },
  // A riot at a building, gathering.
  beginRiot(building, self) {
    const riot = {
      building,
      x: building.x,
      y: building.y,
      w: building.w || 1,
      d: building.d || 1,
      self,
      // 'gathering', then 'raging'
      state: 'gathering',
      ticks: 0,
      // what the game counts up while it rages (5 a tick), and the buildings rioters set alight
      cost: 0,
      fires: 0,
    };
    this.riots.push(riot);
    this.riotCount++;
    return riot;
  },
  // Once a month, with disasters on: the months since the last riot run on, and once they pass
  // the wait the unrest gives (drawn afresh each month) riots break out (SIMDSTR.DLL 0x1000dfc5).
  // Returns the riots started, or null.
  riotMonth() {
    if (!this.disasters || !this.riotSettings.ok) {
      return null;
    }
    this.riotClock++;
    const set = this.riotSettings;
    const unrest = this.unrest();
    if (this.riots.length >= set.most || unrest < set.least) {
      return null;
    }
    const wait = this.riotWait(unrest);
    const drawn = between(
      this.riotRnd,
      Math.trunc(wait * WAIT_SPREAD[0]),
      Math.trunc(wait * WAIT_SPREAD[1]),
    );
    if (this.riotClock < drawn) {
      return null;
    }
    this.riotClock = 0;
    const started = [];
    for (let n = this.riotsAtOnce(); n > 0; n--) {
      const riot = this.startRiot(true);
      if (riot) {
        started.push(riot);
      }
    }
    return started.length ? started : null;
  },

  // ----- rioting -----
  // Whether any riot rages, which holds the clock.
  raging() {
    return this.riots.some((riot) => riot.state === 'raging');
  },
  // How many ticks a riot rages under the police of its tile: 240 with none, 20 under the most
  // (SIMDSTR.DLL 0x1000e8c9).
  riotLength(riot) {
    const { longest, shortest } = this.riotSettings;
    const police = this.policeAt(riot.x, riot.y);
    return Math.trunc(longest - (police * (longest - shortest)) / BYTE_MOST);
  },
  // Rioters set something alight near the riot: a building within the estimate's reach, or the
  // riot's own.  Returns the fire or null.
  riotFire(riot) {
    const reach = RIOT_FIRE_REACH;
    const x = riot.x + between(this.riotRnd, -reach, riot.w + reach);
    const y = riot.y + between(this.riotRnd, -reach, riot.d + reach);
    const fire = this.riotable(x, y) && this.ignite(x, y);
    if (fire) {
      riot.fires++;
      this.riotFires++;
    }
    return fire;
  },
  // One step of a riot (SIMDSTR.DLL 0x1000e853).  Returns 'over' when it has ended, 'raging' when
  // it has just begun to rage, or null.
  riotStep(riot) {
    const set = this.riotSettings;
    riot.ticks++;
    if (riot.state === 'gathering') {
      if (riot.ticks < set.warning + set.gathering) {
        return null;
      }
      // a riot that broke out by itself comes to nothing if the unrest has passed, and any riot
      // whose building has gone (SIMDSTR.DLL 0x1000e927, 0x1000e12a)
      if ((riot.self && this.unrest() < set.least) || !this.riotStands(riot)) {
        return 'over';
      }
      riot.state = 'raging';
      riot.ticks = 0;
      return 'raging';
    }
    riot.cost += set.cost;
    if (riot.ticks % RIOT_FIRE_STEP === 0 && this.riotRnd() * 100 < RIOT_FIRE_CHANCE) {
      this.riotFire(riot);
    }
    if (riot.ticks % POLICE_LOOK === 0 && riot.ticks >= this.riotLength(riot)) {
      return 'over';
    }
    return null;
  },
  // Whether the building a riot is at still stands.
  riotStands(riot) {
    const index = this.editor.buildingIndex[riot.y * this.N + riot.x];
    return !!index && this.riotable(riot.x, riot.y) === riot.building;
  },
  // One tick of every riot, at the fires' pace (fire.js, FIRE_TICK).  The ticks of a riot that
  // gathers only run while the clock does; the page sees to that.  Returns { begun, over, last }:
  // riots that began to rage, riots that ended, and whether the last has just ended.  While a
  // riot rages and nothing burns, the riots count the time the game holds its clock.
  riotTick() {
    const result = { begun: 0, over: 0, last: false };
    if (!this.riots.length) {
      return result;
    }
    for (const riot of this.riots.slice()) {
      const end = this.riotStep(riot);
      if (end === 'raging') {
        result.begun++;
        if (!this.alarm) {
          this.alarm = { ticks: 0 };
        }
      } else if (end === 'over') {
        this.riots.splice(this.riots.indexOf(riot), 1);
        result.over++;
      }
    }
    // (a hold the warning siren began with no riot raging is the siren's to count: wreck.js)
    if (
      this.alarm &&
      !this.fires.length &&
      !this.stormy() &&
      (this.raging() || !this.alarm.siren)
    ) {
      if (!this.raging() || ++this.alarm.ticks > this.holdTicks()) {
        this.alarm = null;
      }
    }
    if (!this.riots.length) {
      // the police units go home (unless another emergency is on: unitsHome sees to them then)
      if (!this.emergencyOn()) {
        this.squads.length = 0;
      }
      result.last = result.over > 0;
    }
    return result;
  },
};
