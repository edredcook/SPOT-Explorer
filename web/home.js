'use strict';
// Home: a tilted world with one column per country (openly burned below,
// debris above), a camera tour of the largest emitters and the key figures.
// deck.gl is loaded only when Home is first shown. Every value is a released
// mean or percentile from the API; nothing is summed or estimated here.
(function () {
  const DECK_SRC = '/static/vendor/deck.gl-9.2.11.min.js';
  const K = 0.4;                      // metres of column per tonne a year
  const BURNED = [248, 148, 28], DEBRIS = [105, 141, 191];
  const SECONDS_PER_YEAR = 365.25 * 24 * 3600;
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
    const coarse = matchMedia('(pointer: coarse)').matches;
    let total = 0, release = null;
    let rows = [], ranks = new Map(), stops = [], world = null, deckgl = null, D = null;
    let active = null, playing = !reduce.matches, visible = false, timer = null, stop = -1, started = performance.now(), rate = 0, counter = null, ready = null;
    let year = 2020;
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

    function tick() { $('home-count').textContent = Math.floor((performance.now() - started) / 1000 * rate).toLocaleString('en-GB') + ' t'; }

    function layers() {
      const top = rows.slice(0, 9).filter(r => r !== active);
      return [
        new D.SolidPolygonLayer({id: 'sea', data: [{p: [[-180, -85], [180, -85], [180, 84], [-180, 84]]}], getPolygon: d => d.p, getFillColor: [201, 217, 230]}),
        new D.GeoJsonLayer({id: 'land', data: world, filled: true, stroked: true, getFillColor: [245, 247, 243], getLineColor: [184, 196, 208], lineWidthMinPixels: 0.6, lineWidthMaxPixels: 1}),
        new D.ScatterplotLayer({id: 'glow', data: rows, getPosition: d => [d.lon, d.lat], getRadius: d => Math.sqrt(d.em) * 150, radiusUnits: 'meters', getFillColor: [...BURNED, 50], stroked: false}),
        new D.ColumnLayer({id: 'burned', data: rows, diskResolution: 16, radius: 115000, extruded: true, pickable: true, getPosition: d => [d.lon, d.lat], getElevation: d => d.burn, elevationScale: K, getFillColor: BURNED, material: {ambient: 0.6, diffuse: 0.5, shininess: 24}}),
        new D.ColumnLayer({id: 'debris', data: rows, diskResolution: 16, radius: 115000, extruded: true, pickable: true, getPosition: d => [d.lon, d.lat, d.burn * K], getElevation: d => d.deb, elevationScale: K, getFillColor: DEBRIS, material: {ambient: 0.6, diffuse: 0.5, shininess: 24}}),
        new D.TextLayer({id: 'names', data: top, getPosition: d => [d.lon, d.lat, d.em * K + 90000], getText: name, getSize: 13, fontFamily: 'Poppins, "Segoe UI", Arial, sans-serif', fontWeight: 600, getColor: [22, 39, 58], background: true, getBackgroundColor: [255, 255, 255, 235], backgroundPadding: [5, 2], getTextAnchor: 'middle', getAlignmentBaseline: 'bottom', characterSet: 'auto'})
      ];
    }

    function place() {
      if (!active || !deckgl || !visible) { callout.hidden = true; return; }
      const viewport = deckgl.getViewports()[0];
      if (!viewport) return;
      const [x, y] = viewport.project([active.lon, active.lat, active.em * K]);
      if (!finite(x) || !finite(y)) return;
      callout.hidden = false;
      const cx = Math.max(140, Math.min(stage.clientWidth - 140, x)), cy = Math.max((callout.firstElementChild?.offsetHeight || 0) + 24, Math.min(stage.clientHeight - 20, y));
      callout.style.transform = `translate(${(cx + stage.offsetLeft).toFixed(1)}px,${(cy + stage.offsetTop).toFixed(1)}px)`;
    }

    function describe(r) {
      callout.innerHTML = `<div class="home-callout-card"><b>${esc(name(r))}</b><span class="home-callout-value">${esc(mass(r.em))} a year</span>
        <span class="home-callout-range">${esc(ordinal(ranks.get(r.id)))} of ${total}. 5–95%: ${esc(mass(r.lo))} to ${esc(mass(r.hi))}</span>
        <span class="home-callout-split"><span><i class="home-swatch burned"></i>${esc(mass(r.burn))} burned</span><span><i class="home-swatch debris"></i>${esc(mass(r.deb))} debris</span></span>
        <button type="button" class="plain-button" data-home-profile="${esc(r.id)}">Open the ${esc(name(r))} profile</button></div>`;
    }

    function fly(view, ms) {
      deckgl.setProps({initialViewState: {...view, transitionDuration: reduce.matches ? 0 : ms, transitionInterpolator: new D.FlyToInterpolator({speed: 1.2})}});
    }

    function step() {
      clearTimeout(timer);
      if (!playing || !visible || !deckgl) return;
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
      const [outline, em, burned, debris, w, municipal] = await Promise.all([
        api('/static/assets/home_world.json'), values('plas_em'), values('plas_burn_em'), values('plas_debris_em'),
        api('/api/profile?entity=world:world'), api('/api/municipal/meta').catch(() => null)]);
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
        deckgl = new D.Deck({
          parent: stage, views: new D.MapView({repeat: false}), initialViewState: home(), layers: layers(),
          controller: coarse ? false : {scrollZoom: false, doubleClickZoom: false, keyboard: false, dragRotate: true},
          touchAction: 'pan-y', useDevicePixels: Math.min(2, window.devicePixelRatio || 1),
          getTooltip: ({object}) => object && object.em ? {html: `<b>${esc(name(object))}</b><br>${esc(mass(object.em))} a year, ${esc(ordinal(ranks.get(object.id)))} of ${total}`, className: 'home-tooltip'} : null,
          onInteractionStateChange: s => { if (s.isDragging && playing) setPlaying(false); },
          onAfterRender: place,
          onError: error => message('The 3D view could not start (' + (error?.message || 'WebGL error') + '). The Maps tab shows the same results.')
        });
        stage.classList.add('ready');
        if (playing) timer = setTimeout(step, 1800);
        else { active = stops[0]; if (active) { describe(active); deckgl.setProps({layers: layers()}); } }
      } catch (error) { message(error.message + ' The Maps tab shows the same results.'); }
    }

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
        if (!counter) { tick(); counter = setInterval(tick, 100); }
        if (deckgl && playing) step();
        place();
      },
      hide() {
        visible = false; clearTimeout(timer); callout.hidden = true;
        clearInterval(counter); counter = null;
      },
      resize() { place(); }
    };
  }

  window.SPOTHome = {create};
})();
