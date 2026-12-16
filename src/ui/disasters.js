// Fire, riots, tornadoes, earthquakes and whirlpools in the page: starting one, sending fire and
// police units out, the line that says what burns, who riots and what storm is out, the ticker's
// headlines, the shaking, and the disasters' own time, which runs on while the game holds the
// clock.
import { tickDisasters } from '../app/disasters.js';
import { canvas, state } from '../app/state.js';
import { swarmUnder } from '../app/pick.js';
import { centreOn } from '../app/view.js';
import { plural } from '../app/tool-marks.js';
import { DUSTER_MOST } from '../disasters/locusts.js';
import { SOUND } from '../sound/one-shots.js';
import { playSound } from '../app/audio.js';
import { startFlyby } from './flyby.js';
import { describe } from './loading.js';
import { showQuery } from './query-window.js';
import { showRules } from './rules.js';
import { $, say } from './state.js';
import { setTool } from './tools.js';

// The words of the alarm line for the fires and the riots of now, or '' when there are none.
function alarmWords(sim) {
  const parts = [];
  if (sim.fires.length) {
    parts.push(
      'Fire!  ' +
        plural(sim.fires.length, 'fire', 'fires') +
        ' burning  ·  ' +
        sim.crews.length +
        ' of ' +
        plural(sim.unitsToSend(), 'fire unit', 'fire units') +
        ' sent out',
    );
  }
  const riots = sim.riots || [];
  if (riots.length) {
    const raging = riots.filter((riot) => riot.state === 'raging').length;
    parts.push(
      (raging ? 'Riots!  ' + plural(raging, 'riot', 'riots') + ' raging' : 'A crowd is gathering') +
        (riots.length > raging ? '  ·  ' + (riots.length - raging) + ' gathering' : '') +
        '  ·  ' +
        sim.squads.length +
        ' of ' +
        plural(sim.squadsToSend(), 'police unit', 'police units') +
        ' sent out',
    );
  }
  const tornadoes = (sim.tornadoes || []).filter((t) => t.shown).length;
  if (tornadoes) {
    parts.push('Tornado!  ' + plural(tornadoes, 'tornado', 'tornadoes') + ' touching down');
  }
  if ((sim.whirlpools || []).some((w) => w.shown)) {
    parts.push('Whirlpool off the coast');
  }
  const quake = (sim.quakes || []).find((q) => q.shown);
  if (quake) {
    parts.push('Earthquake!  ' + quake.size.toFixed(1) + ' on the Van-Wobbler scale');
  }
  const swarms = sim.swarmsOut ? sim.swarmsOut().length : 0;
  if (swarms) {
    parts.push('Locusts!  ' + plural(swarms, 'swarm', 'swarms') + ' over the city');
  }
  const clouds = sim.cloudsOut ? sim.cloudsOut().length : 0;
  if (clouds) {
    const raining = (sim.toxics || []).some((toxic) => toxic.raining);
    parts.push(
      'Toxic cloud!  ' +
        plural(clouds, 'cloud', 'clouds') +
        ' over the city' +
        (raining ? ', raining poison' : ''),
    );
  }
  if ((sim.junks || []).some((junk) => junk.shown)) {
    parts.push('Space junk!  Pieces of a satellite falling on the city');
  }
  const saucers = sim.saucersOut ? sim.saucersOut().filter((s) => s.fade > 0).length : 0;
  if (saucers) {
    parts.push('UFO!  ' + plural(saucers, 'saucer', 'saucers') + ' over the city');
  }
  return parts.join('  ·  ');
}

// The words of one of the ticker's headlines ([file, number]: disasters/tornado.js), with the city's
// name and a neighbour's put in, or '' where the game's files do not have it.
function headline([file, number]) {
  const texts = state.assets.tickerText && state.assets.tickerText[file];
  const text = texts && texts.get(number);
  if (!text) {
    return '';
  }
  const city = state.name || 'our city';
  return text
    .replace(/%YOURCITY%/g, city)
    .replace(/%ANYNEIGHBOR%/g, 'a neighbour')
    .replace(/Mayor %YOURNAME%/g, 'the Mayor')
    .replace(/%YOURNAME%/g, 'the Mayor')
    .trim();
}

// Shows the newest of the headlines in the line under the map, as the game's ticker runs them.
function showNews(news) {
  const words = news.map(headline).filter(Boolean);
  if (words.length) {
    describe('In the news: ' + words[words.length - 1]);
  }
  return words.length > 0;
}

