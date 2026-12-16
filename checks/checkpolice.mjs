// Exercises arrests, jails and the Query windows of the police, the jails, the fire stations, the
// libraries and the museums (sim/services/police.js) without a browser.
//  1. The settings: the jails' and arrests' figures and the strike rule's are SC3Police.ini's,
//     SC3FireLayer.ini's and SC3Tune.ini's, as docs/systems/SERVICES-NOTES.md quotes them.
//  2. The game's files.  Every saved jail keeps its inmates.  Where a city's jails have room, the
//     game's rule (a day's arrests are 4 in 100 of the crime the police reach on a thirtieth of
//     the city, and each jail lets 18 in 1,000 go a day) settles at the inmates the city was saved
//     with: within 15 in 100 in at least three quarters of such files.  Berlin's jails are full one
//     after another, as the game fills them.  A jail of 27 lets nobody go, as Frankfurt's.
//  3. The share-out.  Jails fill in order while there is room, then all to the same share up to
//     120 in 100; what is left has nowhere to go and the police then work at 75 in 100; with no
//     jail a twentieth of those go free at each share-out; a jail bulldozed lets its inmates out
//     to be shared again.  Each day each jail lets its share go.
//  4. A month of police in Berlin: arrests, and inmates that stay near what was saved.
//  5. The Query windows: a police station's crimes, arrests and rating, a jail's inmates and
//     conditions, a fire station's fires, calls and rating, a library's and a museum's grade, all
//     filled in; and how each answers its funding.
//  6. Libraries and museums: books systemwide, books in circulation, attendance and dinosaur bones
//     by the game's formulas in Madrid, and the longplay's library window (four libraries for
//     264,599 people paid $60 a month: Grade B, 264,599 books in circulation).
// usage: node checks/checkpolice.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { queryAt } from '../src/query/query.js';
import { FIRE_STATION, JAIL, LIBRARY, MUSEUM, POLICE_STATION } from '../src/sim/services/police.js';
import { OCCUPIED } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|snr)$/i);
const start = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  return { city, editor, sim: new Sim(city, editor, { invented: true, seed: 5 }) };
};
const pick = (word) => files.find((p) => path.basename(p).startsWith(word));
const standing = (city, fam) =>
  city.buildings.filter((b) => b.fam === fam && (b.st & 255) === OCCUPIED);
const INMATES_KEY = 0x0352fbbd;

// ----- 1. the settings -----
{
  const { sim } = start(pick('Farmsville'));
  const s = sim.serviceSettings;
  must(
    s.jail.period === 30 &&
      s.jail.release === 0.018 &&
      s.jail.conviction === 0.04 &&
      s.jail.penalty === 0.75 &&
      s.jail.most === 1.2 &&
      s.jail.cells === 300,
    "the jails' figures: " + JSON.stringify(s.jail),
  );
  must(
    s.unrest.police === 20 &&
      s.unrest.fire === 100 &&
      s.strikeDays.police === 800 &&
      s.strikeDays.fire === 700 &&
      s.library.upkeep === 50 &&
      s.museum.upkeep === 75,
    'the strike rule and the upkeep of libraries and museums',
  );
  console.log('1. settings', JSON.stringify(s.jail), JSON.stringify(s.unrest));
}

