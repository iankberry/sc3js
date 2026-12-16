// Beyond the game on the game page (app/extensions.js, docs/systems/EXTENSIONS-NOTES.md): the
// clean industry and farm zones.
//  1. As the page comes the switch in our settings window is off, the list of industrial zones
//     has the game's three rows and the city is drawn without tags.
//  2. Switched on: the list has the four rows beyond the game under the game's three; Light
//     Clean Industry picks up our tool with the game's pointer for light industry.
//  3. A click on an empty flat tile zones it light industry tagged clean, drawn in the clean
//     colour; the Query window's rows say it grows clean industry only.
//  4. The city as the page saves it carries the record, and opened again has the tag.
//  5. Farms on light industry; the game's light industrial zone over it takes the tag away.
//  6. Back from the game: the city saved here is kept a copy of its tags; the same city as the
//     game would save it (its zones, no record of ours) opens with the question whether to put
//     them back, and Put Them Back lays the clean tag on its tile again.  Leave Them forgets the
//     copy, and the city opened again asks nothing.
//  7. Switched off with our tool in hand: the tool is put away, the list has three rows again,
//     the tags stay in the city but are no longer drawn, and the setting is kept in the store.
//  8. A city with a clean zone in its record opened with the switch off: the switch turns on,
//     the game's message box says so, the tags are drawn and the store says on.
// usage: python3 serve.py, then node tests/game-extensions.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global City, centreInFrame, openCity, openRoot, cityFileBytes, inHand, queryAt, toolbarNow */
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
const piece = async (name) => (await tree()).find((w) => w.name === name);
const control = async (win, name) => {
  const found = await piece(win);
  return found && found.controls.find((c) => c.name === name);
};
// the middle of a control, in CSS pixels at a part-pixel place
const middle = (c) => [c.x + c.w / 2 + 0.3, c.y + c.h / 2 + 0.3];
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};
// a tile brought to the middle of the city's part of the screen, and the middle of its picture in
// CSS pixels (the canvas's pixels are CSS pixels: game-query.mjs), a part of a pixel off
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
// a zone clicked onto one tile: the first click begins the stretch, the second ends it (the zone
// tool is one whose click is not a drag: game/frame/tools.js toolUp)
const zoneAt = async (x, y) => {
  const where = await pointAt(x, y);
  await frame();
  await p.mouse.move(where[0] + 1, where[1]);
  await p.mouse.move(where[0], where[1]);
  await p.mouse.click(...where);
  await frame();
  await p.mouse.click(...where);
  await frame();
};
const industryList = async () => {
  await p.evaluate(() => openRoot(2));
  await frame();
  await click('toolbar', 'tool3003');
  return p.evaluate(() => toolbarNow().list);
};
const closeMenu = async () => {
  await p.evaluate(() => openRoot(0));
  await frame();
};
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
const [cx, cy] = spots[0];
const [fx, fy] = spots[1];

// ----- 1. as it comes -----
await p.click('#gear');
await p.click('#tabextras');
check(
  !(await p.isChecked('#extension-zones')),
  'our settings window has the switch for clean industry and farm zones, off',
);
await p.click('#oursclose');
const before = await industryList();
check(
  before && before.length === 3,
  'the list of industrial zones has the game’s three rows',
  before,
);
await closeMenu();
check(
  await p.evaluate(() => !window.sc3k.scene.zoneTagged && !window.sc3k.sim.extensions.zones),
  'the city is drawn without tags and the simulation has the extension off',
);

// ----- 2. switched on -----
await p.click('#gear');
await p.click('#tabextras');
await p.click('#extension-zones');
await p.click('#oursclose');
const after = await industryList();
check(
  after &&
    after.length === 7 &&
    after.slice(0, 3).join() === before.join() &&
    after.slice(3).join() ===
      'Light Clean Industry,Medium Clean Industry,Dense Clean Industry,Farms',
  'switched on: the four rows beyond the game under the game’s three',
  after,
);
await click('toollist', 'item4');
check(
  (await p.evaluate(() => [inHand(), window.sc3k.zoneCode, window.sc3k.zoneTag])).join() ===
    [0x5c3e0c01, 9, 1].join(),
  'Light Clean Industry picks up our tool: light industry with the clean tag',
  await p.evaluate(() => [inHand(), window.sc3k.zoneCode, window.sc3k.zoneTag]),
);

// ----- 3. a clean zone -----
await zoneAt(cx, cy);
const zoned = await p.evaluate(
  ([x, y]) => {
    const { city, scene, sim } = window.sc3k;
    const rows = queryAt(sim, x, y).rows.map((row) => row.label + '=' + row.value);
    return {
      code: city.zoneAt(x, y),
      tag: city.zoneTagAt(x, y),
      drawn: !!scene.zoneTagged && [...scene.zoneTagged].filter(Boolean).length,
      rows,
    };
  },
  [cx, cy],
);
check(
  zoned.code === 9 && zoned.tag === 1 && zoned.drawn === 1,
  'a click zones the tile light industry tagged clean, drawn in its own colour',
  zoned,
);
check(
  zoned.rows.includes('Grows=Clean industry only'),
  'the Query window says the zone grows clean industry only',
  zoned.rows,
);

// ----- 4. saved and opened again -----
const reopened = await p.evaluate(
  ([x, y]) => {
    const again = new City(cityFileBytes().bytes);
    return { status: again.overlay.status, tag: again.zoneTagAt(x, y) };
  },
  [cx, cy],
);
check(
  reopened.status === 'kept' && reopened.tag === 1,
  'the city as the page saves it carries the record and opens with the tag',
  reopened,
);

