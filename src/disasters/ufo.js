// UFOs: when one comes, what kind of visit it is, the saucer's flight, and what it does to the
// city.
//
// The rules are the game's own, read from its code (Apps/SIMDSTR.DLL for the disaster, SIMSPR.DLL
// for the saucer that flies), with the numbers of SC3DisasterLayer.ini [UFODisasterTunables].
// docs/systems/UFO-SPACE-JUNK-NOTES.md has the addresses and says which parts are estimates.  In
// short:
//  - With disasters on, once a month: more than 300 months after the last, 33 in 10,000.  From the
//    Disasters menu it comes at once.  None before 1900.
//  - What it is depends on the year: from 2000 mostly an attack, from 1975 mostly crop circles,
//    from 1950 mostly an abduction, else a visit.
//  - Three warnings come in the ticker 60 and 120 ticks apart, then the saucer, 60 ticks after the
//    last.  The game holds the clock while it is out.
//  - An attack sends up to six saucers, crop circles up to five, a visit or an abduction one.
//    Each saucer is given things to do in turn, to whichever has the fewest: five abductions
//    first (but on a visit), then an attack's buildings, picked by class (low tech, high tech,
//    power, spaceport, landmark) each up to its cap, then blocks of the farms' fields for crop
//    circles.  It flies straight to each at about ten tiles a second and lasers it for five
//    seconds: a building is set alight, a block of fields becomes a crop circle.
//  - With nothing left to do it wanders a few tiles at a time and leaves after its sixth place;
//    one in ten explodes as it leaves.
import { FIRE_TICK, between } from './fire.js';
import { mulberry } from '../sim/random.js';
import { DESTROYED } from '../sim/rules.js';
import { disasterIni } from './wreck.js';

// The figures in SC3DisasterLayer.ini [UFODisasterTunables], each with the value the game's code
// falls back on (SIMDSTR.DLL 0x10018316 reads them).
const UFO_TUNABLES = {
  most: ['MaxUFOInstances', 1],
  monthsLeast: ['MinMonthsBetweenUFOAttacks', 300],
  monthsMost: ['MaxMonthsBetweenUFOAttacks', 600],
  chance: ['PercentageChanceOfUFOAttackEachMonthTimes100', 33],
  warn1: ['TimeBeforeFirstPremonitionMessage', 0],
  warn2: ['TimeBeforeSecondPremonitionMessage', 60],
  warn3: ['TimeBeforeThirdPremonitionMessage', 120],
  attack: ['TimeBeforeUFOAttack', 180],
  attackEnd: ['TimeBeforeUFOAttackEnd', 185],
  saucersMost: ['MaxUFOsPerInstance', 20],
  // how many come with the "UFO Swarm" cheat on (SIMDSTR.DLL 0x1001ac4a; sim/city-hall/cheats.js)
  cheatSaucers: ['MaxUFOsPerInstanceCheatSwarm', 50],
  explode: ['PercentageChanceOfUFOExplosionOnExitTimes100', 1000],
  abductions: ['MaxAbductionsMadePerAttack', 3],
  circles: ['MaxCropCirclesMadePerAttack', 3],
  landmark: ['MaxLandmarkBuildingsDestroyedPerAttack', 3],
  spaceport: ['MaxSpaceportBuildingsDestroyedPerAttack', 3],
  lowTech: ['MaxLowTechBuildingsDestroyedPerAttack', 6],
  highTech: ['MaxHighTechBuildingsDestroyedPerAttack', 3],
  power: ['MaxPowerBuildingsDestroyedPerAttack', 2],
  total: ['MaxTotalBuildingsToDestroy', 12],
  yearVisit: ['YearOfFirstPossibleVisitationAppearance', 1900],
  yearAbduct: ['YearOfFirstPossibleAbductionAppearance', 1950],
  yearCrop: ['YearOfFirstPossibleCropCircleAppearance', 1975],
  yearAttack: ['YearOfFirstPossibleAttackAppearance', 2000],
  destroyed: ['PercentageOfBuildingsDestroyedByUFOBombs', 100],
  catchFire: ['PercentageOfBuildingsCatchFireByUFOBombs', 100],
};

