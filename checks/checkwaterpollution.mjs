// Exercises polluted water (sim/environment/water-pollution.js) without a browser: what pollutes
// the water, what that does to a pump, and what a water treatment plant takes off.
//  1. The settings: a pump gives nothing at a pollution of 11,000 and a fifth two tiles from the
//     water; a treatment plant takes 60,000 a day; a square's pollution rises by at most 916 at
//     its turn in the pass, once in 30 days, and falls by at most 91.
//  2. The game's own sums.  Every city keeps, for each square of 2 x 2 tiles, the sum of what its
//     sources add to the water and to the air.  The rule read from the game's code (every
//     occupied building adds its amount to its own tiles and less with distance from its walls)
//     gives every square of every file to the unit, the water's and the air's, in all files but
//     Seoul and its scenario (which still hold what is no longer on the map) and one starter town.
//  3. The game's own pumps.  A saved city keeps with each pump how it stands to its water and what
//     it gives today.  The first comes out right for all but one of them.  The second comes out
//     to the unit, from the pollution the file keeps for the pump's square, for every pump of the
//     files whose pumps were last worked out with the pollution they were saved with, and for
//     three in four of all that work.
//  4. The game's own treatment plants.  What each can take in a day is what its file says.  A
//     month's pass over a city with plants cleans within a tenth of what its plants took in the
//     month before it was saved, and fills the plants in the city's order.  In cities without
//     plants or ordinances the pass leaves most squares where the game had them.
//  5. In a town.  A coal plant put beside Farmsville's pumps fouls their water turn by turn,
//     never faster than the game allows; the pumps give less, by the game's arithmetic, and the
//     Query window says so.  A treatment plant with power and pipes takes its 1,800,000 a month,
//     shared over the whole city; four of them take everything, the water clears slowly and the
//     pumps recover.  The city reads back from its file with the same water.
//  6. An ordinance against water pollution takes its percentage off what the city makes.
//  7. The air in the game's cities (sim/environment/air-pollution.js).  Each file keeps the air of
//     every square, which the game moves each month toward a quarter of what its sources, the
//     ordinances and the traffic on its roads make there.  Worked out from the city as it was
//     saved, that target is within a month's step of the saved air in 99 squares of 100, and is the
//     saved air itself in seven of ten (the rest are squares whose sources or traffic changed after
//     the month's pass).
//  8. The air in a town: a coal plant fouls the air round it month by month, never by more than
//     an eighth of MaxAirPolluteForUI a month, and the smog ordinance takes a quarter of its
//     figure off the air the traffic makes.
//  9. The pass's day (sim/environment/pollution-pass.js).  The game takes a thirtieth of the map's
//     squares each day from a shuffled list, so every square has its turn once in 30 days; then it
//     shuffles anew.  A round taken square by square is the whole map's pass.
// 10. The water's colour (render/look.js FOUL_WATER).  In Liverpool the water round the docks,
//     whose squares the file keeps at 2,000 or more, is drawn half-way to PALBASIC's brown; the
//     same water clean is drawn plain; a square at 1,999 is clean and at 2,000 polluted.  In the
//     underground view the ground under the water is bluer than dry ground: its rows are the
//     bluish half of PALUNDER, the dry ground's the brown half.
// usage: node checks/checkwaterpollution.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { queryAt } from '../src/query/query.js';
import { airTarget } from '../src/sim/environment/air-pollution.js';
import { Sim } from '../src/sim/sim.js';
import {
  DESALINATION,
  PUMP,
  TREATMENT,
  WATER_TOWER,
  pollutionSums,
  standsToWater,
} from '../src/sim/environment/water-pollution.js';
import { Scene } from '../src/render/scene.js';
import { Surface } from '../src/render/surface.js';
import { FOUL_WATER } from '../src/render/look.js';
import { same } from './compare.mjs';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const start = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  return { city, editor, sim: new Sim(city, editor, { invented: true, seed: 7 }) };
};
const pick = (word) => files.find((p) => path.basename(p).startsWith(word));
const nameOf = (f) => path.basename(f).replace(/\.\w+$/, '');

// the figures a saved city keeps with a pump (what it gives when new and today, its kind, how it
// stands to its water) and with a treatment plant (a day's capacity, last month's total)
const PUMP_GIVES = 0x8351fdf3;
const PUMP_KIND = 0x8351fdf4;
const PUMP_WATER = 0x8351fdf5;
const TREATS_TODAY = 0x0351d624;
const TREATED_LAST = 0x0351d626;

