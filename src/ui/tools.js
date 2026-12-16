// Build mode in the page: choosing a tool, working out what the stretch under the pointer would lay
// and cost, and undo, redo and saving the city.
import { saveCityFile } from '../app/save-file.js';
import { canvas, state, underView } from '../app/state.js';
import { TINT } from '../app/tool-marks.js';
import { UNDER_TOOLS, cityChanged, toolPreview } from '../app/tool-preview.js';
import { setScene } from '../app/view.js';
import { NETS } from '../edit/tables.js';
import { rehover } from './input.js';
import { describe } from './loading.js';
import { fillPicker, markRewards } from './picker.js';
import { queryPreview } from './query-window.js';
import { dropAsk } from './question.js';
import { showTab } from './dock.js';
import { $, say } from './state.js';

// ----- build mode -----
// keys 1 to 9; 0 is the Query tool
export const TOOL_KEYS = [
  'look',
  'road',
  'rail',
  'power',
  'zone',
  'trees',
  'building',
  'bulldoze',
  'pipe',
];

// What the Subway tool lays, as [state.subwayKind, the menu's words]: the tube, or one of the two
// stations by its kind number.  The stations are also in the Building list.
export const SUBWAY_KINDS = [
  [0, 'Subway'],
  [12360, 'Subway Station'],
  [12361, 'Subway to Rail Connection'],
];

// The tools' names over what each lays.
const TOOL_NAMES = {
  query: 'Inspect',
  road: 'Road',
  rail: 'Rail',
  highway: 'Highway',
  power: 'Power line',
  pipe: 'Water pipe',
  subway: 'Subway',
  zone: 'Zone',
  building: 'Place a building',
  trees: 'Plant trees',
  bulldoze: 'Clear',
  dispatch: 'Fire unit',
  police: 'Police unit',
  duster: 'Crop duster',
  raise: 'Terrain',
  lower: 'Terrain',
  level: 'Terrain',
  water: 'Terrain',
};

// The terrain tool's four ways, the Landscape menu's tools of the game (edit/terrain.js): the rail
// has one button for them, and the list beside it picks which.
export const TERRAIN_KINDS = ['raise', 'lower', 'level', 'water'];

// The way the terrain tool was last used, which its button takes up again.
let terrainKind = 'raise';

const MOVE_HELP =
  ' Scroll, use the arrow keys or hold <kbd>Space</kbd> and drag to move the map. <kbd>Esc</kbd> puts the tool away.';

const PLACE_HELP =
  ' Right click or <kbd>Esc</kbd> gives it up. Scroll or use the arrow keys to move the map.';

