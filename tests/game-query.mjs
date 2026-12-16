// The Query window of the game page, in the game's look, at Retina scale.  With no tool in hand a
// click on the city asks nothing and brings the place to the middle; in Berlin, with Query in
// hand, a click on the city opens the window; for a tile of each kind (a building with a picture, the tallest building,
// water, a road, bare land, trees, a reward) the window's words are the ones query/query.js gives for that
// tile, row for row (so they are the game's own, by number, and none is written here), every
// control is inside the window, no two of its words overlap, and the window has the game's shape:
// 308 x 280 with no picture, 308 x 395 with the picture above the words, 423 x 320 with a tall
// picture beside them, its box where the film has it.  The picture is the largest of the five
// zooms' that the window has room for.  The title is the game's and is drawn in the title's
// colour; the pointer tints what it is over; the window follows the clock; Esc, the X and the
// tick each close it; a second click moves it to another tile without moving the window.  A
// building with more rows than the window holds keeps the game's size and scrolls them beside
// the game's bar.
// usage: python3 serve.py, then node tests/game-query.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global centreInFrame, centreOn, chooseSpeed, closeQuery, openCity, openQuery, queryAt, queryNow, showQuery, takeQuery, wholeName */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1400, height: 820 },
  deviceScaleFactor: 2,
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
const query = async () => (await tree()).find((w) => w.name === 'query');

// Berlin, from the page's own list of cities
const berlin = await p.evaluate(async () => {
  const index = window.sc3k.cities.findIndex((c) => /berlin/i.test(c.path));
  await openCity(index);
  return index;
});
check(berlin >= 0, 'Berlin is among the cities and opens');
await frame();
await p.mouse.move(1300, 800);

// A tile of each kind, found in the city itself.
const tiles = await p.evaluate(() => {
  const s = window.sc3k;
  const city = s.city;
  const sim = s.sim;
  const ask = (x, y) => queryAt(sim, x, y, {});
  const found = {};
  // the tallest picture among the buildings, and one of the widest lots
  let tallest = null;
  let widest = null;
  for (const building of city.buildings) {
    const answer = ask(building.x, building.y);
    if (!answer || answer.what !== 'building' || !answer.picture) {
      continue;
    }
    const table = s.assets.spriteTable(
      (s.assets.occupant(0x57e, answer.picture.id).get(0x67) || [])[0],
    );
    const name = table && table.entries[8] && wholeName(s.assets, table, 2, 0);
    const sprite = name && s.assets.sprite(name);
    if (!sprite) {
      continue;
    }
    const tall = sprite.h / sprite.w;
    if (!tallest || tall > tallest.tall) {
      tallest = { x: building.x, y: building.y, tall };
    }
    if (!widest || (tall < 1 && (building.w || 1) > widest.w && (building.w || 1) <= 4)) {
      widest = { x: building.x, y: building.y, w: building.w || 1 };
    }
  }
  found.tall = [tallest.x, tallest.y];
  found.wide = [widest.x, widest.y];
  // a reward with rows of its own and the day it was built: Berlin's stadium (own-rows.js)
  const stadium = city.buildings.find((building) =>
    (ask(building.x, building.y) || { rows: [] }).rows.some((row) => row.id === 0x110),
  );
  found.reward = stadium && [stadium.x, stadium.y];
  for (
    let y = 4;
    y < city.N - 4 && !(found.water && found.road && found.land && found.trees);
    y++
  ) {
    for (let x = 4; x < city.N - 4; x++) {
      const answer = ask(x, y);
      if (!answer || answer.what === 'building') {
        continue;
      }
      const kind =
        answer.what === 'trees'
          ? 'trees'
          : answer.rows.some((row) => row.id === 0x17f)
            ? 'water'
            : answer.rows.some((row) => row.id === 0x3c)
              ? 'road'
              : answer.rows.length <= 4
                ? 'land'
                : '';
      if (kind && !found[kind]) {
        found[kind] = [x, y];
      }
    }
  }
  return found;
});
check(
  ['tall', 'wide', 'water', 'road', 'land', 'trees', 'reward'].every((kind) => tiles[kind]),
  'the city has a tile of each kind to ask about',
  tiles,
);

