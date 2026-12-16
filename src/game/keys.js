// The game's keyboard shortcuts.  Which key gives which command number is the game's own list
// (Apps/Res/Hotkeys, formats/hotkeys.js); what each command number does is code, read from the
// city view's key routine (SIMSPR.DLL 0x10049a80: docs/ui/FRAME-NOTES.md has the
// whole table).  Most commands send what a toolbar button sends, so a key picks a tool up as its
// button does; a few move the view or the clock; the rest open what a button or the Settings
// menu opens.  A command whose window is not built yet does nothing, as its button is grey.
import { clock } from '../app/clock.js';
import { tileUnder } from '../app/pick.js';
import { state } from '../app/state.js';
import { changeView, setScene } from '../app/view.js';
import { FILE_COMMANDS } from '../formats/menu-items.js';
import { openCheatBox } from './settings/cheat-box.js';
import { openCityLayers } from './frame/city-layers-window.js';
import { toggleFrame } from './frame/frame.js';
import { askSpeed } from './frame/info-bar.js';
import { centreInFrame, ui } from './screen.js';
import { canDo, runCommand, takeTool } from './frame/tools.js';

// The commands that send what a toolbar button sends, with the number sent.
const KEY_SENDS = {
  1: 0x42e88586,
  4: 0x02e88915,
  5: 0xa2e8893b,
  6: 0x02e88949,
  7: 0xa2e8895a,
  8: 0x02e88968,
  9: 0xc2e8898f,
  10: 0xa2e8899d,
  11: 0x02e889aa,
  12: 0x82e88c9c,
  13: 0x42c2f8bf,
  14: 0x02ff04fe,
  15: 0xc2b5de77,
  16: 0x42b5de98,
  17: 0x22ff058f,
  18: 0xe3166801,
  24: 0x42ff052f,
  25: 0x22ff054c,
  26: 0xe2ff0555,
  27: 0xc2ff0563,
  52: 0x42b5de86,
  53: 0xc2b5dea6,
  54: 0x62ff059b,
  55: 0x22ff053f,
  56: 0xc2ff0571,
  57: 0x02ff05aa,
  58: 0x82ff05b7,
  69: 0x22c2f8c5,
  70: 0x4253ec3f,
  71: 0x02e763c1,
  93: 0xc2e889b6,
};

// The commands that move the view or the clock.  `at` is the pointer's place on the canvas, or
// null.  Which way 43 and 44 turn the map, and that 63 is the grid, are estimates: the routine
// shows only that each calls the view.
const KEY_DOES = {
  // the clock: pause and go on; a speed slower, a speed faster while it runs
  35: () => askSpeed(state.speed ? 0 : clock.resume, true),
  36: () => state.speed > 1 && askSpeed(state.speed - 1),
  37: () => state.speed > 0 && state.speed < 4 && askSpeed(state.speed + 1),
  41: () => changeView(state.zoom + 1, state.rot),
  42: () => changeView(state.zoom - 1, state.rot),
  43: () => changeView(state.zoom, state.rot + 1),
  44: () => changeView(state.zoom, state.rot - 1),
  // the place under the pointer comes to the middle
  50: (at) => {
    const tile = at && state.scene ? tileUnder(at[0], at[1]) : null;
    if (tile) {
      centreInFrame(tile[0], tile[1]);
    }
  },
  63: () => {
    state.grid = !state.grid;
    if (state.city) {
      setScene();
    }
  },
  // F12: Hide Toolbars, or Show Toolbars (frame.js)
  49: () => toggleFrame(),
  // Ctrl + G: View City Layers, what the small map's Layers button opens (SIMSPR.DLL 0x10049c27
  // sends that button's 0x82f3e33f)
  94: () => state.city && openCityLayers(),
  // Ctrl + Alt + Shift + C: the cheat box (SIMSPR.DLL 0x10049d93 opens SC3U's class 0x4410c2fc)
  40: () => openCheatBox(),
};

// 75 to 84: the five zooms, by the digits and by the number pad's.
for (let level = 0; level < 5; level++) {
  KEY_DOES[75 + 2 * level] = () => changeView(level, state.rot);
  KEY_DOES[76 + 2 * level] = KEY_DOES[75 + 2 * level];
}

