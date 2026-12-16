# The year's turn

The year-end Budget and Auto Budget, disaster relief, Hard's loan, the approval rating and the end of a term.
Everything here was read from the game's code (its DLLs); the estimates are listed at the end.

What is built, on the game page (the simulation's part runs in the viewer too):

- **The year-end Budget.** As the year turns (1 January) the Budget window opens by itself, unless Auto Budget is
  on and the funds are not below nothing. The days stop there and the clock waits until it is put away.
- **Auto Budget** is the City Options switch the city keeps (`City.choices.autoBudget`); it decides the above.
- **Disaster relief.** When the last emergency is over, a share of what the disasters destroyed is paid into the
  month's relief: the Budget's Disaster Relief row, then the year's books and the funds with the rest of the year.
- **Hard's loan.** A city begun on Hard has its $10,000 as a loan ($100 a month, $12,000 in all).
- **The approval rating**, as the game keeps it: the city's aura + 127 (`sim.approval()`).
- **The end of a term.** Funds at or below -$100,000 at the Budget adviser's monthly look put up "YOU'RE FIRED!":
  the adviser's window with no X, a shorter paper, and three round buttons: Load City, Start New City and Exit
  SimCity 3000. Esc leaves it up and the clock waits. A Load or New City put away with the funds still below
  -$100,000 brings it back. Exit asks nothing.

Code: `src/sim/city-hall/year-end.js` (the mixin `yearTurning`), the counting in `disasters/wreck.js`,
`disasters/earthquake.js` and `disasters/fire.js`, `sim/sim.js` (books, `step()`'s `budget` and `fired`),
`game/advisers/fired-window.js`, `game/advisers/adviser-window.js` and `adviser-layout.js` (`FIRED_AT`), `game/main.js`.
Check `checks/checkyearend.mjs`, browser test `tests/game-yearend.mjs`.

## The year-end Budget and Auto Budget (SIMMISC.DLL)

| What | Where |
|---|---|
| The budget's monthly turn | 0x10007d88. The year's books go into the funds only when December has ended. |
| The floor | 0x100082f6: the funds the Budget and the funds graph keep at the lowest are -100,000 (0xfffe7960). The graph's figure is (max(funds, -100000) + 100000) / 1000. |
| Opening the window | 0x10008358 to 0x100083c3: after December, if the funds are above -100,000 and (Auto Budget is off or the funds are below 0), 0x1000840e posts 0x25f0a91 with 0x10008001, the toolbar's own Budget command. |
| Auto Budget | +0x13 of the budget layer, read from the city (its vtable +0x90) as it starts (0x100067f2); City Options' message 0x6569de54 sets it. |
| The floor cheat | +0x12, toggled by cheat 0x23b4418f ("so sue me"), holds the funds at -99,999. Built with the cheat box (`docs/ui/CHEATS-NOTES.md`), as is +0x11 ("I am weak"). |

## Disaster relief

| What | Where |
|---|---|
| The rule | SIMDSTR 0x1000792e, called at 0x100080d0 when the last emergency is let go ([layer + 0x24] and [layer + 0x18] both 0). If the cost is above `MinDisasterCostToGetRelief` (500), the relief is cost x pct / 100, pct `ReliefAsPercentageOfCostWithEW` (35) if the warning siren was heeded during the emergency, else `...WithoutEW` (25). The cost and the siren's mark are reset either way. `SC3DisasterLayer.ini` [MiscDisasterTunables], read at 0x100092d6. |
| The siren's mark | [layer + 0x58], set at 0x10007739 when the siren is sounded and heeded. |
| The cost | 0x10007bb3 hands each destroyed occupant to the disaster, 0x10007f5d adds it up. Each is GetDemolitionCost (0x100083c1): its price in `SC3BudgetLayer.ini` [BuildingPlacementCosts] (0 for one not listed, so zoned buildings count their rubble only) + w x d x [SpecialCosts] `DemolishRubbleTile` (5). A tile of trees is Flora (300 = 3) + 5. |
| Paying it | SIMMISC DepositDisasterReliefFunds (0x100089ed) adds it to the current month's slot (+0x338). At the month's turn the slot ending goes into the year's total (+0x398) and the next is cleared; the year so far (0x10008d47) includes +0x398. |
| The year-end estimate | 0x10008ef3 is the current month's slot alone, not the year so far plus it: a quirk, kept. |
| Words | The game has no message for relief: it is seen only on the Budget. |

## Hard's loan (SIMCITY.DLL)

0x10003dfb to 0x10003e2b: where the new city's FundsAreDebt is set (Hard), SetTotalFunds(0), then IssueBond(the
funds). The port's Hard start money is $10,000 (`city/new-city.js` START_FUNDS), so one loan of $10,000 by the
loans' own rules (`LOANS-NOTES.md`). Done once as the simulation first starts on the new city.

## The approval rating

SIMMISC 0x10002bcb pushes the aura layer's +0xa4 (sum / count, the port's `cityAura()`) + 127 each month onto graph
series 7, whose top is 260. Nothing else in the game reads it: the term ends by the funds alone. The port keeps it in
the city's history (`sim/history.js`, `city/history.js`), from which the graphs are drawn
(`docs/ui/HISTORY-NOTES.md`).

## The end of a term

| What | Where |
|---|---|
| The look | SIMADV 0x10005052, the Budget adviser's monthly look: funds <= -LOSE_GAME_LEVEL (`Advisor-Budget.INI`, 100,000) file 0xce and call 0x10004e4d, which posts 0x724a82e3 (adviser 0x628d0c45, topic 0xce). |
| The window | SIMUI 0x10004077 opens the adviser's window modally with +0x29 = 1. The builder reads it at 0x10008ec2 (the plate (7,237)-(45,346), 0x62be500f), 0x10009449 (the box of words 245 x 143, not 267) and 0x10009b76 (three Gonzo picture 2 buttons, 26 x 25, at x 15, y 248, 278, 308, ids 0x62be500c to e; words in boxes 248 x 30 at x 50, y 251, 281, 311, font slot 0xb). No close box. |
| The words | Sc3StringsAdvisorHeading/Message 0xce ("YOU'RE FIRED!", ending "You have one decision …"); the buttons' words SC3StringsMenu 2 and 1, SC3StringsWindow 0x2df. |
| The answers | 1, 2, 3; SIMUI 0x10004150 posts 0x635d7e4a (the city's +0xc0 runs Load, 0x610438a4 / 0x83172ad7), 0xc35d7e35 (+0xbc runs New City, 0xe3270fe9) or 0x635d7e57 (quit, nothing asked). |
| Coming back | SIMCITY 0x10007aee and 0x10007c5b: a Load or New City put away with the funds below -100,000 puts the window up again. |

## Estimates

- **What a network piece counts for relief.** The game's pieces are occupants with their own price; the port's
  pieces have no family, so each counts its network's price (`NETS[kind].fam`) and a tile of rubble.
- **Radiation and toxic abandonment** count nothing toward relief (the port's `ruin(..., false)`): they are not
  a disaster's destruction in the port's model. Not traced in the game.
- **The fired window's words**: MAIN9 in the navy of the petitioners' buttons' words, capitals 5 below the button's
  top, as the petitioner's window has them beside the same buttons. No film of this window was found.
- **The message scrolls.** It runs to 11 lines in a box of 10; the game's boxes of words scroll
  (`ADVISER-DISCUSS-NOTES.md`), so this one is given the same scroll bar.
- **Where the fired window opens**: where the adviser's window was last left, as the adviser's window does.
