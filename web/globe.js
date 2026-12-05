'use strict';
// Facility symbols are shelved (5 Dec 2026): their code stays below, off. tools/build_globe_explorer.py FACILITIES brings them back.
const FACILITIES = false;
// Globe explorer. Built from the globe-layers preview by tools/build_globe_explorer.py; the globe itself is the shared core (globe-core.js).
{
const $ = id => document.getElementById(id);
const G = window.SPOTGlobe;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const SHORT = {COD: 'Dem. Rep. Congo', USA: 'United States', GBR: 'United Kingdom'};
const nm = r => SHORT[r.id] || r.name;
const mt = t => t >= 1e7 ? (t / 1e6).toFixed(1) + ' Mt' : t >= 1e6 ? (t / 1e6).toFixed(2) + ' Mt' : t >= 1e3 ? Math.round(t / 1e3).toLocaleString('en-GB') + ' kt' : Math.round(t) + ' t';
const ppl = n => n >= 1e9 ? (n / 1e9).toFixed(2) + ' bn' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : Math.round(n).toLocaleString('en-GB');
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ({1: 'st', 2: 'nd', 3: 'rd'}[n % 10] || 'th'));
const profile = r => '/?entity=' + encodeURIComponent(r.id) + '#country';
const wide = () => innerWidth >= 900;
const S = {fire: false, fstyle: 'blaze', smoke: 'grey', litter: false, amount: 'lively', shade: 'off', mstyle: 'draw', fireI: 50, litI: 50, water: true, look: 'relief', muni: true, mshow: 'areas'};
const fmtX = m => '\u00d7' + (m < 0.995 ? m.toFixed(2) : m < 9.95 ? m.toFixed(1).replace(/\.0$/, '') : Math.round(m));
let fireCountries = 0;
const CREDIT = 'Illustration: <a href="https://bearbonesscience.com/">Dr Angeliki Savvantoglou, Bear Bones Science</a>';
const FIG1 = ', from Fig. 1 of Cottom, Cook &amp; Velis (2024), <i>Nature</i>, CC BY 4.0';
// facility kinds: where SPOT's 2020 results send each place's waste (colours validated for colour-blind separation on the
// dark panel; each pin also has its own glyph). col: the municipal share of waste generated; proc: the national tonnes.
const LAYERS = [
  {k: 'inc', name: 'Incineration', one: 'Incineration', low: 'incineration', col: 'incin_pct_gen', proc: 'P12ii', c: '#C2549E', art: 0, fig1: true},
  {k: 'lf', name: 'Controlled disposal', one: 'Controlled disposal', low: 'controlled disposal', col: 'cont_disp_pct_gen', proc: 'P11', c: '#2E9E78', art: 1},
  {k: 'dump', name: 'Uncontrolled disposal', one: 'Uncontrolled disposal', low: 'uncontrolled disposal', col: 'uncont_disp_pct_gen', proc: 'P10', c: '#B8742C', art: 2, fig1: true},
  {k: 'rec', name: 'Collected for recycling', one: 'Collected for recycling', low: 'collection for recycling', col: 'recy_pct_gen', proc: 'P13', c: '#3D8FC6', art: 3, fig1: true},
  {k: 'comp', name: 'Composting or AD', one: 'Composting or AD', low: 'composting or AD', col: 'compost_pct_gen', proc: 'P12i', c: '#8AA62E', art: 4, fig1: true}
];
const SHADES = {
  pc: {unit: 'kg of plastic emitted per person a year', breaks: [1, 2, 4, 6, 9, 13], cols: ['#fde7c4', '#fcc98a', '#f9a451', '#f07f2b', '#d95d1a', '#b03f12', '#7c2a0c'], get: r => r.pc},
  unc: {unit: '% of waste generated that is not collected', breaks: [5, 15, 30, 45, 60, 75], cols: ['#efeaf7', '#d6cbeb', '#b9a6dc', '#9a80c9', '#7b5db2', '#5e4294', '#412b6e'], get: r => r.unc}
};
const NODATA = '#5d6b78';

