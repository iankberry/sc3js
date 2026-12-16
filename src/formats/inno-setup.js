// Inno Setup installers, read without running them: the list of files an installer puts in the
// folder it installs to, and those files' bytes.  The game is sold as one (a Windows .exe, with its
// data inside it or beside it in .bin files), and a page can take it in place of an installed game
// folder (app/installer.js).  A plain ES module with no dependencies but formats/lzma.js: it runs
// in a browser and in Node.  docs/formats/GAME-FILES-NOTES.md, "The installer in the browser",
// describes the format.
//
// Installers made with Inno Setup 5.5 to 6.4 in its Unicode build are read.  Encrypted
// (password-protected) installers are not.
//
// An installer is given as its parts: the .exe first, then any .bin files that came with it, each
// { name, size, read(offset, length) } where read gives a promise of a Uint8Array.
import { LzmaDecoder, lzma2DictSize } from './lzma.js';

// The setup loader's table of where things are in the .exe, found by its first twelve bytes.
const INNO_LOADER_IDS = [
  [0x72, 0x44, 0x6c, 0x50, 0x74, 0x53, 0xcd, 0xe6, 0xd7, 0x7b, 0x0b, 0x2a],
  [0x6e, 0x53, 0x35, 0x57, 0x37, 0x64, 0x54, 0x83, 0xaa, 0x1b, 0x0f, 0x6a],
];
// how far into the .exe the table is looked for: it sits in the loader's own resources, which come
// before everything packed
const INNO_LOADER_SEARCH = 8 << 20;
// the first bytes of every packed chunk of files ("zlb" and 0x1a)
const INNO_CHUNK_ID = [0x7a, 0x6c, 0x62, 0x1a];
// the first bytes of a .bin part's own header ("idska32" and a 0x1a, then its size)
const INNO_SLICE_IDS = ['idska16\x1a', 'idska32\x1a'];
// the methods a chunk may be packed with, by the number the installer's header gives
const INNO_COMPRESSION = ['stored', 'zlib', 'bzip2', 'lzma', 'lzma2'];
// how many bytes of packed data are read in one go while files are unpacked
const INNO_READ_STEP = 4 << 20;

// A version as one number that compares as versions do: 5.6.2 is 0x05060200.
const innoVersion = (a, b, c, d = 0) => ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;

// ----- small readers -----

let innoCrcTable = null;

// The CRC-32 of bytes (the zip one), with which the installer checks its records.
function innoCrc32(bytes, crc = 0) {
  if (!innoCrcTable) {
    innoCrcTable = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      innoCrcTable[n] = c;
    }
  }
  crc = ~crc;
  for (let i = 0; i < bytes.length; i++) {
    crc = innoCrcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return ~crc >>> 0;
}

// Reads a record stream field by field.
class InnoReader {
  constructor(bytes) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.at = 0;
  }

  need(n) {
    if (this.at + n > this.bytes.length) {
      throw new Error('the installer’s records end too soon');
    }
  }

  u8() {
    this.need(1);
    return this.bytes[this.at++];
  }

  u16() {
    this.need(2);
    const v = this.view.getUint16(this.at, true);
    this.at += 2;
    return v;
  }

  u32() {
    this.need(4);
    const v = this.view.getUint32(this.at, true);
    this.at += 4;
    return v;
  }

  // a 64-bit number, as a JavaScript number (exact up to 2^53)
  u64() {
    const low = this.u32();
    return low + this.u32() * 0x100000000;
  }

  skip(n) {
    this.need(n);
    this.at += n;
  }

  // a string: its length in bytes, then its bytes (UTF-16 in a Unicode installer)
  string() {
    const n = this.u32();
    this.need(n);
    const bytes = this.bytes.subarray(this.at, this.at + n);
    this.at += n;
    return bytes;
  }

  skipStrings(n) {
    for (let i = 0; i < n; i++) {
      this.skip(this.u32());
    }
  }

  // a set of `n` flags, one bit each; three bytes are stored as four
  flags(n) {
    const bytes = Math.ceil(n / 8);
    let value = 0;
    for (let i = 0; i < bytes; i++) {
      const b = this.u8();
      if (i < 4) {
        value += b * 2 ** (8 * i);
      }
    }
    if (bytes === 3) {
      this.skip(1);
    }
    return value;
  }
}

