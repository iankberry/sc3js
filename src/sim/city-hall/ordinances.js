// SimCity 3000 Unlimited - the city's ordinances: which there are, when each comes on offer, what
// each costs or brings in a month, and the figures by which each changes the rest of the
// simulation.  No browser needed: sim.js runs it, the Node checks read it.
//
// docs/systems/ORDINANCE-RULES-NOTES.md says where each rule comes from.  In short: the list, the
// years and the figure each ordinance's money is worked out from are the game's (Apps/Sys/SYS.PAK,
// Ordinances.ini); so are the amounts of every effect (the settings files of the layers they act
// on).  How the money is worked out from the figure, when an ordinance comes on offer and how each
// amount is applied were read from the game's code (SIMMISC.DLL, SIMSERV.DLL, SIMUTIL.DLL,
// SIMECO.DLL, SIMRCI.DLL, SimTransit.dll).  A saved city keeps which ordinances are in force and
// which are on offer (city/city.js, ordinanceTable).  What is marked "estimate" below is mine.
import { parseIni, wholeSection } from '../../formats/settings.js';
import { mulberry } from '../random.js';

// How an ordinance's monthly money is worked out from its figure in Ordinances.ini (SIMMISC.DLL
// 0x1001abdd), with whole-number division throughout:
//   cost       -(population / figure + 1), and one more for every building of the family named
//   income     +(population / figure)
//   buildings  -(buildings / figure + 1)
//   free       nothing
const COST = 'cost';
const INCOME = 'income';
const PER_BUILDING = 'buildings';
const FREE = 'free';

// Every ordinance of the game by the number the game knows it by: a short name for this code, how
// its money is worked out, and for three of them the building family whose buildings each add a
// dollar to the cost (police stations, libraries, recycling centres).
const ORDINANCE_KEYS = new Map([
  [0xc2bf1dc5, ['curfew', COST, 13130]],
  [0xa0d07129, ['gambling', INCOME]],
  [0xe0d07233, ['reading', COST, 14130]],
  [0x815b4cef, ['sports', COST]],
  [0x015b4d1e, ['parking', INCOME]],
  [0x20d07175, ['shelters', COST]],
  [0xc2bf1def, ['guards', COST]],
  [0xa2bf1de5, ['shuttle', COST]],
  [0x02bf1dfa, ['saveWater', COST]],
  [0xc2bf1dd1, ['quake', PER_BUILDING]],
  [0x82e42e30, ['stairs', COST]],
  [0xa2bf1e43, ['cleanAir', COST]],
  [0xe2bf1e2a, ['altDays', COST]],
  [0x40d07236, ['clinics', COST]],
  [0x22bf1e35, ['leaves', FREE]],
  [0x00d0723d, ['cpr', COST]],
  [0x62bf1daa, ['detectors', PER_BUILDING]],
  [0x62bf1db9, ['watch', COST]],
  [0xa2bf1ddc, ['carpool', COST]],
  [0x42bf1e18, ['presort', COST, 12851]],
  [0xc2bf1e04, ['smog', COST]],
  [0xe0d07239, ['smoking', COST]],
  [0xe0d0722e, ['nuclearFree', COST]],
  [0xc2d1b025, ['subsidy', FREE]],
  [0x82b9999b, ['savePower', PER_BUILDING]],
  [0x62f6e7cf, ['tourists', COST]],
  [0xa2f6e7da, ['corps', COST]],
  [0x02f6e7e2, ['polluterFee', INCOME]],
  [0x22f6e80c, ['gas', COST]],
  [0xa2f917cf, ['wasteTax', INCOME]],
  [0xe2f6e7ea, ['cleanIndustry', COST]],
  [0x02f6e7ef, ['electronics', COST]],
  [0x22f6e7f4, ['aerospace', COST]],
  [0xa2f6e7f9, ['jobFair', COST]],
  [0xe2f6e7fe, ['biotech', COST]],
  [0xc2f6e804, ['cable', COST]],
  [0x62f6e808, ['lawns', COST]],
  [0x22f6e814, ['compost', COST]],
  [0x22f6e81b, ['paper', COST]],
  [0xc2f6e81f, ['tires', COST]],
  [0x62f6e82b, ['market', FREE]],
  [0xc2f90eb1, ['meters', COST]],
]);