// ----- 2. the game's files -----
{
  const lines = [];
  let roomy = 0;
  let fits = 0;
  for (const f of files) {
    const { city, sim } = start(f);
    const jails = standing(city, JAIL);
    if (!jails.length) {
      continue;
    }
    const N = city.N;
    const set = sim.serviceSettings.jail;
    // the saved inmates are what the jails start with
    for (const jail of jails) {
      const saved = jail.props && jail.props.get(INMATES_KEY);
      must(
        saved === undefined || sim.inmatesOf(jail) === saved,
        path.basename(f) + ': a jail does not start with its saved inmates',
      );
    }
    const figures = sim.jailFigures();
    // what the police reach in a whole sweep, and the inmates that keeps
    let reached = 0;
    for (let y = 0; y < N; y += 4) {
      for (let x = 0; x < N; x += 4) {
        const crime = sim.crimeCellAt(x, y);
        const worth = crime > 0 ? sim.policeEffectAt(x, y) : 0;
        reached += worth > 0 ? Math.min(crime, worth) : 0;
      }
    }
    const kept = (reached * set.conviction) / (set.period * set.release);
    const name = path.basename(f).replace(/\.\w+$/, '');
    lines.push(name + ' ' + figures.inmates + '/' + figures.cells + ' ~' + Math.round(kept));
    // the jails of a city whose inmates are many enough to be let go, and that has room
    if (figures.inmates < figures.cells && figures.inmates >= 100) {
      roomy++;
      if (Math.abs(kept - figures.inmates) <= 0.15 * figures.inmates) {
        fits++;
      }
    }
    if (name.startsWith('Berlin')) {
      const n = jails.map((j) => sim.inmatesOf(j));
      const firstEmpty = n.indexOf(0);
      must(
        n[0] === 300 &&
          firstEmpty > 0 &&
          n.slice(0, firstEmpty - 1).every((v) => v === 300) &&
          n.slice(firstEmpty).every((v) => v === 0),
        "Berlin's jails are not filled one after another: " + n.join(' '),
      );
    }
    if (name.startsWith('Frankfurt, Germany')) {
      for (let d = 0; d < 60; d++) {
        sim.policeDay();
      }
      must(
        figures.inmates === 27 && sim.jailFigures().inmates === 27,
        "Frankfurt's 27 inmates should stay: 18 in 1,000 of 27 is less than one",
      );
    }
  }
  console.log('2. saved inmates against the rule (saved/cells ~kept):', lines.join(', '));
  console.log('   cities with room in their jails', roomy, 'of them within 15 in 100', fits);
  must(roomy >= 6 && fits >= 0.75 * roomy, "too few cities' jails fit the game's rule");
}

// ----- 3. the share-out -----
{
  const { city, editor, sim } = start(pick('Farmsville'));
  editor.free = true;
  const item = editor.catalogue().find((i) => i.fam === JAIL);
  must(item, 'no jail in the catalogue');
  const placed = [];
  for (let y = 4; y < city.N - 4 && placed.length < 3; y += 1) {
    for (let x = 4; x < city.N - 4 && placed.length < 3; x += 1) {
      if (!editor.whyNotBuild(item, x, y)) {
        must(!editor.build(item, x, y), 'the jail was not built');
        placed.push(editor.buildingAt(x, y));
      }
    }
  }
  sim.survey();
  must(placed.length === 3 && sim.jailList().length === 3, 'three jails');
  const prison = sim.prison;
  const counts = () => placed.map((j) => sim.inmatesOf(j)).join(',');
  prison.unjailed = 450;
  sim.shareCells(sim.jailList());
  must(counts() === '300,150,0' && prison.unjailed === 0, 'filled in order: ' + counts());
  prison.unjailed = 600;
  sim.shareCells(sim.jailList());
  must(counts() === '350,350,350' && prison.unjailed === 0, 'shared alike: ' + counts());
  prison.unjailed = 200;
  sim.shareCells(sim.jailList());
  must(
    counts() === '360,360,360' && prison.unjailed === 170,
    'no more than 120 in 100, the rest with nowhere to go: ' + counts() + ' ' + prison.unjailed,
  );
  const station = standing(city, POLICE_STATION)[0];
  const k = station.y * city.N + station.x;
  const cover = sim.services().police[k];
  must(
    sim.policeEffectAt(station.x, station.y) === Math.trunc(cover * 0.75),
    'the police work at 75 in 100 while prisoners have nowhere to go',
  );
  prison.unjailed = 0;
  must(
    sim.policeEffectAt(station.x, station.y) === Math.min(255, Math.trunc(cover)),
    'and in full when all are in a cell',
  );
  // a day lets 18 in 1,000 of each jail go
  prison.unjailed = 0;
  sim.setInmates(placed[0], 300);
  sim.setInmates(placed[1], 100);
  sim.setInmates(placed[2], 20);
  const before = placed.map((j) => sim.inmatesOf(j));
  sim.policeDay();
  const let_go = placed.map((j, i) => before[i] - sim.inmatesOf(j) + 0);
  must(
    let_go[0] === 5 && let_go[2] === 0,
    'a day lets 5 of 300 go and none of 20: ' + let_go.join(','),
  );
  // a jail bulldozed: its inmates are shared again
  const all = sim.jailFigures().inmates;
  must(editor.bulldoze([[placed[0].x, placed[0].y]]) > 0, 'the jail was not bulldozed');
  sim.survey();
  const after = sim.jailFigures();
  must(
    after.jails === 2 && after.inmates + after.unjailed === all,
    'the inmates of a jail bulldozed are shared again: ' + JSON.stringify(after),
  );
  // with no jail a twentieth go free at each share-out
  for (const j of placed.slice(1)) {
    must(editor.bulldoze([[j.x, j.y]]) > 0, 'the jail was not bulldozed');
  }
  sim.survey();
  prison.unjailed = 1000;
  sim.shareCells([]);
  must(prison.unjailed === 950, 'with no jail a twentieth go free: ' + prison.unjailed);
  console.log('3. share-out: in order, alike, 120 in 100, 75 in 100 police, release, bulldozed');
}

