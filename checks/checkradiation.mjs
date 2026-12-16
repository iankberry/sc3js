// Exercises power plants that are run too hard and the radiation of a meltdown
// (sim/utilities/radiation.js) without a browser (docs/systems/RADIATION-NOTES.md).
//  1. The settings: MinOverworkMonths and MaxOverworkMonths are SC3PowerLayer.ini's 18 and 30, and
//     the aura's RadiationFactor is SC3Aura.ini's -100.
//  2. The saved cities.  Only A Better Betterfeld has radiation: 1,494 squares, none under a
//     building.  They are five meltdowns by the game's rule: every one of those squares is within
//     20 tiles of one of five tiles, and every square the rule always fills round them is there.
//  3. The spread.  Every tile within 10 tiles of the plant's corner, none beyond 20, nearly all of
//     the ring between; the map's edge cuts it off.  It is saved with the city.
//  4. Overwork.  A plant counts the months it is given more than it makes and starts again in a
//     month it is not; none breaks down before its 20th month of it, every one has by its 31st.
//     A city that buys power from a neighbour does not overwork its plants.
//  5. Breaking down.  A nuclear plant melts down (rubble, and radiation round its corner); any
//     other plant explodes (rubble, no radiation).  What is left makes no power.  The count of
//     months is saved in the plant's own record.
//  6. Growth.  A building in use on radioactive land is abandoned at its turn and never lived in
//     again; nothing is begun on radioactive land.
//  7. Ports.  No airport grows on radioactive land.
//  8. The aura counts -100 on every tile of a building in use on radioactive land.
//  9. The signs.  The city view puts the game's sign on every radioactive square, in the picture
//     for its zoom and its turn, and nowhere else.
// 10. Blowing up.  A plant that breaks down is kept for the city view, which draws the game's
//     explosion (thirteen drawings, each until its time, gone after 3 s) or, for a nuclear plant,
//     the mushroom cloud (nine drawings 0.2 s apart).  The sound: the game sends it for tile 0, 0,
//     so one of the six small blasts; a coal plant's own is a big one, a nuclear plant's the
//     nuclear blast.
//     The pieces it throws (motion/blast-pieces.js): none before 0.2 s, three after, gone 20 s
//     after they come to rest; one flown by hand rises about 17 steps, bounces and lies still
//     within 10 s; one that falls into a building two steps tall stops moving along the ground
//     where it first is below the top and falls on at a fifth of its speed; the tops of what
//     stands on a tile; a shadow only while fewer than 60 pieces are about; into water they go;
//     none with Other Animations off; a meltdown's twelve on a ring half a tile round the corner,
//     flying out at 1.5 to 1.9 units a millisecond.
// 11. The end of a plant's life.  Madrid's plant at 7, 43 (929 months of life, 922 old) is left
//     as rubble the month it is 930 months old, with no explosion and no radiation; its neighbour
//     with more life left stays; one marked defunct lives on.  The rubble is saved.
// usage: node checks/checkradiation.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import { RADIATION_SIGN } from '../src/motion/rules.js';
import { Scene } from '../src/render/scene.js';
import { blastSound as blastOf } from '../src/sound/blasts.js';
import { WRECKED } from '../src/disasters/fire.js';
import { AIRPORT, AIR_ZONE, SEAPORT } from '../src/sim/transport/ports.js';
import { NUCLEAR, OVERWORK_KEY, RADIATION_BIT } from '../src/sim/utilities/radiation.js';
import { ABANDONED, OCCUPIED, kindOfFam } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const open = (bytes, opts = {}) => {
  const city = new City(bytes);
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7, ...opts });
  return { city, editor, sim };
};
const fileOf = (word) => files.find((p) => path.basename(p).startsWith(word));
const start = (word) => open(new Uint8Array(fs.readFileSync(fileOf(word))));
const squaresOf = (city) => {
  const out = new Set();
  const half = city.N >> 1;
  for (let sx = 0; sx < half; sx++) {
    for (let sy = 0; sy < half; sy++) {
      if (city.pollutionWord(sx, sy) & RADIATION_BIT) {
        out.add(sx * half + sy);
      }
    }
  }
  return out;
};
// The squares round tile (x0, y0) the game's rule reaches: for each, whether it always fills it
// (a tile within 10) and how many of its tiles are in reach.
const reachOf = (N, x0, y0) => {
  const half = N >> 1;
  const out = new Map();
  for (let x = Math.max(0, x0 - 20); x <= Math.min(N - 1, x0 + 20); x++) {
    for (let y = Math.max(0, y0 - 20); y <= Math.min(N - 1, y0 + 20); y++) {
      const d = Math.round(Math.hypot(x - x0, y - y0));
      if (d > 20) {
        continue;
      }
      const k = (x >> 1) * half + (y >> 1);
      const e = out.get(k) || { sure: false, tiles: 0 };
      e.tiles++;
      e.sure = e.sure || d <= 10;
      out.set(k, e);
    }
  }
  return out;
};
// the power plants in use (SC3PowerLayer.ini [PowerPlantCapacities])
const PLANTS = new Set([12111, 12112, 12113, 12114, 12115, 12116, 12117, 12118, 12853]);
const plants = (city) =>
  city.buildings.filter((b) => (b.st & 255) === OCCUPIED && PLANTS.has(b.fam));
