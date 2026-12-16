// Highways in the browser, at Retina scale with part-pixel pointer positions
// (docs/systems/HIGHWAY-NOTES.md).  On an empty level stretch of Farmsville the Highway tool (button and H
// key) lays two lanes for the game's price, with the pieces it previewed; a road drawn across
// passes under both lanes; the tool set to On-ramp builds a ramp in a corner of that crossing and
// refuses one away from it; a second highway across the first and the On-ramp tool in a corner
// between them build a quarter of the interchange; trips can use the ramp; the picture matches a
// redraw from nothing in two rotations; the preview of more highway is drawn behind the highway it
// joins; the bulldozer takes the piece whose roadway is under the pointer, and an on-ramp whole;
// undo puts everything back.  Then a highway is drawn up to a steep hill: the engineers ask, "No tunnel" bores none and
// "Build the tunnel" builds the mouths in both lanes.  Last a highway is drawn across the river:
// the engineers name the price of the bridge, $1,000 a tile of its length, and ask; "No bridge"
// lays nothing and "Build the bridge" builds it in both lanes.
// usage: python3 serve.py, then node tests/highway.mjs [page] [output dir]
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
// The window is wide enough that every tile clicked lies clear of the tool in hand on the left and
// the side panel on the right.
const { b, p, errs } = await openBrowser({
  viewport: { width: 2000, height: 860 },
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
// where the middle of a tile's ground is in the window; with onDeck, the middle of the roadway of
// the highway that stands on it
const at = (x, y, onDeck = false) =>
  p.evaluate(
    ([x, y, onDeck]) => {
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y, onDeck);
      const b = document.getElementById('view').getBoundingClientRect();
      return [
        (q[0][0] + q[2][0]) / 2 - s.cam.x + b.left + 0.25,
        (q[0][1] + q[2][1]) / 2 - s.cam.y + b.top + 0.25,
      ];
    },
    [x, y, onDeck],
  );
const hover = async (x, y, onDeck = false) => {
  const [ax, ay] = await at(x, y, onDeck);
  await p.mouse.move(ax, ay);
  await frame();
};
const click = async (x, y, onDeck = false) => {
  await hover(x, y, onDeck);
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
      highway: s.city.nets[0].filter((piece) => s.editor.isHighway(piece.id)).length,
      funds: s.city.funds,
      land,
      tool: s.tool,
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
const ghostIds = () =>
  p.evaluate(() =>
    window.sc3k.preview.ghosts
      .map((g) => [g.x, g.y, g.id, g.rot])
      .sort()
      .join(';'),
  );
const highwayNow = () =>
  p.evaluate(() =>
    window.sc3k.city.nets[0]
      .filter((n) => window.sc3k.editor.isHighway(n.id))
      .map((n) => [n.x, n.y, n.id, n.pos >>> 30])
      .sort()
      .join(';'),
  );
const pieceAt = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const n = window.sc3k.editor.pieceAt(x, y);
      return n ? n.id.toString(16) + '.' + (n.pos >>> 30) : '-';
    },
    [x, y],
  );
// Undoes until the city has `pieces` pieces again (at most `most` times).
const undoTo = async (pieces, most = 12) => {
  for (let n = 0; n < most && (await info()).pieces !== pieces; n++) {
    const was = (await info()).status;
    await p.keyboard.press('Meta+z');
    await frame();
    if ((await info()).status === was) {
      await p.keyboard.press('Control+z');
      await frame();
    }
  }
  return info();
};
const dollars = (n) => '\\$' + n.toLocaleString('en-US');

await p.selectOption('#city', { label: 'Farmsville' });
await p.waitForFunction(
  () =>
    /Farmsville/.test(window.sc3k.name) &&
    window.sc3k.sim &&
    window.sc3k.sim.city === window.sc3k.city,
);
await frame();
// an empty level stretch of 30 tiles each way
const spot = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const { N, city } = editor;
  for (let y = 4; y < N - 34; y += 3) {
    for (let x = 4; x < N - 34; x += 3) {
      const h = city.landAt(x, y);
      let free = true;
      for (let j = 0; j <= 30 && free; j++) {
        for (let i = 0; i <= 30 && free; i++) {
          free =
            city.landAt(x + i, y + j) === h &&
            !editor.pieceAt(x + i, y + j) &&
            !editor.buildingAt(x + i, y + j) &&
            !editor.wet(x + i, y + j);
        }
      }
      if (free) {
        return [x, y];
      }
    }
  }
  return null;
});
check(!!spot, 'an empty level stretch of Farmsville', spot);
const [x, y] = spot;
await p.evaluate(() => {
  const s = window.sc3k;
  while (s.zoom < 3) {
    document.getElementById('zin').click();
  }
  afterEdit('');
});
// (the view is set so that every tile clicked below lies clear of the panels)
await centre(x + 12, y + 8);
await frame();
const before = await info();

