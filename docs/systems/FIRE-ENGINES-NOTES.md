# Fire engines, firemen and fire crews

What the game does with its fire engines (occupant 11413) and firemen (12029), what the city view does, and which
parts are read from the game's files and code and which are **estimates**.

The short version: **the game does not send fire engines or firemen to a fire, and shows no firefighting at all.**
Nothing in its street code knows where a fire is except to frighten the people. What it does instead, read from
`STRTSIM.DLL`, is this: when an emergency is declared **everybody in the streets starts to run**, and **fifteen
seconds later the ordinary traffic is cleared away and replaced by fire engines, ambulances and police cars**, a
fifth as many, which drive about as any car does until the emergency is over. In ordinary times a fire station sends
out fire engines and firemen as every building sends out its own vehicles and people. The port does all of that, and
goes beyond the game in one way: **the emergency vehicles drive to the fires and wait there, a station's engine goes
to a fire in its cover, and every fire unit has firemen who play water on the fire** ("Fire crews", below). The crews
show the game's fire rules at work and change none of them.

## From the game's files

- **The fire station** (building 211, family 13002) names vehicle producer 10 in property `0x6c` of its line in the
  building table and people producer 30 in `0x6b`. No other building names either. The check reads this.
- **`VCLPROD.IXF`, producer 10:** one vehicle, type 43, at a rate of 0.5. **`VATTRIB.IXF`, type 43:** the Fire
  Engine, occupant 11413 (144 pictures as every road vehicle: 48 at each of three zooms), script 2001 as every road
  vehicle, 83/256 of a tile long, sounds 0, 113, 113. Its byte 4, the "emergency" mark, is set; it is set on three
  vehicles in all: 28 the Police Car (11401), 41 the Ambulance (11407) and 43.
- **`PPLPROD.IXF`, producer 30:** one person, type 9. **`PATTRIB.IXF`, type 9:** "Fireman Walking", occupant 12029,
  script 1 (the ordinary walk), one animation of 12 drawings.
- **`SC3StrtSimLayer.ini`** in `SYS.PAK` has two sections, `[EmergencyVehiclesForLowMemoryMachines]` and
  `[EmergencyVehiclesForHighMemoryMachines]`, with the same three lines: `Fire pumper animated=43`, `Hospital
  Ambulance=41`, `Police Car=28`. The port reads its emergency vehicles from that file.
- The police station (210) names vehicle producer 12 (the police car) and the hospital (209) producer 11 (the
  ambulance and one other vehicle).
- The files hold four things for fire fighting and no more: the Fire Dispatch post (occupant 13004, the post a unit
  stands as), the Fire Engine, the Fire Station and "Fireman Walking". There is no picture of a hose, a jet of water
  or a fireman at work.

## From the game's code (`STRTSIM.DLL`, image base 0x10000000)

- **The emergency reaches the street code as two messages.** Its message handler (0x10012f88) takes message
  0x03417e94 with a 1 as the start (0x10011db5): `SIMDSTR.DLL` sends it where it raises the emergency (0x100076ed,
  inside the routine at 0x100076a2). Message 0x23417ec0, sent where `SIMDSTR.DLL` ends the emergency (0x10008399), is
  the end (0x10013023). In between the street code is in state 1 and then 2 (a field at +0x24 of its main object).
- **State 1, at once: danger everywhere.** The start routine fills a map of 70 by 70 tiles round the view with the
  number 150 (0x10011dd8). That map is the people's "danger". A disaster may add its own rings of danger to it
  (0x10012961 to 0x10012a8c), on top of the 150.
- **The people run.** Each person's update (0x1000c460) reads the map at its tile: at 40 or more it starts to flee
  (0x1000b827). Fleeing is a step put on top of the person's script: a walk at **80,000 +- 8,000** (the walker's is
  12,500 +- 5,000; 115,200 is a tile a second, so 0.69 of a tile a second), with **animation 11 if the person has
  one, else animation 2, else the first animation it has**. The step ends when the danger at its tile is under 10
  (0x1000b90e, 0x1000b961), and the script goes on. A person whose tile is outside the view is, as the call at
  0x1000b84e reads, taken away. At each choice of way a fleeing person prefers the ways with less danger (0x1000bd50:
  none, up to 20, more); with 150 on every tile of the view that only prefers ways that leave the view.
