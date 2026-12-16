// Fire engines, firemen and the emergency in the browser, at Retina scale, with what moves switched
// on.  Farmsville is opened: its fire station has an engine out, which is drawn and drives, and a
// fireman walks from the station.  Buildings away from the station are set alight: the people run
// at once while the cars drive on; fifteen seconds on the cars are gone and fire engines,
// ambulances and police cars are on the streets instead, and they are drawn (where they drive to
// is the crews test's).  With the fires out the people walk again and the ordinary cars come back.
// usage: python3 serve.py, then node tests/engines.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global changeView, showAlarm */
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
// What is on the streets: the road vehicles that are staying by the game's type number, the
// people who run, and what the page draws of them in its window.
const streets = () =>
  p.evaluate(() => {
    const { motion, scene, cam, sim } = window.sc3k;
    const canvas = document.getElementById('view');
    const kinds = {};
    let cars = 0;
    for (const car of motion.cars) {
      if (!car.rail && !car.last) {
        kinds[car.type] = (kinds[car.type] || 0) + 1;
        cars++;
      }
    }
    const rescue = new Set(motion.rescuers().map((entry) => entry[0]));
    let drawn = 0;
    for (const car of motion.cars) {
      if (rescue.has(car.art) && !car.rail && car.fade > 0.5) {
        const at = {};
        motion.where(car, at);
        const [sx, sy] = scene.tileToScreen(at.x, at.y);
        if (sx > cam.x && sy > cam.y && sx < cam.x + canvas.width && sy < cam.y + canvas.height) {
          drawn++;
        }
      }
    }
    return {
      kinds,
      cars,
      want: motion.wantCars,
      people: motion.walkers.length,
      running: motion.walkers.filter((walker) => walker.flee).length,
      fast: motion.walkers.filter((walker) => walker.v > 0.5).length,
      alert: motion.alert,
      rescueOn: motion.rescueOn,
      alarm: !!sim.alarm,
      fires: sim.fires.length,
      crews: motion.crewsOut.filter((crew) => crew.engine).length,
      drawn,
    };
  });

// ----- ordinary times: the station's engine and a fireman -----
await p.waitForFunction(
  () => window.sc3k.motion.cars.some((c) => c.service && c.fade >= 1 && !c.under && !c.last),
  null,
  { timeout: 30000 },
);
const engine = await p.evaluate(() => {
  const motion = window.sc3k.motion;
  const car = motion.cars.find((c) => c.service && c.fade >= 1 && !c.under && !c.last);
  const at = {};
  motion.where(car, at);
  return {
    x: at.x,
    y: at.y,
    art: car.art,
    type: car.type,
    n: car.n,
    round: car.route.length,
    fleets: motion.fireFleets.map((fleet) => [fleet.maker, fleet.sites.length, fleet.want]),
  };
});
check(
  engine.art === 11413 && engine.type === 43 && engine.round >= 6,
  'a fire engine is out on a round from the fire station',
  engine,
);
check(
  engine.fleets.length === 1 && engine.fleets[0].join() === '10,1,1',
  "Farmsville's one station keeps one engine out",
  engine.fleets,
);
await show(engine.x, engine.y);
await p.screenshot({ path: S + '/shots/engines-fire-engine.png' });
await p.waitForTimeout(2500);
const moved = await p.evaluate((n) => {
  const motion = window.sc3k.motion;
  const car = motion.cars.find((c) => c.service && c.n === n);
  if (!car) {
    return null;
  }
  const at = {};
  motion.where(car, at);
  return { x: at.x, y: at.y };
}, engine.n);
check(!moved || Math.hypot(moved.x - engine.x, moved.y - engine.y) > 0.5, 'and it drives', {
  engine,
  moved,
});
// a fireman: the station has a producer of its own people, the firemen (motion/people.js), once
// the station is in the part of the city looked at
const station = await p.evaluate(() => {
  const b = window.sc3k.city.buildings.find((building) => building.fam === 13002);
  return b && { x: b.x, y: b.y };
});
if (station) {
  await show(station.x, station.y);
  await frame();
}
const fireman = await p.evaluate(() => {
  const motion = window.sc3k.motion;
  const crowds = [...motion.crowds.values()].filter((crowd) =>
    crowd.choice.list.some(([type]) => type === 9),
  );
  let walker = motion.walkers.find((w) => w.type === 9 && !w.last) || null;
  for (const crowd of crowds) {
    for (let tries = 0; tries < 20 && !walker; tries++) {
      // (room among the 400 people the game allows)
      motion.walkers.length = Math.min(motion.walkers.length, 390);
      motion.fillCrowd(crowd, 1);
      walker = motion.walkers.find((w) => w.type === 9 && !w.last) || null;
    }
  }
  if (!walker) {
    return null;
  }
  const at = {};
  motion.where(walker, at);
  return { x: at.x, y: at.y, art: walker.art, doors: crowds.length };
});
check(
  fireman && fireman.art === 12029 && fireman.doors === 1,
  'a fireman walks out of the fire station',
  fireman,
);
if (fireman) {
  await show(fireman.x, fireman.y);
  await p.waitForTimeout(900);
  await p.screenshot({ path: S + '/shots/engines-fireman.png' });
}

