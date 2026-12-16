// Whirlpools: when one comes, where on the water, how it drifts, and the marinas and seaports it
// swallows.
//
// The rules are the game's own, read from its code (Apps/SIMDSTR.DLL for the disaster, SIMSPR.DLL
// for the swirl that moves), with the numbers of Apps/Sys/SYS.PAK (SimTune.INI).
// docs/systems/TORNADO-WHIRLPOOL-NOTES.md has the addresses and says which parts are a reading and
// which are estimates.  In short:
//  - With disasters on, once a month: when no whirlpool is out and 24 months (of 30 days) have
//    passed since the last, one comes with a chance of 83 in 10,000.  About one in twelve years.
//  - It comes on open water: where the 9 by 9 tiles round it are all water, near a marina or a
//    seaport where it can.  The ticker carries three warnings first, 20 ticks apart; the game holds
//    the clock once it is in sight.  From the Disasters menu it comes at once.
//  - It drifts slowly, only where the 9 by 9 tiles round it stay water, and turns where they do not.
//  - Every marina and seaport building within 7 tiles of it is swallowed: taken off the map.
//  - A road, rail, highway or power line over the water near it is wrecked: the bridge it is on
//    goes.  The ships and boats near it are caught and sucked under (motion/whirled.js).
//  - It lasts 80 to 125 ticks, then closes up and is gone.
import { FIRE_TICK, between } from './fire.js';
import { MARINA } from '../sim/growth/parks.js';
import { SEAPORT } from '../sim/transport/ports.js';
import { mulberry } from '../sim/random.js';
import { readTunables } from './wreck.js';

// The whirlpool's figures in SimTune.INI [Tunables], by their keys there, each with the value the
// game's code falls back on.  SIMDSTR.DLL 0x1001c110 reads them.
const WHIRLPOOL_TUNABLES = {
  most: ['0x24860901', 1],
  gap: ['0x24860902', 24],
  sizeLeast: ['0x24860904', 25],
  sizeMost: ['0x24860905', 85],
  chance: ['0x24860906', 83],
  reach: ['0x24860907', 7],
  warn0: ['0x2486090e', 0],
  warn1: ['0x2486090f', 20],
  warn2: ['0x24860910', 40],
  appear: ['0x24860911', 60],
  lasts: ['0x24860912', 100],
  speed: ['0x24860914', 60],
};

// The monthly chance is out of this many (SIMDSTR.DLL 0x1001c6fd), and the gap is in months of
// this many days.
const POOL_CHANCE_OF = 10000;
const POOL_MONTH_DAYS = 30;

// A whirlpool lasts its figure times a share drawn from 0.8 to 1.25 (SIMDSTR.DLL 0x1001d156).
const POOL_LASTS_SPREAD = [0.8, 1.25];

// Its size is its figure over ten (SIMDSTR.DLL 0x1001bfa1): 2.5 to 8.5.
const POOL_SIZE_UNIT = 10;

// It moves only where the tiles this far round it, each way, are all water: a block of 9 by 9
// (SIMSPR.DLL 0x100363e1); where they are not it tries 14 other headings (0x10036317).
const POOL_OPEN = 4;
const POOL_HEADINGS = 14;

// Its heading as it appears, in the game's x and z (SIMSPR.DLL 0x100360e9); the game's x runs the
// other way to this map's.  Its speed figure is thousandths of a step (1/256 of a tile) a
// millisecond.
const POOL_HEADING = [-0.5, 0.125];
const POOL_SPEED_UNIT = 256;

// The ticker's headlines, by their numbers in Apps/Res/Text/<language>/
// SC3MBEStringsNewstickerTriggered.IXF (SIMDSTR.DLL 0x1001d38c): three warnings, and two for a
// whirlpool that is gone.
const POOL_WARNINGS = [0x70, 0x71, 0x72];
const POOL_GONE = [0x76, 2];

// which of the ticker's files the headlines are in (assets.js)
const POOL_TICKER = 'mbe';

// the building families it swallows (SIMDSTR.DLL 0x1001c7f0)
const POOL_SWALLOWS = [SEAPORT, MARINA];

// The red "WEATHER ALERT!" headlines while it is in sight (0x73 to 0x75) are the advisers': they
// come off the ticker as it goes (alerts.js).

