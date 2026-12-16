// The window kit of the game page (src/gameui), driven with a real pointer.  The page's own
// sampler window has one of everything; this opens it and checks the tree (every kind of control
// there, inside its window, none of the live ones overlapping, a label in each of the six fonts
// with ink on the canvas), then uses each: a pill button and a picture button show their four
// states (the pixels under them change when the pointer comes over, when it is pressed, and the
// switched-off one never changes) and call back on a click, but not when the pointer is let go
// outside; the tick box, the radio buttons, the slider (dragged, in whole steps), the list (a
// click chooses a row, the wheel, the arrows and a drag of the thumb scroll it) and the drop-down
// (opens over what is under it, a row chooses, a click beside it shuts it).  A message box must be
// answered first: while it is open a click on the window behind or on the city does nothing; its
// buttons answer, and Esc answers -1.  A window is dragged by its title plate, stays inside the
// screen, comes to the front when clicked, and Esc or its X puts it away.
// usage: python3 serve.py, then node tests/game-kit.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global GameWindow, openSampler */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1100, height: 760 },
  deviceScaleFactor: 1,
});
await p.goto('http://localhost:8765/' + page_ + '?still&invented&city=Farmsville');
await p.waitForFunction(
  () => window.sc3k && window.sc3k.scene && window.sc3k.sim && window.sc3kui.desk,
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
// the game's windows on the desk, without the pieces of the frame round the city
const tree = () =>
  p.evaluate(
    () => (window.sc3kui.desk.draw(), window.sc3kui.desk.tree().filter((win) => !win.panel)),
  );
const win = async (name) => (await tree()).find((w) => w.name === name);
const part = async (name, of = 'sampler') => {
  const w = await win(of);
  return w && w.controls.find((c) => c.name === name);
};
const middle = (c) => [c.x + c.w / 2, c.y + c.h / 2];
// the colours of a rectangle of the canvas, as one number for comparing
const look = (c) =>
  p.evaluate((c) => {
    const data = document
      .getElementById('view')
      .getContext('2d')
      .getImageData(c.x, c.y, c.w, c.h).data;
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      sum = (sum * 31 + data[i]) >>> 0;
    }
    return sum;
  }, c);
const news = async () => (await part('news')).words;

await p.mouse.move(900, 700);
await p.evaluate(() => {
  window.sampler = openSampler(window.sc3kui.desk);
});
await frame();

// ----- the tree -----
const sampler = await win('sampler');
check(
  !!sampler && sampler.title === 'The kit',
  'the sampler window is open',
  sampler && sampler.title,
);
const kinds = new Set(sampler.controls.map((c) => c.kind));
const wantKinds = [
  'label',
  'pill',
  'button',
  'tick',
  'radio',
  'slider',
  'list',
  'dropdown',
  'plate',
];
check(
  wantKinds.every((kind) => kinds.has(kind)),
  'it has every kind of control: ' + wantKinds.join(', '),
  [...kinds],
);
const outside = sampler.controls.filter(
  (c) =>
    c.x < sampler.x ||
    c.y < sampler.y ||
    c.x + c.w > sampler.x + sampler.w ||
    c.y + c.h > sampler.y + sampler.h,
);
check(
  outside.length === 0,
  'every control is inside the window',
  outside.map((c) => c.name),
);
const live = sampler.controls.filter((c) => !['label', 'plate'].includes(c.kind));
const overlaps = [];
for (let i = 0; i < live.length; i++) {
  for (let j = i + 1; j < live.length; j++) {
    const [m, n] = [live[i], live[j]];
    if (m.x < n.x + n.w && n.x < m.x + m.w && m.y < n.y + n.h && n.y < m.y + m.h) {
      overlaps.push(m.name + '/' + n.name);
    }
  }
}
check(overlaps.length === 0, 'no two of its buttons, boxes and lists overlap', overlaps);
// each font puts ink on the canvas: its label's rectangle is not all clouds
const fonts = ['main9', 'main10', 'system9', 'title9', 'title12', 'serif17'];
const inked = await p.evaluate(
  ([fonts, sampler]) => {
    const g = document.getElementById('view').getContext('2d');
    return fonts.map((font) => {
      const c = sampler.controls.find((control) => control.name === font);
      const data = g.getImageData(c.x, c.y, c.w, c.h).data;
      let dark = 0;
      for (let i = 0; i < data.length; i += 4) {
        // the text's navy is far darker than any cloud
        if (data[i] < 90 && data[i + 1] < 90) {
          dark++;
        }
      }
      return [font, c.w, c.h, dark];
    });
  },
  [fonts, sampler],
);
check(
  inked.every(([, w, h, dark]) => w > 60 && h >= 14 && dark > 60),
  'a label in each of the six fonts has its size and its ink: ' +
    inked.map(([font, w, h]) => font + ' ' + w + 'x' + h).join(', '),
  inked,
);
// the frame: a white line along the top and left, a black one along the bottom and right, the
// blue plate with its lighter line
const framePixels = await p.evaluate((w) => {
  const g = document.getElementById('view').getContext('2d');
  const at = (x, y) => [...g.getImageData(w.x + x, w.y + y, 1, 1).data.slice(0, 3)].join(',');
  return [at(0, 0), at(w.w - 1, w.h - 1), at(4, 4), at(6, 20), at(7, w.h - 20), at(w.w - 5, 20)];
}, sampler);
check(
  framePixels.join(' ') === '255,255,255 0,0,0 173,182,255 123,146,255 123,146,255 173,182,255',
  'the frame: white and black edges, the blue plate and strip with their line',
  framePixels,
);

