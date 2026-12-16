// Bridges: a road or rail line drawn straight across water becomes a bridge with a ramp on each
// bank.  The tooltip names it and prices it before anything is laid, the second click lays nothing
// yet: the engineers name the price of the bridge and ask, "no" leaves everything as it was and
// "yes" builds; the bank is reshaped, the picture matches a redraw from nothing, the bulldozer takes
// the whole bridge from one click, and undo gives the ground back.  A bridge whose bank would move
// the ground beside a building is refused in the game's words.  At Retina scale with part-pixel pointer positions.
// usage: python3 serve.py, then node tests/bridge.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global cache, setScene */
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
const info = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const city = s.city;
    const t = document.getElementById('tip');
    const v = s.preview;
    return {
      funds: city.funds,
      tip: t.style.display === 'none' ? '' : t.textContent,
      refused: t.className === 'no',
      pieces: city.nets[0].length,
      red: v && v.fills[1] ? v.fills[1].tiles.length : 0,
      ghosts: v ? v.ghosts.map((g) => g.id.toString(16) + '/' + g.rot) : [],
      status: document.getElementById('status').textContent.split('  -  ')[0],
      undo: !document.getElementById('undo').disabled,
      asking: !document.getElementById('ask').hidden,
      ask: document.getElementById('asktext').textContent,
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
const click = async (x, y) => {
  await hover(x, y);
  await p.mouse.down();
  await p.mouse.up();
  await frame();
};
const laid = (tiles) =>
  p.evaluate(
    (tiles) =>
      tiles.map(([x, y]) => {
        const q = window.sc3k.editor.pieceAt(x, y);
        return q ? q.id.toString(16) + '/' + (q.pos >>> 30) : '-';
      }),
    tiles,
  );
const look = (x, y) =>
  p
    .evaluate(
      ([x, y]) => {
        const s = window.sc3k;
        const [px, py] = s.scene.tileToScreen(x, y);
        s.cam.x = Math.round(px - 748);
        s.cam.y = Math.round(py - 470);
        s.dirty = true;
      },
      [x, y],
    )
    .then(frame);
// the canvas against a picture made from nothing: a new scene of the city as it is now, at the same
// place
const redraw = () =>
  p.evaluate(async () => {
    const c = document.getElementById('view');
    const g = c.getContext('2d');
    const grab = () => g.getImageData(0, 0, c.width, c.height).data;
    const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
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
const ground = () =>
  p.evaluate(() => {
    let h = 0;
    for (const v of window.sc3k.city.land) {
      h = (h * 31 + v) >>> 0;
    }
    return h;
  });
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};

await p.selectOption('#city', { label: 'Bonn, Germany' });
await p.waitForFunction(
  () => /Bonn/.test(window.sc3k.name) && window.sc3k.editor.city === window.sc3k.city,
);
await frame();
// Crossings of the river: for each kind of bridge the first straight line, three tiles of bank each
// side, that the road tool accepts.  What the editor will lay is worked out by the page; the test
// checks the tool, the price, the pieces and the picture.
const spots = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  const found = {};
  const out = {};
  const taken = new Set();
  for (const [ux, uy] of [
    [1, 0],
    [0, 1],
  ]) {
    for (let y = 6; y < N - 6; y++) {
      for (let x = 6; x < N - 6; x++) {
        if (editor.wet(x, y) || !editor.wet(x + ux, y + uy)) {
          continue;
        }
        let w = 0;
        while (editor.wet(x + ux * (w + 1), y + uy * (w + 1))) {
          w++;
        }
        if (w < 2 || w > 30) {
          continue;
        }
        const a = [x - 3 * ux, y - 3 * uy];
        const z = [x + ux * (w + 4), y + uy * (w + 4)];
        const l = editor.lineTiles(a[0], a[1], z[0], z[1]);
        const plan = editor.planNet('road', l.tiles, l.alongX);
        if (
          !plan.ok ||
          plan.bridges.length !== 1 ||
          !editor.planNet('rail', l.tiles, l.alongX).ok
        ) {
          continue;
        }
        const name = plan.bridges[0].name;
        if ((found[name] = found[name] || []).length >= 60) {
          continue;
        }
        found[name].push({
          a,
          z,
          tiles: l.tiles,
          over: plan.bridges[0].tiles,
          cost: plan.cost,
          moved: plan.land.length,
          ids: l.tiles.map(([tx, ty]) => {
            const q = plan.set.get(ty * N + tx);
            return q ? q.id.toString(16) + '/' + q.rot : '-';
          }),
        });
      }
    }
  }
  for (const name of ['bridge', 'arch bridge', 'suspension bridge', 'long suspension bridge']) {
    // one of each kind, well apart
    const s = (found[name] || []).find((c) => !c.tiles.some(([tx, ty]) => taken.has(ty * N + tx)));
    if (!s) {
      continue;
    }
    out[name] = s;
    for (const [tx, ty] of s.tiles) {
      for (let dy = -8; dy <= 8; dy++) {
        for (let dx = -8; dx <= 8; dx++) {
          taken.add((ty + dy) * N + tx + dx);
        }
      }
    }
  }
  return out;
});
console.log(
  'crossings on the Bonn terrain:',
  Object.entries(spots)
    .map(([k, v]) => k + ' over ' + v.over + ' from ' + v.a)
    .join('; '),
);
check(
  spots.bridge && spots['arch bridge'] && spots['suspension bridge'],
  'the terrain has room for a plain, an arch and a suspension bridge',
  Object.keys(spots),
);
const money = (n) => '$' + n.toLocaleString('en-US');
let i = await info();
const P0 = i.pieces;
const F0 = i.funds;
const G0 = await ground();
let funds = F0;
let pieces = P0;

