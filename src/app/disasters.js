// The disasters' own time: fires, riots, tornadoes, whirlpools and earthquakes run on in the
// player's time while the clock runs and while the game holds it.  Shared by every page; what a
// page shows of them (an alarm line, the view going there, headlines) is its own.
import { SWARM_LIFT } from '../motion/rules.js';
import { FIRE_TICK } from '../disasters/fire.js';
import { QUAKE_SOUND } from '../sound/ambience.js';
import { SOUND_EVENT } from '../sound/engine.js';
import { SOUND } from '../sound/one-shots.js';
import { page, state } from './state.js';

// The sound of each thing a UFO's saucer does (disasters/ufo.js ufoTick heard).
const UFO_HEARD = {
  bomb: SOUND.ufoBomb,
  hit: SOUND.ufoHit,
  circle: SOUND.ufoCircle,
  vaporize: SOUND.ufoVaporize,
  blast: SOUND.ufoBlast,
};

// seconds of disaster that have passed and not been run yet
const fireTime = { owed: 0 };

// Whether a fire, a riot or a storm is under way.
const disasterOn = (sim) =>
  sim.fires.length ||
  sim.riots.length ||
  sim.tornadoes.length ||
  sim.whirlpools.length ||
  sim.quakes.length ||
  sim.plagues.length ||
  sim.toxics.length ||
  sim.ufos.length ||
  sim.junks.length ||
  sim.dusters.length ||
  (sim.paradeOn && sim.paradeOn()) ||
  !!(sim.alarm && sim.alarm.siren);

// Where the swarms of a plague that has just come are, as a point to go to, or null.
// The game moves the view to the first swarm itself as it comes, with the ground under it in the
// middle (longplay 3, part 8, 4:48).  It flies SWARM_LIFT steps up, which at the nearest zoom is
// more than half a window: `lift` asks the view to go half that much higher, so that the swarm
// and its shadow are both in it.
function swarmsCentre(plague) {
  if (!plague || !plague.swarms.length) {
    return null;
  }
  const first = plague.swarms[0];
  return { x: first.x, y: first.y, lift: SWARM_LIFT / 2 };
}

// Where the first saucer of a UFO that has just come is, as a point to go to, or null: the view
// goes there with it high up in the middle (an estimate, as for a swarm).
function ufoCentre(ufo) {
  if (!ufo || !ufo.saucers.length) {
    return null;
  }
  const first = ufo.saucers[0];
  return { x: first.x, y: first.y, lift: Math.min(first.lift, SWARM_LIFT) / 2 };
}

// Where a piece of space junk that has just started to fall will land, as a point to go to, or
// null: the game's view goes from crater to crater, a splash in the bay among them (longplay 1,
// parts 8, 23 and 25).  **Estimate:** it goes there as the piece starts to fall, so that the piece
// is seen coming down with its shadow (part 25, 3:22).
function junkDropped(piece) {
  return piece ? { x: piece.tx, y: piece.ty } : null;
}

// What the sky did since the last frame (motion/sky.js): thunder with each bolt, and the tiles a bolt
// struck, which catch fire as the game's fire service starts one (SIMSPR.DLL 0x1002bf46, message
// 0x634fd3bc, the scenarios' fire too), and only with disasters on (an estimate: the game asks a
// switch of the city's options).  The game's bolt sets fire only to a building (flag 0x400).
function skyHeard(sim) {
  const motion = state.motion;
  if (!motion) {
    return;
  }
  if (motion.thunder > 0) {
    motion.thunder = 0;
    page.playSound(SOUND.thunder);
  }
  if (motion.strikes && motion.strikes.length) {
    for (const [x, y] of motion.strikes.splice(0)) {
      const thing = sim && sim.ready && sim.disasters ? sim.burnable(x, y) : null;
      if (thing && thing.building && sim.ignite(x, y)) {
        state.dirty = true;
      }
    }
  }
}

