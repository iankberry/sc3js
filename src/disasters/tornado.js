// Tornadoes: when one comes, where it goes, how fast and how far, and what it wrecks on its way.
//
// The rules are the game's own, read from its code (Apps/SIMDSTR.DLL for the disaster, SIMSPR.DLL
// for the funnel that moves), with the numbers of Apps/Sys/SYS.PAK (SimTune.INI and
// SC3DisasterLayer.ini).  docs/systems/TORNADO-WHIRLPOOL-NOTES.md has the addresses and says which
// parts are a reading and which are estimates.  In short:
//  - With disasters on, a month counter runs; when it reaches the wait (drawn from 48 to 360
//    months) a tornado comes and a new wait is drawn.  No more than five are out at once.
//  - It touches down at a tile picked at random and goes in a straight line, always towards the
//    larger y half of the compass, at 1 to 2 tiles a second, for 30 to 60 tiles.
//  - Before it comes, the ticker carries four warnings, 60 ticks apart; the game holds the clock
//    once it is in sight.  From the Disasters menu it comes at once.
//  - Each tile it enters is wrecked, by its strength (one of three, drawn as it starts), with a
//    chance of 50, 70 or 95 in 100: a building left "Destroyed", a network piece torn away.
//  - It ends when it has entered its tiles, or when it leaves the map.
import { FIRE_TICK, between } from './fire.js';
import { mulberry } from '../sim/random.js';
import { disasterIni, readTunables } from './wreck.js';

// The game's number for the tornado disaster, the key of its line in SC3DisasterLayer.ini.
const TORNADO_KEY = '0x02963821';

// The tornado's figures in SimTune.INI [Tunables], by their keys there, each with the value the
// game's code falls back on.  SIMDSTR.DLL 0x1001367e reads them.
const TORNADO_TUNABLES = {
  waitLeast: ['0xe48381bc', 48],
  waitMost: ['0x048381c8', 360],
  speedLeast: ['0xa48381d2', 60],
  speedMost: ['0x84838207', 120],
  wreck0: ['0x4483820f', 50],
  wreck1: ['0x84838216', 70],
  wreck2: ['0x8483821d', 95],
  tilesLeast: ['0x24838224', 30],
  tilesMost: ['0x0483822a', 60],
  warn0: ['0x44838230', 0],
  warn1: ['0xc4838239', 60],
  warn2: ['0x0483823f', 60],
  warn3: ['0x6483824b', 60],
  touchdown: ['0xe4838253', 60],
};

// The speed figures are tiles a minute: the game takes them times 256 (its steps in a tile) over
// 60,000 (milliseconds in a minute) for steps a millisecond (SIMDSTR.DLL 0x100139c2).
const TORNADO_SPEED_UNIT = 60;

// The ticker's headlines, by their numbers in Apps/Res/Text/<language>/
// SC3StringsNewstickerTriggered.IXF: four groups of warnings, the first four strong and the last
// three (SIMDSTR.DLL 0x1001413b to 0x100141b7), and the three for a tornado that leaves.
const TORNADO_WARNINGS = [
  [0x24e, 4],
  [0x252, 4],
  [0x256, 4],
  [0x25a, 3],
];
const TORNADO_LEAVING = [0x260, 3];

// which of the ticker's files the headlines are in (assets.js)
const TORNADO_TICKER = 'base';

// The red "TORNADO!!!" headlines while it is in sight are the advisers' (alerts.js).

// ----- estimates (not in the game's files or code) -----
// How far a tornado goes between two looks at the tile it is on, in tiles: small enough that no
// tile it crosses is missed.  The game moves it at every frame.
const TORNADO_STRIDE = 0.25;

// The ticks a tornado takes to rise out of sight at the end, as its first drawings are shown
// backwards: eight drawings a tenth of a second apart (SIMSPR.DLL 0x1002ffbb), here two ticks.
const TORNADO_RISING_TICKS = 2;

