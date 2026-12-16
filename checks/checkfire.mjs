// Exercises fire (disasters/fire.js) without a browser.
//  1. The settings: the fire's own figures are the settings files' (SimTune.INI and the rest), as
//     docs/systems/FIRE-NOTES.md quotes them.
//  2. The game's files.  Every city and scenario keeps the game's own flammability map.  What the
//     rule here gives for a building is the number the game saved for it, in 99 of 100 buildings
//     of at least 20 of the files; the files that do not fit are named in the notes.  Trees fit
//     in 9 of 10 tiles over all: the biggest trees have two pictures with a figure each, the game
//     tosses a coin between them, and the map holds the one or the other (checktrees.mjs).
//  3. A fire nobody fights.  In Farmsville, away from its one fire station, a building set alight
//     burns down in three steps, lights its neighbours, and the fire goes through the block: no
//     more than the game's number of fires spread at a time.  What burnt down keeps its record,
//     has the game's "Fire Damaged" state in it and is drawn as ashes; people are lost.  The game
//     holds the clock from the first fire and lets it go after its eight minutes.  Saved and read
//     again, the ashes are ashes.
//  4. The fire stations.  In Madrid, under the stations' cover, most fires go out with nothing
//     burnt.  With the fire department on half pay the cover is weaker, and on strike weaker
//     still, and more burns.
//  5. Fire units.  There is one for every station and one more.  A unit sent to a fire outside
//     all cover puts most fires out; with all of them out the one sent first moves; they go home
//     when the last fire is out, and none is sent while nothing burns.
//  6. Ordinances and water.  Mandatory smoke detectors take 25 in 100 off a building's
//     flammability and the leaf burning ban 10; without water it is a quarter higher.
//  7. Fires by themselves.  With disasters on the first comes after 48 to 240 months; with them
//     off none comes.  About 15 in 100 start in trees.
//  8. The windows and the tools.  The Query window calls ashes "(Destroyed)" and gives what
//     clearing them costs, which is what the bulldozer charges; a fire station's window gives the
//     game's fires and calls, worked out from how readily the land round it burns (police.js).
//     Bulldozing what burns puts the fire out.
//  9. The picture.  A flame is drawn for each fire, and a post for each unit sent out.
// usage: node checks/checkfire.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City, FLORA_TYPE, floraId } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import { queryAt } from '../src/query/query.js';
import { Scene } from '../src/render/scene.js';
import { BURNT, FIRE_TICK } from '../src/disasters/fire.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const start = (f, opts = {}) => {
  const city = open(f);
  const editor = new Editor(city, assets);
  return { city, editor, sim: new Sim(city, editor, { invented: true, seed: 7, ...opts }) };
};
const pick = (word) => files.find((p) => path.basename(p).startsWith(word));
const isAsh = (id) => (id >= 9003 && id <= 9007) || id === 9040;
// Ticks the fires until none burns.  Returns what the ticks reported, added up.
const burnOut = (sim, most = 20000) => {
  const sum = { ticks: 0, lit: 0, out: 0, burnt: 0, most: 0, lost: null };
  while (sim.fires.length) {
    must(sum.ticks++ < most, 'the fire did not end in ' + most + ' ticks');
    sum.most = Math.max(sum.most, sim.fires.length);
    const result = sim.fireTick();
    sum.lit += result.lit;
    sum.out += result.out;
    sum.burnt += result.burnt;
    sum.lost = result.lost;
  }
  return sum;
};
// Homes, shops and factories that stand and can burn, with the fire protection of their tile.
const lots = (sim, city) =>
  city.buildings
    .filter((b) => b.fam >= 3000 && b.fam < 9000 && (b.st & 255) === 1)
    .map((b) => ({ b, cover: sim.protection(b.x, b.y), burns: sim.flammability(b) }))
    .filter((e) => e.burns >= 60);

