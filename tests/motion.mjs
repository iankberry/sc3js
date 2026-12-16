// What moves, in the browser, at Retina scale with part-pixel pointer positions.  In Farmsville
// with the clock paused the picture changes from one moment to the next (cars drive while the game
// is paused), only in a small part of it; the M key stops it and the picture is then a redraw from
// nothing, pixel for pixel, and stays still; dragging the map with movement on never shows the
// backdrop and leaves the camera on whole pixels; nothing moves in the underground view.  On an
// empty terrain a zone drawn with the zone tool gets the no-power bolts, which go through their
// three colours; a power plant takes them away and smokes.  Cars keep their lanes' speed and people
// their scripts' paces, timed by the clock on the wall, and some people stop as their scripts say.
// usage: python3 serve.py, then node tests/motion.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global afterEdit, anim, cache, setScene */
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
await p.goto('http://localhost:8765/' + page_ + '?game&invented');
await p.waitForFunction(
  () =>
    window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim && window.sc3k.motion,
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
// two pictures of the canvas `ms` apart: how many pixels differ, and how many show the backdrop.
// A pixel counts as backdrop only where the pixels right of it and below it are backdrop too: a
// car or a person can have a single pixel of the backdrop's slate colour (about one frame in six
// in the middle of Farmsville has one), and backdrop showing through is never one pixel.
const twice = (ms) =>
  p.evaluate(async (ms) => {
    const c = document.getElementById('view');
    const g = c.getContext('2d');
    const grab = () => g.getImageData(0, 0, c.width, c.height).data;
    const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await two();
    const a = grab();
    await new Promise((r) => setTimeout(r, ms));
    await two();
    const f = grab();
    let diff = 0;
    let bg = 0;
    const slate = (j) => f[j] === 82 && f[j + 1] === 89 && f[j + 2] === 107;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== f[i] || a[i + 1] !== f[i + 1] || a[i + 2] !== f[i + 2]) {
        diff++;
      }
      if (slate(i) && slate(i + 4) && slate(i + 4 * c.width)) {
        bg++;
      }
    }
    return { diff, bg, of: a.length / 4 };
  }, ms);
// the canvas against a redraw from nothing at the same place
const redraw = () =>
  p.evaluate(async () => {
    const c = document.getElementById('view');
    const g = c.getContext('2d');
    const grab = () => g.getImageData(0, 0, c.width, c.height).data;
    const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await two();
    const a = grab();
    window.sc3k.scenes.clear();
    setScene();
    cache.img = null;
    await two();
    const f = grab();
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== f[i] || a[i + 1] !== f[i + 1] || a[i + 2] !== f[i + 2]) {
        diff++;
      }
    }
    return diff;
  });
const state = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const m = s.motion;
    return {
      moving: s.moving,
      box: document.getElementById('moving').checked,
      speed: s.speed,
      cars: m.cars.length,
      walkers: m.walkers.length,
      stacks: m.stacks.length,
      bolts: m.bolts.length,
      shown: anim.shown,
      zoom: s.zoom,
      camWhole: Number.isInteger(s.cam.x) && Number.isInteger(s.cam.y),
    };
  });

