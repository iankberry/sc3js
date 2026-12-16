# The Emergency menu on the game page

The toolbar's ninth root (Emergency, `MenuItem.INI` menu 0xD100A000) on the game page does what the game's
does; the disasters themselves are the engine's (`src/disasters/`).  Code:
`src/game/frame/emergency.js`, `game/frame/tools.js` (dispatch tools), `disasters/wreck.js` (emergencies, the
siren).  Check `checks/checkemergency.mjs`, test `tests/game-emergency.mjs`.

## The menu (MenuItem.INI, SC3StringsGUI / SEStringsUI)

| Button | Words | Sends | Kind |
| --- | --- | --- | --- |
| 0xA001 | Go To Disaster (gui 0x7c) | 0xC30177CA | message (PMSG) |
| 0xA002 | Activate Warning Siren (gui 0x7b) | 0x02B5AECF | command |
| 0xA003 | Dispatch Police (gui 0x57) | 0x029A52DD | tool |
| 0xA004 | Dispatch Firefighters (gui 0x58) | 0x229A528C | tool |
| 0xA006 | Dispatch Crop Dusters (se 0x27) | 0xA5354652 | tool |
| 0xA005 | Start Disaster (gui 0x59): list 0xD100A100 | | |

Start Disaster's nine, in order: Fire 0xC26CE54D, Tornado 0x626CE901, Earthquake 0x22FE8786, Riot
0x02FE87A7, UFO 0x42FE87AE, Toxic Cloud 0x447F1E40, Whirlpool 0x447F1E41, Plague of Locusts 0x447F1E42,
Space Junk 0x447F1E43.

## What each does (read from the code)

- **Command factory** `SC3U.exe` 0x411523: each disaster command is an object whose Execute posts message
  0x6373D4E2 with the disaster's class (fire 0x621CDA33, tornado 0x02963821, quake 0x42963812, riot
  0x4296380E, UFO 0xE2963828, toxic 0x22963800, whirlpool 0x13873254, locusts 0x13873255, junk
  0x13873256).  `SIMDSTR.DLL` 0x10007668 hands it to that disaster's manager (vt+0x28), the start from the
  menu.  Nothing tests City Options' Disasters switch: that is for disasters coming by themselves.  Where
  a manager refuses (no open water, a UFO before its year), nothing is shown.
- **What is live** (`SIMDSTR.DLL` 0x100096c9, 0x1000971a, 0x1000976b, 0x100097bc, each a counter that
  posts 0x025F0A92 to switch a menu item): all four start off (0x10008820).  As a disaster registers an
  emergency (0x10007e6e) Go To Disaster comes on, and Dispatch Firefighters and Police unless it is a
  parade (0xC4C90997); a plague of locusts (0x13873255) turns on Dispatch Crop Dusters too; as one ends
  (0x10007ff0) they go off again.  The siren and Start Disaster are always live.
- **Dispatch tools** (`SC3U.exe` 0x4125f7 fire, 0x412787 police, 0x412917 plane; pointers from
  `SIMSPR.DLL`: DISPATCH FIREFIGHTERS / POLICE / PLANE CURSOR).  A click (0x4126be) posts 0x4373D6A0
  (fire) or 0x373D622 (police) with the tile, unless the city's vt+0x58 for the tile gives 4.
  `SIMDSTR.DLL` 0x10008126 / 0x10008143 take a unit while any emergency is counted ([layer + 0x24]).
- **Go To Disaster** (`SIMADV.DLL` 0x10013c50 on 0xC30177CA): with no emergency the error sound; with one,
  there; with more, the next after the last gone to, round and round.
- **Activate Warning Siren** (`SC3U.exe` 0x412b23 posts 0x8373D754; `SIMDSTR.DLL` 0x100076a2): sound event
  209 (`AUDIO.INI` kBoxxEarlyWarningSiren, one-shot 48 "UiEarlyWarningSiren").  Unless the siren is on
  already (its own flag, [layer + 0xa4], not the clock's hold): with no fire and no emergency it is a false
  alarm and a counter goes up; if the counter is then at most 2 the siren is heeded and the clock is held as
  for a disaster (the same hold and MaxEmergencyDuration, 0x100082b1), or, held already for an emergency,
  the hold goes on as the siren's too; a real one sets the counter back to 0 (after the test).  The port
  does the same while the clock is held, so a siren in an emergency is heeded and earns the larger
  relief.  It tells `SIMADV.DLL` (0x3417E94, 0x10014015) what came of it, which the
  Public Safety adviser's disaster reports go by (`ADVISER-TOPICS-NOTES.md`), and which, as a
  hold is next let go (0x23417EC0, 0x1001406d), puts up "Sims Disgruntled By False Alarms, Ask Mayor To
  Stop Crying "Wolf"" (Sc3StringsAdvisorTicker 0xed) after a heeded false alarm, or one of
  SC3StringsNewstickerTriggered 0x263 to 0x265 after one not heeded.

## The red headlines

The ticker's files give every red headline of an emergency priority 1 and no count of showings (SC3TickerData.INI
and GoldTickerData.INI: `1,255,0,0,255,0,255,1,0`), so one runs back to back until something takes it off: it must
be taken down when its emergency is over, or it runs on after the disaster has gone.

