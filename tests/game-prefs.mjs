// The game's Preferences and City Options windows on the game page
// (game/settings/preferences-window.js, game/settings/city-options.js,
// docs/ui/PREFERENCES-NOTES.md).  The page is opened on a city with its sound on.
//  1. The Settings menu's Preferences opens the window in the middle of the screen with the
//     game's title, and the clock waits while it is up.  It opens with the choices a page starts
//     with: closest three zooms of traffic, two of Sims, animations on, the three volumes as kept,
//     every part of the sound on, the tips and going to disasters ticked, 3D sound off and
//     greyed, and the songs of the game's list.
//  2. Its sound is heard as it changes and goes back with the X: a slider moved sets its volume;
//     Music ticked off silences it and greys the list and the preview's buttons; Esc puts every
//     one back.
//  3. The tick keeps everything: Closest Zoom of traffic, no Sims, animations off and a volume;
//     cars are then drawn at the closest zoom alone, people at none, and the moving parts of
//     buildings stand still.  Opened again, it shows what was kept.
//  4. The music list: a click on a tick switches a song off for the city's music, a click on a
//     name chooses it, and Play plays the song chosen, which Stop stops; the list scrolls by its
//     arrows to its last row.
//  5. Auto Go To Disasters off: a fire that starts leaves the view where it is.
//  6. City Options from the Settings menu: the window with the game's title, the city's name and
//     its mayor's, its description, its two switches and its sets.  The names typed and the
//     disasters ticked off, the tick puts them on the city: the bar's name, the city's record and
//     the Load window's record in the file it saves.  A tree set chosen draws the city in it.
//  7. Our settings window's Preferences button opens the game's.
// usage: python3 serve.py, then node tests/game-prefs.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global anim, clock, page, readPreview, setSound, settings, soundSettings, soundSongs, soundState */
import { openBrowser, soundsDiffer, soundsOf } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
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
const tree = () => p.evaluate(() => (window.sc3kui.desk.draw(), window.sc3kui.desk.tree()));
const piece = async (name) => (await tree()).find((w) => w.name === name);
const control = async (win, name) => {
  const found = await piece(win);
  return found ? found.controls.find((c) => c.name === name) : undefined;
};
const middle = (c) => [c.x + c.w / 2, c.y + c.h / 2];
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};
// a text of the windows' own table
const words = (table, number) =>
  p.evaluate(([t, n]) => window.sc3kui.desk.paint.art.text(t, n), [table, number]);
// the Settings menu's button that sends `tool`, clicked
const fromSettings = async (tool) => {
  const bar = await piece('toolbar');
  if (!bar.controls.some((c) => c.name === tool)) {
    await click('toolbar', 'root8');
  }
  await click('toolbar', tool);
};
// whether a radio button of the window is the one chosen in its set
const radioOn = (win, name) =>
  p.evaluate(
    ([w, n]) => {
      const one = window.sc3kui.desk.find(w).controls.find((c) => c.name === n);
      return one.set.value === one.value;
    },
    [win, name],
  );
const kept = () =>
  p.evaluate(() => ({
    sound: soundSettings(),
    traffic: settings.traffic,
    sims: settings.sims,
    animations: settings.animations,
    goToDisasters: settings.goToDisasters,
    drawnFrom: window.sc3k.motion && window.sc3k.motion.drawnFrom,
    still: anim.partsStill,
  }));
const sound = () => p.evaluate(() => soundState());
// the sound runs once the page has been clicked
await p.mouse.click(300, 300);
await frame();

// ----- 1. the window -----
await fromSettings('tool9001');
let win = await piece('preferences');
const desk = await p.evaluate(() => [window.sc3kui.desk.w, window.sc3kui.desk.h]);
check(
  win &&
    win.title === (await words('sc3stringswindow', 0x14e)) &&
    win.w === 480 &&
    win.h === 472 &&
    Math.abs(win.x - (desk[0] - 480) / 2) <= 1 &&
    Math.abs(win.y - (desk[1] - 472) / 2) <= 1,
  'the Settings menu’s Preferences opens the window, 480 x 472, in the middle',
  win && [win.title, win.x, win.y, win.w, win.h, desk],
);
check(await p.evaluate(() => clock.waits()), 'the clock waits while it is up');
const named = (name) => win.controls.find((c) => c.name === name);
// its sounds as the game's code plays them (SIMUI.DLL 0x10055e07, 0x10058f14;
// docs/sound/WINDOW-SOUNDS-NOTES.md): a radio's change 146, a tick box 13, the tick and the X 13,
// the music's play and stop 146
{
  const got = await soundsOf(p, 'preferences');
  const radios = win.controls.filter((c) => c.kind === 'radio').map((c) => c.name);
  const wrong = soundsDiffer(got, {
    ...Object.fromEntries(radios.map((n) => [n, 'small'])),
    musicOn: 'tick',
    ok: 'tick',
    close: 'tick',
    play: 'small',
    stop: 'small',
  });
  check(radios.length === 9 && !wrong.length, "the window's clicks sound as the game's", wrong);
}
check(
  (await radioOn('preferences', 'traffic:closest3')) &&
    (await radioOn('preferences', 'sims:simsClosest2')) &&
    (await radioOn('preferences', 'animations:on')) &&
    win.controls.filter((c) => c.kind === 'radio').length === 9,
  'nine radio buttons: closest three zooms of traffic, two of Sims, animations on',
);
check(
  named('volume:music').value === 614 &&
    named('volume:effects').value === 614 &&
    named('volume:ambience').value === 410,
  'the volumes stand as kept, of the game’s 1024',
  ['music', 'effects', 'ambience'].map((bus) => named('volume:' + bus).value),
);
check(
  named('musicOn').on &&
    named('ambienceOn').on &&
    named('effectsOn').on &&
    named('tips').on &&
    named('goToDisasters').on &&
    !named('sound3d').on &&
    named('sound3d').disabled,
  'every part of the sound on, the tips and disasters ticked, 3D sound off and greyed',
);
const songs = await p.evaluate(() => window.sc3k && soundState().on);
const listRows = named('musiclist').words.split('\n');
check(
  songs && listRows.length === 17 && listRows.every((row) => row.startsWith('[x] ')),
  'the music list has the game’s 17 songs, each on',
  listRows,
);

