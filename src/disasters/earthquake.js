// Earthquakes: when one comes, the fault line it follows, the warnings, the shaking, what it wrecks
// and sets alight, and how it buckles the ground along the fault.
//
// The rules are the game's own, read from its code (Apps/SIMDSTR.DLL, the class at 0x1000121c),
// with the numbers of Apps/Sys/SYS.PAK (SimTune.INI).  docs/systems/EARTHQUAKE-NOTES.md has the
// addresses and says which parts are a reading and which are estimates.  In short:
//  - With disasters on, once a month: with none under way, more than 96 months since the last,
//    one comes by a chance of 40 in 10,000 (about one in 29 years).
//  - Its size is drawn from 2.5 to 8.5; up to 4 it is small, up to 6 moderate, else large.  The
//    Earthquake Preparedness and Retrofit ordinance makes the damage a class smaller (none for a
//    small one); the ground buckles all the same.
//  - The fault runs from the map's one side to the other, with a slant drawn at random, wandering
//    a tile at a time; an epicentre lies on it.
//  - Four warnings in the ticker, 60 ticks apart (a small foreshock with the second), then the
//    shaking: 1, 3 or 5 seconds.  From the Disasters menu it shakes at once.
//  - Then along the fault, in a band 5, 9 or 13 tiles wide: each building whose first tile is in
//    the band is "Destroyed" by a chance of 50, 60 or 70 in 100, and otherwise catches fire by a
//    chance of 30 in 100.  A moderate or large one buckles the ground along the fault (where the
//    fault runs more across the map than along it); a large one first clears what stands there.
import { FIRE_TICK, between } from './fire.js';
import { mulberry } from '../sim/random.js';
import { DESTROYED } from '../sim/rules.js';
import { readTunables } from './wreck.js';

// The earthquake's figures in SimTune.INI [Tunables], by their keys there, each with the value the
// game's code falls back on.  SIMDSTR.DLL 0x10001737 reads them.
const QUAKE_TUNABLES = {
  most: ['0xe423750f', 1],
  gapMonths: ['0xe4237518', 96],
  sizeLeast: ['0x0423752b', 25],
  sizeMost: ['0x64237533', 85],
  chance: ['0x6423753a', 83],
  strong1: ['0x64237541', 1000],
  strong2: ['0x44237548', 2500],
  strong3: ['0x4423754e', 4000],
  weak1: ['0x44237555', 1000],
  weak2: ['0x6423755e', 2500],
  weak3: ['0xa4237564', 4000],
  band1: ['0x2423756a', 2],
  band2: ['0x24237579', 4],
  band3: ['0x6423757f', 6],
  shakeMs1: ['0xa423758d', 1000],
  shakeMs2: ['0x24237593', 3000],
  shakeMs3: ['0x442375aa', 5000],
  shakeHow1: ['0x442375af', 1],
  shakeHow2: ['0x842375be', 2],
  shakeHow3: ['0xc42375c5', 4],
  foreMs1: ['0xe42375ca', 100],
  foreMs2: ['0x442375d3', 500],
  foreMs3: ['0xc42375d9', 1000],
  foreHow1: ['0x842375e4', 0],
  foreHow2: ['0xe42375e9', 1],
  foreHow3: ['0x842375ef', 1],
  warn0: ['0x442375f6', 0],
  warn1: ['0x842375fb', 60],
  warn2: ['0xc4237602', 120],
  warn3: ['0x04237608', 180],
  raise1: ['0xc4237621', 1],
  raise2: ['0x64237626', 2],
  raise3: ['0x6423762b', 4],
  lower1: ['0x24295c2c', -2],
  lower2: ['0x44237637', -4],
  lower3: ['0x4423763d', -6],
};

// chances are drawn out of this many (SIMDSTR.DLL 0x10001fb2, 0x10003aa8)
const QUAKE_CHANCE_OF = 10000;
// the fault's ends are at least this many tiles apart along the map's other way (0x1000203e)
const QUAKE_LEAST_SLANT = 4;
// the most points the game keeps of a fault (0x10003776)
const QUAKE_MOST_POINTS = 0x501;
// in a buckled stretch, every 3 to 6 points (rand(3, 7)) two points are buckled less (0x10002ee6)
const QUAKE_KINK = [3, 7];
// the ground's most step from one corner to the next (SIMDIRT.DLL 0x10006eb0)
const QUAKE_MOST_STEP = 4;
// when a corner near the sea's height is lowered, the water under it is put this far down
// (0x100032e6)
const QUAKE_WATER_BELOW = 10;
// a strong shock at a building makes an explosion or smoke 1 time in 50, of a kind 1 in 15 of
// those (0x1000414f): pictures that are not drawn here
// const QUAKE_BLAST_ONE_IN = 50;

