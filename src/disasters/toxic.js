// Toxic clouds: when one comes, where, how it drifts, and what its rain destroys and empties.
//
// The rules are the game's own, read from its code (Apps/SIMDSTR.DLL for the disaster, SIMSPR.DLL
// for the cloud that moves), with the numbers of SC3DisasterLayer.ini
// [ToxicCloudDisasterTunables].  docs/systems/TOXIC-LOCUST-NOTES.md has the addresses and says
// which parts are estimates.  In short:
//  - With disasters on, once a month: after 48 months with no cloud, the city's score is taken:
//    675 times how polluted its air is against the most the game expects, less 30 for each of the
//    Clean Industry, Industrial Pollutant Fee and Toxic Waste Disposal ordinances in force, plus
//    60 for each toxic waste plant.  Over 120 a cloud comes, its level (0 to 4) one for each 20
//    over.  From the Disasters menu it comes at once, at a level drawn at random.
//  - It comes over industry, after three warnings in the ticker; the game holds the clock while
//    it is out.  It is one to four clouds, more the higher the level, that drift together at one
//    to three tiles a minute, low over the ground.
//  - It rains a while after it comes.  Every tick of rain, a building on a tile drawn at random
//    near it is destroyed, and a home, shop or works on another is abandoned; the reach of each
//    grows with the level.  It lasts 75 to 150 ticks.
import { AIR_BITS, AIR_SHIFT } from '../sim/environment/air-pollution.js';
import { FIRE_TICK, between } from './fire.js';
import { mulberry } from '../sim/random.js';
import { ABANDONED, kindOfFam, kindOfZone } from '../sim/rules.js';
import { disasterIni } from './wreck.js';

// The share of the months due a toxic cloud's likelihood waits for (SIMDSTR.DLL 0x1003329c).
const TOXIC_RISK_SHARE = 0.8;

// The figures in SC3DisasterLayer.ini [ToxicCloudDisasterTunables], each with the value the
// game's code falls back on (SIMDSTR.DLL reads them, with the riot's and the UFO's, in its
// settings loader).  AverageDurationBetweenOccurrences is taken as the months between clouds.
const TOXIC_TUNABLES = {
  cloudsLeast: ['MinCloudsPerInstance', 1],
  cloudsMost: ['MaxCloudsPerInstance', 4],
  speedLeast: ['MinToxicCloudSpeed', 1],
  speedMost: ['MaxToxicCloudSpeed', 3],
  warn1: ['TimeBeforeFirstPremonition', 0],
  warn2: ['TimeBeforeSecondPremonition', 20],
  warn3: ['TimeBeforeThirdPremonition', 40],
  visible: ['TimeBeforeToxicCloudVisible', 60],
  heightLeast: ['MinHeightAboveTerrain', 1],
  heightMost: ['MaxHeightAboveTerrain', 7],
  lastsLeast: ['MinCloudDuration', 75],
  lastsMost: ['MaxCloudDuration', 150],
  gap: ['AverageDurationBetweenOccurrences', 48],
  pollution: ['WeightForPollution', 675],
  cleanIndustry: ['WeightForCleanIndustryOrdinance', 30],
  polluterFee: ['WeightForIndPollutantFeeOrdinance', 30],
  wasteDisposal: ['WeightForWasteDisposalOrdinance', 30],
  plant: ['WeightForEachToxicWastePlant', 60],
  threshold: ['ThresholdScoreForToxicCloud', 120],
  perLevel: ['ScorePerLevelIncrement', 20],
  rainLeast: ['MinTimeForRainStart', 5],
  rainMost: ['MaxTimeForRainStart', 10],
  rainLastsLeast: ['MinRainDuration', 75],
  rainLastsMost: ['MaxRainDuration', 175],
  rainGap: ['MinGapBetweenRains', 125],
  abandonReach: ['AbandonRadiusIncrementPerLevel', 3],
  destroyReach: ['DestructionRadiusIncrementPerLevel', 2],
  destroyChance: ['DestructionLikelihood', 1000],
  abandonChance: ['AbandonLikelihood', 1000],
};

// The ordinances that lower the score: Clean Industry, Industrial Pollutant Fee and Toxic Waste
// Disposal (SIMDSTR.DLL 0x10014c98), and the toxic waste plant's family, which raises it.
const TOXIC_LAWS = [
  [0xe2f6e7ea, 'cleanIndustry'],
  [0x02f6e7e2, 'polluterFee'],
  [0xa2f917cf, 'wasteDisposal'],
];
export const TOXIC_PLANT = 0x4a39;