// The game's sums of pollution sources for a city: { water(sx, sy), air(sx, sy) } for the square
// of 2 x 2 tiles at (sx, sy).  They follow the garbage in the pollution layer (checktrees.mjs).
const savedSums = (city) => {
  const N = city.N;
  const across = N / 2;
  const at = city.garbageAt + 2 * N * N + 1029 + (N * N) / 2;
  const read = (plane) => (sx, sy) =>
    city.view.getInt32(at + plane * N * N + 4 * ((across - 1 - sx) * across + sy), true);
  return { water: read(0), air: read(1) };
};

// ----- 1. the settings -----
{
  const { sim } = start(pick('Farmsville'));
  const tuning = sim.tuning;
  must(tuning.foulMost === 11000, 'a pump gives nothing at ' + tuning.foulMost);
  must(tuning.water.far === 20, 'two tiles from the water a pump gives ' + tuning.water.far + '%');
  must(tuning.holds.treats === 60000, 'a treatment plant takes ' + tuning.holds.treats);
  must(
    tuning.span.get(PUMP).life === 1320 && tuning.span.get(PUMP).decline === 660,
    "a pump's life",
  );
  must(
    tuning.span.get(TREATMENT).life === 840 && tuning.span.get(TREATMENT).decline === 768,
    "a treatment plant's life",
  );
  must(tuning.foul.get(12111).join() === '3000,12', 'a coal plant and the water');
  must(sim.ordSettings.foul.corps === 7 && sim.ordSettings.foul.lawns === 8, 'the ordinances');
  console.log(
    '1. settings: a pump gives nothing at 11,000 and 20% two tiles from the water, a treatment' +
      ' plant takes 60,000 a day: ok',
  );
}

// ----- 2. the game's own sums -----
{
  const off = [];
  let squares = 0;
  let exact = 0;
  for (const f of files) {
    const { city, sim } = start(f);
    const N = city.N;
    const half = N / 2;
    const saved = savedSums(city);
    const floraAt = (x, y) => city.floraAt(x, y);
    const parents = sim.auraSettings.parents;
    const water = pollutionSums(N, city.buildings, floraAt, sim.tuning.foul, parents);
    const air = pollutionSums(N, city.buildings, floraAt, sim.tuning.air, parents);
    let wrong = 0;
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        const k = sy * half + sx;
        wrong += water[k] !== saved.water(sx, sy) || air[k] !== saved.air(sx, sy) ? 1 : 0;
      }
    }
    squares += half * half;
    if (wrong) {
      off.push(nameOf(f) + ' ' + wrong);
    } else {
      exact++;
    }
  }
  must(
    off.length === 3 && off.every((name) => /^(Seoul|Transitville)/.test(name)),
    'sums that differ from the saved ones: ' + off.join(', '),
  );
  console.log(
    '2. saved sums: the water and the air of every square to the unit in ' +
      exact +
      ' of ' +
      files.length +
      ' files (' +
      squares +
      ' squares in all); not in ' +
      off.join(', ') +
      ': ok',
  );
}

