# Preferences and City Options

The game's Preferences window and its City Options window on the game page. The code is
`src/game/settings/preferences-layout.js` (the window as data), `preferences-window.js` (the window), `city-choices.js`
and `city-options.js` (City Options, a mode of the New City window of [`NEW-CITY-NOTES.md`](NEW-CITY-NOTES.md)), with
`checks/checkprefs.mjs` and `tests/game-prefs.mjs`.

Everything here was read from the game's code (`SIMUI.DLL`, the same build sc3kre reads) and files, with no film:
neither longplay opens either window. Where a number or a rule is a guess it says **estimate**.

## Preferences

### Where it comes from

- **Opening it.** The Settings menu's Preferences (`MenuItem.INI` command 0x10009001 "Prefs") sends 0xc3001401
  with parameter 0; the main menu's Preferences button does the same. Both open the one window.
- **The routine.** `SIMUI` 0x100564d9 builds the window by code; there is no layout file. The window is 480 x 472.
  Its own id and the ids of its controls run from 0x02F95AD5 to 0x02F95B11.
- **The helpers it calls**, read for what each control is:
  - 0x10058c80 makes a box. Style 0x22 is a sunken box in colour 0x62e56a2b; style 0x21 is a blue plate in
    0x62e56a2c.
  - 0x1005844a makes a label, in the font of slot 0xf (MAIN9) and the colour (0x79, 0x7d, 0xb5).
  - 0x10058d67 makes a tick box, 0x10059ccf a group of radio buttons, 0x10058e75 a slider from 0 to 1024, and
    0x1005853f a button.
