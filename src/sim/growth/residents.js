// The residents by age: who is how old, what each age has learnt and how healthy it is.
//
// The game keeps four tables of one number for each age from 0 to 89 (city/residents.js reads them
// from a saved city) and moves them once a month.  The rules here are the game's own, read from
// SIMRCI.DLL (the month at 0x10024347, a new city's tables at 0x1002532e); docs/systems/RESIDENT-NOTES.md
// has them in full with what is an estimate.  In short:
//
//  - The people by age are shares of the population, whatever its size.  An age older than its
//    life expectancy loses a share of itself each month, and what the city loses that way is spread
//    evenly over every age it has.  In January everybody is a year older and children are born:
//    last year's share of newborns and a little more or less by chance, following a trend.
//  - Education.  Each month an age gains what its schools give: a school teaches ages 6 to 18, a
//    college 19 to 24, a library and a museum 25 and over, each sharing its desks among its ages
//    by their numbers, and a child without a desk learns nothing there.  Children under 15 also
//    learn from their parents (the adults of 20 to 40), nobody under 27 knows less than the game's
//    floor for the age, and from 27 on a share of what was learnt is forgotten each year.
//  - Health.  Each month every age that has people gains what the hospitals give, which is less
//    when there are more patients than beds; with no hospital at work it loses a share instead.
//    Life expectancy is 50 years and up to 39 more by health.
//  - The grades of the schools, colleges and hospitals come from the same gains, and so do strikes:
//    staff paid under the game's floor may walk out while their grade is under a C.
//
// These are methods of Sim (see util/extend.js).

import { AGES } from '../../city/residents.js';
import { mulberry } from '../random.js';
import { OCCUPIED } from '../rules.js';
import { efficiency } from '../services/services.js';

// ----- the game's own figures (constants in SIMRCI.DLL, not in its settings files) -----
// the best education and the education of a new city's adults
const EQ_MOST = 150;
const EQ_ADULT = 85;
// the age at which a new city's people have that, and the age up to which everyone has at least
// their age's part of it
const GROWN = 20;
const FLOOR_AGES = 26;
// the most of their parents' education that children take, and the ages of parents
const PARENTS_MOST = 120;
const PARENTS = [20, 40];
// the ages that work
const WORKING = [20, 65];
// the ages the game counts as of school and of college age, whatever the settings say the
// buildings serve
const SCHOOL_AGES = [6, 18];
const COLLEGE_AGES = [19, 24];
// life expectancy: the least, the most, the most that health adds (reached at 89 / 24 of a year's
// best care for each year added), a newborn's in a new city and the share of it each further age has
const LIFE_LEAST = 50;
const LIFE_MOST = 89;
const LIFE_YEARS = 24 / 89;
const LIFE_NEW = 65;
const LIFE_FALLS = 0.99696726;
// the oldest age that has people in a new city is one under this
const AGES_NEW = 65;
// the share of an age past its life expectancy that is left a month later
const OUTLIVES = 1 / 1.1;
// births: the trend is 0 (more), 1 (fewer) or 2 (neither); a year's change is the trend's figure
// less a chance number from 0 to 1, in thousandths of the people
const TREND_ADDS = [0.75, 0.25, 0.5];
const BIRTH_STEP = 0.001;
// the health care a city with no patients is counted as having
const CARE_IDLE = 1e-5;
// a grade is 4 times the gain over the best gain, less this, to the nearest whole number
const GRADE_OFF = 0.4;
// funding from which strikers go back to work
const STRIKE_ENDS = 100;
// the chances of a strike are counted in 10,000
const STRIKE_UNIT = 10000;

// The buildings that teach or heal, by family.
const CARERS = {
  13010: 'school',
  13873: 'college',
  14130: 'library',
  14140: 'museum',
  13310: 'hospital',
};

