// The pointer and the keys of the game page.  The game's windows and the frame round the city
// come first (the kit's desk); what is left goes to the city: the tool in hand (tools.js); with
// Query in hand a click asks about what is under the pointer; with nothing in hand a click brings
// the place under it to the middle of the screen, as a click of the right button does with
// anything in hand (SIMSPR.DLL 0x10043540); the right button held and moved scrolls the view the
// game's way.  Ctrl lends Query and Alt the bulldozer for as long as they are held.
// Ours, not the game's: a drag with no tool in hand, or with Query, moves the view, and the wheel
// zooms.
import { soundEvent } from '../app/audio.js';
import { queryTileUnder, tileUnder } from '../app/pick.js';
import { canvas, state, underView } from '../app/state.js';
import { settings } from '../app/settings.js';
import { changeView } from '../app/view.js';
import { queryAt } from '../query/query.js';
import { SOUND_EVENT } from '../sound/engine.js';
import { fullScreenAtStart, isFullScreen, toggleFullScreen } from './fullscreen.js';
import { gameKey } from './keys.js';
import { canvasOf } from '../gameui/paint.js';
import { openingEscape } from './start/opening.js';
import { ARROW, panPointer, showPointer } from './pointers.js';
import { openQuery } from './frame/query-window.js';
import { cellAt, centreInFrame, deskAt, deskScale, ui } from './screen.js';
import { oursOpen, toggleOurs } from './settings/settings-window.js';
import { takerKey, takerPointer, takerUp } from './snapshots/snapshot-taker.js';
import { closeList } from './frame/toolbar.js';
import { takeBack } from './frame/undo.js';
import {
  asking,
  dropStroke,
  giveBack,
  inHand,
  lend,
  lending,
  takeTool,
  toolAway,
  toolDown,
  toolMove,
  toolPointer,
  toolUp,
  watchTool,
} from './frame/tools.js';

// The game's teal for what the Query tool is over (the viewer's, ui/tools.js).
const QUERY_TINT = { fill: 'rgba(16, 122, 153, 0.72)', line: 'rgba(150, 225, 245, 0.9)' };

// How far the pointer may move, in the canvas's pixels, and still be a click.
const CLICK_SLACK = 3;

// How far an arrow key moves the view, in the canvas's pixels.
const KEY_STEP = 96;

// What the pointer is doing: pressed on a window, pressed on the city with a tool in hand
// (`tooling`) or with none (`drag`); where it last was on the canvas; and what Query has marked.
const pointer = { onDesk: false, tooling: false, drag: null, wheelAt: 0, over: '', at: null };

// In full screen the pointer at an edge of the screen moves the view that way, as the game's
// does.  How near the edge counts, in CSS pixels, and how fast the view then
// goes, in the canvas's pixels a second: both are estimates, the game's pace has not been timed.
const EDGE_NEAR = 3;

// How far inside an edge the pointer may last have been seen when it leaves the page, for the
// view to keep going that way: the menu bar a Mac slides in at the top is some 40 high, and a
// fast pointer's last place on the page can be that far from the edge.  An estimate.
const EDGE_LEFT = 48;

const EDGE_SPEED = 480;

// Which way the pointer at the edge sends the view (-1, 0 or 1 each way), and the scrolling under
// way: when its last step was, the frame asked for, and the part of a pixel not moved yet (the
// view stands on whole pixels).
const edge = { x: 0, y: 0, last: 0, frame: 0, owedX: 0, owedY: 0 };

// The right button held on the city scrolls the view as the game's does (SIMSPR.DLL, the city
// view's right-button handling): the place pressed is the anchor, shown by the game's anchor
// pointer's picture; while the pointer stays within `still` game pixels of it, each way, nothing
// moves and the pointer is the "early mover"; farther, the view goes that way by half the
// distance, at most `most`, at each step, under the pan arrow for the way.  Let go without having
// left the still square, it was a click: the place pressed comes to the middle.  `every`, the
// time between two steps in milliseconds, is an estimate (the game steps on its own clock).
const RIGHT_SCROLL = { still: 24, most: 80, every: 50 };

// The right button's scrolling under way: the anchor (in the canvas's pixels), its timer, and
// whether the pointer has left the still square.
const right = { at: null, timer: 0, moved: false };

// The way the pointer is from the anchor on one axis: -1, 0 or 1 (0 inside the still square), and
// how far the view steps that way, in game pixels.
const rightWay = (gone) => (Math.abs(gone) > RIGHT_SCROLL.still ? Math.sign(gone) : 0);

