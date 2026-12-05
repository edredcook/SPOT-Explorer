'use strict';
// Relief for the Maps tab, shaded in the page the same way as the globe's
// Relief look: light from the north-west, 42 degrees up, drawn as a grey layer
// that the map blends over its colours with soft-light. Mid-grey (128) leaves a
// colour as it is, so mountains and the sea floor show without changing what
// the colours say. Heights come from Terrain Tiles on AWS (Mapzen/Tilezen
// "terrarium" PNGs, no key; height in metres = R*256 + G + B/256 - 32768),
// read straight from the PNG numbers rather than through a canvas, which
// privacy protections may perturb. Their sources are listed at ATTRIBUTION.
(function () {
  const TAU = 2 * Math.PI, SIZE = 256, MAX_ZOOM = 15, EARTH = 40075016.686;
  const HOSTS = ['https://elevation-tiles-prod.s3.amazonaws.com/terrarium/', 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'];
  const ATTRIBUTION = 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md';
  const AZIMUTH = 315 * Math.PI / 180, ALTITUDE = 42 * Math.PI / 180;
  const LX = Math.cos(ALTITUDE) * Math.sin(AZIMUTH), LY = Math.cos(ALTITUDE) * Math.cos(AZIMUTH), LZ = Math.sin(ALTITUDE);
  const tileKey = (z, x, y) => z + '/' + x + '/' + y;

  // ---- reading a tile ----
  async function inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  // 8-bit RGB or RGBA, not interlaced: what terrarium tiles are. Anything else throws.
  async function decodePNG(buffer) {
    const bytes = new Uint8Array(buffer), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), signature = [137, 80, 78, 71, 13, 10, 26, 10];
    if (bytes.length < 8 || signature.some((v, i) => bytes[i] !== v)) throw Error('Not a PNG.');
    let offset = 8, width = 0, height = 0, channels = 0; const parts = [];
    while (offset + 12 <= bytes.length) {
      const length = view.getUint32(offset), name = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)), start = offset + 8;
      if (start + length + 4 > bytes.length) throw Error('Truncated PNG.');
      if (name === 'IHDR') {
        width = view.getUint32(start); height = view.getUint32(start + 4);
        const depth = bytes[start + 8], type = bytes[start + 9];
        if (depth !== 8 || (type !== 2 && type !== 6) || bytes[start + 12]) throw Error('Unexpected PNG format.');
        channels = type === 2 ? 3 : 4;
      } else if (name === 'IDAT') parts.push(bytes.subarray(start, start + length));
      else if (name === 'IEND') break;
      offset = start + length + 4;
    }
    if (!channels || !width || !height || !parts.length) throw Error('Unexpected PNG format.');
    const joined = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0)); let at = 0;
    for (const p of parts) { joined.set(p, at); at += p.length; }
    const raw = await inflate(joined), stride = width * channels, out = new Uint8Array(stride * height);
    if (raw.length < (stride + 1) * height) throw Error('Truncated PNG.');
    for (let y = 0; y < height; y++) {
      const filter = raw[y * (stride + 1)], source = y * (stride + 1) + 1, row = y * stride, previous = row - stride;
      if (filter > 4) throw Error('Unexpected PNG filter.');
      for (let i = 0; i < stride; i++) {
        const x = raw[source + i], a = i >= channels ? out[row + i - channels] : 0, b = y ? out[previous + i] : 0, c = y && i >= channels ? out[previous + i - channels] : 0;
        let p = 0;
        if (filter === 1) p = a; else if (filter === 2) p = b; else if (filter === 3) p = (a + b) >> 1;
        else if (filter === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        out[row + i] = (x + p) & 255;
      }
    }
    return {width, height, channels, data: out};
  }
  function heights(image) {
    const {width, height, channels, data} = image, out = new Float32Array(width * height);
    for (let i = 0, j = 0; i < out.length; i++, j += channels) out[i] = data[j] * 256 + data[j + 1] + data[j + 2] / 256 - 32768;
    return out;
  }

  // ---- shading ----
  // Slopes are exaggerated more the further out the map is, so mountains
  // still show on the world view, as on the globe: doubling for every 3.3
  // zoom levels out from the deepest tiles, and faster beyond level 6.
  function exaggeration(z) {
    const zz = Math.max(0, Math.min(MAX_ZOOM, z));
    return 2 ** ((MAX_ZOOM - zz) * .3 + Math.max(0, 6 - zz) * .8);
  }
  // The soft-light tone for each pixel of tile (z, y): 128 is flat land.
  // Land is lit like the globe's relief. The sea floor is lighter over the
  // shelves and darker in the deep ocean, as on the globe, with its ridges
  // shaded at 40% strength.
  function shade(h, z, y, size = SIZE) {
    const out = new Uint8ClampedArray(size * size), n = 2 ** z, ex = exaggeration(z);
    for (let r = 0; r < size; r++) {
      const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + (r + .5) / size) / n)));
      const metres = EARTH * Math.cos(lat) / (size * n);
      const up = r ? r - 1 : r, down = r < size - 1 ? r + 1 : r, ky = ex / ((down - up) * metres);
      for (let c = 0; c < size; c++) {
        const left = c ? c - 1 : c, right = c < size - 1 ? c + 1 : c, i = r * size + c;
        const nx = -(h[r * size + right] - h[r * size + left]) * ex / ((right - left) * metres);
        const ny = (h[down * size + c] - h[up * size + c]) * ky;
        const lit = (nx * LX + ny * LY + LZ) / Math.sqrt(nx * nx + ny * ny + 1) - LZ;
        const height = h[i];
        if (height >= 0) out[i] = Math.max(20, Math.min(235, 128 + lit * 230));
        else {
          const depth = -height, lift = 30 * Math.min(1, depth / 120), deep = 75 * Math.min(1, Math.max(0, (depth - 200) / 5300)) ** .6;
          out[i] = Math.max(40, Math.min(230, 128 + lift - deep + lit * 90));
        }
      }
    }
    return out;
  }

  // ---- which tiles ----
  // One tile pixel to about one CSS pixel: relief is soft, so that is sharp enough.
  function tileZoom(scale) { return Math.max(0, Math.min(MAX_ZOOM, Math.round(Math.log2(scale * TAU / SIZE)))); }
  function visibleTiles(camera, width, height, z) {
    const n = 2 ** z, size = camera.scale * TAU / n, left = camera.tx - Math.PI * camera.scale, top = camera.ty - Math.PI * camera.scale, list = [];
    const x0 = Math.floor(-left / size), x1 = Math.floor((width - left) / size), y0 = Math.max(0, Math.floor(-top / size)), y1 = Math.min(n - 1, Math.floor((height - top) / size));
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) list.push({z, x, y, wx: ((x % n) + n) % n, left: left + x * size, top: top + y * size, size});
    const cx = width / 2, cy = height / 2;
    return list.sort((a, b) => Math.hypot(a.left + a.size / 2 - cx, a.top + a.size / 2 - cy) - Math.hypot(b.left + b.size / 2 - cx, b.top + b.size / 2 - cy));
  }

  // ---- the layer ----
  // options: container, view() -> {camera, width, height} or null, fetch (optional).
  function create(options) {
    const doc = options.document || document, canvas = doc.createElement('canvas'), context = canvas.getContext('2d');
    canvas.className = 'map-relief-canvas'; canvas.setAttribute('aria-hidden', 'true'); options.container.append(canvas);
    const tiles = new Map(), get = options.fetch || ((url, signal) => fetch(url, {signal, mode: 'cors', credentials: 'omit'}));
    let frame = null, shown = false, inFlight = 0, host = 0, failures = 0, lastZoom = null, zoomSince = 0, zoomTimer = null;
    function start(entry) {
      const controller = new AbortController(); entry.controller = controller; entry.state = 'loading'; inFlight++;
      const path = entry.z + '/' + entry.wx + '/' + entry.y + '.png';
      const load = from => get(HOSTS[from] + path, controller.signal).then(r => { if (!r.ok) throw Error('Relief tile ' + r.status); return r.arrayBuffer(); });
      // If the first address is refused (a network or CORS error), try the bucket's other address.
      load(host).catch(error => { if (error.name === 'AbortError' || /Relief tile/.test(error.message)) throw error; host = 1 - host; return load(host); })
        .then(decodePNG).then(image => {
          const tone = shade(heights(image), entry.z, entry.y, image.width), pixels = new Uint8ClampedArray(tone.length * 4);
          for (let i = 0, j = 0; i < tone.length; i++, j += 4) { pixels[j] = pixels[j + 1] = pixels[j + 2] = tone[i]; pixels[j + 3] = 255; }
          const c = doc.createElement('canvas'); c.width = image.width; c.height = image.height;
          c.getContext('2d').putImageData(new ImageData(pixels, image.width, image.height), 0, 0);
          entry.canvas = c; entry.state = 'ready'; failures = 0;
        })
        .catch(error => { if (error.name === 'AbortError') { entry.state = 'aborted'; return; } entry.state = 'error'; entry.retry = Date.now() + 8000 * Math.min(8, ++failures); })
        .finally(() => { inFlight--; entry.controller = null; entry.used = performance.now(); schedule(); });
    }
    function schedule() { if (frame === null && shown) frame = requestAnimationFrame(() => { frame = null; draw(); }); }
    // Each wanted tile, or failing that the nearest loaded tile above it.
    function cover(t) {
      for (let up = 0; up <= Math.min(5, t.z); up++) {
        const z = t.z - up, f = 2 ** up, entry = tiles.get(tileKey(z, ((t.wx >> up)), t.y >> up));
        if (entry?.state === 'ready') {
          const part = SIZE / f;
          return {entry, sx: (t.wx % f) * part, sy: (t.y % f) * part, size: part};
        }
      }
      return null;
    }
    function draw() {
      const v = shown ? options.view() : null;
      if (!v || !v.width) return;
      const ratio = window.devicePixelRatio || 1, W = Math.max(1, Math.round(v.width * ratio)), H = Math.max(1, Math.round(v.height * ratio));
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      context.setTransform(1, 0, 0, 1, 0, 0); context.clearRect(0, 0, W, H);
      context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high';
      const z = tileZoom(v.camera.scale), list = visibleTiles(v.camera, v.width, v.height, z), now = performance.now(), wanted = new Set();
      // A zoom fetches only once the wheel or pinch rests on a level, so the
      // levels it passes through are not requested. Loaded tiles keep showing.
      if (z !== lastZoom) { lastZoom = z; zoomSince = now; clearTimeout(zoomTimer); zoomTimer = setTimeout(schedule, 170); }
      const settled = now - zoomSince > 150;
      for (const t of list) {
        const key = tileKey(t.z, t.wx, t.y); wanted.add(key);
        let entry = tiles.get(key);
        if (!entry) { entry = {z: t.z, wx: t.wx, y: t.y}; tiles.set(key, entry); }
        if (settled && (!entry.state || entry.state === 'aborted' || (entry.state === 'error' && now > entry.retry)) && inFlight < 6) start(entry);
        const c = cover(t);
        if (!c) continue;
        c.entry.used = now;
        const x0 = Math.round(t.left * ratio), y0 = Math.round(t.top * ratio), x1 = Math.round((t.left + t.size) * ratio), y1 = Math.round((t.top + t.size) * ratio);
        context.drawImage(c.entry.canvas, c.sx, c.sy, c.size, c.size, x0, y0, x1 - x0, y1 - y0);
      }
      // Stop fetching what is no longer in view, and keep at most 220 tiles.
      for (const [key, entry] of tiles) if (entry.state === 'loading' && !wanted.has(key)) entry.controller?.abort();
      if (tiles.size > 220) [...tiles.entries()].filter(([key, e]) => !wanted.has(key) && e.state !== 'loading').sort((a, b) => (a[1].used || 0) - (b[1].used || 0))
        .slice(0, tiles.size - 220).forEach(([key]) => tiles.delete(key));
    }
    return {
      update() { schedule(); },
      show(on) {
        shown = !!on; canvas.hidden = !shown;
        if (shown) schedule();
        else { for (const entry of tiles.values()) entry.controller?.abort(); if (frame !== null) cancelAnimationFrame(frame); frame = null; context.clearRect(0, 0, canvas.width, canvas.height); }
      },
      stats() { const s = {}; for (const e of tiles.values()) s[e.state || 'queued'] = (s[e.state || 'queued'] || 0) + 1; return s; },
    };
  }

  const api = {create, decodePNG, heights, shade, exaggeration, tileZoom, visibleTiles, HOSTS, ATTRIBUTION, SIZE, MAX_ZOOM};
  if (typeof window !== 'undefined') window.SPOTRelief = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
