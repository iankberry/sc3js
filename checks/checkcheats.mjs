// The cheat box and its cheats (sim/city-hall/cheats.js, game/settings/cheat-box.js;
// docs/ui/CHEATS-NOTES.md), without a browser:
//  1. The list: every cheat's words are a string of one of the game's programs, the box's key is
//     the game's command 40, and its picture is in the game's files.
//  2. The match (SC3U 0x46ac89): small letters and capitals alike, the line must start with the
//     words, the first in the list wins; atoi reads the number after them.
//  3. The ticker's words: each puts up a line of the triggered table that the ticker's settings
//     give a queue, the exact capitals their other line, "simon says" the rest of the line.
//  4. The city's cheats, each on a saved city: free building, the funds' floor, every ordinance
//     on offer, forced advice and petitions (Maria and Randall answering each other's words),
//     Vinnie, the building windows opened, every deal offered, clean industry, the swarms of
//     locusts and saucers, the ground moved and the salt water worked out again.
//  5. Our list of cheats (game/settings/cheat-list-layout.js): every cheat in it once, each row's
//     line (with a number or words after it where it asks) typing its own cheat, the capitals their
//     other headline, and how a cheat stands read from the simulation.
// Texts are named by table and number, never quoted.
// usage: node checks/checkcheats.mjs [game folder]  (default: game/ at the top of the repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { buildingRows } from '../src/game/buildings/building-lists.js';
import { CHEAT_GROUPS, cheatLine, cheatState } from '../src/game/settings/cheat-list-layout.js';
import { TICKER_DATA, newsKey, readTickerData } from '../src/game/news/newscast.js';
import { UI_FILE, UiArt } from '../src/gameui/art.js';
import {
  CASTLE_KIND,
  CHEAT_HEADLINES,
  CHEAT_LIST,
  cAtoi,
  cheatHeadline,
  matchCheat,
} from '../src/sim/city-hall/cheats.js';
import { FUNDRAISER } from '../src/sim/advisers/petitioners.js';
import { CASINO_KIND } from '../src/sim/city-hall/rewards.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker, cityFiles } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let failed = 0;
const check = checker('json', () => failed++);
const hex = (n) => '0x' + (n >>> 0).toString(16);

// ----- 1. the list -----
const PROGRAMS = [
  'SC3U.exe',
  'SIMMISC.DLL',
  'SIMADV.DLL',
  'SIMDSTR.DLL',
  'SimTransit.dll',
  'simvariables.dll',
  'SIMRCI.DLL',
  'SIMSPR.DLL',
  'SIMDIRT.DLL',
];
const programs = PROGRAMS.map((name) => fs.readFileSync(path.join(GAME, 'Apps', name)));
const missing = CHEAT_LIST.filter(
  (cheat) => !programs.some((bytes) => bytes.includes(Buffer.from(cheat.words + '\0', 'latin1'))),
);
check(
  missing.length === 0,
  'every one of the ' + CHEAT_LIST.length + ' cheats is a string of the game’s programs',
  missing.map((cheat) => hex(cheat.id)),
);
// a cheat whose words start another's must come first in the list or never be reached
const shadowed = [];
CHEAT_LIST.forEach((later, at) => {
  for (const earlier of CHEAT_LIST.slice(0, at)) {
    if (later.words.toLowerCase().startsWith(earlier.words.toLowerCase())) {
      shadowed.push(hex(later.id));
    }
  }
});
check(shadowed.length === 0, 'no cheat is hidden behind one earlier in the list', shadowed);

const art = new UiArt();
for (const folder of ['Apps/Res/UI/Shared', 'Apps/Res/Text/ENGLISH', 'Apps/Res/Hotkeys']) {
  for (const name of fs.readdirSync(path.join(GAME, folder))) {
    const file = 'game/' + folder + '/' + name;
    if (UiArt.wants(file)) {
      art.addFile(file, new Uint8Array(fs.readFileSync(path.join(GAME, folder, name))));
    }
  }
}
const boxKey = art.hotkeys.find((one) => one.command === 40);
check(
  !!boxKey && boxKey.key === 67 && boxKey.ctrl && boxKey.alt && boxKey.shift,
  'the game’s key for command 40 is Ctrl + Alt + Shift + C',
  boxKey,
);
const picture = art.picture(UI_FILE.dialogs, 0xc2bf4643);
check(
  !!picture && picture.w === 72 && picture.h === 72,
  'the box’s picture is in the dialogs’ file, 72 x 72',
  picture && [picture.w, picture.h],
);

