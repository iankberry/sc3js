// The frame round the city on the game page, without a browser: the rule that lays it out
// (game/frame/frame-layout.js) against the game's own pictures and lists.
//  1. Every size.  At the game's sizes and the sizes of today's screens, and at every size in
//     between in steps, each piece is inside the screen and on its edge, none overlaps another,
//     the city has the rest, and the toolbar column's pictures cover it from the top of the
//     screen to the small map with no row left bare.
//  2. The game's three sets.  At 1024 x 768 the column is the top piece, the column picture and
//     the foot with no filling (97 + 417 + 96 less its 6 see-through rows is the 604 above the
//     small map); at 800 x 600 the column picture and the small foot; at 640 x 480 the short
//     column alone.  Each bar's left piece is as wide and as tall as the rule takes it to be.
//  3. The toolbar's list (MenuItem.INI): 90 commands, 109 buttons, 21 menus; nine root buttons;
//     in both sets of pictures every root's open menu has a picture that fits on the column
//     where the rule puts it, as many places for buttons as the list gives the menu, and at each
//     place the menu's own drawing is the button's picture (so the measured places are right).
//  4. The bars.  In each of the three the ticker's black is where the rule says, the fields are
//     left of pause, and pause, play, the lights and Query lie inside the piece, side by side (the
//     lights' glow reaches two rows up under pause and play).
//  5. The keys (Apps/Res/Hotkeys/ENGLISH.IXF): the city view's list is read; P alone is command
//     24, Ctrl + S 30, Alt + F4 102, which is how the three flags are told apart.
// usage: node checks/checkframe.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT_MENU, parseMenuItems } from '../src/formats/menu-items.js';
import { parsePak } from '../src/formats/settings.js';
import {
  BAR_FILL,
  BAR_PIECE,
  COLUMN_W,
  MAP_H,
  MAP_W,
  MENU_BUTTON,
  METER_H,
  METER_W,
  ROOTS,
  TAB,
  frameLayout,
} from '../src/game/frame/frame-layout.js';
import { UiArt } from '../src/gameui/art.js';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let fails = 0;
const check = checker('columns', () => fails++);

const art = new UiArt();
for (const folder of ['Apps/Res/UI/Shared', 'Apps/Res/Hotkeys']) {
  for (const name of fs.readdirSync(path.join(GAME, folder))) {
    const file = 'game/' + folder + '/' + name;
    if (UiArt.wants(file) && !fs.statSync(path.join(GAME, folder, name)).isDirectory()) {
      art.addFile(file, new Uint8Array(fs.readFileSync(path.join(GAME, folder, name))));
    }
  }
}
const pak = parsePak(new Uint8Array(fs.readFileSync(path.join(GAME, 'Apps/Sys/SYS.PAK'))));
const items = parseMenuItems(pak.get('menuitem.ini'));

// a pixel of a decoded picture as [red, green, blue, alpha]
const pixel = (picture, x, y) => {
  const value = picture.px[y * picture.w + x];
  return [value & 255, (value >> 8) & 255, (value >> 16) & 255, value >>> 24];
};
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// ----- 1. every size -----
const SIZES = [
  [640, 480],
  [800, 600],
  [1024, 768],
  [1512, 982],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
];
// what is wrong with the layout at a size, or ''
function wrong(W, H) {
  const { column, map, meter, bar, city } = frameLayout(W, H);
  const inside = (r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H;
  if (![column, map, meter, bar, city].every(inside)) {
    return 'a piece leaves the screen';
  }
  if (
    column.x + column.w !== W ||
    column.y !== 0 ||
    column.w !== COLUMN_W ||
    map.x + map.w !== W ||
    map.y + map.h !== H ||
    map.w !== MAP_W ||
    map.h !== MAP_H ||
    meter.x + meter.w !== map.x ||
    meter.y + meter.h !== H ||
    meter.w !== METER_W ||
    meter.h !== METER_H ||
    bar.x !== 0 ||
    bar.y + bar.h !== H ||
    bar.x + bar.w !== meter.x ||
    column.y + column.h !== map.y
  ) {
    return 'a piece is off its edge';
  }
  const pieces = [column, map, meter, bar];
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      if (overlap(pieces[i], pieces[j])) {
        return 'pieces ' + i + ' and ' + j + ' overlap';
      }
    }
  }
  if (city.x !== 0 || city.y !== 0 || city.w !== column.x || city.h !== bar.y) {
    return 'the city has not the rest';
  }
  // every row of the column down to the small map is covered by a solid row of a picture
  const covered = new Uint8Array(column.h);
  for (const piece of column.pieces) {
    const picture = art.picture(piece.file, piece.number);
    if (!picture) {
      return 'a picture is missing';
    }
    for (let row = 0; row < Math.min(piece.rows, picture.h); row++) {
      if (piece.y + row < column.h && pixel(picture, 48, row)[3] >= 128) {
        covered[piece.y + row] = 1;
      }
    }
  }
  const bare = covered.indexOf(0);
  if (bare >= 0) {
    return 'row ' + bare + ' of the column is bare';
  }
  // the repeated pieces of the bar reach from the left piece to the meter
  const fills = bar.fills.slice().sort((a, b) => a - b);
  if (bar.w > bar.kind.w) {
    if (!fills.length || fills[0] > bar.kind.w || fills[fills.length - 1] + BAR_FILL.w !== bar.w) {
      return 'the bar is not filled to the meter';
    }
    for (let i = 1; i < fills.length; i++) {
      if (fills[i] - fills[i - 1] !== BAR_FILL.w) {
        return 'the bar’s filling has a gap';
      }
    }
  }
  return '';
}
const named = SIZES.map(([W, H]) => [W + ' x ' + H, wrong(W, H)]);
check(
  named.every(([, why]) => !why),
  'at ' +
    SIZES.map((s) => s.join(' x ')).join(', ') +
    ' every piece is on its edge, none overlaps, the column is covered',
  named.filter(([, why]) => why),
);
let swept = 0;
const bad = [];
for (let W = 640; W <= 3840; W += 37) {
  for (let H = 480; H <= 2160; H += 29) {
    swept++;
    const why = wrong(W, H);
    if (why && bad.length < 5) {
      bad.push([W, H, why]);
    }
  }
}
check(!bad.length, 'and at ' + swept + ' sizes in between', bad);