// ----- 3. the game's own pumps -----
{
  let pumps = 0;
  let stands = 0;
  let standsRight = 0;
  let working = 0;
  let exact = 0;
  const toTheUnit = [];
  for (const f of files) {
    const { city, editor, sim } = start(f);
    let here = 0;
    let hereExact = 0;
    for (const building of city.buildings) {
      if (!building.props || !building.props.has(PUMP_GIVES)) {
        continue;
      }
      pumps++;
      const kind = building.props.get(PUMP_KIND) >>> 16;
      must(
        kind === { [PUMP]: 3, [WATER_TOWER]: 2, [DESALINATION]: 5 }[building.fam],
        'a water building of kind ' + kind,
      );
      if (building.fam !== WATER_TOWER) {
        stands++;
        const by = standsToWater(
          city,
          editor,
          building.fam,
          building.x,
          building.y,
          building.w || 1,
          building.d || 1,
        );
        standsRight += by === building.props.get(PUMP_WATER) ? 1 : 0;
      }
      // what the game saved it as giving, where it was giving anything
      const gave = building.props.get(PUMP_GIVES) >>> 16;
      if (gave > 0) {
        here++;
        hereExact += sim.waterGiven(building) === gave ? 1 : 0;
      }
    }
    working += here;
    exact += hereExact;
    if (here && here === hereExact) {
      toTheUnit.push(nameOf(f));
    }
  }
  must(pumps > 2100 && stands > 1850, 'only ' + pumps + ' pumps in the files');
  must(standsRight >= stands - 1, 'how a pump stands to its water: ' + standsRight + '/' + stands);
  for (const name of [
    'Europolis',
    'London, England',
    'Madison, WI',
    'Seoul, Korea',
    'Farmsville',
  ]) {
    must(toTheUnit.includes(name), name + "'s pumps do not give what the game saved");
  }
  must(exact > 0.75 * working, 'pumps to the unit: ' + exact + ' of ' + working);
  console.log(
    '3. saved pumps: ' +
      standsRight +
      ' of ' +
      stands +
      ' stand to their water as the game has it; ' +
      exact +
      ' of the ' +
      working +
      ' that work give what the game saved, to the unit (every pump of ' +
      toTheUnit.length +
      ' files): ok',
  );
}

// ----- 4. the game's own treatment plants -----
{
  let plants = 0;
  let worn = 0;
  const months = [];
  const steady = [];
  for (const f of files) {
    const { city, sim } = start(f);
    const N = city.N;
    const half = N / 2;
    const own = city.buildings.filter((building) => building.fam === TREATMENT);
    let tookBefore = 0;
    for (const plant of own) {
      plants++;
      // (Berlin's one worn plant is saved a month older than its date makes it, as its pumps are)
      const saved = plant.props.get(TREATS_TODAY);
      must(
        sim.treatsToday(plant) === saved ||
          (saved < 60000 && Math.abs(sim.treatsToday(plant) - saved) <= 834),
        nameOf(f) + ': a plant takes ' + sim.treatsToday(plant) + ' a day, in the file ' + saved,
      );
      worn += saved > 0 && saved < 60000 ? 1 : 0;
      tookBefore += plant.props.get(TREATED_LAST);
    }
    const before = new Uint16Array(half * half);
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        before[sy * half + sx] = city.pollutionWord(sx, sy) & 0x7fff;
      }
    }
    const month = sim.foulMonth();
    let stayed = 0;
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        const now = city.pollutionWord(sx, sy) & 0x7fff;
        const was = before[sy * half + sx];
        stayed += now === was ? 1 : 0;
        must(now - was <= 916 && was - now <= 91, 'a square went from ' + was + ' to ' + now);
        must(sim.foulAt(sx * 2 + 1, sy * 2 + 1) === now, 'foulAt');
      }
    }
    if (own.length) {
      // the plants are filled in the city's order: full ones, at most one part full, empty ones
      const took = own.map((plant) => plant.props.get(TREATED_LAST));
      const room = own.map((plant) => sim.treatsToday(plant) * 30);
      let total = 0;
      let partly = false;
      took.forEach((amount, i) => {
        must(amount <= room[i] && (!partly || amount === 0), 'plants filled out of order');
        partly = partly || amount < room[i];
        total += amount;
      });
      must(total === month.cleaned && month.cleaned <= month.room, 'what the plants took');
      must(
        Math.abs(month.cleaned - tookBefore) <= 0.1 * tookBefore,
        nameOf(f) + ': the plants took ' + month.cleaned + ', in the file ' + tookBefore,
      );
      months.push(nameOf(f) + ' ' + month.cleaned + ' (' + tookBefore + ')');
    } else if (!['corps', 'polluterFee', 'lawns'].some((key) => sim.enacted(key))) {
      steady.push([nameOf(f), stayed / (half * half)]);
    }
  }
  must(
    plants === 92 && worn === 2 && months.length === 8,
    plants + ' plants in ' + months.length + ' files',
  );
  const madison = steady.find(([name]) => name === 'Madison, WI');
  must(madison && madison[1] > 0.85, 'Madison after a month: ' + (madison && madison[1]));
  console.log(
    '4. saved treatment plants: ' +
      plants +
      " take what their files say; a month's cleaning against the month in the file: " +
      months.join(', ') +
      '; in Madison ' +
      Math.round(100 * madison[1]) +
      '% of the squares stay where the game had them: ok',
  );
}

