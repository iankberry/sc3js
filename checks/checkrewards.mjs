// Checks rewards, business deals and landmarks (sim/city-hall/rewards.js, city/rewards.js) without
// a browser (docs/systems/REWARDS-NOTES.md).
//  1. The settings: the 19 rewards and 5 deals of Advisor-CityPlanner.ini with their population,
//     year and petition, the thresholds of the own rules, the deals' years and monthly sums
//     (Advisor-Budget.ini).
//  2. The City Planner's record in every saved city: found in all of them, its built flags are the
//     buildings that stand, and the simulation writes it back byte for byte.
//  3. The test against the saved cities: the seven rewards unlocked without asking are unlocked in
//     the file when, and only when, the game's test passes today (one known exception).
//  4. A petition: the reward asked for, unlocked by a yes and then built, built only once, still
//     unlocked when bulldozed; a no is not asked again for a year; a reward not unlocked is
//     refused.  The City Planner looks once a week.
//  5. A business deal: offered after months of a low treasury, unlocked by a yes, locked again once
//     built, paying its monthly sum into the books only with power and water.
//  6. Landmarks: each one once in a city.
//  7. Saving: what was unlocked comes back when the saved city is read again, also in a city made
//     here from a terrain, whose City Planner's record starts empty and has no list of records to
//     find it by; saved again, it keeps the one record.
//  8. Rewards of four buildings: every Military Base, University and Theme Park in the saved cities
//     stands as four squares in one of the game's orders (edit/tables.js, REWARD_PIECES), and
//     placing one puts up the four in that way at once, paid once, taken back by one undo.
// usage: node checks/checkrewards.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { makeCity } from '../src/city/new-city.js';
import { packRewards } from '../src/city/rewards.js';
import { FIRST_TERRAIN, generateTerrain } from '../src/city/terrain-generator.js';
import { Editor } from '../src/edit/editor.js';
import { REWARD_PIECES } from '../src/edit/tables.js';
import { ASK_AGAIN_DAYS, readRewards } from '../src/sim/city-hall/rewards.js';
import { Sim } from '../src/sim/sim.js';
import { same } from './compare.mjs';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
files.sort();
const open = (word, opts = {}) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7, ...opts });
  return { city, editor, sim };
};
// Where a building may stand nearest to the middle of the map, or null.
const roomFor = (editor, item) => {
  const c = editor.N >> 1;
  for (let r = 0; r < editor.N; r++) {
    for (let y = c - r; y <= c + r; y++) {
      for (let x = c - r; x <= c + r; x++) {
        if (
          Math.max(Math.abs(x - c), Math.abs(y - c)) === r &&
          editor.inside(x, y) &&
          !editor.whyNotBuild(item, x, y)
        ) {
          return [x, y];
        }
      }
    }
  }
  return null;
};
const catalogueItem = (editor, fam, id) =>
  editor.catalogue().find((item) => item.fam === fam && (id === undefined || item.id === id));

// 1. the settings
{
  const settings = readRewards(assets);
  must(settings.ok, 'no rewards read');
  must(settings.rewards.size === 19, 'rewards: ' + settings.rewards.size);
  must(settings.deals.size === 5, 'deals: ' + settings.deals.size);
  const row = (fam) => settings.rewards.get(fam);
  must(row(10110).pop === 5000 && row(10110).petition === 1 && !row(10110).own, 'Mayor House');
  must(row(12350).pop === 350000 && row(12350).year === 2050 && row(12350).own, 'Spaceport');
  must(row(14550).pop === 15000 && row(14550).petition === 139, 'Lighthouse');
  const n = settings.needs;
  must(
    n.parks === 35 &&
      n.life === 70 &&
      n.science === 135 &&
      n.university === 105 &&
      n.funds === 50000 &&
      n.airports === 50,
    'thresholds ' + JSON.stringify(n),
  );
  const deal = (fam) => settings.deals.get(fam);
  must(
    deal(19003).amount === 350 && deal(19003).from === 1915 && deal(19003).petition === 149,
    'casino',
  );
  must(deal(19004).amount === 250 && deal(19004).from === 1900, 'prison');
  must(deal(19001).amount === 400 && deal(19002).amount === 300, 'toxic plant, mall');
  must(!deal(19999).offered, 'the castle is not offered');
  must(settings.treasuryLow === 1500 && settings.dealMonths === 3, 'treasury');
  console.log(
    '1. settings: 19 rewards, 5 deals; thresholds ' +
      JSON.stringify(n) +
      '; deals pay 400, 300, 350, 250 a month',
  );
}

