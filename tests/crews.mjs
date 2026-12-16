// The fire crews in the browser, at Retina scale, with what moves switched on
// (docs/systems/FIRE-ENGINES-NOTES.md).  Farmsville is opened.  A building outside the fire
// station's cover is set alight and a fire unit is sent beside it with the Fire unit tool: the page
// says what the unit can reach, two firemen are at the post at once, walk up to the building and
// play water on it, and an engine comes to stand in the road.  A unit sent where nothing burns near
// says so, and its firemen stand.  Then a building inside the station's cover is set alight and
// nothing is sent: the station's engine drives to it, the firemen get out and fight it, and the
// emergency vehicles gather in the road by it.  Last a fire is left to the game's rules with a unit
// beside it: that building's fire ends, and with every fire out everybody goes home.
// usage: python3 serve.py, then node tests/crews.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global changeView, showAlarm, sendUnit */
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
// leaving a city with changes asks first
p.on('dialog', (dialog) => dialog.accept());
await p.goto('http://localhost:8765/' + page_ + '?game&invented');
await p.waitForFunction(
  () => window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim,
  null,
  { timeout: 120000 },
);
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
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
    window.sc3k.sim &&
    window.sc3k.sim.city === window.sc3k.city &&
    window.sc3k.motion &&
    window.sc3k.motion.city === window.sc3k.city,
  null,
  { timeout: 120000 },
);
await p.evaluate(() => changeView(4, 0));
await frame();
if (!(await p.evaluate(() => window.sc3k.moving))) {
  await p.keyboard.press('m');
  await frame();
}
check(await p.evaluate(() => window.sc3k.moving), 'movement is on');
// bring a place (in tiles, fractions allowed) to the middle
const show = async (x, y) => {
  await p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const c = document.getElementById('view');
      const q = s.scene.tileToScreen(x, y);
      s.cam.x = Math.round(q[0] - c.width / 2);
      s.cam.y = Math.round(q[1] - c.height / 2);
      s.dirty = true;
    },
    [x, y],
  );
  await frame();
};
// A building that burns readily with a road beside it: outside all cover, or well inside the
// station's.  Returns its place and size.
const lot = (inside) =>
  p.evaluate((inside) => {
    const { city, sim, motion } = window.sc3k;
    const cover = sim.services().fire;
    const all = city.buildings.filter((building) => {
      const here = cover[building.y * city.N + building.x];
      return (
        (building.st & 255) === 1 &&
        sim.flammability(building) >= 60 &&
        motion.roadNear(building, motion.carNet, 2) >= 0 &&
        (inside ? here > 100 : here === 0)
      );
    });
    const building = all[Math.floor(all.length / 2)];
    return { x: building.x, y: building.y, w: building.w || 1, d: building.d || 1 };
  }, inside);
// Sets a building alight; `held`, it burns on and on.
const light = (at, held) =>
  p.evaluate(
    ([at, held]) => {
      const fire = window.sc3k.sim.ignite(at.x, at.y, 2);
      if (fire && held) {
        fire.wait = 1e9;
      }
      showAlarm();
      return !!fire;
    },
    [at, held],
  );
// The crews, and the vehicles bound for the fires.
const crews = () =>
  p.evaluate(() => {
    const { motion, sim, scene, cam } = window.sc3k;
    const canvas = document.getElementById('view');
    const list = motion.movers(scene, cam.x, cam.y, cam.x + canvas.width, cam.y + canvas.height);
    const drop = motion.drop(scene.zoom);
    return {
      fires: sim.fires.length,
      units: sim.crews.length,
      crews: motion.crewsOut.map((crew) => ({
        unit: !!crew.unit,
        there: crew.there,
        men: crew.men.length,
        spray: crew.men.filter((man) => man.spray).length,
        walk: crew.men.filter((man) => man.walks).length,
        engine: crew.engine ? (crew.engine.parked ? 'stands' : 'drives') : 'none',
      })),
      bound: motion.cars.filter((car) => car.rescue && !car.last).length,
      waiting: motion.cars.filter((car) => car.rescue && car.parked).length,
      rounds: motion.cars.filter((car) => car.service && !car.last).length,
      drops: list.filter((mover) => mover.sprite === drop).length,
      says: document.getElementById('status').textContent,
      alarm: document.getElementById('alarm').hidden
        ? ''
        : document.getElementById('alarm').textContent,
    };
  });
const putOut = () =>
  p.evaluate(() => {
    const { sim } = window.sc3k;
    sim.fires.length = 0;
    sim.fireOf.clear();
    sim.crews.length = 0;
    sim.alarm = null;
    showAlarm();
  });

