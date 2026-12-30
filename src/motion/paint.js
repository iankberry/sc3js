// Putting what moves into a view: which cars, people, smoke, bolts, flames and fire crews fall in a
// part of a Scene and where, and drawing that list over a finished picture, behind whatever stands in front.
import {
  BLAST_ENDS,
  BLAST_PIECES_AT,
  MELTDOWN_PIECES_AT,
  BOLT_TIMES,
  CROWD_FRAMES,
  CROWD_STEP,
  FLAME_KIND,
  FLAME_STEP,
  HIGH_UP,
  IN_TUBE,
  MUSHROOM_STEP,
  SQUAD_MARK,
  TUBE_MOUTH,
  SPLASH_FRAMES,
  SPRAY_STEP,
  STEP_TIME,
  SPECK_FRAMES,
  STORM_STEP,
  SWARM_LIFT,
  UFO_SMOKE_FRAMES,
  JUNK_FLASH_FRAMES,
  JUNK_SPLASH_FRAMES,
  CROP_SPRAY_FRAMES,
  CROP_SPRAY_STEP,
  DUSTER_PLANE,
  TWIST,
  TWIST_DIRT,
  TWIST_DOWN,
  TWIST_FRAMES,
  TWIST_SECOND,
  TWIST_WATER,
  WATER_DROPS,
  WATER_RISE,
  WATER_TIME,
  WHIRL_FRAMES,
  WHIRL_OPEN,
  WHIRL_SPLASH,
  WHIRL_TURN,
  hash,
} from './rules.js';
import { spriteTurn, viewXY } from '../render/rotation.js';
import { BLD_TYP, NET_TYP } from '../edit/tables.js';
import { FIRE_TICK } from '../disasters/fire.js';
import { DUSTER_LIFT } from '../disasters/locusts.js';
import { UFO_BLAST_TICKS } from '../disasters/ufo.js';
import { JUNK_FLASH_TICKS, JUNK_SCORCH_TICKS } from '../disasters/junk.js';
import {
  PIECE_STEP_MS,
  explosionPieces,
  giveShadows,
  meltdownPieces,
  movePieces,
} from './blast-pieces.js';

// The furthest zoom (of 0 to 4) cars and people are drawn at, as in the game at its most: the
// closest three zooms for cars, the closest two for people.
export const DRAWN_FROM = { cars: 2, people: 3 };

// Where the sky's things go in the view's list: after anything on the ground (sky.js).
const SKY_ORDER = 1e7;

// How many grey puffs rise over a raging riot, and how far from it, in tiles (estimates).
export const RIOT_PUFFS = 6;
export const RIOT_PUFF_REACH = 3;

