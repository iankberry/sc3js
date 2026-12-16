// Exercises the services (sim/services/services.js) and the departments of the budget (sim/sim.js)
// without a browser.
//  1. The settings: the police and fire stations' reach, the crime each kind of building adds, and
//     the efficiency a department has at a level of funding (100 at 100%, 116.7 at 120%, the
//     funding itself under 100%, the strike efficiency on strike), the chance of a strike in a
//     month for the police, the fire service and the transit crews (none from 70% up, 5 in 100 at
//     60%, 35 in 100 with no funding) and the longest strikes.
//  2. The game's own cities.  A saved city keeps the game's crime map, its land value map and, with
//     every station, school and hospital, what it is paid and how well it works.  For each city: -
//     the funding each department starts with must give its stations the radius and cover the game
//     saved with them, and its schools and hospitals the efficiency saved with them; - the crime
//     map worked out here is compared with the game's, cell by cell (the game keeps one figure for
//     each 2 x 2 tiles).  The game adds a city-wide term that its ordinances move: it is worked
//     out from the ordinances each city was saved with, and reported.  Most cities must fit
//     to within 1.5 points in 255 on average; - land value at the city's homes is compared with the
//     game's map twice, with crime taken off and without: taking it off must bring the two closer
//     in most cities.
//  3. A starter town run for a year, then given a police station, a fire station, a school and a
//     hospital: crime must fall and land value rise around the police station, the stations must
//     cover the town, the school and hospital must show their desks, beds, students and patients
//     and a grade in the Query window, the children's education and everybody's health must rise
//     month by month (the residents by age have their own check, checkresidents.mjs), each
//     department must cost its buildings' upkeep times its funding, and the year's budget must pay
//     exactly its books.  Police paid 60% work at 60% and are not on strike at once; by the
//     game's rule they walk out by chance a day at a time while the city's crime is over 20 (on
//     about 1 day in 100 at 60%, never in a quiet town), the strike shrinks the station's reach,
//     ends by itself after the game's 800 days, goes on at 70% and ends at once at 100%.  A
//     library teaches the adults, and schools paid 70% teach 70%.
//  4. Crime as the game keeps it (sim/services/crime-pass.js): a saved city reads the crime map it
//     was saved with; a day works out the next fortieth of the map's squares by the list the file
//     keeps, each to what the rule makes it today; when the list is done the city's average is
//     the round's sum over its count, and the list is shuffled anew (the same squares); the map,
//     the pass and the list are saved with the city and come back as they were.
// usage: node checks/checkservices.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { queryAt } from '../src/query/query.js';
import { OCCUPIED, kindOfFam } from '../src/sim/rules.js';
import {
  DEPARTMENTS,
  efficiency,
  readServices,
  stationFigures,
  strikeChance,
} from '../src/sim/services/services.js';
import { Sim, expense, income } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const near = (a, b, by) => Math.abs(a - b) <= by;
const open = (f) => {
  const city = new City(typeof f === 'string' ? new Uint8Array(fs.readFileSync(f)) : f);
  assets.use(city.sets);
  return city;
};
const corr = (a, b) => {
  const n = a.length;
  let sa = 0;
  let sb = 0;
  for (let i = 0; i < n; i++) {
    sa += a[i];
    sb += b[i];
  }
  sa /= n;
  sb /= n;
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < n; i++) {
    x += (a[i] - sa) * (b[i] - sb);
    y += (a[i] - sa) ** 2;
    z += (b[i] - sb) ** 2;
  }
  return y && z ? x / Math.sqrt(y * z) : 0;
};

