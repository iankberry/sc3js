// The sandbox's Inspect tab: every layer of the simulation at the tile inspected, the same figures
// the simulation holds, with pinned tiles beside it that stay as another tile is inspected and
// the clock runs; the buttons that light a fire, start a riot and make a building historical
// there; and the Layers tab's water overlay and the key of an overlay's colours.
// usage: python3 serve.py, then node tests/inspect.mjs [page] [output dir]
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
const { b, p, errs } = await openBrowser({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
});
await p.goto('http://localhost:8765/' + page_ + '?still');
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
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
// the middle of a tile on the page
const at = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y);
      const b = document.getElementById('view').getBoundingClientRect();
      return [
        (q[0][0] + q[2][0]) / 2 - s.cam.x + b.left + 0.25,
        (q[0][1] + q[2][1]) / 2 - s.cam.y + b.top + 0.25,
      ];
    },
    [x, y],
  );
// brings a tile to the middle of the map, clear of the panels
const show = async (x, y) => {
  await p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const c = document.getElementById('view');
      const q = s.scene.tileToScreen(x, y);
      s.cam.x = Math.round(q[0] - c.width / 2 + 80);
      s.cam.y = Math.round(q[1] - c.height / 2);
      s.dirty = true;
    },
    [x, y],
  );
  await frame();
};
const inspect = async (x, y) => {
  await show(x, y);
  const [ax, ay] = await at(x, y);
  await p.mouse.click(ax, ay);
  await frame();
};
// the table: its head and each row's words
const table = () =>
  p.evaluate(() => ({
    shown: document.getElementById('layersat').checkVisibility(),
    head: [...document.querySelectorAll('#lhead th')].map((c) => c.firstChild?.textContent || ''),
    rows: Object.fromEntries(
      [...document.querySelectorAll('#lrows tr')].map((r) => [
        r.querySelector('th').textContent,
        [...r.querySelectorAll('td')].map((c) => c.textContent),
      ]),
    ),
  }));

// two buildings that stand, burn and may riot, apart from each other
const [one, two] = await p.evaluate(() => {
  const { sim, city } = window.sc3k;
  const found = [];
  for (const building of city.buildings) {
    const { x, y } = building;
    if (
      (building.w || 1) === 1 &&
      sim.riotable(x, y) === building &&
      sim.burnable(x, y) &&
      sim.flammabilityOf(sim.burnable(x, y)) >= sim.fireSettings.catches &&
      found.every(([fx, fy]) => Math.abs(fx - x) + Math.abs(fy - y) > 10)
    ) {
      found.push([x, y]);
      if (found.length === 2) {
        break;
      }
    }
  }
  return found;
});
check(!!one && !!two, 'the city has two buildings to inspect', [one, two]);

await p.keyboard.press('0');
await inspect(...one);
let seen = await table();
check(seen.shown, 'inspecting a building shows every layer at its tile', seen);
check(Object.keys(seen.rows).length === 14, 'fourteen layers', Object.keys(seen.rows));
const want = await p.evaluate(([x, y]) => {
  const { sim, city } = window.sc3k;
  const kind = { 1: 'r', 2: 'r', 3: 'r', 5: 'c', 6: 'c', 7: 'c', 9: 'i', 10: 'i', 11: 'i' };
  const n = (v) => Math.round(v).toLocaleString('en-US');
  return {
    'Land value': n(sim.landValue(kind[city.zoneAt(x, y)] || 'r', x, y)),
    Crime: n(sim.crimeAt(x, y)),
    Police: n(sim.policeAt(x, y)),
    'Fire cover': n(sim.protection(x, y)),
    Density: n(sim.density(x, y)),
    'Air pollution': n(sim.airAt(x, y)),
    Power: sim.powered[y * sim.N + x] ? 'on' : 'off',
  };
}, one);
check(
  Object.entries(want).every(([k, v]) => seen.rows[k] && seen.rows[k][0] === v),
  "the figures are the simulation's own",
  { want, seen: seen.rows },
);

// ----- Historical -----
const historic = () =>
  p.evaluate(([x, y]) => {
    const { editor, city } = window.sc3k;
    const building = city.buildings[editor.buildingIndex[y * editor.N + x] - 1];
    return !!(building.st & 0x200);
  }, one);
await p.click('#do-historic');
check(await historic(), 'Historical marks the building as the Query window of the game does', null);
await p.click('#do-historic');
check(!(await historic()), 'and a second press takes it off', null);

// ----- pins -----
await p.click('#do-pin');
await inspect(...two);
seen = await table();
check(
  seen.head.length === 3 && seen.head[1] === 'This tile' && seen.head[2] === one.join(', '),
  'a pinned tile stays beside another tile inspected',
  seen.head,
);
check(
  Object.values(seen.rows).every((r) => r.length === 2),
  'with a figure for each layer',
  seen.rows,
);
await p.click('#steps button[data-step=day]');
await frame();
seen = await table();
check(seen.head.length === 3, 'and stays as the clock runs', seen.head);

// ----- a fire and a riot, where Disasters by themselves is off -----
await p.click('#do-fire');
await frame();
const fire = await p.evaluate(
  ([x, y]) => window.sc3k.sim.fires.some((f) => f.x === x && f.y === y),
  two,
);
check(fire, 'Light a fire sets light to the building inspected', two);
await p.click('#tab-events');
const logged = await p.evaluate(() => document.getElementById('log').textContent);
check(logged.includes('A fire was lit at ' + two.join(', ')), 'and the Events tab says so', logged);
await p.keyboard.press('0');
await inspect(...one);
await p.click('#do-riot');
const riot = await p.evaluate(
  ([x, y]) => window.sc3k.sim.riots.some((r) => r.x === x && r.y === y),
  one,
);
check(riot, 'Start a riot starts one at the building inspected', one);
await p.screenshot({ path: S + '/shots/inspect.png' });

// ----- unpinning -----
await p.click('#lhead .unpin');
seen = await table();
check(seen.head.length === 2, 'the cross over a pinned tile unpins it', seen.head);

// ----- the Layers tab: the water overlay and the key -----
await p.click('#tab-layers');
const key = () =>
  p.evaluate(() => ({
    shown: document.getElementById('layerkey').checkVisibility(),
    cells: document.querySelectorAll('#keystrip i').length,
    least: document.getElementById('keyleast').textContent,
    most: document.getElementById('keymost').textContent,
  }));
await p.click('#overlays input[value=value]');
let k = await key();
check(k.shown && k.cells === 32, "an overlay shows its key: the game's 32 colours", k);
await p.click('#overlays input[value=water]');
k = await key();
const water = await p.evaluate(
  () => window.sc3k.cityLayer === 'water' && !!window.sc3k.scene.dataWash,
);
check(water, 'the water map can be laid over the city', null);
check(k.shown && k.cells === 2 && k.least === 'watered', 'its key has two colours', k);
await p.click('#overlays input[value=""]');
k = await key();
check(!k.shown, 'with no overlay there is no key', k);

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
