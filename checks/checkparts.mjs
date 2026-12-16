// Exercises the moving parts of buildings, without a browser: signs, sails, fountains and the like,
// which the game keeps as separate pictures and sets into a gap in the building's own (parseTail in
// src/formats/tables.js, the part code in src/render/moving-parts.js).
//  1. The game's tables.  Every script names entries its table has, with artwork.  Set where the
//     script says, the first picture of every part falls wholly inside the building's picture, on
//     none of its pixels: it fills a gap and nothing else.  A building's picture and its parts are
//     drawn at the same scale.  Scripts exist for the three nearest zooms only and for all four
//     drawings.
//  2. The scripts.  Each is run for two minutes of the game's time: it only ever shows entries it
//     names, and never stops showing one.  The Corner Grocer's sign goes through its nine pictures
//     in order, one every fifth of a second, round and round.
//  3. The game's cities.  At the three nearest zooms, in all four turns of the view, every building
//     whose table has parts is given them, and its whole picture has no gap left where a part goes;
//     at the two furthest zooms nothing has parts.  Drawn with the gaps left open and the parts
//     painted over them (what the page does while things move), a city is pixel for pixel the
//     picture drawn whole, before anything has moved: the parts sit where they should and stay
//     hidden behind what stands in front.
// usage: node checks/checkparts.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { paintParts, runPart, scriptLists } from '../src/render/moving-parts.js';
import { Scene } from '../src/render/scene.js';
import { Surface } from '../src/render/surface.js';
import { loadAssets } from './render-node.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
let fails = 0;
const must = (ok, what) => {
  if (!ok) {
    fails++;
    if (fails <= 40) {
      console.log('FAIL', what);
    }
  }
  return ok;
};
const isPart = (s) =>
  s.steps.some((t) => t[0] === 'S' || t[0] === 'P') &&
  !s.steps.some((t) => t[0] === 'DA' || t[0] === 'D');
