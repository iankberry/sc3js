// A map larger than the game makes, on the game page (city/map-sizes.js;
// docs/formats/BIG-MAPS-NOTES.md).  No file of such a map is in the game's folder: the test makes
// a city of 768 tiles from one of the game's terrains (city/new-city.js) with a small town past
// tile 512, writes it beside the system's temporary files and opens it as a player would, through
// the Load window's Open Other File.
//  1. It opens under its file's name with the frame up: 768 tiles, the town's roads and power
//     plant where they were laid.
//  2. Every zoom draws: the whole picture is as wide as the map's tiles at that zoom.
//  3. A zone clicked onto a tile past tile 512 lands on that tile.
//  4. The clock runs: days pass and buildings go up in the town.
//  5. Ctrl + S keeps it in the browser, and the Load window shows its map and figures.
//  6. New City Options has the game's four sizes until "Larger maps" is switched on in our
//     settings window (app/extensions.js 'bigmaps').  Then it has a fifth, Huge, whose slider
//     shows once it is chosen and picks 512 to 1,024 tiles; the tick leads to the Terrain Edit
//     screen on ground of that size, every corner with a height and some of it under water, and
//     Accept this Terrain opens the city.
// usage: python3 serve.py, then node tests/game-bigmaps.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global centreInFrame, openRoot, setClockSpeed */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { isTemplate, makeCity } from '../src/city/new-city.js';
import { Editor } from '../src/edit/editor.js';
import { loadAssets } from '../checks/render-node.mjs';
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const SIZE = 768;
// the town's first corner
const TOWN = 700;

// ----- the city, made here -----
const terrainDir = path.join(GAME, 'Cities', 'Terrains');
const pattern = fs
  .readdirSync(terrainDir)
  .filter((f) => /\.sct$/i.test(f))
  .sort()
  .map((f) => new City(new Uint8Array(fs.readFileSync(path.join(terrainDir, f)))))
  .find((t) => isTemplate(t) && t.N === 256);
const C = SIZE + 1;
const city = makeCity(pattern, {
  size: SIZE,
  name: 'Bigville',
  mayor: 'Mayor Big',
  difficulty: 1,
  year: 1900,
  disasters: false,
  autoBudget: false,
  // flat, dry ground of our own, in the generator's form (city/terrain-generator.js)
  ground: {
    size: SIZE,
    corners: C,
    land: new Uint8Array(C * C).fill(40),
    water: new Uint8Array(C * C).fill(20),
    trees: new Uint8Array(C * C),
    salt: new Uint8Array(C * C),
    sea: 20,
  },
  random: () => 0.5,
});
{
  const assets = loadAssets(GAME);
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  city.funds = 5000000;
  // roads six tiles apart, homes, shops and industry between them, a coal power plant beside
  for (let k = 0; k <= 30; k += 6) {
    for (const [x0, y0, x1, y1] of [
      [TOWN, TOWN + k, TOWN + 30, TOWN + k],
      [TOWN + k, TOWN, TOWN + k, TOWN + 30],
    ]) {
      const line = editor.lineTiles(x0, y0, x1, y1, 'road');
      editor.layNet('road', line.tiles, line.alongX);
    }
  }
  for (let by = 0; by < 5; by++) {
    for (let bx = 0; bx < 4; bx++) {
      const x = TOWN + 6 * bx + 1;
      const y = TOWN + 6 * by + 1;
      editor.zone(editor.rectTiles(x, y, x + 4, y + 4), [1, 2, 5, 9, 1][(bx + by) % 5]);
    }
  }
  const plant = editor.catalogue().find((item) => item.fam === 12111);
  editor.build(plant, TOWN + 31, TOWN + 1);
}
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'sc3js-bigmaps-'));
const file = path.join(folder, 'Bigville.sc3');
fs.writeFileSync(file, city.toFile());

// ----- the page -----
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
});
const choosers = [];
p.on('filechooser', (chooser) => choosers.push(chooser));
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
const piece = async (name) => (await tree()).find((w) => w.name === name);
const control = async (win, name) => {
  const found = await piece(win);
  return found && found.controls.find((c) => c.name === name);
};
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(c.x + c.w / 2 + 0.3, c.y + c.h / 2 + 0.3);
  await frame();
};
// waits until the window `name` is up
const up = async (name) => {
  for (let wait = 0; wait < 100 && !(await piece(name)); wait++) {
    await p.waitForTimeout(100);
  }
};

