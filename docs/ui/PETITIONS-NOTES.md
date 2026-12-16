# The petitioners on the game page

The people who come to petition the mayor: who comes and when, the window they come in, and what each answer does.
In the game a reward is unlocked only after its petitioner comes and the mayor says yes
([REWARDS-NOTES.md](../systems/REWARDS-NOTES.md)), so the petitioner window is also the way to the rewards.

Each fact below is marked by where it comes from: **the code** (SIMUI.DLL, SIMADV.DLL, read with capstone),
**the film** (Longplay #1 at 1920 x 1080, nothing scaled), **the files** (the text tables,
PetitionerExtraInfo.INI, SC3TickerData.INI), or **estimate**.

## How it is put together

- `src/game/advisers/petition-layout.js`: the measures, the text tables by part, the headline groups,
  PetitionerExtraInfo.INI read, the title cut with "...", the words' lines and the names put in.
  It is pure, so the Node check reads it.
- `src/game/advisers/petition-window.js`: the window, the note laid over it (the adviser's Impact
  Analysis and the petitioner's answer), `petitionNews()` (follows `sim.petitions` each day) and
  `wirePetitions()` (the note holds the clock).
- `game/news/ticker.js` reads the petition headline tables and calls a headline's `click.open(desk)`.
  `game/main.js` calls `petitionNews` after each day.
- `src/sim/advisers/petitioners.js` (the queue, the rules, the answers), each adviser's look in
  `src/sim/advisers/advisers.js` and `adviser-looks.js` (what its petitioners read, kept in `petitionNotes`),
  `src/sim/city-hall/neighbors.js` (a deal that ended says why), `src/city/petition-queue.js` (the queue in the
  city file).
- The kit: `pieces.js` has `bulb`, the round button; `GameWindow` has `plates` (more blue
  plates joined to the frame's) and `fixed` (a window that is not dragged).
- `gameui/art.js` reads the 21 petitioner tables, and the page's kept copy of the game's files holds them
  (`COPY_HOLDS`).
- Checks: `checks/checkpetitions.mjs` (the window) and `checks/checkpetitioners.mjs` (the rules). Browser
  test: `tests/game-petitions.mjs`, at device scale 2 with pointer positions between pixels (sections 9 to 11
  for the rules).

## What the game does

**The words (the files).** Each petition has a number. Its texts are in
`Sc3StringsPetitioner{Heading,Name,Message,Button1,Button2,Reaction1,Reaction2,Advice,Ticker,TickerX,TickerY}.IXF`,
by that number. Numbers 300 and up (the Haunted House, the Skating Rink) are in the
`Sc3HolidaysStringsPetitioner*` tables. The seven rewards the City Planner gives without asking
have no Button1 or Button2 text.

**Who comes (the files).** PetitionerExtraInfo.INI and its Holidays twin hold
`petition=face,adviser`. The face is picture `0xff00 + face` of `52DB60A0_Advisors.ixf` (92 by 115,
one frame). The adviser numbers are 1 utilities, 2 finance, 3 planner, 4 environment, 5 safety,
6 transportation and 7 health; 0 means none. For example, the Stadium (148) is face 6 with the
health adviser.

**The headlines (the files).** There are three groups in SC3TickerData.INI:
- `0x026dd322` when the petitioner comes: green, underlined, priority 4 (3 for the Military Base,
  the University and the Spaceport), shown twice. A click on it opens the window.
- `0xe27ebf4d` after a yes and `0xe27ebf70` after a no: orange, priority 3, not clickable.
- The Holidays twins are `0x649b17db`, `0x549b17df` and `0x049b17e2`. The Haunted House's headline
  is red, priority 2.

**The window (the code, SIMUI 0x1000690a; the film, at (1011, 456)).**
- It is 384 by 354, the same size as the adviser's window.
- The title is the heading, cut with "..." before the X (on film, "Teens Call For Haunted House
  For Hallow...").
- The name is in MAIN9, its capitals at 44 and its ink at 21.
- The face is at (19, 58) in a sunken line: #848bc8 along the top and left, #f8f6ff along the bottom
  and right.
- The words' paper runs from 121 to 378. It is 202 tall when the petition asks and 291 when it does
  not. The words are black MAIN9, 12 in, with capitals 7 below the top and a line every 14, so 13
  lines show. Longer words scroll, with the bar at 364 (the Defense Contractor's, on film).
- The words are cut to lines 26 narrower than their paper (232 in the window, 178 in a note). All
  three texts on film break exactly there; a width of 24 narrower fits a word too many.
- Three more blue plates join the frame's: the "Take Action:" tab (4, 262, 117 by 26), the
  buttons' column (4, 287, 47 by 63) and the Impact Analysis box (272, 293, 107 by 56). The tab and
  the column join with no line between them (the tab's bottom line starts at 50), so the column is
  drawn from 262.
- "Take Action:" (SC3StringsWindow 0x78) is at (21, 271 capitals), in #21348c.
- The round buttons are `42DEC7D2` #2, 26 by 25, at (19, 290) and (19, 318). Their words (Button1,
  Button2) are at 58, with capitals 5 below each button's top. A pressed button's ring goes light
  grey.
- "Impact Analysis:" (0x79) is in two lines in the box at (276, 297, 61 by 48), the ink starting
  at 278. The bubble button is at (337, 317).
- A petition that asks nothing has one block (4, 310, 47 by 40), one button at (19, 318) and
  "Dismiss Petitioner" (0x2de) in two lines in the box at 56, the ink starting at 58.

**The notes (the film).** The bubble lays a note of 337 by 254 at (23, 50) over the window:
- a blue border 11 wide, a light line round its inside at 11 and 325 across, 11 and 242 down, and
  the clouds inside that;
- the adviser's full title at (19, 23 capitals), from SC3StringsSim 0x51 to 0x57 ("Health,
  Education and Aura Advisor" on film; the adviser's own window uses SC3StringsWindow's short
  "HEA Advisor");
- the Advice words on a 204 by 199 paper on the left;
- the adviser's face on the right, with a blue square and the tick under it.

Accept or Reject shows the same note the other way round: the petitioner's face on the left and
Reaction1 or Reaction2 on the right. Its tick puts the note and the window away.

**The clock (the film).** The date runs on while the window is up. It stops while a note is up.

**Sounds (the code, SIMUI 0x10007c7a).** Its four buttons 12, the left arrow 146, the X 56
(`../sound/WINDOW-SOUNDS-NOTES.md`).

## Estimates

- **The petitioners' faces.** The face is drawn as picture `0xff00 + n`, n from
  PetitionerExtraInfo.INI. The film does not agree for the two it shows: the Haunted House (n 4)
  has the teen in the green hat (`0xff12`) on film, and the Statue (n 2) a woman in pink. Where
  the game turns n into a picture was not found (SIMUI asks the petitioner object for the picture;
  SIMADV's side was not followed). The Stadium's n 6 is the bowler, which fits its "Bowlers
  League".

- **The note's heading after an answer** is the petitioner's name. The film's answer note was not
  read closely enough to be sure.
- **The note's border** is drawn as a plain blue ring with a lighter line inside. Its exact edge
  lines were not measured.
- **Where the window opens** (the code): the builder opens it where the player last left it,
  kept in the game's preferences (`0x1000696b` reads it; the close at `0x10007b92` keeps it), and at
  (8, 8) while nothing is kept. The film's (1011, 456) is where that player had left it. The page
  keeps the place in `settings.petitionAt` whichever way the window goes (X, an answer, a petitioner
  sent away); with nothing kept it opens in the middle of the screen, since the page's gear would cover it
  at (8, 8) (a choice of the port's). The game keeps one flag for all its kept places (byte 0 of the record),
  so a window it has never kept may open at its own blank place once another was kept: not copied.
- **A headline a month.** The game keeps waiting petitioners in its Meet window (`MEET-NOTES.md`).
  Whether it puts their headline up again was not read; here a petitioner still waiting after 30
  days gets their green headline again.
- **Several at once.** Every petitioner who comes gets a headline. Whether the game shows them one
  at a time was not read.
- **Money in a deal's words** (%X%) is written as the game page writes money elsewhere, for
  example "$400" (the "$" is MAIN9's simoleon).
- **No mayor's name**: "Mayor %YOURNAME%" becomes "Mayor".

## The Meet window

- **After an answer** the game opens the Meet window (`SIMUI` 0x10007dcc, 0x10007eb4 and 0x10007cd3 post
  `0x724a82d0`): after the petitioner's note where there is one, at once for a gift dismissed or an answer the
  simulation refused.
- **From the Meet window** the petitioner's window gets the left arrow beside the X (the flag passed on at
  0x10003742; the arrow `0x42b7c355` posts `0x724a82d0`). The title gives the arrow's 24 pixels of its room.
- **One at a time**: opening the petitioner's window shuts the Meet, Discuss and adviser's windows (0x100037f0), and
  they shut it, with its note.

## Who comes and what an answer does

Everything here is read from `SIMADV.DLL` with capstone unless marked as an estimate.

### The queue

- **The manager** keeps one queue (manager +0x28). A record has the number, an argument, a life in
  weeks (+0x11), an age (+0x12), answered (+0x13), and one of three kinds: **held** (+0x14 and
  +0x15 clear), **timed** (+0x15) or **kept** (+0x14), and a "wanted" mark (+0x16).
- **Filing** (0x100208ac) refuses a number already queued. Asking whether one is queued
  (0x100230b0) marks it wanted, and a new record starts wanted (0x10022fd2). The wrappers each
  adviser calls: held with a life 0x1001dd03, timed 0x1001dcde, kept 0x1001dcbd, held for good
  0x1001dd28, "is it queued" 0x1001dd88, "queued and not answered" 0x1001dd73, remove 0x1001dd49.
- **The weekly turn** (0x1001ff04, on the clock's weekly bucket): the ordinance petitions
  (0x1001fff9), then every record ages (0x100240ab), then every mark is wiped (0x10024059). A kept
  record with a life is marked answered when its weeks are up and stays; a timed one leaves when
  its weeks are up; a held one leaves if nothing asked for it since the last turn, or, answered,
  when its weeks are up.
- So an adviser's petition, filed in its monthly look, lasts one or two weeks unless the adviser
  asks again, and comes again the next month while its test still passes. That is the game's
  behaviour, kept.
- **Answering** (0x100231b6) marks a record answered when it has a life or is kept or timed. After
  an ordinance's answer (and the fundraiser's) the record becomes kept and answered (0x1002323f): it
  stays for good and never comes again in that city.

### What a yes does (the answer's switch, 0x1002096a)

- **Ordinances**: the ordinance manager's +0x1c passes or repeals the ordinance
  (`ORDINANCE_ANSWER`, 47 petitions).
- **Vinnie's fundraiser** (0xd7): $100,000 into the treasury (DepositFunds). Its no sets a City
  Planner flag (+0x30e) whose use was not followed.
- **Strikes**: the Health (0x1000eefe), Safety (0x100149a1) and Transportation (0x10017915)
  advisers raise the department's funding to 110% where it is lower.
- **The toxic waste deal's protests** (the Budget adviser's 0x10005f27): 0x11's yes locks the
  factory again before it is built; 0x12's yes ends the deal's money (0x10006136).
- **The neighbours' petitions** (0x1001c1a8): an offer's or new terms' yes takes them (the deal
  manager's +0x78), a no refuses (+0x7c, +0x74); a complaint's or the terms' yes ends the deal
  (+0x80).
- Rewards and business deals: `../systems/REWARDS-NOTES.md`. **Every other petition's yes does
  nothing** (186 of them): the petitioner only goes away.

### Who files what

- **Ordinances** (0x1001fff9, weekly, from 100 people): 26 rules in the game's order, each with its
  test from PetitionerManager.ini (years compared as "later than"); one queued already is only
  marked wanted, otherwise one chance in 100 files it held for 120 weeks.
- **Each adviser at the end of its monthly look** (its "extras", called with the object 4 bytes
  below the topics', so their offsets are the gather's + 4; the settings loader writes the same
  object):
  - Health 0x1000eb8a, Safety 0x100145ef and Environment 0x10011060 (strikes, hospitals, schools,
    the aura, zoo and marina, jails, crime, curfew, pollution, garbage).
  - Budget 0x10005940: the toxic waste factory taken and not built (0x11, held 24), or standing
    (0x12, 2 in 100); the casino standing (0xd5, 2 in 100); from 100 people, each tax by what its
    rate does to its zone's demand against TaxGrowthThreshold (500) and TaxDeclineThreshold
    (-1,000): commerce 0x5a / 0x59 / 0x34, industry 0x5c / 0x5d / 0x5b, homes 0x60 / 0x5f / 0x5e.
  - City Planner 0x1000a8d7: the airport (0x14 against a bigger one, 0x1b for one), the Farmer's
    Market (0xdd), shops (0x29, 0x2a), homes (0x2f), high-tech jobs (0x27, 0x28), parks and green
    (0x49, 0x4a).
  - Transportation 0x100176a7: the transit strike (0xa4, 0xa3), carpools (0x72), crossing guards
    (0x74), alternate-day driving (0xd8), buses and trains wanted (0xf, 0x15, 0x1c), crowded trains
    and subways (0xd, 0x16, 0x1a).
  - Utilities 0x1001a581: water conservation (0x77, 0x78), the water supply (0x3d, 0x3e, 0x4d,
    0x4b), garbage in the streets (0x45, 0x43, 0x44), power (0x50, 0x53, 0x52).
  - Where the game tosses a coin between two petitions, heads files both: its code runs on into
    the second (City Planner 0x1000aa16, 0x1000aaf4; Transportation 0x100178fb). Kept.
- **The neighbours** (0x1001a85f on, the deal manager): an offer comes with one of three
  petitioners drawn at random, held for a week and filed again each month it stands; new terms for a
  deal in force with their own, kept; a deal the city buys power or water by, or sends garbage out
  by, for over 24 months brings a complaint (0xb1, 0xaa, 0xc3), kept until the deal ends; a deal that
  ends because its connection was cut (0xe6, 0xe3, 0xf9) or because the city stopped delivering
  (0xef, 0xf0) leaves a notice for 12 weeks (0x1001bd20).
- **Discuss Deal** in the Neighbors window posts the deal's kind (SIMUI 0x10003e62); the page shows
  that deal's terms (0xe9 to 0xee, "Cancel Deal" / "Keep Deal") and shuts the Neighbors window.
  The words get the deal's own figures: %X% the size, %Y% the monthly sum or the rate, %W% the least
  a month, %Z% the penalty, %YEAROFDEAL%.

### Estimates

- **Which object is which** where only the call is seen: the Budget adviser's +0xf0 (taken as
  industry's demand: the objects 3000, 5000 and 8000 are the R, C and I valves); the City Planner's
  count of family 8000 (taken as every industrial building lived in) and its +0x238 (taken as the
  tiles under buildings plus road, highway and rail tiles); the Utilities adviser's water figures
  (supply, use, buildings wanting water, buildings dry); the deal manager's struct (+0x14 the
  months).
- **The unrest over 15** that brings a strike threat is the port's existing estimate
  (`strikeThreat`).
- **A neighbour's offer keeps its terms** while it stands; the game draws fresh terms each time it
  files the petitioner again (+0x68).
- **The queue is saved** (`city/petition-queue.js`, the layout in `docs/reviews/ROUND-TRIP-NOTES.md`):
  answered petitions stay answered after a load, and those waiting go back to the door, as the game
  does. A petition filed in the port that is not a neighbour deal is written with argument 0 (the
  game's own numbers for those are not read).
- **Answering 0x12 yes** ends the deal's money; the factory stays.

### Parades

- **Parades** (301 and 305, "%PARADENAME% Parade Proposed"): their answer has a path of its own, and no filer is
  among the advisers': the disaster layer files them. `SIMDSTR.DLL`'s parade scheduler (0x10020e7e) posts message
  0xa4c68296 with 301 (at 0x1002100c) once the tests of `[ParadeEventTunables]` in `SC3DisasterLayer.ini` pass, and
  both longplays show the petition waiting ("Parade Proposed" in red on the ticker; "Thanksgiving Day Parade
  Proposed" in the Meet window, Longplay #1 part 21). The port's scheduler files 301 held for PetitionerTiming weeks;
  a yes agrees the parade, a no changes nothing; %PARADENAME% is the country's name from `SEStringsUI`. 305 has no
  filer in any DLL read. See `../systems/PARADE-NOTES.md`.
