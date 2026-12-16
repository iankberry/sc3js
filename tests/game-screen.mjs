// The game page's screen, full screen and our own settings window.
//  1. Sharp at every ratio.  At the screen's pixel ratios 1, 2 and 1.5 (and 1.25, where a cell is
//     less than a CSS pixel) and at interface scales 1, 2 and 3, with the Query window and the
//     kit's sampler open, the page is photographed in the screen's own pixels: every pixel of the
//     canvas is a whole block of one colour, the size the rule gives (the ratio rounded), and
//     every game pixel of a window is a whole block of the interface scale on the canvas.  The
//     canvas has one cell for each such block of the window, and the desk one game pixel for each
//     block of the scale.
//  2. Every size.  From 640 x 480 to 2560 x 1440 the canvas follows the window, and windows that
//     were open stay inside it.
//  3. Our settings window opens by the key under Esc and by the gear, which is always there, its
//     picture in the middle of its circle, over the city and over one
//     of the game's windows; the scale and "full screen when I start" are kept over a reload, and
//     Reset puts them back; the clock runs on behind it and the Information page's figures
//     change; Esc and a click beside it close it; the text for a report has every part.
//  4. Full screen: a browser without a screen has no real one, so the page's request is counted:
//     Alt and Enter make it, the button makes it, and with "full screen when I start" the first
//     click does.
//  5. In full screen (stood in for: the page is told it is) the pointer at an edge of the screen
//     moves the view that way, at a corner both ways, for as long as it stays there; not when
//     the page is not in full screen, not with the setting off, and not while our settings window
//     is open.  The clock stops while another window is in front where asked; the frame counter
//     shows in the top right corner.
// usage: python3 serve.py, then node tests/game-screen.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global askSpeed, display, setSetting, information, openQuery, openSampler, reportText, settings */
import { chromium } from './page.mjs';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
const URL_ = 'http://localhost:8765/' + page_ + '?still&invented&city=Farmsville';
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const errs = [];
const b = await chromium.launch();

// A PNG as { w, h, px }: 8-bit RGB or RGBA, as a browser's screenshot is.
function readPng(bytes) {
  let at = 8;
  let w = 0;
  let h = 0;
  let channels = 3;
  const parts = [];
  while (at < bytes.length) {
    const length = bytes.readUInt32BE(at);
    const kind = bytes.toString('latin1', at + 4, at + 8);
    if (kind === 'IHDR') {
      w = bytes.readUInt32BE(at + 8);
      h = bytes.readUInt32BE(at + 12);
      channels = bytes[at + 17] === 6 ? 4 : 3;
    } else if (kind === 'IDAT') {
      parts.push(bytes.subarray(at + 8, at + 8 + length));
    }
    at += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const stride = w * channels;
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? px[y * stride + x - channels] : 0;
      const up = y ? px[(y - 1) * stride + x] : 0;
      const corner = y && x >= channels ? px[(y - 1) * stride + x - channels] : 0;
      let guess = 0;
      if (filter === 1) {
        guess = left;
      } else if (filter === 2) {
        guess = up;
      } else if (filter === 3) {
        guess = (left + up) >> 1;
      } else if (filter === 4) {
        const p0 = left + up - corner;
        const [pa, pb, pc] = [Math.abs(p0 - left), Math.abs(p0 - up), Math.abs(p0 - corner)];
        guess = pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      }
      px[y * stride + x] = (line[x] + guess) & 255;
    }
  }
  return { w, h, channels, px };
}

// How many blocks of `size` x `size` pixels of a picture, inside a rectangle, are not one colour.
function mixedBlocks(picture, size, x0, y0, x1, y1) {
  const { w, channels, px } = picture;
  let mixed = 0;
  let blocks = 0;
  for (let y = y0; y + size <= y1; y += size) {
    for (let x = x0; x + size <= x1; x += size) {
      blocks++;
      const first = (y * w + x) * channels;
      let same = true;
      for (let j = 0; j < size && same; j++) {
        for (let i = 0; i < size && same; i++) {
          const at = ((y + j) * w + x + i) * channels;
          same =
            px[at] === px[first] && px[at + 1] === px[first + 1] && px[at + 2] === px[first + 2];
        }
      }
      if (!same) {
        mixed++;
      }
    }
  }
  return { mixed, blocks };
}

