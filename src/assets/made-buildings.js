// The part of the asset library that keeps the Building List of Customize Your City as the
// Building List Editor leaves it: the user-made buildings of BAT.DAT less those taken off the list,
// and the buildings put on it from .bld files.  docs/systems/CUSTOMIZE-NOTES.md, "The Building
// List Editor", has the rules and what is an estimate.
//
// The game puts a building on the list by drawing it: its tick hands the .bld files to the
// Building Architect's renderer (SIMINIT.DLL 0x10006c35 calls SIMBABLD's), which draws each
// building's block model into BAT.DAT's 20 pictures and writes BAT.DAT again without the buildings
// taken off.  The port does not draw block models.  It makes the pictures from the one picture a
// .bld holds, the building as the Architect drew it in the first view (BLD_FORMAT.md, section 3):
// the art cut to its box and scaled so that the box is as wide as the lot at each zoom (the
// pictures of BAT.DAT are the lot's width: 8, 16, 32 and 64 pixels a tile), its anchor a quarter
// of the lot's width above its bottom, as BAT.DAT's are; the second and fourth views are the
// picture turned over left to right, the third the picture as it is (the light falls on the
// left in the first and third views).  The nearest zoom is the third's pictures drawn twice as
// large, as BAT.DAT's are.  A building drawn so shows its first side from every view: an estimate.

// The type the made pictures and tables are filed under: no file of the game has it.
export const MADE_TYPE = 0x4d414445;

// How many points of the picture are looked at, across and down, for each pixel made.
const SAMPLES = 4;

// The box of a picture's art: the smallest rectangle holding every pixel it does not leave out.
export function artBox(picture) {
  let left = picture.w;
  let top = picture.h;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < picture.h; y++) {
    for (let x = 0; x < picture.w; x++) {
      if (picture.px[y * picture.w + x] >>> 24) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  return right < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

// The part `box` of a picture drawn `w` x `h`, turned over left to right with `mirror`: each pixel
// the mean of the points of the box under it that are not left out, and left out itself where
// fewer than half are not.
export function resample(picture, box, w, h, mirror = false) {
  const px = new Uint32Array(w * h);
  const across = box.w / w;
  const down = box.h / h;
  const points = SAMPLES * SAMPLES;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let j = 0; j < SAMPLES; j++) {
        const sy = Math.min(box.h - 1, Math.floor((y + (j + 0.5) / SAMPLES) * down));
        for (let i = 0; i < SAMPLES; i++) {
          const sx = Math.min(box.w - 1, Math.floor((x + (i + 0.5) / SAMPLES) * across));
          const colour = picture.px[(box.y + sy) * picture.w + box.x + sx];
          if (colour >>> 24) {
            r += colour & 0xff;
            g += (colour >>> 8) & 0xff;
            b += (colour >>> 16) & 0xff;
            n++;
          }
        }
      }
      if (2 * n >= points) {
        const at = y * w + (mirror ? w - 1 - x : x);
        px[at] =
          (0xff000000 |
            (Math.round(b / n) << 16) |
            (Math.round(g / n) << 8) |
            Math.round(r / n)) >>>
          0;
      }
    }
  }
  return px;
}

// The 16 pictures of a building made from its .bld picture: four zooms (0 to 3) by four views,
// in the order of a table's entries (zoom by zoom, view by view).  Each is { w, h, px, alpha, ox,
// oy }, or the list is empty when the picture has no art.
export function madePictures(lot, picture) {
  const box = picture && artBox(picture);
  if (!box || !lot) {
    return [];
  }
  const out = [];
  for (let zoom = 0; zoom < 4; zoom++) {
    const w = lot * (8 << zoom);
    const h = Math.max(1, Math.round((box.h * w) / box.w));
    const plain = resample(picture, box, w, h, false);
    const turned = resample(picture, box, w, h, true);
    for (let view = 0; view < 4; view++) {
      out.push({
        w,
        h,
        px: view % 2 ? turned : plain,
        alpha: false,
        ox: 0,
        oy: h - w / 4,
      });
    }
  }
  return out;
}

// Methods of Assets (see ./assets.js).
export const madeBuildingLoading = {
  // A building put on the list from a .bld (`bld` as formats/bld.js reads it): its pictures and
  // table are made and filed under MADE_TYPE, and it is answered as a user-made building of the
  // number its file gives.  `path` is the file it was read from.  Returns the building, or null
  // when its picture has no art.
  madeBuilding(bld, path) {
    const pictures = madePictures(bld.lot, bld.picture);
    if (!pictures.length) {
      return null;
    }
    // every building made gets numbers of its own, so that pictures kept by name elsewhere (the
    // page's canvases) are never another's
    const serial = ++this.madeSerial;
    const entries = [];
    pictures.forEach((one, index) => {
      const name = MADE_TYPE + ':' + (serial * 32 + index);
      this.madeSprites.set(name, { ...one, id: name });
      entries.push({ type: MADE_TYPE, num: serial * 32 + index, sprite: name, flag: 0 });
    });
    // the nearest zoom: the third's pictures drawn twice as large
    for (let view = 0; view < 4; view++) {
      entries.push({ ...entries[12 + view], flag: 2 });
    }
    this.madeTables.set(MADE_TYPE + ':' + serial, {
      flags: 0,
      zooms: 5,
      rots: 4,
      per: 20,
      frames: 1,
      animated: false,
      entries,
      emitters: [],
      scripts: [],
    });
    return {
      number: bld.number >>> 0,
      key: null,
      lot: bld.lot,
      table: [0, MADE_TYPE, serial],
      name: bld.name,
      architect: bld.architect,
      texts: ['', ''],
      own: bld.number >>> 0,
      path,
    };
  },
  // Puts the Building List in use: BAT.DAT's buildings less the numbers `removed`, and the
  // buildings `made` (madeBuilding's), each in place of any of the same number, as the game's
  // renderer writes them over BAT.DAT's.  The city's pictures are looked up again after.
  useBuildingList(removed = [], made = []) {
    const out = new Map(this.batBuildings);
    for (const number of removed) {
      out.delete(number >>> 0);
    }
    for (const one of made) {
      if (one) {
        out.set(one.number, one);
      }
    }
    this.userBuildings = out;
    this.cache.clear();
    this.replacementsShown = null;
  },
};
