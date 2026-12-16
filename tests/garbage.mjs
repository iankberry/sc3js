// Garbage in the browser, at Retina scale.  Farmsville is opened: the budget window has a line on
// the garbage (what the town makes, what is buried, how full the landfill is) and rows for the
// deals with neighbours; the small map can show the garbage.  The Query tool on a heap gives the
// landfill's capacity and how full it is, in the game's words.  A few months on there are more
// heaps, and they are drawn.  With the landfill full, garbage is left in the streets, the line
// says so in red, and taking a neighbour's offer in the Neighbours window takes it away and puts
// its cost on the books.
// Frankfurt's incinerators and recycling centers answer the Query tool with figures, not gaps.
// usage: python3 serve.py, then node tests/garbage.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global clock, showClock */
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
const { b, p, errs } = await openBrowser({
  viewport: { width: 1496, height: 821 },
  deviceScaleFactor: 2,
});
// leaving a city with changes asks first
p.on('dialog', (dialog) => dialog.accept());
await p.goto('http://localhost:8765/' + page_ + '?game&still&invented');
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
const openCity = async (label) => {
  await p.selectOption('#city', { label });
  await p.waitForFunction(
    (name) =>
      window.sc3k.name.includes(name) &&
      window.sc3k.sim &&
      window.sc3k.sim.city === window.sc3k.city,
    label,
    { timeout: 120000 },
  );
  await frame();
};
const money = (text) => +text.replace(/[$,]/g, '').replace('−', '-');
const budget = () =>
  p.evaluate(() => {
    const out = { rows: {} };
    for (const tr of document.querySelectorAll('#budget tbody tr')) {
      out.rows[tr.children[0].textContent] = [
        tr.children[2].textContent,
        tr.children[3].textContent,
      ];
    }
    const line = document.getElementById('bgtrash');
    out.line = line.textContent;
    out.red = line.className === 'neg';
    return out;
  });
// bring a tile to the middle, clear of the toolbar
const show = async (x, y) => {
  await p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const c = document.getElementById('view');
      const q = s.scene.tileToScreen(x, y);
      s.cam.x = Math.round(q[0] - c.width / 2);
      s.cam.y = Math.round(q[1] - c.height / 2 - 60);
      s.dirty = true;
    },
    [x, y],
  );
  await frame();
};
const clickTile = async (x, y) => {
  const [ax, ay] = await p.evaluate(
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
  await p.mouse.move(ax, ay);
  await frame();
  await p.mouse.down();
  await p.mouse.up();
  await frame();
};
const queryRows = () =>
  p.evaluate(() =>
    document.getElementById('query').hidden
      ? null
      : [...document.querySelectorAll('#qrows tr')].map((tr) => ({
          label: tr.children[0].textContent,
          value: tr.children[1].textContent,
          cls: tr.children[1].className,
        })),
  );
const T = (id) => p.evaluate((id) => window.sc3k.assets.queryText.get(id), id);
// one of the game's texts with a figure in it ("%s" stands for the figure, "%%" for a percent sign)
const filled = async (id, figure) => (await T(id)).replace('%s', figure).replace('%%', '%');
// whether a value is that text with some whole number in it
const figureIn = async (id, value) => {
  const [before, after] = (await T(id)).replace('%%', '%').split('%s');
  return (
    typeof value === 'string' &&
    value.startsWith(before) &&
    value.endsWith(after) &&
    /^[\d,]+$/.test(value.slice(before.length, value.length - after.length))
  );
};
// runs the clock to the first of a month, so many times
const months = (count) =>
  p.evaluate((count) => {
    const sim = window.sc3k.sim;
    for (let m = 0; m < count; m++) {
      let n = 0;
      while (n < 40 && !sim.step().month) {
        n++;
      }
    }
    clock.stale = true;
    window.sc3k.dirty = true;
    showClock();
  }, count);
const heaps = () =>
  p.evaluate(() => window.sc3k.city.buildings.filter((bld) => bld.fam === 12850).length);

// ----- Farmsville: a landfill -----
await openCity('Farmsville');
await p.click('#tab-city');
await p.click('#budgetbtn');
await frame();
let w = await budget();
check(
  /^Garbage: 3,\d\d\d tons a month, 3,\d\d\d tons buried {2}· {2}landfill 20% full of 196,602 tons$/.test(
    w.line,
  ) && !w.red,
  'the budget window says what Farmsville makes and how full its landfill is',
  w.line,
);
check(
  'Neighbour deals, income' in w.rows && money(w.rows['Neighbour deals, costs'][1]) === 0,
  'the books have rows for the deals, empty so far',
  w.rows,
);
await p.selectOption('#mapkind', 'garbage');
await frame();
const dots = await p.evaluate(() => {
  const canvas = document.getElementById('minimap');
  const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let bright = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i] > 150 && px[i + 1] > 120) {
      bright++;
    }
  }
  return { hidden: canvas.hidden, bright };
});
check(
  !dots.hidden && dots.bright >= 20 && dots.bright < 400,
  'the small map shows the landfill',
  dots,
);
await p.screenshot({ path: S + '/shots/garbage-budget.png' });

