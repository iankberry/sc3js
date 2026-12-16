# Window sounds

Which click each of the game's windows plays, read from the game's code, and how the game page plays them. The rest
of the game's sound is in `SOUND-NOTES.md`.

## How the game plays them

The interface's sounds are four in AUDIO.INI: 12 UiButtonClick (button.xa), 146 UiButtonClickSmall (buttonhi.xa), 13
UiCheckboxClick (checkbox.xa) and 56 CloseWindow (close.xa). A window's code asks the sound system (vt+0x14) either
for a sound by number (event 1 with the number) or for an event that AUDIO.DLL's dispatcher (0x10008d77) turns into
one: events 11, 21, 23, 29, 31, 35, 41, 45, 48, 52 play 56; 12 plays 12; 14 to 19, 32, 42, 43, 46, 49, 50, 53, 54 play
146; others (36, 37, 44) nothing.

**The window kit plays nothing by itself.** The game's generic buttons carry no sound; only the windows that ask for
one make one. So which control sounds is each window's own choice.

## What each window plays

SIMUI.DLL was decompiled whole and every request for an interface sound listed; each is tied to its window below. In
bold, where a window differs from the page kit's default (a button 12, a tick box or radio 13, the X 56).

| Window | Code | What sounds |
|---|---|---|
| Query tool | SIMUI 0x10010c39 | event 203 (the thing's own sound), then event 44 before the window is made and **45 (56) after it**: the Query window opens with the close sound |
| Meet | SIMUI 0x1000506d, 0x100042f7 | a face 12, the X 56; a double click on the list 12 |
| Discuss | SIMUI 0x100052fc | a double click on the list **146** |
| Adviser's window | SIMUI 0x1000a202, 0x1000658d | the X 56, the left arrow **146** (event 17), Review Ordinances and the fired mayor's three choices 12 |
| Petitioner | SIMUI 0x10007c7a | its four buttons 12, the left arrow 146, the X 56 |
| Ordinances | SIMUI 0x1000162d, 0x1000b3d2 | an ordinance's tick **146** (events 42 and 43, passed or repealed), the question marks 12, the window's tick **56** (event 41) |
| Budget | SIMMISC 0x1001e836, 0x10020cc9, 0x10023d2a | the tick (button 0x20) **56** (event 21), every other button 12 |
| Loans | SIMMISC 0x10025dee | the tick **56**, the rest 12 |
| Business Deals | SIMUI 0x1001df3a | the tick 0x62fa59f1 and the X **56** (event 35), the question mark 12 |
| View Data | SIMUI 0x10044cc7 | a map's button **146** (event 49), the X 56 (event 48) |
| Neighbors | SIMUI 0x10054274; its tick 0x1005470e (called from 0x100544ca and 0x100546b2) | a button 12, the X 56 (event 31), a tick 13 |
| Snapshots | SC3U 0x0042c370 | 13 for every button (`game/snapshots/snapshot-layout.js`); the camera 245 as a snapshot is kept |
| New City, City Options, the start options | SIMUI 0x1005bb2e, 0x1005e3a1 | a radio group's change 13, the scheme strips and Select **146**, the tick and the X **13**; the two tick boxes **nothing** |
| Terrain Edit | SIMUI 0x100607ab, 0x100613d1 | Re-Generate and Accept **13**, a feature picked **13**; zoom, turn and the tools **nothing** |
| Preferences | SIMUI 0x10055e07, 0x10058f14 | a radio group's change **146**, a tick box 13, the tick and the X **13**, the music's play and stop **146**, the sliders nothing |
| View City Layers | SIMUI 0x10040f37, its sound routine 0x10041083 | a heading 12, a tick box or radio 13, Apply and Default View **146** (event 53), the grid button 12, the tick **56** (event 52) and the X 56 |
| Load and Save | SIMINIT 0x100137ca (one handler for every title) | the tick and the X **13**, Show City Stats **nothing** |
| Main menu | SC3U 0x0043b51d | every button **13** |
| The building windows | SIMUI 0x1006673b, 0x1001c5ad, 0x1001c89a, 0x1001b5e2, 0x1002ad33 | the X and the tick **13**, list buttons **146** |
| Graphs and Charts | SIMUI 0x1002df5b, 0x1002ec86, 0x1001f30d | a click or a radio's change 13: the kit's choice already |
| View Data's panel | SIMUI 0x10047ca0 | a radio group's change 13, Use As Map 12: the kit's choice already |
| A question box's answer | SIMINIT 0x1000b9a3, SC3U 0x00410ad1, 0x00410c45 | 12 after the box is answered: the kit's button already |

View City Layers asks through its own routine (0x10041083), not straight, so a plain list of SIMUI's requests misses
it.

**The Internet chat.** SIMUI's handlers `0x10030b0d`, `0x100317b3`, `0x100366a0`, `0x10037873`, `0x10038528`,
`0x1003941e`, `0x10039eb8`, `0x1003c30d`, `0x1003cc6c`, `0x1003d9e0`, `0x1003e000`, `0x1003e3f8`, `0x1003f663` and
`0x10040b5c` each sit by one of the chat's classes (`0xe4286882` to `0xe428689f`, makers 0x10030b8c to 0x1003cfbf,
sc3kre `SIMUI_PASS2.md`, `SIMUI_CLUSTER1.md`) or its menus after them. The page has no chat.

## On the page

- `gameui/` controls carry `sound`: 'click' (12), 'small' (146), 'tick' (13) or 'close' (56); left undefined, the kind
  of control decides (a button 12, a tick box or radio 13, the X 56). The arrow beside the X is 'small'.
  `game/files/folder.js` turns the words into the numbers.
- Set from the table: the Budget's, Loans' and Business Deals' ticks and the Ordinances window's tick 'close'; an
  ordinance's tick 'small'; View Data's map buttons 'small'; the Discuss list's double click 'small' and the Meet
  list's 'click'; the Query tool plays 56 as the window opens; and every window of the table above as it gives.
- Checked by the browser tests of each window: `game-opening` (Load and Save), `game-datamaps` (View City Layers),
  `game-newcity` (New City), `game-prefs` (Preferences), and the others with their windows.

## Estimates

- **The tips window** ("The Llama Suggests . . .") was not found in the code (its texts' numbers are pushed nowhere in
  SC3U, SIMUI or SIMINIT); it keeps the kit's choice: Next Tip 12, the tick box 13, the tick 12.
- **SC3U 0x00453645** (slot 0x37c of the class whose maker is at 0x00452f29) plays 12 when its flag +0x224 is clear;
  which part of the shell that is was not found.
- **SIMUI 0x100081e9 and 0x10008af9**: a 254 x 337 window with ids in the Ordinances window's family (`0x62be600x`),
  every click 12. Not tied to a window the page has.
- **SIMUI 0x1001efba** asks event 36 as it starts, which AUDIO.DLL plays as nothing.
- **The main menu**: the game's acts as a button goes down (sc3kre `LAUNCH_CONTROL.md` section 31.3); the page's, as
  it comes up, and the sound with it.
- **Window events**: the game's open and close events (11 to 50) as the engine sends them for windows opening are not
  sent; only the ones above, which window code asks for.
