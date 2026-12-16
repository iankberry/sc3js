// What the game's five building windows list, and what each says of the building chosen: Select a
// Power Plant, Select A Water Building, Select a Waste Management Building, Select a Landmark
// Building and Rewards & Opportunities.  In the game they are one window (SIMUI.DLL 0x10067620)
// that the toolbar opens with one command and a parameter saying which (MenuItem.INI), and the
// advisers fill its list (SIMADV.DLL 0x1001c69c for the utilities, 0x1000b1dd for the rewards,
// 0x1000b0dd for the landmarks).  Nothing here touches the page: the checks read it in Node.
// docs/ui/BUILDING-WINDOWS-NOTES.md says where each rule is from and what is an estimate.
import { isLandmark } from '../../sim/city-hall/rewards.js';

// The command every one of the five toolbar buttons sends.
export const BUILDING_COMMAND = 0xe2ed3560;

// The table of the windows' texts by the group its entries carry (a building's property 0x7c
// names a text as [type, group, number]); the second edition's landmarks have a table of their
// own, and the holiday buildings' two texts are in a third file under the first group.
const TEXT_GROUP_2 = 0x1a15d9ee;

const TEXT_TABLE = ['sc3stringsbldcatalog', 'sc3stringsbldcatalog_holidays'];

const TEXT_TABLE_2 = ['sc3stringsbldcatalog_2'];

// The windows' own texts, by their numbers in the first table: the three figures, the words for
// a landmark that stands already and the label over the list.  The table has more that the
// game's code never asks for: a price line of its own, a business deal's income, a limit of ten
// landmarks (docs/ui/BUILDING-WINDOWS-NOTES.md).
export const BUILDING_TEXT = {
  power: 0x03,
  water: 0x04,
  tons: 0x71,
  placed: 0x70,
  available: 0x76,
};

// The price's label is one of the windows' general texts (SIMUI.DLL builds the line from it and
// the price).
const COST_TABLE = 'sc3stringswindow';

const COST_TEXT = 0x60;

// The label before a price.
export const costWords = (art) => art.text(COST_TABLE, COST_TEXT);

// A building's property that names its text in the window.
const TEXT_PROPERTY = 0x7c;

// The number a building's property gives when it has no text.
const NO_TEXT = 0xffffffff;

// The nuclear power plant, which the Nuclear Free Zone takes off the list.
const NUCLEAR_KIND = 12115;

// The window's figure for an incinerator is three times what the game's settings give it a day
// (SC3Tune.ini, OptimalGarbageCap): 1,500 is shown as 4500 and 1,750 as 5250 on film.
const BURNER_FIGURE = 3;

// The five windows: the parameter that goes with the command, the numbers of the title and of
// the line shown when there is nothing to list, and for the three the Utilities and Environment
// advisers fill, the section of the adviser's file whose order the list follows.
export const BUILDING_WINDOWS = [
  { kind: 'power', param: 0x62e925a2, title: 0x01, none: 0x7a, section: 'POWER_BUILDINGS' },
  { kind: 'water', param: 0xe2e92527, title: 0x1d, none: 0x7b, section: 'WATER_BUILDINGS' },
  { kind: 'waste', param: 0xc2f291a9, title: 0x75, none: 0x79, section: 'GARBAGE_BUILDINGS' },
  { kind: 'landmarks', param: 0x22e92581, title: 0x44, none: 0x77, section: '' },
  { kind: 'rewards', param: 0x62e92553, title: 0x2a, none: 0x6e, section: '' },
];

// The window of a kind ('power', 'water', 'waste', 'landmarks', 'rewards').
export const buildingWindow = (kind) => BUILDING_WINDOWS.find((one) => one.kind === kind);

// The game's pointer for a building picked in one of the windows, by its kind of building where
// the game has one of its own, otherwise the window's.
const POINTER_OF_KIND = {
  12810: 'water pumping station cursor',
  12840: 'water tower pump cursor',
  12820: 'water treatment cursor',
  12830: 'desalinization cursor',
  12851: 'recycling center cursor',
  12852: 'incinerator cursor',
  12853: 'waste to energy cursor',
  14600: 'stadium cursor',
};

const POINTER_OF_WINDOW = {
  power: 'power plant cursor',
  water: 'water pumping station cursor',
  waste: 'incinerator cursor',
  landmarks: 'landmarks cursor',
  rewards: 'rewards cursor',
};

// The name of the pointer's files for a building of a window.
export const buildingPointer = (kind, fam) => POINTER_OF_KIND[fam] || POINTER_OF_WINDOW[kind];

// A text of the windows' own by its number, or '' where the folder read has no such table (a copy
// kept in the browser from before the page read these tables).
export const buildingWords = (art, number) => art.text(TEXT_TABLE[0], number);

// The text a building's property names: a power plant's or a reward's description, a landmark's
// city.  '' where it names none.
function buildingText(art, assets, item) {
  const occupant = assets.occupant(item.typ || 0x57e, item.id);
  const key = occupant && occupant.get(TEXT_PROPERTY);
  const [, group, number] = (key && key[0]) || [];
  if (number === undefined || number === NO_TEXT) {
    return '';
  }
  for (const table of group === TEXT_GROUP_2 ? TEXT_TABLE_2 : TEXT_TABLE) {
    const text = art.text(table, number);
    if (text) {
      return text;
    }
  }
  return '';
}