// ----- the Highway tool: two lanes, the price in the tooltip, the pieces previewed -----
await p.keyboard.press('h');
await frame();
let i = await info();
check(
  i.tool === 'highway' &&
    (await p.evaluate(() => getComputedStyle(document.getElementById('highwaykind')).display)) !==
      'none',
  'the H key takes the Highway tool and shows its menu',
  i,
);
await p.click('button[data-tool=look]');
await p.click('button[data-tool=highway]');
await frame();
await click(x + 2, y + 10);
await hover(x + 24, y + 10);
let tip = await text('tip');
const ghosts = await ghostIds();
check(
  new RegExp('48 tiles\\s+' + dollars(48 * 150)).test(tip),
  'the tooltip says how many tiles the two lanes take and the price at $150 a tile',
  tip,
);
await p.screenshot({ path: S + '/shots/highway-1-preview.png' });
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
check(
  i.highway === 48 &&
    i.pieces === before.pieces + 48 &&
    before.funds - i.funds === 48 * 150 &&
    /Highway laid on 48 tiles/.test(i.status),
  'the click lays two lanes of 24 tiles and the city pays for them',
  i,
);
check(ghosts === (await highwayNow()), 'the pieces laid are the ones previewed', [
  ghosts,
  await highwayNow(),
]);
check(
  (await pieceAt(x + 10, y + 10)) === '3acb.2' && (await pieceAt(x + 10, y + 11)) === '3acb.0',
  'the lanes are the plain pieces, each turned its own way',
  [await pieceAt(x + 10, y + 10), await pieceAt(x + 10, y + 11)],
);

// ----- a road drawn across passes under both lanes -----
await p.click('button[data-tool=road]');
await frame();
await click(x + 8, y + 4);
await click(x + 8, y + 18);
i = await info();
check(
  (await pieceAt(x + 8, y + 10)) === '3afa.2' &&
    (await pieceAt(x + 8, y + 11)) === '3afa.0' &&
    i.highway === 48 &&
    /Road laid on 15 tiles/.test(i.status),
  'a road drawn across the highway passes under both lanes',
  [i, await pieceAt(x + 8, y + 10), await pieceAt(x + 8, y + 11)],
);

// ----- the on-ramp -----
await p.click('button[data-tool=highway]');
await p.selectOption('#highwaykind', '1');
await frame();
await hover(x + 14, y + 6);
tip = await text('tip');
check(
  /an on-ramp goes in a corner where a road passes under a highway/i.test(tip),
  'away from a crossing the tooltip says where an on-ramp goes',
  tip,
);
await hover(x + 9, y + 9);
tip = await text('tip');
check(
  new RegExp('On-ramp\\s+' + dollars(225)).test(tip),
  'in a corner of the crossing it offers an on-ramp for $225',
  tip,
);
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
const ramp = await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const found = s.editor.rampAt(x + 9, y + 9);
    const net = s.sim.network();
    return (
      found && {
        tiles: found.tiles.map(([tx, ty]) => [tx - x, ty - y]).join(' '),
        flags: found.tiles.map(([tx, ty]) => net.flags[ty * s.editor.N + tx] & 0x43),
      }
    );
  },
  [x, y],
);
check(
  i.highway === 51 &&
    /On-ramp built/.test(i.status) &&
    ramp &&
    ramp.tiles === '9,9 10,9 11,9' &&
    ['3ac5', '3ac6'].includes((await pieceAt(x + 8, y + 9)).slice(0, 4)),
  'the click builds three tiles of ramp beside the lane; the road at its foot takes its ramp piece',
  [i, ramp, await pieceAt(x + 8, y + 9)],
);
check(
  ramp && ramp.flags.join() === [0x41, 0x2, 0x2].join(),
  'a trip can turn off the road on to the ramp and from it on to the highway',
  ramp,
);

