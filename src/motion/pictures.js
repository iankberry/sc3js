// The pictures of what moves: a car or a person at a zoom and heading, the no-power bolt, smoke
// and flames by the frame, and the posts that mark a fire unit and a police unit.
import {
  BLAST,
  BLAST_ENDS,
  BLAST_MASK,
  BLAST_PIECE,
  BLAST_PIECE_FRAMES,
  BLAST_PIECE_SHADOW,
  BLAST_SIZE,
  BOLT,
  MUSHROOM,
  MUSHROOM_FRAMES,
  MUSHROOM_MASK,
  CREW_MARK,
  EFFECTS,
  SWARM,
  SWARM_FRAMES,
  SWARM_MASK,
  SWARM_SHADOW,
  LOCUST,
  LOCUST_MASK,
  CROP_SPRAY,
  CROP_SPRAY_FRAMES,
  CROP_SPRAY_MASK,
  SPECKS,
  SPECK_FRAMES,
  TOXIC_CLOUD,
  TOXIC_FRAMES,
  TOXIC_MASK,
  TOXIC_RAIN,
  TOXIC_SHADOW,
  UFO_BEAM,
  JUNK_FLASH,
  JUNK_FLASH_FRAMES,
  JUNK_FLASH_MASK,
  JUNK_PIECES,
  JUNK_PIECE_FRAMES,
  JUNK_PIECE_SHADOW,
  JUNK_SCORCHES,
  JUNK_SPLASH,
  JUNK_SPLASH_FRAMES,
  JUNK_SPLASH_MASK,
  UFO_BEAM_COLOUR,
  UFO_FRAMES,
  UFO_SAUCER,
  UFO_SHADOW,
  UFO_SMOKE,
  UFO_SMOKE_FRAMES,
  UFO_SMOKE_MASK,
  RADIATION_SIGN,
  FLAME,
  FLAME_FRAMES,
  FLAME_MASK,
  PLUMES,
  PLUME_FILE,
  SMOKE_BURSTS,
  SMOKE_FILE,
  SMOKE_LONG_REST,
  SMOKE_LOOPS,
  SMOKE_REST,
  SMOKE_STEP,
  SPRAY,
  SPRAY_FRAMES,
  SPRAY_MASK,
  TWIST_DIRT,
  TWIST_FRAMES,
  TWIST_MASK,
  TWIST_SPRAY_FRAMES,
  TWIST_WATER,
  WATER_COLOUR,
  WHIRL_FRAMES,
  hash,
} from './rules.js';

