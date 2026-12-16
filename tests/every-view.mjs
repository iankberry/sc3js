// Build mode in every view: at each of the 4 rotations and 4 zoom levels, with part-pixel pointer
// positions at Retina scale, it (a) checks the tile under the pointer is the one aimed at, (b)
// drags a road and a zone rectangle and checks exactly the intended tiles changed, (c) checks the
// map can still be moved with a tool out, and that refused moves change nothing.
// usage: python3 serve.py   then   node tests/every-view.mjs [page] [output dir]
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
const at = (x, y, fx = 0.5, fy = 0.5) =>
  p.evaluate(
    ([x, y, fx, fy]) => {
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y);
      const b = document.getElementById('view').getBoundingClientRect();
      const X = q[0][0] + (q[1][0] - q[0][0]) * fx + (q[3][0] - q[0][0]) * fy;
      const Y = q[0][1] + (q[1][1] - q[0][1]) * fx + (q[3][1] - q[0][1]) * fy;
      return [
        Math.round((X - s.cam.x + b.left) * 4) / 4 + 0.25,
        Math.round((Y - s.cam.y + b.top) * 4) / 4 + 0.25,
      ];
    },
    [x, y, fx, fy],
  );
const centre = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(x, y);
      s.cam.x = Math.round(px - 748);
      s.cam.y = Math.round(py - 500);
      s.dirty = true;
    },
    [x, y],
  );
const state = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const city = s.city;
    const N = city.N;
    const zone = [];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        zone.push(city.zoneAt(x, y));
      }
    }
    return {
      nets: city.nets[0].map((n) => n.x + ',' + n.y),
      zone,
      b: city.buildings.length,
      cam: [s.cam.x, s.cam.y],
      hover: s.hover,
      tool: s.tool,
      rot: s.rot,
      zoom: s.zoom,
    };
  });
