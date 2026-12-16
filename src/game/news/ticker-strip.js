// The news ticker drawn on a strip of its own over the bar, moved by the browser's compositor and
// not by this page's script: a CSS animation of the strip's place goes on while the script is
// busy (a day of the simulation, the picture made again), so the headlines never stand still and
// leap.  The script still keeps the headlines (ticker.js) and lays them on the strip; the strip
// only shows them.  The movement is the game's (2 pixels every 50 milliseconds, by `steps`), on
// the same clock as ticker.js's, so the strip and the headlines the script keeps are always in
// the same place: a click finds the headline under it as before.
//
// The headlines are laid on a long tape at fixed places (a headline's place on the tape never
// changes while it runs), and the tape's movement is started once and left alone: a new headline
// is only drawn onto the tape, off the right of the black, so nothing on show is ever drawn again
// or moved by the script (Firefox showed a frame of a re-laid strip in its old place).  When a
// tape is used up, or the ticker's clock no longer matches it (paused, or the tab hidden), a new
// one is laid and shown only once the browser runs its movement, two frames on; until then the
// old tape, or the layer, goes on showing the headlines.
//
// A tape is no wider than the window, and never past 4,000 CSS pixels.  Firefox moves a larger
// one only as far as the part of it the page last drew (its "partial prerender"), so the strip
// stood still with the page's script after all; at this size the whole tape goes to the
// compositor.  A tape then lasts some seconds, and a new one is laid a few seconds before the
// old one runs short.
//
// The strip shows only while the ticker runs and nothing of the game's lies over its black: a
// window in front of the bar, the price beside the pointer, a tip or the page's mark.  Otherwise
// the headlines are drawn in the desk's layer, as they were before the strip (paintTicker).
import { ui, deskScale, display } from '../screen.js';

// The widest tape in CSS pixels, and how much of a tape must be left past the ticker's right end
// before a new one is laid (game pixels: 3 seconds).
const WIDEST = 4000;
const EARLY = 120;

// The strip: its box (which clips it to the ticker's black) and where it was put, the tape on show
// (`live`) and one being laid to take over (`next`).  A tape is { canvas, g, anim, origin, places,
// laid }: `origin` the ticker's time its movement starts from, `places` each headline's place on
// it, `laid` what was drawn on it last, `long` its length (game pixels).
const strip = { box: null, at: null, live: null, next: null };

// Makes the box, under the stage's other elements.
function makeBox() {
  const box = document.createElement('div');
  box.id = 'tickerstrip';
  box.style.cssText =
    'position:absolute;overflow:hidden;pointer-events:none;display:none;contain:strict';
  document.getElementById('stage').appendChild(box);
  strip.box = box;
}

// Takes a tape away.
function dropTape(tape) {
  if (tape) {
    tape.anim.cancel();
    tape.canvas.remove();
  }
}

// Whether anything of the game's lies over the rectangle [x, y, w, h] of the desk (game pixels)
// in front of the window `under`.
function covered(desk, under, [x, y, w, h]) {
  const meets = (a) => a && a.x < x + w && a.y < y + h && a.x + a.w > x && a.y + a.h > y;
  const front = desk.windows.slice(desk.windows.indexOf(under) + 1);
  return (
    !!desk.mark ||
    front.some((win) => !win.hidden && meets(win)) ||
    meets(desk.tagShown()) ||
    meets(desk.tipShown())
  );
}

// Takes the strip away.  Returns whether it was showing.
export function hideStrip() {
  const was = !!strip.live;
  dropTape(strip.live);
  dropTape(strip.next);
  strip.live = null;
  strip.next = null;
  strip.at = null;
  if (strip.box) {
    strip.box.style.display = 'none';
  }
  return was;
}

// What the headlines are, to know when the tape must be drawn again.
const sayOf = (items) =>
  items
    .map((item) => `${item.text}\u0001${item.colour}\u0001${item.clickable ? 1 : 0}`)
    .join('\u0002');

// The headlines' places on `tape` as the ticker stands at `run.last`, or null where the tape cannot
// take them: its clock is not the ticker's, a headline has moved on it, or one runs off its end.
function placesOn(tape, run, pace) {
  const steps = (run.last - tape.origin) / pace.ms;
  if (!Number.isInteger(steps) || steps < 0) {
    return null;
  }
  const places = new Map();
  for (const item of run.items) {
    const at = item.x + steps * pace.px;
    const was = tape.places.get(item);
    if ((was !== undefined && was !== at) || at + item.w > tape.long) {
      return null;
    }
    places.set(item, at);
  }
  return places;
}