// ----- 2. the game's three sets -----
const at = (W, H) => frameLayout(W, H);
const tops = (layout) =>
  layout.column.pieces.map((piece) => piece.number.toString(16) + '@' + piece.y);
check(
  tops(at(1024, 768)).join() === 'fffd@0,ffff@97,fffe@514' && at(1024, 768).column.top === 97,
  '1024 x 768: the top piece, the column picture at 97 and the foot at 514, no filling',
  tops(at(1024, 768)),
);
check(
  tops(at(800, 600)).join() === 'ffff@0,fffe@417' && at(800, 600).column.set.h === 417,
  '800 x 600: the column picture from the top and the small foot at 417',
  tops(at(800, 600)),
);
check(
  tops(at(640, 480)).join() === 'ffff@0' && at(640, 480).column.set.h === 334,
  '640 x 480: the short column alone',
  tops(at(640, 480)),
);
check(
  tops(at(1920, 1080)).join() ===
    'fffd@0,ffff@97,' +
      [514, 546, 578, 610, 642, 674, 706, 738, 770, 802].map((y) => 'fffc@' + y).join() +
      ',fffe@826',
  '1920 x 1080: the foot at 826, as on film, and filling from 514',
  tops(at(1920, 1080)),
);
const barSizes = [
  [640, 440, 64],
  [800, 600, 56],
  [1024, 824, 64],
].map(([W, w, h]) => {
  const { kind } = at(W, 768).bar;
  const piece = art.picture(kind.file, BAR_PIECE);
  return [W, piece && piece.w === w && piece.h === h && kind.w === w && kind.h === h];
});
check(
  barSizes.every(([, ok]) => ok),
  'the bar’s left piece is 440 x 64 at 640 wide, 600 x 56 at 800, 824 x 64 from 1024',
  barSizes,
);