// What the window should say of a tile: the title, the name, the status and the rows.
const expected = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const answer = queryAt(window.sc3k.sim, x, y, {});
      return {
        title: answer.title,
        gameTitle: window.sc3k.assets.queryText.get(1),
        name: answer.name,
        status: answer.status,
        picture: !!answer.picture,
        rows: answer.rows.map((row) => [
          row.label,
          row.gap ? '. . .' : String(row.value),
          row.tone,
        ]),
      };
    },
    [x, y],
  );
const overlapping = (controls) => {
  const out = [];
  for (let i = 0; i < controls.length; i++) {
    for (let j = i + 1; j < controls.length; j++) {
      const [m, n] = [controls[i], controls[j]];
      if (m.x < n.x + n.w && n.x < m.x + m.w && m.y < n.y + n.h && n.y < m.y + m.h) {
        out.push(m.name + '/' + n.name);
      }
    }
  }
  return out;
};
const shapes = {};
for (const kind of ['wide', 'tall', 'water', 'road', 'land', 'trees', 'reward']) {
  const [x, y] = tiles[kind];
  await p.evaluate(([x, y]) => openQuery(x, y), [x, y]);
  await frame();
  const win = await query();
  const want = await expected(x, y);
  if (!win) {
    check(false, kind + ': the window opens');
    continue;
  }
  const words = (name) => win.controls.filter((c) => c.name === name).map((c) => c.words);
  const rows = want.rows.map((row, index) => [
    words('label' + index).join(' '),
    words('value' + index).join(' '),
  ]);
  const picture = win.controls.find((c) => c.kind === 'picture');
  const texts = win.controls.filter((c) => c.kind === 'label');
  const outside = win.controls.filter(
    (c) => c.x < win.x || c.y < win.y || c.x + c.w > win.x + win.w || c.y + c.h > win.y + win.h,
  );
  shapes[kind] = [win.w, win.h, picture ? [picture.w, picture.h] : null];
  check(
    win.title === want.gameTitle &&
      words('name')[0] === want.name &&
      (words('status')[0] || '') === want.status &&
      JSON.stringify(rows) === JSON.stringify(want.rows.map((row) => [row[0], row[1]])) &&
      outside.length === 0 &&
      overlapping(texts).length === 0 &&
      !!picture === want.picture,
    kind +
      ' (' +
      x +
      ', ' +
      y +
      '): the game’s title, the name, ' +
      want.rows.length +
      ' rows as query.js gives them, all inside the window, none overlapping',
    {
      title: win.title,
      name: words('name'),
      rows,
      want: want.rows,
      outside,
      over: overlapping(texts),
    },
  );
  if (kind === 'wide') {
    // the picture's box is where the game puts it: three larger than the picture, the picture's
    // middle column the window's 160th and its middle row the 97th
    const at = [picture.x - win.x, picture.y - win.y];
    check(
      win.w === 308 &&
        win.h >= 395 &&
        at[0] === 159 - ((picture.w - 3) >> 1) &&
        at[1] === ((195 - (picture.h - 3)) >> 1) - 1 &&
        picture.w <= 273 &&
        picture.h <= 115,
      'a wide building: 308 x 395 with its picture above the words, its box where the game puts it',
      [win.w, win.h, at, picture.w, picture.h],
    );
    // the largest zoom that has room: the next zoom's picture would not fit
    const next = await p.evaluate(
      ([x, y, w, h]) => {
        const s = window.sc3k;
        const answer = queryAt(s.sim, x, y, {});
        const table = s.assets.spriteTable(
          s.assets.occupant(0x57e, answer.picture.id).get(0x67)[0],
        );
        // a zoom whose table entry has the flag 2 shows its picture at twice the size
        const sizes = [0, 1, 2, 3, 4].map((zoom) => {
          const name = wholeName(s.assets, table, zoom, 0);
          const sprite = name && s.assets.sprite(name);
          const scale = table.entries[zoom * 4].flag === 2 ? 2 : 1;
          return sprite ? [sprite.w * scale, sprite.h * scale] : null;
        });
        const shown = sizes.findIndex((size) => size && size[0] === w - 3 && size[1] === h - 3);
        return { shown, next: sizes[shown + 1] || null };
      },
      [x, y, picture.w, picture.h],
    );
    check(
      next.shown >= 0 && (!next.next || next.next[0] > 270 || next.next[1] > 112),
      'its picture is one of the five zooms’, the largest the window has room for',
      next,
    );
  }
  if (kind === 'tall') {
    const at = [picture.x - win.x, picture.y - win.y];
    const name = win.controls.find((c) => c.name === 'name');
    check(
      win.w === 423 &&
        win.h >= 320 &&
        picture.h - 3 >= (picture.w - 3) * 1.2 &&
        at[0] === 76 - ((picture.w - 3) >> 1) &&
        at[1] === ((320 - (picture.h - 3)) >> 1) - 1 &&
        name.x - win.x === 140 &&
        name.y - win.y === 42,
      'the tallest building: 423 x 320 with its picture, taller than wide, beside the words where the game puts it',
      [win.w, win.h, at, picture.w, picture.h, name.x - win.x, name.y - win.y],
    );
  }
  if (kind === 'reward') {
    const dateLabel = await p.evaluate(() => window.sc3k.assets.queryText.get(0xf6));
    // the stadium's own rows and the day it was built, the last row
    check(
      want.rows.length >= 6 &&
        want.rows[want.rows.length - 1][0] === dateLabel &&
        /^\d+\/\d+\/\d{4}$/.test(want.rows[want.rows.length - 1][1]) &&
        / - /.test(rows.find((row) => row[0] === want.rows[want.rows.length - 3][0])[1]),
      'a stadium: its win-loss record, season ticket holders and Date Built as month/day/year',
      want.rows,
    );
  }
  if (kind === 'road') {
    const name = win.controls.find((c) => c.name === 'name');
    const first = win.controls.find((c) => c.name === 'label0');
    const value = win.controls.find((c) => c.name === 'value0');
    check(
      win.w === 308 &&
        win.h === 280 &&
        !picture &&
        name.x - win.x === 22 &&
        name.y - win.y === 42 &&
        first.x - win.x === 23 &&
        first.y - win.y === 71 &&
        value.x - win.x === 160,
      'a road: 308 x 280 with no picture, the name at (22, 42), rows from 71, values at 160',
      [win.w, win.h, name.x - win.x, name.y - win.y, first.x - win.x, first.y - win.y],
    );
    // the groups: the row that is the road's own stands a line apart from the general ones
    const traffic = want.rows.findIndex(
      (row) => row[0] && rows.length && row === want.rows[want.rows.length - 1],
    );
    const last = win.controls.find((c) => c.name === 'label' + traffic);
    const before = win.controls.find((c) => c.name === 'label' + (traffic - 1));
    check(
      last.y - before.y === 28,
      'its own figure stands an empty line below the general rows',
      last.y - before.y,
    );
  }
}
console.log('shapes: ' + JSON.stringify(shapes));

