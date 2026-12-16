// Exercises build mode without a browser.  On every city with empty level land it lays roads, rail
// and a power line (crossing each other), zones, plants trees, places a building and bulldozes;
// saves; reads the file back; and checks that what was read back is exactly what was built.  Then
// it undoes everything and checks the city is byte for byte what it was.  It also lays a road up
// the first even slope it finds.  Along the way it checks the money: each step takes the game's
// price from the city's funds, the saved file carries the new funds, and nothing is built unpaid.
// usage: node checks/checkedit.mjs [game folder]  (default: game/ at the top of the repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { cityFiles } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
// What a save must keep of a city: its buildings and network pieces, and its zone and tree planes.
const sig = (city) =>
  JSON.stringify([
    city.buildings.map((building) => [
      building.pos,
      building.flags,
      building.fam,
      building.cls,
      building.typ,
      building.id,
    ]),
    city.nets.map((l) => l.map((n) => [n.pos, n.id, n.hi])),
  ]);
// Whether two cities keep the same of all that (the planes compared as bytes: turning them into
// text took a fifth of this check's time).
const sameCity = (a, b) => sig(a) === sig(b) && same(a.zone, b.zone) && same(a.flora, b.flora);
// Road ends that meet nothing, in a square of tiles.  A plain piece runs off the sides its place in
// the final table says, a crossing along the road's line, any other off the sides its artwork
// reaches; a piece whose artwork covers the whole tile cannot be judged and is passed over.
const DIRS = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
];
const FINAL = new Map();
for (const [m, code] of assets.rules.ROAD.final) {
  if (m) {
    FINAL.set(code, m);
  }
}
function sides(editor, p) {
  const rot = p.pos >>> 30;
  const t = FINAL.get((p.id << 8) | rot);
  if (t !== undefined) {
    return t;
  }
  // a crossing: along the road's own line
  if (editor.kindsOf(p.id).length > 1) {
    let m = 0;
    for (let d = 0; d < 4; d++) {
      if (editor.joins('road', p.x, p.y, d)) {
        m |= 1 << d;
      }
    }
    return m;
  }
  const a = editor.artSides(p.id, rot);
  return a === 15 ? null : a;
}
function looseEnds(editor, x0, y0, n) {
  const out = [];
  const road = (x, y) => {
    const p = editor.pieceAt(x, y);
    return p && editor.kindsOf(p.id).includes('road') ? p : null;
  };
  for (let y = y0; y < y0 + n; y++) {
    for (let x = x0; x < x0 + n; x++) {
      const p = road(x, y);
      const m = p ? sides(editor, p) : null;
      if (m === null) {
        continue;
      }
      for (let d = 0; d < 4; d++) {
        if (!(m & (1 << d))) {
          continue;
        }
        const q = road(x + DIRS[d][0], y + DIRS[d][1]);
        const qm = q ? sides(editor, q) : 0;
        if (qm !== null && !(qm & (1 << ((d + 2) & 3)))) {
          out.push(x - x0 + ',' + (y - y0) + ' toward ' + 'WNES'[d]);
        }
      }
    }
  }
  return out;
}
let done = 0;
let noRoom = 0;
let slopes = 0;
let money = 0;
let refusals = 0;
let curveRoads = 0;
// the city where a zone was clicked onto one sloped tile
let zoneSlope = '';
// the city where a zone was dragged over rough ground that the game levels
let zoneLevel = '';
const bad = [];
const tally = {};
for (const f of files) {
  const name = path.basename(f);
  try {
    const city = new City(new Uint8Array(fs.readFileSync(f)));
    assets.use(city.sets);
    const editor = new Editor(city, assets);
    const N = editor.N;
    const raw0 = city.serialize();
    if (!editor.ready) {
      throw new Error('tiling tables not found under ' + root);
    }
    if (!editor.priced) {
      throw new Error(
        assets.costs
          ? 'city funds not found'
          : 'price list (Apps/Sys/SYS.PAK) not found under ' + root,
      );
    }
    // the city's own wide curves: a diagonal road started from each tile of each, in every
    // direction the ground allows, must leave no more road ends meeting nothing around it than
    // there were
    {
      editor.free = true;
      const seen = new Set();
      for (const n of city.nets[0].slice()) {
        const b = editor.curveBlock(n.x, n.y);
        if (!b) {
          continue;
        }
        const k0 = b.tiles[0][1] * N + b.tiles[0][0];
        if (seen.has(k0)) {
          continue;
        }
        seen.add(k0);
        for (const [sx, sy] of b.tiles) {
          for (const [dx, dy] of [
            [1, 1],
            [1, -1],
            [-1, 1],
            [-1, -1],
          ]) {
            for (const first of [0, 1]) {
              const l = editor.lineTiles(
                sx,
                sy,
                sx + 5 * dx + (first ? dx : 0),
                sy + 5 * dy + (first ? 0 : dy),
              );
              if (
                l.tiles
                  .slice(1)
                  .some(
                    ([x, y]) =>
                      !editor.inside(x, y) ||
                      editor.wet(x, y) ||
                      editor.buildingAt(x, y) ||
                      editor.pieceAt(x, y) ||
                      new Set(editor.corners(x, y)).size !== 1,
                  )
              ) {
                continue;
              }
              const before = looseEnds(editor, sx - 9, sy - 9, 19).length;
              if (!editor.layNet('road', l.tiles, l.alongX).ok) {
                continue;
              }
              const after = looseEnds(editor, sx - 9, sy - 9, 19);
              if (after.length > before) {
                throw new Error(
                  'a diagonal road from the wide curve tile ' +
                    sx +
                    ',' +
                    sy +
                    ' toward ' +
                    dx +
                    ',' +
                    dy +
                    ' leaves a road end meeting nothing (' +
                    after.join('; ') +
                    ')',
                );
              }
              curveRoads++;
              editor.undo();
            }
          }
        }
      }
      editor.free = false;
      if (!same(city.serialize(), raw0)) {
        throw new Error('undoing the roads from wide curves does not give back the original bytes');
      }
    }
    const funds0 = city.funds;
    let paid = 0;
    const spent = (n, what) => {
      paid += n;
      must(
        city.funds === funds0 - paid,
        what +
          ' should have cost ' +
          n +
          '; funds are ' +
          city.funds +
          ', expected ' +
          (funds0 - paid),
      );
      money++;
    };
    const free = (x, y) =>
      editor.inside(x, y) &&
      !editor.wet(x, y) &&
      !editor.buildingAt(x, y) &&
      !editor.pieceAt(x, y) &&
      new Set(editor.corners(x, y)).size === 1;
    let X = -1;
    let Y = -1;
    const K = 12;
    find: for (let y = 2; y < N - K - 2; y += 3) {
      for (let x = 2; x < N - K - 2; x += 3) {
        let ok = true;
        for (let j = -1; j <= K && ok; j++) {
          for (let i = -1; i <= K && ok; i++) {
            ok = free(x + i, y + j);
          }
        }
        if (ok) {
          X = x;
          Y = y;
          break find;
        }
      }
    }
    if (X < 0) {
      noRoom++;
      continue;
    }
    const must = (v, what) => {
      if (!v) {
        throw new Error(what);
      }
    };
    const piece = (x, y) => {
      const p = editor.pieceAt(x, y);
      return p ? p.id.toString(16) + '/' + (p.pos >>> 30) : '-';
    };
    const lay = (k, x0, y0, x1, y1) => {
      const l = editor.lineTiles(x0, y0, x1, y1, k);
      const plan = editor.layNet(k, l.tiles, l.alongX);
      must(plan.ok, k + ' refused: ' + (plan.bad[0] || [])[2]);
    };
    lay('road', X, Y + 3, X + 11, Y + 3);
    lay('road', X + 4, Y, X + 4, Y + 11);
    lay('rail', X, Y + 8, X + 11, Y + 8);
    lay('power', X + 9, Y, X + 9, Y + 11);
    lay('road', X, Y + 3, X, Y + 6);
    // tiles that already carry the network are free
    spent(
      12 * 10 + 11 * 10 + 12 * 10 + 12 * 5 + 3 * 10,
      'two roads, a rail line, a power line and a road spur',
    );
    // the pieces the game's own tables give for these joins
    const want = {
      road: [
        [X + 4, Y + 3, '2b/0'],
        [X + 2, Y + 3, '1d/0'],
        [X + 4, Y + 1, '1d/1'],
        [X + 11, Y + 3, '2bd9/1'],
        [X + 4, Y, '2bd9/0'],
        [X, Y + 3, '2bc3/3'],
        [X, Y + 6, '2bd9/2'],
      ],
      cross: [
        [X + 4, Y + 8, '45/1'],
        [X + 9, Y + 3, '43/0'],
        [X + 9, Y + 8, '47/0'],
      ],
      rail: [
        [X + 2, Y + 8, '2c/0'],
        [X, Y + 8, '4652/2'],
        [X + 11, Y + 8, '4652/0'],
      ],
      power: [
        [X + 9, Y + 5, '5c/1'],
        [X + 9, Y + 7, 'f/0'],
        [X + 9, Y + 6, '5c/1'],
        [X + 9, Y, '2735/0'],
        [X + 9, Y + 11, '2735/2'],
      ],
    };
    for (const k in want) {
      for (const [x, y, p] of want[k]) {
        must(
          piece(x, y) === p,
          k + ' piece at ' + (x - X) + ',' + (y - Y) + ' is ' + piece(x, y) + ', expected ' + p,
        );
        tally[k] = (tally[k] || 0) + 1;
      }
    }
    must(editor.zone(editor.rectTiles(X + 5, Y + 4, X + 8, Y + 7), 2) === 16, 'zone');
    must(city.zoneAt(X + 6, Y + 5) === 2 && city.zoneAt(X + 4, Y + 5) === 0, 'zone plane');
    spent(16 * 20, '16 tiles of medium residential');
    const grove = editor.rectTiles(X + 10, Y + 4, X + 11, Y + 7);
    const was = grove.map(([x, y]) => city.floraAt(x, y));
    const room = was.filter((v) => (v & 15) < 6).length;
    must(editor.plant(grove) === room, 'trees');
    grove.forEach(([x, y], i) =>
      must(
        city.floraAt(x, y) ===
          (was[i] ? ((was[i] & 15) < 6 ? was[i] + 1 : was[i]) : (city.floraAt(x, y) & 0xf0) | 1) &&
          city.floraAt(x, y) >> 4 >= 2 &&
          city.floraAt(x, y) >> 4 <= 4,
        'tree size',
      ),
    );
    spent(room * 3, 'trees');
    const cat = editor.catalogue();
    const item =
      cat.find((i) => i.w === 3 && i.d === 3 && i.group === 'City services') ||
      cat.find((i) => i.w === 3 && i.d === 3);
    must(editor.whyNotBuild(item, X + 5, Y + 4) === null, 'building refused');
    // trees in the way are cleared at the bulldozer's price a tile (docs/systems/PARKS-NOTES.md)
    const inTheWay = editor
      .footprint(item, X + 5, Y + 4)
      .filter(([x, y]) => city.floraAt(x, y)).length;
    must(editor.build(item, X + 5, Y + 4) === null, 'build');
    must(editor.buildingAt(X + 7, Y + 6) && editor.whyNotBuild(item, X + 6, Y + 5), 'footprint');
    spent((assets.costs.place.get(item.fam) || 0) + inTheWay * 5, item.name);
    must(
      typeof editor.planNet('road', [[X + 6, Y + 5]], true).bad[0][2] === 'string',
      'road through a building allowed',
    );
    must(editor.bulldoze(editor.rectTiles(X + 10, Y + 3, X + 11, Y + 5)) === 6, 'bulldoze');
    must(!city.floraAt(X + 10, Y + 4) && city.floraAt(X + 10, Y + 6), 'bulldozed trees');
    must(
      piece(X + 9, Y + 3) === '43/0' &&
        piece(X + 8, Y + 3) === '1d/0' &&
        piece(X + 10, Y + 3) === '-',
      'after bulldozing the road end',
    );
    spent(6 * 5, 'bulldozing six tiles');
    // a zone goes over a plain power line, taking it away at the demolition price, but not over a
    // power line crossing a rail line (SIMRCI.DLL CanZone, 0x1003559f)
    must(
      editor.zone(editor.rectTiles(X + 8, Y + 10, X + 10, Y + 11), 2) === 6,
      'a zone over a power line',
    );
    must(
      !editor.pieceAt(X + 9, Y + 10) &&
        !editor.pieceAt(X + 9, Y + 11) &&
        editor.pieceAt(X + 9, Y + 9) &&
        city.zoneAt(X + 9, Y + 11) === 2,
      'the power line under the zone',
    );
    spent(6 * 20 + 2 * 5, 'six tiles of zone, two of them over a power line');
    must(editor.zone([[X + 9, Y + 8]], 2) === 0, 'a zone over a rail line crossed by power');
    // a zone clicked onto one sloped tile is refused; dragged over it with a flat one, only the
    // flat one takes it and only it is paid for (PlaceZone zones no tile left sloped)
    if (!zoneSlope) {
      for (let y = 1; y < N - 2 && !zoneSlope; y++) {
        for (let x = 1; x < N - 2 && !zoneSlope; x++) {
          if (
            editor.canZone(x, y) &&
            editor.canZone(x + 1, y) &&
            !city.zoneAt(x, y) &&
            !city.zoneAt(x + 1, y) &&
            new Set(editor.corners(x, y)).size > 1 &&
            new Set(editor.corners(x + 1, y)).size === 1
          ) {
            must(editor.zone([[x, y]], 1) === 0, 'one sloped tile zoned by a click');
            must(
              editor.zone(
                [
                  [x, y],
                  [x + 1, y],
                ],
                1,
              ) === 1 &&
                !city.zoneAt(x, y) &&
                city.zoneAt(x + 1, y) === 1,
              'a drag over a sloped tile and a flat one',
            );
            spent(10, 'one tile of light zone');
            zoneSlope = name;
          }
        }
      }
    }
    // a zone dragged over open rough ground: the rough tiles inside its outer ring are levelled
    // (SetupZone) and every tile zoned is flat and dry
    if (!zoneLevel) {
      for (let y = 1; y < N - 7 && !zoneLevel; y += 3) {
        for (let x = 1; x < N - 7 && !zoneLevel; x += 3) {
          const rect = editor.rectTiles(x, y, x + 5, y + 5);
          if (
            !rect.every(
              ([a, b]) =>
                editor.canZone(a, b) &&
                !city.zoneAt(a, b) &&
                !editor.pieceAt(a, b) &&
                !editor.pipeAt(a, b) &&
                !editor.subwayAt(a, b),
            )
          ) {
            continue;
          }
          const plan = editor.zonePlan(rect, 1);
          if (!plan.land.size) {
            continue;
          }
          const before = funds0 - paid;
          const count = editor.zone(rect, 1);
          must(count === plan.todo.length, 'levelled zone count ' + count);
          for (const [a, b] of rect) {
            if (city.zoneAt(a, b)) {
              must(
                new Set(editor.corners(a, b)).size === 1 && !editor.touchesWater(a, b),
                'a zoned tile left sloped or wet at ' + a + ',' + b,
              );
            }
          }
          spent(count * 10, 'a levelled zone of ' + count + ' tiles');
          must(city.funds === before - count * 10, 'levelled zone price');
          zoneLevel = name;
        }
      }
    }
    // save, read back, compare
    const out = city.toFile();
    const c2 = new City(out);
    must(sameCity(c2, city), 'the saved file reads back differently');
    must(same(c2.serialize(), c2.raw), 'saved file does not rebuild to itself');
    must(c2.funds === funds0 - paid, 'the saved file has funds ' + c2.funds);
    const nb = c2.buildings[c2.buildings.length - 1];
    must(
      nb.id === item.id &&
        nb.x === X + 5 &&
        nb.y === Y + 4 &&
        nb.w === 3 &&
        nb.d === 3 &&
        nb.fam === item.fam,
      'new building record',
    );
    new Editor(c2, assets); // the index must build on the re-read city
    while (editor.undo()) {
      // back to the start
    }
    must(same(city.serialize(), raw0), 'undoing everything does not give back the original bytes');
    must(city.funds === funds0, 'undo did not give the money back');
    while (editor.redo()) {
      // forward to the end
    }
    must(sameCity(city, c2) && city.funds === c2.funds, 'redo');
    while (editor.undo()) {
      // back to the start
    }
    // a city with $9 can afford none of this, and with free building on nothing is charged
    city.funds = 9;
    const one = [[X + 1, Y + 1]];
    const no = editor.layNet('road', one, true);
    must(
      !no.ok && /^not enough money/.test(no.why) && !editor.pieceAt(X + 1, Y + 1),
      'a road was laid without the money',
    );
    must(
      editor.zone(one, 1) === 0 && city.zoneAt(X + 1, Y + 1) === 0,
      'a zone was laid without the money',
    );
    must(
      /^not enough money/.test(editor.build(item, X + 5, Y + 4)) &&
        !editor.buildingAt(X + 5, Y + 4),
      'a building went up without the money',
    );
    must(city.funds === 9, 'a refused step took money');
    editor.free = true;
    must(
      editor.layNet('road', one, true).ok && editor.pieceAt(X + 1, Y + 1) && city.funds === 9,
      'free building charged money',
    );
    editor.undo();
    editor.free = false;
    city.funds = funds0;
    refusals += 3;
    // diagonal runs: a road off a straight stretch and a rail line, the pieces the game's simple
    // rules give; a power line dragged off its line turns one corner instead (NETS.power.turns)
    {
      editor.free = true;
      lay('road', X, Y + 1, X + 3, Y + 1);
      const d = editor.lineTiles(X + 3, Y + 1, X + 9, Y + 7);
      must(
        d.diagonal &&
          d.alongX === null &&
          d.tiles.length === 13 &&
          same(d.tiles[12], [X + 9, Y + 7]) &&
          same(d.tiles[1], [X + 4, Y + 1]),
        'the path of a diagonal drag',
      );
      must(
        same(editor.lineTiles(X, Y, X + 7, Y + 2).tiles[7], [X + 7, Y]) &&
          same(editor.lineTiles(X, Y, X + 1, Y + 5).tiles[5], [X, Y + 5]),
        'a drag near an axis should stay straight',
      );
      lay('road', X + 3, Y + 1, X + 9, Y + 7);
      lay('rail', X, Y + 4, X + 5, Y + 9);
      lay('power', X + 6, Y, X + 11, Y + 4);
      const diag = [
        [X + 3, Y + 1, '36bb/1'],
        [X + 4, Y + 1, '36ba/1'],
        [X + 3, Y + 2, '36bc/1'],
        [X + 4, Y + 2, '36bd/1'],
        [X + 5, Y + 2, '23/0'],
        [X + 5, Y + 3, '23/2'],
        [X + 9, Y + 6, '23/0'],
        [X + 9, Y + 7, '7cf/2'],
        [X + 1, Y + 4, '32/0'],
        [X + 1, Y + 5, '32/2'],
        [X + 5, Y + 8, '32/0'],
        [X + 6, Y, '2734/2'],
        [X + 7, Y, '5c/0'],
        [X + 10, Y, 'e/0'],
        [X + 11, Y, '14/0'],
        [X + 11, Y + 1, '5c/1'],
        [X + 11, Y + 4, '2735/2'],
      ];
      for (const [x, y, p] of diag) {
        must(
          piece(x, y) === p,
          'diagonal piece at ' + (x - X) + ',' + (y - Y) + ' is ' + piece(x, y) + ', expected ' + p,
        );
        tally.diagonal = (tally.diagonal || 0) + 1;
      }
      must(
        editor.bulldoze([[X + 7, Y + 5]]) === 1 &&
          piece(X + 7, Y + 4) === '4654/2' &&
          piece(X + 8, Y + 5) === '2bd9/0' &&
          !looseEnds(editor, X, Y, 14).length,
        'cutting a diagonal road should leave a diagonal end and a short stub, got ' +
          piece(X + 7, Y + 4) +
          ' and ' +
          piece(X + 8, Y + 5) +
          ' ' +
          looseEnds(editor, X, Y, 14).join('; '),
      );
      tally.diagonal += 2;
      must(
        typeof editor.planNet('rail', editor.lineTiles(X + 9, Y + 2, X + 5, Y + 6).tiles, null)
          .bad[0][2] === 'string',
        'a diagonal across a diagonal should be refused',
      );
      const c3 = new City(city.toFile());
      must(sameCity(c3, city), 'the file with diagonals reads back differently');
      while (editor.undo()) {
        // back to the start
      }
      editor.free = false;
      must(
        same(city.serialize(), raw0),
        'undoing the diagonals does not give back the original bytes',
      );
    }
    // wide curves: where a straight road turns into a diagonal the game's complex rules put a 2 x 2
    // curve (one tile of it new, inside the bend).  A road that joins the curve, or a bulldozer on
    // it, takes the curve apart and everything still meets.
    {
      editor.free = true;
      lay('road', X, Y + 1, X + 3, Y + 1);
      lay('road', X + 3, Y + 1, X + 9, Y + 7);
      const block = [
        [X + 3, Y + 1],
        [X + 4, Y + 1],
        [X + 3, Y + 2],
        [X + 4, Y + 2],
      ];
      const whole = () =>
        block.map(([x, y]) => piece(x, y)).join(' ') === '36bb/1 36ba/1 36bc/1 36bd/1';
      const curved = () => block.some(([x, y]) => /^36[bc]/.test(piece(x, y)));
      const meets = (what) => {
        const e = looseEnds(editor, X, Y, 14);
        must(!e.length, what + ': a road end meets nothing at ' + e.join('; '));
        tally.curve = (tally.curve || 0) + 1;
      };
      must(whole(), 'a straight road turning diagonal should get a wide curve');
      meets('a wide curve');
      for (const [x0, y0, x1, y1] of [
        [4, 2, 1, 5],
        [3, 2, 0, 5],
        [3, 1, 0, 4],
        [4, 1, 1, 4],
        [3, 5, 3, 3],
        [4, 0, 4, 0],
        [2, 4, 4, 4],
        [7, 1, 6, 1],
      ]) {
        const what =
          'a road from ' + x0 + ',' + y0 + ' to ' + x1 + ',' + y1 + ' beside a wide curve';
        lay('road', X + x0, Y + y0, X + x1, Y + y1);
        if (x0 === 2 || x0 === 7) {
          must(whole(), what + ' should leave the curve alone');
        } else {
          must(
            !curved(),
            what +
              ' should take the curve apart, got ' +
              block.map(([x, y]) => piece(x, y)).join(' '),
          );
        }
        meets(what);
        const c4 = new City(city.toFile());
        must(sameCity(c4, city), what + ': the file reads back differently');
        editor.undo();
        must(whole(), what + ': undo should bring the curve back');
      }
      for (const [x, y] of block) {
        must(
          editor.bulldoze([[x, y]]) === 1 && !curved(),
          'bulldozing a tile of a wide curve should take it apart',
        );
        meets('bulldozing a tile of a wide curve');
        editor.undo();
        must(whole(), 'undo should bring the curve back');
      }
      while (editor.undo()) {
        // back to the start
      }
      editor.free = false;
      must(
        same(city.serialize(), raw0),
        'undoing the wide curves does not give back the original bytes',
      );
    }
    // a road straight up an even slope, if the map has one
    slope: for (let y = 2; y < N - 6; y++) {
      for (let x = 2; x < N - 2; x++) {
        const run = [0, 1, 2, 3, 4].map((i) => [x, y + i]);
        // clear of the water: a dip to its level gets a bridge
        if (
          !run.every(
            ([a, b]) =>
              !editor.touchesWater(a, b) && !editor.buildingAt(a, b) && !editor.pieceAt(a, b),
          )
        ) {
          continue;
        }
        const h = run.map(([a, b]) => editor.corners(a, b));
        const flat = (q) => q.every((v) => v === q[0]);
        const up = (q) =>
          q[0] === q[1] &&
          q[2] === q[3] &&
          Math.abs(q[0] - q[2]) >= 1 &&
          Math.abs(q[0] - q[2]) <= 2;
        if (!(flat(h[0]) && up(h[1]) && up(h[2]) && flat(h[4]))) {
          continue;
        }
        if (!(up(h[3]) || flat(h[3]))) {
          continue;
        }
        const plan = editor.layNet('road', run, false);
        must(plan.ok, 'slope road refused: ' + (plan.bad[0] || [])[2]);
        const ids = run.map(([a, b]) => editor.pieceAt(a, b).id);
        must(
          [0x2bc1, 0x1f].includes(ids[1]) && [0x2bc1, 0x1f].includes(ids[2]),
          'slope pieces ' + ids.map((v) => v.toString(16)),
        );
        must(new City(city.toFile()).nets[0].length === city.nets[0].length, 'slope save');
        editor.undo();
        slopes++;
        break slope;
      }
    }
    must(same(city.serialize(), raw0), 'not back to the original at the end');
    done++;
  } catch (e) {
    bad.push(name + ': ' + e.message);
  }
}
if (!zoneSlope) {
  bad.push('no city had a sloped tile to click a zone onto');
}
if (!zoneLevel) {
  bad.push('no city had open rough ground for a zone to level');
}
console.log(
  'files',
  files.length,
  'edited, saved, re-read and undone cleanly',
  done,
  'no empty 14 x 14 patch',
  noRoom,
  'slope roads laid',
  slopes,
  'pieces checked against the game tables',
  JSON.stringify(tally),
  'diagonal roads started from wide curves in the saved cities',
  curveRoads,
  'payments checked',
  money,
  'refusals for lack of money',
  refusals,
  'one sloped tile refused a clicked zone in',
  zoneSlope || 'no city',
  'bad',
  bad,
);
// anything in bad is a failure: say so in the exit code, for run.mjs and npm run check
if (bad.length) {
  process.exitCode = 1;
}
