// What the game's interface is drawn from, read from the player's own folder: the pictures of
// Apps/Res/UI/Shared, the fonts and text tables of Apps/Res/Text/<language>, the mouse pointers and
// the list of keyboard shortcuts (Apps/Res/Hotkeys/<language>.IXF).  Where the folder is handed
// over in more than one language, the language chosen is kept and English fills its gaps
// (app/language.js).
// docs/ui/INTERFACE-NOTES.md says what is where.  Like Assets, it is handed the files one at a time
// and leaves the browser alone, so the checks read it in Node; nothing is decoded before it is
// asked for.
import { language, languageOf, languageRank } from '../app/language.js';
import { parseFont } from '../formats/fbf.js';
import { HOTKEY_CITY_VIEW, HOTKEY_ENTRY, parseHotkeys } from '../formats/hotkeys.js';
import { IXF, isIXF } from '../formats/ixf.js';
import { parsePointer } from '../formats/pointer.js';
import { parseTextTable } from '../formats/text-table.js';
import { UI_PICTURE, decodeUiPicture, uiPictureSize } from '../formats/ui-picture.js';

// The picture files, by the number every entry of the file carries (it is also the first part of
// most of their names).
export const UI_FILE = {
  // the window kit: body, title plates, close box, OK, tick box, radio, slider, scroll bar
  sys: 0x82b9b75b,
  // more controls: the volume steps, spinners
  other: 0x22dec92d,
  // pill buttons and round buttons
  gonzo: 0x42dec7d2,
  // the opening screens
  main: 0x82b9b75c,
  // the frame round the city at 800 wide and up, at 640, and the information bars
  frame: 0x02f78c6d,
  frame640: 0x00640480,
  bar800: 0x00800600,
  bar1024: 0x01024768,
  maps: 0x000005e5,
  advisors: 0x52db60a0,
  topics: 0x831d112b,
  terrain: 0x22dec90f,
  schemes: 0x85535958,
  dialogs: 0xc2bf3646,
};

// The text tables the interface's own windows use, by file name without its ending: the tips of
// the day among them (TOD), the credits, the building windows' three (BldCatalog) and the
// Building Architect's (BAMBEStringsMain), whose questions the Building List Editor asks.  The last
// is the later edition's, with the Query window's "Replace".  The ticker's own headlines are in
// three: the first edition's, the later edition's (MBE: its disasters) and the Holidays' (its two
// buildings and the parades).
const TEXT_TABLES =
  /\/(bambestringsmain|sc3strings(window|gui|menu|message|app|tod|credits|bldcatalog(_2|_holidays)?|advisor(heading|message|ticker|help|helptitles)|newstickermessages|newstickertriggered)|sc3(mbe|holidays)stringsnewstickertriggered|sc3mbestringsadvisor(heading|message|ticker)|sc3(holidays)?stringspetitioner(advice|button1|button2|heading|message|name|reaction1|reaction2|ticker|tickerx|tickery)|sestringsui)\.ixf$/;

// The tables the later edition numbers on from 0x191 (Sc3MBEStringsAdvisor...: the toxic cloud's,
// the locusts' and space junk's topics): the same table to the game (each IXF's entries are of
// the same type as the first edition's), so a number not in a table is looked for in its later
// part.
const LATER_EDITION = {
  sc3stringsadvisorheading: 'sc3mbestringsadvisorheading',
  sc3stringsadvisormessage: 'sc3mbestringsadvisormessage',
  sc3stringsadvisorticker: 'sc3mbestringsadvisorticker',
};

// A scenario's words: any table of the language's folder that is none of the game's own (whose
// names begin SC3, BAT, BAMBE or SEStrings): the thirteen shipped scenarios' tables and TAICHUNG,
// and those of scenarios made with the Scenario Creator.  A scenario names its table by number (the
// type of its entries), so the tables are kept by that number too (textOf).
const SCENARIO_FILE_NAME = /\/(?!sc3|bat|bambe|sestrings)[^/]+\.ixf$/;

// The fonts, by file name without its ending.  The last two are the load and save windows', in
// colour.
const FONT_FILE = /\/(main9|main10|system9|title9|title12|serif17|systemloadsave(bat)?)\.fbf$/;

// The keyboard shortcuts' names, one file for each language.
const HOTKEY_FILE = /apps\/res\/hotkeys\/[^/]+\.ixf$/;

// A path as the tests of this module read it: forward strokes, small letters.
const tidy = (path) => path.replace(/\\/g, '/').toLowerCase();