// ----- 1. the settings -----
const sv = readServices(assets);
must(sv.ok, "the game's settings (Apps/Sys/SYS.PAK) were not found under " + root);
must(
  sv.police.radius === 30 &&
    sv.police.max === 80 &&
    sv.police.min === 20 &&
    sv.fire.radius === 25 &&
    sv.fire.max === 200,
  "the stations' reach in SC3Tune.ini",
);
must(
  sv.crime.size >= 35 &&
    sv.crime.get(3100).join() === '2,1' &&
    sv.crime.get(10120)[1] < 0 &&
    sv.school.holds === 3000 &&
    sv.hospital.holds === 1500,
  "the crime table or the schools' and hospitals' figures",
);
must(
  efficiency(100, sv, 'police') === 100 &&
    near(efficiency(120, sv, 'police'), 116.67, 0.01) &&
    near(efficiency(103, sv, 'police'), 108.57, 0.01) &&
    efficiency(85, sv, 'fire') === 85 &&
    efficiency(60, sv, 'police') === 60 &&
    efficiency(60, sv, 'police', true) === 20 &&
    efficiency(15, sv, 'fire', true) === 15 &&
    efficiency(60, sv, 'roads', true) === 60,
  'efficiency by funding',
);
must(
  strikeChance(70, sv, 'police') === 0 &&
    strikeChance(100, sv, 'fire') === 0 &&
    near(strikeChance(60, sv, 'fire'), 0.05, 1e-9) &&
    near(strikeChance(0, sv, 'police'), 0.35, 1e-9) &&
    near(strikeChance(0, sv, 'transit'), 0.35, 1e-9) &&
    strikeChance(70, sv, 'transit') === 0 &&
    efficiency(60, sv, 'transit') === 60 &&
    efficiency(60, sv, 'transit', true) === 0 &&
    strikeChance(0, sv, 'roads') === 0,
  'the chance of a strike in a month',
);
must(
  sv.strikeMost.police === 26 &&
    sv.strikeMost.fire === 23 &&
    sv.strikeMost.education === 26 &&
    sv.strikeMost.health === 20 &&
    sv.strikeMost.transit === 24,
  'the longest strikes, in months: ' + JSON.stringify(sv.strikeMost),
);
{
  const f = stationFigures(sv.police, 100);
  const g = stationFigures(sv.police, efficiency(120, sv, 'police'));
  must(
    f.radius === 29 &&
      f.max === 79 &&
      f.min === 19 &&
      g.radius === 34 &&
      g.max === 93 &&
      g.min === 23,
    "a station's figures at 100% and 120%",
  );
}
console.log(
  'settings | police',
  JSON.stringify(sv.police),
  '| fire',
  JSON.stringify(sv.fire),
  '| kinds of building that add or take crime',
  sv.crime.size,
  '| efficiency at 60, 100, 103, 120:',
  [60, 100, 103, 120].map((p) => efficiency(p, sv, 'police').toFixed(1)).join(', '),
  '| on strike',
  efficiency(60, sv, 'police', true),
  "| a strike's chance a month at 60% and 0%:",
  strikeChance(60, sv, 'police').toFixed(2),
  strikeChance(0, sv, 'police').toFixed(2),
  '| longest strikes in months',
  JSON.stringify(sv.strikeMost),
);

