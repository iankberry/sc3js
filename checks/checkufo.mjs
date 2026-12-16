// Exercises the UFO (disasters/ufo.js) without a browser (docs/systems/UFO-SPACE-JUNK-NOTES.md).
//  1. The settings: the figures of SC3DisasterLayer.ini [UFODisasterTunables], as the notes quote
//     them, and the crop circle in the game's catalogue.
//  2. What a visit is by the year: before 1950 always a visit; from 2000 nine in ten attacks.
//  3. A UFO by itself: none before 300 months; when one comes, three warnings at 0, 60 and 120
//     ticks, the saucer at 180, holding the clock.
//  4. From the Disasters menu: the saucers at the next tick, six for an attack on a big map.  An
//     attack bombs up to 12 buildings, each class up to its cap, and sets each alight; a visit only
//     flies about; the saucers go, and the last word comes from the ticker.
//  5. Crop circles: pressed into 4 by 4 blocks of the farms' fields, at most three.
//  6. An abduction: up to three taken up.  6b. A saucer flies to its building at 2.6 steps a
//     millisecond and lasers it for 5 seconds.
//  7. The picture and the sound: the saucer's five drawings, its shadow, its beam and the four
//     smokes at every zoom; the saucer drawn in the view over its shadow, its beam while it beams,
//     the smoke where a bomb lands; sound 74.
// usage: node checks/checkufo.mjs [game folder]  (default: game/ at the top of the repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import { paintMovers } from '../src/motion/paint.js';
import { UFO_FRAMES, UFO_SMOKE_FRAMES } from '../src/motion/rules.js';
import { Scene } from '../src/render/scene.js';
import { Surface } from '../src/render/surface.js';
import { UFO_SOUND } from '../src/sound/ambience.js';
import { FIRE_TICK } from '../src/disasters/fire.js';
import { CROP_CIRCLE, readUfo } from '../src/disasters/ufo.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets, png } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';

const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i);
const start = (word, opts = {}) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7, ...opts });
  sim.survey();
  return { city, editor, sim };
};
// Ticks the UFOs until none is left.  Returns the ticks, the news and what each tick reported.
const ufoOut = (sim, most = 2000) => {
  const sum = { ticks: 0, news: [], came: -1, wrecked: 0, beamed: 0, last: false, heard: [] };
  while (sim.ufos.length) {
    must(sum.ticks++ < most, 'the UFO did not go in ' + most + ' ticks');
    const r = sim.ufoTick();
    sim.fireTick();
    sum.news.push(...r.news);
    if (r.come && sum.came < 0) {
      sum.came = sum.ticks;
      must(sim.clockHeld(), 'the clock is not held while the UFO is out');
    }
    sum.wrecked += r.wrecked;
    sum.heard.push(...r.heard);
    sum.beamed += r.beamed ? 1 : 0;
    sum.last = sum.last || r.last;
  }
  return sum;
};

// ----- 1. the settings -----
{
  const u = readUfo(assets);
  must(u.ok, 'no [UFODisasterTunables] in SC3DisasterLayer.ini');
  const want = {
    most: 1,
    monthsLeast: 300,
    chance: 33,
    warn1: 0,
    warn2: 60,
    warn3: 120,
    attack: 180,
    explode: 1000,
    abductions: 3,
    circles: 3,
    lowTech: 6,
    highTech: 3,
    power: 2,
    total: 12,
    yearVisit: 1900,
    yearAbduct: 1950,
    yearCrop: 1975,
    yearAttack: 2000,
  };
  for (const k in want) {
    must(u[k] === want[k], k + ' is ' + u[k] + ', not ' + want[k]);
  }
  const { editor } = start('Farmsville');
  const circle = editor.catalogue().find((i) => i.id === CROP_CIRCLE);
  must(circle, 'no crop circle (0x13ce) in the catalogue');
  console.log('1. settings: ok, crop circle ' + circle.w + 'x' + circle.d);
}

// ----- 2. what a visit is by the year -----
{
  const { sim } = start('Farmsville');
  const count = (year) => {
    sim.day = dayOf(year, 6, 1);
    const seen = { visit: 0, abduct: 0, crop: 0, attack: 0 };
    for (let i = 0; i < 2000; i++) {
      seen[sim.ufoKind()]++;
    }
    return seen;
  };
  const early = count(1920);
  must(early.visit === 2000, 'before 1950 not always a visit: ' + JSON.stringify(early));
  const late = count(2010);
  must(
    late.attack > 1700 && late.attack < 1900,
    'from 2000 not nine in ten attacks: ' + JSON.stringify(late),
  );
  const mid = count(1980);
  must(!mid.attack && mid.crop > 1300 && mid.crop < 1500, 'in 1980: ' + JSON.stringify(mid));
  console.log('2. kinds: ok, 2010 ' + JSON.stringify(late) + ', 1980 ' + JSON.stringify(mid));
}

