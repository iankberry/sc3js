// The year's turn: what the game does with the money at the end of a year and after a disaster,
// and how a mayor leaves office.  The rules are the game's own, read from its code:
//  - the budget's monthly turn (SIMMISC.DLL 0x10007d88): the year's books go into the funds only
//    when December has ended, and then the Budget window is opened for the player unless Auto
//    Budget is on and the funds are not below nothing, or the funds are down to the lowest the
//    game keeps (-$100,000);
//  - disaster relief (SIMDSTR.DLL 0x1000792e): when the last emergency is over, a share of what
//    the disasters destroyed is paid into this month's relief, more if the warning siren was
//    sounded while they raged;
//  - being thrown out of office (SIMADV.DLL 0x10005052 and 0x10004e4d, SIMCITY.DLL 0x10007a6d and
//    0x10007b28): the Budget adviser's monthly look finds the funds at or below its
//    LOSE_GAME_LEVEL, files "YOU'RE FIRED!" and the game puts it up with three ways out;
//  - Hard's loan (SIMCITY.DLL 0x10003b8b): a city begun on Hard starts with nothing and borrows its
//    funds as a loan;
//  - the approval rating (SIMMISC.DLL 0x10002bcb): the city's aura, pushed each month onto the
//    graph that shows it.
// docs/systems/YEAR-END-NOTES.md says what was read and where.
import { HEAP, NETS } from '../../edit/tables.js';
import { disasterIni } from '../../disasters/wreck.js';

// The funds the game keeps at the lowest for the Budget window and the funds graph, and below
// which the city's own check throws the mayor out (SIMMISC.DLL 0x100082f6, SIMCITY.DLL 0x10007aee:
// 0xfffe7960).
export const FUNDS_FLOOR = -100000;

// What the advisers' file says if the game's settings are not found (Advisor-Budget.INI
// [TREASURY_NUMBERS] LOSE_GAME_LEVEL).
const LOSE_LEVEL = 100000;

// What SC3DisasterLayer.ini [MiscDisasterTunables] says if the file is not found.
const RELIEF_FALLBACK = { least: 500, warned: 35, plain: 25 };

// The kind number of trees in the game's price list (SC3BudgetLayer.ini [BuildingPlacementCosts]
// 300=3 Flora).
const FLORA_KIND = 300;

// Hard: the third of the New City window's difficulties.
const HARD = 3;

