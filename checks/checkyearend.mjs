// The year's turn without a browser (sim/city-hall/year-end.js, game/advisers/fired-window.js,
// game/advisers/adviser-layout.js; docs/systems/YEAR-END-NOTES.md).
//  1. The year-end Budget (SIMMISC.DLL 0x10008358): the window is due as the year turns unless Auto
//     Budget is on and the funds are not below nothing, and never with the funds at the floor; on
//     Berlin the turn of a year with Auto Budget off says so, with it on and money in hand not.
//  2. Disaster relief (SIMDSTR.DLL 0x1000792e, 0x100083c1): what a disaster destroyed is counted
//     at the game's price and a tile of rubble a tile; nothing is paid while an emergency is on, or
//     for $500 or less; 25% is paid, or 35% with the siren heeded; it goes into the month's relief,
//     the Budget's Disaster Relief row and, as the month turns, the year's books.
//  3. The end of a term (SIMADV.DLL 0x10005052): funds at or below -LOSE_GAME_LEVEL ($100,000)
//     have the Budget adviser file 0xce at the month's look and the step says so; below the floor
//     the city's commands would put the window up again.
//  4. Hard's loan (SIMCITY.DLL 0x10003dfb): a city begun on Hard has its $10,000 as a loan, the
//     funds the same, $100 a month owed; on Easy nothing is borrowed.
//  5. The approval rating (SIMMISC.DLL 0x10002bcb): the city's aura lifted by 127, 0 to 254.
//  6. The window that throws the mayor out: its texts are the game's (0xce ends "one decision
//     left to make"; Load City, Start New City, Exit SimCity 3000), and its pieces sit inside the
//     adviser's window, the bulbs on their plate, the paper above them.
// usage: node checks/checkyearend.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { budgetMoney, rowFigures } from '../src/game/city-hall/budget-layout.js';
import {
  ADVISER_AT,
  FIRED_AT,
  FIRED_CHOICES,
  FIRED_TOPIC,
} from '../src/game/advisers/adviser-layout.js';
import { UiArt } from '../src/gameui/art.js';
import { FUNDS_FLOOR } from '../src/sim/city-hall/year-end.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker, cityFiles } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);
const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i);
const named = (word) => files.find((f) => path.basename(f).startsWith(word));
const readCity = (file) => new City(new Uint8Array(fs.readFileSync(file)));
const assets = loadAssets(root);
const simOf = (city) => {
  assets.use(city.sets);
  return new Sim(city, new Editor(city, assets), { invented: true, seed: 5 });
};
// Runs days until the year turns (1 January), returning that day's step.
const toNewYear = (sim) => {
  for (let n = 0; n < 400; n++) {
    const out = sim.step();
    if (sim.date.m === 1 && sim.date.d === 1) {
      return out;
    }
  }
  return null;
};
// Runs days until a month turns, returning that day's step.
const toMonth = (sim) => {
  for (let n = 0; n < 40; n++) {
    const out = sim.step();
    if (out.month) {
      return out;
    }
  }
  return null;
};

// 1. the year-end Budget
{
  const city = readCity(named('Berlin'));
  const sim = simOf(city);
  const keep = city.funds;
  const due = (funds, auto) => {
    city.funds = funds;
    city.setChoices({ autoBudget: auto });
    return sim.budgetDue();
  };
  check(
    due(50000, false) &&
      !due(50000, true) &&
      due(-10, true) &&
      due(-10, false) &&
      !due(FUNDS_FLOOR, false) &&
      !due(FUNDS_FLOOR - 1, true),
    'the Budget is due unless Auto Budget is on with funds not below nothing, never at the floor',
  );
  city.funds = keep + 1000000;
  city.setChoices({ autoBudget: false });
  const off = toNewYear(sim);
  city.setChoices({ autoBudget: true });
  city.funds += 1000000;
  const on = toNewYear(sim);
  check(
    off && off.budget === true && on && !on.budget && off.paid !== undefined,
    'Berlin: the year turns with Auto Budget off and the window is due; with it on it is not',
    [off && off.budget, on && on.budget],
  );
}

