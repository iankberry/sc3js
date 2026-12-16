// Start New City on the game page (game/start/new-city-window.js, game/start/terrain-edit.js,
// docs/ui/NEW-CITY-NOTES.md).  The page is opened with no city named, as a player opens it.
//  1. The window.  Start New City opens New City Options in the middle of the screen over the
//     menu: the names "New City" and "Defacto", easy, 1900 and the largest map chosen, both ticks
//     on, five landscapes, five tree sets and three building sets with one of each chosen, and
//     the picture of the city to be.
//  2. Typing.  The city's name is chosen as the window opens and the first key replaces it; Tab
//     goes to the mayor's name, whose words are chosen in turn; Backspace takes a letter off.
//  3. The choosers.  A tree set clicked is the one chosen, and the picture shows it; Select
//     opens the Building Replacement Manager, whose tick keeps a replacement for the new city.
//  4. The tick.  With the small map, medium and 1950 chosen, "Loading..." and then the Terrain
//     Edit screen: the panel at the right edge in the middle of the screen's height, no frame,
//     the whole new city at the smallest zoom: 128 tiles, $20,000, 1 January 1950, the names
//     typed.
//  5. Pick Features and Re-Generate.  A click on the picture's top left edge puts a coast there,
//     a click on its middle goes to the next feature; Re-Generate makes new ground with the sea
//     along that edge of the map.
//  6. The panel's buttons.  Zoom in and turn the view; the compass turns with it.  Raise Terrain
//     picked from the panel lifts the ground for nothing.
//  7. Accept this Terrain: the panel goes, the frame comes up with the game's tip, and tools cost
//     money again.
//  8. The Settings menu's New City over that city: the game's save question first (the city was
//     never saved); No opens New City Options and the city waits; its X leaves the city open
//     with its frame; the tick puts the city away and opens Terrain Edit on a new one.
// usage: python3 serve.py, then node tests/game-newcity.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global TERRAIN_AT, TERRAIN_FILE, clock, inHand, making */
import { openBrowser, soundsDiffer, soundsOf } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const RAISE = 0x825ad7f6;
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
await p.goto('http://localhost:8765/' + page_ + '?still&invented&seed=4242');
await p.waitForFunction(
  () => {
    const ui = window.sc3kui;
    const win = ui && ui.desk && ui.desk.find('opening');
    return win && ui.opening && win.controls.length === 8 && window.sc3k.assets;
  },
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
  return found ? found.controls.find((c) => c.name === name) : undefined;
};
// the menu's scale: the opening screens are drawn at the largest whole scale that fits
let scale = await p.evaluate(() => (window.sc3kui.fit ? window.sc3kui.fit() : 1));
const middle = (c) => [(c.x + c.w / 2) * scale, (c.y + c.h / 2) * scale];
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};

// the main menu's buttons all play 13 (SC3U.exe 0x0043b51d); its sign is no button
{
  const got = await soundsOf(p, 'opening');
  const buttons = got ? Object.keys(got).filter((n) => n !== 'sign') : [];
  const wrong = soundsDiffer(got, Object.fromEntries(buttons.map((n) => [n, 'tick'])));
  check(buttons.length === 7 && !wrong.length, "the main menu's buttons sound as the game's", [
    buttons,
    wrong,
  ]);
}
// ----- 1. the window -----
await p.evaluate(() => {
  const win = window.sc3kui.desk.find('opening');
  win.controls.find((c) => c.name === 'new').click();
});
await frame();
let win = await piece('newcity');
const desk = await p.evaluate(() => [window.sc3kui.desk.w, window.sc3kui.desk.h]);
check(
  win &&
    win.title === 'New City Options' &&
    win.w === 639 &&
    win.h === 368 &&
    win.x === Math.floor((desk[0] - 639) / 2) &&
    win.y === Math.floor((desk[1] - 368) / 2),
  'Start New City opens New City Options in the middle of the screen',
  win && [win.title, win.x, win.y, desk],
);
const named = (name) => win.controls.find((c) => c.name === name);
check(
  named('cityname').words === 'New City' && named('mayorname').words === 'Defacto',
  'the names are the game’s own: New City and Defacto',
  [named('cityname').words, named('mayorname').words],
);
check(
  named('level1').on === undefined &&
    win.controls.filter((c) => c.kind === 'radio').length === 10 &&
    /Easy {2}\(\$50,000\)/.test(named('level1').words) &&
    /Hard {2}\(\$10,000 Loan\)/.test(named('level3').words),
  'ten radio buttons, the difficulties with their money',
  [named('level1').words, named('level3').words],
);
const radioOn = (name) =>
  p.evaluate((n) => {
    const one = window.sc3kui.desk.find('newcity').controls.find((c) => c.name === n);
    return one.set.value === one.value;
  }, name);
