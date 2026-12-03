'use strict';
// Municipal areas on the SPOT globe. Uses the Maps tab's own municipal tiles
// (which native unit owns each pixel, plus antialiased borders), coloured here
// from values already in the page and draped on the globe through globe-core's
// addTiles. Like the flat map, no municipal vectors are fetched.
// Needs municipal_tiles.js (SPOTMunicipalTiles) and globe-core.js.
//
// SPOTGlobeMunicipal.layer(api, {country, colour(id) -> css colour | [r, g, b] | null (no data: grey),
//   mode: 'fill' (shaded, white borders) | 'borders' (white borders only), borderAlpha (borders mode, 0-1),
//   minZoom (globe zoom where the areas fade in), maxLevel, visible, onError(error)})
// returns {country, ready: Promise<controller | null when the country has no areas>, tileset, idOf(unit),
//   select(id | null), recolour(colour), setMode(mode), show(b), remove(), stats()}.
// pick hits (from api.pickTiles or on.tile) are {id, unit, country}.
(function () {
  const TILE = 512, N = TILE * TILE, MISSING = [205, 206, 205], SEL = [233, 137, 54], SEL_TINT = 0.35;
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

  function layer(api, o) {
    const MT = o.tiles || window.SPOTMunicipalTiles, base = o.base || '';
    let ts = null, L = null, pal = null, mode = o.mode || 'fill', sel = 0, colour = o.colour || null, gone = false, staleOnce = false;
    const ba = o.borderAlpha != null ? o.borderAlpha : 0.75;
    const C = {country: o.country, tileset: null};
    const ix = new Map();

    function palette() {
      const p = new Uint32Array(ts.ids.length + 1);
      ts.ids.forEach((id, i) => { const c = (colour && rgbOf(colour(id, i + 1))) || MISSING; p[i + 1] = pack(c[0], c[1], c[2], 255); });
      return p;
    }
    async function get(kind, z, x, y, signal) {
      const r = await fetch(`${ts.path}/${kind}/${z}/${x}/${y}.png`, {signal, headers: {Accept: 'image/png'}});
      if (r.status === 204) return null;
      if (r.status === 404) { stale(); throw Error('Map tiles changed on the server.'); }
      if (!r.ok) throw Error('Municipal areas could not be loaded.');
      return MT.decodePNG(await r.arrayBuffer());
    }
    async function load(z, x, y, signal) {
      const [u, b] = await Promise.all([get('units', z, x, y, signal), get('borders', z, x, y, signal)]);
      if (!u) return null;
      if (u.depth !== 16 || (b && b.depth !== 8)) throw Error('Unexpected map tile format.');
      const index = MT.decodeIndex(u.data, ts.ids.length), has = new Uint8Array(ts.ids.length + 1);
      for (let i = 0; i < N; i++) has[index[i]] = 1;
      has[0] = 0;
      return {index, border: b ? b.data : null, has};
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
      const out = new Uint8Array(N * 4), px = new Uint32Array(out.buffer), idx = d.index, bd = d.border;
      if (mode === 'borders') {
        // white lines only (clear pixels are white too, so the edges do not darken when the texture is smoothed)
        px.fill(pack(255, 255, 255, 0));
        if (bd) for (let i = 0; i < N; i++) if (idx[i] && bd[i]) px[i] = pack(255, 255, 255, bd[i] * ba | 0);
      }
      else {
        for (let i = 0; i < N; i++) {
          const u = idx[i]; if (!u) continue;
          const c = pal[u], a = bd ? bd[i] : 0;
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
      return u ? {id: ts.ids[u - 1], unit: u, country: C.country} : null;
    }
    function add() {
      pal = palette();
      L = api.addTiles({id: 'muni:' + C.country, bounds: ts.bounds, minZoom: o.minZoom || 0, maxLevel: Math.min(ts.max_zoom || 12, o.maxLevel || 12), visible: o.visible !== false, load, paint, pick});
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
    C.recolour = fn => { colour = fn || colour; if (!L) return; pal = palette(); if (mode === 'fill') L.redraw(); };
    C.setMode = m => { if (m === mode) return; mode = m; if (L) L.redraw(); };
    C.show = b => { o.visible = !!b; if (L) L.show(b); };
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
    const layers = new Map(), none = new Set(), keep = o.keep || 6;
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

  const api = {layer, auto, rows, rgbOf};
  if (typeof window !== 'undefined') window.SPOTGlobeMunicipal = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