// The ticker's headlines (SC3StringsNewstickerTriggered.IXF): three groups of four warnings
// (0x100029fe), and "EARTHQUAKE!!!" and two more.
const QUAKE_WARNINGS = [
  [0x23f, 4],
  [0x243, 4],
  [0x247, 4],
];
const QUAKE_TICKER = 'base';

// The red "EARTHQUAKE!!!" headlines while it shakes are the advisers' (alerts.js).

// The Public Safety adviser's report after it, with its headline, is filed as it is let go from
// the advisers' list of emergencies, by its class and the ordinance (reports.js).

// What the game's "first tile" of a building is: its corner of least x in the game's own way
// round, which is this map's x + w - 1 (the game's x runs the other way).
const quakeOrigin = (b) => [b.x + (b.w || 1) - 1, b.y];

// Everything the earthquake reads from the settings files, in one object.
function readQuake(assets) {
  const r = readTunables(assets, QUAKE_TUNABLES);
  return {
    ok: r.found > 0,
    most: r.most,
    // days since the last before another can come by itself
    gap: r.gapMonths * 30,
    chance: r.chance,
    // size, in tenths
    size: [r.sizeLeast, r.sizeMost],
    // by damage class 1 to 3 (index 0 unused): chances in 10,000 of a building wrecked, and of one
    // not wrecked catching fire; how many tiles each way the band reaches
    strong: [0, r.strong1, r.strong2, r.strong3],
    weak: [0, r.weak1, r.weak2, r.weak3],
    band: [0, r.band1, r.band2, r.band3],
    // by size class 1 to 3: the shaking (milliseconds, how hard), the foreshock, and how much the
    // ground is raised and lowered
    shake: [null, [r.shakeMs1, r.shakeHow1], [r.shakeMs2, r.shakeHow2], [r.shakeMs3, r.shakeHow3]],
    fore: [null, [r.foreMs1, r.foreHow1], [r.foreMs2, r.foreHow2], [r.foreMs3, r.foreHow3]],
    raise: [0, r.raise1, r.raise2, r.raise3],
    lower: [0, r.lower1, r.lower2, r.lower3],
    // ticks from the start to each warning, and to the shaking (counted from the start)
    warn: [r.warn0, r.warn1, r.warn2, r.warn3],
  };
}

