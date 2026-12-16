// Laying roads, rail, power lines and zones the way the game does: one click starts a stretch, it
// follows the pointer with no button held, a second click lays it, and the right button or Esc
// gives it up.  At Retina scale with part-pixel pointer positions.
// usage: python3 serve.py, then node tests/place-mode.mjs [page] [output dir]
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
    const city = s.city;
    const t = document.getElementById('tip');
    const k = s.stroke;
    let zoned = 0;
    for (let y = 0; y < city.N; y++) {
      for (let x = 0; x < city.N; x++) {
        if (city.zoneAt(x, y)) {
          zoned++;
        }
      }
    }
    return {
      funds: city.funds,
      tip: t.style.display === 'none' ? '' : t.textContent,
      pieces: city.nets[0].length,
      zoned,
      trees: city.flora ? city.flora.length : -1,
      tool: s.tool,
      cam: [s.cam.x, s.cam.y],
      stroke: k ? { placing: k.placing, from: [k.x0, k.y0], to: [k.x1, k.y1] } : null,
      shown: s.preview ? s.preview.fills.reduce((n, f) => n + f.tiles.length, 0) : 0,
      status: document.getElementById('status').textContent.split('  -  ')[0],
    };
  });
const at = (x, y, fx = 0.5, fy = 0.5) =>
  p.evaluate(
    ([x, y, fx, fy]) => {
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y);
      const b = document.getElementById('view').getBoundingClientRect();
      return [
        q[0][0] + (q[2][0] - q[0][0]) * fx - s.cam.x + b.left + 0.25,
        q[0][1] + (q[2][1] - q[0][1]) * fy - s.cam.y + b.top + 0.25,
      ];
    },
    [x, y, fx, fy],
  );
