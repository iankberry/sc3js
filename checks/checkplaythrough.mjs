// Play-throughs (docs/systems/SCENARIO-NOTES.md, "Play-throughs"):
// a scripted player wins each of the three tutorials and two challenges, headless, with the port's
// own figures.  The scenarios are written for the game's counts and averages; a goal the port's
// figures could never meet (a land value the city cannot reach, a building family the counts never
// see, an airport that never grows) shows here as a scenario that does not end at rank 1.
//
// Each plan does what a player would: lays lines and zones, builds, bulldozes, reshapes ground,
// sets ordinances and funding, all through the editor and the simulation as the game page does,
// on the scenario's first day.  Then the city runs until the script ends the scenario.  Every step
// of a plan must work (a step refused is a failure: the editor changed under the plan), and the
// scenario must end at rank 1 within its own time.
//  1. Tutorial on Getting Started: a town of roads, zones, a coal plant, a pump, pipes, power
//     lines and an incinerator in the place the script counts.
//  2. Tutorial on Sea and Air: two seaports (the second on a shore levelled first) and two
//     airports, each zoned, piped and grown past the count the script waits for.
//  3. Tutorial on Transportation: three road bridges, two tunnels (offered as the game offers
//     them, by the slope a line ends against), on-ramps at a road under a highway and an
//     interchange, in the boxes the script counts.
//  4. Criminalville: the casino (building 8027, a business deal) bulldozed, the crime ordinances
//     (and the clean-air ones) changed, police funded at the most and 40 police stations where
//     crime is worst; crime under 30, the average land value over 90 and the population over
//     975,000 at the same time.
//  5. Rags To Riches: the crime ordinances (as in Criminalville) and every one against pollution,
//     police funded at the most; a row of buildings cleared and a road run along it to the stadium;
//     every loan the city may take, the 25 coal plants bulldozed and five fusion plants built in
//     their places; police stations where crime is worst while the money lasts; the incinerators,
//     the toxic waste conversion plant, the mines and the factory parking lots bulldozed; crime
//     under 15, the pollution figures' average under 600 and more than eight tiles of road by the
//     stadium at the same time.
// usage: node checks/checkplaythrough.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { readScenario } from '../src/city/scenario.js';
import { Editor } from '../src/edit/editor.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { start } from './spread.mjs';
import { checker } from './kit.mjs';

const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
const folder = path.join(root, 'Cities', 'Scenarios');
const assets = loadAssets(root);

// Building ids (the catalogue's) and families (CitySim.ini's) the plans use.
const COAL_PLANT = 207;
const PUMP = 220;
const POLICE_STATION = 210;
const FUSION_PLANT = 206;
const COAL_FAMILY = 12111;
const CASINO = 8027; // a business deal
const INCINERATOR_FAMILY = 12852;
const SEAPORT_FAMILY = 12330;
const AIRPORT_FAMILY = 12310;
const ROAD_BRIDGE_FAMILY = 16003;
const TUNNEL_FAMILY = 16006;
const RAMP_FAMILY = 17202;
const ROAD_FAMILIES = [16000, 16001];
// the dirtiest air left once the coal plants go: incinerators, waste to energy incinerators, the
// toxic waste conversion plant (a business deal), mines and factory parking lots
const DIRTY_FAMILIES = [12852, 12853, 19001, 8500, 8300];

// Zone codes.
const ZONE = { r: 1, c: 5, i: 9, airport: 14, seaport: 15, landfill: 17 };

// The four straight steps.
const STEPS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