// Says what burns, who riots and how many units are out, and greys the speed buttons while the
// game holds the clock: its speed cannot be changed during a disaster (the manual, pp. 56 to 59),
// and disasters cannot be switched off while a fire burns (p. 108).
export function showAlarm() {
  const sim = state.sim;
  const on = !!(sim && sim.ready);
  const words = on ? alarmWords(sim) : '';
  const held = on && sim.clockHeld();
  const alarm = $('alarm');
  alarm.hidden = !words;
  if (words) {
    alarm.textContent =
      words + (held ? '  ·  the clock is stopped' : state.speed ? '' : '  ·  paused');
  }
  $('clock').classList.toggle('held', held);
  for (const b of document.querySelectorAll('#clock button')) {
    b.disabled = held;
  }
  showRules();
}

// Goes to a fire that has just started and says so.
export function gotoFire(fire, note) {
  centreOn(fire.x + fire.w / 2, fire.y + fire.d / 2);
  showAlarm();
  describe(note + ': send fire units to it with the Fire unit tool');
}

// Goes to a riot that has just broken out or begun to rage, and says so.
export function gotoRiot(riot, note) {
  centreOn(riot.x + riot.w / 2, riot.y + riot.d / 2);
  showAlarm();
  describe(note + ': send police units to it with the Police unit tool');
}

// Goes to a power plant that has just exploded or melted down (sim/utilities/radiation.js), and
// says so in the words of the game's Utilities adviser (Sc3StringsAdvisorMessage.IXF, shortened).
export function gotoPlant(broken) {
  const b = broken.building;
  centreOn(b.x + (b.w || 1) / 2, b.y + (b.d || 1) / 2);
  describe(plantNote(broken));
}

// What the line under the map says of a plant that broke down.
export function plantNote(broken) {
  return broken.meltdown
    ? 'A nuclear power plant has melted down: the land round it is radioactive, and nothing will be built there'
    : 'A power plant exploded: it ran beyond what it makes for too long';
}

// Starts a fire somewhere in the city, as the Fire of the game's Disasters menu does.
export function lightFire() {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return;
  }
  const fire = sim.startFire();
  if (!fire) {
    say(
      sim.fires.length > sim.fireSettings.most
        ? 'Too much is burning already'
        : 'Nothing in this city can burn',
    );
    return;
  }
  gotoFire(fire, 'A fire has been started');
}

// Starts a riot somewhere in the city, as the Riot of the game's Disasters menu does.
export function startRiot() {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return;
  }
  const riot = sim.startRiot(false);
  if (!riot) {
    say(
      sim.riots.length >= sim.riotSettings.most
        ? 'As many riots as the game allows are on already'
        : 'Nobody here is unhappy enough to riot: the aura is high everywhere the search looked',
    );
    return;
  }
  gotoRiot(riot, 'A crowd is gathering');
}

// Goes to a storm as it comes into sight (a swarm of locusts high up: to where it is drawn).
function gotoStorm(storm) {
  centreOn(storm.x, storm.y);
  if (storm.lift && state.scene) {
    state.cam.y -= Math.round(storm.lift * state.scene.heightStep);
  }
  showAlarm();
}

// Starts a tornado, as the Tornado of the game's Disasters menu does: it touches down at once.
export function startTornado() {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return;
  }
  const tornado = sim.startTornado(false);
  if (!tornado) {
    say('As many tornadoes as the game allows are out already');
    return;
  }
  // the view goes where it will touch down
  centreOn(tornado.x, tornado.y);
  say('A tornado is coming');
}

// Starts a whirlpool, as the Whirlpool of the game's Disasters menu does: it opens at once.
export function startWhirlpool() {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return;
  }
  const whirl = sim.startWhirlpool(false);
  if (!whirl) {
    say(
      sim.whirlpools.length >= sim.whirlSettings.most
        ? 'A whirlpool is out already'
        : 'This city has no open water for a whirlpool: it needs 9 by 9 tiles of water',
    );
    return;
  }
  // the view goes where it will open
  centreOn(whirl.x, whirl.y);
  say('A whirlpool is coming');
}

// Starts a plague of locusts, as the Plague of Locusts of the game's Disasters menu does: the
// swarms come at once.
export function startLocusts() {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return;
  }
  const plague = sim.startPlague(false);
  if (!plague) {
    say('A plague of locusts is out already');
    return;
  }
  say('A plague of locusts is coming');
}

// Starts a toxic cloud, as the Toxic Cloud of the game's Disasters menu does: it comes at once,
// over the city's industry, at a level drawn at random.
export function startToxic() {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return;
  }
  const toxic = sim.startToxicCloud(false);
  if (!toxic) {
    say('A toxic cloud is out already');
    return;
  }
  centreOn(toxic.x, toxic.y);
  say('A toxic cloud is coming');
}

