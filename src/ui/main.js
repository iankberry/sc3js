// Browser front end: where the viewer starts.  build.py bundles this module and everything it
// imports into one HTML file.
import { playSound, soundEvent } from '../app/audio.js';
import { draw } from '../app/draw.js';
import { syncExtensions } from '../app/extensions.js';
import { readSettings } from '../app/settings.js';
import { frameBegins, frameDrawn } from '../app/figures.js';
import { page, state } from '../app/state.js';
import { soundShown } from './audio.js';
import { dayRan, daysRan } from './clock.js';
import { wireControls } from './controls.js';
import { runFires } from './disasters.js';
import { drawFlyby } from './flyby.js';
import { reopenFolder } from './folder.js';
import { readRules } from './rules.js';
import { listenForInput, rehover } from './input.js';
import { describe, loadFromManifest } from './loading.js';
import { refreshPreview } from './tools.js';

// What the viewer does about what the shared code reports (app/state.js): its sounds, its line
// under the map, its alarm line and its tool previews.
page.playSound = playSound;
page.soundEvent = soundEvent;
page.soundShown = soundShown;
page.viewChanged = () => {
  describe();
  rehover();
};
// the frames and their drawing are counted for the Sim tab's figures (app/figures.js; clock.js
// counts the days)
page.runDisasters = (seconds) => {
  frameBegins();
  return runFires(seconds);
};
page.dayRan = dayRan;
page.daysRan = daysRan;
page.pictureRemade = refreshPreview;
// single locusts flying past as a plague comes, in front of everything
page.drawOver = () => {
  drawFlyby();
  frameDrawn();
};

// the settings the game page keeps, which hold the switches beyond the game (app/extensions.js)
readSettings();
syncExtensions();
readRules();
listenForInput();
wireControls();

window.sc3k = state; // handy for debugging from the console

requestAnimationFrame(draw);

// Where the game comes from: the files served next to the page if there are any (serve.py),
// otherwise the folder remembered from an earlier visit, otherwise the folder chosen on the start
// screen.
async function findGame() {
  if (location.protocol.startsWith('http') && (await loadFromManifest())) {
    // nothing to choose: the game is the one served with the page
    document.getElementById('changefolder').hidden = true;
    return;
  }
  await reopenFolder();
}

findGame();
