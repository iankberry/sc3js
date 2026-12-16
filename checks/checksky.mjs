// The sky over the city view (motion/sky.js; docs/systems/WEATHER-NOTES.md) without a browser.
//  1. The pictures: eight clouds with their masks and flattened shadows, and the rain's ten
//     drawings, at the two furthest zooms only; the bolt of light at those two; three flocks of
//     birds of four drawings at every zoom.  The thunder is sound 170.
//  2. How many clouds a map has: 1 on a map 64 tiles across, 7 on 128, 15 on 192, 25 on 256.
//  3. No weather, no clouds.  Weather sent brings them one time in three (about a third of 300
//     sends), and as many as the map has; none sent takes them away, and the same clouds come
//     back with the next weather.  They are drawn at zooms 0 and 1, with their shadows under them
//     on the ground (as far below as 160 steps and more), and not at zoom 2 or under the ground.
//  4. The clouds move with the wind (-x) in jumps of about 3.2 seconds, and those blown off the
//     map come back at the other side: as many after 20 minutes, all on the map.
//  5. The rain is under one cloud at a time, 40 steps over its foot, and moves to another.
//  6. Lightning: a bolt with thunder now and then while it rains, shown for 0.15 seconds; one in
//     fifty strikes a tile, always on the map's diagonal (the game's slip).  The page sets fire
//     only to a building there.
//  7. A view that starts with weather on puts its clouds up at once, with no lightning.
//  8. "The Birds": no flock with the cheat off; with it on, flocks come one after another, fly
//     the way the season says, are drawn, and leave the map.
// usage: node checks/checksky.mjs [game folder]  (default: game/ at the top of the repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import {
  CLOUD_KINDS,
  CLOUD_LIFT,
  FLOCK_FRAMES,
  LIGHTNING_FLASH,
  RAIN_FRAMES,
  RAIN_OVER,
} from '../src/motion/rules.js';
import { cloudCount } from '../src/motion/sky.js';
import { Scene } from '../src/render/scene.js';
import { Sim } from '../src/sim/sim.js';
import { SOUND } from '../src/sound/one-shots.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i);
const start = (word) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  sim.survey();
  return { city, editor, sim };
};
// Runs the view's time on by `seconds`, a quarter of a second at a time, as the page's frames do.
const run = (motion, seconds) => {
  for (let t = 0; t < seconds; t += 0.25) {
    motion.tick(0.25);
  }
};
const look = (motion, scene) => motion.lookAt(scene, 0, 0, scene.width, scene.height);
// what is drawn of `art` over the whole picture and the sky above it (a cloud over the far corner
// of the map is higher than the picture's top)
const drawn = (motion, scene, art) =>
  motion
    .movers(scene, -2000, -2000, scene.width + 2000, scene.height + 2000)
    .filter((m) => art.has(m.sprite));

const city0 = start('Farmsville');
const N = city0.city.N;
const motion0 = new Motion(city0.city, assets, city0.editor, city0.sim, { seed: 5 });

// ----- 1. the pictures -----
{
  for (let zoom = 0; zoom < 5; zoom++) {
    const near = zoom >= 2;
    for (let kind = 0; kind < CLOUD_KINDS; kind++) {
      const art = motion0.cloudArt(zoom, kind);
      const shadow = motion0.cloudShadow(zoom, kind);
      must(near ? !art && !shadow : art && shadow, 'cloud ' + kind + ' at zoom ' + zoom);
      if (art) {
        must(art.alpha && shadow.h < art.h, 'cloud ' + kind + ': its mask or flat shadow');
      }
    }
    for (let frame = 0; frame < RAIN_FRAMES; frame++) {
      must(!motion0.rainArt(zoom, frame) === near, 'rain drawing ' + frame + ' at zoom ' + zoom);
    }
    const bolt = motion0.boltArt(zoom);
    must(!bolt === near, 'the bolt at zoom ' + zoom);
    if (bolt) {
      const lit = bolt.px.filter((p) => p >>> 24).length;
      must(lit > 0 && lit < bolt.px.length / 2, 'the bolt has ' + lit + ' lit pixels');
    }
    for (let kind = 3; kind <= 5; kind++) {
      for (let frame = 0; frame < FLOCK_FRAMES; frame++) {
        must(motion0.flockArt(zoom, kind, frame), 'flock ' + kind + ' at zoom ' + zoom);
      }
    }
  }
  must(SOUND.thunder === 170, 'thunder is not sound 170');
  console.log('1. pictures: ok, 8 clouds and the rain at zooms 0-1, 3 flocks at 0-4');
}

// ----- 2. how many clouds -----
{
  const counts = [64, 128, 192, 256].map((n) => cloudCount(n));
  must(counts.join() === '1,7,15,25', 'clouds by map size: ' + counts);
  console.log('2. clouds by map size: ok, ' + counts.join(', '));
}

