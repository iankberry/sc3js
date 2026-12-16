// What the main menu's buttons and the Settings menu's file commands do: loading a city, a
// starter town or a terrain through the game's Load City window, saving, and Exit with its two
// questions.  The windows are the game's (docs/ui/OPENING-SCREENS-NOTES.md); what a web page cannot
// do as the game does is said there too: a saved city is kept in the browser's own library of
// cities (game/files/library.js), and Exit leads back to the opening screens, since a page cannot
// close itself.
import { soundMenu } from '../../app/audio.js';
import { clock } from '../../app/clock.js';
import { saveCityFile } from '../../app/save-file.js';
import { settings } from '../../app/settings.js';
import { state } from '../../app/state.js';
import { applyStartChoices } from '../../city/new-city.js';
import { FILE_COMMANDS } from '../../formats/menu-items.js';
import { SIGN, messageBox } from '../../gameui/message.js';
import { closeCity, openCity } from './folder.js';
import { frameLayout } from '../frame/frame-layout.js';
import { isFullScreen, leaveFullScreen, showNotice } from '../fullscreen.js';
import {
  library,
  resumeOffer,
  saveToLibrary,
  savedHome,
  savedNamed,
  watchAutosaves,
} from './library.js';
import { LIBRARY_FOLDER, LIBRARY_WORDS, agoWords, nameFault } from './library-layout.js';
import { openLoadWindow } from './load-window.js';
import { openNewCityWindow } from '../start/new-city-window.js';
import { onMenu, showLeft, showMenu, showTitle } from '../start/opening.js';
import { ARROW, showPointer } from '../pointers.js';
import { PROGRESS_TITLE, openProgress } from './progress-box.js';
import { ui } from '../screen.js';
import { startNewCity } from '../start/terrain-edit.js';
import { SCENARIO_COMMANDS, beginScenario, endScenario, wireScenarios } from '../start/scenario-window.js';
import { openTips } from '../start/tips-window.js';
import { onCommand } from '../frame/tools.js';

// The texts of the questions: [table, number].
const FILE_TEXT = {
  exit: ['sc3stringsgui', 0xa3],
  leaving: ['sc3stringsmessage', 0x16],
  saveFirst: ['sc3stringsmessage', 0x1f],
  ok: ['sc3stringsmessage', 0x19],
  cancel: ['sc3stringsmessage', 7],
  yes: ['sc3stringsmessage', 0x1b],
  no: ['sc3stringsmessage', 0x1c],
};

// How long the box that fills stays full before it goes, in thousandths of a second.
const BOX_FULL_MS = 250;

const fileWords = ([table, number]) => ui.desk.paint.art.text(table, number);

// Waits until the browser has drawn a frame, so that what was just put up is seen.
const frameDrawnOnce = () =>
  new Promise((done) => {
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
  });

const pauseFor = (ms) =>
  new Promise((done) => {
    setTimeout(done, ms);
  });

// The city's part of the screen while the frame is up (where the game puts a message), or null
// for the whole screen.
function messageRoomNow() {
  const desk = ui.desk;
  return desk.find('toolbar') && !ui.frameHidden ? frameLayout(desk.w, desk.h).city : null;
}

// Asks a question in the game's message box.  Returns the button answered (from 0), or -1 for
// its X.
function askQuestion(text, buttons, sign = SIGN.warning, title = fileWords(FILE_TEXT.exit)) {
  return new Promise((answered) => {
    messageBox(ui.desk, { title, text, sign, buttons, answer: answered, room: messageRoomNow() });
  });
}

// Writes the open city behind the game's "Saving..." box: `write()` does it and returns what the
// notice says after.  Returns whether it was saved.
async function behindSavingBox(write) {
  const box = openProgress(ui.desk, PROGRESS_TITLE.saving);
  box.set(0.15);
  await frameDrawnOnce();
  let said;
  try {
    said = await write();
  } catch (error) {
    console.error(error);
    box.close();
    showNotice('The city could not be saved: ' + error.message);
    return false;
  }
  box.set(1);
  await pauseFor(BOX_FULL_MS);
  box.close();
  showNotice(said);
  return true;
}

// The game's Save As window (the Load window saving into the browser's library), opened on a
// name.  Resolves to the name typed, or null when the window is shut.
function askSaveName(name) {
  return new Promise((answered) => {
    openLoadWindow(ui.desk, 'city', null, {
      save: answered,
      cancel: () => answered(null),
      name,
    });
  });
}