// The swirl looks for a network piece over water within this many 256ths of a tile of its middle
// each way (SIMSPR.DLL 0x10037b73, the 400 * 3 at 0x10072a0c), column by column, and the first it
// finds is wrecked (SIMDSTR.DLL 0x1001da8f, message 0x6491d944): the occupant at the tile is
// destroyed as a disaster destroys one (0x1001dfed), with sound 239 there ("WhirlpoolDestroysBridge")
// and splashes along the span (0x1001d7c8: the tiles of network over water along x or along y).
const POOL_BRIDGE_REACH = 1200;
const POOL_BRIDGE_UNIT = 256;
// at most this many splashes along a span (0x1001da8f)
const POOL_SPAN_SPLASHES = 10;

// ----- estimates (not in the game's files or code) -----

// The game looks for its site among open stretches of water of at least 8 by 8 and takes one with
// a marina or a seaport in it where it can (SIMDSTR.DLL 0x1001c924, 0x1001e2ab).  Here: an open
// tile within this many tiles of one, where there is such a tile.
const POOL_NEAR_PORT = 16;

// The swirl's drawings run at a tenth of a second (as the tornado's: SIMSPR.DLL); it opens and
// closes in eleven of them, here two ticks.
const POOL_CLOSING_TICKS = 2;

// Everything the whirlpool reads from the settings files, in one object.
function readWhirlpool(assets) {
  const read = readTunables(assets, WHIRLPOOL_TUNABLES);
  return {
    ok: read.found > 0,
    most: read.most,
    // days between two whirlpools at the least, and the chance each month after that
    gap: read.gap * POOL_MONTH_DAYS,
    chance: read.chance,
    size: [read.sizeLeast / POOL_SIZE_UNIT, read.sizeMost / POOL_SIZE_UNIT],
    // tiles each way round it that it reaches
    reach: read.reach,
    // ticks (from the start) of the three warnings, and of its coming into sight
    warn: [read.warn0, read.warn1, read.warn2],
    appear: read.appear,
    lasts: read.lasts,
    // tiles a second
    speed: read.speed / POOL_SPEED_UNIT,
  };
}