// ----- a fire unit -----
const far = await lot(false);
check(await light(far, true), 'a building outside the cover is alight', far);
await show(far.x + far.w / 2, far.y + far.d / 2);
await p.waitForTimeout(1000);
const alone = await crews();
check(alone.crews.length === 0 && alone.drops === 0, 'nobody fights it yet', alone);
await p.evaluate((at) => sendUnit(at.x + at.w + 1, at.y), far);
await frame();
const sent = await crews();
check(
  sent.units === 1 && /fights the 1 fire within 4 tiles/.test(sent.says),
  'a unit is sent and the page says what it reaches',
  sent,
);
check(
  sent.crews.length === 1 && sent.crews[0].unit && sent.crews[0].men === 2,
  'two firemen are at the post at once',
  sent,
);
await p.waitForTimeout(7000);
const fought = await crews();
check(fought.crews[0] && fought.crews[0].spray === 2, 'they play water on the fire', fought);
check(fought.drops >= 20, 'and the water is drawn', fought.drops);
await p.screenshot({ path: S + '/shots/crews-unit.png' });
await p.waitForFunction(
  () => window.sc3k.motion.crewsOut.some((crew) => crew.engine && crew.engine.parked),
  null,
  { timeout: 40000 },
);
check(true, 'an engine has come to stand by the post');
await p.screenshot({ path: S + '/shots/crews-unit-engine.png' });
// a second unit, where nothing burns near
await p.evaluate((at) => sendUnit(at.x + at.w + 12, at.y), far);
await p.waitForTimeout(3000);
const idle = await crews();
check(
  idle.units === 2 && /nothing burns within 4 tiles/.test(idle.says),
  'a unit sent too far off says so',
  idle.says,
);
check(
  idle.crews.length === 2 && idle.crews[1].spray === 0 && idle.crews[1].men === 2,
  'and its firemen stand',
  idle,
);
await putOut();
await p.waitForTimeout(1500);
const home = await crews();
check(home.crews.length === 0 && home.drops === 0, 'with the fire out the crews are gone', home);

// ----- the fire station answers -----
await p.waitForFunction(
  () => window.sc3k.motion.cars.some((car) => car.service && !car.last),
  null,
  {
    timeout: 40000,
  },
);
const near = await lot(true);
check(await light(near, true), "a building inside the station's cover is alight", near);
await show(near.x + near.w / 2, near.y + near.d / 2);
await p.waitForTimeout(1500);
const called = await crews();
check(
  called.units === 0 && called.crews.length === 1 && !called.crews[0].unit,
  'the station answers with nothing sent',
  called,
);
check(
  called.crews[0] && called.crews[0].engine === 'drives' && called.rounds === 0,
  'its engine is on its way and none drives a round',
  called,
);
await p.waitForFunction(() => window.sc3k.motion.crewsOut.some((crew) => crew.there), null, {
  timeout: 40000,
});
await p.waitForTimeout(8000);
const answered = await crews();
check(
  answered.crews[0] && answered.crews[0].engine === 'stands' && answered.crews[0].spray === 2,
  'the engine stands by the fire and the firemen play water on it',
  answered,
);
await p.screenshot({ path: S + '/shots/crews-station.png' });
await p.waitForFunction(() => window.sc3k.motion.rescueOn, null, { timeout: 40000 });
// the vehicles drive by the frame, so under load they take longer by the clock: wait for them to
// be there (about 20 seconds on an idle machine) rather than a fixed time
await p
  .waitForFunction(
    () => {
      const cars = window.sc3k.motion.cars;
      const bound = cars.filter((car) => car.rescue && !car.last).length;
      return bound === 2 && cars.some((car) => car.rescue && car.parked);
    },
    null,
    { timeout: 60000, polling: 250 },
  )
  .catch(() => {});
const gathered = await crews();
check(
  gathered.bound === 2 && gathered.waiting >= 1,
  'two emergency vehicles are bound for the fire and wait by it',
  gathered,
);
await p.screenshot({ path: S + '/shots/crews-gathered.png' });
await putOut();
await p.waitForTimeout(1500);

// ----- by the game's rules -----
check(await light(far, false), 'the first building is alight again', far);
await p.evaluate((at) => sendUnit(at.x + at.w, at.y), far);
await show(far.x + far.w / 2, far.y + far.d / 2);
// under a unit a fire shrinks far more often than it grows, so this building's fire ends; what it
// lit beyond the unit's reach burns on by the game's rules, and is put out here
await p.waitForFunction(
  (at) => !window.sc3k.sim.fires.some((fire) => fire.x === at.x && fire.y === at.y),
  far,
  { timeout: 120000 },
);
check(true, "the unit's building has stopped burning");
await putOut();
await p.waitForTimeout(1500);
const over = await crews();
check(
  over.crews.length === 0 && over.units === 0 && over.alarm === '',
  'the fire is out and everybody has gone home',
  over,
);

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
