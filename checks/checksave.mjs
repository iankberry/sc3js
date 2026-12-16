// Checks the city writer: every city file is read, written back unchanged and read again.
// The unpacked data must come back byte for byte, and every other entry in the container must be
// untouched, but for the record of replaced buildings, which a file without it gets (empty).
// usage: node checks/checksave.mjs [game folder]  (default: game/ at the top of the repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { SET_ENTRY } from '../src/city/replacement-set.js';
import { same } from './compare.mjs';
import { cityFiles } from './kit.mjs';
const root = process.argv[2] || GAME;
const files = cityFiles(path.join(root, 'Cities'));
let ok = 0;
let inBytes = 0;
let outBytes = 0;
let ms = 0;
const bad = [];
let withSet = 0;
for (const f of files) {
  try {
    const bytes = new Uint8Array(fs.readFileSync(f));
    const city = new City(bytes);
    if (!same(city.serialize(), city.raw)) {
      throw new Error('unpacked data changed when rebuilt');
    }
    const t = Date.now();
    const out = city.toFile();
    ms += Date.now() - t;
    const c2 = new City(out);
    if (!same(c2.raw, city.raw)) {
      throw new Error('unpacked data changed after writing and reading');
    }
    // a file without the record of replaced buildings (the starter towns) gets it, empty, after
    // the rest, as the game's save writes it whatever the file had (city/replacement-set.js)
    const added = c2.ixf.entries.slice(city.ixf.entries.length);
    const setAdded =
      !city.replacementEntry &&
      added.length === 1 &&
      added[0].type === SET_ENTRY.type &&
      added[0].group === SET_ENTRY.group &&
      added[0].number === SET_ENTRY.number &&
      c2.ixf.get(added[0]).length === 16;
    if (added.length !== 0 && !setAdded) {
      throw new Error('entry count changed');
    }
    if (setAdded) {
      withSet++;
    }
    city.ixf.entries.forEach((e, i) => {
      const e2 = c2.ixf.entries[i];
      if (e.type !== e2.type || e.group !== e2.group || e.number !== e2.number) {
        throw new Error('entry ' + i + ' renamed');
      }
      if (e !== city.bigEntry && !same(city.ixf.get(e), c2.ixf.get(e2))) {
        throw new Error('entry ' + i + ' changed');
      }
    });
    if (
      c2.buildings.length !== city.buildings.length ||
      c2.nets.some((l, k) => l.length !== city.nets[k].length)
    ) {
      throw new Error('counts changed');
    }
    inBytes += bytes.length;
    outBytes += out.length;
    ok++;
  } catch (e) {
    bad.push(path.basename(f) + ': ' + e.message);
  }
}
console.log(
  'files',
  files.length,
  'written and read back identically',
  ok,
  'size',
  (inBytes / 1e6).toFixed(1) + ' MB ->',
  (outBytes / 1e6).toFixed(1) + ' MB',
  'packing',
  ms,
  'ms',
  'bad',
  bad,
  'given the record of replaced buildings',
  withSet,
);
// anything in bad is a failure: say so in the exit code, for run.mjs and npm run check
if (bad.length) {
  process.exitCode = 1;
}
