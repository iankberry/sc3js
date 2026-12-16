// Exercises space junk (disasters/junk.js) without a browser (docs/systems/UFO-SPACE-JUNK-NOTES.md).
//  1. The settings: SimTune.INI [Tunables] 0x44860901 to 0x44860918, as the notes quote them.
//  2. By itself: none before 1960 or within 120 months of the last; when it comes, warnings at
//     ticks 1, 60 and 120, pieces from 180 to 300, one every 6 ticks, holding the clock, and the
//     last word from the ticker once the last is down.
//  3. From the menu: the pieces at the next tick, to tick 300.
//  4. What a piece does by the draw: on land a small hit, a fire or a big hit that wrecks a square
//     and leaves a scorch mark; the worse the junk, the more big hits; in the water a splash.
//     The crater (SIMDSTR.DLL 0x100123ff): the squares by strength (4, 5 and 6 tiles, the game's
//     x the other way round), the edge test; on flat dry ground each size raises its rim by the
//     game's draws and lowers its middle, a size smaller at the edge, none in a small square at
//     the edge, nothing at the sea's height; a big hit beside water digs nothing and leaves no
//     scorch mark; one on flat ground digs and leaves it.
//  5. The pictures and the sounds: the pieces, their shadows, the flash, the splash and the four
//     scorch marks at every zoom; a piece drawn falling in the view; sounds 237, 243, 244 and 250.
// usage: node checks/checkjunk.mjs [game folder]  (default: game/ at the top of the repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { junkSquare, readJunk } from '../src/disasters/junk.js';
import { Motion } from '../src/motion/motion.js';
import { JUNK_FLASH_FRAMES, JUNK_PIECE_FRAMES, JUNK_SPLASH_FRAMES } from '../src/motion/rules.js';
import { Scene } from '../src/render/scene.js';
import { SOUND } from '../src/sound/one-shots.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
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
// Ticks the junk until none is left.  Returns what each tick brought.
const junkOut = (sim, most = 1000) => {
  const sum = { ticks: 0, news: [], came: -1, landed: [], first: -1, last: -1, ended: false };
  while (sim.junks.length) {
    must(sum.ticks++ < most, 'the junk did not end in ' + most + ' ticks');
    const r = sim.junkTick();
    sim.fireTick();
    sum.news.push(...r.news, ...sim.alertTick().posted);
    if (r.come && sum.came < 0) {
      sum.came = sum.ticks;
      must(sim.clockHeld(), 'the clock is not held while the junk falls');
    }
    for (const hit of r.landed) {
      sum.landed.push(hit);
      sum.first = sum.first < 0 ? sum.ticks : sum.first;
      sum.last = sum.ticks;
    }
    sum.ended = sum.ended || r.last;
  }
  return sum;
};

// ----- 1. the settings -----
{
  const j = readJunk(assets);
  must(j.ok, 'no space junk figures in SimTune.INI');
  const want = {
    most: 1,
    monthsLeast: 120,
    sevLeast: 1,
    sevMost: 99,
    chance: 20,
    warn1: 0,
    warn2: 60,
    warn3: 120,
    strike: 180,
    end: 300,
    every: 3000000,
    small: 30,
    big: 50,
    year: 1960,
  };
  for (const k in want) {
    must(j[k] === want[k], k + ' is ' + j[k] + ', not ' + want[k]);
  }
  console.log('1. settings: ok');
}

// ----- 2. by itself -----
{
  const { sim } = start('Farmsville');
  sim.disasters = true;
  sim.day = dayOf(1950, 6, 1);
  for (let m = 0; m < 400; m++) {
    must(!sim.junkMonth(), 'junk came before 1960');
  }
  sim.day = dayOf(1990, 6, 1);
  sim.junkMonths = 0;
  for (let m = 0; m < 120; m++) {
    must(!sim.junkMonth(), 'junk came within 120 months of the last');
  }
  let junk = null;
  for (let m = 0; m < 200000 && !junk; m++) {
    junk = sim.junkMonth();
  }
  must(junk && junk.stage === 1 && !junk.menu, 'no junk came by itself');
  must(junk.sev >= 10 && junk.sev <= 89, 'how bad: ' + junk.sev);
  const warned = [];
  let came = -1;
  for (let t = 1; t <= 180 && came < 0; t++) {
    const r = sim.junkTick();
    if (r.news.length && !r.come) {
      warned.push(t);
    }
    if (r.come) {
      came = t;
    }
  }
  must(warned.join() === '1,60,120', 'warnings at ' + warned.join(', '));
  must(came === 180, 'the pieces began at tick ' + came);
  const sum = junkOut(sim);
  must(sum.landed.length === 20, sum.landed.length + ' pieces, not 20');
  must(sum.ended && sum.news.length >= 1, 'no last word');
  const last = sum.news[sum.news.length - 1];
  must(last[0] === 'mbe' && (last[1] === 0x8f || last[1] === 0x90), 'last word ' + last);
  console.log('2. by itself: ok, warnings at ' + warned.join(', ') + ', 20 pieces from tick 180');
}

