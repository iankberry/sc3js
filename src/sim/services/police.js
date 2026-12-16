// SimCity 3000 Unlimited - arrests and jails, the police and fire strikes, and the figures the
// Query window gives for a police station, a jail, a fire station, a library and a museum.
//
// Everything here is the game's own rule, read from its code (SIMSERV.DLL for the police, the jails
// and the fire stations, SIMRCI.DLL for the libraries and museums); docs/systems/SERVICES-NOTES.md
// has the addresses, the check against the saved cities and the few readings that are estimates.
// In short:
//
//  - Arrests.  Each day the police go over a thirtieth of the city, one tile in every square of 4 x
// 4
//    (so the whole city once in the police's UpdatePeriod of 30 days).  Where a visited tile has
//    crime and police, the smaller of the two is added up; the game's ConvictionRate of that (4 in
//    100) are the day's arrests.
//  - Jails.  The arrested join the prisoners who have nowhere to go, and all of them are shared out
//    again: the jails are filled one after another while there is room, and when there is not each
//    is filled to the same share over its cells, up to the game's MaxJailOvercrowding (120%).  What
//    is left over has nowhere to go, and while anyone has, the police work at the game's
//    NoJailPenalty (75%).  With no jail at all, a twentieth of those go free at each share-out.
//    Every day each jail lets the game's DailyJailReleaseRate of its inmates go (18 in 1,000).
//  - Strikes.  The police and the fire service paid under the lowest funding they accept may walk
//    out on any day while the city's crime, or how readily it burns, is above what they accept: a
//    chance in 10,000 of the square of the points missing.  They go back when paid in full, after
//    the game's longest strike in days, or when their last station is gone.
//
// These are methods of Sim (see util/extend.js).
import { dateOf } from '../../city/calendar.js';
import { mulberry } from '../random.js';
import { OCCUPIED } from '../rules.js';
import { stationFigures } from './services.js';

export const POLICE_STATION = 13130;
export const JAIL = 13881;
export const FIRE_STATION = 13002;
export const LIBRARY = 14130;
export const MUSEUM = 14140;

// the figure a saved jail keeps of its inmates (docs/systems/BUDGET-DEPARTMENTS-NOTES.md)
const INMATES_KEY = 0x0352fbbd;

// The order in which the police go over the city: each day's visits step 16 tiles across, then 16
// down, starting from one of these corners of a square of 16; once over the city they start again
// from the next corner (SIMSERV.DLL 0x10024558).  Together they are every fourth tile across and
// down.
const SWEEP = [
  [4, 8],
  [0, 12],
  [12, 0],
  [8, 12],
  [12, 8],
  [12, 12],
  [0, 4],
  [12, 4],
  [4, 12],
  [4, 4],
  [4, 0],
  [8, 8],
  [8, 4],
  [0, 8],
  [8, 0],
  [0, 0],
];
const SWEEP_STEP = 16;

// the share of the prisoners with nowhere to go that is kept at each share-out while the city has
// no jail (SIMSERV.DLL 0x1000f3ff: 95 in 100)
const NO_JAIL_KEEPS = 95;

// strikes: chances are counted in 10,000, and strikers go back when paid this much
const WALKOUT_ODDS = 10000;
const STRIKE_OVER = 100;

// The Query window's figures for a police station (SIMSERV.DLL 0x10004dc1): crimes a month are 10
// times the average crime within the game's OptimalCoverageRadius of the station, plus the sum of
// that crime counted in thirteens (the remainder), and arrests are crimes times the station's
// performance over the game's OppressionThreshold.
const CRIMES_TIMES = 10;
const CRIMES_SPREAD = 13;
// a police station's performance below these is poor and fair
const POLICE_POOR = 50;
const POLICE_FAIR = 80;
// a fire station's rating by what it is paid against its optimal upkeep (SIMSERV.DLL 0x10001fa3):
// poor under 40 in 100, fair under 70, good under 100, excellent from there
const FIRE_STEPS = [0.4, 0.7, 1];
// A fire station's calls are its fires times 1.5, less 0.3 times where the aura at the station
// stands between its least and its most (SIMSERV.DLL 0x100026db).
const CALLS_MOST = 1.5;
const CALLS_AURA = 0.3;
const CALLS_AURA_LEAST = -127;
const CALLS_AURA_SPAN = 255;
// A library's and a museum's grade (SIMRCI.DLL 0x10008597 and 0x10009390) is above each of these
// for A, B, C and D, and F under the last.
const GRADE_STEPS = { library: [87, 71, 63, 46], museum: [83, 65, 51, 39] };
// A library's window (SIMRCI.DLL 0x10008324): books systemwide are 19 for each point of the
// workforce's education, 10 for each person the city's libraries have room for and 13 for each
// step of the schools' grade, with a little from the date, less 52; books in circulation are the
// education times the books over 303, at most one for each person in the city.
const BOOKS = { eq: 19, room: 10, grade: 13, less: 52, spread: 17, circulate: 303 };
// A museum's window (SIMRCI.DLL 0x10009316, 0x10009a64): dinosaur bones are the city's population
// over 53, what is left, less the year's remainder over 3.
const BONES = { pop: 53, year: 3 };

