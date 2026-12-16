// A scenario's script as the game runs it (SCENARIO.DLL, docs/systems/SCENARIO-NOTES.md): the
// commands, the 512 variables, the blocks and conditions, the routines and the four lists of
// routines that come round again, the main routine's timeline, the goals and the ranks.  Pure:
// what the script asks of the city goes through `world` (sim/scenario/scenario.js gives the
// simulation's), and what it shows goes onto `events` for a page to take.
//
// How the game walks a routine (SCENARIO.DLL 0x10008d1a and the handlers): the commands are one
// list; cmdIf takes the next command as its condition and the one after as its body, cmdIfElse
// the next three, cmdAndCondition, cmdOrCondition and cmdBeginBlock the commands up to their End
// line.  A command passed over is still walked, with nothing done (the handlers' "execute" flag
// off), so that the list's place is right after it.  A command's value is what a condition tests:
// a comparison's truth, a getter's figure, 1 for the rest.

// The most variables a script has (this + 0x70, 512 words).
export const SCRIPT_VARIABLES = 512;

// A day in the timeline's minutes: the main routine's times are minutes from the start, and the
// minute count is put up to the next whole day as the day turns (0x1000c860).
export const MINUTES_A_DAY = 1440;

// The four lists cmdRepeatRegular puts a routine on, by its first argument.
export const REPEAT = { daily: 0, weekly: 1, monthly: 2, yearly: 3 };

// What %SCNVN n% in a scenario's words stands for: variable n as it is when the words are shown.
const VARIABLE_IN_WORDS = /%SCNVN\s+(\d+)%/g;

// Puts the script's variables into words of the scenario's table.
export function putVariables(text, vars) {
  return text.replace(VARIABLE_IN_WORDS, (all, n) => String(+n < SCRIPT_VARIABLES ? vars[+n] : 0));
}

// The commands that open a run of commands, and the line that ends it.
const RUNS = { AndCondition: 'EndAnd', OrCondition: 'EndOr', BeginBlock: 'EndBlock' };

// A whole number as the game keeps one: 32 bits, signed.
const int = (n) => n | 0;

