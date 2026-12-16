// The building windows of the game page (docs/ui/BUILDING-WINDOWS-NOTES.md).
//  1. The toolbar's five buttons (Power Plants, Water Buildings and Garbage Buildings under
//     Utilities, Landmarks and Rewards under the menu after it) are live and each opens the
//     window under the game's title, where the layout puts it, with the rows the lists give;
//     the first row is chosen at first, as in the game; Esc puts it away.
//  2. Select a Power Plant: a click on a row shows the plant's picture where the film has it, its
//     name, price, figure and words; the chosen row's bar, the band and the box are drawn in
//     their colours; the row chosen and the place the window was dragged to are remembered.
//  3. The clock waits while a window is up and goes on after.
//  4. The tick puts the plant in hand with the game's pointer, the toolbar's button down; a click
//     on free land builds it for its price, with no headline, and the tool stays; Esc puts it away.
//  5. Select a Landmark Building: more rows than fit, with the scroll bar beside the list; the
//     wheel, the arrow and the thumb scroll it; a row shows the landmark's city and no price; a
//     second click on a row puts it in hand; once placed the tool is put away, one of the twelve
//     landmark headlines goes on the ticker with the landmark's name, and the window
//     then has the row faint, says the landmark is placed in the window's middle and greys the
//     tick; a second click on that row does nothing.
//  6. Rewards & Opportunities: with nothing on offer the list says so and the tick is grey; two
//     rewards unlocked are listed by their kind's number, the free one without a price; the one
//     placed is gone from the list, and the window opens on the last row there is.
//  7. Without `invented` the lists follow the year (Farmsville, 1904): two power plants, nothing
//     for waste; at 640 x 480 the window is on the screen; the power window opens on the row it
//     was left on in the visit before.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-buildings.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global BUILDING_TEXT, barNow, buildingFits, buildingList, buildingOpensAt, buildingRows, buildingThumb, buildingWords, centreInFrame, chooseSpeed, costWords, cutName, inHand, pointerShown */
import { chromium } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errs = [];
const watch = (page) => {
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errs.push(m.text());
    }
  });
  page.on('pageerror', (e) => errs.push(String(e)));
};
const ready = (page) =>
  page.waitForFunction(
    () =>
      window.sc3k &&
      window.sc3k.scene &&
      window.sc3k.sim &&
      window.sc3k.sim.ready &&
      window.sc3kui &&
      window.sc3kui.desk,
    null,
    { timeout: 120000 },
  );
let p = await ctx.newPage();
watch(p);
await p.goto('http://localhost:8765/' + page_ + '?still&invented&city=Farmsville');
await ready(p);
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
  return found ? found.controls.find((c) => c.name === name) : null;
};
const middle = (c) => [c.x + c.w / 2, c.y + c.h / 2];
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};
// the window as the tests read it: its place, title, and each control by its name
const shown = async () => {
  const win = await piece('buildings');
  if (!win) {
    return null;
  }
  const by = Object.fromEntries(win.controls.map((c) => [c.name, c]));
  const list = by.list;
  return {
    ...win,
    by,
    rows: list.words.split('\n'),
    chosen: list.chosen,
    state: JSON.parse(list.value),
    name: by.name.words,
    second: by.second.words,
    figure: by.figure.words,
    words: by.words.words,
    picture: by.picture.value,
    tickOff: !!by.ok.disabled,
  };
};
// the middle of a row of the list as it stands (the row's place among those showing)
const rowAt = (win, showing) => [win.by.list.x + 30, win.by.list.y + 1 + showing * 14 + 7];
const clickRow = async (showing) => {
  await p.mouse.click(...rowAt(await shown(), showing));
  await frame();
};
// a text of the windows' own table, and the page's words for a row's name in a list of a size
const text = (number) => p.evaluate((n) => buildingWords(window.sc3kui.desk.paint.art, n), number);
// what the lists give for a window: the names cut as the list shows them, and the kinds
const listed = (kind) =>
  p.evaluate((k) => {
    const s = window.sc3k;
    const paint = window.sc3kui.desk.paint;
    const rows = buildingRows(k, s.editor, s.sim);
    const shape = buildingList(Math.max(1, rows.length));
    return {
      names: rows.map((row) => cutName((t) => paint.width('main9', t), row.item.name, shape.room)),
      kinds: rows.map((row) => row.item.fam),
      ids: rows.map((row) => row.item.id),
      scrolls: shape.scrolls,
    };
  }, kind);
