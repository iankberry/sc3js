// The frame round the city on the game page (docs/ui/FRAME-NOTES.md).
//  1. Every size.  From 640 x 480 to 3840 x 2160, the window going from one size to the next, the
//     four pieces of the frame are where the rule puts them (game/frame/frame-layout.js; the rule
//     itself is checked without a browser, checks/checkframe.mjs), the toolbar has its nine root
//     buttons, and on the screen the column's white line and the ticker's black are where the
//     pieces say.
//  2. The toolbar.  Each root opens its menu with as many buttons as the game's list gives it,
//     each with a tip in the game's words; a second click shuts it; the buttons the page has a
//     tool for are live and the rest grey; a button with a list shows the list's words.
//  3. Tools through the toolbar, with the mouse.  A road by two clicks, the price beside the
//     pointer on the way and the funds less by it after; a police station with one click; dense
//     residential from the list; the bulldozer; pipes take the view under the ground and Esc
//     brings it back with the tool put away; the Subway Station stays in the view it is picked in
//     (surface or the subway's) and leaves only the pipes'.  A tip's box is 3 left of its button
// and centred on
//     it; the price's box is 10 right of and 45 below the pointer.
//  4. The game's pointers: the arrow over the frame, the tool's own over the city, the small
//     cross with no tool in hand.
//  5. The game's keys: R the road, Shift + R the highway, P the police station, B the bulldozer,
//     Esc puts the tool away; Ctrl lends Query and Alt the bulldozer while held; / pauses and goes
// on, . and , change the speed; 1 to 5 the zooms;
//     Page Down and Page Up turn the map; Space brings the place under the pointer to the middle.
//  6. The information bar says the city's name, population, funds and date; pause, play and the
//     four lights set the clock; the meter's bars are the simulation's; the round question mark
//     takes up Query.
//  7. The small map: its buttons zoom and turn the view and grey at the ends; a click on it goes
//     there; the outline of the screen lies on it.
//  8. The two pages agree: the road and the police station put down here through the toolbar and
//     the same two put down in the viewer leave the same funds and the same city file.
// usage: python3 serve.py, then node tests/game-frame.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global afterEdit, asking, barNow, buttonOf, centreInFrame, changeView, frameLayout, inHand, mapPoint, mapTile, pointerShown, refreshPreview, rootOf, setTool, toolbarNow, viewOutline */
import crypto from 'node:crypto';
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, ctx, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
const ready = (page) =>
  page.waitForFunction(
    () =>
      window.sc3k &&
      window.sc3k.scene &&
      window.sc3k.sim &&
      window.sc3k.sim.ready &&
      (!window.sc3kui || window.sc3kui.desk),
    null,
    { timeout: 120000 },
  );
await p.goto('http://localhost:8765/' + page_ + '?still&invented&city=Farmsville');
await ready(p);
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const tree = () => p.evaluate(() => (window.sc3kui.desk.draw(), window.sc3kui.desk.tree()));
const piece = async (name) => (await tree()).find((w) => w.name === name);
const control = async (win, name) => (await piece(win)).controls.find((c) => c.name === name);
const middle = (c) => [c.x + c.w / 2, c.y + c.h / 2];
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};
const now = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const desk = window.sc3kui.desk;
    return {
      tool: s.tool,
      hand: inHand(),
      funds: s.city.funds,
      speed: s.speed,
      zoom: s.zoom,
      rot: s.rot,
      under: s.under,
      tag: desk.tagShown(),
      tip: desk.tipShown(),
      pointer: pointerShown(),
      bar: toolbarNow(),
      cost: s.preview ? s.preview.cost : null,
    };
  });

// ----- 1. every size -----
const SIZES = [
  [640, 480],
  [800, 600],
  [1024, 768],
  [1512, 982],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
];
const sized = [];
for (const [width, height] of [...SIZES, ...SIZES.slice(0, -1).reverse()]) {
  await p.setViewportSize({ width, height });
  await p.waitForFunction(
    ([w, h]) => window.sc3kui.desk.w === w && window.sc3kui.desk.h === h,
    [width, height],
    { timeout: 10000 },
  );
  await frame();
  const got = await p.evaluate(() => {
    const desk = window.sc3kui.desk;
    desk.draw();
    const layout = frameLayout(desk.w, desk.h);
    const g = desk.layer.getContext('2d');
    const at = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data);
    const [tx, ty] = layout.bar.kind.ticker;
    return {
      layout: [layout.column, layout.bar, layout.meter, layout.map].map((r) => [
        r.x,
        r.y,
        r.w,
        r.h,
      ]),
      windows: ['toolbar', 'infobar', 'demand', 'smallmap'].map((name) => {
        const win = desk.find(name);
        return win ? [win.x, win.y, win.w, win.h] : null;
      }),
      roots: desk.find('toolbar').controls.filter((c) => /^root/.test(c.name)).length,
      // the white line down the column's left edge, the ticker's black, the city clear of both
      line: at(layout.column.x, Math.min(layout.column.h - 1, 60)),
      ticker: at(layout.bar.x + tx + 20, layout.bar.y + ty + 8),
      city: at(Math.floor(layout.city.w / 2), Math.floor(layout.city.h / 2)),
    };
  });
  const ok =
    JSON.stringify(got.layout) === JSON.stringify(got.windows) &&
    got.roots === 9 &&
    got.line[0] > 200 &&
    got.line[1] > 200 &&
    got.line[2] > 200 &&
    got.line[3] === 255 &&
    got.ticker.join() === '0,0,0,255' &&
    got.city[3] === 0;
  sized.push([width + ' x ' + height, ok, ok ? '' : got]);
}
check(
  sized.every(([, ok]) => ok),
  'from 640 x 480 up to 3840 x 2160 and back the frame’s pieces are where the rule puts them, drawn there, and the city’s part is clear',
  sized.filter(([, ok]) => !ok),
);
await p.setViewportSize({ width: 1280, height: 800 });
await p.waitForFunction(() => window.sc3kui.desk.w === 1280, null, { timeout: 10000 });
await frame();

