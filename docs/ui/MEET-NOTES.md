# The Meet window, and the rest of the toolbar and keys

The Meet window and the globe button on the demand meter's panel, as read from the game. The game's keys, Hide
Toolbars and the right button's scrolling are in [`FRAME-NOTES.md`](FRAME-NOTES.md), "The keys" and "The right
button".

Code: `src/game/advisers/meet-layout.js` (measures), `src/game/advisers/meet-window.js` (the window, `shutAdvisers`,
`refreshMeet`), the arrows back in `discuss-window.js` and `petition-window.js`, the list's look in
`gameui/controls.js` (`ListBox.topics`), the globe in `game/frame/info-bar.js`. Checks: `checks/checkmeet.mjs`,
`tests/game-meet.mjs`, `tests/game-keys.mjs`.

## How it opens (code)

- The toolbar's root button 6 has no menu and sends `0x724a82d0`; so does key 19 (Ctrl + A, `SIMSPR` 0x10049bb7).
  `SIMUI`'s dispatcher (0x100032ea) sends it to 0x100034d4, which builds the window at 0x10004405.
- Before it, 0x100037f0 shuts the Meet, Discuss, adviser's and petitioner's windows (`0x62be5dd2`, `0x62be5df0`,
  `0x62be5000`, `0x62be5f00`): one of them at a time. Ours: `shutAdvisers` in every one of the four, the petitioner's
  note going with its window. Each keeps its place as its X would keep it.
- After any answer to a petitioner the game opens it (0x10007dcc, 0x10007eb4, 0x10007cd3): after the petitioner's
  note where one comes, at once otherwise (`PETITIONS-NOTES.md`).
- It does not hold the clock (as the other advisers' windows).

## What is in it (code, measured on film)

The builder lays everything; the places were checked against Longplay #1, part 1, 5:55, where the window stands
whole at 1920 x 1080.

| What | Where | From |
| --- | --- | --- |
| The window | 52 an adviser and 19 wide (383 for seven), 354 tall (`0x162`), no strip down the left | the builder; film 383 |
| Title | "Meet", `SC3StringsWindow` `0x62` | the builder |
| A blue band | from 130 (`0x82`, the builder's divider), 7 tall, 4 in from each side, joined to the frame as the title plate | the builder, film |
| "Advisors:" and "Petitioner Issues:" | `0x64` and `0x63`, MAIN9, capitals at (19, 43) and (19, 149) | film |
| The faces | 45 x 56 buttons at y 60, 52 apart from x 19, with the sunken line of the advisers' faces | the builder, film |
| The list | from (19, 164) to 5 short of the right edge, down to 348 | the builder, film |

- **The order of the faces**: the builder lays the simulation's list of advisers from the right (the first at
  7 × 52 − 33), so the window reads finance, health, planner, environment, public safety, transportation,
  utilities: as on film and in the manual's picture (p. 60).
- **The small faces**: `Advisors.ixf` `0x1000000 + (face << 8) + mood`, the face number the adviser's window uses
  (`SIMUI` 0x10004b87 called with 1), moods 1 to 5 (`checkmeet`). The mood is the Discuss window's: the average of
  the moods of the adviser's topics not yet read, rounded down, the plain face (3) where none (`SIMADV` 0x100018a5).
  The small faces do not move.
- **A face** opens that adviser's Discuss window on News Topics with the flag that gives it the left arrow (the
  builder's buttons post `0x724a82d1`); the arrow (`0x42b7c355`) posts `0x724a82d0` again.
- **The list** is the petitioners waiting, by their petition's heading, in the order they came. Its class
  (`0x28100bb`) and flags are the Discuss window's list's (0x1000490c and 0x10005acc), so both have the look
  measured here: paper, a row every 14, a small arrow pointing right 4 in (5 wide, 9 tall) and the words 15 in, both
  3 below the row's top. A second click on the same row (`0x28100bf`, sent by `SC3U` 0x434421 only for a second
  click on the same row) opens the petitioner's window, with the left arrow back to Meet.
- After each day the page brings the list and the moods up to date where the window is up (`refreshMeet`), keeping
  the row chosen and the scroll.

## The globe button (code)

The globe at the top of the demand meter's panel looks like a news button, by its picture's place and
`SC3StringsGUI` `0x14` "News", but the game makes it **Visit SimCity Exchange**: button `0x7d1` with picture
`0x52fb06f0` and tip `SEStringsUI` `0x190` (`SIMUI` 0x10064fd9 to 0x10065093). A click (0x10065387) shows a message
titled `0x190` with `0x1f9` (SimCity will now open your web browser...); on OK (`0x5301814a`) it asks again only
where the computer seems not to be on the internet (`0x1fa`) or has no browser (`0x1fb`), then opens
`http://www.simcity.com/%LANGUAGE%/exchange/` (`SC3U` 0x414068), or says `0x1fc` if the browser does not start.

The site is long gone. The page shows the game's message and then opens the game's address in a new tab
(`game/frame/info-bar.js`, `EXCHANGE_ADDRESS`).

## Estimates

- **Where it first opens**: the game keeps its place in its preferences and opens at (8, 8) with none; ours opens
  in the middle of the screen the first time, then where it was left (`settings.meetAt`), as the adviser's,
  petitioner's and Discuss windows do (a choice of the port's; `settings.discussAt` for Discuss).
- **The small arrow's shape**: a plain triangle in the row's colour, as far as film shows at that size.
- **The message's buttons**: OK and Cancel (`SC3StringsMessage` `0x19` and 7); the builder's style for that box was
  not traced.
- **The address's language**: `english` put in for `%LANGUAGE%`; the spelling the game uses was not read.
- **A petitioner's headline once a month** while they wait stays (`PETITIONS-NOTES.md`).
- **The root button keeps the toolbar's menu as it is** when Meet is clicked; what the game's toolbar does with an
  open menu then was not read.

## Not built

- The window sounds the game plays as it opens and shuts (events 11 to 50), as for every window.
