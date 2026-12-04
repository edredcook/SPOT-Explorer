'use strict';
// Waste facility symbols on the SPOT globe, placed from SPOT's 2020 results.
// Each symbol stands for the waste one place sends to one kind of facility (controlled disposal, uncontrolled
// disposal, incineration, composting or AD, collection for recycling), sized by tonnes a year. They are symbols,
// not real facility sites: SPOT models where waste goes, not where the facilities are.
//
// Zoomed out, a country's symbols stand together below its label point, with national totals. Once a country's
// municipalities have loaded and there is room, its municipalities take over, consolidated for the zoom: nearby
// municipalities add up into one place, a few symbol widths apart on screen, so every tonne is still shown; zooming
// in splits the places until each municipality stands alone at the municipal maps' label point. Where places would
// still overlap (at a border, say), the bigger ones show and the rest appear as you zoom in.
// Needs globe-core.js (upright markers with per-site scale and offset).
//
// SPOTGlobeFacilities.create(api, {kinds: [{k, col, on}], countries: [{id, name, lon, lat, wg, t: [tonnes per kind]}],
//   style() -> {size, grid, cellOf(kind index) -> [col, row], anchor, lean, hit, width (a symbol's width in sizes)}})
// returns {addCountry(iso, units), update(keep: the chosen site, which always shows), rebuild(), isFac(hit), find(site), levelOf(iso), countries}.
// units: [{id, name, a1, lon, lat, wg, [kind.col]: % of waste generated}]. Sites carry {li, t, share, sc, p (place)};
// places carry {level (0 country, 1 several municipalities, 2 one municipality), iso, id, name, a1, n (municipalities),
// whole (all of its first-level area), wg, t (tonnes per kind, all kinds), lon, lat}.
(() => {
  const D2R = Math.PI / 180;
  // a kind shows at a place when it takes at least MIN_T tonnes a year and MIN_SHARE % of the place's waste (or BIG tonnes)
  const MIN_T = 1000, MIN_SHARE = 1, BIG = 1e6;
  // FIT: the share of a country's tonnes whose places have room before its municipal places replace its own symbols
  // (and below which the country's symbols come back: a gap, so a new band does not flick back and forth);
  // RAD: how far (in symbol sizes on screen) municipalities gather into one place. Places are made for bands of scale
  // (screen pixels per radian at the middle of the view, which grows faster than the zoom once the camera is close),
  // in steps of root 2 from M0; symbols grow a little band by band (GROW), up to GROW_MAX times their world size.
  const FIT = [0.45, 0.6], RAD = 2, GAP = 1.05, ROWGAP = 0.04, TALL = 0.75, DROP = 0.8, M0 = 400, BAND_MAX = 40, GROW = 0.15, GROW_MAX = 1.6;

  const unit = (lon, lat) => { const la = lat * D2R, lo = lon * D2R; return [Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)]; };
  const toLL = u => [Math.atan2(u[2], u[0]) / D2R, Math.asin(Math.max(-1, Math.min(1, u[1]))) / D2R];
  // one size scale for every level: each tenfold more tonnes a step bigger, from 1,000 t (smallest) to 100 Mt
  const scaleOf = t => Math.max(0.6, Math.min(1.4, 0.6 + 0.16 * Math.log10(Math.max(1, t) / 1000)));
  const bandOf = scale => Math.max(0, Math.min(BAND_MAX, Math.floor(2 * Math.log2(Math.max(scale, M0) / M0))));
  const bandScale = b => M0 * Math.pow(2, b / 2);
  const grow = b => Math.min(GROW_MAX, Math.pow(2, b / 2 * GROW));

  // the kinds that show at a place (switched on, big enough), in the kinds' order
  function symbolsFor(p, kinds) {
    const out = [];
    kinds.forEach((K, li) => {
      if (!K.on) return;
      const t = p.t[li] || 0, share = p.wg > 0 ? 100 * t / p.wg : 0;
      if (t >= MIN_T && (share >= MIN_SHARE || t >= BIG)) out.push({li, t, share, sc: scaleOf(t), p});
    });
    return out;
  }
  // a place's symbols stand in a row on its point, bases on one line; offsets and widths in sizes. Returns the row's width.
  // A country's row stands a little below its label point, so its name (drawn above the point) stays clear.
  function row(syms, width) {
    const ws = syms.map(s => s.sc * width), total = ws.reduce((a, b) => a + b, 0) + ROWGAP * Math.max(0, syms.length - 1);
    let x = -total / 2;
    syms.forEach((s, i) => { s.ox = x + ws[i] / 2; s.oy = s.p.level === 0 ? DROP : 0; x += ws[i] + ROWGAP; });
    return total;
  }
  // biggest places first; each keeps the angle (radians) to its nearest bigger place, so filtering by zoom is a comparison
  function spacing(places) {
    places.sort((a, b) => b.sum - a.sum);
    const u = places.map(p => p.u);
    places.forEach((p, i) => {
      let best = -1; const a = u[i];
      for (let j = 0; j < i; j++) { const b = u[j], d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; if (d > best) best = d; }
      p.dm = i ? Math.acos(Math.min(1, best)) : Infinity;
    });
    return places;
  }
  // municipalities as places, tonnes per kind from waste generated and each kind's share, biggest first
  function munisOf(iso, units, kinds) {
    return units.filter(q => q.wg > 0).map(q => {
      const p = {level: 2, iso, id: q.id, name: q.name, a1: q.a1 || '', n: 1, wg: q.wg, t: kinds.map(K => q.wg * (q[K.col] || 0) / 100), lon: q.lon, lat: q.lat};
      if (Number.isFinite(q.lon) && Number.isFinite(q.lat)) p.u = unit(q.lon, q.lat);
      return p;
    }).sort((a, b) => b.wg - a.wg);
  }
  // gather placed municipalities into places for one band: biggest first, each takes the unclaimed municipalities within
  // rad radians; a place of several sits at their waste-weighted middle, named after its biggest (and its first-level
  // area when they share one; whole when that is all of the area)
  function gather(munis, rad, tag) {
    const placed = munis.filter(m => m.u), cell = Math.max(rad, 1e-6), grid = new Map(), key = (i, j, k) => i + ',' + j + ',' + k;
    const at = u => [Math.floor(u[0] / cell), Math.floor(u[1] / cell), Math.floor(u[2] / cell)];
    placed.forEach((m, i) => { const [a, b, c] = at(m.u), k = key(a, b, c); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
    const inArea = new Map(); placed.forEach(m => inArea.set(m.a1, (inArea.get(m.a1) || 0) + 1));
    const taken = new Uint8Array(placed.length), cr = Math.cos(rad), out = [];
    placed.forEach((m, i) => {
      if (taken[i]) return;
      taken[i] = 1; const group = [m], [a, b, c] = at(m.u);
      for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) {
        const L = grid.get(key(x, y, z)); if (!L) continue;
        for (const j of L) { if (taken[j]) continue; const q = placed[j]; if (m.u[0] * q.u[0] + m.u[1] * q.u[1] + m.u[2] * q.u[2] >= cr) { taken[j] = 1; group.push(q); } }
      }
      if (group.length === 1) { out.push(Object.assign({}, m)); return; } // a copy: each band ranks its places itself
      const v = [0, 0, 0], t = m.t.map(() => 0); let wg = 0;
      group.forEach(q => { const w = Math.max(q.wg, 1); v[0] += q.u[0] * w; v[1] += q.u[1] * w; v[2] += q.u[2] * w; wg += q.wg; q.t.forEach((x, k) => { t[k] += x; }); });
      const l = Math.hypot(v[0], v[1], v[2]), u = v.map(x => x / l), [lon, lat] = toLL(u);
      const one = group.every(q => q.a1 === m.a1);
      out.push({level: 1, iso: m.iso, id: m.id + '@' + tag, name: m.name, a1: one ? m.a1 : '', n: group.length, whole: one && !!m.a1 && group.length === inArea.get(m.a1), wg, t, lon, lat, u});
    });
    return out;
  }
  // keep the places with symbols, lay out their rows and rank them
  function prepare(places, kinds, width) {
    const out = [];
    places.forEach(p => {
      if (!p.u) return;
      const syms = symbolsFor(p, kinds); if (!syms.length) return;
      p.syms = syms; p.w = row(syms, width); p.h = TALL * Math.max(...syms.map(s => s.sc)); p.sum = syms.reduce((a, s) => a + s.t, 0); out.push(p);
    });
    return spacing(out);
  }
  // room for a place's row (as wide as its symbols, as tall as its biggest) before its nearest bigger place
  const fits = (p, g) => p.dm >= g * Math.max(p.w, p.h) * GAP;
  // the share of the places' tonnes that has room at this zoom (the biggest places have room first)
  function fitShare(places, g) { let all = 0, ok = 0; places.forEach(p => { all += p.sum; if (fits(p, g)) ok += p.sum; }); return all ? ok / all : 0; }

  function create(api, o) {
    const kinds = o.kinds, C = new Map(); // iso -> {munis, bands: Map(band -> {places, layer}), level (0 or a band), shown}
    let world = [], worldLayer = null, keepNow = null, seq = 0;
    // screen pixels per radian of the globe at the middle of the view (the camera's own numbers)
    const scaleNow = () => { const cam = api.camera, H = api.renderer.domElement.clientHeight || 1; return H / 2 / Math.tan(cam.fov * D2R / 2) / Math.max(1e-6, cam.position.length() - 1); };
    const worldPlaces = o.countries.filter(r => Number.isFinite(r.lon) && Number.isFinite(r.lat) && r.wg > 0)
      .map(r => ({level: 0, iso: r.id, id: r.id, name: r.name, n: 0, wg: r.wg, t: r.t.slice(), lon: r.lon, lat: r.lat, u: unit(r.lon, r.lat)}));
    function layerOf(places, id, size) {
      const st = o.style(), sites = [];
      places.forEach(p => p.syms.forEach(s => { s.lon = p.lon; s.lat = p.lat; s.iso = p.iso; sites.push(s); }));
      if (!sites.length) return null;
      return api.addMarkers({id: 'fac:' + id + ':' + (++seq), sites, size, zoomPow: 0, visible: false,
        upright: {grid: st.grid, cellOf: s => st.cellOf(s.li), anchor: st.anchor, lean: st.lean, hit: st.hit, scale: s => s.sc, offset: s => [s.ox, s.oy]}});
    }
    // a country's places for one band, made when first needed
    function band(c, b) {
      let B = c.bands.get(b);
      if (!B) {
        const st = o.style(), size = Math.round(st.size * grow(b)), places = prepare(gather(c.munis, RAD * size / bandScale(b), b), kinds, st.width);
        B = {places, size, layer: layerOf(places, c.iso + ':' + b, size)}; c.bands.set(b, B);
      }
      return B;
    }
    function clear(c) { c.bands.forEach(B => B.layer && B.layer.remove()); c.bands.clear(); c.shown = null; }
    function rebuild() {
      const st = o.style();
      if (worldLayer) worldLayer.remove();
      world = prepare(worldPlaces, kinds, st.width);
      worldLayer = layerOf(world, 'world', st.size);
      C.forEach(clear);
      update(keepNow);
    }
    // per country, its consolidated municipalities where they have room, else its national symbols; then which places
    // of each shown layer have room (the chosen symbol's place always does)
    function update(keep) {
      keepNow = keep || null;
      const M = scaleNow(), g = o.style().size / M, kp = keepNow && keepNow.p, b = bandOf(M);
      C.forEach(c => {
        const B = c.munis.some(m => m.u) ? band(c, b) : null, gb = B ? B.size / M : g;
        c.level = B && B.layer && fitShare(B.places, gb) >= FIT[c.level ? 0 : 1] ? b : 0;
        const show = c.level ? B.layer : null;
        if (c.shown && c.shown !== show) c.shown.show(false);
        if (show) { show.filter(s => (kp && s.p.id === kp.id) || fits(s.p, gb)); show.show(true); }
        c.shown = show;
      });
      if (worldLayer) { worldLayer.filter(s => (kp && s.p.id === kp.id) || ((C.get(s.p.iso) || {level: 0}).level === 0 && fits(s.p, g))); worldLayer.show(true); }
    }
    function addCountry(iso, units) {
      if (C.has(iso)) return C.get(iso);
      const c = {iso, munis: munisOf(iso, units, kinds), bands: new Map(), level: 0, shown: null};
      C.set(iso, c); update(keepNow);
      return c;
    }
    const isFac = hit => !!hit && !!hit.layer && String(hit.layer.id).startsWith('fac:');
    // the same symbol in the layer now shown for its country (after a rebuild or a new band), as a hit
    function find(site) {
      if (!site) return null;
      const p = site.p, c = C.get(p.iso), m = c && c.level ? c.shown : worldLayer;
      if (!m) return null;
      const i = m.sites.findIndex(s => s.li === site.li && s.p.id === p.id);
      return i >= 0 ? {layer: m, i, site: m.sites[i]} : null;
    }
    rebuild();
    return {addCountry, update, rebuild, isFac, find, levelOf: iso => (C.get(iso) || {level: 0}).level, countries: C, get world() { return world; }};
  }

  const api = {create, MIN_T, MIN_SHARE, FIT, RAD, M0, grow, symbolsFor, row, spacing, munisOf, gather, prepare, fitShare, scaleOf, bandOf, bandScale};
  if (typeof window !== 'undefined') window.SPOTGlobeFacilities = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