for (const name of ['bridge', 'arch bridge', 'suspension bridge', 'long suspension bridge']) {
  const s = spots[name];
  if (!s) {
    console.log('    (no crossing long enough for a ' + name + ' on this terrain)');
    continue;
  }
  const n = s.tiles.length;
  // the ramps and the two tiles of road behind each come with the bridge
  const deck = s.over * 100;
  const want = (n - s.over - 6) * 10 + deck;
  const an = /^[aeiou]/.test(name) ? 'an ' : 'a ';
  await look((s.a[0] + s.z[0]) / 2, (s.a[1] + s.z[1]) / 2);
  await p.click('button[data-tool=road]');
  await click(s.a[0], s.a[1]);
  await hover(s.z[0], s.z[1]);
  i = await info();
  check(
    i.tip === n + ' tiles, with ' + an + name + ' over ' + s.over + '  ' + money(want) &&
      !i.refused &&
      i.red === 0 &&
      s.cost === want,
    'the tooltip names the ' +
      name +
      ' over ' +
      s.over +
      ' and prices it at $100 a tile of bridge, with the ramps and two tiles behind each for nothing',
    [i.tip, s.cost, want],
  );
  check(
    i.pieces === pieces && i.ghosts.length === n,
    'the preview shows the whole crossing and nothing is laid yet',
    i,
  );
  if (name === 'suspension bridge') {
    await p.screenshot({ path: `${S}/shots/bridge-preview.png` });
  }
  await click(s.z[0], s.z[1]);
  i = await info();
  const question =
    'Bridge construction costs will be ' + money(deck) + '.  Do you wish to build a bridge?';
  check(
    i.asking && i.ask === question && i.pieces === pieces && i.funds === funds,
    'the second click lays nothing: the engineers name the price of the bridge alone and ask',
    i,
  );
  if (name === 'bridge') {
    await p.screenshot({ path: `${S}/shots/bridge-question.png` });
    await p.click('#askno');
    await frame();
    i = await info();
    check(
      !i.asking &&
        i.pieces === pieces &&
        i.funds === funds &&
        (await ground()) === G0 &&
        i.status === 'Nothing laid: the engineers were told not to build',
      'the answer "No bridge" lays nothing and moves no ground',
      i,
    );
    await click(s.a[0], s.a[1]);
    await click(s.z[0], s.z[1]);
    i = await info();
    check(i.asking && i.ask === question, 'drawn again, the engineers ask again', i);
  }
  await p.click('#askyes');
  await frame();
  i = await info();
  const got = await laid(s.tiles);
  pieces += n;
  funds -= want;
  check(
    i.pieces === pieces &&
      i.funds === funds &&
      i.status ===
        'Road laid on ' +
          n +
          ' tiles, with ' +
          an +
          name +
          ' over ' +
          s.over +
          ' for ' +
          money(want),
    'the answer "Build the bridge" lays it and takes the money',
    i,
  );
  check(
    got.join() === s.ids.join() && got.every((v) => v !== '-'),
    'the pieces laid are the ones previewed',
    got,
  );
  console.log('    ' + got.join(' '));
  check(
    s.moved > 0 && (await ground()) !== G0,
    'the banks were reshaped for the ramps (' + s.moved + ' corners)',
    s.moved,
  );
  const diff = await redraw();
  check(diff === 0, 'the picture on screen matches a redraw from nothing', diff);
  await p.screenshot({ path: `${S}/shots/bridge-${name.replace(/ /g, '-')}.png` });
}

