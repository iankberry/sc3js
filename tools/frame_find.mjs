// Finds the game's own interface pictures in a still frame of the game (a longplay frame cut
// with tools/video_frames.swift --png, or a screen grab), and prints where each one is.  The
// game keeps no layout file: where a window puts its pieces is in its code, so a layout is
// measured by finding the decoded pictures in a picture of the running game
// (docs/ui/INTERFACE-NOTES.md, "What is program, not data").  Needs nothing but Node.
//
//   node tools/frame_find.mjs FRAME.png [more frames or folders of frames ...] [options]
//
//   --game DIR          the game folder (default: game/ beside tools/)
//   --files a,b         which picture files to look for, by the names of gameui/art.js UI_FILE
//                       (default: frame,bar1024)
//   --only 0x1001,...   only pictures whose number contains one of these (hex, as printed)
//   --region x,y,w,h    look only where a picture's top left corner is inside this rectangle
//   --loose N           how far a pixel may be off, a channel, on average (default 14: video)
//   --tally             over many frames: one line for each picture and place, with how many
//                       frames it was found in and the first of them, and no line per frame
//   --rows x,y,w,h      instead of looking for pictures, print the frame's pixels in that
//                       rectangle row by row as runs of one colour (for lettering and lines)
//   --cols x,y,w,h      the same column by column
//
// A picture that holds several states side by side (a button's four, 144 x 36) is looked for a
// state at a time; the line says which (#0 disabled, #1 normal, #2 pressed, #3 under the pointer).
// A line reads:   picture-number #state  x y w h  off=average difference
//
// The frames show the game's artwork: keep them under local/, never in the repository.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { UI_FILE, UiArt } from "../src/gameui/art.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf("--" + name);
  if (at < 0) {
    return fallback;
  }
  const [, value] = args.splice(at, 2);
  return value;
};
const numbers = (text) => (text ? text.split(",").map(Number) : null);
const game = option("game", path.join(here, "..", "game"));
const files = option("files", "frame,bar1024").split(",");
const only = (option("only", "") || "")
  .split(",")
  .filter(Boolean)
  .map((n) => n.toLowerCase().replace(/^0x/, ""));
const region = numbers(option("region", ""));
const loose = Number(option("loose", "14"));
const tallyAt = args.indexOf("--tally");
const tally = tallyAt >= 0 ? new Map() : null;
if (tally) {
  args.splice(tallyAt, 1);
}
const rows = numbers(option("rows", ""));
const cols = numbers(option("cols", ""));

// A PNG as { w, h, px } with px the bytes R, G, B of each pixel.  8 bits a channel, with or
// without alpha, not interlaced: what macOS and ffmpeg write.
function readPng(file) {
  const bytes = fs.readFileSync(file);
  let at = 8;
  let w = 0;
  let h = 0;
  let channels = 0;
  const data = [];
  while (at < bytes.length) {
    const length = bytes.readUInt32BE(at);
    const kind = bytes.toString("latin1", at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (kind === "IHDR") {
      w = body.readUInt32BE(0);
      h = body.readUInt32BE(4);
      const colour = body[9];
      if (body[8] !== 8 || (colour !== 2 && colour !== 6) || body[12]) {
        throw new Error(
          file +
            ": only 8-bit RGB or RGBA PNGs that are not interlaced are read",
        );
      }
      channels = colour === 2 ? 3 : 4;
    } else if (kind === "IDAT") {
      data.push(body);
    }
    at += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(data));
  const stride = w * channels;
  const px = new Uint8Array(w * h * 3);
  let before = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? out[i - channels] : 0;
      const b = before[i];
      const c = i >= channels ? before[i - channels] : 0;
      let add = 0;
      if (filter === 1) {
        add = a;
      } else if (filter === 2) {
        add = b;
      } else if (filter === 3) {
        add = (a + b) >> 1;
      } else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[i] = (line[i] + add) & 255;
    }
    for (let x = 0; x < w; x++) {
      px[(y * w + x) * 3] = out[x * channels];
      px[(y * w + x) * 3 + 1] = out[x * channels + 1];
      px[(y * w + x) * 3 + 2] = out[x * channels + 2];
    }
    before = out;
  }
  return { w, h, px };
}

const hex = (r, g, b) =>
  "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");

