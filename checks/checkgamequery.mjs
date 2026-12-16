// The game page's Query window, laid out for everything in a few cities, without a browser
// (game/frame/query-layout.js with the game's own fonts).  For every different thing a city holds
// (each kind of building once, and water, land, roads, rails, trees as they come) the window is
// laid out as the page lays it out and must hold together:
//  1. its shape is one of the game's three and it keeps the game's size for it; where the rows'
//     lines outnumber the room the game gives them, and only there, the game's scroll bar stands
//     beside them (counted: by the reason row, by Replace on a placed building, the rest);
//  2. every text is inside the window's body: right of the strip down its left side, under the
//     title plate, and clear of the right and bottom edges; the rows' texts inside their room and
//     left of the bar;
//  3. no two texts overlap, with the rows scrolled to the top and to the bottom, a label never
//     reaches its value, and the rows' room does not run into the picture, the Replace button,
//     the tick box or the tick at the bottom right;
//  4. the picture is one of the five zooms' and fits the room its shape gives it, and its box is
//     where the game puts it.
// Before the cities, the twelve pictures measured on the longplays: given each one's sizes at the
// five zooms, the window takes the shape, shows the size and puts the box where the film has it.
// And a hospital with Replace laid out as Longplay #1's (part 8; crops of parts 8 and 10): the
// scroll bar, the rows shown and the values' column where the film has them.
// usage: node checks/checkgamequery.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import {
  QUERY_SIZE,
  layoutQuery,
  queryPicture,
  queryPictures,
} from '../src/game/frame/query-layout.js';
import { UiArt } from '../src/gameui/art.js';
import { Paint } from '../src/gameui/paint.js';
import { WHY_ROW, queryAt } from '../src/query/query.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let fails = 0;
const check = checker('columns', () => fails++);

const assets = loadAssets(GAME);
const art = new UiArt();
const textFolder = path.join(GAME, 'Apps/Res/Text/ENGLISH');
for (const name of fs.readdirSync(textFolder)) {
  if (UiArt.wants('game/Apps/Res/Text/ENGLISH/' + name)) {
    art.addFile(
      'game/Apps/Res/Text/ENGLISH/' + name,
      new Uint8Array(fs.readFileSync(path.join(textFolder, name))),
    );
  }
}
const paint = new Paint(art);
const wrap = (font, text, width) => paint.wrap(font, text, width);
const measure = (font, text) => paint.width(font, text);

// The frame's measures (gameui/desk.js): the strip ends at 11, the plate at 34; the tick is 50
// from the right and 37 from the bottom.
const BODY_LEFT = 12;
const BODY_TOP = 35;
const EDGE = 5;

// The film's windows (Longplay #1 at 1920 x 1080, unscaled): the picture as shown, how many times
// smaller or larger the other zooms' are (the zoom shown is given, so that the rest of the five can
// be made from it), the shape, and the box's place and size in the window.
const FILM = [
  // [what, picture shown, its zoom, shape, box x, y, w, h]
  ['a jail, 3 x 3 tiles', [192, 107], 3, 'above', 63, 43, 195, 110],
  ['a hospital, 3 x 3', [96, 67], 2, 'above', 111, 63, 99, 70],
  ['a school, 3 x 3', [96, 61], 2, 'above', 111, 66, 99, 64],
  ['a college, 3 x 3', [96, 72], 2, 'above', 111, 60, 99, 75],
  ['a factory, 3 x 3', [96, 82], 2, 'above', 111, 55, 99, 85],
  ['a warehouse, 3 x 3', [96, 64], 2, 'above', 111, 64, 99, 67],
  ['a studio, 3 x 3', [96, 60], 2, 'above', 111, 66, 99, 63],
  ['a building site, 2 x 2', [64, 71], 2, 'above', 127, 61, 67, 74],
  ['a pumping station, 1 x 1, doubled', [128, 98], 4, 'above', 95, 47, 131, 101],
  ['an oil power plant, 4 x 4', [64, 84], 1, 'beside', 44, 117, 67, 87],
  ['a tower, 3 x 3', [48, 156], 1, 'beside', 52, 81, 51, 159],
  ['a tower, 4 x 4', [64, 167], 1, 'beside', 44, 75, 67, 170],
];
{
  const wrong = [];
  for (const [what, shown, zoom, shape, x, y, w, h] of FILM) {
    // each zoom is twice the one before it
    const sizes = [0, 1, 2, 3, 4].map((z) => [
      Math.round(shown[0] * 2 ** (z - zoom)),
      Math.round(shown[1] * 2 ** (z - zoom)),
    ]);
    const choice = queryPicture(sizes);
    const plan = layoutQuery(
      { what: 'ground', name: 'x', status: '', rows: [] },
      choice.shape,
      sizes[choice.zoom],
      { measure, wrap },
    );
    const box = plan.picture;
    if (
      choice.shape !== shape ||
      choice.zoom !== zoom ||
      box.x !== x ||
      box.y !== y ||
      box.w !== w ||
      box.h !== h
    ) {
      wrong.push([what, choice, box]);
    }
  }
  check(
    wrong.length === 0,
    'the ' +
      FILM.length +
      ' pictures measured on film: each gets the film’s shape, size and box, to the pixel',
    wrong,
  );
}

