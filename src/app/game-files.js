// Which files of the game folder the pages read: the game's data, its cities, its sound and what
// its own interface is drawn from.  A copy of the folder kept in the browser (app/folder-store.js)
// holds these and no others, so that one copy serves every page.
import { Assets } from '../assets/assets.js';
import { UiArt } from '../gameui/art.js';
import { BUILDINGS_FOLDER } from './building-list.js';
import { CITY_RE } from './state.js';

// a file of the game's Sound folder (app/audio.js reads them, by the same pattern)
const SOUND_FILE = /(?:^|\/)apps\/res\/sound\/.+$/i;

// Which set of files a copy kept in the browser holds.  Raise it whenever readByPages takes in
// more of the game (2: the building windows' three text tables; 3: the advisers' headings and
// messages and the ticker's fillers; 4: the advisers' help pages and their titles, which the
// Budget window's question marks open; 5: the petitioners' words and headlines; 6: the ticker's
// own headlines, the disasters' among them; 7: the Holidays' own headlines; 8: the credits, and
// every language's texts, keys and lanes, app/language.js; 9: the scenarios' words; 10: the later
// edition's adviser tables, the Public Safety adviser's toxic cloud and space junk words; 11: the
// game's building files and the Building Architect's words, for the Building List Editor), so
// that a copy made before is known to be short of them; checks/checkui.mjs holds the count of
// files that goes with it.
export const COPY_HOLDS = 11;

// Whether a page reads this file of the game folder.
export const readByPages = (path) =>
  Assets.wants(path) ||
  CITY_RE.test(path) ||
  SOUND_FILE.test(path.replace(/\\/g, '/')) ||
  BUILDINGS_FOLDER.test(path.replace(/\\/g, '/')) ||
  UiArt.wants(path);
