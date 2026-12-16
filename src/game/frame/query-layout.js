// The Query window's layout: where each thing goes for what query/query.js says about a tile.
// The game builds this window in code (SIMUI.DLL 0x100621d8 gives its three sizes); the places
// below were measured on the longplays, a pixel at a time, and docs/ui/GAME-PAGE-NOTES.md has the
// frames.  Nothing here touches the page: the layout is numbers, and a check reads it in Node.
import { ARCHITECT_ROW, WHY_ROW, ZONE_TAG_ROW } from '../../query/query.js';
import { wholeName } from '../../render/moving-parts.js';
import { ABANDONED, BUILDING, OCCUPIED, kindOfFam } from '../../sim/rules.js';

// The window's three shapes: with no picture, with a picture above the words, and with a tall
// picture to the left of them.
export const QUERY_SIZE = {
  plain: [308, 280],
  above: [308, 395],
  beside: [423, 320],
};

// Where the picture goes, from 18 windows on film: its middle column is the window's 160th above
// the words and the 77th beside them, and it is centred on row 97 above (97 and a half, strictly:
// an odd height has its extra row below) and on the window's middle row beside.  Its box is the
// picture and three more each way: a line at the top and the left, and a pixel of the box's face
// and a line at the bottom and the right.
const PICTURE_MIDDLE = { above: [160, 195], beside: [77, 320] };

const BOX_MORE = 3;

// The largest picture each shape takes.  Above: on film a picture 192 x 107 is shown and one
// 192 x 120 is not (the next smaller is), so the height's limit is somewhere from 107 to 119; the
// width's has not been met (192 is shown).  Beside: 64 x 167 is shown and 128 x 168 is not, which
// is taken as a limit on the width.  The figures between are estimates.
const PICTURE_ROOM = { above: [270, 112], beside: [112, 232] };

// A picture this many times as tall as it is wide, or more, goes beside the words.  On film the
// tallest picture above them is 64 x 71 (1.11 times) and the squattest beside them 64 x 84 (1.31
// times); the figure between is an estimate.
const BESIDE_FROM = 1.2;

// The building's name (MAIN10), by shape; a line of status under it, 15 further in.
const NAME_AT = { plain: [22, 42], above: [22, 160], beside: [140, 42] };

const NAME_PITCH = 16;

const STATUS_DOWN = 21;

const STATUS_IN = 15;

// The rows (MAIN9): the first is 29 under the name, or 49 where a line of status stands between;
// 14 from one to the next; a row left empty between two groups.  Labels start a pixel right of the
// name, values 138 right of it (136 where the picture is beside).
const ROWS_DOWN = 29;

const ROWS_DOWN_STATUS = 49;

const ROW_PITCH = 14;

const VALUE_IN = { plain: 138, above: 138, beside: 136 };

// How far from the window's right edge a value may reach before it runs on to another line.
const VALUE_RIGHT = 10;

// The rows come in three groups: what every tile has, the figures of the thing itself, and what
// it costs a month (the numbers are the labels' in the game's SC3StringsQuery table).
const GENERAL = new Set([
  0x1b5,
  0x02,
  0x17f,
  0x08,
  0x0e,
  ZONE_TAG_ROW,
  WHY_ROW,
  0x04,
  0x07,
  0x1b,
  0x22,
  0x29,
  0x187,
  0x18e,
  0x31,
]);

const FUNDING = 0x86;

// A line is left empty where the rows go on to a later group, not where they go back to an
// earlier one: Longplay #1's hospital has its doctors straight after its Funding Cost, the
// college an empty line between its grade and its Funding Cost (parts 8 and 10).
//
// Which group a row is in: 0, 1 or 2; the architect of a user-made building, which the game adds
// with the last of all sorting keys (0xffffffff, SIMGEOM.DLL 0x1001d943), in a group of its own
// after them (where the game leaves a gap before it has not been seen: an estimate).
const rowGroup = (row) =>
  GENERAL.has(row.id) ? 0 : row.id === FUNDING ? 2 : row.id === ARCHITECT_ROW ? 3 : 1;

// The Replace button (Unlimited's) and the Make Historical tick box, from the window's bottom
// left: alone, Replace's plate is 16 in and 38 up (SIMUI.DLL 0x10062947 puts it 16 in and 5 above
// the bottom less its height, 33); with the tick box it is 20 in and 58 up and the
// box 23 up (138 in where the picture is beside).
const REPLACE_ALONE = [16, 38];

const REPLACE_ABOVE_TICK = 58;

const TICK_UP = 23;

const BUTTONS_IN = { plain: 20, above: 20, beside: 138 };

