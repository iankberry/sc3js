// Checks names typed over in the Query window (game/frame/query-window.js): a building's own name
// is kept in its record under flag 0x00200000 (city/city-records.js, NAMED), written into a record
// the file had and into one made here, taken out again when cleared, and read back as it was
// written, with the rest of the record and of the city unchanged.  Also counts the names the
// game's own files have.
// usage: node checks/checknames.mjs [game folder]  (default: game/ at the top of the repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { NAMED } from '../src/city/city-records.js';
import { checker, cityFiles } from './kit.mjs';

const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('plain', () => failures++);

// what of a building must come back unchanged, the name apart
const kept = (b) =>
  JSON.stringify([b.pos, b.flags & ~NAMED, b.fam, b.cls, b.typ, b.id, b.year, b.yday, b.st]) +
  JSON.stringify([...(b.props || [])]) +
  JSON.stringify([...(b.texts || [])]);

const files = cityFiles(path.join(root, 'Cities'));
let named = 0;
const seen = new Map();
for (const f of files) {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  for (const b of city.buildings) {
    if (b.flags & NAMED) {
      named++;
      seen.set(b.name, (seen.get(b.name) || 0) + 1);
    }
  }
}
console.log('names in the game files:', named, JSON.stringify([...seen].slice(0, 12)));

// three cities: names typed over, cleared and given, and a building made here with one
for (const f of files.slice(0, 3)) {
  const label = path.basename(f);
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  const list = city.buildings;
  const before = list.map(kept);
  const plan = new Map();
  // a long name with letters past ASCII, a short one, and a name taken away where one was
  plan.set(list[0], 'Thanks for watching! Café ' + 'x'.repeat(90));
  plan.set(list[Math.floor(list.length / 2)], 'A');
  const withName = list.find((b) => b.flags & NAMED);
  if (withName) {
    plan.set(withName, '');
  }
  for (const [b, name] of plan) {
    b.name = name;
  }
  const made = { ...list[list.length - 1] };
  delete made.recordStart;
  delete made.recordEnd;
  delete made.stAt;
  delete made.fileName;
  made.name = 'Built here';
  made.flags &= ~NAMED;
  list.push(made);
  const again = new City(city.toFile());
  check(
    again.buildings.length === list.length,
    label + ': as many buildings',
    again.buildings.length,
  );
  const mismatch = again.buildings.findIndex((b, i) => {
    const want = list[i].name || '';
    return (b.name || '') !== want || !!(b.flags & NAMED) !== !!want;
  });
  check(mismatch < 0, label + ': every name as typed, flag set only with one', mismatch);
  const changed = again.buildings
    .slice(0, before.length)
    .findIndex((b, i) => kept(b) !== before[i]);
  check(changed < 0, label + ': the rest of each record unchanged', changed);
  check(
    JSON.stringify(again.nets.map((l) => l.length)) ===
      JSON.stringify(city.nets.map((l) => l.length)),
    label + ': networks unchanged',
  );
  // a city read from the written file and written again comes back the same
  const third = new City(again.toFile());
  check(
    third.buildings.every((b, i) => (b.name || '') === (again.buildings[i].name || '')),
    label + ': written twice, the names hold',
  );
}
console.log(failures ? 'FAIL ' + failures : 'all ok');
process.exit(failures ? 1 : 0);
