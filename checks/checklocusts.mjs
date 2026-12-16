// Exercises the plague of locusts (disasters/locusts.js) and its swarms in the view
// (motion/paint.js) without a browser (docs/systems/TOXIC-LOCUST-NOTES.md).
//  1. The settings: the figures of SC3DisasterLayer.ini [LocustDisasterTunables], as the notes
//     quote them.
//  2. The crop fields: the farms' 1x1 crop filler, up to 250 of them, none eaten.
//  3. A plague from the Disasters menu.  It comes at the next tick with one swarm for each 100
//     fields (3 in Farmsville), all from one edge of the map; the fields are shared out, each to
//     one swarm.  It holds the clock, eats fields (left "Eaten") and is over 140 seconds (280
//     ticks) after it came, with the ticker's word for crops eaten.
//  4. A plague by itself: none before 120 months with no plague, surely one after 480; it has its
//     two warnings, the first at once and the second 60 ticks after the plague began, and comes
//     180 ticks after it began.  None in a city with no
//     crops, and none with disasters off.
//  5. A city with no crops: a plague from the menu sends one or two swarms that fly about and eat
//     nothing.
//  6. The picture and the sound: each swarm is drawn in the view at every zoom, fainter as it
//     fades, with its shadow on the ground under it, and says when it is in sight; the swarm's
//     loop is sound 233 and its eating 235.  The single locusts that fly past the screen and the
//     crop duster's spray have their pictures.
//  7. Crop dusters: none without a plague; one sent flies in, sprays five times two tiles apart
//     and flies off; a swarm that comes to a sprayed field is sent away without eating it, and
//     the plague ends with the dusters' headline; a fourth duster takes the first one's place.
//     The plane and its spray are drawn.
// usage: node checks/checklocusts.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import { CROP_SPRAY_FRAMES, DUSTER_PLANE, FLYBY_SOUND, SWARM_FRAMES } from '../src/motion/rules.js';
import { Scene } from '../src/render/scene.js';
import { Surface } from '../src/render/surface.js';
import { paintMovers } from '../src/motion/paint.js';
import { CROP, DUSTER_MOST, EATEN, readLocusts } from '../src/disasters/locusts.js';
import { Sim } from '../src/sim/sim.js';
import { LOCUST_EAT_SOUND, LOCUST_SOUND } from '../src/sound/ambience.js';
import { SOUND } from '../src/sound/one-shots.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i);
const start = (word, opts = {}) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7, ...opts });
  sim.survey();
  return { city, editor, sim };
};
// Ticks the plagues until none is left.  Returns the ticks, the news and the most swarms seen.
const plagueOut = (sim, most = 2000) => {
  const sum = { ticks: 0, news: [], eaten: 0, come: 0, held: 0 };
  while (sim.plagues.length) {
    must(sum.ticks++ < most, 'the plague did not end in ' + most + ' ticks');
    const r = sim.locustTick();
    sum.news.push(...r.news);
    sum.eaten += r.eaten;
    sum.come += r.come ? 1 : 0;
    sum.held += sim.clockHeld() ? 1 : 0;
  }
  return sum;
};

// ----- 1. the settings -----
{
  const set = readLocusts(assets);
  const want = {
    ok: true,
    most: 1,
    monthsLeast: 120,
    monthsMost: 480,
    chance: 500,
    warn1: 0,
    warn2: 60,
    attack: 180,
    swarmsLeast: 1,
    swarmsMost: 20,
    ratio: 100,
    crops: 250,
  };
  for (const key in want) {
    must(set[key] === want[key], key + ' is ' + set[key] + ', not ' + want[key]);
  }
  console.log('1. settings: ok');
}

// ----- 2. the crop fields -----
{
  const { sim } = start('Farmsville');
  const fields = sim.cropFields();
  must(fields.length === 250, fields.length + ' fields looked at');
  must(
    fields.every((b) => b.id === CROP && (b.st & 255) !== EATEN),
    'a field is not an uneaten crop filler',
  );
  must(sim.cropFields(10000).length > 250, 'Farmsville has no more than 250 fields');
  console.log('2. crop fields: ok, ' + sim.cropFields(10000).length + ' in Farmsville');
}