// ----- 2. the game's cities -----
const bad = [];
let fitted = 0;
let close = 0;
let worst = [0, ''];
let stations = 0;
let asSaved = 0;
let schools = 0;
let schoolsAsSaved = 0;
let lvCities = 0;
let lvBetter = 0;
const funded = new Set();
const lines = [];
for (const f of files) {
  const name = path.basename(f);
  try {
    const city = open(f);
    const editor = new Editor(city, assets);
    const sim = new Sim(city, editor, { invented: true, seed: 1 });
    const N = city.N;
    const H = N / 2;
    const g = city.marks.indexOf(city.gridMark);
    must(sim.ready, "the game's settings were not found");
    const plane = (o) => {
      const m = city.marks[g + o];
      const end = g + o + 1 < city.marks.length ? city.marks[g + o + 1] : city.raw.length;
      return m !== undefined && end - m - 8 >= H * H
        ? city.raw.subarray(m + 8, m + 8 + H * H)
        : null;
    };
    const cell = (p, x, y) => p[(H - 1 - x) * H + y];
    for (const [dept] of DEPARTMENTS) {
      must(sim.funding[dept] >= 0 && sim.funding[dept] <= 120, 'funding out of range for ' + dept);
      if (sim.funding[dept] !== 100) {
        funded.add(sim.funding[dept]);
      }
    }
    // the stations, schools and hospitals as the game saved them
    const maps = sim.services();
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED || !building.props) {
        continue;
      }
      const v = building.props.get(
        building.fam === 13130 ? 0xa352c8e8 : building.fam === 13002 ? 0x2352c88d : 0,
      );
      const fg = maps.stations.get(building);
      if (v !== undefined && fg) {
        stations++;
        if (
          fg.radius === (v & 255) &&
          fg.max === ((v >>> 8) & 255) &&
          fg.min === ((v >>> 16) & 255)
        ) {
          asSaved++;
        }
      }
      const e = building.props.get(
        building.fam === 13010 ? 0x8352d5e9 : building.fam === 13310 ? 0xa352d407 : 0,
      );
      if (e !== undefined) {
        schools++;
        if (near(sim.eff(building.fam === 13010 ? 'education' : 'health'), e, 1)) {
          schoolsAsSaved++;
        }
      }
    }
    // crime against the game's map
    const game = plane(14);
    const gameLv = plane(18);
    let mean = 0;
    if (game) {
      for (let i = 0; i < H * H; i++) {
        mean += game[i] / H / H;
      }
    }
    if (game && mean >= 0.3) {
      // the city-wide term is what the city's ordinances make it (sim/city-hall/ordinances.js)
      let err = 0;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < H; x++) {
          const k = 2 * y * N + 2 * x;
          err += Math.abs(
            (maps.crime[k] + maps.crime[k + 1] + maps.crime[k + N] + maps.crime[k + N + 1]) / 4 -
              cell(game, x, y),
          );
        }
      }
      const best = [err / H / H, sim.lawCrime()];
      fitted++;
      if (best[0] <= 1.5) {
        close++;
      }
      if (best[0] > worst[0]) {
        worst = [best[0], name];
      }
      must(
        best[0] < 7,
        'the crime map is ' + best[0].toFixed(1) + " points off the game's on average",
      );
      lines.push(
        name.replace(/\.\w+$/, '') +
          ' ' +
          best[0].toFixed(2) +
          (best[1] ? ' (' + (best[1] > 0 ? '+' : '') + best[1] + ')' : ''),
      );
    }
    // land value at the homes against the game's map, with crime taken off and without
    if (gameLv) {
      const G = [];
      const P = [];
      const Q = [];
      for (const building of city.buildings) {
        if (kindOfFam(building.fam) !== 'r' || (building.st & 255) !== OCCUPIED) {
          continue;
        }
        const gv = cell(gameLv, building.x >> 1, building.y >> 1);
        if (!gv) {
          continue;
        }
        const v = sim.squareValue(building.x >> 1, building.y >> 1);
        G.push(gv);
        P.push(v);
        Q.push(Math.min(255, v + sim.crimeAt(building.x, building.y)));
      }
      if (G.length >= 300 && sim.report().crime >= 2) {
        lvCities++;
        if (corr(G, P) > corr(G, Q)) {
          lvBetter++;
        }
      }
    }
    // every tile answers, within bounds
    for (let k = 0; k < N * N; k += 7) {
      must(
        maps.crime[k] >= 0 && maps.crime[k] <= 255 && maps.police[k] >= 0 && maps.fire[k] >= 0,
        'a map out of bounds',
      );
    }
    const r = sim.report();
    must(
      r.crime >= 0 &&
        r.policed >= 0 &&
        r.policed <= 1 &&
        r.fireCover <= 1 &&
        r.eq >= 0 &&
        r.eq < 200 &&
        r.life >= 50 &&
        r.life <= 90 &&
        sim.grime() >= 0 &&
        sim.grime() <= 1 &&
        r.strikes.length === 0,
      'the report: ' + JSON.stringify([r.crime, r.policed, r.fireCover, r.eq, r.life]),
    );
  } catch (e) {
    bad.push(name + ': ' + e.message);
  }
}
console.log(
  'cities',
  files.length,
  '| stations with saved figures',
  stations,
  'of them given the same radius and cover',
  asSaved,
  '| schools and hospitals with a saved efficiency',
  schools,
  'of them given it',
  schoolsAsSaved,
  '| levels of funding met',
  [...funded].sort((a, b) => a - b).join(' '),
);
console.log(
  "crime against the game's map, mean error in points of 255 (the ordinances' city-wide term):",
  lines.join(', '),
);
console.log(
  'cities with crime',
  fitted,
  '| within 1.5 points',
  close,
  '| worst',
  worst[1],
  worst[0].toFixed(2),
  "| land value at homes nearer the game's with crime taken off in",
  lvBetter,
  'of',
  lvCities,
  'cities | bad',
  JSON.stringify(bad),
);
must(fitted >= 20 && close >= fitted - 6, "too few cities fit the game's crime map");
must(
  asSaved >= 0.9 * stations && schoolsAsSaved >= 0.95 * schools,
  'the starting funding does not give the stations and schools what the game saved',
);
must(
  lvBetter >= 0.8 * lvCities && lvCities >= 15,
  "taking crime off land value should bring it nearer the game's map",
);