const report = {};

// ----- 1. the settings -----
{
  const { sim } = start('Farmsville');
  must(sim.plantSettings.least === 18, 'MinOverworkMonths ' + sim.plantSettings.least);
  must(sim.plantSettings.most === 30, 'MaxOverworkMonths ' + sim.plantSettings.most);
  must(sim.auraSettings.radiation === -100, 'RadiationFactor ' + sim.auraSettings.radiation);
  console.log('1. settings: ok');
}

// ----- 2. the saved cities -----
{
  let others = 0;
  for (const f of files) {
    const city = new City(new Uint8Array(fs.readFileSync(f)));
    if (!/Betterfeld/.test(f)) {
      others += squaresOf(city).size;
    }
  }
  must(others === 0, others + ' radioactive squares outside A Better Betterfeld');
  const { city, editor, sim } = start('A Better Betterfeld');
  const N = city.N;
  const half = N >> 1;
  const saved = squaresOf(city);
  must(saved.size === 1494, saved.size + ' radioactive squares in A Better Betterfeld');
  // what the simulation reads is the saved bit
  for (const k of saved) {
    const sx = Math.floor(k / half);
    must(sim.radioactive(sx * 2 + 1, (k % half) * 2), 'a saved square is not radioactive');
  }
  // nothing stands on it
  for (const k of saved) {
    const sx = Math.floor(k / half);
    const sy = k % half;
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const index = editor.buildingIndex[(sy * 2 + j) * N + sx * 2 + i];
      must(!index, 'a building stands on radioactive land');
    }
  }
  // five meltdowns, found by fitting the rule (the corner of each plant that melted down)
  const centres = [
    [162, 164],
    [11, 145],
    [41, 159],
    [162, 38],
    [166, 11],
  ];
  const reached = new Map();
  for (const [x, y] of centres) {
    for (const [k, e] of reachOf(N, x, y)) {
      const was = reached.get(k);
      reached.set(k, {
        sure: e.sure || (was && was.sure),
        tiles: e.tiles + (was ? was.tiles : 0),
      });
    }
  }
  let beyond = 0;
  for (const k of saved) {
    if (!reached.has(k)) {
      beyond++;
    }
  }
  let sureMissing = 0;
  let ring = 0;
  let ringSet = 0;
  for (const [k, e] of reached) {
    if (e.sure && !saved.has(k)) {
      sureMissing++;
    }
    if (!e.sure) {
      ring++;
      ringSet += saved.has(k) ? 1 : 0;
      // a square of three or four tiles in the ring is missed only 1 time in 1,000 or 10,000
      must(saved.has(k) || e.tiles <= 2, 'a ring square of ' + e.tiles + ' tiles is missing');
    }
  }
  must(beyond === 0, beyond + ' radioactive squares out of reach of the five meltdowns');
  must(sureMissing === 0, sureMissing + ' squares within 10 tiles are not radioactive');
  report.betterfeld = { squares: saved.size, meltdowns: centres.length, ring, ringSet };
  console.log('2. the saved cities:', JSON.stringify(report.betterfeld));
}