// Methods of Sim (see ./sim.js).
export const yearTurning = {
  // ----- the year-end Budget -----
  // Whether Auto Budget is on: the City Options switch the simulator's record keeps (the budget
  // layer reads it from the city as it starts, SIMMISC.DLL 0x100067f2, and takes it again from
  // City Options' message 0x6569de54).  A file whose record cannot be read is taken to have it on,
  // as the New City window starts.
  autoBudgetOn() {
    const choices = this.city.choices;
    return choices ? choices.autoBudget : true;
  },
  // Whether the game opens the Budget window as the year turns, with the year's books already in
  // the funds (SIMMISC.DLL 0x10008358 to 0x100083c3, then 0x1000840e posts the toolbar's own Budget
  // command, 0x10008001): yes while the funds are above the floor, unless Auto Budget is on and they
  // are not below nothing.
  budgetDue() {
    const funds = this.city.funds;
    if (funds === null || funds <= FUNDS_FLOOR) {
      return false;
    }
    return !this.autoBudgetOn() || funds < 0;
  },

  // ----- disaster relief -----
  // The game's settings for relief (SC3DisasterLayer.ini [MiscDisasterTunables], read by
  // SIMDSTR.DLL 0x100092d6): the least that disasters must have destroyed, and the share paid
  // with the warning siren sounded and without.
  reliefRules() {
    if (!this.reliefSettings) {
      const misc = disasterIni(this.editor.assets).MiscDisasterTunables;
      const read = (key, fallback) => {
        const n = misc ? parseInt(misc.get(key), 10) : NaN;
        return isNaN(n) ? fallback : n;
      };
      this.reliefSettings = {
        least: read('MinDisasterCostToGetRelief', RELIEF_FALLBACK.least),
        warned: read('ReliefAsPercentageOfCostWithEW', RELIEF_FALLBACK.warned),
        plain: read('ReliefAsPercentageOfCostWithoutEW', RELIEF_FALLBACK.plain),
      };
    }
    return this.reliefSettings;
  },
  // What the game counts a destroyed building or piece at: its price in the game's list
  // (SC3BudgetLayer.ini [BuildingPlacementCosts]; nothing for one the list leaves out, as the
  // zoned buildings) and the price of clearing rubble for each of its tiles ([SpecialCosts]
  // DemolishRubbleTile).  SIMDSTR.DLL 0x100083c1, the disaster layer's GetDemolitionCost.
  wreckCost(fam, w = 1, d = 1) {
    const costs = this.editor.assets.costs;
    if (!costs) {
      return 0;
    }
    return (costs.place.get(fam) || 0) + w * d * (costs.special.DemolishRubbleTile || 0);
  },
  // A building a disaster has destroyed: its cost goes on what the disasters destroyed
  // (SIMDSTR.DLL 0x10007bb3 hands it to the disaster, 0x10007f5d adds it up as the disaster ends;
  // one already a ruin counts nothing), and on the disaster's own count (`wrecker`: wreck.js
  // wreckingBy) for the Public Safety adviser's report (reports.js).
  wrecked(building) {
    if (building.fam === HEAP) {
      return;
    }
    this.wreckCounted(this.wreckCost(building.fam, building.w || 1, building.d || 1));
  },
  // A network piece a disaster has torn away: the price of its network's tile and a tile of rubble.
  wreckedPiece(id) {
    const kinds = this.editor.kindsOf(id);
    const net = kinds.length ? NETS[kinds[0]] : null;
    this.wreckCounted(this.wreckCost(net ? net.fam : -1));
  },
  // A tile of trees that burnt.
  wreckedTrees() {
    this.wreckCounted(this.wreckCost(FLORA_KIND));
  },
  // What one thing destroyed cost: on the year's damage, and one more thing at that cost on the
  // count of the disaster at work, where there is one (as each of the game's disasters adds up
  // the demolition cost the layer hands back: the tornado's at 0x10013b70, the UFO's at
  // 0x1001b247, the earthquake's at 0x10003e56...).
  wreckCounted(cost) {
    this.damage = (this.damage || 0) + cost;
    const by = this.wrecker;
    if (by) {
      by.lost = (by.lost || 0) + 1;
      by.cost = (by.cost || 0) + cost;
    }
  },
  // The warning siren sounded while an emergency was on and the people heeded it: the relief is
  // the larger share (SIMDSTR.DLL 0x10007739 sets the flag, 0x10007948 reads it).
  sirenWarned() {
    this.warned = true;
  },
  // Pays the relief once no emergency is left (SIMDSTR.DLL 0x100080d0 to 0x100080f0: the last
  // emergency let go, the siren is put off, the relief paid and the siren's mark taken off): where
  // the disasters destroyed more than the least, the share of it goes into this month's relief
  // (the budget's DepositDisasterReliefFunds, SIMMISC.DLL 0x100089ed), to be paid into the funds
  // with the rest of the year's books.  What was destroyed is counted from nothing again either
  // way.  Returns what was paid (0 for none).
  reliefCheck() {
    if (!this.damage || this.disastersUnderWay()) {
      return 0;
    }
    const rules = this.reliefRules();
    const cost = this.damage;
    const share = this.warned ? rules.warned : rules.plain;
    this.damage = 0;
    this.warned = false;
    if (cost <= rules.least) {
      return 0;
    }
    const paid = Math.floor((share * cost) / 100);
    this.reliefNow = (this.reliefNow || 0) + paid;
    return paid;
  },

  // Whether any disaster is still under way, in sight or not: what the game counts as its active
  // disasters and emergencies before it pays (SIMDSTR.DLL [layer + 0x18] and [layer + 0x24]).
  disastersUnderWay() {
    const any = (list) => !!list && list.length > 0;
    return (
      any(this.fires) ||
      any(this.riots) ||
      any(this.tornadoes) ||
      any(this.whirlpools) ||
      any(this.quakes) ||
      any(this.plagues) ||
      any(this.toxics) ||
      any(this.ufos) ||
      any(this.junks)
    );
  },

  // ----- the end of a term -----
  // The level of debt at which the Budget adviser has the mayor thrown out (Advisor-Budget.INI).
  loseLevel() {
    const s = this.adviceSettings && this.adviceSettings['advisor-budget.ini'];
    const n = s ? s.LOSE_GAME_LEVEL : undefined;
    return typeof n === 'number' && !isNaN(n) ? n : LOSE_LEVEL;
  },
  // Whether the city's funds are so low that the game does not let the mayor go on: what the
  // city's own commands test before they let a Load or a New City that was put away leave the
  // player in the city (SIMCITY.DLL 0x10007aee, 0x10007c5b: below the floor).
  outOfOffice() {
    return this.city.funds !== null && this.city.funds < FUNDS_FLOOR;
  },

  // ----- Hard's loan -----
  // A city begun on Hard has its funds lent to it: the funds are put at nothing and the start money
  // is borrowed as a loan, as the game's loans are (SIMCITY.DLL 0x10003dfb to 0x10003e2b: the new
  // city's "funds are debt", SetTotalFunds(0), then IssueBond(the funds)).  Done once, as the city
  // starts; a file with no loans in its budget record keeps its funds as they are.
  hardLoan() {
    const made = this.city.newCity;
    if (!made || made.difficulty !== HARD || made.borrowed || !this.city.loans) {
      return null;
    }
    made.borrowed = true;
    const funds = this.city.funds;
    if (funds === null || funds <= 0) {
      return null;
    }
    this.city.funds = 0;
    const loan = this.issueLoan(funds);
    if (!loan) {
      this.city.funds = funds;
    }
    return loan;
  },

  // ----- the approval rating -----
  // The mayor's approval rating as the game keeps it for its graph: the city's aura (aura.js
  // cityAura, the game's +0xa4) lifted by 127, so 0 to 254, on a graph whose top is 260
  // (SIMMISC.DLL 0x10002bcb pushes it each month).  Nothing else in the game reads it: the term
  // ends by the funds alone (see above).
  approval() {
    return this.cityAura() + 127;
  },
};