// The picture of what was asked about (queryAt()'s `picture`) at each of the city's five zooms,
// smallest first: { name, scale } with the name Assets.sprite() takes and how many times over the
// picture is drawn, null where there is none.  Most buildings have no picture of their own for the
// closest zoom: their table gives the one before it with the flag 2, and the city draws that at
// twice its size (render/scene.js).  The window does the same, which is what makes the pumping
// station's box 130 x 100 on film from a picture of 64 x 49.  A building's moving parts are set
// in, as in the viewer's list of buildings.
export function queryPictures(assets, picture) {
  const occupant = assets.occupant(picture.typ || 0x57e, picture.id);
  const key = occupant && occupant.get(0x67);
  return tablePictures(assets, key && key[0]);
}

// The same for a table of pictures named by its key (an occupant's property 0x67, or a user-made
// building's table in BAT.DAT).
export function tablePictures(assets, tableKey) {
  const table = tableKey && assets.spriteTable(tableKey);
  const pictures = [];
  for (let zoom = 0; zoom < 5; zoom++) {
    let name = null;
    let scale = 1;
    if (table && table.entries[8]) {
      name = wholeName(assets, table, zoom, 0);
      scale = table.entries[zoom * 4] && table.entries[zoom * 4].flag === 2 ? 2 : 1;
    } else if (table && zoom === 2 && table.entries[0]) {
      name = table.entries[0].sprite;
    }
    pictures.push(name ? { name, scale } : null);
  }
  return pictures;
}

// Which shape a building's picture gives the window and which of the city's five zooms it is
// shown at.  `sizes` is the picture's [width, height] as drawn at each zoom, smallest first, null
// where there is none.  The picture's own shape decides the window's (a tall one stands beside the
// words), and of the zooms the largest that the shape has room for is shown: a hospital, three
// tiles wide, is shown 96 wide and not 192, as on film.  Returns { shape, zoom }, or null when
// there is no picture.
export function queryPicture(sizes) {
  const largest = sizes.findLast(Boolean);
  if (!largest) {
    return null;
  }
  const shape = largest[1] >= largest[0] * BESIDE_FROM ? 'beside' : 'above';
  const room = PICTURE_ROOM[shape];
  for (let zoom = sizes.length - 1; zoom >= 0; zoom--) {
    const size = sizes[zoom];
    if (size && size[0] <= room[0] && size[1] <= room[1]) {
      return { shape, zoom };
    }
  }
  // too large even at its smallest (no picture in the game's files is): the smallest there is
  return { shape, zoom: sizes.findIndex(Boolean) };
}

// Which of the two controls at the bottom a building's window has.  Replace is there when the
// building is on the game's list of those that may be replaced (SIMUI.DLL 0x10062628 asks
// SIMINIT.DLL's list through 0x10063fbc; query.js sets `replaceable`): of the placed buildings an
// incinerator and a library are on it and a pumping station and a subway station are not, as on
// film.  The list is asked about the building's own kind, which a building still going up is not
// yet (the windows on film have only the tick box), so it has none.  Make Historical, from the
// windows on film: a home, shop or factory has it whatever its state; rubble has neither.  The
// game's building rows (SIMGEOM.DLL 0x10024603) end with the tick whatever the building's state, so
// an abandoned one has it too; whether a placed building has it has not been read, so it has not.
function queryButtons(answer) {
  const building = answer.what === 'building' ? answer.building : null;
  if (!building) {
    return { replace: false, historical: false };
  }
  const state = building.st & 255;
  const zoned = !!kindOfFam(building.fam);
  return {
    replace: !!answer.replaceable && state !== BUILDING,
    historical: zoned && (state === OCCUPIED || state === BUILDING || state === ABANDONED),
  };
}

// The rows' room (SIMUI.DLL 0x10062454): from the window's left (20, or 138 where the picture is
// beside) to 8 short of its right, from 10 under the name's room (or the status's) to 40 above its
// bottom.  In the port's pixels its top is a row under the first row's top.  Where Replace and
// the Make Historical tick box are both there, Replace (at 58 up) stands in that room: the rows
// end 2 above it, as they end 2 above Replace alone on film (an estimate).
const ROWS_LEFT = { plain: 20, above: 20, beside: 138 };

const ROWS_RIGHT = 8;

const ROWS_BOTTOM = 40;

const ROWS_ABOVE_REPLACE = 2;

// The scroll bar the rows take when there are more than fit (Longplay #1's hospital, college and
// school: 308 x 395, the bar 285 to 300 across and 188 to 354 down): 16 wide, its right edge on
// the rows' room's, as tall as the room.  With it the values start 10 further left (150 for 160
// on film, and the labels run on to second lines sooner).
export const QUERY_BAR = 16;

const BAR_RIGHT = 23;

const VALUE_IN_BAR = 10;

// How far left of the bar a value may reach before it runs on to another line (ours, as the
// window's right edge is without the bar).
const BAR_CLEAR = 2;

