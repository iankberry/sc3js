// The game's Load City window: the list of the folder's cities with each one's small map and
// figures, read from the record every city file carries (formats/city-preview.js).  The same
// window loads a starter town or a real city's terrain: it only opens in another folder under
// another title.  Laid out as on film (docs/ui/OPENING-SCREENS-NOTES.md, "Load Saved City"); what
// is an estimate is said there.  Beyond the game, its Open Other File button opens a city file from
// anywhere on the computer through the browser's own file window ("Beyond the game" there), and
// the window lists the cities kept in the browser (game/files/library.js) in a folder of their own,
// with buttons of ours to export and delete them; the same window is the game's Save As, saving
// into that folder (docs/ui/CITY-LIBRARY-NOTES.md).
import { pickFiles } from '../../app/pick-files.js';
import { setSetting, settings } from '../../app/settings.js';
import { state } from '../../app/state.js';
import { readScenario } from '../../city/scenario.js';
import { FILE_KIND, readPreview } from '../../formats/city-preview.js';
import { IXF } from '../../formats/ixf.js';
import { readBmp } from '../../formats/pointer.js';
import {
  Control,
  DropDown,
  EditField,
  Field,
  Label,
  ListBox,
  Paper,
  PictureButton,
  PillButton,
  TickBox,
} from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { SIGN, messageBox } from '../../gameui/message.js';
import { COLOUR, canvasOf } from '../../gameui/paint.js';
import { showNotice } from '../fullscreen.js';
import {
  deleteFromLibrary,
  exportEntry,
  exportOpenCity,
  importFiles,
  library,
  relabelLibrary,
  savedHome,
  savedNamed,
} from './library.js';
import {
  LIBRARY_FOLDER,
  LIBRARY_WORDS,
  SAVE_NAME_MOST,
  nameFault,
  sameName,
} from './library-layout.js';
import {
  FILE_ICON,
  LOAD_AT,
  LOAD_BEYOND,
  LOAD_FOLDER,
  LOAD_MAP,
  LOAD_TABLE,
  LOAD_TEXT,
  OTHER_FILE_ACCEPT,
  OTHER_FILE_WORDS,
  SAVE_TABLE,
  SAVE_TEXT,
  SCENARIO_LOAD,
  cityFolders,
  figureLines,
  folderRows,
  mapDiamond,
} from './load-layout.js';

// The small map's box: a picture made for the chosen file, or the game's sign where there is
// none.
// A scenario's picture stands on paper in a box of its own size, and nothing shows while there is
// no picture.
class SmallMap extends Control {
  constructor(x, y, w = LOAD_MAP, h = LOAD_MAP, onPaper = false) {
    super('map', x, y, w, h);
    this.image = null;
    this.onPaper = onPaper;
  }
  draw(g, paint) {
    if (this.onPaper) {
      paint.paper(g, this.x, this.y, this.w, this.h);
    }
    if (this.image) {
      g.drawImage(
        this.image,
        this.x + Math.floor((this.w - this.image.width) / 2),
        this.y + Math.floor((this.h - this.image.height) / 2),
      );
    } else if (!this.onPaper) {
      paint.piece(g, 'noMap', 0, this.x, this.y);
    }
  }
  get value() {
    return this.image ? this.image.width + ' x ' + this.image.height : '';
  }
}

// The records read so far, by the file's path.
const cityRecords = new Map();

// Reads a city file's record (once; a city of the library once each time it is written).
async function recordOf(entry) {
  const key = entry.library
    ? 'library ' + entry.library.id + ' ' + entry.library.savedAt
    : entry.path;
  if (!cityRecords.has(key)) {
    let record = null;
    try {
      record = readPreview(new Uint8Array(await entry.read()));
    } catch (error) {
      console.warn('The record of ' + entry.path + ' could not be read:', error);
    }
    cityRecords.set(key, record);
  }
  return cityRecords.get(key);
}

// The scenarios read so far, by the file's path (city/scenario.js).
const scenarioRecords = new Map();

