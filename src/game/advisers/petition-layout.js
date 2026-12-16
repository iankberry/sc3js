// The petitioner's window as the game draws it, and what it shows for one petition: pure measures
// and lookups, no drawing (petition-window.js draws).  docs/ui/PETITIONS-NOTES.md says where each
// figure comes from: the window's builder in SIMUI.DLL (0x1000690a, 0x180 by 0x162 as the
// adviser's) and Longplay #1, where three petitions are up at (1011, 456) on a screen 1920 by
// 1080 (part 1 at 5:43, a Haunted House; part 2 at 11:40, a Statue for the mayor, which asks
// nothing; part 5 at 9:30, a Defense Contractor, whose words scroll).

// The text tables of a petition's words (Sc3StringsPetitioner*.IXF, by the petition's number; the
// Holidays tables hold numbers 300 on), by file name without its ending.
export const PETITION_PARTS = [
  'heading',
  'name',
  'message',
  'button1',
  'button2',
  'reaction1',
  'reaction2',
  'advice',
  'ticker',
  'tickerx',
  'tickery',
];

export const petitionTable = (part, holidays) =>
  (holidays ? 'sc3holidaysstringspetitioner' : 'sc3stringspetitioner') + part;

// The groups of the three tables of headlines (PetitionerManager.ini [PETITIONER_STRINGS_TICKER],
// _X and _Y), each with its Holidays twin: the headline when the petitioner comes (green, a click
// on it opens the window), and the one after a yes and after a no.
export const PETITION_TICKER = {
  came: { plain: 0x026dd322, holidays: 0x649b17db },
  yes: { plain: 0xe27ebf4d, holidays: 0x549b17df },
  no: { plain: 0xe27ebf70, holidays: 0x049b17e2 },
};

// The texts of the window's own words (SC3StringsWindow).
export const PETITION_WORDS = { takeAction: 0x78, impact: 0x79, dismiss: 0x2de };

// The advisers by the number PetitionerExtraInfo.INI gives a petition (the builder's switch at
// 0x10006a74 over the advisers' classes): 0 for none.
const PETITION_ADVISERS = [
  null,
  'utilities',
  'finance',
  'planner',
  'environment',
  'safety',
  'transportation',
  'health',
];

// The petitioners' faces (52DB60A0_Advisors.ixf: 0xff01 to 0xff15, 92 by 115, one picture each),
// by the number PetitionerExtraInfo.INI gives a petition.
export const petitionerFace = (number) => 0xff00 + number;

// The window, in its own pixels, as on film (the builder's places agree where it gives them):
//  - three more blue plates joined to the frame's: the "Take Action:" tab, the column the two
//    round buttons stand in (it runs up under the tab, so that no line parts them), and the
//    Impact Analysis box (a petition that asks nothing has none of these, but a block for its one
//    button);
//  - the petitioner's name in MAIN9, its capitals at 44, its first letter's ink at 21;
//  - the face in a sunken line (dark along the top and left, light along the bottom and right,
//    drawn over the picture's own edge);
//  - the words' paper from 121 to 378 (258 wide, the builder's 0x102), down to 259 under a
//    petition that asks (202 tall), else to 348 (291, the builder's 0x123); the words in black
//    MAIN9 12 in (the builder's 0xc), cut to lines 26 narrower than the paper (all three
//    petitions on film break where that width breaks them, and 24 does not), the first line's
//    capitals 7 below the paper's top, a line every 14; 13 lines show in the short paper, and
//    more scroll, with the bar from 364 to 379;
//  - "Take Action:" at (21, 271 capitals) in the darker blue of words on a plate;
//  - the two round buttons (42DEC7D2_GonzoCtrls #2, 26 by 25) at (19, 290) and (19, 318), their
//    words beside them at 58, capitals 5 below each button's top; a petition that asks nothing
//    has one at (19, 318), "Dismiss Petitioner" in two lines in 62 by 28 at (56, 318);
//  - "Impact Analysis:" in two lines in 61 by 48 at (276, 297), and the round button with a
//    question in a bubble (36 by 24) at (337, 317); the words of both boxes 2 in from their
//    left (on film their ink starts at 58 and 278).
export const PETITION_AT = {
  w: 384,
  h: 354,
  plates: {
    asks: [
      [4, 262, 117, 26],
      [4, 262, 47, 88],
      [272, 293, 107, 56],
    ],
    gift: [[4, 310, 47, 40]],
  },
  name: [21, 44],
  face: [19, 58, 92, 115],
  paper: { x: 121, y: 58, w: 258, asks: 202, gift: 291 },
  words: { inset: 12, room: 26, capitals: 7, line: 14, margin: 4 },
  bar: { x: 364, w: 16 },
  takeAction: [21, 271],
  bulbs: {
    asks: [
      [19, 290],
      [19, 318],
    ],
    gift: [[19, 318]],
  },
  bulb: { w: 26, h: 25 },
  bulbWords: { x: 58, capitals: 5 },
  dismiss: [56, 318, 62, 28],
  impact: [276, 297, 61, 48],
  boxIn: 2,
  bubble: [337, 317],
  // the darker blue of the words on the plates, and the navy of the rest (as on film)
  onPlate: '#21348c',
  navy: '#313363',
  // the sunken line round the face: dark along the top and left, light along the bottom and right
  faceDark: '#848bc8',
  faceLight: '#f8f6ff',
};