// ----- 5. in a town -----
{
  const { city, editor, sim } = start(pick('Farmsville'));
  editor.free = true;
  const item = (fam) => editor.catalogue().find((entry) => entry.fam === fam);
  const pumps = city.buildings.filter((building) => building.fam === PUMP);
  const pump = pumps[0];
  must(pumps.length === 5 && sim.output.get(pump) === 1500, "Farmsville's pumps");
  must(sim.foulAt(pump.x, pump.y) === 0, 'the water under the pumps is not clean');
  const find = (q, id) => q.rows.filter((r) => r.id === id).pop();
  const said = find(queryAt(sim, pump.x, pump.y), 0x60).value;
  // the nearest place to the pumps where a building of this kind can stand
  const place = (fam, far) => {
    const entry = item(fam);
    for (let r = 2; r < far; r++) {
      for (let y = pump.y - r; y <= pump.y + r; y++) {
        for (let x = pump.x - r; x <= pump.x + r; x++) {
          if (
            Math.max(Math.abs(x - pump.x), Math.abs(y - pump.y)) === r &&
            editor.inside(x, y) &&
            editor.build(entry, x, y) === null
          ) {
            return city.buildings[city.buildings.length - 1];
          }
        }
      }
    }
    return null;
  };
  const coal = place(12111, 12);
  must(coal, 'no room for a coal plant by the pumps');
  // day by day until the month has turned `count` times
  const months = (count) => {
    for (let turned = 0; turned < count;) {
      turned += sim.step().month ? 1 : 0;
    }
  };
  // day by day: the square under the pump has its turn once in 30 days, on a day of the pass's
  // choosing, and rises by at most 916 at it; the pumps follow as each month turns
  let last = 0;
  const rises = [];
  let days = 0;
  for (; rises.length < 4 && days < 200; days++) {
    const turned = sim.step().month;
    const foul = sim.foulAt(pump.x, pump.y);
    if (foul !== last) {
      must(foul - last <= 916 && foul > last, 'the water went from ' + last + ' to ' + foul);
      rises.push(foul);
      last = foul;
    }
    if (turned) {
      for (const each of pumps) {
        const under = sim.foulAt(each.x, each.y);
        must(
          sim.output.get(each) === Math.trunc(((11000 - under) * 1500) / 11000),
          'a pump over water at ' + under + ' gives ' + sim.output.get(each),
        );
      }
    }
  }
  // four turns in four rounds of 30 days (and the few days the new sources take to be counted)
  must(
    rises[0] === 916 && rises[1] === 1832 && rises[3] > rises[2] && days <= 4 * 30 + 8,
    'the rise: ' + rises + ' in ' + days + ' days',
  );
  months(1);
  const fouled = sim.output.get(pump);
  const saidFouled = find(queryAt(sim, pump.x, pump.y), 0x60).value;
  must(fouled < 1200 && saidFouled !== said, 'the pump still gives ' + fouled);
  // one treatment plant, with power and pipes: it takes all it can, a share of every square's
  const made = sim.foul.made;
  const plants = [place(TREATMENT, 14)];
  must(plants[0], 'no room for a treatment plant');
  sim.survey();
  must(
    sim.treatsToday(plants[0]) === 60000,
    'the plant has ' +
      (sim.lit(plants[0]) ? '' : 'no power ') +
      (sim.piped(plants[0]) ? '' : 'no pipes'),
  );
  must(sim.foul.cleaned === 0 && made > 1800000, 'the city makes ' + made);
  months(2);
  const figures = sim.treatmentFigures(plants[0]);
  must(sim.foul.cleaned === 1800000 && sim.foul.room === 1800000, 'cleaned ' + sim.foul.cleaned);
  must(figures.capacity === 60000 && figures.usage === 60000, 'the plant: ' + figures.usage);
  const q = queryAt(sim, plants[0].x, plants[0].y);
  must(
    /60,000/.test(find(q, 0x5e).value) && /60,000/.test(find(q, 0x58).value),
    "the plant's Query rows: " + find(q, 0x58).value,
  );
  // four take everything: the water clears, by at most 91 a turn, and the pumps recover
  for (let k = 0; k < 3; k++) {
    plants.push(place(TREATMENT, 16));
    must(plants[k + 1], 'no room for treatment plant ' + (k + 2));
  }
  months(2);
  // (the town builds on after the month's pass, so the sum taken now is a little off the pass's)
  must(
    sim.foul.room === 7200000 &&
      Math.abs(sim.foul.cleaned - sim.foul.made - underNothing(sim)) < 0.01 * sim.foul.made,
    'four plants cleaned ' + sim.foul.cleaned + ' of ' + sim.foul.made,
  );
  // (a fall of 91 at each of the square's turns, five to seven of them in six months)
  const top = sim.foulAt(pump.x, pump.y);
  months(6);
  const cleared = sim.foulAt(pump.x, pump.y);
  must(
    (top - cleared) % 91 === 0 && top - cleared >= 5 * 91 && top - cleared <= 7 * 91,
    'the water fell from ' + top + ' to ' + cleared,
  );
  must(sim.output.get(pump) > fouled, 'the pump did not recover: ' + sim.output.get(pump));
  // saved and read back
  const again = new City(city.toFile());
  assets.use(again.sets);
  must(same(again.serialize(), again.raw), 'the town reads back differently');
  for (const each of pumps) {
    must(
      (again.pollutionWord(each.x >> 1, each.y >> 1) & 0x7fff) === sim.foulAt(each.x, each.y),
      'the water was not saved',
    );
  }
  const reread = new Sim(again, new Editor(again, assets), { invented: true, seed: 7 });
  must(
    reread.stats.water.made === sim.stats.water.made,
    'the saved town makes ' + reread.stats.water.made + ' of ' + sim.stats.water.made,
  );
  console.log(
    '5. Farmsville: a coal plant by the pumps takes their water to ' +
      rises.join(', ') +
      ' in four months and a pump from 1,500 to ' +
      fouled +
      ' ("' +
      said +
      '" to "' +
      saidFouled +
      '"); one treatment plant takes 1,800,000 of ' +
      made +
      ' a month, four take all; six months on the water is at ' +
      cleared +
      ' and the pump gives ' +
      sim.output.get(pump) +
      '; saved and read back: ok',
  );
}