const now = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    return {
      tool: s.tool,
      hand: inHand(),
      item: s.item ? [s.item.fam, s.item.id] : null,
      funds: s.city.funds,
      pointer: pointerShown(),
      cost: s.preview ? s.preview.cost : null,
      why: s.preview ? s.preview.why || '' : null,
      date: barNow().date,
    };
  });
// the triggered headlines waiting on the ticker (docs/ui/HEADLINES-NOTES.md): number and names
const triggered = () =>
  p.evaluate(() =>
    window.sc3kui.ticker.news.queues
      .flat()
      .filter((m) => m.table === 0x42c1ed2d)
      .map((m) => ({ number: m.number, landmark: m.names ? m.names.landmark : null })),
  );
// the colour of a pixel of the desk
const pixel = (x, y) =>
  p.evaluate(
    ([px, py]) => {
      const desk = window.sc3kui.desk;
      desk.draw();
      return Array.from(desk.layer.getContext('2d').getImageData(px, py, 1, 1).data).join();
    },
    [x, y],
  );

// ----- 1. the five buttons -----
const WINDOWS = [
  { kind: 'power', root: 4, tool: 'tool5002', title: 0x01 },
  { kind: 'water', root: 4, tool: 'tool5009', title: 0x1d },
  { kind: 'waste', root: 4, tool: 'tool500a', title: 0x75 },
  { kind: 'landmarks', root: 5, tool: 'tool6008', title: 0x44 },
  { kind: 'rewards', root: 5, tool: 'tool6009', title: 0x2a },
];
const opensAt = await p.evaluate(() => {
  const desk = window.sc3kui.desk;
  return buildingOpensAt(desk.w, desk.h);
});
// opens a root's menu if it is not the one open
let openRootNow = 0;
const openRoot = async (number) => {
  if (openRootNow !== number) {
    await click('toolbar', 'root' + number);
    openRootNow = number;
  }
};
const opened = [];
for (const spec of WINDOWS) {
  await openRoot(spec.root);
  const button = await control('toolbar', spec.tool);
  await p.mouse.click(...middle(button));
  await frame();
  const win = await shown();
  const want = await listed(spec.kind);
  const title = await text(spec.title);
  const ok =
    button &&
    !button.disabled &&
    win &&
    !!title &&
    win.title === title &&
    win.w === 370 &&
    win.h === 412 &&
    win.x === opensAt[0] &&
    win.y === opensAt[1] &&
    win.chosen === (want.names.length ? 0 : -1) &&
    (win.picture !== '') === !!want.names.length &&
    !!win.name &&
    win.tickOff === !want.names.length &&
    win.state.scrolls === want.scrolls &&
    (want.names.length ? win.rows.join('|') === want.names.join('|') : win.rows.length === 1);
  await p.keyboard.press('Escape');
  await frame();
  const gone = !(await shown());
  opened.push([spec.kind, ok && gone, ok && gone ? '' : [button && button.disabled, win, want]]);
}
check(
  opened.every(([, ok]) => ok),
  'each of the five buttons is live and opens the window under the game’s title, 370 x 412 where the layout puts it, with the list’s rows and the first of them chosen, its picture and name shown and the tick live; Esc puts it away',
  opened.filter(([, ok]) => !ok),
);