// ----- 2. the toolbar -----
// the buttons the page has a tool for, or does at once, by root
const LIVE = {
  // trees, the four terrain tools and demolish
  1: ['2001', '2002', '2003', '2004', '2005', '2006'],
  2: ['3001', '3002', '3003', '3004', '3005', '3006', '3007', '3008'],
  3: ['4001', '4002', '4004', '4005', '4007', '4009', '400a'],
  // with the three building windows
  4: ['5001', '5002', '5003', '5009', '500a', '500b'],
  // with Landmarks and Rewards
  5: ['6002', '6003', '6004', '6006', '6008', '6009', '600a'],
  // View Snapshots and Take Snapshot, the Budget window, the Neighbors Map, Ordinances and View
  // Data (their windows)
  7: ['8010', '8011', '8001', '8005', '8002', '8004'],
  // Preferences, City Options and New City, Save City, Save As, Load and Exit
  8: ['9001', '900a', '9002', '9006', '9003', '9004', '9005'],
  // Emergency with no emergency on: the warning siren and Start Disaster (Go To Disaster and the
  // three dispatch tools wait for one: tests/game-emergency.mjs)
  9: ['a002', 'a005'],
};
const COUNT = { 1: 6, 2: 8, 3: 7, 4: 6, 5: 7, 7: 7, 8: 7, 9: 6 };
const menus = [];
for (const number of [1, 2, 3, 4, 5, 7, 8, 9]) {
  const root = await click('toolbar', 'root' + number);
  const open = (await now()).bar.open;
  const tools = (await piece('toolbar')).controls.filter((c) => /^tool/.test(c.name));
  const live = tools.filter((c) => !c.disabled).map((c) => c.name.slice(4));
  const column = await piece('toolbar');
  const ok =
    open === number &&
    tools.length === COUNT[number] &&
    live.join() === LIVE[number].join() &&
    tools.every(
      (c) =>
        c.tip &&
        c.x === column.x &&
        c.w === 36 &&
        c.h === 36 &&
        c.y >= 0 &&
        c.y + c.h <= column.y + column.h,
    ) &&
    !!root.tip;
  await click('toolbar', 'root' + number);
  const shut = (await now()).bar.open === 0;
  menus.push([number, ok && shut, ok && shut ? '' : [open, tools.length, live, shut]]);
}
check(
  menus.every(([, ok]) => ok),
  'each root opens its menu: the game’s count of buttons, each with a tip, the ones with a tool live and the rest grey; a second click shuts it',
  menus.filter(([, ok]) => !ok),
);
const meet = await control('toolbar', 'root6');
await p.mouse.click(...middle(meet));
await frame();
const meetOpen = await piece('meet');
check(
  !meet.disabled && !!meet.tip && (await now()).bar.open === 0 && !!meetOpen,
  'Meet opens the Meet window and says what it is (tests/game-meet.mjs has the window)',
  [meet.disabled, meet.tip, !!meetOpen],
);
await p.evaluate(() => window.sc3kui.desk.find('meet').shut());

// ----- 3. tools through the toolbar -----
// level dry empty land with nothing on it, 12 x 6, and the view on it
const spot = await p.evaluate(() => {
  const s = window.sc3k;
  const editor = s.editor;
  for (let y = 40; y < s.city.N - 20; y++) {
    for (let x = 40; x < s.city.N - 20; x++) {
      let ok = true;
      for (let dy = 0; dy < 6 && ok; dy++) {
        for (let dx = 0; dx < 12 && ok; dx++) {
          ok =
            editor.canZone(x + dx, y + dy) &&
            !s.city.zoneAt(x + dx, y + dy) &&
            editor.canPlant(x + dx, y + dy) &&
            s.city.landAt(x + dx, y + dy) === s.city.landAt(x, y);
        }
      }
      if (ok) {
        centreInFrame(x + 6, y + 3);
        return [x, y];
      }
    }
  }
  return null;
});
await frame();
// where a tile is on the page
const at = (x, y) =>
  p.evaluate(
    ([tx, ty]) => {
      const s = window.sc3k;
      const [px, py] = s.scene.tileToScreen(tx, ty);
      return [px - s.cam.x, py - s.cam.y];
    },
    [x, y],
  );