/* ---------- pins, badges and drawings in one atlas: pins and badges in 128 px cells on the top row, standing drawings in 256 px cells below ---------- */
const CELL = 128, atlasCv = document.createElement('canvas'); atlasCv.width = 2048; atlasCv.height = 512;
const PIN = i => [i, 0, 16, 4], BADGE = i => [8 + i, 0, 16, 4], DRAW_GRID = [8, 2], ANCHOR = [0.5, 0.84];
function glyph(g, k) {
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.lineCap = 'round';
  if (k === 'inc') { g.beginPath(); g.moveTo(34, 90); g.lineTo(34, 64); g.lineTo(49, 55); g.lineTo(49, 64); g.lineTo(63, 55); g.lineTo(63, 64); g.lineTo(73, 58); g.lineTo(73, 30); g.lineTo(85, 30); g.lineTo(85, 90); g.closePath(); g.fill(); g.beginPath(); g.arc(90, 22, 6, 0, 6.283); g.fill(); }
  else if (k === 'lf') { g.beginPath(); g.moveTo(28, 88); g.bezierCurveTo(36, 52, 92, 52, 100, 88); g.closePath(); g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.moveTo(38, 76); g.lineTo(90, 76); g.moveTo(48, 65); g.lineTo(80, 65); g.stroke(); }
  else if (k === 'dump') { g.beginPath(); g.moveTo(26, 90); g.lineTo(38, 72); g.lineTo(48, 75); g.lineTo(58, 58); g.lineTo(70, 66); g.lineTo(82, 60); g.lineTo(102, 90); g.closePath(); g.fill(); [[40, 46, 0.5], [86, 40, -0.4], [64, 34, 0.9]].forEach(([x, y, a]) => { g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-5, -5, 10, 10); g.restore(); }); }
  else if (k === 'rec') { g.lineWidth = 9; for (let i = 0; i < 3; i++) { const a0 = i * 2.094 - 1.4, a1 = a0 + 1.55; g.beginPath(); g.arc(64, 64, 26, a0, a1); g.stroke(); const x = 64 + 26 * Math.cos(a1), y = 64 + 26 * Math.sin(a1), tx = -Math.sin(a1), ty = Math.cos(a1); g.beginPath(); g.moveTo(x + tx * 12, y + ty * 12); g.lineTo(x + Math.cos(a1) * 11, y + Math.sin(a1) * 11); g.lineTo(x - Math.cos(a1) * 11, y - Math.sin(a1) * 11); g.closePath(); g.fill(); } }
  else if (k === 'comp') { g.lineWidth = 7; g.beginPath(); g.moveTo(64, 94); g.lineTo(64, 56); g.stroke(); g.beginPath(); g.moveTo(64, 62); g.bezierCurveTo(60, 38, 40, 30, 28, 34); g.bezierCurveTo(28, 52, 44, 66, 64, 62); g.fill(); g.beginPath(); g.moveTo(64, 70); g.bezierCurveTo(70, 50, 88, 44, 100, 48); g.bezierCurveTo(98, 64, 84, 74, 64, 70); g.fill(); }
}
function drawPin(g, L, x0, y0) {
  g.save(); g.translate(x0, y0);
  g.fillStyle = 'rgba(4,10,20,.9)'; g.beginPath(); g.arc(64, 64, 60, 0, 6.283); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 55, 0, 6.283); g.fill();
  g.fillStyle = L.c; g.beginPath(); g.arc(64, 64, 48, 0, 6.283); g.fill();
  g.translate(64, 64); g.scale(0.82, 0.82); g.translate(-64, -66); glyph(g, L.k);
  g.restore();
}
// Angeliki's facility drawings: row 0 plain (cards, badges), row 1 standing on a base plate in the layer colour (globe)
const ART = new Image(); if (FACILITIES) ART.src = '/static/assets/globe/facility-drawings.png';
const artURL = {};
const artReady = () => ART.complete && ART.naturalWidth > 0;
function buildAtlas() {
  const g = atlasCv.getContext('2d'); g.clearRect(0, 0, atlasCv.width, atlasCv.height);
  LAYERS.forEach((L, i) => {
    drawPin(g, L, i * CELL, 0);
    const x = (8 + i) * CELL, y = 0;
    g.fillStyle = 'rgba(4,10,20,.9)'; g.beginPath(); g.arc(x + 64, y + 64, 61, 0, 6.283); g.fill();
    g.fillStyle = L.c; g.beginPath(); g.arc(x + 64, y + 64, 57, 0, 6.283); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 64, y + 64, 50, 0, 6.283); g.fill();
    if (artReady()) { g.save(); g.beginPath(); g.arc(x + 64, y + 64, 49, 0, 6.283); g.clip(); g.drawImage(ART, L.art * 256, 0, 256, 256, x + 20, y + 20, 88, 88); g.restore(); g.drawImage(ART, L.art * 256, 256, 256, 256, i * 256, 256, 256, 256); }
  });
  // panel icons and card pictures
  LAYERS.forEach((L, i) => {
    const c = document.createElement('canvas'); c.width = c.height = 60; const g2 = c.getContext('2d'); g2.drawImage(atlasCv, i * CELL, 0, CELL, CELL, 0, 0, 60, 60); L.pin = c.toDataURL();
    if (artReady()) {
      const b = document.createElement('canvas'); b.width = b.height = 60; b.getContext('2d').drawImage(atlasCv, (8 + i) * CELL, 0, CELL, CELL, 0, 0, 60, 60); L.badge = b.toDataURL();
      const dw = document.createElement('canvas'); dw.width = dw.height = 60; dw.getContext('2d').drawImage(ART, L.art * 256, 256, 256, 256, -4, -6, 68, 68); L.draw = dw.toDataURL();
      const d = document.createElement('canvas'); d.width = d.height = 256; d.getContext('2d').drawImage(ART, L.art * 256, 0, 256, 256, 0, 0, 256, 256); artURL[L.k] = d.toDataURL();
    }
  });
  panelIcons();
}
// the panel's layer icons follow the marker style
function panelIcons() { document.querySelectorAll('img[data-pin]').forEach(im => { const L = LAYERS.find(q => q.k === im.dataset.pin); im.src = (S.mstyle === 'draw' && L.draw) || (S.mstyle === 'art' && L.badge) || L.pin; }); }
buildAtlas();

