// SimCity 3000 Unlimited - the clock, growth and the yearly budget.
// Works on a City and an Editor (city/city.js, edit/editor.js) and touches nothing in the browser,
// so the Node checks can run it.
//
// What comes from the game's own settings files (Apps/Sys/SYS.PAK) and what is a rule of the port's
// is marked on each constant and written up in docs/systems/GROWTH-NOTES.md and (water)
// docs/systems/WATER-NOTES.md.  Demand is the game's own valves (demand.js,
// docs/systems/DEMAND-VALVES-NOTES.md); the zone developers that turn it into lots, finish them,
// rebuild them and empty them are the game's own too (developer.js,
// docs/systems/ZONE-DEVELOPER-NOTES.md).
// The services (crime, police and fire cover, schools, hospitals) and the departments that pay for
// them are in services.js and docs/systems/BUDGET-DEPARTMENTS-NOTES.md.  Traffic (the trips people
// make and what they leave on the roads) is in traffic.js and docs/systems/TRAFFIC-NOTES.md.  The
// ordinances are in ordinances.js and docs/systems/ORDINANCE-RULES-NOTES.md.  Garbage (what
// buildings throw away, the landfill, the burners and recycling) is in garbage.js, landfill.js and
// docs/systems/GARBAGE-NOTES.md.  The neighbours, the connections to them and the deals for power,
// water and garbage are in neighbors.js and docs/systems/NEIGHBOR-NOTES.md.
// Fire is in fire.js and docs/systems/FIRE-NOTES.md.  Arrests, jails and the
// police and fire strikes are in police.js and docs/systems/SERVICES-NOTES.md.
import { dateOf, dayOf } from '../city/calendar.js';
import { advising } from './advisers/advisers.js';
import { adviserLooks } from './advisers/adviser-looks.js';
import { auras, readAura } from './growth/aura.js';
import { airPollution } from './environment/air-pollution.js';
import { demanding } from './growth/demand.js';
import { developing } from './growth/developer.js';
import { burning } from '../disasters/fire.js';
import { garbageHandling } from './utilities/garbage.js';
import { garbagePass } from './utilities/garbage-pass.js';
import { landfilling } from './utilities/landfill.js';
import { gridding } from './utilities/grids.js';
import { growing } from './growth.js';
import { landValues } from './growth/land-value.js';
import { pollutionPass } from './environment/pollution-pass.js';
import { crimePass } from './services/crime-pass.js';
import { borrowing } from './city-hall/loans.js';
import { neighbouring } from './city-hall/neighbors.js';
import { ordaining } from './city-hall/ordinances.js';
import { recreation } from './growth/parks.js';
import { buildingFigures } from './city-hall/building-figures.js';
import { policing } from './services/police.js';
import { porting } from './transport/ports.js';
import { radiating } from './utilities/radiation.js';
import { mulberry } from './random.js';
import { inventing } from './advisers/inventions.js';
import { roadWearing } from './transport/road-wear.js';
import { ageing } from './growth/residents.js';
import { petitioning } from './advisers/petitioners.js';
import { rewarding } from './city-hall/rewards.js';
import { rioting } from '../disasters/riot.js';
import { twisting } from '../disasters/tornado.js';
import { quaking } from '../disasters/earthquake.js';
import { whirling } from '../disasters/whirlpool.js';
import { swarming } from '../disasters/locusts.js';
import { clouding } from '../disasters/toxic.js';
import { visiting } from '../disasters/ufo.js';
import { falling } from '../disasters/junk.js';
import { parading } from '../disasters/parade.js';
import { wrecking } from '../disasters/wreck.js';
import { alerting } from '../disasters/alerts.js';
import { reporting } from '../disasters/reports.js';
import {
  FILTHY,
  OCCUPIED,
  RCI,
  RESIDENTS,
  TAX_MOST,
  TAX_RATE,
  WORKERS,
  kindOfFam,
  monthTax,
  tripDay,
  tripWeek,
} from './rules.js';
import {
  DEPARTMENTS,
  FUNDING_MOST,
  deptOf,
  efficiency,
  readServices,
  savedFunding,
  serviceMaps,
  strikeChance,
} from './services/services.js';
import { surveying } from './survey.js';
import { trafficking } from './transport/traffic.js';
import { readTuning } from './tuning.js';
import { waterPollution } from './environment/water-pollution.js';
import { chronicling } from './history.js';
import { cheating } from './city-hall/cheats.js';
import { yearTurning } from './city-hall/year-end.js';
import { weathering } from './environment/weather.js';
import { scenarioRunning } from './scenario/scenario.js';
import { extend } from '../util/extend.js';
import { clamp } from '../util/numbers.js';

// The departments whose strikes have rules of their own: the schools, colleges and hospitals
// (residents.js) and the police and the fire service (police.js).
const OWN_STRIKES = new Set(['education', 'health', 'police', 'fire']);

// The power plants and the waste-to-energy plant: the game keeps the same four figures on each
// (docs/systems/AGEING-NOTES.md).
const PLANT_FIGURES = new Set([12111, 12112, 12113, 12114, 12115, 12116, 12117, 12118, 12853]);

// The books: tax by kind of zone, the fares paid on buses, trains and the subway, what the
// ordinances and the deals with neighbours bring in and cost, what the business deals bring in
// (rewards.js), and what each department of the budget spends (services.js lists them in the
// game's order).
const zeroBooks = () => {
  const spend = {};
  for (const [dept] of DEPARTMENTS) {
    spend[dept] = 0;
  }
  return {
    months: 0,
    tax: { r: 0, c: 0, i: 0 },
    fares: 0,
    ordinances: { income: 0, cost: 0 },
    deals: { income: 0, cost: 0 },
    business: 0,
    loans: 0,
    relief: 0,
    spend,
  };
};

