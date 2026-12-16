// What a stroke of each building tool would do and cost: the preview a page shows under the pointer
// and the work its click commits.  Shared by every page: the viewer's bar (ui/tools.js) and the
// game's toolbar (game/frame/tools.js) pick the tool up and show the outcome each in its own way.
import { BRIDGES, NETS, SUBWAY_NODE, money } from '../edit/tables.js';
import { TERRAIN_WHY } from '../edit/terrain.js';
import { ZONE_RGB, taggedRGB } from '../render/look.js';
import { DESALINATION, PUMP, standsToWater } from '../sim/environment/water-pollution.js';
import { SOUND, laySound } from '../sound/one-shots.js';
import { HELD_TOOL_SOUND } from '../sound/tool-sounds.js';
import { highwayPreview } from './highway-tool.js';
import { state, underView } from './state.js';
import {
  ENGINEER_REPORT,
  TINT,
  bridgeAsk,
  engineerReport,
  landOf,
  plural,
  refusalReport,
  tunnelGivenUp,
} from './tool-marks.js';
import { setScene } from './view.js';

// these work in the underground view: pipes and the subway are laid there, the bulldozer takes
// them up there, and Query asks about what is there
export const UNDER_TOOLS = { pipe: true, subway: true, bulldoze: true, query: true };

// These tools work as they do in the game: one click starts a stretch, it follows the pointer with
// no button held, and a second click lays it.
const STICKY = { road: true, rail: true, power: true, zone: true, pipe: true };

// Whether a tool lays a stretch in two clicks: the Subway tool does while it lays tube, and places
// a station with one; the Highway tool does while it lays highway, and places an on-ramp with one.
export const isSticky = (tool) =>
  !!STICKY[tool] ||
  (tool === 'subway' && !state.subwayKind) ||
  (tool === 'highway' && !state.highwayKind);

// The Landscape menu's four tools that move the ground or the water (edit/terrain.js), with the
// sound the game plays as each does its work.
const TERRAIN_TOOLS = {
  raise: SOUND.terrainRaise,
  lower: SOUND.terrainLower,
  level: SOUND.levelTerrain,
  water: SOUND.layWater,
};

// What a stroke of one of the Landscape tools would do (edit/terrain.js, planTerrain): Raise and
// Lower Terrain and Place Water work on the tile under the pointer, Level Terrain on the stretch
// dragged out.  The game marks nothing on the ground for the three that work on a tile, only its
// pointer shows the tool in hand; Level Terrain's stretch is shown as the other tools' are.  The
// whirlpools out keep the ground near them from moving.
function terrainPreview(tool, from, to) {
  const editor = state.editor;
  const sim = state.sim;
  const whirlpools = (sim && sim.ready && sim.whirlpools) || [];
  const plan = editor.planTerrain(tool, from, to, whirlpools);
  // levelling ground that is level already costs nothing and does nothing, as in the game
  const why = plan.ok || (tool === 'level' && plan.why === TERRAIN_WHY.same) ? '' : plan.why;
  const [x0, y0, x1, y1] = plan.rect;
  return {
    fills:
      tool === 'level'
        ? [{ tiles: editor.rectTiles(x0, y0, x1, y1), ...(why ? TINT.bad : TINT.good) }]
        : [],
    ghosts: [],
    cost: plan.cost,
    why,
    note: tool === 'level' ? x1 - x0 + 1 + ' x ' + (y1 - y0 + 1) : '',
    commit: () => {
      const changed = editor.terraform(plan);
      // Raise, Lower and Place Water hold their sounds: the page sends them step by step
      // (sound/tool-sounds.js); Level Terrain's is played once
      return {
        changed,
        sound: HELD_TOOL_SOUND[tool] ? 0 : TERRAIN_TOOLS[tool],
        held: HELD_TOOL_SOUND[tool] ? tool : '',
        note: changed
          ? tool === 'water'
            ? 'Water placed'
            : 'The ground ' +
              (tool === 'level' ? 'levelled' : tool === 'raise' ? 'raised' : 'lowered')
          : 'Nothing changed: ' + (why || plan.why),
      };
    },
  };
}