// ----- with the pointer -----
// the title is drawn in the title's colour on the plate, the window's edge is white and black
const at = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y);
      // canvas pixels are CSS pixels here: ratio 2, two screen pixels to a cell
      return [(q[0][0] + q[2][0]) / 2 - s.cam.x + 0.25, (q[0][1] + q[2][1]) / 2 - s.cam.y + 0.25];
    },
    [x, y],
  );
await p.evaluate(() => closeQuery());
await p.evaluate(([x, y]) => centreOn(x, y), tiles.wide);
await frame();
const canvasSum = () =>
  p.evaluate(() => {
    const c = document.getElementById('view');
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let teal = 0;
    for (let i = 0; i < data.length; i += 4) {
      // the tint's teal: far more blue and green than red
      if (data[i + 2] > data[i] + 60 && data[i + 1] > data[i] + 40) {
        teal++;
      }
    }
    return teal;
  });
const plainTeal = await canvasSum();
const spot = await at(...tiles.wide);
// with nothing in hand, as the game starts: nothing is marked under the pointer, and a click asks
// nothing but brings the place clicked to the middle
await p.mouse.move(spot[0] + 160, spot[1] + 80);
await frame();
const bareTeal = await canvasSum();
// the building in the middle of the city's part of the screen, where a click brings a place
await p.evaluate(([x, y]) => centreInFrame(x, y), tiles.wide);
await frame();
const middle = await at(...tiles.wide);
const camBefore = await p.evaluate(() => [window.sc3k.cam.x, window.sc3k.cam.y]);
await p.mouse.click(middle[0] + 160, middle[1] + 80);
await frame();
const camAfter = await p.evaluate(() => [window.sc3k.cam.x, window.sc3k.cam.y]);
const bareWindow = await query();
const moved = [camAfter[0] - camBefore[0], camAfter[1] - camBefore[1]];
check(
  bareTeal === plainTeal &&
    !bareWindow &&
    Math.abs(moved[0] - 160) <= 40 &&
    Math.abs(moved[1] - 80) <= 40,
  'with no tool in hand nothing is marked under the pointer, and a click asks nothing: the place clicked comes to the middle',
  [plainTeal, bareTeal, !!bareWindow, moved],
);
await p.evaluate(([x, y]) => centreOn(x, y), tiles.wide);
// Query taken up, as the bar's question mark does
await p.evaluate(() => takeQuery());
await p.mouse.move(spot[0] + 1, spot[1]);
await p.mouse.move(spot[0], spot[1]);
await frame();
const hoverTeal = await canvasSum();
check(hoverTeal > plainTeal + 200, 'the pointer tints the building it is over', [
  plainTeal,
  hoverTeal,
]);
await p.mouse.click(spot[0], spot[1]);
await frame();
let win = await query();
const wantWide = await expected(...tiles.wide);
check(
  !!win && win.controls.find((c) => c.name === 'name').words === wantWide.name,
  'a click on the building opens the window about it',
  win && win.controls.find((c) => c.name === 'name').words,
);
const pixels = await p.evaluate((w) => {
  const g = document.getElementById('view').getContext('2d');
  const px = (x, y) => [...g.getImageData(w.x + x, w.y + y, 1, 1).data.slice(0, 3)].join(',');
  // the title's letters: some pixel of its cell is the title's colour
  const data = g.getImageData(w.x + 8, w.y + 8, 60, 23).data;
  let title = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] === 0xde && data[i + 1] === 0xdf && data[i + 2] === 0xff) {
      title++;
    }
  }
  return [px(0, 0), px(w.w - 1, w.h - 1), px(6, 6), title];
}, win);
check(
  pixels[0] === '255,255,255' &&
    pixels[1] === '0,0,0' &&
    pixels[2] === '123,146,255' &&
    pixels[3] > 40,
  'its frame and its title are drawn in the game’s colours',
  pixels,
);
// where the game opens it: 130 left of the middle of the screen
check(
  win.x === Math.round(1400 / 2) - 130 && win.y === Math.round((820 - 72) / 6),
  'it opens where the game opens it',
  [win.x, win.y],
);
// dragged, then another tile asked about: the window stays where it was put
await p.mouse.move(win.x + 100, win.y + 18);
await p.mouse.down();
await p.mouse.move(win.x + 100 - 300, win.y + 18 + 100, { steps: 4 });
await p.mouse.up();
await frame();
const putAt = await query();
await p.evaluate(([x, y]) => openQuery(x, y), tiles.road);
await frame();
win = await query();
check(
  putAt.x === win.x && putAt.y === win.y && win.h === 280 && (await tree()).length === 1,
  'asked about another tile it stays where it was dragged, one window only',
  [putAt.x, putAt.y, win.x, win.y, win.h],
);
// it follows the clock: after some days it still says what query.js says now
await p.evaluate(([x, y]) => openQuery(x, y), tiles.wide);
await p.evaluate(() => chooseSpeed(4));
await p.waitForFunction(
  (day) => window.sc3k.sim.day >= day + 12,
  await p.evaluate(() => window.sc3k.sim.day),
  {
    timeout: 60000,
  },
);
await p.evaluate(() => chooseSpeed(0));
await frame();
win = await query();
const later = await expected(...tiles.wide);
check(
  !!win &&
    JSON.stringify(later.rows.map((row) => row[1])) ===
      JSON.stringify(
        later.rows.map((_, i) => win.controls.find((c) => c.name === 'value' + i).words),
      ),
  'with the clock running it goes on saying what the simulation says',
  win && win.controls.filter((c) => /^value/.test(c.name)).map((c) => c.words),
);
// the three ways out
await p.keyboard.press('Escape');
await frame();
const afterEsc = await query();
await p.evaluate(([x, y]) => openQuery(x, y), tiles.wide);
await frame();
win = await query();
const close = win.controls.find((c) => c.name === 'close');
await p.mouse.click(close.x + 11, close.y + 11);
await frame();
const afterX = await query();
await p.evaluate(([x, y]) => openQuery(x, y), tiles.wide);
await frame();
win = await query();
const ok = win.controls.find((c) => c.name === 'ok');
await p.mouse.click(ok.x + 20, ok.y + 16);
await frame();
check(
  !afterEsc && !afterX && !(await query()) && (await p.evaluate(() => window.sc3k.query)) === null,
  'Esc, the X and the tick each close it',
  [!!afterEsc, !!afterX],
);

