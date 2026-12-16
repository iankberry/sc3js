// The sky over the city view: the clouds and their shadows, the rain under one of them, lightning
// with its thunder, and the flocks of "The Birds" (SIMSPR.DLL's sky, docs/systems/WEATHER-NOTES.md).
// The simulation sends the weather (sim/environment/weather.js); the view decides, as the game's
// does, whether it brings clouds (one time in three) and lightning (one time in three of those).
// The clouds and the rain belong to two groups that show only at the two furthest zooms.
// Everything here runs in real time, as the game's view does, whatever the clock.  The constants
// are in rules.js.
import {
  BOLT_LIGHT,
  CLOUD,
  CLOUD_DENSITY,
  CLOUD_EDGE,
  CLOUD_JUMP,
  CLOUD_KINDS,
  CLOUD_LIFT,
  CLOUD_LIFT_SPREAD,
  CLOUD_MASK,
  CLOUD_SHADOW,
  CLOUDS_MOST,
  EFFECTS,
  FLOCK,
  FLOCK_FRAMES,
  FLOCK_HEADING,
  FLOCK_IN,
  FLOCK_KINDS,
  FLOCK_LIFT,
  FLOCK_SPEED,
  FLOCK_STEP,
  FLOCK_WAIT,
  LIGHTNING_FIRE,
  LIGHTNING_FLASH,
  LIGHTNING_SHIFT,
  LIGHTNING_WAIT,
  RAIN,
  RAIN_FRAMES,
  RAIN_HOP,
  RAIN_MASK,
  RAIN_OVER,
  RAIN_SETTLE,
  RAIN_STAY,
  RAIN_STAY_MORE,
  RAIN_STEP,
  SKY_FRAME,
  SKY_ZOOM_MOST,
  WIND,
  WIND_SPEED,
  WIND_SPREAD,
} from './rules.js';
import { mulberry } from '../sim/random.js';

// How many clouds a map of N tiles a side has (0x1002ac9c): the game's sum on the map's size in
// world units, 256 a tile.
export function cloudCount(N, density = CLOUD_DENSITY) {
  const units = BigInt(N * 256) * BigInt(N * 256);
  return Math.min(CLOUDS_MOST, Number((BigInt(10 - (3 - density)) * units) >> 30n));
}

// How long before the next flock, in seconds, for a map of N tiles a side (0x1002c10f): 100 to
// 200 seconds, longer by a sixteenth of the tiles past 4,096 over 4,096.  **Estimate:** the end of
// the sum (the share taken over 4,096) was not read.
export function flockWait(N, roll) {
  const tiles = N * N;
  return (
    ((FLOCK_WAIT[0] + (FLOCK_WAIT[1] - FLOCK_WAIT[0]) * roll) * ((tiles - 4096) / 16 + 4096)) / 4096
  );
}

const skyBetween = (rnd, a, b) => a + (b - a) * rnd();

