// Reading and writing the ZIP a trail travels in.
//
// The reader takes files from strangers, so it trusts nothing the archive says
// about itself: names have to match a pattern, sizes and checksums are compared
// with what really comes out, and unpacking stops at the size that was
// announced, so a small file can not blow up to gigabytes. It only knows what a
// trail file needs (stored and deflated entries, no encryption, no ZIP64), and
// refuses everything else.
const fsp = require('fs').promises;
const zlib = require('zlib');
const { promisify } = require('util');
const archiver = require('archiver');

const inflateRaw = promisify(zlib.inflateRaw);

class ZipError extends Error {
  constructor(code, detail) { super(code); this.code = code; this.detail = detail || ''; }
}

const EOCD = 0x06054b50, CENTRAL = 0x02014b50, LOCAL = 0x04034b50;

async function readAt(fh, pos, len) {
  const b = Buffer.alloc(len);
  let got = 0;
  while (got < len) {
    const { bytesRead } = await fh.read(b, got, len - got, pos + got);
    if (!bytesRead) throw new ZipError('broken');
    got += bytesRead;
  }
  return b;
}

// Opens a ZIP and reads its table of contents. nameOk decides which names may
// be in it; maxFiles and maxBytes are checked against that table before a
// single byte is unpacked.
async function openZip(file, { nameOk, maxFiles, maxBytes }) {
  const fh = await fsp.open(file, 'r');
  try {
    const { size } = await fh.stat();
    if (size < 22) throw new ZipError('not_zip');
    if ((await readAt(fh, 0, 4)).readUInt32LE(0) !== LOCAL) throw new ZipError('not_zip');
    // The closing record sits at the very end, behind a comment of up to 64 KB.
    const tailLen = Math.min(size, 22 + 0xffff);
    const tail = await readAt(fh, size - tailLen, tailLen);
    let at = -1;
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === EOCD && i + 22 + tail.readUInt16LE(i + 20) === tailLen) { at = i; break; }
    }
    if (at < 0) throw new ZipError('broken');
    const count = tail.readUInt16LE(at + 10);
    const cdSize = tail.readUInt32LE(at + 12), cdPos = tail.readUInt32LE(at + 16);
    if (tail.readUInt16LE(at + 4) || tail.readUInt16LE(at + 6) || tail.readUInt16LE(at + 8) !== count) throw new ZipError('broken');
    if (count === 0xffff || cdSize === 0xffffffff || cdPos === 0xffffffff) throw new ZipError('zip64');
    const eocdPos = size - tailLen + at;
    if (cdPos + cdSize > eocdPos || cdSize < count * 46) throw new ZipError('broken');
    // A table far bigger than the allowed number of names can not be ours.
    if (count > maxFiles + 2 || cdSize > (maxFiles + 2) * 1024) throw new ZipError('too_many');

    const cd = await readAt(fh, cdPos, cdSize);
    const entries = new Map(), lower = new Set();
    let p = 0, total = 0;
    for (let i = 0; i < count; i++) {
      if (p + 46 > cd.length || cd.readUInt32LE(p) !== CENTRAL) throw new ZipError('broken');
      const flags = cd.readUInt16LE(p + 8), method = cd.readUInt16LE(p + 10);
      const crc = cd.readUInt32LE(p + 16), csize = cd.readUInt32LE(p + 20), usize = cd.readUInt32LE(p + 24);
      const nlen = cd.readUInt16LE(p + 28), xlen = cd.readUInt16LE(p + 30), clen = cd.readUInt16LE(p + 32);
      const pos = cd.readUInt32LE(p + 42);
      if (p + 46 + nlen + xlen + clen > cd.length) throw new ZipError('broken');
      const name = cd.toString('utf8', p + 46, p + 46 + nlen);
      p += 46 + nlen + xlen + clen;
      // Some programs also list the folder itself. It holds nothing.
      if (name === 'files/' && usize === 0) continue;
      if (!nameOk(name)) throw new ZipError('bad_name', name);
      if (lower.has(name.toLowerCase())) throw new ZipError('twice', name);
      if (flags & 0x2041) throw new ZipError('encrypted', name);
      if (method !== 0 && method !== 8) throw new ZipError('method', name);
      if (csize === 0xffffffff || usize === 0xffffffff || pos === 0xffffffff) throw new ZipError('zip64');
      if (method === 0 && csize !== usize) throw new ZipError('broken', name);
      if (pos + 30 + nlen + csize > cdPos) throw new ZipError('broken', name);
      total += usize;
      if (total > maxBytes) throw new ZipError('too_big');
      lower.add(name.toLowerCase());
      entries.set(name, { name, method, crc, csize, size: usize, pos });
    }
    if (p !== cd.length) throw new ZipError('broken');
    if (entries.size > maxFiles + 1) throw new ZipError('too_many');   // trail.json on top

    // One entry, unpacked and compared with its announced size and checksum.
    const read = async name => {
      const e = entries.get(name);
      if (!e) throw new ZipError('missing', name);
      const head = await readAt(fh, e.pos, 30);
      if (head.readUInt32LE(0) !== LOCAL) throw new ZipError('broken', name);
      const nlen = head.readUInt16LE(26), xlen = head.readUInt16LE(28);
      const own = await readAt(fh, e.pos + 30, nlen);
      if (own.toString('utf8') !== name) throw new ZipError('broken', name);
      const start = e.pos + 30 + nlen + xlen;
      if (start + e.csize > cdPos) throw new ZipError('broken', name);
      const raw = await readAt(fh, start, e.csize);
      let out = raw;
      if (e.method === 8) {
        // One byte more than announced is already too much, and stops it there.
        try { out = await inflateRaw(raw, { maxOutputLength: e.size + 1 }); }
        catch (err) { throw new ZipError('broken', name); }
      }
      if (out.length !== e.size || (zlib.crc32(out) >>> 0) !== e.crc) throw new ZipError('broken', name);
      return out;
    };
    return { entries, read, close: () => fh.close().catch(() => {}) };
  } catch (e) { await fh.close().catch(() => {}); throw e; }
}

// What is packed small already is stored as it is; the rest is squeezed.
const PACKED = /\.(jpe?g|png|webp|gif|mp3|m4a|aac|ogg|oga|mp4|m4v|webm|zip|7z|rar|usdz|docx|xlsx|pptx|odt|ods|odp|epub|kmz)$/i;

// Writes a trail file into a stream: trail.json first, then the uploads. The
// caller has checked that every file is there.
function writeZip(out, json, files) {
  return new Promise((resolve, reject) => {
    const zip = archiver('zip', { zlib: { level: 6 } });
    const fail = e => { zip.abort(); reject(e); };
    zip.on('error', fail);
    zip.on('warning', fail);                 // a file that vanished meanwhile
    out.on('error', fail);
    out.on('finish', resolve);
    out.on('close', () => { zip.abort(); resolve(); });     // also when the download was cancelled
    zip.pipe(out);
    zip.append(json, { name: 'trail.json' });
    for (const f of files) zip.file(f.path, { name: f.name, store: PACKED.test(f.name) });
    zip.finalize();
  });
}

module.exports = { openZip, writeZip, ZipError };