// Make Historical: the tick sets the building's bit 0x200 and clears it again
const home = await p.evaluate(() => {
  const b = window.sc3k.city.buildings.find(
    (o) => o.fam >= 3000 && o.fam < 5000 && (o.st & 255) === 1 && !(o.st & 0x200),
  );
  return b && [b.x, b.y];
});
await p.evaluate(([x, y]) => openQuery(x, y), home);
await frame();
const historicalOf = () =>
  p.evaluate(([x, y]) => {
    const b = window.sc3k.city.buildings.find((o) => o.x === x && o.y === y);
    return !!(b.st & 0x200);
  }, home);
const tickHistorical = async () => {
  const box = (await query()).controls.find((c) => c.name === 'historical');
  await p.mouse.click(box.x + 6.25, box.y + 6.25);
  await frame();
  return box;
};
const box = await tickHistorical();
const ticked = await historicalOf();
const shown = (await query()).controls.find((c) => c.name === 'historical');
await tickHistorical();
const unticked = await historicalOf();
check(
  box && !box.disabled && ticked && shown.on && !unticked,
  'Make Historical is live: the tick marks the building historical and takes it off again',
  [!!box, box && box.disabled, ticked, shown && shown.on, unticked],
);

// More rows than the window holds (a hospital, a college, a school with Replace, as on film): the
// window keeps the game's size and the game's scroll bar stands beside the rows, which show a
// room's worth at a time; the down arrow, the wheel and the thumb dragged to the bottom scroll
// them, the clock laying the window out again keeps the place, and another tile starts at the top
const many = await p.evaluate(() => {
  const s = window.sc3k;
  const desk = window.sc3kui.desk;
  for (const building of s.city.buildings) {
    const answer = queryAt(s.sim, building.x, building.y, {});
    if (!answer || answer.what !== 'building' || !answer.replaceable || answer.rows.length < 9) {
      continue;
    }
    openQuery(building.x, building.y);
    const win = desk.windows.find((one) => one.name === 'query');
    if (win && win.controls.some((c) => c.name === 'scroll')) {
      return { x: building.x, y: building.y, name: answer.name, rows: answer.rows.length };
    }
  }
  return null;
});
check(!!many, 'Berlin has a building whose rows take the scroll bar', many);
if (many) {
  await frame();
  const shownRows = (win) =>
    win.controls
      .filter((c) => /^label\d+$/.test(c.name))
      .map((c) => c.y - win.y)
      .sort((a, b) => a - b);
  const firstLabel = (win) =>
    win.controls
      .filter((c) => /^label\d+$/.test(c.name))
      .sort((a, b) => a.y - b.y || a.name.localeCompare(b.name))[0].words;
  const opened = await query();
  const bar = opened.controls.find((c) => c.name === 'scroll');
  const at = shownRows(opened);
  const barX = bar.x + bar.w - 16;
  const rowsBottom = bar.y + bar.h;
  check(
    [opened.w, opened.h].join() ===
      (opened.w === 423 ? '423,320' : opened.w + ',' + (opened.h === 395 ? 395 : 280)) &&
      barX - opened.x === opened.w - 23 &&
      rowsBottom - opened.y ===
        opened.h -
          40 -
          (opened.controls.some((c) => c.name === 'historical') &&
          opened.controls.some((c) => c.name === 'replace')
            ? 20
            : 0) &&
      at.every((y) => y + opened.y + 14 <= rowsBottom + 1),
    many.name +
      ': the window keeps the game’s size, the bar 23 in from its right edge and down to the rows’ end, every row shown inside',
    { size: [opened.w, opened.h], bar, at },
  );
  const before = firstLabel(opened);
  await p.mouse.click(barX + 8.25, rowsBottom - 8 + 0.25);
  await frame();
  const down = await query();
  const afterArrow = firstLabel(down);
  await p.mouse.move(bar.x + 40.25, bar.y + 30.25);
  await p.mouse.wheel(0, 300);
  await frame();
  const wheeled = await query();
  // the thumb dragged to the bottom of the track, from where the wheel left it
  const thumbTop = await p.evaluate(() => {
    const win = window.sc3kui.desk.windows.find((one) => one.name === 'query');
    return win.y + win.controls.find((c) => c.name === 'scroll').thumb;
  });
  await p.mouse.move(barX + 8.25, thumbTop + 8.25);
  await p.mouse.down();
  await p.mouse.move(barX + 8.25, rowsBottom - 8.25, { steps: 4 });
  await p.mouse.up();
  await frame();
  const bottom = await query();
  const lastWant = await p.evaluate(
    ([x, y]) => {
      const answer = queryAt(window.sc3k.sim, x, y, {});
      return String(answer.rows[answer.rows.length - 1].value);
    },
    [many.x, many.y],
  );
  const lastValue = bottom.controls
    .filter((c) => c.name === 'value' + (many.rows - 1))
    .map((c) => c.words)
    .join(' ');
  check(
    afterArrow !== before &&
      firstLabel(wheeled) !== afterArrow &&
      lastValue === lastWant &&
      !bottom.controls.some((c) => c.name === 'label0'),
    'the down arrow scrolls a line, the wheel further, and the thumb at the bottom shows the last row and not the first',
    { before, afterArrow, wheeled: firstLabel(wheeled), lastValue, lastWant },
  );
  await p.evaluate(() => {
    queryNow.signature = '';
    showQuery();
  });
  await frame();
  const again = await query();
  check(
    firstLabel(again) === firstLabel(bottom),
    'laid out again as the clock runs, the rows keep their place',
    [firstLabel(again), firstLabel(bottom)],
  );
  await p.screenshot({
    path: 'tests/out/shots/game-query-scroll.png',
    clip: { x: again.x, y: again.y, width: again.w, height: again.h },
  });
  await p.evaluate(([x, y]) => openQuery(x, y), tiles.road);
  await p.evaluate(([x, y]) => openQuery(x, y), [many.x, many.y]);
  await frame();
  const fresh = await query();
  check(
    fresh.controls.some((c) => c.name === 'label0'),
    'another tile and back: the rows start at the top again',
    shownRows(fresh),
  );
}