// Methods of Motion (see ./motion.js).
export const moverPlacing = {
  // ----- what to draw -----
  // Everything that shows in the part of a scene from (x0, y0) to (x1, y1), back to front.  Each
  // entry: the picture, where its top left goes, the point of the ground it stands on (gx, gy, and
  // u, v in view coordinates), how solid it is (a, of 256), the building it belongs to, which
  // does not hide it, and whether it rides high (on a highway, or the upper half of an on-ramp),
  // where a highway's wall does not hide it, and the buildings close by that do not hide it either
  // (near, a Set; a tornado's).  Cars show from zoom 3/5 in, people from 4/5, as in the game.  A scene of the
  // subway under the ground has only the subway's trains, where the tube has a window to see them
  // by (streets.js); one of the pipes has nothing; a scene of the surface has everything else.
  movers(scene, x0, y0, x1, y1) {
    const out = [];
    const zoom = scene.zoom;
    // the furthest zoom each is drawn at: a page may draw them at fewer (the game's Preferences,
    // "Traffic Visible" and "Sims Visible"; a crowd of rioters moves as a car and goes with them)
    const from = this.drawnFrom || DRAWN_FROM;
    const rot = scene.rot;
    const spot = { x: 0, y: 0, dx: 0, dy: 0, lift: 0, rise: 0, h: 0, sx: 0, sy: 0, u: 0, v: 0 };
    const margin = 3 * scene.tileWidth;
    const push = (sprite, sx, sy, u, v, lift, a, skip, high = false, near = null) => {
      if (sx < x0 - margin || sx > x1 + margin || sy < y0 - margin || sy - lift > y1 + margin) {
        return;
      }
      out.push({
        sprite,
        x: Math.round(sx - sprite.ox),
        y: Math.round(sy - lift - sprite.oy),
        gx: Math.round(sx),
        gy: Math.round(sy),
        u,
        v,
        a,
        skip,
        high,
        // in the air over the ground: only what stands in front of it hides it, pixel by pixel
        aloft: high && lift > 0,
        near,
      });
    };
    const put = (sprite, x, y, h, a, skip, lift = 0, near = null) => {
      const [sx, sy, u, v] = scene.point(x, y, h);
      push(sprite, sx, sy, u, v, lift, a, skip, false, near);
    };
    const turn = (dx, dy) => {
      let du;
      let dv;
      switch (rot) {
        case 0:
          du = dx;
          dv = dy;
          break;
        case 1:
          du = dy;
          dv = -dx;
          break;
        case 2:
          du = -dx;
          dv = -dy;
          break;
        default:
          du = -dy;
          dv = dx;
      }
      return (Math.round((Math.atan2(-dv, -du) / Math.PI) * 16) + 32) & 31;
    };
    const seen = (a) => {
      this.where(a, spot);
      spot.h = this.level(a.k, spot.x, spot.y, spot.lift);
      const point = scene.point(spot.x, spot.y, spot.h);
      spot.sx = point[0];
      spot.sy = point[1];
      spot.u = point[2];
      spot.v = point[3];
      return !(
        spot.sx < x0 - margin ||
        spot.sx > x1 + margin ||
        spot.sy < y0 - margin ||
        spot.sy > y1 + margin
      );
    };
    if (scene.options.underground) {
      const N = this.N;
      for (const car of zoom >= from.cars && scene.options.subway ? this.cars : []) {
        if (car.rail !== IN_TUBE || car.under > 0) {
          continue;
        }
        this.where(car, spot);
        // it goes out of sight towards the middle of a tile where the tube closes
        const tx = car.k % N;
        const from = Math.hypot(spot.x - tx - 0.5, spot.y - (car.k - tx) / N - 0.5);
        const solid = this.subShown[car.k] === 2 ? Math.min(1, from / TUBE_MOUTH) : 1;
        const height = this.groundAt(spot.x, spot.y) + spot.lift;
        const sprite = this.carSprite(car.art, zoom, turn(spot.dx, spot.dy), -1);
        if (sprite) {
          put(sprite, spot.x, spot.y, height, Math.round(car.fade * solid * 256), null);
        }
      }
      out.sort((m, n) => m.u + m.v - (n.u + n.v));
      return out;
    }
    if (zoom >= from.people) {
      for (const walker of this.walkers) {
        // walking, its drawings go round with the clock; standing, the animation plays from its
        // start
        if (!seen(walker)) {
          continue;
        }
        const step =
          walker.stand > 0
            ? Math.floor((walker.standFor - walker.stand) / STEP_TIME)
            : Math.floor(this.time / STEP_TIME + walker.n);
        const sprite = this.walkerSprite(
          walker.art,
          zoom,
          ((turn(spot.dx, spot.dy) + 2) >> 2) & 7,
          step,
          walker.anim,
        );
        if (sprite) {
          const solid = Math.round(walker.fade * this.shown(walker.k, spot.x, spot.y) * 256);
          push(sprite, spot.sx, spot.sy, spot.u, spot.v, 0, solid, null);
        }
      }
    }
    if (zoom >= from.cars) {
      for (const car of this.cars) {
        if (car.rail === IN_TUBE || !seen(car)) {
          continue;
        }
        const heading = turn(spot.dx, spot.dy);
        let slope = -1;
        if (heading % 8 === 0) {
          const n = Math.hypot(spot.dx, spot.dy) || 1;
          const rise =
            this.heightAt(spot.x + (spot.dx / n) * 0.3, spot.y + (spot.dy / n) * 0.3) -
            this.heightAt(spot.x - (spot.dx / n) * 0.3, spot.y - (spot.dy / n) * 0.3) +
            spot.rise * 0.6;
          const steep = Math.abs(rise) / 0.6;
          if (steep > 0.5) {
            slope = (steep > 1.5 ? 0 : 8) + (rise < 0 ? 4 : 0) + heading / 8;
          }
        }
        // a crowd of rioters shows its drawings one after another
        // and so does a float of a parade (parade.js)
        const frames = car.crowd ? CROWD_FRAMES : car.frames || 0;
        const frame = frames > 1 ? Math.floor(this.time / CROWD_STEP + car.n) % frames : 0;
        const sprite = this.carSprite(car.art, zoom, heading, slope, frame);
        if (sprite) {
          // under a tunnel's arch it is out of sight
          const solid = Math.round(car.fade * this.shown(car.k, spot.x, spot.y) * 256);
          if (solid > 0) {
            push(sprite, spot.sx, spot.sy, spot.u, spot.v, 0, solid, null, spot.lift >= HIGH_UP);
          }
        }
      }
    }
    // planes, ships and helicopters (craft.js): a craft in the air is drawn over the ground it is above, high
    // enough that a highway's wall does not hide it
    if (zoom >= 2) {
      for (const c of this.craftList()) {
        const sprite = this.carSprite(c.art, zoom, turn(c.dx, c.dy), -1, c.frame || 0);
        const solid = Math.round(c.fade * 256);
        if (!sprite || solid <= 0) {
          continue;
        }
        const above = Math.max(0, c.h - c.ground);
        const [sx, sy, u, v] = scene.point(c.x, c.y, c.ground);
        const count = out.length;
        push(sprite, sx, sy, u, v, above * scene.heightStep, solid, null, above > 0);
        // the runways and strips lie flat: they hide no plane or ship; a ship, a boat or a wake is
        // on the water, under the bridges, which hide it (Scene.item's span).  What is on the water
        // is judged pixel by pixel along its length (`axis`, see paintMovers), so that a long ship
        // half under a bridge or half behind a pier goes under it only so far
        if (out.length > count) {
          const m = out[count];
          m.over = this.flatPieces;
          m.afloat = !!c.afloat;
          const n = Math.hypot(c.dx, c.dy);
          if (c.afloat && n > 0) {
            const [ax, ay, au, av] = scene.point(c.x + c.dx / n, c.y + c.dy / n, c.ground);
            m.axis = { ex: ax - sx, ey: ay - sy, du: au - u, dv: av - v };
          }
        }
      }
    }
    // swarms of locusts (disasters/locusts.js), flying SWARM_LIFT steps over the ground as a craft in the
    // air does, faded as they go
    const locusts = this.sim;
    if (locusts && locusts.plagues && locusts.plagues.length) {
      const share = locusts.stormShare || 0;
      const shadow = this.swarmShadow(zoom);
      for (const swarm of locusts.swarmsOut()) {
        const solid = Math.round((swarm.fade === undefined ? 1 : swarm.fade) * 256);
        const sprite =
          solid > 0 && this.swarmArt(zoom, Math.floor(this.time / STORM_STEP) + swarm.n);
        if (!sprite) {
          continue;
        }
        const x = swarm.px + (swarm.x - swarm.px) * share;
        const y = swarm.py + (swarm.y - swarm.py) * share;
        const [sx, sy, u, v] = scene.point(x, y, this.surfaceAt(x, y));
        // its shadow on the ground under it
        if (shadow) {
          push(shadow, sx, sy, u, v, 0, solid, null, false);
        }
        const lift = SWARM_LIFT * scene.heightStep;
        push(sprite, sx, sy, u, v, lift, solid, null, true);
        // in sight: the game's swarm says so to the sound (SIMDSTR.DLL 0x1000a8dd)
        const top = sy - lift - sprite.oy;
        const left = sx - sprite.ox;
        swarm.inSight = left < x1 && left + sprite.w > x0 && top < y1 && top + sprite.h > y0;
        // where its picture is, in the scene's pixels, for the Crop duster tool to aim at
        swarm.drawn = { left, top, w: sprite.w, h: sprite.h };
      }
    }
    // crop dusters (disasters/locusts.js), DUSTER_LIFT steps up, and the green puffs of their spray
    if (locusts && locusts.dusters && locusts.dusters.length && zoom >= 2) {
      const share = locusts.stormShare || 0;
      for (const duster of locusts.dusters) {
        const x = duster.px + (duster.x - duster.px) * share;
        const y = duster.py + (duster.y - duster.py) * share;
        const sprite = this.carSprite(DUSTER_PLANE, zoom, turn(duster.dx, duster.dy), -1, 0);
        if (sprite && x >= 0 && y >= 0 && x < locusts.N && y < locusts.N) {
          const [sx, sy, u, v] = scene.point(x, y, this.surfaceAt(x, y));
          push(sprite, sx, sy, u, v, DUSTER_LIFT * scene.heightStep, 256, null, true);
        }
        for (const puff of duster.puffs) {
          const frame = Math.floor(
            ((duster.ticks - puff.tick + share) * FIRE_TICK) / CROP_SPRAY_STEP,
          );
          const art = this.cropSprayArt(zoom, frame);
          if (art) {
            const [sx, sy, u, v] = scene.point(puff.x, puff.y, this.surfaceAt(puff.x, puff.y));
            // it falls from the plane to the ground as it spreads
            const lift = DUSTER_LIFT * scene.heightStep * (1 - frame / CROP_SPRAY_FRAMES);
            push(art, sx, sy, u, v, lift, 256, null, true);
          }
        }
      }
    }
    // toxic clouds (disasters/toxic.js), low over the ground with their shadows under them; while one
    // rains, its rain falls to the ground and the ground under it is speckled white
    if (locusts && locusts.toxics && locusts.toxics.length) {
      const share = locusts.stormShare || 0;
      const seen = this.toxicSeen || (this.toxicSeen = new WeakMap());
      for (const toxic of locusts.toxics) {
        if (!toxic.shown) {
          continue;
        }
        // the specks' drawing: counted from when the rain began or stopped
        let mark = seen.get(toxic);
        if (!mark || mark.raining !== toxic.raining) {
          mark = { raining: toxic.raining, t: this.time, was: !!mark };
          seen.set(toxic, mark);
        }
        const k = Math.floor((this.time - mark.t) / STORM_STEP);
        const specks = toxic.raining
          ? k < SPECK_FRAMES
            ? this.speckArt(zoom, 0, k)
            : this.speckArt(zoom, 1, k % SPECK_FRAMES)
          : mark.was && k < SPECK_FRAMES
            ? this.speckArt(zoom, 2, k)
            : null;
        for (const c of toxic.clouds) {
          const solid = Math.round(c.fade * 256);
          if (solid <= 0) {
            continue;
          }
          const x = c.px + (c.x - c.px) * share;
          const y = c.py + (c.y - c.py) * share;
          const ground = this.surfaceAt(x, y);
          if (specks) {
            put(specks, x, y, ground, solid, null);
          }
          const shadow = this.toxicShadow(zoom);
          if (shadow) {
            put(shadow, x, y, ground, solid, null);
          }
          const rain = toxic.raining && this.toxicRain(zoom);
          const [sx, sy, u, v] = scene.point(x, y, ground);
          if (rain) {
            // its foot on the ground, falling from the cloud
            push(rain, sx, sy, u, v, rain.h - rain.oy, solid, null);
          }
          const sprite = this.toxicArt(zoom, Math.floor(this.time / STORM_STEP) + c.n);
          if (sprite) {
            push(sprite, sx, sy, u, v, c.lift * scene.heightStep, solid, null, true);
          }
        }
      }
    }
    // space junk (disasters/junk.js): the scorch marks big hits leave, fading; each piece falling
    // with its shadow under it; the flash or the splash where one lands
    if (locusts && locusts.junks && locusts.junks.length) {
      const share = locusts.stormShare || 0;
      const frame = Math.floor(this.time / STORM_STEP);
      for (const junk of locusts.junks) {
        for (const scorch of junk.scorches) {
          const art = this.junkScorch(zoom, scorch.size);
          const solid = Math.round(
            256 * Math.max(0, 1 - (scorch.ticks + share) / JUNK_SCORCH_TICKS),
          );
          if (art && solid > 0) {
            put(art, scorch.x, scorch.y, this.surfaceAt(scorch.x, scorch.y), solid, null);
          }
        }
        for (const flash of junk.flashes) {
          const k = (flash.ticks + share) / (JUNK_FLASH_TICKS * 2);
          const art = flash.water
            ? this.junkSplash(zoom, Math.floor(k * JUNK_SPLASH_FRAMES))
            : this.junkFlash(zoom, Math.floor(k * JUNK_FLASH_FRAMES));
          if (art) {
            const [sx, sy, u, v] = scene.point(flash.x, flash.y, this.surfaceAt(flash.x, flash.y));
            push(art, sx, sy, u, v, 0, 256, null, true);
          }
        }
        for (const piece of junk.pieces) {
          const x = piece.px + (piece.x - piece.px) * share;
          const y = piece.py + (piece.y - piece.py) * share;
          const h = piece.ph + (piece.h - piece.ph) * share;
          const kind = junk.sev >= 50 ? 1 : 0;
          const [sx, sy, u, v] = scene.point(x, y, this.surfaceAt(x, y));
          const shadow = this.junkPiece(zoom, kind, frame + piece.n, true);
          if (shadow) {
            push(shadow, sx, sy, u, v, 0, 256, null, false);
          }
          const art = this.junkPiece(zoom, kind, frame + piece.n);
          if (art) {
            push(art, sx, sy, u, v, h * scene.heightStep, 256, null, true);
          }
        }
      }
    }
    // UFOs (disasters/ufo.js): the saucer up in the air with its shadow under it, its beam hanging
    // down while it beams, the smoke where its bombs land, and the smoke where it blows up
    if (locusts && locusts.ufos && locusts.ufos.length) {
      const share = locusts.stormShare || 0;
      const frame = Math.floor(this.time / STORM_STEP);
      for (const saucer of locusts.saucersOut()) {
        for (const bomb of saucer.bombs) {
          const art = this.ufoSmoke(
            zoom,
            bomb.kind || 0,
            Math.floor(((bomb.ticks + share) / UFO_BLAST_TICKS) * UFO_SMOKE_FRAMES),
          );
          if (art) {
            put(art, bomb.x, bomb.y, this.surfaceAt(bomb.x, bomb.y), 256, null);
          }
        }
        const x = saucer.px + (saucer.x - saucer.px) * share;
        const y = saucer.py + (saucer.y - saucer.py) * share;
        const [sx, sy, u, v] = scene.point(x, y, this.surfaceAt(x, y));
        const lift = saucer.lift * scene.heightStep;
        if (saucer.stage === 'blast') {
          const art = this.ufoSmoke(
            zoom,
            saucer.n,
            Math.floor(((saucer.ticks + share) / UFO_BLAST_TICKS) * UFO_SMOKE_FRAMES),
          );
          if (art) {
            push(art, sx, sy, u, v, lift, 256, null, true);
          }
          continue;
        }
        const solid = Math.round(saucer.fade * 256);
        if (solid <= 0) {
          continue;
        }
        const shadow = this.saucerShadow(zoom);
        if (shadow) {
          push(shadow, sx, sy, u, v, 0, solid, null, false);
        }
        const beam = saucer.beam && this.beamArt(zoom, frame + saucer.n);
        if (beam) {
          push(beam, sx, sy, u, v, lift, solid, null, true);
        }
        const sprite = this.saucerArt(zoom, frame + saucer.n);
        if (sprite) {
          push(sprite, sx, sy, u, v, lift, solid, null, true);
        }
        saucer.inSight = sx > x0 && sx < x1 && sy - lift > y0 && sy - lift < y1;
      }
    }
    // bolts and smoke stand still, so where they go in this view is worked out once
    let fixed = this.placed.get(scene);
    if (!fixed) {
      this.placed.set(scene, (fixed = this.place(scene)));
    }
    for (const bolt of fixed.bolts) {
      let t = (this.time + bolt.phase) % (BOLT_TIMES[0] + BOLT_TIMES[1] + BOLT_TIMES[2]);
      let c = 0;
      while (c < 2 && t >= BOLT_TIMES[c]) {
        t -= BOLT_TIMES[c++];
      }
      const sprite = this.bolt(zoom, c);
      if (sprite) {
        put(sprite, bolt.x, bolt.y, bolt.h, 256, bolt.b);
      }
    }
    // the radiation signs lie on the ground and hide behind what stands in front of them
    for (const sign of fixed.signs) {
      const sprite = this.radiationSign(zoom, rot);
      if (sprite) {
        put(sprite, sign.x, sign.y, sign.h, 256, null);
      }
    }
    for (const puff of fixed.smoke) {
      const at = puff.plan.parts && this.smokeAt(puff.plan, this.time);
      if (!at) {
        continue;
      }
      const sprite = this.smoke(puff.id, zoom, at[0], at[1]);
      if (sprite) {
        push(sprite, puff.sx, puff.sy, puff.u, puff.v, puff.lift, 256, puff.b);
      }
    }
    // fire (disasters/fire.js): one flame in the middle of each thing that burns, which its own building
    // does not hide, and a post where each fire unit has been sent; riots (disasters/riot.js): a post
    // where each police unit has been sent
    const sim = this.sim;
    for (const [x, y] of (sim && sim.squads) || []) {
      const sprite = this.crewMark(zoom, SQUAD_MARK);
      if (sprite) {
        const under = sim.burnable(x, y);
        put(
          sprite,
          x + 0.5,
          y + 0.5,
          this.heightAt(x + 0.5, y + 0.5),
          256,
          (under && under.building) || null,
        );
      }
    }
    // a raging riot: grey puffs of smoke drifting over its district (longplay 1, parts 9, 16 and
    // 18).  Which of the game's effects they are was not found; here the game's grey smoke (Smoke.DAT,
    // effect 0xfc) rises at RIOT_PUFFS places within RIOT_PUFF_REACH tiles of the riot, each with
    // its own bursts (an estimate)
    for (const riot of (sim && sim.riots) || []) {
      if (riot.state !== 'raging') {
        continue;
      }
      if (!riot.puffs) {
        riot.puffs = [];
        for (let i = 0; i < RIOT_PUFFS; i++) {
          const a = riot.x * 31 + riot.y * 17 + i * 101;
          const dx = (hash(a, 1) % (2 * RIOT_PUFF_REACH * 100)) / 100 - RIOT_PUFF_REACH;
          const dy = (hash(a, 2) % (2 * RIOT_PUFF_REACH * 100)) / 100 - RIOT_PUFF_REACH;
          const x = Math.max(0, Math.min(this.N - 0.5, riot.x + 0.5 + dx));
          const y = Math.max(0, Math.min(this.N - 0.5, riot.y + 0.5 + dy));
          riot.puffs.push({ x, y, plan: this.smokePlan(0xfc, a, i * 13) });
        }
      }
      for (const puff of riot.puffs) {
        const at = puff.plan.parts && this.smokeAt(puff.plan, this.time);
        const sprite = at && this.smoke(0xfc, zoom, at[0], at[1]);
        if (sprite) {
          put(sprite, puff.x, puff.y, this.heightAt(puff.x, puff.y), 256, null);
        }
      }
    }
    if (sim && sim.fires) {
      for (const fire of sim.fires) {
        const x = fire.x + fire.w / 2;
        const y = fire.y + fire.d / 2;
        const sprite = this.flame(
          zoom,
          FLAME_KIND[fire.size],
          Math.floor(this.time / FLAME_STEP) + (hash(fire.x, fire.y) % 15),
        );
        if (sprite) {
          put(sprite, x, y, this.heightAt(x, y), 256, fire.building || null);
        }
      }
      for (const [x, y] of sim.crews) {
        const sprite = this.crewMark(zoom);
        if (sprite) {
          // sent onto a building, it stands in front of it
          const under = sim.burnable(x, y);
          put(
            sprite,
            x + 0.5,
            y + 0.5,
            this.heightAt(x + 0.5, y + 0.5),
            256,
            (under && under.building) || null,
          );
        }
      }
    }
    // the crews at the fires (crews.js): the firemen, from zoom 4/5 in as other people, and the
    // water each plays on his fire, as drops along a jet that rises between him and the flames
    const drop = this.drop(zoom);
    for (const crew of this.crewsOut) {
      for (const man of crew.men) {
        const ground = this.heightAt(man.x, man.y);
        const solid = Math.round(man.fade * 256);
        if (zoom >= 3) {
          const step = man.walks ? Math.floor((this.time * 2) / STEP_TIME + man.n) : 0;
          const heading = ((turn(man.hx, man.hy) + 2) >> 2) & 7;
          const sprite = this.walkerSprite(man.art, zoom, heading, step, 1);
          if (sprite) {
            put(sprite, man.x, man.y, ground, solid, null);
          }
        }
        const fire = man.to;
        if (!man.spray || !fire || !drop) {
          continue;
        }
        const cx = fire.x + fire.w / 2;
        const cy = fire.y + fire.d / 2;
        const rise = this.heightAt(cx, cy) - ground;
        const own = fire.building || null;
        for (let i = 0; i < WATER_DROPS; i++) {
          const t = (this.time / WATER_TIME + (i + (man.n % 7) / 7) / WATER_DROPS) % 1;
          const lift = (0.1 + 0.2 * t + WATER_RISE * 4 * t * (1 - t)) * scene.tileWidth;
          const x = man.x + (cx - man.x) * t;
          const y = man.y + (cy - man.y) * t;
          put(drop, x, y, ground + rise * t, solid, own, lift);
        }
        const burst = this.spray(zoom, Math.floor(this.time / SPRAY_STEP) + man.n);
        if (burst) {
          put(burst, cx, cy, ground + rise, solid, own, 0.08 * scene.tileWidth);
        }
      }
    }
    if (sim && sim.tornadoes) {
      this.placeStorms(sim, zoom, put);
    }
    if (sim && sim.blasts && sim.blasts.length) {
      this.placeBlasts(sim, zoom, put);
    }
    // the sky (sky.js): its shadows on the ground; the clouds, the rain, the bolt and the birds
    // over everything, kept in the list by their whole picture, since a cloud is far wider than
    // the margin a car is given, and set behind nothing (`order` puts the rain behind its cloud
    // and the bolt in front)
    const aloft = (sprite, x, y, h, order) => {
      const [sx, sy, u, v] = scene.point(x, y, h);
      const left = sx - sprite.ox;
      const top = sy - sprite.oy;
      if (left > x1 || left + sprite.w < x0 || top > y1 || top + sprite.h < y0) {
        return;
      }
      const far = SKY_ORDER + (u + v) * 4 + order;
      out.push({
        sprite,
        x: Math.round(left),
        y: Math.round(top),
        gx: Math.round(sx),
        gy: Math.round(sy),
        u: far / 2,
        v: far / 2,
        a: 256,
        skip: null,
        high: true,
        aloft: true,
        near: null,
      });
    };
    this.placeSky(scene, put, aloft);
    out.sort((m, n) => m.u + m.v - (n.u + n.v));
    return out;
  },

  // Power plants blowing up (sim/utilities/radiation.js): the explosion, or a nuclear plant's
  // mushroom cloud, at the plant's first corner and the height of the ground there, as the game
  // places it (SIMUTIL 0x10006d07, 0x10009312); its drawings counted from the moment it was first
  // seen. The pieces it throws (blast-pieces.js) are set going 0.2 s in for an explosion and 0.4 s
  // for a cloud, while Other Animations is on, and moved on by the page's time since the last
  // frame; each is drawn with its shadow on the ground under it (while not too many are about),
  // one that falls into a building or other thing on a tile is slowed there, and one that comes
  // down in water ends in a splash.
  placeBlasts(sim, zoom, put) {
    const seen = this.blastSeen || (this.blastSeen = new WeakMap());
    for (const blast of sim.blasts) {
      let mark = seen.get(blast);
      if (!mark) {
        mark = { t: this.time, last: this.time, pieces: null, splashes: [] };
        seen.set(blast, mark);
      }
      const t = this.time - mark.t;
      const frame = blast.meltdown
        ? Math.floor(t / MUSHROOM_STEP)
        : BLAST_ENDS.findIndex((end) => t < end);
      const sprite =
        frame < 0 ? null : blast.meltdown ? this.mushroom(zoom, frame) : this.blast(zoom, frame);
      if (sprite) {
        put(sprite, blast.x, blast.y, this.heightAt(blast.x, blast.y), 256, null);
      }
      this.placeBlastPieces(blast, mark, zoom, put, () => this.piecesAbout(sim));
    }
  },

  // How many blasts' pieces are about.
  piecesAbout(sim) {
    let n = 0;
    for (const blast of sim.blasts) {
      const mark = this.blastSeen.get(blast);
      for (const p of (mark && mark.pieces) || []) {
        n += p.gone ? 0 : 1;
      }
    }
    return n;
  },

  // The top of what stands on the tile at a point, in the game's units (a step of land is 256):
  // the height it stands at and its own height (property 0x66's middle number, in steps), or null
  // when nothing stands there.
  occupantTop(x, y) {
    const editor = this.editor;
    if (!editor) {
      return null;
    }
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const building = editor.buildingAt(ix, iy);
    const on = building || editor.pieceAt(ix, iy);
    if (!on) {
      return null;
    }
    const record = editor.assets.occupant(building ? BLD_TYP : NET_TYP, on.id);
    const size = record && record.get(0x66);
    return (on.z + ((size && size[1]) || 0)) * 256;
  },

  // The pieces of one blast (placeBlasts).
  placeBlastPieces(blast, mark, zoom, put, about) {
    const t = this.time - mark.t;
    if (!mark.pieces) {
      if (t < (blast.meltdown ? MELTDOWN_PIECES_AT : BLAST_PIECES_AT) || this.piecesOff) {
        mark.last = this.time;
        return;
      }
      let seed = (blast.x * 7919 + blast.y * 104729 + (blast.meltdown ? 1 : 0)) >>> 0;
      const rnd = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const ground = this.heightAt(blast.x, blast.y);
      const count = about();
      mark.pieces = giveShadows(
        blast.meltdown
          ? meltdownPieces(rnd, blast.x, blast.y, ground)
          : explosionPieces(rnd, blast.x, blast.y, ground),
        count,
      );
    }
    // the time since the last frame, in steps short enough not to pass through the ground (a
    // frame held up long, the view hidden say, is taken as a quarter of a second)
    let ms = Math.min(250, (this.time - mark.last) * 1000);
    mark.last = this.time;
    const N = this.N;
    const land = (x, y) => {
      const ix = Math.max(0, Math.min(N - 1, Math.floor(x)));
      const iy = Math.max(0, Math.min(N - 1, Math.floor(y)));
      const wet = !!(this.editor && this.editor.wet(ix, iy));
      return { height: wet ? this.surfaceAt(x, y) : this.heightAt(x, y), wet };
    };
    const roof = (x, y) => this.occupantTop(x, y);
    while (ms > 0) {
      const step = Math.min(PIECE_STEP_MS, ms);
      movePieces(mark.pieces, step, N, land, roof);
      ms -= step;
    }
    for (const p of mark.pieces) {
      const x = p.x / 256;
      const y = p.y / 256;
      if (p.splash === 0) {
        p.splash = -1;
        mark.splashes.push({ x, y, t: this.time });
      }
      if (p.gone) {
        continue;
      }
      if (p.rest < 0 && p.shadow) {
        const shadow = this.blastPiece(zoom, p.kind, p.frame, true);
        if (shadow) {
          put(shadow, x, y, this.heightAt(x, y), 256, null);
        }
      }
      const art = this.blastPiece(zoom, p.kind, p.frame);
      if (art) {
        put(art, x, y, p.z / 256, 256, null);
      }
    }
    for (const splash of mark.splashes) {
      const k = Math.floor(
        ((this.time - splash.t) / (STORM_STEP * JUNK_SPLASH_FRAMES)) * JUNK_SPLASH_FRAMES,
      );
      const art = this.junkSplash(zoom, k);
      if (art) {
        put(art, splash.x, splash.y, this.surfaceAt(splash.x, splash.y), 256, null);
      }
    }
  },

  // Tornadoes and whirlpools (disasters/tornado.js, disasters/whirlpool.js): each drawn between where it was at
  // the last tick and where it is, by how far the page is into the next (sim.stormShare); its
  // drawings counted from the moment it was first seen in each stage.
  placeStorms(sim, zoom, put) {
    const share = sim.stormShare || 0;
    const seen = this.stormSeen || (this.stormSeen = new WeakMap());
    // the drawing a storm's stage has reached: counted from when it was first seen in that stage
    const shown = (storm) => {
      let mark = seen.get(storm);
      if (!mark || mark.stage !== storm.stage) {
        mark = { stage: storm.stage, t: this.time };
        seen.set(storm, mark);
      }
      return Math.floor((this.time - mark.t) / STORM_STEP);
    };
    const N = this.N;
    const tile = (x, y) => [
      Math.max(0, Math.min(N - 1, Math.floor(x))),
      Math.max(0, Math.min(N - 1, Math.floor(y))),
    ];
    for (const t of sim.tornadoes) {
      if (!t.shown) {
        continue;
      }
      const x = t.px + (t.x - t.px) * share;
      const y = t.py + (t.y - t.py) * share;
      const n = shown(t);
      let sprite;
      if (t.stage === 'rising') {
        sprite = n < TWIST_FRAMES ? this.twister(zoom, TWIST_DOWN, TWIST_FRAMES - 1 - n) : null;
      } else if (n < TWIST_FRAMES) {
        sprite = this.twister(zoom, TWIST_DOWN, n);
      } else {
        const round = Math.floor((n - TWIST_FRAMES) / TWIST_FRAMES);
        const second = (hash(round, t.tiles * 97 + t.strength) % 1000) / 1000 < TWIST_SECOND;
        sprite = this.twister(zoom, TWIST[second ? 1 : 0], n);
      }
      const [ix, iy] = tile(x, y);
      const wet = sim.editor.wet(ix, iy);
      const ground = wet ? this.city.waterAt(ix, iy) : this.heightAt(x, y);
      // the spray at its foot, behind the funnel
      const spray =
        t.stage === 'rising' ? null : this.twister(zoom, wet ? TWIST_WATER : TWIST_DIRT, n);
      // the buildings it is about to tear through do not hide it: those within a tile of its foot
      // (an estimate: the recording showed the funnel cut off by the block it was coming to)
      const near = new Set();
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const b = sim.editor.buildingAt(ix + dx, iy + dy);
          if (b) {
            near.add(b);
          }
        }
      }
      for (const art of [spray, sprite]) {
        if (art) {
          put(art, x, y, ground, 256, null, 0, near);
        }
      }
    }
    for (const w of sim.whirlpools) {
      if (!w.shown) {
        continue;
      }
      const x = w.px + (w.x - w.px) * share;
      const y = w.py + (w.y - w.py) * share;
      const [ix, iy] = tile(x, y);
      const level = this.city.waterAt(ix, iy);
      const n = shown(w);
      const sprite =
        w.stage === 'closing'
          ? n < WHIRL_FRAMES
            ? this.whirlArt(zoom, WHIRL_OPEN, WHIRL_FRAMES - 1 - n)
            : null
          : n < WHIRL_FRAMES
            ? this.whirlArt(zoom, WHIRL_OPEN, n)
            : this.whirlArt(zoom, WHIRL_TURN, n);
      if (sprite) {
        put(sprite, x, y, level, 256, null);
      }
      for (const splash of w.splashes) {
        const k = shown(splash);
        const art = k < SPLASH_FRAMES && this.whirlArt(zoom, WHIRL_SPLASH, k, SPLASH_FRAMES);
        if (art) {
          const [sx, sy] = tile(splash[0], splash[1]);
          put(art, splash[0], splash[1], this.city.waterAt(sx, sy), 256, null);
        }
      }
    }
  },

  // Where the bolts, the smoke and the radiation signs go in a scene's picture: { bolts, smoke,
  // signs }.
  place(scene) {
    const { N } = this;
    const zoom = scene.zoom;
    const bolts = [];
    const smoke = [];
    for (const bolt of this.bolts) {
      bolts.push({
        x: bolt.x + 0.5,
        y: bolt.y + 0.5,
        h: this.heightAt(bolt.x + 0.5, bolt.y + 0.5),
        b: bolt.b,
        phase: (hash(bolt.x, bolt.y) % 2400) / 1000,
      });
    }
    for (const { b: building, table } of this.stacks) {
      // The list gives each stack for one zoom and one of the building's four drawings, in tiles
      // from the building's first corner.  For the drawing turned r quarter-turns it lands, counted
      // from the footprint's far corner in the view, at (x, y), (w - y, x), (w - x, w - y) or (y, w
      // - x): checked against the stack tops of the coal power plant in all four.
      const width = building.w || 1;
      const depth = building.d || 1;
      const turn = spriteTurn(building.pos >>> 30, scene.rot);
      const seenWidth = scene.rot & 1 ? depth : width;
      const seenDepth = scene.rot & 1 ? width : depth;
      const c0 = viewXY(N, scene.rot, building.x, building.y, false);
      const c1 = viewXY(N, scene.rot, building.x + width - 1, building.y + depth - 1, false);
      const u0 = Math.min(c0[0], c1[0]);
      const v0 = Math.min(c0[1], c1[1]);
      let i = 0;
      for (const emitter of table.emitters) {
        if (emitter.zoom !== zoom || emitter.turn !== turn) {
          continue;
        }
        let ul;
        let vl;
        switch (turn) {
          case 0:
            ul = emitter.x;
            vl = emitter.y;
            break;
          case 1:
            ul = seenWidth - emitter.y;
            vl = emitter.x;
            break;
          case 2:
            ul = seenWidth - emitter.x;
            vl = seenDepth - emitter.y;
            break;
          default:
            ul = emitter.y;
            vl = seenDepth - emitter.x;
        }
        const u = u0 + ul;
        const v = v0 + vl;
        smoke.push({
          sx: scene.screenX(u, v),
          sy: scene.screenY(u, v, building.z),
          u,
          v,
          lift: emitter.z * scene.heightStep,
          id: emitter.id,
          b: building,
          plan: this.smokePlan(emitter.id, building.x * 7 + i, building.y * 13),
        });
        i++;
      }
    }
    // a sign on the sea or a lake lies on the water (ours: where the game puts one over water was
    // not read)
    const signs = (this.signs || []).map((sign) => ({
      x: sign.x + 0.5,
      y: sign.y + 0.5,
      h: Math.max(this.heightAt(sign.x + 0.5, sign.y + 0.5), this.city.waterAt(sign.x, sign.y)),
    }));
    return { bolts, smoke, signs };
  },
};

