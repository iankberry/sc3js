// Tornadoes and whirlpools in the browser, at Retina scale, with what moves switched on.  Farmsville
// is opened and left paused.  Tornado in the "Start a disaster" menu starts one: the view goes
// where it will be at once, and at the next tick, paused as the game is, it touches down, a red
// line says so, the speed buttons go grey and the date stands still, and the status line has the
// game's "TORNADO!!!" headline.  Its funnel is drawn.  When it has gone the clock is the player's
// again, and runs when set running.  Whirlpool in it does the same on the water, with the game's
// whirlpool headline, and the swirl is drawn.  A tornado that comes by itself has its warnings in
// the status line first, while the clock runs.
// usage: python3 serve.py, then node tests/storms.mjs [page] [output dir]
/* global changeView, centreOn, flying */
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
    const storm = s.sim.tornadoes[0] || s.sim.whirlpools[0];
    const q = storm && s.scene.tileToScreen(storm.x, storm.y);
    return {
      alarm: alarm.hidden ? '' : alarm.textContent,
      held: document.getElementById('clock').classList.contains('held'),
      disabled: [...document.querySelectorAll('#clock button')].every((button) => button.disabled),
      day: s.sim.day,
      tornadoes: s.sim.tornadoes.length,
      whirlpools: s.sim.whirlpools.length,
      stage: storm ? storm.stage : null,
      off: q ? [q[0] - s.cam.x - c.width / 2, q[1] - s.cam.y - c.height / 2] : null,
      status: document.getElementById('status').textContent,
    };
  });
// how many pictures of the storms are put in the view (motion/paint.js placeStorms)
const drawn = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const got = [];
    s.motion.placeStorms(s.sim, s.scene.zoom, (sprite) => got.push(sprite));
    return got.length;
  });

// ----- a tornado, with the clock paused -----
const before = await shown();
await p.click('#tab-events');
await p.selectOption('#disasterpick', 'tornado');
await frame();
const picked = await shown();
check(
  picked.off && Math.abs(picked.off[0]) < 80 && Math.abs(picked.off[1]) < 160,
  'the view goes where it will touch down as it is picked',
  picked.off,
);
await p.waitForFunction(() => window.sc3k.sim.tornadoes.some((t) => t.shown), null, {
  timeout: 10000,
});
await frame();
const down = await shown();
check(
  /Tornado!\s+1 tornado touching down/.test(down.alarm),
  'a red line says a tornado is down, though the game is paused',
  down,
);
check(down.held && down.disabled, 'the speed buttons are grey while it is out', down);
check(/In the news: TORNADO!!!/.test(down.status), 'the status line has the headline', down.status);
check(
  down.off && Math.abs(down.off[0]) < 80 && Math.abs(down.off[1]) < 160,
  'the view is on it',
  down.off,
);
await p.waitForTimeout(600);
const funnel = await drawn();
check(funnel >= 1, 'its funnel is drawn', funnel);
await p.screenshot({ path: S + '/shots/tornado.png' });
await p.waitForTimeout(1200);
const later = await shown();
check(later.day === down.day && down.day === before.day, 'no day passes while it is out', [
  before.day,
  down.day,
  later.day,
]);
await p.waitForFunction(() => window.sc3k.sim.tornadoes.length === 0, null, { timeout: 60000 });
await p.waitForTimeout(800);
const gone = await shown();
check(!gone.alarm && !gone.held && !gone.disabled, 'with it gone the clock is free', gone);
await p.click('#clock button[data-speed="2"]');
await p.waitForFunction((day) => window.sc3k.sim.day > day, gone.day, { timeout: 20000 });
check(true, 'the clock runs when set running');

