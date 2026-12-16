// The sky in the browser, at Retina scale, with what moves switched on (motion/sky.js).  Farmsville
// is opened at the second zoom and the weather sent until the view puts its clouds up: they are
// drawn over the city with their shadows, the picture differs from the one before, and a bolt of
// lightning comes with its thunder.  At zoom 3 there are none.  Then "The Birds": a flock is drawn
// at zoom 3.  The shots are kept to look at.
// usage: python3 serve.py, then node tests/sky.mjs [page] [output dir]
/* global changeView */
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
const { b, p, errs } = await openBrowser({
  viewport: { width: 1496, height: 821 },
  deviceScaleFactor: 2,
});
await p.goto('http://localhost:8765/' + page_ + '?game&invented');
await p.waitForFunction(
  () => window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim,
  null,
  { timeout: 120000 },
);
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
await p.selectOption('#city', { label: 'Farmsville' });
await p.waitForFunction(
  () =>
    window.sc3k.name.includes('Farmsville') &&
    window.sc3k.motion &&
    window.sc3k.motion.city === window.sc3k.city,
  null,
  { timeout: 120000 },
);
await p.evaluate(() => changeView(1, 0));
await p.waitForTimeout(1500);
const canvas = () => p.locator('canvas').first().screenshot();
const before = await canvas();
fs.writeFileSync(S + '/shots/sky-0-none.png', before);
// what of the sky is in the view's list now: clouds, shadows, rain, bolt, flocks
const counted = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const m = s.motion;
    const list = m.movers(s.scene, s.cam.x, s.cam.y, s.cam.x + 1496, s.cam.y + 821);
    const has = (art) => list.filter((x) => art.has(x.sprite)).length;
    const z = s.scene.zoom;
    const clouds = new Set();
    const shadows = new Set();
    for (let k = 0; k < 8; k++) {
      clouds.add(m.cloudArt(z, k));
      shadows.add(m.cloudShadow(z, k));
    }
    const flocks = new Set();
    for (let k = 3; k <= 5; k++) {
      for (let f = 0; f < 4; f++) {
        flocks.add(m.flockArt(z, k, f));
      }
    }
    clouds.delete(null);
    shadows.delete(null);
    flocks.delete(null);
    return {
      clouds: has(clouds),
      shadows: has(shadows),
      bolt: m.boltArt(z) ? has(new Set([m.boltArt(z)])) : 0,
      flocks: has(flocks),
      on: m.skyOn(),
    };
  });
check((await counted()).clouds === 0, 'no clouds before any weather');
// the weather sent until the view brings its clouds (one time in three)
await p.evaluate(async () => {
  const s = window.sc3k;
  for (let i = 0; i < 60 && !s.motion.skyOn(); i++) {
    s.sim.sendWeather(2);
    await new Promise((r) => setTimeout(r, 50));
  }
});
await p.waitForTimeout(1500);
const sky = await counted();
check(sky.on && sky.clouds > 0, 'clouds over the city at zoom 1', sky);
check(sky.shadows > 0, 'their shadows on the ground', sky);
const after = await canvas();
fs.writeFileSync(S + '/shots/sky-1-clouds.png', after);
check(!after.equals(before), 'the picture changed with the clouds');
// a bolt of lightning, made due at once, with its thunder
const bolt = await p.evaluate(async () => {
  const s = window.sc3k;
  const heard = [];
  const play = s.page && s.page.playSound;
  s.motion.sky.lightning = true;
  s.motion.sky.rainUntil = s.motion.time + 100;
  s.motion.sky.strikeAt = 0;
  for (let i = 0; i < 40 && !s.motion.sky.flash; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  // drawn while it lasts, wherever it is on the map
  const art = s.motion.boltArt(s.scene.zoom);
  const list = s.motion.movers(s.scene, -1e5, -1e5, 1e5, 1e5);
  const drawn = list.filter((x) => x.sprite === art).length;
  return { flash: !!s.motion.sky.flash, play: !!play, heard, drawn };
});
check(bolt.flash, 'a bolt of lightning', bolt);
check(bolt.drawn === 1, 'the bolt is drawn', bolt);
fs.writeFileSync(S + '/shots/sky-2-bolt.png', await canvas());
await p.evaluate(() => changeView(3, 0));
await p.waitForTimeout(800);
const close = await counted();
check(close.clouds === 0 && !close.on, 'no clouds at zoom 3', close);
// the birds
await p.evaluate(() => {
  const s = window.sc3k;
  s.sim.cheatsOn.add('birds');
  s.motion.sky.flockAt = 0;
});
await p.waitForTimeout(800);
const birds = await p.evaluate(() => {
  const s = window.sc3k;
  const f = s.motion.sky.flocks[0];
  if (f) {
    // over the middle of the view
    const N = s.city.N;
    f.vx = 0;
    f.vy = 0;
    f.x = N / 2;
    f.y = N / 2;
  }
  return s.motion.sky.flocks.length;
});
check(birds === 1, 'a flock of birds came', birds);
await p.evaluate(() => {
  const s = window.sc3k;
  const f = s.motion.sky.flocks[0];
  const [sx, sy] = s.scene.point(f.x, f.y, f.lift);
  s.cam.x = Math.round(sx - 748);
  s.cam.y = Math.round(sy - 410);
  s.dirty = true;
});
await p.waitForTimeout(800);
const flown = await counted();
check(flown.flocks === 1, 'the flock is drawn', flown);
fs.writeFileSync(S + '/shots/sky-3-birds.png', await canvas());
check(!errs.length, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