// ----- 2. Select a Power Plant -----
await openRoot(4);
await click('toolbar', 'tool5002');
await clickRow(1);
const oil = await shown();
const costLabel = await p.evaluate(() => costWords(window.sc3kui.desk.paint.art));
const powerText = await text(await p.evaluate(() => BUILDING_TEXT.power));
check(
  oil.chosen === 1 &&
    oil.name &&
    oil.rows[1] === oil.name &&
    oil.second === costLabel + '$8,500' &&
    oil.figure === powerText.replace('%s', '7000') &&
    oil.words.length > 40 &&
    oil.by.words.h === 3 * 14 &&
    oil.picture === '128 167 30 45' &&
    !oil.tickOff,
  'the second row: the oil plant’s picture, 128 x 167 at (30, 45) as on film, its name, its price of 8,500, its 7000 and three lines of words',
  [oil.chosen, oil.name, oil.second, oil.figure, oil.by.words.h, oil.picture],
);
check(
  oil.by.name.x === oil.x + 28 &&
    oil.by.name.y === oil.y + 248 &&
    oil.by.second.x === oil.x + 28 &&
    oil.by.second.y === oil.y + 262 &&
    oil.by.figure.x === oil.x + 180 &&
    oil.by.figure.y === oil.y + 262 &&
    oil.by.words.x === oil.x + 52 &&
    oil.by.words.y === oil.y + 290 &&
    oil.by.available.x === oil.x + 175 &&
    oil.by.available.y === oil.y + 40 &&
    oil.by.list.x === oil.x + 173 &&
    oil.by.list.y === oil.y + 56 &&
    oil.by.list.w === 166 &&
    oil.by.list.h === 164 &&
    oil.by.picture.x === oil.x + 26 &&
    oil.by.picture.y === oil.y + 38 &&
    oil.by.picture.w === 138 &&
    oil.by.picture.h === 183 &&
    oil.by.ok.x === oil.x + 318 &&
    oil.by.ok.y === oil.y + 370 &&
    oil.by.close.x === oil.x + 339 &&
    oil.by.close.y === oil.y + 7,
  'the lines, the label, the list, the picture’s box, the tick and the X are where the film has them',
  oil.by,
);
const colours = [
  // the chosen row's bar, at its left and right ends, and the row above it
  await pixel(oil.x + 174, oil.y + 71),
  await pixel(oil.x + 337, oil.y + 84),
  await pixel(oil.x + 337, oil.y + 70),
  // the band under the picture and the list: its line and its fill; the strip's last row and
  // the line under it; the line round the tick's square, at two corners
  await pixel(oil.x + 200, oil.y + 225),
  await pixel(oil.x + 200, oil.y + 228),
  await pixel(oil.x + 8, oil.y + 406),
  await pixel(oil.x + 8, oil.y + 407),
  await pixel(oil.x + 8, oil.y + 228),
  await pixel(oil.x + 317, oil.y + 369),
  await pixel(oil.x + 360, oil.y + 402),
  // the picture's box: its dark line, a corner of its face, its light line
  await pixel(oil.x + 26, oil.y + 38),
  await pixel(oil.x + 28, oil.y + 40),
  await pixel(oil.x + 163, oil.y + 220),
];
check(
  colours.join(' ') ===
    [
      '90,89,255,255',
      '90,89,255,255',
      '222,223,255,255',
      '173,182,255,255',
      '123,146,255,255',
      '123,146,255,255',
      '173,182,255,255',
      '123,146,255,255',
      '173,182,255,255',
      '173,182,255,255',
      '123,138,255,255',
      '222,223,255,255',
      '255,243,255,255',
    ].join(' '),
  'the chosen row’s bar fills its row from edge to edge of the list in its own blue; the band and the strip are the plate’s blue with its line, which also runs round the tick’s square; the box is sunk',
  colours,
);
// dragged by its plate, put away and opened again: the same place and the same row
await p.mouse.move(oil.x + 150, oil.y + 15);
await p.mouse.down();
await p.mouse.move(oil.x + 150 - 120, oil.y + 15 + 60, { steps: 5 });
await p.mouse.up();
await frame();
const dragged = await shown();
await click('buildings', 'close');
await click('toolbar', 'tool5002');
const again = await shown();
check(
  dragged.x === oil.x - 120 &&
    dragged.y === oil.y + 60 &&
    again.x === dragged.x &&
    again.y === dragged.y &&
    again.chosen === 1 &&
    again.name === oil.name &&
    again.picture === oil.picture,
  'dragged by its plate and opened again, the window is where it was left with the oil plant still chosen',
  [dragged.x, dragged.y, again.x, again.y, again.chosen],
);

// ----- 3. the clock waits -----
await p.evaluate(() => chooseSpeed(3));
const dateOpen = (await now()).date;
await p.waitForTimeout(2500);
const dateLater = (await now()).date;
await p.keyboard.press('Escape');
await frame();
let went = true;
try {
  await p.waitForFunction((was) => barNow().date !== was, dateOpen, { timeout: 20000 });
} catch {
  went = false;
}
const speedShown = await p.evaluate(() => barNow().speed);
await p.evaluate(() => chooseSpeed(0));
check(
  dateOpen === dateLater && went && speedShown === 3,
  'at the clock’s third speed the date stands still while the window is up and goes on once it is put away, the speed shown unchanged',
  [dateOpen, dateLater, went, speedShown],
);

