// The constants of what moves over the city: speeds, spacing, timings and the files the smoke and
// the bolt come from, each with whether it is the game's or measured off the longplay.
// docs/systems/MOVEMENT-NOTES.md and docs/systems/STREET-LANES-NOTES.md have the details.

// a tile's four sides, in the order the road tables number its neighbours
export const SIDE = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
];

// The game's units (read from its street sim, STRTSIM.DLL): a tile is 256 across, and a speed of
// 115,200 is one tile a second.
export const SPEED_UNIT = 115200;

// Cars.  A car drives at the speed of the lane it is on, which the traffic block gives: 64,000 on
// every road, 0.5556 of a tile a second, the pace measured on the longplay (0.555; part 5, 700
// cars); 94,000 to 110,000 on a highway; about 38,000 on a road that needs repair.  The game keeps
// a car 28/256 of a tile behind the one in front (how the cars' own lengths, from VATTRIB, come
// into that is this project's reading: bumper to bumper).  The game's script for a car says only
// "drive on", and a road's end turns it round.
export const CAR_SPEED = 64000 / SPEED_UNIT;

export const CAR_GAP = 28 / 256;

// How many cars there are, where they come out and what takes them off again: the game's vehicle
// producer (STRTSIM.DLL; producer.js, docs/systems/STREET-CARS-NOTES.md).
// The cars are only in the part of the city that is looked at and VIEW_MARGIN tiles round it
// (0x10013e66).  There are CARS_A_DENSITY of the traffic of its road and highway tiles added up
// (each 0 to 255), never more than CARS_MOST (0x1001f556: the float 0.008 at 0x1002d1c8, the
// 200 in the code).  Each tick the producer puts out CARS_JOIN of what is short, one at the
// least (0x1001f44a; 0.1 at 0x1002d1e8).
export const VIEW_MARGIN = 2;

export const CARS_A_DENSITY = 0.008;

export const CARS_MOST = 200;

export const CARS_JOIN = 0.1;

// A car on a road with less traffic than the average of the roads looked at counts the stretches
// of such road it drives one after another, and at the end of each goes if a number drawn below
// CAR_QUIET is less than the count (0x1001eec4).
export const CAR_QUIET = 40;

// Which vehicle comes out is drawn from the lists of the buildings of the tile's district,
// CAR_DISTRICT tiles square (0x1001f112: the tile's x and z shifted right by 5), with the game's
// general list, producer GENERAL_CARS of VCLPROD.IXF, in every district (0x1001eda7).
export const CAR_DISTRICT = 32;

export const GENERAL_CARS = 1;

// Estimates: the game's producer takes its turn with every frame of the street animation, here
// PRODUCER_TICK seconds apart; it counts the traffic of the view again on a timer whose period
// was not read (0x100155a0), here every TARGET_EVERY seconds.
export const PRODUCER_TICK = 1 / 30;

export const TARGET_EVERY = 1;

export const CAR_LENGTH = 40 / 256; // for a vehicle the table gives no length

// Vehicles sent on a route of tiles (trips.js: garbage trucks, fire engines, emergency vehicles):
// how far one may be from where its route says.  It looks this many tiles ahead along the route
// for the tile it is on, and gives the route up after this many tiles that are not on it.
export const ROUTE_SLACK = 4;

// ----- trains (trains.js; docs/systems/STREET-LIFE-NOTES.md) -----
// The game's trains do not follow its trips.  A train producer stands on every end of the
// railway, the "Rail Endcaps" piece (kind RAIL_END, STRTSIM.DLL 0x10013ac3), and on every end of a
// window of the subway's tube, the piece where the tube closes (kind SUBWAY_END, beside a kind
// SUBWAY_WINDOW: 0x10014eda).  Producer RAIL_TRAINS of TRNPROD.IXF is the railway's, SUBWAY_TRAINS
// the subway's: the two numbers that head each are the least and the most seconds between two
// trains (made microseconds at 0x10017b59), 30 to 90 and 60 to 120.
export const RAIL_END = 17002;

export const SUBWAY_END = 17420;

export const SUBWAY_WINDOW = 17415;

export const RAIL_TRAINS = 1;

export const SUBWAY_TRAINS = 2;

// what TRNPROD is taken to say where the file is missing
export const TRAIN_EVERY = [30, 90];

// How many cars of each group of a train's list a train takes (0x100175c9): one of the first,
// one to four of the third, one to five of the second, one of the fourth, in that order behind
// the locomotive.  A subway train is its locomotive and one to four of the third (0x10017245).
export const TRAIN_CARS = [
  [0, 1, 1],
  [2, 1, 4],
  [1, 1, 5],
  [3, 1, 1],
];

export const SUBWAY_CARS = [[2, 1, 4]];

// What a vehicle runs on: a train's `rail` is 1 on the railway and 2 in the subway.
export const ON_RAILS = 1;

export const IN_TUBE = 2;

// How far from the middle of a "Zipperizer" tile, where the tube closes over it, a subway train is
// fully seen (tiles; ours).
export const TUBE_MOUTH = 0.3;

// A vehicle that has stood held up by what is ahead for this many seconds is taken off
// (WaitForPathClearance, STRTSIM.DLL 0x1001d4f0: 40,000,000 microseconds at 0x1001d553).  Nothing
// in the game's streets gives way to anything, an emergency vehicle included.
export const STUCK_GONE = 40;

// Garbage trucks (trucks.js).  The game's producers of them (VCLPROD.IXF): 15 is the Garbage
// Truck's, named by the incinerator, the Waste to Energy plant and four of the landfill's heap
// pictures; 16 the Recycle Truck's, named by the recycling center.
export const GARBAGE_TRUCKS = 15;

export const RECYCLE_TRUCKS = 16;

// This project's: how many trucks are out for a producer's rate of 1 (the Recycle Truck's is 1,
// the Garbage Truck's 0.05 for each building that names it), and the most of either kind
export const TRUCKS_A_RATE = 2;

