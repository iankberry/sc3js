// Exercises what the Emergency menu leans on in the engine (disasters/wreck.js, fire.js, riot.js)
// without a browser (docs/ui/EMERGENCY-NOTES.md):
//  1. No emergency in a city just opened: units are refused, Go To Disaster has nowhere to go.
//  2. A tornado from the menu: once in sight it is an emergency; fire and police units are taken
//     then (SIMDSTR.DLL 0x10008126, 0x10008143), Go To Disaster has it; when it has gone the units
//     go home.
//  3. A fire: the fires are one emergency, at the first that burns.
//  4. The warning siren with nothing on: the clock is held, for the game's longest hold, then
//     let go with the adviser's headline (Sc3StringsAdvisorTicker 0xed); the third false alarm in
//     a row is not heeded: no hold, and one of the ticker's three headlines (0x263 to 0x265) when
//     a hold is next let go; a siren for a real emergency starts the count again.
//  5. The siren while the clock is held already for an emergency is heeded; the hold goes on.
// usage: node checks/checkemergency.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
let fails = 0;
const check = checker('columns', () => fails++);
const open = (name) => {
  const city = new City(new Uint8Array(fs.readFileSync(path.join(root, 'Cities', name))));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  sim.survey();
  return { city, editor, sim };
};
// one tick of the disasters as the pages run it (app/disasters.js): what the siren's end said
const tick = (sim) => {
  const held = sim.clockHeld();
  sim.riotTick();
  sim.fireTick();
  sim.tornadoTick();
  sim.whirlTick();
  sim.quakeTick();
  sim.locustTick();
  sim.toxicTick();
  sim.ufoTick();
  sim.junkTick();
  sim.stormClock();
  const over = sim.sirenClock();
  sim.unitsHome();
  return over || (held && !sim.clockHeld() ? sim.sirenWords() : null);
};
// a tile in the middle of the map
const middle = (sim) => [Math.floor(sim.N / 2), Math.floor(sim.N / 2)];

// ----- 1. nothing on -----
{
  const { sim } = open('Farmsville.sc3');
  const [x, y] = middle(sim);
  check(!sim.emergencyOn() && sim.emergencies().length === 0, 'no emergency in a city just opened');
  check(!sim.dispatch(x, y) && !sim.sendSquad(x, y), 'no unit is sent with no emergency on', [
    sim.crews,
    sim.squads,
  ]);
}

// ----- 2. a tornado -----
{
  const { sim } = open('Farmsville.sc3');
  const [x, y] = middle(sim);
  const tornado = sim.startTornado(false);
  check(!!tornado && !sim.emergencyOn(), 'a tornado from the menu is no emergency until in sight');
  tick(sim);
  check(tornado.shown && sim.emergencyOn(), 'in sight, it is an emergency', tornado);
  const points = sim.emergencies();
  check(
    points.length === 1 && points[0].x === tornado.x && points[0].y === tornado.y,
    'Go To Disaster has it, where it is',
    points,
  );
  check(sim.dispatch(x, y) && sim.crews.length === 1, 'a fire unit is taken while it is out');
  check(sim.sendSquad(x, y) && sim.squads.length === 1, 'a police unit is taken while it is out');
  let ticks = 0;
  while (sim.tornadoes.length && ticks++ < 5000) {
    tick(sim);
  }
  check(!sim.tornadoes.length && !sim.emergencyOn(), 'the tornado goes', ticks);
  check(!sim.crews.length && !sim.squads.length, 'and the units go home', [sim.crews, sim.squads]);
  check(!sim.clockHeld(), 'and the clock runs');
}

// ----- 3. a fire -----
{
  const { sim } = open('Farmsville.sc3');
  const fire = sim.startFire();
  check(!!fire && sim.emergencyOn(), 'a fire is an emergency at once');
  const points = sim.emergencies();
  check(
    points.length === 1 &&
      points[0].x === fire.x + (fire.w || 1) / 2 &&
      points[0].y === fire.y + (fire.d || 1) / 2,
    'Go To Disaster goes to the first that burns',
    points,
  );
}

// ----- 4. the siren with nothing on -----
{
  const { sim } = open('Farmsville.sc3');
  const most = sim.holdTicks();
  const first = sim.soundSiren();
  check(
    first.held && !first.real && sim.clockHeld(),
    'a false alarm holds the clock (the first)',
    first,
  );
  let said = null;
  let ticks = 0;
  while (sim.clockHeld() && ticks++ < most + 5) {
    said = tick(sim) || said;
  }
  check(ticks === most + 1 && !sim.clockHeld(), "it is let go after the game's longest hold", [
    ticks,
    most,
  ]);
  check(
    said && said[0] === 'advisor' && said[1] === 0xed,
    "with the adviser's headline on false alarms",
    said,
  );
  check(
    /Wolf/.test(assets.tickerText.advisor.get(0xed) || ''),
    "the adviser's headline is the game's",
    assets.tickerText.advisor.get(0xed),
  );
  const second = sim.soundSiren();
  check(second.held, 'the second false alarm in a row is still heeded', second);
  while (sim.clockHeld()) {
    tick(sim);
  }
  const third = sim.soundSiren();
  check(!third.held && !third.heeded && !sim.clockHeld(), 'the third is not heeded', third);
  // the ticker's headline comes as a hold is next let go
  sim.startFire();
  let next = null;
  for (let n = 0; n < 5000 && !next && (sim.fires.length || sim.clockHeld()); n++) {
    next = tick(sim);
  }
  if (!next && sim.clockHeld()) {
    sim.alarm = null;
  }
  check(
    next && next[0] === 'base' && next[1] >= 0x263 && next[1] <= 0x265,
    "as a hold is next let go, one of the ticker's three on the siren",
    next,
  );
  check(
    /Siren|Alarm/i.test(assets.tickerText.base.get(0x264) || ''),
    "the ticker's headlines are the game's",
    assets.tickerText.base.get(0x264),
  );
  // a real emergency: not heeded straight after the third, but the count starts again
  sim.fires.length = 0;
  sim.alarm = null;
  sim.startTornado(false);
  tick(sim);
  sim.alarm = null;
  const real = sim.soundSiren();
  check(
    real.real && !real.held && sim.falseAlarms === 0,
    'a real one straight after is not heeded, and starts the count again',
    real,
  );
  while (sim.tornadoes.length) {
    tick(sim);
  }
  sim.alarm = null;
  const fresh = sim.soundSiren();
  check(fresh.held && sim.falseAlarms === 1, 'the next false alarm is heeded again', fresh);
}

// ----- 5. the siren while the clock is held -----
{
  const { sim } = open('Farmsville.sc3');
  sim.startFire();
  const alarm = sim.alarm;
  const heard = sim.soundSiren();
  check(
    !heard.held && heard.heeded && heard.real && sim.alarm === alarm && !sim.falseAlarms,
    'with the clock held already, the siren is heeded and the hold goes on',
    heard,
  );
}

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
