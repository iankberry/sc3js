// Exercises the toxic cloud (disasters/toxic.js) and its clouds in the view (motion/paint.js) without a
// browser (docs/systems/TOXIC-LOCUST-NOTES.md).
//  1. The settings: the figures of SC3DisasterLayer.ini [ToxicCloudDisasterTunables], as the notes
//     quote them.
//  2. The score: 675 times the air against the most expected, less 30 for each of the three
//     ordinances in force, plus 60 for each toxic waste plant.
//  3. A cloud from the Disasters menu: it comes at the next tick over industry, with more clouds
//     the higher the level; it holds the clock, rains, destroys and empties buildings within its
//     reach, and is gone 75 to 150 ticks after it came and the fade, with the ticker's word.
//  4. A cloud by itself: none before 48 months, none while the score is 120 or less; when it
//     comes, three warnings 20 and 40 ticks apart, then the clouds 60 ticks after the last.
//  5. The picture and the sound: the cloud's five drawings, its shadow, its rain and the specks at
//     every zoom; each cloud drawn in the view, its rain while it rains; sounds 175 and 231.
// usage: node checks/checktoxic.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import { SPECK_FRAMES, TOXIC_FRAMES } from '../src/motion/rules.js';
import { Scene } from '../src/render/scene.js';
import { kindOfZone } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { readToxic, TOXIC_PLANT, TOXIC_RUIN } from '../src/disasters/toxic.js';
import { TOXIC_RAIN_SOUND, TOXIC_SOUND } from '../src/sound/ambience.js';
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
const toxicOut = (sim, most = 1000) => {
  const sum = { ticks: 0, news: [], held: 0, raining: 0 };
  while (sim.toxics.length) {
    must(sum.ticks++ < most, 'the cloud did not go in ' + most + ' ticks');
    const r = sim.toxicTick();
    sum.news.push(...r.news);
    sum.held += sim.clockHeld() ? 1 : 0;
    sum.raining += sim.toxics.some((t) => t.raining) ? 1 : 0;
  }
  return sum;
};

// ----- 1. the settings -----
{
  const set = readToxic(assets);
  const want = {
    ok: true,
    cloudsLeast: 1,
    cloudsMost: 4,
    speedLeast: 1,
    speedMost: 3,
    warn1: 0,
    warn2: 20,
    warn3: 40,
    visible: 60,
    heightLeast: 1,
    heightMost: 7,
    lastsLeast: 75,
    lastsMost: 150,
    gap: 48,
    pollution: 675,
    cleanIndustry: 30,
    polluterFee: 30,
    wasteDisposal: 30,
    plant: 60,
    threshold: 120,
    perLevel: 20,
    rainLeast: 5,
    rainMost: 10,
    rainLastsLeast: 75,
    rainLastsMost: 175,
    rainGap: 125,
    abandonReach: 3,
    destroyReach: 2,
    destroyChance: 1000,
    abandonChance: 1000,
  };
  for (const key in want) {
    must(set[key] === want[key], key + ' is ' + set[key] + ', not ' + want[key]);
  }
  console.log('1. settings: ok');
}

// ----- 2. the score -----
{
  const { sim } = start('Madrid');
  const score = sim.toxicScore();
  must(score > 120, 'Madrid scores ' + score);
  // each ordinance takes 30 off
  const laws = [0xe2f6e7ea, 0x02f6e7e2, 0xa2f917cf];
  const enacted = sim.enacted.bind(sim);
  sim.enacted = (key) => laws.includes(key) || enacted(key);
  const lawful = sim.toxicScore();
  sim.enacted = enacted;
  const before = laws.filter((key) => enacted(key)).length;
  must(score - lawful === 30 * (3 - before), 'the ordinances took ' + (score - lawful) + ' off');
  // each toxic waste plant adds 60
  const b = sim.city.buildings.find((x) => x.fam && !sim.ruined(x));
  const fam = b.fam;
  b.fam = TOXIC_PLANT;
  const planted = sim.toxicScore();
  b.fam = fam;
  must(planted - score === 60, 'a plant added ' + (planted - score));
  const clean = start('Roadless').sim.toxicScore();
  must(clean <= 120, 'Roadless Paradise scores ' + clean);
  console.log('2. score: ok, Madrid ' + score + ', Roadless Paradise ' + clean);
}

