// Inventions: what may be built comes with the years.  Three of the game's advisers keep a list of
// what they look after with the year it is invented (docs/systems/INVENTION-NOTES.md):
//  - Utilities (Advisor-Utilities.ini [POWER_BUILDINGS], then [WATER_BUILDINGS]): "12113=GasPlant
//    ;1955;31", the kind, a name, the year (0 from the start) and the advice it gives;
//  - Environment (Advisor-Environment.ini [GARBAGE_BUILDINGS]), the same three columns;
//  - Transportation (Advisor-Transportation.ini [TRANSPORTATION_ADVANCEMENTS]): the years of the
//    subway, the bus stop, the airport and the highway, each with the menu items it opens.
// When a city is opened or begun, everything whose year has come is there at once (SIMADV.DLL
// 0x1001a3ec utilities, 0x10010f37 environment, 0x10017528 transportation).  After that each
// adviser, when it looks (here once a month, an estimate), draws a number under 100 and only on
// one under 10 makes the first thing on its list whose year has come and that it does not have
// yet available, and says so (0x1001a4ae, 0x10010fc9, 0x1001725d).  So a thing comes a year or so
// after its year, as the longplays' headlines show.  The power plants' menu also leaves the
// nuclear plant out while the Nuclear Free Zone ordinance is in force (0x1001c69c).
import { parseIni } from '../../formats/settings.js';
import { mulberry } from '../random.js';

// The chance in 100 an adviser's look brings its next invention (the draw at 0x1001a4e1).
export const INVENT_CHANCE = 10;

// The nuclear power plant's kind, which the Nuclear Free Zone takes off the menu.
const NUCLEAR_PLANT_KIND = 12115;

// What each of the Transportation adviser's four years opens, in the order the adviser looks at
// them, with its key in Advisor-Transportation.ini and the year if the file has none (the
// adviser's own defaults, 0x10015768: 0x776, 0x780, 0x78a, 0x794): the menus' items it enables
// (MenuItem.INI) are the subway's three, the bus stop, the airport zone, and the highway with
// its on-ramps.  `advice` is the message the adviser gives when it comes (the numbers it passes
// to 0x1001da8e at 0x1001729f..0x10017340: the headline, heading and words of that number in the
// adviser text tables).
const TRANSPORT_INVENTIONS = [
  {
    key: 'SUBWAY_AVAILABLE',
    year: 1910,
    name: 'Subway',
    advice: 99,
    tools: ['subway'],
    kinds: [12360, 12361],
  },
  {
    key: 'BUS_STATION_AVAILABLE',
    year: 1920,
    name: 'Bus Stop',
    advice: 100,
    tools: [],
    kinds: [12210],
  },
  {
    key: 'AIRPORT_AVAILABLE',
    year: 1930,
    name: 'Airport',
    advice: 135,
    tools: ['zone:14'],
    kinds: [],
  },
  {
    key: 'HIGHWAY_AVAILABLE',
    year: 1940,
    name: 'Highway',
    advice: 272,
    tools: ['highway'],
    kinds: [],
  },
];

// The three advisers' lists, read from their settings files: { advisers: [[item]...], ok }, each
// item { name, year, advice, adviser, tools, kinds }, `adviser` the one who says it comes
// ('utilities', 'environment', 'transportation').  The order within a list is the file's (the order
// the adviser looks in).
export function readInventions(assets) {
  const lines = (name) => (assets.ini && assets.ini.get(name)) || [];
  const listed = (file, sections) => {
    const out = [];
    let section = null;
    for (const line of lines(file)) {
      const heading = line.match(/^\s*\[(.+?)\]/);
      if (heading) {
        section = heading[1];
        continue;
      }
      const match =
        sections.includes(section) && line.match(/^\s*(\d+)\s*=([^;]*);\s*(\d+)\s*;\s*(\d+)/);
      if (match) {
        out.push({
          name: match[2].trim(),
          year: +match[3],
          advice: +match[4],
          adviser: file === 'advisor-utilities.ini' ? 'utilities' : 'environment',
          tools: [],
          kinds: [+match[1]],
          section,
        });
      }
    }
    // the power list is looked at before the water list (0x1001a4f4, 0x1001a526)
    return sections.flatMap((s) => out.filter((item) => item.section === s));
  };
  const transport = parseIni(lines('advisor-transportation.ini')).TRANSPORTATION_ADVANCEMENTS;
  const moving = TRANSPORT_INVENTIONS.map((item) => {
    const year = transport ? parseInt(transport.get(item.key), 10) : NaN;
    return { ...item, year: isNaN(year) ? item.year : year, adviser: 'transportation' };
  });
  const advisers = [
    listed('advisor-utilities.ini', ['POWER_BUILDINGS', 'WATER_BUILDINGS']),
    listed('advisor-environment.ini', ['GARBAGE_BUILDINGS']),
    moving,
  ];
  return { advisers, ok: advisers[0].length > 0 };
}

