'use strict';
// Home: a tilted world with one column per country (open burned below,
// debris above), a camera tour of the largest emitters and the key figures.
// deck.gl is loaded only when Home is first shown. Every value is a released
// mean or percentile from the API; nothing is summed or estimated here.
// The map draws only when something moves: the columns rise once on arrival,
// the tour pauses while the map is scrolled out of view, and the drawing
// resolution steps down on devices that cannot keep up while it moves.
(function () {
  const DECK_SRC = '/static/vendor/deck.gl-9.2.11.min.js';
  const K = 0.4;                      // metres of column per tonne a year
  const BURNED = [248, 148, 28], DEBRIS = [105, 141, 191];
  const SECONDS_PER_YEAR = 365.25 * 24 * 3600;
  // On arrival the columns rise from the ground in a wave from Africa and Europe to East Asia.
  // The clock starts once the map has drawn its first frame and waits out the 0.6 s fade-in.
  const RISE_MS = 2600, RISE_SPREAD = 1400, RISE_DELAY = 700, LABEL_FADE = 500, RISE_STEP = 50;
  const SEA = [{p: [[-180, -85], [180, -85], [180, 84], [-180, 84]]}];
  // Lakes and rivers on the ground (water.js, Natural Earth): those Natural Earth
  // suggests up to this zoom, as the tour never zooms in further.
  const WATER_ZOOM = 3, LAKE = [201, 217, 230], RIVER = [108, 159, 207];
  const SHORT = {COD: 'DR Congo', USA: 'United States', GBR: 'United Kingdom', RUS: 'Russia'};
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const mass = t => !finite(t) ? '–' : t >= 1e7 ? (t / 1e6).toFixed(1) + ' Mt' : t >= 1e6 ? (t / 1e6).toFixed(2) + ' Mt' : t >= 1e3 ? Math.round(t / 1e3).toLocaleString('en-GB') + ' kt' : Math.round(t).toLocaleString('en-GB') + ' t';
  const people = n => !finite(n) ? '–' : n >= 1e9 ? (n / 1e9).toFixed(2) + ' bn' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + ' M' : Math.round(n).toLocaleString('en-GB');
  const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ({1: 'st', 2: 'nd', 3: 'rd'}[n % 10] || 'th'));
  const share = (part, whole) => finite(part) && finite(whole) && whole > 0 ? Math.round(part / whole * 100) + '%' : '–';
  let deckPromise = null;

  function loadDeck() {
    if (window.deck) return Promise.resolve(window.deck);
    if (!deckPromise) deckPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = DECK_SRC; script.async = true;
      script.onload = () => window.deck ? resolve(window.deck) : reject(Error('The 3D map library did not start.'));
      script.onerror = () => { deckPromise = null; reject(Error('The 3D map library could not be loaded.')); };
      document.head.append(script);
    });
    return deckPromise;
  }
  function webgl2() {
    try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; }
  }
  async function api(path) {
    const response = await fetch(path, {headers: {Accept: 'application/json'}});
    if (!response.ok) throw Error('Results could not be loaded.');
    return response.json();
  }

  function create({onProfile}) {
    const stage = $('home-map'), callout = $('home-callout'), button = $('home-tour'), note = $('home-map-status');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const coarse = matchMedia('(pointer: coarse)').matches, hover = matchMedia('(hover: hover)').matches;
    let total = 0, release = null;
    let rows = [], ranks = new Map(), stops = [], world = null, deckgl = null, D = null, lakes = [], rivers = [];
    let active = null, playing = !reduce.matches, visible = false, onscreen = true, timer = null, stop = -1, started = performance.now(), rate = 0, counter = null, ready = null;
    let year = 2020, count = '';
    // Rise on arrival: every column grows from the ground once, then the layers stay still.
    let risen = reduce.matches, riseClock = 0, riseLast = null, riseEnd = 0, riseFrame = null, frame = 0, fade = risen ? 1 : 0, labelled = [], drawn = 0;
    // Drawing resolution: a retina iPad or phone starts at 1.5 pixels per CSS pixel, and any
    // device steps down (to 1.5, then 1) if the map draws slower than about 40 frames a second.
    let pixels = Math.min(coarse ? 1.5 : 2, window.devicePixelRatio || 1), lastDraw = 0, gaps = [];
    let box = null, cardHeight = 0, lastViewport = null;
    const name = r => SHORT[r.id] || r.name;
    const wide = () => stage.clientWidth > 760;
    const zoomWorld = () => Math.max(0.2, Math.min(2.1, Math.log2(stage.clientWidth / 512 * (wide() ? 1.25 : 1.05))));
    const home = () => ({longitude: wide() ? 22 : 40, latitude: 14, zoom: zoomWorld(), pitch: 46, bearing: -6});
    const shift = z => wide() ? -(stage.clientWidth * 0.14) / (512 * 2 ** z) * 360 : 0;

    function message(text) { note.textContent = text; note.hidden = !text; }

    function figures(w, municipal) {
      const o = w.outputs, mean = k => o[k]?.Mean, list = [
        [mass(mean('plas_em')), 'plastic emitted to the environment'],
        [people(mean('people_no_col')), 'people without waste collection'],
        [people(mean('exp_ob')), 'people exposed to open burning of plastic'],
        [people(mean('WP_no')), 'waste pickers'],
      ];
      if (municipal) list.push([municipal.toLocaleString('en-GB'), 'municipal areas modelled']);
      $('home-figures').innerHTML = list.map(([v, label]) => `<div><b>${esc(v)}</b><span>${esc(label)}</span></div>`).join('');
    }

    function headline(w) {
      const o = w.outputs, em = o.plas_em || {}, burned = o.plas_burn_em?.Mean, debris = o.plas_debris_em?.Mean;
      $('home-total').textContent = mass(em.Mean);
      $('home-year').textContent = year;
      $('home-range').textContent = `Mean of ${(release?.iterations || 2000).toLocaleString('en-GB')} model runs. 5–95%: ${mass(em['5th percentile'])} to ${mass(em['95th percentile'])}.`;
      $('home-burned').textContent = `${mass(burned)} (${share(burned, em.Mean)})`;
      $('home-debris').textContent = `${mass(debris)} (${share(debris, em.Mean)})`;
      rate = finite(em.Mean) ? em.Mean / SECONDS_PER_YEAR : 0;
      $('home-rate').textContent = `emitted since you opened this page, at the ${year} rate of ${rate.toFixed(1)} t a second`;
    }

    function tick() {
      if (!onscreen) return;
      const text = Math.floor((performance.now() - started) / 1000 * rate).toLocaleString('en-GB') + ' t';
      if (text !== count) $('home-count').textContent = count = text;
    }

    // Name tags for the largest emitters, rebuilt only when the highlighted country changes.
    function labels() {
      if (labelled.active !== active) { labelled = rows.slice(0, 9).filter(r => r !== active); labelled.active = active; }
      return labelled;
    }

    function layers() {
      // While the columns rise, `frame` changes every frame so deck.gl re-reads the heights;
      // afterwards it stays put and no layer has anything to recompute.
      const g = d => risen ? 1 : d.g;
      return [
        new D.SolidPolygonLayer({id: 'sea', data: SEA, getPolygon: d => d.p, getFillColor: [201, 217, 230]}),
        new D.GeoJsonLayer({id: 'land', data: world, filled: true, stroked: true, getFillColor: [245, 247, 243], getLineColor: [184, 196, 208], lineWidthMinPixels: 0.6, lineWidthMaxPixels: 1}),
        new D.PathLayer({id: 'rivers', data: rivers, getPath: d => d.path, getWidth: d => d.width, widthUnits: 'pixels', getColor: RIVER, capRounded: true, jointRounded: true}),
        new D.SolidPolygonLayer({id: 'lakes', data: lakes, getPolygon: d => d, getFillColor: LAKE}),
        new D.ScatterplotLayer({id: 'glow', data: rows, getPosition: d => [d.lon, d.lat], getRadius: d => Math.sqrt(d.em) * 150 * g(d), radiusUnits: 'meters', getFillColor: [...BURNED, 50], stroked: false, updateTriggers: {getRadius: frame}}),
        new D.ColumnLayer({id: 'burned', data: rows, diskResolution: 16, radius: 115000, extruded: true, pickable: hover, getPosition: d => [d.lon, d.lat], getElevation: d => d.burn * g(d), elevationScale: K, getFillColor: BURNED, material: {ambient: 0.6, diffuse: 0.5, shininess: 24}, updateTriggers: {getElevation: frame}}),
        new D.ColumnLayer({id: 'debris', data: rows, diskResolution: 16, radius: 115000, extruded: true, pickable: hover, getPosition: d => [d.lon, d.lat, d.burn * K * g(d)], getElevation: d => d.deb * g(d), elevationScale: K, getFillColor: DEBRIS, material: {ambient: 0.6, diffuse: 0.5, shininess: 24}, updateTriggers: {getPosition: frame, getElevation: frame}}),
        new D.TextLayer({id: 'names', data: labels(), opacity: risen ? 1 : fade, getPosition: d => [d.lon, d.lat, d.em * K + 90000], getText: name, getSize: 13, fontFamily: 'Poppins, "Segoe UI", Arial, sans-serif', fontWeight: 600, getColor: [22, 39, 58], background: true, getBackgroundColor: [255, 255, 255, 235], backgroundPadding: [5, 2], getTextAnchor: 'middle', getAlignmentBaseline: 'bottom', characterSet: 'auto'})
      ];
    }

    // Slow start and slow finish, so the growth itself is what you see.
    const ease = t => t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    function rise(now) {
      riseFrame = null;
      if (!deckgl || risen) return;
      // Hold the columns flat until deck.gl has drawn once (its first frame builds the shaders
      // and can take a third of a second), and advance at most RISE_STEP ms a frame, so a slow
      // frame while the page loads pauses the rise instead of skipping part of it.
      if (drawn && riseLast !== null) riseClock += Math.min(now - riseLast, RISE_STEP);
      riseLast = drawn ? now : null;
      const t = riseClock;
      rows.forEach(r => { r.g = ease(Math.min(1, Math.max(0, (t - r.delay) / RISE_MS))); });
      fade = Math.min(1, Math.max(0, (t - riseEnd + 200) / LABEL_FADE));
      frame++;
      if (t >= riseEnd + LABEL_FADE) settle();
      else { deckgl.setProps({layers: layers()}); riseFrame = requestAnimationFrame(rise); }
    }
    function settle() {
      if (riseFrame !== null) cancelAnimationFrame(riseFrame);
      riseFrame = null; risen = true; fade = 1;
      if (!deckgl) return;
      deckgl.setProps({layers: layers()});
      // The tour starts once the columns have settled (unless someone already started it).
      if (stop === -1 && playing && visible) { clearTimeout(timer); timer = setTimeout(step, 900); }
    }

    // The callout follows the highlighted column. Page sizes are measured once (and on resize),
    // not on every frame, so following the map never makes the browser lay the page out again.
    function measure() { box = {w: stage.clientWidth, h: stage.clientHeight, x: stage.offsetLeft, y: stage.offsetTop}; lastViewport = null; }

    // A draw gap under 150 ms means the map is moving (rising, flying or being dragged).
    function watch() {
      const now = performance.now(), gap = now - lastDraw;
      lastDraw = now;
      if (gap > 0 && gap < 150) gaps.push(gap);
      if (gaps.length < 45) return;
      gaps.sort((a, b) => a - b);
      const median = gaps[gaps.length >> 1];
      gaps = [];
      if (median > 24 && pixels > 1) { pixels = pixels > 1.5 ? 1.5 : 1; deckgl.setProps({useDevicePixels: pixels}); }
    }

    function place() {
      if (!active || !deckgl || !visible) { if (!callout.hidden) callout.hidden = true; lastViewport = null; return; }
      const viewport = deckgl.getViewports()[0];
      if (!viewport || viewport === lastViewport) return;
      if (!box) measure();
      const [x, y] = viewport.project([active.lon, active.lat, active.em * K]);
      if (!finite(x) || !finite(y)) return;
      lastViewport = viewport;
      if (callout.hidden) { callout.hidden = false; cardHeight = callout.firstElementChild?.offsetHeight || 0; }
      const cx = Math.max(140, Math.min(box.w - 140, x)), cy = Math.max(cardHeight + 24, Math.min(box.h - 20, y));
      callout.style.transform = `translate(${(cx + box.x).toFixed(1)}px,${(cy + box.y).toFixed(1)}px)`;
    }

    function describe(r) {
      lastViewport = null; callout.hidden = true;
      callout.innerHTML = `<div class="home-callout-card"><b>${esc(name(r))}</b><span class="home-callout-value">${esc(mass(r.em))} a year</span>
        <span class="home-callout-range">${esc(ordinal(ranks.get(r.id)))} of ${total}. 5–95%: ${esc(mass(r.lo))} to ${esc(mass(r.hi))}</span>
        <span class="home-callout-split"><span><i class="home-swatch burned"></i>${esc(mass(r.burn))} open burned</span><span><i class="home-swatch debris"></i>${esc(mass(r.deb))} released as debris</span></span>
        <button type="button" class="plain-button" data-home-profile="${esc(r.id)}">Open the ${esc(name(r))} profile</button></div>`;
    }

    function fly(view, ms) {
      deckgl.setProps({initialViewState: {...view, transitionDuration: reduce.matches ? 0 : ms, transitionInterpolator: new D.FlyToInterpolator({speed: 1.2})}});
    }

    function step() {
      clearTimeout(timer);
      if (!playing || !visible || !onscreen || !deckgl) return;
      stop = (stop + 1) % (stops.length + 1);
      active = null; deckgl.setProps({layers: layers()}); place();
      if (stop === stops.length) { fly(home(), 2600); timer = setTimeout(step, 6000); return; }
      const s = stops[stop], z = Math.min(2.35, zoomWorld() + (wide() ? 0.75 : 1.15));
      fly({longitude: s.lon + shift(z), latitude: s.lat + 5, zoom: z, pitch: 55, bearing: stop % 2 ? 16 : -16}, 2800);
      timer = setTimeout(() => { active = s; describe(s); deckgl.setProps({layers: layers()}); place(); timer = setTimeout(step, 5000); }, 2850);
    }

    function setPlaying(on) {
      playing = on;
      button.textContent = on ? 'Pause tour' : 'Play tour';
      button.setAttribute('aria-pressed', String(!on));
      if (on) step(); else clearTimeout(timer);
    }

    async function load() {
      const values = metric => api('/api/values?' + new URLSearchParams({level: 'national', family: 'outputs', metric}));
      const [outline, em, burned, debris, w, municipal, water] = await Promise.all([
        api('/static/assets/home_world.json'), values('plas_em'), values('plas_burn_em'), values('plas_debris_em'),
        api('/api/profile?entity=world:world'), api('/api/municipal/meta').catch(() => null),
        window.SPOTWater ? window.SPOTWater.load().catch(() => null) : null]);
      if (water) {
        lakes = window.SPOTWater.pick(water.lakes, WATER_ZOOM).flatMap(lake => lake.geometry.coordinates);
        rivers = window.SPOTWater.pick(water.rivers, WATER_ZOOM).flatMap(river => river.geometry.coordinates.map(path => ({path, width: river.rank <= 2 ? 0.8 : 0.55})));
      }
      release = em.release; year = release?.model_year || year; total = em.rows.length;
      headline(w);
      const units = municipal?.available ? municipal.countries.reduce((sum, c) => sum + (c.count || 0), 0) : 0;
      figures(w, units);
      const burnOf = new Map(burned.rows.map(r => [r.id, r.v.mean])), debrisOf = new Map(debris.rows.map(r => [r.id, r.v.mean]));
      const all = em.rows.filter(r => finite(r.v.mean)).map(r => ({id: r.id, name: r.name, region: r.region, em: r.v.mean, lo: r.v.p5, hi: r.v.p95,
        burn: burnOf.get(r.id), deb: debrisOf.get(r.id), lon: outline.labels[r.id]?.[0], lat: outline.labels[r.id]?.[1]}));
      all.sort((a, b) => b.em - a.em);
      ranks = new Map(all.map((r, i) => [r.id, i + 1]));
      // Columns under 5,000 t a year would be flat discs at world scale.
      rows = all.filter(r => r.em >= 5000 && finite(r.lon) && finite(r.burn) && finite(r.deb));
      rows.forEach(r => { r.g = risen ? 1 : 0; r.delay = RISE_DELAY + RISE_SPREAD * Math.min(1, Math.max(0, (r.lon + 30) / 180)); });
      riseEnd = RISE_DELAY + RISE_SPREAD + RISE_MS;
      stops = rows.slice(0, 5);
      const americas = rows.find(r => r.region === 'Americas');
      if (americas && !stops.includes(americas)) stops.push(americas);
      world = outline;
    }

    async function start() {
      try {
        await load();
        if (!webgl2()) { message('The 3D view needs WebGL 2, which this browser has turned off. The Maps tab shows the same results.'); return; }
        D = await loadDeck();
        if (document.fonts?.load) await document.fonts.load('600 13px Poppins').catch(() => null);
        // Fingers can move the map too: a sideways swipe moves it, an up-and-down swipe
        // still scrolls the page (touch-action pan-y), and two fingers turn it.
        deckgl = new D.Deck({
          parent: stage, views: new D.MapView({repeat: false}), initialViewState: home(), layers: layers(),
          controller: {scrollZoom: false, doubleClickZoom: false, keyboard: false, dragRotate: true, touchRotate: true, touchZoom: false, inertia: 300},
          // On touch screens a pan only starts from a sideways swipe (3 = left or right), so an
          // up-and-down swipe scrolls the page without nudging the map.
          touchAction: 'pan-y', eventRecognizerOptions: coarse ? {pan: {direction: 3}} : {}, useDevicePixels: pixels,
          getTooltip: hover ? (({object}) => object && object.em ? {html: `<b>${esc(name(object))}</b><br>${esc(mass(object.em))} a year, ${esc(ordinal(ranks.get(object.id)))} of ${total}`, className: 'home-tooltip'} : null) : null,
          onInteractionStateChange: s => { if ((s.isDragging || s.isRotating) && playing) setPlaying(false); },
          onAfterRender: () => { drawn++; watch(); place(); },
          onError: error => message('The 3D view could not start (' + (error?.message || 'WebGL error') + '). The Maps tab shows the same results.')
        });
        stage.classList.add('ready');
        if (!risen) riseFrame = requestAnimationFrame(rise);
        if (playing) { if (risen) timer = setTimeout(step, 1800); }  // otherwise settle() starts it
        else { active = stops[0]; if (active) { describe(active); deckgl.setProps({layers: layers()}); } }
      } catch (error) { message(error.message + ' The Maps tab shows the same results.'); }
    }

    const hint = $('home-hint');  // absent from a cached copy of the old page for a few minutes after a deploy
    if (hint) hint.textContent = coarse ? 'Swipe sideways to move the map.' : 'Drag to move the map.';
    const resized = new ResizeObserver(() => { measure(); place(); });
    resized.observe(stage); resized.observe(stage.parentElement);
    // Out of view (scrolled past, or the browser tab in the background) the tour waits, so the
    // map is not redrawn where nobody can see it; it carries on when it comes back.
    new IntersectionObserver(([entry]) => {
      const was = onscreen;
      onscreen = entry.isIntersecting;
      if (!onscreen) clearTimeout(timer);
      else if (!was && visible) { tick(); if (playing && deckgl) { clearTimeout(timer); timer = setTimeout(step, 1200); } }
    }).observe(stage);

    callout.addEventListener('click', event => {
      const id = event.target.closest('[data-home-profile]')?.dataset.homeProfile;
      if (id) onProfile?.(id);
    });
    button.addEventListener('click', () => setPlaying(!playing));
    button.textContent = playing ? 'Pause tour' : 'Play tour';

    return {
      show() {
        if (visible) return;
        visible = true;
        if (!ready) ready = start();
        if (!counter) { tick(); counter = setInterval(tick, 250); }
        if (deckgl && playing) step();
        place();
      },
      hide() {
        visible = false; clearTimeout(timer); callout.hidden = true; lastViewport = null;
        if (!risen) settle();
        clearInterval(counter); counter = null;
      },
      resize() { measure(); place(); }
    };
  }

  window.SPOTHome = {create};
})();