const innoText = (bytes) => new TextDecoder('utf-16le').decode(bytes);

// ----- where things are -----

// Finds the setup loader's table in the .exe: where the installer's records and its packed files
// start.
async function innoLoaderTable(exe) {
  const head = await exe.read(0, Math.min(exe.size, INNO_LOADER_SEARCH));
  for (let i = 0; i + 44 <= head.length; i++) {
    if (head[i] !== 0x72 && head[i] !== 0x6e) {
      continue;
    }
    if (!INNO_LOADER_IDS.some((id) => id.every((b, k) => head[i + k] === b))) {
      continue;
    }
    const view = new DataView(head.buffer, head.byteOffset + i);
    // revision, total size, the inner .exe's place, size and CRC, then the two that matter
    if (innoCrc32(head.subarray(i, i + 40)) !== view.getUint32(40, true)) {
      continue;
    }
    return { headerOffset: view.getUint32(32, true), dataOffset: view.getUint32(36, true) };
  }
  throw new Error('This is not an Inno Setup installer the page can read.');
}

// The installer's version, from the 64 bytes in front of its records: "Inno Setup Setup Data
// (5.6.2) (u)".
function innoVersionOf(bytes) {
  const text = new TextDecoder('latin1').decode(bytes).replace(/\0.*$/s, '');
  const m = /^Inno Setup Setup Data \((\d+)\.(\d+)\.(\d+)(?:\.(\d+))?\)(.*)$/.exec(text);
  if (!m) {
    throw new Error('This installer’s records are not ones the page knows (' + text + ').');
  }
  const value = innoVersion(+m[1], +m[2], +m[3], +(m[4] || 0));
  const unicode = /\(u\)/i.test(m[5]) || value >= innoVersion(6, 3, 0);
  return { value, text, unicode };
}