// the Query tool on a heap
const heap = await p.evaluate(() => {
  const found = window.sc3k.city.buildings.find((bld) => bld.fam === 12850);
  return [found.x, found.y];
});
const heapsBefore = await heaps();
await p.click('#tab-city');
await p.click('#budgetbtn');
await show(heap[0], heap[1]);
await p.keyboard.press('0');
await clickTile(heap[0], heap[1]);
let rows = await queryRows();
check(
  rows &&
    rows[1].value === (await filled(0x10d, '196,602')) &&
    rows[2].value === (await filled(0x10f, '20')) &&
    rows.every((r) => r.cls !== 'gap'),
  "the Query window gives the landfill's capacity and how full it is",
  rows,
);
check(
  rows && rows[1].label === (await T(0x10c)) && rows[2].label === (await T(0x10e)),
  "in the game's words",
  rows,
);
await p.screenshot({ path: S + '/shots/garbage-query-heap.png' });

// a few months on: more heaps, and they are drawn
await months(4);
await frame();
const heapsAfter = await heaps();
check(heapsAfter > heapsBefore, 'four months on the landfill has more heaps', [
  heapsBefore,
  heapsAfter,
]);
const drawn = await p.evaluate(() => {
  const s = window.sc3k;
  const all = s.city.buildings.filter((bld) => bld.fam === 12850);
  return all.filter((bld) => s.editor.buildingAt(bld.x, bld.y) === bld).length === all.length;
});
check(drawn, 'every heap stands on its own tile');
await show(heap[0], heap[1]);
await p.screenshot({ path: S + '/shots/garbage-landfill.png' });

// ----- no room: the landfill is full -----
await p.evaluate(() => {
  const s = window.sc3k;
  const N = s.city.N;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (s.city.zoneAt(x, y) === 17) {
        if (s.sim.heldAt(x, y)) {
          s.city.setGarbageWord(x, y, 0xffff);
        } else {
          s.city.setGarbageWord(x, y, 0);
          s.city.setZone(x, y, 0);
        }
      }
    }
  }
  s.editor.changes++;
  // the landfill read again from its tiles (garbage-pass.js)
  s.sim.landfillReread();
});
await months(2);
await p.click('#tab-city');
await p.click('#budgetbtn');
await frame();
w = await budget();
const lying = await p.evaluate(() => ({ ...window.sc3k.sim.trash }));
check(
  lying.lying > 0 &&
    w.red &&
    /tons found no room/.test(w.line) &&
    /landfill 100% full/.test(w.line) &&
    /lying in the streets on \d+ tiles$/.test(w.line),
  'with the landfill full the line says, in red, that garbage lies in the streets',
  [w.line, lying],
);
await p.screenshot({ path: S + '/shots/garbage-no-room.png' });

// the export deal: a neighbour has offered by itself; the Neighbours window takes the offer
const dealsShown = () =>
  p.evaluate(() =>
    [...document.querySelectorAll('#nbdeals tr')].map((tr) => ({
      text: tr.children[0].textContent,
      buttons: [...tr.querySelectorAll('button')].map((button) => button.textContent),
    })),
  );
