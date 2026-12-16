// Road and rail tunnels in the browser, at Retina scale with part-pixel pointer positions
// (docs/systems/TUNNEL-NOTES.md).  In Farmsville a line of three tiles is found that stops on the
// foot of a steep hill, where the game would offer a tunnel.  With the Road tool the tooltip says
// the engineers offer one and what it costs, and the click lays nothing: the engineers ask, as in
// the game.  "No tunnel" leaves the hill alone.  "Build the tunnel" lays the line, a mouth at each
// end of the tunnel on ground shaped as the game shapes it and a tile of road beyond, for the
// game's price; trips can take it; the picture matches a redraw from nothing in two rotations; undo
// puts everything back.  The Rail tool bores the same tunnel, and the bulldozer on one mouth takes
// both. A line across water to a hill asks about the bridge first, then about the tunnel.
// usage: python3 serve.py, then node tests/tunnel.mjs [page] [output dir]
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
      pieces: s.city.nets[0].length,
      funds: s.city.funds,
      land,
      status: document.getElementById('status').textContent,
      asking: !document.getElementById('ask').hidden,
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
// three dry tiles in a straight line, clear of anything built, that stop where the game would
// offer a tunnel under four to nine tiles, which both tools can bore and the city can pay for
const spot = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  const clear = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    !editor.pipeAt(x, y);
  for (let y = 20; y < N - 20; y++) {
    for (let x = 20; x < N - 20; x++) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        const tiles = [
          [x, y],
          [x + dx, y + dy],
          [x + 2 * dx, y + 2 * dy],
        ];
        const offer = editor.tunnelOffer('road', tiles, dx !== 0);
        if (!offer || offer.under < 4 || offer.under > 9) {
          continue;
        }
        const span = [];
        for (let step = -1; step <= offer.count + 1; step++) {
          span.push([tiles[2][0] + step * dx, tiles[2][1] + step * dy]);
        }
        const road = editor.planTunnel('road', tiles, dx !== 0);
        const rail = editor.planTunnel('rail', tiles, dx !== 0);
        if (
          road.ok &&
          rail.ok &&
          tiles.every(([a, b]) => clear(a, b)) &&
          span.every(([a, b]) => clear(a, b))
        ) {
          return { from: tiles[0], to: tiles[2], offer, cost: road.cost };
        }
      }
    }
  }
  return null;
});
check(!!spot, 'a line that stops on the foot of a steep hill', spot);
const { from, to, offer } = spot;
console.log(
  'line from',
  from.join(','),
  'to',
  to.join(','),
  '| tunnel to',
  offer.far.join(','),
  'under',
  offer.under,
  'tiles',
);
const dollars = (n) => '\\$' + n.toLocaleString('en-US');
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
// What stands at the two ends of the tunnel now, and whether trips can take it.
const tunnelNow = (kind) =>
  p.evaluate(
    ([kind, offer]) => {
      const s = window.sc3k;
      const editor = s.editor;
      const N = editor.N;
      const edge = (x, y, way) =>
        [
          [0, 3],
          [0, 1],
          [1, 2],
          [3, 2],
        ][way].map((corner) => editor.corners(x, y)[corner]);
      const mouth = (x, y, way) => {
        const piece = editor.pieceAt(x, y);
        const open = edge(x, y, (way + 2) & 3);
        const hill = edge(x, y, way);
        return (
          !!piece &&
          editor.kindsOf(piece.id).join() === kind &&
          !!editor.tunnelAt(x, y) &&
          piece.pos >>> 30 === (way >= 2 ? 2 : 0) &&
          piece.z === offer.lo &&
          open.every((h) => h === offer.lo) &&
          hill.every((h) => h === offer.lo + 4)
        );
      };
      const beyond = editor.pieceAt(offer.beyond[0], offer.beyond[1]);
      const net = s.sim.network();
      const near = offer.mouth[1] * N + offer.mouth[0];
      const far = offer.far[1] * N + offer.far[0];
      let over = 0;
      for (let step = 1; step < offer.count; step++) {
        over += editor.pieceAt(
          offer.mouth[0] + step * offer.step[0],
          offer.mouth[1] + step * offer.step[1],
        )
          ? 1
          : 0;
      }
      return {
        near: mouth(offer.mouth[0], offer.mouth[1], offer.way),
        far: mouth(offer.far[0], offer.far[1], (offer.way + 2) & 3),
        beyond: !!beyond && editor.kindsOf(beyond.id).join() === kind,
        trips: net.tunnels.get(near) === far && net.tunnels.get(far) === near,
        over,
      };
    },
    [kind, offer],
  );
const ghostIds = () =>
  p.evaluate(() =>
    window.sc3k.preview.ghosts
      .map((g) => [g.x, g.y, g.id, g.rot])
      .sort()
      .join(';'),
  );