// ----- 3. the toolbar's list and its pictures -----
check(
  items.commands.size === 90 && items.buttons.size === 109 && items.menus.size === 21,
  'MenuItem.INI: 90 commands, 109 buttons, 21 menus',
  [items.commands.size, items.buttons.size, items.menus.size],
);
const root = items.menus.get(ROOT_MENU);
check(
  root && root.buttons.length === ROOTS,
  'the root menu has nine buttons',
  root && root.buttons,
);
// how far a button's own picture (its normal state) is from the menu's drawing at a place: the
// mean difference of a colour's part over the button's solid pixels
function apart(menu, button, top) {
  let sum = 0;
  let count = 0;
  for (let y = 0; y < MENU_BUTTON.h; y++) {
    for (let x = 0; x < MENU_BUTTON.w; x++) {
      const b = pixel(button, MENU_BUTTON.w + x, y);
      const m = pixel(menu, MENU_BUTTON.x + x, top + y);
      if (b[3] >= 128 && m[3] >= 128) {
        sum += Math.abs(b[0] - m[0]) + Math.abs(b[1] - m[1]) + Math.abs(b[2] - m[2]);
        count++;
      }
    }
  }
  return count ? sum / count / 3 : 999;
}
for (const [name, layout] of [
  ['tall', at(1024, 768)],
  ['short', at(640, 480)],
]) {
  const set = layout.column.set;
  const column = art.picture(set.file, set.column);
  const wrongs = [];
  let buttons = 0;
  let worst = 0;
  for (let number = 1; number <= ROOTS; number++) {
    const tab = set.tab[number - 1];
    if (tab < 0 || tab + TAB.h > set.solid || TAB.x + TAB.w > COLUMN_W) {
      wrongs.push('root ' + number + ' is off the column');
    }
    const button = items.buttons.get(root.buttons[number - 1]);
    const menu = button.menu ? items.menus.get(button.menu) : null;
    if (!menu) {
      continue;
    }
    const picture = art.picture(set.file, (0x10000003 | (number << 16)) >>> 0);
    const top = set.menu[number - 1];
    if (!picture || picture.w !== COLUMN_W || top === null || top + picture.h > column.h) {
      wrongs.push('root ' + number + ': no menu picture that fits');
      continue;
    }
    const places = set.buttons[number - 1];
    if (places.length !== menu.buttons.length) {
      wrongs.push(
        'root ' + number + ': ' + places.length + ' places, ' + menu.buttons.length + ' buttons',
      );
      continue;
    }
    menu.buttons.forEach((id, index) => {
      const own = art.picture(set.file, id);
      if (!own || own.w !== 4 * MENU_BUTTON.w || own.h !== MENU_BUTTON.h) {
        wrongs.push('button ' + id.toString(16) + ' has no picture of four states');
        return;
      }
      if (places[index] + MENU_BUTTON.h > picture.h) {
        wrongs.push('button ' + id.toString(16) + ' is off its menu');
        return;
      }
      buttons++;
      const far = apart(picture, own, places[index]);
      worst = Math.max(worst, far);
      if (far > 16) {
        wrongs.push(
          'button ' +
            id.toString(16) +
            ' is not drawn at ' +
            places[index] +
            ' (' +
            far.toFixed(1) +
            ')',
        );
      }
    });
  }
  check(
    !wrongs.length && buttons === 54,
    'the ' +
      name +
      ' set: every root on the column, every menu’s picture fits, and each of the 54 buttons is drawn where the rule puts it (worst ' +
      worst.toFixed(1) +
      ' of 255 apart)',
    [buttons, wrongs.slice(0, 6)],
  );
}

// ----- 4. the bars -----
for (const W of [640, 800, 1024]) {
  const { kind } = at(W, 768).bar;
  const piece = art.picture(kind.file, BAR_PIECE);
  const [tx, ty, tw, th] = kind.ticker;
  let black = 0;
  for (let y = ty; y < ty + th; y++) {
    for (let x = tx; x < tx + tw; x++) {
      const [r, g, b] = pixel(piece, x, y);
      black += r + g + b === 0 ? 1 : 0;
    }
  }
  const outside = [
    pixel(piece, tx - 2, ty + 4),
    pixel(piece, tx + tw + 1, ty + 4),
    pixel(piece, tx + 4, ty - 2),
    pixel(piece, tx + 4, ty + th + 1),
  ].every(([r, g, b]) => r + g + b > 0);
  const boxes = [
    { x: kind.pause[0], y: kind.pause[1], w: 22, h: 22 },
    { x: kind.play[0], y: kind.play[1], w: 26, h: 22 },
    { x: kind.query[0], y: kind.query[1], w: 40, h: 39 },
  ];
  const lights = { x: kind.lights[0], y: kind.lights[1], w: 48, h: 23 };
  const clear =
    [...boxes, lights].every((box) => box.x + box.w <= kind.w && box.y + box.h <= kind.h) &&
    boxes.every((box, i) => boxes.every((other, j) => i === j || !overlap(box, other))) &&
    !overlap(lights, boxes[2]) &&
    lights.y >= kind.pause[1] + 20;
  const fields = [kind.name, kind.pop, kind.funds, kind.date];
  const left = fields.every(
    ([from, to, top]) => from < to && to <= kind.pause[0] && top + 8 <= kind.h,
  );
  check(
    black === tw * th && outside && clear && left,
    'the bar at ' +
      W +
      ' wide: the ticker’s black is ' +
      tw +
      ' x ' +
      th +
      ' at (' +
      tx +
      ', ' +
      ty +
      '), the fields are left of pause, the lit pieces lie apart inside it',
    [black, tw * th, outside, clear, left],
  );
}

// ----- 5. the keys -----
const key = (number, ctrl, alt, shift) =>
  (
    art.hotkeys.find(
      (one) => one.key === number && one.ctrl === ctrl && one.alt === alt && one.shift === shift,
    ) || {}
  ).command;
check(
  art.hotkeys.length === 97 &&
    key(80, false, false, false) === 24 &&
    key(83, true, false, false) === 30 &&
    key(115, false, true, false) === 102 &&
    key(82, false, false, true) === 52,
  'the city view’s keys are read (' +
    art.hotkeys.length +
    '): P 24, Ctrl + S 30, Alt + F4 102, Shift + R 52',
  [
    art.hotkeys.length,
    key(80, false, false, false),
    key(83, true, false, false),
    key(115, false, true, false),
  ],
);

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