// The tables of a new city, as the game fills them.
export function freshResidents(settings) {
  const ages = settings.ages;
  const out = {
    eq: new Float32Array(AGES),
    hq: new Float32Array(AGES),
    share: new Float32Array(AGES),
    life: new Float32Array(AGES),
    trend: 0,
    grades: { school: 0, college: 0, hospital: 0 },
    out: { school: -1, college: -1, health: -1 },
    patients: 0,
    pupils: 0,
    students: 0,
    staff: { school: 0, college: 0, hospital: 0 },
  };
  let sum = 0;
  for (let age = 0; age < AGES; age++) {
    out.eq[age] =
      age <= GROWN ? Math.trunc((age * EQ_ADULT) / GROWN) : settings.eqKeeps * out.eq[age - 1];
    out.life[age] = age ? LIFE_FALLS * out.life[age - 1] : LIFE_NEW;
    out.hq[age] = Math.max(0, ((out.life[age] - LIFE_LEAST) * ages.hq) / LIFE_YEARS);
    out.share[age] = !age ? ages.newborn : age < AGES_NEW ? ages.stays * out.share[age - 1] : 0;
    sum += out.share[age];
  }
  for (let age = 0; age < AGES_NEW; age++) {
    out.share[age] += (1 - sum) / AGES_NEW;
  }
  return out;
}