const piecesOn = (tiles) =>
  p.evaluate(
    (tiles) =>
      tiles
        .map(([x, y]) => {
          const n = window.sc3k.editor.pieceAt(x, y);
          return [x, y, n && n.id, n && n.pos >>> 30];
        })
        .sort()
        .join(';'),
    tiles,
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
const middle = [(to[0] + offer.far[0]) / 2, (to[1] + offer.far[1]) / 2];
const laidTiles = [
  from,
  [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2],
  to,
  offer.far,
  offer.beyond,
];
await centre(...middle);
await frame();
await p.screenshot({ path: S + '/shots/tunnel-1-before.png' });
const before = await info();

// the Road tool: the offer in the tooltip, and the question on the click
await p.click('button[data-tool=road]');
await frame();
await click(from[0], from[1]);
await hover(to[0], to[1]);
let tip = await text('tip');
const ghosts = await ghostIds();
await p.screenshot({ path: S + '/shots/tunnel-2-preview.png' });
check(
  new RegExp(
    '3 tiles, the engineers offer a tunnel under ' +
      offer.under +
      ' tiles\\s+' +
      dollars(spot.cost),
  ).test(tip),
  'the tooltip says the engineers offer a tunnel and what the line and the tunnel cost',
  tip,
);
await p.mouse.down();
await p.mouse.up();
await frame();
let i = await info();
let question = await text('asktext');
check(
  i.asking &&
    i.pieces === before.pieces &&
    i.funds === before.funds &&
    new RegExp(
      'a tunnel under ' +
        offer.under +
        ' tiles here\\. +Do you want to construct a tunnel for ' +
        dollars(offer.cost) +
        '\\?',
    ).test(question),
  'the click lays nothing: the engineers ask whether to construct the tunnel, with its price',
  [i, question],
);
await p.screenshot({ path: S + '/shots/tunnel-3-question.png' });

// "No tunnel": the line goes over the hill if it can, and no mouth is built
await p.click('#askno');
await frame();
i = await info();
let now = await tunnelNow('road');
check(
  !i.asking &&
    !now.near &&
    !now.far &&
    /laid on 3 tiles|No tunnel, and nothing laid/.test(i.status),
  'the answer "No tunnel" builds no tunnel',
  [i, now],
);
if (i.pieces !== before.pieces) {
  i = await undo(before.pieces);
}
check(i.pieces === before.pieces && i.land === before.land, 'the hill is as it was', i);

// "Build the tunnel"
await p.click('button[data-tool=road]');
await frame();
await click(from[0], from[1]);
await click(to[0], to[1]);
await p.click('#askyes');
await frame();
i = await info();
now = await tunnelNow('road');
check(
  !i.asking &&
    i.pieces === before.pieces + 5 &&
    before.funds - i.funds === spot.cost &&
    spot.cost === offer.under * 1000 + 30 &&
    new RegExp(
      'Road laid on 5 tiles, with a tunnel under ' +
        offer.under +
        ' tiles for ' +
        dollars(spot.cost),
    ).test(i.status),
  'the answer "Build the tunnel" lays the line and the tunnel for $1,000 a tile under the hill',
  i,
);
check(
  now.near && now.far && now.beyond && now.over === 0,
  'a mouth at each end on ground that rises by 4 to the hill, a tile of road beyond, nothing over the tunnel',
  now,
);
check(now.trips, 'a trip can take the tunnel both ways', now);
check(ghosts === (await piecesOn(laidTiles)), 'the pieces laid are the ones previewed', [
  ghosts,
  await piecesOn(laidTiles),
]);
await hover(from[0], from[1]);
check((await redraw()) === 0, 'the picture matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/tunnel-4-built.png' });
await p.keyboard.press('e');
await frame();
await centre(...middle);
await frame();
check((await redraw()) === 0, 'and again with the view turned a quarter');
await p.screenshot({ path: S + '/shots/tunnel-5-turned.png' });
await p.keyboard.press('q');
await frame();
await centre(...middle);
await frame();
i = await undo(before.pieces);
check(
  i.pieces === before.pieces && i.land === before.land && i.funds === before.funds,
  'undo takes the tunnel away and puts the ground and the money back',
  i,
);
check((await redraw()) === 0, 'the picture after undo matches a redraw from nothing');