// ----- 3. a UFO by itself -----
{
  const { sim } = start('Farmsville');
  sim.disasters = true;
  for (let m = 0; m < 300; m++) {
    must(!sim.ufoMonth(), 'a UFO came by itself in month ' + (m + 1));
  }
  let ufo = null;
  for (let m = 0; m < 200000 && !ufo; m++) {
    ufo = sim.ufoMonth();
  }
  must(ufo && ufo.stage === 0 && !ufo.menu, 'no UFO came by itself');
  const warned = [];
  let came = -1;
  for (let t = 1; t <= 200 && came < 0; t++) {
    const r = sim.ufoTick();
    if (r.news.length && !r.come) {
      warned.push(t);
    }
    if (r.come) {
      came = t;
    }
  }
  must(warned.length === 3, 'warnings at ' + warned.join(', '));
  must(
    warned[1] - warned[0] === 59 && warned[2] - warned[1] === 60,
    'warnings at ' + warned.join(', '),
  );
  must(came === 180, 'the saucer came at tick ' + came + ', not 180');
  must(sim.clockHeld(), 'the clock is not held');
  console.log('3. by itself: ok, warnings at ticks ' + warned.join(', ') + ', saucer at ' + came);
}

// ----- 4. from the menu: an attack, and a visit -----
{
  const { sim, city } = start('Farmsville');
  sim.day = dayOf(2010, 6, 1);
  const standing = city.buildings.filter((b) => b.fam && !sim.ruined(b)).length;
  const ufo = sim.startUfo(false, 'attack');
  must(ufo && ufo.menu, 'no UFO from the menu');
  must(!sim.startUfo(false), 'a second UFO came while one is out');
  const first = sim.ufoTick();
  must(first.come === ufo, 'the menu saucers did not come at the next tick');
  const fleet = ufo.saucers.length;
  must(
    fleet === Math.min(6, Math.floor(city.N / 16) + 1),
    fleet + ' saucers for an attack on a map ' + city.N + ' across',
  );
  const sum = ufoOut(sim);
  sum.news.unshift(...first.news);
  must(ufo.bombed > 0 && ufo.bombed <= 12, 'bombed ' + ufo.bombed);
  must(sum.last && sum.news.length >= 2, 'no headlines: ' + JSON.stringify(sum.news));
  must(
    sum.news[sum.news.length - 1][1] >= 0x237 && sum.news[sum.news.length - 1][1] <= 0x239,
    'last news',
  );
  must(sum.heard.includes('bomb') && sum.heard.includes('hit'), 'no bomb heard');
  const after = city.buildings.filter((b) => b.fam && !sim.ruined(b)).length;
  must(after < standing, 'nothing burnt or fell: ' + standing + ' then ' + after);
  const v = sim.startUfo(false, 'visit');
  const visit = ufoOut(sim);
  must(!v.bombed && !v.circles && !v.abducted && !visit.wrecked, 'a visit did something');
  console.log(
    '4. menu: ok, attack bombed ' +
      ufo.bombed +
      ' (' +
      standing +
      ' to ' +
      after +
      ' standing) in ' +
      sum.ticks +
      ' ticks by ' +
      fleet +
      ' saucers; visit gone in ' +
      visit.ticks,
  );
}

// ----- 5. crop circles -----
{
  const { sim, city } = start('Farmsville');
  const spots = sim.circleSpots();
  must(spots.length >= 1, 'no 4x4 block of fields in Farmsville');
  const ufo = sim.startUfo(false, 'crop');
  const sum = ufoOut(sim);
  const circles = city.buildings.filter((b) => b.id === CROP_CIRCLE);
  must(
    ufo.circles === spots.length && circles.length === spots.length,
    ufo.circles + ' circles of ' + spots.length,
  );
  must(ufo.circles <= 3, 'more than three circles');
  must(sum.heard.filter((h) => h === 'circle').length === ufo.circles, 'circles not heard');
  must(
    sum.news.some(([, n]) => n >= 0x231 && n <= 0x233),
    'no crop circle headline: ' + JSON.stringify(sum.news),
  );
  console.log('5. crop circles: ok, ' + ufo.circles + ' pressed at ' + JSON.stringify(spots));
}

// ----- 6. an abduction -----
{
  const { sim } = start('Farmsville');
  const ufo = sim.startUfo(false, 'abduct');
  const sum = ufoOut(sim);
  must(ufo.abducted >= 1 && ufo.abducted <= 3, 'abducted ' + ufo.abducted);
  must(sum.beamed >= ufo.abducted, 'no beam');
  console.log('6. abduction: ok, ' + ufo.abducted + ' beamed up in ' + sum.ticks + ' ticks');
}

