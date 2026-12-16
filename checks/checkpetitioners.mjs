// The petitioners beyond rewards and deals (sim/advisers/petitioners.js;
// docs/ui/PETITIONS-NOTES.md, "Petitions beyond rewards and deals"):
//  1. The settings: PetitionerManager.ini's ordinance figures and the advisers' petition figures
//     are read from the game's files and agree with the defaults kept from the game's code.
//  2. The queue (SIMADV.DLL 0x100208ac, 0x100240ab): a held petition no adviser asks for again
//     leaves at the next week's turn; one asked for again stays; a timed one leaves after its
//     weeks; a kept one stays; one of a number already queued is not filed again.
//  3. The answers (0x1002096a): an ordinance's yes passes or repeals it and its petition stays for
//     good; Vinnie's fundraiser pays $100,000; the strikers' yes raises funding to 110%; the toxic
//     waste protest's yes locks the factory again; anything else does nothing.
//  4. The ordinance petitions: one in a hundred a week while the test passes.
//  5. Each adviser's petitions from what its look saw, by the game's tests.
//  6. The neighbours' petitions: an offer comes with its petitioner, whose yes takes it; a deal
//     bought by for over two years brings its complaint, whose yes ends it; Discuss Deal shows a
//     deal's terms with the deal's own figures in the words; a cut connection leaves a notice.
//  7. Two years of Farmsville with all seven advisers: petitioners come, none of them stays in the
//     queue unwanted, and nothing fails.
// usage: node checks/checkpetitioners.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { money } from '../src/edit/tables.js';
import { dealMarks, petitionWords } from '../src/game/advisers/petition-layout.js';
import {
  COMPLAINT_PETITIONS,
  CUT_PETITIONS,
  FUNDRAISER,
  OFFER_PETITIONS,
  ORDINANCE_ANSWER,
  ORDINANCE_PETITIONS,
  PETITION_HELD,
  PETITION_KEPT,
  PETITION_TIMED,
  RAISE_TO,
  TERMS_PETITIONS,
  TOXIC_KIND,
  TOXIC_PROTEST,
  dealPetition,
  petitionKey,
  readPetitionSettings,
} from '../src/sim/advisers/petitioners.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i);
const open = (word) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  return { city, editor, sim };
};
// The chance behind the petitions held at "always" (0) or "never" (the most).
const always = (sim) => {
  sim.petitionRandom = () => 0;
};
const never = (sim) => {
  sim.petitionRandom = (n) => n - 1;
};
const numbers = (sim) => sim.petitionQueue.map((one) => one.number);
const fresh = (sim) => {
  sim.petitionQueue = [];
  sim.petitions = sim.petitions.filter((p) => typeof p.fam !== 'string');
};

// ----- 1. the settings -----
const read = readPetitionSettings(assets);
const kept = readPetitionSettings(null);
for (const [key, value] of Object.entries(kept.triggers)) {
  must(
    read.triggers[key] === value,
    'PetitionerManager.ini ' + key + ' reads ' + read.triggers[key],
  );
}
for (const [file, figures] of Object.entries(kept.advisers)) {
  must(assets.ini.get(file), 'no ' + file);
  for (const [key, value] of Object.entries(figures)) {
    must(
      read.advisers[file][key] === value,
      file + ' ' + key + ' reads ' + read.advisers[file][key],
    );
  }
}
const figures =
  Object.keys(kept.triggers).length +
  Object.values(kept.advisers).reduce((sum, one) => sum + Object.keys(one).length, 0);
console.log('1. settings: ' + figures + ' figures read from the game files agree with the code');

