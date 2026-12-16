// SimCity 3000 Unlimited - the figures the Query window gives for the city's rewards, business
// deals, landmarks, airports and seaports: each worked out when the window opens, from the people,
// the aura, the valves and what else the city has.  Nothing of it is kept.
//
// The rules are the game's own, read from its code: SIMMISC.DLL has a class for each of these kinds
// of building (an occupant's property 0x73 names it), and each class adds its rows to the window
// (0x1000d033 to 0x1001408d).  docs/ui/QUERY-ROWS-NOTES.md has every rule with its address.
// Many are jokes ("Number of Pigeons" is the number of the city's other city buildings), and they
// are kept as the game has them.
import { dateOf } from '../../city/calendar.js';

// The classes of building the window has rows of its own for, by the number their occupant's
// property 0x73 gives.
export const QUERY_CLASS = {
  mayor: 0xc312514d,
  park: 0x2312737e,
  zoo: 0x03127388,
  ballpark: 0xa312738b,
  marina: 0x4312738e,
  cityHall: 0x83127391,
  statue: 0x83127394,
  spaceport: 0x03127399,
  airport: 0xa312739c,
  seaport: 0xa312739f,
  stadium: 0xe31273a4,
  stockExchange: 0xe31273a7,
  mall: 0xa31273a9,
  casino: 0x431273ab,
  courthouse: 0xc31273ae,
  medical: 0x431273b0,
  science: 0x631274f8,
  arts: 0xc31274fc,
  military: 0xc31274ff,
  defense: 0x43127501,
  geyser: 0x63127504,
  lighthouse: 0x83127506,
  countryClub: 0x03127509,
  themePark: 0x4312750b,
  landmark: 0xe312750e,
  toxic: 0x83167e1d,
  prison: 0x631e53a3,
  university: 0x612a9398,
  castle: 0xa366ec90,
};

const QUERY_CLASS_PROPERTY = 0x73;

// The class of a building by its occupant's number, or 0 for one with none of these.
export function queryClassOf(assets, id) {
  const occupant = assets.occupant(0x57e, id);
  const value = occupant && occupant.get(QUERY_CLASS_PROPERTY);
  return value ? value[0] >>> 0 : 0;
}

// Where a landmark is from, as the Query window gives it (SIMMISC.DLL 0x10013928 asks the building
// for a text): the text its occupant's property 0x7c names, the city the Landmark window gives
// under it ("Paris, FRANCE"); '' where it names none.
export function buildingOrigin(assets, id) {
  const occupant = assets.occupant(0x57e, id);
  const key = occupant && occupant.get(0x7c);
  const [, group, number] = (key && key[0]) || [];
  return number === undefined || number === 0xffffffff ? '' : assets.groupText(group, number);
}

// The kinds whose buildings carry the day they were built, so that the window has "Date Built":
// the rewards and the business deals.  The game asks the building whether it has a date (class
// slot 15); in the shipped cities every building of these kinds has one and no other building of
// a class above has (2,066 dated of 168,859, the rest homes, utilities, landmarks, parks, ports and
// the castle), so the list is the game's rule as far as the files show it.
export const DATED_KINDS = new Set([
  1002, 10110, 10120, 11001, 11002, 12350, 13005, 13871, 13872, 13874, 14003, 14150, 14170, 14325,
  14370, 14550, 14600, 19001, 19002, 19003, 19004,
]);

// Kinds of building the figures count, by their kind number (the game's agent types).
const FIGURE_KINDS = {
  airport: 12310,
  seaport: 12330,
  waterTower: 12840,
  cityServices: 13000,
  fireStation: 13002,
  policeStation: 13130,
  hospital: 13310,
  cityCollege: 13873,
  jail: 13881,
  museum: 14140,
  pond: 14315,
  marina: 14430,
  zoo: 14450,
};

// What one runway's worth of an airport (and a seaport's) serves: the commerce (industry) the
// valve supplies over this many for each airport (seaport) building gives the traffic.
const PORT_SERVES = 4000;

// Where the traffic words change: under 0.8 Light, under 1.1 Medium, under 1.5 Heavy, else
// Congested (0x1000f49c, 0x1000fc5d).
const PORT_TRAFFIC = [0.8, 1.1, 1.5];

// The valves the airport and the seaport look at: commerce and industry (5000 and 8000).
const PORT_VALVE = { airport: 'c', seaport: 'i' };

