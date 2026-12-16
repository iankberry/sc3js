// What the game's City Options window opens with for a city already running, as data with no page
// in it, so the checks read it in Node (game/settings/city-options.js opens the window).
import { SCHEMES } from '../start/new-city-layout.js';

// The place in its chooser of the set a city uses (`id` as city.sets keeps it, hex or null): the
// game's own where the city's set is not among the chooser's.
export function schemeIndex(kind, id) {
  const value = id ? parseInt(id, 16) >>> 0 : 0;
  const at = SCHEMES[kind].sets.indexOf(value);
  return at < 0 ? 0 : at;
}

// What the window opens with for the open city.
export function cityChoices(city, name) {
  const kept = city.choices || { name, mayor: '', disasters: true, autoBudget: true };
  return {
    // the name the page shows the city by is the one the window starts with
    name,
    mayor: kept.mayor,
    description: city.description || '',
    disasters: kept.disasters,
    autoBudget: kept.autoBudget,
    landscape: schemeIndex('landscape', city.sets.landscape),
    trees: schemeIndex('trees', city.sets.flora),
    buildings: schemeIndex('buildings', city.sets.building),
  };
}
