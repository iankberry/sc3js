// Stronger drag test: many drags with part-pixel pointer positions around the middle of the map.
// After each move the canvas must (a) show no background and (b) match a from-scratch redraw at the
// same camera position exactly.
// usage: python3 serve.py  then  node tests/drag-redraw.mjs [page] [tag] [output dir]
// [dpr=2]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global cache */
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', tag = 'drag', S = OUT, dpr = '2'] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
// The page is opened with ?still, movement off: this test looks at still pictures.
const { b, p, errs } = await openBrowser({
  viewport: { width: 1496, height: 821 },
  deviceScaleFactor: +dpr,
});
await p.goto('http://localhost:8765/' + page_ + '?game&still&invented');
await p.waitForFunction(() => window.sc3k && window.sc3k.scene, null, { timeout: 120000 });
const centre = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const [x, y] = s.scene.tileToScreen(s.city.N / 2, s.city.N / 2);
    s.cam.x = Math.round(x - 748);
    s.cam.y = Math.round(y - 410);
    s.dirty = true;
  });
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const check = () =>
  p.evaluate(async () => {
    const c = document.getElementById('view');
    const g = c.getContext('2d');
    const grab = () => g.getImageData(0, 0, c.width, c.height).data;
    const a = grab();
    let bg = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] === 82 && a[i + 1] === 89 && a[i + 2] === 107) {
        bg++;
      }
    }
    cache.img = null;
    window.sc3k.dirty = true;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const f = grab();
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== f[i] || a[i + 1] !== f[i + 1] || a[i + 2] !== f[i + 2]) {
        diff++;
      }
    }
    return {
      bg,
      diff,
      camWhole: Number.isInteger(window.sc3k.cam.x) && Number.isInteger(window.sc3k.cam.y),
    };
  });
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let moves = 0;
let blank = 0;
let mismatch = 0;
let frac = 0;
let worstBg = 0;
for (const zoom of [2, 3, 4]) {
  await p.evaluate((z) => {
    while (window.sc3k.zoom < z) {
      document.getElementById('zin').click();
    }
    while (window.sc3k.zoom > z) {
      document.getElementById('zout').click();
    }
  }, zoom);
  for (let d = 0; d < 6; d++) {
    await centre();
    await frame();
    let x = 700 + rnd() * 100;
    let y = 380 + rnd() * 60;
    await p.mouse.move(x, y);
    await p.mouse.down();
    for (let k = 0; k < 8; k++) {
      x += (rnd() - 0.5) * 240;
      y += (rnd() - 0.5) * 160;
      x = Math.round(x * 4) / 4;
      y = Math.round(y * 4) / 4; // quarter-pixel steps, as a Retina trackpad gives
      await p.mouse.move(x, y);
      await frame();
      const r = await check();
      moves++;
      if (r.bg) {
        blank++;
        worstBg = Math.max(worstBg, r.bg);
      }
      if (r.diff) {
        mismatch++;
      }
      if (!r.camWhole) {
        frac++;
      }
    }
    await p.mouse.up();
  }
}
await centre();
await frame();
await p.screenshot({ path: `${S}/shots/${tag}-final.png` });
console.log(
  JSON.stringify({
    page: page_,
    dpr: +dpr,
    moves,
    movesShowingBackground: blank,
    worstBackgroundPixels: worstBg,
    movesNotMatchingFreshRedraw: mismatch,
    movesWithFractionalCamera: frac,
    errors: errs,
  }),
);
await b.close();