// The advisers the game files its ordinances under, by the number Ordinances.ini gives each, in
// the order of the game's Ordinances window (a recorded play-through shows it).
export const ADVISERS = [
  [0x022e288e, 'Utilities'],
  [0xc28d0f40, 'Health, Education and Aura'],
  [0x828d0a2f, 'Public Safety'],
  [0x828d04eb, 'Environment'],
  [0xc28d0b6e, 'City Planner'],
  [0x028d0fc5, 'Transportation'],
  [0x628d0c45, 'Financial'],
];

// The page of the game's help (SC3StringsAdvisorHelp, its title in SC3StringsAdvisorHelpTitles)
// that an ordinance adds to its adviser's list of ordinance briefings when it comes on offer: each
// adviser's handler of the message an offer sends (0xa2d1c5b9, SIMADV.DLL 0x1001d881 adds the
// page) has its own table, and each files exactly the ordinances Ordinances.ini puts under it.
// docs/ui/ADVISER-DISCUSS-NOTES.md.
export const ORDINANCE_BRIEFING = {
  gambling: 0x1f,
  quake: 1,
  shelters: 2,
  tourists: 3,
  corps: 4,
  cleanIndustry: 5,
  electronics: 6,
  aerospace: 7,
  jobFair: 8,
  biotech: 9,
  cable: 10,
  market: 29,
  polluterFee: 32,
  clinics: 40,
  sports: 41,
  nuclearFree: 42,
  reading: 43,
  smoking: 44,
  cpr: 45,
  wasteTax: 11,
  smog: 20,
  cleanAir: 21,
  leaves: 22,
  presort: 23,
  lawns: 24,
  gas: 25,
  compost: 26,
  paper: 27,
  tires: 28,
  guards: 50,
  watch: 51,
  detectors: 52,
  curfew: 53,
  altDays: 60,
  carpool: 61,
  parking: 62,
  shuttle: 63,
  subsidy: 64,
  stairs: 70,
  saveWater: 71,
  savePower: 72,
  meters: 73,
};

// the year Ordinances.ini gives an ordinance that comes on offer by what the city has, not by date
const BY_TRIGGER = 9999;

// The game divides the sum of the crime amounts by this before it reaches the crime map
// (SIMSERV.DLL 0x10007b4e): legal gambling's 80 is 20 points of crime on every tile.
const CRIME_SHARE = 4;

// percent; the chance that the game looks for a new ordinance to offer each time it checks
// (SIMMISC.DLL 0x1001a153).  It offers one at most each time.
const OFFER_CHANCE = 10;

// The residents' figures are ten-thousandths of a point a month (SIMRCI.DLL 0x10024347).
const RESIDENT_UNIT = 10000;

// ----- estimates (not in the game's files or code) -----
// The game checks for a new ordinance at a pace that was not found: taken as once a month.
// The game's Homeless Shelters trigger compares a percentage that was not identified with 10:
// taken as the share of homes standing abandoned or of workers without a job, whichever is more.

// Reads a table of [setting name, ordinance] pairs from one section into { ordinance: amount }.
const amounts = (section, pairs, defaults) => {
  const out = {};
  pairs.forEach(([name, key], i) => {
    const v = section && section.get(name);
    out[key] = v === undefined || isNaN(parseFloat(v)) ? defaults[i] : parseFloat(v);
  });
  return out;
};

