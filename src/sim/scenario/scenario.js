// A scenario running in the city (Sim mixin): its script (scenario-script.js) day by day, and the
// city's side of what the script asks: the figures it reads, the buildings it counts, the
// disasters it starts, the offers it makes.  docs/systems/SCENARIO-NOTES.md says where each was
// read and what is an estimate.
//
// What the script shows is left on `out.scenario` of the day (sim.js step) for a page:
//   { kind: 'popup', table, number, presenter, adviser, mood, flag, vars }  a message
//   { kind: 'ticker', table, number, vars }  one of the scenario's headlines
//   { kind: 'camera', x, y, zoom }   the view goes to a tile
//   { kind: 'sound', sound }         one of the game's numbered sounds
//   { kind: 'speed', speed, free }   the clock's speed (1 to 4); `free` false takes it from the player
//   { kind: 'goal', goal, met }      a goal met, or no longer met
//   { kind: 'end', rank }            the scenario is over, at this rank
//   { kind: 'petitions', came }      petitioners the script sent (an offer of a reward or deal)
import { dayOf } from '../../city/calendar.js';
import { readCommandNames } from '../../city/scenario.js';
import { mulberry } from '../random.js';
import { kindOfFam } from '../rules.js';
import { ScenarioScript } from './scenario-script.js';

// A building's state that is gone: rubble, burnt or wrecked (as fire.js and wreck.js mark them).
const GONE_STATES = new Set([8, 16]);

// The kinds of storm a script can start, and the simulation's own start for each (the same the
// Disasters menu uses, game/frame/emergency.js).
const STORMS = {
  locusts: (sim) => sim.startPlague(false),
  tornado: (sim) => sim.startTornado(false),
  whirlpool: (sim) => sim.startWhirlpool(false),
  toxic: (sim) => sim.startToxicCloud(false),
  junk: (sim) => sim.startJunk(false),
  ufo: (sim) => sim.startUfo(false),
};

// How far round a tile a scripted riot looks for a building when none stands on the tile itself
// (an estimate: the game's riot start at a place, SIMDSTR, was not read).
const RIOT_REACH = 4;

// Whether a building of family `fam` is of the kind `kind` or a kind under it, by CitySim.ini's
// [AgentTypeHierarchy] (the game's family test, SCENARIO.DLL 0x1000135a, asks the type manager
// the same).
function isOfKind(parents, fam, kind) {
  for (let k = fam, steps = 0; k && steps < 12; k = parents.get(k), steps++) {
    if (k === kind) {
      return true;
    }
  }
  return false;
}

