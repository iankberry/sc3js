// Exercises the residents by age without a browser (docs/systems/RESIDENT-NOTES.md).
//  1. The game's files.  Every city and starter town and all scenarios but one keep the four
//     tables; the shares of the ages add up to 1, and a city writes back what it read byte for
//     byte.  A starter town nobody lives in yet keeps a new city's tables, which must be the ones
//     made here from the settings.
//  2. The game's grades.  The grade each city was saved with for its schools, colleges and
//     hospitals must be what the rule gives from the desks, students, beds, patients and staff
//     saved beside it: 39 grades.  The 13 school and college windows of the recorded play-through
//     must show their teachers and their grade.  The patients the game saved are the rule's from
//     the city's pollution, within 3.5% (Madrid 10%).
//  3. A city as the game left it.  London's education, life expectancy, workforce and students
//     are the game's own figures the moment it is opened.
//  4. A month and a year.  The shares still add up to 1; in January every age is a year older, the
//     adults forget the game's share of what they knew and the newborn stay within the settings'
//     limits.  A new age at the top starts with no education.
//  5. Schools.  With a school the children of 6 to 18 learn the school's effect each month, with
//     too few desks only their part of it; children under 15 learn from their parents; nobody is
//     under the game's floor for the age; a library and a museum together about make up for what
//     an adult of average education forgets.
//  6. Hospitals.  With a bed for every patient every age gains the hospital's effect and lives
//     longer; with none health falls by the game's share each month and life expectancy towards
//     50.  Pollution makes patients.
//  7. Strikes.  Staff strike only when paid under 70% with a grade under C; the chance is the
//     square of what is missing; on strike the game multiplies the effect by 20; a strike ends
//     when the department is paid in full or after the longest strike, and is saved with the city.
//  8. What waited for the ages: the ordinances add to the ages they name, clean industry follows
//     the education of the people of working age, a recycling center counts the children up to 4.
// usage: node checks/checkresidents.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { AGES } from '../src/city/residents.js';
import { Editor } from '../src/edit/editor.js';
import { freshResidents } from '../src/sim/growth/residents.js';
import { Sim } from '../src/sim/sim.js';
import { same } from './compare.mjs';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr|sct)$/i);
const near = (a, b, by) => Math.abs(a - b) <= by;
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const start = (f, seed = 7) => {
  const city = open(f);
  const editor = new Editor(city, assets);
  return { city, editor, sim: new Sim(city, editor, { invented: true, seed }) };
};
const named = (name) => files.find((f) => path.basename(f).toLowerCase() === name.toLowerCase());
const total = (table) => table.reduce((sum, v) => sum + v, 0);

// 1. the game's files
{
  let kept = 0;
  let fresh = 0;
  for (const f of files) {
    const city = open(f);
    const name = path.basename(f);
    if (/\.sct$/i.test(f)) {
      must(!city.residents, name + ': a terrain should keep no residents');
      continue;
    }
    if (!city.residents) {
      continue;
    }
    kept++;
    const r = city.residents;
    must(near(total(r.share), 1, 1e-4), name + ': the shares add up to ' + total(r.share));
    must(
      r.eq.every((v) => v >= 0 && v <= 150) && r.life.every((v) => v >= 0 && v <= 89),
      name + ': education within 0 to 150, life expectancy within 0 to 89',
    );
    must(same(city.serialize(), city.raw), name + ': the residents are not written back as read');
    if (/\.st3$/i.test(f)) {
      const made = freshResidents(
        new Sim(city, new Editor(city, assets), { invented: true, seed: 1 }).serviceSettings,
      );
      for (const table of ['eq', 'hq', 'share', 'life']) {
        for (let age = 0; age < AGES; age++) {
          must(
            near(made[table][age], r[table][age], 2e-4 * Math.max(1, Math.abs(r[table][age]))),
            name +
              ": a new city's " +
              table +
              ' at ' +
              age +
              ': ' +
              made[table][age] +
              ' for ' +
              r[table][age],
          );
        }
      }
      fresh++;
    }
  }
  must(
    kept >= 37 && fresh >= 10,
    'residents were found in ' + kept + ' files, new tables in ' + fresh,
  );
  console.log(
    'files with residents by age: ' + kept + '; new tables as the game makes them: ' + fresh,
  );
}