// Reads one block of records: a CRC-checked head (CRC, stored size, whether packed), then the
// stored bytes in pieces of 4096 each led by its own CRC, packed with LZMA as a whole.  Returns
// the unpacked bytes and where the next block starts.
async function innoBlock(exe, at) {
  const head = await exe.read(at, 9);
  const view = new DataView(head.buffer, head.byteOffset, 9);
  if (innoCrc32(head.subarray(4, 9)) !== view.getUint32(0, true)) {
    throw new Error('The installer’s records are damaged (a block’s head).');
  }
  const stored = view.getUint32(4, true);
  const packed = head[8] !== 0;
  const raw = await exe.read(at + 9, stored);
  if (raw.length < stored) {
    throw new Error('The installer is cut short.');
  }
  const joined = new Uint8Array(stored);
  let n = 0;
  for (let i = 0; i < stored;) {
    const crc = new DataView(raw.buffer, raw.byteOffset + i, 4).getUint32(0, true);
    const piece = raw.subarray(i + 4, Math.min(i + 4 + 4096, stored));
    if (innoCrc32(piece) !== crc) {
      throw new Error('The installer’s records are damaged (a CRC does not match).');
    }
    joined.set(piece, n);
    n += piece.length;
    i += 4 + piece.length;
  }
  const bytes = joined.subarray(0, n);
  const next = at + 9 + stored;
  if (!packed) {
    return { bytes, next };
  }
  // five bytes of LZMA properties, then a stream with no size and perhaps no end marker: it is
  // unpacked until its input runs out, and whatever comes after the records is never read
  const chunks = [];
  let total = 0;
  const decoder = new LzmaDecoder(
    'lzma',
    {
      props: bytes[0],
      dictSize: new DataView(bytes.buffer, bytes.byteOffset + 1, 4).getUint32(0, true),
    },
    (w, a, b) => {
      chunks.push(w.slice(a, b));
      total += b - a;
    },
  );
  decoder.feed(bytes.subarray(5), true);
  try {
    decoder.run();
  } catch (error) {
    // past the end of its input a stream with no end marker reads as nonsense; before it, that is
    // damage
    if (decoder.inPos < decoder.input.length) {
      throw error;
    }
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return { bytes: out, next };
}

// ----- the records -----

// The Windows versions an entry is for: the lowest and the first it is not, each as Windows' and
// NT's (build, minor, major) and NT's service pack.
const innoSkipWinVersion = (r) => r.skip(20);

// The records of the installer's first block: the header, then every list up to the files.  Only
// what finding the files needs is kept.  `variant` reads the few installers whose version string
// says one thing and whose records say another (a byte more here and there).
function innoRecords(bytes, version, variant) {
  const v = version.value;
  const at = (a, b, c, d) => v >= innoVersion(a, b, c, d);
  const r = new InnoReader(bytes);
  // ----- the header -----
  const appName = innoText(r.string());
  // versioned name, id, copyright, publisher, its address, support phone, support and update
  // addresses, version, default folder and group, base file name, uninstall folder, name, icon,
  // mutex, default user and organisation, serial, readme, contact, comments, modify path
  r.skipStrings(23);
  if (at(5, 3, 8)) {
    r.skipStrings(1); // CreateUninstallRegKey
  }
  if (at(5, 3, 10)) {
    r.skipStrings(1); // Uninstallable
  }
  r.skipStrings(1); // CloseApplicationsFilter (5.5.0)
  if (at(5, 5, 6)) {
    r.skipStrings(1); // SetupMutex
  }
  if (at(5, 6, 1)) {
    r.skipStrings(2); // ChangesEnvironment, ChangesAssociations
  }
  if (at(6, 3, 0)) {
    r.skipStrings(2); // the architectures allowed and installed in 64-bit mode
  }
  r.skipStrings(4); // licence, info before, info after, compiled code
  const count = {};
  for (const name of ['language', 'message', 'permission', 'type', 'component', 'task']) {
    count[name] = r.u32();
  }
  for (const name of ['directory', 'file', 'data']) {
    count[name] = r.u32();
  }
  r.skip(7 * 4); // icons, ini entries, registry, deletes, uninstall deletes, runs, uninstall runs
  innoSkipWinVersion(r);
  const before6401 = !at(6, 4, 0, 1);
  if (before6401) {
    r.skip(8); // the two background colours
  }
  if (!at(5, 5, 7)) {
    r.skip(4); // the wizard image's background colour
  }
  if (at(6, 0, 0)) {
    r.skip(9); // wizard style, its widening and heightening
  }
  if (at(5, 5, 7)) {
    r.skip(1); // image alpha format
  }
  r.skip(at(6, 4, 0) ? 4 + 44 : 20 + 8); // the password's hash and salt
  r.skip(8 + 4); // extra disk space, slices a disk
  r.skip(1 + 1 + 1); // uninstall log mode, folder-exists warning, privileges
  if (at(6, 0, 0)) {
    r.skip(1); // privileges the user may override
  }
  r.skip(2); // show language dialog, language detection
  const compression = INNO_COMPRESSION[r.u8()];
  if (!at(6, 3, 0)) {
    r.skip(2); // architectures allowed, installed in 64-bit mode
  }
  r.skip(2); // disable the folder and group pages
  r.skip(8); // uninstall display size
  if (variant === 'byte') {
    r.skip(1);
  }
  let headerFlags = 5 + (before6401 ? 4 : 0) + 4;
  headerFlags += at(5, 6, 1) ? 0 : 1; // ChangesAssociations
  headerFlags += 1 + (before6401 ? 1 : 0) + 3 + 19;
  headerFlags += at(5, 6, 1) ? 0 : 1; // ChangesEnvironment
  headerFlags += 4 + 3 + (at(5, 5, 7) ? 1 : 0) + (at(6, 0, 0) ? 3 : 0) + (at(6, 3, 0) ? 1 : 0);
  r.flags(headerFlags);
  // ----- languages -----
  for (let i = 0; i < count.language; i++) {
    r.skipStrings(variant === 'language' ? 11 : 10);
    r.skip(4 + 4 * 4); // language id, four font sizes
    if (variant === 'language') {
      r.skip(4);
    }
    r.skip(1); // right to left
  }
  // ----- messages, permissions, types, components, tasks, directories -----
  for (let i = 0; i < count.message; i++) {
    r.skipStrings(2);
    r.skip(4);
  }
  for (let i = 0; i < count.permission; i++) {
    r.skipStrings(1);
  }
  for (let i = 0; i < count.type; i++) {
    r.skipStrings(4);
    innoSkipWinVersion(r);
    r.skip(1 + 1 + 8); // flags, setup type, size
  }
  for (let i = 0; i < count.component; i++) {
    r.skipStrings(5);
    r.skip(8 + 4 + 1); // extra disk space, level, used
    innoSkipWinVersion(r);
    r.skip(1 + 8); // flags, size
  }
  for (let i = 0; i < count.task; i++) {
    r.skipStrings(6);
    r.skip(4 + 1); // level, used
    innoSkipWinVersion(r);
    r.skip(1); // flags
  }
  for (let i = 0; i < count.directory; i++) {
    r.skipStrings(7);
    r.skip(4); // attributes
    innoSkipWinVersion(r);
    r.skip(2 + 1); // permission, flags
  }
  // ----- files -----
  const files = [];
  for (let i = 0; i < count.file; i++) {
    r.skipStrings(1); // where the file came from when the installer was made
    const destination = innoText(r.string());
    // the font to install it as, the assembly's name, components, tasks, languages
    r.skipStrings(5);
    const check = innoText(r.string());
    const afterInstall = innoText(r.string());
    const beforeInstall = innoText(r.string());
    innoSkipWinVersion(r);
    const location = r.u32();
    r.skip(4 + 8 + 2); // attributes, size outside the installer, permission
    r.flags(32);
    r.skip(1); // the file's type: the uninstaller or any other
    files.push({ destination, location, check, afterInstall, beforeInstall });
  }
  return { appName, compression, count, files };
}

// The records of the second block: where each file's bytes are.
function innoDataEntries(bytes, version, count) {
  const v = version.value;
  const r = new InnoReader(bytes);
  const signed = v >= innoVersion(5, 5, 7) && v < innoVersion(6, 3, 0);
  const entries = [];
  for (let i = 0; i < count; i++) {
    const firstSlice = r.u32();
    const lastSlice = r.u32();
    const chunkOffset = r.u32();
    const offset = r.u64();
    const size = r.u64();
    const chunkSize = r.u64();
    r.skip(v >= innoVersion(6, 4, 0) ? 32 : 20); // SHA-256 or SHA-1 of the file
    r.skip(8 + 8); // its time, its version
    const flags = r.flags(signed ? 11 : 9);
    if (v >= innoVersion(6, 3, 0)) {
      r.skip(1); // how it is signed
    }
    entries.push({
      firstSlice,
      lastSlice,
      chunkOffset,
      offset,
      size,
      chunkSize,
      // x86 calls and jumps made relative to where they are, for better packing
      callFilter: (flags & 0x10) !== 0,
      encrypted: (flags & 0x40) !== 0,
      compressed: (flags & 0x80) !== 0,
    });
  }
  if (r.at !== bytes.length) {
    throw new Error('the records of where the files are do not add up');
  }
  return entries;
}

// ----- the installer -----

// The arguments of a call in the installer's script, as GOG's installers write them on each file:
// before_install('…', 'Apps\Res\…', 1).  Returns null when `code` is not a call of `name`.
function innoCallArguments(code, name) {
  const m = /^\s*([A-Za-z_]\w*)\s*\((.*)\)\s*;?\s*$/s.exec(code);
  if (!m || m[1] !== name) {
    return null;
  }
  const args = [];
  const re = /\s*(?:'((?:[^']|'')*)'|([^,'\s)]+))\s*(?:,|$)/gy;
  let found;
  while (re.lastIndex < m[2].length && (found = re.exec(m[2]))) {
    args.push(found[1] != null ? found[1].replace(/''/g, "'") : found[2]);
  }
  return args;
}