check(
  (await radioOn('level1')) && (await radioOn('year1900')) && (await radioOn('size256')),
  'easy, 1900 and the largest map are chosen',
);
check(named('disasters').on && named('autobudget').on, 'both ticks are on');
const choosers = (kind) => win.controls.filter((c) => new RegExp('^' + kind + '\\d$').test(c.name));
check(
  choosers('landscape').length === 5 &&
    choosers('trees').length === 5 &&
    choosers('buildings').length === 3 &&
    ['landscape', 'trees', 'buildings'].every(
      (kind) => choosers(kind).filter((c) => c.on).length === 1 && choosers(kind)[0].on,
    ),
  'five landscapes, five tree sets, three building sets, the first of each chosen',
);
check(named('preview') && named('preview').value === '0,0,0', 'the picture of the city to be');

// ----- 2. typing -----
await p.keyboard.type('Ianville');
await p.keyboard.press('Tab');
await p.keyboard.type('Ianx');
await p.keyboard.press('Backspace');
win = await piece('newcity');
check(
  named('cityname') && win.controls.find((c) => c.name === 'cityname').words === 'Ianville',
  'the first key replaces the chosen name',
  win.controls.find((c) => c.name === 'cityname').words,
);
check(
  win.controls.find((c) => c.name === 'mayorname').words === 'Ian',
  'Tab goes to the mayor’s name, chosen in turn; Backspace takes a letter off',
  win.controls.find((c) => c.name === 'mayorname').words,
);

// ----- 3. the choosers -----
await click('newcity', 'trees3');
win = await piece('newcity');
check(
  win.controls.find((c) => c.name === 'trees3').on &&
    !win.controls.find((c) => c.name === 'trees1').on &&
    win.controls.find((c) => c.name === 'preview').value === '0,2,0',
  'a tree set clicked is chosen and the picture shows it',
);
// Select opens the Building Replacement Manager on the new city's set: a replacement kept with
// its tick goes on the city made (game-manager tests the window itself)
await click('newcity', 'select');
await p.waitForTimeout(400);
const manager = await piece('manager');
check(!!manager, 'Select opens the Building Replacement Manager', !!manager);
let pending = null;
if (manager) {
  pending = await p.evaluate(() => {
    const w = window.sc3kui.desk.find('manager');
    const strip = w.controls.find((c) => c.name === 'strip');
    const cell = strip.cells[strip.current];
    return { id: cell.entry.id, number: window.sc3k.assets.userBuildingsOf(1)[0].number };
  });
  await click('manager', 'replace');
  await click('manager', 'ok');
}

// ----- 4. the tick -----
// the window's sounds as the game's code plays them (SIMUI.DLL 0x1005bb2e, 0x1005e3a1;
// docs/sound/WINDOW-SOUNDS-NOTES.md): radios 13, the strips and Select 146, the tick and the X 13,
// the two tick boxes nothing
{
  const got = await soundsOf(p, 'newcity');
  const wrong = soundsDiffer(got, {
    disasters: '',
    autobudget: '',
    ok: 'tick',
    trees3: 'small',
    landscape1: 'small',
    select: 'small',
    size128: 'tick',
    level2: 'tick',
    ...(got && 'close' in got ? { close: 'tick' } : {}),
  });
  check(!wrong.length, "New City's clicks sound as the game's", wrong);
}
await click('newcity', 'size128');
await click('newcity', 'level2');
await click('newcity', 'year1950');
await click('newcity', 'ok');
await p.waitForFunction(() => window.sc3kui.desk.find('terrainedit'), null, { timeout: 60000 });
await frame();
scale = await p.evaluate(() => (window.sc3kui.fit ? window.sc3kui.fit() : window.sc3k ? 1 : 1));
const deskNow = await p.evaluate(() => [window.sc3kui.desk.w, window.sc3kui.desk.h]);
const panel = await piece('terrainedit');
check(
  panel &&
    panel.x === deskNow[0] - 172 &&
    panel.y === Math.floor((deskNow[1] - 480) / 2) &&
    !(await piece('toolbar')) &&
    !(await piece('newcity')),
  'Terrain Edit: the panel at the right edge, in the middle of the height, no frame',
  panel && [panel.x, panel.y, deskNow],
);
// its sounds (SIMUI.DLL 0x100607ab, 0x100613d1): a feature picked and the two long buttons 13,
// the small buttons and the tools nothing
{
  const got = await soundsOf(p, 'terrainedit');
  const tools = got ? Object.keys(got).filter((n) => /^tool/.test(n)) : [];
  const wrong = soundsDiffer(got, {
    features: 'tick',
    regenerate: 'tick',
    accept: 'tick',
    zoomin: '',
    turnleft: '',
    ...Object.fromEntries(tools.map((n) => [n, ''])),
  });
  check(tools.length > 0 && !wrong.length, "Terrain Edit's clicks sound as the game's", [
    tools,
    wrong,
  ]);
}
const city = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    return {
      N: s.city.N,
      funds: s.city.funds,
      date: s.sim.date,
      name: s.name,
      zoom: s.zoom,
      rot: s.rot,
      free: s.editor.free,
      made: making.made,
    };
  });