const rightStepOf = (gone) =>
  rightWay(gone) * Math.min(RIGHT_SCROLL.most, Math.floor(Math.abs(gone) / 2));

// How far the pointer is from the anchor, in game pixels: [across, down].
function rightGone() {
  const scale = deskScale();
  return [(pointer.at[0] - right.at[0]) / scale, (pointer.at[1] - right.at[1]) / scale];
}

// One step of the right button's scrolling.
function rightStep() {
  if (!right.at || !pointer.at || !state.scene) {
    return;
  }
  const [across, down] = rightGone();
  const scale = deskScale();
  const moveX = rightStepOf(across) * scale;
  const moveY = rightStepOf(down) * scale;
  if (moveX || moveY) {
    state.cam.x += moveX;
    state.cam.y += moveY;
    state.dirty = true;
  }
}

// The pointer while the right button scrolls: the early mover inside the still square, else the
// pan arrow for the way the view goes.
function rightPointer() {
  const [across, down] = rightGone();
  const wayX = rightWay(across);
  const wayY = rightWay(down);
  if (wayX || wayY) {
    right.moved = true;
  }
  showPointer(wayX || wayY ? panPointer(wayX, wayY) : RIGHT_POINTERS.still);
}

// The pointers' names (Apps/Res/UI/Shared/Cursors).
const RIGHT_POINTERS = { still: 'early mover cursor', anchor: 'anchor point cursor' };

// Shows the anchor's picture at the place pressed, or takes it away (`at` null).
function showAnchor(at) {
  const desk = ui.desk;
  if (!desk) {
    return;
  }
  if (!at) {
    desk.mark = null;
    desk.touch();
    return;
  }
  const [x, y] = deskAt(at[0], at[1]);
  desk.mark = (g, paint) => {
    const picture = paint.art.pointer(RIGHT_POINTERS.anchor);
    if (picture) {
      g.drawImage(canvasOf(picture), x - picture.hotX, y - picture.hotY);
    }
  };
  desk.touch();
}

// Starts the right button's scrolling at a place on the canvas.
function rightDown(event, x, y) {
  right.at = [x, y];
  right.moved = false;
  canvas.setPointerCapture(event.pointerId);
  showAnchor(right.at);
  showPointer(RIGHT_POINTERS.still);
  clearInterval(right.timer);
  right.timer = setInterval(rightStep, RIGHT_SCROLL.every);
}

// Ends it: a press that never left the still square brings the place pressed to the middle.
function rightUp(clicked) {
  const at = right.at;
  clearInterval(right.timer);
  right.at = null;
  showAnchor(null);
  if (clicked && at && !right.moved && state.scene) {
    const tile = tileUnder(at[0], at[1]);
    if (tile) {
      centreInFrame(tile[0], tile[1]);
    }
  }
  showPointer(toolPointer());
}

// Where the pointer was last on the page and where it last left it, as the browser gave them in
// CSS pixels: for our Information page, since browsers differ at the edges of the screen.
const seen = { at: null, left: null };

// The same in words: [last on the page, last left it].
export function pointerSeen() {
  const place = (at) => Math.round(at[0] * 100) / 100 + ', ' + Math.round(at[1] * 100) / 100;
  return [
    seen.at ? place(seen.at) + ' of ' + window.innerWidth + ' x ' + window.innerHeight : 'not yet',
    seen.left ? 'at ' + place(seen.left) : 'not yet',
  ];
}

// Marks what a click would ask about, or nothing when `tile` is null.
function markUnder(tile) {
  const key = tile ? tile.join(',') : '';
  if (key === pointer.over) {
    return;
  }
  pointer.over = key;
  const sim = state.sim;
  const answer =
    tile && sim && sim.ready
      ? queryAt(sim, tile[0], tile[1], {
          underground: state.under,
          subway: underView() === 'subway',
        })
      : null;
  // a building or trees: the picture itself is tinted, as the game does it; anything else, its
  // tile
  const mark =
    answer &&
    (answer.what === 'building'
      ? (v) => v.item.ref === answer.building
      : answer.what === 'trees'
        ? (v) => v.item.at && v.item.at[0] === answer.x && v.item.at[1] === answer.y
        : null);
  state.preview = answer
    ? { fills: [{ tiles: answer.tiles, ...QUERY_TINT, deck: true }], mark, ghosts: [] }
    : null;
  state.dirty = true;
}

