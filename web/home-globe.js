'use strict';
// Homepage trial: globe, fire and litter. Built from the homepage-globe preview; the globe itself is the shared core (globe-core.js).
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const S = {fire: true, fstyle: 'blaze', smoke: 'thickdark', litter: true, amount: 'lively', drift: 'little', fireI: 50, litI: 50};
const amt = () => S.amount === 'calm' ? 0.45 : 1;
// the shared SPOT globe core (globe-core.js, also used by the globe page with facility layers): fire and smoke styles, litter sprites, intensity scale
const G = window.SPOTGlobe;
const {FIRE, FIRE_KEYS, SMOKE_ST, SPR_K, pickSpr, rnd, mult, drawFlames, TAU} = G;
// intensity sliders: 0 to 100 maps to x0.03 to x32 on a log scale (50 = x1). Every country is scaled alike, so they stay in proportion
const FI = () => mult(S.fireI), LI = () => mult(S.litI);
const fmtX = m => '×' + (m < 0.995 ? m.toFixed(2) : m < 9.95 ? m.toFixed(1).replace(/\.0$/, '') : Math.round(m));
const hooks = [];
const WORLD = {em: 53919536, rate: 53919536 / 31557600};
const SHORT = {COD: 'Dem. Rep. Congo', USA: 'United States', GBR: 'United Kingdom'};
const nm = r => SHORT[r.id] || r.name;
const mt = t => t >= 1e7 ? (t / 1e6).toFixed(1) + ' Mt' : t >= 1e6 ? (t / 1e6).toFixed(2) + ' Mt' : t >= 1e3 ? Math.round(t / 1e3).toLocaleString('en-GB') + ' kt' : Math.round(t) + ' t';
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ({1: 'st', 2: 'nd', 3: 'rd'}[n % 10] || 'th'));
const profile = r => '/?entity=' + encodeURIComponent(r.id) + '#country';
const ATLAS = new Image(); ATLAS.src = '/static/assets/globe/litter-atlas.png';

/* ---------- settings bar ---------- */
document.querySelectorAll('.seg').forEach(g => {
  const k = g.dataset.k, bs = [...g.querySelectorAll('button')];
  const mark = () => bs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === S[k])));
  bs.forEach(b => { b.onclick = () => { S[k] = b.dataset.v; mark(); hooks.forEach(f => f(k)); }; });
  mark();
});
$('o-fire').onchange = e => { S.fire = e.target.checked; hooks.forEach(f => f('fire')); };
if (matchMedia('(max-width: 899px)').matches) $('opts').open = false;
$('o-litter').onchange = e => { S.litter = e.target.checked; hooks.forEach(f => f('litter')); };
[['o-fi', 'fireI'], ['o-li', 'litI']].forEach(([id, k]) => {
  const el = $(id), out = $(id + '-v'), show = () => { out.textContent = fmtX(mult(S[k])); };
  el.value = S[k]; show();
  el.oninput = () => { S[k] = +el.value; show(); hooks.forEach(f => f(k)); };
});
hooks.push(k => {
  if (k !== 'fireI') return;
  const m = FI();
  $('fire-note').textContent = m < 0.97 ? 'About one small fire for every ' + (Math.round(75 / m) * 1000).toLocaleString('en-GB') + ' t burned' : m > 1.03 ? 'One fire for every 75,000 t burned, drawn bigger (' + fmtX(m) + ')' : 'One small fire for every 75,000 t burned';
});

/* ---------- litter flying off the globe and round the screen (only near the top of the litter slider) ---------- */
const BURST = G.burst({canvas: $('burst'), img: ATLAS, settings: S, reduce});
hooks.push(k => { if (k === 'litter' && !S.litter) BURST.clear(); });

/* ---------- live counter ---------- */
const t0 = performance.now(); let shownCount = '';
setInterval(() => { const s = Math.floor((performance.now() - t0) / 1000 * WORLD.rate).toLocaleString('en-GB') + ' t'; if (s !== shownCount) { shownCount = s; $('count').textContent = s; } }, 100);

const SM = () => SMOKE_ST[S.smoke] || SMOKE_ST.grey;

