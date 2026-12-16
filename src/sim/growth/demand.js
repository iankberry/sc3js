// What the city wants: the game's demand valves for homes, shops and industry, and what the city
// is short of (air pollution is air-pollution.js).  docs/systems/DEMAND-VALVES-NOTES.md says where
// each rule comes from.
//
// A valve adds up a month's supply and demand.  Homes supply residents (valve 3000); every job in a
// shop, a factory or a civic building asks for JobToResFactor (2) residents.  Each home's residents
// of working age (20 to 65) ask for jobs, split between commerce (5000) and industry (8000) by the
// game's EconomicPhases, and the world outside adds ExternalJobDemand (150) of them a month; shops
// and factories supply those jobs.  At the end of the month a valve's target is its demand less its
// supply, plus what its tax rate adds or takes (and, for homes, the economy's cycle), between -2,000
// and 2,000 and under a ceiling that comes down as the city uses up the fun, trade or freight on
// offer (3001, 5001, 8001).  The valve moves toward its target by at most 280 a month, and drops to
// nothing first where the target is on the other side of nothing.  The bars show the valves.
import { dateOf } from '../../city/calendar.js';
import {
  FREIGHT,
  FUN,
  INDUSTRY,
  OCCUPIED,
  RCI,
  RESIDENTS,
  SHOPS,
  TAX_MOST,
  TAX_RATE,
  TAX_TOP,
  TRADE,
  VALVE_MOST,
  VALVE_STEP,
  WORKERS,
} from '../rules.js';
import { clamp } from '../../util/numbers.js';

// the valve each kind of zone's bar shows, and the one that caps it
export const VALVE_OF = { r: RESIDENTS, c: SHOPS, i: INDUSTRY };

export const CAPPED_BY = { r: FUN, c: TRADE, i: FREIGHT };

// The weights of commerce and industry for a number of residents (SIMMISC.DLL 0x10028dab): the
// game's EconomicPhases, in a straight line between two rows in whole numbers.  The game takes the
// size of each change without its sign, so a weight that falls from one row to the next rises
// between them and drops at the row (industry from 50 at nobody to 40 at 33,000 rises to 59 just
// under 33,000).
export function phaseWeights(phases, residents) {
  let lo = phases[0];
  let hi = null;
  for (const row of phases) {
    if (row.pop <= residents) {
      lo = row;
    } else {
      hi = row;
      break;
    }
  }
  if (!lo) {
    return { commerce: 1, industry: 1 };
  }
  if (!hi || lo === hi) {
    return { commerce: lo.commerce, industry: lo.industry };
  }
  const between = (a, b) =>
    Math.trunc((Math.abs(b - a) * (residents - lo.pop)) / (hi.pop - lo.pop)) + a;
  return {
    commerce: between(lo.commerce, hi.commerce),
    industry: between(lo.industry, hi.industry),
  };
}

// A valve's target for the month (SIMRCI.DLL 0x10042e89): demand less supply, plus the tax and the
// economy (shares of the range, cut to whole points), each step held to the range, then under the
// ceiling `cap` makes (cap percent of the range off the top).
export function valveTarget({ supply, demand, tax, economy, cap }) {
  const most = VALVE_MOST;
  const wanted = clamp(demand - supply, -most, most);
  const raw = clamp(wanted + Math.trunc((tax + economy) * most), -most, most);
  const ceiling = most - Math.trunc((cap * most) / 100);
  return Math.max(Math.min(raw, ceiling), -most);
}

// Where a valve stands a month on (SIMRCI.DLL 0x10042e89): at its target if that is within a step
// (VALVE_STEP percent of the range, 280), else a step toward it; a valve on the other side of
// nothing from its target that a step would not bring across drops to nothing.
export function valveStep(value, target) {
  const step = Math.trunc((2 * VALVE_MOST * VALVE_STEP) / 100);
  const gap = target - value;
  if (Math.abs(gap) <= step) {
    return target;
  }
  if (gap > 0) {
    return target > 0 && value < 0 && value + step < 0 ? 0 : value + step;
  }
  return target < 0 && value > 0 && value - step > 0 ? 0 : value - step;
}