// ----- 3. from the menu -----
{
  const { sim } = start('Farmsville');
  const junk = sim.startJunk(false, 0.5);
  must(junk && junk.menu, 'no junk from the menu');
  must(!sim.startJunk(false), 'a second junk while one falls');
  const sum = junkOut(sim);
  must(sum.came === 1, 'the menu junk came at tick ' + sum.came);
  must(sum.landed.length === 50, sum.landed.length + ' pieces, not 50');
  must(
    sum.news.some(([f, n]) => f === 'mbe' && (n === 0x8d || n === 0x8e)),
    'no GALACTIC HAIL headline: ' + JSON.stringify(sum.news),
  );
  const land = sum.landed.filter((h) => !h.water);
  console.log(
    '3. menu: ok, ' +
      sum.landed.length +
      ' pieces from tick 1 to ' +
      sum.last +
      ', ' +
      land.filter((h) => h.hit === 'big').length +
      ' big, ' +
      land.filter((h) => h.hit === 'fire').length +
      ' fires, ' +
      (sum.landed.length - land.length) +
      ' in the water',
  );
}

// ----- 4. what a piece does -----
{
  const { sim, editor, city } = start('Farmsville');
  const counts = (s) => {
    const junk = sim.startJunk(false, s);
    const seen = { small: 0, fire: 0, big: 0, water: 0, wrecked: 0 };
    for (let i = 0; i < 400; i++) {
      const piece = { tx: 1 + Math.random() * (city.N - 2), ty: 1 + Math.random() * (city.N - 2) };
      const hit = sim.landPiece(junk, piece);
      seen[hit.water ? 'water' : hit.hit]++;
      seen.wrecked += hit.wrecked;
      if (hit.hit === 'big') {
        must(hit.f >= 0 && hit.f <= 10, 'strength ' + hit.f);
      }
    }
    sim.junks.length = 0;
    return seen;
  };
  const mild = counts(0.1);
  const bad = counts(0.9);
  must(
    bad.big > mild.big * 1.5,
    'worse junk does not hit harder: ' + JSON.stringify({ mild, bad }),
  );
  must(
    bad.wrecked > 0 && bad.fire > 0 && bad.water > 0,
    'no wreck, fire or splash: ' + JSON.stringify(bad),
  );
  // a big hit wrecks its square
  const b = city.buildings.find((x) => x.fam && !sim.ruined(x) && (x.w || 1) === 1);
  const junk = sim.startJunk(false, 0.9);
  let hit = null;
  for (let i = 0; i < 200 && (!hit || hit.hit !== 'big'); i++) {
    hit = sim.landPiece(junk, { tx: b.x + 0.5, ty: b.y + 0.5 });
  }
  must(hit.hit === 'big' && sim.ruined(b), 'a big hit did not wreck the building under it');
  must(!editor.wet(b.x, b.y), 'test building in water');
  sim.junks.length = 0;
  console.log('4. hits: ok, mild ' + JSON.stringify(mild) + ', bad ' + JSON.stringify(bad));
}