// 2. disaster relief
{
  const city = readCity(named('Berlin'));
  const sim = simOf(city);
  const costs = assets.costs;
  const rubble = costs.special.DemolishRubbleTile;
  const rules = sim.reliefRules();
  check(
    rules.least === 500 && rules.warned === 35 && rules.plain === 25 && rubble === 5,
    'the game’s settings: more than $500 destroyed, 25% or 35% with the siren; rubble $5 a tile',
    [rules, rubble],
  );
  // a priced building: the first of Berlin's buildings the price list has
  const priced = city.buildings.find((b) => costs.place.get(b.fam) > 0 && b.w);
  const zoned = city.buildings.find((b) => !costs.place.has(b.fam) && b.w > 1);
  check(
    priced &&
      sim.wreckCost(priced.fam, priced.w, priced.d) ===
        costs.place.get(priced.fam) + priced.w * priced.d * rubble &&
      zoned &&
      sim.wreckCost(zoned.fam, zoned.w, zoned.d) === zoned.w * zoned.d * rubble,
    'a building is counted at its price and $5 a tile; a zoned building at its rubble alone',
    [priced && priced.fam, zoned && zoned.fam],
  );
  check(
    sim.wreckCost(300) === costs.place.get(300) + rubble,
    'a tile of trees: the Flora price and a tile of rubble',
    sim.wreckCost(300),
  );
  sim.damage = 0;
  sim.reliefNow = 0;
  sim.fires = [{}];
  sim.damage = 10000;
  const held = sim.reliefCheck();
  sim.fires = [];
  const plain = sim.reliefCheck();
  sim.damage = 10000;
  sim.sirenWarned();
  const warned = sim.reliefCheck();
  sim.damage = 500;
  const small = sim.reliefCheck();
  check(
    held === 0 &&
      plain === 2500 &&
      warned === 3500 &&
      small === 0 &&
      sim.damage === 0 &&
      !sim.warned &&
      sim.reliefNow === 6000,
    '$10,000 destroyed: nothing while a fire burns, then $2,500; $3,500 with the siren; nothing for $500',
    [held, plain, warned, small, sim.reliefNow],
  );
  const budget = sim.budget();
  const [, yearRow] = rowFigures(budget, 'relief');
  check(
    budget.estimate.relief === 6000 && yearRow === 6000,
    'the Budget’s Disaster Relief row has the month’s relief for the year’s end (the game’s own sum)',
    [budget.estimate.relief, yearRow, budgetMoney(yearRow)],
  );
  const before = sim.books.relief || 0;
  toMonth(sim);
  const [soFar] = rowFigures(sim.budget(), 'relief');
  check(
    sim.reliefNow === 0 && sim.books.relief === before + 6000 && soFar === sim.books.relief,
    'as the month turns the relief is in the year’s books and the year so far',
    [sim.reliefNow, sim.books.relief, soFar],
  );
  // a building wrecked by a disaster counts; one already a ruin does not
  sim.damage = 0;
  const b = city.buildings.find((x) => costs.place.get(x.fam) > 0 && x.w);
  sim.wrecked(b);
  check(
    sim.damage === sim.wreckCost(b.fam, b.w, b.d),
    'a building a disaster wrecks goes on what was destroyed',
    sim.damage,
  );
}

// 3. the end of a term
{
  const city = readCity(named('Berlin'));
  const sim = simOf(city);
  check(sim.loseLevel() === 100000, 'LOSE_GAME_LEVEL is $100,000', sim.loseLevel());
  city.funds = 20000;
  const fine = toMonth(sim);
  city.funds = -150000;
  const out = toMonth(sim);
  check(
    fine && !fine.fired && out && out.fired === true && sim.outOfOffice(),
    'funds of -$150,000 at the month’s look: the Budget adviser throws the mayor out',
    [fine && fine.fired, out && out.fired],
  );
  city.funds = -99000;
  check(!sim.outOfOffice(), 'above the floor the mayor may stay after a Load put away');
}