- **Fifteen seconds.** The street code's update (0x10012e46) adds the time that passed to a counter while the state
  is 1 and, at **15,000,000** (its times are microseconds), sets state 2 and runs the vehicles' update (0x10015415).
- **State 2: emergency vehicles.** That update tells the producer of vehicles it is an emergency (0x1001f3ab, which
  sets a mark at +0x20). From then on, whenever any producer is to choose a vehicle (0x1001ed36), the mark sends the
  choice to 0x10013124 instead of the producer's own list: **one of the emergency list's vehicles, each as likely as
  another**. The same routine works out how many vehicles there may be (0x1001f556: 0.008 of a sum it asks for over
  the view, read as its traffic, and 200 at the most) and, in an emergency, **multiplies it by 0.2**. Each update
  makes **a tenth of what is short**, one at the least (0x1001f44a).
- **The streets are cleared** (a reading). On entering state 2 the vehicles' update makes one more call (0x100154c7
  to 0x100154d0) with the first of three sibling objects; the other two are used, in the same call, to take away the
  people and the vehicles on tiles that have left the view. This one is taken to take away every vehicle in view. It
  was not followed into the other program file; without it the old cars would simply not be replaced as they go.
- **People in state 2.** The update that puts people on tiles newly in view (0x10015164) returns at once in state 2.
- **The end.** State 0, the producer's mark is cleared, and both updates run. The danger map is only wiped when the
  view next moves (0x10013a18, reached through the test at 0x10013563), so in the game the people in view go on
  running until the player scrolls.
- **The "emergency" mark of a vehicle** (`VATTRIB` byte 4, kept at +0x14, read by 0x1001ae20) is used as a number, 0
  or 1, in the arithmetic by which vehicles give way to one another (0x1001a9c0, 0x1001c568, 0x1001c6dd, 0x1001c8af).
  It does not choose a destination and it is not what makes a vehicle an emergency vehicle in state 2: the settings
  file's list is. Not followed further.
- **Nothing sends a vehicle or a fireman to a fire.** Road vehicles all run script 2001; the danger map is read only
  in the people's code; `SIMDSTR.DLL`'s fire code makes no vehicle and no person.
- **The fire's own code** (`SIMDSTR.DLL`, the fire step at 0x1000677c) asks for effect 2, 3 or 4 for the three sizes
  of a fire and 0 for none. It asks for nothing else: no effect for a unit, a station or water.
- **The effects program** (`SIMSPR.DLL`, image base 0x10000000) has two water-coloured pictures, and neither is tied
  to fire fighting:
  - the routine at 0x10030970 uses pictures fffe5000, fffe5600 (a brown burst) and fffe5800 (a blue burst) together;
    it is the falling object of another disaster;
  - picture fffe0000 with its mask fffe0100, a pale blue puff of eight pictures at each of five zooms, is the picture
    the general effect starts with (its constructor at 0x10024f0b, called from 0x10026075, 0x10028d58, 0x10037b34 and
    0x1004cbad). **Where the game shows it was not found.**
- **The fire rules** (`docs/systems/FIRE-NOTES.md`): a fire shrinks under the fire protection of its tile; a unit
  adds 225 within four tiles of its post; at most about twenty fires spread at a time. A fire that has got beyond
  four tiles of every unit and outside every station's cover burns on, so units have to stand where the fire is
  going. In a test city two units sent to a spreading fire had the fires within four tiles of their posts down to the
  small pale flame within about sixteen seconds, while the fire went on past their reach.

## From the video and the manual

- **The longplay** shows fire engines only as the red engines parked in the fire station's picture (part 12, 14:26).
  Its one fire (part 22, 5:29 to 6:16) is watched with the game paused by the player, and a frame at 5:56 shows a few
  ordinary cars standing in the streets and no emergency vehicle. That neither confirms nor contradicts the code: the
  street code's fifteen seconds may not have passed before the pause.
- **The manual** (pp. 56 to 59) says of the warning siren that "Sims leave the streets". Nothing about vehicles.

## What the city view does (the game's rule)

- **In ordinary times** every fire station that has power keeps fire engines out: they drive a round from the station
  into the town or back to it, as the garbage trucks do from theirs. Now and then a fireman walks out of a station.
  Near a police station some street cars are police cars, near a hospital ambulances (`STREET-CARS-NOTES.md`).
