// The game read out of its installer (formats/inno-setup.js) against the unpacked game folder:
//  1. The installer's records read: its name, how its files are packed, and every file the pages
//     ask for when served (game-files.json) is in it.
//  2. Every file of the installer that the game folder has too comes out the same, byte for byte,
//     the game folder unpacked from the same installer.
//  3. The installer's own files and GOG's helpers are left out: nothing outside the game's folder.
//
// The installer is not in the repository (checks/kit.mjs, findInstaller, says where it is looked
// for); with none the check says so and passes.
//
// usage: node checks/checkinstaller.mjs [installer.exe] [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readInstaller, unpackInstaller } from '../src/formats/inno-setup.js';
import { checker, filePart, findInstaller } from './kit.mjs';

const GAME = fileURLToPath(new URL('../game', import.meta.url));
const LIST = JSON.parse(fs.readFileSync(new URL('../game-files.json', import.meta.url), 'utf8'));
const installer = process.argv[2] || findInstaller();
const root = process.argv[3] || GAME;
if (!installer) {
  console.log('skipped: no installer (set SC3K_INSTALLER to the GOG setup_….exe)');
  process.exit(0);
}
let failures = 0;
const check = checker('plain', () => failures++);

// 1
const began = Date.now();
const setup = await readInstaller([filePart(installer)]);
console.log(
  '     ' +
    setup.name +
    ', ' +
    setup.version +
    ', ' +
    setup.files.length +
    ' files, packed with ' +
    setup.compression +
    ', records read in ' +
    (Date.now() - began) +
    ' ms',
);
const paths = new Set(setup.files.map((file) => file.path.toLowerCase()));
const missing = LIST.map((p) => p.replace(/^game\//, '')).filter(
  (p) => !paths.has(p.toLowerCase()),
);
check(
  missing.length === 0,
  'every file the pages ask for is in the installer',
  missing.slice(0, 8),
);

// 3
const outside = setup.files.filter(
  (file) => /^(__redist|tmp|commonappdata)\//i.test(file.path) || /\.\./.test(file.path),
);
check(
  outside.length === 0,
  'nothing of the installer’s own or GOG’s helpers',
  outside.map((f) => f.path).slice(0, 8),
);

// 2
let same = 0;
let absent = 0;
const differ = [];
let bytes = 0;
const unpacking = Date.now();
await unpackInstaller(
  setup,
  () => true,
  (p, data) => {
    bytes += data.length;
    const there = path.join(root, p);
    if (!fs.existsSync(there)) {
      absent++;
      return;
    }
    const kept = fs.readFileSync(there);
    if (
      kept.length === data.length &&
      kept.equals(Buffer.from(data.buffer, data.byteOffset, data.length))
    ) {
      same++;
    } else {
      differ.push(p);
    }
  },
);
console.log(
  '     unpacked ' +
    Math.round(bytes / 1e6) +
    ' MB in ' +
    ((Date.now() - unpacking) / 1000).toFixed(1) +
    ' s; ' +
    same +
    ' the same as the game folder’s, ' +
    absent +
    ' not in it',
);
check(
  same > 0 && differ.length === 0,
  'every file the game folder has too is the same, byte for byte',
  differ.slice(0, 8),
);

console.log(failures ? failures + ' FAILED' : 'all passed');
process.exit(failures ? 1 : 0);
