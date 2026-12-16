// The building picker: the list of everything that can be placed, with a small picture of each and
// a search box.  The rewards and business deals have a heading of their own, as the game's Rewards
// and Opportunities menu, and they and the landmarks say whether they may be built now
// (sim/city-hall/rewards.js); so do the buildings the game invents with the years
// (sim/advisers/inventions.js).
import { spriteCanvas } from '../app/draw.js';
import { state } from '../app/state.js';
import { money } from '../edit/tables.js';
import { wholeName } from '../render/moving-parts.js';
import { isLandmark } from '../sim/city-hall/rewards.js';
import { rules } from './rules.js';
import { $, say } from './state.js';
import { refreshPreview } from './tools.js';

// the heading of the game's Parks menu in the list
const PARKS_MENU = 'Parks menu';

// the heading of the rewards and business deals, the game's Rewards and Opportunities menu
const REWARDS_MENU = 'Rewards and opportunities';

// the nuclear power plant, which the Nuclear Free Zone ordinance takes off the game's menu
const NUCLEAR_KIND = 12115;

// the building list
let thumbs = null;

let pickerFor = null;

// Fills the list of things to place from the editor's catalogue, under the game's headings, with
// the game's Parks menu at the top.
export function fillPicker() {
  if (pickerFor === state.editor) {
    return;
  }
  pickerFor = state.editor;
  const list = $('plist');
  const catalogue = state.editor.catalogue();
  list.textContent = '';
  let group = null;
  if (thumbs) {
    thumbs.disconnect();
  }
  thumbs = new IntersectionObserver(
    (es) => {
      for (const event of es) {
        if (event.isIntersecting) {
          thumbs.unobserve(event.target);
          drawThumb(event.target, catalogue[+event.target.dataset.i]);
        }
      }
    },
    { root: list, rootMargin: '300px' },
  );
  // the game's Parks menu comes first, in the menu's order (edit/land.js, parkMenu); the same
  // eight are in the list again under their group
  const parks = state.editor.parkMenu().map((item) => [item, catalogue.indexOf(item), PARKS_MENU]);
  // then the rewards and business deals, each once, as the building the game offers for it; they
  // are not listed again under their groups
  const sim = state.sim;
  const offers = sim && sim.rewards ? [...sim.rewards.values()] : [];
  const offered = new Set(offers.map((reward) => reward.fam));
  const rewards = offers
    .map((reward) =>
      catalogue.findIndex((item) => item.fam === reward.fam && item.id === reward.id),
    )
    .filter((i) => i >= 0)
    .map((i) => [catalogue[i], i, REWARDS_MENU]);
  const rows = parks.concat(
    rewards,
    catalogue.map((item, i) => [item, i, item.group]).filter(([item]) => !offered.has(item.fam)),
  );
  rows.forEach(([item, i, heading]) => {
    if (heading !== group) {
      group = heading;
      const h = document.createElement('div');
      h.className = 'grp';
      h.textContent = group;
      list.appendChild(h);
    }
    const button = document.createElement('button');
    const thumb = document.createElement('canvas');
    const label = document.createElement('span');
    const small = document.createElement('small');
    button.className = 'row';
    button.dataset.i = i;
    button.dataset.find = (item.name + ' ' + heading).toLowerCase();
    button.setAttribute('aria-pressed', 'false');
    thumb.width = 96;
    thumb.height = 72;
    label.textContent = item.name;
    small.textContent = item.w + ' x ' + item.d + (item.cost ? '  ' + money(item.cost) : '');
    if (
      heading === REWARDS_MENU ||
      isLandmark(item.fam) ||
      (sim && sim.inventions && invents(item.fam))
    ) {
      button.dataset.offer = '1';
    }
    button.append(thumb, label, small);
    button.onclick = () => {
      // a reward not on offer can still be picked: the map then says why it cannot be built
      if (button.classList.contains('off')) {
        say(item.name + ': ' + button.title);
      }
      state.item = item;
      for (const o of list.querySelectorAll('.row[aria-pressed=true]')) {
        o.setAttribute('aria-pressed', 'false');
      }
      button.setAttribute('aria-pressed', 'true');
      button.blur();
      refreshPreview();
    };
    list.appendChild(button);
    thumbs.observe(button);
  });
  markRewards();
  filterPicker();
}

