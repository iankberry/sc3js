// The toolbar down the right edge of the screen, built from the game's own list (MenuItem.INI,
// formats/menu-items.js): nine root buttons, the menu each opens over the column, and the list of
// words a menu's button opens beside it (the three densities, the parks).  The pictures and where
// they go are measured (frame-layout.js, docs/ui/FRAME-NOTES.md); what a button does is
// tools.js's.
import { extensionOn } from '../../app/extensions.js';
import { state } from '../../app/state.js';
import { MENU_TEXT_TABLE, ROOT_MENU, parseMenuItems } from '../../formats/menu-items.js';
import { HotSpot, StripButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { MENU_BUTTON, ROOTS, TAB, frameLayout } from './frame-layout.js';
import {
  EXTENSION_ZONES,
  actFor,
  actsAtOnce,
  canDo,
  holding,
  inHand,
  takeTool,
  watchTool,
} from './tools.js';

// The list of words a button opens, as on film (the Parks list, Longplay #1 part 1 at 4:06 and
// four later frames; docs/ui/FRAME-NOTES.md): a box in the colour the game's file gives the
// list, with a line lighter by 56 along its top and left and one darker by 56 along its bottom
// and right; inside, a pixel above and below rows 16 tall, the words black in the system font 17
// from the left with 4 to spare after the longest's width, a tick 5 from the left by the list's
// item in hand, and the row under the pointer bright blue (2 in from each side, 1 from top and
// bottom) with its words white.  The words of an item that cannot be used are an estimate.
const LIST = { row: 16, left: 17, right: 4, font: 'system9', edge: 56, hot: '#0000ff', tick: 5 };

// The tick's seven rows, from one row below the tops of the capitals: the pixels across each.
const LIST_TICK = [[6], [5, 6], [0, 4, 5, 6], [0, 1, 3, 4, 5], [0, 1, 2, 3, 4], [1, 2, 3], [2]];

// The toolbar as it stands: its window, the game's list, which root's menu is open (1 to 9, or
// 0), the list of words on show and the button it hangs from, and each list's item in hand.
const bar = {
  win: null,
  desk: null,
  items: null,
  // the game's list as read, before the rows beyond the game are added (withExtensions)
  base: null,
  open: 0,
  list: null,
  listOf: 0,
  listTop: 0,
  layout: null,
  // the item last taken from each button's list: the one its tick is by
  picked: new Map(),
  // whether the toolbar is already told when the tool in hand changes
  watching: false,
};

// A text of the toolbar's by the table and number the game's file gives.
const words = ([table, number]) =>
  bar.desk.paint.art.text(MENU_TEXT_TABLE[table] || '', number) || '';

// The words of a command: its own where it is one beyond the game, else the game's.
const commandWords = (command) => command.own || words(command.text);

// The command the game's list of industrial zones holds that the medium zone sends: how the list
// is found (MenuItem.INI's "Root/Zoning/Ind").
const MEDIUM_INDUSTRY = 0xa2e8899d;

// The game's list (formats/menu-items.js parseMenuItems) with what is beyond the game added while
// its extension is on (app/extensions.js): the clean industry and farm zones as four more rows of
// the list of industrial zones, under the game's three.  The list read is not changed.
function withExtensions(items) {
  if (!extensionOn('zones')) {
    return items;
  }
  const commands = new Map(items.commands);
  const buttons = new Map(items.buttons);
  const menus = new Map(items.menus);
  for (const [key, menu] of items.menus) {
    const sends = menu.buttons.map((id) => {
      const button = items.buttons.get(id);
      const command = button && items.commands.get(button.command);
      return command ? command.sends >>> 0 : 0;
    });
    if (!menu.second || !sends.includes(MEDIUM_INDUSTRY)) {
      continue;
    }
    const added = EXTENSION_ZONES.map((one) => {
      const id = 'ext:' + one.sends.toString(16);
      commands.set(id, {
        on: 1,
        text: [0, 0],
        tip: [0, 0],
        posted: 0,
        sends: one.sends,
        param: 0,
        note: 'beyond the game',
        own: one.text,
      });
      buttons.set(id, { command: id, menu: 0, note: 'beyond the game' });
      return id;
    });
    menus.set(key, { ...menu, buttons: [...menu.buttons, ...added] });
  }
  return { ...items, commands, buttons, menus };
}

// The root button of a number (1 to 9) and the menu it opens, or null.
function rootOf(number) {
  const button = bar.items.buttons.get(bar.items.menus.get(ROOT_MENU).buttons[number - 1]);
  return { button, menu: button && button.menu ? bar.items.menus.get(button.menu) : null };
}

// What a button of a menu is: its record, its command, the list it opens (or null), the numbers
// its own command and its list's commands send, and whether any of them can be used: a tool the
// page has, or something done at once (Save, Load, Exit: tools.js, actFor).
function buttonOf(id) {
  const button = bar.items.buttons.get(id);
  const command = bar.items.commands.get(button.command);
  const list = button.menu ? bar.items.menus.get(button.menu) : null;
  const commands = list
    ? list.buttons.map((item) => bar.items.commands.get(bar.items.buttons.get(item).command))
    : [command];
  const sends = commands.map((one) => one.sends);
  const usable = commands.some((one) => canDo(one.sends) || !!actFor(one));
  return { button, command, list, sends, usable };
}

// Puts the list of words away.
export function closeList() {
  if (bar.list) {
    bar.desk.close(bar.list);
    bar.list = null;
    bar.listOf = 0;
  }
}

// The item of a button's list its tick is by: the tool in hand when it is one of the list's,
// otherwise the one last taken from it, and at first the list's first.
function tickedOf(id, sends) {
  return sends.includes(inHand()) ? inHand() : bar.picked.get(id) || sends[0];
}

// Opens the list of words a button has, beside the button: its dark right edge on the column's
// first pixel and its first row level with the button's top.
function openList(id, top) {
  closeList();
  const { list, sends } = buttonOf(id);
  const paint = bar.desk.paint;
  const rows = list.buttons.map((item) => {
    const command = bar.items.commands.get(bar.items.buttons.get(item).command);
    return { command, text: commandWords(command) };
  });
  const wide = Math.max(...rows.map((row) => paint.width(LIST.font, row.text)));
  const w = LIST.left + wide + LIST.right + 2;
  const h = rows.length * LIST.row + 4;
  const colour = list.colour || [200, 200, 200];
  const rgb = (lighter) =>
    'rgb(' + colour.map((part) => Math.max(0, Math.min(255, part + lighter))).join(', ') + ')';
  const win = new GameWindow({
    name: 'toollist',
    w,
    h,
    panel: true,
    place: () => {
      win.x = Math.max(0, bar.win.x + 1 - w);
      win.y = Math.max(0, Math.min(bar.desk.h - h, bar.win.y + top - 1));
    },
    paintPanel: (g) => {
      g.fillStyle = rgb(-LIST.edge);
      g.fillRect(0, 0, w, h);
      g.fillStyle = rgb(LIST.edge);
      g.fillRect(0, 0, w - 1, 1);
      g.fillRect(0, 0, 1, h - 1);
      g.fillStyle = rgb(0);
      g.fillRect(1, 1, w - 2, h - 2);
    },
  });
  rows.forEach((row, index) => {
    const y = 2 + index * LIST.row;
    const spot = new HotSpot(
      1,
      y,
      w - 2,
      LIST.row,
      () => {
        closeList();
        if (actsAtOnce(row.command)) {
          // done at once: nothing is picked up and no tick moves
          const act = actFor(row.command);
          fill();
          if (act) {
            act();
          }
          return;
        }
        bar.picked.set(id, row.command.sends);
        takeTool(row.command.sends);
        fill();
      },
      (g, painter, look) => {
        const hot = look.hot && !spot.disabled;
        if (hot) {
          g.fillStyle = LIST.hot;
          g.fillRect(3, y + 1, w - 6, LIST.row - 2);
        }
        const ink = spot.disabled ? rgb(-LIST.edge) : hot ? '#ffffff' : '#000000';
        if (!actsAtOnce(row.command) && tickedOf(id, sends) === row.command.sends) {
          g.fillStyle = ink;
          LIST_TICK.forEach((across, down) => {
            for (const x of across) {
              g.fillRect(1 + LIST.tick + x, y + 4 + down, 1, 1);
            }
          });
        }
        painter.text(g, LIST.font, row.text, 1 + LIST.left, y + 3 - painter.capTop(LIST.font), ink);
      },
    );
    spot.disabled = !canDo(row.command.sends) && !actFor(row.command);
    spot.text = row.text;
    spot.ticked = () => !actsAtOnce(row.command) && tickedOf(id, sends) === row.command.sends;
    win.add(spot, 'item' + (index + 1));
  });
  bar.list = bar.desk.open(win);
  bar.listOf = id;
  bar.listTop = top;
}

// A button of the open menu was clicked: its tool is picked up (or put away, when it was in
// hand), and a button with a list shows it and picks up the item its tick is by.  Whether the
// game shows a list at a click or only while the button is held is not known: here a click does
// both, an estimate.
function clickButton(id, top) {
  const { command, list, sends } = buttonOf(id);
  const mine = sends.includes(inHand());
  if (list) {
    const had = bar.listOf === id;
    closeList();
    if (!had) {
      if (!mine && sends.some(canDo)) {
        const ticked = tickedOf(id, sends);
        takeTool(canDo(ticked) ? ticked : sends.find(canDo) || 0);
      }
      openList(id, top);
    }
    fill();
    return;
  }
  closeList();
  if (actsAtOnce(command)) {
    const act = actFor(command);
    if (act) {
      act();
    }
    return;
  }
  takeTool(mine ? 0 : command.sends);
}

// Lays the window's controls out again: the root buttons, and the open menu's buttons.
function fill() {
  const win = bar.win;
  const { set, top } = bar.layout.column;
  win.controls = [];
  for (let number = 1; number <= ROOTS; number++) {
    const { button, menu } = rootOf(number);
    const command = bar.items.commands.get(button.command);
    const act = menu ? null : actFor(command);
    const spot = new HotSpot(TAB.x, top + set.tab[number - 1], TAB.w, TAB.h, () => {
      if (menu) {
        closeList();
        bar.open = bar.open === number ? 0 : number;
        fill();
        return;
      }
      // a root with no menu sends its command (Meet: 0x724a82d0, meet-window.js)
      if (act) {
        act();
      }
    });
    spot.tip = menu ? words(menu.title) : command ? words(command.tip) : '';
    spot.lit = bar.open === number;
    // a root with no menu is grey where the page does not do its command
    spot.disabled = !menu && !act;
    win.add(spot, 'root' + number);
  }
  const { menu } = bar.open ? rootOf(bar.open) : { menu: null };
  if (menu) {
    const menuTop = top + set.menu[bar.open - 1];
    menu.buttons.forEach((id, index) => {
      const y = menuTop + set.buttons[bar.open - 1][index];
      const { command, list, sends, usable } = buttonOf(id);
      const strip = { file: set.file, number: id, w: MENU_BUTTON.w, h: MENU_BUTTON.h };
      const button = new StripButton(MENU_BUTTON.x, y, strip, () => clickButton(id, y));
      // no tip over a list that is open beside its button
      button.tip =
        bar.listOf === id
          ? ''
          : list
            ? words(list.title)
            : words(command.tip) || words(command.text);
      button.disabled = !usable;
      button.down = list ? sends.includes(inHand()) : holding(command);
      win.add(button, 'tool' + id.toString(16));
    });
  }
  bar.desk.touch();
}

// The toolbar's picture: the column's pieces from top to bottom, and the open menu over them.
function paintColumn(g, paint) {
  const { set, top, pieces } = bar.layout.column;
  for (const piece of pieces) {
    const image = paint.image(piece.file, piece.number);
    if (image) {
      const rows = Math.min(piece.rows, image.height);
      g.drawImage(image, 0, 0, image.width, rows, 0, piece.y, image.width, rows);
    }
  }
  if (bar.open) {
    const image = paint.image(set.file, (0x10000003 | (bar.open << 16)) >>> 0);
    if (image) {
      g.drawImage(image, 0, top + set.menu[bar.open - 1]);
    }
  }
}

// Opens the toolbar on a desk.  Returns its window, or null where the game's settings have no
// list of the toolbar.
export function openToolbar(desk) {
  const lines = state.assets && state.assets.ini ? state.assets.ini.get('menuitem.ini') : null;
  if (!lines) {
    return null;
  }
  bar.desk = desk;
  bar.base = parseMenuItems(lines);
  bar.items = withExtensions(bar.base);
  bar.open = 0;
  bar.list = null;
  bar.win = new GameWindow({
    name: 'toolbar',
    w: 0,
    h: 0,
    panel: true,
    place: (w, h) => {
      bar.layout = frameLayout(w, h);
      const column = bar.layout.column;
      Object.assign(bar.win, { x: column.x, y: column.y, w: column.w, h: column.h });
      fill();
      if (bar.list) {
        bar.list.place();
      }
    },
    paintPanel: paintColumn,
  });
  if (!bar.watching) {
    bar.watching = true;
    watchTool(() => {
      if (bar.win.desk && bar.win.desk.windows.includes(bar.win)) {
        fill();
      }
    });
  }
  return desk.open(bar.win);
}

// Draws the toolbar again after something new was invented (sim/advisers/inventions.js), so that an
// item greyed until its year is enabled on the menu that is open.
export function refreshToolbar() {
  if (bar.win && bar.win.desk) {
    fill();
    // the open list's items are greyed as it opens: open it again where it is
    if (bar.list) {
      openList(bar.listOf, bar.listTop);
    }
  }
}

// An extension was switched (app/extensions.js): the toolbar's list is made again with or without
// what is beyond the game, and a tool beyond the game in hand is put away when its extension is
// off.
export function extensionsChanged() {
  if (!bar.base) {
    return;
  }
  bar.items = withExtensions(bar.base);
  if (EXTENSION_ZONES.some((one) => one.sends === inHand()) && !canDo(inHand())) {
    takeTool(0);
  }
  refreshToolbar();
}

// Opens a root's menu (1 to 9), or shuts the open one (0): for the keys and the tests.
export function openRoot(number) {
  if (bar.win && (number === 0 || rootOf(number).menu)) {
    closeList();
    bar.open = number;
    fill();
  }
}

// What the toolbar shows, for the tests: the open root, the words of the list on show and which
// of them its tick is by.
export const toolbarNow = () => ({
  open: bar.open,
  list: bar.list ? bar.list.controls.map((spot) => spot.text) : null,
  ticked: bar.list ? bar.list.controls.findIndex((spot) => spot.ticked()) : -1,
  hand: inHand(),
});