const offered = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  const offer = sim.offerOf(4);
  return offer ? { ...offer } : null;
});
check(
  offered && offered.rate >= 5 && offered.rate <= 10,
  'with garbage in the streets a neighbour has offered to take it',
  offered,
);
await p.click('#tab-city');
await p.click('#nbbtn');
await frame();
let shown = await dealsShown();
check(
  shown.some(
    (row) =>
      /^Send garbage to \S.* \(on offer\)/.test(row.text) &&
      /at \$\d+ for 100 tons; never less than \$\d+ a month/.test(row.text) &&
      row.buttons.join() === 'Accept,Refuse',
  ),
  'the Neighbours window shows the offer with its terms',
  shown,
);
await p.screenshot({ path: S + '/shots/garbage-offer.png' });
await p.click('#nbdeals button[data-do="accept"][data-kind="4"]');
await frame();
const made = await p.evaluate(() => {
  const deal = window.sc3k.sim.dealOf(4);
  return deal ? { ...deal } : null;
});
check(made && made.rate === offered.rate && made.months === 0, 'accepting it makes the deal', made);
// a month on: its cost is on the books (read before the year can turn)
await months(1);
await frame();
w = await budget();
shown = await dealsShown();
check(
  money(w.rows['Neighbour deals, costs'][0]) <= -20 &&
    money(w.rows['Neighbour deals, costs'][1]) < money(w.rows['Neighbour deals, costs'][0]) &&
    shown.some((row) => /^Send garbage to/.test(row.text) && /to end it before 60/.test(row.text)),
  'its cost is on the books, and the window says what ending it costs',
  [w.rows, shown],
);
// and another: what lies in the streets is picked up when its square has its turn, once in
// thirty days, so by the end of the next month the streets are clear
await months(1);
await frame();
w = await budget();
const sent = await p.evaluate(() => ({ ...window.sc3k.sim.trash }));
check(
  sent.exported > 0 && sent.lying === 0 && !w.red && /sent to a neighbour/.test(w.line),
  'two months on the neighbour has taken what lay in the streets',
  [w.line, sent],
);
const fundsBefore = await p.evaluate(() => window.sc3k.city.funds);
await p.click('#nbdeals button[data-do="cancel"][data-kind="4"]');
await frame();
const fundsAfter = await p.evaluate(() => window.sc3k.city.funds);
check(fundsAfter === fundsBefore - made.penalty, 'ending it costs the penalty', [
  fundsBefore,
  fundsAfter,
  made,
]);
await p.click('#tab-city');
await p.click('#nbbtn');
await p.click('#tab-city');
await p.click('#budgetbtn');

// ----- Frankfurt: incinerators and recycling centers -----
await openCity('Frankfurt, Germany');
const spots = await p.evaluate(() => {
  const s = window.sc3k;
  const one = (fam) => {
    const found = s.city.buildings.find((bld) => bld.fam === fam && s.sim.burnerRoom(bld) > 0);
    return found && [found.x, found.y];
  };
  const centre = s.city.buildings.find((bld) => bld.fam === 12851);
  return { incinerator: one(12852), centre: [centre.x, centre.y] };
});
await p.keyboard.press('0');
await show(spots.incinerator[0], spots.incinerator[1]);
await clickTile(spots.incinerator[0], spots.incinerator[1]);
rows = await queryRows();
const value = async (id) => {
  const label = await T(id);
  const row = rows && rows.find((r) => r.label === label);
  return row ? row.value : null;
};
check(
  rows &&
    rows.every((r) => r.cls !== 'gap') &&
    (await value(0x1ab)) === (await filled(0x77, '4,500')) &&
    (await figureIn(0x77, await value(0x76))) &&
    (await figureIn(0x77, await value(0x58))),
  "an incinerator's capacity and usage are figures, in tons a month",
  rows,
);
await p.screenshot({ path: S + '/shots/garbage-query-incinerator.png' });
await show(spots.centre[0], spots.centre[1]);
await clickTile(spots.centre[0], spots.centre[1]);
rows = await queryRows();
check(
  rows &&
    rows.every((r) => r.cls !== 'gap') &&
    (await value(0x1ae)) === (await T(0x1b0)) &&
    (await figureIn(0x1b2, await value(0x1b1))),
  "a recycling center says the city's centers are not enough, and counts its milk containers",
  rows,
);
await p.screenshot({ path: S + '/shots/garbage-query-recycling.png' });

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
