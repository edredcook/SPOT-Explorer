'use strict';
// The GIF writer behind saved clips (web/gif.js): its palette, its LZW codes and the file it writes, read back
// with a small GIF reader written here from the GIF89a specification.
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../web/gif.js');

// ---------- a small GIF reader ----------
function unlzw(minSize, data, count) {
  const clear = 1 << minSize, eoi = clear + 1, out = [];
  let size, next, dict, prev = null, bit = 0;
  const reset = () => { dict = []; for (let i = 0; i < clear; i++) dict[i] = [i]; next = eoi + 1; size = minSize + 1; prev = null; };
  const read = () => { let v = 0; for (let i = 0; i < size; i++, bit++) v |= ((data[bit >> 3] >> (bit & 7)) & 1) << i; return v; };
  reset();
  for (;;) {
    if (bit + size > data.length * 8) throw Error('ran out of codes');
    const code = read();
    if (code === clear) { reset(); continue; }
    if (code === eoi) break;
    let entry;
    if (code < next && dict[code]) entry = dict[code];
    else if (code === next && prev) entry = prev.concat(prev[0]);
    else throw Error(`bad code ${code} (next ${next})`);
    for (const v of entry) out.push(v);
    if (prev && next < 4096) { dict[next++] = prev.concat(entry[0]); if (next >= 1 << size && size < 12) size++; }
    prev = entry;
  }
  assert.equal(out.length, count, 'pixel count');
  return out;
}
function readGif(bytes) {
  let p = 0;
  const u8 = () => bytes[p++], u16 = () => { const v = bytes[p] | bytes[p + 1] << 8; p += 2; return v; };
  const sub = () => { const parts = []; for (let n = u8(); n; n = u8()) { parts.push(...bytes.subarray(p, p + n)); p += n; } return Uint8Array.from(parts); };
  assert.equal(Buffer.from(bytes.subarray(0, 6)).toString(), 'GIF89a'); p = 6;
  const w = u16(), h = u16(), flags = u8(); u8(); u8();
  const colours = flags & 0x80 ? 2 << (flags & 7) : 0, table = [];
  for (let i = 0; i < colours; i++) table.push([u8(), u8(), u8()]);
  const screen = new Int16Array(w * h).fill(-1), frames = [];
  let loop = null, gce = null;
  for (;;) {
    const b = u8();
    if (b === 0x3B) break;
    if (b === 0x21) {
      const label = u8();
      if (label === 0xF9) { u8(); const f = u8(), delay = u16(), see = u8(); u8(); gce = {delay, see: f & 1 ? see : -1, disposal: (f >> 2) & 7}; }
      else if (label === 0xFF) { const n = u8(), id = Buffer.from(bytes.subarray(p, p + n)).toString(); p += n; const d = sub(); if (id === 'NETSCAPE2.0') loop = d[1] | d[2] << 8; }
      else sub();
      continue;
    }
    assert.equal(b, 0x2C, `image block at ${p - 1}`);
    const x = u16(), y = u16(), rw = u16(), rh = u16(); assert.equal(u8() & 0x80, 0, 'no local table');
    const ix = unlzw(u8(), sub(), rw * rh);
    for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) { const v = ix[j * rw + i]; if (v !== gce?.see) screen[(y + j) * w + x + i] = v; }
    frames.push({x, y, rw, rh, delay: gce?.delay, disposal: gce?.disposal, screen: Int16Array.from(screen)});
    gce = null;
  }
  return {w, h, table, loop, frames};
}
const bytesOf = parts => Uint8Array.from(Buffer.concat(parts.map(b => Buffer.from(b))));

// ---------- pictures ----------
function picture(w, h, paint) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = paint(x, y), i = (y * w + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; }
  return px;
}
const RED = [200, 30, 40], SEA = [114, 160, 207], INK = [20, 30, 60];

test('the palette holds a few flat colours exactly', () => {
  const pal = G.palette([picture(40, 20, (x, y) => x < 20 ? RED : y < 10 ? SEA : INK)]);
  assert.deepEqual(pal.map(String).sort(), [RED, SEA, INK].map(String).sort());
});

