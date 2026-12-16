// Fire in the browser, at Retina scale, with what moves switched on.  Farmsville is opened and its
// clock set running.  A building away from the fire station is set alight: a line in red says
// what burns, the speed buttons go grey and take no clicks, P does not stop the clock, the date
// stands still, and a flame is drawn on the building.  The Fire unit tool sends a unit with a
// click: the line counts it, a post stands there, and the fire goes out; then the line is gone,
// the clock runs again and the tool is put away.  A second building burns down: it is drawn as
// ashes and the Query window calls it destroyed and gives what clearing it costs.  Fire in the menu
// starts one somewhere and the view goes to it.  The ordinance window says what the two fire
// ordinances do.
// usage: python3 serve.py, then node tests/fire.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global changeView, clock, lawEffects, openQuery, setSpeed, showAlarm */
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
    window.sc3k.sim.city === window.sc3k.city,
  null,
  { timeout: 120000 },
);
await p.evaluate(() => changeView(3, 0));
await frame();
// what the page shows of the fire
const shown = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const alarm = document.getElementById('alarm');
    return {
      alarm: alarm.hidden ? '' : alarm.textContent,
      held: document.getElementById('clock').classList.contains('held'),
      disabled: [...document.querySelectorAll('#clock button')].every((button) => button.disabled),
      speed: s.speed,
      day: s.sim.day,
      fires: s.sim.fires.length,
      crews: s.sim.crews.length,
      tool: s.tool,
      status: document.getElementById('status').textContent,
    };
  });
// How many pixels of the window around its middle are the yellow and orange of a flame.
const flamePixels = () =>
  p.evaluate(() => {
    const canvas = document.getElementById('view');
    const side = 240;
    const data = canvas
      .getContext('2d')
      .getImageData((canvas.width - side) >> 1, (canvas.height - side) >> 1, side, side).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 215 && data[i + 1] > 110 && data[i + 1] < 235 && data[i + 2] < 90) {
        count++;
      }
    }
    return count;
  });
// Two-by-two homes, shops and factories outside the fire station's cover that have neighbours.
const lots = await p.evaluate(() => {
  const s = window.sc3k;
  return s.city.buildings
    .filter(
      (building) =>
        building.fam >= 3000 &&
        building.fam < 9000 &&
        (building.st & 255) === 1 &&
        building.w === 2 &&
        s.sim.protection(building.x, building.y) === 0 &&
        s.sim.flammability(building) >= 80,
    )
    .map((building) => [building.x, building.y]);
});
check(lots.length > 20, 'Farmsville has buildings outside its fire station’s cover', lots.length);

// ----- a fire, and the clock the game holds -----
await p.click('#clock button[data-speed="2"]');
await p.waitForFunction((day) => window.sc3k.sim.day > day, (await shown()).day, {
  timeout: 20000,
});
const quiet = await shown();
check(
  !quiet.alarm && !quiet.held && !quiet.disabled && quiet.speed === 2,
  'before a fire nothing is said and the clock runs',
  quiet,
);
const [fx, fy] = lots[0];
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const c = document.getElementById('view');
    const q = s.scene.tileToScreen(x + 1, y + 1);
    s.cam.x = Math.round(q[0] - c.width / 2);
    s.cam.y = Math.round(q[1] - c.height / 2);
    s.dirty = true;
  },
  [fx, fy],
);
await frame();
await p.waitForTimeout(120);
const plain = await flamePixels();
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const fire = s.sim.ignite(x, y);
    // a full flame, and no step for now
    fire.size = 2;
    fire.wait = 1e9;
    showAlarm();
  },
  [fx, fy],
);
await p.waitForTimeout(400);
const lit = await shown();
check(
  /1 fire burning/.test(lit.alarm) && /0 of 2 fire units/.test(lit.alarm),
  'a red line says a fire burns and how many units are out',
  lit.alarm,
);
check(lit.held && lit.disabled, 'the speed buttons are grey and take no clicks', lit);
const burning = await flamePixels();
check(burning > plain + 400, 'a flame is drawn on the building', [plain, burning]);
await p.screenshot({ path: S + '/shots/fire-burning.png' });
await p.keyboard.press('p');
await p.waitForTimeout(1500);
const later = await shown();
check(later.speed === 2, 'P does not change the speed while the clock is held', later.speed);
check(later.day === lit.day, 'no day passes while the clock is held', [lit.day, later.day]);

// ----- a fire unit -----
await p.click('#tools button[data-tool="dispatch"]');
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
  sent.crews === 1 && /1 of 2 fire units/.test(sent.alarm) && /Fire unit sent/.test(sent.status),
  'a click with the Fire unit tool sends a unit',
  sent,
);
const guarded = await p.evaluate(([x, y]) => window.sc3k.sim.protection(x, y), [fx, fy]);
check(guarded === 225, 'the unit protects the burning building', guarded);
await p.screenshot({ path: S + '/shots/fire-unit.png' });
// the fire takes its steps again, one at every tick
await p.evaluate(() => {
  const s = window.sc3k;
  s.fireTestTimer = setInterval(() => {
    for (const fire of s.sim.fires) {
      fire.wait = 0;
    }
  }, 50);
});
await p.waitForFunction(() => window.sc3k.sim.fires.length === 0, null, { timeout: 60000 });
await p.evaluate(() => clearInterval(window.sc3k.fireTestTimer));
await frame();
const over = await shown();
check(
  !over.alarm && !over.held && !over.disabled && over.crews === 0,
  'with the fire out the line is gone, the clock is free and the units are home',
  over,
);
check(/The fire is out/.test(over.status), 'the status line says the fire is out', over.status);
check(over.tool === 'look', 'the Fire unit tool is put away', over.tool);
await p.waitForFunction((day) => window.sc3k.sim.day > day, over.day, { timeout: 20000 });
check(true, 'the clock runs again');
await p.evaluate(() => setSpeed(0));

