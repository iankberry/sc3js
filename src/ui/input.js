// The pointer and the keyboard: moving the map, drawing a stretch with a tool, tooltips and keys.
import { clock } from '../app/clock.js';
import { tileUnder } from '../app/pick.js';
import { canvas, state, underView } from '../app/state.js';
import { isSticky } from '../app/tool-preview.js';
import { changeView } from '../app/view.js';
import { money } from '../edit/tables.js';
import { ZONE_NAME } from '../render/look.js';
import { viewXY } from '../render/rotation.js';
import { SOUND_EVENT } from '../sound/engine.js';
import { SOUND } from '../sound/one-shots.js';
import { toolOutcome } from '../sound/tool-sounds.js';
import { playSound, soundEvent, toolSounds } from '../app/audio.js';
import { chooseSpeed } from './clock.js';
import { sendDuster, sendSquad, sendUnit } from './disasters.js';
import { describe } from './loading.js';
import { askLinks } from './neighbor-window.js';
import { closeQuery, openQuery, queryTile, spriteHit } from './query-window.js';
import { ask } from './question.js';
import { $ } from './state.js';
import { TOOL_KEYS, afterEdit, redo, refreshPreview, saveCity, setTool, undo } from './tools.js';

// The tools that work again at each tile the pointer passes while the button is held: the terrain
// tool's raise, lower and water (the game's Landscape tools do; tools.js).
const REPEATS = { raise: true, lower: true, water: true };

// ----- input -----
let drag = null;

let spaceDown = false;

let last = null;

// The map tile under a point of the window, or null.
const tileAt = (cx, cy) => {
  const b = canvas.getBoundingClientRect();
  return tileUnder(cx - b.left, cy - b.top);
};

// The tile the tool in hand works on at a point of the window.  The bulldozer and the Highway
// tool's line take the piece of highway whose picture is there: its roadway is drawn a tile's
// diagonal above the ground it stands on, where tileAt() finds the ground behind it.  Not where
// the ground there is nearer the viewer than the piece: that is a hill in front of it.
const toolTile = (cx, cy) => {
  const ground = tileAt(cx, cy);
  const scene = state.scene;
  const byPicture = state.tool === 'bulldoze' || (state.tool === 'highway' && !state.highwayKind);
  const item = byPicture && scene && !state.under ? spriteHit(cx, cy) : null;
  if (!item || !item.tile) {
    return ground;
  }
  const view = ground ? viewXY(scene.N, scene.rot, ground[0], ground[1], false) : null;
  return view && view[0] + view[1] > item.row ? ground : item.tile;
};

// Whether two tiles (or two nulls) are the same.
const sameTile = (a, b) => (!a && !b) || (a && b && a[0] === b[0] && a[1] === b[1]);

// Shows beside the pointer what the tool in hand would do here and what it costs, or why it cannot
// be done.
function toolTip(cx, cy) {
  const tip = $('tip');
  const preview = state.preview; // the reason it cannot be done, or what it is and what it costs
  const price =
    preview && preview.cost != null
      ? preview.cost > 0
        ? money(preview.cost)
        : preview.freeNote
          ? 'free'
          : ''
      : '';
  const text = preview
    ? preview.why
      ? preview.why[0].toUpperCase() + preview.why.slice(1)
      : [preview.note, price].filter(Boolean).join('  ')
    : '';
  if (text) {
    tip.textContent = text;
    tip.className = preview.why ? 'no' : 'tag';
    tip.style.left = cx + 16 + 'px';
    tip.style.top = cy + 16 + 'px';
    tip.style.display = 'block';
  } else {
    tip.style.display = 'none';
  }
}

// the map moved under a still pointer: work out again which tile it is over
export function rehover() {
  if (state.tool === 'look' || !last) {
    return;
  }
  const tile = state.tool === 'query' ? queryTile(last.x, last.y) : toolTile(last.x, last.y);
  const stroke = state.stroke;
  // a stretch being placed keeps following the pointer
  if (stroke) {
    if (!stroke.placing || !tile) {
      return;
    }
    stroke.x1 = tile[0];
    stroke.y1 = tile[1];
  } else {
    state.hover = tile;
  }
  refreshPreview();
  toolTip(last.x, last.y);
}

// Gives up the stretch being dragged out.
function abortStroke() {
  state.stroke = null;
  state.hover = last ? toolTile(last.x, last.y) : null;
  refreshPreview();
  if (last) {
    toolTip(last.x, last.y);
  } else {
    $('tip').style.display = 'none';
  }
}

