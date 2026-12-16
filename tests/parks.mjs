// The parks in the browser, at Retina scale.  Farmsville is opened: the page shows the city's aura
// in the corner of the view.  The Building list opens with the game's Parks menu, eight parks
// with their prices.  A big park is placed with the pointer for its price, a small one over
// trees for its price and the clearing; a marina is refused on land and placed on open water,
// where it is drawn; the Query window answers for the park and the marina with the game's rows,
// none of them grey.
// usage: python3 serve.py, then node tests/parks.mjs [page] [output dir]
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
const info = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const tip = document.getElementById('tip');
    return {
      funds: s.city.funds,
      buildings: s.city.buildings.length,
      aura: document.getElementById('aura').textContent,
      cityAura: s.sim.cityAura(),
      tip: tip.style.display === 'none' ? null : tip.textContent,
      tipClass: tip.className,
      heading: (document.querySelector('#plist .grp') || {}).textContent,
      menu: (() => {
        // the rows under the first heading
        const rows = [];
        for (const row of [...document.getElementById('plist').children].slice(1)) {
          if (row.className === 'grp') {
            break;
          }
          rows.push(row.lastChild.textContent);
        }
        return rows;
      })(),
      status: document.getElementById('status').textContent,
    };
  });
// the Query window's rows as [number of the label's text, value, grey]
const asked = () =>
  p.evaluate(() => {
    const texts = window.sc3k.assets.queryText;
    const idOf = (label) => [...texts].find(([, text]) => text === label);
    return {
      open: !document.getElementById('query').hidden,
      name: document.getElementById('qname').textContent,
      note: !document.getElementById('qnote').hidden,
      rows: [...document.querySelectorAll('#qrows tr')].map((row) => [
        (idOf(row.firstChild.textContent) || [0])[0],
        row.lastChild.textContent,
        row.lastChild.className,
      ]),
    };
  });

let i = await info();
check(
  /^Aura -?\d+$/.test(i.aura) && i.aura === 'Aura ' + i.cityAura,
  "the page shows the city's aura in the corner of the view",
  [i.aura, i.cityAura],
);
const aura0 = i.cityAura;

// ----- the Parks menu -----
await p.click('button[data-tool=building]');
await frame();
i = await info();
check(
  i.heading === 'Parks menu' && i.menu.length === 8,
  "the Building list opens with the game's Parks menu, eight parks",
  [i.heading, i.menu],
);
check(
  /^1 x 1 +\$100$/.test(i.menu[0]) &&
    /^3 x 3 +\$1,000$/.test(i.menu[1]) &&
    /^3 x 3 +\$3,000$/.test(i.menu[5]) &&
    /^4 x 4 +\$5,000$/.test(i.menu[6]) &&
    /^4 x 4 +\$2,500$/.test(i.menu[7]),
  'each with its size and its price',
  i.menu,
);
// chooses the nth park of the menu
const choose = (n) => p.click('#plist .row >> nth=' + n);
// room for a big park near the homes with no trees on it, room for a small park beside it, and
// open water for a marina
const spots = await p.evaluate(() => {
  const { city, editor } = window.sc3k;
  const N = city.N;
  const menu = editor.parkMenu();
  const homes = city.buildings.filter((b) => b.fam >= 3000 && b.fam < 5000);
  const cx = Math.round(homes.reduce((s, b) => s + b.x, 0) / homes.length);
  const cy = Math.round(homes.reduce((s, b) => s + b.y, 0) / homes.length);
  const bare = (item, x, y) =>
    !editor.whyNotBuild(item, x, y) &&
    editor.footprint(item, x, y).every(([tx, ty]) => !city.floraAt(tx, ty));
  let land = null;
  for (let r = 0; r < 60 && !land; r++) {
    for (let y = cy - r; y <= cy + r && !land; y++) {
      for (let x = cx - r; x <= cx + r && !land; x++) {
        // a big park, and a small park four tiles along
        if (editor.inside(x, y) && bare(menu[1], x, y) && bare(menu[0], x + 5, y + 1)) {
          land = [x, y];
        }
      }
    }
  }
  let water = null;
  for (let y = 1; y < N - 4 && !water; y++) {
    for (let x = 1; x < N - 4 && !water; x++) {
      if (!editor.whyNotBuild(menu[5], x, y)) {
        water = [x, y];
      }
    }
  }
  return { land, water, level: water && city.waterAt(water[0], water[1]) };
});
check(spots.land && spots.water, 'Farmsville has room for a park and water for a marina', spots);
const [X, Y] = spots.land;
await goto(X + 2, Y + 2);

