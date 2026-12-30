// What moves over the city view: cars on the roads, people on the pavements, smoke from the stacks,
// and the flashing bolt over land that has no power.  The artwork, the places smoke comes from and
// which vehicles and people a building sends out are the game's own
// (docs/systems/MOVEMENT-NOTES.md).  So is the way across every tile: the game's "traffic blocks"
// give each road piece its lanes and pavements point by point, how they join and the speed on each
// lane, and its scripts say how each kind of person walks and what it stops to do
// (docs/systems/STREETSIM-NOTES.md, docs/systems/STREET-LANES-NOTES.md). The cars are the game's
// too: as many as the traffic of the roads looked at says, on the busy ones, with nowhere to go
// (producer.js, docs/systems/STREET-CARS-NOTES.md); the buses are among them.  So are the trains,
// out of the ends of the track (trains.js), the people, out of the buildings round them
// (people.js), and the boats, out by the marinas (boats.js: docs/systems/STREET-LIFE-NOTES.md).
// None of it follows the simulation's trips.  Nothing here touches the browser.  A
// Motion keeps the state and moves it on; movers(scene, ...) lists what to
// draw for one view and paintMovers() draws that list over a finished picture, behind whatever
// stands in front.  While the simulation has an emergency the streets are the emergency services'
// (emergency.js, docs/systems/FIRE-ENGINES-NOTES.md), and where a fire is fought there is a crew at
// it (crews.js, docs/systems/FIRE-ENGINES-NOTES.md); where a riot rages its crowds are on the roads
// round it (rioters.js, docs/systems/RIOT-NOTES.md).  Planes come and go at the airports and ships
// at the seaports (craft.js, docs/systems/PORTS-NOTES.md).
import { boatMoving } from './boats.js';
import { carMoving } from './cars.js';
import { craftMoving } from './craft.js';
import { crewMoving } from './crews.js';
import { emergencyMoving } from './emergency.js';
import { moverPlacing } from './paint.js';
import { moverPictures } from './pictures.js';
import { peopleProducing } from './people.js';
import { carProducing } from './producer.js';
import { BRIDGE, CARS_MOST, MOUTH_ARCH, MOUTH_SOFT, WALK_MOST } from './rules.js';
import { streetSurvey } from './streets.js';
import { riotMoving } from './rioters.js';
import { paradeMoving } from './parade.js';
import { routeMoving } from './routes.js';
import { skyMoving } from './sky.js';
import { trainMoving } from './trains.js';
import { truckMoving } from './trucks.js';
import { walkerMoving } from './walkers.js';
import { whirledMoving } from './whirled.js';
import { mulberry } from '../sim/random.js';
import { extend } from '../util/extend.js';

