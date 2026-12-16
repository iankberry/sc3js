// The moving parts of buildings in the browser, at Retina scale with a part-pixel pointer position.
// Farmsville's Corner Grocer at zoom 4/5: with movement on, the part of its picture where the sign
// is changes from one fifth of a second to the next and the rest of the building does not; the sign
// shows nine different pictures and comes round to the first again; with movement off (the M key)
// the picture is still and the building is whole, pixel for pixel a redraw from nothing; no pixel
// inside the building's outline shows the ground behind it in either state.  The Query window's
// picture of the building is whole too, and under the Query pointer the sign goes on moving, tinted.
// In all four turns of the view and at the three nearest zooms the sign's place holds something of
// the building's.
// usage: python3 serve.py, then node tests/parts.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global cache, setScene */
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
check(/Farmsville/.test(await p.evaluate(() => window.sc3k.name)), 'the page opens on Farmsville');
// bring the Corner Grocer to the middle of the window and say where its picture and its sign are,
// in canvas pixels
const find = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const c = document.getElementById('view');
    const item = s.scene.build().find((i) => i.name === 'Corner Grocer');
    if (!item) {
      return null;
    }
    s.cam.x = Math.round(item.cx - c.width / 2);
    s.cam.y = Math.round(item.cy - c.height / 2 - 40);
    s.dirty = true;
    const whole = s.assets.sprite(item.picture);
    const bare = s.assets.sprite(item.bare);
    const r = s.scene.rect(item, whole);
    const pt = item.parts[0];
    const f = s.assets.sprite(pt.rest);
    let gap = 0;
    for (let i = 0; i < bare.px.length; i++) {
      if (!(bare.px[i] >>> 24) && whole.px[i] >>> 24) {
        gap++;
      }
    }
    return {
      x: r.x - s.cam.x,
      y: r.y - s.cam.y,
      w: r.w,
      h: r.h,
      sx: r.x - s.cam.x + (bare.ox + pt.x) * item.scale,
      sy: r.y - s.cam.y + (bare.oy + pt.y) * item.scale,
      sw: f.w * item.scale,
      sh: f.h * item.scale,
      gap,
      k: item.scale,
      parts: item.parts.length,
    };
  });
// the canvas inside a box, as a list of numbers, one for each pixel
const grab = (box) =>
  p.evaluate(async (box) => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const c = document.getElementById('view');
    const d = new Uint32Array(
      c.getContext('2d').getImageData(box.x, box.y, box.w, box.h).data.buffer,
    );
    return Array.from(d);
  }, box);
const differ = (a, c) => {
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== c[i]) {
      n++;
    }
  }
  return n;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const top = await p.evaluate(() => document.getElementById('view').getBoundingClientRect().top);
await p.evaluate(() => {
  const s = window.sc3k;
  while (s.zoom < 3) {
    document.getElementById('zin').click();
  }
});
await frame();
let g = await find();
await frame();
g = await find();
await frame();
check(
  g && g.parts === 1 && g.gap > 500,
  'the Corner Grocer has one moving part, which fills a gap in its picture',
  g,
);
const sign = { x: g.sx, y: g.sy, w: g.sw, h: g.sh };
const whole = { x: g.x, y: g.y, w: g.w, h: g.h };
// the building's outline, from its whole picture, and the backdrop of ground seen with the building
// taken out of the picture
const inside = await p.evaluate(() => {
  const s = window.sc3k;
  const item = s.scene.build().find((i) => i.name === 'Corner Grocer');
  const w = s.assets.sprite(item.picture);
  return Array.from(w.px, (v) => (v >>> 24 ? 1 : 0));
});
// ----- moving -----
// the sign's own pixels: a car on the road behind shows through the rest of its box
const rest = await p.evaluate(() => {
  const s = window.sc3k;
  const item = s.scene.build().find((i) => i.name === 'Corner Grocer');
  const f = s.assets.sprite(item.parts[0].rest);
  return Array.from(f.px, (v) => v >>> 0);
});
const own = (s) =>
  s.filter(
    (v, i) =>
      rest[((((i / sign.w) | 0) / g.k) | 0) * (sign.w / g.k) + (((i % sign.w) / g.k) | 0)] >>> 24,
  );