let now = await city();
check(
  now.N === 128 &&
    now.funds === 20000 &&
    now.date.y === 1950 &&
    now.date.m === 1 &&
    now.date.d === 1 &&
    now.name === 'Ianville' &&
    now.zoom === 0 &&
    now.free,
  'the new city: 128 tiles, $20,000, 1 January 1950, its name, the smallest zoom, free tools',
  now,
);
check(
  pending &&
    (await p.evaluate(([id]) => window.sc3k.city.replacements.get(id), [pending.id])) ===
      pending.number,
  'the new city has the replacement kept in the Manager',
  pending,
);

// ----- 5. Pick Features and Re-Generate -----
// a point of the picture's part of a colour, by the game's picture of its parts
const partPoint = (colour) =>
  p.evaluate(
    ([rgb]) => {
      const hit = window.sc3kui.desk.paint.art.picture(TERRAIN_FILE, TERRAIN_AT.features.hit);
      let sx = 0;
      let sy = 0;
      let n = 0;
      for (let y = 0; y < hit.h; y++) {
        for (let x = 0; x < hit.w; x++) {
          const v = hit.px[y * hit.w + x];
          const near =
            v >>> 24 > 128 &&
            Math.abs((v & 0xff) - rgb[0]) < 64 &&
            Math.abs(((v >>> 8) & 0xff) - rgb[1]) < 64 &&
            Math.abs(((v >>> 16) & 0xff) - rgb[2]) < 64;
          if (near) {
            sx += x;
            sy += y;
            n++;
          }
        }
      }
      return [Math.round(sx / n), Math.round(sy / n)];
    },
    [colour],
  );
const features = await control('terrainedit', 'features');
const onPicture = async (colour) => {
  const [x, y] = await partPoint(colour);
  await p.mouse.click((features.x + x + 0.5) * scale, (features.y + y + 0.5) * scale);
  await frame();
};
await onPicture([255, 0, 0]);
await onPicture([0, 0, 255]);
const picked = (await control('terrainedit', 'features')).value;
check(
  picked === '2,topLeft',
  'the top left edge puts a coast there, the middle goes on to a river',
  picked,
);
await click('terrainedit', 'regenerate');
now = await city();
// the share of each edge's tiles under water: the coast's edge nearly all, the edge across from
// it far less (Re-Generate takes a new seed, and the river picked may cross that edge here and
// there, so no one tile is asked about)
const shore = await p.evaluate(() => {
  const c = window.sc3k.city;
  const wet = (x, y) => c.waterAt(x, y) > c.landAt(x, y);
  let near = 0;
  let far = 0;
  for (let x = 8; x < 120; x++) {
    near += wet(x, 0) ? 1 : 0;
    far += wet(x, 127) ? 1 : 0;
  }
  return [near / 112, far / 112];
});
check(
  now.made === 2 && now.N === 128 && shore[0] > 0.7 && shore[1] < shore[0] - 0.3,
  'Re-Generate makes new ground with the sea along the top left edge (y = 0)',
  [now.made, shore],
);