// The levels: 0 to 4 (SIMDSTR.DLL 0x100168bb, 0x100149ee).
const TOXIC_LEVELS = 5;

// The ticker's headlines in SC3MBEStringsNewstickerTriggered.IXF: the three warnings, each one of
// three, and one of two as it goes (SIMDSTR.DLL 0x1001721b).
const TOXIC_WARNINGS = [
  [0x64, 3],
  [0x6a, 3],
  [0x6d, 3],
];
const TOXIC_GONE = [0xc8, 2];
const TOXIC_TICKER = 'mbe';

// The tile weights the site is chosen by (SIMDSTR.DLL 0x1001534d): light, medium and dense
// industrial zones, and more where a building stands; and the total a site is good enough at
// (more than 79, 0x10014ac1).
const ZONE_WEIGHT = { 9: 2, 10: 3, 11: 4 };
const BUILT_WEIGHT = 4;
const SITE_ENOUGH = 80;

// Each cloud is put within this many tiles of the site, and no nearer the map's edge (0x600,
// SIMDSTR.DLL 0x10016a9e).
const CLOUD_SPREAD = 6;

// A zone the abandoning passes over (SIMDSTR.DLL 0x1001690c).
const KEPT_ZONE = 0x16;

// The state a destroyed building is put in, the disaster layer's reason 0x10 (as the locusts'
// 0x20 is their state 32): "Fire Damaged", rubble.
export const TOXIC_RUIN = 16;

// The red "TOXIC CLOUD!!!" headlines while it is out are the advisers' (alerts.js).

// ----- estimates (not in the game's files or code) -----

// The game grows a site out from a tile in four directions until its weights pass 79.  Here it
// grows a square from each of up to SITE_SEEDS industrial tiles drawn at random, out to SITE_GROW
// tiles each way, and takes the first good enough, else the best.
const SITE_SEEDS = 64;
const SITE_GROW = 5;

// How many tiles each way of its middle a cloud covers, for the rectangles its rain reaches: the
// picture is about five tiles across.
const CLOUD_HALF = 2;

// How long the clouds take to thin away when it is over, in ticks.
const CLOUD_FADE_TICKS = 10;

// Everything the toxic cloud reads from the settings file, in one object.
export function readToxic(assets) {
  const section = disasterIni(assets).ToxicCloudDisasterTunables;
  const read = { ok: !!section };
  for (const name in TOXIC_TUNABLES) {
    const [key, fallback] = TOXIC_TUNABLES[name];
    const n = section ? parseInt(section.get(key), 10) : NaN;
    read[name] = isNaN(n) ? fallback : n;
  }
  // the code's own limits (the settings loader): at least one cloud, a longer most than least
  read.cloudsLeast = Math.max(1, read.cloudsLeast);
  read.lastsMost = Math.max(read.lastsLeast + 1, read.lastsMost);
  read.rainMost = Math.max(read.rainLeast + 1, read.rainMost);
  read.rainLastsMost = Math.max(read.rainLastsLeast + 1, read.rainLastsMost);
  return read;
}

