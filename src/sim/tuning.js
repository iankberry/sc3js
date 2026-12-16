// The game's own numbers for the simulation, read from its settings files (Apps/Sys/SYS.PAK) into
// one object.
import { gameNumber, parseIni, rawSection, wholeSection } from '../formats/settings.js';
import { FREIGHT, FUN, PUMP_DECLINE, TRADE } from './rules.js';

// ----- the game's numbers -----
// Everything the simulation reads from the settings files, in one object.
export function readTuning(assets) {
  const ini = (name) => parseIni(assets.ini.get(name) || []);
  const first = (v) => (v || '').trim().split(/\s+/)[0];
  const num = (section, key, dflt) => {
    const v = section && section.get(key);
    return v === undefined || isNaN(parseFloat(v)) ? dflt : parseFloat(v);
  };
  const tuning = { ok: assets.ini.size > 0 };
  // SC3ValveLayer.ini [AgentValveEffects]: building kind = valve:supply:demand+...  A light home
  // supplies 23 residents (3000) and asks for 22 of "fun" (3001); a small shop supplies 18 of
  // commerce and asks for 17 workers (7000) and 24 of trade (5001).  The file says 18 of trade:
  // the game takes the last number of a line together with the remark after it, and reads it as
  // hexadecimal when that remark has one of the letters a to f in it (gameNumber; SIMRCI.DLL
  // 0x1002e4ad parses the line).  So every shop and factory asks for more trade and freight than
  // the file seems to say, a tall one for 304 a tile where the file has 130, and a courthouse has
  // 21 jobs a tile, not 15.  Homes' lines have no remark and are read as written.
  const effects = (text) => {
    const e = [];
    for (const part of text.split('+')) {
      const [id, s, d] = part.split(':').map(gameNumber);
      if (id) {
        e.push([id, s || 0, d || 0]);
      }
    }
    return e;
  };
  const valveLayer = assets.ini.get('sc3valvelayer.ini');
  tuning.valves = new Map();
  for (const [k, v] of rawSection(valveLayer, 'AgentValveEffects')) {
    if (gameNumber(k)) {
      tuning.valves.set(
        gameNumber(k),
        Object.fromEntries(effects(v).map(([id, s, d]) => [id, [s, d]])),
      );
    }
  }
  // A section's lines whole: these files use ';' between the entries of a list, which parseIni
  // takes for the start of a remark.
  const whole = (name, section) => wholeSection(assets.ini.get(name), section);
  // SC3ZoneLayer.ini [ZoneDeveloperDescriptions]: zone code = ...:kind,stage,land value to,from;...
  // (industry has a group letter: D dirty, C clean, A farms)
  tuning.zones = new Map();
  for (const [k, v] of whole('sc3zonelayer.ini', 'ZoneDeveloperDescriptions')) {
    const m = v.split(':');
    if (m.length < 2) {
      continue;
    }
    tuning.zones.set(
      +k,
      m[1]
        .split(';')
        .map((s) => {
          const f = s.split(',');
          return f.length === 5
            ? { fam: +f[0], group: f[1], stage: +f[2], to: +f[3], from: +f[4] }
            : { fam: +f[0], group: '', stage: +f[1], to: +f[2], from: +f[3] };
        })
        .filter((s) => s.fam > 0),
    );
  }
  // The zone developers as the game sets them up (SIMRCI.DLL 0x10030c5b, 0x10030d64;
  // sim/growth/developer.js and docs/systems/ZONE-DEVELOPER-NOTES.md).  tuning.rules: zone code ->
  // the developer's rules in the order SC3ZoneLayer.ini [ZoneDeveloperRules] lists them, each {
  // clsid, families, nums }: the building families it builds from (Apps/Res/BUILDFAM.IXF instances)
  // and, where SC3Tune.ini [ZoneDeveloperRules] has them, its four numbers (smallest side, largest
  // side, the demand it needs in percent of the valve's top, the chance in 100 of a building rather
  // than a filler).
  const ruleNums = new Map();
  for (const [k, v] of whole('sc3tune.ini', 'ZoneDeveloperRules')) {
    const f = v.split(',').map(Number);
    if (f.length >= 4 && f.every((n) => !isNaN(n))) {
      ruleNums.set(k.trim().toLowerCase(), f);
    }
  }
  tuning.rules = new Map();
  for (const [k, v] of whole('sc3zonelayer.ini', 'ZoneDeveloperRules')) {
    const [zone, dev] = k.split(',');
    const clsid = (dev || '').trim().toLowerCase();
    const families = v
      .split(';')
      .map((part) => +part.split(',')[2])
      .filter((id) => id > 0);
    if (!tuning.rules.has(+zone)) {
      tuning.rules.set(+zone, []);
    }
    tuning.rules.get(+zone).push({ clsid, families, nums: ruleNums.get(clsid) || null });
  }
  // SC3Tune.ini: how far a zone may be from a road, and what the city's own buildings cost a month
  const tune = ini('sc3tune.ini');
  // each zone developer's own figures (SC3Tune.ini [ResidentialZoneDeveloper] and the others; the
  // game's defaults where a file lacks one)
  const devFigures = (section, noService, poorer, anarchy) => ({
    noService: num(section, 'NoServicePercentage', noService),
    build: num(section, 'ConstructionTimeFactor', 75),
    richer: num(section, 'HigherLandValueRedevelopmentPct', 30),
    poorer: num(section, 'LowerLandValueRedevelopmentPct', poorer),
    denser: num(section, 'HigherDensityRedevelopmentPct', 30),
    anarchy: num(section, 'AnarchyFactor', anarchy),
    farmAir: num(section, 'MaxAgAirPollution', 451),
    farmWater: num(section, 'MaxAgWaterPollution', 451),
    newFarmAir: num(section, 'MinAgAirPollution', 450),
    newFarmWater: num(section, 'MinAgWaterPollution', 450),
  });
  tuning.developer = {
    r: devFigures(tune.ResidentialZoneDeveloper, 15, 30, 300),
    c: devFigures(tune.CommercialZoneDeveloper, 35, 30, 100),
    i: devFigures(tune.IndustrialZoneDeveloper, 30, 10, 100),
  };
  tuning.reach = {
    r: num(tune.ResidentialZoneDeveloper, 'MaxDistFromTransport', 3),
    c: num(tune.CommercialZoneDeveloper, 'MaxDistFromTransport', 2),
    i: num(tune.IndustrialZoneDeveloper, 'MaxDistFromTransport', 4),
  };
  tuning.farmChance = num(tune.IndustrialZoneDeveloper, 'PctChanceAg', 90) / 100;
  tuning.farmAir = num(tune.IndustrialZoneDeveloper, 'MinAgAirPollution', 450);
  // The share of new industry that is clean follows the people's education between two limits
  // that rise with the years: each [in 1900, at the end, the year it stops rising] (the least 0
  // to 1 by 2100, the most 1 to 100 by 2200; ordinances.js, industryChances)
  tuning.cleanIndustry = {
    least: [
      num(tune.IndustrialZoneDeveloper, 'MinMinCleanInd', 0),
      num(tune.IndustrialZoneDeveloper, 'MaxMinCleanInd', 1),
      num(tune.IndustrialZoneDeveloper, 'MinCleanIndFlatYear', 2100),
    ],
    most: [
      num(tune.IndustrialZoneDeveloper, 'MinMaxCleanInd', 1),
      num(tune.IndustrialZoneDeveloper, 'MaxMaxCleanInd', 100),
      num(tune.IndustrialZoneDeveloper, 'MaxCleanIndFlatYear', 2200),
    ],
  };
  tuning.upkeep = new Map();
  for (const [section, key, fam] of [
    ['FireStation', 'OptimalMonthlyUpkeep', 13002],
    ['PoliceStation', 'OptimalMonthlyUpkeep', 13130],
    ['Jail', 'MonthlyUpkeep', 13881],
    ['School', 'OptimalMonthlyUpkeep', 13010],
    ['Library', 'MonthlyUpkeep', 14130],
    ['Museum', 'MonthlyUpkeep', 14140],
    ['College', 'OptimalMonthlyUpkeep', 13873],
    ['Hospital', 'OptimalMonthlyUpkeep', 13310],
    ['BusStop', 'OptimalMonthlyUpkeep', 12210],
    ['RailStation', 'OptimalMonthlyUpkeep', 12230],
    ['SubwayStation', 'OptimalMonthlyUpkeep', 12360],
    ['SubwayRailStation', 'OptimalMonthlyUpkeep', 12361],
  ]) {
    const v = num(tune[section], key, 0);
    if (v) {
      tuning.upkeep.set(fam, v);
    }
  }
  // SC3WaterLayer.ini: a pipe waters WaterFromPipe tiles to each side; what a pump (12810), a tower
  // (12840) and a desalination plant (12830) supply; and [AgentIDModifiers], what each kind of
  // building uses.  WaterPumpDistanceFactor (20) is the percentage a pump gives that stands two
  // tiles from the water and not beside it (water-pollution.js).
  const waterLayer = ini('sc3waterlayer.ini');
  const waterTune = waterLayer.TuningParameters;
  tuning.water = {
    reach: num(waterTune, 'WaterFromPipe', 7),
    far: num(waterTune, 'WaterPumpDistanceFactor', 20),
    make: new Map([
      [12810, num(waterTune, 'WaterPumpCapa', 1500)],
      [12840, num(waterTune, 'WaterTowerCapa', 600)],
      [12830, num(waterTune, 'DesaltPlantCapa', 5000)],
    ]),
    use: new Map(),
  };
  for (const [k, v] of waterLayer.AgentIDModifiers || []) {
    if (+k && parseFloat(v) > 0) {
      tuning.water.use.set(+k, parseFloat(v));
    }
  }
  // the density stage of each kind of home, shop and factory (1 the smallest), from the zone lists
  // above
  tuning.stageOf = new Map();
  for (const steps of tuning.zones.values()) {
    for (const st of steps) {
      tuning.stageOf.set(st.fam, st.stage);
    }
  }
  // SC3PowerLayer.ini: what each kind of plant makes
  tuning.power = new Map();
  for (const [k, v] of ini('sc3powerlayer.ini').PowerPlantCapacities || []) {
    if (+k) {
      tuning.power.set(+k, parseFloat(v) || 0);
    }
  }
  // SC3BudgetLayer.ini: land value into tax.  The three "transmogrifiers" are thousandths: a
  // year's tax is the rate times the people (or jobs) of that kind times the city's average land
  // value times this over 1,000, and the average is never taken below MinAverageLV
  // (docs/systems/TAX-NOTES.md).
  const budgetTune = ini('sc3budgetlayer.ini').TuningParameters;
  tuning.tax = {
    r: num(budgetTune, 'LVToResTaxTransmogrifier', 35),
    c: num(budgetTune, 'LVToComTaxTransmogrifier', 45),
    i: num(budgetTune, 'LVToIndTaxTransmogrifier', 50),
    leastValue: num(budgetTune, 'MinAverageLV', 35),
  };
  // TaxationDemandEffect: what a tax rate does to demand, a row for each size of city: { pop, even,
  // low, high }.  From `pop` people on, a rate of `even` percent leaves demand alone, no tax at all
  // adds `low` and a rate of TAX_TOP takes `high` off, in ten-thousandths of a valve's range, in a
  // straight line either side (SIMMISC.DLL 0x1000878d; demand.js, taxTable).  A new town's row is
  // 9%, +3,000 and -7,000; from 320,000 people it is 5%, +500 and -15,000.
  // [Bonds]: the loans (loans.js).  The game reads MaxBondAmt in thousands (SIMMISC.DLL
  // 0x10005437): at most 10 loans of up to $25,000 each, paid back at $10 a month for each $1,000
  // over 10 years.
  const bonds = ini('sc3budgetlayer.ini').Bonds;
  tuning.loans = {
    most: num(bonds, 'MaxBonds', 10),
    perThousand: num(bonds, 'MonthlyPaymentPer1K', 10),
    top: num(bonds, 'MaxBondAmt', 25) * 1000,
    years: num(bonds, 'BondLifespan', 10),
  };
  tuning.taxEffect = [];
  for (const [key, value] of whole('sc3budgetlayer.ini', 'TuningParameters')) {
    if (key !== 'TaxationDemandEffect') {
      continue;
    }
    for (const row of value.split(';')) {
      const [low, high, even, pop] = row.split(',').map(Number);
      if (even > 0 && pop >= 0) {
        tuning.taxEffect.push({ pop, even, low, high });
      }
    }
  }
  tuning.taxEffect.sort((a, b) => a.pop - b.pop);
  // SC3WorldLayer.ini: how many residents a job brings (JobToResFactor), the workers the world
  // outside adds each month (ExternalJobDemand), and EconomicPhases, "people in
  // thousands:commerce:industry": the weights by which the jobs residents want are split between
  // commerce and industry (demand.js).  [ListOfWorldValveMapping] is the economy's cycle: for
  // each valve it names, "months:percent" steps of what is added to its demand (only homes have
  // one).
  const world = ini('sc3worldlayer.ini').WorldLayer;
  tuning.world = {
    perJob: num(world, 'JobToResFactor', 2),
    outsideJobs: num(world, 'ExternalJobDemand', 150),
    phases: ((world && world.get('EconomicPhases')) || '0:10:50')
      .split(/\s+/)
      .map((step) => step.split(':').map(Number))
      .filter((step) => step.length === 3 && step.every((n) => !isNaN(n)))
      .map(([thousands, commerce, industry]) => ({ pop: thousands * 1000, commerce, industry })),
    cycle: new Map(),
  };
  for (const [valve, text] of ini('sc3worldlayer.ini').ListOfWorldValveMapping || []) {
    const steps = first(text.replace(/\s+/g, ' ').trim().replace(/ /g, ','))
      .split(',')
      .map((step) => step.split(':').map(Number))
      .filter((step) => step.length === 2 && step.every((n) => !isNaN(n)))
      .map(([months, percent]) => ({ months, percent }));
    if (+valve && steps.length) {
      tuning.world.cycle.set(+valve, steps);
    }
  }
  // SC3ResLayer / ComLayer / IndLayer: what the world outside supplies before the city has any of
  // its own
  tuning.outside = {
    [FUN]: num(ini('sc3reslayer.ini').TuningParameters, 'ExternalFunSupply', 25000),
    [TRADE]: num(ini('sc3comlayer.ini').TuningParameters, 'InitialConnectionSupply', 25000),
    [FREIGHT]: num(ini('sc3indlayer.ini').TuningParameters, 'InitialConnectionSupply', 70000),
  };
  // SC3LandValue.ini: the value of land at the centre of the city for each kind of zone, by the
  // city's population ("45+80 0:45 1:46 5:47 ...": the value with nobody, a second number that is
  // not understood, then people in thousands:value), what water adds, and what each kind of
  // building, a tree or a road adds or takes on its own tile
  const landValueIni = ini('sc3landvalue.ini');
  const landTune = landValueIni.TuningParameters;
  const centre = (key, start) => {
    const text = (landTune && landTune.get(key)) || String(start);
    const steps = text
      .split(/\s+/)
      .slice(1)
      .map((step) => step.split(':').map(Number))
      .filter((step) => step.length === 2 && !isNaN(step[0]) && !isNaN(step[1]))
      .map(([thousands, value]) => ({ pop: thousands * 1000, value }));
    const base = parseFloat(text) || start;
    // "45+80": the value in empty country, and the share of the map's width in percent at which
    // the centre's value has fallen to it (SIMRCI.DLL 0x1001df6b)
    const reach = parseFloat((text.split(/\s+/)[0] || '').split('+')[1]) || 100;
    return { base, reach, steps: steps.length ? steps : [{ pop: 0, value: base }] };
  };
  const factor = (section, key, start) => {
    const text = first((section && section.get(key)) || start);
    const [from, over, under] = text.split(',').map(Number);
    return { from, over: over / 1000, under: under / 1000 };
  };
  const centres = {
    r: centre('ResCityCenterEffect', 45),
    c: centre('ComCityCenterEffect', 45),
    i: centre('IndCityCenterEffect', 10),
  };
  tuning.land = {
    base: { r: centres.r.base, c: centres.c.base, i: centres.i.base },
    centre: { r: centres.r.steps, c: centres.c.steps, i: centres.i.steps },
    reach: { r: centres.r.reach, c: centres.c.reach, i: centres.i.reach },
    water: num(landTune, 'WaterEffect', 50),
    waterReach: num(landTune, 'WaterEffectRadius', 6),
    hill: num(landTune, 'HillEffect', 30),
    // "400,-7000,250": the threshold, what the most adds over it and what nothing adds under it,
    // in thousandths of the tile's value (0x1001b54d)
    factors: {
      air: factor(landTune, 'AirPolluteFactor', '400,-7000,250'),
      water: factor(landTune, 'WaterPolluteFactor', '100,-9000,100'),
      garbage: factor(landTune, 'GarbagePolluteFactor', '0,-400000,0'),
      crime: factor(landTune, 'CrimeFactor', '25,-1900,200'),
      // "0,-1000,0": a radioactive tile loses the whole of its value (0x1001e3c1)
      radiation: factor(landTune, 'RadPolluteFactor', '0,-1000,0'),
    },
    // the days the layer takes to go once over the map (0x1001dc60)
    period: Math.max(1, num(landTune, 'UpdatePeriod', 60)),
    by: new Map(),
  };
  // "14310=50:R,20:C": what a tile of the kind adds to the land round it for homes (R), shops (C),
  // industry (I) and land of no kind (A), each kept in a signed byte (0x1001b54d)
  for (const [k, v] of landValueIni.AgentIDModifiers || []) {
    const e = { r: 0, c: 0, i: 0, a: 0 };
    for (const part of first(v).split(',')) {
      const [n, who] = part.split(':');
      const key = who && who.toLowerCase();
      if (key in e && !isNaN(parseInt(n, 10))) {
        e[key] = Math.max(-127, Math.min(127, parseInt(n, 10)));
      }
    }
    if (+k) {
      tuning.land.by.set(+k, e);
    }
  }
  // SC3Pollution.ini [AgentIDModifiers]: kind = air amount:reach,water amount:reach,garbage.  The
  // garbage is what every tile of an occupied building of that kind makes in a month, in the
  // game's units of a tenth of a ton (garbage.js).
  tuning.air = new Map();
  tuning.foul = new Map();
  tuning.trash = new Map();
  const pollutionIni = ini('sc3pollution.ini');
  for (const [k, v] of pollutionIni.AgentIDModifiers || []) {
    const parts = first(v).split(',');
    const [amount, reach] = parts[0].split(':').map(Number);
    const [wAmount, wReach] = (parts[1] || '').split(':').map(Number);
    // an amount below nothing cleans: a small park takes 5 off the air and the water for 8 tiles
    // round it, a large park 20 for 10 (the game keeps what is left at nothing or more)
    if (+k && amount && reach > 0) {
      tuning.air.set(+k, [amount, reach]);
    }
    if (+k && wAmount && wReach > 0) {
      tuning.foul.set(+k, [wAmount, wReach]);
    }
    if (+k && +parts[2] > 0) {
      tuning.trash.set(+k, +parts[2]);
    }
  }
  // Polluted water.  SC3Pollution.ini: MaxWaterPolluteForUI is the pollution at which a pump gives
  // nothing, and a twelfth of it is the most a square's pollution rises in a month, a hundred and
  // twentieth the most it falls (water-pollution.js).
  tuning.foulMost = num(pollutionIni.TuningParameters, 'MaxWaterPolluteForUI', 11000);
  // Polluted air.  SC3Pollution.ini: an eighth of MaxAirPolluteForUI is the most a square's air
  // moves in a month, either way, and each tile's traffic (0 to 255) adds TrafficAirFactor times
  // itself (air-pollution.js).
  tuning.airMost = num(pollutionIni.TuningParameters, 'MaxAirPolluteForUI', 11000);
  tuning.trafficAir = num(pollutionIni.TuningParameters, 'TrafficAirFactor', 8);
  // the days the pollution layer takes to go once over the map (SIMECO.DLL 0x10006031)
  tuning.pollutionPeriod = Math.max(1, num(pollutionIni.TuningParameters, 'UpdatePeriod', 30));
  // Garbage.  SC3Pollution.ini: how much the game lets vanish each month before any is left lying
  // (GarbageAbductionAmount).  SC3Tune.ini: the share of a landfill tile's garbage that rots away
  // at each visit, in ten-thousandths (LandfillDecayRate), and what a recycling center takes: a
  // percentage of the garbage of the people it serves.
  tuning.garbage = {
    grace: num(pollutionIni.TuningParameters, 'GarbageAbductionAmount', 5000),
    decay: num(tune.LandfillZoneDeveloper, 'LandfillDecayRate', 490) / 10000,
    recycles: num(tune.RecyclingCenter, 'OptimalPctReduction', 45),
    serves: num(tune.RecyclingCenter, 'OptimalPopServed', 50000),
  };
  // NeighborDeals.ini: the terms of the six kinds of deal with a neighbour, in the game's order
  // (buy power, sell power, buy water, sell water, send garbage, take garbage).  A rate is dollars
  // for each `base` units: the kind's constant and up to `vary` more by chance.  A deal's size
  // follows a population: the percentage of it for buying or selling, in hundred-thousands, times
  // the commodity's units for a thousand people, rounded up to a whole `base`.  `least` is the
  // smallest monthly fee of a deal that buys, by commodity (power, water, garbage); `penalty` is
  // the number of monthly sums that cancelling costs.  Advisor-Utilities.ini has the population
  // under which no neighbour buys (`leastPop`).
  const deals = ini('neighbordeals.ini');
  const rate = (key, dflt) => num(deals.DEAL_RATE_CONSTANTS, key, dflt);
  const amount = (key, dflt) => num(deals.BASE_DEAL_QUANTITIES, key, dflt);
  tuning.deals = {
    rates: [
      rate('POWER_BUY_RATE', 8),
      rate('POWER_SELL_RATE', 8),
      rate('WATER_BUY_RATE', 8),
      rate('WATER_SELL_RATE', 8),
      rate('GARBAGE_EXPORT_RATE', 5),
      rate('GARBAGE_IMPORT_RATE', 5),
    ],
    vary: rate('DEAL_RATE_VARIABLE', 5),
    base: [amount('BASE_POWER', 1000), amount('BASE_WATER', 1000), amount('BASE_GARBAGE', 1000)],
    buyShare: amount('PercentPopForBuy', 10),
    sellShare: amount('PercentPopForSell', 25),
    units: [
      amount('PowerUnitsPer1K', 500),
      amount('WaterUnitsPer1K', 200),
      amount('GarbageUnitsPer1K', 650),
    ],
    least: [
      num(deals.MINIMUM_DEAL_COSTS, 'MIN_POWER_BUY', 30),
      num(deals.MINIMUM_DEAL_COSTS, 'MIN_WATER_BUY', 25),
      num(deals.MINIMUM_DEAL_COSTS, 'MIN_GARBAGE_EXPORT', 20),
    ],
    penalty: num(deals.DEAL_PENALTIES, 'DEAL_PENALTY_MULTIPLIER', 25),
    leastPop: num(
      ini('advisor-utilities.ini').NEIGHBOR_DEAL_CONSTANTS,
      'MINIMUM_DEAL_POPULATION',
      5000,
    ),
  };
  // SC3ValveLayer.ini [ConnectionValveEffects]: what every tile connected to a neighbour adds to
  // the supply of trade (5001) and freight (8001), by kind of connection: 0 road, 1 rail,
  // 2 highway, 3 subway.
  tuning.links = { road: {}, rail: {}, highway: {}, subway: {} };
  for (const [k, v] of rawSection(valveLayer, 'ConnectionValveEffects')) {
    const kind = ['road', 'rail', 'highway', 'subway'][gameNumber(k)];
    for (const [id, supply] of kind ? effects(v) : []) {
      tuning.links[kind][id] = supply;
    }
  }
  // How long things last, in months: { life, decline, vary }.  SC3PowerLayer.ini has a section for
  // each kind of power plant (MaxLifeSpan, DeclineAge, and PercentageVariationInLongevity: each
  // plant built gets a life of its own within that many percent); SC3Tune.ini has the treatment
  // plant, the incinerator and the recycling center; SC3WaterLayer.ini gives pumps, towers and
  // desalination plants a life in years.
  tuning.span = new Map();
  const powerLayer = ini('sc3powerlayer.ini');
  const life = (fam, section, lifeKey) => {
    const m = num(section, lifeKey, 0);
    if (m > 0) {
      tuning.span.set(fam, {
        life: m,
        decline: num(section, 'DeclineAge', m),
        vary: num(section, 'PercentageVariationInLongevity', 0),
      });
    }
  };
  for (const [fam, name] of [
    [12111, 'Coal'],
    [12112, 'Oil'],
    [12113, 'Gas'],
    [12114, 'MicroWave'],
    [12115, 'Nuclear'],
    [12116, 'Fusion'],
    [12117, 'Solar'],
    [12118, 'Wind'],
    [12853, 'WasteToEnergy'],
  ]) {
    life(fam, powerLayer[name + 'PowerPlant'], 'MaxLifeSpan');
  }
  life(12820, tune.WaterTreatment, 'MaxLifespan');
  life(12852, tune.Incinerator, 'MaxLifespan');
  life(12851, tune.RecyclingCenter, 'MaxLifespan');
  for (const [fam, key] of [
    [12810, 'WaterPumpLife'],
    [12840, 'WaterTowerLife'],
    [12830, 'DesaltPlantLife'],
  ]) {
    const y = num(waterTune, key, 0);
    if (y > 0) {
      tuning.span.set(fam, { life: y * 12, decline: y * 12 * PUMP_DECLINE, vary: 0 });
    }
  }
  // What one of the city's own buildings holds (SC3Tune.ini; the Query window shows them added up
  // over the city) and what it burns
  tuning.holds = {
    desks: num(tune.School, 'OptimalDeskCount', 3000),
    teachers: num(tune.School, 'OptimalTeacherCount', 100),
    seats: num(tune.College, 'OptimalDeskCount', 7500),
    professors: num(tune.College, 'OptimalProfCount', 150),
    beds: num(tune.Hospital, 'OptimalBedCount', 1500),
    doctors: num(tune.Hospital, 'OptimalDoctorCount', 100),
    cells: num(tune.Jail, 'InmateCapacity', 300),
    treats: num(tune.WaterTreatment, 'OptimalPollutionCap', 60000),
    burns: new Map([
      [12852, num(tune.Incinerator, 'OptimalGarbageCap', 1500)],
      [12853, num(powerLayer.WasteToEnergyPowerPlant, 'OptimalGarbageCap', 1750)],
    ]),
  };
  return tuning;
}

// A figure from a table of steps ({ pop, ... } in rising order) at a population: on a line between
// the step below and the step above.
export const atPopulation = (steps, pop, field) => {
  let below = steps[0];
  for (const step of steps) {
    if (step.pop > pop) {
      return below === step
        ? step[field]
        : below[field] +
            ((step[field] - below[field]) * (pop - below.pop)) / (step.pop - below.pop);
    }
    below = step;
  }
  return below[field];
};

// the entry for a building kind, or for the group it belongs to (all parks are 14310, all police
// 13001)
export const forFam = (map, fam) =>
  map.get(fam) ||
  map.get(Math.floor(fam / 10) * 10) ||
  (fam >= 14311 && fam <= 14316 ? map.get(14310) : undefined) ||
  (fam === 13130 ? map.get(13001) : undefined);
