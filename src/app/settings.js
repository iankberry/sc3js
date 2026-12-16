// The settings that are ours and not the game's: how large the interface is drawn, full screen at
// the start; and those of the game's own that it keeps
// between visits (its Preferences, its tips, the Load City window's figures, where a building
// window was left).  The sound's part of the game's Preferences is kept with the sound
// (app/audio.js).  One store for every page, in the
// browser's local storage; nothing here is written into a saved city.  (The viewer's sound settings stay under their own key, `sc3k-sound-settings`,
// and the remembered folder in its small database: app/folder-store.js.)
import { ENGLISH, LANGUAGES, setLanguage } from './language.js';

// The key the settings are kept under.
const SETTINGS_KEY = 'sc3k-settings';

// Every setting as it comes.
//   scale        how many of the city's pixels a pixel of the interface is across: 1, 2 or 3
//   fullAtStart  go to full screen on the first click or key after the page opens
//   tips         the game's own "Show tips at startup": its tips window after a city opens
//   cityStats    the game's own "Show City Stats" of its Load City window
//   buildingRow  the row each of the game's five building windows was last left on, which the
//                game keeps in its preferences file and opens the window on again
//   buildingAt   where the building window was left, [x, y] in the interface's pixels, or null
//   ordinanceAt  where the Ordinances window was left, [x, y] in the interface's pixels, or null
//   adviserAt    where an adviser's window was left, [x, y], or null (the game keeps it in its
//                preferences: SIMUI 0x10004cda)
//   petitionAt   where the petitioner's window was left, [x, y], or null (SIMUI 0x10007b92)
//   discussAt    where an adviser's Discuss window was left, [x, y], or null
//   meetAt       where the Meet window was left, [x, y], or null
//   snapshotAt   where the View Snapshots window was left, [x, y], or null (the game keeps it in
//                its preferences: SC3U 0x0042affa)
//   traffic      the game's Preferences, "Traffic Visible": at how many of the closest zooms the
//                cars are drawn (0 to 3)
//   sims         "Sims Visible": at how many of the closest zooms the people are drawn (0 to 2)
//   animations   "Other Animations": the moving parts of buildings (signs, sails, fountains) move
//   goToDisasters  "Auto Go To Disasters": the view goes to a disaster as it starts
//   musicRow     the row of the Preferences window's music list last chosen for its preview
//   autosave     ours, on the Preferences window: the open city is autosaved into the browser's
//                library of cities (game/files/library.js)
//   showFps      ours: a small counter of frames a second and the time a frame and a day take, in
//                the top right corner of the game page
//   pauseAway    ours: the clock stops while the page is not the window in front (another window or
//                program has the keys) and goes on at its speed when it is again
//   edgeScroll   ours: in full screen, the pointer at an edge of the screen moves the view
//   language     the language the game's words are read in, by its folder (app/language.js): the
//                game's installer asks it, here our settings window does; read when a page opens
//   extensions   ours: which of the port's pieces beyond the game are on, { id: true }
//                (app/extensions.js); none as it comes, which is the base game
const AS_IT_COMES = {
  scale: 1,
  fullAtStart: false,
  tips: true,
  cityStats: true,
  buildingRow: { power: 0, water: 0, waste: 0, landmarks: 0, rewards: 0 },
  buildingAt: null,
  ordinanceAt: null,
  adviserAt: null,
  petitionAt: null,
  discussAt: null,
  meetAt: null,
  snapshotAt: null,
  traffic: 3,
  sims: 2,
  animations: true,
  goToDisasters: true,
  musicRow: 0,
  autosave: true,
  showFps: false,
  pauseAway: false,
  edgeScroll: true,
  language: ENGLISH,
  extensions: {},
};

// Whether a value is a whole number that is not below nought.
const counts = (value) => Number.isInteger(value) && value >= 0;

// What each setting may be; anything else read from the store is dropped.
const ALLOWED = {
  scale: (value) => value === 1 || value === 2 || value === 3,
  fullAtStart: (value) => value === true || value === false,
  tips: (value) => value === true || value === false,
  cityStats: (value) => value === true || value === false,
  buildingRow: (value) =>
    !!value &&
    Object.keys(AS_IT_COMES.buildingRow).every((kind) => counts(value[kind])) &&
    Object.keys(value).length === 5,
  buildingAt: (value) =>
    value === null || (Array.isArray(value) && value.length === 2 && value.every(counts)),
  ordinanceAt: (value) =>
    value === null || (Array.isArray(value) && value.length === 2 && value.every(counts)),
  adviserAt: (value) =>
    value === null || (Array.isArray(value) && value.length === 2 && value.every(counts)),
  petitionAt: (value) =>
    value === null || (Array.isArray(value) && value.length === 2 && value.every(counts)),
  discussAt: (value) =>
    value === null || (Array.isArray(value) && value.length === 2 && value.every(counts)),
  meetAt: (value) =>
    value === null || (Array.isArray(value) && value.length === 2 && value.every(counts)),
  snapshotAt: (value) =>
    value === null || (Array.isArray(value) && value.length === 2 && value.every(counts)),
  traffic: (value) => counts(value) && value <= 3,
  sims: (value) => counts(value) && value <= 2,
  animations: (value) => value === true || value === false,
  goToDisasters: (value) => value === true || value === false,
  musicRow: counts,
  autosave: (value) => value === true || value === false,
  showFps: (value) => value === true || value === false,
  pauseAway: (value) => value === true || value === false,
  edgeScroll: (value) => value === true || value === false,
  language: (value) => LANGUAGES.some((one) => one.folder === value),
  extensions: (value) =>
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).every((on) => on === true),
};

// The settings as they stand.
export const settings = { ...AS_IT_COMES };

const listeners = [];

// Reads the stored settings into `settings`; what is missing or not allowed stays as it comes.
export function readSettings() {
  Object.assign(settings, AS_IT_COMES);
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    for (const [name, allowed] of Object.entries(ALLOWED)) {
      if (allowed(stored[name])) {
        settings[name] = stored[name];
      }
    }
  } catch {
    // a browser that keeps nothing, or a store that holds something else: as it comes
  }
  setLanguage(settings.language);
  return settings;
}

// Writes the settings to the store.  Returns false where the browser would not keep them.
function keepSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

// Changes one setting, keeps it and tells whoever listens.
export function setSetting(name, value) {
  if (!ALLOWED[name] || !ALLOWED[name](value) || settings[name] === value) {
    return;
  }
  settings[name] = value;
  keepSettings();
  for (const listener of listeners) {
    listener(name);
  }
}

// Puts every setting back to how it came.
export function resetSettings() {
  Object.assign(settings, AS_IT_COMES);
  keepSettings();
  for (const listener of listeners) {
    listener('');
  }
}

// Calls `listener(name)` after a setting changes (name '' when all were reset).
export function onSettings(listener) {
  listeners.push(listener);
}