// 2 and 3. the record in every saved city, and the test against it
{
  let records = 0;
  let entries = 0;
  let agree = 0;
  const disagree = [];
  for (const f of files) {
    const city = new City(new Uint8Array(fs.readFileSync(f)));
    must(city.rewardRecord, path.basename(f) + ': no City Planner record');
    records++;
    assets.use(city.sets);
    const editor = new Editor(city, assets);
    const sim = new Sim(city, editor, { invented: true, seed: 7 });
    entries += city.rewardRecord.items.length;
    for (const entry of city.rewardRecord.items) {
      const fam = assets.occupant(0x57e, entry.id).get(0x65)[0];
      must(
        !!entry.built === sim.standing(fam),
        path.basename(f) + ': built flag of ' + fam + ' is not the building',
      );
    }
    // written back unchanged, through the simulation's own list
    must(
      same(
        packRewards(city.raw, city.rewardRecord, city.rewardItems),
        city.raw.subarray(city.rewardRecord.start, city.rewardRecord.end),
      ),
      path.basename(f) + ': the record is not written back as it was',
    );
    must(
      same(city.serialize(), city.raw),
      path.basename(f) + ': the city is not written back as it was',
    );
    const m = sim.rewardMeasures();
    for (const item of sim.rewards.values()) {
      if (
        item.deal ||
        item.built ||
        ![1002, 10110, 10120, 13005, 13871, 14150, 14170].includes(item.fam)
      ) {
        continue;
      }
      if (sim.rewardPasses(item, m) === item.unlocked) {
        agree++;
      } else {
        disagree.push(path.basename(f) + ' ' + item.fam);
      }
    }
  }
  must(records === files.length, 'records');
  must(
    agree >= 150 && disagree.length <= 1,
    'the test disagrees with the files: ' + disagree.join(', '),
  );
  console.log(
    '2. the City Planner record in all ' +
      records +
      ' files (' +
      entries +
      ' entries): built = the building stands, written back byte for byte',
  );
  console.log(
    '3. the seven rewards given without asking: unlocked in the file exactly when the test passes in ' +
      agree +
      ' of ' +
      (agree + disagree.length) +
      ' (not: ' +
      disagree.join(', ') +
      ')',
  );
}

// 4. a petition: Farmsville's industry is over the Lighthouse's 15,000
{
  const { editor, sim, city } = open('Farmsville');
  const lighthouse = catalogueItem(editor, 14550, sim.rewards.get(14550).id);
  must(lighthouse, 'no lighthouse');
  const refused = editor.whyNotBuild(lighthouse, 0, 0);
  must(/not unlocked yet/.test(refused || ''), 'a locked reward was not refused: ' + refused);
  // the City Planner looks once a week
  let came = [];
  let days = 0;
  while (!came.length && days < 14) {
    came = sim.step().petitions || [];
    days++;
  }
  must(came.length && sim.day % 7 === 0, 'no petitioner within two weeks');
  must(
    came.some((p) => p.fam === 14550 && p.kind === 'reward'),
    'the lighthouse was not asked for',
  );
  must(sim.answer(14550, true) && sim.rewards.get(14550).unlocked, 'yes did not unlock it');
  const spot = roomFor(editor, lighthouse);
  must(spot, 'no room for the lighthouse');
  must(editor.build(lighthouse, ...spot) === null, 'the lighthouse was not built');
  sim.rewardsSeen();
  must(sim.rewards.get(14550).built, 'not seen as built');
  must(
    /already has one/.test(editor.whyNotBuild(lighthouse, 0, 0) || ''),
    'a second was not refused',
  );
  must(
    city.rewardItems.some((e) => e.id === lighthouse.id && e.built && e.unlocked),
    'record',
  );
  editor.bulldoze([spot]);
  sim.rewardsSeen();
  must(
    !sim.rewards.get(14550).built && sim.rewards.get(14550).unlocked,
    'bulldozed: not still unlocked',
  );
  // a no: not asked again for a year
  const other = open('Farmsville');
  let first = [];
  while (!first.length) {
    first = other.sim.step().petitions || [];
  }
  other.sim.answer(14550, false);
  let again = -1;
  for (let d = 0; d < ASK_AGAIN_DAYS + 14; d++) {
    const out = other.sim.step();
    if (out.petitions && out.petitions.some((p) => p.fam === 14550)) {
      again = d;
      break;
    }
  }
  must(again >= ASK_AGAIN_DAYS - 7, 'asked again after ' + again + ' days');
  console.log(
    '4. Farmsville: the lighthouse refused while locked, asked for on day ' +
      days +
      ' (a week), unlocked by yes, built once, still unlocked when bulldozed; after a no asked again ' +
      again +
      ' days later',
  );
}