// the bulldozer takes a whole bridge from one tile, and undo puts it back
{
  const s = spots['arch bridge'];
  const mid = s.tiles[3 + (s.over >> 1)];
  const span = s.over + 2;
  await look(mid[0], mid[1]);
  await p.click('button[data-tool=bulldoze]');
  await hover(mid[0], mid[1]);
  i = await info();
  const tipBefore = i.tip;
  await click(mid[0], mid[1]);
  i = await info();
  const got = await laid(s.tiles);
  check(
    i.pieces === pieces - span &&
      got.filter((v) => v === '-').length === span &&
      got.slice(0, 2).every((v) => v !== '-'),
    'one click of the bulldozer on the middle takes the bridge and both ramps (' +
      span +
      ' pieces) and leaves the road',
    [i, got, tipBefore],
  );
  let diff = await redraw();
  check(diff === 0, 'the picture matches a redraw from nothing with the bridge gone', diff);
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await frame();
  i = await info();
  const back = await laid(s.tiles);
  check(i.pieces === pieces && back.join() === s.ids.join(), 'undo puts the whole bridge back', [
    i,
    back,
  ]);
  diff = await redraw();
  check(diff === 0, 'and the picture matches again', diff);
  funds = i.funds;
}

// a rail bridge beside the plain road bridge, three tiles along the bank
{
  const s = spots.bridge;
  const alongX = s.a[1] === s.z[1];
  const off = alongX ? [0, 1] : [1, 0];
  let plan = null;
  let a;
  let z;
  for (let k = 2; k < 12 && !(plan && plan.ok); k++) {
    a = [s.a[0] + off[0] * k, s.a[1] + off[1] * k];
    z = [s.z[0] + off[0] * k, s.z[1] + off[1] * k];
    plan = await p.evaluate(
      ([a, z]) => {
        const editor = window.sc3k.editor;
        const l = editor.lineTiles(a[0], a[1], z[0], z[1]);
        const q = editor.planNet('rail', l.tiles, l.alongX);
        return {
          ok: q.ok && q.bridges.length === 1,
          cost: q.cost,
          n: l.tiles.length,
          over: q.ok ? q.bridges[0].tiles : 0,
          why: q.why,
        };
      },
      [a, z],
    );
  }
  check(plan && plan.ok, 'a rail line can cross near the road bridge', plan);
  if (plan && plan.ok) {
    await look((a[0] + z[0]) / 2, (a[1] + z[1]) / 2);
    await p.click('button[data-tool=rail]');
    await click(a[0], a[1]);
    await hover(z[0], z[1]);
    i = await info();
    // a railway bridge costs what a road bridge does (the game reads the one price for both)
    const want = (plan.n - plan.over - 6) * 10 + plan.over * 100;
    check(
      i.tip === plan.n + ' tiles, with a rail bridge over ' + plan.over + '  ' + money(want) &&
        plan.cost === want,
      'the rail tool offers a rail bridge at $100 a tile of bridge',
      [i.tip, plan],
    );
    await click(z[0], z[1]);
    i = await info();
    check(
      i.asking &&
        i.ask ===
          'Bridge construction costs will be ' +
            money(plan.over * 100) +
            '.  Do you wish to build a bridge?' &&
        i.pieces === pieces,
      'and the engineers ask before the rail bridge too',
      i,
    );
    await p.click('#askyes');
    await frame();
    i = await info();
    check(i.funds === funds - want && i.pieces === pieces + plan.n, 'and lays it', i);
    funds -= want;
    pieces += plan.n;
    const diff = await redraw();
    check(diff === 0, 'the picture matches a redraw from nothing with the rail bridge', diff);
    await p.screenshot({ path: `${S}/shots/bridge-rail.png` });
  }
}