// 2. the grades
{
  let graded = 0;
  const { sim } = start(named('Farmsville.sc3'));
  const tune = sim.serviceSettings;
  for (const f of files.filter((g) => /\.sc3$/i.test(g))) {
    const city = open(f);
    const { view, residentsEnd: end } = city;
    const r = city.residents;
    const figures = end - 12 - 4 * 4 * AGES - 52;
    const [desks, seats, beds] = [30, 34, 38].map((o) => view.getUint32(figures + o, true));
    if (!r.pupils) {
      continue;
    }
    const rule = (room, users, staff, set, effect, yearly) => {
      const rate = room ? staff / ((room / set.holds) * set.staff) : 0;
      return sim.gradeOf((effect / 1000) * rate * (users > room ? room / users : 1), yearly);
    };
    const mine = {
      school: rule(desks, r.pupils, r.staff.school, tune.school, tune.school.eq, tune.ages.school),
      college: rule(
        seats,
        r.students,
        r.staff.college,
        tune.college,
        tune.college.eq,
        tune.ages.college,
      ),
      hospital: rule(
        beds,
        r.patients,
        r.staff.hospital,
        tune.hospital,
        tune.hospital.hq,
        tune.ages.hq,
      ),
    };
    must(
      JSON.stringify(mine) === JSON.stringify(r.grades),
      path.basename(f) +
        ': grades ' +
        JSON.stringify(mine) +
        ' for the saved ' +
        JSON.stringify(r.grades),
    );
    graded += 3;
  }
  must(graded >= 39, 'only ' + graded + ' saved grades were checked');
  console.log('saved grades that follow the rule: ' + graded);
  // the longplay's Query windows (docs/systems/RESIDENT-NOTES.md): [buildings, funding in percent,
  // students, staff on the window, grade on the window (0 is an A)]
  const windows = {
    school: [
      [5, 100, 10593, 500, 0],
      [5, 100, 23067, 500, 2],
      [7, 100, 22705, 700, 1],
      [15, 100, 41600, 1500, 0],
      [19, 120, 56600, 2223, 0],
      [20, 120, 60815, 2340, 0],
      [22, 120, 79056, 2574, 1],
      [25, 120, 89368, 2925, 0],
      [28, 120, 101658, 3276, 1],
      [33, 120, 113968, 3861, 0],
      [37, 120, 112320, 4329, 0],
    ],
    college: [
      [2, 100, 18803, 300, 1],
      [4, 120, 30486, 700, 0],
    ],
  };
  const none = { school: 0, college: 0, library: 0, museum: 0, hospital: 0 };
  for (const what of ['school', 'college']) {
    for (const [count, funding, users, staff, mark] of windows[what]) {
      sim.carers = () => ({ ...none, [what]: count });
      sim.funding.education = funding;
      const used = () => {
        sim.folk = null;
        const folk = sim.people();
        return what === 'school' ? folk.students : folk.undergrads;
      };
      const [first, last] = what === 'school' ? [6, 18] : [19, 24];
      sim.stats.pop = Math.round(users / sim.ageShare(first, last));
      // the count is a sum of whole numbers by age: it cannot be set to the last student
      const counted = used();
      const folk = sim.people();
      must(
        near(counted, users, 20) &&
          (what === 'school' ? folk.teachers : folk.professors) === staff &&
          folk.grades[what] === mark,
        'the longplay window of ' +
          count +
          ' ' +
          what +
          's: ' +
          JSON.stringify([counted, users, staff, mark, folk]),
      );
    }
  }
}

