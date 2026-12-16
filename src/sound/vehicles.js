// Methods of SoundEngine (see ./engine.js): the sounds vehicles carry.  The street
// simulation (STRTSIM.DLL) tells the engine about each vehicle with a sound; the engine (AUDIO.DLL)
// keeps one "actor" for each kind of vehicle sound, and an actor follows one vehicle at a time.
// docs/sound/SOUND-NOTES.md, "Vehicles", has the reading and the addresses.
//   - A vehicle's record (VATTRIB) has three sound numbers: what it carries everywhere (the
//     train's, the ship's, an aircraft's), its horn (the cars', 115 to 125) and its siren (113 the
//     fire engine, 114 the police car, 130 the ambulance).
//   - A siren sounds only while its vehicle's siren is on.  Each emergency vehicle rolls for it
//     as it sets out and again at every fourth way it takes, with an even chance of rolling: one
//     roll in five puts it on (STRTSIM 0x100198c0, 0x1001b340).  The shipped game keeps one such
//     state for each kind of vehicle and never sets it up; the port follows each vehicle's own,
//     as the code means to (ours).
//   - The actor follows the first vehicle that is heard and keeps to it until it is no longer
//     heard: on the surface, at zoom 4/5 or 5/5, while it is inside the window.  Its loop swells
//     in from at most 300 by 50 each tick, ten a second, and dies away the same; it is placed left
//     or right by where the vehicle is.  Its loudness is the ambience volume less 300 for each
//     zoom step out from 5/5 (0x100134fb, 0x1001349f, the tick at 0x10013730).
//   - A car held up behind another for five seconds asks for its horn one time in three
//     (STRTSIM 0x1001d4f0), and the engine sounds a horn one time in three of those: one of the
//     eight, at random, in the middle, if the actor's horn is not already sounding and it would be
//     louder than 300 (0x10013977).
import { SOUND_VIEW } from './buildings.js';

// the engine's tick, seconds (./engine.js)
const VEHICLE_TICK = 0.1;

// The kinds of actor (the table's [Actor] lines, 0x10012d97): one whose second special is a horn,
// one that flies and is heard only high enough, and one that is neither.
export const ACTOR_KIND = { honks: 0, flies: 1, neither: 2 };

// A siren's states: off, and two that sound alike in the engine (it asks only whether it is off).
const SIREN_OFF = 0;

// The roll (STRTSIM 0x100198c0): below 80 of 100 no siren, otherwise one of the two states.
const SIREN_OFF_IN = 80;

// every fourth way along its path a vehicle may roll again, with an even chance (0x1001b340)
const SIREN_EVERY = 4;

// a held-up car asks for its horn after each five seconds of waiting (an estimate of the
// counter's unit: it runs to 5,000,000, taken as millionths of a second), one time in three
const HONK_WAIT = 5;

const HONK_ASK = 3;

// The engine's own fixed figures: a loop starts at no more than 300 and moves 50 a tick
// (0x10013730); a horn is not sounded at 300 or under (0x100139fc); an aircraft is heard only 100
// or more above the ground (0x100134d5).
export const ACTOR_START = 300;

export const ACTOR_STEP = 50;

const HONK_QUIETEST = 300;

const HIGH_ENOUGH = 100;

// The eight horns, one of which the engine picks at random for any car (0x100138de).
export const HORNS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => 'sfx/vehicles/carhrn' + n + '.xa');

// The horn's sound effect.  One horn in two is played with the game's reverberation (0x10013977:
// a random number's lowest bit, then the sound's slot 200 with the table's VehicleEffectsLevel,
// 60).  The sound system (GZSOUNDD.DLL) is DirectSound with EAX 1: the level is the buffer's
// reverb mix, 60/127 (0x10007d53, the factor 1/127 at 0x1000ca28), and the listener's
// environment is the table's VehicleEffectsPreset, 14, taken from GZSOUNDD's list of EAX 1's
// presets (0x10010600, 16 bytes each, the first empty): entry 14 is the stone corridor
// (environment 13, volume 0.444, decay 2.697 s, damping 0.638).  The page makes that reverberation
// itself (app/audio.js); the game left the rest to the sound card.
const EAX_PRESETS = { 14: { name: 'stone corridor', volume: 0.444, decay: 2.697, damping: 0.638 } };