// Draws the headlines on `tape` at `places`.
function drawTape(tape, run, pace, paint, places) {
  const g = tape.g;
  g.clearRect(0, 0, tape.long, tape.canvas.height);
  const capitals = pace.capitals;
  for (const item of run.items) {
    const x = places.get(item);
    paint.text(g, 'main9', item.text, x, capitals - paint.capTop('main9'), item.colour);
    if (item.clickable) {
      g.fillStyle = item.colour;
      g.fillRect(x, capitals + pace.underline, item.w - 1, 1);
    }
  }
  tape.places = places;
  tape.laid = sayOf(run.items);
}

// Lays a new tape from the ticker's last step, hidden until the browser runs its movement.
function newTape(run, pace, paint, h, css, long) {
  const tape = { canvas: null, g: null, anim: null, origin: run.last, places: new Map(), long };
  const places = placesOn(tape, run, pace);
  if (!places) {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = long;
  canvas.height = h;
  canvas.style.cssText =
    'position:absolute;top:0;image-rendering:pixelated;will-change:transform;' +
    `pointer-events:none;opacity:0;left:0;width:${long * css}px;height:${h * css}px`;
  strip.box.appendChild(canvas);
  tape.canvas = canvas;
  tape.g = canvas.getContext('2d');
  drawTape(tape, run, pace, paint, places);
  // the movement: a step of `pace.px` every `pace.ms`, from the ticker's last step, until the
  // tape's end has gone by
  const steps = Math.ceil(long / pace.px);
  tape.anim = canvas.animate(
    [{ transform: 'translateX(0px)' }, { transform: `translateX(${-steps * pace.px * css}px)` }],
    { duration: steps * pace.ms, easing: `steps(${steps}, end)`, fill: 'forwards' },
  );
  tape.anim.startTime = run.last;
  // shown two frames after its movement is under way, in place of the tape before
  const show = () => {
    if (strip.next !== tape) {
      return;
    }
    canvas.style.opacity = '1';
    dropTape(strip.live);
    strip.live = tape;
    strip.next = null;
  };
  tape.anim.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(show)));
  return tape;
}

// Shows the ticker on the strip, or says it cannot be: `run` is the ticker ({ items, last }, see
// ticker.js) with `pace` ({ px, ms, capitals, underline }), `bar` the bar's window and `rect` the
// ticker's black in it ([x, y, w, h]).  Draws new headlines on the tape, or lays a new tape where
// this one cannot take them.  Returns whether the strip shows them (when not, the page draws them
// in the layer).
export function showStrip(run, pace, paint, bar, rect) {
  const desk = ui.desk;
  const [rx, ry, w, h] = rect;
  // a game pixel is `cells` screen pixels across, and `css` CSS pixels
  const cells = deskScale() * display.cell;
  const css = cells / display.ratio;
  const at = [bar.x + rx, bar.y + ry, w, h, cells, display.ratio, window.innerWidth];
  const long = Math.floor(Math.min(window.innerWidth, WIDEST) / css);
  if (!desk || bar.hidden || !run.last || covered(desk, bar, at)) {
    hideStrip();
    return false;
  }
  if (!strip.box) {
    makeBox();
  }
  if (!strip.at || !strip.at.every((v, i) => v === at[i])) {
    hideStrip();
    const box = strip.box;
    box.style.left = at[0] * css + 'px';
    box.style.top = at[1] * css + 'px';
    box.style.width = w * css + 'px';
    box.style.height = h * css + 'px';
    box.style.display = 'block';
    strip.at = at;
  }
  const say = sayOf(run.items);
  let fits = false;
  for (const tape of [strip.live, strip.next]) {
    const places = tape && placesOn(tape, run, pace);
    if (places && tape.laid !== say) {
      drawTape(tape, run, pace, paint, places);
    }
    fits = fits || !!places;
  }
  // what is left of the newest tape past the ticker's right end
  const newest = strip.next || strip.live;
  const left = newest && newest.long - ((run.last - newest.origin) / pace.ms) * pace.px - w;
  if (!fits || (left < EARLY && long - w > 2 * EARLY)) {
    const tape = newTape(run, pace, paint, h, css, long);
    if (tape) {
      dropTape(strip.next);
      strip.next = tape;
    }
  }
  return !!strip.live;
}

// What the strip shows, for the tests: whether it is up, its box (CSS pixels), the movement's
// start, how far it has gone (CSS pixels) and whether a new tape waits to take over.
export function stripNow() {
  const tape = strip.live;
  if (!tape) {
    return { shown: false, waiting: !!strip.next };
  }
  const box = strip.box.getBoundingClientRect();
  const moved = new DOMMatrix(getComputedStyle(tape.canvas).transform).m41;
  return {
    shown: true,
    box: { x: box.x, y: box.y, w: box.width, h: box.height },
    start: tape.anim.startTime,
    moved,
    waiting: !!strip.next,
    tapes: strip.box.querySelectorAll('canvas').length,
  };
}
