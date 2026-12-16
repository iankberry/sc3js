// The cheat box on the game page (game/settings/cheat-box.js, sim/city-hall/cheats.js;
// docs/ui/CHEATS-NOTES.md).
//  1. Ctrl + Alt + Shift + C opens the box at the top of the city view beside our gear, 312 x 28,
//     its field taking the keys and its picture's edge round it; the game's keys typed into it are
//     words, not tools.
//  2. Words pasted go into the line, tabs and line breaks as spaces.
//  3. Enter on a line no cheat matches leaves the box open with the line; a cheat with Shift held
//     does its work and empties the line, the box staying; a cheat without shuts it.
//  4. What they do: everything free, a ticker word's line on the ticker, "simon says" the words
//     typed, the ground one step up.
//  5. Enter on an empty line shuts the box, and so does Esc.
//  6. The Cheats page of our settings window (game/settings/cheat-list.js), a tab beside Settings
//     and Information, with every cheat the game takes; a cheat picked does what typing it does and
//     the row says how it stands (I am weak on and off, a ticker word, simon says with its words, a
//     force cheat with its number typed and Enter, the ground a step up, zyxwvu waiting on a no to
//     Vinnie and then unlocking the Castle); keys typed into its fields are not the game's, nor the
//     window's key; the window opens again at the page; Esc shuts it.  The close button's cross
//     is in the middle of it.
// usage: python3 serve.py, then node tests/game-cheats.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global newscast, ticker */
import { chromium } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], {
  origin: 'http://localhost:8765',
});
const errs = [];
const p = await ctx.newPage();
p.on('console', (m) => {
  if (m.type() === 'error') {
    errs.push(m.text());
  }
});
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto('http://localhost:8765/' + page_ + '?still&city=Farmsville');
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
const box = () =>
  p.evaluate(() => {
    const desk = window.sc3kui.desk;
    const win = desk.find('cheats');
    if (!win) {
      return null;
    }
    const field = win.controls.find((c) => c.kind === 'edit');
    return {
      x: win.x,
      y: win.y,
      w: win.w,
      h: win.h,
      field: [field.x, field.y, field.w, field.h],
      text: field.text,
      focused: desk.focus === field,
    };
  });
const openBox = async () => {
  await p.keyboard.press('Control+Alt+Shift+KeyC');
  await frame();
};
const typeLine = async (line, enter = 'Enter') => {
  await p.keyboard.type(line);
  await p.keyboard.press(enter);
  await frame();
};
// whether a line of the triggered table waits on the ticker or runs on it (`words` its own words,
// or null for the line's)
const onTicker = (number, words = null) =>
  p.evaluate(
    ([n, w]) => {
      const cast = newscast();
      const queued = cast.queues
        .flat()
        .some(
          (q) =>
            q.table === 0x42c1ed2d &&
            q.number === n &&
            (w === null ? !q.names : q.names && q.names.words === w),
        );
      const text =
        w === null ? window.sc3kui.desk.paint.art.text('sc3stringsnewstickertriggered', n) : w;
      return queued || ticker.items.some((item) => item.text === text);
    },
    [number, words],
  );

// ----- 1. the box -----
await p.mouse.move(600.3, 400.6);
await openBox();
let now = await box();
const gear = await p.evaluate(() => {
  const box = document.getElementById('gear').getBoundingClientRect();
  return { right: box.right, bottom: box.bottom, top: box.top };
});
check(
  now &&
    now.x === Math.ceil(gear.right) + 8 &&
    now.y === 0 &&
    now.w === 312 &&
    now.h === 28 &&
    now.focused,
  'Ctrl + Alt + Shift + C opens the box at the top beside our gear, 312 x 28, its field taking the keys',
  [now, gear],
);
check(
  now && now.field.join() === '4,4,304,20',
  'the field runs from (4, 4) to (308, 24), as the game’s',
  now && now.field,
);
const edge = await p.evaluate((x) => {
  window.sc3kui.desk.draw();
  const layer = window.sc3kui.desk.layer;
  const g = layer.getContext('2d');
  const by = layer.width / window.sc3kui.desk.w;
  const at = (x, y) => [...g.getImageData(x * by, y * by, 1, 1).data].slice(0, 3);
  return { corner: at(x + 0.5, 0.5) };
}, now.x);
check(
  edge.corner[0] > 200 && edge.corner[1] < 60 && edge.corner[2] < 60,
  'the picture’s edge is drawn round the field',
  edge,
);
const tool = await p.evaluate(() => window.sc3k.tool);
await p.keyboard.type('pq');
await frame();
now = await box();
check(
  now.text === 'pq' && (await p.evaluate(() => window.sc3k.tool)) === tool,
  'keys typed into the box are words, not the game’s tools',
  [now.text, tool],
);

