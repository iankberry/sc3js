// The toolbar's Emergency menu on the game page (game/frame/emergency.js,
// docs/ui/EMERGENCY-NOTES.md).
//  1. With no emergency on, Activate Warning Siren and Start Disaster are live and the rest grey;
//     Start Disaster's list has the game's nine in its order and words.
//  2. The siren with nothing on holds the clock (a false alarm): the info bar's lights go grey.
//  3. Tornado from the list starts one; once it is in sight Go To Disaster and Dispatch
//     Firefighters and Police are live, Dispatch Crop Dusters stays grey.
//  4. Dispatch Firefighters takes up the game's pointer for it; a click on dry land sends a unit,
//     a click on water sends none; Dispatch Police the same.
//  5. Go To Disaster brings the tornado to the middle of the city's part of the screen.
//  6. The tornado's headline is on the ticker's queue, in the game's red.
//  7. When the emergency is over the dispatch tool is put away, the units go home and the buttons
//     are grey again, and its red headline comes off the ticker (disasters/alerts.js).
//  8. Fire from the list sets a fire; Plague of Locusts brings Dispatch Crop Dusters to life once
//     the swarms attack.
// usage: python3 serve.py, then node tests/game-emergency.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global centreInFrame, cityPart, inHand, pointerShown, tileUnder, toolbarNow */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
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
const middle = (c) => [c.x + c.w / 2, c.y + c.h / 2];
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};
// the Emergency menu's buttons that are live
const live = async () =>
  (await piece('toolbar')).controls
    .filter((c) => /^tool/.test(c.name) && !c.disabled)
    .map((c) => c.name.slice(4));
// a CSS pixel of the screen for a tile: the tile is brought to the middle of the city's part
const pointAt = (x, y) =>
  p.evaluate(
    ([tx, ty]) => {
      centreInFrame(tx + 0.5, ty + 0.5);
      const part = cityPart();
      const scale = window.devicePixelRatio || 1;
      return [part.w / 2 / scale, part.h / 2 / scale];
    },
    [x, y],
  );
// a dry tile and a wet one near the middle of the map
const [dry, wet] = await p.evaluate(() => {
  const { editor, sim } = window.sc3k;
  let dryTile = null;
  let wetTile = null;
  const N = sim.N;
  for (let r = 0; r < N / 2 && (!dryTile || !wetTile); r++) {
    for (let i = -r; i <= r; i++) {
      for (const [x, y] of [
        [N / 2 + i, N / 2 - r],
        [N / 2 + i, N / 2 + r],
        [N / 2 - r, N / 2 + i],
        [N / 2 + r, N / 2 + i],
      ]) {
        if (editor.inside(x, y)) {
          if (editor.wet(x, y)) {
            wetTile = wetTile || [x, y];
          } else {
            dryTile = dryTile || [x, y];
          }
        }
      }
    }
  }
  return [dryTile, wetTile];
});

// ----- 1. nothing on -----
await click('toolbar', 'root9');
check(
  (await live()).join() === 'a002,a005',
  'with no emergency, the siren and Start Disaster are live and the rest grey',
  await live(),
);
await click('toolbar', 'toola005');
const listed = await p.evaluate(() => toolbarNow().list);
check(
  JSON.stringify(listed) ===
    JSON.stringify([
      'Fire',
      'Tornado',
      'Earthquake',
      'Riot',
      'UFO',
      'Toxic Cloud',
      'Whirlpool',
      'Plague of Locusts',
      'Space Junk',
    ]),
  "Start Disaster lists the game's nine, in its order and words",
  listed,
);
await click('toolbar', 'toola005');

// ----- 2. the siren -----
await click('toolbar', 'toola002');
const siren = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  return { held: sim.clockHeld(), siren: !!(sim.alarm && sim.alarm.siren), count: sim.falseAlarms };
});
check(
  siren.held && siren.siren && siren.count === 1,
  'the siren with nothing on holds the clock (a false alarm)',
  siren,
);
await p.evaluate(() => {
  window.sc3k.sim.alarm = null;
});

// ----- 3. a tornado -----
await click('toolbar', 'toola005');
await click('toollist', 'item2');
check(
  await p.evaluate(() => window.sc3k.sim.tornadoes.length === 1),
  'Tornado from the list starts one',
);
await p.waitForFunction(() => window.sc3k.sim.tornadoes.some((t) => t.shown), null, {
  timeout: 30000,
});
await frame();
check(
  (await live()).join() === 'a001,a002,a003,a004,a005',
  'once it is in sight, Go To Disaster and the fire and police dispatch are live; crop dusters stay grey',
  await live(),
);

