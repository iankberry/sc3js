// The pictures the window kit is cut from: which file each is in, its number there, the size of
// one frame and how many frames lie side by side.  docs/ui/GAME-PAGE-NOTES.md says how each was
// found and what its frames are.
import { UI_FILE } from './art.js';

// A button's frames, left to right.
export const BUTTON = { disabled: 0, normal: 1, pressed: 2, hover: 3 };

// A tick box's or a radio button's frames: add 1 for "off"; then plain, under the pointer,
// pressed, disabled.
export const TICK = { plain: 0, hover: 2, pressed: 4, disabled: 6 };

// The scroll bar's frames.
export const SCROLL = {
  left: 0,
  leftPressed: 1,
  thumbAcross: 2,
  trackAcross: 3,
  right: 4,
  rightPressed: 5,
  up: 6,
  upPressed: 7,
  thumb: 8,
  track: 9,
  down: 10,
  downPressed: 11,
};

export const PIECES = {
  // the clouds every window is filled with, laid from the window's top left corner
  body: { file: UI_FILE.sys, number: 0xe2b14588, w: 256, h: 256, frames: 1 },
  // the X at a window's top right
  close: { file: UI_FILE.sys, number: 0x453ba1f4, w: 23, h: 23, frames: 4 },
  // the left arrow beside the X of a page that leads back (SIMUI.DLL 0x1002c38d puts the title
  // plate's buttons side by side from its right end).  The game's picture is 24 x 25 a frame, with
  // a column and two rows of shadow that the X above (its own 23 x 23 picture) leaves out: cut the
  // same way (`step` frames apart, from `from`) so that the two match
  back: { file: UI_FILE.sys, number: 0x651ad701, w: 23, h: 23, frames: 4, step: 24, from: [1, 0] },
  // the tick at a window's bottom right
  ok: { file: UI_FILE.sys, number: 0xa2defd9a, w: 42, h: 32, frames: 4 },
  tick: { file: UI_FILE.sys, number: 0xc2d6e93a, w: 13, h: 13, frames: 8 },
  radio: { file: UI_FILE.sys, number: 0x0000000a, w: 12, h: 12, frames: 8 },
  // a slider lying down: its left end, 58 columns of track, its right end, then the knob (20 wide)
  slider: { file: UI_FILE.sys, number: 0xc2b99e09, w: 80, h: 20, frames: 1 },
  scroll: { file: UI_FILE.sys, number: 0xe2b99e01, w: 16, h: 16, frames: 12 },
  // the arrow at the right of a drop-down list
  drop: { file: UI_FILE.sys, number: 0x62b99d31, w: 16, h: 16, frames: 4 },
  // a button with words on it, on its blue plate; stretched by repeating its middle
  pill: { file: UI_FILE.sys, number: 0xe2b66db8, w: 54, h: 33, frames: 4 },
  // a message box's pictures: an error, a warning, a note, a question
  sign: { file: UI_FILE.sys, number: 0x42e55fd4, w: 32, h: 29, frames: 4 },
  // a round button with an arrow on it: its two ends are what a round button with words is
  // pieced from (the tips window's Next Tip; docs/ui/OPENING-SCREENS-NOTES.md)
  round: { file: UI_FILE.sys, number: 0xba096c28, w: 42, h: 32, frames: 4 },
  // the round button with a question in a bubble, on the advisers' bars of the Ordinances window
  // (docs/ui/ORDINANCES-NOTES.md)
  bubble: { file: UI_FILE.sys, number: 0x82d6f678, w: 36, h: 24, frames: 4 },
  // the round button of the petitioner's window ("Accept", "Reject", "Dismiss Petitioner"): a
  // ring that goes light grey while pressed (docs/ui/PETITIONS-NOTES.md)
  bulb: { file: UI_FILE.gonzo, number: 2, w: 26, h: 25, frames: 4 },
  // the llama of the tips window, on its own paper
  llama: { file: UI_FILE.sys, number: 0xe2b99e03, w: 128, h: 143, frames: 1 },
  // the Load City window's small map where a file has none: the game's sign in a diamond
  noMap: { file: UI_FILE.dialogs, number: 0x22bf46cb, w: 194, h: 194, frames: 1 },
};