export class ScenarioScript {
  // `scenario` as city/scenario.js readScenario gives it; `names` the commands' names by number
  // (readCommandNames); `world` the city's side (sim/scenario/scenario.js); `random()` a number in
  // [0, 1). `start` is the date the scenario starts on, { y, m, d }.
  constructor(scenario, names, world, random, start) {
    this.scenario = scenario;
    this.names = names;
    this.world = world;
    this.random = random;
    this.start = { ...start };
    this.vars = new Int32Array(SCRIPT_VARIABLES);
    this.minutes = 0;
    // the place in the main routine of its next command to run (the game's walk through it, the
    // first entry of +0x8a0: 0x1000741f moves it on)
    this.at = 0;
    // the routines on each of the four lists, by group, in the order they were put there
    this.lists = [[], [], [], []];
    // goals: Map(number -> { table, number, met }), in the order added; ranks: Map(rank ->
    // { table, number })
    this.goals = new Map();
    this.ranks = new Map();
    // the words the results show: the last cmdSetResultsDlgText's { table, number, mood, vars }
    // (SCENARIO.DLL 0x1000a320 keeps one text, replaced at each call, and its third number is
    // the face's mood, as Make Dialog Text's is: 0x1000a23d)
    this.results = null;
    // the words the greeting and Scenario Status show: the last cmdMakeDialogText's
    // { table, number, mood, vars }
    this.dialog = null;
    // the face's mood in the greeting, Scenario Status and the results: the last one either of
    // those two commands gave (SCENARIO.DLL +0x8b4, 3 until one does)
    this.mood = 3;
    // whether the player may change the clock's speed: the last cmdSetScenarioSpeed's second
    // figure (+0x9a9, true until one says not)
    this.free = true;
    // the rank the scenario ended with, or 0 while it runs
    this.over = 0;
    // what the page is to show: { kind, ... } (sim/scenario/scenario.js lists them)
    this.events = [];
    // commands the script used that this does not know, by name or number
    this.unknown = new Set();
    // how deep routines call routines: a routine that calls itself stops here
    this.depth = 0;
  }
  // ----- the clock -----
  // The scenario's first moment: the main routine's commands of time 0.
  begin() {
    this.runMain();
  }
  // A day has passed: the routines on the daily list, and on the weekly, monthly and yearly lists
  // when this day is theirs (`date` { y, m, d } and `yday`, the day of the year from 1), then the
  // main routine's commands now due.  That order is the game's (the clock, 0x1000c860: the four
  // lists as the day, the week, the month and the year turn, then the main routine while its next
  // command's time is not past the minute count, which is put up to the whole day as it turns).
  // Every command of the thirteen scenarios' main routines falls on a whole day.
  day(date, yday) {
    if (this.over) {
      return;
    }
    this.minutes += MINUTES_A_DAY;
    this.date = date;
    const due = [true, yday % 7 === 0, date.d === 1, date.d === 1 && date.m === 1];
    for (let period = 0; period < 4 && !this.over; period++) {
      if (due[period]) {
        for (const group of [...this.lists[period]]) {
          if (this.over) {
            break;
          }
          this.runRoutine(group);
        }
      }
    }
    this.runMain();
  }
  // Runs the main routine's commands in order while the next one's time has come (0x1000c907:
  // its times only go up, so the first not yet due holds the rest back).
  runMain() {
    const list = this.scenario.routines.get(this.scenario.main) || [];
    while (this.at < list.length && list[this.at].time <= this.minutes && !this.over) {
      this.at = this.step(list, this.at, true).next;
    }
  }
  // Runs one routine through, by its group.
  runRoutine(group) {
    const list = this.scenario.routines.get(group);
    if (!list || this.depth > 16) {
      return;
    }
    this.depth++;
    let at = 0;
    while (at < list.length && !this.over) {
      at = this.step(list, at, true).next;
    }
    this.depth--;
  }
  // ----- the commands -----
  // An argument's value: the number itself, or the variable it names.
  arg(command, k) {
    const a = command.args[k];
    if (!a) {
      return 0;
    }
    if (!a.isVar) {
      return a.value;
    }
    return a.value >= 0 && a.value < SCRIPT_VARIABLES ? this.vars[a.value] : 0;
  }
  // The variable a getter writes into: its first argument (the variable it names, where that is
  // itself a variable).  -1 where it is out of the file.
  slot(command, k = 0) {
    const a = command.args[k];
    const n = !a ? -1 : a.isVar ? this.arg(command, k) : a.value;
    return n >= 0 && n < SCRIPT_VARIABLES ? n : -1;
  }
  // Writes a figure into the variable a command names, and gives it as the command's value.
  put(command, value, k = 0) {
    const n = this.slot(command, k);
    if (n >= 0) {
      this.vars[n] = int(value);
    }
    return n >= 0 ? this.vars[n] : 0;
  }
  // Walks the command at `at` (and the commands it takes with it), doing it when `exec`.
  // Returns { value, next }.
  step(list, at, exec) {
    const command = list[at];
    // a routine that ends inside a block or an If (none of the shipped ones does but one, which
    // leaves an If without its body at its end): nothing more is done
    if (!command) {
      return { value: 0, next: list.length };
    }
    const name = this.names.get(command.op) || '#' + command.op;
    let next = at + 1;
    if (name === 'If' || name === 'IfElse') {
      const test = this.step(list, next, exec);
      const yes = exec && !!test.value;
      const body = this.step(list, test.next, yes);
      next = body.next;
      if (name === 'IfElse') {
        next = this.step(list, next, exec && !yes).next;
      }
      return { value: exec ? (yes ? body.value || 1 : 0) : 1, next };
    }
    if (RUNS[name]) {
      const end = RUNS[name];
      const and = name === 'AndCondition';
      const or = name === 'OrCondition';
      let value = and ? 1 : 0;
      let going = exec;
      while (next < list.length && (this.names.get(list[next].op) || '') !== end) {
        const one = this.step(list, next, going);
        next = one.next;
        if (and && going && !one.value) {
          value = 0;
          going = false;
        } else if (or && going && one.value) {
          value = 1;
          going = false;
        } else if (!and && !or) {
          value = 1;
        }
      }
      return { value: exec ? value : 1, next: next + 1 };
    }
    if (!exec) {
      return { value: 1, next };
    }
    const run = COMMANDS[name];
    if (!run) {
      this.unknown.add(name);
      return { value: 1, next };
    }
    const value = run(this, command);
    return { value: value === undefined ? 1 : value, next };
  }
  // Months since the scenario began, as the game counts them (0x10008807): whole months between
  // the two dates, by their years and months.
  monthsElapsed() {
    const now = this.date || this.start;
    return (now.y - this.start.y) * 12 - this.start.m + now.m;
  }
  // Puts something for the page to show.
  show(kind, what = {}) {
    this.events.push({ kind, ...what });
  }
  // ----- saving -----
  // What a city file keeps of the script as it stands (city/scenario-state.js writes it as the
  // game does): plain figures and lists.
  saveState() {
    return {
      minutes: this.minutes,
      // the date it began on as the game keeps it: the month and the year (the day is all
      // monthsElapsed leaves out)
      start: { y: this.start.y, m: this.start.m },
      vars: Int32Array.from(this.vars),
      lists: this.lists.map((list) => [...list]),
      at: this.at,
      main: this.scenario.main,
      presenter: { ...this.scenario.presenter },
      mood: this.mood,
      goals: [...this.goals].map(([goal, { table, number, met }]) => ({
        goal,
        table,
        number,
        met,
      })),
      ranks: [...this.ranks].map(([rank, { table, number }]) => ({ rank, table, number })),
      over: this.over,
      results: this.results ? { table: this.results.table, number: this.results.number } : null,
      dialog: this.dialog ? { table: this.dialog.table, number: this.dialog.number } : null,
      free: this.free,
    };
  }
  // Takes the script back to a state saveState gave (read from a file), in place of begin().  The
  // words the greeting and the results show take the variables as they are now: the game keeps
  // the text's key alone and puts the variables in as it shows the words.  A goal's met is the
  // game's true or false (a byte).
  restoreState(saved) {
    this.minutes = saved.minutes;
    this.start = { y: saved.start.y, m: saved.start.m, d: 1 };
    this.vars.set(saved.vars);
    this.lists = saved.lists.map((list) => [...list]);
    this.at = saved.at;
    this.scenario.presenter = { ...saved.presenter };
    this.mood = saved.mood;
    this.goals = new Map(
      saved.goals.map((g) => [g.goal, { table: g.table, number: g.number, met: g.met ? 1 : 0 }]),
    );
    this.ranks = new Map(saved.ranks.map((r) => [r.rank, { table: r.table, number: r.number }]));
    this.over = saved.over;
    const words = (t) =>
      t
        ? { table: t.table, number: t.number, mood: saved.mood, vars: Int32Array.from(this.vars) }
        : null;
    this.results = words(saved.results);
    this.dialog = words(saved.dialog);
    this.free = saved.free;
  }
  // The events since last taken.
  takeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }
}

