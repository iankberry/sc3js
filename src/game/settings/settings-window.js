// Our own settings window, SC3JS's and not the game's: plain HTML laid over the canvas, in a look
// that is not the game's, so that it is never taken for part of the game and works even when the
// kit is what is broken.  It does not stop the clock.  Its pages are tabs down its left side: General,
// Saved cities (saved-cities.js), Game files, Beyond the game, Cheats (cheat-list.js), Keys and
// Information.  What the game itself sets (sound, music, traffic, tips) is in the game's own
// Preferences window, which General opens.  docs/ui/INTERFACE-NOTES.md, "Full screen, and a
// settings window of our own".
/* global BUILD_STAMP -- { commit, date, built }: build.py writes it into game.html */
import { resetSound, soundSettings, soundState } from '../../app/audio.js';
import { EXTENSIONS, extensionOn, setExtension } from '../../app/extensions.js';
import { cityFigures, perfFigures } from '../../app/figures.js';
import { copyBytes } from '../../app/folder-store.js';
import { bytesWords } from '../files/library-layout.js';
import { LANGUAGES, language } from '../../app/language.js';
import { onSettings, resetSettings, setSetting, settings } from '../../app/settings.js';
import { state } from '../../app/state.js';
import { BUILDING_TEXT, buildingWords } from '../buildings/building-lists.js';
import { showCheats } from './cheat-list.js';
import { el } from '../elements.js';
import { filesRead, forgetFolder, showStart } from '../files/folder.js';
import {
  canFullScreen,
  fullScreen,
  isFullScreen,
  toggleFullScreen,
  watchFullScreen,
} from '../fullscreen.js';
import { pointerSeen } from '../input.js';
import { keysRead } from '../keys.js';
import { opening, openingAgain } from '../start/opening.js';
import { showSavedCities, wireSavedCities } from './saved-cities.js';
import { pointerShown } from '../pointers.js';
import { openPreferences } from './preferences-window.js';
import { tipNumbers } from '../start/tips-window.js';
import { deskScale, display, layDesk, ui } from '../screen.js';
import { toolbarNow } from '../frame/toolbar.js';
import { inHand } from '../frame/tools.js';

// How often the Information page is brought up to date while it is open.
const INFO_EVERY = 1000;

let infoTimer = 0;

// What had the keyboard before the window opened, to give it back.
let before = null;

// Whether our window is open.
export const oursOpen = () => !el('ours').hidden;