const HELP = {
  query:
    "Click a building, a road, the ground or the water to ask about it, as the game's Query tool does. Switch to the underground view (<kbd>U</kbd>) to ask about the pipes or the subway, whichever it shows." +
    MOVE_HELP,
  look: 'Drag or scroll to move &middot; pinch or <kbd>+</kbd> <kbd>&minus;</kbd> to zoom &middot; <kbd>Q</kbd> <kbd>E</kbd> to rotate &middot; <kbd>Z</kbd> zones &middot; <kbd>G</kbd> grid &middot; <kbd>U</kbd> underground &middot; <kbd>M</kbd> movement &middot; <kbd>P</kbd> pause &middot; <kbd>1</kbd>&ndash;<kbd>9</kbd> tools &middot; <kbd>H</kbd> highway &middot; <kbd>S</kbd> subway &middot; <kbd>0</kbd> query',
  road:
    'Click where the road starts, move, then click again to lay it. Move off the line to run it diagonally. A straight line across water becomes a bridge, and one stopped on the foot of a steep hill gets a tunnel under it (with Engineers ask first on, they ask).' +
    PLACE_HELP,
  rail:
    'Click where the rail starts, move, then click again to lay it. Move off the line to run it diagonally. A straight line across water becomes a bridge, and one stopped on the foot of a steep hill gets a tunnel under it (with Engineers ask first on, they ask).' +
    PLACE_HELP,
  highway:
    'Click where the highway starts, move, then click again to lay it: it is two lanes wide, and the pointer holds its corner. Move off the line to run it diagonally. It passes over a road, a railway or a power line that it crosses at right angles; where it crosses another highway the two join in an interchange. A straight line across water becomes a bridge, which the engineers price and ask about first, and one stopped on the foot of a steep hill is offered a tunnel. Cars reach it by an on-ramp only: choose On-ramp in the list beside the tools and click in a corner where a road passes under the highway, or in each corner where two highways cross.' +
    PLACE_HELP,
  power:
    'Click where the power line starts, move, then click again to run it. Move off the line and it turns a corner, as in the game: power lines never run diagonally. A straight line across water goes over on tall pylons: the engineers name the price of their platforms and ask first.' +
    PLACE_HELP,
  zone: 'Choose a zone, click one corner, move, then click the opposite corner.' + PLACE_HELP,
  trees: 'Click or drag a rectangle to plant trees. Planting again makes them thicker.' + MOVE_HELP,
  building: 'Choose a building from the list, then click where it should stand.' + MOVE_HELP,
  bulldoze:
    'Click or drag a rectangle to clear buildings, roads, rail, highways, power lines and trees. In the underground view (<kbd>U</kbd>) it takes up what that view shows instead: water pipes, or subway.' +
    MOVE_HELP,
  dispatch:
    'Click a tile beside a fire to send a fire unit there: fire shrinks and stops spreading within four tiles of it. There is one unit for every fire station and one more; with all of them out, the one sent first moves.' +
    MOVE_HELP,
  police:
    'Click a tile beside a riot to send a police unit there: a riot within four tiles of it ends sooner. There is one unit for every police station and one more; with all of them out, the one sent first moves.' +
    MOVE_HELP,
  raise:
    'Click a tile to raise its ground a step, or hold the button and move to raise every tile the pointer passes, the longer over one the higher. Nothing is raised by a whirlpool.' +
    MOVE_HELP,
  lower:
    'Click a tile to lower its ground a step, or hold the button and move to lower every tile the pointer passes. Ground lowered under the water line fills with water.' +
    MOVE_HELP,
  level:
    'Drag a rectangle: its ground is brought to the height of the tile where the drag began, as the game levels it. What stands there is cleared.' +
    MOVE_HELP,
  water:
    'Click a tile to put water on it, or hold the button and move to fill along the way. Water fills the hollow it is put in, up to its rim.' +
    MOVE_HELP,
  duster:
    'Click a swarm to send a crop duster after it while locusts swarm, or a tile by the crop fields to send one there: the plane flies in, sprays five times in a line, two tiles apart, and a swarm its spray falls on, or that comes to a field it sprayed, is sent away without eating. Three can be out; a fourth takes the place of the first.' +
    MOVE_HELP,
  subway:
    'Click where the subway starts, move, then click again to lay it. Move off the line to run it diagonally. It passes under buildings, roads and water. Sims get on and off at a Subway Station, and change to and from the railway at a Subway to Rail Connection beside the track: choose either in the list beside the tools and click where it should stand.' +
    PLACE_HELP,
  pipe:
    'Click where the water pipe starts, move, then click again to lay it. A pipe waters seven tiles to each side once it is joined to a pump or tower that has power. Blue and teal land has water; orange is zoned land without.' +
    PLACE_HELP,
};

