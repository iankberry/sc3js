// Power plants blowing up in the browser, at Retina scale, with what moves switched on.  Farmsville
// is opened, its coal plant marked as overworked far beyond what any plant lasts, and the clock run
// at the fastest speed: at the month it explodes, the view goes to it, the status line says so, its
// explosion is drawn and gone again after three seconds, it throws three pieces, and it is left
// as rubble.  Then Moscow's nuclear plant the same way: it melts down, the mushroom cloud is drawn
// and gone after two seconds, it throws pieces, and the land round it is radioactive.  (The explosion's sound is checked in
// checks/checkradiation.mjs.)
// usage: python3 serve.py, then node tests/blasts.mjs [page] [output dir]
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
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const open = async (name) => {
  await p.selectOption('#city', { label: name });
  await p.waitForFunction(
    (word) =>
      window.sc3k.name.includes(word) &&
      window.sc3k.sim &&
      window.sc3k.sim.city === window.sc3k.city &&
      window.sc3k.motion &&
      window.sc3k.motion.city === window.sc3k.city,
    name,
    { timeout: 120000 },
  );
  await p.evaluate(() => changeView(3, 0));
};
// how many pictures of explosions are put in the view (motion/paint.js placeBlasts), not
// counting the pieces they throw
const drawn = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const m = s.motion;
    const zoom = s.scene.zoom;
    const own = new Set();
    for (let f = 0; f < 13; f++) {
      own.add(m.blast(zoom, f));
      own.add(m.mushroom(zoom, f));
    }
    own.delete(null);
    const got = [];
    m.placeBlasts(s.sim, zoom, (sprite) => got.push(sprite));
    return got.filter((sprite) => own.has(sprite)).length;
  });
// the pieces the latest blast has thrown that are still about (motion/blast-pieces.js)
const pieces = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const mark =
      s.motion.blastSeen && s.motion.blastSeen.get(s.sim.blasts[s.sim.blasts.length - 1]);
    return mark && mark.pieces ? mark.pieces.filter((x) => !x.gone).length : 0;
  });
// marks the plant of family `fam` as overworked for good and runs the clock at the fastest speed until it has broken down
const blowUp = async (fam) => {
  const plant = await p.evaluate((f) => {
    const s = window.sc3k;
    const b = s.city.buildings.find((x) => x.fam === f && (x.st & 255) === 1);
    s.city.setProp(b, 0x2351faf8, 9999);
    s.sim.overworkedPlant = () => true;
    window.blastPlant = b;
    return { x: b.x, y: b.y, w: b.w, d: b.d };
  }, fam);
  await p.click('#clock button[data-speed="4"]');
  await p.waitForFunction(() => (window.blastPlant.st & 255) === 8, null, { timeout: 30000 });
  await p.click('#clock button[data-speed="0"]');
  return plant;
};
const where = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const b = window.blastPlant;
    const c = document.getElementById('view');
    const q = s.scene.tileToScreen(b.x + b.w / 2, b.y + b.d / 2);
    return {
      off: [q[0] - s.cam.x - c.width / 2, q[1] - s.cam.y - c.height / 2],
      status: document.getElementById('status').textContent,
      blasts: s.sim.blasts.length,
    };
  });

// ----- an explosion -----
await open('Farmsville');
await blowUp(12111);
await p.waitForTimeout(300);
const coal = await where();
check(coal.blasts === 1, 'the sim keeps the explosion', coal);
check(/A power plant exploded/.test(coal.status), 'the status line says so', coal.status);
check(Math.abs(coal.off[0]) < 200 && Math.abs(coal.off[1]) < 200, 'the view goes to it', coal.off);
const fire = await drawn();
check(fire === 1, 'its explosion is drawn', fire);
await p.screenshot({ path: S + '/shots/explosion.png' });
await p.waitForTimeout(400);
const thrown = await pieces();
check(thrown === 3, 'it throws three pieces', thrown);
await p.screenshot({ path: S + '/shots/explosion-pieces.png' });
await p.waitForTimeout(3200);
const after = await drawn();
check(after === 0, 'and is gone after three seconds', after);
await p.screenshot({ path: S + '/shots/explosion-after.png' });

// ----- a meltdown -----
await open('Moscow, Russia');
await blowUp(12115);
await p.waitForTimeout(700);
const nuke = await where();
check(/melted down/.test(nuke.status), 'the status line says a plant melted down', nuke.status);
const cloud = await drawn();
check(
  cloud === 1,
  'its mushroom cloud is drawn',
  await p.evaluate(() => {
    const s = window.sc3k;
    const m = s.motion;
    const mark = m.blastSeen && m.blastSeen.get(s.sim.blasts[s.sim.blasts.length - 1]);
    return {
      zoom: s.scene.zoom,
      t: mark && m.time - mark.t,
      n: s.sim.blasts.length,
      melt: s.sim.blasts.map((x) => x.meltdown),
    };
  }),
);
await p.screenshot({ path: S + '/shots/meltdown.png' });
const flung = await pieces();
check(flung > 0 && flung <= 12, 'it throws pieces', flung);
// the signs come when the streets are next looked over, which is up to two seconds after the
// picture is made again (app/clock.js): waited for, since how long ago the last look was depends
// on how fast the machine is
const hot = await p
  .waitForFunction(
    () => {
      const s = window.sc3k;
      const b = window.blastPlant;
      return s.sim.radioactive(b.x, b.y) && s.motion.signs.length > 0;
    },
    null,
    { timeout: 4000 },
  )
  .then(
    () => true,
    () => false,
  );
const hotNow = await p.evaluate(() => {
  const s = window.sc3k;
  const b = window.blastPlant;
  return [s.sim.radioactive(b.x, b.y), s.motion.signs.length];
});
check(hot, 'the land round it is radioactive and signed', hotNow);
await p.waitForTimeout(1600);
const gone = await drawn();
check(gone === 0, 'and the cloud is gone after two seconds', gone);

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'blasts: ok');
process.exit(fails ? 1 : 0);