// Lays the window out.  `answer` is queryAt()'s; `shape` one of QUERY_SIZE's with `picture` the
// picture's [width, height] (or 'plain' and null); `wrap(font, text, width)` cuts a text into
// lines (the kit's Paint has it).  Returns
//   { shape, w, h, picture: { x, y, w, h } | null,
//     texts: [{ name, x, y, text, font, tone, line? }],
//     rows: { x, y, w, h, first, lines, fits, pitch },
//     bar: { x, y, w, h } | null,
//     replace: { x, y } | null, historical: { x, y } | null, nameWidth, namePitch }
// with every place in the window's own pixels.  The window keeps the game's size: the rows'
// texts carry `line`, which of the rows' lines they are on (counted from 0, a row left empty
// between groups counted), and where there are more lines than the room holds (`fits`), the
// game's scroll bar stands at `bar` and the rows are shown `fits` lines at a time from the one
// scrolled to (the texts' `y` are those with none scrolled past).  A name too long for the
// window runs on to a second line (ours, as the film does not show one) and the rows start that
// much lower.
export function layoutQuery(answer, shape, picture, { wrap }) {
  const [w, h] = QUERY_SIZE[shape];
  const texts = [];
  const [nameX, nameTop] = NAME_AT[shape];
  const nameWidth = w - nameX - 10;
  const nameLines = answer.name ? wrap('main10', answer.name, nameWidth) : [''];
  nameLines.forEach((line, i) => {
    texts.push({
      name: 'name',
      x: nameX,
      y: nameTop + i * NAME_PITCH,
      text: line,
      font: 'main10',
      tone: '',
    });
  });
  const nameY = nameTop + (nameLines.length - 1) * NAME_PITCH;
  if (answer.status) {
    texts.push({
      name: 'status',
      x: nameX + STATUS_IN,
      y: nameY + STATUS_DOWN,
      text: answer.status,
      font: 'main9',
      tone: '',
    });
  }
  const buttons = queryButtons(answer);
  const left = BUTTONS_IN[shape];
  const replace = !buttons.replace
    ? null
    : buttons.historical
      ? { x: left, y: h - REPLACE_ABOVE_TICK }
      : { x: REPLACE_ALONE[0], y: h - REPLACE_ALONE[1] };
  const historical = buttons.historical ? { x: left, y: h - TICK_UP } : null;
  const first = nameY + (answer.status ? ROWS_DOWN_STATUS : ROWS_DOWN);
  const top = first - 1;
  const bottom = Math.min(h - ROWS_BOTTOM, replace ? replace.y - ROWS_ABOVE_REPLACE : h);
  const roomLeft = ROWS_LEFT[shape];
  const roomRight = w - ROWS_RIGHT;
  const fits = Math.floor((bottom - first) / ROW_PITCH);
  const labelX = nameX + 1;
  // the rows laid out with or without the bar beside them
  const lay = (withBar) => {
    const rows = [];
    const valueX = nameX + VALUE_IN[shape] - (withBar ? VALUE_IN_BAR : 0);
    const valueRight = withBar ? w - BAR_RIGHT - BAR_CLEAR : w - VALUE_RIGHT;
    let line = 0;
    let group = -1;
    answer.rows.forEach((row, index) => {
      if (group >= 0 && rowGroup(row) > group) {
        line++;
      }
      group = rowGroup(row);
      // a label too long for its column runs on to a second line, the value beside the last
      const lines = wrap('main9', row.label, valueX - labelX - 4);
      lines.forEach((text, i) => {
        rows.push({
          name: 'label' + index,
          x: labelX,
          y: first + (line + i) * ROW_PITCH,
          text,
          font: 'main9',
          tone: '',
          line: line + i,
        });
      });
      line += lines.length - 1;
      const value = row.gap ? '. . .' : String(row.value);
      // a value too long for the window (a reason for abandonment can be) runs on under itself:
      // ours, as no window on film has one that long
      const values = wrap('main9', value, valueRight - valueX);
      values.forEach((text, i) => {
        rows.push({
          name: 'value' + index,
          x: valueX,
          y: first + (line + i) * ROW_PITCH,
          text,
          font: 'main9',
          tone: row.gap ? 'faint' : row.tone,
          line: line + i,
        });
      });
      line += values.length;
    });
    return { rows, lines: line };
  };
  let laid = lay(false);
  let bar = null;
  if (laid.lines > fits) {
    laid = lay(true);
    bar = { x: w - BAR_RIGHT, y: top, w: QUERY_BAR, h: bottom - top };
  }
  texts.push(...laid.rows);
  let box = null;
  if (picture) {
    const [middleX, twiceMiddleY] = PICTURE_MIDDLE[shape];
    box = {
      x: middleX - (picture[0] >> 1) - 1,
      y: ((twiceMiddleY - picture[1]) >> 1) - 1,
      w: picture[0] + BOX_MORE,
      h: picture[1] + BOX_MORE,
    };
  }
  return {
    shape,
    w,
    h,
    picture: box,
    texts,
    rows: {
      x: roomLeft,
      y: top,
      w: roomRight - roomLeft,
      h: bottom - top,
      first,
      lines: laid.lines,
      fits,
      pitch: ROW_PITCH,
    },
    bar,
    replace,
    historical,
    nameWidth,
    namePitch: NAME_PITCH,
  };
}
