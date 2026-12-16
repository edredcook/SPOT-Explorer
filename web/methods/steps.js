/* Click-through methods figure (round 6). Needs world.js (window.buildWorld) and sprites.json.
   The viewer moves one step at a time with the numbered buttons, Back/Next or the arrow keys;
   each step moves the camera, shows its labels and its explanation, then waits. */
(() => {
const root = document.querySelector('.mf'); if (!root) return;
const BASE = root.dataset.base || '';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// MFA fates, in the site's terms and colours (shares from SPOT's 2020 release, world means)
const FATE = ['Recycled', 'Composted', 'Incinerated', 'Controlled disposal', 'Uncontrolled disposal', 'Lost in collection', 'Uncollected', 'Littered'];
const COL = ['#2f9e53', '#9bc27d', '#8a8c8f', '#4a78b0', '#a97c50', '#f2b044', '#de6133', '#edc721'];
const BURNC = '#e4292c', DEBC = '#edc721';
const AGG = {"muns": [{"name": "Lagos", "state": "Lagos", "pop": 11849170.34, "wg": 3581547.04, "shares": [9.157, 0.912, 0, 0, 41.304, 0.221, 48.02, 0.385], "em": 306498.54, "burn": 160427.85, "deb": 146070.7}, {"name": "Port Harcourt", "state": "Rivers", "pop": 1128396.95, "wg": 298522.57, "shares": [10.767, 0.481, 0, 0, 43.018, 0.226, 45.139, 0.37], "em": 20409.86, "burn": 10998.61, "deb": 9411.25}, {"name": "Malumfashi", "state": "Katsina", "pop": 267035.83, "wg": 58159.94, "shares": [6.881, 0.271, 0, 0, 34.346, 0.375, 57.198, 0.929], "em": 4588.75, "burn": 2307.22, "deb": 2281.53}, {"name": "Bakassi", "state": "Cross River", "pop": 45079.3, "wg": 11019.99, "shares": [6.241, 0.29, 0, 0, 39.061, 0.378, 53.243, 0.786], "em": 825.88, "burn": 424.47, "deb": 401.41}],
  "nga": {"n": 756, "pop": 208261372.47, "wg": 48557197.04, "shares": [8.393, 0.355, 0, 0, 37.047, 0.355, 53.032, 0.818], "em": 3586860.78, "burn": 1837563.29, "deb": 1749297.5},
  "ssa": {"n": 51, "em": 13502482.42, "burn": 6136190.31, "deb": 7366292.12},
  "world": {"em": 53919536.23, "burn": 29971426.82, "deb": 23948109.41, "shares": [12.276, 2.544, 7.439, 38.057, 24.155, 0.406, 14.646, 0.477]}, "rest": 752};

const PAPER = [null,
  "Activity data from four global and two national waste management databases were checked for errors, harmonised to a consistent basis and corrected where needed. The result is the first quality-controlled, city-level solid waste database with worldwide coverage, representing 12.2% of the world's population across every World Bank income group.",
  "Quantile regression random forest models use national and sub-national socio-economic indicators to predict waste management data, with their uncertainty, for all 50,702 municipalities in the world.",
  "A Monte Carlo material flow analysis (5,000 iterations) maps municipal solid waste and its plastic through 81 processes after use, from generation and collection to sorting, recycling, recovery and disposal, for each municipality.",
  "Sub-models estimate the plastic that escapes from uncollected waste, littering, the collection system, uncontrolled disposal, and rejects from sorting and reprocessing. They use data on behaviour, material value, socio-economic development, population density and waste management performance, and split emissions into open burning and debris.",
  "Municipal flows and their uncertainty are added up to the national scale, in line with reporting for SDG indicator 11.6.1, then to regional and global scales."];

const SHORT = ['Overview', 'Data', 'Predict', 'Flows', 'Emissions', 'Add up'];
const TITLE = ['A town that could be anywhere', 'Start from measured data', 'Predict the rest, with a range', 'Follow the waste', 'Find the plastic that escapes', 'Add it all up'];
const TEXT = [
  "SPOT works out plastic pollution from the bottom up, for every municipality in the world. This town stands in for one of the 50,702. Click through the five steps to see how each part is worked out.",
  "We gathered what towns and cities have measured: how much waste people produce, how much is collected, what it is made of and where it ends up. Records from four global and two national databases were checked for errors and put on one footing.",
  "Most places have never measured their waste. Machine learning models, trained on the places that have, predict the same figures for every municipality from social and economic indicators. Each prediction comes with a range, and that uncertainty is carried through every later step.",
  "For each municipality, a material flow model traces the waste, and the plastic in it, through 81 processes: collected or not, sorted, recycled, composted, incinerated or put in landfill. It runs 5,000 times with different plausible values, so every flow has a range.",
  "Five sub-models estimate the plastic that gets out of the waste system. Each source is split into plastic burned in the open, which goes up as smoke, and debris, which stays on land or washes into rivers and the sea.",
  "Every municipality's flows and emissions, with their ranges, are added up. Nigeria's 756 municipalities make its national inventory, 51 countries make Sub-Saharan Africa, and every region together makes the world."];

// camera: the part of the town (screen units of the town drawing) to fit in the stage
const RECT = W => [[0, 0, W.w, W.h], [300, 215, 800, 540], [180, 150, 920, 560], [0, 20, W.w, W.h], [360, 110, 1300, 560], [0, 0, W.w, W.h]];

let SPR, W, svg, V, cur = -1, timers = [], shown = [], life, lv;
const $ = s => root.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const f1 = v => Math.round(v * 10) / 10;
const pct = v => (v >= 9.95 ? Math.round(v) : f1(v)) + '%';
const t = v => v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 1 : 2) + ' Mt' : Math.round(v).toLocaleString('en-GB') + ' t';
const ppl = v => v >= 1e6 ? (v / 1e6).toFixed(1) + ' million' : Math.round(v / 1000) + ',000';

function icon(id, size) {
  const s = SPR.sprites[id], [x0, y0, x1, y1] = s.box, w = x1 - x0, h = y1 - y0, m = Math.max(w, h);
  return `<svg viewBox="${x0 - (m - w) / 2} ${y0 - (m - h) / 2} ${m} ${m}" width="${size}" height="${size}" aria-hidden="true">${s.svg}</svg>`;
}
const BURN = () => icon('emit1', 20), DEB = () => icon('deb1', 20);
const tile = (id, cls) => { const s = SPR.sprites[id], [x0, y0, x1, y1] = s.box; return `<svg class="${cls || 'tile'}" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${s.svg}</svg>`; };
const lab = (small, span, pre) => `${pre || ''}<div><small>${small}</small><span>${span}</span></div>`;

// the five emission sources (and where debris goes), for step 4
const SRC = [[[500, 690, 8], [-20, 100], 'Uncollected waste', 'Burned in yards, dumped nearby', () => BURN() + DEB()],
  [[880, 520, 2], [50, -50], 'Littering', 'Dropped on the beach and streets', () => DEB()],
  [[220, 618, 8], [-30, -70], 'Collection system', 'Spills from skips and carts', () => DEB()],
  [[756, 124, 16], [-70, -46], 'Uncontrolled disposal', 'The open dump burns; bits blow away', () => BURN() + DEB()],
  [null, [-120, -40], 'Sorting rejects', 'Burned or dumped at the yard', () => BURN() + DEB()],
  [[800, 712, 0], [80, 40], 'Debris', 'Washed down the river to the sea', () => DEB()]];
// labels for each step: at = [p, q, z] on the plateau, d = leader offset in px
function PINS() {
  const range = (a, b, m) => `<span class="rg"><i style="left:${a}%;width:${b - a}%"></i><b style="left:${m}%"></b></span>`;
  const sw = i => `<i class="sw" style="background:${COL[i]}"></i>`;
  const sh = AGG.world.shares, sp = W.spots;
  return [
    [],
    [{at: [200, 400, 10], d: [-60, -78], h: lab('Waste generated', 'kg per person a day')},
     {at: [372, 402, 8], d: [40, -86], h: lab('What it is made of', 'share that is plastic')},
     {at: [220, 618, 8], d: [74, 18], h: lab('Collected', 'share picked up')},
     {at: [50, 680, 0], d: [-56, 46], h: lab('Where it goes', 'landfill, recycling, burning')}],
    [{at: [200, 400, 10], d: [-56, -74], h: lab('Waste generated', 'Predicted' + range(22, 64, 41))},
     {at: [372, 402, 8], d: [40, -80], h: lab('What it is made of', 'Predicted' + range(30, 58, 45))},
     {at: [220, 618, 8], d: [70, 18], h: lab('Collected', 'Predicted' + range(40, 86, 66))},
     {at: [50, 680, 0], d: [-54, 46], h: lab('Where it goes', 'Predicted' + range(15, 55, 33))}],
    [[0, ...sp.rec, 60, 30], [1, ...sp.comp, -64, 24], [2, ...sp.inc, 56, -40], [3, 50, 680, 0, -40, 50], [4, 756, 124, 16, -20, -66], [6, 500, 690, 8, -40, 66], [7, 880, 520, 2, 56, 20]]
      .map(([i, p, q, z, dx, dy]) => ({at: [p, q, z], d: [dx, dy], h: sw(i) + lab(FATE[i], pct(sh[i])), c: sw(i) + `<span>${pct(sh[i])}</span>`})),
    SRC.map((v, j) => ({at: v[0] || sp.rejects, d: v[1], h: lab(v[2], v[3], v[4]()), c: j < 5 ? `<b class="no">${j + 1}</b>` : DEB()})),
    []];
}

// ---------------------------------------------------------------- build
function build() {
  root.innerHTML = `<div class="top"><div class="stage" aria-label="A town drawn as a diorama, with labels for the current step">
      <div class="cam"><div class="load">Drawing the town…</div></div><div class="pins"></div><div class="agg" aria-label="What is added up"></div></div>
    <div class="panel" aria-live="polite"></div></div>
    <nav class="bar" aria-label="Steps"><button class="nav back" type="button">‹ Back</button>
      <ol class="dots">${[1, 2, 3, 4, 5].map(i => `<li><button type="button" data-i="${i}" aria-label="Step ${i}: ${SHORT[i]}"><b>${i}</b><span>${SHORT[i]}</span></button></li>`).join('')}</ol>
      <button class="nav next" type="button">Start ›</button></nav>`;
  $('.back').onclick = () => go(cur - 1);
  $('.next').onclick = () => go(cur === 5 ? 0 : cur + 1);
  root.querySelectorAll('.dots button').forEach(b => b.onclick = () => go(+b.dataset.i));
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight' && cur < 5) { go(cur + 1); e.preventDefault(); }
    if (e.key === 'ArrowLeft' && cur > 0) { go(cur - 1); e.preventDefault(); }
  });
}

