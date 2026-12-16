// A power line over rough ground in the browser, at Retina scale with part-pixel pointer positions.
// In Farmsville a line of twelve tiles is found that runs over a hill no power-line piece fits as
// the ground lies.  The Power line tool lays it all the same: the tooltip says the ground will be
// reshaped, the pieces laid are the ones previewed, each lies on level ground or an even slope of
// 1 or 2 at the height of its tile's first corner, a pylon stands at the top and the foot of every
// slope with bare wire between, the picture matches a redraw from nothing in two rotations, and
// undo puts the ground back.  Where the ground is too steep to reshape the tooltip says so and
// nothing is laid.
// usage: python3 serve.py, then node tests/power-slope.mjs [page] [output dir]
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
// and that take both a pylon and bare wire on a slope once it is reshaped; and a line of twelve
// that is too steep even to reshape
const spot = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  const clear = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    !editor.pipeAt(x, y);
  const out = { hill: null, steep: null };
  for (let y = 14; y < N - 14 && !(out.hill && out.steep); y++) {
    for (let x = 14; x < N - 14 && !(out.hill && out.steep); x++) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
      ]) {
        const line = editor.lineTiles(x, y, x + dx * 11, y + dy * 11);
        if (!line.tiles.every(([a, b]) => clear(a, b))) {
          continue;
        }
        const asIs = editor.planNetOn('power', line.tiles, line.alongX, false, [], null);
        if (asIs.ok) {
          continue;
        }
        const plan = editor.planNet('power', line.tiles, line.alongX);
        // the game refuses only a line whose ends lie too far apart in height for its length:
        // look for one of four tiles
        const short = editor.lineTiles(x, y, x + dx * 3, y + dy * 3, 'power');
        if (!out.steep && short.tiles.every(([a, b]) => clear(a, b))) {
          const tried = editor.planNet('power', short.tiles, short.alongX);
          if (!tried.ok && /too steep/.test(tried.why)) {
            out.steep = { from: short.tiles[0], to: short.tiles[3] };
          }
        }
        const slopes = [...plan.set.values()].map((piece) => editor.powerSlope(piece));
        if (
          !out.hill &&
          plan.ok &&
          plan.land.length >= 4 &&
          slopes.some((slope) => slope && slope.pylon) &&
          slopes.some((slope) => slope && !slope.pylon)
        ) {
          out.hill = { from: line.tiles[0], to: line.tiles[11] };
        }
      }
    }
  }
  return out;
});
check(spot.hill && spot.steep, 'a line over a rough hill, and a cliff', spot);
const { hill, steep } = spot;
console.log('power line from', hill.from.join(','), 'to', hill.to.join(','));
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
await centre((hill.from[0] + hill.to[0]) / 2, (hill.from[1] + hill.to[1]) / 2);
await frame();
await p.screenshot({ path: S + '/shots/power-slope-1-before.png' });
const before = await info();

await p.keyboard.press('4');
await frame();
await click(hill.from[0], hill.from[1]);
await hover(hill.to[0], hill.to[1]);
const tip = await text('tip');
// the preview's pieces on the line itself (it also shows the pieces beside the line again)
const ghosts = await p.evaluate(
  ([from, to]) =>
    window.sc3k.preview.ghosts
      .filter((g) => g.x >= from[0] && g.x <= to[0] && g.y >= from[1] && g.y <= to[1])
      .map((g) => [g.x, g.y, g.id, g.rot])
      .sort()
      .join(';'),
  [hill.from, hill.to],
);
await p.screenshot({ path: S + '/shots/power-slope-2-preview.png' });
await p.mouse.down();
await p.mouse.up();
await frame();
let i = await info();
check(
  /12 tiles, the ground will be reshaped\s+\$60/.test(tip),
  'the tooltip prices twelve tiles and says the ground will be reshaped',
  tip,
);
check(
  i.pieces === before.pieces + 12 &&
    before.funds - i.funds === 60 &&
    i.land !== before.land &&
    /Power line laid on 12 tiles, the ground reshaped under it for \$60/.test(i.status),
  'twelve tiles of power line laid over the hill for $60',
  i,
);
const laid = await p.evaluate(
  ([from, to]) => {
    const editor = window.sc3k.editor;
    const line = editor.lineTiles(from[0], from[1], to[0], to[1]);
    const at = (x, y) => {
      const n = editor.pieceAt(x, y);
      return n && { id: n.id, rot: n.pos >>> 30, z: n.z };
    };
    const [sx, sy] = line.alongX ? [1, 0] : [0, 1];
    let pylons = 0;
    let wires = 0;
    let ends = true;
    const fit = line.tiles.every(([x, y]) => {
      const h = editor.corners(x, y);
      const lo = Math.min(...h);
      const hi = Math.max(...h);
      const piece = at(x, y);
      const slope = editor.powerSlope(piece);
      if (slope) {
        pylons += slope.pylon ? 1 : 0;
        wires += slope.pylon ? 0 : 1;
        const sloping = (side) => !!editor.powerSlope(at(x + side * sx, y + side * sy));
        ends = ends && (slope.pylon || (sloping(-1) && sloping(1)));
      }
      return (
        piece.z === h[0] &&
        (hi === lo
          ? !slope
          : !!slope &&
            slope.rise === hi - lo &&
            (slope.axis === 'x') === line.alongX &&
            h[0] !== h[2] &&
            h.every((v) => v === lo || v === hi) &&
            h.filter((v) => v === hi).length === 2)
      );
    });
    return {
      pieces: line.tiles
        .map(([x, y]) => {
          const n = editor.pieceAt(x, y);
          return [x, y, n.id, n.pos >>> 30];
        })
        .sort()
        .join(';'),
      fit,
      pylons,
      wires,
      ends,
    };
  },
  [hill.from, hill.to],
);
check(ghosts === laid.pieces, 'the pieces laid are the ones previewed', [ghosts, laid.pieces]);
check(
  laid.fit && laid.pylons > 0 && laid.wires > 0,
  'every piece lies on level ground or an even slope, with pylons and bare wire on the slopes',
  laid,
);
check(laid.ends, 'a pylon stands at the top and the foot of every slope', laid);
await hover(hill.from[0], hill.from[1]);
check((await redraw()) === 0, 'the picture matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/power-slope-3-after.png' });
await p.keyboard.press('e');
await frame();
await centre((hill.from[0] + hill.to[0]) / 2, (hill.from[1] + hill.to[1]) / 2);
await frame();
check((await redraw()) === 0, 'and again with the view turned a quarter');
await p.screenshot({ path: S + '/shots/power-slope-4-turned.png' });
await p.keyboard.press('q');
await frame();
await centre((hill.from[0] + hill.to[0]) / 2, (hill.from[1] + hill.to[1]) / 2);
await frame();

// undo puts the ground back as well as the line
await p.keyboard.press('Meta+z');
await frame();
i = await info();
if (i.pieces !== before.pieces) {
  await p.keyboard.press('Control+z');
  await frame();
  i = await info();
}
check(
  i.pieces === before.pieces && i.land === before.land && i.funds === before.funds,
  'undo takes the line up and puts the ground and the money back',
  i,
);
check((await redraw()) === 0, 'the picture after undo matches a redraw from nothing');

// ends too far apart in height: the tooltip says so and nothing is laid
await centre((steep.from[0] + steep.to[0]) / 2, (steep.from[1] + steep.to[1]) / 2);
await frame();
await p.keyboard.press('4');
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
