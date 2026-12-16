// First look at build mode in the browser: every tool once on Farmsville, at Retina scale with
// part-pixel pointer positions.
// usage: python3 serve.py   then   node tests/every-tool.mjs [page] [output dir]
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
    let z = 0;
    let t = 0;
    for (let i = 0; i < city.N * city.N; i++) {
      if (city.zone[i]) {
        z++;
      }
      if (city.flora[i]) {
        t++;
      }
    }
    return {
      tool: s.tool,
      buildings: city.buildings.length,
      pieces: city.nets[0].length,
      zoned: z,
      trees: t,
      unsaved: s.unsaved,
      status: document.getElementById('status').textContent,
      tip:
        document.getElementById('tip').style.display === 'none'
          ? ''
          : document.getElementById('tip').textContent,
    };
  });
// screen position (CSS px, with a part-pixel offset) of the middle of a map tile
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
const dragTiles = async (x0, y0, x1, y1) => {
  const [ax, ay] = await at(x0, y0);
  await p.mouse.move(ax, ay);
  await p.mouse.down();
  const n = 6;
  for (let i = 1; i <= n; i++) {
    const [bx, by] = await at(
      Math.round(x0 + ((x1 - x0) * i) / n),
      Math.round(y0 + ((y1 - y0) * i) / n),
    );
    await p.mouse.move(bx, by);
    await frame();
  }
};
const shot = async (n) => {
  await frame();
  await p.screenshot({ path: `${S}/shots/build-${n}.png` });
};
const log = async (n) => console.log(n, JSON.stringify(await info()));
// find an empty level dry patch of land near the middle of the town
const spot = await p.evaluate(() => {
  const s = window.sc3k;
  const editor = s.editor;
  const N = editor.N;
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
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
console.log('empty 18 x 18 patch at', JSON.stringify(spot));
const X = spot.x;
const Y = spot.y;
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
await log('start');
await shot('0-start');
await p.click('button[data-tool=road]');
await dragTiles(X + 2, Y + 4, X + 15, Y + 4);
await shot('1-road-drag');
await log('road preview');
await p.mouse.up();
await log('road laid');
await dragTiles(X + 8, Y + 1, X + 8, Y + 14);
await p.mouse.up();
await log('cross road');
await p.click('button[data-tool=rail]');
await dragTiles(X + 2, Y + 11, X + 15, Y + 11);
await p.mouse.up();
await log('rail');
await p.click('button[data-tool=power]');
await dragTiles(X + 12, Y + 1, X + 12, Y + 14);
await p.mouse.up();
await log('power');
await shot('2-nets');
await p.click('button[data-tool=zone]');
await p.selectOption('#zonekind', '2');
await dragTiles(X + 2, Y + 5, X + 7, Y + 10);
await shot('3-zone-drag');
await p.mouse.up();
await log('zone');
await p.selectOption('#zonekind', '6');
await dragTiles(X + 9, Y + 5, X + 11, Y + 10);
await p.mouse.up();
await log('zone 2');
await p.click('button[data-tool=trees]');
await dragTiles(X + 13, Y + 5, X + 16, Y + 10);
await p.mouse.up();
await log('trees');
await p.click('button[data-tool=building]');
await p.fill('#psearch', 'police');
await frame();
await shot('4-picker');
console.log(
  'rows shown',
  await p.evaluate(() =>
    [...document.querySelectorAll('#plist .row')]
      .filter((r) => !r.hidden)
      .map((r) => r.textContent),
  ),
);
await p.click('#plist .row:not([hidden])');
{
  const [ax, ay] = await at(X + 4, Y + 1);
  await p.mouse.move(ax, ay);
  await frame();
  await shot('5-building-hover');
  await log('building hover');
  await p.mouse.down();
  await p.mouse.up();
}
await log('built');
{
  const [ax, ay] = await at(X + 8, Y + 4);
  await p.mouse.move(ax, ay);
  await frame();
  await log('building over road');
}
await p.click('button[data-tool=bulldoze]');
await dragTiles(X + 14, Y + 3, X + 16, Y + 6);
await shot('6-bulldoze-drag');
await p.mouse.up();
await log('bulldozed');
await p.keyboard.press('Escape');
await shot('7-result');
await log('look');
await p.keyboard.press('Control+z');
await log('undo');
await p.keyboard.press('Control+Shift+z');
await log('redo');
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#save')]);
const path = `${S}/shots/` + dl.suggestedFilename();
await dl.saveAs(path);
await log('saved');
console.log('download', dl.suggestedFilename());
const before = await p.evaluate(() => {
  const city = window.sc3k.city;
  return {
    b: city.buildings.length,
    n: city.nets[0].length,
    z: Array.from(city.zone).reduce((a, v, i) => (a * 31 + v * (i + 1)) >>> 0, 7),
    f: Array.from(city.flora).reduce((a, v, i) => (a * 31 + v * (i + 1)) >>> 0, 7),
    nets: city.nets[0].reduce((a, n) => (a * 31 + n.pos + n.id) >>> 0, 7),
  };
});
await p.setInputFiles('#cityfile', path);
await p.waitForFunction(() => /edited/.test(window.sc3k.name));
await frame();
const after = await p.evaluate(() => {
  const city = window.sc3k.city;
  return {
    b: city.buildings.length,
    n: city.nets[0].length,
    z: Array.from(city.zone).reduce((a, v, i) => (a * 31 + v * (i + 1)) >>> 0, 7),
    f: Array.from(city.flora).reduce((a, v, i) => (a * 31 + v * (i + 1)) >>> 0, 7),
    nets: city.nets[0].reduce((a, n) => (a * 31 + n.pos + n.id) >>> 0, 7),
  };
});
console.log('before save', JSON.stringify(before));
console.log(
  'after reopen',
  JSON.stringify(after),
  'same',
  JSON.stringify(before) === JSON.stringify(after),
);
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
await shot('8-reopened');
await log('reopened');
console.log('errors', JSON.stringify(errs));
await b.close();
