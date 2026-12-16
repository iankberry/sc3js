// Garbage trucks and recycling trucks.  In the game a building names the vehicles that come and go
// by it (its "vehicle producer", property 0x6c of its line in the building table).  The
// incinerator, the Waste to Energy plant and four of the landfill's eight heap pictures name
// producer 15, whose one vehicle is the Garbage Truck; the recycling center names producer 16, the
// Recycle Truck (VCLPROD.IXF).  The game's street life sends them out on the road by those
// buildings to drive on like any car.
//
// Here, as with the cars since the trips came (trips.js), a truck goes somewhere.  Each garbage
// building that took something in last month (sim/utilities/garbage.js, carted) is a place trucks
// work from, counted by its producer's rate.  A truck drives its round from there to the road by a
// home, shop or factory within reach, or from such a door back to it, and goes when it arrives.
// Where the rounds go, how far they reach and how many trucks a rate stands for are this
// project's: docs/systems/LITTER-TRUCKS-NOTES.md.
//
// The fire engines are out in the same way: the fire station names producer 10, whose one vehicle
// is the Fire Engine, and every station at work (sim/services/services.js) is a place they drive
// their rounds from (docs/systems/FIRE-ENGINES-NOTES.md).
import {
  FIRE_ENGINES,
  GARBAGE_TRUCKS,
  MOST_TRUCKS,
  RECYCLE_TRUCKS,
  TRUCKS_A_RATE,
  TRUCK_LEAST,
  TRUCK_REACH,
  TRUCK_ROAD,
} from './rules.js';
import { OCCUPIED } from '../sim/rules.js';

