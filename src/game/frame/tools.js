// The tools of the game's toolbar on this page: what each of the toolbar's commands picks up, the
// stroke of the tool in hand under the pointer, and what its click does.  The work itself is the
// shared code's (app/tool-preview.js), the same the viewer's bar uses.
//
// A command is known by the number it sends (MenuItem.INI; the same numbers the keyboard's
// shortcuts send, game/keys.js).  Those the page has no tool for yet stay grey on the toolbar,
// as the game greys a button: the windows of later stages (docs/ui/INTERFACE-NOTES.md).
import { playSound, soundEvent, toolSounds } from '../../app/audio.js';
import { extensionOn } from '../../app/extensions.js';
import { pictureUnder, tileUnder } from '../../app/pick.js';
import { state, underView } from '../../app/state.js';
import { UNDER_TOOLS, cityChanged, isSticky, toolPreview } from '../../app/tool-preview.js';
import { ENGINEER_REPORT, engineerReport } from '../../app/tool-marks.js';
import { setScene } from '../../app/view.js';
import { NETS, money } from '../../edit/tables.js';
import { SIGN, messageBox } from '../../gameui/message.js';
import { viewXY } from '../../render/rotation.js';
import { SOUND_EVENT } from '../../sound/engine.js';
import { SOUND, linkSound } from '../../sound/one-shots.js';
import { toolOutcome } from '../../sound/tool-sounds.js';
import { showQuery } from './query-window.js';
import { deskAt, ui } from '../screen.js';
import { placedNews } from '../news/ticker.js';
import { changeMade } from './undo.js';

const zone = (zoneCode, pointer) => ({ tool: 'zone', zoneCode, pointer });

// Beyond the game (app/extensions.js, 'zones'): the clean industry and farm zones, added to the
// toolbar's list of industrial zones while the extension is on (game/frame/toolbar.js).  Each is a
// zone of the game's with a tag (city/extension-overlay.js TAG: 1 clean, 2 farm), the words of its
// row on the list (ours), and a number to send of our own, which no command of the game's list
// sends.
export const EXTENSION_ZONES = [
  { sends: 0x5c3e0c01, zoneCode: 9, tag: 1, text: 'Light Clean Industry' },
  { sends: 0x5c3e0c02, zoneCode: 10, tag: 1, text: 'Medium Clean Industry' },
  { sends: 0x5c3e0c03, zoneCode: 11, tag: 1, text: 'Dense Clean Industry' },
  { sends: 0x5c3e0c04, zoneCode: 9, tag: 2, text: 'Farms' },
];

// The game's industrial zones, which lay the tag 0 (the game's own zone) while the extension is on,
// so that they turn a clean or farm zone back into a plain one.
const INDUSTRIAL_CODES = [9, 10, 11];

// The game's pointers for its three industrial zones, by zone code.
const INDUSTRIAL_POINTER = {
  9: 'zone ind low cursor',
  10: 'zone ind med cursor',
  11: 'zone ind high cursor',
};

// A building by its kind and, where the game's menu names one of several, its record (the parks:
// edit/tables.js, PARK_MENU).
const build = (fam, pointer, id) => ({ tool: 'building', fam, id, pointer });

