// The viewer as a sandbox: opened without ?game, every one of the game's mechanics is off.
// Nothing costs anything and the funds are not shown, everything is invented, every reward may be
// placed, a petitioner waits unseen until its switch is on, the engineers' questions are answered
// yes at once, and no disaster comes by itself.  The switches are kept from one visit to the next,
// and ?game turns them all on.  The Layers tab lays a data map over the city, the step buttons run
// a day and a month, and the side panel hides and comes back.
// usage: python3 serve.py, then node tests/sandbox.mjs [page] [output dir]
// Functions of the page itself, used inside p.evaluate (the page is one script, so they are its
// globals).
/* global ask, showPetition */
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
const ROOT = 'http://localhost:8765/' + page_;
const ready = () =>
  p.waitForFunction(
    () => window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim,
    null,
    { timeout: 120000 },
  );
await p.goto(ROOT + '?still');
await ready();
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const visible = (id) =>
  p.evaluate((id) => {
    const e = document.getElementById(id);
    return !!e && e.checkVisibility();
  }, id);
const switches = () =>
  p.evaluate(() =>
    [...document.querySelectorAll('#rules input')].map((input) => [input.id, input.checked]),
  );

// ----- the sandbox as it comes -----
const first = await switches();
check(
  first.length === 5 && first.every(([, on]) => !on),
  'every rule is off as the page comes',
  first,
);
const plain = await p.evaluate(() => {
  const s = window.sc3k;
  const sim = s.sim;
  return {
    free: s.editor.free,
    priced: s.editor.priced,
    offered: s.editor.offered,
    disasters: sim.disasters,
    notInvented: sim.inventions.advisers.flat().filter((item) => !item.available).length,
  };
});
check(
  plain.free && !plain.priced && plain.offered === null,
  'nothing costs anything, and every reward is on offer',
  plain,
);
check(plain.notInvented === 0, 'everything is invented', plain);
check(!plain.disasters, 'no disaster comes by itself', plain);
check(!(await visible('funds')), 'the funds are not shown', null);

// a petitioner waits unseen, and comes to the door once its switch is on
const petition = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  const fam = [...sim.rewards.keys()][0];
  sim.petitions.unshift({ fam, kind: 'reward' });
  showPetition();
  return fam;
});
check(!(await visible('petition')), 'a petitioner waits unseen', petition);
await p.click('#tab-rules');
await p.check('#rule-rewards');
await frame();
check(await visible('petition'), 'with Rewards and petitioners on, it comes to the door', petition);
await p.uncheck('#rule-rewards');
await frame();
check(!(await visible('petition')), 'and goes again when the switch is off', petition);
await p.evaluate(() => window.sc3k.sim.petitions.shift());

// the engineers' question is answered yes at once
const said = await p.evaluate(() => {
  let yes = 0;
  ask([{ text: 'Build it?', yes: 'Build', no: 'No', onYes: () => yes++ }]);
  return { yes, shown: !document.getElementById('ask').hidden };
});
check(said.yes === 1 && !said.shown, "the engineers' question is answered yes at once", said);

// Money on: the funds are shown and building costs them
await p.check('#rule-money');
await frame();
const paid = await p.evaluate(() => ({
  free: window.sc3k.editor.free,
  priced: window.sc3k.editor.priced,
}));
check(!paid.free && paid.priced, 'with Money on, building costs the funds', paid);
check(await visible('funds'), 'and the funds are shown', null);

// ----- the switches are kept, and ?game turns them all on -----
await p.reload();
await ready();
const kept = await switches();
check(
  kept.find(([id]) => id === 'rule-money')[1] && kept.filter(([, on]) => on).length === 1,
  'the switches are kept from one visit to the next',
  kept,
);
await p.click('#tab-rules');
await p.click('#rules-sandbox');
await p.goto(ROOT + '?game&still');
await ready();
const game = await switches();
check(
  game.every(([, on]) => on),
  '?game turns every rule on',
  game,
);
await p.goto(ROOT + '?still');
await ready();
const back = await switches();
check(
  back.every(([, on]) => !on),
  'and keeps nothing: the next visit is a sandbox again',
  back,
);

// ----- a data map over the city -----
const before = await p.evaluate(() => window.sc3k.scene);
await p.click('#tab-layers');
await p.check('#overlays input[value="crime"]');
await frame();
const over = await p.evaluate(
  (before) => ({
    layer: window.sc3k.cityLayer,
    remade: window.sc3k.scene !== before,
    data: !!window.sc3k.scene.dataWash,
  }),
  before,
);
check(over.layer === 'crime' && over.data, 'the Layers tab lays the crime map over the city', over);
await p.screenshot({ path: S + '/shots/sandbox-crime.png' });
await p.check('#overlays input[value="pollution"]');
check(await visible('pollkinds'), 'the pollution map offers air, water and garbage', null);
await p.check('#overlays input[value=""]');
await frame();
check(
  await p.evaluate(() => window.sc3k.cityLayer === '' && !window.sc3k.scene.dataWash),
  'None takes it away',
  null,
);

// ----- stepping the clock -----
const day0 = await p.evaluate(() => window.sc3k.sim.day);
await p.click('#steps button[data-step="day"]');
await p.waitForFunction((d) => window.sc3k.sim.day === d + 1, day0, { timeout: 20000 });
check(true, '+1 day runs one day', null);
await p.click('#steps button[data-step="month"]');
await p.waitForFunction(() => window.sc3k.sim.date.d === 1, null, { timeout: 60000 });
await frame();
const stepped = await p.evaluate(() => ({
  speed: window.sc3k.speed,
  date: window.sc3k.sim.date,
  enabled: [...document.querySelectorAll('#steps button')].every((b) => !b.disabled),
  pressed: document.querySelector('#clock button[aria-pressed=true]').dataset.speed,
}));
check(
  stepped.date.d === 1 && stepped.speed === 0 && stepped.pressed === '0',
  '+1 month runs to the first of the next month, and the clock stays paused',
  stepped,
);

// ----- the side panel hides and comes back -----
await p.click('#dockbtn');
check(!(await visible('dock')), 'the Panel button hides the side panel', null);
await p.click('#dockbtn');
check(await visible('dock'), 'and shows it again', null);

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