// Methods of Motion (see ./motion.js).
export const truckMoving = {
  // ----- where the trucks work from -----
  // Reads the garbage buildings at work into this.fleets and the fire stations at work into
  // this.fireFleets: one entry for each of the game's producers that has any (fleetOf).
  readTrucks() {
    const { sim } = this;
    const ready = !!(sim && sim.ready);
    this.truckStamp = ready ? sim.trashStamp : -1;
    const fleets = (maker) => {
      const fleet = this.fleetOf(maker, ready);
      return fleet ? [fleet] : [];
    };
    this.fleets = [GARBAGE_TRUCKS, RECYCLE_TRUCKS].flatMap(fleets);
    this.fireFleets = fleets(FIRE_ENGINES);
  },

  // The buildings at work that name one of the game's producers of vehicles, as a fleet:
  // { maker, sites, want }, or null where there is none.  `sites` is a list for source(): the
  // road tile by each building (`at`), weighted by the producer's rate.  `want` is how many of
  // its vehicles should be on the streets: TRUCKS_A_RATE for a rate of 1, one at the least.
  // With no simulation every such building that is occupied counts.
  fleetOf(maker, ready) {
    const { city, assets } = this;
    const made = assets.carMakers.get(maker);
    if (!made || !this.maker(true, maker)) {
      return null;
    }
    const sites = [];
    let sum = 0;
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED) {
        continue;
      }
      const occupant = assets.occupant(building.typ, building.id);
      const names = occupant && occupant.get(0x6c);
      if (!names || names[0][2] !== maker || (ready && !this.sendsOut(building, maker))) {
        continue;
      }
      const at = this.roadNear(building, this.carNet, TRUCK_ROAD);
      if (at >= 0) {
        sum += made.rate;
        sites.push({ at, upTo: sum, rounds: null });
      }
    }
    if (!sites.length) {
      return null;
    }
    sites.total = sum;
    const want = Math.min(MOST_TRUCKS, Math.max(1, Math.round(sum * TRUCKS_A_RATE)));
    return { maker, sites, want };
  },

  // Whether the simulation has a building at work, so that it sends its vehicles out: a garbage
  // building that took something in last month, a fire station that has power.
  sendsOut(building, maker) {
    const sim = this.sim;
    return maker === FIRE_ENGINES
      ? sim.services().stations.has(building)
      : sim.carted(building) > 0;
  },

  // Where a truck from a place can go: { outs, backs, ahead, home, firstOut, firstHome }.  `outs`
  // are the road tiles a round may drive out to and `backs` the ones a round may come home from:
  // the tiles where a home, shop or factory sends its cars out, within TRUCK_REACH lanes' drive
  // and TRUCK_LEAST away at the least.  On a road that leads to no such door a truck drives to
  // the far end of it.  The other four say how to drive there and
  // back lane by lane (roundTiles).  Kept by the place's tile until the streets are read again.
  roundsOf(site) {
    if (!site.rounds) {
      site.rounds = this.roundsAt.get(site.at) || this.findRounds(site);
      this.roundsAt.set(site.at, site.rounds);
    }
    return site.rounds;
  },

  // Works out roundsOf() for a place.  A truck is on one lane of one tile at a time (a "way" of
  // the tile's lanes: see graph() in streets.js) and can only go on as the lanes do, so the
  // search goes from way to way as carNext() does and not from tile to tile: the two sides of a
  // wide avenue are different roads to it.  `ahead` has, for every way within reach, the way a
  // truck driving out comes to it by; `home`, for every way that leads back, the way to take
  // next.  Ways are known by their laneKey() numbers.
  findRounds(site) {
    const carNet = this.carNet;
    const tileOf = (id) => Math.floor(id / 64);
    const onward = (k, graph, way) => this.waysOn(k, graph, way);
    const start = carNet[site.at];
    const ahead = new Map();
    const before = new Map();
    const firstOut = new Map();
    // how many lanes' drive out each tile is
    const stepsTo = new Map();
    let edge = [];
    for (const way of start.all) {
      ahead.set(this.laneKey(site.at, way, false), -1);
      edge.push([site.at, start, way]);
    }
    for (let step = 1; step <= TRUCK_REACH && edge.length; step++) {
      const next = [];
      for (const [k, graph, way] of edge) {
        const id = this.laneKey(k, way, false);
        for (const to of onward(k, graph, way)) {
          const toId = this.laneKey(to[0], to[2], false);
          const list = before.get(toId);
          if (list) {
            list.push(id);
          } else {
            before.set(toId, [id]);
          }
          if (ahead.has(toId)) {
            continue;
          }
          ahead.set(toId, id);
          next.push(to);
          if (to[0] !== site.at && !firstOut.has(to[0])) {
            firstOut.set(to[0], toId);
            stepsTo.set(to[0], step);
          }
        }
      }
      edge = next;
    }
    // the way home, found backwards from the place over the same ways
    const home = new Map();
    const firstHome = new Map();
    let ring = [];
    for (const way of start.all) {
      const id = this.laneKey(site.at, way, false);
      home.set(id, -1);
      ring.push(id);
    }
    while (ring.length) {
      const next = [];
      for (const id of ring) {
        for (const from of before.get(id) || []) {
          if (!home.has(from)) {
            home.set(from, id);
            next.push(from);
            if (tileOf(from) !== site.at && !firstHome.has(tileOf(from))) {
              firstHome.set(tileOf(from), from);
            }
          }
        }
      }
      ring = next;
    }
    const doors = new Set();
    for (const origin of this.carFrom) {
      if (origin.town && origin.at !== site.at) {
        doors.add(origin.at);
      }
    }
    // of the doors far enough away (or, where there is none, of the tiles furthest out) those a
    // map knows
    const furthest = Math.max(0, ...stepsTo.values());
    const ends = (map) => {
      const far = [...doors].filter((k) => map.has(k) && stepsTo.get(k) >= TRUCK_LEAST);
      return far.length
        ? far
        : [...stepsTo.keys()].filter((k) => map.has(k) && stepsTo.get(k) >= furthest - 1);
    };
    return { outs: ends(firstOut), backs: ends(firstHome), ahead, home, firstOut, firstHome };
  },

  // The tiles of a round between a place and one of its ends, one after another as a truck
  // drives them: out to the end, or (`back`) from the end to the place.
  roundTiles(rounds, end, back) {
    const tiles = [];
    const links = back ? rounds.home : rounds.ahead;
    for (
      let id = (back ? rounds.firstHome : rounds.firstOut).get(end);
      id >= 0;
      id = links.get(id)
    ) {
      const k = Math.floor(id / 64);
      if (tiles[tiles.length - 1] !== k) {
        tiles.push(k);
      }
    }
    return back ? tiles : tiles.reverse();
  },

  // ----- on to the streets -----
  // Puts one of a fleet's trucks or engines on a round: at its start when it is to appear (`fadeIn`),
  // anywhere along it to fill the streets at the outset.  Half the trucks drive out from their
  // building, half drive back to it.  False when there was no round, no room or no lane that
  // way.
  spawnTruck(fleet, fadeIn) {
    const site = this.source(fleet.sites);
    const made = this.maker(true, fleet.maker);
    const rounds = site && this.roundsOf(site);
    if (!made || !rounds) {
      return false;
    }
    const back = rounds.backs.length > 0 && (this.rnd() < 0.5 || !rounds.outs.length);
    const ends = back ? rounds.backs : rounds.outs;
    if (!ends.length) {
      return false;
    }
    const tiles = this.roundTiles(rounds, ends[Math.floor(this.rnd() * ends.length)], back);
    // a round too short to be seen driving (a stub of road with nothing on it) is not driven
    if (tiles.length < TRUCK_LEAST) {
      return false;
    }
    const index = fadeIn ? 0 : Math.floor(this.rnd() * (tiles.length - 1));
    const start = this.wayOnto(tiles, index, false);
    // none on a parade's street (parade.js), as no car is put there (producer.js)
    const street = this.paradeStreet();
    if (!start || (street && street.has(start.k))) {
      return false;
    }
    const roll = this.rnd() * made.total;
    const choice = made.list.find((entry) => roll < entry[1]) || made.list[0];
    const truck = this.putOn(tiles, index, start, choice[2], this.rnd() * start.w.len);
    truck.art = choice[0];
    truck.len = this.lengthOf(choice[0]);
    truck.fade = fadeIn ? 0 : 1;
    // a fire engine is no truck: it has a mark of its own
    if (fleet.maker === FIRE_ENGINES) {
      truck.service = fleet.maker;
    } else {
      truck.truck = fleet.maker;
    }
    if (!this.joinLane(truck)) {
      return false;
    }
    this.truckCount[fleet.maker] = (this.truckCount[fleet.maker] || 0) + 1;
    return true;
  },

  // Looks again at the garbage buildings and the fire stations when the simulation has done
  // another month of garbage, and sends out a truck or an engine of every fleet that is short of
  // one: none while the emergency vehicles have the streets (emergency.js).  Called with every
  // tick.
  followTrucks() {
    const sim = this.sim;
    if (sim && sim.ready && sim.trashStamp !== this.truckStamp) {
      this.readTrucks();
    }
    if (this.rescueOn) {
      return;
    }
    // no engine drives its round while something burns: the stations' crews are out (crews.js)
    const burning = this.alert >= 0 || this.crewsOut.length > 0;
    for (const fleet of burning ? this.fleets : [...this.fleets, ...this.fireFleets]) {
      if ((this.truckCount[fleet.maker] || 0) < fleet.want) {
        this.spawnTruck(fleet, true);
      }
    }
  },

  // After the streets were read again: the fleets, the trucks still out, and trucks along their
  // rounds so that the streets start in use.
  startTrucks() {
    this.roundsAt = new Map();
    this.readTrucks();
    const count = (this.truckCount = {});
    for (const car of this.cars) {
      const maker = car.truck || car.service;
      if (maker) {
        count[maker] = (count[maker] || 0) + 1;
      }
    }
    const burning = this.alert >= 0 || this.crewsOut.length > 0;
    const fleets = this.rescueOn
      ? []
      : burning
        ? this.fleets
        : [...this.fleets, ...this.fireFleets];
    for (const fleet of fleets) {
      for (
        let tries = fleet.want * 4;
        tries > 0 && (count[fleet.maker] || 0) < fleet.want;
        tries--
      ) {
        this.spawnTruck(fleet, false);
      }
    }
  },
};
