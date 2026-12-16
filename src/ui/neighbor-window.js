// The Neighbours window: the four cities around the map with their people and the connections to
// them, the deals in force (each can be ended), the offers neighbours have made (each can be taken
// or refused), and why no neighbour offers the rest.  Also the question the city's engineer asks
// when a line reaches the edge of the map (shown by question.js).  The game keeps all this in its Neighbors window and
// its Engineer's Report; sim/city-hall/neighbors.js and docs/systems/NEIGHBOR-NOTES.md have the
// rules.
import { state } from '../app/state.js';
import { LINK_KINDS } from '../city/neighbors.js';
import { money } from '../edit/tables.js';
import { viewXY } from '../render/rotation.js';
import { UNITS_A_TON } from '../sim/utilities/garbage.js';
import { DEAL_NAMES, DEAL_TERM, commodityOf, sells } from '../sim/city-hall/neighbors.js';
import { linkSound } from '../sound/one-shots.js';
import { playSound } from '../app/audio.js';
import { showClock } from './clock.js';
import { ask } from './question.js';
import { $ } from './state.js';
import { afterEdit } from './tools.js';

// The words for each kind of deal, in the game's order: what the city does, and with which word
// the neighbour comes in.
const DEAL_WORDS = [
  'Buy power from',
  'Sell power to',
  'Buy water from',
  'Sell water to',
  'Send garbage to',
  'Take garbage from',
];

// The words for each kind of connection, one and many.
const LINK_WORDS = {
  road: ['road', 'roads'],
  rail: ['rail line', 'rail lines'],
  power: ['power line', 'power lines'],
  pipes: ['water pipe', 'water pipes'],
  highway: ['highway tile', 'highway tiles'],
  subway: ['subway', 'subways'],
};

// The side of the picture each edge of the view's own grid is on: x = 0, y = 0, x = last, y = last.
const SIDES = ['top right', 'top left', 'bottom left', 'bottom right'];

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// An amount of a deal's commodity in words: garbage in tons, power and water as the bar counts
// them.
function amount(kind, units) {
  return commodityOf(kind) === 2
    ? Math.round(units / UNITS_A_TON).toLocaleString('en-US') + ' tons'
    : Math.round(units).toLocaleString('en-US') + (commodityOf(kind) ? ' of water' : ' of power');
}

// A deal's rate in words: dollars for each 1,000 units, which for garbage is 100 tons.
const rateOf = (deal) =>
  money(deal.rate) + (commodityOf(deal.kind) === 2 ? ' for 100 tons' : ' for 1,000');

// The side of the picture a neighbour lies on, as the city is being looked at.
function sideOf(neighbour) {
  const N = state.city.N;
  const last = N - 1;
  const half = N >> 1;
  const [x, y] = [
    [0, half],
    [half, 0],
    [last, half],
    [half, last],
  ][neighbour];
  const [vx, vy] = viewXY(N, state.rot, x, y);
  return SIDES[vx === 0 ? 0 : vy === 0 ? 1 : vx === last ? 2 : 3];
}

// A deal or an offer as a line of words.
function termsLine(sim, deal, inForce) {
  const selling = sells(deal.kind);
  const parts = [];
  if (selling) {
    parts.push(amount(deal.kind, deal.size) + ' a month at ' + rateOf(deal));
    parts.push(money(deal.monthly) + ' a month to the city');
  } else {
    parts.push(
      (deal.kind === 4 ? 'whatever finds no room here' : 'whatever the city is short of') +
        ', at ' +
        rateOf(deal),
    );
    parts.push('never less than ' + money(deal.least) + ' a month');
    if (inForce) {
      parts.push(amount(deal.kind, sim.boughtNow(deal.kind)) + ' now');
    }
  }
  if (inForce) {
    parts.push(
      deal.months >= DEAL_TERM
        ? 'its term is up: ending it costs nothing'
        : deal.months +
            (deal.months === 1 ? ' month' : ' months') +
            ' old, ' +
            money(deal.penalty) +
            ' to end it before ' +
            DEAL_TERM,
    );
  } else {
    parts.push(money(deal.penalty) + ' to end it early');
  }
  return parts.join('; ');
}

// Why no neighbour offers a kind of deal today, in a few words.
function whyNot(sim, kind) {
  const all = state.city.neighbors;
  if (![0, 1, 2, 3].some((n) => sim.canDeal(n, kind))) {
    return commodityOf(kind) === 0
      ? sells(kind)
        ? 'needs a power line connected to a neighbour, with power in it'
        : 'needs a power line connected to a neighbour'
      : commodityOf(kind) === 1
        ? sells(kind)
          ? 'needs a water pipe connected to a neighbour, with water in it'
          : 'needs a water pipe connected to a neighbour'
        : 'needs a road, a rail line or a highway connected to a neighbour, or a seaport';
  }
  if (sim.refused[kind] > 0) {
    return 'refused lately';
  }
  if (all.list.every((there, n) => there.dealing[kind ^ 1] || !sim.canDeal(n, kind))) {
    return 'the neighbour within reach is on the other side of this trade already';
  }
  if (sim.wantsDeal(kind)) {
    return 'a neighbour may make one on the first of the month';
  }
  const share = (part, whole) => (whole > 0 ? Math.round((100 * part) / whole) + '%' : 'all');
  const { stats } = sim;
  const room = sim.garbageRoom();
  const small =
    stats.pop <= sim.tuning.deals.leastPop
      ? ', and buy only from a city of more than ' +
        sim.tuning.deals.leastPop.toLocaleString('en-US') +
        ' people'
      : '';
  return [
    'the city uses ' + share(stats.used, stats.power.own) + ' of its power; neighbours sell at 80%',
    'the city uses ' +
      share(stats.used, stats.power.own) +
      ' of its power; neighbours buy under 40%' +
      small,
    'the city uses ' +
      share(stats.water.wanted, stats.water.own) +
      ' of its water; neighbours sell at 80%',
    'the city uses ' +
      share(stats.water.wanted, stats.water.own) +
      ' of its water; neighbours buy under 40%' +
      small,
    'the city fills ' +
      share(room.load, room.capacity) +
      ' of its room for garbage; neighbours take some at 90%',
    'the city fills ' +
      share(room.load, room.capacity) +
      ' of its room for garbage; neighbours send some under 60%' +
      small,
  ][kind];
}