// the same tunnel with the Rail tool, then the bulldozer on one mouth
await p.click('button[data-tool=rail]');
await frame();
await click(from[0], from[1]);
await hover(to[0], to[1]);
tip = await text('tip');
await p.mouse.down();
await p.mouse.up();
await frame();
question = await text('asktext');
await p.click('#askyes');
await frame();
i = await info();
now = await tunnelNow('rail');
check(
  /the engineers offer a tunnel under/.test(tip) &&
    /Do you want to construct a tunnel/.test(question) &&
    i.pieces === before.pieces + 5 &&
    /Rail laid on 5 tiles, with a tunnel under/.test(i.status) &&
    now.near &&
    now.far &&
    now.beyond &&
    now.trips,
  'the Rail tool bores the same tunnel',
  [tip, question, i, now],
);
await hover(from[0], from[1]);
check((await redraw()) === 0, 'the picture with the rail tunnel matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/tunnel-6-rail.png' });
await p.click('button[data-tool=bulldoze]');
await frame();
// the near mouth: the far one is seen from behind here, with the hill standing before it
await click(to[0], to[1]);
i = await info();
now = await tunnelNow('rail');
check(
  i.pieces === before.pieces + 3 && !now.near && !now.far && /2 things cleared/.test(i.status),
  'the bulldozer on one mouth takes both',
  [i, now],
);

// A line across water to the foot of a hill: the engineers ask about the bridge first and then
// about the tunnel, as the game's drag routine does (SIMNTWRK.DLL 0x10014d9e, then 0x10014fa3).
// "No bridge" lays nothing; "Build the bridge" goes on to the tunnel, and "Build the tunnel" lays
// the line with both.
const span = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  for (let y = 2; y < N - 2; y++) {
    for (let x = 2; x < N - 2; x++) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        const [tx, ty] = [x + 16 * dx, y + 16 * dy];
        if (!editor.inside(tx, ty) || editor.pieceAt(x, y)) {
          continue;
        }
        const line = editor.lineTiles(x, y, tx, ty, 'road');
        const plan = editor.planTunnel('road', line.tiles, line.alongX);
        if (plan && plan.ok && plan.bridges && plan.bridges.length) {
          return {
            from: [x, y],
            to: [tx, ty],
            far: plan.tunnel.far,
            cost: plan.cost,
            bridgeCost: plan.bridgeCost,
          };
        }
      }
    }
  }
  return null;
});
check(!!span, 'a line across water to the foot of a hill is found', span);
if (span) {
  const ends = () =>
    p.evaluate(
      ([to, far]) => {
        const editor = window.sc3k.editor;
        const mouth = ([x, y]) => {
          const piece = editor.pieceAt(x, y);
          return !!piece && editor.tunnelAt(x, y) !== null;
        };
        return { near: mouth(to), far: mouth(far) };
      },
      [span.to, span.far],
    );
  // the tool first, then the line's middle in the view below the panels and the help over it (with
  // the game's UI folder the help pill can stand over the line's far end)
  await p.click('button[data-tool=road]');
  await frame();
  await p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(x, y);
      const view = document.getElementById('view').getBoundingClientRect();
      const help = document.getElementById('help').getBoundingClientRect();
      const top = Math.max(0, help.bottom - view.top);
      s.cam.x = Math.round(px - view.width / 2);
      s.cam.y = Math.round(py - (top + view.height) / 2);
      s.dirty = true;
    },
    [(span.from[0] + span.to[0]) / 2, (span.from[1] + span.to[1]) / 2],
  );
  await frame();
  const start = await info();
  await click(span.from[0], span.from[1]);
  await click(span.to[0], span.to[1]);
  await frame();
  question = await text('asktext');
  i = await info();
  check(
    i.asking &&
      i.pieces === start.pieces &&
      new RegExp('Bridge construction costs will be ' + dollars(span.bridgeCost)).test(question),
    "the engineers ask about the bridge first, at the bridge's price",
    [i, question],
  );
  await p.click('#askno');
  await frame();
  i = await info();
  check(
    !i.asking && i.pieces === start.pieces && i.funds === start.funds,
    'the answer "No bridge" lays nothing, as the game drops the whole drag',
    i,
  );
  await click(span.from[0], span.from[1]);
  await click(span.to[0], span.to[1]);
  await p.click('#askyes');
  await frame();
  question = await text('asktext');
  i = await info();
  check(
    i.asking && i.pieces === start.pieces && /Do you want to construct a tunnel/.test(question),
    'the answer "Build the bridge" goes on to the tunnel\'s question',
    [i, question],
  );
  await p.click('#askyes');
  await frame();
  i = await info();
  now = await ends();
  check(
    !i.asking &&
      i.pieces > start.pieces &&
      start.funds - i.funds === span.cost &&
      /with a tunnel under/.test(i.status) &&
      now.near &&
      now.far,
    'the answer "Build the tunnel" lays the line with its bridge and its tunnel, at both prices',
    [i, now, span],
  );
  check((await redraw()) === 0, 'the picture with the bridge and the tunnel matches a redraw');
  i = await undo(start.pieces);
  check(
    i.pieces === start.pieces && i.funds === start.funds && i.land === start.land,
    'undo takes the bridge and the tunnel away',
    i,
  );
}

console.log(errs.length ? 'console errors: ' + JSON.stringify(errs) : 'no console errors');
console.log(fails || errs.length ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails || errs.length ? 1 : 0);
