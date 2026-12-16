// Litter and the garbage trucks in the browser, at Retina scale.  Farmsville is opened.  As saved
// nothing in it is drawn as a pile of garbage.  With its landfill full and a month gone by, the
// lawns, yards and fields with garbage on them are drawn as the game's piles, the picture of the
// block changes, and the Query tool on one still gives the lawn's own rows.  With a neighbour
// taking the garbage the piles are gone a month later and the block looks as it did.  With
// movement on, a garbage truck is out from the landfill, it is one of the things drawn, and it
// moves; Frankfurt has recycling trucks and garbage trucks out together.
// usage: python3 serve.py, then node tests/litter.mjs [page] [output dir]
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
      window.sc3k.sim.city === window.sc3k.city &&
      window.sc3k.motion &&
      window.sc3k.motion.city === window.sc3k.city,
    label,
    { timeout: 120000 },
  );
  await frame();
};
// bring a place (in tiles, fractions allowed) to the middle, clear of the toolbar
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
// runs the clock to the first of a month, so many times, and has the picture made again
const months = async (count) => {
  await p.evaluate((count) => {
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
  await p.waitForFunction(() => !clock.stale, null, { timeout: 20000 });
  await frame();
};
// How many things the city view draws as a pile of garbage, how many lawns, yards and fields of
// one tile have garbage on them, and where the block with most of those is.
const piles = () =>
  p.evaluate(() => {
    const { city, assets, scene } = window.sc3k;
    const ids = assets.states.get('1:1:100:G');
    const name = assets.occupant(0x57e, ids[0]).get(0x64)[0];
    const out = { drawn: 0, due: 0, spot: null };
    const blocks = new Map();
    for (const item of scene.build()) {
      if (item.ref && item.name === name) {
        out.drawn++;
      }
    }
    for (const lot of city.buildings) {
      if (
        assets.isFiller(lot.id) &&
        (lot.w || 1) === 1 &&
        lot.fam < 8000 &&
        city.litterAt(lot.x, lot.y)
      ) {
        const key = (lot.x >> 3) + ':' + (lot.y >> 3);
        blocks.set(key, (blocks.get(key) || 0) + 1);
      }
      if (assets.isFiller(lot.id) && (lot.w || 1) === 1 && city.litterAt(lot.x, lot.y)) {
        out.due++;
      }
    }
    let best = 0;
    for (const [key, count] of blocks) {
      if (count > best) {
        best = count;
        out.spot = key.split(':').map((v) => v * 8 + 4);
      }
    }
    return out;
  });
// a number for the picture in the middle of the view: it changes when what is drawn there does
const middle = () =>
  p.evaluate(() => {
    const canvas = document.getElementById('view');
    const w = 600;
    const h = 400;
    const px = canvas
      .getContext('2d')
      .getImageData((canvas.width - w) >> 1, (canvas.height - h) >> 1, w, h).data;
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) {
      sum = (sum * 31 + px[i] * 3 + px[i + 1] * 5 + px[i + 2] * 7) >>> 0;
    }
    return sum;
  });

// ----- Farmsville: litter -----
await openCity('Farmsville');
await p.keyboard.press('+');
await p.keyboard.press('+');
await frame();
let found = await piles();
check(found.drawn === 0 && found.due === 0, 'Farmsville as saved has no piles of garbage', found);
// the landfill full to the brim, and the tiles of it that hold nothing taken away
await p.evaluate(() => {
  const { city, sim, editor } = window.sc3k;
  for (let y = 0; y < city.N; y++) {
    for (let x = 0; x < city.N; x++) {
      if (city.zoneAt(x, y) === 17) {
        if (sim.heldAt(x, y)) {
          city.setGarbageWord(x, y, 0x8000 | 32767);
        } else {
          city.setGarbageWord(x, y, 0);
          city.setZone(x, y, 0);
        }
      }
    }
  }
  editor.changes++;
  // the landfill read again from its tiles (garbage-pass.js)
  sim.landfillReread();
});
// a look at a block of homes before anything lies there
const spot = await p.evaluate(() => {
  const { city, assets } = window.sc3k;
  const blocks = new Map();
  let best = null;
  for (const lot of city.buildings) {
    if (assets.isFiller(lot.id) && (lot.w || 1) === 1 && lot.fam >= 3000 && lot.fam < 5000) {
      const key = (lot.x >> 3) + ':' + (lot.y >> 3);
      const count = (blocks.get(key) || 0) + 1;
      blocks.set(key, count);
      if (!best || count > best[1]) {
        best = [key, count];
      }
    }
  }
  return best[0].split(':').map((v) => v * 8 + 4);
});
await show(spot[0], spot[1]);
const cleanLook = await middle();
await p.screenshot({ path: S + '/shots/litter-before.png' });
// garbage finds no room for three months: more of it lies about each month
await months(3);
found = await piles();
const lying = await p.evaluate(() => window.sc3k.sim.trash.lyingTiles);
check(
  lying > 10 && found.drawn > 10 && found.drawn === found.due,
  'with the landfill full, lawns and yards with garbage on them are drawn as piles',
  { lying, ...found },
);
// the block of homes with most of them
check(!!found.spot, 'some of them are by homes and shops', found);
await show(spot[0], spot[1]);
const hereNow = await p.evaluate(([x, y]) => {
  const { city, assets } = window.sc3k;
  return city.buildings.filter(
    (lot) =>
      assets.isFiller(lot.id) &&
      Math.abs(lot.x - x) < 6 &&
      Math.abs(lot.y - y) < 6 &&
      city.litterAt(lot.x, lot.y),
  ).length;
}, spot);
const litteredLook = await middle();
if (hereNow) {
  check(litteredLook !== cleanLook, 'the block looks different with piles in it', hereNow);
} else {
  await show(found.spot[0], found.spot[1]);
}
await show(found.spot[0], found.spot[1]);
await p.screenshot({ path: S + '/shots/litter-piles.png' });

// the Query tool on a littered lawn: the lawn's own rows, none of them a gap
const lawn = await p.evaluate(() => {
  const { city, assets } = window.sc3k;
  const lot = city.buildings.find(
    (b) => assets.isFiller(b.id) && (b.w || 1) === 1 && b.fam < 5000 && city.litterAt(b.x, b.y),
  );
  return lot ? [lot.x, lot.y] : null;
});
check(!!lawn, "there is a home's lawn with garbage on it", lawn);
if (lawn) {
  await show(lawn[0], lawn[1]);
  await p.keyboard.press('0');
  await clickTile(lawn[0], lawn[1]);
  const rows = await queryRows();
  check(rows && rows.length >= 2, 'the Query window opens on a littered lawn', rows);
  await p.screenshot({ path: S + '/shots/litter-query.png' });
  await p.keyboard.press('Escape');
  await p.keyboard.press('1');
}

// a neighbour takes the garbage: the piles go
// (the rest of this month and the next: each square has its turn once in thirty days)
await p.evaluate(() => window.sc3k.sim.setDeal('export', true));
await months(2);
found = await piles();
check(found.drawn === 0 && found.due === 0, 'with a neighbour taking it the piles are gone', found);

// ----- Farmsville: a garbage truck -----
await openCity('Farmsville');
await p.keyboard.press('m');
await frame();
const moving = await p.evaluate(() => window.sc3k.moving);
check(moving, 'movement is on', moving);
// the truck that is out, and where it is
const truck = () =>
  p.evaluate(() => {
    const motion = window.sc3k.motion;
    const car = motion.cars.find((c) => c.truck && c.fade >= 1 && !c.under && !c.last);
    if (!car) {
      return null;
    }
    const at = {};
    motion.where(car, at);
    return { x: at.x, y: at.y, art: car.art, kind: car.truck, n: car.n, round: car.route.length };
  });
await p.waitForFunction(
  () => window.sc3k.motion.cars.some((c) => c.truck && c.fade >= 1 && !c.under && !c.last),
  null,
  { timeout: 30000 },
);
const fleets = await p.evaluate(() =>
  window.sc3k.motion.fleets.map((fleet) => ({
    maker: fleet.maker,
    places: fleet.sites.length,
    want: fleet.want,
    out: window.sc3k.motion.truckCount[fleet.maker] || 0,
  })),
);
check(
  fleets.length === 1 && fleets[0].maker === 15 && fleets[0].places > 0 && fleets[0].want >= 1,
  "Farmsville's landfill sends garbage trucks out",
  fleets,
);
const first = await truck();
check(first && first.art === 11506 && first.round >= 6, 'a garbage truck is on its round', first);
if (first) {
  await show(first.x, first.y);
  // it is among the things drawn over the picture
  const drawn = await p.evaluate(() => {
    const { motion, scene, cam } = window.sc3k;
    const canvas = document.getElementById('view');
    return motion.movers(scene, cam.x, cam.y, cam.x + canvas.width, cam.y + canvas.height).length;
  });
  check(drawn >= 1, 'what moves is drawn round it', drawn);
  await p.screenshot({ path: S + '/shots/litter-truck.png' });
  await p.waitForTimeout(2500);
  const later = await p.evaluate((n) => {
    const motion = window.sc3k.motion;
    const car = motion.cars.find((c) => c.truck && c.n === n);
    if (!car) {
      return null;
    }
    const at = {};
    motion.where(car, at);
    return { x: at.x, y: at.y };
  }, first.n);
  // one that has arrived in the meantime has gone, which is moving too
  check(!later || Math.hypot(later.x - first.x, later.y - first.y) > 0.5, 'and it drives', {
    first,
    later,
  });
}

// ----- Frankfurt: both kinds -----
await openCity('Frankfurt, Germany');
await p.waitForFunction(
  () => {
    const out = window.sc3k.motion.truckCount;
    return out[15] >= 1 && out[16] >= 2;
  },
  null,
  { timeout: 60000 },
);
const both = await p.evaluate(() => {
  const motion = window.sc3k.motion;
  const arts = {};
  for (const car of motion.cars) {
    if (car.truck) {
      arts[car.art] = (arts[car.art] || 0) + 1;
    }
  }
  return {
    arts,
    fleets: motion.fleets.map((fleet) => [fleet.maker, fleet.sites.length, fleet.want]),
  };
});
check(
  both.arts[11506] >= 1 && both.arts[11507] >= 2 && both.fleets.length === 2,
  'Frankfurt has garbage trucks and recycling trucks out',
  both,
);
const recycler = await p.evaluate(() => {
  const motion = window.sc3k.motion;
  const car = motion.cars.find((c) => c.truck === 16 && c.fade >= 1 && !c.under && !c.last);
  if (!car) {
    return null;
  }
  const at = {};
  motion.where(car, at);
  return [at.x, at.y];
});
if (recycler) {
  await show(recycler[0], recycler[1]);
  await p.screenshot({ path: S + '/shots/litter-recycle-truck.png' });
}

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
