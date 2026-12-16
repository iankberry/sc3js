// The port's pieces beyond the game (app/extensions.js, docs/systems/EXTENSIONS-NOTES.md).
//  1. Off is the game: every city file of the game's opened here has no record of ours and no
//     tag, and is written with the same list of records and the same bytes as the base port
//     writes (the record's code takes no part).
//  2. The record (city/extension-overlay.js): a city with tagged zones written, read back and
//     written again comes out byte for byte the same; every record of the game's in it is the
//     bytes it would be without the tags, and ours is one more row at the end of the list.
//  3. What the game would do to it: the file without our record (the game's save drops it) opens
//     with no tags; a file whose zones were changed by something that kept the record lets go of
//     the tags that no longer fit and keeps the rest; a record this reader cannot read is written
//     back as it came.  Tags follow the zones: a tile whose zone changes loses its tag, a farm tag
//     takes only light industry, undo puts tags back.
//  4. The developer: Moscow's industrial zones cleared of their buildings, half of them tagged
//     clean and a part of the light ones farm, run with industrial demand held high.  With the
//     extension on, only clean works go up on clean tiles and only farms on farm tiles, no lot
//     takes tiles of two kinds, plain tiles still grow anything, and a farm zone too foul for a
//     farm says so (the game's "Pollution levels are too high" under "Reason for Lack of
//     Development:").  With it off the same city, tags and all, grows exactly as it does with no
//     tags.  The zone tool lays a tag with its zone, turns a plain zone of the same density into
//     a clean one, and lays the game's zone over a tagged one with tag 0.
// usage: node checks/checkextensions.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { SET_ENTRY } from '../src/city/replacement-set.js';
import {
  OVERLAY_ENTRY,
  TAG,
  industryStamp,
  overlayEntryOf,
  readOverlay,
} from '../src/city/extension-overlay.js';
import { Editor } from '../src/edit/editor.js';
import { whyRow } from '../src/query/query.js';
import { FARM, WHY } from '../src/sim/growth/developer.js';
import { Sim } from '../src/sim/sim.js';
import { IXF } from '../src/formats/ixf.js';
import { same } from './compare.mjs';
import { loadAssets } from './render-node.mjs';

const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const must = (v, what) => {
  if (!v) {
    throw new Error(what);
  }
};
const files = [];
const walk = (d) => {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) {
      walk(p);
    } else if (/\.(sc3|st3|sct|snr)$/i.test(p)) {
      files.push(p);
    }
  }
};
walk(path.join(root, 'Cities'));
const read = (f) => new Uint8Array(fs.readFileSync(f));
const keys = (bytes) => new IXF(bytes).entries.map((e) => [e.type, e.group, e.number].join(','));

// ----- 1. off is the game -----
// The base port's toFile is City.toFile with no record of ours to write: the same call with
// overlayData() answering null must give the same bytes as the call as it is.
const baseFile = (city) => {
  const own = city.overlayData;
  city.overlayData = () => null;
  const bytes = city.toFile();
  city.overlayData = own;
  return bytes;
};
let opened = 0;
for (const f of files) {
  const bytes = read(f);
  const city = new City(bytes);
  const where = path.basename(f);
  must(!overlayEntryOf(city.ixf), where + ': a record of ours in a game file');
  must(city.overlay.status === 'none' && city.zoneTags.every((t) => !t), where + ': tags');
  must(city.overlayData() === null, where + ': a record to write');
  const written = city.toFile();
  // the game's save writes the record of replaced buildings whatever the file had (a starter town
  // has none: city/replacement-set.js); nothing else is added
  const setKey = [SET_ENTRY.type, SET_ENTRY.group, SET_ENTRY.number].join(',');
  const expected = keys(bytes);
  if (!expected.includes(setKey)) {
    expected.push(setKey);
  }
  must(same(keys(written), expected), where + ': the list of records changed');
  must(same(written, baseFile(city)), where + ': written otherwise than the base port');
  opened++;
}
console.log('1. off: ' + opened + " of the game's files have no record of ours and none is added");