export const MOST_TRUCKS = 12;

// how far a truck's round may reach from its building, in lanes driven one after another (a
// tile has one, a crossing two or three), and the least a round is long
export const TRUCK_REACH = 100;

export const TRUCK_LEAST = 6;

// how far from a garbage building its trucks' road may be, in tiles: as far as a landfill tile
// may be from a road and still take garbage (sim/survey.js, roadDist)
export const TRUCK_ROAD = 6;

// The emergency services in the streets (emergency.js, docs/systems/FIRE-ENGINES-NOTES.md).  The
// game's producer of fire engines (VCLPROD.IXF 10: the Fire Engine, rate 0.5), named by the fire
// station, which also names the firemen's (PPLPROD.IXF 30).
export const FIRE_ENGINES = 10;

// When the game declares an emergency, its street code (STRTSIM.DLL) sets the people running at
// once.  ALERT_WAIT seconds on it clears the streets and has every producer of vehicles send out
// emergency vehicles only, ALERT_CARS of the number of cars there were, a tenth of what is short
// at a time (ALERT_JOIN).
export const ALERT_WAIT = 15;

export const ALERT_CARS = 0.2;

export const ALERT_JOIN = 0.1;

// the game's emergency vehicles where SC3StrtSimLayer.ini is missing: the fire engine, the
// ambulance and the police car (the file's own list)
export const ALERT_KINDS = [43, 41, 28];

// how fast a person runs in an emergency, in the game's units with the spread either way, and the
// animations the game tries for it: the first the person has, else the first of its own
export const FLEE_SPEED = [80000, 8000];

export const FLEE_ANIMS = [11, 2];

// ----- firefighting in the streets (crews.js): all of it this project's own -----
// The game shows a fire unit as its post and nothing else, and sends no vehicle to a fire
// (docs/systems/FIRE-ENGINES-NOTES.md).  Here every fire unit, and every fire station with a fire
// inside its cover, has a crew at the fire: an engine that drives there and stops, and CREW_MEN
// firemen who walk up to what burns and play water on it.  The crew shows what the rules already do
// (disasters/fire.js: the unit's and the stations' protection); it changes none of them.
export const CREW_MEN = 2;

// The game's producer of people that the fire station names: its one person is the fireman.
export const FIREMEN = 30;

// How far from a fire or a unit's post a road for the engine is looked for, in tiles.
export const CREW_ROAD = 6;

// How far from the wall of what burns a fireman stands, in tiles, and how far apart two of them.
export const CREW_STAND = 0.7;

export const CREW_APART = 0.45;

// A fireman's pace: the game's pace for a person who runs (FLEE_SPEED), without its spread.
export const CREW_PACE = FLEE_SPEED[0] / SPEED_UNIT;

// Water: how many drops are in the air between a fireman and the fire, how long one is on its
// way (seconds), and how high the jet rises at its middle, in tile widths of the picture.
export const WATER_DROPS = 20;

export const WATER_TIME = 0.7;

export const WATER_RISE = 0.3;

// Where the water lands there is a burst of spray: a pale blue puff the game has among its
// effects, eight pictures at each of five zooms with their mask SPRAY_MASK further on.  It is
// the picture its effects code falls back on (SIMSPR.DLL 0x10024f0b); where the game itself shows
// it was not found.  A picture of it stays SPRAY_STEP seconds.
export const SPRAY = 0xfffe0000;

export const SPRAY_MASK = 0x100;

export const SPRAY_FRAMES = 8;

export const SPRAY_STEP = 0.09;

// The colour of a drop, as the pictures keep colours (alpha, blue, green, red).
export const WATER_COLOUR = 0xfffff0dc;

// The most emergency vehicles on the streets at a time.  The game allows 200 vehicles in its view
// and a fifth of that in an emergency (STRTSIM.DLL 0x1001f556), and has them drive about.  Here
// they gather at the fires, where forty would stand in a queue along one road and jam the traffic
// at once, so it is a dozen.
export const RESCUE_MOST = 12;

// How many times the pace of its lane a vehicle bound for a fire drives at.  The game's lanes give
// a car 0.56 of a tile a second, at which an engine would come from its station to the far side
// of its cover in three quarters of a minute, as long as a fire lasts.
export const RUSH = 3;

// The longest drive to a fire that is shown, in tiles: a vehicle that would come from further
// off starts that far out.
export const CREW_DRIVE = 28;

// How many emergency vehicles gather at each road tile that has a fire by it (six made the
// queue of the note above).
export const RESCUE_A_FIRE = 2;

// How often the crews and the places the emergency vehicles head for are looked at again, in
// seconds.
export const CREW_LOOK = 0.5;

// People.  A person's script (SIMSCRPT.IXF, by way of PATTRIB) gives each walk a number of path
// pieces, an animation and a speed with a spread, and each stop an animation and a number of times
// to play it.  The ordinary walker's 12,500 +- 5,000 is 0.109 of a tile a second, between 0.065 and
// 0.152: the longplay's people were measured at 0.105 in the middle, 0.075 to 0.145.  A drawing of
// a walk is shown for 0.3 seconds (the game's code).  A few scripts run for hours (a tourist's, a
// child's); what the game does with someone who walks out of sight was not found, so here nobody
// walks more than WALK_MOST pieces: an estimate.
export const WALK_SPEED = 12500 / SPEED_UNIT;

export const WALK_SPREAD = 5000 / SPEED_UNIT;

export const STEP_TIME = 0.3;

export const WALK_MOST = 40;

// for a person the tables give no script
export const PLAIN_WALK = [{ op: 0, a: [10, 0, 1, 12500, 5000] }];

export const JOIN_CARS = 0.15;

// how near (in tiles) the point on the next tile must be for a lane or a pavement to carry on
export const JOIN_PEOPLE = 0.15;

export const RAIL = 79 / 256;

export const HIGH = 1.5;