// 4. Hard's loan
{
  const hard = readCity(named('Berlin'));
  hard.funds = 10000;
  const loansBefore = hard.loans.list.length;
  hard.newCity = { difficulty: 3, disasters: true, autoBudget: true };
  const sim = simOf(hard);
  const loan = hard.loans.list[hard.loans.list.length - 1];
  check(
    hard.funds === 10000 &&
      hard.loans.list.length === loansBefore + 1 &&
      loan.amount === 10000 &&
      loan.monthly === 100 &&
      loan.owed === 12000 &&
      sim.borrowed() >= 10000,
    'Hard: the $10,000 is a loan, $100 a month, $12,000 in all; the funds are the same',
    [hard.funds, loan],
  );
  simOf(hard);
  check(hard.loans.list.length === loansBefore + 1, '  borrowed once only');
  const easy = readCity(named('Berlin'));
  easy.funds = 50000;
  const easyBefore = easy.loans.list.length;
  easy.newCity = { difficulty: 1, disasters: true, autoBudget: true };
  simOf(easy);
  check(easy.funds === 50000 && easy.loans.list.length === easyBefore, 'Easy: nothing borrowed');
}

// 5. the approval rating
{
  const city = readCity(named('Berlin'));
  const sim = simOf(city);
  toMonth(sim);
  const rating = sim.approval();
  check(
    Number.isInteger(rating) && rating >= 0 && rating <= 254 && rating === sim.cityAura() + 127,
    'the approval rating is the city’s aura + 127, within 0 to 254',
    rating,
  );
}

// 6. the window
{
  const art = new UiArt();
  for (const folder of ['Apps/Res/Text/ENGLISH', 'Apps/Res/UI/Shared']) {
    for (const name of fs.readdirSync(path.join(root, folder))) {
      const file = 'game/' + folder + '/' + name;
      if (UiArt.wants(file)) {
        art.addFile(file, new Uint8Array(fs.readFileSync(path.join(root, folder, name))));
      }
    }
  }
  const heading = art.text('sc3stringsadvisorheading', FIRED_TOPIC) || '';
  const message = art.text('sc3stringsadvisormessage', FIRED_TOPIC) || '';
  check(
    /fired/i.test(heading) && /one decision left to make\.?\s*$/i.test(message),
    'topic 0xce is "YOU\'RE FIRED!", ending "You have one decision left to make."',
    [heading, message.slice(-60)],
  );
  const words = FIRED_CHOICES.map(({ text }) => art.text(...text));
  check(
    words.every((w, k) => w && w.replace(/&/g, '') === FIRED_CHOICES[k].fallback),
    'the three choices’ words are the game’s: Load City, Start New City, Exit SimCity 3000',
    words,
  );
  const [px, py, pw, ph] = FIRED_AT.plate;
  const [qx, qy, qw, qh] = FIRED_AT.paper;
  const inside = (x, y, w, h, X, Y, W, H) => x >= X && y >= Y && x + w <= X + W && y + h <= Y + H;
  check(
    FIRED_AT.bulbs.every(([x, y]) => inside(x, y, 26, 25, px, py, pw, ph)) &&
      qy + qh < py &&
      qx === ADVISER_AT.paper[0] &&
      qw === ADVISER_AT.paper[2] &&
      py + ph === ADVISER_AT.paper[1] + ADVISER_AT.paper[3] &&
      inside(px, py, pw, ph, 0, 0, ADVISER_AT.w, ADVISER_AT.h),
    'the bulbs sit on their plate below a shorter paper, all inside the adviser’s window',
    FIRED_AT,
  );
}

console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
