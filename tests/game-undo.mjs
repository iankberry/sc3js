// Undo and redo on the game page, beyond the game (game/frame/undo.js, app/extensions.js 'undo',
// docs/systems/EXTENSIONS-NOTES.md), with the clock stopped and the simulation stepped by hand.
//  1. As the page comes the switch is off: a zone laid, Ctrl+Z leaves it.
//  2. Switched on: Ctrl+Z takes the last zone back and gives its price back; Shift+Cmd+Z lays it
//     again and takes the price again; the zone before it stays as it was.
//  3. Money that came in since stays: undo gives back the price only.
//  4. The simulation runs on: ten days in which buildings go up elsewhere, and the zone is still
//     taken back alone, every building the simulation put up standing.
//  5. Something else changes the change's own tile (its zone, as a developer or a disaster can):
//     Ctrl+Z refuses, the tile stays as it is and nothing is left to take back.
//  6. A road laid and a building bulldozed (the editor's own calls) are each taken back to the
//     city as it was: the same buildings and pieces, zones, trees, ground, water and funds.
// usage: python3 serve.py, then node tests/game-undo.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global centreInFrame, changeMade, openRoot, setClockSpeed, takeBack, undoCounts */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('console', (m) => {
  if (m.type() === 'error') {
    errs.push(m.text());
  }
});
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto('http://localhost:8765/' + page_ + '?still&invented&city=Farmsville');
await p.waitForFunction(
  () =>
    window.sc3k &&
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    window.sc3kui &&
    window.sc3kui.desk &&
    window.sc3kui.desk.find('toolbar'),
  null,
  { timeout: 120000 },
);
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const tree = () => p.evaluate(() => (window.sc3kui.desk.draw(), window.sc3kui.desk.tree()));
const control = async (win, name) => {
  const found = (await tree()).find((w) => w.name === win);
  return found && found.controls.find((c) => c.name === name);
};
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(c.x + c.w / 2 + 0.3, c.y + c.h / 2 + 0.3);
  await frame();
};
// a tile brought to the middle of the city's part of the screen, and the middle of its picture
const pointAt = (x, y) =>
  p.evaluate(
    ([tx, ty]) => {
      centreInFrame(tx + 0.5, ty + 0.5);
      const s = window.sc3k;
      const q = s.scene.tileQuad(tx, ty);
      return [(q[0][0] + q[2][0]) / 2 - s.cam.x + 0.25, (q[0][1] + q[2][1]) / 2 - s.cam.y + 0.25];
    },
    [x, y],
  );
// the game's light industrial zone clicked onto one tile (the first click begins the stretch,
// the second ends it)
const zoneAt = async (x, y) => {
  await p.evaluate(() => openRoot(2));
  await frame();
  await click('toolbar', 'tool3003');
  await click('toollist', 'item1');
  const where = await pointAt(x, y);
  await frame();
  await p.mouse.move(where[0] + 1, where[1]);
  await p.mouse.move(where[0], where[1]);
  await p.mouse.click(...where);
  await frame();
  await p.mouse.click(...where);
  await frame();
};
const key = async (keys) => {
  await p.keyboard.press(keys);
  await frame();
};
const zoneOf = (x, y) => p.evaluate(([tx, ty]) => window.sc3k.city.zoneAt(tx, ty), [x, y]);
const funds = () => p.evaluate(() => window.sc3k.city.funds);

await p.evaluate(() => setClockSpeed(0));
// empty, flat, dry, unzoned tiles near the middle that a zone clicked onto takes
const spots = await p.evaluate(() => {
  const { editor, city } = window.sc3k;
  const N = city.N;
  const found = [];
  for (let r = 0; r < N / 2 && found.length < 2; r++) {
    for (let i = -r; i <= r && found.length < 2; i++) {
      const [x, y] = [N / 2 + i, N / 2 - r];
      if (
        editor.inside(x, y) &&
        !city.zoneAt(x, y) &&
        !city.floraAt(x, y) &&
        editor.zoneTiles([[x, y]], 9).length === 1 &&
        !found.some(([fx, fy]) => Math.abs(fx - x) + Math.abs(fy - y) < 3)
      ) {
        found.push([x, y]);
      }
    }
  }
  return found;
});
check(spots.length === 2, 'two empty flat tiles to zone', spots);
const [[ax, ay], [bx, by]] = spots;

// ----- 1. off as the page comes -----
await p.click('#gear');
await p.click('#tabextras');
check(!(await p.isChecked('#extension-undo')), 'our settings window has the undo switch, off');
await p.click('#oursclose');
await zoneAt(ax, ay);
await key('Control+z');
check(
  (await zoneOf(ax, ay)) === 9,
  'switched off, Ctrl+Z leaves the zone laid',
  await zoneOf(ax, ay),
);