// Whether the game invents a kind of building with the years, or may take it off its menu (the
// nuclear plant): the rows markRewards looks at besides the rewards and landmarks.
function invents(fam) {
  const sim = state.sim;
  return !!sim.inventionFor(fam) || fam === NUCLEAR_KIND;
}

// Greys the rewards, deals and landmarks that may not be built now, and the buildings not invented
// yet, with the reason under the pointer and a word on the row: "Locked", "Built", "No offer",
// "Placed", "Not invented" or "Banned".  Called when the list is made, after every change to the
// city, whenever a petitioner has been answered and when a month begins.
export function markRewards() {
  const sim = state.sim;
  const catalogue = pickerFor && pickerFor.catalogue();
  if (!sim || !sim.rewards || !catalogue || pickerFor !== state.editor) {
    return;
  }
  const placed = new Set();
  for (const building of state.city.buildings) {
    if (isLandmark(building.fam)) {
      placed.add(building.id);
    }
  }
  for (const button of $('plist').querySelectorAll('.row[data-offer]')) {
    const item = catalogue[+button.dataset.i];
    const reward = sim.rewards.get(item.fam);
    let why = null;
    let word = '';
    if (isLandmark(item.fam)) {
      if (placed.has(item.id)) {
        why = 'This landmark is already placed.';
        word = 'Placed';
      }
    } else if (!reward) {
      why = sim.inventions ? sim.whyNotInvented(item.fam) : null;
      word = !why
        ? ''
        : item.fam === NUCLEAR_KIND && sim.enacted('nuclearFree')
          ? 'Banned'
          : 'Not invented';
      why = why && why[0].toUpperCase() + why.slice(1) + '.';
    } else {
      // with the Rewards and petitioners rule off (rules.js) every one is on offer
      why = rules.rewards ? sim.whyNotOffered(item) : null;
      word = !why
        ? ''
        : reward.built && !reward.deal
          ? 'Built'
          : reward.deal
            ? 'No offer'
            : 'Locked';
      why = why && why[0].toUpperCase() + why.slice(1) + '.';
    }
    button.classList.toggle('off', !!why);
    button.title = why || '';
    const small = button.lastChild;
    small.textContent =
      (word ? word + '  ' : '') +
      item.w +
      ' x ' +
      item.d +
      (item.cost ? '  ' + money(item.cost) : '');
  }
}

// Draws a row's small picture of its building.
export function drawThumb(row, item) {
  const assets = state.assets;
  const occupant = assets.occupant(item.typ || 0x57e, item.id);
  const key = occupant && occupant.get(0x67);
  const table = key && assets.spriteTable(key[0]);
  const name =
    table &&
    (table.entries[8]
      ? wholeName(assets, table, 2, 0)
      : table.entries[0] && table.entries[0].sprite);
  const sprite = name && assets.sprite(name); // whole: a building's moving parts set in
  if (!sprite) {
    return;
  }
  const thumb = row.firstChild;
  const g = thumb.getContext('2d');
  const k = Math.min(thumb.width / sprite.w, thumb.height / sprite.h, 2);
  g.imageSmoothingEnabled = k < 1;
  g.drawImage(
    spriteCanvas(name, sprite),
    Math.round((thumb.width - sprite.w * k) / 2),
    Math.round((thumb.height - sprite.h * k) / 2),
    sprite.w * k,
    sprite.h * k,
  );
}

// Shows only the rows that match what is typed in the search box.
export function filterPicker() {
  const words = $('psearch').value.toLowerCase().split(/\s+/).filter(Boolean);
  let head = null;
  let shown = 0;
  let any = 0;
  for (const row of $('plist').children) {
    if (row.className === 'grp') {
      if (head) {
        head.hidden = !shown;
      }
      head = row;
      shown = 0;
      continue;
    }
    const hit = words.every((w) => row.dataset.find.includes(w));
    row.hidden = !hit;
    if (hit) {
      shown++;
      any++;
    }
  }
  if (head) {
    head.hidden = !shown;
  }
  $('pnone').hidden = any > 0;
}