/* ---------- the panel ---------- */
let api = null, ranks = null, rowsById = null;
LAYERS.forEach(L => { L.on = true; });
if ($('fac')) $('fac').innerHTML = LAYERS.map(L => `<label class="lay" style="--c:${L.c}"><img class="ic" data-pin="${L.k}" alt="" src="${L.pin}"><span class="nm">${esc(L.name)}<small id="n-${L.k}">Loading…</small></span><input type="checkbox" id="L-${L.k}" checked><span class="sw"></span></label>`).join('');
G.FIRE_KEYS.forEach(k => $('o-fstyle').add(new Option(G.FIRE[k].name, k, false, k === S.fstyle)));
Object.keys(G.SMOKE_ST).forEach(k => $('o-smoke').add(new Option(G.SMOKE_ST[k].name, k, false, k === S.smoke)));
$('o-fstyle').onchange = e => { S.fstyle = e.target.value; api && api.refresh('fstyle'); };
$('o-smoke').onchange = e => { S.smoke = e.target.value; api && api.refresh('smoke'); };
$('o-fire').onchange = e => { S.fire = e.target.checked; api && api.refresh('fire'); };
$('o-water').onchange = e => { S.water = e.target.checked; api && api.refresh('water'); };
$('o-litter').onchange = e => { S.litter = e.target.checked; if (!S.litter) BURST.clear(); api && api.refresh('litter'); };
const fireNote = () => { const m = G.mult(S.fireI), w = fireCountries ? ', in the ' + fireCountries + ' countries burning at least 40,000 t' : ''; $('fire-note').textContent = (m < 0.97 ? 'About one small fire for every ' + (Math.round(75 / m) * 1000).toLocaleString('en-GB') + ' t burned' : m > 1.03 ? 'One fire for every 75,000 t burned, drawn bigger (' + fmtX(m) + ')' : 'One small fire for every 75,000 t burned') + w; };
[['o-fi', 'fireI'], ['o-li', 'litI']].forEach(([id, k]) => {
  const el = $(id), out = $(id + '-v'), show = () => { out.textContent = fmtX(G.mult(S[k])); };
  el.value = S[k]; show();
  el.oninput = () => { S[k] = +el.value; show(); if (k === 'fireI') fireNote(); api && api.refresh(k); };
});
const LITTER = new Image(); LITTER.src = '/static/assets/globe/litter-atlas.png';
const BURST = G.burst({canvas: $('burst'), img: LITTER, settings: S});
// globe looks: images load when first chosen
const LOOKIMG = {};
const loadImg = src => LOOKIMG[src] || (LOOKIMG[src] = new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error(src)); im.src = src; }));
const LOOKS = {
  painted: () => Promise.resolve(null),
  relief: () => Promise.all([loadImg('/static/assets/globe/looks/relief.jpg'), loadImg('/static/assets/globe/looks/sea.jpg')]).then(([relief, sea]) => ({relief, sea, reliefK: 0.85, seaK: 0.9})),
  satellite: () => loadImg('/static/assets/globe/looks/satellite.jpg').then(image => ({image, overlay: 0.62, ink: [1, 1, 1, 0.36], glow: [0.42, 0.68, 1.0], ambient: 0.62, sun: 0.55, shine: 16})),
  night: () => loadImg('/static/assets/globe/looks/night.jpg').then(image => ({image, overlay: 0.45, ink: [0.62, 0.74, 0.98, 0.26], glow: [0.2, 0.34, 0.8], ambient: 1.05, sun: 0, shine: 0}))
};
let lookSeq = 0;
function applyLook() { if (!api) return; const k = S.look, n = ++lookSeq; LOOKS[k]().then(lk => { if (n === lookSeq) { api.setLook(lk); MLAY.forEach(L => L.m && L.m.edge(k === 'night' ? '#f4f1ea' : 'shade')); } }).catch(() => {}); }
const segHooks = {
  look: () => applyLook(),
  amount: () => api && api.refresh('amount'),
  mstyle: () => styleMarkers(),
  shade: () => shade(),
  mshow: () => { if (isMuni(selSite)) closeCard(); muniShow(); }
};
document.querySelectorAll('.seg').forEach(g => {
  const k = g.dataset.k, bs = [...g.querySelectorAll('button')];
  const mark = () => bs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === S[k])));
  bs.forEach(b => { b.onclick = () => { S[k] = b.dataset.v; mark(); segHooks[k](); }; });
  mark();
});
let FX = null, curZoom = 1;
const AREAS = new Map(), areaOf = id => AREAS.get(id);
const MLAY = new Map(); // country id -> {m: dot layer, sites} once its municipalities have loaded
const mColour = s => { const sh = SHADES.pc, v = s.pc; if (v == null) return NODATA; let i = 0; while (i < sh.breaks.length && v >= sh.breaks[i]) i++; return sh.cols[i]; };
const mSize = s => Math.min(20, 2 + 1.5 * Math.sqrt(Math.max(0, s.em || 0) / 1000));
// facility symbols (globe-facilities.js): drawings, badges or pins, a little smaller on small globes
const FXSTYLE = {
  draw: {size: 38, grid: DRAW_GRID, cellOf: li => [LAYERS[li].art, 1], anchor: ANCHOR, lean: 0.85, hit: [0.14, 0.3, 0.86, 0.86], width: 0.45},
  art: {size: 28, grid: [16, 4], cellOf: li => [8 + li, 0], anchor: [0.5, 0.5], lean: 0, hit: [0.04, 0.04, 0.96, 0.96], width: 0.8},
  pins: {size: 20, grid: [16, 4], cellOf: li => [li, 0], anchor: [0.5, 0.5], lean: 0, hit: [0.04, 0.04, 0.96, 0.96], width: 0.85}
};
let facK = 1, fxAt = 0, fxTimer = 0;
const fxStyle = () => { const st = FXSTYLE[S.mstyle] || FXSTYLE.draw; return Object.assign({}, st, {size: Math.round(st.size * facK)}); };
const isFac = hit => !!FX && FX.isFac(hit);
const fxKeep = () => isFac(selSite) ? selSite.site : null;
// which places show at this zoom (the chosen symbol always does, picked out again if its country's layer changed)
function facFilter() {
  if (!FX) return;
  const keep = fxKeep(); FX.update(keep);
  if (keep && !selSite.layer.visible) { const h = FX.find(keep); if (h) { selSite = h; api.highlight(h); } }
}
function facZoom() { if (!FX) return; clearTimeout(fxTimer); const now = performance.now(); if (now - fxAt > 120) { fxAt = now; facFilter(); } else fxTimer = setTimeout(() => { fxAt = performance.now(); facFilter(); }, 130); }
// show what the marker style and the switches say: one drawing layer, or a pin or badge layer per kind
function applyLayers() {
  if (!FX) return;
  const keep = fxKeep(); FX.rebuild();
  if (keep) { const h = FX.find(keep); if (h) { selSite = h; api.highlight(h); facFilter(); } else closeCard(); }
}
if (FACILITIES) {
LAYERS.forEach(L => { $('L-' + L.k).onchange = e => { L.on = e.target.checked; applyLayers(); refreshFacing(); if (L.on) muniSoon(); }; });
const setAll = b => { LAYERS.forEach(L => { L.on = b; $('L-' + L.k).checked = b; }); applyLayers(); };
$('all-on').onclick = () => { setAll(true); refreshFacing(); };
$('all-off').onclick = () => { setAll(false); refreshFacing(); closeCard(); };
}