// A name typed over: the name is a field; what is typed there is the building's name from then
// on, the window laid out again as the letters come keeps the keys in the field, and the city
// written and read again has it (the record's flag 0x00200000)
await p.evaluate(([x, y]) => openQuery(x, y), tiles.reward);
await frame();
const nameField = (await query()).controls.find((c) => c.name === 'name');
await p.mouse.click(nameField.x + 4.25, nameField.y + 6.25);
for (let i = 0; i < nameField.words.length; i++) {
  await p.keyboard.press('Backspace');
}
const typed = 'Thanks for watching!';
await p.keyboard.type(typed);
await frame();
const typedWin = await query();
const renamed = await p.evaluate(([x, y]) => {
  const s = window.sc3k;
  const b = s.city.buildings.find((o) => o.x === x && o.y === y);
  const again = new s.city.constructor(s.city.toFile());
  const read = again.buildings.find((o) => o.x === x && o.y === y);
  return {
    name: b.name,
    asked: queryAt(s.sim, x, y, {}).name,
    unsaved: !!window.sc3k.unsaved,
    read: read.name,
    flag: !!(read.flags & 0x00200000),
  };
}, tiles.reward);
const typedName = typedWin.controls.find((c) => c.name === 'name');
check(
  renamed.name === typed &&
    renamed.asked === typed &&
    typedName.words === typed &&
    typedName.focused &&
    renamed.read === typed &&
    renamed.flag,
  'a name typed over the building’s is its name, in the window and in the city file written',
  [renamed, typedName.words, typedName.focused],
);
await p.keyboard.press('Enter');
await frame();
const afterEnter = (await query()).controls.find((c) => c.name === 'name');
check(!afterEnter.focused, 'Enter puts the name down', afterEnter.focused);

check(errs.length === 0, 'no errors on the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