// ', with a suspension bridge over 12' for a line that crosses water
const bridgeNote = (plan) =>
  plan.bridges && plan.bridges.length
    ? ', with ' +
      plan.bridges
        .map((b) => (/^[aeiou]/.test(b.name) ? 'an ' : 'a ') + b.name + ' over ' + b.tiles)
        .join(' and ')
    : plan.leftWet
      ? ', none over the water (a line of 3 tiles or fewer gets no bridge)'
      : '';

// The sound of a road, a railway or a power line that has been laid: the bridge's where it
// crossed water on one.
const lineSound = (tool, done) => laySound(tool, { bridge: (done.bridges || []).length > 0 });

// Whether a plan reshapes rough ground under its line, as the game does for a pipe or a power line.
const reshapes = (plan) => !!(plan.land && plan.land.length && !(plan.bridges || []).length);

// The catalogue's entry for one of the subway's two stations, by its kind number, or null: the
// building the game's subway tables name for it.
const stationItem = (fam) =>
  state.editor.catalogue().find((item) => item.id === SUBWAY_NODE[fam]) || null;

// What to say of a pump or a desalination plant that would stand at (x, y): nothing where it has
// its water, and why it would give little or nothing where it has not (the game's rule,
// standsToWater).
function pumpNote(item, x, y) {
  if (item.fam !== PUMP && item.fam !== DESALINATION) {
    return '';
  }
  const by = standsToWater(state.city, state.editor, item.fam, x, y, item.w, item.d);
  if (item.fam === DESALINATION) {
    return by ? ' (no salt water beside it: it would stand idle here)' : '';
  }
  return by === 3
    ? ' (no fresh water within two tiles: it would stand idle here)'
    : by === 1
      ? ' (fresh water is two tiles off: it would give a fifth of its water here)'
      : '';
}

// What placing a building from the catalogue with the pointer on tile `to` would do: the preview
// the Building tool shows, and the Subway tool for a station.  Under the ground a station shows
// the picture it has there.
function placing(item, to) {
  const editor = state.editor;
  if (!item) {
    const why = "The game's files have no such building";
    return { fills: [], ghosts: [], why, note: '', commit: () => ({ changed: false, note: why }) };
  }
  const lot = editor.lotSize(item);
  const x = to[0] - ((lot.w - 1) >> 1);
  const y = to[1] - ((lot.d - 1) >> 1);
  const why = editor.whyNotBuild(item, x, y);
  const fp = editor.footprint(item, x, y).filter((q) => editor.inside(q[0], q[1]));
  return {
    fills: [{ tiles: fp, ...(why ? TINT.bad : TINT.good) }],
    ghosts: why
      ? []
      : editor.pieces(item, x, y).map(([id, px, py]) => ({
          typ: 0x57e,
          id,
          x: px,
          y: py,
          w: item.w,
          d: item.d,
          rot: 0,
          z: editor.standsAt(item, x, y),
          below: underView() === 'subway' && !!SUBWAY_NODE[item.fam],
        })),
    why: why || '',
    note:
      item.name +
      pumpNote(item, x, y) +
      (item.fam === 12361 && !why && !editor.railBeside(x, y)
        ? ' (no railway beside it: nobody can change trains here)'
        : ''),
    cost: editor.buildCost(item, x, y),
    freeNote: true,
    commit: () => {
      const pieces = editor.pieces(item, x, y).length || 1;
      const no = editor.build(item, x, y);
      // the sound engine is told where: it finds the building's own sound; the game page's
      // ticker is told what stands now and how many of its kind the city has with it
      return {
        changed: !no,
        note: no ? 'Not built: ' + no : item.name + ' built',
        placed: [x, y],
        built: no
          ? null
          : {
              fam: item.fam,
              name: item.name,
              count: Math.round(
                editor.city.buildings.filter((b) => b.fam === item.fam).length / pieces,
              ),
            },
      };
    },
  };
}