// Everything the Information page says, as [heading, [[name, value] ...]] for each part: one
// source for the page, for the text that is copied and for the tests.
export function information() {
  const city = cityFigures();
  const perf = perfFigures();
  const desk = ui.desk;
  const folder = state.folder;
  const yesNo = (value) => (value ? 'yes' : 'no');
  const sound = soundState();
  const volumes = soundSettings();
  return [
    [
      'The game',
      city
        ? [
            ['City', city.name],
            ['File', city.file],
            ['Map', city.size + ' x ' + city.size + ' tiles'],
            ['Date', city.date],
            ['Clock', city.speed ? 'speed ' + city.speed : 'paused'],
            ['Clock held for a disaster', yesNo(city.held)],
            ['Days simulated since the page opened', String(perf.days)],
            ['Simulation running', yesNo(city.simulating)],
            ['Buildings', city.buildings.toLocaleString()],
            ['Moving things drawn', String(perf.movers)],
            ['Zoom, turn', city.zoom + ' of 5, ' + city.turn * 90 + '°'],
            [
              'Windows of the game open',
              desk
                ? desk.windows
                    .filter((w) => !w.panel)
                    .map((w) => w.name)
                    .join(', ') || 'none'
                : 'none',
            ],
            [
              'Frame round the city',
              desk
                ? desk.windows
                    .filter((w) => w.panel)
                    .map((w) => w.name + ' ' + w.w + ' x ' + w.h + ' at ' + w.x + ', ' + w.y)
                    .join('; ') || 'not up'
                : 'not up',
            ],
            ['Tool in hand', state.tool + (inHand() ? ' (0x' + inHand().toString(16) + ')' : '')],
            ['Toolbar menu open', toolbarNow().open ? 'root ' + toolbarNow().open : 'none'],
            ['Pointer shown', pointerShown() || 'the browser’s'],
            [
              'Keyboard shortcuts of the game read',
              keysRead()
                ? String(keysRead())
                : 'none: the copy of the game kept in this browser was made before the page read them; choose the folder again',
            ],
          ]
        : [
            ['City', 'none open'],
            [
              'Opening screens',
              opening.stage
                ? { menu: 'the main menu', credits: 'the credits' }[opening.stage] ||
                  'the title picture'
                : 'not up',
            ],
            [
              'Windows of the game open',
              desk
                ? desk.windows
                    .filter((w) => !w.panel)
                    .map((w) => w.name)
                    .join(', ') || 'none'
                : 'none',
            ],
          ],
    ],
    [
      'The game’s files',
      [
        [
          'Read from',
          filesRead.served
            ? 'the files served with the page'
            : folder
              ? (folder.kept === 'copy' ? 'the copy kept in this browser of ' : 'the folder ') +
                folder.name
              : 'nothing yet',
        ],
        ['Files of game data read', String(filesRead.data)],
        ['Files of the interface read', String(filesRead.ui)],
        ['Cities found', String(filesRead.cities)],
        [
          'Tips of the game read',
          desk && tipNumbers(desk.paint.art).length
            ? String(tipNumbers(desk.paint.art).length)
            : 'none: the copy of the game kept in this browser was made before the page read them; choose the folder again',
        ],
        [
          'Texts of the building windows read',
          desk && buildingWords(desk.paint.art, BUILDING_TEXT.available)
            ? 'yes'
            : 'none: the copy of the game kept in this browser was made before the page read them; choose the folder again',
        ],
        ['Missing', filesRead.missing.join(', ') || 'nothing'],
      ],
    ],
    [
      'Performance',
      [
        ['Frames a second', perf.frames + ' (' + perf.painted + ' drawn)'],
        ['Drawing a frame', perf.drawMs + ' ms'],
        ['Making the city’s picture', perf.pictureMs + ' ms'],
        ['A simulated day', perf.dayMs + ' ms'],
        ['Canvas', display.w + ' x ' + display.h + ' pixels of the city'],
        [
          'Interface',
          desk ? desk.w + ' x ' + desk.h + ' game pixels at scale ' + deskScale() : 'not started',
        ],
        ['Screen pixels to a city pixel', String(display.cell)],
        ['Screen’s pixel ratio', String(Math.round(display.ratio * 1000) / 1000)],
        ['Window in screen pixels', display.deviceW + ' x ' + display.deviceH],
        [
          'Decoded interface art held',
          desk ? Math.round((desk.paint.held * 4) / 1024) + ' KB' : '0 KB',
        ],
        ['Times the windows were drawn', desk ? String(desk.drawn) : '0'],
        [
          'Full screen',
          yesNo(isFullScreen()) +
            (fullScreen.refused ? ' (refused: ' + fullScreen.refused + ')' : ''),
        ],
        ['Pointer last on the page', pointerSeen()[0]],
        ['Pointer last left the page', pointerSeen()[1]],
      ],
    ],
    [
      'Sound',
      [
        [
          'Sound',
          !sound.on
            ? 'off: ' + sound.why
            : sound.running
              ? 'on'
              : 'waiting for the first click or key (the browser’s rule)',
        ],
        ['Sound files found', String(sound.files)],
        ['Song', sound.song || (sound.on ? 'none (music ' + sound.music + ')' : 'none')],
        [
          'Volumes',
          'music ' +
            volumes.music +
            ', effects ' +
            volumes.effects +
            ', ambience ' +
            volumes.ambience +
            (volumes.muted ? ', muted' : ''),
        ],
        ['Background loops held', sound.held.join(', ') || 'none'],
        ['Voices of the ambience playing', String(sound.voices.length)],
      ],
    ],
    [
      'This build',
      [
        ['Commit', BUILD_STAMP.commit + (BUILD_STAMP.date ? ' of ' + BUILD_STAMP.date : '')],
        ['Built', BUILD_STAMP.built],
        ['Browser', navigator.userAgent],
      ],
    ],
  ];
}