// Shows what a tool did (`done`, as a preview's commit gives it) and what it cost, and has the
// engineer ask about any line it brought to the edge of the map.
function settle(done, cost = done.cost) {
  if (done.changed) {
    afterEdit(done.note + (cost > 0 ? ' for ' + money(cost) : ''));
    // the game's sound for it: a building placed is reported by its tile and the engine finds
    // the sound; a tool's own sound is played by number
    if (done.placed) {
      soundEvent(SOUND_EVENT.placed, done.placed[0], done.placed[1]);
    } else {
      playSound(done.sound);
    }
  } else {
    refreshPreview();
    if (done.note) {
      describe(done.note);
    }
  }
  askLinks(done.ask || []);
}

// Puts the engineers' question before the player; an answer that asks something further puts that
// next.
function askEngineers(question) {
  const { text, yes, no, onYes, onNo, onOk } = question;
  const then = (done) => (done.question ? askEngineers(done.question) : settle(done));
  // the Engineer's Report that only says something: its words in the bar, and on with what follows
  if (onOk) {
    describe(text);
    const done = onOk();
    if (done.question || done.changed) {
      then(done);
    } else {
      askLinks(done.ask || []);
    }
    return;
  }
  ask([{ text, yes, no, onYes: () => then(onYes()), onNo: () => then(onNo()) }]);
}

const SLIP = 6; // a press that moves less than this many pixels is a click, not a drag

let pinch = 0;