async function open(viewport, ratio, stored, more) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: ratio });
  const p = await ctx.newPage();
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errs.push(m.text());
    }
  });
  p.on('pageerror', (e) => errs.push(String(e)));
  if (stored) {
    await p.addInitScript((stored) => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('sc3k-settings', JSON.stringify(stored));
      }
    }, stored);
  }
  if (more) {
    await p.addInitScript(more);
  }
  await p.goto(URL_);
  await p.waitForFunction(
    () => window.sc3k && window.sc3k.scene && window.sc3k.sim && window.sc3kui.desk,
    null,
    { timeout: 120000 },
  );
  const frame = () =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return { ctx, p, frame };
}
const sizes = (p) =>
  p.evaluate(() => {
    const canvas = document.getElementById('view');
    const desk = window.sc3kui.desk;
    return {
      canvas: [canvas.width, canvas.height],
      css: [parseFloat(canvas.style.width), parseFloat(canvas.style.height)],
      cell: display.cell,
      desk: [desk.w, desk.h],
      scale: settings.scale,
      windows: desk.tree().map((w) => [w.name, w.x, w.y, w.w, w.h]),
    };
  });

// Takes the gear, which is ours and lies over the canvas, out of a photograph of the canvas.
const hideGear = (p) =>
  p.evaluate(() => {
    document.getElementById('gear').style.visibility = 'hidden';
  });

// ----- 1. sharp at every ratio -----
for (const [ratio, scale] of [
  [1, 1],
  [2, 1],
  [1.5, 1],
  [1.25, 1],
  [1, 2],
  [2, 2],
  [1.5, 3],
]) {
  const viewport = { width: 1203, height: 807 };
  const { ctx, p, frame } = await open(viewport, ratio, { scale });
  await p.mouse.move(viewport.width - 5, viewport.height - 5);
  await p.evaluate(() => {
    const s = window.sc3k;
    const building = s.city.buildings.find((b) => (b.w || 1) >= 2);
    openQuery(building.x, building.y);
    openSampler(window.sc3kui.desk);
    const first = window.sc3kui.desk.windows.find((win) => !win.panel);
    first.x = 0;
    first.y = 0;
    window.sc3kui.desk.touch();
  });
  await hideGear(p);
  await frame();
  const now = await sizes(p);
  const cell = Math.max(1, Math.round(ratio));
  const device = [Math.round(viewport.width * ratio), Math.round(viewport.height * ratio)];
  const shot = readPng(
    await p.screenshot({ path: S + '/shots/game-screen-' + ratio + '-' + scale + '.png' }),
  );
  const right = now.canvas[0] * cell;
  const bottom = now.canvas[1] * cell;
  const city = mixedBlocks(shot, cell, 0, 0, Math.min(right, shot.w), Math.min(bottom, shot.h));
  // the Query window was put at the corner: its game pixels are blocks of scale x cell
  const query = now.windows.find((w) => w[0] === 'query');
  const block = cell * scale;
  const inWindow = mixedBlocks(
    shot,
    block,
    0,
    0,
    Math.min(query[3] * block, shot.w),
    Math.min(query[4] * block, shot.h),
  );
  check(
    now.cell === cell &&
      now.canvas[0] === Math.floor(device[0] / cell) &&
      now.canvas[1] === Math.floor(device[1] / cell) &&
      Math.abs(now.css[0] - (now.canvas[0] * cell) / ratio) < 0.01 &&
      now.desk[0] === Math.floor(now.canvas[0] / scale) &&
      now.desk[1] === Math.floor(now.canvas[1] / scale) &&
      city.mixed === 0 &&
      city.blocks > 100000 &&
      inWindow.mixed === 0 &&
      inWindow.blocks > 20000 / (scale * scale),
    'ratio ' +
      ratio +
      ', scale ' +
      scale +
      ': a canvas of ' +
      now.canvas.join(' x ') +
      ' cells of ' +
      cell +
      ' screen pixels, a desk of ' +
      now.desk.join(' x ') +
      '; every cell one colour (' +
      city.blocks +
      ') and every game pixel of a window a whole block (' +
      inWindow.blocks +
      ')',
    { now, device, city, inWindow, shot: [shot.w, shot.h] },
  );
  await ctx.close();
}

