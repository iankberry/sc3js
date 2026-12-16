// Water in the browser, at Retina scale with part-pixel pointer positions.  On an empty terrain a
// block of medium residential zone is laid beside a road with a power plant; the Water pipe tool
// (key 9) turns the view underground, where the dry zone is orange; a water tower is built and a
// pipe drawn from it with the tool: the tooltip prices it at $5 a tile, the pieces laid are the
// ones previewed, the zone turns teal, the readout shows the supply, the picture matches a redraw
// from nothing, and the pointer names watered and unwatered land.  The bulldozer takes pipe up in
// the underground view and leaves the road above it alone; undo puts it back.  Then the clock runs:
// with water the block grows buildings bigger than a tile (within three years), which it never does
// without.
// usage: python3 serve.py, then node tests/water.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global afterEdit, cache, setScene */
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
await p.waitForFunction(
  () => window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim,
  null,
  { timeout: 120000 },
);
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const text = (id) =>
  p.evaluate((id) => {
    const e = document.getElementById(id);
    return e.hidden || getComputedStyle(e).display === 'none' ? null : e.textContent;
  }, id);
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
// click, move, click: as the game's tools work
const stretch = async (x0, y0, x1, y1) => {
  await click(x0, y0);
  await hover(x1, y1);
  const tip = await text('tip');
  await p.mouse.down();
  await p.mouse.up();
  await frame();
  return tip;
};
const colour = (x, y) =>
  p.evaluate(
    async ([x, y]) => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y);
      const c = document.getElementById('view');
      const d = c
        .getContext('2d')
        .getImageData(
          Math.round((q[0][0] + q[2][0]) / 2 - s.cam.x),
          Math.round((q[0][1] + q[2][1]) / 2 - s.cam.y),
          1,
          1,
        ).data;
      return [d[0], d[1], d[2]];
    },
    [x, y],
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
const info = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const city = s.city;
    const sim = s.sim;
    return {
      tool: s.tool,
      under: s.under,
      box: document.getElementById('under').checked,
      pipes: city.nets[1].length,
      roads: city.nets[0].length,
      funds: city.funds,
      water: sim.stats.water,
      needs: sim.needs(),
      status: document.getElementById('status').textContent,
      undo: !document.getElementById('undo').disabled,
      pop: sim.stats.pop,
    };
  });
const near = (a, b, t = 16) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))) <= t;
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};

await p.selectOption('#city', { label: 'Bonn, Germany' });
await p.waitForFunction(
  () =>
    /Bonn/.test(window.sc3k.name) && window.sc3k.sim && window.sc3k.sim.city === window.sc3k.city,
);
await frame();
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
  for (let y = 4; y < N - 30; y++) {
    for (let x = 4; x < N - 30; x++) {
      let ok = true;
      for (let j = 0; j < 26 && ok; j++) {
        for (let i = 0; i < 26 && ok; i++) {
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
console.log('level 26 x 26 patch at', X, Y);
const centre = () =>
  p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(x + 11, y + 10);
      s.cam.x = Math.round(px - 748);
      s.cam.y = Math.round(py - 470);
      s.dirty = true;
    },
    [X, Y],
  );
await p.evaluate(() => {
  while (window.sc3k.zoom < 3) {
    document.getElementById('zin').click();
  }
});
await centre();
await frame();
// a street along y = 10 from x = 2 to 20, a block of medium residential north of it (x 4..11, y
// 4..9), a coal plant at the street's east end
await p.keyboard.press('2');
await stretch(X + 2, Y + 10, X + 20, Y + 10);
await p.keyboard.press('5');
await p.selectOption('#zonekind', { label: 'Residential, medium' });
await stretch(X + 4, Y + 4, X + 11, Y + 9);
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const editor = s.editor;
    editor.free = true;
    const plant = editor.catalogue().find((i) => i.fam === 12111);
    if (editor.build(plant, x + 21, y + 8) !== null) {
      throw new Error('plant refused');
    }
    editor.zone(editor.rectTiles(x + 13, y + 11, x + 18, y + 14), 5);
    editor.zone(editor.rectTiles(x + 4, y + 11, x + 11, y + 14), 9);
    editor.free = false;
    afterEdit('town laid out');
  },
  [X, Y],
);
await frame();
let i = await info();
check(
  i.roads === 19 && !i.under && i.water.made === 0 && i.pipes === 0,
  'a street, three zones and a power plant, and no water yet',
  i,
);