// ----- 2. pasting -----
await p.keyboard.press('Backspace');
await p.keyboard.press('Backspace');
await p.evaluate(() => navigator.clipboard.writeText('I am\tweak\r\n'));
await p.keyboard.press('ControlOrMeta+KeyV');
await frame();
now = await box();
check(now && now.text === 'I am weak', 'words pasted go into the line', now && now.text);
await p.keyboard.press('ControlOrMeta+KeyV');
await frame();
now = await box();
check(
  now && now.text === 'I am weakI am weak',
  'a second paste goes after the words',
  now && now.text,
);
await p.evaluate(() => {
  const win = window.sc3kui.desk.find('cheats');
  win.controls.find((c) => c.kind === 'edit').text = 'pq';
  window.sc3kui.desk.touch();
});

// ----- 3. Enter -----
await p.keyboard.press('Enter');
await frame();
now = await box();
check(now && now.text === 'pq', 'a line no cheat matches leaves the box open with the line', now);
await p.keyboard.press('Backspace');
await p.keyboard.press('Backspace');
const fam = await p.evaluate(() => {
  const costs = window.sc3k.editor.assets.costs.place;
  return [...costs.keys()].find((one) => costs.get(one) > 0);
});
const price = () => p.evaluate((fam) => window.sc3k.editor.placing(fam), fam);
const before = await price();
await typeLine('I am weak', 'Shift+Enter');
now = await box();
check(
  now && now.text === '' && before > 0 && (await price()) === 0,
  'a cheat with Shift held does its work and empties the line; the box stays',
  [now, before, await price()],
);
await typeLine('hello');
check(!(await box()), 'a cheat without Shift shuts the box');
check(await onTicker(0x330), 'a ticker word puts its line of the triggered table on the ticker');

// ----- 4. more of what they do -----
await openBox();
await typeLine('simon says Mayor rules', 'Shift+Enter');
check(await onTicker(0x341, 'Mayor rules'), 'simon says puts the words typed on the ticker');
const land = () => p.evaluate(() => Array.from(window.sc3k.city.land.slice(0, 50)));
const low = await land();
await typeLine('Terrain one up', 'Shift+Enter');
const high = await land();
check(
  high.every((h, k) => h === Math.max(2, Math.min(253, low[k] + 1))),
  'Terrain one up raises the ground a step',
);
await typeLine('i am WEAK');
check((await price()) === before, 'I am weak typed again puts the prices back', await price());

// ----- 5. shutting it -----
await openBox();
await p.keyboard.press('Enter');
await frame();
check(!(await box()), 'Enter on an empty line shuts the box');
await openBox();
await p.keyboard.press('Escape');
await frame();
check(!(await box()), 'Esc shuts the box');

// ----- 6. the Cheats page -----
const oursUp = () => p.evaluate(() => !document.getElementById('ours').hidden);
const cheatsUp = () =>
  p.evaluate(
    () =>
      !document.getElementById('ours').hidden &&
      !document.getElementById('pagecheats').hidden &&
      document.getElementById('pagegeneral').hidden &&
      document.getElementById('tabcheats').getAttribute('aria-selected') === 'true',
  );
const rowState = (line) =>
  p.evaluate((line) => {
    const button = document.querySelector('#cheatgroups button[data-line="' + line + '"]');
    const state = button && button.parentElement.querySelector('.cheatstate');
    return state ? state.textContent : null;
  }, line);
