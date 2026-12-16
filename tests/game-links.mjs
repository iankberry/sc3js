// Connections to the neighbours on the game page, at Retina scale.  In Riverfront a road is laid
// with the toolbar's road tool to the edge of the map: the game's Engineer's Report comes up, its
// title, question and two answers the game's own texts (a warning sign, "Do you want to make a
// connection to your neighbor for $2,500?", No and Yes); No leaves the road unconnected and the
// money as it was, Yes connects the edge tile and pays the game's price.  A power line to the edge
// is asked about for its own price, and a road that runs along the edge is not asked about.  The
// bulldozer over the connected road asks the game's question before the connection goes (No keeps
// that tile and clears the rest; Yes takes it).  A road to the edge the city cannot pay the
// connection for brings the Engineer's Report with only the tick: the funds are short.
// usage: python3 serve.py, then node tests/game-links.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global centreInFrame, isLinked, takeTool */
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1400, height: 820 },
  deviceScaleFactor: 2,
});
await p.goto('http://localhost:8765/' + page_ + '?still&invented&city=Riverfront');
await p.waitForFunction(
  () =>
    window.sc3k &&
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.editor &&
    window.sc3kui &&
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
const message = async () => (await tree()).find((w) => w.name === 'message');
const middle = (c) => [c.x + c.w / 2, c.y + c.h / 2];
const funds = () => p.evaluate(() => window.sc3k.city.funds);
const linked = (kind, x, y) =>
  p.evaluate(([k, tx, ty]) => isLinked(window.sc3k.city.neighbors, k, tx, ty), [kind, x, y]);
// the game's own texts the box should show
const words = await p.evaluate(() => {
  const art = window.sc3kui.desk.paint.art;
  return {
    title: art.text('sc3stringswindow', 0x252),
    ask: art.text('sc3stringswindow', 0x251),
    yes: art.text('sc3stringsmessage', 0x1b),
    no: art.text('sc3stringsmessage', 0x1c),
  };
});
check(
  words.title === "Engineer's Report" &&
    words.ask === 'Do you want to make a connection to your neighbor for %s?' &&
    words.yes === 'Yes' &&
    words.no === 'No',
  'the game’s texts for the Engineer’s Report are read',
  words,
);

// Three straight runs of flat bare land, 8 tiles long, side by side, each ending on the same edge
// of the map whose neighbour is land: for each, the tile 7 in from the edge and the edge tile.
const runs = await p.evaluate(() => {
  const s = window.sc3k;
  const editor = s.editor;
  const city = s.city;
  const N = city.N;
  const INWARD = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const height = (x, y) => city.land[city.landIndex(x, y)];
  const flat = (x, y, h) =>
    [
      [x, y],
      [x + 1, y],
      [x, y + 1],
      [x + 1, y + 1],
    ].every(([cx, cy]) => cx <= N && cy <= N && height(cx, cy) === h);
  const bare = (x, y, h) =>
    editor.inside(x, y) &&
    editor.canPlant(x, y) &&
    !editor.pipeAt(x, y) &&
    !city.zoneAt(x, y) &&
    !city.floraAt(x, y) &&
    flat(x, y, h);
  for (let to = 0; to < 4; to++) {
    if (!city.neighbors.list[to].land) {
      continue;
    }
    const [ix, iy] = INWARD[to];
    // the edge tile for a place t along the edge
    const edgeAt = (t) =>
      to === 0 ? [0, t] : to === 1 ? [t, 0] : to === 2 ? [N - 1, t] : [t, N - 1];
    const found = [];
    for (let t = 10; t < N - 10 && found.length < 4; t++) {
      const [ex, ey] = edgeAt(t);
      const h = height(ex, ey);
      let ok = true;
      // the run, the rows beside it and the next row along the edge (for the run along it)
      for (let k = 0; k < 8 && ok; k++) {
        for (let side = -1; side <= 1 && ok; side++) {
          const [ax, ay] = edgeAt(t + side);
          ok = bare(ax + ix * k, ay + iy * k, h);
        }
      }
      if (ok) {
        found.push({ inner: [ex + ix * 7, ey + iy * 7], edge: [ex, ey], to });
        t += 3;
      }
    }
    if (found.length === 4) {
      return found;
    }
  }
  return [];
});
check(runs.length === 4, 'four runs of flat bare land to an edge with a neighbour on land', runs);
const [noRun, roadRun, powerRun, brokeRun] = runs;

const at = (x, y) =>
  p.evaluate(
    ([tx, ty]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(tx, ty);
      return [px - s.cam.x, py - s.cam.y];
    },
    [x, y],
  );
// drags the tool in hand from one tile to another, the stretch in the middle of the view
const drag = async (x0, y0, x1, y1) => {
  await p.evaluate(
    ([cx, cy]) => centreInFrame(cx, cy),
    [Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2)],
  );
  await frame();
  await p.mouse.move(...(await at(x0, y0)));
  await p.mouse.down();
  const to = await at(x1, y1);
  await p.mouse.move(to[0], to[1], { steps: 10 });
  await frame();
  await p.mouse.up();
  await frame();
};
const ROAD = 0xc2b5de77;
const POWER = 0x42c2f8bf;

