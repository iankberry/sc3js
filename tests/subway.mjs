// The subway in the browser, at Retina scale with part-pixel pointer positions.  In Farmsville the
// Subway tool (key S) switches to the subway's view of the underground and lays twelve tiles of tube in two clicks
// for the game's price: the pieces laid are the ones previewed, the long straight run is drawn two
// tracks wide as the game draws it, and the picture matches a redraw from nothing.  A Subway
// Station from the tool's menu goes on the end of the line and the tube joins it; under the ground
// it shows the game's picture of it there.  The Query tool names the tube and the station.  The
// pipes' view of the underground shows no tube and the subway's no pipe.  The bulldozer takes tube
// up in the subway's view, and the station too, and undo puts everything back.  In Craterville, which has a subway,
// trains run in the windows of its tubes in the subway's view.
// usage: python3 serve.py, then node tests/subway.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global anim, cache, setScene */
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
// The page is opened with ?still, movement off; it is turned on at the end for the trains.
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
    return {
      tool: s.tool,
      under: s.under,
      view: s.under ? document.getElementById('underkind').value : '',
      subway: s.city.nets[2].length,
      stations: s.city.buildings.filter((building) => building.fam === 12360).length,
      funds: s.city.funds,
      status: document.getElementById('status').textContent,
    };
  });
// the pieces under a line of tiles, as "id/turn" in hexadecimal, and "station" for a station
const pieces = (from, to) =>
  p.evaluate(
    ([from, to]) => {
      const editor = window.sc3k.editor;
      return editor.lineTiles(from[0], from[1], to[0], to[1]).tiles.map(([x, y]) => {
        const piece = editor.subwayAt(x, y);
        return editor.subwayNode(x, y)
          ? 'station'
          : piece
            ? piece.id.toString(16) + '/' + (piece.pos >>> 30)
            : '';
      });
    },
    [from, to],
  );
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
// a level, empty stretch of fourteen tiles with nothing for three tiles either side of it
const spot = await p.evaluate(() => {
  const editor = window.sc3k.editor;
  const N = editor.N;
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    !editor.pipeAt(x, y) &&
    !editor.subwayAt(x, y) &&
    new Set(editor.corners(x, y)).size === 1;
  for (let y = 12; y < N - 12; y += 2) {
    for (let x = 12; x < N - 26; x += 2) {
      let ok = true;
      for (let j = -3; j <= 3 && ok; j++) {
        for (let i = -1; i <= 14 && ok; i++) {
          ok = free(x + i, y + j);
        }
      }
      if (ok) {
        return { x, y };
      }
    }
  }
  return null;
});
check(spot, 'a level, empty stretch for a subway line', spot);
const from = [spot.x, spot.y];
const to = [spot.x + 11, spot.y];
const stationAt = [spot.x + 12, spot.y];
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    while (s.zoom < 3) {
      document.getElementById('zin').click();
    }
    const [px, py] = s.scene.tileToScreen(x, y);
    s.cam.x = Math.round(px - 748);
    s.cam.y = Math.round(py - 470);
    s.dirty = true;
  },
  [spot.x + 6, spot.y],
);
await frame();
const before = await info();
check(before.subway === 0 && !before.under, 'Farmsville has no subway to begin with', before);

// the tool, by its key: the view goes underground and the menu of what it lays appears
await p.keyboard.press('s');
await frame();
let i = await info();
const menu = await p.evaluate(() => ({
  shown: getComputedStyle(document.getElementById('subwaykind')).display !== 'none',
  kinds: [...document.getElementById('subwaykind').options].map((option) => option.textContent),
}));
check(
  i.tool === 'subway' && i.under && i.view === 'subway',
  "S takes the Subway tool and goes to the subway's view of the underground",
  i,
);
check(
  menu.shown && menu.kinds.join('|') === 'Subway|Subway Station|Subway to Rail Connection',
  'the tool offers the tube and the two stations',
  menu,
);