// Everything the ordinances read from the settings files, in one object:
//   list      the ordinances in the file's order: { id, key, pays, plus, adviser, year, text,
//             figure }.  `text` is the number of its name in the game's SC3StringsSim.IXF, `year`
//             the first year it is offered (0 from the start, 9999 by what the city has).
//   triggers  what the city must have before the ones without a year are offered
//   the rest  the amounts by which ordinances in force move crime, power and water use,
//             pollution, industry, the residents' education and health, land value and the cost
//             of the roads, each as { ordinance: amount }
// The ordinances' figures for traffic are STTraffic.ini's and read in traffic.js.
export function readOrdinances(assets) {
  const lines = (name) => assets.ini.get(name) || [];
  const ini = (name) => parseIni(lines(name));
  const num = (section, key, fallback) => {
    const v = section && section.get(key);
    return v === undefined || isNaN(parseFloat(v)) ? fallback : parseFloat(v);
  };
  const list = [];
  for (const [id, value] of wholeSection(lines('ordinances.ini'), 'ListOfOrdinances')) {
    const fields = value.split(';');
    const number = parseInt(id, 16) >>> 0;
    const known = ORDINANCE_KEYS.get(number);
    if (!known || fields.length < 4) {
      continue;
    }
    list.push({
      id: number,
      key: known[0],
      pays: known[1],
      plus: known[2] || 0,
      adviser: parseInt(fields[0], 16) >>> 0,
      year: +fields[1],
      text: +fields[2],
      // the code takes a figure of 0 as 100
      figure: +fields[3] > 0 ? +fields[3] : 100,
    });
  }
  const triggers = ini('ordinances.ini').ORDINANCE_TRIGGERS;
  const crime = ini('sc3crime.ini').TuningParameters;
  const power = ini('sc3powerlayer.ini').MiscPowerLayerTunables;
  const water = ini('sc3waterlayer.ini').TuningParameters;
  const pollution = ini('sc3pollution.ini').TuningParameters;
  const industry = ini('sc3indlayer.ini').TuningParameters;
  const developer = ini('sc3tune.ini').IndustrialZoneDeveloper;
  const residents = ini('sc3reslayer.ini').TuningParameters;
  const settings = { ok: list.length > 0, list };
  settings.triggers = {
    homeless: num(triggers, 'HOMELESS_SHELTER_PERCENT', 10),
    quakeBuildings: num(triggers, 'EARTHQUAKE_PREP_BUILDINGS', 300),
    touristShops: num(triggers, 'TOURIST_PROMOTION_BUILDINGS', 25),
    aerospaceYear: num(triggers, 'AEROSPACE_AVAILABLE_YEAR', 1960),
  };
  // SC3Crime.ini: added to every tile's crime, a quarter of each
  settings.crime = amounts(
    crime,
    [
      ['YouthCurfewOrdEffect', 'curfew'],
      ['GamblingOrdEffect', 'gambling'],
      ['JrSportsOrdEffect', 'sports'],
      ['NeighborhoodWatchOrdEffect', 'watch'],
      ['ConservationCorpsOrdEffect', 'corps'],
    ],
    [-8, 80, -8, -16, -8],
  );
  // SC3PowerLayer.ini and SC3WaterLayer.ini: percent less power and water used
  settings.power = amounts(
    power,
    [
      ['SavingDueToPowerConservationOrdinance', 'savePower'],
      ['SavingDueToStairwellLightingOrdinance', 'stairs'],
    ],
    [10, 5],
  );
  settings.water = amounts(
    water,
    [
      ['WaterConservationFactor', 'saveWater'],
      ['WaterMeterFactor', 'meters'],
    ],
    [10, 5],
  );
  // SC3Pollution.ini: percent less air pollution, water pollution and garbage, one after another.
  // Car smogging takes its share off the pollution traffic makes (air-pollution.js: a quarter of
  // what the figure says, as the game divides by 400).
  // Landfill gas recovery takes its share off the air pollution of the landfill alone
  // (SIMECO.DLL 0x10008249).  The garbage ones are applied in garbage.js, to every tile or to the
  // tiles of one kind of zone.
  settings.air = amounts(
    pollution,
    [
      ['CleanAirOrdEffect', 'cleanAir'],
      ['IndPolluteFeeOrdEffect', 'polluterFee'],
      ['LeafBurningBanOrdEffect', 'leaves'],
    ],
    [10, 10, 2],
  );
  settings.landfillAir = amounts(pollution, [['LandfillGasRecoveryOrdEffect', 'gas']], [3]);
  settings.trafficAir = amounts(pollution, [['CarSmoggingOrdEffect', 'smog']], [10]);
  settings.foul = amounts(
    pollution,
    [
      ['ConservationCorpsOrdEffect', 'corps'],
      ['IndPolluteFeeOrdEffect', 'polluterFee'],
      ['LawnChemBanOrdEffect', 'lawns'],
    ],
    [7, 10, 8],
  );
  settings.garbage = amounts(
    pollution,
    [
      ['TrashPresortOrdEffect', 'presort'],
      ['TireRecyclingOrdEffect', 'tires'],
      ['PaperReductionOrdEffect', 'paper'],
      ['BackyardCompostingOrdEffect', 'compost'],
      ['IndWasteDisposalOrdEffect', 'wasteTax'],
    ],
    [3, 3, 2, 2, 5],
  );
  // SC3IndLayer.ini: percent of last month's demand for industry taken off it each month
  // (SIMRCI.DLL 0x10016061)
  settings.industry = amounts(
    industry,
    [
      ['WaterConservationOrdEffect', 'saveWater'],
      ['PowerConservationOrdEffect', 'savePower'],
    ],
    [3, 3],
  );
  // SC3ValveLayer.ini [OrdinanceEffects]: ordinance = valve,amount+...  5000 is commerce, 8000
  // industry: thousandths of last month's demand two ordinances add to it or take from it each
  // month (SIMRCI.DLL 0x1002efe8; demand.js, valveFlows)
  settings.wants = {};
  for (const [id, value] of wholeSection(lines('sc3valvelayer.ini'), 'OrdinanceEffects')) {
    const known = ORDINANCE_KEYS.get(parseInt(id, 16) >>> 0);
    if (!known) {
      continue;
    }
    const wants = { c: 0, i: 0 };
    for (const part of value.split('+')) {
      const [valve, amount] = part.split(',').map(Number);
      if (valve === 5000 && amount) {
        wants.c += amount;
      } else if (valve === 8000 && amount) {
        wants.i += amount;
      }
    }
    settings.wants[known[0]] = wants;
  }
  // SC3Tune.ini [IndustrialZoneDeveloper]: points of chance in 100 that a new lot is a farm, that
  // it is clean industry, and taken off the chance that it is dirty
  settings.farm = amounts(
    developer,
    [
      ['LawnChemBanOrdEffect', 'lawns'],
      ['FarmersMarketOrdEffect', 'market'],
    ],
    [10, 10],
  );
  settings.farm.lawns = -settings.farm.lawns;
  settings.clean = amounts(
    developer,
    [
      ['TouristPromotionOrdEffect', 'tourists'],
      ['ConservationCorpsOrdEffect', 'corps'],
      ['CleanIndAssocOrdEffect', 'cleanIndustry'],
      ['ElectronicsIncentiveOrdEffect', 'electronics'],
      ['AerospaceIncentiveOrdEffect', 'aerospace'],
      ['ElectronicsJobFairOrdEffect', 'jobFair'],
      ['BiotechIncentiveOrdEffect', 'biotech'],
      ['PublicAccessCableOrdEffect', 'cable'],
    ],
    [3, 4, 2, 3, 4, 5, 4, 2],
  );
  settings.dirty = amounts(
    developer,
    [
      ['CleanAirOrdEffect', 'cleanAir'],
      ['IndPolluteFeeOrdEffect', 'polluterFee'],
      ['CleanIndAssocOrdEffect', 'cleanIndustry'],
    ],
    [3, 4, 2],
  );
  // SC3ResLayer.ini: ten-thousandths of a point of education a month for the ages named ([amount,
  // first age, last age]; Pro-Reading has a second amount for everyone else), and of the measure
  // of health care for everyone
  settings.schooling = {
    curfew: [
      num(residents, 'MonthlyYouthCurfewOrdEffect', 10),
      num(residents, 'YouthCurfewOrdMinAge', 1),
      num(residents, 'YouthCurfewOrdMaxAge', 21),
      0,
    ],
    reading: [
      num(residents, 'MonthlyReadingOrdEffectChild', 200),
      num(residents, 'ReadingOrdMinChildAge', 4),
      num(residents, 'ReadingOrdMaxChildAge', 16),
      num(residents, 'MonthlyReadingOrdEffectAdult', 100),
    ],
    sports: [
      num(residents, 'MonthlyJrSportsOrdEffect', 40),
      num(residents, 'JrSportsOrdMinAge', 8),
      num(residents, 'JrSportsOrdMaxAge', 16),
      0,
    ],
  };
  settings.health = amounts(
    residents,
    [
      ['MonthlyCrossingGuardsOrdEffect', 'guards'],
      ['MonthlyFreeClinicsOrdEffect', 'clinics'],
      ['MonthlyCPRTrainingOrdEffect', 'cpr'],
      ['MonthlySmokingBanOrdEffect', 'smoking'],
    ],
    [200, 500, 200, 200],
  );
  // SC3LandValue.ini: percent added to land value everywhere
  settings.landValue = amounts(
    ini('sc3landvalue.ini').TuningParameters,
    [['HomelessShelterOrdEffect', 'shelters']],
    [5],
  );
  // SC3BudgetLayer.ini TireRecyclingOrdEffect = percent:families, the families being the roads,
  // highways, their ramps and the three bridges: percent off what they cost to keep up and, in the
  // game's price lookup (SIMMISC.DLL 0x10008fbe, read into its table at 0x100062ec), off what
  // each of those families costs to build: the price less price x percent / 100, rounded down
  settings.roads = { tires: 10 };
  settings.tireFams = new Set([
    16000, 16001, 17202, 16002, 16003, 16004, 17203, 17204, 17205, 17206,
  ]);
  for (const [key, value] of wholeSection(lines('sc3budgetlayer.ini'), 'TuningParameters')) {
    if (key === 'TireRecyclingOrdEffect' && parseFloat(value) >= 0) {
      settings.roads.tires = parseFloat(value);
      const fams = String(value).split(':')[1];
      if (fams) {
        settings.tireFams = new Set(
          fams
            .split(',')
            .map((f) => parseInt(f, 10))
            .filter((f) => f > 0),
        );
      }
    }
  }
  return settings;
}