- **The named colours** are in `SC3U.exe` at 0x40efd8:

  | Name | Colour | Used for |
  |---|---|---|
  | 0x62e56a2b | (0xda, 0xdd, 0xff) | the lavender of the sunken boxes |
  | 0x62e56a2c | (0x7c, 0x90, 0xff) | the blue plates |
  | 0x62e56a2d | (0xa8, 0xb4, 0xff) | |
  | 0x62e56a2e | (0x31, 0x36, 0x7c) | the dark text (the preview's words) |
  | 0x62e56a2f | (0x7d, 0x81, 0xb5) | |

- **The words** are all in SC3StringsWindow (group 0x029541f4 in the code), by the numbers in `PREFS_TEXT`.

### The layout

Every place below is the routine's own, in the window's pixels (`PREFS_AT`):

- **Three sunken boxes.** Performance at (6, 42, 200 x 300); Sound and Music Choices at (212, 42, 262 x 300);
  General Options at (6, 346, 468 x 76).
- **Two blue plates.** One under the sliders at (372, 46, 96 x 110). One for the preview band at
  (218, 310, 250 x 28).
- **Radio groups**, each option a row of 18:
  - Traffic: four options at (18, 86).
  - Sims: three options at (18, 180).
  - Other Animations: two options at (18, 256).
  - Each radio button's picture sits at (-1, 3) in its row. That offset comes from sc3kre's grab of the window,
    which shows (17, 89) in the group at (18, 86).
- **Tick boxes** at x 222, at y 68, 92, 116 and 140. The two general ones are at x 18, at y 364 and 381. Each
  box's picture is drawn 2 below its control's top.
- **Sliders**, 86 wide, at x 378, at y 67, 91 and 115. The picture of the volume's steps sits over them at
  (386, 50); it is picture 1 of 22DEC92D_OtherCtrls, 68 x 10.
- **The music list.** Its box is at (218, 178, 234 x 130), with 7 rows of 18 from y 182. Each row's tick is at
  x 223 and its name at x 238. The scroll bar is at (453, 178), 16 x 130. A name is 0x8c (140) wide in English and
  0xb4 in five other languages, and the chosen song's blue bar is that wide.
- **Buttons.** Play is at (414, 313) and Stop at (438, 313): SYS pictures 0x82fab6d2 and 0x22fab6de, each
  24 x 25. The tick is at (432, 434).

`checkprefs` checks that every part stands inside its box, that no two controls overlap, and that every word is in
the table.

### What it does

- **Reading the stored choices.** This follows the switches after 0x10057dc3, 0x10058103 and 0x10058341.
  - Traffic: the stored value is how many of the closest zooms are drawn, 0 to 3. Any other value reads as 3.
  - Sims: 0 to 2. Any other value reads as 2.
  - Other animations: off only at 0.
- **What the zooms mean on this page.** The page has five zooms, 0 the furthest and 4 the closest, so a count of
  N draws from zoom 5 - N. The page's defaults (traffic 3, Sims 2) are the zooms the view already drew cars (2)
  and people (3) from, so nothing changes until the player chooses. Crowds of a riot go with the cars. The subway
  cars go with traffic.
- **Other Animations off** stops the moving parts of buildings: the signs, sails and fountains drawn by
  `Script[...]`. The **estimate** is that this is all the game's switch covers.
- **The OK tick and the close.**
  - The OK handler (0x100593ac) stores every choice.
  - The close routine (0x100562b1) is what Esc and the X send (id 0x2f95ad6). It sends the stored audio settings
    to the sound again, so whatever was moved goes back.
  - The page does the same: the sound changes as its controls move, and goes back unless the tick is pressed. The
    radio buttons and the two general ticks change nothing until the tick.
- **The clock** waits while the window is up.
- **The volumes.** The game's run from 0 to 1024. The page keeps them from 0 to 100, as the viewer's Sound panel
  does (`app/audio.js`), so one store serves both pages and the viewer shows what was set here. Music, Ambient
  Sound and Sound Effects switched off send a volume of 0 to their part.
- **The music list.** Its songs are those of AUDIO.INI's [Music] list (17). A song ticked off is left out when the
  city's music picks its next song. Play plays the song chosen and Stop stops it, also on the main menu, where
  the song plays once and stops.
- **Auto Go To Disasters** off leaves the view where it is when a disaster starts.
- **Show tips at startup** is the same setting as the tips window's own tick.

### Left out, and estimates

- **Screen Resolution** (0x20b) is left out: the size of things is set in our own settings window
  ([`INTERFACE-NOTES.md`](INTERFACE-NOTES.md), "Sharp screens and big windows").
- **Enable 3D Sounds** is offered by the game only where the sound card can do it, which a browser does not tell.
  It is always unticked and greyed.
- **Estimates:**
  - The order of the music list follows the table. The order the game's sound module hands the songs over in was
    not read.
  - The size of the blue bar.
  - The colour of greyed words (`COLOUR.faint`).
  - The defaults of a first run: traffic 3, Sims 2, animations on, going to disasters on.
  - What styles 0x21 and 0x22 draw: taken to be the kit's blue plate and sunken box.
- **Enter.** In the game, Enter closes the window the way the X does, without storing. The page does not copy
  this quirk.
- **Saved with each city?** The manual says the choices are "saved with each city". Where a city file would keep
  them was not found, so the page keeps them in its own settings, as the viewer keeps its sound. The window reads
  and writes a structure of the program's own, not a record of the city, so the page's way is taken to be the
  game's (`docs/reviews/ROUND-TRIP-NOTES.md`).
- **Our settings window** has nothing of the sound: it is all this window's. Its General page has a button that opens
  this window
  ([`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md), "Our own window").

## City Options

- **Opening it.** The Settings menu's City Options (command 0x1000900A "City Properties") sends 0x855a2dc4.
- **It is the New City window in another mode.** Builder 0x1005bbd5 keeps its mode at `this+0xec`, set at
  0x1005b826. Three flags decide which parts are built:
  - +0xf1 (difficulty) is on in modes 1, 2 and 3.
  - +0xf3 (start date) is on in modes 1 and 3.
  - +0xf2 (city size) is on only in mode 1, New City.
  - City Options is mode 0, so none of the three are built.
- **What mode 0 shows.**
  - The title is "City Options" (0x21c).
  - The names come from the open city: its name, its mayor and its description (city vtable +0x78, +0x88 and
    +0x80).
  - Where size and date stand in New City, it shows "Description:" (SEStringsUI 0x2e) over a box of words at
    x 0x17, 190 x 144. The height is an **estimate**: the code gives 144 or 145 by its reading.
  - The two ticks keep their places: they are aligned to a bottom of max(content + 2, 330), which puts them at 296
    and 313 in both modes.
  - The landscape, trees and buildings choosers are the city's own sets.
- **The OK tick** writes into the open city:
  - The names and the two switches go into the simulator's record (type 0x617e198d). After the version, the mark,
    the label, 20 bytes, the saver's name and 12 bytes of sizes come the name text, the mayor text, then the day,
    year, a number and the start year, then the disasters byte and the auto budget byte.
  - The Load window's record (0x62f42635) is written with the new names when the city is saved.
  - The sets go into their record (0x4525a6e2). The city is drawn again in them.
  - The city is marked unsaved.
- **Its X** changes nothing.
- **The description.** Where the city file keeps it was not found, so it lasts only while the city is open. This
  is an **estimate** to settle.
- **In the description box**, Enter starts a new line rather than pressing the tick (`WordsBox`, `takesEnter`).
- **Auto Budget** is stored in the record as the game stores it. The page has no automatic budget yet.
