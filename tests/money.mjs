// Money in the browser, at Retina scale with part-pixel pointer positions: prices by the pointer,
// funds on screen, refusal when the city cannot pay, free building, undo, save and reopen.  usage:
// python3 serve.py, then node tests/money.mjs [page] [output dir]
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
  acceptDownloads: true,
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
    return {
      funds: city.funds,
      shown: document.getElementById('funds').textContent,
      tip: t.style.display === 'none' ? '' : t.textContent,
      red: t.className === 'no',
      buildings: city.buildings.length,
      pieces: city.nets[0].length,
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
const dragTiles = async (x0, y0, x1, y1) => {
  await hover(x0, y0);
  await p.mouse.down();
  const n = 6;
  for (let i = 1; i <= n; i++) {
    await hover(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n));
  }
};
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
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
const F0 = i.funds;
check(F0 === 45724 && i.shown === '$45,724', 'Farmsville opens with the funds in its file', i);
await p.click('button[data-tool=road]');
await hover(X + 2, Y + 4);
i = await info();
check(i.tip === '$10' && !i.red, 'road over one tile shows $10', i);
await dragTiles(X + 2, Y + 4, X + 13, Y + 4);
i = await info();
check(i.tip === '12 tiles  $120', 'dragging 12 tiles of road shows $120', i);
await p.screenshot({ path: `${S}/shots/money-road.png` });
await p.mouse.up();
await frame();
i = await info();
check(
  i.funds === F0 - 120 && i.shown === '$45,604' && /for \$120$/.test(i.status),
  'laying it takes $120',
  i,
);
await dragTiles(X + 6, Y + 1, X + 6, Y + 8);
i = await info();
check(i.tip === '8 tiles  $70', 'a road across it charges for 7 new tiles', i);
await p.mouse.up();
await frame();
await p.click('button[data-tool=rail]');
await dragTiles(X + 2, Y + 7, X + 9, Y + 7);
i = await info();
check(i.tip === '8 tiles  $80', 'rail $10 a tile, the crossing included', i);
await p.mouse.up();
await p.click('button[data-tool=power]');
await dragTiles(X + 9, Y + 1, X + 9, Y + 6);
i = await info();
check(i.tip === '6 tiles  $30', 'power line $5 a tile', i);
await p.mouse.up();
await frame();
i = await info();
check(i.funds === F0 - 120 - 70 - 80 - 30, 'funds after the networks', i);
await p.click('button[data-tool=zone]');
for (const [code, each] of [
  [1, 10],
  [2, 20],
  [3, 50],
  [6, 20],
  [11, 50],
  [17, 50],
  [15, 250],
  [14, 500],
]) {
  await p.selectOption('#zonekind', String(code));
  await dragTiles(X + 2, Y + 9, X + 4, Y + 10);
  i = await info();
  check(
    i.tip === '3 x 2  $' + (6 * each).toLocaleString('en-US'),
    'zone ' + code + ' is $' + each + ' a tile',
    i,
  );
  await p.keyboard.press('Escape');
  await p.mouse.up();
  await p.click('button[data-tool=zone]');
}
await p.selectOption('#zonekind', '3');
await dragTiles(X + 2, Y + 9, X + 5, Y + 12);
await p.mouse.up();
await frame();
i = await info();
const F1 = F0 - 300 - 800;
check(
  i.funds === F1 && /16 tiles zoned for \$800/.test(i.status),
  '16 tiles of dense residential take $800',
  i,
);
await p.selectOption('#zonekind', '0');
await dragTiles(X + 2, Y + 9, X + 3, Y + 9);
i = await info();
check(i.tip === '2 x 1  $4', 'removing a zone is $2 a tile', i);
await p.keyboard.press('Escape');
await p.mouse.up();
await p.click('button[data-tool=trees]');
await dragTiles(X + 11, Y + 6, X + 13, Y + 8);
i = await info();
check(i.tip === '3 x 3  $27', 'trees $3 a tile', i);
await p.mouse.up();
await frame();
i = await info();
check(i.funds === F1 - 27, 'funds after trees', i);
await p.click('button[data-tool=building]');
await p.fill('#psearch', 'police');
await frame();
const row = await p.evaluate(() =>
  [...document.querySelectorAll('#plist .row')].filter((r) => !r.hidden).map((r) => r.textContent),
);
check(row.length === 1 && /\$500$/.test(row[0]), 'the list shows the police station at $500', row);
await p.click('#plist .row:not([hidden])');
await hover(X + 12, Y + 11);
i = await info();
check(i.tip === 'Police Station  $500' && !i.red, 'police station by the pointer', i);
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
const F2 = F1 - 27 - 500;
check(
  i.funds === F2 &&
    i.shown === '$' + F2.toLocaleString('en-US') &&
    /Police Station built for \$500/.test(i.status),
  'building it takes $500',
  i,
);
// not City Hall: it is a reward, which a city that has one may not build
await p.fill('#psearch', "bleak's abode");
await frame();
await p.click('#plist .row:not([hidden])');
await hover(X + 8, Y + 12);
i = await info();
check(/^Bleak's Abode {2}free$/.test(i.tip), 'a building with no price says free', i);
await p.fill('#psearch', 'fusion');
await frame();
await p.click('#plist .row:not([hidden])');
await hover(X + 8, Y + 13);
i = await info();
check(
  i.red &&
    i.tip ===
      'Not enough money: this costs $50,000 and the city has $' + F2.toLocaleString('en-US'),
  'a fusion plant is refused with the reason',
  i,
);
await p.screenshot({ path: `${S}/shots/money-refused.png` });
const nb = i.buildings;
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
check(
  i.buildings === nb && i.funds === F2 && /^Not built: not enough money/.test(i.status),
  'clicking does not build it',
  i,
);
await p.click('#tab-rules');
await p.uncheck('#rule-money');
await hover(X + 8, Y + 12);
await hover(X + 8, Y + 13);
i = await info();
check(
  !i.red && i.tip === 'Fusion Power Plant',
  'with Free building ticked it is allowed and shows no price',
  i,
);
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
check(i.buildings === nb + 1 && i.funds === F2, 'and building it takes nothing', i);
await p.click('#tab-rules');
await p.check('#rule-money');
await p.keyboard.press('Control+z');
await frame();
i = await info();
check(i.buildings === nb && i.funds === F2, 'undo removes the plant', i);
await p.keyboard.press('Control+z');
await frame();
i = await info();
check(
  i.funds === F2 + 500 && i.shown === '$' + (F2 + 500).toLocaleString('en-US'),
  'undo gives the $500 back',
  i,
);
await p.keyboard.press('Control+Shift+z');
await frame();
i = await info();
check(i.funds === F2, 'redo takes it again', i);
await p.click('button[data-tool=bulldoze]');
await hover(X + 12, Y + 11);
i = await info();
check(i.tip === '$45', 'bulldozing a 3 x 3 building shows $45', i);
await dragTiles(X + 11, Y + 6, X + 13, Y + 7);
i = await info();
check(i.tip === '3 x 2  $30', 'bulldozing six tiles of trees shows $30', i);
await p.mouse.up();
await frame();
i = await info();
const F3 = F2 - 30;
check(i.funds === F3, 'and takes $30', i);
// a city that cannot pay for a road
await p.evaluate(() => {
  window.sc3k.city.funds = 15;
});
await p.click('button[data-tool=road]');
await dragTiles(X + 2, Y + 15, X + 4, Y + 15);
i = await info();
check(
  i.red && /^Not enough money: this costs \$30 and the city has \$15$/.test(i.tip),
  'a $30 road is refused with $15',
  i,
);
const np = i.pieces;
await p.mouse.up();
await frame();
i = await info();
check(i.pieces === np && i.funds === 15, 'nothing is laid', i);
await hover(X + 2, Y + 15);
await p.mouse.down();
await p.mouse.up();
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
check(i.pieces === np + 1 && i.funds === 5 && i.shown === '$5', 'one tile at $10 is allowed', i);
await p.evaluate((f) => {
  window.sc3k.city.funds = f;
}, F3 - 10);
await p.keyboard.press('Escape');
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#save')]);
const path = `${S}/shots/money-` + dl.suggestedFilename().replace(/[^\w.]/g, '_');
await dl.saveAs(path);
await p.setInputFiles('#cityfile', path);
await p.waitForFunction(() => /edited/.test(window.sc3k.name) && !window.sc3k.unsaved);
await frame();
i = await info();
check(
  i.funds === F3 - 10 && i.shown === '$' + (F3 - 10).toLocaleString('en-US'),
  'the saved file reopens with the funds that were left',
  i,
);
await p.screenshot({ path: `${S}/shots/money-end.png` });
console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