// The engineers' question before the bulldozer takes a connection to a neighbour, as the game asks
// it for each connected piece it is about to take (SIMNTWRK.DLL 0x100090f4: the Engineer's Report
// with window text 0x268, "Are you sure you want to destroy the connection to your neighbor?", Yes
// and No).  Yes lets the piece go with the rest; No keeps that piece and its connection, and the
// rest of the stroke is cleared all the same.  `links` as editor.linksGoing gives them, `clear(keep)`
// clears the stroke but for the tiles in `keep` and gives back what a tool's commit gives.  *Mine:
// the stroke is cleared once every piece has been asked about, and only what goes is paid for.*
function linkGoneQuestion(editor, links, clear, keep = new Set()) {
  const [link, ...rest] = links;
  const next = (kept) =>
    rest.length
      ? { changed: false, note: '', question: linkGoneQuestion(editor, rest, clear, kept) }
      : clear(kept);
  return {
    text: 'Are you sure you want to destroy the connection to your neighbor?',
    words: { title: 0x252, text: 0x268 },
    yes: 'Yes',
    no: 'No',
    onYes: () => next(keep),
    onNo: () => next(new Set([...keep, link.y * editor.N + link.x])),
  };
}

// 'a tunnel under 12 tiles': what lies between a tunnel's two mouths
const tunnelWords = (offer) => 'a tunnel under ' + plural(offer.under, 'tile', 'tiles');

// The engineers' question for a line the game would offer a tunnel for, as the game asks it ("Do
// you want to construct a tunnel for $22,000?"), with what each answer does: the tunnel and the
// line to it, or the line alone, which then has to go over the hill.  Each answer gives back what
// a tool's commit gives, with the `cost` paid.
function tunnelQuestion(editor, tool, line, offer) {
  const tiles = line.tiles;
  const label = NETS[tool].label;
  return {
    text:
      'The engineers can bore ' +
      tunnelWords(offer) +
      ' here.  Do you want to construct a tunnel' +
      (offer.cost ? ' for ' + money(offer.cost) : '') +
      '?',
    yes: 'Build the tunnel',
    no: 'No tunnel',
    onYes: () => {
      const done = editor.layTunnel(tool, tiles, line.alongX);
      return done && done.ok
        ? {
            changed: true,
            cost: done.cost,
            ask: editor.linkOffers(tool, [...tiles, done.tunnel.far, done.tunnel.beyond]),
            note:
              label +
              ' laid on ' +
              plural(tiles.length + 2, 'tile', 'tiles') +
              ', with ' +
              tunnelWords(done.tunnel),
            sound: laySound(tool, { tunnel: true }),
          }
        : {
            changed: false,
            note: 'No tunnel built: ' + (done ? done.why : 'the ground has changed'),
          };
    },
    onNo: () => {
      const done = editor.layNet(tool, tiles, line.alongX);
      return done.ok
        ? {
            changed: done.set.size > 0,
            cost: done.cost,
            ask: editor.linkOffers(tool, tiles),
            note:
              label +
              ' laid on ' +
              plural(tiles.length, 'tile', 'tiles') +
              bridgeNote(done) +
              (reshapes(done) ? ', the ground reshaped under it' : ''),
            sound: lineSound(tool, done),
          }
        : { changed: false, note: 'No tunnel, and nothing laid: ' + done.why };
    },
  };
}

// The engineers' question for a line that crosses water, as the game asks it ("Bridge construction
// costs will be $1,200.  Do you wish to build a bridge?", or for a power line the one about the
// platforms of its pylons), with what each answer does: the whole line with its bridge, or nothing
// at all, which is what the game does with the line when the answer is no.  Each answer gives back
// what a tool's commit gives, with the `cost` paid.
// `then`: a further question that a yes leads to in place of laying the line (the tunnel at its
// end, which the game offers once the bridge is agreed: SIMNTWRK.DLL 0x10014d9e, then 0x10014fa3).
function bridgeQuestion(editor, tool, line, plan, then = null) {
  const words = BRIDGES[tool];
  return {
    text: bridgeAsk(words, plan),
    yes: words.yes,
    no: words.no,
    onYes: () => {
      if (then) {
        return { changed: false, note: '', question: then };
      }
      const done = editor.layNet(tool, line.tiles, line.alongX);
      return done.ok
        ? {
            changed: done.set.size > 0,
            cost: done.cost,
            ask: editor.linkOffers(tool, line.tiles),
            note:
              NETS[tool].label +
              ' laid on ' +
              plural(line.tiles.length, 'tile', 'tiles') +
              bridgeNote(done),
            sound: lineSound(tool, done),
          }
        : { changed: false, note: 'Nothing laid: ' + done.why };
    },
    onNo: () => ({ changed: false, note: 'Nothing laid: the engineers were told not to build' }),
  };
}