// twelve tiles of tube in two clicks
await click(from[0], from[1]);
await hover(to[0], to[1]);
const tip = await text('tip');
const ghosts = await p.evaluate(() =>
  window.sc3k.preview.ghosts
    .map((g) => [g.x, g.id.toString(16) + '/' + g.rot])
    .sort((m, n) => m[0] - n[0])
    .map((g) => g[1])
    .join(' '),
);
await p.screenshot({ path: S + '/shots/subway-1-preview.png' });
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
check(/12 tiles\s+\$1,800/.test(tip), 'the tooltip prices twelve tiles at $150 each', tip);
check(
  i.subway === 12 &&
    before.funds - i.funds === 1800 &&
    /Subway laid on 12 tiles for \$1,800/.test(i.status),
  'twelve tiles of subway laid for $1,800',
  i,
);
let laid = await pieces(from, to);
check(ghosts === laid.join(' '), 'the pieces laid are the ones previewed', [ghosts, laid]);
check(
  laid.join(' ') ===
    '465e/2 2d5b/0 3ea7/2 3e8c/0 3e8c/0 3e8c/0 3e8c/0 3e8c/0 3e8c/0 3ea7/0 2d5b/0 465e/0',
  "an end piece at each end, and the long straight run two tracks wide as the game's rules draw it",
  laid,
);
await hover(from[0], from[1] + 3);
check((await redraw()) === 0, 'the underground picture matches a redraw from nothing');

// a station on the end of the line
await p.selectOption('#subwaykind', { label: 'Subway Station' });
await hover(stationAt[0], stationAt[1]);
const stationTip = await text('tip');
const ghost = await p.evaluate(() => window.sc3k.preview.ghosts.map((g) => [g.id, !!g.below]));
await p.screenshot({ path: S + '/shots/subway-2-station-preview.png' });
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
check(
  /Subway Station\s+\$500/.test(stationTip) && ghost.length === 1 && ghost[0][0] === 233,
  "the tooltip names the Subway Station at the game's $500",
  [stationTip, ghost],
);
check(
  ghost.length === 1 && ghost[0][1],
  'under the ground the preview is the picture the station has there',
  ghost,
);
check(
  i.stations === before.stations + 1 &&
    before.funds - i.funds === 2300 &&
    /Subway Station built/.test(i.status),
  'the station is built for $500',
  i,
);
laid = await pieces(from, stationAt);
check(
  laid[12] === 'station' && laid[11] === '2d5b/0' && laid[0] === '465e/2',
  'the tube joins the station: its last piece is no longer an end piece',
  laid,
);
await hover(from[0], from[1] + 3);
check((await redraw()) === 0, 'the picture with the station matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/subway-3-underground.png' });