// from this far above its ground (half the height of a highway's roadway) a car is drawn over a
// highway's picture and not behind it: an estimate
export const HIGH_UP = 2;

// heights above the ground, in steps of land: a railway's lanes, anything raised, a bridge's deck
export const BRIDGE = 6;

export const FADE = 0.35; // seconds a car or person takes to appear or go

// A tunnel's mouth: how far into its tile (in tiles, from the open edge) the arch stands, where
// something going in is out of sight, and over how much of the way to it it fades.  Read off the
// mouth's picture, where the arch is at the open end of the tile: estimates.
export const MOUTH_ARCH = 0.3;
export const MOUTH_SOFT = 0.25;

// ----- the people (people.js; docs/systems/STREET-LIFE-NOTES.md) -----
// The most people out at once (STRTSIM.DLL: 0x190 at 0x10032d78's test).
export const MOST_PEOPLE = 400;

// The no-power bolt: EffectSprites.dat fffe1600..04, one picture a zoom, three bolts side by side
// (yellow, tan, blue-grey), the foot of the bolt on the picture's reference point.  On the longplay
// (part 5 at 3:53) bolts stand over a dark zone about one to six tiles, on the lattice below, and
// each goes through its three colours in its own time, mostly yellow, about a second a colour,
// paused or not.
export const BOLT = 0xfffe1600;

export const BOLT_EVERY = 6;

export const BOLT_SKEW = 4;

export const BOLT_TIMES = [1.2, 0.6, 0.6];

// The radiation sign: EffectSprites.dat fffd3000..13, a yellow and black sign lying on the ground,
// one picture for each of the five zooms and each of the four ways the view is turned, number
// zoom + 5 x turn (SIMSPR.DLL 0x1002147b).  It stands still.
export const RADIATION_SIGN = 0xfffd3000;

// Smoke.  Effect 0xfc is the game's ordinary smoke (Smoke.DAT): eight pictures as it starts, eight
// that repeat, seven as it stops, for each of five zooms; every picture is a pair, a mask of 0..31
// and its colours.  The power plants have their own in four small files, 27 or 29 pictures that
// repeat (9 for the geyser).
// Its pace is measured on the longplay (part 5, 204 plumes; docs/video/longplay-01/part-05.md): a
// picture stays a quarter of a second, 0.233 to 0.275 s for nearly all, each stack keeping a time
// of its own; the same at every clock speed and while paused.  A factory's smoke starts, goes round
// the repeating set once or twice (none to seven times were seen), stops, and rests 1 to 5 seconds,
// now and then 8.
export const SMOKE_STEP = [0.238, 0.267];

export const SMOKE_REST = [1, 5.5];

export const SMOKE_LONG_REST = 0.1;

export const SMOKE_BURSTS = 8;

// the chance of at most 0, 1, 2 ... rounds of the repeating set
export const SMOKE_LOOPS = [0.15, 0.6, 0.8, 0.88, 0.93, 0.97, 1];

export const PLUMES = { 0x484e: 29, 0x484f: 27, 0x4850: 29, 0x4854: 9 };

// A picture is named by the type of the file it is in and its number there (see Assets.addFile).
// The bolt is in EffectSprites.dat (type 0), the ordinary smoke in 00000010_Smoke.DAT and a plume
// in a file of its own whose type is 0x10000000 + the effect's number.
export const EFFECTS = 0;

export const SMOKE_FILE = 0x10;

export const PLUME_FILE = 0x10000000;

