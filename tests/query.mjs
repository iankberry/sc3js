// The Query tool in the browser, at Retina scale with part-pixel pointer positions.  In Berlin key
// 0 takes the tool out; a click on a pumping station opens the window with the game's own name and
// rows for it (age, elevation, power, the three capacities); a click half way up the picture of the
// city's tallest building asks about that building and not the land behind it, and with the window
// open and the pointer off the city the building is drawn plain, as the game draws it (no line
// round its lot, no tint); water, bare ground and a road give their own rows, the road's "Traffic"
// in one of the game's five words; in the underground view a pipe answers.  The pointer names what it
// is over, and tints a building's whole picture teal as the game does:
// every pixel that changes under the pointer belongs to that building's picture where nothing
// stands in front of it, and none of the tiles round it change.  Trees answer with their own name
// and picture, and a click on a treetop asks about that tree.  The window follows the clock, falls
// back to the ground when its building is bulldozed, and Esc closes first the window and then the
// tool.  The window's words are compared with the game's text file by number, so none of them are
// written here.
// usage: python3 serve.py, then node tests/query.mjs [page] [output dir]
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
// The page is opened with ?still, movement off: this test looks at still pictures.
const { b, p, errs } = await openBrowser({
  viewport: { width: 1496, height: 821 },
  deviceScaleFactor: 2,
});
await p.goto('http://localhost:8765/' + page_ + '?game&still&invented');
await p.waitForFunction(
  () => window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim,
  null,
  { timeout: 120000 },
);
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const text = (id) =>
  p.evaluate((id) => {
    const e = document.getElementById(id);
    return e.hidden || getComputedStyle(e).display === 'none' ? null : e.textContent;
  }, id);
const at = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y);
      const b = document.getElementById('view').getBoundingClientRect();
      return [
        (q[0][0] + q[2][0]) / 2 - s.cam.x + b.left + 0.25,
        (q[0][1] + q[2][1]) / 2 - s.cam.y + b.top + 0.25,
      ];
    },
    [x, y],
  );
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
const T = (id) => p.evaluate((id) => window.sc3k.assets.queryText.get(id), id);
const win = () =>
  p.evaluate(() => {
    const el = document.getElementById('query');
    if (el.hidden) {
      return null;
    }
    return {
      title: document.getElementById('qtitle').textContent,
      name: document.getElementById('qname').textContent,
      status: document.getElementById('qstatus').textContent,
      picture: !document.getElementById('qpic').hidden,
      rows: [...document.querySelectorAll('#qrows tr')].map((tr) => ({
        label: tr.children[0].textContent,
        value: tr.children[1].textContent,
        cls: tr.children[1].className,
      })),
      note: !document.getElementById('qnote').hidden,
      tiles: window.sc3k.query.tiles.length,
    };
  });
const find = (what) =>
  p.evaluate((what) => {
    // a tile of each kind of thing, away from the map's edge
    const s = window.sc3k;
    const city = s.city;
    const editor = s.editor;
    const N = city.N;
    const mid = (v) => v > 12 && v < N - 12;
    if (what === 'pump') {
      const b = city.buildings.find(
        (building) =>
          building.fam === 12810 &&
          mid(building.x) &&
          mid(building.y) &&
          s.sim.output.get(building) > 0,
      );
      return b && [b.x, b.y];
    }
    for (let y = 13; y < N - 13; y++) {
      for (let x = 13; x < N - 13; x++) {
        const bld = editor.buildingAt(x, y);
        const piece = editor.pieceAt(x, y);
        const wet = editor.wet(x, y);
        if (what === 'water' && wet && !bld && !piece) {
          return [x, y];
        }
        if (
          what === 'trees' &&
          city.floraAt(x, y) &&
          !bld &&
          !piece &&
          !wet &&
          !editor.buildingAt(x - 1, y - 1) &&
          !editor.buildingAt(x - 2, y - 2) &&
          !editor.buildingAt(x - 3, y - 3)
        ) {
          return [x, y];
        }
        if (
          what === 'land' &&
          !wet &&
          !bld &&
          !piece &&
          !city.zoneAt(x, y) &&
          !city.floraAt(x, y) &&
          !editor.buildingAt(x - 1, y - 1) &&
          !editor.buildingAt(x - 2, y - 2)
        ) {
          return [x, y];
        }
        if (what === 'road' && piece && !bld && !wet) {
          const o = s.assets.occupant(0xa317745f, piece.id);
          const f = o && o.get(0x65);
          if (
            f &&
            f[0] === 16000 &&
            !editor.buildingAt(x - 1, y - 1) &&
            !editor.buildingAt(x - 2, y - 2)
          ) {
            return [x, y];
          }
        }
        if (what === 'pipe' && editor.pipeAt(x, y) && !editor.waterNode(x, y)) {
          const o = s.assets.occupant(0xa317745f, editor.pipeAt(x, y).id);
          const f = o && o.get(0x65);
          if (f && f[0] === 17300) {
            return [x, y];
          }
        }
      }
    }
    return null;
  }, what);
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const label = (w, id, words) => {
  const r = w && w.rows.find((r) => r.label === words[id]);
  return r || null;
};

