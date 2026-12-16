// Exercises the neighbours, the connections to them and the deals without a browser
// (docs/systems/NEIGHBOR-NOTES.md).
//  1. The game's files.  Every city, scenario, starter town and terrain keeps four neighbours;
//     the object reads to its last byte and the city writes back byte for byte.  Every connected
//     tile lies on the edge of the map, and every deal in force and every offer follows the
//     game's arithmetic: the monthly sum is the size at the rate, the penalty 25 of them, the
//     rate within the settings' range, a purchase never under its least fee.
//  2. The settings: the six rates, the units for a thousand people, the least fees, the price of
//     each kind of connection and what a connected tile adds to trade and freight.
//  3. The saved deals at work.  Moscow buys the power it is short of and is short of none;
//     Sacramento and Seoul sell theirs and are paid; Berlin takes a neighbour's garbage.  Every
//     deal and offer the cities keep is with a neighbour that can deal by the game's rule, and
//     stands a month on.  Farmsville's connections add to its supply of trade and freight.
//  4. Making a connection.  A road brought to the edge of a starter town is offered to the
//     neighbour on that edge for the game's price, a road along the edge to none; connecting
//     pays, can be undone, is kept in the saved file; trips may leave by it and not by the road
//     beside it; the bulldozer names it before it goes, keeps it when told to, and takes it with
//     its road otherwise.  A power line and a pipe cost theirs.
//  5. Deals in a town.  Farmsville with a power line and a pipe connected: a neighbour buys power
//     and water it can spare, and the sale is on the books; with the connection cut the deal
//     ends and the penalty is paid.  With its plants gone a neighbour offers power by itself, and
//     the city buys what it is short of; with its pumps gone, water.  After 60 months the terms
//     are drawn again, and a deal that has run its term ends free.  Each January the neighbours'
//     people change.
// usage: node checks/checkneighbors.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import {
  BUY_POWER,
  BUY_WATER,
  EXPORT_GARBAGE,
  IMPORT_GARBAGE,
  LINK_KINDS,
  SELL_POWER,
  SELL_WATER,
  isLinked,
  neighborOf,
} from '../src/city/neighbors.js';
import { Editor } from '../src/edit/editor.js';
import { DEAL_TERM, commodityOf, sells } from '../src/sim/city-hall/neighbors.js';
import { FREIGHT, TRADE } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { EXIT_TILE } from '../src/sim/transport/traffic.js';
import { same } from './compare.mjs';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr|sct)$/i);
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const start = (f) => {
  const city = open(f);
  const editor = new Editor(city, assets);
  return { city, editor, sim: new Sim(city, editor, { invented: true, seed: 7 }) };
};
const pick = (word) => files.find((p) => path.basename(p).startsWith(word));
// Runs the clock to the first of the next month; returns that day's result.
const month = (sim) => {
  for (let i = 0; i < 40; i++) {
    const out = sim.step();
    if (out.month) {
      return out;
    }
  }
  throw new Error('no month began in 40 days');
};

// ----- 1. the game's files -----
{
  let deals = 0;
  let offers = 0;
  let tiles = 0;
  const settings = start(pick('Farmsville')).sim.tuning.deals;
  for (const f of files) {
    const city = open(f);
    const name = path.basename(f);
    const all = city.neighbors;
    must(all && all.list.length === 4, name + ' keeps four neighbours');
    const out = city.serialize();
    must(same(out, city.raw), name + ' is written back byte for byte');
    for (const there of all.list) {
      must(there.name && there.pop >= 0 && there.pop <= there.most, name + ': ' + there.name);
    }
    for (const kind of LINK_KINDS) {
      for (const tile of all.links[kind]) {
        tiles++;
        must(
          neighborOf(city.N, tile >>> 16, tile & 0xffff) >= 0,
          name + ': a connected tile off the edge',
        );
      }
    }
    for (const deal of all.deals) {
      deals++;
      must(
        all.list[deal.neighbour].dealing[deal.kind] === 1 &&
          all.list[deal.neighbour].name === deal.name,
        name + ": a deal in force is marked on its neighbour and carries the neighbour's name",
      );
    }
    for (const deal of [...all.deals, ...all.offers]) {
      const base = settings.base[commodityOf(deal.kind)];
      const priced = Math.floor((deal.size * deal.rate) / base);
      must(
        deal.rate >= settings.rates[deal.kind] &&
          deal.rate <= settings.rates[deal.kind] + settings.vary,
        name + ': the rate of ' + JSON.stringify(deal),
      );
      if (sells(deal.kind)) {
        must(
          deal.size % base === 0 &&
            deal.monthly === priced &&
            deal.penalty === settings.penalty * priced,
          name + ': a sale follows the rule: ' + JSON.stringify(deal),
        );
      } else {
        must(
          deal.least >= settings.least[commodityOf(deal.kind)] &&
            deal.monthly === Math.max(deal.least, priced) &&
            deal.penalty % settings.penalty === 0,
          name + ': a purchase follows the rule: ' + JSON.stringify(deal),
        );
      }
    }
    offers += all.offers.length;
  }
  console.log(
    files.length +
      ' files: four neighbours each, written back as read; ' +
      tiles +
      ' connected tiles, all on the edge; ' +
      deals +
      ' deals in force and ' +
      offers +
      " offers follow the game's arithmetic",
  );
}