// ----- a second highway across the first, and a corner of the interchange -----
await p.selectOption('#highwaykind', '0');
await frame();
await click(x + 18, y + 2);
await click(x + 18, y + 20);
i = await info();
check(
  /Highway laid on 40 tiles/.test(i.status) && (await pieceAt(x + 17, y + 9)) === '-',
  'a second highway is laid across the first; the corners between them stay empty',
  [i, await pieceAt(x + 17, y + 9)],
);
await p.selectOption('#highwaykind', '1');
await frame();
await hover(x + 17, y + 9);
tip = await text('tip');
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
check(
  new RegExp('Interchange\\s+' + dollars(75)).test(tip) &&
    /A quarter of the interchange built/.test(i.status) &&
    (await pieceAt(x + 17, y + 9)) === '3b17.2',
  'the On-ramp tool in a corner between two highways builds a quarter of the interchange for $75',
  [tip, i, await pieceAt(x + 17, y + 9)],
);
await hover(x + 2, y + 2);
check((await redraw()) === 0, 'the picture matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/highway-2-built.png' });
await p.keyboard.press('e');
await frame();
await centre(x + 12, y + 8);
await frame();
check((await redraw()) === 0, 'and again with the view turned a quarter');
await p.screenshot({ path: S + '/shots/highway-3-turned.png' });
await p.keyboard.press('q');
await frame();
await centre(x + 12, y + 8);
await frame();

// ----- more highway, previewed from the far end, is drawn behind the highway in front of it -----
// The stretch starts on the roadway of the end tile of the second highway.  Its pieces are blocks with walls: drawn over
// everything, the end wall of the new stretch would show through the highway it joins.  So the
// roadway of the first tile that stays as it is must look the same with the new pieces previewed
// and without them.
await p.click('button[data-tool=highway]');
await p.selectOption('#highwaykind', '0');
await frame();
await click(x + 18, y + 2, true);
await hover(x + 18, y);
const joint = await p.evaluate(
  async ([lane]) => {
    const s = window.sc3k;
    const N = s.city.N;
    const preview = s.preview;
    const c = document.getElementById('view');
    const g = c.getContext('2d');
    const k = c.width / c.getBoundingClientRect().width;
    const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const ghosts = new Set(preview.ghosts.map((q) => q.y * N + q.x));
    let near = 0;
    for (const q of preview.ghosts) {
      near = Math.max(near, q.y);
    }
    // points spread over the roadway of the two lanes just in front of the new pieces
    const points = [];
    for (const tx of [lane, lane + 1]) {
      const quad = s.scene.tileQuad(tx, near + 1, true);
      const mx = (quad[0][0] + quad[2][0]) / 2;
      const my = (quad[0][1] + quad[2][1]) / 2;
      for (const corner of [null, ...quad]) {
        const px = corner ? (corner[0] + mx) / 2 : mx;
        const py = corner ? (corner[1] + my) / 2 : my;
        points.push([Math.round((px - s.cam.x) * k), Math.round((py - s.cam.y) * k)]);
      }
    }
    const look = () => points.map(([px, py]) => [...g.getImageData(px - 1, py - 1, 3, 3).data]);
    const withPreview = look();
    // the same with the tiles marked and no new pieces drawn
    preview.ghosts = [];
    s.dirty = true;
    await two();
    const without = look();
    let differ = 0;
    for (let n = 0; n < points.length; n++) {
      differ += withPreview[n].some((v, at) => v !== without[n][at]) ? 1 : 0;
    }
    return {
      why: preview.why,
      pieces: ghosts.size,
      joins: ghosts.has(near * N + lane) && ghosts.has(near * N + lane + 1),
      highway: !!s.editor.highwayAt(lane, near + 1) && !!s.editor.highwayAt(lane + 1, near + 1),
      differ,
    };
  },
  [x + 18],
);
check(
  joint.pieces > 0 && joint.joins && joint.highway && joint.differ === 0,
  'the preview of more highway does not show through the highway it joins',
  joint,
);
await p.keyboard.press('Escape');
await frame();

// ----- the bulldozer marks the piece of highway whose roadway is under the pointer -----
await p.click('button[data-tool=bulldoze]');
await frame();
await hover(x + 13, y + 11, true);
const marked = await p.evaluate(
  ([tx, ty]) => {
    const s = window.sc3k;
    const fill = s.preview && s.preview.fills[0];
    const quad = s.scene.tileQuad(tx, ty, true);
    const ground = s.scene.tileQuad(tx, ty);
    return {
      hover: s.hover,
      tiles: fill ? fill.tiles : null,
      onRoadway: !!fill && !!fill.deck,
      lift: (ground[0][1] - quad[0][1]) / s.scene.heightStep,
    };
  },
  [x + 13, y + 11],
);
check(
  marked.hover &&
    marked.hover[0] === x + 13 &&
    marked.hover[1] === y + 11 &&
    marked.tiles.length === 1 &&
    marked.onRoadway &&
    marked.lift === 4,
  'the bulldozer over a lane takes the tile whose roadway is there and marks it on the roadway',
  marked,
);
await hover(x + 13, y + 10);
const behind = await p.evaluate(() => window.sc3k.hover);
check(
  behind && behind[0] === x + 14 && behind[1] === y + 11,
  'where the ground of the far lane would be, the roadway of the near lane is seen and taken',
  behind,
);

