// Getting the game into the viewer: the screens shown while its files are read (from the chosen
// folder, which folder.js looks after, or served next to the page), the list of cities, opening
// one.  The reading itself, which every page shares, is app/loading.js.
import { dataFiles, loadCity, readGame, servedFiles, showFromStart } from '../app/loading.js';
import { CITY_RE, state } from '../app/state.js';
import { soundCity, soundFolder } from '../app/audio.js';
import { mini } from './budget.js';
import { setSpeed, showClock } from './clock.js';
import { clearLog, showKey } from './dock.js';
import { clearPins } from './inspect.js';
import { showPetition } from './petitions.js';
import { closeQuery } from './query-window.js';
import { dropAsk } from './question.js';
import { applyRules } from './rules.js';
import { $, say } from './state.js';
import { setTool } from './tools.js';

// ----- loading -----
// when the page is served over http next to game-files.json
export async function loadFromManifest() {
  try {
    const list = await servedFiles();
    return list ? await loadEntries(list) : false;
  } catch {
    return false;
  }
}

// Reads the game's files from a list of { path, read() }, fills the list of cities and opens one.
// Returns false, having changed nothing, when the list holds none of the game's data.  `beforeOpen`,
// if given, runs once the files are read and before the loading screen is taken away; it is handed
// a function that writes a line on that screen.
export async function loadEntries(files, beforeOpen) {
  const want = dataFiles(files);
  if (!want.length) {
    return false;
  }
  $('start').style.display = 'none';
  $('bar').style.display = 'none';
  $('loading').style.display = 'flex';
  // the game's sound is found first, so that its loop plays while the rest is read
  await soundFolder(files);
  await readGame(files, want, (n, of) => {
    $('loadmsg').textContent = 'Reading game data ' + n + ' / ' + of;
  });
  const select = $('city');
  select.innerHTML = '';
  const groups = new Map();
  for (const [i, c] of state.cities.entries()) {
    const parts = c.path.split('/');
    const file = parts.pop();
    let group = parts.pop() || '';
    if (/^cities$/i.test(group)) {
      group = 'Cities';
    }
    if (!groups.has(group)) {
      const og = document.createElement('optgroup');
      og.label = group;
      select.appendChild(og);
      groups.set(group, og);
    }
    const o = document.createElement('option');
    o.value = i;
    o.textContent = file.replace(CITY_RE, '');
    groups.get(group).appendChild(o);
  }
  if (beforeOpen) {
    await beforeOpen((text) => {
      $('loadmsg').textContent = text;
    });
  }
  $('loading').style.display = 'none';
  $('bar').style.display = 'flex';
  if (!state.cities.length) {
    say('Game data loaded. No city files were in that folder - use "Open city file".');
    return true;
  }
  const pick = state.cities.findIndex((c) => /farmsville/i.test(c.path));
  select.value = pick >= 0 ? pick : 0;
  await openCity(state.cities[select.value]);
  return true;
}

// Opens one city: reads it, starts its editor, simulation and motion, and shows it.
export async function openCity(entry) {
  try {
    say('Opening ' + entry.path.split('/').pop() + ' ...');
    await loadCity(entry);
    applyRules();
    clearLog();
    clearPins();
    showKey();
    mini.stale = true;
    setSpeed(0);
    state.item = null;
    state.hover = null;
    state.stroke = null;
    state.preview = null;
    state.unsaved = false;
    state.cityIndex = $('city').selectedIndex;
    closeQuery();
    dropAsk();
    showPetition();
    showFromStart();
    setTool(state.tool);
    describe();
    soundCity();
  } catch (e) {
    console.error(e);
    say('Could not open that city: ' + e.message);
  }
}

// Writes the status line (the city's name, its size and what it holds) and brings the zoom label,
// the undo buttons and the funds up to date.
export function describe(note) {
  const city = state.city;
  const scene = state.scene;
  say(
    (note ? note + '  -  ' : '') +
      state.name +
      (state.unsaved ? ' (changed, not saved)' : '') +
      '  -  ' +
      city.N +
      ' x ' +
      city.N +
      ' tiles, ' +
      city.buildings.length.toLocaleString() +
      ' buildings, ' +
      (city.nets[0] || []).length.toLocaleString() +
      ' road/rail/power pieces' +
      (scene.missing ? '  (' + scene.missing + ' pieces have no artwork match yet)' : ''),
  );
  $('zoomlbl').textContent = 'Zoom ' + (state.zoom + 1) + '/5';
  const editor = state.editor;
  $('undo').disabled = !editor || !editor.undoStack.length;
  $('redo').disabled = !editor || !editor.redoStack.length;
  showClock();
}