// ----- buttons -----
const pill = await part('pill');
const plain = await look(pill);
await p.mouse.move(...middle(pill));
await frame();
const hot = await look(pill);
await p.mouse.down();
await frame();
const pressed = await look(pill);
check(
  plain !== hot && hot !== pressed && plain !== pressed,
  'a pill button looks different plain, under the pointer and pressed',
  [plain, hot, pressed],
);
await p.mouse.up();
await frame();
check((await news()) === 'pill pressed', 'letting go on it calls it', await news());
// pressed, then let go beside it: nothing
await p.evaluate(() => {
  window.sampler.controls.find((c) => c.name === 'news').text = '';
  window.sampler.controls.find((c) => c.name === 'news').lines = null;
});
await p.mouse.down();
await p.mouse.move(pill.x + pill.w + 150, pill.y + 60);
await p.mouse.up();
await frame();
check((await news()) === '', 'letting go beside it does not', await news());
const off = await part('pill-off');
const offPlain = await look(off);
await p.mouse.move(...middle(off));
await p.mouse.down();
await frame();
const offPressed = await look(off);
await p.mouse.up();
check(
  off.disabled && offPlain === offPressed && offPlain !== plain,
  'a switched-off pill is grey and does not answer the pointer',
  [off.disabled, offPlain, offPressed],
);
const tickButton = await part('picture-button');
await p.mouse.click(...middle(tickButton));
await frame();
check((await news()) === 'picture button pressed', 'a picture button calls back', await news());

// ----- tick box, radio buttons, slider -----
const tick = await part('tick');
const tickBefore = await look({ x: tick.x, y: tick.y, w: 13, h: 13 });
await p.mouse.click(tick.x + 6, tick.y + 6);
await frame();
const tickAfter = await part('tick');
check(
  tick.on === true &&
    tickAfter.on === false &&
    (await news()) === 'tick false' &&
    tickBefore !== (await look({ x: tick.x, y: tick.y, w: 13, h: 13 })),
  'a click clears the tick box, and its picture changes',
  [tick.on, tickAfter.on, await news()],
);
await p.mouse.click(tick.x + 40, tick.y + 6);
await frame();
check((await part('tick')).on === true, 'a click on its words ticks it again', await news());
const radio = await part('radio2');
await p.mouse.click(radio.x + 6, radio.y + 6);
await frame();
check((await news()) === 'radio 2', 'a radio button is chosen', await news());
const slider = await part('slider');
await p.mouse.move(slider.x + 10 + ((slider.w - 20) * 3) / 10, slider.y + 10);
await p.mouse.down();
await p.mouse.move(slider.x + slider.w - 4, slider.y + 10, { steps: 5 });
await frame();
const dragged = (await part('slider')).value;
await p.mouse.move(slider.x + 10 + (slider.w - 20) * 0.5, slider.y + 30, { steps: 5 });
await p.mouse.up();
await frame();
check(
  slider.value === 3 && dragged === 10 && (await part('slider')).value === 5,
  'the slider is dragged to its end and back to the middle, in whole steps',
  [slider.value, dragged, (await part('slider')).value],
);

// ----- the list -----
const list = await part('list');
await p.mouse.click(list.x + 30, list.y + 1 + 18 * 5 + 9);
await frame();
check(
  list.chosen === 2 && (await part('list')).chosen === 5 && (await news()) === 'row 6',
  'a click chooses a row of the list',
  [(await part('list')).chosen, await news()],
);
const topOf = () => p.evaluate(() => window.sampler.controls.find((c) => c.name === 'list').top);
await p.mouse.move(list.x + 30, list.y + 40);
await p.mouse.wheel(0, 100);
await p.mouse.wheel(0, 100);
await frame();
const wheeled = await topOf();
await p.mouse.click(list.x + list.w - 9, list.y + 9);
await frame();
const arrowed = await topOf();
// the thumb, dragged to the bottom
const thumb = await p.evaluate(
  () => window.sampler.controls.find((c) => c.name === 'list').thumb[0],
);
await p.mouse.move(list.x + list.w - 9, sampler.y + thumb + 8);
await p.mouse.down();
await p.mouse.move(list.x + list.w - 9, list.y + list.h + 40, { steps: 6 });
await p.mouse.up();
await frame();
const thumbed = await topOf();
check(
  wheeled === 2 && arrowed === 1 && thumbed === 24 - 9,
  'the wheel, the arrow and a drag of the thumb scroll it',
  [wheeled, arrowed, thumbed],
);
await p.mouse.click(list.x + 30, list.y + 1 + 18 * 8 + 9);
await frame();
check((await news()) === 'row 24', 'the last row can be reached and chosen', await news());

