'use strict';
// The Maps tab's ways on the globe (Ed, 5 Dec 2026: "functionally the same as
// the flat map"). Detail (Regions, Countries, Municipalities) says what the
// colours show and never moves the globe; the place (the world, a group, a
// country or a municipality) is where you are, changed by a click, Go to,
// Search, the trail or Whole world, which fly the globe there and open the
// place's card. Output, Unit, Grouping, the key, the hover popups, the place
// cards with their facts, the map styles (coloured areas, circles, pies, the
// two-variable map), the street base map, place names and Compare places are
// the Maps tab's own: the popup, card and key markup come from map.js, Compare
// from mapcompare.js, and the controls carry the Maps tab's ids. The globe
// itself (globe-core.js) and its own layers (looks, fires, litter, lakes and
// rivers) stay with globe.js, which calls create() once the globe is up.
(function () {
  const RAD = Math.PI / 180, TAU = 2 * Math.PI;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  // A rounded box path (older Safari has no ctx.roundRect).
  function roundRect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // Land that shows no value: the Maps tab's pale grey, here under the globe's relief.
  const CLAY = '#dcdfd9';
  // The street map, as on the Maps tab (map.js): Esri Light Gray Canvas under the colours and Esri World Transportation's
  // roads (see-through) over them, no API key; Esri asks for its credit on the map.
  const BASEMAP_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/', BASEMAP_MAX_ZOOM = 16;
  const ROADS_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/';
  const BASEMAP_SOURCES = 'Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community';
  const LABEL_FONTS = {country: '600 11px Poppins, system-ui, sans-serif', capital: '600 13px Poppins, system-ui, sans-serif', city: '400 12px Poppins, system-ui, sans-serif', unit: '400 11px Poppins, system-ui, sans-serif'};
  // The places ranking highest on the map's values (the top emitters, or whatever the output is) have their names on a blue
  // tag, so they stand out from the other names (Ed, 5 Dec 2026). Blue keeps clear of the colour scale's yellows to purples
  // and reads the same on every globe look; globe.css gives the key's sample tag the same colour.
  const TOP_N = 10, TOP_FILL = '#1f5fbf';
  // Names are drawn for places up to this far (radians, about 74 degrees) from the middle of the view.
  const NAME_RIM = 1.3;
  const TOP_FONTS = {country: '600 11px Poppins, system-ui, sans-serif', unit: '600 11.5px Poppins, system-ui, sans-serif'};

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
  // The rows with the n highest values (value(row) a positive number), highest first.
  function topOf(rows, value, n = TOP_N) {
    const out = [];
    for (const row of rows || []) { const v = value(row); if (finite(v) && v > 0) out.push([v, row]); }
    return out.sort((a, b) => b[0] - a[0]).slice(0, n).map(d => d[1]);
  }
  function ringsOf(features) {
    const out = [];
    for (const f of features || []) {
      const g = f.geometry, list = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
      for (const poly of list) for (const ring of poly) out.push(ring);
    }
    return out;
  }

  function create(o) {
    const M = window.SPOTMap, C = window.SPOTCatalog, api = o.api, $ = id => document.getElementById(id);
    const atlas = $('atlas'), stage = $('gstage'), cv = $('globe-cv'), popup = $('map-popup'), marksCv = $('gx-marks');
    const entities = new Map(o.meta.entities.map(e => [e.id, e]));
    const groupsById = new Map((o.meta.groups || []).map(g => [g.id, g]));
    const year = String(o.meta.release?.model_year || 2020);
    const ramp = d3.interpolateRgbBasis(C.RAMP);
    const s = {level: 'national', scheme: 'UN Region', focus: null, country: null, output: C.DEFAULT.output, unit: C.DEFAULT.unit, style: 'choropleth', basemap: false, labels: true, water: o.water !== false,
      selected: null, pinned: null, history: [], rows: [], byId: new Map(), spec: null, scale: null, extra: {}, municipal: null, municipalRows: null, marks: [], marksMax: 0, revision: 0, loading: false, size: 1, legendOpen: true, near: new Map(), nearCount: 0};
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
        // The chosen country and up to NEAR_MAX neighbours, two or three outputs each.
        if (municipalCache.size > 39) municipalCache.delete(municipalCache.keys().next().value);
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
    const specNow = () => C.resolve(s.output, s.unit, s.level);
    async function loadExtras(revision) {
      s.extra = {};
      const O = id => ({family: 'outputs', id});
      if (s.style === 'composition') {
        const perPerson = s.spec.unit === 'per_person';
        const [d, b] = await Promise.all([load(s.level, O(perPerson ? 'plas_debris_em_per_cap' : 'plas_debris_em')), load(s.level, O(perPerson ? 'plas_burn_em_per_cap' : 'plas_burn_em'))]);
        if (revision !== s.revision) return;
        const dm = new Map(d.rows.map(r => [r.id, r.v.mean])), bm = new Map(b.rows.map(r => [r.id, r.v.mean]));
        for (const row of s.rows) row.extra = {debris: dm.get(row.id), burned: bm.get(row.id)};
      }
      if (s.style === 'bivariate') {
        const [c, p] = await Promise.all([load(s.level, O('col_cov_pct_gen_exc_lit')), load(s.level, O('plas_em_per_cap'))]);
        if (revision !== s.revision) return;
        const cm = new Map(c.rows.map(r => [r.id, r.v.mean])), pm = new Map(p.rows.map(r => [r.id, r.v.mean]));
        for (const row of s.rows) row.extra = {coverage: cm.get(row.id), perPerson: pm.get(row.id)};
        s.extra.xBounds = M.thirds(s.rows.map(r => r.extra.coverage)); s.extra.yBounds = M.thirds(s.rows.map(r => r.extra.perPerson));
      }
    }
    // A country's extra outputs for the style (pies, the two-variable map) on
    // its rows, and its circles; returns {anchors, marks}.
    async function attachExtras(country, spec, rows) {
      const jobs = {};
      if (s.style === 'composition') { const pp = spec.unit === 'per_person'; jobs.debris = municipalValues(country, pp ? 'plas_debris_em_per_cap' : 'plas_debris_em'); jobs.burned = municipalValues(country, pp ? 'plas_burn_em_per_cap' : 'plas_burn_em'); }
      if (s.style === 'bivariate') { jobs.coverage = municipalValues(country, 'col_cov_pct_gen_exc_lit'); jobs.perPerson = municipalValues(country, 'plas_em_per_cap'); }
      jobs.anchors = anchorsFor(country);
      const x = Object.fromEntries(await Promise.all(Object.entries(jobs).map(async ([k, job]) => [k, await job])));
      const means = payload => new Map((payload?.rows || []).map(r => [r.id, Object.values(r.values || {})[0]?.mean]));
      if (x.debris && x.burned) { const dm = means(x.debris), bm = means(x.burned); for (const row of rows) row.extra = {debris: dm.get(row.id), burned: bm.get(row.id)}; }
      if (x.coverage && x.perPerson) { const cm = means(x.coverage), pm = means(x.perPerson); for (const row of rows) row.extra = {coverage: cm.get(row.id), perPerson: pm.get(row.id)}; }
      const anchors = x.anchors?.available ? x.anchors.anchors : null, marks = [];
      if (anchors) for (const row of rows) { const p = anchors[row.id]; if (Array.isArray(p) && p.every(finite)) marks.push({id: row.id, row, value: row.stats?.mean, lon: p[0], lat: p[1], country}); }
      marks.sort((a, b) => (finite(b.value) ? b.value : -1) - (finite(a.value) ? a.value : -1));
      return {anchors, marks};
    }
    async function municipalExtras(country, spec, rows) {
      const {anchors, marks} = await attachExtras(country, spec, rows);
      s.extra = {};
      if (s.style === 'bivariate') { s.extra.xBounds = M.thirds(rows.map(r => r.extra?.coverage)); s.extra.yBounds = M.thirds(rows.map(r => r.extra?.perPerson)); }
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
      if (s.style === 'bivariate') {
        const x = M.classIndex(row.extra?.coverage, s.extra.xBounds || [null, null]), y = M.classIndex(row.extra?.perPerson, s.extra.yBounds || [null, null]);
        return x == null || y == null ? null : M.BIVARIATE[y][x];
      }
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
      if (symbolStyle()) return null;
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
    function muniColour(id) { return unitColour(s.municipalRows?.get(id)); }
    function unitColour(row) {
      if (!row) return null;
      if (s.style === 'bivariate') { const x = M.classIndex(row.extra?.coverage, s.extra.xBounds || [null, null]), y = M.classIndex(row.extra?.perPerson, s.extra.yBounds || [null, null]); return x == null || y == null ? M.MUNICIPAL_MISSING : M.BIVARIATE[y][x]; }
      if (symbolStyle()) return finite(row.stats.mean) ? M.MUNICIPAL_BASE : M.MUNICIPAL_MISSING;
      return M.valueColour(row.stats.mean, s.scale, ramp) || M.MUNICIPAL_MISSING;
    }
    function municipalLayer() {
      const want = s.level === 'municipal' && s.country ? s.country : null;
      if (muni && muni.country !== want) { muni.remove(); muni = null; }
      if (!want || !window.SPOTGlobeMunicipal) return;
      if (!muni) {
        muni = window.SPOTGlobeMunicipal.layer(api, {country: want, colour: muniColour, minZoom: 0, visible: true, onError: () => status('Some municipal areas could not be loaded. They will retry.', true)});
        muni.ready.then(c => { if (c !== muni) return; if (s.selected?.kind === 'municipality') muni.select(s.selected.id); else if (!c) status('Municipal map shapes are unavailable for ' + (entities.get(want)?.name || want) + '. Use Search to look up a municipality’s values.'); });
      } else muni.recolour(muniColour);
      recolourNear();
    }

    // ---------- neighbouring countries at Municipalities (the Maps tab's rule) ----------
    // The countries around the chosen one show their municipalities too, on the
    // chosen country's scale (Ed, 5 Dec 2026): the nearest NEAR_MAX countries
    // with land facing you, once the view has held for a moment. s.near:
    // country -> {key, rows, marks, layer}; an entry whose key is not the
    // current output, unit and style is hidden until it is reloaded.
    const NEAR_MAX = 6, noMunicipal = new Set();
    let nearLast = '', nearRun = 0;
    const nearKey = () => s.output + '|' + s.unit + '|' + s.style;
    const nearShown = id => s.level === 'municipal' && Boolean(s.country) && id !== s.country && s.near.get(id)?.key === nearKey() && Boolean(s.near.get(id)?.rows);
    function dropNear(id) { s.near.get(id)?.layer?.remove(); s.near.delete(id); }
    function clearNear() { nearRun++; nearLast = ''; for (const id of [...s.near.keys()]) dropNear(id); s.nearCount = 0; }
    // Repaints a neighbour's squares only when its values or the chosen country's scale change.
    function recolourNear() {
      for (const [id, n] of s.near) {
        if (id === s.country) { dropNear(id); continue; }
        const shown = nearShown(id), painted = s.revision + '|' + n.key;
        if (shown && n.painted !== painted) { n.painted = painted; n.layer?.recolour(unit => unitColour(n.rows.get(unit))); }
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
    // The countries under a 7 x 7 grid over the globe's canvas, nearest the middle first.
    function countriesFacing() {
      const rc = cv.getBoundingClientRect(), found = new Map();
      for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) {
        const x = rc.left + rc.width * (i + .5) / 7, y = rc.top + rc.height * (j + .5) / 7, ll = api.lonLatAt(x, y); if (!ll) continue;
        const id = countryAt(ll.lon, ll.lat, api.countryAt?.(x, y)?.id); if (!id) continue;
        const d = Math.hypot(x - rc.left - rc.width / 2, y - rc.top - rc.height / 2);
        if (!found.has(id) || d < found.get(id)) found.set(id, d);
      }
      return [...found].sort((a, b) => a[1] - b[1]).map(([id]) => id);
    }
    // Checked every second while at Municipalities; acts once the countries in
    // view are the same twice running, so a spin does not load what it passes.
    function tickNear(now) {
      if (s.level !== 'municipal' || !s.country || s.loading || !s.spec || !window.SPOTGlobeMunicipal || document.hidden || !C.outputAvailable(s.output, 'municipal')) { if (s.near.size && (s.level !== 'municipal' || !s.country)) clearNear(); return; }
      const want = countriesFacing().filter(id => id !== s.country && entities.has(id) && !noMunicipal.has(id)).slice(0, NEAR_MAX);
      const key = want.join() + '|' + s.country + '|' + nearKey();
      if (key !== nearLast && !now) { nearLast = key; return; }
      nearLast = key;
      const run = nearRun;
      for (const id of [...s.near.keys()]) if (!want.includes(id)) dropNear(id);
      for (const id of want) {
        let n = s.near.get(id);
        if (!n) {
          const layer = window.SPOTGlobeMunicipal.layer(api, {country: id, colour: () => null, minZoom: 0, visible: false});
          n = {key: null, rows: null, marks: [], layer, visible: false, painted: ''}; s.near.set(id, n);
          layer.ready.then(c => { if (!c && s.near.get(id)?.layer === layer) { noMunicipal.add(id); dropNear(id); } });
        }
        if (n.key !== nearKey() && !n.loading) { n.loading = true; loadNear(id, s.spec, run).catch(() => {}).finally(() => { n.loading = false; }); }
      }
      recolourNear();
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
    function bordersFor(ids) {
      if (!fineFeatures) return null;
      landBorders ||= M.landBorders(fineFeatures);
      const key = [...new Set(ids)].sort().join();
      if (!borderSets.has(key)) {
        if (borderSets.size > 20) borderSets.delete(borderSets.keys().next().value);
        const on = new Set(ids);
        borderSets.set(key, landBorders.filter(b => b.ids.some(id => on.has(id))).map(b => b.line));
      }
      const lines = borderSets.get(key);
      return lines.length ? lines : null;
    }
    function outlines() {
      const sel = s.selected, selIds = sel?.kind === 'group' ? idsOf('group', sel.id) : sel?.kind === 'country' ? [sel.id] : null;
      api.outline('selected', selIds && !(s.level === 'municipal' && sel.kind === 'country') ? ringsFor('sel:' + sel.id + ':' + s.level, selIds) : null, {color: INK, width: 2.2, order: 2});
      api.outline('active', s.level === 'municipal' && s.country ? ringsFor(s.country, [s.country]) : null, {color: INK, width: 1.4, order: 1});
      api.outline('borders', s.level === 'municipal' && s.country ? bordersFor([s.country, ...[...s.near.keys()].filter(nearShown)]) : null, {color: [0.15, 0.19, 0.24, 0.8], width: 1.3, order: 0});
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
    // The free part of the stage for the globe: right of the panel (and a docked card), below the heading, above the key.
    function box() {
      const sr = stage.getBoundingClientRect(), W = sr.width, H = sr.height;
      if (!wide()) return {left: 0, top: 0, right: W, bottom: H, W, H};
      const r = el => el && !el.hidden && el.offsetParent ? el.getBoundingClientRect() : null;
      const panel = r($('panel')), head = r($('gx-head')), key = r($('gx-key')), tools = r(stage.querySelector('.map-tools')), card = s.pinned?.docked ? r(popup) : null;
      // what faces you takes up to two lines above the key; the globe keeps clear of both, at one size as it turns
      const facing = $('facing'), said = facing && !facing.hidden && getComputedStyle(facing).display !== 'none';
      let left = panel ? panel.right - sr.left + 12 : 16, right = tools ? tools.left - sr.left - 10 : W - 16, top = head ? head.bottom - sr.top + 6 : 12, bottom = key ? key.top - sr.top - 8 : H - 12;
      if (said && key) bottom -= 48;
      if (card && card.width < W * .45) left = Math.max(left, card.right - sr.left + 10);
      if (bottom - top < 240) bottom = H - 12;
      return {left, top, right: Math.max(left + 200, right), bottom, W, H};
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
    // The heading's and the key's heights, for the docked card and the line about what faces you (globe.css).
    function relayout() {
      const ar = atlas.getBoundingClientRect(), head = $('gx-head'), key = $('gx-key');
      if (wide()) {
        atlas.style.setProperty('--dock-top', Math.round((head && head.offsetParent ? head.getBoundingClientRect().bottom - ar.top : 6) + 10) + 'px');
        atlas.style.setProperty('--key-h', Math.round(key && key.offsetParent ? key.offsetHeight : 0) + 'px');
      }
      api.relayout();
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
    function frame() {
      if (!marksCv) return;
      const W = stage.clientWidth, H = stage.clientHeight, ratio = Math.min(2, window.devicePixelRatio || 1), cw = Math.round(W * ratio), ch = Math.round(H * ratio);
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
    function wedge(g, x, y, r, debris, burned) {
      const w = M.pieWedges(debris, burned);
      g.beginPath(); g.arc(x, y, r, 0, TAU);
      if (!w) { g.fillStyle = missingFill(); g.fill(); return; }
      if (w.length === 1) { g.fillStyle = w[0].colour; g.fill(); return; }
      g.fillStyle = M.BURNED; g.fill();
      g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, w[0].start, w[0].end); g.closePath(); g.fillStyle = w[0].colour; g.fill();
      g.beginPath(); g.arc(x, y, r, 0, TAU);
    }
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
          if (pies) wedge(g, p.x, p.y, r, m.row.extra?.debris, m.row.extra?.burned);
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
      list.sort((a, b2) => (b2.row.stats.mean || 0) - (a.row.stats.mean || 0));
      for (const d of list) {
        const p = at(d.location[0], d.location[1]); if (!p) continue;
        const v = d.row.stats.mean, r = M.symbolRadius(v, max, s.size, width);
        if (!finite(v)) { g.strokeStyle = '#7d837b'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.x - 3, p.y - 3); g.lineTo(p.x + 3, p.y + 3); g.moveTo(p.x - 3, p.y + 3); g.lineTo(p.x + 3, p.y - 3); g.stroke(); continue; }
        if (r <= 0) { g.beginPath(); g.arc(p.x, p.y, 2.5, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#7d837b'; g.lineWidth = 1; g.stroke(); continue; }
        drawnMarks.push({x: p.x, y: p.y, r, id: d.id, row: d.row, kind: s.level === 'regional' ? 'group' : 'country'});
        if (pies) wedge(g, p.x, p.y, r, d.row.extra?.debris, d.row.extra?.burned);
        else { g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fillStyle = fill; g.fill(); }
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
    // The places whose names go on a blue tag: the TOP_N highest countries (in the group in focus, if any) at Countries, or
    // municipalities of the chosen country at Municipalities, on the map's values (plastic emissions per person on the
    // two-variable map). None at Regions, which have no names on the map.
    let topMemo = {key: null};
    function topPlaces() {
      const key = [s.revision, s.loading, s.level, s.style, s.focus?.id, s.country].join('|');
      if (topMemo.key === key) return topMemo;
      const value = row => s.style === 'bivariate' ? row.extra?.perPerson : row.stats?.mean;
      const rows = s.loading ? [] : s.level === 'national' ? s.rows.filter(r => entities.has(r.id) && (!s.focus || s.focus.members.includes(r.id)))
        : s.level === 'municipal' && s.municipalRows ? s.municipalRows.values() : [];
      const ranked = topOf(rows, value);
      const where = s.level === 'municipal' ? s.municipal?.country?.name || entities.get(s.country)?.name : s.focus?.name;
      topMemo = {key, kind: s.level === 'municipal' ? 'municipalities' : 'countries', ids: ranked.map(r => r.id), where,
        what: s.style === 'bivariate' ? 'plastic emissions per person' : null};
      return topMemo;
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
    function showNames() { atlas.classList.toggle('has-names', s.labels); const t = $('map-labels-toggle'); if (t) t.checked = s.labels; legend(); api.kick(); }
    // Place names, as the Maps tab draws them (map.js drawLabels): capitals, then country names, then towns, then the municipal
    // units, each only where it does not overlap a name already drawn, and only on the side of the globe facing you.
    function names(g, W, H) {
      if (!places) { loadPlaces(); return; }
      const sr = stage.getBoundingClientRect(), mid = laid && api.lonLatAt(sr.left + laid.cx, sr.top + laid.cy);
      // a name whose place is near the globe's rim would hang off it into space: those wait until the globe turns them in
      const here = mid ? [mid.lon, mid.lat] : null, at = (lon, lat) => here && d3.geoDistance(here, [lon, lat]) > NAME_RIM ? null : api.toScreen(lon, lat);
      // the Maps tab's level for the same size on screen: its Web Mercator draws places 1/cos(latitude) larger
      const z = mapZoom(api.scale * Math.cos((mid ? mid.lat : 0) * Math.PI / 180)), boxes2 = [], named = new Map(), pad = 2, dark = o.look && /satellite|night/.test(o.look());
      const keepOut = [$('gx-head'), $('gx-key'), $('facing'), stage.querySelector('.map-tools'), atlas.querySelector('.gtool'), s.pinned ? popup : null, $('panel')].map(el => el && !el.hidden && el.offsetParent ? el.getBoundingClientRect() : null).filter(Boolean);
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
        const twin = tagNames.get(item.name.toLowerCase()); if (twin && Math.hypot(twin[0] - p.x, twin[1] - p.y) < 160) return;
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
      // a name on a blue tag, centred on (x, y), where it fits
      const tag = (text, x, y, kind) => {
        g.font = TOP_FONTS[kind]; if (kind === 'country' && 'letterSpacing' in g) g.letterSpacing = '1px';
        const w = textWidth(g, 'top-' + kind, text), b = {x0: x - w / 2 - 7, x1: x + w / 2 + 7, y0: y - 9.5, y1: y + 9.5};
        const ok = free(b);
        if (ok) {
          boxes2.push(b);
          g.beginPath(); roundRect(g, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 9.5);
          g.fillStyle = TOP_FILL; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,.92)'; g.stroke();
          g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(text, x, y + .5);
        }
        if ('letterSpacing' in g) g.letterSpacing = '0px';
        return ok;
      };
      // the highest places first, so their names always find room: countries at their Natural Earth label point (else the
      // middle of their main land), whatever the zoom; municipalities at their middle
      const top = topPlaces(), tagged = new Set(top.ids), seen = new Set(), tagNames = new Map(), spot = new Map();
      for (const item of places.countries) { const id = countryIdOf(item); if (id && !spot.has(id)) spot.set(id, item); }
      const tagsCountries = s.level === 'national' && top.ids.length > 0;
      if (tagsCountries) {
        for (const id of top.ids) {
          const item = spot.get(id), a = item ? null : anchors.find(x => x.id === id);
          const lon = item ? item.lon : a?.location[0], lat = item ? item.lat : a?.location[1], name = item ? item.name : entities.get(id)?.name;
          if (!name || !finite(lon)) continue;
          const p = at(lon, lat); if (!p) continue;
          if (tag(name.toUpperCase(), p.x, p.y, 'country')) seen.add(id);
        }
      }
      if (top.ids.length && s.level === 'municipal') {
        for (const id of top.ids) {
          const row = s.municipalRows?.get(id), pt = s.anchorsOf?.[id];
          if (!row?.name || /^n\.a\./i.test(row.name) || !Array.isArray(pt) || !pt.every(finite)) continue;
          const p = at(pt[0], pt[1]); if (!p) continue;
          if (tag(row.name, p.x, p.y, 'unit')) { seen.add(id); tagNames.set(row.name.toLowerCase(), [p.x, p.y]); }
        }
      }
      const shown = item => item.low <= z + 1;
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
        const id = countryIdOf(item); if (tagsCountries && tagged.has(id)) continue;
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
          for (const [x, y] of near) if (tagsCountries && tagged.has(id) ? tag(text, x, y, 'country') : countryName(text, x, y)) { seen.add(id); break; }
        }
      }
      for (const item of places.places) { if (!shown(item)) break; if (item.extra !== 1) placeLabel(item); }
      if (s.level === 'municipal' && s.country && s.municipalRows) {
        if (unitLabels?.rows !== s.municipalRows && s.anchorsOf) {
          const items = [];
          for (const row of s.municipalRows.values()) { const pt = s.anchorsOf[row.id]; if (row.name && !/^n\.a\./i.test(row.name) && Array.isArray(pt) && pt.every(finite)) items.push({id: row.id, name: row.name, lon: pt[0], lat: pt[1], population: finite(row.population) ? row.population : 0}); }
          unitLabels = {rows: s.municipalRows, items: items.sort((a, b) => b.population - a.population)};
        }
        g.font = LABEL_FONTS.unit;
        for (const item of unitLabels?.items || []) {
          if (tagged.has(item.id)) continue;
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
      atlas.classList.toggle('has-basemap', s.basemap);
      attribution();
    }
    // The credit line under the key names the sources of what the globe shows now:
    // Esri's street base map when on ("Powered by Esri" and its sources, always
    // visible), NASA for the look's whole-earth images, then the map data: Natural
    // Earth for boundaries, names, lakes and rivers, and GADM for municipal areas.
    const LOOK_CREDITS = {relief: ['Relief and sea floor: ', 'NASA Visible Earth', ' (GEBCO data)'], satellite: ['Satellite: ', 'NASA Blue Marble', ''], night: ['Night lights: ', 'NASA Earth at Night', '']};
    function attribution() {
      const el = $('map-attribution-line'); if (!el) return;
      el.replaceChildren();
      const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text; return a; };
      if (s.basemap) el.append('Powered by ', link('https://www.esri.com', 'Esri'), ' · Sources: ' + BASEMAP_SOURCES + ' · ');
      const look = LOOK_CREDITS[o.look ? o.look() : ''];
      if (look) el.append(look[0], link('https://visibleearth.nasa.gov', look[1]), look[2] + ' · ');
      el.append('Map data: ', link('https://www.naturalearthdata.com', 'Natural Earth'));
      if (s.level === 'municipal' && s.country) el.append(', ', link('https://gadm.org', 'GADM'));
    }

    // ---------- the key ----------
    function legend() {
      const el = $('map-legend'); if (!el) return;
      const parts = M.legendParts(s, C, ramp, {globe: true});
      if (!parts) { el.innerHTML = ''; return; }
      const open = s.legendOpen !== false;
      el.classList.toggle('is-folded', !open);
      el.innerHTML = '<div class="legend-head"><strong class="legend-name">' + parts.title + '</strong>' +
        '<button type="button" class="legend-toggle" aria-expanded="' + open + '" aria-controls="map-legend-body" aria-label="' + (open ? 'Hide' : 'Show') + ' the key" title="' + (open ? 'Hide' : 'Show') + ' the key">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></div>' +
        '<div class="legend-body" id="map-legend-body"' + (open ? '' : ' hidden') + '>' + (parts.sub ? '<p class="legend-sub">' + parts.sub + '</p>' : '') + parts.body + '</div>';
      const top = s.labels && !s.loading ? topPlaces() : null, body = el.querySelector('.legend-body');
      if (top?.ids.length && body) {
        let keys = body.querySelector('.legend-keys');
        if (!keys) { keys = document.createElement('div'); keys.className = 'legend-keys'; body.querySelector('.legend-note') ? body.insertBefore(keys, body.querySelector('.legend-note')) : body.append(keys); }
        const item = document.createElement('span'); item.className = 'legend-top';
        item.innerHTML = '<b class="legend-top-tag">Name</b>' + esc('The ' + top.ids.length + ' highest ' + top.kind + (top.where ? ' in ' + top.where : '') + (top.what ? ' for ' + top.what : ''));
        keys.append(item);
      }
    }

    // ---------- popups and place cards (map.js popupMarkup) ----------
    const popupCtx = () => ({s, C, cmp, entities, groupsById});
    const placeDetails = M.placeLoader(json);
    function placePopup(x, y) {
      const w = popup.offsetWidth, h = popup.offsetHeight, ar = atlas.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      const ox = sr.left - ar.left, oy = sr.top - ar.top;
      popup.style.left = Math.max(8, Math.min(ox + x + 16, ar.width - w - 8)) + 'px';
      popup.style.top = Math.max(8, Math.min(oy + y + 14, ar.height - h - 8)) + 'px';
    }
    function showPopup(target) {
      popup.innerHTML = M.popupMarkup(target, false, popupCtx()); popup.hidden = false; popup.classList.remove('pinned', 'docked'); placePopup(target.x, target.y);
    }
    function hidePopup() { if (!s.pinned) popup.hidden = true; }
    function goProfile(id) { location.href = '/?' + new URLSearchParams({entity: id}) + '#country'; }
    function pin(target) {
      s.pinned = {...target, docked: true};
      popup.innerHTML = M.popupMarkup(target, true, popupCtx()); popup.hidden = false; popup.classList.add('pinned', 'docked');
      popup.style.left = popup.style.top = '';
      popup.querySelector('.popup-close')?.addEventListener('click', () => { unpin(); });
      popup.querySelectorAll('.popup-profile').forEach(b => b.addEventListener('click', () => goProfile(b.dataset.profile)));
      $('map-live').textContent = target.name + ': ' + (target.row ? M.popupWithUnit(target.stats?.mean, s.spec, C) : 'no released value') + ', ' + year + '.';
      const label = M.stepFor(target.kind, s.level, C.outputAvailable(s.output, 'municipal'));
      if (label) {
        let actions = popup.querySelector('.popup-actions');
        if (!actions) { actions = document.createElement('div'); actions.className = 'popup-actions'; popup.append(actions); }
        const b = document.createElement('button'); b.type = 'button'; b.className = 'popup-step'; b.textContent = label; b.addEventListener('click', stepDown); actions.prepend(b);
      }
      const plastic = C.output(s.output).plastic && target.row;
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
      s.pinned = null; popup.hidden = true; popup.classList.remove('pinned', 'docked'); if (atlas.classList.contains('has-card')) atlas.classList.remove('has-card');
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
        if (!row && s.municipalRows) {
          const th = api.pickTiles(cx, cy), hit = th?.hit;
          if (hit?.country === s.country) { row = s.municipalRows.get(hit.id) || null; position = hit.unit; }
          else if (hit && nearShown(hit.country)) { row = s.near.get(hit.country).rows.get(hit.id) || null; position = hit.unit; country = hit.country; }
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
    let moveAt = 0, moveTimer = 0, lastMove = null;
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
      if (target.kind === 'none') { hidePopup(); return; }
      showPopup(target);
    }
    cv.addEventListener('pointermove', hover);
    cv.addEventListener('pointerleave', () => { if (!s.pinned) hidePopup(); setHover(null); cv.style.cursor = ''; });
    cv.addEventListener('pointerdown', () => { if (!s.pinned) hidePopup(); });
    // A tap or click (from globe-core's on.tap): the Maps tab's click.
    function tap(ev) {
      if (s.loading) return true;
      const target = targetAt(ev.clientX, ev.clientY);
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
    function snapshot() { return {level: s.level, scheme: s.scheme, focus: s.focus, country: s.country, selected: s.selected, view: api.getView()}; }
    function push() { s.history.push(snapshot()); if (s.history.length > 20) s.history.shift(); updateButtons(); }
    function restore(state) {
      Object.assign(s, {level: state.level, scheme: state.scheme, focus: state.focus, country: state.country, selected: state.selected});
      unpin(); syncControls(); refresh().then(() => api.setView(state.view));
    }
    function back() { const previous = s.history.pop(); if (previous) restore(previous); updateButtons(); }
    function goToGroup(id, how) {
      const group = groupsById.get(id); if (!group) return;
      push(); unpin();
      if (!(s.scheme === C.INTERMEDIATE && fillsIntermediate(group))) s.scheme = group.scheme;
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
      if (!C.outputAvailable(s.output, 'municipal')) { s.output = C.DEFAULT.output; s.unit = C.DEFAULT.unit; }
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
      Object.assign(s, {level: 'national', scheme: 'UN Region', output: C.DEFAULT.output, unit: C.DEFAULT.unit, style: 'choropleth', basemap: false, labels: true});
      setPlace(null); basemap(); syncSwitches(); showNames();
      syncControls(); refresh().then(() => api.resetTurning());
    }
    function fit() { const v = placeView(); if (v) flyView(v); else api.resetTurning(); }
    // Opens a level for a comparison from a link (mapcompare.js), with the whole place in view.
    function goTo(level, scheme, country) {
      push(); unpin();
      s.level = level; if (scheme) s.scheme = scheme;
      setPlace(level === 'municipal' && entities.has(country) ? {kind: 'country', id: country, name: entities.get(country).name} : null);
      syncControls();
      return refresh().then(() => { const v = placeView(); if (v) flyView(v); });
    }
    function crumbs() {
      const nav = $('map-breadcrumb'); if (!nav) return;
      const p = s.selected, country = s.country, items = [{label: 'World', go: goWorld}];
      const group = p?.kind === 'group' ? (s.focus ? groupsById.get(p.id) : null) : country ? groupOf(country) : null;
      if (group) items.push({label: C.groupName(group), go: () => goToGroup(group.id, 'trail')});
      if (country) items.push({label: entities.get(country)?.name || country, go: () => goToCountry(country, 'trail')});
      if (p?.kind === 'municipality') items.push({label: p.name});
      nav.replaceChildren(...items.flatMap((item, i) => {
        const el = document.createElement(item.go && i < items.length - 1 ? 'button' : 'span');
        el.textContent = item.label; if (el.tagName === 'BUTTON') { el.type = 'button'; el.addEventListener('click', item.go); } else el.setAttribute('aria-current', 'location');
        return i ? [Object.assign(document.createElement('span'), {className: 'crumb-sep', textContent: '›'}), el] : [el];
      }));
    }
    function askForCountry() {
      const el = $('map-prompt'), ask = s.level === 'municipal' && !s.country; if (!el) return;
      const text = s.focus ? 'Click a country in ' + s.focus.name + ' to see its municipalities' : 'Click a country to see its municipalities';
      if (ask && el.textContent !== text) $('map-live').textContent = text + '.';
      el.hidden = !ask; el.textContent = ask ? text : '';
    }

    // ---------- refresh ----------
    function status(message, error) { const el = $('map-status'); if (el) { el.textContent = message || ''; el.classList.toggle('error', Boolean(error)); } }
    async function refresh() {
      const revision = ++s.revision;
      if (!C.outputAvailable(s.output, s.level) && s.level === 'municipal') { s.output = C.DEFAULT.output; s.unit = C.DEFAULT.unit; status('That output is released for countries and regions only, so the globe shows plastic emissions.'); }
      const spec = specNow(); s.spec = spec; populateUnits();
      if (!spec) return;
      s.loading = true; status('Loading…');
      try {
        const metric = C.source(spec);
        if (s.level === 'municipal') {
          s.rows = []; s.byId = new Map(); s.memberOf = null;
          if (!s.country) { s.municipal = null; s.municipalRows = null; s.marks = []; s.scale = null; clearNear(); status(''); }
          else {
            const payload = await municipalValues(s.country, metric.id);
            if (revision !== s.revision) return;
            const rows = payload.rows.map(row => ({...row, stats: C.statistics(C.municipalStats(row.values[metric.id]), spec, row.population)}));
            await municipalExtras(s.country, spec, rows);
            if (revision !== s.revision) return;
            s.municipal = payload; s.municipalRows = new Map(rows.map(r => [r.id, r]));
            s.scale = M.scaleFor(rows.map(r => r.stats.mean), spec.kind);
            s.fitZoom = viewFor([s.country])?.zoom || 3;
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
        titles(); legend(); attribution(); repaint(); municipalLayer(); crumbs(); outlines(); updateButtons(); relayout();
        cmp?.refreshed();
        api.kick();
        if (s.level === 'municipal' && s.country) tickNear(true);
      } catch (error) {
        if (revision !== s.revision) return;
        s.loading = false; status(error.message, true);
      }
    }
    function titles() {
      const spec = s.spec, out = C.output(s.output), bivariate = s.style === 'bivariate';
      $('map-chart-title').textContent = bivariate ? 'Collection coverage and plastic emissions per person' : out.label;
      $('map-edition').textContent = (spec && !bivariate ? (spec.kind === 'pct' ? spec.label : spec.suffix) + (spec.calculated ? ' (calculated)' : '') + ' · ' : '') + year;
    }

    // ---------- controls ----------
    function populateOutputs() {
      const select = $('map-output'); select.replaceChildren();
      for (const group of C.GROUPS) {
        const og = document.createElement('optgroup'); og.label = group.label;
        for (const output of group.outputs) { const op = new Option(output.label, output.id); op.disabled = !C.outputAvailable(output.id, s.level); if (op.disabled) op.textContent += ' (countries and regions only)'; og.append(op); }
        select.append(og);
      }
      select.value = s.output;
    }
    function populateUnits() {
      const select = $('map-unit'); select.replaceChildren();
      const units = C.unitsFor(s.output, s.level), chosen = C.resolve(s.output, s.unit, s.level);
      for (const spec of units) { const op = new Option(spec.missing ? spec.label + ' (not in the release)' : !spec.available ? spec.label + ' (countries and regions only)' : C.unitLabel(spec), spec.unit); op.disabled = !spec.available; select.append(op); }
      if (chosen) select.value = chosen.unit;
      select.disabled = s.style === 'bivariate';
      $('map-output').disabled = select.disabled;
    }
    function populatePlaces() {
      const select = $('map-place'); select.replaceChildren(new Option('Whole world', ''));
      [...entities.values()].sort((a, b) => a.name.localeCompare(b.name, 'en')).forEach(e => select.append(new Option(e.name, e.id)));
    }
    function syncControls() {
      const detail = $('map-resolution');
      detail.dataset.value = s.level;
      detail.querySelectorAll('button[data-level]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.level === s.level)));
      $('map-grouping').value = s.scheme;
      $('map-grouping-control').hidden = s.level !== 'regional';
      $('map-place').value = s.country || '';
      populateOutputs(); populateUnits();
      const profile = $('map-profile-link'), pid = s.selected?.kind === 'group' ? s.selected.id : s.country;
      profile.hidden = !pid;
      if (pid) { profile.textContent = (groupsById.has(pid) ? 'Region profile: ' : 'Country profile: ') + (entities.get(pid)?.name || C.groupName(groupsById.get(pid)) || pid); profile.dataset.profile = pid; }
      layersPanel(); askForCountry();
    }
    function updateButtons() {
      $('map-back').disabled = !s.history.length;
      $('map-zoom-in').disabled = api.zoom >= 49.5;
      $('map-zoom-out').disabled = api.zoom <= .71;
    }
    function layersPanel() {
      const panel = $('map-layers-panel'); if (!panel) return;
      const spec = specNow(), plastic = s.output === 'plas_em';
      const allowed = {choropleth: true, symbols: spec && spec.kind !== 'pct', composition: plastic && spec && spec.kind !== 'pct', bivariate: true};
      if (!allowed[s.style]) s.style = 'choropleth';
      panel.innerHTML = '<fieldset><legend>Map style</legend>' + Object.entries(M.STYLES).map(([key, label]) =>
        `<label class="${allowed[key] ? '' : 'is-disabled'}"><input type="radio" name="map-style" value="${key}" ${s.style === key ? 'checked' : ''} ${allowed[key] ? '' : 'disabled'}> ${esc(label)}</label>`).join('') +
        (!plastic ? '<p class="layers-note">Pies split plastic emissions into released as debris and open burned, so they apply to plastic emissions only.</p>' : '') +
        '<p class="layers-note">With circles and pies, the land keeps the globe’s look (Globe look in the panel).</p></fieldset>' +
        (symbolStyle() ? `<label class="layers-size">Circle size <input type="range" id="map-symbol-size" min=".5" max="2" step=".1" value="${s.size}"></label>` : '');
      panel.querySelectorAll('input[name="map-style"]').forEach(input => input.addEventListener('change', () => { s.style = input.value; syncControls(); refresh(); }));
      panel.querySelector('#map-symbol-size')?.addEventListener('input', e => { s.size = Number(e.target.value); api.kick(); });
    }
    function setWater(b) { s.water = !!b; }
    // Place names and the street map are switches in the side panel, beside lakes and rivers (as the Maps tab has
    // them in its pane); the Layers panel keeps only how the values are drawn.
    function wireSwitches() {
      $('map-labels-toggle')?.addEventListener('change', e => { s.labels = e.target.checked; showNames(); });
      $('map-basemap-toggle')?.addEventListener('change', e => { s.basemap = e.target.checked; basemap(); });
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
      if (open && panel.id === 'map-search-panel') $('map-search-input').focus();
    }

    // ---------- search ----------
    let searchTimer = null, searchController = null;
    function localMatches(q) {
      const needle = q.toLowerCase(), out = [];
      for (const e of entities.values()) if (e.name.toLowerCase().includes(needle) || e.id.toLowerCase() === needle) out.push({kind: 'country', id: e.id, name: e.name});
      for (const g of groupsById.values()) { const name = C.groupName(g); if (g.name !== 'NA' && name.toLowerCase().includes(needle)) out.push({kind: 'group', id: g.id, name, scheme: g.scheme}); }
      return out.sort((a, b) => (a.name.toLowerCase().startsWith(needle) ? 0 : 1) - (b.name.toLowerCase().startsWith(needle) ? 0 : 1) || a.name.localeCompare(b.name)).slice(0, 10);
    }
    function renderResults(list, q) {
      const el = $('map-search-results');
      if (!list.length) { el.innerHTML = q.length >= 2 ? '<li class="search-empty">No matches</li>' : ''; return; }
      el.innerHTML = list.map((r, i) => `<li><button type="button" data-i="${i}"><strong>${esc(r.name)}</strong><span>${esc(r.kind === 'municipality' ? (r.area ? r.area + ', ' : '') + r.country_name : r.kind === 'group' ? r.scheme : 'Country / territory')}</span></button></li>`).join('');
      el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        const r = list[Number(b.dataset.i)];
        $('map-search-panel').hidden = true; $('map-tool-search').setAttribute('aria-expanded', 'false');
        if (cmp?.search(r)) return;
        if (r.kind === 'country') goToCountry(r.id, 'menu'); else if (r.kind === 'group') goToGroup(r.id, 'menu'); else chooseMunicipality(r);
      }));
    }
    function search(q) {
      clearTimeout(searchTimer); searchController?.abort();
      const local = q.length >= 2 ? localMatches(q) : [];
      renderResults(local, q);
      if (q.length < 2) return;
      searchTimer = setTimeout(async () => {
        searchController = new AbortController();
        try { const result = await json('/api/search?' + new URLSearchParams({q}), searchController.signal); renderResults(local.concat(result.results.filter(r => r.kind === 'municipality')).slice(0, 24), q); }
        catch (error) { /* aborted or offline: the local matches stay */ }
      }, 220);
    }

    // ---------- wiring ----------
    $('map-resolution').querySelectorAll('button[data-level]').forEach(b => b.addEventListener('click', () => setLevel(b.dataset.level)));
    $('map-grouping').addEventListener('change', () => { push(); s.scheme = $('map-grouping').value; if (s.selected?.kind === 'group') setPlace(null); unpin(); syncControls(); refresh(); });
    $('map-place').addEventListener('change', () => { const id = $('map-place').value; if (id) goToCountry(id, 'menu'); else goWorld(); });
    $('map-output').addEventListener('change', () => { s.output = $('map-output').value; unpin(); populateUnits(); layersPanel(); refresh(); });
    $('map-unit').addEventListener('change', () => { s.unit = $('map-unit').value; unpin(); layersPanel(); refresh(); });
    $('map-reset-all').addEventListener('click', resetAll);
    $('map-profile-link').addEventListener('click', e => goProfile(e.currentTarget.dataset.profile));
    $('map-zoom-in').addEventListener('click', () => api.zoomBy(2));
    $('map-zoom-out').addEventListener('click', () => api.zoomBy(.5));
    $('map-back').addEventListener('click', back);
    $('map-fit').addEventListener('click', fit);
    $('map-reset').addEventListener('click', goWorld);
    $('map-tool-search').addEventListener('click', () => togglePanel($('map-tool-search'), $('map-search-panel')));
    $('map-tool-layers').addEventListener('click', () => togglePanel($('map-tool-layers'), $('map-layers-panel')));
    $('map-search-input').addEventListener('input', e => search(e.target.value.trim()));
    $('map-search-input').addEventListener('keydown', e => { if (e.key === 'Escape') togglePanel($('map-tool-search'), $('map-search-panel')); if (e.key === 'Enter') { e.preventDefault(); $('map-search-results').querySelector('button')?.click(); } });
    $('map-legend').addEventListener('click', e => { if (!e.target.closest('.legend-toggle')) return; s.legendOpen = s.legendOpen === false; legend(); relayout(); $('map-legend').querySelector('.legend-toggle')?.focus(); });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.target.closest?.('input, select, textarea') || atlas.classList.contains('is-comparing') || cmp?.picking) return;
      const open = [$('map-search-panel'), $('map-layers-panel')].find(p => !p.hidden);
      if (open) { togglePanel(open.id === 'map-search-panel' ? $('map-tool-search') : $('map-tool-layers'), open); return; }
      if (s.pinned) unpin();
    });
    document.addEventListener('click', e => {
      for (const [b, p] of [[$('map-tool-search'), $('map-search-panel')], [$('map-tool-layers'), $('map-layers-panel')]]) if (!p.hidden && !p.contains(e.target) && !b.contains(e.target)) { p.hidden = true; b.setAttribute('aria-expanded', 'false'); }
    });
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => relayout()); ['gx-head', 'gx-key'].forEach(id => $(id) && ro.observe($(id))); }

    populatePlaces(); wireSwitches(); syncSwitches(); syncControls(); crumbs(); attribution(); showNames();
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
      values: id => load(s.level, {family: 'outputs', id}),
      async municipalAnchor(country, id) { const payload = await anchorsFor(country), point = payload?.available && payload.anchors?.[id]; return Array.isArray(point) && point.every(finite) ? point : null; },
      json, status, unpin, resize: relayout, goTo,
      onCompareTab: ids => { location.href = '/?' + new URLSearchParams({places: ids.join(',')}) + '#compare'; },
      repaintTiles() {},
      linked: () => true,
      mark(state) { picks = state.picks.map(p => ({...p, anchor: state.anchor(p)})); outlines(); api.kick(); },
    }) || null;
    // the grid sits over the globe: the globe stops drawing under it
    // (only when that changes: any class change, even to the same classes, comes back here)
    let comparing = false;
    if (cmp) new MutationObserver(() => {
      const on = atlas.classList.contains('is-comparing'); if (on === comparing) return;
      comparing = on; api.pause(on ? true : o.paused?.() ?? false); if (on) unpin(); api.kick();
    }).observe(atlas, {attributes: true, attributeFilter: ['class']});
    refresh().then(() => cmp?.ready());

    return {
      tap, frame, place, unpin, setWater,
      zoomed() { updateButtons(); },
      looked() { attribution(); api.kick(); },
      get state() { return s; },
      get pinned() { return !!s.pinned; },
      busy: () => !!s.pinned || atlas.classList.contains('is-comparing'),
    };
  }

  const api = {create, viewOf, zoomFor, mapZoom, ringsOf, topOf, TOP_N, TOP_FILL};
  if (typeof window !== 'undefined') window.SPOTGlobeExplore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