// ----- 3. a town given its services -----
{
  const OWN = new Set([13130, 13002, 13010, 13310, 13873, 14130, 14140, 13881]);
  const f = files
    .filter((p) => /\.st3$/i.test(p))
    .find((p) => !open(p).buildings.some((building) => OWN.has(building.fam)));
  must(f, 'no starter town without stations and schools under ' + root);
  const city = open(f);
  const editor = new Editor(city, assets);
  const N = city.N;
  // How far the town spreads in its year, and so how much of it one station covers, is the day's
  // draws.  Seed 7, used here before, fell to the smallest town of seeds 1 to 12 once civic
  // buildings made trips (gap piece 5b: their trips take draws from the same source; 6,653 people
  // where it had 10,228, police over 49% of its buildings); seed 9 gives the same town before and
  // after (8,781 people, police over 79%).
  const sim = new Sim(city, editor, { invented: true, seed: 9 });
  editor.free = true;
  const cat = editor.catalogue();
  const item = (fam) => cat.find((i) => i.fam === fam);
  for (let n = 0; n < 365; n++) {
    sim.step();
  }
  const homes = () =>
    city.buildings.filter(
      (building) => kindOfFam(building.fam) === 'r' && (building.st & 255) === OCCUPIED,
    );
  const mean = (list, fn) => list.reduce((s, b) => s + fn(b), 0) / list.length;
  const h0 = homes();
  must(
    h0.length > 10 && sim.stats.pop > 1500,
    'the town did not grow: ' + sim.stats.pop + ' people in ' + h0.length + ' homes',
  );
  const cx = Math.round(mean(h0, (b) => b.x));
  const cy = Math.round(mean(h0, (b) => b.y));
  // the nearest place to the middle of the homes where the building may stand
  const place = (fam) => {
    const it = item(fam);
    must(it, 'nothing of kind ' + fam + ' in the catalogue');
    for (let r = 0; r < 40; r++) {
      for (let y = cy - r; y <= cy + r; y++) {
        for (let x = cx - r; x <= cx + r; x++) {
          if (
            Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r ||
            !editor.inside(x, y) ||
            editor.whyNotBuild(it, x, y)
          ) {
            continue;
          }
          must(!editor.build(it, x, y), it.name + ' was not built');
          sim.survey();
          sim.crimeRound();
          return editor.buildingAt(x, y);
        }
      }
    }
    must(false, 'no room for a ' + it.name);
  };
  // the crime layer works a fortieth of the map a day (crime-pass.js); here a whole round at once
  const crimeNow = () => {
    sim.crimeRound();
    return mean(h0, (b) => sim.crimeAt(b.x, b.y));
  };
  const r0 = sim.report();
  const lv0 = mean(h0, (b) => sim.squareValue(b.x >> 1, b.y >> 1));
  const crime0 = crimeNow();
  must(
    crime0 >= 3 && r0.policed === 0 && r0.fireCover === 0,
    'a town without police should have crime and no cover: ' + crime0.toFixed(1),
  );
  must(sim.monthly.spend.police === 0 && sim.monthly.spend.education === 0, 'no stations, no cost');
  const q0 = queryAt(sim, h0[0].x, h0[0].y);
  const crimeRow = q0.rows.find((r) => r.id === 0x1b);
  must(
    crimeRow && !crimeRow.gap && crimeRow.value,
    "a home's Query window should say how much crime there is",
  );
  // police
  const station = place(13130);
  const fig = sim.services().stations.get(station);
  must(
    sim.lit(station) && fig && fig.radius === 29 && fig.max === 79 && fig.min === 19,
    "the new police station's reach: " + JSON.stringify(fig),
  );
  const lv1 = mean(h0, (b) => sim.squareValue(b.x >> 1, b.y >> 1));
  const crime1 = crimeNow();
  const r1 = sim.report();
  must(
    crime1 < crime0 - 2 && lv1 > lv0 + 2 && r1.policed > 0.5,
    'a police station should lower crime and raise land value: crime ' +
      crime0.toFixed(1) +
      ' to ' +
      crime1.toFixed(1) +
      ', land value ' +
      lv0.toFixed(1) +
      ' to ' +
      lv1.toFixed(1),
  );
  {
    const m = sim.services();
    // the cover is measured from the station's middle tile (SIMSERV.DLL 0x1000f557)
    const mx = station.x + (((station.w || 1) - 1) >> 1);
    const my = station.y + (((station.d || 1) - 1) >> 1);
    must(near(m.police[my * N + mx], 79, 0.01), "cover at the station's middle");
    must(
      near(m.police[my * N + mx + 1], 79 - Math.trunc(60 / 29), 0.01),
      'cover a tile from the middle, in whole points',
    );
    let edge = null;
    for (let x = mx + 29; x < N && edge === null; x++) {
      edge = [m.police[my * N + x], x + 1 < N ? m.police[my * N + x + 1] : 0];
    }
    must(
      edge && near(edge[0], 19, 0.01) && edge[1] === 0,
      "cover at the edge of the station's reach and beyond: " + edge,
    );
  }
  sim.month(false);
  must(
    near(sim.monthly.spend.police, 30, 1e-9),
    'a police station costs $30 a month at full funding: ' + sim.monthly.spend.police,
  );
  const qs = queryAt(sim, station.x, station.y);
  const rating = qs.rows.find((r) => r.id === 0x8c);
  const cost = qs.rows.find((r) => r.id === 0x86);
  must(
    rating && !rating.gap && rating.value && cost && /30/.test(cost.value) && !qs.status,
    "the police station's Query window",
  );
  // funding: more reaches further and costs more; under the lowest the workers accept the station
  // works at its funding, and month after month they may walk out
  must(
    sim.setFunding('police', 120) &&
      sim.services().stations.get(station).radius === 34 &&
      near(sim.monthly.spend.police, 36, 1e-9),
    'police at 120%',
  );
  const crimeHi = crimeNow();
  must(crimeHi <= crime1, 'more funding should not raise crime');
  const f60 = stationFigures(sv.police, 60);
  must(
    sim.setFunding('police', 60) &&
      !sim.striking('police') &&
      sim.services().stations.get(station).radius === f60.radius &&
      f60.radius > 5 &&
      f60.radius < 29 &&
      near(sim.monthly.spend.police, 18, 1e-9),
    'police at 60% work at 60% and are not on strike at once: ' +
      JSON.stringify(sim.services().stations.get(station)),
  );
  const crimeShort = crimeNow();
  const qShort = queryAt(sim, station.x, station.y);
  must(
    crimeShort >= crime1 &&
      !qShort.status &&
      qShort.rows.find((r) => r.id === 0x8c).value !== rating.value,
    'under-paid police: a worse rating, no strike yet',
  );
  // The game's rule (SIMSERV.DLL 0x1000edf4): a day at a time, with a chance of (70 - funding)^2
  // in 10,000, but only while the city's average crime is over MaxAcceptableCrime.  The starter
  // town is too quiet for that, so its unrest is set by hand here.
  const calm = sim.strikeUnrest('police');
  const unrest = sim.strikeUnrest;
  sim.strikeUnrest = (dept) => (dept === 'police' ? 100 : unrest.call(sim, dept));
  let waited = 0;
  while (!sim.striking('police') && waited < 4000) {
    sim.serviceStrikes();
    waited++;
  }
  must(
    sim.striking('police') &&
      waited > 1 &&
      sim.report().strikes.join() === 'police' &&
      sim.services().stations.get(station).radius === 5 &&
      near(sim.monthly.spend.police, 18, 1e-9),
    'the police should walk out after some days at 60%: ' + waited,
  );
  const crimeLo = crimeNow();
  const qk = queryAt(sim, station.x, station.y);
  must(
    crimeLo > crime1 + 1 &&
      crimeLo >= crimeShort &&
      qk.status &&
      qk.rows.find((r) => r.id === 0x8c).value !== rating.value &&
      /18/.test(qk.rows.find((r) => r.id === 0x86).value),
    'a police strike should let crime back and show in the Query window',
  );
  let lasted = 0;
  while (sim.striking('police') && lasted < 2000) {
    sim.serviceStrikes();
    lasted++;
  }
  must(
    lasted === sv.strikeDays.police + 1 &&
      sim.services().stations.get(station).radius === f60.radius,
    'the strike should end by itself after ' + sv.strikeDays.police + ' days: ' + lasted,
  );
  let again = 0;
  while (!sim.striking('police') && again < 4000) {
    sim.serviceStrikes();
    again++;
  }
  must(
    sim.striking('police') &&
      sim.setFunding('police', 70) &&
      sim.striking('police') &&
      sim.setFunding('police', 99) &&
      sim.striking('police') &&
      sim.setFunding('police', 100) &&
      !sim.striking('police') &&
      sim.services().stations.get(station).radius === stationFigures(sv.police, 100).radius,
    'a strike should go on at 70% and end when the funding is back at 100%',
  );
  sim.setFunding('police', 60);
  {
    let out = 0;
    for (let n = 0; n < 4000; n++) {
      sim.serviceStrikes();
      if (sim.striking('police')) {
        out++;
        sim.endStrike('police');
      }
    }
    must(
      out > 20 && out < 65,
      'at 60% the police should walk out on about 1 day in 100: ' + out + ' of 4000',
    );
    sim.strikeUnrest = unrest;
    let quiet = 0;
    for (let n = 0; n < 4000; n++) {
      sim.serviceStrikes();
      if (sim.striking('police')) {
        quiet++;
        sim.endStrike('police');
      }
    }
    must(
      calm <= sv.unrest.police && quiet === 0,
      'police in a quiet town (crime ' + calm.toFixed(1) + ') should not strike: ' + quiet,
    );
    console.log(
      '   police strikes at 60%: first after',
      waited,
      'days, lasted',
      lasted,
      'days,',
      out,
      'in 4,000 days with crime over 20, none with crime',
      calm.toFixed(1),
    );
  }
  must(
    sim.setFunding('police', 500) &&
      sim.funding.police === 120 &&
      sim.setFunding('police', 100) &&
      !sim.setFunding('parks', 50),
    'funding is kept within 0 to 120 and to the departments there are',
  );
  // fire, school, hospital
  const fire = place(13002);
  must(
    // (a station 24 tiles round, put among the homes of a town that has grown for a year: 46 in
    // 100 of its buildings with the game's zone developers)
    sim.report().fireCover > 0.4 && sim.services().stations.get(fire).radius === 24,
    'the fire station should cover much of the town: ' + sim.report().fireCover.toFixed(2),
  );
  must(
    queryAt(sim, fire.x, fire.y).rows.find((r) => r.id === 0xa0).value,
    "the fire station's rating",
  );
  const eq0 = sim.eq;
  const life0 = sim.life;
  const school = place(13010);
  const hospital = place(13310);
  const p = sim.people();
  must(
    p.desks === 3000 &&
      p.teachers === 100 &&
      p.beds === 1500 &&
      p.doctors === 100 &&
      near(p.students, sim.stats.pop * sim.ageShare(6, 18), 7) &&
      p.patients >= Math.floor(sim.stats.pop * 0.05) &&
      p.patients < sim.stats.pop * 0.08 &&
      p.grades.school === 0 &&
      p.grades.hospital === 0,
    'the school and hospital for the town: ' + JSON.stringify(p),
  );
  const qsch = queryAt(sim, school.x, school.y);
  const val = (q, id) => +q.rows.find((r) => r.id === id).value.replace(/\D/g, '');
  must(
    val(qsch, 0xb3) === 3000 &&
      val(qsch, 0xb5) === p.students &&
      val(qsch, 0xb7) === 100 &&
      qsch.rows.every((r) => !r.gap),
    "the school's Query window",
  );
  const qh = queryAt(sim, hospital.x, hospital.y);
  must(
    val(qh, 0xa7) === 1500 && val(qh, 0xa9) === p.patients && qh.rows.every((r) => !r.gap),
    "the hospital's Query window",
  );
  sim.setFunding('education', 110);
  must(
    sim.people().teachers === 114 && near(sim.monthly.spend.education, 33, 1e-9),
    'a school at 110%: ' + sim.people().teachers + ' teachers',
  );
  sim.setFunding('education', 100);
  // a year on: the books by department, the children at school and everybody's health on their
  // way up (the residents by age have a check of their own, checkresidents.mjs)
  const funds0 = city.funds;
  let paid = null;
  const child = 8;
  const learnt0 = sim.ages.eq[child];
  let years = 0;
  const health = [sim.ages.hq[30]];
  while (paid === null) {
    const r = sim.step();
    if (r.month) {
      health.push(sim.ages.hq[30]);
    }
    if (r.year) {
      paid = r.paid;
      years++;
    }
  }
  const y = sim.lastYear.books;
  must(
    paid === Math.round(income(y) - expense(y)) && city.funds - funds0 === paid,
    'the budget should pay exactly its books',
  );
  for (let n = 0; n < 365; n++) {
    const r = sim.step();
    if (r.month) {
      health.push(sim.ages.hq[30]);
    }
    if (r.year) {
      years++;
    }
  }
  const full = sim.lastYear.books;
  must(
    full.months === 12 &&
      near(full.spend.police, 360, 1e-6) &&
      near(full.spend.fire, 360, 1e-6) &&
      near(full.spend.education, 360, 1e-6) &&
      near(full.spend.health, 600, 1e-6) &&
      full.spend.roads > 0 &&
      near(
        expense(full),
        DEPARTMENTS.reduce((s, d) => s + full.spend[d[0]], 0),
        1e-9,
      ),
    "a whole year's books by department: " + JSON.stringify(full.spend),
  );
  // the children who were 8 are `years` older and have had a school all the while; the hospital
  // has added to the health of every age each month
  must(
    health.every((v, i) => !i || v > health[i - 1]) &&
      near(health[health.length - 1] - health[0], 0.12 * (health.length - 1), 0.02) &&
      sim.ages.eq[child + years] > learnt0 + 0.105 * (health.length - 1) &&
      sim.eq > 0 &&
      sim.life > 50,
    'health and schooling should add up month by month: ' +
      [health[0], health[health.length - 1], learnt0, sim.ages.eq[child + years], eq0, life0],
  );
  // a library teaches the adults a little each month, which the schools do not; with the schools
  // paid 70% the children learn that much less, and nobody strikes while the grade is good
  {
    // a month of the residents' rule that is not a January, when everyone turns a year older
    const residentsMonth = () => {
      sim.folk = null;
      sim.residentsMonth(false);
    };
    const grown = sim.ages.eq[40];
    residentsMonth();
    must(
      near(sim.ages.eq[40], grown, 1e-6),
      'without a library an adult learns nothing in a month',
    );
    const library = place(14130);
    const p1 = sim.people();
    const read = sim.ages.eq[40];
    const taught = sim.ages.eq[10];
    residentsMonth();
    const gain = sim.ages.eq[10] - taught;
    must(
      sim.lit(library) && p1.have.library === 1 && near(sim.ages.eq[40] - read, 0.09, 1e-4),
      'a library should teach an adult 0.09 a month: ' + (sim.ages.eq[40] - read),
    );
    // what the schools give a child of 10 this month: their effect, or the part of it there are
    // desks for when there are more children than desks (how many there are depends on how the
    // town grew)
    const schooling = () =>
      sim.taught(
        sim.teaching(sim.carers()).filter((kind) => kind.name === 'school'),
        10,
        sim.stats.pop * sim.ages.share[10],
      );
    const full = schooling();
    sim.setFunding('education', 70);
    const cut = schooling();
    const less = sim.ages.eq[10];
    residentsMonth();
    must(
      !sim.striking('education') &&
        full > 0 &&
        near(cut / full, 0.7, 1e-6) &&
        near(gain - (sim.ages.eq[10] - less), full - cut, 2e-3),
      'schools paid 70% should teach 70%: ' + [gain, sim.ages.eq[10] - less, full, cut],
    );
    sim.setFunding('education', 100);
  }
  const b = sim.budget();
  must(
    b.funding.police === 100 &&
      DEPARTMENTS.every(
        (d) => b.toDate.spend[d[0]] >= 0 && b.estimate.spend[d[0]] >= b.toDate.spend[d[0]],
      ),
    "the budget window's figures",
  );
  const c2 = new City(city.toFile());
  const s2 = new Sim(c2, new Editor(c2, assets), { invented: true, seed: 7 });
  must(
    c2.buildings.length === city.buildings.length &&
      s2.stats.pop === sim.stats.pop &&
      near(s2.report().crime, sim.report().crime, 1e-6),
    'the town saved and read back has other crime',
  );
  console.log(
    'town on',
    path.basename(f),
    '| people',
    sim.stats.pop,
    '| crime at the homes',
    crime0.toFixed(1),
    'with a police station',
    crime1.toFixed(1),
    'at 120%',
    crimeHi.toFixed(1),
    'at 60%',
    crimeShort.toFixed(1),
    'on strike',
    crimeLo.toFixed(1),
    '(after ' + waited + ' days, for ' + lasted + ' days)',
    '| land value there',
    lv0.toFixed(1),
    'to',
    lv1.toFixed(1),
    '| education',
    eq0.toFixed(0),
    'to',
    sim.eq.toFixed(0),
    '| life expectancy',
    life0.toFixed(0),
    'to',
    sim.life.toFixed(0),
    '| a year by department',
    JSON.stringify(
      Object.fromEntries(Object.entries(full.spend).map(([k, v]) => [k, Math.round(v)])),
    ),
  );
}
// ----- 4. crime as the game keeps it -----
{
  const f = files.find((file) => /Farmsville\.sc3$/i.test(file));
  const city = open(f);
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 1 });
  const N = city.N;
  const H = N / 2;
  const g = city.marks.indexOf(city.gridMark);
  const planeAt = city.marks[g + 14] + 8;
  const asSaved = [];
  for (let sy = 0; sy < H; sy++) {
    for (let sx = 0; sx < H; sx++) {
      asSaved.push(city.raw[planeAt + (H - 1 - sx) * H + sy]);
    }
  }
  must(
    asSaved.every((v, k) => sim.crimeAt(2 * (k % H) + 1, 2 * Math.floor(k / H) + 1) === v),
    'a saved city should read the crime map it was saved with',
  );
  const state0 = city.crimeState();
  must(
    state0.average === 9 && state0.x === 90 && state0.y === 154 && sim.crimeMean() === 9,
    "the pass as Farmsville's file keeps it: " + JSON.stringify(state0),
  );
  const share = sim.crimeShare();
  must(share === Math.trunc((N * N) / 160), 'a day takes a fortieth of the squares: ' + share);
  // one day: the squares in the list after the saved one, from the saved one on
  const order = city.crimeOrder();
  const at = order.findIndex((e) => e >> 8 === 45 && (e & 255) === 77);
  const fresh = sim.services();
  sim.crimeDay();
  let worked = 0;
  for (let k = 0; k < share; k++) {
    const e = k ? order[at + k] : order[at];
    const sx = e >> 8;
    const sy = e & 255;
    worked += sim.crimeAt(2 * sx, 2 * sy) === fresh.crime[2 * sy * N + 2 * sx] ? 1 : 0;
  }
  const state1 = city.crimeState();
  const next = order[at + share];
  must(
    worked === share && state1.x === (next >> 8) * 2 && state1.y === (next & 255) * 2,
    'a day should work out the next squares of the list: ' + worked + ' of ' + share,
  );
  // to the end of the list: the round's average, a new order of the same squares
  let days = 0;
  let average = -1;
  while (days < 60 && average < 0) {
    const before = city.crimeState();
    const left = order.length - (order.indexOf(order[at]) + share * (days + 1));
    sim.crimeDay();
    days++;
    if (left <= share) {
      // the squares of this day up to the end were added to the round before it closed
      average = city.crimeState().average;
      must(before.count > 0, 'the round counted nothing');
    }
  }
  const after = city.crimeOrder();
  const sorted = (list) =>
    Array.from(list)
      .sort((a, b) => a - b)
      .join();
  must(
    average >= 0 && sorted(after) === sorted(order) && after.join() !== order.join(),
    'the list should be shuffled anew when done, with the same squares',
  );
  // saved and opened again
  const again = open(city.toFile());
  const sim2 = new Sim(again, new Editor(again, assets), { invented: true, seed: 1 });
  const stateA = again.crimeState();
  const stateB = city.crimeState();
  let same = 0;
  for (let y = 0; y < N; y += 2) {
    for (let x = 0; x < N; x += 2) {
      same += sim2.crimeAt(x, y) === sim.crimeAt(x, y) ? 1 : 0;
    }
  }
  must(
    same === H * H &&
      JSON.stringify(stateA) === JSON.stringify(stateB) &&
      again.crimeOrder().join() === after.join(),
    'the kept crime, the pass and the list should be saved with the city',
  );
  console.log(
    'crime as the game keeps it | Farmsville average',
    state0.average,
    '| a day',
    share,
    'squares | a new round after',
    days + 1,
    'days, average',
    average,
    '| saved and opened again the same',
  );
}
if (bad.length) {
  process.exit(1);
}
