// SimCity 3000 Unlimited - the city's services: crime and the police, fire cover, schools and
// hospitals, and the departments of the budget that pay for them.  No browser needed: sim.js runs
// it, the Node checks read it.
//
// docs/systems/BUDGET-DEPARTMENTS-NOTES.md says where each rule comes from.  In short: the numbers
// are the game's (Apps/Sys/SYS.PAK), the crime rule and the way a station weakens with its funding
// are fitted to the maps and station figures the game itself keeps in its saved cities, the list of
// departments is the game's budget window as a recorded play-through shows it, and what is marked
// "estimate" below is mine.
import { parseIni } from '../../formats/settings.js';

// The departments of the game's budget window, in its order.
export const DEPARTMENTS = [
  ['education', 'Education'],
  ['health', 'Public Health'],
  ['fire', 'Fire'],
  ['roads', 'Roads'],
  ['police', 'Police'],
  ['transit', 'Mass Transit'],
];

const DEPT_OF = new Map([
  [13010, 'education'],
  [13873, 'education'],
  [14130, 'education'],
  [14140, 'education'],
  [13310, 'health'],
  [13002, 'fire'],
  [13130, 'police'],
  [13881, 'police'],
  [12210, 'transit'],
  [12230, 'transit'],
  [12360, 'transit'],
  [12361, 'transit'],
]);

// The department that pays for a building family, or null.
export const deptOf = (fam) => DEPT_OF.get(fam) || null;

// percent; the furthest a department's slider goes (the best-funded saved cities pay 120% of the
// optimal upkeep)
export const FUNDING_MOST = 120;

export const POLICE = 13130;

export const FIRE = 13002;

const SERVICE_OCCUPIED = 1;

// What a saved building keeps of its upkeep, as keys among its own figures: [what it pays a month,
// the optimal amount if that is saved too]
const PAID_KEYS = new Map([
  [13130, [0xa352c8ea, 0xa352c8e9]],
  [13002, [0x2352c88f, 0x2352c88e]],
  [13010, [0x8352d5ea]],
  [13310, [0xa352d406]],
  [13873, [0x2352d116]],
  [14130, [0xa3544e00]],
  [14140, [0x63544fdd]],
  [13881, [0x0352fbbe]],
]);

// Points of funding over 100 that bring half of the extra efficiency.  The game's own curve for the
// schools and hospitals (SIMRCI.DLL) is 1.2 - 1 / (125 f - 120) for funding f over 1, which is
// this; the saved stations follow it too (120% gives 116.7).
const OVER_HALF = 4;