// a big park, placed by its middle tile
await choose(1);
await hover(X + 1, Y + 1);
i = await info();
check(i.tipClass === 'tag' && /\$1,000$/.test(i.tip), 'a big park is offered at $1,000', i.tip);
await p.screenshot({ path: S + '/shots/parks-offer.png' });
const funds0 = i.funds;
const count0 = i.buildings;
await click(X + 1, Y + 1);
i = await info();
check(
  i.buildings === count0 + 1 && i.funds === funds0 - 1000,
  'a click places it and takes its price',
  [i.buildings - count0, funds0 - i.funds, i.status],
);
check(i.aura === 'Aura ' + i.cityAura && i.cityAura >= aura0, 'the aura on the page follows', [
  i.aura,
  i.cityAura,
  aura0,
]);

// a small park over trees: the trees are cleared at the bulldozer's price
await p.evaluate(([x, y]) => window.sc3k.editor.plant([[x, y]]), [X + 5, Y + 1]);
await choose(0);
await hover(X + 5, Y + 1);
i = await info();
check(/\$105$/.test(i.tip), 'a small park over trees is offered at $105', i.tip);
const funds1 = i.funds;
await click(X + 5, Y + 1);
i = await info();
check(
  i.buildings === count0 + 2 && i.funds === funds1 - 105,
  'and costs its price and the clearing',
  [i.buildings - count0, funds1 - i.funds],
);

// a marina: not on land
await choose(5);
const dry = await p.evaluate(
  ([x, y]) => {
    const { editor } = window.sc3k;
    const marinaItem = editor.parkMenu()[5];
    for (let r = 4; r < 30; r++) {
      for (let j = y - r; j <= y + r; j++) {
        for (let k = x - r; k <= x + r; k++) {
          // where a marina's footprint is free and dry
          if (editor.inside(k, j) && !editor.whyNotBuild({ ...marinaItem, fam: 14312 }, k, j)) {
            return [k + 1, j + 1];
          }
        }
      }
    }
    return null;
  },
  [X, Y],
);
await hover(...dry);
i = await info();
check(i.tipClass === 'no' && /open water/.test(i.tip), 'a marina is refused on land', i.tip);
await p.screenshot({ path: S + '/shots/parks-land.png' });

// on open water it is placed, at the water's height, and drawn
const [WX, WY] = spots.water;
await goto(WX + 1, WY + 1);
await p.mouse.move(5, 400);
await frame();
const clip = { x: 548, y: 270, width: 400, height: 400 };
const waterBefore = await p.screenshot({ clip });
await hover(WX + 1, WY + 1);
i = await info();
check(
  i.tipClass === 'tag' && /\$3,000$/.test(i.tip),
  'on open water it is offered at $3,000',
  i.tip,
);
const funds2 = i.funds;
await click(WX + 1, WY + 1);
await p.click('button[data-tool=look]');
await p.mouse.move(5, 400);
await frame();
await frame();
const marina = await p.evaluate(
  ([x, y]) => {
    const building = window.sc3k.editor.buildingAt(x, y);
    return building && { fam: building.fam, x: building.x, y: building.y, z: building.z };
  },
  [WX + 1, WY + 1],
);
i = await info();
check(
  marina &&
    marina.fam === 14430 &&
    marina.x === WX &&
    marina.y === WY &&
    marina.z === spots.level &&
    i.funds === funds2 - 3000,
  "a click places it on the water, at the water's height",
  [marina, spots, funds2 - i.funds],
);
const waterAfter = await p.screenshot({ clip });
await p.screenshot({ path: S + '/shots/parks-marina.png' });
check(!waterBefore.equals(waterAfter), 'and it is drawn there', waterAfter.length);

// ----- the Query window -----
await p.click('button[data-tool=query]');
await click(WX + 1, WY + 1);
let q = await asked();
let row = (id) => q.rows.find((r) => r[0] === id);
check(
  q.open &&
    !q.note &&
    row(0xf4) &&
    /^[\d,]+$/.test(row(0xf4)[1]) &&
    !q.rows.some((r) => r[2] === 'gap'),
  'the Query window gives the marina its boats berthed',
  q,
);
await p.screenshot({ path: S + '/shots/parks-query-marina.png' });
await goto(X + 2, Y + 2);
await click(X + 1, Y + 1);
q = await asked();
row = (id) => q.rows.find((r) => r[0] === id);
const acres = await p.evaluate(() => window.sc3k.sim.parkAcres());
check(
  q.open &&
    !q.note &&
    row(0xea) &&
    +row(0xea)[1].replace(/,/g, '') === acres &&
    acres >= 10 &&
    row(0xec) &&
    /^[\d,]+$/.test(row(0xec)[1]),
  "and the park the city's park land and its benches in use",
  [q, acres],
);
await p.screenshot({ path: S + '/shots/parks-query-park.png' });

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
