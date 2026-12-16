// The game's snapshots as numbers, with nothing of the browser in them: the three sizes of the
// frame that takes one, the words it shows, the View Snapshots window's parts and where each goes,
// and the words a snapshot is kept with.  All of it was read in SC3U.exe (the game's own program,
// sc3app/SC3WinGraphicsViewer.obj by the names sc3kre gives its code); docs/ui/SNAPSHOTS-NOTES.md
// says where each figure is and what is an estimate.  checks/checksnapshots.mjs tries the rules.

// What the toolbar's two snapshot buttons send: one message (MenuItem.INI "PMSG 0x2435FF70"),
// whose parameter says what is wanted: 0 the View Snapshots window, 1 to 3 the frame at its
// small, medium or large size (SIMSPR.DLL 0x10048dcf passes it on as 0x71 or 0x72 with the size).
export const SNAPSHOT_COMMAND = 0x2435ff70;

export const SNAPSHOT_VIEW = 0;

export const SNAPSHOT_SIZES = [1, 2, 3];

// The game's own words for them (SEStringsUI, the table MenuItem.INI names as 0x041F2625).
export const SNAPSHOT_TABLE = 'sestringsui';

export const SNAPSHOT_TEXT = {
  // the window's title, and its button on the toolbar
  view: 0xc8,
  cannotDelete: 0xca,
  noDescription: 0xd2,
  // the three lines in the frame's corner: click or Return, Esc, the space bar
  hints: [0xd3, 0xd4, 0xd5],
  take: 0x191,
  small: 0x192,
  medium: 0x193,
  large: 0x194,
  albums: 0x198,
  // "City: %s", "Mayor: %s", "Date: %s", "Population: %s", "Funds: %s"
  info: [0x199, 0x19a, 0x19b, 0x19c, 0x19d],
  delete: 0x19e,
  zoomIn: 0x19f,
  back: 0x1a0,
};

// The sounds: the camera as a snapshot is kept (AUDIO.INI 245, SC3U 0x00431cc5) and the click
// of a button of the window (13, 0x0042c380).
export const SNAPSHOT_SOUND = { camera: 245, button: 13 };

// The frame's three sizes, in the screen's pixels, by how wide the screen is (SC3U 0x00430e6b):
// wider than 1200, 1000 and 700, and the rest.  The game makes the list once, as the frame first
// opens; this page each time it opens, so that a window made larger later has the larger sizes.
export function snapshotSizes(screenW) {
  if (screenW > 1200) {
    return [
      [640, 480],
      [800, 600],
      [1024, 768],
    ];
  }
  if (screenW > 1000) {
    return [
      [480, 360],
      [640, 480],
      [800, 600],
    ];
  }
  if (screenW > 700) {
    return [
      [480, 360],
      [512, 384],
      [640, 480],
    ];
  }
  return [
    [320, 240],
    [480, 360],
    [512, 384],
  ];
}

// The frame: a line round it in white at half strength (SC3U 0x004317c2, the four lines and their
// 0.5), the box of the three lines in its top left corner laid on at half strength too, the
// lines 4 in and 4 down with 4 to spare under the last (0x0043124d; the box at least 10 + 4
// wide).  The box's black and the words' white are estimates: the game takes both from its
// window kit's own colours, which were not followed further.
export const FRAME = { line: 'rgba(255, 255, 255, 0.5)', box: 0.5, pad: 4, least: 10 };

// The Maxis mark the game puts in a snapshot's bottom right corner (SYS.IXF 0x651ad637, 47 by 31),
// 4 in from each edge and laid on at 0.7 (SC3U 0x00431d78).
export const WATERMARK = { number: 0x651ad637, w: 47, h: 31, in: 4, strength: 0.7 };

// A frame of a size centred on a point, in the screen's pixels: { x, y, w, h }.  The game keeps it
// centred on the pointer (0x0043176b) and lets it run off the screen; what is kept is the part on
// the screen (0x00431b56).
export function frameAround(x, y, [w, h]) {
  return { x: Math.round(x - w / 2), y: Math.round(y - h / 2), w, h };
}

// The part of a frame on a screen of a size, or null where none of it is.
export function frameOnScreen(frame, screenW, screenH) {
  const x = Math.max(0, frame.x);
  const y = Math.max(0, frame.y);
  const right = Math.min(screenW, frame.x + frame.w);
  const bottom = Math.min(screenH, frame.y + frame.h);
  return right > x && bottom > y ? { x, y, w: right - x, h: bottom - y } : null;
}

// Where the mark goes in a picture of a size: its top left corner.
export const watermarkAt = (w, h) => [
  w - WATERMARK.w - WATERMARK.in,
  h - WATERMARK.h - WATERMARK.in,
];