// Everything the services read from the settings files, in one object.
export function readServices(assets) {
  const ini = (name) => parseIni(assets.ini.get(name) || []);
  const first = (v) => (v || '').trim().split(/\s+/)[0];
  const num = (section, key, fallback) => {
    const v = section && section.get(key);
    return v === undefined || isNaN(parseFloat(v)) ? fallback : parseFloat(v);
  };
  const tune = ini('sc3tune.ini');
  const policeTune = tune.PoliceStation;
  const fireTune = tune.FireStation;
  const resLayer = ini('sc3reslayer.ini').TuningParameters;
  const policeLayer = ini('sc3police.ini').TuningParameters;
  const fireLayer = ini('sc3firelayer.ini').TuningParameters;
  const settings = {};
  // SC3Tune.ini: how far a station reaches at full funding, how strong its cover is at its walls
  // and at the edge
  settings.police = {
    radius: num(policeTune, 'OptimalCoverageRadius', 30),
    max: num(policeTune, 'OptimalMaxCoverage', 80),
    min: num(policeTune, 'OptimalMinCoverage', 20),
    oppressive: num(policeTune, 'OppressionThreshold', 210),
  };
  settings.fire = {
    radius: num(fireTune, 'OptimalCoverageRadius', 25),
    max: num(fireTune, 'OptimalMaxCoverage', 200),
    min: num(fireTune, 'OptimalMinCoverage', 200),
  };
  settings.most = num(policeTune, 'MaxEfficiency', 120);
  settings.school = {
    holds: num(tune.School, 'OptimalDeskCount', 3000),
    staff: num(tune.School, 'OptimalTeacherCount', 100),
    eq: num(tune.School, 'OptimalEQEffect', 105),
    first: num(tune.School, 'MinAgeServed', 6),
    last: num(tune.School, 'MaxAgeServed', 18),
  };
  settings.college = {
    holds: num(tune.College, 'OptimalDeskCount', 7500),
    staff: num(tune.College, 'OptimalProfCount', 150),
    eq: num(tune.College, 'OptimalEQEffect', 250),
    first: num(tune.College, 'MinAgeServed', 19),
    last: num(tune.College, 'MaxAgeServed', 24),
  };
  settings.library = {
    upkeep: num(tune.Library, 'MonthlyUpkeep', 50),
    serves: num(tune.Library, 'PopServed', 41000),
    eq: num(tune.Library, 'EQEffect', 90),
    first: num(tune.Library, 'MinAgeServed', 25),
    last: num(tune.Library, 'MaxAgeServed', 100),
  };
  settings.museum = {
    upkeep: num(tune.Museum, 'MonthlyUpkeep', 75),
    serves: num(tune.Museum, 'PopServed', 83000),
    eq: num(tune.Museum, 'EQEffect', 70),
    first: num(tune.Museum, 'MinAgeServed', 25),
    last: num(tune.Museum, 'MaxAgeServed', 100),
  };
  settings.hospital = {
    holds: num(tune.Hospital, 'OptimalBedCount', 1500),
    staff: num(tune.Hospital, 'OptimalDoctorCount', 100),
    hq: num(tune.Hospital, 'OptimalHQEffect', 120),
  };
  // below this funding the workers of a department may strike, and on strike it works at the strike
  // efficiency (SC3Police.ini, SC3FireLayer.ini, SC3ResLayer.ini; STTraffic.ini for the mass
  // transit crews).  A transit strike has no efficiency in the files: the game's news says it
  // shuts the system down, so nothing runs.  The road crews are given no strike: the manual
  // (pp. 96 to 97) has unpaid roads fall apart and only the transit workers walk out.
  const traffic = ini('sttraffic.ini').TrafficLayer;
  settings.floor = {
    police: num(policeLayer, 'MinAcceptableFunding', 70),
    fire: num(fireLayer, 'MinAcceptableFunding', 70),
    education: num(resLayer, 'MinAcceptableEducationFunding', 70),
    health: num(resLayer, 'MinAcceptableHealthFunding', 70),
    transit: num(traffic, 'MinFundingForNoStrike', 70),
  };
  settings.strike = {
    police: num(policeLayer, 'StrikeEfficiency', 20),
    fire: num(fireLayer, 'StrikeEfficiency', 20),
    education: num(resLayer, 'EducationStrikeEfficiency', 20),
    health: num(resLayer, 'HealthStrikeEfficiency', 20),
    transit: 0,
  };
  // The longest a strike lasts, in months.  The schools' and hospitals' figures are 26 and 20; the
  // police's 800 and the fire service's 700 come to 26 and 23 if they are days, counted by those
  // files' own UpdatePeriod of 30; the transit crews' is MaxLengthofStrikeInMonths, 24.  How likely
  // a strike is in a month: the only figure is STTraffic.ini's, 35 in 100 with no funding at all
  // and none from MinFundingForNoStrike (70) up.
  const days = (section, fallback) =>
    Math.max(
      1,
      Math.floor(num(section, 'MaxStrikeDuration', fallback) / num(section, 'UpdatePeriod', 30)),
    );
  settings.strikeMost = {
    police: days(policeLayer, 800),
    fire: days(fireLayer, 700),
    education: num(resLayer, 'MaxEducationStrikeDuration', 26),
    health: num(resLayer, 'MaxHealthStrikeDuration', 20),
    transit: num(traffic, 'MaxLengthofStrikeInMonths', 24),
  };
  settings.strikeChance = num(traffic, 'StrikeChanceAtZeroFunding', 35) / 100;
  // The police and the fire service have the game's own strike rule (police.js, SIMSERV.DLL
  // 0x1000edf4 and 0x1000af08): each day, while their department is paid under its floor and the
  // city's average crime or flammability is over these, a chance in 10,000 of the square of what is
  // missing to the floor.  Their strikes last MaxStrikeDuration days at the most.
  settings.unrest = {
    police: num(policeLayer, 'MaxAcceptableCrime', 20),
    fire: num(fireLayer, 'MaxAcceptableFlam', 100),
  };
  settings.strikeDays = {
    police: num(policeLayer, 'MaxStrikeDuration', 800),
    fire: num(fireLayer, 'MaxStrikeDuration', 700),
  };
  // SC3Police.ini: arrests and jails (police.js, SIMSERV.DLL 0x1000db20).  The days over which the
  // police go once over the whole city, the share of each jail's inmates let go each day (parts in
  // 1,000), the share of the crime the police reach that ends in an arrest (parts in 1,000), what
  // the police are worth while prisoners have nowhere to go, and how full a jail may be made
  // (percent).  A jail holds InmateCapacity (SC3Tune.ini).
  settings.jail = {
    period: Math.max(1, num(policeLayer, 'UpdatePeriod', 30)),
    release: num(policeLayer, 'DailyJailReleaseRate', 18) / 1000,
    conviction: num(policeLayer, 'ConvictionRate', 40) / 1000,
    penalty: num(policeLayer, 'NoJailPenalty', 75) / 100,
    most: num(policeLayer, 'MaxJailOvercrowding', 120) / 100,
    cells: num(tune.Jail, 'InmateCapacity', 300),
  };
  // SC3ResLayer.ini, the residents by age (residents.js): the share of an adult's education and of
  // an age's health that is kept (a year for education, a month for health, parts in 10,000), how
  // many people in 10,000 are in hospital and how many more for each point of pollution (parts in
  // 100,000,000), the share of the people who are newborn in a new city with its least and most,
  // the share of an age that reaches the next, how likely the trend of births is to turn in a year,
  // the age up to which children learn from their parents, a year's best schooling and health care
  // (hundredths of a point), and the grade under which under-paid staff may strike
  settings.eqKeeps = num(resLayer, 'EQDecay', 9809) / 10000;
  settings.hqKeeps = num(resLayer, 'HQDecay', 9870) / 10000;
  settings.patients = num(resLayer, 'HospitalizationRate', 500) / 10000;
  settings.ages = {
    pollution: num(resLayer, 'PollutionFactor', 999) / 1e8,
    newborn: num(resLayer, 'NewbornPopPct', 136) / 10000,
    newbornLeast: num(resLayer, 'MinNewbornPopPct', 76) / 10000,
    newbornMost: num(resLayer, 'MaxNewbornPopPct', 196) / 10000,
    stays: num(resLayer, 'AgeCohortDecay', 9970) / 10000,
    trendTurns: num(resLayer, 'BabyTrendChangeProb', 2000) / 10000,
    rebellion: num(resLayer, 'AgeOfRebellion', 15),
    hq: num(resLayer, 'OptimalYearlyHQ', 144) / 100,
    school: num(resLayer, 'OptimalYearlySchoolEQ', 126) / 100,
    college: num(resLayer, 'OptimalYearlyCollegeEQ', 300) / 100,
    leastGrade: {
      education: num(resLayer, 'MinAcceptableEducationRating', 2),
      health: num(resLayer, 'MinAcceptableHealthRating', 2),
    },
  };
  // SC3Crime.ini [AgentIDModifiers]: building kind = radius, amount.  A negative amount takes crime
  // away (City Hall).
  settings.crime = new Map();
  for (const [k, v] of ini('sc3crime.ini').AgentIDModifiers || []) {
    const [r, a] = first(v).split(',').map(Number);
    if (+k && a && r >= 0) {
      settings.crime.set(+k, [r, a]);
    }
  }
  // the advisers' marks: crime they call medium and high, the education they call low, average and
  // high, the education clean industry asks for
  const safety = ini('advisor-publicsafety.ini').ADVICE_GENERATION;
  const demo = ini('advisor-demographics.ini').ADVICE_TRIGGERS;
  const plan = ini('advisor-cityplanner.ini').ADVICE_TRIGGERS;
  settings.marks = {
    crime: [num(safety, 'MED_CRIME_LEVEL', 20), num(safety, 'HIGH_CRIME_LEVEL', 40)],
    eq: [
      num(demo, 'LOW_EQ_CUTOFF', 75),
      num(demo, 'AVERAGE_EQ_CUTOFF', 100),
      num(demo, 'HIGH_EQ_CUTOFF', 120),
    ],
    life: [num(demo, 'LOW_LIFE_EXPECTANCY', 60), num(demo, 'HIGH_LIFE_EXPECTANCY', 80)],
    hiTech: num(plan, 'MIN_HI_TECH_EQ', 120),
  };
  // the days the crime layer takes to work out every square once (SC3Crime.ini; SIMSERV.DLL
  // 0x10006aca: a day's squares are the map's tiles over four times this)
  settings.crimePeriod = Math.max(1, num(ini('sc3crime.ini').TuningParameters, 'UpdatePeriod', 40));
  settings.ok = settings.crime.size > 0;
  return settings;
}