// ----- 1. the settings -----
{
  const { sim } = start(pick('Farmsville'));
  const set = sim.fireSettings;
  must(set.ok, 'the fire settings were not found in SimTune.INI');
  must(set.wait.join() === '48,240', 'months between fires: ' + set.wait);
  must(set.step.join() === '10,40', 'ticks between steps: ' + set.step);
  must(set.catches === 1 && set.jumps === 100, 'catches ' + set.catches + ' jumps ' + set.jumps);
  must(JSON.stringify(set.spread) === '[[0,20],[5,50],[15,95]]', 'spread ' + set.spread);
  must(set.inTrees === 15 && set.most === 20, 'in trees ' + set.inTrees + ' most ' + set.most);
  must(set.unit.radius === 4 && set.unit.effect === 225, 'a unit: ' + JSON.stringify(set.unit));
  must(set.leaves === 10 && set.detectors === 25 && set.dry === 25, 'flammability effects');
  must(set.hold === 8, 'the clock is held for ' + set.hold);
  must(!sim.disasters && !sim.fires.length && !sim.clockHeld(), 'a city opens with a fire');
  console.log('1. settings: ok');
}

// ----- 2. the game's files -----
{
  let fit = 0;
  let withMap = 0;
  let trees = 0;
  let treesRight = 0;
  const poor = [];
  for (const f of files) {
    const { city, editor, sim } = start(f);
    const N = city.N;
    const g = city.marks.indexOf(city.gridMark);
    const at = city.marks[g + 23];
    const end = g + 24 < city.marks.length ? city.marks[g + 24] : city.raw.length;
    if (at === undefined || end - at - 8 < N * N) {
      continue;
    }
    const saved = (x, y) => city.raw[at + 8 + (N - 1 - x) * N + y];
    let right = 0;
    for (const building of city.buildings) {
      if (saved(building.x, building.y) === sim.flammability(building)) {
        right++;
      }
    }
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!editor.buildingIndex[y * N + x] && city.floraAt(x, y)) {
          trees++;
          const code = city.floraAt(x, y);
          const either = [false, true].map((second) => {
            const own = assets.occupant(FLORA_TYPE, floraId(code, second)).get(0x6e);
            return sim.flammable(own ? own[0] : 0, x, y);
          });
          if (either.includes(saved(x, y))) {
            treesRight++;
          }
        }
      }
    }
    if (city.buildings.length < 100) {
      continue;
    }
    withMap++;
    const share = right / city.buildings.length;
    if (share >= 0.99) {
      fit++;
    } else {
      poor.push(path.basename(f) + ' ' + Math.round(share * 100) + '%');
    }
  }
  must(withMap >= 20, 'only ' + withMap + ' files keep a flammability map');
  must(fit >= 20, 'buildings fit their saved flammability in only ' + fit + ' files: ' + poor);
  must(treesRight / trees >= 0.9, 'trees fit in ' + treesRight + ' of ' + trees + ' tiles');
  console.log(
    '2. saved maps: buildings fit in ' +
      fit +
      ' of ' +
      withMap +
      ' files (not in ' +
      poor.join(', ') +
      '); trees in ' +
      Math.round((100 * treesRight) / trees) +
      '% of tiles',
  );
}