// ----- the bulldozer takes an on-ramp whole -----
const withRamp = await info();
await click(x + 10, y + 9, true);
i = await info();
check(
  i.pieces === withRamp.pieces - 3 &&
    /3 things cleared/.test(i.status) &&
    (await pieceAt(x + 9, y + 9)) === '-' &&
    (await pieceAt(x + 11, y + 9)) === '-',
  'the bulldozer on one tile of an on-ramp takes all three',
  i,
);
check((await redraw()) === 0, 'the picture without the ramp matches a redraw from nothing');
i = await undoTo(before.pieces);
check(
  i.pieces === before.pieces && i.land === before.land && i.funds === before.funds && !i.highway,
  'undo takes it all away again and puts the money back',
  i,
);

// ----- a highway drawn up to a steep hill: the engineers ask -----
const hill = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  for (let y = 12; y < N - 12; y++) {
    for (let x = 12; x < N - 12; x++) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        const to = [x + 3 * dx, y + 3 * dy];
        const line = editor.highwayLine(x, y, to[0], to[1]);
        const plan = editor.planHighwayTunnel(line);
        if (
          !plan ||
          !plan.ok ||
          plan.tunnel.count > 8 ||
          plan.set.size !== plan.tunnel.count * 0 + 18
        ) {
          continue;
        }
        const { tunnel } = plan;
        return {
          from: [x, y],
          to,
          count: tunnel.count,
          cost: plan.cost,
          hole: tunnel.cost,
          tiles: line.tiles.length,
          mouth: tunnel.tile(0)[0],
          far: tunnel.tile(tunnel.count + 3)[0],
          middle: tunnel.tile(Math.round(tunnel.count / 2) + 1)[0],
        };
      }
    }
  }
  return null;
});
check(!!hill, 'a highway line that stops on the foot of a steep hill', hill);
console.log(
  'line from',
  hill.from.join(','),
  'to',
  hill.to.join(','),
  '| a tunnel under',
  hill.count,
  'tiles',
);
await centre(...hill.middle);
await frame();
await p.click('button[data-tool=highway]');
await p.selectOption('#highwaykind', '0');
await frame();
await click(...hill.from);
await hover(...hill.to);
tip = await text('tip');
check(
  new RegExp(
    hill.tiles +
      ' tiles, the engineers offer a tunnel under ' +
      hill.count +
      ' tiles\\s+' +
      dollars(hill.cost),
  ).test(tip),
  'the tooltip says the engineers offer a tunnel and what the highway and the tunnel cost',
  tip,
);
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
const question = await text('asktext');
check(
  i.asking &&
    i.pieces === before.pieces &&
    new RegExp(
      'a tunnel under ' +
        hill.count +
        ' tiles here\\. +Do you want to construct a tunnel for ' +
        dollars(hill.hole) +
        '\\?',
    ).test(question),
  'the click lays nothing: the engineers ask whether to construct the tunnel, with its price',
  [i, question],
);
await p.click('#askno');
await frame();
i = await info();
const mouths = () =>
  p.evaluate((hill) => {
    const s = window.sc3k;
    const whole = s.editor.highwayTunnelAt(hill.mouth[0], hill.mouth[1]);
    const net = s.sim.network();
    const N = s.editor.N;
    let ways = 0;
    for (const [tx, ty] of whole || []) {
      ways += net.tunnels.has(ty * N + tx) ? 1 : 0;
    }
    return { tiles: whole ? whole.length : 0, ways };
  }, hill);
check(
  !i.asking && (await mouths()).tiles === 0 && /laid on|No tunnel, and nothing laid/.test(i.status),
  'the answer "No tunnel" bores none',
  [i, await mouths()],
);
i = await undoTo(before.pieces);
check(i.pieces === before.pieces && i.land === before.land, 'the hill is as it was', i);
await p.click('button[data-tool=highway]');
await frame();
await click(...hill.from);
await click(...hill.to);
await p.click('#askyes');
await frame();
i = await info();
const bored = await mouths();
check(
  !i.asking &&
    before.funds - i.funds === hill.cost &&
    hill.hole === 2 * hill.count * 1000 &&
    new RegExp('Highway laid on \\d+ tiles.*, with a tunnel under ' + hill.count + ' tiles').test(
      i.status,
    ),
  'the answer "Build the tunnel" lays highway and tunnel, $1,000 a hidden tile in each lane',
  i,
);
check(
  bored.tiles === 8 && bored.ways === 4,
  'both lanes have a mouth two tiles deep at each end, and a trip can take each lane both ways',
  bored,
);
await hover(...hill.from);
check((await redraw()) === 0, 'the picture with the tunnel matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/highway-4-tunnel.png' });
await p.click('button[data-tool=bulldoze]');
await frame();
await click(...hill.mouth, true);
i = await info();
check(
  (await mouths()).tiles === 0 && /8 things cleared/.test(i.status),
  'the bulldozer on one tile of a mouth takes the whole tunnel',
  [i, await mouths()],
);
i = await undoTo(before.pieces);
check(
  i.pieces === before.pieces && i.land === before.land && i.funds === before.funds,
  'undo puts the hill and the money back',
  i,
);