// Prints a rectangle of the frame as runs of one colour, along rows or along columns.
function printRuns(frame, [x0, y0, w, h], alongRows) {
  const outer = alongRows ? h : w;
  const inner = alongRows ? w : h;
  for (let o = 0; o < outer; o++) {
    const runs = [];
    let last = "";
    let count = 0;
    for (let i = 0; i < inner; i++) {
      const x = alongRows ? x0 + i : x0 + o;
      const y = alongRows ? y0 + o : y0 + i;
      const at = (y * frame.w + x) * 3;
      const colour = hex(frame.px[at], frame.px[at + 1], frame.px[at + 2]);
      if (colour !== last && count) {
        runs.push(last + (count > 1 ? "x" + count : ""));
        count = 0;
      }
      last = colour;
      count++;
    }
    runs.push(last + (count > 1 ? "x" + count : ""));
    console.log(
      (alongRows ? "y" + (y0 + o) : "x" + (x0 + o)) + ": " + runs.join(" "),
    );
  }
}

// The pictures to look for: each state of each picture as { name, w, h, px (0xAABBGGRR, 0 =
// see-through), probes }.  Pictures that are nearly one colour are left out: they are found
// everywhere.
function templates() {
  const art = new UiArt();
  const shared = path.join(game, "Apps", "Res", "UI", "Shared");
  for (const name of fs.readdirSync(shared)) {
    if (/\.ixf$/i.test(name)) {
      art.addFile(
        "apps/res/ui/shared/" + name,
        new Uint8Array(fs.readFileSync(path.join(shared, name))),
      );
    }
  }
  const wanted = files.map((name) => {
    if (!(name in UI_FILE)) {
      throw new Error(
        "no picture file called " +
          name +
          ": " +
          Object.keys(UI_FILE).join(", "),
      );
    }
    return UI_FILE[name];
  });
  const list = [];
  for (const key of art.pictures.keys()) {
    const [file, number] = key.split(":").map(Number);
    const label = (number >>> 0).toString(16).padStart(8, "0");
    if (
      !wanted.includes(file) ||
      (only.length && !only.some((part) => label.includes(part)))
    ) {
      continue;
    }
    const picture = art.picture(file, number);
    if (!picture) {
      continue;
    }
    // states side by side: four where the picture is about four times as wide as tall
    const states =
      picture.w % 4 === 0 &&
      picture.w / 4 <= picture.h * 1.4 &&
      picture.w > picture.h * 2
        ? 4
        : 1;
    const w = picture.w / states;
    for (let state = 0; state < states; state++) {
      const px = new Uint32Array(w * picture.h);
      for (let y = 0; y < picture.h; y++) {
        for (let x = 0; x < w; x++) {
          px[y * w + x] = picture.px[y * picture.w + state * w + x];
        }
      }
      const one = {
        name: label + (states > 1 ? " #" + state : ""),
        w,
        h: picture.h,
        px,
      };
      if (addProbes(one)) {
        list.push(one);
      }
    }
  }
  return list;
}

// Picks the pixels a place is tried by first: solid ones that differ most from each other, spread
// over the picture.  Returns false for a picture too plain to find.
function addProbes(one) {
  const solid = [];
  let sum = [0, 0, 0];
  for (let i = 0; i < one.px.length; i++) {
    const value = one.px[i];
    if (value >>> 24) {
      solid.push(i);
      sum = [
        sum[0] + (value & 255),
        sum[1] + ((value >> 8) & 255),
        sum[2] + ((value >> 16) & 255),
      ];
    }
  }
  if (solid.length < 40) {
    return false;
  }
  const mean = sum.map((v) => v / solid.length);
  let spread = 0;
  const far = (i) => {
    const value = one.px[i];
    return (
      Math.abs((value & 255) - mean[0]) +
      Math.abs(((value >> 8) & 255) - mean[1]) +
      Math.abs(((value >> 16) & 255) - mean[2])
    );
  };
  for (const i of solid) {
    spread += far(i);
  }
  if (spread / solid.length < 12) {
    return false;
  }
  // of sixteen slices of the picture, the pixel of each that is furthest from the average
  const probes = [];
  const slice = Math.ceil(solid.length / 16);
  for (let s = 0; s < solid.length; s += slice) {
    let best = solid[s];
    for (let k = s; k < Math.min(solid.length, s + slice); k += 3) {
      if (far(solid[k]) > far(best)) {
        best = solid[k];
      }
    }
    probes.push(best);
  }
  one.probes = probes;
  one.solid = solid;
  return true;
}