In the game the red headlines are not the disasters' own. `SIMADV.DLL` keeps a list of the emergencies the disaster
layer registers (told at 0x100132a6: 1 added, 0x100132ce; 4 let go, 0x100136db):

- **Added**: the emergency's class gives a key and a set of headlines. If an entry with the same key already has a
  headline, the new entry shares it; otherwise one of the set is drawn at random and posted (0x10013eeb: newscast
  message 0x82684130, with click 0x62E5AF45 naming the key and the emergency). The entry keeps the headline's id.
- **Let go**: the entry leaves the list; if no entry with its key is left, the headline is taken down (0x10013fe4:
  message 0x82684131 with the id).
- **A click** on one (0x10013ba0): Go To the emergency the headline names if Go To went there last, else the next
  emergency of the same key after it, round and round.

| Class | Key | Headlines |
| --- | --- | --- |
| fire 0x621CDA33, on a building (0x10013416) | 0x236BA814 | SC3StringsNewstickerTriggered 0x27c to 0x27f |
| fire, in brush or trees | 0x036BA829 | 0x280, 0x281 |
| earthquake 0x42963812 | 0xA36BA86A | 0x24b to 0x24d |
| riot 0x4296380E | 0x236BA83C | 0x26c to 0x26e |
| UFO 0xE2963828 | 0x636BA85D | 0x234 to 0x236 |
| tornado 0x02963821 | 0x036BA84E | 0x25d to 0x25f |
| toxic cloud 0x22963800 | 0xE47F6914 | SC3MBEStringsNewstickerTriggered 0x67 to 0x69 |
| whirlpool 0x13873254 | 0x64FB51E0 | MBE 0x73 to 0x75 |
| locusts 0x13873255 | 0x04FB51FF | MBE 0x7e to 0x80 |
| space junk 0x13873256 | 0x64FB51E0 (the whirlpool's) | MBE 0x8d, 0x8e |

The whirlpool and space junk share a key in the game's code, so with both out there is one headline, down only when
both are gone; kept. The disasters' own headlines (warnings, "gone", the damage) are posted by `SIMDSTR.DLL` with a
count of showings and are not taken down; the warnings it does keep ids for are taken down as the disaster ends (the
whirlpool's at 0x1001d348), which the port need not do: by then they have run their one showing.

Built in `disasters/alerts.js` (the list, by the port's `shown` flags and raging riots, so it is the same set as
`emergencyOn`), run every frame by `app/disasters.js` whether or not the clock runs; the game page takes `dropped`
off the ticker and a click on a red headline goes to the next emergency of its kind (`game/frame/emergency.js
goToKind`). Fires and riots have their red headlines too. Checks: `checkstorms` section 5 and 9, `game-emergency`
section 7.

## The port's choices and estimates

- An emergency is counted while something burns, a riot rages, or a storm (tornado, whirlpool, quake,
  locusts, toxic cloud, UFO, space junk) is in sight: when the port holds the clock for each.  The fires
  are one emergency, at the first that burns, for Go To Disaster.
- Fire and police units are taken during any emergency; they go home when no emergency is left (the
  fire units also when the last fire is out).
- Tile kind 4 for the dispatch tools is taken to be water (the viewer already refused crop dusters over
  water); refused clicks play the error sound (ours).
- A dispatch tool whose emergency is over is put away (the game greys the button; whether it puts the
  tool down was not read).
- No tile is tinted under a dispatch tool's pointer.
- Disasters' headlines (report.news) go on the game page's ticker by their lines in the ticker files
  (their red).
- The red headlines (above): the fires are one emergency for the list, as for Go To, its kind (building or brush)
  fixed by the first that burns; a riot is registered while it rages; each storm while the port holds the clock for
  it. When `SIMDSTR.DLL` registers each was not traced further. A click goes to the next of the kind after the one
  Go To went to last (the game goes back to the same one if it was the one named).
- The game page lets disasters come by themselves as each city's City Options switch says.
- Not built: the siren's unknown flag [layer + 0x58]. Parades are in `docs/systems/PARADE-NOTES.md`; the view goes to
  a parade as it sets out (`game/frame/emergency.js` `paradeNews`).