// ----- 2. the match -----
const id = (line) => {
  const found = matchCheat(line);
  return found ? found.cheat.id : 0;
};
const byWords = (words) => CHEAT_LIST.find((cheat) => cheat.words === words);
const weak = byWords('I am weak');
const sim3 = byWords('sim');
const simon = byWords('simon says');
check(
  id('i AM WEAK') === weak.id &&
    id('I am weakling') === weak.id &&
    matchCheat('I am weak').exact &&
    !matchCheat('I am weakling').exact &&
    id('I am wea') === 0 &&
    id(' I am weak') === 0,
  'a line matches a cheat whose words it starts with, capitals or not; a shorter one, or one with a space first, matches none',
);
check(
  id('simon says hi') === simon.id &&
    id('simcity') === byWords('simcity').id &&
    id('simple') === sim3.id &&
    id('SIM') === sim3.id,
  'the first in the list wins: simon says and simcity before sim',
);
check(
  cAtoi(' 12') === 12 &&
    cAtoi('-7x') === -7 &&
    cAtoi('ay 12') === 0 &&
    cAtoi('') === 0 &&
    cAtoi('2') === 2,
  'atoi reads spaces, a sign and digits, and nought from anything else',
);

// ----- 3. the ticker's words -----
const assets = loadAssets(GAME);
const data = readTickerData(TICKER_DATA.map((name) => assets.ini.get(name) || []));
const tickerWords = CHEAT_LIST.filter((cheat) => cheat.does === 'ticker' || cheat.does === 'simon');
const lines = new Set();
for (const cheat of tickerWords) {
  for (const n of cheat.more.filter((one) => typeof one === 'number')) {
    lines.add(n);
  }
}
const lineless = [...lines].filter((n) => {
  const line = data.get(newsKey(CHEAT_HEADLINES, n));
  return !art.text('sc3stringsnewstickertriggered', n) || !line || line.priority < 1;
});
check(
  lineless.length === 0,
  'the ' +
    tickerWords.length +
    ' ticker words put up ' +
    lines.size +
    ' lines of the triggered table, each with words and a queue',
  lineless.map(hex),
);
const fund = byWords('fund');
check(
  cheatHeadline(fund, 'FUND').number === fund.more[1] &&
    cheatHeadline(fund, 'fund').number === fund.more[0] &&
    cheatHeadline(fund, 'FUNDS').number === fund.more[0],
  'a word typed exactly in capitals puts up its other line',
);
const said = cheatHeadline(simon, 'simon says Hello there');
check(
  said.number === simon.more[0] && said.words === 'Hello there',
  'simon says puts the rest of the line on the ticker',
  said,
);