// Runs the fires, the riots and the storms for the time since the last frame.  A clock the player
// has stopped stops them too, but not a storm in sight or one from the Disasters menu (wreck.js
// stormsRunning).  Returns null when nothing is under way, else what the time brought:
//   burnt      something burnt down or was wrecked: the city was surveyed again
//   changed    something began, ended or changed hands: the page was marked for drawing again
//   over       the last fire's own account when the fires went out (lost.buildings, lost.trees)
//   riotOver   the last riot ended
//   raging     a riot that has just begun to rage
//   news       the ticker's headlines the storms sent, as [file, number], with the red headline of
//              an emergency that has just begun (disasters/alerts.js)
//   dropped    the red headlines of emergencies that are over, to come off the ticker
//   storm      a tornado, whirlpool, earthquake, swarm or toxic cloud that has just come into sight
//              (with `lift`, in steps of land, for a swarm high up)
//   swarmsCame a plague's swarms have just come
//   stormOver  the last tornado or whirlpool went
//   quakeOver  an earthquake's account when it ended
//   plagueOver the last swarm of locusts went
//   toxicOver  the last toxic cloud went
//   ufoCame    a UFO's saucers have just come (the visit itself)
//   ufoOver    the last UFO went
//   junkOver   the last space junk came down
// The news includes what the advisers say of the warning siren as the clock it held is let go.
export function tickDisasters(seconds) {
  const sim = state.sim;
  skyHeard(sim);
  const busy = sim && sim.ready && disasterOn(sim);
  if (!busy || !(state.speed || sim.clockHeld() || sim.stormsRunning())) {
    fireTime.owed = 0;
    if (sim) {
      sim.stormShare = 0;
    }
    // units sent out with nothing left on go home
    if (sim && sim.ready && !busy && (sim.crews.length || sim.squads.length)) {
      sim.unitsHome();
      state.dirty = true;
    }
    // the relief for what the disasters destroyed, once the last is over
    // (sim/city-hall/year-end.js)
    if (sim && sim.ready && !busy) {
      sim.reliefCheck();
    }
    // the red headlines go up and come down as emergencies begin and end, clock or no clock
    const alerts = sim && sim.ready ? sim.alertTick() : null;
    if (alerts && (alerts.posted.length || alerts.dropped.length)) {
      return { news: alerts.posted, dropped: alerts.dropped };
    }
    return null;
  }
  fireTime.owed += seconds;
  const report = {
    burnt: false,
    changed: false,
    over: null,
    riotOver: false,
    raging: null,
    news: [],
    dropped: [],
    storm: null,
    stormOver: false,
    quakeOver: null,
    swarmsCame: false,
    plagueOver: false,
    toxicOver: false,
    ufoCame: null,
    ufoOver: false,
    junkOver: false,
  };
  while (fireTime.owed >= FIRE_TICK && disasterOn(sim)) {
    fireTime.owed -= FIRE_TICK;
    const held = sim.clockHeld();
    const before = sim.riots.length;
    const riots = sim.riotTick();
    const result = sim.fireTick();
    const tornadoes = sim.tornadoTick();
    const whirls = sim.whirlTick();
    const quakes = sim.quakeTick();
    const locusts = sim.locustTick();
    const toxic = sim.toxicTick();
    const ufos = sim.ufoTick();
    const junk = sim.junkTick();
    // a parade marches on: its floats set out and go, and its headline comes down at the end
    // (disasters/parade.js)
    const parade = sim.paradeTick(FIRE_TICK);
    if (parade) {
      report.dropped.push(...parade.dropped);
      report.changed = report.changed || parade.over;
    }
    // the clock the warning siren holds with nothing on, and the units that have nothing left to
    // stand by for (disasters/wreck.js)
    const sirenOver = sim.sirenClock();
    sim.unitsHome();
    sim.reliefCheck();
    report.quakeOver = quakes.over || report.quakeOver;
    if (ufos.beamed) {
      page.playSound(SOUND.ufoSuck);
    }
    for (const what of new Set(ufos.heard)) {
      page.playSound(UFO_HEARD[what]);
    }
    // where each piece of space junk lands (SIMDSTR.DLL 0x10011e52): the hit, or the splash, and
    // the blast at the tile; a big one shakes the screen
    for (const hit of junk.landed) {
      if (hit.water) {
        page.playSound(SOUND.junkWater);
        continue;
      }
      page.playSound(SOUND.junkHits);
      page.soundEvent(SOUND_EVENT.blewUp, Math.floor(hit.x), Math.floor(hit.y));
      if (hit.f >= 9) {
        page.playSound(SOUND.junkShakes);
      }
    }
    // an earthquake's omens with its warnings (SIMDSTR.DLL 0x100029fe; the engine's
    // premonition says what each sounds like)
    for (const omen of quakes.omens) {
      page.soundEvent(SOUND_EVENT.premonition, QUAKE_SOUND, omen);
    }
    if (whirls.swallowed > 0) {
      page.playSound(SOUND.whirlpoolSwallows);
    }
    if (whirls.bridges.length) {
      page.playSound(SOUND.whirlpoolBridge);
    }
    // the ships and boats a whirlpool has sucked under in the view (motion/whirled.js)
    if (state.motion && state.motion.sunk > 0) {
      state.motion.sunk = 0;
      page.playSound(SOUND.whirlpoolSinks);
    }
    for (const [x, y] of tornadoes.blasts) {
      page.soundEvent(SOUND_EVENT.blewUp, x, y);
    }
    sim.stormClock();
    report.news.push(
      ...tornadoes.news,
      ...whirls.news,
      ...quakes.news,
      ...locusts.news,
      ...toxic.news,
      ...ufos.news,
      ...junk.news,
    );
    // the red headline of each kind of emergency, up while one of the kind is on (alerts.js)
    // (and the Public Safety adviser's report on each emergency let go, with the words the last
    // siren calls for: so before the siren is forgotten, below)
    const alerts = sim.alertTick();
    report.news.push(...alerts.posted);
    report.dropped.push(...alerts.dropped);
    // what the advisers say of the siren as any hold it had a part in is let go
    const sirenSaid = sirenOver || (held && !sim.clockHeld() ? sim.sirenWords() : null);
    if (sirenSaid) {
      report.news.push(sirenSaid);
    }
    report.storm =
      tornadoes.down ||
      whirls.open ||
      quakes.shaking ||
      swarmsCentre(locusts.come) ||
      toxic.come ||
      ufoCentre(ufos.come) ||
      junkDropped(junk.dropped) ||
      report.storm;
    report.stormOver = report.stormOver || tornadoes.last || whirls.last;
    report.swarmsCame = report.swarmsCame || !!locusts.come;
    report.plagueOver = report.plagueOver || locusts.last;
    report.toxicOver = report.toxicOver || toxic.last;
    report.ufoCame = ufos.come || report.ufoCame;
    report.ufoOver = report.ufoOver || ufos.last;
    report.junkOver = report.junkOver || junk.last;
    // what a storm wrecks is as good as burnt: the picture is made again
    report.burnt =
      report.burnt ||
      result.burnt > 0 ||
      tornadoes.wrecked > 0 ||
      whirls.swallowed > 0 ||
      whirls.bridges.length > 0 ||
      !!quakes.over ||
      locusts.eaten > 0 ||
      toxic.wrecked > 0 ||
      ufos.wrecked > 0 ||
      junk.wrecked > 0 ||
      junk.dug > 0;
    report.changed =
      report.changed ||
      tornadoes.down ||
      whirls.open ||
      quakes.shaking ||
      locusts.come ||
      toxic.come ||
      ufos.come ||
      ufos.wrecked > 0 ||
      junk.come ||
      junk.landed.length > 0 ||
      tornadoes.gone +
        whirls.gone +
        quakes.gone +
        locusts.gone +
        toxic.gone +
        ufos.gone +
        junk.gone >
        0;
    report.changed =
      report.changed ||
      result.lit + result.out + result.burnt + riots.begun + riots.over > 0 ||
      before !== sim.riots.length ||
      held !== sim.clockHeld();
    report.over = result.over ? result : report.over;
    report.riotOver = report.riotOver || riots.last;
    if (riots.begun && !report.raging) {
      report.raging = sim.riots.find((riot) => riot.state === 'raging' && riot.ticks === 0) || null;
    }
  }
  if (!disasterOn(sim)) {
    fireTime.owed = 0;
  }
  // how far into the next tick: the storms are drawn between where they were and where they are
  sim.stormShare = Math.min(1, fireTime.owed / FIRE_TICK);
  if (report.burnt) {
    state.unsaved = true;
    sim.survey();
  }
  if (report.changed) {
    state.dirty = true;
  }
  return report;
}