// What a plan works with: the editor and simulation, and short ways to do a player's steps.  Each
// step's result is kept in `done` as [what, ok, detail].
function playerOf(sim) {
  const editor = sim.editor;
  const w = sim.scenario.world;
  const done = [];
  const note = (what, ok, detail = '') => {
    done.push([what, !!ok, String(detail)]);
    return ok;
  };
  const item = (test) => editor.catalogue().find(test);
  const lay = (what, kind, x0, y0, x1, y1) => {
    const line = editor.lineTiles(x0, y0, x1, y1);
    const r =
      kind === 'pipe'
        ? editor.layPipe(line.tiles, line.alongX)
        : editor.layNet(kind, line.tiles, line.alongX);
    return note(what, r.ok, r.ok ? '' : r.why || (r.bad && r.bad[0] && r.bad[0][2]));
  };
  // a line the editor may refuse (a player tries the next place)
  const tryLay = (kind, x0, y0, x1, y1) => {
    const line = editor.lineTiles(x0, y0, x1, y1);
    return editor.layNet(kind, line.tiles, line.alongX).ok;
  };
  const zone = (what, x0, y0, x1, y1, code) => {
    const n = editor.zone(editor.rectTiles(x0, y0, x1, y1), code);
    return note(what, n > 0, n + ' tiles');
  };
  const build = (what, test, x, y) => {
    const why = editor.build(item(test), x, y);
    return note(what, why === null, why || '');
  };
  // a pipe from (x, y) to the nearest pipe already laid: along x, then along y
  const pipeToNearest = (what, x, y) => {
    for (let r = 1; r < 60; r++) {
      for (let j = -r; j <= r; j++) {
        for (let i = -r; i <= r; i++) {
          const px = x + i;
          const py = y + j;
          if (
            Math.max(Math.abs(i), Math.abs(j)) === r &&
            editor.inside(px, py) &&
            editor.pipeAt(px, py)
          ) {
            return lay(what, 'pipe', x, y, px, y) && lay(what, 'pipe', px, y, px, py);
          }
        }
      }
    }
    return note(what, false, 'no pipe near');
  };
  return { editor, sim, w, done, note, item, lay, tryLay, zone, build, pipeToNearest };
}