const hover = async (x, y) => {
  const [ax, ay] = await at(x, y);
  await p.mouse.move(ax, ay);
  await frame();
};
const click = async (x, y, button = 'left') => {
  await hover(x, y);
  await p.mouse.down({ button });
  await p.mouse.up({ button });
  await frame();
};
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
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
  for (let y = 4; y < N - 24; y++) {
    for (let x = 4; x < N - 24; x++) {
      let ok = true;
      for (let j = 0; j < 18 && ok; j++) {
        for (let i = 0; i < 18 && ok; i++) {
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
const X = spot.x;
const Y = spot.y;
console.log('bare 18 x 18 patch at', X, Y);
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const [px, py] = s.scene.tileToScreen(x + 9, y + 9);
    s.cam.x = Math.round(px - 748);
    s.cam.y = Math.round(py - 470);
    s.dirty = true;
  },
  [X, Y],
);
await frame();
let i = await info();
const P0 = i.pieces;
const F0 = i.funds;

// a road with two clicks
await p.click('button[data-tool=road]');
await click(X + 2, Y + 4);
i = await info();
check(
  i.stroke &&
    i.stroke.placing &&
    same(i.stroke.from, [X + 2, Y + 4]) &&
    i.pieces === P0 &&
    i.funds === F0,
  'one click starts a road and lays nothing',
  i,
);
for (let k = 3; k <= 13; k++) {
  await hover(X + k, Y + 4);
}
i = await info();
check(
  i.stroke &&
    same(i.stroke.to, [X + 13, Y + 4]) &&
    i.shown === 12 &&
    i.tip === '12 tiles  $120' &&
    i.pieces === P0,
  'it follows the pointer with no button held, and shows the price',
  i,
);
await p.screenshot({ path: `${S}/shots/place-road.png` });
await click(X + 13, Y + 4);
i = await info();
check(
  !i.stroke &&
    i.pieces === P0 + 12 &&
    i.funds === F0 - 120 &&
    /for \$120$/.test(i.status) &&
    i.tool === 'road',
  'the second click lays it and pays for it',
  i,
);

// giving up
await click(X + 2, Y + 6);
await hover(X + 9, Y + 6);
await p.keyboard.press('Escape');
await frame();
i = await info();
check(
  !i.stroke && i.pieces === P0 + 12 && i.funds === F0 - 120 && i.tool === 'road' && i.shown === 1,
  'Esc gives up the stretch and keeps the tool',
  i,
);
await click(X + 2, Y + 6);
await hover(X + 9, Y + 6);
const c0 = (await info()).cam;
await p.mouse.down({ button: 'right' });
await p.mouse.move(700.5, 300.25);
await p.mouse.up({ button: 'right' });
await frame();
i = await info();
check(
  !i.stroke &&
    i.pieces === P0 + 12 &&
    i.tool === 'road' &&
    i.cam[0] === c0[0] &&
    i.cam[1] === c0[1],
  'the right button gives it up without moving the map',
  i,
);
await hover(X + 9, Y + 9);
{
  const [ax, ay] = await at(X + 9, Y + 9);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(ax - 30.5, ay - 12.5);
  await p.mouse.up({ button: 'right' });
  await frame();
  i = await info();
  check(
    i.cam[0] !== c0[0] && !i.stroke && i.pieces === P0 + 12,
    'with nothing started the right button still drags the map',
    i,
  );
}

// one tile, a slipping click, and the old drag
await click(X + 2, Y + 8);
await click(X + 2, Y + 8);
i = await info();
check(
  !i.stroke && i.pieces === P0 + 13 && i.funds === F0 - 130,
  'two clicks on one tile lay one piece',
  i,
);
{
  const [ax, ay] = await at(X + 2, Y + 10);
  await p.mouse.move(ax, ay);
  await p.mouse.down();
  await p.mouse.move(ax + 3.5, ay + 2.5);
  await p.mouse.up();
  await frame();
  i = await info();
  check(
    i.stroke && i.stroke.placing && i.pieces === P0 + 13,
    'a click that slips a few pixels still only starts the stretch',
    i,
  );
}
await hover(X + 6, Y + 10);
// the map moving under a still pointer
await p.mouse.wheel(64.5, 0);
await frame();
i = await info();
{
  const t = await p.evaluate(() => {
    const s = window.sc3k;
    return [s.stroke.x1, s.stroke.y1];
  });
  const [ax] = await at(t[0], t[1]);
  const [bx] = await at(X + 6, Y + 10);
  check(
    i.stroke && i.stroke.placing && same(i.stroke.from, [X + 2, Y + 10]) && Math.abs(ax - bx) > 30,
    'scrolling keeps the stretch and its end stays under the pointer',
    { i, ax, bx },
  );
}
await p.keyboard.press('ArrowRight');
await frame();
i = await info();
check(i.stroke && i.stroke.placing && i.pieces === P0 + 13, 'so do the arrow keys', i);
await click(X + 8, Y + 10);
i = await info();
check(
  !i.stroke && i.pieces === P0 + 13 + 7,
  'and the second click lays it from the first tile to the pointer',
  i,
);
{
  let [ax, ay] = await at(X + 2, Y + 12);
  await p.mouse.move(ax, ay);
  await p.mouse.down();
  for (let k = 3; k <= 7; k++) {
    [ax, ay] = await at(X + k, Y + 12);
    await p.mouse.move(ax, ay);
    await frame();
  }
  await p.mouse.up();
  await frame();
  i = await info();
  check(
    !i.stroke && i.pieces === P0 + 20 + 6,
    'holding the button and dragging still lays on release',
    i,
  );
}

// rail, power line and zone work the same way; trees do not
const P1 = i.pieces;
await p.click('button[data-tool=rail]');
await click(X + 10, Y + 6);
await hover(X + 10, Y + 9);
await click(X + 10, Y + 12);
i = await info();
check(!i.stroke && i.pieces > P1, 'rail with two clicks', i);
const P2 = i.pieces;
await p.click('button[data-tool=power]');
await click(X + 12, Y + 6);
await hover(X + 12, Y + 9);
await click(X + 12, Y + 12);
i = await info();
check(!i.stroke && i.pieces > P2, 'power line with two clicks', i);
const Z0 = i.zoned;
await p.click('button[data-tool=zone]');
await p.selectOption('#zonekind', '1');
await click(X + 14, Y + 6);
i = await info();
check(i.stroke && i.stroke.placing && i.zoned === Z0, 'one click starts a zone', i);
await hover(X + 15, Y + 8);
await hover(X + 16, Y + 9);
i = await info();
check(i.tip === '3 x 4  $120' && i.shown === 12, 'the rectangle follows the pointer', i);
await p.screenshot({ path: `${S}/shots/place-zone.png` });
await click(X + 16, Y + 9);
i = await info();
check(!i.stroke && i.zoned === Z0 + 12, 'the second click zones it', i);
await click(X + 14, Y + 11);
await p.click('button[data-tool=trees]');
i = await info();
check(!i.stroke && i.tool === 'trees', 'choosing another tool gives up the stretch', i);
const F1 = i.funds;
await click(X + 14, Y + 13);
i = await info();
check(!i.stroke && i.funds === F1 - 3, 'trees are still planted by one click', i);
await p.click('button[data-tool=road]');
await click(X + 2, Y + 15);
await p.keyboard.press('Escape');
await p.keyboard.press('Escape');
await frame();
i = await info();
check(i.tool === 'look' && !i.stroke, 'Esc twice puts the tool away', i);
check(errs.length === 0, 'no errors in the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
