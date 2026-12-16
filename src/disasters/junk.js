// Space junk: a satellite coming down in pieces ("Galactic Hail" from the Disasters menu), the
// warnings before it, and what each piece does where it lands.
//
// The rules are the game's own, read from its code (Apps/SIMDSTR.DLL; the pieces are SIMSPR.DLL
// sprites), with the figures of SimTune.INI [Tunables] 0x44860901 to 0x44860918.
// docs/systems/UFO-SPACE-JUNK-NOTES.md has the addresses and says which parts are estimates.  In
// short:
//  - With disasters on, once a month: from 1960, more than 120 months after the last, 20 in
//    10,000.  From the Disasters menu it comes at once.  How bad it is is drawn at random.
//  - Three warnings in the ticker 60 ticks apart, then pieces fall from tick 180 to tick 300 (from
//    the menu, from tick 1), one every 3 seconds, and the game holds its clock while they fall.
//  - Where a piece lands on land a draw of 100 decides: a small hit does nothing but flash; a
//    middling one sets the tile alight; a big one wrecks everything in a square of 4 to 6 tiles,
//    digs a crater with a raised rim and leaves a scorch mark (not where water or a piece the
//    wreck could not take is in the square).  The worse the junk, the more big hits.  One in the
//    water splashes.
import { FIRE_TICK, between } from './fire.js';
import { mulberry } from '../sim/random.js';
import { readTunables } from './wreck.js';

// SimTune.INI [Tunables], each with the value the game's code falls back on (SIMDSTR.DLL
// 0x10010d2f reads them).
const JUNK_TUNABLES = {
  most: ['0x44860901', 1],
  monthsLeast: ['0x44860902', 16],
  sevLeast: ['0x44860904', 1],
  sevMost: ['0x44860905', 99],
  chance: ['0x44860906', 83],
  warn1: ['0x4486090e', 0],
  warn2: ['0x4486090f', 60],
  warn3: ['0x44860910', 120],
  strike: ['0x44860911', 180],
  end: ['0x44860912', 750],
  // microseconds; given to the pieces' sprite (taken here as the time between two pieces)
  every: ['0x44860913', 750000],
  small: ['0x44860914', 30],
  big: ['0x44860915', 80],
  // the scorch mark's time (units not read)
  scorchLife: ['0x44860916', 300000],
  // how far apart a dug square's opposite corners may stand for the scorch mark (0x10010674)
  level: ['0x44860917', 10],
  year: ['0x44860918', 1960],
};

// The ticker's headlines in SC3StringsNewstickerTriggered (the MBE file; SIMDSTR.DLL 0x100119e9):
// the three warnings and the last word.
const JUNK_TICKER = 'mbe';
const JUNK_WARNINGS = [
  [0x89, 2],
  [0x8b, 2],
  [0x89, 4],
];
const JUNK_GONE = [0x8f, 2];
// The red headlines while it falls ("GALACTIC HAIL!", 0x8d and 0x8e, at random) are the advisers'
// (alerts.js).

// After the strikes end the game waits for the last pieces, up to 250 ticks (0x10011847).
const JUNK_WAIT = 250;

// The square a big hit wrecks, by its strength f (0 to 10; SIMDSTR.DLL 0x10012330), in the game's
// own x and z from the tile hit: over 6.7 from 2 tiles before to 3 after, over 3.3 from 2 before to
// 2 after, else from 1 before to 2 after (6, 5 or 4 tiles a side).  The game's x runs the other way
// to this map's, so here the square reaches further toward the map's left.  From 9 the screen
// shakes (0x10011f7a: 1000 ms).
const JUNK_SQUARES = [
  [6.7, -2, 3],
  [3.3, -2, 2],
  [0, -1, 2],
];