// ----- 3. a fire nobody fights -----
{
  const { city, editor, sim } = start(pick('Farmsville'));
  const { b: building } = lots(sim, city).find((e) => e.cover === 0 && (e.b.w || 1) >= 2);
  const people = sim.stats.pop;
  const fire = sim.ignite(building.x, building.y);
  must(fire && fire.size === 0 && sim.fires.length === 1, 'the building did not catch fire');
  must(!sim.ignite(building.x, building.y), 'a building caught fire twice');
  must(sim.clockHeld(), 'the first fire does not hold the clock');
  // its own three steps
  let ticks = 0;
  while (sim.fireOf.has(building)) {
    must(ticks++ < 200, 'the first building still burns after 200 ticks');
    sim.fireTick();
  }
  must(fire.steps === 3, 'it burnt down in ' + fire.steps + ' steps');
  must((building.st & 255) === BURNT, 'what burnt down has state ' + (building.st & 255));
  must(isAsh(assets.shownAs(building)), 'ashes are drawn as ' + assets.shownAs(building));
  must(sim.fires.length > 0, 'the fire lit nothing beside it');
  // the whole of it: the clock is let go after the game's eight minutes
  const holdTicks = (sim.fireSettings.hold * 60) / FIRE_TICK;
  let most = 0;
  let heldLate = false;
  let heldOn = true;
  while (sim.fires.length) {
    must(ticks++ < 20000, 'the fire did not end');
    most = Math.max(most, sim.fires.length);
    sim.fireTick();
    if (sim.fires.length && ticks < holdTicks - 5) {
      heldOn = heldOn && sim.clockHeld();
    }
    if (sim.fires.length && ticks > holdTicks + 5) {
      heldLate = heldLate || sim.clockHeld();
    }
  }
  must(ticks > holdTicks + 5, 'the fire was over in ' + ticks + ' ticks: nothing to hold');
  must(heldOn, 'the clock was let go before the eight minutes were up');
  must(!heldLate && !sim.clockHeld(), 'the clock is held for longer than eight minutes');
  must(most <= 45, most + ' fires burnt at once');
  const ashes = city.buildings.filter((b) => (b.st & 255) === BURNT);
  must(sim.burntDown.buildings === ashes.length && ashes.length > 5, 'ashes: ' + ashes.length);
  sim.survey();
  must(sim.stats.pop < people, 'nobody was lost: ' + people + ' then ' + sim.stats.pop);
  must(!editor.undoStack.length, 'a fire can be undone');
  // saved and read again
  const again = new City(city.toFile());
  const kept = again.buildings.filter((b) => (b.st & 255) === BURNT);
  must(kept.length === ashes.length, 'saved: ' + kept.length + ' of ' + ashes.length + ' ashes');
  must(again.buildings.length === city.buildings.length, 'saved: buildings lost');
  console.log(
    '3. no cover: ' +
      ashes.length +
      ' buildings and ' +
      sim.burntDown.trees +
      ' tiles of trees burnt in ' +
      ticks +
      ' ticks, at most ' +
      most +
      ' fires at once; population ' +
      people +
      ' then ' +
      sim.stats.pop,
  );
}

// ----- 4. the fire stations -----
{
  // One fire after another in buildings under full cover, each burnt out before the next.
  const trial = (prepare) => {
    const { city, sim } = start(pick('Madrid'));
    const covered = lots(sim, city).filter((e) => e.cover >= 199);
    must(covered.length > 2000, 'only ' + covered.length + ' buildings under full cover');
    prepare(sim);
    // what protects those buildings now, on average
    const cover = Math.round(
      covered.reduce((sum, e) => sum + sim.protection(e.b.x, e.b.y), 0) / covered.length,
    );
    let nothing = 0;
    let fires = 0;
    for (let i = 0; i < covered.length && fires < 300; i += 7) {
      const before = sim.burntDown.buildings + sim.burntDown.trees;
      if (!sim.ignite(covered[i].b.x, covered[i].b.y)) {
        continue;
      }
      fires++;
      burnOut(sim);
      if (sim.burntDown.buildings + sim.burntDown.trees === before) {
        nothing++;
      }
    }
    return { cover, fires, saved: nothing / fires, burnt: sim.burntDown.buildings };
  };
  const full = trial(() => {});
  const half = trial((sim) => sim.setFunding('fire', 50));
  const strike = trial((sim) => {
    sim.strikes.fire = 0;
    sim.svc = null;
  });
  must(full.cover >= 199, 'full cover is ' + full.cover);
  must(full.saved > 0.7, 'under cover only ' + full.saved + ' of fires burn nothing');
  must(half.cover < full.cover && half.cover > 0, 'cover on half pay: ' + half.cover);
  must(strike.cover < half.cover, 'cover on strike: ' + strike.cover);
  must(half.saved < full.saved && half.burnt > full.burnt, 'half pay burns no more');
  must(strike.saved < half.saved && strike.burnt > half.burnt, 'a strike burns no more');
  const line = (t) => 'cover ' + t.cover + ', ' + t.burnt + ' burnt in ' + t.fires + ' fires';
  console.log(
    '4. stations: ' + line(full) + '; half pay: ' + line(half) + '; strike: ' + line(strike),
  );
}