// ----- 6. the panel's buttons -----
// the game's tips on the ten small buttons (SC3StringsGUI)
const tips = {};
for (const name of [
  'zoomin',
  'zoomout',
  'turnleft',
  'turnright',
  'tool17',
  'tool18',
  'tool19',
  'tool1a',
  'tool1b',
  'tool1c',
]) {
  tips[name] = (await control('terrainedit', name)).tip;
}
check(
  tips.zoomin === 'Zoom In' &&
    tips.zoomout === 'Zoom Out' &&
    tips.turnleft === 'Rotate Clockwise' &&
    tips.turnright === 'Rotate Counter Clockwise' &&
    tips.tool17 === 'Lower Terrain' &&
    tips.tool18 === 'Raise Terrain' &&
    tips.tool19 === 'Level Terrain' &&
    tips.tool1a === 'Create Surface Water' &&
    tips.tool1b === 'Plant Trees' &&
    tips.tool1c === 'Demolish',
  'the ten small buttons carry the game’s tips',
  tips,
);
await click('terrainedit', 'zoomin');
// the left button's tip says clockwise: it turns the view the way the small map's right button does
await click('terrainedit', 'turnleft');
now = await city();
const compass = (await control('terrainedit', 'compass')).value;
check(now.zoom === 1 && now.rot === 1 && compass === 1, 'zoom in and turn; the compass turns', [
  now.zoom,
  now.rot,
  compass,
]);
await click('terrainedit', 'tool18');
check((await p.evaluate(() => inHand())) === RAISE, 'the panel’s Raise Terrain is in hand');
const spot = await p.evaluate(() => {
  const s = window.sc3k;
  const n = s.city.N / 2;
  const [px, py] = s.scene.tileToScreen(n, n);
  // the whole map's land: on rough new ground the tile under the point need not be (n, n)
  const land = s.city.land.reduce((a, h) => a + h, 0);
  return { at: [px - s.cam.x, py - s.cam.y], land, funds: s.city.funds };
});
await p.mouse.move(...spot.at);
await p.mouse.down();
await p.mouse.up();
await frame();
const after = await p.evaluate(() => {
  const s = window.sc3k;
  return { land: s.city.land.reduce((a, h) => a + h, 0), funds: s.city.funds };
});
check(
  after.land > spot.land && after.funds === spot.funds,
  'Raise Terrain lifts the ground for nothing',
  [spot, after],
);

// ----- 7. Accept this Terrain -----
await click('terrainedit', 'accept');
await frame();
const names = (await tree()).map((w) => w.name);
now = await city();
check(
  !names.includes('terrainedit') &&
    names.includes('toolbar') &&
    names.includes('tips') &&
    !now.free,
  'Accept: the panel goes, the frame and the tip come up, tools cost money again',
  [names, now.free],
);

// ----- 8. New City from the Settings menu -----
await click('tips', 'ok');
const fromSettings = async () => {
  const bar = await piece('toolbar');
  if (!bar.controls.some((c) => c.name === 'tool9004')) {
    await click('toolbar', 'root8');
  }
  const button = await control('toolbar', 'tool9004');
  await click('toolbar', 'tool9004');
  return button;
};
const button = await fromSettings();
let question = await piece('message');
check(
  !button.disabled && !!question && !(await piece('newcity')),
  'the Settings menu’s New City is live and asks the save question first',
  [button.disabled, question && question.title],
);
await click('message', 'answer1');
await p.waitForFunction(() => window.sc3kui.desk.find('newcity'), null, { timeout: 10000 });
const waiting = await p.evaluate(() => [window.sc3k.city && window.sc3k.city.N, clock.waits()]);
check(
  waiting[0] === 128 && waiting[1],
  'No opens New City Options over the city, which waits',
  waiting,
);
await p.keyboard.press('Escape');
await frame();
check(
  !(await piece('newcity')) &&
    !!(await piece('toolbar')) &&
    (await p.evaluate(() => window.sc3k.city && window.sc3k.city.N === 128)) &&
    !(await p.evaluate(() => clock.waits())),
  'its X leaves the city open with its frame',
);
await fromSettings();
question = await piece('message');
if (question) {
  await click('message', 'answer1');
}
await p.waitForFunction(() => window.sc3kui.desk.find('newcity'), null, { timeout: 10000 });
await click('newcity', 'size64');
await click('newcity', 'ok');
await p.waitForFunction(() => window.sc3kui.desk.find('terrainedit'), null, { timeout: 60000 });
await frame();
now = await city();
check(
  now.N === 64 && !(await piece('toolbar')) && now.free,
  'the tick puts the city away and opens Terrain Edit on a new one, with no frame',
  [now, (await tree()).map((w) => w.name)],
);

check(!errs.length, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
