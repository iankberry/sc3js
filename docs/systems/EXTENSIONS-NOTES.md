# Beyond the game: extensions, and clean industry and farm zones

Extensions are pieces the port adds to SimCity 3000, each opt-in from the port's own settings window. The first is
industrial zones that grow only clean works, or only farms, in place of waiting for the conditions the game asks.
What matters most for any of them is whether a city file can carry what the port adds and still open in the game.

| Extension (id) | What it does | The game's rule it departs from |
| --- | --- | --- |
| Clean industry and farm zones (`zones`) | Four more industrial zones: light, medium and dense clean industry, and farms. Only clean works grow on the first three, only farms on the fourth; they answer the same industrial demand. | The game's industrial developer draws among dirty and clean classes by its chances, and starts a farm only on light industry where the air and water allow, falling back to other industry. In the game the tagged zones are plain industry. |
| Undo and redo (`undo`, game page only) | Ctrl+Z (⌘Z) takes back the last change made with a tool, price included; Shift+Ctrl+Z (⇧⌘Z) makes it again; up to 60 changes. | The game has no undo. |
| Larger maps (`bigmaps`, game page only) | A fifth size in New City Options, Huge, with a slider from 512 to 1,024 tiles a side. | The game's largest map is 256 tiles. |

## The switch

- `app/extensions.js`: the list of extensions (`EXTENSIONS`, an id, a name and a line each), `extensionOn(id)`,
  `setExtension(id, on)`, `syncExtensions()`.
- `app/settings.js`: the setting `extensions`, `{ id: true }`, empty as the page comes. Anything but an object of
  `true` values read from the store is dropped.
- The port's settings window has a page "Beyond the game" with a switch and a line for each extension
  (`game/settings/settings-window.js`, `#extensionrows` in `game/game.html`).
- The viewer's Rules tab has the same switches under "Beyond the game" (`ui/rules.js`), reading and writing the
  same setting, all but those marked `page: 'game'` (`extensionsOf('viewer')`; the viewer has its own undo), and its zone list gains the extension's zones while it is on (`ui/controls.js`).
- The simulation reads the switches from `sim.extensions`. Both pages give every city they open the one object
  `state.extensions` (`app/loading.js`), and `syncExtensions` changes it in place when a switch moves, so a city
  already running follows. A simulation made anywhere else (every check) gets `{}`: all off.

A city opened on the game page with a clean industry or farm zone in its record (`anyTag`) while that extension is
off switches it on, as the settings window would, and puts up a note in the game's message box saying so and where
to turn it off (`zonesOnForCity` in `game/frame/zone-tags-kept.js`, from `openCity`). Without that the tagged zones
would sit as plain industry and the tools to change them would be missing. A city without tags leaves the switch as
it is, so turning it off again holds until such a city is opened.

With every extension off the page is the base game: no new tool, no change to the simulation, and a city is written
byte for byte as with no extensions in the port (`checkextensions` part 1).

## The record in a city file

From the game's code (the DLLs of the Mac release, read with capstone):

- **Opening.** The packed city's segment (class 0x835f62cf, SIMINIT 0x10008ceb) is read by the IXF reader (GZResource
  0x1000cfee), which puts every row that is not deleted into a hash table and checks no key. The city's load (SIMCITY
  0x1000351e) then opens each record it wants by its key; nothing lists the table. So a record with a key the game
  never asks for is never read. That the game then opens such a file is an inference from this code; no file with the
  port's record has been opened in the game.
- **Saving.** The game's save (SIMINIT 0x1000a10a) checks the file can be written, makes a new temporary file
  (`RZ_%d.tmp`, create-new), opens a packed segment on it for writing, sends message 0x111fdae5 (the city answers at
  SIMCITY 0x10005016 and writes itself, 0x1000429d), packs and shuts the segment (0x1000fa8f, 0x1000f7ff), puts the
  old file aside under a name with `_`, copies the temporary file over it and deletes the temporary file. Only what
  the game writes is in the new file: **a city saved in the game loses the port's record.** That this routine is the
  one behind Save and Save As, and that the city's answer to 0x111fdae5 is its Save, are inferences.

So the record cannot survive a save in the game, and the port has to notice when it is gone ("Putting the zones
back", below).

`city/extension-overlay.js` writes and reads the record:

- Key: type 0x6a3e0c17, group 0x0ec5e001, number 0. None of the 649 IXF files in the game's folder (201,237 rows,
  scenarios, terrains and starter towns included) uses either word anywhere in a row (checked on the Mac release).
- Bytes, little-endian: `'SC3X'` (0x58334353), version 1 (16 bits), kind 1 = zone tags (16 bits), N, a stamp, the
  number of runs, then the runs. A run is one word: its length in tiles, and its tag in the top byte (0 none, 1
  clean, 2 farm). The runs cover the map row by row, y then x, N x N tiles.