// ----- 4. a month in Berlin -----
{
  const { sim } = start(pick('Berlin'));
  const was = sim.jailFigures().inmates;
  for (let d = 0; d < 60; d++) {
    if (d === 30) {
      sim.policeMonth();
    }
    sim.policeDay();
  }
  const now = sim.jailFigures();
  must(
    now.arrests > 100 && Math.abs(now.inmates - was) < 0.2 * was,
    'Berlin: arrests ' + now.arrests + ' in a month, inmates ' + was + ' to ' + now.inmates,
  );
  console.log('4. Berlin: arrests a month', now.arrests, '| inmates', was, 'to', now.inmates);
}

// ----- 5. the Query windows -----
{
  const { city, sim } = start(pick('Madrid'));
  const ask = (b) => queryAt(sim, b.x, b.y).rows;
  const value = (rows, id) => {
    const r = rows.find((row) => row.id === id);
    must(r && !r.gap && r.value, 'row ' + id.toString(16) + ' is not filled in');
    return r.value;
  };
  const police = standing(city, POLICE_STATION)[0];
  const p = sim.policeFigures(police);
  const rows = ask(police);
  must(
    p.crimes > 0 &&
      p.arrests > 0 &&
      p.arrests <= p.crimes &&
      new RegExp('^' + p.crimes.toLocaleString('en-US')).test(value(rows, 0x88)) &&
      new RegExp('^' + p.arrests.toLocaleString('en-US')).test(value(rows, 0x8a)) &&
      value(rows, 0x8c),
    "the police station's crimes, arrests and rating: " + JSON.stringify(p),
  );
  // paid less, the police reach less, crime around the station rises and they are rated lower
  sim.setFunding('police', 30);
  // (the crime layer's kept map follows within 40 days, sim/services/crime-pass.js: a whole round
  // here)
  sim.crimeRound();
  const short = sim.policeFigures(police);
  must(
    short.performance < p.performance && short.crimes > p.crimes && short.rating < p.rating,
    'police paid 30 in 100: ' + JSON.stringify(p) + ' to ' + JSON.stringify(short),
  );
  sim.setFunding('police', 100);
  const fire = standing(city, FIRE_STATION)[0];
  const fig = sim.fireFigures(fire);
  const fr = ask(fire);
  must(
    fig.fires > 0 &&
      fig.calls >= fig.fires &&
      value(fr, 0x9c) &&
      value(fr, 0x9e) &&
      value(fr, 0xa0) &&
      fig.rating === 3,
    "the fire station's fires, calls and rating: " + JSON.stringify(fig),
  );
  const steps = [];
  for (const pct of [30, 50, 80, 100]) {
    sim.setFunding('fire', pct);
    steps.push(sim.fireFigures(fire).rating);
  }
  must(steps.join() === '0,1,2,3', 'a fire station rated by its pay: ' + steps.join());
  const library = standing(city, LIBRARY)[0];
  const museum = standing(city, MUSEUM)[0];
  must(library && museum, 'Madrid has no library or museum');
  must(value(ask(library), 0xd8) && value(ask(museum), 0xe4), 'grades of a library and a museum');
  const grades = [];
  for (const pct of [100, 60, 30]) {
    sim.setFunding('education', pct);
    grades.push(sim.shelfGrade(library), sim.shelfGrade(museum));
  }
  must(
    grades[0] <= grades[2] && grades[1] <= grades[3] && grades[4] === 4 && grades[5] === 4,
    'libraries and museums are graded lower when paid less: ' + grades.join(','),
  );
  sim.setFunding('education', 100);
  // a jail: Berlin's
  const berlin = start(pick('Berlin'));
  const jails = standing(berlin.city, JAIL);
  const words = jails.map((j) => value(queryAt(berlin.sim, j.x, j.y).rows, 0x97));
  const inmates = jails.map((j) => value(queryAt(berlin.sim, j.x, j.y).rows, 0x93));
  must(
    inmates[0] === '300' && words[0] !== words[jails.length - 1],
    'a full jail and an empty one read alike: ' + words.join(', '),
  );
  console.log(
    '5. Madrid police',
    JSON.stringify(p),
    'at 30%',
    JSON.stringify(short),
    '| fire',
    JSON.stringify(fig),
    '| library and museum grades at 100, 60, 30%',
    grades.join(','),
    '| Berlin jails',
    inmates.slice(0, 4).join(' ') + ': ' + words.slice(0, 4).join(', '),
  );
}
// ----- 6. libraries and museums -----
{
  const { city, sim } = start(pick('Madrid'));
  const ask = (b) => queryAt(sim, b.x, b.y).rows;
  const library = standing(city, LIBRARY)[0];
  const museum = standing(city, MUSEUM)[0];
  const libraries = standing(city, LIBRARY).length;
  const museums = standing(city, MUSEUM).length;
  const pop = sim.stats.pop;
  const eq = sim.workforce().eq;
  const shelf = sim.libraryFigures();
  const base = 19 * eq + 10 * libraries * 41000 + 13 * sim.ages.grades.school - 52;
  must(
    shelf.books >= base && shelf.books <= base + 16,
    'books systemwide: ' + shelf.books + ' for ' + base + ' and the date',
  );
  const read = Math.trunc((eq * shelf.books) / 303);
  must(
    shelf.circulation >= Math.min(pop, read) && shelf.circulation <= Math.min(pop, read + 16),
    'books in circulation: ' + shelf.circulation + ' of ' + pop + ' people',
  );
  const rows = ask(library);
  const value = (rs, id) => (rs.find((r) => r.id === id) || {}).value;
  must(
    value(rows, 0xd4) === shelf.books.toLocaleString('en-US') &&
      value(rows, 0xd6) === shelf.circulation.toLocaleString('en-US'),
    "the library's window: " + value(rows, 0xd4) + ', ' + value(rows, 0xd6),
  );
  const show = sim.museumFigures();
  const room = museums * 83000;
  const drawn = room > pop ? Math.trunc((83000 * pop) / (room + 1)) : 83000;
  must(
    show.attendance === drawn && show.bones >= 0 && show.bones <= 52,
    'a museum: ' + JSON.stringify(show) + ' for ' + museums + ' museums and ' + pop + ' people',
  );
  const mr = ask(museum);
  must(
    value(mr, 0xde) === drawn.toLocaleString('en-US') + ' (last year)' &&
      value(mr, 0xe0) === String(show.bones),
    "the museum's window: " + value(mr, 0xde) + ', ' + value(mr, 0xe0),
  );
  // the longplay (part 13, 14:38): four libraries, 264,599 people, each library paid $60 a month
  // (120%): Grade B, and every one of them has a book out
  const was = { buildings: city.buildings, stats: sim.stats, funding: sim.funding.education };
  const four = standing(city, LIBRARY).slice(0, 1);
  city.buildings = [
    ...city.buildings.filter((b) => b.fam !== LIBRARY),
    ...four,
    ...four,
    ...four,
    ...four,
  ];
  sim.stats = { ...sim.stats, pop: 264599 };
  sim.funding.education = 120;
  const longplay = { grade: sim.shelfGrade(four[0]), ...sim.libraryFigures() };
  city.buildings = was.buildings;
  sim.stats = was.stats;
  sim.funding.education = was.funding;
  must(
    longplay.grade === 1 && longplay.circulation === 264599,
    "the longplay's library window: " + JSON.stringify(longplay),
  );
  console.log(
    '6. Madrid',
    libraries,
    'libraries:',
    JSON.stringify(shelf),
    '|',
    museums,
    'museums:',
    JSON.stringify(show),
    "| the longplay's library:",
    JSON.stringify(longplay),
  );
}
console.log('police: all good');