// How far below nothing the trees keep the squares that are below it, summed.  Those squares are
// counted in what the city makes and have nothing to clean, so when everything is cleaned the two
// differ by this.
function underNothing(sim) {
  const { city, N } = sim;
  const sums = pollutionSums(
    N,
    city.buildings,
    (x, y) => city.floraAt(x, y),
    sim.tuning.foul,
    sim.auraSettings.parents,
  );
  let below = 0;
  for (let sy = 0; sy < N / 2; sy++) {
    for (let sx = 0; sx < N / 2; sx++) {
      let water = sums[(sy * N) / 2 + sx];
      for (let k = 0; k < 4; k++) {
        const lying = city.garbageWord(sx * 2 + (k & 1), sy * 2 + (k >> 1)) & 0x7fff;
        water += Math.floor((lying * 8) / 0x7fff);
      }
      below -= Math.min(0, water);
    }
  }
  return below;
}

// ----- 6. the ordinances -----
{
  const { sim } = start(pick('Farmsville'));
  const plain = sim.foulMonth(false).made;
  for (const law of sim.laws.values()) {
    law.offered = true;
  }
  const withLaw = (key) => {
    must(sim.setOrdinance(key, true), key + ' could not be passed');
    const made = sim.foulMonth(false).made;
    must(sim.setOrdinance(key, false), key + ' could not be repealed');
    return made / plain;
  };
  const shares = ['corps', 'polluterFee', 'lawns'].map(withLaw);
  must(
    Math.abs(shares[0] - 0.93) < 0.002 &&
      Math.abs(shares[1] - 0.9) < 0.002 &&
      Math.abs(shares[2] - 0.92) < 0.002,
    'the ordinances leave ' + shares,
  );
  for (const key of ['corps', 'polluterFee', 'lawns']) {
    sim.setOrdinance(key, true);
  }
  const all = sim.foulMonth(false).made / plain;
  must(Math.abs(all - 0.93 * 0.9 * 0.92) < 0.002, 'all three leave ' + all);
  console.log(
    '6. ordinances: the Conservation Corps, the polluter fee and the lawn chemical ban leave ' +
      shares.map((share) => Math.round(100 * share) + '%').join(', ') +
      ' of the water pollution the city makes, all three ' +
      Math.round(100 * all) +
      '%: ok',
  );
}
// ----- 7. the air in the game's cities -----
{
  let squares = 0;
  let exact = 0;
  let near = 0;
  let cities = 0;
  for (const f of files) {
    const { city, sim } = start(f);
    if (city.pollutionAt < 0) {
      continue;
    }
    cities++;
    const half = city.N >> 1;
    const made = sim.airMade();
    const step = sim.tuning.airMost >> 3;
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        const target = airTarget(made[sy * half + sx]);
        const saved = sim.airAt(sx * 2, sy * 2);
        squares++;
        exact += saved === target ? 1 : 0;
        near += Math.abs(saved - target) <= step ? 1 : 0;
      }
    }
  }
  must(
    cities >= 30 && near >= squares * 0.985 && exact >= squares * 0.7,
    'the air the game saved is not where the rule heads: ' +
      [cities, squares, near, exact].join(', '),
  );
  console.log(
    "7. the air in the game's cities: of " +
      squares +
      ' squares in ' +
      cities +
      ' files, ' +
      ((100 * near) / squares).toFixed(2) +
      '% within a month of where the rule heads and ' +
      ((100 * exact) / squares).toFixed(1) +
      '% there: ok',
  );
}