await p.selectOption('#city', { label: 'Berlin, Germany' });
await p.waitForFunction(
  () =>
    /Berlin/.test(window.sc3k.name) && window.sc3k.sim && window.sc3k.sim.city === window.sc3k.city,
);
await frame();
const words = {};
for (const id of [
  0x01, 0x02, 0x04, 0x07, 0x08, 0x0e, 0x1b, 0x3c, 0x58, 0x5e, 0xc1, 0xc2, 0xc3, 0x17f, 0x180, 0x1b5,
  0x60,
]) {
  words[id] = await T(id);
}
const trafficWords = [];
for (const id of [0x3d, 0x3e, 0x3f, 0x40, 0x41]) {
  trafficWords.push(await T(id));
}
const crimeWords = [];
for (const id of [0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x21]) {
  crimeWords.push(await T(id));
}
check(Object.values(words).every(Boolean), "the game's Query texts were read", words);
await p.evaluate(() => {
  for (let i = 0; i < 2; i++) {
    document.getElementById('zin').click();
  }
});
await frame(); // zoom 5 of 5: the game's own size
await p.keyboard.press('0');
check(
  await p.evaluate(
    () => window.sc3k.tool === 'query' && document.getElementById('view').classList.contains('ask'),
  ),
  'key 0 takes out the Query tool',
);

// a pumping station
const pump = await find('pump');
await show(pump[0], pump[1]);
await hover(pump[0], pump[1]);
const tip = await text('tip');
await click(pump[0], pump[1]);
let w = await win();
const pumpName = await p.evaluate(([x, y]) => {
  const s = window.sc3k;
  const b = s.editor.buildingAt(x, y);
  return s.assets.occupant(0x57e, b.id).get(0x64)[0];
}, pump);
check(
  w && w.title === words[0x01] && w.name === pumpName && w.picture,
  'a click on a pumping station opens the window with its name and picture',
  w,
);
check(tip && tip.startsWith(pumpName), 'the pointer names it before the click', tip);
check(
  w &&
    label(w, 0x1b5, words) &&
    label(w, 0x02, words) &&
    label(w, 0x04, words) &&
    label(w, 0x180, words) &&
    label(w, 0x5e, words) &&
    label(w, 0x58, words) &&
    label(w, 0x60, words) &&
    w.rows.length === 7,
  "it has the game's seven rows for a pump",
  w && w.rows.map((r) => r.label),
);
// the unit ends in a cubed sign
const num = (r) => +r.value.replace(/[^0-9]/g, '').replace(/3$/, '');
check(
  w &&
    num(label(w, 0x180, words)) === 1500 &&
    num(label(w, 0x5e, words)) > 0 &&
    num(label(w, 0x5e, words)) <= 1500 &&
    num(label(w, 0x58, words)) <= num(label(w, 0x5e, words)),
  'what it can give, gives now and has in use run down in that order',
  w && w.rows,
);
await p.screenshot({ path: S + '/shots/query-pump.png' });

