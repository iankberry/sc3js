// The part of the asset library that reads what moves over the city: vehicles, people, smoke and
// the no-power bolt, with the street sim's lanes, pavements and scripts.
// docs/systems/MOVEMENT-NOTES.md and docs/systems/STREETSIM-NOTES.md describe the files.

// Methods of Assets (see ./assets.js).
export const moverLoading = {
  // Apps/Res/SSimData and Apps/Res/SIMSCRPT.IXF: the game's tables for what moves
  // (docs/systems/STREETSIM-NOTES.md has every layout).  Each file holds one record per entry,
  // named by the entry's group number.
  //   VATTRIB  a vehicle type -> the vehicle's entry in the building table (u32 at byte 29), its
  //            length in 256ths of a tile (17), whether it is an emergency vehicle (4), its script
  //            (41), its own speed (45) and its three sound numbers (5, 9, 13: what it carries, its
  //            horn and its siren, sound/vehicles.js); types are the numbers the settings files use
  //   PATTRIB  a person type -> the person's entry in the building table (u32 at byte 12) and the
  //            number of its script (24)
  //   ANSPRATT a person (by building-table id) -> its animations: a count at byte 16, then for each
  //   its number, a count and 16-bit drawings
  //   VCLPROD  a "vehicle producer" -> a rate (float at byte 4) and a weighted list of vehicle
  //            types (count at 8; weight, 8-byte key, type)
  //   PPLPROD  a "people producer" -> choices (`subs`), each with a weight (or a span of the
  //            year: `dated`), a rate, a reach in tiles and a weighted list of person types, each
  //            written as weight, the key fa542bc2 1e552ba2, type; `list` has all the types
  //   SIMSCRPT a script -> its steps, as text: a count, then for each step "op argc" and the
  //   arguments
  //   TRBLKATT a road piece and quarter-turn (piece << 8 | turn) -> its "traffic block": the points
  //            people and vehicles pass through on that tile and, from each, the ways on: along a
  //            path to another point, or off the tile
  //   VPATHATT, PPATHATT a lane or a pavement path -> its points, in 256ths of a tile
  //   TRNPROD  (Apps/Res) a "train producer" -> as text: two numbers (the least and the most
  //            seconds between two trains), a count of trains, then for each its locomotive and
  //            four groups of cars, each a count and that many vehicle types (`trains`; `list`
  //            has each train's types in one list).  Producer 1 is the railway's, 2 the subway's.
  //   AIRTRMGR (Apps/Res) the air traffic manager -> as text: the most aircraft at once, a count,
  //            then that many vehicle types.  Record 1 is the planes', 2 the helicopter's.
  // A building names its producers in properties 0x6b (people) and 0x6c (vehicles).
  addMovers(name, ixf) {
    for (const entry of ixf.entries) {
      const data = ixf.get(entry);
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      if (name === 'vattrib' && data.length >= 49) {
        this.vehicles.set(entry.group, view.getUint32(29, true));
        this.vehicleInfo.set(entry.group, {
          id: view.getUint32(29, true),
          emergency: data[4] === 1,
          length: view.getUint32(17, true),
          script: view.getUint32(41, true),
          speed: view.getUint32(45, true),
          sounds: [view.getUint32(5, true), view.getUint32(9, true), view.getUint32(13, true)],
        });
      } else if (name === 'pattrib' && data.length >= 28) {
        this.people.set(entry.group, view.getUint32(12, true));
        this.personScript.set(entry.group, view.getUint32(24, true));
      } else if (name === 'anspratt' && data.length >= 25) {
        const all = new Map();
        let at = 20;
        for (let n = view.getUint32(16, true); n > 0 && at + 5 <= data.length; n--) {
          const id = view.getUint32(at, true);
          const count = data[at + 4];
          const frames = [];
          for (let i = 0; i < count && at + 7 + 2 * i <= data.length; i++) {
            frames.push(view.getUint16(at + 5 + 2 * i, true));
          }
          all.set(id, frames);
          at += 5 + 2 * count;
        }
        this.anims.set(entry.group, all);
        this.walks.set(entry.group, all.values().next().value || []);
      } else if (name === 'vclprod' && data.length >= 12) {
        const n = view.getUint32(8, true);
        const list = [];
        for (let i = 0; i < n && 28 + 16 * i <= data.length; i++) {
          list.push([view.getUint32(24 + 16 * i, true), view.getUint32(12 + 16 * i, true)]);
        }
        this.carMakers.set(entry.group, { rate: view.getFloat32(4, true), list });
      } else if (name === 'pplprod') {
        // sections by language ("def", and "gb" in the general one), each a list of choices: a
        // weight out of 1000 (in a record of the first form) or a span of the year (the second
        // form: end day, end month, start day, start month), a count of people, the rate, the
        // reach in tiles, and the people, each a weight, the key and a type (STRTSIM.DLL
        // 0x1000937a reads them; docs/systems/STREET-LIFE-NOTES.md)
        const sections = new Map();
        const list = [];
        let at = 4;
        let ok = data.length >= 8;
        const count = ok ? view.getUint32(at, true) : 0;
        at += 4;
        for (let s = 0; ok && s < count && at + 4 <= data.length; s++) {
          const tl = view.getUint32(at, true);
          at += 4;
          let tag = '';
          for (let i = 0; i < tl && at < data.length; i++) {
            tag += String.fromCharCode(data[at++]);
          }
          if (at + 4 > data.length) {
            break;
          }
          const subs = [];
          for (let n = view.getUint32((at += 4) - 4, true); n > 0; n--) {
            if (at + 16 > data.length) {
              ok = false;
              break;
            }
            const sub = {
              weight: view.getUint32(at, true),
              // as a span of the year: start month, start day, end month, end day
              span: [data[at + 3], data[at + 2], data[at + 1], data[at]],
              rate: view.getFloat32(at + 8, true),
              reach: view.getUint32(at + 12, true),
              list: [],
            };
            const people = view.getUint32(at + 4, true);
            at += 16;
            for (let i = 0; i < people && at + 16 <= data.length; i++) {
              const entry = [view.getUint32(at + 12, true), view.getUint32(at, true)];
              sub.list.push(entry);
              if (tag === 'def') {
                list.push(entry);
              }
              at += 16;
            }
            subs.push(sub);
          }
          sections.set(tag, subs);
        }
        // the sections in the record's order, for the country's (scriptSections, people.js)
        const order = [...sections];
        const subs = sections.get('def') || sections.values().next().value || [];
        // which form: the general record's choices are spans of the year (months 1 to 12 where a
        // weight has noughts), the others' weights (how the game tells them apart was not read)
        const month = (m) => m >= 1 && m <= 12;
        const dated =
          subs.length > 0 && subs.every((sub) => month(sub.span[0]) && month(sub.span[2]));
        this.peopleMakers.set(entry.group, { list, subs, dated, sections: order });
      } else if (name === 'trnprod') {
        let text = '';
        for (let i = 0; i < data.length; i++) {
          text += String.fromCharCode(data[i]);
        }
        const numbers = text.split(/\s+/).filter(Boolean).map(Number);
        const list = [];
        const trains = [];
        let at = 3;
        for (let n = numbers[2]; n > 0 && at < numbers.length; n--) {
          const units = [numbers[at++]];
          const groups = [];
          for (let group = 0; group < 4 && at < numbers.length; group++) {
            const kinds = [];
            for (let count = numbers[at++]; count > 0 && at < numbers.length; count--) {
              kinds.push(numbers[at++]);
            }
            groups.push(kinds);
            units.push(...kinds);
          }
          list.push(units);
          trains.push({ engine: units[0], groups });
        }
        this.trainMakers.set(entry.group, { every: [numbers[0], numbers[1]], list, trains });
      } else if (name === 'airtrmgr') {
        let text = '';
        for (let i = 0; i < data.length; i++) {
          text += String.fromCharCode(data[i]);
        }
        const numbers = text.split(/\s+/).filter(Boolean).map(Number);
        this.airMakers.set(entry.group, {
          most: numbers[0],
          list: numbers.slice(2, 2 + numbers[1]),
        });
      } else if (name === 'simscrpt') {
        let text = '';
        for (let i = 0; i < data.length; i++) {
          text += String.fromCharCode(data[i]);
        }
        const numbers = text.split(/\s+/).filter(Boolean).map(Number);
        const steps = [];
        let at = 1;
        for (let n = numbers[0]; n > 0 && at + 1 < numbers.length; n--) {
          steps.push({ op: numbers[at], a: numbers.slice(at + 2, at + 2 + numbers[at + 1]) });
          at += 2 + numbers[at + 1];
        }
        this.scripts.set(entry.group, steps);
      } else if (name === 'vpathatt' || name === 'ppathatt') {
        const n = view.getUint32(4, true);
        if (8 + 12 * n > data.length) {
          continue;
        }
        const across = new Float64Array(n);
        const heights = new Float64Array(n);
        const down = new Float64Array(n);
        const lengths = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          across[i] = view.getInt32(8 + 12 * i, true) / 256;
          heights[i] = view.getInt32(12 + 12 * i, true) / 256;
          down[i] = view.getInt32(16 + 12 * i, true) / 256;
          if (i) {
            lengths[i] =
              lengths[i - 1] + Math.hypot(across[i] - across[i - 1], down[i] - down[i - 1]);
          }
        }
        (name === 'vpathatt' ? this.lanePaths : this.walkPaths).set(entry.group, {
          xs: across,
          hs: heights,
          zs: down,
          ss: lengths,
          len: n ? lengths[n - 1] : 0,
        });
      } else if (name === 'trblkatt' && data.length >= 29) {
        // corner heights, a flag, then the pavements' points and (not in every block) the lanes'
        // points.  A way on is {to, flag, path, n}: to the point numbered `to` along `path` (n:
        // walked backwards, for a pavement; the speed, for a lane), or with to = 255 off the tile,
        // where flag is the heading, of 32 to the full turn.
        const block = {
          heights: [0, 1, 2, 3].map((i) => view.getInt32(4 + 4 * i, true)),
          flag: data[20],
          people: [],
          cars: [],
        };
        let at = 21;
        let ok = true;
        for (const [list, extra] of [
          [block.people, 0],
          [block.cars, 1],
        ]) {
          if (at + 8 > data.length) {
            break;
          }
          at += 4;
          const n = view.getUint32(at, true);
          at += 4;
          for (let i = 0; i < n && ok; i++) {
            if (at + 20 + extra > data.length) {
              ok = false;
              break;
            }
            const id = view.getUint32(at, true);
            at += 4 + extra;
            const node = {
              id,
              x: view.getInt32(at, true) / 256,
              h: view.getInt32(at + 4, true) / 256,
              z: view.getInt32(at + 8, true) / 256,
              links: [],
            };
            const k = view.getUint32(at + 12, true);
            at += 16;
            for (let j = 0; j < k; j++) {
              if (at + 10 > data.length) {
                ok = false;
                break;
              }
              node.links.push({
                to: data[at],
                flag: data[at + 1],
                path: view.getUint32(at + 2, true),
                n: view.getUint32(at + 6, true),
              });
              at += 10;
            }
            list.push(node);
          }
        }
        if (ok) {
          // The sides of the tile that a lane leaves it by, as a bit a side (0 = x-1, 1 = y-1,
          // 2 = x+1, 3 = y+1): roadOut for the lanes of a road or a highway, railOut for a
          // railway's, which are told apart by running 79/256 of a tile above the block's ground.
          // The block's ground: its four corner heights in steps of land.  The record keeps the
          // corners of the piece unturned, the same in every quarter-turn's record, while its
          // points and paths are turned: corner i of the tile is the record's corner i - turn.
          // Taken unturned, the lanes of a sloped piece turned 1, 2 or 3 climb against the slope
          // (cars were drawn up to two steps above the road on the way up to a bridge); so turned,
          // every lane of the game's sloped blocks keeps one height over its ground all the way
          // (112 of 120; the other 8, the railway's two-step slopes, are as the game made them in
          // every turn: the track 79/256 up at the foot and on the ground at the top).
          const turn = entry.group & 255;
          const H = (block.ground = [0, 1, 2, 3].map(
            (i) => block.heights[(i - turn + 4) & 3] / 256,
          ));
          block.roadOut = 0;
          block.railOut = 0;
          for (const point of block.cars) {
            const { x, z } = point;
            const ground =
              H[0] * (1 - x) * (1 - z) + H[1] * x * (1 - z) + H[2] * x * z + H[3] * (1 - x) * z;
            const rail = Math.abs(point.h - ground - 79 / 256) < 0.02;
            for (const link of point.links) {
              if (link.to === 255) {
                const bit = 1 << ((link.flag >> 3) & 3);
                if (rail) {
                  block.railOut |= bit;
                } else {
                  block.roadOut |= bit;
                }
              }
            }
          }
          this.blocks.set(entry.group, block);
        }
      }
    }
  },
};