// ----- Farmsville, paused -----
// puts the part of town with the most cars in the middle of the window
const busy = async () => {
  await p.evaluate(() => {
    const s = window.sc3k;
    while (s.zoom < 3) {
      document.getElementById('zin').click();
    }
    const N = s.city.N;
    const g = new Map();
    let best = 0;
    let X = 0;
    let Y = 0;
    for (const c of s.motion.cars) {
      const x = c.k % N;
      const y = (c.k - x) / N;
      const key = (y >> 3) * 1000 + (x >> 3);
      const n = (g.get(key) || 0) + 1;
      g.set(key, n);
      if (n > best) {
        best = n;
        X = (x >> 3) * 8 + 4;
        Y = (y >> 3) * 8 + 4;
      }
    }
    const [px, py] = s.scene.tileToScreen(X, Y);
    s.cam.x = Math.round(px - 748);
    s.cam.y = Math.round(py - 410);
    s.dirty = true;
  });
  await frame();
};
await busy();
let st = await state();
check(
  // (the people are the buildings' own, as the game's: a farm town has few, some 25 in sight)
  st.moving && st.box && st.speed === 0 && st.cars > 100 && st.walkers > 5 && st.stacks > 0,
  'Farmsville opens paused, with movement on, cars, people and smoking stacks',
  st,
);
let t = await twice(600);
st = await state();
check(
  t.diff > 200 && t.diff < t.of * 0.05 && st.shown > 20,
  'with the clock paused the picture changes, in a small part of it (cars drive while the game is paused)',
  { ...t, shown: st.shown },
);
await p.screenshot({ path: `${S}/shots/motion-farmsville.png` });
const fps = await p.evaluate(async () => {
  const d0 = anim.drawn;
  let n = 0;
  let last = d0;
  const t0 = performance.now();
  while (performance.now() - t0 < 2000) {
    await new Promise((r) => requestAnimationFrame(r));
    if (anim.drawn !== last) {
      n++;
      last = anim.drawn;
    }
  }
  return n / 2;
});
check(
  fps >= 15,
  'the moving picture is drawn at least fifteen times a second (thirty is the aim)',
  fps,
);
// the game's paces, by the clock on the wall: every car and person is followed for four seconds by
// how far it has gone along its way.  A car is held against its lane's speed (64,000 on a road:
// 0.5556 of a tile a second, the longplay's 0.555), a person against the pace its script gave it;
// people who stop to do something in those four seconds are counted, not timed.
const pace = await p.evaluate(async () => {
  const m = window.sc3k.motion;
  const mid = (a) => {
    a = a.sort((x, y) => x - y);
    return a[a.length >> 1];
  };
  const out = [];
  for (const list of [m.cars, m.walkers]) {
    const was = new Map();
    for (const a of list) {
      was.set(a, {
        gone: a.gone,
        v: list === m.cars ? a.w.v : a.v,
        ok: !(a.stand > 0),
        stood: a.stand > 0,
      });
    }
    out.push(was);
  }
  const t0 = performance.now();
  let secs = 0;
  while ((secs = (performance.now() - t0) / 1000) < 4) {
    await new Promise((r) => requestAnimationFrame(r));
    for (const [n, list] of [m.cars, m.walkers].entries()) {
      for (const a of list) {
        const o = out[n].get(a);
        if (!o) {
          continue;
        }
        if (a.stand > 0) {
          o.stood = true;
        }
        if (!o.ok) {
          continue;
        }
        if (a.last || a.fade < 1 || a.stand > 0 || (n ? a.v : a.w.v) !== o.v) {
          o.ok = false;
        }
      }
    }
  }
  const each = (n) =>
    [...out[n]].filter(([, o]) => o.ok).map(([a, o]) => [(a.gone - o.gone) / secs, o.v]);
  const cars = each(0);
  const people = each(1);
  return {
    cars: +mid(cars.map((e) => e[0])).toFixed(3),
    lane: +mid(cars.map((e) => e[1])).toFixed(4),
    people: +mid(people.map((e) => e[0] / e[1])).toFixed(3),
    walk: +mid(people.map((e) => e[1])).toFixed(4),
    followed: [cars.length, people.length],
    stood: [...out[1].values()].filter((o) => o.stood).length,
  };
});
check(
  Math.abs(pace.cars - 0.5556) < 0.03 &&
    Math.abs(pace.lane - 0.5556) < 0.001 &&
    pace.followed[0] > 50,
  "by the clock on the wall a car drives 0.5556 of a tile a second, its lane's speed in the game's tables and the pace on the longplay",
  pace,
);
check(
  Math.abs(pace.people - 1) < 0.05 && pace.walk > 0.08 && pace.walk < 0.2 && pace.followed[1] > 50,
  'by the clock on the wall each person walks at the pace its script gave it',
  pace,
);
check(pace.stood > 0, 'some people stop to do what their scripts say', pace.stood);
// dragging with movement on, in the middle of the map: no backdrop, camera on whole pixels
await p.evaluate(() => {
  const s = window.sc3k;
  const [x, y] = s.scene.tileToScreen(s.city.N / 2, s.city.N / 2);
  s.cam.x = Math.round(x - 748);
  s.cam.y = Math.round(y - 410);
  s.dirty = true;
});
await frame();
{
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let x = 700.25;
  let y = 400.75;
  let blank = 0;
  let frac = 0;
  await p.mouse.move(x, y);
  await p.mouse.down();
  for (let k = 0; k < 12; k++) {
    x += (rnd() - 0.5) * 240;
    y += (rnd() - 0.5) * 160;
    x = Math.round(x * 4) / 4;
    y = Math.round(y * 4) / 4;
    await p.mouse.move(x, y);
    const r = await twice(0);
    if (r.bg) {
      blank++;
    }
    if (!(await state()).camWhole) {
      frac++;
    }
  }
  await p.mouse.up();
  check(
    !blank && !frac,
    'dragging the map with movement on never shows the backdrop and keeps the camera on whole pixels',
    { blank, frac },
  );
}
// M stops it: a still picture, the same as a redraw from nothing
await busy();
await p.keyboard.press('m');
await frame();
st = await state();
check(!st.moving && !st.box, 'M turns movement off and unticks the box', st);
t = await twice(500);
check(t.diff === 0, 'with movement off the picture stays still', t);
let d = await redraw();
check(d === 0, 'with movement off the picture matches a redraw from nothing', d);
await p.keyboard.press('m');
await frame();
st = await state();
t = await twice(500);
check(st.moving && st.box && t.diff > 200, 'M turns it on again', { ...st, ...t });
// the underground view is still
await p.keyboard.press('u');
await frame();
t = await twice(500);
check(t.diff === 0, 'nothing moves in the underground view', t);
d = await redraw();
check(d === 0, 'the underground view matches a redraw from nothing with movement on', d);
await p.keyboard.press('u');
await frame();
// closer in and further out
await p.evaluate(() => document.getElementById('zin').click());
await frame();
t = await twice(500);
st = await state();
check(st.zoom === 4 && t.diff > 200 && st.shown > 5, 'cars and people move at zoom 5/5', {
  ...t,
  shown: st.shown,
});
await p.screenshot({ path: `${S}/shots/motion-close.png` });