// ----- a whirlpool -----
await p.click('#tab-events');
await p.selectOption('#disasterpick', 'whirlpool');
await p.waitForFunction(() => window.sc3k.sim.whirlpools.some((w) => w.shown), null, {
  timeout: 10000,
});
await frame();
const open = await shown();
check(/Whirlpool off the coast/.test(open.alarm), 'a red line says a whirlpool is out', open);
check(open.held && open.disabled, 'the speed buttons are grey while it is out', open);
check(/In the news: .*Whirlpool/i.test(open.status), 'the status line has a headline', open.status);
await p.waitForTimeout(1500);
const swirl = await drawn();
check(swirl >= 1, 'its swirl is drawn', swirl);
await p.screenshot({ path: S + '/shots/whirlpool.png' });
// to its end
await p.evaluate(() => {
  window.sc3k.sim.whirlpools[0].lasts = 0;
});
await p.waitForFunction(() => window.sc3k.sim.whirlpools.length === 0, null, { timeout: 20000 });
await p.waitForTimeout(800);
const calm = await shown();
check(!calm.alarm && !calm.held, 'with it gone the clock is free', calm);

// ----- a plague of locusts, with the clock paused -----
await p.click('#clock button[data-speed="0"]');
await p.click('#tab-events');
await p.selectOption('#disasterpick', 'locusts');
await p.waitForFunction(() => window.sc3k.sim.plagues.some((plague) => plague.shown), null, {
  timeout: 10000,
});
await frame();
const swarming = await shown();
check(
  /Locusts!\s+3 swarms over the city/.test(swarming.alarm),
  'a red line says the swarms are over the city, though the game is paused',
  swarming,
);
check(
  swarming.held && swarming.disabled,
  'the speed buttons are grey while they are out',
  swarming,
);
check(/In the news:/.test(swarming.status), 'the status line has a headline', swarming.status);
// the view went to the first swarm, high up as it is drawn: it is in sight
await frame();
const firstSeen = await p.evaluate(() => {
  const s = window.sc3k;
  const art = new Set();
  for (let f = 0; f < 6; f++) {
    art.add(s.motion.swarmArt(s.scene.zoom, f));
  }
  const w = s.cam.x + document.getElementById('view').clientWidth;
  const h = s.cam.y + document.getElementById('view').clientHeight;
  const drawn = s.motion.movers(s.scene, s.cam.x, s.cam.y, w, h).filter((m) => art.has(m.sprite));
  return { inSight: s.sim.plagues[0].swarms[0].inSight, drawn: drawn.length };
});
check(
  firstSeen.inSight === true && firstSeen.drawn >= 1,
  'the view goes to the first swarm as it comes',
  firstSeen,
);
// single locusts fly up across the view as they come
const flyby = await p.evaluate(() => flying());
check(flyby, 'single locusts fly past the view', flyby);
await p.screenshot({ path: S + '/shots/locusts-come.png' });
// the swarms fly in from the edge to the fields: wait until one is in the view
await p.evaluate(() => {
  const s = window.sc3k;
  const swarm = s.sim.plagues[0].swarms[0];
  swarm.x = swarm.px = swarm.fields[0].x;
  swarm.y = swarm.py = swarm.fields[0].y;
  centreOn(swarm.x + 3, swarm.y + 3);
});
await p.waitForTimeout(800);
const swarmsDrawn = await p.evaluate(() => {
  const s = window.sc3k;
  const art = new Set();
  for (let f = 0; f < 6; f++) {
    art.add(s.motion.swarmArt(s.scene.zoom, f));
  }
  return s.motion
    .movers(s.scene, s.cam.x, s.cam.y, s.cam.x + 2000, s.cam.y + 2000)
    .filter((m) => art.has(m.sprite)).length;
});
check(swarmsDrawn >= 1, 'a swarm is drawn', swarmsDrawn);
await p.waitForFunction(() => window.sc3k.sim.eatenFields > 0, null, { timeout: 20000 });
check(true, 'a swarm eats a crop field');
await p.screenshot({ path: S + '/shots/locusts.png' });
// a crop duster, sent with its tool to the middle of the view
await p.click('button[data-tool="duster"]');
const viewBox = await p.locator('#view').boundingBox();
await p.mouse.click(viewBox.x + viewBox.width / 2, viewBox.y + viewBox.height / 2 + 120);
const sent = await p.evaluate(() => ({
  dusters: window.sc3k.sim.dusters.length,
  status: document.getElementById('status').textContent,
}));
check(
  sent.dusters === 1 && /Crop duster sent/.test(sent.status),
  'the Crop duster tool sends a plane',
  sent,
);
// it comes in from the map's edge: here it is put close to its tile
await p.evaluate(() => {
  const d = window.sc3k.sim.dusters[0];
  d.x = d.px = d.to.x - 2 * d.dx;
  d.y = d.py = d.to.y - 2 * d.dy;
});
await p.waitForFunction(() => window.sc3k.sim.sprayed.length > 0, null, { timeout: 20000 });
check(true, 'the crop duster sprays');
await p.screenshot({ path: S + '/shots/duster.png' });
// to its end
await p.evaluate(() => {
  for (const swarm of window.sc3k.sim.plagues[0].swarms) {
    swarm.stage = 'fade';
    swarm.ticks = 0;
  }
});
await p.waitForFunction(() => window.sc3k.sim.plagues.length === 0, null, { timeout: 30000 });
await p.waitForTimeout(800);
const eaten = await shown();
check(!eaten.alarm && !eaten.held, 'with them gone the clock is free', eaten);
await p.click('#clock button[data-speed="2"]');

