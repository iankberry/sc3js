# The engineers' question for a bridge, and its refusal

The game asks before every bridge and names a price, and refuses some with a line about "surrounding buildings" (four
times in the long-play video, `docs/reviews/LONGPLAYS-NOTES.md` item 6). The port's Road, Rail, Highway and Power
Lines tools ask the game's question at the game's price and refuse where the game does. This note gives the game's
rule as its code has it, what the saved cities and the video show, what the tools do, and which parts are estimates.

## What the game does (from its code)

The network object of `SIMNTWRK.DLL` (virtual table at `0x1002c7bc`) has one routine for a road, rail or power-line
bridge at `0x1000122a` (slot `0x144`) and one for a highway bridge at `0x10002693` (slot `0x148`). The drag routine
calls them at `0x10014d9e` and `0x10014d8c`, before it lays anything, when the kind has a bridge table (the
`*_GRND_Bridges.txt` files) and the line is more than 3 points long. The kinds are 1 road, 2 rail, 3 power line, 4
highway. If the routine returns 1 the whole drag is dropped; if 0 the rest of the line is laid as usual.

1. **Which water.** It walks the line's points and takes the first stretch of water tiles. If one of those tiles
   holds something already, or the line ends in the water, there is no bridge and no message. `L` is the level of the
   water there and `count` the number of water tiles.
2. **The kind of bridge.** The table's record for the line's direction with the greatest least-length that `count`
   reaches. A record is five lists of pieces: low ramp, first fill, the repeated unit, last fill, high ramp.
3. **The price.** `count` times one entry of the price list. For a road, a railway **and** a power line that entry is
   16002, "Road Bridge", 100 in `SC3BudgetLayer.ini`. Entry 16003, "Rail Bridge" at 500, is in the file but the code
   never reads it. A highway bridge (price read at `0x10002a90`) is entry 16004, 1,000, times the bridge's length:
   the two lanes together count once. If the city has less than the price the game says "The city's current funds are
   insufficient …" (string `0x2e0`) and lays nothing.
4. **The question,** asked through slot `0x140` (`0x10006018`) before any ground is tested: "Bridge construction
   costs will be %s. …" (string `0x28b`); for a power line "Construction of platforms for high-tension power lines …"
   (string `0x2d2`). On "no" nothing of the drag is laid.
5. **The banks.** Count corner lines back from the water's edge of the end tile (a corner line is the two corners
   across the bridge). Line 0 goes to `L + 3` and line 1 to `L + 5` (a power line: both to `L + 1`). Then `h` = the
   average of line 3's two corners, rounded toward zero and kept within 4 of line 1's height; lines 3 and 4 are set
   to `h`. The grading routine (slot `0x150`, `0x100077e7`) then smooths the four tiles behind the water, which moves
   line 2 only as far as it has to. The far end is done the same way, mirrored. Corners under the deck that stand
   above `L` are cut down to `L`.
6. **The refusal.** A corner whose height has to change is first tested (`0x1000986f`, sixteen corners for the two
   ends) and then set (`0x10009613`). The test looks at the four tiles round the corner, in all three layers of
   things (on the ground, and the two under it: pipes and subway). Each may hold nothing, or trees, or a piece of the
   line's own network that is not on its `<NET>_GRND_Protected.txt` list (bridge pieces, ramps, tunnel mouths,
   crossings). Anything else gives string `0x285`, "Bridge construction was discontinued …", and nothing is laid. So
   "surrounding" means: beside any corner of the two banks that would move, up to four tiles behind the water and one
   tile to each side.