// ----- an empty terrain: bolts over a dark zone, then power (the view is set so that the block is
// clear of the toolbars) -----
await p.selectOption('#city', { label: 'Bonn, Germany' });
await p.waitForFunction(
  () =>
    /Bonn/.test(window.sc3k.name) &&
    window.sc3k.motion &&
    window.sc3k.motion.city === window.sc3k.city,
);
await frame();
const spot = await p.evaluate(() => {
  const s = window.sc3k;
  const editor = s.editor;
  const N = editor.N;
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    new Set(editor.corners(x, y)).size === 1 &&
    !s.city.floraAt(x, y);
  for (let y = 4; y < N - 30; y += 3) {
    for (let x = 4; x < N - 30; x += 3) {
      let ok = true;
      for (let j = -1; j <= 22 && ok; j++) {
        for (let i = -1; i <= 22 && ok; i++) {
          ok = free(x + i, y + j);
        }
      }
      if (ok) {
        while (s.zoom < 3) {
          document.getElementById('zin').click();
        }
        const [px, py] = s.scene.tileToScreen(x + 4, y + 4);
        s.cam.x = Math.round(px - 748);
        s.cam.y = Math.round(py - 560);
        s.dirty = true;
        return [x, y];
      }
    }
  }
  return null;
});
check(!!spot, 'found level open ground on the Bonn terrain', spot);
const [X, Y] = spot;
await frame();
const at = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y);
      const bb = document.getElementById('view').getBoundingClientRect();
      return [
        (q[0][0] + q[2][0]) / 2 - s.cam.x + bb.left + 0.25,
        (q[0][1] + q[2][1]) / 2 - s.cam.y + bb.top + 0.25,
      ];
    },
    [x, y],
  );