// ----- 4. the plant in hand -----
// level dry empty land, 14 x 14, and the view on it
const spot = await p.evaluate(() => {
  const s = window.sc3k;
  const editor = s.editor;
  for (let y = 30; y < s.city.N - 30; y++) {
    for (let x = 30; x < s.city.N - 30; x++) {
      let ok = true;
      for (let dy = 0; dy < 14 && ok; dy++) {
        for (let dx = 0; dx < 14 && ok; dx++) {
          ok =
            editor.canZone(x + dx, y + dy) &&
            !s.city.zoneAt(x + dx, y + dy) &&
            editor.canPlant(x + dx, y + dy) &&
            !editor.buildingAt(x + dx, y + dy) &&
            s.city.landAt(x + dx, y + dy) === s.city.landAt(x, y);
        }
      }
      if (ok) {
        centreInFrame(x + 7, y + 7);
        return [x, y];
      }
    }
  }
  return null;
});
await frame();
const at = (x, y) =>
  p.evaluate(
    ([tx, ty]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(tx, ty);
      return [px - s.cam.x, py - s.cam.y];
    },
    [x, y],
  );
const fam = (x, y) =>
  p.evaluate(
    ([tx, ty]) => {
      const building = window.sc3k.editor.buildingAt(tx, ty);
      return building ? building.fam : 0;
    },
    [x, y],
  );
await click('toolbar', 'tool5002');
const before = await now();
await click('buildings', 'ok');
const held = await now();
const down = (await control('toolbar', 'tool5002')).on;
const others =
  (await control('toolbar', 'tool5009')).on || (await control('toolbar', 'tool500a')).on;
const plantAt = await at(spot[0] + 1, spot[1] + 1);
const headlinesBefore = await triggered();
await p.mouse.move(...plantAt);
await frame();
const over = await now();
await p.mouse.click(...plantAt);
await frame();
const built = await now();
check(
  !(await shown()) &&
    held.tool === 'building' &&
    held.item &&
    held.item[0] === 12112 &&
    down &&
    !others &&
    over.pointer === 'power plant cursor' &&
    over.cost >= 8500 &&
    (await fam(spot[0] + 1, spot[1] + 1)) === 12112 &&
    built.funds === before.funds - over.cost &&
    built.tool === 'building' &&
    built.item[0] === 12112,
  'the tick puts the oil plant in hand: the game’s pointer for a power plant, its button down and no other; a click builds it for its price and the tool stays in hand',
  [held, down, others, over, built.funds - before.funds, spot],
);
check(
  (await triggered()).length === headlinesBefore.length,
  'an oil plant sends no headline',
  await triggered(),
);
await p.keyboard.press('Escape');
await frame();
check((await now()).tool === 'query', 'Esc puts the plant away', (await now()).tool);

