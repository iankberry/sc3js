// The game's own mouse pointers (Apps/Res/UI/Shared/Cursors, read by gameui/art.js), given to the
// browser as the canvas's pointer: the plain arrow over the frame and the windows, the tool in
// hand's pointer over the city, an arrow pointing the way while the view moves at an edge of the
// screen.  The browser draws the pointer itself, so it never lags behind the mouse; its picture is
// made at whole blocks of screen pixels like everything else of the game's.
import { canvas } from '../app/state.js';
import { blankCanvas, canvasOf } from '../gameui/paint.js';
import { deskScale, display, ui } from './screen.js';

// The plain arrow.
export const ARROW = 'arrow';

// The arrow for each way the view can move at an edge: by [across, down], each -1, 0 or 1.
const PAN = {
  '-1,-1': 'pan up left arrow',
  '0,-1': 'pan up arrow',
  '1,-1': 'pan up right arrow',
  '-1,0': 'pan left arrow',
  '1,0': 'pan right arrow',
  '-1,1': 'pan down left arrow',
  '0,1': 'pan down arrow',
  '1,1': 'pan down right arrow',
};

// A browser shows no pointer larger than this many CSS pixels a side; a larger one is refused
// whole, so the pointer is made no bigger than fits.
const LARGEST = 128;

// The pointers made so far, by name and size, and the one on show.
const made = { styles: new Map(), shown: '' };

// The name of the arrow for a way the view moves.
export const panPointer = (across, down) => PAN[across + ',' + down] || ARROW;

// A pointer's picture `times` over, each of its pixels a whole block, as a data: address.
function pictureOf(pointer, times) {
  const [picture, g] = blankCanvas(pointer.w * times, pointer.h * times);
  g.drawImage(canvasOf(pointer), 0, 0, pointer.w * times, pointer.h * times);
  return picture.toDataURL('image/png');
}

// The CSS for one of the game's pointers at the screen's present pixel ratio and the interface's
// present scale: its picture in screen pixels where the browser takes one (image-set), and
// otherwise in CSS pixels, which the browser then stretches itself.  The first is tried and the
// second kept for a browser that refuses it.
function styleOf(name) {
  const art = ui.desk ? ui.desk.paint.art : null;
  const pointer = art ? art.pointer(name) : null;
  if (!pointer) {
    return ['default'];
  }
  // one game pixel is this many screen pixels and this many CSS pixels
  let blocks = deskScale() * display.cell;
  while (blocks > 1 && (pointer.w * blocks) / display.ratio > LARGEST) {
    blocks--;
  }
  const css = blocks / display.ratio;
  const key = name + ':' + blocks + ':' + display.ratio;
  if (!made.styles.has(key)) {
    const hot = Math.round(pointer.hotX * css) + ' ' + Math.round(pointer.hotY * css);
    const sharp = pictureOf(pointer, blocks);
    const plain = pictureOf(pointer, Math.max(1, Math.round(css)));
    made.styles.set(key, [
      'image-set(url(' + sharp + ') ' + display.ratio + 'x) ' + hot + ', default',
      'url(' + plain + ') ' + hot + ', default',
    ]);
  }
  return made.styles.get(key);
}

// Shows one of the game's pointers over the canvas.
export function showPointer(name) {
  const art = ui.desk ? ui.desk.paint.art : null;
  const key = name + ':' + deskScale() + ':' + display.cell + ':' + display.ratio + ':' + !!art;
  if (key === made.shown) {
    return;
  }
  made.shown = key;
  made.name = name;
  for (const style of styleOf(name)) {
    canvas.style.cursor = '';
    canvas.style.cursor = style;
    if (canvas.style.cursor) {
      break;
    }
  }
}

// The name of the pointer on show, for the tests.
export const pointerShown = () => made.name || '';
