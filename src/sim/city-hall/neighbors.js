// The neighbours: the four cities around the map, what the connections to them bring, and the deals
// with them for power, water and garbage.  The rules are the game's own, read from its code
// (SIMMISC.DLL has the neighbours and the deals, SIMADV.DLL when a deal is offered, SIMRCI.DLL what
// a connection does for demand), with the numbers of Apps/Sys/SYS.PAK (NeighborDeals.ini,
// SC3ValveLayer.ini).  docs/systems/NEIGHBOR-NOTES.md says what was read, what the saved cities show and
// which parts are estimates.
import {
  BUY_POWER,
  BUY_WATER,
  EXPORT_GARBAGE,
  IMPORT_GARBAGE,
  SELL_POWER,
  SELL_WATER,
  neighborOf,
} from '../../city/neighbors.js';
import { mulberry } from '../random.js';
import { FREIGHT, TRADE } from '../rules.js';
import { SEAPORT } from '../transport/ports.js';

// The six kinds of deal by name, in the game's order.
export const DEAL_NAMES = ['buyPower', 'sellPower', 'buyWater', 'sellWater', 'export', 'import'];
// The seaport (SEAPORT, ports.js) stands for a connection to every neighbour where garbage is
// concerned.
// After this many months a deal's terms are drawn again, and so many months later new terms that
// were neither taken nor refused are taken by themselves (SIMADV.DLL 0x1001b516).  Ending a deal
// sooner costs its penalty.
export const DEAL_TERM = 60;
const DEAL_GRACE = 66;
// What the game's utilities adviser looks at before a neighbour makes an offer (SIMADV.DLL
// 0x1001a860 on): a neighbour buys while the city uses under SELL_UNDER of what it makes and has
// more than SELL_SPARE to spare (IMPORT_UNDER and IMPORT_SPARE for garbage), and sells once the
// city uses BUY_OVER of what it makes (EXPORT_OVER for garbage).
const SELL_UNDER = 0.4;
const SELL_SPARE = 1000;
const BUY_OVER = 0.8;
const IMPORT_UNDER = 0.6;
const IMPORT_SPARE = 500;
const EXPORT_OVER = 0.9;
// A neighbour's people change each January by twelve draws of 0 to GROWTH_DRAW less GROWTH_LESS;
// with a chance of SLUMP in 1000 the neighbour then loses half (SIMMISC.DLL 0x10018f14).
const GROWTH_DRAW = 3800;
const GROWTH_LESS = 1200;
const SLUMP = 15;
// Mine: a kind of deal that was refused is not offered again for this many months.
const REFUSED_MONTHS = 12;

// The commodity of a kind of deal: 0 power, 1 water, 2 garbage.
export const commodityOf = (kind) => kind >> 1;
// Whether a kind of deal brings money in: the city sells power or water, or takes garbage.
export const sells = (kind) => (kind & 1) === 1;