// ----- 5. farms, then the game's zone over them -----
await industryList();
await click('toollist', 'item7');
await zoneAt(fx, fy);
const farmed = await p.evaluate(([x, y]) => window.sc3k.city.zoneTagAt(x, y), [fx, fy]);
await industryList();
await click('toollist', 'item1');
const plainTag = await p.evaluate(() => window.sc3k.zoneTag);
await zoneAt(fx, fy);
const plain = await p.evaluate(
  ([x, y]) => [window.sc3k.city.zoneAt(x, y), window.sc3k.city.zoneTagAt(x, y)],
  [fx, fy],
);
check(
  farmed === 2 && plainTag === 0 && plain.join() === '9,0',
  'Farms tags light industry farm; the game’s light industrial zone over it takes the tag away',
  [farmed, plainTag, plain],
);

// ----- 6. back from the game -----
const backFromGame = () =>
  p.evaluate(
    async ([x, y]) => {
      const s = window.sc3k;
      cityFileBytes();
      const index = s.cities.findIndex((entry) => /Farmsville\.sc3$/i.test(entry.path));
      const fresh = new City(new Uint8Array(await s.cities[index].read()));
      fresh.setZone(x, y, 9);
      const bytes = fresh.toFile();
      s.cities.push({
        path: 'Cities/Farmsville from the game.sc3',
        read: async () => bytes.buffer,
      });
      await openCity(s.cities.length - 1);
      return { kept: !!localStorage.getItem('sc3k-zone-tags'), status: s.city.overlay.status };
    },
    [cx, cy],
  );
const words = async () => {
  const box = await piece('message');
  return box
    ? box.controls
        .filter((c) => /^words/.test(c.name))
        .map((c) => c.words)
        .join(' ')
    : '';
};
const back = await backFromGame();
await frame();
const asked = await words();
check(
  back.kept && back.status === 'none' && /Put them back\?/.test(asked) && /1 tile/.test(asked),
  'the city as the game saves it opens with no record, and the page asks to put its one zone back',
  [back, asked],
);
await click('message', 'answer0');
check(
  (await p.evaluate(([x, y]) => window.sc3k.city.zoneTagAt(x, y), [cx, cy])) === 1 &&
    (await p.evaluate(() => !!window.sc3k.scene.zoneTagged && window.sc3k.unsaved)),
  'Put Them Back lays the clean tag on its tile again, drawn, and the city has changes to save',
);
// Leave Them: the copy is forgotten, no tag is laid, and the city opened again asks nothing
const again = await backFromGame();
await frame();
const askedAgain = /Put them back\?/.test(await words());
await click('message', 'answer1');
const left = await p.evaluate(
  ([x, y]) => [localStorage.getItem('sc3k-zone-tags'), window.sc3k.city.zoneTagAt(x, y)],
  [cx, cy],
);
const third = await backFromGame();
await frame();
check(
  again.status === 'none' &&
    askedAgain &&
    left.join() === '{},0' &&
    third.status === 'none' &&
    !(await piece('message')),
  'Leave Them forgets the copy and lays nothing; the city opened again asks nothing',
  [again, askedAgain, left, third],
);
// the clean tile again, for what follows
await p.evaluate(([x, y]) => window.sc3k.city.setZoneTag(x, y, 1), [cx, cy]);

// ----- 7. switched off -----
await industryList();
await click('toollist', 'item5');
const held = await p.evaluate(() => inHand());
await p.click('#gear');
await p.click('#tabextras');
await p.click('#extension-zones');
await p.click('#oursclose');
const off = await p.evaluate(
  ([x, y]) => ({
    hand: inHand(),
    tag: window.sc3k.city.zoneTagAt(x, y),
    drawn: !!window.sc3k.scene.zoneTagged,
    kept: JSON.parse(localStorage.getItem('sc3k-settings')).extensions,
    simOn: !!window.sc3k.sim.extensions.zones,
  }),
  [cx, cy],
);
const listOff = await industryList();
check(
  held === 0x5c3e0c02 &&
    off.hand === 0 &&
    off.tag === 1 &&
    !off.drawn &&
    !off.simOn &&
    Object.keys(off.kept).length === 0 &&
    listOff.length === 3,
  'switched off: our tool put away, three rows again, the tag kept but not drawn, the store says off',
  [held, off, listOff],
);

// ----- 8. a city with the zones opened while they are off -----
const opened = await p.evaluate(async () => {
  const s = window.sc3k;
  const bytes = cityFileBytes().bytes;
  s.cities.push({ path: 'Cities/Farmsville clean.sc3', read: async () => bytes.slice().buffer });
  await openCity(s.cities.length - 1);
  return s.city.overlay.status;
});
await frame();
const told = await words();
const on = await p.evaluate(() => ({
  drawn: !!window.sc3k.scene.zoneTagged,
  simOn: !!window.sc3k.sim.extensions.zones,
  kept: JSON.parse(localStorage.getItem('sc3k-settings')).extensions,
}));
await click('message', 'ok');
const listOn = await industryList();
await closeMenu();
check(
  opened === 'kept' &&
    /have been turned on/.test(told) &&
    on.drawn &&
    on.simOn &&
    on.kept.zones === true &&
    listOn.length === 7 &&
    !(await piece('message')),
  'a city with a clean zone opened with the switch off turns it on and says so',
  [opened, told, on, listOn],
);

check(!errs.length, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' FAILED' : 'game-extensions: all passed');
process.exit(fails ? 1 : 0);