const EAX_MIX_SCALE = 127;

// How far to the side a vehicle at the window's edge is heard, -1 to 1.  The game places the sound
// in its 3D audio by the vehicle's place on the screen; a share of the way to the edge, as for the
// ambience scripts' side sounds, is an estimate.
const VEHICLE_SIDE = 0.8;

// An emergency vehicle's siren roll: 0 (off), 1 or 2.  `random` returns 0 to 1.
export const sirenRoll = (random) =>
  Math.floor(random() * 100) < SIREN_OFF_IN ? SIREN_OFF : 1 + Math.floor(random() * 2);

// How loud an actor is heard from the place its vehicle was last at (0x1001349f): nothing unless
// the view is of the surface at zoom 4/5 or nearer and the vehicle is inside the window (and, for
// one that flies, high enough); otherwise the ambience volume less `attenuation` for each zoom step
// out from 5/5, never below 0.
export function actorVolume(at, kind, { zoom, surface, ambience, attenuation = 300 }) {
  if (!at || zoom < 4 || !surface || !at.inView) {
    return 0;
  }
  if (kind === ACTOR_KIND.flies && !(at.above >= HIGH_ENOUGH)) {
    return 0;
  }
  return Math.max(0, ambience - (5 - zoom) * attenuation);
}

// One tick of an actor's loudness (0x10013730): from silence it starts at no more than 300, then
// moves 50 toward where it is going.
export function actorStep(current, target) {
  let next = current ? current : Math.min(target, ACTOR_START);
  if (next < target) {
    next = Math.min(target, next + ACTOR_STEP);
  } else if (next > target) {
    next = Math.max(target, next - ACTOR_STEP);
  }
  return next;
}

