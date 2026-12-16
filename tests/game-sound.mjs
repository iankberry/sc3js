// Sound on the game page (docs/ui/FRAME-NOTES.md, "Sound on the game page").  The page is opened
// with its sound on, and what it plays is read from the sound engine's log in place of ears, as
// tests/sound.mjs does for the viewer.
//  1. The game's sound files are found, the loading loop plays until the city is on the screen
//     and a song starts with the city.
//  2. The sound's settings: the mute and "next song" work, the volumes (set in the game's
//     Preferences window, tests/game-prefs.mjs) and the mute are kept where the viewer keeps them,
//     our settings window's Reset puts the volumes back and forgets them, and its Information page
//     says how the sound stands.
//  3. The game's windows click: a root button of the toolbar and a tool's button make the button
//     click, a window's X the close sound.
//  4. Tools: a road laid, a click where the tool cannot work, a police station placed (the thud
//     of placing comes last), the bulldozer, Raise Terrain's held sound (a click, then a drag that
//     holds its loop until the button comes up), Query on a road.
//  5. The view and the clock: the zoom keys, turning the map, the speeds, pause and going on; the
//     bar's lights and the small map's buttons make those sounds alone, with no button click.
//  6. The viewer opened in the same browser has the volume set here.
// usage: python3 serve.py, then node tests/game-sound.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global centreInFrame, information, nextSong, openOrdinanceWindow, setSound, soundSettings, soundState, takeQuery, takeTool */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, ctx, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
// The page is opened still (nothing moves by itself), with the sound it would otherwise leave off.
await p.goto('http://localhost:8765/' + page_ + '?still&sound&invented&city=Farmsville');
await p.waitForFunction(
  () =>
    window.sc3k &&
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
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
// the engine's log and how the audio stands
const sound = () => p.evaluate(() => soundState());
const lines = async () => (await sound()).log.length;
// the numbers of the sounds played since line `from` of the log
const played = async (from) =>
  (await sound()).log
    .slice(from)
    .filter((line) => line.what === 'play')
    .map((line) => line.number);
// what the log says since line `from`, without the sounds played and the background's lines
const BACKGROUND = new Set([
  'loop to',
  'loop start',
  'loop stop',
  'chance',
  'script start',
  'script fade',
  'script stop',
]);
const said = async (from) =>
  (await sound()).log
    .slice(from)
    .filter((line) => line.what !== 'play' && !BACKGROUND.has(line.what))
    .map((line) => line.what + (line.why ? ' (' + line.why + ')' : ''));
// The sounds a step made, by number.
const step = async (what, wanted, act) => {
  const mark = await lines();
  await act();
  await frame();
  const got = await played(mark);
  check(got.join() === wanted.join(), what, got);
};
const tree = () => p.evaluate(() => (window.sc3kui.desk.draw(), window.sc3kui.desk.tree()));
const control = async (win, name) =>
  (await tree()).find((w) => w.name === win).controls.find((c) => c.name === name);
const press = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(c.x + c.w / 2, c.y + c.h / 2);
  await frame();
};
// where a tile is on the page
const at = (x, y) =>
  p.evaluate(
    ([tx, ty]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(tx, ty);
      return [px - s.cam.x, py - s.cam.y];
    },
    [x, y],
  );

// ----- 1. the loading loop and the first song -----
let s = await sound();
check(s.on && s.files > 800, 'the game’s sound files are found in the folder', [
  s.on,
  s.files,
  s.why,
]);
const first = s.log.map((line) => line.what);
check(
  first.indexOf('loop') === 0 &&
    s.log[0].file === 'music/3kloop.wav' &&
    first.indexOf('loop end') > 0 &&
    first.indexOf('song') > first.indexOf('loop end'),
  'the loading loop plays until the city is on the screen, and a song starts with the city',
  s.log.slice(0, 6),
);
check(s.music === 'playing' && !!s.song, 'a song is playing', [s.music, s.song]);

// ----- 2. the sound's settings -----
await p.click('#gear');
await p.waitForTimeout(500);
s = await sound();
check(s.running, 'a click in the page lets the sound run', [s.running, s.why]);
// the three volumes as the page keeps them, of 100
const sliders = () =>
  p.evaluate(() => {
    const kept = soundSettings();
    return [kept.music, kept.effects, kept.ambience].join();
  });
