// Parades: the disaster layer's one happy event.  A petitioner asks the mayor to let the city hold
// its holiday's parade; a yes brings floats, a band and the crowds to a shopping street on the
// day.  Everything here is read from the game's code and settings (SIMDSTR.DLL, the parade's class
// 0xc4c90997, its constructor 0x1001eddd; SC3DisasterLayer.ini [ParadeEvent*]);
// docs/systems/PARADE-NOTES.md has every address and says what is an estimate.  The floats and
// the people watching are drawn by motion/parade.js; the petition is the petitioners' (sim/
// petitioners.js).
//
// The scheduler (0x10020e7e), as the advisers' update calls it, goes by a state:
//   1      ready: the petition comes once the tests pass (the date close enough to the
//          holiday, the funds, the population, shops wanted, the city's aura, a street to march)
//   13-18  asked: each call counts on; a yes in time makes it 19, else back to 1 at 18
//   19     agreed: within a week of the day the parade starts (or is put off, where no street is
//          left: "no route" on the ticker)
//   0      held: back to ready once MinMonthsBetweenEvents less PetitionerTiming months have gone
import { gameCountry } from '../assets/country.js';
import { AVENUE, WORN_STRAIGHT } from '../edit/tables.js';
import { gameNumber, rawSection } from '../formats/settings.js';
import { PARADE_PETITION, PETITION_HELD } from '../sim/advisers/petitioners.js';
import { mulberry } from '../sim/random.js';
import { between } from './fire.js';

// The parade's class: its key in the advisers' list of emergencies (SIMADV.DLL 0x10013597).
export const PARADE_KEY = 0xc4c90997;

// The holidays' headlines (SC3HolidaysStringsNewstickerTriggered, table 0x42c1ed2d): one of the
// two as the first float sets out (0x10021838), taken down as the last goes; and the one when the
// day comes and no street is left to march (0x1002115d).
export const PARADE_HEADLINES = [0x3e9, 0x3ea];

export const PARADE_NO_ROUTE = 0x3ed;

// The scheduler's states.
export const PARADE_READY = 1;

export const PARADE_ASKED = 0xd;

const PARADE_ASK_LAST = 0x12;

export const PARADE_AGREED = 0x13;

export const PARADE_HELD = 0;

// The game's figures where the settings file has none (the constructor 0x1001eddd).
const PARADE_DEFAULTS = {
  most: 1,
  roadTiles: 5,
  duration: 1000,
  cost: 100,
  pop: 100,
  commercial: 10,
  aura: 10,
  spectators: 3,
  timing: 4,
  gap: 11,
  chance: 100,
};

// [ParadeEventTunables] by the names the game asks for (0x10020726).
const PARADE_TUNABLES = {
  RoadTilesRequired: 'roadTiles',
  MaxParadeDuration: 'duration',
  ParadeCost: 'cost',
  MinPopulation: 'pop',
  MinCommercial: 'commercial',
  MinAura: 'aura',
  SpectatorDensity: 'spectators',
  PetitionerTiming: 'timing',
  MinMonthsBetweenEvents: 'gap',
  EventProbability: 'chance',
};

// The game's unit of the parade's time (DAT_1003a2a0): 20,000 microseconds, so MaxParadeDuration's
// 4,500 is 90 seconds and a float's 450 is 9.
export const PARADE_TIME_UNIT = 0.02;

// How fast the floats go, in tiles a second: the street program's script 48, op 200, drives the
// parade's vehicles at its own speed (STRTSIM.DLL 0x1000812c: 3e-5 of the game's speed units, 13,500
// on the 115,200-a-tile scale), not their table's 110,000.
export const PARADE_PACE = 13500 / 115200;