const shows = (s) => {
  const e = new Set();
  for (const t of s.steps) {
    if (t[0] === 'S' || t[0] === 'P') {
      for (let i = 0; i < t[2]; i++) {
        e.add(t[1] + i);
      }
    }
  }
  return e;
};
const mulberry = (a) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ----- 1 and 2: every table of the main set and of each add-on set -----
const tables = new Map();
let scripts = 0;
let pictures = 0;
let filled = 0;
const lists = new Set();
let ran = 0;
let over = 0;
const slips = [];
const grown = new Set();
for (const [set, st] of [['', assets.base], ...assets.sets]) {
  assets.active = set ? [st, assets.base] : [assets.base];
  assets.cache.clear();
  for (const key of st.bin.keys()) {
    const table = assets.spriteTable([0, ...key.split(':').map(Number)]);
    if (!table || !table.scripts.some(isPart)) {
      continue;
    }
    const name = (set ? set + ' ' : '') + key;
    tables.set(name, table);
    for (const s of table.scripts) {
      lists.add(s.when);
    }
    // the list the game takes in the United States (the first, if a table has two)
    const when = scriptLists(table, 'us')[0];
    const seen = new Set();
    for (const s of table.scripts) {
      if (!isPart(s)) {
        must(false, name + ' mixes parts with drawing steps');
        continue;
      }
      scripts++;
      must(
        s.zoom >= 2 && s.zoom <= 4 && s.turn >= 0 && s.turn <= 3,
        name + ' has a script for zoom ' + s.zoom + ' turn ' + s.turn,
      );
      if (s.when === when) {
        seen.add(s.zoom * 4 + s.turn);
      }
      const be = table.entries[s.zoom * 4 + s.turn];
      const base = be && assets.sprite(be.sprite);
      if (!must(base, name + ' has no picture for zoom ' + s.zoom + ' turn ' + s.turn)) {
        continue;
      }
      const k = be.flag === 2 ? 2 : 1;
      const ents = [...shows(s)];
      let first = null;
      for (const e of ents) {
        const en = table.entries[e];
        const f = en && assets.sprite(en.sprite);
        pictures++;
        if (!must(f, name + ' entry ' + e + ' has no artwork')) {
          continue;
        }
        if ((en.flag === 2 ? 2 : 1) !== k) {
          slips.push(name + ' entry ' + e);
        }
        if (!first) {
          first = f;
        }
      }
      if (!first) {
        continue;
      }
      must(s.x % k === 0 && s.y % k === 0, name + ' places a doubled part on a half pixel');
      let on = 0;
      let out = 0;
      let gap = 0;
      for (let j = 0; j < first.h; j++) {
        for (let i = 0; i < first.w; i++) {
          if (!(first.px[j * first.w + i] >>> 24)) {
            continue;
          }
          const X = base.ox + s.x / k + i;
          const Y = base.oy + s.y / k + j;
          if (X < 0 || Y < 0 || X >= base.w || Y >= base.h) {
            out++;
          } else if (base.px[Y * base.w + X] >>> 24) {
            on++;
          } else {
            gap++;
          }
        }
      }
      if (s.when === 'def') {
        must(
          on === 0 && out === 0,
          name +
            ' zoom ' +
            s.zoom +
            ' turn ' +
            s.turn +
            ': the part lands on the building (' +
            on +
            ' pixels) or outside it (' +
            out +
            ')',
        );
      } else if (on || out) {
        over++;
      }
      filled += gap;
      // two minutes of it
      const st2 = {};
      const rnd = mulberry(scripts);
      const may = shows(s);
      let last = -1;
      let ok = true;
      for (let t = 0; t <= 120; t += 0.05) {
        const e = runPart(s, st2, t, { m: 6, d: 15 }, rnd);
        if (e < 0 ? last >= 0 : !may.has(e)) {
          ok = false;
        }
        last = e;
      }
      must(
        ok && (last >= 0 || s.when !== 'def'),
        name +
          ' zoom ' +
          s.zoom +
          ' turn ' +
          s.turn +
          ': the script shows an entry it does not name, or nothing',
      );
      ran++;
    }
    for (let z = 2; z <= 4; z++) {
      for (let r = 0; r < 4; r++) {
        must(seen.has(z * 4 + r), name + ' has no part at zoom ' + z + ' turn ' + r);
      }
    }
  }
}
assets.active = [assets.base];
assets.cache.clear();
// the Corner Grocer's sign
let grocer = null;
{
  const occupant = assets.occupant(0x57e, 149);
  const table = occupant && assets.spriteTable(occupant.get(0x67)[0]);
  const s = table && table.scripts.find((x) => x.zoom === 3 && x.turn === 0);
  if (
    must(
      s && occupant.get(0x64)[0] === 'Corner Grocer',
      'the Corner Grocer should have a part at zoom 3',
    )
  ) {
    const st2 = {};
    const seq = [];
    let last = -2;
    for (let t = 0; t < 6; t += 0.01) {
      const e = runPart(s, st2, t, null, () => 0.5);
      if (e !== last) {
        seq.push([+t.toFixed(2), e]);
        last = e;
      }
    }
    const first = seq.findIndex((q) => q[1] >= 0);
    const run = seq.slice(first, first + 19);
    const f0 = run[0][1];
    must(
      run.every((q, i) => q[1] === f0 + (i % 9)),
      'the sign should go through nine pictures in order, round and round: ' +
        run.map((q) => q[1] - f0).join(' '),
    );
    must(
      run.every((q, i) => i === 0 || Math.abs(q[0] - run[i - 1][0] - 0.2) < 0.011),
      'the sign should change every fifth of a second: ' + run.map((q) => q[0]).join(' '),
    );
    grocer = { pictures: 9, every: 0.2, firstAt: run[0][0] };
  }
}