// 5. a business deal: Farmsville with an empty treasury
{
  const { editor, sim, city } = open('Farmsville');
  city.funds = 0;
  let offer = null;
  let months = 0;
  // the treasury is kept empty (January's books would fill it past the adviser's "low"), and the
  // months are enough for the adviser's draw among the four deals to come to one of its year
  for (let d = 0; d < 1200 && !offer; d++) {
    city.funds = 0;
    const out = sim.step();
    if (out.month) {
      months++;
    }
    offer = (out.petitions || []).find((p) => p.kind === 'deal') || null;
    // the rewards' petitioners are sent away so that they do not stand in the queue
    for (const p of sim.petitions.filter((q) => q.kind !== 'deal')) {
      sim.answer(p.fam, false);
    }
  }
  must(offer, 'no deal offered in ' + months + ' months');
  must(months >= 3, 'offered after only ' + months + ' months');
  const deal = sim.rewards.get(offer.fam);
  must(sim.date.y >= deal.from, 'offered before its year');
  const item = catalogueItem(editor, deal.fam, deal.id);
  must(
    /business deal/.test(editor.whyNotBuild(item, 0, 0) || ''),
    'a deal not accepted was not refused',
  );
  sim.answer(deal.fam, true);
  must(deal.unlocked, 'yes did not unlock the deal');
  city.funds = 1e7;
  const spot = roomFor(editor, item);
  must(spot && editor.build(item, ...spot) === null, 'the deal was not built');
  sim.rewardsSeen();
  must(deal.built && !deal.unlocked, 'a built deal is not locked again');
  const building = city.buildings.find((b) => b.fam === deal.fam);
  building.st = (building.st & ~255) | 1;
  sim.survey();
  const pays = sim.dealPays(deal);
  must(pays === (sim.lit(building) && sim.wet(building)), 'pays without power and water');
  // with power and water forced, the month's books carry its sum
  const lit = sim.lit;
  const wet = sim.wet;
  sim.lit = () => true;
  sim.wet = () => true;
  sim.month();
  must(sim.monthly.business === deal.amount, 'the books have ' + sim.monthly.business);
  sim.wet = () => false;
  sim.month();
  must(sim.monthly.business === 0, 'pays without water');
  sim.lit = lit;
  sim.wet = wet;
  console.log(
    '5. Farmsville with no money: the ' +
      deal.key.replace(/_/g, ' ') +
      ' offered after ' +
      months +
      ' months, accepted, built (locked again), $' +
      deal.amount +
      ' a month with power and water, nothing without water',
  );
}

// 6. landmarks: once each
{
  const { editor, city } = open('Farmsville');
  const landmark = editor.catalogue().find((item) => item.fam > 18000 && item.fam < 19000);
  must(landmark, 'no landmark');
  must(editor.buildCost(landmark) === 0, 'landmarks are free');
  const spot = roomFor(editor, landmark);
  must(spot && editor.build(landmark, ...spot) === null, 'the landmark was not built');
  must(
    /already placed/.test(editor.whyNotBuild(landmark, 0, 0) || ''),
    'a second ' + landmark.name + ' was not refused',
  );
  must(city.buildings.filter((b) => b.id === landmark.id).length === 1, 'two landmarks');
  console.log('6. landmarks: ' + landmark.name + ' placed for nothing, a second refused');
}

