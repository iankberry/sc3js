// A water pipe over rough ground in the browser, at Retina scale with part-pixel pointer positions.
// In Farmsville a pumping station is built on level ground beside the river, at a spot where the
// way to it from the plain runs down a bank no pipe piece fits.  The Water pipe tool lays the pipe
// all the same: the tooltip says the ground will be reshaped, the pieces laid are the ones
// previewed, each lies on level ground or an even slope of 1 or 2, the pipe joins the pump, the
// picture matches a redraw from nothing underground and on the surface, and undo puts the ground
// back.  Pipes over slopes, on dry ground and across the river, are drawn in one piece in every
// rotation.  Where the ends of a line lie too far apart in height to reshape the ground between
// them (the game's only such refusal) the tooltip says so and nothing is laid.
// usage: python3 serve.py, then node tests/pipe-slope.mjs [page] [output dir]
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
      pipes: s.city.nets[1].length,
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
// a level tile beside the river for the pump, with ten dry tiles in a straight line to it that
// the ground as it lies refuses and that are clear of anything built; and a line of four whose
// ends lie too far apart in height to reshape the ground between them
const spot = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  const clear = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    !editor.pipeAt(x, y);
  const out = { pump: null, steep: null };
  for (let y = 14; y < N - 14 && !(out.pump && out.steep); y++) {
    for (let x = 14; x < N - 14 && !(out.pump && out.steep); x++) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        // the game refuses only a line whose ends lie too far apart in height for its length:
        // look for one of four tiles
        const short = editor.lineTiles(x + dx * 4, y + dy * 4, x + dx, y + dy);
        if (!out.steep && short.tiles.every(([a, b]) => clear(a, b))) {
          const tried = editor.planPipe(short.tiles, short.alongX);
          if (!tried.ok && /too steep/.test(tried.why)) {
            out.steep = { from: short.tiles[0], to: short.tiles[3] };
          }
        }
        const line = editor.lineTiles(x + dx * 10, y + dy * 10, x + dx, y + dy);
        if (!line.tiles.every(([a, b]) => clear(a, b))) {
          continue;
        }
        const asIs = editor.planPipeOn(line.tiles, line.alongX, false);
        const h = editor.corners(x, y);
        if (
          !out.pump &&
          clear(x, y) &&
          Math.max(...h) === Math.min(...h) &&
          editor.waterNear(x, y, 1, 1, 2) &&
          !asIs.ok
        ) {
          // with the pump standing there
          const pump = editor.catalogue().find((item) => item.fam === 12810);
          editor.free = true;
          const refused = editor.build(pump, x, y);
          const withPump = refused === null && editor.planPipe(line.tiles, line.alongX);
          if (
            withPump &&
            withPump.ok &&
            withPump.land.length >= 4 &&
            !editor.planPipeOn(line.tiles, line.alongX, false).ok
          ) {
            out.pump = { x, y, from: line.tiles[0], to: line.tiles[9] };
          }
          if (refused === null) {
            editor.undo();
          }
          editor.free = false;
        }
      }
    }
  }
  return out;
});
check(spot.pump && spot.steep, 'a riverside pump site down a rough bank, and a cliff', spot);
const { pump, steep } = spot;
console.log('pump at', pump.x, pump.y, 'pipe from', pump.from.join(','), 'to', pump.to.join(','));
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const editor = s.editor;
    editor.free = true;
    const item = editor.catalogue().find((i) => i.fam === 12810);
    if (editor.build(item, x, y) !== null) {
      throw new Error('pump refused');
    }
    editor.free = false;
    while (s.zoom < 3) {
      document.getElementById('zin').click();
    }
    afterEdit('pump built');
  },
  [pump.x, pump.y],
);
const centre = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(x, y);
      // in the middle of the view below the panels and the help over it, so that no click on the
      // line lands on them
      const view = document.getElementById('view').getBoundingClientRect();
      const help = document.getElementById('help').getBoundingClientRect();
      const top = Math.max(0, help.bottom - view.top);
      s.cam.x = Math.round(px - view.width / 2);
      s.cam.y = Math.round(py - (top + view.height) / 2);
      s.dirty = true;
    },
    [x, y],
  );
// the tool first, so that the line is centred below its help
await p.keyboard.press('9');
await frame();
await centre((pump.from[0] + pump.to[0]) / 2, (pump.from[1] + pump.to[1]) / 2);
await frame();
await p.screenshot({ path: S + '/shots/pipe-slope-1-before.png' });
const before = await info();

