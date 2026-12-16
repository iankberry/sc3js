// Traffic in the browser, at Retina scale.  Farmsville is opened with its movement on and run for
// two months: the simulation counts trips and leaves traffic on the roads; the cars on the streets
// are as many as the traffic in view says, and a train out of the railway's end runs on the rails
// with a locomotive at its head.  The Query
// window has the game's word for the traffic on the busiest road tile (not "None") and for the use
// of a railway tile.  The budget window has a line for transit fares, a sentence on the traffic,
// and a traffic map that shows something.
// usage: python3 serve.py, then node tests/traffic.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global clock, openQuery */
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
  () =>
    window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim && window.sc3k.motion,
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
    /Farmsville/.test(window.sc3k.name) &&
    window.sc3k.sim &&
    window.sc3k.sim.city === window.sc3k.city &&
    window.sc3k.motion &&
    window.sc3k.motion.sim === window.sc3k.sim,
  null,
  { timeout: 120000 },
);
await frame();

// two months of trips
const trips = await p.evaluate(() => {
  const s = window.sc3k;
  const sim = s.sim;
  for (let n = 0; n < 60; n++) {
    sim.step();
  }
  clock.stale = true;
  s.unsaved = true;
  const N = s.city.N;
  let road = null;
  let rail = null;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const v = sim.trafficAt(x, y);
      if (!v) {
        continue;
      }
      const onRail = s.motion.railNet && s.motion.railNet[y * N + x];
      const onRoad = s.motion.carNet && s.motion.carNet[y * N + x];
      if (onRoad && !onRail && (!road || v > road.v)) {
        road = { x, y, v };
      }
      if (onRail && !onRoad && (!rail || v > rail.v)) {
        rail = { x, y, v };
      }
    }
  }
  return { report: sim.trafficReport(), paths: sim.paths.length, road, rail };
});
check(
  trips.report.average > 0 && trips.paths > 0 && trips.road && trips.rail,
  'two months leave traffic on the roads and the rails',
  trips,
);

// The streets take it up.  The view goes to the busiest road, close enough for cars: they are the
// game's own, as many as the traffic of the roads in view says and nowhere else (producer.js);
// a train comes out of the end of the railway (trains.js; here its clock is brought to its time,
// which the game draws between 30 and 90 seconds) and drives on.
await p.evaluate((road) => {
  const s = window.sc3k;
  for (const end of s.motion.trainEnds) {
    end.wait = end.delay;
  }
  while (s.zoom < 3) {
    document.getElementById('zin').click();
  }
  const [px, py] = s.scene.tileToScreen(road.x, road.y);
  s.cam.x = Math.round(px - 748);
  s.cam.y = Math.round(py - 410);
  s.dirty = true;
}, trips.road);
await p
  .waitForFunction(
    () => {
      const mo = window.sc3k.motion;
      return (
        mo.wantCars > 0 &&
        mo.cars.filter((car) => car.prod && !car.last).length >= mo.wantCars - 1 &&
        mo.cars.filter((car) => car.rail === 1).length > 3
      );
    },
    null,
    { timeout: 60000 },
  )
  .catch(() => {});
const streets = await p.evaluate((road) => {
  const mo = window.sc3k.motion;
  const N = mo.N;
  const cars = mo.cars.filter((car) => car.prod && !car.last);
  const units = mo.cars.filter((car) => car.rail === 1);
  const rect = mo.simRect;
  return {
    want: mo.wantCars,
    mean: mo.meanDensity,
    rect,
    roadInView:
      !!rect && road.x >= rect.x0 && road.x <= rect.x1 && road.y >= rect.y0 && road.y <= rect.y1,
    wholeMap: !!rect && rect.x0 === 0 && rect.y0 === 0 && rect.x1 === N - 1 && rect.y1 === N - 1,
    cars: cars.length,
    onTrips: cars.filter((car) => car.route).length,
    inView: cars.filter((car) => mo.inRect(car.k)).length,
    onLanes: cars.filter((car) => mo.carNet[car.k] === car.g).length,
    units: units.length,
    engines: units.filter((car) => car.engine).length,
    onRails: units.filter((car) => mo.railNet[car.k]).length,
    at: units.length ? [units[0].k % N, Math.floor(units[0].k / N)] : null,
  };
}, trips.road);
check(
  streets.roadInView && !streets.wholeMap && streets.want > 5 && streets.mean > 0,
  'the cars are kept to the part of the city in view, as many as its traffic says',
  streets,
);
check(
  streets.cars >= streets.want - 1 &&
    streets.cars <= streets.want + 1 &&
    streets.inView === streets.cars &&
    streets.onLanes === streets.cars &&
    streets.onTrips === 0,
  'that many cars are on its roads, none of them on a trip',
  streets,
);
check(
  streets.units > 1 && streets.engines >= 1 && streets.onRails === streets.units,
  'a train is on the rails, a locomotive with it',
  streets,
);
await p.screenshot({ path: S + '/shots/traffic-streets.png' });

// the Query window
const q = await p.evaluate((at) => {
  const s = window.sc3k;
  const T = (id) => s.assets.queryText.get(id);
  const row = (x, y, id) => {
    openQuery(x, y);
    const want = T(id);
    const tr = [...document.querySelectorAll('#qrows tr')].find(
      (tr) => tr.children[0].textContent === want,
    );
    return tr ? tr.children[1].textContent : null;
  };
  return {
    road: row(at.road.x, at.road.y, 0x3c),
    roadWords: [0x3d, 0x3e, 0x3f, 0x40, 0x41].map(T),
    rail: row(at.rail.x, at.rail.y, 0x43),
    railWords: [0x44, 0x45, 0x46, 0x47, 0x48].map(T),
  };
}, trips);
check(
  q.roadWords.indexOf(q.road) > 0,
  "the busiest road's Query window has the game's word for its traffic",
  q,
);
check(q.railWords.includes(q.rail), "a railway's Query window has the game's word for its use", q);
await p.keyboard.press('Escape');

// the budget window
await p.click('#tab-city');
await p.click('#budgetbtn');
await frame();
const budget = await p.evaluate(() => ({
  names: [...document.querySelectorAll('#budget tbody tr')].map((tr) => tr.children[0].textContent),
  line: document.getElementById('bgserv').textContent,
}));
check(budget.names.includes('Transit fares'), 'the budget has a line for transit fares', budget);
check(/Traffic on the roads \d+ of 255/.test(budget.line), 'and a sentence on the traffic', budget);
await p.selectOption('#mapkind', 'traffic');
await frame();
const lit = await p.evaluate(() => {
  const cv = document.getElementById('minimap');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] && Math.max(d[i], d[i + 1], d[i + 2]) > 110) {
      n++;
    }
  }
  return n;
});
check(lit > 50, 'the traffic map shows the busy roads', lit);
await p.screenshot({ path: S + '/shots/traffic-budget.png' });

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