// Every place the picture is in the frame, best first, at most five.
function find(frame, one) {
  const [rx, ry, rw, rh] = region || [0, 0, frame.w, frame.h];
  const x1 = Math.min(frame.w - one.w, rx + rw - 1);
  const y1 = Math.min(frame.h - one.h, ry + rh - 1);
  const near = loose * 3.5;
  const found = [];
  for (let y = Math.max(0, ry); y <= y1; y++) {
    for (let x = Math.max(0, rx); x <= x1; x++) {
      let ok = true;
      for (const i of one.probes) {
        const value = one.px[i];
        const at = ((y + ((i / one.w) | 0)) * frame.w + x + (i % one.w)) * 3;
        if (
          Math.abs(frame.px[at] - (value & 255)) > near ||
          Math.abs(frame.px[at + 1] - ((value >> 8) & 255)) > near ||
          Math.abs(frame.px[at + 2] - ((value >> 16) & 255)) > near
        ) {
          ok = false;
          break;
        }
      }
      if (!ok) {
        continue;
      }
      let off = 0;
      for (const i of one.solid) {
        const value = one.px[i];
        const at = ((y + ((i / one.w) | 0)) * frame.w + x + (i % one.w)) * 3;
        off +=
          Math.abs(frame.px[at] - (value & 255)) +
          Math.abs(frame.px[at + 1] - ((value >> 8) & 255)) +
          Math.abs(frame.px[at + 2] - ((value >> 16) & 255));
      }
      off /= one.solid.length * 3;
      if (off <= loose) {
        found.push({ x, y, off });
      }
    }
  }
  // one place a spot: of places a pixel or two apart, the best
  found.sort((a, b) => a.off - b.off);
  const kept = [];
  for (const place of found) {
    if (
      !kept.some(
        (k) => Math.abs(k.x - place.x) < 4 && Math.abs(k.y - place.y) < 4,
      )
    ) {
      kept.push(place);
    }
    if (kept.length === 5) {
      break;
    }
  }
  return kept;
}

const frames = [];
for (const arg of args) {
  if (fs.statSync(arg).isDirectory()) {
    for (const name of fs.readdirSync(arg).sort()) {
      if (/\.png$/i.test(name)) {
        frames.push(path.join(arg, name));
      }
    }
  } else {
    frames.push(arg);
  }
}
if (!frames.length) {
  console.error(
    "usage: node tools/frame_find.mjs FRAME.png ... [--files frame,bar1024] [--region x,y,w,h]",
  );
  process.exit(2);
}
const wantedPictures = rows || cols ? [] : templates();
for (const file of frames) {
  const frame = readPng(file);
  console.log("== " + path.basename(file) + " " + frame.w + " x " + frame.h);
  if (rows) {
    printRuns(frame, rows, true);
  }
  if (cols) {
    printRuns(frame, cols, false);
  }
  const lines = [];
  for (const one of wantedPictures) {
    for (const place of find(frame, one)) {
      lines.push([
        place.y,
        place.x,
        `${one.name}  ${place.x} ${place.y} ${one.w} ${one.h}  off=${place.off.toFixed(1)}`,
      ]);
    }
  }
  lines.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, , line] of lines) {
    if (tally) {
      const key = line.replace(/\s+off=.*$/, "");
      const seen = tally.get(key) || { count: 0, first: path.basename(file) };
      seen.count++;
      tally.set(key, seen);
    } else {
      console.log(line);
    }
  }
}
if (tally) {
  console.log(
    "== found in " +
      frames.length +
      " frames: picture, place, size, frames, first frame",
  );
  const place = (key) => key.split(/\s{2}/)[1].split(" ").map(Number);
  const keys = [...tally.keys()].sort(
    (a, b) => place(a)[1] - place(b)[1] || place(a)[0] - place(b)[0],
  );
  for (const key of keys) {
    const seen = tally.get(key);
    console.log(key + "  x" + seen.count + "  " + seen.first);
  }
}
