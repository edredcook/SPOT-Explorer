'use strict';
// The Maps tab: one Web Mercator map from the world down to municipalities.
// Regional, national and municipal values are each the release's own values
// for that level. The one exception is the World Bank regions, which the
// release does not have: the server sums their means from their countries.
(function () {
  const RAD = Math.PI / 180, TAU = 2 * Math.PI;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const mercatorY = lat => -Math.log(Math.tan(Math.PI / 4 + Math.max(-85.05112878, Math.min(85.05112878, lat)) * RAD / 2));
  // The world view runs from just above Alaska (72°N) to just below Cape Horn
  // (57°S), so the places people live fill the frame rather than the high
  // Arctic and the Southern Ocean. Panning and zooming still reach the Arctic.
  const WORLD = [-180, -57, 180, 72];
  // Antarctica has no SPOT values and no permanent population, so it is not drawn.
  const NOT_DRAWN = {iso: 'ATA', name: 'Antarctica'};
  const SCHEMES = ['UN Region', 'UN Subregion', 'UN Intermediate region', 'OECD region', 'Income category', 'World', 'World Bank region'];
  const STYLES = {choropleth: 'Coloured areas', symbols: 'Proportional circles', composition: 'Released as debris or open burned (pies)', bivariate: 'Collection and emissions'};
  const BIVARIATE = [['#ece7f2', '#c9b1d5', '#a275b8'], ['#f7d9a8', '#d9a3a3', '#a0628f'], ['#f8941c', '#c86b3c', '#7a3155']];
  const DEBRIS = '#698DBF', BURNED = '#F8941C';
  // Map style, in the left pane of the Maps tab and the globe (Ed, 6 Dec 2026: how the values are drawn on the left,
  // the map's look and layers under Layers on the map). Each style has a small picture of what it draws. Circles and
  // pies need values that add up (not shares), and pies split plastic emissions, so they apply to that output only.
  const STYLE_PICS = {
    choropleth: '<path d="M7 4h9l2 6-3 6H3V8a4 4 0 0 1 4-4Z" fill="#fbd98a"/><path d="M16 4h7a4 4 0 0 1 4 4v8h-12l3-6Z" fill="#f08a3c"/><path d="M3 16h12l-2 10H7a4 4 0 0 1-4-4Z" fill="#d6573a"/><path d="M15 16h12v6a4 4 0 0 1-4 4H13Z" fill="#6b2358"/><path d="M16 4l2 6-3 6-2 10M3 16h24" fill="none" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>',
    symbols: '<rect x="3" y="4" width="24" height="22" rx="4" fill="#e9edf1"/><circle cx="11" cy="17.5" r="6" fill="#f08a3c" fill-opacity=".9" stroke="#fff" stroke-width="1.2"/><circle cx="20.5" cy="10.5" r="4" fill="#f08a3c" fill-opacity=".9" stroke="#fff" stroke-width="1.2"/><circle cx="22" cy="20.5" r="2.4" fill="#f08a3c" fill-opacity=".9" stroke="#fff" stroke-width="1.2"/>',
    composition: '<circle cx="15" cy="15" r="11" fill="' + DEBRIS + '"/><path d="M15 15V4a11 11 0 0 1 9.53 16.5Z" fill="' + BURNED + '"/><path d="M15 4v11l9.53 5.5" fill="none" stroke="#fff" stroke-width="1.4"/>',
    bivariate: BIVARIATE.map((row, r) => row.map((c, k) => `<rect x="${3.5 + k * 8}" y="${19.5 - r * 8}" width="7" height="7" rx="1.2" fill="${c}"/>`).join('')).join('')
  };
  function stylesAllowed(spec, output) {
    const sums = !!spec && spec.kind !== 'pct';
    return {choropleth: true, symbols: sums, composition: sums && output === 'plas_em', bivariate: true};
  }
  // The pane's Map style choices for state s (its style already one that is allowed), then any note for the page.
  function styleMarkup(s, allowed, note = '') {
    return '<div class="map-style-list" role="radiogroup" aria-labelledby="map-style-heading">' + Object.entries(STYLES).map(([key, label]) =>
      `<label class="map-style-opt${allowed[key] ? '' : ' is-disabled'}"><input type="radio" name="map-style" value="${key}"${s.style === key ? ' checked' : ''}${allowed[key] ? '' : ' disabled'}><svg class="map-style-ic" viewBox="0 0 30 30" aria-hidden="true">${STYLE_PICS[key]}</svg><span>${esc(label)}</span></label>`).join('') + '</div>' +
      (s.output !== 'plas_em' ? '<p class="map-style-note">Pies split plastic emissions into released as debris and open burned, so they apply to plastic emissions only.</p>' : '') + note +
      (s.style === 'symbols' || s.style === 'composition' ? `<label class="map-style-size" for="map-symbol-size">Circle size <input type="range" id="map-symbol-size" min=".5" max="2" step=".1" value="${s.size}"></label>` : '');
  }
  // Base looks, as on the globe (Ed, 5 Dec 2026). None needs a key. Street and
  // Satellite are Esri raster tiles under the colours, which let them show
  // through (colour is the default Colour strength; under is the base's usual
  // shade, for choosing how to write names). Esri asks for "Powered by Esri"
  // and each service's sources (its copyrightText) on the map. These legacy
  // services are due to retire in December 2029. Relief is shaded in the page
  // from free elevation tiles (relief.js) and laid over the colours; its
  // colour is the default Relief strength.
  const LOOKS = {
    plain: {label: 'Plain'},
    relief: {label: 'Relief', colour: .85},
    // Street: Esri's quiet Light Gray Canvas under the colours, and Esri's World
    // Transportation roads (a see-through layer made to lie over imagery) above
    // them, so roads show however strong the colours are (Ed, 5 Dec 2026).
    street: {label: 'Street', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/', max: 16, colour: .78, under: 233,
      roads: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/', roadsMax: 18,
      sources: 'Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community'},
    satellite: {label: 'Satellite', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/', max: 19, colour: .62, under: 72,
      sources: 'Esri, Vantor, Earthstar Geographics, and the GIS User Community'},
  };
  // Municipal tiles under circles and pies: a quiet base, grey where no value.
  const MUNICIPAL_BASE = [230, 233, 228], MUNICIPAL_MISSING = [205, 208, 204];

  // ---- detail and place (also used by tests) ----
  // The map has two settings, each changed in its own way (Ed, 5 Dec 2026).
  // Detail is what the colours show: regional, national or municipal. Only
  // the Detail switch, or a place card's "Show its ..." button, changes it,
  // and it never moves the map. The place is where you are: the world, a
  // group, a country or a municipality. A click, Go to, Search, the trail or
  // Whole world changes it and never changes Detail; searching for a
  // municipality is the one exception, as that asks for municipal detail.
  // The entity field that puts a country in each grouping (site_api.SCHEMES).
  const SCHEME_FIELDS = {'UN Region': 'region', 'UN Subregion': 'subregion', 'UN Intermediate region': 'intermediate_region', 'OECD region': 'oecd', 'Income category': 'income', 'World Bank region': 'wb_region'};
  // A country's group in a grouping, for the trail. A country outside any
  // intermediate region is shown in its subregion on that map.
  function groupFor(entity, scheme, groups) {
    const field = SCHEME_FIELDS[scheme], name = field ? entity?.[field] : null;
    if (name && name !== 'NA') for (const g of groups) if (g.scheme === scheme && g.name === name) return g;
    return scheme === 'UN Intermediate region' ? groupFor(entity, 'UN Subregion', groups) : null;
  }
  // The next step down a place's card offers, if any.
  function stepFor(kind, level, municipalReleased) {
    if (kind === 'group' && level === 'regional') return 'Show its countries';
    if (kind === 'country' && level !== 'municipal' && municipalReleased) return 'Show its municipalities';
    return '';
  }
  // What a hover says a click does: it goes to the place, never changes Detail.
  function hintFor(kind, level) {
    if (kind === 'municipality') return 'Click to pin details';
    if (kind === 'country' && level === 'municipal') return 'Click to see its municipalities';
    return kind === 'group' || kind === 'country' ? 'Click to zoom to it' : '';
  }

  // ---- geometry helpers (also used by tests) ----
  // Padding is a number for every side, or {top, right, bottom, left}.
  const sides = p => typeof p === 'number' ? {top: p, right: p, bottom: p, left: p} : {top: 0, right: 0, bottom: 0, left: 0, ...p};
  // The camera that fits bounds in the frame; cx, cy is where their centre
  // lands. align 'top' puts them against the top of the frame when the frame
  // is taller than they are, rather than centring them.
  function fitBounds(bounds, width, height, padding = 24, align = 'middle') {
    const pad = sides(padding), w = width - pad.left - pad.right, h = height - pad.top - pad.bottom;
    if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(finite) || !(w > 0) || !(h > 0)) return null;
    const [west, south, rawEast, north] = bounds, east = rawEast < west ? rawEast + 360 : rawEast;
    const x0 = west * RAD, x1 = east * RAD, y0 = mercatorY(north), y1 = mercatorY(south);
    if (!(x1 > x0) || !(y1 > y0)) return null;
    const scale = Math.min(w / (x1 - x0), h / (y1 - y0)), cx = pad.left + w / 2, cy = pad.top + (align === 'top' ? scale * (y1 - y0) : h) / 2;
    return {scale, tx: cx - scale * (x0 + x1) / 2, ty: cy - scale * (y0 + y1) / 2, cx, cy};
  }
  // Fit bounds clear of the boxes that float over the map (the legend, the
  // tools, the base map credit), given in map pixels. Each box sits by a
  // corner, so the view can give up a strip along either of its two nearest
  // edges. Every combination is tried and the one that shows the place
  // largest wins, so the world moves up above a legend on a tall screen and
  // a tall country moves right of it on a wide one.
  function fitClear(bounds, width, height, padding = 24, boxes = [], gap = 8, align = 'middle') {
    let options = [sides(padding)];
    for (const b of boxes) {
      const across = b.x0 + b.x1 < width ? ['left', b.x1 + gap] : ['right', width - b.x0 + gap];
      const down = b.y0 + b.y1 < height ? ['top', b.y1 + gap] : ['bottom', height - b.y0 + gap];
      options = options.flatMap(o => [across, down].map(([side, d]) => ({...o, [side]: Math.max(o[side], d)})));
    }
    const fits = options.map(pad => ({pad, cam: fitBounds(bounds, width, height, pad, align)})).filter(f => f.cam);
    let best = null;
    for (const f of fits) if (!best || f.cam.scale > best.cam.scale) best = f;
    // A view held to the top of the frame (the world) keeps its top edge there
    // when that costs at most 15% of its size, rather than dropping below the
    // tools and showing the Arctic it was cut to leave out.
    if (best && align === 'top') {
      const floor = .85 * best.cam.scale;
      for (const f of fits) if (f.cam.scale >= floor && (f.pad.top < best.pad.top || f.pad.top === best.pad.top && f.cam.scale > best.cam.scale)) best = f;
    }
    return best ? best.cam : fitBounds(bounds, width, height, padding, align);
  }
  // The frame height that holds the world view exactly at this width, with the
  // tools where they are, so no empty ocean is left above or below it.
  function worldHeight(width, boxes = []) {
    const cam = fitClear(WORLD, width, width * 2, 8, boxes, 8, 'top');
    return cam ? Math.ceil(cam.ty + cam.scale * mercatorY(WORLD[1]) + 8) : null;
  }
  function cameraOf(base, t) { return {scale: base.scale * t.k, tx: base.tx * t.k + t.x, ty: base.ty * t.k + t.y}; }
  function transformFor(base, cam) { const k = cam.scale / base.scale; return {k, x: cam.tx - base.tx * k, y: cam.ty - base.ty * k}; }
  function invert(cam, x, y) { return [((x - cam.tx) / cam.scale) / RAD, (2 * Math.atan(Math.exp(-(y - cam.ty) / cam.scale)) - Math.PI / 2) / RAD]; }
  // d3 keeps longitudes within ±180°, but a camera framing a country across
  // the 180° meridian (the United States, Russia, Fiji) looks at longitudes
  // past it, where the municipal squares are drawn. So for a view across the
  // meridian (narrower than most of the world) the projection turns to the
  // view's centre, and the countries, lakes and rivers land where the squares are.
  function viewMercator(geo, cam, width) {
    const west = -cam.tx / cam.scale / RAD, east = (width - cam.tx) / cam.scale / RAD, centre = (west + east) / 2;
    if (!(west < -180 || east > 180) || east - west >= 270) return geo.geoMercator().scale(cam.scale).translate([cam.tx, cam.ty]);
    const turn = centre - 360 * Math.round(centre / 360);
    return geo.geoMercator().rotate([-turn, 0]).scale(cam.scale).translate([cam.tx + cam.scale * centre * RAD, cam.ty]);
  }
  // A box of [west, south, east, north] whose longitudes may run past ±180°
  // (a view across the date line), as one or two boxes within ±180°.
  function worldBoxes(box) {
    let [w, s0, e, n] = box;
    if (!(e - w < 360)) return [[-180, s0, 180, n]];
    const k = 360 * Math.round((w + e) / 720); w -= k; e -= k;
    if (w < -180) return [[w + 360, s0, 180, n], [-180, s0, e, n]];
    if (e > 180) return [[w, s0, 180, n], [-180, s0, e - 360, n]];
    return [[w, s0, e, n]];
  }
  // Whether a point [lon, lat] is in a lake (or any polygon) of
  // {geometry: MultiPolygon, box}, counting holes (islands) as outside.
  function inPolygon(item, lon, lat) {
    const b = item.box;
    if (b && (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3])) return false;
    let inside = false;
    for (const rings of item.geometry.coordinates) for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
      }
    }
    return inside;
  }
  // Bounds of a set of features. A shape crossing the 180° meridian falls back
  // to its largest part, so the view frames the main territory.
  function boundsOf(features, geo) {
    const all = geo.geoBounds({type: 'FeatureCollection', features});
    if (all.every(finite) && all[0][0] <= all[1][0]) return [all[0][0], all[0][1], all[1][0], all[1][1]];
    let best = null, area = -1;
    for (const feature of features) {
      const parts = feature.geometry?.type === 'MultiPolygon' ? feature.geometry.coordinates : feature.geometry?.type === 'Polygon' ? [feature.geometry.coordinates] : [];
      for (const coordinates of parts) { const polygon = {type: 'Polygon', coordinates}, a = geo.geoArea(polygon); if (a > area) { area = a; best = polygon; } }
    }
    if (!best) return null;
    const b = geo.geoBounds(best);
    return b[0][0] <= b[1][0] ? [b[0][0], b[0][1], b[1][0], b[1][1]] : [-180, b[0][1], 180, b[1][1]];
  }
  // Each country's land as boxes in projected radians (x = longitude, y =
  // Mercator, south down), one per polygon, so France's box is not stretched
  // to French Guiana. A polygon across 180° runs east past π.
  function landBoxes(features, geo) {
    const boxes = new Map();
    for (const feature of features) {
      const id = feature.properties?.spot_id; if (!id) continue;
      const parts = feature.geometry?.type === 'MultiPolygon' ? feature.geometry.coordinates : feature.geometry?.type === 'Polygon' ? [feature.geometry.coordinates] : [];
      for (const coordinates of parts) {
        const [[west, south], [rawEast, north]] = geo.geoBounds({type: 'Polygon', coordinates});
        if (![west, south, rawEast, north].every(finite)) continue;
        const east = rawEast < west ? rawEast + 360 : rawEast;
        if (!boxes.has(id)) boxes.set(id, []);
        boxes.get(id).push([west * RAD, mercatorY(north), east * RAD, mercatorY(south)]);
      }
    }
    return boxes;
  }
  // The land borders between countries, without their coasts: the stretches
  // of outline two countries share, as [{ids: [a, b], line: [[lon, lat], ...]}],
  // each stretch once. At Municipalities they are drawn over the municipal
  // areas so each country's edge shows (Ed, 5 Dec 2026); the areas draw the coasts.
  function landBorders(features) {
    // Vertices as numbers (shared corners are the same coordinates), then
    // each segment as one number, so this stays quick for the whole world.
    const vertex = new Map(); let count = 0;
    const at = c => { let row = vertex.get(c[0]); if (!row) vertex.set(c[0], row = new Map()); let v = row.get(c[1]); if (v === undefined) row.set(c[1], v = count++); return v; };
    const rings = [], sides = new Map(), edge = (a, b) => a < b ? a * 4194304 + b : b * 4194304 + a;
    for (const feature of features) {
      const id = feature.properties?.spot_id, g = feature.geometry; if (!id || !g) continue;
      for (const polygon of g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : []) for (const ring of polygon) {
        const ids = ring.map(at); rings.push([id, ring, ids]);
        for (let i = 1; i < ring.length; i++) {
          const k = edge(ids[i - 1], ids[i]), seen = sides.get(k);
          if (seen === undefined) sides.set(k, id); else if (seen !== id && !(Array.isArray(seen) && seen.includes(id))) sides.set(k, Array.isArray(seen) ? [...seen, id] : [seen, id]);
        }
      }
    }
    const out = [];
    for (const [id, ring, ids] of rings) {
      let run = null;
      for (let i = 1; i < ring.length; i++) {
        const on = sides.get(edge(ids[i - 1], ids[i]));
        // Each shared stretch is kept by the first of its countries by id, so it is drawn once.
        const both = Array.isArray(on) ? [...on].sort() : null;
        if (!both || both[0] !== id) { run = null; continue; }
        const tag = both.join();
        if (!run || run.tag !== tag) { run = {tag, ids: both, line: [ring[i - 1]]}; out.push(run); }
        run.line.push(ring[i]);
      }
    }
    return out.map(({ids, line}) => ({ids, line}));
  }
  // The countries with land in a camera's view, nearest the middle first
  // (distance from the middle to the nearest land box, in projected radians;
  // 0 when the middle is over it), counting the world's copies either side.
  function countriesInView(boxes, cam, width, height) {
    if (!cam || !(cam.scale > 0) || !(width > 0) || !(height > 0)) return [];
    const vx0 = -cam.tx / cam.scale, vx1 = (width - cam.tx) / cam.scale, vy0 = -cam.ty / cam.scale, vy1 = (height - cam.ty) / cam.scale;
    const cx = (vx0 + vx1) / 2, cy = (vy0 + vy1) / 2, found = [];
    for (const [id, list] of boxes) {
      let best = Infinity;
      for (const [x0, y0, x1, y1] of list) {
        if (!(y0 < vy1 && y1 > vy0)) continue;
        for (let copy = Math.floor((vx0 - x1) / TAU); copy <= Math.ceil((vx1 - x0) / TAU); copy++) {
          const a = x0 + copy * TAU, b = x1 + copy * TAU;
          if (!(a < vx1 && b > vx0)) continue;
          best = Math.min(best, Math.hypot(Math.max(a - cx, 0, cx - b), Math.max(y0 - cy, 0, cy - y1)));
        }
      }
      if (best < Infinity) found.push([best, id]);
    }
    return found.sort((p, q) => p[0] - q[0] || (p[1] < q[1] ? -1 : 1)).map(([, id]) => id);
  }
  // Colour scale over the displayed level's values: log1p for skewed masses
  // and counts, linear for percentages. A zero is a value, so it takes the
  // lightest colour of the scale; only a missing value is left grey.
  function scaleFor(values, kind) {
    const count = values.filter(finite).length, positive = values.filter(v => finite(v) && v > 0), max = positive.length ? Math.max(...positive) : 0, linear = kind === 'pct';
    const fraction = v => !(max > 0) || !finite(v) ? 0 : linear ? Math.max(0, Math.min(1, v / max)) : Math.log1p(Math.max(v, 0) / max * 100) / Math.log(101);
    const inverse = f => linear ? f * max : max * (Math.exp(f * Math.log(101)) - 1) / 100;
    return {max, count, linear, fraction, inverse};
  }
  // At Municipalities every country shares one key, built from all the
  // world's municipalities (`world` from /api/municipal/values), so a colour
  // means the same value in Germany as in Nigeria. Shares run from 0 to the
  // largest share anywhere. Masses, rates and counts step in powers of ten,
  // from below the 1st percentile of the values above zero to above the
  // largest, so places thousands of times apart are all tinted. Null where
  // the range is unavailable: the map then scales to the chosen country.
  function worldScale(world, spec) {
    const range = spec?.calculated ? world?.per_person : world?.metric;
    if (!range || !finite(range.max) || !(range.max > 0)) return null;
    if (spec.kind === 'pct') return {...scaleFor([range.max], 'pct'), count: range.count, world: true};
    if (!finite(range.low) || !(range.low > 0)) return null;
    const low = Math.floor(Math.log10(range.low) + 1e-9), high = Math.max(low + 1, Math.ceil(Math.log10(range.max) - 1e-9));
    const fraction = v => !finite(v) || v <= 0 ? 0 : Math.max(0, Math.min(1, (Math.log10(v) - low) / (high - low)));
    const inverse = f => 10 ** (low + f * (high - low));
    const steps = [];
    for (let k = low; k <= high; k++) steps.push(Number((10 ** k).toPrecision(1)));
    return {max: 10 ** high, count: range.count, linear: false, fraction, inverse, steps, world: true};
  }
  // The scale colour for a value, or null where there is no value. Zero (and
  // a tiny negative residual) sits at the start of the scale, like the 0 tick.
  function valueColour(value, scale, ramp) {
    return finite(value) && scale ? ramp(scale.fraction(value)) : null;
  }
  function symbolRadius(value, maximum, size, plotWidth) {
    const maximumRadius = finite(plotWidth) && plotWidth > 0 ? Math.min(34, plotWidth * .035) : 34;
    return finite(value) && value > 0 && finite(maximum) && maximum > 0 ? maximumRadius * size * Math.sqrt(value / maximum) : 0;
  }
  function markerScale(zoom) { return finite(zoom) && zoom > 0 ? 1 / zoom : 1; }
  // Municipal circles and pies: one mark per unit at its label point, in
  // projected radians, largest first so small marks draw on top. Points west
  // of a dateline-crossing country's west edge move one world east, as the
  // camera frames that country across 180°.
  function municipalMarks(rows, anchors, bounds) {
    const crosses = Array.isArray(bounds) && bounds.length === 4 && bounds.every(finite) && bounds[2] < bounds[0], marks = [];
    if (!anchors) return marks;
    for (const row of rows) {
      const point = anchors[row.id];
      if (!Array.isArray(point) || !point.every(finite)) continue;
      const lon = crosses && point[0] < bounds[0] ? point[0] + 360 : point[0];
      marks.push({id: row.id, row, value: row.stats?.mean, X: lon * RAD, Y: mercatorY(point[1])});
    }
    return marks.sort((a, b) => (finite(b.value) ? b.value : -1) - (finite(a.value) ? a.value : -1));
  }
  // Municipal marks start at 70% of the national size with the whole country
  // in view (thousands of units share it) and grow with the square root of the
  // zoom, up to 2.5x, so a close view is not all specks. Every mark grows by
  // the same factor, so their areas stay proportional to the values.
  function zoomGrowth(scale, fitScale) {
    if (!finite(scale) || !finite(fitScale) || !(scale > 0) || !(fitScale > 0)) return .7;
    return Math.max(.5, Math.min(2.5, .7 * Math.sqrt(scale / fitScale)));
  }
  // Pie wedges in canvas angles, from 12 o'clock clockwise as d3.pie draws.
  function pieWedges(debris, burned) {
    if (!finite(debris) || !finite(burned) || debris < 0 || burned < 0 || !(debris + burned > 0)) return null;
    const top = -Math.PI / 2, split = top + TAU * debris / (debris + burned);
    return [{colour: DEBRIS, start: top, end: split}, {colour: BURNED, start: split, end: top + TAU}].filter(w => w.end > w.start);
  }
  // The mark drawn on top at a point; small marks are drawn last.
  function markAt(drawn, x, y) {
    for (let i = drawn.length - 1; i >= 0; i--) { const d = drawn[i]; if (Math.hypot(x - d.x, y - d.y) <= Math.max(d.r, 3)) return d; }
    return null;
  }
  function thirds(values) {
    const sorted = values.filter(finite).sort((a, b) => a - b);
    const q = p => { if (!sorted.length) return null; const pos = (sorted.length - 1) * p, lo = Math.floor(pos), w = pos - lo; return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * w; };
    return [q(1 / 3), q(2 / 3)];
  }
  function classIndex(value, bounds) { return !finite(value) || !bounds.every(finite) ? null : value <= bounds[0] ? 0 : value <= bounds[1] ? 1 : 2; }
  function memberIndex(rows) {
    const index = new Map();
    for (const row of rows) for (const id of row.members || []) {
      if (index.has(id) && index.get(id) !== row.id) throw Error('A country belongs to more than one displayed reporting group.');
      index.set(id, row.id);
    }
    return index;
  }
  // One display location per native entity: the centroid of its largest polygon.
  function entityAnchors(geometry, geo) {
    const largest = new Map();
    for (const feature of geometry.features || []) {
      const id = feature.properties?.spot_id;
      if (!id || !feature.geometry) continue;
      const parts = feature.geometry.type === 'MultiPolygon' ? feature.geometry.coordinates : feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : [];
      for (const coordinates of parts) {
        const polygon = {type: 'Polygon', coordinates}, area = geo.geoArea(polygon);
        if (!largest.has(id) || area > largest.get(id).area) largest.set(id, {id, area, polygon});
      }
    }
    return Array.from(largest.values(), item => ({id: item.id, location: geo.geoCentroid(item.polygon)})).filter(item => item.location.every(finite));
  }
  // A small strip: 5th–95th line, quartile box, median tick, mean dot.
  function stripSVG(stats, width = 236) {
    const values = [stats.p5, stats.q1, stats.median, stats.q3, stats.p95, stats.mean].filter(finite);
    if (values.length < 2) return '';
    let lo = Math.min(...values), hi = Math.max(...values); if (hi === lo) { hi = lo + 1; }
    const pad = 8, X = v => pad + (v - lo) / (hi - lo) * (width - 2 * pad), y = 12, parts = [];
    if (finite(stats.p5) && finite(stats.p95)) parts.push(`<line x1="${X(stats.p5)}" x2="${X(stats.p95)}" y1="${y}" y2="${y}" class="strip-range"/>`, `<line x1="${X(stats.p5)}" x2="${X(stats.p5)}" y1="${y - 5}" y2="${y + 5}" class="strip-range"/>`, `<line x1="${X(stats.p95)}" x2="${X(stats.p95)}" y1="${y - 5}" y2="${y + 5}" class="strip-range"/>`);
    if (finite(stats.q1) && finite(stats.q3)) parts.push(`<rect x="${X(stats.q1)}" y="${y - 6}" width="${Math.max(1, X(stats.q3) - X(stats.q1))}" height="12" class="strip-box"/>`);
    if (finite(stats.median)) parts.push(`<line x1="${X(stats.median)}" x2="${X(stats.median)}" y1="${y - 7}" y2="${y + 7}" class="strip-median"/>`);
    if (finite(stats.mean)) parts.push(`<circle cx="${X(stats.mean)}" cy="${y}" r="4.2" class="strip-mean"/>`);
    return `<svg class="popup-strip" viewBox="0 0 ${width} 24" width="${width}" height="24" role="img" aria-label="Spread of the released statistics">${parts.join('')}</svg>`;
  }
  async function json(url, signal) {
    const response = await fetch(url, {headers: {Accept: 'application/json'}, signal});
    if (!response.ok) { let message = 'Map data could not be loaded.'; try { message = (await response.json()).error?.message || message; } catch {} throw Error(message); }
    return response.json();
  }

  function create(options) {
    const C = window.SPOTCatalog, $ = id => document.getElementById(id);
    const chart = $('world-map-chart'), stage = $('map-stage'), popup = $('map-popup');
    const entities = new Map(options.entities.map(e => [e.id, e]));
    const groupsById = new Map((options.groups || []).map(g => [g.id, g]));
    const release = options.release || {};
    // The model year goes by the title; the release version is in the page footer.
    const year = String(release.model_year || 2020);
    const ramp = d3.interpolateRgbBasis(C.RAMP);
    // The map opens on Relief with place names, as the globe opens on its relief look (Ed, 5 Dec 2026).
    const s = {level: 'national', scheme: 'UN Region', focus: null, country: null, output: C.DEFAULT.output, unit: C.DEFAULT.unit, style: 'choropleth', look: 'relief', colour: null, labels: true, water: true,
      selected: null, pinned: null, history: [], rows: [], byId: new Map(), spec: null, scale: null, extra: {}, municipal: null, tileset: null, revision: 0, loading: false, size: 1, near: new Map(), nearCount: 0};
    const cache = new Map(), tilesets = new Map(), municipalCache = new Map(), anchorSets = new Map();
    // Municipal circles and pies are drawn on their own canvas above the tiles.
    let symbolHost = null, symbolCanvas = null, missingFill = null, drawnMarks = [], symbolsShown = false;
    let geometry = null, featuresById = new Map(), anchors = [], base = null, rendered = null, transform = d3.zoomIdentity, width = 0, height = 0;
    // The bounds the view was last fitted to, until someone pans or zooms. The
    // view is fitted again when the map or its legend changes size.
    let fitted = {bounds: WORLD, padding: 8, align: 'top'}, minK = .8, firstFit = true;
    // Over the countries and the municipal squares: lakes and rivers, then the
    // hovered or chosen outlines, then circles and pies.
    let overlay = null, overlayRoot = null, waterLayer = null, borderLayer = null, outlineLayer = null, borderLines = null, bordersDrawn = '';
    let svg = null, root = null, countryLayer = null, symbolLayer = null, paths = null, zoom = null, tiles = null, tileHost = null, basemapHost = null, roadsHost = null, reliefHost = null, relief = null, labelHost = null, frame = null, settleTimer = null, hoverToken = 0;
    // Compare places (mapcompare.js), once the map is built.
    let cmp = null;

    // ---------- data ----------
    function valuesURL(level, metric) {
      const params = new URLSearchParams({level, family: metric.family, metric: metric.id});
      if (level === 'regional') params.set('scheme', s.scheme);
      // The UN has intermediate regions only in Africa and the Americas:
      // elsewhere countries take their subregion, so each is drawn once.
      if (level === 'regional' && s.scheme === C.INTERMEDIATE) params.set('fill', 'subregion');
      return '/api/values?' + params;
    }
    function load(level, metric) {
      const url = valuesURL(level, metric);
      if (!cache.has(url)) cache.set(url, json(url).catch(error => { cache.delete(url); throw error; }));
      return cache.get(url);
    }
    async function municipalValues(country, metric) {
      const key = country + '|' + metric;
      if (!municipalCache.has(key)) {
        // Pies and the two-variable map read two more outputs per country, for
        // the chosen country and up to NEAR_MAX neighbours.
        if (municipalCache.size > 47) municipalCache.delete(municipalCache.keys().next().value);
        municipalCache.set(key, json('/api/municipal/values?' + new URLSearchParams({country, metric, statistic: 'Mean'})).catch(error => { municipalCache.delete(key); throw error; }));
      }
      return municipalCache.get(key);
    }
    async function tilesetFor(country) {
      if (!tilesets.has(country)) tilesets.set(country, json('/api/municipal/tileset?' + new URLSearchParams({country})).catch(() => ({available: false})));
      return tilesets.get(country);
    }
    function anchorsFor(country) {
      if (!anchorSets.has(country)) {
        if (anchorSets.size > 11) anchorSets.delete(anchorSets.keys().next().value);
        anchorSets.set(country, json('/api/municipal/anchors?' + new URLSearchParams({country})).catch(() => { anchorSets.delete(country); return {available: false}; }));
      }
      return anchorSets.get(country);
    }
    // What a municipal map style needs beyond the chosen output, as the
    // national map's loadExtras: the debris/burning split, the coverage and
    // per-person pair, and one label point per unit for circles and pies.
    async function municipalExtras(country, spec) {
      const jobs = {};
      if (s.style === 'composition') {
        const perPerson = spec.unit === 'per_person';
        jobs.debris = municipalValues(country, perPerson ? 'plas_debris_em_per_cap' : 'plas_debris_em');
        jobs.burned = municipalValues(country, perPerson ? 'plas_burn_em_per_cap' : 'plas_burn_em');
      }
      if (s.style === 'bivariate') {
        jobs.coverage = municipalValues(country, 'col_cov_pct_gen_exc_lit');
        jobs.perPerson = municipalValues(country, 'plas_em_per_cap');
      }
      if (symbolStyle()) jobs.anchors = anchorsFor(country);
      return Object.fromEntries(await Promise.all(Object.entries(jobs).map(async ([key, job]) => [key, await job])));
    }
    function attachExtras(rows, extras) {
      // Each payload holds one output, so its rows carry one released summary.
      const means = payload => new Map((payload?.rows || []).map(r => [r.id, Object.values(r.values || {})[0]?.mean]));
      if (extras.debris && extras.burned) {
        const dm = means(extras.debris), bm = means(extras.burned);
        for (const row of rows) row.extra = {debris: dm.get(row.id), burned: bm.get(row.id)};
      }
      if (extras.coverage && extras.perPerson) {
        const cm = means(extras.coverage), pm = means(extras.perPerson);
        for (const row of rows) row.extra = {coverage: cm.get(row.id), perPerson: pm.get(row.id)};
      }
    }
    function applyMunicipalExtras(rows, extras) {
      attachExtras(rows, extras);
      s.extra = {};
      if (extras.coverage && extras.perPerson) { s.extra.xBounds = thirds(rows.map(r => r.extra.coverage)); s.extra.yBounds = thirds(rows.map(r => r.extra.perPerson)); }
      s.marks = symbolStyle() && extras.anchors?.available ? municipalMarks(rows, extras.anchors.anchors, s.municipal?.bounds || s.tileset?.bounds) : [];
      for (const m of s.marks) m.country = s.country;
      s.marksMax = Math.max(0, ...s.marks.map(m => m.value).filter(finite));
    }

    // ---------- neighbouring countries at Municipalities ----------
    // The countries around the chosen one show their municipalities too, on
    // the chosen country's scale, so a colour means the same value across the
    // map (Ed, 5 Dec 2026). The nearest NEAR_MAX countries with land in view
    // load once the view settles; only the chosen country marks the map busy.
    // s.near: country -> {key, tileset, rows, marks}; an entry whose key is not
    // the current output, unit and style is waiting to be reloaded and is not drawn.
    const NEAR_MAX = 8, noMunicipal = new Set();
    let landBoxesById = new Map(), nearTimer = null, nearRun = 0;
    const nearKey = () => s.output + '|' + s.unit + '|' + s.style;
    const nearShown = id => s.level === 'municipal' && Boolean(s.country) && id !== s.country && s.near.get(id)?.key === nearKey();
    const nearList = () => [...s.near].filter(([id]) => nearShown(id));
    function scheduleNear(delay = 250) { clearTimeout(nearTimer); nearTimer = setTimeout(syncNear, delay); }
    function clearNear() { clearTimeout(nearTimer); nearRun++; s.near.clear(); s.nearCount = 0; tiles?.setNeighbours([]); }
    async function loadNear(id, spec) {
      const tileset = await tilesetFor(id);
      if (!tileset?.available || tileset.country !== id) { noMunicipal.add(id); return null; }
      const metric = C.source(spec), [payload, extras] = await Promise.all([municipalValues(id, metric.id), municipalExtras(id, spec)]);
      const rows = payload.rows.map(row => ({...row, stats: C.statistics(C.municipalStats(row.values[metric.id]), spec, row.population)}));
      attachExtras(rows, extras);
      const marks = symbolStyle() && extras.anchors?.available ? municipalMarks(rows, extras.anchors.anchors, tileset.bounds) : [];
      for (const m of marks) m.country = id;
      return {tileset, rows: new Map(rows.map(r => [r.id, r])), marks};
    }
    async function syncNear() {
      const run = ++nearRun, key = nearKey(), spec = s.spec;
      const on = s.level === 'municipal' && Boolean(s.country) && Boolean(spec) && !s.loading && Boolean(tiles) && C.outputAvailable(s.output, 'municipal');
      const want = on ? countriesInView(landBoxesById, camera(), width, height).filter(id => id !== s.country && entities.has(id) && !noMunicipal.has(id)).slice(0, NEAR_MAX) : [];
      for (const id of [...s.near.keys()]) if (!want.includes(id)) s.near.delete(id);
      showNear();
      // Two at a time, nearest first: the server reads one country at a time.
      const queue = want.filter(id => s.near.get(id)?.key !== key);
      const worker = async () => {
        while (queue.length) {
          const id = queue.shift();
          const loaded = await loadNear(id, spec).catch(() => null);
          if (run !== nearRun) return;
          if (loaded) { s.near.set(id, {key, ...loaded}); showNear(); }
        }
      };
      await Promise.all([worker(), worker()]);
    }
    // Hand the shown neighbours to the tile layer and redraw what depends on them.
    // One waiting to be reloaded keeps its loaded squares but is not drawn.
    function nearLayers() {
      tiles?.setNeighbours([...s.near].filter(([id]) => id !== s.country).map(([id, n]) => ({key: id, tileset: n.tileset})));
      s.nearCount = nearList().length;
    }
    function showNear() { nearLayers(); paintTiles(); paint(); drawMunicipalSymbols(); legend(); }
    const symbolStyle = () => s.style === 'symbols' || s.style === 'composition';
    const specNow = () => C.resolve(s.output, s.unit, s.level);
    function statsOf(row) { return row ? row.stats : null; }

    // ---------- camera ----------
    // At the world and country levels the frame takes the world view's shape,
    // so no empty ocean is left under South America; any spare height goes
    // below the key. At the municipal level it fills the space, as a country
    // can be tall. Returns whether the frame changed.
    function shape() {
      if (!stage) return false;
      const fit = s.level !== 'municipal' || !s.country, was = stage.classList.contains('is-world-shaped'), last = stage.style.getPropertyValue('--world-height');
      stage.classList.toggle('is-world-shaped', fit);
      const h = fit && chart.clientWidth ? worldHeight(chart.clientWidth, overlays(false)) : null;
      if (h) stage.style.setProperty('--world-height', h + 'px');
      return was !== fit || (h ? h + 'px' : last) !== last;
    }
    function measure() {
      shape();
      const w = Math.max(1, chart.clientWidth), h = Math.max(1, chart.clientHeight), changed = w !== width || h !== height;
      width = w; height = h; base = fitBounds(WORLD, width, height, 8) || {scale: width / TAU, tx: width / 2, ty: height / 2};
      return changed;
    }
    const camera = () => cameraOf(base, transform);
    // What floats over the map, in map pixels. The legend is in the page flow
    // under the map on phones, so it only counts while it is absolute.
    function overlays(withCard = true) {
      const area = chart.getBoundingClientRect(), boxes = [];
      for (const el of [$('map-legend'), $('map-attribution-line'), stage?.querySelector('.map-tools')]) {
        if (!el || el.hidden || !el.offsetParent || getComputedStyle(el).position !== 'absolute') continue;
        const r = el.getBoundingClientRect();
        if (r.width && r.height) boxes.push({x0: r.left - area.left, x1: r.right - area.left, y0: r.top - area.top, y1: r.bottom - area.top});
      }
      // A place's card counts too, as a strip down the left side.
      const card = withCard && cardStrip();
      if (card) boxes.push(card);
      return boxes;
    }
    function viewFor(bounds, padding = 36, align = 'middle') {
      const target = fitClear(bounds, width, height, padding, overlays(), 8, align);
      if (!target) return d3.zoomIdentity;
      let t = transformFor(base, target);
      // The world view sets how far out anyone can zoom.
      if (bounds === WORLD) { minK = Math.min(.8, t.k); zoom?.scaleExtent([minK, maxZoom()]); }
      const k = Math.max(minK, Math.min(t.k, maxZoom()));
      if (k !== t.k) {
        // Keep the place centred in its clear area when the zoom is capped.
        const scale = base.scale * k, r = scale / target.scale;
        t = transformFor(base, {scale, tx: target.cx - (target.cx - target.tx) * r, ty: target.cy - (target.cy - target.ty) * r});
      }
      const view = d3.zoomIdentity.translate(t.x, t.y).scale(t.k);
      view.fit = {bounds, padding, align};
      return view;
    }
    // The world sits at the top of the frame, so any spare height goes to the
    // empty ocean in the south (where the legend is), not back to the Arctic.
    const worldView = () => viewFor(WORLD, 8, 'top');
    function maxZoom() { return Math.max(1, 6e7 / base.scale); }
    function flyTo(t, instant) {
      if (!svg) return;
      fitted = t.fit ? {...t.fit, view: t} : null;
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      (instant || reduced ? svg : svg.transition().duration(650)).call(zoom.transform, t);
    }
    // Fit the last fitted place again, for a new map size or legend size.
    function refit(instant) {
      if (!fitted || !svg || !chart.clientWidth || !chart.clientHeight) return;
      const view = viewFor(fitted.bounds, fitted.padding, fitted.align), last = fitted.view || transform;
      if (Math.abs(view.k - last.k) < 1e-3 * last.k && Math.hypot(view.x - last.x, view.y - last.y) < 1) return;
      flyTo(view, instant || firstFit);
      firstFit = false;
    }
    function featuresFor(ids) { return ids.flatMap(id => featuresById.get(id) || []); }
    function boundsForIds(ids) { const f = featuresFor(ids); return f.length ? boundsOf(f, d3) : null; }

    // ---------- drawing ----------
    const mercatorFor = cam => viewMercator(d3, cam, width);
    function projection(cam) {
      const p = mercatorFor(cam);
      // Clip far-off shapes when zoomed in, so paths stay small and precise.
      if (cam.scale > base.scale * 4) p.clipExtent([[-width, -height], [2 * width, 2 * height]]);
      return p;
    }
    function build() {
      chart.replaceChildren();
      basemapHost = document.createElement('div'); basemapHost.className = 'map-basemap'; basemapHost.setAttribute('aria-hidden', 'true');
      tileHost = document.createElement('div'); tileHost.className = 'map-tiles-host';
      labelHost = document.createElement('div'); labelHost.className = 'map-basemap map-labels'; labelHost.setAttribute('aria-hidden', 'true');
      chart.append(basemapHost);
      svg = d3.select(chart).append('svg').attr('class', 'world-map-svg').attr('role', 'application').attr('tabindex', 0)
        .attr('aria-label', 'Map. Drag to pan, use the mouse wheel or the plus and minus buttons to zoom, click a place to zoom to it. Use Search to find a place by name.');
      // Municipal tiles sit above the coarse Natural Earth countries, so those
      // outlines never cross the detailed coastline. Pointer events still reach
      // the SVG underneath (the tile layer ignores them).
      chart.append(tileHost, labelHost);
      const defs = svg.append('defs'), pattern = defs.append('pattern').attr('id', 'map-missing').attr('width', 6).attr('height', 6).attr('patternUnits', 'userSpaceOnUse');
      pattern.append('rect').attr('width', 6).attr('height', 6).attr('fill', '#eceeea');
      pattern.append('path').attr('d', 'M-1,1l2,-2M0,6l6,-6M5,7l2,-2').attr('stroke', '#c2c7c0').attr('stroke-width', .8);
      root = svg.append('g').attr('class', 'map-root');
      countryLayer = root.append('g').attr('class', 'map-countries');
      // A second drawing over the municipal squares, in the same coordinates
      // as the countries (its group moves with theirs). Pointer events pass
      // through to the countries underneath.
      overlay = d3.create('svg').attr('class', 'map-overlay-svg').attr('aria-hidden', 'true');
      tileHost.after(overlay.node());
      overlayRoot = overlay.append('g').attr('class', 'map-root');
      waterLayer = overlayRoot.append('g').attr('class', 'map-water');
      borderLayer = overlayRoot.append('g').attr('class', 'map-borders');
      outlineLayer = overlayRoot.append('g').attr('class', 'map-outlines');
      symbolLayer = overlayRoot.append('g').attr('class', 'map-symbols');
      // Relief lies over the colours and the sea, under lakes, rivers and outlines.
      reliefHost = document.createElement('div'); reliefHost.className = 'map-relief'; reliefHost.setAttribute('aria-hidden', 'true');
      overlay.node().before(reliefHost);
      // Street's roads: above the colours, lakes and outlines, under circles, pies and place names.
      roadsHost = document.createElement('div'); roadsHost.className = 'map-basemap map-roads'; roadsHost.setAttribute('aria-hidden', 'true');
      overlay.node().after(roadsHost);
      relief = window.SPOTRelief?.create({container: reliefHost, view: () => base && width ? {camera: camera(), width, height} : null}) || null;
      // Municipal circles and pies: a canvas above the tiles and the country
      // layer, below place names. Pointer events pass through to the SVG.
      symbolHost = document.createElement('div'); symbolHost.className = 'map-symbols-host'; symbolHost.setAttribute('aria-hidden', 'true');
      symbolCanvas = document.createElement('canvas'); symbolHost.append(symbolCanvas); labelHost.before(symbolHost);
      zoom = d3.zoom().scaleExtent([minK, maxZoom()]).clickDistance(4)
        .filter(event => !event.button && (event.type === 'wheel' || !event.ctrlKey))
        .wheelDelta(event => -event.deltaY * (event.deltaMode === 1 ? .05 : event.deltaMode ? 1 : .002) * 1.6)
        .on('zoom', event => { transform = event.transform; if (event.sourceEvent) fitted = null; schedule(); clearTimeout(settleTimer); settleTimer = setTimeout(settle, 140); if (!s.pinned) hidePopup(); })
        .on('end', () => { clearTimeout(settleTimer); settleTimer = setTimeout(settle, 60); });
      svg.call(zoom).on('dblclick.zoom', null);
      svg.on('pointermove', hover).on('pointerleave', () => { if (!s.pinned) hidePopup(); setHover(null); });
      svg.on('click', click);
      svg.on('keydown', event => {
        if (event.target !== svg.node()) return;
        const keys = {'+': () => zoomBy(1.6), '=': () => zoomBy(1.6), '-': () => zoomBy(1 / 1.6), Home: goWorld, Escape: () => { unpin(); }, ArrowLeft: () => panBy(60, 0), ArrowRight: () => panBy(-60, 0), ArrowUp: () => panBy(0, 60), ArrowDown: () => panBy(0, -60)};
        if (keys[event.key]) { event.preventDefault(); keys[event.key](); }
      });
      if (window.SPOTMunicipalTiles) tiles = window.SPOTMunicipalTiles.create({container: tileHost, view: tileView,
        onIdle() { if (s.level === 'municipal') status(''); chart.setAttribute('aria-busy', 'false'); if (s.labels) { tones.clear(); schedule(); } },
        onError() { status('Some municipal map squares could not be loaded. They will retry.', true); chart.setAttribute('aria-busy', 'false'); },
        onStale(key) { if (key) { tilesets.delete(key); s.near.delete(key); scheduleNear(); } else { tilesets.delete(s.country); refresh(); } }});
    }
    function drawCountries() {
      if (!geometry || !svg) return;
      rendered = camera();
      const path = d3.geoPath(projection(rendered));
      paths = countryLayer.selectAll('path').data(geometry.features).join('path').attr('class', 'map-country').attr('d', path)
        .attr('data-spot-id', f => f.properties?.spot_id || '');
      applyRelative();
      paint();
      drawWater();
      drawSymbols();
      cmp?.draw();
    }
    function applyRelative() {
      if (!rendered || !root) return;
      const cam = camera(), k = cam.scale / rendered.scale, move = `translate(${cam.tx - rendered.tx * k},${cam.ty - rendered.ty * k}) scale(${k})`;
      root.attr('transform', move); overlayRoot?.attr('transform', move);
      symbolLayer.selectAll('g.map-symbol').attr('transform', d => `translate(${d.point[0]},${d.point[1]}) scale(${1 / k})`);
      cmp?.relative();
    }
    function settle() {
      if (!rendered || !geometry) return;
      const cam = camera(), k = cam.scale / rendered.scale, shift = Math.hypot(cam.tx - rendered.tx * k, cam.ty - rendered.ty * k);
      if (k > 1.8 || k < .55 || (cam.scale > base.scale * 4 && shift > width * .6)) drawCountries();
      else if (waterStale()) drawWater();
      if (s.level === 'municipal' && s.country) scheduleNear();
      updateButtons();
    }
    function schedule() {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => { frame = null; applyRelative(); drawBasemap(); tiles?.update(); drawMunicipalSymbols(); });
    }
    function tileView() {
      if (s.level !== 'municipal' || !base || !width) return null;
      return {camera: camera(), width, height, bounds: s.municipal?.bounds || s.tileset?.bounds};
    }

    // Street and Satellite: Esri raster tiles under the map, and Street's roads
    // over it. Tiles of the last zoom stay under the new ones until those have
    // loaded, so zooming never flashes the sea through, and a zoom or a flight
    // asks for tiles only once it rests on a level, not at every level it passes
    // through.
    const basemapTiles = new Map(), roadTiles = new Map();
    let basemapFrame = null, basemapZoom = null, basemapSince = 0, basemapTimer = null;
    const redrawBasemap = () => { if (basemapFrame === null) basemapFrame = requestAnimationFrame(() => { basemapFrame = null; drawBasemap(); }); };
    const lookNow = () => LOOKS[s.look] || LOOKS.plain;
    const colourStrength = () => s.colour ?? lookNow().colour ?? 1;
    function drawBasemap() {
      const look = lookNow(), raster = !!look.url;
      if (basemapHost) {
        const cam = camera(), world = cam.scale * TAU, now = performance.now();
        const view = {world, left: cam.tx - Math.PI * cam.scale, top: cam.ty - Math.PI * cam.scale, zoom: Math.max(0, Math.round(Math.log2(world / 256))), now};
        const z = raster ? Math.min(Math.max(look.max, look.roadsMax || 0), view.zoom) : null;
        if (z !== basemapZoom) { basemapZoom = z; basemapSince = now; clearTimeout(basemapTimer); if (raster) basemapTimer = setTimeout(redrawBasemap, 170); }
        layTiles(basemapHost, basemapTiles, raster ? look.url : null, look.max, s.look + '/', view);
        if (roadsHost) layTiles(roadsHost, roadTiles, look.roads || null, look.roadsMax, 'roads/', view);
      }
      chart.classList.toggle('has-basemap', raster);
      chart.dataset.look = s.look; chart.dataset.labels = s.labels ? 'on' : 'off';
      chart.style.setProperty('--map-colour', String(colourStrength()));
      chart.style.setProperty('--map-relief', String(s.look === 'relief' ? colourStrength() : 1));
      relief?.show(s.look === 'relief');
      relief?.update();
      drawLabels();
    }
    // One layer of Web Mercator tiles (url + z/y/x) as images in host, cached in
    // store under keys that start with prefix; url null empties it.
    function layTiles(host, store, url, max, prefix, v) {
      host.hidden = !url;
      const place = t => { const size = v.world / 2 ** t.z; t.img.style.cssText = `left:${v.left + t.x * size}px;top:${v.top + t.y * size}px;width:${size + .5}px;height:${size + .5}px`; };
      const settled = v.now - basemapSince > 150 || ![...store.keys()].some(key => key.startsWith(prefix)), wanted = new Set();
      if (url && settled) {
        const z = Math.min(max, v.zoom), n = 2 ** z, size = v.world / n;
        const x0 = Math.floor((0 - v.left) / size), x1 = Math.floor((width - v.left) / size), y0 = Math.max(0, Math.floor((0 - v.top) / size)), y1 = Math.min(n - 1, Math.floor((height - v.top) / size));
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
          const wx = ((x % n) + n) % n, key = prefix + z + '/' + x + '/' + y;
          wanted.add(key);
          let tile = store.get(key);
          if (!tile) {
            const img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.draggable = false;
            tile = {img, z, x, y, done: false};
            img.onload = img.onerror = () => { tile.done = true; redrawBasemap(); };
            img.src = url + z + '/' + y + '/' + wx;
            store.set(key, tile); host.append(img);
          }
          place(tile);
        }
      }
      const waiting = !settled || [...wanted].some(key => !store.get(key).done);
      for (const [key, tile] of store) {
        if (wanted.has(key)) continue;
        const sameLook = key.startsWith(prefix), size = v.world / 2 ** tile.z, x = v.left + tile.x * size, y = v.top + tile.y * size;
        if (url && waiting && sameLook && tile.done && x < width && y < height && x + size > 0 && y + size > 0) place(tile);
        else { tile.img.remove(); store.delete(key); }
      }
    }

    // Optional place names, drawn here rather than taken from map tiles: the
    // points go through the map's own projection, so names sit on their places
    // and line up with the shapes, and text is drawn at the screen's resolution
    // at every zoom. Natural Earth (public domain) gives the country label points
    // and populated places with a suggested zoom; municipal maps also name their
    // own units at the label points used for circles. Labels are placed in
    // priority order, skipping any that would overlap one already drawn.
    const LABEL_INK = '#16273a', LABEL_HALO = 'rgba(255,255,255,.88)';
    const LABEL_FONTS = {country: '600 11px Poppins, system-ui, sans-serif', capital: '600 13px Poppins, system-ui, sans-serif', city: '400 12px Poppins, system-ui, sans-serif', unit: '400 11px Poppins, system-ui, sans-serif'};
    let places = null, placesLoading = null, unitLabels = null, labelCanvas = null, labelsShown = false;
    const labelWidths = new Map();
    function loadPlaces() {
      if (placesLoading) return;
      placesLoading = json('/static/assets/map_places.json').then(data => {
        const prepare = list => list.map(([name, lon, lat, low, extra]) => ({name, X: lon * RAD, Y: mercatorY(lat), low, extra}));
        places = {countries: prepare(data.countries.filter(([name]) => name !== NOT_DRAWN.name)), places: prepare(data.places)};
        document.fonts?.ready.then(() => { labelWidths.clear(); schedule(); });
        schedule();
      }).catch(() => { placesLoading = null; });
    }
    function loadUnitLabels() {
      const country = s.country, rows = s.municipalRows;
      if (!country || !rows || unitLabels?.country === country && unitLabels.rows === rows) return;
      unitLabels = {country, rows, items: []};
      anchorsFor(country).then(payload => {
        if (unitLabels?.country !== country || !payload?.available) return;
        const items = [];
        for (const row of rows.values()) {
          const point = payload.anchors?.[row.id];
          if (row.name && !/^n\.a\./i.test(row.name) && Array.isArray(point) && point.every(finite)) items.push({name: row.name, X: point[0] * RAD, Y: mercatorY(point[1]), population: finite(row.population) ? row.population : 0});
        }
        unitLabels.items = items.sort((a, b) => b.population - a.population);
        schedule();
      });
    }
    function textWidth(ctx, kind, text) {
      const key = kind + '|' + text;
      if (!labelWidths.has(key)) labelWidths.set(key, ctx.measureText(text).width);
      return labelWidths.get(key);
    }
    // A name over a dark fill is drawn white on a dark halo, otherwise dark on
    // a white halo. The fill under a place moves with it, so each sample is
    // kept until the colours change or more municipal squares finish loading.
    const tones = new Map();
    let tileColour = null;
    const luminance = (r, g, b) => [r, g, b].reduce((sum, v, i) => { v /= 255; return sum + [.2126, .7152, .0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); }, 0);
    function toneAt(key, x, y, area) {
      if (tones.has(key)) return tones.get(key);
      let rgb = null, known = true;
      const unit = municipalAt(x, y), look = lookNow(), o = look.url ? colourStrength() : 1, under = look.under ?? 214;
      if (unit && tileColour) { rgb = tileColour(unit.row); if (rgb && o < 1) rgb = rgb.map(v => v * o + under * (1 - o)); }
      else {
        const el = document.elementFromPoint(area.left + x, area.top + y);
        if (!el || !chart.contains(el)) known = false;
        else if (el.classList?.contains('map-country')) {
          const style = getComputedStyle(el), c = d3.rgb(style.fill), fo = Number(style.fillOpacity);
          if (c && Number.isFinite(c.r) && fo > 0) rgb = [c.r, c.g, c.b].map(v => v * fo + under * (1 - fo));
        }
      }
      const tone = rgb && luminance(...rgb) < .225 ? 'dark' : 'light';
      if (known) tones.set(key, tone);
      return tone;
    }
    function drawLabels() {
      if (!labelHost) return;
      labelHost.hidden = !s.labels;
      if (!labelCanvas || labelCanvas.parentNode !== labelHost) { labelCanvas = document.createElement('canvas'); labelHost.replaceChildren(labelCanvas); }
      const ratio = window.devicePixelRatio || 1, W = Math.max(1, Math.round(width * ratio)), H = Math.max(1, Math.round(height * ratio));
      if (!s.labels) { if (labelsShown) { labelCanvas.getContext('2d').clearRect(0, 0, labelCanvas.width, labelCanvas.height); labelsShown = false; } return; }
      if (!places) { loadPlaces(); return; }
      if (s.level === 'municipal') loadUnitLabels();
      if (labelCanvas.width !== W || labelCanvas.height !== H) { labelCanvas.width = W; labelCanvas.height = H; }
      const ctx = labelCanvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineJoin = 'round'; ctx.textBaseline = 'middle'; labelsShown = true;
      const cam = camera(), z = Math.log2(cam.scale * TAU / 256), boxes = [], named = new Map(), pad = 2;
      const free = b => b.x0 >= 2 && b.y0 >= 2 && b.x1 <= width - 2 && b.y1 <= height - 2 && !boxes.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
      // Each name in the world copy nearest the view, which matters across the date line.
      const mid = (width / 2 - cam.tx) / cam.scale, at = item => [cam.tx + cam.scale * (item.X + TAU * Math.round((mid - item.X) / TAU)), cam.ty + cam.scale * item.Y];
      // Keep names out from under the legend, the tools and the credit line.
      const area = chart.getBoundingClientRect();
      for (const el of [$('map-legend'), $('map-attribution-line'), stage?.querySelector('.map-tools')]) {
        const r = el && !el.hidden && el.offsetParent ? el.getBoundingClientRect() : null;
        if (r && r.width) boxes.push({x0: r.left - area.left - 2, x1: r.right - area.left + 2, y0: r.top - area.top - 2, y1: r.bottom - area.top + 2});
      }
      const write = (text, x, y, align, fill, tone) => {
        const dark = tone === 'dark';
        ctx.textAlign = align; ctx.strokeStyle = dark ? 'rgba(22,39,58,.72)' : LABEL_HALO; ctx.lineWidth = 2.6; ctx.strokeText(text, x, y);
        ctx.fillStyle = dark ? '#fff' : fill; ctx.fillText(text, x, y);
      };
      // Towns and cities, with a dot on the place and the name beside it.
      const placeLabel = item => {
        const [x, y] = at(item);
        if (x < -40 || y < -20 || x > width + 40 || y > height + 20) return;
        const capital = item.extra === 1, kind = capital ? 'capital' : 'city', r = capital ? 3.2 : 2.4;
        ctx.font = LABEL_FONTS[kind];
        const w = textWidth(ctx, kind, item.name), h = capital ? 17 : 15, dot = {x0: x - r - 1, x1: x + r + 1, y0: y - r - 1, y1: y + r + 1};
        if (!free(dot)) return;
        const spots = [[x + r + 4, y, 'left', x + r + 2, x + r + 6 + w], [x - r - 4, y, 'right', x - r - 6 - w, x - r - 2],
          [x, y - r - h / 2 - 1, 'center', x - w / 2 - pad, x + w / 2 + pad], [x, y + r + h / 2 + 1, 'center', x - w / 2 - pad, x + w / 2 + pad]];
        for (const [tx, ty, align, x0, x1] of spots) {
          const box = {x0, x1, y0: ty - h / 2, y1: ty + h / 2};
          if (!free(box)) continue;
          boxes.push(box, dot); named.set(item.name.toLowerCase(), [x, y]);
          ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
          ctx.fillStyle = capital ? '#fff' : LABEL_INK; ctx.fill(); ctx.lineWidth = capital ? 1.6 : 1.2; ctx.strokeStyle = capital ? LABEL_INK : '#fff'; ctx.stroke();
          if (capital) { ctx.beginPath(); ctx.arc(x, y, 1.2, 0, TAU); ctx.fillStyle = LABEL_INK; ctx.fill(); }
          // Judge the ground under the middle of the name, which may be sea beside a coastal town.
          write(item.name, tx, ty, align, LABEL_INK, toneAt(`${item.X},${item.Y},${align},${ty > y ? 1 : ty < y ? -1 : 0}`, (x0 + x1) / 2, ty, area));
          return;
        }
      };
      const shown = item => item.low <= z + 1;
      // National capitals first, then country names (spaced capitals, between
      // their suggested zooms), then other towns and cities.
      for (const item of places.places) { if (!shown(item)) break; if (item.extra === 1) placeLabel(item); }
      ctx.font = LABEL_FONTS.country; if ('letterSpacing' in ctx) ctx.letterSpacing = '1.2px';
      for (const item of places.countries) {
        if (z < item.low - .5 || z > item.extra + .5) continue;
        const [x, y] = at(item), text = item.name.toUpperCase(), w = textWidth(ctx, 'country', text);
        const box = {x0: x - w / 2 - pad, x1: x + w / 2 + pad, y0: y - 8, y1: y + 8};
        if (!free(box)) continue;
        boxes.push(box); write(text, x, y, 'center', '#3b4b5c', toneAt(item, x, y, area));
      }
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      for (const item of places.places) { if (!shown(item)) break; if (item.extra !== 1) placeLabel(item); }
      // Municipal unit names, largest population first, centred on the unit,
      // skipping a unit named like a town just labelled beside it.
      if (s.level === 'municipal' && unitLabels?.country === s.country) {
        ctx.font = LABEL_FONTS.unit;
        for (const item of unitLabels.items) {
          const [x, y] = at(item);
          if (x < 0 || y < 0 || x > width || y > height) continue;
          const twin = named.get(item.name.toLowerCase());
          if (twin && Math.hypot(twin[0] - x, twin[1] - y) < 160) continue;
          // A wider margin than towns get keeps the area names sparse over the colours.
          const w = textWidth(ctx, 'unit', item.name), box = {x0: x - w / 2 - 30, x1: x + w / 2 + 30, y0: y - 22, y1: y + 22};
          if (!free(box)) continue;
          boxes.push({x0: box.x0 + 28, x1: box.x1 - 28, y0: box.y0 + 14, y1: box.y1 - 14}); write(item.name, x, y, 'center', '#46556a', toneAt(item, x, y, area));
        }
      }
    }

    // ---------- lakes and rivers ----------
    // Natural Earth lakes and rivers (water.js), drawn over the colours so
    // they show at every level: big ones on the world view, more as the map
    // zooms in, finer shapes once it is past WATER_DETAIL_Z. They are drawn in
    // the countries' coordinates, so they move with them while the map moves
    // and are drawn again when it settles. Rivers go under lakes, so a river's
    // end tucks under the shore.
    // Rivers are left off the world, region and big-country views (Ed, 5 Dec
    // 2026: they should only show close up). They fade in from zoom
    // RIVERS_FROM (about India filling the map, zoomed in once) to
    // RIVERS_FULL, joining a little after Natural Earth's suggested zoom
    // (RIVERS_EARLY); the largest (suggested zoom RIVERS_FLOOR) come first.
    const WATER_DETAIL_Z = 4.5, LAKES_EARLY = 1, RIVERS_EARLY = -.3, RIVERS_FLOOR = 2, RIVERS_FROM = 5.5, RIVERS_FULL = 6.8;
    const riverShow = z => { const u = Math.max(0, Math.min(1, (z - RIVERS_FROM) / (RIVERS_FULL - RIVERS_FROM))); return u * u * (3 - 2 * u); };
    // River width on screen, by Natural Earth's size rank (the largest first).
    // riverScale keeps them hairlines as they fade in and thickens them a
    // little only when zoomed right in.
    const RIVER_CLASSES = [{rank: 2, width: 1.1}, {rank: 4, width: .9}, {rank: 6, width: .75}, {rank: Infinity, width: .65}];
    const riverScale = z => Math.max(.5, Math.min(1.2, .5 + (z - 6) * .2));
    let water = null, waterLoading = false, waterDrawn = null, drawnLakes = [];
    const zoomOf = cam => Math.log2(cam.scale * TAU / 256);
    function loadWater() {
      if (water || waterLoading || !window.SPOTWater) return;
      waterLoading = true;
      window.SPOTWater.load().then(data => { water = data; drawWater(); }).catch(() => {}).finally(() => { waterLoading = false; });
    }
    // The part of the world between screen points (x0, y0) and (x1, y1) under
    // a camera, as one or two [west, south, east, north] boxes within ±180°.
    function boxBetween(cam, x0, y0, x1, y1) {
      const [w, s0] = invert(cam, x0, y1), [e, n] = invert(cam, x1, y0);
      return worldBoxes([w, Math.max(-85, s0), e, Math.min(85, n)]);
    }
    // The lakes or rivers to draw in any of the boxes (all of them with none), in their order.
    function pickIn(list, z, boxes, extra) {
      if (!boxes) return window.SPOTWater.pick(list, z, null, extra);
      const keep = new Set(boxes.flatMap(box => window.SPOTWater.pick(list, z, box, extra)));
      return list.filter(item => keep.has(item));
    }
    // Whether a municipal mark's point is in a drawn lake (a lake unit's own
    // point is), worked out once for each set of marks and lakes.
    let lakeMarks = null;
    function onLake(m) {
      if (!s.water || !drawnLakes.length) return false;
      if (!lakeMarks || lakeMarks.marks !== s.marks || lakeMarks.lakes !== drawnLakes) {
        const ids = new Set();
        for (const mark of s.marks) {
          const lon = ((mark.X / RAD + 180) % 360 + 360) % 360 - 180, lat = (2 * Math.atan(Math.exp(-mark.Y)) - Math.PI / 2) / RAD;
          if (drawnLakes.some(lake => inPolygon(lake, lon, lat))) ids.add(mark.id);
        }
        lakeMarks = {marks: s.marks, lakes: drawnLakes, ids};
      }
      return lakeMarks.ids.has(m.id);
    }
    // The lake under a screen point, if any lake is drawn there.
    function lakeAt(x, y) {
      if (!s.water || !drawnLakes.length) return null;
      const [lon, lat] = invert(camera(), x, y), wrapped = ((lon + 180) % 360 + 360) % 360 - 180;
      return drawnLakes.find(lake => inPolygon(lake, wrapped, lat)) || null;
    }
    function waterStale() {
      if (!s.water || !waterDrawn) return Boolean(s.water && water);
      return waterDrawn.rendered !== rendered || Math.abs(zoomOf(camera()) - waterDrawn.z) >= .25;
    }
    function drawWater() {
      if (!waterLayer) return;
      waterLayer.attr('display', s.water ? null : 'none');
      if (!s.water || !rendered || !base) return;
      if (!water) { loadWater(); return; }
      const SW = window.SPOTWater, cam = camera(), z = zoomOf(cam);
      // Zoomed in, the countries are clipped to three screens round the view
      // (projection()); the water keeps to the same area.
      const clipped = rendered.scale > base.scale * 4, reach = clipped ? boxBetween(rendered, -width, -height, 2 * width, 2 * height) : null;
      let lakes = water.lakes, rivers = water.rivers;
      if (z >= WATER_DETAIL_Z && water.detail) {
        const view = boxBetween(cam, -width * .25, -height * .25, width * 1.25, height * 1.25);
        if (view.every(box => SW.hasDetail(box, water.detail))) { const d = SW.detail(); lakes = [...d.lakes.values()]; rivers = [...d.rivers.values()]; }
        // Until the finer squares arrive, the world's lakes and rivers stand in.
        else Promise.all(view.map(box => SW.loadDetail(box, water.detail))).then(fresh => { if (fresh.some(Boolean) && s.water) drawWater(); });
      }
      lakes = drawnLakes = pickIn(lakes, z, reach, LAKES_EARLY);
      const show = riverShow(z);
      rivers = show > 0 ? pickIn(rivers, Math.max(RIVERS_FLOOR, z + RIVERS_EARLY), reach) : [];
      const path = d3.geoPath(projection(rendered)).digits(1), geometries = list => ({type: 'GeometryCollection', geometries: list.map(item => item.geometry)});
      const grow = riverScale(z);
      const parts = RIVER_CLASSES.map((c, i) => ({key: 'river-' + i, kind: 'river', width: c.width * grow, opacity: show,
        d: path(geometries(rivers.filter(r => r.rank <= c.rank && (i === 0 || r.rank > RIVER_CLASSES[i - 1].rank)))) || ''}));
      parts.push({key: 'lakes', kind: 'lakes', d: path(geometries(lakes)) || ''});
      waterLayer.selectAll('path').data(parts, p => p.key).join('path')
        .attr('class', p => p.kind === 'lakes' ? 'map-lakes' : 'map-river').attr('d', p => p.d)
        .attr('stroke-width', p => p.width ?? null).attr('opacity', p => p.kind === 'river' && p.opacity < 1 ? p.opacity.toFixed(2) : null);
      waterDrawn = {rendered, z};
    }
    // The hovered, chosen and active countries' outlines, drawn again over the
    // lakes and rivers so a lake never breaks an outline.
    const OUTLINES = ['active', 'hover', 'selected'];
    function drawOutlines() {
      if (!outlineLayer || !paths) return;
      drawBorders();
      const nodes = paths.nodes().filter(n => !n.classList.contains('map-country-tiled') && OUTLINES.some(c => n.classList.contains('map-country-' + c)));
      outlineLayer.selectAll('path').data(nodes).join('path').attr('d', n => n.getAttribute('d'))
        .attr('class', n => 'map-outline ' + OUTLINES.filter(c => n.classList.contains('map-country-' + c)).map(c => 'map-outline-' + c).join(' '));
    }

    // At Municipalities, the national borders of the countries whose
    // municipalities show, over the areas, so each country's edge is clear.
    function drawBorders() {
      if (!borderLayer || !rendered) return;
      const shown = new Set(s.level === 'municipal' && s.country ? [...(s.tileset?.available ? [s.country] : []), ...nearList().map(([id]) => id)] : []);
      if (shown.size && !borderLines && geometry) borderLines = landBorders(geometry.features);
      const lines = shown.size && borderLines ? borderLines.filter(b => b.ids.some(id => shown.has(id))).map(b => b.line) : [];
      const drawn = [...shown].sort().join() + '|' + rendered.scale + '|' + rendered.tx + '|' + rendered.ty;
      if (drawn === bordersDrawn) return;
      bordersDrawn = drawn;
      borderLayer.selectAll('path').data(lines.length ? [lines] : []).join('path').attr('class', 'map-border-national')
        .attr('d', l => d3.geoPath(projection(rendered))({type: 'MultiLineString', coordinates: l}));
    }

    // ---------- colours ----------
    function colourOf(row) {
      if (!row) return null;
      if (s.style === 'bivariate' && s.level !== 'municipal') {
        const x = classIndex(row.extra?.coverage, s.extra.xBounds), y = classIndex(row.extra?.perPerson, s.extra.yBounds);
        return x == null || y == null ? 'url(#map-missing)' : BIVARIATE[y][x];
      }
      if (s.style === 'symbols' || s.style === 'composition') return '#eef0ec';
      const v = row.stats?.mean;
      return valueColour(v, s.scale, ramp) || 'url(#map-missing)';
    }
    function rowForFeature(feature) {
      const id = feature.properties?.spot_id;
      if (!id) return null;
      if (s.level === 'regional') return s.byId.get(s.memberOf?.get(id));
      if (s.level === 'national') return s.byId.get(id);
      return s.countryRows?.get(id) || null;
    }
    function paint() {
      tones.clear();
      if (!paths) return;
      const inFocus = id => !s.focus || s.focus.members.includes(id);
      paths.attr('fill', f => {
        const id = f.properties?.spot_id;
        if (!id) return '#e6e8e4';
        if (s.level === 'municipal') return (id === s.country && s.tileset?.available) || nearShown(id) ? 'none' : id === s.country ? '#e2e5e0' : '#e6e8e4';
        if (s.level === 'national' && !inFocus(id)) return '#e6e8e4';
        return colourOf(rowForFeature(f)) || '#e6e8e4';
      }).classed('map-country-outside', f => s.level === 'national' && s.focus && !inFocus(f.properties?.spot_id))
        .classed('map-country-active', f => s.level === 'municipal' && Boolean(s.country) && f.properties?.spot_id === s.country)
        // The tiles draw this country's own coastline and borders; a second,
        // coarser outline would sit offset from them.
        .classed('map-country-tiled', f => s.level === 'municipal' && Boolean(s.country) && ((f.properties?.spot_id === s.country && Boolean(s.tileset?.available)) || nearShown(f.properties?.spot_id)))
        .classed('map-country-selected', f => isSelected(f.properties?.spot_id));
      paths.filter(f => isSelected(f.properties?.spot_id)).raise();
      drawOutlines();
      cmp?.paint();
    }
    function isSelected(id) {
      if (!id || !s.selected) return false;
      if (s.level === 'regional') return s.selected.kind === 'group' ? s.memberOf?.get(id) === s.selected.id : s.selected.kind === 'country' && s.selected.id === id;
      return s.level === 'national' && (s.selected.kind === 'country' ? s.selected.id : s.selected.kind === 'municipality' ? s.selected.country : null) === id;
    }
    // Redrawn every frame while panning or zooming: Brazil's 5,504 marks take
    // a few milliseconds on canvas, whereas as many SVG nodes would not keep up.
    function drawMunicipalSymbols() {
      // Neighbours' marks first, sized on the chosen country's scale; its own on top.
      const all = s.level === 'municipal' && symbolStyle() ? [...nearList().flatMap(([, n]) => n.marks), ...(s.marks || [])] : [];
      const wanted = all.length > 0 && Boolean(base);
      if (!symbolCanvas || (!wanted && !symbolsShown)) return;
      const ratio = window.devicePixelRatio || 1, W = Math.max(1, Math.round(width * ratio)), H = Math.max(1, Math.round(height * ratio));
      if (symbolCanvas.width !== W || symbolCanvas.height !== H) { symbolCanvas.width = W; symbolCanvas.height = H; }
      const ctx = symbolCanvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
      drawnMarks = []; symbolsShown = wanted;
      if (!wanted) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const cam = camera(), fit = fitBounds(s.municipal?.bounds || s.tileset?.bounds, width, height, 36);
      const grow = zoomGrowth(cam.scale, fit?.scale), pies = s.style === 'composition';
      const selectedId = s.selected?.kind === 'municipality' ? s.selected.id : null;
      let selected = null;
      if (pies && !missingFill) {
        const tile = document.createElement('canvas'), g = tile.getContext('2d'); tile.width = tile.height = 6;
        g.fillStyle = '#eceeea'; g.fillRect(0, 0, 6, 6); g.strokeStyle = '#c2c7c0'; g.lineWidth = .8;
        g.beginPath(); g.moveTo(-1, 1); g.lineTo(1, -1); g.moveTo(0, 6); g.lineTo(6, 0); g.moveTo(5, 7); g.lineTo(7, 5); g.stroke();
        missingFill = ctx.createPattern(tile, 'repeat');
      }
      const circleFill = d3.color(C.BRAND.magenta).copy({opacity: .62}).toString();
      ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff';
      for (const m of all) {
        const r = symbolRadius(m.value, s.marksMax, s.size, width) * grow;
        if (!(r >= .4)) continue;
        const x = cam.tx + cam.scale * m.X, y = cam.ty + cam.scale * m.Y;
        if (x + r < 0 || y + r < 0 || x - r > width || y - r > height) continue;
        if (onLake(m)) continue;
        const mark = {x, y, r, row: m.row, country: m.country}; drawnMarks.push(mark);
        if (m.id === selectedId) selected = mark;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
        if (pies) {
          if (m.wedges === undefined) m.wedges = pieWedges(m.row.extra?.debris, m.row.extra?.burned);
          const wedges = m.wedges;
          if (!wedges) { ctx.fillStyle = missingFill; ctx.fill(); }
          else if (wedges.length === 1) { ctx.fillStyle = wedges[0].colour; ctx.fill(); }
          else if (r < 2.5) {
            // Too small to read as a pie: one dot in the two colours' mix.
            m.blend ||= d3.interpolateRgb(DEBRIS, BURNED)((wedges[1].end - wedges[1].start) / TAU);
            ctx.fillStyle = m.blend; ctx.fill();
          } else {
            // Burned fills the disc; the debris wedge is laid over it.
            const w = wedges[0];
            ctx.fillStyle = BURNED; ctx.fill();
            ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, w.start, w.end); ctx.closePath(); ctx.fillStyle = w.colour; ctx.fill();
            if (r >= 4) { ctx.beginPath(); ctx.moveTo(x + r * Math.cos(w.start), y + r * Math.sin(w.start)); ctx.lineTo(x, y); ctx.lineTo(x + r * Math.cos(w.end), y + r * Math.sin(w.end)); ctx.lineWidth = .5; ctx.stroke(); }
            ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
          }
        } else { ctx.fillStyle = circleFill; ctx.fill(); }
        if (r >= 2) { ctx.lineWidth = r >= 4 ? 1 : .6; ctx.stroke(); }
      }
      if (selected) {
        ctx.beginPath(); ctx.arc(selected.x, selected.y, Math.max(selected.r, 3), 0, TAU);
        ctx.strokeStyle = getComputedStyle(chart).getPropertyValue('--ink').trim() || '#232a33'; ctx.lineWidth = 2.4; ctx.stroke();
      }
    }
    function drawSymbols() {
      drawMunicipalSymbols();
      if (!symbolLayer) return;
      symbolLayer.selectAll('*').remove();
      if (!rendered || s.level === 'municipal' || (s.style !== 'symbols' && s.style !== 'composition')) return;
      const p = projection(rendered), list = [];
      for (const anchor of anchors) {
        const id = s.level === 'regional' ? s.memberOf?.get(anchor.id) : anchor.id;
        const row = s.byId.get(id);
        if (!row || list.some(item => item.row === row)) continue;
        if (s.level === 'national' && s.focus && !s.focus.members.includes(id)) continue;
        const point = p(anchor.location); if (!point || !point.every(finite)) continue;
        list.push({id, row, point});
      }
      const max = Math.max(0, ...list.map(d => d.row.stats.mean).filter(finite)), k = camera().scale / rendered.scale;
      list.sort((a, b) => (b.row.stats.mean || 0) - (a.row.stats.mean || 0));
      const marks = symbolLayer.selectAll('g').data(list).join('g').attr('class', 'map-symbol').attr('transform', d => `translate(${d.point[0]},${d.point[1]}) scale(${1 / k})`);
      marks.each(function (d) {
        const mark = d3.select(this), r = symbolRadius(d.row.stats.mean, max, s.size, width);
        if (!finite(d.row.stats.mean)) { mark.append('path').attr('d', 'M-3,-3L3,3M-3,3L3,-3').attr('stroke', '#7d837b').attr('stroke-width', 1.5); return; }
        if (r <= 0) { mark.append('circle').attr('r', 2.5).attr('fill', 'white').attr('stroke', '#7d837b'); return; }
        if (s.style === 'composition') {
          const debris = d.row.extra?.debris, burned = d.row.extra?.burned;
          if (!finite(debris) || !finite(burned) || debris < 0 || burned < 0) { mark.append('circle').attr('r', r).attr('fill', 'url(#map-missing)'); return; }
          const arcs = d3.pie().sort(null).value(x => x.value)([{value: debris, colour: DEBRIS}, {value: burned, colour: BURNED}]);
          mark.selectAll('path').data(arcs).join('path').attr('d', d3.arc().innerRadius(0).outerRadius(r)).attr('fill', a => a.data.colour).attr('stroke', '#fff').attr('stroke-width', .5);
        } else mark.append('circle').attr('r', r).attr('fill', C.BRAND.magenta).attr('fill-opacity', .62);
        mark.append('circle').attr('class', 'map-symbol-outline').attr('r', r).attr('fill', 'none');
      });
      marks.classed('map-symbol-selected', d => s.selected && d.id === s.selected.id);
    }

    // ---------- legend ----------
    // A head (what is shown, with a button to fold the key away) and a body.
    function legendBox(box, title, sub, body) {
      const open = s.legendOpen !== false;
      box.classList.toggle('is-folded', !open);
      box.innerHTML = '<div class="legend-head"><strong class="legend-name">' + title + '</strong>' +
        '<button type="button" class="legend-toggle" aria-expanded="' + open + '" aria-controls="map-legend-body" aria-label="' + (open ? 'Hide' : 'Show') + ' the key" title="' + (open ? 'Hide' : 'Show') + ' the key">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></div>' +
        '<div class="legend-body" id="map-legend-body"' + (open ? '' : ' hidden') + '>' + (sub ? '<p class="legend-sub">' + sub + '</p>' : '') + body + '</div>';
    }
    function legend() {
      const box = $('map-legend'); if (!box) return;
      const parts = legendParts(s, C, ramp);
      if (!parts) { box.innerHTML = ''; return; }
      legendBox(box, parts.title, parts.sub, parts.body);
    }

    // ---------- popup ----------
    const popupCtx = () => ({s, C, cmp, entities, groupsById});
    function popupHTML(target, pinnedView) { return popupMarkup(target, pinnedView, popupCtx()); }
    function placePopup(x, y) {
      const w = popup.offsetWidth, h = popup.offsetHeight, sw = stage.clientWidth, sh = stage.clientHeight;
      popup.style.left = Math.max(8, Math.min(x + 16, sw - w - 8)) + 'px';
      popup.style.top = Math.max(8, Math.min(y + 14, sh - h - 8)) + 'px';
    }
    function showPopup(target, x, y) {
      popup.innerHTML = popupHTML(target, false); popup.hidden = false; popup.classList.remove('pinned'); placePopup(x, y);
    }
    function hidePopup() { if (!s.pinned) popup.hidden = true; }
    // A clicked place's card docks in the map's top-left corner and the place
    // is framed, or moved, clear of it: a card beside the place covered it on
    // a laptop (Ed, 5 Dec 2026). On a phone the card sits under the map.
    function pin(target) {
      s.pinned = {...target, docked: true};
      popup.innerHTML = popupHTML(target, true); popup.hidden = false; popup.classList.add('pinned'); dockCard(); revealCard();
      popup.querySelector('.popup-close')?.addEventListener('click', unpin);
      popup.querySelector('.popup-profile')?.addEventListener('click', event => options.onProfile?.(event.currentTarget.dataset.profile));
      $('map-live').textContent = target.name + ': ' + (target.row ? popupWithUnit(target.stats?.mean, s.spec, C) : 'no released value') + ', ' + year + '.';
      const plastic = C.output(s.output).plastic && target.row;
      if (plastic || hasFacts(target)) showDetails(target, plastic);
    }
    function unpin() { s.pinned = null; popup.hidden = true; popup.classList.remove('pinned'); popup.style.maxHeight = ''; }
    const cardFloats = () => getComputedStyle(popup).position === 'absolute';
    // The card scrolls within the map's height, so it never covers the key.
    function dockCard() {
      if (!s.pinned) return;
      const floats = cardFloats();
      popup.style.left = popup.style.top = floats ? '8px' : '';
      popup.style.maxHeight = floats && chart.clientHeight ? Math.max(160, chart.clientHeight - 16) + 'px' : '';
    }
    // The card in map pixels, as a strip down the left side (it grows as its
    // details arrive); null when it does not float over the map.
    function cardStrip() {
      if (!s.pinned || popup.hidden || !popup.offsetParent || !cardFloats()) return null;
      const r = popup.getBoundingClientRect(), area = chart.getBoundingClientRect();
      if (!r.width || r.width > area.width * .45) return null;
      return {x0: r.left - area.left, x1: r.right - area.left, y0: r.top - area.top, y1: area.height};
    }
    // The map holds still when a municipality is clicked, unless the place
    // ({x0, y0, x1, y1} in map pixels, and the point clicked) is under the
    // card: then it slides right, just clear of it.
    function clearOfCard(box) {
      const card = cardStrip(); if (!card || !box || !svg) return;
      const area = chart.getBoundingClientRect(), tools = stage.querySelector('.map-tools')?.getBoundingClientRect();
      const left = card.x1 + 16, right = (tools?.width ? tools.left - area.left : width) - 16;
      let x0 = Math.max(box.x0, 0), x1 = Math.min(box.x1, width);
      if (x0 >= card.x1 + 8 || right - left < 40) return;
      // A place wider than the room beside the card keeps the part clicked in view.
      if (x1 - x0 > right - left && finite(box.x)) { x0 = box.x - 20; x1 = box.x + 20; }
      let dx = left - x0;
      if (x1 + dx > right) dx = (left + right - x0 - x1) / 2;
      if (dx > 0.5) flyTo(d3.zoomIdentity.translate(transform.x + dx, transform.y).scale(transform.k));
    }
    // On a phone, bring the card into sight under the map.
    function revealCard() {
      if (cardFloats() || popup.hidden) return;
      requestAnimationFrame(() => {
        const r = popup.getBoundingClientRect();
        if (r.top > innerHeight - 120) chart.scrollIntoView({block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
      });
    }
    // Facts about a pinned municipality or country, and the small charts for
    // plastic-emission outputs, from one fetch of the place's released means
    // (and its area, measured from the released boundaries).
    const placeDetails = placeLoader(json);
    async function showDetails(target, plastic) {
      const charts = $('map-popup-charts'), token = ++hoverToken;
      if (plastic && charts) charts.innerHTML = '<p class="popup-note">Loading emission details…</p>';
      try {
        const details = await placeDetails(target);
        if (token !== hoverToken || !s.pinned || s.pinned.id !== target.id) return;
        if (plastic && charts) charts.innerHTML = window.SPOTCharts ? window.SPOTCharts.emissionMix(details.outputs) : '';
        const facts = $('map-popup-facts');
        if (facts) facts.innerHTML = placeFacts(placeOf(target, details, entities), C, window.SPOTCharts);
      } catch (error) {
        if (token !== hoverToken) return;
        if (charts) charts.innerHTML = plastic ? '<p class="popup-note">' + esc(error.message) + '</p>' : '';
        const facts = $('map-popup-facts');
        if (facts) facts.innerHTML = '<p class="popup-note">' + esc(error.message) + '</p>';
      }
    }

    // ---------- pointer ----------
    let hovered = null;
    function setHover(id) {
      if (hovered === id) return; hovered = id;
      paths?.classed('map-country-hover', f => {
        const fid = f.properties?.spot_id;
        if (!id || !fid) return false;
        return s.level === 'regional' ? s.memberOf?.get(fid) === id : fid === id;
      });
      drawOutlines();
    }
    // The municipality drawn at a point: the chosen country's, or a neighbour's.
    function municipalAt(x, y) {
      if (s.level !== 'municipal' || !tiles || !s.municipal) return null;
      const hit = tiles.hitAt(x, y);
      if (!hit) return null;
      const own = !hit.key, n = own ? null : s.near.get(hit.key);
      if (own ? !s.tileset?.available : !nearShown(hit.key)) return null;
      const id = (own ? s.tileset : n.tileset).ids[hit.unit - 1], row = (own ? s.municipalRows : n.rows).get(id);
      return row ? {position: hit.unit, row, country: own ? s.country : hit.key} : null;
    }
    function targetAt(event) {
      const [x, y] = d3.pointer(event, svg.node());
      // Lakes are water, not places: the release has a few lake units (Lake
      // Michigan, split by state), and a click on a lake picks none of them.
      if (s.level === 'municipal' && lakeAt(x, y)) return {kind: 'none', x, y};
      // A circle or pie wins over the area beneath it: it can reach past its unit.
      const mark = s.level === 'municipal' ? markAt(drawnMarks, x, y) : null;
      const unit = mark ? {position: 0, row: mark.row, country: mark.country || s.country} : municipalAt(x, y);
      if (unit) return {kind: 'municipality', id: unit.row.id, name: unit.row.name, area: unit.row.admin_names?.[0], country: unit.country, row: unit.row, stats: unit.row.stats, position: unit.position, x, y};
      const feature = event.target?.__data__?.properties ? event.target.__data__ : null;
      const id = feature?.properties?.spot_id;
      if (!id) return {kind: 'none', x, y};
      if (s.level === 'regional') { const gid = s.memberOf?.get(id), row = s.byId.get(gid); return row ? {kind: 'group', id: gid, name: row.name, row, stats: row.stats, x, y} : {kind: 'none', x, y}; }
      const entity = entities.get(id), row = s.level === 'national' ? s.byId.get(id) : null;
      if (s.level === 'municipal') return {kind: 'country', id, name: entity?.name || id, row: null, note: id === s.country ? 'Municipal shapes are loading or unavailable here.' : noMunicipal.has(id) ? 'Municipal shapes are unavailable here.' : 'No municipalities shown here yet.', x, y};
      return {kind: 'country', id, name: entity?.name || id, row, stats: row?.stats, x, y};
    }
    function hover(event) {
      if (!svg || s.loading) return;
      const target = targetAt(event);
      setHover(target.kind === 'group' || target.kind === 'country' ? target.id : null);
      svg.classed('map-pointer', target.kind !== 'none');
      if (s.pinned) return;
      if (target.kind === 'none') { hidePopup(); return; }
      showPopup(target, target.x, target.y);
    }
    function click(event) {
      if (event.defaultPrevented || !svg || s.loading) return;
      const target = targetAt(event);
      // While places are being chosen to compare (or with Shift), a click picks.
      if (cmp?.click(event, target)) return;
      if (target.kind === 'none') { unpin(); return; }
      if (target.kind === 'municipality') {
        // Where the municipality is drawn now, before anything changes, to keep it clear of its card.
        target.box = target.position ? tiles?.unitBox(target.position, target.country === s.country ? '' : target.country) : null;
        if (target.country === s.country) selectMunicipality(target.row, target.x, target.y, target.position, target.box); else selectNeighbourMunicipality(target);
        return;
      }
      if (target.kind === 'group') { goToGroup(target.id, 'click'); return; }
      if (target.kind === 'country' && !(s.level === 'municipal' && target.id === s.country)) goToCountry(target.id, 'click');
    }
    // A municipality across the border: its country becomes the chosen one, so
    // the scale moves to it. The map holds still, as for any municipality.
    async function selectNeighbourMunicipality(target) {
      push(); unpin();
      const {row, x, y, country, box} = target, location = invert(camera(), x, y);
      setPlace({kind: 'municipality', id: row.id, name: row.name, country});
      options.onSelect?.(country);
      syncControls();
      await refresh();
      if (s.country !== country || !s.municipalRows) return;
      const own = s.municipalRows.get(row.id) || row;
      tiles?.setSelection(s.tileset?.ids ? s.tileset.ids.indexOf(row.id) + 1 : 0);
      paintTiles(); drawMunicipalSymbols();
      pinAt({kind: 'municipality', id: own.id, name: own.name, area: own.admin_names?.[0], country, row: own, stats: own.stats, location}, x, y, box);
      crumbs(); updateButtons();
    }
    function selectMunicipality(row, x, y, position, box) {
      push();
      setPlace({kind: 'municipality', id: row.id, name: row.name, country: s.country});
      const location = invert(camera(), x, y);
      tiles?.setSelection(position || (s.tileset?.ids ? s.tileset.ids.indexOf(row.id) + 1 : 0));
      paintTiles(); drawMunicipalSymbols();
      pinAt({kind: 'municipality', id: row.id, name: row.name, area: row.admin_names?.[0], country: s.country, row, stats: row.stats, location}, x, y, box);
      crumbs(); updateButtons();
    }

    // ---------- detail and place ----------
    // Detail is s.level. The place is s.selected: null for the world, a group,
    // a country or a municipality. s.focus (a group's countries) and s.country
    // (whose municipalities show) follow from the place. At Municipalities
    // with no country, the countries stay pale and the map asks for one.
    // The UN has intermediate regions only in some subregions; a subregion
    // with countries outside them is drawn whole on that map (site_api.intermediate_cover).
    function fillsIntermediate(group) {
      return group.scheme === 'UN Subregion' && [...entities.values()].some(e => e.subregion === group.name && e.intermediate_region === 'NA');
    }
    function membersOf(group) {
      const row = s.level === 'regional' ? s.byId.get(group.id) : null, field = SCHEME_FIELDS[group.scheme];
      if (row?.members) return row.members;
      return field ? [...entities.values()].filter(e => e[field] === group.name).map(e => e.id) : [...entities.keys()];
    }
    // A country's group in the grouping chosen for Regions, for the trail:
    // the row drawn at Regions where there is one.
    function groupOf(id) {
      const drawn = s.level === 'regional' ? groupsById.get(s.memberOf?.get(id)) : null;
      return drawn || groupFor(entities.get(id), s.scheme, groupsById.values());
    }
    function setPlace(place) {
      const group = place?.kind === 'group' ? groupsById.get(place.id) : null;
      s.selected = place || null;
      s.focus = group && group.scheme !== 'World' ? {id: group.id, name: C.groupName(group), members: membersOf(group)} : null;
      s.country = place?.kind === 'country' ? place.id : place?.kind === 'municipality' ? place.country : null;
    }
    function placeView() {
      if (s.focus) return viewFor(boundsForIds(s.focus.members) || WORLD);
      if (!s.country) return worldView();
      const own = s.level === 'municipal' && s.municipal?.country_id === s.country ? s.municipal.bounds : null;
      return viewFor(own || boundsForIds([s.country]) || WORLD);
    }
    // A place's card is its pinned popup, docked in the top-left corner (an
    // overlay, so a place flown to is fitted clear of it). It offers the next
    // step down. A municipality clicked under it is moved clear.
    function pinDocked(target) { pin(target); addStep(target); }
    function pinAt(target, x, y, box) {
      pinDocked(target);
      clearOfCard(box ? {...box, x, y} : {x0: x - 20, x1: x + 20, y0: y - 20, y1: y + 20, x, y});
    }
    function addStep(target) {
      const label = stepFor(target.kind, s.level, C.outputAvailable(s.output, 'municipal')); if (!label) return;
      let box = popup.querySelector('.popup-actions');
      if (!box) { box = document.createElement('div'); box.className = 'popup-actions'; popup.append(box); }
      const button = document.createElement('button'); button.type = 'button'; button.className = 'popup-step'; button.textContent = label;
      button.addEventListener('click', stepDown);
      box.prepend(button);
    }
    function stepDown() { setLevel(s.level === 'regional' ? 'national' : 'municipal'); }
    function setLevel(next) {
      if (next === s.level) return;
      push(); unpin();
      s.level = next;
      syncControls(); refresh();
    }

    // ---------- navigation ----------
    function snapshot() { return {level: s.level, scheme: s.scheme, focus: s.focus, country: s.country, selected: s.selected, transform, fit: fitted}; }
    function push() { s.history.push(snapshot()); if (s.history.length > 20) s.history.shift(); updateButtons(); }
    function restore(state) {
      Object.assign(s, {level: state.level, scheme: state.scheme, focus: state.focus, country: state.country, selected: state.selected});
      unpin(); syncControls(); refresh().then(() => flyTo(state.fit ? viewFor(state.fit.bounds, state.fit.padding, state.fit.align) : state.transform));
    }
    function back() { const previous = s.history.pop(); if (previous) restore(previous); updateButtons(); }
    function goToGroup(id, how) {
      const group = groupsById.get(id); if (!group) return;
      push(); unpin();
      // A subregion drawn on the map of intermediate regions keeps that grouping.
      if (!(s.scheme === C.INTERMEDIATE && fillsIntermediate(group))) s.scheme = group.scheme;
      setPlace(group.scheme === 'World' ? null : {kind: 'group', id, name: C.groupName(group)});
      options.onSelect?.(id);
      syncControls();
      refresh().then(() => {
        let row = s.level === 'regional' ? s.byId.get(id) : null;
        // The Channel Islands are drawn within Northern Europe, which holds them.
        if (s.level === 'regional' && !row) {
          row = s.rows.find(r => r.contains?.includes(id));
          if (row) { setPlace({kind: 'group', id: row.id, name: row.name}); syncControls(); paint(); crumbs(); }
        }
        if (how !== 'trail' && row) pinDocked({kind: 'group', id: row.id, name: row.name, row, stats: row.stats});
        flyTo(placeView());
      });
    }
    function goToCountry(id, how) {
      if (!entities.has(id)) return;
      push(); unpin();
      setPlace({kind: 'country', id, name: entities.get(id).name});
      options.onSelect?.(id);
      syncControls();
      refresh().then(() => {
        const row = s.level === 'national' ? s.byId.get(id) : null;
        if (how !== 'trail' && row) pinDocked({kind: 'country', id, name: row.name, row, stats: row.stats});
        flyTo(placeView());
      });
    }
    function goWorld() {
      if (s.selected) push();
      unpin(); setPlace(null); syncControls();
      refresh().then(() => flyTo(worldView()));
    }
    async function chooseMunicipality(result) {
      push(); unpin();
      s.level = 'municipal';
      setPlace({kind: 'municipality', id: result.id, name: result.name, country: result.country});
      if (!C.outputAvailable(s.output, 'municipal')) { s.output = C.DEFAULT.output; s.unit = C.DEFAULT.unit; }
      options.onSelect?.(result.country);
      syncControls();
      await refresh();
      const row = s.municipalRows?.get(result.id);
      const area = (await json('/api/municipal/meta').catch(() => null))?.countries?.find(c => c.id === result.country)?.areas?.find(a => a.id === result.area);
      if (row) {
        tiles?.setSelection(s.tileset?.ids ? s.tileset.ids.indexOf(row.id) + 1 : 0); paintTiles(); drawMunicipalSymbols();
        pinDocked({kind: 'municipality', id: row.id, name: row.name, area: row.admin_names?.[0], country: s.country, row, stats: row.stats});
      }
      flyTo(viewFor(area?.bounds || s.municipal?.bounds || boundsForIds([result.country]) || WORLD, 48));
    }
    function resetAll() {
      s.history = []; unpin();
      Object.assign(s, {level: 'national', scheme: 'UN Region', output: C.DEFAULT.output, unit: C.DEFAULT.unit, style: 'choropleth', look: 'relief', colour: null, labels: true, water: true});
      setPlace(null);
      syncControls(); attribution(); drawWater(); refresh().then(() => flyTo(worldView()));
    }
    function fit() { flyTo(placeView()); }
    function zoomBy(f) { if (svg) { fitted = null; svg.transition().duration(250).call(zoom.scaleBy, f); } }
    function panBy(x, y) { if (svg) { fitted = null; svg.call(zoom.translateBy, x / transform.k, y / transform.k); } }
    // The trail: World › the group (in the grouping chosen for Regions) ›
    // the country › the municipality. Each step goes back to that place.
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
    // At Municipalities with no country picked, the map asks for one.
    function askForCountry() {
      const el = $('map-prompt'), ask = s.level === 'municipal' && !s.country;
      if (!el) return;
      const text = s.focus ? 'Click a country in ' + s.focus.name + ' to see its municipalities' : 'Click a country to see its municipalities';
      if (ask && el.textContent !== text) $('map-live').textContent = text + '.';
      el.hidden = !ask; el.textContent = ask ? text : '';
    }

    // ---------- refresh ----------
    function status(message, error) { const el = $('map-status'); if (el) { el.textContent = message || ''; el.classList.toggle('error', Boolean(error)); } }
    async function refresh() {
      const revision = ++s.revision;
      if (!C.outputAvailable(s.output, s.level)) {
        if (s.level === 'municipal') { s.output = C.DEFAULT.output; s.unit = C.DEFAULT.unit; status('That output is released for countries and regions only, so the map shows plastic emissions.'); }
      }
      const spec = specNow(); s.spec = spec; populateUnits();
      if (!spec) return;
      s.loading = true; chart.setAttribute('aria-busy', 'true'); status('Loading…');
      try {
        const metric = C.source(spec);
        if (s.level === 'municipal' && !s.country) {
          // No country picked yet: the countries stay pale and the map asks for one.
          s.municipal = null; s.municipalRows = null; s.marks = []; s.tileset = {available: false}; tiles?.setTileset(null); clearNear();
          s.rows = []; s.byId = new Map(); s.countryRows = new Map(); s.scale = null;
          status('');
        } else if (s.level === 'municipal') {
          const [payload, tileset, extras] = await Promise.all([municipalValues(s.country, metric.id), tilesetFor(s.country), municipalExtras(s.country, spec)]);
          if (revision !== s.revision) return;
          s.municipal = payload; s.tileset = tileset?.available && tileset.country === s.country ? tileset : {available: false};
          const rows = payload.rows.map(row => ({...row, stats: C.statistics(C.municipalStats(row.values[metric.id]), spec, row.population)}));
          applyMunicipalExtras(rows, extras);
          s.municipalRows = new Map(rows.map(r => [r.id, r]));
          s.scale = worldScale(payload.world, spec) || scaleFor(rows.map(r => r.stats.mean), spec.kind);
          s.rows = []; s.byId = new Map(); s.countryRows = new Map();
          // The chosen country leaves the neighbours (and the last one may join them).
          s.near.delete(s.country); nearLayers();
          if (tiles) { tiles.setTileset(s.tileset); paintTiles(); }
          if (!s.tileset.available) status('Municipal map shapes are unavailable for ' + (payload.country?.name || s.country) + '. Use Search to look up a municipality’s values, or download them from the Data tab.');
          else if (symbolStyle() && !s.marks.length) status('Circle positions are unavailable for ' + (payload.country?.name || s.country) + '. Hover the map to read values.');
          else status('');
        } else {
          s.municipal = null; s.municipalRows = null; s.marks = []; tiles?.setTileset(null); clearNear();
          const payload = await load(s.level, metric);
          if (revision !== s.revision) return;
          const rows = payload.rows.map(row => ({...row, name: s.level === 'regional' ? C.groupName(row) : row.name, stats: C.statistics(row.v, spec, row.population)}));
          s.rows = rows; s.byId = new Map(rows.map(r => [r.id, r]));
          s.memberOf = s.level === 'regional' ? memberIndex(rows) : null;
          s.scale = scaleFor(rows.map(r => r.stats.mean), spec.kind);
          await loadExtras(revision);
          if (revision !== s.revision) return;
          status('');
        }
        s.loading = false; chart.setAttribute('aria-busy', s.level === 'municipal' && s.tileset?.available ? 'true' : 'false');
        titles(); legend(); attribution(); refit(); paint(); drawSymbols(); crumbs(); updateButtons(); drawBasemap();
        cmp?.refreshed();
        if (s.level === 'municipal' && s.tileset?.available) tiles?.update(); else chart.setAttribute('aria-busy', 'false');
        if (s.level === 'municipal' && s.country) scheduleNear(0);
      } catch (error) {
        if (revision !== s.revision) return;
        s.loading = false; chart.setAttribute('aria-busy', 'false'); status(error.message, true);
      }
    }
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
        s.extra.xBounds = thirds(s.rows.map(r => r.extra.coverage)); s.extra.yBounds = thirds(s.rows.map(r => r.extra.perPerson));
      }
    }
    function paintTiles() {
      if (!tiles || !s.municipalRows) return;
      const rgb = value => { const fill = valueColour(value, s.scale, ramp); if (!fill) return MUNICIPAL_MISSING; const c = d3.rgb(fill); return [c.r, c.g, c.b]; };
      // Under circles and pies the areas stay quiet (grey where no value); the
      // two-variable map colours each unit by its coverage and emissions thirds.
      const bivariate = row => { const x = classIndex(row.extra?.coverage, s.extra.xBounds || [null, null]), y = classIndex(row.extra?.perPerson, s.extra.yBounds || [null, null]); if (x == null || y == null) return MUNICIPAL_MISSING; const c = d3.rgb(BIVARIATE[y][x]); return [c.r, c.g, c.b]; };
      const colour = s.style === 'bivariate' ? bivariate : symbolStyle() ? row => finite(row.stats.mean) ? MUNICIPAL_BASE : MUNICIPAL_MISSING : row => rgb(row.stats.mean);
      tileColour = colour; tones.clear();
      // Places chosen to compare are tinted like the selected municipality.
      const one = s.selected?.kind === 'municipality' ? s.selected.id : null, picked = cmp?.municipalIds() || [];
      const selected = picked.length ? new Set(one ? [...picked, one] : picked) : one;
      const palette = (ids, rows) => window.SPOTMunicipalTiles.unitPalette(ids, rows, {colour, selected, selectedColour: [31, 42, 68], d3});
      if (s.tileset?.available) tiles.setPalette(palette(s.tileset.ids, [...s.municipalRows.values()]));
      if (s.selected?.kind !== 'municipality') tiles.setSelection(0);
      // Neighbours take the chosen country's colours (tileColour uses its scale and thirds).
      for (const [id, n] of s.near) tiles.setNeighbourPalette(id, nearShown(id) ? palette(n.tileset.ids, [...n.rows.values()]) : null);
    }
    function titles() {
      const spec = s.spec, out = C.output(s.output);
      $('map-chart-title').textContent = s.style === 'bivariate' ? 'Collection coverage and plastic emissions per person' : out.label;
      const bivariate = s.style === 'bivariate';
      $('map-edition').textContent = (spec && !bivariate ? (spec.kind === 'pct' ? spec.label : spec.suffix) + (spec.calculated ? ' (calculated)' : '') + ' · ' : '') + year;
    }

    // ---------- controls ----------
    function populateOutputs() {
      const select = $('map-output'); select.replaceChildren();
      for (const group of C.GROUPS) {
        const og = document.createElement('optgroup'); og.label = group.label;
        for (const output of group.outputs) { const o = new Option(output.label, output.id); o.disabled = !C.outputAvailable(output.id, s.level); if (o.disabled) o.textContent += ' (countries and regions only)'; og.append(o); }
        select.append(og);
      }
      select.value = s.output;
    }
    function populateUnits() {
      const select = $('map-unit'); select.replaceChildren();
      const units = C.unitsFor(s.output, s.level), chosen = C.resolve(s.output, s.unit, s.level);
      for (const spec of units) {
        const o = new Option(spec.missing ? spec.label + ' (not in the release)' : !spec.available ? spec.label + ' (countries and regions only)' : C.unitLabel(spec), spec.unit);
        o.disabled = !spec.available; select.append(o);
      }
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
      detail.querySelectorAll('button[data-level]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.level === s.level)));
      $('map-grouping').value = s.scheme;
      $('map-grouping-control').hidden = s.level !== 'regional';
      $('map-place').value = s.country || '';
      populateOutputs(); populateUnits();
      const profile = $('map-profile-link'), pid = s.selected?.kind === 'group' ? s.selected.id : s.country;
      profile.hidden = !pid;
      if (pid) { profile.textContent = (groupsById.has(pid) ? 'Region profile: ' : 'Country profile: ') + (entities.get(pid)?.name || C.groupName(groupsById.get(pid)) || pid); profile.dataset.profile = pid; }
      styleControls(); lookControls(); askForCountry();
      // Going into or out of the municipal level changes the frame's shape.
      if (shape() && svg) applySize();
    }
    function updateButtons() {
      $('map-back').disabled = !s.history.length;
      $('map-zoom-in').disabled = transform.k >= maxZoom() * .99;
      $('map-zoom-out').disabled = transform.k <= .81;
    }
    // Map style, in the left pane: how the values are drawn (on phones the pane sits above the map).
    function styleControls() {
      const box = $('map-style-box'); if (!box) return;
      const allowed = stylesAllowed(specNow(), s.output);
      if (!allowed[s.style]) s.style = 'choropleth';
      box.innerHTML = styleMarkup(s, allowed);
      box.querySelectorAll('input[name="map-style"]').forEach(input => input.addEventListener('change', () => { s.style = input.value; syncControls(); refresh(); }));
      box.querySelector('#map-symbol-size')?.addEventListener('input', e => { s.size = Number(e.target.value); drawSymbols(); });
    }
    // Layers, the stacked squares on the map: its look (Plain, Relief, Street, Satellite),
    // the look's strength, and the place names and water switches, wired once;
    // lookControls() shows the state.
    function wireLook() {
      const box = $('map-look-controls'); if (!box) return;
      box.querySelectorAll('[data-look]').forEach(button => button.addEventListener('click', () => {
        if (s.look === button.dataset.look) return;
        s.look = button.dataset.look; s.colour = null; tones.clear(); lookControls(); drawBasemap(); attribution(); refit();
      }));
      $('map-colour').addEventListener('input', e => { s.colour = Number(e.target.value); lookControls(); tones.clear(); drawBasemap(); });
      $('map-labels-toggle').addEventListener('change', e => { s.labels = e.target.checked; drawBasemap(); attribution(); refit(); });
      $('map-water-toggle').addEventListener('change', e => { s.water = e.target.checked; drawWater(); });
    }
    function lookControls() {
      const box = $('map-look-controls'); if (!box) return;
      box.querySelectorAll('[data-look]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.look === s.look)));
      const strength = box.querySelector('.map-look-strength'), input = $('map-colour'), value = colourStrength();
      strength.hidden = s.look === 'plain';
      $('map-colour-label').textContent = s.look === 'relief' ? 'Relief strength' : 'Colour strength';
      input.value = String(value); input.setAttribute('aria-valuetext', Math.round(value * 100) + '%');
      $('map-labels-toggle').checked = s.labels; $('map-water-toggle').checked = s.water;
    }
    // The credit line under the map names the sources of what it shows now: the
    // base map's (Esri asks for "Powered by Esri" and the service's sources, always
    // visible; Terrain Tiles ask for Mapzen and their elevation sources, listed in
    // full on the credits page), then the map data: Natural Earth for boundaries,
    // names, lakes and rivers, and GADM for municipal areas when they are drawn.
    function attribution() {
      const el = $('map-attribution-line'); if (!el) return;
      el.replaceChildren();
      const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text; return a; };
      const look = lookNow();
      if (look.url) el.append('Powered by ', link('https://www.esri.com', 'Esri'), (s.look === 'satellite' ? ' · Source: ' : ' · Sources: ') + look.sources, ' · ');
      else if (s.look === 'relief') el.append('Relief: ', link('https://registry.opendata.aws/terrain-tiles', 'Terrain Tiles'), ' by Mapzen, from USGS, NOAA, Copernicus and ', link('/credits#src-terrain', 'others'), ' · ');
      el.append('Map data: ', link('https://www.naturalearthdata.com', 'Natural Earth'));
      if (s.level === 'municipal' && s.tileset?.available) el.append(', ', link('https://gadm.org', 'GADM'));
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
      const box = $('map-search-results');
      if (!list.length) { box.innerHTML = q.length >= 2 ? '<li class="search-empty">No matches</li>' : ''; return; }
      box.innerHTML = list.map((r, i) => `<li><button type="button" data-i="${i}"><strong>${esc(r.name)}</strong><span>${esc(r.kind === 'municipality' ? (r.area ? r.area + ', ' : '') + r.country_name : r.kind === 'group' ? r.scheme : 'Country / territory')}</span></button></li>`).join('');
      box.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
        const r = list[Number(button.dataset.i)];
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
        try {
          const result = await json('/api/search?' + new URLSearchParams({q}), searchController.signal);
          const municipal = result.results.filter(r => r.kind === 'municipality');
          renderResults(local.concat(municipal).slice(0, 24), q);
        } catch (error) { if (error.name !== 'AbortError') {} }
      }, 220);
    }

    // ---------- wiring ----------
    function wire() {
      $('map-resolution').querySelectorAll('button[data-level]').forEach(button => button.addEventListener('click', () => setLevel(button.dataset.level)));
      // A new grouping keeps a country place; a group of the old grouping is gone.
      $('map-grouping').addEventListener('change', () => { push(); s.scheme = $('map-grouping').value; if (s.selected?.kind === 'group') setPlace(null); unpin(); syncControls(); refresh(); });
      $('map-place').addEventListener('change', () => { const id = $('map-place').value; if (id) goToCountry(id, 'menu'); else goWorld(); });
      $('map-output').addEventListener('change', () => { s.output = $('map-output').value; unpin(); populateUnits(); styleControls(); refresh(); });
      $('map-unit').addEventListener('change', () => { s.unit = $('map-unit').value; unpin(); styleControls(); refresh(); });
      $('map-reset-all').addEventListener('click', resetAll);
      $('map-profile-link').addEventListener('click', event => options.onProfile?.(event.currentTarget.dataset.profile));
      $('map-zoom-in').addEventListener('click', () => zoomBy(2));
      $('map-zoom-out').addEventListener('click', () => zoomBy(.5));
      $('map-back').addEventListener('click', back);
      $('map-fit').addEventListener('click', fit);
      $('map-reset').addEventListener('click', goWorld);
      $('map-tool-search').addEventListener('click', () => togglePanel($('map-tool-search'), $('map-search-panel')));
      $('map-tool-layers').addEventListener('click', () => togglePanel($('map-tool-layers'), $('map-layers-panel')));
      $('map-search-input').addEventListener('input', event => search(event.target.value.trim()));
      $('map-search-input').addEventListener('keydown', event => { if (event.key === 'Escape') togglePanel($('map-tool-search'), $('map-search-panel')); if (event.key === 'Enter') { event.preventDefault(); $('map-search-results').querySelector('button')?.click(); } });
      let resizeTimer;
      // A new size keeps the camera, unless the view is still a fitted place:
      // then the place is fitted again, clear of the legend at its new size.
      const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(applySize, 100); };
      if (window.ResizeObserver) { const watch = new ResizeObserver(onResize); watch.observe(chart); if ($('map-legend')) watch.observe($('map-legend')); } else window.addEventListener('resize', onResize);
      // On phones the tools run along the top of the map.
      const narrow = window.matchMedia?.('(max-width: 600px)'), orient = () => stage?.querySelector('.map-tools')?.setAttribute('aria-orientation', narrow?.matches ? 'horizontal' : 'vertical');
      orient(); narrow?.addEventListener?.('change', orient);
      $('map-legend')?.addEventListener('click', event => {
        if (!event.target.closest('.legend-toggle')) return;
        s.legendOpen = s.legendOpen === false; legend(); refit();
        $('map-legend').querySelector('.legend-toggle')?.focus();
      });
    }

    populatePlaces(); wire(); wireLook(); syncControls(); measure(); build(); crumbs(); attribution();
    cmp = window.SPOTMapCompare?.create({
      state: s, stage, chart, entities, groups: groupsById, year,
      root: () => overlayRoot, countryLayer: () => countryLayer,
      path: () => rendered ? d3.geoPath(projection(rendered)) : null,
      projection: () => rendered ? projection(rendered) : null,
      liveProjection: () => base ? mercatorFor(camera()) : null,
      zoomK: () => rendered ? camera().scale / rendered.scale : 1,
      invert: (x, y) => invert(camera(), x, y),
      features: featuresFor, allFeatures: () => geometry?.features || [], anchors: () => anchors, geometryReady: () => Boolean(geometry),
      row: id => s.byId.get(id), fill: id => colourOf(s.byId.get(id)),
      values: id => load(s.level, {family: 'outputs', id}),
      async municipalAnchor(country, id) { const payload = await anchorsFor(country), point = payload?.available && payload.anchors?.[id]; return Array.isArray(point) && point.every(finite) ? point : null; },
      json, status, unpin, resize: () => ensureSize(), goTo, onCompareTab: options.onCompare,
      repaintTiles() { paintTiles(); drawMunicipalSymbols(); },
    }) || null;
    // Opens a level for a comparison from a link, with the whole place in view.
    function goTo(level, scheme, country) {
      push(); unpin();
      s.level = level;
      if (scheme) s.scheme = scheme;
      setPlace(level === 'municipal' && entities.has(country) ? {kind: 'country', id: country, name: entities.get(country).name} : null);
      syncControls();
      return refresh().then(() => flyTo(placeView(), true));
    }
    json('/static/assets/world_boundaries.geojson').then(data => {
      data.features = data.features.filter(f => f.properties?.iso_a3 !== NOT_DRAWN.iso);
      geometry = data; featuresById = new Map();
      for (const f of data.features) { const id = f.properties?.spot_id; if (!id) continue; if (!featuresById.has(id)) featuresById.set(id, []); featuresById.get(id).push(f); }
      anchors = entityAnchors(data, d3);
      landBoxesById = landBoxes(data.features, d3); borderLines = null;
      drawCountries();
      if (s.level === 'municipal' && s.country) scheduleNear(0);
      cmp?.ready();
    }).catch(() => status('The map outlines could not be loaded. Values remain available in the Data tab.', true));
    refresh();

    // A new size keeps the camera, unless the view is still a fitted place.
    function applySize() {
      if (!chart.clientWidth || !chart.clientHeight) return;
      const before = camera();
      if (measure()) {
        zoom?.scaleExtent([minK, maxZoom()]); const t = transformFor(base, before); transform = d3.zoomIdentity.translate(t.x, t.y).scale(t.k); svg?.call(zoom.transform, transform); drawCountries(); drawBasemap(); tiles?.update();
        // The last fitted view was relative to the old frame, so compare the
        // new fit with where the camera is now.
        if (fitted) fitted.view = null;
      }
      dockCard(); refit(true);
    }
    function ensureSize() {
      if (chart.clientWidth && chart.clientHeight && (chart.clientWidth !== width || chart.clientHeight !== height)) {
        measure(); zoom?.scaleExtent([minK, maxZoom()]); drawCountries(); drawBasemap(); tiles?.update();
        if (fitted) fitted.view = null;
      }
      dockCard(); refit(true);
      cmp?.ready();
    }
    return {
      resize: ensureSize,
      // From the country profile: a country's municipalities (its button asks
      // for them), or a region.
      show(id) {
        ensureSize();
        if (groupsById.has(id)) { goToGroup(id, 'menu'); return; }
        if (!entities.has(id)) return;
        if (!C.outputAvailable(s.output, 'municipal')) { goToCountry(id, 'menu'); return; }
        push(); unpin();
        s.level = 'municipal'; setPlace({kind: 'country', id, name: entities.get(id).name});
        syncControls();
        refresh().then(() => flyTo(placeView()));
      },
      // A place chosen on another tab no longer moves or marks the map: it keeps
      // its own place, so Municipalities never jumps to a country you looked
      // at elsewhere (Ed, 5 Dec 2026).
      select() {},
      state: () => ({...s}),
    };
  }

  // ---------- the key (also used by the globe) ----------
  // The key's head and body for the map's state s (title and sub are HTML). opts.globe leaves out the note on Web
  // Mercator, which the globe does not use. Also used by the globe (globe-explore.js).
  function legendParts(s, C, ramp, opts = {}) {
    const spec = s.spec;
    if (!spec) return null;
    const out = (title, sub, body) => ({title, sub, body});
    const notes = spec => legendNotes(spec, s, C, opts);
    if (s.level === 'municipal' && !s.country) return out(esc(C.unitLabel(spec)), 'Click a country to see its municipalities', '');
    if (s.style === 'bivariate') {
      const xb = s.extra.xBounds, yb = s.extra.yBounds, f = v => C.compact(v);
      const xl = ['≤ ' + f(xb[0]) + '%', f(xb[0]) + '–' + f(xb[1]) + '%', '> ' + f(xb[1]) + '%'], yl = ['≤ ' + f(yb[0]), f(yb[0]) + '–' + f(yb[1]), '> ' + f(yb[1])];
      let grid = '<div class="bivariate-grid"><span></span>' + xl.map(l => '<span class="bv-x">' + esc(l) + '</span>').join('');
      for (const y of [2, 1, 0]) { grid += '<span class="bv-y">' + esc(yl[y]) + '</span>'; for (const x of [0, 1, 2]) grid += `<span class="bv-cell" style="background:${BIVARIATE[y][x]}" title="Collection ${esc(xl[x])}; emissions ${esc(yl[y])} kg/person/year"></span>`; }
      return out('Collection coverage → · plastic emissions per person ↑ (kg/person/year)', 'Mean · thirds of the ' + esc(s.level === 'regional' ? 'groups shown' : s.level === 'municipal' ? 'municipalities in ' + (s.municipal?.country?.name || 'this country') : 'countries shown'), grid + '</div>' + (nearNote(s) ? '<p class="legend-note">' + esc(nearNote(s)) + '</p>' : ''));
    }
    if (s.style === 'symbols' || s.style === 'composition') {
      const keys = (s.style === 'composition' ? `<span><i style="background:${DEBRIS}"></i>Released as debris</span><span><i style="background:${BURNED}"></i>Open burned</span>` : `<span><i class="legend-circle"></i>Circle area shows the value</span>`) +
        (s.level === 'municipal' ? '<span><i class="legend-missing"></i>Unavailable</span>' : '');
      return out(esc(C.unitLabel(spec)), 'Mean', '<div class="legend-keys">' + keys + '</div>' + notes(spec));
    }
    const sc = s.scale, stops = [0, .2, .4, .6, .8, 1].map(t => ramp(t)).join(',');
    // When every value shown is zero (no uncollected waste in any of
    // Germany's districts, say) the scale has no range: the key still shows
    // where 0 sits and says so.
    const allZero = sc && !(sc.max > 0) && sc.count > 0;
    // A key in powers of ten labels each step; past nine steps, every other
    // one, always keeping both ends.
    const stepTicks = steps => steps.map((v, i, all) => all.length <= 9 || i === 0 || i === all.length - 1 || (i % 2 === 0 && i < all.length - 2) ? '<span style="left:' + (i / (all.length - 1) * 100) + '%">' + (i ? '' : '≤ ') + esc(C.compact(v)) + '</span>' : '').join('');
    const ticks = sc?.steps ? stepTicks(sc.steps) : sc && sc.max > 0 ? [0, .25, .5, .75, 1].map(t => '<span style="left:' + t * 100 + '%">' + esc(C.compact(sc.inverse(t))) + '</span>').join('') : allZero ? '<span style="left:0%">0</span>' : '';
    const scope = sc?.world ? 'one key for municipalities worldwide' + (sc.steps ? ', each step 10 times the last' : '') : s.level === 'municipal' ? 'colours scaled to ' + (s.municipal?.country?.name || 'this country') : s.level === 'regional' ? 'colours scaled to the ' + s.scheme + ' groups' : 'colours scaled to all countries';
    return out(esc(C.unitLabel(spec)), 'Mean · ' + (allZero ? 'every value shown is 0' : esc(scope) + (sc?.linear || sc?.steps ? '' : ' (log scale)')),
      '<div class="legend-gradient" style="background:linear-gradient(to right,' + stops + ')"></div><div class="legend-ticks">' + ticks + '</div>' +
      '<div class="legend-keys"><span><i class="legend-missing"></i>Unavailable</span></div>' + notes(spec));
  }
  // Neighbouring countries' municipalities use the chosen country's key.
  function nearNote(s) {
    if (s.level !== 'municipal' || !s.country || !(s.nearCount > 0)) return '';
    const name = s.municipal?.country?.name || 'this country';
    return s.style === 'bivariate' ? 'The countries around ' + name + ' are split at the same thirds.'
      : s.style === 'symbols' || s.style === 'composition' ? 'Circles in the countries around ' + name + ' are sized on the same scale.'
      : s.scale?.world ? '' : 'The countries around ' + name + ' use the same colours; a value above the top of the key takes its darkest colour.';
  }
  function legendNotes(spec, s, C, opts) {
    const parts = [];
    if (spec.calculated) parts.push('Calculated from the released mean and population; no uncertainty range.');
    if (s.level === 'regional' && s.scheme === C.WB) parts.push(C.REGION_NOTE);
    if (s.level === 'regional' && s.scheme === C.INTERMEDIATE) parts.push(C.INTERMEDIATE_NOTE);
    if (!opts.globe && s.level !== 'municipal' && s.style === 'choropleth') parts.push('Web Mercator map: areas far from the equator look larger than they are.');
    if (s.level === 'municipal' && (s.style === 'symbols' || s.style === 'composition')) parts.push('Circles grow as you zoom in; at any zoom their areas stay proportional to the values.');
    if (nearNote(s)) parts.push(nearNote(s));
    if (opts.globe && s.level !== 'municipal' && (s.style === 'symbols' || s.style === 'composition')) parts.push('Circles keep their size on screen as the globe turns and zooms.');
    return parts.length ? '<p class="legend-note">' + esc(parts.join(' ')) + '</p>' : '';
  }

  // ---------- the popup and place card (also used by the globe, globe-explore.js) ----------
  function statsTable(stats, spec, C) {
    const cell = v => esc(finite(v) ? popupNumber(v, spec.kind, C) : '–');
    if (stats.region) return '<p class="popup-note">' + esc(C.REGION_NOTE) + '</p>';
    if (stats.calculated) return '<p class="popup-note">Calculated from the released mean and population. The release has no percentiles for this unit.</p>';
    // The quartile columns appear only when the release has them (the
    // municipal extract does not).
    const columns = [['5th', stats.p5], ['25th', stats.q1, true], ['Median', stats.median], ['75th', stats.q3, true], ['95th', stats.p95]]
      .filter(([, v, optional]) => !optional || finite(v));
    return stripSVG(stats) + '<table class="popup-table"><thead><tr><th>' + columns.map(c => c[0]).join('</th><th>') + '</th></tr></thead><tbody><tr><td>' +
      columns.map(c => cell(c[1])).join('</td><td>') + '</td></tr></tbody></table>';
  }
  // ctx: {s (the map's state: spec, style, output, level, scheme), C (catalog.js), cmp (compare, or null), entities, groupsById}
  function popupMarkup(target, pinnedView, ctx) {
    const {s, C, cmp, entities, groupsById} = ctx;
    const spec = s.spec, stats = target.stats, kind = target.kind;
    const code = kind === 'municipality' ? target.id : kind === 'country' ? target.id : '';
    let body = '';
    if (!target.row) body = '<p class="popup-note">' + esc(target.note || 'No released value here.') + '</p>';
    else if (s.style === 'bivariate') body = '<p class="popup-value">' + esc(popupWithUnit(target.row.extra?.coverage, {kind: 'pct'}, C)) + ' <small>collection coverage</small></p><p class="popup-value">' + esc(C.format(target.row.extra?.perPerson, 'rate')) + ' <small>kg/person/year plastic emissions</small></p>';
    else if (s.style === 'composition') body = '<p class="popup-value">' + esc(popupWithUnit(stats.mean, spec, C)) + '</p><p class="popup-split"><span><i style="background:' + DEBRIS + '"></i>Released as debris ' + esc(popupNumber(target.row.extra?.debris, spec.kind, C)) + '</span><span><i style="background:' + BURNED + '"></i>Open burned ' + esc(popupNumber(target.row.extra?.burned, spec.kind, C)) + '</span></p>';
    else body = '<p class="popup-label">' + esc(C.output(s.output).label) + ', mean</p><p class="popup-value">' + esc(popupWithUnit(stats.mean, spec, C)) + '</p>' + statsTable(stats, spec, C);
    let hint = !pinnedView ? hintFor(kind, s.level) : '';
    if (cmp && !pinnedView) hint = cmp.hint(target, hint);
    // A pinned municipality or country shows facts about the place; only
    // countries and regions link to their profile.
    const facts = pinnedView && hasFacts(target) ? '<div class="popup-facts" id="map-popup-facts">' + placeFacts(placeOf(target, null, entities), C) + '</div>' : '';
    const profile = kind === 'country' || (kind === 'group' && groupsById.has(target.id)) ? '<button type="button" class="popup-profile" data-profile="' + esc(target.id) + '">' + (kind === 'group' ? 'Region profile' : 'Country profile') + ' →</button>' : '';
    // Buttons first, so they stay in view above the facts.
    const actions = pinnedView ? '<div class="popup-actions">' + profile + '</div><div class="popup-charts" id="map-popup-charts"></div>' + facts : '';
    return (pinnedView ? '<button type="button" class="popup-close" aria-label="Close">×</button>' : '') +
      '<strong class="popup-name">' + esc(target.name) + (code ? ' <span>' + esc(code) + '</span>' : '') + '</strong>' +
      (kind === 'municipality' && target.area ? '<p class="popup-context">' + esc(target.area) + ', ' + esc(entities.get(target.country)?.name || '') + '</p>' : '') +
      (kind === 'group' && target.row?.scheme && target.row.scheme !== s.scheme ? '<p class="popup-context">' + esc(target.row.scheme === 'UN Subregion' ? 'UN subregion: the UN has no intermediate regions here' : target.row.scheme) + '</p>' : '') +
      body + (hint ? '<p class="popup-hint">' + esc(hint) + '</p>' : '') + actions;
  }
  // Facts about a pinned municipality or country, and the small charts for
  // plastic-emission outputs, from one fetch of the place's released means
  // (and its area, measured from the released boundaries).
  const hasFacts = target => target.kind === 'municipality' || target.kind === 'country';
  function placeOf(target, details, entities) {
    const municipal = target.kind === 'municipality', row = target.row, entity = entities.get(target.id);
    return {population: municipal ? row?.population : entity?.population, rural: municipal ? row?.rural_share : entity?.rural_share,
      settlement: municipal ? row?.urban_class_2 : null, area: details?.area, outputs: details?.outputs, loading: !details};
  }
  // One fetch per place, kept for the last 25 places: placeLoader(json)(target) -> Promise<{outputs, area}>.
  function placeLoader(json) {
    const placeCache = new Map();
    return function placeDetails(target) {
      const id = target.id;
      if (!placeCache.has(id)) {
        if (placeCache.size > 24) placeCache.delete(placeCache.keys().next().value);
        const means = target.kind === 'municipality'
          ? json('/api/municipal/unit?' + new URLSearchParams({id})).then(p => Object.fromEntries(Object.entries(p.row.values).map(([k, v]) => [k, v.mean])))
          : json('/api/profile?' + new URLSearchParams({entity: id})).then(p => Object.fromEntries(Object.entries(p.outputs).map(([k, v]) => [k, v.Mean])));
        // A missing area (no prepared boundaries) leaves the other facts in place.
        const area = hasFacts(target) ? json('/api/municipal/area?' + new URLSearchParams({id})).then(p => p.area_km2, () => null) : null;
        placeCache.set(id, Promise.all([means, area]).then(([outputs, km2]) => ({outputs, area: km2}))
          .catch(error => { placeCache.delete(id); throw error; }));
      }
      return placeCache.get(id);
    };
  }

  // ---------- place facts (pinned popup) ----------
  // Shares show one decimal place in the popup; a small share never shows as 0.
  const oneDp = new Intl.NumberFormat('en-GB', {minimumFractionDigits: 1, maximumFractionDigits: 1});
  function popupNumber(value, kind, C) {
    if (kind !== 'pct' || !finite(value) || value === 0) return C.format(value, kind);
    return Math.abs(value) < .05 ? '< 0.1' : oneDp.format(value);
  }
  function popupWithUnit(value, spec, C) {
    if (spec?.kind !== 'pct') return C.withUnit(value, spec);
    const text = popupNumber(value, 'pct', C);
    return text === 'Unavailable' ? text : text + '%';
  }
  // Three significant figures: the prepared boundaries are simplified for
  // display, so areas are not given more precisely than that.
  function sig3(value) {
    if (!finite(value)) return 'Unavailable';
    if (value === 0) return '0';
    return value.toLocaleString('en-GB', {maximumSignificantDigits: 3});
  }
  // Degree of Urbanisation classes of the unit (UN Statistical Commission
  // method), as the release codes them.
  const SETTLEMENT = {30: 'City', 23: 'Dense town', 22: 'Semi-dense town', 21: 'Suburban or peri-urban area',
    13: 'Village', 12: 'Dispersed rural area', 11: 'Mostly uninhabited area'};
  // `place`: population and rural share (0–1) are known at once; the settlement
  // class for municipalities only; `area` (km²), `outputs` (released means by
  // output ID) and `loading` arrive with the details. Returns HTML.
  function placeFacts(place, C, charts) {
    const o = place.outputs || {}, pop = place.population, loading = place.loading;
    const wait = text => loading ? '…' : text;
    const share = v => finite(v) ? popupNumber(v, 'pct', C) + '%' : wait('Unavailable');
    const mass = v => finite(v) ? C.format(v, 'mass') + ' <span>t/year</span>' : wait('Unavailable');
    const rate = (v, unit) => finite(v) ? C.format(v, 'rate') + ' ' + unit : '';
    const area = place.area, density = finite(area) && area > 0 && finite(pop) ? pop / area : null;
    const settled = [SETTLEMENT[place.settlement], finite(place.rural) ? popupNumber(place.rural * 100, 'pct', C) + '% rural' : ''].filter(Boolean).join(' · ');
    const cells = [
      ['Population', finite(pop) ? Math.round(pop).toLocaleString('en-GB') : 'Unavailable', settled],
      ['Area', finite(area) ? sig3(area) + ' km²' : wait('Unavailable'), finite(density) ? (density < 10 ? oneDp.format(density) : Math.round(density).toLocaleString('en-GB')) + ' people/km²' : ''],
      ['Waste generated', mass(o.wg), rate(o.wg_per_cap, 'kg/person/day')],
      ['Collection coverage', share(o.col_cov_pct_gen_exc_lit), ''],
      ['Open burned', share(o.open_burn_MSW_pct_gen), finite(o.open_burn_MSW) ? C.format(o.open_burn_MSW, 'mass') + ' t/year' : ''],
      ['Waste pickers', finite(o.WP_no) ? C.format(o.WP_no, 'people') : wait('Unavailable'), finite(o.recy_inform_pct_recy) ? 'Informal: ' + popupNumber(o.recy_inform_pct_recy, 'pct', C) + '% of recycling' : ''],
      ['Plastic waste generated', mass(o.pwg), rate(o.pwg_per_cap, 'kg/person/day')],
      ['Plastic emissions', mass(o.plas_em), rate(o.plas_em_per_cap, 'kg/person/year')],
    ];
    // Values are formatted numbers with at most a <span> unit; labels and
    // notes are escaped.
    return '<dl class="popup-kv">' + cells.map(([label, value, sub]) => '<div><dt>' + esc(label) + '</dt><dd>' +
      value + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</dd></div>').join('') + '</dl>' +
      (charts && place.outputs ? charts.wasteFates(o) : '');
  }

  const api = {WORLD, SCHEME_FIELDS, landBoxes, landBorders, countriesInView, nearNote, STYLES, STYLE_PICS, stylesAllowed, styleMarkup, BIVARIATE, DEBRIS, BURNED, MUNICIPAL_BASE, MUNICIPAL_MISSING, popupMarkup, statsTable, placeOf, hasFacts, placeLoader, legendParts, groupFor, stepFor, hintFor, create, fitBounds, fitClear, worldHeight, cameraOf, transformFor, invert, viewMercator, worldBoxes, inPolygon, boundsOf, scaleFor, worldScale, valueColour, symbolRadius, markerScale, municipalMarks, zoomGrowth, pieWedges, markAt, thirds, classIndex, memberIndex, entityAnchors, stripSVG, placeFacts, popupWithUnit, popupNumber, sig3, SETTLEMENT};
  if (typeof window !== 'undefined') window.SPOTMap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
