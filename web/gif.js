'use strict';
// GIF writer for saved clips (clip.js; Ed, 6 Dec 2026: GIF for places a video won't play, such as email and chat).
// Runs as a background worker, so the page does not freeze, and as a module for the tests.
//   One palette for the whole clip (up to 255 colours, by median cut over sample frames), so colours do not flicker between frames.
//   Optional ordered dithering (a 4 x 4 Bayer pattern, the same at each pixel every frame), for the globe's shading and relief.
//   Each frame after the first keeps only the rectangle that changed, with unchanged pixels see-through (index 255), and a frame
//   with no change adds its time to the one before, so still titles, keys and captions cost almost nothing.
//   LZW compression as in the GIF89a specification (codes of 9 to 12 bits, a clear code when the table is full).
// Worker messages: {type: 'start', w, h, loop, dither, samples: [Uint8ClampedArray RGBA]} then {type: 'frame', data, delay}
// (delay in hundredths of a second; answered by {type: 'ack'}) and {type: 'end'}, answered by {type: 'done', blob}.
(function (root) {
  const CLEAR = 256, EOI = 257, SEE = 255;

  // ---------- palette ----------
  // Median cut over a histogram of 5 bits a channel, weighted by how often each colour is seen.
  function palette(samples, max = 255) {
    const count = new Uint32Array(32768), sr = new Float64Array(32768), sg = new Float64Array(32768), sb = new Float64Array(32768);
    for (const px of samples) {
      const step = Math.max(1, Math.floor(px.length / 4 / 400000)) * 4;
      for (let i = 0; i < px.length; i += step) {
        const r = px[i], g = px[i + 1], b = px[i + 2], k = (r >> 3) << 10 | (g >> 3) << 5 | b >> 3;
        count[k]++; sr[k] += r; sg[k] += g; sb[k] += b;
      }
    }
    const bins = [];
    for (let k = 0; k < 32768; k++) if (count[k]) bins.push(k);
    if (!bins.length) return [[0, 0, 0]];
    const ch = (k, c) => c === 0 ? k >> 10 : c === 1 ? (k >> 5) & 31 : k & 31;
    const box = list => {
      let n = 0; const lo = [31, 31, 31], hi = [0, 0, 0];
      for (const k of list) { n += count[k]; for (let c = 0; c < 3; c++) { const v = ch(k, c); if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } }
      const span = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], axis = span.indexOf(Math.max(...span));
      return {list, n, axis, span: span[axis]};
    };
    const boxes = [box(bins)];
    while (boxes.length < max) {
      // split the box with the most spread, weighted by how many pixels it holds
      let best = -1, score = 0;
      boxes.forEach((b, i) => { const s = b.span * Math.sqrt(b.n); if (b.list.length > 1 && b.span > 0 && s > score) { score = s; best = i; } });
      if (best < 0) break;
      const b = boxes[best], a = b.axis;
      b.list.sort((x, y) => ch(x, a) - ch(y, a));
      let half = b.n / 2, cut = 0;
      for (; cut < b.list.length - 1; cut++) { half -= count[b.list[cut]]; if (half <= 0) break; }
      cut = Math.max(1, Math.min(b.list.length - 1, cut + 1));
      boxes.splice(best, 1, box(b.list.slice(0, cut)), box(b.list.slice(cut)));
    }
    return boxes.map(b => {
      let n = 0, r = 0, g = 0, bl = 0;
      for (const k of b.list) { n += count[k]; r += sr[k]; g += sg[k]; bl += sb[k]; }
      return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
    });
  }

  // ---------- pixels to palette numbers ----------
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);
  function mapper(pal, dither = 0) {
    const cache = new Int16Array(262144).fill(-1);
    const near = key => {
      const r = (key >> 12) << 2 | 2, g = ((key >> 6) & 63) << 2 | 2, b = (key & 63) << 2 | 2;
      let best = 0, bd = Infinity;
      for (let i = 0; i < pal.length; i++) { const p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b, d = 2 * dr * dr + 4 * dg * dg + 3 * db * db; if (d < bd) { bd = d; best = i; } }
      cache[key] = best; return best;
    };
    const amp = dither * 32;
    // px: RGBA bytes, w x h -> Uint8Array of palette numbers
    return (px, w, h, out = new Uint8Array(w * h)) => {
      for (let y = 0, i = 0, o = 0; y < h; y++) {
        const row = (y & 3) << 2;
        for (let x = 0; x < w; x++, i += 4, o++) {
          let r = px[i], g = px[i + 1], b = px[i + 2];
          if (amp) { const d = BAYER[row | (x & 3)] * amp; r = Math.max(0, Math.min(255, r + d)); g = Math.max(0, Math.min(255, g + d)); b = Math.max(0, Math.min(255, b + d)); }
          const key = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2, c = cache[key];
          out[o] = c >= 0 ? c : near(key);
        }
      }
      return out;
    };
  }

  // ---------- LZW ----------
  // codes for a run of palette numbers (8-bit), packed least significant bit first and cut into blocks of up to 255 bytes
  const STAMP = new Int32Array(1 << 20), CODE = new Int16Array(1 << 20);
  let gen = 0;
  function lzw(ix) {
    const minSize = 8, out = [];
    let buf = new Uint8Array(Math.max(1024, ix.length >> 1)), p = 0, cur = 0, shift = 0, size = minSize + 1, next = EOI + 1;
    const put = code => {
      cur |= code << shift; shift += size;
      while (shift >= 8) { if (p === buf.length) { const b = new Uint8Array(buf.length * 2); b.set(buf); buf = b; } buf[p++] = cur & 255; cur >>>= 8; shift -= 8; }
    };
    gen++; put(CLEAR);
    let prefix = ix[0];
    for (let i = 1; i < ix.length; i++) {
      const k = ix[i], key = prefix << 8 | k;
      if (STAMP[key] === gen) { prefix = CODE[key]; continue; }
      put(prefix);
      if (next === 4096) { put(CLEAR); next = EOI + 1; size = minSize + 1; gen++; }
      else { if (next >= 1 << size) size++; STAMP[key] = gen; CODE[key] = next++; }
      prefix = k;
    }
    put(prefix); put(EOI);
    if (shift > 0) { if (p === buf.length) { const b = new Uint8Array(buf.length + 1); b.set(buf); buf = b; } buf[p++] = cur & 255; }
    out.push(Uint8Array.of(minSize));
    for (let i = 0; i < p; i += 255) { const n = Math.min(255, p - i), blk = new Uint8Array(n + 1); blk[0] = n; blk.set(buf.subarray(i, i + n), 1); out.push(blk); }
    out.push(Uint8Array.of(0));
    return out;
  }

  // ---------- the file ----------
  const u16 = v => [v & 255, (v >> 8) & 255];
  function writer(w, h, pal, loop) {
    const parts = [], table = new Uint8Array(768);
    pal.forEach((c, i) => table.set(c, i * 3));
    parts.push(new TextEncoder().encode('GIF89a'), Uint8Array.of(...u16(w), ...u16(h), 0xF7, 0, 0), table);
    if (loop) parts.push(Uint8Array.of(0x21, 0xFF, 11, ...new TextEncoder().encode('NETSCAPE2.0'), 3, 1, 0, 0, 0));
    let prev = null, pending = null;
    const flush = () => {
      if (!pending) return;
      const {x, y, rw, rh, ix, delay, see} = pending;
      parts.push(Uint8Array.of(0x21, 0xF9, 4, (1 << 2) | (see ? 1 : 0), ...u16(Math.max(2, Math.min(65535, delay))), see ? SEE : 0, 0));
      parts.push(Uint8Array.of(0x2C, ...u16(x), ...u16(y), ...u16(rw), ...u16(rh), 0));
      for (const b of lzw(ix)) parts.push(b);
      pending = null;
    };
    return {
      // ix: the frame's palette numbers (w x h); delay: hundredths of a second
      frame(ix, delay) {
        if (!prev) { pending = {x: 0, y: 0, rw: w, rh: h, ix: ix.slice(), delay, see: false}; prev = ix.slice(); return; }
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) if (ix[o] !== prev[o]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < 0) { pending.delay += delay; return; } // nothing changed: the frame before stays up longer
        flush();
        const rw = x1 - x0 + 1, rh = y1 - y0 + 1, sub = new Uint8Array(rw * rh);
        for (let y = 0; y < rh; y++) for (let x = 0, o = (y0 + y) * w + x0; x < rw; x++, o++) { const v = ix[o]; sub[y * rw + x] = v === prev[o] ? SEE : v; prev[o] = v; }
        pending = {x: x0, y: y0, rw, rh, ix: sub, delay, see: true};
      },
      end() { flush(); parts.push(Uint8Array.of(0x3B)); return parts; },
    };
  }

  const api = {palette, mapper, lzw, writer};

  // ---------- as a worker ----------
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
    let job = null;
    root.onmessage = e => {
      const m = e.data;
      try {
        if (m.type === 'start') {
          const pal = palette(m.samples || [], 255);
          job = {w: m.w, h: m.h, map: mapper(pal, m.dither || 0), file: writer(m.w, m.h, pal, m.loop), ix: new Uint8Array(m.w * m.h)};
        } else if (m.type === 'frame') {
          job.file.frame(job.map(new Uint8ClampedArray(m.data), job.w, job.h, job.ix), m.delay);
          root.postMessage({type: 'ack'});
        } else if (m.type === 'end') {
          root.postMessage({type: 'done', blob: new Blob(job.file.end(), {type: 'image/gif'})});
          job = null;
        }
      } catch (err) { root.postMessage({type: 'error', message: String(err && err.message || err)}); }
    };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SPOTGif = api;
})(typeof self !== 'undefined' ? self : this);