// ----- 5. Select a Landmark Building -----
await openRoot(5);
await click('toolbar', 'tool6008');
const marks = await shown();
const wantMarks = await listed('landmarks');
const fits = await p.evaluate(() => buildingFits());
const most = wantMarks.names.length - fits;
check(
  marks.state.scrolls &&
    marks.rows.length === wantMarks.names.length &&
    marks.rows.length > fits &&
    marks.by.list.w === 346 + 16 - 173 &&
    marks.state.top === 0,
  'the landmarks: ' +
    wantMarks.names.length +
    ' rows, eleven showing, the scroll bar 16 wide ending 189 from the list’s left',
  [marks.rows.length, marks.by.list.w, marks.state],
);
// the bar's pieces on the screen: the thumb under the upper arrow at first
const thumbAt = async () => {
  const win = await shown();
  return p.evaluate(([top, last]) => buildingThumb(top, last), [win.state.top, most]);
};
await p.mouse.move(...rowAt(marks, 3));
await p.mouse.wheel(0, 300);
await frame();
const wheeled = (await shown()).state.top;
await p.mouse.click(marks.x + 346 + 8, marks.y + 56 + 164 - 8);
await frame();
const arrowed = (await shown()).state.top;
const thumbTop = await thumbAt();
await p.mouse.move(marks.x + 346 + 8, marks.y + thumbTop + 8);
await p.mouse.down();
await p.mouse.move(marks.x + 346 + 8, marks.y + 56 + 164, { steps: 8 });
await p.mouse.up();
await frame();
const bottomed = (await shown()).state.top;
const thumbLast = await thumbAt();
await p.mouse.click(marks.x + 346 + 8, marks.y + 56 + 8);
await frame();
const upOne = (await shown()).state.top;
check(
  wheeled > 0 &&
    arrowed === wheeled + 1 &&
    bottomed === most &&
    thumbLast === 188 &&
    upOne === most - 1,
  'the wheel scrolls the list, the lower arrow one row more, the thumb dragged to the bottom shows the last rows and stands at 188, the upper arrow goes one back',
  [wheeled, arrowed, bottomed, most, thumbLast, upOne],
);
// back to the top by the thumb, then the fourth row
await p.mouse.move(marks.x + 346 + 8, marks.y + (await thumbAt()) + 8);
await p.mouse.down();
await p.mouse.move(marks.x + 346 + 8, marks.y, { steps: 8 });
await p.mouse.up();
await frame();
await clickRow(3);
const tower = await shown();
check(
  tower.state.top === 0 &&
    tower.chosen === 3 &&
    tower.name &&
    tower.second.length > 3 &&
    !tower.second.startsWith(costLabel) &&
    tower.figure === '' &&
    tower.words === '' &&
    /^\d+ \d+ \d+ \d+$/.test(tower.picture) &&
    !tower.tickOff,
  'the fourth landmark: its picture, its name, its city where a price would be, no figure and no words',
  [tower.state, tower.chosen, tower.name, tower.second, tower.figure, tower.words, tower.picture],
);
// a second click on the row puts it in hand; placed once, the tool is put away
await p.mouse.click(...rowAt(tower, 3));
await p.mouse.click(...rowAt(tower, 3));
await frame();
const markHeld = await now();
const markAt = await at(spot[0] + 7, spot[1] + 1);
const markHeadlinesBefore = await triggered();
await p.mouse.move(...markAt);
await frame();
const markOver = await now();
await p.mouse.click(...markAt);
await frame();
const markBuilt = await now();
const markFam = await fam(spot[0] + 7, spot[1] + 1);
check(
  !(await shown()) &&
    markHeld.tool === 'building' &&
    markHeld.item &&
    markHeld.item[1] === wantMarks.ids[3] &&
    markOver.pointer === 'landmarks cursor' &&
    (await control('toolbar', 'tool6008')) &&
    markFam === wantMarks.kinds[3] &&
    markBuilt.tool === 'query' &&
    markBuilt.hand === 0,
  'a second click on the row puts the landmark in hand with the game’s pointer for landmarks; once it stands the tool is put away',
  [markHeld, markOver.pointer, markOver.why, markFam, markBuilt.tool],
);
const markHeadlines = (await triggered()).slice(markHeadlinesBefore.length);
const markName = await p.evaluate(
  (id) => window.sc3k.editor.catalogue().find((item) => item.id === id).name,
  wantMarks.ids[3],
);
check(
  markHeadlines.length === 1 &&
    markHeadlines[0].number >= 0x1fc &&
    markHeadlines[0].number < 0x1fc + 12 &&
    markHeadlines[0].landmark === markName,
  'the landmark sends one of the twelve landmark headlines, with its name',
  [markHeadlines, markName],
);
await click('toolbar', 'tool6008');
const placed = await shown();
const placedText = await text(await p.evaluate(() => BUILDING_TEXT.placed));
const placedWide = await p.evaluate((t) => window.sc3kui.desk.paint.width('main9', t), placedText);
const faint = [
  placed.by.name.colour,
  placed.by.second.colour,
  placed.by.words.colour,
  placed.by.available.colour,
];
await p.mouse.click(...rowAt(placed, 3));
await p.mouse.click(...rowAt(placed, 3));
await frame();
const stays = await shown();
check(
  placed.chosen === 3 &&
    placed.state.grey.join() === '3' &&
    placed.tickOff &&
    placed.words === placedText &&
    placed.by.words.x === placed.x + Math.round((370 - placedWide) / 2) &&
    placed.by.words.y === placed.y + 290 &&
    faint.every((colour) => colour === faint[3]) &&
    !!stays &&
    (await now()).tool === 'query',
  'opened again the row is faint and still chosen, the window says the landmark is placed in its middle, its lines are as faint as the label, the tick is grey and a second click on the row does nothing',
  [
    placed.chosen,
    placed.state,
    placed.tickOff,
    placed.words,
    placed.by.words.x - placed.x,
    faint,
    !!stays,
  ],
);
await click('buildings', 'close');

