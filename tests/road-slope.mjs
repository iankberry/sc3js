// Roads and rail over rough ground in the browser, at Retina scale with part-pixel pointer
// positions.  In Farmsville a line of twelve tiles is found that runs over a hill no road piece
// fits as the ground lies.  The Road tool lays it all the same: the tooltip says the ground will be
// reshaped, the pieces laid are the ones previewed, each lies on level ground or on an even slope
// of 1 or 2 with the road's slope piece for it, the picture matches a redraw from nothing in two
// rotations, and undo puts the ground back.  The Rail tool lays the same line the same way, and a
// diagonal road over rough ground is laid on ground brought level.  Where the ground is too steep
// to reshape the tooltip says so and nothing is laid.  The preview draws its pieces and tint on
// the ground they will lie on, where the laid road is drawn.
// usage: python3 serve.py, then node tests/road-slope.mjs [page] [output dir]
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
    let land = 0;
    for (let i = 0; i < s.city.land.length; i++) {
      land = (land * 31 + s.city.land[i]) >>> 0;
    }
    return {
      tool: s.tool,
      under: s.under,
      pieces: s.city.nets[0].length,
      funds: s.city.funds,
      land,
      status: document.getElementById('status').textContent,
    };
  });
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
    /Farmsville/.test(window.sc3k.name) &&
    window.sc3k.sim &&
    window.sc3k.sim.city === window.sc3k.city,
);
await frame();
// twelve dry tiles in a straight line, clear of anything built, that the ground as it lies refuses
// and that take slope pieces once it is reshaped; a diagonal the same; and a line of twelve that is
// too steep even to reshape
const spot = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  const clear = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    !editor.pipeAt(x, y);
  const out = { hill: null, steep: null, diagonal: null };
  const done = () => out.hill && out.steep && out.diagonal;
  for (let y = 14; y < N - 14 && !done(); y++) {
    for (let x = 14; x < N - 14 && !done(); x++) {
      for (const [dx, dy] of [
        [11, 0],
        [0, 11],
        [7, 7],
      ]) {
        const line = editor.lineTiles(x, y, x + dx, y + dy);
        if (!line.tiles.every(([a, b]) => clear(a, b))) {
          continue;
        }
        const asIs = editor.planNetOn('road', line.tiles, line.alongX, false, [], null);
        if (asIs.ok) {
          continue;
        }
        const plan = editor.planNet('road', line.tiles, line.alongX);
        const ends = { from: [x, y], to: [x + dx, y + dy], tiles: line.tiles.length };
        if (line.diagonal) {
          if (!out.diagonal && plan.ok && plan.land.length >= 4) {
            out.diagonal = ends;
          }
          continue;
        }
        // the game refuses only a line whose ends lie too far apart in height for its length:
        // look for one of four tiles
        const short = editor.lineTiles(x, y, x + Math.sign(dx) * 3, y + Math.sign(dy) * 3);
        if (!out.steep && short.tiles.every(([a, b]) => clear(a, b))) {
          const tried = editor.planNet('road', short.tiles, short.alongX);
          if (!tried.ok && /too steep/.test(tried.why)) {
            out.steep = {
              from: [x, y],
              to: [x + Math.sign(dx) * 3, y + Math.sign(dy) * 3],
              tiles: 4,
            };
          }
        }
        const rail = editor.planNet('rail', line.tiles, line.alongX);
        const slopes = [...plan.set.values()].filter(
          (piece) => piece && editor.slopeIds.has(piece.id),
        );
        if (!out.hill && plan.ok && rail.ok && plan.land.length >= 4 && slopes.length >= 3) {
          out.hill = ends;
        }
      }
    }
  }
  return out;
});
check(
  spot.hill && spot.steep && spot.diagonal,
  'a line over a rough hill, a diagonal, a cliff',
  spot,
);
const { hill, steep, diagonal } = spot;
console.log('road from', hill.from.join(','), 'to', hill.to.join(','));
await p.evaluate(() => {
  const s = window.sc3k;
  while (s.zoom < 3) {
    document.getElementById('zin').click();
  }
  afterEdit('');
});
const centre = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(x, y);
      s.cam.x = Math.round(px - 748);
      s.cam.y = Math.round(py - 470);
      s.dirty = true;
    },
    [x, y],
  );