// The pieces a parade marches over (the piece's kind at +0x30, 0x1001ee68): a plain straight road,
// a T junction and a crossroads, as the road's final tiling table hands them out.  Which way a
// float goes straight through each, by its turn (the table: 0x1d turned 0 joins x-1 and x+1; the T
// turned 1 or 3 runs along x, 0 or 2 along y; the crossroads both).  The kind is not the piece's
// number: an avenue's half (0x2bc4) is of the straight kind, as Separation Anxiety's saved street
// shows (four of its eight tiles), and so, as an estimate, is a straight road worn to potholes.
const PLAIN_ROAD = 0x1d;

const PARADE_STRAIGHT = new Set([PLAIN_ROAD, AVENUE, ...WORN_STRAIGHT]);
const PLAIN_TEE = 0x27;
const PLAIN_CROSS = 0x2b;

// The zone a parade's street needs beside it: medium-density commercial (code 6), three tiles of it
// in the square of nine round the tile (0x1001f239).
const PARADE_ZONE = 6;

const PARADE_ZONE_LEAST = 3;

// The parade's name (%PARADENAME%) in SEStringsUI, by the country (SIMDSTR.DLL 0x1002b79c, a switch
// over the country's number, docs/systems/HOLIDAY-NOTES.md "The country").  Great Britain and the
// Netherlands have a line of [ParadeEventParadeConfigs] but no case there: their parade has no name.
export const PARADE_NAME = {
  br: 0x258, // 6, Carnival
  fr: 0x259, // 17, Techno
  de: 0x25a, // 19, Rosenmontagsumzug
  jp: 0x25b, // 31, New Years (Japan has no line of the settings)
  kr: 0x25c, // 32, Children's Day
  es: 0x25d, // 45, Cabalgata de Reyes
  se: 0x25e, // 46, May Day
  tw: 0x25f, // 49, National Day
  us: 0x260, // 54, Thanksgiving Day
};

// The parade's name for %PARADENAME% in the words of its petition and headlines (SEStringsUI), or
// '' where the files have none.
export const paradeName = (assets) =>
  ((assets && assets.uiText && assets.uiText.get(PARADE_NAME[paradeCountry(assets)])) || '').trim();

// The country the parade is for, as the game names it in its settings (the line of
// [ParadeEventParadeConfigs] 0x1001fa88 keeps): the game's country (assets/country.js).  The game has
// no line for Italy.
export const paradeCountry = (assets) => gameCountry(assets);

// One line of [ParadeEventParadeConfigs] ("11/25:247:8,10:1:2,3,4,5,6,7,8:9"), as 0x1001fa88 reads
// it: the holiday's month and day, the month the petitioner counts back from (the holiday's own,
// or the one before for a holiday in the first three days of its month), the music, how many
// floats in all (least, most), and the blocks the first float, the ones between and the last are
// drawn from.  Null where the line is not one.
export function readParadeConfig(text) {
  const parts = String(text).split(':');
  if (parts.length < 6) {
    return null;
  }
  const [m, d] = parts[0].split('/').map(gameNumber);
  if (!(m >= 1 && m <= 12 && d >= 1)) {
    return null;
  }
  const [least, most] = parts[2].split(',').map(gameNumber);
  const list = (part) =>
    part
      .split(',')
      .map(gameNumber)
      .filter((n) => n > 0);
  return {
    month: m,
    day: d,
    // the holiday as the game counts days: 31 to a month
    word: (m - 1) * 31 + (d - 1),
    ask: d > 3 ? m : m === 1 ? 12 : m - 1,
    sound: gameNumber(parts[1]),
    least: least || 1,
    most: Math.max(least || 1, most || least || 1),
    head: list(parts[3]),
    middle: list(parts[4]),
    tail: list(parts[5]),
  };
}