// The View Snapshots window as the game lays it out (SC3U 0x0042affa, every figure there; a box
// is [x, y, w, h] from the game's left, top, right and bottom).  It opens 512 by 360 in the middle
// of the screen, its title the toolbar button's words; the tick is the game's OK.  With Zoom In
// the picture takes the window's whole width and the window grows to 588 by 476 (0x0042c1a6),
// and Back puts it as it was.
export const VIEWER_AT = {
  w: 512,
  h: 360,
  bigW: 588,
  bigH: 476,
  ok: [464, 321],
  // the picture: its frame (the viewfinder SYS.IXF 0x2558a4cb, and 0x2558a4cc in the large
  // window), the room the picture is fitted into, and in the large window the whole frame,
  // where it shows at its own size
  frame: [6, 40, 296, 222],
  bigFrame: [6, 40, 576, 430],
  fit: [8, 42, 292, 218],
  big: [6, 40, 576, 430],
  frameArt: 0x2558a4cb,
  bigFrameArt: 0x2558a4cc,
  // the blue band of the buttons under the picture (0x651ad703, 454 wide, cut at the picture's
  // right edge), the count on it, the two arrows, Delete and Zoom In
  band: [6, 267, 296, 34],
  bandArt: 0x651ad703,
  count: [8, 274, 53, 21],
  previous: [67, 269],
  next: [204, 269],
  arrows: { previous: 0xa2defe93, next: 0xa2defe94, w: 42, h: 32 },
  delete: [107, 268, 96, 30],
  zoomIn: [275, 267],
  back: [556, 7],
  smallButtons: { zoomIn: 0x651ad702, back: 0x651ad701, w: 24, h: 25 },
  // the description: a line round it (the kit's colour 0x15) and the words inside, at most 511
  description: [6, 307, 296, 48],
  descriptionMost: 511,
  // the right column: "Albums", the list of albums, the snapshot's record under it
  albumsLabel: [310, 36],
  albums: [311, 54, 194, 115],
  info: [311, 179, 192, 132],
  // ours, not the game's: the button that hands the snapshot to the browser as a file, in the
  // room left of the tick
  export: [311, 323],
};

// Where the window opens on a screen of a size: in the middle (0x0042b13e).
export const viewerOpensAt = (screenW, screenH, w = VIEWER_AT.w, h = VIEWER_AT.h) => [
  Math.max(0, Math.floor((screenW - w) / 2)),
  Math.max(0, Math.floor((screenH - h) / 2)),
];

// The count on the band, "(3/7)" (the format SC3U keeps at its "(%u/%u)", 0x0042ed45): which
// snapshot of how many; (0/0) for an album with none.
export const countWords = (at, of) => '(' + (of ? at + 1 : 0) + '/' + of + ')';

// A picture fitted into a room, as large as fits and in its middle, never larger than it is: the
// box it is drawn in, [x, y, w, h], whole pixels.
export function fitInto([x, y, w, h], pictureW, pictureH) {
  const times = Math.min(1, w / pictureW, h / pictureH);
  const drawnW = Math.max(1, Math.round(pictureW * times));
  const drawnH = Math.max(1, Math.round(pictureH * times));
  return [x + Math.floor((w - drawnW) / 2), y + Math.floor((h - drawnH) / 2), drawnW, drawnH];
}

// The part of a picture shown at its own size in a room, moved by `[panX, panY]` from its middle:
// { from: [x, y], to: [x, y], w, h, pan } with the pan kept to what the picture has to show.
export function showAtOwnSize([x, y, w, h], pictureW, pictureH, [panX, panY] = [0, 0]) {
  const spareX = Math.max(0, pictureW - w);
  const spareY = Math.max(0, pictureH - h);
  const px = Math.max(-spareX / 2, Math.min(spareX / 2, panX));
  const py = Math.max(-spareY / 2, Math.min(spareY / 2, panY));
  const fromX = Math.round(spareX / 2 + px);
  const fromY = Math.round(spareY / 2 + py);
  const shownW = Math.min(w, pictureW);
  const shownH = Math.min(h, pictureH);
  return {
    from: [fromX, fromY],
    to: [x + Math.floor((w - shownW) / 2), y + Math.floor((h - shownH) / 2)],
    w: shownW,
    h: shownH,
    pan: [px, py],
  };
}

// The record a snapshot is kept with, as the game writes it beside the picture and shows it under
// "Albums" (0x00431ea7): the city's name and its mayor's, the date, the population and the funds.
// `words(number)` reads the table; the figures are the open city's (app/save-file.js).
export function infoLines(words, info) {
  const values = [info.name, info.mayor, info.date, info.population, info.funds];
  return SNAPSHOT_TEXT.info.map((number, i) =>
    (words(number) || '%s').replace('%s', values[i] === undefined ? '' : String(values[i])),
  );
}

// The album a city's snapshots go in: one for each city, by its name (the game makes a folder of
// that name under Albums, CityNameToAlbumName 0x0042d1f4).
export const albumOf = (cityName) => (cityName || '').trim() || 'City';

// The albums to list, by name in order, and the snapshots of one in the order they were taken
// (the game sorts the folders and the files' names, which carry a number that goes up).
export function albumNames(shots) {
  return [...new Set(shots.map((shot) => shot.album))].sort((a, b) =>
    a.localeCompare(b, 'en', { sensitivity: 'base' }),
  );
}

export const albumShots = (shots, album) =>
  shots.filter((shot) => shot.album === album).sort((a, b) => a.number - b.number || a.id - b.id);

// The next number in an album (the game's files are "City-1.bmp", "City-2.bmp" ...: "%s-%u%s",
// 0x00430bac).
export const nextNumber = (shots, album) =>
  shots.reduce((most, shot) => (shot.album === album ? Math.max(most, shot.number) : most), 0) + 1;

// The name of the file a snapshot is handed to the browser under: the game's name for it, a PNG
// where the game writes a BMP.  The characters no file name may hold are left out.
export function snapshotFileName(shot) {
  const plain = shot.album.replace(/[\\/:*?"<>|]/g, '').trim() || 'City';
  return plain + '-' + shot.number + '.png';
}

// The next snapshot after `at` of `of`, and the one before: round past the ends, as the game goes
// (GoToNextGraphic 0x0042e11a starts again at the first).
export const nextShot = (at, of) => (of ? (at + 1) % of : 0);

export const previousShot = (at, of) => (of ? (at - 1 + of) % of : 0);
