# The settings files (SYS.PAK)

`Apps/Sys/SYS.PAK` packs the game's 51 settings files, among them the simulation's tuning tables: `CitySim.ini`,
`SimTune.INI`, `SC3Tune.ini`, `SC3LandValue.ini`, `SC3Pollution.ini`, `SC3Crime.ini`, `SC3PowerLayer.ini`,
`SC3WaterLayer.ini`, `SC3ZoneLayer.ini`, `SC3ValveLayer.ini`, `SC3BudgetLayer.ini`, `SC3BuildingLayer.ini`,
`SC3CityScheme.ini`, `STTraffic.ini`, `Ordinances.ini`, `NeighborDeals.ini`, `Occupant.ini` and others. Most numbers
the port's simulation uses come from here. The reader is `src/formats/settings.js`; `tools/unpack_syspak.py
game/Apps/Sys/SYS.PAK outdir` writes them out as text.

## The pack

- `u32 count`, then for each file `u32 name length, name, u32 offset`. A file runs to the next file's offset (the
  last to the end of the pack).
- Each file is `u32 line count`, then `u32 length` and the text for every line.

## Reading a file

- `parseIni` makes `{ section: Map(key -> value text) }`; text after a `;` or a tab is a remark.
- **Some sections use `;` between the entries of a list** (`SC3ZoneLayer.ini [ZoneDeveloperDescriptions]` and
  `[ZoneDeveloperRules]`, `SC3ValveLayer.ini [AgentValveEffects]` and others). Read as remarks, every such list is
  cut to its first entry. `wholeSection` and `rawSection` read these sections whole.
- `parseCosts` reads `SC3BudgetLayer.ini [SpecialCosts]` and `[BuildingPlacementCosts]`
  ([`../systems/PRICES-NOTES.md`](../systems/PRICES-NOTES.md)).
- `parseStates` reads `SC3BuildingLayer.ini [DefaultBuildingData]`, the stand-ins by state
  ([`SPRITES-NOTES.md`](SPRITES-NOTES.md)).
- `src/sim/tuning.js` (`readTuning`) gathers what the simulation reads into one object.

## Where some of the figures are

| File and section | What | Used in |
|---|---|---|
| `SC3ValveLayer.ini [AgentValveEffects]` | what each kind of building supplies and asks for: a light home (3100) supplies 23 residents, a small shop (5100) asks for 17 workers, a farm (9300) 10 | `docs/systems/DEMAND-VALVES-NOTES.md`, `docs/systems/POPULATION-NOTES.md` |
| `SC3ZoneLayer.ini [ZoneDeveloperDescriptions]`, `[ZoneDeveloperRules]` | which classes of building a zone grows, by density and land value, and from which families | `docs/systems/ZONE-DEVELOPER-NOTES.md` |
| `SC3Tune.ini` | the zone developers' figures (`MaxDistFromTransport` homes 3, shops 2, industry 4; `[ZoneDeveloperRules]`), farms' air limits, the monthly upkeep of city buildings (police, fire and school $30, hospital and library $50, museum and jail $75, college $125, bus stop $5, stations $10) | `docs/systems/ZONE-DEVELOPER-NOTES.md`, the budget notes |
| `SC3PowerLayer.ini [PowerPlantCapacities]` | each plant's output: coal 6,000, oil 7,000, gas 3,000, nuclear 16,000, wind 200, solar 5,000, microwave 14,000, fusion 50,000 | `docs/systems/POWER-GRID-NOTES.md` |
| `SC3WaterLayer.ini` | pumps, towers and pipes | [`../systems/WATER-NOTES.md`](../systems/WATER-NOTES.md) |
| `SC3BudgetLayer.ini` | the prices; `[Bonds]` (MaxBonds 10, MonthlyPaymentPer1K 10, MaxBondAmt 25, BondLifespan 10); `[TuningParameters]` the tax "transmogrifiers" (homes 35, shops 45, industry 50) and `TaxationDemandEffect` | [`../systems/PRICES-NOTES.md`](../systems/PRICES-NOTES.md), `docs/ui/LOANS-NOTES.md`, `docs/systems/LAND-VALUE-NOTES.md` |
| `SC3LandValue.ini` | starting land value (45 for homes and shops, 10 for industry), what water adds, what each kind of building adds or takes for each kind of zone (a park +50 for homes, a coal plant -90) | `docs/systems/LAND-VALUE-NOTES.md` |
| `SC3Pollution.ini` | air and water pollution and its reach for each kind of building (coal plant 5,000 over 25 tiles) | `docs/systems/AIR-POLLUTION-NOTES.md`, `docs/systems/WATER-POLLUTION-NOTES.md` |
| `SC3ResLayer`, `SC3ComLayer`, `SC3IndLayer` | what the world outside supplies before the city has its own: fun 25,000, trade 25,000, freight 70,000 | `docs/systems/DEMAND-VALVES-NOTES.md` |
| `SC3BuildingLayer.ini [DefaultBuildingData]` | the stand-in artwork for a lot by state, lot size and kind | [`SPRITES-NOTES.md`](SPRITES-NOTES.md) |
| `SC3CityScheme.ini [LandScapes]` | which land colour table each landscape uses | [`PALETTES-NOTES.md`](PALETTES-NOTES.md) |
