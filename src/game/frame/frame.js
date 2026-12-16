// The frame round the city: its four pieces put up on the desk (the toolbar, the information bar,
// the demand meter, the small map), and the watch that has them drawn again when what they show
// has changed.  docs/ui/FRAME-NOTES.md says what was measured.
import { state } from '../../app/state.js';
import { frameLayout } from './frame-layout.js';
import { barNow, openBar, stopTicker } from './info-bar.js';
import { ui } from '../screen.js';
import { openSmallMap, showZoom } from './small-map.js';
import { closeList, openToolbar } from './toolbar.js';
import { cityEdits, takeTool } from './tools.js';

// What the frame last showed, as one text, and the zoom it showed.
const shown = { signature: '', zoom: -1 };

// The frame's pieces, which the game's Hide Toolbars puts out of sight and back.
const FRAME_PIECES = ['toolbar', 'infobar', 'demand', 'smallmap'];

// The city's part of the desk: what the frame leaves, or all of it while the frame is hidden.
const cityRoom = (desk) =>
  ui.frameHidden ? { x: 0, y: 0, w: desk.w, h: desk.h } : frameLayout(desk.w, desk.h).city;

// Puts the frame's pieces out of sight, or back: the key F12 (command 49) sends the game's
// Hide Toolbars or Show Toolbars by whether they show (SIMSPR.DLL 0x10049ec8 asks 0x624a8230,
// then posts 0x624a8201 to hide or 0x624a8200 to show).  Of SIMUI's four parts that take those, the
// frame's manager (0x10013ef3, its handler 0x100144f2) makes four windows, keeps them in a list and
// shows or hides each of them (0x10014842), then lays the city out again; the other three are a
// small hot spot on the main window (0x1001395f, hidden with the rest) and the Internet chat's two
// screens, which the page does not have (FRAME-NOTES.md).  The city stays where it is.
// Returns whether there was a frame to hide.
export function toggleFrame() {
  const desk = ui.desk;
  if (!desk || !desk.find('toolbar')) {
    return false;
  }
  ui.frameHidden = !ui.frameHidden;
  closeList();
  for (const name of FRAME_PIECES) {
    const win = desk.find(name);
    if (win) {
      win.hidden = ui.frameHidden;
    }
  }
  desk.tagRoom = cityRoom(desk);
  desk.touch();
  return true;
}

// Puts the frame up for the city just opened: its pieces, where they are not up yet, and every
// piece laid out again for this city (a button's tool may be there for one city and not another).
// No tool is in hand in a city just opened.
export function showFrame() {
  const desk = ui.desk;
  if (!desk) {
    return;
  }
  takeTool(0);
  // a city opens with its frame in sight: the manager is made with its flag clear (SIMUI.DLL
  // 0x10013e4e)
  if (ui.frameHidden) {
    toggleFrame();
  }
  if (!desk.find('toolbar')) {
    openToolbar(desk);
    openBar(desk);
    openSmallMap(desk);
  }
  for (const win of desk.windows) {
    if (win.panel) {
      desk.keepInside(win);
    }
  }
  // the price beside the pointer stays on the city's part of the screen
  desk.tagRoom = cityRoom(desk);
  shown.signature = '';
  desk.touch();
}

// Takes the frame down: the city is closed and the opening screens come up.
export function hideFrame() {
  const desk = ui.desk;
  if (!desk) {
    return;
  }
  closeList();
  stopTicker();
  ui.frameHidden = false;
  for (const win of [...desk.windows]) {
    if (win.panel && win.name !== 'opening') {
      desk.close(win);
    }
  }
  desk.tagRoom = null;
  desk.setTag('');
}

// Called before every frame is drawn: where anything the frame shows has changed, its pieces are
// drawn again.
export function frameWatch() {
  const desk = ui.desk;
  if (!desk || !desk.find('toolbar')) {
    return;
  }
  if (state.zoom !== shown.zoom) {
    shown.zoom = state.zoom;
    showZoom();
  }
  desk.tagRoom = cityRoom(desk);
  const signature = JSON.stringify([
    barNow(),
    state.cam.x,
    state.cam.y,
    state.zoom,
    state.rot,
    state.cityIndex,
    cityEdits(),
  ]);
  if (signature !== shown.signature) {
    shown.signature = signature;
    desk.stale = true;
  }
}