7. **What is laid.** Two tiles of plain line behind each ramp, the ramps (at `L + 5` along x and `L + 7` along y; a
   power line's shore piece at `L + 1`) and the deck. None of these tiles is charged the line's own price.

## What the video and the saved cities show

**The prices.** The tire-recycling ordinance takes 10 % off a list of building prices that includes 16002, 16003 and
16004 (`TireRecyclingOrdEffect` in `SC3BudgetLayer.ini`). With it the video's figures come out to the dollar: $1,260
is 14 tiles at $90, $1,710 is 19, $1,170 is 13, $2,070 is 23, and the highway bridge at $1,800 is 2 tiles at $900.
The railway bridge of part 3 at $2,300 is 23 tiles at $100 in 1930, before the ordinance: a railway bridge costs what
a road bridge does. The $340 of part 10, 8:08 fits neither price *(perhaps misread from the frame; not settled)*.

**The refusals.** At part 11, 2:00 the game refuses, the player looks underground at 2:08, and the same bridge is
accepted at 2:16. That fits a pipe under the bank, which the test of the layers under the ground would stop.

**The banks.** Six of the game's cities have a terrain file of the same name (Berlin, Frankfurt, London, Madrid,
Moscow, Seoul), so the ground before and after can be compared. Lines 3 and 4 are at the average of line 3 before,
kept within 4, at 250 of 278 road and rail bridge ends and 24 of 28 power-line ends. Line 2 is where the smoothing
rule puts it at 244 of 250 and 24 of 24. The ends that do not fit are on rough ground, where the game seems to round
up rather than toward zero, and five power-line ends that stand 1 higher than the rule gives *(not gone into)*.

## What the tools do

- **The question.** A click that would build a bridge lays nothing yet. The box under the bar
  (`src/ui/question.js`, the one the tunnels use) asks the game's question with the price of the bridge alone, as
  the game does; the tooltip before the click shows the whole cost of the line. "Build the bridge" lays the line and
  "No bridge" lays nothing. With money switched off the question has no figure.
- **The price.** 100 a tile of water for a road, a railway and a power line; 1,000 a tile of length for a highway; 10
  % less with tire recycling (`NETWORK-ENDS-NOTES.md`). The ramps and the two tiles behind each are free where the
  line reaches them.
- **The banks** follow the game's rule (`planBridge` in `src/edit/bridges.js`). The ground round them is eased as
  the grading routine eases it, and the rest of the line is planned as any line (`LINE-SHAPING-NOTES.md`, last
  section).
- **The refusal** carries the game's words. It is given where a building, a pipe, a subway tube or a piece of another
  network stands on a tile beside a corner that has to move.

## Estimates and the port's own choices

- The game asks first and gives up afterwards. The tools show the refusal in the tooltip before the click and ask
  only where the bridge can be built.
- A line with several bridges gets one question with the total. The game bridges only the first water on a drag.
- A piece of the line's own network that runs another way than the bridge also blocks a bank in the port; the game
  lets its own plain pieces through whichever way they run.
- A bank stops short of the ground of another bridge on the same line, standing or planned in the same drag, so that
  a bridge can be taken down and laid again beside its neighbour.
- The rest of the line is fitted to the banks, not the banks to it: a bridge laid again on its own banks moves no
  ground.
- The highway bridge's four end pieces are charged as highway tiles. Its banks follow the game's highway routine
  (`LINE-SHAPING-NOTES.md`, last section).

## Not built

- Nothing of the question's rules. The tire-recycling ordinance's 10 % off prices, the two plain tiles behind each
  ramp, no bridge on a line of 3 points or fewer, and the bridge's question before the tunnel's in one drag are in
  `NETWORK-ENDS-NOTES.md`.

## How it is checked

- `checks/checkbridges.mjs` and `checks/checkcrossing.mjs` lay bridges and power-line crossings over every
  bundled city and terrain. Three of the game's own bridges (in Berlin, London and Seoul, each also in a scenario: 6
  of the 344 counted) are refused when taken down and laid again: in each the fourth corner line behind the ramp is
  not where the rule puts it and something stands beside it. Over the bare terrains every bridge the check tries can
  be laid.
- `tests/bridge.mjs`, `power-water.mjs` and `highway.mjs` click through the question in the browser.