// Starts a UFO, as the UFO of the game's Disasters menu does: the saucers come at the next tick,
// with no warnings first.  What it does depends on the year (disasters/ufo.js).
export function startUfo() {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return;
  }
  const ufo = sim.startUfo(false);
  if (!ufo) {
    say(
      sim.ufos.length ? 'A UFO is out already' : 'No UFO comes before ' + sim.ufoSettings.yearVisit,
    );
    return;
  }
  say('Something is coming from the sky');
}

// Starts space junk, as the Space Junk of the game's Disasters menu does: the pieces start to fall
// at the next tick, with no warnings first.
export function startJunk() {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return;
  }
  if (!sim.startJunk(false)) {
    say('Space junk is falling already');
    return;
  }
  say('Something is falling from the sky');
}

// Starts an earthquake, as the Earthquake of the game's Disasters menu does: it shakes at once.
export function startQuake() {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return;
  }
  const quake = sim.startQuake(false);
  if (!quake) {
    say('An earthquake is under way already');
    return;
  }
  // the view goes to its epicentre
  centreOn(quake.x, quake.y);
  say('The ground begins to shake');
}

// The view shakes with an earthquake (the game's shaking: SIMDSTR.DLL 0x100029fe hands its
// sprite a time and a strength of 0 to 4).  How far the picture moves for a strength is an
// estimate: 2 CSS pixels for each step.
const QUAKE_SHAKE_PX = 2;
const shaking = { seen: new WeakSet(), until: 0, how: 0 };
function shakeView(sim, now) {
  for (const quake of [...(sim.quakes || []), ...(sim.junks || [])]) {
    if (quake.shake && !shaking.seen.has(quake.shake)) {
      shaking.seen.add(quake.shake);
      shaking.until = now + quake.shake.ms;
      shaking.how = quake.shake.how;
    }
  }
  const view = $('view');
  if (now < shaking.until && shaking.how > 0) {
    const r = QUAKE_SHAKE_PX * shaking.how;
    const dx = Math.round((Math.random() * 2 - 1) * r);
    const dy = Math.round((Math.random() * 2 - 1) * r);
    view.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
  } else if (view.style.transform) {
    view.style.transform = '';
  }
}

// Sends a fire unit to a tile.
export function sendUnit(x, y) {
  const sim = state.sim;
  if (!sim || !sim.ready || !sim.dispatch(x, y)) {
    say('Fire units are sent out only while something burns');
    return;
  }
  state.dirty = true;
  showAlarm();
  playSound(SOUND.dispatchFire);
  // what the unit can do from there: its crew fights what burns within the game's reach of it
  const reach = sim.fireSettings.unit.radius;
  const near = sim.fires.filter((fire) => Math.hypot(x - fire.x, y - fire.y) <= reach).length;
  say(
    (near
      ? 'Fire unit sent: its crew fights the ' +
        plural(near, 'fire', 'fires') +
        ' within ' +
        plural(reach, 'tile', 'tiles') +
        ' of it.'
      : 'Fire unit sent, but nothing burns within ' +
        plural(reach, 'tile', 'tiles') +
        ' of it: it fights nothing there.') + '  With all units out, the one sent first moves.',
  );
}

// Sends a police unit to a tile.
export function sendSquad(x, y) {
  const sim = state.sim;
  if (!sim || !sim.ready || !sim.sendSquad(x, y)) {
    say('Police units are sent out only while there is a riot');
    return;
  }
  state.dirty = true;
  showAlarm();
  playSound(SOUND.dispatchPolice);
  const reach = sim.riotSettings.unit.radius;
  const near = sim.riots.filter((riot) => Math.hypot(x - riot.x, y - riot.y) <= reach).length;
  say(
    (near
      ? 'Police unit sent: the ' +
        plural(near, 'riot', 'riots') +
        ' within ' +
        plural(reach, 'tile', 'tiles') +
        ' of it will end sooner.'
      : 'Police unit sent, but no riot is within ' +
        plural(reach, 'tile', 'tiles') +
        ' of it: it does nothing there.') + '  With all units out, the one sent first moves.',
  );
}

// What a duster does, in words.
const DUSTER_SPRAY_WORDS = 'five times in a line from there';

// The swarm whose picture is at a point of the view (its pixels from the view's top left): the
// view's pixels are the canvas's here (app/pick.js).
const swarmAt = swarmUnder;