// ----- 2. every size -----
{
  const { ctx, p, frame } = await open({ width: 2560, height: 1440 }, 1, { scale: 1 });
  await p.evaluate(() => {
    const desk = window.sc3kui.desk;
    openSampler(desk);
    const first = desk.windows.find((win) => !win.panel);
    first.x = desk.w - first.w;
    first.y = desk.h - first.h;
    desk.touch();
  });
  const seen = [];
  let bad = 0;
  for (const [width, height] of [
    [2560, 1440],
    [1920, 1080],
    [1512, 982],
    [1024, 768],
    [800, 600],
    [640, 480],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForFunction(
      ([width, height]) => {
        const canvas = document.getElementById('view');
        return canvas.width === width && canvas.height === height;
      },
      [width, height],
      { timeout: 10000 },
    );
    await frame();
    const now = await sizes(p);
    const [, x, y, w, h] = now.windows.find((win) => win[0] === 'sampler');
    seen.push(width + 'x' + height + ' window at ' + x + ',' + y);
    if (
      now.desk[0] !== width ||
      now.desk[1] !== height ||
      x < 0 ||
      y < 0 ||
      x + w > width ||
      y + h > height
    ) {
      bad++;
    }
  }
  check(
    bad === 0,
    'the canvas follows the window from 2560 x 1440 down to 640 x 480 and back, and an open window stays inside',
    seen,
  );
  await ctx.close();
}

// ----- 3 and 4. our settings window, and full screen -----
{
  // the browser's full screen is counted, not carried out
  const counted = () => {
    window.fullAsked = 0;
    Element.prototype.requestFullscreen = function () {
      window.fullAsked++;
      return Promise.resolve();
    };
  };
  const { ctx, p, frame } = await open({ width: 1280, height: 800 }, 2, null, counted);
  const shown = () => p.evaluate(() => !document.getElementById('ours').hidden);
  await p.mouse.move(700, 500);
  check(!(await shown()), 'our settings window starts closed');
  await p.keyboard.press('`');
  const byKey = await shown();
  await p.keyboard.press('Escape');
  const escaped = !(await shown());
  // the gear is there with the pointer far from it, large enough to hit, its picture in the
  // middle of its circle
  const gear = await p.evaluate(() => {
    const button = document.getElementById('gear');
    const box = button.getBoundingClientRect();
    const picture = button.querySelector('svg').getBoundingClientRect();
    return {
      opacity: +getComputedStyle(button).opacity,
      size: [box.width, box.height],
      off: [
        picture.left + picture.width / 2 - (box.left + box.width / 2),
        picture.top + picture.height / 2 - (box.top + box.height / 2),
      ],
      picture: [picture.width, picture.height],
    };
  });
  await p.click('#gear');
  const byGear = await shown();
  check(
    byKey && escaped && byGear,
    'the key under Esc opens it, Esc closes it, and the gear opens it',
    [byKey, escaped, byGear],
  );
  check(
    gear.opacity >= 0.8 &&
      gear.size[0] >= 40 &&
      gear.size[1] >= 40 &&
      gear.picture[0] >= 24 &&
      Math.abs(gear.off[0]) < 0.01 &&
      Math.abs(gear.off[1]) < 0.01,
    'the gear is always there, 40 across, its picture of 24 exactly in the middle of its circle',
    gear,
  );
  // a click beside it closes it; over one of the game's windows it opens all the same
  await p.mouse.click(1000, 600);
  const besides = !(await shown());
  const queryOpenedByThatClick = await p.evaluate(() => !!window.sc3k.query);
  await p.evaluate(() => {
    const building = window.sc3k.city.buildings.find((b) => (b.w || 1) >= 2);
    openQuery(building.x, building.y);
  });
  await p.keyboard.press('`');
  check(
    besides &&
      !queryOpenedByThatClick &&
      (await shown()) &&
      (await p.evaluate(() => !!window.sc3k.query)),
    'a click beside it closes it and goes no further; it opens over one of the game’s windows',
    [besides, queryOpenedByThatClick],
  );
  // Esc closes ours first and leaves the game's window
  await p.keyboard.press('Escape');
  const stillQuery = await p.evaluate(() => !!window.sc3k.query);
  await p.keyboard.press('Escape');
  check(
    stillQuery && !(await p.evaluate(() => !!window.sc3k.query)),
    'Esc closes ours first, then the game’s window',
    stillQuery,
  );
  // the scale: 2 halves the desk, and is kept over a reload
  await p.keyboard.press('`');
  const before = await sizes(p);
  await p.check('#scalerow input[value="2"]');
  await frame();
  const doubled = await sizes(p);
  await p.check('#fullatstart');
  await p.reload();
  await p.waitForFunction(() => window.sc3k && window.sc3k.scene && window.sc3kui.desk, null, {
    timeout: 120000,
  });
  const kept = await sizes(p);
  const keptStart = await p.evaluate(() => settings.fullAtStart);
  check(
    before.scale === 1 &&
      doubled.scale === 2 &&
      doubled.desk[0] === before.desk[0] / 2 &&
      doubled.canvas[0] === before.canvas[0] &&
      kept.scale === 2 &&
      kept.desk[0] === doubled.desk[0] &&
      keptStart === true,
    'scale 2 halves the desk and leaves the city’s canvas alone; it and "full screen when I start" are kept over a reload',
    [before, doubled, kept, keptStart],
  );
  // full screen when I start: the first click asks, and only once
  const none = await p.evaluate(() => window.fullAsked);
  await p.mouse.click(900, 700);
  await p.mouse.click(900, 700);
  const atStart = await p.evaluate(() => window.fullAsked);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Alt+Enter');
  const byKeys = await p.evaluate(() => window.fullAsked);
  await p.keyboard.press('`');
  const ticked = await p.isChecked('#fullatstart');
  const scaleShown = await p.isChecked('#scalerow input[value="2"]');
  await p.click('#fullnow');
  const byButton = await p.evaluate(() => window.fullAsked);
  check(
    none === 0 && atStart === 1 && byKeys === 2 && byButton === 3 && ticked && scaleShown,
    'the first click goes to full screen when asked to, once; Alt + Enter and the button ask too; the window shows the settings as they stand',
    [none, atStart, byKeys, byButton, ticked, scaleShown],
  );
  // the clock runs on behind it, and the Information page follows
  await p.click('#tabinfo');
  const info = () =>
    p.evaluate(() =>
      Object.fromEntries(
        information().flatMap(([, rows]) => rows.map(([name, value]) => [name, value])),
      ),
    );
  const paused = await info();
  await p.evaluate(() => askSpeed(4));
  await p.waitForFunction(
    (date) => {
      const row = [...document.querySelectorAll('#infobody tr')].find(
        (tr) => tr.firstChild.textContent === 'Date',
      );
      return row && row.lastChild.textContent !== date;
    },
    paused.Date,
    { timeout: 30000 },
  );
  const running = await info();
  check(
    (await shown()) &&
      paused.Clock === 'paused' &&
      running.Clock === 'speed 4' &&
      running.Date !== paused.Date &&
      +running['Days simulated since the page opened'] > 0 &&
      /^\d+ \(\d+ drawn\)$/.test(running['Frames a second']) &&
      running.Canvas === '1280 x 800 pixels of the city' &&
      running['Screen pixels to a city pixel'] === '2' &&
      running.Missing === 'nothing' &&
      +running['Files of the interface read'] > 200,
    'the clock runs on behind our window, and the Information page shows the date moving, the screen and the files',
    [paused, running],
  );
  const report = await p.evaluate(() => reportText());
  check(
    ['The game', 'The game’s files', 'Performance', 'This build'].every((part) =>
      report.includes(part + '\n'),
    ) &&
      /Commit: \S+/.test(report) &&
      report.includes('Browser: Mozilla'),
    'the text for a report has every part, the build and the browser',
    report.slice(0, 300),
  );
  check(
    (await p.getAttribute('#viewerlink', 'href')) === 'SC3JS-Viewer.html',
    'the Information page links to the viewer',
  );
  // Reset puts everything back, in the store too
  await p.click('#tabgeneral');
  await p.click('#resetours');
  await frame();
  const reset = await sizes(p);
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('sc3k-settings')));
  check(
    reset.scale === 1 &&
      reset.desk[0] === before.desk[0] &&
      stored.scale === 1 &&
      stored.fullAtStart === false,
    'Reset puts every setting back to how it came',
    [reset, stored],
  );
  await ctx.close();
}

