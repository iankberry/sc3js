// The game's Preferences window as data and rules, with no page in it, so the checks read it in
// Node.  Every place below is the game's own: the window is built by code, not from a layout file
// (SIMUI.DLL 0x100564d9), each control placed with numbers written into that routine;
// docs/ui/PREFERENCES-NOTES.md says what was read where and what is an estimate.  Places are in
// the window's own pixels from its top left corner.

// The window's texts, all of SC3StringsWindow (group 0x029541f4 in the code).
export const PREFS_TABLE = 'sc3stringswindow';

export const PREFS_TEXT = {
  title: 0x14e,
  performance: 0x1ff,
  traffic: 0x200,
  closest3: 0x201,
  closest2: 0x202,
  closest1: 0x203,
  otherAnimations: 0x204,
  on: 0x205,
  off: 0x206,
  sims: 0x207,
  simsClosest2: 0x208,
  simsClosest1: 0x209,
  none: 0x20a,
  resolution: 0x20b,
  sound: 0x292,
  music: 0x153,
  ambience: 0x219,
  effects: 0x14f,
  sound3d: 0x291,
  choices: 0x21a,
  preview: 0x294,
  general: 0x2d0,
  tips: 0x293,
  disasters: 0x21f,
};

// The window and its parts, as the routine places them.  A box is [x, y, w, h].
//   lavender   the three sunken boxes the groups stand in (style 0x22, colour 0x62e56a2b) and the
//              box round the music list
//   blue       the two blue plates (style 0x21, colour 0x62e56a2c): under the sliders, and the
//              band of the preview with its two buttons
//   labels     [text, x, y]: the headings, in the font of slot 0xf (MAIN9) and the colour
//              (0x79, 0x7d, 0xb5); the preview's words are in the dark text colour 0x62e56a2e
//   ticks      [setting, text, x, y]: tick boxes; the box drawn 2 below the control's top
//   sliders    [bus, x, y]: 86 wide, 0 to 1024
//   radios     [setting, x, y, [[value, text] ...]]: one option a row of 18
//   list       the music list: box, the first row's top, rows 18 apart, 7 rows; a row's tick at
//              x 223 (2 above the row) and its name at 238; the scroll bar at 453, 16 x 130
export const PREFS_AT = {
  w: 480,
  h: 472,
  ok: [432, 434],
  lavender: [
    [6, 42, 200, 300],
    [212, 42, 262, 300],
    [6, 346, 468, 76],
  ],
  blue: [
    [372, 46, 96, 110],
    [218, 310, 250, 28],
  ],
  labels: [
    ['performance', 12, 46],
    ['traffic', 12, 68],
    ['sims', 12, 162],
    ['otherAnimations', 12, 238],
    ['sound', 218, 46],
    ['choices', 218, 160],
    ['general', 12, 346],
  ],
  // the preview's words on the blue band: 160 wide, dark
  preview: [224, 315],
  ticks: [
    ['musicOn', 'music', 222, 68],
    ['ambienceOn', 'ambience', 222, 92],
    ['effectsOn', 'effects', 222, 116],
    ['sound3d', 'sound3d', 222, 140],
    ['tips', 'tips', 18, 364],
    ['goToDisasters', 'disasters', 18, 381],
  ],
  // a tick box's picture stands this far below its control's top
  tickDown: 2,
  sliders: [
    ['music', 378, 67],
    ['ambience', 378, 91],
    ['effects', 378, 115],
  ],
  sliderWide: 86,
  // the picture of the volume's steps over the sliders (22DEC92D_OtherCtrls, picture 1, 68 x 10)
  steps: [386, 50],
  radios: [
    [
      'traffic',
      18,
      86,
      [
        [3, 'closest3'],
        [2, 'closest2'],
        [1, 'closest1'],
        [0, 'none'],
      ],
    ],
    [
      'sims',
      18,
      180,
      [
        [2, 'simsClosest2'],
        [1, 'simsClosest1'],
        [0, 'none'],
      ],
    ],
    [
      'animations',
      18,
      256,
      [
        [true, 'on'],
        [false, 'off'],
      ],
    ],
  ],
  radioRow: 18,
  // where a radio's picture stands in its row (sc3kre's grab of the window: (17, 89) in the group
  // at (18, 86))
  radioIn: [-1, 3],
  list: {
    box: [218, 178, 234, 130],
    top: 182,
    row: 18,
    rows: 7,
    tickX: 223,
    nameX: 238,
    // a name's own width in English (0x8c; 0xb4 in five other languages): the chosen song's blue
    // bar is that wide
    nameWide: 140,
    bar: [453, 178, 16, 130],
  },
  play: [414, 313],
  stop: [438, 313],
};

// Beyond the game: our own tick in the General Options group, right of the game's two, for the
// autosaves of the city kept in the browser (game/files/library.js).  Its place and words are ours.
export const PREFS_OURS = { autosave: [240, 364] };

export const AUTOSAVE_WORDS = 'Autosave in this browser';

// The game's volumes run from 0 to 1024; this page keeps them from 0 to 100, as the viewer's Sound
// panel shows them (app/audio.js).
export const VOLUME_TOP = 1024;

export const sliderOf = (percent) => Math.round((percent * VOLUME_TOP) / 100);

export const percentOf = (value) => Math.round((value * 10000) / VOLUME_TOP) / 100;

// The game's city has five zooms, 0 the furthest and 4 the closest.  "Closest 3 Zooms" draws at
// zooms 2, 3 and 4: with `count` of the closest zooms chosen, what moves is drawn from this zoom up
// (5, none, for Off).
export const ZOOMS = 5;

export const drawnFrom = (count) => ZOOMS - count;

// How the game reads its stored choice into a radio button (the switches after 0x10057dc3,
// 0x10058103 and 0x10058341): traffic 0 to 3 closest zooms, anything else 3; Sims 0 to 2, anything
// else 2; other animations off only at 0.
export function radioValue(setting, stored) {
  if (setting === 'traffic') {
    return [0, 1, 2].includes(stored) ? stored : 3;
  }
  if (setting === 'sims') {
    return [0, 1].includes(stored) ? stored : 2;
  }
  return stored !== false;
}

// The rows of the music list: the songs of the game's sound table that are in its list of songs,
// in the table's order (an estimate: the order the game's sound module hands them over in was not
// read), each with whether it is switched on.
export const songRows = (songs, off) =>
  songs.filter((song) => song.listed).map((song) => ({ ...song, on: !off.includes(song.id) }));

// The rows the list shows with `top` rows scrolled away, and how far it may scroll.
export function listShows(count, top) {
  const most = Math.max(0, count - PREFS_AT.list.rows);
  const from = Math.max(0, Math.min(most, top));
  return { from, to: Math.min(count, from + PREFS_AT.list.rows), most };
}