// ----- 2. the queue -----
const F = open('Farmsville');
const sim = F.sim;
sim.step();
fresh(sim);
sim.petition(0x2f, PETITION_HELD, 12);
must(!sim.petition(0x2f, PETITION_HELD, 12), 'a queued petition filed twice');
sim.petition(0x3b, PETITION_TIMED, 2);
sim.petition(0x12, PETITION_KEPT);
must(
  sim.petitions.some((p) => p.fam === petitionKey(0x2f)),
  'the petitioner is not at the door',
);
sim.petitionWeek();
must(numbers(sim).includes(0x2f), 'a held petition left on the week it was filed');
sim.petitionWeek();
must(!numbers(sim).includes(0x2f), 'a held petition nobody asked for again stayed');
must(!sim.petitions.some((p) => p.fam === petitionKey(0x2f)), 'its petitioner stayed at the door');
sim.petition(0x2f, PETITION_HELD, 12);
for (let week = 0; week < 5; week++) {
  sim.stillWanted(0x2f);
  sim.petitionWeek();
}
must(numbers(sim).includes(0x2f), 'a held petition asked for each week left');
must(!numbers(sim).includes(0x3b), 'a timed petition outlived its weeks');
must(numbers(sim).includes(0x12), 'a kept petition left');
console.log('2. the queue: held, timed and kept petitions come and go by the weekly turn');

// ----- 3. the answers -----
fresh(sim);
const [law, inForce] = ORDINANCE_ANSWER[0x69];
sim.setOrdinance(law, false);
sim.petition(0x69, PETITION_HELD, 120);
must(sim.answer(petitionKey(0x69), true), 'the gambling petition was not waiting');
must(sim.enacted(law) === inForce, 'a yes to the gambling petition did not pass it');
for (let week = 0; week < 130; week++) {
  sim.petitionWeek();
}
must(numbers(sim).includes(0x69), "an answered ordinance's petition left the queue");
must(!sim.answer(petitionKey(0x69), true), 'an answered petition was answered again');
const funds = sim.city.funds;
sim.petition(FUNDRAISER, PETITION_HELD, 12);
sim.answer(petitionKey(FUNDRAISER), true);
must(sim.city.funds === funds + 100000, "Vinnie's fundraiser did not pay $100,000");
sim.setFunding('police', 80);
sim.petition(0xa0, PETITION_HELD, 6);
sim.answer(petitionKey(0xa0), true);
must(
  sim.funding.police === RAISE_TO,
  'the police strike yes left funding at ' + sim.funding.police,
);
const toxic = sim.rewards.get(TOXIC_KIND);
must(toxic, 'no toxic waste factory deal');
toxic.unlocked = true;
sim.petition(TOXIC_PROTEST, PETITION_HELD, 24);
sim.answer(petitionKey(TOXIC_PROTEST), true);
must(!toxic.unlocked, "the toxic waste protest's yes left the factory unlocked");
const before = sim.city.funds;
sim.petition(0x2f, PETITION_HELD, 12);
sim.answer(petitionKey(0x2f), true);
must(sim.city.funds === before, 'a petition whose yes does nothing changed the funds');
console.log(
  '3. answers: ordinance passed and kept, $100,000, funding to 110%, factory locked again',
);

// ----- 4. the ordinance petitions -----
fresh(sim);
never(sim);
must(sim.ordinancePetitions().length === 0, 'ordinance petitions came at no chance');
always(sim);
const came = sim.ordinancePetitions();
must(came.length > 0, 'no ordinance petition came at full chance');
const known = new Set(ORDINANCE_PETITIONS.flatMap((rule) => [rule.on, rule.off]));
must(
  came.every((n) => known.has(n)),
  'an ordinance petition not in the table: ' + came.map((n) => n.toString(16)),
);
must(sim.ordinancePetitions().length === 0, 'ordinance petitions filed twice');
console.log('4. ordinance petitions: ' + came.length + ' at full chance in Farmsville, none twice');