// ----- 3. the spread -----
{
  const { city, sim } = start('Farmsville');
  const N = city.N;
  must(squaresOf(city).size === 0, 'Farmsville is radioactive');
  const x0 = 100;
  const y0 = 90;
  const made = sim.irradiate(x0, y0);
  const got = squaresOf(city);
  must(made === got.size, 'irradiate counted ' + made + ' of ' + got.size);
  const reach = reachOf(N, x0, y0);
  let ring = 0;
  let ringSet = 0;
  for (const [k, e] of reach) {
    if (e.sure) {
      must(got.has(k), 'a square within 10 tiles is not radioactive');
    } else {
      ring++;
      ringSet += got.has(k) ? 1 : 0;
    }
  }
  for (const k of got) {
    must(reach.has(k), 'radiation beyond 20 tiles');
  }
  must(ringSet >= ring * 0.9, 'only ' + ringSet + ' of ' + ring + ' ring squares');
  must(sim.radioactive(x0, y0) && !sim.radioactive(x0 + 24, y0), 'radioactive() at the edges');
  // the map's edge
  const edge = sim.irradiate(0, 0);
  must(edge > 0 && edge < got.size / 2, 'the corner spread made ' + edge);
  // saved with the city
  const again = new City(city.toFile());
  must(squaresOf(again).size === got.size + edge, 'the radiation was not saved');
  report.spread = { squares: got.size, ring, ringSet, corner: edge };
  console.log('3. the spread:', JSON.stringify(report.spread));
}

// ----- 4. overwork -----
{
  const { city, sim } = start('Moscow');
  const nukes = plants(city).filter((b) => b.fam === NUCLEAR);
  must(nukes.length === 8, 'Moscow has ' + nukes.length + ' nuclear plants');
  must(!nukes.some((b) => sim.overworkedPlant(b)), 'Moscow overworks its plants: it buys power');
  // months of overwork: the count, and when each breaks down
  sim.overworkedPlant = () => true;
  const broke = new Map();
  for (let month = 1; month <= 40 && broke.size < nukes.length; month++) {
    for (const event of sim.plantsMonth()) {
      broke.set(event.building, month);
    }
    for (const b of nukes) {
      if (!broke.has(b)) {
        must(b.props.get(OVERWORK_KEY) === month, 'the count is not ' + month);
      }
    }
  }
  const months = [...broke.values()];
  must(broke.size === nukes.length, 'a plant did not break down');
  must(Math.min(...months) >= 20, 'a plant broke down in month ' + Math.min(...months));
  must(Math.max(...months) <= 31, 'a plant lasted to month ' + Math.max(...months));
  // a month within what it makes starts the count again
  {
    const other = start('Moscow');
    const b = plants(other.city).find((p) => p.fam === NUCLEAR);
    other.sim.overworkedPlant = () => true;
    for (let m = 0; m < 5; m++) {
      other.sim.plantsMonth();
    }
    must(b.props.get(OVERWORK_KEY) === 5, 'five months overworked');
    other.sim.overworkedPlant = () => false;
    other.sim.plantsMonth();
    must(b.props.get(OVERWORK_KEY) === 0, 'the count did not start again');
  }
  report.overwork = { first: Math.min(...months), last: Math.max(...months) };
  console.log('4. overwork:', JSON.stringify(report.overwork));
}