// 2b. the patients the game saved: the people's share and PollutionFactor for each point of half
// the pollution layer's air and water averages
{
  const off = [];
  let cities = 0;
  for (const f of files.filter((g) => /\.sc3$/i.test(g))) {
    const { city, sim } = start(f);
    if (!sim.ready || !city.residents || !city.residents.patients) {
      continue;
    }
    cities++;
    const ours = sim.people().patients;
    const game = city.residents.patients;
    const name = path.basename(f).split(/[,.]/)[0];
    if (Math.abs(ours - game) > game * (name === 'Madrid' ? 0.1 : 0.035)) {
      off.push([name, ours, game]);
    }
  }
  must(
    cities >= 12 && !off.length,
    cities + " cities' patients within 3.5% of the game's (Madrid 10%): " + JSON.stringify(off),
  );
}

// 3. a city as the game left it
{
  const { city, sim } = start(named('London, England.sc3'));
  const work = sim.workforce();
  const folk = sim.people();
  must(
    near(sim.eq, 102.8, 0.1) &&
      near(sim.life, 74.6, 0.1) &&
      work.eq === 113 &&
      near(work.share, 0.674, 0.001),
    "London's education, life expectancy and workforce: " + [sim.eq, sim.life, work.eq, work.share],
  );
  must(
    near(folk.students, city.residents.pupils, 0.02 * folk.students) &&
      folk.teachers === city.residents.staff.school &&
      folk.professors === city.residents.staff.college &&
      near(folk.patients, city.residents.patients, 0.05 * folk.patients) &&
      folk.grades.school === 0 &&
      folk.grades.hospital === 0,
    "London's students, staff, patients and grades: " + JSON.stringify(folk),
  );
}

// a starter town and its people, for the rest
const { city, sim } = start(named('Capitol City.st3'));
const tune = sim.serviceSettings;
const ages = sim.ages;
const month = () => {
  sim.folk = null;
  return sim.residentsMonth(false);
};
// puts an ordinance in force or out of it without the survey that Sim.setOrdinance() makes, which
// would count the town's people again
const pass = (key, on) => {
  sim.laws.get(key).on = on;
  return sim.enacted(key) === on;
};

// 4. a month and a year
{
  sim.stats.pop = 20000;
  const eq30 = ages.eq[30];
  const share5 = ages.share[5];
  const share60 = ages.share[60];
  month();
  must(
    near(total(ages.share), 1, 1e-5),
    'the shares add up to 1 after a month: ' + total(ages.share),
  );
  must(
    near(ages.eq[30], eq30, 1e-6),
    'a month without schools changes no adult: ' + [eq30, ages.eq[30]],
  );
  // a new city's people of 60 are past their life expectancy of 54: a share of them die, and
  // what the city loses is spread over all its ages
  must(
    ages.life[60] < 60 &&
      near(ages.share[60], share60 / 1.1 + (ages.share[5] - share5), 1e-6) &&
      ages.share[5] > share5,
    'the old die a share a month: ' + [share60, ages.share[60], share5, ages.share[5]],
  );
  const before = {
    eq: [...ages.eq],
    share: [...ages.share],
    oldest: ages.share.findLastIndex((v) => v > 0),
  };
  sim.folk = null;
  sim.residentsMonth(true);
  const oldest = ages.share.findLastIndex((v) => v > 0);
  must(
    near(total(ages.share), 1, 1e-5) &&
      near(ages.eq[41], before.eq[40] * tune.eqKeeps, 1e-3) &&
      near(ages.eq[21], before.eq[20], 1e-3) &&
      ages.eq[0] === 0 &&
      ages.share[0] >= tune.ages.newbornLeast - 1e-6 &&
      ages.share[0] <= tune.ages.newbornMost + 1e-6,
    'January: a year older, adults forget, children are born: ' +
      [ages.eq[41], before.eq[40], ages.eq[21], before.eq[20], ages.share[0]],
  );
  must(
    near(ages.share[31] / ages.share[30], before.share[30] / before.share[29], 0.02),
    'January: the shares move up a year',
  );
  // the people past their life expectancy die a share a month, and the oldest age found last
  // January has no education yet
  must(oldest >= before.oldest, 'the oldest age does not get younger: ' + [before.oldest, oldest]);
  for (let n = 0; n < 60; n++) {
    sim.folk = null;
    sim.residentsMonth(n % 12 === 11);
    must(near(total(ages.share), 1, 1e-4), 'the shares add up to 1 in month ' + n);
    must(
      ages.share[0] >= tune.ages.newbornLeast - 1e-6 &&
        ages.share[0] <= tune.ages.newbornMost + 1e-6,
      'the newborn stay within the limits: ' + ages.share[0],
    );
  }
  must(
    ages.share.findLastIndex((v) => v > 0) < 75,
    'without hospitals nobody grows very old: ' + ages.share.findLastIndex((v) => v > 0),
  );
}

