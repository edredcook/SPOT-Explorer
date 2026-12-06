/* How SPOT works: the animated Methods figure. Built from the methods-graphic preview (project files) by tools/build_methods_page.py. */
{
const STEPS = [{"short": "Data", "title": "Obtain, clean and harmonise municipal waste data", "dur": 12400, "text": "Activity data from four global and two national waste management databases were checked for errors, harmonised to a consistent basis and corrected where needed. The result is the first quality-controlled, city-level solid waste database with worldwide coverage, representing 12.2% of the world's population across every World Bank income group. It is the measured starting point for every municipality in the model.", "cues": [[0, "num1", "pop"], [250, "txt1", "up"], [600, "s1city", "pop"], [850, "s1pie", "spin"], [1250, "s1link", "left"], [1450, "s1tree", "left"], [1900, "pA1", "pop"], [2150, "pA2", "pop"], [2400, "pAc", "up"], [2800, "pR1", "right"], [3100, "pB", "pop"], [3300, "pBs", "show"], [3600, "pBf1", "pop"], [4300, "pBf2", "pop"], [4700, "pBs", "out"], [4800, "pBc", "up"], [5200, "pBf1", "out"], [5250, "pBt1", "pop"], [5450, "pBf2", "out"], [5500, "pBt2", "pop"], [5900, "pR2", "right"], [6200, "pC", "pop"], [6500, "pCm1", "pop"], [6660, "pCm2", "pop"], [6820, "pCm3", "pop"], [6980, "pCm4", "pop"], [7400, "pCm1", "dim"], [7480, "pCu1", "right"], [7620, "pCm2", "dim"], [7700, "pCu2", "right"], [7840, "pCm3", "dim"], [7920, "pCu3", "right"], [8000, "pCc", "up"], [8060, "pCm4", "dim"], [8140, "pCu4", "right"], [8500, "pR3", "right"], [8800, "pD", "pop"], [9100, "pDc", "up"], [9400, "pDp", "up"], [10500, "leg_meth", "up"], [10500, "legdots", "up"]], "timed": [{"k": "scan", "g": "pBs", "t": 3300, "dur": 1400, "y0": 0, "y1": 36}, {"k": "count", "g": "pDp", "t": 9400, "dur": 1300, "to": 12.2}, {"k": "draw", "g": "pF", "t": 10000, "dur": 1100, "rev": false, "mask": ".feedm"}, {"k": "pulse", "g": "ground", "t": 11000, "dur": 1600}, {"k": "dots", "g": "dA1", "t": 10450, "dur": 1800, "d": "M46 212C20 290 5 420 6 540C7 600 12 632 30 652"}, {"k": "legbox", "g": "legbg", "t": 10500, "dur": 22969, "keys": [[0, 10500, 0.245], [2, 1100, 0.425], [3, 1769, 1]]}]}, {"short": "Predict", "title": "Predict waste data for every municipality", "dur": 7600, "text": "Quantile regression random forest models use national and sub-national socio-economic indicators to predict waste management data, with their uncertainty, for all 50,702 municipalities in the world.", "cues": [[0, "num2", "pop"], [250, "txt2", "up"], [1100, "s2left", "pop"], [1400, "s2right", "pop"], [2000, "s2brain", "pop"], [2700, "s2roots", "grow"], [3300, "s2ppl", "pop"]], "timed": [{"k": "dots", "g": "dA2", "t": 6300, "dur": 1000, "d": "M434 716C470 738 556 734 598 690"}]}, {"short": "Flows", "title": "Trace the waste with probabilistic material flow analysis", "dur": 11000, "text": "A Monte Carlo material flow analysis (5,000 iterations) maps municipal solid waste and its plastic through 81 processes after use, from generation and collection to sorting, recycling, recovery and disposal, for each municipality.", "cues": [[0, "num3", "pop"], [250, "txt3", "up"], [1000, "flowf", "up"], [1000, "flowr", "up"], [1100, "leg_flow", "up"], [1200, "flowhead", "up"], [1600, "dt_msw_generation", "pop"], [2143, "lab_msw_generation", "grow2"], [2400, "dt_collection_system", "pop"], [3032, "lab_collection_system", "grow2"], [3200, "dt_formal_collection_for_re", "pop"], [3786, "lab_formal_collection_for_re", "grow2"], [4000, "dt_informal_collection_for_", "pop"], [4781, "lab_informal_collection_for_", "grow2"], [4800, "dt_sorting_reprocessing", "pop"], [5515, "lab_sorting_reprocessing", "grow2"], [5600, "dt_incineration", "pop"], [6166, "lab_incineration", "grow2"], [6400, "dt_other_recovery", "pop"], [7032, "lab_other_recovery", "grow2"], [7200, "dt_controlled_disposal", "pop"], [7672, "lab_controlled_disposal", "grow2"], [8000, "dt_street_sweeping", "pop"], [8729, "lab_street_sweeping", "grow2"]], "timed": [{"k": "dots", "g": "dA3", "t": 9600, "dur": 1100, "d": "M904 626C926 566 872 536 826 466"}, {"k": "draw", "g": "ld_msw_generation", "t": 1760, "dur": 443, "rev": true}, {"k": "draw", "g": "ld_collection_system", "t": 2560, "dur": 532, "rev": true}, {"k": "draw", "g": "ld_formal_collection_for_re", "t": 3360, "dur": 486, "rev": true}, {"k": "draw", "g": "ld_informal_collection_for_", "t": 4160, "dur": 681, "rev": true}, {"k": "draw", "g": "ld_sorting_reprocessing", "t": 4960, "dur": 615, "rev": true}, {"k": "draw", "g": "ld_incineration", "t": 5760, "dur": 466, "rev": true}, {"k": "draw", "g": "ld_other_recovery", "t": 6560, "dur": 532, "rev": true}, {"k": "draw", "g": "ld_controlled_disposal", "t": 7360, "dur": 372, "rev": true}, {"k": "draw", "g": "ld_street_sweeping", "t": 8160, "dur": 629, "rev": true}]}, {"short": "Emissions", "title": "Estimate emissions from five sources", "dur": 10400, "text": "Sub-models estimate the plastic that escapes from uncollected waste, littering, the collection system, uncontrolled disposal, and rejects from sorting and reprocessing. They use data on behaviour, material value, socio-economic development, population density and waste management performance, and split emissions into open burning and debris.", "cues": [[0, "num4", "pop"], [250, "txt4", "up"], [1000, "dt_uncollected_waste", "pop"], [1569, "lab_uncollected_waste", "grow2"], [1769, "ico_uncollected_waste", "pop"], [1769, "leg_src", "up"], [1900, "fire1", "ign"], [2200, "emit1", "up"], [2200, "leg_burn", "up"], [2400, "deb1", "pop"], [2400, "leg_deb", "up"], [2700, "dt_littering", "pop"], [3216, "lab_littering", "grow2"], [3416, "ico_littering", "pop"], [3600, "deb3", "pop"], [3800, "litterbits", "pop"], [4400, "lab_collection_system", "flash"], [4400, "ico_collection_system", "pop"], [4600, "deb2", "pop"], [5100, "dt_uncontrolled_disposal", "pop"], [5675, "lab_uncontrolled_disposal", "grow2"], [5875, "ico_uncontrolled_disposal", "pop"], [6000, "fire3", "ign"], [6300, "emit3", "up"], [6500, "deb5", "pop"], [6900, "dt_sorting_rejects", "pop"], [7438, "lab_sorting_rejects", "grow2"], [7638, "ico_sorting_rejects", "pop"], [7800, "fire2", "ign"], [8100, "emit2", "up"], [8300, "deb4", "pop"]], "timed": [{"k": "dots", "g": "dA4", "t": 7900, "dur": 2300, "d": "M1004 386C1086 330 1094 150 1066 72C1046 22 1000 12 940 12L812 13C772 14 752 26 744 44"}, {"k": "draw", "g": "ld_uncollected_waste", "t": 1160, "dur": 469, "rev": true}, {"k": "draw", "g": "ld_littering", "t": 2860, "dur": 416, "rev": true}, {"k": "draw", "g": "ld_uncontrolled_disposal", "t": 5260, "dur": 475, "rev": true}, {"k": "draw", "g": "ld_sorting_rejects", "t": 7060, "dur": 438, "rev": true}]}, {"short": "Aggregate", "title": "Add up to national, regional and global inventories", "dur": 20200, "text": "Municipal flows and their uncertainty are added up to the national scale, in line with reporting for SDG indicator 11.6.1, then to regional and global scales. For 2020 the inventory comes to 52.1 Mt of macroplastic emissions: 57% open burned and 43% debris. The globe at the end is SPOT\u2019s own spinning globe, with fires and litter for each country.", "cues": [[0, "num5", "pop"], [250, "txt5", "up"], [800, "tagMun", "pop"], [2700, "ct0", "fly"], [3050, "ct1", "fly"], [3400, "ct2", "fly"], [3750, "ct3", "fly"], [4300, "plus", "pop"], [4700, "tagCountry", "pop"], [5100, "dt_correction_for_rurality", "pop"], [5700, "lab_correction_for_rurality", "grow2"], [7500, "regional", "rise"], [8300, "tagRegional", "pop"], [8700, "bua", "rise"], [10500, "globe", "spin"], [11200, "tagGlobal", "pop"]], "timed": [{"k": "unf", "g": "beamC", "t": 1200, "dur": 1400, "A": [468.17, 345.5], "B": [783.84, 421.61], "v": [0.32000000000005, -95.06]}, {"k": "unf", "g": "beamR", "t": 6200, "dur": 1200, "A": [741.2, 226.63], "B": [796.15, 239.23], "v": [-12.3599999999999, -62.30000000000001]}, {"k": "unf", "g": "beamG", "t": 9300, "dur": 1100, "A": [762.68, 117.05], "B": [915.62, 131.19], "v": [42.54000000000008, -33.19]}, {"k": "draw", "g": "ld_correction_for_rurality", "t": 5260, "dur": 500, "rev": true}], "finale": {"t": 12000, "grow": 1500, "hold": 5600, "shrink": 1500}}];
const CFG = {"river": {"d": "M452.64 350.1C452.64 350.1 467.7 387.27 498.54 399.33C517.07 406.58 603.66 433.76 594.71 464.55C593.45 468.9 592.37 473.61 582.47 477.88C561.96 486.73 562.65 513.62 561.98 515.21L564.47 550.44L512.29 574.44L511.04 537.05C511.23 533.27 527.92 525.72 534.72 486.05C538.02 466.83 570.89 465.75 566.11 453.81C557.41 432.11 507.52 421.28 503.6 419.63C497.53 417.07 493.66 415.92 465.49 418.38C448.83 419.84 420.18 420.12 399.46 414.21C378.73 408.3 355.0 384.73 345.17 383.99L364.89 377.76C364.89 377.76 388.92 395.39 406.43 402.73C423.45 409.86 454.66 407.41 473.78 405.05C474.4 404.97 474.63 404.19 474.14 403.8C467.94 399.02 441.66 377.65 436.13 355.36L452.64 350.1", "bridge": "512,470 560,452 566,492 518,510"}, "ground": "M265.45 549.29L57.11 477.26C55.73 476.79 55.74 474.84 57.11 474.37L129.06 451.76L467.22 345.51C467.53 345.4 467.87 345.4 468.18 345.5L667.63 393.01L782.71 420.42C784.07 420.85 784.16 422.74 782.84 423.29L384.47 590.02C384.12 590.17 383.74 590.18 383.38 590.06L329.56 571.45C329.3 571.36 329.28 571.01 329.53 570.89L369.1 552.05C369.62 551.8 369.57 551.03 369.01 550.86L307.5 532.54C307.22 532.46 306.92 532.47 306.66 532.58L265.45 549.29", "packets": [{"pts": [[147, 41], [167, 41]], "t": 2900, "n": 2, "per": 1800, "dur": 900}, {"pts": [[246, 41], [266, 41]], "t": 6000, "n": 2, "per": 1800, "dur": 900}, {"pts": [[369, 41], [389, 41]], "t": 8600, "n": 2, "per": 1800, "dur": 900}, {"path": "M425 104C424 128 372 136 370 176C368 216 374 252 392 288C404 312 424 336 446 356", "t": 11100, "n": 3, "per": 3600, "dur": 2600, "ripple": [446, 356]}]};
const fig = document.getElementById('fig');
const chipsEl = document.getElementById('chips'), listEl = document.getElementById('list');
const playBtn = document.getElementById('play'), playTxt = document.getElementById('playTxt'), playIcon = document.getElementById('playIcon');
const statusEl = document.getElementById('status'), nowEl = document.getElementById('now');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs, parent) => { const el = document.createElementNS(NS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); if (parent) parent.appendChild(el); return el; };
const clamp = v => Math.max(0, Math.min(1, v));
const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
const easeOut = p => 1 - Math.pow(1 - p, 3);

chipsEl.innerHTML = STEPS.map((s, i) => `<button class="chip" type="button" data-i="${i}"><div><b>${i + 1}</b><span>${esc(s.short)}</span></div><div class="bar"><i></i></div></button>`).join('');
listEl.innerHTML = STEPS.map((s, i) => `<li class="card" data-i="${i}" tabindex="0"><span class="n">${i + 1}</span><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p></li>`).join('');
const chips = [...chipsEl.children], cards = [...listEl.children];

const INTRO = 900;
let starts = [], cues = [], TIMED = [], total = INTRO;
STEPS.forEach((s, i) => {
  starts.push(total);
  s.cues.forEach(c => cues.push({t: total + c[0], g: c[1], k: c[2], step: i}));
  (s.timed || []).forEach(e => TIMED.push(Object.assign({}, e, {t: total + e.t})));
  total += s.dur;
});
cues.sort((a, b) => a.t - b.t);
const revealKind = {};
cues.forEach(c => { if (c.k !== 'flash' && c.k !== 'out' && c.k !== 'dim' && !revealKind[c.g]) revealKind[c.g] = c.k; });
const F = STEPS[4].finale, F0 = starts[4] + F.t, F2 = F0 + F.grow + F.hold, F3 = F2 + F.shrink;

let t = 0, amb = 0, ambEnd = null, playing = false, fired = 0, last = 0, ready = false, touched = false;
const els = g => fig.querySelectorAll('.g-' + g);

function setPlaying(p) {
  playing = p;
  fig.classList.toggle('paused', !p);
  playTxt.textContent = p ? 'Pause' : 'Play';
  playBtn.setAttribute('aria-label', p ? 'Pause the animation' : 'Play the animation');
  playIcon.setAttribute('d', p ? 'M5 3h3.5v14H5zM11.5 3H15v14h-3.5z' : 'M5 2.5l12 7.5-12 7.5z');
  const svg = fig.querySelector('.lay-over');
  if (svg && svg.pauseAnimations) { p ? svg.unpauseAnimations() : svg.pauseAnimations(); }
  if (GL.api) GL.api.pause(!(p && finState >= 1));
}
function fire(c) {
  els(c.g).forEach(e => {
    if (c.k === 'flash') { e.classList.remove('flash'); requestAnimationFrame(() => e.classList.add('flash')); }
    else if (c.k === 'out') e.classList.add('off');
    else if (c.k === 'dim') e.classList.add('dim');
    else e.classList.add('on');
  });
}