// Methods of Sim (see ./sim.js).
export const clouding = {
  startToxic(seed) {
    this.toxicSettings = readToxic(this.editor.assets);
    this.toxicRnd = mulberry(seed >>> 0);
    // the toxic clouds of now (one at a time)
    this.toxics = [];
    this.toxicMonths = 0;
    this.toxicCount = 0;
    this.toxicWrecked = 0;
    this.toxicAbandoned = 0;
  },

  // The city's score (SIMDSTR.DLL 0x10014c98): how polluted its air is on average against the
  // most the game expects, weighed; less for the ordinances, more for each toxic waste plant.
  toxicScore() {
    const set = this.toxicSettings;
    const half = this.N >> 1;
    let sum = 0;
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        sum += (this.city.pollutionWord(sx, sy) & AIR_BITS) >>> AIR_SHIFT;
      }
    }
    const most = (this.tuning && this.tuning.airMost) || 11000;
    let score = Math.floor((set.pollution * (sum / (half * half))) / most);
    for (const [key, name] of TOXIC_LAWS) {
      if (this.enacted && this.enacted(key)) {
        score -= set[name];
      }
    }
    let plants = 0;
    for (const b of this.city.buildings) {
      if (b.fam === TOXIC_PLANT && !this.ruined(b)) {
        plants++;
      }
    }
    return score + plants * set.plant;
  },

  // The likelihood of a toxic cloud the Public Safety adviser reads each month (SIMDSTR.DLL
  // 0x10014fc8, gathered by SIMADV.DLL 0x100140c4): 1 where no cloud is under way, the months
  // counted since the last have come to four fifths of those due, and the city's score is over the
  // threshold; else 0.  (The game draws the months due between none and twice the gap, 0x10014e93;
  // the port takes the gap, as toxicMonth does.)
  toxicRisk() {
    const set = this.toxicSettings;
    if (!set || !set.ok || this.toxics.length >= 1) {
      return 0;
    }
    if (this.toxicMonths < Math.trunc(set.gap * TOXIC_RISK_SHARE)) {
      return 0;
    }
    return this.toxicScore() > set.threshold ? 1 : 0;
  },

  // Once a month, with disasters on (SIMDSTR.DLL 0x100168bb).
  toxicMonth() {
    const set = this.toxicSettings;
    if (!this.disasters || !set.ok || this.toxics.length) {
      return null;
    }
    this.toxicMonths++;
    if (this.toxicMonths < set.gap) {
      return null;
    }
    const score = this.toxicScore();
    if (score <= set.threshold) {
      return null;
    }
    const level = Math.min(TOXIC_LEVELS - 1, Math.floor((score - set.threshold) / set.perLevel));
    return this.startToxicCloud(true, level);
  },

  // A tile's weight for the site (SIMDSTR.DLL 0x1001534d).
  toxicWeight(x, y) {
    const zone = ZONE_WEIGHT[this.city.zoneAt(x, y)];
    if (!zone) {
      return 0;
    }
    return zone + (this.editor.buildingAt(x, y) ? BUILT_WEIGHT : 0);
  },

  // Where a cloud comes: over industry (SIMDSTR.DLL 0x10014ac1; how it is grown is an estimate,
  // above).  A city with no industry gets a place at random.
  toxicSite() {
    const N = this.N;
    const rnd = this.toxicRnd;
    const industry = [];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (kindOfZone(this.city.zoneAt(x, y)) === 'i') {
          industry.push(y * N + x);
        }
      }
    }
    const edge = CLOUD_SPREAD;
    const keep = (v) => Math.max(edge, Math.min(N - 1 - edge, v));
    if (!industry.length) {
      return { x: between(rnd, edge, N - edge), y: between(rnd, edge, N - edge) };
    }
    let best = null;
    for (let i = 0; i < SITE_SEEDS; i++) {
      const k = industry[between(rnd, 0, industry.length)];
      const x0 = k % N;
      const y0 = (k - x0) / N;
      let total = 0;
      for (let r = 0; r <= SITE_GROW; r++) {
        // the ring r tiles out
        for (let y = y0 - r; y <= y0 + r; y++) {
          for (let x = x0 - r; x <= x0 + r; x++) {
            if (Math.max(Math.abs(x - x0), Math.abs(y - y0)) !== r || !this.editor.inside(x, y)) {
              continue;
            }
            total += this.toxicWeight(x, y);
          }
        }
        if (total >= SITE_ENOUGH) {
          return { x: keep(x0), y: keep(y0) };
        }
      }
      if (!best || total > best.total) {
        best = { x: keep(x0), y: keep(y0), total };
      }
    }
    return { x: best.x, y: best.y };
  },

  // Starts a toxic cloud (SIMDSTR.DLL 0x10014a08).  One that comes by itself has its warnings
  // first; one from the Disasters menu, at a level drawn at random (0x100149ee), comes at the next
  // tick.  Returns it, or null when one is out already.
  startToxicCloud(self = false, level = null) {
    const set = this.toxicSettings;
    if (this.toxics.length) {
      return null;
    }
    const rnd = this.toxicRnd;
    const site = this.toxicSite();
    const heading = rnd() * 2 * Math.PI;
    // tiles a minute, as tiles a tick
    const speed = (between(rnd, set.speedLeast, set.speedMost + 1) / 60) * FIRE_TICK;
    const toxic = {
      // 0 to 3: before the warnings and the cloud; 'out'; 'leaving'
      stage: self ? 0 : 3,
      ticks: 0,
      level: level === null ? between(rnd, 0, TOXIC_LEVELS) : level,
      x: site.x + 0.5,
      y: site.y + 0.5,
      dx: Math.cos(heading) * speed,
      dy: Math.sin(heading) * speed,
      menu: !self,
      shown: false,
      clouds: [],
      lasts: 0,
      rainIn: 0,
      raining: false,
      rainLeft: 0,
      rains: 0,
      wrecked: 0,
      abandoned: 0,
    };
    if (!self) {
      toxic.ticks = set.visible - 1;
    }
    this.toxics.push(toxic);
    this.toxicMonths = 0;
    this.toxicCount++;
    return toxic;
  },

  toxicNews([first, count]) {
    return [TOXIC_TICKER, first + between(this.toxicRnd, 0, count)];
  },

  // The clouds come (SIMDSTR.DLL 0x10016a9e): more the higher the level, each near the site and
  // kept off the map's edge, each at its own height over the ground.
  spawnClouds(toxic) {
    const set = this.toxicSettings;
    const rnd = this.toxicRnd;
    const N = this.N;
    const count =
      set.cloudsLeast +
      Math.floor(((set.cloudsMost - set.cloudsLeast) * (toxic.level + 1)) / TOXIC_LEVELS);
    const keep = (v) => Math.max(CLOUD_SPREAD, Math.min(N - CLOUD_SPREAD, v));
    for (let i = 0; i < count; i++) {
      const x = keep(toxic.x + (i ? between(rnd, -CLOUD_SPREAD, CLOUD_SPREAD + 1) : 0));
      const y = keep(toxic.y + (i ? between(rnd, -CLOUD_SPREAD, CLOUD_SPREAD + 1) : 0));
      toxic.clouds.push({
        x,
        y,
        px: x,
        py: y,
        lift: between(rnd, set.heightLeast, set.heightMost + 1),
        n: i,
        fade: 1,
      });
    }
  },

  // The tiles the clouds are over: [x0, y0, x1, y1] (SIMDSTR.DLL keeps it at +0x8c).
  cloudBox(toxic) {
    let box = null;
    for (const c of toxic.clouds) {
      const x0 = Math.floor(c.x) - CLOUD_HALF;
      const y0 = Math.floor(c.y) - CLOUD_HALF;
      const x1 = Math.floor(c.x) + CLOUD_HALF;
      const y1 = Math.floor(c.y) + CLOUD_HALF;
      box = box
        ? [Math.min(box[0], x0), Math.min(box[1], y0), Math.max(box[2], x1), Math.max(box[3], y1)]
        : [x0, y0, x1, y1];
    }
    return box;
  },

  // One tick of rain (SIMDSTR.DLL 0x1001690c): a building on a tile drawn at random within the
  // destruction reach is destroyed, and a home, shop or works on one within the abandon reach is
  // abandoned, each by its likelihood in 1,000.
  toxicRain(toxic) {
    const set = this.toxicSettings;
    const rnd = this.toxicRnd;
    const box = this.cloudBox(toxic);
    if (!box) {
      return;
    }
    const pick = (grow) => [
      between(rnd, box[0] - grow, box[2] + grow + 1),
      between(rnd, box[1] - grow, box[3] + grow + 1),
    ];
    // the cloud's count for the Public Safety adviser's report (reports.js): one for everything
    // a drop lands on, whatever comes of it (0x1001690c counts the occupant found in both
    // branches), and what the destroyed cost
    const landsOn = (x, y, b) => {
      if (b || this.editor.pieceAt(x, y)) {
        toxic.lost = (toxic.lost || 0) + 1;
      }
    };
    if (between(rnd, 0, 1000) < set.destroyChance) {
      const [x, y] = pick((toxic.level + 1) * set.destroyReach);
      const b = this.editor.inside(x, y) && this.editor.buildingAt(x, y);
      if (this.editor.inside(x, y)) {
        landsOn(x, y, b);
      }
      if (b && !this.ruined(b)) {
        const before = this.damage || 0;
        this.ruin(b, TOXIC_RUIN);
        toxic.cost = (toxic.cost || 0) + (this.damage || 0) - before;
        toxic.wrecked++;
        this.toxicWrecked++;
      }
    }
    if (between(rnd, 0, 1000) < set.abandonChance) {
      const [x, y] = pick((toxic.level + 1) * set.abandonReach);
      const b = this.editor.inside(x, y) && this.editor.buildingAt(x, y);
      if (this.editor.inside(x, y)) {
        landsOn(x, y, b);
      }
      if (
        b &&
        kindOfFam(b.fam) &&
        !this.ruined(b) &&
        (b.st & 255) !== ABANDONED &&
        this.city.zoneAt(x, y) !== KEPT_ZONE
      ) {
        // the people leave; nothing is destroyed, so nothing counts for the relief
        this.ruin(b, ABANDONED, false);
        toxic.abandoned++;
        this.toxicAbandoned++;
      }
    }
  },

  // One tick of a toxic cloud (SIMDSTR.DLL 0x10017400).  Returns what happened, or null.
  toxicStep(toxic) {
    const set = this.toxicSettings;
    const rnd = this.toxicRnd;
    toxic.ticks++;
    // the warnings: each stage's time counts from the one before
    const waits = [set.warn1, set.warn2, set.warn3];
    if (typeof toxic.stage === 'number' && toxic.stage < 3) {
      if (toxic.ticks < waits[toxic.stage]) {
        return null;
      }
      const news = this.toxicNews(TOXIC_WARNINGS[toxic.stage]);
      toxic.stage++;
      toxic.ticks = 0;
      return { what: 'warning', news };
    }
    if (toxic.stage === 3) {
      if (toxic.ticks < set.visible) {
        return null;
      }
      toxic.stage = 'out';
      toxic.ticks = 0;
      toxic.shown = true;
      toxic.lasts = between(rnd, set.lastsLeast, set.lastsMost + 1);
      toxic.rainIn = between(rnd, set.rainLeast, set.rainMost + 1);
      this.spawnClouds(toxic);
      this.holdClock();
      return { what: 'come' };
    }
    // the clouds drift together, turning back at the map's edge
    const N = this.N;
    for (const c of toxic.clouds) {
      c.px = c.x;
      c.py = c.y;
    }
    for (const c of toxic.clouds) {
      if (c.x + toxic.dx < CLOUD_SPREAD || c.x + toxic.dx > N - CLOUD_SPREAD) {
        toxic.dx = -toxic.dx;
      }
      if (c.y + toxic.dy < CLOUD_SPREAD || c.y + toxic.dy > N - CLOUD_SPREAD) {
        toxic.dy = -toxic.dy;
      }
    }
    for (const c of toxic.clouds) {
      c.x += toxic.dx;
      c.y += toxic.dy;
    }
    if (toxic.stage === 'leaving') {
      const fade = Math.max(0, 1 - toxic.ticks / CLOUD_FADE_TICKS);
      for (const c of toxic.clouds) {
        c.fade = fade;
      }
      if (fade > 0) {
        return null;
      }
      toxic.stage = 'over';
      toxic.shown = false;
      return { what: 'gone', news: this.toxicNews(TOXIC_GONE) };
    }
    // its rains: on for a while, then off for at least MinGapBetweenRains
    let rained = false;
    if (toxic.raining) {
      this.toxicRain(toxic);
      rained = true;
      if (--toxic.rainLeft <= 0) {
        toxic.raining = false;
        toxic.rainIn = between(rnd, set.rainLeast, set.rainMost + 1) + set.rainGap;
      }
    } else if (--toxic.rainIn <= 0) {
      toxic.raining = true;
      toxic.rains++;
      toxic.rainLeft = between(rnd, set.rainLastsLeast, set.rainLastsMost + 1);
    }
    if (toxic.ticks >= toxic.lasts) {
      toxic.stage = 'leaving';
      toxic.raining = false;
      toxic.ticks = 0;
    }
    return rained ? { what: 'rain' } : null;
  },

  // One tick of every toxic cloud, at the fires' pace.  Returns { news, come, wrecked, gone, last }.
  toxicTick() {
    const result = { news: [], come: null, wrecked: 0, gone: 0, last: false };
    for (const toxic of (this.toxics || []).slice()) {
      const before = toxic.wrecked + toxic.abandoned;
      const step = this.toxicStep(toxic);
      result.wrecked += toxic.wrecked + toxic.abandoned - before;
      if (!step) {
        continue;
      }
      if (step.news) {
        result.news.push(step.news);
      }
      if (step.what === 'come') {
        result.come = toxic;
      }
      if (step.what === 'gone') {
        this.toxics.splice(this.toxics.indexOf(toxic), 1);
        result.gone++;
      }
    }
    if (result.gone && !this.toxics.length) {
      result.last = true;
    }
    if (result.gone) {
      this.stormGone();
    }
    return result;
  },

  // The clouds in sight, for the page, the picture and the sound.
  cloudsOut() {
    const out = [];
    for (const toxic of this.toxics || []) {
      if (toxic.shown) {
        out.push(...toxic.clouds);
      }
    }
    return out;
  },
};