// ----- a toxic cloud, with the clock paused -----
await p.click('#clock button[data-speed="0"]');
await p.click('#tab-events');
await p.selectOption('#disasterpick', 'toxic');
await p.waitForFunction(() => window.sc3k.sim.toxics.some((toxic) => toxic.shown), null, {
  timeout: 10000,
});
await frame();
const fuming = await shown();
check(
  /Toxic cloud!\s+\d clouds? over the city/.test(fuming.alarm),
  'a red line says a toxic cloud is out, though the game is paused',
  fuming,
);
check(fuming.held && fuming.disabled, 'the speed buttons are grey while it is out', fuming);
check(
  /In the news: TOXIC CLOUD/.test(fuming.status),
  'the status line has the headline',
  fuming.status,
);
const cloudsDrawn = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const art = new Set();
    for (let f = 0; f < 5; f++) {
      art.add(s.motion.toxicArt(s.scene.zoom, f));
    }
    const rain = s.motion.toxicRain(s.scene.zoom);
    const list = s.motion.movers(
      s.scene,
      s.cam.x - 1000,
      s.cam.y - 1000,
      s.cam.x + 3000,
      s.cam.y + 3000,
    );
    return {
      clouds: list.filter((m) => art.has(m.sprite)).length,
      rain: list.filter((m) => m.sprite === rain).length,
    };
  });
await p.waitForTimeout(600);
const dry = await cloudsDrawn();
check(dry.clouds >= 1, 'its clouds are drawn', dry);
await p.waitForFunction(() => window.sc3k.sim.toxics[0].raining, null, { timeout: 20000 });
await p.waitForTimeout(400);
const wet = await cloudsDrawn();
check(wet.rain >= 1, 'its rain is drawn', wet);
await p.waitForFunction(() => window.sc3k.sim.toxicWrecked > 0, null, { timeout: 20000 });
check(true, 'its rain destroys a building');
await p.screenshot({ path: S + '/shots/toxic.png' });
// to its end
await p.evaluate(() => {
  window.sc3k.sim.toxics[0].lasts = 0;
});
await p.waitForFunction(() => window.sc3k.sim.toxics.length === 0, null, { timeout: 30000 });
await p.waitForTimeout(800);
const cleared = await shown();
check(!cleared.alarm && !cleared.held, 'with it gone the clock is free', cleared);
await p.click('#clock button[data-speed="2"]');

