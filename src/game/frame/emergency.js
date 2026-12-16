// The toolbar's Emergency menu on the game page: Go To Disaster, Activate Warning Siren, the
// three dispatch tools and the nine disasters of Start Disaster (MenuItem.INI, the menu
// 0xD100A000 and its list 0xD100A100).  The disasters themselves are the engine's
// (src/disasters/); this says what each of the menu's commands does, by the game's own
// rules, read from SC3U.exe (its command factory, 0x411523), SIMDSTR.DLL and SIMADV.DLL
// (docs/ui/EMERGENCY-NOTES.md).
import { playSound } from '../../app/audio.js';
import { swarmUnder } from '../../app/pick.js';
import { settings } from '../../app/settings.js';
import { state } from '../../app/state.js';
import { changeView } from '../../app/view.js';
import { SWARM_LIFT } from '../../motion/rules.js';
import { SOUND } from '../../sound/one-shots.js';
import { cityChoices } from '../settings/city-choices.js';
import { ADVISOR_TICKER, NEWS_TRIGGERED, NEWS_TRIGGERED_MBE } from '../news/newscast.js';
import { centreInFrame } from '../screen.js';
import { dropHeadline, postHeadline } from '../news/ticker.js';
import { refreshToolbar } from './toolbar.js';
import { DISPATCH, onCommand, onDispatch, takeTool } from './tools.js';

// What the menu's commands send (MenuItem.INI [SC3MenuItemInfo]).  Go To Disaster is posted as a
// message (PMSG), the rest are commands.
const EMERGENCY_COMMANDS = {
  goTo: 0xc30177ca,
  siren: 0x02b5aecf,
};

// Start Disaster's nine, in the list's order, with the engine's way of starting each as the menu
// does.  Each command makes a command object that posts message 0x6373d4e2 with the disaster's
// class (SC3U.exe 0x411e5c and on; SIMDSTR.DLL 0x10007668 hands it to that disaster's manager,
// whose own start from the menu skips the warnings), whatever City Options says of disasters:
// that switch is for the ones that come by themselves.
const START_DISASTER = [
  { sends: 0xc26ce54d, name: 'fire', start: (sim) => sim.startFire() },
  { sends: 0x626ce901, name: 'tornado', start: (sim) => sim.startTornado(false) },
  { sends: 0x22fe8786, name: 'earthquake', start: (sim) => sim.startQuake(false) },
  { sends: 0x02fe87a7, name: 'riot', start: (sim) => sim.startRiot(false) },
  { sends: 0x42fe87ae, name: 'ufo', start: (sim) => sim.startUfo(false) },
  { sends: 0x447f1e40, name: 'toxic cloud', start: (sim) => sim.startToxicCloud(false) },
  { sends: 0x447f1e41, name: 'whirlpool', start: (sim) => sim.startWhirlpool(false) },
  { sends: 0x447f1e42, name: 'locusts', start: (sim) => sim.startPlague(false) },
  { sends: 0x447f1e43, name: 'space junk', start: (sim) => sim.startJunk(false) },
];

// The sound of each dispatch tool's click (AUDIO.INI 35 "UiDispatchFire", 34 "UiDispatchPolice",
// 246 "UiCropDispatch").
const DISPATCH_SOUND = {
  dispatch: SOUND.dispatchFire,
  police: SOUND.dispatchPolice,
  duster: SOUND.dispatchDuster,
};

// The open city's simulation, when it is running.
const simNow = () => (state.sim && state.sim.ready ? state.sim : null);

// Starts one of the menu's disasters.  Returns what the engine started, or null where it would
// not (a whirlpool with no open water, a UFO before its year, as many out as the game allows):
// the game's menu then does nothing either.
function startDisaster(sends) {
  const sim = simNow();
  const item = START_DISASTER.find((one) => one.sends === sends);
  if (!sim || !item) {
    return null;
  }
  const started = item.start(sim);
  if (started) {
    state.dirty = true;
    // a fire burns at once: the game goes there as it starts, if the Preferences say so (the
    // storms and a riot are gone to as they come into sight or begin to rage: main.js)
    if (item.name === 'fire' && settings.goToDisasters) {
      centreInFrame(started.x + (started.w || 1) / 2, started.y + (started.d || 1) / 2);
    }
    watchEmergency();
  }
  return started;
}

// Which emergency Go To Disaster went to last, by its place in the list.
const goingTo = { index: -1 };

// Go To Disaster: the next emergency under way, one at a click, round and round
// (SIMADV.DLL 0x10013c50: with one, it is gone to each time; with more, the one after the last
// gone to).  With none, the game's error sound (the menu has it greyed then).  Returns the point
// gone to, or null.
function goToDisaster() {
  const sim = simNow();
  const points = sim ? sim.emergencies() : [];
  if (!points.length) {
    goingTo.index = -1;
    playSound(SOUND.error);
    return null;
  }
  goingTo.index = (goingTo.index + 1) % points.length;
  return goToPoint(points[goingTo.index]);
}

// Brings an emergency's point into the middle of the view.  Returns the point.
function goToPoint(point) {
  centreInFrame(point.x, point.y);
  // something high up (a swarm, a saucer) is brought into the middle with the ground under it
  // (as the view goes to a swarm as it comes: app/disasters.js)
  if (point.lift && state.scene) {
    state.cam.y -= Math.round((Math.min(point.lift, SWARM_LIFT) / 2) * state.scene.heightStep);
  }
  return point;
}