// ----- the drop-down -----
const drop = await part('dropdown');
const under = { x: drop.x, y: drop.y + drop.h + 4, w: drop.w, h: 60 };
const shut = await look(under);
await p.mouse.click(drop.x + drop.w - 9, drop.y + 9);
await frame();
const opened = await look(under);
await p.mouse.click(drop.x + 30, drop.y + drop.h + 1 + 18 * 3 + 9);
await frame();
check(
  shut !== opened &&
    (await part('dropdown')).chosen === 3 &&
    (await news()) === 'choice 3' &&
    (await look(under)) === shut,
  'the drop-down opens over what is under it, a row is chosen and it shuts',
  [(await part('dropdown')).chosen, await news()],
);
await p.mouse.click(drop.x + 30, drop.y + 9);
await frame();
await p.mouse.click(sampler.x + 200, sampler.y + 400);
await frame();
check(
  (await look(under)) === shut && (await part('dropdown')).chosen === 3,
  'a click beside the open list shuts it and chooses nothing',
  (await part('dropdown')).chosen,
);

// ----- the message box -----
const message = await part('message');
await p.mouse.click(...middle(message));
await frame();
const box = await win('message');
check(
  !!box &&
    box.controls.some((c) => c.kind === 'sign') &&
    box.controls.filter((c) => c.kind === 'pill').length === 3 &&
    box.controls.filter((c) => c.kind === 'pill').every((c) => c.words.length > 1),
  'the message box opens with its sign and three answers in the game’s words',
  box && box.controls.map((c) => c.kind + ':' + c.words),
);
// behind it nothing answers: the sampler's pill, and the city
await p.mouse.click(...middle(pill));
await p.mouse.click(60, 400);
await frame();
check(
  (await news()) === 'choice 3' &&
    !(await win('query')) &&
    (await tree()).map((w) => w.name).join() === 'sampler,message',
  'while it is open a click on the window behind or on the city does nothing',
  [await news(), (await tree()).map((w) => w.name)],
);
const yes = box.controls.find((c) => c.name === 'answer0');
await p.mouse.click(...middle(yes));
await frame();
check(
  !(await win('message')) && (await news()) === 'answer 0',
  'its first button answers 0 and puts it away',
  await news(),
);
await p.mouse.click(...middle(message));
await frame();
await p.keyboard.press('Escape');
await frame();
check(
  !(await win('message')) && !!(await win('sampler')) && (await news()) === 'answer -1',
  'Esc answers -1 and leaves the window behind open',
  await news(),
);

// ----- windows -----
await p.mouse.move(sampler.x + 150, sampler.y + 18);
await p.mouse.down();
await p.mouse.move(sampler.x + 150 - 2000, sampler.y + 18 - 2000, { steps: 4 });
await p.mouse.up();
await frame();
let moved = await win('sampler');
check(moved.x === 0 && moved.y === 0, 'dragged by its title a window stops at the screen’s edge', [
  moved.x,
  moved.y,
]);
await p.mouse.move(150, 18);
await p.mouse.down();
await p.mouse.move(450, 138, { steps: 4 });
await p.mouse.up();
await frame();
moved = await win('sampler');
check(moved.x === 300 && moved.y === 120, 'and goes where it is dragged', [moved.x, moved.y]);
// a second window, then a click on the first brings it to the front
await p.evaluate(() => {
  window.sc3kui.desk.open(
    new GameWindow({ name: 'other', w: 200, h: 120, title: 'Other' }),
    700,
    500,
  );
});
await frame();
await p.mouse.click(moved.x + 200, moved.y + 400);
await frame();
check(
  (await tree()).map((w) => w.name).join() === 'other,sampler',
  'a click on a window behind brings it to the front',
  (await tree()).map((w) => w.name),
);
await p.keyboard.press('Escape');
await frame();
const afterEsc = (await tree()).map((w) => w.name).join();
const other = await win('other');
const close = other.controls.find((c) => c.name === 'close');
await p.mouse.click(...middle(close));
await frame();
check(
  afterEsc === 'other' && (await tree()).length === 0,
  'Esc puts the window in front away, and the X the other',
  [afterEsc, (await tree()).map((w) => w.name)],
);

check(errs.length === 0, 'no errors on the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