/* ---- timed effects, all driven by the figure's own clock so Pause, Replay and the step buttons stay in step ---- */
const H = {
  draw(e, p) {            // leader lines draw from the dot to the label
    e.els.forEach(el => {
      el.style.opacity = p < 0 ? 0 : 1;
      el.paths.forEach(P => {
        if (p >= 1 || p < 0) { P.style.strokeDasharray = ''; P.style.strokeDashoffset = ''; return; }
        const L = P.len; P.style.strokeDasharray = L + ' ' + L; P.style.strokeDashoffset = (e.rev ? -1 : 1) * L * (1 - ease(p));
      });
    });
  },
  unf(e, p) {             // the grey cones unfold out of the tile below them
    e.els.forEach(el => {
      if (p < 0) { el.style.opacity = 0; el.style.transform = ''; return; }
      el.style.opacity = Math.min(1, p * 4);
      if (p >= 1) { el.style.transform = ''; return; }
      const s = .02 + .98 * easeOut(p), [Ax, Ay] = e.A, [Bx, By] = e.B, [vx, vy] = e.v;
      const nx = -(By - Ay), ny = Bx - Ax, k = (1 - s) / (nx * vx + ny * vy), nA = nx * Ax + ny * Ay;
      el.style.transform = `matrix(${1 - k * vx * nx},${-k * vy * nx},${-k * vx * ny},${1 - k * vy * ny},${k * nA * vx},${k * nA * vy})`;
    });
  },
  scan(e, p) { e.els.forEach(el => { el.style.transform = `translate(0px,${e.y0 + (e.y1 - e.y0) * ease(clamp(p))}px)`; }); },
  count(e, p) { e.els.forEach(el => { const s = el.querySelector('.pct'); if (s) s.textContent = (p < 0 ? 0 : e.to * easeOut(p)).toFixed(1) + '%'; }); },
  dots(e, p) {             // dotted step arrows grow dot by dot from one step to the next
    const N = e.dots.length;
    e.dots.forEach((d, i) => {
      const u = i / N * .9, q = p < 0 ? 0 : clamp((p - u) / .07), s = q >= 1 ? 1 : q <= 0 ? 0 : 1 + 2.4 * Math.pow(q - 1, 3) + 1.4 * Math.pow(q - 1, 2);
      if (d.s !== s) { d.s = s; d.el.setAttribute('transform', `translate(${d.x.toFixed(2)} ${d.y.toFixed(2)}) scale(${s.toFixed(3)})`); }
    });
    const h = p < .9 ? 0 : clamp((p - .9) / .1);
    if (e.hs !== h) { e.hs = h; e.head.setAttribute('transform', `translate(${e.hx.toFixed(2)} ${e.hy.toFixed(2)}) rotate(${e.ha.toFixed(1)}) scale(${h.toFixed(3)})`); }
  },
  legbox(e, p) {           // the legend box grows a row at a time
    let v = 0, prev = 0;
    for (const [kt, kv] of e.keys) { if (t < kt) break; v = prev + (kv - prev) * easeOut(clamp((t - kt) / 550)); prev = kv; }
    e.rect.setAttribute('opacity', p < 0 ? 0 : 1);
    e.rect.setAttribute('height', (e.h0 * Math.max(v, .05)).toFixed(2));
  },
  pulse(e, p) { if (GP) GP.style.opacity = p < 0 || p >= 1 ? 0 : (p < .2 ? p / .2 : 1 - (p - .2) / .8); }
};
function applyTimed() {
  for (const e of TIMED) {
    const p = t < e.t ? -1 : Math.min(1, (t - e.t) / e.dur);
    if (p === e.last && e.k !== 'legbox') continue;
    e.last = p; H[e.k](e, p);
  }
}

/* ---- data packets along the step 1 pipeline and down into the municipality ---- */
const PK = [];
let GP = null;
function buildPackets(over) {
  const COLS = ['#f4794e', '#a586c0', '#84c38f'];
  const layer = mk('g', {class: 'pk'}, over);
  CFG.packets.forEach((s, si) => {
    let pts = s.pts;
    if (s.path) { const P = mk('path', {d: s.path}, null), L = P.getTotalLength(); pts = []; for (let i = 0; i <= 80; i++) { const q = P.getPointAtLength(L * i / 80); pts.push([q.x, q.y]); } }
    const seg = [0]; for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    s.pts = pts; s.seg = seg; s.items = [];
    for (let i = 0; i < s.n; i++) {
      const r = mk('rect', {x: -2.4, y: -2.4, width: 4.8, height: 4.8, rx: 1, fill: COLS[(i + si) % 3], stroke: '#231f20', 'stroke-width': .5, opacity: 0}, layer);
      const rip = s.ripple ? mk('ellipse', {class: 'rip', cx: s.ripple[0], cy: s.ripple[1], rx: 0, ry: 0, fill: 'none', stroke: '#3d8fd0', 'stroke-width': 1.4, opacity: 0}, ripLayer) : null;
      s.items.push({r, rip, off: i * s.per / s.n, vis: -1});
    }
  });
}
let ripLayer = null;
function at(s, u) {
  const d = u * s.seg[s.seg.length - 1]; let i = 1;
  while (i < s.seg.length - 1 && s.seg[i] < d) i++;
  const f = (d - s.seg[i - 1]) / (s.seg[i] - s.seg[i - 1] || 1), a = s.pts[i - 1], b = s.pts[i];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}
function applyPackets() {
  for (const s of CFG.packets) {
    const on = !reduce && t >= s.t, fade = on ? clamp((t - s.t) / 500) : 0;
    const pc = (ambEnd == null ? t : total + amb - ambEnd) - s.t;
    for (const it of s.items) {
      const q = pc - it.off, ph = q < 0 ? s.per : q % s.per, u = ph / s.dur;
      let o = 0;
      if (on && u <= 1) {
        o = fade * Math.min(1, u / .12, (1 - u) / .12);
        const [x, y] = at(s, ease(u)); it.r.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      }
      if (o !== it.vis) { it.r.setAttribute('opacity', o.toFixed(3)); it.vis = o; }
      if (it.rip) {
        const q = on && u > 1 ? (ph - s.dur) / 1100 : 2;
        if (q < 1) { const e = easeOut(q); it.rip.setAttribute('rx', (3 + 30 * e).toFixed(2)); it.rip.setAttribute('ry', (1.3 + 12.6 * e).toFixed(2)); it.rip.setAttribute('opacity', (fade * (1 - q) * .9).toFixed(3)); it.ripOn = true; }
        else if (it.ripOn) { it.rip.setAttribute('opacity', 0); it.ripOn = false; }
      }
    }
  }
}

/* ---- the living town: 3D people, the handcart and the dust cart, smoke from the fires, litter on the move ----
   The people and vehicles are small 3D models seen from the same angle as Angeliki's drawing (about 20 degrees above
   the ground), so they turn round smoothly instead of flipping like a sheet of paper.
   Everything here runs on the ambient clock (amb), so it keeps going after the five steps finish.
   Things that belong to a step (smoke, litter) wait until the figure has introduced them (story clock t). */
