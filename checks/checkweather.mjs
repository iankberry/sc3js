// The weather layer without a browser (sim/environment/weather.js; docs/systems/WEATHER-NOTES.md).
//  1. The season of each month (SIMMISC.DLL 0x1001b6e7, 0x1001b6f4): January to March are season 0,
//     and so on; south of the equator the month is turned half a year first, June and July
//     falling in season 0 by C's division.
//  2. The layer's turn (0x1001b4bb) with a clock of its own: as the city begins the season is read
//     and nothing is sent; when the season changes after a month of 16 real seconds or more, winter
//     sends 2, spring 1, summer and autumn 0; within a season nothing is sent.
//  3. A month of less than 16 seconds: the change of season sends 0 only when there was weather
//     to take away.
//  4. The city's place is north (130, 37), as the game never sets it.
//  5. The simulation's month runs the turn: on a city, the first of a month in a new season gives
//     the step's `weather`, and a city written and read again opens with none (the layer keeps
//     nothing in the file).
// usage: node checks/checkweather.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { dayOf, dateOf } from '../src/city/calendar.js';
import { Editor } from '../src/edit/editor.js';
import { Sim } from '../src/sim/sim.js';
import {
  WEATHER_GAP_MS,
  WEATHER_NONE,
  WEATHER_PLACE,
  WEATHER_SPRING,
  WEATHER_WINTER,
  weatherSeason,
  weathering,
} from '../src/sim/environment/weather.js';
import { loadAssets } from './render-node.mjs';
import { checker, cityFiles } from './kit.mjs';

const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('json', () => failures++);

// 1. seasons
const north = Array.from({ length: 12 }, (_, i) => weatherSeason(i + 1, false));
check(
  north.join() === '0,0,0,1,1,1,2,2,2,3,3,3',
  'north of the equator: January to March season 0, April to June 1, July to September 2, the rest 3',
  north,
);
const south = Array.from({ length: 12 }, (_, i) => weatherSeason(i + 1, true));
check(
  south.join() === '2,2,2,3,3,0,0,0,0,1,1,1',
  'south of the equator the month is turned half a year (June and July in season 0)',
  south,
);

// A stand-in for the simulation: the layer's methods, a day and a clock of its own.
function layer(day, stepMs) {
  const t = { day, now: 0, sent: [], stepMs };
  Object.defineProperty(t, 'date', { get: () => dateOf(t.day) });
  Object.assign(t, weathering);
  t.startWeather(() => t.now);
  // a month's turn: the days of the month go by, `stepMs` of real time each
  t.month = () => {
    const { y, m } = t.date;
    const next = m === 12 ? dayOf(y + 1, 1, 1) : dayOf(y, m + 1, 1);
    t.now += (next - t.day) * t.stepMs;
    t.day = next;
    const s = t.weatherTurn();
    t.sent.push([t.date.m, s]);
    return s;
  };
  return t;
}

// 2. a slow month (a second a day: about 30 seconds)
{
  const t = layer(dayOf(2000, 11, 15), 1000);
  check(
    t.weather.state === WEATHER_NONE && t.weather.season === 3,
    'as the city begins (15 November): the season is read, no weather',
    t.weather,
  );
  for (let n = 0; n < 12; n++) {
    t.month();
  }
  const want = [
    [12, undefined],
    [1, WEATHER_WINTER],
    [2, undefined],
    [3, undefined],
    [4, WEATHER_SPRING],
    [5, undefined],
    [6, undefined],
    [7, WEATHER_NONE],
    [8, undefined],
    [9, undefined],
    [10, WEATHER_NONE],
    [11, undefined],
  ];
  check(
    JSON.stringify(t.sent) === JSON.stringify(want),
    'months of 30 seconds: winter sends 2 on 1 January, spring 1 on 1 April, 0 on 1 July and 1 October, nothing within a season',
    t.sent,
  );
}

// 3. a fast month (a tenth of a second a day)
{
  const t = layer(dayOf(2000, 11, 15), 100);
  for (let n = 0; n < 12; n++) {
    t.month();
  }
  check(
    t.sent.every(([, s]) => s === undefined) && t.weather.state === WEATHER_NONE,
    'months of 3 seconds: no weather all year, and nothing sent while there is none',
    t.sent,
  );
  // weather from a slow December, then a March of under 16 seconds as the season changes
  const u = layer(dayOf(2000, 12, 15), 1000);
  u.month();
  const was = u.weather.state;
  u.month();
  u.stepMs = (WEATHER_GAP_MS - 1000) / 31;
  u.month();
  const sent = u.month();
  check(
    was === WEATHER_WINTER &&
      u.date.m === 4 &&
      sent === WEATHER_NONE &&
      u.weather.state === WEATHER_NONE,
    'winter from a slow December; after a March of under 16 seconds, on 1 April the winter is taken away (0 sent), not spring',
    { was, sent, sentAll: u.sent },
  );
}

// 4. the place
{
  const t = layer(dayOf(2000, 1, 1), 1000);
  check(
    t.weather.place.join() === WEATHER_PLACE.join() &&
      WEATHER_PLACE.join() === '130,37' &&
      !t.south(),
    'the city’s place is the game’s 130, 37: north of the equator',
    t.weather.place,
  );
}

// 5. the simulation's month on a city
{
  const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i).sort(
    (a, b) => fs.statSync(a).size - fs.statSync(b).size,
  );
  const file = files[0];
  const assets = loadAssets(root);
  const city = new City(new Uint8Array(fs.readFileSync(file)));
  assets.use(city.sets);
  // the day before a new season's month, with a real clock of 2 seconds a day
  let now = 0;
  const { y, m } = dateOf(city.day || dayOf(2000, 1, 1));
  const season = weatherSeason(m, false);
  const nextSeasonMonth = ((season + 1) % 4) * 3 + 1;
  const ny = nextSeasonMonth === 1 ? y + 1 : y;
  city.day = dayOf(ny, nextSeasonMonth, 1) - 1;
  const sim = new Sim(city, new Editor(city, assets), {
    invented: true,
    seed: 3,
    clock: () => now,
  });
  check(
    sim.weather.state === WEATHER_NONE,
    path.basename(file) + ': opens with no weather',
    sim.weather,
  );
  now += 20000;
  const out = sim.step();
  const expect = nextSeasonMonth === 1 ? 2 : nextSeasonMonth === 4 ? 1 : 0;
  check(
    out.month && out.weather === expect && sim.weather.state === expect,
    'the step that turns the month into a new season (' +
      nextSeasonMonth +
      '/' +
      ny +
      ') after 20 seconds gives its weather ' +
      expect,
    { month: out.month, weather: out.weather, date: sim.date },
  );
  const again = new City(city.toFile());
  assets.use(again.sets);
  const reread = new Sim(again, new Editor(again, assets), {
    invented: true,
    seed: 3,
    clock: () => now,
  });
  check(
    reread.weather.state === WEATHER_NONE,
    'a city written and read again opens with no weather (the layer keeps nothing in the file)',
    reread.weather,
  );
}

console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
