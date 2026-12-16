// Polluted water in the browser, at Retina scale.  Farmsville is opened: the Query window gives
// a pump its 1,500 and no effect of water pollution.  The Building tool says of a pump what its
// place would make of it: nothing far from fresh water, a fifth two tiles off, all of it beside
// the pond.  A coal plant is put by the pumps and four months pass: the pumps give less and the
// window says why.  A water treatment plant is placed beside them, and two months on its Query
// window shows what it took.  Europolis is opened: one of its treatment plants answers with the
// game's rows, none of them grey.
// usage: python3 serve.py, then node tests/water-pollution.mjs [page] [output dir]
/* global setScene, showClock */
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
const open = async (name) => {
  await p.selectOption('#city', { label: name });
  await p.waitForFunction(
    (name) =>
      window.sc3k.name.includes(name) &&
      window.sc3k.sim &&
      window.sc3k.sim.city === window.sc3k.city,
    name,
    { timeout: 120000 },
  );
  await frame();
};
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
// puts a tile in the middle of the view
const goto = async (x, y) => {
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
const tip = () =>
  p.evaluate(() => {
    const el = document.getElementById('tip');
    return el.style.display === 'none' ? null : el.textContent;
  });
// the Query window's rows as [number of the label's text, value, grey]
const asked = () =>
  p.evaluate(() => {
    const texts = window.sc3k.assets.queryText;
    const idOf = (label) => [...texts].find(([, text]) => text === label);
    return {
      open: !document.getElementById('query').hidden,
      name: document.getElementById('qname').textContent,
      rows: [...document.querySelectorAll('#qrows tr')].map((row) => [
        (idOf(row.firstChild.textContent) || [0])[0],
        row.lastChild.textContent,
        row.lastChild.className,
      ]),
    };
  });
const word = (id) => p.evaluate((id) => window.sc3k.assets.queryText.get(id), id);
// chooses a building of the list by its kind
const choose = async (fam) => {
  const i = await p.evaluate(
    (fam) => window.sc3k.editor.catalogue().findIndex((item) => item.fam === fam),
    fam,
  );
  await p.click('button[data-tool=building]');
  await p.evaluate((i) => {
    const row = [...document.querySelectorAll('#plist .row')].find((r) => +r.dataset.i === i);
    row.scrollIntoView();
    row.click();
  }, i);
  await frame();
};

// ----- a pump with clean water -----
await open('Farmsville');
const pump = await p.evaluate(() => {
  const found = window.sc3k.city.buildings.find((building) => building.fam === 12810);
  return [found.x, found.y];
});
await goto(...pump);
await p.click('button[data-tool=query]');
await click(...pump);
let q = await asked();
let row = (id) => q.rows.find((r) => r[0] === id);
check(
  q.open && row(0x5e) && /1,500/.test(row(0x5e)[1]) && row(0x60)[1] === (await word(0x61)),
  'a pump over clean water gives 1,500, and the window says the water does nothing to it',
  q,
);

// ----- the Building tool on where a pump would stand -----
const spots = await p.evaluate(([px, py]) => {
  const { city, editor, sim } = window.sc3k;
  const item = editor.catalogue().find((entry) => entry.fam === 12810);
  const found = {};
  for (let r = 2; r < 40 && !(found[0] && found[1] && found[3]); r++) {
    for (let y = py - r; y <= py + r; y++) {
      for (let x = px - r; x <= px + r; x++) {
        if (editor.inside(x, y) && !editor.whyNotBuild(item, x, y)) {
          const by = sim.waterBy({ fam: 12810, x, y, w: 1, d: 1 });
          found[by] = found[by] || [x, y];
        }
      }
    }
  }
  return { ...found, funds: city.funds };
}, pump);
check(spots[0] && spots[1] && spots[3], 'Farmsville has places by, near and far from water', spots);
await choose(12810);
await goto(...spots[3]);
await hover(...spots[3]);
check(/no fresh water within two tiles/.test(await tip()), 'far from water: it would stand idle', [
  await tip(),
]);
await goto(...spots[1]);
await hover(...spots[1]);
check(/a fifth of its water/.test(await tip()), 'two tiles off: a fifth of its water', [
  await tip(),
]);
await goto(...spots[0]);
await hover(...spots[0]);
check(!/water/.test(await tip()), 'beside the water: nothing to say', [await tip()]);
await p.screenshot({ path: S + '/shots/water-pollution-pump-tool.png' });

// ----- a coal plant by the pumps, and four months -----
const coal = await p.evaluate(([px, py]) => {
  const s = window.sc3k;
  const { city, editor } = s;
  const item = editor.catalogue().find((entry) => entry.fam === 12111);
  const free = editor.free;
  editor.free = true;
  let put = null;
  for (let r = 2; r < 12 && !put; r++) {
    for (let y = py - r; y <= py + r && !put; y++) {
      for (let x = px - r; x <= px + r && !put; x++) {
        if (editor.inside(x, y) && editor.build(item, x, y) === null) {
          put = [x, y];
        }
      }
    }
  }
  editor.free = free;
  // the page draws what the test built behind its back
  s.scenes.clear();
  setScene();
  return put && { put, buildings: city.buildings.length };
}, pump);
check(coal, 'a coal plant stands by the pumps', coal);
// days of the simulation until the month has turned `count` times
const months = (count) =>
  p.evaluate((count) => {
    const s = window.sc3k;
    for (let turned = 0; turned < count;) {
      turned += s.sim.step().month ? 1 : 0;
    }
    s.scenes.clear();
    setScene();
    showClock();
  }, count);
await months(4);
await frame();
const fouled = await p.evaluate(([x, y]) => {
  const { city, sim } = window.sc3k;
  const building = city.buildings.find((each) => each.x === x && each.y === y);
  return { foul: sim.foulAt(x, y), gives: sim.output.get(building) };
}, pump);
await goto(...pump);
await p.click('button[data-tool=query]');
await click(...pump);
q = await asked();
row = (id) => q.rows.find((r) => r[0] === id);
check(
  fouled.foul > 2000 &&
    fouled.gives < 1300 &&
    row(0x5e)[1].includes(fouled.gives.toLocaleString('en-US')) &&
    row(0x60)[1] !== (await word(0x61)),
  'four months on the water under the pumps is foul, they give less and the window says why',
  [fouled, q],
);
await p.screenshot({ path: S + '/shots/water-pollution-pump.png' });

// ----- a treatment plant -----
const plant = await p.evaluate(([px, py]) => {
  const { editor } = window.sc3k;
  const item = editor.catalogue().find((entry) => entry.fam === 12820);
  for (let r = 2; r < 14; r++) {
    for (let y = py - r; y <= py + r; y++) {
      for (let x = px - r; x <= px + r; x++) {
        if (
          Math.max(Math.abs(x - px), Math.abs(y - py)) === r &&
          editor.inside(x, y) &&
          !editor.whyNotBuild(item, x, y)
        ) {
          return { at: [x, y], middle: [x + ((item.w - 1) >> 1), y + ((item.d - 1) >> 1)] };
        }
      }
    }
  }
  return null;
}, pump);
check(plant, 'there is room for a treatment plant by the pumps', plant);
await p.evaluate(() => {
  window.sc3k.city.funds = Math.max(window.sc3k.city.funds, 100000);
});
await choose(12820);
await goto(...plant.middle);
await click(...plant.middle);
const placed = await p.evaluate(
  ([x, y]) =>
    window.sc3k.city.buildings.some((each) => each.fam === 12820 && each.x === x && each.y === y),
  plant.at,
);
check(placed, 'a click places it', plant);
await months(2);
await frame();
await p.click('button[data-tool=query]');
await click(...plant.middle);
q = await asked();
row = (id) => q.rows.find((r) => r[0] === id);
const took = await p.evaluate(() => window.sc3k.sim.foul);
check(
  q.open &&
    took.cleaned === 1800000 &&
    /60,000/.test(row(0x180)[1]) &&
    /60,000/.test(row(0x5e)[1]) &&
    /60,000/.test(row(0x58)[1]) &&
    row(0x73)[1] === (await word(0x74)) &&
    !q.rows.some((r) => r[2] === 'gap'),
  'two months on it takes its 60,000 a day, and the Query window shows capacity and usage',
  [q, took],
);
await p.screenshot({ path: S + '/shots/water-pollution-plant.png' });

// ----- one of the game's own treatment plants -----
await open('Europolis');
const own = await p.evaluate(() => {
  const { city, sim } = window.sc3k;
  const found = city.buildings.find(
    (building) => building.fam === 12820 && sim.treatmentFigures(building).usage > 0,
  );
  return { at: [found.x, found.y], ...sim.treatmentFigures(found) };
});
await goto(...own.at);
await p.click('button[data-tool=query]');
await click(...own.at);
q = await asked();
row = (id) => q.rows.find((r) => r[0] === id);
check(
  q.open &&
    own.capacity === 60000 &&
    row(0x58)[1].includes(own.usage.toLocaleString('en-US')) &&
    !q.rows.some((r) => r[2] === 'gap'),
  "one of Europolis's treatment plants answers with what it took last month",
  [q, own],
);
await p.screenshot({ path: S + '/shots/water-pollution-europolis.png' });

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
