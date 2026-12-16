// Getting the game into a page: the list of files served next to it, reading the game's data, and
// opening a city.  Shared by every page; the screens a page shows meanwhile are its own.
import { Assets } from '../assets/assets.js';
import { buildingFilesOf, useKeptBuildingList } from './building-list.js';
import { City } from '../city/city.js';
import { Editor } from '../edit/editor.js';
import { Motion } from '../motion/motion.js';
import { Sim } from '../sim/sim.js';
import { readInLanguage } from './language.js';
import { CITY_RE, cache, state } from './state.js';
import { centreOn, setScene } from './view.js';

// ----- loading -----
// The game's files as { path, read() } when the page is served over http next to game-files.json
// (serve.py), or null when it is not.  The game's sound files are listed apart
// (sound-files.json, which serve.py makes from the folder): there are 844 of them and each is
// fetched only when it is first wanted.  The game's building files are listed apart too
// (building-files.json, the Buildings folder as it is), for the Building List Editor.  `more`
// names further lists a page reads the same way.
export async function servedFiles(more = []) {
  const response = await fetch('game-files.json');
  if (!response.ok) {
    return null;
  }
  const list = await response.json();
  for (const name of ['sound-files.json', 'building-files.json', ...more]) {
    try {
      const extra = await fetch(name);
      if (extra.ok) {
        list.push(...(await extra.json()));
      }
    } catch {
      // served without that list: the page does without what it names (silent, for the sounds)
    }
  }
  return list.map((p) => ({
    path: p,
    read: async () => (await fetch(encodeURI(p))).arrayBuffer(),
  }));
}

// The files of a list of { path, read() } that hold the game's data, in the language chosen and
// English (app/language.js).
export const dataFiles = (files) =>
  files.filter((f) => Assets.wants(f.path) && readInLanguage(f.path));

// Reads the game's data (`want`, as dataFiles() picks it) and lists the cities among `files`, the
// one after the other into the page's state.  `tell(n, of)` is called before each file is read.
export async function readGame(files, want, tell) {
  const cities = files.filter((f) => CITY_RE.test(f.path));
  const assets = new Assets();
  let n = 0;
  for (const f of want) {
    tell(++n, want.length);
    assets.addFile(f.path, new Uint8Array(await f.read()));
  }
  // the Building List as the Building List Editor left it (Customize Your City)
  state.buildingFiles = buildingFilesOf(files);
  await useKeptBuildingList(assets, state.buildingFiles);
  state.assets = assets;
  state.cities = cities.sort((a, b) => a.path.localeCompare(b.path));
}

// Reads one city and starts its editor, simulation and motion.  Nothing is shown yet.  An entry
// may come with what its page kept of the city beyond the file (`entry.beyond()`, the game page's
// library): the reasons its zones were empty or abandoned for go back into the simulation.
// `prepare(city)`, if given, is called with the city read before anything starts on it (the game
// page's Starter Town and Real City Terrain Options put their choices on it so).
export async function loadCity(entry, prepare = null) {
  const city = new City(new Uint8Array(await entry.read()));
  if (prepare) {
    prepare(city);
  }
  const beyond = entry.beyond ? await entry.beyond().catch(() => null) : null;
  startCity(city, entry.path.split('/').pop().replace(CITY_RE, ''));
  if (beyond && beyond.why && state.sim.whyRestored) {
    state.sim.whyRestored(beyond.why);
  }
}

// Starts a city already read (or made: city/new-city.js) under a name: its editor, simulation and
// motion.  Nothing is shown yet.
export function startCity(city, name) {
  state.city = city;
  state.name = name;
  state.scenes.clear();
  cache.scene = null;
  state.assets.use(city.sets, city.replacements);
  state.editor = new Editor(city, state.assets);
  state.editor.free = state.free;
  state.sim = new Sim(city, state.editor, {
    disasters: state.disasters,
    invented: state.invented,
    extensions: state.extensions,
  });
  state.motion = new Motion(city, state.assets, state.editor, state.sim);
}

// Shows the open city as a newly opened one is shown: the middle zoom, not turned, centred on the
// built-up area, or on the middle of the map where nothing is built.
export function showFromStart() {
  const city = state.city;
  state.zoom = 2;
  state.rot = 0;
  setScene();
  let cx = city.N / 2;
  let cy = city.N / 2;
  if (city.buildings.length) {
    cx = cy = 0;
    for (const b of city.buildings) {
      cx += b.x;
      cy += b.y;
    }
    cx /= city.buildings.length;
    cy /= city.buildings.length;
  }
  centreOn(cx, cy);
}