// ----- 8. the air in a town -----
{
  const { city, editor, sim } = start(pick('Farmsville'));
  const plant = editor.catalogue().find((i) => i.fam === 12111);
  must(plant, 'no coal plant in the catalogue');
  const N = city.N;
  let at = null;
  for (let y = 4; y < N - 8 && !at; y++) {
    for (let x = 4; x < N - 8 && !at; x++) {
      if (!editor.whyNotBuild(plant, x, y) && !editor.build(plant, x, y)) {
        at = [x + 2, y + 2];
      }
    }
  }
  must(at, 'nowhere to put a coal plant');
  const step = sim.tuning.airMost >> 3;
  const before = sim.airAt(at[0], at[1]);
  let last = before;
  let most = 0;
  for (let month = 0; month < 4; month++) {
    const words = Array.from({ length: (N >> 1) ** 2 }, (_, k) =>
      sim.airAt((k % (N >> 1)) * 2, ((k / (N >> 1)) | 0) * 2),
    );
    sim.airMonth();
    for (let k = 0; k < words.length; k++) {
      most = Math.max(
        most,
        Math.abs(sim.airAt((k % (N >> 1)) * 2, ((k / (N >> 1)) | 0) * 2) - words[k]),
      );
    }
    const now = sim.airAt(at[0], at[1]);
    must(now >= last, 'the air by the plant fell: ' + last + ' to ' + now);
    last = now;
  }
  must(last > before + step && most <= step, 'the air by a coal plant: ' + [before, last, most]);
  // the smog ordinance on a busy square
  const flags = sim.network().flags;
  const half = N >> 1;
  let busy = null;
  for (let k = 0; k < half * half && !busy; k++) {
    const sx = k % half;
    const sy = (k / half) | 0;
    if (sim.airTraffic(flags, sx * 2, sy * 2) > 40) {
      busy = [sx, sy];
    }
  }
  must(busy, 'no road with traffic in Farmsville');
  const laws = { cleanAir: 0, polluterFee: 0, leaves: 0, gas: 0, smog: 0 };
  const plain = sim.squareAir(busy[0], busy[1], 0, laws, flags);
  const smog = sim.squareAir(busy[0], busy[1], 0, { ...laws, smog: 10 }, flags);
  must(
    plain > 0 && Math.abs(smog - plain * 0.975) <= 4,
    'the smog ordinance leaves ' + smog + ' of ' + plain,
  );
  console.log(
    '8. in a town: a coal plant takes the air beside it from ' +
      before +
      ' to ' +
      last +
      ' in four months, no square moving more than ' +
      most +
      ' a month; the smog ordinance leaves ' +
      smog +
      ' of ' +
      plain +
      ' from the traffic: ok',
  );
}