- **When a fire breaks out** (the red line, the grey speed buttons) everybody on the pavements runs, about six times
  as fast as they walk. Whoever stood doing something stops doing it and runs.
- **Fifteen seconds on**, if the fire still burns, every car, bus and truck fades from the streets and what comes out
  is fire engines, ambulances and police cars only, in equal numbers. Trains run on.
- **When the last fire is out** (or the game lets the clock go after its eight minutes) the people walk again and go
  on with what they were doing, the ordinary cars come back, and the emergency vehicles drive to where they were
  going and are gone.
- The same holds for a fire started from the disaster menu, for one that starts by itself, for a heeded warning siren
  (`game/frame/emergency.js`) and for any disaster that sets `sim.alarm`.

## Fire crews (beyond the game)

- **A fire unit has a crew.** The moment a unit is sent, two firemen stand at its post (the unit's protection also
  starts at once). They walk to what burns within the unit's four tiles and play water on it: a jet of drops from the
  fireman to the fire and a burst of spray where it lands. When that fire is out they walk to the next within reach,
  and with none they stand at the post. A fire engine drives from the nearest fire station that is at work and stops
  in the road by the post; without a station at work it is simply there.
- **A fire station answers by itself.** A station with money and power whose cover holds a fire sends its engine to
  the road by the nearest such fire. It stops, two firemen get out and fight what burns within four tiles of the
  engine, and when nothing burns there any more they drive on to the next fire in the cover. While it is out, the
  station's engine does not drive its ordinary round.
- **The emergency vehicles go to the fires.** Fifteen seconds into the emergency the cars still give way to fire
  engines, ambulances and police cars (the game's rule), but these drive to the fires and wait in the road by them
  instead of driving about: up to two for each stretch of road with a fire by it, a dozen at the most and never more
  than the game's fifth of the cars. So the streets are far emptier in an emergency than the game's, which keeps a
  fifth of its traffic; more vehicles queue along one road and jam it. One that comes up behind another that already
  stands there stands where it is. When a fire is out they drive on to the next or away.
- **The page says what a unit reaches.** Sending a unit answers "Fire unit sent: its crew fights the N fires within 4
  tiles of it." or "Fire unit sent, but nothing burns within 4 tiles of it: it fights nothing there."
- **No rule is changed.** A fire goes out exactly as fast with the crews as without; `checks/checkcrews.mjs`
  burns the same fire with and without the streets and compares every step.

### The pictures

- **The firemen** are the game's "Fireman Walking" (people producer 30, the fire station's), drawn as every walker
  is, from zoom 3 up. (The game's files.)
- **The engine** is the game's Fire Engine. (The game's files.)
- **The spray** where the water lands is the game's pale blue puff fffe0000: the game's picture put to a use the game
  may not put it to. (**Estimate.**)
- **The jet** is drawn by the port, twenty pale drops on a rising line, because the game has no picture of one.

## Estimates

- **Where the engines drive in ordinary times.** The game puts a producer's vehicles on the road by its building and
  lets them drive on like any car. The port, as for the garbage trucks, has an engine drive a round between its
  station and the road by a home, shop or factory (`trucks.js`; `TRUCKS_A_RATE`, `MOST_TRUCKS`, `TRUCK_REACH`,
  `TRUCK_LEAST`): one engine out for each station, twelve at the most.
- **How often a fireman comes out.** A building that is no home, shop or factory and names people of its own has the
  weight 6, against 1 + units / 8 for a home, and with the simulation's trips in use that share of the people start
  at such doors (a school's children and a hospital's patients too).
- **The whole city, not the view.** The game's street code only keeps what is in view. The port changes the streets
  of the whole city, and nobody is taken away for running out of sight.
- **The people stop running when the emergency ends**, not when the view is next moved.
- **Buses, garbage trucks and the engines' own rounds stop** in state 2 and emergency vehicles drive the cars' trips.
  In the game every vehicle producer, the bus stop's and the landfill's too, makes emergency vehicles then; trains
  have a producer of another kind (`TRNPROD`), and whether the game stops them was not looked at.
- **A tick is a frame**, so "a tenth of what is short each update" fills the streets in a few seconds.
- **The fire's own rings of danger** are not built: with 150 everywhere they change nothing that can be seen.

