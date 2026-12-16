// People on the pavements: each kind walks, stops and acts as its script in the game's SIMSCRPT.IXF
// says.
import { FADE, JOIN_PEOPLE, PLAIN_WALK, SIDE, SPEED_UNIT, STEP_TIME } from './rules.js';

// Methods of Motion (see ./motion.js).
export const walkerMoving = {
  // ----- people -----
  // A person is at a point of a tile's pavements (its k, g and at: see the records in motion.js) or
  // walking a way on from it (w, s), or crossing from one tile's pavement to the next's (hop).  Its
  // script says what it does: walk so many pieces at a pace, stand and play an animation so many
  // times, or run another script so many times.  When the script ends the person goes.

  // The next step of a person's script: sets a walk (`left` pieces at pace `v`, drawn with `anim`)
  // or a stop (`stand` seconds), or `last` at the script's end.
  act(walker) {
    const scripts = this.assets.scripts;
    for (let guard = 0; guard < 400; guard++) {
      const top = walker.stack[walker.stack.length - 1];
      if (!top) {
        walker.last = true;
        return;
      }
      if (top.i >= top.steps.length) {
        if (--top.reps > 0) {
          top.i = 0;
        } else {
          walker.stack.pop();
        }
        continue;
      }
      const step = top.steps[top.i++];
      const args = step.a;
      if (step.op === 0) {
        const count = this.between(args[0], args[1]);
        if (count <= 0) {
          continue;
        }
        walker.left = count;
        walker.anim = args[2];
        walker.v = Math.max(2000, args[3] + (this.rnd() * 2 - 1) * args[4]) / SPEED_UNIT;
        walker.stand = 0;
        return;
      }
      if (step.op === 1) {
        const count = this.between(args[1], args[2]);
        const frames = this.frames(walker.art, args[0]);
        if (count <= 0 || !frames.length) {
          continue;
        }
        walker.anim = args[0];
        walker.standFor = walker.stand = count * frames.length * STEP_TIME;
        walker.left = 0;
        return;
      }
      if (step.op === 2) {
        const steps = scripts.get(args[2]);
        const count = this.between(args[3], args[4]);
        if (steps && count > 0 && walker.stack.length < 8) {
          walker.stack.push({ steps, i: 0, reps: count });
        }
        continue;
      }
    }
    walker.last = true;
  },

  // From the point a person is at: a way on along the pavement, or across to the next tile's
  // pavement where the block lets one off on that side and the next tile has a pavement there.  Not
  // back the way it came, unless there is nothing else.  Picked evenly.
  leave(walker) {
    const N = this.N;
    const graph = walker.g;
    const node = graph[walker.at];
    const tx = walker.k % N;
    const ty = (walker.k - tx) / N;
    let n = 0;
    let pick = null;
    let back = null;
    for (const w of node.ways) {
      if (walker.from && w.p === walker.from.p && w.to === walker.from.from) {
        back = w;
        continue;
      }
      if (this.rnd() * ++n < 1) {
        pick = w;
      }
    }
    for (let d = 0; d < 4; d++) {
      if (!((node.outs >> d) & 1)) {
        continue;
      }
      const nx = tx + SIDE[d][0];
      const ny = ty + SIDE[d][1];
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) {
        continue;
      }
      const nextKey = ny * N + nx;
      const nextGraph = this.walkNet[nextKey];
      if (!nextGraph) {
        continue;
      }
      const at = this.entry(
        nextGraph,
        node.x - SIDE[d][0],
        node.z - SIDE[d][1],
        JOIN_PEOPLE,
        false,
      );
      if (at < 0) {
        continue;
      }
      const e = nextGraph[at];
      const hop = {
        k: nextKey,
        g: nextGraph,
        at,
        side: d,
        then: null,
        x1: nx + e.x,
        y1: ny + e.z,
        l1: e.lift,
      };
      if (d === walker.inSide) {
        if (!back) {
          back = hop;
        }
        continue;
      }
      if (this.rnd() * ++n < 1) {
        pick = hop;
      }
    }
    if (!pick) {
      pick = back;
    }
    if (!pick) {
      return false;
    }
    // a path does not always begin exactly on the point it leaves from: the few steps between are
    // walked too
    if (pick.p && Math.hypot(pick.x0 - walker.lx, pick.z0 - walker.lz) > 0.01) {
      pick = {
        k: walker.k,
        g: graph,
        at: walker.at,
        side: -1,
        then: pick,
        x1: tx + pick.x0,
        y1: ty + pick.z0,
        l1: pick.ls[pick.rev ? pick.ls.length - 1 : 0],
      };
    }
    if (pick.p) {
      walker.w = pick;
      walker.hop = null;
      walker.hx = pick.sx;
      walker.hy = pick.sy;
    } else {
      pick.x0 = tx + walker.lx;
      pick.y0 = ty + walker.lz;
      pick.l0 = node.lift;
      pick.len = Math.hypot(pick.x1 - pick.x0, pick.y1 - pick.y0);
      walker.hop = pick;
      walker.w = null;
      if (pick.len > 0.001) {
        walker.hx = (pick.x1 - pick.x0) / pick.len;
        walker.hy = (pick.y1 - pick.y0) / pick.len;
      }
    }
    walker.s = 0;
    return true;
  },

  // Puts a person of the game's type `type` (artwork `art`) on the pavements of tile k, at a point
  // of them drawn at random, at the start of its script; `home` is the producer it belongs to
  // (people.js).  fadeIn false: the streets are first filling, and it is part of the way through
  // its day (ours).  False when it could not start.
  putWalker(k, art, type, fadeIn, home) {
    const graph = this.walkNet[k];
    if (!graph) {
      return false;
    }
    const starts = [];
    for (let i = 0; i < graph.length; i++) {
      if (graph[i].ways.length) {
        starts.push(i);
      }
    }
    if (!starts.length) {
      return false;
    }
    const steps = this.assets.scripts.get(this.assets.personScript.get(type)) || PLAIN_WALK;
    const at = starts[Math.floor(this.rnd() * starts.length)];
    const walker = {
      k,
      g: graph,
      at,
      lx: graph[at].x,
      lz: graph[at].z,
      w: null,
      s: 0,
      hop: null,
      from: null,
      inSide: -1,
      v: 0,
      anim: 1,
      left: 0,
      stand: 0,
      standFor: 0,
      stack: [{ steps, i: 0, reps: 1 }],
      art,
      type,
      home,
      pieces: 0,
      fade: fadeIn ? 0 : 1,
      last: false,
      gone: 0,
      hx: 1,
      hy: 0,
      n: Math.floor(this.rnd() * 65536),
    };
    const w0 = graph[at].ways[0];
    walker.hx = w0.sx;
    walker.hy = w0.sy;
    // the streets start with everyone part of the way through their day
    if (!fadeIn) {
      walker.stack[0].i = Math.floor(this.rnd() * steps.length);
    }
    this.act(walker);
    if (walker.last) {
      return false;
    }
    if (!(walker.stand > 0)) {
      if (!this.leave(walker)) {
        return false;
      }
      if (!fadeIn) {
        if (walker.w) {
          walker.s = this.rnd() * walker.w.len;
        }
        walker.left = 1 + Math.floor(this.rnd() * walker.left);
      }
    } else if (!fadeIn) {
      walker.stand *= this.rnd();
    }
    this.walkers.push(walker);
    return true;
  },

  // Moves every person on by a number of seconds: along the pavement, through what their script has
  // them do, and across to the next tile.
  moveWalkers(seconds) {
    const list = this.walkers;
    const fleeing = this.alert >= 0;
    let kept = 0;
    for (let i = 0; i < list.length; i++) {
      const walker = list[i];
      if (walker.last) {
        walker.fade -= seconds / FADE;
        if (walker.fade <= 0) {
          this.personGone(walker);
          continue;
        }
        list[kept++] = walker;
        continue;
      } else if (walker.fade < 1) {
        walker.fade = Math.min(1, walker.fade + seconds / FADE);
      }
      // in an emergency everybody runs (emergency.js)
      if (fleeing !== !!walker.flee) {
        if (fleeing) {
          this.flee(walker);
        } else {
          this.calm(walker);
        }
        if (walker.last) {
          list[kept++] = walker;
          continue;
        }
      }
      if (walker.stand > 0) {
        walker.stand -= seconds;
        if (walker.stand <= 0) {
          walker.stand = 0;
          this.act(walker);
          if (!walker.last && !(walker.stand > 0) && !this.leave(walker)) {
            walker.last = true;
          }
        }
        list[kept++] = walker;
        continue;
      }
      walker.s += walker.v * seconds;
      walker.gone += walker.v * seconds;
      for (let turn = 0; turn < 4 && !walker.last && !(walker.stand > 0); turn++) {
        const len = walker.hop ? walker.hop.len : walker.w.len;
        if (walker.s < len) {
          break;
        }
        const over = walker.s - len;
        if (walker.hop) {
          const h = walker.hop;
          walker.hop = null;
          if (h.then) {
            walker.w = h.then;
            walker.hx = walker.w.sx;
            walker.hy = walker.w.sy;
            walker.s = over;
            continue;
          }
          walker.k = h.k;
          walker.g = h.g;
          walker.at = h.at;
          walker.lx = h.g[h.at].x;
          walker.lz = h.g[h.at].z;
          walker.inSide = h.side ^ 2;
          walker.from = null;
        } else {
          const w = walker.w;
          walker.at = w.to;
          walker.lx = w.x1;
          walker.lz = w.z1;
          walker.from = w;
          walker.inSide = -1;
          walker.w = null;
          walker.s = 0;
          walker.hx = w.ex;
          walker.hy = w.ey;
          walker.pieces++;
          if (walker.pieces >= this.walkMost) {
            walker.last = true;
            break;
          }
          if (!walker.flee && --walker.left <= 0) {
            this.act(walker);
            if (walker.last || walker.stand > 0) {
              break;
            }
          }
        }
        if (!this.leave(walker)) {
          walker.last = true;
          break;
        }
        walker.s = over;
      }
      list[kept++] = walker;
    }
    list.length = kept;
  },
};