// What a car and a person are, as records in this.cars and this.walkers.  Both have:
//   k, g      the tile they are on (y * N + x) and that tile's lanes or pavements, from graph()
//   w, s      the way they are on (one entry of g's `ways`) and how far along it, in tiles
//   hop       while they cross from one tile to the next: the step between the two, else null
//   hx, hy    the direction they face
//   art, type their picture table and the game's number for their kind
//   fade      0 to 1: they appear and go over FADE seconds
//   last      set when they are to go: they fade out and are taken off the list
//   gone      how far they have come, in tiles
//   n         a number of their own, so that not all step in time
// A car also has:
//   nx        what it does at the end of this way, chosen ahead by carNext()
//   len       its length in tiles
//   prod      set for one of the producer's cars (producer.js), the ordinary cars of the streets;
//             quiet: how many stretches of quiet road it has driven one after another
//   life      how many more tiles it drives before it goes, for a vehicle that has lost its route
//   li        its place in its lane, 0 for the one in front
//   route, ri the tiles of the route it follows and which of them it is on (routes.js: a truck,
//             an emergency vehicle); null for a car that only drives about
//   rail      set for a unit of a train: 1 on the railway's lanes, 2 in the subway's; engine: its
//             locomotive; train: the train it belongs to (trains.js)
//   truck     set for a garbage or recycling truck: the number of its producer (trucks.js)
//   service   set for a fire engine out from its station: the number of its producer
//   under     seconds it still has to spend in a tunnel, unseen; through: how many tunnels it has
//             been through
//   halt      set for a vehicle bound for a fire (crews.js): at the end of its route it stops
//             (parking, then parked) where another would go; rescue: it is one of the emergency
//             vehicles sent to the fires; crew: the fire crew whose engine it is, and goal: the
//             road tile that crew sent it to
//   ways      how many ways it has taken since it set out, and held: for how many seconds it has
//             stood behind the vehicle ahead, 0 while it moves (both for its sounds,
//             sound/vehicles.js)
//   crowd     set for a crowd of rioters: the riot it belongs to (rioters.js); pace: its own
//             speed in tiles a second, which it keeps whatever the lane's
//   float     set for a float of a parade: its block (disasters/parade.js); paradeOf: its parade,
//             heading: the way its street runs, frames: how many drawings it shows in turn
//             (parade.js)
// A person also has:
//   at        the point of the pavement they last reached, and lx, lz where that is on the tile
//   from      the way they came by, so that they do not turn straight back; inSide: the side of
//             the tile they came in by
//   v, anim   their pace in tiles a second and the drawings they walk with, both set by the script
//   left      how many more pieces of pavement this step of the script walks
//   stand     seconds left of standing to do something, of standFor in all
//   stack     where they are in their script, and in the scripts that called it
//   pieces    how many pieces of pavement they have walked (they go after WALK_MOST)
//   home      the producer they belong to (people.js)
//   flee      while they run in an emergency: the pace and drawings they walked with (emergency.js)
//   spectator set for one who came out to watch a parade: the tile of its street they came out on
//             (parade.js)
//
// Everything that moves over the city's picture: cars, people, smoke and the no-power bolts.
export class Motion {
  // Nothing is on the streets yet: survey() reads the roads and tick() sends the cars and people
  // out.
  constructor(city, assets, editor, sim, opts = {}) {
    this.city = city;
    this.assets = assets;
    this.editor = editor;
    this.sim = sim;
    this.N = city.N;
    this.rnd = mulberry(opts.seed !== undefined ? opts.seed : 20261128);
    this.cars = [];
    this.walkers = [];
    this.time = 0;
    this.art = new Map();
    this.makers = new Map();
    this.placed = new WeakMap();
    this.tabs = new Map();
    this.lanes = new Map();
    this.graphs = new Map();
    this.exits = new Map();
    this.lengths = null;
    this.walkMost = WALK_MOST;
    // the producer's cars (producer.js): the tiles they are kept to (undefined until a view is
    // told or the roads are first read: then the whole map), how many there should be, the
    // average traffic of the roads there, how many are out, and the vehicles of each district
    this.simRect = undefined;
    // the most cars at once: the game's, unless who makes the Motion says otherwise (a check that
    // wants every lane driven)
    this.mostCars = opts.mostCars !== undefined ? opts.mostCars : CARS_MOST;
    this.wantCars = 0;
    this.meanDensity = 0;
    this.alive = 0;
    this.produceClock = 0;
    this.targetAt = undefined;
    this.savedTraffic = undefined;
    this.districtMakers = new Map();
    this.mixes = new Map();
    // the trains (trains.js): whether they are out (the view is close enough), the ends of the
    // track that send them, the kinds of the subway's pieces, and the trains still coming out
    this.trainsOn = true;
    this.trainEnds = [];
    this.tubeKinds = new Map();
    this.trains = [];
    // the people (people.js): whether they are out, and the producer of each building that has one
    this.peopleOn = true;
    this.crowds = new Map();
    // the boats (boats.js): those out, when the next may come, the open water they come out on
    // and the marinas
    this.boats = [];
    this.boatDue = 0;
    this.boatSpots = [];
    this.marinas = [];
    // whether ships and boats go round what stands in the water (towers, pillars, pylons and piers:
    // rules.js STANDING_PIECES) where the game sails them through it
    this.steerRound = opts.steerRound !== undefined ? opts.steerRound : true;
    // how many vehicles were taken off for standing held up too long (cars.js)
    this.stuck = 0;
    // the garbage trucks and the fire engines (trucks.js): where they work from, and how many of
    // each kind are out
    this.fleets = [];
    this.fireFleets = [];
    this.roundsAt = new Map();
    this.truckCount = {};
    this.truckStamp = -1;
    // the simulation's emergency (emergency.js): seconds it has lasted (-1: none), whether the
    // emergency vehicles have the streets, and which vehicles those are
    this.alert = -1;
    this.rescueOn = false;
    this.rescue = null;
    // firefighting (crews.js): the crews at the fires, when they are next looked at, the newest
    // unit seen, the road tiles the emergency vehicles gather on and the way there, and what is
    // kept about the roads for it (the ways that lead on to each way, ways to places, the road
    // by a fire, the road by a station)
    this.crewsOut = [];
    this.crewLook = 0;
    this.unitsSeen = null;
    this.scenes = [];
    this.sceneField = null;
    this.links = null;
    this.fields = new Map();
    this.sceneAt = new Map();
    this.homes = new Map();
    this.roadStamp = -1;
    // riots (rioters.js): when the riots are next looked at, and the game's crowd (undefined until
    // looked for)
    this.crowdLook = 0;
    this.crowd = undefined;
    // a parade (parade.js): the one the streets were last brought up to, its floats' vehicles by
    // block, the people watching by tile, and the drawings of the floats by type
    this.paradeRun = null;
    this.floatCars = new Map();
    this.watching = new Map();
    this.floatKinds = new Map();
    // the planes at each runway and the ship at each group of piers (craft.js)
    this.runways = [];
    this.harbours = [];
    this.craftStamp = -1;
    // how many ships and boats a whirlpool has sucked under since the page last asked (whirled.js)
    this.sunk = 0;
    // the helicopters over the city, and when the next may come (craft.js)
    this.helis = [];
    this.heliDue = 0;
    // how the vehicles sent on a route have fared: how many came to its end, and how many found no
    // lane to the next tile of it
    this.fared = { arrived: 0, strayed: 0 };
    this.survey();
    // the sky: clouds, rain, lightning and birds (sky.js)
    this.startSky(opts.seed !== undefined ? opts.seed : 20261128);
  }