// A bridge whose bank would move the ground beside a building, or over a pipe, is refused in the
// game's words, before any question.  The page finds a crossing away from the bridges built so
// far whose banks have to be reshaped, and puts a small park beside a corner that moves.
{
  const spot = await p.evaluate(() => {
    const editor = window.sc3k.editor;
    const N = editor.N;
    const park = editor.catalogue().find((item) => item.name === 'Small Park' && item.w === 1);
    const refusal = /discontinued due to possible structural damage to surrounding buildings/;
    // the corners a plan moves, as [x, y]
    const moved = (plan) =>
      plan.land.map(([i]) => {
        const cy = i % (N + 1);
        return [N - (i - cy) / (N + 1), cy];
      });
    // a pipe under one tile of the line beside a moved corner: what the plan says then
    const piped = (line, plan) => {
      for (const [tx, ty] of line.tiles) {
        const near = moved(plan).some(
          ([cx, cy]) => (cx === tx || cx === tx + 1) && (cy === ty || cy === ty + 1),
        );
        if (!near || editor.wet(tx, ty) || !editor.layPipe([[tx, ty]], true).ok) {
          continue;
        }
        const why = editor.planNet('road', line.tiles, line.alongX).why;
        editor.undo();
        return why;
      }
      return null;
    };
    for (const [ux, uy] of [
      [1, 0],
      [0, 1],
    ]) {
      for (let y = 8; y < N - 8; y++) {
        for (let x = 8; x < N - 8; x++) {
          if (editor.wet(x, y) || !editor.wet(x + ux, y + uy)) {
            continue;
          }
          let w = 0;
          while (editor.wet(x + ux * (w + 1), y + uy * (w + 1))) {
            w++;
          }
          if (w < 2 || w > 12) {
            continue;
          }
          const from = [x - 4 * ux, y - 4 * uy];
          const to = [x + ux * (w + 5), y + uy * (w + 5)];
          const line = editor.lineTiles(from[0], from[1], to[0], to[1]);
          // well away from what the test has built
          if (
            line.tiles.some(([tx, ty]) => {
              for (let dy = -3; dy <= 3; dy++) {
                for (let dx = -3; dx <= 3; dx++) {
                  if (editor.inside(tx + dx, ty + dy) && editor.pieceAt(tx + dx, ty + dy)) {
                    return true;
                  }
                }
              }
              return false;
            })
          ) {
            continue;
          }
          const plan = editor.planNet('road', line.tiles, line.alongX);
          if (!plan.ok || (plan.bridges || []).length !== 1 || !plan.land.length) {
            continue;
          }
          const onLine = new Set(line.tiles.map(([tx, ty]) => ty * N + tx));
          for (const [cx, cy] of moved(plan)) {
            for (const [dx, dy] of [
              [0, 0],
              [-1, 0],
              [0, -1],
              [-1, -1],
            ]) {
              const [tx, ty] = [cx + dx, cy + dy];
              if (
                !editor.inside(tx, ty) ||
                editor.wet(tx, ty) ||
                onLine.has(ty * N + tx) ||
                editor.whyNotBuild(park, tx, ty) !== null
              ) {
                continue;
              }
              const underPipe = piped(line, plan);
              if (editor.build(park, tx, ty) !== null) {
                continue;
              }
              const blocked = editor.planNet('road', line.tiles, line.alongX);
              if (blocked.ok || !refusal.test(blocked.why) || !refusal.test(underPipe || '')) {
                editor.undo();
                continue;
              }
              window.sc3k.dirty = true;
              return { from, to, tile: [tx, ty], piped: underPipe, building: park.name };
            }
          }
        }
      }
    }
    return null;
  });
  check(!!spot, 'a crossing whose bank moves the ground beside a free tile is found', spot);
  if (spot) {
    console.log(
      '    ' +
        spot.building +
        ' at ' +
        spot.tile +
        ' beside the line from ' +
        spot.from +
        ' to ' +
        spot.to,
    );
    check(
      /discontinued due to possible structural damage to surrounding buildings/.test(spot.piped),
      "a pipe under the bank refuses the bridge in the game's words",
      spot.piped,
    );
    await look((spot.from[0] + spot.to[0]) / 2, (spot.from[1] + spot.to[1]) / 2);
    await p.click('button[data-tool=road]');
    const had = await info();
    await click(spot.from[0], spot.from[1]);
    await hover(spot.to[0], spot.to[1]);
    i = await info();
    check(
      i.refused &&
        /^Bridge construction was discontinued due to possible structural damage to surrounding buildings/.test(
          i.tip,
        ),
      "with a building beside the bank the tooltip refuses the bridge in the game's words",
      i.tip,
    );
    await p.screenshot({ path: `${S}/shots/bridge-refused.png` });
    await click(spot.to[0], spot.to[1]);
    i = await info();
    check(
      !i.asking && i.pieces === had.pieces && i.funds === had.funds,
      'the click lays nothing and the engineers do not ask',
      i,
    );
    await p.keyboard.press('Escape');
    await frame();
    funds = i.funds;
  }
}