- Stamp: FNV-1a over every tile's industrial zone code (9, 10, 11, else 0), row by row.
- Written only where a tile has a tag, or where the file already had the record (then possibly with no tags in it:
  such a city is known to have been saved by the port since, and is not offered its old zones back). A city that
  never had a tag is written with no record of the port's at all.
- A tag is written only where the zone under it takes it: clean on light, medium or dense industry; farm on light
  industry only (all of the game's farms are of the light density).
- Read back: `kept` when the stamp matches; `changed` when the zones were changed by something that kept the record
  (not the game, whose save drops it): tags on tiles whose zone no longer takes them are let go and counted;
  `unreadable` (another version, a damaged record): no tags, and the record is written back as it came.
- `City.zoneTags` holds the tags, `y * N + x`. They are read whether the extension is on or not, and written back
  either way; with it off nothing reads them. `City.setZone` takes a tile's tag away when its code changes;
  `City.zoneTagAt` and `City.setZoneTag` read and set one; undo keeps them (`Editor.snapshot`).
- `City.toFile` writes the record where the file had it, or as one more row at the end of the list (the scenario's
  own record does the same: `city/scenario-state.js`).

`checkextensions` part 2 tags Moscow's industrial zones (1,803 clean, 1,120 farm tiles, the record 16 KB as every
other tile is tagged), writes it, and finds every record of the game's unchanged, the port's one more row at the end,
the city read back with the same tags, and a second save the same bytes. Part 3 takes the record out (the game's
save), changes zones behind its back, makes it unreadable, and moves tags with zones and undo.

## Clean industry and farm zones

- **Toolbar.** While the extension is on, the list of industrial zones (MenuItem.INI's "Root/Zoning/Ind", found by
  its medium zone's command 0xa2e8899d) has four more rows under the game's three: Light Clean Industry, Medium Clean
  Industry, Dense Clean Industry and Farms (`game/frame/toolbar.js` `withExtensions`; the game's list as read is kept
  apart and the rows are added again or left out whenever the switch moves). Their words are the port's. Each sends a
  number of the port's own, 0x5c3e0c01 to 0x5c3e0c04, which no command of the game's list sends (checked against all
  75), and picks up the zone tool with the game's pointer for the same density (`game/frame/tools.js`
  `EXTENSION_ZONES`). With the extension off they are not on the list and `canDo` refuses them; switching it off with
  one in hand puts the tool away. No key is given to them.
- **The zone tool** (`edit/land.js` `zoneTiles`, `zonePlan`, `zone`; `Editor.zoneCost`) takes a `tag`: null is the
  game's way and leaves tags alone; 0, 1 or 2 is laid on each tile zoned, and a tile already of that zone counts as
  one to change where its tag differs, at the zone's price. So Light Clean Industry over plain light industry makes
  it clean, and while the extension is on the game's own three industrial zones lay tag 0 (`state.zoneTag`), turning
  a clean or farm zone back into a plain one. A tile with a building on it cannot be zoned, as in the game, so a tag
  goes on empty land only.
