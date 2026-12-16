// Laying roads and rail diagonally: moving the pointer off the line of the first tile turns the
// stretch into a staircase, and the pieces laid are the game's diagonal ones.  A power line turns a
// corner instead, as the game's does.  At Retina
// scale with part-pixel pointer positions.
// usage: python3 serve.py, then node tests/diagonal.mjs [page] [output dir]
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
    const v = s.preview;
    return {
      funds: city.funds,
      tip: t.style.display === 'none' ? '' : t.textContent,
      pieces: city.nets[0].length,
      tool: s.tool,
      stroke: k ? { placing: k.placing, from: [k.x0, k.y0], to: [k.x1, k.y1] } : null,
      tiles: v ? v.fills[0].tiles : [],
      red: v ? v.fills[1].tiles.length : 0,
      ghosts: v ? v.ghosts.map((g) => g.id.toString(16) + '/' + g.rot) : [],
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
const click = async (x, y) => {
  await hover(x, y);
  await p.mouse.down();
  await p.mouse.up();
  await frame();
};
const laid = (tiles) =>
  p.evaluate(
    (tiles) =>
      tiles.map(([x, y]) => {
        const q = window.sc3k.editor.pieceAt(x, y);
        return q ? q.id.toString(16) + '/' + (q.pos >>> 30) : '-';
      }),
    tiles,
  );
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
const stair = (t) =>
  t.length > 2 &&
  t.every((q, k) => !k || Math.abs(q[0] - t[k - 1][0]) + Math.abs(q[1] - t[k - 1][1]) === 1) &&
  t.every((q, k) => k < 2 || (q[0] !== t[k - 2][0] && q[1] !== t[k - 2][1]));
const count = (list, id) => list.filter((s) => s.startsWith(id + '/')).length;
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
      for (let j = 0; j < 20 && ok; j++) {
        for (let i = 0; i < 20 && ok; i++) {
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
console.log('bare 20 x 20 patch at', X, Y);
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const [px, py] = s.scene.tileToScreen(x + 10, y + 10);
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

// a road: straight while the pointer is near the line, a staircase once it is well off it
await p.click('button[data-tool=road]');
await click(X + 2, Y + 2);
await hover(X + 5, Y + 2);
await hover(X + 9, Y + 3);
i = await info();
check(
  i.tiles.length === 8 && i.tiles.every((q) => q[1] === Y + 2) && i.tip === '8 tiles  $80',
  'one tile off the line the stretch stays straight',
  i,
);
await hover(X + 6, Y + 5);
await hover(X + 8, Y + 8);
i = await info();
check(
  i.stroke &&
    same(i.stroke.to, [X + 8, Y + 8]) &&
    i.tiles.length === 13 &&
    stair(i.tiles) &&
    same(i.tiles[12], [X + 8, Y + 8]) &&
    i.tip === '13 tiles  $130' &&
    i.red === 0,
  'well off the line it becomes a staircase to the pointer, with the price',
  i,
);
check(
  count(i.ghosts, '23') >= 9 && i.pieces === P0,
  'the preview shows diagonal road pieces and nothing is laid yet',
  i,
);
await p.screenshot({ path: `${S}/shots/diagonal-preview.png` });
const roadTiles = i.tiles;
await click(X + 8, Y + 8);
i = await info();
let got = await laid(roadTiles);
check(
  !i.stroke &&
    i.pieces === P0 + 13 &&
    i.funds === F0 - 130 &&
    /laid on 13 tiles for \$130$/.test(i.status),
  'the second click lays 13 tiles for $130',
  i,
);
check(
  count(got, '23') >= 9 && got.every((s) => s !== '-'),
  'the pieces laid are diagonal road',
  got,
);
console.log('   road', got.join(' '));

// off the staircase the end snaps to the nearest step
await click(X + 2, Y + 10);
await hover(X + 5, Y + 13);
await hover(X + 7, Y + 17);
i = await info();
check(
  stair(i.tiles) && i.tiles.length === 13 && same(i.tiles[12], [X + 8, Y + 16]),
  'a pointer between two diagonals snaps to the nearer one',
  i,
);
await p.keyboard.press('Escape');
await frame();
i = await info();
check(!i.stroke && i.pieces === P0 + 13, 'Esc gives up a diagonal stretch', i);

// rail and power line
const P1 = i.pieces;
await p.click('button[data-tool=rail]');
await click(X + 11, Y + 2);
await hover(X + 14, Y + 4);
await hover(X + 17, Y + 7);
i = await info();
const railTiles = i.tiles;
check(
  stair(railTiles) && railTiles.length === 12 && count(i.ghosts, '32') >= 8,
  'rail previews as a staircase of diagonal rail pieces',
  i,
);
await click(X + 17, Y + 7);
i = await info();
got = await laid(railTiles);
check(!i.stroke && i.pieces === P1 + 12 && count(got, '32') >= 8, 'rail is laid diagonally', {
  i,
  got,
});
console.log('   rail', got.join(' '));
const P2 = i.pieces;
await p.click('button[data-tool=power]');
await click(X + 11, Y + 10);
// the game never runs a power line diagonally: along the longer side to the pointer's column, then
// one turn (SIMNTWRK.DLL 0x100054a0)
await hover(X + 17, Y + 12);
i = await info();
const ell = [];
for (let x = X + 11; x <= X + 17; x++) {
  ell.push([x, Y + 10]);
}
ell.push([X + 17, Y + 11], [X + 17, Y + 12]);
check(
  i.tiles.length === ell.length && ell.every((q, k) => same(q, i.tiles[k])),
  'a power line dragged off its line runs along the longer side, then turns once',
  i,
);
await hover(X + 14, Y + 13);
await hover(X + 16, Y + 15);
i = await info();
const powerTiles = i.tiles;
const bendAt = [X + 11, Y + 15];
check(
  !stair(powerTiles) &&
    powerTiles.length === 11 &&
    same(powerTiles[5], bendAt) &&
    powerTiles.slice(0, 6).every((q) => q[0] === X + 11) &&
    powerTiles.slice(5).every((q) => q[1] === Y + 15),
  'on an even drag it goes along y first and turns on the pointer row',
  i,
);
await click(X + 16, Y + 15);
i = await info();
got = await laid(powerTiles);
// wire 0x5c and its poles 0xe / 0xf on the two legs, the line's two ends (0x2734, 0x2735) and one
// corner piece where it turns
const plain = (q) => ['5c/', 'e/', 'f/', '2734/', '2735/'].some((pre) => q.startsWith(pre));
check(
  i.pieces === P2 + 11 &&
    got.filter((q) => !plain(q)).length === 1 &&
    !plain(got[5]) &&
    got.filter((q) => q.startsWith('e/') || q.startsWith('f/')).length >= 2,
  'it is laid as wire with poles and a single corner',
  { i, got },
);
console.log('   power', got.join(' '));

// a straight road turning diagonal gets the game's wide curve, and a road started from the curve
// takes it apart and joins it
await p.click('button[data-tool=road]');
await click(X + 2, Y + 12);
await click(X + 5, Y + 12);
await click(X + 5, Y + 12);
await hover(X + 7, Y + 14);
await click(X + 9, Y + 16);
await info();
const bend = [
  [X + 5, Y + 12],
  [X + 6, Y + 12],
  [X + 5, Y + 13],
  [X + 6, Y + 13],
];
got = await laid(bend);
check(
  got.join(' ') === '36bb/1 36ba/1 36bc/1 36bd/1',
  'a straight road turning diagonal gets a wide curve',
  got,
);
await p.mouse.move(40.5, 700.25);
await frame();
await p.screenshot({ path: `${S}/shots/diagonal-curve.png` });
await click(X + 6, Y + 13);
await hover(X + 4, Y + 15);
await hover(X + 3, Y + 16);
i = await info();
check(
  i.tiles.length === 7 && stair(i.tiles) && i.red === 0 && i.tip === '7 tiles  $50',
  'a diagonal started on the curve is offered, and only its new tiles are charged',
  i,
);
await click(X + 3, Y + 16);
got = await laid(bend);
check(
  !got.some((s) => /^36[bc]/.test(s)) &&
    got.every((s) => s !== '-') &&
    (await laid([[X + 5, Y + 14]]))[0] !== '-',
  'the curve is taken apart and its tiles stay road',
  got,
);
console.log('   bend', got.join(' '));
await p.mouse.move(40.5, 700.25);
await frame();
await p.screenshot({ path: `${S}/shots/diagonal-branch.png` });
i = await info();

// what is refused
const P3 = i.pieces;
const F3 = i.funds;
await p.click('button[data-tool=rail]');
await click(X + 8, Y + 3);
await hover(X + 6, Y + 5);
await hover(X + 3, Y + 8);
i = await info();
check(
  stair(i.tiles.concat([])) || i.red > 0,
  'a rail diagonal drawn across the road diagonal is shown',
  i,
);
const why = i.tip;
await click(X + 3, Y + 8);
i = await info();
check(
  i.pieces === P3 && i.funds === F3 && /^Nothing laid/.test(i.status),
  'and is refused, with the reason: ' + i.status,
  { i, why },
);
await p.keyboard.press('Escape');
await p.keyboard.press('Escape');
await frame();
await p.mouse.move(40.5, 700.25);
await frame();
await p.screenshot({ path: `${S}/shots/diagonal-laid.png` });
check(errs.length === 0, 'no errors in the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
