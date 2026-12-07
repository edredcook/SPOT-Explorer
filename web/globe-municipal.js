'use strict';
// Municipal areas on the SPOT globe. Uses the Maps tab's own municipal tiles
// (which native unit owns each pixel), coloured here from values already in the
// page and draped on the globe through globe-core's addTiles. Like the flat map,
// no municipal vectors are fetched. The unit borders are found from the same
// tile (one request per square, and the lines sit exactly on the areas' edges),
// and the tile set's coverage map means no square outside the country is asked for.
// Needs municipal_tiles.js (SPOTMunicipalTiles) and globe-core.js.
//
// SPOTGlobeMunicipal.layer(api, {country, colour(id) -> css colour | [r, g, b] | null (no data: grey),
//   palette(ids) -> Uint32Array (in place of colour: one packed colour per unit, from 1; alpha 0 leaves a unit out),
//   mode: 'fill' (shaded, white borders) | 'borders' (white borders only), borderAlpha (borders mode, 0-1),
//   minZoom (globe zoom where the areas fade in), maxLevel, order (addTiles' order), visible, onError(error),
//   nations (true: dark national borders where the units meet another country's: SPOTMunicipalTiles.nations)})
// returns {country, ready: Promise<controller | null when the country has no areas>, tileset, idOf(unit),
//   select(id | null), recolour(colour, filter(data) -> bool), setMode(mode), show(b), remove(), stats()}.
// pick hits (from api.pickTiles or on.tile) are {id, unit, country}; a unit left out by the palette is not picked.
// country 'WLD' is every country's municipalities in one set of squares (municipal_tiles.py WORLD).
(function () {
  const TILE = 512, N = TILE * TILE, MISSING = [205, 206, 205], SEL = [233, 137, 54], SEL_TINT = 0.35;
  // unit borders, as the Maps tab draws them: 70% white, 0.75 CSS px (here two texels at 3/4 strength), fading to a quarter for
  // units only a few texels across (BORDER_FADE in municipal_tiles.py), so crowded areas keep their colour
  const B_ALPHA = 178 * 0.75, B_FADE = [0.25, 6, 26];
  const pack = (r, g, b, a) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  // CSS colour to [r, g, b], through a canvas so any CSS colour works; cached
  const rgbOf = (() => {
    const cache = new Map(); let g = null;
    return c => {
      if (c == null || c === false) return null;
      if (Array.isArray(c)) return c;
      let v = cache.get(c); if (v) return v;
      if (!g) g = document.createElement('canvas').getContext('2d');
      g.fillStyle = '#000'; g.fillStyle = c; const s = g.fillStyle;
      v = s[0] === '#' ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : (s.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
      cache.set(c, v); return v;
    };
  })();

  // the tile set's coverage map (municipal_tiles.coverage) as covers(z, x, y); squares finer than its last level use their ancestor
  function coverOf(t) {
    if (!Array.isArray(t.coverage) || !t.coverage.length || typeof atob !== 'function') return null;
    const L = t.coverage.map(([x0, y0, cols, rows, b64]) => { const s = atob(b64), bits = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bits[i] = s.charCodeAt(i); return {x0, y0, cols, rows, bits}; });
    const top = L.length - 1;
    return (z, x, y) => {
      if (z > top) { const d = z - top; x = Math.floor(x / 2 ** d); y = Math.floor(y / 2 ** d); z = top; }
      const c = L[z], n = 2 ** z, i = ((x - c.x0) % n + n) % n, j = y - c.y0;
      if (i >= c.cols || j < 0 || j >= c.rows) return false;
      const k = j * c.cols + i; return !!(c.bits[k >> 3] & (128 >> (k & 7)));
    };
  }
  // borders from the unit tile: a texel beside another unit (or none) is on a border; the stronger of the two units' strengths
  function edges(idx, units) {
    const x0 = new Uint16Array(units + 1).fill(TILE), x1 = new Uint16Array(units + 1), y0 = new Uint16Array(units + 1).fill(TILE), y1 = new Uint16Array(units + 1);
    for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, i++) {
      const u = idx[i]; if (!u) continue;
      if (x < x0[u]) x0[u] = x; if (x > x1[u]) x1[u] = x; if (y < y0[u]) y0[u] = y; if (y > y1[u]) y1[u] = y;
    }
    // a unit's size across, in texels; one reaching the square's edge may be bigger than it looks here, so it counts as big
    const f = new Float32Array(units + 1);
    for (let u = 1; u <= units; u++) {
      if (x0[u] > x1[u]) continue;
      const big = !x0[u] || !y0[u] || x1[u] === TILE - 1 || y1[u] === TILE - 1, size = Math.max(x1[u] - x0[u], y1[u] - y0[u]) + 1;
      f[u] = big ? 1 : Math.min(1, Math.max(B_FADE[0], (size - B_FADE[1]) / B_FADE[2]));
    }
    const out = new Uint8Array(N);
    let any = false;
    for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, i++) {
      const u = idx[i]; if (!u) continue;
      let k = 0, v;
      if (x > 0 && (v = idx[i - 1]) !== u) k = Math.max(k, f[u], f[v]);
      if (x < TILE - 1 && (v = idx[i + 1]) !== u) k = Math.max(k, f[u], f[v]);
      if (y > 0 && (v = idx[i - TILE]) !== u) k = Math.max(k, f[u], f[v]);
      if (y < TILE - 1 && (v = idx[i + TILE]) !== u) k = Math.max(k, f[u], f[v]);
      if (k) { out[i] = B_ALPHA * k + 0.5 | 0; any = true; }
    }
    return any ? out : null;
  }

  // National borders, drawn by the municipal squares themselves so they lie exactly on the units' edges (SPOTMunicipalTiles
  // nations: the countries' outlines are another map's, and drift off them close in). The same ink as the Maps tab's.
  const INK = [38, 48, 61], INK_A = 0.8;
  // every country's squares on the globe now (with nations on), by place: 'z/x/y' -> Set of their data
  const SQ = new Map();
  function sqAdd(d) {
    let set = SQ.get(d.key); if (!set) SQ.set(d.key, set = new Set());
    set.add(d); set.forEach(e => { if (e !== d) e.C.renation(e); });
  }
  function sqDrop(d) {
    const set = SQ.get(d.key); if (!set || !set.delete(d)) return;
    if (!set.size) SQ.delete(d.key); else set.forEach(e => e.C.renation(e));
  }

  // squares' units and borders are worked out one per frame, across every layer, so a burst of arriving squares never stalls
  // the globe's turning (the PNG itself is inflated by the browser, off the main thread)
  const nextFrame = typeof requestAnimationFrame === 'function' ? f => requestAnimationFrame(() => f()) : f => setTimeout(f, 0);
  let turnQ = Promise.resolve();
  function inTurn(signal, fn) {
    const p = turnQ.then(() => new Promise(r => nextFrame(r))).then(() => {
      if (signal && signal.aborted) { const e = Error('Aborted'); e.name = 'AbortError'; throw e; }
      return fn();
    });
    turnQ = p.catch(() => {});
    return p;
  }

  function layer(api, o) {
    const MT = o.tiles || window.SPOTMunicipalTiles, base = o.base || '';
    let ts = null, L = null, pal = null, mode = o.mode || 'fill', sel = 0, colour = o.colour || null, gone = false, staleOnce = false, cof = null;
    const ba = o.borderAlpha != null ? o.borderAlpha : 0.75;
    const C = {country: o.country, tileset: null};
    const ix = new Map();

    function palette() {
      if (o.palette) return o.palette(ts.ids);
      const p = new Uint32Array(ts.ids.length + 1);
      ts.ids.forEach((id, i) => { const c = (colour && rgbOf(colour(id, i + 1))) || MISSING; p[i + 1] = pack(c[0], c[1], c[2], 255); });
      return p;
    }
    async function get(kind, z, x, y, signal) {
      const r = await fetch(`${ts.path}/${kind}/${z}/${x}/${y}.png`, {signal, headers: {Accept: 'image/png'}});
      if (r.status === 204) return null;
      if (r.status === 404) { stale(); throw Error('Map tiles changed on the server.'); }
      if (!r.ok) throw Error('Municipal areas could not be loaded.');
      return r.arrayBuffer();
    }
    async function load(z, x, y, signal) {
      const buf = await get('units', z, x, y, signal);
      if (!buf) return null;
      const u = await MT.decodePNG(buf);
      if (u.depth !== 16) throw Error('Unexpected map tile format.');
      return inTurn(signal, () => {
        const index = MT.decodeIndex(u.data, ts.ids.length), has = new Uint8Array(ts.ids.length + 1);
        for (let i = 0; i < N; i++) has[index[i]] = 1;
        has[0] = 0;
        const d = {index, border: edges(index, ts.ids.length), has};
        // the world's national borders need only its own square, so are found here, a square a frame; a country's wait for its neighbours'
        if (o.nations) { d.key = z + '/' + x + '/' + y; d.C = C; if (cof) d.nat = MT.nations(index, cof, null); else sqAdd(d); }
        return d;
      });
    }
    // the square's national borders, worked out when first painted and again when another country's square of the place comes or goes
    function natOf(d) {
      if (!o.nations) return null;
      if (d.nat === undefined) d.nat = MT.nations(d.index, cof, cof ? null : [...(SQ.get(d.key) || [])].filter(e => e.C !== C).map(e => e.index));
      return d.nat;
    }
    // the selected unit, as on the flat map: an orange edge (3 texels) with a white halo outside it (2 texels), and a light orange tint
    const NB2 = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    const NB3 = [...NB2, [3, 0], [-3, 0], [0, 3], [0, -3], [2, 1], [-2, 1], [2, -1], [-2, -1], [1, 2], [-1, 2], [1, -2], [-1, -2], [2, 2], [-2, 2], [2, -2], [-2, -2]];
    function mark(px, idx, borders) {
      let x0 = TILE, y0 = TILE, x1 = -1, y1 = -1;
      for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, i++) if (idx[i] === sel) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) return;
      const edge = pack(SEL[0], SEL[1], SEL[2], 255), halo = pack(255, 255, 255, 255), inner = pack(SEL[0], SEL[1], SEL[2], 120);
      for (let y = Math.max(0, y0 - 3); y <= Math.min(TILE - 1, y1 + 3); y++) for (let x = Math.max(0, x0 - 3); x <= Math.min(TILE - 1, x1 + 3); x++) {
        const i = y * TILE + x, me = idx[i] === sel;
        let near = false;
        for (const [dx, dy] of me ? NB3 : NB2) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= TILE || Y >= TILE) continue; if ((idx[Y * TILE + X] === sel) !== me) { near = true; break; } }
        if (!me) { if (near) px[i] = halo; continue; }
        if (near) { px[i] = edge; continue; }
        if (borders) { px[i] = inner; continue; }
        const c = px[i], r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
        px[i] = pack(r + (SEL[0] - r) * SEL_TINT | 0, g + (SEL[1] - g) * SEL_TINT | 0, b + (SEL[2] - b) * SEL_TINT | 0, 255);
      }
    }
    function paint(d) {
      const out = new Uint8Array(N * 4), px = new Uint32Array(out.buffer), idx = d.index, bd = d.border, nt = natOf(d);
      if (mode === 'borders') {
        // white lines only (clear pixels are white too, so the edges do not darken when the texture is smoothed)
        px.fill(pack(255, 255, 255, 0));
        if (bd) for (let i = 0; i < N; i++) if (idx[i] && bd[i]) px[i] = pack(255, 255, 255, bd[i] * ba | 0);
        if (nt) for (let i = 0; i < N; i++) if (nt[i] && (!cof || !pal || pal[idx[i]] >>> 24)) px[i] = pack(INK[0], INK[1], INK[2], INK_A * nt[i] / 2 * 255 | 0);
      }
      else {
        const ink = pack(INK[0], INK[1], INK[2], INK_A * 255 | 0);
        for (let i = 0; i < N; i++) {
          const u = idx[i]; if (!u) { if (nt && nt[i] === 2) px[i] = ink; continue; } // the gap between two countries' shapes
          const c = pal[u], a = bd ? bd[i] : 0;
          if (!(c >>> 24)) continue; // left out (another layer draws it)
          if (nt && nt[i]) { const k = INK_A * nt[i] / 2; px[i] = pack((c & 255) * (1 - k) + INK[0] * k | 0, ((c >>> 8) & 255) * (1 - k) + INK[1] * k | 0, ((c >>> 16) & 255) * (1 - k) + INK[2] * k | 0, 255); continue; }
          if (!a) { px[i] = c; continue; }
          const r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
          px[i] = pack(r + ((255 - r) * a + 127) / 255 | 0, g + ((255 - g) * a + 127) / 255 | 0, b + ((255 - b) * a + 127) / 255 | 0, 255);
        }
        // clear pixels beside a unit take its colour (still clear), so smoothing does not leave a dark rim at the country's edge
        for (let i = 0; i < N; i++) {
          if (px[i]) continue;
          const x = i % TILE, n = (x > 0 && px[i - 1]) || (x < TILE - 1 && px[i + 1]) || (i >= TILE && px[i - TILE]) || (i < N - TILE && px[i + TILE]);
          if (n && n >>> 24) px[i] = n & 0xffffff;
        }
      }
      if (sel && d.has[sel]) mark(px, idx, mode === 'borders');
      return {data: out, width: TILE, height: TILE};
    }
    function pick(d, fx, fy) {
      const x = Math.min(TILE - 1, Math.max(0, Math.floor(fx * TILE))), y = Math.min(TILE - 1, Math.max(0, Math.floor(fy * TILE))), u = d.index[y * TILE + x];
      return u && (mode !== 'fill' || !pal || pal[u] >>> 24) ? {id: ts.ids[u - 1], unit: u, country: C.country} : null;
    }
    function add() {
      pal = palette();
      // the world's squares hold every country: each unit's country, from the tile set's list of [country, first, count]
      cof = o.nations ? MT.countriesOf(ts) : null;
      L = api.addTiles({id: 'muni:' + C.country, bounds: ts.bounds, minZoom: o.minZoom || 0, maxLevel: Math.min(ts.max_zoom || 12, o.maxLevel || 12), order: o.order || 0, visible: o.visible !== false, opacity: o.opacity != null ? o.opacity : 1, covers: coverOf(ts), load, paint, pick,
        unload: d => { if (d.key && !cof) sqDrop(d); }});
    }
    async function tileset() {
      const r = await fetch(`${base}/api/municipal/tileset?country=${encodeURIComponent(C.country)}`, {cache: 'no-cache'});
      if (!r.ok) throw Error('Municipal areas could not be loaded.');
      const t = await r.json();
      return t && t.available && Array.isArray(t.ids) && t.ids.length ? t : null;
    }
    // the server's geometry changed (a new release): fetch the new tile set once and start again
    function stale() {
      if (staleOnce || gone) return; staleOnce = true;
      tileset().then(t => { if (gone || !t) return; const vis = L ? L.visible : o.visible !== false; if (L) L.remove(); ts = C.tileset = t; ix.clear(); t.ids.forEach((id, i) => ix.set(id, i + 1)); o.visible = vis; add(); staleOnce = false; }).catch(e => { if (o.onError) o.onError(e); });
    }
    C.ready = tileset().then(t => {
      if (gone || !t) return null;
      ts = C.tileset = t; t.ids.forEach((id, i) => ix.set(id, i + 1));
      add();
      return C;
    }).catch(e => { if (o.onError) o.onError(e); return null; });

    C.idOf = unit => ts && unit > 0 ? ts.ids[unit - 1] : null;
    C.has = id => ix.has(id);
    C.select = id => {
      const u = (id && ix.get(id)) || 0, old = sel; if (u === old) return; sel = u;
      if (L) L.redraw(d => !!((old && d.has[old]) || (u && d.has[u])));
    };
    // new colours; filter(data) limits the repainting to the squares it picks (data.has[unit] is 1 where a unit is in the square)
    C.recolour = (fn, filter) => { colour = fn || colour; if (!L) return; pal = palette(); if (mode === 'fill') L.redraw(filter); };
    C.setMode = m => { if (m === mode) return; mode = m; if (L) L.redraw(); };
    // another country's square of the same place came or went: this square's national borders are worked out again
    C.renation = d => { d.nat = undefined; if (L) L.redraw(x => x === d); };
    C.show = b => { o.visible = !!b; if (L) L.show(b); };
    // how strongly the areas show (0-1): the Colour strength slider over the satellite and night looks, as the Maps tab's
    C.opacity = a => { if (o.opacity === a) return; o.opacity = a; if (L) L.opacity(a); };
    C.remove = () => { gone = true; if (L) L.remove(); L = null; };
    C.stats = () => L ? L.stats() : null;
    Object.defineProperty(C, 'mode', {get: () => mode});
    Object.defineProperty(C, 'selected', {get: () => C.idOf(sel)});
    return C;
  }

  // one country's municipal results (the Globe page's endpoint), as objects; fetched once per country
  const ROWS = new Map();
  function rows(country, base) {
    if (!ROWS.has(country)) ROWS.set(country, fetch(`${base || ''}/api/municipal/globe?country=${encodeURIComponent(country)}`).then(r => { if (!r.ok) throw Error('Municipal results could not be loaded.'); return r.json(); })
      .then(d => { const cols = d.columns, by = new Map(); d.rows.forEach(q => { const s = {country}; cols.forEach((c, i) => { s[c] = q[i]; }); by.set(s.id, s); }); return by; })
      .catch(e => { ROWS.delete(country); throw e; }));
    return ROWS.get(country);
  }

  // for pages without their own loader (the homepage): areas for the countries near the middle of the view once zoomed in
  // to o.minZoom, two loading at a time and only once the view has held still for a moment; the nearest o.keep (6) stay.
  // o.countries: [{id, lon, lat}]; the other options go to layer(). Returns {pick(hit | null), current, row(hit), layers, stop()}.
  function auto(api, o) {
    const layers = new Map(), none = new Set(), keep = o.keep || 6, known = new Set(o.countries.map(r => r.id));
    let busy = 0, last = '', cur = null;
    function tick() {
      if (document.hidden || api.zoom < o.minZoom * 0.9) return;
      const cv = api.renderer.domElement, w = cv.clientWidth, h = cv.clientHeight, want = [];
      for (const r of o.countries) {
        if (r.lon == null || none.has(r.id)) continue;
        const p = api.project(api.ll(r.lon, r.lat), 1);
        if (!p.front || p.x < -w * 0.35 || p.x > w * 1.35 || p.y < -h * 0.35 || p.y > h * 1.35) continue;
        want.push([Math.hypot(p.x - w / 2, p.y - h / 2), r.id]);
      }
      // and big countries whose middle is off screen but whose land is in view
      if (api.inView) for (const v of api.inView(7)) if (known.has(v.id) && !none.has(v.id) && !want.some(x => x[1] === v.id)) want.push([v.d, v.id]);
      want.sort((a, b) => a[0] - b[0]);
      const key = want.slice(0, 3).map(x => x[1]).join() + '@' + Math.round(api.zoom * 4);
      if (key !== last) { last = key; return; }
      for (const [, id] of want) {
        if (busy >= 2) break;
        if (layers.has(id)) continue;
        busy++;
        const C = layer(api, {...o, country: id});
        layers.set(id, C);
        C.ready.then(c => { if (!c) { layers.delete(id); none.add(id); } }).finally(() => { busy--; });
      }
      // let go of the farthest beyond keep (never the one with the chosen municipality)
      const near = new Map(want.map(([d, id], i) => [id, i]));
      [...layers.keys()].filter(id => !cur || cur.country !== id).sort((a, b) => (near.has(a) ? near.get(a) : 1e9) - (near.has(b) ? near.get(b) : 1e9)).slice(keep).forEach(id => { layers.get(id).remove(); layers.delete(id); });
    }
    const timer = setInterval(tick, o.every || 900);
    return {
      layers,
      get current() { return cur; },
      // outline the tapped municipality (a pick hit), or none
      pick(hit) {
        if (cur && (!hit || cur.country !== hit.country) && layers.has(cur.country)) layers.get(cur.country).select(null);
        cur = hit || null;
        if (cur && layers.has(cur.country)) layers.get(cur.country).select(cur.id);
      },
      row: hit => rows(hit.country, o.base).then(by => by.get(hit.id) || null),
      stop() { clearInterval(timer); layers.forEach(C => C.remove()); layers.clear(); }
    };
  }

  const api = {layer, auto, rows, rgbOf, coverOf, edges, pack};
  if (typeof window !== 'undefined') window.SPOTGlobeMunicipal = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