  // ----- where something is -----
  // Sets out.x, out.y (in tiles), out.dx, out.dy (its heading), out.lift (how far above the ground
  // of its tile, in steps of land) and out.rise (how fast that changes along its way, steps a
  // tile).
  where(mover, out) {
    const N = this.N;
    if (mover.hop) {
      const h = mover.hop;
      const hopShare = h.len > 0 ? Math.min(1, mover.s / h.len) : 1;
      out.x = h.x0 + (h.x1 - h.x0) * hopShare;
      out.y = h.y0 + (h.y1 - h.y0) * hopShare;
      out.dx = mover.hx;
      out.dy = mover.hy;
      out.lift = h.l0 + (h.l1 - h.l0) * hopShare;
      out.rise = 0;
      return out;
    }
    const tx = mover.k % N;
    const ty = (mover.k - tx) / N;
    const w = mover.w;
    if (!w) {
      const node = mover.g[mover.at];
      out.x = tx + mover.lx;
      out.y = ty + mover.lz;
      out.dx = mover.hx;
      out.dy = mover.hy;
      out.lift = node.lift;
      out.rise = 0;
      return out;
    }
    const path = w.p;
    const lengths = path.ss;
    const along = w.rev ? w.len - mover.s : mover.s;
    let lo = 0;
    let hi = lengths.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lengths[mid] <= along) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    const segment = lengths[lo + 1] - lengths[lo];
    const share = segment > 0 ? Math.max(0, Math.min(1, (along - lengths[lo]) / segment)) : 0;
    const ex = path.xs[lo + 1] - path.xs[lo];
    const ey = path.zs[lo + 1] - path.zs[lo];
    const dir = w.rev ? -1 : 1;
    out.x = tx + path.xs[lo] + ex * share;
    out.y = ty + path.zs[lo] + ey * share;
    out.lift = w.ls[lo] + (w.ls[lo + 1] - w.ls[lo]) * share;
    out.rise = segment > 0 ? ((w.ls[lo + 1] - w.ls[lo]) / segment) * dir : 0;
    if (ex || ey) {
      out.dx = ex * dir;
      out.dy = ey * dir;
    } else {
      out.dx = w.ex;
      out.dy = w.ey;
    }
    return out;
  }
  // the ground under a point of the map, whatever is built over it
  groundAt(x, y) {
    const N = this.N;
    const city = this.city;
    const ix = Math.max(0, Math.min(N - 1, Math.floor(x)));
    const iy = Math.max(0, Math.min(N - 1, Math.floor(y)));
    const fx = x - ix;
    const fy = y - iy;
    return (
      city.landAt(ix, iy) * (1 - fx) * (1 - fy) +
      city.landAt(ix + 1, iy) * fx * (1 - fy) +
      city.landAt(ix + 1, iy + 1) * fx * fy +
      city.landAt(ix, iy + 1) * (1 - fx) * fy
    );
  }
  // the ground under a point of the map, or the bridge deck, or the level a tunnel's mouth runs
  // into the hill at
  heightAt(x, y) {
    const N = this.N;
    const ix = Math.max(0, Math.min(N - 1, Math.floor(x)));
    const iy = Math.max(0, Math.min(N - 1, Math.floor(y)));
    const dk = this.deck.get(iy * N + ix);
    if (dk !== undefined) {
      return dk;
    }
    const mouth = this.mouths.get(iy * N + ix);
    if (mouth) {
      return mouth.z;
    }
    const ground = this.groundAt(x, y);
    const top = this.ramp.get(iy * N + ix);
    return top === undefined ? ground : 2 * top - ground;
  }
  // What lies under something in the air at a point: the ground or the bridge deck, or the water
  // over it.  A craft over a lake is placed over the water's face: placed by the lake's bed it
  // would be taken for hidden behind the water in front of it, and would come and go.
  surfaceAt(x, y) {
    const N = this.N;
    const ix = Math.max(0, Math.min(N - 1, Math.floor(x)));
    const iy = Math.max(0, Math.min(N - 1, Math.floor(y)));
    const ground = this.heightAt(x, y);
    return this.editor && this.editor.wet(ix, iy)
      ? Math.max(ground, this.city.waterAt(ix, iy))
      : ground;
  }
  // How much of something at a point of tile k shows, from 0 to 1: all of it anywhere but on a
  // tunnel's mouth, where it goes out of sight as it comes to the arch and is unseen beyond it.
  shown(k, x, y) {
    const mouth = this.mouths.get(k);
    if (!mouth) {
      return 1;
    }
    const into = mouth.into;
    const N = this.N;
    const tx = k % N;
    const ty = (k - tx) / N;
    const along = into[0] ? x - tx : y - ty;
    const depth = into[0] + into[1] > 0 ? along : 1 - along;
    return Math.max(0, Math.min(1, (MOUTH_ARCH - depth) / MOUTH_SOFT));
  }
  // The height something on tile k stands at: the ground or the road bridge's deck, and the game's
  // own height for a lane that runs above the ground (a highway, a ramp).  A deck this project has
  // no measure of (a highway bridge) is taken from the piece's level.
  level(k, x, y, lift) {
    return lift > BRIDGE && !this.deck.has(k) && !this.ramp.has(k)
      ? this.pz[k] + lift
      : lift > 0.01 && !this.deck.has(k) && !this.ramp.has(k)
        ? this.heightAt(x, y) + lift
        : this.heightAt(x, y);
  }

  // ----- moving on -----
  // dt in seconds of real time: the game's cars drive at the same pace whatever the clock's speed,
  // and while it is paused.
  tick(seconds) {
    if (!(seconds > 0)) {
      return;
    }
    if (seconds > 0.25) {
      seconds = 0.25;
    }
    this.time += seconds;
    this.followEmergency(seconds);
    this.followCrews(seconds);
    this.followRiots(seconds);
    this.followParade();
    this.moveCars(seconds);
    this.moveWalkers(seconds);
    this.followGeneral();
    this.followTrains(seconds);
    this.followTrucks();
    this.followCraft(seconds);
    this.moveSky(seconds);
    // newcomers: the cars the producer is short of (producer.js); in an emergency, the emergency
    // vehicles that are short (the people come as others go: people.js)
    if (this.rescueOn) {
      let short = this.rescueShort();
      for (let tries = 0; short > 0 && tries < 8; tries++) {
        if (this.spawnCar(true)) {
          short--;
        }
      }
    } else {
      this.produce(seconds);
    }
  }
}
extend(
  Motion,
  streetSurvey,
  carMoving,
  carProducing,
  craftMoving,
  boatMoving,
  whirledMoving,
  routeMoving,
  trainMoving,
  peopleProducing,
  truckMoving,
  emergencyMoving,
  crewMoving,
  riotMoving,
  paradeMoving,
  walkerMoving,
  moverPictures,
  moverPlacing,
  skyMoving,
);