// How well a department works at a level of funding, in percent.  The game's curve, which the
// stations, schools and hospitals of the saved cities follow (they keep both what they are paid
// and how well they work): up to 100% the efficiency is the funding, above it the extra approaches
// the game's MaxEfficiency (120) and is half way there 4 points over (103% gives 108.6, 120% gives
// 116.7).  A department on strike works at the game's StrikeEfficiency.
export function efficiency(pct, settings, dept, onStrike = false) {
  const most = (settings && settings.most) || 120;
  if (onStrike && settings && settings.strike[dept] !== undefined) {
    return Math.min(pct, settings.strike[dept]);
  }
  return pct <= 100
    ? Math.max(0, pct)
    : 100 + ((most - 100) * (pct - 100)) / (pct - 100 + OVER_HALF);
}

// The chance that a department's workers walk out in a month.  The manual (pp. 88, 107, 112):
// under-funding first makes a department work worse, and a strike is a risk once the funding has
// been very low for some time.  None at the game's MinAcceptableFunding or above; under it the
// chance grows in a straight line to the game's StrikeChanceAtZeroFunding with no funding at all (5
// in 100 a month at 60%).  That figure is the transit crews': using it for the other departments,
// and the straight line, are estimates.
export const strikeChance = (pct, settings, dept) => {
  const floor = settings.floor[dept];
  return floor > 0 && pct < floor ? (settings.strikeChance * (floor - pct)) / floor : 0;
};

