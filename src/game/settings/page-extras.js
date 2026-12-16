// Two settings of ours from the General page of our settings window that act on the page as it
// runs: the frame counter in the top right corner (setting `showFps`) and the clock stopping while
// the page is not the window in front (setting `pauseAway`).  Neither is the game's.
import { setClockSpeed } from '../../app/clock.js';
import { perfFigures } from '../../app/figures.js';
import { onSettings, settings } from '../../app/settings.js';
import { state } from '../../app/state.js';
import { el } from '../elements.js';
import { speedFree } from '../frame/info-bar.js';
import { ui } from '../screen.js';

// How often the counter is written again, in thousandths of a second.
const METER_EVERY = 500;

let meterTimer = 0;

// What the counter says: frames a second, the time a frame takes to draw and, with a city open,
// the time a simulated day takes.
export function meterWords() {
  const perf = perfFigures();
  const words = [perf.frames + ' fps', 'frame ' + perf.drawMs.toFixed(1) + ' ms'];
  if (state.city) {
    words.push('day ' + perf.dayMs.toFixed(1) + ' ms');
  }
  return words.join(' · ');
}

// Shows or hides the counter as the setting stands.
function showMeter() {
  const meter = el('fps');
  meter.hidden = !settings.showFps;
  clearInterval(meterTimer);
  if (settings.showFps) {
    meter.textContent = meterWords();
    meterTimer = setInterval(() => {
      meter.textContent = meterWords();
    }, METER_EVERY);
  }
}

// The speed the clock was stopped from when the page went to the back, or 0.
let stoppedAway = 0;

// The page went to the back: the clock stops where the setting asks and the player may change
// the speed (not while a scenario holds it).
function pageAway() {
  if (!settings.pauseAway || !state.city || !state.speed || !speedFree()) {
    return;
  }
  stoppedAway = state.speed;
  setClockSpeed(0);
  if (ui.desk) {
    ui.desk.touch();
  }
}

// The page is in front again: the clock goes on at the speed it was stopped from, unless the
// player has set a speed since.
function pageBack() {
  if (stoppedAway && !state.speed && state.city) {
    setClockSpeed(stoppedAway);
    if (ui.desk) {
      ui.desk.touch();
    }
  }
  stoppedAway = 0;
}

// Connects both to the page and to the settings.
export function wirePageExtras() {
  showMeter();
  onSettings((name) => {
    if (name === 'showFps' || name === '') {
      showMeter();
    }
  });
  window.addEventListener('blur', pageAway);
  window.addEventListener('focus', pageBack);
}