// ----- 5. the edges of the screen in full screen -----
{
  // the page is told it is in full screen when the test says so
  const pretend = () => {
    Object.defineProperty(Document.prototype, 'fullscreenElement', {
      configurable: true,
      get: () => (window.pretendFull ? document.documentElement : null),
    });
  };
  const viewport = { width: 1280, height: 800 };
  const { ctx, p } = await open(viewport, 2, null, pretend);
  const cam = () => p.evaluate(() => [window.sc3k.cam.x, window.sc3k.cam.y]);
  // where the view goes while the pointer rests at a place for a while
  const rest = async (x, y, time = 500) => {
    await p.mouse.move(640, 400);
    await p.waitForTimeout(100);
    const from = await cam();
    await p.mouse.move(x, y);
    await p.waitForTimeout(time);
    const to = await cam();
    return [to[0] - from[0], to[1] - from[1]];
  };
  const windowed = await rest(0, 400);
  await p.evaluate(() => {
    window.pretendFull = true;
  });
  const middle = await rest(700, 300);
  const left = await rest(0, 400);
  const right = await rest(viewport.width - 1, 400);
  const top = await rest(640, 0);
  const corner = await rest(viewport.width - 1, viewport.height - 1);
  // back in the middle it stands still
  await p.mouse.move(640, 400);
  await p.waitForTimeout(100);
  const stopped = await cam();
  await p.waitForTimeout(300);
  const still = await cam();
  // about 480 of the canvas's pixels a second: half a second is some 240, give or take the frames
  const some = (d) => Math.abs(d) > 120 && Math.abs(d) < 400;
  check(
    windowed[0] === 0 && windowed[1] === 0 && middle[0] === 0 && middle[1] === 0,
    'the pointer at an edge does nothing in a window, and nothing away from the edges in full screen',
    [windowed, middle],
  );
  check(
    left[0] < 0 &&
      some(left[0]) &&
      left[1] === 0 &&
      right[0] > 0 &&
      some(right[0]) &&
      right[1] === 0 &&
      top[1] < 0 &&
      some(top[1]) &&
      top[0] === 0,
    'in full screen the pointer at the left, right and top edge moves the view that way, at a steady pace',
    [left, right, top],
  );
  check(
    corner[0] > 0 && corner[1] > 0 && some(corner[0]) && some(corner[1]),
    'at a corner it moves both ways',
    corner,
  );
  check(
    stopped[0] === still[0] && stopped[1] === still[1],
    'and stops when the pointer leaves the edge',
    [stopped, still],
  );
  // The pointer gone from the page, as a browser says it: Firefox on a Mac, pressed against the
  // right or the bottom edge, has it one pixel past the page; the menu bar a Mac slides in at
  // the top takes it some way inside.  Where the view goes in the time after.
  const gone = async (x, y, type = 'mouse', time = 500) => {
    await p.mouse.move(640, 400);
    await p.waitForTimeout(100);
    const from = await cam();
    await p.evaluate(
      ([clientX, clientY, pointerType]) =>
        document.documentElement.dispatchEvent(
          new PointerEvent('pointerleave', { clientX, clientY, pointerType }),
        ),
      [x, y, type],
    );
    await p.waitForTimeout(time);
    const to = await cam();
    return [to[0] - from[0], to[1] - from[1]];
  };
  const pastRight = await gone(viewport.width, 400);
  const pastBottom = await gone(640, viewport.height);
  const ontoBar = await gone(640, 30);
  const fromMiddle = await gone(640, 300);
  const finger = await gone(viewport.width - 1, 400, 'touch');
  // back on the page it stops
  await gone(viewport.width, 400, 'mouse', 100);
  await p.mouse.move(700, 420);
  await p.waitForTimeout(100);
  const back = await cam();
  await p.waitForTimeout(300);
  const backStill = await cam();
  check(
    pastRight[0] > 0 &&
      some(pastRight[0]) &&
      pastRight[1] === 0 &&
      pastBottom[1] > 0 &&
      some(pastBottom[1]) &&
      pastBottom[0] === 0 &&
      ontoBar[1] < 0 &&
      some(ontoBar[1]) &&
      ontoBar[0] === 0,
    'the pointer gone past the right or the bottom edge, or onto a bar at the top, keeps the view going that way',
    [pastRight, pastBottom, ontoBar],
  );
  check(
    fromMiddle[0] === 0 &&
      fromMiddle[1] === 0 &&
      finger[0] === 0 &&
      finger[1] === 0 &&
      back[0] === backStill[0] &&
      back[1] === backStill[1],
    'not when it went from the middle or was a finger lifted, and it stops when the pointer is back',
    [fromMiddle, finger, back, backStill],
  );
  const told = await p.evaluate(() =>
    Object.fromEntries(
      information()
        .flatMap(([, rows]) => rows)
        .filter(([name]) => /^Pointer last/.test(name)),
    ),
  );
  check(
    told['Pointer last on the page'] === '700, 420 of 1280 x 800' &&
      told['Pointer last left the page'] === 'at 1280, 400',
    'the Information page says where the pointer was last seen and where it left',
    told,
  );
  // not with the setting off
  await p.evaluate(() => setSetting('edgeScroll', false));
  const switchedOff = await rest(0, 400);
  await p.evaluate(() => setSetting('edgeScroll', true));
  check(
    switchedOff[0] === 0 && switchedOff[1] === 0,
    'not with "move the view at an edge" turned off in our settings window',
    switchedOff,
  );
  // not behind our settings window
  await p.keyboard.press('`');
  const behind = await rest(0, 400);
  await p.keyboard.press('Escape');
  // and it stops when full screen is left with the pointer still at the edge
  await p.mouse.move(0, 400);
  await p.waitForTimeout(200);
  await p.evaluate(() => {
    window.pretendFull = false;
  });
  await p.waitForTimeout(100);
  const leftFull = await cam();
  await p.waitForTimeout(300);
  const after = await cam();
  check(
    behind[0] === 0 && behind[1] === 0 && leftFull[0] === after[0],
    'not while our settings window is open, and no longer once full screen is left',
    [behind, leftFull, after],
  );
  // the clock stops while another window is in front where asked, and goes on after
  await p.evaluate(() => askSpeed(2));
  const awaySpeeds = await p.evaluate(() => {
    const seen = [];
    window.dispatchEvent(new Event('blur'));
    seen.push(window.sc3k.speed);
    window.dispatchEvent(new Event('focus'));
    setSetting('pauseAway', true);
    window.dispatchEvent(new Event('blur'));
    seen.push(window.sc3k.speed);
    window.dispatchEvent(new Event('focus'));
    seen.push(window.sc3k.speed);
    setSetting('pauseAway', false);
    return seen;
  });
  check(
    awaySpeeds.join() === '2,0,2',
    'with "pause while another window is in front" the clock stops on blur and goes on at its speed on focus; not without',
    awaySpeeds,
  );
  // the frame counter
  await p.evaluate(() => setSetting('showFps', true));
  await p.waitForTimeout(700);
  const meter = await p.evaluate(() => {
    const el = document.getElementById('fps');
    const box = el.getBoundingClientRect();
    return {
      hidden: el.hidden,
      words: el.textContent,
      right: Math.round(window.innerWidth - box.right),
    };
  });
  await p.evaluate(() => setSetting('showFps', false));
  const meterGone = await p.evaluate(() => document.getElementById('fps').hidden);
  check(
    !meter.hidden &&
      /^\d+ fps · frame \d+\.\d ms · day \d+\.\d ms$/.test(meter.words) &&
      meter.right === 8 &&
      meterGone,
    'the frame counter shows frames a second, a frame’s and a day’s time in the top right corner, and goes when turned off',
    meter,
  );
  await ctx.close();
}

check(errs.length === 0, 'no errors on the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