// the tallest building in view, clicked high up on its picture
const tower = await p.evaluate(() => {
  const s = window.sc3k;
  const N = s.city.N;
  let best = null;
  let top = 0; // the building with the tallest picture
  for (const building of s.city.buildings) {
    if (
      building.fam >= 10000 ||
      (building.st & 255) !== 1 ||
      building.x < 20 ||
      building.y < 20 ||
      building.x > N - 20 ||
      building.y > N - 20
    ) {
      continue;
    }
    const o = s.assets.occupant(0x57e, building.id);
    const k = o && o.get(0x67);
    const table = k && s.assets.spriteTable(k[0]);
    const e = table && (table.entries[8] || table.entries[0]);
    const sprite = e && s.assets.sprite(e.sprite);
    if (sprite && sprite.h > top) {
      top = sprite.h;
      best = building;
    }
  }
  if (!best) {
    return null;
  }
  const c = document.getElementById('view');
  const q = s.scene.tileToScreen(best.x, best.y);
  s.cam.x = Math.round(q[0] - c.width / 2 - 150);
  s.cam.y = Math.round(q[1] - c.height * 0.97);
  s.dirty = true;
  return [best.x, best.y];
});
await frame();
const tall = await p.evaluate(([bx, by]) => {
  const s = window.sc3k;
  const c = document.getElementById('view');
  const box = c.getBoundingClientRect();
  const b = s.editor.buildingAt(bx, by);
  const best = s.visible.find((v) => v.item.ref === b);
  if (!best) {
    return null;
  }
  const sprite = s.assets.sprite(best.item.picture);
  const sy = Math.floor(sprite.h * 0.5);
  let sx = -1;
  for (let x = 0; x < sprite.w; x++) {
    if (sprite.px[sy * sprite.w + x] >>> 24) {
      sx = x + 2;
      break;
    }
  }
  return {
    px: best.r.x + ((sx + 0.5) * best.r.w) / sprite.w - s.cam.x + box.left,
    py: best.r.y + ((sy + 0.5) * best.r.h) / sprite.h - s.cam.y + box.top,
    bar: document.getElementById('bar').getBoundingClientRect().bottom,
    name: s.assets.occupant(0x57e, b.id).get(0x64)[0],
    tiles: (b.w || 1) * (b.d || 1),
    h: best.r.h,
    under: s.scene.pickTile(
      best.r.x + ((sx + 0.5) * best.r.w) / sprite.w,
      best.r.y + ((sy + 0.5) * best.r.h) / sprite.h,
    ),
    at: [b.x, b.y],
  };
}, tower);
check(
  tall &&
    tall.h > 150 &&
    tall.py > tall.bar + 5 &&
    (!tall.under || tall.under[0] !== tall.at[0] || tall.under[1] !== tall.at[1]),
  'the tallest building is in view, its top over other tiles',
  tall,
);
// the mark on what the pointer is over: the building's own picture, tinted, and nothing else
const grab = () =>
  p.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const c = document.getElementById('view');
    window.__shot = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  });
const marked = (isIt) =>
  p.evaluate(async (isIt) => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const s = window.sc3k;
    const c = document.getElementById('view');
    const now = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const was = window.__shot;
    const W = c.width;
    const H = c.height;
    const vis = s.visible;
    const hit = new Function('v', 's', 'return ' + isIt);
    const i = vis.findIndex((v) => hit(v, s));
    if (i < 0) {
      return { none: true };
    }
    const r = vis[i].r;
    const near = [];
    for (let j = i; j < vis.length; j++) {
      const q = vis[j].r;
      if (q.x < r.x + r.w && q.y < r.y + r.h && q.x + q.w > r.x && q.y + q.h > r.y) {
        near.push([vis[j], s.assets.sprite(vis[j].item.picture)]);
      }
    }
    const top = (px, py) => {
      for (let j = near.length - 1; j >= 0; j--) {
        const [v, sprite] = near[j];
        const q = v.r;
        if (!sprite || px < q.x || py < q.y || px >= q.x + q.w || py >= q.y + q.h) {
          continue;
        }
        if (
          sprite.px[
            Math.min(sprite.h - 1, Math.floor(((py - q.y) * sprite.h) / q.h)) * sprite.w +
              Math.min(sprite.w - 1, Math.floor(((px - q.x) * sprite.w) / q.w))
          ] >>> 24
        ) {
          return j;
        }
      }
      return -1;
    };
    let own = 0;
    let tinted = 0;
    let stray = 0;
    let outside = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4;
        const changed = now[o] !== was[o] || now[o + 1] !== was[o + 1] || now[o + 2] !== was[o + 2];
        const px = x + s.cam.x;
        const py = y + s.cam.y;
        const inside = px >= r.x && py >= r.y && px < r.x + r.w && py < r.y + r.h;
        if (!inside) {
          if (changed) {
            outside++;
          }
          continue;
        }
        const mine = top(px, py) === 0;
        if (mine) {
          own++;
          if (changed) {
            tinted++;
          }
        } else if (changed) {
          stray++;
        }
      }
    }
    return { own, tinted, stray, outside, mark: !!(s.preview && s.preview.mark) };
  }, isIt);