// ----- 2. the settings -----
{
  const { sim, editor } = start(pick('Farmsville'));
  const { deals, links } = sim.tuning;
  must(
    deals.rates.join() === '8,8,8,8,5,5' &&
      deals.vary === 5 &&
      deals.base.join() === '1000,1000,1000' &&
      deals.units.join() === '500,200,650' &&
      deals.least.join() === '30,25,20' &&
      deals.buyShare === 10 &&
      deals.sellShare === 25 &&
      deals.penalty === 25 &&
      deals.leastPop === 5000,
    "the neighbours' rates: " + JSON.stringify(deals),
  );
  must(
    links.road[TRADE] === 12000 &&
      links.road[FREIGHT] === 12000 &&
      links.rail[FREIGHT] === 25000 &&
      !links.rail[TRADE] &&
      links.highway[TRADE] === 10000 &&
      links.highway[FREIGHT] === 7000 &&
      links.subway[TRADE] === 25000,
    'what a connection supplies: ' + JSON.stringify(links),
  );
  const prices = LINK_KINDS.map((kind) => editor.linkCost(kind));
  must(prices.join() === '2500,2500,2000,2000,5000,4000', 'the prices: ' + prices.join());
  console.log('settings: rates, units, least fees; a connection costs ' + prices.join(', '));
}

// ----- 3. the saved deals at work -----
{
  const moscow = start(pick('Moscow'));
  const bought = moscow.city.neighbors.deals.find((deal) => deal.kind === BUY_POWER);
  const power = moscow.sim.stats.power;
  must(
    bought && power.bought > 0 && power.bought === moscow.sim.stats.used - power.own,
    'Moscow buys the power it is short of: ' + JSON.stringify(power),
  );
  must(
    Math.abs(power.bought - bought.size) < 0.1 * bought.size,
    'about what the game last wrote down: ' + power.bought + ' against ' + bought.size,
  );
  must(
    !moscow.sim.needs().some((need) => /Power/.test(need)),
    'Moscow is short of no power: ' + moscow.sim.needs(),
  );
  must(
    moscow.sim.monthly.deals.cost >=
      Math.max(bought.least, Math.floor((power.bought * bought.rate) / 1000)),
    'and pays for it: ' + JSON.stringify(moscow.sim.monthly.deals),
  );
  const sold = [];
  for (const word of ['Sacramento', 'Seoul,']) {
    const { city, sim } = start(pick(word));
    const deal = city.neighbors.deals.find((d) => d.kind === SELL_POWER);
    must(
      deal && sim.stats.power.sold === deal.size && sim.delivers(SELL_POWER),
      word + ' sells power: ' + JSON.stringify(sim.stats.power),
    );
    must(
      sim.monthly.deals.income >= deal.monthly && sim.canDeal(deal.neighbour, SELL_POWER),
      word + ' is paid for it',
    );
    month(sim);
    must(sim.dealOf(SELL_POWER) === deal, word + ' keeps the deal a month on');
    sold.push(word.replace(',', '') + ' ' + deal.size + ' for $' + deal.monthly);
  }
  const berlin = start(pick('Berlin'));
  const taken = berlin.city.neighbors.deals.find((deal) => deal.kind === IMPORT_GARBAGE);
  must(
    taken && berlin.sim.trash.imported === taken.size,
    'Berlin takes garbage: ' + berlin.sim.trash.imported,
  );
  must(berlin.sim.monthly.deals.income === taken.monthly, 'and is paid ' + taken.monthly);
  // every deal and offer the game's cities keep is with a neighbour that can deal by the rule,
  // and a month on every one of them is still there
  let standing = 0;
  for (const f of files.filter((p) => /\.sc3$/i.test(p))) {
    const saved = open(f).neighbors;
    if (!saved.deals.length && !saved.offers.length) {
      continue;
    }
    const town = start(f);
    const all = town.city.neighbors;
    const name = path.basename(f);
    const had = [...all.deals, ...all.offers];
    for (const deal of had) {
      must(
        town.sim.canDeal(deal.neighbour, deal.kind),
        name + ': the neighbour of a saved deal can deal: ' + JSON.stringify(deal),
      );
    }
    const news = month(town.sim).deals;
    must(
      !news.ended.length &&
        had.every((deal) => all.deals.includes(deal) || all.offers.includes(deal)),
      name + ': the saved deals and offers stand a month on: ' + JSON.stringify(news),
    );
    standing += had.length;
  }
  must(standing === 17, 'the cities keep 17 deals and offers: ' + standing);
  const { city, sim } = start(pick('Farmsville'));
  const count = (kind) => city.neighbors.links[kind].length;
  must(count('road') === 4 && count('rail') === 3, 'Farmsville has 4 road and 3 rail connections');
  must(
    sim.stats.give[TRADE] === sim.tuning.outside[TRADE] + 4 * 12000 &&
      sim.stats.give[FREIGHT] === sim.tuning.outside[FREIGHT] + 4 * 12000 + 3 * 25000,
    'they add to trade and freight: ' + JSON.stringify(sim.stats.give),
  );
  console.log(
    'Moscow buys ' +
      power.bought +
      ' of power (the game wrote ' +
      bought.size +
      '); ' +
      sold.join(', ') +
      '; Berlin takes ' +
      taken.size +
      ' of garbage for $' +
      taken.monthly +
      '; ' +
      standing +
      ' saved deals and offers are with neighbours that can deal and stand a month on' +
      '; Farmsville: trade ' +
      sim.stats.give[TRADE] +
      ', freight ' +
      sim.stats.give[FREIGHT],
  );
}