// ----- 4. the city's cheats -----
// the saved cities, and the terrains with them
const maps = [];
maps.push(...cityFiles(path.join(GAME, 'Cities'), /\.sc[3t]$/i));
const cities = maps.filter((p) => /\.sc3$/i.test(p));
const open = (word) => {
  const f = cities.find((p) => path.basename(p).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  return { city, editor, sim };
};
const type = (sim, line) => sim.useCheat(matchCheat(line).cheat, line);

{
  const { editor, sim } = open('Farmsville');
  const fam = [...assets.costs.place.keys()].find((one) => assets.costs.place.get(one) > 0);
  const before = [editor.placing(fam), editor.special('Demolish')];
  type(sim, 'I am weak');
  const free = [editor.placing(fam), editor.special('Demolish')];
  type(sim, 'i am weak');
  const again = [editor.placing(fam), editor.special('Demolish')];
  check(
    before[0] > 0 &&
      before[1] > 0 &&
      free[0] === 0 &&
      free[1] === 0 &&
      again.join() === before.join(),
    'I am weak makes building and the special costs free, and typed again puts the prices back',
    [before, free, again],
  );

  sim.city.funds = -400000;
  sim.settle();
  const without = sim.city.funds;
  type(sim, 'so sue me');
  sim.city.funds = -400000;
  sim.settle();
  check(
    without <= -100000 && sim.city.funds === -99999,
    'so sue me keeps the funds at -99,999 when the year’s books would leave them lower',
    [without, sim.city.funds],
  );

  const offered = () => [...sim.laws.values()].filter((law) => law.offered).length;
  const fewer = offered();
  type(sim, 'I love red tape');
  check(
    fewer < sim.laws.size && offered() === sim.laws.size,
    'I love red tape puts every ordinance on offer (' + fewer + ' to ' + sim.laws.size + ')',
  );

  type(sim, 'force Mortimer to say 5');
  type(sim, 'force Maria to say 12');
  type(sim, 'force Randall to say 9');
  check(
    sim.forcedTopics.finance.join() === '5' &&
      sim.forcedTopics.safety.join() === '0,12' &&
      sim.forcedTopics.health.join() === '2,9',
    'the force cheats: Maria’s and Randall’s share a number, so each reads the other’s line at its own words’ length',
    sim.forcedTopics,
  );
  sim.adviserMonth();
  check(
    sim.hasTopic('finance', 5) && sim.hasTopic('safety', 12) && sim.hasTopic('health', 9),
    'the advisers file the numbers they were told to at the end of their look',
  );
  type(sim, 'force petitioners to say 77');
  sim.petitionWeek();
  const filed = !!sim.queued(77);
  type(sim, 'stop forcing advice');
  check(
    filed && Object.keys(sim.forcedTopics).length === 0 && sim.forcedPetitions.length === 0,
    'the petitioners file theirs at the week’s turn; stop forcing advice empties every list',
  );
  const castle = sim.rewards.get(CASTLE_KIND);
  castle.unlocked = false;
  type(sim, 'zyxwvu');
  const shutBefore = castle.unlocked;
  type(sim, 'call cousin Vinnie');
  check(!!sim.queued(FUNDRAISER), 'call cousin Vinnie brings Vinnie’s petition to the queue');
  const funds = sim.city.funds;
  sim.answerPetition('p' + FUNDRAISER, false);
  type(sim, 'zyxwvu');
  const listed = buildingRows('rewards', editor, sim).some(({ item }) => item.fam === CASTLE_KIND);
  check(
    !shutBefore && castle.unlocked && listed && sim.city.funds === funds,
    'zyxwvu unlocks the Castle into the Rewards window, only once the mayor said no to Vinnie',
    [shutBefore, castle.unlocked, listed],
  );
}

{
  const { editor, sim } = open('Farmsville');
  for (const list of sim.inventions.advisers) {
    for (const item of list) {
      item.available = false;
    }
  }
  sim.inventedBy = null;
  const counts = () => ['power', 'water', 'waste'].map((k) => buildingRows(k, editor, sim).length);
  const shut = counts();
  type(sim, 'power to the masses');
  type(sim, 'water in the desert');
  type(sim, 'garbage in, garbage out');
  const opened = counts();
  const plant = sim.inventions.advisers.flat().find((item) => item.section === 'POWER_BUILDINGS');
  check(
    shut.every((n) => n === 0) &&
      opened.every((n) => n > 0) &&
      sim.whyNotInvented(plant.kinds[0]) === null,
    'the three building cheats list every building of their windows, invented or not (' +
      opened.join(', ') +
      ')',
    [shut, opened],
  );

  for (const item of sim.rewards.values()) {
    item.unlocked = false;
  }
  const none = buildingRows('rewards', editor, sim).length;
  type(sim, 'pay tribute to your king');
  const rows = buildingRows('rewards', editor, sim);
  const rewardRows = rows.every(({ item }) => !sim.rewards.get(item.fam).deal);
  check(
    none === 0 && rows.length > 0 && rewardRows,
    'pay tribute to your king lists every reward not built, and no deal (' + rows.length + ')',
    [none, rows.length],
  );

  sim.city.funds = 10000000;
  for (const item of sim.rewards.values()) {
    item.offered = item.deal ? true : item.offered;
  }
  sim.lowMonths = 0;
  const without = sim.dealMonth();
  type(sim, "let's make a deal");
  const came = [].concat(sim.dealMonth() || []);
  const casino = came.some((p) => p.fam === CASINO_KIND);
  check(
    !without &&
      came.length > 0 &&
      came.every((p) => {
        const item = sim.rewards.get(p.fam);
        return item.deal && sim.date.y >= item.from;
      }) &&
      casino === sim.enacted('gambling'),
    "let's make a deal offers every deal due with a full treasury (" +
      came.length +
      '), the casino only with gambling legal',
    [!!without, came.length, casino],
  );
  const twice = [].concat(sim.dealMonth() || []);
  check(twice.length === 0, 'a deal already at the door is not offered again');
}

{
  const { sim } = open('Farmsville');
  let zone = 0;
  for (let z = 1; z < 16 && !zone; z++) {
    const dev = sim.developerOf(z);
    if (dev && dev.kind === 'i') {
      zone = z;
    }
  }
  const dev = sim.developerOf(zone);
  sim.roll = (n) => n - 1;
  const groupOf = (cls) => (cls === null ? null : dev.records.get(cls).group);
  const plain = [];
  const nerds = [];
  for (let value = 0; value < 256; value += 5) {
    plain.push(groupOf(sim.pickIndustry(dev, value, true, 10, 10)));
  }
  type(sim, 'nerdz rool');
  for (let value = 0; value < 256; value += 5) {
    nerds.push(groupOf(sim.pickIndustry(dev, value, true, 10, 10)));
  }
  check(
    plain.includes('D') && nerds.every((g) => g === 'C' || g === null) && nerds.includes('C'),
    'nerdz rool: past the farms the developer builds clean industry every time',
    [plain.join(''), nerds.join('')],
  );
}

{
  const { sim } = open('Farmsville');
  const swarms = () => {
    const plague = { swarms: [] };
    sim.releaseSwarms(plague);
    return plague.swarms.length;
  };
  const saucers = () => {
    const ufo = { kind: 'visit', saucers: [] };
    sim.sendSaucers(ufo);
    return ufo.saucers.length;
  };
  const plain = [swarms(), saucers()];
  type(sim, 'Locust Swarm');
  type(sim, 'UFO Swarm');
  const cheat = [swarms(), saucers()];
  type(sim, 'locust swarm');
  type(sim, 'ufo swarm');
  const back = [swarms(), saucers()];
  check(
    cheat[0] === sim.locustSettings.cheatSwarms &&
      cheat[1] === sim.ufoSettings.cheatSaucers &&
      cheat[0] === 50 &&
      cheat[1] === 50 &&
      plain[0] < 50 &&
      plain[1] < 50 &&
      back.join() === plain.join(),
    'Locust Swarm and UFO Swarm bring the settings’ cheat swarms (50 each), and typed again the usual count',
    [plain, cheat, back],
  );
}

{
  const { city, sim } = open('Farmsville');
  const land = city.land.slice();
  const water = city.water.slice();
  const sea = city.seaLevel();
  type(sim, 'Terrain ten up');
  const up = (h) => Math.max(2, Math.min(253, h + 10));
  let wrong = 0;
  for (let k = 0; k < land.length; k++) {
    wrong += city.land[k] !== up(land[k]) || city.water[k] !== up(water[k]);
  }
  check(
    wrong === 0 && city.seaLevel() === up(sea),
    'Terrain ten up raises every corner’s land and water and the sea by 10, up to 253',
    [wrong, sea, city.seaLevel()],
  );
  type(sim, 'Terrain ten down');
  type(sim, 'Terrain one down');
  type(sim, 'Terrain one up');
  let back = 0;
  for (let k = 0; k < land.length; k++) {
    back += city.land[k] !== Math.max(2, Math.min(253, land[k]));
  }
  check(back === 0, 'ten down, one down and one up bring the ground back where none was clamped');
}

// Salt on, against the salt every saved city and terrain keeps.  The game's rule salts only from coasts: a
// city whose salt runs up a river, or whose sea fills less of an edge, loses it, so the measure is
// that what the rule salts the files have salt too, and how much of theirs it finds again.
{
  let found = 0;
  let lost = 0;
  let made = 0;
  let salty = 0;
  let cleared = true;
  for (const file of maps) {
    const city = new City(new Uint8Array(fs.readFileSync(file)));
    assets.use(city.sets);
    const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 7 });
    const half = city.N >> 1;
    const saved = [];
    for (let sx = 0; sx < half; sx++) {
      for (let sy = 0; sy < half; sy++) {
        saved.push((city.pollutionWord(sx, sy) >>> 30) & 1);
      }
    }
    if (!saved.includes(1)) {
      continue;
    }
    salty++;
    type(sim, 'Salt off');
    for (let sx = 0; sx < half && cleared; sx++) {
      for (let sy = 0; sy < half; sy++) {
        if ((city.pollutionWord(sx, sy) >>> 30) & 1) {
          cleared = false;
        }
      }
    }
    type(sim, 'Salt on');
    let k = 0;
    for (let sx = 0; sx < half; sx++) {
      for (let sy = 0; sy < half; sy++) {
        const now = (city.pollutionWord(sx, sy) >>> 30) & 1;
        const was = saved[k++];
        found += now && was;
        lost += !now && was;
        made += now && !was;
      }
    }
  }
  check(cleared, 'Salt off leaves no water salt');
  check(
    salty > 0 && found > 0 && made <= 0.01 * (found + made),
    'Salt on, on the ' +
      salty +
      ' saved cities and terrains with salt water: of the squares it salts ' +
      ((100 * found) / (found + made)).toFixed(1) +
      '% are salt in the file; it finds ' +
      ((100 * found) / (found + lost)).toFixed(1) +
      '% of the file’s salt',
    [salty, found, lost, made],
  );
}