// Saves the open city into the browser's library (game/files/library.js): Save writes over the
// saved city it belongs to, under the city's name as it now is; Save As (`asked`), or a city not
// kept there yet, asks for a name in the game's Save As window first.  Where the browser keeps no
// library, the city goes to the downloads as a file, as before.  Returns whether it was saved.
async function saveOpenCity(asked = false) {
  if (!state.city) {
    return false;
  }
  if (!library.works) {
    return behindSavingBox(() => {
      const saved = saveCityFile();
      return LIBRARY_WORDS.noLibrary + ' Saved as “' + saved.name + '”.';
    });
  }
  // the city goes by state.name, which City Options may have changed since it was saved: Save
  // then keeps the saved city under the new name, unless another saved city has that name, when
  // the Save As window asks (with the game's "File Exists!" question), or where the new name could
  // be no file's name
  const home = savedHome();
  const taken = savedNamed(state.name);
  const renamedOver = home && taken && taken.id !== home.id;
  if (home && !asked && !renamedOver && !nameFault(state.name)) {
    return behindSavingBox(async () => {
      const city = await saveToLibrary(state.name, home.id);
      return LIBRARY_WORDS.savedNotice.replace('%s', city.name);
    });
  }
  const name = await askSaveName(state.name);
  if (!name) {
    return false;
  }
  return behindSavingBox(async () => {
    const city = await saveToLibrary(name);
    return LIBRARY_WORDS.savedNotice.replace('%s', city.name);
  });
}

// Opens a city of the folder behind the game's "Loading..." box, then shows the game's tip.  A
// scenario's file starts its scenario instead (game/start/scenario-window.js), its greeting in
// place of the tip.
// `options` is the Starter Town or Real City Terrain Options window's answer, with `terrain`
// true for a terrain, put on the city as it is read (city/new-city.js applyStartChoices).
async function loadChosenCity(index, options = null) {
  const desk = ui.desk;
  const box = openProgress(desk, PROGRESS_TITLE.loading);
  box.set(0.15);
  showPointer('wait cursor');
  await frameDrawnOnce();
  try {
    await openCity(
      index,
      options ? (city) => applyStartChoices(city, options, options.terrain) : null,
    );
    if (options) {
      // the city goes by the name chosen, and has changes the file has not
      state.name = options.name;
      state.unsaved = true;
    }
  } catch (error) {
    console.error(error);
    box.close();
    showPointer(ARROW);
    showNotice('That city could not be opened: ' + error.message);
    return;
  }
  box.set(1);
  await pauseFor(BOX_FULL_MS);
  box.close();
  showPointer(ARROW);
  const entry = state.cities[index];
  if (beginScenario(!!entry && /\.snr$/i.test(entry.path))) {
    return;
  }
  if (settings.tips) {
    openTips(desk);
  }
}

// With a city open that has changes, the game's save question before another city is opened.
// Returns whether to go on: no changes, the city saved, or the player chose not to save it.
async function savedFirst() {
  if (!state.city || !state.unsaved) {
    return true;
  }
  const answer = await askQuestion(fileWords(FILE_TEXT.saveFirst), [
    fileWords(FILE_TEXT.yes),
    fileWords(FILE_TEXT.no),
  ]);
  return answer === 0 ? !!(await saveOpenCity()) : answer > 0;
}

// Opens a city of state.cities as the Load City window's tick does, the save question first: our
// settings window's Saved cities page.  Returns whether it was opened.
export async function openListedCity(index) {
  if (!(await savedFirst())) {
    return false;
  }
  await loadChosenCity(index);
  return true;
}

// Opens the game's Load City window for a kind of file ('city', 'starter', 'terrain', or
// 'scenario' for the game's Load Scenario).  With a
// city open that has changes, the game's save question comes first.
async function loadFromFolder(kind) {
  if (!(await savedFirst())) {
    return;
  }
  // the Load City window opens on the cities kept in the browser where there are any (beyond the
  // game: they are the player's own)
  const kept = kind === 'city' && library.cities.some((city) => !city.auto);
  openLoadWindow(ui.desk, kind, pickedFor(kind), kept ? { folder: LIBRARY_FOLDER } : {});
}

// What the Load window does with the file picked: Load Starter Town and Load Real City Terrain
// open the New City Options window in their modes first (SIMINIT.DLL 0x10009a95: the load
// commands 0x63172b74 and 0x23172af2 go to 0x1000985b, the others load at once), whatever folder
// the file was picked from, as the game goes by the command.  The tick loads the file with the
// choices; the X brings the Load window back (an estimate: the game's load loop was read only so
// far as that it asks again).
function pickedFor(kind) {
  if (kind !== 'starter' && kind !== 'terrain') {
    return loadChosenCity;
  }
  const picked = (index) => {
    openNewCityWindow(
      ui.desk,
      (choice) => loadChosenCity(index, { ...choice, terrain: kind === 'terrain' }),
      () => openLoadWindow(ui.desk, kind, picked),
      null,
      kind,
    );
  };
  return picked;
}

// The newest autosave, offered as the page opens where nothing was saved after it (ours: the game
// has no autosaves).
function offerResume() {
  const offer = resumeOffer();
  if (!offer || ui.desk.find('message')) {
    return;
  }
  const text = LIBRARY_WORDS.resume
    .replace('%s', offer.city.name)
    .replace('%t', agoWords(offer.city.savedAt));
  messageBox(ui.desk, {
    title: LIBRARY_WORDS.resumeTitle,
    text,
    sign: SIGN.question,
    buttons: [LIBRARY_WORDS.resumeYes, LIBRARY_WORDS.resumeNo],
    answer: (index) => {
      if (index === 0 && !state.city) {
        loadChosenCity(offer.index);
      }
    },
  });
}