// Sends a crop duster to a tile, as the Emergency menu's Plane Dispatch does.  A click on a
// swarm's picture sends it after that swarm: the swarm flies high over the ground, so the tile
// under the pointer is not where it is.
export function sendDuster(x, y, px = null, py = null) {
  const sim = state.sim;
  if (!sim || !sim.ready || !sim.dustersWanted()) {
    say('Crop dusters are sent out only while locusts swarm over the city');
    return;
  }
  const swarm = px === null ? null : swarmAt(px, py);
  if (swarm) {
    x = Math.floor(swarm.x);
    y = Math.floor(swarm.y);
  } else if (state.editor && state.editor.wet(x, y)) {
    say('A crop duster cannot be sent over water');
    return;
  }
  if (!sim.sendDuster(x, y, swarm)) {
    return;
  }
  state.dirty = true;
  playSound(SOUND.dispatchDuster);
  say(
    (swarm ? 'Crop duster sent after the swarm: it sprays ' : 'Crop duster sent: it sprays ') +
      DUSTER_SPRAY_WORDS +
      ', and a swarm its spray falls on, or that comes to a field it sprayed, is sent away.  With ' +
      DUSTER_MOST +
      ' out, the one sent first is called back.',
  );
}

// Runs the fires, the riots and the storms for the time since the last frame (app/disasters.js)
// and shows what came of it: the shaking, the alarm line, the view going to a riot or a storm, the
// line under the map.  Returns true when something burnt down, so that the picture is made again.
export function runFires(seconds) {
  const sim = state.sim;
  if (sim && sim.ready) {
    shakeView(sim, performance.now());
  }
  const report = tickDisasters(seconds);
  if (!report) {
    return false;
  }
  const {
    over,
    riotOver,
    raging,
    news,
    storm,
    stormOver,
    quakeOver,
    plagueOver,
    toxicOver,
    ufoOver,
    junkOver,
  } = report;
  if (report.changed) {
    showAlarm();
    if (state.query) {
      showQuery();
    }
  }
  if (raging) {
    // the game goes to a riot as it begins to rage, and its headline runs
    gotoRiot(raging, 'Riots! Rioters run amok');
  }
  if (storm) {
    // the game goes to a tornado or a whirlpool as it comes into sight
    gotoStorm(storm);
  }
  if (report.swarmsCame) {
    // single locusts fly up across the view as the swarms come (SIMSPR.DLL 0x10039eed)
    startFlyby(canvas);
  }
  if (plagueOver && state.tool === 'duster') {
    setTool('look');
  }
  if (over && !sim.riots.length && state.tool === 'dispatch') {
    setTool('look');
  }
  if (riotOver && state.tool === 'police') {
    setTool('look');
  }
  if (over) {
    describe(
      'The fire is out: ' +
        plural(over.lost.buildings, 'building', 'buildings') +
        ' and ' +
        plural(over.lost.trees, 'tile of trees', 'tiles of trees') +
        ' burnt down',
    );
  } else if (riotOver) {
    describe('The riots are over');
  } else if (quakeOver) {
    const words = news.length ? headline(news[news.length - 1]) : '';
    describe(
      (words ? 'In the news: ' + words + '  ·  ' : '') +
        'The earthquake (' +
        quakeOver.size.toFixed(1) +
        ') destroyed ' +
        plural(quakeOver.wrecked, 'building', 'buildings') +
        ' and set ' +
        plural(quakeOver.lit, 'fire', 'fires') +
        (quakeOver.corners ? ', and buckled the ground along the fault' : '') +
        (quakeOver.prepared ? '; the retrofit ordinance kept the damage down' : ''),
    );
  } else if (!showNews(news) && toxicOver) {
    describe(
      'The toxic cloud is gone: ' +
        plural(sim.toxicWrecked, 'building', 'buildings') +
        ' destroyed and ' +
        plural(sim.toxicAbandoned, 'building', 'buildings') +
        ' abandoned under it since the city was opened',
    );
  } else if (!showNews(news) && junkOver) {
    describe(
      'The space junk is down: since the city was opened, ' +
        plural(
          sim.junkWrecked,
          'building or piece of road wrecked',
          'buildings and pieces of road wrecked',
        ) +
        ' and ' +
        plural(sim.junkFires, 'fire', 'fires') +
        ' set',
    );
  } else if (!showNews(news) && ufoOver) {
    describe(
      'The UFO is gone: since the city was opened, ' +
        plural(sim.ufoBombed, 'building', 'buildings') +
        ' bombed, ' +
        plural(sim.ufoCircles, 'crop circle', 'crop circles') +
        ' pressed and ' +
        plural(sim.ufoAbducted, 'abduction', 'abductions'),
    );
  } else if (!news.length && plagueOver) {
    describe(
      'The locusts are gone: ' +
        plural(sim.eatenFields, 'crop field', 'crop fields') +
        ' eaten since the city was opened',
    );
  } else if (!news.length && stormOver) {
    describe(
      'The storm is over: ' +
        plural(sim.twisted.buildings, 'building', 'buildings') +
        ' wrecked by tornadoes and ' +
        plural(sim.swallowed, 'marina or seaport building', 'marina or seaport buildings') +
        ' swallowed by whirlpools since the city was opened',
    );
  }
  return report.burnt;
}
