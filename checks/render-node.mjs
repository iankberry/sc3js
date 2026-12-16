// Node test renderer: node render-node.mjs <gameDir> <cityFile> <out.png> [zoom=1] [rot=0]
// [crop=x,y,w,h] [key=value ...]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { readInLanguage } from '../src/app/language.js';
import { Assets } from '../src/assets/assets.js';
import { City } from '../src/city/city.js';
import { Scene } from '../src/render/scene.js';
import { Surface } from '../src/render/surface.js';
// `backwards` reads the files in the opposite order: a browser hands a chosen folder over in
// whatever order it likes, and nothing may depend on it
export function loadAssets(root, backwards = false) {
  const assets = new Assets();
  const files = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) {
        walk(p);
      } else {
        const rel = path.relative(root, p);
        // the language chosen and English only, as the pages read them (app/language.js)
        if (Assets.wants(rel) && readInLanguage(rel)) {
          files.push(rel);
        }
      }
    }
  };
  walk(path.join(root, 'Apps/Res'));
  if (fs.existsSync(path.join(root, 'Apps/Sys'))) {
    walk(path.join(root, 'Apps/Sys'));
  }
  // the user-made buildings' pictures (Customize Your City)
  if (fs.existsSync(path.join(root, 'Apps/BARender'))) {
    walk(path.join(root, 'Apps/BARender'));
  }
  if (backwards) {
    files.reverse();
  }
  for (const rel of files) {
    assets.addFile(rel, new Uint8Array(fs.readFileSync(path.join(root, rel))));
  }
  return assets;
}
export function png(surf) {
  const chunk = (t, d) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(d.length);
    const td = Buffer.concat([Buffer.from(t), d]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(zlib.crc32(td));
    return Buffer.concat([len, td, c]);
  };
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(surf.w, 0);
  ih.writeUInt32BE(surf.h, 4);
  ih[8] = 8;
  ih[9] = 6;
  const src = Buffer.from(surf.px.buffer, surf.px.byteOffset, surf.w * surf.h * 4);
  const rows = Buffer.alloc((surf.w * 4 + 1) * surf.h);
  for (let y = 0; y < surf.h; y++) {
    src.copy(rows, y * (surf.w * 4 + 1) + 1, y * surf.w * 4, (y + 1) * surf.w * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]),
    chunk('IHDR', ih),
    chunk('IDAT', zlib.deflateSync(rows, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
export function render(scene, crop) {
  const c = crop || { x: 0, y: 0, w: scene.width, h: scene.height };
  const surf = new Surface(c.w, c.h, c.x, c.y);
  const vis = scene.render(surf);
  return { surf, drawn: vis.length };
}
if (process.argv[1] && process.argv[1].endsWith('render-node.mjs')) {
  const [, , root, cityFile, out, zoom = '1', rot = '0', ...rest] = process.argv;
  const opts = {};
  let crop = null;
  for (const a of rest) {
    if (a.startsWith('crop=')) {
      const [x, y, w, h] = a.slice(5).split(',').map(Number);
      crop = { x, y, w, h };
    } else {
      const [k, v] = a.split('=');
      opts[k] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
    }
  }
  const t = Date.now();
  const assets = loadAssets(root);
  const city = new City(new Uint8Array(fs.readFileSync(cityFile)));
  const scene = new Scene(city, assets, +zoom, +rot, opts);
  const { surf, drawn } = render(scene, crop);
  fs.writeFileSync(out, png(surf));
  console.log(
    out,
    'scene',
    scene.width,
    'x',
    scene.height,
    'sea',
    scene.sea,
    'items',
    scene.items.length,
    'drawn',
    drawn,
    'missing',
    scene.missing,
    'ms',
    Date.now() - t,
  );
}