// What each command picks up, by the number it sends: the viewer's tool, what it is set to, and
// the game's own pointer for it (a file of Apps/Res/UI/Shared/Cursors, by its name).
const TOOL_FOR = {
  // Landscape
  0x4253ec3f: { tool: 'trees', pointer: 'plant tree cursor' },
  0xe3166801: { tool: 'bulldoze', pointer: 'demolish clear cursor' },
  0x825ad7f6: { tool: 'raise', pointer: 'raise terrain cursor' },
  0xc25ad94f: { tool: 'lower', pointer: 'lower terrain cursor' },
  0x825ad954: { tool: 'level', pointer: 'level terrain cursor' },
  0x02e763c1: { tool: 'water', pointer: 'paint water cursor' },
  // Zone
  0x42e88586: zone(1, 'zone res low cursor'),
  0x02e88915: zone(2, 'zone res med cursor'),
  0xa2e8893b: zone(3, 'zone res high cursor'),
  0x02e88949: zone(5, 'zone com low cursor'),
  0xa2e8895a: zone(6, 'zone com med cursor'),
  0x02e88968: zone(7, 'zone com high cursor'),
  0xc2e8898f: zone(9, 'zone ind low cursor'),
  0xa2e8899d: zone(10, 'zone ind med cursor'),
  0x02e889aa: zone(11, 'zone ind high cursor'),
  0xc2e889b6: zone(17, 'zone landfill cursor'),
  0x02e889c4: zone(15, 'zone sea ports cursor'),
  0xe2e889d4: zone(14, 'zone air ports cursor'),
  0x82e88c9c: zone(0, 'de-zone cursor'),
  // beyond the game, with the pointer of the game's zone of the same density
  ...Object.fromEntries(
    EXTENSION_ZONES.map((one) => [
      one.sends,
      {
        ...zone(one.zoneCode, INDUSTRIAL_POINTER[one.zoneCode]),
        tag: one.tag,
        extension: 'zones',
      },
    ]),
  ),
  // Transportation
  0xc2b5de77: { tool: 'road', pointer: 'road' },
  0x42b5de86: { tool: 'highway', highwayKind: 0, pointer: 'avenue' },
  0x02b5debb: { tool: 'highway', highwayKind: 1, pointer: 'onramp cursor' },
  0x02ff04fe: build(12210, 'bus stop'),
  0x42b5de98: { tool: 'rail', pointer: 'rail road' },
  0x22ff058f: build(12230, 'train station'),
  0xc2b5dea6: { tool: 'subway', subwayKind: 0, pointer: 'subway tube' },
  0x62ff059b: { tool: 'subway', subwayKind: 12360, pointer: 'subway station' },
  0x22ff0521: { tool: 'subway', subwayKind: 12361, pointer: 'subway rail connect cursor' },
  // Utilities
  0x42c2f8bf: { tool: 'power', pointer: 'power lines cursor' },
  0x22c2f8c5: { tool: 'pipe', pointer: 'water pipes cursor' },
  // Civic
  0x42ff052f: build(13130, 'police cursor'),
  0x22ff053f: build(13881, 'jail cursor'),
  0x22ff054c: build(13002, 'fire cursor'),
  0xe2ff0555: build(13310, 'hospital cursor'),
  0xc2ff0563: build(13010, 'school cursor'),
  0xc2ff0571: build(13873, 'college cursor'),
  0xc2ff057a: build(14130, 'library cursor'),
  0x62ff0585: build(14140, 'museum cursor'),
  0x02ff05aa: build(14311, 'small park cursor', 0xd),
  0x82ff05b7: build(14312, 'big park cursor', 0xd5),
  0x22ff05f3: build(14316, 'fountain cursor', 0x234e),
  0x22ff05ea: build(14315, 'pond cursor', 0x234c),
  0xc2ff05e0: build(14314, 'playground cursor', 0x234b),
  0x42ff05c2: build(14430, 'marina cursor', 0xf8),
  0x22ff05ca: build(14450, 'zoo cursor', 0xda),
  0x62ff05d1: build(14313, 'ballpark cursor', 0xd7),
  // Emergency: the three dispatch tools (SC3U.exe makes each at 0x41154d, 0x411561, 0x411753),
  // with the pointers SIMSPR.DLL names for them
  0x229a528c: { tool: 'dispatch', pointer: 'dispatch firefighters cursor' },
  0x029a52dd: { tool: 'police', pointer: 'dispatch police cursor' },
  0xa5354652: { tool: 'duster', pointer: 'dispatch plane cursor' },
};

// The dispatch tools, and when the game lets each be used: Dispatch Firefighters and Dispatch
// Police while any emergency is on, Dispatch Crop Dusters while locusts swarm (SIMDSTR.DLL
// 0x10007e6e turns them on as a disaster registers, the crop dusters for a plague only).  Their
// click is game/frame/emergency.js's.
export const DISPATCH = {
  dispatch: (sim) => sim.emergencyOn(),
  police: (sim) => sim.emergencyOn(),
  duster: (sim) => sim.dustersWanted(),
};

// The game's pointer for its Query tool, and the one over the city with no tool in hand at all: a
// small cross in corner brackets (the view's own pointer, SIMSPR.DLL; a click then brings the
// place under it to the middle).
const QUERY_POINTER = 'query cursor';

const NO_TOOL_POINTER = 'center cursor';

// The command of the game's list that picks up the bulldozer, which Alt lends.
const BULLDOZER = 0xe3166801;