// ----- 2. the sound as it changes, and the X -----
const slider = named('volume:music');
await p.mouse.click(slider.x + 6 + Math.round((slider.w - 12) / 4), slider.y + 5);
await frame();
let now = await kept();
let heard = await sound();
check(
  now.sound.music > 20 && now.sound.music < 30 && Math.abs(heard.volumes.music - 256) < 40,
  'a slider moved sets its volume at once',
  [now.sound.music, heard.volumes],
);
await click('preferences', 'musicOn');
win = await piece('preferences');
now = await kept();
heard = await sound();
check(
  !now.sound.musicOn &&
    heard.volumes.music === 0 &&
    named('musiclist').disabled &&
    named('play').disabled &&
    named('stop').disabled,
  'Music ticked off silences it and greys the list and the preview',
  [now.sound.musicOn, heard.volumes, named('play').disabled],
);
await p.keyboard.press('Escape');
await frame();
now = await kept();
heard = await sound();
check(
  !(await piece('preferences')) &&
    now.sound.music === 60 &&
    now.sound.musicOn &&
    heard.volumes.music === 614 &&
    !(await p.evaluate(() => clock.waits())),
  'Esc puts the window away and the sound back as it was',
  [now.sound, heard.volumes],
);

// ----- 3. the tick -----
await fromSettings('tool9001');
await click('preferences', 'traffic:closest1');
await click('preferences', 'sims:none');
await click('preferences', 'animations:off');
const effects = await control('preferences', 'volume:effects');
await p.mouse.click(effects.x + 6, effects.y + 5);
await frame();
now = await kept();
check(
  now.traffic === 3 && now.sims === 2 && now.animations === true,
  'the radio buttons change nothing until the tick',
  now,
);
await click('preferences', 'ok');
now = await kept();
check(
  !(await piece('preferences')) &&
    now.traffic === 1 &&
    now.sims === 0 &&
    now.animations === false &&
    now.sound.effects === 0,
  'the tick keeps every choice',
  now,
);
check(
  now.drawnFrom && now.drawnFrom.cars === 4 && now.drawnFrom.people === 5 && now.still === true,
  'cars are drawn at the closest zoom alone, people at none, and buildings’ moving parts stand still',
  [now.drawnFrom, now.still],
);
await fromSettings('tool9001');
check(
  (await radioOn('preferences', 'traffic:closest1')) &&
    (await radioOn('preferences', 'sims:none')) &&
    (await radioOn('preferences', 'animations:off')) &&
    (await control('preferences', 'volume:effects')).value === 0,
  'opened again, the window shows what was kept',
);
// back as they came
await click('preferences', 'traffic:closest3');
await click('preferences', 'sims:simsClosest2');
await click('preferences', 'animations:on');
await click('preferences', 'ok');
await p.evaluate(() => setSound('effects', 60));
now = await kept();
check(
  now.drawnFrom.cars === 2 && now.drawnFrom.people === 3 && now.still === false,
  'and put back, they are drawn at the zooms they were',
  now,
);