// A straight line of free tiles from the edge x = 0 into the map, to the first tile at which
// reached(x, y) holds: [[0, y] ... [x, y]] for a row where the tool can lay the whole of it.
const wayIn = (editor, plan, reached) => {
  const N = editor.N;
  for (let y = 8; y < N - 8; y++) {
    for (let x = 1; x < N / 2; x++) {
      if (reached(x, y)) {
        const line = editor.lineTiles(0, y, x, y);
        if (plan(line).ok) {
          return line;
        }
        break;
      }
    }
  }
  throw new Error('no way in from the edge');
};

// ----- 4. making a connection -----
{
  const { city, editor } = start(pick('Capitol City'));
  const N = city.N;
  must(
    LINK_KINDS.every((kind) => !city.neighbors.links[kind].length),
    'Capitol City starts with no connection',
  );
  const line = wayIn(
    editor,
    (l) => editor.planNet('road', l.tiles, l.alongX),
    (x, y) => editor.carries('road', x, y),
  );
  const y = line.tiles[0][1];
  must(editor.layNet('road', line.tiles, line.alongX).ok, 'a road is laid to the edge');
  const offers = editor.linkOffers('road', line.tiles);
  must(
    offers.length === 1 &&
      offers[0].x === 0 &&
      offers[0].y === y &&
      offers[0].to === 0 &&
      offers[0].cost === 2500 &&
      offers[0].name === city.neighbors.list[0].name,
    'the road is offered to the neighbour on that edge: ' + JSON.stringify(offers),
  );
  // a road along the edge connects nothing
  const along = editor.lineTiles(0, y, 0, y + 3);
  must(editor.layNet('road', along.tiles, along.alongX).ok, 'a road is laid along the edge');
  must(
    editor.linkOffers('road', along.tiles).every((offer) => offer.y === y),
    'a road along the edge is offered to nobody',
  );
  const funds = city.funds;
  must(editor.link('road', 0, y) === '', 'the road is connected');
  must(
    city.funds === funds - 2500 &&
      isLinked(city.neighbors, 'road', 0, y) &&
      city.neighbors.list[0].counts.road === 1,
    'connecting costs the price and is counted',
  );
  must(editor.link('road', 0, y) !== '', 'a tile is connected once');
  must(!editor.linkOffers('road', line.tiles).length, 'and is not offered again');
  // the saved file keeps it
  const again = new City(city.toFile());
  must(
    isLinked(again.neighbors, 'road', 0, y) && again.neighbors.list[0].counts.road === 1,
    'the saved city keeps the connection',
  );
  editor.undo();
  must(
    !isLinked(city.neighbors, 'road', 0, y) &&
      city.funds === funds &&
      !city.neighbors.list[0].counts.road,
    'undo takes it back',
  );
  editor.redo();
  must(isLinked(city.neighbors, 'road', 0, y), 'redo makes it again');
  // a trip leaves the map only by a connected tile (SimTransit.dll 0x10005983): the connected
  // road is a way out, the road along the edge beside it is not
  {
    const sim = new Sim(city, editor, { invented: true, seed: 7 });
    const flags = sim.network().flags;
    must(
      flags[y * N] & EXIT_TILE && !(flags[(y + 2) * N] & EXIT_TILE),
      'the connected road is a way out for trips, the unconnected one beside it is not',
    );
  }
  // the bulldozer asks before it takes the connection (SIMNTWRK.DLL 0x100090f4): the stroke over
  // it and the road along the edge names that one tile; with No it stays, with Yes it goes
  const stroke = editor.rectTiles(0, y, 0, y + 3);
  const going = editor.linksGoing(stroke);
  must(
    going.length === 1 && going[0].x === 0 && going[0].y === y && going[0].kinds.join() === 'road',
    'the bulldozer would take one connection: ' + JSON.stringify(going),
  );
  must(
    !editor.linksGoing(stroke, ['pipes'], true).length,
    'and none of the pipes, which the stroke does not touch',
  );
  const kept = new Set([y * N]);
  const paid = city.funds;
  const price = editor.bulldozeCost(stroke, kept);
  must(
    price === editor.bulldozeCost(stroke.slice(1)) && price > 0,
    'the price leaves the kept tile out',
  );
  must(editor.bulldoze(stroke, kept) > 0, 'the rest of the stroke is cleared');
  must(
    isLinked(city.neighbors, 'road', 0, y) &&
      editor.carries('road', 0, y) &&
      !editor.carries('road', 0, y + 2) &&
      paid - city.funds === price,
    'answered No, the connected road and its connection stay, and only what went is paid for',
  );
  must(editor.bulldoze([[0, y]]) > 0, 'the road on the edge is bulldozed');
  must(
    !isLinked(city.neighbors, 'road', 0, y) && !city.neighbors.list[0].counts.road,
    'the connection goes with its road',
  );
  must(!editor.linksGoing([[0, y]]).length, 'and nothing is asked about any more');
  // the other edges lead to the other neighbours
  must(
    neighborOf(N, 5, 0) === 1 && neighborOf(N, N - 1, 5) === 2 && neighborOf(N, 5, N - 1) === 3,
    'each edge has its neighbour',
  );
  console.log(
    'Capitol City: a road to the edge at y = ' +
      y +
      ' is offered to ' +
      offers[0].name +
      ' for $2,500; connected, saved, undone, bulldozed',
  );
}

