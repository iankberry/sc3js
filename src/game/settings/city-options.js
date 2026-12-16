// The game's City Options window, from the Settings menu of a city: the New City Options window
// in the mode the game opens it in for a city already running (SIMUI 0x1005b826; mode 0): the
// city's and the mayor's names, the city's description, the two switches and the three add-on
// sets, with the open city's own.  Its tick writes the names and the switches into the city's
// record and puts the chosen sets on the city, which is drawn again in them; its X changes
// nothing.  docs/ui/PREFERENCES-NOTES.md, "City Options".
import { clock } from '../../app/clock.js';
import { setScene } from '../../app/view.js';
import { cache, state } from '../../app/state.js';
import { cityChoices } from './city-choices.js';
import { chosenSets } from '../start/new-city-layout.js';
import { openNewCityWindow } from '../start/new-city-window.js';
import { ui } from '../screen.js';
import { onCommand } from '../frame/tools.js';

// The Settings menu's City Options sends this number (MenuItem.INI, 0x1000900A "City
// Properties").
export const CITY_OPTIONS_COMMAND = 0x855a2dc4;

// Puts the window's answer on the open city.
export function applyCityChoices(choice) {
  const city = state.city;
  if (!city) {
    return;
  }
  const before = cityChoices(city, state.name);
  city.setChoices({
    name: choice.name,
    mayor: choice.mayor,
    disasters: !!choice.disasters,
    autoBudget: !!choice.autoBudget,
  });
  // whether disasters come by themselves from now on
  if (state.sim) {
    state.sim.disasters = !!choice.disasters;
  }
  state.name = choice.name;
  // where the game keeps a city's description in its file was not found: it lasts while the
  // city is open
  city.description = choice.description || '';
  const sets = chosenSets(choice);
  const setsChanged = ['building', 'flora', 'landscape'].some(
    (slot) => (sets[slot] || null) !== (city.sets[slot] || null),
  );
  if (setsChanged) {
    city.sets = sets;
    city.setsChanged = true;
    state.assets.use(sets, city.replacements);
    state.scenes.clear();
    cache.scene = null;
    setScene();
  }
  const changed =
    setsChanged ||
    ['name', 'mayor', 'description', 'disasters', 'autoBudget'].some(
      (key) => before[key] !== choice[key],
    );
  if (changed) {
    state.unsaved = true;
  }
  state.dirty = true;
  if (ui.desk) {
    ui.desk.touch();
  }
}

// Opens the window for the open city.
export function openCityOptions(desk = ui.desk) {
  if (!desk || !state.city || desk.find('cityoptions')) {
    return null;
  }
  return openNewCityWindow(desk, applyCityChoices, null, cityChoices(state.city, state.name));
}

// Has the Settings menu's City Options open the window.
export function wireCityOptions() {
  // City Options is off while a scenario runs (the manual, p. 71)
  onCommand(
    CITY_OPTIONS_COMMAND,
    0,
    () => openCityOptions(),
    () => !(state.sim && state.sim.scenario),
  );
  // the city waits while the window is up (an estimate, as Preferences does)
  const waitedBefore = clock.waits;
  clock.waits = () =>
    !!(waitedBefore && waitedBefore()) || !!(ui.desk && ui.desk.find('cityoptions'));
}
