// The language the game's words are read in.  The game has seven, each a folder of its own under
// Apps/Res/Text (every text table and font), Apps/Res/Hotkeys (the keys' names) and
// Apps/Res/SSimData (the lanes: the English (UK) folder's cars keep to the left).  The game does
// not choose among them itself: its installer writes the choice into the registry as a Windows
// language number ("Language" under HKLM\Software\Electronic Arts\Maxis\SimCity 3000 Unlimited;
// the GOG copy's language_setup.ini lists the seven), and SC3U.exe reads the folders of that
// language.  Here the choice is ours, in our settings window (app/settings.js `language`); what is
// missing in the language chosen is read in English.  A plain module with no page in it, so the
// checks read it in Node.  docs/ui/LANGUAGES-NOTES.md says what changes with the language.

// The seven, in the order of the installer's list: the folder's name (as the GOG copy spells it),
// the installer's name for it and its Windows language number.
export const LANGUAGES = [
  { folder: 'ENGLISH', name: 'English', lcid: 1033 },
  { folder: 'English-UK', name: 'English (UK)', lcid: 2057 },
  { folder: 'FRENCH', name: 'French', lcid: 1036 },
  { folder: 'ITALIAN', name: 'Italian', lcid: 1040 },
  { folder: 'GERMAN', name: 'German', lcid: 1031 },
  { folder: 'DUTCH', name: 'Dutch', lcid: 1043 },
  { folder: 'SWEDISH', name: 'Swedish', lcid: 1053 },
];

// The language every page falls back on, and the one it comes in.
export const ENGLISH = 'ENGLISH';

// The language chosen, by its folder.
let chosenLanguage = ENGLISH;

// Chooses the language the files are read in from now on; anything not one of the seven is
// English.  Returns the folder chosen.
export function setLanguage(folder) {
  const found = LANGUAGES.find((one) => one.folder.toLowerCase() === String(folder).toLowerCase());
  chosenLanguage = found ? found.folder : ENGLISH;
  return chosenLanguage;
}

// The language chosen, by its folder.
export const language = () => chosenLanguage;

// The folders that hold a language's files, as paths in small letters with forward strokes:
// Text/<language>/..., SSimData/<language>/... and Hotkeys/<language>.ixf.
const LANGUAGE_PATH =
  /\/apps\/res\/(?:text|ssimdata)\/([^/]+)\/|\/apps\/res\/hotkeys\/([^/]+)\.ixf$/;

// The language a file of the game belongs to, by its folder in small letters, or '' for a file
// that is the same in every language.
export function languageOf(path) {
  const file = '/' + path.replace(/\\/g, '/').toLowerCase();
  const found = file.match(LANGUAGE_PATH);
  if (!found) {
    return '';
  }
  const folder = found[1] || found[2];
  return LANGUAGES.some((one) => one.folder.toLowerCase() === folder) ? folder : '';
}

// How much a file of a language is worth having where two languages hold the same file: the one
// chosen 2, English 1 (what is missing in the language chosen), any other 0.
export function languageRank(folder) {
  const lower = String(folder || '').toLowerCase();
  if (lower === chosenLanguage.toLowerCase()) {
    return 2;
  }
  return lower === ENGLISH.toLowerCase() ? 1 : 0;
}

// Whether a page reads this file now: a file the same in every language, or one of the language
// chosenLanguage or of English.  The copy of the folder kept in the browser holds every language
// (app/game-files.js), so that a change of language needs no new copy.
export function readInLanguage(path) {
  const folder = languageOf(path);
  return !folder || languageRank(folder) > 0;
}
