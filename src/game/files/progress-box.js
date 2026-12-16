// The box that fills while a city is read or written: "Loading..." and "Saving...", a red bar on
// its paper.  As on film (docs/ui/OPENING-SCREENS-NOTES.md, "The box that fills"): 256 by 154 in
// the middle of the screen, with no X; it goes away by itself.
import { Paper, ProgressBar } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';

const PROGRESS_BOX = { w: 256, h: 154, foot: 37, paper: [16, 38, 236, 71], bar: [31, 68, 206, 16] };

// The window's titles, of SC3StringsWindow.
export const PROGRESS_TITLE = { loading: 0x2dc, saving: 0x2dd };

// Opens the box on a desk under one of its titles.  Returns { win, set(part), close() }: `set`
// fills the bar to a part of the way (0 to 1).
export function openProgress(desk, title) {
  const win = new GameWindow({
    name: 'progress',
    w: PROGRESS_BOX.w,
    h: PROGRESS_BOX.h,
    title: desk.paint.art.text('sc3stringswindow', title),
    modal: true,
    foot: PROGRESS_BOX.foot,
    shuts: false,
    stays: true,
  });
  win.add(new Paper(...PROGRESS_BOX.paper), 'paper');
  const bar = win.add(new ProgressBar(...PROGRESS_BOX.bar), 'bar');
  desk.open(
    win,
    Math.floor((desk.w - PROGRESS_BOX.w) / 2),
    Math.floor((desk.h - PROGRESS_BOX.h) / 2),
  );
  return {
    win,
    set: (part) => {
      bar.part = part;
      desk.touch();
    },
    close: () => desk.close(win),
  };
}
