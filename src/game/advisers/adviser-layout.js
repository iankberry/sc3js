// The adviser's window as the game draws it, and what it shows for one of an adviser's topics:
// pure measures and lookups, no drawing (adviser-window.js draws).  docs/ui/ADVISER-TICKER-NOTES.md
// says where each figure comes from: the window's builder in SIMUI.DLL (0x10005602, 0x180 by
// 0x162) and Longplay #1 part 3 at 3:58, where the Environment adviser's window is up at (862, 252)
// on a screen 1920 by 1080.

// The advisers: the picture of their face (52DB60A0_Advisors.ixf: 0x100 for each adviser), the
// text of their window's title and of their name (SC3StringsWindow).  The faces by the game's own
// switch (SCENARIO.DLL 0x100031c4, by the advisers' classes): the transportation adviser's are
// 6 and the health adviser's 7, as the speedrun shows (Fall of the Wall, whose presenter is the
// transportation adviser: Moe Biehl, faces 0x6xx).
export const ADVISER_PEOPLE = {
  utilities: { face: 1, title: 0x6f, name: 0x159 },
  finance: { face: 2, title: 0x6e, name: 0x157 },
  planner: { face: 3, title: 0x6d, name: 0x156 },
  environment: { face: 4, title: 0x70, name: 0x158 },
  safety: { face: 5, title: 0x71, name: 0x15a },
  health: { face: 7, title: 0x73, name: 0x15c },
  transportation: { face: 6, title: 0x72, name: 0x15b },
};

// The window, in its own pixels:
//  - the words' paper, and where the words go: the heading in MAIN10 (its capitals 10 tall, as
//    on film), their top 14 below the paper's top, its first letter's ink 6 in from the paper's
//    left; the message in MAIN9 two of its lines (28) below, 5 in; lines 237 wide at the most
//    (the film's longest is 234; the paper leaves no more);
//  - the topic's picture on its paper (118 by 110);
//  - the plate the face and the name are on; the face (92 by 115, one of the five of a strip
//    460 wide) centred on it 7 down, with a line drawn over its own edge pixels, dark along the
//    top and left (the builder's colour 64, 64, 64) and white along the bottom and right; the
//    name below it, one word to a line (an estimate: the film shows "Karen" over "Frawl"), the
//    capitals of its first line at 313, its first letter's ink at 275.
export const ADVISER_AT = {
  w: 384,
  h: 354,
  paper: [7, 39, 248, 307],
  heading: [13, 53],
  message: [12, 28],
  wide: 237,
  line: 14,
  headingLine: 16,
  topic: [261, 39, 120, 112],
  plate: [261, 180, 119, 166],
  face: [274, 187, 92, 115],
  frames: 5,
  dark: '#404040',
  light: '#ffffff',
  name: [275, 313],
};

// The window as the game lays it out when it throws the mayor out (SIMUI.DLL 0x10004077 opens the
// adviser's window with its mark at +0x29 set; the builder reads it at 0x10008ec2, 0x10009076 and
// 0x10009b76):
//  - the paper ends at 222, not 346 (0x15a less 0x7c), to leave room below it, and the box of the
//    message (0x62be5003, at (8, 78)) is 245 by 143, not 267 (0x10009449: 0x10b less 0x7c).  The
//    message (0xce) runs to 11 lines, one more than the box holds: it scrolls, as the game's boxes
//    of words do (ADVISER-DISCUSS-NOTES.md);
//  - a blue plate from (7, 237) to (45, 346) (0x62be500f) holds the three round buttons
//    (0x62be500c to 0x62be500e, Gonzo picture 2, 26 by 25) at x 15, from y 248 a button every 30;
//  - each button's words (0x62be5010 to 0x62be5012) in a box 248 by 30 at x 50, from y 251: "Load
//    City" and "Start New City" (SC3StringsMenu 2 and 1) and "Exit SimCity 3000"
//    (SC3StringsWindow 0x2df), in the font of slot 0xb.  The buttons answer 1, 2 and 3
//    (0x1000a285, 0x1000a265, 0x1000a238), and SIMUI 0x10004150 posts 0x635d7e4a (Load), 0xc35d7e35
//    (New City) or 0x635d7e57 (Exit) for them.
// **Estimates:** the words in MAIN9 and the navy of the petitioners' buttons' words, their capitals
// 5 below the button's top, as the petitioner's window has them beside the same buttons.
export const FIRED_AT = {
  paper: [7, 39, 248, 183],
  plate: [7, 237, 38, 109],
  bulbs: [
    [15, 248],
    [15, 278],
    [15, 308],
  ],
  wordsX: 50,
  capitals: 5,
  navy: '#313363',
};

// The choices of the window, in its order down the buttons: the text of each and what it does.
export const FIRED_CHOICES = [
  { what: 'load', text: ['sc3stringsmenu', 2], fallback: 'Load City' },
  { what: 'new', text: ['sc3stringsmenu', 1], fallback: 'Start New City' },
  { what: 'exit', text: ['sc3stringswindow', 0x2df], fallback: 'Exit SimCity 3000' },
];