// 5. schools
{
  const child = ages.eq[10];
  const young = ages.eq[5];
  const adult = ages.eq[40];
  // what a child learns from its parents in a month: read before the month it is used in
  const fromParents = () => Math.min(120, Math.round(sim.ageMean('eq', 20, 40))) / 180;
  let parents = fromParents();
  month();
  must(
    near(ages.eq[10] - child, parents, 1e-4) && near(ages.eq[40], adult, 1e-6),
    'without a school a child learns from its parents only: ' + [ages.eq[10] - child, parents],
  );
  must(
    ages.eq.every((v, age) => age > 26 || ages.share[age] <= 0 || v >= (age * 85) / 26 - 1e-4),
    'nobody is under the floor for the age: ' + [young, ages.eq[5]],
  );
  sim.carers = () => ({ school: 1, college: 0, library: 0, museum: 0, hospital: 0 });
  sim.folk = null;
  const folk = sim.people();
  must(
    folk.desks === 3000 && folk.teachers === 100 && folk.students > 3500 && folk.grades.school > 0,
    'a school for 20,000 people is too small: ' + JSON.stringify(folk),
  );
  const part = 3000 / folk.students;
  const before = [ages.eq[10], ages.eq[20], ages.eq[40]];
  parents = fromParents();
  month();
  must(
    near(ages.eq[10] - before[0], parents + 0.105 * part, 2e-3) &&
      near(ages.eq[20] - before[1], 0, 1e-6) &&
      near(ages.eq[40], before[2], 1e-6),
    'a crowded school teaches its part: ' + [ages.eq[10] - before[0], parents + 0.105 * part],
  );
  sim.carers = () => ({ school: 3, college: 1, library: 1, museum: 1, hospital: 0 });
  sim.folk = null;
  const all = sim.people();
  const was = [ages.eq[10], ages.eq[20], ages.eq[40]];
  parents = fromParents();
  month();
  must(
    all.grades.school === 0 &&
      all.grades.college === 0 &&
      near(ages.eq[10] - was[0], parents + 0.105, 1e-3) &&
      near(ages.eq[20] - was[1], 0.25, 1e-3) &&
      near(ages.eq[40] - was[2], 0.09 + 0.07, 1e-3),
    'schools, a college, a library and a museum with room for all: ' +
      [ages.eq[10] - was[0], ages.eq[20] - was[1], ages.eq[40] - was[2]],
  );
  // a year of library and museum against a year of forgetting, for an adult at 100
  must(
    near(12 * 0.16, 100 * (1 - tune.eqKeeps), 0.05),
    'a library and a museum make up for forgetting',
  );
  sim.funding.education = 120;
  sim.folk = null;
  must(sim.people().teachers === 3 * 117, 'teachers at 120%: ' + sim.people().teachers);
  const paid = ages.eq[10];
  parents = fromParents();
  month();
  must(
    near(ages.eq[10] - paid, parents + 0.105 * (7 / 6), 2e-3),
    'a school paid 120% teaches a sixth more: ' + (ages.eq[10] - paid),
  );
  sim.funding.education = 100;
}