// ----- 1. a road to the edge, answered No -----
await p.evaluate((sends) => takeTool(sends), ROAD);
await frame();
const before = await funds();
await drag(...noRun.inner, ...noRun.edge);
const asked = await message();
const laid = await funds();
const by = asked ? Object.fromEntries(asked.controls.map((c) => [c.name, c])) : {};
const said = asked
  ? asked.controls
      .filter((c) => /^words/.test(c.name))
      .map((c) => c.words)
      .join(' ')
  : '';
check(
  asked &&
    asked.title === words.title &&
    said === 'Do you want to make a connection to your neighbor for $2,500?' &&
    by.answer0 &&
    by.answer0.words === 'No' &&
    by.answer1 &&
    by.answer1.words === 'Yes' &&
    by.sign &&
    laid < before,
  'a road laid to the edge is down and the Engineer’s Report asks, as the game does: its title, “Do you want to make a connection to your neighbor for $2,500?”, No then Yes',
  [asked && asked.title, said, by.answer0 && by.answer0.words, before, laid],
);
const shot = await p.screenshot({ path: OUT + '/game-links-ask.png' }).catch(() => null);
if (asked) {
  await p.mouse.click(...middle(by.answer0));
  await frame();
}
check(
  !(await message()) && !(await linked('road', ...noRun.edge)) && (await funds()) === laid,
  'No: the box goes, the road is not connected and nothing more is paid',
  [!!(await message()), await linked('road', ...noRun.edge), laid, await funds()],
);

// ----- 2. a road to the edge, answered Yes -----
await drag(...roadRun.inner, ...roadRun.edge);
const second = await message();
const roadDown = await funds();
if (second) {
  const yes = second.controls.find((c) => c.name === 'answer1');
  await p.mouse.click(...middle(yes));
  await frame();
}
check(
  second &&
    !(await message()) &&
    (await linked('road', ...roadRun.edge)) &&
    roadDown - (await funds()) === 2500,
  'Yes: the edge tile is connected to the neighbour and the game’s price of $2,500 is paid',
  [!!second, await linked('road', ...roadRun.edge), roadDown, await funds()],
);

// ----- 3. a road along the edge is not asked about -----
// from the tile beside the connected road's edge tile, away from it along the edge, 5 tiles
const step = roadRun.to % 2 === 0 ? [0, 1] : [1, 0];
const sign = noRun.edge[0] + noRun.edge[1] < roadRun.edge[0] + roadRun.edge[1] ? 1 : -1;
const from = [roadRun.edge[0] + step[0] * sign, roadRun.edge[1] + step[1] * sign];
await drag(...from, from[0] + step[0] * sign * 2, from[1] + step[1] * sign * 2);
const along = await message();
check(!along, 'a road laid along the edge brings no question', along && along.title);
if (along) {
  await p.mouse.click(...middle(along.controls.find((c) => c.name === 'answer0')));
  await frame();
}

// ----- 4. a power line to the edge, for its own price -----
await p.evaluate((sends) => takeTool(sends), POWER);
await frame();
await drag(...powerRun.inner, ...powerRun.edge);
const third = await message();
const thirdSaid = third
  ? third.controls
      .filter((c) => /^words/.test(c.name))
      .map((c) => c.words)
      .join(' ')
  : '';
const powerDown = await funds();
if (third) {
  await p.mouse.click(...middle(third.controls.find((c) => c.name === 'answer1')));
  await frame();
}
check(
  thirdSaid === 'Do you want to make a connection to your neighbor for $2,000?' &&
    (await linked('power', ...powerRun.edge)) &&
    powerDown - (await funds()) === 2000,
  'a power line to the edge is asked about for $2,000, and Yes connects it',
  [thirdSaid, await linked('power', ...powerRun.edge), powerDown, await funds()],
);

