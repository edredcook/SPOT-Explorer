'use strict';
// The Maps tab's ways on the globe (Ed, 5 Dec 2026: "functionally the same as
// the flat map"). Detail (Regions, Countries, Municipalities) says what the
// colours show and never moves the globe; the place (the world, a group, a
// country or a municipality) is where you are, changed by a click, Search
// (which opens on every country, A to Z), the trail or Whole world, which fly
// the globe there and open the place's card. Grouping, the key, the hover
// popups, the place cards with their facts, Map style (coloured areas, circles,
// pies and two measures, each with its own choices), the street base map,
// place names and Compare places are
// the Maps tab's own: the popup, card and key markup come from map.js, Compare
// from mapcompare.js, and the controls carry the Maps tab's ids. The globe
// itself (globe-core.js) and its own layers (looks, fires, litter, lakes and
// rivers) stay with globe.js, which calls create() once the globe is up.
(function () {
  const RAD = Math.PI / 180, TAU = 2 * Math.PI;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  // Land that shows no value: the Maps tab's pale grey, here under the globe's relief.
  const CLAY = '#dcdfd9';
  // The street map, as on the Maps tab (map.js): Esri Light Gray Canvas under the colours and Esri World Transportation's
  // roads (see-through) over them, no API key; Esri asks for its credit on the map.
  const BASEMAP_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/', BASEMAP_MAX_ZOOM = 16;
  const ROADS_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/';
  const BASEMAP_SOURCES = 'Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community';
  const LABEL_FONTS = {country: '600 11px Poppins, system-ui, sans-serif', capital: '600 13px Poppins, system-ui, sans-serif', city: '400 12px Poppins, system-ui, sans-serif', unit: '400 11px Poppins, system-ui, sans-serif'};
  // Names are drawn for places up to this far (radians, about 74 degrees) from the middle of the view.
  const NAME_RIM = 1.3;

  // ---------- helpers (also used by tests) ----------
  // Where to look for a place: the middle of its main land (its largest pieces, down to 95% of its area, so a far-off island
  // does not pull the view away) and how far its land reaches from there, in radians.
  function viewOf(features, geo) {
    const parts = [];
    for (const f of features || []) {
      const g = f.geometry, list = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
      for (const coordinates of list) { const p = {type: 'Polygon', coordinates}, area = geo.geoArea(p); if (area > 0 && area < TAU) parts.push({coordinates, area}); }
    }
    if (!parts.length) return null;
    parts.sort((a, b) => b.area - a.area);
    const total = parts.reduce((t, p) => t + p.area, 0), core = [];
    let sum = 0;
    for (const p of parts) { core.push(p); sum += p.area; if (sum >= total * .95) break; }
    const centre = geo.geoCentroid({type: 'MultiPolygon', coordinates: core.map(p => p.coordinates)});
    if (!centre.every(finite)) return null;
    let reach = 0;
    for (const p of core) {
      const ring = p.coordinates[0], step = Math.max(1, Math.floor(ring.length / 400));
      for (let i = 0; i < ring.length; i += step) reach = Math.max(reach, geo.geoDistance(centre, ring[i]));
    }
    return {lon: centre[0], lat: centre[1], reach};
  }
  // The globe's zoom that shows land reaching `reach` radians from the middle within `room` px of it (from the whole globe,
  // zoom 1, down to maxZoom). span(theta, zoom) says how far from the middle, in px, a point theta radians away is drawn
  // (the core's api.spanAt, in its perspective); it grows with zoom, so the zoom is found by halving.
  function zoomFor(reach, room, span, maxZoom = 40) {
    if (!(reach > 0) || !(room > 0) || typeof span !== 'function') return 1;
    if (reach >= Math.PI / 2 * .85 || span(reach, 1) >= room) return 1;
    if (span(reach, maxZoom) <= room) return maxZoom;
    let lo = 0, hi = Math.log(maxZoom);
    for (let i = 0; i < 36; i++) { const m = (lo + hi) / 2; if (span(reach, Math.exp(m)) <= room) lo = m; else hi = m; }
    return Math.exp(lo);
  }
  // The flat map's zoom level that matches the globe's scale where you look, in px per radian (for place names): a world
  // 256 px round is level 0.
  const mapZoom = k => Math.log2(Math.max(1, k) * TAU / 256);
  function ringsOf(features) {
    const out = [];
    for (const f of features || []) {
      const g = f.geometry, list = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
      for (const poly of list) for (const ring of poly) out.push(ring);
    }
    return out;
  }

  function create(o) {
    // The globe and the flat map are one view on the Maps tab (mapglobe.js): they share its controls, and only the one on
    // show (o.live) answers them; asleep, what the globe would write to them goes to stand-ins off the page (as map.js).
    const live = () => !o.live || o.live(), gate = fn => function (...a) { if (live()) return fn.apply(this, a); };
    const ghosts = new Map(), OWN = new Set(['atlas', 'gstage', 'globe-cv', 'gx-marks']);
    const ghost = (id, el) => { if (!ghosts.has(id)) ghosts.set(id, el.cloneNode(true)); return ghosts.get(id); };
    const M = window.SPOTMap, C = window.SPOTCatalog, api = o.api, $ = id => { const el = document.getElementById(id); return !el || OWN.has(id) || live() ? el : ghost(id, el); };
    const atlas = $('atlas'), stage = $('gstage'), cv = $('globe-cv'), popup = $('map-popup'), marksCv = $('gx-marks');
    const entities = new Map(o.meta.entities.map(e => [e.id, e]));
    const groupsById = new Map((o.meta.groups || []).map(g => [g.id, g]));
    const year = String(o.meta.release?.model_year || 2020);
    const ramp = d3.interpolateRgbBasis(C.RAMP);
    const s = {level: 'national', scheme: 'UN Region', focus: null, country: null, output: C.DEFAULT.output, unit: C.DEFAULT.unit, ...M.STYLE_DEFAULTS, basemap: false, labels: true, water: o.water !== false,
      selected: null, pinned: null, history: [], rows: [], byId: new Map(), spec: null, scale: null, extra: {}, municipal: null, municipalRows: null, marks: [], marksMax: 0, revision: 0, loading: false, size: M.SYMBOL_SIZE.start, legendOpen: true, near: new Map(), nearCount: 0, world: null, worldMissing: false};
    if (o.initial) M.takeState(s, o.initial);
    const cache = new Map(), municipalCache = new Map(), anchorSets = new Map();
    let cmp = null, muni = null, base = null, roads = null, hovered = null, hoverToken = 0, picks = [];

    // ---------- the world's outlines ----------
    // The globe's own outline (home_world.json) at first; the Maps tab's finer boundaries (1:50m) once they load, for
    // clicks near a border, outlines and the Compare cards.
    let world = o.geo, byId = new Map(), boxes = [], anchors = [];
    const idOf = f => f.properties?.spot_id || (typeof f.properties?.id === 'string' && f.properties.id[0] !== '_' ? f.properties.id : null);
    function useWorld(geo) {
      world = geo; byId = new Map(); boxes = [];
      for (const f of geo.features) {
        const id = idOf(f); if (!id) continue;
        if (!byId.has(id)) byId.set(id, []);
        byId.get(id).push(f);
        const [[w, so], [e, n]] = d3.geoBounds(f); boxes.push({f, id, w, so, e, n});
      }
      anchors = M.entityAnchors({features: geo.features.map(f => ({...f, properties: {spot_id: idOf(f)}}))}, d3);
      ringCache.clear();
    }
    const ringCache = new Map();
    const featuresFor = ids => ids.flatMap(id => byId.get(id) || []);
    function ringsFor(key, ids) { if (!ringCache.has(key)) { if (ringCache.size > 60) ringCache.delete(ringCache.keys().next().value); ringCache.set(key, ringsOf(featuresFor(ids))); } return ringCache.get(key); }
    useWorld(o.geo);
    let fineFeatures = null, landBorders = null;
    const borderSets = new Map();
    const fine = fetch('/static/assets/world_boundaries.geojson', {headers: {Accept: 'application/json'}}).then(r => r.ok ? r.json() : null).then(geo => {
      if (!geo) return;
      geo.features = geo.features.filter(f => f.properties?.iso_a3 !== 'ATA');
      fineFeatures = geo.features;
      useWorld(geo); outlines(); cmp?.refreshed();
    }).catch(() => {});
    // The country at a point: the globe's quick 0.25° grid first, then the outlines themselves.
    function countryAt(lon, lat, guess) {
      const inBox = b => lat >= b.so && lat <= b.n && (b.w <= b.e ? lon >= b.w && lon <= b.e : lon >= b.w || lon <= b.e);
      if (guess && byId.has(guess) && byId.get(guess).some(f => d3.geoContains(f, [lon, lat]))) return guess;
      for (const b of boxes) if (b.id !== guess && inBox(b) && d3.geoContains(b.f, [lon, lat])) return b.id;
      return world === o.geo ? guess : null;
    }

    // ---------- data (as map.js) ----------
    async function json(url, signal) {
      const response = await fetch(url, {headers: {Accept: 'application/json'}, signal});
      if (!response.ok) { let message = 'Map data could not be loaded.'; try { message = (await response.json()).error?.message || message; } catch {} throw Error(message); }
      return response.json();
    }
    function valuesURL(level, metric) {
      const params = new URLSearchParams({level, family: metric.family, metric: metric.id});
      if (level === 'regional') params.set('scheme', s.scheme);
      if (level === 'regional' && s.scheme === C.INTERMEDIATE) params.set('fill', 'subregion');
      return '/api/values?' + params;
    }
    function load(level, metric) {
      const url = valuesURL(level, metric);
      if (!cache.has(url)) cache.set(url, json(url).catch(error => { cache.delete(url); throw error; }));
      return cache.get(url);
    }
    function municipalValues(country, metric) {
      const key = country + '|' + metric;
      if (!municipalCache.has(key)) {
        // The chosen country and up to NEAR_MAX neighbours, up to nine outputs each (pies of where MSW goes).
        if (municipalCache.size > 99) municipalCache.delete(municipalCache.keys().next().value);
        municipalCache.set(key, json('/api/municipal/values?' + new URLSearchParams({country, metric, statistic: 'Mean'})).catch(error => { municipalCache.delete(key); throw error; }));
      }
      return municipalCache.get(key);
    }
    function anchorsFor(country) {
      if (!anchorSets.has(country)) {
        if (anchorSets.size > 9) anchorSets.delete(anchorSets.keys().next().value);
        anchorSets.set(country, json('/api/municipal/anchors?' + new URLSearchParams({country})).catch(() => { anchorSets.delete(country); return {available: false}; }));
      }
      return anchorSets.get(country);
    }
    const symbolStyle = () => s.style === 'symbols' || s.style === 'composition';
    const specNow = () => M.styleSpec(s, C);
    // Each pie's parts, or the Across measure, for the regions or countries (map.js loadExtras).
    async function loadExtras(revision) {
      s.extra = {};
      const metrics = M.styleExtraMetrics(s, C);
      if (!metrics.length) return;
      const payloads = await Promise.all(metrics.map(id => load(s.level, {family: 'outputs', id})));
      if (revision !== s.revision) return;
      const means = new Map(metrics.map((id, i) => [id, new Map(payloads[i].rows.map(r => [r.id, r.v?.mean]))]));
      for (const row of s.rows) row.extra = M.styleExtra(s, C, row, means);
      s.extra = M.styleBounds(s, s.rows);
    }
    // A country's extra outputs for the style (each pie's parts, the Across
    // measure) on its rows, and its circles; returns {anchors, marks}.
    async function attachExtras(country, spec, rows) {
      const metrics = M.styleExtraMetrics(s, C);
      const [list, payload] = await Promise.all([Promise.all(metrics.map(async metric => [metric,
        new Map(((await municipalValues(country, metric))?.rows || []).map(r => [r.id, r.values?.[metric]?.mean]))])), anchorsFor(country)]);
      const means = new Map(list);
      for (const row of rows) row.extra = M.styleExtra(s, C, row, means);
      const anchors = payload?.available ? payload.anchors : null, marks = [];
      if (anchors) for (const row of rows) { const p = anchors[row.id]; if (Array.isArray(p) && p.every(finite)) marks.push({id: row.id, row, value: row.stats?.mean, lon: p[0], lat: p[1], country}); }
      marks.sort((a, b) => (finite(b.value) ? b.value : -1) - (finite(a.value) ? a.value : -1));
      return {anchors, marks};
    }
    async function municipalExtras(country, spec, rows) {
      const {anchors, marks} = await attachExtras(country, spec, rows);
      s.extra = M.styleBounds(s, rows);
      s.anchorsOf = anchors; s.marks = marks;
      s.marksMax = Math.max(0, ...s.marks.map(m => m.value).filter(finite));
    }

    // ---------- colours ----------
    let hatch = null;
    function missingFill() {
      if (!hatch) {
        const t = document.createElement('canvas'), g = t.getContext('2d'); t.width = t.height = 16;
        g.fillStyle = '#eceeea'; g.fillRect(0, 0, 16, 16); g.strokeStyle = '#b4bab2'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(0, 16); g.lineTo(16, 0); g.moveTo(14, 18); g.lineTo(18, 14); g.stroke();
        hatch = g.createPattern(t, 'repeat');
      }
      return hatch;
    }
    // A place's colour, or null where it has no value (the Maps tab's colourOf).
    function colourOf(row) {
      if (!row) return null;
      // Colour shows None: the place's group's colour (map.js noneColour); CLAY where it has no group.
      if (M.noneDrawn(s)) return M.noneColour(s, C, entities, d3, {row, country: row.id}) || CLAY;
      if (s.style === 'bivariate') return M.bivariateColour(row, s.extra);
      if (symbolStyle()) return null;
      return M.valueColour(row.stats?.mean, s.scale, ramp);
    }
    function rowFor(id) {
      if (s.level === 'regional') return s.byId.get(s.memberOf?.get(id));
      if (s.level === 'national') return s.byId.get(id);
      return null;
    }
    // The globe's land: the values' colours, pale where a place is outside the chosen group or the municipal country, hatched
    // where there is no value. Under circles and pies the land keeps the globe's look.
    function landFill(id) {
      if (!id || id[0] === '_' || !entities.has(id)) return null;
      if (s.level === 'municipal') return symbolStyle() ? null : CLAY;
      // World with None colours nothing: the globe keeps its own look, the one plain view (Ed, 7 Dec 2026).
      if (symbolStyle() || M.noneWorld(s)) return null;
      if (s.level === 'national' && s.focus && !s.focus.members.includes(id)) return CLAY;
      return colourOf(rowFor(id)) || missingFill();
    }
    let painted = '';
    function repaint(force) {
      const key = [s.revision, s.level, s.style, s.focus?.id, s.country].join('|');
      if (!force && key === painted) return;
      painted = key; api.repaint(landFill);
    }

    // ---------- municipal areas (globe-municipal.js), for the chosen country at Municipalities ----------
    function muniColour(id) { return unitColour(s.municipalRows?.get(id), s.country); }
    function unitColour(row, country) {
      if (!row) return null;
      // None: a shade of the country's group colour (map.js noneUnit).
      if (M.noneDrawn(s)) return M.noneUnit(s, C, entities, d3, country, row.id);
      if (s.style === 'bivariate') return M.bivariateColour(row, s.extra) || M.MUNICIPAL_MISSING;
      if (symbolStyle()) return finite(row.stats.mean) ? M.MUNICIPAL_BASE : M.MUNICIPAL_MISSING;
      return M.valueColour(row.stats.mean, s.scale, ramp) || M.MUNICIPAL_MISSING;
    }
    // Over the satellite and night pictures the municipal areas show as strongly as the countries' colours: the Colour
    // strength slider, down to nothing (Ed, 6 Dec 2026), as the Maps tab's .has-basemap tiles; at full strength otherwise.
    const muniStrength = () => { const k = o.strength?.(); return k != null && Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 1; };
    function fadeMunicipal() { const a = muniStrength(); muni?.opacity?.(a); wl?.opacity?.(a); for (const n of s.near.values()) n.layer?.opacity?.(a); }
    function municipalLayer() {
      const want = s.level === 'municipal' && s.country ? s.country : null;
      if (muni && muni.country !== want) { muni.remove(); muni = null; }
      if (!want || !window.SPOTGlobeMunicipal) return;
      if (!muni) {
        muni = window.SPOTGlobeMunicipal.layer(api, {country: want, colour: muniColour, minZoom: 0, visible: true, opacity: muniStrength(), nations: true, onError: () => status('Some municipal areas could not be loaded. They will retry.', true)});
        muni.ready.then(c => { if (c !== muni) return; if (s.selected?.kind === 'municipality') muni.select(s.selected.id); else if (!c) status('Municipal map shapes are unavailable for ' + (entities.get(want)?.name || want) + '. Use Search to look up a municipality’s values.'); });
      } else muni.recolour(muniColour);
      recolourNear();
    }

    // ---------- the whole world at Municipalities (the Maps tab's rule, map.js loadWorld) ----------
    // Every country's municipalities in one set of squares (tile set WLD), coloured from one file of means for the world,
    // so they show everywhere with no country chosen (Ed, 6 Dec 2026), and behind the chosen country. A country's own
    // squares draw over it once they are on the globe, and the world's are left clear there. s.world: {key, tileset,
    // list (rows in tile order: {id, population, light, stats: {mean}, extra}), rows (id -> row), range}.
    const worldFiles = new Map();
    function worldFile(path) {
      if (!worldFiles.has(path)) {
        if (worldFiles.size > 11) worldFiles.delete(worldFiles.keys().next().value);
        worldFiles.set(path, json(path).catch(error => { worldFiles.delete(path); throw error; }));
      }
      return worldFiles.get(path);
    }
    let wl = null, worldMask = new Set();
    function worldLayer() {
      if (!wl && window.SPOTGlobeMunicipal) wl = window.SPOTGlobeMunicipal.layer(api, {country: 'WLD', order: -1, minZoom: 0, visible: false, palette: worldPalette, opacity: muniStrength(), nations: true});
      return wl;
    }
    async function loadWorld(spec) {
      const layer = worldLayer(), ready = layer && await layer.ready;
      if (!ready) { if (layer && wl === layer) { layer.remove(); wl = null; } return null; }
      const tileset = ready.tileset, bivariate = s.style === 'bivariate';
      // Circles and pies leave the areas quiet, so only two measures need a second file.
      const metrics = [C.source(spec).id, ...(bivariate ? M.styleExtraMetrics(s, C) : [])];
      const people = spec.calculated || (bivariate && M.pairSpec(s.pairX, C, s.level)?.calculated);
      const [values, population] = await Promise.all([Promise.all(metrics.map(metric => worldFile('/api/municipal/world/values?' + new URLSearchParams({metric})))),
        people ? worldFile('/api/municipal/world/population') : null]);
      // A deploy changed the squares' order: start again with the new tile set next time.
      if (values.some(v => v.token !== tileset.token) || (population && population.token !== tileset.token)) {
        if (wl === layer) { layer.remove(); wl = null; } worldFiles.clear();
        return null;
      }
      const means = new Map(metrics.slice(1).map((metric, k) => [metric, new Map(tileset.ids.map((id, i) => [id, values[k + 1].mean[i]]))]));
      const list = tileset.ids.map((id, i) => {
        const pop = population ? population.population[i] : null;
        const row = {id, population: pop, light: true, stats: {mean: C.statistics({mean: values[0].mean[i]}, spec, pop).mean}};
        row.extra = M.styleExtra(s, C, row, means);
        return row;
      });
      return {key: nearKey(), tileset, list, rows: new Map(list.map(r => [r.id, r])), range: values[0].world};
    }
    const worldShown = () => s.level === 'municipal' && Boolean(s.world) && s.world.key === nearKey() && Boolean(wl);
    // Close enough in that each country's own squares load (and its circles or pies show): the world's squares stop at level 6.
    const worldDeep = () => api.zoom >= (symbolStyle() ? NEAR_ZOOM_MARKS : NEAR_ZOOM);
    // The scale's colours as [r, g, b], 1024 steps (as map.js paintTiles), so the world's 50,000 units colour in a few ms.
    let rampSteps = null;
    function rampRGB(f) {
      if (!rampSteps) { const rgb = window.SPOTGlobeMunicipal.rgbOf; rampSteps = []; for (let i = 0; i <= 1024; i++) rampSteps.push(rgb(ramp(i / 1024))); }
      return rampSteps[Math.round(Math.max(0, Math.min(1, f)) * 1024)];
    }
    function unitRGB(row, country) {
      if (!row) return M.MUNICIPAL_MISSING;
      if (M.noneDrawn(s)) return M.noneUnit(s, C, entities, d3, country, row.id);
      if (s.style === 'bivariate') return window.SPOTGlobeMunicipal.rgbOf(M.bivariateColour(row, s.extra)) || M.MUNICIPAL_MISSING;
      if (symbolStyle()) return finite(row.stats.mean) ? M.MUNICIPAL_BASE : M.MUNICIPAL_MISSING;
      return finite(row.stats.mean) && s.scale ? rampRGB(s.scale.fraction(row.stats.mean)) : M.MUNICIPAL_MISSING;
    }
    // One colour per world unit; clear for the countries whose own squares are drawn (worldMask).
    function worldPalette(ids) {
      const p = new Uint32Array(ids.length + 1), w = s.world, pack = window.SPOTGlobeMunicipal.pack;
      if (!w || w.tileset.ids.length !== ids.length) return p;
      for (const [country, first, count] of w.tileset.countries) {
        if (worldMask.has(country)) continue;
        for (let u = first + 1; u <= first + count; u++) { const c = unitRGB(w.list[u - 1], country); p[u] = pack(c[0], c[1], c[2], 255); }
      }
      return p;
    }
    // The country a world unit is in (the tile set lists each country's first position and count).
    function worldCountry(unit) {
      const list = s.world?.tileset?.countries || [];
      let lo = 0, hi = list.length - 1;
      while (lo <= hi) { const mid = (lo + hi) >> 1, [id, first, count] = list[mid]; if (unit <= first) hi = mid - 1; else if (unit > first + count) lo = mid + 1; else return id; }
      return null;
    }
    let worldPainted = '';
    function showWorld() {
      const on = worldShown();
      if (on) { const key = s.revision + '|' + s.world.key; if (worldPainted !== key) { worldPainted = key; wl.recolour(); } }
      wl?.show(on);
      if (!on) worldPainted = '';
    }
    // Leaves the world's squares clear where a country's own are on the globe (once they have drawn, so nothing goes blank
    // while they load), and fills them in again when that country's go.
    function syncWorldMask() {
      if (!wl || !worldShown()) return;
      const own = [[s.country, muni], ...[...s.near].filter(([id]) => nearShown(id)).map(([id, n]) => [id, n.layer])], next = new Set();
      for (const [id, c] of own) {
        if (!id || !c) continue;
        if (!c.drawn) { const st = c.stats(); if (st && st.shown > 0 && !st.loading) c.drawn = true; }
        if (c.drawn) next.add(id);
      }
      const changed = [...next].filter(id => !worldMask.has(id)).concat([...worldMask].filter(id => !next.has(id)));
      if (!changed.length) return;
      worldMask = next;
      const spans = s.world.tileset.countries.filter(([id]) => changed.includes(id));
      wl.recolour(null, d => spans.some(([, first, count]) => { for (let u = first + 1; u <= first + count; u++) if (d.has[u]) return true; return false; }));
    }
    // A world unit's name and statistics come from its country's own values, fetched once (map.js fullTarget).
    async function countryRows(country) {
      if (country === s.country && s.municipalRows) return s.municipalRows;
      const n = s.near.get(country);
      if (n?.rows && n.key === nearKey()) return n.rows;
      const spec = s.spec, metric = C.source(spec), payload = await municipalValues(country, metric.id);
      return new Map(payload.rows.map(row => [row.id, {...row, stats: C.statistics(C.municipalStats(row.values[metric.id]), spec, row.population)}]));
    }
    async function fullTarget(target) {
      const row = (await countryRows(target.country)).get(target.id);
      // two measures: a country fetched only for its names has no Across measure yet, so the world's is kept
      return row ? {...target, name: row.name, area: row.admin_names?.[0], row: row.extra ? row : {...row, extra: target.row.extra}, stats: row.stats, world: false} : null;
    }

    // ---------- neighbouring countries at Municipalities (the Maps tab's rule) ----------
    // The countries around the chosen one show their municipalities too, on the
    // chosen country's scale (Ed, 5 Dec 2026): the nearest NEAR_MAX countries
    // with land facing you, once the view has held for a moment. s.near:
    // country -> {key, rows, marks, layer}; an entry whose key is not the
    // current output, unit and style is hidden until it is reloaded.
    // noMunicipal: countries with no municipal shapes; nearRetry: when a country whose shapes failed to load is tried again
    const NEAR_MAX = 6, NEAR_ZOOM = 5, NEAR_ZOOM_MARKS = 2, NEAR_RETRY = 15000, noMunicipal = new Set(), nearRetry = new Map();
    let nearLast = '', nearRun = 0;
    const nearKey = () => M.styleKey(s);
    const nearShown = id => s.level === 'municipal' && id !== s.country && s.near.get(id)?.key === nearKey() && Boolean(s.near.get(id)?.rows);
    function dropNear(id) { s.near.get(id)?.layer?.remove(); s.near.delete(id); }
    function clearNear() { nearRun++; nearLast = ''; for (const id of [...s.near.keys()]) dropNear(id); s.nearCount = 0; syncWorldMask(); }
    // Repaints a neighbour's squares only when its values or the chosen country's scale change.
    function recolourNear() {
      for (const [id, n] of s.near) {
        if (id === s.country) { dropNear(id); continue; }
        const shown = nearShown(id), painted = s.revision + '|' + n.key;
        if (shown && n.painted !== painted) { n.painted = painted; n.layer?.recolour(unit => unitColour(n.rows.get(unit), id)); }
        if (n.visible !== shown) { n.visible = shown; n.layer?.show(shown); }
      }
      const count = [...s.near.keys()].filter(nearShown).length;
      if (count !== s.nearCount) { s.nearCount = count; legend(); relayout(); outlines(); }
    }
    async function loadNear(id, spec, run) {
      const metric = C.source(spec), payload = await municipalValues(id, metric.id);
      const rows = payload.rows.map(row => ({...row, stats: C.statistics(C.municipalStats(row.values[metric.id]), spec, row.population)}));
      const {marks} = await attachExtras(id, spec, rows);
      if (run !== nearRun || !s.near.has(id)) return;
      const n = s.near.get(id);
      n.key = nearKey(); n.rows = new Map(rows.map(r => [r.id, r])); n.marks = marks;
      recolourNear(); api.kick();
    }
    // The countries under an 8 x 8 grid over the globe's canvas, out to its edges (so a country showing only along one side
    // counts too), nearest the middle first.
    function countriesFacing() {
      const rc = cv.getBoundingClientRect(), found = new Map();
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
        const x = rc.left + 3 + (rc.width - 6) * i / 7, y = rc.top + 3 + (rc.height - 6) * j / 7, ll = api.lonLatAt(x, y); if (!ll) continue;
        const id = countryAt(ll.lon, ll.lat, api.countryAt?.(x, y)?.id); if (!id) continue;
        const d = Math.hypot(x - rc.left - rc.width / 2, y - rc.top - rc.height / 2);
        if (!found.has(id) || d < found.get(id)) found.set(id, d);
      }
      return [...found].sort((a, b) => a[1] - b[1]).map(([id]) => id);
    }
    // Checked every second while at Municipalities; acts once the countries in
    // view are the same twice running, so a spin does not load what it passes.
    // With no country chosen, the world's squares do until you are close in.
    function tickNear(now) {
      if (s.level !== 'municipal' || s.loading || !s.spec || !window.SPOTGlobeMunicipal || document.hidden || !C.outputAvailable(M.styleOutput(s), 'municipal')) { if (s.near.size && s.level !== 'municipal') clearNear(); return; }
      const deep = Boolean(s.country) || (worldShown() && worldDeep());
      const want = deep ? countriesFacing().filter(id => id !== s.country && entities.has(id) && !noMunicipal.has(id) && !(nearRetry.get(id) > Date.now())).slice(0, NEAR_MAX) : [];
      const key = want.join() + '|' + s.country + '|' + nearKey();
      if (key !== nearLast && !now) { nearLast = key; return; }
      nearLast = key;
      const run = nearRun;
      for (const id of [...s.near.keys()]) if (!want.includes(id)) dropNear(id);
      for (const id of want) {
        let n = s.near.get(id);
        if (!n) {
          let failed = false;
          const layer = window.SPOTGlobeMunicipal.layer(api, {country: id, colour: () => null, minZoom: 0, visible: false, opacity: muniStrength(), nations: true, onError: () => { failed = true; }});
          n = {key: null, rows: null, marks: [], layer, visible: false, painted: ''}; s.near.set(id, n);
          // a country with no shapes is left out from then on; one whose shapes failed to load (a deploy, a dropped connection) is tried again
          layer.ready.then(c => { if (c || s.near.get(id)?.layer !== layer) return; if (failed) nearRetry.set(id, Date.now() + NEAR_RETRY); else noMunicipal.add(id); dropNear(id); });
        }
        if (n.key !== nearKey() && !n.loading) { n.loading = true; loadNear(id, s.spec, run).catch(() => {}).finally(() => { n.loading = false; }); }
      }
      recolourNear(); syncWorldMask();
    }
    setInterval(tickNear, 900);

    // ---------- outlines: hover, the chosen place, the group in focus, the country whose municipalities show ----------
    const INK = [0.09, 0.15, 0.23, 1];
    function idsOf(kind, id) {
      if (kind === 'group') { const row = s.byId.get(id); return row?.members || membersOf(groupsById.get(id) || {}); }
      return [id];
    }
    // At Municipalities, the national land borders of the countries whose
    // municipalities show, over the areas (the Maps tab's rule, map.js drawBorders).
    // The areas draw national borders themselves too, on their own edges
    // (globe-municipal nations); close in (linesDeep), where this outline
    // would drift off them, it leaves out the borders they draw: own, the
    // countries with their own squares; world, every country in the world's
    // squares while they show. Further out it is the clearer line.
    function bordersFor(ids, own, world) {
      if (!fineFeatures) return null;
      landBorders ||= M.landBorders(fineFeatures);
      const key = [...new Set(ids)].sort().join() + '|' + [...own].sort().join() + '|' + (world ? 1 : 0);
      if (!borderSets.has(key)) {
        if (borderSets.size > 20) borderSets.delete(borderSets.keys().next().value);
        const on = new Set(ids), drawn = ([a, b]) => (own.has(a) && own.has(b)) || (world && world.has(a) && world.has(b));
        borderSets.set(key, landBorders.filter(b => b.ids.some(id => on.has(id)) && !drawn(b.ids)).map(b => b.line));
      }
      const lines = borderSets.get(key);
      return lines.length ? lines : null;
    }
    // The globe's own coasts and borders are another map's, and drift off the
    // municipal areas close in (Ed, 7 Dec 2026): while the areas show they fade
    // out from zoom LINES_FADE[0] to [1], beyond which the areas' own edges, unit
    // borders and national borders are the only lines (the chosen country's
    // outline goes too).
    const LINES_FADE = [4, 8];
    let linesDeep = false, worldIds = null;
    const areasShown = () => s.level === 'municipal' && (worldShown() || Boolean(s.country && muni?.tileset));
    function inkLines() {
      const on = areasShown();
      api.inkFade?.(on ? (LINES_FADE[1] - api.zoom) / (LINES_FADE[1] - LINES_FADE[0]) : 1);
      return on && api.zoom >= LINES_FADE[1];
    }
    function outlines() {
      linesDeep = inkLines();
      const sel = s.selected, selIds = sel?.kind === 'group' ? idsOf('group', sel.id) : sel?.kind === 'country' ? [sel.id] : null;
      api.outline('selected', selIds && !(s.level === 'municipal' && sel.kind === 'country') ? ringsFor('sel:' + sel.id + ':' + s.level, selIds) : null, {color: INK, width: 2.2, order: 2});
      api.outline('active', s.level === 'municipal' && s.country && !linesDeep ? ringsFor(s.country, [s.country]) : null, {color: INK, width: 1.4, order: 1});
      // every country's while the world's municipalities show (map.js drawBorders)
      const own = s.level !== 'municipal' ? [] : [...(s.country && muni?.tileset ? [s.country] : []), ...[...s.near.keys()].filter(id => nearShown(id) && s.near.get(id).layer?.tileset)];
      const bordered = s.level !== 'municipal' ? [] : worldShown() ? [...entities.keys()] : s.country ? [s.country, ...own] : [];
      if (worldShown() && worldIds?.src !== s.world.tileset) worldIds = Object.assign(new Set(s.world.tileset.countries.map(c => c[0])), {src: s.world.tileset});
      api.outline('borders', bordered.length ? bordersFor(bordered, new Set(linesDeep ? own : []), linesDeep && worldShown() ? worldIds : null) : null, {color: [0.15, 0.19, 0.24, 0.8], width: 1.3, order: 0});
      api.outline('hover', hovered ? ringsFor('h:' + hovered.kind + ':' + hovered.id, idsOf(hovered.kind, hovered.id)) : null, {color: INK, width: 1.6, order: 3});
      const cmpIds = picks.filter(p => p.kind !== 'municipality').flatMap(p => p.kind === 'group' ? idsOf('group', p.id) : [p.id]);
      api.outline('compare', cmpIds.length ? ringsFor('cmp:' + cmpIds.join(), cmpIds) : null, {color: [1, 1, 1, 1], width: 2.6, order: 4});
    }
    function setHover(target) {
      const next = target && (target.kind === 'group' || target.kind === 'country') && !(s.level === 'municipal' && target.id === s.country) ? {kind: target.kind, id: target.id} : null;
      if ((hovered && next && hovered.kind === next.kind && hovered.id === next.id) || (!hovered && !next)) return;
      hovered = next; outlines();
    }

    // ---------- layout: where the globe, the card and the key sit ----------
    const wide = () => innerWidth >= 900;
    // The free part of the stage for the globe: the map frame above its key (6 Dec 2026: the page is the Maps tab's, so the
    // pane, the title and the key are outside the stage), in the middle, clear of the tools down the right on both sides,
    // and right of a docked card.
    function box() {
      const sr = stage.getBoundingClientRect(), W = sr.width, H = sr.height;
      if (!wide()) return {left: 0, top: 0, right: W, bottom: H, W, H};
      const r = el => el && !el.hidden && el.offsetParent ? el.getBoundingClientRect() : null;
      const tools = r(atlas.querySelector('.map-tools')), card = s.pinned?.docked ? r(popup) : null;
      const side = tools && tools.left > sr.left + W / 2 ? Math.max(12, sr.right - tools.left + 8) : 12;
      let left = side, right = W - side;
      if (card && card.width < W * .45) left = Math.max(left, card.right - sr.left + 10);
      return {left, top: 10, right: Math.max(left + 200, right), bottom: H - 10, W, H};
    }
    let laid = null;
    function place(W, H) {
      if (!wide()) return (laid = {r: Math.min(W, H) * 0.44, cx: W / 2, cy: H / 2, labMin: 20, labMax: W - 20});
      const b = box(), w = b.right - b.left, h = b.bottom - b.top;
      return (laid = {r: Math.max(120, Math.min(h * 0.47, w * 0.46)), cx: b.left + w / 2, cy: b.top + h / 2, labMin: b.left, labMax: b.right - 30});
    }
    // The globe's zoom and middle for a place's outlines, clear of the card and the key.
    function viewFor(ids, pad = .82) {
      const v = viewOf(featuresFor(ids), d3); if (!v) return null;
      const b = box(), room = Math.min(b.right - b.left, b.bottom - b.top) / 2 * pad;
      return {lon: v.lon, lat: v.lat, zoom: zoomFor(v.reach, room, api.spanAt)};
    }
    function flyView(v) { if (v) api.flyTo(v.lon, v.lat, v.zoom); }
    function placeView() {
      if (s.selected?.kind === 'municipality' && s.selected.location) return {lon: s.selected.location[0], lat: s.selected.location[1], zoom: Math.max(api.zoom, (viewFor([s.country]) || {zoom: 4}).zoom * 2.5)};
      if (s.focus) return viewFor(s.focus.members);
      if (s.country) return viewFor([s.country]);
      return null;
    }
    // the globe sits again in the free part of the frame (a card docked or put away, the key grown or shrunk)
    function relayout() { dockCard(); api.relayout(); }
    // A docked card scrolls within the globe's height, so it never covers the key (as map.js dockCard).
    function dockCard() {
      if (!s.pinned) return;
      const floats = getComputedStyle(popup).position === 'absolute';
      popup.style.maxHeight = floats && stage.clientHeight ? Math.max(160, stage.clientHeight - 20) + 'px' : '';
    }

    // ---------- the overlay: circles, pies, numbers for Compare, place names ----------
    let drawnMarks = [], places = null, placesLoading = null, unitLabels = null;
    const labelWidths = new Map();
    function loadPlaces() {
      if (placesLoading) return;
      placesLoading = json('/static/assets/map_places.json').then(data => {
        const prep = list => list.map(([name, lon, lat, low, extra]) => ({name, lon, lat, low, extra}));
        places = {countries: prep(data.countries.filter(([name]) => name !== 'Antarctica')), places: prep(data.places)};
        document.fonts?.ready.then(() => { labelWidths.clear(); api.kick(); });
        api.kick();
      }).catch(() => { placesLoading = null; });
    }
    function textWidth(g, kind, text) { const k = kind + '|' + text; if (!labelWidths.has(k)) labelWidths.set(k, g.measureText(text).width); return labelWidths.get(k); }
    // a clip being saved draws the names and circles as sharp as its globe (saving.film)
    let markRatio = null;
    function frame() {
      if (!marksCv) return;
      const W = stage.clientWidth, H = stage.clientHeight, ratio = markRatio || Math.min(2, window.devicePixelRatio || 1), cw = Math.round(W * ratio), ch = Math.round(H * ratio);
      if (marksCv.width !== cw || marksCv.height !== ch) { marksCv.width = cw; marksCv.height = ch; }
      const g = marksCv.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch); g.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawnMarks = [];
      if (atlas.classList.contains('is-comparing')) return;
      if (symbolStyle()) symbols(g, W, H);
      if (s.labels) names(g, W, H);
      badges(g);
    }
    const at = (lon, lat) => api.toScreen(lon, lat);
    // A pie of the chosen split (map.js drawPie), leaving its circle as the path for the outline.
    function wedge(g, x, y, r, row) { M.drawPie(g, x, y, r, M.rowWedges(row, s), missingFill()); }
    function symbols(g, W, H) {
      const pies = s.style === 'composition', fill = d3.color(C.BRAND.magenta).copy({opacity: .62}).toString(), b = box(), width = b.right - b.left;
      g.lineJoin = 'round';
      if (s.level === 'municipal') {
        // Neighbours' circles first, sized on the chosen country's scale; its own on top.
        const all = [...[...s.near.keys()].filter(nearShown).flatMap(id => s.near.get(id).marks), ...(s.marks || [])];
        if (!all.length) return;
        const fit = s.fitZoom || 3, grow = Math.max(.5, Math.min(2.5, .7 * Math.sqrt(api.zoom / fit))), selId = s.selected?.kind === 'municipality' ? s.selected.id : null;
        let sel = null;
        for (const m of all) {
          const r = M.symbolRadius(m.value, s.marksMax, s.size, width) * grow; if (!(r >= .4)) continue;
          const p = at(m.lon, m.lat); if (!p || p.x + r < 0 || p.y + r < 0 || p.x - r > W || p.y - r > H) continue;
          drawnMarks.push({x: p.x, y: p.y, r, row: m.row, kind: 'municipality', country: m.country});
          if (m.id === selId) sel = {x: p.x, y: p.y, r};
          if (pies) wedge(g, p.x, p.y, r, m.row);
          else { g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fillStyle = fill; g.fill(); }
          if (r >= 2) { g.strokeStyle = '#fff'; g.lineWidth = r >= 4 ? 1 : .6; g.stroke(); }
        }
        if (sel) { g.beginPath(); g.arc(sel.x, sel.y, Math.max(sel.r, 3), 0, TAU); g.strokeStyle = '#16273a'; g.lineWidth = 2.4; g.stroke(); }
        return;
      }
      const list = [];
      for (const a of anchors) {
        const id = s.level === 'regional' ? s.memberOf?.get(a.id) : a.id, row = s.byId.get(id);
        if (!row || list.some(x => x.row === row)) continue;
        if (s.level === 'national' && s.focus && !s.focus.members.includes(id)) continue;
        list.push({id, row, location: a.location});
      }
      const max = Math.max(0, ...list.map(d => d.row.stats.mean).filter(finite));
      // The key's circle sizes follow the largest circle drawn (after this frame, so the key is not redrawn mid-frame).
      if (max !== s.symbolMax || width !== s.symbolWidth) { s.symbolMax = max; s.symbolWidth = width; requestAnimationFrame(() => { legend(); relayout(); }); }
      list.sort((a, b2) => (b2.row.stats.mean || 0) - (a.row.stats.mean || 0));
      for (const d of list) {
        const p = at(d.location[0], d.location[1]); if (!p) continue;
        const v = d.row.stats.mean, r = M.symbolRadius(v, max, s.size, width);
        if (!finite(v)) { g.strokeStyle = '#7d837b'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.x - 3, p.y - 3); g.lineTo(p.x + 3, p.y + 3); g.moveTo(p.x - 3, p.y + 3); g.lineTo(p.x + 3, p.y - 3); g.stroke(); continue; }
        if (r <= 0) { g.beginPath(); g.arc(p.x, p.y, 2.5, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#7d837b'; g.lineWidth = 1; g.stroke(); continue; }
        drawnMarks.push({x: p.x, y: p.y, r, id: d.id, row: d.row, kind: s.level === 'regional' ? 'group' : 'country'});
        if (pies) wedge(g, p.x, p.y, r, d.row);
        else { g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fillStyle = M.incomeColour(s, C, d.row) ? d3.color(M.symbolColour(s, C, d.row)).copy({opacity: .62}).toString() : fill; g.fill(); }
        const chosen = s.selected && d.id === s.selected.id;
        g.strokeStyle = chosen ? '#16273a' : '#fff'; g.lineWidth = chosen ? 2.4 : 1; g.stroke();
      }
    }
    function badges(g) {
      for (const p of picks) {
        const a = p.anchor; if (!a) continue;
        const q = at(a[0], a[1]); if (!q) continue;
        g.beginPath(); g.arc(q.x, q.y, 11, 0, TAU); g.fillStyle = '#16273a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
        g.fillStyle = '#fff'; g.font = '700 12px Poppins, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(p.n), q.x, q.y + .5);
      }
    }
    // The SPOT country a Natural Earth country name stands for: the one under its label point in the Maps tab's outlines,
    // else the one of that name (only that until those outlines load: the globe's own are too coarse for small places).
    let nameIds = null;
    function countryIdOf(item) {
      if (item.world === world) return item.id;
      if (!nameIds) nameIds = new Map([...entities.values()].map(e => [e.name.toLowerCase(), e.id]));
      const named = nameIds.get(item.name.toLowerCase()) || null;
      if (world === o.geo) return named;
      item.id = countryAt(item.lon, item.lat, named) || named; item.world = world;
      return item.id;
    }
    function showNames() { atlas.classList.toggle('has-names', s.labels); const t = $('map-labels-toggle'); if (t) t.checked = s.labels; api.kick(); }
    // Place names, as the Maps tab draws them (map.js drawLabels): capitals, then country names, then towns, then the municipal
    // units, each only where it does not overlap a name already drawn, and only on the side of the globe facing you.
    function names(g, W, H) {
      if (!places) { loadPlaces(); return; }
      const sr = stage.getBoundingClientRect(), mid = laid && api.lonLatAt(sr.left + laid.cx, sr.top + laid.cy);
      // a name whose place is near the globe's rim would hang off it into space: those wait until the globe turns them in
      const here = mid ? [mid.lon, mid.lat] : null, at = (lon, lat) => here && d3.geoDistance(here, [lon, lat]) > NAME_RIM ? null : api.toScreen(lon, lat);
      // the Maps tab's level for the same size on screen: its Web Mercator draws places 1/cos(latitude) larger
      const z = mapZoom(api.scale * Math.cos((mid ? mid.lat : 0) * Math.PI / 180)), boxes2 = [], named = new Map(), pad = 2, dark = o.look && /satellite|night/.test(o.look());
      const keepOut = [atlas.querySelector('.map-tools'), s.pinned ? popup : null].map(el => el && !el.hidden && el.offsetParent ? el.getBoundingClientRect() : null).filter(Boolean);
      for (const r of keepOut) boxes2.push({x0: r.left - sr.left - 2, x1: r.right - sr.left + 2, y0: r.top - sr.top - 2, y1: r.bottom - sr.top + 2});
      const covered = boxes2.slice(), open = ([x, y]) => !covered.some(q => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1);
      const free = b => b.x0 >= 2 && b.y0 >= 2 && b.x1 <= W - 2 && b.y1 <= H - 2 && !boxes2.some(q => b.x0 < q.x1 && b.x1 > q.x0 && b.y0 < q.y1 && b.y1 > q.y0);
      g.lineJoin = 'round'; g.textBaseline = 'middle';
      const write = (text, x, y, align, fill) => {
        g.textAlign = align; g.strokeStyle = dark ? 'rgba(10,18,30,.78)' : 'rgba(255,255,255,.88)'; g.lineWidth = 2.6; g.strokeText(text, x, y);
        g.fillStyle = dark ? '#fff' : fill; g.fillText(text, x, y);
      };
      const placeLabel = item => {
        const p = at(item.lon, item.lat); if (!p || p.x < -40 || p.y < -20 || p.x > W + 40 || p.y > H + 20) return;
        const capital = item.extra === 1, kind = capital ? 'capital' : 'city', r = capital ? 3.2 : 2.4;
        g.font = LABEL_FONTS[kind];
        const w = textWidth(g, kind, item.name), h = capital ? 17 : 15, dot = {x0: p.x - r - 1, x1: p.x + r + 1, y0: p.y - r - 1, y1: p.y + r + 1};
        if (!free(dot)) return;
        const spots = [[p.x + r + 4, p.y, 'left', p.x + r + 2, p.x + r + 6 + w], [p.x - r - 4, p.y, 'right', p.x - r - 6 - w, p.x - r - 2],
          [p.x, p.y - r - h / 2 - 1, 'center', p.x - w / 2 - pad, p.x + w / 2 + pad], [p.x, p.y + r + h / 2 + 1, 'center', p.x - w / 2 - pad, p.x + w / 2 + pad]];
        for (const [tx, ty, align, x0, x1] of spots) {
          const b = {x0, x1, y0: ty - h / 2, y1: ty + h / 2}; if (!free(b)) continue;
          boxes2.push(b, dot); named.set(item.name.toLowerCase(), [p.x, p.y]);
          g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fillStyle = capital ? '#fff' : '#16273a'; g.fill(); g.lineWidth = capital ? 1.6 : 1.2; g.strokeStyle = capital ? '#16273a' : '#fff'; g.stroke();
          if (capital) { g.beginPath(); g.arc(p.x, p.y, 1.2, 0, TAU); g.fillStyle = '#16273a'; g.fill(); }
          write(item.name, tx, ty, align, '#16273a');
          return;
        }
      };
      const seen = new Set(), spot = new Map();
      for (const item of places.countries) { const id = countryIdOf(item); if (id && !spot.has(id)) spot.set(id, item); }
      // capitals come in a level early, as on the Maps tab; other towns a quarter of a level later than there, so the globe's
      // opening view is a little less crowded (Ed, 6 Dec 2026: "slightly too many place names on the globe default")
      const shown = item => item.low <= z + 1, shownTown = item => item.low <= z + .75;
      for (const item of places.places) { if (!shown(item)) break; if (item.extra === 1) placeLabel(item); }
      const countryName = (text, x, y) => {
        g.font = LABEL_FONTS.country; if ('letterSpacing' in g) g.letterSpacing = '1.2px';
        const w = textWidth(g, 'country', text), b = {x0: x - w / 2 - pad, x1: x + w / 2 + pad, y0: y - 8, y1: y + 8}, ok = free(b);
        if (ok) { boxes2.push(b); write(text, x, y, 'center', '#3b4b5c'); }
        if ('letterSpacing' in g) g.letterSpacing = '0px';
        return ok;
      };
      for (const item of places.countries) {
        if (z < item.low - .5 || z > item.extra + .5) continue;
        const id = countryIdOf(item);
        const p = at(item.lon, item.lat); if (!p) continue;
        if (countryName(item.name.toUpperCase(), p.x, p.y) && id) seen.add(id);
      }
      // Zoomed in, a country's label point is often out of view, or the zoom is past the one its name is drawn to: its name
      // then goes on its land in view (the in-view point nearest the middle of its in-view points), so you can always tell
      // which countries you are looking at. Not before the zoom its name comes in at.
      if (api.zoom >= 1.8 && api.inView) {
        for (const c of api.inView(13, true)) {
          const id = c.id; if (!id || id[0] === '_' || !entities.has(id) || seen.has(id)) continue;
          const item = spot.get(id); if (item && z < item.low - .5) continue;
          const pts = c.pts.filter(open); if (!pts.length) continue;
          const text = (item ? item.name : entities.get(id).name).toUpperCase();
          const mx = pts.reduce((t, q) => t + q[0], 0) / pts.length, my = pts.reduce((t, q) => t + q[1], 0) / pts.length;
          const near = pts.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my)).slice(0, 5);
          for (const [x, y] of near) if (countryName(text, x, y)) { seen.add(id); break; }
        }
      }
      for (const item of places.places) { if (!shownTown(item)) break; if (item.extra !== 1) placeLabel(item); }
      if (s.level === 'municipal' && s.country && s.municipalRows) {
        if (unitLabels?.rows !== s.municipalRows && s.anchorsOf) {
          const items = [];
          for (const row of s.municipalRows.values()) { const pt = s.anchorsOf[row.id]; if (row.name && !/^n\.a\./i.test(row.name) && Array.isArray(pt) && pt.every(finite)) items.push({id: row.id, name: row.name, lon: pt[0], lat: pt[1], population: finite(row.population) ? row.population : 0}); }
          unitLabels = {rows: s.municipalRows, items: items.sort((a, b) => b.population - a.population)};
        }
        g.font = LABEL_FONTS.unit;
        for (const item of unitLabels?.items || []) {
          const p = at(item.lon, item.lat); if (!p || p.x < 0 || p.y < 0 || p.x > W || p.y > H) continue;
          const twin = named.get(item.name.toLowerCase()); if (twin && Math.hypot(twin[0] - p.x, twin[1] - p.y) < 160) continue;
          const w = textWidth(g, 'unit', item.name), b = {x0: p.x - w / 2 - 30, x1: p.x + w / 2 + 30, y0: p.y - 22, y1: p.y + 22};
          if (!free(b)) continue;
          boxes2.push({x0: b.x0 + 28, x1: b.x1 - 28, y0: b.y0 + 14, y1: b.y1 - 14}); write(item.name, p.x, p.y, 'center', '#46556a');
        }
      }
    }

    // ---------- the street base map: Esri's squares draped under the municipal areas, darkening the land's colours ----------
    function basemap() {
      const esri = url => (z, x, y, signal) => new Promise((ok, no) => {
        const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async';
        img.onload = () => ok(img); img.onerror = () => no(Error('base map'));
        signal.addEventListener('abort', () => { img.src = ''; no(Object.assign(Error('aborted'), {name: 'AbortError'})); });
        img.src = url + z + '/' + y + '/' + x;
      });
      if (s.basemap && !base) base = api.addTiles({id: 'street', order: -1, blend: 'multiply', water: false, maxLevel: BASEMAP_MAX_ZOOM, load: esri(BASEMAP_URL), paint: img => img});
      // the roads lie over the colours and municipal areas, so they show however strong the colours are
      if (s.basemap && !roads) roads = api.addTiles({id: 'roads', order: 3, water: false, maxLevel: BASEMAP_MAX_ZOOM, load: esri(ROADS_URL), paint: img => img});
      if (base) base.show(s.basemap);
      if (roads) roads.show(s.basemap);
      atlas.classList.toggle('gx-street', s.basemap);
      attribution();
    }
    // The globe's sources (NASA for its looks, Natural Earth, GADM) are on the credits
    // page, not under the key (Ed, 6 Dec 2026: the credit lines cluttered the map).
    // Only Esri's street map keeps a line here: Esri asks for "Powered by Esri" and
    // its sources on the map, always visible, while it shows.
    function attribution() {
      const el = $('map-attribution-line'); if (!el) return;
      el.replaceChildren();
      if (!s.basemap) return;
      const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text; return a; };
      el.append('Powered by ', link('https://www.esri.com', 'Esri'), ' · Sources: ' + BASEMAP_SOURCES);
    }

    // ---------- the key ----------
    function legend() {
      const el = $('map-legend'); if (!el) return;
      const parts = M.legendParts(s, C, ramp, entities);
      if (!parts) { el.innerHTML = ''; return; }
      const open = s.legendOpen !== false;
      el.classList.toggle('is-folded', !open);
      el.innerHTML = '<div class="legend-head"><strong class="legend-name">' + parts.title + '</strong>' +
        '<button type="button" class="legend-toggle" aria-expanded="' + open + '" aria-controls="map-legend-body" aria-label="' + (open ? 'Hide' : 'Show') + ' the key" title="' + (open ? 'Hide' : 'Show') + ' the key">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></div>' +
        '<div class="legend-body" id="map-legend-body"' + (open ? '' : ' hidden') + '>' + (parts.sub ? '<p class="legend-sub">' + parts.sub + '</p>' : '') + parts.body + '</div>';
    }

    // ---------- popups and place cards (map.js popupMarkup) ----------
    const popupCtx = () => ({s, C, cmp, entities, groupsById});
    const placeDetails = M.placeLoader(json);
    function placePopup(x, y) {
      const w = popup.offsetWidth, h = popup.offsetHeight, ar = (popup.offsetParent || atlas).getBoundingClientRect(), sr = stage.getBoundingClientRect();
      const ox = sr.left - ar.left, oy = sr.top - ar.top;
      popup.style.left = Math.max(8, Math.min(ox + x + 16, ar.width - w - 8)) + 'px';
      popup.style.top = Math.max(8, Math.min(oy + y + 14, ar.height - h - 8)) + 'px';
    }
    function showPopup(target) {
      if (!live()) return;
      popup.innerHTML = M.popupMarkup(target, false, popupCtx()); popup.hidden = false; popup.classList.remove('pinned', 'docked'); placePopup(target.x, target.y);
    }
    function hidePopup() { if (!s.pinned && live()) popup.hidden = true; }
    function goProfile(id) { if (o.onProfile) o.onProfile(id); else location.href = '/?' + new URLSearchParams({entity: id}) + '#country'; }
    function pin(target) {
      s.pinned = {...target, docked: true};
      if (!live()) return;
      popup.innerHTML = M.popupMarkup(target, true, popupCtx()); popup.hidden = false; popup.classList.add('pinned', 'docked');
      popup.style.left = popup.style.top = '';
      popup.querySelector('.popup-close')?.addEventListener('click', () => { unpin(); });
      popup.querySelectorAll('.popup-profile').forEach(b => b.addEventListener('click', () => goProfile(b.dataset.profile)));
      $('map-live').textContent = target.name + ': ' + (target.row ? M.popupWithUnit(target.stats?.mean, s.spec, C) : 'no released value') + ', ' + year + '.';
      const label = M.stepFor(target.kind, s.level, C.outputAvailable(M.styleOutput(s), 'municipal'));
      if (label) {
        let actions = popup.querySelector('.popup-actions');
        if (!actions) { actions = document.createElement('div'); actions.className = 'popup-actions'; popup.append(actions); }
        const b = document.createElement('button'); b.type = 'button'; b.className = 'popup-step'; b.textContent = label; b.addEventListener('click', stepDown); actions.prepend(b);
      }
      const plastic = C.output(M.styleOutput(s)).plastic && target.row;
      if (plastic || M.hasFacts(target)) showDetails(target, plastic);
      atlas.classList.add('has-card'); relayout();
      // on a phone the card is a sheet along the bottom: bring the globe up above it
      if (!wide()) { const top = stage.getBoundingClientRect().top; if (top < 0 || top > innerHeight * .2) stage.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }
      if (target.kind === 'municipality') clearOfCard(target.location);
    }
    // The globe holds still when a municipality is picked, unless the card now
    // covers it (a card beside the place covered it on a laptop, Ed 5 Dec
    // 2026): then the place turns to the middle of the clear part. The card
    // is a strip down the left, or a sheet along the bottom on a phone.
    function clearOfCard(location) {
      if (!Array.isArray(location) || !location.every(finite)) return;
      const check = () => {
        if (!s.pinned || popup.hidden || s.selected?.location !== location) return;
        const at = api.toScreen(location[0], location[1]); if (!at) return;
        const sr = stage.getBoundingClientRect(), c = popup.getBoundingClientRect(), x = sr.left + at.x, y = sr.top + at.y, m = 32;
        const under = x > c.left - m && x < c.right + m && (wide() || y > c.top - m);
        if (under) api.flyTo(location[0], location[1], api.zoom);
      };
      // after the globe has moved over for the card (and, on a phone, the page has scrolled to it)
      if (wide()) requestAnimationFrame(check); else setTimeout(check, 600);
    }
    function unpin() {
      const was = !!s.pinned;
      s.pinned = null; if (!live()) return; popup.hidden = true; popup.classList.remove('pinned', 'docked'); popup.style.maxHeight = ''; if (atlas.classList.contains('has-card')) atlas.classList.remove('has-card');
      if (was) relayout();
    }
    async function showDetails(target, plastic) {
      const charts = $('map-popup-charts'), token = ++hoverToken;
      if (plastic && charts) charts.innerHTML = '<p class="popup-note">Loading emission details…</p>';
      try {
        const details = await placeDetails(target);
        if (token !== hoverToken || !s.pinned || s.pinned.id !== target.id) return;
        if (plastic && charts) charts.innerHTML = window.SPOTCharts ? window.SPOTCharts.emissionMix(details.outputs) : '';
        const facts = $('map-popup-facts'); if (facts) facts.innerHTML = M.placeFacts(M.placeOf(target, details, entities), C, window.SPOTCharts);
      } catch (error) {
        if (token !== hoverToken) return;
        if (charts) charts.innerHTML = plastic ? '<p class="popup-note">' + esc(error.message) + '</p>' : '';
        const facts = $('map-popup-facts'); if (facts) facts.innerHTML = '<p class="popup-note">' + esc(error.message) + '</p>';
      }
    }

    // ---------- pointer ----------
    // What is under a point (client px): a circle or pie, a municipal area, a group or a country. x, y are stage px.
    function targetAt(cx, cy) {
      const sr = stage.getBoundingClientRect(), x = cx - sr.left, y = cy - sr.top, none = {kind: 'none', x, y};
      const ll = api.lonLatAt(cx, cy);
      const mark = M.markAt(drawnMarks, x, y);
      if (s.level === 'municipal') {
        let row = mark?.row || null, position = 0;
        let country = mark?.country || s.country;
        if (!row) {
          const th = api.pickTiles(cx, cy), hit = th?.hit;
          if (hit && hit.country === s.country && s.municipalRows) { row = s.municipalRows.get(hit.id) || null; position = hit.unit; }
          else if (hit && nearShown(hit.country)) { row = s.near.get(hit.country).rows.get(hit.id) || null; position = hit.unit; country = hit.country; }
          // the world's squares know only each unit's mean: its name comes with its country's values (fullTarget)
          else if (hit?.country === 'WLD' && worldShown()) {
            const r = s.world.list[hit.unit - 1], c = worldCountry(hit.unit);
            if (r && c) return {kind: 'municipality', id: r.id, name: '…', country: c, row: r, stats: r.stats, position: 0, world: true, x, y, location: ll ? [ll.lon, ll.lat] : null};
          }
        }
        if (row) return {kind: 'municipality', id: row.id, name: row.name, area: row.admin_names?.[0], country, row, stats: row.stats, position, x, y, location: ll ? [ll.lon, ll.lat] : null};
      }
      if (mark && mark.kind !== 'municipality') {
        if (mark.kind === 'group') return {kind: 'group', id: mark.id, name: mark.row.name, row: mark.row, stats: mark.row.stats, x, y, location: ll ? [ll.lon, ll.lat] : null};
        const e = entities.get(mark.id); return {kind: 'country', id: mark.id, name: e?.name || mark.id, row: mark.row, stats: mark.row.stats, x, y};
      }
      if (!ll) return none;
      const guess = api.countryAt(cx, cy)?.id, id = countryAt(ll.lon, ll.lat, guess && guess[0] !== '_' ? guess : null);
      if (!id) return none;
      if (s.level === 'regional') { const gid = s.memberOf?.get(id), row = s.byId.get(gid); return row ? {kind: 'group', id: gid, name: row.name, row, stats: row.stats, x, y} : none; }
      const entity = entities.get(id), row = s.level === 'national' ? s.byId.get(id) : null;
      if (s.level === 'municipal') return {kind: 'country', id, name: entity?.name || id, row: null, note: id === s.country ? 'Municipal areas are loading or unavailable here.' : 'No municipalities shown here yet.', x, y};
      return {kind: 'country', id, name: entity?.name || id, row, stats: row?.stats, x, y};
    }
    let moveAt = 0, moveTimer = 0, lastMove = null, hoverWait = null;
    function hover(e) {
      if (e.pointerType === 'touch' || e.buttons || s.loading) return;
      lastMove = {x: e.clientX, y: e.clientY};
      const now = performance.now();
      if (now - moveAt < 40) { clearTimeout(moveTimer); moveTimer = setTimeout(() => hover({clientX: lastMove.x, clientY: lastMove.y, buttons: 0}), 45); return; }
      moveAt = now;
      const target = targetAt(e.clientX, e.clientY);
      setHover(target);
      cv.style.cursor = target.kind !== 'none' ? 'pointer' : '';
      if (s.pinned || atlas.classList.contains('is-comparing')) { if (!s.pinned) popup.hidden = true; return; }
      if (target.kind === 'none') { hoverWait = null; hidePopup(); return; }
      if (!target.world) { hoverWait = null; showPopup(target); return; }
      // a municipality in the world's squares: its value at once, its name a moment later
      if (hoverWait === target.id) { placePopup(target.x, target.y); return; }
      hoverWait = target.id; showPopup(target);
      const at = [target.x, target.y];
      fullTarget(target).then(full => { if (full && hoverWait === target.id && !s.pinned && !popup.hidden) showPopup({...full, x: at[0], y: at[1]}); }).catch(() => {});
    }
    cv.addEventListener('pointermove', hover);
    cv.addEventListener('pointerleave', () => { if (!s.pinned) hidePopup(); setHover(null); cv.style.cursor = ''; });
    cv.addEventListener('pointerdown', () => { if (!s.pinned) hidePopup(); });
    // A tap or click (from globe-core's on.tap): the Maps tab's click.
    function tap(ev) {
      if (s.loading) return true;
      const target = targetAt(ev.clientX, ev.clientY);
      if (target.world) { fullTarget(target).then(full => { if (full) act(ev, full); }).catch(error => status(error.message, true)); return true; }
      return act(ev, target);
    }
    function act(ev, target) {
      if (cmp?.click(ev, target)) return true;
      if (target.kind === 'none') { unpin(); return true; }
      if (target.kind === 'municipality') { if (target.country === s.country) selectMunicipality(target); else selectNeighbourMunicipality(target); return true; }
      if (target.kind === 'group') { goToGroup(target.id, 'click'); return true; }
      if (target.kind === 'country' && !(s.level === 'municipal' && target.id === s.country)) goToCountry(target.id, 'click');
      return true;
    }

    // ---------- detail and place (the Maps tab's rules) ----------
    function fillsIntermediate(group) {
      return group.scheme === 'UN Subregion' && [...entities.values()].some(e => e.subregion === group.name && e.intermediate_region === 'NA');
    }
    function membersOf(group) {
      const row = s.level === 'regional' ? s.byId.get(group.id) : null, field = M.SCHEME_FIELDS[group.scheme];
      if (row?.members) return row.members;
      return field ? [...entities.values()].filter(e => e[field] === group.name).map(e => e.id) : [...entities.keys()];
    }
    function groupOf(id) {
      const drawn = s.level === 'regional' ? groupsById.get(s.memberOf?.get(id)) : null;
      return drawn || M.groupFor(entities.get(id), s.scheme, groupsById.values());
    }
    function setPlace(p) {
      const group = p?.kind === 'group' ? groupsById.get(p.id) : null;
      s.selected = p || null;
      s.focus = group && group.scheme !== 'World' ? {id: group.id, name: C.groupName(group), members: membersOf(group)} : null;
      s.country = p?.kind === 'country' ? p.id : p?.kind === 'municipality' ? p.country : null;
    }
    // A municipality across the border: its country becomes the chosen one, so
    // the scale moves to it; the globe holds still.
    async function selectNeighbourMunicipality(target) {
      push(); unpin();
      const country = target.country;
      setPlace({kind: 'municipality', id: target.id, name: target.name, country, location: target.location});
      syncControls();
      await refresh();
      if (s.country !== country || !s.municipalRows) return;
      const row = s.municipalRows.get(target.id) || target.row;
      muni?.ready.then(c => { if (c && s.selected?.id === target.id) c.select(target.id); });
      pin({...target, row, stats: row.stats});
      crumbs(); outlines(); updateButtons();
    }
    function selectMunicipality(target) {
      push();
      setPlace({kind: 'municipality', id: target.id, name: target.name, country: s.country, location: target.location});
      muni?.select(target.id);
      pin(target);
      crumbs(); outlines(); updateButtons();
    }
    function stepDown() { setLevel(s.level === 'regional' ? 'national' : 'municipal'); }
    function setLevel(next) {
      if (next === s.level) return;
      push(); unpin();
      s.level = next;
      syncControls(); refresh();
    }
    // The Detail switch, with World first and Income groups beside Regions (map.js detailMove); as on the Maps tab, World
    // goes back to the whole globe, nothing picked, even when it is already the Detail.
    function setDetail(detail) {
      const next = M.detailMove(s, detail), world = detail === 'world';
      if (next.level === s.level && next.scheme === s.scheme) { if (world) goWorld(); return; }
      push(); unpin();
      if (next.scheme !== s.scheme) { useScheme(next.scheme); if (s.selected?.kind === 'group') setPlace(null); }
      s.level = next.level;
      if (world) setPlace(null);
      syncControls();
      const done = refresh();
      if (world) done.then(() => api.resetTurning());
    }
    // Regions keeps the last regional grouping, for coming back from Income groups or World.
    function useScheme(scheme) { if (s.scheme !== M.INCOME_SCHEME && s.scheme !== M.WORLD_SCHEME) s.regionScheme = s.scheme; s.scheme = scheme; }
    function snapshot() { return {level: s.level, scheme: s.scheme, regionScheme: s.regionScheme, focus: s.focus, country: s.country, selected: s.selected, view: api.getView()}; }
    function push() { s.history.push(snapshot()); if (s.history.length > 20) s.history.shift(); updateButtons(); }
    function restore(state) {
      Object.assign(s, {level: state.level, scheme: state.scheme, regionScheme: state.regionScheme, focus: state.focus, country: state.country, selected: state.selected});
      // a step handed over from the flat map has no view of its own: the globe turns to the place
      unpin(); syncControls(); refresh().then(() => { if (state.view) api.setView(state.view); else { const v = placeView(); if (v) flyView(v); else api.resetTurning(); } });
    }
    function back() { const previous = s.history.pop(); if (previous) restore(previous); updateButtons(); }
    function goToGroup(id, how) {
      const group = groupsById.get(id); if (!group) return;
      push(); unpin();
      if (!(s.scheme === C.INTERMEDIATE && fillsIntermediate(group)) && group.scheme !== M.WORLD_SCHEME) useScheme(group.scheme);
      setPlace(group.scheme === 'World' ? null : {kind: 'group', id, name: C.groupName(group)});
      syncControls();
      refresh().then(() => {
        let row = s.level === 'regional' ? s.byId.get(id) : null;
        if (s.level === 'regional' && !row) {
          row = s.rows.find(r => r.contains?.includes(id));
          if (row) { setPlace({kind: 'group', id: row.id, name: row.name}); syncControls(); repaint(true); crumbs(); }
        }
        if (how !== 'trail' && row) pin({kind: 'group', id: row.id, name: row.name, row, stats: row.stats});
        if (group.scheme === 'World') api.resetTurning(); else flyView(placeView());
      });
    }
    function goToCountry(id, how) {
      if (!entities.has(id)) return;
      push(); unpin();
      setPlace({kind: 'country', id, name: entities.get(id).name});
      syncControls();
      refresh().then(() => {
        const row = s.level === 'national' ? s.byId.get(id) : null;
        if (how !== 'trail' && row) pin({kind: 'country', id, name: row.name, row, stats: row.stats});
        flyView(placeView());
      });
    }
    function goWorld() {
      if (s.selected) push();
      unpin(); setPlace(null); syncControls();
      refresh().then(() => api.resetTurning());
    }
    async function chooseMunicipality(result) {
      push(); unpin();
      s.level = 'municipal';
      setPlace({kind: 'municipality', id: result.id, name: result.name, country: result.country});
      M.fitStyle(s, C);
      syncControls();
      await refresh();
      const row = s.municipalRows?.get(result.id), anchors2 = await anchorsFor(result.country), pt = anchors2?.available && anchors2.anchors?.[result.id];
      const cv2 = viewFor([result.country]);
      if (Array.isArray(pt) && pt.every(finite)) { s.selected.location = pt; api.flyTo(pt[0], pt[1], Math.max(cv2?.zoom || 3, 3) * 3); }
      else flyView(cv2);
      if (row) { muni?.select(row.id); pin({kind: 'municipality', id: row.id, name: row.name, area: row.admin_names?.[0], country: s.country, row, stats: row.stats, location: s.selected.location}); }
      outlines();
    }
    function resetAll() {
      s.history = []; unpin();
      Object.assign(s, {level: 'national', scheme: 'UN Region', regionScheme: null, output: C.DEFAULT.output, unit: C.DEFAULT.unit, none: false, ...M.STYLE_DEFAULTS, basemap: false, labels: true});
      setPlace(null); basemap(); syncSwitches(); showNames();
      syncControls(); refresh().then(() => api.resetTurning());
    }
    function fit() { const v = placeView(); if (v) flyView(v); else api.resetTurning(); }
    // Opens a level for a comparison from a link (mapcompare.js), with the whole place in view.
    function goTo(level, scheme, country) {
      push(); unpin();
      s.level = level; if (scheme) useScheme(scheme);
      setPlace(level === 'municipal' && entities.has(country) ? {kind: 'country', id: country, name: entities.get(country).name} : null);
      syncControls();
      return refresh().then(() => { const v = placeView(); if (v) flyView(v); });
    }
    function crumbs() {
      const nav = $('map-breadcrumb'); if (!nav) return;
      const p = s.selected, country = s.country, items = [{label: 'World', go: goWorld}];
      const group = p?.kind === 'group' ? (s.focus ? groupsById.get(p.id) : null) : country ? groupOf(country) : null;
      if (group && group.scheme !== M.WORLD_SCHEME) items.push({label: C.groupName(group), go: () => goToGroup(group.id, 'trail')});
      if (country) items.push({label: entities.get(country)?.name || country, go: () => goToCountry(country, 'trail')});
      if (p?.kind === 'municipality') items.push({label: p.name});
      // No lone "World" at the whole world: World is a Detail tab (map.js crumbs).
      nav.hidden = items.length < 2;
      nav.replaceChildren(...items.flatMap((item, i) => {
        const el = document.createElement(item.go && i < items.length - 1 ? 'button' : 'span');
        el.textContent = item.label; if (el.tagName === 'BUTTON') { el.type = 'button'; el.addEventListener('click', item.go); } else el.setAttribute('aria-current', 'location');
        return i ? [Object.assign(document.createElement('span'), {className: 'crumb-sep', textContent: '›'}), el] : [el];
      }));
    }
    // Only where the world's municipalities could not be loaded (they show with no country chosen).
    function askForCountry() {
      const el = $('map-prompt'), ask = s.level === 'municipal' && !s.country && s.worldMissing; if (!el) return;
      const text = s.focus ? 'Click a country in ' + s.focus.name + ' to see its municipalities' : 'Click a country to see its municipalities';
      if (ask && el.textContent !== text) $('map-live').textContent = text + '.';
      el.hidden = !ask; el.textContent = ask ? text : '';
    }

    // ---------- refresh ----------
    function status(message, error) { const el = $('map-status'); if (el) { el.textContent = message || ''; el.classList.toggle('error', Boolean(error)); } }
    async function refresh() {
      const revision = ++s.revision;
      const gaveWay = M.fitStyle(s, C);
      if (gaveWay) { status(gaveWay.replace('the map shows', 'the globe shows')); styleControls(); }
      const spec = specNow(); s.spec = spec;
      if (!spec) return;
      s.loading = true; status('Loading…');
      try {
        const metric = C.source(spec);
        if (s.level === 'municipal') {
          s.rows = []; s.byId = new Map(); s.memberOf = null;
          if (!s.country) {
            // No country chosen: every country's municipalities, on the world's key (or, where the world's squares are
            // unavailable, the land stays pale and the globe asks for a country).
            s.municipal = null; s.municipalRows = null; s.marks = []; s.scale = null; s.extra = {}; s.marksMax = 0; s.fitZoom = null;
            const world = C.outputAvailable(M.styleOutput(s), 'municipal') && window.SPOTGlobeMunicipal ? await loadWorld(spec).catch(() => null) : null;
            if (revision !== s.revision) return;
            s.world = world; s.worldMissing = !world;
            if (world) {
              const means = world.list.map(r => r.stats.mean);
              s.scale = M.worldScale(world.range, spec) || M.scaleFor(means, spec.kind);
              s.extra = M.styleBounds(s, world.list);
              // circles and pies are sized on the largest anywhere, as the colours keep one key
              const range = spec.calculated ? world.range?.per_person : world.range?.metric;
              s.marksMax = finite(range?.max) && range.max > 0 ? range.max : Math.max(0, ...means.filter(finite));
            }
            status('');
          }
          else {
            const payload = await municipalValues(s.country, metric.id);
            if (revision !== s.revision) return;
            const rows = payload.rows.map(row => ({...row, stats: C.statistics(C.municipalStats(row.values[metric.id]), spec, row.population)}));
            await municipalExtras(s.country, spec, rows);
            if (revision !== s.revision) return;
            s.municipal = payload; s.municipalRows = new Map(rows.map(r => [r.id, r]));
            s.scale = M.worldScale(payload.world, spec) || M.scaleFor(rows.map(r => r.stats.mean), spec.kind);
            s.fitZoom = viewFor([s.country])?.zoom || 3;
            // the rest of the world fills in behind, on the same colours
            if (s.world?.key !== nearKey()) loadWorld(spec).then(world => { if (revision !== s.revision || s.level !== 'municipal' || !world) return; s.world = world; showWorld(); outlines(); syncWorldMask(); }).catch(() => {});
            status(symbolStyle() && !s.marks.length ? 'Circle positions are unavailable for ' + (payload.country?.name || s.country) + '. Hover the globe to read values.' : '');
          }
        } else {
          s.municipal = null; s.municipalRows = null; s.marks = []; clearNear();
          const payload = await load(s.level, metric);
          if (revision !== s.revision) return;
          s.rows = payload.rows.map(row => ({...row, name: s.level === 'regional' ? C.groupName(row) : row.name, stats: C.statistics(row.v, spec, row.population)}));
          s.byId = new Map(s.rows.map(r => [r.id, r]));
          s.memberOf = s.level === 'regional' ? M.memberIndex(s.rows) : null;
          s.scale = M.scaleFor(s.rows.map(r => r.stats.mean), spec.kind);
          await loadExtras(revision);
          if (revision !== s.revision) return;
          status('');
        }
        s.loading = false;
        titles(); legend(); attribution(); repaint(); municipalLayer(); showWorld(); crumbs(); outlines(); updateButtons(); askForCountry(); relayout();
        cmp?.refreshed();
        api.kick();
        if (s.level === 'municipal') tickNear(true);
      } catch (error) {
        if (revision !== s.revision) return;
        s.loading = false; status(error.message, true);
      }
    }
    // Nothing beside the title, as on the Maps tab: the key's title gives the unit and the footer the year.
    function titles() {
      $('map-chart-title').textContent = M.styleTitle(s, C);
    }

    // ---------- controls ----------
    function syncControls() {
      const detail = $('map-resolution');
      detail.dataset.value = s.level;
      detail.querySelectorAll('button[data-level]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.level === M.detailOf(s))));
      // Grouping is for Regions only; income groups and the world have their own tabs.
      $('map-grouping').value = s.scheme === M.INCOME_SCHEME || s.scheme === M.WORLD_SCHEME ? s.regionScheme || 'UN Region' : s.scheme;
      $('map-grouping-control').hidden = M.detailOf(s) !== 'regional';
      const profile = $('map-profile-link'), pid = s.selected?.kind === 'group' ? s.selected.id : s.country;
      profile.hidden = !pid;
      if (pid) { profile.textContent = (groupsById.has(pid) ? (C.incomeCode(groupsById.get(pid)) ? 'Income group profile: ' : 'Region profile: ') : 'Country profile: ') + (entities.get(pid)?.name || C.groupName(groupsById.get(pid)) || pid); profile.dataset.profile = pid; }
      styleControls(); askForCountry();
    }
    function updateButtons() {
      $('map-back').disabled = !s.history.length;
      $('map-zoom-in').disabled = api.zoom >= 49.5;
      $('map-zoom-out').disabled = api.zoom <= .71;
    }
    // Map style, in the side panel as on the Maps tab (Ed, 6 Dec 2026): how the values are drawn, then that style's own
    // choices. The globe's look and its layers are under Layers, the stacked squares beside the globe.
    function styleControls() {
      const box = $('map-style-box'); if (!box) return;
      M.renderStyle(box, s, C, {changed() { unpin(); styleControls(); refresh(); }, sized() { api.kick(); legend(); }});
    }
    function setWater(b) { s.water = !!b; }
    // Place names and the street map are switches under Layers, beside lakes and rivers, fires and litter (as the
    // Maps tab has its place names and lakes and rivers there); the side panel has how the values are drawn.
    function wireSwitches() {
      $('map-labels-toggle')?.addEventListener('change', gate(e => { s.labels = e.target.checked; showNames(); }));
      $('map-basemap-toggle')?.addEventListener('change', gate(e => { s.basemap = e.target.checked; basemap(); }));
    }
    function syncSwitches() {
      const names = $('map-labels-toggle'), street = $('map-basemap-toggle');
      if (names) names.checked = s.labels;
      if (street) street.checked = s.basemap;
      atlas.classList.toggle('has-names', s.labels);
    }
    function togglePanel(button, panel) {
      const open = panel.hidden;
      for (const [b, p] of [[$('map-tool-search'), $('map-search-panel')], [$('map-tool-layers'), $('map-layers-panel')]]) { p.hidden = true; b.setAttribute('aria-expanded', 'false'); }
      panel.hidden = !open; button.setAttribute('aria-expanded', String(open));
      // Search opens on every country and territory, A to Z (map.js searchMatches).
      if (open && panel.id === 'map-search-panel') { $('map-search-input').value = ''; search(''); $('map-search-input').focus(); }
    }

    // ---------- search ----------
    let searchTimer = null, searchController = null;
    function renderResults(list, q) {
      const el = $('map-search-results');
      el.innerHTML = M.searchMarkup(list, q, entities);
      el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        const r = list[Number(b.dataset.i)];
        $('map-search-panel').hidden = true; $('map-tool-search').setAttribute('aria-expanded', 'false');
        if (cmp?.search(r)) return;
        if (r.kind === 'country') goToCountry(r.id, 'menu'); else if (r.kind === 'group') goToGroup(r.id, 'menu'); else chooseMunicipality(r);
      }));
    }
    function search(q) {
      clearTimeout(searchTimer); searchController?.abort();
      const local = M.searchMatches(q, entities, groupsById, C);
      renderResults(local, q);
      if (q.length < 2) return;
      searchTimer = setTimeout(async () => {
        searchController = new AbortController();
        try { const result = await json('/api/search?' + new URLSearchParams({q}), searchController.signal); renderResults(local.concat(result.results.filter(r => r.kind === 'municipality')).slice(0, 24), q); }
        catch (error) { /* aborted or offline: the local matches stay */ }
      }, 220);
    }

    // ---------- wiring ----------
    $('map-resolution').querySelectorAll('button[data-level]').forEach(b => b.addEventListener('click', gate(() => setDetail(b.dataset.level))));
    $('map-grouping').addEventListener('change', gate(() => { push(); useScheme($('map-grouping').value); if (s.selected?.kind === 'group') setPlace(null); unpin(); syncControls(); refresh(); }));
    $('map-reset-all').addEventListener('click', gate(resetAll));
    $('map-profile-link').addEventListener('click', gate(e => goProfile(e.currentTarget.dataset.profile)));
    $('map-zoom-in').addEventListener('click', gate(() => api.zoomBy(2)));
    $('map-zoom-out').addEventListener('click', gate(() => api.zoomBy(.5)));
    $('map-back').addEventListener('click', gate(back));
    $('map-fit').addEventListener('click', gate(fit));
    $('map-reset').addEventListener('click', gate(goWorld));
    // Full screen, as on the Maps tab (map.js fullView): the globe takes the room at once.
    M.fullView({button: $('map-full'), box: atlas, onChange: () => { if (live()) relayout(); }});
    $('map-tool-search').addEventListener('click', gate(() => togglePanel($('map-tool-search'), $('map-search-panel'))));
    $('map-tool-layers').addEventListener('click', gate(() => togglePanel($('map-tool-layers'), $('map-layers-panel'))));
    $('map-search-input').addEventListener('input', gate(e => search(e.target.value.trim())));
    $('map-search-input').addEventListener('keydown', gate(e => { if (e.key === 'Escape') togglePanel($('map-tool-search'), $('map-search-panel')); if (e.key === 'Enter' && e.target.value.trim()) { e.preventDefault(); $('map-search-results').querySelector('button')?.click(); } }));
    $('map-legend').addEventListener('click', gate(e => { if (!e.target.closest('.legend-toggle')) return; s.legendOpen = s.legendOpen === false; legend(); relayout(); $('map-legend').querySelector('.legend-toggle')?.focus(); }));
    document.addEventListener('keydown', gate(e => {
      if (e.key !== 'Escape' || e.target.closest?.('input, select, textarea') || atlas.classList.contains('is-comparing') || cmp?.picking) return;
      const open = [$('map-search-panel'), $('map-layers-panel')].find(p => !p.hidden);
      if (open) { togglePanel(open.id === 'map-search-panel' ? $('map-tool-search') : $('map-tool-layers'), open); return; }
      if (s.pinned) unpin();
    }));
    document.addEventListener('click', gate(e => {
      for (const [b, p] of [[$('map-tool-search'), $('map-search-panel')], [$('map-tool-layers'), $('map-layers-panel')]]) if (!p.hidden && !p.contains(e.target) && !b.contains(e.target)) { p.hidden = true; b.setAttribute('aria-expanded', 'false'); }
    }));
    if (window.ResizeObserver) { const ro = new ResizeObserver(gate(() => relayout())); ['gx-key', 'gstage', 'map-legend'].forEach(id => $(id) && ro.observe($(id))); }

    wireSwitches(); syncSwitches(); syncControls(); crumbs(); attribution(); showNames();
    // Compare places (mapcompare.js): the Maps tab's own, with the globe drawing the chosen places.
    const sr = () => stage.getBoundingClientRect();
    cmp = window.SPOTMapCompare?.create({
      state: s, stage, chart: stage, entities, groups: groupsById, year,
      root: () => null, countryLayer: () => null, path: () => null, projection: () => null,
      liveProjection() { const P = ll => { const p = api.toScreen(ll[0], ll[1]); return p ? [p.x, p.y] : null; }; P.scale = () => api.scale; return P; },
      zoomK: () => 1,
      invert(x, y) { const r = sr(), h = api.lonLatAt(r.left + x, r.top + y); return h ? [h.lon, h.lat] : null; },
      features: featuresFor, allFeatures: () => world.features, anchors: () => anchors, geometryReady: () => true,
      row: id => s.byId.get(id), fill: id => colourOf(s.byId.get(id)),
      // The globe's colour for a value of the chosen output, on its key, for the cards.
      tint: v => M.valueColour(v, s.scale, ramp),
      values: id => load(s.level, {family: 'outputs', id}),
      async municipalAnchor(country, id) { const payload = await anchorsFor(country), point = payload?.available && payload.anchors?.[id]; return Array.isArray(point) && point.every(finite) ? point : null; },
      json, status, unpin, resize: relayout, goTo,
      onCompareTab: o.onCompare || (ids => { location.href = '/?' + new URLSearchParams({places: ids.join(',')}) + '#charts'; }),
      repaintTiles() {},
      // on the Maps tab a link's comparison is the flat map's to open
      linked: () => !o.live, live,
      mark(state) { picks = state.picks.map(p => ({...p, anchor: state.anchor(p)})); outlines(); api.kick(); },
    }) || null;
    // the grid sits over the globe: the globe stops drawing under it
    // (only when that changes: any class change, even to the same classes, comes back here)
    let comparing = false;
    if (cmp) new MutationObserver(() => {
      if (!live()) return;
      const on = atlas.classList.contains('is-comparing'); if (on === comparing) return;
      comparing = on; api.pause(on ? true : o.paused?.() ?? false); if (on) unpin(); api.kick();
    }).observe(atlas, {attributes: true, attributeFilter: ['class']});
    refresh().then(() => cmp?.ready());

    // For the Save bar (save.js): the place, grouping, measures and caption as drawn, the layers on show, the globe drawn
    // again and read back at once (a WebGL canvas cannot be read later), and the place names off while a picture is made.
    const saving = {
      saved: () => ({level: s.level, country: s.country, scheme: s.scheme, caption: M.styleCaption(s, C), measures: M.styleMeasures(s, C), none: M.noneDrawn(s) ? M.noneTable(s, C, entities) : null,
        labels: s.labels, water: s.water, look: o.look?.() || null, layers: {fire: !!$('o-fire')?.checked, litter: !!$('o-litter')?.checked, street: !!s.basemap}}),
      // ratio: pixels a page pixel (Save and download's Resolution); the globe's own still() draws at least 2
      snapshot(ratio) { if (api.still) return api.still(ratio); try { api.renderer.render(api.scene, api.camera); return api.renderer.domElement.toDataURL('image/png'); } catch { return null; } },
      // the place names, circles and pies, drawn at ratio pixels a page pixel and read back
      marks(ratio) { if (!marksCv || !ratio) return null; markRatio = Math.max(1, Math.min(4, ratio)); try { frame(); return marksCv.toDataURL('image/png'); } catch { return null; } finally { markRatio = null; frame(); } },
      // the globe's disc on the page (client px): its centre and radius
      disc() { const c = api.project({x: 0, y: 0, z: 0}, 1), rc = api.renderer.domElement.getBoundingClientRect(); return {x: rc.left + c.x, y: rc.top + c.y, r: api.radius}; },
      withoutNames() { const was = s.labels; s.labels = false; frame(); return async () => { s.labels = was; frame(); }; },
      // A clip (clip.js, save.js): the globe and its names and circles (the holes '#globe-cv,#gx-marks'), drawn for each frame.
      //   f: {seconds, loop, dpr (sharper for a big clip)}. Looping, a clip ends where it started; played once, it starts and stops
      //   gently and holds still for a moment at each end.
      //   'turn': once round its poles from the way it faces now, at its zoom.
      //   'tour': to each continent in turn, pausing on each (three stops in a 5 second clip, six in longer ones).
      //   'zoom': from the whole globe in to the chosen place, a pause there, and out again (looping) or staying (played once).
      moves() {
        const v = placeView(), name = s.selected?.name || (s.country && entities.get(s.country)?.name) || s.focus?.name || '';
        return [{id: 'turn', label: 'Turn once'}, {id: 'tour', label: 'Tour the continents'}, ...(v ? [{id: 'zoom', label: name ? `Zoom to ${name}` : 'Zoom to the place'}] : [])];
      },
      film(kind, f) {
        const T = api.T, F = api.film, v0 = api.getView(), q0 = new T.Quaternion().fromArray(v0.q), q = new T.Quaternion(), qa = new T.Quaternion();
        const AX = new T.Vector3(1, 0, 0), AY = new T.Vector3(0, 1, 0);
        const sec = f.seconds || 15, hold = f.loop ? 0 : Math.min(1, sec / 8) / sec;
        const smooth = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, clamp = x => Math.max(0, Math.min(1, x));
        const once = u => f.loop ? u : smooth(clamp((u - hold) / (1 - 2 * hold)));
        // the globe facing (lon, lat), as flyTo turns it
        const facing = (lon, lat) => new T.Quaternion().setFromAxisAngle(AX, lat * Math.PI / 180).multiply(new T.Quaternion().setFromAxisAngle(AY, Math.PI / 2 - (lon + 180) * Math.PI / 180));
        let at;
        if (kind === 'tour') {
          const all = [[20, 4], [14, 48], [95, 28], [138, -24], [-60, -16], [-98, 40]], stops = (sec < 8 ? [all[0], all[2], all[4]] : all).map(([lon, lat]) => facing(lon, lat));
          const zs = Math.max(1, Math.min(1.5, v0.zoom)) * 1.25, n = stops.length;
          at = u => {
            // each stop: a pause, then the move to the next (looping back to the first), lifting away from the globe as it goes
            const x = (f.loop ? u : clamp(u * n / (n - 0.45))) * n, i = Math.min(n - 1, Math.floor(x)), r = x - i, move = clamp((r - .45) / .55);
            const a = stops[i], b = stops[(i + 1) % n], e = f.loop || i < n - 1 ? smooth(move) : 0;
            return {q: q.copy(a).slerp(b, e).toArray(), zoom: zs * (1 - .22 * Math.sin(Math.PI * e))};
          };
        } else if (kind === 'zoom') {
          const v = placeView() || {lon: 0, lat: 0, zoom: 2}, z1 = Math.max(1.2, v.zoom), qa1 = facing(v.lon, v.lat), qw = facing(v.lon, v.lat * .5);
          at = u => {
            // looping: in, a pause, out; played once: in and stay
            const e = f.loop ? (u < .12 ? 0 : u < .45 ? smooth((u - .12) / .33) : u < .78 ? 1 : 1 - smooth((u - .78) / .22)) : smooth(clamp((u - .1) / .5));
            return {q: q.copy(qw).slerp(qa1, smooth(clamp(e * 1.4))).toArray(), zoom: Math.exp(Math.log(1) + (Math.log(z1) - Math.log(1)) * e)};
          };
        } else {
          at = u => ({q: q.copy(q0).multiply(qa.setFromAxisAngle(AY, -2 * Math.PI * once(u))).toArray(), zoom: v0.zoom});
        }
        const t0 = performance.now();
        return {
          begin() { markRatio = f.dpr ? Math.max(1, Math.min(4, f.dpr)) : null; F.begin({dpr: f.dpr}); },
          frame(u, dt) { const v = at(u); F.shoot({q: v.q, zoom: v.zoom, t: t0 + u * sec * 1000, dt}); },
          loading: () => F.loading(),
          paint(g, put, i) { put(g, i); },
          end() { markRatio = null; F.end(); frame(); },
        };
      },
    };
    if (typeof window !== 'undefined' && window.SPOTGlobeExplore) window.SPOTGlobeExplore.active = saving;
    return {
      tap, frame, place, unpin, setWater,
      // ---------- the globe and the flat map as one view (mapglobe.js) ----------
      // what they hand each other (map.js sharedState): Detail and the place, Map style, the key, names, lakes, the card, Back
      shared: () => M.sharedState(s),
      take(state) { M.takeState(s, state); },
      // the globe stops answering the shared controls and drops what it was doing; its picture stops (globe-core sleep)
      sleep() {
        s.revision++; s.loading = false; setHover(null);
        for (const [b, p] of [['map-tool-search', 'map-search-panel'], ['map-tool-layers', 'map-layers-panel']]) { $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false'); }
        popup.hidden = true; popup.classList.remove('pinned', 'docked'); popup.style.maxHeight = ''; atlas.classList.remove('has-card');
        cmp?.sleep?.(); comparing = false;
      },
      // on show again: the controls show the globe's settings, and it draws the place handed over (and its card)
      wake() {
        cmp?.wake?.(); window.SPOTGlobeExplore.active = saving;
        syncSwitches(); showNames(); basemap(); syncControls(); crumbs(); attribution(); updateButtons(); legend();
        const card = s.pinned; s.pinned = null;
        return refresh().then(() => {
          if (!card || !live()) return;
          const row = card.kind === 'municipality' ? s.municipalRows?.get(card.id) : s.byId.get(card.id);
          if (card.kind === 'municipality') muni?.select?.(card.id);
          pin(row ? {...card, row, stats: row.stats} : card);
        });
      },
      // where the globe turns for the place in view (null for the whole world), as Zoom to the place frames it
      placeView,
      // Esri's street map over the globe's colours: the flat map's Street look is the globe's relief with it
      setStreet(b) { s.basemap = !!b; basemap(); syncSwitches(); },
      // whether the globe has drawn what it shows: its values and its map squares
      settled: () => !s.loading && !(api.film?.loading?.()),
      zoomed() { updateButtons(); if (inkLines() !== linesDeep) outlines(); },
      looked() { fadeMunicipal(); api.kick(); },
      get state() { return s; },
      get pinned() { return !!s.pinned; },
      busy: () => !!s.pinned || atlas.classList.contains('is-comparing'),
    };
  }

  const api = {create, viewOf, zoomFor, mapZoom, ringsOf};
  if (typeof window !== 'undefined') window.SPOTGlobeExplore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
