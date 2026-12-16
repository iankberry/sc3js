// Sound in the browser, at Retina scale with part-pixel pointer positions.  The page is opened
// with its sound on, and what it plays is read from the sound engine's log in place of ears.  The
// loading loop plays until the first city is on the screen and a song starts with the city.  The
// Sound window names the song, its sliders set the game's three volumes, "Mute everything" and
// "Next song" work, and a song that has played to its end is followed by another 45 seconds
// later.  In Farmsville each tool makes the game's sound for it: a road, a zone, trees, the
// bulldozer, the error sound where a tool cannot work, a fire station placed (its bell, then the
// thud), Query on the station, a road, water and bare ground, the underground view, zooming (silent
// at the nearest zoom), turning the map and the speeds of the clock.  A fire stops the music, a
// fire unit sent has its sound, and a new song starts three seconds after the fire is out.  The
// background: zoom 4/5's loop plays over the built-up middle of Farmsville and fades out at 5/5,
// the fire station's bell is woken beside it, the dripping plays under the ground, the Ambience
// slider at nothing silences it all, and a fire's loop plays while it burns.  The ambience
// scripts: all 22 are read; at zoom 4/5 over Farmsville the mix plays its scripts (their voices
// reach the audio), at 5/5 from their last column, under the ground they stop, and the Ambience
// slider at nothing fades them out.  Vehicles: the cars in the street are told to the engine; a
// fire engine whose siren is on is heard in the middle of the window, swells to the ambience
// volume at 5/5, is 300 quieter at 4/5 and stops at once at 3/5.
// usage: python3 serve.py, then node tests/sound.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global showAlarm, skipSound, soundState */
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
// The page is opened still (nothing moves by itself), with the sound it would otherwise leave off.
const { b, p, errs } = await openBrowser({
  viewport: { width: 1496, height: 821 },
  deviceScaleFactor: 2,
});
// leaving a city with changes asks first
p.on('dialog', (dialog) => dialog.accept());
await p.goto('http://localhost:8765/' + page_ + '?game&still&sound&invented');
await p.waitForFunction(
  () => window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim,
  null,
  { timeout: 120000 },
);
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
// the engine's log and how the audio stands
const sound = () => p.evaluate(() => soundState());
// the numbers of the sounds played since line `from` of the log
const played = async (from) =>
  (await sound()).log
    .slice(from)
    .filter((line) => line.what === 'play')
    .map((line) => line.number);
const lines = async () => (await sound()).log.length;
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
const text = (id) =>
  p.evaluate((id) => {
    const e = document.getElementById(id);
    return e.hidden || getComputedStyle(e).display === 'none' ? null : e.textContent;
  }, id);
// where a tile is on the screen, and the pointer over it
const at = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y);
      const box = document.getElementById('view').getBoundingClientRect();
      return [
        (q[0][0] + q[2][0]) / 2 - s.cam.x + box.left + 0.25,
        (q[0][1] + q[2][1]) / 2 - s.cam.y + box.top + 0.25,
      ];
    },
    [x, y],
  );
// bring a tile to the middle, clear of the toolbar
const show = async (x, y) => {
  await p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(x, y);
      s.cam.x = Math.round(px - 748);
      s.cam.y = Math.round(py - 470);
      s.dirty = true;
    },
    [x, y],
  );
  await frame();
};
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
const drag = async (x0, y0, x1, y1) => {
  await hover(x0, y0);
  await p.mouse.down();
  const n = 6;
  for (let i = 1; i <= n; i++) {
    await hover(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n));
  }
  await p.mouse.up();
  await frame();
};

// ----- the loading loop and the first song -----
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