// Where the window first opens on a desk of a size.  The game opens it where the player last left
// it, which it keeps in its preferences (the builder reads it at 0x1000696b, its close keeps it at
// 0x10007b92), and at (8, 8) while nothing is kept; on film all three petitions stand at
// (1011, 456) of 1920 x 1080, where that player had left the window.  At (8, 8) our own gear
// would cover its title, so here it first comes in the middle of the screen (ours), then
// where it was left (settings.petitionAt).
export function petitionOpensAt(deskW, deskH) {
  const { w, h } = PETITION_AT;
  return [Math.max(0, Math.round((deskW - w) / 2)), Math.max(0, Math.round((deskH - h) / 2))];
}

// A petition's words with the names put in: the city's, the mayor's (where the city has none,
// "Mayor %YOURNAME%" and "%YOURNAME%" become "Mayor"), the money a deal pays a month (%X%,
// `money` already written as the game writes money) and a neighbour (%NEIGHBOR%, %ANYNEIGHBOR%;
// "a neighbor" where the city has none).  A neighbour's deal brings its own marks in `marks`
// (dealMarks): %X%, %Y%, %W%, %Z% and %YEAROFDEAL%; and the holiday's parade (%PARADENAME%,
// disasters/parade.js paradeName).
export function petitionWords(text, { city, mayor, neighbour, parade }, money = '', marks = null) {
  if (!text) {
    return '';
  }
  let out = text;
  if (!mayor) {
    out = out.replace(/Mayor %YOURNAME%/g, 'Mayor').replace(/%YOURNAME%/g, 'Mayor');
  }
  if (marks) {
    out = out.replace(/%(X|Y|W|Z|YEAROFDEAL)%/g, (all, mark) => marks[mark] || all);
    neighbour = marks.NEIGHBOR || neighbour;
  }
  return out
    .replace(/%PARADENAME%/g, parade || '')
    .replace(/%YOURNAME%/g, mayor)
    .replace(/%YOURCITY%/g, city || 'our city')
    .replace(/%X%/g, money)
    .replace(/%(ANY)?NEIGHBOR%/g, neighbour || 'a neighbor')
    .trim();
}

// The marks of a neighbour's deal or offer in its petitions' words (`write` writes money as the
// game does): where the city sells (or takes garbage) %X% is the size and %Y% the monthly sum;
// where it buys %Y% is the rate and %W% the least it pays in a month; %Z% the penalty for ending
// it; %YEAROFDEAL% the year it was made; the neighbour by name.
export function dealMarks(deal, write) {
  const sells = (deal.kind & 1) === 1;
  return {
    NEIGHBOR: deal.name || '',
    X: sells ? deal.size.toLocaleString('en-US') : '',
    Y: write(sells ? deal.monthly : deal.rate),
    W: write(deal.least),
    Z: write(deal.penalty),
    YEAROFDEAL: String(deal.year || ''),
  };
}