export const ageing = {
  // The city's residents by age: those its file keeps or, for a city without them, a new city's.
  // `seed` starts the chance numbers of births and strikes.
  startResidents(seed) {
    this.ageRnd = mulberry(seed >>> 0);
    this.ages = this.city.residents || freshResidents(this.serviceSettings);
    this.keepStrikes();
    this.readAges();
  },

  // The city's education and life expectancy as the game shows them: the plain mean of the ages
  // that have people.
  readAges() {
    this.eq = this.ageMean('eq', 0, AGES - 1);
    this.life = this.ageMean('life', 0, AGES - 1);
  },

  // The share of the people who are between two ages, 0 to 1.
  ageShare(first, last) {
    let sum = 0;
    for (let age = Math.max(0, first); age <= Math.min(AGES - 1, last); age++) {
      sum += this.ages.share[age];
    }
    return sum;
  },

  // The mean of a table ('eq', 'hq' or 'life') over the ages between two ages that have people; 0
  // where none has.
  ageMean(table, first, last) {
    const { share } = this.ages;
    let sum = 0;
    let count = 0;
    for (let age = Math.max(0, first); age <= Math.min(AGES - 1, last); age++) {
      if (share[age] > 0) {
        sum += this.ages[table][age];
        count++;
      }
    }
    return count ? sum / count : 0;
  },

  // The people of working age: their share of the population, their education to the nearest whole
  // point (what the game's industry looks at) and their life expectancy.
  workforce() {
    return {
      share: this.ageShare(...WORKING),
      eq: Math.round(this.ageMean('eq', ...WORKING)),
      life: this.ageMean('life', ...WORKING),
    };
  },

  // The residents in bands of five years, for a chart: [{ first, last, share, eq, life }].
  ageBands() {
    const out = [];
    for (let first = 0; first < AGES; first += 5) {
      const last = first + 4;
      out.push({
        first,
        last,
        share: this.ageShare(first, last),
        eq: this.ageMean('eq', first, last),
        life: this.ageMean('life', first, last),
      });
    }
    return out;
  },

  // How well a department's buildings work at its funding, 0 to 1.2.  A strike does not change
  // it: the staff stay on the books (see teaching and care for what a strike does).
  staffed(dept) {
    return efficiency(this.funding[dept], this.serviceSettings) / 100;
  },

  // How many schools, colleges, libraries, museums and hospitals are at work (occupied, with
  // power).
  carers() {
    const have = { school: 0, college: 0, library: 0, museum: 0, hospital: 0 };
    for (const building of this.city.buildings) {
      const name = CARERS[building.fam];
      if (name && (building.st & 255) === OCCUPIED && this.lit(building)) {
        have[name]++;
      }
    }
    return have;
  },

  // The four kinds of building that teach, each with the desks it has for every age and what a
  // month at one of them adds to an education: [{ name, desks, effect }].  A building shares its
  // desks (a library and a museum: the people it serves) among the ages it takes by their numbers.
  // A school's and a college's effect follow the department's funding; on strike the game
  // multiplies it by its EducationStrikeEfficiency of 20, which reads like a mistake for 20 in 100
  // and is kept as the game has it.
  teaching(have) {
    const settings = this.serviceSettings;
    const { share, out } = this.ages;
    const rate = this.staffed('education');
    const strike = settings.strike.education;
    const kinds = [
      ['school', settings.school.holds, rate * (out.school >= 0 ? strike : 1)],
      ['college', settings.college.holds, rate * (out.college >= 0 ? strike : 1)],
      ['library', settings.library.serves, 1],
      ['museum', settings.museum.serves, 1],
    ];
    return kinds.map(([name, room, works]) => {
      const first = settings[name].first;
      const last = Math.min(AGES - 1, settings[name].last);
      const all = this.ageShare(first, last);
      const desks = new Int32Array(AGES);
      for (let age = first; age <= last && all > 0; age++) {
        desks[age] = have[name] * Math.round((room * share[age]) / all);
      }
      return { name, desks, effect: (settings[name].eq / 1000) * works };
    });
  },

  // What a month adds to the education of an age of `people` people, from teaching()'s kinds: each
  // kind's effect, or the part of it there are desks for.
  taught(kinds, age, people) {
    let sum = 0;
    for (const kind of kinds) {
      const desks = kind.desks[age];
      if (people <= desks && desks > 0) {
        sum += kind.effect;
      } else if (people > 0) {
        sum += (kind.effect * desks) / people;
      }
    }
    return sum;
  },

  // A grade, 0 to 4 with 4 the best, from a month's gain against the gain of a year at its best.
  gradeOf(gain, yearly) {
    return Math.max(0, Math.min(4, Math.round((gain * 4) / (yearly / 12) - GRADE_OFF)));
  },

  // The city's pollution as the hospitals count it (0x100247ed): half the sum of the pollution
  // layer's month's air and water averages (its slots +0x78 and +0x7c, advisers.js cityPollution),
  // cut to a whole number.  Worked out once a month and kept.
  sickAir() {
    const month = this.date.y * 12 + this.date.m;
    if (!this.sickly || this.sickly.month !== month) {
      const { air, water } = this.cityPollution();
      this.sickly = { month, figure: Math.trunc((air + water) / 2) };
    }
    return this.sickly.figure;
  },

  // The hospitals: { patients, beds, grade, gain }.  The patients are the settings' share of the
  // people and PollutionFactor more for each point of the city's pollution as sickAir counts it
  // (0x10024808 to 0x10024833: the saved cities' patients within 3.5%, but Madrid's, 9% short).  `gain` is what a month adds to every age's health:
  // a hospital's effect at the department's funding, less where there are more patients than
  // beds, more by the health ordinances in force, and 20 times more on strike (as with the
  // schools).  The grade is from the hospitals alone.
  care(have) {
    const settings = this.serviceSettings;
    const pop = this.stats.pop;
    const dirty = this.sickAir();
    const patients = Math.trunc(pop * (settings.patients + dirty * settings.ages.pollution));
    const beds = have.hospital * settings.hospital.holds;
    const effect = (settings.hospital.hq / 1000) * this.staffed('health');
    let gain = CARE_IDLE;
    if (patients > 0) {
      gain = (effect * beds) / (patients <= beds && beds > 0 ? beds : patients);
    }
    const grade = patients > 0 ? this.gradeOf(gain, settings.ages.hq) : 4;
    if (pop > 0) {
      gain += this.lawHealth();
    }
    if (this.ages.out.health >= 0) {
      gain *= settings.strike.health;
    }
    return { patients, beds, grade, gain };
  },

  // The figures of the schools, colleges and hospitals for the whole city, as the Query window
  // shows them: how many of each are at work, students (of school age), desks, teachers,
  // undergrads (of college age), seats, professors, patients, beds, doctors, and the three grades
  // as the window counts them, 0 an A and 4 an F.  Staff are a building's own at the department's
  // funding, to the nearest whole one; desks and beds do not change with funding.
  folkNow() {
    const settings = this.serviceSettings;
    const have = this.carers();
    const kinds = this.teaching(have);
    const health = this.care(have);
    const pop = this.stats.pop;
    const { share } = this.ages;
    const sums = { school: 0, college: 0 };
    const counts = { school: 0, college: 0 };
    for (let age = 0; age < AGES; age++) {
      if (share[age] <= 0) {
        continue;
      }
      const people = pop * share[age];
      const gain = this.taught(kinds, age, people);
      for (const [name, [first, last]] of [
        ['school', SCHOOL_AGES],
        ['college', COLLEGE_AGES],
      ]) {
        if (age >= first && age <= last) {
          sums[name] += gain;
          counts[name] += Math.round(people);
        }
      }
    }
    const staff = (name, dept) =>
      have[name] * Math.round(settings[name].staff * this.staffed(dept));
    const years = (ages) => ages[1] - ages[0] + 1;
    return {
      have,
      students: counts.school,
      desks: have.school * settings.school.holds,
      teachers: staff('school', 'education'),
      undergrads: counts.college,
      seats: have.college * settings.college.holds,
      professors: staff('college', 'education'),
      patients: health.patients,
      beds: health.beds,
      doctors: staff('hospital', 'health'),
      grades: {
        school: 4 - this.gradeOf(sums.school / years(SCHOOL_AGES), settings.ages.school),
        college: 4 - this.gradeOf(sums.college / years(COLLEGE_AGES), settings.ages.college),
        hospital: 4 - health.grade,
      },
    };
  },

  // Copies the strikes of the schools, colleges and hospitals to the departments' list: education
  // is on strike while the schools or the colleges are.
  keepStrikes() {
    const { out } = this.ages;
    const set = (dept, months) => {
      if (months >= 0) {
        this.strikes[dept] = months;
      } else {
        delete this.strikes[dept];
      }
    };
    set('education', Math.max(out.school, out.college));
    set('health', out.health);
  },

  // A month of one staff's patience (`kind` is school, college or health).  At work, they may
  // walk out while their grade is under the game's least and their department is paid under its
  // floor: the chance in 10,000 is the square of what is missing to the floor.  On strike, they go
  // back after the game's longest strike, when they are paid in full, or when their last building
  // is gone.
  patience(kind, dept, grade, buildings) {
    const settings = this.serviceSettings;
    const { out } = this.ages;
    const paid = this.funding[dept];
    if (out[kind] < 0) {
      const short = settings.floor[dept] - paid;
      if (
        grade < settings.ages.leastGrade[dept] &&
        short > 0 &&
        buildings > 0 &&
        this.ageRnd() * STRIKE_UNIT < short * short
      ) {
        out[kind] = 0;
      }
    } else if (++out[kind] > settings.strikeMost[dept] || paid >= STRIKE_ENDS || !buildings) {
      out[kind] = -1;
    }
  },

  // The funding, in percent, that ends a department's strike: pay in full for the schools, the
  // hospitals, the police and the fire service (the game's rule, here and in police.js), and for
  // the transit crews what they accept.
  backAt(dept) {
    return dept === 'transit' ? this.serviceSettings.floor[dept] : STRIKE_ENDS;
  },

  // A month of the residents (see the top of this file).  `january` makes everybody a year older.
  residentsMonth(january) {
    const settings = this.serviceSettings;
    const tune = settings.ages;
    const ages = this.ages;
    const { eq, hq, share, life } = ages;
    const pop = this.stats.pop;
    const have = this.carers();
    const kinds = this.teaching(have);
    const health = this.care(have);
    const parents =
      Math.min(PARENTS_MOST, Math.round(this.ageMean('eq', ...PARENTS))) / (tune.rebellion * 12);
    const sums = { school: 0, college: 0 };
    ages.pupils = 0;
    ages.students = 0;
    let oldest = -1;
    let all = 0;
    for (let age = AGES - 1; age >= 0; age--) {
      if (share[age] <= 0) {
        share[age] = 0;
        continue;
      }
      if (oldest < 0) {
        oldest = age;
      }
      if (age > life[age]) {
        share[age] *= OUTLIVES;
      }
      if (pop * share[age] < 1) {
        share[age] = 0;
      }
      all += share[age];
      const people = pop * share[age];
      const gain = this.taught(kinds, age, people);
      eq[age] += this.lawSchooling(age) + gain;
      if (age >= SCHOOL_AGES[0] && age <= SCHOOL_AGES[1]) {
        sums.school += gain;
        ages.pupils += Math.round(people);
      }
      if (age >= COLLEGE_AGES[0] && age <= COLLEGE_AGES[1]) {
        sums.college += gain;
        ages.students += Math.round(people);
      }
      if (age < tune.rebellion) {
        eq[age] += parents;
      }
      if (age <= FLOOR_AGES) {
        eq[age] = Math.max(eq[age], (age * EQ_ADULT) / FLOOR_AGES);
      }
      eq[age] = Math.min(EQ_MOST, eq[age]);
      if (health.gain > 0) {
        hq[age] += health.gain;
      } else if (hq[age] > 0) {
        hq[age] *= settings.hqKeeps;
      }
      life[age] = Math.min(LIFE_MOST, (hq[age] / tune.hq) * LIFE_YEARS + LIFE_LEAST);
    }
    ages.patients = health.patients;
    ages.grades = {
      school: this.gradeOf(sums.school / (SCHOOL_AGES[1] - SCHOOL_AGES[0] + 1), tune.school),
      college: this.gradeOf(sums.college / (COLLEGE_AGES[1] - COLLEGE_AGES[0] + 1), tune.college),
      hospital: health.grade,
    };
    const before = JSON.stringify(ages.out);
    this.patience('health', 'health', ages.grades.hospital, have.hospital);
    this.patience('school', 'education', ages.grades.school, have.school);
    this.patience('college', 'education', ages.grades.college, have.college);
    if (january && oldest >= 0) {
      all += this.birthday(oldest);
      oldest = Math.min(AGES - 1, oldest + 1);
    }
    // what the city lost by its dead (or gained by more births) is spread over all its ages
    if (all !== 1 && oldest >= 0) {
      for (let age = 0; age <= oldest; age++) {
        share[age] += (1 - all) / (oldest + 1);
      }
    }
    const staff = (name, dept) =>
      have[name] * Math.round(settings[name].staff * this.staffed(dept));
    ages.staff = {
      school: staff('school', 'education'),
      college: staff('college', 'education'),
      hospital: staff('hospital', 'health'),
    };
    this.city.room = {
      school: have.school * settings.school.holds,
      college: have.college * settings.college.holds,
      hospital: health.beds,
      library: have.library * settings.library.serves,
      museum: have.museum * settings.museum.serves,
    };
    this.keepStrikes();
    this.folk = null;
    this.readAges();
    return before !== JSON.stringify(ages.out);
  },

  // January: every age takes the place of the one above it, with its share of the people, its
  // education (less what an adult forgets in a year) and its life expectancy; health stays with
  // the age.  The age that had no people before starts with no education.  Then the newborn: last
  // year's share with the share lost between two ages put back, moved by the trend and by chance,
  // kept within the settings' least and most; the trend may turn.  `oldest` is the oldest age that
  // had people.  Returns the newborn's share.
  birthday(oldest) {
    const settings = this.serviceSettings;
    const tune = settings.ages;
    const ages = this.ages;
    const { eq, share, life } = ages;
    for (let age = AGES - 1; age > 0; age--) {
      share[age] = share[age - 1];
      if (age <= oldest) {
        eq[age] = age <= FLOOR_AGES ? eq[age - 1] : settings.eqKeeps * eq[age - 1];
        life[age] = life[age - 1];
      } else {
        eq[age] = 0;
        life[age] = 0;
      }
    }
    if (ages.trend >= 0 && ages.trend <= 2) {
      share[0] = share[1] / tune.stays + (TREND_ADDS[ages.trend] - this.ageRnd()) * BIRTH_STEP;
    }
    if (share[0] < tune.newbornLeast) {
      share[0] = tune.newbornLeast;
      ages.trend = 0;
    } else if (share[0] > tune.newbornMost) {
      share[0] = tune.newbornMost;
      ages.trend = 1;
    } else if (this.ageRnd() < tune.trendTurns && ages.trend >= 0) {
      ages.trend = ages.trend <= 1 ? 2 : this.ageRnd() < TREND_ADDS[2] ? 0 : 1;
    }
    life[0] = life[1];
    eq[0] = 0;
    return share[0];
  },
};