// A station's radius and its strongest and weakest cover at an efficiency: the setting scaled, and
// the whole number just under it, which is what the game saves with each station (29, 79 and 19 at
// 100% from the settings' 30, 80 and 20; 32, 86 and 21 at 108%).
export function stationFigures(set, eff) {
  const f = (v) => Math.max(0, Math.ceil((v * eff) / 100) - 1);
  return { radius: f(set.radius), max: f(set.max), min: f(set.min) };
}

// The figure a saved building keeps of how well it works, by family: [department, key].
const WORKS_AS = new Map([
  [13130, ['police', 0xa352c8e8]],
  [13002, ['fire', 0x2352c88d]],
  [13010, ['education', 0x8352d5e9]],
  [13310, ['health', 0xa352d407]],
]);

// The funding each department starts with in a city read from a file, in whole percent.  The game
// keeps with every station, school and hospital what it is paid a month (in whole dollars, so 31 of
// 30 may be 102% or 104%) and how well it works: a station's radius and cover, a school's and a
// hospital's efficiency.  The funding is the percentage nearest to paid / optimal at which the
// first such building would work as saved; where none fits, paid / optimal itself.  A department
// with no buildings in the city starts at 100.
export function savedFunding(buildings, upkeep, settings) {
  const paid = {};
  const due = {};
  const proof = {};
  const out = {};
  for (const building of buildings) {
    const keys = PAID_KEYS.get(building.fam);
    const dept = deptOf(building.fam);
    if (!keys || !building.props || !building.props.has(keys[0])) {
      continue;
    }
    const best = (keys[1] && building.props.get(keys[1])) || upkeep.get(building.fam);
    if (!best) {
      continue;
    }
    paid[dept] = (paid[dept] || 0) + building.props.get(keys[0]);
    due[dept] = (due[dept] || 0) + best;
    const works = WORKS_AS.get(building.fam);
    if (works && proof[dept] === undefined && building.props.has(works[1])) {
      proof[dept] = [building.fam, building.props.get(works[1])];
    }
  }
  const fits = (dept, pct) => {
    const [fam, saved] = proof[dept];
    const works = efficiency(pct, settings, dept);
    if (fam !== 13130 && fam !== 13002) {
      return Math.round(works) === saved;
    }
    const f = stationFigures(fam === 13130 ? settings.police : settings.fire, works);
    return (
      f.radius === (saved & 255) &&
      f.max === ((saved >>> 8) & 255) &&
      f.min === ((saved >>> 16) & 255)
    );
  };
  for (const [dept] of DEPARTMENTS) {
    if (!due[dept]) {
      out[dept] = 100;
      continue;
    }
    const near = (100 * paid[dept]) / due[dept];
    let pick = Math.round(near);
    if (proof[dept] && settings && settings.ok) {
      let found = null;
      for (let pct = Math.max(0, Math.floor(near) - 4); pct <= Math.ceil(near) + 4; pct++) {
        if (fits(dept, pct) && (found === null || Math.abs(pct - near) < Math.abs(found - near))) {
          found = pct;
        }
      }
      if (found !== null) {
        pick = found;
      }
    }
    out[dept] = Math.max(0, Math.min(FUNDING_MOST, pick));
  }
  return out;
}