const pick = async (line) => {
  await p.click('#cheatgroups button[data-line="' + line + '"]');
  await frame();
};
await p.keyboard.press('Backquote');
await frame();
const tabs = await p.evaluate(() =>
  [...document.querySelectorAll('#ourstabs [role=tab]')].map((t) => {
    const box = t.getBoundingClientRect();
    return [t.textContent, Math.round(box.top), Math.round(box.height)];
  }),
);
check(
  tabs.map((t) => t[0]).join() ===
    'General,Saved cities,Game files,Beyond the game,Cheats,Keys,Information' &&
    tabs.every((t, i) => !i || (t[1] > tabs[i - 1][1] && t[2] === tabs[0][2])),
  'Cheats is a tab among the window’s others, one under another down its side',
  tabs,
);
const cross = await p.evaluate(() => {
  const button = document.getElementById('oursclose').getBoundingClientRect();
  const mark = document.querySelector('#oursclose svg').getBoundingClientRect();
  return [
    button.left + button.width / 2 - (mark.left + mark.width / 2),
    button.top + button.height / 2 - (mark.top + mark.height / 2),
  ];
});
check(
  cross.every((d) => Math.abs(d) < 0.5),
  'the close button’s cross is in its middle',
  cross,
);
await p.click('#tabcheats');
await frame();
const listed = await p.evaluate(() => ({
  buttons: [...document.querySelectorAll('#cheatgroups button')].map((b) => b.dataset.line),
  names: [...document.querySelectorAll('#cheatgroups .cheatname')].map((n) => n.textContent),
}));
check(
  (await cheatsUp()) &&
    listed.buttons.length + listed.names.length === 57 + 4 &&
    listed.names.length === 5 &&
    listed.buttons.includes('The Birds') &&
    listed.buttons.includes('I am weak') &&
    listed.buttons.includes('FUND') &&
    listed.names.includes('Crash'),
  'the Cheats tab shows every cheat, with the capitals, five that cannot be picked',
  listed,
);
await pick('I am weak');
check(
  (await price()) === 0 && (await rowState('I am weak')) === 'On' && (await cheatsUp()),
  'I am weak picked makes everything free, the row says On and the page stays up',
  [await price(), await rowState('I am weak')],
);
await pick('I am weak');
check(
  (await price()) === before && (await rowState('I am weak')) === 'Off',
  'picked again the prices come back and the row says Off',
  [await price(), await rowState('I am weak')],
);
await pick('llama');
check(await onTicker(0x33c), 'a ticker word picked puts its line on the ticker');
await pick('FUND');
check(await onTicker(0x325), 'its capitals put up its other line');
const field = (line) => '#cheatgroups button[data-line="' + line + '"] ~ input';
await p.click(field('simon says'));
await p.keyboard.type('Cheats` rule');
await pick('simon says');
check(
  (await onTicker(0x341, 'Cheats` rule')) && (await cheatsUp()),
  'simon says puts the words of its field on the ticker; the key under Esc typed there is a letter',
);
const toolNow = await p.evaluate(() => window.sc3k.tool);
await p.click(field('force Moe to say'));
await p.keyboard.type('12');
await p.keyboard.press('Enter');
await frame();
check(
  (await p.evaluate(() => (window.sc3k.sim.forcedTopics.transportation || []).join())) === '12' &&
    (await rowState('force Moe to say')) === 'Files 12' &&
    (await p.evaluate(() => window.sc3k.tool)) === toolNow,
  'a force cheat takes the number typed in its field with Enter, and the row says what is filed; the digits are not the game’s keys',
  [await rowState('force Moe to say')],
);
const low2 = await land();
await pick('Terrain one up');
const high2 = await land();
check(
  high2.every((h, k) => h === Math.max(2, Math.min(253, low2[k] + 1))),
  'Terrain one up picked raises the ground a step',
);
await pick('zyxwvu');
const castle = () =>
  p.evaluate(() => {
    const kind = window.sc3k.sim.rewards.get(0x4e1f);
    return !!kind && !!kind.unlocked;
  });
check(
  !(await castle()) && (await rowState('zyxwvu')) === 'Waits on a no to Vinnie',
  'zyxwvu does nothing until the mayor has said no to Vinnie, as typed',
  [await castle(), await rowState('zyxwvu')],
);
await p.evaluate(() => {
  window.sc3k.sim.vinnieRefused = true;
});
await pick('zyxwvu');
check(
  (await castle()) && (await rowState('zyxwvu')) === 'Castle unlocked',
  'after a no to Vinnie it unlocks the Castle',
  [await castle(), await rowState('zyxwvu')],
);
await p.keyboard.press('Escape');
await frame();
check(!(await oursUp()), 'Esc shuts the window');
await p.keyboard.press('Backquote');
await frame();
check(await cheatsUp(), 'the window opens again at the Cheats page');
await p.click('#tabgeneral');
await p.keyboard.press('Escape');
await frame();

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