// ----- 5. breaking down -----
{
  // a meltdown
  const { city, sim } = start('Moscow');
  // the one furthest from the map's edges
  const edge = (b) => Math.min(b.x, b.y, city.N - 1 - b.x, city.N - 1 - b.y);
  const plant = plants(city)
    .filter((b) => b.fam === NUCLEAR)
    .sort((a, b) => edge(b) - edge(a))[0];
  const made = sim.stats.power.own;
  const event = sim.breakDown(plant);
  must(event.meltdown && (plant.st & 255) === WRECKED, 'the nuclear plant is not rubble');
  must(sim.radioactive(plant.x, plant.y), 'no radiation at the plant');
  must(sim.radioactive(plant.x + 10, plant.y) && sim.radioactive(plant.x, plant.y + 10), 'reach');
  const reach = reachOf(city.N, plant.x, plant.y);
  const sure = [...reach.values()].filter((e) => e.sure).length;
  must(
    sim.brokenDown.meltdowns === 1 &&
      sim.brokenDown.squares >= sure &&
      sim.brokenDown.squares <= reach.size,
    'the meltdown made ' + sim.brokenDown.squares + ' squares of ' + reach.size,
  );
  sim.survey();
  must(sim.stats.power.own < made, 'the rubble still makes power');
  // an explosion
  const farm = start('Farmsville');
  const coal = plants(farm.city)[0];
  must(coal && coal.fam === 12111, 'Farmsville has no coal plant');
  farm.sim.overworkedPlant = () => true;
  let blown = null;
  for (let m = 0; m < 40 && !blown; m++) {
    blown = farm.sim.plantsMonth().find((e) => e.building === coal) || null;
    if (m === 9) {
      // the count is in the plant's own record: saved and read back
      const again = new City(farm.city.toFile());
      const same = again.buildings.find((b) => b.x === coal.x && b.y === coal.y);
      must(same.props.get(OVERWORK_KEY) === 10, 'the count was not saved');
    }
  }
  must(blown && !blown.meltdown, 'the coal plant did not explode');
  must((coal.st & 255) === WRECKED, 'the coal plant is not rubble');
  must(squaresOf(farm.city).size === 0, 'an explosion left radiation');
  const saved = new City(farm.city.toFile());
  must(
    (saved.buildings.find((b) => b.x === coal.x && b.y === coal.y).st & 255) === WRECKED,
    'the rubble was not saved',
  );
  console.log('5. breaking down: ok');
}

// ----- 6. growth -----
{
  const { city, sim } = start('Farmsville');
  const N = city.N;
  const homes = city.buildings.filter(
    (b) => kindOfFam(b.fam) === 'r' && (b.st & 255) === OCCUPIED && (b.w || 1) === 1,
  );
  must(homes.length > 5, 'Farmsville has no homes');
  const home = homes[0];
  sim.irradiateTile(home.x, home.y);
  const out = { built: 0, started: 0, moved: 0, rebuilt: 0 };
  sim.zoneTile(home.x, home.y, out);
  must((home.st & 255) === ABANDONED || home.gone, 'a home on radioactive land is lived in');
  // never lived in again, with all the demand there is
  sim.valves.r.value = 2000;
  sim.filled.r = -2000;
  for (let i = 0; i < 20; i++) {
    sim.zoneTile(home.x, home.y, out);
  }
  must((home.st & 255) !== OCCUPIED, 'a home on radioactive land was lived in again');
  // nothing is begun on radioactive land: a lot on zoned empty land, wherever it is
  const dev = sim.developerOf(city.zoneAt(home.x, home.y));
  let tried = 0;
  for (let k = 0; k < N * N && tried < 40; k++) {
    const x = k % N;
    const y = (k - x) / N;
    if (!sim.developerOf(city.zoneAt(x, y)) || sim.buildingOn(k) || !sim.powered[k]) {
      continue;
    }
    sim.irradiateTile(x, y);
    const before = city.buildings.length;
    const cls = [...dev.records.keys()][0];
    must(!sim.developLot(dev, x, y, cls, 0, 2000, out), 'a lot begun on radioactive land');
    must(city.buildings.length === before, 'something was built on radioactive land');
    tried++;
  }
  must(tried > 0, 'no zoned empty land to try');
  console.log('6. growth: ok (' + tried + ' tiles)');
}

// ----- 7. ports -----
{
  const { city, sim } = start('Riverfront');
  const ports = () => city.buildings.filter((b) => b.fam === AIRPORT || b.fam === SEAPORT);
  must(!ports().length, 'Riverfront has a port already');
  sim.portList();
  for (const k of sim.portTiles) {
    const x = k % city.N;
    sim.irradiateTile(x, (k - x) / city.N);
  }
  sim.portList();
  sim.portMap();
  for (const k of sim.portTiles) {
    const x = k % city.N;
    sim.portCell(x, (k - x) / city.N, AIR_ZONE);
  }
  must(!ports().length, 'an airport grew on radioactive land');
  console.log('7. ports: ok');
}