// ----- ashes -----
const [ax, ay] = lots.find(([x, y]) => Math.abs(x - fx) + Math.abs(y - fy) > 12);
const ashes = await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const sim = s.sim;
    const building = sim.burnable(x, y).building;
    sim.ignite(x, y);
    let ticks = 0;
    while (sim.fireOf.has(building) && ticks++ < 500) {
      sim.fireTick();
    }
    // only this one: what it lit is put out
    sim.fires.length = 0;
    sim.fireOf.clear();
    sim.alarm = null;
    showAlarm();
    clock.stale = true;
    const c = document.getElementById('view');
    const q = s.scene.tileToScreen(x + 1, y + 1);
    s.cam.x = Math.round(q[0] - c.width / 2);
    s.cam.y = Math.round(q[1] - c.height / 2);
    s.dirty = true;
    return { state: building.st & 255, shown: s.assets.shownAs(building), id: building.id };
  },
  [ax, ay],
);
check(
  ashes.state === 16 && ashes.shown !== ashes.id && ashes.shown >= 9003 && ashes.shown <= 9040,
  'the building burnt down and is drawn as ashes',
  ashes,
);
await p.waitForTimeout(600);
await frame();
await p.click('#tools button[data-tool="query"]');
// asked by tile: a taller neighbour's picture may cover the middle of the lot
await p.evaluate(([x, y]) => openQuery(x, y), [ax, ay]);
await frame();
const asked = await p.evaluate(() => ({
  open: !document.getElementById('query').hidden,
  status: document.getElementById('qstatus').textContent,
  destroyed: window.sc3k.assets.queryText.get(0xc7).trim(),
  cost: window.sc3k.assets.queryText.get(0x31),
  rows: [...document.querySelectorAll('#qrows tr')].map((tr) => [
    tr.children[0].textContent,
    tr.children[1].textContent,
  ]),
}));
check(
  asked.open && asked.status === asked.destroyed,
  'the Query window calls the ashes destroyed, in the game’s words',
  asked,
);
check(
  asked.rows.some((row) => row[0] === asked.cost && row[1] === '$20'),
  'and gives what clearing them costs',
  asked.rows,
);
await p.screenshot({ path: S + '/shots/fire-ashes.png' });
await p.keyboard.press('Escape');
await p.keyboard.press('Escape');

// ----- the button, the tick box and the ordinances -----
const before = await p.evaluate(() => [window.sc3k.cam.x, window.sc3k.cam.y]);
await p.click('#tab-events');
await p.selectOption('#disasterpick', 'fire');
await frame();
const started = await p.evaluate(() => {
  const s = window.sc3k;
  const fire = s.sim.fires[0];
  const c = document.getElementById('view');
  const q = fire ? s.scene.tileToScreen(fire.x + fire.w / 2, fire.y + fire.d / 2) : [0, 0];
  return {
    fires: s.sim.fires.length,
    centred:
      Math.abs(q[0] - s.cam.x - c.width / 2) < 3 && Math.abs(q[1] - s.cam.y - c.height / 2) < 3,
    cam: [s.cam.x, s.cam.y],
    alarm: document.getElementById('alarm').hidden
      ? ''
      : document.getElementById('alarm').textContent,
    status: document.getElementById('status').textContent,
  };
});
check(
  started.fires === 1 &&
    /1 fire burning/.test(started.alarm) &&
    /A fire has been started/.test(started.status),
  'Fire in the "Start a disaster" menu starts one',
  started,
);
check(
  started.centred && (started.cam[0] !== before[0] || started.cam[1] !== before[1]),
  'and the view goes to it',
  [before, started],
);
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.fires.length = 0;
  sim.fireOf.clear();
  sim.alarm = null;
  showAlarm();
});
await p.click('#tab-rules');
await p.uncheck('#rule-disasters');
check(
  await p.evaluate(() => window.sc3k.sim.disasters === false && window.sc3k.disasters === false),
  'the Disasters box turns the fires that start by themselves off',
);
await p.click('#tab-rules');
await p.check('#rule-disasters');
const laws = await p.evaluate(() => [
  lawEffects(window.sc3k.sim, 'detectors'),
  lawEffects(window.sc3k.sim, 'leaves'),
]);
check(
  /flammability −25%/i.test(laws[0]) &&
    /flammability −10%/i.test(laws[1]) &&
    !/nothing here/.test(laws[0]),
  'the ordinance window says what the two fire ordinances do',
  laws,
);

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