// The tool in hand: the number its command sends (0 for none, and for Query, which no command of
// the list sends for) and what TOOL_FOR says of it; whether it is Query (`asks`); how many times
// the city has been changed from this page, for whatever shows the city (the small map); and who
// is told when the tool in hand changes (the toolbar).
const hand = { sends: 0, param: 0, spec: null, asks: false, edits: 0, watchers: [] };

// What was in hand when Ctrl or Alt was pressed, to be given back when the key is let go; null
// while neither is held.
let lent = null;

// Has `changed()` called whenever the tool in hand changes.
export function watchTool(changed) {
  hand.watchers.push(changed);
}

// The number the tool in hand's command sends, or 0.
export const inHand = () => hand.sends;

// Whether Query is the tool in hand: a click on the city then asks about what is under it.
export const asking = () => hand.asks;

// Whether the tool in hand came from this command of the game's list.  A building picked in one
// of the building windows came from the command with that window's parameter: the five send the
// same number.
export const holding = (command) =>
  !!command &&
  hand.sends !== 0 &&
  hand.sends === command.sends >>> 0 &&
  (!hand.param || hand.param === command.param >>> 0);

// The game's pointer for the tool in hand.
export const toolPointer = () =>
  hand.spec ? hand.spec.pointer : hand.asks ? QUERY_POINTER : NO_TOOL_POINTER;

// How many changes this page has made to the city.
export const cityEdits = () => hand.edits;

// The catalogue's entry a building command places, or null.
function itemFor(spec) {
  const editor = state.editor;
  return (
    (editor &&
      editor
        .catalogue()
        .find((item) => item.fam === spec.fam && (spec.id === undefined || item.id === spec.id))) ||
    null
  );
}

// What waits on an adviser's invention for a command (sim/advisers/inventions.js): the building's
// kind, or the tool ('subway', 'highway', 'zone:14').
function inventionKey(spec) {
  if (spec.tool === 'building') {
    return spec.fam;
  }
  if (spec.tool === 'subway') {
    return spec.subwayKind || 'subway';
  }
  return spec.tool === 'zone' ? 'zone:' + spec.zoneCode : spec.tool;
}

// Whether the page can do what a command sends: it has a tool for it, the game's files have what
// the tool needs, and it has been invented (the game greys the menu's item until then).
export function canDo(sends) {
  const spec = TOOL_FOR[sends];
  const editor = state.editor;
  if (!spec || !editor) {
    return false;
  }
  const tool = spec.tool;
  // a tool beyond the game while its extension is off
  if (spec.extension && !extensionOn(spec.extension)) {
    return false;
  }
  if (DISPATCH[tool]) {
    return !!(state.sim && state.sim.ready && DISPATCH[tool](state.sim));
  }
  if (editor.notYet(inventionKey(spec))) {
    return false;
  }
  return !(
    (NETS[tool] && !editor.ready) ||
    (tool === 'pipe' && !editor.pipeReady) ||
    (tool === 'subway' && !editor.subwayReady) ||
    (tool === 'highway' && !(editor.ready && editor.highwayData())) ||
    (tool === 'building' && !itemFor(spec))
  );
}

// Puts the view where a tool works: pipes and the subway are laid under the ground, each in its
// own view, as in the game; everything else on the surface; zones with the zones' colours on.
// The two stations are put down on the surface or in the subway's view, wherever the city is
// shown when one is picked, and only the pipes' view goes back to the surface: the game's
// station tool works in views 0 and 1 (SIMGEOM.DLL 0x10009f07) and asks for the surface only
// from another view (its Execute, 0x10009c2b), where a plain building always asks (0x1000956b).
function viewFor(tool, station = false) {
  const view = tool === 'pipe' ? 'pipes' : tool === 'subway' && !station ? 'subway' : '';
  let changed = false;
  if (station) {
    if (underView() === 'pipes') {
      state.under = false;
      changed = true;
    }
  } else if (view ? underView() !== view : state.under && !UNDER_TOOLS[tool]) {
    state.under = !!view;
    state.underKind = view || state.underKind;
    changed = true;
  }
  if (tool === 'query' && state.under) {
    state.under = false;
    changed = true;
  }
  if (tool === 'zone' && !state.zones) {
    state.zones = true;
    changed = true;
  }
  if (changed && state.city) {
    setScene();
  }
}

// Takes the price away from beside the pointer.
function noTag() {
  if (ui.desk) {
    ui.desk.setTag('');
  }
}