const start = await now();
await click('toolbar', 'root3');
const roadButton = await click('toolbar', 'tool4001');
const picked = await now();
check(
  picked.tool === 'road' &&
    picked.tip &&
    picked.tip.x + picked.tip.w === roadButton.x - 3 &&
    picked.tip.h === 16 &&
    picked.tip.y === roadButton.y + (roadButton.h - 16) / 2,
  'Transportation, then its first button: the road tool is in hand; the tip’s box is 16 tall, 3 left of the button and centred on it',
  [picked.tool, picked.tip, roadButton.x, roadButton.y],
);
const roadFrom = await at(spot[0], spot[1]);
const roadTo = await at(spot[0] + 8, spot[1]);
await p.mouse.move(...roadFrom);
const over = await now();
await p.mouse.click(...roadFrom);
await p.mouse.move(...roadTo, { steps: 6 });
await frame();
const stretch = await now();
await p.mouse.click(...roadTo);
await frame();
const laid = await now();
const roadTiles = await p.evaluate(([x, y]) => {
  let n = 0;
  for (let dx = 0; dx <= 8; dx++) {
    n += window.sc3k.editor.pieceAt(x + dx, y) ? 1 : 0;
  }
  return n;
}, spot);
check(
  over.pointer === 'road' &&
    over.tag &&
    stretch.tag &&
    stretch.tag.text === '$' + stretch.cost &&
    stretch.cost > over.cost &&
    stretch.tag.x === Math.floor(roadTo[0]) + 10 &&
    stretch.tag.y === Math.floor(roadTo[1]) + 45 &&
    roadTiles === 9 &&
    laid.funds === start.funds - stretch.cost &&
    laid.tool === 'road',
  'a road by two clicks: its price beside the pointer on the way (10 right, 45 below), 9 tiles laid, the funds less by the price, the tool still in hand',
  [over.tag, stretch.tag, stretch.cost, roadTiles, start.funds - laid.funds, roadTo],
);
// a stretch the city cannot pay for: red, and its price stays beside the pointer as the game's
// does, so the refusal shows why; letting go lays nothing
const fundsWere = laid.funds;
await p.evaluate(() => {
  window.sc3k.city.funds = 22;
});
const poorFrom = await at(spot[0], spot[1] + 2);
const poorTo = await at(spot[0] + 8, spot[1] + 2);
await p.mouse.click(...poorFrom);
await p.mouse.move(...poorTo, { steps: 6 });
await frame();
const poor = await now();
const poorWhy = await p.evaluate(() => window.sc3k.preview && window.sc3k.preview.why);
await p.mouse.click(...poorTo);
await frame();
const poorLaid = await p.evaluate(([x, y]) => {
  let n = 0;
  for (let dx = 0; dx <= 8; dx++) {
    n += window.sc3k.editor.pieceAt(x + dx, y + 2) ? 1 : 0;
  }
  return [n, window.sc3k.city.funds];
}, spot);
await p.evaluate((f) => {
  window.sc3k.city.funds = f;
}, fundsWere);
check(
  poor.tag &&
    poor.tag.text === '$' + poor.cost &&
    poor.cost > 22 &&
    /^not enough money/.test(poorWhy) &&
    poorLaid[0] === 0 &&
    poorLaid[1] === 22,
  'a road the city cannot pay for: its price still beside the pointer, refused for money, nothing laid',
  [poor.tag, poor.cost, poorWhy, poorLaid],
);
await click('toolbar', 'root5');
await click('toolbar', 'tool6002');
const policeList = (await now()).bar.list;
const stationAt = await at(spot[0] + 4, spot[1] + 3);
await p.mouse.move(...stationAt);
const stationPrice = (await now()).cost;
await p.mouse.click(...stationAt);
await frame();
const station = await p.evaluate(([x, y]) => {
  const building = window.sc3k.editor.buildingAt(x + 4, y + 3);
  return building ? building.fam : 0;
}, spot);
const built = await now();
check(
  policeList &&
    policeList.length === 2 &&
    station === 13130 &&
    stationPrice > 0 &&
    built.funds === laid.funds - stationPrice &&
    built.bar.list === null,
  'Civic, Police: its list has two names, a click on the city builds the police station for its price and the list is put away',
  [policeList, station, stationPrice, laid.funds - built.funds, built.bar.list],
);
// the Parks list, as the film has it
const parksId = await p.evaluate(() =>
  rootOf(5).menu.buttons.find((id) => {
    const list = buttonOf(id).list;
    return list && list.buttons.length === 8;
  }),
);
const parksButton = await click('toolbar', 'tool' + parksId.toString(16));
const parksList = await piece('toollist');
const listColumn = await piece('toolbar');
const pond = parksList.controls[3];
await p.mouse.move(...middle(pond));
await frame();
const listLook = await p.evaluate(
  ([x, y, w, h, rowY]) => {
    const desk = window.sc3kui.desk;
    desk.draw();
    const g = desk.layer.getContext('2d');
    const at = (px, py) =>
      Array.from(g.getImageData(px, py, 1, 1).data)
        .slice(0, 3)
        .join();
    return {
      fill: at(x + w - 3, y + 3),
      light: [at(x, y), at(x + 5, y), at(x, y + 5)],
      dark: [at(x + w - 1, y + h - 1), at(x + w - 1, y + 5), at(x + 5, y + h - 1)],
      hot: [at(x + 3, rowY + 1), at(x + w - 4, rowY + 14)],
      beside: [at(x + 2, rowY + 1), at(x + 3, rowY), at(x + w - 3, rowY + 14)],
      ticked: toolbarNow().ticked,
    };
  },
  [parksList.x, parksList.y, parksList.w, parksList.h, pond.y],
);
check(
  parksList.w === 78 &&
    parksList.h === 132 &&
    parksList.x + parksList.w === listColumn.x + 1 &&
    parksList.y === parksButton.y - 1 &&
    listLook.fill === '73,103,149' &&
    listLook.light.every((c) => c === '129,159,205') &&
    listLook.dark.every((c) => c === '17,47,93') &&
    listLook.hot.every((c) => c === '0,0,255') &&
    listLook.beside.every((c) => c === '73,103,149') &&
    listLook.ticked === 0,
  'Civic, Parks: the list is the film’s: 78 x 132 with its dark edge on the column’s first pixel and its first row level with the button, the file’s blue with a lighter and a darker edge, the row under the pointer bright blue, the tick by the first park',
  [parksList.x, parksList.y, parksList.w, parksList.h, listColumn.x, parksButton.y, listLook],
);
await p.mouse.click(...middle(pond));
await frame();
const pondInHand = (await now()).hand;
await click('toolbar', 'tool' + parksId.toString(16));
const reopened = await now();
await click('toolbar', 'tool' + parksId.toString(16));
check(
  pondInHand === 0x22ff05ea && reopened.bar.ticked === 3 && reopened.hand === 0x22ff05ea,
  'the fourth park taken from the list is in hand, and the tick is by it when the list opens again',
  [pondInHand, reopened.bar.ticked, reopened.hand],
);
// dense residential, from the list
await click('toolbar', 'root2');
await click('toolbar', 'tool3001');
const denseItem = await control('toollist', 'item3');
await p.mouse.click(...middle(denseItem));
await frame();
const zoneFrom = await at(spot[0], spot[1] + 1);
const zoneTo = await at(spot[0] + 2, spot[1] + 2);
await p.mouse.click(...zoneFrom);
await p.mouse.move(...zoneTo, { steps: 4 });
await p.mouse.click(...zoneTo);
await frame();
const zoned = await p.evaluate(([x, y]) => {
  const codes = [];
  for (let dy = 1; dy <= 2; dy++) {
    for (let dx = 0; dx <= 2; dx++) {
      codes.push(window.sc3k.city.zoneAt(x + dx, y + dy));
    }
  }
  return codes;
}, spot);
const afterZone = await now();
check(
  afterZone.tool === 'zone' &&
    zoned.every((code) => code === 3) &&
    afterZone.pointer === 'zone res high cursor',
  'Zone, Residential, the list’s third name: six tiles zoned dense residential, under the game’s pointer for it',
  [afterZone.tool, zoned, afterZone.pointer],
);
// the bulldozer takes the road's last tile up
await click('toolbar', 'tool3008');
const lastTile = await at(spot[0] + 8, spot[1]);
await p.mouse.click(...lastTile);
await frame();
const gone = await p.evaluate(([x, y]) => !window.sc3k.editor.pieceAt(x + 8, y), spot);
check(
  gone && (await now()).tool === 'bulldoze',
  'Demolish, in the Zone menu as in every other: a click takes the road’s last tile up',
  gone,
);
// over a building the bulldozer marks the whole of it, picture and tiles, as the game does
const dozed = await p.evaluate(
  ([x, y]) =>
    new Promise((done) => {
      const s = window.sc3k;
      const building = s.editor.buildingAt(x + 4, y + 3);
      const seen = s.visible.find((one) => one.item.ref === building);
      const view = document.getElementById('view');
      const g = view.getContext('2d');
      const k = view.width / view.clientWidth;
      const box = [
        Math.round(seen.r.x - s.cam.x + seen.r.w / 4),
        Math.round(seen.r.y - s.cam.y + seen.r.h / 2),
        Math.round(seen.r.w / 2),
        Math.round(seen.r.h / 4),
      ];
      const mean = () => {
        const data = g.getImageData(...box).data;
        const sum = [0, 0, 0];
        for (let i = 0; i < data.length; i += 4) {
          sum[0] += data[i];
          sum[1] += data[i + 1];
          sum[2] += data[i + 2];
        }
        return sum.map((part) => Math.round(part / (data.length / 4)));
      };
      const [px, py] = s.scene.tileToScreen(building.x, building.y);
      done({
        size: [building.w || 1, building.d || 1],
        at: [(px - s.cam.x) / k, (py - s.cam.y) / k + 4],
        box,
        plain: mean(),
        each: s.editor.special('Demolish'),
      });
    }),
  spot,
);
await p.mouse.move(...dozed.at);
await frame();
await frame();
const dozing = await p.evaluate(
  ([x, y, box]) => {
    const s = window.sc3k;
    const building = s.editor.buildingAt(x + 4, y + 3);
    const data = document
      .getElementById('view')
      .getContext('2d')
      .getImageData(...box).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      sum[0] += data[i];
      sum[1] += data[i + 1];
      sum[2] += data[i + 2];
    }
    const preview = s.preview;
    return {
      tiles: preview ? preview.fills[0].tiles.length : 0,
      cost: preview ? preview.cost : 0,
      marked: preview && preview.marks ? s.visible.filter(preview.marks).length : 0,
      its: !!(preview && preview.marks && s.visible.find(preview.marks).item.ref === building),
      tinted: sum.map((part) => Math.round(part / (data.length / 4))),
    };
  },
  [spot[0], spot[1], dozed.box],
);
const lot = dozed.size[0] * dozed.size[1];
check(
  lot > 1 &&
    dozing.tiles === lot &&
    dozing.cost === lot * dozed.each &&
    dozing.marked === 1 &&
    dozing.its &&
    dozing.tinted[2] - dozing.tinted[0] > dozed.plain[2] - dozed.plain[0] + 30,
  'the bulldozer over the police station marks all of it: every tile of its lot, its price for each, and its picture washed teal',
  [dozed, dozing],
);
// pipes go under the ground; Esc puts the tool away and comes back up
await click('toolbar', 'root4');
await click('toolbar', 'tool5003');
const piping = await now();
await p.keyboard.press('Escape');
await frame();
const away = await now();
check(
  piping.tool === 'pipe' && piping.under && away.tool === 'query' && away.hand === 0 && !away.under,
  'Utilities, pipes: the view goes under the ground; Esc puts the tool away and the view comes back up',
  [piping.tool, piping.under, away.tool, away.under],
);
// the Subway Station is put down in the view it is picked in, on the surface or in the subway's,
// and goes back up only from the pipes' (SIMGEOM.DLL 0x10009c2b); the tube goes under the ground.
// A click on the subway's button picks up the item its tick is by.
const viewNow = () =>
  p.evaluate(() => ({
    tool: window.sc3k.tool,
    kind: window.sc3k.subwayKind,
    under: window.sc3k.under,
    view: window.sc3k.under ? window.sc3k.underKind : '',
  }));