/* ---------- globe: the shared core, with this page's layout, readout and buttons ---------- */
function mountGlobe(geo, rows, ranks) {
  const sec = $('space'), cv = $('globe-cv'), msg = $('globe-msg'), facingEl = $('facing'), btn = $('g-pause'), resetBtn = $('g-reset');
  const fail = text => { msg.textContent = text; msg.hidden = false; cv.hidden = true; btn.hidden = true; resetBtn.hidden = true; };
  const head = r => `<b>${esc(nm(r))}</b>, ${esc(mt(r.em))} a year (${esc(ord(ranks.get(r.id)))} of ${rows.length})`;
  const link = r => `<a href="${esc(profile(r))}">Open profile</a>`;
  let api = null, MUNI = null, muniNext = null;
  const rowOf = new Map(rows.map(x => [x.id, x]));
  const kgp = v => v == null ? 'no data' : (v < 10 ? v.toFixed(1) : Math.round(v)) + ' kg';
  function muniReadout(h) {
    const r = rowOf.get(h.country), show = html => { facingEl.innerHTML = '<span class="k">Selected municipality</span>' + html + '<button type="button" id="unpin">Keep turning</button>'; $('unpin').onclick = () => api.select(null); };
    show('Loading its figures…');
    MUNI.row(h).then(s => {
      if (MUNI.current !== h) return;
      if (!s) { show('No figures for this municipality.'); return; }
      const where = [s.area && s.area !== s.name ? s.area : '', r ? nm(r) : ''].filter(Boolean).join(', ');
      show(`<b>${esc(s.name)}</b>${where ? ', ' + esc(where) : ''}: ${esc(mt(s.plas_em || 0))} a year, ${esc(kgp(s.plas_em_per_cap))} per person. ${esc(mt(s.plas_burn_em || 0))} open burned, ${esc(mt(s.plas_debris_em || 0))} released as debris.${r ? `<a href="${esc(profile(r))}">Open ${esc(nm(r))}'s profile</a>` : ''}`);
    }).catch(() => { if (MUNI.current === h) show('Its figures could not be loaded.'); });
  }
  api = G.mount({
    canvas: cv, stage: $('gstage'), observe: sec, labels: $('glabels'), geo, rows, settings: S, reduce, name: nm, atlas: '/static/assets/globe/litter-atlas.png', water: WATER_DATA || '/static/assets/map_water.json', outline: '/static/assets/globe/outline/',
    zoom: {min: 0.6, max: 10, wheel: 'pinch'}, spriteMax: 2.2,
    // wide: a huge globe looming in from the top right, clear of the copy; narrow: a big globe off to the right
    place(W, H) {
      if (sec.clientWidth >= 900) { const cw = Math.min(520, W * 0.42), r = H * 0.612; return {r, cx: Math.max(cw + r * 0.95, W - r * 0.38), cy: H * 0.22, labMin: cw + 24}; }
      return {r: W * 0.48, cx: W * 0.74, cy: H * 0.46, labMin: 40};
    },
    on: {
      fail,
      facing: r => { if (MUNI && MUNI.current) return; facingEl.innerHTML = `<span class="k">Facing you</span>${head(r)}: ${esc(mt(r.burn))} open burned, ${esc(mt(r.deb))} released as debris.${link(r)}`; },
      select: r => {
        const m = muniNext; muniNext = null; if (MUNI) MUNI.pick(m);
        if (m) { muniReadout(m); return; }
        if (!r) return;
        facingEl.innerHTML = `<span class="k">Selected</span>${head(r)}. 5–95%: ${esc(mt(r.lo))} to ${esc(mt(r.hi))}. ${esc(mt(r.burn))} open burned, ${esc(mt(r.deb))} released as debris.${link(r)}<button type="button" id="unpin">Keep turning</button>`;
        $('unpin').onclick = () => api.select(null);
      },
      free: b => { resetBtn.hidden = !b; },
      tile: th => { if (!MUNI) return false; muniNext = th.hit; api.select(api.byId.has(th.hit.country) ? th.hit.country : null); return true; },
      escape: BURST.add
    }
  });
  if (!api) return;
  msg.hidden = true;
  resetBtn.onclick = () => api.resetTurning();
  $('g-zin').onclick = () => api.zoomBy(1.6); $('g-zout').onclick = () => api.zoomBy(1 / 1.6);
  if (window.SPOTGlobeMunicipal) MUNI = SPOTGlobeMunicipal.auto(api, {countries: rows, minZoom: 2, mode: 'borders'});
  btn.onclick = () => { btn.textContent = api.pause() ? 'Play' : 'Pause'; };
  btn.textContent = api.paused ? 'Play' : 'Pause';
  hooks.push(k => api.refresh(k));
}

/* ---------- flow: litter, fire and smoke ---------- */
function mountFlow() {
  const stage = $('flow-stage'), cv = $('flow-cv'), ctx = cv.getContext('2d'), btn = $('f-pause');
  const BG = '#0b1522', EM = WORLD.em, PWG = 294240974;
  const SRC = [
    {k: 'uncollected', name: 'Uncollected waste', col: '#54A8C6', b: 32.074, d: 37.182},
    {k: 'disposal', name: 'Disposal', col: '#5F9A31', b: 22.864, d: 0.459},
    {k: 'litter', name: 'Litter', col: '#EA4F51', b: 0, d: 3.826},
    {k: 'collection', name: 'Collection', col: '#F29F10', b: 0, d: 2.042},
    {k: 'rejects', name: 'Recycling rejects', col: '#A98FB5', b: 0.642, d: 0.911}];
  const FATE = [{k: 'b', name: 'Open burned', col: '#F8941C', v: 55.58, t: 29971427}, {k: 'd', name: 'Released as debris', col: '#698DBF', v: 44.42, t: 23948109}];
  const LINKS = [];
  SRC.forEach(s => { if (s.b) LINKS.push({s, f: FATE[0], v: s.b}); if (s.d) LINKS.push({s, f: FATE[1], v: s.d}); });
  const PER_S = EM / 20000 / 60;
  let L = null, parts = [], embers = [], smoke = [], raf = 0, last = 0, paused = reduce, inView = true, clock = 0, eAcc = 0, sAcc = 0;
  const acc = new Map();
  function layout() {
    const W = stage.clientWidth, H = stage.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const wide = W >= 760, top = wide ? 54 : 40, bot = H - (wide ? 76 : 70), bw = 14;
    const xA = 24, xB = Math.round(W * (wide ? 0.4 : 0.36)), xC = Math.round(W * (wide ? 0.64 : 0.62));
    const gap = 6, scale = (bot - top - gap * (SRC.length - 1)) / 100;
    let y = top;
    SRC.forEach(s => { s.y0 = y; s.h = Math.max(2, (s.b + s.d) * scale); s.y1 = y + s.h; y = s.y1 + gap; s.ob = s.y0; });
    const fs = (bot - top - 12) / 100; y = top;
    FATE.forEach(f => { f.y0 = y; f.h = f.v * fs; f.y1 = y + f.h; y = f.y1 + 12; f.ib = f.y0; });
    LINKS.forEach(l => { const k = l.s.h / (l.s.b + l.s.d); l.sy = l.s.ob; l.sh = l.v * k; l.s.ob += l.sh; l.fy = l.f.ib; l.fh = l.v * fs; l.f.ib += l.fh; });
    const lh = wide ? 54 : 34, slots = SRC.map(s => ({s, want: (s.y0 + s.y1) / 2, h: lh}));
    let yy = top; slots.forEach(o => { o.y = Math.max(o.want - o.h / 2, yy); yy = o.y + o.h + 6; });
    yy = bot; [...slots].reverse().forEach(o => { if (o.y + o.h > yy) o.y = yy - o.h; yy = o.y - 6; });
    const zx0 = xC + bw, zx1 = W - 12, fw = Math.min(wide ? 180 : 84, (zx1 - zx0) * 0.62);
    const fire = {x0: zx0 + (wide ? 26 : 12), x1: zx0 + (wide ? 26 : 12) + fw, y: FATE[0].y0 + FATE[0].h * 0.8};
    const nt = wide ? 7 : 4, th = wide ? 84 : 56;
    fire.tongues = Array.from({length: nt}, (_, i) => { const u = (i + 0.5) / nt; return {x: fire.x0 + u * fw, w: fw / nt * rnd(1.6, 1.9), h: th * (0.5 + 0.5 * Math.sin(u * Math.PI)) * rnd(0.85, 1.1), ph: rnd(0, 6.283), boost: 0}; });
    fire.top = fire.y - th; fire.th = th;
    const burnSrc = SRC.filter(s => s.b > 0); fire.pile = Array.from({length: wide ? 16 : 9}, () => { let u = Math.random() * burnSrc.reduce((t, s) => t + s.b, 0), src = burnSrc[0]; for (const s of burnSrc) { u -= s.b; if (u <= 0) { src = s; break; } } return {x: rnd(fire.x0 - 2, fire.x1 + 2), y: fire.y + rnd(0, 5), col: src.col, r: (wide ? 3.3 : 2.7) * rnd(0.9, 1.2)}; });
    L = {W, H, dpr, wide, top, bot, bw, xA, xB, xC, slots, segH: (bot - top) * EM / PWG, ground: H - 34, zx0, zx1, landEnd: zx0 + (zx1 - zx0) * 0.46, fire, spr: wide ? 13 : 10};
  }
  const bez = (p0, p1, t) => { const mx = (p0[0] + p1[0]) / 2, u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * mx + 3 * u * t * t * mx + t * t * t * p1[0], u * u * u * p0[1] + 3 * u * u * t * p0[1] + 3 * u * t * t * p1[1] + t * t * t * p1[1]]; };
  function spawn(l) {
    const off = Math.random(), idx = pickSpr();
    parts.push({l, off, ph: L.wide ? 0 : 1, t: 0, r: (L.wide ? 3.3 : 2.7) * rnd(0.85, 1.15), ya: L.top + (l.sy + off * l.sh - L.top) / (L.bot - L.top) * L.segH, d0: rnd(1.6, 2.1), d1: rnd(2.4, 3.1), x: 0, y: 0, vx: 0, vy: 0, rest: 0, idx, rot: rnd(0, 6.283), vr: rnd(-2.5, 2.5), sz: L.spr * rnd(0.85, 1.2) * SPR_K[idx]});
  }
  function ember(x, y) { embers.push({x, y, vx: rnd(-12, 12), vy: -rnd(50, 95), age: 0, life: rnd(0.7, 1.3), r: rnd(1.5, 2.4)}); }
  function puff(x, y) { const st = SM(); if (!st.rate) return; smoke.push({x, y, vx: rnd(8, 20) * st.fside, vy: -rnd(16, 28) * st.fup, age: 0, life: rnd(st.life[0], st.life[1]) * 1.25, sz: (L.wide ? rnd(9, 14) : rnd(6, 10)) * st.size, g: rnd(st.c1[0], st.c1[1]) * 255}); }
  function update(dt) {
    clock += dt;
    const A = amt(), F = L.fire;
    LINKS.forEach(l => { const a = (acc.get(l) || 0) + dt * PER_S * l.v / 100; let n = Math.floor(a); acc.set(l, a - n); while (n-- > 0) spawn(l); });
    eAcc += dt * 7 * A; while (eAcc >= 1) { eAcc -= 1; ember(rnd(F.x0 + 6, F.x1 - 6), F.y - rnd(20, 50)); }
    sAcc += dt * 3.4 * A * SM().rate; while (sAcc >= 1) { sAcc -= 1; puff(rnd(F.x0 + 10, F.x1 - 10), F.top + rnd(-4, 14)); }
    F.tongues.forEach(t => { t.boost *= Math.exp(-2.5 * dt); });
    for (const p of parts) {
      const l = p.l; p.rot += p.vr * dt;
      if (p.ph === 0) { p.t += dt / p.d0; [p.x, p.y] = bez([L.xA + L.bw, p.ya], [L.xB, l.sy + p.off * l.sh], Math.min(1, p.t)); if (p.t >= 1) { p.ph = 1; p.t = 0; } }
      else if (p.ph === 1) { p.t += dt / p.d1; [p.x, p.y] = bez([L.xB + L.bw, l.sy + p.off * l.sh], [L.xC, l.fy + p.off * l.fh], Math.min(1, p.t)); if (p.t >= 1) { p.ph = 2; p.t = 0; p.x = L.xC + L.bw; p.sx = p.x; p.sy = p.y; if (l.f.k === 'b') { p.tx = rnd(F.x0, F.x1); } else { p.vx = rnd(40, 50 + (L.zx1 - L.zx0) * 0.75); p.vy = rnd(-40, 10); } } }
      else if (l.f.k === 'b') { p.t += dt / 0.8; const u = Math.min(1, p.t); p.x = p.sx + (p.tx - p.sx) * u; p.y = p.sy + (F.y - p.sy) * u - Math.sin(u * Math.PI) * 18; if (u >= 1) { p.dead = true; if (S.fire) { let nb = F.tongues[0]; F.tongues.forEach(t => { if (Math.abs(t.x - p.x) < Math.abs(nb.x - p.x)) nb = t; }); nb.boost = Math.min(0.6, nb.boost + 0.3); ember(p.x, F.y - 20); if (Math.random() < 0.25 * A) puff(p.x, F.top + 6); } } }
      else if (!p.rest) { p.vy += 300 * dt; p.x = Math.min(L.zx1 - 6, p.x + p.vx * dt); p.y += p.vy * dt; const gy = p.x < L.landEnd ? L.ground - 1 : L.ground + 3; if (p.y >= gy - p.sz * 0.3) { p.y = gy - p.sz * 0.3 - rnd(0, 3); p.rest = 0.001; p.water = p.x >= L.landEnd; p.vr = 0; p.by = p.y; } }
      else { p.rest += dt; if (p.water) { p.x = Math.min(L.zx1 - 6, p.x + 5 * dt); p.y = p.by + Math.sin(clock * 2.2 + p.off * 9) * 1.6; p.rot = Math.sin(clock * 1.7 + p.off * 7) * 0.25; } if (p.rest > 6) p.dead = true; }
    }
    parts = parts.filter(p => !p.dead);
    for (const e of embers) { e.age += dt; e.x += e.vx * dt; e.y += e.vy * dt; }
    embers = embers.filter(e => e.age < e.life);
    for (const s of smoke) { s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; }
    smoke = smoke.filter(s => s.age < s.life && s.y > -40);
    if (!S.fire) { embers.length = 0; smoke.length = 0; }
    smoke = smoke.filter(s => s.y > -60);
  }
  function text(str, x, y, font, color, align) { ctx.font = font; ctx.textAlign = align || 'left'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = BG; ctx.strokeText(str, x, y); ctx.fillStyle = color; ctx.fillText(str, x, y); }
  function ribbon(x0, y0, h0, x1, y1, h1, fill) { const mx = (x0 + x1) / 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(mx, y0, mx, y1, x1, y1); ctx.lineTo(x1, y1 + h1); ctx.bezierCurveTo(mx, y1 + h1, mx, y0 + h0, x0, y0 + h0); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
  function draw() {
    const {W, H, dpr, wide, top, bot, bw, xA, xB, xC} = L, F = L.fire;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    if (wide) {
      ribbon(xA + bw, top, L.segH, xB, top, bot - top, 'rgba(255,255,255,.05)');
      ctx.fillStyle = '#2c3e53'; ctx.fillRect(xA, top, bw, bot - top);
      ctx.fillStyle = '#e9eef3'; ctx.fillRect(xA, top, bw, L.segH);
      text('Plastic waste generated, 294 Mt', xA, top - 22, '600 14px Poppins, sans-serif', '#fff');
      text('53.9 Mt emitted (18%)', xA + bw + 10, top + 18, '600 13px Poppins, sans-serif', '#fff');
      text('240 Mt not emitted (82%)', xA + bw + 10, bot - 10, '500 13px Poppins, sans-serif', '#b4c2d1');
      text('Collected and managed, or retained at disposal sites', xA + bw + 10, bot + 10, '400 12px Poppins, sans-serif', '#b4c2d1');
      text('Emission sources', xB + bw, top - 22, '600 14px Poppins, sans-serif', '#fff', 'right');
    }
    LINKS.forEach(l => ribbon(xB + bw, l.sy, l.sh, xC, l.fy, l.fh, l.f.k === 'b' ? 'rgba(248,148,28,.2)' : 'rgba(105,141,191,.26)'));
    SRC.forEach(s => { ctx.fillStyle = s.col; ctx.fillRect(xB, s.y0, bw, s.h); });
    FATE.forEach(f => { ctx.fillStyle = f.col; ctx.fillRect(xC, f.y0, bw, f.h); });
    // land and water
    const g = L.ground;
    ctx.fillStyle = '#3d6a32'; ctx.fillRect(L.zx0 + 6, g, L.landEnd - L.zx0 - 6, 9); ctx.fillStyle = '#5D9844'; ctx.fillRect(L.zx0 + 6, g, L.landEnd - L.zx0 - 6, 2);
    ctx.fillStyle = '#17508f'; ctx.fillRect(L.landEnd, g + 2, L.zx1 - L.landEnd, 7);
    ctx.strokeStyle = '#58A9DC'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let x = L.landEnd; x <= L.zx1; x += 4) { const yv = g + 2 + Math.sin(x * 0.12 + clock * 2) * 1.4; x === L.landEnd ? ctx.moveTo(x, yv) : ctx.lineTo(x, yv); }
    ctx.stroke();
    text('Land and water', L.zx1, g + 26, '500 12px Poppins, sans-serif', '#b4c2d1', 'right');
    // smoke as flat grey puffs, then clean flames on a burning heap of litter
    { const st = SM(), c0 = st.c0 * 255;
      for (const s of smoke) {
        const t = s.age / s.life, z = s.sz * (1 + st.grow * 0.85 * t), m = Math.min(1, t * 2.2), gv = c0 + (s.g - c0) * m;
        ctx.globalAlpha = Math.min(1, st.alpha * 1.3) * Math.min(1, t / 0.12) * Math.pow(1 - t, 1.3);
        const col = `rgb(${gv | 0},${(gv + 6) | 0},${(gv + 14) | 0})`;
        if (st.edge < 0.5) { const gr = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, z); gr.addColorStop(0, col); gr.addColorStop(1, `rgba(${gv | 0},${(gv + 6) | 0},${(gv + 14) | 0},0)`); ctx.fillStyle = gr; }
        else ctx.fillStyle = col;
        ctx.beginPath();
        if (st.shape) { [[0, 0.1, 0.6], [-0.46, 0.22, 0.4], [0.46, 0.2, 0.44], [-0.1, -0.26, 0.44]].forEach(([ox, oy, r]) => { ctx.moveTo(s.x + ox * z + r * z, s.y + oy * z); ctx.arc(s.x + ox * z, s.y + oy * z, r * z, 0, TAU); }); }
        else ctx.arc(s.x, s.y, z, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (S.fire) {
      ctx.fillStyle = '#1a222c'; ctx.beginPath(); ctx.ellipse((F.x0 + F.x1) / 2, F.y + 7, (F.x1 - F.x0) / 2 + 14, 7, 0, 0, 6.283); ctx.fill();
      if (S.fstyle === 'tongues') drawFlames(ctx, F.y + 2, F.tongues.map(t => { const h = t.h * (0.82 + 0.1 * Math.sin(clock * 7.3 + t.ph) + 0.08 * Math.sin(clock * 17.1 + t.ph * 1.9)) * (1 + t.boost); return [t.x, t.w * (0.95 + 0.05 * Math.sin(clock * 11 + t.ph)), h, Math.sin(clock * 4.3 + t.ph) * 0.15 * h]; }));
      else {
        const FS = FIRE[S.fstyle], fw = F.x1 - F.x0, cx = (F.x0 + F.x1) / 2, P = clock * FS.rate;
        [[-0.3, 0.7, 0.37], [0.31, 0.8, 0.71], [0, 1.12, 0]].forEach(([ox, kh, sd]) => {
          const ux = cx + ox * fw; let nb = F.tongues[0]; F.tongues.forEach(t => { if (Math.abs(t.x - ux) < Math.abs(nb.x - ux)) nb = t; });
          const hh = F.th * kh * (1 + 0.7 * nb.boost);
          FS.draw(ctx, ux, F.y + 2, F.th * kh * FS.w * 1.25, hh, (P + sd) % 1, 0, BG);
        });
      }
      for (const e of embers) { const t = e.age / e.life; ctx.globalAlpha = 1 - t; ctx.fillStyle = t < 0.5 ? '#F3CE2F' : '#F8941C'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 6.283); ctx.fill(); }
      ctx.globalAlpha = 1;
      for (const q of F.pile) { ctx.fillStyle = q.col; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.fill(); }
    }
    // plastic as plain dots in the colour of the source they came from
    for (const p of parts) {
      const a = p.rest > 5 ? Math.max(0, 6 - p.rest) : p.ph === 2 && p.l.f.k === 'b' ? 1 - Math.max(0, p.t - 0.7) / 0.3 : 1;
      if (a <= 0) continue;
      ctx.globalAlpha = a; ctx.fillStyle = p.l.s.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1;
    // labels
    L.slots.forEach(o => {
      const s = o.s, cy = o.y + o.h / 2, share = s.b + s.d;
      ctx.strokeStyle = '#5d6f84'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(xB - 8, cy); ctx.lineTo(xB - 2, o.want); ctx.stroke();
      const val = mt(EM * share / 100), pct = (share >= 10 ? Math.round(share) : share.toFixed(1)) + '%';
      if (wide) {
        const line2 = val + ', ' + pct;
        text(s.name, xB - 12, cy - 3, '600 14px Poppins, sans-serif', '#fff', 'right');
        text(line2, xB - 12, cy + 15, '500 13px Poppins, sans-serif', '#b4c2d1', 'right');
        ctx.font = '600 14px Poppins, sans-serif'; let tw = ctx.measureText(s.name).width; ctx.font = '500 13px Poppins, sans-serif'; tw = Math.max(tw, ctx.measureText(line2).width);
      } else {
        text(s.name === 'Recycling rejects' ? 'Rejects' : s.name === 'Uncollected waste' ? 'Uncollected' : s.name, xB - 10, cy - 1, '600 13px Poppins, sans-serif', '#fff', 'right');
        text(pct, xB - 10, cy + 14, '500 12px Poppins, sans-serif', '#b4c2d1', 'right');
      }
    });
    FATE.forEach(f => {
      const cy = (f.y0 + f.y1) / 2;
      // on narrow screens a long name goes on two lines so it stays clear of the source labels
      const font = '700 ' + (wide ? 16 : 14) + 'px Poppins, sans-serif', sp = f.name.indexOf(' ');
      ctx.font = font;
      const lines = !wide && sp > 0 && ctx.measureText(f.name).width > xC - xB - bw - 10 ? [f.name.slice(0, sp), f.name.slice(sp + 1)] : [f.name];
      lines.forEach((s, k) => text(s, xC - 10, cy - 4 - (lines.length - 1 - k) * 16, font, '#fff', 'right'));
      text(mt(f.t) + ', ' + Math.round(f.v) + '%', xC - 10, cy + 15, '500 13px Poppins, sans-serif', '#b4c2d1', 'right');
    });
  }
  function frame(t) { raf = 0; const dt = Math.min(0.05, (t - last) / 1000); last = t; update(dt); draw(); if (!paused && inView && !document.hidden) raf = requestAnimationFrame(frame); }
  function kick() { if (!raf && !paused && inView && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function still() { for (let k = 0; k < 170; k++) update(0.05); draw(); }
  layout();
  new ResizeObserver(() => { layout(); parts = []; embers = []; smoke = []; for (let k = 0; k < 160; k++) update(0.05); draw(); }).observe(stage);
  new IntersectionObserver(es => { inView = es[0].isIntersecting; kick(); }, {threshold: 0.02}).observe(stage);
  document.addEventListener('visibilitychange', kick);
  btn.onclick = () => { paused = !paused; btn.textContent = paused ? 'Play' : 'Pause'; kick(); };
  btn.textContent = paused ? 'Play' : 'Pause';
  ATLAS.addEventListener('load', () => { if (L) draw(); });
  hooks.push(() => { if (paused) still(); });
  if (!paused) kick();
}

/* ---------- drifting litter behind the page ---------- */
function mountDrift() {
  const cv = $('drift'), ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, items = [], raf = 0, last = 0, clock = 0;
  const want = () => { if (reduce) return 0; const m = LI(); return Math.round(({off: 0, little: 4, more: 9})[S.drift] * (m < 1 ? m : Math.sqrt(m))); };
  function resize() { W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  function make(spread) { const idx = [0, 1, 2, 3, 4, 5, 7][(Math.random() * 7) | 0]; return {idx, s: rnd(26, 44) * SPR_K[idx], x: spread ? rnd(0, W) : -rnd(60, W * 0.7), y: rnd(60, H - 60), vx: rnd(14, 34), ph: rnd(0, 6.283), rot: rnd(0, 6.283), vr: rnd(-0.5, 0.5), a: rnd(0.5, 0.72)}; }
  function sync() { const n = want(); while (items.length < n) items.push(make(true)); items.length = n; if (!n) ctx.clearRect(0, 0, cv.width, cv.height); kick(); }
  function frame(t) {
    raf = 0; const dt = Math.min(0.05, (t - last) / 1000); last = t; clock += dt;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    const ok = ATLAS.complete && ATLAS.naturalWidth;
    items.forEach((p, i) => {
      const gust = 1 + 0.45 * Math.sin(clock * 0.31 + p.ph);
      p.x += p.vx * gust * dt; p.y += (Math.sin(clock * 0.7 + p.ph) * 11 + Math.sin(clock * 0.23 + p.ph * 2) * 6) * dt; p.rot += p.vr * gust * dt;
      if (p.x > W + 70 || p.y < -70 || p.y > H + 70) items[i] = make(false);
      if (!ok) return;
      const c = Math.cos(p.rot) * dpr, s = Math.sin(p.rot) * dpr;
      ctx.globalAlpha = p.a; ctx.setTransform(c, s, -s, c, p.x * dpr, p.y * dpr);
      ctx.drawImage(ATLAS, (p.idx % 4) * 128, (p.idx >> 2) * 128, 128, 128, -p.s / 2, -p.s / 2, p.s, p.s);
    });
    ctx.globalAlpha = 1;
    if (items.length && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf && items.length && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  addEventListener('resize', resize); document.addEventListener('visibilitychange', kick);
  hooks.push(k => { if (k === 'drift' || k === 'litI') sync(); });
  resize(); sync();
}

let WATER_DATA = null;
const fontsReady = (document.fonts && document.fonts.load) ? Promise.all([document.fonts.load('600 14px Poppins'), document.fonts.load('700 15px Poppins')]).catch(() => null) : Promise.resolve();
fontsReady.then(() => { try { mountFlow(); } catch (e) { console.error(e); } });
try { mountDrift(); } catch (e) { console.error(e); }
// the site's own release values and world outline (the same Natural Earth outline as the 3D skyline)
const api = path => fetch(path, {headers: {Accept: 'application/json'}}).then(r => { if (!r.ok) throw new Error(r.status + ' for ' + path); return r.json(); });
const values = metric => api('/api/values?' + new URLSearchParams({level: 'national', family: 'outputs', metric}));
const WATER = api('/static/assets/map_water.json').catch(() => null);
Promise.all([api('/static/assets/home_world.json'), values('plas_em'), values('plas_burn_em'), values('plas_debris_em'), WATER]).then(([geo, em, burned, debris, water]) => {
  WATER_DATA = water;
  const burnOf = new Map(burned.rows.map(r => [r.id, r.v.mean])), debOf = new Map(debris.rows.map(r => [r.id, r.v.mean])), fin = Number.isFinite;
  const rows = em.rows.filter(r => fin(r.v.mean)).map(r => {
    const at = geo.labels[r.id] || [];
    return {id: r.id, name: r.name, reg: r.region, em: r.v.mean, lo: r.v.p5, hi: r.v.p95, burn: fin(burnOf.get(r.id)) ? burnOf.get(r.id) : 0, deb: fin(debOf.get(r.id)) ? debOf.get(r.id) : 0, lon: fin(at[0]) ? at[0] : null, lat: fin(at[1]) ? at[1] : null};
  });
  const ranks = new Map([...rows].sort((a, b) => b.em - a.em).map((x, k) => [x.id, k + 1]));
  // a few outline shapes (Antarctica, small southern islands, disputed areas) have no country id: give them one so they paint as land
  geo.features.forEach((f, i) => { if (typeof f.properties.id !== 'string') f.properties.id = '_' + i; });
  try { mountGlobe(geo, rows, ranks); } catch (e) { console.error(e); $('globe-msg').textContent = 'The globe could not start (' + e.message + ').'; $('globe-msg').hidden = false; }
}).catch(err => { $('globe-msg').textContent = 'The data files did not load (' + err.message + ').'; });
}