// 6. hospitals
{
  sim.carers = () => ({ school: 0, college: 0, library: 0, museum: 0, hospital: 0 });
  sim.sickAir = () => 0;
  sim.folk = null;
  const none = sim.people();
  must(
    none.patients === 1000 && none.beds === 0 && none.grades.hospital === 4,
    'patients are 5 in 100 of the people: ' + JSON.stringify(none),
  );
  const hq = ages.hq[30];
  month();
  must(
    near(ages.hq[30], hq * tune.hqKeeps, 1e-3) &&
      near(ages.life[30], 50 + ages.hq[30] / 5.34, 1e-2),
    'without a hospital health falls a share a month: ' + [hq, ages.hq[30], ages.life[30]],
  );
  sim.carers = () => ({ school: 0, college: 0, library: 0, museum: 0, hospital: 1 });
  sim.folk = null;
  const one = sim.people();
  const was = ages.hq[30];
  const life = sim.life;
  month();
  must(
    one.beds === 1500 &&
      one.doctors === 100 &&
      one.grades.hospital === 0 &&
      near(ages.hq[30] - was, 0.12, 1e-4) &&
      sim.life > life,
    'a hospital with a bed for every patient: ' + [ages.hq[30] - was, sim.life, life],
  );
  sim.stats.pop = 60000;
  sim.folk = null;
  const crowded = sim.people();
  const full = ages.hq[30];
  month();
  must(
    crowded.patients === 3000 &&
      crowded.grades.hospital === 2 &&
      near(ages.hq[30] - full, 0.06, 1e-4),
    'twice the patients: half the care and a C: ' +
      [crowded.patients, crowded.grades.hospital, ages.hq[30] - full],
  );
  // PollutionFactor (999 in 100,000,000ths of the people) for each point of the city's pollution
  sim.sickAir = () => 2000;
  sim.folk = null;
  must(
    sim.people().patients === Math.trunc(60000 * (0.05 + 2000 * 999e-8)),
    'pollution makes patients: ' + sim.people().patients,
  );
  sim.sickAir = () => 0;
  sim.stats.pop = 20000;
  // free clinics add their figure to every age's gain
  const plain = ages.hq[30];
  month();
  const gain = ages.hq[30] - plain;
  must(pass('clinics', true), 'free clinics could not be passed');
  const clinic = ages.hq[30];
  month();
  must(
    near(ages.hq[30] - clinic - gain, 0.05, 1e-4),
    'free clinics add 0.05: ' + (ages.hq[30] - clinic - gain),
  );
  pass('clinics', false);
}