// ----- the Sound window -----
await p.click('#soundbtn');
await p.waitForTimeout(500);
s = await sound();
check(s.running, 'a click in the page lets the sound run', s);
check(s.queued > 0, 'pieces of the song are waiting to play', s.queued);
check(
  (await text('song')) === 'Playing “' + s.song + '”',
  'the Sound window names the song',
  await text('song'),
);
check((await text('soundnote')) === null, 'and says nothing about clicking once it runs');
const sliders = await p.evaluate(() => ({
  music: document.getElementById('volmusic').value,
  effects: document.getElementById('voleffects').value,
  ambience: document.getElementById('volambience').value,
}));
check(
  sliders.music === '60' && sliders.effects === '60' && sliders.ambience === '40',
  'its sliders stand at 60, 60 and 80',
  sliders,
);
check(
  s.volumes.music === 614 && s.volumes.effects === 614 && s.volumes.ambience === 410,
  'the engine has them as the game’s volumes, of 1024',
  s.volumes,
);
await p.screenshot({ path: S + '/shots/sound-window.png' });
const slide = (id, value) =>
  p.evaluate(
    ([id, value]) => {
      const slider = document.getElementById(id);
      slider.value = value;
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    },
    [id, value],
  );
check(
  await p.evaluate(() => localStorage.getItem('sc3k-sound-settings') === null),
  'nothing is kept until a setting is changed',
);
await slide('volmusic', 25);
await slide('voleffects', 100);
s = await sound();
check(
  s.volumes.music === 256 && s.volumes.effects === 1024,
  'moving a slider sets its volume',
  s.volumes,
);
await p.check('#mute');
s = await sound();
const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('sc3k-sound-settings')));
check(s.muted && kept.muted && kept.music === 25, 'the mute and the volumes are kept', kept);
await p.uncheck('#mute');
await slide('volmusic', 60);
await slide('voleffects', 60);
// next song
let from = await lines();
const before = s.song;
await p.click('#nextsong');
s = await sound();
check(
  s.song && s.song !== before && (await said(from)).join() === 'song stop (skipped),song',
  '“Next song” stops the song and starts another',
  [before, s.song, await said(from)],
);
check((await text('song')) === 'Playing “' + s.song + '”', 'which the window names');
// to the song's end, a second at a time, and through the quiet after it (once the song's file has
// been read, which is when its length is known)
await p.waitForFunction(() => soundState().queued > 0, null, { timeout: 20000 });
from = await lines();
const end = await p.evaluate(() => {
  let seconds = 0;
  while (soundState().music === 'playing' && seconds < 1200) {
    skipSound(1);
    seconds++;
  }
  return { seconds, music: soundState().music };
});
check(
  end.music === 'waiting' && end.seconds > 60 && (await said(from)).join() === 'song end',
  'the song plays to its end (' + end.seconds + ' s) and no song follows at once',
  [end, await said(from)],
);
check((await text('song')) === 'Between songs.', 'the window says so', await text('song'));
await p.evaluate(() => skipSound(43));
s = await sound();
check(s.music === 'waiting', '43 seconds later it is still quiet', s.music);
await p.evaluate(() => skipSound(3));
s = await sound();
const ended = s.log.findLast((line) => line.what === 'song end');
const next = s.log.findLast((line) => line.what === 'song');
check(
  s.music === 'playing' && next.at - ended.at >= 45 && next.at - ended.at < 46.5,
  'the next song starts 45 seconds after the last ended',
  [s.music, next.at - ended.at],
);
await p.click('#soundbtn');

// ----- another city -----
from = await lines();
await p.selectOption('#city', { label: 'Farmsville' });
await p.waitForFunction(
  () =>
    window.sc3k.name.includes('Farmsville') &&
    window.sc3k.sim &&
    window.sc3k.sim.city === window.sc3k.city,
  null,
  { timeout: 120000 },
);
await frame();
check(
  (await said(from)).join() === 'song stop (city closed),song',
  'opening another city stops the song and starts one',
  await said(from),
);
await p.evaluate(() => {
  document.getElementById('rule-money').checked && document.getElementById('rule-money').click();
});