const subwayButton = async () => {
  if (!(await control('toolbar', 'tool4007'))) {
    await click('toolbar', 'root3');
  }
  await click('toolbar', 'tool4007');
  return viewNow();
};
const subwayItem = async (n) => {
  const list = await piece('toollist');
  if (!list || !list.controls.some((c) => c.name === 'item' + n)) {
    await subwayButton();
  }
  const item = await control('toollist', 'item' + n);
  await p.mouse.click(...middle(item));
  await frame();
  return viewNow();
};
const tubeDown = await subwayItem(1);
const stationDown = await subwayItem(2);
await p.keyboard.press('Escape');
await frame();
const stationUp = await subwayButton();
await p.keyboard.press('Escape');
await frame();
if (!(await control('toolbar', 'tool5003'))) {
  await click('toolbar', 'root4');
}
await click('toolbar', 'tool5003');
const piped = await viewNow();
const stationFromPipes = await subwayButton();
await p.keyboard.press('Escape');
await frame();
check(
  tubeDown.tool === 'subway' &&
    tubeDown.kind === 0 &&
    tubeDown.view === 'subway' &&
    stationDown.kind === 12360 &&
    stationDown.view === 'subway' &&
    stationUp.kind === 12360 &&
    !stationUp.under &&
    piped.view === 'pipes' &&
    stationFromPipes.kind === 12360 &&
    !stationFromPipes.under,
  'Transportation, subway: the tube goes under the ground; the station stays in the view it is picked in (the subway’s, or the surface) and leaves only the pipes’ view',
  [tubeDown, stationDown, stationUp, piped, stationFromPipes],
);