// What a click lays for a line the game offers no tunnel for (or one it gave up): a refusal the
// Engineer's Report speaks for (a bridge given up, a bridge the city cannot pay for), the bridge
// question, or the line.
function lineOverHill(editor, tool, line, plan) {
  const report = refusalReport(editor, plan);
  if (report) {
    return { changed: false, note: '', question: report };
  }
  // the game asks before it builds a bridge; "no" lays nothing
  if (plan.ok && plan.bridges && plan.bridges.length) {
    return {
      changed: false,
      note: '',
      question: bridgeQuestion(editor, tool, line, plan),
    };
  }
  const done = editor.layNet(tool, line.tiles, line.alongX);
  return done.ok
    ? {
        changed: done.set.size > 0,
        ask: editor.linkOffers(tool, line.tiles),
        note:
          NETS[tool].label +
          ' laid on ' +
          plural(line.tiles.length, 'tile', 'tiles') +
          bridgeNote(done) +
          (reshapes(done) ? ', the ground reshaped under it' : ''),
        sound: lineSound(tool, done),
      }
    : { changed: false, note: 'Nothing laid: ' + done.why };
}

// Works out what the tool in hand would do for the tile under the pointer, or for the stretch being
// dragged out: the preview, or null where there is nothing to show.  Not for the Query tool or the
// units sent to an emergency, which each page shows in its own way.
export function toolPreview() {
  const editor = state.editor;
  const tool = state.tool;
  const stroke = state.stroke;
  const h = state.hover;
  let preview = null;
  if (editor && tool !== 'look' && (stroke || h)) {
    const from = stroke ? [stroke.x0, stroke.y0] : h;
    const to = stroke ? [stroke.x1, stroke.y1] : h;
    const N = editor.N;
    if (NETS[tool]) {
      const line = editor.lineTiles(from[0], from[1], to[0], to[1], tool);
      // a line that stops on the foot of a steep hill: the tunnel the engineers would offer, if it
      // can be bored
      const offered = editor.planTunnel(tool, line.tiles, line.alongX);
      const bored = offered && offered.ok ? offered : null;
      const plan = bored || editor.planNet(tool, line.tiles, line.alongX);
      const badAt = new Set(plan.bad.map((q) => q[1] * N + q[0]));
      const shown = bored ? [...line.tiles, bored.tunnel.far, bored.tunnel.beyond] : line.tiles;
      preview = {
        fills: [
          {
            tiles: shown.filter((q) => !badAt.has(q[1] * N + q[0])),
            ...(plan.ok || plan.bad.length ? TINT.good : TINT.bad),
          },
          { tiles: plan.bad.filter((q) => editor.inside(q[0], q[1])), ...TINT.bad },
        ],
        cost: plan.cost,
        ghosts: plan.ok
          ? [...plan.set]
              .filter((e) => e[1])
              .map(([k, v]) => ({
                typ: 0xa317745f,
                id: v.id,
                x: k % N,
                y: (k - (k % N)) / N,
                w: 1,
                d: 1,
                rot: v.rot,
                z: v.z,
              }))
          : [],
        land: landOf(plan),
        why: plan.why,
        note:
          (line.tiles.length > 1 ? plural(line.tiles.length, 'tile', 'tiles') : '') +
          (bored
            ? bridgeNote(bored) + ', the engineers offer ' + tunnelWords(bored.tunnel)
            : bridgeNote(plan) +
              (plan.ok && reshapes(plan)
                ? (line.tiles.length > 1 ? ', ' : '') + 'the ground will be reshaped'
                : '') +
              (offered ? ' (no tunnel: ' + offered.why + ')' : '')),
        commit: () => {
          // the game asks before it bores a tunnel; "no" lays the line over the hill.  Where the
          // line crosses water on the way, it asks about the bridge first: "no" lays nothing,
          // "yes" goes on to the tunnel
          if (bored) {
            const tunnel = tunnelQuestion(editor, tool, line, bored.tunnel);
            return {
              changed: false,
              note: '',
              question:
                bored.bridges && bored.bridges.length
                  ? bridgeQuestion(editor, tool, line, bored, tunnel)
                  : tunnel,
            };
          }
          // a tunnel the engineers offer and give up as they shape its mouths: the question, and
          // on "yes" the Engineer's Report that says so; either way the line then goes over the
          // hill (SIMNTWRK.DLL 0x10014fa3 lays it when the tunnel routine gives nothing back)
          if (tunnelGivenUp(editor, offered)) {
            const overHill = () => lineOverHill(editor, tool, line, plan);
            return {
              changed: false,
              note: '',
              question: {
                ...tunnelQuestion(editor, tool, line, offered.tunnel),
                onYes: () => ({
                  changed: false,
                  note: '',
                  question: engineerReport(ENGINEER_REPORT.tunnel, overHill),
                }),
                onNo: overHill,
              },
            };
          }
          return lineOverHill(editor, tool, line, plan);
        },
      };
    } else if (tool === 'highway') {
      preview = highwayPreview(from, to);
    } else if (tool === 'subway' && state.subwayKind) {
      preview = placing(stationItem(state.subwayKind), to);
    } else if (tool === 'pipe' || tool === 'subway') {
      // the two networks under the ground are laid alike
      const subway = tool === 'subway';
      const name = subway ? 'Subway' : 'Water pipe';
      const line = editor.lineTiles(from[0], from[1], to[0], to[1]);
      const plan = subway
        ? editor.planSubway(line.tiles, line.alongX)
        : editor.planPipe(line.tiles, line.alongX);
      const badAt = new Set(plan.bad.map((q) => q[1] * N + q[0]));
      preview = {
        fills: [
          {
            tiles: line.tiles.filter((q) => !badAt.has(q[1] * N + q[0])),
            ...(plan.ok || plan.bad.length ? TINT.good : TINT.bad),
          },
          { tiles: plan.bad.filter((q) => editor.inside(q[0], q[1])), ...TINT.bad },
        ],
        cost: plan.cost,
        ghosts: plan.ok
          ? [...plan.set]
              .filter((e) => e[1])
              .map(([k, v]) => ({
                typ: 0xa317745f,
                id: v.id,
                x: k % N,
                y: (k - (k % N)) / N,
                w: 1,
                d: 1,
                rot: v.rot,
                z: v.z,
              }))
          : [],
        land: landOf(plan),
        why: plan.why,
        // rough ground is reshaped under a pipe and under the subway, as the game does it
        note: [
          line.tiles.length > 1 ? plural(line.tiles.length, 'tile', 'tiles') : '',
          plan.ok && plan.land.length ? 'the ground will be reshaped' : '',
        ]
          .filter(Boolean)
          .join(', '),
        commit: () => {
          const done = subway
            ? editor.laySubway(line.tiles, line.alongX)
            : editor.layPipe(line.tiles, line.alongX);
          return done.ok
            ? {
                changed: done.set.size > 0,
                ask: editor.linkOffers(tool, line.tiles),
                note: done.laid
                  ? name +
                    ' laid on ' +
                    plural(done.laid, 'tile', 'tiles') +
                    (done.land.length ? ', the ground reshaped under it' : '')
                  : subway
                    ? 'There is subway there already'
                    : 'There is pipe there already',
                sound: laySound(tool),
              }
            : { changed: false, note: 'Nothing laid: ' + done.why };
        },
      };
    } else if (tool === 'bulldoze' && state.under) {
      // what the view shows is what goes: pipes and the water buildings in the pipes' view, tube
      // and stations in the subway's
      const line = underView() === 'subway' ? editor.lines.subway : editor.lines.pipe;
      const tiles = editor.rectTiles(from[0], from[1], to[0], to[1]);
      const cost = editor.underBulldozeCost(tiles, line);
      const broke = !editor.afford(cost);
      // a building the bulldozer is over is tinted whole, picture and lot, as on the surface
      const nodes = editor.lineNodesOn(line, tiles);
      const marked = new Set([...nodes].map((i) => editor.city.buildings[i]));
      preview = {
        fills: [
          { tiles: [...tiles, ...editor.nodeTiles(nodes)], ...(broke ? TINT.bad : TINT.clear) },
        ],
        marks: broke || !marked.size ? null : (seen) => marked.has(seen.item.ref),
        ghosts: [],
        cost,
        why: broke ? editor.short(cost) : '',
        note:
          stroke && tiles.length > 1
            ? Math.abs(to[0] - from[0]) + 1 + ' x ' + (Math.abs(to[1] - from[1]) + 1)
            : '',
        commit: () => {
          const subway = line === editor.lines.subway;
          const links = broke ? [] : editor.linksGoing(tiles, [subway ? 'subway' : 'pipes'], true);
          return links.length
            ? {
                changed: false,
                note: '',
                question: linkGoneQuestion(editor, links, (keep) =>
                  clearUnder(editor.keeping(tiles, keep)),
                ),
              }
            : clearUnder(tiles);
        },
      };
      // what the underground bulldozer does to the tiles, as a tool's commit gives it back
      const clearUnder = (tiles) => {
        const gone = editor.bulldozeUnder(tiles, line);
        const subway = line === editor.lines.subway;
        const said = [
          gone.buildings
            ? subway
              ? plural(gone.buildings, 'station', 'stations')
              : plural(gone.buildings, 'water building', 'water buildings')
            : '',
          gone.pipes ? plural(gone.pipes, 'tile', 'tiles') + ' of pipe' : '',
          gone.subway ? plural(gone.subway, 'tile', 'tiles') + ' of subway' : '',
        ].filter(Boolean);
        return {
          changed: said.length > 0,
          sound: SOUND.bulldoze,
          note: said.length
            ? said.join(' and ') + (gone.buildings ? ' cleared' : ' taken up')
            : broke
              ? 'Nothing cleared: ' + editor.short(cost)
              : subway
                ? 'No subway there'
                : 'No pipes there',
        };
      };
    } else if (tool === 'zone') {
      const tiles = editor.rectTiles(from[0], from[1], to[0], to[1]);
      const code = state.zoneCode;
      // beyond the game: the clean or farm tag laid with the zone (null: the game's way)
      const tag = state.zoneTag;
      // the tiles the zone takes once the ground is levelled (a tile left sloped keeps none)
      const good = editor.zonePlan(tiles, code, tag).todo;
      const taken = new Set(good.map(([x, y]) => y * editor.N + x));
      const rgb = (taggedRGB(code, tag) || ZONE_RGB[code] || [200, 205, 220]).join(', ');
      const cost = editor.zoneCost(tiles, code, false, tag);
      // the airport's zone comes with its year (sim/advisers/inventions.js)
      const early = editor.notYet('zone:' + code);
      const broke = !!early || !editor.afford(cost);
      preview = {
        fills: [
          {
            tiles: good,
            ...(broke
              ? TINT.bad
              : { fill: 'rgba(' + rgb + ', 0.75)', line: 'rgba(255, 255, 255, 0.55)' }),
          },
          {
            tiles: tiles.filter(
              ([x, y]) =>
                !taken.has(y * editor.N + x) &&
                (!editor.canZone(x, y, code) ||
                  (code > 0 &&
                    (editor.city.zoneAt(x, y) !== code ||
                      (tag !== null && editor.city.zoneTagAt(x, y) !== tag)))),
            ),
            ...TINT.skip,
          },
        ],
        ghosts: [],
        cost,
        why: early
          ? early[0].toUpperCase() + early.slice(1)
          : !good.length
            ? tiles.length === 1 && editor.canZone(from[0], from[1], code)
              ? 'A zone clicked onto one tile needs flat ground'
              : editor.zoneTiles(tiles, code, tag).length
                ? 'Zones need flat ground: this slope is too steep to level'
                : 'Zones need empty dry land'
            : broke
              ? editor.short(cost)
              : '',
        note: stroke ? Math.abs(to[0] - from[0]) + 1 + ' x ' + (Math.abs(to[1] - from[1]) + 1) : '',
        commit: () => {
          const count = editor.zone(tiles, code, tag);
          return {
            changed: count > 0,
            sound: code ? SOUND.zone : SOUND.dezone,
            note: count
              ? plural(count, 'tile', 'tiles') + (code ? ' zoned' : ' unzoned')
              : early
                ? 'Nothing zoned: ' + early
                : broke
                  ? 'Nothing zoned: ' + editor.short(cost)
                  : 'Nothing to change there',
          };
        },
      };
    } else if (tool === 'trees') {
      const tiles = editor.rectTiles(from[0], from[1], to[0], to[1]);
      const good = tiles.filter((q) => editor.canPlant(q[0], q[1]));
      const cost = editor.plantCost(tiles);
      const broke = !editor.afford(cost);
      preview = {
        fills: [
          { tiles: good, ...(broke ? TINT.bad : TINT.good) },
          { tiles: tiles.filter((q) => !editor.canPlant(q[0], q[1])), ...TINT.skip },
        ],
        ghosts: [],
        cost,
        why: !good.length ? 'Trees need empty dry land' : broke ? editor.short(cost) : '',
        note: stroke ? Math.abs(to[0] - from[0]) + 1 + ' x ' + (Math.abs(to[1] - from[1]) + 1) : '',
        commit: () => {
          const count = editor.plant(tiles);
          return {
            changed: count > 0,
            // a held sound, sent step by step by the page (sound/tool-sounds.js)
            sound: 0,
            held: 'trees',
            note: count
              ? 'Trees planted on ' + plural(count, 'tile', 'tiles')
              : broke
                ? 'Nothing planted: ' + editor.short(cost)
                : 'No room for trees there',
          };
        },
      };
    } else if (TERRAIN_TOOLS[tool]) {
      preview = terrainPreview(tool, from, to);
    } else if (tool === 'building') {
      preview = state.item
        ? placing(state.item, to)
        : {
            fills: [],
            ghosts: [],
            why: 'Choose a building from the list first',
            note: '',
            commit: () => ({ changed: false, note: 'Choose a building from the list first' }),
          };
    } else if (tool === 'bulldoze') {
      const tiles = editor.rectTiles(from[0], from[1], to[0], to[1]);
      const cost = editor.bulldozeCost(tiles);
      const broke = !editor.afford(cost);
      // The game tints a building the bulldozer is over whole, picture and lot, and every
      // building and tree a drag touches (Longplay #1, part 6 at 11:12 and part 5 at 1:37): the
      // tiles of the stretch are tinted, each building's own tiles with them, and the pictures.
      const going = editor.goingUnder(tiles);
      // a tile of highway is marked on its roadway, which is what would go
      preview = {
        fills: [{ tiles: going.tiles, ...(broke ? TINT.bad : TINT.clear), deck: true }],
        marks: broke
          ? null
          : (seen) =>
              going.buildings.has(seen.item.ref) ||
              (!!seen.item.at && going.trees.has(seen.item.at[1] * editor.N + seen.item.at[0])),
        ghosts: [],
        cost,
        why: broke ? editor.short(cost) : '',
        note:
          stroke && tiles.length > 1
            ? Math.abs(to[0] - from[0]) + 1 + ' x ' + (Math.abs(to[1] - from[1]) + 1)
            : '',
        commit: () => {
          const clear = (keep) => {
            const count = editor.bulldoze(tiles, keep);
            return {
              changed: count > 0,
              sound: SOUND.bulldoze,
              note: count
                ? plural(count, 'thing', 'things') + ' cleared'
                : broke
                  ? 'Nothing cleared: ' + editor.short(cost)
                  : keep && keep.size
                    ? 'Nothing cleared: the connection stays'
                    : 'Nothing to clear there',
            };
          };
          const links = broke ? [] : editor.linksGoing(tiles);
          return links.length
            ? { changed: false, note: '', question: linkGoneQuestion(editor, links, clear) }
            : clear(null);
        },
      };
    }
  }
  return preview;
}

// The city was changed by a tool: the simulation and what moves on it look again, and the picture
// is made again.
export function cityChanged() {
  state.unsaved = true;
  if (state.sim && state.sim.ready) {
    state.sim.survey();
  }
  if (state.motion) {
    state.motion.survey();
  }
  state.scenes.clear();
  setScene();
}