export class UiArt {
  // Empty; addFile() fills it as the game's files are handed over.
  constructor() {
    // 'file:number' -> { bytes, decoded } for each picture
    this.pictures = new Map();
    // name -> font (formats/fbf.js)
    this.fonts = new Map();
    // table name -> Map from a text's number to the text; a table's number -> its name, for the
    // scenarios' tables
    this.texts = new Map();
    this.tableNames = new Map();
    // name -> { cursor, picture } bytes, and the pointers already decoded
    this.pointerFiles = new Map();
    this.pointers = new Map();
    // the city view's keyboard shortcuts (formats/hotkeys.js); empty where the folder kept in
    // the browser was copied before the page read that file
    this.hotkeys = [];
    this.files = 0;
    // the language each table, font and the shortcuts were read in, by name
    this.langOf = new Map();
  }
  // Whether a file of this language should take the place of what was read under `name` before:
  // the language chosen over English over any other.
  takes(name, file) {
    const lang = languageOf(file);
    if (this.langOf.has(name) && languageRank(lang) < languageRank(this.langOf.get(name))) {
      return false;
    }
    this.langOf.set(name, lang);
    return true;
  }
  // Which files under the game folder the interface is drawn from, in every language (a page reads
  // only those of the language chosen and English: app/language.js, readInLanguage).
  static wants(path) {
    const file = tidy(path);
    if (file.includes('apps/res/ui/shared/cursors/')) {
      return /\.(cur|bmp)$/.test(file);
    }
    if (file.includes('apps/res/ui/shared/')) {
      return /\/shared\/[^/]+\.ixf$/.test(file);
    }
    if (file.includes('apps/res/text/') && languageOf(file)) {
      return TEXT_TABLES.test(file) || FONT_FILE.test(file) || SCENARIO_FILE_NAME.test(file);
    }
    return HOTKEY_FILE.test(file) && !!languageOf(file);
  }
  // Takes one file of the game (its path and bytes) and keeps what the interface needs of it.
  addFile(path, bytes) {
    const file = tidy(path);
    const name = file
      .split('/')
      .pop()
      .replace(/\.[^.]+$/, '');
    if (file.includes('/cursors/')) {
      const pair = this.pointerFiles.get(name) || {};
      pair[file.endsWith('.cur') ? 'cursor' : 'picture'] = bytes;
      this.pointerFiles.set(name, pair);
      this.files++;
      return;
    }
    if (file.endsWith('.fbf')) {
      if (!this.takes('font:' + name, file)) {
        return;
      }
      this.fonts.set(name, parseFont(bytes, name.startsWith('systemloadsave')));
      this.files++;
      return;
    }
    if (!isIXF(bytes)) {
      return;
    }
    if (HOTKEY_FILE.test(file)) {
      if (!this.takes('hotkeys', file)) {
        return;
      }
      const ixf = new IXF(bytes);
      const entry = ixf.entries.find(
        (one) => one.type === HOTKEY_ENTRY && one.group === HOTKEY_CITY_VIEW,
      );
      if (entry) {
        this.hotkeys = parseHotkeys(String.fromCharCode(...ixf.get(entry)));
        this.files++;
      }
      return;
    }
    if (TEXT_TABLES.test(file)) {
      if (!this.takes('text:' + name, file)) {
        return;
      }
      this.texts.set(name, parseTextTable(bytes));
      this.files++;
      return;
    }
    if (file.includes('apps/res/text/') && SCENARIO_FILE_NAME.test(file)) {
      const ixf = new IXF(bytes);
      if (ixf.entries.length && this.takes('scenario:' + name, file)) {
        this.texts.set(name, parseTextTable(bytes));
        this.tableNames.set(ixf.entries[0].type >>> 0, name);
        this.files++;
      }
      return;
    }
    const ixf = new IXF(bytes);
    for (const entry of ixf.entries) {
      if (entry.number === UI_PICTURE && entry.length >= 24) {
        this.pictures.set(entry.type + ':' + entry.group, { bytes: ixf.get(entry), decoded: null });
      }
    }
    this.files++;
  }
  // Whether enough was found to draw a window: the kit's pictures and the fonts the windows use.
  get ready() {
    return (
      this.pictures.has(UI_FILE.sys + ':' + 0xe2b14588) &&
      ['main9', 'main10', 'system9', 'title9', 'title12'].every((name) => this.fonts.has(name))
    );
  }
  // What is missing of what `ready` asks for, in words, for a page to say.
  get missing() {
    const lacks = [];
    if (!this.pictures.has(UI_FILE.sys + ':' + 0xe2b14588)) {
      lacks.push('Apps/Res/UI/Shared/SYS.IXF');
    }
    for (const name of ['main9', 'main10', 'system9', 'title9', 'title12']) {
      if (!this.fonts.has(name)) {
        lacks.push('Apps/Res/Text/' + language() + '/' + name.toUpperCase() + '.FBF');
      }
    }
    return lacks;
  }
  // A picture by its file (UI_FILE) and number: { w, h, px } as formats/ui-picture.js gives it,
  // or null where the folder does not have it.
  picture(file, number) {
    const kept = this.pictures.get(file + ':' + number);
    if (!kept) {
      return null;
    }
    if (!kept.decoded) {
      kept.decoded = decodeUiPicture(kept.bytes);
    }
    return kept.decoded;
  }
  // The pictures of one file as [number, { w, h, format }], without decoding any.
  list(file) {
    const found = [];
    for (const [key, kept] of this.pictures) {
      const [of, number] = key.split(':').map(Number);
      if (of === file) {
        found.push([number, uiPictureSize(kept.bytes)]);
      }
    }
    return found;
  }
  // A font by name ('main9', 'title12' ...), or null.
  font(name) {
    return this.fonts.get(name) || null;
  }
  // A text of one of the interface's tables by its number, or '' where the table lacks it.
  text(table, number) {
    const texts = this.texts.get(table);
    const found = texts && texts.get(number);
    if (found) {
      return found;
    }
    const later = LATER_EDITION[table];
    return later ? this.text(later, number) : '';
  }
  // A text of a table known by its number (a scenario's), or '' where no table has it.
  textOf(table, number) {
    const name = this.tableNames.get(table >>> 0);
    return name ? this.text(name, number) : '';
  }
  // A pointer by its files' name in small letters ('query cursor'): { w, h, hotX, hotY, px }, or
  // null.
  pointer(name) {
    if (!this.pointers.has(name)) {
      const pair = this.pointerFiles.get(name);
      this.pointers.set(
        name,
        pair && pair.cursor && pair.picture ? parsePointer(pair.cursor, pair.picture) : null,
      );
    }
    return this.pointers.get(name);
  }
}