// ----- 5. each adviser's petitions -----
const expect = (what, run, wanted) => {
  fresh(sim);
  always(sim);
  run();
  const got = numbers(sim);
  must(
    wanted.every((n) => got.includes(n)) && got.every((n) => wanted.includes(n)),
    what + ': ' + got.map((n) => n.toString(16)) + ' not ' + wanted.map((n) => n.toString(16)),
  );
};
const effect = (r, c, i) => ({ r, c, i });
const budget = {
  pop: 5000,
  funds: 10000,
  low: 1500,
  effect: effect(0, 0, 0),
  industryDemand: 0,
  toxicOffered: false,
  toxicBuilt: false,
  casinoBuilt: false,
};
expect(
  'Budget, taxes fine',
  () => sim.financePetitions({ ...budget, effect: effect(900, 900, 900) }),
  [],
);
expect(
  'Budget, every tax a burden',
  () => sim.financePetitions({ ...budget, effect: effect(-2000, -1500, -2500) }),
  [0x5a, 0x5c, 0x60],
);
expect(
  'Budget, industry heavy but not the worst, demand failing',
  () => sim.financePetitions({ ...budget, effect: effect(-3000, 600, -2000), industryDemand: -10 }),
  [0x5d, 0x60],
);
expect(
  'Budget, rich and taxes slowing growth',
  () => sim.financePetitions({ ...budget, effect: effect(100, -10, 100) }),
  [0x59, 0x5b, 0x5f],
);
expect(
  'Budget, toxic waste factory taken, casino built',
  () =>
    sim.financePetitions({
      ...budget,
      effect: effect(900, 900, 900),
      toxicOffered: true,
      casinoBuilt: true,
    }),
  [TOXIC_PROTEST, 0xd5],
);
const planner = {
  pop: 30000,
  commerceCap: 0,
  airports: 1,
  farms: 0,
  highTech: 0,
  industry: 10,
  eq: 90,
  aura: 50,
  zoned: { r: 0, c: 0, i: 0 },
  demand: { r: 0, c: 0, i: 0 },
  average: { r: 0, c: 0, i: 0 },
  parks: 100,
  built: 500,
  area: 16384,
};
expect('Planner, nothing wanted', () => sim.plannerPetitions(planner), []);
expect(
  'Planner, commerce capped with no airport, shops and homes wanted',
  () =>
    sim.plannerPetitions({
      ...planner,
      airports: 0,
      commerceCap: 90,
      zoned: { r: 50, c: 50, i: 0 },
      demand: { r: 60, c: 60, i: 0 },
      average: { r: 60, c: 60, i: 0 },
    }),
  [0x1b, 0x29, 0x2a, 0x2f],
);
expect(
  'Planner, educated, high-tech, built over, gloomy',
  () =>
    sim.plannerPetitions({ ...planner, eq: 130, highTech: 8, aura: 10, built: 9000, parks: 10 }),
  [0x27, 0x28, 0x49, 0x4a],
);
const transport = {
  pop: 5000,
  year: 2000,
  strike: false,
  unrest: false,
  roadTraffic: 0,
  railTraffic: 0,
  rails: 0,
  subway: 0,
  busStops: 0,
  trainStations: 0,
  subwayStations: 0,
  joinedStations: 0,
  carpool: false,
  guards: false,
};
expect('Transportation, quiet roads', () => sim.transportPetitions(transport), []);
expect(
  'Transportation, jammed roads, no transit, strike',
  () => sim.transportPetitions({ ...transport, roadTraffic: 200, strike: true }),
  [0xa4, 0x72, 0x74, 0xf, 0x15].concat(
    sim.laws.get('altDays') && sim.laws.get('altDays').offered && !sim.laws.get('altDays').on
      ? [0xd8]
      : [],
  ),
);
expect(
  'Transportation, crowded trains and subways',
  () =>
    sim.transportPetitions({
      ...transport,
      year: 1910,
      railTraffic: 200,
      rails: 10,
      subway: 10,
      trainStations: 3,
      subwayStations: 3,
    }),
  [0xd, 0x16, 0x1a],
);
const utilities = {
  pop: 5000,
  buyingPower: false,
  buyingWater: false,
  own: 1000,
  wanted: 100,
  dark: 0,
  powered: 100,
  waterOwn: 1000,
  waterUsed: 100,
  waterBuildings: 100,
  dry: 0,
  saveWater: false,
  wasteToEnergy: 0,
  wasteToEnergyInvented: false,
};
expect('Utilities, plenty', () => sim.utilitiesPetitions(utilities, {}), []);
expect(
  'Utilities, no water, garbage, blackouts',
  () =>
    sim.utilitiesPetitions(
      { ...utilities, waterOwn: 0, waterUsed: 0, own: 100, wanted: 100 },
      {
        garbageProblem: true,
      },
    ),
  [0x3d, 0x43, 0x53],
);
expect(
  'Utilities, water all used, dark buildings',
  () => sim.utilitiesPetitions({ ...utilities, waterUsed: 1000, dry: 20, dark: 40 }, {}),
  [0x4d, 0x50],
);
console.log("5. the advisers: Budget, City Planner, Transportation, Utilities by the game's tests");