// Reads what an installer holds.  Returns { name, version, files }, each file { path, size, parts }
// with its path in the folder it is installed to ("Apps/Res/..."); files installed anywhere else
// (the installer's own, Windows' folders) are left out.  A file is the bytes of its parts one
// after the other, each part where the records say and, in GOG's installers, deflated as well.
//
// GOG's installers keep each file under a made-up name in the installer's temporary folder, and
// say in the script calls written on it where it goes: before_install('<MD5>', '<path>', <parts>)
// on its first part, after_install('<MD5>', <packed size>, <size>) on every part, the parts one
// after another.  Their own helpers (before_install_dependency) go elsewhere and are left out.

export async function readInstaller(parts) {
  const exe = parts[0];
  const { headerOffset, dataOffset } = await innoLoaderTable(exe);
  const version = innoVersionOf(await exe.read(headerOffset, 64));
  if (!version.unicode || version.value < innoVersion(5, 5, 0)) {
    throw new Error(
      'This installer was made with a version of Inno Setup the page does not read (' +
        version.text +
        ').',
    );
  }
  const first = await innoBlock(exe, headerOffset + 64);
  const second = await innoBlock(exe, first.next);
  let records = null;
  let data = null;
  let failure = null;
  // the plain reading first, then the variants a few installers of the same version string have
  for (const variant of [null, 'byte', 'language']) {
    try {
      records = innoRecords(first.bytes, version, variant);
      data = innoDataEntries(second.bytes, version, records.count.data);
      if (records.files.every((f) => f.location === 0xffffffff || f.location < data.length)) {
        break;
      }
      throw new Error('a file points past the records of where files are');
    } catch (error) {
      failure ??= error;
      records = null;
    }
  }
  if (!records) {
    throw new Error('The installer’s records could not be read: ' + failure.message);
  }
  if (data.some((d) => d.encrypted)) {
    throw new Error('This installer is protected by a password, which the page does not take.');
  }
  const files = [];
  let galaxy = null;
  for (const f of records.files) {
    const start = innoCallArguments(f.beforeInstall, 'before_install');
    if (start && start.length >= 2) {
      // the first part of one of GOG's files
      galaxy = {
        path: start[1]
          .replace(/\\/g, '/')
          .replace(/^\{app\}\//i, '')
          .replace(/^\//, ''),
        size: 0,
        parts: [],
        left: Math.max(1, parseInt(start[2], 10) || 1),
      };
      files.push(galaxy);
    }
    const part = innoCallArguments(f.afterInstall, 'after_install');
    if (part && galaxy && galaxy.left > 0 && f.location < data.length) {
      const size = parseInt(part[2], 10);
      galaxy.parts.push({ data: data[f.location], size, deflated: true });
      galaxy.size += size;
      galaxy.left--;
      continue;
    }
    if (start) {
      throw new Error('a file of GOG’s has no parts (' + start[1] + ')');
    }
    galaxy = null;
    const m = /^\{app\}\\(.+)$/i.exec(f.destination);
    if (m && f.location !== 0xffffffff) {
      const where = data[f.location];
      files.push({
        path: m[1].replace(/\\/g, '/'),
        size: where.size,
        parts: [{ data: where, size: where.size, deflated: false }],
      });
    }
  }
  // where two files go to one place, the first is kept: GOG's own come before the installer's
  const seen = new Set();
  const kept = files.filter((file) => {
    const key = file.path.toLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
  files.length = 0;
  files.push(...kept);
  for (const file of files) {
    if (file.left) {
      throw new Error('a file of GOG’s is short of parts (' + file.path + ')');
    }
    delete file.left;
  }
  return {
    name: records.appName,
    version: version.text,
    compression: records.compression,
    parts,
    dataOffset,
    files,
  };
}

// The packed bytes from `slice` at `offset`, read on into the next parts as a chunk that runs over
// a part's end does: a reader with `next()`, giving a promise of the next piece or null at the end.
function innoSliceReader(setup, slice, offset, length) {
  const parts = setup.parts;
  // an installer with its data inside the .exe has one slice, the .exe from the data's offset;
  // otherwise slice n is the .bin part n + 1, each starting with its own head
  let part = setup.dataOffset ? 0 : slice + 1;
  let pos = setup.dataOffset + offset;
  let left = length;
  let sliceEnd = null;
  return {
    async next() {
      if (left <= 0) {
        return null;
      }
      const p = parts[part];
      if (!p) {
        throw new Error(
          'The installer’s data goes on into a part that was not given (part ' + (part + 1) + ').',
        );
      }
      if (sliceEnd == null) {
        sliceEnd = p.size;
        if (!setup.dataOffset) {
          const head = await p.read(0, 12);
          const id = new TextDecoder('latin1').decode(head.subarray(0, 8));
          if (!INNO_SLICE_IDS.includes(id)) {
            throw new Error('“' + p.name + '” is not a part of this installer.');
          }
          sliceEnd = Math.min(
            p.size,
            new DataView(head.buffer, head.byteOffset + 8, 4).getUint32(0, true),
          );
        }
      }
      if (pos >= sliceEnd) {
        part++;
        pos = 12;
        sliceEnd = null;
        return this.next();
      }
      const n = Math.min(INNO_READ_STEP, left, sliceEnd - pos);
      const piece = await p.read(pos, n);
      if (!piece.length) {
        throw new Error('The installer is cut short.');
      }
      pos += piece.length;
      left -= piece.length;
      return piece;
    },
  };
}

// Undoes Inno Setup's packing aid for x86 code (5.3.9 and later): the four bytes after each E8 or
// E9 (call, jump) that were made relative to where they are, in 64 KB blocks.
function innoUndoCallFilter(bytes) {
  const block = 0x10000;
  for (let i = 0; i + 4 < bytes.length; i++) {
    const op = bytes[i];
    if (op !== 0xe8 && op !== 0xe9) {
      continue;
    }
    // an instruction that runs over a block's end is left as it is
    if (block - (i % block) < 5) {
      continue;
    }
    const at = i + 1;
    if (bytes[at + 3] === 0x00 || bytes[at + 3] === 0xff) {
      const addr = (i + 5) & 0xffffff;
      let rel = bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
      rel = (rel - addr) & 0xffffff;
      bytes[at] = rel & 0xff;
      bytes[at + 1] = (rel >> 8) & 0xff;
      bytes[at + 2] = (rel >> 16) & 0xff;
      if (rel & 0x800000) {
        bytes[at + 3] = ~bytes[at + 3] & 0xff;
      }
    }
    i += 4;
  }
  return bytes;
}

// Inflates a part of one of GOG's files (zlib, as the browser and Node unpack it).
async function innoInflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Unpacks the installer's files that `wanted(path)` picks.  `got(path, bytes)` is given each one
// as soon as it is whole, `progress(done, of)` the bytes unpacked so far out of those that must
// be.  Files packed together in one chunk are unpacked in one pass over it, from its start to the
// last part wanted in it; chunks with nothing wanted are never read.
export async function unpackInstaller(setup, wanted, got, progress = () => {}) {
  // every piece of the installer's data that is wanted, with the files that take it
  const pieces = new Map();
  const files = setup.files.filter((file) => wanted(file.path));
  for (const file of files) {
    file.have = new Array(file.parts.length).fill(null);
    file.parts.forEach((part, i) => {
      if (!pieces.has(part.data)) {
        pieces.set(part.data, []);
      }
      pieces.get(part.data).push({ file, i });
    });
  }
  // hands on a piece once it is whole, and every file that it makes whole
  const delivered = async (data, bytes) => {
    if (data.callFilter) {
      innoUndoCallFilter(bytes);
    }
    for (const { file, i } of pieces.get(data)) {
      const part = file.parts[i];
      file.have[i] = part.deflated ? await innoInflate(bytes) : bytes;
      if (file.have[i].length !== part.size) {
        throw new Error(
          'A file in the installer is not the size its records say (' + file.path + ').',
        );
      }
      if (file.have.every(Boolean)) {
        const whole = file.have.length === 1 ? file.have[0] : innoJoin(file.have);
        file.have = null;
        got(file.path, whole);
      }
    }
  };
  // the chunks the wanted pieces are in
  const chunks = new Map();
  for (const data of pieces.keys()) {
    const key = data.firstSlice + ':' + data.chunkOffset;
    if (!chunks.has(key)) {
      chunks.set(key, { first: data, pieces: [], end: 0 });
    }
    const chunk = chunks.get(key);
    chunk.pieces.push(data);
    chunk.end = Math.max(chunk.end, data.offset + data.size);
  }
  const of = [...chunks.values()].reduce((sum, c) => sum + c.end, 0);
  let before = 0;
  for (const chunk of chunks.values()) {
    await innoUnpackChunk(setup, chunk, delivered, (n) => progress(before + n, of));
    before += chunk.end;
  }
  progress(of, of);
}

// Byte arrays one after another.
function innoJoin(arrays) {
  const out = new Uint8Array(arrays.reduce((sum, a) => sum + a.length, 0));
  let at = 0;
  for (const a of arrays) {
    out.set(a, at);
    at += a.length;
  }
  return out;
}

// Unpacks one chunk as far as its last wanted piece, handing each piece to `delivered` once whole.
async function innoUnpackChunk(setup, chunk, delivered, progress) {
  const d = chunk.first;
  const reader = innoSliceReader(setup, d.firstSlice, d.chunkOffset, 4 + d.chunkSize);
  // the pieces by where they start in the chunk, each filled as its bytes go by
  const waiting = chunk.pieces
    .map((data) => ({ data, at: data.offset, bytes: new Uint8Array(data.size), filled: 0 }))
    .sort((a, b) => a.at - b.at);
  const whole = [];
  let made = 0;
  const take = (w, a, b) => {
    const from = made;
    const to = made + (b - a);
    for (const p of waiting) {
      if (p.at >= to) {
        break;
      }
      const start = Math.max(from, p.at);
      const end = Math.min(to, p.at + p.data.size);
      if (start < end) {
        p.bytes.set(w.subarray(a + start - from, a + end - from), start - p.at);
        p.filled += end - start;
      }
    }
    made = to;
  };
  // hands on the pieces that are whole
  const handOn = async () => {
    for (let i = 0; i < waiting.length;) {
      if (waiting[i].filled === waiting[i].data.size) {
        whole.push(waiting.splice(i, 1)[0]);
      } else {
        i++;
      }
    }
    while (whole.length) {
      const p = whole.shift();
      await delivered(p.data, p.bytes);
    }
  };
  let first = await reader.next();
  if (!first || !INNO_CHUNK_ID.every((b, i) => first[i] === b)) {
    throw new Error('The installer’s data is not where its records say.');
  }
  first = first.subarray(4);
  const method = d.compressed ? setup.compression : 'stored';
  if (method === 'stored') {
    for (let piece = first; piece && made < chunk.end; piece = await reader.next()) {
      take(piece, 0, Math.min(piece.length, chunk.end - made));
      await handOn();
      progress(made);
    }
  } else if (method === 'zlib') {
    // zlib as the browser unpacks it
    const source = new ReadableStream({
      start(controller) {
        controller.enqueue(first);
      },
      async pull(controller) {
        const piece = await reader.next();
        if (piece) {
          controller.enqueue(piece);
        } else {
          controller.close();
        }
      },
    });
    const out = source.pipeThrough(new DecompressionStream('deflate')).getReader();
    while (made < chunk.end) {
      const { value, done } = await out.read();
      if (done) {
        break;
      }
      take(value, 0, Math.min(value.length, chunk.end - made));
      await handOn();
      progress(made);
    }
    out.cancel().catch(() => {});
  } else if (method === 'lzma' || method === 'lzma2') {
    let decoder;
    if (method === 'lzma') {
      const dictSize = new DataView(first.buffer, first.byteOffset + 1, 4).getUint32(0, true);
      decoder = new LzmaDecoder('lzma', { props: first[0], dictSize }, take);
      decoder.feed(first.subarray(5));
    } else {
      decoder = new LzmaDecoder('lzma2', { dictSize: lzma2DictSize(first[0]) }, take);
      decoder.feed(first.subarray(1));
    }
    let last = false;
    while (made < chunk.end) {
      // unpacked a few megabytes at a time, so that the page can say how far it has got
      const status = decoder.run(Math.min(chunk.end, made + INNO_READ_STEP));
      await handOn();
      progress(made);
      if (status === 'end' && made < chunk.end) {
        throw new Error('The installer’s data ends before its last file.');
      }
      if (!last && (status === 'more' || decoder.unread < INNO_READ_STEP)) {
        const piece = await reader.next();
        last = !piece;
        decoder.feed(piece || new Uint8Array(0), last);
      } else if (last && status === 'more') {
        throw new Error('The installer is cut short.');
      }
      // a moment for the page between steps
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } else {
    throw new Error(
      'The installer’s files are packed with ' + method + ', which the page does not unpack.',
    );
  }
  await handOn();
  if (waiting.length) {
    throw new Error('The installer’s data ends before its last file.');
  }
}