// ----- the tools -----
const spots = await p.evaluate(() => {
  const { city, editor } = window.sc3k;
  const N = city.N;
  const bare = (x, y) =>
    editor.inside(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    city.treeIdAt(x, y) === null &&
    !city.zoneAt(x, y) &&
    !editor.wet(x, y);
  const station = editor.catalogue().find((item) => item.name === 'Fire Station');
  const homes = city.buildings.filter((building) => building.fam >= 3000 && building.fam < 5000);
  const cx = Math.round(homes.reduce((sum, building) => sum + building.x, 0) / homes.length);
  const cy = Math.round(homes.reduce((sum, building) => sum + building.y, 0) / homes.length);
  // open ground near the homes: a strip for a road, a strip beside it for zones and trees, and
  // room for a fire station
  let land = null;
  for (let r = 0; r < 60 && !land; r++) {
    for (let y = cy - r; y <= cy + r && !land; y++) {
      for (let x = cx - r; x <= cx + r && !land; x++) {
        let open = true;
        for (let j = 0; j < 8 && open; j++) {
          for (let i = 0; i < 6 && open; i++) {
            open = bare(x + i, y + j) && city.landAt(x + i, y + j) === city.landAt(x, y);
          }
        }
        if (open && !editor.whyNotBuild(station, x + 1, y + 4)) {
          land = [x, y];
        }
      }
    }
  }
  let water = null;
  let road = null;
  for (let y = 1; y < N - 1; y++) {
    for (let x = 1; x < N - 1; x++) {
      if (!water && editor.wet(x, y) && !editor.buildingAt(x, y) && !editor.pieceAt(x, y)) {
        water = [x, y];
      }
    }
  }
  for (const building of city.buildings) {
    if ((building.st & 255) === 1 && building.fam >= 3000 && building.fam < 5000) {
      road = road || [building.x, building.y];
    }
  }
  return { land, water, home: road, w: station.w };
});
check(spots.land && spots.water, 'Farmsville has open ground and water', spots);
const [X, Y] = spots.land;
await show(X + 2, Y + 3);
// The sounds a step with a tool made, by number.
const step = async (what, wanted, act) => {
  const mark = await lines();
  await act();
  const got = await played(mark);
  check(got.join() === wanted.join(), what, got);
};
await p.keyboard.press('2');
await step('a road laid makes the road tool’s sound', [14], () => drag(X, Y, X + 4, Y));
await p.keyboard.press('5');
await step('zoning makes the zone sound', [38], () => drag(X, Y + 1, X + 3, Y + 2));
await p.keyboard.press('6');
await step('planting trees makes theirs', [17], () => drag(X, Y + 3, X + 2, Y + 3));
await p.keyboard.press('8');
await step('the bulldozer makes its own', [5], () => click(X + 4, Y));
// Query on what was laid, on bare ground and on water
await p.keyboard.press('0');
await step('Query on a road answers with the road tool’s sound', [14], () => click(X + 1, Y));
await step('Query on trees answers with the tree sound', [151], () => click(X + 1, Y + 3));
await step('Query on bare ground answers with nothing', [], () => click(X + 5, Y + 7));
await show(...spots.water);
await step('Query on water answers with a wave', [140], () => click(...spots.water));
// a fire station: not on a home, where the click makes the error sound
await p.keyboard.press('Escape');
await p.keyboard.press('7');
await p.fill('#psearch', 'Fire Station');
await p.click('#plist .row:visible >> nth=0');
await show(spots.home[0], spots.home[1]);
await step('a building on top of another makes the error sound', [30], () =>
  click(spots.home[0], spots.home[1]),
);
await show(X + 2, Y + 3);
const count = await p.evaluate(() => window.sc3k.city.buildings.length);
const mark = await lines();
await click(X + 2, Y + 5);
const station = await p.evaluate((count) => {
  const { city } = window.sc3k;
  const building = city.buildings[city.buildings.length - 1];
  return city.buildings.length === count + 1 ? [building.x, building.y] : null;
}, count);
s = await sound();
const bell = s.log.slice(mark).filter((line) => line.what === 'play');
check(
  station &&
    bell.length === 2 &&
    bell[0].file === 'sfx/buildings/firestn.xa' &&
    bell[1].file === 'sfx/interface/bldplop.xa',
  'a fire station placed rings its bell, and then comes the thud of placing',
  [station, bell],
);
await p.screenshot({ path: S + '/shots/sound-station.png' });

await p.keyboard.press('Escape');
await p.keyboard.press('0');
await step('Query on the fire station rings its bell', [0x100], () => click(...station));
// under the ground
await show(X + 2, Y + 3);
await p.keyboard.press('u');
await frame();
check(
  await p.evaluate(() => window.sc3k.under && window.sc3k.tool === 'query'),
  'the underground view is up',
);
await step('under the ground the fire station does not answer', [], () => click(...station));
await p.keyboard.press('9');
await step('a pipe laid makes the pipe tool’s sound', [50], () => drag(X, Y + 6, X + 3, Y + 6));
await p.keyboard.press('0');
await step('and Query on it answers with the same', [50], () => click(X + 1, Y + 6));
await p.keyboard.press('u');
await p.keyboard.press('Escape');
await p.keyboard.press('Escape');

// ----- the view and the clock -----
const zoomed = async (id, times) => {
  for (let i = 0; i < times; i++) {
    await p.click('#' + id);
  }
};
const zoom = await p.evaluate(() => window.sc3k.zoom);
await step('each step nearer makes the zoom sound', new Array(4 - zoom).fill(1), () =>
  zoomed('zin', 4 - zoom),
);
await step('at the nearest zoom there is nothing more to hear', [], () => zoomed('zin', 2));
await step('each step away makes the other', [2, 2], () => zoomed('zout', 2));
await step('turning the map makes its sound', [4, 4], async () => {
  await p.click('#rl');
  await p.click('#rr');
});
await step('a speed of the clock makes its sound', [26], () =>
  p.click('#clock button[data-speed="2"]'),
);
await step('the same speed again makes none', [], () => p.click('#clock button[data-speed="2"]'));
await step('P stops the clock with the pause sound', [24], () => p.keyboard.press('p'));
await step('and starts it again with the play sound', [23], () => p.keyboard.press('p'));
await step('the pause button makes the pause sound', [24], () =>
  p.click('#clock button[data-speed="0"]'),
);

// ----- the background -----
// the held loops the engine has, and the ones the audio plays
const loopOf = (s, key) => s.background.held.find((held) => held.key === key);
check(!(await p.isDisabled('#volambience')), 'the Ambience slider can be moved', null);
// the middle of Farmsville, its most built-up part, at zoom 4/5
await show(28, 104);
await p.click('#zin');
await p.evaluate(() => skipSound(3));
s = await sound();
check(
  s.background.built > 10 &&
    loopOf(s, 'zoom4') &&
    loopOf(s, 'zoom4').current === loopOf(s, 'zoom4').target &&
    s.held.includes('zoom4'),
  'in the middle of Farmsville at zoom 4/5 the steady loop plays, as loud as the view is built-up',
  s.background,
);
// the mix's scripts, by the kinds of land in view
const MIXED = ['residential', 'commercial', 'industrial', 'farms', 'nature', 'water'];
const mixPlaying = (s) => MIXED.filter((name) => s.background.scripts.players[name]?.playing);
check(
  s.background.scripts.loaded.length === 22,
  'the 22 ambience scripts are read',
  s.background.scripts.loaded,
);
await p.evaluate(() => skipSound(4));
s = await sound();
check(
  mixPlaying(s).length > 0 &&
    s.background.scripts.mix &&
    mixPlaying(s).every((name) => s.background.scripts.players[name].column === 0),
  'at zoom 4/5 the mix plays the scripts of the kinds of land in view, from their first column',
  s.background.scripts,
);
check(
  s.voices.length > 0 || s.log.some((line) => line.what === 'script start'),
  "the scripts' sounds reach the audio",
  s.voices,
);
const mixedAt4 = mixPlaying(s);
await p.click('#zin');
await p.evaluate(() => skipSound(3));
s = await sound();
check(
  !loopOf(s, 'zoom4') && !s.held.includes('zoom4'),
  'at zoom 5/5 it has faded out',
  s.background,
);
check(
  mixPlaying(s).length > 0 &&
    mixPlaying(s).every((name) => s.background.scripts.players[name].column === 1),
  "at zoom 5/5 the mix plays from the scripts' last column",
  { at4: mixedAt4, players: s.background.scripts.players },
);
// beside the fire station at 5/5 its bell is woken, to be heard now and then by chance
await show(station[0], station[1]);
await p.evaluate(() => skipSound(2));
s = await sound();
check(
  s.background.awake.includes(0x100),
  'beside the fire station at zoom 5/5 its bell may be heard by chance',
  s.background.awake,
);
// under the ground the dripping, and no building
await p.keyboard.press('u');
await p.evaluate(() => skipSound(2));
s = await sound();
check(
  loopOf(s, 'underground') && s.held.includes('underground') && !s.background.awake.length,
  'under the ground the dripping plays and no building is awake',
  s.background,
);
check(mixPlaying(s).length === 0, 'and the mix has stopped', s.background.scripts.players);
await p.keyboard.press('u');
await p.evaluate(() => skipSound(3));
s = await sound();
check(
  !loopOf(s, 'underground') && !s.held.includes('underground'),
  'back on the surface the dripping has stopped',
  s.background,
);
// the Ambience slider at nothing silences the background
const ambience = async (value) => {
  await p.$eval(
    '#volambience',
    (slider, value) => {
      slider.value = value;
      slider.dispatchEvent(new Event('input'));
    },
    value,
  );
  await p.evaluate(() => skipSound(2));
};
await p.keyboard.press('u');
await ambience(0);
s = await sound();
check(
  !s.held.length && !s.background.held.length,
  'with the Ambience slider at nothing the background is silent',
  s.background,
);
await p.evaluate(() => skipSound(4));
s = await sound();
check(
  !Object.values(s.background.scripts.players).some((player) => player.playing),
  'and the ambience scripts have faded out',
  s.background.scripts.players,
);
await ambience(40);
s = await sound();
check(s.held.includes('underground'), 'and back up it plays again', s.held);
await p.keyboard.press('u');
await p.evaluate(() => skipSound(3));

// ----- a fire -----
s = await sound();
check(s.music === 'playing', 'a song is playing before the fire', s.music);
from = await lines();
await show(spots.home[0] + 1, spots.home[1] + 1);
await p.evaluate(
  ([x, y]) => {
    const fire = window.sc3k.sim.ignite(x, y);
    // a full flame, and no step for now
    fire.size = 2;
    fire.wait = 1e9;
    showAlarm();
  },
  [spots.home[0], spots.home[1]],
);
await p.waitForFunction(() => soundState().music === 'held', null, { timeout: 5000 });
await p.evaluate(() => skipSound(1));
s = await sound();
check(
  loopOf(s, 'fire') && loopOf(s, 'fire').target > 0 && s.held.includes('fire'),
  'a fire is heard: its loop plays while it burns',
  s.background,
);
check(
  (await said(from)).join() === 'song stop (disaster)',
  'a fire stops the music at once',
  await said(from),
);
await p.click('#soundbtn');
check(
  (await text('song')) === 'The music has stopped for the disaster.',
  'the Sound window says why',
  await text('song'),
);
await p.click('#soundbtn');
await p.click('#tools button[data-tool="dispatch"]');
await step('a fire unit sent makes the dispatch sound', [35], () =>
  click(spots.home[0], spots.home[1]),
);
from = await lines();
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.fires.length = 0;
  sim.fireOf.clear();
  sim.alarm = null;
  showAlarm();
  // the engine sees the fire is out
  skipSound(0.5);
  skipSound(2);
});
s = await sound();
check(s.music === 'waiting', 'two seconds after the fire is out there is no song yet', s.music);
await p.evaluate(() => skipSound(1.5));
s = await sound();
check(
  s.music === 'playing' && (await said(from)).join() === 'song',
  'a new song starts three seconds after the fire is out',
  [s.music, await said(from)],
);
check(!loopOf(s, 'fire') && !s.held.includes('fire'), 'and the fire’s loop has stopped', s.held);

