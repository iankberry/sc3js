// The list of cheats in our own window (game/settings/cheat-list.js): every cheat the game's box
// takes (sim/city-hall/cheats.js CHEAT_LIST), in groups, each with a line on what it does, so that
// a player can pick one instead of typing its words.  The game has no such window: its groups,
// order and words are ours.  No browser needed: checks/checkcheats.mjs reads this.
//
// A row is { words, about, ask, capitals }: `words` as CHEAT_LIST holds them; `ask` 'number' where
// the cheat reads a number after its words (the force cheats), 'words' where it reads words
// ("simon says"); `capitals` the line typed in capitals that puts up a cheat's other headline.
// Picking a row types its line into the box's own routine (cheat-box.js typeCheat), so it does
// exactly what typing it does.

import { CASTLE_KIND, forceWho } from '../../sim/city-hall/cheats.js';

// How a cheat stands in a city's simulation, in a few words for its row, or '' where it has
// nothing to show: a switch on or off, a flag set, the numbers an adviser was told to file,
// whether the Castle waits on a no to Vinnie.
export function cheatState(sim, cheat) {
  if (!sim || !sim.cheatsOn) {
    return '';
  }
  switch (cheat.does) {
    case 'switch':
      return sim.cheatOn(cheat.more) ? 'On' : 'Off';
    case 'set':
      return sim.cheatOn(cheat.more) ? 'On' : '';
    case 'force': {
      const numbers = (sim.forcedTopics || {})[forceWho(cheat)] || [];
      return numbers.length ? 'Files ' + numbers.join(', ') : '';
    }
    case 'forcePetition': {
      const numbers = sim.forcedPetitions || [];
      return numbers.length ? 'Files ' + numbers.join(', ') : '';
    }
    case 'castle': {
      const castle = sim.rewards && sim.rewards.get(CASTLE_KIND);
      if (castle && castle.unlocked) {
        return 'Castle unlocked';
      }
      return sim.vinnieRefused ? 'Vinnie refused' : 'Waits on a no to Vinnie';
    }
    default:
      return '';
  }
}

// The line a row types: its words, then what was asked for after a space where it asks.
export function cheatLine(row, after = '') {
  if (!row.ask) {
    return row.words;
  }
  const more = String(after).trim();
  return more ? row.words + ' ' + more : row.words;
}

// The force cheats' line on what they do, with the adviser's name.
const forceAbout = (name, what) =>
  'Every month from now on ' +
  name +
  ' files the ' +
  what +
  ' whose number is typed beside it; “stop forcing advice” forgets them.';

