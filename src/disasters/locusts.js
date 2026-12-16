// A plague of locusts: when one comes, how many swarms, where they fly, and the crops they eat.
//
// The rules are the game's own, read from its code (Apps/SIMDSTR.DLL for the disaster, SIMSPR.DLL
// for the swarms that fly), with the numbers of SC3DisasterLayer.ini [LocustDisasterTunables].
// docs/systems/TOXIC-LOCUST-NOTES.md has the addresses and says which parts are estimates.  In
// short:
//  - With disasters on, a month counter runs while no plague is out.  After 120 months a plague
//    comes with a chance of 500 in 10,000 each month, and surely after 480, but only to a city
//    with a crop field (the farms' 1x1 crop filler).
//  - Before it comes, the ticker carries two warnings, 60 ticks apart; it comes 180 ticks after
//    the first.  From the Disasters menu it comes at once.
//  - One swarm for each 100 crop fields (up to 250 of them looked at), at least one and at most
//    20; a city with none gets one or two swarms that fly to places at random.  They all come in
//    from one edge of the map, chosen at random, each from a point along it.
//  - The crops are shared out a field at a time: each swarm in turn takes the nearest field left.
//    A swarm flies to each of its fields in turn and eats it: the field is left "Eaten".
//  - The swarms fly at 0.4 of a step a millisecond, about one and a half tiles a second.
import { FIRE_TICK, between } from './fire.js';
import { mulberry } from '../sim/random.js';
import { disasterIni } from './wreck.js';

// The figures in SC3DisasterLayer.ini [LocustDisasterTunables], each with the value the game's
// code falls back on (SIMDSTR.DLL 0x1000aa59 reads them).  SwarmSpeed and the third warning's time
// are read and never used.
const LOCUST_TUNABLES = {
  most: ['MaxLocustInstances', 1],
  monthsLeast: ['MinMonthsBetweenLocustAttacks', 120],
  monthsMost: ['MaxMonthsBetweenLocustAttacks', 480],
  chance: ['PercentageChanceOfLocustAttack', 500],
  warn1: ['TimeBeforeFirstPremonition', 0],
  warn2: ['TimeBeforeSecondPremonition', 60],
  attack: ['TimeBeforeLocustAttack', 180],
  swarmsLeast: ['MinLocustSwarmsPerInstance', 1],
  swarmsMost: ['MaxLocustSwarmsPerInstance', 20],
  ratio: ['SwarmToCropRatio', 100],
  // how many swarms come with the "Locust Swarm" cheat on (SIMDSTR.DLL 0x1000c06e;
  // sim/city-hall/cheats.js)
  cheatSwarms: ['MaxLocustsPerInstanceCheatSwarm', 50],
  firstYear: ['YearOfFirstPossibleVisitationAppearance', 1920],
  crops: ['MaxNumCropsToAttack', 250],
};

// A crop field: the farms' 1x1 crop filler (SIMDSTR.DLL 0x1000b80e: an occupant whose lot class
// is the farm's, 0x2454, marked 0x100, of building 0x13c6).
export const CROP = 0x13c6;

// The state an eaten field is put in: "Eaten 1x1 Crops Filler" (SC3BuildingLayer.ini, state 32),
// by the disaster layer's slot 15 with reason 0x20 (SIMDSTR.DLL 0x10007bb3).
export const EATEN = 32;

// How fast a swarm flies: 0.4 of the game's steps (256 a tile) a millisecond (SIMSPR.DLL
// 0x10065c68), in tiles a second.
const SWARM_SPEED = (0.4 * 1000) / 256;

// The ticker's headlines, in SC3MBEStringsNewstickerTriggered.IXF: the two warnings (0x78 + one of
// two, 0x7b + one of two), and at the end, crops saved by the dusters (0x81 + one of three) or
// crops eaten (0x85 + one of three) (SIMDSTR.DLL 0x1000bde7, 0x1000c147).
const LOCUST_WARNINGS = [
  [0x78, 2],
  [0x7b, 2],
];
const LOCUST_SAVED = [0x81, 3];
const LOCUST_EATEN = [0x85, 3];
const LOCUST_TICKER = 'mbe';