// The crater a big hit digs (0x100123ff), by the square's size: corners of the square's ground, as
// [x, z] from its least corner in the game's x and z, raised by a draw (the rim), and the corners
// lowered by 1 or 2 (the middle).  A large square's rim goes up 2 or 3, the others' 1 or 2.
const JUNK_CRATERS = {
  large: {
    rim: [
      [2, 1],
      [3, 1],
      [4, 1],
      [1, 2],
      [5, 2],
      [1, 3],
      [5, 3],
      [1, 4],
      [5, 4],
      [2, 5],
      [3, 5],
      [4, 5],
    ],
    up: [2, 4],
    middle: [[3, 3]],
  },
  medium: {
    rim: [
      [2, 1],
      [3, 1],
      [1, 2],
      [4, 2],
      [1, 3],
      [4, 3],
      [2, 4],
      [3, 4],
    ],
    up: [1, 3],
    middle: [
      [2, 2],
      [3, 2],
      [2, 3],
      [3, 3],
    ],
  },
  small: {
    rim: [
      [2, 1],
      [1, 2],
      [3, 2],
      [2, 3],
    ],
    up: [1, 3],
    middle: [[2, 2]],
  },
};
// the middle's draw: from -2 up to but not including 0
const JUNK_DIG = [-2, 0];

const JUNK_SHAKE_FROM = 9;
const JUNK_SHAKE_MS = 1000;

// ----- estimates (not in the game's files or code) -----
// Where pieces land: anywhere on the map (longplay 1, parts 8, 23 and 25: the view goes from one
// end of the map to the other).  A piece falls for 2 seconds from 60 steps up, coming in at a
// slant from the north-west, three tiles over its fall: low enough that the view on where it will
// land shows it coming down with its shadow (part 25, 3:22).
const JUNK_FALL_TICKS = 4;
const JUNK_DROP = 60;
const JUNK_SLANT = 3;
// How long a hit's flash and splash show, and how long a scorch mark takes to fade, in ticks
// (longplay 1, part 8: the scorch fades in a few seconds to a small dark patch).
export const JUNK_FLASH_TICKS = 3;
export const JUNK_SCORCH_TICKS = 8;

// The square a big hit of strength f wrecks round the game's tile gx, gz (0x10012330): its least
// and greatest tiles in the game's x and z, and whether it reaches past the map's edge (by the
// game's test, which holds the far side in z against the map's x size, the same here).
export function junkSquare(f, gx, gz, N) {
  const [, from, to] = JUNK_SQUARES.find(([least]) => f > least) || JUNK_SQUARES[2];
  const square = { x0: gx + from, z0: gz + from, x1: gx + to, z1: gz + to };
  square.edge = square.x0 < 0 || square.z0 < 0 || square.x1 >= N;
  return square;
}

// Everything space junk reads from SimTune.INI, in one object.
export function readJunk(assets) {
  const read = readTunables(assets, JUNK_TUNABLES);
  read.ok = read.found > 0;
  return read;
}