function buildScene(over, gateAt) {
  const INK = '#231f20', K = .36, TAU = 2 * Math.PI;
  const f2 = v => (Math.round(v * 100) / 100).toString();
  const P2 = p => f2(p[0]) + ' ' + f2(p[1]);
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  const c01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const angWrap = a => a - TAU * Math.floor((a + Math.PI) / TAU);
  const ramp = (ms, dur, r) => Math.max(0, Math.min(1, ms / r, (dur - ms) / r));

  // ---------- world and screen. World a runs across the screen, b runs towards the viewer, z is up.
  // A ground point (a, b) sits at screen (a, K b); height lifts it straight up the screen.
  const W = p => [p[0], p[1] / K, p[2] || 0];
  const S = p => [p[0], K * p[1] - (p[2] || 0)];
  function line(pts) { const seg = [0]; for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return {pts, seg, len: seg[seg.length - 1]}; }
  function along(L, d) {
    d = Math.max(0, Math.min(L.len, d)); let i = 1;
    while (i < L.seg.length - 1 && L.seg[i] < d) i++;
    const a = L.pts[i - 1], b = L.pts[i], s = (L.seg[i] - L.seg[i - 1]) || 1, u = (d - L.seg[i - 1]) / s;
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * u];
  }
  function headingAt(L, d, w) { const a = along(L, d - w), b = along(L, d + w); return Math.atan2(b[1] - a[1], b[0] - a[0]); }
  function rounded(pts, r) {          // world polyline with its corners rounded off, for steering a vehicle
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i], a = pts[i - 1], b = pts[i + 1];
      const la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), ra = Math.min(r, la / 2), rb = Math.min(r, lb / 2);
      const p0 = [p[0] + (a[0] - p[0]) * ra / la, p[1] + (a[1] - p[1]) * ra / la], p1 = [p[0] + (b[0] - p[0]) * rb / lb, p[1] + (b[1] - p[1]) * rb / lb];
      for (let k = 0; k <= 10; k++) { const u = k / 10, v = 1 - u; out.push([v * v * p0[0] + 2 * v * u * p[0] + u * u * p1[0], v * v * p0[1] + 2 * v * u * p[1] + u * u * p1[1], 0]); }
    }
    out.push(pts[pts.length - 1]); return out;
  }
  // keep to the left of the road, so people and vehicles going opposite ways pass each other; the offset fades in and out at each end
  function lane(pts, d) {
    const n = pts.length, cum = [0];
    for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = cum[n - 1];
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const w = d * smooth(Math.min(1, cum[i] / 28, (L - cum[i]) / 28));
      return [p[0] - dy / l * w, p[1] + dx / l * w, p[2] || 0];
    });
  }
  // the bridge: her road line arches over the river, so the arch becomes height rather than a swerve
  function bridge() {
    const A = [516.78, 483.39], C = [541.94, 469.72], B = [575.83, 495.58], out = [];
    for (let i = 1; i <= 12; i++) {
      const u = i / 12, v = 1 - u, x = v * v * v * A[0] + 3 * v * v * u * A[0] + 3 * v * u * u * C[0] + u * u * u * B[0], y = v * v * v * A[1] + 3 * v * v * u * A[1] + 3 * v * u * u * C[1] + u * u * u * B[1];
      const gy = A[1] + (x - A[0]) / (B[0] - A[0]) * (B[1] - A[1]);
      out.push(W([x, gy, Math.max(0, gy - y) * .8]));
    }
    return out;
  }

  // ---------- rounds: walks (or drives) and stops, looped. A turn on the spot is added wherever the heading changes;
  // an about-turn goes round by facing the viewer, so people show their front as they turn.
  function passes(h0, d, target) { const t = ((target - h0) % TAU + TAU) % TAU; return d >= 0 ? t <= d : t - TAU >= d || t === 0; }
  function round(acts, o) {
    o = o || {};
    const n = acts.length, outH = [], pos = [];
    acts.forEach(a => { if (a.path) { a.L = line(a.path); const flip = a.rev ? Math.PI : 0; a.h0 = headingAt(a.L, 0, 6) + flip; a.h1 = headingAt(a.L, a.L.len, 6) + flip; a.dur = a.L.len / a.v * 1000; } });
    const k0 = acts.findIndex(a => a.path);
    for (let j = 0; j < n; j++) {
      const i = (k0 + j) % n, a = acts[i], pi = (i + n - 1) % n;
      if (a.path) { outH[i] = a.h1; pos[i] = a.path[a.path.length - 1]; continue; }
      pos[i] = a.at = pos[pi];
      a.h = a.faceTo ? Math.atan2(W(a.faceTo)[1] - pos[i][1], W(a.faceTo)[0] - pos[i][0]) : outH[pi];
      outH[i] = a.h;
    }
    const seq = [];
    acts.forEach((a, i) => {
      const prev = outH[(i + n - 1) % n], hIn = a.path ? a.h0 : a.h;
      let d = angWrap(hIn - prev);
      if (Math.abs(d) > .14 && !o.noTurns) {
        if (Math.abs(d) > 2.6 && !passes(prev, d, Math.PI / 2)) d -= Math.sign(d) * TAU;
        seq.push({k: 'turn', from: prev, d, at: a.path ? a.path[0] : a.at, dur: (o.turn || 1) * (260 + 560 * Math.abs(d) / Math.PI), steps: Math.abs(d) * 4});
      }
      seq.push(a);
    });
    let t = 0, dist = 0;
    seq.forEach((a, i) => {
      a.t0 = t; a.d0 = dist; t += a.dur; dist += a.path ? a.L.len : (a.steps || 0);
      const p = seq[(i + seq.length - 1) % seq.length];
      a.back = a.path && p.path ? p : null;                       // the walk just before, when there is no turn between
      a.prevWalk = a.path ? null : (p.path ? p : p.k !== 'turn' ? p.prevWalk : null);
    });
    seq.forEach(a => { if (!a.path && a.prevWalk === undefined) a.prevWalk = null; });
    return {acts: seq, T: t, find: tag => seq.findIndex(a => a.tag === tag)};
  }
  function at(R, ms) {
    const u = ((ms % R.T) + R.T) % R.T; let i = 0;
    while (i < R.acts.length - 1 && R.acts[i].t0 + R.acts[i].dur <= u) i++;
    const a = R.acts[i]; return {a, i, ms: u - a.t0, p: Math.min(1, (u - a.t0) / a.dur)};
  }
  function where(R, ms) {
    const q = at(R, ms), a = q.a;
    if (a.path) {
      const d = a.L.len * (a.ease ? smooth(q.p) : q.p);
      return {p: along(a.L, d), h: headingAt(a.L, d, 6) + (a.rev ? Math.PI : 0), dist: a.d0 + d, k: a.ease ? 0 : ramp(q.ms, a.dur, 180), q, walk: a, d};
    }
    if (a.k === 'turn') return {p: a.at, h: a.from + a.d * smooth(q.p), dist: a.d0 + a.steps * q.p, k: .55 * ramp(q.ms, a.dur, 140), q, walk: null};
    return {p: a.at, h: a.h, dist: a.d0, k: 0, q, walk: a.prevWalk, d: a.prevWalk ? a.prevWalk.L.len : 0};
  }
  // a point R behind along the path walked (the handcart's wheels follow his footsteps round corners)
  function trail(st, R) {
    let leg = st.walk, s = st.d;
    if (!leg) return null;
    for (let n = 0; n < 200; n++) {
      s -= 1.5;
      if (s < 0) {
        if (leg.back) { leg = leg.back; s += leg.L.len; }
        else { const a = leg.L.pts[0], b = along(leg.L, 4), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, e = Math.max(0, R - Math.hypot(st.p[0] - a[0], st.p[1] - a[1])); return [a[0] - dx / l * e, a[1] - dy / l * e, a[2] || 0]; }
      }
      const p = along(leg.L, s);
      if (Math.hypot(p[0] - st.p[0], p[1] - st.p[1]) >= R) return p;
    }
    return along(leg.L, s);
  }

  // ---------- layers
  const firstOf = sel => over.querySelector(sel);
  const before = (el, ref) => ref ? ref.parentNode.insertBefore(el, ref) : over.appendChild(el);
  const clone = g => { const w = mk('g', {}, null); over.querySelectorAll('.g-' + g).forEach(el => { const c = el.cloneNode(true); c.removeAttribute('class'); c.style.cssText = ''; w.appendChild(c); }); return w; };
  const actorsL = mk('g', {class: 'actors'}, null); before(actorsL, firstOf('[class*="g-tree"]'));
  const fxL = mk('g', {class: 'fx'}, null); before(fxL, actorsL.nextSibling);
  const smokeL = mk('g', {class: 'smoke'}, null); before(smokeL, firstOf('.g-fire3'));
  const riverL = mk('g', {'clip-path': 'url(#riverClip)', mask: 'url(#riverMask)', class: 'floaters'}, null);
  before(riverL, firstOf('.shimmer') ? firstOf('.shimmer').nextSibling : over.firstChild);
  function sprite(parent, k, size) {   // Angeliki's litter pieces from the shared litter atlas (4 x 2 cells of 128 px)
    const g = mk('g', {opacity: 0}, parent);
    const s = mk('svg', {x: -size / 2, y: -size / 2, width: size, height: size, viewBox: `${(k % 4) * 128} ${(Math.floor(k / 4) % 2) * 128} 128 128`, overflow: 'hidden'}, g);
    mk('image', {href: '/static/assets/globe/litter-atlas.png', width: 512, height: 256}, s);
    return g;
  }
  const place = (el, x, y, rot, sc, op) => { el.setAttribute('transform', `translate(${f2(x)} ${f2(y)}) rotate(${f2(rot || 0)}) scale(${f2(sc == null ? 1 : sc)})`); if (op != null) el.setAttribute('opacity', f2(op)); };

  // ---------- the person: her white limbs with a thin dark outline, round ends and a circle head, now with depth.
  // Local frame: f forward, s to the side, u up. Limbs are drawn back to front, so turning round reads as turning.
  const TH = 9.4, SH = 9.4, UA = 6.9, FA = 6.7, TOR = 13, HW = 1.6, SW = 2.9;
  function Puppet(parent) {
    const g = mk('g', {}, parent), parts = {};
    [['legA', 3.1], ['legB', 3.1], ['torso', 6.3], ['armA', 2.5], ['armB', 2.5]].forEach(([n, w]) => {
      const pg = mk('g', {}, g);
      parts[n] = {g: pg, p: [0, 1].map(k => mk('path', {fill: 'none', stroke: k ? '#fff' : INK, 'stroke-width': k ? w : w + 1.14, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}, pg)), d: ''};
    });
    const head = mk('circle', {r: 3.75, fill: '#fff', stroke: INK, 'stroke-width': .57}, g);
    return {g, parts, head, hands: [], handsL: [], extra: [], order: ''};
  }
  function setPath(part, d) { if (part.d !== d) { part.d = d; part.p[0].setAttribute('d', d); part.p[1].setAttribute('d', d); } }
  function ik3(r, t, a, b, pole) {     // two-bone reach in 3D: the joint bends towards the pole direction
    const dx = t[0] - r[0], dy = t[1] - r[1], dz = t[2] - r[2], d = Math.hypot(dx, dy, dz) || 1e-3, n = [dx / d, dy / d, dz / d];
    const dd = Math.min(Math.max(d, Math.abs(a - b) + .01), a + b - .01), x = (a * a - b * b + dd * dd) / (2 * dd), hh = Math.sqrt(Math.max(0, a * a - x * x));
    const pd = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2]; let m = [pole[0] - pd * n[0], pole[1] - pd * n[1], pole[2] - pd * n[2]]; const ml = Math.hypot(m[0], m[1], m[2]) || 1; m = m.map(v => v / ml);
    const j = [r[0] + n[0] * x + m[0] * hh, r[1] + n[1] * x + m[1] * hh, r[2] + n[2] * x + m[2] * hh];
    const e = [t[0] - j[0], t[1] - j[1], t[2] - j[2]], el = Math.hypot(e[0], e[1], e[2]) || 1;
    return [j, [j[0] + e[0] / el * b, j[1] + e[1] / el * b, j[2] + e[2] / el * b]];
  }
  function frame(m, h) {
    const c = Math.cos(h), sn = Math.sin(h), o = S(m);
    return {c, sn, toS: v => [o[0] + v[0] * c - v[1] * sn, o[1] + K * (v[0] * sn + v[1] * c) - v[2]], dep: v => v[0] * sn + v[1] * c,
      toLocal: w => { const da = w[0] - m[0], db = w[1] - m[1]; return [da * c + db * sn, -da * sn + db * c, w[2] - (m[2] || 0)]; }};
  }
  function draw3(P, m, h, q) {
    const F = frame(m, h), toS = F.toS; P.F = F;
    const lean = q.lean, up = [Math.sin(lean), 0, Math.cos(lean)];
    const add = (p, k) => [p[0] + up[0] * k, p[1], p[2] + up[2] * k];
    const H = [q.hipX || 0, 0, q.hipY], N = add(H, TOR), Sh = add(N, -1.9);
    const path = pts => 'M' + pts.map(v => P2(toS(v))).join('L');
    const dep = [['torso', F.dep(add(H, 6))]];
    setPath(P.parts.torso, path([add(H, 1.6), add(N, -3.2)]));
    const hc = add(N, 4.75); hc[0] += .35; const hp = toS(hc);
    P.head.setAttribute('cx', f2(hp[0])); P.head.setAttribute('cy', f2(hp[1]));
    [1, -1].forEach((sd, i) => {
      const nm = i ? 'legB' : 'legA', hip = [H[0], sd * HW, H[2]], ft = [q.feet[i][0], sd * HW * 1.06, -q.feet[i][1]];
      const [kn, fo] = ik3(hip, ft, TH, SH, [1, 0, .1]);
      setPath(P.parts[nm], path([hip, kn, fo])); dep.push([nm, (F.dep(kn) + F.dep(fo)) / 2]);
    });
    [1, -1].forEach((sd, i) => {
      const nm = i ? 'armB' : 'armA', sh = [Sh[0], sd * SW, Sh[2]], A = q.arms[i];
      let el, hd;
      if (A.to) [el, hd] = ik3(sh, A.to, UA, FA, [-1, sd * .8, -.6]);
      else { const a1 = A.a + lean, a2 = a1 + A.e; el = [sh[0] + UA * Math.sin(a1), sh[1] + sd * .5, sh[2] - UA * Math.cos(a1)]; hd = [el[0] + FA * Math.sin(a2), el[1] + sd * .3, el[2] - FA * Math.cos(a2)]; }
      setPath(P.parts[nm], path([sh, el, hd])); dep.push([nm, (F.dep(el) + F.dep(hd)) / 2]);
      P.hands[i] = toS(hd); P.handsL[i] = hd;
    });
    P.extra.forEach(x => dep.push([x.name, x.depth]));
    dep.sort((a, b) => a[1] - b[1]);
    const key = dep.map(d => d[0]).join();
    if (key !== P.order) { P.order = key; dep.forEach(([nm]) => P.g.appendChild((P.parts[nm] || P.extra.find(x => x.name === nm)).g)); P.g.appendChild(P.head); }
  }
  // walking: the foot on the ground moves back exactly as fast as the body moves on, so feet never skate
  const STRIDE = 6.4;
  function walkPose(dist, k, stride) {
    stride = stride || STRIDE;
    const phi = dist / (4 * stride), foot = ph => {
      ph -= Math.floor(ph);
      if (ph < .5) return [stride * (1 - 4 * ph), 0];
      const u = (ph - .5) * 2, e = (1 - Math.cos(Math.PI * u)) / 2; return [-stride + 2 * stride * e, -3.2 * Math.sin(Math.PI * u) * Math.min(1.15, stride / STRIDE)];
    };
    const fn = foot(phi), ff = foot(phi + .5), s2 = Math.sin(2 * Math.PI * phi);
    const sw = -fn[0] / stride, A = .45 * k;
    return {hipY: 18.3 - k * .75 * (1 - s2 * s2), lean: .07 * k, hipX: 0,
      feet: [[lerp(1.7, fn[0], k), fn[1] * k], [lerp(-1.3, ff[0], k), ff[1] * k]],
      arms: [{a: A * sw, e: .22 + .4 * Math.max(0, sw) * k}, {a: -A * sw, e: .22 + .4 * Math.max(0, -sw) * k}]};
  }

  // ---------- solid things (the handcart, the dust cart): boxes, wheels and rods in her colours and outlines,
  // lit softly from the upper left, drawn back to front
  const FACES = [['+f', [1, 0, 0], [4, 6, 7, 5]], ['-f', [-1, 0, 0], [0, 2, 3, 1]], ['+s', [0, 1, 0], [2, 6, 7, 3]], ['-s', [0, -1, 0], [0, 4, 5, 1]], ['+u', [0, 0, 1], [1, 5, 7, 3]], ['-u', [0, 0, -1], [0, 4, 6, 2]]];
  const LIGHT = (() => { const v = [-.45, .55, 1], l = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / l); })();
  const shadeMemo = {};
  function shade(hex, k) {
    k = Math.round(Math.max(.72, Math.min(1.04, k)) * 50) / 50; const key = hex + k; if (shadeMemo[key]) return shadeMemo[key];
    const n = parseInt(hex.slice(1), 16), ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)));
    return (shadeMemo[key] = '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1));
  }
  const KAP = .5523, CIRC = [[1, 0], [1, KAP], [KAP, 1], [0, 1], [-KAP, 1], [-1, KAP], [-1, 0], [-1, -KAP], [-KAP, -1], [0, -1], [KAP, -1], [1, -KAP], [1, 0]];
  function ellD(o, Fp, r) {          // a wheel's circle seen at an angle: her round wheel squashed by the turn
    const q = CIRC.map(([x, y]) => P2([o[0] + r * x * Fp[0], o[1] + r * (x * Fp[1] - y)]));
    return 'M' + q[0] + 'C' + q.slice(1, 4).join(' ') + 'C' + q.slice(4, 7).join(' ') + 'C' + q.slice(7, 10).join(' ') + 'C' + q.slice(10, 13).join(' ') + 'Z';
  }
  function hull2(P) {                // the outline round a cloud of points (monotone chain)
    P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const p of P) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function smoothClosed(h) {          // a lumpy, rounded outline through the hull, like her rubbish heaps
    const n = h.length, mid = i => { const a = h[i % n], b = h[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    let d = 'M' + P2(mid(0));
    for (let i = 1; i <= n; i++) d += 'Q' + P2(h[i % n]) + ' ' + P2(mid(i));
    return d + 'Z';
  }
  function Model(parent, parts) {
    const g = mk('g', {}, parent);
    parts.forEach((p, i) => {
      p.id = i; p.g = mk('g', {}, g);
      if (p.type === 'box') {
        const l = p.lo, hh = p.hi;
        p.corners = []; for (let k = 0; k < 8; k++) p.corners.push([k & 4 ? hh[0] : l[0], k & 2 ? hh[1] : l[1], k & 1 ? hh[2] : l[2]]);
        p.ctr = [(l[0] + hh[0]) / 2, (l[1] + hh[1]) / 2, (l[2] + hh[2]) / 2];
        p.fe = FACES.map(F => ({name: F[0], n: F[1], idx: F[2], on: true, fill: '', el: mk('path', {fill: p.fill, stroke: INK, 'stroke-width': p.sw, 'stroke-linejoin': 'round'}, p.g)}));
        (p.decals || []).forEach(d => { d.on = true; d.el = mk('path', d.fill ? {fill: d.fill, stroke: INK, 'stroke-width': d.w || p.sw, 'stroke-linejoin': 'round'} : {fill: 'none', stroke: INK, 'stroke-width': d.w || p.sw, 'stroke-linecap': 'round'}, p.g); });
      } else if (p.type === 'wheel') {
        p.ctr = p.c;
        p.back = mk('path', {fill: p.fill, stroke: INK, 'stroke-width': p.sw}, p.g);
        p.band = mk('path', {fill: p.fill}, p.g);
        p.tread = mk('path', {fill: 'none', stroke: INK, 'stroke-width': p.sw, 'stroke-linecap': 'round'}, p.g);
        p.front = mk('path', {fill: p.fill, stroke: INK, 'stroke-width': p.sw}, p.g);
        p.hub = mk('path', {fill: p.hubFill, stroke: p.hubStroke || INK, 'stroke-width': p.hubSw || p.sw}, p.g);
      } else if (p.type === 'rod') {
        p.ctr = p.a.map((v, k) => (v + p.b[k]) / 2);
        p.els = [0, 1].map(k => mk('path', {fill: 'none', stroke: k ? p.fill : INK, 'stroke-width': k ? p.w : p.w + 1.14, 'stroke-linecap': 'round'}, p.g));
      } else if (p.type === 'el') { p.ctr = p.at; p.g.appendChild(p.el); }
      else if (p.type === 'heap') {
        p.ctr = [(p.lo[0] + p.hi[0]) / 2, (p.lo[1] + p.hi[1]) / 2, p.u0 + 2];
        p.el = mk('path', {fill: p.fill, stroke: INK, 'stroke-width': p.sw, 'stroke-linejoin': 'round'}, p.g); p.on = true; p.k = 0;
        p.items.forEach(it => { it.el = it.bag ? clone('pbag') : sprite(p.g, it.kind, it.size); if (it.bag) p.g.appendChild(it.el); it.el.setAttribute('opacity', 0); it.vis = 0; });
      }
    });
    const M = {g, parts, order: ''};
    M.update = (m, h, tilt) => {
      const c = Math.cos(h), sn = Math.sin(h), ta = tilt && tilt.ang ? tilt : null, ca = ta ? Math.cos(ta.ang) : 1, sa = ta ? Math.sin(ta.ang) : 0;
      const T = (p, v) => (!p.tilt || !ta) ? v : [ta.f0 + (v[0] - ta.f0) * ca - (v[2] - ta.u0) * sa, v[1], ta.u0 + (v[0] - ta.f0) * sa + (v[2] - ta.u0) * ca];
      const TN = (p, n) => (!p.tilt || !ta) ? n : [n[0] * ca - n[2] * sa, n[1], n[0] * sa + n[2] * ca];
      const scr = v => [m[0] + v[0] * c - v[1] * sn, K * (m[1] + v[0] * sn + v[1] * c) - (m[2] || 0) - v[2]];
      const dep = v => v[0] * sn + v[1] * c + K * v[2];
      M.scr = (v, tilted) => scr(tilted ? T({tilt: true}, v) : v);
      for (const p of parts) {
        p.depth = dep(T(p, p.ctr)) + (p.bias || 0);
        if (p.type === 'box') {
          const P = p.corners.map(v => scr(T(p, v))), vis = {};
          for (const F of p.fe) {
            const n = TN(p, F.n), nb = n[0] * sn + n[1] * c, on = nb + K * n[2] > .002;
            vis[F.name] = on;
            if (on !== F.on) { F.el.style.display = on ? '' : 'none'; F.on = on; }
            if (!on) continue;
            F.el.setAttribute('d', 'M' + F.idx.map(k => P2(P[k])).join('L') + 'Z');
            const na = n[0] * c - n[1] * sn, col = shade(F.name === '+u' && p.topFill ? p.topFill : p.fill, .84 + .2 * (na * LIGHT[0] + nb * LIGHT[1] + n[2] * LIGHT[2]));
            if (col !== F.fill) { F.el.setAttribute('fill', col); F.fill = col; }
          }
          for (const d of p.decals || []) {
            const on = vis[d.face];
            if (on !== d.on) { d.el.style.display = on ? '' : 'none'; d.on = on; }
            if (on) d.el.setAttribute('d', 'M' + d.pts.map(v => P2(scr(T(p, v)))).join('L') + (d.fill ? 'Z' : ''));
          }
        } else if (p.type === 'wheel') {
          const w2 = p.w / 2, cm = scr([p.c[0], p.c[1] - w2, p.c[2]]), cp = scr([p.c[0], p.c[1] + w2, p.c[2]]);
          const Fp = [c, K * sn], fr = c >= 0 ? cp : cm, bk = c >= 0 ? cm : cp;
          p.back.setAttribute('d', ellD(bk, Fp, p.r)); p.front.setAttribute('d', ellD(fr, Fp, p.r)); p.hub.setAttribute('d', ellD(fr, Fp, p.rh));
          const d0 = cp[0] - cm[0], d1 = cp[1] - cm[1];
          let u0 = 0, u1 = 1;
          if (Math.abs(c) > .02) { const e0 = d0 / c, e1 = (K * sn * d0 - c * d1) / c, l = Math.hypot(e0, e1) || 1; u0 = -e1 / l; u1 = e0 / l; }
          const Tx = p.r * u0 * c, Ty = p.r * (u0 * K * sn - u1);
          const a1 = [cm[0] + Tx, cm[1] + Ty], a2 = [cp[0] + Tx, cp[1] + Ty], b1 = [cm[0] - Tx, cm[1] - Ty], b2 = [cp[0] - Tx, cp[1] - Ty];
          p.band.setAttribute('d', 'M' + P2(a1) + 'L' + P2(a2) + 'L' + P2(b2) + 'L' + P2(b1) + 'Z');
          p.tread.setAttribute('d', 'M' + P2(a1) + 'L' + P2(a2) + 'M' + P2(b1) + 'L' + P2(b2));
        } else if (p.type === 'rod') {
          const d = 'M' + P2(scr(T(p, p.a))) + 'L' + P2(scr(T(p, p.b)));
          p.els.forEach(e => e.setAttribute('d', d));
        } else if (p.type === 'heap') {
          const k = p.k;
          if (k <= .03) { if (p.on) { p.el.style.display = 'none'; p.on = false; } p.items.forEach(it => { if (it.vis) { it.el.setAttribute('opacity', 0); it.vis = 0; } }); continue; }
          if (!p.on) { p.el.style.display = ''; p.on = true; }
          const surf = (X, Y) => { const b = Math.pow(Math.max(0, (1 - X * X) * (1 - Y * Y)), .55); return T(p, [lerp(p.lo[0], p.hi[0], (X + 1) / 2), lerp(p.lo[1], p.hi[1], (Y + 1) / 2), p.u0 + p.H * k * b * (1 + .2 * Math.sin(X * 7.1 + Y * 4.3))]); };
          const pts = [];
          for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) pts.push(scr(surf(-1 + i / 4, -1 + j / 2)));
          p.el.setAttribute('d', smoothClosed(hull2(pts)));
          for (const it of p.items) {
            const on = k >= it.th;
            if (!on) { if (it.vis) { it.el.setAttribute('opacity', 0); it.vis = 0; } continue; }
            const q = scr(surf(it.X, it.Y)), sc = it.size ? 1 : it.sc;
            it.el.setAttribute('transform', it.bag ? `translate(${f2(q[0])} ${f2(q[1])}) rotate(${it.rot}) scale(${f2(sc)}) translate(-329 -411)` : `translate(${f2(q[0])} ${f2(q[1])}) rotate(${it.rot})`);
            if (!it.vis) { it.el.setAttribute('opacity', 1); it.vis = 1; }
          }
        } else if (p.type === 'el') {
          const q = scr(T(p, p.at));
          p.el.setAttribute('transform', `translate(${f2(q[0])} ${f2(q[1])}) scale(${p.sc || 1}) translate(${-p.anchor[0]} ${-p.anchor[1]})`);
        }
      }
      const sorted = parts.slice().sort((a, b) => a.depth - b.depth), key = sorted.map(p => p.id).join();
      if (key !== M.order) { M.order = key; sorted.forEach(p => g.appendChild(p.g)); }
    };
    return M;
  }

  // ================= the cart man: recycling to the depot over the bridge, then back round the houses for more
  const cartMan = (() => {
    const V = 30, H1 = W([294.76, 473.48]), H2 = W([262, 485.8]);
    const main = [[349.97, 491.29], [435.17, 459.97], [478.95, 472.54], [484.65, 474.17], [516.78, 483.39]].map(p => W(p));
    const E = W([706.93, 440.42]), D = W([503.5, 388.5]), BR = bridge();
    const east = [H2, H1, ...main, ...BR, E], west = [E, ...BR.slice(0, -1).reverse(), ...main.slice().reverse(), H1];
    const LN = 10;
    const R = round([
      {path: lane(east, LN), v: V},
      {path: lane([E, D], LN), v: V},
      {k: 'unload', dur: 2600, faceTo: [517, 372], tag: 'unload'},
      {path: lane([D, E], LN), v: V},
      {path: lane(west, LN), v: V},
      {k: 'collect', dur: 1900, item: 'A', from: [276, 466], faceTo: [276, 466], tag: 'A'},
      {path: [H1, H2], v: V},
      {k: 'collect', dur: 1900, item: 'B', from: [252, 478], faceTo: [252, 478], tag: 'B'},
    ], {turn: 1.9});
    const iUn = R.find('unload'), iA = R.find('A'), iB = R.find('B');
    // the handcart, rebuilt from her drawing as a solid: brown box, two wheels, a shaft with a crossbar to pull by
    const RC = 33, BROWN = '#7a6557';
    const inA = clone('cartA'), inB = clone('cartB');
    const cart = Model(actorsL, [
      {type: 'wheel', c: [0, -7.4, 6.8], r: 6.8, rh: 3.45, w: 1.9, fill: '#404041', sw: .57, hubFill: INK, hubStroke: '#a7a9ac'},
      {type: 'box', lo: [-13, -6.3, 3.8], hi: [15.3, 6.3, 21.3], fill: BROWN, sw: 1},
      {type: 'el', el: inA, at: [-2.2, -.8, 21.3], anchor: [332, 493.3], bias: 2.5},
      {type: 'el', el: inB, at: [7.8, .8, 21.3], anchor: [342, 493.3], bias: 2.5},
      {type: 'rod', a: [15.3, 0, 19.4], b: [26, 0, 19.4], w: 1.9, fill: BROWN},
      {type: 'rod', a: [26, -3.4, 19.4], b: [26, 3.4, 19.4], w: 1.9, fill: BROWN},
      {type: 'wheel', c: [0, 7.4, 6.8], r: 6.8, rh: 3.45, w: 1.9, fill: '#404041', sw: .57, hubFill: INK, hubStroke: '#a7a9ac'},
    ]);
    const P = Puppet(actorsL);
    const fly = {A: clone('cartA'), B: clone('cartB')}; fxL.appendChild(fly.A); fxL.appendChild(fly.B);
    const IC = {A: [[-2.2, -.8, 26], [332, 488]], B: [[7.8, .8, 26], [342, 488]]};
    function hop(el, c, a, b, u, sc0, sc1, h, op) { el.setAttribute('transform', `translate(${f2(lerp(a[0], b[0], u))} ${f2(lerp(a[1], b[1], u) - h * Math.sin(Math.PI * u))}) scale(${f2(lerp(sc0, sc1, u))}) translate(${-c[0]} ${-c[1]})`); el.setAttribute('opacity', f2(op)); }
    let cy = 0;
    const M = {el: P.g, R, cartEl: cart.g, fd: null, get cartY() { return cy; },
      foot(ms) {
        const st = where(R, ms); let w = trail(st, RC); if (!w) w = [st.p[0] - RC * Math.cos(st.h), st.p[1] - RC * Math.sin(st.h), 0];
        const hc = Math.atan2(st.p[1] - w[1], st.p[0] - w[0]);
        return [{c: st.p, r: 5}, {rect: true, c: [w[0] + 6.5 * Math.cos(hc), w[1] + 6.5 * Math.sin(hc)], h: hc, hl: 19.5, hw: 8}];
      },
      update(ms) {
      const st = where(R, ms), q = st.q, a = q.a, m = st.p;
      let w = trail(st, RC);
      if (!w) w = [m[0] - RC * Math.cos(st.h), m[1] - RC * Math.sin(st.h), m[2]];
      const hc = Math.atan2(m[1] - w[1], m[0] - w[0]), cc = Math.cos(hc), cs = Math.sin(hc);
      cart.update(w, hc); cy = S(w)[1];
      st.cart = w; st.hc = hc;
      // his near hand holds the crossbar
      const grip = [w[0] + 26 * cc - 2.6 * cs, w[1] + 26 * cs + 2.6 * cc, (w[2] || 0) + 19.4];
      const pose = walkPose(st.dist, st.k);
      pose.arms[0] = {to: frame(m, st.h).toLocal(grip)};
      if (a.k === 'collect') { const r = Math.sin(Math.PI * c01((q.ms - 200) / 1300)); pose.arms[1] = {a: 1.6 * r, e: .3 * r}; }
      if (a.k === 'unload') { const r = Math.sin(Math.PI * c01((q.ms - 200) / 1700)); pose.arms[1] = {a: 2.2 * r, e: .3 * r}; }
      draw3(P, m, st.h, pose);
      // what is in the cart: full on the way out, emptied at the depot door, filled again at the two houses
      const i = q.i, after = (k, t0) => i > k || (i === k && q.ms > t0);
      const has = {A: !(after(iUn, 400) && !after(iA, 1300)), B: !(after(iUn, 1100) && !after(iB, 1300))};
      inA.setAttribute('opacity', has.A ? 1 : 0); inB.setAttribute('opacity', has.B ? 1 : 0);
      const shown = {A: 0, B: 0}, top = k => cart.scr(IC[k][0]);
      if (a.k === 'unload') [['A', 400], ['B', 1100]].forEach(([k, t0]) => {
        const u = (q.ms - t0) / 800; if (u >= 0 && u <= 1) { hop(fly[k], IC[k][1], top(k), [517, 372], smooth(u), 1, .35, 16, 1 - Math.max(0, u - .7) / .3); shown[k] = 1; }
      });
      if (a.k === 'collect') { const u = (q.ms - 500) / 800; if (u >= 0 && u <= 1) { hop(fly[a.item], IC[a.item][1], a.from, top(a.item), smooth(u), .5, 1, 14, Math.min(1, u / .15)); shown[a.item] = 1; } }
      for (const k in fly) if (!shown[k]) fly[k].setAttribute('opacity', 0);
      M.fd = st.walk && a.path && st.k > 0 ? {p: S(m), dir: scrDir(st.h)} : null;
      return S(m)[1];
    }};
    return M;
  })();

  // ================= the bag man: fetches a bag from the houses and throws it on the burning pile
  const bagMan = (() => {
    const Pt = W([284, 428.4]), Ht = W([254, 438]), PILE = [300, 404];      // along her arrow from the houses to the burning pile
    const R = round([
      {path: [Pt, Ht], v: 19, tag: 'out'},
      {k: 'pick', dur: 1500, tag: 'pick'},
      {path: [Ht, Pt], v: 17, tag: 'back'},
      {k: 'throw', dur: 1100, faceTo: PILE, tag: 'throw'},
      {k: 'rest', dur: 900, tag: 'rest'},
    ]);
    const iOut = R.find('out'), iPick = R.find('pick'), iThrow = R.find('throw');
    const P = Puppet(actorsL), bag = clone('pbag'); fxL.appendChild(bag);
    const KNOT = [333, 405], BS = .78, hOut = R.acts[iOut].h1;
    const ground = S([Ht[0] + 7 * Math.cos(hOut), Ht[1] + 7 * Math.sin(hOut), 11.5]);
    let flareAt = -1e9;
    const bagAt = (x, y, rot, sc, op) => { bag.setAttribute('transform', `translate(${f2(x)} ${f2(y)}) rotate(${f2(rot)}) scale(${f2(sc || BS)}) translate(${-KNOT[0]} ${-KNOT[1]})`); bag.setAttribute('opacity', f2(op == null ? 1 : op)); };
    const M = {el: P.g, R, fd: null, update(ms, amb) {
      const st = where(R, ms), q = st.q, a = q.a, i = q.i;
      const pose = walkPose(st.dist, st.k, 5.6);
      let bagMode = i === iOut ? 'ground' : 'none';
      if (a.k === 'pick') {
        const b = Math.sin(Math.PI * Math.min(1, q.ms / 1300));       // bend down and come back up
        pose.lean = .62 * b; pose.hipY = 18.3 - 2.6 * b; pose.hipX = -1.6 * b;
        pose.feet = [[3.2, 0], [-2.2, 0]];
        pose.arms[0] = {to: [lerp(4, 6.8, b), 1.4, lerp(16, 11.5, b)]};
        bagMode = q.ms < 650 ? 'ground' : 'hand';
      }
      if (i > iPick && i < iThrow) { bagMode = 'hand'; pose.arms[0] = {a: .18, e: .12}; }
      if (a.k === 'throw') {
        const u = q.ms / a.dur;
        const ang = u < .4 ? lerp(.18, -1.05, smooth(u / .4)) : u < .58 ? lerp(-1.05, 2.3, smooth((u - .4) / .18)) : lerp(2.3, .3, smooth((u - .58) / .42));
        pose.arms[0] = {a: ang, e: u < .4 ? .5 : .15}; pose.lean = u < .4 ? -.08 : .14;
        bagMode = u < .52 ? 'hand' : 'fly';
      }
      draw3(P, st.p, st.h, pose);
      M.fd = st.walk && st.k > 0 ? {p: S(st.p), dir: scrDir(st.h)} : null;
      if (bagMode === 'ground') bagAt(ground[0], ground[1], 0, BS, i === iOut ? Math.min(1, q.p / .3) : 1);
      else if (bagMode === 'hand') bagAt(P.hands[0][0], P.hands[0][1], 0);
      else if (bagMode === 'fly') {
        const u = Math.min(1, (q.ms - .52 * a.dur) / 560), h0 = P.F.toS([6, 0, 36]);
        if (u < 1) bagAt(lerp(h0[0], PILE[0], u), lerp(h0[1], PILE[1], u) - 16 * Math.sin(Math.PI * u), -200 * u, BS * lerp(1, .8, u));
        else bag.setAttribute('opacity', 0);
        if (u >= 1 && flareAt < amb - 2000) flareAt = amb;
      } else bag.setAttribute('opacity', 0);
      // the fire on the pile flares when the bag lands
      const fl = over.querySelector('.flare');
      if (fl) { const e = (amb - flareAt) / 900; const s = e >= 0 && e < 1 ? 1 + .45 * Math.sin(Math.PI * Math.min(1, e * 2.2)) * (1 - e) : 1; fl.style.transform = `scale(${f2(s)})`; }
      return S(st.p)[1];
    }};
    return M;
  })();

  // ================= the street sweeper: rakes in short strokes, shuffling slowly along
  const sweeper = (() => {
    const G0 = W([538.5, 458.8]), HS = Math.PI - .2, P = Puppet(actorsL);
    const pole = {name: 'pole', g: mk('g', {}, P.g), depth: 0};
    const lines = [0, 1].map(k => mk('path', {fill: 'none', stroke: k ? '#fff' : INK, 'stroke-width': k ? 1.1 : 2.24, 'stroke-linecap': 'round'}, pole.g));
    const head = clone('rakehead'); pole.g.appendChild(head); P.extra.push(pole);
    const RA = [522.5, 450.6], SD = -1.4;
    return {el: P.g, update(ms) {
      const drift = -6 * Math.sin(2 * Math.PI * ms / 9000), m = [G0[0] + drift * Math.cos(HS), G0[1] + drift * Math.sin(HS), 0];
      const th = 2 * Math.PI * ms / 1250, s = Math.sin(th);
      const T = [10.6 + 1.4 * s, SD, 37.6 - .4 * Math.cos(th)];
      let B = [16 + 4.2 * s, SD, 8.4 - .5 * Math.max(0, Math.cos(th))];
      const v = [B[0] - T[0], B[2] - T[2]], vl = Math.hypot(v[0], v[1]); B = [T[0] + v[0] / vl * 29.4, SD, T[2] + v[1] / vl * 29.4];
      const pose = walkPose(drift, 1, 2.6);
      pose.lean = .1 + .05 * s; pose.hipY = 18.1;
      const on = u => [lerp(T[0], B[0], u), SD, lerp(T[2], B[2], u)];
      pose.arms[0] = {to: on(.27)}; pose.arms[1] = {to: on(.5)};
      const F = frame(m, HS); pole.depth = F.dep(on(.5)) + .5;
      draw3(P, m, HS, pose);
      const Ts = P.F.toS(T), Bs = P.F.toS(B), d = 'M' + P2(Ts) + 'L' + P2(Bs);
      lines.forEach(p => p.setAttribute('d', d));
      head.setAttribute('transform', `translate(${f2(Bs[0])} ${f2(Bs[1])}) rotate(${f2(-4 * s)}) translate(${-RA[0]} ${-RA[1]})`);
      return S(m)[1];
    }};
  })();

  // ================= the litterer: once littering is introduced he flicks litter towards the river, and it floats away
  const RIV = [[467, 399], [480, 404.5], [498, 410], [525, 419], [552, 430], [572, 443], [579, 457], [571, 471], [556, 484], [549, 500], [546, 520], [541, 545], [538, 568]];
  const RL = (() => { const seg = [0]; for (let i = 1; i < RIV.length; i++) seg.push(seg[i - 1] + Math.hypot(RIV[i][0] - RIV[i - 1][0], RIV[i][1] - RIV[i - 1][1])); return {pts: RIV, seg, len: seg[seg.length - 1]}; })();
  const TP = 3400, FLOAT = 20000, NF = Math.ceil((FLOAT + 2900) / TP) + 1;
  const floaters = Array.from({length: NF}, () => sprite(riverL, 0, 9));
  const litterer = (() => {
    const G0 = W([416.8, 402.6]), HL = .14, P = Puppet(actorsL), thrown = sprite(fxL, 0, 8.5);
    return {el: P.g, update(ms, amb) {
      const pose = walkPose(0, 0);
      pose.hipY = 18.3 + .25 * Math.sin(2 * Math.PI * ms / 2600);
      pose.arms[0] = {a: .5, e: .5}; pose.arms[1] = {a: -.1, e: .2};
      const go = gate('litter', amb);
      let tOp = 0;
      if (go.on) {
        const j = Math.floor(ms / TP), u = ms - j * TP, kind = [0, 2, 3, 5, 1, 7, 4][j % 7];
        const ang = u < 400 ? lerp(.5, -1.1, smooth(u / 400)) : u < 650 ? lerp(-1.1, 1.7, smooth((u - 400) / 250)) : u < 1100 ? lerp(1.7, .5, smooth((u - 650) / 450)) : .5;
        if (j * TP >= go.since) pose.arms[0] = {a: ang, e: u < 400 ? .6 : .2};
        if (j * TP >= go.since && u >= 560) {
          if (thrown.k !== kind) { thrown.querySelector('svg').setAttribute('viewBox', `${(kind % 4) * 128} ${Math.floor(kind / 4) * 128} 128 128`); thrown.k = kind; }
          const L = [449 + 9 * ((j * 37) % 7) / 7, 390 + 7 * ((j * 53) % 5) / 5], g0 = S(G0);
          if (u < 1160) { const v = (u - 560) / 600; place(thrown, lerp(g0[0] + 9, L[0], v), lerp(g0[1] - 27, L[1], v) - 9 * Math.sin(Math.PI * v), 540 * v, 1, 1); tOp = 1; }
          else if (u < 2300) { place(thrown, L[0], L[1], 540, 1, 1); tOp = 1; }
          else if (u < 2900) { const v = smooth((u - 2300) / 600); place(thrown, lerp(L[0], RIV[0][0], v), lerp(L[1], RIV[0][1], v), 540 + 90 * v, 1, 1 - v); tOp = 1 - v; }
        }
      }
      if (!tOp) thrown.setAttribute('opacity', 0);
      draw3(P, G0, HL, pose);
      // the river carries each piece down past the bridge and off the edge of the block
      for (let i = 0; i < NF; i++) {
        const J = Math.floor(ms / TP), j = J - ((J - i) % NF + NF) % NF, ft = ms - (j * TP + 2900), el = floaters[i];
        if (!go.on || j * TP < go.since || ft < 0 || ft > FLOAT || j < 0) { if (el.vis !== 0) { el.setAttribute('opacity', 0); el.vis = 0; } continue; }
        const kind = [0, 2, 3, 5, 1, 7, 4][j % 7];
        if (el.k !== kind) { el.querySelector('svg').setAttribute('viewBox', `${(kind % 4) * 128} ${Math.floor(kind / 4) * 128} 128 128`); el.k = kind; }
        const p = along(RL, ft / FLOAT * RL.len), side = 2.4 * Math.sin(j * 1.7 + ft / 900);
        place(el, p[0] + side * .4, p[1] + side * .5 + .6 * Math.sin(ft / 400), 30 * Math.sin(ft / 1300 + j), 1, Math.min(1, ft / 500, (FLOAT - ft) / 900)); el.vis = 1;
      }
      return S(G0)[1];
    }};
  })();

  // ================= shared roads for the vehicles (her road centrelines, screen points turned into world ones)
  const RD = {};
  Object.entries({P0: [391.6, 453.3], J0: [419, 465.6], CN: [435.17, 459.97], M1: [478.95, 472.54], M1b: [484.65, 474.17], X: [500, 478.6], B0: [516.78, 483.39],
    L1: [455, 482], L2: [375.09, 512.85], PT: [339, 526.6], L3: [473.09, 475.05], Y: [398, 473.6], E: [706.93, 440.42],
    R0: [592, 411.06], Qj: [616, 417.2], Hc: [642.5, 403.8], F3: [636.6, 399.2], G: [650, 412],
    P349: [349.97, 491.29], H1: [294.76, 473.48], JW: [260, 486.6], S: [226, 499.4], K1: [222, 474], JN: [476, 473.8], PB: [352, 521.7], JB: [380, 511.6], DB: [402, 518.5]}).forEach(([k, v]) => { RD[k] = W(v); });
  const BRe = bridge(), BRw = [...BRe.slice(0, -1).reverse(), RD.B0];
  // the incinerator: drive up past its spur, then reverse round into the spur so the back of the lorry is at her door
  const toInc = [RD.M1, RD.M1b, RD.B0, ...BRe, RD.E, RD.R0], backInc = [RD.R0, RD.Qj, RD.Hc, RD.F3], fromInc = [RD.F3, RD.G, RD.E, ...BRw, RD.M1b, RD.M1];
  const DOOR = [[627, 386], [631, 388], [624, 389], [629, 384], [632, 385], [625, 390]];
  const sx = (s0, n) => { let x = Math.sin(s0 * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
  const scrDir = h => { const v = [Math.cos(h), K * Math.sin(h)], l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  // a vehicle's round fits a whole number of times into the master loop; the spare time goes into its stops
  const VL = 12;
  function syncRound(R, padTags, T, base, wts) {
    const n = Math.max(1, Math.floor(T / base.T)), pad = T / n - base.T, w = wts || padTags.map(() => 1 / padTags.length);
    padTags.forEach((tg, k) => { const i = R.acts.findIndex(a => a.tag === tg); R.acts[i].dur = base.durs[i] + pad * w[k]; });
    return round(R.acts, {noTurns: true});
  }

  // ================= the dust cart: loads from the skip, then alternately takes it to the landfill pit or the incinerator
  const truck = (() => {
    const V = 46, ease = true, r = RD;
    const R = round([
      {k: 'load', dur: 3400, tag: 'load'},
      {path: lane(rounded([r.P0, r.J0, r.CN, r.M1, r.X], 14), VL), v: V, ease},
      {k: 'wait', dur: 450},
      {path: rounded([r.X, r.M1, r.L1, r.L2, r.PT], 14), v: V * .7, ease, rev: true},
      {k: 'tip', dur: 4600, tag: 'tip', to: 'pit'},
      {path: lane(rounded([r.PT, r.L2, r.L3, r.CN, r.Y], 12), VL), v: V, ease},
      {k: 'wait', dur: 450},
      {path: rounded([r.Y, r.J0, r.P0], 14), v: V * .5, ease, rev: true},
      {k: 'load', dur: 3400, tag: 'load2'},
      {path: lane(rounded([r.P0, r.J0, r.CN, ...toInc], 14), VL), v: V, ease},
      {k: 'wait', dur: 450},
      {path: rounded(backInc, 9), v: V * .4, ease, rev: true},
      {k: 'tip', dur: 4600, tag: 'tip2', to: 'door'},
      {path: lane(rounded([...fromInc, r.CN, r.Y], 13), VL), v: V, ease},
      {k: 'wait', dur: 450},
      {path: rounded([r.Y, r.J0, r.P0], 14), v: V * .5, ease, rev: true},
    ], {noTurns: true});
    const BROWN = '#7a6557', GREY = '#939598', DARK = '#404041', GLASS = '#95d7df', sw = .8;
    const side = (f0, f1, u, sd) => ({face: sd > 0 ? '+s' : '-s', pts: [[f0, sd, u], [f1, sd, u]]});
    const parts = [
      {type: 'box', lo: [-23, -6, 2.4], hi: [23, 6, 5], fill: DARK, sw, bias: -2},
      {type: 'box', lo: [12.5, -7.4, 4.6], hi: [25, 7.4, 20.5], fill: BROWN, sw, decals: [
        {face: '+f', pts: [[25, -6, 12.4], [25, 6, 12.4], [25, 6, 18.6], [25, -6, 18.6]], fill: GLASS},
        {face: '+f', pts: [[25, -7, 5.3], [25, 7, 5.3], [25, 7, 7.6], [25, -7, 7.6]], fill: DARK},
        {face: '+s', pts: [[16.5, 7.4, 12.4], [23, 7.4, 12.4], [23, 7.4, 18.6], [16.5, 7.4, 18.6]], fill: GLASS},
        {face: '-s', pts: [[16.5, -7.4, 12.4], [23, -7.4, 12.4], [23, -7.4, 18.6], [16.5, -7.4, 18.6]], fill: GLASS},
        {face: '+s', pts: [[15, 7.4, 6], [15, 7.4, 17.5]]}, {face: '-s', pts: [[15, -7.4, 6], [15, -7.4, 17.5]]}]},
      {type: 'box', lo: [-18, -7.6, 4.6], hi: [12, 7.6, 23], fill: BROWN, sw, tilt: true, decals: [
        side(-15, -9, 20.2, 7.6), side(-5, 2, 20.2, 7.6), side(5, 9.5, 20.2, 7.6), side(-15, -9, 20.2, -7.6), side(-5, 2, 20.2, -7.6), side(5, 9.5, 20.2, -7.6),
        {face: '+u', pts: [[-12, -4, 23], [-12, 4, 23]]}, {face: '+u', pts: [[-2, -4, 23], [-2, 4, 23]]}, {face: '+u', pts: [[7, -4, 23], [7, 4, 23]]}]},
      {type: 'box', lo: [-25, -7.3, 4.2], hi: [-18, 7.3, 21.5], fill: GREY, sw, tilt: true, decals: [
        {face: '-f', pts: [[-25, -5.4, 8.6], [-25, 5.4, 8.6], [-25, 5.4, 18.4], [-25, -5.4, 18.4]], fill: '#58595b'},
        {face: '+s', pts: [[-24.4, 7.3, 19.6], [-18.6, 7.3, 8]]}, {face: '-s', pts: [[-24.4, -7.3, 19.6], [-18.6, -7.3, 8]]}]},
    ];
    [[-12, -6.7], [-12, 6.7], [15.5, -6.7], [15.5, 6.7]].forEach(([f, s_]) => parts.push({type: 'wheel', c: [f, s_, 4.1], r: 4.1, rh: 1.7, w: 2.4, fill: '#6d6e71', sw, hubFill: INK}));
    const lorry = Model(actorsL, parts);
    // rubbish: bags from the skip into the hopper, then out of the tipped body into the pit or the incinerator door
    const pieces = Array.from({length: 6}, (_, i) => { const e = i % 2 ? sprite(fxL, 6, 7) : clone('pbag'); if (!(i % 2)) fxL.appendChild(e); e.setAttribute('opacity', 0); return e; });
    const SKIP = [[322, 452], [336, 455], [345, 451], [330, 449]], PIT = [[303, 553], [316, 557], [296, 560], [323, 551], [309, 563], [289, 556]];
    const piece = (e, i, x, y, rot, sc, op) => { if (i % 2) place(e, x, y, rot, sc, op); else { e.setAttribute('transform', `translate(${f2(x)} ${f2(y)}) rotate(${f2(rot)}) scale(${f2(.56 * sc)}) translate(-329 -411)`); e.setAttribute('opacity', f2(op)); } };
    const base = {T: R.T, durs: R.acts.map(a => a.dur)};
    let RR = R, TOFF = 0;
    const M = {el: lorry.g, get R() { return RR; }, get off() { return TOFF; }, fd: null,
      sync(T, off, sp) { const a = sp == null ? .5 : sp; RR = syncRound(R, ['load', 'load2'], T, base, [a, 1 - a]); TOFF = off; },
      state(ms) { return where(RR, ms + TOFF); },
      foot(ms) { const st = where(RR, ms + TOFF); return [{rect: true, c: st.p, h: st.h, hl: 26, hw: 9}]; },
      update(ms) {
        const st = where(RR, ms + TOFF), q = st.q, a = q.a;
        let tip = 0;
        if (a.k === 'tip') { const u = q.ms; tip = u < 1300 ? smooth(u / 1300) : u < 3300 ? 1 : 1 - smooth((u - 3300) / 1200); }
        const moving = a.path ? Math.sin(Math.PI * q.p) : 0, m = [st.p[0], st.p[1], (st.p[2] || 0) + .3 * Math.sin(q.ms / 70) * moving];
        lorry.update(m, st.h, {f0: -25, u0: 4.2, ang: .56 * tip});
        M.fd = a.path && q.p > 0 && q.p < 1 ? {p: S(st.p), dir: scrDir(st.h + (a.rev ? Math.PI : 0))} : null;
        pieces.forEach(e => e.setAttribute('opacity', 0));
        if (a.k === 'load') {
          const hopS = lorry.scr([-25.5, 0, 14]), t0 = a.dur - 3400;
          SKIP.forEach((s_, i) => { const u = (q.ms - t0 - 300 - i * 700) / 650; if (u >= 0 && u <= 1) piece(pieces[i], i, lerp(s_[0], hopS[0], u), lerp(s_[1], hopS[1], u) - 20 * Math.sin(Math.PI * u), 180 * u, 1, Math.min(1, u / .1, (1 - u) / .12)); });
        }
        if (a.k === 'tip') {
          const o = lorry.scr([-25, 0, 14], true), D = a.to === 'pit' ? PIT : DOOR, sc = a.to === 'pit' ? 1 : .8;
          D.forEach((p, i) => { const u = (q.ms - 900 - i * 260) / 750; if (u >= 0 && u <= 1.9) { const v = Math.min(1, u); piece(pieces[i], i, lerp(o[0], p[0], v), lerp(o[1], p[1], v * v) - 4 * Math.sin(Math.PI * v), 220 * v, sc, Math.min(1, u / .08, (1.9 - u) / (a.to === 'pit' ? .5 : .15), a.to === 'pit' ? 1 : (1.15 - v) / .3)); } });
        }
        return S(st.p)[1] + 3;
      }};
    return M;
  })();

  // ================= the flatbed: an open lorry with wooden sides, heaped with rubbish; collects from the houses and the flats,
  // then tips at the open dump, and on its next run at the incinerator. Bits blow off the top as it goes.
  const flatbed = (() => {
    const V = 30, ease = true, r = RD;
    const out = [r.K1, r.JW, r.H1, r.P349, r.CN];
    const R = round([
      {k: 'collect', dur: 4200, tag: 'col1'},
      {path: lane(rounded([...out, r.JN, r.PB], 13), VL), v: V, ease},
      {k: 'wait', dur: 450},
      {path: rounded([r.PB, r.JB, r.DB], 11), v: V * .55, ease, rev: true},
      {k: 'tip', dur: 4800, tag: 'tip', to: 'dump'},
      {path: lane(rounded([r.DB, r.JB, r.JN, r.CN, r.P349, r.H1, r.JW, r.S], 12), VL), v: V, ease},
      {k: 'wait', dur: 450},
      {path: rounded([r.S, r.JW, r.K1], 12), v: V * .55, ease, rev: true},
      {k: 'collect', dur: 4200, tag: 'col2'},
      {path: lane(rounded([...out, ...toInc], 13), VL), v: V, ease},
      {k: 'wait', dur: 450},
      {path: rounded(backInc, 9), v: V * .45, ease, rev: true},
      {k: 'tip', dur: 4800, tag: 'tip2', to: 'door'},
      {path: lane(rounded([...fromInc, r.CN, r.P349, r.H1, r.JW, r.S], 13), VL), v: V, ease},
      {k: 'wait', dur: 450},
      {path: rounded([r.S, r.JW, r.K1], 12), v: V * .55, ease, rev: true},
    ], {noTurns: true});
    // her colours: a mustard cab and bonnet, wooden sides on a dark chassis
    const CAB = '#e0a73c', WOOD = '#c49a6c', PLANK = '#a97c50', DARK = '#404041', GLASS = '#95d7df', sw = .8;
    const plank = (sd, u) => ({face: sd > 0 ? '+s' : '-s', pts: [[-23.6, sd, u], [6.6, sd, u]], w: .55});
    const post = (sd, f) => ({face: sd > 0 ? '+s' : '-s', pts: [[f, sd, 5.6], [f, sd, 16]], w: .7});
    const parts = [
      {type: 'box', lo: [-23, -5.8, 2.4], hi: [24, 5.8, 5.2], fill: DARK, sw, bias: -2},
      {type: 'box', lo: [17, -6, 5], hi: [25.5, 6, 12.6], fill: CAB, sw, decals: [
        {face: '+f', pts: [[25.5, -3.6, 6.6], [25.5, 3.6, 6.6], [25.5, 3.6, 11.2], [25.5, -3.6, 11.2]], fill: DARK},
        {face: '+f', pts: [[25.5, -5.6, 8], [25.5, -4.3, 8], [25.5, -4.3, 9.6], [25.5, -5.6, 9.6]], fill: '#ffffff'},
        {face: '+f', pts: [[25.5, 4.3, 8], [25.5, 5.6, 8], [25.5, 5.6, 9.6], [25.5, 4.3, 9.6]], fill: '#ffffff'},
        {face: '+u', pts: [[18.5, -3, 12.6], [24, -3, 12.6]]}, {face: '+u', pts: [[18.5, 3, 12.6], [24, 3, 12.6]]}]},
      {type: 'box', lo: [8.2, -7.2, 5], hi: [17, 7.2, 21.4], fill: CAB, sw, decals: [
        {face: '+f', pts: [[17, -6.2, 13.4], [17, 6.2, 13.4], [17, 6.2, 19.8], [17, -6.2, 19.8]], fill: GLASS},
        {face: '+s', pts: [[10.4, 7.2, 13.4], [15.4, 7.2, 13.4], [15.4, 7.2, 19.6], [10.4, 7.2, 19.6]], fill: GLASS},
        {face: '-s', pts: [[10.4, -7.2, 13.4], [15.4, -7.2, 13.4], [15.4, -7.2, 19.6], [10.4, -7.2, 19.6]], fill: GLASS},
        {face: '+s', pts: [[9.6, 7.2, 6], [9.6, 7.2, 18.6]]}, {face: '-s', pts: [[9.6, -7.2, 6], [9.6, -7.2, 18.6]]}]},
      {type: 'box', lo: [-24, -8, 5.2], hi: [7, 8, 16.4], fill: WOOD, topFill: '#7d6047', sw, tilt: true, decals: [
        plank(8, 8.9), plank(8, 12.6), plank(-8, 8.9), plank(-8, 12.6), post(8, -9), post(8, -.5), post(-8, -9), post(-8, -.5),
        {face: '-f', pts: [[-24, -7.4, 8.9], [-24, 7.4, 8.9]], w: .55}, {face: '-f', pts: [[-24, -7.4, 12.6], [-24, 7.4, 12.6]], w: .55},
        {face: '+f', pts: [[7, -7.4, 8.9], [7, 7.4, 8.9]], w: .55}, {face: '+f', pts: [[7, -7.4, 12.6], [7, 7.4, 12.6]], w: .55}]},
      {type: 'heap', lo: [-23.4, -7.4], hi: [6.4, 7.4], u0: 16.4, H: 9, fill: '#808285', sw: .7, tilt: true, bias: 6, items: [
        {bag: 1, X: -.55, Y: -.2, sc: .42, th: .3, rot: -12}, {bag: 1, X: .3, Y: .35, sc: .38, th: .55, rot: 14}, {bag: 1, X: .62, Y: -.45, sc: .34, th: .8, rot: -4},
        {kind: 2, size: 5.5, X: -.1, Y: -.5, th: .4, rot: 30}, {kind: 5, size: 5, X: .05, Y: .1, th: .7, rot: -20}, {kind: 3, size: 5, X: -.75, Y: .45, th: .5, rot: 70},
        {kind: 1, size: 4.6, X: .5, Y: .1, th: .9, rot: 10}, {kind: 7, size: 4.4, X: -.3, Y: .55, th: .6, rot: -40}]},
    ];
    [[-14.5, -6.6], [-14.5, 6.6], [17, -6.6], [17, 6.6]].forEach(([f, s_]) => parts.push({type: 'wheel', c: [f, s_, 4.3], r: 4.3, rh: 1.8, w: 2.5, fill: '#6d6e71', sw, hubFill: INK}));
    const lorry = Model(actorsL, parts), heap = parts.find(p => p.type === 'heap');
    const pieces = Array.from({length: 6}, (_, i) => { const e = i % 2 ? sprite(fxL, [2, 5, 3][i >> 1], 6.5) : clone('pbag'); if (!(i % 2)) fxL.appendChild(e); e.setAttribute('opacity', 0); return e; });
    const piece = (e, i, x, y, rot, sc, op) => { if (i % 2) place(e, x, y, rot, sc, op); else { e.setAttribute('transform', `translate(${f2(x)} ${f2(y)}) rotate(${f2(rot)}) scale(${f2(.5 * sc)}) translate(-329 -411)`); e.setAttribute('opacity', f2(op)); } };
    const HOUSE = [[212, 456], [237, 461], [196, 468]], DUMP = [[428, 528], [437, 532], [445, 525], [432, 538], [449, 534], [440, 529]];
    const spill = Array.from({length: 8}, (_, i) => sprite(fxL, [6, 2, 5, 3, 6, 1, 7, 6][i], 4.2)), SP = 650;
    const base = {T: R.T, durs: R.acts.map(a => a.dur)};
    const iC1 = R.find('col1'), iC2 = R.find('col2');
    let RR = R, TOFF = 0;
    // how full the bed is at a moment of the round: fills at the houses, empties when it tips
    function fillAt(q) {
      const a = q.a;
      if (a.k === 'collect') return c01((q.ms - 400) / (a.dur - 1400));
      if (a.k === 'tip') return 1 - smooth(c01((q.ms - 1000) / 2400));
      const i = q.i, after = k => RR.acts.findIndex((b, j) => j > k && b.k === 'tip');
      const t1 = after(iC1), t2 = after(iC2);
      return (i > iC1 && i < t1) || (i > iC2 && i < t2) ? 1 : 0;
    }
    const M = {el: lorry.g, get R() { return RR; }, get off() { return TOFF; }, fd: null,
      sync(T, off, sp) { const a = sp == null ? .5 : sp; RR = syncRound(R, ['col1', 'col2'], T, base, [a, 1 - a]); TOFF = off; },
      foot(ms) { const st = where(RR, ms + TOFF); return [{rect: true, c: st.p, h: st.h, hl: 26, hw: 9}]; },
      update(ms) {
        const st = where(RR, ms + TOFF), q = st.q, a = q.a;
        let tip = 0;
        if (a.k === 'tip') { const u = q.ms; tip = u < 1200 ? smooth(u / 1200) : u < 3500 ? 1 : 1 - smooth((u - 3500) / 1200); }
        const moving = a.path ? Math.sin(Math.PI * q.p) : 0, m = [st.p[0], st.p[1], (st.p[2] || 0) + .4 * Math.sin(q.ms / 60) * moving];
        heap.k = fillAt(q);
        lorry.update(m, st.h, {f0: -24, u0: 5, ang: .6 * tip});
        M.fd = a.path && q.p > 0 && q.p < 1 && heap.k > .5 ? {p: S(st.p), dir: scrDir(st.h + (a.rev ? Math.PI : 0))} : null;
        pieces.forEach(e => e.setAttribute('opacity', 0));
        if (a.k === 'collect') {
          // a bag or a bundle comes out of the houses and flats every second or two and is thrown up onto the load
          const nB = Math.max(3, Math.round((a.dur - 1200) / 1600)), gap = (a.dur - 1200) / nB;
          for (let j = 0; j < nB; j++) { const u = (q.ms - 300 - j * gap) / 800; if (u < 0 || u > 1) continue; const h = HOUSE[j % 3], e = j % 2 ? 1 : 0, to = lorry.scr([-15 + 18 * ((j * .37) % 1), (j % 3 - 1) * 3, 17 + 7 * heap.k]); piece(pieces[e + 2 * (j % 3)], e + 2 * (j % 3), lerp(h[0], to[0], u), lerp(h[1], to[1], u) - 15 * Math.sin(Math.PI * u), 140 * u, 1, Math.min(1, u / .12, (1 - u) / .1)); }
        }
        if (a.k === 'tip') {
          const o = lorry.scr([-24.5, 0, 13], true), D = a.to === 'dump' ? DUMP : DOOR;
          D.forEach((p, i) => { const u = (q.ms - 1000 - i * 280) / 700; if (u >= 0 && u <= 1.9) { const v = Math.min(1, u); piece(pieces[i], i, lerp(o[0], p[0], v), lerp(o[1], p[1], v * v) - 3 * Math.sin(Math.PI * v), 200 * v, a.to === 'dump' ? 1 : .8, Math.min(1, u / .08, (1.9 - u) / (a.to === 'dump' ? .6 : .15), a.to === 'dump' ? 1 : (1.15 - v) / .3)); } });
        }
        // bits blowing off the top as it drives: they drop to the road, lie there a few seconds and fade
        const now = ms + TOFF;
        spill.forEach(e => { e.used = 0; });
        for (let k = Math.floor((now - 6000) / SP); k <= Math.floor(now / SP); k++) {
          const tk = k * SP, e0 = now - tk; if (e0 < 0 || sx(k, 1) > .5) continue;
          const sk = where(RR, tk), qk = sk.q;
          if (!qk.a.path || qk.p <= .05 || qk.p >= .95 || fillAt(qk) < .6) continue;
          const el = spill[((k % 8) + 8) % 8]; if (el.used) continue; el.used = 1;
          const F = frame(sk.p, sk.h), sd = sx(k, 2) < .5 ? -1 : 1, f = lerp(-22, 4, sx(k, 3)), top = F.toS([f, sd * 8, 18]), gnd = F.toS([f - 4, sd * 12.5, 0]);
          const u = Math.min(1, e0 / 420), op = e0 < 5200 ? 1 : 1 - (e0 - 5200) / 800;
          if (el.k !== k) { const kind = [6, 2, 5, 3, 1, 7][Math.floor(sx(k, 4) * 6)]; el.querySelector('svg').setAttribute('viewBox', `${(kind % 4) * 128} ${Math.floor(kind / 4) * 128} 128 128`); el.k = k; }
          place(el, lerp(top[0], gnd[0], u), lerp(top[1], gnd[1], u * u), 300 * sx(k, 5) + 200 * u, .9, Math.max(0, op));
        }
        spill.forEach(e => { if (!e.used) e.setAttribute('opacity', 0); });
        return S(st.p)[1] + 3;
      }};
    return M;
  })();

  // ================= the waste picker: gathers recyclables at the open dump into a big sack, carries it on their back
  // over the bridge to the recycling centre, empties it at the door and walks back
  const picker = (() => {
    const PK = W([453, 496.5]), LR = W([447, 485.1]), DP = W([516, 391.5]), r = RD;
    const route = [PK, LR, r.L3, r.M1, r.M1b, r.B0, ...BRe, r.E, DP];
    const ACTS0 = [
      {k: 'pick', dur: 5200, faceTo: [466, 512], tag: 'pick'},
      {path: lane(route, 13), v: 23, tag: 'out'},
      {k: 'drop', dur: 2800, faceTo: [517, 372], tag: 'drop'},
      {path: lane(route.slice().reverse(), 13), v: 29, tag: 'back'},
    ];
    const R = round(ACTS0, {turn: 1.3});
    const base = {T: R.T}, iPick = R.find('pick'), iDrop = R.find('drop'), iOut = R.find('out'), iBack = R.find('back');
    const P = Puppet(actorsL);
    // her sack: off-white woven bag, tied at the neck, with bottles and cans poking out of the top
    const sack = {name: 'sack', g: mk('g', {}, P.g), depth: 0};
    const body = mk('path', {fill: '#ece5d3', stroke: INK, 'stroke-width': .75, 'stroke-linejoin': 'round'}, sack.g);
    const weave = mk('path', {fill: 'none', stroke: '#b9ae95', 'stroke-width': .5}, sack.g);
    const tops = [['#95d7df', -2.2, -1.2, 16], ['#8fad84', .6, -1.6, -10], ['#dd6133', 2.6, -.8, 24]].map(([c, x, y, rot]) => ({x, y, rot, el: mk('rect', {width: 1.8, height: 3.6, rx: .5, fill: c, stroke: INK, 'stroke-width': .45}, sack.g)}));
    const neck = mk('path', {fill: 'none', stroke: INK, 'stroke-width': .7, 'stroke-linecap': 'round'}, sack.g);
    P.extra.push(sack);
    const bits = Array.from({length: 5}, (_, i) => sprite(fxL, [2, 5, 3, 1, 2][i], 4.6));
    const GROUND = [[459, 501], [462, 504], [456, 503], [461, 499], [458, 506]];
    function drawSack(c, sz, rot) {
      const w = 13 * sz, h = 15 * sz, x = c[0], y = c[1];
      const pt = (u, v) => { const ca = Math.cos(rot), sa = Math.sin(rot); return P2([x + u * w * ca - v * h * sa, y + u * w * sa + v * h * ca]); };
      body.setAttribute('d', `M${pt(-.22, -.5)}Q${pt(-.62, -.2)} ${pt(-.52, .22)}Q${pt(-.45, .56)} ${pt(0, .55)}Q${pt(.45, .56)} ${pt(.52, .22)}Q${pt(.62, -.2)} ${pt(.22, -.5)}Q${pt(0, -.44)} ${pt(-.22, -.5)}Z`);
      weave.setAttribute('d', `M${pt(-.4, .05)}Q${pt(0, .14)} ${pt(.42, .05)}M${pt(-.36, .3)}Q${pt(0, .38)} ${pt(.38, .3)}`);
      neck.setAttribute('d', `M${pt(-.2, -.46)}Q${pt(0, -.38)} ${pt(.2, -.46)}`);
      tops.forEach(t => { const q = [x + (t.x * sz) * Math.cos(rot) - (-h * .5 / 1 + t.y) * Math.sin(rot), y + (t.x * sz) * Math.sin(rot) + (-h * .5 + t.y) * Math.cos(rot)]; t.el.setAttribute('transform', `translate(${f2(q[0])} ${f2(q[1])}) rotate(${f2(t.rot + rot * 57.3)}) translate(-.9 -3.4)`); t.el.style.display = sz > .7 ? '' : 'none'; });
    }
    let RR = R, TOFF = 0;
    const M = {el: P.g, get R() { return RR; }, fd: null,
      sync(T, off) { const n = Math.max(1, Math.floor(T / base.T)); ACTS0[0].dur = 5200 + T / n - base.T; RR = round(ACTS0, {turn: 1.3}); TOFF = off; },
      foot(ms) { return [{c: where(RR, ms + TOFF).p, r: 6}]; },
      update(ms) {
        const st = where(RR, ms + TOFF), q = st.q, a = q.a, i = q.i;
        const pose = walkPose(st.dist, st.k, 5.4);
        pose.lean += .2; pose.hipY -= .4;
        // fullness of the sack over the round
        let sz = i > iPick && i < iDrop ? 1 : .55, sackAt = [-6.2, 0, 24.5], srot = -.25;
        pose.arms[0] = {to: [-1.4, 2.3, 32.6]};
        if (a.k === 'pick') {
          // bend, pick something up, toss it over the shoulder into the sack, again and again; the sack fills up
          const u = q.ms / a.dur, ph = q.ms / 1300, n = Math.floor(ph), w = ph - n, cyc = q.ms < a.dur - 500 ? Math.sin(Math.PI * Math.min(1, w / .6)) : 0;
          sz = .55 + .45 * smooth(u);
          pose.lean = .25 + .5 * cyc; pose.hipY = 18.3 - 2.2 * cyc; pose.hipX = -1.3 * cyc;
          pose.feet = [[3, 0], [-2, 0]];
          pose.arms[1] = w < .6 ? {to: [lerp(5, 7.5, cyc), -1.6, lerp(17, 8.5, cyc)]} : {to: [lerp(4, -3, (w - .6) / .4), -2.4, lerp(20, 31, (w - .6) / .4)]};
          bits.forEach((el, k) => {
            const v = (w - .58) / .38, g = GROUND[n % 5];
            if (k === n % 5 && v >= 0 && v <= 1 && q.ms < a.dur - 500) { const fr = P.hands[1], to = P.F.toS([-6.5, 0, 31.5]); place(el, lerp(fr[0], to[0], v), lerp(fr[1], to[1], v) - 6 * Math.sin(Math.PI * v), 300 * v, 1, Math.min(1, v / .1, (1 - v) / .2)); }
            else if (k === n % 5 && w < .3 && q.ms < a.dur - 500) place(el, g[0], g[1], 40 * k, 1, Math.min(1, w / .1));
            else el.setAttribute('opacity', 0);
          });
        } else if (a.k === 'drop') {
          const u = q.ms / a.dur, sw_ = u < .25 ? smooth(u / .25) : u < .75 ? 1 : 1 - smooth((u - .75) / .25);
          sackAt = [lerp(-6.2, 7, sw_), lerp(0, 1.5, sw_), lerp(24.5, 12, sw_)]; srot = lerp(-.25, 1.9, sw_);
          sz = u < .3 ? 1 : u < .7 ? lerp(1, .55, (u - .3) / .4) : .55;
          pose.arms[0] = {to: [lerp(-1.4, 7.5, sw_), lerp(2.3, 2, sw_), lerp(32.6, 18, sw_)]}; pose.arms[1] = {to: [lerp(4, 7.5, sw_), -2, lerp(18, 14, sw_)]};
          pose.lean = .2 + .25 * sw_;
          GROUND.forEach((g, k) => { const v = (u - .3 - k * .07) / .2; const el = bits[k]; if (v >= 0 && v <= 1) { const from = P.F.toS([9, 1, 14]); place(el, lerp(from[0], 517, v), lerp(from[1], 374, v) - 8 * Math.sin(Math.PI * v), 260 * v, 1, Math.min(1, v / .1, (1 - v) / .2)); } else el.setAttribute('opacity', 0); });
        } else bits.forEach(e => e.setAttribute('opacity', 0));
        if (i === iBack) pose.lean -= .12;
        draw3(P, st.p, st.h, pose);
        const F = P.F; sack.depth = F.dep(sackAt) + .1;
        drawSack(F.toS(sackAt), sz, srot * (Math.cos(st.h) >= 0 ? 1 : -1) * .6);
        M.fd = st.walk && i === iOut && st.k > 0 ? {p: S(st.p), dir: scrDir(st.h)} : null;
        return S(st.p)[1];
      }};
    return M;
  })();

  // ================= smoke from the fires, drifting with the same wind that blows the debris to the left
  const FIRES = [['fire1', [299, 386]], ['fire2', [474.5, 319]], ['fire3', [471.5, 506]]];
  const puffs = FIRES.map(([g, at_]) => ({g, at: at_, el: Array.from({length: 6}, () => mk('circle', {r: 1, fill: '#8a8c8f', stroke: '#58595b', 'stroke-width': .5, opacity: 0}, smokeL))}));
  const BLOW = [['deb2', [327, 448], [296, 436]], ['deb5', [452, 512], [424, 502]], ['deb1', [318, 418], [296, 427]]];
  const bits = BLOW.map(([g, a, b], i) => ({g, a, b, el: [sprite(fxL, 6, 4.2), sprite(fxL, [5, 2, 6][i], 5)]}));

  // ---------- gates: smoke, debris and litter start once the figure has introduced them, and stay
  const GATES = {fire1: gateAt('fire1'), fire2: gateAt('fire2'), fire3: gateAt('fire3'), deb1: gateAt('deb1'), deb2: gateAt('deb2'), deb5: gateAt('deb5'), litter: gateAt('litterbits')};
  const since = {};
  let storyT = 0;
  function gate(name, amb) {
    const T = GATES[name]; if (T == null) return {on: false};
    if (storyT < T) { since[name] = null; return {on: false}; }
    if (since[name] == null) since[name] = amb;
    return {on: true, since: since[name], age: amb - since[name]};
  }
  // ---------- her orange flow arrows on the roads are drawn in behind whoever carries the waste along them, and then stay.
  // Arrows nobody travels along appear when the figure introduces the flows, as before.
  const FLOW = (() => {
    const els = [...over.querySelectorAll('.g-flowf path'), ...over.querySelectorAll('.g-flowr path')], heads = [...over.querySelectorAll('.g-flowhead path')];
    const defs = mk('defs', {}, over), MOV = [0, 1, 2, 3, 6, 8, 10, 14], gateT = gateAt('flowf');
    const F = els.map((el, i) => {
      const rv = !!el.closest('.g-flowr'), L = el.getTotalLength(), n = Math.max(2, Math.ceil(L / 2)), pts = [];
      for (let k = 0; k <= n; k++) { const q = el.getPointAtLength(L * k / n); pts.push([q.x, q.y, L * k / n]); }
      const end = rv ? pts[0] : pts[n];
      const head = heads.find(h => { const b = h.getBBox(); return Math.hypot(b.x + b.width / 2 - end[0], b.y + b.height / 2 - end[1]) < 9; });
      const f = {el, rv, L, pts, head, iv: [], key: '', last: {}, mov: MOV.includes(i)};
      if (f.mov && els.length === 15) {
        // the mask covers only the arrow's own box: a full-figure mask is redrawn every frame and costs most of the frame
        const bb = el.getBBox(), m = mk('mask', {id: 'fmask' + i, maskUnits: 'userSpaceOnUse', x: f2(bb.x - 8), y: f2(bb.y - 8), width: f2(bb.width + 16), height: f2(bb.height + 16)}, defs);
        f.mp = mk('path', {d: el.getAttribute('d'), fill: 'none', stroke: '#fff', 'stroke-width': 12, 'stroke-dasharray': `0 ${f2(L + 40)}`}, m);
        el.setAttribute('mask', `url(#fmask${i})`);
        if (head) head.style.opacity = 0;
      } else f.mov = false;
      return f;
    });
    const near = (f, p) => { let bi = 0, bd = 1e9; f.pts.forEach((q, k) => { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (d < bd) { bd = d; bi = k; } }); return [bi, Math.sqrt(bd)]; };
    // the start of the long road arrow comes from the flats beyond the houses, where nobody walks: it is there from the start
    const pre = {1: [0, F[1] && F[1].pts.length ? F[1].pts[near(F[1], [262, 485.8])[0]][2] : 0]};
    function add(f, a, b) {
      if (b < a) [a, b] = [b, a];
      const iv = f.iv.concat([[Math.max(0, a), Math.min(f.L, b)]]).sort((x, y) => x[0] - y[0]), out = [];
      for (const v of iv) { const l = out[out.length - 1]; if (l && v[0] <= l[1] + 3) l[1] = Math.max(l[1], v[1]); else out.push(v.slice()); }
      f.iv = out;
    }
    function apply(f) {
      const key = f.iv.map(v => v[0].toFixed(0) + '-' + v[1].toFixed(0)).join();
      if (key === f.key) return; f.key = key;
      let d = '0', at = 0;
      f.iv.forEach(([a, b]) => { d += ` ${f2(a - at)} ${f2(b - a)}`; at = b; });
      f.mp.setAttribute('stroke-dasharray', d + ` ${f2(f.L + 40)}`);
      if (f.head) { const e = f.rv ? 0 : f.L, done = f.iv.some(v => v[0] <= e + 4 && v[1] >= e - 4); f.head.style.opacity = done ? '' : 0; }
    }
    let on = false;
    return {
      clear() { F.forEach(f => { if (f.mov) { f.iv = []; f.last = {}; apply(f); } }); on = false; },
      update(storyT, movers) {
        if (gateT == null) return;
        if (storyT < gateT) { if (on) this.clear(); return; }
        if (!on) { on = true; for (const i in pre) if (F[i] && F[i].mov) { add(F[i], pre[i][0], pre[i][1]); apply(F[i]); } }
        movers.forEach((M, id) => {
          const fd = M.fd;
          F.forEach(f => {
            if (!f.mov) return;
            if (!fd) { delete f.last[id]; return; }
            const [k, d] = near(f, fd.p);
            if (d > 11) { delete f.last[id]; return; }
            const a = f.pts[Math.max(0, k - 1)], b = f.pts[Math.min(f.pts.length - 1, k + 1)], tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            const dot = ((b[0] - a[0]) * fd.dir[0] + (b[1] - a[1]) * fd.dir[1]) / tl * (f.rv ? -1 : 1);
            if (dot < .5) { delete f.last[id]; return; }
            const sNow = f.pts[k][2], last = f.last[id];
            add(f, last != null && Math.abs(sNow - last) < 30 ? last : sNow - 1, sNow + (f.rv ? -1 : 1));
            f.last[id] = sNow; apply(f);
          });
        });
      }
    };
  })();

  // ---------- the master loop is two of the cart man's rounds; each vehicle and the picker fit a whole number of rounds into it,
  // phased (found by sampling every round with tools/t5probe.js) so nobody runs into anybody
  const TM = 2 * cartMan.R.T, OFF = {truck: 62873, flat: 32509, pick: 34603, split: .75, tsplit: 1};   // from tools/t5joint.js + t5pick.js (50 ms steps)
  truck.sync(TM, OFF.truck, OFF.tsplit); flatbed.sync(TM, OFF.flat, OFF.split); picker.sync(TM, OFF.pick);
  // trees stand in the same queue as the people and vehicles, so whoever is nearer is drawn in front
  const trees = [...over.querySelectorAll('[class*="g-tree"]')].map(el => { const b = el.getBBox(); return {el, y: b.y + b.height}; });
  // her two recycling banks sit in the base drawing; copies of them join the queue so the flatbed can park behind them
  const baseL = over.ownerSVGElement ? null : over.parentNode && over.parentNode.querySelector('.lay-base');
  if (baseL) [[199.5, 468, 234.2, 494, 493.3], [175.3, 477, 210, 503, 502.1]].forEach(([x0, y0, x1, y1, yb]) => {
    const g = mk('g', {class: 'standin'}, actorsL);
    baseL.querySelectorAll('path').forEach(el => { const f = el.getAttribute('fill'); if (!['#8fad84', '#575f59', '#ffffff', 'none'].includes(f)) return; const b = el.getBBox(); if (b.x >= x0 && b.y >= y0 && b.x + b.width <= x1 && b.y + b.height <= y1) g.appendChild(el.cloneNode(true)); });
    trees.push({el: g, y: yb});
  });
  const ACT = [cartMan, {el: null, cart: true}, bagMan, sweeper, litterer, truck, flatbed, picker];
  const TRAIL = [cartMan, bagMan, truck, flatbed, picker];
  let order = '';
  return {
    reset(t) { storyT = t; for (const k in GATES) since[k] = t >= GATES[k] ? -1e12 : null; if (t < (gateAt('flowf') || 0)) FLOW.clear(); },
    setOffsets(o) { Object.assign(OFF, o); truck.sync(TM, OFF.truck, OFF.tsplit); flatbed.sync(TM, OFF.flat, OFF.split); picker.sync(TM, OFF.pick); },
    update(amb, t) {
      storyT = t;
      const list = [];
      ACT.forEach(A => { if (A.cart) return; list.push([A.update(amb, amb), A.el]); });
      list.push([cartMan.cartY, cartMan.cartEl]);
      FLOW.update(t, TRAIL);
      trees.forEach(tr => list.push([tr.y, tr.el]));
      list.sort((a, b) => a[0] - b[0]);
      const key = list.map(v => v[1].__id || (v[1].__id = Math.random().toString(36).slice(2, 7))).join();
      if (key !== order) { order = key; list.forEach(v => actorsL.appendChild(v[1])); }
      puffs.forEach(F => {
        const g = gate(F.g, amb), on = g.on ? Math.min(1, g.age / 800) : 0;
        F.el.forEach((c, i) => {
          if (!on) { if (c.vis !== 0) { c.setAttribute('opacity', 0); c.vis = 0; } return; }
          const u = ((amb + i * 520) % 3120) / 3120;
          c.setAttribute('cx', f2(F.at[0] - 11 * u * u + 1.5 * Math.sin(u * 9 + i))); c.setAttribute('cy', f2(F.at[1] - 32 * u));
          c.setAttribute('r', f2(1.8 + 5.2 * u)); c.setAttribute('opacity', f2(on * .62 * Math.min(1, u / .14) * (1 - u))); c.vis = 1;
        });
      });
      bits.forEach((B, k) => {
        const g = gate(B.g, amb);
        B.el.forEach((e, i) => {
          if (!g.on) { if (e.vis !== 0) { e.setAttribute('opacity', 0); e.vis = 0; } return; }
          const u = ((amb + i * 1500 + k * 700) % 3000) / 3000; e.vis = 1;
          place(e, lerp(B.a[0], B.b[0], u), lerp(B.a[1], B.b[1], u) - 7 * Math.abs(Math.sin(Math.PI * 2 * u)), -360 * u, 1, Math.min(1, u / .12, (1 - u) / .25, g.age / 600));
        });
      });
    },
    acts() {   // debug: each round's acts with their start times and where they happen on screen
      const sum = (R, off) => R.acts.map(a => ({k: a.k || (a.path ? 'walk' : ''), tag: a.tag || '', t0: a.t0 - (off || 0), dur: a.dur, from: a.path ? S(a.path[0]) : S(a.at || [0, 0]), to: a.path ? S(a.path[a.path.length - 1]) : S(a.at || [0, 0]), rev: !!a.rev}));
      return {cart: sum(cartMan.R), bag: sum(bagMan.R), truck: sum(truck.R, OFF.truck), flat: sum(flatbed.R, OFF.flat), pick: sum(picker.R, OFF.pick), TM, Tc: cartMan.R.T, Tt: truck.R.T, Tf: flatbed.R.T, Tp: picker.R.T};
    },
    // footprints on the ground (world units) at a moment, for keeping everyone apart
    foot(ms) { return {cart: cartMan.foot(ms), truck: truck.foot(ms), flat: flatbed.foot(ms), pick: picker.foot(ms), sweep: [{c: W([538.5, 458.8]), r: 9}]}; },
    get TM() { return TM; }, get OFF() { return OFF; }
  };
}

let SCN = null;
const gateAt = g => { const c = cues.find(c => c.g === g && c.k !== 'out' && c.k !== 'dim'); return c ? c.t : null; };

/* ---- finale: SPOT's globe (the shared globe core) grows out of Angeliki's globe, spins, then settles into its place ---- */
const GL = {api: null, loading: false, el: null, stars: null};
const BIG = {cx: 550.3, cy: 362, side: 500}, SMALL = {cx: 892.2, cy: 65.4, side: 76 / .84}, VW = 1100.6, VH = 778.2;
let finState = -1;
function setFinale(st) {
  finState = st;
  const g = GL.el;
  fig.classList.toggle('fin-show', st >= 1);
  fig.classList.toggle('fin-big', st === 1);
  if (st === 3) { g.style.transition = 'none'; place(g, SMALL); g.style.transform = 'none'; g.classList.add('small'); void g.offsetWidth; g.style.transition = ''; }
  else {
    place(g, BIG);
    const k = SMALL.side / BIG.side, dx = (SMALL.cx - BIG.cx) / BIG.side * 100, dy = (SMALL.cy - BIG.cy) / BIG.side * 100;
    const small = `translate(${dx}%,${dy}%) scale(${k})`;
    if (st === 1) {
      if (!g.classList.contains('small') || g.style.transform !== small) { g.style.transform = small; g.classList.add('small'); void g.offsetWidth; }
      g.style.transform = 'none'; g.classList.remove('small');
    } else { g.style.transform = small; g.classList.add('small'); }
  }
  if (GL.stars) GL.stars.visible = st === 1 || st === 2;
  GL.api.pause(!(playing && st >= 1));
}
function place(g, b) {
  g.style.left = (b.cx - b.side / 2) / VW * 100 + '%'; g.style.top = (b.cy - b.side / 2) / VH * 100 + '%'; g.style.width = b.side / VW * 100 + '%';
}
function applyFinale() {
  if (!GL.api) return;
  const st = t < F0 ? 0 : t < F2 ? 1 : t < F3 ? 2 : 3;
  if (st !== finState) setFinale(st);
}
function loadGlobe() {
  if (GL.loading || reduce) return; GL.loading = true;
  const add = (src, cb) => { const s = document.createElement('script'); s.src = src; s.onload = cb; s.onerror = () => {}; document.head.appendChild(s); };
  add('/static/vendor/three-0.128.0.min.js', () => add('/static/globe-core.js', mountGlobe));
}
async function mountGlobe() {
  try {
    const [geo, rows] = await Promise.all(['/static/assets/methods/countries.json', '/static/assets/methods/national.json'].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); })));
    const g = document.createElement('div'); g.className = 'g3d small'; g.setAttribute('aria-hidden', 'true');
    const cv = document.createElement('canvas'); g.appendChild(cv); fig.appendChild(g); GL.el = g; place(g, BIG);
    const api = window.SPOTGlobe.mount({canvas: cv, stage: g, observe: fig, geo, rows, paused: true, atlas: '/static/assets/globe/litter-atlas.png',
      settings: {fire: true, fstyle: 'blaze', smoke: 'grey', litter: true, amount: 'lively', fireI: 50, litI: 50},
      on: {fail: () => { g.remove(); }}});
    if (!api) return;
    GL.api = api; GL.stars = api.scene.children.find(o => o.isPoints) || null;
    fig.classList.add('inst'); setFinale(t < F0 ? 0 : t < F2 ? 1 : t < F3 ? 2 : 3);
    requestAnimationFrame(() => requestAnimationFrame(() => fig.classList.remove('inst')));
  } catch (e) { /* keep Angeliki's globe */ }
}