// ----- 3. the weather brings them -----
{
  const { city, editor, sim } = city0;
  const motion = new Motion(city, assets, editor, sim, { seed: 11 });
  const far = new Scene(city, assets, 0, 0, {});
  const close = new Scene(city, assets, 2, 0, {});
  const second = new Scene(city, assets, 1, 1, {});
  const clouds = new Set();
  for (let zoom = 0; zoom < 2; zoom++) {
    for (let kind = 0; kind < CLOUD_KINDS; kind++) {
      clouds.add(motion.cloudArt(zoom, kind));
    }
  }
  look(motion, far);
  run(motion, 1);
  must(!sim.weather.state && !drawn(motion, far, clouds).length, 'clouds with no weather');
  // a third of the sends bring clouds
  let came = 0;
  for (let i = 0; i < 300; i++) {
    sim.sendWeather(0);
    run(motion, 0.25);
    sim.sendWeather(2);
    run(motion, 0.25);
    came += motion.skyOn() ? 1 : 0;
  }
  must(came > 70 && came < 130, came + ' of 300 sends brought clouds');
  while (!motion.skyOn()) {
    sim.sendWeather(1);
    run(motion, 0.25);
  }
  const want = cloudCount(N);
  const shown = drawn(motion, far, clouds);
  must(shown.length === want, shown.length + ' clouds drawn, not ' + want);
  must(drawn(motion, second, clouds).length > 0, 'no clouds at the second zoom');
  must(!drawn(motion, close, clouds).length, 'clouds at zoom 2');
  look(motion, close);
  must(!motion.skyOn(), 'the sky is on at zoom 2');
  look(motion, far);
  // each cloud's shadow under it, far below
  const shadows = new Set(motion.sky.clouds.map((c) => motion.cloudShadow(0, c.kind)));
  const under = drawn(motion, far, shadows);
  must(under.length === want, under.length + ' shadows');
  // each cloud's shadow at the ground under it, and the cloud 160 steps and more above that
  const drop = motion.sky.clouds.map((c) => {
    const [gx, gy] = far.point(c.x, c.y, motion.surfaceAt(c.x, c.y));
    const [cx, cy] = far.point(c.x, c.y, c.lift);
    const shadow = under.find((m) => m.gx === Math.round(gx) && m.gy === Math.round(gy));
    const art = shown.find((m) => m.gx === Math.round(cx) && m.gy === Math.round(cy));
    return shadow && art ? shadow.gy - art.gy : -1;
  });
  must(
    drop.every((d) => d >= CLOUD_LIFT - 6),
    'a shadow is not 160 steps under its cloud: ' + drop,
  );
  // none sent takes them away; the same come back with the next weather that brings them
  const kept = motion.sky.clouds.slice();
  sim.sendWeather(0);
  run(motion, 0.25);
  must(!motion.skyOn() && !drawn(motion, far, clouds).length, 'clouds with the weather gone');
  must(!motion.sky.lightning, 'lightning with the weather gone');
  while (!motion.skyOn()) {
    sim.sendWeather(2);
    run(motion, 0.25);
  }
  must(
    motion.sky.clouds.length === kept.length && motion.sky.clouds.every((c, i) => c === kept[i]),
    'other clouds came back',
  );
  console.log('3. weather: ok, ' + came + ' of 300 sends brought ' + want + ' clouds');
}

// ----- 4. the wind -----
{
  const { city, editor, sim } = city0;
  const motion = new Motion(city, assets, editor, sim, { seed: 12 });
  look(motion, new Scene(city, assets, 0, 0, {}));
  while (!motion.skyOn()) {
    sim.sendWeather(2);
    run(motion, 0.25);
  }
  const cloud = motion.sky.clouds[0];
  const steps = [];
  let x = cloud.x;
  for (let t = 0; t < 40 && steps.length < 3; t += 0.25) {
    motion.tick(0.25);
    if (cloud.x !== x) {
      steps.push([motion.time, x - cloud.x]);
      x = cloud.x;
    }
  }
  must(steps.length === 3, 'the cloud moved ' + steps.length + ' times in 40 seconds');
  const apart = steps[2][0] - steps[1][0];
  must(apart > 2.5 && apart < 4, 'jumps ' + apart + ' seconds apart');
  must(
    steps.every(([, d]) => d > 0.3 && d < 0.7),
    'jumps of ' + steps.map((s) => s[1]),
  );
  run(motion, 20 * 60);
  must(motion.sky.clouds.length === cloudCount(N), 'clouds lost to the wind');
  must(
    motion.sky.clouds.every((c) => c.x >= 0 && c.y >= 0 && c.x < N && c.y < N),
    'a cloud off the map',
  );
  console.log('4. wind: ok, jumps ' + apart.toFixed(2) + ' s apart');
}