// Methods of Sim (see ./sim.js).
export const falling = {
  startJunks(seed) {
    this.junkSettings = readJunk(this.editor.assets);
    this.junkRnd = mulberry(seed >>> 0);
    // the junk of now (the game allows one at a time)
    this.junks = [];
    this.junkMonths = 0;
    this.junkWrecked = 0;
    this.junkFires = 0;
    this.junkPieces = 0;
  },

  // The likelihood of space junk the Public Safety adviser reads each month (SIMDSTR.DLL
  // 0x100107a9, gathered by SIMADV.DLL 0x100140c4): 1 while space junk is under way, else 0.
  junkRisk() {
    return this.junks && this.junks.length > 0 ? 1 : 0;
  },

  // Once a month, with disasters on (SIMDSTR.DLL 0x10011320): from the first year, after the
  // months since the last (counted here in months, the game counts days, 30 to a month), by the
  // chance in 10,000.
  junkMonth() {
    const set = this.junkSettings;
    if (!this.disasters || this.junks.length >= set.most) {
      return null;
    }
    this.junkMonths++;
    if (this.date && this.date.y < set.year) {
      return null;
    }
    if (this.junkMonths <= set.monthsLeast) {
      return null;
    }
    if (between(this.junkRnd, 0, 10000) >= set.chance) {
      return null;
    }
    return this.startJunk(true);
  },

  // Starts space junk (SIMDSTR.DLL 0x10010aef, 0x10010b23, 0x1001146a).  How bad it is, s, is drawn
  // between 0.1 and 0.9, and made into the junk's figure from 10 to 89.  One by itself has its
  // warnings first; from the menu the game sets the timers to 0, so the pieces start at the next
  // tick.  Returns it, or null when one is out already.
  startJunk(self = false, s = null) {
    const set = this.junkSettings;
    const rnd = this.junkRnd;
    if (this.junks.length >= set.most) {
      return null;
    }
    const draw = s === null ? 0.1 + rnd() * 0.8 : s;
    const v = ((set.sevMost - set.sevLeast) * draw + 1) * 0.1;
    const junk = {
      // 1 to 3 the warnings, 4 waiting, 5 striking, 6 the last pieces
      stage: self ? 1 : 4,
      ticks: 0,
      sev: Math.floor(v * 10),
      menu: !self,
      shown: false,
      timers: self ? [set.warn1, set.warn2, set.warn3, set.strike] : [0, 0, 0, 0],
      next: 0,
      pieces: [],
      flashes: [],
      scorches: [],
      shake: null,
      wrecked: 0,
      fires: 0,
      landed: 0,
    };
    this.junks.push(junk);
    this.junkMonths = 0;
    return junk;
  },

  junkNews([first, count]) {
    return [JUNK_TICKER, first + between(this.junkRnd, 0, count)];
  },

  // A piece starts to fall, to a place anywhere on the map.
  dropPiece(junk) {
    const rnd = this.junkRnd;
    const N = this.N;
    const x = 1 + rnd() * (N - 2);
    const y = 1 + rnd() * (N - 2);
    const piece = {
      tx: x,
      ty: y,
      x: x - JUNK_SLANT,
      y: y - JUNK_SLANT,
      px: x - JUNK_SLANT,
      py: y - JUNK_SLANT,
      h: JUNK_DROP,
      ph: JUNK_DROP,
      ticks: 0,
      n: this.junkPieces++,
    };
    junk.pieces.push(piece);
    return piece;
  },

  // Where a piece lands (SIMDSTR.DLL 0x10011e52).  Returns what came of it: { x, y, water, hit:
  // 'small' | 'fire' | 'big', f, wrecked }.
  landPiece(junk, piece) {
    const set = this.junkSettings;
    const rnd = this.junkRnd;
    const editor = this.editor;
    const tx = Math.floor(piece.tx);
    const ty = Math.floor(piece.ty);
    const out = { x: piece.tx, y: piece.ty, water: false, hit: 'small', f: 0, wrecked: 0 };
    junk.landed++;
    if (editor.wet(tx, ty)) {
      out.water = true;
      return out;
    }
    const r = between(rnd, 0, 100);
    // the worse the junk, the lower both marks
    let small = set.small;
    let big = set.big;
    const shift =
      junk.sev >= 80 ? -20 : junk.sev >= 60 ? -10 : junk.sev < 20 ? 20 : junk.sev < 40 ? 10 : 0;
    small += shift;
    big += shift;
    if (r >= big) {
      out.hit = 'big';
      out.f = (10 * (r - big)) / (100 - big);
      // in the game's x and z (0x10011e52): everything in the square wrecked; where all of it
      // went and none of the square is water, the crater dug, and the scorch mark left where the
      // ground of the square is level enough after (0x100122b5, 0x1001063f, 0x100123ff,
      // 0x10010674, 0x1001224a)
      const N = this.N;
      const square = junkSquare(out.f, N - 1 - tx, ty, N);
      let gone = true;
      let wet = false;
      for (let z = Math.max(0, square.z0); z <= Math.min(N - 1, square.z1); z++) {
        for (let x = Math.max(0, square.x0); x <= Math.min(N - 1, square.x1); x++) {
          const at = [N - 1 - x, z];
          if (this.wreckingBy(junk, () => this.wreckTile(...at))) {
            out.wrecked++;
          }
          // a network piece the wreck could not take
          if (editor.pieceAt(...at)) {
            gone = false;
          }
          wet = wet || editor.wet(...at);
        }
      }
      junk.wrecked += out.wrecked;
      this.junkWrecked += out.wrecked;
      if (out.f >= JUNK_SHAKE_FROM) {
        junk.shake = { ms: JUNK_SHAKE_MS, how: 1 };
      }
      if (gone && !wet) {
        out.dug = this.junkDig(out.f, N - 1 - tx, ty);
        junk.dug = (junk.dug || 0) + out.dug;
        if (this.junkLevel(square)) {
          junk.scorches.push({
            x: piece.tx,
            y: piece.ty,
            size: Math.min(3, Math.floor(out.f * 0.392)),
            ticks: 0,
          });
        }
      }
    } else if (r > small) {
      out.hit = 'fire';
      if (this.ignite(tx, ty)) {
        // a fire set counts as a thing destroyed, at no cost (0x10012133)
        junk.lost = (junk.lost || 0) + 1;
        junk.fires++;
        this.junkFires++;
      }
    }
    return out;
  },

  // Digs a big hit's crater (SIMDSTR.DLL 0x100123ff) at the game's tile gx, gz, by the hit's
  // strength f.  A square that would reach past the map's edge is dug a size smaller: a large one
  // as a small one (the medium is skipped for want of its pattern, as the game does), a medium
  // one as a small one; a small one at the edge is not dug.  The game tests the square's far side
  // in z against the map's x size only, so a square past the far side in z is dug as if inside,
  // with the corners off the map left alone.  Each corner moves by its draw, kept between 0 and
  // 255, and only where it ends above the sea.  Returns how many corners moved.
  junkDig(f, gx, gz) {
    const N = this.N;
    const rnd = this.junkRnd;
    let square = junkSquare(f, gx, gz, N);
    let crater;
    if (f > 6.7 && !square.edge) {
      crater = JUNK_CRATERS.large;
    } else if (f > 3.3 && f <= 6.7 && !square.edge) {
      crater = JUNK_CRATERS.medium;
    } else {
      square = junkSquare(0, gx, gz, N);
      if (square.edge) {
        return 0;
      }
      crater = JUNK_CRATERS.small;
    }
    let moved = 0;
    for (const [i, j] of crater.rim) {
      moved += this.junkCorner(square.x0 + i, square.z0 + j, between(rnd, ...crater.up));
    }
    for (const [i, j] of crater.middle) {
      moved += this.junkCorner(square.x0 + i, square.z0 + j, between(rnd, ...JUNK_DIG));
    }
    return moved;
  },

  // One corner of a crater (0x10012760) at the game's corner gx, gz, moved by `by`.  Returns 1 when
  // it moved.
  junkCorner(gx, gz, by) {
    const city = this.city;
    const N = this.N;
    const cx = N - gx;
    if (cx < 0 || cx > N || gz < 0 || gz > N) {
      return 0;
    }
    const was = city.landAt(cx, gz);
    const h = Math.min(255, Math.max(0, was + by));
    if (h <= city.seaLevel() || h === was) {
      return 0;
    }
    // lowered dry ground keeps its water as far under it as before (as the earthquake's)
    const wi = city.landIndex(cx, gz);
    if (h < was && city.water[wi] < was) {
      city.water[wi] = Math.max(0, city.water[wi] + (h - was));
    }
    city.setLand(cx, gz, h);
    return 1;
  },

  // Whether a dug square is level enough for the scorch mark (0x10010674): its two pairs of
  // opposite corners, each the height there of the ground or the water over it, within
  // SimTune.INI's figure (0x44860917, 10) of each other.  The square is the one wrecked: its
  // corners are at its least and greatest tile, in the game's x and z, kept on the map as the
  // game keeps them (all but the far side in z, which may stand on the map's last corner).
  junkLevel(square) {
    const city = this.city;
    const N = this.N;
    const x0 = Math.max(0, square.x0);
    const z0 = Math.max(0, square.z0);
    const x1 = Math.min(N - 1, square.x1);
    const z1 = Math.min(N, square.z1);
    const level = this.junkSettings.level;
    const at = (gx, gz) => {
      const cx = N - gx;
      return Math.max(city.landAt(cx, gz), city.water[city.landIndex(cx, gz)]);
    };
    return Math.abs(at(x0, z0) - at(x1, z1)) <= level && Math.abs(at(x1, z0) - at(x0, z1)) <= level;
  },

  // One tick of space junk (SIMDSTR.DLL 0x10011847).  Returns { what, news, landed } or null.
  junkStep(junk) {
    const set = this.junkSettings;
    junk.ticks++;
    const result = { what: null, news: null, landed: [], dropped: null };
    // the pieces in the air, and the flashes and scorch marks they left
    for (const flash of junk.flashes) {
      flash.ticks++;
    }
    junk.flashes = junk.flashes.filter((f) => f.ticks < JUNK_FLASH_TICKS * 2);
    for (const scorch of junk.scorches) {
      scorch.ticks++;
    }
    junk.scorches = junk.scorches.filter((s) => s.ticks < JUNK_SCORCH_TICKS);
    for (const piece of junk.pieces.slice()) {
      piece.px = piece.x;
      piece.py = piece.y;
      piece.ph = piece.h;
      piece.ticks++;
      const k = Math.min(1, piece.ticks / JUNK_FALL_TICKS);
      piece.x = piece.tx - JUNK_SLANT * (1 - k);
      piece.y = piece.ty - JUNK_SLANT * (1 - k);
      piece.h = JUNK_DROP * (1 - k);
      if (k >= 1) {
        junk.pieces.splice(junk.pieces.indexOf(piece), 1);
        const hit = this.landPiece(junk, piece);
        junk.flashes.push({ x: hit.x, y: hit.y, water: hit.water, ticks: 0 });
        result.landed.push(hit);
      }
    }
    // the warnings
    if (junk.stage <= 3) {
      if (junk.ticks < junk.timers[junk.stage - 1]) {
        return result;
      }
      result.news = this.junkNews(JUNK_WARNINGS[junk.stage - 1]);
      result.what = 'warning';
      junk.stage++;
      return result;
    }
    if (junk.stage === 4) {
      if (junk.ticks < junk.timers[3]) {
        return result;
      }
      junk.stage = 5;
      junk.shown = true;
      junk.next = 0;
      this.holdClock();
      result.what = 'come';
    }
    if (junk.stage === 5) {
      // the end is not set to 0 from the menu, so from the menu the pieces fall from tick 1 to
      // 300, by itself from 180 (longplay 1: part 26, 155 seconds of "Galactic Hail" from the
      // menu; part 8, 70 seconds held by itself)
      if (junk.ticks >= set.end) {
        junk.stage = 6;
        junk.endAt = junk.ticks;
        return result;
      }
      // a piece every few seconds until the end
      if (--junk.next <= 0) {
        result.dropped = this.dropPiece(junk);
        junk.next = Math.max(1, Math.round(set.every / 1e6 / FIRE_TICK));
      }
      return result;
    }
    // the last pieces, then the last word
    if (junk.pieces.length && junk.ticks < junk.endAt + JUNK_WAIT) {
      return result;
    }
    if (junk.flashes.length || junk.scorches.length) {
      return result;
    }
    result.what = 'gone';
    result.news = this.junkNews(JUNK_GONE);
    junk.shown = false;
    return result;
  },

  // One tick of all space junk, at the fires' pace.  Returns { news, come, landed, dropped, wrecked,
  // gone, last }: landed is each piece that came down this tick (landPiece), dropped the piece that
  // started to fall.
  junkTick() {
    const result = {
      news: [],
      come: null,
      landed: [],
      dropped: null,
      wrecked: 0,
      gone: 0,
      last: false,
    };
    for (const junk of (this.junks || []).slice()) {
      const step = this.junkStep(junk);
      if (step.news) {
        result.news.push(step.news);
      }
      result.landed.push(...step.landed);
      result.dropped = step.dropped || result.dropped;
      if (step.what === 'come') {
        result.come = junk;
      }
      if (step.what === 'gone') {
        this.junks.splice(this.junks.indexOf(junk), 1);
        result.gone++;
      }
    }
    result.wrecked = result.landed.reduce((n, hit) => n + hit.wrecked, 0);
    // the corners of ground the craters moved
    result.dug = result.landed.reduce((n, hit) => n + (hit.dug || 0), 0);
    if (result.gone && !this.junks.length) {
      result.last = true;
    }
    if (result.gone) {
      this.stormGone();
    }
    return result;
  },
};