// ----- 5. fire units -----
{
  const { city, sim } = start(pick('Farmsville'));
  const open = lots(sim, city).filter((e) => e.cover === 0);
  must(sim.unitsToSend() === 2, 'Farmsville has ' + sim.unitsToSend() + ' units');
  must(!sim.dispatch(10, 10) && !sim.crews.length, 'a unit went out with nothing burning');
  let nothing = 0;
  let fires = 0;
  for (let i = 0; i < open.length && fires < 150; i += 5) {
    const { b } = open[i];
    const before = sim.burntDown.buildings + sim.burntDown.trees;
    if (!sim.ignite(b.x, b.y)) {
      continue;
    }
    fires++;
    const far = sim.protection(b.x + 6, b.y);
    must(sim.dispatch(b.x + 1, b.y), 'no unit went');
    must(sim.protection(b.x, b.y) === 225, 'beside a unit: ' + sim.protection(b.x, b.y));
    must(sim.protection(b.x + 6, b.y) === far, 'a unit reaches 5 tiles');
    if (fires === 1) {
      sim.dispatch(b.x + 20, b.y);
      sim.dispatch(b.x, b.y + 1);
      must(sim.crews.length === 2, sim.crews.length + ' units out of 2');
      must(sim.crews[0][0] === b.x + 20 && sim.crews[1][1] === b.y + 1, 'the wrong unit moved');
    }
    burnOut(sim);
    must(!sim.crews.length, 'the units stayed out after the fire');
    if (sim.burntDown.buildings + sim.burntDown.trees === before) {
      nothing++;
    }
  }
  must(nothing / fires > 0.8, 'a unit saved only ' + nothing + ' of ' + fires);
  console.log('5. units: ' + nothing + ' of ' + fires + ' fires put out with nothing burnt');
}

// ----- 6. ordinances and water -----
{
  const { city, sim } = start(pick('Farmsville'));
  const N = city.N;
  const own = (b) => assets.occupant(0x57e, b.id).get(0x6e)[0];
  const wet = city.buildings.find(
    (b) => (b.st & 255) === 1 && b.fam >= 3000 && b.fam < 9000 && sim.watered[b.y * N + b.x] === 1,
  );
  const dry = city.buildings.find(
    (b) => (b.st & 255) === 1 && b.fam >= 3000 && b.fam < 9000 && sim.watered[b.y * N + b.x] !== 1,
  );
  must(wet && dry, 'Farmsville has no building with water, or none without');
  const less = (v, pct) => v - Math.trunc((v * pct) / 100);
  must(sim.flammability(wet) === own(wet), 'with water: ' + sim.flammability(wet));
  must(sim.flammability(dry) === Math.min(255, less(own(dry), -25)), 'without water');
  for (const key of ['detectors', 'leaves']) {
    sim.laws.get(key).offered = true;
  }
  must(sim.setOrdinance('detectors', true), 'smoke detectors could not be passed');
  must(sim.flammability(wet) === less(own(wet), 25), 'smoke detectors: ' + sim.flammability(wet));
  must(sim.flammability(dry) === own(dry), 'smoke detectors and no water');
  must(sim.setOrdinance('leaves', true), 'the leaf burning ban could not be passed');
  must(sim.flammability(wet) === less(own(wet), 35), 'both: ' + sim.flammability(wet));
  must(sim.setOrdinance('detectors', false), 'smoke detectors could not be repealed');
  must(sim.flammability(wet) === less(own(wet), 10), 'leaf burning: ' + sim.flammability(wet));
  console.log('6. ordinances and water: ok');
}

// ----- 7. fires by themselves -----
{
  const quiet = start(pick('Farmsville')).sim;
  for (let month = 1; month <= 300; month++) {
    must(!quiet.fireMonth(), 'a fire started with disasters off');
  }
  const { sim } = start(pick('Farmsville'), { disasters: true });
  let first = 0;
  for (let month = 1; month <= 240 && !first; month++) {
    if (sim.fireMonth()) {
      first = month;
    }
  }
  must(first >= 48 && first <= 240, 'the first fire came in month ' + first);
  must(sim.fires.length === 1 && sim.clockHeld(), 'the fire that started is not burning');
  // where they start
  let inTrees = 0;
  const starts = 400;
  for (let i = 0; i < starts; i++) {
    sim.fires.length = 0;
    sim.fireOf.clear();
    const fire = sim.startFire();
    must(fire, 'no fire started');
    if (fire.tree) {
      inTrees++;
    }
  }
  must(inTrees > starts * 0.08 && inTrees < starts * 0.25, inTrees + ' of ' + starts + ' in trees');
  console.log(
    '7. by themselves: first after ' + first + ' months; ' + inTrees + ' of 400 in trees',
  );
}

