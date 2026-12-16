// The city's history (Sim mixin): the sixteen figures the game keeps month by month for its Graphs
// window, each with 12 months, 10 years and 10 decades (city/history.js reads and writes them).
// docs/ui/HISTORY-NOTES.md has the rules and where each was read.
//
// Each part of the game's simulation keeps its own figures and adds to them in its monthly record
// (aura SIMMISC 0x10002bcb, budget 0x10007d88, the world 0x100285bb, residents SIMRCI 0x10024347,
// land value 0x1001d69b, pollution SIMECO 0x10007b5d, crime SIMSERV 0x100079d1, power SIMUTIL
// 0x100051b8, water 0x1000e8c4, traffic SimTransit 0x100093e9), at the start of a month with the
// date already the new month's, all the same way:
//   - the month's figure goes in front of the 12 months (the oldest drops off);
//   - in January the mean of the 12 months (a whole number, rounded down) goes in front of the
//     10 years, and in a year that ends in 0 the mean of the 10 years in front of the 10 decades.
// A figure with a fixed scale is held to it; one that scales itself works its scale out again
// (the greatest of its 32 values x 1.1) before a value goes in (admit).
import { GARBAGE_COLUMNS, PLANT_COLUMN, readBooks } from '../city/books.js';
import { KEPT, SCALE_FACTOR, SERIES, autoScale, readHistory } from '../city/history.js';
import { SELL_POWER } from '../city/neighbors.js';
import { mulberry } from './random.js';

// The national population's month (SIMMISC 0x100285bb): it grows by 67 in a million (truncated),
// and is turned back below a thousand million with a draw of up to 5,012; it is never less than the
// city and its four neighbours, else it is 1,500 times them (0x10028eb2).
const NATION_GROWTH = 1000067;
const NATION_PER = 1000000;
const NATION_MOST = 1000000000;
const NATION_TURN = 2000000000;
const NATION_DRAW = 0x1395;
const NATION_TIMES = 1500;
const NATION_ODD = 1663;

// Funds as the graph keeps them (SIMMISC 0x100082f2): the treasury in thousands, from -100,000.
const GRAPH_FUNDS_FLOOR = -100000;
const GRAPH_FUNDS_UNIT = 1000;

// The most a figure's value can be (a 32-bit whole number).
const MOST = 2 ** 32 - 1;

const BY_KEY = new Map(SERIES.map((one) => [one.key, one]));

// The mean of a list, rounded down (SIMMISC 0x10033a98: the sum over the count, unsigned).
const meanOf = (list) => Math.floor(list.reduce((sum, v) => sum + v, 0) / list.length);

// Puts a value in front of a list that keeps `count`, the oldest dropping off.
const pushFront = (list, value, count) => {
  list.unshift(value);
  list.length = count;
};

// The value the scale lets in: a fixed scale holds it.  A scale of its own is worked out again
// before a month's or a decade's value over scale / 1.1 (rounded) goes in (SIMMISC 0x10033baa,
// 0x10033cf8), and before every year's (0x10033c61), from the values already kept.
function admit(kept, one, value, always = false) {
  value = Math.max(0, Math.min(MOST, Math.floor(value)));
  if (one.fixed) {
    return Math.min(value, kept.scale);
  }
  if (always || value > Math.round(kept.scale / SCALE_FACTOR)) {
    kept.scale = autoScale(kept, one.least);
  }
  return value;
}

