// Where everything is in the game's building windows, measured on the recorded play-throughs
// (docs/ui/BUILDING-WINDOWS-NOTES.md): the five windows are one layout.  Places are in the window's
// own pixels from its top left corner.  Nothing here touches the page: the checks read it in Node.

// The font of everything but the title.
export const BUILDING_FONT = 'main9';

export const BUILDING_AT = {
  w: 370,
  h: 412,
  // the tick, 10 in from the right and the bottom
  tick: [318, 370],
  // the lighter line round the tick's blue square, a pixel out from it on every side
  tickLine: [317, 369, 44, 34],
  // the strip down the left side ends where the kit's does, its blue on row 406 and its lighter
  // line on the row under it, and a band of the same blue crosses the window under the picture
  // and the list: [top, height]
  stripBottom: 406,
  band: [225, 8],
  // the picture's sunken box, and the rectangle the picture is centred in (SIMUI's own, which is
  // the box without its right column and bottom row)
  box: [26, 38, 138, 183],
  room: [26, 38, 136, 182],
  // the label over the list
  label: [175, 40],
  // the list's box: 166 wide, or 170 with its scroll bar 3 further right; rows of 14, the words
  // 2 in from the face
  list: [173, 56, 166, 164],
  listScrolling: 170,
  bar: [346, 56],
  row: 14,
  rowIn: 2,
  // the three lines under the band: the name, the cost or a landmark's city, the figure
  name: [28, 248],
  second: [28, 262],
  figure: [180, 262],
  // the description: its first line, how wide a line may be and how far apart lines are
  words: [52, 290],
  wrap: 254,
  line: 14,
};

// The picture's face: what a picture must fit in to be shown at a zoom.
export const BUILDING_FACE = [136, 181];

// The scroll bar's pieces are squares of this size.
export const BUILDING_BAR = 16;

// How many rows of the list show at once.
export const buildingFits = () => Math.floor((BUILDING_AT.list[3] - 2) / BUILDING_AT.row);

// The list's shape for a number of rows: the box's width, whether it scrolls and how wide a name
// may be (from where the words start to the face's right edge).
export function buildingList(count) {
  const scrolls = count > buildingFits();
  const w = scrolls ? BUILDING_AT.listScrolling : BUILDING_AT.list[2];
  return { w, scrolls, room: w - 2 - BUILDING_AT.rowIn };
}

// The top of the scroll bar's thumb, in the window's pixels, with `top` rows scrolled away of the
// `most` that can be: it runs between the two arrows.
export function buildingThumb(top, most) {
  const [, y] = BUILDING_AT.bar;
  const first = y + BUILDING_BAR;
  const last = y + BUILDING_AT.list[3] - 2 * BUILDING_BAR;
  return first + Math.round((most > 0 ? top / most : 0) * (last - first));
}

// A row's name as the list shows it: whole where it fits, otherwise cut and ended with three full
// stops so that those fit too.  `measure(text)` gives a text's width in the list's font.
export function cutName(measure, name, room) {
  if (measure(name) <= room) {
    return name;
  }
  let cut = name;
  while (cut && measure(cut + '...') > room) {
    cut = cut.slice(0, -1);
  }
  return cut + '...';
}

// Which of a building's pictures the window shows: `sizes` is each zoom's [width, height] as
// drawn, smallest first, null where there is none.  The largest that fits the face; the smallest
// there is when none does.  Returns the zoom, or -1 without a picture.
export function buildingZoom(sizes) {
  for (let zoom = sizes.length - 1; zoom >= 0; zoom--) {
    const size = sizes[zoom];
    if (size && size[0] <= BUILDING_FACE[0] && size[1] <= BUILDING_FACE[1]) {
      return zoom;
    }
  }
  return sizes.findIndex(Boolean);
}

// Where a picture of a size goes: centred in the picture's rectangle, halves rounded down.
export function picturePlace(w, h) {
  const [x, y, wide, tall] = BUILDING_AT.room;
  return [x + Math.floor((wide - w) / 2), y + Math.floor((tall - h) / 2)];
}

// Where the window opens on a desk of a size.  On film (1920 x 1080) it stands at (641, 201); the
// game remembers where the player left it, so that may not be where it first comes.  Here it
// first comes at the same share of the room there is, at every size: an estimate.
export function buildingOpensAt(deskW, deskH) {
  const { w, h } = BUILDING_AT;
  return [
    Math.max(0, Math.round(((deskW - w) * 641) / (1920 - w))),
    Math.max(0, Math.round(((deskH - h) * 201) / (1080 - h))),
  ];
}
