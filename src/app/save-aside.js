// What the simulation keeps aside from the city's records, written into them before the city is
// saved (app/save-file.js), so that the file has the city as it stands.  No browser needed: the
// Node checks save cities the same way (checks/checkroundtrip.mjs).

import { packScenarioState } from '../city/scenario-state.js';

// Writes what `sim` keeps aside into `city`'s records.  `sim` may be null (a city with no
// simulation running is written as it was read).
export function keepAside(city, sim) {
  if (!sim) {
    return;
  }
  // the rewards and deals as the city now stands go into the City Planner's record
  if (sim.rewards) {
    sim.rewardsSeen();
  }
  // the tax rates and the departments' funding into the budget's record (sim/growth/demand.js)
  if (sim.saveTaxRates) {
    sim.saveTaxRates();
    city.funding = sim.funding;
  }
  // the advisers' topics into their lists (city/adviser-lists.js)
  if (sim.topics) {
    city.adviserTopics = sim.topicsToSave();
  }
  // the petitioners' queue (city/petition-queue.js) and the police's and the fire service's
  // strikes (city/service-strikes.js)
  if (sim.petitionQueue) {
    city.petitionQueue = sim.petitionsToSave();
  }
  // the scenario in progress, as the scenario layer's record (city/scenario-state.js); a city
  // with no scenario keeps the record it was read with.  One whose scenario is over loses it, so
  // that it does not carry on from before the end (ours: the game writes nothing then, and its
  // results window leaves the city with no way to save it, where our autosaves still could)
  if (sim.scenarioToSave) {
    const saved = sim.scenarioToSave();
    city.scenarioState = saved ? packScenarioState(saved) : null;
    city.scenarioOver = !!(sim.scenario && sim.scenario.over);
  }
  if (sim.strikeDays) {
    city.strikeDays = { ...sim.strikeDays };
  }
  // the parade's scheduler (disasters/parade.js, city/parade-record.js)
  if (sim.paradeToSave) {
    city.paradeState = sim.paradeToSave();
  }
}