function shade() {
  const sh = SHADES[S.shade];
  $('ramp').hidden = !sh;
  if (sh) {
    $('ramp-bar').innerHTML = sh.cols.map(c => `<i style="background:${c}"></i>`).join('');
    $('ramp-ticks').innerHTML = ['0', ...sh.breaks].map(b => `<span>${b}</span>`).join('');
    $('ramp-unit').textContent = sh.unit + '. Grey: no data.';
  }
  if (!api) return;
  api.repaint(sh ? id => { const r = rowsById.get(id), v = r && sh.get(r); if (v == null || Number.isNaN(v)) return NODATA; let i = 0; while (i < sh.breaks.length && v >= sh.breaks[i]) i++; return sh.cols[i]; } : null);
}
function styleMarkers() { applyLayers(); panelIcons(); }const layerOf = hit => LAYERS[hit.site.li];

/* ---------- readout, tooltip and card ---------- */
const facingEl = $('facing'), tip = $('tip'), card = $('card');
let lastFacing = null, selSite = null, selRow = null;
const pct = v => v >= 10 ? Math.round(v) + '%' : v >= 0.1 ? v.toFixed(1) + '%' : v > 0 ? '<0.1%' : '0%';
// the switched-on kind that takes most of a country's waste
function siteCounts(id) {
  const r = rowsById && rowsById.get(id); if (!r || !r.wg || !r.t) return '';
  let bi = -1; LAYERS.forEach((L, i) => { if (L.on && r.t[i] > 0 && (bi < 0 || r.t[i] > r.t[bi])) bi = i; });
  return bi < 0 ? '' : 'Biggest share of its waste: ' + LAYERS[bi].low + ', ' + pct(100 * r.t[bi] / r.wg);
}
// a facility symbol's place: a country, several nearby municipalities added up, or one municipality
const munis = n => n.toLocaleString('en-GB') + (n === 1 ? ' municipality' : ' municipalities');
function placeName(p) {
  const r = rowsById.get(p.iso), cn = r ? nm(r) : p.iso;
  if (p.level === 0) return cn;
  if (p.level === 1) return p.whole ? p.a1 + ', ' + cn : p.name + ' and ' + (p.n - 1) + ' nearby, ' + cn;
  return p.name + ', ' + cn;
}
const placeScope = p => p.level === 0 ? 'whole country' : p.level === 1 ? (p.whole ? 'all ' + munis(p.n) + ' of ' + p.a1 : munis(p.n) + (p.a1 ? ' in ' + p.a1 : '')) : 'one municipality' + (p.a1 ? ' in ' + p.a1 : '');
// tonnes and share of waste generated sent to each kind of facility (tonnes and shares: SPOT's 2020 means); SPOT's
// 2020 results split incineration out for China only, so elsewhere it reads 'not split out', not 0 t
const flowAmount = (p, K, v) => !v && K.proc === 'P12ii' && p.iso !== 'CHN' ? 'Not split out <small></small>' : esc(tn(v)) + ' <small>' + esc(pct(p.wg ? 100 * v / p.wg : 0)) + '</small>';
const flowList = (p, li) => `<dl class="stats flows">${LAYERS.map((K, i) => `<dt><i style="background:${K.c}"></i>${i === li ? '<b>' + esc(K.name) + '</b>' : esc(K.name)}</dt><dd>${flowAmount(p, K, p.t[i])}</dd>`).join('')}</dl>`;
function refreshFacing() { if (lastFacing && !selRow) showFacing(lastFacing); }
function showFacing(r) {
  lastFacing = r;
  if (selRow) return;
  const sc = siteCounts(r.id);
  facingEl.innerHTML = `<span class="k">Facing you</span><b>${esc(nm(r))}</b>, ${esc(mt(r.em))} of plastic emitted a year (${esc(ord(ranks.get(r.id)))} of ${ranks.size})${sc ? '. ' + esc(sc) : ''}.<a href="${esc(profile(r))}">Open profile</a>`;
}
function stats(r) {
  return `<dl class="stats">
    <dt>Plastic emitted, 2020</dt><dd>${esc(mt(r.em))}</dd>
    <dt>Per person</dt><dd>${esc(r.pc.toFixed(1))} kg</dd>
    <dt>Open burned</dt><dd>${esc(mt(r.burn))}</dd>
    <dt>Debris</dt><dd>${esc(mt(r.deb))}</dd>
    <dt>Waste uncollected</dt><dd>${esc(r.unc.toFixed(0))}%</dd>
    <dt>People without collection</dt><dd>${esc(ppl(r.nocol))}</dd>
  </dl>`;
}
function openCard(html) {
  card.innerHTML = '<button type="button" class="x" id="card-x" aria-label="Close">&times;</button>' + html;
  card.hidden = false; $('card-x').onclick = closeCard;
  facingEl.hidden = wide();
  if (api) api.relayout();
}
function closeCard() {
  card.hidden = true; facingEl.hidden = false; selSite = null; selRow = null; areaPick();
  if (api) { api.highlight(null); api.select(null); api.relayout(); facFilter(); }
}
function siteCard(hit) {
  const L = layerOf(hit), s = hit.site, p = s.p, r = rowsById.get(p.iso), li = LAYERS.indexOf(L);
  const cap = CREDIT + (L.fig1 ? FIG1 : '');
  const what = p.level === 0 ? 'the country generates' : p.level === 1 ? 'its ' + munis(p.n) + ' generate' : 'the municipality generates';
  openCard(`<figure><img src="${artURL[L.k]}" alt=""><figcaption>${cap}</figcaption></figure>
    <p class="kind"><i style="background:${L.c}"></i>${esc(L.one)} · ${esc(placeScope(p))}</p>
    <h2>${esc(placeName(p))}</h2>
    <p class="lead">About <b>${esc(tn(s.t))}</b> of waste a year, ${esc(pct(s.share))} of all the waste ${esc(what)}.</p>
    <p class="flows-h">Where its waste goes, a year</p>
    ${flowList(p, li)}
    <p class="warn">A symbol, not a real facility. It stands at the middle of ${p.level === 0 ? 'the country' : p.level === 1 ? 'these municipalities' : 'the municipality'} and is sized by tonnes; SPOT models where waste goes, not where the facilities are.${p.level === 1 ? ' Zoom in to split them up.' : ''}</p>
    <p class="real">SPOT's 2020 results, mean of model runs${p.level ? '; municipal tonnes are waste generated times the share sent there, so they are approximate' : ''}.</p>
    ${r ? `<a class="go" href="${esc(profile(r))}">Open ${esc(nm(r))}'s profile</a>` : ''}`);
}function countryCard(r) {
  openCard(`<p class="kind">Country, ${esc(ord(ranks.get(r.id)))} of ${ranks.size} by plastic emitted</p>
    <h2>${esc(nm(r))}</h2>
    ${stats(r)}
    ${r.t ? '<p class="flows-h">Where its waste goes, a year</p>' + flowList(r, -1) : ''}
    <p class="real">5–95% range of emissions: ${esc(mt(r.lo))} to ${esc(mt(r.hi))}.</p>
    <a class="go" href="${esc(profile(r))}">Open the full profile</a>`);
}
const kg = v => v == null ? 'no data' : (v < 10 ? v.toFixed(1) : Math.round(v)) + ' kg';
const tn = v => v == null ? 'no data' : mt(v);
function muniCard(hit) {
  const s = hit.site, r = rowsById.get(s.iso);
  openCard(`<p class="kind"><i style="background:${mColour(s)}"></i>Municipality${s.a1 ? ' in ' + esc(s.a1) : ''}</p>
    <h2>${esc(s.name)}, ${esc(r ? nm(r) : s.iso)}</h2>
    <dl class="stats">
      <dt>Plastic emitted, 2020</dt><dd>${esc(tn(s.em))}</dd>
      <dt>Per person</dt><dd>${esc(s.pc != null && s.pc > 0 && s.pc < 0.1 ? s.pc.toPrecision(2) + ' kg' : kg(s.pc))}</dd>
      <dt>Open burned</dt><dd>${esc(tn(s.burn))}</dd>
      <dt>Debris</dt><dd>${esc(tn(s.deb))}</dd>
      <dt>Waste collection coverage</dt><dd>${s.cov == null ? 'no data' : esc(Math.round(s.cov)) + '%'}</dd>
      <dt>People without collection</dt><dd>${esc(ppl(s.nocol || 0))}</dd>
      <dt>Population</dt><dd>${esc(ppl(s.pop || 0))}</dd>
    </dl>
    <p class="real">SPOT's 2020 results (mean of model runs)${hit.area ? '. Its area is outlined in orange on the globe.' : s.lon == null ? '. Its map point is not available here.' : '. The dot marks the middle of the municipality.'}</p>
    ${r ? `<a class="go" href="${esc(profile(r))}">Open ${esc(nm(r))}'s profile</a>` : ''}`);
}
const isMuni = hit => !!hit && !!hit.layer && String(hit.layer.id).startsWith('muni:');
const showSite = hit => isMuni(hit) ? muniCard(hit) : siteCard(hit);
function showTip(hit, x, y) {
  if (!hit) { tip.hidden = true; return; }
  if (isMuni(hit)) { const s = hit.site, r = rowsById.get(s.iso); tip.innerHTML = `<b>${esc(s.name)}</b><span>${esc(s.a1 ? s.a1 + ', ' : '')}${esc(r ? nm(r) : s.iso)}. ${esc(tn(s.em))} a year, ${esc(kg(s.pc))} per person.</span>`; }
  else { const L = layerOf(hit), s = hit.site;
  tip.innerHTML = `<b>${esc(L.one)}</b><span>${esc(placeName(s.p))}. About ${esc(tn(s.t))} a year, ${esc(pct(s.share))} of its waste.</span>`; }
  tip.hidden = false;
  const rc = $('gstage').getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
  let tx = x - rc.left + 14, ty = y - rc.top + 14;
  if (tx + tw > rc.width - 8) tx = x - rc.left - tw - 14;
  if (ty + th > rc.height - 8) ty = y - rc.top - th - 14;
  tip.style.transform = `translate(${tx | 0}px,${ty | 0}px)`;
}

/* ---------- where the globe sits ---------- */
function place(W, H) {
  let pl;
  if (wide()) {
    const pr = $('panel').getBoundingClientRect(), sr = $('gstage').getBoundingClientRect(), left = pr.right - sr.left + 12;
    const right = card.hidden ? W - 16 : card.getBoundingClientRect().left - sr.left - 12, avail = Math.max(200, right - left);
    const r = Math.min(H * 0.43, avail * 0.46);
    pl = {r, cx: left + avail / 2, cy: H * 0.47, labMin: left, labMax: right - 30};
  }
  else pl = {r: Math.min(W, H) * 0.44, cx: W / 2, cy: H / 2, labMin: 20, labMax: W - 20};
  facSize(pl.r);
  return pl;
}
// facility symbols shrink a little on small globes
function facSize(r) { const k = Math.max(0.62, Math.min(1.1, r / 380)); if (Math.abs(k - facK) > 0.04) { facK = k; applyLayers(); } }
/* ---------- start ---------- */
// the site's own release values and world outline, and the tonnes each country sends to each kind of facility
const getJSON = path => fetch(path, {headers: {Accept: 'application/json'}}).then(r => { if (!r.ok) throw new Error(r.status + ' for ' + path); return r.json(); });
const values = metric => getJSON('/api/values?' + new URLSearchParams({level: 'national', family: 'outputs', metric}));
const processes = metric => getJSON('/api/values?' + new URLSearchParams({level: 'national', family: 'processes', metric}));
// a rough area in square degrees (scaled by latitude), to pick a country's zoom
const ringArea = ring => { let a = 0, la = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { a += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]); la += ring[i][1]; } return Math.abs(a / 2) * Math.cos(la / ring.length * Math.PI / 180); };
const featArea = g => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []).reduce((s, p) => s + ringArea(p[0]), 0);
// the lakes and the chosen look load alongside the data, so the globe's first picture already has them and is painted once
// (a slow look waits at most 4 s; the globe then starts without it and takes it when it comes)
const WATER = getJSON('/static/assets/map_water.json').catch(() => null);
const FIRST_LOOK = Promise.race([LOOKS[S.look]().catch(() => null), new Promise(ok => setTimeout(() => ok(undefined), 4000))]);
Promise.all([getJSON('/static/assets/home_world.json'), Promise.all(['P1', ...LAYERS.map(L => L.proc)].map(processes)), ...['plas_em', 'plas_burn_em', 'plas_debris_em', 'plas_em_per_cap', 'uncol_em_pct_gen', 'people_no_col'].map(values), WATER, FIRST_LOOK]).then(([geo, flows, em, burned, debris, perCap, uncol, noCol, waterData, preLook]) => {
  const fin = Number.isFinite, of = d => new Map(d.rows.map(r => [r.id, r.v])), B = of(burned), D = of(debris), P = of(perCap), U = of(uncol), N = of(noCol);
  const mean = (m, id) => { const v = m.get(id); return v && fin(v.mean) ? v.mean : 0; };
  const rows = em.rows.filter(r => fin(r.v.mean)).map(r => {
    const at = geo.labels[r.id] || [];
    return {id: r.id, name: r.name, pop: r.population, inc: r.income, reg: r.subregion, em: r.v.mean, lo: r.v.p5, hi: r.v.p95, burn: mean(B, r.id), deb: mean(D, r.id), pc: mean(P, r.id), unc: mean(U, r.id), nocol: mean(N, r.id), lon: fin(at[0]) ? at[0] : null, lat: fin(at[1]) ? at[1] : null};
  });
  // a few outline shapes (Antarctica, small islands, disputed areas) have no country id: give them one so they paint as land
  geo.features.forEach((f, i) => { if (typeof f.properties.id !== 'string') f.properties.id = '_' + i; f.properties.a = featArea(f.geometry); });

  ranks = new Map([...rows].sort((a, b) => b.em - a.em).map((x, k) => [x.id, k + 1]));
  rowsById = new Map(rows.map(r => [r.id, r]));
  // waste generated and the tonnes sent to each kind of facility, and the world totals for the panel
  const WG = of(flows[0]), FL = flows.slice(1).map(of);
  rows.forEach(r => { r.wg = mean(WG, r.id); r.t = FL.map(m => mean(m, r.id)); });
  const big = t => t >= 1e9 ? (t / 1e9).toFixed(2) + ' Gt' : mt(t);
  LAYERS.forEach((L, li) => {
    const has = rows.filter(r => r.t[li] >= 1), tot = has.reduce((a, r) => a + r.t[li], 0);
    if ($('n-' + L.k)) $('n-' + L.k).textContent = !has.length ? 'None in SPOT\'s results' : big(tot) + ' a year, ' + (has.length === 1 ? nm(has[0]) + ' only' : 'in ' + has.length + ' countries');
  });
  fireCountries = rows.filter(r => r.em >= 5000 && r.lon != null && r.burn >= 40000).length; fireNote();
  rows.filter(r => r.em >= 5000 && r.lon != null).sort((a, b) => nm(a).localeCompare(nm(b))).forEach(r => $('goto').add(new Option(nm(r), r.id)));
  const areas = AREAS; geo.features.forEach(f => areas.set(f.properties.id, (areas.get(f.properties.id) || 0) + f.properties.a));
  const msg = $('globe-msg');
  api = G.mount({
    canvas: $('globe-cv'), stage: $('gstage'), observe: $('atlas'), labels: $('glabels'), geo, rows, settings: S, place, water: waterData || '/static/assets/map_water.json', look: preLook || null, outline: '/static/assets/globe/outline/', atlas: '/static/assets/globe/litter-atlas.png',
    zoom: {min: 0.7, max: 50, wheel: 'always'}, spriteZoom: 0.5, spriteMax: 6, topLabels: 8, name: nm,
    on: {
      fail: t => { msg.textContent = t; msg.hidden = false; $('globe-cv').hidden = true; },
      ready: () => { msg.hidden = true; },
      facing: showFacing,
      select: r => { if (!r) return; selRow = r; if (selSite) showSite(selSite); else countryCard(r); },
      free: b => { $('g-reset').hidden = !b; },
      zoom: z => { $('zoomv').textContent = z.toFixed(1) + 'x'; curZoom = z; facZoom(); muniSoon(); },
      marker: hit => { tip.hidden = true; areaPick(); if (!hit) { if (selSite) { selSite = null; api.highlight(null); facFilter(); } return; } selSite = hit; api.highlight(hit); facFilter(); api.select(hit.site.iso); if (!selRow || selRow.id !== hit.site.iso) showSite(hit); },
      hover: (hit, x, y, th) => showTip(hit || areaHit(th), x, y),
      tile: th => { const hit = areaHit(th); if (!hit) return false; tip.hidden = true; selSite = hit; api.highlight(null); areaPick(th.hit.country, th.hit.id); api.select(th.hit.country); return true; },
      escape: BURST.add
    }
  });
  if (!api) return;
  api.markerTexture(atlasCv);
  if (FACILITIES && window.SPOTGlobeFacilities) FX = SPOTGlobeFacilities.create(api, {kinds: LAYERS, countries: rows, style: fxStyle});
  facFilter(); panelIcons(); api.relayout();
  if (S.look !== 'painted' && !preLook) applyLook();
  muniSoon(); setInterval(muniWatch, 600);
  const art = () => { buildAtlas(); api.markerTexture(atlasCv); };
  if (artReady()) art(); else ART.addEventListener('load', art, {once: true});
  if (S.shade !== 'off') shade();
  $('goto').onchange = e => {
    const r = rowsById.get(e.target.value); if (!r) return;
    const z = Math.max(1.3, Math.min(5.5, 5.2 - 1.1 * Math.log10((areas.get(r.id) || 10) + 1)));
    selSite = null; api.highlight(null); api.flyTo(r.lon, r.lat, z); api.select(r.id); $('g-reset').hidden = false;
  };
}).catch(err => { $('globe-msg').textContent = 'The data files did not load (' + err.message + ').'; });

