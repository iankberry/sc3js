// The asset library: everything the rest of the code needs from the game's Apps folder (artwork,
// the tables that say what to draw, the tiling rules, prices, settings and texts), read once and
// looked up by number.
// Works in a browser and in Node; the page and the checks each hand it the files one at a time with
// addFile().
import { languageRank } from '../app/language.js';
import { moverLoading } from './movers.js';
import { madeBuildingLoading } from './made-buildings.js';
import { userBuildingLoading } from './user-buildings.js';
import { IXF, isIXF } from '../formats/ixf.js';
import { parseCosts, parseFamilies, parsePak, parseStates } from '../formats/settings.js';
import { decodeSprite, parseBMP } from '../formats/sprite.js';
import { parseBIN, parseTKB } from '../formats/tables.js';
import { parseTextTable } from '../formats/text-table.js';
import { extend } from '../util/extend.js';

// The game's files of petitioners' words: Sc3StringsPetitioner<part>.IXF, and the same for the
// holiday petitioners (Sc3HolidaysStringsPetitioner<part>.IXF).
// the ticker's headlines for what happens in a city, the game's own file and the one the
// expansion added (its whirlpool, toxic cloud, locusts and space junk): 'base' and 'mbe'
// the ticker's headlines: the base game's and the add-on's, and the advisors' (the headline that
// reports a disaster's damage)
const TICKER_FILE = /\/sc3(mbe)?strings(newstickertriggered|advisorticker)\.ixf$/;

// The game's names of its buildings, one table for each language: Sc3StringsBuildings.IXF and
// SC3StringsBuildings_Holidays.IXF (both group 0xa1096a4f of the game's database: SYS.PAK's
// Default.ini [DBSegments]) and SC3MBEStringsBuildings.IXF (group 0x453bbde0).  A building's
// record names its text by property 0x6d (docs/ui/LANGUAGES-NOTES.md).
const NAME_FILE =
  /\/(sc3strings(buildings(_holidays)?|bldcatalog(_2|_holidays)?)|sc3mbestringsbuildings)\.ixf$/;
// the group each table's texts are named by (a building's property names a text as [type, group,
// number]); the catalogue's tables hold what the building windows say of a building and a
// landmark's city, which the Query window gives as its Place of Origin
const NAME_GROUP = {
  sc3stringsbuildings: 0xa1096a4f,
  sc3stringsbuildings_holidays: 0xa1096a4f,
  sc3mbestringsbuildings: 0x453bbde0,
  sc3stringsbldcatalog: 0x62e69238,
  sc3stringsbldcatalog_holidays: 0x62e69238,
  sc3stringsbldcatalog_2: 0x1a15d9ee,
};

const PETITION_FILE =
  /\/sc3(holidays)?stringspetitioner(heading|name|message|button1|button2|reaction1|reaction2)\.ixf$/;