The crews' figures, all the port's own (`motion/rules.js`):

| Name in `rules.js`                        | Value                   | What it is                                                                                                                                                          |
| ----------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CREW_MEN`                                | 2                       | firemen in a crew                                                                                                                                                   |
| `CREW_ROAD`                               | 6 tiles                 | how far from a fire or a post a road for the engine is looked for                                                                                                   |
| `CREW_STAND`, `CREW_APART`                | 0.7, 0.45 tiles         | how far from the wall a fireman stands, and two from each other                                                                                                     |
| `CREW_PACE`                               | the game's running pace | a fireman's pace (`FLEE_SPEED`, 0.69 of a tile a second)                                                                                                            |
| `RUSH`                                    | 3                       | how many times the pace of its lane a vehicle bound for a fire drives (a lane gives 0.56 of a tile a second, at which an engine would arrive when the fire is over) |
| `CREW_DRIVE`                              | 28 tiles                | the longest drive to a fire that is shown; a vehicle from further off starts that far out                                                                           |
| `RESCUE_A_FIRE`                           | 2                       | emergency vehicles that gather at a stretch of road with a fire by it                                                                                               |
| `RESCUE_MOST`                             | 12                      | the most emergency vehicles in the city (the game allows a fifth of its 200 for a view)                                                                             |
| `WATER_DROPS`, `WATER_TIME`, `WATER_RISE` | 20, 0.7 s, 0.3          | the jet: drops in the air, a drop's time on its way, how high it rises                                                                                              |
| `SPRAY_STEP`                              | 0.09 s                  | how long one picture of the spray stays                                                                                                                             |
| `CREW_LOOK`                               | 0.5 s                   | how often the crews look for what burns                                                                                                                             |

Other choices of the port's own:

- A crew's reach is the unit's reach, also for a station's crew (four tiles from its engine), though a station
  protects its whole cover by the rules. So in a wide fire a station's crew is seen at one part of it at a time.
- A vehicle bound for a fire is not held up by ordinary cars, and a crew's engine by nothing.
- An engine on its ordinary round is taken off the streets when an emergency starts, since the station's engine then
  goes to the fire.

## Not built

- **Giving way to emergency vehicles**, whatever the mark does at a crossing.
- Anything for the police cars and ambulances to do at a fire: they wait in the road.
- Advice on where to send a unit (the fire's edge), which is what the game's rules reward.

The sirens and the vehicles' other sounds are in `docs/sound/SOUND-NOTES.md`.

## Where it is in the code

- `src/motion/emergency.js`: the emergency vehicles (`rescuers`, `spawnRescuer`, which starts one on a way to a
  fire), the state (`followEmergency`: `alert`, `rescueOn`), how many to send (`rescueShort`), and the people
  (`flee`, `calm`).
- `src/motion/crews.js`: the ways over the lanes to a place (`laneLinks`, `fieldTo`, `routeBy`), the places the
  emergency vehicles head for (`readScenes`), the crews (`readCrews`, `driveCrew`, `followCrews`, `moveMan`).
- `src/motion/trucks.js`: the fire stations as a fleet (`fireFleets`, `fleetOf`, `sendsOut`); an engine carries
  `service` where a truck carries `truck`; no ordinary rounds for the engines while there is an alarm or a crew is
  out.
- `src/motion/cars.js`: `pick` gives an emergency vehicle in state 2; a vehicle that is to stop (`halt`,
  `parking`, `parked`), its pace, who blocks whom.
- `motion.js` (the tick), `streets.js` (`ownPeople`; nothing else is put on the streets in state 2), `walkers.js`
  (`fromOwn`; running people), `routes.js` (no buses in state 2).
- `src/motion/paint.js`, `pictures.js`: the firemen, the jet (`drop`) and the spray (`spray`).
- `src/motion/rules.js`: `FIRE_ENGINES`, `ALERT_*`, `FLEE_*` and the crews' numbers above.
  `src/ui/disasters.js`: what the page says when a unit is sent.
- Checked by `checks/checkengines.mjs` (five sections), `checks/checkcrews.mjs` (six sections),
  `tests/engines.mjs` (17 checks, four pictures) and `tests/crews.mjs` (four pictures). Both checks expect
  the emergency vehicles to number at most a fifth of the cars, a dozen, and two for each stretch of road with a fire
  by it.
