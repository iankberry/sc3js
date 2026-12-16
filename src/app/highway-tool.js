// The Highway tool in the page: what the stretch under the pointer would lay and cost, the
// engineers' question for a tunnel, and the on-ramp the tool places with one click.
import { BRIDGE_ASK, money } from '../edit/tables.js';
import { laySound } from '../sound/one-shots.js';
import { state } from './state.js';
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

// What the Highway tool lays, as [state.highwayKind, the menu's words].
export const HIGHWAY_KINDS = [
  [0, 'Highway'],
  [1, 'On-ramp'],
];

// The pieces of a plan as the preview draws them, faintly, where they would stand.
const ghostsOf = (plan, N) =>
  plan.ok
    ? [...plan.set]
        .filter((entry) => entry[1])
        .map(([k, piece]) => ({
          typ: 0xa317745f,
          id: piece.id,
          x: k % N,
          y: (k - (k % N)) / N,
          w: 1,
          d: 1,
          rot: piece.rot,
          z: piece.z,
        }))
    : [];

// 'a tunnel under 12 tiles': what a highway tunnel hides in each lane
const highwayTunnelWords = (offer) => 'a tunnel under ' + plural(offer.count, 'tile', 'tiles');

// 'Highway laid on 24 tiles, with a highway bridge over 6': what a finished plan did
function highwayNote(line, plan) {
  const bridges = (plan.bridges || [])
    .map((bridge) => 'a ' + bridge.name + ' over ' + bridge.tiles)
    .join(' and ');
  return (
    'Highway laid on ' +
    plural(line.tiles.length, 'tile', 'tiles') +
    (bridges ? ', with ' + bridges : '') +
    (plan.land && plan.land.length && !bridges ? ', the ground reshaped under it' : '')
  );
}

// The sound of a highway that has been laid: the bridge's where it crossed water.
const highwaySound = (done) => laySound('highway', { bridge: (done.bridges || []).length > 0 });

// The engineers' question for a highway the game would offer a tunnel for, with what each answer
// does: the tunnel and the highway to it, or the highway alone, which then has to go over the hill.
function highwayTunnelQuestion(editor, line, offer) {
  return {
    text:
      'The engineers can bore ' +
      highwayTunnelWords(offer) +
      ' here.  Do you want to construct a tunnel' +
      (offer.cost ? ' for ' + money(offer.cost) : '') +
      '?',
    yes: 'Build the tunnel',
    no: 'No tunnel',
    onYes: () => {
      const done = editor.layHighwayTunnel(line);
      return done && done.ok
        ? {
            changed: true,
            cost: done.cost,
            ask: editor.linkOffers('highway', [
              ...line.tiles,
              ...done.tunnel.tile(done.tunnel.count + 4),
            ]),
            note: highwayNote(line, done) + ', with ' + highwayTunnelWords(done.tunnel),
            sound: laySound('highway', { tunnel: true }),
          }
        : {
            changed: false,
            note: 'No tunnel built: ' + (done ? done.why : 'the ground has changed'),
          };
    },
    onNo: () => {
      const done = editor.layHighway(line);
      return done.ok
        ? {
            changed: done.set.size > 0,
            cost: done.cost,
            ask: editor.linkOffers('highway', line.tiles),
            note: highwayNote(line, done),
            sound: highwaySound(done),
          }
        : { changed: false, note: 'No tunnel, and nothing laid: ' + done.why };
    },
  };
}

// The engineers' question for a highway that crosses water, as the game asks it, with what each
// answer does: the highway with its bridge, or nothing at all.
function highwayBridgeQuestion(editor, line, plan) {
  return {
    text: bridgeAsk(BRIDGE_ASK, plan),
    yes: BRIDGE_ASK.yes,
    no: BRIDGE_ASK.no,
    onYes: () => {
      const done = editor.layHighway(line);
      return done.ok
        ? {
            changed: done.set.size > 0,
            cost: done.cost,
            ask: editor.linkOffers('highway', line.tiles),
            note: highwayNote(line, done),
            sound: highwaySound(done),
          }
        : { changed: false, note: 'Nothing laid: ' + done.why };
    },
    onNo: () => ({ changed: false, note: 'Nothing laid: the engineers were told not to build' }),
  };
}