// ----- 8. the aura -----
{
  const { city, sim } = start('Farmsville');
  const home = city.buildings.find((b) => kindOfFam(b.fam) === 'r' && (b.st & 255) === OCCUPIED);
  // the aura is a kept map worked a fiftieth a day (sim/growth/aura.js auraDay): a whole round here
  sim.auraGrid = null;
  sim.auraRound();
  const before = sim.auraAt(home.x, home.y);
  sim.irradiateTile(home.x, home.y);
  sim.auraGrid = null;
  sim.auraRound();
  const after = sim.auraAt(home.x, home.y);
  must(after < before, 'the aura did not fall: ' + before + ' to ' + after);
  console.log('8. aura: ' + before + ' to ' + after);
}

// ----- 9. the signs -----
{
  const { city, editor, sim } = start('A Better Betterfeld');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  must(motion.signs.length === 1494, motion.signs.length + ' signs');
  const sizes = [];
  for (let zoom = 0; zoom < 5; zoom++) {
    for (let rot = 0; rot < 4; rot++) {
      const sprite = motion.radiationSign(zoom, rot);
      must(sprite, 'no sign at zoom ' + zoom + ' turn ' + rot);
      must(
        sprite === assets.sprite((RADIATION_SIGN + zoom + 5 * rot) >>> 0, 0),
        'the wrong picture',
      );
      if (rot === 0) {
        sizes.push(sprite.w);
      }
    }
  }
  must(sizes.join() === '6,10,18,34,68', 'sign widths ' + sizes);
  for (const [zoom, rot] of [
    [4, 0],
    [2, 3],
  ]) {
    const scene = new Scene(city, assets, zoom, rot, {});
    const sign = motion.radiationSign(zoom, rot);
    const drawn = motion.movers(scene, -1e6, -1e6, 1e6, 1e6).filter((m) => m.sprite === sign);
    must(drawn.length === 1494, drawn.length + ' signs drawn at zoom ' + zoom);
    const under = new Scene(city, assets, zoom, rot, { underground: true });
    must(
      !motion.movers(under, -1e6, -1e6, 1e6, 1e6).some((m) => m.sprite === sign),
      'a sign under the ground',
    );
  }
  // none on a city without radiation; one more square, one more sign
  const farm = start('Farmsville');
  const fm = new Motion(farm.city, assets, farm.editor, farm.sim, { seed: 5 });
  must(fm.signs.length === 0, 'signs in Farmsville');
  farm.sim.irradiateTile(10, 11);
  fm.survey();
  must(
    fm.signs.length === 1 && fm.signs[0].x === 10 && fm.signs[0].y === 10,
    'the sign of a new square',
  );
  console.log('9. signs: ok');
}