// ----- 8. the windows and the tools -----
{
  const { city, editor, sim } = start(pick('Farmsville'));
  const station = city.buildings.find((b) => b.fam === 13002);
  const figures = sim.services().stations.get(station);
  must(figures, 'Farmsville has no fire station at work');
  const row = (answer, id) => answer.rows.find((r) => r.id === id);
  // the station's fires and calls are the game's figures from how readily the land round it
  // burns (police.js fireFigures), not a count of fires: they are there before any fire
  const before = row(queryAt(sim, station.x, station.y), 0x9c);
  const calls = row(queryAt(sim, station.x, station.y), 0x9e);
  const told = sim.fireFigures(station);
  must(
    before &&
      !before.gap &&
      told.fires > 0 &&
      new RegExp('^' + told.fires + '\\b').test(before.value) &&
      calls &&
      !calls.gap &&
      told.calls >= told.fires &&
      told.calls <= told.fires * 1.5,
    "the station's fires and calls: " + JSON.stringify(told) + ' ' + before.value,
  );
  // a fire in the station's reach, with no unit sent: fought by the station alone
  const near = lots(sim, city).filter((e) => e.cover > 0);
  must(near.length > 0, 'nothing stands in the station’s reach');
  sim.ignite(near[0].b.x, near[0].b.y);
  // the bulldozer puts a fire out
  const burning = near[0].b;
  if (sim.fireOf.has(burning)) {
    must(editor.bulldoze([[burning.x, burning.y]]) > 0, 'what burns cannot be cleared');
    const result = sim.fireTick();
    must(result.out === 1 && result.over && !sim.fires.length, 'the fire outlived its building');
  }
  // ashes
  const { b: lost } = lots(sim, city).find((e) => e.cover === 0 && (e.b.w || 1) === 2);
  const fire = sim.ignite(lost.x, lost.y);
  while (sim.fireOf.has(lost)) {
    sim.fireTick();
  }
  must(fire.steps === 3 && (lost.st & 255) === BURNT, 'the building did not burn down');
  sim.fires.length = 0;
  sim.fireOf.clear();
  const answer = queryAt(sim, lost.x, lost.y);
  must(answer.status === assets.queryText.get(0xc7).trim(), 'ashes are called ' + answer.status);
  must(row(answer, 0x31) && row(answer, 0x31).value === '$20', 'clearing 2 x 2 costs $20');
  must(editor.bulldozeCost([[lost.x, lost.y]]) === 20, 'the bulldozer charges another price');
  const count = city.buildings.length;
  must(editor.bulldoze([[lost.x, lost.y]]) > 0, 'ashes cannot be cleared');
  must(city.buildings.length === count - 1 && !sim.burnable(lost.x, lost.y), 'ashes stayed');
  console.log('8. windows and tools: ok');
}

// ----- 9. the picture -----
{
  const { city, editor, sim } = start(pick('Farmsville'));
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const { b } = lots(sim, city).find((e) => e.cover === 0);
  for (const zoom of [0, 2, 4]) {
    const scene = new Scene(city, assets, zoom, 1, {});
    const before = motion.movers(scene, 0, 0, scene.width, scene.height).length;
    sim.ignite(b.x, b.y);
    sim.dispatch(b.x + 2, b.y);
    const list = motion.movers(scene, 0, 0, scene.width, scene.height);
    must(list.length === before + 2, 'zoom ' + zoom + ': ' + (list.length - before) + ' added');
    const flame = list.find((m) => m.skip === b);
    must(flame && flame.sprite.alpha && flame.sprite.w === 8 << zoom, 'no flame at zoom ' + zoom);
    must(
      list.some((m) => m.sprite === motion.crewMark(zoom)),
      'no post at zoom ' + zoom,
    );
    sim.fires.length = 0;
    sim.fireOf.clear();
    sim.crews.length = 0;
  }
  // a bigger fire has a bigger flame
  const solid = (sprite) => sprite.px.reduce((n, p) => n + (p >>> 24 ? 1 : 0), 0);
  must(
    solid(motion.flame(3, 1, 0)) < solid(motion.flame(3, 2, 0)) &&
      solid(motion.flame(3, 2, 0)) < solid(motion.flame(3, 3, 0)),
    'the flames do not grow with the fire',
  );
  console.log('9. picture: ok');
}
console.log('checkfire: all ok');
