// The order the browser hands the game's files over in must not change the picture.  The page is
// opened twice at Retina scale, once with the files in the listed order and once with the list
// turned round, and Farmsville is looked at where two Prehistoric Llama Shrines stand beside a road
// and a rail line (tiles 18,146 and 18,147): read after the main building file, the holiday filler
// file once turned them into a park lying over both.  See docs/systems/HOLIDAY-NOTES.md.
// usage: python3 serve.py, then node tests/file-order.mjs [page] [output dir]
import { chromium } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const b = await chromium.launch();
const errs = [];

// The page is opened with ?still, movement off: this test compares still pictures.
async function look(backwards) {
  const ctx = await b.newContext({ viewport: { width: 1496, height: 821 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errs.push(m.text());
    }
  });
  p.on('pageerror', (e) => errs.push(String(e)));
  if (backwards) {
    await p.route('**/game-files.json', async (route) => {
      const r = await route.fetch();
      await route.fulfill({ response: r, json: (await r.json()).reverse() });
    });
  }
  await p.goto('http://localhost:8765/' + page_ + '?game&still&invented');
  await p.waitForFunction(() => window.sc3k && window.sc3k.scene && window.sc3k.editor, null, {
    timeout: 180000,
  });
  const frame = () =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const facts = await p.evaluate(() => {
    const s = window.sc3k;
    const assets = s.assets;
    const name = (id) => (assets.occupant(0x57e, id) || new Map()).get(0x64)?.[0];
    return {
      city: s.name,
      records: [0xbd8, 0xfc2, 0xfbb].map(name),
      // the text each names (property 0x6d): the ordinary filler's own
      names: [0xbd8, 0xfc2, 0xfbb].map(
        (id) => (assets.occupant(0x57e, id).get(0x6d) || [[]])[0][2],
      ),
      clashes: assets.clashes || ['not kept'],
      seasonal: assets.seasonal ? assets.seasonal.tkb.size : 0,
      here: s.city.buildings
        .filter((b) => b.x === 18 && (b.y === 146 || b.y === 147))
        .map((b) => b.id),
      // the widest picture either shrine is drawn with, at any zoom and turn: a one-tile filler's
      // is one tile wide
      widest: Math.max(
        ...assets
          .spriteTable(assets.occupant(0x57e, 0xfc2).get(0x67)[0])
          .entries.map((e) => (assets.sprite(e.sprite) || { w: 0 }).w * (e.flag === 2 ? 2 : 1)),
      ),
    };
  });
  const pictures = [];
  for (let z = 0; z < 2; z++) {
    // the two closest zooms
    pictures.push(
      await p.evaluate(async () => {
        const s = window.sc3k;
        const c = document.getElementById('view');
        const [px, py] = s.scene.tileToScreen(18, 147);
        s.cam.x = Math.round(px - c.clientWidth / 2);
        s.cam.y = Math.round(py - c.clientHeight / 2);
        s.dirty = true;
        await new Promise((r) => setTimeout(r, 300));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let h = 2166136261;
        for (let i = 0; i < d.length; i++) {
          h = Math.imul(h ^ d[i], 16777619);
        }
        return { zoom: s.zoom, size: c.width + 'x' + c.height, hash: h >>> 0 };
      }),
    );
    await p.screenshot({
      path: S + '/shots/file-order-' + (backwards ? 'backwards' : 'forwards') + '-' + z + '.png',
    });
    if (!z) {
      await p.click('#zin');
      await frame();
    }
  }
  await ctx.close();
  return { facts, pictures };
}

const f = await look(false);
const r = await look(true);
check(
  f.facts.city === 'Farmsville' &&
    f.facts.here.length === 2 &&
    f.facts.here.every((id) => id === 0xfc2),
  'Farmsville has its two Prehistoric Llama Shrines at 18,146 and 18,147',
  f.facts,
);
for (const [how, a] of [
  ['in the listed order', f],
  ['turned round', r],
]) {
  // the game uses the holiday records all year, under the ordinary names (HOLIDAY-NOTES.md)
  check(
    a.facts.records.join('|') === 'Gingerbread House|Holiday Filler 1|Holiday Filler 2' &&
      a.facts.names.join('|') === [0xbd8, 0xfc2, 0xfbb].join('|'),
    'files ' + how + ': the three fillers are their holiday records under their ordinary names',
    [a.facts.records, a.facts.names],
  );
  check(
    a.facts.seasonal === 3 && !a.facts.clashes.length,
    'files ' + how + ': the three holiday records are kept apart and nothing is stored twice',
    a.facts,
  );
  check(
    a.facts.widest > 0 && a.facts.widest <= 132,
    'files ' + how + ': the shrine is drawn no wider than its tile',
    a.facts.widest,
  );
}
check(
  f.pictures[0].zoom !== f.pictures[1].zoom &&
    JSON.stringify(f.pictures) === JSON.stringify(r.pictures),
  'the picture of the place is the same either way, at two zooms',
  { forwards: f.pictures, backwards: r.pictures },
);
check(!errs.length, 'no errors in the console', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