// a Subway to Rail Connection away from any railway says what it lacks
await p.selectOption('#subwaykind', { label: 'Subway to Rail Connection' });
await hover(from[0], from[1] - 2);
const jointTip = await text('tip');
check(
  /Subway to Rail Connection \(no railway beside it/.test(jointTip) && /\$500/.test(jointTip),
  'a Subway to Rail Connection with no railway beside it says so',
  jointTip,
);
await p.selectOption('#subwaykind', { label: 'Subway' });

// the Query tool under the ground
const ask = async (x, y) => {
  await click(x, y);
  return p.evaluate(() => {
    const e = document.getElementById('query');
    return e && getComputedStyle(e).display !== 'none' ? e.innerText : null;
  });
};
await p.keyboard.press('0');
await frame();
const tubeSaid = await ask(from[0] + 5, from[1]);
check(
  tubeSaid && /Subway/.test(tubeSaid) && /Rail Usage/.test(tubeSaid),
  "the Query window names the tube and gives its use in the game's words",
  tubeSaid,
);
const stationSaid = await ask(stationAt[0], stationAt[1]);
check(
  stationSaid && /Subway Station/.test(stationSaid),
  'the Query window names the station under the ground',
  stationSaid,
);
await p.keyboard.press('Escape');

// the game's two views of the underground: the pipes' has no tube in it and the subway's no pipe,
// and the Subway tool is put down when the view changes to the pipes'
const shownIn = async (kind) => {
  await p.click('#tab-layers');
  await p.selectOption('#underkind', kind);
  await frame();
  return p.evaluate(() => {
    const names = window.sc3k.scene.build().map((item) => item.name);
    return {
      tool: window.sc3k.tool,
      tubes: names.filter((name) => /^Subway/.test(name)).length,
      pipes: names.filter((name) => name === 'Water Pipe').length,
      laidPipes: window.sc3k.city.nets[1].length,
    };
  });
};
await p.keyboard.press('s');
await frame();
const pipeView = await shownIn('pipes');
await p.screenshot({ path: S + '/shots/subway-3b-pipe-view.png' });
check(
  pipeView.tubes === 0 && pipeView.pipes === pipeView.laidPipes && pipeView.tool === 'look',
  "the pipes' view shows no tube, and the Subway tool is put down there",
  pipeView,
);
await p.keyboard.press('0');
await frame();
const pipeSaid = await ask(from[0] + 5, from[1]);
check(
  !pipeSaid || !/Subway/.test(pipeSaid),
  "the Query tool does not answer for a tube in the pipes' view",
  pipeSaid,
);
await p.keyboard.press('Escape');
const tubeView = await shownIn('subway');
check(
  tubeView.pipes === 0 && tubeView.tubes === 13,
  "the subway's view shows the twelve tiles of tube and the station, and no pipe",
  tubeView,
);
await p.keyboard.press('9');
await frame();
i = await info();
check(i.tool === 'pipe' && i.view === 'pipes', "the Water pipe tool goes to the pipes' view", i);

// on the surface the station stands where it was put, and the tube does not show
await p.keyboard.press('1');
await p.evaluate(() => {
  if (window.sc3k.under) {
    document.getElementById('under').click();
  }
});
await frame();
check((await redraw()) === 0, 'the surface picture matches a redraw from nothing');
await p.screenshot({ path: S + '/shots/subway-4-surface.png' });

// the bulldozer in the subway's view takes tube up
await p.evaluate(() => {
  if (!window.sc3k.under) {
    document.getElementById('under').click();
  }
});
await p.click('#tab-layers');
await p.selectOption('#underkind', 'subway');
await p.click('button[data-tool="bulldoze"]');
await frame();
i = await info();
check(i.tool === 'bulldoze' && i.under, 'the bulldozer works in the underground view', i);
await hover(from[0], from[1]);
await p.mouse.down();
await hover(from[0] + 3, from[1]);
await p.mouse.up();
await frame();
i = await info();
check(
  i.subway === 8 && /4 tiles of subway taken up/.test(i.status),
  'four tiles of subway taken up',
  i,
);
laid = await pieces(from, stationAt);
check(
  laid.slice(0, 5).join(' ') === '   ' + ' 465e/2' && laid[12] === 'station',
  'what is left ends in an end piece and still joins the station',
  laid,
);
check((await redraw()) === 0, 'the picture after the bulldozer matches a redraw from nothing');

// in the subway's view the bulldozer takes the station too (the game's bulldozer works on what the
// view holds), and the tube ends where it stood
await hover(stationAt[0], stationAt[1]);
const razing = await p.evaluate(() => (window.sc3k.preview.marks ? 1 : 0));
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
laid = await pieces(from, stationAt);
check(
  razing === 1 &&
    i.stations === before.stations &&
    /1 station cleared/.test(i.status) &&
    laid[12] === '' &&
    /^465[ae]\//.test(laid[11]),
  'the bulldozer takes the station in the subway view, and the tube ends where it stood',
  [i, laid],
);
check((await redraw()) === 0, 'the picture without the station matches a redraw from nothing');

// undo, four times: the station's bulldozing, the tube's, the station, the tube
for (let n = 0; n < 4; n++) {
  const had = await info();
  await p.keyboard.press('Meta+z');
  await frame();
  const has = await info();
  if (has.subway === had.subway && has.stations === had.stations) {
    await p.keyboard.press('Control+z');
    await frame();
  }
}
i = await info();
check(
  i.subway === 0 && i.stations === before.stations && i.funds === before.funds,
  'undo takes it all back, and the money',
  i,
);
check((await redraw()) === 0, 'the picture after undo matches a redraw from nothing');

// A city with a subway: its trains run in the windows of its tubes, in the underground view only.
// (The page asks before it leaves a city that has been changed.)
p.on('dialog', (dialog) => dialog.accept());
await p.keyboard.press('1');
await p.selectOption('#city', { label: 'Craterville' });
await p.waitForFunction(
  () =>
    /Craterville/.test(window.sc3k.name) &&
    window.sc3k.sim &&
    window.sc3k.sim.city === window.sc3k.city &&
    window.sc3k.motion &&
    window.sc3k.motion.city === window.sc3k.city,
  null,
  { timeout: 120000 },
);
await p.evaluate(() => {
  const s = window.sc3k;
  if (!s.under) {
    document.getElementById('under').click();
  }
  while (s.zoom < 3) {
    document.getElementById('zin').click();
  }
});
await p.click('#tab-layers');
await p.selectOption('#underkind', 'subway');
await p.keyboard.press('m');
await p
  .waitForFunction(
    () => {
      const s = window.sc3k;
      const motion = s.motion;
      const unit = motion.cars.find(
        (car) =>
          car.rail === 2 && !(car.under > 0) && car.fade > 0.9 && motion.subShown[car.k] === 1,
      );
      if (!unit) {
        return false;
      }
      const N = motion.N;
      const [px, py] = s.scene.tileToScreen(unit.k % N, Math.floor(unit.k / N));
      s.cam.x = Math.round(px - 748);
      s.cam.y = Math.round(py - 470);
      s.dirty = true;
      return true;
    },
    null,
    { timeout: 90000 },
  )
  .catch(() => {});
await frame();
await p.screenshot({ path: S + '/shots/subway-5-train.png' });
const trains = await p.evaluate(() => {
  const s = window.sc3k;
  const motion = s.motion;
  const units = motion.cars.filter((car) => car.rail === 2);
  return {
    moving: s.moving,
    under: s.under,
    ends: motion.trainEnds.filter((end) => end.rail === 2).length,
    units: units.length,
    onLanes: units.every((car) => motion.subNet[car.k] === car.g && motion.subShown[car.k] > 0),
    drawn: anim.shown,
  };
});
check(
  trains.moving && trains.under && trains.ends > 0 && trains.units > 0 && trains.onLanes,
  'the ends of the windows send trains into the tubes, on the lanes of the tiles with windows',
  trains,
);
check(trains.drawn > 0, 'and a train is drawn in the underground view', trains);
// on the surface the subway's trains are not among what moves
const above = await p.evaluate(async () => {
  const s = window.sc3k;
  document.getElementById('under').click();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const motion = s.motion;
  const tube = new Set(motion.cars.filter((car) => car.rail === 2).map((car) => car.art));
  const road = new Set(motion.cars.filter((car) => car.rail !== 2).map((car) => car.art));
  return { under: s.under, shared: [...tube].filter((art) => road.has(art)).length };
});
check(
  !above.under && above.shared === 0,
  "back on the surface, and no vehicle of the street has the subway train's picture",
  above,
);

console.log(errs.length ? 'console errors: ' + JSON.stringify(errs) : 'no console errors');
console.log(fails || errs.length ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails || errs.length ? 1 : 0);
