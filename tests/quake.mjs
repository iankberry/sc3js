// Earthquakes in the browser, at Retina scale.  Farmsville is opened and left paused.  Earthquake
// in the "Start a disaster" menu starts one: the view goes to its epicentre at once, and at the
// next tick, paused as the game is, it shakes: a red line says so, the speed buttons go grey, the
// view shakes, the date stands still and the status line has the game's "EARTHQUAKE!!!" headline.
// When it is over the status line says what it did, and the clock is the player's again.
// usage: python3 serve.py, then node tests/quake.mjs [page] [output dir]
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
await p.evaluate(() => changeView(3, 0));
await frame();
const shown = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const alarm = document.getElementById('alarm');
    const c = document.getElementById('view');
    const storm = s.sim.quakes[0];
    const q = storm && s.scene.tileToScreen(storm.x, storm.y);
    return {
      alarm: alarm.hidden ? '' : alarm.textContent,
      held: document.getElementById('clock').classList.contains('held'),
      disabled: [...document.querySelectorAll('#clock button')].every((button) => button.disabled),
      day: s.sim.day,
      quakes: s.sim.quakes.length,
      shake: c.style.transform,
      stage: storm ? storm.stage : null,
      off: q ? [q[0] - s.cam.x - c.width / 2, q[1] - s.cam.y - c.height / 2] : null,
      status: document.getElementById('status').textContent,
    };
  });
const before = await shown();
await p.click('#tab-events');
await p.selectOption('#disasterpick', 'earthquake');
await frame();
const picked = await shown();
check(
  picked.off && Math.abs(picked.off[0]) < 80 && Math.abs(picked.off[1]) < 160,
  'the view goes to its epicentre as it is picked',
  picked,
);
await p.waitForFunction(() => window.sc3k.sim.quakes.some((q) => q.shown), null, {
  timeout: 10000,
});
const shook = await p.evaluate(
  () =>
    new Promise((resolve) => {
      let moved = 0;
      let frames = 0;
      const look = () => {
        if (document.getElementById('view').style.transform) {
          moved++;
        }
        if (++frames < 30) {
          requestAnimationFrame(look);
        } else {
          resolve(moved);
        }
      };
      requestAnimationFrame(look);
    }),
);
const quaking = await shown();
check(
  /Earthquake!\s+\d\.\d on the Van-Wobbler scale/.test(quaking.alarm),
  'a red line says the ground shakes, though the game is paused',
  quaking,
);
check(quaking.held && quaking.disabled, 'the speed buttons are grey while it shakes', quaking);
check(
  /In the news: EARTHQUAKE!!!/.test(quaking.status),
  'the status line has the headline',
  quaking.status,
);
check(shook > 0, 'the view shakes', shook);
await p.screenshot({ path: S + '/shots/earthquake.png' });
await p.waitForFunction(() => window.sc3k.sim.quakes.length === 0, null, { timeout: 30000 });
await p.waitForTimeout(800);
const after = await shown();
check(
  /The earthquake \(\d\.\d\) destroyed \d+ buildings?/.test(after.status),
  'the status line says what it did',
  after.status,
);
check(after.day === before.day, 'no day passed', [before.day, after.day]);
check(!after.alarm && !after.shake, 'the red line and the shaking are gone', after);
await p.screenshot({ path: S + '/shots/earthquake-after.png' });
check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'quake: all ok');
process.exit(fails ? 1 : 0);