// The first building of a kind in the catalogue: the one with the lowest number.
function firstOfKind(catalogue, fam) {
  let found = null;
  for (const item of catalogue) {
    if (item.fam === fam && (!found || item.id < found.id)) {
      found = item;
    }
  }
  return found;
}

// The rows of a window's list, top to bottom: [{ item, placed }], item the catalogue's entry.
//  - Power, water and waste: what the adviser's list has made available, in the list's order (the
//    file's), the nuclear plant left out while the Nuclear Free Zone is in force.
//  - Rewards: every reward and business deal that is unlocked and not standing, by its kind's
//    number (the game keeps them in a map by kind; its saved record has that order too).
//  - Landmarks: every one, by its building's number; `placed` true for one that stands in the
//    city, which the game greys.  There is no limit to how many a city has: each can stand once,
//    and one knocked down can be built again.
// The cheats open them: "power to the masses", "water in the desert" and "garbage in, garbage
// out" list everything of their section, invented or not; "pay tribute to your king" every reward
// not standing (sim/city-hall/cheats.js).
export function buildingRows(kind, editor, sim) {
  const catalogue = editor.catalogue();
  const spec = buildingWindow(kind);
  if (!spec) {
    return [];
  }
  if (spec.section) {
    if (!sim || !sim.inventions) {
      return [];
    }
    return sim.inventions.advisers
      .flat()
      .filter(
        (thing) =>
          thing.section === spec.section && (thing.available || sim.cheatOpens(spec.section)),
      )
      .map((thing) => thing.kinds[0])
      .filter((fam) => !(fam === NUCLEAR_KIND && sim.enacted('nuclearFree')))
      .map((fam) => firstOfKind(catalogue, fam))
      .filter(Boolean)
      .map((item) => ({ item, placed: false }));
  }
  if (kind === 'rewards') {
    if (!sim || !sim.rewards) {
      return [];
    }
    sim.rewardsSeen();
    return [...sim.rewards.values()]
      .filter(
        (reward) => !reward.built && (reward.unlocked || (sim.cheatOn('tribute') && !reward.deal)),
      )
      .sort((a, b) => a.fam - b.fam)
      .map((reward) => catalogue.find((item) => item.fam === reward.fam && item.id === reward.id))
      .filter(Boolean)
      .map((item) => ({ item, placed: false }));
  }
  const standing = new Set();
  for (const building of editor.city.buildings) {
    if (isLandmark(building.fam)) {
      standing.add(building.id);
    }
  }
  return catalogue
    .filter((item) => isLandmark(item.fam))
    .sort((a, b) => a.id - b.id)
    .map((item) => ({ item, placed: standing.has(item.id) }));
}

// The row a window opens on, from nought, or -1 with nothing to list: the row it was last left
// on (the game keeps the row's number, not the building; SIMUI.DLL 0x100682ea), the last row if
// the list is shorter now, the first if it was never opened.
export const rowOpenedOn = (left, count) => Math.min(Math.max(0, left | 0), count - 1);

// What a plant, pump or burner gives, as the window says it: { text: the number of the line's
// text, amount }, or null for a building with no such line (a treatment plant, a recycling
// center, anything of the other two windows).
function buildingOutput(kind, item, sim) {
  const tuning = sim && sim.tuning;
  if (!tuning) {
    return null;
  }
  if (kind === 'power' && tuning.power.has(item.fam)) {
    return { text: BUILDING_TEXT.power, amount: tuning.power.get(item.fam) };
  }
  if (kind === 'water' && tuning.water.make.has(item.fam)) {
    return { text: BUILDING_TEXT.water, amount: tuning.water.make.get(item.fam) };
  }
  if (kind === 'waste' && tuning.holds && tuning.holds.burns.has(item.fam)) {
    return {
      text: BUILDING_TEXT.tons,
      amount: tuning.holds.burns.get(item.fam) * BURNER_FIGURE,
    };
  }
  return null;
}

// A text of the game's with its "%s" filled in.
const filled = (text, value) => text.replace('%s', value);

// A price as these windows write it: the dollar sign (the font draws the game's own sign for
// money in its place) and commas between the thousands.
const price = (amount) => '$' + amount.toLocaleString('en-US');

// Everything the window says of a row once it is chosen:
//   name     the building's name, whole
//   second   the line under it: "Cost:" with the price, left out for a building that is free; for
//            a landmark, its city
//   figure   beside that, what a plant, pump or burner gives (no commas, as on film), or ''
//   words    the description, or for a landmark that stands already the window's words for that
//   placed   whether it is such a landmark: its lines are fainter and it cannot be chosen
export function buildingFacts(kind, row, art, assets, sim) {
  const { item, placed } = row;
  const text = buildingText(art, assets, item);
  if (kind === 'landmarks') {
    return {
      name: item.name,
      second: text,
      figure: '',
      words: placed ? buildingWords(art, BUILDING_TEXT.placed) : '',
      placed,
    };
  }
  const output = buildingOutput(kind, item, sim);
  return {
    name: item.name,
    second: item.cost > 0 ? costWords(art) + price(item.cost) : '',
    figure: output ? filled(buildingWords(art, output.text), String(output.amount)) : '',
    words: text,
    placed: false,
  };
}