// ----- 3. a plague from the menu -----
{
  const { sim } = start('Farmsville');
  const plague = sim.startPlague(false);
  must(plague && plague.menu, 'no plague from the menu');
  must(!sim.startPlague(false), 'a second plague at once');
  const first = sim.locustTick();
  must(first.come === plague && plague.shown, 'the plague did not come at the next tick');
  must(plague.swarms.length === 3, plague.swarms.length + ' swarms');
  const N = sim.N;
  const edges = new Set(
    plague.swarms.map((s) => (s.y === 0 ? 0 : s.x === N ? 1 : s.y === N ? 2 : s.x === 0 ? 3 : -1)),
  );
  must(edges.size === 1 && !edges.has(-1), 'the swarms do not come from one edge');
  const shared = plague.swarms.flatMap((s) => s.fields.map((f) => f.building));
  must(shared.length === 250 && new Set(shared).size === 250, 'the fields are not shared out');
  must(sim.clockHeld(), 'the clock is not held');
  const before = sim.cropFields(10000).length;
  const sum = plagueOut(sim);
  const after = sim.cropFields(10000).length;
  must(
    sum.eaten > 0 && before - after === plague.eaten,
    'eaten fields do not add up: ' + [sum.eaten, before, after, plague.eaten, sum.ticks],
  );
  must(plague.eaten === sum.eaten, 'the plague counted ' + plague.eaten + ' of ' + sum.eaten);
  must(sum.ticks <= 280 + 2, 'it lasted ' + sum.ticks + ' ticks');
  const last = sum.news[sum.news.length - 1];
  must(last && last[1] >= 0x85 && last[1] < 0x88, 'no word of crops eaten at the end');
  must(!sim.plagues.length && !sim.stormy(), 'the plague is still out');
  console.log(
    '3. plague from the menu: ok, ' +
      plague.eaten +
      ' of 250 fields eaten in ' +
      sum.ticks +
      ' ticks',
  );
}

// ----- 4. a plague by itself -----
{
  const { sim } = start('Farmsville');
  sim.disasters = true;
  let month = 0;
  let plague = null;
  while (!plague) {
    month++;
    plague = sim.locustMonth();
    must(month <= 481, 'no plague by month 481');
  }
  must(month > 120, 'a plague in month ' + month);
  must(!plague.menu && !plague.shown, 'the plague came at once');
  const at = [];
  for (let tick = 1; !plague.shown; tick++) {
    const r = sim.locustTick();
    if (r.news.length + sim.alertTick().posted.length) {
      at.push(tick);
    }
    must(tick < 400, 'the swarms did not come');
  }
  must(at.length === 3, at.length + ' headlines before and as they came');
  must(at[0] === 1 && at[1] === 60 && at[2] === 180, 'the warnings were at ticks ' + at);
  must(!sim.locustMonth(), 'a second plague while one is out');
  plagueOut(sim);
  // none with disasters off, and none in a city with no crops
  sim.disasters = false;
  sim.locustMonths = 1000;
  must(!sim.locustMonth(), 'a plague with disasters off');
  const other = start('Berlin').sim;
  other.disasters = true;
  for (let m = 0; m < 600; m++) {
    must(!other.locustMonth(), 'a plague in a city with no crops');
  }
  console.log('4. plague by itself: ok, month ' + month + ', warnings at ticks ' + at);
}

// ----- 5. a city with no crops -----
{
  const { sim } = start('Berlin');
  const plague = sim.startPlague(false);
  sim.locustTick();
  const count = plague.swarms.length;
  must(count >= 1 && count <= 2, count + ' swarms over a city with no crops');
  const sum = plagueOut(sim);
  must(sum.eaten === 0, 'a swarm ate something in Berlin');
  console.log('5. no crops: ok, ' + count + ' swarms for ' + sum.ticks + ' ticks');
}