- **Colours** (the port's, `render/look.js` `CLEAN_RGB`, `FARM_RGB`): clean industry greener than the game's
  industrial yellows (150,178,72 / 128,178,40 / 100,178,10), the farm zone wheat (204,182,118). The view draws them
  while the extension is on (`Scene` option `zoneTags`, part of the scene's key in `app/view.js`); the drag's preview
  uses them too. The small map and the Load window's picture keep the game's colours: in the game the zones are plain
  industry.
- **The developer** (`sim/growth/developer.js`), only while the extension is on (`zoneTag`):
  - a clean tile takes the first clean class (group C) that the land value and water allow, and nothing else; no
    chance is drawn. With none, the game's reasons for an empty zone stand.
  - a farm tile takes the farm (group A) where the air and water are clean enough for a new farm (MinAgAirPollution,
    MinAgWaterPollution, 450 each), and nothing else; no chance is drawn. Where the air or water is too foul it stays
    empty with a reason of the port's, 19, shown as the game's "Reason for Lack of Development:" with its "Pollution
    levels are too high" (the game uses those words only for abandoned buildings). Where no field fits, it stays
    empty with the game's "Zone is too small" (9), instead of the game's fall back to other industry. A standing farm
    keeps the game's rules (taken away above MaxAgAirPollution and MaxAgWaterPollution).
  - a lot keeps to tiles of one kind (`lotTile`: the seed's tag), so no building straddles a clean tile and a plain
    one. Richer and denser rebuilding already keeps to a lot's group.
  - plain industrial tiles, and every tile while the extension is off, go by the game's own chances. With it off a
    city with tags grows exactly as it does without them.
- **Query.** A tagged tile shows a row of the port's under the zone's, "Grows: Clean industry only" or "Farms only"
  (`query/query.js` `ZONE_TAG_ROW`). A reason written before the tile was tagged (or zoned again) is not shown, and
  one is forgotten when a building starts on the tile (`QUERY-ROWS-NOTES.md`, "a reason goes stale": a clean tile
  does not show a taken-away farm's "Pollution levels are too high").

The zones answer the same industrial demand as the game's: the developer starts a lot only while the industrial valve
is above nothing and the pass has not met it, whatever the tag.

`checkextensions` part 4 clears Moscow's industrial zones of buildings, tags them in bands and runs four passes with
the industrial valve held at 2,000: off, the city grows exactly as without tags; on, 344 clean works on clean tiles
and nothing else, plain tiles still grow clean and dirty, no lot over two kinds, 742 farm tiles left empty as too
foul with the reason, and with the air made clean 5 farms on farm tiles and nothing else. The browser test
`game-extensions` goes through the settings switch, the list's rows, a clean and a farm zone laid by clicks, the
Query row, the saved file, switching off, and a city with a clean zone opened with the switch off turning it on.

## Putting the zones back

The game's save drops the port's record, so a city with clean industry or farm zones that was saved in SimCity 3000
comes back as plain industry. `game/frame/zone-tags-kept.js` keeps a copy:

- Every time the page writes a city (`cityFileBytes`: Save, Save As, the library, autosaves, the file download), a
  city with tags has its record kept in the browser's local storage (`sc3k-zone-tags`) under the city's own name (the
  game's City Options) and its map size; a city with none lets its copy go. At most 16 cities' copies are kept, the
  least recently written going first, fewer where the browser will not hold that much. A city that never had a tag
  writes nothing there.
- When a city opens on the game page with the extension on, no record of the port's (`overlay.status` `none`, which
  is what the game's save leaves) and a copy kept for its name and size, the page asks in the game's message box
  whether to put them back, saying how many of the tiles are still industrial zones that take their tag. Put Them
  Back lays the copy's tags on those tiles (the others, changed in the game, are let go: `readOverlay`) and marks the
  city as having changes; Leave Them forgets the copy, so the question is not asked again. Nothing is asked where no
  kept tile is still industrial.
- A city opened elsewhere, or in another browser, has no copy: its zones stay plain industry.

`game-extensions` part 6 saves a city with a clean zone, opens the same city as the game would save it, puts the zone
back, then leaves it and finds the copy gone and no question the next time.

## Undo and redo

`game/frame/undo.js`, keys in `game/input.js`. The editor already keeps the city as it was before each change
(`edit/editor.js` `begin`, the last 60), and the viewer's undo puts that snapshot back whole. On the game page the
clock runs while the player builds and the simulation changes the city on its own: in a growing city a building goes
up nearly every day, and the simulation empties the editor's stack each time it does (`sim.js` `step`). Putting a
whole snapshot back would also take back the simulation's days and the money that came in.

So each change is kept as what it did. After a tool's change (`settle` in `game/frame/tools.js` calls `changeMade`),
the editor's snapshot from before the change and one taken now are compared:

- the places whose zone, zone tag, trees or blocked bit changed (tile by tile), and whose ground or water changed
  (corner by corner), with the value before and after;
- the buildings and the pieces of each network that the change put down or took away (by the record itself: the
  editor replaces a record it changes, it never edits one in place);
- every tile those touch, and which buildings and pieces stood on them before and after;
- the price (the funds before less the funds after) and the connections to the neighbours, where they changed.

Undo checks that the city is still as the change left it on those tiles: every value it changed is the one it set,
and the buildings and pieces on its tiles are the ones it left. Then it puts the values back, takes away what the
change put down, puts back what it took away, and gives the price back. Funds that came in or went out since stay.
Redo is the same the other way round. The keys are the page's only while the switch is on; in the Dutch and German
key lists Ctrl+Z is a window of the game's (Ordinances, Neighbors), which the switch takes over. ⌘Z is never one of
the game's.

A change whose tiles were changed since (a building grew on a tile just zoned, a developer or a disaster changed a
zone) is refused with the game's refusal sound, and the history before it is dropped. Nothing is written into a
city file. `game-undo` lays zones and takes them back and makes them again with the switch off and on, with money
coming in between, after ten days of the simulation growing buildings elsewhere, refuses one whose tile was changed
since, and takes a road and a bulldozed building back to the city exactly as it was.

## Larger maps

`game/start/new-city-window.js` (`addHugeSize`), `city/map-sizes.js`; everything about such a map and its file is in
[`../formats/BIG-MAPS-NOTES.md`](../formats/BIG-MAPS-NOTES.md). The switch adds only the choice to New City
Options: a city of such a size opens, plays and saves whether it is on or off. The file is the game's own layout
with a larger size, as the copies of the game changed to run such maps save one, so nothing of the port's own goes
into it; the original game cannot open it. `game-bigmaps` part 6 looks at the window with the switch off and on and
makes a city of 640 tiles.