if (tall) {
  await p.keyboard.press('1');
  await p.mouse.move(700, 500);
  await grab();
  await p.keyboard.press('0');
  await p.mouse.move(tall.px + 0.25, tall.py + 0.25);
  const m = await marked(
    'v.item.ref === s.editor.buildingAt(' + tall.at[0] + ', ' + tall.at[1] + ')',
  );
  check(
    m.mark && m.own > 5000 && m.tinted > m.own * 0.97 && m.stray === 0 && m.outside === 0,
    'the pointer tints the whole picture of the building it is over and nothing else',
    m,
  );
  await p.screenshot({ path: S + '/shots/query-hover.png' });
  await p.mouse.down();
  await p.mouse.up();
  await frame();
  w = await win();
  check(
    w && w.name === tall.name && w.tiles === tall.tiles,
    "a click high on a tall building's picture asks about that building",
    [w && w.name, w && w.tiles, tall],
  );
  check(
    w &&
      label(w, 0x08, words) &&
      label(w, 0x0e, words) &&
      label(w, 0x1b, words) &&
      label(w, 0x1b, words).cls !== 'gap' &&
      crimeWords.includes(label(w, 0x1b, words).value) &&
      !w.note,
    "it has land value and zone, and one of the game's words for its crime",
    w && w.rows,
  );
  // the game marks nothing while the window is open: with the pointer on the window, off the
  // city, the picture is the one taken before the tool came out
  const box = await p.evaluate(() => {
    const r = document.getElementById('query').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  });
  await p.mouse.move(box[0] + 0.25, box[1] + 0.25);
  const plain = await p.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const c = document.getElementById('view');
    const now = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const was = window.__shot;
    let changed = 0;
    for (let o = 0; o < now.length; o += 4) {
      if (now[o] !== was[o] || now[o + 1] !== was[o + 1] || now[o + 2] !== was[o + 2]) {
        changed++;
      }
    }
    return { changed, open: !document.getElementById('query').hidden };
  });
  check(
    plain.open && plain.changed === 0,
    'with its window open the building is drawn plain, no line round its lot',
    plain,
  );
  await p.screenshot({ path: S + '/shots/query-building.png' });
}

// water, bare ground, a road
const water = await find('water');
await show(water[0], water[1]);
await click(water[0], water[1]);
w = await win();
// Berlin has the sea's salt water and fresh lakes: the name is the salt bit's
const salty = await p.evaluate(([x, y]) => window.sc3k.sim.saltAt(x, y), water);
check(
  w &&
    w.name === words[salty ? 0xc3 : 0xc2] &&
    w.rows[0].label === words[0x17f] &&
    w.rows.length === 3 &&
    !w.picture,
  'water gives its depth and the two kinds of pollution',
  w,
);
const land = await find('land');
await show(land[0], land[1]);
await click(land[0], land[1]);
w = await win();
check(
  w &&
    w.name === words[0xc1] &&
    w.rows.length === 9 &&
    w.rows[0].label === words[0x02] &&
    label(w, 0x04, words) &&
    label(w, 0x07, words),
  "bare ground gives the game's nine rows",
  w,
);
const road = await find('road');
await show(road[0], road[1]);
await click(road[0], road[1]);
w = await win();
check(
  w &&
    w.rows.length === 2 &&
    w.rows[0].label === words[0x02] &&
    w.rows[1].label === words[0x3c] &&
    w.rows[1].cls !== 'gap' &&
    trafficWords.includes(w.rows[1].value),
  "a road gives its elevation and its traffic, in one of the game's words",
  w,
);

