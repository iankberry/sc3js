// The sandbox's terrain tool, its switch for the zones beyond the game, and the Events tab's
// buttons that show one kind of event.  The terrain tool is one button on the rail (T) with the
// game's four Landscape tools in a list beside it: a click raises or lowers the ground, a drag
// with the button held works on every tile it passes.  The Rules tab's Beyond the game switch
// adds the clean industry and farm zones to the zone list, as the game page's settings do.
// usage: python3 serve.py, then node tests/sandbox-tools.mjs [page] [output dir]
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
const { b, p, errs } = await openBrowser({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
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
// the height of a tile's ground
const height = (x, y) => p.evaluate(([x, y]) => window.sc3k.city.landAt(x, y), [x, y]);

// ----- the terrain tool -----
// a row of three tiles of bare land the tool may raise, well inside the map
const row = await p.evaluate(() => {
  const { editor, city } = window.sc3k;
  const N = city.N;
  const bare = (x, y) =>
    editor.planTerrain('raise', [x, y], [x, y]).ok &&
    !editor.buildingAt(x, y) &&
    !city.zoneAt(x, y) &&
    city.waterAt(x, y) <= city.landAt(x, y);
  for (let y = 40; y < N - 40; y++) {
    for (let x = 40; x < N - 40; x++) {
      if (bare(x, y) && bare(x + 2, y) && bare(x + 4, y)) {
        return [x, y];
      }
    }
  }
  return null;
});
check(!!row, 'the city has bare land to raise', row);
const [x, y] = row;
await p.keyboard.press('t');
const hand = await p.evaluate(() => ({
  tool: window.sc3k.tool,
  pressed: document.querySelector('#tools [data-tool=terrain]').getAttribute('aria-pressed'),
  kind: document.getElementById('terrainkind').checkVisibility(),
}));
check(
  hand.tool === 'raise' && hand.pressed === 'true' && hand.kind,
  'T takes the terrain tool, raising, with its list beside the rail',
  hand,
);
await show(x + 2, y);
let before = await height(x, y);
let [ax, ay] = await at(x, y);
await p.mouse.click(ax, ay);
await frame();
check((await height(x, y)) > before, 'a click raises the ground', [before, await height(x, y)]);
await p.selectOption('#terrainkind', 'lower');
check(
  (await p.evaluate(() => window.sc3k.tool)) === 'lower',
  'the list turns it to lowering',
  null,
);
before = await height(x, y);
[ax, ay] = await at(x, y);
await p.mouse.click(ax, ay);
await frame();
check((await height(x, y)) < before, 'a click lowers the ground', [before, await height(x, y)]);
await p.selectOption('#terrainkind', 'raise');
const far = [await height(x + 2, y), await height(x + 4, y)];
[ax, ay] = await at(x, y);
const [bx, by] = await at(x + 4, y);
await p.mouse.move(ax, ay);
await p.mouse.down();
for (let i = 1; i <= 8; i++) {
  await p.mouse.move(ax + ((bx - ax) * i) / 8, ay + ((by - ay) * i) / 8);
}
await p.mouse.up();
await frame();
const after = [await height(x + 2, y), await height(x + 4, y)];
check(
  after[0] > far[0] && after[1] > far[1],
  'a drag with the button held raises every tile it passes',
  { far, after },
);
await p.keyboard.press('Escape');
await p.keyboard.press('t');
check(
  (await p.evaluate(() => window.sc3k.tool)) === 'raise',
  'the button takes up the way it was last used',
  null,
);
await p.keyboard.press('Escape');

// ----- the zones beyond the game -----
const zones = () =>
  p.evaluate(() => ({
    options: [...document.querySelectorAll('#zonekind option')].map((o) => o.textContent),
    on: !!window.sc3k.extensions.zones,
    tag: window.sc3k.zoneTag,
  }));
let z = await zones();
check(
  !z.on && !z.options.includes('Farms'),
  'the zones beyond the game are off as the page comes',
  z,
);
await p.click('#tab-rules');
await p.click('#ext-zones');
z = await zones();
check(
  z.on && z.options.includes('Farms') && z.options.includes('Clean industry, dense'),
  'the switch adds the clean industry and farm zones to the zone list',
  z,
);
await p.keyboard.press('5');
await p.selectOption('#zonekind', '9:2');
z = await p.evaluate(() => [window.sc3k.zoneCode, window.sc3k.zoneTag]);
check(z.join() === '9,2', 'Farms lays the light industrial zone with the farm tag', z);
await p.selectOption('#zonekind', '10');
z = await p.evaluate(() => [window.sc3k.zoneCode, window.sc3k.zoneTag]);
check(z.join() === '10,0', "the game's own industrial zone lays the game's tag", z);
const kept = await p.evaluate(() => localStorage.getItem('sc3k-settings') || '');
check(
  kept.includes('"zones":true'),
  'the switch is kept with the settings the game page keeps',
  kept,
);
await p.click('#tab-rules');
await p.click('#ext-zones');
z = await zones();
check(!z.on && !z.options.includes('Farms') && z.tag === null, 'and turned off, they go', z);

// ----- the Events tab's kinds -----
await p.click('#tab-events');
/* global logEvent */
await p.evaluate(() => {
  logEvent('Something burns', 'disaster');
  logEvent('Something was invented');
});
const shown = () =>
  p.evaluate(
    () => [...document.querySelectorAll('#log li')].filter((li) => li.checkVisibility()).length,
  );
check((await shown()) === 2, 'the Events tab shows every kind', await shown());
await p.click('#logkinds button[data-kind=disaster]');
check((await shown()) === 1, 'Disasters shows the disasters alone', await shown());
await p.click('#logkinds button[data-kind=news]');
check((await shown()) === 1, 'City news the rest', await shown());
await p.click('#logkinds button[data-kind=""]');

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