// Reads a scenario's own records from its file, once.
async function scenarioOf(entry) {
  if (!scenarioRecords.has(entry.path)) {
    let scenario = null;
    try {
      scenario = readScenario(new IXF(new Uint8Array(await entry.read())));
    } catch (error) {
      console.warn('The scenario ' + entry.path + ' could not be read:', error);
    }
    scenarioRecords.set(entry.path, scenario);
  }
  return scenarioRecords.get(entry.path);
}

// Forgets the records read: the folder's files have changed.
export function forgetRecords() {
  cityRecords.clear();
}

// The browser's file window for city files (app/pick-files.js).
const pickCityFiles = (several, chosen) =>
  pickFiles('othercity', OTHER_FILE_ACCEPT, several, chosen);

// A file from elsewhere on the computer as one of state.cities, kept out of the window's list
// (`picked`): where the browser keeps no library of cities.  Returns its place there.
function addPickedFile(file) {
  state.cities.push({ path: file.name, read: () => file.arrayBuffer(), picked: true });
  return state.cities.length - 1;
}

// Asks a question over the window in the game's message box; `answered(index)` gets the button
// pressed (from 0), or -1 for its X.
function askOver(desk, title, text, buttons, answered, sign = SIGN.warning) {
  messageBox(desk, { title, text, sign, buttons, answer: answered });
}

