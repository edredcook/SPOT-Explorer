'use strict';
// The Maps tab's flat map and the globe as one view (Ed, 16 Dec 2026: "retain all the functionality and everything from
// the map and the globe, but make them able to merge seamlessly from one to the other"). The flat map (map.js) and the
// globe (globe.js and globe-explore.js, loaded the first time the globe is wanted) share the tab's controls, and only the
// one on show answers them. The tool at the top of the map's tools, and the Globe and Maps tabs, roll the map up into the
// globe and flatten it back: every shared choice goes across (Detail, the place, Map style and its choices, the key, the
// look, names, lakes, the card on show and Back), the other's camera is put on the same place, a picture is taken of each,
// and one bends into the other (globe-morph.js) while the frame grows or shrinks to the other's height.
(function () {
  const $ = id => document.getElementById(id);
  const M = () => window.SPOTMorph;
  const SEA = '#72a0cf';
  let DURATION = 1600;
  const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const D2R = Math.PI / 180;
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  const frame = () => new Promise(ok => requestAnimationFrame(() => ok()));

  let opts = null, map = null, mode = 'map', wanted = null, busy = false, morph = null;
  // the globe once loaded: its page (globe.js: api, EX, look and switches) and its Maps-tab ways (globe-explore.js)
  let page = null, globe = null, loading = null;

  // ---------- the globe's scripts, the first time it is wanted ----------
  const SCRIPTS = ['vendor/three-0.128.0.min.js', 'globe-core.js', 'globe-municipal.js', 'globe-aliens.js', 'globe-standoff.js', 'globe-explore.js', 'globe.js'];
  function loadGlobe(state, look) {
    if (loading) return loading;
    warm(look.look);
    loading = new Promise((ready, failed) => {
      window.SPOTGlobeHost = {
        live: () => mode === 'globe', state, look: look.look, strength: look.strength, water: state.water,
        onProfile: id => opts.onProfile?.(id), onCompare: ids => opts.onCompare?.(ids),
        ready(p) { if (!p.EX) { failed(Error('The globe did not start.')); return; } page = p; globe = p.EX; ready(); },
        failed,
      };
      // in order (async false), each once: three.js first, the page's own script last
      for (const src of SCRIPTS) {
        if (document.querySelector(`script[src="/static/${src}"]`)) continue;
        const s = document.createElement('script'); s.src = '/static/' + src; s.async = false;
        s.onerror = () => failed(Error('The globe could not be loaded.'));
        document.head.append(s);
      }
    });
    loading.catch(() => { loading = null; });
    return loading;
  }
  // Pointing at the roll-up tool or the Globe tab starts the scripts loading, so the globe is ready sooner.
  // The globe's first picture needs the world outline, the lakes and its look's picture: they download with the scripts.
  const LOOK_PICTURES = {relief: 'relief.webp', satellite: 'satellite.jpg', night: 'night.jpg'};
  function preload(href, as) {
    if (document.querySelector(`link[href="${href}"],script[src="${href}"]`)) return;
    const l = document.createElement('link'); l.rel = 'preload'; l.as = as; l.href = href;
    if (as === 'fetch') l.crossOrigin = 'anonymous';
    document.head.append(l);
  }
  function warm(look) {
    for (const src of SCRIPTS) preload('/static/' + src, 'script');
    preload('/static/assets/home_world.json', 'fetch');
    preload('/static/assets/map_water.json', 'fetch');
    const pic = LOOK_PICTURES[typeof look === 'string' ? look : (map ? lookToGlobe(map.state()).look : null)];
    if (pic) preload('/static/assets/globe/looks/' + pic, 'image');
  }

  // ---------- looks ----------
  // The map's looks and the globe's: Plain is the globe's Painted, Relief and Satellite are both's, Street is the globe's
  // relief with Esri's street map over it; the globe's Night has no flat look, so the map keeps its own.
  function lookToGlobe(st) {
    if (st.look === 'plain') return {look: 'painted', strength: null, street: false};
    if (st.look === 'street') return {look: 'relief', strength: null, street: true};
    return {look: st.look, strength: st.colour ?? null, street: false};
  }
  function lookToMap(g, street, st) {
    if (street) return {look: 'street', colour: null};
    if (g.look === 'painted') return {look: 'plain', colour: null};
    if (g.look === 'night') return st.look === 'street' ? {look: 'relief', colour: null} : {look: st.look, colour: st.colour};
    return {look: g.look, colour: g.strength};
  }

  // ---------- the frame ----------
  const atlas = () => $('atlas'), stage = () => $('map-stage');
  function setMode(next) {
    mode = next;
    atlas().dataset.view = next;
    const tool = $('map-morph-toggle'), globeNow = next === 'globe';
    if (tool) { const label = globeNow ? 'Flatten the globe into a map' : 'Roll the map up into a globe'; tool.setAttribute('aria-label', label); tool.title = globeNow ? 'Flatten into a map' : 'Roll up into a globe'; }
    $('map-tool-layers')?.setAttribute('aria-label', globeNow ? 'Globe look and layers' : 'Map look and layers');
    $('map-layers-panel')?.setAttribute('aria-label', globeNow ? 'Globe look and layers' : 'Map look and layers');
    // the Save bar under the frame saves whichever is showing (save.js)
    const lab = document.querySelector('.spot-bar [data-share="map"]')?.closest('.spot-bar')?.querySelector('.lab');
    if (lab) lab.textContent = globeNow ? 'Save globe' : 'Save map';
    opts.onMode?.(next);
  }
  // While one turns into the other: the frame at a set height, each view laid out at its own size beneath the canvas.
  function hold(h, sizes) {
    const st = stage(); st.classList.add('is-morphing'); atlas().classList.add('is-morphing');
    st.style.height = h + 'px';
    st.style.setProperty('--flat-h', sizes.flat + 'px'); st.style.setProperty('--globe-h', sizes.globe + 'px'); st.style.setProperty('--morph-h', Math.max(sizes.flat, sizes.globe) + 'px');
  }
  // Names are not bent: the flat map's fade out as it starts to roll up (or in as it lands flat), the globe's fade in as it
  // lands (or out as it starts to flatten), each where its own view draws them, over the bending pictures, which have none.
  const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  function names(t) {
    const flat = $('world-map-chart')?.querySelector('.map-labels'), round = 1 - smooth(.86, 1, t);
    if (flat) flat.style.opacity = 1 - smooth(0, .14, t);
    for (const id of ['gx-marks', 'glabels']) { const el = $(id); if (el) el.style.opacity = 1 - round; }
  }
  function release() {
    const st = stage(); st.classList.remove('is-morphing', 'is-bending'); atlas().classList.remove('is-morphing');
    const flat = $('world-map-chart')?.querySelector('.map-labels'); if (flat) flat.style.opacity = '';
    for (const id of ['gx-marks', 'glabels']) { const el = $(id); if (el) el.style.opacity = ''; }
    st.style.height = ''; ['--flat-h', '--globe-h', '--morph-h'].forEach(p => st.style.removeProperty(p));
    $('map-morph').hidden = true;
  }
  // the globe's frame as it will be: its stage's height and the globe's own area
  function globeSizes() {
    const was = atlas().dataset.view; atlas().dataset.view = 'globe';
    const out = {stage: stage().offsetHeight, globe: $('gstage').clientHeight, width: $('gstage').clientWidth};
    atlas().dataset.view = was; return out;
  }

  // ---------- pictures ----------
  // The flat map as it is on the page: its layers drawn in order, each with its opacity and blend (relief lies over the
  // colours in soft light), on the sea. Pictures from Esri come along (they are loaded for reading back); any that
  // cannot be read are left out.
  const SVG_PROPS = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linejoin', 'stroke-linecap', 'opacity', 'display', 'visibility', 'paint-order', 'vector-effect'];
  function svgPicture(svg) {
    const copy = svg.cloneNode(true), from = svg.querySelectorAll('*'), to = copy.querySelectorAll('*');
    from.forEach((el, i) => { const cs = getComputedStyle(el); to[i].setAttribute('style', SVG_PROPS.map(p => p + ':' + cs.getPropertyValue(p)).join(';')); });
    const r = svg.getBoundingClientRect();
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', r.width); copy.setAttribute('height', r.height);
    ['class', 'style', 'role', 'tabindex', 'aria-label'].forEach(a => copy.removeAttribute(a));
    return new Promise(ok => {
      const img = new Image();
      img.onload = () => ok(img); img.onerror = () => ok(null);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    });
  }
  const readable = img => { try { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 1, 1); g.getImageData(0, 0, 1, 1); return true; } catch (e) { return false; } };
  async function flatPicture(ratio) { // without its names (names())
    const chart = $('world-map-chart'), box = chart.getBoundingClientRect(), W = chart.clientWidth, H = chart.clientHeight;
    const c = document.createElement('canvas'); c.width = Math.round(W * ratio); c.height = Math.round(H * ratio);
    const g = c.getContext('2d'); g.scale(ratio, ratio); g.fillStyle = getComputedStyle(stage()).backgroundColor || SEA; g.fillRect(0, 0, W, H);
    // every layer, in order, with what it takes from its host (opacity, blend)
    const jobs = [];
    for (const host of chart.children) {
      const hs = getComputedStyle(host); if (hs.display === 'none' || hs.visibility === 'hidden' || host.hidden || host.matches('.map-labels')) continue;
      const items = host.matches('svg,canvas,img') ? [host] : [...host.querySelectorAll('svg,canvas,img')];
      for (const el of items) {
        const es = el === host ? hs : getComputedStyle(el); if (es.display === 'none' || es.visibility === 'hidden') continue;
        const alpha = (el === host ? 1 : +hs.opacity) * +es.opacity, blend = es.mixBlendMode !== 'normal' ? es.mixBlendMode : hs.mixBlendMode;
        jobs.push({el, alpha, blend, pic: el.tagName.toLowerCase() === 'svg' ? svgPicture(el) : Promise.resolve(el)});
      }
    }
    for (const job of jobs) {
      const pic = await job.pic; if (!pic || !job.alpha) continue;
      if (pic.tagName === 'IMG' && (!pic.complete || !pic.naturalWidth || !readable(pic))) continue;
      if (pic.tagName === 'CANVAS' && (!pic.width || !pic.height)) continue;
      const r = job.el.getBoundingClientRect();
      g.save(); g.globalAlpha = job.alpha; if (job.blend && job.blend !== 'normal') g.globalCompositeOperation = job.blend;
      try { g.drawImage(pic, r.left - box.left, r.top - box.top, r.width, r.height); } catch (e) { /* left out */ }
      g.restore();
    }
    return c;
  }
  // The globe as it is drawn now, with its circles but not its names (names()), read back at once.
  async function globePicture() {
    const api = page.api, F = api.film, cv = $('globe-cv'), marks = $('gx-marks');
    const named = window.SPOTGlobeExplore?.active?.withoutNames?.();
    F.begin();
    try {
      F.shoot({...api.getView(), t: performance.now(), dt: 0});
      const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
      const g = c.getContext('2d'); g.drawImage(cv, 0, 0);
      if (marks?.width) g.drawImage(marks, 0, 0, c.width, c.height);
      return c;
    } catch (e) { return null; } finally { F.end(); await named?.(); }
  }

  // What the sheet shows where neither picture reaches (beyond the flat map's top and bottom, the far side): the globe's own
  // painting in its Painted and Satellite looks; else (its Relief and Night paintings are only shading) the sea.
  const base = () => ['painted', 'satellite'].includes(page.look()?.look) ? page.api.picture : null;

  // ---------- the two ends ----------
  // the flat map's end: its camera, as the morph reads it (the middle of the frame and the place there)
  function flatEnd() {
    const cam = map.camera(), cx = cam.width / 2, cy = cam.height / 2;
    return {scale: cam.scale, lam: (cx - cam.tx) / cam.scale, v0: (cam.ty - cy) / cam.scale, cx, cy, W: cam.width, H: cam.height};
  }
  function globeEnd() {
    const api = page.api, L = api.lens(), mid = api.middle();
    return {f: L.f, D: L.D, lam: mid.lon * D2R, phi: mid.lat * D2R, cx: L.cx, cy: L.cy, W: L.W, H: L.H, zoom: L.zoom};
  }
  // the globe's zoom at which its middle is drawn sg px a radian
  function zoomFor(sg) {
    const api = page.api, lim = api.zoomLimits(), at = z => { const L = api.lens(z); return L.f / (L.D - 1); };
    let lo = lim.min, hi = lim.max;
    if (sg <= at(lo)) return lo; if (sg >= at(hi)) return hi;
    for (let i = 0; i < 50; i++) { const m = Math.sqrt(lo * hi); if (at(m) < sg) lo = m; else hi = m; }
    return Math.sqrt(lo * hi);
  }
  const wholeGlobe = () => { const L = page.api.lens(1); return L.f / (L.D - 1); };
  // Where the globe goes for the flat map as it is: the place's own framing if the map frames the place (or the whole
  // world, turning, as after Reset), else the same middle at the same size there.
  function globeTarget(cam) {
    const api = page.api;
    const lon = ((cam.width / 2 - cam.tx) / cam.scale) / D2R, lat = M().unmerc((cam.ty - cam.height / 2) / cam.scale) / D2R;
    if (cam.fitted) {
      const v = globe.placeView();
      if (v) return {q: api.facing(v.lon, v.lat), zoom: v.zoom, turning: false};
      return {q: api.natural(lon), zoom: 1, turning: true};
    }
    const sg = M().globeScale(cam.scale, lat * D2R, wholeGlobe(), cam.whole);
    return {q: api.facing(lon, lat), zoom: zoomFor(sg), turning: false};
  }
  // Where the flat map goes for the globe as it is: the place's own framing if the globe shows it so (or the whole world
  // when the whole globe shows), else the same middle at the same size there. Read off the globe before it sleeps; the
  // map's camera for it once the map has its place and its size (camera()).
  function mapTarget() {
    const api = page.api, mid = api.middle(), z = api.zoom, v = globe.placeView(), L = api.lens(), sg = L.f / (L.D - 1), whole = wholeGlobe();
    const framed = v ? Math.abs(Math.log(z / v.zoom)) < .12 && apart(mid, v) < 2.5 / Math.max(1, v.zoom) : z < 1.08;
    return {camera: () => framed ? map.placeCamera() : {scale: M().flatScale(sg, mid.lat * D2R, whole, map.camera().whole), lon: mid.lon * D2R, lat: mid.lat * D2R}};
  }
  // degrees apart along the globe
  function apart(a, b) {
    const p1 = a.lat * D2R, p2 = b.lat * D2R, dl = (b.lon - a.lon) * D2R;
    return Math.acos(clamp(Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl), -1, 1)) / D2R;
  }
  // until the view has drawn what it shows (or a few seconds have gone)
  async function settled(test, most = 5000) {
    const t0 = performance.now(); let calm = 0;
    while (performance.now() - t0 < most) { await frame(); if (test()) { if (++calm >= 3) return true; } else calm = 0; }
    return false;
  }

  // ---------- the morph ----------
  function morpher() {
    if (morph === null) { try { morph = M()?.create($('map-morph')) || false; } catch (e) { morph = false; } }
    return morph || null;
  }
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);
  // runs t from a to b, the frame's height from h0 to h1 with it
  function play(a, b, h0, h1) {
    const m = morpher(), cv = $('map-morph'), W = stage().clientWidth, Hc = parseFloat(stage().style.getPropertyValue('--morph-h')) || stage().clientHeight;
    const ms = reduced() ? 0 : DURATION;
    // while it bends only the canvas and the names show: the views beneath are not drawn
    stage().classList.add('is-bending');
    return new Promise(done => {
      const t0 = performance.now();
      const step = now => {
        const u = ms ? clamp((now - t0) / ms, 0, 1) : 1, t = a + (b - a) * u, e = M().ease(u);
        m.draw(t, W, Hc, dpr()); names(t);
        stage().style.height = (h0 + (h1 - h0) * e) + 'px';
        if (u < 1) requestAnimationFrame(step); else { stage().classList.remove('is-bending'); done(); }
      };
      requestAnimationFrame(step);
    });
  }
  // the canvas, sized and on show, with the frame at t
  function show(t) { const m = morpher(), cv = $('map-morph'); cv.hidden = false; m.draw(t, stage().clientWidth, parseFloat(stage().style.getPropertyValue('--morph-h')), dpr()); names(t); }

  // ---------- map to globe ----------
  async function toGlobe(animate) {
    const st = map.state(), state = map.shared(), look = lookToGlobe(st), cam = map.camera(), m = animate ? morpher() : null;
    let flat = null, flatPic = null;
    if (m) { flat = flatEnd(); flatPic = await flatPicture(dpr()); }
    const flatStage = stage().offsetHeight, flatH = $('world-map-chart').clientHeight, sizes = globeSizes();
    if (m) {
      hold(flatStage, {flat: flatH, globe: sizes.globe});
      m.picture('flat', flatPic); m.picture('globe', null);
      // until the globe is ready, the end is a stand-in: at t = 0 the sheet is the flat map whatever the globe's end
      m.setEnds(flat, {f: sizes.globe * 1.9, D: 3, lam: flat.lam, phi: 0, cx: flat.cx, cy: sizes.globe / 2, W: flat.W, H: sizes.globe}, {sea: SEA});
      show(0);
    }
    map.sleep(); setMode('globe');
    try {
      if (!globe) await loadGlobe(state, look);
      else { globe.take(state); page.setWater(state.water); await page.setLook(look.look, look.strength); }
      globe.setStreet(look.street);
      page.api.sleep(false); page.api.measure();
      await globe.wake();
      page.api.measure();
      const target = globeTarget(cam), paused = page.api.paused;
      page.api.put(target.q, target.zoom, false);
      if (m) {
        await settled(() => globe.settled());
        const g = globeEnd(), pic = await globePicture(), api = page.api, c = api.project({x: 0, y: 0, z: 0}, 1);
        m.picture('globe', pic); m.picture('base', base());
        m.setEnds(flat, g, {sea: SEA, disc: {x: c.x, y: c.y, r: api.radius}});
        api.sleep(true);
        await play(0, 1, flatStage, sizes.stage);
        api.sleep(false);
      }
      page.api.put(target.q, target.zoom, target.turning && !paused);
    } catch (error) {
      $('map-status').textContent = error.message; $('map-status').classList.add('error');
    } finally { if (m) release(); }
  }

  // ---------- globe to map ----------
  async function toMap(animate) {
    const api = page.api, m = animate ? morpher() : null;
    const g = globeEnd(), pic = m ? await globePicture() : null, c = m ? api.project({x: 0, y: 0, z: 0}, 1) : null;
    const state = globe.shared(), look = lookToMap(page.look(), globe.state.basemap, map.state()), want = mapTarget();
    const globeStage = stage().offsetHeight, globeH = $('gstage').clientHeight;
    globe.sleep(); api.sleep(true);
    map.take(state); map.setLook(look.look, look.colour);
    setMode('map');
    const size = map.layout(), flatStage = stage().offsetHeight;
    if (m) hold(globeStage, {flat: size.height, globe: globeH});
    const target = want.camera(); map.setCamera(target);
    if (m) {
      m.picture('flat', null); m.picture('globe', pic); m.picture('base', base());
      m.setEnds(flatEnd(), g, {sea: SEA, disc: {x: c.x, y: c.y, r: api.radius}});
      show(1);
    }
    try {
      await map.wake();
      if (target.fit) map.setCamera(map.placeCamera());
      if (m) {
        await settled(() => map.settled());
        m.picture('flat', await flatPicture(dpr()));
        m.setEnds(flatEnd(), g, {sea: SEA, disc: {x: c.x, y: c.y, r: api.radius}});
        await play(1, 0, globeStage, flatStage);
      }
    } finally { if (m) release(); }
  }

  // ---------- switching ----------
  async function go(next, o = {}) {
    if (!map || next === mode) return;
    if (busy) { wanted = next; return; }
    busy = true; $('map-morph-toggle')?.setAttribute('aria-busy', 'true');
    try {
      // only on the Maps tab, on show and ready: a picture of each and the bend between them; else a plain swap
      const animate = o.animate !== false && !reduced() && !!morpher() && map.camera().width > 0;
      if (next === 'globe') await toGlobe(animate); else await toMap(animate && !!page);
    } finally {
      busy = false; $('map-morph-toggle')?.removeAttribute('aria-busy');
      if (wanted && wanted !== mode) { const w = wanted; wanted = null; go(w, o); } else wanted = null;
    }
  }

  const host = {
    // the flat map's view (map.js create) and what the tab does with a place's profile and the places to compare
    init(o) {
      opts = o; map = o.map;
      const tool = $('map-morph-toggle');
      tool?.addEventListener('click', () => go(mode === 'map' ? 'globe' : 'map'));
      for (const el of [tool, $('nav-globe')]) { el?.addEventListener('pointerenter', warm, {once: true}); el?.addEventListener('focus', warm, {once: true}); }
      if (wanted) { const w = wanted; wanted = null; go(w, {animate: false}); }
    },
    // the Maps or Globe tab: the one asked for (rolled up or flattened if the tab was on show)
    show(next, o = {}) { if (!map) { wanted = next; return; } go(next, o); },
    get mode() { return mode; },
    get busy() { return busy; },
    // how long the bend takes, in ms (for checking it frame by frame)
    get duration() { return DURATION; }, set duration(ms) { DURATION = Math.max(0, +ms || 0); },
    resize() { if (mode === 'map') map?.resize(); else if (globe) { page.api.measure(); page.api.relayout(); } },
    // the view on show, for the Save bar (save.js)
    get globe() { return mode === 'globe' && !!globe; },
  };
  window.SPOTMapGlobe = host;
})();