// ----- 9. the pass's day: a thirtieth of the squares, each once in a round -----
{
  const { city, sim } = start(pick('Farmsville'));
  const N = city.N;
  const half = N >> 1;
  const share = sim.pollutionShare();
  must(share === Math.trunc((N * N) / 120), 'the squares of a day: ' + share);
  // a day moves the squares whose turn it is and no other
  const before = [];
  for (let k = 0; k < half * half; k++) {
    before.push(city.pollutionWord(k % half, (k / half) | 0));
  }
  sim.pollutionDay();
  const order = sim.dirt.order;
  must(
    order.length === half * half &&
      new Set(order).size === order.length &&
      sim.dirt.at === share &&
      order.some((k, i) => k !== i),
    'the list is not every square once, shuffled',
  );
  const turn = new Set(order.subarray(0, share));
  for (let k = 0; k < half * half; k++) {
    must(
      turn.has(k) || city.pollutionWord(k % half, (k / half) | 0) === before[k],
      'a square moved out of its turn',
    );
  }
  // a round takes the list's length over a day's share, in days; the day it ends a new shuffle
  // begins
  const first = order.slice();
  let days = 1;
  for (let at = sim.dirt.at; days < 40; days++) {
    sim.pollutionDay();
    if (sim.dirt.at < at) {
      days++;
      break;
    }
    at = sim.dirt.at;
  }
  must(days === Math.ceil(order.length / share), 'a round took ' + days + ' days');
  must(
    sim.dirt.order.some((k, i) => k !== first[i]) && new Set(sim.dirt.order).size === order.length,
    'no new list after a round',
  );
  // one whole round from a clean start is the whole map's pass at once: every square has had
  // its turn exactly once
  const a = start(pick('Farmsville'));
  const b = start(pick('Farmsville'));
  a.sim.foulMonth();
  a.sim.airMonth();
  // (the same laws, sums and traffic all through: no day of the town in between)
  for (let k = 0; k < order.length; k++) {
    b.sim.dirt.at = 0;
    b.sim.dirt.order = Uint32Array.of(k);
    const dirt = b.sim.dirt;
    b.sim.foulSquare(k % half, (k / half) | 0, dirt.water);
    const air = b.sim.squareAir(
      k % half,
      (k / half) | 0,
      (dirt.air ||= b.sim.airSums())[k],
      b.sim.airLaws(),
      b.sim.network().flags,
    );
    b.sim.airSquare(k % half, (k / half) | 0, air);
  }
  let differ = 0;
  for (let k = 0; k < half * half; k++) {
    if (
      a.city.pollutionWord(k % half, (k / half) | 0) !==
      b.city.pollutionWord(k % half, (k / half) | 0)
    ) {
      differ++;
    }
  }
  // (the water's last unit depends on the square before it, so the order shows in a few squares)
  must(differ < 0.01 * half * half, 'a round square by square differs in ' + differ + ' squares');
  console.log(
    "9. the pass's day: " +
      share +
      ' squares of ' +
      order.length +
      ' a day from a shuffled list, a round in ' +
      days +
      ' days, then a new list; a round square by square is the whole pass but for ' +
      differ +
      ' squares: ok',
  );
}
// ----- 10. the water's colour -----
{
  const city = new City(new Uint8Array(fs.readFileSync(pick('Liverpool'))));
  assets.use(city.sets);
  const N = city.N;
  const half = N >> 1;
  const wet = (x, y) =>
    [0, 1].every((i) =>
      [0, 1].every((j) => city.waterAt(x + i, y + j) > city.landAt(x + i, y + j)),
    );
  // a tile of open water, with water all round, whose square and the squares of the corners'
  // tiles are polluted
  const foulSquare = (x, y) => (city.pollutionWord(x >> 1, y >> 1) & 0x7fff) >= 2000;
  let spot = null;
  for (let y = 2; y < N - 2 && !spot; y++) {
    for (let x = 2; x < N - 2 && !spot; x++) {
      let ok = true;
      for (let j = -1; j <= 1 && ok; j++) {
        for (let i = -1; i <= 1 && ok; i++) {
          ok = wet(x + i, y + j) && foulSquare(x + i, y + j);
        }
      }
      if (ok) {
        spot = [x, y];
      }
    }
  }
  must(spot, 'no open polluted water in Liverpool');
  // the middle of a tile at the face of its water, or of its ground when dry (the view unturned)
  const look = (scene, [x, y]) => {
    const h = Math.max(city.waterAt(x, y), city.landAt(x, y));
    const sx = scene.screenX(x + 0.5, y + 0.5);
    const sy = scene.screenY(x + 0.5, y + 0.5, scene.options.underground ? city.landAt(x, y) : h);
    const surf = new Surface(15, 7, Math.round(sx) - 7, Math.round(sy) - 3);
    scene.render(surf);
    return Array.from(surf.px, (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255]);
  };
  const mean = (px) =>
    [0, 1, 2].map((i) => Math.round(px.reduce((t, c) => t + c[i], 0) / px.length));
  // how many pixels are drawn half-way from the clean picture's to the brown (a thing standing on
  // the water, a buoy say, is drawn the same in both and is left out)
  const brown = assets.palettes.palbasic.rgb.slice(3 * FOUL_WATER, 3 * FOUL_WATER + 3);
  const halfWay = (got, clean) => {
    let n = 0;
    let other = 0;
    got.forEach((c, k) => {
      const want = clean[k].map((v, i) => (v + brown[i]) >> 1);
      if (Math.max(...c.map((v, i) => Math.abs(v - want[i]))) <= 1) {
        n++;
      } else if (!same(c, clean[k])) {
        other++;
      }
    });
    return { n, other, of: got.length };
  };
  const fouled = look(new Scene(city, assets, 3, 0, { grid: false }), spot);
  const kept = [];
  for (let sx = 0; sx < half; sx++) {
    for (let sy = 0; sy < half; sy++) {
      kept.push(city.pollutionWord(sx, sy));
      city.setPollutionWord(sx, sy, city.pollutionWord(sx, sy) & ~0x7fff);
    }
  }
  const clean = look(new Scene(city, assets, 3, 0, { grid: false }), spot);
  const blended = halfWay(fouled, clean);
  must(
    blended.n > 0.8 * blended.of && blended.other === 0 && mean(clean)[2] > mean(clean)[0] + 40,
    'polluted water: ' + JSON.stringify(blended) + ', clean ' + mean(clean),
  );
  // the threshold: the squares round the spot at 1,999, then 2,000
  const setAround = (n) => {
    for (let j = -2; j <= 2; j++) {
      for (let i = -2; i <= 2; i++) {
        const sx = (spot[0] + i) >> 1;
        const sy = (spot[1] + j) >> 1;
        city.setPollutionWord(sx, sy, (city.pollutionWord(sx, sy) & ~0x7fff) | n);
      }
    }
  };
  setAround(1999);
  const under = look(new Scene(city, assets, 3, 0, { grid: false }), spot);
  setAround(2000);
  const at = look(new Scene(city, assets, 3, 0, { grid: false }), spot);
  const atBlend = halfWay(at, clean);
  must(
    under.every((c, k) => same(c, clean[k])) && atBlend.n === blended.n && atBlend.other === 0,
    'at 1,999 and 2,000: ' + JSON.stringify(atBlend),
  );
  for (let sx = 0, k = 0; sx < half; sx++) {
    for (let sy = 0; sy < half; sy++, k++) {
      city.setPollutionWord(sx, sy, kept[k]);
    }
  }
  // underground: bluish under the water, brown under dry bare ground
  const deep = new Scene(city, assets, 3, 0, { grid: false, underground: true });
  const editor = new Editor(city, assets);
  let dry = null;
  for (let y = 2; y < N - 2 && !dry; y++) {
    for (let x = 2; x < N - 2 && !dry; x++) {
      let ok = true;
      for (let j = -2; j <= 2 && ok; j++) {
        for (let i = -2; i <= 2 && ok; i++) {
          ok =
            !editor.buildingAt(x + i, y + j) &&
            !editor.pieceAt(x + i, y + j) &&
            !city.zoneAt(x + i, y + j) &&
            city.waterAt(x + i, y + j) <= city.landAt(x + i, y + j) - 1;
        }
      }
      if (ok) {
        dry = [x, y];
      }
    }
  }
  const below = mean(look(deep, spot));
  const soil = mean(look(deep, dry));
  must(
    below[2] - below[0] > soil[2] - soil[0] + 10 && soil[0] > soil[2] + 10,
    'underground: under the water ' + below + ', dry ' + soil,
  );
  console.log(
    `10. the water: ${blended.n} of ${blended.of} pixels half-way to the brown (${mean(fouled)}, clean ${mean(clean)}); ` +
      `clean at 1,999, polluted at 2,000; underground under the water ${below}, dry ${soil}: ok`,
  );
}
console.log('checkwaterpollution: all ok');
