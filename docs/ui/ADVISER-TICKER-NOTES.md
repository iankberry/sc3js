# The news ticker and the adviser's window

The news ticker along the top of the game page's information bar, and the adviser's window a click on a headline
opens. The viewer keeps its clock note line instead.

- The ticker runs filler headlines in orange, and the advisers' headlines in green, underlined. Over a headline that a
  click does something for, the pointer is the game's hand.
- When an adviser files a topic, its headline joins the ticker's queue: the inventions (`sim/advisers/inventions.js`,
  below) and every other topic of the seven advisers (`ADVISER-TOPICS-NOTES.md`). Petitioners (`PETITIONS-NOTES.md`),
  disasters (`EMERGENCY-NOTES.md`) and the triggered headlines the game sends, holidays and "Simulation Paused" among
  them (`HEADLINES-NOTES.md`), come through the same queue.
- A click on an adviser's headline opens the adviser's window: title, heading, message, topic picture, the moving face
  and the name.

Code: `src/game/news/newscast.js` (which headline comes next; pure), `ticker.js` (the strip: pace, drawing, click),
`ticker-strip.js` (the strip the browser moves), `adviser-layout.js` (the window's measures and lookups; pure),
`adviser-window.js` (the window), wired in `info-bar.js` and `main.js`. Check `checks/checkadvisers.mjs`, browser
test `tests/game-advisers.mjs`.

## Where it comes from

### The invention's message (SIMADV.DLL)

When an adviser's monthly look makes something available, the adviser also files a topic: it calls `0x1001da8e`
with a message number, and that adds a 0x1c-byte record to the adviser's list at `+0x80`.

- **Utilities and Environment.** The number is the fourth column of their lines in `Advisor-Utilities.ini` and
  `Advisor-Environment.ini`. Examples: gas plant 31, nuclear 33, wind 34, solar 35, microwave 1, fusion 2,
  treatment 30, desalinization 32, recycling 115, incinerator 114, waste-to-energy 116.
- **Transportation.** The numbers are in its code (`0x1001729f` to `0x10017340`): subway 99, bus 100, airport 135,
  highway 272.

The same number names the headline (`Sc3StringsAdvisorTicker`), the heading (`Sc3StringsAdvisorHeading`) and the
message (`Sc3StringsAdvisorMessage`). It also picks the face's mood (`AdvisorMoods.ini`: 1 for every invention
but the incinerator and waste-to-energy, which are 2) and the topic's picture (`Advisor-TopicGfxIDs.ini`, in
`831D112B_AdvTopics.ixf`, 118 by 110). The highway's picture, 0, is not in the file, so its window has no picture
box (`ADVISER-DISCUSS-NOTES.md`, "A page").

The three adviser text tables give each text's length in the index as the length of the text alone, though the
entry also holds a 4-byte length before it. `formats/text-table.js` reads each text from the file at the entry's
offset, as `assets.js` does for the ticker and petition tables, so no text loses its last four letters.

### The ticker's lines (SC3U.exe)

`SC3Newscast.INI` lists `SC3TickerData.INI`, `SC3HolidaysTickerData.INI` and `GoldTickerData.INI`. Each line is
`0xTABLE,0xNUMBER=priority,R,G,B,f5,f6,f7,clickable,repeats`. `tiEnum` (`0x422664`) reads:

- the priority, kept as priority − 1;
- the colour;
- not the next three figures;
- whether the line is clickable (underlined);
- the number of showings, where 0 means until it is taken away.

Every invention headline has the same line: `4,32,255,47,255,0,255,1,2`, which means priority 4, green
(32, 255, 47), underlined, shown twice. The 247 `SC3StringsNewstickerMessages` lines are priority 7, orange
(255, 198, 26), the fillers. The other advisers' lines are in `ADVISER-TOPICS-NOTES.md`, "What the ticker shows".

`cSC3Newscast::AddNewscastMessage` (`0x421c9c`):

- There is one queue per priority 1 to 6, holding 64 at most; adding a 65th drops the oldest.
- Each headline is stamped with `GetTimeStamp()`, which is `(year × 12 + month) × 30 + day`.

`GetNextMessage` (`0x421e2b`) picks the next headline by the game's own queue numbers (priority − 1). "Fresh"
means it is not the headline shown last:

1. **Queue 0:** the front, even if it was the last one shown.
2. **Queue 1:** the front, if fresh.
3. **Queue 3:** the front, if it is over 360 days old and fresh.
4. **Queue 2:** the front, if fresh.
5. **While fewer than five have run since the last filler:**
   - queue 3's front, if any headline in queue 3 is under 360 days old and the front is fresh;
   - then queue 4's front, if fresh;
   - then queue 5's front, if fresh.
6. **Otherwise:** a filler drawn at random, and the count of five starts again.

Each queue drops from its front any headline too old for it as it is looked at: 1080 days for queues 0, 1, 3
and 4, 90 for queue 2, and 270 for queue 5. A headline shown goes to the back of its queue while it has
showings left.

So an invention headline runs, then a filler (the headline was the last one shown), then the headline once more,
and it is gone.

The ticker's own queue (fillers, how often each headline has been shown) is not in the city file, in the game or in
the port; the advisers' lists are, and a city opens with its unread topics' headlines waiting
(`ADVISER-TOPICS-NOTES.md`, "Saving").