// ----- an emergency -----
const quiet = await streets();
check(
  quiet.alert < 0 && !quiet.rescueOn && quiet.running === 0 && quiet.cars > 100,
  'before a fire the streets are as ever',
  quiet,
);
// fires all over town that take no step, so that the emergency lasts
const lit = await p.evaluate(() => {
  const s = window.sc3k;
  let count = 0;
  for (let i = 0; i < s.city.buildings.length && count < 12; i += 37) {
    const building = s.city.buildings[i];
    const fire = s.sim.ignite(building.x, building.y);
    if (fire) {
      fire.size = 2;
      fire.wait = 1e9;
      count++;
    }
  }
  showAlarm();
  return count;
});
check(lit >= 6, 'fires are lit', lit);
await p.waitForTimeout(1200);
const alarmed = await streets();
check(
  alarmed.alarm && alarmed.alert > 0 && alarmed.alert < 5 && !alarmed.rescueOn,
  'the streets know of the emergency',
  alarmed,
);
check(
  alarmed.running === alarmed.people && alarmed.fast >= alarmed.people - 5,
  'everybody runs at once',
  alarmed,
);
// (a district with a police station has police cars among its ordinary ones, as in the game:
// no more of them than there were)
const more = (kind) => (alarmed.kinds[kind] || 0) - (quiet.kinds[kind] || 0);
check(
  alarmed.cars > quiet.cars * 0.8 && more(41) <= 3 && more(28) <= 3,
  'the cars drive on for now',
  [quiet.kinds, alarmed],
);
// a crossroads in town, to watch the change: the middle of the block of 8 x 8 tiles with the most
// cars on its roads
const busiest = () =>
  p.evaluate(() => {
    const { motion } = window.sc3k;
    const N = motion.N;
    const count = new Map();
    for (const car of motion.cars) {
      if (!car.rail) {
        const x = car.k % N;
        const y = (car.k - x) / N;
        const key = (y >> 3) * 64 + (x >> 3);
        count.set(key, (count.get(key) || 0) + 1);
      }
    }
    const best = [...count].sort((a, c) => c[1] - a[1])[0];
    return best ? [(best[0] % 64) * 8 + 4, Math.floor(best[0] / 64) * 8 + 4] : null;
  });
const town = await busiest();
await show(town[0], town[1]);
await p.waitForTimeout(600);
await p.screenshot({ path: S + '/shots/engines-people-run.png' });
await p.waitForFunction(() => window.sc3k.motion.rescueOn, null, { timeout: 40000 });
const turned = await streets();
check(
  turned.alert >= 15 && turned.alert < 17,
  'fifteen seconds on the emergency vehicles have the streets',
  turned.alert,
);
await p.waitForTimeout(12000);
// the emergency vehicles gather at the fires, which need not be where the ordinary cars were
// thickest: the window goes to where most of them are now
const gathered = await busiest();
if (gathered) {
  await show(gathered[0], gathered[1]);
  await p.waitForTimeout(600);
}
const rescue = await streets();
const kinds = Object.keys(rescue.kinds).map(Number);
check(
  kinds.length >= 2 && kinds.every((kind) => [28, 41, 43].includes(kind)),
  'only fire engines, ambulances and police cars drive',
  rescue.kinds,
);
// the game's fifth of the cars, and no more than a dozen since they gather at the fires
// (docs/systems/FIRE-ENGINES-NOTES.md); the engines of the crews at the fires come on top
check(
  rescue.cars <= Math.min(Math.ceil(rescue.want * 0.2), 12) + rescue.crews &&
    rescue.cars >= Math.min(rescue.want * 0.1, 8),
  'at most a fifth of the cars there were, and at most a dozen',
  rescue,
);
check(rescue.running === rescue.people, 'everybody still runs', rescue);
check(rescue.drawn >= 1, 'emergency vehicles are in the window', rescue.drawn);
await p.screenshot({ path: S + '/shots/engines-emergency.png' });

// ----- when it is over -----
await p.evaluate(() => {
  const { sim } = window.sc3k;
  sim.fires.length = 0;
  sim.fireOf.clear();
  sim.crews.length = 0;
  sim.alarm = null;
  showAlarm();
});
await p.waitForTimeout(1500);
const calm = await streets();
check(
  calm.alert < 0 && !calm.rescueOn && calm.running === 0 && calm.fast === 0,
  'with the fires out everybody walks again',
  calm,
);
await p.waitForTimeout(15000);
const back = await streets();
const ordinary = back.cars - [28, 41, 43].reduce((sum, kind) => sum + (back.kinds[kind] || 0), 0);
check(ordinary > quiet.cars * 0.3, 'the ordinary cars come back', { ordinary, back });

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