// ----- 6. the neighbours' petitions -----
fresh(sim);
const all = sim.city.neighbors;
must(all, 'Farmsville has no neighbours');
all.offers = [];
const offer = sim.termsOf(0, 2);
all.offers.push(offer);
sim.dealPetitions({ ended: [] });
const asked = numbers(sim).find((n) => OFFER_PETITIONS[2].includes(n));
must(asked, 'a water offer came with no petitioner');
const item = sim.petitionItem(petitionKey(asked));
must(item && item.deal === offer, "the offer's petitioner does not speak of the offer");
const words = petitionWords(
  '%NEIGHBOR% sells at %Y%, at least %W%, penalty %Z%',
  { city: 'Farmsville' },
  '',
  dealMarks(item.deal, money),
);
must(
  words ===
    offer.name +
      ' sells at ' +
      money(offer.rate) +
      ', at least ' +
      money(offer.least) +
      ', penalty ' +
      money(offer.penalty),
  'the deal marks: ' + words,
);
sim.answer(petitionKey(asked), true);
const deal = sim.dealOf(2);
must(deal, "the offer's yes made no deal");
must(!numbers(sim).includes(asked), "the offer's petition stayed after its answer");
deal.months = 30;
sim.dealPetitions({ ended: [] });
must(numbers(sim).includes(COMPLAINT_PETITIONS[2]), 'no complaint after 30 months of buying water');
const key = sim.discussDeal(2);
must(key === petitionKey(TERMS_PETITIONS[2]), 'Discuss Deal did not show the terms: ' + key);
must(sim.petitionItem(key).deal === deal, 'the terms do not speak of the deal');
sim.answer(petitionKey(COMPLAINT_PETITIONS[2]), true);
must(!sim.dealOf(2), "the complaint's yes did not end the deal");
sim.dealPetitions({ ended: [{ ...deal, cut: true }] });
must(numbers(sim).includes(CUT_PETITIONS[2]), 'a cut water deal left no notice');
must(dealPetition(CUT_PETITIONS[2]).is === 'ended', 'the notice is not known as one');
console.log('6. neighbours: offer taken, complaint after 30 months ends the deal, terms, notice');

// ----- 7. two years of Farmsville -----
const T = open('Farmsville');
const filed = new Map();
const file = T.sim.petition.bind(T.sim);
T.sim.petition = (number, keep, life) => {
  const ok = file(number, keep, life);
  if (ok) {
    filed.set(number, (filed.get(number) || 0) + 1);
  }
  return ok;
};
for (let day = 0; day < 730; day++) {
  T.sim.step();
}
must(filed.size > 3, 'only ' + filed.size + ' kinds of petition in two years of Farmsville');
for (const one of T.sim.petitionQueue) {
  must(
    one.keep !== PETITION_HELD || one.answered || one.wanted || one.age <= 1,
    'petition ' + one.number.toString(16) + ' stays unwanted',
  );
}
for (const p of T.sim.petitions) {
  must(
    typeof p.fam !== 'string' || T.sim.queued(p.number),
    'petitioner ' + p.fam + ' at the door with nothing in the queue',
  );
}
console.log(
  '7. two years of Farmsville: ' +
    [...filed].map(([n, c]) => '0x' + n.toString(16) + ' x' + c).join(', '),
);
console.log('petitioners: all checks passed');