const click = async (x, y) => {
  const [ax, ay] = await at(x, y);
  await p.mouse.move(ax, ay);
  await frame();
  await p.mouse.down();
  await p.mouse.up();
  await frame();
};
st = await state();
check(st.bolts === 0 && st.cars === 0, 'an empty terrain has no bolts and no cars', st);
await p.evaluate(() => {
  document.getElementById('rule-money').click();
});
await p.click('button[data-tool=zone]');
await p.selectOption('#zonekind', '9');
await click(X, Y);
{
  const [ax, ay] = await at(X + 11, Y + 9);
  await p.mouse.move(ax, ay);
  await frame();
  await p.mouse.down();
  await p.mouse.up();
  await frame();
}
await p.keyboard.press('Escape');
await frame();
st = await state();
let lattice = 0;
for (let y = Y; y <= Y + 9; y++) {
  for (let x = X; x <= X + 11; x++) {
    if ((x + 4 * y) % 6 === 0) {
      lattice++;
    }
  }
}
check(
  st.bolts === lattice && lattice >= 15,
  'a zone drawn with no power gets a bolt on every sixth tile',
  { bolts: st.bolts, lattice },
);
// one bolt, watched for four seconds: yellow, tan and blue-grey in turn, yellow longest
const seen = await p.evaluate(async () => {
  const s = window.sc3k;
  const m = s.motion;
  const bolt = m.bolts[m.bolts.length >> 1];
  const sprite = m.bolt(s.zoom, 0);
  const [sx, sy] = s.scene.point(bolt.x + 0.5, bolt.y + 0.5, s.city.landAt(bolt.x, bolt.y));
  let ox = 0;
  let oy = 0;
  find: for (let y = sprite.h >> 1; y < sprite.h; y++) {
    for (let x = 0; x < sprite.w; x++) {
      if (
        sprite.px[y * sprite.w + x] &&
        sprite.px[y * sprite.w + x + 1] &&
        sprite.px[(y + 1) * sprite.w + x]
      ) {
        ox = x;
        oy = y;
        break find;
      }
    }
  }
  const c = document.getElementById('view');
  const g = c.getContext('2d');
  const X = Math.round(sx - sprite.ox) + ox - s.cam.x;
  const Y = Math.round(sy - sprite.oy) + oy - s.cam.y;
  const count = { yellow: 0, tan: 0, blue: 0, other: 0 };
  const t0 = performance.now();
  while (performance.now() - t0 < 4000) {
    await new Promise((r) => setTimeout(r, 50));
    const q = g.getImageData(X, Y, 1, 1).data;
    if (q[0] > 200 && q[1] > 200 && q[2] < q[0] - 30) {
      count.yellow++;
    } else if (q[2] > q[0]) {
      count.blue++;
    } else if (q[0] > q[2] + 10 && q[0] > 120) {
      count.tan++;
    } else {
      count.other++;
    }
  }
  return count;
});
check(
  seen.yellow > seen.tan &&
    seen.yellow > seen.blue &&
    seen.tan > 3 &&
    seen.blue > 3 &&
    seen.other === 0,
  'a bolt goes through yellow, tan and blue-grey, mostly yellow, with the clock paused',
  seen,
);
await p.screenshot({ path: `${S}/shots/motion-bolts.png` });
await p.keyboard.press('m');
await frame();
const yellowOff = await p.evaluate(() => {
  const c = document.getElementById('view');
  const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] > 240 && a[i + 1] > 230 && a[i + 2] > 120 && a[i + 2] < 215) {
      n++;
    }
  }
  return n;
});
await p.keyboard.press('m');
await frame();
check(yellowOff === 0, 'with movement off no bolt is drawn', yellowOff);
// a coal power plant beside the zone: the bolts go, the plant smokes
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const editor = s.editor;
    const no = editor.build(
      editor.catalogue().find((i) => i.fam === 12111),
      x + 13,
      y + 2,
    );
    if (no) {
      throw new Error(no);
    }
    afterEdit('plant');
  },
  [X, Y],
);
await frame();
st = await state();
check(
  st.bolts === 0 && st.stacks === 1,
  'a power plant beside the zone takes the bolts away and smokes',
  st,
);
t = await twice(400);
st = await state();
check(t.diff > 50 && st.shown >= 3, "the plant's smoke moves", { ...t, shown: st.shown });
await p.screenshot({ path: `${S}/shots/motion-plant.png` });
check(!errs.length, 'no errors in the console', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
