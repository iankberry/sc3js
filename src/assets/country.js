// The country the game is played in.  The game keeps it as a number (the registry's Country,
// cISC3AppPreferences::GetCountry) and turns it into a two-letter code where its files name
// countries: the lists of a building's moving parts ("us:holidays"), the street sim's seasons and
// the parades' settings.  docs/systems/HOLIDAY-NOTES.md, "The country".

// GZServiceD.dll 0x1000c196: the code for each number, number 1 first.  Number 21 has none.
const COUNTRY_CODES = [
  'al',
  'ar',
  'au',
  'at',
  'be',
  'br',
  'bg',
  'ca',
  'cl',
  'cn',
  'co',
  'cu',
  'cz',
  'dk',
  'eg',
  'fi',
  'fr',
  'ge',
  'de',
  'gr',
  '',
  'hk',
  'hu',
  'is',
  'in',
  'ir',
  'iq',
  'ie',
  'il',
  'it',
  'jp',
  'kr',
  'mx',
  'nl',
  'nz',
  'no',
  'ph',
  'pl',
  'pt',
  'ro',
  'ru',
  'sg',
  'sk',
  'si',
  'es',
  'se',
  'ch',
  'sy',
  'tw',
  'th',
  'tr',
  'ua',
  'gb',
  'us',
  'vn',
  'yu',
];

// The game's number for a country's code, or 0 for a code it does not know.
export const countryNumber = (code) => COUNTRY_CODES.indexOf(code) + 1;

// The country each language of the game's words is sold in (an estimate: the installer that writes
// the registry's Country was not read; the parades' and the moving parts' lists name these).
const COUNTRY_OF_LANGUAGE = {
  english: 'us',
  'english-uk': 'gb',
  french: 'fr',
  german: 'de',
  dutch: 'nl',
  swedish: 'se',
  italian: 'it',
};

// The country's code for the language `assets` read the game's words in (assets.uiLang).
export const gameCountry = (assets) =>
  COUNTRY_OF_LANGUAGE[String((assets && assets.uiLang) || 'english').toLowerCase()] || 'us';