// What a command does at once, where it picks up no tool (the Settings menu's Save, Load and
// Exit): by the number it sends and the parameter that goes with it, since several commands send
// the same number.  file-commands.js fills it.  Each is { run, can }: `can`, where given, says
// whether it can be done now (the game greys it otherwise: the Emergency menu's Go To Disaster).
const acts = new Map();

const actKey = (sends, param) => (sends >>> 0) + ':' + (param >>> 0);

// Says what a command does at once, and when it can (always, without `can`).
export function onCommand(sends, param, run, can = null) {
  acts.set(actKey(sends, param), { run, can });
}

// What a number sent with a parameter does at once, if it can now, or null.
function actOf(sends, param) {
  const act = acts.get(actKey(sends, param));
  return act && (!act.can || act.can()) ? act.run : null;
}

// What a command of the game's list does at once, or null: it picks a tool up, the page cannot
// do it yet, or it cannot be done now.
export const actFor = (command) => (command && actOf(command.sends, command.param)) || null;

// Whether a command of the game's list is one done at once, whether or not it can be now.
export const actsAtOnce = (command) => !!command && acts.has(actKey(command.sends, command.param));

// Does at once what a number sent with a parameter asks for.  Returns whether it was done.
export function runCommand(sends, param = 0) {
  const run = actOf(sends, param);
  if (run) {
    run();
  }
  return !!run;
}

// Picks up the tool a command sends for, or puts the tool in hand away (no number, or one the
// page cannot do): nothing is then in hand, as in the game after Esc.
export function takeTool(sends = 0) {
  const spec = sends && canDo(sends) ? TOOL_FOR[sends] : null;
  lent = null;
  hold(spec ? sends : 0, 0, spec, spec && spec.tool === 'building' ? itemFor(spec) : null);
}

// Takes up the game's Query tool, as the round question mark on the information bar does
// (SIMUI.DLL 0x10026973): whatever was in hand is put away.
export function takeQuery() {
  lent = null;
  hold(0, 0, null, null, true);
}

// Lends Query ('query') or the bulldozer for as long as a key is held, as the game does with
// Ctrl and Alt (SIMSPR.DLL 0x10049265): what was in hand comes back with giveBack().  Nothing
// happens while a tool is already lent.
export function lend(what) {
  if (lent) {
    return;
  }
  const was = { sends: hand.sends, param: hand.param, spec: hand.spec, asks: hand.asks };
  was.item = state.item;
  if (what === 'query') {
    takeQuery();
  } else {
    takeTool(BULLDOZER);
  }
  lent = was;
}

// Gives back what was in hand before a tool was lent.  Returns whether one was.
export function giveBack() {
  if (!lent) {
    return false;
  }
  const was = lent;
  lent = null;
  hold(was.sends, was.param, was.spec, was.item, was.asks);
  return true;
}

// Whether a tool is lent just now.
export const lending = () => !!lent;

// Picks up a building chosen in one of the building windows (game/buildings/building-window.js):
// the catalogue's entry, the game's pointer for it, and the command and parameter of the toolbar
// button that opened the window, whose button then shows as down.  With `once` the tool is put
// away when the building has been placed, as the game does with a landmark or a reward.
export function takeBuilding(item, pointer, sends, param, once = false) {
  lent = null;
  hold(sends, param, { tool: 'building', fam: item.fam, id: item.id, pointer, once }, item);
}

// Puts a tool in hand (or none: `spec` null; `asks` then says whether Query is), with the
// building it places if it places one.
function hold(sends, param, spec, item, asks = false) {
  hand.sends = spec ? sends >>> 0 : 0;
  hand.param = spec ? param >>> 0 : 0;
  hand.spec = spec;
  hand.asks = !spec && asks;
  state.tool = spec ? spec.tool : 'query';
  state.stroke = null;
  state.preview = null;
  state.hover = null;
  state.qb = null;
  if (spec) {
    state.zoneCode = spec.zoneCode === undefined ? state.zoneCode : spec.zoneCode;
    // beyond the game: the tag the zone lays (null, the game's way, leaves tags as they are)
    state.zoneTag =
      spec.tool !== 'zone'
        ? null
        : spec.tag !== undefined
          ? spec.tag
          : extensionOn('zones') && INDUSTRIAL_CODES.includes(spec.zoneCode)
            ? 0
            : null;
    state.subwayKind = spec.subwayKind || 0;
    state.highwayKind = spec.highwayKind || 0;
    state.item = item;
  }
  // Query looks at whatever is shown, under the ground too; anything else has a view of its own
  if (!hand.asks) {
    viewFor(state.tool, state.tool === 'subway' && !!state.subwayKind);
  }
  noTag();
  state.dirty = true;
  for (const changed of hand.watchers) {
    changed();
  }
}