// The parade's settings (0x10020726): the tunables, the blocks (each a vehicle and how long the
// next waits behind it, in seconds: the number is read as the game reads one, so that "450 ;horses"
// is hexadecimal, 0x450, and "450 ;pig" is not) and the country's config.
export function readParadeSettings(assets, country = paradeCountry(assets)) {
  const lines = assets && assets.ini ? assets.ini.get('sc3disasterlayer.ini') : null;
  const set = { ...PARADE_DEFAULTS, blocks: new Map(), config: null, country };
  for (const [key, value] of rawSection(lines, 'ParadeEvent')) {
    if (gameNumber(key) >>> 0 === PARADE_KEY) {
      set.most = gameNumber(value);
    }
  }
  for (const [key, value] of rawSection(lines, 'ParadeEventTunables')) {
    if (PARADE_TUNABLES[key]) {
      set[PARADE_TUNABLES[key]] = gameNumber(value);
    }
  }
  for (const [key, value] of rawSection(lines, 'ParadeEventParadeBlocks')) {
    const comma = value.indexOf(',');
    if (comma < 0) {
      continue;
    }
    set.blocks.set(gameNumber(key), {
      type: gameNumber(value.slice(0, comma)),
      wait: gameNumber(value.slice(comma + 1).trim()) * PARADE_TIME_UNIT,
    });
  }
  for (const [key, value] of rawSection(lines, 'ParadeEventParadeConfigs')) {
    if (key.trim().toLowerCase() === country) {
      set.config = readParadeConfig(value);
    }
  }
  set.ok = !!(lines && set.config && set.blocks.size);
  return set;
}

// Whether a float goes straight through the road piece `piece` along x (axis 0) or along y (1).
export function paradeThrough(piece, axis) {
  if (!piece) {
    return false;
  }
  const rot = piece.pos >>> 30;
  if (piece.id === PLAIN_CROSS) {
    return true;
  }
  if (PARADE_STRAIGHT.has(piece.id)) {
    return (rot & 1) === axis;
  }
  if (piece.id === PLAIN_TEE) {
    return (rot & 1) === 1 - axis;
  }
  return false;
}

// The headings of a parade (the byte the game keeps, in eighths of a turn) and the step each
// takes: 0 toward x-1, 8 toward y-1, 0x10 toward x+1, 0x18 toward y+1.
export const PARADE_STEP = { 0: [-1, 0], 8: [0, -1], 0x10: [1, 0], 0x18: [0, 1] };