// trees: their own name and picture, the ground's rows; the picture is what the pointer marks, and
// a click on a treetop asks about that tree
const trees = await find('trees');
await show(trees[0], trees[1]);
await p.keyboard.press('Escape');
await p.keyboard.press('1');
await p.mouse.move(700, 500);
await grab();
await p.keyboard.press('0');
const top = await p.evaluate(([x, y]) => {
  const s = window.sc3k;
  const box = document.getElementById('view').getBoundingClientRect();
  const v = s.visible.find((v) => v.item.at && v.item.at[0] === x && v.item.at[1] === y);
  const sprite = v && s.assets.sprite(v.item.picture);
  if (!sprite) {
    return null;
  }
  for (let sy = 1; sy < sprite.h; sy++) {
    for (let sx = 0; sx < sprite.w; sx++) {
      if (sprite.px[sy * sprite.w + sx] >>> 24 && sprite.px[(sy + 1) * sprite.w + sx] >>> 24) {
        return {
          px: v.r.x + ((sx + 0.5) * v.r.w) / sprite.w - s.cam.x + box.left,
          py: v.r.y + ((sy + 1.5) * v.r.h) / sprite.h - s.cam.y + box.top,
          under: s.scene.pickTile(
            v.r.x + ((sx + 0.5) * v.r.w) / sprite.w,
            v.r.y + ((sy + 1.5) * v.r.h) / sprite.h,
          ),
          name: s.assets.occupant(0x80f48961, s.city.treeIdAt(x, y)).get(0x64)[0],
        };
      }
    }
  }
  return null;
}, trees);
check(!!top, 'the trees are in view', top);
if (top) {
  await p.mouse.move(top.px, top.py);
  const m = await marked(
    'v.item.at && v.item.at[0] === ' + trees[0] + ' && v.item.at[1] === ' + trees[1],
  );
  check(
    m.mark && m.own > 30 && m.tinted > m.own * 0.9 && m.stray === 0 && m.outside === 0,
    'the pointer on a treetop tints those trees and nothing else',
    m,
  );
  await p.mouse.down();
  await p.mouse.up();
  await frame();
  w = await win();
  const q = await p.evaluate(() => [window.sc3k.query.x, window.sc3k.query.y]);
  check(
    w &&
      w.name === top.name &&
      w.name !== words[0xc1] &&
      w.picture &&
      w.rows.length === 9 &&
      w.rows[0].label === words[0x02] &&
      q[0] === trees[0] &&
      q[1] === trees[1],
    "a click on a treetop asks about those trees: their name, their picture, the ground's rows",
    [w && w.name, top, q, trees],
  );
  await p.screenshot({ path: S + '/shots/query-trees.png' });
}

// under the ground
const pipe = await find('pipe');
await p.keyboard.press('u');
await frame();
check(
  await p.evaluate(() => window.sc3k.under && window.sc3k.tool === 'query'),
  'the tool stays out in the underground view',
);
await show(pipe[0], pipe[1]);
await click(pipe[0], pipe[1]);
w = await win();
check(
  w && w.rows.length === 2 && w.rows[1].label === words[0x07],
  'a pipe says whether it carries water',
  w,
);
await p.keyboard.press('u');
await frame();

// the window follows the city: bulldoze the pump and it speaks of the ground instead; Esc closes
// the window, then the tool
await show(pump[0], pump[1]);
await click(pump[0], pump[1]);
w = await win();
check(w && w.name === pumpName, 'the pump again', w && w.name);
await p.evaluate(() => {
  document.getElementById('rule-money').checked && document.getElementById('rule-money').click();
});
await p.keyboard.press('8');
await click(pump[0], pump[1]);
w = await win();
check(
  w && w.name === words[0xc1],
  'with the pump bulldozed the open window speaks of the ground',
  w && w.name,
);
await p.keyboard.press('0');
await p.keyboard.press('Escape');
check(
  (await win()) === null && (await p.evaluate(() => window.sc3k.tool)) === 'query',
  'Esc closes the window first',
);
await p.keyboard.press('Escape');
check((await p.evaluate(() => window.sc3k.tool)) === 'look', 'and then puts the tool away');
check(errs.length === 0, 'no errors in the console', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