// A set of books' income: the tax of all three kinds, the fares, what ordinances, deals with
// neighbours and business deals bring in, and the disaster relief paid (year-end.js).
export const income = (b) =>
  b.tax.r +
  b.tax.c +
  b.tax.i +
  b.fares +
  b.ordinances.income +
  b.deals.income +
  b.business +
  (b.relief || 0);

// A set of books' spending: the ordinances, the deals, the loans' payments and all departments
// together.
export const expense = (b) => {
  let total = b.ordinances.cost + b.deals.cost + (b.loans || 0);
  for (const [dept] of DEPARTMENTS) {
    total += b.spend[dept];
  }
  return total;
};

// The running city: the clock, growth, services and the budget.
export class Sim {
  // opts.seed fixes the random choices (the checks use it); opts.day sets the date for files that
  // carry none; opts.disasters lets fires start by themselves; opts.invented makes everything the
  // game invents with the years available from the start (inventions.js)
  constructor(city, editor, opts = {}) {
    this.city = city;
    this.editor = editor;
    this.N = city.N;
    this.tuning = readTuning(editor.assets);
    this.ready = this.tuning.ok && this.tuning.valves.size > 0 && this.tuning.zones.size > 0;
    // the services: the game's settings for them, each department's funding in percent (a city read
    // from a file starts with the funding its budget's record keeps, city.js funding, or in a
    // file that keeps none with what its stations and schools were being paid), the maps (worked
    // out when first asked for after a change), and the city's education and life expectancy
    this.serviceSettings = readServices(editor.assets);
    this.funding = savedFunding(city.buildings, this.tuning.upkeep, this.serviceSettings);
    const filed = city.funding;
    if (filed) {
      for (const dept in filed) {
        this.funding[dept] = Math.min(FUNDING_MOST, filed[dept]);
      }
    }
    this.svc = null;
    // how the people feel about each part of the city (aura.js): the game's settings, and the map,
    // worked out when first asked for after a change
    this.auraSettings = readAura(editor.assets);
    this.auraGrid = null;
    this.grimy = null;
    this.eq = null;
    this.life = null;
    // departments on strike: how many months each has been out (the schools', colleges' and
    // hospitals' strikes are kept in the file with the residents; of the others a city read from a
    // file starts at work)
    this.strikes = {};
    // which of the port's pieces beyond the game are on (app/extensions.js): none unless the page
    // that opened the city turned some on, and then the page's own object, changed in place
    this.extensions = opts.extensions || {};
    this.day = city.day || opts.day || dayOf(1900, 1, 1);
    this.rnd = mulberry(
      opts.seed !== undefined
        ? opts.seed
        : (this.day * 31 + city.buildings.length * 2654435761) >>> 0,
    );
    // the tax rate of each kind of zone, in percent
    this.taxRates = { r: TAX_RATE, c: TAX_RATE, i: TAX_RATE };
    this.average = 0;
    // the game's demand valves (demand.js), and the bars that show them, -1 to 1
    this.valves = this.readValves();
    this.startCycle();
    this.showValves();
    this.books = this.openBooks();
    this.lastYear = null;
    this.monthly = zeroBooks();
    // disaster relief (year-end.js): what the disasters under way have destroyed, whether the
    // warning siren was heeded while they raged, and the relief paid this month, which goes into
    // the year's books as the month turns
    this.damage = 0;
    this.warned = false;
    this.reliefNow = 0;
    // the land value layer's working figures (land-value.js)
    this.lv = null;
    this.seen = -1;
    // what each zone developer counts as demand met in this pass (the supply of the lots begun,
    // filled again and abandoned since the pass began: sim/growth/developer.js).  A city starts on
    // a new pass; the figure the file keeps (city.filledDemand) is left, as the game seems to (an
    // estimate: docs/systems/ZONE-DEVELOPER-NOTES.md).
    this.filled = {};
    for (const kind of RCI) {
      this.filled[kind] = 0;
    }
    // every building the game can grow, by kind and lot side; the power each building uses; and the
    // game's building families, each split into its buildings and its fillers with the weights the
    // family gives them
    this.grow = new Map();
    this.use = new Map();
    this.fams = new Map();
    const byId = new Map();
    const assets = editor.assets;
    if (this.ready) {
      for (const item of editor.catalogue()) {
        this.use.set(item.id, item.power || 0);
        if (!kindOfFam(item.fam) || item.w !== item.d) {
          continue;
        }
        byId.set(item.id, item);
        let sizes = this.grow.get(item.fam);
        if (!sizes) {
          this.grow.set(item.fam, (sizes = new Map()));
        }
        if (!sizes.has(item.w)) {
          sizes.set(item.w, []);
        }
        sizes.get(item.w).push(item);
      }
    }
    const group = (pairs) => {
      const groups = { bld: [], fill: [] };
      for (const [item, w] of pairs) {
        (assets.isFiller(item.id) ? groups.fill : groups.bld).push([item, w]);
      }
      groups.bld1 = groups.bld.filter((e) => e[0].w === 1);
      groups.fill1 = groups.fill.filter((e) => e[0].w === 1);
      return groups;
    };
    for (const [id, f] of assets.families || []) {
      const found = group(
        f.members
          .map((sizes) => [byId.get(sizes.id), sizes.weight])
          .filter((e) => e[0] && e[0].fam === f.use),
      );
      if (found.bld.length || found.fill.length) {
        this.fams.set(id, found);
      }
    }
    // for a kind no developer rule covers
    for (const [fam, sizes] of this.grow) {
      this.fams.set('kind' + fam, group([].concat(...sizes.values()).map((item) => [item, 1])));
    }
    this.startOrdinances(this.day * 173 + city.buildings.length);
    this.startTraffic(this.day * 131 + city.buildings.length);
    this.startGarbage();
    this.startFoul();
    this.startNeighbours(this.day * 197 + city.buildings.length);
    this.startFires(this.day * 211 + city.buildings.length, opts.disasters);
    this.startRiots(this.day * 227 + city.buildings.length);
    this.startTornadoes(this.day * 229 + city.buildings.length);
    this.startWhirlpools(this.day * 233 + city.buildings.length);
    this.startQuakes(this.day * 239 + city.buildings.length);
    this.startLocusts(this.day * 241 + city.buildings.length);
    this.startToxic(this.day * 251 + city.buildings.length * 3);
    this.startUfos(this.day * 263 + city.buildings.length * 5);
    this.startJunks(this.day * 269 + city.buildings.length * 7);
    this.startAlerts(this.day * 271 + city.buildings.length * 11);
    this.startResidents(this.day * 223 + city.buildings.length);
    this.startPolice(this.day * 227 + city.buildings.length);
    this.startPorts();
    this.startRewards();
    this.startPetitioners(this.day * 283 + city.buildings.length);
    this.startParades(this.day * 311 + city.buildings.length * 13);
    this.startInventions(
      opts.seed !== undefined ? opts.seed * 281 + 1 : this.day * 281 + city.buildings.length,
      !!opts.invented,
    );
    this.startPlants(this.day * 239 + city.buildings.length);
    // the advisers' topics (advisers.js); a city just made is greeted
    this.startAdvisers(
      opts.seed !== undefined ? opts.seed * 293 + 1 : this.day * 293 + city.buildings.length,
      !!city.newCity,
    );
    this.startRoadWear(opts.seed !== undefined ? opts.seed * 283 + 1 : this.day * 283 + 1);
    // the weather layer's season and state, timed by real time (weather.js); opts.clock gives the
    // checks their own clock
    this.startWeather(opts.clock);
    // a city begun on Hard borrows its start money (year-end.js)
    this.hardLoan();
    this.startHistory(opts.seed !== undefined ? opts.seed * 307 + 1 : this.day * 307 + 1);
    // no cheat set; "I am weak" makes everything free (cheats.js)
    this.startCheats();
    editor.weak = () => this.cheatOn('weak');
    editor.offered = (item) => this.whyNotOffered(item);
    editor.invented = (what) => this.whyNotInvented(what);
    // what the tire recycling ordinance takes off a family's price to build (ordinances.js)
    editor.discount = (fam) =>
      this.enacted('tires') && this.ordSettings.tireFams.has(fam)
        ? this.ordSettings.roads.tires
        : 0;
    this.trafficLaws();
    if (this.ready) {
      this.survey();
      // the land value layer goes on from where the file's pass stood (land-value.js)
      this.startValues();
      // A city read from a file starts at the rates the file keeps (openingTaxRates in
      // demand.js); a new one at the game's opening rate or, where that would hold demand back
      // at its size, at the highest rate that does not.
      const kept = this.openingTaxRates();
      const even = Math.min(TAX_RATE, this.evenTax(this.population()));
      if (kept || even !== TAX_RATE) {
        this.taxRates = kept || { r: even, c: even, i: even };
        this.demand = this.wanted();
      }
      for (const kind of RCI) {
        this.valves[kind].tax = this.taxOf(kind);
      }
      this.garbageMonth(false);
      // the garbage month that the days fill in (garbage-pass.js)
      this.garbageOpen();
      this.foulMonth(false);
      // the pollution layer's daily pass starts on a new list of squares (pollution-pass.js)
      this.startPollution(
        opts.seed !== undefined ? opts.seed * 311 + 1 : this.day * 311 + city.buildings.length,
      );
      this.month(false);
      this.shown = this.population();
      // the advisers' rules as the city starts (advisers.js)
      this.adviserStart();
    }
  }
  // ----- services -----
  // How well a department works, in percent.  The schools and hospitals keep their staff on
  // strike: what a strike does to them is in residents.js.
  eff(dept) {
    const out = dept !== 'education' && dept !== 'health' && this.striking(dept);
    return efficiency(this.funding[dept], this.serviceSettings, dept, out);
  }
  // Whether a department's workers are on strike.
  striking(dept) {
    return this.strikes[dept] !== undefined;
  }
  // A month of the workers' patience.  A department paid less than they accept may walk out, by
  // chance, more likely the less it is paid (services.js).  A strike ends when the funding is back
  // at what they accept (setFunding), or by itself after the game's longest strike for that
  // department; if the funding is still short then, they may walk out again.  The police and the
  // fire service work badly on strike; mass transit stops (traffic.js).  The schools, colleges and
  // hospitals (residents.js) and the police and the fire service (police.js, by the day) have the
  // game's own rule for strikes and are passed over here: what is left is mass transit.
  walkouts() {
    const { serviceSettings, funding, strikes } = this;
    let changed = false;
    for (const dept in serviceSettings.floor) {
      if (OWN_STRIKES.has(dept)) {
        continue;
      }
      if (strikes[dept] !== undefined) {
        if (++strikes[dept] >= serviceSettings.strikeMost[dept]) {
          delete strikes[dept];
          changed = true;
        }
      } else {
        const chance = strikeChance(funding[dept], serviceSettings, dept);
        if (chance > 0 && this.rnd() < chance) {
          strikes[dept] = 0;
          changed = true;
          if (dept === 'transit') {
            this.dropRides();
          }
        }
      }
    }
    if (changed) {
      this.svc = null;
      this.folk = null;
    }
    return changed;
  }
  // Whether any tile of a building has power.
  lit(building) {
    const N = this.N;
    const powered = this.powered;
    for (let j = 0; j < (building.d || 1); j++) {
      for (let i = 0; i < (building.w || 1); i++) {
        if (powered[(building.y + j) * N + building.x + i]) {
          return true;
        }
      }
    }
    return false;
  }
  // The crime map, the police and fire cover and each station's reach (services.js), kept until the
  // city or the funding changes.
  services() {
    if (!this.svc) {
      this.svc = serviceMaps(
        this.N,
        this.city.buildings,
        this.serviceSettings,
        { police: this.eff('police'), fire: this.eff('fire') },
        (b) => this.lit(b),
        this.lawCrime(),
      );
    }
    return this.svc;
  }
  // Crime on a tile, 0 to 255.
  crimeAt(x, y) {
    return this.serviceSettings.ok ? this.crimeTiles()[y * this.N + x] : 0;
  }
  // Schools, colleges and hospitals for the whole city: desks, students, staff and grades
  // (residents.js).  Kept until the city or the funding changes.
  people() {
    if (!this.folk) {
      this.folk = this.folkNow();
    }
    return this.folk;
  }
  // How polluted the air and the water are where people live, 0 to 1: the two as the Query window
  // adds them up, read at the middle of each square of 8 tiles and counted by the residents of the
  // square.  Kept until the next survey.
  grime() {
    if (this.grimy !== null) {
      return this.grimy;
    }
    const N = this.N;
    const squares = (N + 7) >> 3;
    const residents = new Float64Array(squares * squares);
    let all = 0;
    let sum = 0;
    for (const building of this.city.buildings) {
      if ((building.st & 255) === OCCUPIED && kindOfFam(building.fam) === 'r') {
        const units = this.units(building, 'r');
        residents[(building.y >> 3) * squares + (building.x >> 3)] += units;
        all += units;
      }
    }
    for (let k = 0; k < squares * squares; k++) {
      if (residents[k]) {
        const x = Math.min(N - 1, (k % squares) * 8 + 4);
        const y = Math.min(N - 1, ((k / squares) | 0) * 8 + 4);
        sum += residents[k] * Math.min(1, (this.airAt(x, y) + this.foulAt(x, y)) / FILTHY);
      }
    }
    return (this.grimy = all ? sum / all : 0);
  }
  // Sets a department's funding, 0 to 120 percent of what its buildings (or the roads) need.  It
  // changes what the department costs from this month on, and for the police, fire, education and
  // health how well they work.  Mass transit paid less than in full has fewer trips go by bus,
  // train and subway, and none while its workers are on strike (traffic.js).  Roads only cost
  // less or more so far: worn roads are not simulated.
  setFunding(dept, pct) {
    if (!(dept in this.funding)) {
      return false;
    }
    pct = clamp(Math.round(pct), 0, FUNDING_MOST);
    if (pct === this.funding[dept]) {
      return true;
    }
    this.funding[dept] = pct;
    if (pct >= this.backAt(dept) && dept !== 'education' && dept !== 'health') {
      if (dept === 'police' || dept === 'fire') {
        this.endStrike(dept);
      }
      delete this.strikes[dept];
    }
    this.svc = null;
    this.folk = null;
    this.month(false);
    return true;
  }
  // The figures the page shows beside the budget: average crime where people live and work, the
  // share of buildings the police and the fire stations cover, education and life expectancy.
  report() {
    const { N, city } = this;
    const maps = this.services();
    const kept = this.crimeTiles();
    let count = 0;
    let crime = 0;
    let policed = 0;
    let safe = 0;
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED || !kindOfFam(building.fam)) {
        continue;
      }
      const k = (building.y + ((building.d || 1) >> 1)) * N + building.x + ((building.w || 1) >> 1);
      count++;
      crime += kept[k];
      if (maps.police[k] > 0) {
        policed++;
      }
      if (maps.fire[k] > 0) {
        safe++;
      }
    }
    return {
      crime: count ? crime / count : 0,
      policed: count ? policed / count : 0,
      fireCover: count ? safe / count : 0,
      eq: this.eq,
      life: this.life,
      people: this.people(),
      strikes: DEPARTMENTS.map((d) => d[0]).filter((d) => this.striking(d)),
    };
  }
  // Today as { y, m, d }.
  get date() {
    return dateOf(this.day);
  }
  // One figure from the game's table of what a building family gives and takes.
  valve(building, id, which) {
    const v = this.tuning.valves.get(building.fam);
    const e = v && v[id];
    return e ? e[which] : 0;
  }
  // Residents of a home or jobs in a shop or factory.  The game's table gives them for one tile:
  // summed over the tiles that occupied homes and their fillers cover, it comes within 1.5% of the
  // population the game itself stored in 20 of its 25 cities.
  units(building, kind) {
    return (
      (kind === 'r' ? this.valve(building, RESIDENTS, 0) : this.valve(building, WORKERS, 1)) *
      (building.w || 1) *
      (building.d || 1)
    );
  }
  // How dense a building on this tile may be: any density its zone allows where there is water, the
  // smallest kind only where there is none.  That is the game's rule (its utilities advisor says
  // zones without water grow only low-density buildings whatever they are zoned for), and the
  // bundled files bear it out: of their 27,833 buildings of the denser kinds, 7 stand more than 7
  // tiles from a pipe.
  stageAt(x, y) {
    return this.watered[y * this.N + x] === 1 ? 3 : 1;
  }
  // does water reach the building?
  wet(building) {
    const N = this.N;
    const w = this.watered;
    for (let j = 0; j < (building.d || 1); j++) {
      for (let i = 0; i < (building.w || 1); i++) {
        if (w[(building.y + j) * N + building.x + i] === 1) {
          return true;
        }
      }
    }
    return false;
  }

  // ----- age -----
  // How long a power plant, a pump or another of the buildings that wear out lasts, in months: {
  // life, decline }.  A power plant read from a file carries both among its own figures (keys
  // 2351faf9 and 2351fafa); for the rest, and for one built here, they are the game's settings, a
  // new plant's life moved by up to the game's percentage either way (which way is fixed by where
  // it stands).
  span(building) {
    const range = this.tuning.span.get(building.fam);
    if (!range) {
      return null;
    }
    const own = building.props && building.props.get(0x2351faf9);
    if (own > 0) {
      return { life: own, decline: building.props.get(0x2351fafa) || own };
    }
    if (building.life === undefined) {
      const scatter =
        ((((building.x * 73856093) ^ (building.y * 19349663) ^ (building.id * 83492791)) >>> 0) %
          2001) /
          1000 -
        1;
      building.life = Math.round(range.life * (1 + (range.vary / 100) * scatter));
    }
    return { life: building.life, decline: (building.life * range.decline) / range.life };
  }
  // A building's age in years (not whole), or null where nothing says when it was built.  The file
  // keeps the year and the day of the year for the city's own buildings, not for homes, shops and
  // factories; one built here is dated when the simulation first sees it, and saved with that date
  // as the game saves its own (dateNew below).
  age(building) {
    const born =
      building.year !== undefined
        ? dayOf(building.year, 1, 1) + Math.max(1, building.yday || 1) - 1
        : building.born;
    return born === undefined ? null : Math.max(0, (this.day - born) / 365.25);
  }
  // Date a building that wears out and has no date yet.  One built here gets the year and the day
  // of the year in its record, with the flag the game sets for them (00400000), so the date is
  // saved with the city.  One read from a file without a date keeps its record byte for byte and is
  // only dated for as long as the page is open.
  dateNew(building) {
    if (building.recordStart !== undefined) {
      building.born = this.day;
      return;
    }
    const y = dateOf(this.day).y;
    building.year = y;
    building.yday = this.day - dayOf(y, 1, 1) + 1;
    building.flags = (building.flags | 0x00400000) >>> 0;
    // a power plant's own figures, as the game keeps them on every plant (keys 2351faf8 to
    // 2351fafb: the months overworked, the lifespan in months, the month its decline starts, given
    // up on), so that its life is saved with it
    if (PLANT_FIGURES.has(building.fam)) {
      const range = this.span(building);
      for (const [key, value] of [
        [0x2351faf8, 0],
        [0x2351faf9, range ? range.life : 0],
        [0x2351fafa, range ? Math.round(range.decline) : 0],
        [0x2351fafb, 0],
      ]) {
        if (!building.props || !building.props.has(key)) {
          this.city.setProp(building, key, value);
        }
      }
    }
  }
  // How much of its full output a building still gives, 1 to 0: all of it until its decline starts,
  // then less in a straight line, none at the end of its life
  vigour(building) {
    const range = this.span(building);
    const age = this.age(building);
    if (!range || age === null) {
      return 1;
    }
    const m = age * 12;
    return m <= range.decline
      ? 1
      : m >= range.life
        ? 0
        : (range.life - m) / (range.life - range.decline);
  }

  // ----- money -----
  // Sets the tax rate of one kind of zone, 0 to TAX_MOST percent.  It changes the tax from this
  // month on and what the rate adds to that kind's valve (taxOf in demand.js); the bar moves with
  // the valve at the end of the month, as the game's does.
  setTax(kind, pct) {
    if (!(kind in this.taxRates)) {
      return false;
    }
    pct = clamp(Math.round(pct), 0, TAX_MOST);
    if (pct === this.taxRates[kind]) {
      return true;
    }
    this.taxRates[kind] = pct;
    this.demand = this.wanted();
    this.month(false);
    return true;
  }
  // One month of tax and upkeep at today's city, added to the year's books (unless keep is false).
  // Nothing is paid until the year ends.  Tax is the game's monthly formula (rules.js, monthTax):
  // for each kind of zone its rate x its residents or jobs x the city's average land value x the
  // kind's transmogrifier x 0.0001, the average never taken below the game's MinAverageLV.  The
  // average is the land value layer's from its last whole round (this.average, land-value.js),
  // as the game's sum reads it (SIMMISC.DLL 0x100090a7): it moves once in 60 days.  Each
  // of the city's own buildings costs the game's optimal upkeep times its department's funding; so
  // do the roads (a tenth less with the tire recycling ordinance), and the rails (which the game
  // counts under mass transit).  Each ordinance in force costs or brings in its monthly sum
  // (ordinances.js), and each deal with a neighbour its own (neighbors.js).  With the books,
  // under-paid workers may walk out (walkouts), and the residents live a month: every age learns
  // and is cared for, and in January is a year older (residents.js).
  month(keep = true) {
    const { city, tuning, funding } = this;
    const monthBooks = zeroBooks();
    monthBooks.months = 1;
    this.auraGrid = null;
    const taxable = { r: 0, c: 0, i: 0 };
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED) {
        continue;
      }
      const kind = kindOfFam(building.fam);
      const up = tuning.upkeep.get(building.fam);
      const dept = up && deptOf(building.fam);
      if (dept) {
        monthBooks.spend[dept] += (up * funding[dept]) / 100;
      }
      if (kind) {
        taxable[kind] += this.units(building, kind);
      }
    }
    const taxed = Math.max(tuning.tax.leastValue, this.average);
    for (const kind of RCI) {
      monthBooks.tax[kind] = monthTax(this.taxRates[kind], taxable[kind], taxed, tuning.tax[kind]);
    }
    // the roads' and the rails' upkeep by the game's figures for a tile (road-wear.js)
    const due = this.transportDue();
    monthBooks.spend.roads +=
      ((due.roads * funding.roads) / 100) * this.lawShare(this.ordSettings.roads);
    monthBooks.ordinances = this.lawBooks();
    monthBooks.deals = this.dealBooks();
    monthBooks.business = this.businessIncome();
    // the loans' payments (loans.js): at the turn of a month those of the month just ended
    if (keep) {
      const { m, y } = this.date;
      monthBooks.loans = this.loanMonth(m === 1 ? { m: 12, y: y - 1 } : { m: m - 1, y });
    } else {
      monthBooks.loans = this.loanPayments();
    }
    monthBooks.spend.transit += (due.transit * funding.transit) / 100;
    // the fares of the month just ended (traffic.js), taken as what a month brings in
    monthBooks.fares = this.lastTally ? this.lastTally.fares : 0;
    this.monthly = monthBooks;
    if (!keep) {
      return;
    }
    const yearBooks = this.books;
    yearBooks.months++;
    for (const k of RCI) {
      yearBooks.tax[k] += monthBooks.tax[k];
    }
    yearBooks.fares += monthBooks.fares;
    yearBooks.ordinances.income += monthBooks.ordinances.income;
    yearBooks.ordinances.cost += monthBooks.ordinances.cost;
    yearBooks.deals.income += monthBooks.deals.income;
    yearBooks.deals.cost += monthBooks.deals.cost;
    yearBooks.business += monthBooks.business;
    yearBooks.loans += monthBooks.loans;
    // the relief paid in the month just ended joins the year's (SIMMISC.DLL 0x10007f10)
    yearBooks.relief += this.reliefNow;
    for (const [dept] of DEPARTMENTS) {
      yearBooks.spend[dept] += monthBooks.spend[dept];
    }
    this.keepSums(monthBooks, this.reliefNow);
    this.reliefNow = 0;
    this.walkouts();
    this.residentsMonth(this.date.m === 1);
  }
  // The year's books as the city was saved: the year so far of every row of the budget's record
  // (city/budget-sums.js), so that the Budget window shows what the game's would after a load.  The
  // months in them are those ended this year (the game's estimate takes the month under way and
  // those after it, SIMMISC.DLL 0x10008c7a).  The loans' year is the loans' own record's
  // (loans.js).  A file with no budget's record starts with nothing.
  openBooks() {
    const books = zeroBooks();
    books.months = this.date.m - 1;
    const sums = this.city.budgetSums;
    if (!sums) {
      return books;
    }
    for (const k of RCI) {
      books.tax[k] = sums.tax[k].year;
    }
    books.fares = sums.fares.year;
    books.ordinances = { income: sums.ordinanceIncome.year, cost: sums.ordinanceCost.year };
    books.deals = { income: sums.dealsIncome.year, cost: sums.dealsCost.year };
    books.business = sums.business.year;
    books.loans = this.city.loans ? this.city.loans.year : 0;
    books.relief = sums.relief.year;
    for (const [dept] of DEPARTMENTS) {
      books.spend[dept] = sums.spend[dept].year;
    }
    return books;
  }
  // Keeps the budget's record in step with the books, as the game's monthly turn does
  // (SIMMISC.DLL 0x10007d88): the month just ended in its slot (January first), and every row's
  // year so far.  `month` is that month's books, `relief` its relief; with no `month`, the years
  // alone (the year's end puts them at nothing).
  keepSums(month = null, relief = 0) {
    const sums = this.city.budgetSums;
    if (!sums) {
      return;
    }
    const { m } = this.date;
    const slot = (m === 1 ? 12 : m - 1) - 1;
    const y = this.books;
    const keep = (row, year, monthly) => {
      row.year = Math.round(year);
      if (month) {
        row.months[slot] = Math.round(monthly);
      }
    };
    for (const k of RCI) {
      keep(sums.tax[k], y.tax[k], month && month.tax[k]);
    }
    for (const [dept] of DEPARTMENTS) {
      keep(sums.spend[dept], y.spend[dept], month && month.spend[dept]);
      // the month's cost of each department, which the game's estimate takes for each month left
      // (only at the month's turn: a city looked at again between turns keeps its record as it was)
      if (month) {
        sums.now[dept] = Math.round(month.spend[dept]);
      }
    }
    keep(sums.ordinanceCost, y.ordinances.cost, month && month.ordinances.cost);
    keep(sums.ordinanceIncome, y.ordinances.income, month && month.ordinances.income);
    keep(sums.relief, y.relief, relief);
    keep(sums.fares, y.fares, month && month.fares);
    keep(sums.dealsCost, y.deals.cost, month && month.deals.cost);
    keep(sums.dealsIncome, y.deals.income, month && month.deals.income);
    keep(sums.business, y.business, month && month.business);
  }
  // the budget window's figures: the year so far, the whole year at today's rates, and where the
  // funds would stand at its end
  budget() {
    const yearBooks = this.books;
    const monthBooks = this.monthly;
    const left = Math.max(0, 12 - yearBooks.months);
    const estimate = zeroBooks();
    estimate.months = 12;
    for (const k of RCI) {
      estimate.tax[k] = yearBooks.tax[k] + monthBooks.tax[k] * left;
    }
    estimate.fares = yearBooks.fares + monthBooks.fares * left;
    estimate.ordinances = {
      income: yearBooks.ordinances.income + monthBooks.ordinances.income * left,
      cost: yearBooks.ordinances.cost + monthBooks.ordinances.cost * left,
    };
    estimate.deals = {
      income: yearBooks.deals.income + monthBooks.deals.income * left,
      cost: yearBooks.deals.cost + monthBooks.deals.cost * left,
    };
    estimate.business = yearBooks.business + monthBooks.business * left;
    estimate.loans = yearBooks.loans + this.loanPayments() * left;
    // the game's estimate of the relief is this month's alone, not the year's (SIMMISC.DLL
    // 0x10008ef3, read by the Income face at 0x100241e2 and in the year's estimate): a quirk kept
    estimate.relief = this.reliefNow;
    for (const [dept] of DEPARTMENTS) {
      estimate.spend[dept] = yearBooks.spend[dept] + monthBooks.spend[dept] * left;
    }
    const flow = Math.round(income(estimate) - expense(estimate));
    return {
      year: this.date.y,
      toDate: yearBooks,
      estimate,
      cashFlow: flow,
      endFunds: this.city.funds === null ? null : this.city.funds + flow,
      last: this.lastYear,
      taxRates: { ...this.taxRates },
      averageValue: this.average,
      funding: { ...this.funding },
    };
  }
  // The year's end: pays the books' balance into the funds, keeps them as last year's and opens new
  // ones. Returns the balance.
  settle() {
    const y = this.books;
    const flow = Math.round(income(y) - expense(y));
    if (this.city.funds !== null) {
      this.city.funds = this.city.funds + flow;
      // "so sue me" keeps the funds above -100,000 (SIMMISC.DLL 0x100082f2; cheats.js)
      if (this.cheatOn('sueMe') && this.city.funds <= -100000) {
        this.city.funds = -99999;
      }
    }
    this.lastYear = { year: this.date.y - 1, books: y, cashFlow: flow };
    this.books = zeroBooks();
    this.keepSums();
    this.loanYear();
    return flow;
  }

  // ----- the clock -----
  // Moves the city on by one day.  Returns { built, started, moved, rebuilt, heaps, litter, month,
  // year, paid, offered, invented, deals, fire, plants, petitions, ports }: lots finished, pieces
  // begun, buildings abandoned, filled again or taken away, pieces begun in place of buildings that
  // stood (the zone developers' day, developer.js), heaps put on or taken off the landfill, tiles
  // on which garbage began to lie or lies no more, whether a month or a year began, the cash flow
  // paid in on 1 January, the ordinance that has come on offer this month, if one has
  // (ordinances.js), on the first of a month what the neighbours did (neighbors.js, neighbourMonth)
  // and what the advisers have had invented (inventions.js: [item]), and the fire
  // that has started by itself, if one has (fire.js), the power plants that exploded or melted
  // down this month, if any did (radiation.js: plantsMonth), the petitioners who came with a reward
  // or a business deal, if any did (rewards.js: petitions), and `ports`, the port pieces built,
  // abandoned, set to work again or taken down on the port tiles whose turn it was (ports.js).
  // Each day's trips are made too (traffic.js), and on the first of a month the month's garbage
  // is dealt with (garbage.js).
  // The undo history is dropped when the city changes, since time does not run backwards.
  // this.shown is the population as the game shows it: the residents valve's month, counted on the
  // first of each month (demand.js population()).
  step() {
    const { city, editor } = this;
    const out = {
      built: 0,
      started: 0,
      moved: 0,
      rebuilt: 0,
      heaps: 0,
      litter: 0,
      month: false,
      year: false,
    };
    if (!this.ready) {
      return out;
    }
    // the player built or bulldozed something
    if (this.seen !== this.stamp()) {
      this.survey();
    }
    this.day++;
    city.day = this.day;
    // the relief for what the disasters destroyed, once the last is over (year-end.js)
    this.reliefCheck();
    // a new city's ordinances are written into its file once its clock has started
    if (!this.lawsKept) {
      this.keepLaws();
    }
    const d = this.date;
    out.month = d.d === 1;
    out.year = d.d === 1 && d.m === 1;
    // traffic: the month's end first (what was driven falls to what the game keeps and is what
    // is shown from now on), then the trips, on the Mondays of the month's first four weeks
    if (out.month) {
      this.trafficMonth();
      // the road crews: roads wear out or are mended by their funding (road-wear.js)
      const roads = this.roadsMonth();
      if (roads) {
        out.roads = roads;
      }
    }
    if (tripDay(this.day, d.d)) {
      this.commute(tripWeek(d.d));
    }
    // the police go over their part of the city, and the jails take in and let go (police.js)
    if (out.month) {
      this.policeMonth();
    }
    this.policeDay();
    if (out.month) {
      // the garbage month's sums become its figures (garbage-pass.js)
      if (this.dump) {
        this.garbageClose();
      }
      // the water's month ends: what the treatment plants took is counted, and with the water
      // what the pumps give may have moved
      this.pollutionTurn();
    }
    // the pollution layer's day: a thirtieth of the map's squares have their turn, water, air and
    // garbage; out.litter counts tiles with a building on which litter came or went
    // (pollution-pass.js)
    out.litter = this.pollutionDay();
    if (out.month && this.pumpsMoved()) {
      this.survey();
    }
    // the land value layer's day: a sixtieth of the map's squares worked out afresh; the water
    // near each square is looked at again each month (land-value.js)
    if (out.month) {
      this.valueWater();
    }
    this.valueDay();
    // the crime layer's day: a fortieth of the map's squares worked out afresh (crime-pass.js),
    // and the aura's, a fiftieth (aura.js)
    this.crimeDay();
    this.auraDay();
    // the City Planner's weekly look at the rewards, and the Budget adviser's monthly look at the
    // treasury (rewards.js): the petitioners who came
    if (this.day % 7 === 0) {
      const came = this.rewardWeek();
      if (came.length) {
        out.petitions = came;
      }
      // the petitioners' queue turns: the ordinance petitions, then every petition ages, and those
      // no longer wanted leave (petitioners.js)
      this.petitionWeek();
    }
    // the parade's scheduler: its petitioner, and the parade on its day (disasters/parade.js)
    const parade = this.paradeDay();
    if (parade) {
      out.parade = parade;
    }
    if (out.month) {
      const deal = this.dealMonth();
      if (deal) {
        out.petitions = (out.petitions || []).concat(deal);
      }
      out.deals = this.neighbourMonth();
      // the neighbours' offers, new terms, complaints and ended deals at the door (petitioners.js)
      this.dealPetitions(out.deals);
      const offered = this.offerLaw();
      if (offered) {
        out.offered = offered;
      }
      // the advisers' look at what has been invented (inventions.js)
      const invented = this.inventionMonth();
      if (invented.length) {
        out.invented = invented;
      }
      const fire = this.fireMonth();
      if (fire) {
        out.fire = fire;
      }
      const riots = this.riotMonth();
      if (riots) {
        out.riots = riots;
      }
      // the power plants: one past its life is left as rubble; one run too hard for too long
      // explodes, or melts down (radiation.js)
      const plants = this.plantsMonth();
      if (plants.length) {
        out.plants = plants;
      }
      if (this.wornOut.length) {
        out.wornOut = this.wornOut;
      }
      if (plants.length || this.wornOut.length) {
        this.survey();
      }
      // a tornado or a whirlpool comes with its warnings first (tornado.js, whirlpool.js)
      this.tornadoMonth();
      this.whirlMonth();
      this.quakeMonth();
      this.locustMonth();
      this.toxicMonth();
      this.ufoMonth();
      this.junkMonth();
      this.valveMonth();
      this.month();
      // the weather layer's month: a new season may bring its weather, as the game sends it
      // (weather.js); `weather` is the state when it was sent
      const weather = this.weatherTurn();
      if (weather !== undefined) {
        out.weather = weather;
      }
      // the advisers' looks: what each has to say, with what was invented and what blew up
      // (advisers.js); `advice` is what that put on the ticker or took off it
      if (this.ready) {
        const advice = this.adviserMonth(out.invented, out.plants);
        if (advice.posted.length || advice.gone.length) {
          out.advice = advice;
        }
      }
      if (out.year) {
        out.paid = this.settle();
        // the game opens the Budget window as the year turns, unless Auto Budget spares it
        // (year-end.js)
        out.budget = this.budgetDue();
      }
      // the Budget adviser has had the mayor thrown out (advisers.js financeLook)
      if (this.fired) {
        out.fired = true;
        this.fired = false;
      }
      // the month's figures go into the city's history (history.js)
      if (this.ready) {
        this.historyMonth(d);
      }
    }
    // the port tiles whose turn it is (ports.js)
    out.ports = this.portDay();
    if (out.ports) {
      this.survey();
    }
    // the zone developers' share of their pass
    if (this.ready) {
      Object.assign(out, this.zoneDay());
    }
    if (out.built || out.started || out.moved || out.ports || out.heaps) {
      editor.undoStack.length = 0;
      editor.redoStack.length = 0;
      this.survey();
    }
    if (out.month) {
      this.shown = this.population();
    }
    // a scenario's script has its day once the city's is done (scenario.js)
    if (this.scenario) {
      const said = this.scenarioDay();
      if (said) {
        out.scenario = said;
      }
    }
    return out;
  }
}
extend(
  Sim,
  surveying,
  gridding,
  demanding,
  landValues,
  pollutionPass,
  crimePass,
  growing,
  developing,
  trafficking,
  ordaining,
  garbageHandling,
  garbagePass,
  landfilling,
  neighbouring,
  borrowing,
  burning,
  rioting,
  wrecking,
  alerting,
  reporting,
  twisting,
  whirling,
  quaking,
  swarming,
  clouding,
  visiting,
  falling,
  parading,
  ageing,
  rewarding,
  petitioning,
  inventing,
  roadWearing,
  auras,
  recreation,
  buildingFigures,
  waterPollution,
  airPollution,
  policing,
  porting,
  radiating,
  advising,
  adviserLooks,
  yearTurning,
  chronicling,
  scenarioRunning,
  cheating,
  weathering,
);