// ----- a UFO from the menu, with the clock paused -----
await p.click('#clock button[data-speed="0"]');
await p.click('#tab-events');
await p.selectOption('#disasterpick', 'ufo');
await p.waitForFunction(() => window.sc3k.sim.ufos.some((ufo) => ufo.shown), null, {
  timeout: 10000,
});
await frame();
await p.waitForTimeout(400);
const visited = await shown();
check(
  /UFO!\s+1 saucer over the city/.test(visited.alarm),
  'a red line says a UFO is out, though the game is paused',
  visited,
);
check(visited.held && visited.disabled, 'the speed buttons are grey while it is out', visited);
const saucerDrawn = await p.evaluate(() => {
  const s = window.sc3k;
  const art = new Set();
  for (let f = 0; f < 5; f++) {
    art.add(s.motion.saucerArt(s.scene.zoom, f));
  }
  const list = s.motion.movers(
    s.scene,
    s.cam.x - 1000,
    s.cam.y - 1000,
    s.cam.x + 3000,
    s.cam.y + 3000,
  );
  return list.filter((m) => art.has(m.sprite)).length;
});
check(saucerDrawn === 1, 'its saucer is drawn', saucerDrawn);
await p.screenshot({ path: S + '/shots/ufo.png' });
// to its end: the game gives up on the saucers 600 ticks after they came
await p.evaluate(() => {
  window.sc3k.sim.ufos[0].ticks = 10000;
});
await p.waitForFunction(() => window.sc3k.sim.ufos.length === 0, null, { timeout: 10000 });
await p.waitForTimeout(800);
const left = await shown();
check(!left.alarm && !left.held, 'with it gone the clock is free', left);
check(
  /In the news:|The UFO is gone/.test(left.status),
  'the status line says it went',
  left.status,
);
await p.click('#clock button[data-speed="2"]');

// ----- space junk from the menu, with the clock paused -----
await p.click('#clock button[data-speed="0"]');
await p.click('#tab-events');
await p.selectOption('#disasterpick', 'junk');
await p.waitForFunction(() => window.sc3k.sim.junks.some((junk) => junk.shown), null, {
  timeout: 10000,
});
await p.waitForTimeout(400);
const pelted = await shown();
check(
  /Space junk!/.test(pelted.alarm),
  'a red line says space junk is falling, though the game is paused',
  pelted,
);
check(pelted.held && pelted.disabled, 'the speed buttons are grey while it falls', pelted);
await p.waitForFunction(() => window.sc3k.sim.junkPieces >= 2, null, { timeout: 20000 });
check(true, 'its pieces come down');
const pieceDrawn = await p.evaluate(() => {
  const s = window.sc3k;
  const junk = s.sim.junks[0];
  return junk.pieces.length + junk.flashes.length + junk.scorches.length;
});
check(pieceDrawn > 0, 'a piece, a flash or a scorch mark is out', pieceDrawn);
await p.screenshot({ path: S + '/shots/junk.png' });
// to its end
await p.evaluate(() => {
  window.sc3k.sim.junks[0].ticks = 10000;
});
await p.waitForFunction(() => window.sc3k.sim.junks.length === 0, null, { timeout: 30000 });
await p.waitForTimeout(800);
const junkDown = await shown();
check(!junkDown.alarm && !junkDown.held, 'with it down the clock is free', junkDown);
check(
  /In the news:|The space junk is down/.test(junkDown.status),
  'the status line says it is down',
  junkDown.status,
);
await p.click('#clock button[data-speed="2"]');

// ----- warnings -----
await p.evaluate(() => {
  const s = window.sc3k.sim;
  document.getElementById('status').textContent = '';
  s.tornadoSettings.warn = [0, 1, 1, 1, 1];
  s.startTornado(true);
});
await p.waitForFunction(
  () => /In the news:/.test(document.getElementById('status').textContent),
  null,
  {
    timeout: 10000,
  },
);
const warned = await shown();
check(
  warned.tornadoes === 1 && !warned.held && typeof warned.stage === 'number',
  'a tornado that comes by itself is heralded in the news while the clock runs',
  warned,
);
await p.waitForFunction(() => window.sc3k.sim.tornadoes.some((t) => t.shown), null, {
  timeout: 20000,
});
check(true, 'and touches down after its warnings');

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'storms: all ok');
process.exit(fails ? 1 : 0);