// ----- 6b. how a saucer flies and lasers (SIMSPR.DLL): 2.6 steps a millisecond, 5 s of laser -----
{
  const { sim } = start('Farmsville');
  sim.day = dayOf(2010, 6, 1);
  const ufo = sim.startUfo(false, 'attack');
  sim.ufoTick();
  const saucer = ufo.saucers.find((s) => s.jobs.some((j) => j.act === 'bomb'));
  must(saucer, 'no saucer was given a building');
  while (saucer.jobs[0].act === 'abduct') {
    sim.ufoTick();
  }
  const job = saucer.jobs[0];
  const far = Math.hypot(job.x - saucer.x, job.y - saucer.y);
  let flying = 0;
  while (!saucer.laser && flying < 400) {
    sim.ufoTick();
    flying++;
  }
  must(saucer.laser > 0, 'it never reached its building');
  const want = Math.ceil(far / ((2.6 * 1000 * FIRE_TICK) / 256));
  must(Math.abs(flying - want) <= 1, 'flew ' + far.toFixed(1) + ' tiles in ' + flying + ' ticks');
  let lasing = 0;
  while (saucer.laser > 0) {
    sim.ufoTick();
    lasing++;
  }
  must(lasing === 5 / FIRE_TICK, 'lasered for ' + lasing + ' ticks');
  sim.ufos.length = 0;
  console.log(
    '6b. flight: ok, ' + far.toFixed(1) + ' tiles in ' + flying + ' ticks, laser ' + lasing,
  );
}

// ----- 7. the picture and the sound -----
{
  const { city, editor, sim } = start('Farmsville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  for (let zoom = 0; zoom < 5; zoom++) {
    const art = new Set();
    const beams = new Set();
    for (let f = 0; f < UFO_FRAMES; f++) {
      art.add(motion.saucerArt(zoom, f));
      beams.add(motion.beamArt(zoom, f));
    }
    must(art.size === UFO_FRAMES && !art.has(null), 'the saucer lacks drawings at zoom ' + zoom);
    must(beams.size === UFO_FRAMES && !beams.has(null), 'the beam lacks drawings at zoom ' + zoom);
    must(motion.saucerShadow(zoom), 'no saucer shadow at zoom ' + zoom);
    for (let k = 0; k < 4; k++) {
      for (let f = 0; f < UFO_SMOKE_FRAMES; f++) {
        must(motion.ufoSmoke(zoom, k, f), 'no smoke ' + k + ' at zoom ' + zoom);
      }
    }
  }
  sim.day = dayOf(2010, 6, 1);
  const ufo = sim.startUfo(false, 'attack');
  sim.ufoTick();
  const saucer = ufo.saucers[0];
  // to its first place, where it bombs
  let ticks = 0;
  while (!saucer.bombs.length && ticks++ < 400) {
    sim.ufoTick();
  }
  must(saucer.bombs.length, 'no bomb fell');
  const zoom = 3;
  const scene = new Scene(city, assets, zoom, 0, {});
  const [cx, cy] = scene.tileToScreen(Math.floor(saucer.x), Math.floor(saucer.y));
  const W = 900;
  const H = 700;
  const surf = new Surface(W, H, cx - W / 2, cy - H / 2 - 150);
  surf.own = new Int32Array(W * H);
  const vis = scene.render(surf);
  const list = motion.movers(scene, surf.ox, surf.oy, surf.ox + W, surf.oy + H);
  const saucers = new Set();
  for (let f = 0; f < UFO_FRAMES; f++) {
    saucers.add(motion.saucerArt(zoom, f));
  }
  const kinds = {
    saucer: list.filter((m) => saucers.has(m.sprite)).length,
    shadow: list.filter((m) => m.sprite === motion.saucerShadow(zoom)).length,
    smoke: list.filter((m) => m.sprite.w === motion.ufoSmoke(zoom, 0, 0).w && !m.aloft).length,
  };
  must(
    kinds.saucer >= 1 && kinds.shadow === kinds.saucer,
    'saucer and shadow drawn: ' + JSON.stringify(kinds),
  );
  must(kinds.smoke >= 1, 'no smoke where the bomb fell: ' + JSON.stringify(kinds));
  const n = paintMovers(
    surf.px,
    W,
    H,
    surf.ox,
    surf.oy,
    surf.own,
    W,
    H,
    surf.ox,
    surf.oy,
    vis,
    list,
  );
  must(n >= 3, 'only ' + n + ' drawn');
  if (process.env.UFO_PNG) {
    fs.writeFileSync(process.env.UFO_PNG, png(surf));
  }
  must(UFO_SOUND === 74, 'the UFO loop is not sound 74');
  console.log('7. picture and sound: ok, ' + JSON.stringify(kinds) + ', ' + n + ' drawn');
}
console.log('checkufo: all ok');