/* ---- sequencer ---- */
function curStep() { let k = -1; starts.forEach((s, i) => { if (t >= s) k = i; }); return k; }
function paint() {
  const k = curStep();
  chips.forEach((c, i) => {
    const on = i === k && t < total;
    on ? c.setAttribute('aria-current', 'step') : c.removeAttribute('aria-current');
    c.classList.toggle('done', i < k || t >= total);
    const f = i === k ? Math.min(1, (t - starts[i]) / STEPS[i].dur) : (i < k ? 1 : 0);
    c.querySelector('i').style.width = (t >= total ? 100 : f * 100) + '%';
  });
  cards.forEach((c, i) => i === k && t < total ? c.setAttribute('aria-current', 'step') : c.removeAttribute('aria-current'));
}
let lastStatus = '';
function announce() {
  const k = curStep();
  const s = t >= total ? 'All five steps shown. Press Replay to watch again.' : (k >= 0 ? `Step ${k + 1} of 5: ${STEPS[k].title}` : 'Starting');
  if (s !== lastStatus) { statusEl.textContent = s; lastStatus = s; nowEl.textContent = k >= 0 ? STEPS[k].text : ''; }
}
function tick(now) {
  const dt = Math.min(100, now - last); last = now;
  if (playing && ready) {
    amb += dt;
    if (t < total) {
      t = Math.min(total, t + dt);
      while (fired < cues.length && cues[fired].t <= t) fire(cues[fired++]);
      applyTimed(); applyFinale(); paint(); announce();
      if (t >= starts[2]) loadGlobe();
      if (t >= total) ambEnd = amb;
    }
    applyPackets();
    if (SCN) SCN.update(amb, t);
  }
  requestAnimationFrame(tick);
}
function jump(k) {
  fig.classList.add('inst');
  fig.querySelectorAll('.rv.on,.rv.off,.rv.dim').forEach(e => e.classList.remove('on', 'off', 'dim'));
  t = k < 0 ? 0 : starts[k]; fired = 0; ambEnd = null;
  while (fired < cues.length && cues[fired].t < t) { if (cues[fired].k !== 'flash') fire(cues[fired]); fired++; }
  applyTimed(); applyFinale(); applyPackets();
  if (SCN) SCN.reset(t);
  if (k >= 2) loadGlobe();
  void fig.offsetWidth;
  requestAnimationFrame(() => requestAnimationFrame(() => fig.classList.remove('inst')));
  setPlaying(true); paint(); announce();
}
function showAll() { t = total; ambEnd = amb; fired = cues.length; cues.forEach(c => { if (c.k !== 'flash') fire(c); }); applyTimed(); applyPackets(); paint(); announce(); }