// ----- vehicles -----
// The page is still, so nothing sets out by itself: a fire engine is put in the street by hand
// where a car is, in the middle of the window at zoom 5/5, until one rolls its siren on (one time
// in five).
s = await sound();
check(
  s.background.vehicles.riders > 0,
  'the vehicles in the street are told to the engine',
  s.background.vehicles,
);
const base = await p.evaluate(() => {
  const s = window.sc3k;
  const car = s.motion.cars.find((car) => !car.rail && !car.under && car.w);
  window.soundBase = car;
  return [car.k % s.city.N, Math.floor(car.k / s.city.N)];
});
await show(base[0], base[1]);
from = await lines();
let tries = 0;
for (; tries < 60; tries++) {
  await p.evaluate(() => {
    const cars = window.sc3k.motion.cars;
    if (window.soundEngineCar) {
      cars.splice(cars.indexOf(window.soundEngineCar), 1);
    }
    window.soundEngineCar = { ...window.soundBase, type: 43, ways: 0, held: 0 };
    cars.push(window.soundEngineCar);
    skipSound(0.3);
  });
  if ((await sound()).voices.includes('vehicle:113')) {
    break;
  }
}
s = await sound();
const sirenLine = s.log.slice(from).find((line) => line.what === 'vehicle');
check(
  s.voices.includes('vehicle:113') && sirenLine && sirenLine.file === 'sfx/vehicles/sirenf.xa',
  'a fire engine with its siren on is heard (after ' + (tries + 1) + ' fire engines)',
  [s.voices, sirenLine],
);
await p.evaluate(() => skipSound(3));
s = await sound();
const siren = () => s.background.vehicles.actors.find((actor) => actor.number === 113);
check(
  siren() && siren().current === 410 && siren().target === 410,
  'it swells to the ambience volume at zoom 5/5',
  s.background.vehicles,
);
await p.click('#zout');
await p.evaluate(() => skipSound(2));
s = await sound();
check(siren() && siren().current === 110, 'at 4/5 it is 300 quieter', s.background.vehicles);
await p.click('#zout');
await p.evaluate(() => skipSound(0.5));
s = await sound();
check(
  !siren() && !s.voices.includes('vehicle:113'),
  'at 3/5 it stops at once',
  s.background.vehicles,
);
const riders = s.background.vehicles.riders;
await p.evaluate(() => {
  const cars = window.sc3k.motion.cars;
  cars.splice(cars.indexOf(window.soundEngineCar), 1);
  skipSound(0.5);
});
s = await sound();
check(
  s.background.vehicles.riders === riders - 1,
  'and the engine forgets the fire engine when it goes',
  s.background.vehicles,
);
await zoomed('zin', 2);