// Methods of Sim (see ../sim/sim.js).
export const parading = {
  // The scheduler as the city's file left it (city/parade-record.js), ready where it keeps none.
  startParades(seed) {
    this.paradeSettings = readParadeSettings(this.editor.assets);
    this.paradeRnd = mulberry(seed >>> 0);
    const saved = this.city.paradeSaved;
    this.parade = {
      state: saved ? saved.state : PARADE_READY,
      last: saved ? saved.last : 0,
      route: saved && saved.route ? { ...saved.route } : null,
      running: null,
    };
    // a parade under way as the city was saved marches again from its start (0x1001ed8a)
    if (saved && saved.running && saved.route && this.paradeSettings.ok) {
      this.placeParade(saved.route);
    }
  },

  // A whole number below n (the game's random).
  paradeRandom(n) {
    return Math.min(n - 1, Math.floor(this.paradeRnd() * n));
  },

  // Whether a parade is marching.
  paradeOn() {
    return !!(this.parade && this.parade.running);
  },

  // The tiles the parade marches over while it does (closed to the rest of the traffic: 0x1001ef81),
  // as y * N + x, or null.
  paradeClosed() {
    return this.parade && this.parade.running ? this.parade.running.closed : null;
  },

  // ----- the street -----
  // Whether a float can go straight on along `axis` (0 x, 1 y) through tile (x, y) (0x1001f0dc,
  // 0x1001f18a): a road tile of the three kinds, turned that way.
  paradeAlong(x, y, axis) {
    return paradeThrough(this.roadPieceAt(x, y), axis);
  },

  // The road piece on a tile, or null: a piece of the road network alone.
  roadPieceAt(x, y) {
    const piece = this.editor.pieceAt(x, y);
    if (!piece) {
      return null;
    }
    const kinds = this.editor.kindsOf(piece.id);
    return kinds.length === 1 && kinds[0] === 'road' ? piece : null;
  },

  // Whether a tile can be where a parade starts (0x1001f239): a road a float goes straight through,
  // where the aura is MinAura or more (the game compares without a sign: any aura under nothing
  // passes) and with three tiles of medium-density shops in the nine round it.  Returns the axes
  // it goes straight along, [x?, y?].
  paradeStartAt(x, y) {
    const set = this.paradeSettings;
    const along = [this.paradeAlong(x, y, 0), this.paradeAlong(x, y, 1)];
    if (!along[0] && !along[1]) {
      return null;
    }
    const aura = Math.trunc(this.auraAt(x, y));
    if (aura >= 0 && aura < set.aura) {
      return null;
    }
    let shops = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (this.city.zoneAt(x + dx, y + dy) === PARADE_ZONE) {
          shops++;
        }
      }
    }
    return shops >= PARADE_ZONE_LEAST ? along : null;
  },

  // Where a parade can march (0x100203da): the street nearest a tile drawn at random, looked for
  // ring by ring round it (the game's spiral, 0x10005b17), else nearest the middle of the map.
  // { x, y, dir, x0, y0, x1, y1 }: where it starts, its heading (PARADE_STEP) and the tiles it
  // covers, or null.
  paradeRoute() {
    const N = this.N;
    const fromX = this.paradeRandom(N);
    const fromY = this.paradeRandom(N);
    return this.paradeRouteFrom(fromX, fromY) || this.paradeRouteFrom(N >> 1, N >> 1);
  },

  // The route nearest (px, py) (0x1001f239), looked for over the map but its edge.  The order of
  // the tiles within one ring is an estimate (the iterator was read to its start).
  paradeRouteFrom(px, py) {
    const N = this.N;
    const lo = 1;
    const hi = N - 2;
    const far = Math.max(px - lo, hi - px, py - lo, hi - py);
    for (let r = 0; r <= far; r++) {
      for (let dy = -r; dy <= r; dy++) {
        const y = py + dy;
        if (y < lo || y > hi) {
          continue;
        }
        const edge = dy === -r || dy === r;
        for (let dx = -r; dx <= r; dx += edge ? 1 : 2 * r || 1) {
          const x = px + dx;
          if (x < lo || x > hi) {
            continue;
          }
          const route = this.paradeRouteAt(x, y);
          if (route) {
            return route;
          }
        }
      }
    }
    return null;
  },

  // The route that starts at (x, y), or null: the axis it goes along (one of the two at random
  // where it can go either way), a heading at random, and RoadTilesRequired tiles to march over
  // that way, the first counted.
  paradeRouteAt(x, y) {
    const along = this.paradeStartAt(x, y);
    if (!along) {
      return null;
    }
    const N = this.N;
    const axis = along[0] && along[1] ? this.paradeRandom(2) : along[0] ? 0 : 1;
    const back = this.paradeRandom(2) === (axis === 0 ? 1 : 0);
    const dir = axis === 0 ? (back ? 0 : 0x10) : back ? 8 : 0x18;
    const [sx, sy] = PARADE_STEP[dir];
    let count = 0;
    for (
      let tx = x + sx, ty = y + sy;
      tx >= 1 && ty >= 1 && tx <= N - 2 && ty <= N - 2 && this.paradeAlong(tx, ty, axis);
      tx += sx, ty += sy
    ) {
      count++;
    }
    if (count + 1 < this.paradeSettings.roadTiles) {
      return null;
    }
    const ex = x + sx * count;
    const ey = y + sy * count;
    return {
      x,
      y,
      dir,
      x0: Math.min(x, ex),
      y0: Math.min(y, ey),
      x1: Math.max(x, ex),
      y1: Math.max(y, ey),
    };
  },

  // ----- the scheduler -----
  // One call of the scheduler (0x10020e7e), once a day (the advisers' update calls it; how often
  // that runs was not traced: see the notes).  Returns what came of it, or null:
  //   asked     the petitioner came
  //   started   the parade set out ({ route, news })
  //   noRoute   the day came and no street was left (news: the headline)
  paradeDay() {
    const set = this.paradeSettings;
    const p = this.parade;
    if (!set || !set.ok || !p || this.scenario) {
      return null;
    }
    if (p.running) {
      return null;
    }
    const { y, m, d } = this.date;
    const months = y * 12 + m;
    const config = set.config;
    if (p.state === PARADE_READY) {
      if (this.paradeRandom(100) > set.chance) {
        return null;
      }
      const ahead = (((config.ask - m) % 12) + 12) % 12;
      if (ahead > set.timing || d >= 7 || !this.paradeWanted()) {
        return null;
      }
      const route = this.paradeRoute();
      if (!route) {
        return null;
      }
      p.route = route;
      this.petition(PARADE_PETITION, PETITION_HELD, set.timing);
      p.state = PARADE_ASKED;
      return { asked: true };
    }
    if (p.state >= PARADE_ASKED && p.state < PARADE_ASK_LAST) {
      p.state++;
      return null;
    }
    if (p.state === PARADE_ASK_LAST) {
      p.state = PARADE_READY;
      return null;
    }
    if (p.state === PARADE_AGREED) {
      // the holiday this year (last year's for a December holiday seen in January), as the game
      // counts days: 31 to a month
      let off = (m - 1) * 31 + (d - 1) - config.word;
      if (m === 1 && config.month === 12) {
        off += 12 * 31;
      }
      if (Math.abs(off) < 7) {
        p.last = months;
        return this.startParade();
      }
      return null;
    }
    if (p.state === PARADE_HELD) {
      if (months - p.last >= set.gap - set.timing) {
        p.state = PARADE_READY;
      }
      return null;
    }
    p.state = PARADE_READY;
    return null;
  },

  // The tests of the city the petition waits on (0x10020e7e): the funds over the parade's cost,
  // the population over MinPopulation, shops wanted at MinCommercial or more and the city's aura
  // at MinAura or more (both compared without a sign, so that anything under nothing passes too).
  paradeWanted() {
    const set = this.paradeSettings;
    const funds = this.city.funds;
    if (funds !== null && funds !== undefined && !(funds > set.cost)) {
      return false;
    }
    const pop = this.stats ? this.stats.pop : 0;
    if (!(pop > set.pop)) {
      return false;
    }
    const shops = this.valves && this.valves.c ? Math.trunc(this.valves.c.value) : 0;
    if (shops >= 0 && shops < set.commercial) {
      return false;
    }
    const aura = this.valvesRun ? Math.trunc(this.cityAura()) : 0;
    return aura < 0 || aura >= set.aura;
  },

  // The mayor's yes (the parade's interface, +0x18): agreed, if the petition is still being asked.
  acceptParade() {
    const p = this.parade;
    if (p && p.state >= PARADE_ASKED && p.state <= PARADE_ASK_LAST) {
      p.state = PARADE_AGREED;
      return true;
    }
    return false;
  },

  // The day has come (0x1001ec25): a street is found again and the parade set out on it, for its
  // cost; where none is left the ticker says so and the parade waits on.  Returns { started,
  // news } or { noRoute, news }, or null where it cannot be paid for.
  startParade() {
    const set = this.paradeSettings;
    const p = this.parade;
    const funds = this.city.funds;
    if (p.running || (funds !== null && funds !== undefined && !(funds > set.cost))) {
      return null;
    }
    const route = this.paradeRoute();
    if (!route) {
      return { noRoute: true, news: [['base', PARADE_NO_ROUTE]] };
    }
    p.route = route;
    const news = this.placeParade(route);
    p.state = PARADE_HELD;
    if (funds !== null && funds !== undefined) {
      this.city.funds -= set.cost;
    }
    return { started: route, news };
  },

  // ----- the procession -----
  // Sets the parade out on its route (0x10020516): the street closed, the first float drawn from
  // the head blocks, and the number of floats in all drawn between the config's least and most.
  // Returns the headline put up as the first float sets out.
  placeParade(route) {
    const set = this.paradeSettings;
    const config = set.config;
    const N = this.N;
    const closed = new Set();
    for (let y = route.y0; y <= route.y1; y++) {
      for (let x = route.x0; x <= route.x1; x++) {
        closed.add(y * N + x);
      }
    }
    const headline = PARADE_HEADLINES[this.paradeRandom(PARADE_HEADLINES.length)];
    const length = Math.max(route.x1 - route.x0, route.y1 - route.y0);
    this.parade.running = {
      route,
      closed,
      // seconds since it set out
      time: 0,
      // the floats still to come after the first
      left: between(this.paradeRnd, config.least, config.most + 1) - 1,
      blocks: [],
      sent: 0,
      headline,
      sound: config.sound,
      // how far a float goes before the street ends under it: from the middle of the first tile
      // to the middle of the last
      reach: length,
      // the tiles the floats have reached, each with how many are on it now (motion/parade.js)
      onTiles: new Map(),
    };
    this.sendFloat(config.head);
    return [['base', headline, PARADE_KEY]];
  },

  // Sends the next float out at the start, drawn from `list` (indexes of the blocks).
  sendFloat(list) {
    const run = this.parade.running;
    const index = list.length ? list[this.paradeRandom(list.length)] : 0;
    const block = this.paradeSettings.blocks.get(index);
    run.blocks.push({
      type: block ? block.type : 0,
      wait: block ? block.wait : 0,
      born: run.time,
      gone: false,
      n: run.sent++,
    });
  },

  // The parade's time goes on by `seconds` (as the disasters', while the clock runs: app/
  // disasters.js): a float goes after MaxParadeDuration or at the end of the street, the next sets
  // out once the last has waited its block's time (the middle blocks while more are to come, then
  // a tail block), and when the last float has gone the street opens and the headline comes down.
  // Returns { dropped, over } or null.
  paradeTick(seconds) {
    const run = this.parade && this.parade.running;
    if (!run) {
      return null;
    }
    const set = this.paradeSettings;
    run.time += seconds;
    const longest = set.duration * PARADE_TIME_UNIT;
    for (const block of run.blocks) {
      const age = run.time - block.born;
      if (!block.gone && (age >= longest || age * PARADE_PACE >= run.reach)) {
        block.gone = true;
      }
    }
    const newest = run.blocks[run.blocks.length - 1];
    if (run.left > 0 && run.time - newest.born >= newest.wait) {
      run.left--;
      this.sendFloat(run.left > 0 ? set.config.middle : set.config.tail);
    }
    if (run.left > 0 || run.blocks.some((block) => !block.gone)) {
      return { dropped: [], over: false };
    }
    this.parade.running = null;
    return { dropped: [['base', run.headline]], over: true };
  },

  // Where the parade is, for Go To Disaster: its head float, or its start.
  paradePoint() {
    const run = this.parade && this.parade.running;
    if (!run) {
      return null;
    }
    const { route } = run;
    const [sx, sy] = PARADE_STEP[route.dir];
    const head = run.blocks.find((block) => !block.gone);
    const along = head ? Math.min(run.reach, (run.time - head.born) * PARADE_PACE) : 0;
    return { x: route.x + 0.5 + sx * along, y: route.y + 0.5 + sy * along };
  },

  // The scheduler as the city's file keeps it (city/parade-record.js).
  paradeToSave() {
    const p = this.parade;
    if (!p) {
      return null;
    }
    return {
      state: p.state,
      running: !!p.running,
      config: 0,
      route: p.route ? { ...p.route } : null,
      last: p.last,
    };
  },
};