playBtn.addEventListener('click', () => { if (ready) { touched = true; setPlaying(!playing); } });
document.getElementById('replay').addEventListener('click', () => ready && jump(-1));
chipsEl.addEventListener('click', e => { const b = e.target.closest('.chip'); if (b && ready) jump(+b.dataset.i); });
chipsEl.addEventListener('keydown', e => {
  const i = chips.indexOf(document.activeElement); if (i < 0) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const j = (i + (e.key === 'ArrowRight' ? 1 : 4)) % 5; chips[j].focus(); }
});
listEl.addEventListener('click', e => { const li = e.target.closest('li'); if (li && ready) { jump(+li.dataset.i); fig.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'center'}); } });
listEl.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('li')) { e.preventDefault(); e.target.click(); } });

function addExtras(over) {
  const defs = mk('defs', {}, null); over.insertBefore(defs, over.firstChild);
  const cp = mk('clipPath', {id: 'riverClip'}, defs); mk('path', {d: CFG.river.d}, cp);
  const mask = mk('mask', {id: 'riverMask', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1101, height: 779}, defs);
  mk('rect', {width: 1101, height: 779, fill: '#fff'}, mask);
  mk('polygon', {points: CFG.river.bridge, fill: '#000'}, mask);
  const pat = mk('pattern', {id: 'ripples', patternUnits: 'userSpaceOnUse', width: 26, height: 15}, defs);
  mk('path', {d: 'M2 4q3-2.2 6 0t6 0M15 11q3-2.2 6 0t6 0', fill: 'none', stroke: '#fff', 'stroke-width': .9, 'stroke-linecap': 'round'}, pat);
  if (!reduce) mk('animateTransform', {attributeName: 'patternTransform', type: 'translate', from: '0 0', to: '26 30', dur: '5s', repeatCount: 'indefinite'}, pat);
  const g = mk('g', {'clip-path': 'url(#riverClip)', mask: 'url(#riverMask)', class: 'shimmer'}, null);
  mk('rect', {x: 340, y: 345, width: 270, height: 235, fill: 'url(#ripples)'}, g);
  over.insertBefore(g, defs.nextSibling);
  // the municipality glows when the cleaned data arrives, and ripples where each packet lands
  GP = mk('path', {d: CFG.ground, class: 'gpulse', fill: '#6eaada', 'fill-opacity': .2, stroke: '#3d8fd0', 'stroke-width': 2.5, 'stroke-linejoin': 'round'}, null);
  over.insertBefore(GP, g.nextSibling);
  ripLayer = mk('g', {}, null); over.insertBefore(ripLayer, GP.nextSibling);
  const steamG = mk('g', {}, over);
  [0, 1.2, 2.4].forEach(d => { const c = mk('circle', {cx: 606, cy: 326, r: 3.2, fill: '#fff', stroke: '#9a9da1', 'stroke-width': .6, class: 'puff'}, steamG); c.style.animationDelay = d + 's'; c.style.transformBox = 'fill-box'; c.style.transformOrigin = '50% 50%'; });
  const outer = (g, cls) => over.querySelectorAll('.g-' + g).forEach(el => { const w = mk('g', {class: cls}, null); el.parentNode.insertBefore(w, el); w.appendChild(el); w.style.transformOrigin = getComputedStyle(el).transformOrigin; });
  const inner = g => over.querySelectorAll('.g-' + g).forEach(el => { const w = mk('g', {class: 'in'}, null); while (el.firstChild) w.appendChild(el.firstChild); el.appendChild(w); w.style.transformOrigin = getComputedStyle(el).transformOrigin; });
  ['fire1', 'fire2', 'fire3', 'emit1', 'emit2', 'emit3', 'deb1', 'deb2', 'deb3', 'deb4', 'deb5', 'litterbits', 'globe', 's2brain'].forEach(inner);
  // the fire on the pile flares when the bag man's bag lands on it
  outer('fire1', 'flare');
  buildPackets(over);
  if (!reduce) { try { SCN = buildScene(over, gateAt); SCN.reset(t); } catch (e) { SCN = null; fig.classList.add('no-scene'); console.error(e); } }
}
function prepTimed() {
  TIMED.forEach(e => {
    e.els = e.g === 'ground' ? [] : [...els(e.g)];
    if (e.k === 'draw') e.els.forEach(el => { el.paths = e.mask ? [...fig.querySelectorAll(e.mask)] : [...el.querySelectorAll('path')]; el.paths.forEach(P => { P.len = P.getTotalLength(); }); });
    if (e.k === 'unf') e.els.forEach(el => { el.style.transformOrigin = '0 0'; });
    if (e.k === 'dots') {
      const over = fig.querySelector('.lay-over'), g = mk('g', {class: 'dots g-' + e.g}, over), P = mk('path', {d: e.d}, null), L = P.getTotalLength();
      const sty = {fill: '#f6a542', stroke: '#58595b', 'stroke-width': 1};
      e.dots = [];
      const n = Math.floor((L - 8) / 9.4);
      for (let i = 0; i <= n; i++) { const q = P.getPointAtLength(i * (L - 8) / n); e.dots.push({x: q.x, y: q.y, s: -1, el: mk('circle', Object.assign({r: 2.9, transform: 'scale(0)'}, sty), g)}); }
      const a = P.getPointAtLength(L), b = P.getPointAtLength(L - 3);
      e.hx = a.x; e.hy = a.y; e.ha = Math.atan2(a.y - b.y, a.x - b.x) * 180 / Math.PI;
      e.head = mk('path', Object.assign({d: 'M2.5 0L-6 -6.2L-4 0L-6 6.2Z', 'stroke-linejoin': 'round', transform: 'scale(0)'}, sty), g);
    }
    if (e.k === 'legbox') {
      const bg = fig.querySelector('.g-legbg');
      e.keys = e.keys.map(([si, rt, v]) => [starts[si] + rt, v]);
      e.h0 = 116.1;
      e.rect = mk('rect', {x: 896.94, y: 639.4, width: 183.29, height: 0, rx: 4.4, fill: '#d1d3d4', stroke: '#231f20', 'stroke-width': 1, opacity: 0}, null);
      bg.parentNode.insertBefore(e.rect, bg);
    }
  });
}