// ----- 6. Rewards & Opportunities -----
await click('toolbar', 'tool6009');
const none = await shown();
const noneText = await text(0x6e);
await p.mouse.click(...rowAt(none, 0));
await frame();
const stillNone = await shown();
check(
  none.rows.length === 1 &&
    none.rows[0].endsWith('...') &&
    noneText.startsWith(none.rows[0].slice(0, -3)) &&
    none.name === noneText &&
    none.state.grey.join() === '0' &&
    none.tickOff &&
    stillNone.chosen === -1,
  'Farmsville has every reward it may have: the list says there is nothing, cut as any row and whole under the band, the tick is grey and the row cannot be chosen',
  [none.rows, none.name, none.state, none.tickOff, stillNone.chosen],
);
await click('buildings', 'close');
// the Performing Arts Center (free) and the Country Club (25,000) unlocked
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.rewards.get(14170).unlocked = true;
  sim.rewards.get(14370).unlocked = true;
});
await click('toolbar', 'tool6009');
const offers = await listed('rewards');
await clickRow(0);
const arts = await shown();
await clickRow(1);
const club = await shown();
check(
  offers.kinds.join() === '14170,14370' &&
    arts.rows.length === 2 &&
    arts.second === '' &&
    arts.words.length > 40 &&
    arts.by.words.y === arts.y + 290 &&
    club.second === costLabel + '$25,000' &&
    club.figure === '' &&
    club.picture.startsWith('80 '),
  'two rewards unlocked: listed by their kind’s number; the free one has no price line and its words start where they always do; the Country Club costs 25,000 and its picture is 80 wide',
  [offers.kinds, arts.second, arts.by.words.y - arts.y, club.second, club.picture],
);
await click('buildings', 'ok');
const clubHeld = await now();
const clubAt = await at(spot[0] + 1, spot[1] + 7);
await p.mouse.move(...clubAt);
await frame();
const clubOver = await now();
await p.mouse.click(...clubAt);
await frame();
const clubBuilt = await now();
await click('toolbar', 'tool6009');
const left = await shown();
check(
  clubHeld.item &&
    clubHeld.item[0] === 14370 &&
    clubOver.pointer === 'rewards cursor' &&
    (await fam(spot[0] + 1, spot[1] + 7)) === 14370 &&
    clubBuilt.funds === clubHeld.funds - clubOver.cost &&
    clubOver.cost >= 25000 &&
    clubBuilt.tool === 'query' &&
    left.rows.length === 1 &&
    left.rows[0] === arts.rows[0] &&
    left.chosen === 0 &&
    left.name === arts.name,
  'the Country Club in hand with the game’s pointer for rewards, built for its price and the tool put away; the list then has only the other, and the window, left on its second row, opens on the last there is',
  [
    clubHeld.item,
    clubOver,
    clubBuilt.funds - clubHeld.funds,
    clubBuilt.tool,
    left.rows,
    left.chosen,
  ],
);
await click('buildings', 'close');
await p.close();

// ----- 7. the lists follow the year; a small screen -----
p = await ctx.newPage();
watch(p);
await p.setViewportSize({ width: 640, height: 480 });
await p.goto('http://localhost:8765/' + page_ + '?still&city=Farmsville');
await ready(p);
const year = await p.evaluate(() => {
  const s = window.sc3k;
  return {
    y: s.sim.date.y,
    power: buildingRows('power', s.editor, s.sim).map((row) => row.item.fam),
    waste: buildingRows('waste', s.editor, s.sim).length,
    desk: [window.sc3kui.desk.w, window.sc3kui.desk.h],
  };
});
await click('toolbar', 'root4');
const wasteButton = await click('toolbar', 'tool500a');
const small = await shown();
const wasteNone = await text(0x79);
check(
  year.y === 1904 &&
    year.power.join() === '12111,12112' &&
    year.waste === 0 &&
    !wasteButton.disabled &&
    small &&
    small.name === wasteNone &&
    small.tickOff &&
    small.x >= 0 &&
    small.y >= 0 &&
    small.x + small.w <= year.desk[0] &&
    small.y + small.h <= year.desk[1],
  'without `invented`, in 1904: coal and oil only, and the waste window says there is nothing; at 640 x 480 the window is on the screen',
  [year, small && [small.x, small.y, small.name, small.tickOff]],
);

await p.keyboard.press('Escape');
await frame();
await click('toolbar', 'tool5002');
const carried = await shown();
check(
  carried.chosen === 1 && carried.rows.length === 2 && carried.name === oil.name,
  'the row a window was left on is kept from one visit to the next, as the game keeps it in its preferences: the power window opens on its second row again',
  [carried.chosen, carried.rows.length],
);

check(!errs.length, 'no errors on the page', errs.slice(0, 5));
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