// The red "LOCUSTS!!!" headlines while they are out are the advisers' (alerts.js).

// ----- estimates (not in the game's files or code) -----
// How long a swarm stays on a field while it eats, in ticks.  The game's swarm sends the eating
// message once it is there; how long the picture stays was not read.
const EAT_TICKS = 4;

// With its fields eaten, a swarm wanders about (SIMSPR.DLL 0x10039ca1: up to 5 tiles each way)
// for this many ticks, then fades away over 18 (the game's fade, 1 / 0.0001111 ms, is about 9 s).
// How a swarm ends without crop dusters was not found.  The game's code ends the plague at the
// latest 600 of its counts after it came, in a unit not settled; longplay 3 shows the clock held
// 140 and 144 seconds for a plague (parts 8 and 10), so here the swarms start to fade LONGEST
// ticks after they came and are gone 140 seconds after (a fit to the video).
const WANDER_TICKS = 40;
// The first swarm stays where it came in while the single locusts fly past the screen (SIMSPR.DLL
// 0x100391bb); longplay 3 shows it still for about 5 seconds (part 8, 4:48 to 4:53; part 10, 2:14
// to 2:20), so here 10 ticks.
const SWARM_HOVER_TICKS = 10;
const WANDER_REACH = 5;
const SWARM_FADE_TICKS = 18;
const LONGEST = 280 - SWARM_FADE_TICKS;

// ----- crop dusters -----
// The player sends crop dusters with the Emergency menu's Plane Dispatch (MENUITEM.INI 0x1000A006),
// to a tile that is not water (SC3U.EXE 0x4129de), while the plague is attacking (SIMDSTR.DLL
// 0x1000c2a0 takes the order only then).  Three can be out: a fourth takes the place of the
// first (0x1000c3dd).  The plane (STRTSIM.DLL 0x1000153c) flies DUSTER_LIFT steps up to the tile
// and sprays there, then DUSTER_SPRAYS times in all, DUSTER_GAP tiles apart, straight on along its
// way (0x100016ac), and flies back to where it came from (0x10001761; longplay 3, part 10, 3:02 to
// 3:14: a tight turn just past the fields and straight back).  Each spray keeps the swarms off the
// fields within DUSTER_REACH tiles each way of it for the rest of the plague (0x1000c72d); a swarm
// that comes to such a field is sent away without eating it (0x1000c325, the swarm's order 5), and
// the plague ends with the dusters' headline.
export const DUSTER_MOST = 3;
const DUSTER_SPRAYS = 5;
const DUSTER_GAP = 2;
const DUSTER_REACH = 3;
// The game flies it 0xa00 up, read as the swarm's height is (10 steps), under the swarms.  Here it
// flies over them, 6 steps above their 30 (motion/rules.js SWARM_LIFT), so that its spray falls
// through them (ours).
export const DUSTER_LIFT = 36;
// The plane's speed is the video's (longplay 3, part 10: about 3.9 tiles a second in and 3.5 out).
// Estimate: it comes in from the map's edge nearest the tile.  On its way in it flies three times
// as fast, so that it comes while the swarm it was sent at is still there (ours: at the plane's
// own speed, from the edge of a big map it takes half a minute).
const DUSTER_SPEED = 3.7;
const DUSTER_SPEED_IN = 3 * DUSTER_SPEED;
// The game asks whether the dusters have been near a swarm with a box DUSTER_REACH tiles each way
// of the swarm against each spray's box (SIMDSTR.DLL 0x1000c78a): any overlap sends it away.  The
// game asks as the swarm comes to a field (0x1000c325); here it is asked every tick wherever the
// swarm is, so that a spray that falls on a swarm sends it away (ours).
// It is home again within 100 of the street sim's 256ths of a tile.
const DUSTER_HOME = 100 / 256;