// Connects the pointer, the wheel and the keyboard to the view and the tools.
export function listenForInput() {
  canvas.addEventListener('pointerdown', (event) => {
    $('tip').style.display = 'none';
    $('tip').className = '';
    // the right button gives up the stretch
    if (state.stroke && event.button === 2) {
      last = { x: event.clientX, y: event.clientY };
      abortStroke();
      return;
    }
    if (state.tool === 'look' || event.button !== 0 || spaceDown || !state.scene) {
      drag = { x: event.clientX, y: event.clientY, cx: state.cam.x, cy: state.cam.y };
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add('drag');
      return;
    }
    // a click asks
    if (state.tool === 'query') {
      const tile = queryTile(event.clientX, event.clientY);
      if (tile) {
        openQuery(tile[0], tile[1]);
        soundEvent(SOUND_EVENT.queried, tile[0], tile[1]);
      }
      return;
    }
    const tile = toolTile(event.clientX, event.clientY);
    // a click sends a fire unit
    if (state.tool === 'dispatch') {
      if (tile) {
        sendUnit(tile[0], tile[1]);
      }
      return;
    }
    // a click sends a police unit
    if (state.tool === 'police') {
      if (tile) {
        sendSquad(tile[0], tile[1]);
      }
      return;
    }
    // a click sends a crop duster
    if (state.tool === 'duster') {
      if (tile) {
        const b = canvas.getBoundingClientRect();
        sendDuster(tile[0], tile[1], event.clientX - b.left, event.clientY - b.top);
      }
      return;
    }
    const stroke = state.stroke;
    // the second click
    if (stroke && stroke.placing) {
      if (tile) {
        stroke.x1 = tile[0];
        stroke.y1 = tile[1];
        refreshPreview();
      }
      stroke.closing = true;
      canvas.setPointerCapture(event.pointerId);
      toolTip(event.clientX, event.clientY);
      return;
    }
    if (!tile) {
      return;
    }
    state.stroke = {
      x0: tile[0],
      y0: tile[1],
      x1: tile[0],
      y1: tile[1],
      px: event.clientX,
      py: event.clientY,
      placing: false,
      closing: false,
    };
    canvas.setPointerCapture(event.pointerId);
    refreshPreview();
    toolTip(event.clientX, event.clientY);
  });
  canvas.addEventListener('pointerup', (event) => {
    if (drag) {
      drag = null;
      canvas.classList.remove('drag');
      return;
    }
    const stroke = state.stroke;
    if (!stroke || event.button !== 0) {
      return;
    }
    if (stroke.placing) {
      if (!stroke.closing) {
        return;
      }
    } else if (
      isSticky(state.tool) &&
      (Math.hypot(event.clientX - stroke.px, event.clientY - stroke.py) <= SLIP ||
        (stroke.x1 === stroke.x0 && stroke.y1 === stroke.y0))
    ) {
      // a click, not a drag: the stretch now follows the pointer
      stroke.placing = true;
      stroke.x1 = stroke.x0;
      stroke.y1 = stroke.y0;
      refreshPreview();
      toolTip(event.clientX, event.clientY);
      return;
    }
    const preview = state.preview;
    state.stroke = null;
    state.hover = [stroke.x1, stroke.y1];
    const done = preview ? preview.commit() : { changed: false, note: '' };
    if (done.held) {
      // a tool that holds its sound (Raise, Lower, Place Water, Plant Trees): the viewer works it
      // once a click, and sends what the game sends where the button comes up
      const afford = (cost) => !state.editor || state.editor.afford(cost);
      toolSounds(done.held, 'end', toolOutcome(preview, done, afford));
    } else if (preview && preview.why && !done.changed && !done.question) {
      // a click where the tool's tip said it could not be done: the game's error sound, the one
      // for no money where that was the reason
      const broke = preview.cost > 0 && state.editor && !state.editor.afford(preview.cost);
      playSound(broke ? SOUND.noMoney : SOUND.error);
    }
    if (done.question) {
      // the engineers ask first (a tunnel, a bridge): the answer does the work, or asks further
      // (the tunnel after its line's bridge)
      refreshPreview();
      askEngineers(done.question);
    } else {
      settle(done, preview ? preview.cost : null);
    }
    toolTip(event.clientX, event.clientY);
  });
  canvas.addEventListener('pointercancel', () => {
    drag = null;
    canvas.classList.remove('drag');
    state.stroke = null;
    refreshPreview();
  });
  // so the right button can drag the map while a tool is out
  canvas.addEventListener('contextmenu', (event) => {
    if (state.tool !== 'look') {
      event.preventDefault();
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    // pointer positions come in half pixels on Retina screens
    if (drag) {
      state.cam.x = Math.round(drag.cx - (event.clientX - drag.x));
      state.cam.y = Math.round(drag.cy - (event.clientY - drag.y));
      state.dirty = true;
      return;
    }
    last = { x: event.clientX, y: event.clientY };
    if (state.tool !== 'look') {
      if (state.tool === 'query') {
        const was = state.qb;
        const tile = queryTile(event.clientX, event.clientY);
        if (was !== state.qb || !sameTile(tile, state.hover)) {
          state.hover = tile;
          refreshPreview();
        }
        toolTip(event.clientX, event.clientY);
        return;
      }
      const tile = toolTile(event.clientX, event.clientY);
      const stroke = state.stroke;
      if (stroke) {
        if (tile && (tile[0] !== stroke.x1 || tile[1] !== stroke.y1)) {
          if (REPEATS[state.tool]) {
            // Raise, Lower and Place Water work on each tile the pointer passes with the button
            // held, as the game's do (app/tool-preview.js terrainPreview), and once more where it
            // comes up
            stroke.x0 = tile[0];
            stroke.y0 = tile[1];
          }
          stroke.x1 = tile[0];
          stroke.y1 = tile[1];
          refreshPreview();
          if (REPEATS[state.tool] && state.preview) {
            const done = state.preview.commit();
            if (done.changed) {
              settle(done, state.preview.cost);
            }
          }
        }
      } else if (!sameTile(tile, state.hover)) {
        state.hover = tile;
        refreshPreview();
      }
      toolTip(event.clientX, event.clientY);
      return;
    }
    const box = canvas.getBoundingClientRect();
    const px = event.clientX - box.left + state.cam.x;
    const py = event.clientY - box.top + state.cam.y;
    let hit = null;
    for (let i = state.visible.length - 1; i >= 0; i--) {
      const r = state.visible[i].r;
      if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) {
        hit = state.visible[i].item;
        break;
      }
    }
    const tip = $('tip');
    let text = hit ? (hit.label ? hit.label + '  (' + hit.name + ')' : hit.name) : '';
    if (!hit && state.scene && state.zones && !state.under) {
      const [tx, ty] = state.scene.screenToTile(px, py);
      text = ZONE_NAME[state.scene.zoneAtTile(tx, ty)] || '';
    }
    // the game's own words
    if (!hit && underView() === 'pipes' && state.sim && state.sim.ready) {
      const tile = tileAt(event.clientX, event.clientY);
      const w = tile ? state.sim.watered[tile[1] * state.city.N + tile[0]] : 0;
      const used =
        tile &&
        (state.editor.buildingAt(tile[0], tile[1]) ||
          ZONE_NAME[state.city.zoneAt(tile[0], tile[1])]);
      text = w === 1 ? 'Watered' : w === 2 ? 'Insufficient water' : used ? 'Unwatered' : '';
    }
    if (text) {
      tip.className = '';
      tip.textContent = text;
      tip.style.left = event.clientX + 14 + 'px';
      tip.style.top = event.clientY + 14 + 'px';
      tip.style.display = 'block';
    } else {
      tip.style.display = 'none';
    }
  });
  canvas.addEventListener('pointerleave', () => {
    $('tip').style.display = 'none';
    last = null;
    if (!state.stroke && (state.hover || state.qb)) {
      state.hover = null;
      state.qb = null;
      refreshPreview();
    }
  });
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const box = canvas.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) {
        pinch += event.deltaY;
        if (Math.abs(pinch) > 40) {
          changeView(
            state.zoom + (pinch < 0 ? 1 : -1),
            state.rot,
            event.clientX - box.left,
            event.clientY - box.top,
          );
          pinch = 0;
        }
      } else {
        state.cam.x += Math.round(event.deltaX);
        state.cam.y += Math.round(event.deltaY);
        state.dirty = true;
        rehover();
      }
    },
    { passive: false },
  );
  canvas.addEventListener('dblclick', (event) => {
    if (state.tool !== 'look') {
      return;
    }
    const box = canvas.getBoundingClientRect();
    changeView(state.zoom + 1, state.rot, event.clientX - box.left, event.clientY - box.top);
  });
  window.addEventListener('keydown', (event) => {
    const typing = event.target.tagName === 'SELECT' || event.target.tagName === 'INPUT';
    const k = event.key.toLowerCase();
    if (event.metaKey || event.ctrlKey) {
      if (k === 's') {
        event.preventDefault();
        saveCity();
      } else if (!typing && k === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if (!typing && k === 'y') {
        event.preventDefault();
        redo();
      }
      return;
    }
    if (typing) {
      if (event.key === 'Escape') {
        event.target.blur();
      }
      return;
    }
    const step = 120;
    let used = true;
    switch (event.key) {
      case '+':
      case '=':
        changeView(state.zoom + 1, state.rot);
        break;
      case '-':
      case '_':
        changeView(state.zoom - 1, state.rot);
        break;
      case 'z':
      case 'Z':
        $('zones').click();
        break;
      case 'g':
      case 'G':
        $('grid').click();
        break;
      case 'u':
      case 'U':
        $('under').click();
        break;
      case 'm':
      case 'M':
        $('moving').click();
        break;
      case 'q':
      case 'Q':
      case '[':
        changeView(state.zoom, state.rot - 1);
        break;
      case 'e':
      case 'E':
      case ']':
        changeView(state.zoom, state.rot + 1);
        break;
      case 'ArrowLeft':
        state.cam.x -= step;
        rehover();
        break;
      case 'ArrowRight':
        state.cam.x += step;
        rehover();
        break;
      case 'ArrowUp':
        state.cam.y -= step;
        rehover();
        break;
      case 'ArrowDown':
        state.cam.y += step;
        rehover();
        break;
      // first the Query window, then the tool
      case 'Escape':
        if (state.stroke) {
          abortStroke();
        } else if (state.query) {
          closeQuery();
        } else {
          setTool('look');
        }
        break;
      case 'p':
      case 'P':
        chooseSpeed(state.speed ? 0 : clock.resume, true);
        break;
      case ' ':
        spaceDown = true;
        canvas.classList.add('pan');
        break;
      case '1':
      case '2':
      case '3':
      case '4':
      case '5':
      case '6':
      case '7':
      case '8':
      case '9':
        setTool(TOOL_KEYS[+event.key - 1]);
        break;
      case '0':
        setTool('query');
        break;
      case 's':
      case 'S':
        setTool('subway');
        break;
      case 'h':
      case 'H':
        setTool('highway');
        break;
      case 't':
      case 'T':
        setTool('terrain');
        break;
      default:
        used = false;
    }
    if (used) {
      state.dirty = true;
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (event.key === ' ') {
      spaceDown = false;
      canvas.classList.remove('pan');
    }
  });
  window.addEventListener('blur', () => {
    spaceDown = false;
    canvas.classList.remove('pan');
  });
  window.addEventListener('beforeunload', (event) => {
    if (state.unsaved) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  window.addEventListener('resize', () => {
    state.dirty = true;
  });
}