// ----- 2. the record -----
// The game's city with the most of the least of its three industrial zones.
const industrial = (city) => {
  const tiles = [];
  for (let y = 0; y < city.N; y++) {
    for (let x = 0; x < city.N; x++) {
      const code = city.zoneAt(x, y);
      if (code >= 9 && code <= 11) {
        tiles.push([x, y, code]);
      }
    }
  }
  return tiles;
};
const cities = files.filter((f) => /\.sc3$/i.test(f));
const ranked = cities
  .map((f) => {
    const codes = industrial(new City(read(f))).map((tile) => tile[2]);
    return { f, n: Math.min(...[9, 10, 11].map((c) => codes.filter((k) => k === c).length)) };
  })
  .sort((a, b) => b.n - a.n);
const chosen = ranked[0];
must(chosen && chosen.n > 50, 'no city with industrial zones');
const original = read(chosen.f);
const word = path.basename(chosen.f);
const city = new City(original);
const tiles = industrial(city);
// clean on every other industrial tile, farms on light industry where the row is odd
let clean = 0;
let farms = 0;
tiles.forEach(([x, y, code], k) => {
  if (code === 9 && y % 2) {
    city.setZoneTag(x, y, TAG.farm);
    farms++;
  } else if (k % 2) {
    city.setZoneTag(x, y, TAG.clean);
    clean++;
  }
});
must(farms && clean, word + ': nothing tagged');
const plain = baseFile(city);
const tagged = city.toFile();
const plainFile = new IXF(plain);
const taggedFile = new IXF(tagged);
must(taggedFile.entries.length === plainFile.entries.length + 1, word + ': rows');
plainFile.entries.forEach((entry, k) => {
  const ours = taggedFile.entries[k];
  must(
    ours.type === entry.type && ours.group === entry.group && ours.number === entry.number,
    word + ': row ' + k + ' moved',
  );
  must(same(taggedFile.get(ours), plainFile.get(entry)), word + ': record ' + k + ' changed');
});
const last = taggedFile.entries[taggedFile.entries.length - 1];
must(
  last.type === OVERLAY_ENTRY.type &&
    last.group === OVERLAY_ENTRY.group &&
    last.number === OVERLAY_ENTRY.number,
  word + ': our row',
);
// entries end to end within the file
let end = 0;
for (const entry of [...taggedFile.entries].sort((a, b) => a.offset - b.offset)) {
  must(
    entry.offset >= end && entry.offset + entry.length <= tagged.length,
    word + ': out of place',
  );
  end = entry.offset + entry.length;
}
const back = new City(tagged);
must(back.overlay.status === 'kept' && back.overlay.dropped === 0, word + ': read back');
must(same(back.zoneTags, city.zoneTags), word + ': tags read back otherwise');
must(same(back.toFile(), tagged), word + ': a second save differs');
console.log(
  '2. record: ' +
    word +
    ', ' +
    clean +
    ' clean and ' +
    farms +
    ' farm tiles; ' +
    last.length +
    ' bytes in one more row, the game records unchanged, the same bytes saved again',
);