// The Budget adviser's topic that ends the term: "YOU'RE FIRED!" (Sc3StringsAdvisorHeading and
// Message 0xce).
export const FIRED_TOPIC = 0xce;

// The face's moods.  The game picks the face by the message's mood (AdvisorMoods.ini), and
// where the file has no picture for that mood, the plain one.
export const PLAIN_MOOD = 3;

// The picture of an adviser's face in a mood: the set of faces (0, English; SIMUI.DLL 0x10004bc0
// picks the set by the language), the adviser, the mood.
export const facePicture = (adviser, mood) => (ADVISER_PEOPLE[adviser].face << 8) + mood;

// Where the window first opens on a desk of a size.  The game opens it where the player last left
// it, which it keeps in its preferences (SIMUI 0x100044b3 reads it, 0x10004cda keeps it), and at
// (8, 8) while nothing is kept; on film it stands at (862, 252) on 1920 x 1080, where that player
// had left it.  At (8, 8) our own gear would cover its title, so here it first comes in the
// middle of the screen (ours), then where it was left (settings.adviserAt).
export function adviserOpensAt(deskW, deskH) {
  const { w, h } = ADVISER_AT;
  return [Math.max(0, Math.round((deskW - w) / 2)), Math.max(0, Math.round((deskH - h) / 2))];
}

// What an adviser shows for one topic, from the settings files of SYS.PAK (`ini`, Map from a
// lower-case file name to its lines): { mood, topic: { file, number } or null }.
// AdvisorMoods.ini: "0x00000072=2", a message's mood; Advisor-TopicGfxIDs.ini:
// "0x00000072=0x831D112B,0x00000020", the file and the number of its picture.
export function adviserTopic(ini, advice) {
  const find = (name) => {
    const lines = (ini && ini.get(name)) || [];
    for (const line of lines) {
      const match = line.match(/^\s*0x([0-9a-f]+)\s*=\s*(.+)$/i);
      if (match && parseInt(match[1], 16) === advice) {
        return match[2];
      }
    }
    return null;
  };
  const mood = parseInt(find('advisormoods.ini'), 10);
  const picture = (find('advisor-topicgfxids.ini') || '').match(
    /^\s*0x([0-9a-f]+)\s*,\s*0x([0-9a-f]+)/i,
  );
  return {
    mood: isNaN(mood) ? PLAIN_MOOD : mood,
    topic: picture
      ? { file: parseInt(picture[1], 16) >>> 0, number: parseInt(picture[2], 16) >>> 0 }
      : null,
  };
}

// Puts the city's names into a text of the game's: %YOURCITY%, %YOURNAME% (the mayor),
// %ANYNEIGHBOR% and %NEIGHBOR% (a neighbour, `neighbour` chosen by the caller).  Returns null
// where a neighbour is asked for and there is none (the game's own routine, SIMADV.DLL
// 0x1002aecc, gives up on the text then).
export function putNames(text, { city, mayor, neighbour, parade }) {
  if (/%(ANY)?NEIGHBOR%/.test(text) && !neighbour) {
    return null;
  }
  return text
    .replace(/%PARADENAME%/g, parade || '')
    .replace(/%YOURCITY%/g, city)
    .replace(/%YOURNAME%/g, mayor)
    .replace(/%(ANY)?NEIGHBOR%/g, neighbour || '');
}

// Puts a topic's own names into its words (`names` as city/adviser-lists.js readTopicNames gives
// them: the Public Safety adviser's reports keep %X%, a number, and %Y%, a sum of money:
// disasters/reports.js), each by its kind: 2 a number written with commas, 3 money as `money`
// writes it.  A mark the topic has no name for is left as it is.
export function putTopicNames(text, names, money) {
  let out = text;
  for (const { kind, name, value } of names || []) {
    if (!name) {
      continue;
    }
    const word = kind === 3 ? money(value) : kind === 2 ? value.toLocaleString('en-US') : null;
    if (word !== null) {
      out = out.split(name).join(word);
    }
  }
  return out;
}

// The lines of the words box: [{ text, font, x, capitals }], the heading's lines in MAIN10 and
// the message's in MAIN9, each cut to the width by `wrap(font, text, width)` (the paint's); as
// many of the message's lines as the paper holds.  A heading of two lines (none of the game's is)
// has MAIN10's own line between them: an estimate.
export function adviserLines(heading, message, wrap) {
  const { wide, line, headingLine } = ADVISER_AT;
  const [headingX, headingCapitals] = ADVISER_AT.heading;
  const [messageX, below] = ADVISER_AT.message;
  const out = wrap('main10', heading, wide).map((text, index) => ({
    text,
    font: 'main10',
    x: headingX,
    capitals: headingCapitals + index * headingLine,
  }));
  const first = (out.length ? out[out.length - 1].capitals : headingCapitals - below) + below;
  // the last line's cell (its capitals 3 below its top) must end inside the paper's lines
  const bottom = ADVISER_AT.paper[1] + ADVISER_AT.paper[3] - 1;
  wrap('main9', message, wide).forEach((text, index) => {
    const capitals = first + index * line;
    if (capitals - 3 + line <= bottom && text) {
      out.push({ text, font: 'main9', x: messageX, capitals });
    }
  });
  return out;
}