// what is refused, and why
{
  const s = spots['suspension bridge'];
  const alongX = s.a[1] === s.z[1];
  const off = alongX ? [0, 1] : [1, 0];
  const a = [s.a[0] + off[0] * 6, s.a[1] + off[1] * 6];
  const z = [s.z[0] + off[0] * 6, s.z[1] + off[1] * 6];
  const mid = [Math.round((a[0] + z[0]) / 2), Math.round((a[1] + z[1]) / 2)];
  await look(mid[0], mid[1]);
  const wetMid = await p.evaluate(([x, y]) => window.sc3k.editor.wet(x, y), mid);
  if (wetMid) {
    await p.click('button[data-tool=road]');
    await click(mid[0], mid[1]);
    await hover(z[0], z[1]);
    i = await info();
    check(
      i.refused && /dry land/.test(i.tip),
      'a road that starts in the water is refused with the reason',
      i.tip,
    );
    await p.keyboard.press('Escape');
    await frame();
    await p.click('button[data-tool=power]');
    await click(a[0], a[1]);
    await hover(z[0], z[1]);
    i = await info();
    // (tests/power-water.mjs lays one; here the line may start on the shore)
    check(
      /water crossing/.test(i.tip),
      'a power line across the water is planned as a water crossing',
      i.tip,
    );
    await p.keyboard.press('Escape');
    await frame();
  } else {
    console.log('    (no open water beside the suspension bridge to try the refusals on)');
  }
}

i = await info();
check(i.funds === funds && i.pieces === pieces, 'the funds and pieces add up at the end', [
  i,
  funds,
  pieces,
]);
check(errs.length === 0, 'no errors in the console', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
