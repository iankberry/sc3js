// The colours a tool marks tiles in and two small things every tool's words use.  Apart from the
// tools themselves (tool-preview.js, highway-tool.js) so that each can import the other's work.
import { DISCONTINUED, money } from '../edit/tables.js';
import { HIGHWAY_DAMAGE } from '../edit/highway-tunnels.js';
import { TUNNEL_DAMAGE } from '../edit/tunnels.js';

// What a tool would do to a tile: lay or build (the game's teal), cannot, clear, or pass over.
export const TINT = {
  good: { fill: 'rgba(16, 122, 153, 0.72)', line: 'rgba(150, 225, 245, 0.9)' }, // the game's teal
  bad: { fill: 'rgba(245, 80, 80, 0.5)', line: 'rgba(255, 190, 190, 0.95)' },
  // the bulldozer's: the same teal with no lines between the tiles, as on film
  clear: { fill: 'rgba(16, 122, 153, 0.72)', line: 'rgba(16, 122, 153, 0)' },
  skip: { fill: 'rgba(160, 165, 180, 0.22)', line: 'rgba(200, 205, 220, 0.5)' },
};

// A count with its noun: "1 tile", "12 tiles".
// The corners a plan reshapes, as [index into city.land, height] (a Map in some plans): a preview carries them as `land`
// so that its pieces and tint are drawn on the ground they will lie on (Scene.onLand).
export const landOf = (plan) => (plan.ok && plan.land) || [];

export const plural = (n, one, many) => n.toLocaleString() + ' ' + (n === 1 ? one : many);

// The Engineer's Report with one button: a message, not a question.  SIMNTWRK.DLL puts it up
// through its slot 0x140 (0x10006018) with no figure (style 2, built at 0x10006727: the tick alone
// at the right, no Yes or No), each a window text (SC3StringsWindow, title 0x252):
//   0x2e0 the city cannot pay for a bridge or a power line's platforms (0x1000150f; the highway's
//         0x10002ada) or a connection to a neighbour (0x10008d04, 0x10008fd1), in place of the
//         question;
//   0x285 a bridge given up for what stands round it (0x1000264a, 0x100040fe);
//   0x284 a tunnel given up as its mouths are shaped (0x1001c9f9; the highway's 0x1001d6d5).
// `then()` gives what follows once it is put away, as a tool's commit does.
export const ENGINEER_REPORT = {
  funds: 0x2e0,
  bridge: 0x285,
  tunnel: 0x284,
};
const REPORT_WORDS = {
  [ENGINEER_REPORT.funds]: "The city's current funds are insufficient to complete construction.",
  [ENGINEER_REPORT.bridge]:
    'Bridge construction was discontinued due to possible structural damage to surrounding buildings.',
  [ENGINEER_REPORT.tunnel]:
    'Tunnel construction was discontinued due to possible damage to above ground structures.',
};
const NOTHING = () => ({ changed: false, note: '' });
export const engineerReport = (number, then = NOTHING) => ({
  text: REPORT_WORDS[number],
  words: { title: 0x252, text: number },
  onOk: then,
});

// The report the game puts up for a line refused at the click, or null: a bridge given up for
// what stands round it, or a bridge (or a power line's platforms) the city cannot pay for (the
// game's test is the bridge's own price against the funds; a line it can pay the bridge for and
// not the rest is refused with the sound for no money, as before).
export function refusalReport(editor, plan) {
  if (plan.ok) {
    return null;
  }
  if (plan.bad && plan.bad.some((q) => q[2] === DISCONTINUED)) {
    return engineerReport(ENGINEER_REPORT.bridge);
  }
  if (plan.bridges && plan.bridges.length && plan.bridgeCost && !editor.afford(plan.bridgeCost)) {
    return engineerReport(ENGINEER_REPORT.funds);
  }
  return null;
}

// Whether a tunnel the engineers offer was given up as its mouths were shaped (the game asks
// first, then says so: TUNNEL-NOTES.md, steps 4 and 5).  A highway's the same (SIMNTWRK.DLL
// 0x1001d6d5: the corner setter's refusal, string 0x284).
export const tunnelGivenUp = (editor, offered) =>
  !!offered &&
  !offered.ok &&
  offered.bad.some((q) => q[2] === TUNNEL_DAMAGE || q[2] === HIGHWAY_DAMAGE) &&
  editor.afford(offered.tunnel.cost);

// The words of the engineers' question for a plan that holds a bridge: the game's own, with the
// price of the bridge alone, which is the figure the game names.  `words` is { ask, unpriced }.
export const bridgeAsk = (words, plan) =>
  plan.bridgeCost === null || plan.bridgeCost === undefined
    ? words.unpriced
    : words.ask.replace('%s', money(plan.bridgeCost));