// Activate Warning Siren: the siren, and the clock held as for a disaster unless it has cried
// wolf (disasters/wreck.js soundSiren).  Returns what the engine said.
function soundSiren() {
  const sim = simNow();
  if (!sim) {
    return null;
  }
  playSound(SOUND.siren);
  const heard = sim.soundSiren();
  state.dirty = true;
  watchEmergency();
  return heard;
}

// A click of a dispatch tool on a tile (x, y of the canvas: a click on a swarm's picture sends a
// crop duster after that swarm).  The game's tools send nothing where the tile is of one kind
// (SC3U.exe 0x4126be: the city's vt+0x58 giving 4), taken here to be water, as the viewer
// already refused crop dusters over water.  Returns whether a unit went.
function dispatchAt(tile, x, y) {
  const sim = simNow();
  const tool = state.tool;
  if (!sim || !DISPATCH[tool]) {
    return false;
  }
  let [tx, ty] = tile;
  const swarm = tool === 'duster' ? swarmUnder(x, y) : null;
  if (swarm) {
    tx = Math.floor(swarm.x);
    ty = Math.floor(swarm.y);
  }
  const wet = !swarm && state.editor && state.editor.wet(tx, ty);
  const sent =
    !wet &&
    (tool === 'dispatch'
      ? sim.dispatch(tx, ty)
      : tool === 'police'
        ? sim.sendSquad(tx, ty)
        : !!sim.sendDuster(tx, ty, swarm));
  playSound(sent ? DISPATCH_SOUND[tool] : SOUND.error);
  state.dirty = true;
  return sent;
}

// What of the menu could be used when last looked at: the toolbar is drawn again when it changes,
// and a dispatch tool whose emergency is over is put away.  And the simulation it was last looked
// at for.
const shownAs = { key: '', sim: null };

// Whether disasters come by themselves in the open city: as its City Options say (the game's
// Disasters switch, kept in the simulator's record).  Now that the page has the Emergency menu's
// tools, a fire that starts by itself can be fought.
function followDisasterSwitch(sim = simNow()) {
  if (sim && state.city) {
    sim.disasters = cityChoices(state.city, state.name).disasters !== false;
  }
}

// Looks again at what of the menu can be used now.
export function watchEmergency() {
  const sim = simNow();
  if (sim !== shownAs.sim) {
    shownAs.sim = sim;
    goingTo.index = -1;
    followDisasterSwitch(sim);
  }
  const can = sim ? [sim.emergencyOn(), sim.dustersWanted(), sim.goToOn()] : [false, false, false];
  const key = can.join(',');
  if (key === shownAs.key) {
    return;
  }
  shownAs.key = key;
  if (DISPATCH[state.tool] && !(sim && DISPATCH[state.tool](sim))) {
    takeTool(0);
  }
  if (!can[2]) {
    goingTo.index = -1;
  }
  refreshToolbar();
}

// The tables of the disasters' headlines, by the names the engine gives them (assets.tickerText).
const NEWS_GROUP = {
  base: NEWS_TRIGGERED,
  mbe: NEWS_TRIGGERED_MBE,
  advisor: ADVISOR_TICKER,
};

// Puts the headlines the disasters sent ([file, number], app/disasters.js) on the ticker, each by
// its line in the game's ticker files (its priority and colour: a disaster's are red), and takes
// off the red headlines of emergencies that are over (`dropped`).  A red headline (one with its
// kind's key: disasters/alerts.js) goes, at a click, to an emergency of its kind.
export function postDisasterNews(news, dropped = []) {
  for (const [file, number] of dropped || []) {
    if (NEWS_GROUP[file]) {
      dropHeadline(NEWS_GROUP[file], number);
    }
  }
  for (const [file, number, key] of news || []) {
    if (NEWS_GROUP[file]) {
      postHeadline(NEWS_GROUP[file], number, key ? { open: () => goToKind(key) } : null);
    }
  }
}

// A click on an emergency's red headline: the next emergency of its kind after the one Go To went
// to last, round and round (SIMADV.DLL 0x10013ba0).  Returns the point gone to, or null.
function goToKind(key) {
  const sim = simNow();
  const points = sim ? sim.emergencies() : [];
  for (let step = 1; step <= points.length; step++) {
    const at = (goingTo.index + step + points.length) % points.length;
    if (points[at].key === key) {
      goingTo.index = at;
      return goToPoint(points[at]);
    }
  }
  return null;
}

// The zoom the view comes to for a parade, at least (SIMADV.DLL 0x10013597 posts 0xe35ee21f for the
// game's zoom 3 of 5 where the view is further out; our zooms count from 0).
const PARADE_ZOOM = 2;

// What the parade's scheduler did today (disasters/parade.js paradeDay): the headlines it sent, and
// as a parade sets out, the view to it, near enough to see the floats.  The advisers' list does
// this for a parade whatever the Preferences say of going to disasters (0x10013597).
export function paradeNews(parade) {
  if (!parade) {
    return;
  }
  postDisasterNews(parade.news);
  if (parade.started && state.scene) {
    const { x, y } = parade.started;
    if (state.zoom < PARADE_ZOOM) {
      changeView(PARADE_ZOOM, state.rot);
    }
    centreInFrame(x + 0.5, y + 0.5);
  }
  watchEmergency();
}

// Has the toolbar's Emergency menu do what the game's does.
export function wireEmergency() {
  for (const item of START_DISASTER) {
    onCommand(item.sends, 0, () => startDisaster(item.sends));
  }
  onCommand(EMERGENCY_COMMANDS.siren, 0, () => soundSiren());
  onCommand(
    EMERGENCY_COMMANDS.goTo,
    0,
    () => goToDisaster(),
    () => !!(simNow() && simNow().goToOn()),
  );
  onDispatch(dispatchAt);
}
