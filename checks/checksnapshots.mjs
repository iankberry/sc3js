// Checks Take Snapshot and View Snapshots on the game page without a browser
// (game/snapshots/snapshot-layout.js; docs/ui/SNAPSHOTS-NOTES.md).
//  1. The toolbar: MenuItem.INI's View Snapshots button and the Take Snapshot list post the one
//     command with 0 (the viewer) and 1, 2, 3 (the three sizes), and the list has three items.
//  2. The texts: every line of SEStringsUI the frame and the window use is in the game's table,
//     the three lines of help, the count's and the info's formats with their %s.
//  3. The pictures: the Maxis mark, the two viewfinders, the band, the arrows and the two small
//     buttons are in SYS.IXF at the sizes SC3U's figures take them to be.
//  4. The rules: the three sizes by the screen's width, the frame centred and clipped to the
//     screen, the mark's corner, fitting a picture, the count, going round past the ends, the
//     album's numbers and file names.
// The game's words are named by table and number, never quoted.
// usage: node checks/checksnapshots.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMenuItems } from '../src/formats/menu-items.js';
import { parsePak } from '../src/formats/settings.js';
import {
  SNAPSHOT_COMMAND,
  SNAPSHOT_TABLE,
  SNAPSHOT_TEXT,
  VIEWER_AT,
  WATERMARK,
  albumNames,
  albumShots,
  countWords,
  fitInto,
  frameAround,
  frameOnScreen,
  infoLines,
  nextNumber,
  nextShot,
  previousShot,
  showAtOwnSize,
  snapshotFileName,
  snapshotSizes,
  viewerOpensAt,
  watermarkAt,
} from '../src/game/snapshots/snapshot-layout.js';
import { UI_FILE, UiArt } from '../src/gameui/art.js';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let failed = 0;
const check = checker('plain', () => failed++);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const art = new UiArt();
for (const folder of ['Apps/Res/UI/Shared', 'Apps/Res/Text/ENGLISH']) {
  for (const name of fs.readdirSync(path.join(GAME, folder))) {
    const file = 'game/' + folder + '/' + name;
    if (UiArt.wants(file) && !fs.statSync(path.join(GAME, folder, name)).isDirectory()) {
      art.addFile(file, new Uint8Array(fs.readFileSync(path.join(GAME, folder, name))));
    }
  }
}
const words = (number) => art.text(SNAPSHOT_TABLE, number) || '';

// 1. the toolbar's two buttons
{
  const pak = parsePak(new Uint8Array(fs.readFileSync(path.join(GAME, 'Apps/Sys/SYS.PAK'))));
  const items = parseMenuItems(pak.get('menuitem.ini'));
  const posting = [...items.commands.entries()].filter(([, c]) => c.sends === SNAPSHOT_COMMAND);
  const params = posting.map(([, c]) => c.param).sort();
  check(same(params, [0, 1, 2, 3]), 'four commands post 0x2435FF70: 0, 1, 2, 3', params);
  check(
    posting.every(([, c]) => c.on && c.posted),
    'all four are on and posted',
  );
  const view = posting.find(([, c]) => c.param === 0);
  check(view && view[0] === 0x10008010, 'View Snapshots is command 0x10008010', view && view[0]);
  const list = items.menus.get(0xd0008011);
  const listed = list ? list.buttons.map((key) => items.buttons.get(key)).filter(Boolean) : [];
  const sizes = listed.map((button) => items.commands.get(button.command)).filter(Boolean);
  check(
    same(
      sizes.map((c) => c.param),
      [1, 2, 3],
    ),
    'the Take Snapshot list has Small, Medium, Large posting 1, 2, 3',
    JSON.stringify(list),
  );
}

// 2. the texts
{
  const all = Object.entries(SNAPSHOT_TEXT).flatMap(([part, n]) =>
    Array.isArray(n) ? n.map((m, i) => [part + ' ' + (i + 1), m]) : [[part, n]],
  );
  for (const [part, number] of all) {
    check(!!words(number), 'SEStringsUI 0x' + number.toString(16) + ' (' + part + ') is there');
  }
  check(
    SNAPSHOT_TEXT.info.every((n) => words(n).includes('%s')),
    'the five info lines each carry a %s',
  );
  const lines = infoLines(words, {
    name: 'Testville',
    mayor: 'Mayor',
    date: '1/1/1900',
    population: 10,
    funds: 20,
  });
  check(
    lines.length === 5 && lines[0].includes('Testville') && lines[4].includes('20'),
    'the info lines are filled in',
    JSON.stringify(lines),
  );
}