export const policing = {
  // `seed` starts the chance numbers of the police and fire strikes.  A city read from a file
  // starts with the inmates its jails were saved with and nobody waiting for a cell.
  startPolice(seed) {
    this.policeRnd = mulberry(seed >>> 0);
    this.prison = {
      inmates: new Map(),
      unjailed: 0,
      corner: 0,
      x: SWEEP[0][0],
      y: SWEEP[0][1],
      today: 0,
      month: 0,
      lastMonth: 0,
    };
    for (const building of this.city.buildings) {
      if (building.fam === JAIL && (building.st & 255) === OCCUPIED) {
        const saved = building.props && building.props.get(INMATES_KEY);
        this.prison.inmates.set(building, saved > 0 ? saved : 0);
      }
    }
    // days on strike, for the police and the fire service: a strike the file keeps
    // (city/service-strikes.js) is still on
    this.strikeDays = {};
    const saved = this.city.savedStrikes || {};
    for (const dept of ['police', 'fire']) {
      if (saved[dept] && saved[dept].on) {
        this.strikeDays[dept] = saved[dept].days;
        this.strikes[dept] = Math.floor(saved[dept].days / this.serviceSettings.jail.period);
      }
    }
    this.burnMean = null;
  },

  // ----- strikes -----
  // How many stations a department has standing, whether they have power or not.
  stationCount(dept) {
    const fam = dept === 'police' ? POLICE_STATION : FIRE_STATION;
    let n = 0;
    for (const building of this.city.buildings) {
      if (building.fam === fam && (building.st & 255) === OCCUPIED) {
        n++;
      }
    }
    return n;
  },
  // The city's average crime (police) or flammability (fire), as the strike rule reads it.
  strikeUnrest(dept) {
    if (dept === 'police') {
      return this.crimeMean();
    }
    if (this.burnMean === null) {
      this.burnMean = this.meanFlammability();
    }
    return this.burnMean;
  },
  // The average flammability over the tiles that have any (an estimate of which tiles the game
  // averages over; the rule that reads it is the game's).
  meanFlammability() {
    let sum = 0;
    let tiles = 0;
    for (let y = 0; y < this.N; y++) {
      for (let x = 0; x < this.N; x++) {
        const thing = this.burnable(x, y);
        const v = thing ? this.flammabilityOf(thing) : 0;
        if (v > 0) {
          sum += v;
          tiles++;
        }
      }
    }
    return tiles ? sum / tiles : 0;
  },
  // A day of the police's and the fire service's patience (see the top of this file).
  serviceStrikes() {
    const settings = this.serviceSettings;
    for (const dept of ['police', 'fire']) {
      const paid = this.funding[dept];
      const stations = this.stationCount(dept);
      if (this.strikeDays[dept] !== undefined) {
        const days = ++this.strikeDays[dept];
        if (days > settings.strikeDays[dept] || paid >= STRIKE_OVER || !stations) {
          this.endStrike(dept);
        } else {
          this.strikes[dept] = Math.floor(days / settings.jail.period);
        }
        continue;
      }
      const short = settings.floor[dept] - paid;
      if (short <= 0 || !stations || this.strikeUnrest(dept) <= settings.unrest[dept]) {
        continue;
      }
      if (this.policeRnd() * WALKOUT_ODDS < short * short) {
        this.strikeDays[dept] = 0;
        this.strikes[dept] = 0;
        this.svc = null;
        this.folk = null;
      }
    }
  },
  // The police or the fire service go back to work.
  endStrike(dept) {
    delete this.strikeDays[dept];
    if (this.strikes[dept] !== undefined) {
      delete this.strikes[dept];
      this.svc = null;
      this.folk = null;
    }
  },

  // ----- arrests and jails -----
  // The city's jails in the order they were built (the order the game fills them in).  A jail that
  // is gone lets its inmates out among those waiting for a cell, and they are shared out again.
  jailList() {
    const jails = [];
    const prison = this.prison;
    for (const building of this.city.buildings) {
      if (building.fam === JAIL && (building.st & 255) === OCCUPIED) {
        jails.push(building);
        if (!prison.inmates.has(building)) {
          prison.inmates.set(building, 0);
        }
      }
    }
    if (jails.length !== prison.inmates.size) {
      const standing = new Set(jails);
      for (const [building, n] of prison.inmates) {
        if (!standing.has(building)) {
          prison.unjailed += n;
          prison.inmates.delete(building);
        }
      }
      this.shareCells(jails);
    }
    return jails;
  },
  // Sets a jail's inmates, and writes them into a jail read from a file.
  setInmates(jail, n) {
    this.prison.inmates.set(jail, n);
    if (jail.props && jail.props.has(INMATES_KEY)) {
      this.city.setProp(jail, INMATES_KEY, n);
    }
  },
  // The share-out of the prisoners among the jails (SIMSERV.DLL 0x1000f3bd).
  shareCells(jails) {
    const prison = this.prison;
    const { cells, most } = this.serviceSettings.jail;
    if (!jails.length) {
      prison.unjailed = Math.floor((prison.unjailed * NO_JAIL_KEEPS) / 100);
      return;
    }
    let room = 0;
    for (const jail of jails) {
      room += cells;
      prison.unjailed += prison.inmates.get(jail) || 0;
    }
    const share = Math.min(most, prison.unjailed / room);
    for (const jail of jails) {
      if (prison.unjailed === 0) {
        this.setInmates(jail, 0);
        continue;
      }
      const given = share <= 1 ? Math.min(cells, prison.unjailed) : Math.round(cells * share);
      this.setInmates(jail, given);
      prison.unjailed = given >= prison.unjailed ? 0 : prison.unjailed - given;
    }
  },
  // The police's worth on a tile, 0 to 255: the stations' cover (services.js), at the game's
  // NoJailPenalty while prisoners have nowhere to go.  This is the game's police map, which the
  // arrests and the Query window's performance rating read.  Crime is worked out from the cover
  // alone: the saved cities' crime maps show no penalty (docs/systems/SERVICES-NOTES.md).
  policeEffectAt(x, y) {
    const cover = this.services().police[y * this.N + x];
    const worth = this.prison.unjailed > 0 ? cover * this.serviceSettings.jail.penalty : cover;
    return Math.min(255, Math.trunc(worth));
  },
  // Crime as the game's map keeps it, one figure for each square of 2 x 2 tiles.
  crimeCellAt(x, y) {
    return this.crimeTiles()[(y & ~1) * this.N + (x & ~1)];
  },
  // A day of the police: the jails let some go, the police go over their part of the city, and
  // the day's arrests are shared out among the jails (SIMSERV.DLL 0x1000fa07).
  policeDay() {
    const prison = this.prison;
    const settings = this.serviceSettings.jail;
    const N = this.N;
    this.serviceStrikes();
    const jails = this.jailList();
    for (const jail of jails) {
      const n = prison.inmates.get(jail);
      if (n > 0) {
        this.setInmates(jail, n - Math.round(n * settings.release));
      }
    }
    const visits = Math.floor((N * N) / (settings.period * SWEEP_STEP));
    let caught = 0;
    for (let i = 0; i < visits; i++) {
      const crime = this.crimeCellAt(prison.x, prison.y);
      const worth = crime > 0 ? this.policeEffectAt(prison.x, prison.y) : 0;
      if (worth > 0) {
        caught += Math.min(crime, worth);
      }
      prison.x += SWEEP_STEP;
      if (prison.x >= N) {
        prison.y += SWEEP_STEP;
        if (prison.y >= N) {
          prison.corner = (prison.corner + 1) % SWEEP.length;
          prison.y = SWEEP[prison.corner][1];
        }
        prison.x = SWEEP[prison.corner][0];
      }
    }
    const arrests = Math.round(caught * settings.conviction);
    prison.today = arrests;
    if (arrests > 0) {
      prison.unjailed += arrests;
      prison.month += arrests;
      this.shareCells(jails);
    }
  },
  // The first of a month: last month's arrests are kept for the budget window, and how readily
  // the city burns is worked out again when next asked.
  policeMonth() {
    this.prison.lastMonth = this.prison.month;
    this.prison.month = 0;
    this.burnMean = null;
  },
  // A jail's inmates.
  inmatesOf(building) {
    return this.prison.inmates.get(building) || 0;
  },
  // The city's jails together: { jails, cells, inmates, unjailed (arrested with nowhere to go),
  // overcrowded (jails over their cells), arrests (last month's) }.
  jailFigures() {
    const jails = this.jailList();
    const cells = this.serviceSettings.jail.cells;
    let inmates = 0;
    let overcrowded = 0;
    for (const jail of jails) {
      const n = this.inmatesOf(jail);
      inmates += n;
      if (n > cells) {
        overcrowded++;
      }
    }
    return {
      jails: jails.length,
      cells: jails.length * cells,
      inmates,
      unjailed: this.prison.unjailed,
      overcrowded,
      arrests: this.prison.lastMonth,
    };
  },
  // A jail's conditions as the Query window words them (SIMSERV.DLL 0x10003ee1): 0 good (under 75
  // in 100 of its cells taken), 1 fair, 2 poor (from 90 in 100), 3 overcrowded (over its cells).
  jailConditions(building) {
    const n = this.inmatesOf(building);
    const cells = this.serviceSettings.jail.cells;
    return n > cells ? 3 : n < cells * 0.75 ? 0 : n < cells * 0.9 ? 1 : 2;
  },

  // ----- the Query window's figures -----
  // The sum and count of what `at` gives on the tiles of a diamond round a building's middle tile,
  // `reach` steps across and down at the most; `inner` counts a step less for every tile but the
  // middle one, as the game does for a station's own reach.
  diamond(building, reach, at, inner = false) {
    const N = this.N;
    const lastX = building.x + (building.w || 1) - 1;
    const lastY = building.y + (building.d || 1) - 1;
    const cx = building.x + ((lastX - building.x) >> 1);
    const cy = building.y + ((lastY - building.y) >> 1);
    let sum = 0;
    let count = 0;
    for (let x = Math.max(0, building.x - reach); x <= Math.min(N - 1, lastX + reach); x++) {
      for (let y = Math.max(0, building.y - reach); y <= Math.min(N - 1, lastY + reach); y++) {
        let steps = Math.abs(x - cx) + Math.abs(y - cy);
        if (inner && steps > 0) {
          steps--;
        }
        if (steps <= reach) {
          sum += at(x, y);
          count++;
        }
      }
    }
    return { sum, count };
  },
  // A police station's window (SIMSERV.DLL 0x10004dc1): { crimes, arrests, performance, rating }
  // with crimes and arrests a month, performance in percent and rating 0 poor, 1 fair, 2 good,
  // 3 oppressive.
  policeFigures(building) {
    const set = this.serviceSettings.police;
    const near = this.diamond(building, set.radius, (x, y) => this.crimeCellAt(x, y));
    const crimes = near.count
      ? Math.trunc((near.sum * CRIMES_TIMES) / near.count) + (near.sum % CRIMES_SPREAD)
      : 0;
    const reach = stationFigures(set, this.eff('police')).radius;
    const own = this.diamond(building, reach, (x, y) => this.policeEffectAt(x, y), true);
    const typical = set.min + Math.trunc((set.max - set.min) / 3);
    const performance = own.count
      ? Math.trunc((Math.trunc(own.sum / own.count) * 100) / typical)
      : 0;
    const arrests = Math.trunc((performance * crimes) / set.oppressive);
    const rating =
      performance < POLICE_POOR
        ? 0
        : performance < POLICE_FAIR
          ? 1
          : performance > set.oppressive && crimes !== 0
            ? 3
            : 2;
    return { crimes, arrests, performance, rating };
  },
  // A fire station's window (SIMSERV.DLL 0x100023ae): { fires, calls, rating }: fires a month are
  // half the average flammability within the game's OptimalCoverageRadius of the station, calls
  // more of them where the aura is low, and the rating 0 poor to 3 excellent by its pay.
  fireFigures(building) {
    const reach = this.serviceSettings.fire.radius;
    const near = this.diamond(building, reach, (x, y) => {
      const thing = this.burnable(x, y);
      return thing ? this.flammabilityOf(thing) : 0;
    });
    const fires = near.count ? Math.trunc(near.sum / (2 * near.count)) : 0;
    const aura = this.auraAt(building.x, building.y);
    const calls = Math.trunc(
      fires * (CALLS_MOST - (CALLS_AURA * (aura - CALLS_AURA_LEAST)) / CALLS_AURA_SPAN),
    );
    const paid = this.funding.fire / 100;
    let rating = 0;
    while (rating < FIRE_STEPS.length && paid >= FIRE_STEPS[rating]) {
      rating++;
    }
    return { fires, calls, rating };
  },
  // How many libraries (or museums) are at work, and the people they have room for between them:
  // each one's PopServed.
  shelves(fam) {
    const set = this.serviceSettings[fam === LIBRARY ? 'library' : 'museum'];
    let standing = 0;
    for (const other of this.city.buildings) {
      if (other.fam === fam && (other.st & 255) === OCCUPIED) {
        standing++;
      }
    }
    return { standing, room: standing * set.serves, serves: set.serves };
  },
  // A library's or a museum's grade, 0 for A to 4 for F (SIMRCI.DLL 0x10008597, 0x10009390): what
  // the building is paid against its upkeep, times the share of the city's people that its kind
  // has room for, against the game's steps.  (The longplay's library, Grade B with four libraries
  // for 264,599 people, bears out that the share is of everybody, not only of the ages served.)
  shelfGrade(building) {
    const which = building.fam === LIBRARY ? 'library' : 'museum';
    const set = this.serviceSettings[which];
    const { room } = this.shelves(building.fam);
    const needing = this.stats.pop;
    const served = needing > 0 ? Math.min(100, Math.trunc((room * 100) / needing)) : 100;
    const paid = Math.trunc((set.upkeep * this.funding.education) / 100);
    const value = Math.trunc((paid * served) / set.upkeep);
    const steps = GRADE_STEPS[which];
    let grade = 0;
    while (grade < steps.length && value <= steps[grade]) {
      grade++;
    }
    return grade;
  },
  // A library's window (SIMRCI.DLL 0x10008324, 0x100084dc): { books, circulation }, both for the
  // whole city.  The two small terms from the date are the game's; which figures of the date they
  // are is an estimate (the days since 1900 and the month).
  libraryFigures() {
    const eq = this.workforce().eq;
    const grade = this.ages ? this.ages.grades.school : 0;
    const { room } = this.shelves(LIBRARY);
    const books = Math.max(
      0,
      BOOKS.eq * eq +
        BOOKS.room * room +
        BOOKS.grade * grade +
        (this.day % BOOKS.spread) -
        BOOKS.less,
    );
    const month = dateOf(this.day).m;
    const circulation = Math.min(
      Math.trunc((eq * books) / BOOKS.circulate) + (month % BOOKS.spread),
      this.stats.pop,
    );
    return { books, circulation };
  },
  // A museum's window (SIMRCI.DLL 0x10009316, 0x10009a64): { attendance, bones }.  Each museum
  // draws its PopServed a year while the city's museums have no more room than it has people;
  // past that they share the people out.  Dinosaur bones are a small figure from the population
  // and the year (0 to 52; the game would show a figure 2 under 0 as a huge one, kept at 0 here).
  // The game also has a "Mummies:" text that its museum window never shows.
  museumFigures() {
    const { room, serves } = this.shelves(MUSEUM);
    const people = Math.max(1, this.stats.pop);
    const attendance = room > people ? Math.trunc((serves * people) / (room + 1)) : serves;
    const bones = Math.max(0, (this.stats.pop % BONES.pop) - (dateOf(this.day).y % BONES.year));
    return { attendance, bones };
  },
};
