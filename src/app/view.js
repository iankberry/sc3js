// The view of the city: building the Scene for the current zoom, rotation and options, and moving
// between views.  Shared by every page.
import { pack } from '../render/look.js';
import { Scene } from '../render/scene.js';
import { cityWash, zonedBuilding } from './data-maps.js';
import { SOUND_EVENT } from '../sound/engine.js';
import { SOUND } from '../sound/one-shots.js';
import { canvas, page, state, underView } from './state.js';

// ----- view state -----
export function setScene() {
  const wash = layerWash();
  const layers = state.layers;
  const shown = [layers.transport, layers.power, layers.flora, layers.zoned, layers.other];
  // beyond the game (app/extensions.js): clean and farm zones drawn in their own colours
  const tags = !!state.extensions.zones;
  const k = [
    state.zoom,
    state.rot,
    state.zones,
    underView(),
    state.grid,
    shown,
    wash.key,
    tags,
  ].join(':');
  let scene = state.scenes.get(k);
  if (!scene) {
    const editor = state.editor;
    const city = state.city;
    scene = new Scene(city, state.assets, state.zoom, state.rot, {
      zones: state.zones,
      underground: state.under,
      subway: underView() === 'subway',
      grid: state.grid,
      water: state.sim && state.sim.ready ? state.sim.watered : null,
      // with a data map over the city the zones' buildings make way for its colours (the film);
      // with the traffic map the roads and railways do instead (an estimate)
      show: {
        ...layers,
        zoned: layers.zoned && !(wash.data && state.cityLayer !== 'traffic'),
        transport: layers.transport && !(wash.data && state.cityLayer === 'traffic'),
      },
      netKind: editor
        ? (id) => (editor.kindsOf(id).includes('power') ? 'power' : 'transport')
        : null,
      zoned: (building) => zonedBuilding(city, building),
      data: wash.data,
      zoneTags: tags,
    });
    scene.build();
    state.scenes.set(k, scene);
  }
  state.scene = scene;
  state.dirty = true;
}

// The data map's colours for the city view, made again each month of the game (the layers
// themselves change no faster) or when the map or the city changes: { key, data }.
const washKept = { key: '', data: null };

function layerWash() {
  const sim = state.sim;
  if (!state.cityLayer || state.under || !sim || !sim.ready) {
    return { key: '', data: null };
  }
  const date = sim.date;
  const key = [
    state.cityIndex,
    state.cityLayer,
    state.pollutionKind,
    date.y * 12 + date.m,
    state.city.buildings.length,
  ].join('/');
  if (washKept.key !== key) {
    washKept.key = key;
    washKept.data = cityWash(sim, state.assets, state.cityLayer, pack, state.pollutionKind);
  }
  return washKept;
}

// Moves the view so that a tile is in the middle of the window.
export function centreOn(tx, ty) {
  const [px, py] = state.scene.tileToScreen(tx, ty);
  state.cam.x = Math.round(px - canvas.width / 2);
  state.cam.y = Math.round(py - canvas.height / 2);
  state.dirty = true;
}

// keep the tile under (ax, ay) fixed on screen
export function changeView(zoom, rot, ax, ay) {
  if (!state.scene) {
    return;
  }
  zoom = Math.max(0, Math.min(4, zoom));
  rot = (rot + 4) % 4;
  if (zoom === state.zoom && rot === state.rot) {
    return;
  }
  if (ax === undefined) {
    ax = canvas.width / 2;
    ay = canvas.height / 2;
  }
  const [tx, ty] = state.scene.screenToTile(state.cam.x + ax, state.cam.y + ay);
  // the game's sounds for zooming and for turning the map
  page.playSound(
    zoom > state.zoom ? SOUND.zoomIn : zoom < state.zoom ? SOUND.zoomOut : SOUND.rotate,
  );
  page.soundEvent(SOUND_EVENT.zoom, zoom + 1);
  state.zoom = zoom;
  state.rot = rot;
  setScene();
  const [px, py] = state.scene.tileToScreen(tx, ty);
  state.cam.x = Math.round(px - ax);
  state.cam.y = Math.round(py - ay);
  page.viewChanged();
}