// The note over the window when an adviser's analysis or the petitioner's answer is shown, in the
// window's pixels from the note's corner at (23, 50): 337 by 254, a white line along its top and
// left and a black one along its bottom and right, a blue border 11 wide with a light line round
// its inside edge (at 11 and 325 across, 11 and 242 down), the clouds inside; the heading in MAIN9
// at (19, 23 capitals): the adviser's full title (SC3StringsSim, NOTE_TITLE); the words' paper
// 204 by 199 at 37 down, the words 12 in and cut 26 narrower than the paper, their first capitals
// 9 below its top; the face (92 by 115) at 37 down, in the same sunken line;
// under it a blue square 92 by 49 at 187 down with the tick in its middle.  The adviser's note
// has the paper on the left and the face on the right; the petitioner's the other way round.
export const NOTE_AT = {
  x: 23,
  y: 50,
  w: 337,
  h: 254,
  border: 11,
  heading: [19, 23],
  paper: { y: 37, w: 204, h: 199 },
  words: { inset: 12, room: 26, capitals: 9, line: 14 },
  faceY: 37,
  square: { y: 187, w: 92, h: 49 },
  tick: [25, 8],
  left: 17,
  right: 227,
  paperRight: 115,
};

// The advisers' full titles over their notes, in SC3StringsSim ("Health, Education and Aura
// Advisor" on film, where the adviser's window has SC3StringsWindow's short "HEA Advisor").
export const NOTE_TITLE = {
  utilities: 0x51,
  finance: 0x52,
  health: 0x53,
  environment: 0x54,
  safety: 0x55,
  transportation: 0x56,
  planner: 0x57,
};

// What PetitionerExtraInfo.INI (and its Holidays twin) say of each petition: Map from its number
// to { face, adviser }, adviser a key of ADVISER_PEOPLE or null.  `ini` is the Map of settings
// files from SYS.PAK by lower-case name.
export function readPetitionerInfo(ini) {
  const out = new Map();
  for (const name of ['petitionerextrainfo.ini', 'holidayspetitionerextrainfo.ini']) {
    for (const line of (ini && ini.get(name)) || []) {
      const match = line.match(/^\s*0x([0-9a-f]+)\s*=\s*(\d+)\s*,\s*(\d+)/i);
      if (match) {
        out.set(parseInt(match[1], 16), {
          face: parseInt(match[2], 10),
          adviser: PETITION_ADVISERS[parseInt(match[3], 10)] || null,
        });
      }
    }
  }
  return out;
}

// The window's title: the petition's heading, cut with "..." where it would run under the X (on
// film "Teens Call For Haunted House For Hallow..."), `width(text)` in TITLE12.
export const TITLE_ROOM = 336;

export function cutTitle(text, width, room = TITLE_ROOM) {
  if (width(text) <= room) {
    return text;
  }
  let cut = text;
  while (cut.length && width(cut + '...') > room) {
    cut = cut.slice(0, -1);
  }
  return cut.trimEnd() + '...';
}

// The lines of a petition's words in the paper, cut to the width by `wrap(text, width)` (the
// paint's, in MAIN9): { lines, fits, scrolls, wide }.  Where they do not all fit, they are cut
// again to the room the scroll bar leaves.
export function petitionLines(message, asks, wrap) {
  const { paper, words, bar } = PETITION_AT;
  const tall = asks ? paper.asks : paper.gift;
  const fits = Math.floor((tall - 2 * words.margin) / words.line);
  let wide = paper.w - words.room;
  let lines = wrap(message, wide);
  const scrolls = lines.length > fits;
  if (scrolls) {
    wide -= bar.w;
    lines = wrap(message, wide);
  }
  return { lines, fits, scrolls, wide, tall };
}

// Where a label of `count` lines puts its first line's capitals in a box `tall` high from `top`:
// the lines (14 apart) in its middle, capitals 3 below a line's top (the Impact Analysis label
// and Dismiss Petitioner as on film).
export const centredCapitals = (top, tall, count, line = 14) =>
  top + Math.floor((tall - count * line) / 2) + 3;