export const scenarioRunning = {
  // Starts a scenario on the city just opened: `scenario` as city/scenario.js readScenario gives
  // it.  The main routine's first commands run at once (its goals, ranks, greeting and lists);
  // what they put up is returned as the first events.
  startScenario(scenario, seed = this.day * 317 + 1) {
    const names = readCommandNames(this.editor.assets);
    const world = this.scenarioWorld();
    this.scenario = new ScenarioScript(
      scenario,
      names,
      world,
      mulberry((seed ^ 0x5ce4a210) >>> 0),
      this.date,
    );
    this.scenarioPetitions = [];
    this.scenario.begin();
    return this.takeScenarioEvents();
  },

  // Carries on a scenario a city file kept partway (city/scenario-state.js readScenarioState):
  // the script as it was saved, nothing run at once (the game's resume, SCENARIO.DLL 0x1000acd1
  // with 1, starts the clock and walks on from the saved place at the next tick).
  resumeScenario(scenario, saved, seed = this.day * 317 + 1) {
    const names = readCommandNames(this.editor.assets);
    this.scenario = new ScenarioScript(
      scenario,
      names,
      this.scenarioWorld(),
      mulberry((seed ^ 0x5ce4a210) >>> 0),
      this.date,
    );
    this.scenarioPetitions = [];
    this.scenario.restoreState(saved);
    this.scenario.date = { ...this.date };
    return [];
  },

  // What a city file is to keep of the scenario: the script's state while it runs, null once it
  // is over or where none runs (the game writes its record only while the scenario runs:
  // 0x10009c3d asks the layer first).
  scenarioToSave() {
    const script = this.scenario;
    return script && !script.over ? script.saveState() : null;
  },

  // A day of the scenario: what its script showed, or null.  Called from step() once the day's
  // own work is done.
  scenarioDay() {
    const script = this.scenario;
    if (!script || script.over) {
      return null;
    }
    const date = this.date;
    const yday = this.day - dayOf(date.y, 1, 1) + 1;
    script.day(date, yday);
    const events = this.takeScenarioEvents();
    return events.length ? events : null;
  },

  // The script's events, with the petitioners its offers sent.
  takeScenarioEvents() {
    const events = this.scenario.takeEvents();
    if (this.scenarioPetitions.length) {
      events.push({ kind: 'petitions', came: this.scenarioPetitions });
      this.scenarioPetitions = [];
    }
    return events;
  },

  // ----- what the script reads -----
  // The buildings of one number (their kind), kept until the city changes.
  scenarioOfId(id) {
    const stamp = this.stamp();
    if (!this.idsKept || this.idsKept.stamp !== stamp) {
      const by = new Map();
      for (const building of this.city.buildings) {
        const list = by.get(building.id);
        if (list) {
          list.push(building);
        } else {
          by.set(building.id, [building]);
        }
      }
      this.idsKept = { stamp, by };
    }
    return this.idsKept.by.get(id) || [];
  },

  // The buildings that stand (not rubble) that pass a test, in a box of tiles or the whole city
  // (of `among`, where given: a list of buildings to look at instead of all).
  scenarioCount(test, box, among = this.city.buildings) {
    let n = 0;
    const touches = (b) =>
      !box ||
      (b.x <= box.x + box.r &&
        b.x + (b.w || 1) - 1 >= box.x - box.r &&
        b.y <= box.y + box.r &&
        b.y + (b.d || 1) - 1 >= box.y - box.r);
    for (const building of among) {
      if (!GONE_STATES.has(building.st & 255) && touches(building) && test(building)) {
        n++;
      }
    }
    return n;
  },

  // Every network piece with its family, kept until the city changes.
  scenarioPieces() {
    const stamp = this.stamp();
    if (!this.piecesKept || this.piecesKept.stamp !== stamp) {
      const list = [];
      for (const net of this.city.nets) {
        for (const piece of net) {
          list.push({ x: piece.x, y: piece.y, fam: this.familyOf(piece.id) });
        }
      }
      this.piecesKept = { stamp, list };
    }
    return this.piecesKept.list;
  },

  // The city's side of the script (scenario-script.js `world`).
  scenarioWorld() {
    const sim = this;
    const parents = () => sim.auraSettings.parents;
    // whether a family is of a kind, by the pair (the hierarchy does not change)
    const kinds = new Map();
    const ofKind = (fam, kind) => {
      const key = fam * 65536 + kind;
      let yes = kinds.get(key);
      if (yes === undefined) {
        yes = isOfKind(parents(), fam, kind);
        kinds.set(key, yes);
      }
      return yes;
    };
    const inBox = (x, y, box) =>
      !box || (Math.abs(x - box.x) <= box.r && Math.abs(y - box.y) <= box.r);
    return {
      onMap: (x, y) => x >= 0 && y >= 0 && x < sim.N && y < sim.N,
      population: () => sim.population(),
      // the averages each layer keeps, a byte (SCENARIO.DLL 0x10006fa8 crime, 0x10006f63 aura,
      // 0x10007356 land value: each its layer's slot +0x44)
      crime: () => sim.crimeMean(),
      landValue: () => Math.floor(sim.average || 0),
      aura: () => Math.trunc(sim.cityAura()),
      // the three pollution figures (0x10007455: the pollution layer's slots +0x78, +0x7c and
      // +0x80); which is which and their scale is an estimate (docs/systems/SCENARIO-NOTES.md)
      pollution: (kind) => sim.scenarioPollution(kind),
      funds: () => (sim.city.funds === null ? 0 : sim.city.funds),
      debt: () => (sim.borrowed ? sim.borrowed() : 0),
      tax: (kind) => sim.taxRates[['r', 'c', 'i'][kind] || 'r'] || 0,
      surplusPower: () => (sim.stats ? sim.stats.capacity - sim.stats.used : 0),
      surplusWater: () =>
        sim.stats && sim.stats.water ? sim.stats.water.made - sim.stats.water.used : 0,
      traffic: (x, y) => (x >= 0 && y >= 0 && x < sim.N && y < sim.N ? sim.trafficAt(x, y) : 0),
      // buildings that use power and have none; zoned buildings water does not reach
      unpowered: () => sim.scenarioCount((b) => (sim.use.get(b.id) || 0) > 0 && !sim.lit(b), null),
      unwatered: () => sim.scenarioCount((b) => !!kindOfFam(b.fam) && !sim.wet(b), null),
      // buildings of a family (and the families under it); a network's pieces each count, as
      // the game's occupants do (0x10005ee7 counts the buildings' occupants, then the networks')
      countFamily: (fam, box) => {
        let n = sim.scenarioCount((b) => ofKind(b.fam, fam), box);
        for (const piece of sim.scenarioPieces()) {
          if (inBox(piece.x, piece.y, box) && ofKind(piece.fam, fam)) {
            n++;
          }
        }
        return n;
      },
      // buildings of one kind, by their number in group `group` (0x57e for buildings)
      countKind: (group, id, box) =>
        sim.scenarioCount((b) => b.typ === group || !b.typ, box, sim.scenarioOfId(id)),
      enacted: (id) => {
        for (const law of sim.laws.values()) {
          if (law.id >>> 0 === id) {
            return law.on;
          }
        }
        return false;
      },
      businessDeal: (fam) => {
        const item = sim.rewards.get(fam);
        return !!(item && item.deal && item.built);
      },
      neighbourConnection: (neighbour, kind) => sim.scenarioConnection(neighbour, kind),
      neighbourDeal: (neighbour, kind) => {
        const all = sim.city.neighbors;
        return !!(
          all &&
          all.deals.some(
            (deal) => (neighbour < 0 || deal.neighbour === neighbour) && deal.kind === kind,
          )
        );
      },
      // ----- offers and switches -----
      offerReward: (fam) => sim.scenarioOffer(fam, 'reward'),
      offerBusinessDeal: (fam) => sim.scenarioOffer(fam, 'deal'),
      businessDeals: (fam, on) => {
        const item = sim.rewards.get(fam);
        if (item) {
          item.barred = !on;
        }
      },
      neighbourDeals: (on) => {
        sim.noNewDeals = !on;
      },
      disasters: (on) => {
        sim.scenarioDisasters = on;
      },
      // ----- disasters -----
      fire: (x, y) => (x >= 0 && y >= 0 && x < sim.N && y < sim.N ? sim.ignite(x, y) : null),
      riot: (x, y) => sim.riotAt(x, y),
      quake: (strength, warn) => sim.startQuake(false, { strength, warn }),
      storm: (kind) => (STORMS[kind] ? STORMS[kind](sim) : null),
    };
  },

  // The pollution figure of a kind (SCENARIO.DLL 0x10007455 asks the pollution layer's slots +0x78,
  // +0x7c and +0x80, which give its three monthly averages, SIMECO.DLL 0x10007a9e): 0 the air, 1 the
  // water's pollution after the treatment plants, 2 the garbage lying about, each over the tiles
  // that make or hold any (advisers.js cityPollution).  The game works them out at each month's
  // end, so they are kept for the month here.
  scenarioPollution(kind) {
    const month = this.date.y * 12 + this.date.m;
    if (!this.pollutionKept || this.pollutionKept.month !== month) {
      this.pollutionKept = { month, figures: this.cityPollution() };
    }
    const figures = this.pollutionKept.figures;
    return kind === 0 ? figures.air : kind === 1 ? figures.water : kind === 2 ? figures.garbage : 0;
  },

  // Whether the city connects to a neighbour (-1: any) by a kind of connection (the neighbours'
  // link tiles, neighbors.js linkTiles).
  scenarioConnection(neighbour, kind) {
    return this.linkTiles ? this.linkTiles(kind, neighbour).length > 0 : false;
  },

  // A reward or business deal the script offers: its petitioner comes, unless it stands, is
  // unlocked already or is being asked for.
  scenarioOffer(fam, kind) {
    const item = this.rewards.get(fam);
    if (!item || item.built || item.unlocked || item.asked) {
      return;
    }
    if (kind === 'deal' && !item.deal) {
      return;
    }
    this.scenarioPetitions.push(this.knock(item, kind === 'deal' ? 'deal' : 'reward'));
  },

  // A riot the script starts at a tile: at the building there, or the nearest one round it.
  riotAt(x, y) {
    if (this.riots.length >= this.riotSettings.most) {
      return null;
    }
    for (let r = 0; r <= RIOT_REACH; r++) {
      for (let j = -r; j <= r; j++) {
        for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) {
            continue;
          }
          const building = this.riotable(x + i, y + j);
          if (building && !this.riots.some((riot) => riot.building === building)) {
            return this.beginRiot(building, false);
          }
        }
      }
    }
    return null;
  },
};