// 3. the pictures
{
  const sizes = [
    ['the Maxis mark', WATERMARK.number, WATERMARK.w, WATERMARK.h],
    ['the viewfinder', VIEWER_AT.frameArt, 296, 222],
    ['the large viewfinder', VIEWER_AT.bigFrameArt, 576, 430],
    ['the band', VIEWER_AT.bandArt, 454, 35],
    ['the previous arrow (4 frames)', VIEWER_AT.arrows.previous, 4 * 42, 32],
    ['the next arrow (4 frames)', VIEWER_AT.arrows.next, 4 * 42, 32],
    ['Zoom In (4 frames)', VIEWER_AT.smallButtons.zoomIn, 4 * 24, 25],
    ['Back (4 frames)', VIEWER_AT.smallButtons.back, 4 * 24, 25],
  ];
  for (const [what, number, w, h] of sizes) {
    const picture = art.picture(UI_FILE.sys, number);
    check(
      !!picture && picture.w === w && picture.h === h,
      what + ' is SYS.IXF 0x' + number.toString(16) + ', ' + w + ' by ' + h,
      picture ? picture.w + ' by ' + picture.h : 'missing',
    );
  }
}

// 4. the rules
{
  check(same(snapshotSizes(1920)[2], [1024, 768]), 'wider than 1200: up to 1024 by 768');
  check(same(snapshotSizes(1200)[0], [480, 360]), '1200 wide is not wider than 1200');
  check(same(snapshotSizes(1001)[2], [800, 600]), 'wider than 1000: up to 800 by 600');
  check(same(snapshotSizes(800)[1], [512, 384]), 'wider than 700: 512 by 384 between');
  check(same(snapshotSizes(640)[0], [320, 240]), '640 wide: from 320 by 240');
  check(same(frameAround(500, 400, [640, 480]), { x: 180, y: 160, w: 640, h: 480 }), 'centred');
  check(
    same(frameOnScreen({ x: -100, y: 700, w: 640, h: 480 }, 1280, 800), {
      x: 0,
      y: 700,
      w: 540,
      h: 100,
    }),
    'the frame is cut to the screen',
  );
  check(frameOnScreen({ x: 1300, y: 0, w: 10, h: 10 }, 1280, 800) === null, 'off the screen');
  check(same(watermarkAt(640, 480), [589, 445]), 'the mark 4 in from the bottom right');
  check(same(viewerOpensAt(1280, 800), [384, 220]), 'the window opens in the middle');
  check(countWords(2, 7) === '(3/7)' && countWords(0, 0) === '(0/0)', 'the count');
  check(same(fitInto([8, 42, 292, 218], 640, 480), [8, 42, 291, 218]), 'a picture fitted');
  check(same(fitInto([8, 42, 292, 218], 100, 50), [104, 126, 100, 50]), 'never made larger');
  const own = showAtOwnSize([8, 42, 576, 430], 1024, 768, [1000, -1000]);
  check(same(own.from, [448, 0]) && own.w === 576, 'the pan stops at the picture edge');
  check(nextShot(6, 7) === 0 && previousShot(0, 7) === 6, 'previous and next go round');
  const shots = [
    { id: 1, album: 'b', number: 2 },
    { id: 2, album: 'B', number: 1 },
    { id: 3, album: 'a', number: 1 },
    { id: 4, album: 'b', number: 1 },
  ];
  check(same(albumNames(shots), ['a', 'b', 'B']), 'albums by name');
  check(
    same(
      albumShots(shots, 'b').map((s) => s.id),
      [4, 1],
    ),
    'an album in the order taken',
  );
  check(nextNumber(shots, 'b') === 3 && nextNumber(shots, 'c') === 1, 'the next number');
  check(snapshotFileName({ album: 'New: City?', number: 4 }) === 'New City-4.png', 'file name');
}

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