// Methods of Sim (see ./sim.js).
export const quaking = {
  startQuakes(seed) {
    this.quakeSettings = readQuake(this.editor.assets);
    this.quakeRnd = mulberry(seed >>> 0);
    // the earthquakes of now
    this.quakes = [];
    // the day the last one came (none yet: the game counts from the start)
    this.quakeDay = this.day;
    this.quakeCount = 0;
    // what earthquakes have done since the city was opened
    this.quaked = { buildings: 0, fires: 0, corners: 0 };
  },

  // Once a month, with disasters on (SIMDSTR.DLL 0x10001fb2).
  quakeMonth() {
    const set = this.quakeSettings;
    if (!this.disasters || !set.ok || this.quakes.length >= set.most) {
      return null;
    }
    if (this.day - this.quakeDay <= set.gap) {
      return null;
    }
    if (between(this.quakeRnd, 0, QUAKE_CHANCE_OF) >= set.chance) {
      return null;
    }
    return this.startQuake(true);
  },

  // The fault (SIMDSTR.DLL 0x1000203e), in the game's own way round: x from 0 to the map's far
  // side, z drawn; the far end's z within three quarters of the map of the near one's and at least
  // 4 tiles from it, cut back at the map's edge along the line; the epicentre a point on it.
  // Positions are in the game's 256ths of a tile.
  quakeFault() {
    const rnd = this.quakeRnd;
    const W = this.N << 8;
    const H = this.N << 8;
    const reach = Math.trunc((3 * H) / 4);
    let z1;
    let z2;
    do {
      z1 = between(rnd, 0, H);
      z2 = between(rnd, z1 - reach, z1 + reach);
    } while (Math.abs(z2 - z1) < QUAKE_LEAST_SLANT << 8);
    const p1 = [0, z1];
    const p2 = [W - 1, z2];
    const slope = (p2[0] - p1[0]) / (z2 - z1);
    if (z2 >= H) {
      p2[1] = H - 1;
      p2[0] = Math.round((H - 1 - z1) * slope);
    } else if (z2 < 0) {
      p2[1] = 0;
      p2[0] = Math.round(-z1 * slope);
    }
    for (const p of [p1, p2]) {
      p[0] = Math.min(Math.max(p[0], 0), W - 1);
    }
    const lo = Math.min(p1[1], p2[1]);
    const hi = Math.max(p1[1], p2[1]);
    const ez = lo < hi ? between(rnd, lo, hi) : lo;
    const ex = Math.round(p1[0] + (ez - p1[1]) * slope);
    return { p1, p2, epicentre: [Math.min(Math.max(ex, 0), W - 1), ez] };
  },

  // Starts an earthquake (SIMDSTR.DLL 0x100014ec and 0x10002411).  One that comes by itself has
  // its warnings first; one from the Disasters menu shakes at the next tick, paused or not.
  // Returns it, or null while the most are under way.  A scenario's script
  // (sim/scenario/scenario.js) gives `scripted` { strength, warn }: the strength, 0 to 1, takes the
  // place of the draw between the game's least and greatest size (an estimate: what SIMDSTR does
  // with the figure was not read), and `warn` gives the warnings first as for one that comes by
  // itself.
  startQuake(self = false, scripted = null) {
    const set = this.quakeSettings;
    const rnd = this.quakeRnd;
    if (this.quakes.length >= set.most) {
      return null;
    }
    const prepared = this.enacted ? !!this.enacted('quake') : false;
    const fault = this.quakeFault();
    const share = scripted ? Math.max(0, Math.min(1, scripted.strength)) : rnd();
    const size = ((set.size[1] - set.size[0]) * share + set.size[0]) * 0.1;
    const warned = self || !!(scripted && scripted.warn);
    // 0x10002846: its class by size; the ordinance takes one from the damage's (0x1000fe9a)
    const kind = size <= 4 ? 1 : size <= 6 ? 2 : 3;
    const N = this.N;
    const quake = {
      size,
      kind,
      harm: kind - (prepared ? 1 : 0),
      prepared,
      fault,
      // where the view goes: the epicentre on this map
      x: N - 1 - (fault.epicentre[0] >> 8) + 0.5,
      y: (fault.epicentre[1] >> 8) + 0.5,
      // across: the fault runs more along the game's x than its z (0x100024db)
      across: Math.abs(fault.p2[0] - fault.p1[0]) > Math.abs(fault.p2[1] - fault.p1[1]),
      // 1 to 4: warnings given or due; 'shaking'; 'done'
      stage: warned ? 1 : 4,
      ticks: 0,
      warn: warned ? set.warn.slice() : [0, 0, 0, 0],
      shown: false,
      menu: !self,
      // the shaking of now, for the page: { ms, how (the game's 0 to 4), until (ticks) }
      shake: null,
      wrecked: 0,
      lit: 0,
      corners: 0,
    };
    this.quakes.push(quake);
    this.quakeDay = this.day;
    this.quakeCount++;
    return quake;
  },

  // The points of the fault, in tiles of the game's own way round (SIMDSTR.DLL 0x10003776): a
  // line from end to end, each point moved along x by a walk of -1, 0 or 1 a point, kept on the
  // map; `line` is that many, and for a damage class of 2 or 3 each point gets 1 or 2 more on
  // each side (across the fault's run).
  quakePath(quake) {
    const rnd = this.quakeRnd;
    const N = this.N;
    const [x1, z1] = quake.fault.p1.map((v) => Math.trunc(v / 256));
    const [x2, z2] = quake.fault.p2.map((v) => Math.trunc(v / 256));
    const dx = Math.abs(x2 - x1);
    const dz = Math.abs(z2 - z1);
    const count = Math.min(Math.max(dx, dz) + 1, QUAKE_MOST_POINTS);
    // SIMDSTR.DLL 0x100266e0: steps of one along the longer way and the slope along the other,
    // from the middle of the first tile
    let sx = x2 === x1 ? 0 : 1;
    let sz = z2 === z1 ? 0 : 1;
    if (x2 !== x1 && z2 !== z1) {
      if (dz > dx) {
        sx = dx / dz;
      } else {
        sz = dz / dx;
      }
    }
    if (x2 < x1) {
      sx = -sx;
    }
    if (z2 < z1) {
      sz = -sz;
    }
    const points = [];
    let fx = x1 + 0.5;
    let fz = z1 + 0.5;
    let walk = 0;
    for (let i = 0; i < count; i++) {
      walk += between(rnd, -1, 2);
      const x = Math.min(Math.max(Math.floor(fx) + walk, 0), N - 1);
      points.push([x, Math.floor(fz)]);
      fx += sx;
      fz += sz;
    }
    const line = points.length;
    if (quake.harm >= 2) {
      const more = quake.harm - 1;
      for (let i = 0; i < line; i++) {
        const [x, z] = points[i];
        for (let d = 1; d <= more; d++) {
          if (quake.across) {
            if (z + d >= 0 && z + d < N) {
              points.push([x, z + d]);
            }
            if (z - d >= 0 && z - d < N) {
              points.push([x, z - d]);
            }
          } else {
            if (x + d >= 0 && x + d < N) {
              points.push([x + d, z]);
            }
            if (x - d >= 0 && x - d < N) {
              points.push([x - d, z]);
            }
          }
        }
      }
    }
    return { points, line };
  },

  // Whether anything stands on the four tiles round a corner of the game's own way round
  // (SIMDSTR.DLL 0x10003bb7): this map's corner N - gx, the tiles either side.
  quakeHeld(gx, gz) {
    const editor = this.editor;
    const cx = this.N - gx;
    for (const [x, y] of [
      [cx - 1, gz - 1],
      [cx, gz - 1],
      [cx - 1, gz],
      [cx, gz],
    ]) {
      if (editor.inside(x, y) && (editor.buildingAt(x, y) || editor.pieceAt(x, y))) {
        return true;
      }
    }
    return false;
  },

  // The four tiles round a corner, on this map, inside it.
  quakeCornerTiles(gx, gz) {
    const cx = this.N - gx;
    return [
      [cx - 1, gz - 1],
      [cx, gz - 1],
      [cx - 1, gz],
      [cx, gz],
    ].filter(([x, y]) => this.editor.inside(x, y));
  },

  // The ground along the fault (SIMDSTR.DLL 0x10002ee6), for a moderate or large earthquake whose
  // fault runs across the map: at each point the four corners across it, from one before to two
  // after, raised, kept, raised by one more and raised; every 3 to 6 points two are raised less.
  // A large one first clears what stands round those corners (0x10003dc9); a moderate one leaves
  // a point alone where anything stands and takes the zones off its tiles (0x10003cf0).
  quakeGround(quake, path) {
    const set = this.quakeSettings;
    const city = this.city;
    const N = this.N;
    if (quake.kind < 2 || !quake.across) {
      return 0;
    }
    const rnd = this.quakeRnd;
    const R = set.raise[quake.kind];
    const L = set.lower[quake.kind];
    let kink = between(rnd, ...QUAKE_KINK);
    let changed = 0;
    const sea = city.seaLevel();
    for (let i = 0; i <= path.line; i++) {
      // the point after the last is the last one tile on
      const last = path.points[Math.min(i, path.line - 1)];
      const gx = i < path.line ? path.points[i][0] : last[0] + 1;
      const z0 = last[1] - 1;
      let raise;
      let lower;
      if (i === kink) {
        raise = 1;
        lower = L ? -(QUAKE_MOST_STEP >> 1) : 0;
      } else if (i >= kink + 1) {
        raise = 0;
        lower = L ? -(QUAKE_MOST_STEP >> 2) : 0;
        kink += between(rnd, ...QUAKE_KINK);
      } else {
        raise = R;
        lower = L;
      }
      const rows = [z0, z0 + 1, z0 + 2, z0 + 3];
      if (quake.kind >= 3) {
        for (const z of rows) {
          if (z >= 0 && z <= N) {
            for (const [x, y] of this.quakeCornerTiles(gx, z)) {
              this.wreckingBy(quake, () => this.quakeClear(quake, x, y));
            }
          }
        }
      } else {
        if (rows.some((z) => z >= 0 && z <= N && this.quakeHeld(gx, z))) {
          continue;
        }
        for (const z of rows) {
          if (z >= 0 && z <= N) {
            for (const [x, y] of this.quakeCornerTiles(gx, z)) {
              if (city.zoneAt(x, y)) {
                city.setZone(x, y, 0);
              }
            }
          }
        }
      }
      const by = [raise, lower, lower, raise];
      const plus = [0, 0, 1, 0];
      for (let r = 0; r < 4; r++) {
        const z = rows[r];
        const cx = N - gx;
        if (z < 0 || z > N || cx < 0 || cx > N || this.quakeHeld(gx, z)) {
          continue;
        }
        const was = city.landAt(cx, z);
        const h = Math.min(255, Math.max(0, was + by[r])) + plus[r];
        // a corner near the sea's height lowered: the water under it put out of sight
        if (lower && was > sea && h - QUAKE_WATER_BELOW <= sea) {
          const w = Math.max(0, h - QUAKE_WATER_BELOW);
          for (let zz = Math.max(0, z - 1); zz <= Math.min(N, z + 1); zz++) {
            city.water[city.landIndex(cx, zz)] = w;
          }
        }
        if (h !== was) {
          // lowered dry ground keeps its water as far under it as before (an estimate)
          const wi = city.landIndex(cx, z);
          if (h < was && city.water[wi] < was) {
            city.water[wi] = Math.max(0, city.water[wi] + (h - was));
          }
          city.setLand(cx, z, Math.min(255, h));
          changed++;
        }
      }
    }
    return changed;
  },

  // A large earthquake clears a tile (SIMDSTR.DLL 0x10003e56, reason 0): the building there
  // taken off the map, and the network pieces.
  quakeClear(quake, x, y) {
    const building = this.editor.buildingAt(x, y);
    if (building) {
      if (this.sweepAway(building)) {
        quake.wrecked++;
        this.quaked.buildings++;
      }
    } else {
      const piece = this.editor.pieceAt(x, y);
      if (piece) {
        this.afterDisaster();
        if (this.clearFree([[x, y]])) {
          this.wreckedPiece(piece.id);
        }
      }
    }
  },

  // The damage along the fault (SIMDSTR.DLL 0x10003aa8 and 0x1000414f): every tile of the band
  // round each point, along the game's z; a building whose first tile it is is "Destroyed" by the
  // strong chance, or else set alight by the weak one.
  quakeDamage(quake, path) {
    const set = this.quakeSettings;
    if (quake.harm < 1) {
      return;
    }
    const rnd = this.quakeRnd;
    const N = this.N;
    const hw = set.band[quake.harm];
    const editor = this.editor;
    for (const [gx, gz] of path.points) {
      if (gx < 0 || gx >= N) {
        continue;
      }
      for (let z = gz - hw; z <= gz + hw; z++) {
        if (z < 0 || z >= N) {
          continue;
        }
        let effect = -1;
        if (between(rnd, 0, QUAKE_CHANCE_OF) < set.strong[quake.harm]) {
          effect = 1;
        } else if (between(rnd, 0, QUAKE_CHANCE_OF) < set.weak[quake.harm]) {
          effect = 0;
        }
        if (effect < 0) {
          continue;
        }
        const x = N - 1 - gx;
        const building = editor.buildingAt(x, z);
        if (!building) {
          continue;
        }
        const [ox, oy] = quakeOrigin(building);
        if (ox !== x || oy !== z) {
          continue;
        }
        if (effect === 1) {
          if (!this.ruined(building)) {
            this.ruin(building, DESTROYED);
            quake.wrecked++;
            this.quaked.buildings++;
          }
        } else if (this.ignite && this.ignite(x, z)) {
          quake.lit++;
          this.quaked.fires++;
        }
      }
    }
  },

  // After the ground has moved: every empty zoned tile no longer flat has its zone taken off,
  // all over the map (SIMDSTR.DLL 0x10002217).
  quakeZones() {
    const city = this.city;
    const editor = this.editor;
    const N = this.N;
    let n = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!city.zoneAt(x, y) || editor.buildingAt(x, y) || editor.pieceAt(x, y)) {
          continue;
        }
        const h = city.landAt(x, y);
        if (
          city.landAt(x + 1, y) !== h ||
          city.landAt(x, y + 1) !== h ||
          city.landAt(x + 1, y + 1) !== h
        ) {
          city.setZone(x, y, 0);
          n++;
        }
      }
    }
    return n;
  },

  quakeNews([first, count], file = QUAKE_TICKER) {
    return [file, first + between(this.quakeRnd, 0, count)];
  },

  // One tick of an earthquake (SIMDSTR.DLL 0x100029fe).  Returns what happened, or null.
  quakeStep(quake) {
    const set = this.quakeSettings;
    quake.ticks++;
    if (typeof quake.stage === 'number') {
      if (quake.ticks < quake.warn[quake.stage - 1]) {
        return null;
      }
      if (quake.stage < 4) {
        const news = this.quakeNews(QUAKE_WARNINGS[quake.stage - 1]);
        // the foreshock comes with the second warning
        if (quake.stage === 2) {
          const [ms, how] = set.fore[quake.kind];
          quake.shake = {
            ms,
            how,
            until: quake.ticks + Math.max(1, Math.round(ms / 1000 / FIRE_TICK)),
          };
        }
        // each of the first three warnings sends the sound engine an omen, its number the
        // warning's (0x100029fe: event 218 with the earthquake's sound, 61)
        const omen = quake.stage;
        quake.stage++;
        return { what: 'warning', news, omen };
      }
      // the shaking: the emergency registered and the clock held
      quake.stage = 'shaking';
      quake.shown = true;
      this.holdClock();
      const [ms, how] = set.shake[quake.kind];
      quake.shake = {
        ms,
        how,
        until: quake.ticks + Math.max(1, Math.round(ms / 1000 / FIRE_TICK)),
      };
      return { what: 'shaking' };
    }
    if (quake.stage === 'shaking') {
      if (quake.ticks < quake.shake.until) {
        return null;
      }
      // 0x100029fe state 6: the ground, the damage, the zones on broken ground
      quake.shake = null;
      const path = this.quakePath(quake);
      this.afterDisaster();
      quake.corners = this.quakeGround(quake, path);
      this.quaked.corners += quake.corners;
      this.wreckingBy(quake, () => this.quakeDamage(quake, path));
      quake.dezoned = this.quakeZones();
      quake.stage = 'done';
      return { what: 'over', news: null, ground: quake.corners > 0 };
    }
    return { what: 'gone' };
  },

  // One tick of every earthquake.  Returns { news, omens, shaking, wrecked, ground, gone, last,
  // over }: the headlines, the omens sent, the one that began to shake, what was wrecked or set
  // alight, whether the ground moved, how many ended and whether the last has gone, and the one
  // that has just struck.
  quakeTick() {
    const result = {
      news: [],
      // the omens the warnings sent (1 to 3), for the sound engine
      omens: [],
      shaking: null,
      wrecked: 0,
      ground: false,
      gone: 0,
      last: false,
      over: null,
    };
    for (const quake of (this.quakes || []).slice()) {
      if (quake.shake && quake.stage !== 'shaking' && quake.ticks >= quake.shake.until) {
        quake.shake = null;
      }
      const step = this.quakeStep(quake);
      if (!step) {
        continue;
      }
      if (step.news) {
        result.news.push(step.news);
      }
      if (step.omen) {
        result.omens.push(step.omen);
      }
      if (step.what === 'shaking') {
        result.shaking = quake;
      }
      if (step.what === 'over') {
        result.over = quake;
        result.wrecked += quake.wrecked + quake.lit;
        result.ground = result.ground || step.ground || quake.dezoned > 0;
      }
      if (step.what === 'gone') {
        this.quakes.splice(this.quakes.indexOf(quake), 1);
        result.gone++;
      }
    }
    if (result.gone && !this.quakes.length) {
      result.last = true;
    }
    if (result.gone) {
      this.stormGone();
    }
    return result;
  },
};