// Methods of Sim (see ./sim.js).
export const buildingFigures = {
  // How many buildings of a kind the city has, as the game's building layer counts them (+0x60);
  // here the occupied ones (parks.js countOf).
  // The game's building layer counts a tracked kind with every kind under it in its tree
  // (SIMGEOM.DLL 0x10003c3b: a building adds one to each tracked kind it is or descends from,
  // SC3BuildingLayer.ini [BUILDING_TRACKING_GROUPS]; the tree is CitySim.ini's
  // [AgentTypeHierarchy]).  Of the kinds here only City Services (13000) has kinds under it: the
  // statue's pigeons are every police and fire station, school, college, hospital, jail and the
  // rest of the city's services.
  figureCount(kind) {
    const want = FIGURE_KINDS[kind];
    const parents = this.auraSettings ? this.auraSettings.parents : null;
    let n = 0;
    for (const [fam, count] of this.stats.fams) {
      for (let k = fam, steps = 0; k && steps < 8; k = parents ? parents.get(k) : 0, steps++) {
        if (k === want) {
          n += count;
          break;
        }
      }
    }
    return n;
  },

  // The city's aura as the game keeps it, -127 to 127 (aura layer +0x44), held there.
  auraNow() {
    return Math.max(-127, Math.min(127, Math.trunc(this.cityAura() || 0)));
  },

  // The residents' education and life expectancy between two ages as the residential layer gives
  // them, whole points (+0x88, +0x90), and the share of the people between them (+0x80).
  cohortEQ(first, last) {
    return Math.round(this.ageMean('eq', first, last));
  },

  cohortLife(first, last) {
    return Math.round(this.ageMean('life', first, last));
  },

  // The month as the game's calendar gives it to these rows: { month: 0 to 11, year }.
  figureDate() {
    const now = dateOf(this.day);
    return { month: now.m - 1, year: now.y };
  },

  // How many ordinances are in force (ordinance layer +0x18): the City Hall's miles of red tape.
  lawsInForce() {
    let n = 0;
    for (const law of this.laws ? this.laws.values() : []) {
      if (law.on) {
        n++;
      }
    }
    return n;
  },

  // An airport's or a seaport's traffic (0x1000f49c, 0x1000fc5d): what its valve supplies over
  // 4,000 for each building of its kind, and the word for it, 0 Light to 3 Congested.  With no
  // building of the kind counted the game divides by nothing; here the ratio is then 0.
  portTraffic(which) {
    const valve = this.valves[PORT_VALVE[which]];
    const ports = this.figureCount(which) * PORT_SERVES;
    const ratio = ports > 0 ? (valve ? valve.supply : 0) / ports : 0;
    let word = 0;
    while (word < PORT_TRAFFIC.length && ratio >= PORT_TRAFFIC[word]) {
      word++;
    }
    return { ratio, word };
  },

  // The rows' figures for a building of a class, by the class's key in QUERY_CLASS: an object of
  // the figures that class shows (see query/own-rows.js for the rows).  The parks, the zoo, the
  // ballpark and the marina have theirs in parks.js.
  ownFigures(key, building) {
    const pop = this.stats.pop;
    const aura = this.auraNow();
    const liked = aura + 128;
    const { month, year } = this.figureDate();
    const count = (kind) => this.figureCount(kind);
    switch (key) {
      case 'mayor':
        // 0x1000d033
        return { eggs: Math.trunc((255 - aura) / 20) };
      case 'cityHall':
        // 0x1000eac4
        return { tape: this.lawsInForce() };
      case 'statue':
        // 0x1000ee41
        return { pigeons: count('cityServices') };
      case 'spaceport':
        // 0x1000f1b9: one of ten places, by the month
        return { place: (month + year * 12) % 10 };
      case 'airport': {
        // 0x1000f49c: on time flights at most 98 in 100
        const traffic = this.portTraffic('airport');
        const late = traffic.ratio > 0 ? (liked / 255) * (1 / traffic.ratio) * 100 : Infinity;
        return { traffic: traffic.word, onTime: Math.min(98, Math.trunc(late)) };
      }
      case 'seaport': {
        // 0x1000fc5d
        const traffic = this.portTraffic('seaport');
        return {
          traffic: traffic.word,
          barnacles: Math.trunc((1 - liked / 255) * traffic.ratio * 1e6),
        };
      }
      case 'stadium': {
        // 0x1001068c: the land value of its first tile, the city's aura
        const value = this.landValue(null, building.x, building.y);
        const wins = Math.trunc((value + 128 + aura) / 20);
        return { wins, losses: 25 - wins, tickets: wins * 2000 };
      }
      case 'mall':
        // 0x1000b59a
        return {
          wait: Math.trunc(this.ageShare(65, 89) * 50 + Math.floor(this.valves.c.demand / 500)),
        };
      case 'casino':
        // 0x1000b947
        return {
          weddings: Math.trunc(pop * this.ageShare(16, 22) * (256 - this.cohortEQ(16, 22)) * 5e-5),
        };
      case 'courthouse':
        // 0x10010d8b: the workforce's education, the city's crime (crime layer +0x44)
        return {
          civil: Math.trunc(pop * this.workforce().eq * 5e-5),
          criminal: Math.trunc(pop * this.crimeNow() * 1e-4),
        };
      case 'medical':
        // 0x10011308
        return { researchers: Math.trunc(this.workforce().eq * count('hospital') * 0.1) };
      case 'science':
        // 0x100116b9: one of eleven
        return { breakthrough: year % 11 };
      case 'arts':
        // 0x100119b3: one of eight, by the month; the last two take the city's name
        return { show: (month + year * 12) & 7 };
      case 'military':
        // 0x10011d1f
        return {
          recruits: Math.trunc(this.cohortLife(18, 25) * this.ageShare(18, 25) * pop * 0.001),
        };
      case 'defense':
        // 0x10012281
        return { project: year % 10 };
      case 'geyser':
        // 0x1001257b: visitors only while the air where it stands is clean (the game divides
        // 32,767 less the air by 32,767 in whole numbers)
        return {
          visitors:
            this.airAt(building.x, building.y) === 0 ? 250 * (this.linkedNeighbours() + 1) : 0,
          llamas: count('zoo') + count('pond'),
        };
      case 'lighthouse':
        // 0x10012b6a
        return {
          saved: count('waterTower') * count('marina') + Math.trunc(count('seaport') / 4),
        };
      case 'countryClub':
        // 0x10012f4c: the gophers are the map's width over 5
        return {
          fees: this.workforce().eq + (count('cityCollege') + 1) * 379,
          gophers: Math.trunc(this.N / 5),
        };
      case 'themePark':
        // 0x1001349e: one of nine
        return { attraction: year % 9 };
      case 'toxic':
        // 0x1000bc91: one of ten
        return { project: year % 10 };
      case 'prison':
        // 0x1000bef5: the nation's population (world layer +0x14)
        return { plates: Math.trunc((this.city.nationalPop || 0) * 0.001) };
      case 'university':
        // 0x10013bef: one of ten, by the month
        return { course: (month + year * 12) % 10 };
      case 'castle': {
        // 0x1001408d
        const funds = this.city.funds || 0;
        return {
          princes: count('museum'),
          dragons: count('fireStation'),
          heads: count('jail'),
          crowns: Math.trunc(funds / 50000),
          knights: count('policeStation'),
          jesters: count('zoo'),
        };
      }
      default:
        return {};
    }
  },

  // A police station's monthly donut consumption (SIMSERV.DLL 0x10004dc1, the window's fifth row):
  // its distance from the middle of the built-up city (the building layer's slot 3, which is
  // land-value.js valueCentre: the longer way plus half the shorter, in tiles) times 10 with no
  // crimes round it, times 11 less a tenth of the crimes under 100, else times 100 over the
  // crimes.  `crimes` is the window's (police.js policeFigures).
  donutsEaten(building, crimes) {
    const centre = this.valueCentre();
    const dx = Math.abs(centre.x - building.x);
    const dy = Math.abs(centre.y - building.y);
    const away = dy < dx ? dx + Math.trunc(dy / 2) : dy + Math.trunc(dx / 2);
    if (crimes <= 0) {
      return away * 10;
    }
    return Math.trunc((crimes < 100 ? 11 - crimes * 0.1 : 100 / crimes) * away);
  },

  // The spots on a fire station's Dalmatian (SIMSERV.DLL 0x10001a5c, the window's fourth row): two
  // thirds of the land value where the station stands.
  dalmatianSpots(building) {
    return Math.trunc(this.landValue(null, building.x, building.y) * (2 / 3));
  },

  // The city's crime as the game's crime layer gives it (+0x44), 0 to 255.
  crimeNow() {
    return this.crimeMean();
  },

  // The number of neighbours joined by road, by rail, by highway and by subway, added up (the
  // neighbours' layer, slots 0xbc, 0xc0, 0xd0, 0xd4: each counts the neighbours with one or more
  // connections of its kind).
  linkedNeighbours() {
    const all = this.city.neighbors;
    let n = 0;
    for (const there of all ? all.list : []) {
      for (const kind of ['road', 'rail', 'highway', 'subway']) {
        if ((there.counts[kind] || 0) > 0) {
          n++;
        }
      }
    }
    return n;
  },
};