// ----- 4. the music list -----
await fromSettings('tool9001');
const list = await control('preferences', 'musiclist');
win = await piece('preferences');
const rowY = (i) => win.y + 182 + i * 18 + 7;
const off = await p.evaluate(() => soundSongs()[1].id);
await p.mouse.click(win.x + 223 + 6, rowY(1));
await frame();
now = await kept();
check(
  now.sound.songsOff.join() === String(off) &&
    (await control('preferences', 'musiclist')).words.split('\n')[1].startsWith('[ ] '),
  'a click on a song’s tick switches it off',
  now.sound.songsOff,
);
await p.mouse.click(win.x + 223 + 6, rowY(1));
await p.mouse.click(win.x + 260, rowY(2));
await frame();
check(
  (await control('preferences', 'musiclist')).chosen === 2 &&
    (await kept()).sound.songsOff.length === 0 &&
    (await p.evaluate(() => settings.musicRow)) === 2,
  'a click on a name chooses it',
  (await control('preferences', 'musiclist')).chosen,
);
const wanted = await p.evaluate(() => soundSongs()[2].name);
await click('preferences', 'play');
heard = await sound();
check(heard.song === wanted, 'Play plays the song chosen', [heard.song, wanted, heard.music]);
await click('preferences', 'stop');
heard = await sound();
check(!heard.song, 'and Stop stops it', [heard.song, heard.music]);
for (let i = 0; i < 12; i++) {
  await p.mouse.click(list.x + list.w - 8, list.y + list.h - 8);
}
await frame();
const shownRows = (await control('preferences', 'musiclist')).words.split('\n');
check(shownRows.length === 17, 'the list scrolls by its arrows', shownRows.length);
await p.keyboard.press('Escape');
await frame();

// ----- 5. Auto Go To Disasters -----
const view = () => p.evaluate(() => [window.sc3k.cam.x, window.sc3k.cam.y].join());
await p.evaluate(() => {
  settings.goToDisasters = false;
});
const before = await view();
await p.evaluate(() => page.daysRan({ fire: { x: 3, y: 3 } }));
await frame();
check((await view()) === before, 'with Auto Go To Disasters off a fire leaves the view', [
  before,
  await view(),
]);
await p.evaluate(() => {
  settings.goToDisasters = true;
});
await p.evaluate(() => page.daysRan({ fire: { x: 3, y: 3 } }));
await frame();
check((await view()) !== before, 'and on, the view goes to it', [before, await view()]);

// ----- 6. City Options -----
const choicesBefore = await p.evaluate(() => window.sc3k.city.choices);
await fromSettings('tool900a');
win = await piece('cityoptions');
const own = (name) => win.controls.find((c) => c.name === name);
check(
  win &&
    win.title === (await words('sc3stringswindow', 0x21c)) &&
    own('cityname').words === choicesBefore.name &&
    own('mayorname').words === choicesBefore.mayor &&
    !!own('description') &&
    own('disasters').on === choicesBefore.disasters &&
    own('autobudget').on === choicesBefore.autoBudget &&
    !own('level1') &&
    !own('size256'),
  'the Settings menu’s City Options: the title, the names, a description, the switches; no difficulty or size',
  win && [win.title, own('cityname') && own('cityname').words, choicesBefore],
);
await p.keyboard.type('Prefsville');
await p.keyboard.press('Tab');
await p.keyboard.type('Mayor Pref');
await click('cityoptions', 'description');
await p.keyboard.type('A town of tests.');
await p.keyboard.press('Enter');
await p.keyboard.type('Two lines.');
await click('cityoptions', 'disasters');
const flora = await p.evaluate(() => window.sc3k.city.sets.flora);
await click('cityoptions', 'trees2');
win = await piece('cityoptions');
check(
  !!win && own('description').words === 'A town of tests.\nTwo lines.',
  'Enter in the description starts a line and leaves the window up',
  win && own('description').words,
);
await click('cityoptions', 'ok');
const after = await p.evaluate(() => {
  const s = window.sc3k;
  const record = readPreview(s.city.toFile());
  return {
    shown: s.name,
    choices: s.city.choices,
    record: record && record.figures,
    flora: s.city.sets.flora,
    description: s.city.description,
    unsaved: s.unsaved,
  };
});
check(
  !(await piece('cityoptions')) &&
    after.shown === 'Prefsville' &&
    after.choices.name === 'Prefsville' &&
    after.choices.mayor === 'Mayor Pref' &&
    after.choices.disasters === !choicesBefore.disasters &&
    after.record.name === 'Prefsville' &&
    after.record.mayor === 'Mayor Pref' &&
    after.description === 'A town of tests.\nTwo lines.' &&
    after.unsaved,
  'the tick puts the names and the switch on the city and in the file it saves',
  after,
);
check(after.flora && after.flora !== flora, 'and the tree set chosen', [flora, after.flora]);
await fromSettings('tool900a');
win = await piece('cityoptions');
check(
  own('cityname').words === 'Prefsville' && own('trees2').on && !own('disasters').on,
  'opened again, it shows them',
);
await p.keyboard.press('Escape');
await frame();

// ----- 7. our settings window -----
await p.click('#gear');
await p.click('#openprefs');
await frame();
check(
  !!(await piece('preferences')) &&
    (await p.evaluate(() => document.getElementById('ours').hidden)),
  'our settings window’s Preferences button opens the game’s',
);
await p.keyboard.press('Escape');
await frame();

check(errs.length === 0, 'no errors on the page', errs);
console.log(fails ? fails + ' failed' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