export const chronicling = {
  // The history as the city keeps it, or a fresh one where it keeps none.  `seed` starts the draw
  // the national population takes when it passes a thousand million.
  startHistory(seed) {
    this.history = readHistory(this.city);
    this.city.history = this.history;
    this.nationRnd = mulberry(seed >>> 0);
    this.city.chartBooks = readBooks(this.city);
    this.chartBooks = this.city.chartBooks.books;
  },

  // The month's figure of each of the sixteen, as the game works each out:
  //   approval      the mayor's rating, the city's aura + 127 (year-end.js approval)
  //   pollution     the month's air and water made, after the treatment plants, a tile on average
  //                 over the tiles that make or hold any (advisers.js cityPollution), each as a
  //                 percent of its most (MaxAirPolluteForUI, MaxWaterPolluteForUI), the two halved
  //                 and held at 100 (SIMECO 0x10007a9e, 0x10007ddb)
  //   crime         the city's average crime (SIMSERV 0x10007a59)
  //   residents     the residents valve's supply (SIMRCI 0x10025199)
  //   education     the mean education of the ages 0 to 89 that have people (0x10025203)
  //   health        their mean life expectancy (0x1002529f)
  //   landValue     the city's average land value (SIMRCI 0x1001d69b)
  //   traffic       the average traffic over the roads and highways (SimTransit 0x100093e9)
  //   funds         the treasury in thousands from -100,000 (SIMMISC 0x100082f2)
  //   citySize      the residents, shops and industry valves' supply (0x10028741)
  //   commerce      the shops valve's supply
  //   industry      the industry valve's supply
  //   unemployment  of the workers (residents x the share of working age, rounded) and the jobs
  //                 (valve 7000's demand): 0 with as many jobs as workers, 100 with no jobs, else
  //                 (workers - jobs) x 100 / (2 x workers) (0x100287a1)
  //   nationalPop   the nation's population (above)
  //   power         the share of the power made that is not used (SIMUTIL 0x100051b8)
  //   water         the share of the water given that is not used (0x1000efa2)
  historyFigures() {
    const { city, stats, valves, tuning } = this;
    const out = {};
    out.approval = Math.trunc(this.approval());
    const { air, water } = this.cityPollution();
    out.pollution = Math.min(
      100,
      (Math.floor((water * 100) / tuning.foulMost) + Math.floor((air * 100) / tuning.airMost)) >> 1,
    );
    out.crime = this.crimeMean();
    out.residents = this.population();
    const ages = this.ages ? this.workforce() : { share: 0 };
    out.education = this.ages ? Math.round(this.ageMean('eq', 0, 89)) : 0;
    out.health = this.ages ? Math.round(this.ageMean('life', 0, 89)) : 0;
    out.landValue = this.average;
    out.traffic = Math.floor(this.trafficReport().average);
    const funds = city.funds === null ? 0 : city.funds;
    out.funds = Math.trunc(
      (Math.max(funds, GRAPH_FUNDS_FLOOR) - GRAPH_FUNDS_FLOOR) / GRAPH_FUNDS_UNIT,
    );
    const supply = (kind) => (this.valvesRun ? valves[kind].supply : 0);
    out.commerce = supply('c');
    out.industry = supply('i');
    out.citySize = out.residents + out.commerce + out.industry;
    const workers = Math.round(out.residents * ages.share);
    const jobs = stats.jobs;
    out.unemployment =
      workers <= jobs ? 0 : jobs === 0 ? 100 : Math.floor(((workers - jobs) * 100) / (2 * workers));
    out.nationalPop = this.nationMonth();
    const made = stats.capacity;
    out.power = made > 0 ? Math.max(0, Math.floor(((made - stats.used) * 100) / made)) : 0;
    const given = stats.water ? stats.water.made : 0;
    out.water = given > 0 ? Math.max(0, Math.floor(((given - stats.water.used) * 100) / given)) : 0;
    return out;
  },

  // The nation's population a month on (SIMMISC 0x10028695), kept where the Neighbors window reads it.
  nationMonth() {
    let pop = this.city.nationalPop || 0;
    pop = Math.floor((pop * NATION_GROWTH) / NATION_PER);
    if (pop > NATION_MOST) {
      pop = NATION_TURN - pop + Math.floor(this.nationRnd() * NATION_DRAW);
    }
    let near = this.population();
    const all = this.city.neighbors;
    for (const there of all ? all.list : []) {
      near += there.pop;
    }
    if (pop < near) {
      const times = (near * NATION_TIMES) >>> 0;
      pop = times + (times % NATION_ODD);
    }
    this.city.nationalPop = pop;
    return pop;
  },

  // The month's turn of the history: each figure's month goes in, and in January its year, and in
  // a year that ends in 0 its decade.  `date` is the new month's.
  historyMonth(date) {
    this.booksMonth(date);
    const figures = this.historyFigures();
    for (const one of SERIES) {
      const kept = this.history.series[one.key];
      pushFront(kept.months, admit(kept, one, figures[one.key]), KEPT.months);
      if (date.m === 1) {
        pushFront(kept.years, admit(kept, one, meanOf(kept.months), true), KEPT.years);
        if (date.y % 10 === 0) {
          pushFront(kept.decades, admit(kept, one, meanOf(kept.years)), KEPT.decades);
        }
      }
    }
    return figures;
  },

  // The month's turn of the year's books (city/books.js), from the month just ended:
  //  - power (SIMUTIL 0x10004c60): the ring moves on a row, which is emptied and filled with what
  //    each kind of plant gave (each plant's load, grids.js) and, in column 0, what a deal sells to
  //    a neighbour (0x10003724: the deal's amount);
  //  - garbage (SIMECO 0x10007b5d): the month's figures go in the month's row (January 0), over
  //    what it held a year ago.
  booksMonth(date) {
    const power = this.chartBooks.power;
    power.slot = (power.slot + 1) % 12;
    const row = power.ring[power.slot].fill(0);
    for (const building of this.output ? this.output.keys() : []) {
      const column = PLANT_COLUMN.get(building.fam);
      if (column) {
        row[column] += this.plantLoad(building);
      }
    }
    const selling = this.dealOf ? this.dealOf(SELL_POWER) : null;
    if (selling && this.grids && this.grids.some((grid) => grid.sold > 0)) {
      row[0] += selling.size;
    }
    const month = date.m <= 1 ? 11 : date.m - 2;
    const trash = this.trash || {};
    this.chartBooks.garbage.months[month] = GARBAGE_COLUMNS.map((key) =>
      Math.max(0, trash[key] || 0),
    );
  },

  // One figure's kept values and scale ({ months, years, decades, scale }), by its key.
  historyOf(key) {
    return BY_KEY.has(key) ? this.history.series[key] : null;
  },
};