// ----- a highway drawn across water: the engineers ask before the bridge -----
const river = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  for (let y = 12; y < N - 12; y++) {
    for (let x = 12; x < N - 12; x++) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
      ]) {
        if (editor.wet(x, y) || !editor.wet(x + dx, y + dy)) {
          continue;
        }
        let w = 1;
        while (w < 12 && editor.wet(x + dx * (w + 1), y + dy * (w + 1))) {
          w++;
        }
        const to = [x + dx * (w + 5), y + dy * (w + 5)];
        const from = [x - 4 * dx, y - 4 * dy];
        const line = editor.highwayLine(from[0], from[1], to[0], to[1]);
        const plan = editor.planHighway(line);
        if (!plan.ok || (plan.bridges || []).length !== 1) {
          continue;
        }
        return {
          from,
          to,
          over: plan.bridges[0].tiles,
          cost: plan.cost,
          deck: plan.bridgeCost,
          tiles: line.tiles.length,
          pieces: plan.set.size,
        };
      }
    }
  }
  return null;
});
check(!!river, 'a highway line across the river', river);
if (river) {
  console.log(
    'line from',
    river.from.join(','),
    'to',
    river.to.join(','),
    '| a bridge over',
    river.over,
    '|',
    dollars(river.deck).replace(/\\/g, ''),
  );
  await centre((river.from[0] + river.to[0]) / 2, (river.from[1] + river.to[1]) / 2);
  await frame();
  const start = await info();
  await p.click('button[data-tool=highway]');
  await p.selectOption('#highwaykind', '0');
  await frame();
  await click(...river.from);
  await hover(...river.to);
  tip = await text('tip');
  check(
    new RegExp('a bridge over ' + river.over + '\\s+' + dollars(river.cost)).test(tip) &&
      river.deck === 1000 * river.over,
    'the tooltip names the bridge; it is priced at $1,000 a tile of its length, the lanes together',
    [tip, river],
  );
  await p.mouse.down();
  await p.mouse.up();
  await frame();
  i = await info();
  const asked = await text('asktext');
  const words =
    'Bridge construction costs will be $' +
    river.deck.toLocaleString('en-US') +
    '.  Do you wish to build a bridge?';
  check(
    i.asking && asked === words && i.pieces === start.pieces && i.funds === start.funds,
    'the click lays nothing: the engineers name the price of the bridge and ask',
    [i, asked],
  );
  await p.screenshot({ path: S + '/shots/highway-5-bridge-question.png' });
  await p.click('#askno');
  await frame();
  i = await info();
  check(
    !i.asking && i.pieces === start.pieces && i.land === start.land && i.funds === start.funds,
    'the answer "No bridge" lays nothing and moves no ground',
    i,
  );
  await click(...river.from);
  await click(...river.to);
  i = await info();
  check(i.asking && (await text('asktext')) === words, 'drawn again, the engineers ask again', i);
  await p.click('#askyes');
  await frame();
  i = await info();
  check(
    !i.asking &&
      i.highway === start.highway + river.pieces &&
      start.funds - i.funds === river.cost &&
      new RegExp('Highway laid on \\d+ tiles, with a highway bridge over ' + river.over).test(
        i.status,
      ),
    'the answer "Build the bridge" lays the highway with its bridge and takes the money',
    [start, i, river],
  );
  await hover(...river.from);
  check((await redraw()) === 0, 'the picture with the bridge matches a redraw from nothing');
  await p.screenshot({ path: S + '/shots/highway-6-bridge.png' });
  i = await undoTo(start.pieces);
  check(
    i.pieces === start.pieces && i.land === start.land && i.funds === start.funds,
    'undo puts the banks and the money back',
    i,
  );
}

console.log(errs.length ? 'console errors: ' + JSON.stringify(errs) : 'no console errors');
console.log(fails || errs.length ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails || errs.length ? 1 : 0);