// ----- 5. the bulldozer asks before it takes a connection -----
// (SIMNTWRK.DLL 0x100090f4: the Engineer's Report with "Are you sure you want to destroy the
// connection to your neighbor?" for each connected piece; No keeps that piece, the rest goes)
const BULLDOZER = 0xe3166801;
const road = (x, y) => p.evaluate(([tx, ty]) => window.sc3k.editor.carries('road', tx, ty), [x, y]);
const [ix, iy] = [roadRun.inner[0] - roadRun.edge[0], roadRun.inner[1] - roadRun.edge[1]].map(
  Math.sign,
);
const inward = [roadRun.edge[0] + ix * 2, roadRun.edge[1] + iy * 2];
await p.evaluate((sends) => takeTool(sends), BULLDOZER);
await frame();
const clearFrom = await funds();
await drag(...inward, ...roadRun.edge);
const doubt = await message();
const doubtBy = doubt ? Object.fromEntries(doubt.controls.map((c) => [c.name, c])) : {};
const doubtSaid = doubt
  ? doubt.controls
      .filter((c) => /^words/.test(c.name))
      .map((c) => c.words)
      .join(' ')
  : '';
check(
  doubt &&
    doubt.title === words.title &&
    doubtSaid === 'Are you sure you want to destroy the connection to your neighbor?' &&
    doubtBy.answer0 &&
    doubtBy.answer0.words === 'No' &&
    doubtBy.answer1 &&
    doubtBy.answer1.words === 'Yes' &&
    doubtBy.sign &&
    (await funds()) === clearFrom &&
    (await road(...roadRun.edge)),
  'a stroke of the bulldozer over the connected road: the Engineer’s Report asks “Are you sure you want to destroy the connection to your neighbor?”, No then Yes, before anything goes',
  [doubt && doubt.title, doubtSaid, clearFrom, await funds()],
);
await p.screenshot({ path: OUT + '/game-links-bulldoze.png' }).catch(() => null);
if (doubt) {
  await p.mouse.click(...middle(doubtBy.answer0));
  await frame();
}
check(
  !(await message()) &&
    (await road(...roadRun.edge)) &&
    (await linked('road', ...roadRun.edge)) &&
    !(await road(...inward)) &&
    (await funds()) < clearFrom,
  'No: the connected tile and its connection stay, the rest of the stroke is cleared and paid for',
  [await road(...roadRun.edge), await linked('road', ...roadRun.edge), await road(...inward)],
);
await drag(...roadRun.edge, ...roadRun.edge);
const again = await message();
if (again) {
  await p.mouse.click(...middle(again.controls.find((c) => c.name === 'answer1')));
  await frame();
}
check(
  !!again && !(await road(...roadRun.edge)) && !(await linked('road', ...roadRun.edge)),
  'asked again for the tile alone, Yes: the road and its connection go',
  [!!again, await road(...roadRun.edge), await linked('road', ...roadRun.edge)],
);

// ----- 6. a connection the city cannot pay for -----
// (SIMNTWRK.DLL 0x10008d04: the Engineer's Report with only the tick, "The city's current funds are
// insufficient to complete construction.", in place of the question)
await p.evaluate((sends) => takeTool(sends), ROAD);
await frame();
const kept = await funds();
await p.evaluate(() => {
  window.sc3k.city.funds = 1500;
});
await drag(...brokeRun.inner, ...brokeRun.edge);
const short = await message();
const shortBy = short ? Object.fromEntries(short.controls.map((c) => [c.name, c])) : {};
const shortSaid = short
  ? short.controls
      .filter((c) => /^words/.test(c.name))
      .map((c) => c.words)
      .join(' ')
  : '';
const brokeDown = await funds();
check(
  short &&
    short.title === words.title &&
    shortSaid === "The city's current funds are insufficient to complete construction." &&
    shortBy.ok &&
    !shortBy.answer0 &&
    shortBy.sign &&
    shortBy.ok.x + shortBy.ok.w === short.x + short.w - 6 &&
    brokeDown < 1500,
  'a road to the edge the city cannot pay the connection for: the road is down and the Engineer’s Report says the funds are short, with only the tick at the right',
  [short && short.title, shortSaid, Object.keys(shortBy), brokeDown],
);
await p.screenshot({ path: OUT + '/game-links-funds.png' }).catch(() => null);
if (short && shortBy.ok) {
  await p.mouse.click(...middle(shortBy.ok));
  await frame();
}
check(
  !(await message()) && !(await linked('road', ...brokeRun.edge)) && (await funds()) === brokeDown,
  'the tick puts it away; nothing is connected and nothing more is paid',
  [!!(await message()), await linked('road', ...brokeRun.edge), brokeDown, await funds()],
);
await p.evaluate((was) => {
  window.sc3k.city.funds = was;
}, kept);

check(!!shot, 'a picture of the question was taken');
check(!errs.length, 'no errors on the page', errs.slice(0, 5));
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