// ----- 3. what the game would do -----
// a. saved in the game: the record dropped
const dropped = new City(plain);
must(dropped.overlay.status === 'none' && dropped.zoneTags.every((t) => !t), 'game save: tags');
// b. zones changed by something that kept the record: two tagged tiles de-zoned behind its back
const changed = new City(tagged);
const lost = tiles.filter(([x, y]) => changed.zoneTagAt(x, y)).slice(0, 2);
for (const [x, y] of lost) {
  changed.zone[(changed.N - 1 - x) * changed.N + y] = 0;
}
const stale = overlayEntryOf(changed.ixf);
changed.overlayData = () => changed.ixf.get(stale);
const reread = new City(changed.toFile());
must(
  reread.overlay.status === 'changed' && reread.overlay.dropped === lost.length,
  'changed: ' + JSON.stringify(reread.overlay),
);
must(industryStamp(reread) !== industryStamp(back), 'changed: the stamp');
const kept = reread.zoneTags.reduce((n, t) => n + (t ? 1 : 0), 0);
must(kept === clean + farms - lost.length, 'changed: ' + kept + ' tags kept');
// c. a record this reader cannot read: written back as it came
const strange = new City(tagged);
const at = overlayEntryOf(strange.ixf);
const odd = tagged.slice();
odd[at.offset + 4] = 9; // version 9
const oddCity = new City(odd);
must(oddCity.overlay.status === 'unreadable', 'unreadable: status');
must(same(oddCity.toFile(), odd), 'unreadable: not written back as it came');
must(readOverlay(new Uint8Array(3), city).status === 'unreadable', 'unreadable: short');
// d. tags follow the zones
const edit = new City(tagged);
const editor = new Editor(edit, assets);
const [cx, cy] = tiles.find(([x, y]) => edit.zoneTagAt(x, y) === TAG.clean);
const [fx, fy] = tiles.find(([x, y]) => edit.zoneTagAt(x, y) === TAG.farm);
editor.begin();
edit.setZone(cx, cy, edit.zoneAt(cx, cy) === 9 ? 10 : 9);
must(!edit.zoneTagAt(cx, cy), 'a re-zoned tile kept its tag');
edit.setZone(fx, fy, 10);
must(!edit.zoneTagAt(fx, fy), 'a farm tag on medium industry');
edit.setZone(fx, fy, 9);
edit.setZoneTag(fx, fy, TAG.farm);
must(edit.zoneTagAt(fx, fy) === TAG.farm, 'a farm tag on light industry');
edit.setZone(fx, fy, 10);
edit.setZoneTag(fx, fy, TAG.farm);
must(!edit.zoneTagAt(fx, fy), 'a farm tag set on medium industry');
editor.undo();
must(edit.zoneTagAt(cx, cy) === TAG.clean, 'undo: the clean tag');
must(edit.zoneTagAt(fx, fy) === TAG.farm, 'undo: the farm tag');
// e. every tag taken away: an empty record, so the city is known to have been saved here since
const cleared = new City(tagged);
cleared.zoneTags.fill(0);
const empty = new City(cleared.toFile());
must(overlayEntryOf(empty.ixf) && empty.overlay.status === 'kept', 'cleared: the empty record');
console.log(
  '3. the game: dropped record opens with no tags; ' +
    lost.length +
    ' tags let go after zones changed behind its back, ' +
    kept +
    ' kept; an unreadable record written back as it came; tags follow zones and undo',
);

// ----- 4. the developer -----
// Moscow (the chosen city) with every building on an industrial tile taken away, tagged.
const stripped = (tagged) => {
  const town = new City(original);
  town.buildings = town.buildings.filter((b) => {
    const code = town.zoneAt(b.x, b.y);
    return code < 9 || code > 11;
  });
  if (tagged) {
    tiles.forEach(([x, y, code]) => {
      // in bands of eight rows: clean, farm (on light industry), plain
      const band = Math.floor(y / 8) % 3;
      town.setZoneTag(x, y, band === 0 ? TAG.clean : band === 1 && code === 9 ? TAG.farm : 0);
    });
  }
  return town;
};
const grow = (town, zones, cleanAir = false) => {
  const editor = new Editor(town, assets);
  const sim = new Sim(town, editor, {
    invented: true,
    seed: 11,
    extensions: zones ? { zones: true } : {},
  });
  if (cleanAir) {
    sim.airAt = () => 0;
    sim.foulAt = () => 0;
  }
  for (let day = 0; day < 4 * 30; day++) {
    sim.valves.i.value = 2000;
    sim.filled = {};
    sim.zoneDay();
  }
  return { town, editor, sim };
};
const fingerprint = (town) =>
  town.buildings.map((b) => [b.x, b.y, b.fam, b.id, b.st & 255].join(',')).join(';');
