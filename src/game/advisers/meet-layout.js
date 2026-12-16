// The Meet window's measures and lists, apart from the window so that the Node check can read
// them.  Everything is from the window's builder in SIMUI.DLL (0x10004405), checked against film
// (Longplay #1 part 1, 5:55, where the window stands whole at 1920 x 1080); docs/ui/MEET-NOTES.md
// says which is which.

// The words of the window: its title, the two headings (SC3StringsWindow).
export const MEET_WORDS = { title: 0x62, issues: 0x63, advisors: 0x64 };

// The number the toolbar's Meet button, the key Ctrl + A (command 19) and every way back to the
// window send (SIMUI.DLL 0x100032ea sends it to 0x100034d4).
export const MEET_COMMAND = 0x724a82d0;

// The advisers from left to right.  The builder lays the simulation's list of advisers from the
// right (the first at x = 7 x 52 - 33): utilities, transportation, public safety, environment,
// planner, health and finance, so that the window reads finance first (on film, and the manual's
// picture, p. 60).
export const MEET_ORDER = [
  'finance',
  'health',
  'planner',
  'environment',
  'safety',
  'transportation',
  'utilities',
];

// The measures:
//  - the window 52 for each adviser and 19 more wide (383 for seven), 354 tall (0x162);
//  - a blue band across it under the faces, from 130 (0x82, the builder's divider) 7 tall,
//    joined to the frame as the title plate is (film);
//  - "Advisors:" and "Petitioner Issues:" in MAIN9 in boxes at (19, 38) and (19, 144), their
//    capitals at 43 and 149 (film);
//  - each adviser's small face, 45 x 56, a button at y 60, 52 apart from x 19;
//  - the list of petitioners from (19, 164) to 5 short of the window's right edge, down to 348.
export const MEET_AT = {
  perAdviser: 52,
  side: 19,
  h: 354,
  band: { y: 130, h: 7 },
  advisors: [19, 43],
  issues: [19, 149],
  faces: { x: 19, y: 60, w: 45, h: 56 },
  list: { x: 19, y: 164, right: 5, bottom: 348 },
};

// How wide the window is for so many advisers.
export const meetWidth = (count) => count * MEET_AT.perAdviser + MEET_AT.side;

// Where the adviser at a place in the window's row stands (0 the leftmost).
export const meetFaceX = (place) => MEET_AT.faces.x + place * MEET_AT.perAdviser;

// The list's rectangle in a window so wide: [x, y, w, h].
export function meetList(width) {
  const { x, y, right, bottom } = MEET_AT.list;
  return [x, y, width - right - x, bottom - y];
}

// The blue band's rectangle in a window so wide, as a plate [x, y, w, h] (4 in from each side,
// as the title plate).
export const meetBand = (width) => [4, MEET_AT.band.y, width - 8, MEET_AT.band.h];

// An adviser's small face in a mood: the set of small faces (0x1000000), the language's set (0,
// English), the adviser and the mood (SIMUI.DLL 0x10004b87, called with its third argument 1).
export const smallFace = (faceSet, mood) => 0x1000000 + (faceSet << 8) + mood;

// Where the window first opens on a desk of a size.  The game opens it where the player last left
// it (its preferences) and at (8, 8) while nothing is kept, as its other advisers' windows; at
// (8, 8) our gear would cover its title, so here it first comes in the middle of the screen, as
// the adviser's and petitioner's windows do (ours for those), then where it was left.
export function meetOpensAt(deskW, deskH, width) {
  return [
    Math.max(0, Math.round((deskW - width) / 2)),
    Math.max(0, Math.round((deskH - MEET_AT.h) / 2)),
  ];
}