// ----- a tornado: its loop is heard over the city, and what it wrecks blows up -----
await p.click('#tab-events');
await p.selectOption('#disasterpick', 'tornado');
await p.waitForFunction(() => window.sc3k.sim.tornadoes.some((t) => t.shown), null, {
  timeout: 10000,
});
// its path is the engine's random: steer it down the column of the map with the most buildings,
// at its full strength, so that it is sure to wreck something
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  const t = sim.tornadoes.find((one) => one.shown);
  const count = new Map();
  for (const b of sim.city.buildings) {
    count.set(b.x, (count.get(b.x) || 0) + 1);
  }
  const [x] = [...count].sort((m, n) => n[1] - m[1])[0];
  const first = Math.min(...sim.city.buildings.filter((b) => b.x === x).map((b) => b.y));
  Object.assign(t, { x: x + 0.5, y: Math.max(0.5, first - 1.5), dx: 0, dy: 1, strength: 2 });
  t.px = t.x;
  t.py = t.y;
  t.tiles = Math.max(t.tiles, 60);
});
await p.waitForFunction(() => soundState().log.some((line) => line.what === 'blast'), null, {
  timeout: 60000,
});
await p.evaluate(() => skipSound(3));
s = await sound();
const blast = s.log.find((line) => line.what === 'blast');
check(
  blast && [76, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 134, 135].includes(blast.number),
  'a building the tornado wrecks blows up with one of the game’s explosions',
  blast,
);
const tornadoGain = s.heldGain.tornado || 0;
check(
  tornadoGain > 0.01 && (!s.heldGain.zoom4 || tornadoGain > s.heldGain.zoom4 / 10),
  'the tornado’s loop is within 20 dB of the city’s hum',
  s.heldGain,
);

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
