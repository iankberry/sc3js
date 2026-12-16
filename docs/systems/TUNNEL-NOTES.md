# Road and rail tunnels

The Road and Rail tools offer a tunnel where the game does, ask the game's question, and bore it as the game does.
This is the game's rule as its code has it, what the saved cities show, what the tools do, and which parts are
estimates. Highway tunnels are in [HIGHWAY-NOTES.md](HIGHWAY-NOTES.md); how the rest of a line is shaped over a
hill is in [LINE-SHAPING-NOTES.md](LINE-SHAPING-NOTES.md).

## What the game does (from its code)

The rule is one routine in `SIMNTWRK.DLL` at `0x1001c102` (the network's virtual slot `0x13c`; the highway's own
version is at `0x1001ca1a`). The drag routine (`0x10014a23`) calls it at `0x10014fa3` with the first, the last and
the second-last point of the line being drawn, for roads (kind 1) and rail (kind 2).

1. **Where a tunnel is offered.** The line's last step must be one tile straight along x or y. On the line's last
   tile, the two corners ahead minus the two corners behind, added together, must come to 4 or more: the ground
   rises by 2 or more across the tile the line stops on.
2. **Where it comes out.** Let `lo` be the lowest corner of that last tile. From two tiles further on, the first
   tile that has a corner lower than `lo + 4` is the far mouth. It is `count` tiles from the near mouth. With
   `count` under 3 there is no tunnel, and none if the map's edge comes first.
3. **The price.** Entry 16006 of the price list ("Tunnels", 1,000 in `SC3BudgetLayer.ini`) times `count - 1`, the
   number of tiles between the two mouths. Road and rail cost the same. With too little money nothing is offered.
4. **The question.** String `0x253`: "Do you want to construct a tunnel for %s?" On "no" the line is laid over the
   hill if it can be.