// ----- 10. blowing up -----
{
  // an explosion: the game's thirteen drawings of size 3 at each zoom, each shown until its time
  const farm = start('Farmsville');
  const fm = new Motion(farm.city, assets, farm.editor, farm.sim, { seed: 5 });
  const coal = plants(farm.city)[0];
  farm.sim.breakDown(coal);
  must(
    farm.sim.blasts.length === 1 &&
      farm.sim.blasts[0].x === coal.x &&
      farm.sim.blasts[0].y === coal.y &&
      !farm.sim.blasts[0].meltdown,
    'the explosion is not kept',
  );
  const widths = [];
  for (let zoom = 0; zoom < 5; zoom++) {
    const first = fm.blast(zoom, 0);
    must(first && fm.blast(zoom, 12) && !fm.blast(zoom, 13), 'explosion drawings at ' + zoom);
    widths.push(first.w);
  }
  must(widths.join() === '19,32,54,90,150', 'explosion widths ' + widths);
  const at = (motion, sim, t) => {
    motion.time = t;
    const got = [];
    motion.placeBlasts(sim, 4, (sprite) => got.push(sprite));
    return got;
  };
  fm.time = 0;
  const drawings = [];
  for (let f = 0; f < 13; f++) {
    drawings.push(fm.blast(4, f));
  }
  const frames = [0, 0.05, 0.12, 0.2, 0.5, 2.95, 3.01].map((t) => {
    const got = at(fm, farm.sim, t).filter((s) => drawings.includes(s));
    return got.length ? drawings.indexOf(got[0]) : -1;
  });
  must(frames.join() === '0,1,2,3,4,12,-1', 'the explosion over time ' + frames);
  // a meltdown: the mushroom cloud, nine drawings 0.2 s apart
  const moscow = start('Moscow');
  const mm = new Motion(moscow.city, assets, moscow.editor, moscow.sim, { seed: 5 });
  const nuke = plants(moscow.city).find((b) => b.fam === NUCLEAR);
  moscow.sim.breakDown(nuke);
  must(moscow.sim.blasts[0].meltdown, 'the meltdown is not kept');
  const clouds = [];
  for (let zoom = 0; zoom < 5; zoom++) {
    must(mm.mushroom(zoom, 8) && !mm.mushroom(zoom, 9), 'mushroom drawings at ' + zoom);
    clouds.push(mm.mushroom(zoom, 0).w);
  }
  must(clouds.join() === '13,21,34,56,95', 'mushroom widths ' + clouds);
  mm.time = 0;
  const cloudDrawings = new Set();
  for (let f = 0; f < 9; f++) {
    cloudDrawings.add(mm.mushroom(4, f));
  }
  const shown = [0, 0.19, 0.21, 1.79, 1.81].map(
    (t) => at(mm, moscow.sim, t).find((s) => cloudDrawings.has(s)) || null,
  );
  must(
    shown[0] === mm.mushroom(4, 0) &&
      shown[1] === mm.mushroom(4, 0) &&
      shown[2] === mm.mushroom(4, 1) &&
      shown[3] === mm.mushroom(4, 8) &&
      shown[4] === null,
    'the mushroom cloud over time',
  );
  // the explosion's sound: the game sends it for tile 0, 0, where nothing stands, so one of the
  // small ones; a plant's own tile gives its own blast
  const blastSound = (sim, x, y, r) =>
    blastOf({
      assets: sim.editor.assets,
      building: sim.editor.inside(x, y) ? sim.editor.buildingAt(x, y) : null,
      ambience: 1024,
      onScreen: true,
      surface: true,
      slot: 0,
      random: (n) => Math.floor(r * n),
    }).number;
  const sounds = new Set();
  for (let i = 0; i < 12; i++) {
    sounds.add(blastSound(farm.sim, 0, 0, i / 12));
  }
  must([...sounds].sort().join() === '103,104,105,106,107,108', 'small blasts ' + [...sounds]);
  const big = moscow.city.buildings.find((b) => b.fam === NUCLEAR && (b.st & 255) === OCCUPIED);
  must(blastSound(moscow.sim, big.x, big.y, 0.5) === 76, 'a nuclear plant has the nuclear blast');
  const coalLeft = plants(farm.city)[0];
  must(
    [134, 135].includes(blastSound(farm.sim, coalLeft.x, coalLeft.y, 0.7)),
    'a coal plant has a big blast',
  );
  // the pieces it throws: none before 0.2 s, then three (half the detail level), each of the
  // game's eight kinds' strips of eight drawings with a shadow; flying up and out, bouncing, at
  // rest within a few tiles and gone 20 s after; none with Other Animations off
  for (let kind = 0; kind < 8; kind++) {
    for (let zoom = 0; zoom < 5; zoom++) {
      must(
        fm.blastPiece(zoom, kind, 7) && fm.blastPiece(zoom, kind, 0, true),
        `piece ${kind} at zoom ${zoom}`,
      );
    }
  }
  const pieceArt = new Set();
  for (let kind = 0; kind < 8; kind++) {
    for (let f = 0; f < 8; f++) {
      pieceArt.add(fm.blastPiece(4, kind, f));
    }
  }
  const pieceCount = (motion, sim, t) => at(motion, sim, t).filter((s) => pieceArt.has(s)).length;
  farm.sim.blasts.length = 0;
  farm.sim.blasts.push({ x: coal.x, y: coal.y, meltdown: false });
  fm.blastSeen = null;
  const counts = [];
  for (let t = 0; t <= 28; t += 0.02) {
    const n = pieceCount(fm, farm.sim, +t.toFixed(2));
    if ([0.1, 0.3, 5, 21, 27].some((m) => Math.abs(m - t) < 0.01)) {
      counts.push(n);
    }
  }
  const mark = fm.blastSeen.get(farm.sim.blasts[0]);
  must(
    counts.join() === '0,3,3,3,0' && mark.pieces.every((p) => p.gone),
    "an explosion's pieces over time: " + counts,
  );
  // flown by hand on flat ground: up about 14 steps for a start of 0.5 up, bouncing to rest
  const { explosionPieces, movePieces } = await import('../src/motion/blast-pieces.js');
  const one = explosionPieces(() => 0.5, 10, 10, 5);
  one.length = 1;
  let top = 0;
  let bounces = 0;
  let wasDown = false;
  let restAt = -1;
  for (let ms = 0; ms < 30000 && restAt < 0; ms += 10) {
    movePieces(one, 10, 64, () => ({ height: 5, wet: false }));
    top = Math.max(top, one[0].z / 256 - 5);
    const down = one[0].z <= 5 * 256 + 1;
    if (down && !wasDown) {
      bounces++;
    }
    wasDown = down;
    if (one[0].rest >= 0) {
      restAt = ms;
    }
  }
  const far = Math.hypot(one[0].x / 256 - 10, one[0].y / 256 - 10);
  must(
    top > 16 && top < 18.5 && bounces >= 2 && restAt > 3000 && restAt < 10000 && far < 0.2,
    `a piece's flight: ${top.toFixed(1)} steps up, ${bounces} bounces, still at ${restAt} ms, ${far.toFixed(2)} tiles out`,
  );
  // over a building two steps tall it stops moving along the ground the first time it is below
  // the top, falls on through at a fifth of its speed, and comes down there, short of where it
  // comes down on open ground
  const flight = (roof) => {
    const p = explosionPieces(() => 0.8, 10, 10, 5).slice(0, 1);
    let hitAt = null;
    for (let ms = 0; ms < 30000 && p[0].rest < 0; ms += 10) {
      const before = p[0].vz;
      const was = p[0].onRoof;
      movePieces(p, 10, 64, () => ({ height: 5, wet: false }), roof);
      if (p[0].onRoof && !was) {
        hitAt = { x: p[0].x, y: p[0].y, z: p[0].z, slowed: p[0].vz / (before - 0.0003 * 10) };
      }
    }
    return { p: p[0], hitAt };
  };
  const open1 = flight(null);
  const roofed = flight(() => 7 * 256);
  const hit = roofed.hitAt;
  must(
    hit &&
      hit.z < 7 * 256 &&
      hit.z > 6 * 256 &&
      Math.abs(hit.slowed - 0.2) < 1e-6 &&
      roofed.p.x === hit.x &&
      roofed.p.y === hit.y &&
      roofed.p.z === 5 * 256 &&
      roofed.p.x < open1.p.x - 64,
    'a piece into a building: ' + JSON.stringify(hit) + ' ' + roofed.p.x + ' ' + open1.p.x,
  );
  // the top of what stands on a tile: a building's and a road's, their height on what they stand
  // on; nothing on open ground
  const tall = farm.city.buildings.find((b) => {
    const size = assets.occupant(0x57e, b.id).get(0x66);
    return size && size[1] > 2 && b.w === 1;
  });
  const road = farm.city.nets[0].find((n) => farm.editor.pieceAt(n.x, n.y) === n);
  let bare = null;
  for (let i = 0; i < farm.city.N * farm.city.N && !bare; i++) {
    const x = i % farm.city.N;
    const y = Math.floor(i / farm.city.N);
    if (!farm.editor.buildingAt(x, y) && !farm.editor.pieceAt(x, y)) {
      bare = [x, y];
    }
  }
  const tallTop = (tall.z + assets.occupant(0x57e, tall.id).get(0x66)[1]) * 256;
  must(
    fm.occupantTop(tall.x + 0.5, tall.y + 0.5) === tallTop &&
      fm.occupantTop(road.x + 0.5, road.y + 0.5) >= road.z * 256 &&
      fm.occupantTop(bare[0] + 0.5, bare[1] + 0.5) === null,
    'the tops of what stands on a tile',
  );
  // shadows: while fewer than 60 pieces are about (detail 6), each counting itself
  const { giveShadows } = await import('../src/motion/blast-pieces.js');
  const many = giveShadows(
    Array.from({ length: 70 }, () => ({})),
    0,
  );
  const late = giveShadows(
    Array.from({ length: 3 }, () => ({})),
    57,
  );
  must(
    many.filter((p) => p.shadow).length === 59 &&
      late.map((p) => p.shadow).join() === 'true,true,false',
    'shadows while fewer than 60 pieces are about',
  );
  // into water: a splash and gone
  const wet = explosionPieces(() => 0.9, 10, 10, 5);
  for (let ms = 0; ms < 10000; ms += 10) {
    movePieces(wet, 10, 64, () => ({ height: 5, wet: true }));
  }
  must(
    wet.every((p) => p.gone),
    'pieces into water',
  );
  // Other Animations off: none
  fm.blastSeen = null;
  fm.piecesOff = true;
  must(
    pieceCount(fm, farm.sim, 0) + pieceCount(fm, farm.sim, 1) === 0,
    'pieces with animations off',
  );
  fm.piecesOff = false;
  // a meltdown's: twelve, on a ring half a tile round the corner, flying out fast and low
  const { meltdownPieces } = await import('../src/motion/blast-pieces.js');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const ring = meltdownPieces(rnd, 30, 30, 4);
  const radii = ring.map((p) => Math.hypot(p.x / 256 - 30, p.y / 256 - 30));
  const speeds = ring.map((p) => Math.hypot(p.vx, p.vy, p.vz));
  must(
    ring.length === 12 &&
      radii.every((r) => r >= 114.9 / 256 && r <= 135.1 / 256) &&
      speeds.every((v) => v >= 1.5 && v <= 1.9) &&
      ring.every((p) => p.kind < 4 && p.z < 4 * 256),
    "a meltdown's pieces",
  );
  console.log(
    '10. blowing up: ok | pieces',
    counts.join('/'),
    `| one flies ${top.toFixed(1)} steps up, ${bounces} bounces, still at ${restAt} ms` +
      ` | into a building ${((roofed.p.x - 2560) / 256).toFixed(2)} tiles out (open ground ${((open1.p.x - 2560) / 256).toFixed(2)})` +
      ' | shadows while fewer than 60 about',
  );
}