// A price as the game writes it, with its own sign for money: the game's fonts draw '$' (0x24) as
// the simoleon, and their '§' (0xa7) is another letter (docs/ui/ORDINANCES-NOTES.md).
export const gameMoney = (amount) =>
  (amount < 0 ? '-$' : '$') + Math.abs(amount).toLocaleString('en-US');

// The tile the tool in hand works on at a point of the canvas.  The bulldozer and the Highway
// tool's line take the piece of highway whose picture is there: its roadway is drawn a tile's
// diagonal above the ground it stands on (the viewer's rule, ui/input.js).
function toolTile(x, y) {
  const ground = tileUnder(x, y);
  const scene = state.scene;
  const byPicture = state.tool === 'bulldoze' || (state.tool === 'highway' && !state.highwayKind);
  const item = byPicture && scene && !state.under ? pictureUnder(x, y) : null;
  if (!item || !item.tile) {
    return ground;
  }
  const view = ground ? viewXY(scene.N, scene.rot, ground[0], ground[1], false) : null;
  return view && view[0] + view[1] > item.row ? ground : item.tile;
}

// Works the preview out again and puts its price beside the pointer at (x, y) of the canvas.  A
// price the city cannot pay stays on show beside the red outline, as the game's does: its tools
// put the cost in the pointer's label whether or not the funds cover it (SIMRCI.DLL 0x1000b931
// for the zones, SIMNTWRK's path cost for the lines), and the funds test only refuses the drag.
function show(x, y) {
  state.preview = toolPreview();
  state.dirty = true;
  const preview = state.preview;
  if (ui.desk) {
    const cost = preview ? preview.cost : 0;
    const broke = cost > 0 && state.editor && !state.editor.afford(cost);
    const price = cost > 0 && (!preview.why || broke) ? gameMoney(cost) : '';
    ui.desk.setTag(price, ...deskAt(x, y));
  }
}

// The tools that do their work at every move of the mouse while the button is held, on the tile
// under the pointer, and once more where the button comes up: Raise and Lower Terrain, Place
// Water and Plant Trees.  SIMDIRT.DLL's tools do nothing as the button goes down (0x44), work at
// the point under the pointer at each move with the button held (0x1001c514 calls 0x4c) and again
// as it comes up (0x48), so a click raises a tile one step and a drag raises every tile it passes,
// the longer over one the higher.  Plant Trees (SIMGEOM.DLL, made at 0x1000b2ce) sits on
// SIMGEOM's copy of the same base (0x100218e2, its move and up routines the same instruction for
// instruction): each step plants on the one tile under the pointer, or thickens what is there, so
// a drag plants along the pointer's path, not over a rectangle (docs/systems/TREES-NOTES.md).
// Level Terrain is a stretch dragged out and levelled as the button comes up.
const REPEATS = { raise: true, lower: true, water: true, trees: true };

// How a step of the tool in hand came out, for its held sound (sound/tool-sounds.js).
const outcomeOf = (preview, done) =>
  toolOutcome(preview, done, (cost) => !state.editor || state.editor.afford(cost));

// One more step of a tool in REPEATS at the tile under the pointer while the button is held.  Each
// of these tools holds a sound, which it keeps going step by step as the game's do: its opening,
// then its loop while the steps work, dying away when they stop (sound/tool-sounds.js).  No error
// sound is played while the button is held, as in the game: only where it comes up.
function stepAgain() {
  const preview = state.preview;
  if (!preview) {
    return;
  }
  const done = preview.commit();
  if (done.changed) {
    settle(done);
  }
  toolSounds(state.tool, 'step', outcomeOf(preview, done));
}

