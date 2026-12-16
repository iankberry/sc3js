// The game's credits as data: what the maker's sign on the main menu opens.  The shell draws them
// (SC3U.exe, the credits screen 0x4286d7 to 0x429c7d): the game's logo at the top of a black
// screen, and under it a column 550 wide in which the credits roll up from the bottom and fade in
// and out at its edges.  docs/ui/CREDITS-NOTES.md says what was read where.  A plain module with
// no page in it, so the checks read it in Node.

// The logo over the credits: a picture of MAIN.IXF, in the middle of the screen, 20 from its top
// (0x4288ae, 0x429b95).
export const CREDITS_LOGO = { number: 0x22729940, w: 357, h: 119, top: 20 };

// The column the credits roll in: 550 wide (0x4286c2), in the middle of the screen; its top as
// far down as the logo is tall and 40 more, and its foot 20 above the screen's (on a screen taller than 600, 20 above
// the foot of the 600 in its middle: 0x428926 to 0x42896a).
const CREDITS_COLUMN = { w: 550, below: 40, foot: 20 };

// The rows fade in and out over 72 pixels at the top and the foot of the column (0x428a2c to
// 0x428b55: an alpha of row x 256 / 576 in the game's 32 steps).
export const CREDITS_FADE = 72;

// How fast the credits roll: SC3Tune.ini [CreditsTunables] ScrollRateInPixelsPerMinute (1500 in
// the game's file; the code's own figure is the same, 0.025 a thousandth of a second), and at
// most 4 pixels a frame (MaxPixelsToScrollPerFrame, not in the file: 0x428734).  A frame that
// would roll less than a pixel waits for the next.
export const CREDITS_PACE = { perMinute: 1500, mostAFrame: 4 };

// The font and colours: SERIF17 (font 0x10 of the shell, 0x40f668) in a pale gold (255, 222,
// 144) over a near-black shadow (20, 20, 20) two pixels right and down (0x428bba, 0x42966f).
export const CREDITS_TEXT = { font: 'serif17', colour: '#ffde90', shadow: '#141414', drop: 2 };

// The text table and its two halves: the headings are numbers 1 to 0xbc, and the names that go
// with a heading are 0xc7 further on (0x428c95, 0x428dac).
export const CREDITS_TABLE = 'sc3stringscredits';
export const CREDITS_HEADINGS = 0xbd;
export const CREDITS_NAMES_FROM = 0xc7;

// The first character of each line says how it is laid out (0x428d6e, 0x429689):
//   1  a title, in the middle of the column (the song names)
//   2  on the left, alone
//   3  on the right (a name)
//   4  on the left, with the next line on the right of the same row (a heading and its first name)
//   5  not shown: a heading that begins with it is left out with its names
// A heading without one is a 4; a name without one is a 3.
export const CREDIT_STYLE = { title: '1', left: '2', right: '3', heading: '4', skip: '5' };

// The rows of the credits from the text table (`text(number)` gives a text, '' where there is
// none), as the shell makes them: { style, left, right } for every row, the words without their
// first character.
export function creditRows(text) {
  const lines = [];
  for (let n = 1; n < CREDITS_HEADINGS; n++) {
    const heading = text(n);
    if (heading.startsWith(CREDIT_STYLE.skip)) {
      continue;
    }
    const styled = (line, otherwise) => (/^[1-5]/.test(line) ? line : otherwise + line);
    lines.push(styled(heading, CREDIT_STYLE.heading));
    // the names: every line of the text, each a row of its own (an empty text is one empty row)
    let names = text(n + CREDITS_NAMES_FROM);
    if (!names.endsWith('\n')) {
      names += '\n';
    }
    for (const line of names.slice(0, -1).split('\n')) {
      lines.push(styled(line, CREDIT_STYLE.right));
    }
  }
  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const style = lines[i][0];
    const words = lines[i].slice(1);
    if (style === CREDIT_STYLE.heading) {
      // the heading on the left and the line after it on the right of the same row
      const next = i + 1 < lines.length ? lines[++i].slice(1) : '';
      rows.push({ style, left: words, right: next });
    } else if (style === CREDIT_STYLE.right) {
      rows.push({ style, left: '', right: words });
    } else {
      rows.push({ style, left: words, right: '' });
    }
  }
  return rows;
}

// Where the logo and the column go on a screen of `w` by `h`: { logo: [x, y], column: { x, y,
// w, h } }.
export function creditsPlace(w, h) {
  const logo = [Math.floor((w - CREDITS_LOGO.w) / 2), CREDITS_LOGO.top];
  const top = CREDITS_LOGO.h + CREDITS_COLUMN.below;
  let foot = h - CREDITS_COLUMN.foot;
  if (h >= 600) {
    foot = Math.min(foot, Math.floor((h - 600) / 2) + 600 - CREDITS_COLUMN.foot);
  }
  return {
    logo,
    column: {
      x: Math.floor((w - CREDITS_COLUMN.w) / 2),
      y: top,
      w: CREDITS_COLUMN.w,
      h: foot - top,
    },
  };
}

// The roll as it stands: how far it has gone in pixels (`rolled`) and the time it was last moved
// on (`since`).  `creditsRollOn` moves it on to the time `now` as the shell does each frame (0x429437
// to 0x42948d, 0x429ad0 to 0x429afb): the pixels the time is worth, at most `mostAFrame`; where
// it was held back the time starts again from now, otherwise only the time those pixels took is
// used up.
export function creditsRollOn(roll, now, perMinute = CREDITS_PACE.perMinute) {
  const perMs = perMinute / 60000;
  const worth = Math.floor((now - roll.since) * perMs);
  if (worth <= 0) {
    return 0;
  }
  const step = Math.min(worth, CREDITS_PACE.mostAFrame);
  roll.rolled += step;
  roll.since = step < worth ? now : roll.since + Math.round(step / perMs);
  return step;
}

// Where row `k` (from 0) of rows `line` tall stands in a column `h` tall once the roll has gone
// `rolled` pixels: the top of its line, from the column's top.  The shell keeps 20 pixels in hand
// at the start and draws each row into a strip under the column as the roll reaches it
// (0x428720, 0x429575 to 0x429611).
export const creditRowTop = (k, rolled, h, line) => h + 20 + k * line - rolled;

// Whether the roll is over: the shell ends it once the last row is 50 pixels past the column's
// top (0x4295b3 to 0x4295e2), and goes back to the menu.
export const creditsEnded = (rows, rolled, h, line) => 20 + rolled - rows * line > h + 50;