// ----- 3. a cloud from the menu -----
{
  const { city, sim } = start('Liverpool');
  const toxic = sim.startToxicCloud(false, 4);
  must(toxic && toxic.menu, 'no cloud from the menu');
  must(!sim.startToxicCloud(false), 'a second cloud at once');
  const first = sim.toxicTick();
  must(first.come === toxic && toxic.shown, 'the cloud did not come at the next tick');
  must(toxic.clouds.length === 4, toxic.clouds.length + ' clouds at level 4');
  must(
    kindOfZone(city.zoneAt(Math.floor(toxic.x), Math.floor(toxic.y))) === 'i',
    'the cloud is not over industry',
  );
  must(sim.clockHeld() && sim.stormy(), 'the clock is not held');
  must(
    toxic.clouds.every((c) => c.lift >= 1 && c.lift <= 7),
    'a cloud is not 1 to 7 steps up',
  );
  const lasts = toxic.lasts;
  must(lasts >= 75 && lasts <= 150, 'it lasts ' + lasts);
  const ruins = () => city.buildings.filter((b) => (b.st & 255) === TOXIC_RUIN).length;
  const was = ruins();
  const sum = toxicOut(sim);
  must(toxic.rains >= 1 && sum.raining > 0, 'it did not rain');
  must(toxic.wrecked > 0 && ruins() - was >= toxic.wrecked, 'nothing destroyed');
  must(toxic.abandoned > 0, 'nothing abandoned');
  must(sum.ticks <= lasts + 12, 'it lasted ' + sum.ticks + ' ticks');
  const last = sum.news[sum.news.length - 1];
  must(last && last[1] >= 0xc8 && last[1] <= 0xc9, 'no word as it went');
  must(!sim.toxics.length && !sim.stormy(), 'the cloud is still out');
  console.log(
    '3. cloud from the menu: ok, ' +
      toxic.wrecked +
      ' destroyed and ' +
      toxic.abandoned +
      ' abandoned in ' +
      sum.ticks +
      ' ticks',
  );
}

// ----- 4. a cloud by itself -----
{
  const { sim } = start('Madrid');
  sim.disasters = true;
  let month = 0;
  let toxic = null;
  while (!toxic) {
    month++;
    toxic = sim.toxicMonth();
    must(month <= 48, 'no cloud by month 48');
  }
  must(month === 48, 'a cloud in month ' + month);
  must(!toxic.menu && !toxic.shown, 'the cloud came at once');
  const at = [];
  for (let tick = 1; !toxic.shown; tick++) {
    if (sim.toxicTick().news.length + sim.alertTick().posted.length) {
      at.push(tick);
    }
    must(tick < 400, 'the clouds did not come');
  }
  must(
    at.length === 4 && at[0] === 1 && at[1] === 21 && at[2] === 61 && at[3] === 121,
    'the warnings and the cloud came at ticks ' + at,
  );
  toxicOut(sim);
  // none with a low score
  const clean = start('Roadless').sim;
  clean.disasters = true;
  for (let m = 0; m < 200; m++) {
    must(!clean.toxicMonth(), 'a cloud over Roadless Paradise');
  }
  console.log('4. cloud by itself: ok, month ' + month + ', news at ticks ' + at);
}

// ----- 5. the picture and the sound -----
{
  const { city, editor, sim } = start('Liverpool');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  for (let zoom = 0; zoom < 5; zoom++) {
    const art = new Set();
    for (let frame = 0; frame < TOXIC_FRAMES; frame++) {
      art.add(motion.toxicArt(zoom, frame));
    }
    must(art.size === TOXIC_FRAMES && !art.has(null), 'the cloud lacks drawings at zoom ' + zoom);
    must(motion.toxicShadow(zoom) && motion.toxicRain(zoom), 'no shadow or rain at zoom ' + zoom);
    for (let part = 0; part < 3; part++) {
      for (let frame = 0; frame < SPECK_FRAMES; frame++) {
        must(motion.speckArt(zoom, part, frame), 'no specks at zoom ' + zoom);
      }
    }
  }
  const toxic = sim.startToxicCloud(false, 0);
  sim.toxicTick();
  const scene = new Scene(city, assets, 0, 0, {});
  const cloudArt = new Set();
  for (let frame = 0; frame < TOXIC_FRAMES; frame++) {
    cloudArt.add(motion.toxicArt(0, frame));
  }
  const rain = motion.toxicRain(0);
  const list = () => motion.movers(scene, 0, 0, scene.width, scene.height);
  const dry = list();
  must(
    dry.filter((m) => cloudArt.has(m.sprite)).length === toxic.clouds.length,
    'the clouds are not drawn',
  );
  must(!dry.some((m) => m.sprite === rain), 'rain before it rains');
  while (!toxic.raining) {
    sim.toxicTick();
  }
  must(
    list().filter((m) => m.sprite === rain).length === toxic.clouds.length,
    'no rain under the clouds',
  );
  must(TOXIC_SOUND === 175 && TOXIC_RAIN_SOUND === 231, 'the cloud is not sounds 175 and 231');
  console.log('5. picture and sound: ok, ' + toxic.clouds.length + ' cloud drawn with its rain');
}
console.log('checktoxic: all ok');