// Fills the Neighbours window from the city and the simulation.  It is made anew each time, but
// not while the pointer is down on one of its buttons.
export function showNeighbors() {
  const sim = state.sim;
  const frame = $('neighbors');
  const all = state.city && state.city.neighbors;
  if (!sim || !sim.ready || frame.matches(':active')) {
    return;
  }
  if (!all) {
    frame.innerHTML = '<h2>Neighbours</h2><p>This file keeps no neighbours.</p>';
    return;
  }
  const rows = all.list.map((there, n) => {
    const links = LINK_KINDS.filter((kind) => there.counts[kind] > 0).map(
      (kind) => there.counts[kind] + ' ' + LINK_WORDS[kind][there.counts[kind] === 1 ? 0 : 1],
    );
    return (
      '<tr><td>' +
      esc(there.name) +
      '<div class="what">Mayor ' +
      esc(there.mayor) +
      ', to the ' +
      sideOf(n) +
      (there.land ? '' : ', across the water') +
      '</div></td><td>' +
      there.pop.toLocaleString('en-US') +
      '</td><td>' +
      (links.length ? links.join(', ') : 'none') +
      '</td></tr>'
    );
  });
  const deals = [];
  for (let kind = 0; kind < DEAL_NAMES.length; kind++) {
    const deal = sim.dealOf(kind);
    const offer = sim.offerOf(kind);
    const line = (it, inForce) =>
      '<b>' +
      DEAL_WORDS[kind] +
      ' ' +
      esc(all.list[it.neighbour].name) +
      '</b>' +
      (inForce ? '' : ' (on offer)') +
      '<div class="what">' +
      termsLine(sim, it, inForce) +
      '</div>';
    if (deal) {
      deals.push(
        '<tr><td>' +
          line(deal, true) +
          '</td><td><button data-do="cancel" data-kind="' +
          kind +
          '">End</button></td></tr>',
      );
    }
    if (offer) {
      deals.push(
        '<tr class="offer"><td>' +
          line(offer, false) +
          '</td><td><button data-do="accept" data-kind="' +
          kind +
          '">Accept</button> <button data-do="decline" data-kind="' +
          kind +
          '">Refuse</button></td></tr>',
      );
    }
    if (!deal && !offer) {
      deals.push(
        '<tr class="none"><td>' +
          DEAL_WORDS[kind].replace(/ (from|to)$/, '') +
          '<div class="what">No offer: ' +
          whyNot(sim, kind) +
          '</div></td><td></td></tr>',
      );
    }
  }
  frame.innerHTML =
    '<h2>Neighbours</h2><table><thead><tr><th>City</th><th>People</th><th>Connections</th></tr></thead><tbody>' +
    rows.join('') +
    '</tbody></table><h2>Deals</h2><table id="nbdeals"><tbody>' +
    deals.join('') +
    '</tbody></table><p>A road, a rail line, a power line or a pipe brought to the edge of the map can be' +
    ' connected to the neighbour there.  Neighbours make their offers on the first of a month.</p>';
  for (const button of frame.querySelectorAll('button')) {
    button.onclick = () => {
      const kind = +button.dataset.kind;
      if (button.dataset.do === 'accept') {
        sim.accept(kind);
      } else if (button.dataset.do === 'decline') {
        sim.decline(kind);
      } else {
        sim.cancel(kind);
      }
      state.unsaved = true;
      showClock();
      showNeighbors();
    };
  }
}

// What a month's news from the neighbours comes to as a line for the status bar, or ''.
export function dealNews(sim, news) {
  const name = (deal) => state.city.neighbors.list[deal.neighbour].name;
  const what = (deal) => DEAL_WORDS[deal.kind].toLowerCase() + ' ' + name(deal);
  if (news.ended.length) {
    const deal = news.ended[0];
    return (
      'The deal to ' +
      what(deal) +
      ' has ended: the city could not keep it' +
      (deal.paid ? ', and paid ' + money(deal.paid) : '')
    );
  }
  if (news.offered.length) {
    return 'A neighbour has made an offer: ' + what(news.offered[0]) + ' (see Neighbours)';
  }
  if (news.renewed.length) {
    return 'New terms were taken for the deal to ' + what(news.renewed[0]);
  }
  return '';
}

// ----- the engineer's question -----
// Asks about the connections a line just laid could make (edit/links.js), one after another.
export function askLinks(offers) {
  const editor = state.editor;
  ask(
    !editor
      ? []
      : offers.map((offer) => ({
          text:
            'This ' +
            (offer.kind === 'highway' ? 'highway' : LINK_WORDS[offer.kind][0]) +
            ' reaches the edge of the map.  Connect it to ' +
            offer.name +
            (offer.cost ? ' for ' + money(offer.cost) : '') +
            '?',
          yes: 'Connect',
          no: 'Not now',
          onYes: () => {
            const why = editor.link(offer.kind, offer.x, offer.y, offer.also);
            if (why) {
              afterEdit('Not connected: ' + why);
            } else {
              afterEdit(
                'Connected to ' + offer.name + (offer.cost ? ' for ' + money(offer.cost) : ''),
              );
              playSound(linkSound(offer.kind));
            }
          },
        })),
  );
}