// Methods of Sim (see ./sim.js).
export const whirling = {
  startWhirlpools(seed) {
    this.whirlSettings = readWhirlpool(this.editor.assets);
    this.whirlRnd = mulberry(seed >>> 0);
    // the whirlpools of now
    this.whirlpools = [];
    // the day the last one came (none yet: the game counts from the start)
    this.whirlDay = this.day;
    this.whirlCount = 0;
    this.swallowed = 0;
  },

  // Whether the 9 by 9 tiles round a point are all water, inside the map.
  openWater(x, y) {
    const editor = this.editor;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    for (let j = -POOL_OPEN; j <= POOL_OPEN; j++) {
      for (let i = -POOL_OPEN; i <= POOL_OPEN; i++) {
        if (!editor.inside(tx + i, ty + j) || !editor.wet(tx + i, ty + j)) {
          return false;
        }
      }
    }
    return true;
  },

  // Where a whirlpool may come: a tile of open water, near a marina or a seaport where there is
  // one.  Returns [x, y] or null.
  whirlSite() {
    const N = this.N;
    // how many tiles of water there are above and to the left of each corner, so that a block of
    // tiles is all water when its count is its size
    const sums = new Int32Array((N + 1) * (N + 1));
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        sums[(y + 1) * (N + 1) + x + 1] =
          (this.editor.wet(x, y) ? 1 : 0) +
          sums[y * (N + 1) + x + 1] +
          sums[(y + 1) * (N + 1) + x] -
          sums[y * (N + 1) + x];
      }
    }
    const side = 2 * POOL_OPEN + 1;
    const open = [];
    for (let y = POOL_OPEN; y < N - POOL_OPEN; y++) {
      for (let x = POOL_OPEN; x < N - POOL_OPEN; x++) {
        const x0 = x - POOL_OPEN;
        const y0 = y - POOL_OPEN;
        const count =
          sums[(y0 + side) * (N + 1) + x0 + side] -
          sums[y0 * (N + 1) + x0 + side] -
          sums[(y0 + side) * (N + 1) + x0] +
          sums[y0 * (N + 1) + x0];
        if (count === side * side) {
          open.push([x, y]);
        }
      }
    }
    if (!open.length) {
      return null;
    }
    const ports = this.city.buildings.filter((b) => POOL_SWALLOWS.includes(b.fam));
    const near = open.filter(([x, y]) =>
      ports.some((b) => Math.max(Math.abs(b.x - x), Math.abs(b.y - y)) <= POOL_NEAR_PORT),
    );
    const from = near.length ? near : open;
    return from[between(this.whirlRnd, 0, from.length)];
  },

  // Once a month, with disasters on (SIMDSTR.DLL 0x1001c6fd).
  whirlMonth() {
    const set = this.whirlSettings;
    if (!this.disasters || !set.ok || this.whirlpools.length >= set.most) {
      return null;
    }
    if (this.day - this.whirlDay <= set.gap) {
      return null;
    }
    if (between(this.whirlRnd, 0, POOL_CHANCE_OF) >= set.chance) {
      return null;
    }
    return this.startWhirlpool(true);
  },

  // Starts a whirlpool (SIMDSTR.DLL 0x1001bf75).  One that comes by itself has its warnings first;
  // one from the Disasters menu opens at the next tick, paused or not.  Returns it, or null where there is no open
  // water or the most are out already.
  startWhirlpool(self = false) {
    const set = this.whirlSettings;
    const rnd = this.whirlRnd;
    if (this.whirlpools.length >= set.most) {
      return null;
    }
    const site = this.whirlSite();
    if (!site) {
      return null;
    }
    const size = set.size[0] + rnd() * (set.size[1] - set.size[0]);
    const whirl = {
      x: site[0] + 0.5,
      y: site[1] + 0.5,
      dx: POOL_HEADING[0] * set.speed,
      dy: POOL_HEADING[1] * set.speed,
      size,
      lasts: Math.round(
        set.lasts * (POOL_LASTS_SPREAD[0] + rnd() * (POOL_LASTS_SPREAD[1] - POOL_LASTS_SPREAD[0])),
      ),
      // 0 to 2: warnings given; 3: about to open; 'open', 'closing'
      stage: self ? 0 : 3,
      ticks: self ? 0 : set.appear,
      shown: false,
      // one from the menu runs in the player's own time even with the clock stopped
      menu: !self,
      swallowed: 0,
      age: 0,
      // the buildings it has just swallowed, for their splash: [x, y, tick]
      splashes: [],
    };
    whirl.px = whirl.x;
    whirl.py = whirl.y;
    this.whirlpools.push(whirl);
    this.whirlDay = this.day;
    this.whirlCount++;
    return whirl;
  },

  whirlNews([first, count]) {
    return [POOL_TICKER, first + between(this.whirlRnd, 0, count)];
  },

  // A drift of one tick: on where the water stays open, or on one of the other headings that
  // keeps it so (an even turn each, both ways in turn from the nearest), or not at all.
  whirlDrift(whirl) {
    whirl.px = whirl.x;
    whirl.py = whirl.y;
    const speed = Math.hypot(whirl.dx, whirl.dy);
    const angle = Math.atan2(whirl.dy, whirl.dx);
    for (let k = 0; k <= POOL_HEADINGS; k++) {
      const turn = (Math.ceil(k / 2) * (k % 2 ? 1 : -1) * 2 * Math.PI) / (POOL_HEADINGS + 1);
      const dx = Math.cos(angle + turn) * speed;
      const dy = Math.sin(angle + turn) * speed;
      const x = whirl.x + dx * FIRE_TICK;
      const y = whirl.y + dy * FIRE_TICK;
      if (this.openWater(x, y)) {
        whirl.x = x;
        whirl.y = y;
        whirl.dx = dx;
        whirl.dy = dy;
        return;
      }
    }
  },

  // The marinas and seaport buildings within reach of it are swallowed (SIMDSTR.DLL 0x1001d589:
  // every tile from 7 back to 6 on, each way).
  whirlSwallow(whirl) {
    const reach = this.whirlSettings.reach;
    const tx = Math.floor(whirl.x);
    const ty = Math.floor(whirl.y);
    const caught = this.city.buildings.filter(
      (b) =>
        POOL_SWALLOWS.includes(b.fam) &&
        b.x + (b.w || 1) - 1 >= tx - reach &&
        b.x < tx + reach &&
        b.y + (b.d || 1) - 1 >= ty - reach &&
        b.y < ty + reach,
    );
    let count = 0;
    for (const b of caught) {
      if (this.wreckingBy(whirl, () => this.sweepAway(b))) {
        count++;
        whirl.splashes.push([b.x + (b.w || 1) / 2, b.y + (b.d || 1) / 2, whirl.age]);
      }
    }
    whirl.swallowed += count;
    this.swallowed += count;
    return count;
  },

  // A tile of network over water: a piece on it, the water at or above the land at a corner
  // (the DirtBag's IsWater, as the swirl asks it).
  bridgeTile(x, y) {
    const editor = this.editor;
    return editor.inside(x, y) && !!editor.pieceAt(x, y) && editor.touchesWater(x, y);
  },

  // The first network piece over water in the swirl's square is wrecked, with the bridge it is on
  // (SIMSPR.DLL 0x10037b73, SIMDSTR.DLL 0x1001da8f).  Returns [x, y] of the tile, or null.
  whirlBridge(whirl) {
    const reach = POOL_BRIDGE_REACH / POOL_BRIDGE_UNIT;
    const x0 = Math.floor(whirl.x - reach);
    const x1 = Math.floor(whirl.x + reach);
    const y0 = Math.floor(whirl.y - reach);
    const y1 = Math.floor(whirl.y + reach);
    for (let x = x0; x < x1; x++) {
      for (let y = y0; y < y1; y++) {
        if (!this.bridgeTile(x, y)) {
          continue;
        }
        // the span: the tiles of network over water along x, or failing that along y
        const span = (dx, dy) => {
          const tiles = [[x, y]];
          for (const s of [-1, 1]) {
            for (let i = 1; this.bridgeTile(x + dx * s * i, y + dy * s * i); i++) {
              tiles.push([x + dx * s * i, y + dy * s * i]);
            }
          }
          return tiles.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        };
        const along = span(1, 0);
        const tiles = along.length > 1 ? along : span(0, 1);
        if (this.wreckingBy(whirl, () => this.wreckTile(x, y)) !== 'piece') {
          return null;
        }
        const every = Math.max(1, Math.floor(tiles.length / POOL_SPAN_SPLASHES));
        for (let i = 0; i < tiles.length; i += every) {
          whirl.splashes.push([tiles[i][0] + 0.5, tiles[i][1] + 0.5, whirl.age]);
        }
        whirl.bridges = (whirl.bridges || 0) + 1;
        return [x, y];
      }
    }
    return null;
  },

  // One tick of a whirlpool (SIMDSTR.DLL 0x1001d156).  Returns what happened, as tornadoStep.
  whirlStep(whirl) {
    const set = this.whirlSettings;
    whirl.age++;
    whirl.splashes = whirl.splashes.filter((s) => whirl.age - s[2] < 4);
    whirl.ticks++;
    if (typeof whirl.stage === 'number') {
      if (whirl.stage < 3) {
        if (whirl.ticks <= set.warn[whirl.stage]) {
          return null;
        }
        return { what: 'warning', news: this.whirlNews([POOL_WARNINGS[whirl.stage++], 1]) };
      }
      if (whirl.ticks <= set.appear) {
        return null;
      }
      whirl.stage = 'open';
      whirl.ticks = 0;
      whirl.shown = true;
      this.holdClock();
      const swallowed = this.whirlSwallow(whirl);
      const bridge = this.whirlBridge(whirl);
      return { what: 'open', swallowed, bridge };
    }
    if (whirl.stage === 'closing') {
      return whirl.ticks >= POOL_CLOSING_TICKS
        ? { what: 'gone', news: this.whirlNews(POOL_GONE) }
        : null;
    }
    this.whirlDrift(whirl);
    const swallowed = this.whirlSwallow(whirl);
    const bridge = this.whirlBridge(whirl);
    if (whirl.ticks >= whirl.lasts) {
      whirl.stage = 'closing';
      whirl.ticks = 0;
    }
    return swallowed || bridge ? { what: 'swallowed', swallowed, bridge } : null;
  },

  // One tick of every whirlpool.  Returns { news, open, swallowed, bridges, gone, last }, as
  // tornadoTick; bridges are the [x, y] of each tile of network wrecked.
  whirlTick() {
    const result = { news: [], open: null, swallowed: 0, bridges: [], gone: 0, last: false };
    if (!this.whirlpools.length) {
      return result;
    }
    for (const whirl of this.whirlpools.slice()) {
      const step = this.whirlStep(whirl);
      if (!step) {
        continue;
      }
      if (step.news) {
        result.news.push(step.news);
      }
      if (step.what === 'open') {
        result.open = whirl;
      }
      result.swallowed += step.swallowed || 0;
      if (step.bridge) {
        result.bridges.push(step.bridge);
      }
      if (step.what === 'gone') {
        this.whirlpools.splice(this.whirlpools.indexOf(whirl), 1);
        result.gone++;
      }
    }
    if (result.gone && !this.whirlpools.length) {
      result.last = true;
    }
    if (result.gone) {
      this.stormGone();
    }
    return result;
  },
};
