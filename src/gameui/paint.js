// Drawing with the game's own pictures and letters.  The decoded art (art.js) is turned into
// canvases the browser can draw from, once each; everything is drawn at whole pixels and never
// smoothed, onto a canvas that counts in the game's pixels (desk.js).
import { textWidth } from '../formats/fbf.js';
import { PIECES } from './pieces.js';

// The colours the game's windows are drawn in (sc3kre's UI_STYLE.md, checked against the
// longplays: docs/ui/GAME-PAGE-NOTES.md).
export const COLOUR = {
  // the title plate and the strip down a window's left side, and the line round them
  plate: '#7b92ff',
  plateLine: '#adb6ff',
  // the two sides of a groove or of a sunken box: the dark side and the light side
  dark: '#7b8aff',
  light: '#fff3ff',
  // the face of a sunken box, a list, a field
  face: '#dedfff',
  // ordinary text, a title's text, text that is switched off, and a value that is a warning
  text: '#31347b',
  title: '#dedfff',
  faint: '#7b7db5',
  // the words on a button that is switched off (its picture is grey)
  off: '#4a4a52',
  bad: '#d60000',
  // the chosen row of a list
  chosen: '#0000ff',
  chosenText: '#ffffff',
  // the paper words are set on in a message, the tips window and the box that fills while a
  // city is read: its face, the line along its top and left, the one along its bottom and right
  // (docs/ui/OPENING-SCREENS-NOTES.md)
  paper: '#dcdefd',
  paperDark: '#828cd5',
  paperLight: '#f6f6ff',
  // a field for words, a list of files: white, with a grey line and a dark one at its top and
  // left
  field: '#ffffff',
  fieldGrey: '#8989cc',
  fieldDark: '#34346c',
  fieldLight: '#b7b5c7',
  // the bar that fills while a city is read or written
  bar: '#ef6346',
};

// A plate in the title's blue with its lighter line round it, as the game's windows draw their
// title plates and the plates under their buttons.
export function plate(g, x, y, w, h) {
  g.fillStyle = COLOUR.plateLine;
  g.fillRect(x, y, w, h);
  g.fillStyle = COLOUR.plate;
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
}

// A tip's box (docs/ui/FRAME-NOTES.md, "Tips and the price").
const NOTE = { font: 'main9', h: 16, fill: '#ffffe1' };

// A canvas of a given size and its drawing context.
export function blankCanvas(w, h) {
  const made = document.createElement('canvas');
  made.width = Math.max(1, w);
  made.height = Math.max(1, h);
  const g = made.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [made, g];
}

// A decoded picture ({ w, h, px } with px 0xAABBGGRR) as a canvas.
export function canvasOf(picture) {
  const [made, g] = blankCanvas(picture.w, picture.h);
  g.putImageData(
    new ImageData(
      new Uint8ClampedArray(picture.px.buffer, picture.px.byteOffset, picture.w * picture.h * 4),
      picture.w,
      picture.h,
    ),
    0,
    0,
  );
  return made;
}