// A box of tiles about a tile, as the game makes one (0x100060f9): from x - r to x + r, held to
// the map; the script's tiles count from 1.
const boxAbout = (x, y, r) => ({ x: x - 1, y: y - 1, r: Math.max(0, r) });

// Each command, by name (without "cmd"): (script, command) -> its value.
const COMMANDS = {
  // ----- figures -----
  Add: (s, c) => s.put(c, s.arg(c, 1) + s.arg(c, 2)),
  Subtract: (s, c) => s.put(c, s.arg(c, 1) - s.arg(c, 2)),
  Multiply: (s, c) => s.put(c, Math.imul(s.arg(c, 1), s.arg(c, 2))),
  Divide: (s, c) => {
    const by = s.arg(c, 2);
    return s.put(c, by ? Math.trunc(s.arg(c, 1) / by) : -1);
  },
  ComputePercentage: (s, c) => {
    const of = s.arg(c, 2);
    return s.put(c, of ? Math.trunc((s.arg(c, 1) * 100) / of) : -1);
  },
  Assign: (s, c) => s.put(c, s.arg(c, 1)),
  SetVariable: (s, c) => s.put(c, s.arg(c, 1)),
  Increment: (s, c) => {
    const n = s.slot(c);
    return n < 0 ? 0 : (s.vars[n] = int(s.vars[n] + 1));
  },
  Decrement: (s, c) => {
    const n = s.slot(c);
    return n < 0 ? 0 : (s.vars[n] = int(s.vars[n] - 1));
  },
  GenerateRandomNum: (s, c) => {
    const least = s.arg(c, 1);
    const most = Math.max(least, s.arg(c, 2));
    return s.put(c, least + Math.floor(s.random() * (most - least + 1)));
  },
  // ----- comparisons -----
  Equal: (s, c) => (s.arg(c, 0) === s.arg(c, 1) ? 1 : 0),
  NotEqual: (s, c) => (s.arg(c, 0) !== s.arg(c, 1) ? 1 : 0),
  GreaterThan: (s, c) => (s.arg(c, 0) > s.arg(c, 1) ? 1 : 0),
  LessThan: (s, c) => (s.arg(c, 0) < s.arg(c, 1) ? 1 : 0),
  // ----- routines -----
  SubRoutine: (s, c) => {
    s.runRoutine(s.arg(c, 1));
  },
  RepeatRegular: (s, c) => {
    const period = s.arg(c, 0);
    const group = s.arg(c, 2);
    if (period >= 0 && period < 4 && !s.lists[period].includes(group)) {
      s.lists[period].push(group);
    }
  },
  // ----- goals and the end -----
  AddGoal: (s, c) => {
    s.goals.set(s.arg(c, 0), { table: s.arg(c, 1) >>> 0, number: s.arg(c, 2), met: 0 });
  },
  MarkGoalStatus: (s, c) => {
    const goal = s.goals.get(s.arg(c, 0));
    if (goal) {
      const met = s.arg(c, 1);
      if (goal.met !== met) {
        goal.met = met;
        s.show('goal', { goal: s.arg(c, 0), met });
      }
    }
  },
  GoalStatusIs: (s, c) => {
    const goal = s.goals.get(s.arg(c, 0));
    return goal && goal.met === s.arg(c, 1) ? 1 : 0;
  },
  AllGoalsMet: (s) => ([...s.goals.values()].every((goal) => goal.met === 1) ? 1 : 0),
  AddRankInfo: (s, c) => {
    s.ranks.set(s.arg(c, 0), { table: s.arg(c, 1) >>> 0, number: s.arg(c, 2) });
  },
  SetResultsDlgText: (s, c) => {
    s.results = {
      table: s.arg(c, 0) >>> 0,
      number: s.arg(c, 1),
      mood: s.arg(c, 2),
      vars: Int32Array.from(s.vars),
    };
    s.mood = s.arg(c, 2);
  },
  EndScenario: (s, c) => {
    if (!s.over) {
      s.over = Math.max(1, s.arg(c, 0));
      s.show('end', { rank: s.over });
    }
  },
  // ----- what is shown -----
  MakeDialogText: (s, c) => {
    s.dialog = {
      table: s.arg(c, 0) >>> 0,
      number: s.arg(c, 1),
      mood: s.arg(c, 2),
      vars: Int32Array.from(s.vars),
    };
    s.mood = s.arg(c, 2);
  },
  PopUpMsg: (s, c) => {
    s.show('popup', {
      table: s.arg(c, 0) >>> 0,
      number: s.arg(c, 1),
      flag: s.arg(c, 2),
      presenter: s.arg(c, 3) >>> 0,
      adviser: s.arg(c, 4) === 1,
      mood: s.arg(c, 5),
      vars: Int32Array.from(s.vars),
    });
  },
  ShowNewsticker: (s, c) => {
    s.show('ticker', {
      table: s.arg(c, 0) >>> 0,
      number: s.arg(c, 1),
      vars: Int32Array.from(s.vars),
    });
  },
  // the camera goes to a tile (counted from 1) at a zoom (0 to 4; 5 and over is taken as 2:
  // 0x10008721); a tile off the map is passed over
  MoveCamera: (s, c) => {
    const x = s.arg(c, 0);
    const y = s.arg(c, 1);
    if (s.world.onMap(x - 1, y - 1)) {
      const zoom = s.arg(c, 2) >>> 0;
      s.show('camera', { x: x - 1, y: y - 1, zoom: zoom < 5 ? zoom : 2 });
    }
  },
  PlaySound: (s, c) => {
    s.show('sound', { sound: s.arg(c, 0) });
  },
  // the clock's speed, and whether the player may change it (0: not; SCENARIO.DLL 0x1000a448)
  SetScenarioSpeed: (s, c) => {
    s.free = s.arg(c, 1) !== 0;
    s.show('speed', { speed: s.arg(c, 0), free: s.free });
  },
  // ----- the city's figures -----
  GetPopulation: (s, c) => s.put(c, s.world.population()),
  GetCrimeValue: (s, c) => s.put(c, s.world.crime()),
  GetLandValue: (s, c) => s.put(c, s.world.landValue()),
  GetAura: (s, c) => s.put(c, s.world.aura()),
  GetPollutionValue: (s, c) => s.put(c, s.world.pollution(s.arg(c, 1))),
  GetFundsAvailable: (s, c) => s.put(c, s.world.funds()),
  GetTotalDebt: (s, c) => s.put(c, s.world.debt()),
  GetRCItaxes: (s, c) => s.put(c, s.world.tax(s.arg(c, 1))),
  GetSurplusPower: (s, c) => s.put(c, s.world.surplusPower()),
  GetSurplusWater: (s, c) => s.put(c, s.world.surplusWater()),
  GetTrafficDensity: (s, c) => s.put(c, s.world.traffic(s.arg(c, 1) - 1, s.arg(c, 2) - 1)),
  GetMonthsElapsed: (s, c) => s.put(c, s.monthsElapsed()),
  GetCurrentDate: (s, c) => {
    const now = s.date || s.start;
    s.put(c, now.y, 0);
    s.put(c, now.d, 1);
    return s.put(c, now.m, 2);
  },
  CountUnpoweredBuildings: (s, c) => s.put(c, s.world.unpowered()),
  CountUnwateredBuildings: (s, c) => s.put(c, s.world.unwatered()),
  CountStructures: (s, c) => s.put(c, s.world.countFamily(s.arg(c, 1), null)),
  CountStructuresNearLocation: (s, c) =>
    s.put(c, s.world.countFamily(s.arg(c, 1), boxAbout(s.arg(c, 2), s.arg(c, 3), s.arg(c, 4)))),
  CountStructuresWithAppearanceInCity: (s, c) =>
    s.put(c, s.world.countKind(s.arg(c, 2), s.arg(c, 3) >>> 0, null)),
  CountStructuresWithAppearanceNearLocation: (s, c) =>
    s.put(
      c,
      s.world.countKind(
        s.arg(c, 2),
        s.arg(c, 3) >>> 0,
        boxAbout(s.arg(c, 4), s.arg(c, 5), s.arg(c, 6)),
      ),
    ),
  // ----- states -----
  IsOrdinanceEnacted: (s, c) =>
    (s.world.enacted(s.arg(c, 0) >>> 0) ? 1 : 0) === s.arg(c, 1) ? 1 : 0,
  IsBusinessDealActive: (s, c) => (s.world.businessDeal(s.arg(c, 0) >>> 0) ? 1 : 0),
  // a neighbour's connection or deal of a kind; the test is turned round unless the third
  // argument is 1 (0x10008462, 0x100084d3)
  IsNeighborConnection: (s, c) => {
    const yes = s.world.neighbourConnection(s.arg(c, 0), s.arg(c, 1));
    return (s.arg(c, 2) === 1 ? yes : !yes) ? 1 : 0;
  },
  IsNeighborDealPresent: (s, c) => {
    const yes = s.world.neighbourDeal(s.arg(c, 0), s.arg(c, 1));
    return (s.arg(c, 2) === 1 ? yes : !yes) ? 1 : 0;
  },
  // ----- offers and switches -----
  OfferRewardBuilding: (s, c) => {
    s.world.offerReward(s.arg(c, 0) >>> 0);
  },
  OfferBusinessDeal: (s, c) => {
    s.world.offerBusinessDeal(s.arg(c, 0) >>> 0);
  },
  EnableDisableBusinessDeal: (s, c) => {
    s.world.businessDeals(s.arg(c, 0) >>> 0, s.arg(c, 1) !== 0);
  },
  DisableNewNeighborDeals: (s, c) => {
    s.world.neighbourDeals(false, s.arg(c, 0));
  },
  EnableNewNeighborDeals: (s, c) => {
    s.world.neighbourDeals(true, s.arg(c, 0));
  },
  EnableDisableDisasters: (s, c) => {
    s.world.disasters(s.arg(c, 0) !== 0);
  },
  // ----- disasters (the tiles count from 1) -----
  StartFire: (s, c) => {
    s.world.fire(s.arg(c, 0) - 1, s.arg(c, 1) - 1);
  },
  StartRiot: (s, c) => {
    s.world.riot(s.arg(c, 0) - 1, s.arg(c, 1) - 1);
  },
  // the earthquake's strength is the argument tenths, held between 0 and 1 (0x1000aa2f: the
  // constants 0.1, 0 and 1 at 0x1001a6dc, 0x1001a6d8 and 0x1001a6d4); the second is the warning
  StartEarthquake: (s, c) => {
    s.world.quake(Math.max(0, Math.min(1, s.arg(c, 0) * 0.1)), s.arg(c, 1) !== 0);
  },
  StartLocusts: (s, c) => {
    s.world.storm('locusts', s.arg(c, 0));
  },
  StartTornado: (s, c) => {
    s.world.storm('tornado', s.arg(c, 0));
  },
  StartWhirlpool: (s, c) => {
    s.world.storm('whirlpool', s.arg(c, 0));
  },
  StartToxicCloud: (s, c) => {
    s.world.storm('toxic', s.arg(c, 0));
  },
  StartSpaceJunk: (s, c) => {
    s.world.storm('junk', s.arg(c, 0));
  },
  StartUFOAttack: (s, c) => {
    s.world.storm('ufo', s.arg(c, 0));
  },
};

// The commands this knows, for the check.
export const SCRIPT_COMMANDS = new Set([
  ...Object.keys(COMMANDS),
  'If',
  'IfElse',
  ...Object.keys(RUNS),
  ...Object.values(RUNS),
]);
