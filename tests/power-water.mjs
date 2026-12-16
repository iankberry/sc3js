// A power line across water in the browser, at Retina scale with part-pixel pointer positions.
// In Farmsville a straight line is found that crosses the river with dry land at both ends and at
// least six tiles of water between, so that a pylon stands in it.  The Power line tool lays it: the
// tooltip names the water crossing and prices it, the engineers name the price of the pylons'
// platforms and ask before anything is laid, the pieces laid are the ones previewed, a shore
// piece stands at each end on a level tile 1 above the water with wire and pylons between at the
// water's level, the picture matches a redraw from nothing in two rotations, one click of the
// bulldozer takes the whole crossing, and undo puts everything back.  A diagonal line across the
// water is refused with the reason.
// usage: python3 serve.py, then node tests/power-water.mjs [page] [output dir]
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
      asking: !document.getElementById('ask').hidden,
      ask: document.getElementById('asktext').textContent,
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
// a stretch of six to twelve wet tiles with five clear dry tiles at each end
const spot = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  const clear = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    !editor.pipeAt(x, y);
  for (let y = 14; y < N - 30; y++) {
    for (let x = 14; x < N - 30; x++) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
      ]) {
        if (!clear(x, y) || !editor.wet(x + dx, y + dy)) {
          continue;
        }
        let w = 1;
        while (editor.wet(x + dx * (w + 1), y + dy * (w + 1))) {
          w++;
        }
        const from = [x - 4 * dx, y - 4 * dy];
        const to = [x + dx * (w + 5), y + dy * (w + 5)];
        const line = editor.lineTiles(from[0], from[1], to[0], to[1]);
        // open water, not its edge: all but the first and last wet tiles are wholly under it
        const deep = line.tiles.filter(([a, b]) =>
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ].every(
            ([cx, cy]) =>
              window.sc3k.city.landAt(a + cx, b + cy) < window.sc3k.city.waterAt(a + cx, b + cy),
          ),
        ).length;
        if (
          w < 6 ||
          w > 12 ||
          deep < w - 2 ||
          line.tiles.some(([a, b]) => !clear(a, b) && !editor.wet(a, b)) ||
          line.tiles.some(([a, b]) => editor.pieceAt(a, b))
        ) {
          continue;
        }
        const plan = editor.planNet('power', line.tiles, line.alongX);
        if (plan.ok && plan.bridges.length === 1 && plan.bridges[0].tiles >= 6) {
          return {
            from,
            to,
            tiles: line.tiles.length,
            over: plan.bridges[0].tiles,
            cost: plan.cost,
          };
        }
      }
    }
  }
  return null;
});
check(!!spot, 'a line across the river with dry land at both ends', spot);
console.log(
  'power line from',
  spot.from.join(','),
  'to',
  spot.to.join(','),
  'over',
  spot.over,
  'tiles between the shore pieces',
);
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
const middle = [(spot.from[0] + spot.to[0]) / 2, (spot.from[1] + spot.to[1]) / 2];
// the tool first, so that the line is centred below its help
await p.keyboard.press('4');
await frame();
await centre(...middle);
await frame();
await p.screenshot({ path: S + '/shots/power-water-1-before.png' });
const before = await info();

