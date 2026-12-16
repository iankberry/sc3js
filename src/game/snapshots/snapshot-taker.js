// The frame that takes a snapshot, as the game's (SC3U.exe, cSC3WinSnapshotTaker): picked from the
// toolbar's Take Snapshot list at one of three sizes, it follows the pointer over the whole
// screen with the game's camera pointer, a white line round it and three lines of help in its
// corner.  The space bar goes to the next size, Esc or the right button puts it away, and a click
// or Return takes what is inside it: the screen as it stands, without the frame, with the Maxis
// mark in the corner, kept with the city's record in the album of the city (app/snapshot-store.js)
// to the sound of the camera.  The frame then goes; with Shift, Ctrl or Alt held it stays for
// another.  The numbers are snapshot-layout.js's; docs/ui/SNAPSHOTS-NOTES.md says where each was
// read and what is an estimate.
import { playSound } from '../../app/audio.js';
import { cityFigures } from '../../app/figures.js';
import { cityRecordFigures } from '../../app/save-file.js';
import { allSnapshots, putSnapshot } from '../../app/snapshot-store.js';
import { canvas, ctx, state } from '../../app/state.js';
import { UI_FILE } from '../../gameui/art.js';
import { blankCanvas } from '../../gameui/paint.js';
import { showPointer } from '../pointers.js';
import { cellAt, deskScale, display, ui } from '../screen.js';
import {
  FRAME,
  SNAPSHOT_SOUND,
  SNAPSHOT_TABLE,
  SNAPSHOT_TEXT,
  WATERMARK,
  albumOf,
  frameAround,
  frameOnScreen,
  nextNumber,
  snapshotSizes,
  watermarkAt,
} from './snapshot-layout.js';
import { closeList } from '../frame/toolbar.js';
import { gameMoney, toolPointer } from '../frame/tools.js';

// The game's pointer while the frame is up (its file "snapshot cursor", which the game asks for
// by 0x3a3bdaef as the frame opens: SC3U 0x004314d4).
const CAMERA_POINTER = 'snapshot cursor';

// The frame as it stands: whether it is up, its sizes and which is chosen, the point it is centred
// on (in the canvas's pixels), whether it is hidden while the screen is read, whether a snapshot is
// being kept, where the pointer last was over the canvas, and who is told of a snapshot kept.
export const taker = {
  up: false,
  sizes: [],
  index: 0,
  centre: [0, 0],
  hidden: false,
  drawnHidden: false,
  busy: false,
  pointer: null,
  kept: [],
  // how many snapshots this page has kept, for the tests
  count: 0,
};

// Whether the frame is up.
export const takerUp = () => taker.up;

// The frame where it is now, in the canvas's pixels: { x, y, w, h }.
export const takerFrame = () => frameAround(...taker.centre, taker.sizes[taker.index] || [0, 0]);

// Has `kept(shot)` called with each snapshot as it is kept.
export function whenSnapshotKept(kept) {
  taker.kept.push(kept);
}

// Puts the frame up at a size (1 small, 2 medium, 3 large: the toolbar list's parameter),
// centred on the pointer.  Nothing happens with no city on the screen.
export function openTaker(size = 1) {
  if (!state.scene || !state.city || !ui.desk) {
    return false;
  }
  closeList();
  taker.sizes = snapshotSizes(display.w);
  taker.index = Math.max(0, Math.min(taker.sizes.length - 1, size - 1));
  taker.centre = taker.pointer ? [...taker.pointer] : [display.w / 2, display.h / 2];
  taker.up = true;
  taker.hidden = false;
  ui.desk.pointerGone();
  showPointer(CAMERA_POINTER);
  state.dirty = true;
  return true;
}

// Puts the frame away, as Esc does (RemoveSelf, 0x00431655).
function closeTaker() {
  if (!taker.up) {
    return;
  }
  taker.up = false;
  taker.hidden = false;
  showPointer(toolPointer());
  state.dirty = true;
}

// The next of the three sizes, round to the first after the last, kept centred where it is (the
// space bar: CycleSize 0x00431987).
function nextTakerSize() {
  taker.index = (taker.index + 1) % taker.sizes.length;
  state.dirty = true;
}

// What the frame does with the pointer while it is up: it follows it, a click takes the snapshot
// (as Return does, with the keys held: 0x00431750) and the right button puts it away
// (0x00431761).  `kind` is 'down', 'move' or 'up'.  Returns whether the frame took the event; the
// pointer's place is noted either way, for where the frame opens.
export function takerPointer(kind, event) {
  const at = cellAt(event);
  taker.pointer = at;
  if (!taker.up) {
    return false;
  }
  if (kind === 'move') {
    taker.centre = at;
    showPointer(CAMERA_POINTER);
    state.dirty = true;
  } else if (kind === 'down' && !taker.busy) {
    if (event.button === 2) {
      closeTaker();
    } else if (event.button === 0) {
      taker.centre = at;
      takeSnapshot(event.shiftKey || event.ctrlKey || event.altKey || event.metaKey);
    }
  }
  return true;
}