function fx() {
  const S = W.S, P = (p, q, z) => S(p, q, z || 0).map(v => v.toFixed(1)).join(' ');
  const sh = AGG.world.shares, O = [215, 420, 14];
  // arcs from the homes to where the waste ends up, width by world share
  const sp = W.spots, ends = [[0, ...sp.rec], [1, ...sp.comp], [2, ...sp.inc], [3, 60, 676, 2], [4, 756, 124, 16], [6, 500, 690, 8], [7, 880, 520, 2]];
  let a = '';
  ends.slice().sort((x, y) => sh[y[0]] - sh[x[0]]).forEach((e, j) => {
    const [i, p1, q1, z1] = e, dist = Math.hypot(p1 - O[0], q1 - O[1]), H = 40 + dist * .12;
    const pts = []; for (let k = 0; k <= 32; k++) { const u = k / 32; pts.push(S(O[0] + (p1 - O[0]) * u, O[1] + (q1 - O[1]) * u, O[2] + (z1 - O[2]) * u + H * Math.sin(Math.PI * u))); }
    const d = 'M' + pts.map(v => v[0].toFixed(1) + ' ' + v[1].toFixed(1)).join('L'), w = 2.2 + sh[i] * .32, del = `style="transition-delay:${j * 160}ms"`;
    a += `<path class="arc" pathLength="1" d="${d}" stroke="#fff" stroke-width="${(w + 2.4).toFixed(1)}" ${del}/><path class="arc" pathLength="1" d="${d}" stroke="${COL[i]}" stroke-width="${w.toFixed(1)}" ${del}/>` +
         `<path class="flow" d="${d}" stroke-width="${Math.max(1.2, w * .35).toFixed(1)}"/>`;
  });
  a += `<circle cx="${S(...O)[0]}" cy="${S(...O)[1]}" r="5" fill="#fff" stroke="#16273a" stroke-width="1.5"/>`;
  // fires glowing and debris washing down the river (step 4)
  const glow = [[500, 690, 4], [562, 726, 4], [470, 250, 4], [682, 706, 5], [764, 120, 9], [732, 128, 6], [sp.rejects[0] + 2, sp.rejects[1], 5]].map(v => { const s = S(...v); return `<circle class="glow" cx="${s[0].toFixed(1)}" cy="${s[1].toFixed(1)}" r="16" fill="url(#mfglow)"/>`; }).join('');
  const riv = [[790, 134], [818, 150], [812, 172], [772, 200], [728, 212], [694, 246], [690, 296], [708, 342], [684, 392], [646, 424], [624, 466], [630, 498], [622, 528], [606, 556], [600, 586], [614, 614], [648, 636], [694, 654], [740, 672], [772, 688], [798, 700], [822, 712], [848, 726], [876, 740], [905, 752]];
  const dr = 'M' + riv.map(v => P(v[0], v[1], 0)).join('L');
  svg.insertAdjacentHTML('beforeend', `<defs><radialGradient id="mfglow"><stop offset="0" stop-color="#ffb02e" stop-opacity=".9"/><stop offset=".5" stop-color="#f26a1b" stop-opacity=".35"/><stop offset="1" stop-color="#f26a1b" stop-opacity="0"/></radialGradient></defs>
    <g class="fx fx3">${a}</g><g class="fx fx4">${glow}<path class="flow deb" d="${dr}" stroke-width="3"/></g>`);
}