export class Paint {
  // `art` is the UiArt the pictures and fonts come from.
  constructor(art) {
    this.art = art;
    this.images = new Map();
    this.sheets = new Map();
    // how many pixels of decoded art are held as canvases, for the Information page
    this.held = 0;
  }
  // A picture of the game's interface as a canvas, or null where the folder lacks it.
  image(file, number) {
    const key = file + ':' + number;
    if (!this.images.has(key)) {
      const picture = this.art.picture(file, number);
      this.images.set(key, picture ? canvasOf(picture) : null);
      this.held += picture ? picture.w * picture.h : 0;
    }
    return this.images.get(key);
  }
  // Draws one frame of one of the kit's pieces (pieces.js) with its top left corner at (x, y).
  piece(g, name, frame, x, y) {
    const piece = PIECES[name];
    const image = this.image(piece.file, piece.number);
    if (image) {
      const [fromX, fromY] = piece.from || [0, 0];
      const sx = frame * (piece.step || piece.w) + fromX;
      g.drawImage(image, sx, fromY, piece.w, piece.h, x, y, piece.w, piece.h);
    }
  }
  // A part of a piece's frame, drawn at (x, y): for the pieces that are stretched by repeating
  // their middle.
  part(g, name, frame, fromX, fromY, w, h, x, y, toW = w, toH = h) {
    const piece = PIECES[name];
    const image = this.image(piece.file, piece.number);
    if (image && w > 0 && h > 0 && toW > 0 && toH > 0) {
      g.drawImage(image, frame * piece.w + fromX, fromY, w, h, x, y, toW, toH);
    }
  }
  // A font's sheet in one colour: the ink of each letter in that colour, as strong as the sheet
  // says, and nothing elsewhere.  The two fonts in colour have small pictures among their
  // letters, which keep their own colours.
  sheet(fontName, colour) {
    const key = fontName + colour;
    let made = this.sheets.get(key);
    if (made !== undefined) {
      return made;
    }
    const font = this.art.font(fontName);
    if (!font) {
      this.sheets.set(key, null);
      return null;
    }
    const red = parseInt(colour.slice(1, 3), 16);
    const green = parseInt(colour.slice(3, 5), 16);
    const blue = parseInt(colour.slice(5, 7), 16);
    const data = new ImageData(font.width, font.height);
    for (let i = 0; i < font.sheet.length; i++) {
      const value = font.sheet[i];
      if (font.coloured) {
        // the load and save windows' font: 16 is its paper and 17 the rule between its cells,
        // neither drawn; 1 is the ink of its letters, drawn in the colour asked for; every
        // other value is a colour of the file's own table, 5-6-5 (the small pictures of a
        // folder, a city, a drive)
        if (value === 1) {
          data.data[4 * i] = red;
          data.data[4 * i + 1] = green;
          data.data[4 * i + 2] = blue;
          data.data[4 * i + 3] = 255;
        } else if (value !== 16 && value !== 17) {
          const c = font.palette[value];
          data.data[4 * i] = ((c >> 11) * 255) / 31;
          data.data[4 * i + 1] = (((c >> 5) & 63) * 255) / 63;
          data.data[4 * i + 2] = ((c & 31) * 255) / 31;
          data.data[4 * i + 3] = 255;
        }
      } else if (value >= 1 && value < 16) {
        data.data[4 * i] = red;
        data.data[4 * i + 1] = green;
        data.data[4 * i + 2] = blue;
        data.data[4 * i + 3] = Math.round(((16 - value) * 255) / 15);
      }
    }
    const [canvas, g] = blankCanvas(font.width, font.height);
    g.putImageData(data, 0, 0);
    made = canvas;
    this.sheets.set(key, made);
    this.held += font.width * font.height;
    return made;
  }
  // How wide a text is in a font, in the game's pixels.
  width(fontName, text) {
    const font = this.art.font(fontName);
    return font ? textWidth(font, text) : 0;
  }
  // How far below the top of a font's line its capital letters begin.
  capTop(fontName) {
    const font = this.art.font(fontName);
    if (!font) {
      return 0;
    }
    if (font.capTop === undefined) {
      const glyph = font.glyphs[72];
      let top = 0;
      const inked = (row) => {
        for (let x = glyph.left; x < glyph.right; x++) {
          const value = font.sheet[(glyph.top + row) * font.width + x];
          if (value >= 1 && value < 16) {
            return true;
          }
        }
        return false;
      };
      while (top < glyph.bottom - glyph.top - 1 && !inked(top)) {
        top++;
      }
      font.capTop = top;
    }
    return font.capTop;
  }
  // The height of a line of a font.
  line(fontName) {
    const font = this.art.font(fontName);
    return font ? font.line : 0;
  }
  // Draws a text with the top left corner of its first letter's cell at (x, y).  Returns its
  // width.
  text(g, fontName, text, x, y, colour = COLOUR.text) {
    const font = this.art.font(fontName);
    const sheet = this.sheet(fontName, colour);
    if (!font || !sheet) {
      return 0;
    }
    let at = x;
    for (let i = 0; i < text.length; i++) {
      const glyph = font.glyphs[text.charCodeAt(i) & 255];
      const w = glyph.right - glyph.left;
      const h = glyph.bottom - glyph.top;
      if (w > 0 && h > 0) {
        g.drawImage(sheet, glyph.left, glyph.top, w, h, at, y, w, h);
      }
      at += glyph.advance;
    }
    return at - x;
  }
  // A text cut into lines no wider than `width`, at the spaces.
  wrap(fontName, text, width) {
    const lines = [];
    for (const paragraph of text.split('\n')) {
      let line = '';
      for (const word of paragraph.split(' ')) {
        const longer = line ? line + ' ' + word : word;
        if (line && this.width(fontName, longer) > width) {
          lines.push(line);
          line = word;
        } else {
          line = longer;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  // A tip or a price as the game shows them: black words in a cream box with a black line round
  // it, 16 tall, the words 3 in from each side and their capitals 3 down.  With no place given it
  // only measures.  Returns [width, height].
  note(g, text, x, y) {
    const w = this.width(NOTE.font, text) + 5;
    if (g) {
      g.fillStyle = '#000000';
      g.fillRect(x, y, w, NOTE.h);
      g.fillStyle = NOTE.fill;
      g.fillRect(x + 1, y + 1, w - 2, NOTE.h - 2);
      this.text(g, NOTE.font, text, x + 3, y + 3 - this.capTop(NOTE.font), '#000000');
    }
    return [w, NOTE.h];
  }
  // A box sunk into the window: the dark line along its top and left, the light one along its
  // bottom and right, and its face.
  sunk(g, x, y, w, h, face = COLOUR.face, dark = COLOUR.dark, light = COLOUR.light) {
    g.fillStyle = face;
    g.fillRect(x, y, w, h);
    g.fillStyle = dark;
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y, 1, h);
    g.fillStyle = light;
    g.fillRect(x, y + h - 1, w, 1);
    g.fillRect(x + w - 1, y, 1, h);
  }
  // The paper words are set on: flat, with a dark line along its top and left and a light one
  // along its bottom and right.
  paper(g, x, y, w, h) {
    this.sunk(g, x, y, w, h, COLOUR.paper, COLOUR.paperDark, COLOUR.paperLight);
  }
}