// Draws a list from Motion.movers() over a finished picture.  px is the picture, w x h pixels with
// its top left at scene pixel (x0, y0); own is the record Scene.render() left of what each pixel of
// its surface shows (ow pixels wide, top left at (ox, oy)) and vis the list it returned.  A mover
// is hidden where the picture shows something that stands in front of the ground it is on: a
// building, a tree or a highway whose two front edges are both nearer the viewer than that point,
// or land more than two rows nearer (a bridge or a power line over the water hides only a ship, a
// boat or a wake); and all of it is hidden when its own patch of ground is behind
// a hill, unless it is up in the air (a swarm, a crop duster, a plane), where a bank or a hill in
// front of the ground under it hides only the part of it that the hill covers.  So what passes under a highway is out of sight under it, and what rides on a highway is
// hidden by no highway.
// Returns how many were drawn.
export function paintMovers(px, w, h, x0, y0, own, ownWidth, ownHeight, ox, oy, visible, list) {
  let drawn = 0;
  for (const mover of list) {
    const sprite = mover.sprite;
    const src = sprite.px;
    const spriteWidth = sprite.w;
    const row = Math.floor(mover.u) + Math.floor(mover.v);
    const fade = mover.a;
    const gx = mover.gx - ox;
    const gy = mover.gy - oy;
    if (!mover.aloft && gx >= 0 && gy >= 0 && gx < ownWidth && gy < ownHeight) {
      const owner = own[gy * ownWidth + gx];
      if (owner < 0 && -owner - 1 > row + 1) {
        continue;
      }
    }
    let r0 = 0;
    let r1 = sprite.h;
    let c0 = 0;
    let c1 = spriteWidth;
    const X = mover.x - x0;
    const Y = mover.y - y0;
    if (Y < 0) {
      r0 = -Y;
    }
    if (Y + r1 > h) {
      r1 = h - Y;
    }
    if (X < 0) {
      c0 = -X;
    }
    if (X + c1 > w) {
      c1 = w - X;
    }
    if (r0 >= r1 || c0 >= c1) {
      continue;
    }
    let last = 0;
    let hide = false;
    // one judged along its length: by the picture's columns where it runs more across the picture
    // than up and down it, else by its rows
    const axis = mover.axis;
    const across = axis && Math.abs(axis.ex) >= Math.abs(axis.ey);
    drawn++;
    for (let r = r0; r < r1; r++) {
      const yy = mover.y + r - oy;
      let from = r * spriteWidth + c0;
      let to = (Y + r) * w + X + c0;
      let ownAt = yy * ownWidth + mover.x + c0 - ox;
      const inOwn = yy >= 0 && yy < ownHeight;
      for (let c = c0; c < c1; c++, from++, to++, ownAt++) {
        const pixel = src[from];
        let alpha = pixel >>> 24;
        if (!alpha) {
          continue;
        }
        if (inOwn) {
          const qx = mover.x + c - ox;
          if (qx >= 0 && qx < ownWidth) {
            const owner = own[ownAt];
            if (owner !== last || (axis && owner > 0)) {
              last = owner;
              if (owner > 0) {
                const item = visible[owner - 1].item;
                // where on the ground under it this pixel is: the mover's own place, or for one
                // judged along its length the place along it the pixel's column (or row, for one
                // that runs up and down the picture) falls on
                let mu = mover.u;
                let mv = mover.v;
                if (axis) {
                  const t = across
                    ? (qx + ox - mover.gx) / axis.ex
                    : (yy + oy - mover.gy) / axis.ey;
                  mu += t * axis.du;
                  mv += t * axis.dv;
                }
                hide =
                  !(item.span && !mover.afloat) &&
                  !(mover.skip && item.ref === mover.skip) &&
                  !(item.raised && mover.high) &&
                  !(mover.over && item.ref && mover.over.has(item.ref.id)) &&
                  !(mover.near && mover.near.has(item.ref)) &&
                  mu < item.fu &&
                  mv < item.fv;
              } else {
                hide = owner < 0 && -owner - 1 > row + 2;
              }
            }
            if (hide) {
              continue;
            }
          }
        }
        if (fade < 256) {
          alpha = (alpha * fade) >> 8;
        }
        if (alpha >= 255) {
          px[to] = pixel;
        } else {
          const under = px[to];
          const inverse = 255 - alpha;
          px[to] =
            (0xff000000 |
              (((((pixel >>> 16) & 255) * alpha + ((under >>> 16) & 255) * inverse) >> 8) << 16) |
              (((((pixel >>> 8) & 255) * alpha + ((under >>> 8) & 255) * inverse) >> 8) << 8) |
              (((pixel & 255) * alpha + (under & 255) * inverse) >> 8)) >>>
            0;
        }
      }
    }
  }
  return drawn;
}