// Picks up a tool (the look hand where there is no editor) and shows it as the one in use.
export function setTool(tool) {
  const editor = state.editor;
  // the rail's terrain button takes up the way the tool was last used
  if (tool === 'terrain') {
    tool = terrainKind;
  }
  if (TERRAIN_KINDS.includes(tool)) {
    terrainKind = tool;
    $('terrainkind').value = tool;
  }
  if (!editor) {
    tool = 'look';
  }
  if (
    (NETS[tool] && !editor.ready) ||
    (tool === 'pipe' && !editor.pipeReady) ||
    (tool === 'subway' && !editor.subwayReady) ||
    (tool === 'highway' && !(editor.ready && editor.highwayData()))
  ) {
    say(
      "The road, rail, highway, power line, pipe and subway tools need the game's TilingRules folder, which was not in the folder you chose.",
    );
    tool = 'look';
  }
  if (
    (tool === 'query' || tool === 'dispatch' || tool === 'police' || tool === 'duster') &&
    !(state.sim && state.sim.ready)
  ) {
    say(
      "The Query tool, the fire and police units and the crop dusters need the game's settings (Apps/Sys/SYS.PAK), which were not in the folder you chose.",
    );
    tool = 'look';
  }
  state.tool = tool;
  state.stroke = null;
  state.preview = null;
  state.qb = null;
  state.dirty = true;
  for (const b of document.querySelectorAll('#tools button[data-tool]')) {
    b.setAttribute(
      'aria-pressed',
      String(
        b.dataset.tool === tool || (b.dataset.tool === 'terrain' && TERRAIN_KINDS.includes(tool)),
      ),
    );
  }
  // the tool in hand, beside the tools: its name, what it lays and how it is used
  $('toolbox').hidden = tool === 'look';
  $('toolbox').classList.toggle('tall', tool === 'building');
  $('toolname').textContent = TOOL_NAMES[tool] || '';
  $('zonekind').style.display = tool === 'zone' ? 'block' : 'none';
  $('subwaykind').style.display = tool === 'subway' ? 'block' : 'none';
  $('highwaykind').style.display = tool === 'highway' ? 'block' : 'none';
  $('terrainkind').style.display = TERRAIN_KINDS.includes(tool) ? 'block' : 'none';
  // the other tools work on the surface
  if (tool !== 'look' && !UNDER_TOOLS[tool] && state.under) {
    $('under').checked = false;
    state.under = false;
    setScene();
  }
  // pipes and the subway are laid under the ground, each in its own view, as in the game
  const view = tool === 'pipe' ? 'pipes' : tool === 'subway' ? 'subway' : '';
  if (view && underView() !== view) {
    $('under').checked = true;
    $('underkind').value = view;
    state.under = true;
    state.underKind = view;
    setScene();
  }
  if (tool === 'zone' && !state.zones) {
    $('zones').checked = true;
    state.zones = true;
    setScene();
  }
  canvas.classList.toggle('tool', tool !== 'look');
  canvas.classList.toggle('ask', tool === 'query');
  $('help').innerHTML = HELP[tool];
  $('tip').style.display = 'none';
  $('picker').style.display = tool === 'building' ? 'flex' : 'none';
  if (tool === 'building') {
    fillPicker();
  }
  // what the Inspect tool finds is shown on the side panel's first tab
  if (tool === 'query') {
    showTab('inspect');
  }
  rehover();
}

// Works out what the tool would do for the tile under the pointer, or for the stretch being dragged
// out.
export function refreshPreview() {
  const tool = state.tool;
  const h = state.hover;
  if (tool === 'query') {
    state.preview = queryPreview();
    state.dirty = true;
    return;
  }
  // where a fire or police unit or a crop duster would go
  if (tool === 'dispatch' || tool === 'police' || tool === 'duster') {
    state.preview = h ? { fills: [{ tiles: [h], ...TINT.good }], ghosts: [], note: '' } : null;
    state.dirty = true;
    return;
  }
  state.preview = toolPreview();
  state.dirty = true;
}

// call after anything changes the city
export function afterEdit(note) {
  cityChanged();
  refreshPreview();
  markRewards();
  describe(note);
}

// Takes back the last change to the city.
export function undo() {
  if (state.editor && state.editor.undo()) {
    dropAsk();
    afterEdit('Undone');
  }
}

// Makes the change again.
export function redo() {
  if (state.editor && state.editor.redo()) {
    afterEdit('Redone');
  }
}

// Hands the city to the browser as a file to keep.
export function saveCity() {
  if (!state.city) {
    return;
  }
  try {
    const { name, bytes } = saveCityFile();
    describe('Saved as "' + name + '" (' + (bytes / 1024).toFixed(0) + ' KB) in your downloads');
  } catch (e) {
    console.error(e);
    say('Could not save: ' + e.message);
  }
}