// ----- 5. the rain -----
{
  const { city, editor, sim } = city0;
  const motion = new Motion(city, assets, editor, sim, { seed: 13 });
  const far = new Scene(city, assets, 0, 0, {});
  look(motion, far);
  while (!motion.skyOn()) {
    sim.sendWeather(2);
    run(motion, 0.25);
  }
  run(motion, 1);
  const rains = new Set();
  for (let frame = 0; frame < RAIN_FRAMES; frame++) {
    rains.add(motion.rainArt(0, frame));
  }
  must(drawn(motion, far, rains).length === 1, 'not one rain drawn');
  const cloud = motion.sky.clouds[motion.sky.rain];
  const at = motion.rainPoint();
  must(
    at.x === cloud.x && at.y === cloud.y && at.lift === cloud.lift + RAIN_OVER,
    'the rain is not over its cloud',
  );
  const under = new Set([motion.sky.rain]);
  for (let t = 0; t < 400; t++) {
    run(motion, 1);
    under.add(motion.sky.rain);
  }
  must(under.size >= 4 && !under.has(-1), 'the rain was under ' + [...under]);
  console.log('5. rain: ok, under ' + under.size + ' clouds in 400 seconds');
}

// ----- 6. lightning -----
{
  const { city, editor, sim } = city0;
  const motion = new Motion(city, assets, editor, sim, { seed: 14 });
  const far = new Scene(city, assets, 0, 0, {});
  look(motion, far);
  while (!motion.sky.lightning) {
    sim.sendWeather(0);
    run(motion, 0.25);
    sim.sendWeather(2);
    run(motion, 0.25);
  }
  const bolt = new Set([motion.boltArt(0)]);
  let thunder = 0;
  let seen = 0;
  let longest = 0;
  let lit = 0;
  const strikes = [];
  for (let t = 0; t < 6000 * 4; t++) {
    motion.tick(0.05);
    thunder += motion.thunder;
    motion.thunder = 0;
    strikes.push(...motion.strikes.splice(0));
    if (motion.sky.flash) {
      lit += 0.05;
      if (!seen++ || t % 997 === 0) {
        must(drawn(motion, far, bolt).length === 1, 'the bolt is not drawn');
      }
    } else if (lit) {
      longest = Math.max(longest, lit);
      lit = 0;
    }
  }
  // a bolt every 5 to 60 seconds and 0.15 after the last: about 37 in 20 minutes
  must(thunder > 25 && thunder < 50, thunder + ' bolts in 20 minutes');
  must(longest <= LIGHTNING_FLASH + 0.1, 'a bolt lasted ' + longest + ' s');
  // 5,000 bolts more, each as soon as the last is over: about 100 strike
  for (let i = 0; i < 5000; i++) {
    motion.sky.flash = null;
    motion.sky.strikeAt = 0;
    motion.moveLightning();
  }
  strikes.push(...motion.strikes.splice(0));
  must(
    strikes.every(([x, y]) => x === y),
    'a strike off the diagonal',
  );
  must(strikes.length > 60 && strikes.length < 150, strikes.length + ' strikes in 5,000 bolts');
  console.log(
    '6. lightning: ok, ' + thunder + ' bolts in 20 minutes, ' + strikes.length + ' strikes',
  );
}

// ----- 7. a view that starts with weather on -----
{
  const { city, editor, sim } = city0;
  sim.sendWeather(1);
  const motion = new Motion(city, assets, editor, sim, { seed: 15 });
  look(motion, new Scene(city, assets, 0, 0, {}));
  must(motion.skyOn() && motion.sky.clouds.length === cloudCount(N), 'no clouds at the start');
  must(!motion.sky.lightning, 'lightning at the start');
  sim.sendWeather(0);
  console.log('7. start with weather: ok');
}

// ----- 8. "The Birds" -----
{
  const { city, editor, sim } = city0;
  const motion = new Motion(city, assets, editor, sim, { seed: 16 });
  const far = new Scene(city, assets, 2, 0, {});
  look(motion, far);
  run(motion, 600);
  must(!motion.sky.flocks.length, 'a flock without the cheat');
  sim.cheatsOn.add('birds');
  const flocks = new Set();
  let shown = 0;
  for (let t = 0; t < 1200 * 4; t++) {
    motion.tick(0.25);
    for (const flock of motion.sky.flocks) {
      if (!flocks.has(flock)) {
        flocks.add(flock);
        const art = new Set();
        for (let frame = 0; frame < FLOCK_FRAMES; frame++) {
          art.add(motion.flockArt(2, flock.kind, frame));
        }
        shown += drawn(motion, far, art).length ? 1 : 0;
      }
    }
  }
  must(flocks.size >= 4, flocks.size + ' flocks in 20 minutes');
  must(shown === flocks.size, shown + ' of ' + flocks.size + ' flocks drawn');
  // in autumn and winter in the north they come from the low edges and fly up both ways, the rest
  // of the year from the high edges down
  const season = sim.weather.season;
  const up = season === 0 || season === 3;
  must(
    [...flocks].every((f) => (f.vx > 0 && f.vy > 0) === up && (f.vx < 0 && f.vy < 0) === !up),
    'a flock flew the wrong way in season ' + season,
  );
  must(motion.sky.flocks.length < flocks.size, 'no flock left the map');
  sim.cheatsOn.delete('birds');
  console.log('8. the birds: ok, ' + flocks.size + ' flocks in 20 minutes (season ' + season + ')');
}