// ----- 6. the picture and the sound -----
{
  const { city, editor, sim } = start('Farmsville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  for (let zoom = 0; zoom < 5; zoom++) {
    const art = new Set();
    for (let frame = 0; frame < SWARM_FRAMES; frame++) {
      art.add(motion.swarmArt(zoom, frame));
    }
    must(art.size === SWARM_FRAMES && !art.has(null), 'the swarm lacks drawings at zoom ' + zoom);
  }
  const plague = sim.startPlague(false);
  sim.locustTick();
  // fly the swarms in from the edge for a while
  for (let i = 0; i < 80; i++) {
    sim.locustTick();
  }
  const scene = new Scene(city, assets, 0, 0, {});
  const swarmArt = new Set();
  for (let frame = 0; frame < SWARM_FRAMES; frame++) {
    swarmArt.add(motion.swarmArt(0, frame));
  }
  const drawn = () =>
    motion.movers(scene, 0, 0, scene.width, scene.height).filter((m) => swarmArt.has(m.sprite));
  const full = drawn();
  must(full.length === plague.swarms.length, full.length + ' swarms drawn');
  // each with its shadow at the ground point it is drawn over
  const shadow = motion.swarmShadow(0);
  must(shadow, 'no swarm shadow');
  const shadows = motion
    .movers(scene, 0, 0, scene.width, scene.height)
    .filter((m) => m.sprite === shadow);
  must(shadows.length === full.length, shadows.length + ' shadows for ' + full.length + ' swarms');
  must(
    full.every((m) => shadows.some((sh) => sh.gx === m.gx && sh.gy === m.gy && sh.y > m.y)),
    'a shadow is not under its swarm',
  );
  must(
    plague.swarms.every((swarm) => swarm.inSight === true),
    'a swarm drawn in the whole map is not in sight',
  );
  motion.movers(scene, 0, 0, 10, 10);
  must(
    plague.swarms.some((swarm) => swarm.inSight === false),
    'every swarm is in sight of a corner of the map',
  );
  // the single locusts and the duster's spray
  for (let kind = 0; kind < 5; kind++) {
    must(motion.locustArt(kind), 'no single locust ' + kind);
  }
  for (let zoom = 0; zoom < 5; zoom++) {
    for (let frame = 0; frame < CROP_SPRAY_FRAMES; frame++) {
      must(motion.cropSprayArt(zoom, frame), 'no spray at zoom ' + zoom);
    }
  }
  must(
    full.every((m) => m.a === 256),
    'a swarm in full flight is faded',
  );
  plague.swarms[0].stage = 'fade';
  plague.swarms[0].ticks = 0;
  sim.locustTick();
  must(
    drawn().some((m) => m.a < 256 && m.a > 0),
    'a fading swarm is not fainter',
  );
  must(LOCUST_SOUND === 233 && LOCUST_EAT_SOUND === 235, 'the locusts are not sounds 233 and 235');
  must(FLYBY_SOUND === 254 && SOUND.dispatchDuster === 246, 'the flyby and dispatch sounds');
  console.log('6. picture and sound: ok, ' + full.length + ' swarms drawn with their shadows');
}

// ----- 7. crop dusters -----
{
  const { city, editor, sim } = start('Farmsville');
  must(!sim.sendDuster(50, 50), 'a duster sent with no plague');
  const plague = sim.startPlague(false);
  sim.locustTick();
  // a duster sent to where the first swarm's first field is
  const field = plague.swarms[0].fields[0];
  const fx = Math.floor(field.x);
  const fy = Math.floor(field.y);
  const duster = sim.sendDuster(fx, fy);
  must(duster && sim.dusters.length === 1, 'no duster sent');
  // the plane and the spray in the view
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const scene = new Scene(city, assets, 2, 0, {});
  const planes = new Set();
  for (let heading = 0; heading < 32; heading++) {
    planes.add(motion.carSprite(DUSTER_PLANE, 2, heading, -1, 0));
  }
  must(!planes.has(null) && !planes.has(undefined), 'no plane picture');
  // the duster flies on its own (the plague waits) until it has sprayed
  let ticks = 0;
  let sprayDrawn = false;
  let planeDrawn = false;
  const sprays = new Set();
  for (let f = 0; f < CROP_SPRAY_FRAMES; f++) {
    sprays.add(motion.cropSprayArt(2, f));
  }
  while (duster.stage !== 'out') {
    must(ticks++ < 1000, 'the duster did not spray');
    sim.dusterStep(duster);
    const list = motion.movers(scene, 0, 0, scene.width, scene.height);
    planeDrawn = planeDrawn || list.some((m) => planes.has(m.sprite));
    sprayDrawn = sprayDrawn || list.some((m) => sprays.has(m.sprite));
  }
  must(planeDrawn && sprayDrawn, 'the plane or its spray was not drawn ');
  must(duster.sprays === 5 && duster.puffs.length === 5, duster.sprays + ' sprays');
  for (let i = 1; i < duster.puffs.length; i++) {
    const a = duster.puffs[i - 1];
    const b = duster.puffs[i];
    must(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - 2) < 1e-6, 'sprays not 2 tiles apart');
  }
  must(sim.sprayed.length === 5 && sim.isSprayed(fx, fy), 'the field is not sprayed');
  // a swarm's box of three tiles each way against a spray's (SIMDSTR.DLL 0x1000c78a)
  const sprayed = sim.sprayed;
  sim.sprayed = [{ x0: fx - 3, y0: fy - 3, x1: fx + 3, y1: fy + 3 }];
  must(sim.isSprayed(fx - 6, fy + 6) && !sim.isSprayed(fx - 7, fy), 'the spray reaches wrongly');
  sim.sprayed = sprayed;
  // the swarms keep off the sprayed field: the first swarm is sent away there
  const first = plague.swarms[0];
  const crop = editor.buildingAt(fx, fy);
  const news = [];
  for (let t = 0; plague.swarms.includes(first) && first.stage !== 'fade'; t++) {
    must(t < 600, 'the first swarm never came to its field');
    news.push(...sim.locustTick().news);
  }
  must(first.sprayed && plague.saved, 'the swarm was not sent away');
  must((crop.st & 255) !== EATEN, 'the sprayed field was eaten');
  while (sim.plagues.length) {
    news.push(...sim.locustTick().news);
  }
  const last = news[news.length - 1];
  must(last && last[1] >= 0x81 && last[1] <= 0x83, "not the dusters' headline at the end");
  must(!sim.sendDuster(fx, fy), 'a duster sent after the plague');
  for (let t = 0; sim.dusters.length; t++) {
    must(t < 1000, 'the duster did not leave');
    sim.locustTick();
  }
  // a fourth takes the first one's place
  sim.startPlague(false);
  sim.locustTick();
  const sent = [];
  for (let i = 0; i < DUSTER_MOST + 1; i++) {
    sent.push(sim.sendDuster(60 + i, 60));
  }
  must(sim.dusters.length === DUSTER_MOST && !sim.dusters.includes(sent[0]), 'more than three');
  console.log('7. crop dusters: ok, ' + duster.sprays + ' sprays, the swarm sent away');
}