// ----- 4. dispatch -----
await click('toolbar', 'toola004');
const firePointer = await p.evaluate(() => [inHand(), window.sc3k.tool]);
check(
  firePointer[0] === 0x229a528c && firePointer[1] === 'dispatch',
  'Dispatch Firefighters takes up its tool',
  firePointer,
);
const [dx, dy] = await pointAt(...dry);
await p.mouse.move(dx, dy);
await frame();
const shown = await p.evaluate(() => (typeof pointerShown === 'function' ? pointerShown() : ''));
check(
  !shown || /dispatch firefighters cursor/.test(shown),
  "over the city, the game's pointer for it",
  shown,
);
await p.mouse.click(dx, dy);
await frame();
const crews = await p.evaluate(() => window.sc3k.sim.crews.slice());
check(
  crews.length === 1 && Math.abs(crews[0][0] - dry[0]) <= 1 && Math.abs(crews[0][1] - dry[1]) <= 1,
  'a click on dry land sends a fire unit there',
  [crews, dry],
);
if (wet) {
  const [wx, wy] = await pointAt(...wet);
  await p.mouse.click(wx, wy);
  await frame();
  check(
    (await p.evaluate(() => window.sc3k.sim.crews.length)) === 1,
    'a click on water sends none',
  );
}
await click('toolbar', 'toola003');
const [px, py] = await pointAt(...dry);
await p.mouse.click(px, py);
await frame();
check(
  (await p.evaluate(() => [inHand(), window.sc3k.sim.squads.length])).join() ===
    [0x029a52dd, 1].join(),
  'Dispatch Police sends a police unit',
  await p.evaluate(() => [inHand(), window.sc3k.sim.squads.length]),
);

// ----- 5. Go To Disaster -----
await p.evaluate(() => centreInFrame(2, 2));
await click('toolbar', 'toola001');
const went = await p.evaluate(() => {
  const t = window.sc3k.sim.tornadoes[0];
  const part = cityPart();
  const tile = tileUnder(Math.floor(part.w / 2), Math.floor(part.h / 2));
  return { tile, at: [t.x, t.y] };
});
check(
  went.tile && Math.abs(went.tile[0] - went.at[0]) <= 3 && Math.abs(went.tile[1] - went.at[1]) <= 3,
  'Go To Disaster brings the tornado to the middle of the city',
  went,
);

// ----- 6. the headline -----
const news = await p.evaluate(() => {
  const cast = window.sc3kui.ticker.news;
  return cast ? cast.queues.flat().map((item) => [item.table, item.number, item.colour]) : [];
});
check(
  news.some(([table, , colour]) => table === 0x42c1ed2d && colour === '#ff0000'),
  "the tornado's headline is on the ticker's queue, in the game's red",
  news,
);

// ----- 7. over -----
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.tornadoes.length = 0;
  sim.alarm = null;
  window.sc3k.dirty = true;
});
await frame();
await frame();
const after = await p.evaluate(() => [
  inHand(),
  window.sc3k.sim.crews.length,
  window.sc3k.sim.squads.length,
]);
const liveAfter = await live();
check(
  liveAfter.join() === 'a002,a005' && after.join() === '0,0,0',
  'when the emergency is over the dispatch tool is put away, the units go home and the buttons grey again',
  [liveAfter, after],
);
const newsAfter = await p.evaluate(() =>
  window.sc3kui.ticker.news.queues.flat().map((item) => [item.table, item.number, item.colour]),
);
check(
  !newsAfter.some(([table, , colour]) => table === 0x42c1ed2d && colour === '#ff0000'),
  "and the tornado's red headline is off the ticker",
  newsAfter,
);

// ----- 8. a fire, and locusts -----
await click('toolbar', 'toola005');
await click('toollist', 'item1');
check(await p.evaluate(() => window.sc3k.sim.fires.length > 0), 'Fire from the list sets a fire');
await frame();
check(
  (await live()).includes('a004'),
  'with a fire burning, Dispatch Firefighters is live',
  await live(),
);
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.fires.length = 0;
  sim.fireOf.clear();
  sim.alarm = null;
  window.sc3k.dirty = true;
});
await click('toolbar', 'toola005');
await click('toollist', 'item8');
const plague = await p.evaluate(() => window.sc3k.sim.plagues.length);
if (plague) {
  await p.waitForFunction(() => window.sc3k.sim.dustersWanted(), null, { timeout: 60000 });
  await frame();
  check(
    (await live()).includes('a006'),
    'once the swarms attack, Dispatch Crop Dusters is live',
    await live(),
  );
} else {
  check(false, 'Plague of Locusts brings a plague to Farmsville', plague);
}

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