// The files' commands, by the key's command: what the Settings menu's New City, Load Saved City,
// Load Starter Town, Load Terrain, Save City, Save As and Exit send (file-commands.js).  Read from
// the key routine (SIMSPR.DLL 0x10049c0e to 0x10049c9a, 0x10049eb9), with each key from the
// game's list:
//   New City        29 Ctrl + N, 86 F5            sends 0xe3270fe9
//   Load Saved City 28 Ctrl + L, 62 F3            0x610438a4 with 0x83172ad7
//   Starter Town    87 Ctrl + F, 88 F6            0x610438a4 with 0x63172b74
//   Load Terrain    64 Ctrl + T, 89 F7            0x610438a4 with 0x23172af2
//   Save City       30 Ctrl + S, 65 F2            0x410438dd
//   Save As         31 Ctrl + Alt + S, 90 F1      0x410438dd with 0xc3172aea
//   Exit            33 F10, 91 Ctrl + Q, 102 Alt + F4 (the frame's own shut, SC3U 0x84)
// 32 has no work in the routine.  A browser keeps some of these keys for itself (Ctrl + N, T, W
// and Q in Chrome): those reach the page only in full screen, if at all.
const KEY_FILES = {
  28: FILE_COMMANDS.loadCity,
  29: FILE_COMMANDS.newCity,
  30: FILE_COMMANDS.save,
  31: FILE_COMMANDS.saveAs,
  33: FILE_COMMANDS.exit,
  62: FILE_COMMANDS.loadCity,
  64: FILE_COMMANDS.loadTerrain,
  65: FILE_COMMANDS.save,
  86: FILE_COMMANDS.newCity,
  87: FILE_COMMANDS.loadStarter,
  88: FILE_COMMANDS.loadStarter,
  89: FILE_COMMANDS.loadTerrain,
  90: FILE_COMMANDS.saveAs,
  91: FILE_COMMANDS.exit,
  102: FILE_COMMANDS.exit,
};

// What the building windows' buttons send, with the window's own parameter (building-lists.js).
const BUILDINGS = 0xe2ed3560;

// The commands that open a window, with what the toolbar's button for it sends and the parameter
// (SIMSPR.DLL posts what the button posts):
//   19 Ctrl + A, Meet (0x10049bb7)        20 Ctrl + B, Budget (0x10049bd4)
//   21 Ctrl + O, Ordinances (0x10049be7)  22 View Data (0x10049c04)
//   51 Ctrl + E, power plants             59 Ctrl + R, rewards
//   68 Ctrl + I, water buildings          72 Ctrl + D, landmarks
//   95 Ctrl + Y, garbage buildings        73 Ctrl + W, Neighbors
//   60 Ctrl + P and 61 F4, Preferences
// 113 and 114 (Ctrl + Shift + A, S) ask the game's frame for something not followed, 115 flips a
// flag of the view no drawing was found to read: none of them is built.  (40, the cheat box, is
// in KEY_DOES.)
const KEY_WINDOWS = {
  19: [0x724a82d0, 0],
  20: [0x025ddc4a, 0],
  21: [0x724a82d7, 0],
  22: [0x411164f1, 0],
  51: [BUILDINGS, 0x62e925a2],
  59: [BUILDINGS, 0x62e92553],
  60: [0xc3001401, 0],
  61: [0xc3001401, 0],
  68: [BUILDINGS, 0xe2e92527],
  72: [BUILDINGS, 0x22e92581],
  73: [0x630288e9, 0],
  95: [BUILDINGS, 0xc2f291a9],
};

// How many shortcuts the game's list gave this page.
export const keysRead = () => (ui.desk ? ui.desk.paint.art.hotkeys.length : 0);

// A key went down: does what the game does for it.  Returns whether it was one of the game's.
export function gameKey(event, at) {
  const keys = ui.desk ? ui.desk.paint.art.hotkeys : [];
  const found = keys.find(
    (one) =>
      one.key === event.keyCode &&
      one.ctrl === event.ctrlKey &&
      one.alt === event.altKey &&
      one.shift === event.shiftKey,
  );
  if (!found || event.metaKey) {
    return false;
  }
  const sends = KEY_SENDS[found.command];
  if (sends && canDo(sends)) {
    takeTool(sends);
    return true;
  }
  if (KEY_DOES[found.command]) {
    KEY_DOES[found.command](at);
    return true;
  }
  if (KEY_FILES[found.command]) {
    return runCommand(...KEY_FILES[found.command]);
  }
  if (KEY_WINDOWS[found.command]) {
    return runCommand(...KEY_WINDOWS[found.command]);
  }
  return false;
}