// Methods of Motion (see ./motion.js).
export const skyMoving = {
  // The sky as the view starts (0x1002a5df, 0x1002ab1a): weather already on in the simulation
  // puts the clouds and the rain up at once, with no roll and no lightning.  The sky has its own
  // random numbers, so that the street's are as they were.
  startSky(seed) {
    const sim = this.sim;
    const on = !!(sim && sim.weather && sim.weather.state);
    this.sky = {
      rnd: mulberry((seed ^ 0x5c1e5) >>> 0),
      // the send of the weather last seen, and the weather's bit of the two groups (bit 2)
      sent: sim && sim.weather ? sim.weather.sent || 0 : 0,
      weather: on,
      lightning: false,
      // the zoom's bit (bit 4): set by lookAt; the view's other two bits are always on
      zoomed: false,
      clouds: [],
      highest: 0,
      // the rain: the cloud it is under (-1: none), when it came there, until when it stays
      rain: -1,
      rainSince: 0,
      rainUntil: 0,
      rainOwed: 0,
      // the lightning: when the next bolt comes, and the bolt shown { x, y, h, t }
      strikeAt: 0,
      flash: null,
      // the birds: when the next flock comes, and the flocks out
      flockAt: 0,
      flocks: [],
    };
    this.sky.flockAt = flockWait(this.N, this.sky.rnd());
    // what the page is to do: thunder to play, tiles struck that may catch fire
    this.thunder = 0;
    this.strikes = [];
    if (on) {
      this.skyGroups(true);
    }
  },

  // The sky groups' bits from the view (lookAt): clouds and rain show only at the two furthest
  // zooms, and not under the ground (the game's underground view hides them; an estimate).
  skyLook(scene) {
    if (!this.sky) {
      return;
    }
    const zoomed = scene.zoom <= SKY_ZOOM_MOST && !scene.options.underground;
    if (zoomed !== this.sky.zoomed) {
      this.sky.zoomed = zoomed;
      this.skyGroups(this.skyOn());
    }
  },

  // Whether the two groups are on: every bit set (0xf).
  skyOn() {
    return this.sky.weather && this.sky.zoomed;
  },

  // The groups turned on or off (0x1002aba5, 0x1002b28e).  On: the clouds are made the first time,
  // and kept after; the rain starts under the first cloud with its time already run, so that it
  // moves under a cloud of its own at once.  Off: the rain stops and the bolt goes.
  skyGroups(on) {
    const sky = this.sky;
    if (on) {
      if (!sky.clouds.length) {
        this.makeClouds();
      }
      sky.rain = sky.clouds.length ? 0 : -1;
      sky.rainSince = this.time;
      sky.rainUntil = 0;
    } else {
      sky.rain = -1;
      sky.flash = null;
    }
  },

  // The weather the simulation sent since the last look (the handler at 0x1002b526): none takes
  // the clouds away and the lightning with them; any other brings the clouds one time in three,
  // and with them, one time in three, lightning.  The other two times nothing changes.
  followWeather() {
    const sky = this.sky;
    const weather = this.sim && this.sim.weather;
    if (!weather || (weather.sent || 0) === sky.sent) {
      return;
    }
    sky.sent = weather.sent || 0;
    const before = this.skyOn();
    if (!weather.state) {
      sky.weather = false;
      sky.lightning = false;
    } else if (Math.floor(sky.rnd() * 3) === 0) {
      sky.weather = true;
      sky.lightning = Math.floor(sky.rnd() * 3) === 0;
      if (sky.lightning) {
        sky.strikeAt = this.time + skyBetween(sky.rnd, ...LIGHTNING_WAIT);
      }
    }
    if (this.skyOn() !== before) {
      this.skyGroups(this.skyOn());
    }
  },

  // The highest ground of the map, in steps (GetHighestTerrainAltitude).
  highestGround() {
    let most = 0;
    const N = this.N;
    for (let y = 0; y <= N; y++) {
      for (let x = 0; x <= N; x++) {
        most = Math.max(most, this.city.landAt(x, y));
      }
    }
    return most;
  },

  // The clouds as the group first comes on (0x1002ace5): as many as the map's size gives, each of
  // a kind of its own, anywhere at least a tile in from the edges.
  makeClouds() {
    const sky = this.sky;
    sky.highest = this.highestGround();
    const count = cloudCount(this.N);
    for (let n = 0; n < count; n++) {
      const speed = WIND_SPEED * skyBetween(sky.rnd, ...WIND_SPREAD);
      const cloud = {
        n,
        kind: Math.floor(sky.rnd() * CLOUD_KINDS),
        x: 0,
        y: 0,
        lift: sky.highest + CLOUD_LIFT + skyBetween(sky.rnd, -CLOUD_LIFT_SPREAD, CLOUD_LIFT_SPREAD),
        vx: WIND[0] * speed,
        vy: WIND[1] * speed,
        jump: CLOUD_JUMP / (speed / WIND_SPEED),
        moved: this.time,
      };
      this.placeCloud(cloud, false);
      sky.clouds.push(cloud);
    }
  },

  // Where a cloud comes (0x1002c833): anywhere a tile in from the edges, or, for one that has blown
  // off the map, on the edge the wind comes from.  The wind (-x) is the game's direction 4: the
  // cloud comes back at the far x edge, anywhere a tile in from the ends of it.
  placeCloud(cloud, atEdge) {
    const rnd = this.sky.rnd;
    const N = this.N;
    cloud.y = skyBetween(rnd, CLOUD_EDGE, N - CLOUD_EDGE);
    cloud.x = atEdge ? N - 1 / 256 : skyBetween(rnd, CLOUD_EDGE, N - CLOUD_EDGE);
  },

  // ----- moving on -----
  // The sky's turn for `seconds` of real time (the update from 0x1002b5e5).
  moveSky(seconds) {
    const sky = this.sky;
    if (!sky) {
      return;
    }
    this.followWeather();
    const now = this.time;
    const N = this.N;
    // the clouds, each in its own jumps; one blown off the map comes back on the other side
    const want = cloudCount(N);
    for (let i = 0; i < sky.clouds.length; i++) {
      const cloud = sky.clouds[i];
      if (now - cloud.moved < cloud.jump) {
        continue;
      }
      const gone = now - cloud.moved;
      cloud.moved = now;
      cloud.x += cloud.vx * gone;
      cloud.y += cloud.vy * gone;
      if (cloud.x >= 0 && cloud.y >= 0 && cloud.x < N && cloud.y < N) {
        continue;
      }
      if (sky.clouds.length > want) {
        sky.clouds.splice(i, 1);
        if (sky.rain === i) {
          sky.rain = -1;
        } else if (sky.rain > i) {
          sky.rain--;
        }
        i--;
      } else {
        this.placeCloud(cloud, true);
      }
    }
    if (this.skyOn()) {
      this.moveRain(seconds);
      this.moveLightning();
    }
    this.moveBirds(seconds);
  },

  // The rain (0x1002bc9e): under one cloud until its time runs out, then at once under another;
  // after a while under one, now and then it moves on sooner.
  moveRain(seconds) {
    const sky = this.sky;
    const now = this.time;
    const count = sky.clouds.length;
    if (!count) {
      return;
    }
    if (sky.rain >= 0 && now > sky.rainUntil) {
      sky.rain = -1;
    }
    if (sky.rain < 0) {
      if (now > sky.rainUntil) {
        sky.rain = Math.floor(sky.rnd() * count);
        sky.rainSince = now;
        sky.rainUntil = now + skyBetween(sky.rnd, ...RAIN_STAY) + RAIN_STAY_MORE;
      }
      return;
    }
    // the game's chance comes once a frame: here once each SKY_FRAME of time
    sky.rainOwed += seconds;
    while (sky.rainOwed >= SKY_FRAME) {
      sky.rainOwed -= SKY_FRAME;
      if (now > sky.rainSince + RAIN_SETTLE && count >= 2 && sky.rnd() < RAIN_HOP) {
        let next = sky.rain;
        for (let tries = 0; next === sky.rain && tries < 10; tries++) {
          next = Math.floor(sky.rnd() * count);
        }
        sky.rain = next;
        sky.rainSince = now;
      }
    }
  },

  // Where the rain is: under its cloud, RAIN_OVER steps over the cloud's foot, kept on the map
  // (0x1002c558).
  rainPoint() {
    const sky = this.sky;
    const cloud = sky.rain >= 0 ? sky.clouds[sky.rain] : null;
    if (!cloud) {
      return null;
    }
    const N = this.N;
    return {
      x: Math.max(0, Math.min(N - 1 / 256, cloud.x)),
      y: Math.max(0, Math.min(N - 1 / 256, cloud.y)),
      lift: cloud.lift + RAIN_OVER,
    };
  },

  // Lightning (0x1002bed8): with the rain falling, a bolt when its time comes, with thunder; one
  // in fifty strikes what stands where it lands.  The game passes the bolt's x for the tile's x
  // and for its y too (`push esi; push esi` at 0x1002bffd), so only a tile on the map's diagonal
  // can catch: kept as the game has it.
  moveLightning() {
    const sky = this.sky;
    const now = this.time;
    if (sky.flash) {
      if (now - sky.flash.t > LIGHTNING_FLASH) {
        sky.flash = null;
        sky.strikeAt = now + skyBetween(sky.rnd, ...LIGHTNING_WAIT);
      }
      return;
    }
    const at = sky.lightning && now > sky.strikeAt && this.rainPoint();
    if (!at) {
      return;
    }
    // the bolt, moved along x and along y towards the viewer (0x1002c433; the view's turn 2 moves
    // it the other way along y; which of the port's turns is the game's 2 is an estimate)
    const N = this.N;
    const along = skyBetween(sky.rnd, ...LIGHTNING_SHIFT);
    const across = skyBetween(sky.rnd, ...LIGHTNING_SHIFT);
    const turn = this.skyTurn === 2 ? 1 : -1;
    const x = Math.max(1 / 256, Math.min(N - 2 / 256, at.x + along));
    const y = Math.max(1 / 256, Math.min(N - 2 / 256, at.y + turn * across));
    sky.flash = { x, y, lift: at.lift, t: now };
    sky.strikeAt = Infinity;
    this.thunder++;
    if (Math.floor(sky.rnd() * LIGHTNING_FIRE) === 0) {
      const tile = Math.floor(x);
      if (tile >= 0 && tile < N) {
        this.strikes.push([tile, tile]);
      }
    }
  },

  // "The Birds" (0x1002c014): while the cheat is on, a flock each time the timer runs out.  It
  // heads one way in autumn and winter north of the equator (spring and summer south of it), the
  // other way the rest of the year (0x1002c022), and flies until it leaves the map.
  moveBirds(seconds) {
    const sky = this.sky;
    const sim = this.sim;
    const N = this.N;
    for (const flock of sky.flocks) {
      flock.x += flock.vx * seconds;
      flock.y += flock.vy * seconds;
    }
    sky.flocks = sky.flocks.filter((f) => f.x >= 0 && f.y >= 0 && f.x < N && f.y < N);
    if (!(sim && sim.cheatOn && sim.cheatOn('birds')) || this.time <= sky.flockAt) {
      return;
    }
    const season = sim.weather ? sim.weather.season : -1;
    const south = sim.south ? sim.south() : false;
    const cold = season === 0 || season === 3;
    this.sendFlock(cold !== south);
    sky.flockAt = this.time + flockWait(N, sky.rnd());
  },

  // A flock (0x1002c199): `up` sets it out from the low edges (x or y 4 units in) towards the high
  // ones, else from the high edges towards the low; along the edge it starts anywhere from a
  // quarter of the way on.
  sendFlock(up) {
    const sky = this.sky;
    const rnd = sky.rnd;
    const N = this.N;
    const near = up ? FLOCK_IN : N - FLOCK_IN;
    const along = skyBetween(rnd, N / 4, N);
    const [x, y] = Math.floor(rnd() * 2) === 0 ? [near, along] : [along, near];
    const sign = up ? 1 : -1;
    let vx = sign * skyBetween(rnd, ...FLOCK_HEADING);
    let vy = sign * skyBetween(rnd, ...FLOCK_HEADING);
    const speed = skyBetween(rnd, ...FLOCK_SPEED);
    const length = Math.hypot(vx, vy);
    vx = (vx / length) * speed;
    vy = (vy / length) * speed;
    const ground = this.city.landAt(Math.min(N - 1, Math.floor(x)), Math.min(N - 1, Math.floor(y)));
    const lift = Math.max(ground + FLOCK_LIFT, this.highestGround());
    const kind = FLOCK_KINDS[0] + Math.floor(rnd() * (FLOCK_KINDS[1] - FLOCK_KINDS[0] + 1));
    sky.flocks.push({ x, y, vx, vy, lift, kind, t: this.time, n: sky.flocks.length });
  },

  // ----- pictures -----
  // A cloud of a kind at a zoom, with its mask; its shadow (a soft mask of the light it leaves).
  cloudArt(zoom, kind) {
    const at = (CLOUD + kind * 5 + zoom) >>> 0;
    const known = this.strip('cl' + at, at, at + CLOUD_MASK, 1);
    return known ? known[0] : null;
  },
  cloudShadow(zoom, kind) {
    return this.shadowArt((CLOUD + CLOUD_SHADOW + kind * 5 + zoom) >>> 0);
  },
  // One drawing of the rain at a zoom.
  rainArt(zoom, frame) {
    const at = (RAIN + zoom) >>> 0;
    const known = this.strip('rn' + zoom, at, at + RAIN_MASK, RAIN_FRAMES);
    return known ? known[frame % RAIN_FRAMES] : null;
  },
  // The bolt: a soft mask of light (15 nothing, 30 the brightest) made into white.
  boltArt(zoom) {
    const key = 'lb' + zoom;
    let known = this.art.get(key);
    if (known === undefined) {
      const raw = this.assets.sprite((BOLT_LIGHT + zoom) >>> 0, EFFECTS);
      known = null;
      if (raw && raw.alpha) {
        const px = new Uint32Array(raw.w * raw.h);
        for (let i = 0; i < px.length; i++) {
          const light = Math.max(0, Math.min(15, (raw.px[i] >>> 24) - 15));
          px[i] = light ? ((Math.round((light * 255) / 15) << 24) | 0xffffff) >>> 0 : 0;
        }
        known = { w: raw.w, h: raw.h, px, ox: raw.ox, oy: raw.oy, alpha: true };
      }
      this.art.set(key, known);
    }
    return known;
  },
  // One drawing of a flock of a kind at a zoom.
  flockArt(zoom, kind, frame) {
    const key = 'fb' + kind + ':' + zoom;
    let known = this.art.get(key);
    if (known === undefined) {
      known = this.cut(this.assets.sprite((FLOCK + kind * 5 + zoom) >>> 0, EFFECTS), FLOCK_FRAMES);
      this.art.set(key, known);
    }
    return known ? known[frame % FLOCK_FRAMES] : null;
  },

  // ----- what to draw -----
  // The sky's part of a view's list (movers): the shadows on the ground, as other things on it;
  // the clouds, the rain, the bolt and the birds over everything (nothing on the ground reaches
  // them), back to front among themselves.  `put` places a thing on the ground; `aloft` one in
  // the air, given its point on the ground and its height in steps.
  placeSky(scene, put, aloft) {
    const sky = this.sky;
    if (!sky) {
      return;
    }
    const zoom = scene.zoom;
    this.skyTurn = scene.rot & 3;
    if (this.skyOn() && zoom <= SKY_ZOOM_MOST) {
      const rain = this.rainPoint();
      if (rain) {
        const art = this.rainArt(zoom, Math.floor(this.time / RAIN_STEP));
        if (art) {
          aloft(art, rain.x, rain.y, rain.lift, -1);
        }
      }
      for (const cloud of sky.clouds) {
        const ground = this.surfaceAt(cloud.x, cloud.y);
        const shadow = this.cloudShadow(zoom, cloud.kind);
        if (shadow) {
          put(shadow, cloud.x, cloud.y, ground, 256, null);
        }
        const art = this.cloudArt(zoom, cloud.kind);
        if (art) {
          aloft(art, cloud.x, cloud.y, cloud.lift, 0);
        }
      }
      if (sky.flash) {
        const art = this.boltArt(zoom);
        if (art) {
          aloft(art, sky.flash.x, sky.flash.y, sky.flash.lift, 1);
        }
      }
    }
    for (const flock of sky.flocks) {
      const art = this.flockArt(
        zoom,
        flock.kind,
        Math.floor((this.time - flock.t) / FLOCK_STEP) + flock.n,
      );
      if (art) {
        aloft(art, flock.x, flock.y, flock.lift, 0);
      }
    }
  },
};