// ----- the plans -----
// Script tiles count from 1; the boxes below are the script's places less one.
const PLANS = {
  // The script counts roads, a coal plant, power lines, zones, a pump, pipes and an incinerator
  // round the town site, and the people who move in.
  'Tutorial on Getting Started.SNR': {
    days: 400,
    play(p) {
      const { lay, zone, build } = p;
      for (let x = 140; x <= 175; x += 7) {
        lay('road ' + x, 'road', x, 110, x, 124);
      }
      for (let y = 110; y <= 124; y += 7) {
        lay('road ' + y, 'road', 140, y, 175, y);
      }
      const kinds = 'rrrcrirrcri';
      let n = 0;
      for (let y = 111; y < 124; y += 7) {
        for (let x = 141; x < 175; x += 7) {
          const kind = kinds[n++ % kinds.length];
          zone('zone ' + kind, x, y, x + 5, y + 5, ZONE[kind]);
        }
      }
      build('coal plant', (i) => i.id === COAL_PLANT, 168, 128);
      lay('power', 'power', 167, 125, 167, 129);
      lay('power', 'power', 160, 125, 166, 125);
      build('pump', (i) => i.id === PUMP, 145, 129);
      lay('pipe', 'pipe', 145, 128, 145, 110);
      lay('pipe', 'pipe', 140, 117, 175, 117);
      lay('power', 'power', 146, 125, 146, 129);
      lay('power', 'power', 141, 125, 145, 125);
      lay('power', 'power', 147, 129, 152, 129);
      build('incinerator', (i) => i.fam === INCINERATOR_FAMILY, 160, 130);
      lay('road to incinerator', 'road', 159, 124, 159, 133);
      zone('landfill', 163, 133, 165, 134, ZONE.landfill);
    },
  },
  // Goal 1: more than 15 seaport tiles round script (43, 102), then more than 8 round (17, 82);
  // goal 2: more than 23 airport tiles round (109, 44), then more than 16 round (99, 97).
  'Tutorial on Sea and Air.SNR': {
    days: 36 * 31,
    play(p) {
      const { editor, note, zone, pipeToNearest } = p;
      zone('seaport 1', 38, 96, 42, 101, ZONE.seaport);
      pipeToNearest('seaport 1 water', 40, 98);
      // the second site: a road stub cleared and the shore's knuckle levelled from the water down,
      // so that the zone is a flat run along a straight shore
      note('seaport 2 clear', editor.bulldoze(editor.rectTiles(16, 85, 18, 85)) > 0);
      const level = editor.planTerrain('level', [14, 82], [15, 84]);
      note('seaport 2 level', level.ok, level.why);
      if (level.ok) {
        editor.terraform(level);
      }
      zone('seaport 2', 17, 80, 18, 84, ZONE.seaport);
      zone('airport 1', 109, 38, 110, 48, ZONE.airport);
      zone('airport 1', 103, 46, 108, 48, ZONE.airport);
      zone('airport 2', 99, 81, 103, 86, ZONE.airport);
      pipeToNearest('airport 2 water', 101, 83);
    },
    // how far each site grew, against the script's counts (in its own places)
    figures: (w) => ({
      seaport1: w.countFamily(SEAPORT_FAMILY, { x: 42, y: 101, r: 10 }),
      seaport2: w.countFamily(SEAPORT_FAMILY, { x: 16, y: 81, r: 6 }),
      airport1: w.countFamily(AIRPORT_FAMILY, { x: 108, y: 43, r: 5 }),
      airport2: w.countFamily(AIRPORT_FAMILY, { x: 98, y: 96, r: 15 }),
    }),
  },
  // Goal 1: more than 3 road bridge tiles round script (70, 72), (108, 98) and (153, 138); goal 2:
  // a tunnel round (83, 50) and more than one round (133, 62); goal 3: more than 26 ramp tiles
  // round (126, 184) and more than 16 round (140, 93).
  'Tutorial on Transportation.SNR': {
    days: 36 * 31,
    play(p) {
      const { editor, w, note, lay, tryLay } = p;
      lay('bridge 1', 'road', 60, 71, 80, 71);
      // the river at the second and third places has pipes and slopes on some rows: the first row
      // the editor takes
      const row = [98, 99, 100, 101, 102, 96, 95, 94, 93].find((y) =>
        tryLay('road', 102, y, 112, y),
      );
      note('bridge 2', row !== undefined, row);
      const column = [152, 151, 153, 150, 154, 149, 155, 148, 156, 147, 157].find((x) =>
        tryLay('road', x, 130, x, 148),
      );
      note('bridge 3', column !== undefined, column);
      // a tunnel: a short road that ends against a slope steep enough for the game's offer
      const tunnel = (what, cx, cy, r, want) => {
        const box = { x: cx, y: cy, r };
        for (let y = cy - r; y <= cy + r; y++) {
          for (let x = cx - r; x <= cx + r; x++) {
            for (const [dx, dy] of STEPS) {
              const tiles = [
                [x - 2 * dx, y - 2 * dy],
                [x - dx, y - dy],
                [x, y],
              ];
              if (!tiles.every(([tx, ty]) => editor.inside(tx, ty))) {
                continue;
              }
              const plan = editor.planTunnel('road', tiles, dx !== 0);
              if (!plan || !plan.ok) {
                continue;
              }
              const before = w.countFamily(TUNNEL_FAMILY, box);
              editor.layTunnel('road', tiles, dx !== 0);
              const after = w.countFamily(TUNNEL_FAMILY, box);
              if (after >= want) {
                return note(what, true, x + ',' + y);
              }
              if (after === before) {
                editor.undo();
              }
            }
          }
        }
        return note(what, false, 'no slope for a tunnel');
      };
      tunnel('tunnel 1', 82, 49, 3, 1);
      tunnel('tunnel 2', 132, 61, 15, 2);
      // on-ramps (and interchange corners) on every tile of the box that takes one, until the
      // count is past what the script wants
      const ramps = (what, cx, cy, r, over) => {
        const box = { x: cx, y: cy, r };
        for (let y = cy - r; y <= cy + r; y++) {
          for (let x = cx - r; x <= cx + r; x++) {
            if (w.countFamily(RAMP_FAMILY, box) > over) {
              return note(what, true, w.countFamily(RAMP_FAMILY, box));
            }
            editor.layRamp(x, y);
          }
        }
        const n = w.countFamily(RAMP_FAMILY, box);
        return note(what, n > over, n);
      };
      ramps('ramps 1', 125, 183, 6, 26);
      ramps('ramps 2', 139, 92, 6, 16);
    },
    figures: (w) => ({
      bridges: [
        [69, 71, 5],
        [107, 97, 5],
        [152, 137, 8],
      ].map(([x, y, r]) => w.countFamily(ROAD_BRIDGE_FAMILY, { x, y, r })),
      tunnels: [
        [82, 49, 3],
        [132, 61, 15],
      ].map(([x, y, r]) => w.countFamily(TUNNEL_FAMILY, { x, y, r })),
      ramps: [
        [125, 183, 6],
        [139, 92, 6],
      ].map(([x, y, r]) => w.countFamily(RAMP_FAMILY, { x, y, r })),
    }),
  },
  // Goal 1: crime under 30 with no casino (8027); goal 2: the average land value over 90; goal 3:
  // more than 975,000 people.  All three at once ends it at rank 1; five years is the limit.
  Criminalville: {
    file: 'Criminalville.SNR',
    days: 60 * 31,
    play(p) {
      const { sim, editor, note, item } = p;
      const casino = sim.city.buildings.find((b) => b.id === CASINO);
      note('casino', !!casino);
      if (casino) {
        const tiles = editor.rectTiles(
          casino.x,
          casino.y,
          casino.x + casino.w - 1,
          casino.y + casino.d - 1,
        );
        note('bulldoze casino', editor.bulldoze(tiles) > 0);
      }
      // every ordinance that takes crime off, enacted; the one that adds it (gambling), repealed
      for (const [key, amount] of Object.entries(sim.ordSettings.crime)) {
        note((amount < 0 ? 'enact ' : 'repeal ') + key, sim.setOrdinance(key, amount < 0));
      }
      // the ordinances against air, water and garbage pollution, which land value counts
      for (const key of ['cleanAir', 'polluterFee', 'smog', 'lawns', 'tires', 'gas']) {
        note('enact ' + key, sim.setOrdinance(key, true));
      }
      sim.setFunding('police', 120);
      // police stations where crime is worst, on the first tiles they fit
      const crime = sim.services().crime;
      const N = sim.N;
      const worst = [...crime.keys()]
        .filter((i) => crime[i] > 20)
        .sort((a, b) => crime[b] - crime[a] || a - b);
      const station = item((i) => i.id === POLICE_STATION);
      let built = 0;
      for (const i of worst) {
        if (built === 40) {
          break;
        }
        if (editor.build(station, (i % N) - 1, Math.floor(i / N) - 1) === null) {
          built++;
        }
      }
      note('police stations', built === 40, built);
    },
    figures: (w) => ({ crime: w.crime(), landValue: w.landValue(), population: w.population() }),
  },
  // Goal 1: crime under 15; goal 2: the three pollution figures' average under 600; goal 3: more
  // than 8 tiles of road within 4 of the stadium's corner (script place 51, 153).  All three at
  // once ends it at rank 1; three years is the limit, and the stadium must stand.
  'Rags To Riches.SNR': {
    days: 37 * 31,
    play(p) {
      const { sim, editor, note, item, lay, w } = p;
      const city = sim.city;
      for (const [key, amount] of Object.entries(sim.ordSettings.crime)) {
        note((amount < 0 ? 'enact ' : 'repeal ') + key, sim.setOrdinance(key, amount < 0));
      }
      for (const key of [
        'cleanAir',
        'polluterFee',
        'smog',
        'leaves',
        'gas',
        'tires',
        'lawns',
        'corps',
      ]) {
        note('enact ' + key, sim.setOrdinance(key, true));
      }
      sim.setFunding('police', 120);
      // the stadium is boxed in by buildings: clear a row west of it and run a road along it
      note('clear a row to the stadium', editor.bulldoze(editor.rectTiles(44, 152, 48, 152)) > 0);
      lay('road to the stadium', 'road', 43, 152, 54, 152);
      const roads = ROAD_FAMILIES.reduce(
        (n, fam) => n + w.countFamily(fam, { x: 50, y: 152, r: 4 }),
        0,
      );
      note('roads by the stadium', roads > 8, roads);
      // every loan the city may take, to pay for five fusion plants where the coal plants stood
      let loans = 0;
      while (sim.mayBorrow() && sim.issueLoan(sim.tuning.loans.top)) {
        loans++;
      }
      note('loans', loans > 0, loans);
      const coal = city.buildings
        .filter((b) => b.fam === COAL_FAMILY)
        .map((b) => [b.x, b.y, b.w, b.d]);
      for (const [x, y, wide, deep] of coal) {
        note(
          'bulldoze coal plant',
          editor.bulldoze(editor.rectTiles(x, y, x + wide - 1, y + deep - 1)) > 0,
        );
      }
      const fusion = item((i) => i.id === FUSION_PLANT);
      let plants = 0;
      for (const [x, y] of coal) {
        if (plants < 5 && editor.build(fusion, x, y) === null) {
          plants++;
        }
      }
      note('fusion plants', plants === 5, plants);
      sim.survey();
      // police stations where crime is worst while the money lasts
      const crime = sim.services().crime;
      const N = sim.N;
      const worst = [...crime.keys()]
        .filter((i) => crime[i] > 20)
        .sort((a, b) => crime[b] - crime[a] || a - b);
      const station = item((i) => i.id === POLICE_STATION);
      let stations = 0;
      for (const i of worst) {
        if (city.funds < 20000) {
          break;
        }
        if (editor.build(station, (i % N) - 1, Math.floor(i / N) - 1) === null) {
          stations++;
        }
      }
      note('police stations', stations > 0, stations);
      sim.survey();
      for (const fam of DIRTY_FAMILIES) {
        const all = city.buildings.filter((b) => b.fam === fam);
        let gone = 0;
        for (const b of all) {
          gone +=
            editor.bulldoze(editor.rectTiles(b.x, b.y, b.x + b.w - 1, b.y + b.d - 1)) > 0 ? 1 : 0;
        }
        note('bulldoze ' + fam, gone > 0, gone);
      }
    },
    figures: (w) => {
      const p = [0, 1, 2].map((k) => w.pollution(k));
      return {
        crime: w.crime(),
        pollution: Math.trunc((p[0] + p[1] + p[2]) / 3),
        roads: ROAD_FAMILIES.reduce((n, fam) => n + w.countFamily(fam, { x: 50, y: 152, r: 4 }), 0),
        population: w.population(),
      };
    },
  },
};

