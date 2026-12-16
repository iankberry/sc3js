// The Cheats page of our settings window, beside Settings and Information (ours): every cheat the
// game's box takes, in a list to pick from, in our look since the game has no such window.  A
// cheat picked here is typed into the cheat box's own routine (cheat-box.js typeCheat), so it
// does exactly what typing its words does; the force cheats and "simon says" take what would
// follow the words in a field of their own.  The window stays open for the next, and does not stop
// the clock.  The rows are cheat-list-layout.js's.
import { state } from '../../app/state.js';
import { matchCheat } from '../../sim/city-hall/cheats.js';
import { typeCheat } from './cheat-box.js';
import { CHEAT_GROUPS, cheatLine, cheatState } from './cheat-list-layout.js';
import { el } from '../elements.js';
import { ui } from '../screen.js';

// Each row's parts, to bring them up to date: { row, cheat, button, field, shown }.
const cheatRows = [];

// Whether the page is up: our settings window open at it.
const cheatsShown = () => {
  const page = typeof document === 'undefined' ? null : el('pagecheats');
  return !!page && !page.hidden && !el('ours').hidden;
};

// The headline a ticker word's line puts up, for its button's title ('' where the game's text is
// not read).
function tickerTitle(row, line) {
  const art = ui.desk && ui.desk.paint && ui.desk.paint.art;
  const found = matchCheat(row.words);
  if (!art || !found || !found.cheat.more) {
    return '';
  }
  const [number, capitals] = found.cheat.more;
  return art.text('sc3stringsnewstickertriggered', line === row.capitals ? capitals : number);
}

// Uses a row's cheat with the line given, and says what happened on the window's status line.
function useRow(line) {
  const used = typeCheat(line);
  el('cheatstatus').textContent = used
    ? 'Used “' + line + '”.'
    : 'No cheat matched “' + line + '”.';
  showCheats();
}

// Makes the rows of the window once.
function makeCheatRows() {
  const body = el('cheatgroups');
  if (body.childElementCount) {
    return;
  }
  for (const group of CHEAT_GROUPS) {
    const section = document.createElement('section');
    const title = document.createElement('h3');
    title.textContent = group.title;
    section.append(title);
    if (group.about) {
      const about = document.createElement('p');
      about.className = 'hint';
      about.textContent = group.about;
      section.append(about);
    }
    const words = group.ticker ? document.createElement('p') : null;
    if (words) {
      words.className = 'tickerwords';
      section.append(words);
    }
    for (const row of group.rows) {
      const found = matchCheat(row.words);
      const cheat = found && found.cheat;
      if (words && !row.ask) {
        for (const line of row.capitals ? [row.words, row.capitals] : [row.words]) {
          const button = document.createElement('button');
          button.textContent = line;
          button.dataset.line = line;
          button.onclick = () => useRow(line);
          words.append(button);
          cheatRows.push({ row, cheat, button, field: null, shown: null, line });
        }
        continue;
      }
      const line = document.createElement('div');
      line.className = 'cheatrow';
      const head = document.createElement('div');
      head.className = 'cheathead';
      let button = null;
      if (group.inert) {
        const name = document.createElement('span');
        name.className = 'cheatname';
        name.textContent = row.words;
        head.append(name);
      } else {
        button = document.createElement('button');
        button.textContent = row.words;
        button.dataset.line = row.words;
        head.append(button);
      }
      let field = null;
      if (row.ask) {
        field = document.createElement('input');
        field.type = 'text';
        field.className = row.ask === 'number' ? 'cheatnumber' : 'cheatwords';
        field.inputMode = row.ask === 'number' ? 'numeric' : 'text';
        field.placeholder = row.ask === 'number' ? 'number' : 'words';
        field.setAttribute('aria-label', row.ask === 'number' ? 'The number' : 'The words');
        field.maxLength = 0x7f - row.words.length - 1;
        field.onkeydown = (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            useRow(cheatLine(row, field.value));
          }
        };
        head.append(field);
      }
      const shown = document.createElement('span');
      shown.className = 'cheatstate';
      shown.setAttribute('role', 'status');
      head.append(shown);
      if (button) {
        button.onclick = () => useRow(cheatLine(row, field ? field.value : ''));
      }
      const about = document.createElement('p');
      about.className = 'hint';
      about.textContent = row.about;
      line.append(head, about);
      section.append(line);
      cheatRows.push({ row, cheat, button, field, shown });
    }
    body.append(section);
  }
}

// Brings the rows up to date: how each cheat stands, and whether there is a city to use them on.
export function showCheats() {
  makeCheatRows();
  if (!cheatsShown()) {
    return;
  }
  const city = !!state.city && !!state.sim;
  el('cheatnocity').hidden = city;
  for (const one of cheatRows) {
    if (one.button) {
      one.button.disabled = !city;
      if (one.line && !one.button.title) {
        one.button.title = tickerTitle(one.row, one.line);
      }
    }
    if (one.field) {
      one.field.disabled = !city;
    }
    if (one.shown) {
      one.shown.textContent = city && one.cheat ? cheatState(state.sim, one.cheat) : '';
    }
  }
}