// ----- 4b. the crater -----
{
  const N = 64;
  const sq = (f, gx, gz) => {
    const s = junkSquare(f, gx, gz, N);
    return [s.x0, s.z0, s.x1, s.z1, s.edge].join();
  };
  must(sq(8, 20, 20) === '18,18,23,23,false', 'large square ' + sq(8, 20, 20));
  must(sq(5, 20, 20) === '18,18,22,22,false', 'medium square ' + sq(5, 20, 20));
  must(sq(1, 20, 20) === '19,19,22,22,false', 'small square ' + sq(1, 20, 20));
  must(sq(1, 0, 20).endsWith('true') && sq(1, 62, 20).endsWith('true'), 'the edge in x');
  must(sq(1, 20, 0).endsWith('true'), 'the near edge in z');
  must(sq(1, 20, 62).endsWith('false'), 'the far edge in z is held against the x size');

  const { sim, editor, city } = start('Farmsville');
  const sea = city.seaLevel();
  // a stretch of flat dry empty ground: every tile of a square of 9 round the tile, its corners
  // all at one height well above the sea
  const flat = (tx, ty, r = 4) => {
    const h = city.landAt(tx, ty);
    if (h < sea + 4) {
      return false;
    }
    for (let y = ty - r; y <= ty + r + 1; y++) {
      for (let x = tx - r; x <= tx + r + 1; x++) {
        if (!editor.inside(x, y) || city.landAt(x, y) !== h) {
          return false;
        }
        if (x <= tx + r && y <= ty + r && (editor.wet(x, y) || editor.pieceAt(x, y))) {
          return false;
        }
      }
    }
    return true;
  };
  let spot = null;
  for (let y = 6; y < city.N - 6 && !spot; y++) {
    for (let x = 6; x < city.N - 6 && !spot; x++) {
      if (flat(x, y) && !editor.buildingAt(x, y)) {
        spot = [x, y];
      }
    }
  }
  must(spot, 'no flat dry ground in Farmsville');
  const [tx, ty] = spot;
  const n = city.N;
  const gx = n - 1 - tx;
  const h0 = city.landAt(tx, ty);
  // the corners moved, as [game x from the square's least, game z from it, by]
  const keep = () => {
    const at = new Map();
    for (let y = ty - 5; y <= ty + 6; y++) {
      for (let x = tx - 5; x <= tx + 6; x++) {
        at.set(x + ',' + y, city.landAt(x, y));
      }
    }
    return at;
  };
  const moved = (before, square) => {
    const out = [];
    for (const [k, h] of before) {
      const [x, y] = k.split(',').map(Number);
      const now = city.landAt(x, y);
      if (now !== h) {
        out.push([n - x - square.x0, y - square.z0, now - h]);
      }
    }
    return out;
  };
  const putBack = (before) => {
    for (const [k, h] of before) {
      const [x, y] = k.split(',').map(Number);
      city.setLand(x, y, h);
    }
  };
  const crater = (f, rim, middle, up) => {
    const before = keep();
    const square = junkSquare(f > 3.3 ? f : 0, gx, ty, n);
    const count = sim.junkDig(f, gx, ty);
    const got = moved(before, square);
    must(count === got.length, 'the count of corners moved ' + count + ' ' + got.length);
    const want = new Set([...rim, ...middle].map(([i, j]) => i + ',' + j));
    must(
      got.length === want.size && got.every(([i, j]) => want.has(i + ',' + j)),
      'crater of ' + f + ' moved ' + JSON.stringify(got),
    );
    for (const [i, j, by] of got) {
      const inRim = rim.some(([a, b]) => a === i && b === j);
      must(
        inRim ? by >= up[0] && by < up[1] : by === -1 || by === -2,
        'crater of ' + f + ': corner ' + [i, j] + ' moved by ' + by,
      );
    }
    putBack(before);
    return got;
  };
  sim.startJunk(false, 0.5);
  const R1 = [
    [2, 1],
    [1, 2],
    [3, 2],
    [2, 3],
  ];
  const M8 = [
    [2, 1],
    [3, 1],
    [1, 2],
    [4, 2],
    [1, 3],
    [4, 3],
    [2, 4],
    [3, 4],
  ];
  const C4 = [
    [2, 2],
    [3, 2],
    [2, 3],
    [3, 3],
  ];
  const L12 = [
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
  ];
  crater(1, R1, [[2, 2]], [1, 3]);
  crater(5, M8, C4, [1, 3]);
  crater(8, L12, [[3, 3]], [2, 4]);
  // the middle of a small crater is the far corner of the tile hit, in the game's x and z
  const before = keep();
  sim.junkDig(1, gx, ty);
  must(city.landAt(tx, ty + 1) < h0, 'the small crater is not dug at the tile hit');
  putBack(before);
  // at the edge: a large hit at the map's least z digs as a small one would there, which is at
  // the edge too, so nothing
  must(sim.junkDig(8, gx, 0) === 0 && sim.junkDig(1, gx, 0) === 0, 'a crater at the edge');
  // nothing at the sea's height: corners lowered to it stay
  const low = keep();
  for (const k of low.keys()) {
    const [x, y] = k.split(',').map(Number);
    city.setLand(x, y, sea + 1);
  }
  const dugLow = sim.junkDig(1, gx, ty);
  must(dugLow === 4, 'by the sea only the rim rises: ' + dugLow);
  putBack(low);
  // through a big hit: on flat ground a crater and the scorch mark
  const junk = sim.junks[0];
  let hit = null;
  for (let i = 0; i < 400 && (!hit || hit.hit !== 'big'); i++) {
    hit = sim.landPiece(junk, { tx: tx + 0.5, ty: ty + 0.5 });
  }
  must(hit.hit === 'big' && hit.dug > 0, 'a big hit on flat ground dug nothing');
  must(junk.scorches.length === 1, 'no scorch mark on flat ground: ' + junk.scorches.length);
  // beside water: no crater, no mark
  let shore = null;
  for (let y = 4; y < city.N - 4 && !shore; y++) {
    for (let x = 4; x < city.N - 4 && !shore; x++) {
      if (!editor.wet(x, y) && editor.wet(x + 1, y) && !editor.pieceAt(x, y)) {
        shore = [x, y];
      }
    }
  }
  must(shore, 'no shore in Farmsville');
  const marks = junk.scorches.length;
  let wetHit = null;
  for (let i = 0; i < 400 && (!wetHit || wetHit.hit !== 'big'); i++) {
    wetHit = sim.landPiece(junk, { tx: shore[0] + 0.5, ty: shore[1] + 0.5 });
  }
  must(wetHit.hit === 'big' && !wetHit.dug, 'a big hit beside water dug the ground');
  must(junk.scorches.length === marks, 'a scorch mark beside water');
  sim.junks.length = 0;
  console.log(
    '4b. crater: ok, squares by strength and the edge; craters of 5, 12 and 13 corners at ' +
      spot +
      ' in Farmsville, none at the edge, the rim only by the sea; a big hit digs ' +
      hit.dug +
      ' corners and leaves its mark, none beside water at ' +
      shore,
  );
}