// The same as text, to paste into a report.
export function reportText() {
  return information()
    .map(
      ([heading, rows]) =>
        heading + '\n' + rows.map(([name, value]) => '  ' + name + ': ' + value).join('\n'),
    )
    .join('\n\n');
}

// Fills the Information page.
function showInformation() {
  const body = el('infobody');
  const parts = information().map(([heading, rows]) => {
    const section = document.createElement('section');
    const title = document.createElement('h3');
    title.textContent = heading;
    const table = document.createElement('table');
    for (const [name, value] of rows) {
      const row = table.insertRow();
      const head = document.createElement('th');
      head.scope = 'row';
      head.textContent = name;
      row.appendChild(head);
      row.insertCell().textContent = value;
    }
    section.append(title, table);
    return section;
  });
  body.replaceChildren(...parts);
}

// Brings the General, Game files and Beyond the game pages up to date with how things stand.
function showSettings() {
  for (const radio of document.querySelectorAll('#scalerow input')) {
    radio.checked = +radio.value === settings.scale;
  }
  el('fullatstart').checked = settings.fullAtStart;
  el('edgescroll').checked = settings.edgeScroll;
  el('pauseaway').checked = settings.pauseAway;
  el('showfps').checked = settings.showFps;
  for (const one of EXTENSIONS) {
    el('extension-' + one.id).checked = extensionOn(one.id);
  }
  el('language').value = settings.language;
  // the files were read in the language the page opened with (app/language.js)
  el('languagenote').hidden = settings.language === language();
  el('fullnow').textContent = isFullScreen() ? 'Leave full screen' : 'Full screen';
  el('fullnow').disabled = !canFullScreen();
  // the game's Preferences window is drawn with the kit, there once the game's files are read
  el('openprefs').disabled = !ui.desk;
  const folder = state.folder;
  // a folder, or the installer the game was read out of (app/installer.js)
  const what = folder && /\.exe$/i.test(folder.name) ? 'installer' : 'folder';
  el('folderline').textContent = filesRead.served
    ? 'The game is read from the files served with the page; there is no folder to choose.'
    : folder
      ? folder.kept === 'copy'
        ? 'The game is read from the copy of the ' +
          what +
          ' “' +
          folder.name +
          '” kept in this browser. The viewer opens the same copy.'
        : 'The game is read from the ' +
          what +
          ' “' +
          folder.name +
          '”' +
          (folder.kept
            ? ', which is remembered for the next visit (the viewer opens it too).'
            : '.')
      : 'No folder is open.';
  el('folderbuttons').hidden = filesRead.served;
  el('forgetfolder').disabled = !folder || !folder.kept;
  showCopy(folder);
}

// The size of the copy of the game kept in the browser, and the button that deletes it, which
// otherwise forgets the remembered folder.
async function showCopy(folder) {
  const copy = !!folder && folder.kept === 'copy';
  el('forgetfolder').textContent = copy ? 'Delete the copy' : 'Forget it';
  el('copyline').hidden = !copy;
  if (!copy) {
    return;
  }
  let words = 'The copy takes space in this browser.';
  try {
    words =
      'The copy takes ' +
      bytesWords(await copyBytes()) +
      ' in this browser. Deleting it frees that; the page then asks for the folder or installer the next time it opens.';
  } catch (error) {
    console.warn(error);
  }
  el('copyline').textContent = words;
}

// The window's pages, by the name in their tab's and panel's ids (tabgeneral, pagegeneral...).
const PAGES = ['general', 'cities', 'files', 'extras', 'cheats', 'keys', 'info'];

// The page last shown, shown again when the window opens.
let shownPage = 'general';

// Shows one of the window's pages.
function showPage(which) {
  shownPage = which;
  for (const name of PAGES) {
    el('page' + name).hidden = name !== which;
    const tab = el('tab' + name);
    tab.setAttribute('aria-selected', String(name === which));
    // the tabs are one stop of the Tab key, the arrows go between them
    tab.tabIndex = name === which ? 0 : -1;
  }
  clearInterval(infoTimer);
  if (which === 'info') {
    showInformation();
    infoTimer = setInterval(showInformation, INFO_EVERY);
  } else if (which === 'cheats') {
    el('cheatstatus').textContent = '';
    showCheats();
  } else if (which === 'cities') {
    showSavedCities();
  } else {
    showSettings();
  }
}