// What the frame does with a key while it is up (0x0043169a): the space bar, Esc and Return.  Every
// other key is the frame's too, and does nothing, as the window that has the keys takes them.
// Returns whether the frame took the key.
export function takerKey(event) {
  if (!taker.up) {
    return false;
  }
  if (taker.busy) {
    return true;
  }
  if (event.key === ' ') {
    nextTakerSize();
  } else if (event.key === 'Escape') {
    closeTaker();
  } else if (event.key === 'Enter') {
    takeSnapshot(event.shiftKey || event.ctrlKey || event.altKey || event.metaKey);
  }
  return true;
}

// Draws the frame over everything else on the canvas: its line in the canvas's pixels, the box of
// help in the interface's (as the game's windows are drawn).
export function drawTaker() {
  if (!taker.up) {
    return;
  }
  if (taker.hidden) {
    taker.drawnHidden = true;
    return;
  }
  const { x, y, w, h } = takerFrame();
  const g = ctx;
  g.save();
  g.fillStyle = FRAME.line;
  g.fillRect(x, y, w, 1);
  g.fillRect(x, y + h - 1, w, 1);
  g.fillRect(x, y + 1, 1, h - 2);
  g.fillRect(x + w - 1, y + 1, 1, h - 2);
  const help = helpBox();
  if (help) {
    const scale = deskScale();
    g.globalAlpha = FRAME.box;
    g.imageSmoothingEnabled = false;
    g.drawImage(help, x, y, help.width * scale, help.height * scale);
  }
  g.restore();
}

// The box of the three lines of help, in the interface's pixels: made once (the game makes it as
// the frame first opens, 0x0043124d).
let helpMade = null;
function helpBox() {
  const paint = ui.desk ? ui.desk.paint : null;
  if (!paint) {
    return null;
  }
  if (helpMade && helpMade.paint === paint) {
    return helpMade.box;
  }
  const lines = SNAPSHOT_TEXT.hints.map((number) => paint.art.text(SNAPSHOT_TABLE, number));
  const line = paint.line('main9');
  const wide = Math.max(FRAME.least, ...lines.map((words) => paint.width('main9', words)));
  const [box, g] = blankCanvas(wide + FRAME.pad, lines.length * line + FRAME.pad);
  g.fillStyle = '#000000';
  g.fillRect(0, 0, box.width, box.height);
  lines.forEach((words, i) => {
    paint.text(g, 'main9', words, FRAME.pad, FRAME.pad + i * line, '#ffffff');
  });
  helpMade = { paint, box };
  return box;
}

// The city's record a snapshot is kept with (GetGraphicInfoForCurrentCity, 0x00431ea7), in words.
function cityInfo() {
  const record = cityRecordFigures();
  const figures = cityFigures();
  return {
    name: record.name,
    mayor: record.mayor,
    date: figures ? figures.date : '',
    population: record.population.toLocaleString('en-US'),
    funds: gameMoney(record.funds),
  };
}

// Takes the snapshot (TakeSnapshot, 0x00431a6e): the frame is hidden and the screen drawn again
// without it, the part inside it read, the mark laid on and the picture kept.  With `stay` the
// frame comes back for another; otherwise it goes.
function takeSnapshot(stay = false) {
  if (!taker.up || taker.busy) {
    return;
  }
  taker.busy = true;
  taker.hidden = true;
  taker.drawnHidden = false;
  state.dirty = true;
  const read = () => {
    // the screen is read once it has been drawn without the frame
    if (!taker.drawnHidden && state.scene) {
      state.dirty = true;
      requestAnimationFrame(read);
      return;
    }
    const part = frameOnScreen(takerFrame(), canvas.width, canvas.height);
    const picture = part ? readScreen(part) : null;
    taker.hidden = false;
    if (stay) {
      state.dirty = true;
    } else {
      closeTaker();
    }
    if (!picture) {
      taker.busy = false;
      return;
    }
    keepSnapshot(picture).finally(() => {
      taker.busy = false;
    });
  };
  requestAnimationFrame(read);
}

// The part of the canvas inside the frame as a picture of its own, with the Maxis mark in its
// bottom right corner (AddWatermarkToBuffer, 0x00431d78).
function readScreen({ x, y, w, h }) {
  const [picture, g] = blankCanvas(w, h);
  g.putImageData(ctx.getImageData(x, y, w, h), 0, 0);
  const mark = ui.desk ? ui.desk.paint.image(UI_FILE.sys, WATERMARK.number) : null;
  if (mark) {
    g.globalAlpha = WATERMARK.strength;
    g.drawImage(mark, ...watermarkAt(w, h));
    g.globalAlpha = 1;
  }
  return picture;
}

// Keeps a picture as the next snapshot of the open city's album, to the camera's sound.
async function keepSnapshot(picture) {
  const blob = await new Promise((resolve) => picture.toBlob(resolve, 'image/png'));
  if (!blob) {
    return;
  }
  const info = cityInfo();
  const album = albumOf(info.name);
  const shots = await allSnapshots();
  try {
    const shot = await putSnapshot(
      {
        album,
        number: nextNumber(shots, album),
        takenAt: Date.now(),
        w: picture.width,
        h: picture.height,
        info,
        description: '',
      },
      blob,
    );
    taker.count++;
    playSound(SNAPSHOT_SOUND.camera);
    for (const kept of taker.kept) {
      kept(shot);
    }
  } catch (error) {
    console.warn('The snapshot could not be kept in this browser:', error);
  }
}