// ----- 2. on: undo and redo -----
await p.click('#gear');
await p.click('#tabextras');
await p.click('#extension-undo');
await p.click('#oursclose');
const f0 = await funds();
await zoneAt(bx, by);
const f1 = await funds();
check((await zoneOf(bx, by)) === 9 && f1 < f0, 'a second zone laid, for a price', [f0, f1]);
await key('Control+z');
check(
  (await zoneOf(bx, by)) === 0 && (await funds()) === f0 && (await zoneOf(ax, ay)) === 9,
  'Ctrl+Z takes it back and gives the price back; the zone before it stays',
  [await zoneOf(bx, by), await funds(), await zoneOf(ax, ay)],
);
await key('Meta+Shift+z');
check(
  (await zoneOf(bx, by)) === 9 && (await funds()) === f1,
  'Shift+Cmd+Z lays it again and takes the price again',
  [await zoneOf(bx, by), await funds()],
);

// ----- 3. money that came in since stays -----
await p.evaluate(() => (window.sc3k.city.funds += 1000));
await key('Control+z');
check(
  (await zoneOf(bx, by)) === 0 && (await funds()) === f0 + 1000,
  'undo gives back the price and keeps what came in since',
  await funds(),
);
await key('Control+Shift+z');
check((await funds()) === f1 + 1000, 'redo takes the price again the same way', await funds());

// ----- 4. the simulation runs on -----
const ran = await p.evaluate(
  ([x, y]) => {
    const { sim, city, editor } = window.sc3k;
    const before = new Set(city.buildings);
    let built = 0;
    for (let d = 0; d < 10; d++) {
      const out = sim.step();
      built += out.built + out.started;
    }
    const grown = city.buildings.filter((one) => !before.has(one));
    return {
      built,
      grown: grown.length,
      onTile: !!editor.buildingAt(x, y),
      editorStack: editor.undoStack.length,
    };
  },
  [bx, by],
);
check(ran.built > 0 && !ran.onTile, 'ten days on, buildings went up elsewhere', ran);
const grownBefore = await p.evaluate(() => window.sc3k.city.buildings.length);
await key('Control+z');
check(
  (await zoneOf(bx, by)) === 0 &&
    (await p.evaluate(() => window.sc3k.city.buildings.length)) === grownBefore,
  'the zone is still taken back, alone: every building the simulation put up stands',
  [await zoneOf(bx, by), grownBefore],
);

// ----- 5. the simulation changed the tile -----
await key('Control+Shift+z');
await p.evaluate(([x, y]) => window.sc3k.city.setZone(x, y, 1), [bx, by]);
await key('Control+z');
check(
  (await zoneOf(bx, by)) === 1 && (await p.evaluate(() => undoCounts()[0])) === 0,
  'its tile changed since (zoned again by other means): Ctrl+Z refuses, the tile stays as it is and nothing is left to undo',
  [await zoneOf(bx, by), await p.evaluate(() => undoCounts())],
);

// ----- 6. a road and the bulldozer, taken back to the city as it was -----
const back = await p.evaluate(() => {
  const { city, editor } = window.sc3k;
  const N = city.N;
  const sameSet = (a, b) => a.length === b.length && a.every((one) => b.includes(one));
  const same = (a, b) =>
    sameSet(a.buildings, b.buildings) &&
    a.nets.every((list, k) => sameSet(list, b.nets[k])) &&
    ['zone', 'zoneTags', 'flora', 'land', 'water'].every(
      (name) => a[name].length === b[name].length && a[name].every((v, i) => v === b[name][i]),
    ) &&
    a.funds === b.funds;
  const out = {};
  // a road of five tiles across the first empty row of land found
  let road = null;
  for (let y = 8; y < N - 8 && !road; y++) {
    for (let x = 8; x < N - 13 && !road; x++) {
      const tiles = [0, 1, 2, 3, 4].map((i) => [x + i, y]);
      if (tiles.every(([tx, ty]) => !editor.pieceAt(tx, ty) && !editor.buildingAt(tx, ty))) {
        const plan = editor.planNet('road', tiles, true);
        if (plan.ok && plan.set.size) {
          road = tiles;
        }
      }
    }
  }
  const before = editor.snapshot();
  editor.layNet('road', road, true);
  changeMade();
  out.laid = editor.pieceAt(road[2][0], road[2][1]) ? 1 : 0;
  out.road = takeBack(true) && same(editor.snapshot(), before);
  // the bulldozer on a building of the city's
  const building = city.buildings.find((one) => (one.w || 1) === 2);
  const before2 = editor.snapshot();
  editor.bulldoze([[building.x, building.y]]);
  changeMade();
  out.gone = !city.buildings.includes(building);
  out.bulldozed = takeBack(true) && same(editor.snapshot(), before2);
  return out;
});
check(
  back.laid && back.road && back.gone && back.bulldozed,
  'a road laid and a building bulldozed are each taken back to the city as it was',
  back,
);

check(!errs.length, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' FAILED' : 'game-undo: all passed');
process.exit(fails ? 1 : 0);