// Moves the view for the time since the last step while the pointer stays at an edge, and asks
// for the next step.  It stops by itself when full screen is left, when our window opens or when
// the view is being dragged.
function edgeStep(now) {
  edge.frame = 0;
  const going =
    (edge.x || edge.y) &&
    settings.edgeScroll &&
    isFullScreen() &&
    !oursOpen() &&
    !pointer.drag &&
    state.scene;
  if (!going) {
    edge.x = 0;
    edge.y = 0;
    return;
  }
  // a frame that came late (the page was hidden) moves the view no further than a tenth of a
  // second's worth
  const seconds = Math.min(0.1, Math.max(0, (now - edge.last) / 1000));
  edge.last = now;
  edge.owedX += edge.x * EDGE_SPEED * seconds;
  edge.owedY += edge.y * EDGE_SPEED * seconds;
  const moveX = Math.trunc(edge.owedX);
  const moveY = Math.trunc(edge.owedY);
  edge.owedX -= moveX;
  edge.owedY -= moveY;
  state.cam.x += moveX;
  state.cam.y += moveY;
  state.dirty = true;
  edge.frame = requestAnimationFrame(edgeStep);
}

// The pointer is at (x, y) of the window, in CSS pixels, or the scrolling is to stop (no
// arguments): starts or stops the scrolling at the edge.  With `left` the pointer has gone from
// the page there.  In full screen that happens only at an edge of the screen: past the last pixel
// (Firefox on a Mac counts the pointer pressed against the right or the bottom edge as outside,
// one pixel past the page, where Chrome keeps it on the last pixel), onto
// another screen, or onto what the system slides in over the page (the menu bar at the top, the
// Dock).  So the view keeps going towards the edge it left by, the nearest within EDGE_LEFT, until
// the pointer is back on the page.
function edgeAt(x, y, left = false) {
  const at = (value, size) => (value <= EDGE_NEAR ? -1 : value >= size - 1 - EDGE_NEAR ? 1 : 0);
  const full = x !== undefined && isFullScreen();
  edge.x = full ? at(x, window.innerWidth) : 0;
  edge.y = full ? at(y, window.innerHeight) : 0;
  if (full && left && !edge.x && !edge.y) {
    // how far inside each edge it was last seen: left, right, top, bottom
    const inside = [x, window.innerWidth - 1 - x, y, window.innerHeight - 1 - y];
    const nearest = inside.indexOf(Math.min(...inside));
    if (inside[nearest] <= EDGE_LEFT) {
      edge.x = [-1, 1, 0, 0][nearest];
      edge.y = [0, 0, -1, 1][nearest];
    }
  }
  if (edge.x || edge.y) {
    // the game's arrow pointing the way
    showPointer(panPointer(edge.x, edge.y));
  }
  if ((edge.x || edge.y) && !edge.frame) {
    // what the pointer was over is left behind
    markUnder(null);
    edge.last = performance.now();
    edge.owedX = 0;
    edge.owedY = 0;
    edge.frame = requestAnimationFrame(edgeStep);
  }
}

// Shows what belongs under the pointer where it is, without waiting for it to move: the frame's
// arrow, or over the city the tool in hand's pointer and what the tool would do there.
function pointAgain() {
  const desk = ui.desk;
  const at = pointer.at;
  if (!at || pointer.drag) {
    return;
  }
  if (desk && (pointer.onDesk || desk.takes(...deskAt(at[0], at[1])))) {
    showPointer(desk.pointerName() || ARROW);
  } else if (inHand()) {
    pointer.over = '';
    toolMove(at[0], at[1]);
    showPointer(toolPointer());
  } else {
    // Query marks what it is over; with nothing in hand nothing is marked
    markUnder(asking() && state.scene ? queryTileUnder(at[0], at[1]) : null);
    showPointer(toolPointer());
  }
}

// The button a press or a release is of.  On a Mac a click with Ctrl held is the system's second
// button: while Ctrl is lending Query it is taken as the first, so that the click asks.
const buttonPressed = (event) =>
  event.button === 2 && event.ctrlKey && lending() && asking() ? 0 : event.button;

// Whether the keys that lend a tool may do so now: a city is shown, no window of ours or of the
// game's that must be answered is up, and no button is held on the city.
const mayLend = () =>
  !!state.scene &&
  !oursOpen() &&
  !ui.opening &&
  !ui.terrainEdit &&
  !(ui.desk && ui.desk.windows.some((win) => win.modal)) &&
  !pointer.tooling &&
  !pointer.drag &&
  !pointer.onDesk;