// 7. strikes
{
  sim.carers = () => ({ school: 1, college: 0, library: 0, museum: 0, hospital: 1 });
  sim.stats.pop = 60000;
  sim.funding.education = 60;
  sim.ageRnd = () => 0.0101;
  must(
    !month() && !sim.striking('education'),
    'no strike while the chance number is over the chance',
  );
  sim.funding.education = 69;
  sim.ageRnd = () => 0.00011;
  must(
    !month() && !sim.striking('education'),
    'the chance is the square of what is missing: 1 in 10,000 at 69%',
  );
  sim.funding.education = 60;
  sim.ageRnd = () => 0.0099;
  sim.stats.pop = 3000;
  must(!month() && !sim.striking('education'), 'no strike while the grade is a C or better');
  sim.stats.pop = 60000;
  sim.ageRnd = () => 0.0098;
  must(
    month() && sim.striking('education') && ages.out.school === 0 && ages.out.college === -1,
    'the teachers walk out: ' + JSON.stringify(ages.out),
  );
  must(sim.people().teachers === 60, 'the teachers stay on the books: ' + sim.people().teachers);
  const before = ages.eq[10];
  const parents = Math.min(120, Math.round(sim.ageMean('eq', 20, 40))) / 180;
  const part = 3000 / sim.people().students;
  month();
  must(
    near(ages.eq[10] - before, Math.min(150 - before, parents + 20 * 0.105 * 0.6 * part), 2e-2),
    'on strike the game multiplies the effect by 20: ' + (ages.eq[10] - before),
  );
  // the strike is kept in the saved city
  const again = new City(city.toFile());
  must(
    again.residents.out.school === ages.out.school &&
      new Sim(again, new Editor(again, assets), { invented: true, seed: 1 }).striking('education'),
    'a strike is saved with the city: ' + JSON.stringify(again.residents.out),
  );
  for (let n = 0; n < 25; n++) {
    month();
  }
  must(
    sim.striking('education') && ages.out.school === 26,
    'the strike goes on: ' + ages.out.school,
  );
  month();
  must(!sim.striking('education') && ages.out.school === -1, 'and ends after the longest strike');
  sim.ageRnd = () => 0;
  month();
  must(sim.striking('education'), 'still under-paid, they walk out again');
  sim.funding.education = 100;
  month();
  must(!sim.striking('education'), 'paid in full, they are back');
  sim.funding.health = 50;
  month();
  must(sim.striking('health') && ages.out.health === 0, 'the doctors walk out');
  sim.funding.health = 100;
  month();
  must(!sim.striking('health'), 'and are back when paid');
  sim.ageRnd = () => 0.5;
}

// 8. what waited for the ages
{
  must(
    sim.lawSchooling(10) === 0 && sim.lawSchooling(40) === 0 && sim.lawHealth() === 0,
    'no ordinance, nothing added',
  );
  pass('reading', true);
  pass('curfew', true);
  pass('sports', true);
  must(
    near(sim.lawSchooling(10), 0.02 + 0.001 + 0.004, 1e-9) &&
      near(sim.lawSchooling(3), 0.01 + 0.001, 1e-9) &&
      near(sim.lawSchooling(20), 0.01 + 0.001, 1e-9) &&
      near(sim.lawSchooling(40), 0.01, 1e-9),
    'the ordinances add to the ages they name: ' +
      [10, 3, 20, 40].map((age) => sim.lawSchooling(age)),
  );
  sim.carers = () => ({ school: 0, college: 0, library: 0, museum: 0, hospital: 0 });
  const adult = ages.eq[40];
  month();
  must(near(ages.eq[40] - adult, 0.01, 1e-4), 'Pro-Reading teaches an adult 0.01 a month');
  for (const key of ['reading', 'curfew', 'sports']) {
    pass(key, false);
  }
  // clean industry follows the people of working age
  const kept = [...ages.eq];
  const day = sim.day;
  const at = (year, level) => {
    sim.day = dayOf(year, 6, 1);
    ages.eq.fill(150);
    ages.eq.fill(level, 20, 66);
    return sim.industryChances().clean;
  };
  must(
    at(2000, 98) === 20 &&
      at(2000, 85) === 0 &&
      at(2200, 150) === 100 &&
      sim.workforce().eq === 150,
    'clean industry by the education of the people of working age',
  );
  ages.eq.set(kept);
  sim.day = day;
  // milk containers: the children up to 4
  const center = { fam: 12851, st: 1, x: 10, y: 10, w: 3, d: 3 };
  sim.lit = () => true;
  sim.byRoad = () => true;
  sim.vigour = () => 1;
  sim.stats.pop = 50000;
  const jugs = sim.recyclerFigures(center).jugs;
  must(
    near(jugs, 50000 * sim.ageShare(0, 4) * 0.45, 1) && sim.ageShare(0, 4) > 0.05,
    'a recycling center counts the children up to 4: ' + jugs,
  );
}
console.log('checkresidents: all passed');
