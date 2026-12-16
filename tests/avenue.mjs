// Avenues in the browser: two roads laid side by side with the Road tool become an avenue, as in the
// game (docs/systems/AVENUE-NOTES.md).  The preview of the second road already shows the avenue,
// the price is two roads', the picture matches a redraw from nothing in two rotations, a road from
// the side meets the avenue in a T, and undo takes it back.  At Retina scale with part-pixel pointer
// positions.
// usage: python3 serve.py, then node tests/avenue.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global cache, setScene */
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
// The page is opened with ?still, movement off: this test looks at still pictures.
const { b, p, errs } = await openBrowser({
  viewport: { width: 1496, height: 821 },
  deviceScaleFactor: 2,
});
await p.goto('http://localhost:8765/' + page_ + '?game&still&invented');
await p.waitForFunction(() => window.sc3k && window.sc3k.scene && window.sc3k.editor, null, {
  timeout: 120000,
});
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const info = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const t = document.getElementById('tip');
    const v = s.preview;
    return {
      funds: s.city.funds,
      tip: t.style.display === 'none' ? '' : t.textContent,
      pieces: s.city.nets[0].length,
      ghosts: v ? v.ghosts.map((g) => g.id.toString(16) + '/' + g.rot) : [],
      status: document.getElementById('status').textContent.split('  -  ')[0],
    };
  });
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
const hover = async (x, y) => {
  const [ax, ay] = await at(x, y);
  await p.mouse.move(ax, ay);
  await frame();
};
const click = async (x, y) => {
  await hover(x, y);
  await p.mouse.down();
  await p.mouse.up();
  await frame();
};
// the pieces on a row of tiles, as "id/turn" (- for none)
const row = (x0, x1, y) =>
  p.evaluate(
    ([x0, x1, y]) => {
      const out = [];
      for (let x = x0; x <= x1; x++) {
        const q = window.sc3k.editor.pieceAt(x, y);
        out.push(q ? q.id.toString(16) + '/' + (q.pos >>> 30) : '-');
      }
      return out.join(' ');
    },
    [x0, x1, y],
  );
const redraw = () =>
  p.evaluate(async () => {
    const c = document.getElementById('view');
    const g = c.getContext('2d');
    const grab = () => g.getImageData(0, 0, c.width, c.height).data;
    const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    document.getElementById('tip').style.display = 'none';
    window.sc3k.preview = null;
    window.sc3k.dirty = true;
    await new Promise((r) => setTimeout(r, 300));
    await two();
    const a = grab();
    window.sc3k.scenes.clear();
    setScene();
    cache.img = null;
    await two();
    const f = grab();
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== f[i] || a[i + 1] !== f[i + 1] || a[i + 2] !== f[i + 2]) {
        diff++;
      }
    }
    return diff;
  });
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};

// a bare level patch near the middle of the map
const spot = await p.evaluate(() => {
  const s = window.sc3k;
  const editor = s.editor;
  const N = editor.N;
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    !s.city.floraAt(x, y) &&
    !s.city.zoneAt(x, y) &&
    new Set(editor.corners(x, y)).size === 1;
  let best = null;
  for (let y = 4; y < N - 12; y++) {
    for (let x = 4; x < N - 16; x++) {
      let ok = true;
      for (let j = 0; j < 8 && ok; j++) {
        for (let i = 0; i < 14 && ok; i++) {
          ok = free(x + i, y + j);
        }
      }
      if (ok) {
        const d = Math.hypot(x - N / 2, y - N / 2);
        if (!best || d < best.d) {
          best = { x, y, d };
        }
      }
    }
  }
  return best;
});
const X = spot.x + 1;
const Y = spot.y + 1;
console.log('bare patch at', spot.x, spot.y);
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const [px, py] = s.scene.tileToScreen(x + 6, y + 3);
    s.cam.x = Math.round(px - 748);
    s.cam.y = Math.round(py - 410);
    s.dirty = true;
  },
  [X, Y],
);
await frame();
let i = await info();
const P0 = i.pieces;
const F0 = i.funds;

await p.click('button[data-tool=road]');
await click(X, Y);
await click(X + 9, Y);
i = await info();
check(i.pieces === P0 + 10 && i.funds === F0 - 100, 'the first road: 10 tiles for $100', i);
await click(X, Y + 1);
await hover(X + 9, Y + 1);
i = await info();
check(
  i.tip === '10 tiles  $100' && i.ghosts.filter((g) => g.startsWith('2bc4/')).length >= 16,
  "the second road beside it is offered at a road's price, and the preview shows the avenue",
  i,
);
await click(X + 9, Y + 1);
i = await info();
const near = await row(X, X + 9, Y);
const far = await row(X, X + 9, Y + 1);
check(i.pieces === P0 + 20 && i.funds === F0 - 200, 'the second road: 10 tiles for $100', i);
const halves = (n, rot) =>
  Array(n)
    .fill('2bc4/' + rot)
    .join(' ');
check(
  near === '2bc3/3 ' + halves(8, 2) + ' 2bc3/0' && far === '2bc3/2 ' + halves(8, 0) + ' 2bc3/1',
  'the two roads are an avenue, closed by a corner at each end',
  { near, far },
);
await p.mouse.move(40.5, 700.25);
await frame();
await p.screenshot({ path: `${S}/shots/avenue.png` });
check((await redraw()) === 0, 'the picture matches a redraw from nothing');
await p.keyboard.press('e');
await frame();
check((await redraw()) === 0, 'and again with the view turned a quarter');
await p.keyboard.press('q');
await frame();

// a road from the side
await click(X + 4, Y + 5);
await click(X + 4, Y + 2);
const side = await row(X + 3, X + 5, Y + 1);
check(side === '2bc4/0 27/3 2bc4/0', 'a road from the side meets the avenue in a T', side);
await p.mouse.move(40.5, 700.25);
await frame();
await p.screenshot({ path: `${S}/shots/avenue-side-road.png` });
check((await redraw()) === 0, 'the picture with the side road matches a redraw from nothing');

// undo, three times
for (let k = 0; k < 3; k++) {
  await p.keyboard.press('Control+z');
  await frame();
}
i = await info();
check(i.pieces === P0 && i.funds === F0, 'undo takes the roads back', i);
check(errs.length === 0, 'no errors in the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