// Methods of Sim (see ./sim.js).
export const neighbouring = {
  // ----- neighbours and deals -----
  // Sets up the chance behind the deals and what was refused lately.  The neighbours, the deals in
  // force and the offers are the city's own (city/neighbors.js), so they are saved with it.
  startNeighbours(seed) {
    this.dealRnd = mulberry((seed ^ 0x6a4ba6e5) >>> 0);
    this.refused = {};
  },

  // A kind of deal as its number: takes the number or one of DEAL_NAMES.
  dealKind(kind) {
    return typeof kind === 'number' ? kind : DEAL_NAMES.indexOf(kind);
  },

  // The deal of a kind that is in force, or null.
  dealOf(kind) {
    const all = this.city.neighbors;
    return (all && all.deals.find((deal) => deal.kind === kind && deal.months >= 0)) || null;
  },

  // The offer of a kind that a neighbour has made, or null.
  offerOf(kind) {
    const all = this.city.neighbors;
    return (all && all.offers.find((deal) => deal.kind === kind)) || null;
  },

  // The tiles connected to a neighbour by a kind of connection ('power', 'pipes' ...), as tile
  // numbers y * N + x.  With no neighbour given, those of all four.
  linkTiles(kind, neighbour = -1) {
    const all = this.city.neighbors;
    const N = this.N;
    const out = [];
    for (const tile of all ? all.links[kind] : []) {
      const x = tile >>> 16;
      const y = tile & 0xffff;
      if (x < N && y < N && (neighbour < 0 || neighborOf(N, x, y) === neighbour)) {
        out.push(y * N + x);
      }
    }
    return out;
  },

  // What the connections add to the supply of trade and freight: the game's figure for each kind
  // of connection, for every connection the neighbours count (SIMRCI.DLL 0x1002efe8 asks the
  // neighbours' layer for the number of each kind).  A highway is two tiles wide and so counts
  // twice.  The count is each neighbour's own, not the tiles on the edge: the two agree wherever
  // connections were made in play, but Berlin keeps 19 road tiles on its edge and counts 6, and
  // Frankfurt 16 highway tiles and none, and their saved supplies are the counts' to the unit.
  linkSupply() {
    const all = this.city.neighbors;
    const out = { [TRADE]: 0, [FREIGHT]: 0 };
    for (const kind in this.tuning.links) {
      const count = all ? all.list.reduce((sum, there) => sum + (there.counts[kind] || 0), 0) : 0;
      for (const id of [TRADE, FREIGHT]) {
        out[id] += count * (this.tuning.links[kind][id] || 0);
      }
    }
    return out;
  },

  // Whether a neighbour can make a deal of a kind today, by the game's rule (SIMMISC.DLL
  // 0x10017b64).  Power goes over a power line connected to that neighbour and water through a
  // pipe; to sell, one of those tiles must have power, or water.  Garbage goes by a road, a rail
  // line or a highway connected to a neighbour on land, or by sea from any seaport.
  canDeal(neighbour, kind) {
    const all = this.city.neighbors;
    const there = all && all.list[neighbour];
    if (!there) {
      return false;
    }
    const counts = there.counts;
    switch (kind) {
      case BUY_POWER:
        return counts.power > 0;
      case SELL_POWER:
        return counts.power > 0 && this.linkTiles('power', neighbour).some((k) => this.powered[k]);
      case BUY_WATER:
        return counts.pipes > 0;
      case SELL_WATER:
        return (
          counts.pipes > 0 && this.linkTiles('pipes', neighbour).some((k) => this.watered[k] === 1)
        );
      case EXPORT_GARBAGE:
      case IMPORT_GARBAGE:
        return (
          (there.land && counts.road + counts.rail + counts.highway > 0) ||
          (this.stats.fams.get(SEAPORT) || 0) > 0
        );
      default:
        return false;
    }
  },

  // The neighbour a deal of a kind would be made with, or -1 (0x1001701e): none while such a deal
  // is in force; otherwise the first, from one picked by chance, that can deal and has no deal in
  // that commodity either way.  A neighbour whose offer for the other side of the trade is waiting
  // is passed over too (in the game the offer fails then, and the adviser asks again later).
  pickNeighbour(kind) {
    if (!this.city.neighbors || this.dealOf(kind)) {
      return -1;
    }
    const list = this.city.neighbors.list;
    const other = this.offerOf(kind ^ 1);
    const first = Math.floor(this.dealRnd() * list.length);
    for (let i = 0; i < list.length; i++) {
      const n = (first + i) % list.length;
      if (
        !list[n].dealing[kind] &&
        !list[n].dealing[kind ^ 1] &&
        !(other && other.neighbour === n) &&
        this.canDeal(n, kind)
      ) {
        return n;
      }
    }
    return -1;
  },

  // What the city can spare of a commodity today: power its plants make and nobody uses, water
  // likewise, room for garbage (a month of the burners and what the landfill can still take).
  spare(commodity) {
    const stats = this.stats;
    if (commodity === 0) {
      return Math.max(0, stats.power.own - stats.used);
    }
    if (commodity === 1) {
      return Math.max(0, stats.water.own - stats.water.wanted);
    }
    const room = this.garbageRoom();
    return Math.max(0, room.capacity - room.load);
  },

  // The city's garbage against its room for garbage, in units: { load, capacity }.  Mine: the
  // game's adviser compares two figures of the garbage simulator that were not traced.  Here the
  // load is what the landfill holds and what the burners took last month, with whatever found no
  // room; the capacity is what the landfill's tiles can hold and what the burners take in a month.
  garbageRoom() {
    const trash = this.trash;
    return {
      load: trash.held + trash.burned + trash.toEnergy + trash.left,
      capacity: trash.capacity.landfill + trash.capacity.burned + trash.capacity.toEnergy,
    };
  },

  // Whether the game's adviser would have a neighbour offer a kind of deal today (see SELL_UNDER
  // and the constants after it).  A neighbour only buys from a city of more than the game's
  // MINIMUM_DEAL_POPULATION.
  wantsDeal(kind) {
    const { stats, tuning } = this;
    const grown = stats.pop > tuning.deals.leastPop;
    const room = this.garbageRoom();
    switch (kind) {
      case BUY_POWER:
        return stats.used > 0 && stats.used >= BUY_OVER * stats.power.own;
      case SELL_POWER:
        return grown && stats.used < SELL_UNDER * stats.power.own && this.spare(0) > SELL_SPARE;
      case BUY_WATER:
        return stats.water.wanted > 0 && stats.water.wanted >= BUY_OVER * stats.water.own;
      case SELL_WATER:
        return (
          grown && stats.water.wanted < SELL_UNDER * stats.water.own && this.spare(1) > SELL_SPARE
        );
      case EXPORT_GARBAGE:
        return room.load > 0 && room.load >= EXPORT_OVER * room.capacity;
      case IMPORT_GARBAGE:
        return grown && room.load < IMPORT_UNDER * room.capacity && this.spare(2) > IMPORT_SPARE;
      default:
        return false;
    }
  },

  // The terms a neighbour would offer for a kind of deal, by the game's rule (SIMMISC.DLL
  // 0x1001761c): { name, text, size, monthly, neighbour, kind, months, penalty, least, rate, year }.
  // The rate, dollars for each `base` units, is the kind's own and up to `vary` more by chance; a
  // neighbour never sells for less than it pays for the same thing.  When the city sells (or takes
  // garbage), the size follows the neighbour's people, is no more than the city can spare, and is
  // rounded up to a whole `base`; the monthly sum is the size at the rate.  When the city buys,
  // the size is whatever it comes to need each month, and the offer quotes what a city of its
  // size would pay, which is also the least it pays in a month, never under the game's smallest
  // fee.  Cancelling costs 25 monthly sums.
  termsOf(neighbour, kind) {
    const settings = this.tuning.deals;
    const there = this.city.neighbors.list[neighbour];
    const commodity = commodityOf(kind);
    const base = settings.base[commodity];
    let rate = settings.rates[kind] + Math.floor(this.dealRnd() * (settings.vary + 1));
    const whole = (units) => Math.ceil(units / base) * base;
    const terms = {
      name: there.name,
      text: '',
      size: 0,
      monthly: 0,
      neighbour,
      kind,
      months: 0,
      penalty: 0,
      least: settings.least[commodity],
      rate,
      year: this.date.y,
    };
    if (sells(kind)) {
      let units =
        Math.max(1, Math.floor((there.pop * settings.sellShare) / 100000)) *
        settings.units[commodity];
      // what the present deal of this kind sells is still the city's to offer
      const present = this.dealOf(kind);
      if (commodity < 2) {
        units = Math.min(units, this.spare(commodity) + (present ? present.size : 0));
      }
      terms.size = whole(units);
      terms.monthly = Math.floor((terms.size * rate) / base);
      terms.penalty = settings.penalty * terms.monthly;
    } else {
      const sold = this.dealOf(kind | 1) || this.offerOf(kind | 1);
      if (sold) {
        terms.rate = rate = Math.max(rate, sold.rate);
      }
      const units =
        Math.max(1, Math.floor((this.stats.pop * settings.buyShare) / 100000)) *
        settings.units[commodity];
      const quote = Math.floor((whole(units) * rate) / base);
      terms.monthly = terms.least = Math.max(settings.least[commodity], quote);
      terms.penalty = settings.penalty * quote;
    }
    return terms;
  },

  // Has a neighbour make an offer of a kind (0x1001761c).  Returns the offer, or null: there is a
  // deal or an offer of that kind already, or no neighbour can deal that is not on the other side
  // of the same trade.  The adviser's conditions (wantsDeal) are not asked here.
  propose(kind) {
    kind = this.dealKind(kind);
    const all = this.city.neighbors;
    if (!all || !this.ready || this.dealOf(kind) || this.offerOf(kind)) {
      return null;
    }
    const neighbour = this.pickNeighbour(kind);
    if (neighbour < 0) {
      return null;
    }
    const offer = this.termsOf(neighbour, kind);
    all.offers.push(offer);
    return offer;
  },

  // Takes the offer of a kind (0x10017d45): it becomes the deal in force, from today.  Returns
  // the deal, or null when there was no such offer.
  accept(kind) {
    kind = this.dealKind(kind);
    const all = this.city.neighbors;
    const offer = this.offerOf(kind);
    if (!offer) {
      return null;
    }
    all.offers.splice(all.offers.indexOf(offer), 1);
    this.endDeal(kind);
    offer.months = 0;
    offer.year = this.date.y;
    all.deals.push(offer);
    all.list[offer.neighbour].dealing[kind] = 1;
    this.dealsChanged();
    return offer;
  },

  // Refuses the offer of a kind.  New terms for a deal that has run its term are refused by
  // ending the deal, which costs nothing then.  The kind is not offered again for a while.
  decline(kind) {
    kind = this.dealKind(kind);
    const all = this.city.neighbors;
    const offer = this.offerOf(kind);
    if (!offer) {
      return false;
    }
    all.offers.splice(all.offers.indexOf(offer), 1);
    this.refused[kind] = REFUSED_MONTHS;
    const deal = this.dealOf(kind);
    if (deal && deal.months >= DEAL_TERM) {
      this.endDeal(kind);
      this.dealsChanged();
    }
    return true;
  },

  // Ends the deal of a kind (0x10017f89).  Before its term is up that costs its penalty, which is
  // paid at once.  Returns the penalty paid, or null when there was no such deal.
  cancel(kind) {
    kind = this.dealKind(kind);
    const deal = this.dealOf(kind);
    if (!deal) {
      return null;
    }
    const penalty = deal.months < DEAL_TERM ? deal.penalty : 0;
    this.endDeal(kind);
    if (penalty && this.city.funds !== null) {
      this.city.funds = this.city.funds - penalty;
    }
    this.dealsChanged();
    return penalty;
  },

  // Takes the deal of a kind off the list and the neighbour's mark with it.
  endDeal(kind) {
    const all = this.city.neighbors;
    const deal = this.dealOf(kind);
    if (deal) {
      all.deals.splice(all.deals.indexOf(deal), 1);
      all.list[deal.neighbour].dealing[kind] = 0;
    }
  },

  // After a deal began or ended: the city is looked at again and the month's figures made anew.
  dealsChanged() {
    if (this.ready) {
      this.survey();
      this.garbageMonth(false);
      this.month(false);
    }
  },

  // Makes a deal of a kind at once, or ends it: an offer is asked for whatever the adviser thinks
  // and taken.  Returns false when no neighbour can deal.
  setDeal(kind, on) {
    kind = this.dealKind(kind);
    if (kind < 0) {
      return false;
    }
    if (!!this.dealOf(kind) === !!on) {
      return true;
    }
    if (!on) {
      this.cancel(kind);
      return true;
    }
    return !!(this.offerOf(kind) || this.propose(kind)) && !!this.accept(kind);
  },

  // How much a deal that buys has the city buying now: the power or water it is short of, or the
  // garbage sent away last month.
  boughtNow(kind) {
    return kind === BUY_POWER
      ? this.stats.power.bought
      : kind === BUY_WATER
        ? this.stats.water.bought
        : this.trash.exported;
  },

  // Whether the city delivers what a deal sells.  Mine, for the manual's "fail to deliver": the
  // city's power must cover what the city uses and the sale together, and the water must reach the
  // connection with the sale's amount still unspent.
  delivers(kind) {
    return kind === SELL_POWER
      ? this.stats.used <= this.stats.capacity
      : kind === SELL_WATER
        ? this.stats.water.sold > 0
        : true;
  },

  // The month's money of the deals in force: { income, cost } (0x10018f95, 0x10019000).  A deal
  // that sells pays its size at its rate.  A deal that buys costs what was bought at its rate,
  // never less than its least fee.
  dealBooks() {
    const all = this.city.neighbors;
    const out = { income: 0, cost: 0 };
    for (const deal of all ? all.deals : []) {
      if (deal.months < 0) {
        continue;
      }
      const base = this.tuning.deals.base[commodityOf(deal.kind)];
      if (sells(deal.kind)) {
        out.income += Math.floor((deal.size * deal.rate) / base);
      } else {
        out.cost += Math.max(
          deal.least,
          Math.floor((this.boughtNow(deal.kind) * deal.rate) / base),
        );
      }
    }
    return out;
  },

  // A month of the neighbours (0x100190a1), on the first of each month.  Returns { offered, ended,
  // renewed }: the offers neighbours made, the deals that ended because the city could no longer
  // keep them (each with the penalty paid), and the deals whose new terms were taken by
  // themselves.
  //  - In January every neighbour's people change (0x10018f14).
  //  - Every deal is a month older.  One whose way is gone (the connection, or the power or water
  //    at it) or that the city does not deliver is ended, with its penalty.  A deal that buys
  //    notes what was bought.
  //  - After DEAL_TERM months a neighbour draws new terms (0x100170e6).  For what the city buys
  //    they are offered only at a higher rate; for what it sells, at a rate no lower, when the
  //    size or the rate has grown.  With nothing to offer the deal runs another term as it is.
  //    New terms not answered by DEAL_GRACE months are taken.
  //  - An offer whose neighbour can no longer deal is withdrawn.  Where the adviser would have it
  //    (wantsDeal) and nothing was refused lately, a neighbour makes an offer, unless a scenario's
  //    script has turned new deals off (noNewDeals, sim/scenario/scenario.js).
  neighbourMonth() {
    const all = this.city.neighbors;
    const out = { offered: [], ended: [], renewed: [] };
    if (!all) {
      return out;
    }
    if (this.date.m === 1) {
      for (const there of all.list) {
        let pop = there.pop;
        for (let draw = 0; draw < 12; draw++) {
          pop += Math.floor(this.dealRnd() * (GROWTH_DRAW + 1)) - GROWTH_LESS;
        }
        if (this.dealRnd() * 1000 < SLUMP) {
          pop = Math.floor(pop / 2);
        }
        while (pop < 1000) {
          pop += 500;
        }
        while (pop > there.most) {
          pop -= 10000;
        }
        there.pop = pop;
      }
    }
    for (const deal of [...all.deals]) {
      if (deal.months < 0) {
        continue;
      }
      deal.months++;
      const cut = !this.canDeal(deal.neighbour, deal.kind);
      if (cut || !this.delivers(deal.kind)) {
        out.ended.push({ ...deal, cut, paid: this.cancel(deal.kind) });
        continue;
      }
      if (!sells(deal.kind)) {
        deal.size = this.boughtNow(deal.kind);
        deal.monthly = Math.max(
          deal.least,
          Math.floor((deal.size * deal.rate) / this.tuning.deals.base[commodityOf(deal.kind)]),
        );
      }
      const pending = this.offerOf(deal.kind);
      if (deal.months > DEAL_GRACE && pending) {
        out.renewed.push(this.accept(deal.kind));
      } else if (deal.months >= DEAL_TERM && !pending) {
        const terms = this.termsOf(deal.neighbour, deal.kind);
        const better = sells(deal.kind)
          ? ((terms.rate = Math.max(terms.rate, deal.rate)),
            terms.size > deal.size || terms.rate > deal.rate)
          : terms.rate > deal.rate;
        if (better) {
          if (sells(deal.kind)) {
            terms.monthly = Math.floor(
              (terms.size * terms.rate) / this.tuning.deals.base[commodityOf(deal.kind)],
            );
            terms.penalty = this.tuning.deals.penalty * terms.monthly;
          }
          all.offers.push(terms);
          out.offered.push(terms);
        } else {
          deal.months = 0;
        }
      }
    }
    // mine: an offer is withdrawn when its neighbour can no longer deal
    all.offers = all.offers.filter((offer) => this.canDeal(offer.neighbour, offer.kind));
    for (let kind = 0; kind < DEAL_NAMES.length; kind++) {
      if (this.refused[kind] > 0) {
        this.refused[kind]--;
      } else if (!this.noNewDeals && this.wantsDeal(kind) && !this.dealOf(kind)) {
        const offer = this.propose(kind);
        if (offer) {
          out.offered.push(offer);
        }
      }
    }
    return out;
  },
};
