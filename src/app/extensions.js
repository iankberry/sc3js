// Beyond the game: what the port can do that SimCity 3000 does not, each piece behind its own
// switch in our settings window, every one off as the page comes.  With all of them off the page
// is the base game: the same tools, the same simulation, and a saved city byte for byte as it
// would be without this file.  docs/systems/EXTENSIONS-NOTES.md says what each does and what it
// keeps in a city file.
import { setSetting, settings } from './settings.js';
import { state } from './state.js';

// Every extension: its id (the key under the `extensions` setting), the words our settings window
// shows for it, a line on what it changes, and `page: 'game'` for one only the game page has (the
// viewer's Rules tab leaves it out).
export const EXTENSIONS = [
  {
    id: 'zones',
    name: 'Clean industry and farm zones',
    about:
      'Four more industrial zones on the toolbar: light, medium and dense clean industry, and farms. ' +
      'Only clean works grow on the first three and only farms on the fourth, and they answer the ' +
      'same industrial demand as the game’s own zones. A city saved here keeps which zones they ' +
      'are in a record of its own that the game passes over: in the game they are plain ' +
      'industrial zones.',
  },
  {
    id: 'undo',
    name: 'Undo and redo',
    about:
      'Ctrl+Z (⌘Z on a Mac) takes back the last change made with a tool, its price given back, and ' +
      'Shift+Ctrl+Z (⇧⌘Z) makes it again, up to 60 changes. Only what the city has not moved on ' +
      'from can be taken back: once the simulation changes the city itself (a building goes up or ' +
      'comes down, a fire or a disaster), the changes before it stay. Nothing goes into a city file.',
    page: 'game',
  },
  {
    id: 'bigmaps',
    name: 'Larger maps',
    about:
      'A fifth size in New City Options, Huge, with a slider from 512 to 1,024 tiles a side (the ' +
      'game’s largest map is 256). Such a city is saved as the copies of the game changed to run ' +
      'larger maps save one, and the original game cannot open it. Cities of those sizes open ' +
      'whether this is on or off.',
    page: 'game',
  },
];

// The extensions a page has: the viewer, `page` 'viewer', leaves out those of the game page.
export const extensionsOf = (page) => EXTENSIONS.filter((one) => !one.page || one.page === page);

// Whether an extension is on.
export const extensionOn = (id) => settings.extensions[id] === true;

// Turns an extension on or off.
export function setExtension(id, on) {
  const now = { ...settings.extensions };
  if (on) {
    now[id] = true;
  } else {
    delete now[id];
  }
  setSetting('extensions', now);
}

// Puts which extensions are on where the simulation reads them: `state.extensions`, an object the
// simulation of every city opened holds (sim.extensions), changed in place so that a switch takes
// effect in the city already running.
export function syncExtensions() {
  const now = state.extensions;
  for (const id of Object.keys(now)) {
    delete now[id];
  }
  for (const one of EXTENSIONS) {
    if (extensionOn(one.id)) {
      now[one.id] = true;
    }
  }
  return now;
}