check((await sliders()) === '60,60,40', 'the volumes stand at 60, 60 and 40', await sliders());
check(
  s.volumes.music === 614 && s.volumes.effects === 614 && s.volumes.ambience === 410,
  'the engine has them as the game’s volumes, of 1024',
  s.volumes,
);
// a volume set as the Preferences window's slider sets it
const slide = (bus, value) => p.evaluate(([bus, value]) => setSound(bus, value), [bus, value]);
const keptNow = () => p.evaluate(() => JSON.parse(localStorage.getItem('sc3k-sound-settings')));
check((await keptNow()) === null, 'nothing is kept until a setting is changed');
await slide('music', 25);
await slide('effects', 100);
s = await sound();
check(
  s.volumes.music === 256 && s.volumes.effects === 1024,
  'a volume set is the engine’s',
  s.volumes,
);
await p.evaluate(() => setSound('muted', true));
s = await sound();
const kept = await keptNow();
check(
  s.muted && kept.muted && kept.music === 25 && kept.effects === 100,
  'the mute and the volumes are kept',
  kept,
);
await p.evaluate(() => setSound('muted', false));
const from = await lines();
const before = s.song;
await p.evaluate(() => nextSong());
s = await sound();
check(
  s.song && s.song !== before && (await said(from)).join() === 'song stop (skipped),song',
  '“Next song” stops the song and starts another',
  [before, s.song, await said(from)],
);
// the Information page
await p.click('#tabinfo');
const info = await p.evaluate(() =>
  Object.fromEntries(information().find(([heading]) => heading === 'Sound')[1]),
);
check(
  info.Sound === 'on' &&
    +info['Sound files found'] > 800 &&
    info.Song === s.song &&
    info.Volumes === 'music 25, effects 100, ambience 40',
  'the Information page says the sound is on, how many files it found, the song and the volumes',
  info,
);
check(
  (await p.locator('#infobody h3', { hasText: 'Sound' }).count()) === 1,
  'under a heading of its own',
);
await p.click('#tabgeneral');
await p.click('#resetours');
s = await sound();
check(
  (await sliders()) === '60,60,40' &&
    s.volumes.music === 614 &&
    s.volumes.effects === 614 &&
    (await keptNow()) === null,
  'Reset puts the volumes back and forgets what was kept',
  [await sliders(), s.volumes, await keptNow()],
);
await slide('music', 30);
await p.keyboard.press('Escape');
check(await p.evaluate(() => document.getElementById('ours').hidden), 'Esc puts our window away');

// ----- 3. the game's windows click -----
// level dry empty land with nothing on it, 12 x 6, and the view on it
const spot = await p.evaluate(() => {
  const state = window.sc3k;
  const editor = state.editor;
  for (let y = 40; y < state.city.N - 20; y++) {
    for (let x = 40; x < state.city.N - 20; x++) {
      let ok = true;
      for (let dy = 0; dy < 6 && ok; dy++) {
        for (let dx = 0; dx < 12 && ok; dx++) {
          ok =
            editor.canZone(x + dx, y + dy) &&
            !state.city.zoneAt(x + dx, y + dy) &&
            editor.canPlant(x + dx, y + dy) &&
            state.city.landAt(x + dx, y + dy) === state.city.landAt(x, y);
        }
      }
      if (ok) {
        centreInFrame(x + 6, y + 3);
        return [x, y];
      }
    }
  }
  return null;
});
await frame();
check(!!spot, 'the city has open ground', spot);
const [X, Y] = spot;
await step('a root button of the toolbar makes the button click', [12], () =>
  press('toolbar', 'root3'),
);
await step('and so does the road’s button in its menu', [12], () => press('toolbar', 'tool4001'));

// ----- 4. tools -----
const roadFrom = await at(X, Y);
const roadTo = await at(X + 8, Y);
await step('a road laid by two clicks makes the road tool’s sound, once', [14], async () => {
  await p.mouse.click(...roadFrom);
  await p.mouse.move(...roadTo, { steps: 6 });
  await frame();
  await p.mouse.click(...roadTo);
});
// a police station: not on the road, where the click makes the error sound
await p.keyboard.press('p');
await step('a building on top of a road makes the error sound', [30], async () => {
  await p.mouse.move(...(await at(X + 4, Y)));
  await frame();
  await p.mouse.click(...(await at(X + 4, Y)));
});
const mark = await lines();
const stationAt = await at(X + 4, Y + 3);
await p.mouse.move(...stationAt);
await frame();
await p.mouse.click(...stationAt);
await frame();
s = await sound();
const thud = s.log.slice(mark).filter((line) => line.what === 'play');
check(
  (await p.evaluate(([x, y]) => !!window.sc3k.editor.buildingAt(x + 4, y + 3), spot)) &&
    thud.length >= 1 &&
    thud[thud.length - 1].file === 'sfx/interface/bldplop.xa',
  'a police station placed ends with the thud of placing',
  thud,
);
await p.keyboard.press('b');
await step('the bulldozer makes its own', [5], async () => {
  await p.mouse.move(...(await at(X + 8, Y)));
  await frame();
  await p.mouse.click(...(await at(X + 8, Y)));
});
await p.keyboard.press('Escape');
// Raise Terrain holds its sound (sound/tool-sounds.js): a click plays its opening once and its
// loop dies away; a drag plays the opening once and holds the loop at full while the ground
// moves, then lets it die away where the button comes up
const RAISE = 0x825ad7f6;
const raiseAt = await at(X + 10, Y + 4);
await p.evaluate((n) => takeTool(n), RAISE);
await p.mouse.move(...raiseAt);
await frame();
const loopGone = () =>
  p.waitForFunction(() => !soundState().held.some((key) => key.startsWith('held ')), null, {
    timeout: 10000,
  });