// the pipe tool turns the view underground
await p.keyboard.press('9');
await frame();
i = await info();
check(
  i.tool === 'pipe' && i.under && i.box,
  'key 9 takes out the Water pipe tool and shows the underground view',
  i,
);
let c = await colour(X + 6, Y + 6);
check(near(c, [108, 78, 53]), 'zoned land without water is orange underground', c);
c = await colour(X + 8, Y + 10);
check(near(c, [84, 78, 73]), 'a road is grey underground', c);
c = await colour(X + 6, Y + 18);
check(near(c, [86, 62, 42]), 'bare ground is brown underground', c);
await hover(X + 6, Y + 6);
check((await redraw()) === 0, 'the underground picture matches a redraw from nothing');
// a tower south of the street's west end, then a pipe from beside it along the street
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const editor = s.editor;
    const f0 = s.city.funds;
    const tower = editor.catalogue().find((i) => i.fam === 12840);
    if (editor.build(tower, x + 1, y + 11) !== null) {
      throw new Error('tower refused');
    }
    if (f0 - s.city.funds !== 150) {
      throw new Error('a tower should cost $150');
    }
    afterEdit('tower built');
  },
  [X, Y],
);
await frame();
i = await info();
check(
  i.water.made === 600 && i.water.idle === 0 && i.under,
  'the tower has power through the zones beside it and makes 600',
  i.water,
);
const f0 = i.funds;
await click(X + 3, Y + 11);
await hover(X + 12, Y + 11);
const tip = await text('tip');
const ghosts = await p.evaluate(() =>
  window.sc3k.preview.ghosts
    .map((g) => [g.x, g.y, g.id, g.rot])
    .sort()
    .join(';'),
);
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
const laid = await p.evaluate(() =>
  window.sc3k.city.nets[1]
    .map((n) => [n.x, n.y, n.id, n.pos >>> 30])
    .sort()
    .join(';'),
);
check(/10 tiles\s+\$50/.test(tip), 'the tooltip prices ten tiles of pipe at $50', tip);
check(
  i.pipes === 10 && f0 - i.funds === 50 && /Water pipe laid on 10 tiles for \$50/.test(i.status),
  'ten tiles of pipe laid for $50',
  i,
);
check(ghosts === laid, 'the pipes laid are the ones previewed', [ghosts, laid]);
const ends = await p.evaluate(
  ([x, y]) => {
    const editor = window.sc3k.editor;
    return [
      editor.pipeAt(x + 3, y + 11).id,
      editor.pipeAt(x + 7, y + 11).id,
      editor.pipeAt(x + 12, y + 11).id,
    ];
  },
  [X, Y],
);
check(
  ends[0] === 0x14f && ends[1] === 0x14f && ends[2] === 0x4660,
  'the pipe joins the tower at one end and stops at the other',
  ends.map((v) => v.toString(16)),
);
c = await colour(X + 6, Y + 6);
check(near(c, [59, 78, 93]), 'the zone turns teal once water reaches it', c);
c = await colour(X + 11, Y + 19);
check(near(c, [86, 62, 42]), 'ground eight tiles from the pipe stays brown', c);
c = await colour(X + 11, Y + 18);
// clear of the tower, which waters seven tiles round itself as a pipe does
check(near(c, [86, 79, 73]), 'bare ground seven tiles from the pipe is grey', c);
check(
  (await text('water')) === 'Water 0 of 600',
  'the readout shows the supply',
  await text('water'),
);
await hover(X + 6, Y + 6);
check((await redraw()) === 0, 'the picture with the pipe matches a redraw from nothing');
await p.keyboard.press('1');
await hover(X + 6, Y + 6);
check((await text('tip')) === 'Watered', 'the pointer names watered land', await text('tip'));
await hover(X + 17, Y + 21);
check(
  (await text('tip')) === null || (await text('tip')) === '',
  'and says nothing over bare dry ground',
  await text('tip'),
);
await hover(X + 7, Y + 11);
check(/Water Pipe/i.test(await text('tip')), 'and names a pipe', await text('tip'));
// the bulldozer underground takes pipe, not the road above
await p.evaluate(() => document.getElementById('under').click());
await frame();
await p.keyboard.press('8');
i = await info();
check(i.tool === 'bulldoze' && !i.under, 'the bulldozer on the surface', i);
await p.evaluate(() => document.getElementById('under').click());
await frame();
i = await info();
check(i.tool === 'bulldoze' && i.under, 'the bulldozer stays out in the underground view', i);
await click(X + 12, Y + 11);
await frame();
i = await info();
check(
  i.pipes === 9 && i.roads === 19 && /1 tile of pipe taken up/.test(i.status),
  'underground it takes up the pipe and nothing else',
  i,
);
await click(X + 12, Y + 10);
i = await info();
check(i.roads === 19 && i.pipes === 9, 'and leaves a road alone', i);
await p.keyboard.press('Meta+z');
await frame();
i = await info();
if (i.pipes !== 10) {
  await p.keyboard.press('Control+z');
  await frame();
  i = await info();
}
check(i.pipes === 10, 'undo puts the pipe back', i);
await p.keyboard.press('2');
await frame();
i = await info();
check(i.tool === 'road' && !i.under && !i.box, 'the road tool goes back to the surface', i);
// run a year and a half, and on to three years at the most until a home bigger than a tile
// stands (how soon one comes is the developer's draws): with water the medium zone grows them
await p.keyboard.press('Escape');
await p.evaluate(() => {
  const s = window.sc3k;
  const big = () =>
    s.city.buildings.some(
      (building) => building.fam >= 3000 && building.fam < 5000 && building.w > 1,
    );
  for (let n = 0; n < 1100 && (n < 550 || !big()); n++) {
    s.sim.step();
  }
  afterEdit('time passed');
});
await frame();
const grown = await p.evaluate(() => {
  const s = window.sc3k;
  const sim = s.sim;
  const r = s.city.buildings.filter((building) => building.fam >= 3000 && building.fam < 5000);
  return {
    homes: r.length,
    big: r.filter((b) => b.w > 1).length,
    denser: r.filter((building) => (sim.tuning.stageOf.get(building.fam) || 1) > 1).length,
    dry: r.filter(
      (building) => (sim.tuning.stageOf.get(building.fam) || 1) > 1 && !sim.wet(building),
    ).length,
    pop: sim.stats.pop,
    water: sim.stats.water,
    needs: sim.needs(),
  };
});
check(
  grown.denser > 0 && grown.big > 0 && grown.dry === 0 && grown.water.used > 0,
  'with water the medium zone grows buildings bigger than a tile',
  grown,
);
await p.keyboard.press('u');
await frame();
c = await p.evaluate(() => {
  const s = window.sc3k;
  const b = s.city.buildings.find(
    (building) =>
      building.fam >= 3000 &&
      building.fam < 5000 &&
      (building.st & 255) === 1 &&
      s.sim.wet(building) &&
      !s.editor.pipeAt(building.x, building.y),
  );
  return b ? [b.x, b.y] : null;
});
if (c) {
  const col = await colour(c[0], c[1]);
  check(near(col, [44, 58, 118]), 'a watered building is blue underground', col);
} else {
  check(false, 'no watered home to look at', grown);
}
check((await redraw()) === 0, 'the grown town underground matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/water-underground.png' });
check(errs.length === 0, 'no errors in the console', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
