// The game's Preferences and City Options windows without a browser
// (game/settings/preferences-layout.js, game/settings/city-choices.js, city/city.js;
// docs/ui/PREFERENCES-NOTES.md).
//  1. The layout: every part stands inside the window, every control inside the box it belongs
//     to, the radio sets' rows and the music list's seven rows inside theirs, the sliders on the
//     blue plate, and no two controls overlap.  Every word the window shows is in the game's
//     table of window words (SC3StringsWindow), and "Description:" in SEStringsUI.
//  2. The rules: a stored choice read into a radio button as the game reads it; the zooms the
//     two Performance choices draw from, which at the choices a page starts with are the zooms
//     the view drew from before the window; the volumes from 0 to 100 and back through the
//     game's 0 to 1024; the music list's rows and how far it scrolls.
//  3. City Options on every city of the folder: its record reads the city's and the mayor's
//     names and the two switches; changed, written and read back, the record, the Load window's
//     record and the sets say the new ones and the map is the same; the window opens with what
//     the city has.
// usage: node checks/checkprefs.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { readPreview } from '../src/formats/city-preview.js';
import { parseTextTable } from '../src/formats/text-table.js';
import { cityChoices, schemeIndex } from '../src/game/settings/city-choices.js';
import { NEW_AT, NEW_TEXT, SCHEME_TEXT, chosenSets } from '../src/game/start/new-city-layout.js';
import {
  PREFS_AT,
  PREFS_TEXT,
  VOLUME_TOP,
  ZOOMS,
  drawnFrom,
  listShows,
  percentOf,
  radioValue,
  sliderOf,
  songRows,
} from '../src/game/settings/preferences-layout.js';
import { DRAWN_FROM } from '../src/motion/paint.js';
import { checker } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);
// a box [x, y, w, h] wholly inside another
const inside = (a, b) =>
  a[0] >= b[0] && a[1] >= b[1] && a[0] + a[2] <= b[0] + b[2] && a[1] + a[3] <= b[1] + b[3];
const overlap = (a, b) =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

// ----- 1. the layout -----
const A = PREFS_AT;
const whole = [0, 0, A.w, A.h];
const [left, right, general] = A.lavender;
const TICK = 13;
const RADIO = 12;
check(
  [...A.lavender, ...A.blue].every((box) => inside(box, whole)) && inside([...A.ok, 24, 25], whole),
  'every box and the tick stand inside the window of ' + A.w + ' x ' + A.h,
  [A.lavender, A.blue, A.ok],
);
check(
  !overlap(left, right) && !overlap(left, general) && !overlap(right, general),
  'the three sunken boxes do not overlap',
);
const boxOf = (x, y) => A.lavender.find((box) => inside([x, y, 1, 1], box));
check(
  A.labels.every(([, x, y]) => boxOf(x, y)) && boxOf(...A.preview),
  'every heading stands in a sunken box',
  A.labels.filter(([, x, y]) => !boxOf(x, y)),
);
const tickBoxes = A.ticks.map(([setting, , x, y]) => [setting, [x, y + A.tickDown, TICK, TICK]]);
check(
  tickBoxes.every(([, box]) => A.lavender.some((outer) => inside(box, outer))),
  'every tick box stands in a sunken box',
  tickBoxes,
);
const radioBoxes = A.radios.flatMap(([setting, x, y, options]) =>
  options.map((option, i) => [
    setting + ' ' + option[0],
    [x + A.radioIn[0], y + i * A.radioRow + A.radioIn[1], RADIO, RADIO],
  ]),
);
check(
  radioBoxes.every(([, box]) => inside(box, left)),
  'every radio button of the three sets stands in the left box',
  radioBoxes.filter(([, box]) => !inside(box, left)),
);
const [plate, band] = A.blue;
const sliderBoxes = A.sliders.map(([bus, x, y]) => [bus, [x, y, A.sliderWide, 16]]);
check(
  sliderBoxes.every(([, box]) => inside(box, plate)) && inside([...A.steps, 68, 10], plate),
  'the three sliders and the picture of the steps stand on the blue plate',
  sliderBoxes,
);
check(
  A.sliders.every(([, , y], i) => Math.abs(y + 2 - (A.ticks[i][3] + A.tickDown)) <= 3),
  'each slider stands level with its tick box',
  [A.sliders, A.ticks.slice(0, 3)],
);
check(
  inside([...A.play, 24, 25], band) &&
    inside([...A.stop, 24, 25], band) &&
    !overlap([...A.play, 24, 25], [...A.stop, 24, 25]),
  'the two buttons of the preview stand on its band',
  [A.play, A.stop, band],
);
const L = A.list;
check(
  inside(L.box, right) &&
    L.top + L.rows * L.row <= L.box[1] + L.box[3] &&
    L.bar[0] >= L.nameX + L.nameWide &&
    L.bar[0] + L.bar[2] <= right[0] + right[2],
  'the music list, its seven rows and its scroll bar stand in the right box',
  L,
);
const all = [
  ...tickBoxes,
  ...radioBoxes,
  ...sliderBoxes,
  ['play', [...A.play, 24, 25]],
  ['stop', [...A.stop, 24, 25]],
  ['list', L.box],
  ['ok', [...A.ok, 24, 25]],
];
const clashes = [];
all.forEach(([a, boxA], i) =>
  all.slice(i + 1).forEach(([b, boxB]) => {
    if (overlap(boxA, boxB)) {
      clashes.push([a, b]);
    }
  }),
);
check(clashes.length === 0, 'no two controls overlap', clashes);
const textDir = path.join(root, 'Apps/Res/Text/ENGLISH');
const table = (name) =>
  parseTextTable(new Uint8Array(fs.readFileSync(path.join(textDir, name + '.IXF'))));