// Everything the locusts read from the settings file, in one object.
export function readLocusts(assets) {
  const section = disasterIni(assets).LocustDisasterTunables;
  const read = { ok: !!section };
  for (const name in LOCUST_TUNABLES) {
    const [key, fallback] = LOCUST_TUNABLES[name];
    const n = section ? parseInt(section.get(key), 10) : NaN;
    read[name] = isNaN(n) ? fallback : n;
  }
  // the game takes 0 as no first year (it falls back on 1920 only when the key is missing)
  return read;
}

// Methods of Sim (see ./sim.js).
export const swarming = {
  startLocusts(seed) {
    this.locustSettings = readLocusts(this.editor.assets);
    this.locustRnd = mulberry(seed >>> 0);
    // the plagues of now (the game allows one at a time)
    this.plagues = [];
    // months with no plague out
    this.locustMonths = 0;
    this.locustCount = 0;
    this.eatenFields = 0;
    // the crop dusters sent out, and the places they have sprayed (boxes of tiles)
    this.dusters = [];
    this.sprayed = [];
  },

  // The crop fields the swarms may eat: x across, y within, up to the most (SIMDSTR.DLL
  // 0x1000b6d3).
  cropFields(most = this.locustSettings.crops) {
    const editor = this.editor;
    const N = this.N;
    const out = [];
    const seen = new Set();
    for (let x = 0; x < N && out.length < most; x++) {
      for (let y = 0; y < N && out.length < most; y++) {
        const b = editor.buildingAt(x, y);
        if (b && b.id === CROP && !seen.has(b) && (b.st & 255) !== EATEN && !this.ruined(b)) {
          seen.add(b);
          out.push(b);
        }
      }
    }
    return out;
  },

  // Once a month, with disasters on (SIMDSTR.DLL 0x1000b798).
  locustMonth() {
    const set = this.locustSettings;
    if (!this.disasters || !set.ok || this.plagues.length) {
      return null;
    }
    this.locustMonths++;
    if (this.locustMonths <= set.monthsLeast) {
      return null;
    }
    const roll = between(this.locustRnd, 0, 10000);
    if (roll >= set.chance && this.locustMonths <= set.monthsMost) {
      return null;
    }
    if (!this.cropFields(1).length) {
      return null;
    }
    return this.startPlague(true);
  },

  // Starts a plague (SIMDSTR.DLL 0x1000a781, 0x1000ba19).  One that comes by itself has its
  // warnings first; one from the Disasters menu comes at the next tick.  Returns it, or null when
  // one is out already or the year is before the first the game allows.
  startPlague(self = false) {
    const set = this.locustSettings;
    if (this.plagues.length >= set.most) {
      return null;
    }
    if (set.firstYear && this.date && this.date.y < set.firstYear) {
      return null;
    }
    const plague = {
      // 0 to 2: before the warnings and the attack; 'attack'; 'over'
      stage: self ? 0 : 2,
      ticks: 0,
      // the tick the swarms came, counted from the first warning
      since: 0,
      menu: !self,
      shown: false,
      swarms: [],
      eaten: 0,
      saved: false,
    };
    if (!self) {
      plague.ticks = set.attack;
    }
    this.plagues.push(plague);
    this.locustMonths = 0;
    this.locustCount++;
    return plague;
  },

  locustNews([first, count]) {
    return [LOCUST_TICKER, first + between(this.locustRnd, 0, count)];
  },

  // The swarms come (SIMDSTR.DLL 0x1000bfd8, SIMSPR.DLL 0x1003a9e3 and 0x1003abc8).
  releaseSwarms(plague) {
    const set = this.locustSettings;
    const rnd = this.locustRnd;
    const N = this.N;
    const fields = this.cropFields();
    const count = this.cheatOn('locusts')
      ? set.cheatSwarms
      : fields.length
        ? Math.max(
            set.swarmsLeast,
            Math.min(set.swarmsMost, 1 + Math.floor((fields.length - 1) / Math.max(1, set.ratio))),
          )
        : 1 + between(rnd, 0, 2);
    // one edge for all: 0 the y = 0 edge, 1 the x = N edge, 2 the y = N edge, 3 the x = 0 edge
    const edge = between(rnd, 0, 4);
    for (let i = 0; i < count; i++) {
      const along = rnd() * N;
      const at = [
        [along, 0],
        [N, along],
        [along, N],
        [0, along],
      ][edge];
      plague.swarms.push({
        x: at[0],
        y: at[1],
        px: at[0],
        py: at[1],
        fields: [],
        // 'fly', 'eat', 'wander', 'fade'
        stage: 'fly',
        ticks: 0,
        fade: 1,
        n: i,
        hover: i === 0 ? SWARM_HOVER_TICKS : 0,
      });
    }
    if (fields.length) {
      // each swarm in turn takes the nearest field left, from where its last one is
      const left = new Set(fields);
      let turn = 0;
      while (left.size) {
        const swarm = plague.swarms[turn % count];
        const last = swarm.fields.length ? swarm.fields[swarm.fields.length - 1] : swarm;
        let best = null;
        let bestD = Infinity;
        for (const f of left) {
          const d = (f.x + 0.5 - last.x) ** 2 + (f.y + 0.5 - last.y) ** 2;
          if (d < bestD) {
            bestD = d;
            best = f;
          }
        }
        left.delete(best);
        swarm.fields.push({ x: best.x + 0.5, y: best.y + 0.5, building: best });
        turn++;
      }
    } else {
      for (const swarm of plague.swarms) {
        swarm.fields.push({ x: between(rnd, 0, N) + 0.5, y: between(rnd, 0, N) + 0.5 });
      }
    }
  },

  // One tick of a swarm.  Returns 'ate' when it has eaten a field.
  swarmStep(swarm) {
    const step = SWARM_SPEED * FIRE_TICK;
    swarm.px = swarm.x;
    swarm.py = swarm.y;
    swarm.ticks++;
    if (swarm.stage === 'fade') {
      swarm.fade = Math.max(0, 1 - swarm.ticks / SWARM_FADE_TICKS);
      return swarm.fade > 0 ? null : 'gone';
    }
    // a spray near it sends it away, wherever it is (see DUSTER_REACH)
    if (this.sprayed.length && this.isSprayed(swarm.x, swarm.y)) {
      swarm.stage = 'fade';
      swarm.sprayed = true;
      swarm.ticks = 0;
      return null;
    }
    if (swarm.stage === 'eat') {
      if (swarm.ticks < EAT_TICKS) {
        return null;
      }
      const field = swarm.fields.shift();
      swarm.stage = swarm.fields.length ? 'fly' : 'wander';
      swarm.ticks = 0;
      const b = field && field.building;
      if (b && (b.st & 255) !== EATEN && !this.ruined(b)) {
        this.ruin(b, EATEN);
        return 'ate';
      }
      return null;
    }
    if (swarm.hover > 0) {
      swarm.hover--;
      return null;
    }
    let target = swarm.fields[0];
    if (swarm.stage === 'wander') {
      if (swarm.ticks > WANDER_TICKS) {
        swarm.stage = 'fade';
        swarm.ticks = 0;
        return null;
      }
      if (!swarm.roam || Math.hypot(swarm.roam.x - swarm.x, swarm.roam.y - swarm.y) < step) {
        const N = this.N;
        const reach = () => (this.locustRnd() * 2 - 1) * WANDER_REACH;
        swarm.roam = {
          x: Math.max(0, Math.min(N, swarm.x + reach())),
          y: Math.max(0, Math.min(N, swarm.y + reach())),
        };
      }
      target = swarm.roam;
    }
    const dx = target.x - swarm.x;
    const dy = target.y - swarm.y;
    const d = Math.hypot(dx, dy);
    if (d <= step) {
      swarm.x = target.x;
      swarm.y = target.y;
      if (swarm.stage === 'fly') {
        if (target.building && this.isSprayed(target.x, target.y)) {
          // the dusters have been here: the swarm is sent away
          swarm.stage = 'fade';
          swarm.sprayed = true;
        } else if (target.building) {
          swarm.stage = 'eat';
        } else {
          swarm.fields.shift();
          swarm.stage = swarm.fields.length ? 'fly' : 'wander';
        }
        swarm.ticks = 0;
      }
    } else {
      swarm.x += (dx / d) * step;
      swarm.y += (dy / d) * step;
    }
    return null;
  },

  // One tick of a plague (SIMDSTR.DLL 0x1000bde7).
  plagueStep(plague) {
    const set = this.locustSettings;
    plague.ticks++;
    if (plague.stage === 0 && plague.ticks >= set.warn1) {
      plague.stage = 1;
      return { what: 'warning', news: this.locustNews(LOCUST_WARNINGS[0]) };
    }
    if (plague.stage === 1 && plague.ticks >= set.warn2) {
      plague.stage = 2;
      return { what: 'warning', news: this.locustNews(LOCUST_WARNINGS[1]) };
    }
    if (plague.stage === 2) {
      if (plague.ticks < set.attack) {
        return null;
      }
      plague.stage = 'attack';
      plague.since = plague.ticks;
      plague.shown = true;
      this.releaseSwarms(plague);
      this.holdClock();
      return { what: 'come' };
    }
    if (plague.stage !== 'attack') {
      return null;
    }
    let ate = 0;
    for (const swarm of plague.swarms.slice()) {
      const what = this.swarmStep(swarm);
      if (swarm.sprayed) {
        plague.saved = true;
      }
      if (what === 'ate') {
        ate++;
      } else if (what === 'gone') {
        plague.swarms.splice(plague.swarms.indexOf(swarm), 1);
      }
    }
    plague.eaten += ate;
    this.eatenFields += ate;
    // at the latest, the swarms fade LONGEST ticks after they came
    if (plague.ticks - plague.since >= LONGEST) {
      for (const swarm of plague.swarms) {
        if (swarm.stage !== 'fade') {
          swarm.stage = 'fade';
          swarm.ticks = 0;
        }
      }
    }
    if (!plague.swarms.length) {
      plague.stage = 'over';
      plague.shown = false;
      this.sprayed = [];
      const news = plague.saved
        ? this.locustNews(LOCUST_SAVED)
        : plague.eaten > 0
          ? this.locustNews(LOCUST_EATEN)
          : null;
      return { what: 'gone', news, ate };
    }
    return ate ? { what: 'ate', ate } : null;
  },

  // Whether the dusters have sprayed near the tile (x, y) this plague: a box DUSTER_REACH tiles
  // each way of it meets a spray's box (SIMDSTR.DLL 0x1000c78a).
  isSprayed(x, y) {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const r = DUSTER_REACH;
    return this.sprayed.some(
      (box) => tx + r >= box.x0 && tx - r <= box.x1 && ty + r >= box.y0 && ty - r <= box.y1,
    );
  },

  // Whether crop dusters can be sent now: only while the swarms are out.
  dustersWanted() {
    return (this.plagues || []).some((plague) => plague.stage === 'attack');
  },

  // Sends a crop duster to the tile (x, y), or after a swarm when one is given: it makes for where
  // the swarm is until it gets there (ours: the game's plane goes to the tile).  Returns it, or
  // null when no plague is attacking or the tile is off the map.
  sendDuster(x, y, swarm = null) {
    const N = this.N;
    if (!this.dustersWanted() || x < 0 || y < 0 || x >= N || y >= N) {
      return null;
    }
    while (this.dusters.length >= DUSTER_MOST) {
      this.dusters.shift();
    }
    const tx = x + 0.5;
    const ty = y + 0.5;
    // in from the nearest edge
    const edges = [
      [tx, 0, ty],
      [N, ty, N - tx],
      [tx, N, N - ty],
      [0, ty, tx],
    ];
    let from = edges[0];
    for (const edge of edges) {
      if (edge[2] < from[2]) {
        from = edge;
      }
    }
    const d = Math.hypot(tx - from[0], ty - from[1]) || 1;
    const duster = {
      x: from[0],
      y: from[1],
      px: from[0],
      py: from[1],
      dx: (tx - from[0]) / d,
      dy: (ty - from[1]) / d,
      to: { x: tx, y: ty },
      at: { x, y },
      chase: swarm,
      home: { x: from[0], y: from[1] },
      // 'in', 'spray' (flying from one spray to the next), 'out'
      stage: 'in',
      sprays: 0,
      puffs: [],
      ticks: 0,
    };
    this.dusters.push(duster);
    return duster;
  },

  // A spray of a duster at (x, y): the fields within DUSTER_REACH tiles each way are safe.
  dusterSpray(duster) {
    const tx = Math.floor(duster.x);
    const ty = Math.floor(duster.y);
    this.sprayed.push({
      x0: tx - DUSTER_REACH,
      y0: ty - DUSTER_REACH,
      x1: tx + DUSTER_REACH,
      y1: ty + DUSTER_REACH,
    });
    duster.puffs.push({ x: duster.x, y: duster.y, tick: duster.ticks });
    duster.sprays++;
  },

  // One tick of a crop duster.  Returns false once it has flown off the map.
  dusterStep(duster) {
    const N = this.N;
    const step = DUSTER_SPEED * FIRE_TICK;
    duster.px = duster.x;
    duster.py = duster.y;
    duster.ticks++;
    if (duster.stage === 'out') {
      // back the way it came
      const hx = duster.home.x - duster.x;
      const hy = duster.home.y - duster.y;
      const d = Math.hypot(hx, hy);
      if (d <= Math.max(step, DUSTER_HOME)) {
        return false;
      }
      duster.dx = hx / d;
      duster.dy = hy / d;
      duster.x += duster.dx * step;
      duster.y += duster.dy * step;
      return true;
    }
    const chase = duster.chase;
    if (duster.stage === 'in' && chase && chase.stage !== 'fade') {
      duster.to = { x: chase.x, y: chase.y };
    }
    const fly = duster.stage === 'in' ? DUSTER_SPEED_IN * FIRE_TICK : step;
    const d = Math.hypot(duster.to.x - duster.x, duster.to.y - duster.y);
    if (d > fly) {
      duster.dx = (duster.to.x - duster.x) / d;
      duster.dy = (duster.to.y - duster.y) / d;
      duster.x += duster.dx * fly;
      duster.y += duster.dy * fly;
      return true;
    }
    duster.x = duster.to.x;
    duster.y = duster.to.y;
    this.dusterSpray(duster);
    const next = { x: duster.x + duster.dx * DUSTER_GAP, y: duster.y + duster.dy * DUSTER_GAP };
    const inside = next.x >= 0 && next.y >= 0 && next.x < N && next.y < N;
    if (duster.sprays < DUSTER_SPRAYS && inside) {
      duster.to = next;
      duster.stage = 'spray';
    } else {
      duster.stage = 'out';
    }
    return true;
  },

  // One tick of every plague, at the fires' pace.  Returns { news, come, eaten, gone, last }.
  locustTick() {
    const result = { news: [], come: null, eaten: 0, gone: 0, last: false };
    for (const duster of this.dusters.slice()) {
      if (!this.dusterStep(duster)) {
        this.dusters.splice(this.dusters.indexOf(duster), 1);
      }
    }
    for (const plague of (this.plagues || []).slice()) {
      const step = this.plagueStep(plague);
      if (!step) {
        continue;
      }
      if (step.news) {
        result.news.push(step.news);
      }
      if (step.what === 'come') {
        result.come = plague;
      }
      result.eaten += step.ate || 0;
      if (step.what === 'gone') {
        this.plagues.splice(this.plagues.indexOf(plague), 1);
        result.gone++;
      }
    }
    if (result.gone && !this.plagues.length) {
      result.last = true;
    }
    if (result.gone) {
      this.stormGone();
    }
    return result;
  },

  // The swarms in sight, for the page and the sound.
  swarmsOut() {
    const out = [];
    for (const plague of this.plagues || []) {
      if (plague.shown) {
        out.push(...plague.swarms);
      }
    }
    return out;
  },
};
