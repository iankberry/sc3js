// The game page's screen: a canvas whose pixels are whole blocks of the screen's own, the layer
// of the game's windows laid over the city in whole blocks of those, and where the pointer is in
// each.  docs/ui/INTERFACE-NOTES.md, "Sharp screens and big windows", is the rule;
// docs/ui/GAME-PAGE-NOTES.md says how it is checked.
//
// Three sizes of pixel are in play:
//   a screen pixel   one dot of the display (the browser calls it a device pixel)
//   a cell           one pixel of the canvas and of the city: `cell` screen pixels across, where
//                    cell is the screen's pixel ratio rounded to a whole number (2 on a Retina
//                    screen, 1 on an ordinary one, and still whole at 1.5 or under the browser's
//                    zoom)
//   a game pixel     one pixel of the interface: `scale` cells across (the interface scale of our
//                    settings: 1, 2 or 3; while the opening screens are up, the largest whole
//                    number at which their 800 by 600 fits the window: opening.js)
// Nothing is ever smoothed: the canvas is shown `pixelated` at exactly cell screen pixels a cell,
// and the layer is copied onto it with smoothing off.
import { settings } from '../app/settings.js';
import { canvas, ctx, page, state } from '../app/state.js';
import { centreOn } from '../app/view.js';
import { Desk } from '../gameui/desk.js';
import { frameLayout } from './frame/frame-layout.js';

// The screen as it stands: the canvas's size in cells, how many screen pixels a cell is, the
// screen's pixel ratio, and the element's size in screen pixels.
export const display = { w: 0, h: 0, cell: 1, ratio: 1, deviceW: 0, deviceH: 0 };

// The windows of the game's interface; made once the art is at hand (startDesk).  While the
// opening screens are up (opening.js) `opening` is true and `fit` gives the scale they are drawn
// at.  `terrainEdit` is true while a new city's
// Terrain Edit screen is up (terrain-edit.js): the city is shown with no frame round it.
export const ui = {
  desk: null,
  opening: false,
  fit: null,
  terrainEdit: false,
  // true while the frame's pieces are put out of sight (the game's Hide Toolbars, F12)
  frameHidden: false,
};

// How many cells a game pixel is across as things stand.
export const deskScale = () => (ui.fit ? ui.fit() : settings.scale);

// The element the canvas fills.
const stage = document.getElementById('stage');

// Sets the canvas's size from the stage's size in screen pixels.
function fit(deviceW, deviceH) {
  const ratio = window.devicePixelRatio || 1;
  const cell = Math.max(1, Math.round(ratio));
  display.ratio = ratio;
  display.cell = cell;
  display.deviceW = deviceW;
  display.deviceH = deviceH;
  display.w = Math.max(1, Math.floor(deviceW / cell));
  display.h = Math.max(1, Math.floor(deviceH / cell));
  // shown at exactly `cell` screen pixels a cell; what is left over at the right and the bottom
  // (less than one cell) stays black
  canvas.style.width = (display.w * cell) / ratio + 'px';
  canvas.style.height = (display.h * cell) / ratio + 'px';
  layDesk();
  state.dirty = true;
}

// Gives the desk the size of the canvas in game pixels.
export function layDesk() {
  if (ui.desk) {
    const scale = deskScale();
    ui.desk.resize(Math.floor(display.w / scale), Math.floor(display.h / scale));
  }
}

// Follows the size of the window and the screen's pixel ratio from now on.
export function watchScreen() {
  page.canvasSize = () => [display.w, display.h];
  page.drawOver = drawDesk;
  // The stage's size in screen pixels.  The browser reports it exactly where it can, which is
  // right under any zoom; elsewhere (Safari) it is worked out from the size in CSS pixels, and so
  // it is where the exact figure does not fit the pixel ratio the page is told (a browser made to
  // pretend to another screen, as the tests do).
  const measure = (exact) => {
    const box = stage.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const fits = (given, css) => given && Math.abs(given - css * ratio) < 1.5;
    fit(
      exact && fits(exact.inlineSize, box.width) ? exact.inlineSize : Math.round(box.width * ratio),
      exact && fits(exact.blockSize, box.height) ? exact.blockSize : Math.round(box.height * ratio),
    );
  };
  const observer = new ResizeObserver((entries) => {
    const exact = entries[0].devicePixelContentBoxSize;
    measure(exact && exact[0]);
  });
  try {
    observer.observe(stage, { box: 'device-pixel-content-box' });
  } catch {
    observer.observe(stage);
  }
  // the pixel ratio changes with the browser's zoom and from one display to another
  const watchRatio = () => {
    matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)').addEventListener(
      'change',
      () => {
        measure();
        watchRatio();
      },
      { once: true },
    );
  };
  watchRatio();
  measure();
}

// Makes the desk the game's windows open on.
export function startDesk(paint) {
  ui.desk = new Desk(paint, () => {
    state.dirty = true;
  });
  layDesk();
  return ui.desk;
}

// Lays the windows over the city: each game pixel a whole block of cells.
export function drawDesk() {
  const desk = ui.desk;
  if (!desk || !desk.windows.length) {
    return;
  }
  const layer = desk.draw();
  const scale = deskScale();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(layer, 0, 0, layer.width * scale, layer.height * scale);
}

// Where a pointer event is on the canvas, in cells.
export function cellAt(event) {
  const box = canvas.getBoundingClientRect();
  const perCell = display.cell / display.ratio;
  return [
    Math.floor((event.clientX - box.left) / perCell),
    Math.floor((event.clientY - box.top) / perCell),
  ];
}

// Where a point in cells is on the desk, in game pixels.
export const deskAt = (x, y) => [Math.floor(x / deskScale()), Math.floor(y / deskScale())];

// The part of the canvas the frame round the city leaves to the city, in cells: all of it until
// the frame is up, and while it is out of sight.
export function cityPart() {
  const desk = ui.desk;
  if (!desk || !desk.find('toolbar') || ui.frameHidden) {
    return { x: 0, y: 0, w: display.w, h: display.h };
  }
  const { city } = frameLayout(desk.w, desk.h);
  return {
    x: 0,
    y: 0,
    w: Math.min(display.w, city.w * deskScale()),
    h: Math.min(display.h, city.h * deskScale()),
  };
}

// Moves the view so that a tile is in the middle of the city's part of the screen.
export function centreInFrame(tx, ty) {
  centreOn(tx, ty);
  const part = cityPart();
  state.cam.x += Math.round((display.w - part.w) / 2);
  state.cam.y += Math.round((display.h - part.h) / 2);
  state.dirty = true;
}