// The pointer is over the city at (x, y) of the canvas with a tool in hand.
export function toolMove(x, y) {
  const tile = toolTile(x, y);
  const stroke = state.stroke;
  if (stroke) {
    if (tile) {
      stroke.x1 = tile[0];
      stroke.y1 = tile[1];
    }
    if (tile && REPEATS[state.tool]) {
      stroke.x0 = tile[0];
      stroke.y0 = tile[1];
      show(x, y);
      stepAgain();
      show(x, y);
      return;
    }
  } else {
    state.hover = tile;
  }
  show(x, y);
}

// The pointer left the city (onto the frame or off the page): what was under it is forgotten; a
// stretch being laid stays.
export function toolAway() {
  if (!state.stroke && state.hover) {
    state.hover = null;
    state.preview = null;
    state.dirty = true;
  }
  noTag();
}

// Gives up the stretch being laid.  Returns whether there was one.
export function dropStroke() {
  if (!state.stroke) {
    return false;
  }
  state.stroke = null;
  state.preview = null;
  state.dirty = true;
  noTag();
  return true;
}

// The city was changed, or not: everything that shows it looks again, and the game's sound for
// it plays: a building placed is reported by its tile and the engine finds the sound, a tool's
// own sound is played by number.
function settle(done) {
  if (done.changed) {
    hand.edits++;
    cityChanged();
    changeMade();
    if (done.placed) {
      soundEvent(SOUND_EVENT.placed, done.placed[0], done.placed[1]);
    } else {
      playSound(done.sound);
    }
    // a building put down: its headline on the ticker, where the game sends one
    if (done.built) {
      placedNews(done.built.fam, done.built.count, done.built.name);
    }
    if (state.query) {
      showQuery();
    }
  }
  state.preview = toolPreview();
  state.dirty = true;
  askLinks(done.ask || []);
}

// The game's texts for the Engineer's Report that offers to connect a line to a neighbour,
// [table, number]: the title, the question with %s where the price goes (SC3StringsWindow 0x252
// and 0x251), and the two answers.
const LINK_TEXT = {
  title: ['sc3stringswindow', 0x252],
  ask: ['sc3stringswindow', 0x251],
  yes: ['sc3stringsmessage', 0x1b],
  no: ['sc3stringsmessage', 0x1c],
};

const linkWords = ([table, number]) => ui.desk.paint.art.text(table, number);

// Asks about the connections a line just laid could make (edit/links.js), one after another, as
// the game's Engineer's Report does once the line is down: a warning sign, "Do you want to make a
// connection to your neighbor for $2,500?", No and Yes (longplay #1, part 12 at 3:10).  Yes
// connects the tile and pays the game's price; a connection that cannot be paid for gets the
// game's sound for no money and stays unmade.
function askLinks(offers) {
  const editor = state.editor;
  if (!editor || !offers.length) {
    return;
  }
  const [offer, ...rest] = offers;
  // a connection the city cannot pay for is not offered: the Engineer's Report says the funds are
  // short (SIMNTWRK.DLL 0x10008d04, 0x10008fd1)
  if (offer.cost && !editor.afford(offer.cost)) {
    ask(engineerReport(ENGINEER_REPORT.funds, () => ({ changed: false, note: '', ask: rest })));
    return;
  }
  const question = linkWords(LINK_TEXT.ask);
  messageBox(ui.desk, {
    title: linkWords(LINK_TEXT.title),
    text: offer.cost ? question.replace('%s', money(offer.cost)) : question.replace(/ for %s/, ''),
    sign: SIGN.warning,
    buttons: [linkWords(LINK_TEXT.no), linkWords(LINK_TEXT.yes)],
    room: ui.desk.tagRoom || null,
    answer: (index) => {
      if (index === 1) {
        if (editor.link(offer.kind, offer.x, offer.y, offer.also)) {
          playSound(offer.cost && !editor.afford(offer.cost) ? SOUND.noMoney : SOUND.error);
        } else {
          settle({ changed: true, sound: linkSound(offer.kind) });
        }
      }
      askLinks(rest);
    },
  });
}

// Puts away a tool that is for one building only (a landmark, a reward) once that building
// stands.  Returns whether it did.
function putAwayOnce(done) {
  if (done.changed && hand.spec && hand.spec.once) {
    takeTool(0);
    return true;
  }
  return false;
}

