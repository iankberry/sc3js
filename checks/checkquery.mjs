// Exercises the Query window (query/query.js) and the ageing behind it (sim/sim.js) without a browser.
//  1. The game's own cities.  Every building, every third tile each way and every pipe is asked
//     about: each must answer with a name, with the game's own text on every label and a value on
//     every row that is not marked as a gap.  Elevations and depths are whole steps of 13 metres.
//     No power plant or pump gives more than it was built to give, and those past the age their
//     decline starts give less.  A building's window has the rows the recorded play-through shows
//     for its kind, in that order.  A tile of trees answers with the name the game's table has for
//     trees of that kind and size, their picture, and the ground's rows.  Zoned land has the row
//     that says why it is empty, under the zone's.
//  2. A new town.  A pumping station and a coal power plant are built: both are dated, the date is
//     saved with the city and read back.  The pump gives all of its 1,500 until half its 110 years
//     are up, then less in a straight line: 1,118 at 69 years (the play-through's pump of that age
//     reads 1,109) and nothing at 110.  The plant's life is within the game's 15% of 70 years, it
//     gives 6,000 until four fifths of that, and its window says "(Aging)" after.
// usage: node checks/checkquery.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dateOf, dayOf } from '../src/city/calendar.js';
import { City, FLORA_TYPE, floraId } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { METRES_A_STEP, WHY_ROW, queryAt } from '../src/query/query.js';
import { OCCUPIED, kindOfFam } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
must(
  assets.queryText.size > 300,
  "the game's Query texts (Apps/Res/Text/ENGLISH/SC3StringsQuery.IXF) were not found under " + root,
);
// what a plant whose last trip failed says under its name (gap piece 5b)
const noAccess = assets.queryText.get(0x1b8).trim();
const num = (r) => +r.value.replace(/,/g, '').match(/\d+/)[0];
// the rows' numbers, leaving out the reason a zone is empty or abandoned (checked on its own)
const ids = (q) => q.rows.map((r) => r.id).filter((id) => id !== WHY_ROW);
// whether the window has the reason row, and it stands right under the zone's
const why = (q) => {
  const at = q.rows.findIndex((r) => r.id === WHY_ROW);
  return at < 0 ? false : at > 0 && q.rows[at - 1].id === 0x0e;
};
// the last row with that label: a Waste to Energy Incinerator has "Usage" twice
const find = (q, id) => q.rows.filter((r) => r.id === id).pop();
// the rows the play-through's windows have, by the numbers of their labels
const SEEN = {
  home: [0x02, 0x08, 0x0e, 0x04, 0x07, 0x1b, 0x22, 0x187, 0x18e],
  plant: [0x1b5, 0x02, 0x29, 0x198, 0x56, 0x58],
  pump: [0x1b5, 0x02, 0x04, 0x180, 0x5e, 0x58, 0x60],
  treatment: [0x1b5, 0x02, 0x04, 0x180, 0x5e, 0x58, 0x73],
  incinerator: [0x1b5, 0x02, 0x04, 0x29, 0x1ab, 0x76, 0x58],
  school: [0x02, 0x04, 0x07, 0xb3, 0xb5, 0xb7, 0xb9, 0x86],
  water: [0x17f, 0x187, 0x18e],
  land: [0x02, 0x08, 0x0e, 0x04, 0x07, 0x1b, 0x22, 0x187, 0x18e],
  // a landfill tile with no heap on it yet: the ground's rows and the landfill's two
  landfill: [0x02, 0x08, 0x0e, 0x10c, 0x10e, 0x04, 0x07, 0x1b, 0x22, 0x187, 0x18e],
  road: [0x02, 0x3c],
};