await click(spot.from[0], spot.from[1]);
await hover(spot.to[0], spot.to[1]);
const tip = await text('tip');
// the preview's pieces on the line itself
const ghosts = await p.evaluate(
  ([from, to]) => {
    const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])];
    const [y0, y1] = [Math.min(from[1], to[1]), Math.max(from[1], to[1])];
    return window.sc3k.preview.ghosts
      .filter((g) => g.x >= x0 && g.x <= x1 && g.y >= y0 && g.y <= y1)
      .map((g) => [g.x, g.y, g.id, g.rot])
      .sort()
      .join(';');
  },
  [spot.from, spot.to],
);
await p.screenshot({ path: S + '/shots/power-water-2-preview.png' });
await p.mouse.down();
await p.mouse.up();
await frame();
let i = await info();
const price = '\\$' + spot.cost.toLocaleString('en-US');
// the crossing at the game's price for a tile of bridge; the shore pieces and the two tiles behind
// each come with it
const platforms = 100 * spot.over;
check(
  new RegExp(spot.tiles + ' tiles, with a water crossing over ' + spot.over + '\\s+' + price).test(
    tip,
  ) && spot.cost === platforms + 5 * (spot.tiles - spot.over - 6),
  'the tooltip names the water crossing and prices it at $100 a tile of water, $5 a tile beyond',
  tip,
);
check(
  i.asking &&
    i.ask ===
      'Construction of platforms for high-tension power lines will be $' +
        platforms.toLocaleString('en-US') +
        '.  Do you wish to build?' &&
    i.pieces === before.pieces &&
    i.funds === before.funds &&
    i.land === before.land,
  'the click lays nothing: the engineers name the price of the platforms and ask',
  i,
);
await p.screenshot({ path: S + '/shots/power-water-2-question.png' });
await p.click('#askyes');
await frame();
i = await info();
check(
  i.pieces === before.pieces + spot.tiles &&
    before.funds - i.funds === spot.cost &&
    new RegExp(
      'Power line laid on ' + spot.tiles + ' tiles, with a water crossing over ' + spot.over,
    ).test(i.status),
  'the line is laid across the water',
  i,
);
const laid = await p.evaluate(
  ([from, to]) => {
    const editor = window.sc3k.editor;
    const line = editor.lineTiles(from[0], from[1], to[0], to[1]);
    const tiles = line.tiles.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const parts = tiles.map(([x, y]) => {
      const n = editor.pieceAt(x, y);
      return { x, y, n, part: editor.bridgePiece(n.id, n.pos >>> 30) };
    });
    const crossing = parts.filter((q) => q.part);
    const shores = crossing.filter((q) => q.part.ramp);
    const span = crossing.filter((q) => !q.part.ramp);
    const level = editor.bridgeLevel(
      span.map((q) => [q.x, q.y]),
      line.alongX,
    );
    return {
      pieces: tiles
        .map(([x, y]) => {
          const n = editor.pieceAt(x, y);
          return [x, y, n.id, n.pos >>> 30];
        })
        .sort()
        .join(';'),
      shores: shores.length,
      ends: crossing[0].part.ramp && crossing[crossing.length - 1].part.ramp,
      shoresLevel: shores.every(
        (q) => q.n.z === level + 1 && editor.corners(q.x, q.y).every((v) => v === level + 1),
      ),
      span: span.length,
      spanLevel: span.every((q) => q.n.z === level),
      pylons: span.filter((q) => [0x3ebd, 0x3ebe, 0x3ec0].includes(q.n.id)).length,
      wet: tiles.filter(([x, y]) => editor.wet(x, y)).length,
      wetCovered: tiles.every(
        ([x, y]) => !editor.wet(x, y) || span.some((q) => q.x === x && q.y === y),
      ),
      water: span[Math.floor(span.length / 2)],
    };
  },
  [spot.from, spot.to],
);
check(ghosts === laid.pieces, 'the pieces laid are the ones previewed', [ghosts, laid.pieces]);
check(
  laid.shores === 2 && laid.ends && laid.shoresLevel,
  'a shore piece stands at each end on a level tile 1 above the water',
  laid,
);
check(
  laid.span === spot.over &&
    laid.spanLevel &&
    laid.wetCovered &&
    laid.pylons === 2 * Math.floor(spot.over / 6),
  'wire crosses the water between them at its level, with a pylon and a set of marker balls for every six tiles',
  laid,
);
await hover(spot.from[0], spot.from[1]);
check((await redraw()) === 0, 'the picture matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/power-water-3-after.png' });
await p.keyboard.press('e');
await frame();
await centre(...middle);
await frame();
check((await redraw()) === 0, 'and again with the view turned a quarter');
await p.screenshot({ path: S + '/shots/power-water-4-turned.png' });
await p.keyboard.press('q');
await frame();
await centre(...middle);
await frame();

// one click of the bulldozer on the water takes the whole crossing, shore pieces included
await p.click('button[data-tool=bulldoze]');
await frame();
await click(laid.water.x, laid.water.y);
i = await info();
check(
  i.pieces === before.pieces + spot.tiles - spot.over - 2,
  'one click of the bulldozer takes the crossing and its shore pieces',
  i,
);
check((await redraw()) === 0, 'the picture after the bulldozer matches a redraw from nothing');
const undo = async (pieces) => {
  await p.keyboard.press('Meta+z');
  await frame();
  if ((await info()).pieces !== pieces) {
    await p.keyboard.press('Control+z');
    await frame();
  }
  return info();
};
i = await undo(before.pieces + spot.tiles);
check(i.pieces === before.pieces + spot.tiles, 'undo puts the crossing back', i);
i = await undo(before.pieces);
check(
  i.pieces === before.pieces && i.land === before.land && i.funds === before.funds,
  'undo again takes the line up and puts the banks and the money back',
  i,
);
check((await redraw()) === 0, 'the picture after undo matches a redraw from nothing');

// a diagonal line across the water: refused, with the reason
await p.keyboard.press('4');
await frame();
const far = await p.evaluate(
  ([from, to]) => {
    const editor = window.sc3k.editor;
    const alongX = from[1] === to[1];
    const way = Math.sign(alongX ? to[0] - from[0] : to[1] - from[1]);
    for (let k = 6; k < 16; k++) {
      for (const side of [1, -1]) {
        const end = alongX
          ? [from[0] + k * way, from[1] + k * side]
          : [from[0] + k * side, from[1] + k * way];
        const line = editor.lineTiles(from[0], from[1], end[0], end[1]);
        const plan = editor.planNet('power', line.tiles, line.alongX);
        if (line.diagonal && /has to run straight/.test(plan.why)) {
          return end;
        }
      }
    }
    return null;
  },
  [spot.from, spot.to],
);
await click(spot.from[0], spot.from[1]);
await hover(far[0], far[1]);
const refusal = await text('tip');
await p.keyboard.press('Escape');
await frame();
check(
  /a water crossing has to run straight, from dry land to dry land/i.test(refusal),
  'a diagonal line across the water is refused with the reason',
  refusal,
);

console.log(errs.length ? 'console errors: ' + JSON.stringify(errs) : 'no console errors');
console.log(fails || errs.length ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails || errs.length ? 1 : 0);