export const vehicleSounding = {
  // The engine's figures for vehicles, from the table's [Options].
  vehicleOptions() {
    if (!this.vehicleFigures) {
      const option = (name, value) =>
        Number.isFinite(this.table.options.get(name)) ? this.table.options.get(name) : value;
      this.vehicleFigures = {
        attenuation: option('VehicleAttenuation', 300),
        honkAttenuation: option('HonkAttenuation', 300),
        honkDivisor: option('VehicleHonkDivisor', 3),
        effectsLevel: option('VehicleEffectsLevel', 60),
        effectsPreset: option('VehicleEffectsPreset', 14),
      };
    }
    return this.vehicleFigures;
  },
  // The actor for sound number `number`, made the first time it is asked for: null where the
  // table has no line for it (the subway train's is a comment).
  actor(number) {
    if (!this.actors) {
      this.actors = new Map();
    }
    if (!this.actors.has(number)) {
      const line = this.table.actors.get(number);
      this.actors.set(
        number,
        line
          ? {
              number,
              name: line.name,
              kind: line.kind,
              file: line.pass,
              horn: line.special[1],
              tracked: null,
              at: null,
              target: 0,
              current: 0,
              on: false,
              restUntil: 0,
              honking: false,
            }
          : null,
      );
    }
    return this.actors.get(number);
  },
  // How loud an actor would be heard just now from where its vehicle was last.
  heardAt(actor) {
    const city = this.city;
    return actorVolume(actor.at, actor.kind, {
      zoom: this.zoom,
      surface: !!city && city.view() === SOUND_VIEW.surface,
      ambience: this.volumes.ambience,
      attenuation: this.vehicleOptions().attenuation,
    });
  },
  // A vehicle says where it is (event 3, 0x100134fb).  `rider` is what the engine keeps of it.
  vehicleAt(number, vehicle, rider) {
    const actor = this.actor(number);
    if (!actor || !actor.file || !this.volumes.ambience) {
      return;
    }
    if (this.zoom < 4) {
      // further out the actor is stopped at once (by way of 0x10013b5a)
      this.actorCut(actor, vehicle.key);
      return;
    }
    if (actor.kind === ACTOR_KIND.honks && !rider.siren) {
      return;
    }
    if (actor.tracked !== null && actor.tracked !== vehicle.key) {
      return;
    }
    actor.at = { inView: vehicle.inView, across: vehicle.across || 0, above: vehicle.above };
    const volume = this.heardAt(actor);
    if (volume) {
      actor.tracked = vehicle.key;
      actor.target = volume;
    } else if (actor.tracked !== null) {
      actor.tracked = null;
      actor.target = 0;
    }
  },
  // The actor's vehicle has gone or its siren is off: it is let go and dies away (0x10013873,
  // 0x100138a8).
  actorLetGo(actor, key) {
    if (actor && actor.tracked === key) {
      actor.tracked = null;
      actor.target = 0;
    }
  },
  // The actor's vehicle has gone: it is silent at once (event 4, 0x10013b5a).
  actorCut(actor, key) {
    if (!actor || actor.tracked !== key) {
      return;
    }
    actor.tracked = null;
    actor.target = 0;
    actor.current = 0;
    this.actorOff(actor);
  },
  actorOff(actor) {
    if (actor.on) {
      actor.on = false;
      this.note('vehicle stop', { number: actor.number });
      this.output.voiceStop('vehicle:' + actor.number);
    }
  },
  // A car asks for its horn (event 6, 0x10013977).
  honk(number) {
    const actor = this.actor(number);
    if (!actor || actor.kind !== ACTOR_KIND.honks) {
      return;
    }
    const { honkAttenuation, honkDivisor } = this.vehicleOptions();
    if (honkDivisor && this.random() * honkDivisor >= 1) {
      return;
    }
    if (!actor.horn || actor.honking) {
      return;
    }
    const volume = this.volumes.ambience - (5 - this.zoom) * honkAttenuation;
    const file = HORNS[Math.floor(this.random() * HORNS.length)];
    if (volume <= HONK_QUIETEST) {
      return;
    }
    actor.honking = true;
    const { effectsLevel, effectsPreset } = this.vehicleOptions();
    const preset = EAX_PRESETS[effectsPreset];
    const echo =
      preset && this.random() < 0.5 ? { ...preset, mix: effectsLevel / EAX_MIX_SCALE } : null;
    this.note('honk', { number, file, volume, echo: echo ? echo.name : '' });
    this.output.play(file, {
      bus: 'ambience',
      volume: this.onAmbience(volume),
      echo,
      ended: () => {
        actor.honking = false;
      },
    });
  },
  // One tick of the vehicles: what the street says (each vehicle's rolls, horns and place, and
  // the vehicles that have gone), then each actor a step nearer its loudness.
  tickVehicles() {
    if (!this.riders) {
      this.riders = new Map();
    }
    const city = this.city;
    const sim = city && city.sim;
    const list = sim && sim.ready && city.vehicles ? city.vehicles() || [] : [];
    const seen = new Set();
    for (const vehicle of list) {
      seen.add(vehicle.key);
      this.vehicleTick(vehicle);
    }
    for (const [key, rider] of this.riders) {
      if (!seen.has(key)) {
        // it has left the street (STRTSIM 0x1001c9e0): what it carries dies away, its siren stops
        if (rider.sounds[0]) {
          this.actorLetGo(this.actor(rider.sounds[0]), key);
        }
        if (rider.sounds[2]) {
          this.actorCut(this.actor(rider.sounds[2]), key);
        }
        this.riders.delete(key);
      }
    }
    for (const actor of this.actors ? this.actors.values() : []) {
      if (actor) {
        this.actorTick(actor);
      }
    }
  },
  // What one vehicle does in a tick.  `vehicle`: { key, sounds: [carried, horn, siren], ways,
  // held, inView, across, above } (the page's list, app/audio.js).
  vehicleTick(vehicle) {
    const [carried, horn, siren] = vehicle.sounds;
    let rider = this.riders.get(vehicle.key);
    if (!rider) {
      // it sets out: an emergency vehicle rolls for its siren
      rider = { sounds: vehicle.sounds, ways: vehicle.ways || 0, waiting: 0, siren: SIREN_OFF };
      if (siren) {
        rider.siren = sirenRoll(this.random);
        this.sirenRolls = (this.sirenRolls || 0) + 1;
        this.sirensOn = (this.sirensOn || 0) + (rider.siren ? 1 : 0);
      }
      this.riders.set(vehicle.key, rider);
    }
    // every fourth way it takes, an even chance of rolling again
    for (let way = rider.ways + 1; siren && way <= (vehicle.ways || 0); way++) {
      if (way % SIREN_EVERY === 0 && Math.floor(this.random() * 2) === 0) {
        rider.siren = sirenRoll(this.random);
        this.sirenRolls = (this.sirenRolls || 0) + 1;
        this.sirensOn = (this.sirensOn || 0) + (rider.siren ? 1 : 0);
        if (!rider.siren) {
          this.actorLetGo(this.actor(siren), vehicle.key);
        }
      }
    }
    rider.ways = Math.max(rider.ways, vehicle.ways || 0);
    // held up: each five seconds, one time in three, it asks for its horn (on the screen only:
    // the game's street is the part of the city in view, an estimate of the viewer's)
    if (horn && vehicle.held > 0) {
      rider.waiting += VEHICLE_TICK;
      if (rider.waiting >= HONK_WAIT) {
        rider.waiting = 0;
        if (Math.floor(this.random() * HONK_ASK) === 0 && vehicle.inView) {
          this.honk(horn);
        }
      }
    } else {
      rider.waiting = 0;
    }
    if (carried) {
      this.vehicleAt(carried, vehicle, rider);
    }
    if (siren) {
      this.vehicleAt(siren, vehicle, rider);
    }
  },
  // An actor's loudness a step nearer where it is going (0x10013730): it starts as soon as it is
  // above silence and stops, letting its vehicle go, once it is back to silence.
  actorTick(actor) {
    if (!actor.file || (!actor.on && this.now < actor.restUntil)) {
      return;
    }
    actor.target = actor.tracked !== null ? this.heardAt(actor) : 0;
    if (actor.current === actor.target && (actor.on || !actor.current)) {
      if (actor.on && actor.at) {
        this.output.voiceVolume('vehicle:' + actor.number, this.onAmbience(actor.current), {
          pan: this.actorPan(actor),
        });
      }
      return;
    }
    const was = actor.current;
    actor.current = actorStep(was, actor.target);
    const key = 'vehicle:' + actor.number;
    if (actor.current) {
      if (!actor.on) {
        actor.on = true;
        this.note('vehicle', { number: actor.number, name: actor.name, file: actor.file });
        this.output.voice(key, actor.file, {
          bus: 'ambience',
          volume: this.onAmbience(actor.current),
          pan: this.actorPan(actor),
          loop: true,
          // a loop ends only when it could not be played (the page not yet clicked, the file
          // not there): the actor starts afresh, but not before a second has passed
          ended: () => {
            if (actor.on) {
              actor.on = false;
              actor.tracked = null;
              actor.current = 0;
              actor.restUntil = this.now + 1;
            }
          },
        });
      } else {
        this.output.voiceVolume(key, this.onAmbience(actor.current), { pan: this.actorPan(actor) });
      }
    } else {
      actor.tracked = null;
      this.actorOff(actor);
    }
  },
  // Where an actor's sound is placed, -1 (left) to 1 (right).
  actorPan(actor) {
    const across = actor.at ? actor.at.across : 0;
    return Math.max(-1, Math.min(1, across)) * VEHICLE_SIDE;
  },
  // Stops every vehicle sound at once and forgets the vehicles (a city closed).
  stopVehicles() {
    for (const actor of this.actors ? this.actors.values() : []) {
      if (actor) {
        actor.tracked = null;
        actor.target = 0;
        actor.current = 0;
        this.actorOff(actor);
      }
    }
    this.riders = new Map();
  },
  // What the vehicles are doing, for the tests.
  vehicleReport() {
    const actors = [];
    for (const actor of this.actors ? this.actors.values() : []) {
      if (actor && (actor.on || actor.tracked !== null)) {
        actors.push({
          number: actor.number,
          file: actor.file,
          tracked: actor.tracked !== null,
          target: actor.target,
          current: actor.current,
          pan: this.actorPan(actor),
        });
      }
    }
    let sirens = 0;
    for (const rider of this.riders ? this.riders.values() : []) {
      sirens += rider.sounds[2] && rider.siren ? 1 : 0;
    }
    return {
      actors,
      riders: this.riders ? this.riders.size : 0,
      sirens,
      rolls: this.sirenRolls || 0,
      rolledOn: this.sirensOn || 0,
    };
  },
};