const offTagged = grow(stripped(true), false);
const offPlain = grow(stripped(false), false);
must(
  fingerprint(offTagged.town) === fingerprint(offPlain.town),
  'off: a city with tags grew otherwise than without',
);
const on = grow(stripped(true), true);
const devI = on.sim.developerOf(9);
const groupOf = (fam) => {
  for (const code of [9, 10, 11]) {
    const record = on.sim.developerOf(code).records.get(fam);
    if (record) {
      return record.group;
    }
  }
  return null;
};
const grown = { clean: 0, farm: 0, plain: 0, plainKinds: new Set() };
for (const b of on.town.buildings) {
  const code = on.town.zoneAt(b.x, b.y);
  if (code < 9 || code > 11) {
    continue;
  }
  const filler = assets.isFiller(b.id);
  const tag = on.town.zoneTagAt(b.x, b.y);
  for (let j = 0; j < (b.d || 1); j++) {
    for (let i = 0; i < (b.w || 1); i++) {
      must(
        on.town.zoneTagAt(b.x + i, b.y + j) === tag,
        'a lot over two kinds at ' + b.x + ',' + b.y,
      );
    }
  }
  if (filler) {
    continue;
  }
  const group = groupOf(b.fam);
  if (tag === TAG.clean) {
    must(group === 'C', 'clean tile grew group ' + group + ' (' + b.fam + ')');
    grown.clean++;
  } else if (tag === TAG.farm) {
    must(b.fam === FARM, 'farm tile grew ' + b.fam);
    grown.farm++;
  } else {
    grown.plain++;
    grown.plainKinds.add(group);
  }
}
must(grown.clean > 0 && grown.plain > 0, 'nothing grew: ' + JSON.stringify(grown));
must(devI, 'no industrial developer');
// a farm tile too foul: its reason, in the game's words
let foul = 0;
let foulText = '';
for (const [x, y] of tiles) {
  if (on.sim.whyAt(x, y) === WHY.emptyPollution) {
    foul++;
    const row = whyRow(on.sim, x, y);
    foulText = row.label + ' ' + row.value;
  }
}
must(foul > 0, 'no farm zone said it was too foul');
must(
  foulText === 'Reason for Lack of Development: Pollution levels are too high',
  'the reason reads ' + foulText,
);
// farms grow on a farm zone where the air and water are clean (made so here): every light
// industrial tile tagged farm
const farmland = stripped(false);
for (const [x, y, code] of tiles) {
  if (code === 9) {
    farmland.setZoneTag(x, y, TAG.farm);
  }
}
const farmed = grow(farmland, true, true);
let farmsGrown = 0;
for (const b of farmed.town.buildings) {
  const tag = farmed.town.zoneTagAt(b.x, b.y);
  if (tag === TAG.farm && !assets.isFiller(b.id)) {
    must(b.fam === FARM, 'farm tile grew ' + b.fam + ' in clean air');
    farmsGrown++;
  }
}
must(farmsGrown > 0, 'no farm grew in clean air');
// the zone tool: a tag laid with the zone, a plain zone made clean, the game's zone over a tag
const tool = new City(original);
const toolEditor = new Editor(tool, assets);
toolEditor.free = true;
const open = tiles.filter(
  ([x, y, code]) => code === 9 && !toolEditor.buildingAt(x, y) && !toolEditor.pieceAt(x, y),
);
must(open.length > 2, 'no empty light industry to zone');
const [ex, ey] = open[0];
must(toolEditor.zone([[ex, ey]], 9) === 0, 'the game way re-zoned a tile of its own zone');
must(toolEditor.zone([[ex, ey]], 9, TAG.clean) === 1, 'a plain zone not made clean');
must(tool.zoneTagAt(ex, ey) === TAG.clean, 'the clean tag not laid');
must(toolEditor.zone([[ex, ey]], 9, TAG.clean) === 0, 'a clean zone made clean again');
must(toolEditor.zone([[ex, ey]], 10, TAG.farm) === 0 || !tool.zoneTagAt(ex, ey), 'farm on medium');
must(
  toolEditor.zone([[ex, ey]], 9, 0) === 1 && !tool.zoneTagAt(ex, ey),
  'the game zone over a tag',
);
console.log(
  '4. developer: off grows the same with tags as without; on, ' +
    grown.clean +
    ' clean works on clean tiles, ' +
    grown.farm +
    ' farms on farm tiles, ' +
    grown.plain +
    ' of groups ' +
    [...grown.plainKinds].join('') +
    ' on plain tiles, no lot over two kinds; ' +
    foul +
    ' farm tiles too foul, with the reason; in clean air ' +
    farmsGrown +
    ' farms and nothing else; the zone tool lays tags',
);
console.log('extensions: all checks passed');
