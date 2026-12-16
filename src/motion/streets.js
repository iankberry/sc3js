// The street network as cars and people see it: the lanes and pavements of every road piece, joined
// tile to tile into a graph, and which buildings stand by which road.
// docs/systems/STREET-LANES-NOTES.md describes how a traffic block sits on a tile.
import { BOLT_EVERY, BOLT_SKEW, HIGH, RAIL, SPEED_UNIT, hash } from './rules.js';
import { DIRS, TUNNEL_PIECE } from '../edit/tables.js';
import { RADIATION_BIT } from '../sim/utilities/radiation.js';
import { OCCUPIED, kindOfFam, kindOfZone } from '../sim/rules.js';

// Methods of Motion (see ./motion.js).
export const streetSurvey = {
  // ----- the game's map of a tile -----
  // A traffic block made ready to move on: for the lanes and for the pavements, the block's points,
  // each with the ways on from it (`ways`: along a path to another point of the tile) and the sides
  // it lets one off the tile by (`outs`, a bit a side).  A way knows its path, which end it starts
  // from, its length in tiles, the lane's speed in tiles a second, the direction it starts and ends
  // in, and how far above the block's own ground it runs at each point of the path (`ls`: 0 on a
  // road, level or sloped; 4 on a highway; 2 falling to 0 on a ramp).  A railway's lanes are in the
  // same list as a road's, told apart by their height: they are left out for cars and make a third
  // map, `rails`, for trains.  A subway piece's block has only the tube's lanes, in `cars`.
  graph(code) {
    let graph = this.graphs.get(code);
    if (graph !== undefined) {
      return graph;
    }
    const block = this.assets.blocks.get(code);
    graph = null;
    if (block) {
      const H = block.ground;
      const ground = (x, z) =>
        H[0] * (1 - x) * (1 - z) + H[1] * x * (1 - z) + H[2] * x * z + H[3] * (1 - x) * z;
      // `lanes` is 'cars' or 'rails' for the two maps made from the block's lanes, '' for pavements
      const net = (points, paths, lanes) => {
        const index = new Map();
        points.forEach((point, i) => index.set(point.id, i));
        const out = points.map((point) => ({
          x: point.x,
          z: point.z,
          lift: point.h - ground(point.x, point.z),
          ways: [],
          outs: 0,
        }));
        out.all = [];
        out.high = false;
        points.forEach((point, i) => {
          const from = out[i];
          const rail = Math.abs(from.lift - RAIL) < 0.02;
          const left = lanes === 'cars' ? rail : lanes === 'rails' ? !rail : false;
          for (const link of point.links) {
            // a heading between two sides (the pavement round a wide curve's corner) may leave by
            // either
            if (link.to === 255) {
              const d = (link.flag >> 3) & 3;
              from.outs |= 1 << d;
              if (link.flag & 4) {
                from.outs |= 1 << ((d + 1) & 3);
              }
              continue;
            }
            const path = paths.get(link.path);
            const to = index.get(link.to);
            if (!path || to === undefined || !(path.len > 0) || left) {
              continue;
            }
            const last = path.xs.length - 1;
            const reversed =
              Math.hypot(path.xs[0] - point.x, path.zs[0] - point.z) >
              Math.hypot(path.xs[last] - point.x, path.zs[last] - point.z);
            const lifts = new Float64Array(last + 1);
            for (let j = 0; j <= last; j++) {
              lifts[j] = path.hs[j] - ground(path.xs[j], path.zs[j]);
            }
            const dir = (a, b) => {
              let j = a;
              while (
                j !== b &&
                path.xs[j] === path.xs[j + (b > a ? 1 : -1)] &&
                path.zs[j] === path.zs[j + (b > a ? 1 : -1)]
              ) {
                j += b > a ? 1 : -1;
              }
              const q = j === b ? a : j + (b > a ? 1 : -1);
              const dx = path.xs[q] - path.xs[j];
              const dz = path.zs[q] - path.zs[j];
              const d = Math.hypot(dx, dz) || 1;
              return [dx / d, dz / d];
            };
            const startDir = reversed ? dir(last, 0) : dir(0, last);
            const endDir = reversed ? dir(0, last).map((v) => -v) : dir(last, 0).map((v) => -v);
            const w = {
              i: out.all.length,
              from: i,
              to,
              p: path,
              rev: reversed,
              len: path.len,
              v: lanes ? link.n / SPEED_UNIT : 0,
              ls: lifts,
              sx: startDir[0],
              sy: startDir[1],
              ex: endDir[0],
              ey: endDir[1],
              x0: path.xs[reversed ? last : 0],
              z0: path.zs[reversed ? last : 0],
              x1: path.xs[reversed ? 0 : last],
              z1: path.zs[reversed ? 0 : last],
            };
            from.ways.push(w);
            out.all.push(w);
            if (lifts.some((v) => v > HIGH)) {
              out.high = true;
            }
          }
        });
        return out;
      };
      graph = {
        cars: net(block.cars, this.assets.lanePaths, 'cars'),
        rails: net(block.cars, this.assets.lanePaths, 'rails'),
        people: net(block.people, this.assets.walkPaths, ''),
      };
    }
    this.graphs.set(code, graph);
    return graph;
  },

  // the point of a tile's lanes or pavements nearest (x, z), if it is within `tol` of it and (for a
  // car) has a way on: its number, or -1
  entry(net, x, z, tol, needsWay) {
    let best = tol;
    let at = -1;
    for (let i = 0; i < net.length; i++) {
      const point = net[i];
      if (needsWay && !point.ways.length) {
        continue;
      }
      const d = Math.hypot(point.x - x, point.z - z);
      if (d < best) {
        best = d;
        at = i;
      }
    }
    return at;
  },

  // ----- what the city offers: roads to move on, buildings that send things out, stacks, dark land
  // -----
  // Call after anything changes the city.
  survey() {
    const { city, editor, sim, N, assets } = this;
    const tileCount = N * N;
    this.placed = new WeakMap();
    editor.reindex();
    // Roads.  A tile's piece and quarter-turn name its traffic block.  Cars may be on any tile
    // whose block has lanes for them:
    // roads, the ramps, and highways (but not a railway's tiles); people on a road tile's
    // pavements; trains on a tile whose block has a railway's lanes.  Buildings send them out on
    // roads.
    const road = (this.road = new Uint8Array(tileCount));
    const carNet = (this.carNet = new Array(tileCount).fill(null));
    const walkNet = (this.walkNet = new Array(tileCount).fill(null));
    const railNet = (this.railNet = new Array(tileCount).fill(null));
    const pz = (this.pz = new Float32Array(tileCount));
    const deck = (this.deck = new Map());
    const ramp = (this.ramp = new Map());
    const mouths = (this.mouths = new Map());
    let roads = 0;
    const highways = (this.highways = []);
    this.opens = new Map();
    this.exits = new Map();
    // a number for the roads as they are, to tell when they have changed
    let stamp = 0;
    if (editor.ready) {
      for (const tile of city.nets[0]) {
        const k = tile.y * N + tile.x;
        const piece = editor.pieceAt(tile.x, tile.y);
        if (!piece || carNet[k] || walkNet[k] || railNet[k] || road[k]) {
          continue;
        }
        stamp = hash(stamp ^ k, (piece.id << 2) | (piece.pos >>> 30));
        const kinds = editor.kindsOf(piece.id);
        const isRoad = kinds.includes('road');
        const graph = this.graph(((piece.id << 8) | (piece.pos >>> 30)) >>> 0);
        pz[k] = piece.z;
        if (isRoad) {
          road[k] = 1;
          roads++;
        }
        if (!graph) {
          continue;
        }
        if (graph.cars.all.length && (isRoad || !kinds.includes('rail') || graph.cars.high)) {
          carNet[k] = graph.cars;
          if (!isRoad) {
            highways.push(k);
          }
        }
        if (isRoad && graph.people.all.length) {
          walkNet[k] = graph.people;
        }
        if (graph.rails.all.length && kinds.includes('rail')) {
          railNet[k] = graph.rails;
        }
        // A bridge's pieces are stored at the water's level, and the roadway in their pictures is
        // seven above it (the yellow line in all 46 road bridge pieces).  A ramp stands on a bank
        // that falls from five above the water to three, and its roadway rises from five to seven:
        // as far above the bank's top edge as the ground under it is below.
        const br = isRoad && editor.bridgePiece(piece.id);
        if (br) {
          if (br.ramp) {
            ramp.set(k, Math.max(...editor.corners(tile.x, tile.y)));
          } else {
            deck.set(k, piece.z + 7);
          }
        }
        // A tunnel's mouth is stored at the level its tunnel runs at, and the roadway or the track
        // runs into the hill at that level while the ground of the tile rises over it.  `mouths`
        // keeps that level and the step into the hill.
        const mouth = TUNNEL_PIECE.get(piece.id);
        if (mouth) {
          const sign = piece.pos >>> 30 === 2 ? 1 : -1;
          mouths.set(k, { z: piece.z, into: mouth.axis === 'x' ? [sign, 0] : [0, sign] });
        }
        // a highway's mouth is two tiles deep, and the arch stands on the inner one
        const highwayMouth = editor.highwayMouth(piece);
        if (highwayMouth && highwayMouth.inner) {
          mouths.set(k, { z: piece.z, into: DIRS[highwayMouth.way] });
        }
      }
    }
    this.roads = roads;
    // The subway.  A tube's piece names its traffic block as a road's does.  The game's tubes have
    // windows: the "Double Wide" pieces that its long straight runs are made of, with a
    // "Zipperizer" at each end, whose lanes stop in the middle of its tile, where the tube closes.
    // A train is seen from there to there and nowhere else, and runs on those tiles' lanes:
    // `subShown` is 1 on a wide tile, 2 on one where the tube closes, and `subNet` has the lanes.
    // (The blocks of the other pieces have lanes too, but those of the tees and the crossing do not
    // lead on from one another, and a station has none.)
    const subNet = (this.subNet = new Array(tileCount).fill(null));
    const subShown = (this.subShown = new Uint8Array(tileCount));
    if (editor.subwayReady) {
      const wide = editor.lines.subway.wide.narrow;
      for (const tile of city.nets[2]) {
        const k = tile.y * N + tile.x;
        const graph = wide[tile.id] ? this.graph(((tile.id << 8) | (tile.pos >>> 30)) >>> 0) : null;
        if (graph && graph.cars.all.length && !subNet[k]) {
          subNet[k] = graph.cars;
          subShown[k] = graph.cars.some((point) => Math.hypot(point.x - 0.5, point.z - 0.5) < 0.1)
            ? 2
            : 1;
        }
      }
    }
    // what crews.js keeps about the roads holds for as long as they stay as they are
    if (stamp !== this.roadStamp) {
      this.roadStamp = stamp;
      this.links = null;
      this.fields = new Map();
      this.sceneAt = new Map();
      this.homes = new Map();
      this.scenes = [];
      this.sceneField = null;
    }
    // Who the garbage trucks and the emergency vehicles start from (trucks.js, emergency.js):
    // every occupied building within three tiles of a road that is a home, a shop or a factory or
    // names a producer of vehicles.  (The cars are the producer's, producer.js; the people the
    // buildings' own, people.js.)
    const cars = (this.carFrom = []);
    const ready = !!(sim && sim.ready);
    const powered = ready ? sim.powered : null;
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED || assets.isFiller(building.id)) {
        continue;
      }
      const kind = kindOfFam(building.fam);
      const units = ready && kind ? sim.units(building, kind) : kind ? 10 : 0;
      const occupant = assets.occupant(building.typ, building.id);
      const cm = occupant && occupant.get(0x6c);
      const carMaker = cm ? cm[0][2] : 0;
      const carWeight = kind
        ? 1 + units / 8
        : carMaker && assets.carMakers.get(carMaker)
          ? 4 + 10 * assets.carMakers.get(carMaker).rate
          : 0;
      if (carWeight) {
        const at = this.roadNear(building, carNet);
        if (at >= 0) {
          cars.push({ at, w: carWeight, maker: carMaker, town: !!kind });
        }
      }
    }
    let sum = 0;
    for (const s of cars) {
      sum += s.w;
      s.upTo = sum;
    }
    cars.total = sum;
    // anything left on a tile that is no longer the road it was goes; the rest look again at where
    // they are heading
    this.cars = this.cars.filter((car) => {
      const nets = this.netsFor(car.rail);
      return nets[car.k] === car.g && (!car.hop || nets[car.hop.k] === car.hop.g);
    });
    for (const car of this.cars) {
      if (!car.hop) {
        car.nx = this.carNext(car.k, car.g, car.w, car);
      }
    }
    this.walkers = this.walkers.filter(
      (walker) =>
        walkNet[walker.k] === walker.g && (!walker.hop || walkNet[walker.hop.k] === walker.hop.g),
    );
    this.lanes = new Map();
    for (const car of this.cars) {
      if (!car.hop) {
        const key = this.laneKey(car.k, car.w, car.rail);
        const l = this.lanes.get(key);
        if (l) {
          l.push(car);
        } else {
          this.lanes.set(key, [car]);
        }
      }
    }
    // stacks: occupied buildings whose picture table lists smoke, and that have power to work with
    // (a power plant makes its own)
    this.stacks = [];
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED) {
        continue;
      }
      const occupant = assets.occupant(building.typ, building.id);
      const key = occupant && occupant.get(0x67);
      const table = key && assets.spriteTable(key[0]);
      if (!table || !table.emitters.length) {
        continue;
      }
      if (ready && !sim.tuning.power.get(building.fam) && !powered[building.y * N + building.x]) {
        continue;
      }
      this.stacks.push({ b: building, table });
    }
    // bolts: land that wants power and has none.  One on every tile of the lattice the video shows
    // over a dark zone, zoned or built on; and, so that no dark building goes unmarked, one in the
    // middle of any that has no bolt on it or within two tiles of it (ours).
    this.bolts = [];
    if (ready) {
      const wants = (building) =>
        !sim.tuning.power.get(building.fam) &&
        !assets.isFiller(building.id) &&
        (kindOfFam(building.fam) || (sim.use.get(building.id) || 0) > 0);
      const at = new Uint8Array(tileCount);
      for (let y = 0; y < N; y++) {
        for (
          let x = (((-BOLT_SKEW * y) % BOLT_EVERY) + BOLT_EVERY) % BOLT_EVERY;
          x < N;
          x += BOLT_EVERY
        ) {
          const k = y * N + x;
          if (powered[k] || road[k] || editor.pieceIndex[k]) {
            continue;
          }
          const building = editor.buildingAt(x, y);
          if (building ? wants(building) : kindOfZone(city.zoneAt(x, y))) {
            this.bolts.push({ x, y, b: building });
            at[k] = 1;
          }
        }
      }
      for (const building of city.buildings) {
        const width = building.w || 1;
        const depth = building.d || 1;
        const x = building.x + (width >> 1);
        const y = building.y + (depth >> 1);
        if (!wants(building) || powered[y * N + x]) {
          continue;
        }
        let near = false;
        for (
          let j = Math.max(0, building.y - 2);
          j < Math.min(N, building.y + depth + 2) && !near;
          j++
        ) {
          for (let i = Math.max(0, building.x - 2); i < Math.min(N, building.x + width + 2); i++) {
            if (at[j * N + i]) {
              near = true;
              break;
            }
          }
        }
        if (!near) {
          this.bolts.push({ x, y, b: building });
          at[y * N + x] = 1;
        }
      }
    }
    // radiation (sim/utilities/radiation.js): the game marks every radioactive square with a sign,
    // at the middle of the square's first tile (SIMSPR.DLL 0x10021c2b, 0x1002176a)
    this.signs = [];
    for (let sy = 0; sy < N >> 1; sy++) {
      for (let sx = 0; sx < N >> 1; sx++) {
        if (city.pollutionWord(sx, sy) & RADIATION_BIT) {
          this.signs.push({ x: sx * 2, y: sy * 2 });
        }
      }
    }
    // the ends of the track that send out the trains (trains.js)
    this.trainSurvey();
    // the open water and the marinas the boats come out by (boats.js)
    this.boatSurvey();
    // the garbage trucks and the fire engines (trucks.js)
    this.startTrucks();
    // The cars (producer.js): the vehicles of each district, and how many cars the tiles looked
    // at should have.  The first time the streets start already in use: with no view told yet,
    // those of the whole map.
    this.countMakers();
    if (this.simRect === undefined) {
      this.setView();
    } else {
      this.carTarget();
    }
    // the buildings that send out people (people.js)
    this.peopleSurvey();
  },

  // the road tile nearest a building that has lanes (or pavements) to start on, looking up to three
  // tiles out from its edge, or `reach` tiles (-1 if there is none)
  roadNear(building, nets, reach = 3) {
    const N = this.N;
    const width = building.w || 1;
    const depth = building.d || 1;
    const road = this.road;
    for (let ring = 1; ring <= reach; ring++) {
      let best = -1;
      let n = 0;
      for (let y = building.y - ring; y < building.y + depth + ring; y++) {
        for (let x = building.x - ring; x < building.x + width + ring; x++) {
          if (
            x < 0 ||
            y < 0 ||
            x >= N ||
            y >= N ||
            (x > building.x - ring &&
              x < building.x + width + ring - 1 &&
              y > building.y - ring &&
              y < building.y + depth + ring - 1)
          ) {
            continue;
          }
          const k = y * N + x;
          if (road[k] && nets[k] && hash(k, building.x * 977 + building.y) % ++n === 0) {
            best = k;
          }
        }
      }
      if (best >= 0) {
        return best;
      }
    }
    return -1;
  },
};