// Exit, from a city: the game's two questions, then its opening screens again.  From the menu:
// the first question, then where the game would have closed.
async function exitGame() {
  const leaving = await askQuestion(fileWords(FILE_TEXT.leaving), [
    fileWords(FILE_TEXT.ok),
    fileWords(FILE_TEXT.cancel),
  ]);
  if (leaving !== 0) {
    return;
  }
  if (!state.city) {
    if (isFullScreen()) {
      leaveFullScreen();
    }
    showLeft();
    return;
  }
  const save = await askQuestion(fileWords(FILE_TEXT.saveFirst), [
    fileWords(FILE_TEXT.yes),
    fileWords(FILE_TEXT.no),
  ]);
  if (save < 0 || (save === 0 && !(await saveOpenCity()))) {
    return;
  }
  toMainMenu();
}

// The open city goes and the opening screens come back (Exit, and a scenario's Return to Main
// Menu).
function toMainMenu() {
  endScenario();
  closeCity();
  soundMenu();
  showTitle();
  showMenu();
}

// Leaves the game with no question: the city goes, and where the game would have closed is shown,
// as the menu's Exit leaves (the window that throws the mayor out ends the game so: SIMUI.DLL
// 0x10004159 posts 0x635d7e57, which SIMCITY.DLL 0x10007c9c hands to the application, asking
// nothing).
export function quitGame() {
  if (state.city) {
    closeCity();
  }
  if (isFullScreen()) {
    leaveFullScreen();
  }
  showLeft();
}

// Start New City: the game's New City Options window, then the Terrain Edit screen
// (terrain-edit.js).  Where no city can be made, a message of ours says why.  Over a city (the
// Settings menu's New City) the city goes only when the tick is pressed: its X leaves it open.
function newCity() {
  if (ui.desk.find('newcity')) {
    return;
  }
  openNewCityWindow(ui.desk, (choice) => {
    if (state.city) {
      closeCity();
    }
    return startNewCity(ui.desk, choice, (text) => {
      messageBox(ui.desk, {
        title: fileWords(['sc3stringswindow', 0x228]),
        text,
        sign: SIGN.warning,
        buttons: [fileWords(FILE_TEXT.ok)],
      });
    });
  });
}

// The Settings menu's New City: with a city open that has changes, the game's save question
// first, as before loading (an estimate: the question the game asks here was not read).
async function newCityOverCity() {
  if (state.city && state.unsaved) {
    const answer = await askQuestion(fileWords(FILE_TEXT.saveFirst), [
      fileWords(FILE_TEXT.yes),
      fileWords(FILE_TEXT.no),
    ]);
    if (answer < 0 || (answer === 0 && !(await saveOpenCity()))) {
      return;
    }
  }
  newCity();
}

// Connects the menu's buttons and the Settings menu's commands.
export function wireFiles() {
  onMenu('load', () => loadFromFolder('city'));
  onMenu('starter', () => loadFromFolder('starter'));
  onMenu('terrain', () => loadFromFolder('terrain'));
  onMenu('exit', exitGame);
  onMenu('new', newCity);
  onMenu('scenario', () => loadFromFolder('scenario'));
  onCommand(...FILE_COMMANDS.save, () => saveOpenCity(false));
  onCommand(...FILE_COMMANDS.saveAs, () => saveOpenCity(true));
  library.offer = offerResume;
  watchAutosaves();
  onCommand(...FILE_COMMANDS.loadCity, () => loadFromFolder('city'));
  onCommand(...FILE_COMMANDS.loadStarter, () => loadFromFolder('starter'));
  onCommand(...FILE_COMMANDS.loadTerrain, () => loadFromFolder('terrain'));
  onCommand(...SCENARIO_COMMANDS.load, () => loadFromFolder('scenario'));
  // a scenario's results: play it again from its file, choose another, or the opening screens.
  // A scenario carried on from a city saved partway, or saved since it began, has no .SNR open to
  // start again from: Play Again opens Load Scenario (ours: what the game's button opens then was
  // not read)
  wireScenarios({
    replay: () => {
      const entry = state.cities[state.cityIndex];
      if (entry && /\.snr$/i.test(entry.path)) {
        loadChosenCity(state.cityIndex);
      } else {
        loadFromFolder('scenario');
      }
    },
    another: () => loadFromFolder('scenario'),
    menu: toMainMenu,
  });
  onCommand(...FILE_COMMANDS.exit, exitGame);
  onCommand(...FILE_COMMANDS.newCity, newCityOverCity);
  // a city waits while New City Options is up over it (an estimate, as the game's other windows
  // of the Settings menu)
  const waitedBefore = clock.waits;
  clock.waits = () => !!(waitedBefore && waitedBefore()) || !!(ui.desk && ui.desk.find('newcity'));
}