### The ticker itself (cGZWinTextTicker)

- **Pace.** It moves 2 pixels every 50 ms (`+0x114 = 2`, `+0x118 = 0x32`), which is 40 pixels a second. The film
  runs at about 37.6.
- **Spacing.** It asks for the next headline once the last one is all in, and starts it 20 pixels after the last
  one's end (22 to 24 on film). A headline begins 20 pixels past the right edge.
- **Clicks.** A click on a clickable headline sends its message.
- **On the page** (the port's, not the game's): while the ticker runs, the headlines are shown on a strip of their
  own over the black (`game/news/ticker-strip.js`), which the browser moves by a stepped CSS animation from the
  ticker's last step, so they keep the game's pace while the page's script works out a day or a picture.
  The script still moves its own copy of the headlines on the same clock (clicks are found on it). The strip
  is a tape with each headline at a fixed place: a new headline is drawn on it off the right and the
  movement is never started again (starting it again shows a frame of the strip in its old place in Firefox). A new
  tape (a few seconds before one runs short, or after the ticker stood) is shown two frames after its movement is
  under way. A tape is no wider than the window and at most 4,000 CSS pixels: Firefox moves a larger frame only as
  far as the page last drew it, so a longer tape stands still with the script. Where something lies over the ticker,
  or it stands, the headlines are drawn in the layer.

**Measured on film** (Longplay #1 part 3, 3:57 to 4:10):

- The words are MAIN9, their capitals starting 5 below the black's top (bar row 10).
- The underline is 10 below the capitals' top (bar row 20), in the words' colour.
- The pointer turns to the hand over the green headline. A click opens the window in the next frame.

### The adviser's window (SIMUI.DLL `0x10005602`, 0x180 by 0x162)

On film the Environment adviser's window is up at (862, 252) on a 1920 by 1080 screen. Laid over the port's window
there, the two agree to the pixel apart from the face's frame, which moves.

| part | measure |
| --- | --- |
| window | 384 by 354, no strip down the left |
| title | the adviser's (SC3StringsWindow 0x6e to 0x73) |
| words' paper | (7, 39), 248 by 307 |
| heading | MAIN10 (capitals 10 tall on film), navy, ink from x 13, capitals at 53 |
| message | MAIN9, black, ink from x 12; capitals at 81 (two of its lines below the heading's); lines at most 237 wide (film's widest is 233 of ink) |
| topic picture | its paper (261, 39), 120 by 112; the picture at (262, 40), drawn as it is |
| face's plate | (261, 180), 119 by 166 |
| face | 92 by 115 at (274, 187), one of a strip of five; a line over its own edge pixels: dark (64, 64, 64, the builder's) at top and left, white at bottom and right |
| name | navy MAIN9, ink from x 275, capitals at 313 and 327, one word to a line |

- **Faces.** They are in `52DB60A0_Advisors.ixf`, numbered set × 0x10000 + adviser × 0x100 + mood.
  - Set 0 is English.
  - Advisers: 1 utilities, 2 finance, 3 planner, 4 environment, 5 safety, 6 health, 7 transportation.
  - Where the mood's picture is missing, the plain mood 3 is used.
- **Names.** SC3StringsWindow 0x156 to 0x15c.
- **The clock.** It runs on with the window up (on film the date goes from 4/12 to 6/12/1921 with it open), so the
  window does not hold it, and it is not modal.
- **Where it opens** (the code): the game opens it where the player last left it, which it keeps in its preferences
  (SIMUI `0x100044b3` reads it, `0x10004cda` keeps it when the window closes), and at (8, 8) while nothing is kept.
  The film's (862, 252) is where that player had left it. The page keeps the place in `settings.adviserAt`; with
  nothing kept it opens the window in the middle of the screen, a choice of the port's, since the page's gear would
  cover it at (8, 8).
- **The names in the words.** %ANYNEIGHBOR% is a neighbour chosen at random: the game's routine (`0x1002aecc`) takes
  one of the four sides by a random number started from the clock (`0x10027c58`) and asks the neighbours' manager for
  that side's name; it gives up on the text when there is no manager.
  - In the window, a city with no neighbours gets "a neighbor".
  - On the ticker, a filler that needs a neighbour in such a city is passed over.
- **Sounds**: the X 56, the left arrow 146 (event 17), Review Ordinances and the fired mayor's three choices 12 (SIMUI
  0x1000a202, 0x1000658d; `../sound/WINDOW-SOUNDS-NOTES.md`).

## Estimates

- **The face.** It changes to another of its five pictures every 400 to 1200 ms. The film's face moves, but no frame
  of it was timed. The timing is not in the window's code (SIMUI `0x10005602` on); it is likely in the window kit's
  own animated control.
- **One word to a line in the name.** The film shows "Karen" over "Frawl".
- **A heading of two lines** would be 16 apart, MAIN10's line. None of the game's invention headings is that long.
- **The ticker runs whenever things move,** paused clock or not. It stands still under `?still`, so that the other
  tests' pictures are unchanged. The film never pauses with the ticker in sight.
- **A click on the ticker makes no sound.** None was heard on film. The game's table has a ticker click (47) that
  SC3U.exe sends (`../sound/SOUND-NOTES.md`); when it plays was not read.
- **Today's stamp** uses the sim's date in the game's count of 30-day months.