const fileOf = (page) =>
  page.evaluate(() => {
    const s = window.sc3k;
    return [s.city.funds, Array.from(s.city.toFile())];
  });
// the city as the toolbar's edits left it, before the clock runs: for the two pages agreeing
const [gameFunds, gameFile] = await fileOf(p);

// ----- 4. pointers -----
await p.mouse.move(...(await at(spot[0] + 6, spot[1] + 5)));
const overCity = (await now()).pointer;
const column = await piece('toolbar');
await p.mouse.move(column.x + 60, column.y + column.h - 40);
const overFrame = (await now()).pointer;
const cursor = await p.evaluate(() => document.getElementById('view').style.cursor);
check(
  overCity === 'center cursor' &&
    overFrame === 'arrow' &&
    /^(image-set\()?url\("data:image\/png/.test(cursor),
  'the game’s pointers: the small cross over the city with no tool in hand, the arrow over the frame, given to the browser as a picture',
  [overCity, overFrame, cursor.slice(0, 40)],
);

// ----- 5. keys -----
await p.mouse.move(...(await at(spot[0] + 6, spot[1] + 5)));
const keyed = {};
for (const [name, key] of [
  ['road', 'r'],
  ['highway', 'Shift+R'],
  ['police', 'p'],
  ['bulldoze', 'b'],
]) {
  await p.keyboard.press(key);
  const got = await now();
  keyed[name] = [got.tool, got.hand.toString(16), got.pointer];
}
await p.keyboard.press('Escape');
keyed.esc = (await now()).tool;
check(
  keyed.road.join() === 'road,c2b5de77,road' &&
    keyed.highway.join() === 'highway,42b5de86,avenue' &&
    keyed.police.join() === 'building,42ff052f,police cursor' &&
    keyed.bulldoze.join() === 'bulldoze,e3166801,demolish clear cursor' &&
    keyed.esc === 'query',
  'R the road, Shift + R the highway, P the police station, B the bulldozer, each with its pointer at once; Esc puts the tool away',
  keyed,
);
// Ctrl lends Query and Alt the bulldozer for as long as they are held: with the road in hand,
// then with nothing in hand
const lentNow = async () => {
  await frame();
  const got = await now();
  return [got.tool, got.hand.toString(16), got.pointer, await p.evaluate(() => asking())].join();
};
const lent = {};
await p.keyboard.press('r');
await p.keyboard.down('Control');
lent.ctrl = await lentNow();
await p.keyboard.up('Control');
lent.after = await lentNow();
await p.keyboard.down('Alt');
lent.alt = await lentNow();
await p.keyboard.up('Alt');
lent.afterAlt = await lentNow();
await p.keyboard.press('Escape');
await p.keyboard.down('Control');
lent.bare = await lentNow();
await p.keyboard.up('Control');
lent.bareAfter = await lentNow();
check(
  lent.ctrl === 'query,0,query cursor,true' &&
    lent.after === 'road,c2b5de77,road,false' &&
    lent.alt === 'bulldoze,e3166801,demolish clear cursor,false' &&
    lent.afterAlt === 'road,c2b5de77,road,false' &&
    lent.bare === 'query,0,query cursor,true' &&
    lent.bareAfter === 'query,0,center cursor,false',
  'Ctrl lends Query and Alt the bulldozer for as long as the key is held, and the road comes back; with nothing in hand Ctrl lends Query and gives back nothing',
  lent,
);
const clockKeys = [];
for (const key of ['/', '.', '.', '.', ',', '/', '/']) {
  await p.keyboard.press(key);
  clockKeys.push((await now()).speed);
}
await p.keyboard.press('/');
check(
  clockKeys.join() === '2,3,4,4,3,0,3',
  '/ starts the clock at the speed it had, . and , make it faster and slower up to the fourth speed, / pauses and goes on',
  clockKeys,
);
const views = [];
for (const key of ['1', '5', '3', 'PageDown', 'PageUp']) {
  await p.keyboard.press(key);
  const got = await now();
  views.push(got.zoom + ':' + got.rot);
}
check(
  views.join() === '0:0,4:0,2:0,2:1,2:0',
  '1 to 5 are the five zooms, Page Down and Page Up turn the map',
  views,
);
const target = await at(spot[0] + 1, spot[1] + 1);
await p.mouse.move(...target);
await p.keyboard.press('Space');
await frame();
const centred = await p.evaluate(([x, y]) => {
  const s = window.sc3k;
  const desk = window.sc3kui.desk;
  const city = frameLayout(desk.w, desk.h).city;
  const [px, py] = s.scene.tileToScreen(x + 1, y + 1);
  return [px - s.cam.x - city.w / 2, py - s.cam.y - city.h / 2];
}, spot);
check(
  Math.abs(centred[0]) <= 2 && Math.abs(centred[1]) <= 2,
  'Space brings the place under the pointer to the middle of the city’s part of the screen',
  centred,
);

// ----- 6. the information bar and the meter -----
const said = await p.evaluate(() => {
  const s = window.sc3k;
  return {
    bar: barNow(),
    name: s.name,
    pop: s.sim.shown === undefined ? s.sim.stats.pop : s.sim.shown,
    funds: s.city.funds,
    bars: [s.sim.bars.r, s.sim.bars.c, s.sim.bars.i].map((v) => Math.round(v * 16)),
  };
});
check(
  said.bar.name === said.name &&
    / /.test(said.bar.pop) &&
    said.bar.pop.endsWith(' ' + said.pop.toLocaleString('en-US')) &&
    said.bar.pop.length > String(said.pop.toLocaleString('en-US')).length + 2 &&
    said.bar.funds === '$' + said.funds.toLocaleString('en-US') &&
    /^\d+\/\d+\/\d{4}$/.test(said.bar.date) &&
    said.bar.demand.join() === said.bars.join(),
  'the bar says the city’s name, the game’s word and the population, the funds in the game’s money, the date; the meter’s rows are the simulation’s demand',
  said,
);
// the meter's letters R, C and I between its two sets of tracks, as on film (Longplay #1, parts
// 3, 10 and 20): the panel's rows 52 to 60, # where the film has the navy ink
const FILM_LETTERS = [
  '...######......####......##...',
  '...##...##....##..##.....##...',
  '...##...##...##..........##...',
  '...##...##...##..........##...',
  '...######....##..........##...',
  '...##..##....##..........##...',
  '...##...##...##..........##...',
  '...##...##....##..##.....##...',
  '...##....##....####......##...',
];
const letters = await p.evaluate((width) => {
  const desk = window.sc3kui.desk;
  desk.draw();
  const { x, y } = frameLayout(desk.w, desk.h).meter;
  const data = desk.layer.getContext('2d').getImageData(x, y + 52, width, 9).data;
  const rows = [];
  for (let row = 0; row < 9; row++) {
    let line = '';
    for (let col = 0; col < width; col++) {
      const i = (row * width + col) * 4;
      line += data[i] === 0x31 && data[i + 1] === 0x34 && data[i + 2] === 0x7b ? '#' : '.';
    }
    rows.push(line);
  }
  return { rows, said: barNow().letters };
}, FILM_LETTERS[0].length);
check(
  letters.said === 'RCI' && letters.rows.join() === FILM_LETTERS.join(),
  'the meter shows the game’s letters R, C and I between its two sets of tracks, to the pixel as on film',
  letters,
);
const speeds = [];
for (const name of ['play', 'speed4', 'speed1', 'pause']) {
  const spot_ = await click('infobar', name);
  speeds.push([(await now()).speed, !!spot_.tip]);
}
check(
  speeds.map(([speed]) => speed).join() === '3,4,1,0' && speeds.every(([, tip]) => tip),
  'play goes on at the speed it had, the lights are the four speeds, pause stops the clock; each has a tip',
  speeds,
);
// the round question mark is the game's Query tool: with the road in hand, a click on it puts
// the road away and Query is in hand; the button is a push button and is not shown down
await p.keyboard.press('r');
await frame();
const withRoad = await now();
const queryButton = await click('infobar', 'query');
const asked = await now();
asked.asking = await p.evaluate(() => asking());
await p.mouse.move(...(await at(spot[0] + 6, spot[1] + 5)));
asked.over = (await now()).pointer;
await p.keyboard.press('Escape');
await frame();
asked.away = (await now()).pointer;
const queryAfter = await control('infobar', 'query');
const queryTip = await p.evaluate(() => window.sc3kui.desk.paint.art.text('sc3stringsgui', 0x3c));
check(
  withRoad.tool === 'road' &&
    !queryButton.disabled &&
    !!queryTip &&
    queryButton.tip === queryTip &&
    asked.tool === 'query' &&
    asked.hand === 0 &&
    asked.asking &&
    asked.over === 'query cursor' &&
    asked.away === 'center cursor' &&
    !queryAfter.on,
  'the bar’s question mark is live with the game’s tip for Query: a click puts the road away and takes Query up, its pointer over the city, and the button does not stay down; Esc puts Query away',
  [withRoad.tool, queryButton, asked],
);
await p.keyboard.press('/');
await p.keyboard.press('.');
await p.keyboard.press('.');
const dateBefore = (await p.evaluate(() => barNow())).date;
await p.waitForFunction((was) => barNow().date !== was, dateBefore, { timeout: 20000 });
const drawnBefore = await p.evaluate(() => window.sc3kui.desk.drawn);
await p.waitForFunction((was) => window.sc3kui.desk.drawn > was, drawnBefore, { timeout: 20000 });
await p.keyboard.press('/');
check(true, 'with the clock running the bar’s date moves and the frame is drawn again');

// ----- 7. the small map -----
const mapMoves = [];
for (const name of ['zoomin', 'zoomin', 'zoomout', 'turnright', 'turnleft']) {
  await click('smallmap', name);
  const got = await now();
  mapMoves.push(got.zoom + ':' + got.rot);
}
const atEnd = (await control('smallmap', 'zoomin')).disabled;
await click('smallmap', 'zoomout');
const notAtEnd = (await control('smallmap', 'zoomin')).disabled;
check(
  mapMoves.join() === '3:0,4:0,3:0,3:1,3:0' && !atEnd && !notAtEnd,
  'the small map’s buttons zoom in and out and turn the view',
  [mapMoves, atEnd, notAtEnd],
);
await p.keyboard.press('5');
await frame();
const greyIn = (await control('smallmap', 'zoomin')).disabled;
await p.keyboard.press('1');
await frame();
const greyOut = (await control('smallmap', 'zoomout')).disabled;
await p.keyboard.press('3');
await frame();
check(greyIn && greyOut, 'zoom in is grey at the nearest zoom and zoom out at the farthest', [
  greyIn,
  greyOut,
]);
const map = await control('smallmap', 'map');
const outlineBefore = await p.evaluate(() => viewOutline());
await p.mouse.click(map.x + 40, map.y + 60);
await frame();
const outlineAfter = await p.evaluate(() => viewOutline());
check(
  outlineBefore &&
    outlineAfter &&
    Math.abs(outlineAfter[0] + outlineAfter[2] / 2 - 40) <= 2 &&
    Math.abs(outlineAfter[1] + outlineAfter[3] / 2 - 60) <= 2 &&
    outlineAfter[2] > 3 &&
    outlineAfter[3] > 3,
  'a click on the small map goes there: the outline of the screen is then round that point',
  [outlineBefore, outlineAfter],
);
// the map is the main view made smaller, the same way round: from every side the corner of the
// city that is leftmost on the screen is leftmost on the map, and so for the other three
const sides = await p.evaluate(() => {
  const s = window.sc3k;
  const N = s.city.N;
  const corners = [
    [0, 0],
    [N - 1, 0],
    [0, N - 1],
    [N - 1, N - 1],
  ];
  // which corner has the least and the most of a coordinate
  const ends = (points, axis) => {
    const order = points.map((point, index) => [point[axis], index]).sort((a, b) => a[0] - b[0]);
    return [order[0][1], order[3][1]];
  };
  const wrong = [];
  const zoom = s.zoom;
  for (const rot of [0, 1, 2, 3]) {
    changeView(zoom, rot);
    const screen = corners.map(([x, y]) => s.scene.tileToScreen(x, y));
    const small = corners.map(([x, y]) => mapPoint(x, y));
    const back = corners.every(([x, y], index) => {
      const tile = mapTile(Math.round(small[index][0]), Math.round(small[index][1]));
      return tile && tile[0] === x && tile[1] === y;
    });
    if (
      String(ends(screen, 0)) !== String(ends(small, 0)) ||
      String(ends(screen, 1)) !== String(ends(small, 1)) ||
      !back
    ) {
      wrong.push([rot, screen.map((point) => point.map(Math.round)), small, back]);
    }
  }
  changeView(zoom, 0);
  return wrong;
});
check(
  sides.length === 0,
  'from each of the four sides the small map is the main view made smaller, left on the left',
  sides,
);
// a click on the left of the map shows the left of the city, one on the right its right
const shownAfter = async (mx, my) => {
  await p.mouse.click(map.x + mx, map.y + my);
  await frame();
  return p.evaluate(() => {
    const s = window.sc3k;
    const part = frameLayout(window.sc3kui.desk.w, window.sc3kui.desk.h).city;
    const N = s.city.N;
    // where the middle of the city's part of the screen is in the scene, beside the city's own
    // middle
    const middle = s.scene.tileToScreen((N - 1) / 2, (N - 1) / 2);
    return [s.cam.x + part.w / 2 - middle[0], s.cam.y + part.h / 2 - middle[1]];
  });
};
const shownLeft = await shownAfter(24, 64);
const shownRight = await shownAfter(104, 64);
const shownTop = await shownAfter(64, 24);
const shownBottom = await shownAfter(64, 104);
check(
  shownLeft[0] < -200 && shownRight[0] > 200 && shownTop[1] < -100 && shownBottom[1] > 100,
  'a click on the left of the small map shows the left of the city, on the right its right, at the top its top, at the bottom its bottom',
  [shownLeft, shownRight, shownTop, shownBottom],
);
// the cut corner of the panel belongs to the city
const panel = await piece('smallmap');
const corner = await p.evaluate(
  ([x, y]) => [window.sc3kui.desk.takes(x + 5, y + 5), window.sc3kui.desk.takes(x + 60, y + 60)],
  [panel.x, panel.y],
);
check(
  !corner[0] && corner[1],
  'the panel’s cut corner is the city’s, the rest of it the panel’s',
  corner,
);

// ----- 8. the two pages agree -----
const v = await ctx.newPage();
v.on('pageerror', (e) => errs.push('viewer: ' + String(e)));
await v.goto('http://localhost:8765/SC3JS-Viewer.html?game&still&invented');
await ready(v);
await v.evaluate(([x, y]) => {
  const s = window.sc3k;
  const stroke = (tool, from, to, set) => {
    setTool(tool);
    set();
    s.stroke = { x0: from[0], y0: from[1], x1: to[0], y1: to[1] };
    refreshPreview();
    const done = s.preview.commit();
    s.stroke = null;
    afterEdit(done.note);
  };
  const nothing = () => {};
  stroke('road', [x, y], [x + 8, y], nothing);
  stroke('building', [x + 4, y + 3], [x + 4, y + 3], () => {
    s.item = s.editor.catalogue().find((item) => item.fam === 13130);
  });
  stroke('zone', [x, y + 1], [x + 2, y + 2], () => {
    s.zoneCode = 3;
  });
  stroke('bulldoze', [x + 8, y], [x + 8, y], nothing);
}, spot);
const [viewerFunds, viewerFile] = await fileOf(v);
const sum = (bytes) => crypto.createHash('sha1').update(Buffer.from(bytes)).digest('hex');
check(
  gameFunds === viewerFunds &&
    gameFile.length === viewerFile.length &&
    sum(gameFile) === sum(viewerFile),
  'the same road, police station, zone and bulldozing done in the viewer leave the same funds and the same city file',
  [gameFunds, viewerFunds, gameFile.length, viewerFile.length],
);
await v.close();

check(errs.length === 0, 'no errors on the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