await click(pump.from[0], pump.from[1]);
await hover(pump.to[0], pump.to[1]);
const tip = await text('tip');
const ghosts = await p.evaluate(() =>
  window.sc3k.preview.ghosts
    .map((g) => [g.x, g.y, g.id, g.rot])
    .sort()
    .join(';'),
);
await p.screenshot({ path: S + '/shots/pipe-slope-2-preview.png' });
await p.mouse.down();
await p.mouse.up();
await frame();
let i = await info();
check(
  /10 tiles, the ground will be reshaped\s+\$50/.test(tip),
  'the tooltip prices ten tiles and says the ground will be reshaped',
  tip,
);
check(
  i.pipes === before.pipes + 10 &&
    before.funds - i.funds === 50 &&
    i.land !== before.land &&
    /Water pipe laid on 10 tiles, the ground reshaped under it for \$50/.test(i.status),
  'ten tiles of pipe laid down the bank for $50',
  i,
);
const laid = await p.evaluate(
  ([from, to]) => {
    const editor = window.sc3k.editor;
    const line = editor.lineTiles(from[0], from[1], to[0], to[1]);
    const SLOPES = [0x2d7f, 0x2d80, 0x2d81, 0x2d82];
    return {
      pieces: line.tiles
        .map(([x, y]) => {
          const n = editor.pipeAt(x, y);
          return [x, y, n.id, n.pos >>> 30];
        })
        .sort()
        .join(';'),
      fit: line.tiles.every(([x, y]) => {
        const h = editor.corners(x, y);
        const lo = Math.min(...h);
        const hi = Math.max(...h);
        const sloped = SLOPES.includes(editor.pipeAt(x, y).id);
        return (
          editor.pipeAt(x, y).z === h[0] &&
          (hi === lo
            ? !sloped
            : sloped &&
              hi - lo <= 2 &&
              h[0] !== h[2] &&
              h.every((v) => v === lo || v === hi) &&
              h.filter((v) => v === hi).length === 2)
        );
      }),
      slopes: line.tiles.filter(([x, y]) => SLOPES.includes(editor.pipeAt(x, y).id)).length,
      end: editor.pipeAt(to[0], to[1]).id,
    };
  },
  [pump.from, pump.to],
);
check(ghosts === laid.pieces, 'the pipes laid are the ones previewed', [ghosts, laid.pieces]);
check(
  laid.fit && laid.slopes > 0,
  'every pipe lies on level ground or an even slope, and some of them slope',
  laid,
);
check(
  ![0x465c, 0x4660].includes(laid.end),
  'the pipe joins the pump: its last piece is not an end piece',
  laid.end.toString(16),
);
await hover(pump.from[0], pump.from[1]);
check((await redraw()) === 0, 'the underground picture matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/pipe-slope-3-underground.png' });
await p.keyboard.press('1');
await p.evaluate(() => {
  if (window.sc3k.under) {
    document.getElementById('under').click();
  }
});
await frame();
check((await redraw()) === 0, 'the surface picture matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/pipe-slope-4-after.png' });

// undo puts the ground back as well as the pipe
await p.keyboard.press('Meta+z');
await frame();
i = await info();
if (i.pipes !== before.pipes) {
  await p.keyboard.press('Control+z');
  await frame();
  i = await info();
}
check(
  i.pipes === before.pipes && i.land === before.land && i.funds === before.funds,
  'undo takes the pipe up and puts the ground and the money back',
  i,
);
check((await redraw()) === 0, 'the picture after undo matches a redraw from nothing');