// ----- 1. opened through Open Other File -----
await p.keyboard.press('Control+l');
await up('load');
await click('load', 'other');
for (let wait = 0; wait < 100 && !choosers.length; wait++) {
  await p.waitForTimeout(100);
}
await choosers[0].setFiles(file);
await p.waitForFunction(
  (size) =>
    window.sc3k.city &&
    window.sc3k.city.N === size &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    !window.sc3kui.desk.find('progress'),
  SIZE,
  { timeout: 120000 },
);
await frame();
if (await piece('tips')) {
  await click('tips', 'ok');
}
const opened = await p.evaluate((town) => {
  const s = window.sc3k;
  const roads = s.city.nets[0];
  return {
    name: s.name,
    N: s.city.N,
    toolbar: !!window.sc3kui.desk.find('toolbar'),
    load: !!window.sc3kui.desk.find('load'),
    roads: roads.length,
    near: roads.filter((piece) => piece.x < town || piece.y < town).length,
    plant: s.city.buildings.filter((one) => one.x === town + 31 && one.y === town + 1).length,
  };
}, TOWN);
check(
  opened.name === 'Bigville' &&
    opened.N === SIZE &&
    opened.toolbar &&
    !opened.load &&
    opened.roads === city.nets[0].length &&
    opened.near === 0 &&
    opened.plant === 1,
  'the city of 768 tiles opens under its file’s name, its roads and power plant past tile 700',
  opened,
);

// ----- 2. every zoom -----
await p.evaluate((town) => centreInFrame(town + 15, town + 15), TOWN);
const zooms = [];
for (const name of ['zoomout', 'zoomout', 'zoomin', 'zoomin', 'zoomin', 'zoomin']) {
  await click('smallmap', name);
  zooms.push(
    await p.evaluate(() => {
      const s = window.sc3k;
      return [s.zoom, s.scene.width, s.scene.width / s.city.N];
    }),
  );
}
check(
  zooms.map(([zoom]) => zoom).join() === '1,0,1,2,3,4' &&
    zooms.every(([zoom, , across]) => across === 8 << zoom),
  'every zoom draws the whole map: 8 pixels a tile across at the smallest, doubling to 128',
  zooms,
);
await click('smallmap', 'zoomout');
await click('smallmap', 'zoomout');

// ----- 3. a zone clicked onto a far tile -----
await p.evaluate(() => setClockSpeed(0));
// the tile brought to the middle of the city's part of the screen, and the middle of its picture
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
{
  // a tile of the town's one block left unzoned
  const x = TOWN + 27;
  const y = TOWN + 3;
  const before = await p.evaluate(([tx, ty]) => window.sc3k.city.zoneAt(tx, ty), [x, y]);
  // the game's light industrial zone: the first click begins the stretch, the second ends it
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
  await p.mouse.move(where[0] + 1, where[1]);
  await p.mouse.move(where[0], where[1]);
  await p.mouse.click(...where);
  await frame();
  const after = await p.evaluate(
    ([tx, ty]) => {
      const zone = window.sc3k.city.zoneAt;
      const c = window.sc3k.city;
      return [zone.call(c, tx, ty), zone.call(c, tx + 1, ty), zone.call(c, tx, ty + 1)];
    },
    [x, y],
  );
  check(
    before === 0 && after[0] === 9 && after[1] === 0 && after[2] === 0,
    'a zone clicked onto tile ' + x + ', ' + y + ' lands on that tile alone',
    [before, after],
  );
  await p.keyboard.press('Escape');
}

// ----- 4. the clock runs -----
{
  const start = await p.evaluate(() => ({
    day: window.sc3k.sim.day,
    buildings: window.sc3k.city.buildings.length,
  }));
  await p.evaluate(() => setClockSpeed(3));
  await p
    .waitForFunction((day) => window.sc3k.sim.day >= day + 40, start.day, { timeout: 120000 })
    .catch(() => {});
  await p.evaluate(() => setClockSpeed(0));
  const end = await p.evaluate((town) => {
    const s = window.sc3k;
    return {
      day: s.sim.day,
      buildings: s.city.buildings.length,
      near: s.city.buildings.filter((one) => one.x < town || one.y < town).length,
    };
  }, TOWN);
  check(
    end.day >= start.day + 40 && end.buildings > start.buildings && end.near === 0,
    'the clock runs: forty days pass and buildings go up in the town, none anywhere else',
    [start, end],
  );
}

// ----- 5. kept in the browser -----
await p.keyboard.press('Control+s');
await p
  .waitForFunction(() => !window.sc3k.unsaved && !window.sc3kui.desk.find('progress'), null, {
    timeout: 60000,
  })
  .catch(() => {});