test('the palette never has more than 255 colours, leaving one number for see-through', () => {
  const px = picture(256, 64, (x, y) => [x, y * 4, (x * 7 + y * 13) & 255]);
  const pal = G.palette([px]);
  assert.ok(pal.length <= 255 && pal.length > 200, `${pal.length} colours`);
  assert.equal(G.palette([px], 16).length, 16);
});

test('each pixel takes its nearest palette colour, and dithering only nudges it', () => {
  const pal = [[0, 0, 0], [255, 255, 255], RED];
  const px = picture(8, 8, x => x < 3 ? [10, 10, 10] : x < 6 ? [240, 240, 240] : RED);
  const plain = G.mapper(pal)(px, 8, 8);
  assert.deepEqual([...plain.subarray(0, 8)], [0, 0, 0, 1, 1, 1, 2, 2]);
  const greys = [[0, 0, 0], [112, 112, 112], [144, 144, 144], [255, 255, 255]], grey = picture(8, 8, () => [128, 128, 128]);
  const dithered = G.mapper(greys, 1)(grey, 8, 8);
  assert.deepEqual([...new Set(dithered)].sort(), [1, 2], 'a grey between two palette greys dithers between them, and only them');
  assert.equal(new Set(G.mapper(greys, 0)(grey, 8, 8)).size, 1, 'without dithering it is one colour');
});

test('LZW codes read back to the same numbers, across table resets', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const n of [1, 2, 300, 5000, 120000]) {
    // runs and noise, so the table both fills and grows past 4,096 codes
    const ix = new Uint8Array(n); for (let i = 0; i < n; i++) ix[i] = rnd() < .3 ? Math.floor(rnd() * 255) : i % 50 < 25 ? 3 : 9;
    const blocks = G.lzw(ix), minSize = blocks[0][0], data = [];
    for (const b of blocks.slice(1, -1)) { assert.ok(b[0] > 0 && b[0] <= 255 && b.length === b[0] + 1); data.push(...b.subarray(1)); }
    assert.deepEqual(blocks.at(-1), Uint8Array.of(0));
    assert.deepEqual(unlzw(minSize, Uint8Array.from(data), n), [...ix], `${n} numbers`);
  }
});

test('the file reads back frame for frame, keeping only what changed', () => {
  const w = 64, h = 40, pal = [RED, SEA, INK, [250, 250, 20]];
  const map = G.mapper(pal), shots = [];
  for (let f = 0; f < 6; f++) shots.push(map(picture(w, h, (x, y) => (x - 10 - f * 8) ** 2 + (y - 20) ** 2 < 40 ? pal[3] : y < 6 ? INK : SEA), w, h).slice());
  shots.splice(3, 0, shots[2].slice()); // the same picture twice
  const file = G.writer(w, h, pal, true);
  shots.forEach(ix => file.frame(ix, 8));
  const gif = readGif(bytesOf(file.end()));
  assert.equal(gif.w, w); assert.equal(gif.h, h); assert.equal(gif.loop, 0, 'loops for ever');
  assert.equal(gif.table.length, 256);
  assert.equal(gif.frames.length, 6, 'the repeated picture is not written again');
  assert.deepEqual(gif.frames.map(f => f.delay), [8, 8, 16, 8, 8, 8], 'it stays up for both turns instead');
  const unique = shots.filter((s, i) => i !== 3);
  gif.frames.forEach((f, i) => { assert.deepEqual([...f.screen], [...unique[i]], `frame ${i}`); assert.equal(f.disposal, 1); });
  // after the first, a frame covers only the moving disc, not the still band along the top
  for (const f of gif.frames.slice(1)) { assert.ok(f.y >= 6 && f.rh < h && f.rw < w, JSON.stringify(f)); }
});

test('a clip set to play once has no loop block', () => {
  const file = G.writer(4, 4, [RED, SEA], false);
  file.frame(new Uint8Array(16), 10); file.frame(new Uint8Array(16).fill(1), 10);
  const gif = readGif(bytesOf(file.end()));
  assert.equal(gif.loop, null);
  assert.equal(gif.frames.length, 2);
  assert.deepEqual([...gif.frames[1].screen], new Array(16).fill(1));
});