// What a visit is (SIMDSTR.DLL 0x100180ca): from the attack's year an attack unless 10 in 100,
// from the crop circles' year crop circles unless 30 in 100, from the abductions' year an
// abduction unless 5 in 100, else a visit.
export const UFO_KINDS = ['visit', 'abduct', 'crop', 'attack'];

// The building classes an attack picks from, by family, walking up the game's tree of kinds
// (SIMDSTR.DLL 0x10019c66): power plants; airports, seaports, the toxic waste plant and other high
// tech; the spaceport; landmarks; everything else is low tech.
const UFO_CLASSES = [
  ['power', [12101]],
  ['highTech', [13870, 1001, 9100, 12310, 12330, 19001]],
  ['spaceport', [12350]],
  ['landmark', [14160, 18000]],
];

// The farms' family: a crop circle is pressed into a 4 by 4 block of it (SIMDSTR.DLL 0x1001a4a8),
// and the crop circle itself (building 0x13ce, 0x1001b099).
const FARM_FAMILY = 9300;
export const CROP_CIRCLE = 0x13ce;
const CIRCLE_SIZE = 4;

// The ticker's headlines in SC3StringsNewstickerTriggered.IXF (SIMDSTR.DLL 0x1001ae5b): the three
// warnings, each one of four, and one of three as it goes.
const UFO_WARNINGS = [
  [0x225, 4],
  [0x229, 4],
  [0x22d, 4],
];
const UFO_GONE = [0x237, 3];
const UFO_TICKER = 'base';

// The saucer's height over the ground, in steps of land (SIMSPR.DLL 0x1003161a: 0x1400 to 0x6400,
// read as the swarm's 0x1e00 is read as 30), or 0x1400 to 0x2800 when it is given places to go.
const UFO_LIFT = [20, 100];
const UFO_LIFT_SENT = [20, 40];

// With nothing left to do a saucer wanders: each place up to 1280 steps (five tiles) each way from
// the last, and after it reaches the sixth it leaves (SIMSPR.DLL 0x10033b37, 0x10031dfc).
const UFO_HOPS = 6;
const UFO_WANDER = 5;

// How many saucers come (SIMDSTR.DLL 0x1001abdf, 0x1001ac07): for an attack 3 x (2 + level), for
// crop circles 5 + 3 x level, else one; never more than one for every 16 tiles across the map and
// one more, nor the most the settings allow.  The level is 0 but for a cheat (0x100181cb).
const UFO_SAUCERS = { attack: 6, crop: 5, abduct: 1, visit: 1 };

// What each saucer is given (SIMDSTR.DLL 0x1001aca1 to 0x1001ad8e, SIMSPR.DLL 0x10035389: each to
// the saucer with the fewest things to do): five abductions unless it is a visit; and when it is a
// visit, or there are two buildings or two blocks of fields or fewer, two flights to anywhere on
// the map for each saucer.
const UFO_ABDUCTIONS = 5;
const UFO_FLIGHTS = 2;

// How fast a saucer flies: 2.6 steps (256 a tile) a millisecond (SIMSPR.DLL 0x100313f6: 0.6 + 2),
// in tiles a second.
const UFO_SPEED = (2.6 * 1000) / 256;

// At a building or a block of fields the saucer lasers it for 5000 ms (SIMSPR.DLL 0x10032be2,
// 0x10032860), then the building is hit or the circle pressed.
const UFO_LASER_TICKS = 5 / FIRE_TICK;

// An abduction takes someone within 0x200 steps (two tiles) of the saucer (SIMSPR.DLL 0x10033473).
const UFO_ABDUCT_REACH = 2;

// The game gives up on the saucers 600 ticks after they came (SIMDSTR.DLL 0x10019aed).
const UFO_GIVE_UP = 600;

