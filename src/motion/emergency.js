// An emergency in the streets: what the game's street code (STRTSIM.DLL) does while a disaster
// lasts.  The people run from the moment it is declared.  Fifteen seconds on the streets are
// cleared and every vehicle that comes out is one of the game's emergency vehicles (the fire
// engine, the ambulance, the police car), a fifth as many as the cars there were.  In the game
// they drive as other cars do; here they drive to the fires and wait there (crews.js).  When it
// is over the ordinary cars come back and the people walk again.  docs/systems/FIRE-ENGINES-NOTES.md
// says where each of these is in the game's code and what is this project's own.
import {
  ALERT_CARS,
  ALERT_JOIN,
  ALERT_KINDS,
  ALERT_WAIT,
  CREW_DRIVE,
  FLEE_ANIMS,
  FLEE_SPEED,
  RESCUE_A_FIRE,
  RESCUE_MOST,
  SPEED_UNIT,
  WALK_SPEED,
} from './rules.js';
import { parseIni } from '../formats/settings.js';

// Methods of Motion (see ./motion.js).
export const emergencyMoving = {
  // ----- the emergency vehicles -----
  // The game's emergency vehicles, each as pick() gives a vehicle: [building-table id, 0, the
  // game's type number].  They are the entries of SC3StrtSimLayer.ini's
  // [EmergencyVehiclesForHighMemoryMachines] (the list for low memory is the same) that there is
  // artwork for.
  rescuers() {
    if (!this.rescue) {
      const assets = this.assets;
      const ini = parseIni((assets.ini && assets.ini.get('sc3strtsimlayer.ini')) || []);
      const section = ini.EmergencyVehiclesForHighMemoryMachines;
      const kinds = section ? [...section.values()].map((v) => parseInt(v, 10)) : ALERT_KINDS;
      this.rescue = [];
      for (const type of kinds) {
        const id = assets.vehicles.get(type);
        const occupant = id && assets.occupant(0x57e, id);
        const key = occupant && occupant.get(0x67);
        const table = key && assets.spriteTable(key[0]);
        if (table && table.entries.length >= 144) {
          this.rescue.push([id, 0, type]);
        }
      }
    }
    return this.rescue;
  },

  // One of the emergency vehicles, each as likely as another (STRTSIM.DLL 0x10013124).
  rescuer() {
    const list = this.rescuers();
    return list[Math.floor(this.rnd() * list.length)];
  },

  // ----- the state of the streets -----
  // Follows the simulation's emergency.  `alert` is how many seconds it has lasted, -1 while there
  // is none; `rescueOn` is set once the emergency vehicles have the streets.  Called with every
  // tick.
  followEmergency(seconds) {
    const sim = this.sim;
    if (!sim || !sim.alarm) {
      if (this.alert >= 0) {
        this.crewLook = 0;
      }
      this.alert = -1;
      this.rescueOn = false;
      return;
    }
    if (this.alert < 0) {
      // the engines out on their rounds go in: the stations' crews answer the fire (crews.js)
      for (const car of this.cars) {
        if (car.service) {
          car.last = true;
        }
      }
    }
    this.alert = this.alert < 0 ? 0 : this.alert + seconds;
    if (!this.rescueOn && this.alert >= ALERT_WAIT && this.rescuers().length) {
      this.rescueOn = true;
      // every road vehicle goes but a fire crew's engine and a crowd of rioters; a train runs on
      for (const car of this.cars) {
        if (!car.rail && !car.crew && !car.crowd) {
          car.last = true;
        }
      }
      // the crews are looked at now, so that the vehicles know where the fires are
      this.crewLook = 0;
    }
  },

  // How many emergency vehicles to send out now: a tenth of what is short of a fifth of the
  // ordinary cars, one at the least (STRTSIM.DLL 0x1001f44a, 0x1001f556).
  // No more than RESCUE_MOST in all, far fewer than the game's, and where they gather at the
  // fires (crews.js) no more than RESCUE_A_FIRE for each road with a fire by it: both this
  // project's.  A fire crew's own engine is not one of them.
  rescueShort() {
    let out = 0;
    for (const car of this.cars) {
      if (!car.rail && !car.last && !car.crew && !car.crowd) {
        out++;
      }
    }
    const most = this.scenes.length
      ? Math.min(RESCUE_MOST, RESCUE_A_FIRE * this.scenes.length)
      : RESCUE_MOST;
    const short = Math.min(most, Math.ceil(this.wantCars * ALERT_CARS)) - out;
    return short > 0 ? Math.max(1, Math.round(short * ALERT_JOIN)) : 0;
  },

  // Puts an emergency vehicle on the road by a building that sends cars out, to drive to the nearest
  // fire with a road by it and wait there (crews.js: this is this project's; the game's drive
  // about as cars do).  Returns null where there is no such fire or no lane leads to one from
  // there, so that it starts as a car does; false when there was no room.
  spawnRescuer(fadeIn) {
    const field = this.sceneField;
    const origin = (this.source(this.carFrom) || { at: -1 }).at;
    let tiles = field && origin >= 0 ? this.routeBy(field, origin) : null;
    if (!tiles || tiles.length < 3) {
      return null;
    }
    // from far away it is on the road already, no more than CREW_DRIVE tiles out
    const most = Math.round(CREW_DRIVE * (0.5 + this.rnd() * 0.5));
    if (tiles.length > most) {
      tiles = tiles.slice(-most);
    }
    const start = this.wayOnto(tiles, 0, false);
    if (!start) {
      return false;
    }
    const choice = this.rescuer();
    const car = this.putOn(tiles, 0, start, choice[2], this.rnd() * start.w.len);
    car.art = choice[0];
    car.len = this.lengthOf(choice[0]);
    car.fade = fadeIn ? 0 : 1;
    car.halt = true;
    car.rescue = true;
    // they stop one behind another, up to three tiles short of the fire
    car.short = Math.min(tiles.length - 2, Math.floor(this.rnd() * 4));
    return this.joinLane(car);
  },

  // ----- the people -----
  // Sets a person running: at the game's pace for it, with the first of the game's two animations
  // for it that the person has or else the first of its own, and at once if it stood doing
  // something (STRTSIM.DLL 0x1000b827).  Its script waits.
  flee(walker) {
    walker.flee = { v: walker.v, anim: walker.anim };
    walker.v = Math.max(2000, FLEE_SPEED[0] + (this.rnd() * 2 - 1) * FLEE_SPEED[1]) / SPEED_UNIT;
    const all = this.assets.anims.get(walker.art);
    const has = (anim) => all && all.has(anim) && all.get(anim).length > 0;
    walker.anim = FLEE_ANIMS.find(has) || (all && all.keys().next().value) || 1;
    if (walker.stand > 0) {
      walker.stand = 0;
      walker.left = 0;
      if (!walker.w && !walker.hop && !this.leave(walker)) {
        walker.last = true;
      }
    }
  },

  // The emergency is over: a person walks again as it did, and its script goes on.  One that
  // stood doing something when it began takes the next step of its script at the next point of
  // the pavement.
  calm(walker) {
    const was = walker.flee;
    walker.flee = null;
    if (was.v > 0 && walker.left > 0) {
      walker.v = was.v;
      walker.anim = was.anim;
    } else {
      walker.v = WALK_SPEED;
      walker.anim = 1;
      walker.left = 0;
    }
  },
};
