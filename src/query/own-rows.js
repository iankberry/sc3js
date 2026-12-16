// SimCity 3000 Unlimited: the Query window's rows of its own for the city's rewards, business
// deals, landmarks, airports, seaports and the castle, and their "Date Built".  The figures are
// worked out in sim/city-hall/building-figures.js; this file lays them out as the game's window
// does (SIMMISC.DLL 0x1000d033 to 0x1001408d, docs/ui/QUERY-ROWS-NOTES.md).
//
// The game's window puts its rows in the order of a number each row is added with: a deal's Monthly
// Income and an airport's or a seaport's traffic (0x20000) first, the building's own rows
// (0x40000) next and Date Built (0x100000) last, all under the rows every building has.
import { QUERY_CLASS, queryClassOf } from '../sim/city-hall/building-figures.js';
import { dateOf, dayOf } from '../city/calendar.js';

const QUERY_CLASS_KEY = new Map(Object.entries(QUERY_CLASS).map(([key, id]) => [id, key]));

// The key in QUERY_CLASS of a building's class, or '' for a building with none.
export const queryClassKey = (assets, id) => QUERY_CLASS_KEY.get(queryClassOf(assets, id)) || '';

// The classes whose window says what a business deal pays (their rows end in SIMMISC.DLL
// 0x1000a5f0 and 0x1000ae77): the GigaMall, the casino, the toxic waste plant and the prison.
export const PAYING_CLASSES = new Set(['mall', 'casino', 'toxic', 'prison']);

// The words of the four traffic levels of an airport and of a seaport, Light first.
const AIR_TRAFFIC_WORDS = 0xff;

const PORT_TRAFFIC_WORDS = 0x106;

const CONGESTED = 3;

// The day a building was built as the window writes it, month/day/year (the game's date format,
// as on film: "2/17/1913"), or '' where it has no date.
export function dateBuilt(building) {
  const born =
    building.year !== undefined
      ? dayOf(building.year, 1, 1) + Math.max(1, building.yday || 1) - 1
      : building.born;
  if (born === undefined) {
    return '';
  }
  const { y, m, d } = dateOf(born);
  return m + '/' + d + '/' + y;
}

// Adds a building's rows of its own to the window.  `key` is its class's (queryClassKey); `kit`
// is the window's { row(label, value, tone), text(id), fill(id, ...values), count(n), cash(n) };
// `extra` has { origin } (a landmark's text naming where it is from) and { cityName }.
// `income` adds a deal's Monthly Income row (the window had it before these rows).
export function ownRows(sim, building, key, kit, extra = {}) {
  const { row, text, fill, count, cash } = kit;
  const f = sim.ownFigures(key, building);
  if (PAYING_CLASSES.has(key) && extra.income) {
    extra.income();
  }
  switch (key) {
    case 'mayor':
      row(0xf8, fill(0xf9, count(f.eggs)));
      break;
    case 'cityHall':
      row(0xfa, fill(0xfb, count(f.tape)));
      break;
    case 'statue':
      row(0xfc, fill(0xfd, count(f.pigeons)));
      break;
    case 'spaceport':
      row(0x134, text(0x135 + f.place));
      break;
    case 'airport':
      row(0xfe, text(AIR_TRAFFIC_WORDS + f.traffic), f.traffic === CONGESTED ? 'bad' : '');
      row(0x103, fill(0x104, f.onTime));
      break;
    case 'seaport':
      row(0x105, text(PORT_TRAFFIC_WORDS + f.traffic), f.traffic === CONGESTED ? 'bad' : '');
      row(0x10a, fill(0x10b, count(f.barnacles)));
      break;
    case 'stadium':
      row(0x110, fill(0x111, f.wins, f.losses));
      row(0x112, fill(0x113, count(f.tickets)));
      break;
    case 'mall':
      row(0x11a, fill(0x11b, count(f.wait)));
      break;
    case 'casino':
      row(0x11e, fill(0x11f, count(f.weddings)));
      break;
    case 'courthouse':
      row(0x122, fill(0x123, count(f.civil)));
      row(0x124, fill(0x125, count(f.criminal)));
      break;
    case 'medical':
      row(0x126, fill(0x127, count(f.researchers)));
      break;
    case 'science':
      row(0x14a, text(0x14b + f.breakthrough));
      break;
    case 'arts':
      // "The %s Boys Choir" and "The %s Symphony in Concert" take the city's name
      row(0x156, fill(0x157 + f.show, extra.cityName || ''));
      break;
    case 'military':
      row(0x120, fill(0x121, count(f.recruits)));
      break;
    case 'defense':
      row(0x13f, text(0x140 + f.project));
      break;
    case 'geyser':
      row(0x128, fill(0x129, count(f.visitors)));
      row(0x12a, fill(0x12b, count(f.llamas)));
      break;
    case 'lighthouse':
      row(0x12c, fill(0x12d, count(f.saved)));
      break;
    case 'countryClub':
      row(0x12e, fill(0x12f, cash(f.fees)));
      row(0x130, fill(0x131, count(f.gophers)));
      break;
    case 'themePark':
      row(0x15f, text(0x160 + f.attraction));
      break;
    case 'landmark':
      if (extra.origin) {
        row(0x132, fill(0x133, extra.origin));
      }
      break;
    case 'toxic':
      row(0x169, text(0x16a + f.project));
      break;
    case 'prison':
      row(0x11c, fill(0x11d, count(f.plates)));
      break;
    case 'university':
      row(0x174, text(0x175 + f.course));
      break;
    case 'castle':
      row(0x1b9, count(f.princes));
      row(0x1ba, count(f.dragons));
      row(0x1bb, count(f.heads));
      row(0x1bc, count(f.crowns));
      row(0x1bd, count(f.knights));
      row(0x1be, count(f.jesters));
      break;
    default:
      break;
  }
  // every class but the parks', the zoo's, the ballpark's and the marina's asks the building for
  // its date; only the rewards and the deals have one
  const built = dateBuilt(building);
  if (built) {
    row(0xf6, fill(0xf7, built));
  }
}