function aggHTML() {
  const bar = s => `<div class="mini">${s.map((v, i) => `<i style="width:${v}%;background:${COL[i]}"></i>`).join('')}</div>`;
  const em = (b, d) => `<div class="mini" style="height:7px;margin-top:3px"><i style="width:${b / (b + d) * 100}%;background:${BURNC}"></i><i style="width:${d / (b + d) * 100}%;background:${DEBC}"></i></div>`;
  const tiles = ['ct0', 'ct2', 'ct3', 'ct1'];
  let h = '<div class="muns">' + AGG.muns.map((m, i) => `<div class="mun it" style="--d:${150 + i * 200}ms">${tile(tiles[i])}<h5>${esc(m.name)}${m.state !== m.name ? ` <span>${esc(m.state)}</span>` : ''}</h5><div class="nt">${ppl(m.pop)} people · ${t(m.wg)} waste a year</div>${bar(m.shares)}<div class="nt" style="grid-column:2">Plastic emitted: <b style="color:var(--ink)">${t(m.em)}</b>${em(m.burn, m.deb)}</div></div>`).join('') +
    `<div class="more it" style="--d:950ms">+ ${AGG.rest} more municipalities in Nigeria</div></div>`;
  const N = AGG.nga, S = AGG.ssa, Wd = AGG.world;
  h += `<div class="right"><div class="nat it" style="--d:1500ms">${tile('regional')}<h4>Nigeria</h4><div class="nt">${N.n} municipalities · ${ppl(N.pop)} people</div>${bar(N.shares)}<div class="fig2" style="grid-column:1/-1"><div><b>${t(N.wg)}</b>waste a year</div><div><b>${t(N.em)}</b>plastic emitted</div></div></div>`;
  const row = (name, v, n, b, d, j) => `<div class="r it" style="--d:${j}ms"><h5>${name}</h5><span class="v">${t(v)}</span><div class="hb"><i style="--w:${b / Wd.em * 100}%;--d:${j + 200}ms;background:${BURNC}"></i><i style="--w:${d / Wd.em * 100}%;--d:${j + 200}ms;background:${DEBC}"></i></div><div class="nt">${n}</div></div>`;
  h += `<div class="lad">${row('Nigeria', N.em, `${t(N.burn)} open burned · ${t(N.deb)} debris`, N.burn, N.deb, 2000)}<div class="ar it" style="--d:2500ms">↓ plus 50 more countries</div>` +
    `${row('Sub-Saharan Africa', S.em, S.n + ' countries', S.burn, S.deb, 2700)}<div class="ar it" style="--d:3200ms">↓ plus every other region</div>` +
    `${row('World', Wd.em, `plastic emitted in 2020: ${Math.round(Wd.burn / Wd.em * 100)}% open burned, ${Math.round(Wd.deb / Wd.em * 100)}% debris`, Wd.burn, Wd.deb, 3400)}</div></div>`;
  return h;
}