// 7. saving: an unlocked reward comes back
{
  const { city, sim } = open('Farmsville');
  let came = [];
  while (!came.length) {
    came = sim.step().petitions || [];
  }
  sim.answer(14550, true);
  const again = new City(city.toFile());
  must(
    again.rewardRecord.items.some((e) => e.id === sim.rewards.get(14550).id && e.unlocked),
    'not saved',
  );
  assets.use(again.sets);
  const sim2 = new Sim(again, new Editor(again, assets), { invented: true, seed: 7 });
  must(sim2.rewards.get(14550).unlocked, 'not unlocked after reading the saved city');
  console.log('7. saved and read again: the lighthouse is still unlocked');
}
{
  const dir = path.join(root, 'Cities', 'Terrains');
  const name = fs
    .readdirSync(dir)
    .filter((f) => /\.sct$/i.test(f))
    .sort()[0];
  const terrain = new City(new Uint8Array(fs.readFileSync(path.join(dir, name))));
  const city = makeCity(terrain, {
    size: 64,
    name: 'Rewardville',
    mayor: 'Mayor',
    difficulty: 1,
    year: 1950,
    ground: generateTerrain({ size: 64, seed: 4242, ...FIRST_TERRAIN, difficulty: 1 }),
    random: () => 0.5,
  });
  must(city.directory !== null, 'a city made from a terrain has no list of records');
  must(city.rewardRecord && city.rewardRecord.items.length === 0, 'no empty record in a new city');
  assets.use(city.sets);
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 7 });
  sim.rewards.get(14550).unlocked = true;
  sim.keepRewards();
  const again = new City(city.toFile());
  const lighthouse = sim.rewards.get(14550).id;
  must(
    again.rewardRecord &&
      again.rewardRecord.items.length === 1 &&
      again.rewardRecord.items[0].id === lighthouse &&
      again.rewardRecord.items[0].unlocked,
    'not saved in a city made from a terrain',
  );
  assets.use(again.sets);
  const sim2 = new Sim(again, new Editor(again, assets), { invented: true, seed: 7 });
  must(sim2.rewards.get(14550).unlocked, 'not unlocked after reading the new city again');
  const third = new City(again.toFile());
  must(
    third.marks.length === again.marks.length &&
      third.rewardRecord.start === again.rewardRecord.start &&
      third.rewardRecord.items.length === 1,
    'saved again, the new city does not keep one record',
  );
  console.log(
    '   and in a city made from ' + name + ': kept, read again, saved again as one record',
  );
}

// 8. rewards of four buildings
{
  let sets = 0;
  for (const f of files) {
    const city = new City(new Uint8Array(fs.readFileSync(f)));
    for (const fam of Object.keys(REWARD_PIECES).map(Number)) {
      const four = city.buildings.filter(
        (b) => b.fam === fam && REWARD_PIECES[fam][0].includes(b.id),
      );
      if (four.length !== 4) {
        continue;
      }
      const x = Math.min(...four.map((b) => b.x));
      const y = Math.min(...four.map((b) => b.y));
      const w = four[0].w;
      const at = (i) => four.find((b) => b.x === x + (i & 1) * w && b.y === y + (i >> 1) * w);
      const ids = [0, 1, 2, 3].map((i) => (at(i) || {}).id).join();
      must(
        REWARD_PIECES[fam].some((order) => order.join() === ids),
        path.basename(f) + ': ' + fam + ' stands as ' + ids,
      );
      sets++;
    }
  }
  must(sets >= 15, 'only ' + sets + ' sets of four in the saved cities');
  const { city, editor, sim } = open('Madison');
  for (const fam of [11002, 13871]) {
    const before = city.buildings.length;
    const reward = sim.rewards.get(fam);
    reward.unlocked = true;
    reward.built = false;
    for (const b of city.buildings.filter((b) => b.fam === fam)) {
      b.fam = -1;
    }
    const item = catalogueItem(editor, fam, reward.id);
    must(item && item.w === 5, 'no ' + fam + ' in the catalogue');
    must(editor.footprint(item, 0, 0).length === 100, fam + ' does not cover 10 by 10');
    const spot = roomFor(editor, item);
    must(spot, 'no room for ' + fam);
    const funds = city.funds;
    const cost = editor.buildCost(item, ...spot);
    must(editor.build(item, ...spot) === null, fam + ' was not built');
    const put = city.buildings.slice(before);
    must(
      put.length === 4 && put.every((b) => b.fam === fam && b.w === 5),
      fam + ' put up ' + put.length,
    );
    const ids = editor
      .pieces(item, ...spot)
      .map(([id]) => id)
      .join();
    must(put.map((b) => b.id).join() === ids, fam + ' put up in another order');
    must(
      REWARD_PIECES[fam].some((order) => order.join() === ids),
      fam + ' in an order the game does not use: ' + ids,
    );
    must(
      put.every((b, i) => b.x === spot[0] + (i & 1) * 5 && b.y === spot[1] + (i >> 1) * 5),
      fam + ' pieces out of place',
    );
    must(city.funds === funds - cost, fam + ' was not paid for once');
    editor.undo();
    must(city.buildings.length === before, 'one undo did not take back the four');
  }
  console.log('8. rewards of four buildings: ' + sets + ' sets in the saved cities, ok');
}