export const CHEAT_GROUPS = [
  {
    title: 'Money',
    rows: [
      {
        words: 'I am weak',
        about:
          'Everything is free: buildings, zones, roads and the rest cost nothing. Used again, prices come back.',
      },
      {
        words: 'so sue me',
        about:
          'The funds never fall below −$100,000 when the year’s books are paid in. Used again, the floor goes.',
      },
    ],
  },
  {
    title: 'Ordinances, advisers and petitioners',
    rows: [
      { words: 'I love red tape', about: 'Every ordinance not yet on offer comes on offer.' },
      { words: 'force Mortimer to say', ask: 'number', about: forceAbout('Mortimer', 'topic') },
      { words: 'force Moe to say', ask: 'number', about: forceAbout('Moe', 'topic') },
      { words: 'force Constance to say', ask: 'number', about: forceAbout('Constance', 'topic') },
      {
        words: 'force Maria to say',
        ask: 'number',
        about:
          forceAbout('Maria', 'topic') +
          ' The game gave Maria and Randall one cheat number, so Randall is told too.',
      },
      {
        words: 'force Randall to say',
        ask: 'number',
        about:
          forceAbout('Randall', 'topic') +
          ' The game gave Maria and Randall one cheat number, so Maria is told too.',
      },
      { words: 'force Gus to say', ask: 'number', about: forceAbout('Gus', 'topic') },
      { words: 'force Karen to say', ask: 'number', about: forceAbout('Karen', 'topic') },
      {
        words: 'force petitioners to say',
        ask: 'number',
        about:
          'Every week from now on the petitioners file the petition numbered after the words, held until it is answered.',
      },
      {
        words: 'stop forcing advice',
        about: 'Forgets every number the advisers and the petitioners were told to file.',
      },
    ],
  },
  {
    title: 'Buildings, rewards and deals',
    rows: [
      {
        words: 'power to the masses',
        about: 'The power plants window lists every plant, invented or not.',
      },
      {
        words: 'water in the desert',
        about: 'The water buildings window lists every building, invented or not.',
      },
      {
        words: 'garbage in, garbage out',
        about: 'The garbage buildings window lists every building, invented or not.',
      },
      {
        words: 'pay tribute to your king',
        about: 'The rewards window lists every reward not yet built, earned or not.',
      },
      {
        words: "let's make a deal",
        about:
          'Every month the Budget adviser offers every business deal whose year has come and that is not taken, the casino only with gambling legal.',
      },
      {
        words: 'call cousin Vinnie',
        about:
          'Vinnie’s fundraiser comes to the door at once. Saying no to him is what “zyxwvu” waits for.',
      },
      {
        words: 'zyxwvu',
        about:
          'Once you have said no to Vinnie’s fundraiser, unlocks the Castle in the rewards window. Before that it does nothing, as in the game.',
      },
    ],
  },
  {
    title: 'Disasters',
    rows: [
      {
        words: 'Locust Swarm',
        about:
          'A switch: nothing happens at once. The next plague of locusts, by itself or from the Emergency menu’s Start Disaster, comes as a swarm of 50 whatever the crops. Used again, it is off.',
      },
      {
        words: 'UFO Swarm',
        about:
          'A switch: nothing happens at once. The next visit of UFOs, by itself or from the Emergency menu’s Start Disaster, comes with 50 saucers whatever its kind. Used again, it is off.',
      },
    ],
  },
  {
    title: 'Industry',
    rows: [
      {
        words: 'nerdz rool',
        about: 'Industry that is not farms grows clean every time, whatever the schooling.',
      },
    ],
  },
  {
    title: 'Land and water',
    rows: [
      { words: 'Terrain one up', about: 'All the land, the water and the sea go up a step.' },
      { words: 'Terrain one down', about: 'All the land, the water and the sea go down a step.' },
      { words: 'Terrain ten up', about: 'All the land, the water and the sea go up ten steps.' },
      {
        words: 'Terrain ten down',
        about: 'All the land, the water and the sea go down ten steps.',
      },
      {
        words: 'Salt on',
        about: 'The salt water is worked out again from the map’s coasts.',
      },
      { words: 'Salt off', about: 'No water is salt.' },
    ],
  },
  {
    title: 'The sky',
    rows: [
      {
        words: 'The Birds',
        about:
          'A switch: flocks of birds fly across the city now and then, one way in autumn and winter and the other in spring and summer. Used again, it is off.',
      },
    ],
  },
  {
    title: 'The news ticker',
    about:
      'Each word puts a line of its own on the news ticker. Four have a second line, put up when they are typed in capitals.',
    ticker: true,
    rows: [
      { words: 'fund', capitals: 'FUND' },
      { words: 'advisor' },
      { words: 'moremoney' },
      { words: 'maxis', capitals: 'MAXIS' },
      { words: '1234' },
      { words: 'sc3k' },
      { words: 'mayor' },
      { words: 'hello' },
      { words: 'simcity' },
      { words: 'money' },
      { words: 'ticker' },
      { words: 'electronic arts' },
      { words: 'erts' },
      { words: 'will wright' },
      { words: 'help', capitals: 'HELP' },
      { words: 'sim', capitals: 'SIM' },
      { words: 'easter egg' },
      { words: 'llama' },
      { words: 'scurk' },
      { words: 'bat' },
      { words: 'porntipsguzzardo' },
      { words: 'broccoli' },
      {
        words: 'simon says',
        ask: 'words',
        about: 'Puts the words after it on the news ticker.',
      },
    ],
  },
  {
    title: 'Taken by the game but not here',
    about:
      'The game’s box takes these too. Each does nothing to see, reads a file, or is one of the makers’ tools, so none can be picked.',
    inert: true,
    rows: [
      { words: 'Load terrain', about: 'Reads a terrain file by the name typed after it.' },
      { words: 'traffic lights', about: 'The makers’ view that colours buildings by their trips.' },
      { words: 'tuneup', about: 'Reads the game’s tuning file again from the disk.' },
      { words: '***', about: 'Matched by the game, which does nothing with it.' },
      { words: 'Crash', about: 'Stops the game on purpose.' },
    ],
  },
];