const shots = [];
for (let i = 0; i < 24; i++) {
  shots.push(own(await grab(sign)));
  await wait(90);
}
const kinds = new Map();
shots.forEach((s, i) => {
  const k = s.join();
  if (!kinds.has(k)) {
    kinds.set(k, i);
  }
});
check(
  kinds.size >= 8 && kinds.size <= 9,
  'the sign shows its nine pictures in a little over two seconds',
  kinds.size,
);
const order = shots.map((s) => [...kinds.keys()].indexOf(s.join()));
let back = false;
for (let i = 2; i < order.length; i++) {
  if (order[i] === 0 && order[i - 1] !== 0) {
    back = true;
  }
}
check(back, 'and comes round to the first again', order);
const a1 = await grab(whole);
await wait(450);
const a2 = await grab(whole);
let outside = 0;
let on = 0;
for (let i = 0; i < a1.length; i++) {
  if (a1[i] !== a2[i]) {
    const x = i % whole.w;
    const y = (i / whole.w) | 0;
    if (
      x >= sign.x - whole.x &&
      x < sign.x - whole.x + sign.w &&
      y >= sign.y - whole.y &&
      y < sign.y - whole.y + sign.h
    ) {
      on++;
    } else if (inside[((y / g.k) | 0) * (whole.w / g.k) + ((x / g.k) | 0)]) {
      outside++;
    }
  }
}
check(
  on > 100 && outside === 0,
  'only the sign changes on the building: ' +
    on +
    ' pixels of the sign, ' +
    outside +
    ' of the rest',
  { on, outside },
);
await p.screenshot({
  path: S + '/shots/parts-moving.png',
  clip: { x: Math.max(0, g.x - 180), y: Math.max(0, g.y + top - 130), width: 500, height: 360 },
});
// ----- still -----
await p.keyboard.press('m');
await frame();
const s1 = await grab(whole);
await wait(500);
const s2 = await grab(whole);
check(differ(s1, s2) === 0, 'with movement off the building is still');
const re = await p.evaluate(async () => {
  const c = document.getElementById('view');
  const g = c.getContext('2d');
  const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await two();
  const a = g.getImageData(0, 0, c.width, c.height).data;
  window.sc3k.scenes.clear();
  setScene();
  cache.img = null;
  await two();
  const f = g.getImageData(0, 0, c.width, c.height).data;
  let d = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] !== f[i] || a[i + 1] !== f[i + 1] || a[i + 2] !== f[i + 2]) {
      d++;
    }
  }
  return d;
});
check(re === 0, 'and the picture is a redraw from nothing, pixel for pixel', re);
// the sign's place shows the sign's first picture, not the ground
{
  const d = await grab(sign);
  let same = 0;
  let n = 0;
  for (let y = 0; y < sign.h; y++) {
    for (let x = 0; x < sign.w; x++) {
      const v = rest[((y / g.k) | 0) * (sign.w / g.k) + ((x / g.k) | 0)];
      if (!(v >>> 24)) {
        continue;
      }
      n++;
      if ((d[y * sign.w + x] & 0xffffff) === (v & 0xffffff)) {
        same++;
      }
    }
  }
  check(
    n > 1000 && same > n * 0.9,
    "the sign's place shows the sign's first picture (" +
      same +
      ' of ' +
      n +
      ' pixels; the rest is what stands in front)',
    { same, n },
  );
}
await p.screenshot({
  path: S + '/shots/parts-still.png',
  clip: { x: Math.max(0, g.x - 180), y: Math.max(0, g.y + top - 130), width: 500, height: 360 },
});
// ----- the Query window's picture -----
await p.keyboard.press('0');
await frame();
await p.mouse.move(sign.x + sign.w / 2 + 0.25, sign.y + sign.h / 2 + 0.25 + top);
await frame();
await p.mouse.down();
await p.mouse.up();
await frame();
const q = await p.evaluate(() => {
  const e = document.getElementById('query');
  const c = document.getElementById('qpic');
  let clear = -1;
  let w = 0;
  let h = 0;
  if (c) {
    w = c.width;
    h = c.height;
    const d = c.getContext('2d').getImageData(0, 0, w, h).data;
    clear = 0;
    // holes: clear pixels with something of the picture on both sides in their row and in their
    // column
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3]) {
          continue;
        }
        let l = false;
        let r = false;
        let u = false;
        let dn = false;
        for (let i = 0; i < x; i++) {
          if (d[(y * w + i) * 4 + 3]) {
            l = true;
            break;
          }
        }
        for (let i = x + 1; i < w; i++) {
          if (d[(y * w + i) * 4 + 3]) {
            r = true;
            break;
          }
        }
        for (let i = 0; i < y; i++) {
          if (d[(i * w + x) * 4 + 3]) {
            u = true;
            break;
          }
        }
        for (let i = y + 1; i < h; i++) {
          if (d[(i * w + x) * 4 + 3]) {
            dn = true;
            break;
          }
        }
        if (l && r && u && dn) {
          clear++;
        }
      }
    }
  }
  return { hidden: e.hidden, text: e.textContent.slice(0, 60), clear, w, h };
});
check(
  !q.hidden && /Corner Grocer/.test(q.text),
  'a click on the sign asks about the Corner Grocer',
  q,
);
check(q.clear >= 0 && q.clear < 12, "and the window's picture of it has no hole", q);
await p.screenshot({ path: S + '/shots/parts-query.png' });
await p.keyboard.press('Escape');
await p.keyboard.press('Escape');
await frame();
// ----- under the Query pointer, with movement on -----
// the building is tinted and its sign goes on moving under the tint
await p.keyboard.press('m');
await p.keyboard.press('0');
await p.mouse.move(sign.x + sign.w / 2 + 0.25, sign.y + sign.h / 2 + 0.25 + top);
await frame();
const marked = [];
for (let i = 0; i < 24; i++) {
  marked.push(own(await grab(sign)));
  await wait(90);
}
const markedKinds = new Set(marked.map((s) => s.join()));
const plain = new Set(shots.map((s) => s.join()));
check(
  markedKinds.size >= 8 && [...markedKinds].every((k) => !plain.has(k)),
  'under the Query pointer the sign is tinted and goes on through its pictures',
  { pictures: markedKinds.size, untinted: [...markedKinds].filter((k) => plain.has(k)).length },
);
await p.screenshot({
  path: S + '/shots/parts-query-moving.png',
  clip: { x: Math.max(0, g.x - 180), y: Math.max(0, g.y + top - 130), width: 500, height: 360 },
});
await p.keyboard.press('Escape');
await p.keyboard.press('m');
await frame();
// ----- every turn and the three nearest zooms -----
for (const z of [2, 3, 4]) {
  for (let r = 0; r < 4; r++) {
    const res = await p.evaluate(
      async ([z, r]) => {
        const s = window.sc3k;
        const two = () => new Promise((q) => requestAnimationFrame(() => requestAnimationFrame(q)));
        while (s.zoom > z) {
          document.getElementById('zout').click();
        }
        while (s.zoom < z) {
          document.getElementById('zin').click();
        }
        while (s.rot !== r) {
          document.getElementById('rr').click();
        }
        await two();
        const item = s.scene.build().find((i) => i.name === 'Corner Grocer');
        const c = document.getElementById('view');
        s.cam.x = Math.round(item.cx - c.width / 2);
        s.cam.y = Math.round(item.cy - c.height / 2 - 40);
        s.dirty = true;
        await two();
        const whole = s.assets.sprite(item.picture);
        const bare = s.assets.sprite(item.bare);
        const rc = s.scene.rect(item, whole);
        const d = c.getContext('2d').getImageData(rc.x - s.cam.x, rc.y - s.cam.y, rc.w, rc.h).data;
        let gap = 0;
        let shown = 0;
        for (let y = 0; y < rc.h; y++) {
          for (let x = 0; x < rc.w; x++) {
            const i = ((y / item.scale) | 0) * whole.w + ((x / item.scale) | 0);
            if (bare.px[i] >>> 24 || !(whole.px[i] >>> 24)) {
              continue;
            }
            gap++;
            const v = whole.px[i];
            const o = (y * rc.w + x) * 4;
            if (
              d[o] === (v & 255) &&
              d[o + 1] === ((v >>> 8) & 255) &&
              d[o + 2] === ((v >>> 16) & 255)
            ) {
              shown++;
            }
          }
        }
        return { gap, shown, parts: item.parts ? item.parts.length : 0 };
      },
      [z, r],
    );
    check(
      res.parts === 1 && (res.gap === 0 || res.shown > res.gap * 0.6),
      'zoom ' +
        (z + 1) +
        '/5, turn ' +
        r +
        ': the gap holds the sign (' +
        res.shown +
        ' of ' +
        res.gap +
        ' pixels, the rest behind what stands in front)',
      res,
    );
  }
}
check(errs.length === 0, 'no errors on the page', errs.slice(0, 3));
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