// What lies on a line now: the pieces as text, and whether each fits the ground under it (level, or
// an even slope of 1 or 2 along the line with the network's slope piece at its first corner).
const lineNow = (kind, from, to) =>
  p.evaluate(
    ([kind, from, to]) => {
      const editor = window.sc3k.editor;
      const line = editor.lineTiles(from[0], from[1], to[0], to[1]);
      let slopes = 0;
      let level = 0;
      const fit = line.tiles.every(([x, y]) => {
        const h = editor.corners(x, y);
        const lo = Math.min(...h);
        const hi = Math.max(...h);
        const n = editor.pieceAt(x, y);
        if (!n || !editor.kindsOf(n.id).includes(kind) || n.z !== h[0]) {
          return false;
        }
        if (hi === lo) {
          level++;
          return !editor.slopeIds.has(n.id);
        }
        slopes++;
        const plan = editor.pieceFor(x, y, [kind], () => false, line.alongX ? 'x' : 'y');
        return (
          hi - lo <= 2 && typeof plan !== 'string' && plan.id === n.id && plan.rot === n.pos >>> 30
        );
      });
      return {
        pieces: line.tiles
          .map(([x, y]) => {
            const n = editor.pieceAt(x, y);
            return [x, y, n && n.id, n && n.pos >>> 30];
          })
          .sort()
          .join(';'),
        fit,
        slopes,
        level,
      };
    },
    [kind, from, to],
  );
const ghostsOn = (from, to) =>
  p.evaluate(
    ([from, to]) => {
      const editor = window.sc3k.editor;
      const N = editor.N;
      const on = new Set(
        editor.lineTiles(from[0], from[1], to[0], to[1]).tiles.map(([x, y]) => y * N + x),
      );
      return window.sc3k.preview.ghosts
        .filter((g) => on.has(g.y * N + g.x))
        .map((g) => [g.x, g.y, g.id, g.rot])
        .sort()
        .join(';');
    },
    [from, to],
  );
// Where the pieces on a line are drawn and where its tiles are tinted, as text: the pieces the
// preview shows (`shown` 'preview': on the ground they will lie on, as draw.js draws them; 'raw':
// on the ground as it lies), or the pieces laid ('laid').
const drawnOn = (from, to, shown) =>
  p.evaluate(
    ([from, to, shown]) => {
      const s = window.sc3k;
      const { scene, editor } = s;
      const N = editor.N;
      const tiles = editor.lineTiles(from[0], from[1], to[0], to[1]).tiles;
      const on = new Set(tiles.map(([x, y]) => y * N + x));
      const one = (g) => {
        const item = scene.item(0xa317745f, g.id, g.x, g.y, 1, 1, g.rot, 0, g.z);
        const r = scene.rect(item, s.assets.sprite(item.picture));
        const quad = scene.tileQuad(g.x, g.y).flat().map(Math.round);
        return [g.x, g.y, Math.round(r.x), Math.round(r.y), ...quad].join(',');
      };
      const ghosts = () => s.preview.ghosts.filter((g) => on.has(g.y * N + g.x)).map(one);
      const list =
        shown === 'laid'
          ? tiles.map(([x, y]) => {
              const n = editor.pieceAt(x, y);
              return one({ id: n.id, x, y, rot: n.pos >>> 30, z: n.z });
            })
          : shown === 'raw'
            ? ghosts()
            : scene.onLand(s.preview.land, ghosts);
      return list.sort().join(';');
    },
    [from, to, shown],
  );
const undo = async (pieces) => {
  await p.keyboard.press('Meta+z');
  await frame();
  if ((await info()).pieces !== pieces) {
    await p.keyboard.press('Control+z');
    await frame();
  }
  return info();
};
const middle = [(hill.from[0] + hill.to[0]) / 2, (hill.from[1] + hill.to[1]) / 2];
await centre(...middle);
await frame();
await p.screenshot({ path: S + '/shots/road-slope-1-before.png' });
const before = await info();

