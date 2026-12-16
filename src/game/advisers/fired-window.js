// The end of a term: the Budget adviser's "YOU'RE FIRED!" window, which the game puts up when its
// monthly look finds the funds down to the adviser's LOSE_GAME_LEVEL (sim/advisers/advisers.js
// financeLook, sim/city-hall/year-end.js; SIMADV.DLL 0x10004e4d posts 0x724a82e3, SIMUI.DLL
// 0x10004077 opens it).  The window is the adviser's, laid out with its three ways out
// (adviser-layout.js FIRED_AT): Load City, Start New City and Exit SimCity 3000.  It has no X, and
// the clock waits while it is up. A Load or a New City that is put away leaves the mayor where they
// were: the game's commands test the funds again and, still below its floor, put the window up
// again (SIMCITY.DLL 0x10007aee, 0x10007c5b).  docs/systems/YEAR-END-NOTES.md says what was read.
import { clock } from '../../app/clock.js';
import { state } from '../../app/state.js';
import { FILE_COMMANDS } from '../../formats/menu-items.js';
import { FIRED_TOPIC } from './adviser-layout.js';
import { openAdviser } from './adviser-window.js';
import { quitGame } from '../files/file-commands.js';
import { ui } from '../screen.js';
import { runCommand } from '../frame/tools.js';

// The city the mayor was thrown out of, while a Load or a New City chosen from the window is
// being answered: if the city is still the one open when those windows are gone, the window
// comes back.
const firedNow = { city: null, waiting: false };

// The windows a choice of the window opens, and their questions.
const CHOICE_WINDOWS = ['load', 'newcity', 'terrainedit', 'message', 'progress'];

// Whether the window is up.
export function firedUp(desk = ui.desk) {
  const win = desk && desk.find('adviser');
  return !!(win && win.fired);
}

// Puts the window up (the Budget adviser on topic 0xce).
export function openFired(desk = ui.desk) {
  if (!desk || !state.city) {
    return null;
  }
  firedNow.city = state.city;
  firedNow.waiting = false;
  return openAdviser(desk, 'finance', FIRED_TOPIC, null, { fired: firedChoice });
}

// What each of the window's buttons does.
function firedChoice(what) {
  if (what === 'exit') {
    firedNow.waiting = false;
    quitGame();
    return;
  }
  firedNow.waiting = true;
  runCommand(...(what === 'load' ? FILE_COMMANDS.loadCity : FILE_COMMANDS.newCity));
}

// Looked at as the page is drawn: a Load or a New City from the window put away with the same city
// open, and the funds still below the floor, brings the window back.
export function watchFired(desk = ui.desk) {
  if (!firedNow.waiting || !desk) {
    return;
  }
  if (state.city !== firedNow.city || !state.city) {
    firedNow.waiting = false;
    return;
  }
  if (CHOICE_WINDOWS.some((name) => desk.find(name))) {
    return;
  }
  firedNow.waiting = false;
  if (state.sim && state.sim.outOfOffice()) {
    openFired(desk);
  }
}

// The clock waits while the window is up, or while a choice made from it is being answered.
export function wireFired() {
  const waitedBefore = clock.waits;
  clock.waits = () => !!(waitedBefore && waitedBefore()) || firedUp() || firedNow.waiting;
}