// ---------- Asset library: everything the renderer needs from Apps/Res ----------
export class Assets {
  // Empty tables; addFile() fills them as the game's files are handed over.
  constructor() {
    this.base = Assets.store();
    this.sets = new Map();
    this.seasonal = Assets.store();
    this.clashes = [];
    // the stores looked in, first first: a city's add-on sets, the holiday records, the rest
    this.active = [this.seasonal, this.base];
    this.cache = new Map();
    this.palettes = {};
    this.landPalettes = new Map();
    this.files = 0;
    this.rules = {};
    // the landfill's tiling rules: sets 1-6 and the start rule (addFile)
    this.landfillRules = { sets: [], start: null };
    // the groups of pieces the bulldozer takes together (Collapse.txt; addFile)
    this.collapse = [];
    this.costs = null;
    this.ini = new Map();
    this.states = null;
    this.families = new Map();
    this.walks = new Map();
    this.people = new Map();
    this.vehicles = new Map();
    this.vehicleInfo = new Map();
    this.personScript = new Map();
    this.anims = new Map();
    this.scripts = new Map();
    this.blocks = new Map();
    this.lanePaths = new Map();
    this.walkPaths = new Map();
    this.carMakers = new Map();
    this.peopleMakers = new Map();
    this.trainMakers = new Map();
    this.airMakers = new Map();
    this.queryText = new Map();
    this.queryLang = '';
    this.simText = new Map();
    this.simLang = '';
    // SEStringsUI.IXF: the Unlimited's words, the same form as the two above
    this.uiText = new Map();
    this.uiLang = '';
    // the petitioners' words, by part (heading, name, message, button1, button2, reaction1,
    // reaction2), each a map from the petition's number to its text
    this.petitionText = {};
    this.petitionLang = {};
    // the ticker's headlines, by file ('base', 'mbe', 'advisor'), each a map from the headline's
    // number to its words
    this.tickerText = { base: new Map(), mbe: new Map(), advisor: new Map() };
    this.tickerLang = {};
    // the language of the lanes read, by file (app/language.js)
    this.laneLang = {};
    // the buildings' names by table (NAME_FILE), and the language each was read in
    this.nameText = {};
    this.nameLang = {};
    // Customize Your City (./user-buildings.js): the user-made buildings of BAT.DAT by number, the
    // replaceable list (read when first asked), and the city's replacements in use
    this.userBuildings = new Map();
    // BAT.DAT's own, whatever the Building List Editor has taken off the list since
    // (./made-buildings.js), and the pictures and tables made for buildings put on it from .bld
    // files, by name
    this.batBuildings = new Map();
    this.madeSprites = new Map();
    this.madeTables = new Map();
    this.madeSerial = 0;
    this.replaceableMap = null;
    this.replacements = new Map();
  }
  // One set of tables: pictures, their anchors, occupant records and picture tables, each by
  // "type:number".
  static store() {
    return { sprites: new Map(), info: new Map(), tkb: new Map(), bin: new Map() };
  }
  // which files under the game folder are needed
  static wants(path) {
    const file = path.replace(/\\/g, '/').toLowerCase();
    if (file.includes('apps/res/sprites/')) {
      return /\.(dat|ixf)$/.test(file);
    }
    if (file.includes('apps/res/occupant/')) {
      return file.endsWith('.ixf');
    }
    // the user-made buildings as the Building Architect drew them for the game
    if (file.endsWith('apps/barender/bat.dat')) {
      return true;
    }
    if (file.includes('apps/res/dirt/palette/')) {
      return /\.(bmp|ixf)$/.test(file);
    }
    // the game's tables for joining road, rail, power, pipe and subway pieces
    if (file.includes('apps/res/tilingrules/')) {
      return /(_grnd_(final|set|simplerules|convert|complexrules|complex_convert)|landfill(rules[1-6]|startrule)|\/collapse)\.txt$/.test(
        file,
      );
    }
    // the settings files; the price list is one of them
    if (file.endsWith('apps/sys/sys.pak')) {
      return true;
    }
    // the building families the zone developers build from
    if (file.endsWith('apps/res/buildfam.ixf')) {
      return true;
    }
    // who drives and walks: vehicles, people and what each building sends out; and where: the
    // pavements' paths, and (one set for each language; English (UK)'s keep to the left, the rest
    // to the right; app/language.js picks the set) the
    // lanes of every road piece and the map of each piece that joins them up
    if (file.includes('apps/res/ssimdata/')) {
      return (
        /\/ssimdata\/(anspratt|pattrib|vattrib|vclprod|pplprod|ppathatt)\.ixf$/.test(file) ||
        // the holidays' vehicles and people (the parades' floats, the October and December
        // costumes the general people's record names); their PplProd_Holidays records take numbers
        // the main file has, and are left out
        /\/ssimdata\/(anspratt|pattrib|vattrib)_holidays\.ixf$/.test(file) ||
        /\/ssimdata\/[^/]+\/(trblkatt|vpathatt)\.ixf$/.test(file)
      );
    }
    // the scripts people and vehicles follow, and what the trains are made up of
    if (
      file.endsWith('apps/res/simscrpt.ixf') ||
      file.endsWith('apps/res/trnprod.ixf') ||
      file.endsWith('apps/res/airtrmgr.ixf')
    ) {
      return true;
    }
    // the words of the Query window and the simulation's names (the ordinances among them), one
    // file of each for each language; and the Unlimited's own words (SEStringsUI), which hold the
    // Query window's reasons a zone is abandoned or left empty
    if (
      /\/(sc3strings(query|sim)|sestringsui)\.ixf$/.test(file) &&
      file.includes('apps/res/text/')
    ) {
      return true;
    }
    // the petitioners who bring rewards and business deals: their words, by part
    if (PETITION_FILE.test(file) && file.includes('apps/res/text/')) {
      return true;
    }
    if (TICKER_FILE.test(file) && file.includes('apps/res/text/')) {
      return true;
    }
    if (NAME_FILE.test(file) && file.includes('apps/res/text/')) {
      return true;
    }
    return false;
  }
  // Takes one file of the game (its path and bytes) and keeps what the viewer needs of it: a
  // palette, the settings pack, a tiling rule table, the Query texts, the tables of things that
  // move, or the pictures and records of an IXF file.
  addFile(path, bytes) {
    const file = path.replace(/\\/g, '/').toLowerCase();
    if (file.endsWith('.bmp')) {
      this.palettes[file.split('/').pop().replace('.bmp', '')] = parseBMP(bytes);
      return;
    }
    if (file.endsWith('.pak')) {
      this.ini = parsePak(bytes);
      this.replaceableMap = null;
      const ini = this.ini.get('sc3budgetlayer.ini');
      if (ini) {
        this.costs = parseCosts(ini);
      }
      const layer = this.ini.get('sc3buildinglayer.ini');
      if (layer) {
        this.states = parseStates(layer);
      }
      return;
    }
    if (file.endsWith('.txt')) {
      // <NET>_GRND_Set.txt lists the piece ids that belong to a network.  <NET>_GRND_final.txt
      // gives, for each of the 16 combinations of neighbours (bit 0 = x-1, 1 = y-1, 2 = x+1, 3 =
      // y+1), the piece to use as (id << 8 | quarter-turn); its lines read "1,<neighbours>" ...
      // "5,255,<piece>".
      // <NET>_GRND_SimpleRules.txt has the same shape with eight neighbours (bits 4-7 = the corners
      // x-1 y-1, x+1 y-1, x+1 y+1, x-1 y+1) and conditions "3,<direction>,<piece that neighbour
      // must be>"; it is what makes diagonals.  The first rule whose neighbours and conditions all
      // fit gives the piece.  <NET>_GRND_Convert.txt says which piece another counts as when a
      // condition looks at it.  <NET>_GRND_ComplexRules.txt has the same layout with mask 256
      // (any), conditions that also look at the tile itself (direction 255) and at the ring two
      // tiles out (8-23), the stand-in pieces 0 (none of this network), 1 (any of it) and 5 (empty
      // ground), and one "5,<direction>,<piece>" line for every tile the rule writes.  It makes
      // wide curves and avenues.
      const match = file.match(
        /([a-z]+)_grnd_(final|set|simplerules|convert|complexrules|complex_convert)\.txt$/,
      );
      const landfill = file.match(/landfill(?:rules([1-6])|startrule)\.txt$/);
      const collapse = file.endsWith('/collapse.txt');
      if (!match && !landfill && !collapse) {
        return;
      }
      let text = '';
      for (let i = 0; i < bytes.length; i++) {
        text += String.fromCharCode(bytes[i]);
      }
      // Collapse.txt, the groups of pieces the bulldozer takes together: the count of the numbers
      // that follow, then each group as its size (itself counted) and its piece ids
      // (edit/highways.js wholeHighways)
      if (collapse) {
        const words = (text.match(/\d+/g) || []).map(Number);
        this.collapse = [];
        for (let i = 1; i < words.length && words[i] > 0; i += words[i]) {
          this.collapse.push(new Set(words.slice(i + 1, i + words[i])));
        }
        return;
      }
      // LandfillRules1-6.txt and LandfillStartRule.txt, the landfill's heaps: "0,<rules>", then for
      // each rule "1,256", "2,<conditions>", the conditions "3,<direction>,<heap>", "4,<writes>"
      // and the writes "5,<direction>,<heap>", a heap given as (id << 8 | quarter-turn) and the
      // directions as in the complex rules (sim/utilities/garbage-pass.js heapTiles).
      if (landfill) {
        const rules = [];
        let rule = null;
        for (const line of text.split(/\r?\n/)) {
          const fields = line.split(',').map(Number);
          if (fields[0] === 1) {
            rule = { cond: [], out: [] };
            rules.push(rule);
          } else if (rule && fields[0] === 3) {
            rule.cond.push([fields[1], fields[2]]);
          } else if (rule && fields[0] === 5) {
            rule.out.push([fields[1], fields[2]]);
          }
        }
        if (landfill[1]) {
          this.landfillRules.sets[landfill[1] - 1] = rules;
        } else {
          this.landfillRules.start = rules;
        }
        return;
      }
      const rules =
        this.rules[match[1].toUpperCase()] ||
        (this.rules[match[1].toUpperCase()] = {
          final: null,
          set: null,
          simple: null,
          convert: null,
          complex: null,
          complexConvert: null,
        });
      if (match[2] === 'set') {
        rules.set = new Set((text.match(/\d+/g) || []).map(Number));
      } else if (match[2] === 'convert' || match[2] === 'complex_convert') {
        const map = new Map();
        for (const line of text.split(/\r?\n/)) {
          const fields = line.split(',').map(Number);
          if (fields.length === 2 && fields[0] > 0) {
            map.set(fields[0], fields[1]);
          }
        }
        if (match[2] === 'convert') {
          rules.convert = map;
        } else {
          rules.complexConvert = map;
        }
      } else if (match[2] === 'complexrules') {
        rules.complex = [];
        let rule = null;
        for (const line of text.split(/\r?\n/)) {
          const fields = line.split(',').map(Number);
          if (fields[0] === 1) {
            rule = { cond: [], out: [] };
            rules.complex.push(rule);
          } else if (!rule) {
            continue;
          } else if (fields[0] === 3) {
            rule.cond.push([fields[1], fields[2]]);
          } else if (fields[0] === 5) {
            rule.out.push([fields[1], fields[2]]);
          }
        }
      } else if (match[2] === 'simplerules') {
        rules.simple = new Map();
        let rule = null;
        for (const line of text.split(/\r?\n/)) {
          const fields = line.split(',').map(Number);
          if (fields[0] === 1) {
            rule = { mask: fields[1], cond: [], out: -1 };
          } else if (!rule) {
            continue;
          } else if (fields[0] === 3) {
            rule.cond.push([fields[1], fields[2]]);
          } else if (fields[0] === 5) {
            rule.out = fields[2];
            if (!rules.simple.has(rule.mask)) {
              rules.simple.set(rule.mask, []);
            }
            rules.simple.get(rule.mask).push(rule);
            rule = null;
          }
        }
      } else {
        rules.final = new Map();
        let mask = -1;
        for (const line of text.split(/\r?\n/)) {
          const fields = line.split(',').map(Number);
          if (fields[0] === 1) {
            mask = fields[1];
          } else if (fields[0] === 5 && mask >= 0 && mask < 16) {
            rules.final.set(mask, fields[2]);
          }
        }
      }
      return;
    }
    if (!isIXF(bytes)) {
      return;
    }
    if (file.endsWith('buildfam.ixf')) {
      this.families = parseFamilies(bytes);
      return;
    }
    // Apps/Res/Text/<language>/SC3StringsQuery.IXF: every label, unit and level word of the Query
    // window, one entry for each, named by the entry's group number (2 "Elevation:", 3 "%s Meters",
    // 4 "Powered:" ...; docs/ui/QUERY-WINDOW-NOTES.md has the list).  SC3StringsSim.IXF beside it
    // has the simulation's names in the same form: 120 to 164 are the ordinances
    // (docs/systems/ORDINANCE-RULES-NOTES.md). An entry is a length and the text.  Where several
    // languages hold a table, the language chosen is taken, else English (app/language.js).
    // Sc3StringsPetitioner<part>.IXF and the holiday ones beside them: each entry is a petition's
    // words for that part, named by the petition's number.  The entry's length is the text's, and
    // the text starts 4 bytes in (after its length), so the last 4 bytes lie past the entry.
    // Sc3StringsNewstickerTriggered.IXF and SC3MBEStringsNewstickerTriggered.IXF: the ticker's
    // headlines, laid out as the petitions' words
    const names = file.match(NAME_FILE);
    if (names) {
      const which = names[1];
      const lang = (file.match(/\/text\/([^/]+)\//) || [])[1] || '';
      if (languageRank(lang) < languageRank(this.nameLang[which])) {
        return;
      }
      this.nameLang[which] = lang;
      this.nameText[which] = parseTextTable(bytes);
      return;
    }
    const ticker = file.match(TICKER_FILE);
    if (ticker) {
      const which = ticker[2] === 'advisorticker' ? 'advisor' : ticker[1] ? 'mbe' : 'base';
      const lang = (file.match(/\/text\/([^/]+)\//) || [])[1] || '';
      const rank = languageRank;
      if (rank(lang) < rank(this.tickerLang[which])) {
        return;
      }
      this.tickerLang[which] = lang;
      const texts = (this.tickerText[which] = new Map());
      for (const entry of new IXF(bytes).entries) {
        if (entry.length < 1 || entry.offset + 4 > bytes.length) {
          continue;
        }
        const length =
          bytes[entry.offset] | (bytes[entry.offset + 1] << 8) | (bytes[entry.offset + 2] << 16);
        let text = '';
        for (let i = 0; i < length && entry.offset + 4 + i < bytes.length; i++) {
          text += String.fromCharCode(bytes[entry.offset + 4 + i]);
        }
        texts.set(entry.group, text);
      }
      return;
    }
    const petition = file.match(PETITION_FILE);
    if (petition) {
      const part = petition[2];
      const lang = (file.match(/\/text\/([^/]+)\//) || [])[1] || '';
      const rank = languageRank;
      const key = part + (petition[1] || '');
      if (rank(lang) < rank(this.petitionLang[key])) {
        return;
      }
      this.petitionLang[key] = lang;
      const texts = this.petitionText[part] || (this.petitionText[part] = new Map());
      const ixf = new IXF(bytes);
      for (const entry of ixf.entries) {
        if (entry.length < 1 || entry.offset + 4 > bytes.length) {
          continue;
        }
        const length =
          bytes[entry.offset] | (bytes[entry.offset + 1] << 8) | (bytes[entry.offset + 2] << 16);
        let text = '';
        for (let i = 0; i < length && entry.offset + 4 + i < bytes.length; i++) {
          text += String.fromCharCode(bytes[entry.offset + 4 + i]);
        }
        texts.set(entry.group, text);
      }
      return;
    }
    const strings = file.match(/\/(?:sc3strings(query|sim)|(sestringsui))\.ixf$/);
    if (strings) {
      const which = strings[1] || 'ui';
      const lang = (file.match(/\/text\/([^/]+)\//) || [])[1] || '';
      const rank = languageRank;
      if (rank(lang) <= rank(this[which + 'Lang'])) {
        return;
      }
      this[which + 'Lang'] = lang;
      const texts = (this[which + 'Text'] = new Map());
      const ixf = new IXF(bytes);
      for (const entry of ixf.entries) {
        if (entry.length < 4) {
          continue;
        }
        const data = ixf.get(entry);
        const length = data[0] | (data[1] << 8) | (data[2] << 16);
        let text = '';
        for (let i = 0; i < length && 4 + i < data.length; i++) {
          text += String.fromCharCode(data[4 + i]);
        }
        texts.set(entry.group, text);
      }
      return;
    }
    // the lanes are one set for each language: the language chosen's, else English's
    const lanes = file.match(/\/ssimdata\/([^/]+)\/(trblkatt|vpathatt)\.ixf$/);
    if (lanes) {
      if (languageRank(lanes[1]) < languageRank(this.laneLang[lanes[2]])) {
        return;
      }
      this.laneLang[lanes[2]] = lanes[1];
    }
    if (
      file.includes('/ssimdata/') ||
      file.endsWith('/simscrpt.ixf') ||
      file.endsWith('/trnprod.ixf') ||
      file.endsWith('/airtrmgr.ixf')
    ) {
      this.addMovers(
        file
          .split('/')
          .pop()
          .replace(/(_holidays)?\.ixf$/, ''),
        new IXF(bytes),
      );
      return;
    }
    this.files++;
    // building sets and flora sets are optional add-ons: a city names the ones it uses
    const addOn = file.match(/(?:buildingsets|florasets)\/([0-9a-f]{8})\//);
    let store = this.base;
    if (addOn) {
      store = this.sets.get(addOn[1]);
      if (!store) {
        this.sets.set(addOn[1], (store = Assets.store()));
      }
    }
    // Occupant/HOLIDAYF.IXF holds a second record for three ordinary lot fillers, under the same
    // key: the Garden (0xbd8) as "Gingerbread House", the Prehistoric Llama Shrine (0xfc2) as
    // "Holiday Filler 1" and Tarmac o' Plenty (0xfbb) as "Holiday Filler 2", each drawn from a
    // table of the holiday files whose pictures change with the date.  The game registers the file
    // after OccupantAttribs.IXF ([DBSegments] of Default.ini, each row in front of the ones before,
    // SIMINIT.DLL 0x1000ec96) and asks for a key from the front, so the holiday records are the
    // ones it uses, all year round (docs/systems/HOLIDAY-NOTES.md).  They are kept in `seasonal`,
    // which find() looks in before the main store, so that the order the files come in changes
    // nothing. Their names are the ordinary ones: property 0x6d names the same text.
    if (file.endsWith('/holidayf.ixf')) {
      store = this.seasonal;
    }
    const userMade = file.endsWith('/barender/bat.dat');
    // a copy of the game without its user-made buildings (the file is not there, so the page is
    // served something else under its name) has none to offer
    if (userMade && !isIXF(bytes)) {
      return;
    }
    const ixf = new IXF(bytes);
    if (userMade) {
      this.addUserBuildings(ixf);
    }
    // Every record is named by the type of its file and a number.  The numbers alone are not
    // unique: 416 pictures in the main folder share theirs with a picture in another file (the
    // holiday, second landmark, second road and second city-object files reuse numbers from each
    // other and from the vehicles), so pictures, their anchors and the tables that list them are
    // all kept under both.  A table entry and an occupant's property 0x67 give both.  Anything
    // still stored twice is noted in `clashes`.
    const put = (map, key, data) => {
      if (map.has(key) && this.clashes.length < 50) {
        this.clashes.push(file.split('/').pop() + ' ' + key);
      }
      map.set(key, data);
    };
    // land colour tables, one per landscape
    if (file.includes('dirt/palette/')) {
      for (const entry of ixf.entries) {
        if (entry.type === 0x455a72b1) {
          this.landPalettes.set(entry.group, parseBMP(ixf.get(entry)));
        }
      }
      return;
    }
    for (const entry of ixf.entries) {
      if (entry.length < 8) {
        continue;
      }
      const data = ixf.get(entry);
      const key = entry.type + ':' + entry.group;
      // TKB1
      if (data[0] === 0x54 && data[1] === 0x4b && data[2] === 0x42 && data[3] === 0x31) {
        put(store.tkb, key, data);
        continue;
      }
      // BIN
      if (data[0] === 0x42 && data[1] === 0x49 && data[2] === 0x4e && data[3] === 0x0d) {
        put(store.bin, key, data);
        continue;
      }
      if (entry.number === 0 && entry.length >= 24 && data[20] === 0x10 && data[21] === 0xfb) {
        put(store.sprites, key, data);
        continue;
      }
      if (entry.number === 1 && entry.length === 8) {
        put(store.info, key, data);
      }
    }
  }
  // choose the add-on sets for the city being shown, and the user-made buildings it has put in
  // place of the game's (./user-buildings.js)
  use(sets, replacements) {
    this.useReplacements(replacements);
    const key = (sets && [sets.building, sets.flora].join()) || '';
    if (key === this.activeKey) {
      return;
    }
    this.activeKey = key;
    this.active = [];
    for (const id of sets ? [sets.building, sets.flora] : []) {
      const st = id && this.sets.get(id);
      if (st) {
        this.active.push(st);
      }
    }
    this.active.push(this.seasonal, this.base);
    this.cache.clear();
  }
  // Looks a record up in the sets in use, the city's add-on sets first.
  find(kind, k) {
    for (const st of this.active) {
      const d = st[kind].get(k);
      if (d) {
        return d;
      }
    }
    return null;
  }
  // parsed TKB record, cached; a building the city has replaced answers as its user-made one
  // (./user-buildings.js)
  occupant(typ, id) {
    const key = typ + ':' + id;
    let record = this.cache.get(key);
    if (record === undefined) {
      const data = this.find('tkb', key);
      record = data ? parseTKB(data) : null;
      const one = record && typ === 0x57e && this.replacementOf(id);
      if (one) {
        record = this.overridden(record, one);
      }
      this.cache.set(key, record);
    }
    return record;
  }
  // The occupant's own record, whatever replaces it.
  ownOccupant(typ, id) {
    const record = this.occupant(typ, id);
    return record && record.override ? parseTKB(this.find('tkb', typ + ':' + id)) : record;
  }
  // A building's name as the game shows it, in the language chosen: the text its record names by
  // property 0x6d (a group of the game's database and the text's number in it), else the record's
  // own name, property 0x64, which is English and sometimes the makers' working name ("Berlin
  // Wall elbo-01" for "The Wall").  '' where there is neither.
  buildingName(typ, id) {
    return this.recordName(this.occupant(typ, id));
  }
  // The same for the building as the game's files have it, whatever user-made building stands in
  // for it (Customize Your City).
  ownName(typ, id) {
    return this.recordName(this.ownOccupant(typ, id));
  }
  recordName(record) {
    if (!record) {
      return '';
    }
    const named = record.get(0x6d);
    if (named && named[0]) {
      const [, group, number] = named[0];
      const text = this.groupText(group, number);
      if (text) {
        return text;
      }
    }
    const own = record.get(0x64);
    return own ? own[0] : '';
  }
  // A text of the buildings' tables by the group and the number a building's property names it
  // by, in the language chosen; '' where no table read has it.
  groupText(group, number) {
    for (const [which, at] of Object.entries(NAME_GROUP)) {
      const text = at === group >>> 0 && this.nameText[which] && this.nameText[which].get(number);
      if (text) {
        return text;
      }
    }
    return '';
  }
  // A filler is the lawn, yard, garden, field or parking lot the game puts on the tiles of a lot
  // that get no building.  Fillers carry their zone's kind number as the buildings do.  What sets
  // them apart in the game's building table is bit 8 of property 0xca: it is set on every lawn,
  // yard, field and parking lot the building families list and on none of their buildings
  // (docs/systems/GROWTH-NOTES.md).
  isFiller(id) {
    const key = 'f' + id;
    let answer = this.cache.get(key);
    if (answer === undefined) {
      const occupant = this.occupant(0x57e, id);
      const fam = occupant && occupant.get(0x65);
      const flags = occupant && occupant.get(0xca);
      answer = !!(fam && fam[0] >= 3000 && fam[0] < 10000 && flags && (flags[0] >> 8) & 1);
      this.cache.set(key, answer);
    }
    return answer;
  }
  // A building's layout flags (property 0xca): which places of the game's fixed layouts it may
  // take (SIMRCI.DLL 0x10029dea sorts the row houses' family by them: bits 1, 2, 4 and 8 the four
  // corners, 0x10 to 0x80 the four edges, 0x100 the fillers).  0 where it has none.
  layoutFlags(id) {
    const occupant = this.occupant(0x57e, id);
    const flags = occupant && occupant.get(0xca);
    return flags ? flags[0] >>> 0 : 0;
  }
  // The occupant drawn for a building: its own, or the game's stand-in while it is abandoned (state
  // 2), being built (4), destroyed (8) or fire damaged (16).  The stand-in depends on the lot's
  // size and on the kind of building, and a filler has stand-ins of its own (a patch of bare earth
  // while it is being built); where the game lists several, the lot's position picks one.
  // `littered` says garbage lies on the building's tile: a filler then shows the game's stand-in
  // for one with garbage (piles of it on a lawn or a yard of one tile, in any of the first three
  // states; for the larger ones and the ruins the table names plain stand-ins, no piles).  A
  // building that is no filler never changes for garbage (SIMRCI.DLL 0x100182cd).
  shownAs(building, littered = false) {
    const state = (building.st || 1) & 0xff;
    const trash = littered && this.isFiller(building.id);
    if ((state === 1 && !trash) || !this.states) {
      return building.id;
    }
    const size = building.w || 1;
    const fam = building.fam || 0;
    const group =
      fam >= 3000 && fam < 5000
        ? 3000
        : fam >= 5000 && fam < 8000
          ? 5000
          : fam >= 8000 && fam < 10000
            ? 8000
            : 100;
    const pick = (tail) =>
      this.states.get(state + ':' + size + ':' + fam + tail) ||
      this.states.get(state + ':' + size + ':' + group + tail) ||
      this.states.get(state + ':' + size + ':100' + tail);
    let ids =
      (trash && pick(':G')) ||
      (state !== 1 && ((this.isFiller(building.id) && pick(':F')) || pick('')));
    if (!ids) {
      return building.id;
    }
    if (ids.some((id) => !this.occupant(0x57e, id))) {
      ids = ids.filter((id) => this.occupant(0x57e, id));
      if (!ids.length) {
        return building.id;
      }
    }
    return ids[((building.x || 0) * 7 + (building.y || 0) * 13) % ids.length];
  }
  // The table of pictures an occupant's property 0x67 names: `ref` is one value of that property,
  // [kind, file type, number].
  spriteTable(ref) {
    const id = ref[1] + ':' + ref[2];
    const key = 'b' + id;
    let table = this.cache.get(key);
    if (table === undefined) {
      const data = this.find('bin', id);
      table = data ? parseBIN(data) : this.madeTables.get(id) || null;
      this.cache.set(key, table);
    }
    return table;
  }
  // A building with moving parts: the name of its picture with each part's picture set into the gap
  // left for it.  `parts` is a list of [picture, x, y], x and y in the picture's own pixels from
  // its left edge and its anchor row.  sprite() takes the name.
  whole(name, parts) {
    return name + parts.map((p) => '|' + p[0] + '@' + p[1] + ',' + p[2]).join('');
  }
  // The picture sprite() makes for a name from whole(): the base picture with each part drawn into
  // it at its place.
  joined(name) {
    const [g, ...parts] = name.split('|');
    const base = this.sprite(g);
    if (!base) {
      return null;
    }
    // the parts, each where it goes from the base picture's anchor; a part may reach outside the
    // base picture (the holiday fillers' do: their part is the whole decorated thing, taller than
    // the lawn under it), and the picture grows to hold it, as the game draws a part unclipped
    const placed = [];
    let left = 0;
    let top = 0;
    let right = base.w;
    let bottom = base.h;
    for (const one of parts) {
      const [partName, at] = one.split('@');
      const [x, y] = at.split(',').map(Number);
      const part = this.sprite(partName);
      if (!part) {
        continue;
      }
      const column = base.ox + x;
      const row = base.oy + y;
      placed.push([part, column, row]);
      left = Math.min(left, column);
      top = Math.min(top, row);
      right = Math.max(right, column + part.w);
      bottom = Math.max(bottom, row + part.h);
    }
    const w = right - left;
    const h = bottom - top;
    const px = new Uint32Array(w * h);
    for (let j = 0; j < base.h; j++) {
      px.set(base.px.subarray(j * base.w, (j + 1) * base.w), (j - top) * w - left);
    }
    const picture = {
      w,
      h,
      px,
      alpha: base.alpha,
      ox: base.ox - left,
      oy: base.oy - top,
      id: name,
    };
    for (const [part, column, row] of placed) {
      for (let j = 0; j < part.h; j++) {
        const at = (row - top + j) * w + column - left;
        for (let i = 0; i < part.w; i++) {
          const colour = part.px[j * part.w + i];
          if (colour >>> 24) {
            px[at + i] = colour;
          }
        }
      }
    }
    return picture;
  }
  // Decoded sprite + anchor info, cached.  `name` is a table entry's `sprite`, or a picture's
  // number with the type of its file.
  sprite(name, type) {
    if (type !== undefined) {
      name = type + ':' + name;
    }
    const key = 's' + name;
    let sprite = this.cache.get(key);
    if (sprite === undefined) {
      const data = this.find('sprites', name);
      if (typeof name === 'string' && name.includes('|')) {
        sprite = this.joined(name);
      } else if (!data) {
        sprite = this.madeSprites.get(name) || null;
      } else {
        sprite = decodeSprite(data);
        const anchor = this.find('info', name);
        sprite.ox = anchor ? ((anchor[0] | (anchor[1] << 8)) << 16) >> 16 : 0;
        sprite.oy = anchor ? ((anchor[2] | (anchor[3] << 8)) << 16) >> 16 : sprite.h;
        sprite.id = name; // signed 16-bit anchor
      }
      this.cache.set(key, sprite);
    }
    return sprite;
  }
}
extend(Assets, moverLoading, userBuildingLoading, madeBuildingLoading);