// A pipe over a slope is drawn in one piece.  Eight lines of twelve tiles, toward each side of the
// map over dry ground and across the river, are laid on reshaped ground with at least two sloping
// pieces each.  In each of the four rotations the picture with the pipe is held against the picture
// without it: what differs is the pipe, and it must be one unbroken shape.
await p.keyboard.press('1');
const lines = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  const SLOPES = [0x2d7f, 0x2d80, 0x2d81, 0x2d82];
  const clear = (x, y) =>
    editor.inside(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    !editor.pipeAt(x, y);
  const found = [];
  editor.free = true;
  for (const wet of [false, true]) {
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      search: for (let y = 16; y < N - 16; y += 2) {
        for (let x = 16; x < N - 16; x += 2) {
          const line = editor.lineTiles(x, y, x + dx * 11, y + dy * 11);
          if (
            !line.tiles.every(([a, b]) => clear(a, b)) ||
            line.tiles.some(([a, b]) => editor.wet(a, b)) !== wet
          ) {
            continue;
          }
          const plan = editor.planPipe(line.tiles, line.alongX);
          const slopes = [...plan.set.values()].filter((v) => v && SLOPES.includes(v.id)).length;
          if (plan.ok && plan.land.length && slopes >= 2) {
            found.push({ wet, from: line.tiles[0], to: line.tiles[11], slopes });
            break search;
          }
        }
      }
    }
  }
  editor.free = false;
  return found;
});
check(lines.length === 8, 'a rough line toward each side of the map, dry and across water', lines);
for (const line of lines) {
  const parts = await p.evaluate(async ({ from, to }) => {
    const s = window.sc3k;
    const editor = s.editor;
    const canvas = document.getElementById('view');
    const g = canvas.getContext('2d');
    const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    document.getElementById('tip').style.display = 'none';
    const grab = async () => {
      s.preview = null;
      s.scenes.clear();
      setScene();
      cache.img = null;
      const [px, py] = s.scene.tileToScreen((from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
      s.cam.x = Math.round(px - 748);
      s.cam.y = Math.round(py - 470);
      s.dirty = true;
      await two();
      await two();
      return g.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const tiles = editor.lineTiles(from[0], from[1], to[0], to[1]);
    editor.free = true;
    const laid = editor.layPipe(tiles.tiles, tiles.alongX);
    editor.free = false;
    if (!laid.ok) {
      return [laid.why];
    }
    if (!s.under) {
      document.getElementById('under').click();
    }
    const counts = [];
    for (let turn = 0; turn < 4; turn++) {
      const withPipe = await grab();
      const pipes = s.city.nets[1];
      s.city.nets[1] = pipes.filter((n) => !tiles.tiles.some(([x, y]) => n.x === x && n.y === y));
      editor.reindex();
      const without = await grab();
      s.city.nets[1] = pipes;
      editor.reindex();
      // the pixels the pipe covers, and how many separate shapes they make (specks left out)
      const w = canvas.width;
      const h = canvas.height;
      const mask = new Uint8Array(w * h);
      for (let i = 0; i < mask.length; i++) {
        mask[i] =
          withPipe[4 * i] !== without[4 * i] ||
          withPipe[4 * i + 1] !== without[4 * i + 1] ||
          withPipe[4 * i + 2] !== without[4 * i + 2]
            ? 1
            : 0;
      }
      let shapes = 0;
      const stack = [];
      for (let i = 0; i < mask.length; i++) {
        if (mask[i] !== 1) {
          continue;
        }
        let size = 0;
        stack.push(i);
        mask[i] = 2;
        while (stack.length) {
          const k = stack.pop();
          size++;
          const x = k % w;
          const y = (k - x) / w;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx] === 1) {
                mask[ny * w + nx] = 2;
                stack.push(ny * w + nx);
              }
            }
          }
        }
        if (size >= 40) {
          shapes++;
        }
      }
      counts.push(shapes);
      document.getElementById('rr').click();
      await two();
    }
    editor.undo();
    s.scenes.clear();
    setScene();
    return counts;
  }, line);
  check(
    parts.length === 4 && parts.every((n) => n === 1),
    'a pipe ' +
      (line.wet ? 'across water' : 'over dry ground') +
      ' from ' +
      line.from.join(',') +
      ' to ' +
      line.to.join(',') +
      ' (' +
      line.slopes +
      ' sloping pieces) is one unbroken shape in each rotation',
    parts,
  );
}
await p.evaluate(() => {
  if (window.sc3k.under) {
    document.getElementById('under').click();
  }
});
await frame();
i = await info();
check(
  i.pipes === before.pipes && i.land === before.land,
  'the city is as it was after those pipes are undone',
  i,
);

// ends too far apart in height: the tooltip says so and nothing is laid
await p.keyboard.press('9');
await frame();
await centre((steep.from[0] + steep.to[0]) / 2, (steep.from[1] + steep.to[1]) / 2);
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
  i.pipes === before.pipes && i.land === before.land && /Nothing laid/.test(i.status),
  'and nothing is laid there',
  i,
);

console.log(errs.length ? 'console errors: ' + JSON.stringify(errs) : 'no console errors');
console.log(fails || errs.length ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails || errs.length ? 1 : 0);