// Everything the tornado reads from the settings files, in one object.
function readTornado(assets) {
  const read = readTunables(assets, TORNADO_TUNABLES);
  const ini = disasterIni(assets);
  // "[TornadoDisaster] 0x02963821=5,60": the most tornadoes at once, and a headline's number
  const line = ((ini.TornadoDisaster && ini.TornadoDisaster.get(TORNADO_KEY)) || '').split(',');
  return {
    ok: read.found > 0,
    // months between two tornadoes that come by themselves
    wait: [read.waitLeast, read.waitMost],
    // tiles a second
    speed: [read.speedLeast / TORNADO_SPEED_UNIT, read.speedMost / TORNADO_SPEED_UNIT],
    // the chance in 100 that a tile entered is wrecked, by strength
    wreck: [read.wreck0, read.wreck1, read.wreck2],
    // how many tiles a tornado enters
    tiles: [Math.max(1, read.tilesLeast), Math.max(read.tilesLeast + 1, read.tilesMost)],
    // ticks before each of the four warnings, and before it touches down
    warn: [read.warn0, read.warn1, read.warn2, read.warn3, read.touchdown],
    most: parseInt(line[0], 10) || 5,
  };
}

// Methods of Sim (see ./sim.js).
export const twisting = {
  // No tornado is out in a city just opened: the game's disaster records in a saved city are not
  // read.
  startTornadoes(seed) {
    this.tornadoSettings = readTornado(this.editor.assets);
    this.tornadoRnd = mulberry(seed >>> 0);
    // the tornadoes of now, oldest first
    this.tornadoes = [];
    // months since the last tornado came by itself, and the wait for the next
    this.tornadoClock = 0;
    this.tornadoWait = between(this.tornadoRnd, ...this.tornadoSettings.wait);
    // tornadoes since the city was opened, and what they wrecked
    this.tornadoCount = 0;
    this.twisted = { buildings: 0, pieces: 0 };
  },

  // Once a month, with disasters on (SIMDSTR.DLL 0x10013a45): the months run on, and once they
  // pass the wait a tornado comes, with its warnings first.
  tornadoMonth() {
    if (!this.disasters || !this.tornadoSettings.ok) {
      return null;
    }
    if (++this.tornadoClock < this.tornadoWait) {
      return null;
    }
    this.tornadoClock = 0;
    this.tornadoWait = between(this.tornadoRnd, ...this.tornadoSettings.wait);
    return this.startTornado(true);
  },

  // Starts a tornado (SIMDSTR.DLL 0x10012c47).  One that comes by itself has its warnings first;
  // one from the Disasters menu comes at the next tick, paused or not.  Returns it, or null while the most are
  // out already.
  startTornado(self = false) {
    const set = this.tornadoSettings;
    const rnd = this.tornadoRnd;
    if (this.tornadoes.length > set.most) {
      return null;
    }
    const N = this.N;
    // the game's heading: across in -1..1, and along so that the whole is one long; the game's x
    // runs the other way to this map's
    const a = rnd() * 2 - 1;
    const tornado = {
      x: between(rnd, 0, N - 1) + 0.5,
      y: between(rnd, 0, N - 1) + 0.5,
      dx: -a,
      dy: Math.sqrt(1 - a * a),
      speed: set.speed[0] + rnd() * (set.speed[1] - set.speed[0]),
      strength: between(rnd, 0, 3),
      tiles: between(rnd, set.tiles[0], set.tiles[1]),
      entered: 0,
      // 0 to 3: the warnings given; 4: about to touch down; 'down', 'rising'
      stage: self ? 0 : 4,
      ticks: self ? 0 : set.warn[4],
      shown: false,
      // one from the menu runs in the player's own time even with the clock stopped
      menu: !self,
      // the tile it is on
      tile: -1,
      age: 0,
      wrecked: { buildings: 0, pieces: 0 },
      // the tiles where something blew up since the last tick, [x, y]
      blasts: [],
    };
    // where it was at the last tick, for the picture to move smoothly between
    tornado.px = tornado.x;
    tornado.py = tornado.y;
    this.tornadoes.push(tornado);
    this.tornadoCount++;
    return tornado;
  },

  // A headline from the ticker's list: [first number, how many], one drawn at random, as [file,
  // number] (the page reads its words: ui/disasters.js).
  tornadoNews([first, count]) {
    return [TORNADO_TICKER, first + between(this.tornadoRnd, 0, count)];
  },

  // A tile the tornado enters (SIMDSTR.DLL 0x10013ca8 and 0x10013b70): counted, and wrecked by its
  // strength's chance.
  tornadoEnters(tornado, x, y) {
    const set = this.tornadoSettings;
    const rnd = this.tornadoRnd;
    tornado.entered++;
    if (Math.floor(rnd() * 100) <= set.wreck[tornado.strength]) {
      const what = this.wreckingBy(tornado, () => this.wreckTile(x, y));
      // the game sends the sound of a blast at the tile as it wrecks it (0x10013c67, event 200)
      if (what) {
        tornado.blasts.push([x, y]);
      }
      if (what === 'building') {
        tornado.wrecked.buildings++;
        this.twisted.buildings++;
      } else if (what === 'piece') {
        tornado.wrecked.pieces++;
        this.twisted.pieces++;
      }
      return what;
    }
    return null;
  },

  // One tick of a tornado (SIMDSTR.DLL 0x100142ec).  Returns what happened: 'warning' (with the
  // headline's number), 'down', 'wrecked' (something on its way), 'leaving' (with the headline's
  // number) or 'gone'.
  tornadoStep(tornado) {
    const set = this.tornadoSettings;
    const N = this.N;
    tornado.age++;
    if (typeof tornado.stage === 'number') {
      if (++tornado.ticks <= set.warn[tornado.stage]) {
        return null;
      }
      tornado.ticks = 0;
      if (tornado.stage < 4) {
        const news = this.tornadoNews(TORNADO_WARNINGS[tornado.stage]);
        tornado.stage++;
        return { what: 'warning', news };
      }
      tornado.stage = 'down';
      tornado.shown = true;
      this.holdClock();
      return { what: 'down' };
    }
    if (tornado.stage === 'rising') {
      if (++tornado.ticks >= TORNADO_RISING_TICKS) {
        return { what: 'gone' };
      }
      return null;
    }
    // down: along its line, tile by tile
    tornado.px = tornado.x;
    tornado.py = tornado.y;
    let left = tornado.speed * FIRE_TICK;
    let wrecked = 0;
    while (left > 0) {
      const step = Math.min(TORNADO_STRIDE, left);
      left -= step;
      tornado.x += tornado.dx * step;
      tornado.y += tornado.dy * step;
      const tx = Math.floor(tornado.x);
      const ty = Math.floor(tornado.y);
      if (tx < 0 || ty < 0 || tx >= N || ty >= N) {
        tornado.entered = tornado.tiles;
        break;
      }
      const k = ty * N + tx;
      if (k !== tornado.tile) {
        tornado.tile = k;
        if (this.tornadoEnters(tornado, tx, ty)) {
          wrecked++;
        }
      }
      if (tornado.entered >= tornado.tiles) {
        break;
      }
    }
    if (tornado.entered >= tornado.tiles) {
      tornado.stage = 'rising';
      tornado.ticks = 0;
      return { what: 'leaving', news: this.tornadoNews(TORNADO_LEAVING), wrecked };
    }
    return wrecked ? { what: 'wrecked', wrecked } : null;
  },

  // One tick of every tornado, at the fires' pace (fire.js, FIRE_TICK).  The page runs it while
  // the clock runs and while the game holds it.  Returns { news, down, wrecked, gone, last }: the
  // headlines to show, the tornado that came into sight, how many things were wrecked, the tiles
  // where they blew up ([x, y]), how many tornadoes ended, and whether the last has just gone.
  tornadoTick() {
    const result = { news: [], down: null, wrecked: 0, blasts: [], gone: 0, last: false };
    if (!this.tornadoes.length) {
      return result;
    }
    for (const tornado of this.tornadoes.slice()) {
      const step = this.tornadoStep(tornado);
      result.blasts.push(...tornado.blasts);
      tornado.blasts.length = 0;
      if (!step) {
        continue;
      }
      if (step.news) {
        result.news.push(step.news);
      }
      if (step.what === 'down') {
        result.down = tornado;
      }
      result.wrecked += step.wrecked || 0;
      if (step.what === 'gone') {
        this.tornadoes.splice(this.tornadoes.indexOf(tornado), 1);
        result.gone++;
      }
    }
    if (result.gone && !this.tornadoes.length) {
      result.last = true;
    }
    if (result.gone) {
      this.stormGone();
    }
    return result;
  },
};