/* ---------- municipalities: real 2020 figures at approximate positions ---------- */
function muniRamp() {
  const sh = SHADES.pc;
  $('m-bar').innerHTML = sh.cols.map(c => `<i style="background:${c}"></i>`).join('');
  $('m-ticks').innerHTML = ['0', ...sh.breaks].map(b => `<span style="transform:translateX(-50%)">${b}</span>`).join('').replace('style="transform:translateX(-50%)">0', 'style="transform:none">0');
}
muniRamp();
// one country's municipalities at a time, from the site's municipal results, placed at the municipal maps' label points
const MNEED = new Set(), MFAIL = new Set();
let mBusy = 0, mTimer = 0;
const MCOLS = ['id', 'name', 'a1', 'pop', 'em', 'burn', 'deb', 'pc', 'cov', 'nocol', 'lon', 'lat'];
function muniNote() {
  const n = [...MLAY.values()].reduce((s, L) => s + L.shown, 0), k = [...MLAY.values()].filter(L => L.shown).length;
  $('m-note').textContent = n ? n.toLocaleString('en-GB') + ' municipalities shown, in ' + k + (k === 1 ? ' country' : ' countries') : 'Appear as you zoom in to a country';
}
function loadCountry(iso) {
  if (MLAY.has(iso)) return MLAY.get(iso).ready;
  const L = {shown: 0, sites: [], m: null};
  // the municipal maps' own areas (map pictures of which unit owns each pixel, coloured here), where the country has them.
  // Their tile set loads alongside the figures; they show once the figures are in
  let area = null;
  if (api && window.SPOTGlobeMunicipal) {
    L.areaPending = true;
    area = SPOTGlobeMunicipal.layer(api, {country: iso, colour: id => { const s = L.byId && L.byId.get(id); return s ? mColour(s) : null; }, minZoom: 2.2, visible: false});
    L.areaReady = area.ready.then(a => { L.area = a; L.areaPending = false; if (a && L.byId) L.shown = Math.max(L.shown, a.tileset.ids.length); muniShow(); muniNote(); return a; });
  }
  L.ready = getJSON('/api/municipal/globe?country=' + encodeURIComponent(iso)).then(d => {
    const sites = d.rows.map(q => { const s = {iso}; MCOLS.forEach((c, i) => { s[c] = q[i]; }); return s; });
    sites.sort((a, b) => (b.em || 0) - (a.em || 0));
    L.sites = sites; L.byId = new Map(sites.map(s => [s.id, s]));
    if (FX) FX.addCountry(iso, d.rows.map(q => { const u = {}; d.columns.forEach((c, i) => { u[c] = q[i]; }); u.a1 = u.area; return u; }));
    const placed = sites.filter(s => Number.isFinite(s.lon) && Number.isFinite(s.lat));
    if (placed.length && api) {
      L.m = api.addMarkers({id: 'muni:' + iso, sites: placed, dots: {color: mColour, size: mSize, edge: S.look === 'night' ? '#f4f1ea' : 'shade', alpha: 0.9}, minZoom: 2.4, zoomPow: 0.45, zoomMax: 30, visible: false});
      L.m.pts.renderOrder = 7; L.shown = placed.length;
    }
    if (area) area.recolour();
    if (L.area) L.shown = Math.max(L.shown, L.area.tileset.ids.length);
    muniShow(); muniNote();
    return L;
  }).catch(e => { MLAY.delete(iso); MFAIL.add(iso); if (area) area.remove(); throw e; });
  MLAY.set(iso, L);
  return L.ready;
}
// load the countries in view once zoomed in and settled, nearest the middle first, two at a time
let mLast = '';
function muniWatch() {
  if (!api || !(S.muni || (FX && LAYERS.some(K => K.on))) || curZoom < 2.2 || document.hidden || !rowsById) return;
  const cv = $('globe-cv'), w = cv.clientWidth, h = cv.clientHeight, cx = w / 2, cy = h / 2, want = [];
  rowsById.forEach(r => {
    if (r.lon == null || MLAY.has(r.id) || MFAIL.has(r.id) || r.pop < 1000) return;
    const p = api.project(api.ll(r.lon, r.lat), 1);
    if (!p.front || p.x < -w * 0.35 || p.x > w * 1.35 || p.y < -h * 0.35 || p.y > h * 1.35) return;
    want.push([Math.hypot(p.x - cx, p.y - cy), r.id]);
  });
  // and big countries whose middle is off screen but whose land is in view
  if (api.inView) api.inView(7).forEach(v => { const r = rowsById.get(v.id); if (r && !MLAY.has(r.id) && !MFAIL.has(r.id) && r.pop >= 1000 && !want.some(x => x[1] === r.id)) want.push([v.d, r.id]); });
  want.sort((a, b) => a[0] - b[0]);
  // only once the view has held still for a moment, so flying across the world loads nothing on the way
  const key = want.slice(0, 3).map(x => x[1]).join() + '@' + Math.round(curZoom * 4);
  if (key !== mLast) { mLast = key; return; }
  for (const [, iso] of want) {
    if (mBusy >= 2) break;
    mBusy++; loadCountry(iso).catch(() => {}).finally(() => { mBusy--; });
  }
}
const muniSoon = () => { clearTimeout(mTimer); mTimer = setTimeout(muniWatch, 250); };
// areas where a country has them (dots otherwise), or dots everywhere
function muniShow() {
  MLAY.forEach(L => { const areas = S.mshow === 'areas' && !!(L.area || L.areaPending); if (L.m) L.m.show(S.muni && !areas); if (L.area) L.area.show(S.muni && S.mshow === 'areas' && !!L.byId); });
}
// the chosen area, outlined in orange
let areaSel = null;
function areaPick(iso, id) {
  if (areaSel && (areaSel.iso !== iso || areaSel.id !== id)) { const A = MLAY.get(areaSel.iso); if (A && A.area) A.area.select(null); }
  areaSel = id ? {iso, id} : null;
  if (id) { const A = MLAY.get(iso); if (A && A.area) A.area.select(id); }
}
const areaHit = th => { const h = th && th.hit, L = h && MLAY.get(h.country), s = L && L.byId && L.byId.get(h.id); return s ? {layer: {id: 'muni:' + h.country}, i: -1, site: s, area: true} : null; };
$('o-muni').onchange = e => { S.muni = e.target.checked; muniShow(); if (!S.muni && isMuni(selSite)) closeCard(); if (S.muni) muniSoon(); };
const findIn = $('mfind'), findList = $('mfind-list');
let found = [], findSeq = 0, findTimer = 0;
function goCountry(iso) {
  const r = rowsById.get(iso); if (!r || r.lon == null) return;
  const z = Math.max(1.3, Math.min(5.5, 5.2 - 1.1 * Math.log10((areaOf(iso) || 10) + 1)));
  closeCard(); selSite = null; api.highlight(null); api.flyTo(r.lon, r.lat, z); api.select(r.id); $('g-reset').hidden = false;
  if ([...$('goto').options].some(o => o.value === iso)) $('goto').value = iso;
}
function goMuni(res) {
  findList.hidden = true; findIn.value = res.name;
  if (!S.muni) { S.muni = true; $('o-muni').checked = true; muniShow(); }
  loadCountry(res.country).then(L => (L.areaReady || Promise.resolve()).then(() => L)).then(L => {
    const s = L.sites.find(x => x.id === res.id);
    if (!s) { goCountry(res.country); return; }
    const i = L.m ? L.m.sites.indexOf(s) : -1, hit = {layer: L.m, i, site: s};
    if (S.mshow === 'areas' && L.area && L.area.has(s.id)) {
      const ah = {layer: {id: 'muni:' + res.country}, i: -1, site: s, area: true}, r = rowsById.get(res.country);
      selSite = ah; api.highlight(null); areaPick(res.country, s.id);
      if (s.lon != null) api.flyTo(s.lon, s.lat, 9); else if (r && r.lon != null) api.flyTo(r.lon, r.lat, 4);
      api.select(res.country); muniCard(ah); $('g-reset').hidden = false;
      $('goto').value = [...$('goto').options].some(o => o.value === res.country) ? res.country : '';
      return;
    }
    if (i >= 0) { selSite = hit; api.highlight(hit); api.flyTo(s.lon, s.lat, 14); }
    else { selSite = null; api.highlight(null); const r = rowsById.get(res.country); if (r && r.lon != null) api.flyTo(r.lon, r.lat, 4); }
    api.select(res.country); muniCard(hit); $('g-reset').hidden = false;
    $('goto').value = [...$('goto').options].some(o => o.value === res.country) ? res.country : '';
  }).catch(() => goCountry(res.country));
}
findIn.oninput = () => {
  clearTimeout(findTimer);
  const q = findIn.value.trim();
  if (q.length < 2) { findList.hidden = true; return; }
  findTimer = setTimeout(() => {
    const n = ++findSeq;
    getJSON('/api/search?' + new URLSearchParams({q})).then(d => {
      if (n !== findSeq) return;
      found = d.results.filter(x => (x.kind === 'country' && rowsById.has(x.id)) || x.kind === 'municipality').slice(0, 10);
      findList.innerHTML = found.length ? found.map((x, i) => x.kind === 'country'
        ? `<li><button type="button" data-i="${i}">${esc(x.name)}<small>Country or territory</small></button></li>`
        : `<li><button type="button" data-i="${i}">${esc(x.name)}<small>${esc(x.area ? x.area + ', ' : '')}${esc(x.country_name)}</small></button></li>`).join('')
        : '<li><small style="padding:7px 8px;display:block">No place by that name</small></li>';
      findList.hidden = false;
    }).catch(() => { findList.innerHTML = '<li><small style="padding:7px 8px;display:block">Search is not available just now</small></li>'; findList.hidden = false; });
  }, 220);
};
findList.onclick = e => { const b = e.target.closest('button[data-i]'); if (!b) return; const x = found[+b.dataset.i]; if (!x) return; if (x.kind === 'country') { findList.hidden = true; findIn.value = x.name; goCountry(x.id); } else goMuni(x); };
findIn.onkeydown = e => { if (e.key === 'Enter') { const b = findList.querySelector('button[data-i]'); if (b) { e.preventDefault(); b.click(); } } if (e.key === 'Escape') findList.hidden = true; };
document.addEventListener('click', e => { if (!e.target.closest('.find')) findList.hidden = true; });

const pauseBtn = $('g-pause');
pauseBtn.onclick = () => { if (!api) return; const p = api.pause(); pauseBtn.textContent = p ? 'Play' : 'Pause'; };
if (matchMedia('(prefers-reduced-motion: reduce)').matches) pauseBtn.textContent = 'Play';
$('z-in').onclick = () => api && api.zoomBy(1.5);
$('z-out').onclick = () => api && api.zoomBy(1 / 1.5);
$('g-reset').onclick = () => { if (!api) return; closeCard(); $('goto').value = ''; api.resetTurning(); $('g-reset').hidden = true; };
addEventListener('keydown', e => { if (e.key === 'Escape' && !card.hidden) closeCard(); });
}
