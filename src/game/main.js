// The game's own interface: where the game page starts.  build.py bundles this module and
// everything it imports into dist/SC3JS.html.  The engine is the viewer's (everything
// outside ui/); this page draws the game's windows with the kit in gameui/ instead of the viewer's
// bar and panels.  docs/ui/INTERFACE-NOTES.md is the plan; docs/ui/GAME-PAGE-NOTES.md and the notes
// of the later stages beside it say what each built.
import { playSound, soundEvent, startSound } from '../app/audio.js';
import { tickDisasters } from '../app/disasters.js';
import { draw } from '../app/draw.js';
import { dayCounted, frameBegins, frameDrawn } from '../app/figures.js';
import { syncExtensions } from '../app/extensions.js';
import { onSettings, readSettings, settings } from '../app/settings.js';
import { page, state } from '../app/state.js';
import { setScene } from '../app/view.js';
import { moveFace } from './advisers/adviser-window.js';
import { openBudget, wireBudget } from './city-hall/budget-window.js';
import { wireLoans } from './city-hall/loan-window.js';
import { wireBuildings } from './buildings/building-window.js';
import { wireCityOptions } from './settings/city-options.js';
import { wireFiles } from './files/file-commands.js';
import { openFired, watchFired, wireFired } from './advisers/fired-window.js';
import { findGame, wireFolder } from './files/folder.js';
import { frameWatch } from './frame/frame.js';
import { holdBar, runTicker } from './frame/info-bar.js';
import { listenForInput } from './input.js';
import { refreshMeet, wireMeet } from './advisers/meet-window.js';
import { wireNeighbors } from './city-hall/neighbor-window.js';
import { wireDataMap } from './data/data-map-window.js';
import { paradeNews, postDisasterNews, watchEmergency, wireEmergency } from './frame/emergency.js';
import { wireOrdinances } from './city-hall/ordinance-window.js';
import { petitionNews, wirePetitions } from './advisers/petition-window.js';
import { keepPreferences, wirePreferences } from './settings/preferences-window.js';
import { showQuery } from './frame/query-window.js';
import { drawTaker } from './snapshots/snapshot-taker.js';
import { wireSnapshots } from './snapshots/snapshot-window.js';
import { scenarioNews, scenarioWaits } from './start/scenario-window.js';
import { extensionsChanged, refreshToolbar } from './frame/toolbar.js';
import { centreInFrame, ui, watchScreen } from './screen.js';
import { FOUNDED_UNREAD } from './news/headlines.js';
import { adviceNews, pauseNews, ticker, yearNews } from './news/ticker.js';
import { wireOurs } from './settings/settings-window.js';
import { wirePageExtras } from './settings/page-extras.js';
import { openSampler } from '../gameui/sampler.js';
import { keepZoneTags } from './frame/zone-tags-kept.js';

readSettings();

// The pieces beyond the game that are on (app/extensions.js), where every city's simulation reads
// them, again whenever one is switched.
syncExtensions();
onSettings((name) => {
  if (name === 'extensions' || name === '') {
    syncExtensions();
    // the toolbar's rows beyond the game, and the zones' colours
    extensionsChanged();
    if (state.city) {
      setScene();
    }
  }
});

// Whether disasters come by themselves is each city's own City Options switch: the simulation
// starts with none, and game/frame/emergency.js puts the city's switch on it once it runs.
state.disasters = false;

// The middle of a thing with a place and a size on the map.
const middleOf = (thing) => [thing.x + (thing.w || 1) / 2, thing.y + (thing.d || 1) / 2];

