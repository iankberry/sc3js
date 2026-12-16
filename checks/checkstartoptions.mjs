// Starter Town Options and Real City Terrain Options (gap piece 6, docs/ui/NEW-CITY-NOTES.md):
// the choices of the New City Options window's modes 2 and 3 put on a starter town or a terrain
// as the game's loader puts them (city/new-city.js applyStartChoices), in every starter town and
// terrain of the game's folder:
//  1. The names and the two switches are the city's, read back from the file it saves.
//  2. The start money is the difficulty's; on Hard it is borrowed as the city starts (the funds put
//     at nothing, then one loan of $10,000 paid into them), as a new city's is.
//  3. A terrain starts on 1 January of the year chosen, founded that year; a starter town keeps
//     its own date.
//  4. The add-on sets are the file's whatever the window chose: the game's load starts again from
//     its own sets and takes the file's record (SIMINIT 0x10009e1f), so the choice is lost.
//  5. Nothing else of the file changes: the city saved and read again is the same city.
// usage: node checks/checkstartoptions.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dateOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { START_FUNDS, applyStartChoices } from '../src/city/new-city.js';
import { Editor } from '../src/edit/editor.js';
import { chosenSets } from '../src/game/start/new-city-layout.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker, must } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let fails = 0;
const check = checker('json', () => fails++);
const assets = loadAssets(GAME);
const folder = (name) => {
  const dir = path.join(GAME, 'Cities', name);
  return fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => /\.(st3|sct)$/i.test(f))
        .sort()
        .map((f) => path.join(dir, f))
    : [];
};
const towns = folder('StarterTowns');
const terrains = folder('Terrains');
must(towns.length >= 5 && terrains.length >= 5, 'no starter towns or terrains under ' + GAME);

const read = (file) => new City(new Uint8Array(fs.readFileSync(file)));
const again = (city) => new City(city.toFile());
const SETS = chosenSets({ landscape: 3, trees: 4, buildings: 1 });
const NONE = { building: null, flora: null, landscape: null };

const bad = [];
let hardLoans = 0;
let dated = 0;
let kept = 0;
for (const [i, file] of [...towns, ...terrains].entries()) {
  const terrain = /\.sct$/i.test(file);
  const name = path.basename(file);
  const difficulty = (i % 3) + 1;
  const year = [1900, 1950, 2000][i % 3];
  const choice = {
    name: 'Optionville ' + i,
    mayor: 'Mayor ' + i,
    difficulty,
    year,
    disasters: i % 2 === 0,
    autoBudget: i % 2 === 1,
    sets: i % 2 === 0 ? SETS : NONE,
  };
  const before = read(file);
  const city = read(file);
  applyStartChoices(city, choice, terrain);
  const back = again(city);
  const said = back.choices;
  if (
    !said ||
    said.name !== choice.name ||
    said.mayor !== choice.mayor ||
    said.disasters !== choice.disasters ||
    said.autoBudget !== choice.autoBudget
  ) {
    bad.push(name + ': names or switches ' + JSON.stringify(said));
  }
  if (back.funds !== START_FUNDS[difficulty]) {
    bad.push(name + ': funds ' + back.funds);
  }
  const d = dateOf(back.day);
  if (terrain) {
    if (d.y !== year || d.m !== 1 || d.d !== 1 || back.founded !== year) {
      bad.push(name + ': date ' + JSON.stringify(d) + ' founded ' + back.founded);
    } else {
      dated++;
    }
  } else if (back.day !== before.day || back.founded !== before.founded) {
    bad.push(name + ': a starter town’s date moved');
  }
  const sets = before.sets;
  if (['building', 'flora', 'landscape'].some((slot) => back.sets[slot] !== sets[slot])) {
    bad.push(name + ': sets ' + JSON.stringify(back.sets));
  }
  // nothing else: the map, the buildings and the networks as the file had them
  if (
    back.N !== before.N ||
    back.buildings.length !== before.buildings.length ||
    back.nets.some((net, k) => net.length !== before.nets[k].length)
  ) {
    bad.push(name + ': the map changed');
  } else {
    kept++;
  }
  // Hard: the start money is borrowed as the simulation starts
  if (difficulty === 3) {
    assets.use(city.sets, city.replacements);
    const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 5 });
    // the funds are put at nothing and the money comes back as the loan, as a loan's does
    const loans = (city.loans && city.loans.list) || [];
    if (
      city.funds !== START_FUNDS[3] ||
      loans.length !== 1 ||
      loans[0].amount !== START_FUNDS[3] ||
      city.loans.borrowed !== START_FUNDS[3]
    ) {
      bad.push(name + ': Hard’s loan ' + JSON.stringify({ funds: city.funds, loans }));
    } else {
      hardLoans++;
    }
    must(sim.ready, "the game's settings were not found");
  }
}
check(
  bad.length === 0 && kept === towns.length + terrains.length,
  'every starter town and terrain takes the window’s names, switches, money and (a terrain) date, and keeps its own sets and the rest',
  bad,
);
check(
  hardLoans > 0 && dated === terrains.length,
  'Hard borrows its start money; every terrain starts on 1 January of the year chosen',
  { hardLoans, dated },
);
console.log(
  'starter towns',
  towns.length,
  '| terrains',
  terrains.length,
  '| Hard loans',
  hardLoans,
  '| terrains dated',
  dated,
);
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