// ----- 3: the cities -----
const walk = (d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((f) =>
      f.isDirectory()
        ? walk(path.join(d, f.name))
        : /\.(sc3|st3|snr)$/i.test(f.name)
          ? [path.join(d, f.name)]
          : [],
    );
let cities = 0;
let buildings = 0;
let views = 0;
let compared = 0;
let painted = 0;
let gapsFilled = 0;
let withGap = 0;
const kinds = new Map();
for (const file of walk(path.join(root, 'Cities'))) {
  const city = new City(new Uint8Array(fs.readFileSync(file)));
  const nm = path.basename(file);
  assets.use(city.sets);
  const want = city.buildings.filter((building) => {
    const occupant = assets.occupant(building.typ, assets.shownAs(building));
    const key = occupant && occupant.get(0x67);
    const table = key && assets.spriteTable(key[0]);
    return table && table.scripts.some(isPart);
  });
  if (!want.length) {
    continue;
  }
  cities++;
  buildings += want.length;
  for (let zoom = 0; zoom <= 4; zoom++) {
    for (let rot = 0; rot < 4; rot++) {
      // the far zooms and the doubled one: one turn is enough
      if ((zoom < 2 || zoom === 4) && rot) {
        continue;
      }
      const scene = new Scene(city, assets, zoom, rot, {});
      const items = scene.build();
      const with_ = items.filter((item) => item.parts);
      views++;
      if (zoom < 2) {
        must(with_.length === 0, nm + ' zoom ' + zoom + ': nothing should have parts this far out');
        continue;
      }
      must(
        with_.length === want.length,
        nm +
          ' zoom ' +
          zoom +
          ' turn ' +
          rot +
          ': ' +
          with_.length +
          ' buildings have parts, ' +
          want.length +
          ' should',
      );
      for (const item of with_) {
        if (zoom === 3 && rot === 0) {
          kinds.set(item.name, (kinds.get(item.name) || 0) + 1);
        }
        const whole = assets.sprite(item.picture);
        const bare = assets.sprite(item.bare);
        // the whole picture holds the bare one at the same anchor, grown where a part reaches
        // outside it
        const dx = whole ? whole.ox - bare.ox : 0;
        const dy = whole ? whole.oy - bare.oy : 0;
        if (
          !must(
            whole && bare && dx >= 0 && dy >= 0 && whole.w >= bare.w + dx && whole.h >= bare.h + dy,
            nm + ': ' + item.name + ' has no whole picture',
          )
        ) {
          continue;
        }
        if (whole.w !== bare.w || whole.h !== bare.h) {
          grown.add(item.name);
        }
        let lost = 0;
        let more = 0;
        for (let j = 0; j < bare.h; j++) {
          for (let i = 0; i < bare.w; i++) {
            const was = bare.px[j * bare.w + i];
            const is = whole.px[(j + dy) * whole.w + i + dx];
            if (was >>> 24 && is !== was) {
              lost++;
            }
            if (!(was >>> 24) && is >>> 24) {
              more++;
            }
          }
        }
        if (item.parts[0].script.when === 'def') {
          must(
            lost === 0,
            nm +
              ': ' +
              item.name +
              ' zoom ' +
              zoom +
              ' turn ' +
              rot +
              ' changed ' +
              lost +
              " of the building's pixels",
          );
        }
        if (more) {
          gapsFilled++;
        }
      }
      // a window on the building in the middle of the list: whole, against gaps left open and parts
      // painted in
      if (zoom === 3 || (zoom === 2 && rot === 0) || zoom === 4) {
        const item = with_[with_.length >> 1];
        const W = 640;
        const H = 480;
        const x = Math.round(item.cx - W / 2);
        const y = Math.round(item.cy - H * 0.6);
        const a = new Surface(W, H, x, y);
        scene.render(a);
        const b = new Surface(W, H, x, y);
        b.own = new Int32Array(W * H);
        b.gaps = true;
        const vis = scene.render(b);
        const list = scene.parts(vis, 0, new WeakMap());
        let open = 0;
        for (let i = 0; i < W * H; i++) {
          if (a.px[i] !== b.px[i]) {
            open++;
          }
        }
        paintParts(b.px, W, H, x, y, b.own, W, H, x, y, list);
        let diff = 0;
        for (let i = 0; i < W * H; i++) {
          if (a.px[i] !== b.px[i]) {
            diff++;
          }
        }
        must(
          list.length > 0,
          nm +
            ' zoom ' +
            zoom +
            ' turn ' +
            rot +
            ': the window on ' +
            item.name +
            ' should have parts to paint',
        );
        if (open) {
          withGap++;
        }
        must(
          diff === 0,
          nm +
            ' zoom ' +
            zoom +
            ' turn ' +
            rot +
            ': parts painted over the gaps differ from the whole picture in ' +
            diff +
            ' pixels',
        );
        compared++;
        painted += list.length;
      }
    }
  }
}
console.log(
  JSON.stringify({
    tablesWithParts: tables.size,
    scripts,
    lists: [...lists].sort(),
    pictures,
    pixelsFilled: filled,
    scriptsRun: ran,
    seasonalPartsOverTheBuilding: over,
    picturesGrownForParts: [...grown].sort(),
    entriesAtAnotherScale: slips,
    grocer,
    cities,
    buildings,
    views,
    picturesWithGapsFilled: gapsFilled,
    windowsCompared: compared,
    windowsWithGaps: withGap,
    partsPainted: painted,
    kinds: Object.fromEntries([...kinds].sort((a, b) => b[1] - a[1])),
  }),
);
if (fails) {
  console.log(fails + ' failed');
  process.exit(1);
}
console.log('ok');
