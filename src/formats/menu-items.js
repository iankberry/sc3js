// The game's toolbar as data: MenuItem.INI in Apps/Sys/SYS.PAK (docs/ui/INTERFACE-NOTES.md, "The
// toolbar"; the fields as sc3kre re/analysis/formats/MENUITEM_INI.md reads them).  Three lists:
//
//   [SC3MenuItemInfo]  a command: whether it is on, the text that names it and the text of its
//                      tip (each a text table and a number in it), whether it is sent as a command
//                      or posted as a message, and the number sent
//   [SC3MenuBtnDefs]   a button: its command, and the menu it opens (0 for none)
//   [SC3MenuDescs]     a menu: its title's text, a colour and a second number for the menus of
//                      the third level, and its buttons in order
//
// The words after a semicolon are the makers' notes, in English whatever the game's language;
// they are kept as `note` for the tests and never shown.  A plain ES module: it runs in a browser
// and in Node.

// The menu everything hangs from: the nine buttons down the right edge.
export const ROOT_MENU = 0xd1001000;

// The text tables the file names, by the number each table's entries carry
// (gameui/art.js reads them by these names).
export const MENU_TEXT_TABLE = { 0x225872fe: 'sc3stringsgui', 0x041f2625: 'sestringsui' };

const number = (text) => Number(text.trim()) >>> 0;

// What the Settings menu's file commands send, and the parameter that tells apart those that send
// the same number: [sends, parameter], as the game's list has them (checks/checkopening.mjs
// finds each there).
export const FILE_COMMANDS = {
  save: [0x410438dd, 0],
  saveAs: [0x410438dd, 0xc3172aea],
  loadCity: [0x610438a4, 0x83172ad7],
  loadStarter: [0x610438a4, 0x63172b74],
  loadTerrain: [0x610438a4, 0x23172af2],
  exit: [0xa10438e9, 0],
  newCity: [0xe3270fe9, 0],
};

// Reads the file's lines into { commands, buttons, menus }, each a Map by number:
//   commands  { on, text: [table, number], tip: [table, number], posted, sends, param, note }
//   buttons   { command, menu, note }
//   menus     { title: [table, number], colour: [r, g, b] or null, second, buttons: [numbers], note
// } The colour is what the file gives the menus of the third level (the lists of words); read as
// red, green, blue from its three low bytes, which gives each list the colour of its column in
// the toolbar's pictures.
export function parseMenuItems(lines) {
  const commands = new Map();
  const buttons = new Map();
  const menus = new Map();
  let section = '';
  for (const raw of lines) {
    const at = raw.indexOf(';');
    const line = (at < 0 ? raw : raw.slice(0, at)).trim();
    const note = at < 0 ? '' : raw.slice(at + 1).trim();
    if (line.startsWith('[')) {
      section = line.slice(1, -1);
      continue;
    }
    const equals = line.indexOf('=');
    if (equals < 0 || !/^0x/i.test(line)) {
      continue;
    }
    const key = number(line.slice(0, equals));
    const fields = line
      .slice(equals + 1)
      .split(',')
      .map((field) => field.trim());
    if (section === 'SC3MenuItemInfo' && fields.length >= 10) {
      commands.set(key, {
        on: fields[0] === '1',
        text: [number(fields[1]), number(fields[2])],
        tip: [number(fields[3]), number(fields[4])],
        posted: fields[5] === 'PMSG',
        sends: number(fields[6]),
        param: number(fields[7]),
        note,
      });
    } else if (section === 'SC3MenuBtnDefs' && fields.length >= 2) {
      buttons.set(key, { command: number(fields[0]), menu: number(fields[1]), note });
    } else if (section === 'SC3MenuDescs' && fields.length >= 5) {
      const count = Number(fields[4]);
      const colour = number(fields[2]);
      menus.set(key, {
        title: [number(fields[0]), number(fields[1])],
        colour: colour ? [(colour >> 16) & 255, (colour >> 8) & 255, colour & 255] : null,
        second: number(fields[3]),
        buttons: fields.slice(5, 5 + count).map(number),
        note,
      });
    }
  }
  return { commands, buttons, menus };
}
