# Zone colours

The colour each kind of zone is drawn in on the ground. Seven shades are measured off recordings of the game; the
other five are the game's own file at the screen's 92%.

## From the game's files

`Apps/Res/Dirt/PALETTE/PALBASIC.BMP` is one pixel wide and 53 high. Rows 21 to 32 are the zone colours, in this
order: industrial dense, medium, light; residential dense, medium, light; commercial dense, medium, light; airport;
seaport; landfill.

## From the video and the recordings

The three light shades and landfill are measured off recorded play (the beginner's guide and a screenshot agree to a
unit); medium residential, dense industrial and seaport off Longplay #1 part 5 at 1:47, 3:51 and 11:13, where the
price tag under the pointer names the density ($20 and $50 a tile). A denser zone is not a darker one: it is a
stronger colour, with less blue in the greens and yellows (dense industry is orange). The seven measured shades are
92% of the file's, to 7 units in 255 on average. Why the screen is 8% darker than the file is not known.

## What the port draws

The measured seven are kept as measured. The five never caught on a recording are the file's colours at 92%:

| Zone | Colour (zoom 3 of 5) |
|---|---|
| dense residential | 43, 102, 15 |
| medium commercial | 79, 87, 153 |
| dense commercial | 62, 64, 163 |
| medium industrial | 181, 143, 36 |
| airport | 104, 176, 186 (a pale blue-green) |

The game draws everything on the ground a little lighter at each step out and darker at each step in; the steps by
zoom are measured from 3 to 4 and 3 to 2 and the ends continue the trend (`ZONE_SHIFT`). The clean industry and farm
zones beyond the game have colours of the port's own ([`EXTENSIONS-NOTES.md`](EXTENSIONS-NOTES.md)). The data maps'
View City Layers colour zones by the game's own palettes ([`../ui/DATA-MAPS-NOTES.md`](../ui/DATA-MAPS-NOTES.md)).

In the code: `ZONE_RGB` and `ZONE_SHIFT` in `src/render/look.js`.