// What the on-ramp would do with its first tile under the pointer.
function rampPreview(to) {
  const editor = state.editor;
  const N = editor.N;
  const plan = editor.planRamp(to[0], to[1]);
  const tiles = plan.ramp ? plan.ramp.tiles : [to];
  return {
    fills: [
      {
        tiles: (plan.ok ? tiles : plan.bad.map(([x, y]) => [x, y])).filter(([x, y]) =>
          editor.inside(x, y),
        ),
        ...(plan.ok ? TINT.good : TINT.bad),
      },
    ],
    ghosts: ghostsOf(plan, N),
    land: landOf(plan),
    cost: plan.cost,
    why: plan.why,
    note: plan.ok ? (plan.ramp ? 'On-ramp' : 'Interchange') : '',
    commit: () => {
      const done = editor.layRamp(to[0], to[1]);
      return done.ok
        ? {
            changed: true,
            note: done.ramp
              ? 'On-ramp built'
              : 'A quarter of the interchange built: the on-ramp goes in each of its four corners',
            sound: laySound('highway'),
          }
        : { changed: false, note: 'Not built: ' + done.why };
    },
  };
}

// What the Highway tool would do for the stretch from one tile to another (the same tile twice
// for the block under the pointer).
export function highwayPreview(from, to) {
  const editor = state.editor;
  const N = editor.N;
  if (state.highwayKind) {
    return rampPreview(to);
  }
  const line = editor.highwayLine(from[0], from[1], to[0], to[1]);
  // a highway that stops on the foot of a steep hill: the tunnel the engineers would offer, if it
  // can be bored
  const offered = editor.planHighwayTunnel(line);
  const bored = offered && offered.ok ? offered : null;
  const plan = bored || editor.planHighway(line);
  const badAt = new Set(plan.bad.map((q) => q[1] * N + q[0]));
  const shown = bored
    ? [...line.tiles, ...[0, 1, 2, 3, 4].flatMap((t) => bored.tunnel.tile(bored.tunnel.count + t))]
    : line.tiles;
  const bridges = (plan.bridges || []).map((bridge) => 'a bridge over ' + bridge.tiles);
  return {
    // where the line runs along highway that stands already, its tiles are marked on the roadway
    fills: [
      {
        tiles: shown.filter((q) => !badAt.has(q[1] * N + q[0])),
        ...(plan.ok || plan.bad.length ? TINT.good : TINT.bad),
        deck: true,
      },
      { tiles: plan.bad.filter((q) => editor.inside(q[0], q[1])), ...TINT.bad, deck: true },
    ],
    cost: plan.cost,
    ghosts: ghostsOf(plan, N),
    land: landOf(plan),
    why: plan.why,
    note: [
      plural(line.tiles.length, 'tile', 'tiles'),
      bored ? 'the engineers offer ' + highwayTunnelWords(bored.tunnel) : '',
      ...(bored ? [] : bridges),
      !bored && plan.ok && plan.land.length && !bridges.length ? 'the ground will be reshaped' : '',
    ]
      .filter(Boolean)
      .join(', ')
      .concat(!bored && offered ? ' (no tunnel: ' + offered.why + ')' : ''),
    commit: () => {
      // the game asks before it bores a tunnel; "no" lays the highway over the hill
      if (bored) {
        return {
          changed: false,
          note: '',
          question: highwayTunnelQuestion(editor, line, bored.tunnel),
        };
      }
      // a tunnel the engineers offer and give up as they shape its mouths: the question, and on
      // "yes" the Engineer's Report that says so (SIMNTWRK.DLL 0x1001d6d5, string 0x284); either
      // way the highway then goes over the hill, as the road's does
      if (tunnelGivenUp(editor, offered)) {
        return {
          changed: false,
          note: '',
          question: {
            ...highwayTunnelQuestion(editor, line, offered.tunnel),
            onYes: () => ({
              changed: false,
              note: '',
              question: engineerReport(ENGINEER_REPORT.tunnel, () =>
                highwayOverHill(editor, line, plan),
              ),
            }),
            onNo: () => highwayOverHill(editor, line, plan),
          },
        };
      }
      return highwayOverHill(editor, line, plan);
    },
  };
}

// A highway laid over the hill, as the click lays it where no tunnel is bored: a bridge given up
// or one the city cannot pay for is reported, a bridge is asked about, the rest is laid.
function highwayOverHill(editor, line, plan) {
  // a bridge given up, or one the city cannot pay for: the Engineer's Report says so
  const report = refusalReport(editor, plan);
  if (report) {
    return { changed: false, note: '', question: report };
  }
  // and before it builds a bridge; "no" lays nothing
  if (plan.ok && plan.bridges && plan.bridges.length) {
    return {
      changed: false,
      note: '',
      question: highwayBridgeQuestion(editor, line, plan),
    };
  }
  const done = editor.layHighway(line);
  return done.ok
    ? {
        changed: done.set.size > 0,
        ask: editor.linkOffers('highway', line.tiles),
        note: done.set.size ? highwayNote(line, done) : 'There is highway there already',
        sound: highwaySound(done),
      }
    : { changed: false, note: 'Nothing laid: ' + done.why };
}
