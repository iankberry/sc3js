# The advisers' Discuss window and their pages of help

The round question marks on the Ordinances window's adviser bars open that adviser's **Discuss** window, on their
ordinance briefings. From there the player can switch to the adviser's topics of news or their briefings, and open any
row as a page in the adviser's window.

Code: `src/game/advisers/discuss-layout.js` (pure measures and lists), `src/game/advisers/discuss-window.js` (the
window), `src/game/advisers/adviser-window.js` (the pages), `src/sim/city-hall/ordinances.js` (`ORDINANCE_BRIEFING`,
`briefLaw`, `ordinanceBriefings`). Kit: the back arrow (`PIECES.back`, `GameWindow({ back })`) and a font for `ListBox`.
Check `checks/checkdiscuss.mjs`, browser test `tests/game-discuss.mjs`.

No recording shows this window or these pages. Everything below is read from the game's code (`SIMUI.DLL`,
`SIMADV.DLL`), its tables and its city files, and from the manual (pages 60 and 61: "the selection box News Topics /
Briefings / Ordinances"; "double-click a message to open it"; the message window's left arrow "returns to the
previous screen"). What is the port's own is marked **estimate**.

## The question mark

- The bar's button (`SIMUI` 0x1000114e builds it, id `0x1234567a`, SYS picture `0x82d6f678`) is handled at
  0x10001761. It plays sound (1, 0xc), the button click, and posts `0x724a82d1` with the adviser's number and 3.
- `SIMUI`'s dispatcher (0x100032ea) sends `0x724a82d1` to 0x1000351e: the Discuss window, on list 3 (ordinances).
- Before it, 0x100037f0 shuts the Meet window (`0x62be5dd2`), the Discuss window (`0x62be5df0`), the message window
  (`0x62be5000`) and the petitioner's window (`0x62be5f00`). So only one of these is up at a time. The Ordinances
  window stays. The port does the same (`shutAdvisers` in `game/advisers/meet-window.js`; the petitioner's note goes
  with its window).

## The Discuss window (builder 0x10005602)

- 384 x 354, the size of the adviser's window, no strip down the left.
- **Title**: the adviser's long name from `SC3StringsSim` `0x51`–`0x57`, the same as the Ordinances window's bars. For
  the HEA adviser this is "Health, Education and Aura Advisor", where the topic window says "HEA Advisor".
- **"Discuss:"** (`SC3StringsWindow` `0x75`, MAIN9) at (7, 44).
- **The drop-down** (plate `0x62be5df6`, combo `0x62be5df7`) runs from 3 right of those words to 256, from 43 to 60.
  Its rows are News Topics `0x258`, Briefings `0x1bf`, Ordinances `0x76`. The row chosen is the list number less one.
  Changing it fills the list again. The port's is the kit's drop-down, 17 tall; its words are the kit's SYSTEM9
  (**estimate**: the builder's font for the combo was not read).
- **The list** (`0x62be5df5`, font `0xf` = MAIN9) runs from (7, 67) to (255, 346). It is filled by 0x10006300 from the
  adviser's three lists. A double click opens a row. The list has the advisers' look, which the Meet window's list
  shares (the same class `0x28100bb`, the same flags): paper, a row every 14, a small arrow 4 in and the words 15 in,
  measured on the Meet window on film (`MEET-NOTES.md`). No row is chosen on opening (**estimate**). A double click on
  the list plays 146 (SIMUI 0x100052fc; `../sound/WINDOW-SOUNDS-NOTES.md`).
- **The face** on the plate from (261, 180) to (380, 346), at y 187, centred. The name is under it. The port uses the
  adviser window's plate, face and name places, which were measured on film. The top right is empty.
- **The face's mood**: the average of the moods of the adviser's topics not yet read, rounded down; the plain face (3)
  when there are none (`SIMADV` 0x100018a5, the adviser's getter at +0x50). The face moves as the adviser window's does.
- **Back arrow**: none when opened from a question mark. The window has one (flag `0x20`) only when opened from the
  Meet window (a face there); it opens the Meet window again. A page opened from such a window keeps it: its own
  arrow comes back to the Discuss window, which still has its arrow to Meet.
- **Where it opens**: the game uses its preferences, and (8, 8) when it has none. The port opens it in the middle of
  the screen, then where the player left it (`settings.discussAt`). When it replaces a page, it takes the page's place
  (**estimate**).

## The three lists (`SIMADV`)

Every adviser (constructor 0x1001cf28) keeps three lists: +0x80 topics of news, +0x84 briefings, +0x88 ordinance
briefings. A row is a record whose byte +0x13 is "read". The lists show only records not yet read, in list order.

- **News Topics**: the topics the advisers file (`sim/advisers/advisers.js`, `ADVISER-TOPICS-NOTES.md`). The row's words
  are the topic's heading (`Sc3StringsAdvisorHeading`). Opening one is reading it, as a click on its headline on the
  ticker is (0x10001ceb, 0x10001817; `readTopic`).
- **Briefings**: each adviser adds the same pages as the city starts (0x1001d95a from each adviser's start):

| Adviser | Pages |
| --- | --- |
| Financial | `0xbb8`–`0xbc0` |
| City Planner | `0x3e9`–`0x3ed`, then the starter town's page in a starter town |
| HEA | `0xfa0`–`0xfa5` |
| Environment | `0x7d0`–`0x7d7` |
| Public Safety | `0x1388`–`0x1391` |
| Transportation | `0x1770`, `0x1772`, `0x1773`, `0x1774`, `0x177a` |
| Utilities | `0x1b59`–`0x1b64` |

- **The starter town's page** (0x100093c2): when the file's kind is 5, the planner adds the page for its town number,
  1 to 10. The town number is the first word of the file's entry `0x835ad1d1` (Capitol City 1, Riverfront 2,
  Checkerboard City 3, Tower Town 4, Suburbia 5, Rowville 6, Centerville 7, Clocktower Center 8, Railroad Town 9,
  Transitville 10; 0 in every city and terrain). The pages are `0x2715`, `0x2719`, `0x2716`, `0x2713`, `0x2718`,
  `0x2714`, `0x2712`, `0x2717`, `0x2711`, `0x271a` in that order. The check reads all ten files and finds each page's
  title names its own town.
- **Ordinances**: when an ordinance comes on offer, `SIMMISC` sends `0xa2d1c5b9`. As a city starts it sends it for
  every ordinance on offer, in the order of their numbers (it keeps them in a map by number). Each adviser's handler
  adds the page for the ordinances it files (0x1001d881):

| Adviser | Ordinance pages |
| --- | --- |
| Financial | gambling `0x1f` |
| City Planner | quake 1, shelters 2, tourists 3, corps 4, clean industry 5, electronics 6, aerospace 7, job fair 8, biotech 9, cable 10, market 29, polluter fee 32 |
| HEA | clinics 40, sports 41, nuclear free 42, reading 43, smoking 44, CPR 45 |
| Environment | waste tax 11, smog 20, clean air 21, leaves 22, presort 23, lawns 24, gas 25, compost 26, paper 27, tires 28 |
| Public Safety | guards 50, watch 51, detectors 52, curfew 53 |
| Transportation | alternate days 60, carpool 61, parking 62, shuttle 63, subsidy 64 |
| Utilities | stairs 70, save water 71, save power 72, meters 73 |

  Every one agrees with the adviser `Ordinances.ini` files the ordinance under. The check confirms it.
- **Briefings are never "read"**: the "mark read" routine (0x10001817) only marks records with byte +0x11, +0x14 or
  +0x15 set, and a briefing's are 0. So briefings stay in their lists.
- **None of this is saved**: the adviser record in a city file (`city/adviser-lists.js`) holds only topics of news. The
  briefings come back as the city starts.
- The page titles (`SC3StringsAdvisorHelpTitles`) and words (`SC3StringsAdvisorHelp`) cover exactly the 107 pages above,
  no more.

## A page (the message window, builder 0x10008d40)

This is the window the ticker opens (`adviser-window.js`, `ADVISER-TICKER-NOTES.md`). Rows of the three lists open it
as kind 1, 2 or 3 (`SIMUI` `0x724a82d2`, `d4`, `d5` → 0x10003595, 0x10003624, 0x100036b3).

- **Title**: kind 1 is the adviser's title. Kind 2 is "… Briefings" (`SC3StringsWindow` `0x2c3` Financial, `0x2c4`
  Transportation, `0x2c5` Planner, `0x2c6` Environment, `0x2c7` Safety, `0x2c8` HEA, `0x2c9` Utilities). Kind 3 is
  "… Ordinances" (`0x2bc`–`0x2c2` in the same order).
- **Words**: kinds 2 and 3 show the page's title as the heading and its words as the message, with the city's names
  filled in. The words box is `0x62be500a` from (7, 39) to (255, 346).
- **Scrolling**: some pages run to 80 lines. The port's scrolls a line at a time, with the scroll bar inside the
  paper's right side (240 to 255) and lines cut 16 narrower. The petitioner's words, the same kind of box, scroll this
  way on film. The heading scrolls with the words (**estimate**). This applies to every page of help, including the
  Budget's question marks.
- **No picture box**: the box for the topic's picture (`0x62be500b`) is made only for kind 1 and only when the topic
  has a picture. Kinds 2 and 3 have the plain face (mood 3); a topic without a picture has no box (`game-advisers`,
  section 4).
- **Kind 3** adds, when the window lacks flag `0x1000`:
  - the blue plate `0x62be5007` at (269, 76), 100 x 66, in the plate colours `0x62e56a2c` and `0x62e56a2d`;
  - "Review Ordinances" (`0x1c1`, MAIN9) in a 100-wide box at 80. It takes two lines, each centred;
  - the button `0x62be5009`, Gonzo `42DEC7D2` #9 (the Budget's ordinances book), centred, with its bottom at 138. It
    plays the click and posts `0x724a82d7`, which opens the Ordinances window or brings it to the front. The page
    stays up.
  - The line spacing and the words' exact place on the plate are **estimates** to a pixel.
- **The back arrow**: id `0x42b7c355`, sound `0x11` (event 17, which AUDIO.DLL plays as the small click 146;
  `../sound/WINDOW-SOUNDS-NOTES.md`). It is set when the page was opened
  from the Discuss window (bit 31 of the posted number, flag `0x20`). It posts `0x724a82d1` again with the same list,
  so the Discuss window opens on the list the page came from.
- **Title-bar buttons** line up from the right end of the title plate, each against the one before (0x1002c38d). The
  back arrow is SYS `0x651ad701`, four frames of 24 x 25, the same art as row 1 of the frame picture `0x62b19ce9`. The
  page's X (`0x453ba1f4`, 23 x 23) is the 24 x 25 close art cut from (1, 0), so the arrow is cut the same way and drawn
  at (w − 55, 7), against the X.
- **Where it opens**: from the Discuss window, in its place. From the ticker, as `ADVISER-TICKER-NOTES.md` says.

## Not built

- **The Budget's question marks** open the financial adviser's help pages with the plain title (`adviserHelp`).
  `0xbbc`–`0xbbe` are in the financial adviser's briefings, so the game may show them as a "Financial Briefings" page.
  That path (`0x724a82de`, the getter at +0x20) was not followed.