// ----- 11. the end of a plant's life -----
{
  const { city, sim } = start('Madrid');
  const old = plants(city).find((b) => b.x === 7 && b.y === 43);
  const other = plants(city).find((b) => b.x === 7 && b.y === 46);
  const range = sim.span(old);
  must(range.life === 929, 'its life is ' + range.life + ' months');
  const months = () => Math.floor(sim.age(old) * 12);
  must(months() === 922, 'it is ' + months() + ' months old');
  sim.overworkedPlant = () => false;
  const start0 = sim.day;
  // the month it turns 930 months old, and not before
  let gone = null;
  for (let m = 1; m <= 20 && !gone; m++) {
    sim.day = start0 + Math.round(m * 30.44);
    sim.plantsMonth();
    if ((old.st & 255) === WRECKED) {
      gone = months();
    }
  }
  must(gone === 930, 'it was left as rubble at ' + gone + ' months');
  must(sim.wornOut.includes(old) && sim.brokenDown.wornOut === 1, 'not counted as worn out');
  must(sim.blasts.length === 0 && sim.brokenDown.exploded === 0, 'it exploded');
  must(!sim.radioactive(old.x, old.y), 'it left radiation');
  must((other.st & 255) === OCCUPIED, 'the other one, with eight months left, is gone too');
  // one marked defunct lives on
  const again = start('Madrid');
  const kept = plants(again.city).find((b) => b.x === 7 && b.y === 43);
  again.city.setProp(kept, 0x2351fafb, 1);
  again.sim.overworkedPlant = () => false;
  again.sim.day += 20 * 31;
  again.sim.plantsMonth();
  must((kept.st & 255) === OCCUPIED, 'a defunct plant wore out');
  // saved and read back as rubble
  const back = new City(city.toFile());
  must(
    (back.buildings.find((b) => b.x === 7 && b.y === 43).st & 255) === WRECKED,
    'the rubble was not saved',
  );
  console.log('11. end of life: ok');
}

console.log('radiation: ok', JSON.stringify(report));
