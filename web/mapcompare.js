'use strict';
// Compare places on the Maps tab. "Compare places" above the map starts it:
// tap or click 2 to 6 places of the level shown (countries; regions or income
// groups; municipalities), then press Compare. Chosen places lift out of the
// map, and Compare flies them into a grid of cards with six figures each.
// Shift-click starts it from the map. The grid saves through the standard
// Save bar (save.js) and its link (?compare=) opens it again. map.js draws
// the map and calls in here; nothing changes until someone presses the button.
// The globe (globe-explore.js) uses it too: it draws the chosen places itself
// (ctx.mark) and says when a link is for it (ctx.linked).
(function () {
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const MAX = 6;
  // The "New" label shows until someone uses the feature, and not after this date.
  const NEW_UNTIL = '2027-03-31', SEEN = 'spot-map-compare-seen', NUDGED = 'spot-map-compare-nudged';
  // Six figures from the Country profile, coloured by the profile's stage colours.
  const STATS = [
    {id: 'plas_em', label: 'Plastic emissions', colour: 'var(--magenta)', kind: 'mass', unit: 't/year', range: true},
    {id: 'plas_em_per_cap', label: 'Plastic emissions per person', colour: 'var(--magenta)', kind: 'rate', suffix: ' kg a year', unit: 'kg/person/year'},
    {id: 'wg_per_cap', label: 'Waste (MSW) generated per person', colour: 'var(--orange)', kind: 'rate', suffix: ' kg a day', unit: 'kg/person/day'},
    {id: 'col_cov_pct_gen_exc_lit', label: 'Collection coverage', colour: 'var(--light-blue)', kind: 'pct', unit: '% of MSW generated, excluding litter'},
    {id: 'man_cont_pct_gen', label: 'Managed in controlled facilities', colour: 'var(--green)', kind: 'pct', unit: '% of MSW generated'},
    {id: 'plas_burn_em_pct_em', label: 'Open burned share of emissions', colour: 'var(--magenta)', kind: 'pct', unit: '% of plastic emissions'},
  ];
  // The world view's band (map.js WORLD), for the small world maps behind regions.
  const NORTH = 72, SOUTH = -57;
  const BAND = {type: 'MultiPoint', coordinates: [[-179.9, SOUTH], [179.9, NORTH]]};
  // A region's card fits its main mass with this much of the frame to spare,
  // so a little of its neighbours shows round it.
  const ROOM = .9;
  const SCHEME_NOUNS = {'UN Region': 'UN regions', 'UN Subregion': 'UN subregions', 'UN Intermediate region': 'UN intermediate regions',
    'OECD region': 'OECD regions', 'World Bank region': 'World Bank regions', 'Income category': 'income groups', 'World': 'world totals'};
  const SCHEME_ONE = {'UN Region': 'UN region', 'UN Subregion': 'UN subregion', 'UN Intermediate region': 'UN intermediate region',
    'OECD region': 'OECD region', 'World Bank region': 'World Bank region', 'Income category': 'Income group', 'World': 'World'};

  // ---------- helpers (also used by tests) ----------
  const nf = (v, d) => new Intl.NumberFormat('en-GB', {maximumFractionDigits: d}).format(v);
  function mass(v) {
    if (!finite(v)) return 'Unavailable';
    const a = Math.abs(v);
    if (a >= 1e6) return nf(v / 1e6, a >= 1e7 ? 1 : 2) + ' million t';
    if (a >= 1e3) return nf(v / 1e3, a >= 1e4 ? 0 : 1) + ' thousand t';
    return a > 0 && a < 1 ? '< 1 t' : nf(v, 0) + ' t';
  }
  function formatStat(stat, v) {
    if (!finite(v)) return 'Unavailable';
    if (stat.kind === 'mass') return mass(v) + ' a year';
    if (stat.kind === 'pct') return nf(v, 1) + '%';
    return nf(v, Math.abs(v) >= 10 ? 1 : 2) + stat.suffix;
  }
  function count(v) {
    if (!finite(v)) return 'Unavailable';
    if (v >= 1e9) return nf(v / 1e9, 2) + ' billion';
    if (v >= 1e6) return nf(v / 1e6, v >= 1e7 ? 0 : 1) + ' million';
    if (v >= 1e3) return nf(v / 1e3, 0) + ' thousand';
    return nf(v, 0);
  }
  function people(v) { return finite(v) ? count(v) + ' people' : ''; }
  // An area to three figures: "285,000 km²", "48.3 km²".
  function km2(v) { return finite(v) && v > 0 ? nf(Number(v.toPrecision(3)), 3) + ' km²' : 'Unavailable'; }
  // A municipality's card: its own shape on the left, its country small at
  // the bottom right with a dot where it is (clear of the number top left
  // and the remove button top right).
  function unitLayout(w, h) {
    const L = Math.round(Math.min(h * .62, w * .3)), left = 26, gap = 10;
    return {main: {x: left, y: 2, w: Math.max(16, w - L - gap - left), h: Math.max(16, h - 4)}, locator: {x: w - L, y: h - L, w: L, h: L}};
  }
  // Under circles and pies the map leaves the land plain (map.js colourOf)
  // and draws its circles in see-through magenta (C.BRAND.magenta at .62).
  const LAND = '#eef0ec', CIRCLE = 'rgba(184, 76, 151, 0.62)';
  // A share as the map's popups give it, to one decimal place.
  const share = v => nf(v * 100, 1) + '%';
  // A pie in SVG from map.js pieWedges (angles from the top, clockwise), with
  // white lines between the slices and round it, as the map draws its pies.
  function pieSVG(wedges, cx, cy, r) {
    const f = v => v.toFixed(2), pt = a => f(cx + r * Math.cos(a)) + ',' + f(cy + r * Math.sin(a)), line = r >= 4 ? 1 : .6;
    const ring = fill => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}" stroke="#fff" stroke-width="${line}"/>`;
    if (!wedges?.length) return '';
    if (wedges.length === 1) return ring(wedges[0].colour);
    return wedges.map(w => `<path d="M${f(cx)},${f(cy)}L${pt(w.start)}A${f(r)},${f(r)} 0 ${w.end - w.start > Math.PI ? 1 : 0} 1 ${pt(w.end)}Z" fill="${w.colour}" stroke="#fff" stroke-width="${line / 2}" stroke-linejoin="round"/>`).join('') + ring('none');
  }
  // The two-measure key's nine squares, small, with the place's square ringed:
  // x is its third across, y its third up (null where a measure is missing,
  // and then none is ringed).
  function gridSwatch(x, y, palette) {
    let out = '';
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out += `<rect x="${1 + c * 7}" y="${1 + (2 - r) * 7}" width="6" height="6" rx="1" fill="${palette[r][c]}"/>`;
    if (x != null && y != null) out += `<rect class="cmp-bv-on" x="${x * 7 + .3}" y="${(2 - y) * 7 + .3}" width="7.4" height="7.4" rx="1.6" fill="none"/>`;
    return `<svg class="cmp-swatch-pic cmp-bv" viewBox="0 0 22 22" aria-hidden="true">${out}</svg>`;
  }
  // US dollars in words, to three figures: "US$2.72 trillion", "US$40,800".
  function usd(v) {
    if (!finite(v)) return 'Unavailable';
    const a = Math.abs(v), words = (x, w) => 'US$' + nf(x, x >= 100 ? 0 : x >= 10 ? 1 : 2) + ' ' + w;
    if (a >= 1e12) return words(v / 1e12, 'trillion');
    if (a >= 1e9) return words(v / 1e9, 'billion');
    if (a >= 1e6) return words(v / 1e6, 'million');
    const step = a >= 1e3 ? Math.pow(10, Math.floor(Math.log10(a)) - 2) : 1;
    return 'US$' + nf(Math.round(v / step) * step, 0);
  }
  // Cards per row: two or three in a row, four as a square (or one row when
  // there is room), five or six in two rows of three.
  function columns(n, width) {
    const fit = Math.max(1, Math.floor((width + 12) / (width < 560 ? 150 : 232)));
    let c = Math.min(n, fit);
    if (n === 4 && c === 3) c = 2;
    if (n >= 5 && c >= 3) c = 3;
    return Math.max(1, c);
  }
  function parseList(text) {
    const out = [];
    for (const id of String(text || '').split(',').map(x => x.trim())) if (id && !out.includes(id) && out.length < MAX) out.push(id);
    return out;
  }
  // A country's main body and the parts near it, so a card shows the mainland
  // and not, say, Alaska or French Guiana at the far edge of the frame.
  function mainland(features, geo) {
    const parts = [];
    for (const f of features || []) {
      const g = f.geometry;
      if (g?.type === 'Polygon') parts.push(g.coordinates);
      else if (g?.type === 'MultiPolygon') parts.push(...g.coordinates);
    }
    if (!parts.length) return null;
    if (parts.length === 1) return {type: 'Polygon', coordinates: parts[0]};
    const list = parts.map(coordinates => { const p = {type: 'Polygon', coordinates}; return {coordinates, area: geo.geoArea(p), centre: geo.geoCentroid(p)}; });
    const main = list.reduce((a, b) => b.area > a.area ? b : a), big = main.area * .02;
    const keep = list.filter(p => { const d = geo.geoDistance(p.centre, main.centre); return d < .3 || (d < .6 && p.area >= big); });
    return {type: 'MultiPolygon', coordinates: keep.map(p => p.coordinates)};
  }
  // Where a region's card looks: its largest pieces of land, down to `share`
  // of its area, so a far-off island or territory (Prince Edward Islands for
  // Sub-Saharan Africa, Pitcairn for East Asia & Pacific) does not pull the
  // frame out to the whole world. Small places among the large ones are in
  // the frame anyway. The card's map turns to `centre`, the middle of the
  // longitudes the region covers, so a region across the date line stays in
  // one piece; `half` is how far it reaches either side, in degrees.
  function focus(features, geo, share = .95) {
    const parts = [];
    for (const f of features || []) {
      const g = f.geometry, list = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
      for (const coordinates of list) {
        const p = {type: 'Polygon', coordinates}, area = geo.geoArea(p);
        if (area > 0 && area < 2 * Math.PI) parts.push({p, area});
      }
    }
    if (!parts.length) return null;
    parts.sort((a, b) => b.area - a.area);
    const total = parts.reduce((t, x) => t + x.area, 0), core = [];
    let sum = 0;
    for (const x of parts) { core.push(x); sum += x.area; if (sum >= total * share) break; }
    // Each piece's longitudes, from its west edge eastwards (across 180° if need be).
    const spans = core.map(x => { const [[w, s], [e, n]] = geo.geoBounds(x.p); return {a: w, len: e >= w ? e - w : e - w + 360, s, n}; });
    const mod = v => ((v % 360) + 360) % 360, covered = x => spans.some(sp => mod(x - sp.a) < sp.len);
    // The widest stretch of longitude with none of the region in it is the back of the map.
    let gap = 0, after = 0;
    if (!spans.some(sp => sp.len >= 359.9)) for (const sp of spans) {
      const end = sp.a + sp.len;
      if (covered(end + 1e-6)) continue;
      const len = Math.min(...spans.map(o => mod(o.a - end)));
      if (len > gap) { gap = len; after = end + len; }
    }
    const reach = 360 - gap, centre = gap ? mod(after + reach / 2 + 180) - 180 : 0;
    let south = Math.min(...spans.map(sp => sp.s)), north = Math.max(...spans.map(sp => sp.n));
    // Kept to the world view's band, as long as some of the region is in it.
    if (Math.max(south, SOUTH) < Math.min(north, NORTH)) { south = Math.max(south, SOUTH); north = Math.min(north, NORTH); }
    return {centre, half: reach / 2, south, north};
  }
  // The card's map for a region: its main mass filling the frame, less ROOM,
  // turned to its centre. A region spread round the world (an income group,
  // say) gets the whole world, as the Maps tab shows it.
  function regionView(features, geo, w, h, pad = 6) {
    const box = [[pad, pad], [w - pad, h - pad]], world = geo.geoMercator().fitExtent(box, BAND), f = focus(features, geo);
    if (f) {
      const half = Math.min(f.half, 179.9), corners = {type: 'MultiPoint', coordinates: [[f.centre - half, f.south], [f.centre + half, f.north]]};
      const P = geo.geoMercator().rotate([-f.centre, 0]).fitExtent(box, corners);
      const [tx, ty] = P.translate(), cx = w / 2, cy = h / 2;
      P.scale(P.scale() * ROOM).translate([cx + (tx - cx) * ROOM, cy + (ty - cy) * ROOM]);
      if (P.scale() > world.scale() * 1.1) return {P, centre: [f.centre, (f.south + f.north) / 2], zoomed: true};
    }
    return {P: world, centre: [0, 0], zoomed: false};
  }
  // A region of small islands (Polynesia, Micronesia) would show as specks,
  // so each island too small to see gets a dot: points in the frame, at
  // least 5 pixels apart. Regions with land to see get none.
  function isles(features, geo, P, w, h) {
    const path = geo.geoPath(P), all = {type: 'FeatureCollection', features: features || []};
    if (!(path.area(all) < w * h * .02)) return [];
    const out = [];
    for (const f of features || []) {
      const g = f.geometry, list = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
      for (const coordinates of list) {
        const poly = {type: 'Polygon', coordinates}, [[x0, y0], [x1, y1]] = path.bounds(poly);
        if (x1 - x0 >= 3 || y1 - y0 >= 3) continue;
        const q = P(geo.geoCentroid(poly));
        if (!q || !q.every(finite) || q[0] < 3 || q[0] > w - 3 || q[1] < 3 || q[1] > h - 3) continue;
        if (!out.some(o => Math.hypot(o[0] - q[0], o[1] - q[1]) < 5)) out.push(q);
      }
    }
    return out;
  }
  // A path generator that leaves out points closer than `gap` pixels to the
  // last one kept, so small maps stay light on screen and in saved files.
  function thinPath(geo, projection, gap = .7) {
    const thin = {stream(out) {
      let x0 = 0, y0 = 0, last = null, count = 0;
      return projection.stream({
        point(x, y) { if (!count || Math.hypot(x - x0, y - y0) >= gap) { out.point(x, y); x0 = x; y0 = y; count++; last = null; } else last = [x, y]; },
        lineStart() { count = 0; last = null; out.lineStart(); },
        lineEnd() { if (last && count < 3) out.point(...last); out.lineEnd(); },
        polygonStart() { out.polygonStart(); }, polygonEnd() { out.polygonEnd(); }, sphere() { out.sphere?.(); },
      });
    }};
    return geo.geoPath(thin).digits(1);
  }

  function create(ctx) {
    const C = window.SPOTCatalog, s = ctx.state, $ = id => document.getElementById(id);
    // The flat map and the globe each have their own (mapglobe.js): only the one on show answers the shared buttons.
    const live = () => !ctx.live || ctx.live(), gate = fn => function (...a) { if (live()) return fn.apply(this, a); };
    const stage = ctx.stage, chart = ctx.chart, main = stage.closest('.map-main');
    // `actions` holds Compare and Cancel, beside the button.
    const button = $('map-compare'), actions = $('map-compare-actions'), tray = $('map-compare-tray'), grid = $('map-compare-grid'), cards = $('map-compare-cards');
    if (!button || !actions || !tray || !grid || !cards) return null;
    // Compare and Cancel are made once; renderTray relabels them. A button
    // drawn again while a finger is on it can lose the tap on an iPad.
    if (!actions.querySelector('[data-cmp-go]')) actions.innerHTML = '<button type="button" class="button button-primary" data-cmp-go disabled>Compare</button><button type="button" class="plain-button" data-cmp-cancel>Cancel</button>';
    const goButton = actions.querySelector('[data-cmp-go]');
    const store = {get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} }};
    const st = {picking: false, picks: [], key: null, view: 'map', data: new Map(), token: 0, note: '', busy: false};
    const groupAnchors = new Map(), lands = new Map();
    let lifts = null, badges = null, points = new Map(), noteTimer = null, fly = null, lastWidth = 0, trayHTML = null;
    // A link that opens a comparison, used once the map is ready.
    let pending = (ctx.linked ? ctx.linked() : ['maps', 'world-map'].includes(location.hash.slice(1))) ? new URLSearchParams(location.search).get('compare') : null;

    const keyNow = () => s.level === 'regional' ? 'regional:' + s.scheme : s.level;
    function noun(key = st.key || keyNow()) {
      if (key === 'national') return 'countries';
      if (key === 'municipal') return 'municipalities';
      return SCHEME_NOUNS[key.slice(9)] || 'regions';
    }
    const has = id => st.picks.some(p => p.id === id);
    const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const visible = () => !stage.closest('[hidden]');

    // ---------- the places ----------
    function pickFor(target) {
      if (!target) return null;
      if (s.level === 'national' && target.kind === 'country' && ctx.entities.has(target.id)) return {id: target.id, kind: 'country', name: ctx.entities.get(target.id).name};
      if (s.level === 'regional' && target.kind === 'group' && ctx.groups.has(target.id)) return {id: target.id, kind: 'group', name: C.groupName(ctx.groups.get(target.id), true)};
      if (s.level === 'municipal' && target.kind === 'municipality') return {id: target.id, kind: 'municipality', name: target.name, area: target.area, country: target.country, location: ctx.invert(target.x, target.y)};
      return null;
    }
    function membersOf(p) { return p.kind === 'group' ? (ctx.row(p.id)?.members || st.data.get(p.id)?.members || []) : [p.kind === 'country' ? p.id : p.country]; }
    function collection(p) { return {type: 'FeatureCollection', features: ctx.features(membersOf(p))}; }
    function land(id) {
      if (!lands.has(id)) lands.set(id, mainland(ctx.features([id]), d3));
      return lands.get(id);
    }
    // Where a place's number goes on the map: a country's own label point, a
    // group's largest country, a municipality where it was clicked.
    function anchorOf(p) {
      if (p.kind === 'municipality') return p.location || null;
      if (p.kind === 'country') return ctx.anchors().find(a => a.id === p.id)?.location || null;
      if (!groupAnchors.has(p.id)) {
        let best = null, area = -1;
        for (const f of ctx.features(membersOf(p))) {
          const g = f.geometry, parts = g?.type === 'MultiPolygon' ? g.coordinates : g?.type === 'Polygon' ? [g.coordinates] : [];
          for (const coordinates of parts) { const poly = {type: 'Polygon', coordinates}, a = d3.geoArea(poly); if (a > area) { area = a; best = poly; } }
        }
        if (best) groupAnchors.set(p.id, d3.geoCentroid(best));
      }
      return groupAnchors.get(p.id) || null;
    }
    function fillOf(p) {
      if (p.kind === 'municipality') return null;
      const f = ctx.fill(p.id);
      return !f || String(f).startsWith('url(') ? C.MISSING : f;
    }
    // ---------- what the cards' colours show ----------
    // Each card shows its place as the map does, in every map style and at
    // every level (Ed, 6 Dec 2026: "these colours are not correctly
    // showing"). Coloured areas and two measures fill the shape with the
    // map's own colour for the place: a municipality's comes from its own
    // figures on the map's key or thirds, so it matches its square on the
    // map. Circles and pies leave the land plain, as the map does, and stand
    // the place's circle or pie on it, the largest place in the comparison
    // biggest. The line under the shape names what that shows and the
    // place's values, with no other words (Ed's rule): a square of the map's
    // colour, the circle, the pie with its slices, or for two measures the
    // key's nine squares with the place's one ringed.
    const M = window.SPOTMap;
    const symbolic = () => s.style === 'symbols' || s.style === 'composition';
    function shown(p) {
      const spec = s.spec; if (!spec) return null;
      if (p.kind === 'municipality') {
        const d = st.data.get(p.id), raw = d?.raw?.[C.source(spec).id];
        return raw ? C.statistics(C.municipalStats(raw), spec, d.population).mean ?? null : null;
      }
      return ctx.row(p.id)?.stats?.mean ?? null;
    }
    // The place's row as the map reads it: the chosen (or Up) measure and,
    // for two measures and pies, the Across measure or the pie's parts. A
    // municipality's is made from its own figures the way the map makes its
    // rows (styleExtra), so a neighbouring country's unit reads the same.
    function rowOf(p) {
      if (p.kind !== 'municipality') return ctx.row(p.id) || null;
      const d = st.data.get(p.id); if (!d?.raw || !M) return null;
      const means = new Map(M.styleExtraMetrics(s, C).map(id => [id, new Map([[p.id, d.raw[id]?.mean ?? null]])]));
      return {id: p.id, population: d.population, stats: {mean: shown(p)}, extra: M.styleExtra(s, C, {id: p.id, population: d.population}, means)};
    }
    function cardFill(p) {
      if (symbolic()) return LAND;
      if (p.kind !== 'municipality') return fillOf(p);
      if (s.style === 'bivariate') return M?.bivariateColour(rowOf(p), s.extra) || C.MISSING;
      const v = shown(p), c = finite(v) && ctx.tint ? ctx.tint(v) : null;
      return c || C.MISSING;
    }
    // A card's circle: in the income group's colour on the Income groups tab (map.js incomeColour), as on the map.
    function circleOf(p) {
      const c = p.kind === 'group' && M ? M.incomeColour(s, C, ctx.row(p.id)) : null;
      return c ? d3.color(c).copy({opacity: .62}).toString() : CIRCLE;
    }
    // The biggest value among the places, for the circles and pies on the cards.
    const biggest = () => Math.max(0, ...st.picks.map(shown).filter(finite));
    const wedgesOf = p => s.style === 'composition' && M ? M.rowWedges(rowOf(p), s) : null;
    function keyHTML(p) {
      const spec = s.spec; if (!spec || !M) return '';
      const row = rowOf(p), measures = M.styleMeasures(s, C);
      // Figures as the card's rows give them: shares to one decimal, tonnes in words.
      const figure = (v, sp) => !finite(v) ? 'Unavailable' : sp?.kind === 'pct' ? nf(v, 1) + '%' : sp?.kind === 'mass' ? mass(v)
        : sp?.kind === 'rate' ? nf(v, Math.abs(v) >= 10 ? 1 : 2) + ' ' + sp.suffix : C.withUnit(v, sp);
      const item = (name, v, sp) => `<span class="cmp-key-item">${esc(name)} <b class="cmp-key-value">${esc(figure(v, sp))}</b></span>`;
      let swatch, text;
      if (s.style === 'bivariate') {
        const [x, y] = measures;
        swatch = gridSwatch(M.classIndex(row?.extra?.x, s.extra?.xBounds || [null, null]), M.classIndex(row?.stats?.mean, s.extra?.yBounds || [null, null]), M.BIVARIATE);
        text = (x ? item(x.name, row?.extra?.x, x.spec) : '') + (y ? item(y.name, shown(p), y.spec) : '');
      } else if (s.style === 'composition') {
        const wedges = wedgesOf(p), parts = measures.slice(1);
        swatch = `<svg class="cmp-swatch-pic" viewBox="0 0 14 14" aria-hidden="true">${wedges ? pieSVG(wedges, 7, 7, 6.5) : `<circle cx="7" cy="7" r="6.5" fill="${C.MISSING}"/>`}</svg>`;
        text = item(measures[0]?.name || '', shown(p), spec) + (wedges ? `<span class="cmp-parts">${wedges.map(w => `<span><i style="background:${esc(w.colour)}"></i>${esc(parts[w.index]?.name || '')} <b>${esc(share(w.share))}</b></span>`).join('')}</span>` : '');
      } else {
        swatch = `<i class="cmp-swatch${s.style === 'symbols' ? ' is-circle' : ''}" style="background:${esc(s.style === 'symbols' ? circleOf(p) : cardFill(p))}" aria-hidden="true"></i>`;
        text = item(measures[0]?.name || C.output(s.output).label, shown(p), spec);
      }
      return `<p class="cmp-key">${swatch}<span class="cmp-key-text">${text}</span></p>`;
    }
    // A circle or pie on a card's shape: at the place's label point (a
    // municipality's own shape: its middle), the largest place in the
    // comparison reaching `R`, the others by area, as on the map.
    function markHTML(p, at, R) {
      const v = shown(p), max = biggest();
      if (!at || !finite(v) || !(v > 0) || !(max > 0)) return '';
      const r = Math.max(3.5, R * Math.sqrt(v / max)), [x, y] = at;
      if (s.style === 'symbols') return `<circle class="cmp-mark" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${circleOf(p)}" stroke="#fff" stroke-width="1"/>`;
      const wedges = wedgesOf(p);
      return `<g class="cmp-mark">${wedges ? pieSVG(wedges, x, y, r) : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${C.MISSING}"/>`}</g>`;
    }

    // ---------- on the map ----------
    function layers() {
      if (lifts) return true;
      const root = ctx.root(); if (!root) return false;
      // Under the circles and pies, over the countries; the numbers on top.
      lifts = root.insert('g', '.map-symbols').attr('class', 'cmp-lifts').attr('aria-hidden', 'true');
      badges = root.append('g').attr('class', 'cmp-badges').attr('aria-hidden', 'true');
      return true;
    }
    function draw(fresh) {
      // A page that draws its own map (the globe) is told what to show: the
      // chosen places, numbered, while the map shows (none with the grid open).
      if (ctx.mark) { ctx.mark({picks: st.view === 'map' ? st.picks.map((p, i) => ({...p, n: i + 1})) : [], fresh, anchor: anchorOf, fill: fillOf, members: membersOf}); return; }
      if (!layers()) return;
      const path = ctx.path(), projection = ctx.projection(), onMap = st.view === 'map' && path;
      const areas = onMap && s.level !== 'municipal' ? st.picks.filter(p => p.kind !== 'municipality') : [];
      lifts.selectAll('g.cmp-lift').data(areas, p => p.id).join(enter => {
        const g = enter.append('g').attr('class', 'cmp-lift');
        g.append('path').attr('class', 'cmp-shadow'); g.append('path').attr('class', 'cmp-shape');
        return g;
      }).classed('is-new', p => p.id === fresh)
        .each(function (p) { const d = path(collection(p)) || ''; d3.select(this).selectAll('path').attr('d', d); });
      ctx.countryLayer()?.classed('cmp-faded', areas.length > 0);
      points = new Map();
      const numbered = onMap && projection ? st.picks.filter(p => (p.kind === 'municipality') === (s.level === 'municipal')) : [];
      for (const p of numbered) { const a = anchorOf(p), xy = a && projection(a); if (xy && xy.every(finite)) points.set(p.id, xy); }
      badges.selectAll('g.cmp-badge').data(numbered.filter(p => points.has(p.id)), p => p.id).join(enter => {
        const g = enter.append('g').attr('class', 'cmp-badge');
        g.append('circle').attr('r', 11); g.append('text');
        return g;
      }).select('text').text(p => st.picks.indexOf(p) + 1);
      paint(); relative();
    }
    function paint() { lifts?.selectAll('.cmp-shape').attr('fill', p => fillOf(p)); }
    // Shadows, lifts and numbers keep their size on screen while the map zooms.
    function relative() {
      if (!lifts) return;
      const k = ctx.zoomK() || 1;
      lifts.selectAll('.cmp-shadow').attr('transform', `translate(${2 / k},${5 / k})`);
      lifts.selectAll('.cmp-shape').attr('transform', `translate(0,${-2 / k})`);
      badges.selectAll('g.cmp-badge').attr('transform', p => { const xy = points.get(p.id); return xy ? `translate(${xy[0]},${xy[1]}) scale(${1 / k})` : null; });
    }
    function municipalIds() { return st.view === 'map' ? st.picks.filter(p => p.kind === 'municipality').map(p => p.id) : []; }

    // ---------- choosing ----------
    function note(text) {
      st.note = text || ''; clearTimeout(noteTimer);
      if (text) noteTimer = setTimeout(() => { st.note = ''; renderTray(); }, 5000);
      if (tray.hidden && text) ctx.status(text); else renderTray();
    }
    function changed(fresh) {
      st.key = st.picks.length ? (st.key || keyNow()) : null;
      draw(fresh); renderTray();
      if (s.level === 'municipal') ctx.repaintTiles();
    }
    function toggle(pick) {
      const i = st.picks.findIndex(p => p.id === pick.id);
      if (i >= 0) { st.picks.splice(i, 1); changed(); return; }
      if (st.picks.length >= MAX) { note(`Up to ${MAX} places at once. Remove one to add another.`); return; }
      st.picks.push(pick); st.note = '';
      if (pick.kind === 'municipality' && !pick.location) locate(pick);
      changed(pick.id);
    }
    // A municipality found by Search or a link gets its number at its label point.
    async function locate(pick) {
      const point = await ctx.municipalAnchor(pick.country, pick.id).catch(() => null);
      if (point && has(pick.id)) { pick.location = point; draw(); }
    }
    function seen() { store.set(SEEN, '1'); updateButton(); }
    function setPicking(on) {
      st.picking = on;
      if (!on) { st.picks = []; st.key = null; st.note = ''; }
      seen(); ctx.unpin();
      draw(); renderTray(); updateButton();
      if (s.level === 'municipal') ctx.repaintTiles();
    }
    // map.js asks before acting on a click: true means it was a pick.
    function click(event, target) {
      if (st.view === 'grid') return true;
      const shift = Boolean(event.shiftKey) && !st.picking;
      if (!st.picking && !shift) return false;
      // At the municipal level another country is a way to get there.
      if (s.level === 'municipal' && target.kind === 'country') return !shift && target.id === s.country;
      const pick = pickFor(target);
      if (!pick) return !shift;
      if (shift) { st.picking = true; seen(); ctx.unpin(); updateButton(); }
      toggle(pick);
      return true;
    }
    function hint(target, base) {
      if (st.view === 'grid') return base;
      const pick = pickFor(target);
      if (!st.picking) return pick && base ? base + ' · Shift-click to compare' : base;
      if (!pick) return s.level === 'municipal' && target.kind === 'country' && target.id !== s.country ? base : '';
      return has(pick.id) ? 'In the comparison · click to remove' : st.picks.length >= MAX ? `Up to ${MAX} places: remove one to add this` : 'Click to add to the comparison';
    }
    // Search adds a place while choosing, if it is the kind being compared.
    function search(result) {
      if (!st.picking || st.view === 'grid') return false;
      const key = keyNow();
      let pick = null;
      if (result.kind === 'country' && key === 'national') pick = {id: result.id, kind: 'country', name: result.name};
      else if (result.kind === 'group' && key === 'regional:' + result.scheme) pick = {id: result.id, kind: 'group', name: C.groupName(ctx.groups.get(result.id), true)};
      else if (result.kind === 'municipality' && key === 'municipal') pick = {id: result.id, kind: 'municipality', name: result.name, area: result.area, country: result.country, location: null};
      if (!pick) { note(`This comparison is of ${noun(key)}. Change Level to compare other kinds of place.`); return true; }
      if (has(pick.id)) note(pick.name + ' is already in the comparison.'); else toggle(pick);
      return true;
    }

    // ---------- the tray under the map, and Compare by the button ----------
    function renderTray() {
      const on = st.picking && st.view === 'map', n = st.picks.length;
      tray.hidden = actions.hidden = !on;
      const label = st.busy ? 'Loading…' : n >= 2 ? 'Compare ' + n : 'Compare';
      if (goButton.textContent !== label) goButton.textContent = label;
      goButton.disabled = n < 2 || st.busy;
      if (!on) return;
      const many = noun(keyNow());
      const chips = st.picks.map((p, i) => `<li class="cmp-chip"><i aria-hidden="true">${i + 1}</i><span title="${esc(p.name)}">${esc(p.name)}</span><button type="button" data-cmp-remove="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">×</button></li>`).join('');
      const text = st.note || (!n ? `Tap or click up to ${MAX} ${many} on the map, or find them with Search.` : n === 1 ? 'Add at least one more to compare.' : '');
      const html = (n ? `<ol class="cmp-chips" aria-label="Chosen ${esc(many)}">${chips}</ol>` : '') +
        `<p class="cmp-tray-text${st.note ? ' is-note' : ''}" role="status" aria-live="polite">${esc(text)}</p>`;
      // Drawn again only when it changes, so a map reload does not redraw it under a finger.
      if (html !== trayHTML) { tray.innerHTML = html; trayHTML = html; }
    }
    function updateButton() {
      const on = st.picking && st.view === 'map';
      button.setAttribute('aria-pressed', String(on));
      button.title = on ? 'Stop comparing and clear the chosen places' : 'Compare places side by side';
      const fresh = !store.get(SEEN) && new Date().toISOString().slice(0, 10) <= NEW_UNTIL;
      button.querySelector('.cmp-new').hidden = !fresh;
      if (!fresh) button.classList.remove('is-nudging');
    }
    // A short pulse the first time someone sees the Maps tab, nothing after.
    function nudge() {
      if (!visible() || store.get(SEEN) || store.get(NUDGED) || new Date().toISOString().slice(0, 10) > NEW_UNTIL) return;
      store.set(NUDGED, '1');
      button.classList.add('is-nudging');
      button.addEventListener('animationend', () => button.classList.remove('is-nudging'), {once: true});
    }

    // ---------- figures ----------
    async function load(picks) {
      const out = new Map();
      if (picks[0]?.kind === 'municipality') {
        const [rows, areas] = await Promise.all([
          Promise.all(picks.map(p => ctx.json('/api/municipal/unit?' + new URLSearchParams({id: p.id}))
            .then(d => d.row, error => { throw Error(p.name + ': ' + (error.message || 'its figures could not be loaded')); }))),
          // Its area is a fact on the card; a card shows without it.
          Promise.all(picks.map(p => ctx.json('/api/municipal/area?' + new URLSearchParams({id: p.id})).then(d => d.area_km2, () => null)))]);
        picks.forEach((p, i) => {
          const r = rows[i] || {};
          out.set(p.id, {population: r.population, rural_share: r.rural_share, name: r.name, area: r.admin_names?.[0], calculated: false, km2: areas[i], raw: r.values || {},
            values: Object.fromEntries(STATS.map(stat => { const v = r.values?.[stat.id]; return [stat.id, v ? {mean: v.mean ?? null, p5: v.low ?? null, p95: v.high ?? null} : null]; }))});
        });
        return out;
      }
      const payloads = await Promise.all(STATS.map(stat => ctx.values(stat.id)));
      const indexes = payloads.map(payload => new Map(payload.rows.map(r => [r.id, r])));
      for (const p of picks) {
        let first = null; const values = {};
        STATS.forEach((stat, i) => {
          const row = indexes[i].get(p.id); if (!row) { values[stat.id] = null; return; }
          first = first || row;
          const v = row.v || {}, calc = Boolean(v.calculated);
          values[stat.id] = {mean: v.mean ?? null, p5: calc ? null : v.p5 ?? null, p95: calc ? null : v.p95 ?? null};
        });
        out.set(p.id, {population: first?.population, members: first?.members, calculated: Boolean(first?.calculated || first?.v?.calculated), values});
      }
      return out;
    }
    // What and where the place is; its people are in the panel below.
    function subline(p, d) {
      if (p.kind === 'country') { const e = ctx.entities.get(p.id) || {}; return [C.INCOME[e.income], e.wb_region].filter(Boolean).join(' · '); }
      if (p.kind === 'group') {
        const g = ctx.groups.get(p.id), n = d?.members?.length || 0;
        return [SCHEME_ONE[g?.scheme] || 'Region', n ? n + (n === 1 ? ' country or territory' : ' countries and territories') : ''].filter(Boolean).join(' · ');
      }
      return [p.area, ctx.entities.get(p.country)?.name].filter(Boolean).join(', ');
    }
    // The small panel of context figures: its people (SPOT) and its GDP
    // (World Bank, economy.py). A municipality has no GDP of its own, so it
    // shows its country's GDP per person, labelled as national.
    function context(p) {
      const d = st.data.get(p.id) || {}, place = p.kind === 'country' ? ctx.entities.get(p.id) : p.kind === 'group' ? ctx.groups.get(p.id) : null;
      const pop = place?.population ?? d.population, rural = place ? place.rural_share : d.rural_share, urban = finite(rural) ? (1 - rural) * 100 : null;
      const out = [{label: 'Population', column: 'Population', value: pop, text: count(pop)},
        {label: 'Urban population', column: 'Urban population (%)', value: urban, text: finite(urban) ? nf(urban, 1) + '%' : 'Unavailable'}];
      if (p.kind === 'municipality') {
        const c = ctx.entities.get(p.country);
        out.push({label: 'Area', column: 'Area (km²)', value: d.km2, text: km2(d.km2)},
          {label: 'National GDP per person', column: 'National GDP per person (current US$)', value: c?.gdp_per_cap, text: usd(c?.gdp_per_cap)});
      } else {
        out.push({label: 'GDP', column: 'GDP (current US$)', value: place?.gdp, text: usd(place?.gdp)},
          {label: 'GDP per person', column: 'GDP per person (current US$)', value: place?.gdp_per_cap, text: usd(place?.gdp_per_cap)});
      }
      // A region where some members have no GDP (Taiwan, Yemen) says how much it covers.
      const share = p.kind === 'group' && finite(place?.gdp) ? place.gdp_people : null;
      return {items: out, share, note: finite(share) && share < .995 ? `GDP of places with ${Math.floor(share * 100)}% of its people` : ''};
    }
    // Where the GDP is from is on the Credits page and in saved files'
    // captions, not on the cards (Ed, 6 Dec 2026); a card says only when its
    // GDP leaves some of its people out.
    function factsHTML(p) {
      const c = context(p);
      return `<dl class="cmp-facts">${c.items.map(f => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.text)}</dd></div>`).join('')}</dl>` +
        (c.note ? `<p class="cmp-facts-note">${esc(c.note)}.</p>` : '');
    }
    function cardHTML(p, i, max) {
      const d = st.data.get(p.id) || {values: {}};
      const rows = STATS.map(stat => {
        const v = d.values[stat.id] || {}, mean = v.mean, w = stat.kind === 'pct' ? mean : finite(mean) && max[stat.id] > 0 ? mean / max[stat.id] * 100 : null;
        const range = !stat.range ? '' : finite(v.p5) && finite(v.p95) ? `5th–95th: ${mass(v.p5)} to ${mass(v.p95)}` : d.calculated ? 'Mean only: calculated from its countries' : '';
        return `<div class="cmp-row" data-stat="${stat.id}" style="--c:${stat.colour}"><dt>${esc(stat.label)}</dt><dd class="cmp-value">${esc(formatStat(stat, mean))}</dd>` +
          `<dd class="cmp-viz"><span class="cmp-bar" aria-hidden="true"><i style="width:${finite(w) && w > 0 ? Math.max(1.5, Math.min(100, w)).toFixed(1) : 0}%"></i></span>${range ? `<span class="cmp-range">${esc(range)}</span>` : ''}</dd></div>`;
      }).join('');
      return `<article class="cmp-card" data-id="${esc(p.id)}" aria-label="${esc(i + 1 + '. ' + p.name)}"><div class="cmp-sil"><svg aria-hidden="true" focusable="false"></svg><span class="cmp-num" aria-hidden="true">${i + 1}</span></div>${keyHTML(p)}` +
        `<button type="button" class="cmp-remove" data-cmp-remove="${esc(p.id)}" aria-label="Remove ${esc(p.name)}" title="Remove">×</button>` +
        `<div class="cmp-card-body"><h3>${esc(p.name)}</h3><p class="cmp-sub">${esc(subline(p, d))}</p>${factsHTML(p)}<dl class="cmp-rows">${rows}</dl></div></article>`;
    }
    function renderGrid() {
      const n = st.picks.length, max = {};
      for (const stat of STATS) max[stat.id] = Math.max(0, ...st.picks.map(p => st.data.get(p.id)?.values[stat.id]?.mean).filter(finite));
      // Only the heading: what each card needs to say is on the card (Ed, 6 Dec 2026).
      $('map-compare-title').textContent = `Comparing ${n} ${noun()}`;
      $('map-compare-tab').hidden = st.key === 'municipal';
      cards.innerHTML = st.picks.map((p, i) => cardHTML(p, i, max)).join('');
      layout();
    }
    // The room the grid has, not the cards' own width, which the columns set.
    function room() { const cs = getComputedStyle(grid); return grid.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0); }
    function layout() { cards.style.setProperty('--cols', columns(st.picks.length, room() || 800)); }
    // Each card's outline: the country itself, or the region's countries in
    // colour among their neighbours, or a municipality's country small, with
    // a dot where it is, beside its own shape (whole, if that shape has not
    // come: `whole`).
    function silhouette(p, w, h, whole) {
      const pad = 6;
      let box = [[pad, pad], [w - pad, h - pad]];
      if (p.kind === 'group') {
        const shape = collection(p), view = regionView(shape.features, d3, w, h, pad);
        return {P: view.P, shape, world: true, zoomed: view.zoomed, centre: view.centre};
      }
      const shape = land(p.kind === 'country' ? p.id : p.country);
      if (!shape) return null;
      if (p.kind === 'municipality' && !whole) { const b = unitLayout(w, h).locator; box = [[b.x + 3, b.y + 3], [b.x + b.w - 3, b.y + b.h - 3]]; }
      const centre = d3.geoCentroid(shape);
      return {P: d3.geoMercator().rotate([-centre[0], 0]).fitExtent(box, shape), shape, centre, dot: p.kind === 'municipality' ? p.location : null, small: p.kind === 'municipality' && !whole};
    }
    // A municipality's own shape, drawn by the server in its card's colour
    // (a picture, like the map tiles: no municipal outline is sent), kept as
    // a data URL so saved pictures keep it. null where it cannot be drawn.
    const shapes = new Map();
    function shapeURL(p, w, h) {
      const ratio = Math.min(2, window.devicePixelRatio || 1), hex = d3.color(cardFill(p))?.formatHex()?.slice(1) || 'cdd0cc';
      return '/api/municipal/shape.png?' + new URLSearchParams({id: p.id, width: Math.max(16, Math.min(1200, Math.round(w * ratio))), height: Math.max(16, Math.min(800, Math.round(h * ratio))), fill: hex});
    }
    function shapeOf(url) {
      if (!shapes.has(url)) {
        if (shapes.size > 40) shapes.clear();
        shapes.set(url, fetch(url).then(r => r.ok ? r.blob() : null).then(blob => !blob ? null : new Promise(resolve => {
          const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => resolve(null); reader.readAsDataURL(blob);
        })).catch(() => null).then(href => { shapes.set(url, href); return href; }));
      }
      return shapes.get(url);
    }
    let worldFeatures = null;
    // A country's lakes and larger rivers (water.js), in the map's colours,
    // kept inside its outline. A region gets its large lakes only; the whole
    // world behind a spread-out region goes without.
    let water = null;
    window.SPOTWater?.load().then(data => { water = data; if (st.view === 'grid') drawSilhouettes(); }).catch(() => {});
    function waterHTML(sil, path, clip) {
      if (!water || (sil.world && !sil.zoomed)) return '';
      const [[w, s0], [e, n]] = d3.geoBounds(sil.shape), box = w <= e ? [w, s0, e, n] : null;
      const geo = list => ({type: 'GeometryCollection', geometries: list.map(item => item.geometry)});
      const rivers = sil.world ? [] : window.SPOTWater.pick(water.rivers, 3, box), lakes = window.SPOTWater.pick(water.lakes, sil.world ? 3 : 4, box), out = [];
      if (rivers.length) out.push(`<path class="cmp-river" d="${path(geo(rivers)) || ''}"/>`);
      if (lakes.length) out.push(`<path class="cmp-lake" d="${path(geo(lakes)) || ''}"/>`);
      return out.length ? `<g clip-path="url(#${clip})">${out.join('')}</g>` : '';
    }
    function drawSilhouettes() {
      worldFeatures = worldFeatures || {type: 'FeatureCollection', features: ctx.allFeatures()};
      st.picks.forEach((p, index) => {
        const svg = cards.querySelector(`.cmp-card[data-id="${CSS.escape(p.id)}"] .cmp-sil svg`); if (!svg) return;
        const r = svg.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
        if (!w || !h) return;
        // A municipality's own shape goes in beside its country once it has
        // come; until then the country is drawn small, and if it cannot come
        // the country fills the frame, as before.
        let unit = '', whole = false;
        if (p.kind === 'municipality') {
          const box = unitLayout(w, h).main, url = shapeURL(p, box.w, box.h), got = shapes.get(url);
          svg.dataset.shape = url;
          if (typeof got === 'string') unit = `<image class="cmp-unit" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="xMidYMid meet" href="${got}"/>`;
          else if (got === null) whole = true;
          else shapeOf(url).then(() => { if (svg.isConnected && svg.dataset.shape === url) drawSilhouettes(); });
        }
        const sil = silhouette(p, w, h, whole); if (!sil) { svg.innerHTML = unit; return; }
        // Cut at the frame, so a zoomed-in region's neighbours stay light in saved files.
        sil.P.clipExtent([[-2, -2], [w + 2, h + 2]]);
        const path = thinPath(d3, sil.P, sil.world ? .9 : .5), parts = [], d = path(sil.shape) || '', clip = 'cmp-clip-' + index;
        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        if (sil.world) parts.push(`<path class="cmp-world" d="${path(worldFeatures) || ''}"/>`);
        parts.push(`<path class="cmp-shape${p.kind === 'municipality' ? ' cmp-host' : ''}"${p.kind === 'municipality' ? '' : ` fill="${esc(cardFill(p))}"`} d="${d}"/>`);
        // Lakes and rivers sit inside the outline, which is drawn again over them.
        const wet = sil.small ? '' : waterHTML(sil, path, clip);
        if (wet) parts.push(`<defs><clipPath id="${clip}"><path d="${d}"/></clipPath></defs>`, wet, `<path class="cmp-edge" d="${d}"/>`);
        if (sil.zoomed) {
          const dots = isles(sil.shape.features, d3, sil.P, w, h);
          if (dots.length) parts.push(`<g class="cmp-isles" fill="${esc(cardFill(p))}">${dots.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5"/>`).join('')}</g>`);
        }
        const dot = sil.dot && sil.P(sil.dot);
        if (dot && dot.every(finite)) parts.push(`<circle class="cmp-dot" cx="${dot[0].toFixed(1)}" cy="${dot[1].toFixed(1)}" r="${sil.small ? 3.5 : 5}"/>`);
        // Under circles and pies, the place's circle or pie stands on it.
        if (symbolic()) {
          const b = unit ? unitLayout(w, h).main : null, anchor = b ? null : anchorOf(p), q = anchor && sil.P(anchor);
          const at = b ? [b.x + b.w / 2, b.y + b.h / 2] : q && q.every(finite) ? q : null;
          parts.push(markHTML(p, at, b ? Math.min(b.w, b.h) * .4 : Math.min(h * .34, w * .2)));
        }
        svg.innerHTML = unit + parts.join('');
      });
    }

    // ---------- flying between the map and the cards ----------
    // Each place's outline is drawn once, in its card's frame, then moved:
    // scaled and placed over its spot on the map at one end, in its card at
    // the other. A municipality flies as a dot. The cards and the map are
    // never on screen together, so each end is measured while it shows.
    function mapView() {
      const area = chart.getBoundingClientRect(), M = ctx.liveProjection();
      return area.width && M ? {area, M} : null;
    }
    function cardFrames() {
      const list = [];
      st.picks.forEach((p, i) => {
        const svg = cards.querySelector(`.cmp-card[data-id="${CSS.escape(p.id)}"] .cmp-sil svg`); if (!svg) return;
        const r = svg.getBoundingClientRect(); if (!r.width || !r.height) return;
        const w = Math.round(r.width), h = Math.round(r.height);
        const whole = p.kind === 'municipality' && shapes.get(shapeURL(p, unitLayout(w, h).main.w, unitLayout(w, h).main.h)) === null;
        const sil = silhouette(p, w, h, whole); if (!sil) return;
        let d, c = sil.centre;
        if (p.kind === 'municipality') {
          if (!p.location) return;
          const q = sil.P(p.location); if (!q || !q.every(finite)) return;
          c = p.location; d = `M${q[0] - 6},${q[1]}a6,6 0 1,0 12,0a6,6 0 1,0 -12,0`;
        } else d = thinPath(d3, sil.P, .6)(sil.shape);
        if (d) list.push({i, p, sil, c, d, fill: p.kind === 'municipality' ? 'var(--ink)' : cardFill(p), card: [r.left, r.top, 1]});
      });
      return list;
    }
    function onMap(list, view) {
      if (!view) return [];
      return list.filter(f => {
        const k = f.p.kind === 'municipality' ? 1 : view.M.scale() / f.sil.P.scale(), a = view.M(f.c), q = f.sil.P(f.c);
        if (!a || !q || !a.every(finite) || !q.every(finite)) return false;
        f.map = [view.area.left + a[0] - k * q[0], view.area.top + a[1] - k * q[1], k];
        return true;
      });
    }
    function animate(list, from, to) {
      if (!list.length || reduced()) return Promise.resolve();
      if (!fly) { fly = d3.select(document.body).append('svg').attr('class', 'cmp-fly').attr('aria-hidden', 'true'); }
      const tf = a => `translate(${a[0]},${a[1]}) scale(${a[2]})`;
      const paths = fly.selectAll('path').data(list).join('path').attr('d', f => f.d).attr('fill', f => f.fill).attr('transform', f => tf(f[from]));
      return paths.transition().delay(f => f.i * 90).duration(720).ease(d3.easeCubicInOut)
        .attrTween('transform', f => { const I = d3.interpolateArray(f[from], f[to]); return t => tf(I(t)); })
        .end().catch(() => {}).then(() => { fly.selectAll('path').remove(); });
    }

    // ---------- the grid ----------
    async function open(options = {}) {
      if (st.picks.length < 2 || st.view === 'grid' || st.busy) return;
      const token = ++st.token;
      st.busy = true; renderTray();
      try { st.data = await load(st.picks); }
      catch (error) { st.busy = false; note(error.message || 'The figures could not be loaded. Please try again.'); return; }
      st.busy = false;
      if (token !== st.token) return;
      // A press of Compare never does nothing (Ed, 5 Dec 2026: nothing
      // happened on the globe at Municipalities): if the grid cannot be
      // shown, the map comes back and the strip says what went wrong.
      try { show(options, token); }
      catch (error) {
        console.error('Compare places could not open', error);
        grid.hidden = true; grid.classList.remove('is-in', 'is-done'); main.classList.remove('is-comparing');
        st.view = 'map'; setURL(); updateButton(); renderTray();
        note('The comparison could not open: ' + (error?.message || error) + '. Please try again.');
      }
    }
    // The outlines, the numbers on the map and the flight to the cards only
    // dress the grid: one that fails is left out and the figures still show.
    function dressing(step) {
      try { return step(); } catch (error) { console.error('Compare places', error); return null; }
    }
    function show(options, token) {
      for (const p of st.picks) { const d = st.data.get(p.id); if (p.kind === 'municipality' && d?.name) { p.name = d.name; p.area = p.area || d.area; } }
      seen(); dressing(ctx.unpin);
      const view = options.animate === false ? null : dressing(mapView);
      st.view = 'grid';
      grid.classList.remove('is-in', 'is-done');
      main.classList.add('is-comparing'); grid.hidden = false;
      renderTray(); updateButton(); renderGrid(); dressing(draw); setURL();
      if (s.level === 'municipal') dressing(ctx.repaintTiles);
      // On a phone the grid starts where the map did; bring its heading into view.
      if (grid.getBoundingClientRect().top < 0) grid.scrollIntoView({block: 'start'});
      dressing(drawSilhouettes);
      $('map-compare-title').focus({preventScroll: true});
      const list = dressing(() => onMap(cardFrames(), view)) || [];
      const done = () => { if (token === st.token) grid.classList.add('is-in', 'is-done'); };
      requestAnimationFrame(() => {
        grid.classList.add('is-in');
        let flight = null;
        try { flight = animate(list, 'map', 'card'); } catch (error) { console.error('Compare places', error); }
        if (flight) flight.then(done, done); else done();
      });
      // The cards' figures show even if the flight never ends.
      setTimeout(done, 2500);
    }
    function close(options = {}) {
      if (st.view !== 'grid') return;
      const token = ++st.token, list = options.animate === false ? [] : cardFrames();
      grid.classList.remove('is-in', 'is-done'); grid.hidden = true;
      main.classList.remove('is-comparing');
      st.view = 'map'; setURL(); updateButton(); renderTray();
      ctx.resize();
      // Fly back from where the cards were to the map, now that it shows again.
      const back = onMap(list, mapView());
      const done = () => { if (token !== st.token) return; draw(); if (s.level === 'municipal') ctx.repaintTiles(); };
      if (back.length && !reduced()) animate(back, 'card', 'map').then(done); else done();
      if (options.focus !== false) button.focus({preventScroll: true});
    }
    function removeCard(id) {
      st.picks = st.picks.filter(p => p.id !== id);
      if (st.picks.length < 2) { close({animate: false}); changed(); return; }
      renderGrid(); grid.classList.add('is-in', 'is-done'); drawSilhouettes(); setURL();
    }
    function setURL() {
      const url = new URL(location.href);
      if (st.view === 'grid') url.searchParams.set('compare', st.picks.map(p => p.id).join(',')); else url.searchParams.delete('compare');
      history.replaceState(null, '', url);
    }
    // For save.js: one row per place, each figure's mean and, where the
    // release has them, its 5th and 95th percentiles, at full precision.
    function table() {
      if (st.view !== 'grid') return null;
      const keys = ['place_id', 'place'], groups = st.picks.some(p => p.kind === 'group');
      if (st.picks.length) keys.push(...context(st.picks[0]).items.map(f => f.column));
      if (groups) keys.push('GDP coverage (% of population)');
      for (const stat of STATS) { const base = `${stat.label} (${stat.unit})`; keys.push(base + ' mean'); if (stat.range) keys.push(base + ' 5th percentile', base + ' 95th percentile'); }
      const rows = st.picks.map(p => {
        const d = st.data.get(p.id) || {values: {}}, row = {place_id: p.id, place: p.name}, c = context(p);
        for (const f of c.items) row[f.column] = finite(f.value) ? f.value : '';
        if (groups) row['GDP coverage (% of population)'] = finite(c.share) ? c.share * 100 : '';
        for (const stat of STATS) { const v = d.values[stat.id] || {}, base = `${stat.label} (${stat.unit})`; row[base + ' mean'] = v.mean ?? ''; if (stat.range) { row[base + ' 5th percentile'] = v.p5 ?? ''; row[base + ' 95th percentile'] = v.p95 ?? ''; } }
        return row;
      });
      return {keys, rows};
    }
    function title() {
      const names = st.picks.map(p => p.name), list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names.join('');
      return `Comparing ${st.picks.length} ${noun()}: ${list}`;
    }
    function caption() {
      const parts = ['Means. Bars compare the places shown: percentages against 100%, other figures against the largest place'];
      if (st.picks.some(p => st.data.get(p.id)?.calculated)) parts.push(C.REGION_NOTE);
      parts.push('Shapes are not to scale. Boundaries: Natural Earth' + (st.key === 'municipal' ? '; municipal areas derived from GADM' : ''));
      parts.push((st.key === 'municipal' ? 'National GDP per person' : 'GDP') + ': World Bank, World Development Indicators, current US$');
      return parts;
    }

    // ---------- a link that opens a comparison ----------
    async function ready() {
      nudge();
      if (!pending || !visible() || !chart.clientWidth || s.loading || !ctx.geometryReady()) return;
      const ids = parseList(pending); pending = null;
      let level = 'national', scheme = null, country = null, picks = [];
      if (ctx.entities.has(ids[0])) picks = ids.filter(id => ctx.entities.has(id)).map(id => ({id, kind: 'country', name: ctx.entities.get(id).name}));
      else if (ctx.groups.has(ids[0])) {
        scheme = ctx.groups.get(ids[0]).scheme; level = 'regional';
        picks = ids.filter(id => ctx.groups.get(id)?.scheme === scheme).map(id => ({id, kind: 'group', name: C.groupName(ctx.groups.get(id), true)}));
      } else {
        level = 'municipal';
        picks = ids.filter(id => ctx.entities.has(id.split('.')[0])).map(id => ({id, kind: 'municipality', name: id, country: id.split('.')[0], location: null}));
        country = picks[0]?.country;
      }
      if (picks.length < 2) { setURL(); return; }
      if (keyNow() !== (level === 'regional' ? 'regional:' + scheme : level) || (level === 'municipal' && s.country !== country)) await ctx.goTo(level, scheme, country);
      st.picks = picks; st.key = keyNow(); st.picking = true; seen();
      picks.filter(p => p.kind === 'municipality').forEach(locate);
      draw(); updateButton();
      await open({animate: false});
    }
    // After the map reloads: a new level or grouping starts a new comparison.
    function refreshed() {
      if (st.picks.length && st.key && st.key !== keyNow()) {
        if (st.view === 'grid') close({animate: false, focus: false});
        st.picks = []; st.key = null;
        note('A comparison stays at one level, so the chosen places were cleared.');
      }
      draw(); renderTray();
      // A new output or style recolours the cards and says so.
      if (st.view === 'grid') { renderGrid(); drawSilhouettes(); }
      ready();
    }

    // ---------- wiring ----------
    button.addEventListener('click', gate(() => { if (st.view !== 'grid') setPicking(!st.picking); }));
    for (const box of [actions, tray, grid]) box.addEventListener('click', gate(event => {
      const b = event.target.closest('button'); if (!b) return;
      if (b.dataset.cmpRemove) { if (st.view === 'grid') removeCard(b.dataset.cmpRemove); else { const p = st.picks.find(x => x.id === b.dataset.cmpRemove); if (p) toggle(p); } }
      else if ('cmpGo' in b.dataset) open();
      else if ('cmpCancel' in b.dataset) { setPicking(false); button.focus({preventScroll: true}); }
      else if ('cmpBack' in b.dataset) close();
      else if ('cmpTab' in b.dataset) ctx.onCompareTab?.(st.picks.map(p => p.id));
    }));
    // Pointing at a figure lights it up in every card.
    cards.addEventListener('pointerover', gate(event => {
      const row = event.target.closest('.cmp-row'), key = row?.dataset.stat;
      cards.querySelectorAll('.cmp-row.is-lit').forEach(r => { if (r.dataset.stat !== key) r.classList.remove('is-lit'); });
      if (key) cards.querySelectorAll(`.cmp-row[data-stat="${key}"]`).forEach(r => r.classList.add('is-lit'));
    }));
    cards.addEventListener('pointerleave', gate(() => cards.querySelectorAll('.cmp-row.is-lit').forEach(r => r.classList.remove('is-lit'))));
    document.addEventListener('keydown', gate(event => {
      if (event.key !== 'Escape' || !visible() || document.querySelector('.spot-share:not([hidden]), dialog[open]')) return;
      if (event.target.closest?.('input, select, textarea, .map-popover')) return;
      if (st.view === 'grid') { event.preventDefault(); close(); }
      else if (st.picking) { event.preventDefault(); setPicking(false); }
    }));
    if (window.ResizeObserver) new ResizeObserver(() => {
      if (!live() || st.view !== 'grid' || grid.clientWidth === lastWidth) return;
      lastWidth = grid.clientWidth; layout(); drawSilhouettes();
    }).observe(grid);
    updateButton();

    const quiet = fn => (...a) => live() ? fn(...a) : undefined;
    const instance = {click: (...a) => live() && click(...a), hint: quiet(hint), search: (...a) => live() && search(...a), draw: quiet(draw), paint: quiet(paint), relative: quiet(relative),
      refreshed: quiet(refreshed), ready: quiet(ready), municipalIds, table, title, caption,
      get picking() { return st.picking; }, get open() { return st.view === 'grid'; }, picks: () => st.picks.map(p => ({...p})),
      // the map gives way to the globe, or the globe to the map: places being picked are let go, and the cards close
      sleep() { if (st.view === 'grid') close(); if (st.picking) setPicking(false); },
      wake() { api.active = instance; updateButton(); }};
    api.active = instance;
    return instance;
  }

  const api = {create, columns, mass, formatStat, people, count, usd, km2, unitLayout, parseList, mainland, focus, regionView, isles, thinPath, pieSVG, gridSwatch, LAND, CIRCLE, STATS, MAX, active: null};
  if (typeof window !== 'undefined') window.SPOTMapCompare = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