// ----- 5. deals in a town -----
{
  const { city, editor, sim } = start(pick('Farmsville'));
  const N = city.N;
  editor.free = true;
  // a power line and a pipe from the town to the edge, connected
  const wire = wayIn(
    editor,
    (l) => editor.planNet('power', l.tiles, l.alongX),
    (x, y) => sim.powered[y * N + x] && !editor.buildingAt(x, y),
  );
  must(editor.layNet('power', wire.tiles, wire.alongX).ok, 'a power line is laid to the edge');
  const wired = editor.linkOffers('power', wire.tiles);
  must(wired.length === 1 && wired[0].to === 0, 'the power line is offered a connection');
  must(editor.link('power', wired[0].x, wired[0].y) === '', 'and connected');
  const pipe = wayIn(
    editor,
    (l) => editor.planPipe(l.tiles, l.alongX),
    (x, y) => !!editor.pipeAt(x, y) && sim.watered[y * N + x] === 1,
  );
  must(editor.layPipe(pipe.tiles, pipe.alongX).ok, 'a pipe is laid to the edge');
  const piped = editor.linkOffers('pipe', pipe.tiles);
  must(piped.length === 1 && piped[0].kind === 'pipes', 'the pipe is offered a connection');
  must(editor.link('pipes', piped[0].x, piped[0].y) === '', 'and connected');
  // water towers beside the pipes where there is power, until the town uses well under what it
  // pumps (every building asks for water, so the town as saved uses over half)
  sim.survey();
  const tower = editor.catalogue().find((i) => i.fam === 12840);
  const tw = tower.w || 1;
  const td = tower.d || 1;
  const clear = (x0, y0) => {
    for (let y = y0; y < y0 + td; y++) {
      for (let x = x0; x < x0 + tw; x++) {
        if (
          !editor.inside(x, y) ||
          !sim.powered[y * N + x] ||
          editor.buildingAt(x, y) ||
          editor.pieceAt(x, y) ||
          editor.pipeAt(x, y)
        ) {
          return false;
        }
      }
    }
    return true;
  };
  for (const [x, y] of pipe.tiles) {
    for (const [tx, ty] of [
      [x + 1, y],
      [x - tw, y],
      [x, y + 1],
      [x, y - td],
    ]) {
      if (sim.stats.water.wanted < 0.35 * sim.stats.water.own) {
        break;
      }
      if (clear(tx, ty) && editor.build(tower, tx, ty) === null) {
        sim.survey();
      }
    }
  }
  must(
    sim.stats.water.wanted < 0.35 * sim.stats.water.own,
    'towers beside the pipe: ' + JSON.stringify(sim.stats.water),
  );
  editor.free = false;
  sim.survey();
  const there = city.neighbors.list[0];
  must(there.counts.power === 1 && there.counts.pipes === 1, 'both are counted');
  must(
    sim.canDeal(0, SELL_POWER) && sim.canDeal(0, SELL_WATER) && !sim.canDeal(1, BUY_POWER),
    'the neighbour on that edge can deal in power and water, the others cannot',
  );
  // selling power
  const stats = () => sim.stats;
  const usedBefore = stats().used;
  const offer = sim.propose(SELL_POWER);
  const spare = stats().power.own - usedBefore;
  const wants = Math.max(1, Math.floor((there.pop * 25) / 100000)) * 500;
  must(
    offer &&
      offer.neighbour === 0 &&
      offer.size === Math.ceil(Math.min(wants, spare) / 1000) * 1000 &&
      offer.monthly === Math.floor((offer.size * offer.rate) / 1000) &&
      offer.penalty === 25 * offer.monthly,
    'the offer to buy power: ' + JSON.stringify(offer),
  );
  must(!sim.propose(SELL_POWER), 'one offer of a kind at a time');
  must(sim.accept(SELL_POWER) === offer && sim.dealOf(SELL_POWER) === offer, 'the offer is taken');
  must(
    stats().power.sold === offer.size &&
      stats().used === usedBefore + offer.size &&
      there.dealing[SELL_POWER] === 1,
    'the sale is on top of what the city uses',
  );
  must(sim.monthly.deals.income === offer.monthly, 'and on the books');
  must(!sim.propose(BUY_POWER), 'a neighbour that buys power does not sell it too');
  let news = month(sim);
  must(sim.dealOf(SELL_POWER) && offer.months === 1 && !news.deals.ended.length, 'a month on');
  // the connection is cut: the deal ends and costs its penalty
  let funds = city.funds;
  editor.free = true;
  must(editor.bulldoze([[wired[0].x, wired[0].y]]) > 0, 'the line on the edge is cleared');
  editor.free = false;
  must(!there.counts.power, 'the connection goes with it');
  news = month(sim);
  must(
    !sim.dealOf(SELL_POWER) &&
      news.deals.ended.length === 1 &&
      news.deals.ended[0].paid === offer.penalty &&
      !there.dealing[SELL_POWER],
    'the deal ends: ' + JSON.stringify(news.deals),
  );
  must(
    city.funds <= funds - offer.penalty || news.year,
    'the penalty is paid: ' + funds + ' to ' + city.funds,
  );
  // selling water: the neighbour comes by itself, since the town uses little of what it pumps
  // (with the towers above)
  const water = () => sim.stats.water;
  must(sim.wantsDeal(SELL_WATER), 'the town has water to spare: ' + JSON.stringify(water()));
  const wet = sim.offerOf(SELL_WATER) || news.deals.offered.find((o) => o.kind === SELL_WATER);
  must(wet && sim.offerOf(SELL_WATER) === wet, 'a neighbour offers to buy water by itself');
  const wantedBefore = water().wanted;
  sim.accept(SELL_WATER);
  must(
    water().sold === wet.size && Math.abs(water().wanted - wantedBefore - wet.size) < 1e-6,
    'the water is sold: ' + JSON.stringify(water()),
  );
  must(sim.delivers(SELL_WATER) && sim.monthly.deals.income === wet.monthly, 'and paid for');
  // the term: after 60 months new terms or another term, and ending costs nothing
  wet.months = DEAL_TERM - 1;
  month(sim);
  const renewal = sim.offerOf(SELL_WATER);
  must(
    renewal ? wet.months === DEAL_TERM : wet.months === 0,
    'at 60 months the terms are drawn again: ' + JSON.stringify([wet, renewal]),
  );
  wet.months = DEAL_TERM;
  funds = city.funds;
  must(sim.cancel(SELL_WATER) === 0 && city.funds === funds, 'a deal past its term ends free');
  if (renewal) {
    sim.decline(SELL_WATER);
  }
  // buying power: the plants go, and a neighbour offers by itself
  editor.free = true;
  must(editor.layNet('power', wire.tiles, wire.alongX).ok, 'the power line is laid again');
  must(editor.link('power', wired[0].x, wired[0].y) === '', 'and connected again');
  const plants = city.buildings.filter((b) => sim.tuning.power.has(b.fam));
  for (const plant of plants) {
    editor.bulldoze([[plant.x, plant.y]]);
  }
  editor.free = false;
  sim.survey();
  must(
    !stats().power.own && sim.wantsDeal(BUY_POWER) && sim.needs().includes('City Needs Power'),
    'the town has no power of its own: ' + sim.needs(),
  );
  news = month(sim);
  const lit = news.deals.offered.find((o) => o.kind === BUY_POWER);
  must(
    lit && lit.size === 0 && lit.least >= 30,
    'a neighbour offers power: ' + JSON.stringify(lit),
  );
  sim.accept(BUY_POWER);
  must(
    stats().power.bought === stats().used &&
      stats().capacity === stats().used &&
      stats().used > 0 &&
      !sim.needs().some((need) => /Power/.test(need)),
    'the town buys all its power: ' + JSON.stringify(stats().power) + ' ' + sim.needs(),
  );
  const bill = Math.max(lit.least, Math.floor((stats().power.bought * lit.rate) / 1000));
  must(sim.monthly.deals.cost >= bill, 'and is billed ' + bill);
  month(sim);
  must(
    lit.size > 0 &&
      lit.months === 1 &&
      lit.monthly === Math.max(lit.least, Math.floor((lit.size * lit.rate) / 1000)),
    'the deal notes what was bought: ' + JSON.stringify(lit),
  );
  // buying water: the pumps go
  editor.free = true;
  for (const pump of city.buildings.filter((b) => sim.tuning.water.make.has(b.fam))) {
    editor.bulldoze([[pump.x, pump.y]]);
  }
  editor.free = false;
  sim.survey();
  must(!water().made && !water().own, 'the town pumps no water');
  month(sim);
  must(!sim.offerOf(SELL_WATER), 'no neighbour offers to buy water that is not there');
  const drink = sim.offerOf(BUY_WATER) || sim.propose(BUY_WATER);
  must(drink && drink.neighbour === 0, 'a neighbour offers water');
  sim.accept(BUY_WATER);
  must(
    water().bought > 0 && water().bought === water().used && water().made === water().bought,
    'the town buys its water: ' + JSON.stringify(water()),
  );
  must(
    sim.watered.some((w) => w === 1),
    'and has water in its pipes',
  );
  // garbage goes by road
  must(sim.canDeal(0, EXPORT_GARBAGE) || sim.canDeal(1, EXPORT_GARBAGE), 'garbage can go by road');
  // January
  const before = city.neighbors.list.map((n) => n.pop);
  for (let i = 0; i < 13 && sim.date.m !== 1; i++) {
    month(sim);
  }
  const after = city.neighbors.list.map((n) => n.pop);
  must(
    after.some((pop, n) => pop !== before[n]) &&
      after.every(
        (pop, n) => pop >= 1000 && (pop >= Math.floor((before[n] - 14400) / 2) || pop === 1000 + 0),
      ),
    "the neighbours' people change in January: " + before + ' to ' + after,
  );
  console.log(
    'Farmsville: sells ' +
      offer.size +
      ' of power for $' +
      offer.monthly +
      ' until the line is cut ($' +
      offer.penalty +
      ' penalty); sells ' +
      wet.size +
      ' of water; buys ' +
      lit.size +
      ' of power at $' +
      lit.rate +
      ' and ' +
      water().bought +
      ' of water; neighbours ' +
      before.join(', ') +
      ' to ' +
      after.join(', '),
  );
}
console.log('checkneighbors: all passed');