// Two whole numbers mixed into one that looks random: the same answer for the same pair.
export const hash = (a, b) => {
  let h = (Math.imul(a, 0x9e3779b1) ^ Math.imul(b + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  return (h ^ (h >>> 12)) >>> 0;
};

// ----- fire (disasters/fire.js) -----
// The game's flames are in EffectSprites.dat beside the bolt: four kinds (catching, small, medium,
// large), each at five zooms, each a strip of 15 pictures; the number is FLAME + 5 x kind + zoom,
// and FLAME_MASK further on is the strip that says how solid each pixel is (0..31, as for smoke).
export const FLAME = 0xfffe1000;

export const FLAME_MASK = 0x20;

export const FLAME_FRAMES = 15;

// Which kind of flame a fire of each of its three sizes shows.  An estimate: the game's code gives
// the three sizes effects 2, 3 and 4, and the strips grow in that order.
export const FLAME_KIND = [1, 2, 3];

// How long one picture of a flame shows, in seconds.  An estimate: it has not been measured.
export const FLAME_STEP = 0.1;

// The game's "Fire Dispatch": the post that stands where a fire unit has been sent.
export const CREW_MARK = 13004;

// ----- riots (rioters.js) -----
// The game's "Police Dispatch": the post that stands where a police unit has been sent.
export const SQUAD_MARK = 13003;

// The game's crowd of rioters: vehicle type 84, "Rioters" (SIMDSTR.DLL makes it through the street
// code's vt+0x68).  Its picture table has four drawings of a car's 144 (three zooms of 48), shown
// one after another.
export const RIOTERS = 84;

export const CROWD_FRAMES = 4;

// How long each drawing of a crowd shows, in seconds.  An estimate: it has not been measured.
export const CROWD_STEP = 0.25;

// How many crowds a raging riot sends into the streets.  The game sends one or more (its
// riot object keeps a count, made at 1000e1dc); two is this project's choice.
export const RIOT_CROWDS = 2;

// How far a crowd goes from its riot, in tiles: the game keeps a riot's doings within this
// square of it (SIMDSTR.DLL 1000e348).
export const CROWD_AREA = 20;

// How far from a riot a crowd may start, in tiles.
export const CROWD_ROAD = 6;

// How many seconds pass between two looks at the riots.
export const CROWD_LOOK = 1;

// ----- planes and ships (craft.js) -----
// The game's air traffic manager (AIRTRMGR.IXF, record 1): at most 3 planes to a runway, of the
// four aircraft it lists; STRTSIM.DLL uses a runway with 9 tiles of map beyond its far end
// (0x10003376), brings the first plane 10 seconds after the city opens and the next every 20 to
// 40 (0x10003cc2).
export const PLANE_MAKER = 1;
export const PLANES_MOST = 3;
export const RUNWAY_ROOM = 9;
export const CRAFT_FIRST = 10;
export const CRAFT_GAP = [20, 40];

// How a plane flies: the height it comes in and leaves at, in steps of land, the tiles over which
// it comes down to the runway or climbs away, and its pace on the ground, in tiles a second.  All
// three are estimates: the game's flight paths have not been read.
export const CRAFT_ALT = 24;
export const CRAFT_CLIMB = 9;
export const CRAFT_TAXI = 0.5;

// Ships (STRTSIM.DLL's seaport, 0x1000fe34): one to each pier tile with no other in its row or
// column within 10 tiles (0x1000fba1), one ship of its own at a time (the producer's figure, 1),
// the next every 2 to 6 minutes (0x10010211), the first 2 to 6 minutes after the seaport is made
// (0x1000fe62); where it has no way to the sea it looks again every 6 minutes.  Its berth is the
// tile 5 out from the pier base past the piers and 1 to the side (0x1000fece: from the pier tile
// it walks over pier pieces, at most 9 tiles, to the base, trying the four ways x - 1, y - 1,
// x + 1, y + 1 in turn; SHIP_OUT and SHIP_SIDE by the way found), and its way the sea map's from
// there to the edge, its first 256 tiles, at least 10.  When it is made, one time in two a ship
// lies ready to leave (0x100100c5).  The producer is picked by two bits (0x1000fcf0): one while
// the city ships its garbage out (a neighbour deal of type 4 or 5), two while a Military Base
// (kind 11002) stands.  VCLPROD.IXF 1020 gives tankers, 1021 tankers and garbage barges, 1022
// tankers and the battleship, 1023 all three.
//
// A ship (0x1000f436, 0x1000f88c) comes in from the far end of the way, sails to the tile 6 plus
// its length in tiles (VATTRIB's length, 256 to a tile, rounded down) from the berth, lies there 6
// to 12 seconds (0x1000fab9), turns about at the 7th tile of the way (0x1000f237), lies 6 to 12
// seconds more, and sails out to the far end, where it is gone.  It goes 6 steps a tile and is
// drawn where a window of four tiles of its way puts it (0x1000f125, 0x1000f1af).
export const SHIP_GROUP = 10;
export const SHIP_EVERY = [120, 360];
export const SHIP_FIRST = [120, 360];
export const SHIP_AGAIN = 360;
export const SHIP_PATH = 10;
export const SHIP_WAY = 256;
export const SHIP_DIRS = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
];
export const SHIP_OUT = [5, -1, -5, 1];
export const SHIP_SIDE = [1, 5, -1, -5];
export const SHIP_PIER_WALK = 9;
export const SHIP_STOP = 6;
export const SHIP_TURN = 6;
export const SHIP_STAY = [6, 12];
export const SHIP_READY = 2;
export const SHIP_MAKERS = [1020, 1021, 1022, 1023];
export const MILITARY_BASE = 11002;

// Boats on lakes, rivers and the sea (boats.js; STRTSIM.DLL's boat manager, 0x10005bf9, ticked at
// 0x10006288; docs/systems/STREET-LIFE-NOTES.md).  It looks at the points of a lattice BOAT_GRID
// tiles apart, from BOAT_GRID / 2 in (0x10005862): a point is open water where, along its row and
// along its column, at least BOAT_OPEN tiles each way are water (up to 8 one way and 7 the other,
// next to it one after another) and the two add up to BOAT_ROOM.  Every 2 to 6 seconds
// (BOAT_EVERY) it sends a boat out, while there are fewer than BOATS_MOST, at the first such
// point with a marina (kind 14430) within BOAT_MARINA tiles and no boat in its lattice square
// (0x10005b67, 0x10005e08, 0x10005e5b); that point goes to the end of the list.  On salt water the
// boat is one of VCLPROD.IXF's BOAT_MAKERS[0] (sail boat, tug boat, tuna boat), on fresh one of
// BOAT_MAKERS[1] (the Brady Wagon), by the pollution layer's salt bit (SIMECO.DLL 0x10008d90).
export const BOAT_GRID = 16;
export const BOAT_OPEN = 4;
export const BOAT_ROOM = 16;
export const BOAT_EVERY = [2, 6];
export const BOATS_MOST = 20;
export const BOAT_MARINA = 30;
export const BOAT_MAKERS = [1024, 1025];

// How a boat sails (0x10004cef, 0x10004db0, 0x100051ca): it sets out on one of 32 headings, drawn
// at random and turned on until the water one and two tiles ahead is open; it sails a stretch of
// 1 to 32 tiles (BOAT_LEG) at between half its own speed (BOAT_SLOW, 0x1002a8f8) and all of it,
// looking ahead at every tile; at the end of a stretch, or where the water ahead closes, it turns
// by up to BOAT_TURN headings either way, trying them from one drawn at random; where none is open
// it is taken off.
export const BOAT_LEG = [1, 32];
export const BOAT_SLOW = 0.5;
export const BOAT_TURN = 4;
export const BOAT_HEADINGS = 32;

// What stands in the water for a ship or a boat to go round (the port's own, beyond the game).  In
// the game a boat and a ship take every tile of water as open but the blocked ones, the pier bases
// and the marinas (STRTSIM.DLL 0x10005291 asks the DirtBag's IsCellBlocked, SIMDIRT.DLL
// 0x1000e4c0; the ship's way is the sea map's, which looks at nothing built), so they pass straight
// through bridge towers, pylons and piers.  With `steerRound` on (motion.js) they keep off every
// tile with a building on it (the piers, the pier bases, a marina) and every tile of a network
// whose piece stands in the water, and pass under the rest of a bridge or a power line as in the
// game.  STANDING_PIECES are those pieces: the ones whose picture reaches the water inside their
// own tile in some view (checks/checkports.mjs measures them all again from the game's pictures):
// the plain bridge's piers (0x57, 0x2c01), the Brooklyn towers (0x53, 0x2c0b), the Golden Gate
// towers (0x2c24, 0x3eb1), the feet of the Harbour arch (0x4689, 0x468a, 0x4693, 0x4694), the
// railroad bridge's piers (0x5a, 0x5b), the highway bridge's pillars (0x3eaa, 0x3eab, 0x3eae,
// 0x3eaf, 0x3eb6, 0x3eb7) and the pylons of a power line over water (0x3ebd, 0x3ebe); and, on
// land where no boat goes, the Golden Gate's ramps (0x3ec3, 0x3ec6) and the highway interchange's
// pieces that share the highway bridge's family (0x3b07 to 0x3b0a).
export const STANDING_PIECES = new Set([
  0x57, 0x2c01, 0x53, 0x2c0b, 0x2c24, 0x3eb1, 0x4689, 0x468a, 0x4693, 0x4694, 0x5a, 0x5b, 0x3eaa,
  0x3eab, 0x3eae, 0x3eaf, 0x3eb6, 0x3eb7, 0x3ebd, 0x3ebe, 0x3ec3, 0x3ec6, 0x3b07, 0x3b08, 0x3b09,
  0x3b0a,
]);

// The wakes the game draws behind ships and boats (vehicles 97, large, and 98, small: five drawings
// of a vehicle's 144 each), by the length of the vehicle (VATTRIB, 256 to a tile; STRTSIM.DLL
// 0x1000f2fe for ships, 0x1000539f for boats): none under WAKE_NONE, the small one under
// WAKE_LARGE, the large one from there.  So the tanker (162), the battleship (126) and the sail,
// tug and tuna boats get none; the garbage barge (299) and the long boats (227, 328) the small one;
// no vehicle is long enough for the large.  The pace of the drawings is an estimate.
export const WAKES = [97, 98];
export const WAKE_NONE = 180;
export const WAKE_LARGE = 680;
export const wakeOf = (length) =>
  length < WAKE_NONE ? 0 : length < WAKE_LARGE ? WAKES[1] : WAKES[0];
export const WAKE_FRAMES = 5;
export const WAKE_STEP = 0.2;

// ----- tornadoes and whirlpools (disasters/tornado.js, disasters/whirlpool.js) -----
// The tornado's pictures are in EffectSprites.dat, each a strip of eight drawings at five zooms
// (the number + zoom), with the strip TWIST_MASK further on that says how solid each pixel is
// (SIMSPR.DLL 0x10030970 loads them): the funnel touching down (and, backwards, rising), and two
// funnels it turns between.  Where a funnel's round of drawings ends the game draws the next
// round from the second with a chance of 3 in 10 (rand(10) > 6, SIMSPR.DLL 0x10030119).
export const TWIST_DOWN = 0xfffe5000;

export const TWIST = [0xfffe5200, 0xfffe5400];

export const TWIST_MASK = 0x100;

export const TWIST_FRAMES = 8;

export const TWIST_SECOND = 0.3;

// The spray at its foot: dirt over land, water over water (SIMSPR.DLL 0x10030da8 to 0x10030ecc),
// eleven drawings, masks as above.
export const TWIST_DIRT = 0xfffe5600;

export const TWIST_WATER = 0xfffe5800;

export const TWIST_SPRAY_FRAMES = 11;

// The whirlpool's pictures are in disaster_WHIRLPOOL.dat, strips of eleven drawings at five zooms
// (the number + zoom), each with its own mask strip: the swirl opening (and, backwards, closing),
// and the swirl turning.  The splash where it swallows a building is ten drawings.
export const WHIRL_OPEN = [0x48590000, 0x48591005];

export const WHIRL_TURN = [0x4859200a, 0x4859300f];

export const WHIRL_FRAMES = 11;

export const WHIRL_SPLASH = [0x48640000, 0x48640005];

// Ships and boats caught by a whirlpool (whirled.js; SIMSPR.DLL), in 256ths of a tile and the
// game's milliseconds and microseconds.  Its square reaches WHIRL_CATCH each way from the middle
// (the swirl's figure from SIMDSTR.DLL 0x1001d2e0: SimTune.INI 0x24860917, 2400).  Out beyond
// WHIRL_FAR a craft is drawn straight in at WHIRL_IN_FAR a millisecond (0x10072a08); nearer, in at
// WHIRL_IN a millisecond (0x10072a04, at least 2.5 a frame of the game: here a frame is taken as a
// thirtieth of a second, an estimate) and round at a pace between the swirl's own (WHIRL_SPIN
// radians a microsecond: SimTune.INI 0x24860916, 1000, times 1e-8, 0x10035f83) and WHIRL_SLOW,
// by how near it is (no less than WHIRL_SLOWEST of the way, 0x10066a08); inside WHIRL_MIDDLE it
// goes round at the swirl's pace and fades, WHIRL_FADE of 255 a millisecond (0x100718a4), and is
// sucked under when none is left.
export const WHIRL_UNIT = 256;
export const WHIRL_CATCH = 2400;
export const WHIRL_FAR = 800;
export const WHIRL_MIDDLE = 80;
export const WHIRL_IN = 0.06;
export const WHIRL_IN_FAR = 0.12;
export const WHIRL_FLOOR_RATE = 2.5 * 30;
export const WHIRL_SPIN = 1000 * 1e-8;
export const WHIRL_SLOW = 4e-7;
export const WHIRL_SLOWEST = 0.05;
export const WHIRL_FADE = 0.0853;

export const SPLASH_FRAMES = 10;

// A swarm of locusts (disasters/locusts.js): a strip of six drawings at five zooms in EffectSprites
// (the number + zoom), with its mask strip SWARM_MASK further on (SIMSPR.DLL loads 0x3fac0000).
// How fast the drawings run was not read: here a funnel's pace (STORM_STEP), an estimate.
export const SWARM = 0x3fac0000;

export const SWARM_MASK = 5;

export const SWARM_FRAMES = 6;

// How high a swarm of locusts flies over the ground, in steps of land: the game keeps it 0x1e00 up,
// read as 30 steps as the helicopter's 0x1400 is read as 20 (an estimate).
export const SWARM_LIFT = 30;

// A swarm's shadow on the ground under it: EffectSprites 0x3fcb0000 + zoom, a dark smudge with its
// own alpha (SIMSPR.DLL 0x1003a397 gives the swarm a second sprite of it).
export const SWARM_SHADOW = 0x3fcb0000;

// The single locusts that fly up across the screen as a plague comes (SIMSPR.DLL 0x10039eed): the
// first is EffectSprites 0x3fb10000, each of the others one of 0x3fb10001 to 4 at random, with
// their masks 5 further on.  As many as the zoom says: 3 at the game's zooms 1 to 3, 8 at 4 and
// 10 to 19 at 5.  Each starts under the bottom edge of the view at a place drawn at random and
// flies up and out of the top at 0.2 to 0.4 of a pixel a millisecond, leaning by the angle its
// drawing has (30, 60, 20, -20 and -60 degrees), in front of everything.  Sound 254 plays once.
export const LOCUST = 0x3fb10000;
export const LOCUST_MASK = 5;
export const LOCUST_LEAN = [30, 60, 20, -20, -60];
export const LOCUST_SPEED = [0.2, 0.4];
export const FLYBY_SOUND = 254;

// A crop duster's spray (SIMSPR.DLL 0x100279d2): EffectSprites 0x3fb90000 + zoom, ten drawings
// with their mask 5 further on, an aqua puff that turns green, swells and breaks into drops.
// Longplay 3 shows a puff gone 1.5 to 2 seconds after it is let go, so here a drawing a fifth of
// a second.
export const CROP_SPRAY = 0x3fb90000;
export const CROP_SPRAY_MASK = 5;
export const CROP_SPRAY_FRAMES = 10;
export const CROP_SPRAY_STEP = 0.2;
// The crop duster's own picture: the street sim's Prop Plane (VATTRIB type 77, occupant 11503), a
// small monoplane with dark red wings as longplay 3 shows the dusters (which plane the game flies
// was not read).
export const DUSTER_PLANE = 11503;

// A toxic cloud (disasters/toxic.js; SIMSPR.DLL 0x1001f374 builds it): EffectSprites 0xfffc1400 +
// zoom, a strip of five drawings, with its mask strip TOXIC_MASK further on (0x1001f725), and its
// shadow on the ground, 0xfffc1600 + zoom.  Its rain is 0x48590005 + zoom (0x1002061b), drawn
// below it to the ground.  Under the rain the ground is speckled white: three strips of four
// drawings at 0x48580000 + zoom (coming, going on, going), each with its mask strip
// (the table at 0x10071820).  How fast the drawings run was not read: a tornado's pace, an
// estimate.
export const TOXIC_CLOUD = 0xfffc1400;

export const TOXIC_MASK = 0x100;

export const TOXIC_SHADOW = 0xfffc1600;

export const TOXIC_FRAMES = 5;

export const TOXIC_RAIN = 0x48590005;

export const SPECKS = [
  [0x48580000, 0x48581005],
  [0x4858200a, 0x4858300f],
  [0x48584014, 0x48585019],
];

export const SPECK_FRAMES = 4;

// A UFO's saucer (disasters/ufo.js; SIMSPR.DLL pushes its pictures at 0x1003429c to 0x10033811):
// EffectSprites 0xfffe1040 + zoom, a strip of five drawings with its lights going round, keyed on
// colour 0; its shadow 0xfffe1050 + zoom (light left in fifteenths, as a swarm's); the beam it
// lets down, 0xfffe1070 + zoom, five drawings with only how solid each pixel is (0 to 31), hanging
// from the saucer.  The file gives the beam no colour: longplay 3 shows it green (the colour here
// an estimate).  Smoke where a bomb lands or a saucer blows up: one of four strips of sixteen
// drawings at 0xfffe1000, 1005, 100a and 100f + zoom, each with its mask 0x20 further on.  How
// fast the drawings run was not read: a tornado's pace for the saucer and the beam, the smoke
// over the blast's time (estimates).
export const UFO_SAUCER = 0xfffe1040;
export const UFO_SHADOW = 0xfffe1050;
export const UFO_BEAM = 0xfffe1070;
export const UFO_FRAMES = 5;
export const UFO_BEAM_COLOUR = 0x50f070;
export const UFO_SMOKE = [0xfffe1000, 0xfffe1005, 0xfffe100a, 0xfffe100f];
export const UFO_SMOKE_MASK = 0x20;
export const UFO_SMOKE_FRAMES = 16;

// Space junk (disasters/junk.js; SIMSPR.DLL draws it): a falling piece, EffectSprites 0xfffd0080 +
// zoom, eight drawings keyed on colour 0, and a bigger one at 0xfffd0085 + zoom, each with its
// shadow 0x100 further on (0x10025b37); the flash where it lands, the game's explosion of kind 8,
// 0x3fb70000 + zoom, thirteen drawings with their mask 0x14 further on (0x10026567); the splash
// where it lands in water, 0xfffe0000 + zoom, eight drawings with their mask 0x100 further on
// (0x10024f21); and the scorch mark a big hit leaves, one of four sizes, 0x3fc80000, 0x3fc90000,
// 0x3fca0000 and 0x3fc50000 + zoom (0x10038197).  How fast the drawings run was not read: a
// tornado's pace (an estimate).
export const JUNK_PIECES = [0xfffd0080, 0xfffd0085];
export const JUNK_PIECE_SHADOW = 0x100;
export const JUNK_PIECE_FRAMES = 8;
export const JUNK_FLASH = 0x3fb70000;
export const JUNK_FLASH_MASK = 0x14;
export const JUNK_FLASH_FRAMES = 13;
export const JUNK_SPLASH = 0xfffe0000;
export const JUNK_SPLASH_MASK = 0x100;
export const JUNK_SPLASH_FRAMES = 8;
export const JUNK_SCORCHES = [0x3fc80000, 0x3fc90000, 0x3fca0000, 0x3fc50000];

// How long each drawing of a tornado or a whirlpool shows, in seconds: the funnel's clock in
// SIMSPR.DLL waits 100,000 microseconds (0x1003140e); the whirlpool is taken to run at the same.
export const STORM_STEP = 0.1;

// ----- a power plant blowing up (sim/utilities/radiation.js) -----
// The explosion's pictures are in EffectSprites.dat, strips at five zooms in four sizes (number +
// 5 x size + zoom) with a mask strip BLAST_MASK further on.  SIMUTIL.DLL asks for size 3, the
// largest, thirteen drawings (SIMSPR.DLL 0x100264a4 and 0x10026f48).  Each drawing shows until
// the time in BLAST_ENDS, in seconds from the start (the table the effect's constructor writes,
// 0x10026279, in microseconds; read at 0x100268ee).
export const BLAST = 0xfffd1000;

export const BLAST_MASK = 0x200;

export const BLAST_SIZE = 3;

export const BLAST_ENDS = [0.02048, 0.1, 0.15, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3.0];

// The pieces a blast throws (motion/blast-pieces.js; SIMSPR.DLL 0x10025424): EffectSprites
// 0xfffd0000 + 5 x kind + zoom, a strip of eight drawings keyed on colour 0, its shadow 0x100
// further on (0x10025c97, 0x10025b4e).  An explosion's are of kinds 0 to 7, a mushroom cloud's 0
// to 3.  How many: the explosion throws half the game's detail level, the cloud twice it (a level
// the game takes from the machine, `GraphicQuality0to100`, not read through: BLAST_DETAIL is an
// estimate), and only while the animation level allows (1 or more for an explosion, 2 for the
// cloud: taken as Other Animations on).  They fly by these (0x10025dad): a fall of 0.0003 units
// a millisecond each millisecond, height counted 8.94 times as fast as distance along the ground
// (0x1002121a); on the ground a quarter of the speed along it kept and four tenths of the fall
// turned upward; still under 0.02, then gone 20 s later; each drawing shown 32.5 to 195 ms
// (0x10025a36), half as long again after each bounce.  When after the blast's start.
export const BLAST_PIECE = 0xfffd0000;
export const BLAST_PIECE_SHADOW = 0x100;
export const BLAST_PIECE_FRAMES = 8;
export const BLAST_DETAIL = 6;
export const BLAST_PIECE_COUNT = Math.floor(BLAST_DETAIL / 2);
export const MELTDOWN_PIECE_COUNT = BLAST_DETAIL * 2;
export const BLAST_PIECE_KINDS = 8;
export const MELTDOWN_PIECE_KINDS = 4;
export const PIECE_GRAVITY = 0.0003;
export const PIECE_RISE = 8.94;
export const PIECE_BOUNCE = [0.25, -0.4];
export const PIECE_STILL = 0.02;
export const PIECE_REST_MS = 20000;
export const BLAST_PIECE_FRAME_MS = [32.5, 195];
// A piece that falls into what stands on its tile (a building, a tree, a piece of road or rail: its
// top is the ground there and the height of it, 0x10025f7b) stops moving along the ground and
// falls on through it at a fifth of its speed (0x10064b70), once.  A piece has a shadow only while
// the detail level is 3 or more and fewer than 20 pieces a level over 3 are about, itself counted
// (0x10025996).
export const PIECE_ROOF_FALL = 0.2;
export const PIECE_SHADOWS = BLAST_DETAIL >= 3 ? 20 * (BLAST_DETAIL - 3) : 0;
export const BLAST_PIECES_AT = 0.2;
export const MELTDOWN_PIECES_AT = 0.4;

// A nuclear plant's mushroom cloud: separate pictures, number + 32 x zoom + drawing, each with its
// mask MUSHROOM_MASK further on (SIMSPR.DLL 0x10029d24); nine drawings 0.2 s apart (0x10029514
// writes 200,000 microseconds, 0x10029a5a waits it).  The game's tenth step has a mask and no
// picture: the cloud is gone.
export const MUSHROOM = 0xfffd2000;

export const MUSHROOM_MASK = 0x100;

export const MUSHROOM_FRAMES = 9;

export const MUSHROOM_STEP = 0.2;

// ----- helicopters (craft.js) -----
// The game's helicopters (STRTSIM.DLL): AIRTRMGR.IXF record 2 gives at most 5, all of vehicle 76.
// How many may fly (0x100150fc): one from 3,000 people, two from 20,000, and one more for each
// 30,000 after that, never more than the record's 5.  None before 1936 (0x100074e4).  The manager
// tries for a new one every 1 to 3 seconds (0x100076f2).  A helicopter comes in just inside one
// of the map's four edges, picked at random, and flies to a point at least 10 tiles inside the
// map (0x100072dc).  Each time it gets where it was going (0x100073a4) it leaves, one time in
// five, for the edge it is heading to (0x10007283); otherwise it flies to a point at least 4
// tiles inside the map (0x1000722a) or, as often, circles round a point 2 to 8 tiles off towards
// the middle of the map for half a turn to three turns (0x10007174).
export const HELI_MAKER = 2;
export const HELI_YEAR = 1936;
export const HELI_POP = [3000, 20000];
export const HELI_POP_STEP = 30000;
export const HELI_TRY = [1, 3];
export const HELI_FIRST_IN = 10;
export const HELI_IN = 4;
export const HELI_ROUND = [2, 8];
export const HELI_TURNS = [0.5, 3];
export const HELI_LEAVE = 5;

// How a helicopter flies, all estimates: its height above the ground in steps of land (the game
// passes 0x1400 to its flight routine, here read as 20 steps), how fast it climbs or comes down
// to keep that height (steps a second), how near a point counts as there (tiles), and how long
// each of its four drawings of the rotor is shown (seconds; the table has 4 sets of 144).
export const HELI_ALT = 20;
export const HELI_CLIMB = 4;
export const HELI_NEAR = 0.3;
export const HELI_FRAMES = 4;
export const HELI_STEP = 0.06;

// ----- the sky: clouds, rain, lightning and birds (motion/sky.js; docs/systems/WEATHER-NOTES.md)
// ----- The clouds (SIMSPR.DLL 0x1002ace5): eight kinds, each a picture at EffectSprites 0xfffc1000
// + kind x 5 + zoom with its soft mask 0x100 further on (0x10029db1, 0x10029de9), and its shadow, a
// flattened soft mask of the same shape, 0x200 further on.  Pictures only for the two furthest
// zooms, which is where the sky shows (the zoom's bit of the two groups, 0x1002b412).
export const CLOUD = 0xfffc1000;

export const CLOUD_MASK = 0x100;

export const CLOUD_SHADOW = 0x200;

export const CLOUD_KINDS = 8;

export const SKY_ZOOM_MOST = 1;

// How many clouds: min(25, (10 - (3 - density)) x width x height >> 30) with the map in world
// units (256 a tile) and the density the view sets, 0 (0x1002ac9c, 0x1002a738).
export const CLOUDS_MOST = 25;

export const CLOUD_DENSITY = 0;

// The wind (0x1002adce): one way, -x, at 0.04 world units a millisecond, each cloud between 0.9
// and 1.1 times that; here in tiles a second.  A cloud moves in jumps: it stands for 128,000 /
// its speed microseconds (about 3.2 seconds) and then moves on by the time since its last jump.
export const WIND = [-1, 0];

export const WIND_SPEED = (0.04 * 1000) / 256;

export const WIND_SPREAD = [0.9, 1.1];

export const CLOUD_JUMP = 0.128 / 0.04;

// How high the clouds fly: 0xa000 world units (160 steps of land) over the highest ground of the
// map (GetHighestTerrainAltitude, 0x1002ad17), each up to 1,280 units (5 steps) up or down.  The
// film agrees: longplay 1, part 4, 11:28, shadows about 155 steps below their clouds at the
// second zoom.  A new cloud comes at least a tile in from the edges; one that has gone off the
// map comes back at the edge the wind blows from (0x1002c833, 0x1002c7cb).
export const CLOUD_LIFT = 160;

export const CLOUD_LIFT_SPREAD = 5;

export const CLOUD_EDGE = 1;

// The rain (0x1002a03d, 0x1002c5b0): EffectSprites 0xfffc1800 + zoom, a strip of ten drawings
// with its soft mask strip 0x100 further on, one drawing a second (+0xd0, 1,000,000).  It hangs
// from a point 10,240 units (40 steps) over its cloud's foot (0x1002c599), under one cloud at a
// time: for 60 to 90 seconds (0x1002c0c4), then under another; after 30 seconds under one, a
// chance of 21 in 10,000 each frame that it moves to another (0x1002bd23).  The game's frame
// rate was not read: here a frame is a thirtieth of a second (an estimate).
export const RAIN = 0xfffc1800;

export const RAIN_MASK = 0x100;

export const RAIN_FRAMES = 10;

export const RAIN_STEP = 1;

export const RAIN_OVER = 40;

export const RAIN_STAY = [30, 60];

export const RAIN_STAY_MORE = 30;

export const RAIN_SETTLE = 30;

export const RAIN_HOP = 21 / 10000;

export const SKY_FRAME = 1 / 30;

// Lightning (0x1002bed8): with the rain falling and the weather's lightning on, a bolt 5 to 60
// seconds after the last (0x1002c0ed), for 0.15 seconds (+0xcc up to 150,000), with thunder
// (one-shot sound 170).  It is EffectSprites 0xfffe1580 + zoom, a soft mask of light (15 is
// nothing, 30 the brightest) at the two furthest zooms (0x1002a518), at the rain's point moved
// 10 to 768 units along x and along z, towards the viewer by the view's turn (0x1002c433).  One
// bolt in fifty may set fire to what it strikes (0x1002bf46).
export const BOLT_LIGHT = 0xfffe1580;

export const LIGHTNING_WAIT = [5, 60];

export const LIGHTNING_FLASH = 0.15;

export const LIGHTNING_SHIFT = [10 / 256, 768 / 256];

export const LIGHTNING_FIRE = 50;

// "The Birds" (0x1002c199): a flock of kind 3 to 5 is EffectSprites 0xfffe1300 + kind x 5 + zoom,
// a strip of four drawings, a drawing every 0.1 seconds (0x10027f8d), at every zoom.  It sets out
// from a quarter of the way along one of two edges, 4 units in, and flies at 0.12 to 0.2 units a
// millisecond (here tiles a second) at 8,000 units (31.25 steps) over the ground where it sets out,
// or the highest ground if that is higher.  One comes when a timer runs out: 100 to 200 seconds,
// longer on a map of more than 4,096 tiles (0x1002c10f).
export const FLOCK = 0xfffe1300;

export const FLOCK_KINDS = [3, 5];

export const FLOCK_FRAMES = 4;

export const FLOCK_STEP = 0.1;

export const FLOCK_SPEED = [(0.12 * 1000) / 256, (0.2 * 1000) / 256];

export const FLOCK_HEADING = [0.4, 0.6];

export const FLOCK_IN = 4 / 256;

export const FLOCK_LIFT = 8000 / 256;

export const FLOCK_WAIT = [100, 200];