// ----- 5. our list of cheats -----
{
  const rows = CHEAT_GROUPS.flatMap((group) => group.rows.map((row) => ({ group, row })));
  const listed = rows.map(({ row }) => row.words);
  const twice = listed.filter((words, at) => listed.indexOf(words) !== at);
  const unknown = listed.filter((words) => !byWords(words));
  const left = CHEAT_LIST.filter((cheat) => !listed.includes(cheat.words)).map((c) => c.words);
  check(
    twice.length === 0 && unknown.length === 0 && left.length === 0,
    'our list has each of the ' + CHEAT_LIST.length + ' cheats once, and nothing else',
    { twice, unknown, left },
  );
  const wrong = [];
  for (const { group, row } of rows) {
    const cheat = byWords(row.words);
    const after = row.ask === 'number' ? '12' : row.ask === 'words' ? 'Mayor rules' : '';
    const line = cheatLine(row, after);
    const found = matchCheat(line);
    if (!found || found.cheat !== cheat) {
      wrong.push(line);
    }
    if (row.ask === 'number' && cAtoi(line.slice(cheat.words.length)) !== 12) {
      wrong.push(line + ' (number)');
    }
    if (row.ask === 'words' && cheatHeadline(cheat, line).words !== 'Mayor rules') {
      wrong.push(line + ' (words)');
    }
    if (row.ask && cheatLine(row, '  ') !== row.words) {
      wrong.push(row.words + ' (nothing after)');
    }
    if (row.capitals) {
      const caps = matchCheat(row.capitals);
      const news = caps && cheatHeadline(caps.cheat, row.capitals);
      if (!caps || caps.cheat !== cheat || !news || news.number !== cheat.more[1]) {
        wrong.push(row.capitals);
      }
    }
    if (!group.ticker && !row.about) {
      wrong.push(row.words + ' (no line on what it does)');
    }
    if (!!group.inert !== ['nothing', 'crash'].includes(cheat.does)) {
      wrong.push(row.words + ' (pickable or not)');
    }
  }
  const capitals = CHEAT_LIST.filter((cheat) => cheat.does === 'ticker' && cheat.more.length > 1);
  check(
    wrong.length === 0 &&
      capitals.every((cheat) => rows.some(({ row }) => row.capitals === cheat.more[2])),
    'each row types its own cheat, a number or words after it where it asks; the capitals put up their other line; only what does nothing here cannot be picked',
    wrong,
  );
  const fake = {
    cheatsOn: new Set(['weak', 'power']),
    cheatOn(flag) {
      return this.cheatsOn.has(flag);
    },
    forcedTopics: { transportation: [3, 12], safety: [7] },
    forcedPetitions: [],
    vinnieRefused: false,
    rewards: new Map([[CASTLE_KIND, { unlocked: false }]]),
  };
  const stands = (words) => cheatState(fake, byWords(words));
  const before = [
    stands('I am weak'),
    stands('so sue me'),
    stands('power to the masses'),
    stands('water in the desert'),
    stands('force Moe to say'),
    stands('force Maria to say'),
    stands('force Randall to say'),
    stands('force petitioners to say'),
    stands('zyxwvu'),
    stands('Salt on'),
  ];
  fake.vinnieRefused = true;
  const refused = stands('zyxwvu');
  fake.rewards.get(CASTLE_KIND).unlocked = true;
  const unlocked = stands('zyxwvu');
  check(
    JSON.stringify(before) ===
      JSON.stringify([
        'On',
        'Off',
        'On',
        '',
        'Files 3, 12',
        'Files 7',
        '',
        '',
        'Waits on a no to Vinnie',
        '',
      ]) &&
      refused === 'Vinnie refused' &&
      unlocked === 'Castle unlocked' &&
      cheatState(null, weak) === '',
    'each row says how its cheat stands: switches on or off, flags set, numbers filed, the Castle',
    [before, refused, unlocked],
  );
}

if (failed) {
  console.log(failed + ' failed');
  process.exit(1);
}
console.log('all passed');