// Connects the page's pointer and keys.
export function listenForInput() {
  watchTool(pointAgain);
  takeTool(0);
  canvas.addEventListener('pointerdown', (event) => {
    fullScreenAtStart();
    // the frame of Take Snapshot, while it is up, has the pointer to itself
    if (takerPointer('down', event)) {
      return;
    }
    const [x, y] = cellAt(event);
    pointer.at = [x, y];
    const desk = ui.desk;
    const onDesk = !!desk && desk.takes(...deskAt(x, y));
    const button = buttonPressed(event);
    if (button === 2) {
      // the right button gives up a stretch being laid; otherwise it scrolls, or, let go where it
      // was pressed, brings the place to the middle
      if (!onDesk && !dropStroke() && state.scene && !right.at) {
        rightDown(event, x, y);
      }
      return;
    }
    if (button !== 0) {
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    if (onDesk) {
      pointer.onDesk = true;
      desk.pointerDown(...deskAt(x, y));
      markUnder(null);
      toolAway();
      return;
    }
    if (desk) {
      desk.pointerDown(...deskAt(x, y));
    }
    closeList();
    if (inHand()) {
      pointer.tooling = true;
      toolDown(x, y);
      return;
    }
    pointer.drag = { x, y, camX: state.cam.x, camY: state.cam.y, moved: false };
  });
  canvas.addEventListener('pointermove', (event) => {
    if (takerPointer('move', event)) {
      return;
    }
    const [x, y] = cellAt(event);
    pointer.at = [x, y];
    if (right.at) {
      rightPointer();
      return;
    }
    const desk = ui.desk;
    const drag = pointer.drag;
    if (drag) {
      if (Math.abs(x - drag.x) > CLICK_SLACK || Math.abs(y - drag.y) > CLICK_SLACK) {
        drag.moved = true;
        canvas.classList.add('drag');
        markUnder(null);
      }
      if (drag.moved) {
        state.cam.x = drag.camX - (x - drag.x);
        state.cam.y = drag.camY - (y - drag.y);
        state.dirty = true;
      }
      return;
    }
    if (desk && (pointer.onDesk || (!pointer.tooling && desk.takes(...deskAt(x, y))))) {
      desk.pointerMove(...deskAt(x, y));
      markUnder(null);
      toolAway();
      showPointer(desk.pointerName() || ARROW);
      return;
    }
    if (desk) {
      desk.pointerGone();
    }
    if (inHand()) {
      pointer.over = '';
      toolMove(x, y);
      showPointer(toolPointer());
    } else {
      markUnder(asking() && state.scene ? queryTileUnder(x, y) : null);
      showPointer(toolPointer());
    }
  });
  const release = (event) => {
    if (right.at && (event.button === 2 || event.type === 'pointercancel')) {
      rightUp(event.type === 'pointerup');
      return;
    }
    if (buttonPressed(event) === 2 || takerUp()) {
      return;
    }
    const [x, y] = cellAt(event);
    const desk = ui.desk;
    const drag = pointer.drag;
    pointer.drag = null;
    canvas.classList.remove('drag');
    if (pointer.onDesk) {
      pointer.onDesk = false;
      if (desk) {
        desk.pointerUp(...deskAt(x, y));
      }
      return;
    }
    if (pointer.tooling) {
      pointer.tooling = false;
      if (event.type === 'pointerup') {
        toolUp(x, y);
      } else {
        dropStroke();
      }
      return;
    }
    if (drag && !drag.moved && event.type === 'pointerup' && state.scene && !inHand()) {
      if (asking()) {
        const tile = queryTileUnder(x, y);
        if (tile) {
          // what was asked about answers with its sound, and the window opens with the close
          // sound (SIMUI.DLL 0x10010c39: event 203, then 44 before the window and 45, which
          // AUDIO.DLL plays as CloseWindow, after it)
          soundEvent(SOUND_EVENT.queried, tile[0], tile[1]);
          openQuery(tile[0], tile[1]);
          if (ui.desk && ui.desk.heard) {
            ui.desk.heard('close');
          }
        }
      } else {
        // nothing in hand: the place clicked comes to the middle, as the button is let go
        const tile = tileUnder(x, y);
        if (tile) {
          centreInFrame(tile[0], tile[1]);
        }
      }
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => {
    if (ui.desk) {
      ui.desk.pointerGone();
    }
    markUnder(null);
    toolAway();
  });
  // the right button is the game's, not the browser's menu
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  // the edges of the screen are the window's, whatever of ours lies over the canvas there
  window.addEventListener('pointermove', (event) => {
    seen.at = [event.clientX, event.clientY];
    edgeAt(event.clientX, event.clientY);
  });
  document.documentElement.addEventListener('pointerleave', (event) => {
    seen.left = [event.clientX, event.clientY];
    // a finger lifted has left the page too, and will not be back to stop the view
    if (event.pointerType === 'touch') {
      edgeAt();
    } else {
      edgeAt(event.clientX, event.clientY, true);
    }
  });
  window.addEventListener('blur', () => {
    edgeAt();
    // a key let go while the page was not looking never says so
    giveBack();
  });
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const [x, y] = cellAt(event);
      const desk = ui.desk;
      if (desk && desk.takes(...deskAt(x, y))) {
        desk.wheel(...deskAt(x, y), Math.sign(event.deltaY));
        return;
      }
      // one step of zoom for a turn of the wheel, not one for every notch a trackpad sends
      if (event.timeStamp - pointer.wheelAt > 180 && event.deltaY) {
        pointer.wheelAt = event.timeStamp;
        changeView(state.zoom + (event.deltaY < 0 ? 1 : -1), state.rot, x, y);
      }
    },
    { passive: false },
  );
  window.addEventListener('keydown', (event) => {
    fullScreenAtStart();
    if (event.key === 'Enter' && event.altKey) {
      event.preventDefault();
      toggleFullScreen();
      return;
    }
    // the frame of Take Snapshot has the keys while it is up
    if (takerKey(event)) {
      event.preventDefault();
      return;
    }
    // a field of the game's windows that has the keys takes what is typed into it; its paste key
    // is left to the browser, which sends the words as a paste (below)
    const pasteKey = (event.ctrlKey || event.metaKey) && !event.altKey && event.code === 'KeyV';
    if (ui.desk && !oursOpen() && ui.desk.focus && pasteKey) {
      return;
    }
    if (ui.desk && !oursOpen() && ui.desk.key(event)) {
      event.preventDefault();
      return;
    }
    // a field of our window (the Cheats page's) takes the key under Esc as a letter
    const ourField =
      oursOpen() && event.target instanceof HTMLInputElement && event.target.type === 'text';
    if (event.key === '`' && !ourField && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      toggleOurs();
      return;
    }
    if (event.key === 'Escape') {
      // our window, then the game's window in front, then a stretch being laid, then the tool
      if (oursOpen()) {
        toggleOurs();
      } else if (ui.desk && ui.desk.escape()) {
        event.preventDefault();
      } else if (openingEscape()) {
        event.preventDefault();
      } else if (!ui.opening && !dropStroke() && (inHand() || asking())) {
        closeList();
        takeTool(0);
      }
      return;
    }
    // Ctrl lends Query and Alt the bulldozer for as long as the key is held
    if ((event.key === 'Control' || event.key === 'Alt') && !event.repeat) {
      const other = event.key === 'Control' ? event.altKey : event.ctrlKey;
      if (!other && !event.metaKey && !event.shiftKey && mayLend()) {
        lend(event.key === 'Control' ? 'query' : 'bulldozer');
      }
      if (event.key === 'Alt') {
        // a browser's own menu is not to wake at the key
        event.preventDefault();
      }
      return;
    }
    // while our window is open, or one of the game's must be answered, the keys are its own;
    // the opening screens have none
    if (oursOpen() || ui.opening || (ui.desk && ui.desk.windows.some((win) => win.modal))) {
      return;
    }
    // beyond the game: Ctrl+Z (Cmd+Z) undoes, with Shift redoes, where the switch is on (undo.js)
    if (
      !ui.terrainEdit &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      event.key.toLowerCase() === 'z' &&
      takeBack(!event.shiftKey)
    ) {
      event.preventDefault();
      return;
    }
    // the Terrain Edit screen has no frame: the game's keys for the frame's windows wait for it
    if (!ui.terrainEdit && gameKey(event, pointer.at)) {
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    // ours: the arrow keys move the view (the game's list has them too, for its own scrolling),
    // and the plus and minus beside the digits zoom, for a keyboard with no number pad
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    if (step) {
      state.cam.x += step[0] * KEY_STEP;
      state.cam.y += step[1] * KEY_STEP;
      state.dirty = true;
      event.preventDefault();
    } else if (event.key === '+' || event.key === '=') {
      changeView(state.zoom + 1, state.rot);
    } else if (event.key === '-' || event.key === '_') {
      changeView(state.zoom - 1, state.rot);
    }
  });
  // words pasted go to the field of the game's windows that has the keys (ours)
  window.addEventListener('paste', (event) => {
    const words = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
    if (ui.desk && !oursOpen() && words && ui.desk.paste(words)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (event.key === 'Control' || event.key === 'Alt') {
      if (event.key === 'Alt') {
        event.preventDefault();
      }
      // a stretch begun with the lent tool is given up with it
      if (lending()) {
        dropStroke();
        pointer.tooling = false;
        giveBack();
      }
    }
  });
}