// Methods of Motion (see ./motion.js).
export const moverPictures = {
  // ----- artwork -----
  // one picture of a vehicle: 144 to a vehicle, three zooms (3/5, 4/5, 5/5) of 48: 32 headings on
  // the level, then 16 on slopes (the steeper slope first; up to the upper right, upper left, lower
  // left, lower right, then down the same four)
  table(id) {
    let found = this.tabs.get(id);
    if (!found) {
      found = this.assets.spriteTable(this.assets.occupant(0x57e, id).get(0x67)[0]);
      found.art = new Array(found.entries.length);
      this.tabs.set(id, found);
    }
    return found;
  },

  // Entry i of a picture table as a sprite, kept once decoded.
  picture(table, i) {
    let sprite = table.art[i];
    if (sprite === undefined) {
      const e = table.entries[i];
      sprite = table.art[i] = e ? this.assets.sprite(e.sprite) : null;
    }
    return sprite;
  },

  // A vehicle's picture at a zoom for its heading, or for the slope it is on; `frame` picks one of
  // the sets of 144 that a crowd of rioters has, one for each of its drawings (rioters.js).
  carSprite(id, zoom, heading, slope, frame = 0) {
    return this.picture(
      this.table(id),
      frame * 144 + (zoom - 2) * 48 + (slope >= 0 ? 32 + slope : heading),
    );
  },

  // the drawings of one of a person's animations, in the order they are shown (ANSPRATT); the
  // ordinary walk where it has no such animation
  frames(id, anim) {
    const all = this.assets.anims.get(id);
    const f = all && all.get(anim);
    return f && f.length ? f : this.assets.walks.get(id) || [];
  },

  // one picture of a person: for each drawing of an animation, eight headings at zoom 4/5 and eight
  // at 5/5
  walkerSprite(id, zoom, heading8, step, anim = 1) {
    const table = this.table(id);
    const cycle = this.frames(id, anim);
    const n = Math.floor(table.entries.length / 16);
    let frame = cycle.length ? cycle[step % cycle.length] : step % n;
    if (frame >= n) {
      frame = 0;
    }
    return this.picture(table, frame * 16 + (zoom - 3) * 8 + heading8);
  },

  // The no-power bolt's picture at a zoom, in one of its colours.
  bolt(zoom, colour) {
    const key = 'b' + zoom + colour;
    let known = this.art.get(key);
    if (known !== undefined) {
      return known;
    }
    const strip = this.assets.sprite((BOLT + zoom) >>> 0, EFFECTS);
    known = null;
    if (strip) {
      const w = Math.floor(strip.w / 3);
      const px = new Uint32Array(w * strip.h);
      for (let y = 0; y < strip.h; y++) {
        px.set(strip.px.subarray(y * strip.w + colour * w, y * strip.w + colour * w + w), y * w);
      }
      known = { w, h: strip.h, px, ox: strip.ox, oy: strip.oy, alpha: false };
    }
    this.art.set(key, known);
    return known;
  },

  // The radiation sign's picture at a zoom, for the view turned `rot` quarter-turns.
  radiationSign(zoom, rot) {
    const key = 'r' + zoom + rot;
    let known = this.art.get(key);
    if (known === undefined) {
      known = this.assets.sprite((RADIATION_SIGN + zoom + 5 * rot) >>> 0, EFFECTS) || null;
      this.art.set(key, known);
    }
    return known;
  },
  // The pictures of one of the game's effect strips (EffectSprites.dat): the strip cut into its
  // `frames` pictures, each with the mask strip (0..31, as for smoke) laid over its colours.  Null
  // where the game's files do not have it.
  strip(key, number, maskNumber, frames) {
    let known = this.art.get(key);
    if (known === undefined) {
      const col = this.assets.sprite(number >>> 0, EFFECTS);
      const mask = this.assets.sprite(maskNumber >>> 0, EFFECTS);
      known = null;
      if (col && mask && mask.alpha && mask.w === col.w && mask.h === col.h) {
        const w = Math.floor(col.w / frames);
        known = [];
        for (let f = 0; f < frames; f++) {
          const px = new Uint32Array(w * col.h);
          for (let y = 0; y < col.h; y++) {
            for (let x = 0; x < w; x++) {
              const at = y * col.w + f * w + x;
              const m = mask.px[at] >>> 24;
              if (m && col.px[at] >>> 24) {
                px[y * w + x] =
                  ((Math.min(255, Math.round((m * 255) / 31)) << 24) | (col.px[at] & 0xffffff)) >>>
                  0;
              }
            }
          }
          known.push({ w, h: col.h, px, ox: col.ox, oy: col.oy, alpha: true });
        }
      }
      this.art.set(key, known);
    }
    return known;
  },

  // One drawing of a power plant's explosion at a zoom (rules.js, BLAST), or null.
  blast(zoom, frame) {
    const number = BLAST + 5 * BLAST_SIZE + zoom;
    const known = this.strip('b' + zoom, number, number + BLAST_MASK, BLAST_ENDS.length);
    return known && frame < known.length ? known[frame] : null;
  },

  // One drawing of a nuclear plant's mushroom cloud at a zoom (rules.js, MUSHROOM), or null.
  mushroom(zoom, frame) {
    if (frame >= MUSHROOM_FRAMES) {
      return null;
    }
    const number = MUSHROOM + 32 * zoom + frame;
    const known = this.strip('m' + zoom + ':' + frame, number, number + MUSHROOM_MASK, 1);
    return known ? known[0] : null;
  },

  // One picture of a fire of a kind (rules.js, FLAME) at a zoom.
  flame(zoom, kind, frame) {
    const number = FLAME + 5 * kind + zoom;
    const known = this.strip('f' + zoom + ':' + kind, number, number + FLAME_MASK, FLAME_FRAMES);
    return known ? known[frame % FLAME_FRAMES] : null;
  },

  // One picture of the burst of spray where a fireman's water lands, at a zoom (rules.js,
  // SPRAY).
  spray(zoom, frame) {
    const number = SPRAY + zoom;
    const known = this.strip('y' + zoom, number, number + SPRAY_MASK, SPRAY_FRAMES);
    return known ? known[frame % SPRAY_FRAMES] : null;
  },

  // One drawing of a tornado's strip (rules.js, TWIST_DOWN, TWIST, TWIST_DIRT, TWIST_WATER) at a
  // zoom; the sprays have eleven drawings, the funnels eight.
  twister(zoom, number, frame) {
    const spray = number === TWIST_DIRT || number === TWIST_WATER;
    const frames = spray ? TWIST_SPRAY_FRAMES : TWIST_FRAMES;
    const at = (number + zoom) >>> 0;
    const known = this.strip('t' + at, at, at + TWIST_MASK, frames);
    return known ? known[frame % frames] : null;
  },

  // A swarm's shadow at a zoom (rules.js, SWARM_SHADOW).
  swarmShadow(zoom) {
    return this.shadowArt((SWARM_SHADOW + zoom) >>> 0);
  },
  // One of the single locusts that fly across the screen (rules.js, LOCUST), 0 to 4.
  locustArt(kind) {
    const at = (LOCUST + kind) >>> 0;
    const known = this.strip('j' + kind, at, at + LOCUST_MASK, 1);
    return known ? known[0] : null;
  },
  // One drawing of a crop duster's spray at a zoom (rules.js, CROP_SPRAY).
  cropSprayArt(zoom, frame) {
    const at = (CROP_SPRAY + zoom) >>> 0;
    const known = this.strip('c' + zoom, at, at + CROP_SPRAY_MASK, CROP_SPRAY_FRAMES);
    return known && frame < known.length ? known[frame] : null;
  },
  // One drawing of a swarm of locusts at a zoom (rules.js, SWARM).
  swarmArt(zoom, frame) {
    const at = (SWARM + zoom) >>> 0;
    const known = this.strip('l' + zoom, at, at + SWARM_MASK, SWARM_FRAMES);
    return known ? known[frame % SWARM_FRAMES] : null;
  },

  // One drawing of a toxic cloud at a zoom, its shadow (rules.js, TOXIC_CLOUD, TOXIC_SHADOW), its
  // rain, and one drawing of the specks its rain leaves on the ground (SPECKS: 0 coming, 1 going
  // on, 2 going).
  toxicArt(zoom, frame) {
    const at = (TOXIC_CLOUD + zoom) >>> 0;
    const known = this.strip('x' + zoom, at, at + TOXIC_MASK, TOXIC_FRAMES);
    return known ? known[frame % TOXIC_FRAMES] : null;
  },
  toxicShadow(zoom) {
    return this.shadowArt((TOXIC_SHADOW + zoom) >>> 0);
  },

  // A UFO's saucer at a zoom, one of its five drawings, its shadow, its beam and the smoke of a
  // bomb or a blast (rules.js, UFO_SAUCER and on).
  saucerArt(zoom, frame) {
    const key = 'u' + zoom;
    let known = this.art.get(key);
    if (known === undefined) {
      known = this.cut(this.assets.sprite((UFO_SAUCER + zoom) >>> 0, EFFECTS), UFO_FRAMES);
      this.art.set(key, known);
    }
    return known ? known[frame % UFO_FRAMES] : null;
  },
  saucerShadow(zoom) {
    return this.shadowArt((UFO_SHADOW + zoom) >>> 0);
  },
  beamArt(zoom, frame) {
    const key = 'e' + zoom;
    let known = this.art.get(key);
    if (known === undefined) {
      const raw = this.assets.sprite((UFO_BEAM + zoom) >>> 0, EFFECTS);
      known = null;
      if (raw && raw.alpha) {
        const px = new Uint32Array(raw.w * raw.h);
        for (let i = 0; i < px.length; i++) {
          const m = Math.min(31, raw.px[i] >>> 24);
          px[i] = m ? ((Math.round((m * 255) / 31) << 24) | UFO_BEAM_COLOUR) >>> 0 : 0;
        }
        known = this.cut({ ...raw, px, alpha: true }, UFO_FRAMES);
      }
      this.art.set(key, known);
    }
    return known ? known[frame % UFO_FRAMES] : null;
  },
  ufoSmoke(zoom, kind, frame) {
    if (frame < 0 || frame >= UFO_SMOKE_FRAMES) {
      return null;
    }
    const at = (UFO_SMOKE[kind % UFO_SMOKE.length] + zoom) >>> 0;
    const known = this.strip('s' + at, at, at + UFO_SMOKE_MASK, UFO_SMOKE_FRAMES);
    return known ? known[frame] : null;
  },
  // Space junk at a zoom (rules.js, JUNK_PIECES and on): one drawing of a falling piece (kind 0 or
  // 1) or of its shadow, of the flash or the splash where it lands, and a scorch mark (size 0 to 3).
  junkPiece(zoom, kind, frame, shadow = false) {
    const at = (JUNK_PIECES[kind] + (shadow ? JUNK_PIECE_SHADOW : 0) + zoom) >>> 0;
    const key = 'p' + at;
    let known = this.art.get(key);
    if (known === undefined) {
      known = this.cut(this.assets.sprite(at, EFFECTS), JUNK_PIECE_FRAMES);
      this.art.set(key, known);
    }
    return known ? known[frame % JUNK_PIECE_FRAMES] : null;
  },
  junkFlash(zoom, frame) {
    if (frame < 0 || frame >= JUNK_FLASH_FRAMES) {
      return null;
    }
    const at = (JUNK_FLASH + zoom) >>> 0;
    const known = this.strip('g' + zoom, at, at + JUNK_FLASH_MASK, JUNK_FLASH_FRAMES);
    return known ? known[frame] : null;
  },
  junkSplash(zoom, frame) {
    if (frame < 0 || frame >= JUNK_SPLASH_FRAMES) {
      return null;
    }
    const at = (JUNK_SPLASH + zoom) >>> 0;
    const known = this.strip('q' + zoom, at, at + JUNK_SPLASH_MASK, JUNK_SPLASH_FRAMES);
    return known ? known[frame] : null;
  },
  junkScorch(zoom, size) {
    return this.assets.sprite((JUNK_SCORCHES[size] + zoom) >>> 0, EFFECTS) || null;
  },
  // One drawing of a piece a blast throws (rules.js, BLAST_PIECE), or of its shadow.
  blastPiece(zoom, kind, frame, shadow = false) {
    const at = (BLAST_PIECE + 5 * kind + (shadow ? BLAST_PIECE_SHADOW : 0) + zoom) >>> 0;
    const key = 'bp' + at;
    let known = this.art.get(key);
    if (known === undefined) {
      known = this.cut(this.assets.sprite(at, EFFECTS), BLAST_PIECE_FRAMES);
      this.art.set(key, known);
    }
    return known ? known[frame % BLAST_PIECE_FRAMES] : null;
  },
  // A picture cut into `frames` side by side, each with the picture's own anchor, or null.
  cut(raw, frames) {
    if (!raw) {
      return null;
    }
    const w = Math.floor(raw.w / frames);
    const out = [];
    for (let f = 0; f < frames; f++) {
      const px = new Uint32Array(w * raw.h);
      for (let y = 0; y < raw.h; y++) {
        px.set(raw.px.subarray(y * raw.w + f * w, y * raw.w + f * w + w), y * w);
      }
      out.push({ w, h: raw.h, px, ox: raw.ox, oy: raw.oy, alpha: raw.alpha });
    }
    return out;
  },
  // A shadow from the game's files: a plain 8-bit picture whose value says how much light is left
  // on the ground under it, in fifteenths (15 the ground as it is, 12 under the middle of a swarm),
  // made into black with as much solidity as the light it takes away.
  shadowArt(number) {
    const key = 'h' + number;
    let known = this.art.get(key);
    if (known === undefined) {
      const raw = this.assets.sprite(number, EFFECTS);
      known = null;
      if (raw && raw.alpha) {
        const px = new Uint32Array(raw.w * raw.h);
        for (let i = 0; i < px.length; i++) {
          const light = Math.min(15, raw.px[i] >>> 24);
          px[i] = (Math.round(((15 - light) * 255) / 15) << 24) >>> 0;
        }
        known = { w: raw.w, h: raw.h, px, ox: raw.ox, oy: raw.oy, alpha: true };
      }
      this.art.set(key, known);
    }
    return known;
  },
  toxicRain(zoom) {
    return this.assets.sprite((TOXIC_RAIN + zoom) >>> 0, EFFECTS) || null;
  },
  speckArt(zoom, part, frame) {
    const [number, mask] = SPECKS[part];
    const known = this.strip('k' + part + ':' + zoom, number + zoom, mask + zoom, SPECK_FRAMES);
    return known ? known[Math.min(frame, SPECK_FRAMES - 1)] : null;
  },

  // One drawing of a whirlpool's strip ([colours, mask]: rules.js WHIRL_OPEN, WHIRL_TURN,
  // WHIRL_SPLASH) at a zoom.
  whirlArt(zoom, [number, mask], frame, frames = WHIRL_FRAMES) {
    const known = this.strip('w' + number + ':' + zoom, number + zoom, mask + zoom, frames);
    return known ? known[frame % frames] : null;
  },

  // The post that marks where a fire unit has been sent, at a zoom; with SQUAD_MARK, a police
  // unit's.
  crewMark(zoom, id = CREW_MARK) {
    return this.assets.occupant(0x57e, id) ? this.picture(this.table(id), zoom * 4) : null;
  },

  // A drop of the water a fireman plays on a fire, at a zoom: a dot drawn here, since the game's
  // files have no picture of water (crews.js).
  drop(zoom) {
    const key = 'w' + zoom;
    let known = this.art.get(key);
    if (known === undefined) {
      const size = zoom < 2 ? 1 : zoom;
      const px = new Uint32Array(size * size).fill(WATER_COLOUR);
      if (size > 2) {
        // rounded: the corners are half as solid
        const corner = ((WATER_COLOUR & 0xffffff) | 0x80000000) >>> 0;
        for (const at of [0, size - 1, size * (size - 1), size * size - 1]) {
          px[at] = corner;
        }
      }
      known = { w: size, h: size, px, ox: size >> 1, oy: size >> 1, alpha: size > 2 };
      this.art.set(key, known);
    }
    return known;
  },

  // how many pictures an effect has, by part: [starting, repeating, stopping]
  smokeParts(id) {
    return id === 0xfc ? [8, 8, 7] : PLUMES[id] ? [0, PLUMES[id], 0] : null;
  },

  // A stack's own timing, the same in every view: how long it shows a picture (step, seconds),
  // where in its round it starts (phase, seconds) and, for smoke that starts and stops, its bursts:
  // for each, the pictures it runs for and the pictures' worth of rest after it.  After
  // SMOKE_BURSTS bursts the round (in pictures) begins again.
  smokePlan(id, a, b) {
    const parts = this.smokeParts(id);
    const unit = (n) => (hash(a + n * 7919, b) % 10000) / 10000;
    const step = SMOKE_STEP[0] + unit(1) * (SMOKE_STEP[1] - SMOKE_STEP[0]);
    const plan = { parts, step, phase: unit(2) * 60, bursts: null, round: parts ? parts[1] : 0 };
    if (!parts || !parts[0]) {
      return plan;
    }
    plan.bursts = [];
    plan.round = 0;
    for (let i = 0; i < SMOKE_BURSTS; i++) {
      const r = unit(10 + 3 * i);
      let loops = 0;
      while (r >= SMOKE_LOOPS[loops]) {
        loops++;
      }
      const run = parts[0] + parts[1] * loops + parts[2];
      const rest = Math.round(
        ((SMOKE_REST[0] + unit(11 + 3 * i) * (SMOKE_REST[1] - SMOKE_REST[0])) *
          (unit(12 + 3 * i) < SMOKE_LONG_REST ? 2 : 1)) /
          step,
      );
      plan.bursts.push(run, rest);
      plan.round += run + rest;
    }
    return plan;
  },

  // which picture a stack shows at a time: [part, picture], or null while it rests
  smokeAt(plan, time) {
    const parts = plan.parts;
    let n = Math.floor((time + plan.phase) / plan.step);
    if (!plan.bursts) {
      return [1, n % parts[1]];
    }
    const bursts = plan.bursts;
    let i = 0;
    n %= plan.round;
    while (n >= bursts[i] + bursts[i + 1]) {
      n -= bursts[i] + bursts[i + 1];
      i += 2;
    }
    const run = bursts[i];
    if (n >= run) {
      return null;
    }
    return n < parts[0]
      ? [0, n]
      : n < run - parts[2]
        ? [1, (n - parts[0]) % parts[1]]
        : [2, n - (run - parts[2])];
  },

  // one picture of smoke: the game's mask (0..31) laid over its colours
  smoke(id, zoom, part, frame) {
    const key = 's' + id + ':' + zoom + ':' + part + ':' + frame;
    let known = this.art.get(key);
    if (known !== undefined) {
      return known;
    }
    const number =
      id === 0xfc
        ? (0xdfdf0000 +
            [0x03, 0x5d, 0xb7][part] +
            (4 - zoom) * (part === 2 ? 0x10 : 0x12) +
            2 * frame) >>>
          0
        : ((id << 16) | ((zoom + 1) << 12) | (2 * frame)) >>> 0;
    const type = id === 0xfc ? SMOKE_FILE : (PLUME_FILE | id) >>> 0;
    const mask = this.assets.sprite(number, type);
    const col = this.assets.sprite(number + 1, type);
    known = null;
    if (mask && col && mask.alpha && mask.w === col.w && mask.h === col.h) {
      const px = new Uint32Array(mask.px.length);
      for (let i = 0; i < px.length; i++) {
        const m = mask.px[i] >>> 24;
        const c = col.px[i];
        if (m && c) {
          px[i] = ((Math.min(255, Math.round((m * 255) / 31)) << 24) | (c & 0xffffff)) >>> 0;
        }
      }
      known = { w: mask.w, h: mask.h, px, ox: mask.ox, oy: mask.oy, alpha: true };
    }
    this.art.set(key, known);
    return known;
  },
};