const windowWords = table('SC3StringsWindow');
const missing = Object.entries(PREFS_TEXT).filter(([, n]) => !windowWords.get(n));
check(
  missing.length === 0 && !!windowWords.get(NEW_TEXT.cityOptions),
  'the ' +
    Object.keys(PREFS_TEXT).length +
    ' words of the window and the City Options title are in the table of window words',
  missing,
);
check(
  !!table('SEStringsUI').get(SCHEME_TEXT.description),
  'and the description’s heading in SEStringsUI',
);
check(
  NEW_AT.description[0] + NEW_AT.description[2] < 240 && NEW_AT.description[3] > 100,
  'City Options’ box of words stands where the New City window has its size and date',
  NEW_AT.description,
);

// ----- 2. the rules -----
check(
  [0, 1, 2, 3].every((n) => radioValue('traffic', n) === n) &&
    [4, -1, undefined, null, 'x'].every((n) => radioValue('traffic', n) === 3) &&
    [0, 1, 2].every((n) => radioValue('sims', n) === n) &&
    [3, -1, undefined].every((n) => radioValue('sims', n) === 2) &&
    radioValue('animations', false) === false &&
    radioValue('animations', true) === true &&
    radioValue('animations', undefined) === true,
  'a stored choice reads into the radio buttons as the game reads it',
);
check(
  drawnFrom(3) === DRAWN_FROM.cars &&
    drawnFrom(2) === DRAWN_FROM.people &&
    drawnFrom(0) === ZOOMS &&
    drawnFrom(1) === ZOOMS - 1,
  'the closest three zooms are where cars were drawn from, the closest two people; none is none',
  [drawnFrom(3), drawnFrom(2), DRAWN_FROM],
);
const volumes = Array.from({ length: 101 }, (_, n) => n);
check(
  volumes.every((n) => Math.round(percentOf(sliderOf(n))) === n) &&
    sliderOf(100) === VOLUME_TOP &&
    sliderOf(0) === 0 &&
    sliderOf(60) === 614,
  'every volume from 0 to 100 goes to the game’s 0 to 1024 and back',
);
const songs = Array.from({ length: 19 }, (_, i) => ({
  id: 100 + i,
  name: 'song ' + i,
  listed: i !== 3 && i !== 7,
}));
const rows = songRows(songs, [101, 107, 110]);
check(
  rows.length === 17 &&
    rows.every((row) => row.listed) &&
    rows
      .filter((row) => !row.on)
      .map((row) => row.id)
      .join() === '101,110',
  'the list has the listed songs, each on unless switched off',
  rows.map((row) => [row.id, row.on]),
);
const ends = [0, 3, 10, 11, 99, -5].map((top) => listShows(17, top));
check(
  ends.map((s) => s.from + '-' + s.to).join() === '0-7,3-10,10-17,10-17,10-17,0-7' &&
    ends[0].most === 10 &&
    listShows(5, 2).from === 0 &&
    listShows(5, 2).most === 0,
  'seven rows show and the list scrolls as far as its last row',
  ends,
);

// ----- 3. City Options -----
const cityDir = path.join(root, 'Cities');
const files = fs.readdirSync(cityDir).filter((f) => /\.sc3$/i.test(f));
const unread = [];
const wrong = [];
for (const f of files) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(cityDir, f)));
  const city = new City(bytes);
  const before = city.choices;
  const record = readPreview(bytes);
  if (!before || !record || !record.figures) {
    unread.push(f);
    continue;
  }
  if (before.name !== record.figures.name || before.mayor !== record.figures.mayor) {
    wrong.push([f, 'names', before, record.figures]);
    continue;
  }
  const opened = cityChoices(city, before.name);
  if (
    opened.name !== before.name ||
    opened.mayor !== before.mayor ||
    opened.disasters !== before.disasters ||
    opened.autoBudget !== before.autoBudget ||
    chosenSets(opened).flora !== (schemeIndex('trees', city.sets.flora) ? city.sets.flora : null)
  ) {
    wrong.push([f, 'opened', opened, city.sets]);
    continue;
  }
  const day = city.day;
  const changes = {
    name: 'Renamed ' + before.name.slice(0, 20),
    mayor: before.mayor ? before.mayor + ' the Second' : 'Mayor Two',
    disasters: !before.disasters,
    autoBudget: !before.autoBudget,
  };
  city.setChoices(changes);
  const sets = chosenSets({ landscape: 0, trees: 2, buildings: 1 });
  city.sets = sets;
  city.setsChanged = true;
  const out = city.toFile();
  const back = new City(out);
  const backRecord = readPreview(out);
  const now = back.choices;
  if (
    !now ||
    now.name !== changes.name ||
    now.mayor !== changes.mayor ||
    now.disasters !== changes.disasters ||
    now.autoBudget !== changes.autoBudget ||
    back.day !== day ||
    !backRecord ||
    backRecord.figures.name !== changes.name ||
    backRecord.figures.mayor !== changes.mayor ||
    backRecord.figures.funds !== record.figures.funds ||
    back.sets.flora !== sets.flora ||
    back.sets.building !== sets.building ||
    back.N !== city.N ||
    !back.land.every((h, i) => h === city.land[i])
  ) {
    wrong.push([f, 'back', now, backRecord && backRecord.figures, back.sets]);
  }
}
check(
  unread.length === 0,
  'the record of every city of the folder reads its names and switches (' + files.length + ')',
  unread,
);
check(
  wrong.length === 0,
  'changed by City Options, written and read back, each says the new names, switches and sets, on the same map and date',
  wrong,
);

console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
