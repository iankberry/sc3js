// The petitioners who come about rewards and business deals (sim/city-hall/rewards.js), and the
// others (sim/advisers/petitioners.js): one at a time, in a
// box under the bar, in the game's own words (Sc3StringsPetitioner*.IXF, by the petition's
// number).  A reward the City Planner gives without asking comes with one button; the others ask,
// and the answer unlocks the reward or the deal.  In the game a petitioner stops the clock until
// answered; here the box waits and the city goes on.
import { state } from '../app/state.js';
import { money } from '../edit/tables.js';
import { describe } from './loading.js';
import { markRewards } from './picker.js';
import { rules } from './rules.js';
import { $ } from './state.js';

// the petition on show: { fam, kind }, or null
let showing = null;

// The words of one part of a petition, with the mayor's and the city's names and the money put in.
function words(part, item) {
  const texts = state.assets.petitionText[part];
  const text = texts && texts.get(item.petition);
  if (!text) {
    return '';
  }
  return text
    .replace(/Mayor %YOURNAME%/g, 'Mayor')
    .replace(/%YOURNAME%/g, 'Mayor')
    .replace(/%YOURCITY%/g, state.name || 'our city')
    .replace(/%X%/g, item.amount ? money(item.amount).slice(1) : '')
    .trim();
}

// The building's name as the game shows it (assets.buildingName).
function nameOf(item) {
  return state.assets.buildingName(0x57e, item.id) || 'reward';
}

// Shows the first petitioner waiting, or puts the box away when there is none (or the one on show
// was sent away).  Called by the clock after each step and when a city is opened.
export function showPetition() {
  const sim = state.sim;
  const box = $('petition');
  // with the Rewards and petitioners rule off (rules.js) nobody comes to the door: the queue waits
  const next =
    rules.rewards && sim && sim.petitions && sim.petitions.length ? sim.petitions[0] : null;
  if (!next) {
    showing = null;
    box.hidden = true;
    return;
  }
  if (showing && showing.fam === next.fam && !box.hidden) {
    return;
  }
  showing = next;
  // the petitioners beyond rewards and deals (sim/advisers/petitioners.js) are known by a string
  const item = sim.petitionItem ? sim.petitionItem(next.fam) : sim.rewards.get(next.fam);
  if (!item) {
    showing = null;
    box.hidden = true;
    return;
  }
  const plain = typeof next.fam === 'string';
  $('pethead').textContent = words('heading', item) || nameOf(item);
  $('petbody').textContent =
    words('message', item) ||
    (next.kind === 'deal'
      ? 'A company offers the city a ' + nameOf(item) + '.'
      : 'The city may build a ' + nameOf(item) + '.');
  $('petname').textContent = words('name', item);
  const yes = $('petyes');
  const no = $('petno');
  const asks = plain ? !!words('button1', item) : next.kind !== 'gift';
  yes.textContent = words('button1', item) || (asks ? 'Yes' : 'OK');
  no.textContent = words('button2', item) || 'No';
  no.hidden = !asks;
  const answer = (said) => () => {
    showing = null;
    box.hidden = true;
    if (sim.answer(next.fam, said && asks)) {
      const reply = words(said ? 'reaction1' : 'reaction2', item);
      if (plain) {
        describe(reply || words('heading', item));
        showPetition();
        return;
      }
      describe(
        said
          ? 'The ' + nameOf(item) + ' is in the Rewards list.' + (reply ? ' ' + reply : '')
          : reply || 'The ' + nameOf(item) + ' was turned down.',
      );
      markRewards();
    }
    showPetition();
  };
  yes.onclick = answer(true);
  no.onclick = answer(false);
  box.hidden = false;
}