// A valve's cap, 0 to 100 (SIMRCI.DLL 0x1000ee50, 0x10016061): none while nothing is asked of the
// valve that caps it, all while more is asked than it supplies, else the percent of it in use.
export function valveCap(supply, demand) {
  return demand <= 0 ? 0 : supply < demand ? 100 : Math.trunc((100 * demand) / supply);
}

// Methods of Sim (see ./sim.js).
export const demanding = {
  // The valves as the city keeps them: for each kind last month's supply and demand, the tax and
  // economy added to it, its cap and where it stands.  A city read from a file starts where the
  // game left it; a new one at nothing.
  readValves() {
    const valves = {};
    const homes = this.city.valveAt(VALVE_OF.r);
    this.valvesRun = !!(homes && (homes.supply || homes.demand));
    for (const kind of RCI) {
      const kept = this.city.valveAt(VALVE_OF[kind]);
      valves[kind] = kept
        ? {
            supply: kept.supply,
            demand: kept.demand,
            tax: kept.tax,
            economy: kept.economy,
            cap: kept.cap,
            value: clamp(kept.value, -VALVE_MOST, VALVE_MOST),
          }
        : { supply: 0, demand: 0, tax: 0, economy: 0, cap: 0, value: 0 };
    }
    // the layer's map of the city: the file's own bytes where it keeps them (see density)
    this.densityMap = this.city.valveMap() || new Uint8Array(this.city.N * this.city.N);
    return valves;
  },

  // The byte the valves' layer keeps for tile (x, y): what the building there supplied and the jobs
  // it gave, a tile, at the last month's end (0 to 255).  The traffic layer reads it when it draws
  // whether a trip is counted (sim/transport/traffic.js, commute).
  density(x, y) {
    const N = this.city.N;
    return this.densityMap[(N - 1 - x) * N + y];
  },

  // The month's end for the layer's map (SIMRCI.DLL 0x1002f5af, 0x1002efe8): every tile of an
  // occupied building is given what a tile of it supplies in residents, commerce and industry and
  // the jobs it has, each added in turn and held at 255.  The game adds them up through the month
  // and makes the map last month's when the month closes; here it is made in one go at the close.
  // Over the saved cities whose valves have run this gives the file's byte on 97 tiles in 100, the
  // rest being cities built on after their month's end (checks/checkdemand.mjs).
  densityMonth() {
    const { city, tuning } = this;
    const N = city.N;
    const map = this.densityMap;
    map.fill(0);
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED) {
        continue;
      }
      const effects = tuning.valves.get(building.fam);
      if (!effects) {
        continue;
      }
      let add = 0;
      for (const id of [RESIDENTS, SHOPS, INDUSTRY]) {
        add = clamp(add + (effects[id] ? effects[id][0] : 0), 0, 255);
      }
      add = clamp(add + (effects[WORKERS] ? effects[WORKERS][1] : 0), 0, 255);
      if (!add) {
        continue;
      }
      const x1 = Math.min(N, building.x + (building.w || 1));
      const y1 = Math.min(N, building.y + (building.d || 1));
      for (let x = building.x; x < x1; x++) {
        const row = (N - 1 - x) * N;
        for (let y = building.y; y < y1; y++) {
          map[row + y] = clamp(map[row + y] + add, 0, 255);
        }
      }
    }
  },

  // The bars, -1 to 1: where the valves stand.
  showValves() {
    this.bars = {};
    for (const kind of RCI) {
      this.bars[kind] = this.valves[kind].value / VALVE_MOST;
    }
  },

  // The economy's cycle (SC3WorldLayer.ini [ListOfWorldValveMapping]): for each valve it names, a
  // list of so many months at so many percent.  The game starts it from the date whenever a city
  // is opened, counting months from January 1900 around the cycle (SIMMISC.DLL 0x100278b0), and
  // from then on each step lasts a month longer than it says, since the count of a step's months
  // runs down to nothing before the next begins (0x100285bb).
  startCycle() {
    this.cycle = new Map();
    const date = dateOf(this.day);
    for (const [valve, steps] of this.tuning.world.cycle) {
      const total = steps.reduce((sum, step) => sum + step.months, 0);
      let months = Math.max(1900, date.y) * 12 + date.m - 22801;
      if (total > 0) {
        months = ((months % total) + total) % total;
      }
      let index = 0;
      for (let tries = 0; tries < steps.length; tries++) {
        const length = steps[index].months;
        if (months < length || !length) {
          break;
        }
        months -= length;
        index = (index + 1) % steps.length;
      }
      const length = steps[index].months;
      this.cycle.set(valve, { index, wait: length > 0 ? length - months : 65000 });
    }
  },

  cycleMonth() {
    for (const [valve, state] of this.cycle) {
      const steps = this.tuning.world.cycle.get(valve);
      if (state.index >= steps.length) {
        state.index = 0;
      }
      if (steps[state.index].months > 0) {
        if (state.wait === 0) {
          state.index = (state.index + 1) % steps.length;
          state.wait = steps[state.index].months;
        } else {
          state.wait--;
        }
      }
    }
  },

  // What the economy adds to a valve now, a share of its range.
  economyOf(valve) {
    const state = this.cycle && this.cycle.get(valve);
    if (!state) {
      return 0;
    }
    return Math.fround(this.tuning.world.cycle.get(valve)[state.index].percent / 100);
  },

  // The game's table of what each tax rate, 0% to TAX_TOP, adds to a valve at a population, as a
  // share of its range (SIMMISC.DLL 0x1000878d, 0x10008865).  Each row of TaxationDemandEffect
  // gives a straight line down from its figure at no tax to nothing at its even rate, and on to its
  // figure at TAX_TOP.  Between two rows the game moves from the lower row by the difference times
  // the population over the rows' distance, not the population past the lower row, so the table
  // overshoots the next row (by a whole row at 80,000 less one person).
  taxTable(pop) {
    const rows = this.tuning.taxEffect;
    const line = (row) => {
      const out = [];
      const low = Math.fround(row.low / 10000);
      const high = Math.fround(row.high / 10000);
      for (let rate = 0; rate <= TAX_TOP; rate++) {
        out.push(
          Math.fround(
            rate < row.even
              ? ((row.even - rate) * low) / row.even
              : rate === row.even
                ? 0
                : ((rate - row.even) * high) / (TAX_TOP - row.even),
          ),
        );
      }
      return out;
    };
    let lo = null;
    let hi = null;
    for (const row of rows) {
      if (row.pop <= pop) {
        lo = row;
      } else {
        hi = row;
        break;
      }
    }
    if (!lo) {
      return new Array(TAX_TOP + 1).fill(0);
    }
    const low = line(lo);
    if (!hi || lo.pop === pop) {
      return low;
    }
    const high = line(hi);
    return low.map((v, rate) => Math.fround(v + ((high[rate] - v) * pop) / (hi.pop - lo.pop)));
  },

  // The city's population as the game shows it on the bar and reads it for its tax table: the
  // residential layer's GetPopulation (SIMRCI.DLL 0x10025199) is the residents valve's supply as
  // the last month's pass added it up, every occupied building with residents in
  // SC3ValveLayer.ini counted at its figure a tile (0x1002f5af), a Military Base's soldiers too
  // (docs/systems/POPULATION-NOTES.md).  It moves once a month.  A city whose valves have never
  // run (a new one, a starter town) is counted from its homes until its first month.
  population() {
    return this.valvesRun ? this.valves.r.supply : this.stats.pop;
  },

  // What a kind's tax rate adds to its valve now, a share of its range.
  taxOf(kind) {
    return this.taxTable(this.population())[Math.min(TAX_TOP, Math.max(0, this.taxRates[kind]))];
  },

  // The tax rates a city's valves tell of, or null: each valve keeps what its rate added to it,
  // and the rate whose figure in the game's table at the city's population (the saved one,
  // population()) is nearest to it is taken.  A city whose valves have never moved tells none.
  // (The rates themselves are in the budget's record: openingTaxRates.)
  keptTaxRates() {
    const table = this.taxTable(this.population());
    const rates = {};
    for (const kind of RCI) {
      const kept = this.city.valveAt(VALVE_OF[kind]);
      if (!kept || !(kept.supply || kept.demand) || !Number.isFinite(kept.tax)) {
        return null;
      }
      let best = TAX_RATE;
      for (let rate = 0; rate <= TAX_MOST; rate++) {
        if (Math.abs(table[rate] - kept.tax) < Math.abs(table[best] - kept.tax)) {
          best = rate;
        }
      }
      rates[kind] = best;
    }
    return rates;
  },

  // The tax rates a city opens with, or null where its file tells none: the rates in the budget's
  // record (city.js taxRates), which is where the game reads them.  This page wrote only the
  // valves' figures until it learned of that record, so a file whose valves tell of other rates
  // is taken as one of its earlier saves and opens at the valves' (a city the game saved between
  // a change of rate and the month's end reads the same way, and opens at the rate before the
  // change).  saveTaxRates keeps the two in step from now on.
  openingTaxRates() {
    const filed = this.city.taxRates;
    const kept = this.keptTaxRates();
    if (filed && kept && RCI.some((kind) => filed[kind] !== kept[kind])) {
      return kept;
    }
    if (filed && RCI.every((kind) => filed[kind] <= TAX_MOST)) {
      return filed;
    }
    return kept;
  },

  // Writes today's tax rates into the file, where it keeps them: the rates in the budget's record
  // and what each adds to its valve.
  saveTaxRates() {
    this.city.taxRates = this.taxRates;
    if (this.valvesRun) {
      for (const kind of RCI) {
        this.city.setValve(VALVE_OF[kind], { tax: this.taxOf(kind) });
      }
    }
  },

  // The highest rate that takes nothing from demand in a city of this size.
  evenTax(pop) {
    const table = this.taxTable(pop);
    let even = 0;
    for (let rate = 0; rate <= TAX_TOP; rate++) {
      if (table[rate] >= 0) {
        even = rate;
      }
    }
    return even;
  },

  // This month's supply and demand of each valve, as the game adds them up.  Every occupied
  // building adds its figures from SC3ValveLayer.ini for each tile it covers (SIMRCI.DLL
  // 0x1002f5af).  A home's residents of working age, rounded, go to the world's valve of workers
  // (0x10025e57), which splits them between commerce and industry by the phases' weights in whole
  // numbers, what is left over going to whichever has had less than its share this month
  // (SIMMISC.DLL 0x100291ff); it starts each month with the world outside's ExternalJobDemand
  // (0x100291e1).  Each job asks for JobToResFactor residents (0x100292ba).  The two ordinances of
  // [OrdinanceEffects] add thousandths of last month's demand for shops and industry
  // (SIMRCI.DLL 0x1002efe8), and water and power conservation each take 3 in 100 of last month's
  // demand for industry (0x10016061).
  valveFlows() {
    const { city, tuning, valves } = this;
    const world = tuning.world;
    const flows = {};
    for (const kind of RCI) {
      flows[kind] = { supply: 0, demand: 0 };
    }
    const share = this.workforce().share;
    const workers = [];
    let jobs = 0;
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED) {
        continue;
      }
      const effects = tuning.valves.get(building.fam);
      if (!effects) {
        continue;
      }
      const tiles = (building.w || 1) * (building.d || 1);
      if (effects[RESIDENTS] && effects[RESIDENTS][0]) {
        const residents = effects[RESIDENTS][0] * tiles;
        flows.r.supply += residents;
        workers.push(Math.round(residents * share));
      }
      if (effects[WORKERS]) {
        jobs += effects[WORKERS][1] * tiles;
      }
      if (effects[SHOPS]) {
        flows.c.supply += effects[SHOPS][0] * tiles;
      }
      if (effects[INDUSTRY]) {
        flows.i.supply += effects[INDUSTRY][0] * tiles;
      }
    }
    flows.r.demand = world.perJob * jobs;
    const weights = phaseWeights(world.phases, flows.r.supply);
    const sum = weights.commerce + weights.industry;
    let commerce = 0;
    let industry = 0;
    const split = (count) => {
      if (count <= 0 || sum <= 0) {
        return;
      }
      let c = Math.floor((count * weights.commerce) / sum);
      let i = Math.floor((count * weights.industry) / sum);
      const rest = count - c - i;
      if (rest > 0) {
        const now = commerce + industry > 0 ? commerce / (commerce + industry) : 0;
        if (now < weights.commerce / sum) {
          c += rest;
        } else {
          i += rest;
        }
      }
      commerce += c;
      industry += i;
    };
    split(world.outsideJobs);
    for (const count of workers) {
      split(count);
    }
    flows.c.demand = commerce;
    flows.i.demand = industry;
    flows.shops = sum > 0 ? weights.commerce / sum : 0;
    const laws = this.ordSettings;
    for (const key in laws.wants) {
      if (this.enacted(key)) {
        for (const kind of ['c', 'i']) {
          flows[kind].demand += Math.round((valves[kind].demand * laws.wants[key][kind]) / 1000);
        }
      }
    }
    for (const key in laws.industry) {
      if (this.enacted(key)) {
        flows.i.demand += Math.trunc((laws.industry[key] * valves.i.demand) / -100);
      }
    }
    return flows;
  },

  // Demand for each kind of zone: where each valve stands as a bar, -1 to 1 (`r`, `c`, `i`), and
  // for each kind `now`, the valve's figures this month, `target`, where it is heading, `tax`, what
  // its tax rate adds in points, and `need`, how many more residents or jobs may start building
  // today: the lower of where the valve stands and where it is heading, less what is already
  // being built.  (The game's own zone developers, which turn a valve into lots, are not built
  // yet.)  `shops` is commerce's share of the jobs residents ask for.
  wanted() {
    const { stats } = this;
    const flows = this.valveFlows();
    const out = { now: {}, target: {}, tax: {}, need: {}, shops: flows.shops };
    for (const kind of RCI) {
      const valve = this.valves[kind];
      const now = {
        supply: flows[kind].supply,
        demand: flows[kind].demand,
        tax: this.taxOf(kind),
        economy: this.economyOf(VALVE_OF[kind]),
        cap: valveCap(stats.give[CAPPED_BY[kind]], stats.ask[CAPPED_BY[kind]]),
      };
      out.now[kind] = now;
      out.target[kind] = valveTarget(now);
      out.tax[kind] = Math.trunc(now.tax * VALVE_MOST);
      out[kind] = valve.value / VALVE_MOST;
      out.need[kind] = Math.min(valve.value, out.target[kind]) - stats.coming[kind];
    }
    return out;
  },

  // The end of a month: the economy's cycle moves on, each valve takes this month's figures and a
  // step toward its target, and the file is given them where it keeps the valves.
  valveMonth() {
    this.cycleMonth();
    const demand = this.wanted();
    const { city, stats } = this;
    for (const kind of RCI) {
      const valve = this.valves[kind];
      const now = demand.now[kind];
      valve.value = valveStep(valve.value, demand.target[kind]);
      Object.assign(valve, now);
      city.setValve(VALVE_OF[kind], {
        supply: now.supply,
        demand: now.demand,
        economy: now.economy,
        tax: now.tax,
        cap: now.cap,
        value: valve.value,
      });
      city.setValve(CAPPED_BY[kind], {
        supply: stats.give[CAPPED_BY[kind]],
        demand: stats.ask[CAPPED_BY[kind]],
      });
    }
    this.valvesRun = true;
    this.densityMonth();
    this.demand = this.wanted();
    this.showValves();
  },

  // what stops the city growing, in the game's words
  needs() {
    const stats = this.stats;
    const land = this.land;
    const out = [];
    if (!this.ready) {
      return out;
    }
    if (!land.zoned && !stats.lots.r && !stats.lots.c && !stats.lots.i) {
      out.push('City Needs Zones');
    }
    if (!stats.plants || (land.zoned && land.dark === land.zoned)) {
      out.push('City Needs Power');
    } else if (this.grids.some((grid) => grid.short)) {
      out.push('City Needs More Power');
    }
    if (!this.count.roads || (land.zoned && land.far === land.zoned - land.dark && land.far > 0)) {
      out.push('City Needs Roads');
    }
    if (!stats.water.made && stats.lots.r + stats.lots.c + stats.lots.i > 0) {
      out.push('City Needs Water');
    } else if (stats.water.short > 0) {
      out.push('City Needs More Water');
    }
    return out;
  },
};