function lines() {
  const st = $('.stage'), agg = $('.agg'), old = agg.querySelector('.lines'); if (old) old.remove();
  if (cur !== 5 || innerWidth <= 640) return;
  const r0 = agg.getBoundingClientRect(), nat = agg.querySelector('.nat').getBoundingClientRect();
  let s = `<svg class="lines" width="${r0.width}" height="${r0.height}" aria-hidden="true">`;
  agg.querySelectorAll('.mun,.more').forEach((m, j) => { const r = m.getBoundingClientRect(), x0 = r.right - r0.left, y0 = r.top + r.height / 2 - r0.top, x1 = nat.left - r0.left, y1 = nat.top + nat.height / 2 - r0.top;
    s += `<path pathLength="1" d="M${x0} ${y0}C${x0 + 24} ${y0} ${x1 - 24} ${y1} ${x1} ${y1}" fill="none" stroke="#f6a542" stroke-width="2" style="--d:${1150 + j * 120}ms"/>`; });
  agg.insertAdjacentHTML('afterbegin', s + '</svg>');
  const L = agg.querySelector('.lines'); void L.getBoundingClientRect(); requestAnimationFrame(() => L.classList.add('on'));
}

// ---------------------------------------------------------------- panel
function panel(i) {
  const p = $('.panel'), sh = AGG.world.shares;
  let x = i ? `<div class="k"><b>${i}</b>Step ${i} of 5</div>` : `<div class="k">How SPOT works</div>`;
  x += `<h3>${TITLE[i]}</h3><p>${TEXT[i]}</p>`;
  if (i === 1 || i === 2) {
    const cells = Array.from({length: 100}, (_, j) => j < 12 ? `<i class="m" style="--d:${300 + j * 70}ms"></i>` : i === 2 ? `<i class="p" style="--d:${250 + (j - 12) * 14}ms"></i>` : '<i></i>').join('');
    x += i === 1 ? `<div><div class="big" data-count="12.2">0%</div><div class="mfn">of the world's population lives where waste has been measured</div></div>`
                 : `<div><div class="big">50,702</div><div class="mfn">municipalities, every one given predicted figures</div></div>`;
    x += `<div class="waf" aria-hidden="true">${cells}</div><div class="wl"><span><i style="background:var(--or)"></i>Measured: 12.2% of the world's population</span>${i === 2 ? '<span><i style="background:var(--blue)"></i>Predicted, with a range: everyone else</span>' : ''}</div>`;
  }
  if (i === 3) x += `<div class="mfn">Where the world's municipal waste goes, 2020</div><div class="sbar">${sh.map((v, j) => `<i style="width:${v}%;background:${COL[j]}" title="${FATE[j]} ${pct(v)}"></i>`).join('')}</div>
    <div class="sleg">${FATE.map((n, j) => `<span><i style="background:${COL[j]}"></i>${n}<b>${pct(sh[j])}</b></span>`).join('')}</div><div class="mfn">The arrows on the town use the same colours, widths by share.</div>`;
  if (i === 4) x += `<ol class="srcs">${SRC.map((v, j) => `<li>${j < 5 ? `<b class="no">${j + 1}</b>` : DEB()}<span><b>${v[2]}:</b> ${v[3][0].toLowerCase() + v[3].slice(1)}</span></li>`).join('')}</ol><div class="key"><i>${BURN()}Open burning</i><i>${DEB()}Debris</i></div>`;
  if (i === 5) x += `<div class="key"><i><span style="width:14px;height:10px;border-radius:2px;background:${BURNC}"></span>Open burned</i><i><span style="width:14px;height:10px;border-radius:2px;background:${DEBC}"></span>Debris</i></div><div class="mfn">Numbers from SPOT's 2020 release, means. Nigeria's municipalities add up exactly to its national total.</div>`;
  if (PAPER[i]) x += `<details><summary>In the paper's words</summary><p>${PAPER[i]}</p></details>`;
  if (i === 0) x += `<button class="start" type="button">Start with step 1</button>`;
  if (i === 5) x += `<button class="start" type="button">Back to the town</button>`;
  p.innerHTML = x; p.classList.remove('swap'); void p.offsetWidth; p.classList.add('swap');
  const b = p.querySelector('.start'); if (b) b.onclick = () => go(i === 0 ? 1 : 0);
  const c = p.querySelector('[data-count]');
  if (c) { const to = +c.dataset.count, t0 = performance.now() + 300, dur = reduced ? 0 : 1100;
    const tick = now => { const u = dur ? Math.max(0, Math.min(1, (now - t0) / dur)) : 1; c.textContent = (to * (1 - (1 - u) ** 3)).toFixed(1) + '%'; if (u < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick); }
}

// ---------------------------------------------------------------- camera and labels
function fit(r) {
  const st = $('.stage'), w = st.clientWidth, h = st.clientHeight, m = w < 600 ? 8 : 18;
  const k = Math.min((w - 2 * m) / (r[2] - r[0]), (h - 2 * m) / (r[3] - r[1]));
  return {k, tx: w / 2 - (r[0] + r[2]) / 2 * k, ty: h / 2 - (r[1] + r[3]) / 2 * k};
}
// the part of the town on screen, so the moving people and vehicles outside it can rest
function seen() { const st = $('.stage'); return [-V.tx / V.k, -V.ty / V.k, (st.clientWidth - V.tx) / V.k, (st.clientHeight - V.ty) / V.k]; }
function camera(now) {
  if (!svg || cur === 5) return;
  const was = V && seen();
  V = fit(RECT(W)[cur]);
  svg.classList.toggle('now', !!now); if (now) void svg.getBoundingClientRect();
  svg.style.transform = `translate(${V.tx}px,${V.ty}px) scale(${V.k})`;
  if (life) { const r = seen(); clearTimeout(lv);
    life.view(was && !now ? [Math.min(was[0], r[0]), Math.min(was[1], r[1]), Math.max(was[2], r[2]), Math.max(was[3], r[3])] : r);
    if (was && !now) lv = setTimeout(() => life.view(seen()), 1300); }
}
const scr = (p, q, z) => { const s = W.S(p, q, z || 0); return [s[0] * V.k + V.tx, s[1] * V.k + V.ty]; };
function placePin(d, P) {
  const st = $('.stage'), Wd = st.clientWidth, Hd = st.clientHeight, xy = scr(...P.at), lb = d.querySelector('.lab');
  d.style.left = xy[0] + 'px'; d.style.top = xy[1] + 'px';
  const lw = lb.offsetWidth, lh = lb.offsetHeight;
  if (P.tag) { lb.style.left = Math.max(4 - xy[0], Math.min(Wd - 4 - lw - xy[0], -lw / 2)) + 'px'; lb.style.top = (-lh / 2) + 'px'; return; }
  let [dx, dy] = P.d; if (Wd < 600) { dx *= d.classList.contains('cmp') ? .45 : .7; dy *= d.classList.contains('cmp') ? .45 : .7; }
  let lx = dx - (dx < 0 ? lw : 0), ly = dy - lh / 2;
  lx = Math.max(6 - xy[0], Math.min(Wd - 6 - lw - xy[0], lx)); ly = Math.max(6 - xy[1], Math.min(Hd - 6 - lh - xy[1], ly));
  lb.style.left = lx + 'px'; lb.style.top = ly + 'px';
  const ex = lx + (dx < 0 ? lw : 0), ey = ly + lh / 2, ld = d.querySelector('.ld');
  ld.style.width = Math.hypot(ex, ey) + 'px'; ld.style.transform = `rotate(${Math.atan2(ey, ex)}rad)`;
}
function showPins(list, t0) {
  const box = $('.pins'); box.innerHTML = ''; shown = [];
  list.forEach((P, j) => {
    const d = document.createElement('div'); d.className = 'pin' + (P.tag ? ' tag' : '');
    const cmp = P.c && $('.stage').clientWidth < 600; if (cmp) d.classList.add('cmp');
    d.innerHTML = `<div class="ld"></div><div class="dot"></div><div class="lab">${P.tag ? esc(P.tag) : cmp ? P.c : P.h}</div>`;
    box.appendChild(d); placePin(d, P); shown.push([d, P]);
    timers.push(setTimeout(() => d.classList.add('on'), reduced ? 0 : t0 + j * 260));
  });
}

// ---------------------------------------------------------------- steps
function go(i) {
  i = Math.max(0, Math.min(5, i)); if (i === cur || !W) return;
  const first = cur < 0;
  timers.forEach(clearTimeout); timers = [];
  root.classList.remove('go3', 'go4', 'go5');
  shown.forEach(([d]) => d.classList.remove('on'));
  cur = i; root.dataset.s = i;
  root.querySelectorAll('.dots li').forEach((li, j) => { li.className = j + 1 < i ? 'done' : j + 1 === i ? 'cur' : ''; li.querySelector('button').toggleAttribute('aria-current', j + 1 === i); });
  $('.back').disabled = i === 0;
  $('.next').textContent = i === 0 ? 'Start ›' : i === 5 ? 'Start again' : 'Next ›';
  panel(i);
  camera(first);
  if (life) { if (i === 5) timers.push(setTimeout(() => life.stop(), 900)); else life.start(); }
  const wait = first || reduced ? 0 : i === 5 ? 500 : 1150;
  timers.push(setTimeout(() => {
    if (i >= 3) root.classList.add('go' + i);
    if (i === 5) { lines(); return; }
    showPins(PINS()[i], i === 3 ? 1000 : 0);
  }, wait));
}

let rz;
new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => { if (!W) return; camera(true); shown.forEach(([d, P]) => placePin(d, P)); lines(); }, 120); }).observe(root);

build();
fetch(BASE + 'sprites.json').then(r => r.json()).then(sp => {
  SPR = sp; W = window.buildWorld(sp, {live: !!window.startLife});
  $('.cam').innerHTML = W.svg; svg = $('.cam svg');
  svg.setAttribute('width', W.w); svg.setAttribute('height', W.h); svg.setAttribute('aria-hidden', 'true');
  fx(); $('.agg').innerHTML = aggHTML();
  if (window.startLife) life = window.startLife(svg, W, {still: reduced});
  const s = /^#step-([0-5])$/.exec(location.hash); go(s ? +s[1] : 0);
  root.dataset.ready = 1;
}).catch(() => { $('.load').textContent = 'The drawing could not be loaded.'; });
})();