const spot = await p.evaluate(() => {
  const s = window.sc3k;
  const editor = s.editor;
  const N = editor.N;
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    new Set(editor.corners(x, y)).size === 1 &&
    !s.city.zoneAt(x, y);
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
const out = {
  views: 0,
  hoverChecks: 0,
  hoverWrong: 0,
  roadWrong: 0,
  zoneWrong: 0,
  panFailed: 0,
  pickMiss: 0,
  pickTried: 0,
};
const base = await state();
const baseNets = new Set(base.nets);
for (const zoom of [1, 2, 3, 4]) {
  for (const rot of [0, 1, 2, 3]) {
    await p.keyboard.press('Escape');
    await p.evaluate(
      ([z, r]) => {
        const s = window.sc3k;
        while (s.zoom < z) {
          document.getElementById('zin').click();
        }
        while (s.zoom > z) {
          document.getElementById('zout').click();
        }
        while (s.rot !== r) {
          document.getElementById('rr').click();
        }
      },
      [zoom, rot],
    );
    await centre(X + 9, Y + 9);
    await frame();
    out.views++;
    // every visible tile's own centre must pick that tile (or one in front of it that hides it)
    const pk = await p.evaluate(() => {
      const s = window.sc3k;
      const sc = s.scene;
      const N = sc.N;
      let tried = 0;
      let miss = 0;
      let seed = 5;
      const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      for (let i = 0; i < 3000; i++) {
        const x = (rnd() * N) | 0;
        const y = (rnd() * N) | 0;
        const q = sc.tileQuad(x, y);
        const px = (q[0][0] + q[2][0]) / 2;
        const py = (q[0][1] + q[2][1]) / 2;
        const t = sc.pickTile(px + 0.25, py + 0.25);
        tried++;
        if (!t) {
          miss++;
          (window.missed = window.missed || []).push([sc.zoom, sc.rot, x, y, null]);
          continue;
        }
        if (t[0] === x && t[1] === y) {
          continue;
        }
        const q2 = sc.tileQuad(t[0], t[1]);
        if (!(Math.max(q2[0][1], q2[1][1], q2[2][1], q2[3][1]) >= py)) {
          miss++;
        } else {
          /* a nearer tile covers it: fine if that tile really is in front */ const rowOf = (
            a,
            b,
          ) => {
            const M = N - 1;
            switch (sc.rot) {
              case 0:
                return a + b;
              case 1:
                return b + M - a;
              case 2:
                return 2 * M - a - b;
              default:
                return M - b + a;
            }
          };
          if (rowOf(t[0], t[1]) <= rowOf(x, y)) {
            miss++;
          }
        }
      }
      return { tried, miss };
    });
    out.pickTried += pk.tried;
    out.pickMiss += pk.miss;
    await p.keyboard.press('2'); // road tool
    for (const [tx, ty, fx, fy] of zoom === 4
      ? [
          [X + 8, Y + 8, 0.5, 0.5],
          [X + 11, Y + 9, 0.2, 0.3],
          [X + 9, Y + 12, 0.8, 0.75],
          [X + 12, Y + 12, 0.3, 0.8],
        ]
      : [
          [X + 3, Y + 3, 0.5, 0.5],
          [X + 12, Y + 5, 0.2, 0.3],
          [X + 6, Y + 14, 0.8, 0.75],
          [X + 15, Y + 15, 0.3, 0.8],
        ]) {
      const [ax, ay] = await at(tx, ty, fx, fy);
      await p.mouse.move(ax, ay);
      await frame();
      const s = await state();
      out.hoverChecks++;
      if (!s.hover || s.hover[0] !== tx || s.hover[1] !== ty) {
        out.hoverWrong++;
        console.log('hover wrong', zoom, rot, tx - X, ty - Y, s.hover);
      }
    }
    // a road from (X+2, Y+6) to (X+13, Y+6), dragged in steps
    {
      let [ax, ay] = await at(X + 2, Y + 6, 0.4, 0.6);
      await p.mouse.move(ax, ay);
      await p.mouse.down();
      for (const i of [4, 7, 9, 13]) {
        [ax, ay] = await at(X + i, Y + 6 + (i === 7 ? 1 : 0), 0.6, 0.4);
        await p.mouse.move(ax, ay);
        await frame();
      }
      await p.mouse.up();
      await frame();
    }
    let s = await state();
    const added = s.nets.filter((k) => !baseNets.has(k)).sort();
    const want = [];
    for (let i = 2; i <= 13; i++) {
      want.push(X + i + ',' + (Y + 6));
    }
    want.sort();
    if (JSON.stringify(added) !== JSON.stringify(want)) {
      out.roadWrong++;
      console.log('road wrong', zoom, rot, added.length, added.slice(0, 4));
    }
    // moving the map with a tool out: wheel, Space-drag, right-button drag, arrow key
    {
      const c0 = s.cam;
      await p.mouse.wheel(30.5, -20.5);
      await frame();
      const c1 = (await state()).cam;
      if (c1[0] === c0[0] && c1[1] === c0[1]) {
        out.panFailed++;
      }
      const [ax, ay] = await at(X + 9, Y + 9);
      await p.keyboard.down('Space');
      await p.mouse.move(ax, ay);
      await p.mouse.down();
      await p.mouse.move(ax + 40.5, ay + 25.25);
      await p.mouse.up();
      await p.keyboard.up('Space');
      await frame();
      const c2 = (await state()).cam;
      if (c2[0] !== c1[0] - 40 && c2[0] !== c1[0] - 41) {
        out.panFailed++;
      }
      await p.mouse.move(ax, ay);
      await p.mouse.down({ button: 'right' });
      await p.mouse.move(ax - 30.5, ay - 12.5);
      await p.mouse.up({ button: 'right' });
      await frame();
      const c3 = (await state()).cam;
      if (c3[0] === c2[0]) {
        out.panFailed++;
      }
      await p.keyboard.press('ArrowLeft');
      await frame();
      const s4 = await state();
      if (s4.cam[0] !== c3[0] - 120) {
        out.panFailed++;
      }
      if (s4.nets.length !== s.nets.length || s4.tool !== 'road') {
        out.panFailed++;
      }
    }
    // a zone rectangle (X+3..X+6, Y+8..Y+11)
    await p.keyboard.press('5');
    await p.selectOption('#zonekind', '10');
    {
      let [ax, ay] = await at(X + 3, Y + 8, 0.3, 0.3);
      await p.mouse.move(ax, ay);
      await p.mouse.down();
      [ax, ay] = await at(X + 5, Y + 9, 0.7, 0.2);
      await p.mouse.move(ax, ay);
      await frame();
      [ax, ay] = await at(X + 6, Y + 11, 0.6, 0.7);
      await p.mouse.move(ax, ay);
      await frame();
      await p.mouse.up();
      await frame();
    }
    s = await state();
    const N = Math.sqrt(s.zone.length);
    let wrong = 0;
    for (let i = 0; i < s.zone.length; i++) {
      const x = i % N;
      const y = (i - x) / N;
      const inRect = x >= X + 3 && x <= X + 6 && y >= Y + 8 && y <= Y + 11;
      if (s.zone[i] !== (inRect ? 10 : base.zone[i])) {
        wrong++;
      }
    }
    if (wrong) {
      out.zoneWrong++;
      console.log('zone wrong', zoom, rot, wrong);
    }
    if (zoom === 3 && rot === 1) {
      await p.screenshot({ path: `${S}/shots/build2-z3r1.png` });
    }
    await p.keyboard.press('Control+z');
    await p.keyboard.press('Control+z');
    await frame();
    s = await state();
    if (s.nets.length !== base.nets.length || s.zone.some((v, i) => v !== base.zone[i])) {
      console.log('undo did not restore', zoom, rot);
      out.roadWrong++;
    }
  }
}
// refused moves: a road into the lake, a building on a road
await p.keyboard.press('Escape');
await p.evaluate(() => {
  const s = window.sc3k;
  while (s.rot !== 0) {
    document.getElementById('rr').click();
  }
  while (s.zoom > 2) {
    document.getElementById('zout').click();
  }
  while (s.zoom < 2) {
    document.getElementById('zin').click();
  }
});
const lake = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  for (let y = 10; y < N - 10; y++) {
    for (let x = 10; x < N - 10; x++) {
      let ok = !editor.wet(x, y) && !editor.pieceAt(x, y) && !editor.buildingAt(x, y);
      for (let i = 1; i <= 4 && ok; i++) {
        ok = editor.wet(x + i, y);
      }
      if (ok) {
        return [x, y];
      }
    }
  }
  return null;
});
if (lake) {
  await centre(lake[0], lake[1]);
  await frame();
  await p.keyboard.press('2');
  const n0 = (await state()).nets.length;
  let [ax, ay] = await at(lake[0], lake[1]);
  await p.mouse.move(ax, ay);
  await p.mouse.down();
  [ax, ay] = await at(lake[0] + 3, lake[1]);
  await p.mouse.move(ax, ay);
  await frame();
  out.lakeTip = await p.evaluate(
    () =>
      document.getElementById('tip').textContent +
      ' | class ' +
      document.getElementById('tip').className,
  );
  await p.screenshot({ path: `${S}/shots/build2-refused.png` });
  await p.mouse.up();
  await frame();
  out.lakeLaid = (await state()).nets.length - n0;
  out.lakeStatus = await p.evaluate(
    () => document.getElementById('status').textContent.split('  -  ')[0],
  );
}
// the list of buildings
await p.keyboard.press('7');
await frame();
out.picker = await p.evaluate(() => ({
  rows: document.querySelectorAll('#plist .row').length,
  groups: [...document.querySelectorAll('#plist .grp')].map((g) => g.textContent),
  drawn: [...document.querySelectorAll('#plist .row canvas')].slice(0, 6).filter((c) =>
    c
      .getContext('2d')
      .getImageData(0, 0, c.width, c.height)
      .data.some((v) => v),
  ).length,
}));
await p.fill('#psearch', 'zzzz');
out.noMatchShown = await p.evaluate(() => !document.getElementById('pnone').hidden);
await p.fill('#psearch', '');
await p.screenshot({ path: `${S}/shots/build2-picker.png` });
out.missed = await p.evaluate(() =>
  (window.missed || []).map((m) => {
    const editor = window.sc3k.editor;
    return (
      m.join(',') +
      ' corners ' +
      editor.corners(m[2], m[3]).join('/') +
      (editor.wet(m[2], m[3]) ? ' wet' : '')
    );
  }),
);
out.final = (({ tool, b }) => ({ tool, b }))(await state());
out.unsaved = await p.evaluate(() => window.sc3k.unsaved);
out.errors = errs;
console.log(JSON.stringify(out, null, 1));
await b.close();