const cities = ['Berlin, Germany', 'Farmsville', 'Craterville'];
const totals = {
  asked: 0,
  kinds: 0,
  scrolled: 0,
  scrolledWhy: 0,
  scrolledReplace: 0,
  doubled: 0,
  shapes: { plain: 0, above: 0, beside: 0 },
};
const faults = [];
const tallest = { rows: 0, name: '' };
// the first hospital with Replace, for the film's
let hospital = null;
for (const name of cities) {
  const file = ['Cities', 'Cities/Starter Towns', 'Cities/Real Cities']
    .map((folder) => path.join(GAME, folder, name + '.sc3'))
    .find((candidate) => fs.existsSync(candidate));
  if (!file) {
    check(false, name + ' is among the game’s cities');
    continue;
  }
  const city = new City(new Uint8Array(fs.readFileSync(file)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, disasters: false });
  const seen = new Set();
  for (let y = 0; y < city.N; y++) {
    for (let x = 0; x < city.N; x++) {
      const answer = queryAt(sim, x, y, {});
      if (!answer) {
        continue;
      }
      totals.asked++;
      // one of each: the same name, status and labels need not be laid out twice
      const kind = [
        answer.what,
        answer.name,
        answer.status,
        answer.picture ? answer.picture.id : '',
        answer.rows.map((row) => row.id + (row.gap ? '?' : '') + String(row.value).length).join(),
      ].join('|');
      if (seen.has(kind)) {
        continue;
      }
      seen.add(kind);
      totals.kinds++;
      const pictures = answer.picture ? queryPictures(assets, answer.picture) : [];
      const sizes = pictures.map((picture) => {
        const sprite = picture && assets.sprite(picture.name);
        return sprite ? [sprite.w * picture.scale, sprite.h * picture.scale] : null;
      });
      const choice = queryPicture(sizes);
      const shape = choice ? choice.shape : 'plain';
      const plan = layoutQuery(answer, shape, choice && sizes[choice.zoom], { measure, wrap });
      if (choice && pictures[choice.zoom].scale === 2) {
        totals.doubled++;
      }
      totals.shapes[shape]++;
      const fault = (what) =>
        faults.push(name + ' (' + x + ', ' + y + ') ' + answer.name + ': ' + what);
      const [w, h] = QUERY_SIZE[shape];
      if (plan.w !== w || plan.h !== h) {
        fault('size ' + plan.w + ' x ' + plan.h);
      }
      const rows = plan.rows;
      if (!!plan.bar !== rows.lines > rows.fits) {
        fault('bar ' + JSON.stringify(plan.bar) + ' for ' + rows.lines + ' of ' + rows.fits);
      }
      if (plan.bar && answer.rows.some((row) => row.id === WHY_ROW)) {
        totals.scrolledWhy++;
      } else if (plan.bar && plan.replace && !plan.historical) {
        totals.scrolledReplace++;
      } else if (plan.bar) {
        totals.scrolled++;
      }
      if (!hospital && plan.replace && answer.name === 'Hospital') {
        hospital = { answer, plan };
      }
      if (answer.rows.length > tallest.rows) {
        tallest.rows = answer.rows.length;
        tallest.name = answer.name + ' (' + rows.lines + ' lines)';
      }
      // the texts as shown with the rows scrolled to `top`: the rows' lines from it, a room's
      // worth; each row's text must stay in the room and left of the bar
      const shown = (top) =>
        plan.texts
          .filter(
            (text) => text.line === undefined || (text.line >= top && text.line < top + rows.fits),
          )
          .map((text) => ({
            name: text.name,
            x: text.x,
            y: text.y - (text.line === undefined ? 0 : top * rows.pitch),
            w: paint.width(text.font, text.text),
            h: paint.line(text.font),
            row: text.line !== undefined,
          }));
      const right = plan.bar ? plan.bar.x : rows.x + rows.w;
      for (const text of shown(0)) {
        if (text.row && (text.x < rows.x || text.x + text.w > right || text.y < rows.y)) {
          fault(text.name + ' outside the rows: ' + JSON.stringify(text));
        }
      }
      if (rows.first + rows.fits * rows.pitch > rows.y + rows.h + 1) {
        fault('rows room ' + JSON.stringify(rows));
      }
      const boxes = shown(0);
      const tick = { name: 'tick', x: plan.w - 50, y: plan.h - 37, w: 42, h: 32 };
      const fixed = [tick];
      if (plan.picture) {
        fixed.push({ name: 'picture', ...plan.picture });
        // the room in the box's own size, three more than the picture's, and where its middle is
        const room = shape === 'above' ? [273, 115, 160.5, 98] : [115, 235, 77.5, 161];
        const mid = [plan.picture.x + plan.picture.w / 2, plan.picture.y + plan.picture.h / 2];
        if (
          plan.picture.w > room[0] ||
          plan.picture.h > room[1] ||
          Math.abs(mid[0] - room[2]) > 1 ||
          Math.abs(mid[1] - room[3]) > 1
        ) {
          fault('picture ' + JSON.stringify(plan.picture));
        }
      }
      if (plan.replace) {
        fixed.push({
          name: 'replace',
          x: plan.replace.x,
          y: plan.replace.y,
          w: paint.width('title9', art.text('sestringsui', 0x12c)) + 25,
          h: 33,
        });
      }
      if (plan.historical) {
        fixed.push({
          name: 'historical',
          x: plan.historical.x,
          y: plan.historical.y,
          w: 15 + paint.width('main9', assets.queryText.get(0x30)),
          h: 13,
        });
      }
      for (const box of [...boxes, ...fixed]) {
        if (
          box.x < BODY_LEFT ||
          box.y < BODY_TOP ||
          box.x + box.w > plan.w - EDGE ||
          box.y + box.h > plan.h - EDGE
        ) {
          fault(box.name + ' outside the body: ' + JSON.stringify(box));
        }
      }
      const room = { name: 'rows', x: rows.x, y: rows.y, w: rows.w, h: rows.h };
      for (const box of fixed) {
        if (
          box.x < room.x + room.w &&
          room.x < box.x + box.w &&
          box.y < room.y + room.h &&
          room.y < box.y + box.h
        ) {
          fault('the rows over ' + box.name);
        }
      }
      // no two things overlap, with the rows scrolled to the top and to the bottom
      for (const top of new Set([0, Math.max(0, rows.lines - rows.fits)])) {
        const all = [...shown(top), ...fixed];
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) {
            const [m, n] = [all[i], all[j]];
            if (m.x < n.x + n.w && n.x < m.x + m.w && m.y < n.y + n.h && n.y < m.y + m.h) {
              fault(m.name + ' over ' + n.name + (top ? ' (scrolled to the bottom)' : ''));
            }
          }
        }
      }
    }
  }
  console.log(name + ': ' + seen.size + ' different windows');
}
console.log(
  totals.asked +
    ' tiles asked about, ' +
    totals.kinds +
    ' different windows laid out: ' +
    JSON.stringify(totals.shapes) +
    '; scroll bars: ' +
    totals.scrolledReplace +
    ' by Replace on a placed building (as the game), ' +
    totals.scrolledWhy +
    ' by the reason row, ' +
    totals.scrolled +
    ' others; ' +
    totals.doubled +
    ' with the picture at twice its size; most rows: ' +
    tallest.rows +
    ' for ' +
    tallest.name,
);
check(totals.kinds > 300, 'several hundred different windows were laid out', totals.kinds);
check(
  totals.shapes.plain > 0 && totals.shapes.above > 0 && totals.shapes.beside > 0,
  'all three of the game’s shapes come up',
  totals.shapes,
);
check(
  totals.doubled > 0 && totals.doubled < totals.kinds,
  'some pictures are shown at twice their size, as the closest zoom shows them, and some are not',
  totals.doubled,
);
check(
  faults.length === 0,
  'every window keeps the game’s size and holds together',
  faults.slice(0, 12),
);
if (faults.length > 12) {
  console.log('  and ' + (faults.length - 12) + ' more');
}
check(
  totals.scrolledReplace > 0,
  'placed buildings with Replace and many rows take the scroll bar',
  totals.scrolledReplace,
);
// Longplay #1's hospital (part 8; the college and school of part 10 the same): the window 308 x
// 395 with the picture above, the bar 285 to 300 across and 188 to 354 down, the rows' capitals
// from 192 at 14 apart (a text's top here is 3 over its capitals), 11 lines shown, Funding Cost
// on the fifth line after a line left empty, the doctors straight after it (no line left empty),
// the eleventh line the beds' "(Systemwide):" and their number, the values from 150, Replace at
// (16, 357)
if (hospital) {
  const { plan } = hospital;
  const value = plan.texts.find((text) => text.name.startsWith('value'));
  const funding = plan.texts.find((text) => text.text.startsWith('Funding'));
  const got = {
    size: [plan.w, plan.h],
    bar: plan.bar && [plan.bar.x, plan.bar.y, plan.bar.w, plan.bar.h],
    capitals: plan.rows.first + 3,
    fits: plan.rows.fits,
    funding: funding && funding.y + 3,
    // the eleventh line, the last shown: the beds' label's second line and their number
    eleventh: plan.texts
      .filter((text) => text.line === 10)
      .map(
        (text) =>
          text.name.replace(/\d+/, '') + ' ' + (text.name.startsWith('label') ? text.text : ''),
      )
      .join(),
    values: value && value.x,
    replace: plan.replace && [plan.replace.x, plan.replace.y],
  };
  check(
    JSON.stringify(got) ===
      JSON.stringify({
        size: [308, 395],
        bar: [285, 188, 16, 167],
        capitals: 192,
        fits: 11,
        funding: 248,
        eleventh: 'label (Systemwide):,value ',
        values: 150,
        replace: [16, 357],
      }),
    'a hospital with Replace is laid out as on film: bar, rows, values and Replace to the pixel',
    got,
  );
} else {
  check(false, 'a hospital with Replace is among the cities’ buildings');
}
// Longplay #1's college (part 10), its rows as query.js gives them (none of the cities has a
// college): its grade on the tenth line, the eleventh left empty before its Funding Cost (out of
// sight)
if (hospital) {
  const own = [0xc8, 0xca, 0xcc, 0xce].map((id) => ({
    id,
    label: assets.queryText.get(id),
    value: id === 0xce ? 'A' : '1,000',
    tone: '',
  }));
  const funding = hospital.answer.rows.find((row) => row.id === 0x86);
  const answer = {
    ...hospital.answer,
    name: 'College',
    rows: [...hospital.answer.rows.slice(0, 3), ...own, funding],
  };
  const plan = layoutQuery(answer, 'above', [96, 72], { wrap });
  const on = (line) =>
    plan.texts
      .filter((text) => text.line === line)
      .map((text) => text.text)
      .join(' ');
  check(
    /^Grade/.test(on(9)) && on(10) === '' && /^Funding/.test(on(11)) && plan.rows.fits === 11,
    'a college with Replace: its grade the last line shown, an empty line, then Funding Cost, as on film',
    [on(9), on(10), on(11), plan.rows.fits],
  );
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