// Opens our window, or closes it.
export function toggleOurs() {
  const open = !oursOpen();
  el('ours').hidden = !open;
  el('gear').setAttribute('aria-expanded', String(open));
  clearInterval(infoTimer);
  if (open) {
    before = document.activeElement;
    showPage(shownPage);
    el('oursclose').focus();
  } else if (before && before.focus) {
    before.focus();
  }
}

// Connects the gear and everything in our window.
export function wireOurs() {
  el('gear').onclick = toggleOurs;
  el('oursclose').onclick = toggleOurs;
  // a click beside the window closes it
  el('ours').addEventListener('pointerdown', (event) => {
    if (event.target === el('ours')) {
      toggleOurs();
    }
  });
  for (const name of PAGES) {
    el('tab' + name).onclick = () => showPage(name);
  }
  // the arrow keys go up and down the tabs, Home and End to the first and the last
  el('ourstabs').addEventListener('keydown', (event) => {
    const at = PAGES.indexOf(shownPage);
    const to = {
      ArrowUp: at - 1,
      ArrowDown: at + 1,
      Home: 0,
      End: PAGES.length - 1,
    }[event.key];
    if (to === undefined || !(event.target instanceof HTMLButtonElement)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const name = PAGES[(to + PAGES.length) % PAGES.length];
    showPage(name);
    el('tab' + name).focus();
  });
  // the build, its commit's date and more on the Information page
  el('oursbuild').textContent = 'Build ' + BUILD_STAMP.commit;
  for (const radio of document.querySelectorAll('#scalerow input')) {
    radio.onchange = () => setSetting('scale', +radio.value);
  }
  el('fullatstart').onchange = (event) => setSetting('fullAtStart', event.target.checked);
  el('edgescroll').onchange = (event) => setSetting('edgeScroll', event.target.checked);
  el('pauseaway').onchange = (event) => setSetting('pauseAway', event.target.checked);
  el('showfps').onchange = (event) => setSetting('showFps', event.target.checked);
  el('fullnow').onclick = () => toggleFullScreen();
  el('changefolder').onclick = () => {
    toggleOurs();
    showStart();
  };
  el('forgetfolder').onclick = async () => {
    const copy = state.folder && state.folder.kept === 'copy';
    await forgetFolder();
    showSettings();
    el('folderline').textContent += copy
      ? ' The copy is deleted: the page will ask for the game the next time.'
      : ' It is forgotten: the page will ask for it the next time.';
  };
  const languages = el('language');
  for (const one of LANGUAGES) {
    const option = document.createElement('option');
    option.value = one.folder;
    option.textContent = one.name;
    languages.append(option);
  }
  languages.onchange = () => {
    setSetting('language', languages.value);
    showSettings();
  };
  el('languagenow').onclick = () => location.reload();
  // a row for each piece beyond the game: its switch and a line on what it does
  for (const one of EXTENSIONS) {
    const label = document.createElement('label');
    label.className = 'chk';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = 'extension-' + one.id;
    box.onchange = () => setExtension(one.id, box.checked);
    label.append(box, ' ' + one.name);
    const about = document.createElement('p');
    about.className = 'hint';
    about.textContent = one.about;
    el('extensionrows').append(label, about);
  }
  // the game's own settings, sound among them, are in its Preferences window
  el('openprefs').onclick = () => {
    if (ui.desk) {
      toggleOurs();
      openPreferences(ui.desk);
    }
  };
  el('resetours').onclick = () => {
    resetSettings();
    resetSound();
  };
  el('copyreport').onclick = async () => {
    try {
      await navigator.clipboard.writeText(reportText());
      el('copied').textContent = 'Copied.';
    } catch {
      el('copied').textContent = 'The browser would not copy it; select the text above instead.';
    }
  };
  wireSavedCities(toggleOurs);
  // a setting changed (here, or put back): the interface is laid out at its scale again
  onSettings(() => {
    layDesk();
    openingAgain();
    state.dirty = true;
    if (oursOpen()) {
      showSettings();
    }
  });
  watchFullScreen(() => {
    if (oursOpen()) {
      showSettings();
    }
  });
}