// the road over the hill
await p.click('button[data-tool=road]');
await frame();
await click(hill.from[0], hill.from[1]);
await hover(hill.to[0], hill.to[1]);
let tip = await text('tip');
let ghosts = await ghostsOn(hill.from, hill.to);
const previewDrawn = await drawnOn(hill.from, hill.to, 'preview');
const rawDrawn = await drawnOn(hill.from, hill.to, 'raw');
await p.screenshot({ path: S + '/shots/road-slope-2-preview.png' });
await p.mouse.down();
await p.mouse.up();
await frame();
let i = await info();
check(
  /12 tiles, the ground will be reshaped\s+\$120/.test(tip),
  'the tooltip prices twelve tiles of road and says the ground will be reshaped',
  tip,
);
check(
  i.pieces === before.pieces + 12 &&
    before.funds - i.funds === 120 &&
    i.land !== before.land &&
    /Road laid on 12 tiles, the ground reshaped under it for \$120/.test(i.status),
  'twelve tiles of road laid over the hill for $120',
  i,
);
let laid = await lineNow('road', hill.from, hill.to);
check(ghosts === laid.pieces, 'the pieces laid are the ones previewed', [ghosts, laid.pieces]);
// the preview draws its pieces and tint on the ground as reshaped, so that sloped pieces do not
// sit a step or two off and the strip does not look broken
const laidDrawn = await drawnOn(hill.from, hill.to, 'laid');
check(
  previewDrawn === laidDrawn && rawDrawn !== laidDrawn,
  'the preview draws its pieces and tint where the road is drawn once laid (on the reshaped ground)',
  [previewDrawn, laidDrawn],
);
check(
  laid.fit && laid.slopes >= 3,
  'every piece lies on level ground or on an even slope with the slope piece for it',
  laid,
);
await hover(hill.from[0], hill.from[1]);
check((await redraw()) === 0, 'the picture matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/road-slope-3-after.png' });
await p.keyboard.press('e');
await frame();
await centre(...middle);
await frame();
check((await redraw()) === 0, 'and again with the view turned a quarter');
await p.screenshot({ path: S + '/shots/road-slope-4-turned.png' });
await p.keyboard.press('q');
await frame();
await centre(...middle);
await frame();
i = await undo(before.pieces);
check(
  i.pieces === before.pieces && i.land === before.land && i.funds === before.funds,
  'undo takes the road up and puts the ground and the money back',
  i,
);
check((await redraw()) === 0, 'the picture after undo matches a redraw from nothing');

// the same line with the Rail tool
await p.click('button[data-tool=rail]');
await frame();
await click(hill.from[0], hill.from[1]);
await hover(hill.to[0], hill.to[1]);
tip = await text('tip');
ghosts = await ghostsOn(hill.from, hill.to);
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
laid = await lineNow('rail', hill.from, hill.to);
check(
  /12 tiles, the ground will be reshaped/.test(tip) &&
    i.pieces === before.pieces + 12 &&
    /Rail laid on 12 tiles, the ground reshaped under it/.test(i.status),
  'the Rail tool lays the same line on reshaped ground',
  [tip, i],
);
check(
  ghosts === laid.pieces && laid.fit && laid.slopes >= 1,
  'as previewed, each piece on level ground or the rail slope piece for its slope',
  laid,
);
await hover(hill.from[0], hill.from[1]);
check((await redraw()) === 0, 'the picture with the rail line matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/road-slope-5-rail.png' });
i = await undo(before.pieces);
check(i.pieces === before.pieces && i.land === before.land, 'undo takes the rail line up', i);

// a diagonal road over rough ground: the ground under it is brought level
await centre((diagonal.from[0] + diagonal.to[0]) / 2, (diagonal.from[1] + diagonal.to[1]) / 2);
await frame();
await p.click('button[data-tool=road]');
await frame();
await click(diagonal.from[0], diagonal.from[1]);
await hover(diagonal.to[0], diagonal.to[1]);
tip = await text('tip');
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
laid = await lineNow('road', diagonal.from, diagonal.to);
check(
  /the ground will be reshaped/.test(tip) &&
    i.pieces >= before.pieces + diagonal.tiles &&
    i.land !== before.land,
  'a diagonal road is laid over rough ground',
  [tip, i],
);
check(laid.fit && laid.slopes === 0, 'on ground brought level under every tile of it', laid);
await hover(diagonal.from[0], diagonal.from[1]);
check((await redraw()) === 0, 'the picture with the diagonal matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/road-slope-6-diagonal.png' });
i = await undo(before.pieces);
check(i.pieces === before.pieces && i.land === before.land, 'undo takes the diagonal up', i);

// ends too far apart in height: the tooltip says so and nothing is laid
await centre((steep.from[0] + steep.to[0]) / 2, (steep.from[1] + steep.to[1]) / 2);
await frame();
await p.click('button[data-tool=road]');
await frame();
await click(steep.from[0], steep.from[1]);
await hover(steep.to[0], steep.to[1]);
const refusal = await text('tip');
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
check(/too steep/i.test(refusal), 'over a cliff the tooltip says it is too steep', refusal);
check(
  i.pieces === before.pieces && i.land === before.land && /Nothing laid/.test(i.status),
  'and nothing is laid there',
  i,
);

console.log(errs.length ? 'console errors: ' + JSON.stringify(errs) : 'no console errors');
console.log(fails || errs.length ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails || errs.length ? 1 : 0);
