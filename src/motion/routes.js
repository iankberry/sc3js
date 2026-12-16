// Vehicles sent along a route of tiles: the garbage trucks (trucks.js), the fire engines and the
// emergency vehicles (emergency.js, crews.js).  How one is put on the first tile of its route;
// cars.js drives it along.  The buses, trains and people once followed the simulation's trips
// here: the game's own do not (docs/systems/STREET-LIFE-NOTES.md), so the buses are among the
// cars of the district mix (producer.js), the trains come from the ends of the track (trains.js)
// and the people from the buildings (people.js).

// Methods of Motion (see ./motion.js).
export const routeMoving = {
  // ----- on to a route -----
  // A way of tile route[index] that leads to the next tile of the route: { k, g, w }, or null.
  wayOnto(route, index, rail) {
    const k = route[index];
    const graph = this.netsFor(rail)[k];
    if (!graph || index + 1 >= route.length) {
      return null;
    }
    let pick = null;
    let n = 0;
    for (const w of graph.all) {
      if (this.headsFor(k, graph, w, route[index + 1], rail) && this.rnd() * ++n < 1) {
        pick = w;
      }
    }
    return pick ? { k, g: graph, w: pick } : null;
  },

  // A new vehicle of the game's type `type`, `s` along the way `start` (from wayOnto) of tile
  // route[index].  It is not on the street until it is added to this.cars.
  putOn(route, index, start, type, s) {
    const art = this.assets.vehicles.get(type);
    return {
      k: start.k,
      g: start.g,
      w: start.w,
      s,
      hop: null,
      nx: null,
      art,
      type,
      len: this.lengthOf(art),
      life: 0,
      fade: 1,
      last: false,
      gone: s,
      hx: start.w.sx,
      hy: start.w.sy,
      li: 0,
      n: Math.floor(this.rnd() * 65536),
      route,
      ri: index,
      lost: 0,
      rail: false,
      engine: false,
      train: null,
      under: 0,
      through: 0,
    };
  },
};