// What a building family does to crime: [radius, amount], or undefined.
const crimeOf = (settings, fam) =>
  settings.crime.get(fam) || (fam >= 14311 && fam <= 14316 ? settings.crime.get(14310) : undefined);

// A square's crime is its four tiles' sum divided by 4, and the ordinances' figures are in those
// quarters (SC3Crime.ini; SIMSERV.DLL 0x10007b4e).
const CRIME_QUARTERS = 4;

// The maps: crime on every tile, and the cover of the police and of the fire stations
// (SIMSERV.DLL).
//   cover   a station covers a circle of its radius measured from its middle tile (the tile at
//           half its width and depth, rounded down; 0x1000f557 for the police, 0x1000b36a for
//           fire), the distance in whole tiles rounded down: its strongest figure there falling
//           in a straight line to its weakest at the edge, in whole points (the division rounds
//           toward nothing), nothing beyond.  Stations add up.
//   crime   every occupied building adds its kind's amount to each tile of its footprint grown by
//           its kind's radius, a square (0x10007d35).  The game keeps crime for squares of 2 x 2
//           tiles (0x10007b4e): a square's crime is the sum of its four tiles' amounts, less the
//           police cover on each of the four, plus the city-wide term the ordinances in force
//           make (SC3Crime.ini's raw figures: -8 for a youth curfew, +80 for legal gambling;
//           ordinances.js), the whole divided by 4 toward nothing and kept within 0 to 255.  Each
//           of a square's tiles reads the square's figure.  Against the crime maps the game saved
//           in 25 cities this makes 81 squares in 100 exactly the game's (73 when the cover was
//           measured from a station's walls and each tile kept on its own).
// eff = { police, fire } in percent; lit(b) says whether a station has power (one without covers
// nothing: an estimate).  `base` is the ordinances' term in points of crime (a quarter of the raw
// figures; sim.lawCrime).
// Returns { crime, police, fire, stations: Map(building -> { radius, max, min }), meanCrime, made
// }, the maps as Float32Array indexed y * N + x.  This crime is what the crime layer would write
// today; the map the game keeps is worked a square at a time (crime-pass.js).  meanCrime is the
// average of this crime over the squares that some building makes crime in, whatever the police
// take off there (the way the game's round adds up, 0x10007b4e); `made` marks those squares
// (N / 2 x N / 2, y * N / 2 + x).
export function serviceMaps(N, buildings, settings, eff, lit, base = 0) {
  const tileCount = N * N;
  const diffAcross = N + 1;
  const diff = new Float32Array(diffAcross * diffAcross);
  const police = new Float32Array(tileCount);
  const fire = new Float32Array(tileCount);
  const crime = new Float32Array(tileCount);
  const stations = new Map();
  for (const building of buildings) {
    if ((building.st & 255) !== SERVICE_OCCUPIED) {
      continue;
    }
    const width = building.w || 1;
    const depth = building.d || 1;
    const effect = crimeOf(settings, building.fam);
    if (effect) {
      const spread = effect[0];
      const x0 = Math.max(0, building.x - spread);
      const y0 = Math.max(0, building.y - spread);
      const x1 = Math.min(N, building.x + width + spread);
      const y1 = Math.min(N, building.y + depth + spread);
      diff[y0 * diffAcross + x0] += effect[1];
      diff[y0 * diffAcross + x1] -= effect[1];
      diff[y1 * diffAcross + x0] -= effect[1];
      diff[y1 * diffAcross + x1] += effect[1];
    }
    const set =
      building.fam === POLICE ? settings.police : building.fam === FIRE ? settings.fire : null;
    if (!set || (lit && !lit(building))) {
      continue;
    }
    const figures = stationFigures(set, building.fam === POLICE ? eff.police : eff.fire);
    stations.set(building, figures);
    stampCover(
      building.fam === POLICE ? police : fire,
      N,
      building.x,
      building.y,
      building.x + width - 1,
      building.y + depth - 1,
      figures,
    );
  }
  // the amounts on each tile, from the differences
  const amounts = new Int32Array(tileCount);
  const column = new Float32Array(N);
  for (let y = 0; y < N; y++) {
    let run = 0;
    for (let x = 0; x < N; x++) {
      run += diff[y * diffAcross + x];
      column[x] += run;
      amounts[y * N + x] = Math.round(column[x]);
    }
  }
  const raw = Math.round(base * CRIME_QUARTERS);
  const half = N >> 1;
  const made = new Uint8Array(half * half);
  let crimeSum = 0;
  let crimeSquares = 0;
  for (let y = 0; y + 1 < N; y += 2) {
    for (let x = 0; x + 1 < N; x += 2) {
      const k = y * N + x;
      const sum = amounts[k] + amounts[k + 1] + amounts[k + N] + amounts[k + N + 1];
      const taken = police[k] + police[k + 1] + police[k + N] + police[k + N + 1];
      const v = Math.trunc((sum - taken + raw) / CRIME_QUARTERS);
      const kept = v < 0 ? 0 : v > 255 ? 255 : v;
      crime[k] = crime[k + 1] = crime[k + N] = crime[k + N + 1] = kept;
      if (sum > 0) {
        made[(y >> 1) * half + (x >> 1)] = 1;
        crimeSum += kept;
        crimeSquares++;
      }
    }
  }
  const meanCrime = crimeSquares ? crimeSum / crimeSquares : 0;
  return { crime, police, fire, stations, meanCrime, made };
}

// One station's cover added to `out` (N x N), the station standing on tiles x0..x1, y0..y1
// (SIMSERV.DLL 0x1000f557, the fire stations' 0x1000b36a the same): the distance from the middle
// tile in whole tiles, rounded down; within the radius max - (max - min) x distance / radius,
// the division toward nothing.
function stampCover(out, N, x0, y0, x1, y1, { radius, max, min }) {
  if (max <= 0) {
    return;
  }
  const cx = ((x1 - x0) >> 1) + x0;
  const cy = ((y1 - y0) >> 1) + y0;
  for (let y = Math.max(0, y0 - radius), ye = Math.min(N - 1, y1 + radius); y <= ye; y++) {
    for (let x = Math.max(0, x0 - radius), xe = Math.min(N - 1, x1 + radius); x <= xe; x++) {
      const far = Math.floor(Math.sqrt((cx - x) * (cx - x) + (cy - y) * (cy - y)));
      if (far <= radius) {
        out[y * N + x] += radius ? max - Math.trunc(((max - min) * far) / radius) : max;
      }
    }
  }
}