5. **The ground.** The near mouth's tile is set to `lo` at the edge the line comes in by and `lo + 4` at the edge
   toward the hill; the far mouth's tile the same the other way round; the tile beyond the far mouth is levelled at
   `lo` and gets one tile of ordinary road or rail. The routine that sets a corner (`0x10009613`) refuses where the
   four tiles round it hold anything but trees or the line's own network, with string `0x284`: "Tunnel construction
   was discontinued due to possible damage to above ground structures." Nothing between the mouths is touched.
   No planner runs here, so nothing is eased round a mouth. The rest of the line (the tiles before the near mouth
   and the one beyond the far mouth) is planned and eased as any line (`LINE-SHAPING-NOTES.md`, "Lines with a
   bridge or a tunnel").
6. **The pieces.** From the tables at `0x10031fd8` (road) and `0x10031fe8` (rail), by the way the line runs: road
   `0x40` along x and `0x3f` along y, rail `0x4668` along x and `0x4663` along y. The piece is turned 2 when the
   hill lies toward higher x or y and 0 otherwise, and sits at height `lo`.
7. **The record.** The upper half of a mouth's saved record is `0x3000 | (count << 3) | (way << 1) | 1`, where
   `way` is the way into the hill (0 = lower x, 1 = lower y, 2 = higher x, 3 = higher y). So each mouth says how
   far off the other one is.

## What the saved cities show

There are 36 road and rail tunnel mouths in the bundled cities (32 road, 4 rail; in Mount Herrang, A Better
Betterfeld, Seoul and its scenario, Top of the World and the Tutorial on Transportation). All 36 fit the rule: each
stands on a tile that rises by exactly 4 toward the hill, its record gives the distance to a mouth that faces it,
and it joins a line on its open side only. The mouths are 5 to 23 tiles apart. Roads, buildings, pipes and even
water lie over the tunnels.

Seoul has a terrain file of the same name, so the rule can be replayed on the ground as it was before the city.
Of its six mouths one replays exactly: the road that ends at 82,91 gets its far mouth 18 tiles on, where the city
has it. The other five do not (17 against 18, 18 against 23, and no offer for three). The likeliest reason is that
the ground there had been changed before the tunnels were bored *(a guess; the files cannot show it)*.

The manual says a tunnel needs "at least six tiles". The code's least is 3 from mouth to mouth, which leaves two
tiles under ground. The tools follow the code.

## What the tools do

`src/edit/tunnels.js` holds it (`tunnelOffer`, `planTunnel`, `layTunnel`, `tunnelAt`, `wholeTunnels`), with the
piece numbers and the price entry in `src/edit/tables.js`.

- **The offer.** Draw a road or rail line and stop it on the foot of a steep hill. As in the game only the line's
  last step counts, so a diagonal line that ends in a straight step is offered one too, and a line that also
  crosses water is asked the bridge question first, then the tunnel's (`NETWORK-ENDS-NOTES.md`). If the game's rule
  gives a tunnel, the preview shows both mouths and the tile beyond, and the tooltip reads "the engineers offer a
  tunnel under N tiles" with the price of the line and the tunnel together.
- **The question.** The click lays nothing yet. A box under the bar asks: "The engineers can bore a tunnel under N
  tiles here. Do you want to construct a tunnel for $X?" with "Build the tunnel" and "No tunnel". "No tunnel" lays
  the line as it would be laid with no tunnel (over the hill on reshaped ground, or not at all if it is too steep).
  *(In the game this is a window that has to be answered. Here the map stays free, and the question is dropped if
  another city is opened.)*
- **What is built.** The ground at both mouths and beyond the far one is shaped as in step 5, the game's mouth
  pieces are laid with the game's record, and one tile of the line is laid beyond the far mouth. The price is the
  game's $1,000 for each tile between the mouths, plus the line's own $10 a tile (the mouths are free).
- **Using it.** A mouth joins a line on its open side only. Trips take the tunnel both ways (`sim/transport/traffic.js`
  reads the other mouth from `tunnelAt`), so traffic, buses and trains run through it as through the game's own.
- **The bulldozer** on either mouth takes both, as a bridge goes whole. Undo puts the ground, the pieces and the
  money back.
- **Saved cities.** A tunnel bored here is saved with the same records the game writes.

It is refused, with the reason in the tooltip and the line then planned as a line with no tunnel:

- where the ground to be shaped has a building, a pipe or anything but this line's own plain pieces on the tiles
  round it ("shaping its mouth would disturb what is built there"; *a reading of the game's corner check, which
  lets trees and the line's own network pass*);
- where a mouth would lie under water, or shaping would sink dry land to the water *(the port's choice)*;
- where a mouth would fall on a line of the same kind that runs on up the hill, which it would cut in two, or on a
  junction *(the port's choice)*;
- where there is no tile beyond the far mouth *(the port's choice; the game refuses a tunnel that reaches the map's
  edge)*;
- where there is not enough money, as in the game.

## Cars at a mouth

- The roadway of a mouth runs into the hill at the level the piece is stored at, not over the ground, which rises
  by 4 over the arch, so cars and trains keep that level on the tile (`Motion.heightAt`, `motion/motion.js`).
- A car goes out of sight as it comes to the arch and is unseen beyond it (`Motion.shown`). *(The arch is taken to
  stand 0.3 of a tile in from the open edge, read off the picture.)*
- Cars still under the hill are in nobody's way: none stands at the head of the lane it will come out by, and none
  queues behind them.

`checkmotion` has a section for it: two minutes in Mount Herrang, every car on a mouth at the tunnel's level, nothing
listed for drawing under an arch, cars in and out at all four mouths, none standing at a mouth once it is out.

## Checked

- `node checks/checktunnels.mjs`: the 36 mouths against the rule; the Seoul replay; then lines of three tiles
  drawn up to every tile of all 59 files each way with both tools. The game's rule offers 95,875 tunnels for each
  tool; most refused offers have a mouth under water (the rule is tried on the sea bed too), and the others cost more
  than the city has, have a line before the mouth that is too steep, would disturb something built or have no room
  beyond the far mouth. For every one planned: the price is $1,000 a tile and the line's own, and the ground moves
  only where the line's planner and easing move it and never under anything built (`eased.mjs`). Some two thousand
  road and two thousand rail tunnels are laid: both mouths on ground that rises by 4, the line joining each, a trip
  through both ways. One in each file is saved and read back, bulldozed from one mouth, and all are undone to the
  bytes the city started with. The longest runs under 94 tiles.
- `node tests/tunnel.mjs`: in the browser at Retina scale, a road drawn to the foot of a hill in
  Farmsville: the tooltip, the question and its price, "No tunnel", "Build the tunnel" (five pieces, $4,030), the
  ground at the mouths, trips both ways, the picture against a redraw from nothing in two rotations, undo, the same
  with the Rail tool, and the bulldozer on one mouth.

## Open questions

- **The damage check** is the reading above. The game may let more pass (the saved cities have buildings over
  tunnels, but none beside a mouth that was built after it for certain).
- **Cars with no trip through the tunnel** stop at a mouth and go, as at any road's end here. What the game's street
  does with them is not known.
