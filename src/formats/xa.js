// XA, the format of nearly all the game's sound (Apps/Res/Sound): a 24-byte header and 4-bit ADPCM
// in blocks of 28 samples.  docs/sound/SOUND-FORMATS-NOTES.md describes the layout; the samples
// this gives are ffmpeg's (adpcm_ea_maxis_xa), bit for bit (checks/checksound.mjs).
//
// A sound can be decoded whole (decodeXa) or a stretch at a time (XaDecoder), which is how a song
// is played without holding five minutes of samples at once.

// bytes before the first block
const XA_HEADER = 24;

// samples of each channel in one block
export const XA_BLOCK = 28;

// The four pairs of numbers a block's first byte chooses between: how much of the last sample
// and of the one before it goes into the next.
const XA_PAIRS = [
  [0, 0],
  [240, 0],
  [460, -208],
  [392, -220],
];

// Reads the header of an XA file: { channels, rate, samples, blocks }, where samples is how many
// each channel holds, or null when the bytes are not an XA file.  Only the first two bytes are
// looked at to tell: the next two differ from file to file (the 20 wind sounds have an 'o' that
// makes ffmpeg refuse them).
export function xaHeader(bytes) {
  if (bytes.length < XA_HEADER || bytes[0] !== 0x58 || bytes[1] !== 0x41) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = view.getUint32(4, true);
  const channels = view.getUint16(10, true);
  const rate = view.getUint32(12, true);
  const bits = view.getUint16(22, true);
  // one file of the game's (a cheat's error sound) is 8 bits and not ADPCM: it is not read
  if (channels < 1 || channels > 2 || bits !== 16 || !rate) {
    return null;
  }
  const samples = Math.floor(size / (2 * channels));
  return { channels, rate, samples, blocks: Math.ceil(samples / XA_BLOCK) };
}

// Decodes an XA file a stretch at a time.  The decoder carries each channel's last two samples
// from one block to the next, so stretches join without a seam.
export class XaDecoder {
  // Throws if the bytes are not an XA file.
  constructor(bytes) {
    const header = xaHeader(bytes);
    if (!header) {
      throw new Error('not an XA sound');
    }
    this.bytes = bytes;
    this.channels = header.channels;
    this.rate = header.rate;
    this.samples = header.samples;
    // samples of each channel handed out so far
    this.position = 0;
    // where the next block starts
    this.at = XA_HEADER;
    // each channel's last sample and the one before it
    this.last = [0, 0];
    this.before = [0, 0];
    // times a sample had to be cut to fit 16 bits
    this.clipped = 0;
  }
  // Whether every sample has been handed out.
  get done() {
    return this.position >= this.samples;
  }
  // Decodes the next `count` samples of each channel, rounded up to whole blocks and cut at the
  // end of the sound: one Int16Array for each channel.  A file cut short gives what it holds.
  decode(count) {
    const channels = this.channels;
    const blockBytes = 15 * channels;
    let bytes = this.bytes;
    let at = this.at;
    const wanted = Math.min(
      Math.ceil(count / XA_BLOCK),
      Math.ceil((this.samples - this.position) / XA_BLOCK),
    );
    let blocks = Math.max(0, Math.min(wanted, Math.floor((bytes.length - at) / blockBytes)));
    if (blocks < wanted && bytes.length - at > channels) {
      // the file stops part way through its last block (13 of the songs do): the block is decoded
      // with nothing where its end should be, and the header says how much of it counts
      const rest = new Uint8Array((blocks + 1) * blockBytes);
      rest.set(bytes.subarray(at));
      bytes = rest;
      this.at -= at;
      this.bytes = rest;
      at = 0;
      blocks++;
    }
    const length = Math.min(blocks * XA_BLOCK, this.samples - this.position);
    const out = [];
    for (let channel = 0; channel < channels; channel++) {
      out.push(new Int16Array(length));
    }
    for (let block = 0; block < blocks; block++) {
      const start = at + block * blockBytes;
      for (let channel = 0; channel < channels; channel++) {
        const head = bytes[start + channel];
        const pair = XA_PAIRS[(head >> 4) & 3];
        const shift = (head & 15) + 8;
        const samples = out[channel];
        let last = this.last[channel];
        let before = this.before[channel];
        let to = block * XA_BLOCK;
        // fourteen bytes, the channels' bytes taking turns, two samples a byte, high bits first
        for (let i = 0; i < 14; i++) {
          const byte = bytes[start + channels + i * channels + channel];
          for (let half = 0; half < 2; half++) {
            const four = half ? byte & 15 : byte >> 4;
            let sample = (((four << 28) >> shift) + last * pair[0] + before * pair[1] + 128) >> 8;
            if (sample > 32767 || sample < -32768) {
              sample = sample > 0 ? 32767 : -32768;
              this.clipped++;
            }
            before = last;
            last = sample;
            if (to < length) {
              samples[to] = sample;
            }
            to++;
          }
        }
        this.last[channel] = last;
        this.before[channel] = before;
      }
    }
    this.at += blocks * blockBytes;
    this.position += length;
    if (!blocks) {
      // nothing more can be read: the sound ends here
      this.samples = this.position;
    }
    return out;
  }
}

// Decodes a whole XA file: { channels, rate, samples: [Int16Array for each channel], clipped }.
export function decodeXa(bytes) {
  const decoder = new XaDecoder(bytes);
  const samples = decoder.decode(decoder.samples);
  return { channels: decoder.channels, rate: decoder.rate, samples, clipped: decoder.clipped };
}