// The engineers' question (a bridge, a tunnel) as a window that must be answered.  A question
// with the game's own `words` (numbers of SC3StringsWindow for its title and text) is the
// Engineer's Report the game puts up for it, in the look of the one that offers a connection
// (askLinks): a warning sign, No then Yes.
function ask(question) {
  const words = question.words;
  // the Engineer's Report with only the tick: a message, and what follows once it is put away
  if (question.onOk) {
    messageBox(ui.desk, {
      title: linkWords(['sc3stringswindow', words.title]),
      text: linkWords(['sc3stringswindow', words.text]),
      sign: SIGN.warning,
      tick: true,
      room: ui.desk.tagRoom || null,
      answer: () => {
        const done = question.onOk();
        if (done.question) {
          ask(done.question);
          return;
        }
        settle(done);
      },
    });
    return;
  }
  const yesAt = words ? 1 : 0;
  messageBox(ui.desk, {
    title: words ? linkWords(['sc3stringswindow', words.title]) : '',
    text: words ? linkWords(['sc3stringswindow', words.text]) : question.text,
    sign: words ? SIGN.warning : SIGN.question,
    buttons: words
      ? [linkWords(LINK_TEXT.no), linkWords(LINK_TEXT.yes)]
      : [question.yes, question.no],
    room: (words && ui.desk.tagRoom) || null,
    answer: (index) => {
      const done = index === yesAt ? question.onYes() : question.onNo();
      // an answer may lead to a further question (the tunnel after its line's bridge)
      if (done.question) {
        ask(done.question);
        return;
      }
      settle(done);
      putAwayOnce(done);
    },
  });
}

// How far the pointer may move, in the canvas's pixels, between a button going down and coming
// up and still be a click that starts a stretch following the pointer (the viewer's measure).
const SLIP = 6;

// What a click of a dispatch tool does (game/frame/emergency.js fills it): given the tile under the
// pointer and the point of the canvas.
const dispatching = { click: null };

// Says what a click of a dispatch tool does.
export function onDispatch(click) {
  dispatching.click = click;
}

// The button went down over the city at (x, y) of the canvas with a tool in hand.
export function toolDown(x, y) {
  const tile = toolTile(x, y);
  // a dispatch tool sends its unit at once: there is no stretch to drag
  if (DISPATCH[state.tool]) {
    if (tile && dispatching.click) {
      dispatching.click(tile, x, y);
    }
    return;
  }
  const stroke = state.stroke;
  // the second click of a stretch that follows the pointer
  if (stroke && stroke.placing) {
    if (tile) {
      stroke.x1 = tile[0];
      stroke.y1 = tile[1];
    }
    stroke.closing = true;
    show(x, y);
    return;
  }
  if (!tile) {
    return;
  }
  state.hover = null;
  state.stroke = {
    x0: tile[0],
    y0: tile[1],
    x1: tile[0],
    y1: tile[1],
    px: x,
    py: y,
    placing: false,
    closing: false,
  };
  show(x, y);
}

// The button came up at (x, y) of the canvas: a click that starts a stretch, or the end of one,
// which does the tool's work.
export function toolUp(x, y) {
  const stroke = state.stroke;
  if (!stroke) {
    return;
  }
  if (stroke.placing) {
    if (!stroke.closing) {
      return;
    }
  } else if (
    isSticky(state.tool) &&
    (Math.hypot(x - stroke.px, y - stroke.py) <= SLIP ||
      (stroke.x1 === stroke.x0 && stroke.y1 === stroke.y0))
  ) {
    // a click, not a drag: the stretch now follows the pointer, as in the game
    stroke.placing = true;
    stroke.x1 = stroke.x0;
    stroke.y1 = stroke.y0;
    show(x, y);
    return;
  }
  const preview = state.preview;
  state.stroke = null;
  state.hover = [stroke.x1, stroke.y1];
  const done = preview ? preview.commit() : { changed: false };
  // a tool that holds its sound sends it, or its refusal, as the game's does where the button comes
  // up (sound/tool-sounds.js)
  if (done.held) {
    toolSounds(done.held, 'end', outcomeOf(preview, done));
  } else if (preview && preview.why && !done.changed && !done.question) {
    // a click where the tool could not do it: the game's error sound, the one for no money where
    // that was the reason
    const broke = preview.cost > 0 && state.editor && !state.editor.afford(preview.cost);
    playSound(broke ? SOUND.noMoney : SOUND.error);
  }
  if (done.question) {
    state.preview = null;
    noTag();
    ask(done.question);
    return;
  }
  settle(done);
  if (!putAwayOnce(done)) {
    show(x, y);
  }
}
