# The game's languages

The game's seven languages on both pages. The credits and the farm picture are in
[`CREDITS-NOTES.md`](CREDITS-NOTES.md).

Code: `src/app/language.js` (the seven, the choice, which file is of which language), the setting `language`
in `src/app/settings.js` and its list in our settings window (General page, `game/game.html`,
`game/settings/settings-window.js`), the ranks in `gameui/art.js` and `assets/assets.js`, `Assets.buildingName`. Checks:
`checks/checkextras.mjs` (section 2), `tests/game-extras.mjs` (section 2), `checktrees` part 7.

## How the game chooses (files and code)

The game does not choose by itself. Its installer writes a Windows language number into the registry ("Language"
under the game's key; the GOG copy's install script writes it, and its `language_setup.ini` lists the seven), and
`SC3U.exe` reads the folders of that language. `SYS.PAK`'s `Default.ini` [DBSegments] names every text table as
`Res\Text\%Language%\...`.

| Folder | Installer's name | Number |
| --- | --- | --- |
| ENGLISH | English | 1033 |
| English-UK | English (UK) | 2057 |
| FRENCH | French | 1036 |
| ITALIAN | Italian | 1040 |
| GERMAN | German | 1031 |
| DUTCH | Dutch | 1043 |
| SWEDISH | Swedish | 1053 |

A page cannot read the registry, so here the choice is ours: "The game's language" in our settings window, kept
by the browser. It comes in when the page opens again (the window says so and offers to open it again now), since
every file is read once as the page opens.

## What changes with the language

| What | Where | Ours |
| --- | --- | --- |
| Every text: windows, menus, Query, the ticker, advisers, petitioners, credits, tips | `Apps/Res/Text/<language>/*.IXF` | read in the language chosen, a table it lacks in English |
| Fonts | `Apps/Res/Text/<language>/*.FBF` | read the same way; the seven folders' fonts are the same files |
| The keys' names in tips | `Apps/Res/Hotkeys/<language>.IXF` | the same |
| The lanes of the roads | `Apps/Res/SSimData/<language>/TRBLKATT.IXF`, `VPATHATT.IXF` | the same: English (UK)'s are the only ones that differ, and in them every lane off the middle of its piece runs the other way, so the cars keep to the left |
| Buildings' and trees' names | `Sc3StringsBuildings.IXF`, `SC3StringsBuildings_Holidays.IXF` (group `0xa1096a4f`), `SC3MBEStringsBuildings.IXF` (group `0x453bbde0`) | see below |

Pictures, sounds and the cities are the same in every language. The page's own words (our settings window, our
messages) stay English.

## Buildings' names (files)

A building's record (and a tree's) names its text by property `0x6d`: `[0x2026960b, group, number]`, the group one of
the two above. Property `0x64` is the record's own name, always English and sometimes the makers' working name:
"Berlin Wall elbo-01" for the game's "The Wall", "Quigley Castle" for "SimCity Castle". `Assets.buildingName` gives
the text, else `0x64`. In English, 37 of the 669 buildings with a text read differently from their own name; the four
tree sets other than the standard one name nearly all their trees differently (`docs/systems/TREES-NOTES.md`). Used
by the building windows' lists, Query, the petitioners, Business Deals and the viewer's tree labels.

## Kept in the browser

The copy of the game folder kept in the browser holds every language's texts, keys and lanes (about 16 MB more),
so that a change of language needs no new copy; `checkui` counts every file of the UI and Text folders the pages
read, every language's (675 with the scenarios'), and `COPY_HOLDS` in `app/game-files.js` goes up with it
([`BUILDING-WINDOWS-NOTES.md`](BUILDING-WINDOWS-NOTES.md), "A copy of the game kept in the browser"). A page reads
only the language chosen and English.

## Estimates

- **Where a language lacks a table, English.** The seven folders hold nearly the same tables: only English has
  `Taichung.IXF` (a scenario's words, not read yet), Italian lacks the Holidays' petitioners' ticker table, and
  English (UK) alone has `SC3StringsUnits.IXF` and `TutorialOnGettingStarted.IXF` (neither read by the page).
- **The page's own English words** next to the game's in another language (our settings window, our messages,
  the viewer's labels other than trees).