// Methods of Sim (see ./sim.js).
export const ordaining = {
  // ----- the ordinances of this city -----
  // Sets up this.laws: every ordinance by its short name, as { ...its settings, on, offered, at }.
  // A city read from a file starts with the ordinances the game saved as in force and on offer.
  // A file without the clock's lists (a starter town) or with nothing built (a terrain) is a new
  // city:
  // whatever the file says, the ordinances on offer are those with a year up to the year it
  // starts in.  That is what the game's starter towns hold; its terrains are dated 1900 and carry
  // the ordinances of the year they were made in.
  startOrdinances(seed) {
    const { city } = this;
    const settings = (this.ordSettings = readOrdinances(this.editor.assets));
    this.lawRnd = mulberry((seed ^ 0x0d1a7ce5) >>> 0);
    this.laws = new Map();
    this.lawsKept = true;
    const saved = new Map((city.ordinanceTable() || []).map((entry) => [entry.id, entry.at]));
    const fresh = !city.hasClock || city.buildings.length === 0;
    const year = this.date.y;
    for (const law of settings.list) {
      const at = saved.has(law.id) ? saved.get(law.id) : -1;
      const wasOn = at >= 0 && city.raw[at] === 1;
      const wasOffered = at >= 0 && city.raw[at + 1] === 1;
      const offered = fresh || at < 0 ? law.year !== BY_TRIGGER && law.year <= year : wasOffered;
      const on = wasOn && offered;
      if (at >= 0 && (on !== wasOn || offered !== wasOffered)) {
        this.lawsKept = false;
      }
      this.laws.set(law.key, { ...law, on, offered, at });
    }
    // Every adviser's ordinance briefings: as a city starts the game tells the advisers of every
    // ordinance on offer, in the order of their numbers (SIMMISC keeps them in a map by the
    // number), and later of each as it comes on offer.  The game does not save these lists.
    this.lawBriefings = new Map();
    const onOffer = [...this.laws.values()].filter((law) => law.offered);
    onOffer.sort((a, b) => (a.id >>> 0) - (b.id >>> 0));
    for (const law of onOffer) {
      this.briefLaw(law);
    }
  },

  // Adds an ordinance's briefing to its adviser's list, once.
  briefLaw(law) {
    const page = ORDINANCE_BRIEFING[law.key];
    if (!page) {
      return;
    }
    const list = this.lawBriefings.get(law.adviser) || [];
    if (!list.includes(page)) {
      list.push(page);
    }
    this.lawBriefings.set(law.adviser, list);
  },

  // An adviser's ordinance briefings (by the number Ordinances.ini files ordinances under), in the
  // order they were added: the numbers of their pages of help.
  ordinanceBriefings(adviser) {
    return [...((this.lawBriefings && this.lawBriefings.get(adviser >>> 0)) || [])];
  },

  // Writes the ordinances into the city's own bytes, where the game keeps them, so that they are
  // saved with the city.
  keepLaws() {
    const raw = this.city.raw;
    for (const law of this.laws.values()) {
      if (law.at >= 0) {
        raw[law.at] = law.on ? 1 : 0;
        raw[law.at + 1] = law.offered ? 1 : 0;
      }
    }
    this.lawsKept = true;
  },

  // Whether an ordinance is in force.
  enacted(key) {
    const law = this.laws.get(key);
    return !!(law && law.on);
  },

  // The amounts of the ordinances in force among { ordinance: amount }, added up.
  lawTotal(effects) {
    let total = 0;
    for (const key in effects) {
      if (this.enacted(key)) {
        total += effects[key];
      }
    }
    return total;
  },

  // What is left after each ordinance in force among { ordinance: percent } has taken its percent,
  // one after another: 1 with none in force.
  lawShare(effects) {
    let share = 1;
    for (const key in effects) {
      if (this.enacted(key)) {
        share *= 1 - effects[key] / 100;
      }
    }
    return share;
  },

  // What an ordinance costs (negative) or brings in a month in today's city: the game's rule, in
  // whole dollars (see COST and the others above).  "Buildings" are taken as every occupied
  // building of the city, lawns and other fillers among them: that is the count at which the
  // recorded play-through's earthquake ordinance costs what the game showed.
  lawMoney(key) {
    const law = this.laws.get(key);
    const stats = this.stats;
    if (!law || !stats) {
      return 0;
    }
    const per = (count) => Math.floor(count / law.figure);
    switch (law.pays) {
      case INCOME:
        return per(stats.pop);
      case FREE:
        return 0;
      case PER_BUILDING:
        return -(per(stats.built) + 1);
      default:
        return -(per(stats.pop) + 1 + (law.plus ? stats.fams.get(law.plus) || 0 : 0));
    }
  },

  // The month's money of all ordinances in force: { income, cost }, both positive.
  lawBooks() {
    const out = { income: 0, cost: 0 };
    for (const law of this.laws.values()) {
      if (law.on) {
        const money = this.lawMoney(law.key);
        if (money > 0) {
          out.income += money;
        } else {
          out.cost -= money;
        }
      }
    }
    return out;
  },

  // Whether the city has what an ordinance not yet on offer waits for (SIMMISC.DLL 0x1001a153).
  // One with a year waits for the year after it.  The others: the curfew for a police station,
  // the shuttle for more than two stations and bus stops, subsidized transit for more than two
  // bus stops and subway stations, tourist promotion for more than the game's 25 shops and
  // offices, earthquake resistance for more than its 300 buildings, the aerospace incentive for an
  // airport after 1960, and the homeless shelters for more than 10 in 100 homeless (an estimate
  // of mine: see the top of this file).
  lawDue(law) {
    const stats = this.stats;
    const triggers = this.ordSettings.triggers;
    const year = this.date.y;
    const has = (fam) => stats.fams.get(fam) || 0;
    if (law.year !== BY_TRIGGER) {
      return law.year < year;
    }
    switch (law.key) {
      case 'curfew':
        return has(13130) > 0;
      case 'shuttle':
        return has(12230) + has(12210) + has(12360) > 2;
      case 'subsidy':
        return has(12210) + has(12360) > 2;
      case 'tourists':
        return stats.lots.c > triggers.touristShops;
      case 'quake':
        return (
          stats.lots.r +
            stats.lots.c +
            stats.lots.i +
            has(12230) +
            has(12360) +
            has(14130) +
            has(13130) +
            has(12310) +
            has(12210) >
          triggers.quakeBuildings
        );
      case 'aerospace':
        return has(12310) > 0 && year > triggers.aerospaceYear;
      case 'shelters': {
        const homes = stats.lots.r + stats.empty.r;
        const workers = stats.pop / this.tuning.world.perJob;
        const empty = homes ? (100 * stats.empty.r) / homes : 0;
        const jobless = workers ? 100 * (1 - stats.jobs / workers) : 0;
        return Math.max(empty, jobless) > triggers.homeless;
      }
      default:
        return false;
    }
  },

  // The month's look for a new ordinance to offer: by the game's chance, the first one in its list
  // that is not on offer and whose time has come.  Returns its short name, or null.
  offerLaw() {
    if (this.lawRnd() * 100 >= OFFER_CHANCE) {
      return null;
    }
    for (const law of this.laws.values()) {
      if (!law.offered && this.lawDue(law)) {
        law.offered = true;
        this.keepLaws();
        this.briefLaw(law);
        return law.key;
      }
    }
    return null;
  },

  // Passes or repeals an ordinance that is on offer.  Its money is on the books from this month
  // on, and whatever it changes is worked out afresh: crime, traffic, power and water, pollution,
  // what the zones want, the people's schooling and health, land value.
  setOrdinance(key, on) {
    const law = this.laws.get(key);
    if (!law || !law.offered) {
      return false;
    }
    if (law.on === !!on) {
      return true;
    }
    law.on = !!on;
    this.keepLaws();
    this.trafficLaws();
    this.auraGrid = null;
    if (this.ready) {
      this.survey();
      this.month(false);
    }
    return true;
  },

  // The ordinances for a window: those on offer, each as { key, id, text, adviser, on, monthly },
  // `monthly` being what it costs (negative) or brings in a month whether it is in force or not.
  ordinances() {
    const out = [];
    for (const law of this.laws.values()) {
      if (law.offered) {
        out.push({
          key: law.key,
          id: law.id,
          text: law.text,
          adviser: law.adviser,
          on: law.on,
          monthly: this.lawMoney(law.key),
        });
      }
    }
    return out;
  },

  // What the ordinances in force add to the education of an age in a month, in points: each has
  // an amount for the ages it names, and Pro-Reading a second amount for everyone else (the game's
  // settings, in ten-thousandths of a point; SIMRCI.DLL 0x10024a0f).
  lawSchooling(age) {
    const settings = this.ordSettings;
    let eq = 0;
    for (const key in settings.schooling) {
      if (this.enacted(key)) {
        const [amount, first, last, others] = settings.schooling[key];
        eq += age >= first && age <= last ? amount : others;
      }
    }
    return eq / RESIDENT_UNIT;
  },

  // What the health ordinances in force add to the health every age gains in a month (a hospital
  // with a bed for every patient adds 0.12).
  lawHealth() {
    return this.lawTotal(this.ordSettings.health) / RESIDENT_UNIT;
  },

  // The crime the ordinances in force add to every tile (or take from it).
  lawCrime() {
    return this.lawTotal(this.ordSettings.crime) / CRIME_SHARE;
  },

  // The chances in 100 that a new industrial lot is a farm (where farms may be), failing that
  // clean industry, failing that dirty (SIMRCI.DLL 0x100188d3).  Clean industry follows the
  // education of the people of working age, 0 at 85 and 100 at 150, kept between two limits that
  // rise with the years from 1900 (the game's settings: at most 1 in 100 in 1900, 34 in 2000, any
  // share from 2200); ordinances add to it.  When what is left for dirty industry, less what
  // ordinances take off it, is nothing, no lot is started.
  industryChances() {
    const settings = this.ordSettings;
    const { least, most } = this.tuning.cleanIndustry;
    const year = this.date.y;
    // a limit in a year: [in 1900, at the end, the year it stops rising]
    const limit = ([from, to, flat]) =>
      year >= flat ? to : from + Math.floor(((to - from) * (year - 1900)) / (flat - 1900));
    const schooled = Math.floor(
      ((Math.max(85, Math.min(255, this.workforce().eq)) - 85) * 100) / 65,
    );
    const lowest = limit(least);
    const highest = limit(most);
    const fromSchools = schooled < lowest ? lowest : schooled > highest ? highest : schooled;
    return {
      farm: this.tuning.farmChance * 100 + this.lawTotal(settings.farm),
      clean: fromSchools + this.lawTotal(settings.clean),
      dirty: 100 - fromSchools - this.lawTotal(settings.dirty),
    };
  },
};