export const inventing = {
  // Sets up the advisers' lists for the city just read or begun: everything whose year has come
  // is there already, or everything at all when `all` (inventAll).
  startInventions(seed, all = false) {
    this.inventions = readInventions(this.editor.assets);
    this.inventRnd = mulberry((seed ^ 0x1f3a7c55) >>> 0);
    const year = this.date.y;
    for (const list of this.inventions.advisers) {
      for (const item of list) {
        item.available = item.year <= year;
      }
    }
    this.inventedBy = null;
    if (all) {
      this.inventAll();
    }
  },

  // Makes everything available whatever the year.  The game has a switch of this kind for each of
  // its three lists of buildings, read when it fills the power, water and garbage menus (SIMADV
  // 0x1001c6be, 0x1001c7f7, 0x100115b2: the settings 0xc2fa8e82, 0x42fa93fe and 0xc2faa2f5, most
  // likely its cheat codes for them); here it covers the transport list too.  The checks and the
  // tests use it to build in an early city (the page's ?invented).
  inventAll() {
    for (const list of this.inventions.advisers) {
      for (const item of list) {
        item.available = true;
      }
    }
  },

  // An adviser's look: each one draws, and on a draw under INVENT_CHANCE makes the first thing on
  // its list that is due and not there yet available.  Returns what came, [item], empty if none.
  inventionMonth() {
    const year = this.date.y;
    const came = [];
    for (const list of this.inventions.advisers) {
      if (Math.floor(this.inventRnd() * 100) >= INVENT_CHANCE) {
        continue;
      }
      const item = list.find((thing) => !thing.available && thing.year <= year);
      if (item) {
        item.available = true;
        came.push(item);
      }
    }
    if (came.length) {
      this.inventedBy = null;
    }
    return came;
  },

  // The adviser's item for a kind of building or a tool ('subway', 'highway', 'zone:14'), or null
  // when nothing waits on a year for it.
  inventionFor(what) {
    if (!this.inventedBy) {
      this.inventedBy = new Map();
      for (const list of this.inventions.advisers) {
        for (const item of list) {
          for (const key of [...item.kinds, ...item.tools]) {
            this.inventedBy.set(key, item);
          }
        }
      }
    }
    return this.inventedBy.get(what) || null;
  },

  // Why a kind of building or a tool may not be used yet, as words for the player, or null when
  // it may: not invented yet, or (the nuclear plant) kept off the menu by the Nuclear Free Zone.
  whyNotInvented(what) {
    if (what === NUCLEAR_PLANT_KIND && this.enacted('nuclearFree')) {
      return 'the Nuclear Free Zone ordinance is in force';
    }
    const item = this.inventionFor(what);
    if (!item || item.available || this.cheatOpens(item.section)) {
      return null;
    }
    return item.year > this.date.y
      ? 'not invented yet: it comes in ' + item.year + ' at the earliest'
      : 'not invented yet: its year (' + item.year + ') has come, and it may be any month now';
  },

  // The things invented so far and those still to come, for the page: [{ name, year, available }]
  // in each adviser's order.
  inventionList() {
    return this.inventions.advisers.flat().map(({ name, year, available }) => ({
      name,
      year,
      available,
    }));
  },
};