await step('a click of Raise Terrain plays its opening once', [18], async () => {
  await p.mouse.down();
  await p.mouse.up();
});
await loopGone();
const raiseMark = await lines();
await p.mouse.down();
await p.mouse.move(...(await at(X + 11, Y + 4)), { steps: 8 });
await p.waitForFunction(() => soundState().held.includes('held 18'), null, { timeout: 5000 });
const holding = await sound();
await p.mouse.up();
await loopGone();
const raiseLog = (await sound()).log.slice(raiseMark);
check(
  raiseLog
    .filter((line) => line.what === 'play')
    .map((line) => line.number)
    .join() === '18' &&
    raiseLog.some(
      (line) => line.what === 'loop start' && line.file === 'sfx/interface/terloop.xa',
    ) &&
    raiseLog.some((line) => line.what === 'loop stop') &&
    holding.heldGain['held 18'] > 0,
  'a drag of Raise Terrain plays its opening once, holds its loop and lets it die away',
  raiseLog.map((line) => line.what + ' ' + (line.number || line.file || line.volume || '')),
);
await p.keyboard.press('Escape');
// Query taken up, as the bar's question mark does
await p.evaluate(() => takeQuery());
// the road's far end, clear of the police station's picture (Query takes what the pointer is on)
// (then the window opens with the close sound, as the game's Query tool plays event 45 after it,
// SIMUI.DLL 0x10010c39)
await step(
  'Query on a road answers with the road tool’s sound, then the window’s',
  [14, 56],
  async () => {
    await p.mouse.click(...(await at(X + 7, Y)));
  },
);
check(
  (await tree()).some((w) => w.name === 'query'),
  'and the Query window is open',
  (await tree()).map((w) => w.name),
);
await step('its X makes the close sound', [56], () => press('query', 'close'));
// the Ordinances window's tick sounds as an X (SIMUI.DLL 0x1000b3d2: event 41)
await p.evaluate(() => openOrdinanceWindow());
await frame();
await step('the Ordinances window’s tick makes the close sound', [56], () =>
  press('ordinances', 'ok'),
);

// ----- 5. the view and the clock -----
await p.mouse.move(...(await at(X + 6, Y + 5)));
const zoom = await p.evaluate(() => window.sc3k.zoom);
check(zoom === 2, 'the city opens at the middle zoom', zoom);
await step('a zoom key nearer makes the zoom sound', [1], () => p.keyboard.press('4'));
await step('the same key again makes none', [], () => p.keyboard.press('4'));
await step('a zoom key further makes the other', [2], () => p.keyboard.press('3'));
await step('turning the map makes its sound', [4, 4], async () => {
  await p.keyboard.press('PageDown');
  await p.keyboard.press('PageUp');
});
await step('the clock’s second light makes the second speed’s sound and no click', [26], () =>
  press('infobar', 'speed2'),
);
await step('the same speed again makes none', [], () => press('infobar', 'speed2'));
await step('/ stops the clock with the pause sound', [24], () => p.keyboard.press('/'));
await step('and starts it again with the play sound', [23], () => p.keyboard.press('/'));
await p.keyboard.press('/');
await step('the small map’s zoom button makes the zoom sound and no click', [1], () =>
  press('smallmap', 'zoomin'),
);
await step('and its turn button the turn’s', [4], () => press('smallmap', 'turnleft'));

// ----- 6. the viewer has the same settings -----
const viewer = await ctx.newPage();
await viewer.goto('http://localhost:8765/SC3JS-Viewer.html?game&still&invented');
await viewer.waitForFunction(() => window.sc3k && window.sc3k.scene, null, { timeout: 120000 });
const there = await viewer.evaluate(() => document.getElementById('volmusic').value);
check(there === '30', 'the viewer’s Sound panel has the music where this page put it', there);
await viewer.close();

check(errs.length === 0, 'no errors on the console', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