// Opens the window on a desk, in the folder for `kind` ('city', 'starter', 'terrain' or
// 'scenario').
// `load(index)` is called with the place in state.cities of the file chosen, after the window is
// put away.  `options`:
//   folder   the folder to open in, in place of the kind's (the library's, game/files/library.js)
//   title    the window's title in place of the kind's (Customize Your City's Import Set window,
//            the game's city file window under its own title)
//   save     the same window as the game's Save As: it lists the cities kept in the browser, its
//            File Name is typed into, and the tick calls `save(name)` with the name, after the
//            window is put away (and after the game's question where a city of that name is
//            kept); `name` is the name it opens with, `cancel()` is called if it is shut instead
// Returns the window.
export function openLoadWindow(desk, kind, load, options = {}) {
  const art = desk.paint.art;
  const saving = !!options.save;
  relabelLibrary();
  let { folders, top } = cityFolders(state.cities);
  const words = (number) => art.text(LOAD_TABLE, number);
  const message = (number) => art.text(SAVE_TABLE, number);
  let done = false;
  const win = new GameWindow({
    name: 'load',
    w: LOAD_AT.w,
    h: LOAD_BEYOND.h,
    title: options.title
      ? options.title
      : saving
        ? words(SAVE_TEXT.title)
        : kind === 'scenario'
          ? art.text(SCENARIO_LOAD.table, SCENARIO_LOAD.title)
          : words(LOAD_TEXT[kind] || LOAD_TEXT.city),
    modal: true,
    strip: false,
    close: () => {
      if (!done && options.cancel) {
        options.cancel();
      }
    },
  });
  // where the window is: the folder, its rows, and the row chosen
  const now = { at: '', rows: [], chosen: -1 };
  const scenarios = kind === 'scenario' && !saving;
  const map = scenarios
    ? new SmallMap(...SCENARIO_LOAD.picture, true)
    : new SmallMap(...LOAD_AT.map);
  // Load Scenario's description and author
  const cardWords = SCENARIO_LOAD.words;
  const card = SCENARIO_LOAD.card;
  const cardLines = [0, 1, 2, 3, 4, 5].map(
    (i) =>
      new Label(
        card[0] + cardWords.inset,
        card[1] + cardWords.capitals + i * cardWords.line - desk.paint.capTop(cardWords.font),
        '',
        cardWords.font,
        cardWords.ink,
      ),
  );
  const authorLine = new Label(
    SCENARIO_LOAD.authorAt[0],
    SCENARIO_LOAD.authorAt[1] - desk.paint.capTop('main9'),
    '',
    'main9',
    SCENARIO_LOAD.authorInk,
  );
  const field = saving
    ? new EditField(...LOAD_AT.field, options.name || '', SAVE_NAME_MOST)
    : new Field(...LOAD_AT.field);
  const lines = [0, 1, 2, 3, 4].map(
    (i) =>
      new Label(
        LOAD_AT.figures[0],
        LOAD_AT.figures[1] + i * LOAD_AT.figures[2],
        '',
        'main9',
        COLOUR.faint,
      ),
  );
  // our buttons under the window: Export (loading) and Delete, for the row chosen
  const exportButton = new PillButton(
    LOAD_BEYOND.row[0],
    LOAD_BEYOND.row[1],
    LIBRARY_WORDS.export,
    () => exportChosen(),
  ).measure(desk.paint);
  const deleteButton = new PillButton(
    LOAD_BEYOND.row[0] + (saving ? 0 : exportButton.w + LOAD_BEYOND.gap),
    LOAD_BEYOND.row[1],
    LIBRARY_WORDS.delete,
    () => deleteChosen(),
  ).measure(desk.paint);
  const chosenRow = () => now.rows[now.chosen];
  const chosenEntry = () => {
    const row = chosenRow();
    return row && row.kind === 'file' ? state.cities[row.index] : null;
  };
  // which of our buttons can be pressed for the row chosen
  const showButtons = () => {
    const entry = chosenEntry();
    exportButton.disabled = !entry;
    deleteButton.disabled = !(entry && entry.library);
  };
  // shows the chosen row's map and figures, once its record is read
  const showChosen = async () => {
    const row = chosenRow();
    if (!saving) {
      field.text = row && row.kind === 'file' ? row.text : '';
    }
    map.image = null;
    for (const line of [...lines, ...cardLines, authorLine]) {
      line.text = '';
      line.lines = null;
    }
    showButtons();
    desk.touch();
    if (!row || row.kind !== 'file' || (!settings.cityStats && !scenarios)) {
      return;
    }
    const entry = state.cities[row.index];
    if (kind === 'scenario' && /\.snr$/i.test(entry.path)) {
      await showScenario(entry, row);
      return;
    }
    const record = await recordOf(entry);
    if (chosenRow() !== row || !settings.cityStats) {
      return;
    }
    if (record && record.picture) {
      const square = record.picture.w === record.picture.h && record.kind !== FILE_KIND.starter;
      map.image = canvasOf(square ? mapDiamond(record.picture) : record.picture);
    }
    // a file of the library whose record keeps no figures shows those it was kept with
    const figures = (record && record.figures) || (entry.library && entry.library.figures);
    if (figures) {
      figureLines(art, figures).forEach((text, i) => {
        lines[i].text = text;
        lines[i].lines = null;
      });
    }
    desk.touch();
  };
  // a scenario: its picture where the map goes, and its description and author where the
  // figures go
  const showScenario = async (entry, row) => {
    const scenario = await scenarioOf(entry);
    if (chosenRow() !== row || !scenario) {
      return;
    }
    if (scenario.picture) {
      try {
        map.image = canvasOf(readBmp(scenario.picture));
      } catch (error) {
        console.warn('The picture of ' + entry.path + ' could not be read:', error);
      }
    }
    const description = art.textOf(scenario.table, 0).replace(/\r\n?/g, '\n');
    const width = card[2] - cardWords.inset - cardWords.room;
    const texts = desk.paint.wrap(cardWords.font, description, width).filter((t) => t);
    texts.slice(0, cardLines.length).forEach((text, i) => {
      cardLines[i].text = text;
      cardLines[i].lines = null;
    });
    authorLine.text = art.text(SCENARIO_LOAD.table, SCENARIO_LOAD.author) + ' ' + scenario.author;
    authorLine.lines = null;
    desk.touch();
  };
  let fill = null;
  // goes into a folder (saving: the library's, its files only)
  const go = (folder, choose = null) => {
    ({ folders, top } = cityFolders(state.cities));
    now.at = folders.has(folder) ? folder : saving ? LIBRARY_FOLDER : '';
    now.rows = folderRows(folders, now.at);
    if (saving) {
      now.rows = now.rows.filter((row) => row.kind === 'file');
    }
    const wanted = choose === null ? -1 : now.rows.findIndex((row) => row.index === choose);
    if (wanted >= 0) {
      now.chosen = wanted;
    } else if (saving) {
      now.chosen = now.rows.findIndex((row) => sameName(row.text, field.text));
    } else {
      now.chosen = now.rows.findIndex((row) => row.kind === 'file');
    }
    fill();
    showChosen();
  };
  // saving: the name typed is checked, the game's question asked where a city of that name is
  // kept (unless it is the open city's own), then the window goes and the city is saved
  const saveTyped = () => {
    const name = field.text.trim();
    const fault = nameFault(name);
    if (fault) {
      askOver(
        desk,
        message(SAVE_TEXT.failed),
        message(SAVE_TEXT.invalid).replace('%s', name),
        [message(SAVE_TEXT.ok)],
        () => {},
      );
      return;
    }
    const finish = () => {
      done = true;
      win.shut();
      options.save(name);
    };
    const kept = savedNamed(name);
    const home = savedHome();
    if (kept && !(home && home.id === kept.id)) {
      askOver(
        desk,
        message(SAVE_TEXT.exists),
        message(SAVE_TEXT.overwrite),
        [message(SAVE_TEXT.yes), message(SAVE_TEXT.no)],
        (answer) => {
          if (answer === 0 && desk.find('load') === win) {
            finish();
          }
        },
        SIGN.question,
      );
      return;
    }
    finish();
  };
  // what the tick and a second click on a row do: a folder is gone into, a file loaded (saving:
  // the name in the field saved under)
  const accept = () => {
    const row = chosenRow();
    if (saving) {
      saveTyped();
      return;
    }
    if (!row) {
      return;
    }
    if (row.kind === 'up') {
      go(now.at.split('/').slice(0, -1).join('/'));
    } else if (row.kind === 'folder') {
      go(row.folder);
    } else {
      done = true;
      win.shut();
      load(row.index);
    }
  };
  // our Export: the chosen file to the browser's downloads, as it is kept
  const exportChosen = async () => {
    const entry = chosenEntry();
    if (!entry) {
      return;
    }
    try {
      const name = await exportEntry(entry);
      showNotice(LIBRARY_WORDS.exported.replace('%s', name));
    } catch (error) {
      console.error(error);
      showNotice('That city could not be exported: ' + error.message);
    }
  };
  // our Delete: the chosen city of the library taken out of it, after a question
  const deleteChosen = () => {
    const entry = chosenEntry();
    if (!entry || !entry.library) {
      return;
    }
    const row = chosenRow();
    askOver(
      desk,
      LIBRARY_WORDS.delete.replace('...', ''),
      LIBRARY_WORDS.deleteQuestion.replace('%s', row.text),
      [message(SAVE_TEXT.yes), message(SAVE_TEXT.no)],
      async (answer) => {
        if (answer !== 0) {
          return;
        }
        try {
          await deleteFromLibrary(entry.library.id);
        } catch (error) {
          console.error(error);
          showNotice('That city could not be deleted: ' + error.message);
        }
        if (desk.find('load') === win) {
          go(now.at);
        }
      },
      SIGN.question,
    );
  };
  // our Open Other File: files from anywhere on the computer, brought into the library where the
  // browser keeps one (one file is then loaded; several are listed in the library's folder)
  const openOther = () => {
    pickCityFiles(library.works, async (files) => {
      if (desk.find('load') !== win) {
        return;
      }
      if (!library.works) {
        done = true;
        win.shut();
        load(addPickedFile(files[0]));
        return;
      }
      const places = await importFiles(files, (file, error) =>
        showNotice('“' + file.name + '” could not be kept in this browser: ' + error.message),
      );
      if (desk.find('load') !== win || !places.length) {
        return;
      }
      if (places.length === 1) {
        done = true;
        win.shut();
        load(places[0]);
      } else {
        go(LIBRARY_FOLDER, places[0]);
      }
    });
  };
  fill = () => {
    win.clear();
    win.add(map, 'map');
    win.add(new Label(...LOAD_AT.lookIn, words(LOAD_TEXT.lookIn)), 'lookin');
    const list = new ListBox(
      ...LOAD_AT.list,
      now.rows.map((row) => row.text),
      now.chosen,
      (index) => {
        now.chosen = index;
        const row = chosenRow();
        if (saving && row) {
          field.text = row.text;
          field.chosen = false;
        }
        showChosen();
      },
    );
    list.files = true;
    list.icons = now.rows.map((row) => row.icon);
    list.twice = (index) => {
      now.chosen = index;
      accept();
    };
    list.show(Math.max(0, now.chosen));
    win.add(list, 'files');
    win.add(new Label(...LOAD_AT.fileName, words(LOAD_TEXT.fileName)), 'filenamelabel');
    win.add(field, 'filename');
    if (scenarios) {
      win.add(new Paper(...card), 'card');
      cardLines.forEach((line, i) => win.add(line, 'description' + (i + 1)));
      win.add(authorLine, 'author');
    } else {
      lines.forEach((line, i) => win.add(line, 'figure' + (i + 1)));
      win.add(
        new TickBox(...LOAD_AT.stats, words(LOAD_TEXT.showStats), settings.cityStats, (on) => {
          setSetting('cityStats', on);
          showChosen();
        }),
        'stats',
      ).sound = '';
    }
    // the game's sounds here (SIMINIT.DLL 0x100137ca, one handler for Load and Save): the tick
    // and the X 13, Show City Stats nothing
    win.add(new PictureButton(...LOAD_AT.ok, 'ok', accept), 'ok').sound = 'tick';
    if (win.closeBox) {
      win.closeBox.sound = 'tick';
    }
    if (saving) {
      // beyond the game: the open city as a file in the browser's downloads, as it stands
      win.add(
        new PillButton(...LOAD_AT.other, LIBRARY_WORDS.exportOpen, () => {
          try {
            showNotice(LIBRARY_WORDS.exported.replace('%s', exportOpenCity()));
          } catch (error) {
            console.error(error);
            showNotice('The city could not be exported: ' + error.message);
          }
        }),
        'export',
      );
    } else {
      // beyond the game: a city file from anywhere on the computer, loaded as a chosen one is (in
      // Load Scenario, in our row under the window, where the game has the author)
      const other = new PillButton(
        ...(scenarios ? LOAD_BEYOND.row : LOAD_AT.other),
        OTHER_FILE_WORDS,
        openOther,
      ).measure(desk.paint);
      win.add(other, 'other');
      if (scenarios) {
        exportButton.x = other.x + other.w + LOAD_BEYOND.gap;
      }
      win.add(exportButton, 'exportfile');
    }
    if (library.works && !scenarios) {
      win.add(deleteButton, 'delete');
    }
    showButtons();
    // the folders from the top one down to this one; choosing one goes back up to it (saving:
    // the library's alone)
    const steps = now.at ? now.at.split('/') : [];
    const chain = saving ? [LIBRARY_FOLDER] : [top, ...steps];
    const folderList = new DropDown(...LOAD_AT.folders, chain, chain.length - 1, (index) => {
      if (!saving) {
        go(steps.slice(0, index).join('/'));
      }
    }).forFiles(chain.map(() => FILE_ICON.folder));
    win.add(folderList, 'folders');
    desk.touch();
  };
  win.enter = accept;
  const wanted = options.folder !== undefined ? options.folder : LOAD_FOLDER[kind] || '';
  const start = [...folders.keys()].find((key) => key.toLowerCase() === wanted.toLowerCase());
  go(saving ? LIBRARY_FOLDER : start === undefined ? '' : start);
  // the game's part where the game has it (the middle of the screen); our row hangs below it
  const opened = desk.open(
    win,
    Math.floor((desk.w - LOAD_AT.w) / 2),
    Math.max(0, Math.min(Math.floor((desk.h - LOAD_AT.h) / 2), desk.h - LOAD_BEYOND.h)),
  );
  if (saving) {
    desk.setFocus(field);
    field.chosen = true;
  }
  return opened;
}