async function boot() {
  try {
    const [u, b, o] = await Promise.all(['/static/assets/methods/fig_under.svg', '/static/assets/methods/fig_base.svg', '/static/assets/methods/fig_over.svg'].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.text(); })));
    document.getElementById('loading').remove();
    fig.insertAdjacentHTML('beforeend', u + b + o);
  } catch (e) {
    document.getElementById('loading').textContent = 'The illustration could not load. Refresh to try again.';
    return;
  }
  const veil = document.createElement('div'); veil.className = 'veil'; veil.setAttribute('aria-hidden', 'true');
  veil.innerHTML = '<p class="fin-cap"><b>52.1 Mt</b> of macroplastic emissions worldwide in 2020<span>57% open burned, 43% debris</span></p>';
  fig.appendChild(veil);
  const over = fig.querySelector('.lay-over');
  addExtras(over);
  for (const g in revealKind) els(g).forEach(e => e.classList.add('rv', revealKind[g]));
  prepTimed();
  fig.classList.add('seq');
  ready = true;
  applyTimed(); applyPackets();
  requestAnimationFrame(() => { fig.classList.remove('pre'); });
  if (reduce) { showAll(); setPlaying(false); return; }
  fig.classList.add('live');
  const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting && t === 0 && !playing && !touched) { setPlaying(true); } }), {threshold: .35});
  io.observe(fig);
  setPlaying(false);
  paint(); announce();
}
requestAnimationFrame(n => { last = n; requestAnimationFrame(tick); });
if (/[?&]debug\b/.test(location.search)) window.__mg = {jump, show: (tt, aa) => { setPlaying(false); fig.classList.add('inst'); jump(curStepAt(tt)); t = tt; fired = 0; ambEnd = null; fig.querySelectorAll('.rv.on,.rv.off,.rv.dim').forEach(e => e.classList.remove('on', 'off', 'dim')); while (fired < cues.length && cues[fired].t <= t) { if (cues[fired].k !== 'flash') fire(cues[fired]); fired++; } applyTimed(); applyFinale(); setPlaying(false); amb = aa; if (SCN) { SCN.reset(t); SCN.update(aa, t); } }, probe: (ms, to) => SCN && SCN.probe(ms, to), acts: () => SCN && SCN.acts(), scn: () => SCN, total: () => total, starts: () => starts};
function curStepAt(tt) { let k = -1; starts.forEach((s, i) => { if (tt >= s) k = i; }); return k; }
boot();
}
