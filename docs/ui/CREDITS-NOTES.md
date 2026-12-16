# The credits, and the farm picture

The game's credits, opened from the main menu, and the farm picture seen in a longplay. The languages are in
[`LANGUAGES-NOTES.md`](LANGUAGES-NOTES.md), the cheat box in [`CHEATS-NOTES.md`](CHEATS-NOTES.md).

Code: `src/game/start/credits-layout.js` (the figures and the rows, no page in it), `src/game/start/opening.js`
(`showCredits`, `paintCredits`, `openingEscape`, the maker's sign), `src/game/input.js` (Esc).
Checks: `checks/checkextras.mjs` (section 1), `tests/game-extras.mjs` (section 1).

## The credits (code: `SC3U.exe` 0x4286d7 to 0x429c7d)

A click on the maker's sign at the foot of the main menu opens them. The shell clears the screen to black and draws:

| What | Figure | Where read |
| --- | --- | --- |
| The logo | MAIN.IXF picture `0x22729940`, 357 x 119, in the middle, 20 from the top | 0x4288ae, 0x429b95 |
| The column | 550 wide, in the middle; its top the logo's height and 40 more (159) | 0x4286c2, 0x428926 |
| The column's foot | 20 above the screen's foot; on a screen 600 or taller, no lower than 20 above the foot of the 600 in its middle | 0x428926 to 0x42896a |
| The fades | 72 pixels at the top and the foot, the alpha in the game's 32 steps (row x 256 / 576) | 0x428a2c to 0x428b55 |
| The pace | `SC3Tune.ini` [CreditsTunables] ScrollRateInPixelsPerMinute = 1500 (the code's own figure too: 0.025 a millisecond) | 0x428734 |
| A frame | at most 4 pixels; one worth less than a pixel waits; held back, the time starts again | 0x429437 to 0x42948d, 0x429ad0 |
| The words | SERIF17 (the shell's font 0x10), (255, 222, 144) over a shadow (20, 20, 20) 2 right and 2 down | 0x40f668, 0x428bba, 0x42966f |
| Where a row starts | 20 below the column's foot | 0x428720 |
| The end | once the last row is 50 past the column's top, back to the menu | 0x4295b3 to 0x4295e2 |

### The rows (code, and `SC3StringsCredits`)

The table (type `0x830cdf29`, `Default.ini` [DBSegments]) holds 378 texts. Numbers 1 to `0xbc` are headings; the
names that go with heading n are text n + `0xc7`, one name a line (0x428c95, 0x428dac). The first character of each
line says how it is laid out (0x428d6e, 0x429689):

| Character | Layout |
| --- | --- |
| 1 | a title in the middle of the column (the songs' names) |
| 2 | on the left, alone |
| 3 | on the right (a name) |
| 4 | on the left, with the next line on the right of the same row (a heading and its first name) |
| 5 | not shown: a heading that begins with it is left out with its names |

A heading without one is a 4, a name without one a 3. The game's table makes 280 rows.

### Estimates

- **What ends them.** A click or Esc leads back to the menu (the game's input handler for the screen was not
  followed). Both are what a player would try.
- **The line's height** is the font's own line (29 at scale 1); the code's spacing was not read apart from it.
- **The fades** are drawn as a smooth gradient over the 72 pixels, not in the game's 32 steps.
- **Sound.** The menu's loop plays on. The shell posts messages `0x416` and `0x417` as the credits open and close;
  what takes them was not found (they may be the music's).

## The farm picture (code: `SC3U.exe`)

A picture of a farm shows while the game starts in Longplay #1 (part 24, 10:52). It is not one of the game's
pictures. `SC3U.exe` reads three registry values, `SPLASHBMP`, `WINSC3BMP` and
`MAINMENUBMP` (their names at 0x4d30e0, 0x4d30e4, 0x4d30dc), and where one names a BMP file it shows that in place
of its own title picture (`0x22721000`, 0x43e4b8) or the menu's backdrop (`0x22729921`). The farm is such a file on
the player's copy in the film. The GOG copy has no such values or files (its install script writes only
`InstalledPath`, `Language` and `ScenarioCreator`), so the built-in pictures apply and nothing more is built. A copy
that had one would need the page told where the file is, since a page cannot read the registry.