// The red "ALIENS!!" headlines while it is out (0x234 to 0x236, at random whatever the visit) are
// the advisers' (alerts.js).

// ----- estimates (not in the game's files or code) -----
// The crop circles' three (0x231 to 0x233) as the first is pressed.
const UFO_CIRCLES_NEWS = [0x231, 3];

// How long the beam shows when the saucer takes someone up (the game's own beam time was not
// read), and someone is taken when a building stands within reach (the game takes a person or a
// car from the streets, which the city here does not keep).
const UFO_SUCK_TICKS = 3 / FIRE_TICK;

// How long it takes to climb away and fade when it leaves, in ticks, and how long an explosion in
// the air lasts.
const UFO_LEAVE_TICKS = 4;
export const UFO_BLAST_TICKS = 6;

// Everything the UFO reads from the settings file, in one object.
export function readUfo(assets) {
  const section = disasterIni(assets).UFODisasterTunables;
  const read = { ok: !!section };
  for (const name in UFO_TUNABLES) {
    const [key, fallback] = UFO_TUNABLES[name];
    // the file ends some lines with a semicolon ("= 0;")
    const n = section ? parseInt(section.get(key), 10) : NaN;
    read[name] = isNaN(n) ? fallback : n;
  }
  return read;
}

// Methods of Sim (see ./sim.js).
export const visiting = {
  startUfos(seed) {
    this.ufoSettings = readUfo(this.editor.assets);
    this.ufoRnd = mulberry(seed >>> 0);
    // the visits of now (the game allows one at a time)
    this.ufos = [];
    this.ufoMonths = 0;
    this.ufoCount = 0;
    this.ufoBombed = 0;
    this.ufoCircles = 0;
    this.ufoAbducted = 0;
    // what the saucers did this tick that is heard: 'bomb', 'hit', 'circle', 'blast'
    this.ufoHeard = [];
  },

  // Once a month, with disasters on (SIMDSTR.DLL 0x1001959c).
  ufoMonth() {
    const set = this.ufoSettings;
    if (!this.disasters || !set.ok || this.ufos.length) {
      return null;
    }
    this.ufoMonths++;
    if (this.ufoMonths <= set.monthsLeast) {
      return null;
    }
    if (between(this.ufoRnd, 0, 10000) >= set.chance) {
      return null;
    }
    return this.startUfo(true);
  },

  // What kind of visit the year allows (SIMDSTR.DLL 0x100180ca).
  ufoKind() {
    const set = this.ufoSettings;
    const rnd = this.ufoRnd;
    const year = this.date ? this.date.y : set.yearAttack;
    if (year >= set.yearAttack && between(rnd, 0, 100) >= 10) {
      return 'attack';
    }
    if (year >= set.yearCrop && between(rnd, 0, 100) >= 30) {
      return 'crop';
    }
    if (year >= set.yearAbduct && between(rnd, 0, 100) >= 5) {
      return 'abduct';
    }
    return 'visit';
  },

  // Starts a visit (SIMDSTR.DLL 0x100180ca, 0x100196d1).  One that comes by itself has its warnings
  // first; one from the Disasters menu comes at the next tick.  Returns it, or null when one is out
  // already or the year is before the first the game allows.
  startUfo(self = false, kind = null) {
    const set = this.ufoSettings;
    if (this.ufos.length >= set.most) {
      return null;
    }
    if (this.date && this.date.y < set.yearVisit) {
      return null;
    }
    const ufo = {
      // 0 to 3: before the warnings and the saucers; 'out'; 'leaving'
      stage: self ? 0 : 3,
      ticks: 0,
      kind: kind || this.ufoKind(),
      menu: !self,
      shown: false,
      saucers: [],
      bombed: 0,
      circles: 0,
      abducted: 0,
    };
    // from the menu the game sets its timers to 0, so the saucers come at the next tick
    if (!self) {
      ufo.ticks = set.attack - 1;
    }
    this.ufos.push(ufo);
    this.ufoMonths = 0;
    this.ufoCount++;
    return ufo;
  },

  ufoNews([first, count]) {
    return [UFO_TICKER, first + between(this.ufoRnd, 0, count)];
  },

  // The class an attack counts a building in (SIMDSTR.DLL 0x10019c66).
  ufoClass(building) {
    const parents = this.auraSettings ? this.auraSettings.parents : new Map();
    for (let kind = building.fam, steps = 0; kind && steps < 8; steps++) {
      for (const [name, families] of UFO_CLASSES) {
        if (families.includes(kind)) {
          return name;
        }
      }
      kind = parents.get(kind);
    }
    return 'lowTech';
  },

  // The buildings an attack bombs (SIMDSTR.DLL 0x10019cf6): each class up to its cap, all of them
  // up to the total.  The order they are looked at is drawn at random here (an estimate).
  ufoTargets() {
    const set = this.ufoSettings;
    const rnd = this.ufoRnd;
    const left = this.city.buildings.filter((b) => b.fam && !this.ruined(b));
    const taken = { lowTech: 0, highTech: 0, power: 0, spaceport: 0, landmark: 0 };
    const out = [];
    while (left.length && out.length < set.total) {
      const b = left.splice(between(rnd, 0, left.length), 1)[0];
      const cls = this.ufoClass(b);
      if (taken[cls] < set[cls]) {
        taken[cls]++;
        out.push(b);
      }
    }
    return out;
  },

  // Whether a 4 by 4 block from (x, y) is all the farms' fields (SIMDSTR.DLL 0x1001a52c).
  farmBlock(x, y) {
    const editor = this.editor;
    for (let j = 0; j < CIRCLE_SIZE; j++) {
      for (let i = 0; i < CIRCLE_SIZE; i++) {
        const b = editor.buildingAt(x + i, y + j);
        if (!b || b.fam !== FARM_FAMILY || (b.w || 1) > 1 || this.ruined(b)) {
          return false;
        }
      }
    }
    return true;
  },

  // Blocks of fields for crop circles (SIMDSTR.DLL 0x1001a560), up to the most, none overlapping.
  circleSpots() {
    const set = this.ufoSettings;
    const N = this.N;
    const out = [];
    for (let y = 0; y + CIRCLE_SIZE <= N && out.length < set.circles; y++) {
      for (let x = 0; x + CIRCLE_SIZE <= N && out.length < set.circles; x++) {
        const clear = out.every(
          (s) => Math.abs(s.x - x) >= CIRCLE_SIZE || Math.abs(s.y - y) >= CIRCLE_SIZE,
        );
        if (clear && this.farmBlock(x, y)) {
          out.push({ x, y });
        }
      }
    }
    return out;
  },

  // A place within UFO_WANDER tiles of (x, y), kept on the map (SIMSPR.DLL 0x10033b37).
  ufoWander(x, y) {
    const rnd = this.ufoRnd;
    const N = this.N;
    const clamp = (v) => Math.max(1, Math.min(N - 1, v));
    return {
      x: clamp(x + (rnd() * 2 - 1) * UFO_WANDER),
      y: clamp(y + (rnd() * 2 - 1) * UFO_WANDER),
    };
  },

  // The saucers come (SIMDSTR.DLL 0x1001ab55): how many, and what each is given to do.
  sendSaucers(ufo) {
    const rnd = this.ufoRnd;
    const N = this.N;
    // with the "UFO Swarm" cheat on, the settings' swarm whatever the kind (SIMDSTR.DLL 0x1001ac4a)
    const count = this.cheatOn('ufos')
      ? this.ufoSettings.cheatSaucers
      : Math.max(
          1,
          Math.min(UFO_SAUCERS[ufo.kind], Math.floor(N / 16) + 1, this.ufoSettings.saucersMost),
        );
    const anywhere = () => ({ x: 1 + rnd() * (N - 2), y: 1 + rnd() * (N - 2) });
    for (let i = 0; i < count; i++) {
      // each comes in at a place drawn on the map (SIMSPR.DLL 0x1003166a)
      const at = anywhere();
      ufo.saucers.push({
        x: at.x,
        y: at.y,
        px: at.x,
        py: at.y,
        lift: between(rnd, UFO_LIFT[0], UFO_LIFT[1] + 1),
        // what it is to do, in turn: { act: 'abduct' | 'bomb' | 'circle' | 'fly', x, y, ... }
        jobs: [],
        // where it wanders to when it has nothing to do, and how many places it has reached
        to: this.ufoWander(at.x, at.y),
        hops: 0,
        // 'out', 'leave', 'blast'
        stage: 'out',
        ticks: 0,
        // ticks left of the laser at the job in hand, and of the beam
        laser: 0,
        beam: 0,
        fade: 1,
        bombs: [],
        explodes: false,
        n: i,
      });
    }
    const give = (job) => {
      let least = ufo.saucers[0];
      for (const saucer of ufo.saucers) {
        if (saucer.jobs.length < least.jobs.length) {
          least = saucer;
        }
      }
      least.jobs.push(job);
    };
    if (ufo.kind !== 'visit') {
      for (let k = 0; k < UFO_ABDUCTIONS; k++) {
        give({ act: 'abduct' });
      }
    }
    const targets = ufo.kind === 'attack' ? this.ufoTargets() : [];
    for (const b of targets) {
      give({ act: 'bomb', x: b.x + (b.w || 1) / 2, y: b.y + (b.d || 1) / 2, building: b });
    }
    const spots = ufo.kind === 'attack' || ufo.kind === 'crop' ? this.circleSpots() : [];
    for (const spot of spots) {
      give({ act: 'circle', x: spot.x + CIRCLE_SIZE / 2, y: spot.y + CIRCLE_SIZE / 2, spot });
    }
    if (ufo.kind === 'visit' || targets.length <= 2 || spots.length <= 2) {
      for (const saucer of ufo.saucers) {
        for (let k = 0; k < UFO_FLIGHTS; k++) {
          saucer.jobs.push({ act: 'fly', ...anywhere() });
        }
      }
    }
    for (const saucer of ufo.saucers) {
      if (saucer.jobs.length) {
        saucer.lift = between(rnd, UFO_LIFT_SENT[0], UFO_LIFT_SENT[1] + 1);
      }
    }
  },

  // What a saucer does when it is done with a building or a block of fields, or takes someone up
  // (SIMDSTR.DLL 0x1001afaf).  Returns headline news, or null.
  ufoAct(ufo, saucer, job) {
    const set = this.ufoSettings;
    const rnd = this.ufoRnd;
    if (job.act === 'bomb' && job.building && !this.ruined(job.building)) {
      const b = job.building;
      saucer.bombs.push({ x: job.x, y: job.y, ticks: 0, kind: between(rnd, 0, 4) });
      this.ufoHeard.push('bomb', 'hit');
      // a bomb sets the building alight, else destroys it (0x1001b3a9, 0x1001b247)
      if (between(rnd, 0, 100) < set.catchFire && this.ignite(b.x, b.y)) {
        ufo.bombed++;
        this.ufoBombed++;
      } else if (between(rnd, 0, 100) < set.destroyed) {
        this.wreckingBy(ufo, () => this.ruin(b, DESTROYED));
        ufo.bombed++;
        this.ufoBombed++;
      }
      return null;
    }
    if (job.act === 'circle' && job.spot && this.farmBlock(job.spot.x, job.spot.y)) {
      if (this.pressCircle(job.spot)) {
        ufo.circles++;
        this.ufoCircles++;
        return ufo.circles === 1 ? this.ufoNews(UFO_CIRCLES_NEWS) : null;
      }
      return null;
    }
    if (job.act === 'abduct' && ufo.abducted < set.abductions && this.someoneNear(saucer)) {
      ufo.abducted++;
      this.ufoAbducted++;
      saucer.beam = UFO_SUCK_TICKS;
      return 'beamed';
    }
    return null;
  },

  // Whether anyone is within reach of a saucer to take up (see UFO_SUCK_TICKS).
  someoneNear(saucer) {
    const editor = this.editor;
    for (let j = -UFO_ABDUCT_REACH; j <= UFO_ABDUCT_REACH; j++) {
      for (let i = -UFO_ABDUCT_REACH; i <= UFO_ABDUCT_REACH; i++) {
        const b = editor.buildingAt(Math.floor(saucer.x) + i, Math.floor(saucer.y) + j);
        if (b && b.fam && !this.ruined(b)) {
          return true;
        }
      }
    }
    return false;
  },

  // A crop circle in a block of fields (SIMDSTR.DLL 0x1001b099): the fields go and the circle stands
  // in their place.
  pressCircle(spot) {
    const editor = this.editor;
    const item = editor.catalogue().find((i) => i.id === CROP_CIRCLE);
    if (!item) {
      return false;
    }
    const tiles = [];
    for (let j = 0; j < CIRCLE_SIZE; j++) {
      for (let i = 0; i < CIRCLE_SIZE; i++) {
        tiles.push([spot.x + i, spot.y + j]);
      }
    }
    this.afterDisaster();
    const free = editor.free;
    editor.free = true;
    try {
      editor.bulldoze(tiles);
      return editor.build(item, spot.x, spot.y) === null;
    } finally {
      editor.free = free;
      editor.undoStack.length = 0;
      editor.redoStack.length = 0;
    }
  },

  // Flies a saucer towards (x, y) for a tick.  Returns whether it is there.
  saucerFly(saucer, x, y) {
    const dx = x - saucer.x;
    const dy = y - saucer.y;
    const d = Math.hypot(dx, dy);
    const step = UFO_SPEED * FIRE_TICK;
    if (d > step) {
      saucer.x += (dx / d) * step;
      saucer.y += (dy / d) * step;
      return false;
    }
    saucer.x = x;
    saucer.y = y;
    return true;
  },

  // One tick of a saucer (SIMSPR.DLL 0x10031c72, its jobs 0x10032305).  Returns { gone, news,
  // beamed } or null.
  saucerStep(ufo, saucer) {
    const rnd = this.ufoRnd;
    saucer.px = saucer.x;
    saucer.py = saucer.y;
    saucer.ticks++;
    for (const bomb of saucer.bombs) {
      bomb.ticks++;
    }
    saucer.bombs = saucer.bombs.filter((b) => b.ticks < UFO_BLAST_TICKS);
    saucer.beam = Math.max(0, saucer.beam - 1);
    if (saucer.stage === 'blast') {
      return saucer.ticks >= UFO_BLAST_TICKS ? { gone: true } : null;
    }
    if (saucer.stage === 'leave') {
      saucer.lift += 10;
      saucer.fade = Math.max(0, 1 - saucer.ticks / UFO_LEAVE_TICKS);
      if (saucer.explodes) {
        this.ufoHeard.push('blast');
        saucer.stage = 'blast';
        saucer.ticks = 0;
        saucer.fade = 0;
        return null;
      }
      return saucer.fade > 0 ? null : { gone: true };
    }
    const job = saucer.jobs[0];
    if (!job) {
      // nothing to do: it wanders, and leaves after its sixth place
      if (this.saucerFly(saucer, saucer.to.x, saucer.to.y)) {
        saucer.hops++;
        saucer.to = this.ufoWander(saucer.x, saucer.y);
        if (saucer.hops >= UFO_HOPS) {
          // leaving: one in ten explodes (SIMDSTR.DLL 0x1001adc8)
          saucer.stage = 'leave';
          saucer.ticks = 0;
          saucer.explodes = between(rnd, 0, 10000) < this.ufoSettings.explode;
        }
      }
      return null;
    }
    if (job.act === 'abduct') {
      // it takes someone up from where it is, one a tick (0x10032d3b)
      saucer.jobs.shift();
      const beamed = this.ufoAct(ufo, saucer, job) === 'beamed';
      return beamed ? { beamed } : null;
    }
    if (saucer.laser > 0) {
      saucer.beam = Math.max(saucer.beam, 1);
      if (--saucer.laser > 0) {
        return null;
      }
      saucer.jobs.shift();
      return { news: this.ufoAct(ufo, saucer, job) };
    }
    if (!this.saucerFly(saucer, job.x, job.y)) {
      return null;
    }
    if (job.act === 'fly') {
      saucer.jobs.shift();
      return null;
    }
    // there: its sound as the laser starts (0x10032936: 77, "UfoVaporizeBuilding"; 0x100325c2: 78,
    // "UfoMakeCropCircle"), then five seconds of laser
    if (job.act === 'bomb' && job.building && this.ruined(job.building)) {
      saucer.jobs.shift();
      return null;
    }
    this.ufoHeard.push(job.act === 'bomb' ? 'vaporize' : 'circle');
    saucer.laser = UFO_LASER_TICKS;
    saucer.beam = 1;
    return null;
  },

  // One tick of a visit (SIMDSTR.DLL 0x10019aed).  Returns { what, news } or null.
  ufoStep(ufo) {
    const set = this.ufoSettings;
    ufo.ticks++;
    // the warnings: each stage's time counts from the start
    const at = [set.warn1, set.warn2, set.warn3];
    if (typeof ufo.stage === 'number' && ufo.stage < 3) {
      if (ufo.ticks < at[ufo.stage]) {
        return null;
      }
      const news = this.ufoNews(UFO_WARNINGS[ufo.stage]);
      ufo.stage++;
      return { what: 'warning', news };
    }
    if (ufo.stage === 3) {
      if (ufo.ticks < set.attack) {
        return null;
      }
      ufo.stage = 'out';
      ufo.ticks = 0;
      ufo.shown = true;
      this.sendSaucers(ufo);
      this.holdClock();
      return { what: 'come' };
    }
    const result = { what: 'out', news: null, beamed: false };
    for (const saucer of ufo.saucers.slice()) {
      const step = this.saucerStep(ufo, saucer);
      if (!step) {
        continue;
      }
      result.news = step.news || result.news;
      result.beamed = result.beamed || !!step.beamed;
      if (step.gone) {
        ufo.saucers.splice(ufo.saucers.indexOf(saucer), 1);
      }
    }
    if (!ufo.saucers.length || ufo.ticks >= UFO_GIVE_UP) {
      ufo.stage = 'over';
      ufo.shown = false;
      ufo.saucers = [];
      return { what: 'gone', news: this.ufoNews(UFO_GONE) };
    }
    return result;
  },

  // One tick of every visit, at the fires' pace.  Returns { news, come, beamed, wrecked, gone,
  // last, heard }: wrecked counts the buildings bombed and the crop circles pressed, heard what
  // was done that makes a sound.
  ufoTick() {
    const before = this.ufoBombed + this.ufoCircles;
    const result = {
      news: [],
      come: null,
      beamed: false,
      wrecked: 0,
      gone: 0,
      last: false,
      heard: [],
    };
    this.ufoHeard = result.heard;
    for (const ufo of (this.ufos || []).slice()) {
      const step = this.ufoStep(ufo);
      if (!step) {
        continue;
      }
      if (step.news) {
        result.news.push(step.news);
      }
      result.beamed = result.beamed || !!step.beamed;
      if (step.what === 'come') {
        result.come = ufo;
      }
      if (step.what === 'gone') {
        this.ufos.splice(this.ufos.indexOf(ufo), 1);
        result.gone++;
      }
    }
    result.wrecked = this.ufoBombed + this.ufoCircles - before;
    if (result.gone && !this.ufos.length) {
      result.last = true;
    }
    if (result.gone) {
      this.stormGone();
    }
    return result;
  },

  // The saucers in sight, for the page, the picture and the sound.
  saucersOut() {
    const out = [];
    for (const ufo of this.ufos || []) {
      if (ufo.shown) {
        out.push(...ufo.saucers);
      }
    }
    return out;
  },
};
