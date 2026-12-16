// The Landscape menu's terrain tools on the game page (edit/terrain.js,
// docs/systems/TERRAIN-TOOLS-NOTES.md).  In Farmsville, on open level ground:
//  1. The Landscape menu offers Raise, Lower and Level Terrain and Place Water, each live, and
//     Shift+U (the game's key for command 71) picks Place Water up.
//  2. Raise Terrain in hand shows the game's pointer for it and $25 beside it over a tile; a click
//     lifts the tile's four corners one step and takes $25; Lower Terrain's click puts it back.
//  3. A drag with Raise Terrain lifts every tile it passes.
//  4. Level Terrain dragged over 3 x 3 tiles brings every corner to the first tile's height.
//  5. Place Water's click leaves the tile wet for $150 and the land as it was; undo takes it away.
//  6. Plant Trees is a brush, as in the game (SIMGEOM.DLL; docs/systems/TREES-NOTES.md): a drag
//     plants along the pointer's path and not over the rectangle between its ends, and each
//     click on one tile thickens its trees a size.
// usage: python3 serve.py, then node tests/game-terrain.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global buttonOf, centreInFrame, inHand, pointerShown, rootOf, takeTool */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const RAISE = 0x825ad7f6;
const LOWER = 0xc25ad94f;
const LEVEL = 0x825ad954;
const WATER = 0x02e763c1;
const TREES = 0x4253ec3f;
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
await p.goto('http://localhost:8765/' + page_ + '?still&invented&city=Farmsville');
await p.waitForFunction(
  () =>
    window.sc3k &&
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    window.sc3k.editor &&
    window.sc3kui &&
    window.sc3kui.desk,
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

// ----- 1. the menu -----
const offered = await p.evaluate(
  (wanted) => {
    const found = {};
    for (let number = 1; number <= 9; number++) {
      const { menu } = rootOf(number);
      for (const id of (menu && menu.buttons) || []) {
        const button = buttonOf(id);
        for (const sends of button.sends) {
          if (wanted.includes(sends >>> 0)) {
            found[sends >>> 0] = { root: number, usable: button.usable };
          }
        }
      }
    }
    return found;
  },
  [RAISE, LOWER, LEVEL, WATER],
);
check(
  [RAISE, LOWER, LEVEL, WATER].every((sends) => offered[sends] && offered[sends].usable),
  'the toolbar offers Raise, Lower and Level Terrain and Place Water, each live',
  offered,
);
await p.mouse.move(640, 400);
await p.keyboard.press('Shift+KeyU');
await frame();
check((await p.evaluate(() => inHand())) === WATER, 'Shift+U picks up Place Water', [
  await p.evaluate(() => inHand()),
]);

// open level dry ground, 9 x 9 with nothing on it, well above the sea, and the view on it
const spot = await p.evaluate(() => {
  const s = window.sc3k;
  const editor = s.editor;
  const sea = s.city.seaLevel();
  for (let y = 30; y < s.city.N - 30; y++) {
    for (let x = 30; x < s.city.N - 30; x++) {
      const h = s.city.landAt(x, y);
      let ok = h > sea + 4;
      for (let dy = -4; dy <= 5 && ok; dy++) {
        for (let dx = -4; dx <= 5 && ok; dx++) {
          ok = s.city.landAt(x + dx, y + dy) === h;
          if (ok && dx < 5 && dy < 5) {
            ok =
              !editor.buildingAt(x + dx, y + dy) &&
              !editor.pieceAt(x + dx, y + dy) &&
              !s.city.floraAt(x + dx, y + dy);
          }
        }
      }
      if (ok) {
        centreInFrame(x, y);
        return [x, y];
      }
    }
  }
  return null;
});
check(!!spot, 'open level ground found', spot);
await frame();
// where the middle of a tile is on the page (tileToScreen gives a tile's middle)
const at = (x, y) =>
  p.evaluate(
    ([tx, ty]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(tx, ty);
      return [px - s.cam.x, py - s.cam.y];
    },
    [x, y],
  );
const corners = (x, y) => p.evaluate(([tx, ty]) => window.sc3k.editor.corners(tx, ty), [x, y]);
const funds = () => p.evaluate(() => window.sc3k.city.funds);
const pick = async (sends) => {
  await p.evaluate((n) => takeTool(n), sends);
  await frame();
};
const [x, y] = spot;
const h0 = (await corners(x, y))[0];

// ----- 2. a click of Raise Terrain, then of Lower Terrain -----
await pick(RAISE);
await p.mouse.move(...(await at(x, y)));
await frame();
const over = await p.evaluate(() => ({
  pointer: pointerShown(),
  tag: window.sc3kui.desk.tagShown(),
  cost: window.sc3k.preview && window.sc3k.preview.cost,
}));
check(
  over.pointer === 'raise terrain cursor' &&
    over.cost === 25 &&
    over.tag &&
    over.tag.text === '$25',
  "Raise Terrain: the game's pointer, and $25 beside it over a tile",
  over,
);
let was = await funds();
await p.mouse.down();
await p.mouse.up();
await frame();
check(
  (await corners(x, y)).every((h) => h === h0 + 1) && (await funds()) === was - 25,
  'a click raises the four corners one step for $25',
  [await corners(x, y), was - (await funds())],
);
await pick(LOWER);
await p.mouse.move(...(await at(x, y)));
was = await funds();
await p.mouse.down();
await p.mouse.up();
await frame();
check(
  (await corners(x, y)).every((h) => h === h0) && (await funds()) === was - 25,
  'a click of Lower Terrain puts it back for $25',
  [await corners(x, y), was - (await funds())],
);

// ----- 3. a drag with Raise Terrain -----
await pick(RAISE);
await p.mouse.move(...(await at(x - 2, y + 2)));
await p.mouse.down();
await p.mouse.move(...(await at(x + 2, y + 2)), { steps: 12 });
await p.mouse.up();
await frame();
const dragged = [];
for (let dx = -2; dx <= 2; dx++) {
  dragged.push((await corners(x + dx, y + 2))[0]);
}
check(
  dragged.every((h) => h > h0),
  'a drag with Raise Terrain lifts every tile it passes',
  dragged,
);
// undo, by the editor
await p.evaluate(() => {
  while (window.sc3k.editor.undo()) {
    // all the way back
  }
});

// ----- 4. Level Terrain over 3 x 3 -----
await p.evaluate(([tx, ty]) => {
  const s = window.sc3k;
  s.city.setLand(tx + 1, ty + 1, s.city.landAt(tx + 1, ty + 1) + 2);
  s.city.setLand(tx + 2, ty + 2, s.city.landAt(tx + 2, ty + 2) - 1);
}, spot);
await pick(LEVEL);
const target = await p.evaluate(([tx, ty]) => window.sc3k.city.landAt(tx + 1, ty), spot);
await p.mouse.move(...(await at(x, y)));
await p.mouse.down();
await p.mouse.move(...(await at(x + 2, y + 2)), { steps: 8 });
await frame();
const levelPreview = await p.evaluate(() => window.sc3k.preview && window.sc3k.preview.cost);
await p.mouse.up();
await frame();
const flat = await p.evaluate(
  ([tx, ty, h]) => {
    const s = window.sc3k;
    for (let cy = ty; cy <= ty + 3; cy++) {
      for (let cx = tx; cx <= tx + 3; cx++) {
        if (s.city.landAt(cx, cy) !== h) {
          return false;
        }
      }
    }
    return true;
  },
  [x, y, target],
);
check(
  flat && levelPreview > 0,
  "Level Terrain over 3 x 3 brings every corner to the first tile's height",
  [flat, levelPreview],
);

// ----- 5. Place Water -----
await pick(WATER);
await p.mouse.move(...(await at(x - 3, y - 3)));
await frame();
const dry = await corners(x - 3, y - 3);
was = await funds();
await p.mouse.down();
await p.mouse.up();
await frame();
const wet = await p.evaluate(([tx, ty]) => window.sc3k.editor.wet(tx, ty), [x - 3, y - 3]);
check(
  wet &&
    (await funds()) === was - 150 &&
    JSON.stringify(await corners(x - 3, y - 3)) === JSON.stringify(dry),
  'Place Water leaves the tile wet for $150 and the land as it was',
  [wet, was - (await funds())],
);
await p.evaluate(() => window.sc3k.editor.undo());
check(
  !(await p.evaluate(([tx, ty]) => window.sc3k.editor.wet(tx, ty), [x - 3, y - 3])),
  'undo takes the water away',
  [],
);

// ----- 6. Plant Trees -----
const size = (tx, ty) => p.evaluate(([a, c]) => window.sc3k.city.floraAt(a, c) & 15, [tx, ty]);
await pick(TREES);
// an L: along a row, then up a column; a rectangle between its ends would be 5 x 5
const path = [];
for (let dx = -3; dx <= 1; dx++) {
  path.push([x + dx, y + 4]);
}
for (let dy = 3; dy >= 0; dy--) {
  path.push([x + 1, y + dy]);
}
was = await funds();
await p.mouse.move(...(await at(x - 3, y + 4)));
await p.mouse.down();
await p.mouse.move(...(await at(x + 1, y + 4)), { steps: 16 });
await p.mouse.move(...(await at(x + 1, y)), { steps: 16 });
await p.mouse.up();
await frame();
const along = [];
for (const [tx, ty] of path) {
  along.push(await size(tx, ty));
}
const offPath = [];
for (let dy = 0; dy <= 3; dy++) {
  for (let dx = -3; dx <= -1; dx++) {
    offPath.push(await size(x + dx, y + dy));
  }
}
check(
  along.every((n) => n > 0) && offPath.every((n) => n === 0) && (await funds()) < was,
  "a drag with Plant Trees plants along the pointer's path, not over the rectangle",
  { along, offPath, paid: was - (await funds()) },
);
const sizes = [];
await p.mouse.move(...(await at(x - 3, y - 2)));
for (let i = 0; i < 3; i++) {
  await p.mouse.down();
  await p.mouse.up();
  await frame();
  sizes.push(await size(x - 3, y - 2));
}
check(
  JSON.stringify(sizes) === '[1,2,3]',
  'each click of Plant Trees on one tile makes its trees a size bigger',
  sizes,
);

check(!errs.length, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