// ----- 1. the game's cities -----
let asked = 0;
let buildings = 0;
let pipes = 0;
let gaps = 0;
let plants = 0;
let ageing = 0;
let trees = 0;
const kinds = new Set();
const bad = [];
for (const f of files) {
  const name = path.basename(f);
  try {
    const city = open(f);
    const editor = new Editor(city, assets);
    const sim = new Sim(city, editor, { invented: true, seed: 3 });
    const N = city.N;
    if (!sim.ready) {
      throw new Error("the game's settings were not found");
    }
    const sound = (q, where) => {
      // a few landmarks have no name in the game's table
      const named = (b) => {
        const o = assets.occupant(0x57e, b.id);
        const n = o && o.get(0x64);
        return !!(n && n[0]);
      };
      must(
        q &&
          (q.name || (q.building && !named(q.building))) &&
          q.title &&
          q.tiles.length &&
          q.rows.length,
        'nothing to say ' + where,
      );
      asked++;
      for (const r of q.rows) {
        must(
          r.label && !r.label.startsWith('(text'),
          'a label with no text (' + r.id.toString(16) + ') ' + where,
        );
        if (r.gap) {
          gaps++;
        } else {
          must(
            r.value !== '' && !/undefined|NaN|\(text|%s/.test(r.value),
            'a bad value for ' + r.label + ' ' + JSON.stringify(r.value) + ' ' + where,
          );
        }
      }
      const e = find(q, 0x02) || find(q, 0x17f);
      if (e) {
        must(num(e) % METRES_A_STEP === 0, 'a height that is not a whole step ' + where);
      }
      return q;
    };
    for (let y = 0; y < N; y += 3) {
      for (let x = y % 2; x < N; x += 3) {
        const q = sound(queryAt(sim, x, y), 'at ' + x + ',' + y);
        kinds.add(q.what);
        if (q.what === 'water') {
          must(same(ids(q), SEEN.water), "water's rows");
        }
        if (q.what === 'land') {
          must(
            same(ids(q), city.zoneAt(x, y) === 17 ? SEEN.landfill : SEEN.land) && !q.picture,
            "the ground's rows",
          );
          // empty land says why it is empty where it is zoned (SIMRCI.DLL 0x10035137)
          must(why(q) === !!city.zoneAt(x, y), 'the reason row on land at ' + x + ',' + y);
        }
        if (q.what === 'trees') {
          trees++;
          must(
            same(ids(q), city.zoneAt(x, y) === 17 ? SEEN.landfill : SEEN.land) &&
              q.picture &&
              // one of the two pictures the game has for these trees, and the one that is drawn
              [false, true].some(
                (second) => floraId(city.floraAt(x, y), second) === q.picture.id,
              ) &&
              q.picture.id === city.treeIdAt(x, y) &&
              // the game's text for the record, its tree set's own (docs/systems/TREES-NOTES.md)
              q.name === assets.buildingName(FLORA_TYPE, q.picture.id) &&
              !!city.floraAt(x, y),
            'the rows, name and picture of trees at ' + x + ',' + y,
          );
        }
        if (q.what === 'piece' && q.rows.length === 2 && q.rows[1].id === 0x3c) {
          kinds.add('road');
        }
      }
    }
    for (const building of city.buildings) {
      const q = sound(
        queryAt(sim, building.x + (building.w || 1) - 1, building.y + (building.d || 1) - 1),
        'for the building at ' + building.x + ',' + building.y,
      );
      const st = building.st & 255;
      buildings++;
      must(
        q.building === building &&
          q.tiles.length === (building.w || 1) * (building.d || 1) &&
          q.picture,
        'the wrong building at ' + building.x + ',' + building.y,
      );
      if (st !== OCCUPIED) {
        continue;
      }
      const full = sim.tuning.power.get(building.fam) || sim.tuning.water.make.get(building.fam);
      const sp = sim.span(building);
      const age = sim.age(building);
      if (kindOfFam(building.fam)) {
        must(same(ids(q), SEEN.home), "a home, shop or factory's rows");
      } else if (building.fam === 12810 || building.fam === 12840 || building.fam === 12830) {
        must(same(ids(q), SEEN.pump), "a pump's rows");
      } else if (building.fam === 12820) {
        must(same(ids(q), SEEN.treatment), "a treatment plant's rows");
      } else if (building.fam === 12852) {
        must(same(ids(q), SEEN.incinerator), "an incinerator's rows");
      } else if (building.fam === 13010) {
        must(same(ids(q), SEEN.school), "a school's rows");
      } else if (sim.tuning.power.has(building.fam) && building.fam !== 12853) {
        must(same(ids(q), SEEN.plant), "a power plant's rows");
      }
      if (full && sp) {
        plants++;
        must(age !== null && age >= 0, 'a plant or pump with no age');
        const now = sim.output.get(building) || 0;
        const old = age * 12 > sp.decline;
        must(now <= full, 'more than it was built to give');
        if (old) {
          ageing++;
          must(
            now < full && /\(/.test(q.status),
            'past its decline and still giving all, or not marked',
          );
        } else {
          // a plant whose last trip failed says so in place of its age (gap piece 5b)
          must(
            !q.status || (building.trip === false && q.status === noAccess),
            'marked as ageing too soon',
          );
        }
        must(
          num(find(q, sim.tuning.power.has(building.fam) ? 0x198 : 0x180)) === full &&
            num(find(q, sim.tuning.power.has(building.fam) ? 0x56 : 0x5e)) === now &&
            num(find(q, 0x58)) <= now,
          "the window's figures are not the simulation's",
        );
      }
    }
    for (const n of city.nets[1]) {
      const q = sound(
        queryAt(sim, n.x, n.y, { underground: true }),
        'under the ground at ' + n.x + ',' + n.y,
      );
      pipes++;
      must(
        q.what === 'piece' || (q.what === 'building' && editor.waterNode(n.x, n.y)),
        'not the pipe at ' + n.x + ',' + n.y,
      );
    }
  } catch (e) {
    bad.push(name + ': ' + e.message);
  }
}
console.log(
  'cities',
  files.length,
  '| asked',
  asked,
  '| buildings',
  buildings,
  '| pipes and subways',
  pipes,
  '| tiles of trees',
  trees,
  '| rows not simulated yet',
  gaps,
  '| plants and pumps with an age',
  plants,
  'of them past their decline',
  ageing,
  '| kinds',
  [...kinds].sort().join(' '),
  '| bad',
  JSON.stringify(bad),
);
must(kinds.size === 6 && trees > 1000, 'not every kind of thing was met');

// ----- 2. a new town: dates and ageing -----
{
  const f =
    files.find((f) => /Bonn, Germany\.sct$/i.test(f)) || files.find((f) => /\.sct$/i.test(f));
  const city = open(f);
  const editor = new Editor(city, assets);
  const N = city.N;
  editor.free = true;
  const cat = editor.catalogue();
  const item = (fam) => cat.find((i) => i.fam === fam);
  const spot = (item, ok) => {
    for (let y = 12; y < N - 12; y++) {
      for (let x = 12; x < N - 12; x++) {
        if (!editor.whyNotBuild(item, x, y) && ok(x, y)) {
          return [x, y];
        }
      }
    }
    must(false, 'no room for a ' + item.name);
  };
  const pumpIt = item(12810);
  const coalIt = item(12111);
  // a pump by the water with room for the plant beside it
  const pat = spot(
    pumpIt,
    (x, y) =>
      editor.waterNear(x, y, 1, 1, 4) &&
      [2, 3, 4, 5, 6].some(
        (g) =>
          !editor.whyNotBuild(coalIt, x + g, y) ||
          !editor.whyNotBuild(coalIt, x - g - coalIt.w + 1, y),
      ),
  );
  must(!editor.build(pumpIt, pat[0], pat[1]), 'the pump was not built');
  let at = null;
  for (const g of [2, 3, 4, 5, 6]) {
    for (const x of [pat[0] + g, pat[0] - g - coalIt.w + 1]) {
      if (!at && !editor.whyNotBuild(coalIt, x, pat[1])) {
        at = [x, pat[1]];
      }
    }
  }
  must(at && !editor.build(coalIt, at[0], at[1]), 'the plant was not built');
  const sim = new Sim(city, editor, { invented: true, seed: 5 });
  const coal = editor.buildingAt(at[0], at[1]);
  const pump = editor.buildingAt(pat[0], pat[1]);
  const day0 = sim.day;
  const d0 = dateOf(day0);
  must(
    coal.year === d0.y &&
      pump.year === d0.y &&
      pump.yday === day0 - dayOf(d0.y, 1, 1) + 1 &&
      pump.flags & 0x00400000,
    'the new buildings were not dated',
  );
  const again = new City(city.toFile());
  const p2 = again.buildings.find((building) => building.fam === 12810);
  const c2 = again.buildings.find((building) => building.fam === 12111);
  must(
    p2 &&
      p2.year === pump.year &&
      p2.yday === pump.yday &&
      c2 &&
      c2.year === coal.year &&
      c2.flags === coal.flags,
    'the dates were not saved with the city',
  );
  must(
    same(again.serialize(), city.serialize()),
    'a city with dated buildings does not save the same twice',
  );
  const years = (y) => {
    sim.day = day0 + Math.round(y * 365.25);
    sim.survey();
    return {
      pump: sim.output.get(pump) || 0,
      coal: sim.output.get(coal) || 0,
      q: queryAt(sim, pat[0], pat[1]),
      qc: queryAt(sim, at[0], at[1]),
    };
  };
  const span = sim.span(coal);
  const life = span.life / 12;
  const a0 = years(0);
  must(
    a0.coal === 6000 &&
      same(ids(a0.qc), SEEN.plant) &&
      same(ids(a0.q), SEEN.pump) &&
      find(a0.qc, 0x1b5).value.startsWith('0 ') &&
      !a0.qc.status,
    'a new plant gives 6,000 and is 0 years old: ' + a0.coal,
  );
  must(
    life >= 70 * 0.85 - 0.1 &&
      life <= 70 * 1.15 + 0.1 &&
      // the decline is kept in whole months, as the game keeps it in the plant's own figures
      Math.abs(span.decline - span.life * 0.8) <= 0.5,
    'a coal plant lasts 70 years give or take 15%, and declines from four fifths of that: ' + life,
  );
  let note = 'the pump has no power here, so only its share by age was checked';
  const half = years(life * 0.8 + (life * 0.2) / 2);
  const late = years(life * 0.8 - 0.5);
  const gone = years(life + 0.1);
  must(
    late.coal === 6000 && !late.qc.status,
    'the plant gives all of it until its decline starts: ' + late.coal,
  );
  must(
    Math.abs(half.coal - 3000) <= 40 && half.qc.status,
    'half way through its decline it gives half and is marked: ' + half.coal + ' ' + half.qc.status,
  );
  must(
    gone.coal === 0 && gone.qc.status && gone.qc.status !== half.qc.status,
    'at the end of its life it gives nothing: ' + gone.coal,
  );
  if (a0.pump > 0) {
    const p55 = years(54.9);
    const p69 = years(69.02);
    const p110 = years(110.1);
    must(
      a0.pump === 1500 && p55.pump === 1500 && Math.abs(p69.pump - 1118) <= 2 && p110.pump === 0,
      'the pump by age: ' + [a0.pump, p55.pump, p69.pump, p110.pump],
    );
    must(
      num(find(p69.q, 0x5e)) === p69.pump &&
        find(p69.q, 0x1b5).value.startsWith('69 ') &&
        /110/.test(find(p69.q, 0x1b5).value) &&
        p69.q.status,
      "the pump's window at 69 years",
    );
    note =
      'pump at 0, 55, 69 and 110 years: ' + [a0.pump, p55.pump, p69.pump, p110.pump].join(', ');
  } else {
    sim.day = day0 + Math.round(69 * 365.25);
    const v = sim.vigour(pump);
    must(Math.abs(1500 * v - 1118) <= 2, "the pump's share at 69 years: " + v);
  }
  console.log(
    'new town on',
    path.basename(f),
    '| coal plant life',
    life.toFixed(1),
    'years | output new, before decline, half way, after:',
    [a0.coal, late.coal, half.coal, gone.coal].join(', '),
    '|',
    note,
  );
}
if (bad.length) {
  process.exit(1);
}