// ----- 5. the pictures and the sounds -----
{
  const { city, editor, sim } = start('Farmsville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  for (let zoom = 0; zoom < 5; zoom++) {
    for (let kind = 0; kind < 2; kind++) {
      for (let f = 0; f < JUNK_PIECE_FRAMES; f++) {
        must(motion.junkPiece(zoom, kind, f), 'no piece ' + kind + ' at zoom ' + zoom);
        must(motion.junkPiece(zoom, kind, f, true), 'no shadow ' + kind + ' at zoom ' + zoom);
      }
    }
    for (let f = 0; f < JUNK_FLASH_FRAMES; f++) {
      must(motion.junkFlash(zoom, f), 'no flash at zoom ' + zoom);
    }
    for (let f = 0; f < JUNK_SPLASH_FRAMES; f++) {
      must(motion.junkSplash(zoom, f), 'no splash at zoom ' + zoom);
    }
    for (let s = 0; s < 4; s++) {
      must(motion.junkScorch(zoom, s), 'no scorch ' + s + ' at zoom ' + zoom);
    }
  }
  const junk = sim.startJunk(false, 0.5);
  sim.junkTick();
  sim.junkTick();
  must(junk.pieces.length === 1, 'no piece falling');
  const scene = new Scene(city, assets, 0, 0, {});
  const art = new Set();
  for (let f = 0; f < JUNK_PIECE_FRAMES; f++) {
    art.add(motion.junkPiece(0, 1, f));
    art.add(motion.junkPiece(0, 0, f));
  }
  const list = motion.movers(scene, 0, 0, scene.width, scene.height);
  must(list.filter((m) => art.has(m.sprite)).length === 1, 'the falling piece is not drawn');
  must(
    SOUND.junkHits === 243 && SOUND.junkShakes === 244 && SOUND.junkWater === 250,
    'the junk is not sounds 243, 244 and 250',
  );
  console.log('5. pictures and sounds: ok');
}
console.log('checkjunk: all ok');