// What this page does about what the shared code reports (app/state.js).  The sound is the
// shared one (app/audio.js); its settings are in the game's Preferences window.
page.playSound = playSound;
page.soundEvent = soundEvent;
// beyond the game: a city written with clean industry or farm zones is kept a copy of them
page.cityWritten = (city) => keepZoneTags(city);
watchScreen();
const drawWindows = page.drawOver;
page.drawOver = () => {
  frameWatch();
  keepPreferences();
  // a Load or a New City chosen from "YOU'RE FIRED!" and put away: the window comes back
  watchFired();
  // what of the Emergency menu can be used (an emergency has begun or ended)
  watchEmergency();
  // the clock stopped or ran again: "Simulation Paused" on the ticker, or the lines kept while it
  // stood off it
  pauseNews(!state.speed);
  // the ticker runs and an adviser's face moves while things move (not under ?still)
  const now = performance.now();
  runTicker(now);
  const face = state.moving && ui.desk ? moveFace(now) : null;
  if (face) {
    ui.desk.touchPart(face.x, face.y, face.w, face.h);
  }
  drawWindows();
  // the frame of Take Snapshot over everything, windows too
  drawTaker();
  frameDrawn();
};
page.runDisasters = (seconds) => {
  frameBegins();
  const report = tickDisasters(seconds);
  if (!report) {
    return false;
  }
  if (report.changed && state.query) {
    showQuery();
  }
  // the disasters' headlines on the ticker
  postDisasterNews(report.news, report.dropped);
  // the game goes to a riot as it begins to rage and to a storm as it comes into sight
  // (unless the Preferences' "Auto Go To Disasters" is off)
  const sight = report.raging || report.storm;
  if (settings.goToDisasters && sight && sight.x !== undefined) {
    centreInFrame(...middleOf(sight));
  }
  return report.burnt;
};
page.jumpBegins = holdBar;
page.dayRan = (result, frame) => {
  dayCounted();
  // the turn of the year: the city's birthday on the ticker, by the year its record says it was
  // founded in
  const date = state.sim && state.sim.date;
  if (date && date.m === 1 && date.d === 1) {
    yearNews(date.y, (state.city && state.city.founded) || FOUNDED_UNREAD);
  }
  // an adviser has something new to build: the toolbar no longer greys it
  if (result.invented) {
    refreshToolbar();
  }
  // the advisers' topics of the month: their headlines on the ticker, or off it (an invention's
  // green headline among them)
  if (result.advice) {
    adviceNews(result.advice);
  }
  // the parade's day: its headline, and the view to it as it sets out (game/frame/emergency.js)
  if (result.parade) {
    paradeNews(result.parade);
  }
  // the petitioners who came or went: their green headlines on the ticker, or off it
  if (state.sim && state.sim.petitions && ui.desk) {
    petitionNews(ui.desk);
  }
  // the Meet window, where it is up, lists those waiting and shows the advisers' moods
  if (ui.desk) {
    refreshMeet(ui.desk);
  }
  // the turn of the year: the Budget window comes up by itself unless Auto Budget is on and the
  // city is in the black (sim/city-hall/year-end.js budgetDue); the city waits for it
  if (result.budget && openBudget() && frame) {
    frame.stop = true;
  }
  // the end of a term: the Budget adviser's "YOU'RE FIRED!" (game/advisers/fired-window.js)
  if (result.fired && openFired() && frame) {
    frame.stop = true;
  }
  // what a scenario's script showed: its messages wait their turn, and the city waits for them
  // (game/start/scenario-window.js)
  if (result.scenario) {
    scenarioNews(result.scenario);
    if (scenarioWaits() && frame) {
      frame.stop = true;
    }
  }
};
page.daysRan = (frame) => {
  // the game goes to a disaster as it starts, if the Preferences say so
  const where = frame.fire || frame.riot || (frame.plant && frame.plant.building);
  if (settings.goToDisasters && where) {
    centreInFrame(...middleOf(where));
  }
  if (state.query) {
    showQuery();
  }
};

listenForInput();
startSound();
wireOurs();
wirePageExtras();
wireFiles();
wireBuildings();
wireBudget();
wireFired();
wireLoans();
wirePreferences();
wireCityOptions();
wireOrdinances();
wireNeighbors();
wireDataMap();
wirePetitions();
wireMeet();
wireSnapshots();
wireEmergency();
wireFolder();

// handy for looking from the console, and what the browser tests read
window.sc3k = state;
window.sc3kui = ui;
// the window kit's sampler, one of every control, for the browser tests and a look from the
// console (gameui/sampler.js)
window.openSampler = openSampler;
ui.ticker = ticker;

requestAnimationFrame(draw);
findGame();