// ----- 8. a duster sent after a swarm -----
{
  const { sim } = start('Farmsville');
  const plague = sim.startPlague(false);
  sim.locustTick();
  const swarm = plague.swarms[0];
  // let it set off
  for (let t = 0; t < 30; t++) {
    sim.locustTick();
  }
  const duster = sim.sendDuster(Math.floor(swarm.x), Math.floor(swarm.y), swarm);
  must(duster && duster.chase === swarm, 'no duster after the swarm');
  let ticks = 0;
  while (duster.sprays === 0) {
    must(ticks++ < 200, 'the duster did not reach the swarm');
    sim.locustTick();
  }
  must(
    Math.hypot(duster.puffs[0].x - swarm.x, duster.puffs[0].y - swarm.y) < 3,
    'sprayed off the swarm',
  );
  sim.locustTick();
  must(swarm.sprayed && swarm.stage === 'fade', 'the swarm sprayed on is not sent away');
  console.log('8. duster after a swarm: ok, there in ' + ticks + ' ticks, the swarm sent away');
}

// ----- 9. a swarm over water and its shores is drawn everywhere -----
// A swarm over the river by Farmsville's farms must not blink out: it is not dropped where the
// bed under it (or a bank in front of it) stands behind a nearer tile.  It is drawn over the
// water's surface, and a bank hides only what it covers.
{
  const { city, editor, sim } = start('Farmsville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const scene = new Scene(city, assets, 3, 0, {});
  const plague = sim.startPlague(false);
  sim.locustTick();
  const swarm = plague.swarms[0];
  // the river by the farms, where it blinked, and the land on its banks
  const at = [59, 47];
  const [cx, cy] = scene.tileToScreen(at[0], at[1]);
  const surf = new Surface(1600, 1400, cx - 800, cy - 900);
  surf.own = new Int32Array(1600 * 1400);
  const vis = scene.render(surf);
  const art = new Set();
  for (let f = 0; f < 6; f++) {
    art.add(motion.swarmArt(3, f));
  }
  const missed = [];
  let steps = 0;
  let wet = 0;
  for (let y = at[1] - 7; y <= at[1] + 7; y += 0.25) {
    for (let x = at[0] - 9; x <= at[0] + 9; x += 0.25) {
      swarm.x = swarm.px = x;
      swarm.y = swarm.py = y;
      const list = motion
        .movers(scene, surf.ox, surf.oy, surf.ox + 1600, surf.oy + 1400)
        .filter((m) => art.has(m.sprite));
      const px = surf.px.slice();
      steps++;
      wet += editor.wet(Math.floor(x), Math.floor(y)) ? 1 : 0;
      const n = paintMovers(
        px,
        1600,
        1400,
        surf.ox,
        surf.oy,
        surf.own,
        1600,
        1400,
        surf.ox,
        surf.oy,
        vis,
        list,
      );
      if (n < 1) {
        missed.push(x + ',' + y);
      }
    }
  }
  must(wet > 500, 'too little water by the farms: ' + wet);
  must(
    !missed.length,
    'the swarm was not drawn at ' +
      missed.length +
      ' of ' +
      steps +
      ' points: ' +
      missed.slice(0, 8).join(' '),
  );
  console.log(
    '9. swarm over water: ok, drawn at all ' + steps + ' points (' + wet + ' over water)',
  );
}
console.log('checklocusts: all ok');
