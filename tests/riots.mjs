// Riots in the browser, at Retina scale, with what moves switched on.  Farmsville is opened and its
// clock set running.  Riot in the "Start a disaster" menu starts one: the view goes to it, a red line says a crowd is
// gathering, and the clock runs on.  When it begins to rage the line says so, the speed buttons go
// grey and take no clicks and the date stands still; crowds of rioters come out on the roads
// round it.  The Police unit tool sends a unit with a click: the line counts it and a post stands
// there.  When the riot is over the line is gone, the clock runs again, the units are home, the
// crowds have gone and the tool is put away.
// usage: python3 serve.py, then node tests/riots.mjs [page] [output dir]
// Functions of the page itself, used inside p.evaluate (the page is one script, so they are its
// globals).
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
await p.evaluate(() => changeView(3, 0));
await frame();
// what the page shows of the riot
const shown = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const alarm = document.getElementById('alarm');
    const riot = s.sim.riots[0];
    return {
      alarm: alarm.hidden ? '' : alarm.textContent,
      held: document.getElementById('clock').classList.contains('held'),
      disabled: [...document.querySelectorAll('#clock button')].every((button) => button.disabled),
      speed: s.speed,
      day: s.sim.day,
      riots: s.sim.riots.length,
      state: riot ? riot.state : null,
      squads: s.sim.squads.length,
      crowds: s.motion.cars.filter((car) => car.crowd && !car.last).length,
      tool: s.tool,
      status: document.getElementById('status').textContent,
    };
  });

// ----- a riot gathers -----
await p.click('#clock button[data-speed="2"]');
await p.waitForFunction((day) => window.sc3k.sim.day > day, (await shown()).day, {
  timeout: 20000,
});
const quiet = await shown();
check(!quiet.alarm && !quiet.held && quiet.speed === 2, 'before a riot the clock runs', quiet);
await p.click('#tab-events');
await p.selectOption('#disasterpick', 'riot');
await frame();
const gathering = await shown();
check(
  gathering.riots === 1 &&
    gathering.state === 'gathering' &&
    /A crowd is gathering/.test(gathering.alarm),
  'Riot in the "Start a disaster" menu starts one and a red line says a crowd gathers',
  gathering,
);
check(/Police unit tool/.test(gathering.status), 'the status line says what to do', gathering);
check(!gathering.held && !gathering.disabled, 'the clock runs while the crowd gathers', gathering);
// the view is on the riot
const middle = await p.evaluate(() => {
  const s = window.sc3k;
  const riot = s.sim.riots[0];
  const c = document.getElementById('view');
  const q = s.scene.tileToScreen(riot.x + riot.w / 2, riot.y + riot.d / 2);
  return [q[0] - s.cam.x - c.width / 2, q[1] - s.cam.y - c.height / 2];
});
check(Math.abs(middle[0]) < 40 && Math.abs(middle[1]) < 120, 'the view goes to the riot', middle);

// ----- it rages -----
// no police where it is, and the gathering nearly done
await p.evaluate(() => {
  const s = window.sc3k;
  s.sim.policeAt = () => 0;
  s.sim.riots[0].ticks = 78;
});
await p.waitForFunction(() => window.sc3k.sim.riots[0].state === 'raging', null, {
  timeout: 10000,
});
await frame();
const raging = await shown();
check(/Riots!\s+1 riot raging/.test(raging.alarm), 'the line says a riot rages', raging.alarm);
check(raging.held && raging.disabled, 'the speed buttons are grey and take no clicks', raging);
// the game's red "RIOTS!!!" headline as it begins to rage (disasters/alerts.js)
check(/RIOTS!!!/.test(raging.status), 'the status line has the headline', raging.status);
await p.waitForTimeout(1500);
const later = await shown();
check(later.day === raging.day, 'no day passes while the riot rages', [raging.day, later.day]);
await p.waitForFunction(
  () => window.sc3k.motion.cars.filter((car) => car.crowd && !car.last).length >= 2,
  null,
  { timeout: 15000 },
);
check(true, 'crowds of rioters come out on the roads round it');

// ----- a police unit -----
await p.click('#tools button[data-tool="police"]');
const box = await p.evaluate(() => {
  const r = document.getElementById('view').getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
});
await p.mouse.move(box[0] + 3, box[1] + 3);
await p.mouse.move(box[0], box[1]);
await frame();
await p.mouse.down();
await p.mouse.up();
await frame();
const sent = await shown();
check(
  sent.squads === 1 &&
    /1 of \d+ police units? sent out/.test(sent.alarm) &&
    /Police unit sent/.test(sent.status),
  'a click with the Police unit tool sends a unit',
  sent,
);
await p.waitForTimeout(1500);
await p.screenshot({ path: S + '/shots/riot-raging.png' });

// ----- it is over -----
await p.evaluate(() => {
  window.sc3k.sim.policeAt = () => 255;
});
await p.waitForFunction(() => window.sc3k.sim.riots.length === 0, null, { timeout: 30000 });
const said = (await shown()).status;
check(/The riots are over/.test(said), 'the status line says the riots are over', said);
await p.waitForTimeout(2500);
const over = await shown();
check(
  !over.alarm && !over.held && !over.disabled && over.squads === 0,
  'with the riot over the line is gone, the clock is free and the units are home',
  over,
);
check(over.tool === 'look', 'the Police unit tool is put away', over.tool);
check(over.crowds === 0, 'the crowds have gone', over.crowds);
await p.waitForFunction((day) => window.sc3k.sim.day > day, over.day, { timeout: 20000 });
check(true, 'the clock runs again');

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'riots: all ok');
process.exit(fails ? 1 : 0);