await p.keyboard.press('Control+l');
await up('load');
await p.waitForTimeout(500);
{
  const load = await piece('load');
  const words = (name) => (load.controls.find((c) => c.name === name) || {}).words || '';
  check(
    !(await p.evaluate(() => window.sc3k.unsaved)) &&
      words('folders').includes('Saved in Browser') &&
      words('files').includes('Bigville') &&
      words('figure5').includes('Bigville') &&
      /\d/.test(words('figure1')),
    'Ctrl + S keeps it in the browser, and the Load window shows it with its figures',
    ['folders', 'files', 'figure1', 'figure5'].map(words),
  );
}

// ----- 6. a new city of a larger size -----
await p.keyboard.press('Escape');
await frame();
// the sizes New City Options offers, and whether the slider of the fifth shows
const sizes = async () => {
  const win = await piece('newcity');
  const slider = await p.evaluate(() => {
    const found = window.sc3kui.desk.find('newcity').controls.find((c) => c.name === 'hugesize');
    return found ? !found.hidden : null;
  });
  return {
    radios: win.controls.filter((c) => /^size/.test(c.name)).map((c) => c.name),
    words: (win.controls.find((c) => c.name === 'sizehuge') || {}).words,
    slider,
  };
};
await p.keyboard.press('Control+n');
await up('newcity');
const plain = await sizes();
check(
  plain.radios.join() === 'size64,size128,size192,size256' && plain.slider === null,
  'New City Options has the game’s four sizes while the switch is off',
  plain,
);
await click('newcity', 'close');
await p.click('#gear');
await p.click('#tabextras');
const wasOn = await p.isChecked('#extension-bigmaps');
await p.click('#extension-bigmaps');
await p.click('#oursclose');
await p.keyboard.press('Control+n');
await up('newcity');
const offered = await sizes();
await click('newcity', 'sizehuge');
const chosen = await sizes();
// a click a quarter of the way along the slider: the second of its five sizes
{
  const slider = await control('newcity', 'hugesize');
  await p.mouse.click(slider.x + 10 + (slider.w - 20) / 4 + 0.3, slider.y + slider.h / 2 + 0.3);
  await frame();
}
const slid = await sizes();
await click('newcity', 'size256');
const back = await sizes();
await click('newcity', 'sizehuge');
check(
  !wasOn &&
    offered.radios.join() === 'size64,size128,size192,size256,sizehuge' &&
    offered.words === 'Huge (512)' &&
    offered.slider === false &&
    chosen.slider === true &&
    slid.words === 'Huge (640)' &&
    back.slider === false &&
    (await sizes()).slider === true,
  'switched on, it has a fifth, Huge, whose slider shows while it is chosen and picks the size',
  [wasOn, offered, chosen, slid, back],
);
await click('newcity', 'ok');
await p.waitForFunction(() => window.sc3kui.desk.find('terrainedit'), null, { timeout: 120000 });
await frame();
{
  const ground = await p.evaluate(() => {
    const made = window.sc3k.city;
    let empty = 0;
    let wet = 0;
    for (let k = 0; k < made.land.length; k++) {
      empty += made.land[k] ? 0 : 1;
      wet += made.water[k] > made.land[k] ? 1 : 0;
    }
    return { N: made.N, corners: made.land.length, empty, wet };
  });
  check(
    ground.N === 640 &&
      ground.corners === 641 * 641 &&
      ground.empty === 0 &&
      ground.wet > 0 &&
      ground.wet < ground.corners / 2,
    'the tick leads to Terrain Edit on ground of 640 tiles: a height at every corner, some water',
    ground,
  );
}
await click('terrainedit', 'accept');
await frame();
{
  const state = await p.evaluate(() => ({
    N: window.sc3k.city.N,
    ready: !!(window.sc3k.sim && window.sc3k.sim.ready),
    windows: window.sc3kui.desk.tree().map((w) => w.name),
  }));
  check(
    state.N === 640 &&
      state.ready &&
      state.windows.includes('toolbar') &&
      !state.windows.includes('terrainedit'),
    'Accept this Terrain opens the city of 640 tiles with the frame up',
    state,
  );
}

check(!errs.length, 'no errors on the page', errs);
await b.close();
fs.rmSync(folder, { recursive: true, force: true });
console.log(fails ? fails + ' FAILED' : 'game-bigmaps: all passed');
process.exit(fails ? 1 : 0);