// Plays one scenario: the plan on its first day, then the days until the script ends it.
async function playOne(name) {
  const plan = PLANS[name];
  const file = path.join(folder, plan.file || name);
  const city = new City(new Uint8Array(fs.readFileSync(file)));
  assets.use(city.sets);
  const sim = new Sim(city, new Editor(city, assets), { seed: 5 });
  sim.startScenario(readScenario(city.ixf));
  const script = sim.scenario;
  const w = script.world;
  const begun = { crime: w.crime(), landValue: w.landValue(), population: w.population() };
  const player = playerOf(sim);
  plan.play(player);
  sim.survey();
  let days = 0;
  for (; days < plan.days && !script.over; days++) {
    sim.step();
  }
  return {
    done: player.done,
    days,
    rank: script.over,
    goals: [...script.goals.values()].map((goal) => goal.met),
    begun,
    ended: plan.figures ? plan.figures(w) : null,
  };
}

const names = Object.keys(PLANS);
// (in a worker thread of checks/spread.mjs this never returns: the thread plays scenarios)
const work = await start(import.meta.url, names, playOne);

let failures = 0;
const check = checker('columns', () => failures++);

const results = await work.results();
names.forEach((name, n) => {
  const r = results[n];
  const refused = r.done.filter(([, ok]) => !ok);
  check(
    refused.length === 0,
    name + ': every step of the plan (' + r.done.length + ') worked',
    refused,
  );
  check(r.rank === 1, name + ': ended at rank 1 on day ' + r.days + ', goals ' + r.goals.join(''), {
    rank: r.rank,
    days: r.days,
    goals: r.goals,
    ended: r.ended,
  });
  console.log('     began', JSON.stringify(r.begun), 'ended', JSON.stringify(r.ended));
});

console.log(failures ? failures + ' FAILED' : 'all play-throughs won');
process.exit(failures ? 1 : 0);
