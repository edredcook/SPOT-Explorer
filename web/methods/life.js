/* Life in the town (round 6, version 8): Angeliki's people and vehicles as small 3D models that walk, drive, collect,
   tip, pick and dump on the procedural town from world.js (built with {live: 1}). The rig (Puppet, Model, rounds) is the
   one from the live /methods page (round 5); the routes, the actors and the emissions are new for this town.
   startLife(svg, W, opt) -> {view(rect), stop(), start(), frame(ms)}.
   World frame: a runs across the screen, b towards the viewer, z up; screen = (a, 0.36 b - z). The town's plateau point
   (p, q) is world (30 + (p + q) / sqrt 2, 901 + (q - p) / sqrt 2). */
window.startLife = function (svg, Wd, opt) {
  opt = opt || {};
  const NS = 'http://www.w3.org/2000/svg';
  // an attribute is written only when its value changes: writing the same value again still makes the browser restyle,
  // re-lay and repaint the element, and the town has hundreds of moving parts (Ed, 18 Dec 2026: "still lagging")
  const setA = (el, k, v) => { v = '' + v; const c = el.__a || (el.__a = {}); if (c[k] !== v) { c[k] = v; el.setAttribute(k, v); } };
  const mk = (tag, attrs, parent) => { const el = document.createElementNS(NS, tag); for (const k in attrs) setA(el, k, attrs[k]); if (parent) parent.appendChild(el); return el; };
  const S = p => [p[0], K * p[1] - (p[2] || 0)];
  // a plastic bag, drawn about its knot at (329, 411) like the one cut from her figure
  function clone(name) {
    const g = mk('g', {}, null);
    mk('path', {d: 'M329 411c-3.2 .4-6.4 2.6-7.2 6.6-.8 4 1.2 8 5.6 8.6 3.4.5 7.6.2 9.6-2.6 2-3 .9-8-2.2-10.4-1.4-1.1-3.4-1.9-5.8-2.2z', fill: '#f4f1ea', stroke: '#231f20', 'stroke-width': 1}, g);
    mk('path', {d: 'M327.6 411.2l-1.6-3.6M330.4 411.2l1.8-3.4', fill: 'none', stroke: '#231f20', 'stroke-width': 1, 'stroke-linecap': 'round'}, g);
    mk('path', {d: 'M324 418.6c2.6 1.4 6.4 1.6 9.6 .2', fill: 'none', stroke: '#bcbec0', 'stroke-width': .8}, g);
    return g;
  }
  // litter pieces in her colours: 0 bottle, 1 bag, 2 can, 3 wrapper, 4 bottle green, 5 cup, 6 scrap, 7 tub (and 8 compost)
  const LIT = [
    ['rect', {x: -1, y: -2.6, width: 2, height: 5.2, rx: .7, fill: '#95d7df'}],
    ['path', {d: 'M-2.2-1.6Q0-3.2 2.2-1.6L1.6 2Q0 2.8-1.6 2Z', fill: '#f4f1ea'}],
    ['rect', {x: -1.1, y: -1.8, width: 2.2, height: 3.6, rx: .4, fill: '#de4e2b'}],
    ['path', {d: 'M-2.4-.8L2.2-1.6 2.6.9-2 1.6Z', fill: '#f6a542'}],
    ['rect', {x: -1, y: -2.6, width: 2, height: 5.2, rx: .7, fill: '#8fad84'}],
    ['path', {d: 'M-1.6-2L1.6-2 1.1 2-1.1 2Z', fill: '#fff'}],
    ['path', {d: 'M-2-1.4L1.8-1.8 2.2 1.2-1.4 1.8Z', fill: '#6eaada'}],
    ['rect', {x: -1.8, y: -1.3, width: 3.6, height: 2.6, rx: .5, fill: '#edc721'}],
    ['path', {d: 'M-2.2-.9Q-.4-2.4 1.8-1.3Q2.8.6.6 1.7Q-2 1.3-2.2-.9Z', fill: '#7d5b3b'}]];   // 8 a clod of compost
  function sprite(parent, k, size) {
    const g = mk('g', {opacity: 0}, parent), [t, a] = LIT[((k % LIT.length) + LIT.length) % LIT.length], i = mk('g', {transform: `scale(${(size || 6) / 6})`}, g);
    mk(t, Object.assign({stroke: '#231f20', 'stroke-width': .45, 'stroke-linejoin': 'round'}, a), i); g.k = k; return g;
  }
  function setKind(g, k) { if (g.k === k) return; const [t, a] = LIT[((k % LIT.length) + LIT.length) % LIT.length], i = g.firstChild; i.innerHTML = ''; mk(t, Object.assign({stroke: '#231f20', 'stroke-width': .45, 'stroke-linejoin': 'round'}, a), i); g.k = k; }
  const INK = '#231f20', K = .36, TAU = 2 * Math.PI;
  const f2 = v => (Math.round(v * 100) / 100).toString();
  const P2 = p => f2(p[0]) + ' ' + f2(p[1]);
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  const c01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const angWrap = a => a - TAU * Math.floor((a + Math.PI) / TAU);
  const ramp = (ms, dur, r) => Math.max(0, Math.min(1, ms / r, (dur - ms) / r));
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
  const place = (el, x, y, rot, sc, op) => { setA(el, 'transform', `translate(${f2(x)} ${f2(y)}) rotate(${f2(rot || 0)}) scale(${f2(sc == null ? 1 : sc)})`); if (op != null) setA(el, 'opacity', f2(op)); };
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
  function setPath(part, d) { if (part.d !== d) { part.d = d; setA(part.p[0], 'd', d); setA(part.p[1], 'd', d); } }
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
    setA(P.head, 'cx', f2(hp[0])); setA(P.head, 'cy', f2(hp[1]));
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
        p.items.forEach(it => { it.el = it.bag ? clone('pbag') : sprite(p.g, it.kind, it.size); if (it.bag) p.g.appendChild(it.el); setA(it.el, 'opacity', 0); it.vis = 0; });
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
            setA(F.el, 'd', 'M' + F.idx.map(k => P2(P[k])).join('L') + 'Z');
            const na = n[0] * c - n[1] * sn, col = shade(F.name === '+u' && p.topFill ? p.topFill : p.fill, .84 + .2 * (na * LIGHT[0] + nb * LIGHT[1] + n[2] * LIGHT[2]));
            if (col !== F.fill) { setA(F.el, 'fill', col); F.fill = col; }
          }
          for (const d of p.decals || []) {
            const on = vis[d.face];
            if (on !== d.on) { d.el.style.display = on ? '' : 'none'; d.on = on; }
            if (on) setA(d.el, 'd', 'M' + d.pts.map(v => P2(scr(T(p, v)))).join('L') + (d.fill ? 'Z' : ''));
          }
        } else if (p.type === 'wheel') {
          const w2 = p.w / 2, cm = scr([p.c[0], p.c[1] - w2, p.c[2]]), cp = scr([p.c[0], p.c[1] + w2, p.c[2]]);
          const Fp = [c, K * sn], fr = c >= 0 ? cp : cm, bk = c >= 0 ? cm : cp;
          setA(p.back, 'd', ellD(bk, Fp, p.r)); setA(p.front, 'd', ellD(fr, Fp, p.r)); setA(p.hub, 'd', ellD(fr, Fp, p.rh));
          const d0 = cp[0] - cm[0], d1 = cp[1] - cm[1];
          let u0 = 0, u1 = 1;
          if (Math.abs(c) > .02) { const e0 = d0 / c, e1 = (K * sn * d0 - c * d1) / c, l = Math.hypot(e0, e1) || 1; u0 = -e1 / l; u1 = e0 / l; }
          const Tx = p.r * u0 * c, Ty = p.r * (u0 * K * sn - u1);
          const a1 = [cm[0] + Tx, cm[1] + Ty], a2 = [cp[0] + Tx, cp[1] + Ty], b1 = [cm[0] - Tx, cm[1] - Ty], b2 = [cp[0] - Tx, cp[1] - Ty];
          setA(p.band, 'd', 'M' + P2(a1) + 'L' + P2(a2) + 'L' + P2(b2) + 'L' + P2(b1) + 'Z');
          setA(p.tread, 'd', 'M' + P2(a1) + 'L' + P2(a2) + 'M' + P2(b1) + 'L' + P2(b2));
        } else if (p.type === 'rod') {
          const d = 'M' + P2(scr(T(p, p.a))) + 'L' + P2(scr(T(p, p.b)));
          p.els.forEach(e => setA(e, 'd', d));
        } else if (p.type === 'heap') {
          const k = p.k;
          if (k <= .03) { if (p.on) { p.el.style.display = 'none'; p.on = false; } p.items.forEach(it => { if (it.vis) { setA(it.el, 'opacity', 0); it.vis = 0; } }); continue; }
          if (!p.on) { p.el.style.display = ''; p.on = true; }
          const surf = (X, Y) => { const b = Math.pow(Math.max(0, (1 - X * X) * (1 - Y * Y)), .55); return T(p, [lerp(p.lo[0], p.hi[0], (X + 1) / 2), lerp(p.lo[1], p.hi[1], (Y + 1) / 2), p.u0 + p.H * k * b * (1 + .2 * Math.sin(X * 7.1 + Y * 4.3))]); };
          const pts = [];
          for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) pts.push(scr(surf(-1 + i / 4, -1 + j / 2)));
          setA(p.el, 'd', smoothClosed(hull2(pts)));
          for (const it of p.items) {
            const on = k >= it.th;
            if (!on) { if (it.vis) { setA(it.el, 'opacity', 0); it.vis = 0; } continue; }
            const q = scr(surf(it.X, it.Y)), sc = it.size ? 1 : it.sc;
            setA(it.el, 'transform', it.bag ? `translate(${f2(q[0])} ${f2(q[1])}) rotate(${it.rot}) scale(${f2(sc)}) translate(-329 -411)` : `translate(${f2(q[0])} ${f2(q[1])}) rotate(${it.rot})`);
            if (!it.vis) { setA(it.el, 'opacity', 1); it.vis = 1; }
          }
        } else if (p.type === 'el') {
          const q = scr(T(p, p.at));
          setA(p.el, 'transform', `translate(${f2(q[0])} ${f2(q[1])}) scale(${p.sc || 1}) translate(${-p.anchor[0]} ${-p.anchor[1]})`);
        }
      }
      const sorted = parts.slice().sort((a, b) => a.depth - b.depth), key = sorted.map(p => p.id).join();
      if (key !== M.order) { M.order = key; sorted.forEach(p => g.appendChild(p.g)); }
    };
    return M;
  }

  // =====================================================================================================================
  // ---------- the town: layers, plateau to world, bridges, routes
  const N = Wd.net, C = Math.SQRT1_2, SPV = opt.people || .36, SVV = opt.vehicles || .72;
  const PQ = (p, q, z) => [30 + (p + q) * C, 901 + (q - p) * C, z || 0];
  const SPQ = (p, q, z) => S(PQ(p, q, z));
  const BANDS = [...svg.querySelectorAll('g[data-b]')], NB = BANDS.length;
  const topL = svg.querySelector('#lifeTop'), riverL = svg.querySelector('#lifeRiver');
  const fxL = mk('g', {class: 'life-fx'}, topL), smokeL = mk('g', {class: 'life-smoke'}, topL);
  const BY0 = Wd.box ? Wd.box[1] : 0, bandOf = y => BANDS[Math.max(0, Math.min(NB - 1, Math.floor((y - BY0) / 2)))];
  const sx = (s0, n) => { let x = Math.sin(s0 * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
  const nearI = (L, p, q) => { let b = 0, bd = 1e9; L.forEach((v, i) => { const d = Math.hypot(v[0] - p, v[1] - q); if (d < bd) { bd = d; b = i; } }); return b; };
  const RIV = N.RIV, bi = nearI(RIV, 630, 466.5), BR0 = RIV[bi][0] - RIV[bi][2] * 1.35 - 5, BR1 = RIV[bi][0] + RIV[bi][2] * 1.35 + 5;
  // heights of the decks: the road bridge (2 up, ramps at each end) and the two plank footbridges
  function zAt(p, q) {
    if (N.heapZ) { const z = N.heapZ(p, q); if (z > 0) return z; }          // up the open dump's mound
    if (q > 450 && q < 483 && p > BR0 - 7 && p < BR1 + 7) return 2 * Math.min(1, (p - BR0 + 7) / 7, (BR1 + 7 - p) / 7);
    for (const FB of [N.FB1, N.FB2]) {
      const ax = FB.A[0], ay = FB.A[1], dx = FB.B[0] - ax, dy = FB.B[1] - ay, L2 = dx * dx + dy * dy, t = ((p - ax) * dx + (q - ay) * dy) / L2;
      if (t > -.2 && t < 1.2 && Math.hypot(p - ax - t * dx, q - ay - t * dy) < 5) return 2 * Math.min(1, (t + .2) / .2, (1.2 - t) / .2);
    }
    return 0;
  }
  function dens(a, step) { const o = [a[0]]; for (let i = 1; i < a.length; i++) { const A = a[i - 1], B = a[i], n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / step)); for (let k = 1; k <= n; k++) o.push([lerp(A[0], B[0], k / n), lerp(A[1], B[1], k / n)]); } return o; }
  // keep to the left of the road by d; the offset can fade in at the start and out at the end (for stops off the lane)
  // the road under a point, the one running most nearly the way we go (at junctions)
  const RD = N.RD || [];
  function roadW(p, q, dx, dy) {
    let best = null, bs = -1;
    for (const r of RD) {
      const rp = r.b[0] - r.a[0], rq = r.b[1] - r.a[1], L2 = rp * rp + rq * rq || 1, t = Math.max(0, Math.min(1, ((p - r.a[0]) * rp + (q - r.a[1]) * rq) / L2));
      if (Math.hypot(p - r.a[0] - t * rp, q - r.a[1] - t * rq) > r.w / 2 + .5) continue;
      const sc = Math.abs(rp * dx + rq * dy) / Math.sqrt(L2) / (Math.hypot(dx, dy) || 1) + r.w / 200;
      if (sc > bs) { bs = sc; best = r; }
    }
    return best ? best.w : 0;
  }
  // vehicles keep left in their lane (squeezing to the verge on narrow streets); people walk on the left-hand verge
  const LANE = {veh: w => w ? Math.max(2.5, Math.min(4.5, w / 2 - 5.5)) : 0, ped: w => w >= 8 ? w / 2 + 1.5 : 0};   // people just off the roadway
  LANE.bike = w => w && w < 12 ? w / 2 + 1.5 : LANE.veh(w);   // a bike keeps to the edge of a narrow track, so lorries can get by
  function laneF(a, d, fin, fout) {
    const n = a.length, cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1]));
    const L = cum[n - 1];
    let D = a.map(() => d);
    if (typeof d === 'string') {
      D = a.map((p, i) => { const A = a[Math.max(0, i - 1)], B = a[Math.min(n - 1, i + 1)]; return LANE[d](roadW(p[0], p[1], B[0] - A[0], B[1] - A[1])); });
      for (let k = 0; k < 3; k++) D = D.map((v, i) => (D[Math.max(0, i - 2)] + D[Math.max(0, i - 1)] + v + D[Math.min(n - 1, i + 1)] + D[Math.min(n - 1, i + 2)]) / 5);
    }
    return a.map((p, i) => { const A = a[Math.max(0, i - 1)], B = a[Math.min(n - 1, i + 1)], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1;
      const w = D[i] * Math.min(fin ? smooth(Math.min(1, cum[i] / 24)) : 1, fout ? smooth(Math.min(1, (L - cum[i]) / 24)) : 1);
      return [p[0] + dy / l * w, p[1] - dx / l * w]; });
  }
  // a route through plateau points: corners rounded, kept left, densified, lifted onto the decks, turned into world points
  function route(nodes, o) {
    o = o || {}; let a = nodes.map(v => [v[0], v[1], 0]);
    if (o.r && !o.raw) a = rounded(a, o.r).map(v => [v[0], v[1]]);
    a = dens(a, 3);
    if (o.ln) a = laneF(a, o.ln, o.fin, o.fout);
    return a.map(v => PQ(v[0], v[1], zAt(v[0], v[1])));
  }
  const drive = (nodes, o) => Object.assign({path: route(nodes, Object.assign({r: 12, ln: 'veh'}, o)), v: (o && o.v) || 34, ease: true}, o && o.tag ? {tag: o.tag} : {});
  const backUp = (nodes, o) => ({path: route(nodes, Object.assign({r: 7}, o)), v: (o && o.v) || 14, ease: true, rev: true});
  // a reversing arc: from (p, q) facing th0, backing round until facing th1 (radians in the plateau, 0 = +p, pi/2 = +q)
  function revArc(p, q, th0, th1, R) {
    const sg = Math.sign(th1 - th0), o = [];
    for (let k = 0; k <= 12; k++) { const th = th0 + (th1 - th0) * k / 12; o.push([p - R * sg * (Math.sin(th) - Math.sin(th0)), q + R * sg * (Math.cos(th) - Math.cos(th0))]); }
    return o;
  }
  const walk = (nodes, o) => Object.assign({path: route(nodes, Object.assign({r: 5, ln: 'ped'}, o)), v: (o && o.v) || 17}, o && o.tag ? {tag: o.tag} : {});

  // ---------- actors: each is drawn at the origin, then moved and scaled onto the town and slotted into its depth band
  const actors = [];
  let VIEW = [0, 0, Wd.w, Wd.h];
  const inView = (x, y, m) => x > VIEW[0] - m && x < VIEW[2] + m && y > VIEW[1] - m && y < VIEW[3] + m * 1.6;
  // sorting a mover against the town's solids (buildings, hedges, huts, trees, people standing still: Wd.solids, each
  // [key, p0, q0, p1, q1, x0, y0, x1, y1]). A mover's own key is the y of where it stands, which is right against small things
  // but not against a long building (sorted by its front corner): going past the right-hand end of a house's front, a lorry
  // would be drawn behind it. So wherever the mover overlaps a solid on screen, it goes after the solids it is wholly in front
  // of and before the ones it is wholly behind; if it can't do both, the bigger overlap wins.
  const SOL = Wd.solids || [], SG = 24, SGRID = new Map(), SSEEN = new Int32Array(SOL.length);
  let sTick = 0;
  SOL.forEach((v, i) => { for (let gx = Math.floor(v[5] / SG); gx <= Math.floor(v[7] / SG); gx++) for (let gy = Math.floor(v[6] / SG); gy <= Math.floor(v[8] / SG); gy++) { const k = gx * 4096 + gy; let a = SGRID.get(k); if (!a) SGRID.set(k, a = []); a.push(i); } });
  const bIdx = y => Math.max(0, Math.min(NB - 1, Math.floor((y - BY0) / 2)));
  function sortBand(m, y, e) {
    const b0 = bIdx(y); if (!SOL.length || !e) return b0;
    const sp = (m[0] - 30) / C, dq = (m[1] - 901) / C, pm = (sp - dq) / 2, qm = (sp + dq) / 2;   // where it stands, in p and q
    let rp = e[0], rq = e[0];
    if (e[2] != null) { const c = Math.cos(e[2]), sn = Math.sin(e[2]), up = Math.abs((c - sn) * C), uq = Math.abs((c + sn) * C); rp = up * e[0] + uq * e[1]; rq = uq * e[0] + up * e[1]; }
    const z = m[2] || 0, x0 = 30 + (pm - rp + qm - rq) * C - 2.5, x1 = 30 + (pm + rp + qm + rq) * C + 2.5;   // arms, bags and wing mirrors reach past the feet
    const yb = K * (901 + (qm + rq - pm + rp) * C) - z, yBack = K * (901 + (qm - rq - pm - rp) * C) - z, yt = yBack - e[3];
    let lo = -1, hi = 1e9, loA = 0, hiA = 0; sTick++;
    for (let gx = Math.floor(x0 / SG); gx <= Math.floor(x1 / SG); gx++) for (let gy = Math.floor(yt / SG); gy <= Math.floor(yb / SG); gy++) {
      const a = SGRID.get(gx * 4096 + gy); if (!a) continue;
      for (const i of a) {
        if (SSEEN[i] === sTick) continue; SSEEN[i] = sTick;
        const v = SOL[i], ox = Math.min(x1, v[7]) - Math.max(x0, v[5]), oy = Math.min(yb, v[8]) - Math.max(yt, v[6]);
        if (ox <= .4 || oy <= .4) continue;
        const front = pm + rp <= v[1] + .05 || qm - rq >= v[4] - .05, behind = pm - rp >= v[3] - .05 || qm + rq <= v[2] + .05;
        if (front === behind) continue;               // standing on it or beside a corner: its own key is good enough
        const kb = bIdx(v[0]), ar = ox * oy;
        if (front) { lo = Math.max(lo, kb); loA = Math.max(loA, ar); } else { hi = Math.min(hi, kb - 1); hiA = Math.max(hiA, ar); }
      }
    }
    let b = lo > hi ? (loA >= hiA ? lo : hi) : Math.min(Math.max(b0, lo), hi);
    if (b < b0) b = Math.max(b, bIdx(yBack));            // never under the ground it stands on (decks sort by their back edge)
    return b;
  }
  // a mover's size for that: [half length, half width, heading (null: round), height on screen]
  const EXT = {veh: [17, 5.5, 0, 26], man: [1, 1, null, 15]};
  function holder(s, ext) { const w = mk('g', {}, null); return {w, s, at(m, dy, e) { const p = S(m); setA(w, 'transform', `translate(${f2(p[0])} ${f2(p[1])}) scale(${s})`); const b = BANDS[sortBand(m, p[1] + (dy || 0) + ((m[2] || 0) > 3 ? m[2] : 0), e || ext || EXT.man)]; if (w.parentNode !== b) b.appendChild(w); return p; }, hide(h) { if (w.hidden !== h) { w.style.display = h ? 'none' : ''; w.hidden = h; } }}; }
  const flyers = [];
  function flyer(kind, size) { const e = kind === 'bag' ? clone('pbag') : sprite(fxL, kind, size); if (kind === 'bag') { fxL.appendChild(e); e.k = 'bag'; } setA(e, 'opacity', 0); return e; }
  function flyTo(e, a, b, u, hop, rot, sc, op) {
    const x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u) - hop * Math.sin(Math.PI * u);
    if (e.k === 'bag') setA(e, 'transform', `translate(${f2(x)} ${f2(y)}) rotate(${f2(rot)}) scale(${f2(.42 * sc)}) translate(-329 -411)`);
    else setA(e, 'transform', `translate(${f2(x)} ${f2(y)}) rotate(${f2(rot)}) scale(${f2(sc)})`);
    setA(e, 'opacity', f2(op == null ? 1 : op));
  }

  // ---------- vehicles: her dust cart (brown), the same lorry green for recycling, the mustard flatbed, a green tipper
  const DARK = '#404041', GLASS = '#95d7df', sw = .8;
  function rcvParts(body, cab, rear) {
    const side = (f0, f1, u, sd) => ({face: sd > 0 ? '+s' : '-s', pts: [[f0, sd, u], [f1, sd, u]]});
    const parts = [
      {type: 'box', lo: [-23, -6, 2.4], hi: [23, 6, 5], fill: DARK, sw, bias: -2},
      {type: 'box', lo: [12.5, -7.4, 4.6], hi: [25, 7.4, 20.5], fill: cab, sw, decals: [
        {face: '+f', pts: [[25, -6, 12.4], [25, 6, 12.4], [25, 6, 18.6], [25, -6, 18.6]], fill: GLASS},
        {face: '+f', pts: [[25, -7, 5.3], [25, 7, 5.3], [25, 7, 7.6], [25, -7, 7.6]], fill: DARK},
        {face: '+s', pts: [[16.5, 7.4, 12.4], [23, 7.4, 12.4], [23, 7.4, 18.6], [16.5, 7.4, 18.6]], fill: GLASS},
        {face: '-s', pts: [[16.5, -7.4, 12.4], [23, -7.4, 12.4], [23, -7.4, 18.6], [16.5, -7.4, 18.6]], fill: GLASS},
        {face: '+s', pts: [[15, 7.4, 6], [15, 7.4, 17.5]]}, {face: '-s', pts: [[15, -7.4, 6], [15, -7.4, 17.5]]}]},
      {type: 'box', lo: [-18, -7.6, 4.6], hi: [12, 7.6, 23], fill: body, sw, tilt: true, decals: [
        side(-15, -9, 20.2, 7.6), side(-5, 2, 20.2, 7.6), side(5, 9.5, 20.2, 7.6), side(-15, -9, 20.2, -7.6), side(-5, 2, 20.2, -7.6), side(5, 9.5, 20.2, -7.6),
        {face: '+u', pts: [[-12, -4, 23], [-12, 4, 23]]}, {face: '+u', pts: [[-2, -4, 23], [-2, 4, 23]]}, {face: '+u', pts: [[7, -4, 23], [7, 4, 23]]}]},
      {type: 'box', lo: [-25, -7.3, 4.2], hi: [-18, 7.3, 21.5], fill: rear, sw, tilt: true, decals: [
        {face: '-f', pts: [[-25, -5.4, 8.6], [-25, 5.4, 8.6], [-25, 5.4, 18.4], [-25, -5.4, 18.4]], fill: '#58595b'},
        {face: '+s', pts: [[-24.4, 7.3, 19.6], [-18.6, 7.3, 8]]}, {face: '-s', pts: [[-24.4, -7.3, 19.6], [-18.6, -7.3, 8]]}]},
    ];
    [[-12, -6.7], [-12, 6.7], [15.5, -6.7], [15.5, 6.7]].forEach(([f, s_]) => parts.push({type: 'wheel', c: [f, s_, 4.1], r: 4.1, rh: 1.7, w: 2.4, fill: '#6d6e71', sw, hubFill: INK}));
    return parts;
  }
  function flatParts(cab, load, items) {
    const WOOD = '#c49a6c';
    const plank = (sd, u) => ({face: sd > 0 ? '+s' : '-s', pts: [[-23.6, sd, u], [6.6, sd, u]], w: .55});
    const post = (sd, f) => ({face: sd > 0 ? '+s' : '-s', pts: [[f, sd, 5.6], [f, sd, 16]], w: .7});
    const parts = [
      {type: 'box', lo: [-23, -5.8, 2.4], hi: [24, 5.8, 5.2], fill: DARK, sw, bias: -2},
      {type: 'box', lo: [17, -6, 5], hi: [25.5, 6, 12.6], fill: cab, sw, decals: [
        {face: '+f', pts: [[25.5, -3.6, 6.6], [25.5, 3.6, 6.6], [25.5, 3.6, 11.2], [25.5, -3.6, 11.2]], fill: DARK},
        {face: '+f', pts: [[25.5, -5.6, 8], [25.5, -4.3, 8], [25.5, -4.3, 9.6], [25.5, -5.6, 9.6]], fill: '#ffffff'},
        {face: '+f', pts: [[25.5, 4.3, 8], [25.5, 5.6, 8], [25.5, 5.6, 9.6], [25.5, 4.3, 9.6]], fill: '#ffffff'}]},
      {type: 'box', lo: [8.2, -7.2, 5], hi: [17, 7.2, 21.4], fill: cab, sw, decals: [
        {face: '+f', pts: [[17, -6.2, 13.4], [17, 6.2, 13.4], [17, 6.2, 19.8], [17, -6.2, 19.8]], fill: GLASS},
        {face: '+s', pts: [[10.4, 7.2, 13.4], [15.4, 7.2, 13.4], [15.4, 7.2, 19.6], [10.4, 7.2, 19.6]], fill: GLASS},
        {face: '-s', pts: [[10.4, -7.2, 13.4], [15.4, -7.2, 13.4], [15.4, -7.2, 19.6], [10.4, -7.2, 19.6]], fill: GLASS}]},
      {type: 'box', lo: [-24, -8, 5.2], hi: [7, 8, 16.4], fill: WOOD, topFill: '#7d6047', sw, tilt: true, decals: [
        plank(8, 8.9), plank(8, 12.6), plank(-8, 8.9), plank(-8, 12.6), post(8, -9), post(8, -.5), post(-8, -9), post(-8, -.5),
        {face: '-f', pts: [[-24, -7.4, 8.9], [-24, 7.4, 8.9]], w: .55}, {face: '-f', pts: [[-24, -7.4, 12.6], [-24, 7.4, 12.6]], w: .55}]},
      {type: 'heap', lo: [-23.4, -7.4], hi: [6.4, 7.4], u0: 16.4, H: 9, fill: load, sw: .7, tilt: true, bias: 6, items: items || [
        {bag: 1, X: -.55, Y: -.2, sc: .42, th: .3, rot: -12}, {bag: 1, X: .3, Y: .35, sc: .38, th: .55, rot: 14}, {bag: 1, X: .62, Y: -.45, sc: .34, th: .8, rot: -4},
        {kind: 2, size: 5.5, X: -.1, Y: -.5, th: .4, rot: 30}, {kind: 5, size: 5, X: .05, Y: .1, th: .7, rot: -20}, {kind: 3, size: 5, X: -.75, Y: .45, th: .5, rot: 70},
        {kind: 1, size: 4.6, X: .5, Y: .1, th: .9, rot: 10}, {kind: 7, size: 4.4, X: -.3, Y: .55, th: .6, rot: -40}]},
    ];
    [[-14.5, -6.6], [-14.5, 6.6], [17, -6.6], [17, 6.6]].forEach(([f, s_]) => parts.push({type: 'wheel', c: [f, s_, 4.3], r: 4.3, rh: 1.8, w: 2.5, fill: '#6d6e71', sw, hubFill: INK}));
    return parts;
  }
  // a lorry on a round of drives, stops to load (bags fly up from the given points) and tips (the body lifts, the load
  // falls out of the back towards the given point); a flatbed's heap fills and empties as it goes
  function Lorry(kind, acts, o) {
    o = o || {};
    const isFlat = kind === 'flat' || kind === 'tipper';
    const parts = kind === 'rcv' ? rcvParts('#7a6557', '#7a6557', '#939598') : kind === 'recy' ? rcvParts('#2f9e53', '#f4f1ea', '#58595b')
      : kind === 'tipper' ? flatParts('#8fbf5a', '#7d5b3b', [{kind: 4, size: 5, X: -.4, Y: .2, th: .4, rot: 10}, {kind: 6, size: 4.6, X: .3, Y: -.3, th: .6, rot: -30}, {kind: 1, size: 4.4, X: .55, Y: .4, th: .8, rot: 20}])
      : flatParts('#e0a73c', '#808285');
    const H = holder(SVV), lorry = Model(H.w, parts), heap = parts.find(p => p.type === 'heap');
    if (kind === 'recy') {   // a white recycling mark on each side of the body
      const mark = sd => ({face: sd > 0 ? '+s' : '-s', fill: '#ffffff', w: .6, pts: [[-9.5, sd, 9], [-1.5, sd, 9], [-5.5, sd, 17], [-9.5, sd, 9]]});
      const body = parts[2], Mk = [mark(7.6), mark(-7.6)];
      Mk.forEach(d => { d.on = true; d.el = mk('path', {fill: '#ffffff', stroke: INK, 'stroke-width': .6, 'stroke-linejoin': 'round'}, body.g); body.decals.push(d); });
    }
    const R = round(acts, {noTurns: true});
    // how full the body is at the start of each act
    let lv = 0; const start = R.acts.map(a => { const s0 = lv; if (a.k === 'load') lv = Math.min(1, lv + (a.share || .5)); if (a.k === 'tip') lv = 0; return s0; });
    for (let k = 0; k < 2; k++) R.acts.forEach((a, i) => { if (i === 0) start[0] = lv; const s0 = start[i]; lv = a.k === 'load' ? Math.min(1, s0 + (a.share || .5)) : a.k === 'tip' ? 0 : s0; if (i + 1 < R.acts.length) start[i + 1] = lv; });
    const fill = q => { const a = q.a, s0 = start[q.i]; if (a.k === 'load') return lerp(s0, Math.min(1, s0 + (a.share || .5)), c01((q.ms - 300) / (a.dur - 900))); if (a.k === 'tip') return s0 * (1 - smooth(c01((q.ms - 1000) / 2400))); return s0; };
    const pieces = Array.from({length: 6}, (_, i) => flyer(i % 2 ? [2, 5, 3][i >> 1] : 'bag', 5.5));
    const M = {H, R, isV: true, lag: 0, hold: 0, off: o.off || 0, at(ms) { return where(R, ms + M.off - M.lag); }, update(ms) {
      const st = M.at(ms), q = st.q, a = q.a, P = S(st.p);
      M.fp = [[st.p[0], st.p[1], 9, st.h, 18]];
      if (!inView(P[0], P[1], 70)) { H.hide(true); pieces.forEach(e => setA(e, 'opacity', 0)); return; }
      H.hide(false);
      let tip = 0;
      if (a.k === 'tip') { const u = q.ms; tip = u < 1200 ? smooth(u / 1200) : u < a.dur - 1200 ? 1 : 1 - smooth((u - a.dur + 1200) / 1200); }
      const moving = a.path ? Math.sin(Math.PI * q.p) : 0;
      if (heap) heap.k = fill(q);
      // the body's bounce moves the whole model in one step; passed to the model it rewrote every face of the lorry each frame
      lorry.update([0, 0, 0], st.h, isFlat ? {f0: -24, u0: 5, ang: .6 * tip} : {f0: -25, u0: 4.2, ang: .56 * tip});
      setA(lorry.g, 'transform', `translate(0 ${f2(-.3 * Math.sin(q.ms / 70) * moving)})`);
      H.at(st.p, 3, [17, 5.5, st.h, 26]);
      const toS = (v, t) => { const l = lorry.scr(v, t); return [P[0] + l[0] * SVV, P[1] + l[1] * SVV]; };
      pieces.forEach(e => setA(e, 'opacity', 0));
      if (a.k === 'load' && a.from) {
        const n = a.from.length, gap = (a.dur - 1400) / n, to = toS(isFlat ? [-10, 0, 20] : [-25.5, 0, 14]);
        a.from.forEach((f, j) => { const u = (q.ms - 300 - j * gap) / 800; if (u >= 0 && u <= 1) flyTo(pieces[j % 6], SPQ(f[0], f[1], 3), to, smooth(u), 16, 160 * u, SVV, Math.min(1, u / .1, (1 - u) / .12)); });
      }
      if (a.k === 'tip' && a.to) {
        const from = toS(isFlat ? [-24.5, 0, 13] : [-25, 0, 14], true), T = SPQ(a.to[0], a.to[1], a.to[2] || 0);
        for (let i = 0; i < 6; i++) { const u = (q.ms - 1000 - i * 280) / 700; if (u >= 0 && u <= 1.6) { const v = Math.min(1, u); flyTo(pieces[i], from, [T[0] + (i % 3 - 1) * 4, T[1] + ((i >> 1) % 2) * 2], v, 4, 200 * v, SVV, Math.min(1, u / .08, (1.6 - u) / .3)); } }
      }
    }};
    actors.push(M); return M;
  }

  // ---------- people: her white figure with joints (walks, bends, throws); carries a bag or a sack
  function sackOn(P, fill) {
    const sack = {name: 'sack', g: mk('g', {}, P.g), depth: 0};
    const body = mk('path', {fill: fill || '#ece5d3', stroke: INK, 'stroke-width': .75, 'stroke-linejoin': 'round'}, sack.g);
    const weave = mk('path', {fill: 'none', stroke: '#b9ae95', 'stroke-width': .5}, sack.g);
    P.extra.push(sack);
    sack.draw = (c, sz, rot) => {
      const w = 13 * sz, h = 15 * sz, x = c[0], y = c[1];
      const pt = (u, v) => { const ca = Math.cos(rot), sa = Math.sin(rot); return P2([x + u * w * ca - v * h * sa, y + u * w * sa + v * h * ca]); };
      setA(body, 'd', `M${pt(-.22, -.5)}Q${pt(-.62, -.2)} ${pt(-.52, .22)}Q${pt(-.45, .56)} ${pt(0, .55)}Q${pt(.45, .56)} ${pt(.52, .22)}Q${pt(.62, -.2)} ${pt(.22, -.5)}Q${pt(0, -.44)} ${pt(-.22, -.5)}Z`);
      setA(weave, 'd', `M${pt(-.4, .05)}Q${pt(0, .14)} ${pt(.42, .05)}M${pt(-.36, .3)}Q${pt(0, .38)} ${pt(.38, .3)}`);
    };
    return sack;
  }
  // someone who takes a bag from home and throws it on a dump: out, throw, back, a rest at the door
  function Dumper(home, to, target, o) {
    o = o || {};
    const R = round([
      {k: 'pick', dur: 1500, tag: 'pick', faceTo: o.door},
      walk([home, ...(o.via || []), to], {tag: 'out', v: 15}),
      {k: 'throw', dur: 1200, faceTo: PQ(target[0], target[1]), tag: 'throw'},
      walk([to, ...(o.via || []).slice().reverse(), home], {v: 17}),
      {k: 'rest', dur: o.rest || 5000},
    ]);
    const iPick = R.find('pick'), iThrow = R.find('throw');
    const H = holder(SPV), P = Puppet(H.w), bag = flyer('bag');
    const M = {H, R, lag: 0, hold: 0, off: o.off || 0, at(ms) { return where(R, ms + M.off - M.lag); }, update(ms) {
      const st = M.at(ms), q = st.q, a = q.a, i = q.i, Ps = S(st.p);
      M.fp = [[st.p[0], st.p[1], 3]];
      if (!inView(Ps[0], Ps[1], 40)) { H.hide(true); setA(bag, 'opacity', 0); return; }
      H.hide(false);
      const pose = walkPose(st.dist / SPV, st.k, 5.6);
      let mode = 'none';
      if (a.k === 'pick') { const b = Math.sin(Math.PI * Math.min(1, q.ms / 1300)); pose.lean = .62 * b; pose.hipY = 18.3 - 2.6 * b; pose.hipX = -1.6 * b; pose.feet = [[3.2, 0], [-2.2, 0]]; pose.arms[0] = {to: [lerp(4, 6.8, b), 1.4, lerp(16, 11.5, b)]}; mode = q.ms > 650 ? 'hand' : 'none'; }
      if (i > iPick && i < iThrow) { mode = 'hand'; pose.arms[0] = {a: .18, e: .12}; }
      if (a.k === 'throw') {
        const u = q.ms / a.dur, ang = u < .4 ? lerp(.18, -1.05, smooth(u / .4)) : u < .58 ? lerp(-1.05, 2.3, smooth((u - .4) / .18)) : lerp(2.3, .3, smooth((u - .58) / .42));
        pose.arms[0] = {a: ang, e: u < .4 ? .5 : .15}; pose.lean = u < .4 ? -.08 : .14; mode = u < .52 ? 'hand' : 'fly';
      }
      draw3(P, [0, 0, 0], st.h, pose); H.at(st.p, o.dy);
      if (mode === 'hand') flyTo(bag, [Ps[0] + P.hands[0][0] * SPV, Ps[1] + P.hands[0][1] * SPV], [0, 0], 0, 0, 0, SPV * 1.1);
      else if (mode === 'fly') { const u = Math.min(1, (q.ms - .52 * a.dur) / 560), h0 = P.F.toS([6, 0, 36]), T = SPQ(target[0], target[1], 2); if (u < 1) flyTo(bag, [Ps[0] + h0[0] * SPV, Ps[1] + h0[1] * SPV], T, u, 14, -200 * u, SPV * lerp(1.1, .9, u)); else setA(bag, 'opacity', 0); }
      else setA(bag, 'opacity', 0);
    }};
    actors.push(M); return M;
  }
  // a waste picker on foot: picks along a dump into the sack on their back, carries it to the recycling plant, empties it
  function Picker(pickAt, faceTo, nodes, drop, dropTo, o) {
    o = o || {};
    const R = round([
      {k: 'pick', dur: o.pick || 6500, faceTo: PQ(faceTo[0], faceTo[1]), tag: 'pick'},
      walk(nodes, {tag: 'out', v: 15, ln: o.ln}),
      {k: 'drop', dur: 2800, faceTo: PQ(dropTo[0], dropTo[1]), tag: 'drop'},
      walk(nodes.slice().reverse(), {v: 18, tag: 'back', ln: o.ln}),
    ], {turn: 1.3});
    const iPick = R.find('pick'), iDrop = R.find('drop');
    const H = holder(SPV), P = Puppet(H.w), sack = sackOn(P, o.sack), bits = Array.from({length: 5}, (_, i) => flyer((o.bits || [2, 5, 3, 1, 0])[i], 4.6));
    if (o.vest) setA(P.parts.torso.p[1], 'stroke', VEST);
    const M = {H, R, lag: 0, hold: 0, off: o.off || 0, at(ms) { return where(R, ms + M.off - M.lag); }, update(ms) {
      const st = M.at(ms), q = st.q, a = q.a, i = q.i, Ps = S(st.p);
      M.fp = [[st.p[0], st.p[1], 3]];
      bits.forEach(e => setA(e, 'opacity', 0));
      if (!inView(Ps[0], Ps[1], 40)) { H.hide(true); return; }
      H.hide(false);
      const pose = walkPose(st.dist / SPV, st.k, 5.4); pose.lean += .2; pose.hipY -= .4;
      let sz = i > iPick && i < iDrop ? 1 : .55, at_ = [-6.2, 0, 24.5], srot = -.25;
      pose.arms[0] = {to: [-1.4, 2.3, 32.6]};
      if (a.k === 'pick') {
        const u = q.ms / a.dur, ph = q.ms / 1300, n = Math.floor(ph), w = ph - n, cyc = q.ms < a.dur - 500 ? Math.sin(Math.PI * Math.min(1, w / .6)) : 0;
        sz = .55 + .45 * smooth(u); pose.lean = .25 + .5 * cyc; pose.hipY = 18.3 - 2.2 * cyc; pose.hipX = -1.3 * cyc; pose.feet = [[3, 0], [-2, 0]];
        pose.arms[1] = w < .6 ? {to: [lerp(5, 7.5, cyc), -1.6, lerp(17, 8.5, cyc)]} : {to: [lerp(4, -3, (w - .6) / .4), -2.4, lerp(20, 31, (w - .6) / .4)]};
        draw3(P, [0, 0, 0], st.h, pose);
        const v = (w - .58) / .38;
        if (v >= 0 && v <= 1 && q.ms < a.dur - 500) { const fr = P.hands[1], to = P.F.toS([-6.5, 0, 31.5]); flyTo(bits[n % 5], [Ps[0] + fr[0] * SPV, Ps[1] + fr[1] * SPV], [Ps[0] + to[0] * SPV, Ps[1] + to[1] * SPV], v, 6 * SPV, 300 * v, SPV); }
      } else if (a.k === 'drop') {
        const u = q.ms / a.dur, s_ = u < .25 ? smooth(u / .25) : u < .75 ? 1 : 1 - smooth((u - .75) / .25);
        at_ = [lerp(-6.2, 7, s_), lerp(0, 1.5, s_), lerp(24.5, 12, s_)]; srot = lerp(-.25, 1.9, s_); sz = u < .3 ? 1 : u < .7 ? lerp(1, .55, (u - .3) / .4) : .55;
        pose.arms[0] = {to: [lerp(-1.4, 7.5, s_), lerp(2.3, 2, s_), lerp(32.6, 18, s_)]}; pose.arms[1] = {to: [lerp(4, 7.5, s_), -2, lerp(18, 14, s_)]}; pose.lean = .2 + .25 * s_;
        draw3(P, [0, 0, 0], st.h, pose);
        const T = SPQ(dropTo[0], dropTo[1], 2);
        for (let k = 0; k < 5; k++) { const v = (u - .3 - k * .07) / .2; if (v >= 0 && v <= 1) { const fr = P.F.toS([9, 1, 14]); flyTo(bits[k], [Ps[0] + fr[0] * SPV, Ps[1] + fr[1] * SPV], [T[0] + (k - 2) * 2, T[1]], v, 8, 200 * v, SPV); } }
      } else { if (i === R.find('back')) pose.lean -= .12; draw3(P, [0, 0, 0], st.h, pose); }
      sack.depth = P.F.dep(at_) + .1; sack.draw(P.F.toS(at_), sz, srot * (Math.cos(st.h) >= 0 ? 1 : -1) * .6);
      H.at(st.p);
    }};
    actors.push(M); return M;
  }
  // the waste characterisation team: sorters squat at the sample heap and drop each piece into the tub for its material;
  // the recorder reads the scale and writes on a clipboard. Hi-vis vests: the torso's white inner stroke turns yellow.
  const VEST = '#f6c623';
  function Sorter(at_, heap, seq, o) {
    o = o || {};
    const H = holder(SPV), P = Puppet(H.w), G0 = PQ(at_[0], at_[1]), A = PQ(heap[0], heap[1]), hd = Math.atan2(A[1] - G0[1], A[0] - G0[0]);
    setA(P.parts.torso.p[1], 'stroke', VEST);
    const bit = flyer(seq[0][0], 4.2), TC = o.tc || 2600;
    const M = {fp: [[G0[0], G0[1], 3]], update(ms) {
      ms += o.off || 0;
      const Ps = S(G0);
      if (!inView(Ps[0], Ps[1], 40)) { H.hide(true); setA(bit, 'opacity', 0); return; }
      H.hide(false);
      const n = Math.floor(ms / TC), w = (ms - n * TC) / TC, job = seq[n % seq.length];
      setKind(bit, job[0]);
      const r = w < .38 ? smooth(w / .38) : w < .56 ? 1 - smooth((w - .38) / .18) : 0, up = w < .38 ? 0 : w < .56 ? smooth((w - .38) / .18) : w < .72 ? 1 : 1 - smooth((w - .72) / .28);
      const pose = walkPose(0, 0);
      pose.feet = [[4.6, 0], [-1.6, 0]]; pose.hipY = 11.6 - .8 * r + .3 * Math.sin(ms / 900); pose.hipX = -1.2; pose.lean = .42 + .28 * r;
      pose.arms[0] = {to: [8.2, 2.6, 10.6 - r]};
      const rest = [4.5, -2.2, 14], low = [12.5, -1.4, 4.2], hi = [4.6, -3.6, 21.5];
      const t = r > 0 && w < .38 ? low.map((v, k) => lerp(rest[k], v, r)) : w < .72 ? hi.map((v, k) => lerp(w < .38 ? rest[k] : low[k], v, w < .38 ? 0 : up)) : hi.map((v, k) => lerp(rest[k], v, up));
      pose.arms[1] = {to: t};
      draw3(P, [0, 0, 0], hd, pose); H.at(G0);
      if (w > .3 && w < .6) { const h_ = P.hands[1]; flyTo(bit, [Ps[0] + h_[0] * SPV, Ps[1] + h_[1] * SPV], [0, 0], 0, 0, 0, SPV * 1.05); }
      else if (w >= .6 && w < .86) { const v = (w - .6) / .26, h0 = P.F.toS(hi), T = SPQ(job[1][0], job[1][1], 3.4); flyTo(bit, [Ps[0] + h0[0] * SPV, Ps[1] + h0[1] * SPV], T, v, 7, 260 * v, SPV * 1.05, v > .85 ? (1 - v) / .15 : 1); }
      else setA(bit, 'opacity', 0);
    }};
    actors.push(M); return M;
  }
  function Recorder(at_, look, o) {
    o = o || {};
    const H = holder(SPV), P = Puppet(H.w), G0 = PQ(at_[0], at_[1]), L = PQ(look[0], look[1]), hd = Math.atan2(L[1] - G0[1], L[0] - G0[0]);
    setA(P.parts.torso.p[1], 'stroke', VEST);
    const clip = {name: 'clip', g: mk('g', {}, P.g), depth: 0};
    const board = mk('path', {fill: '#a97c50', stroke: INK, 'stroke-width': .55, 'stroke-linejoin': 'round'}, clip.g);
    const paper = mk('path', {fill: '#fff', stroke: INK, 'stroke-width': .3, 'stroke-linejoin': 'round'}, clip.g);
    const ruled = mk('path', {fill: 'none', stroke: '#6eaada', 'stroke-width': .35}, clip.g);
    P.extra.push(clip);
    const C4 = (x0, x1, y0, y1, z0, z1) => [[x0, y0, z0], [x0, y1, z0], [x1, y1, z1], [x1, y0, z1]];
    const M = {fp: [[G0[0], G0[1], 3]], update(ms) {
      ms += o.off || 0;
      const Ps = S(G0);
      if (!inView(Ps[0], Ps[1], 40)) { H.hide(true); return; }
      H.hide(false);
      const cyc = ms % 7000, look_ = cyc < 1600 ? Math.sin(Math.PI * cyc / 1600) : 0;   // looks up at the scale now and then, then writes
      const pose = walkPose(0, 0); pose.hipY = 18.3 + .2 * Math.sin(ms / 1300); pose.lean = .1 - .14 * look_;
      pose.arms[0] = {to: [8.4, 1.2, 20.5]};
      const s = Math.sin(ms / 140), x = ((ms % 1400) / 1400 - .5) * 2.6;
      pose.arms[1] = look_ > .05 ? {to: [6.6, -1, 21.5]} : {to: [8.6, x, 23.5 + .5 * s]};
      clip.depth = frame([0, 0, 0], hd).dep([8.6, 0, 22]) - .2;
      draw3(P, [0, 0, 0], hd, pose);
      const tz = pose.lean > .05 ? 0 : -1, poly = a => 'M' + a.map(v => P2(P.F.toS(v))).join('L') + 'Z';
      setA(board, 'd', poly(C4(9.6, 7.4 + tz, -3.3, 3.3, 17.8, 26.4)));
      setA(paper, 'd', poly(C4(9.45, 7.55 + tz, -2.8, 2.8, 18.4, 25.6)));
      setA(ruled, 'd', [.25, .45, .65].map(u => 'M' + P2(P.F.toS([lerp(9.45, 7.55 + tz, u), -2.1, lerp(18.4, 25.6, u)])) + 'L' + P2(P.F.toS([lerp(9.45, 7.55 + tz, u), 1.8, lerp(18.4, 25.6, u)]))).join(''));
      H.at(G0);
    }};
    actors.push(M); return M;
  }
  // ---------- animals: cows that wander a dump, grazing on the rubbish. Drawn like her figures (flat fill, thin ink line)
  // but built in 3D like the people: the body is the outline of its two sides, so it turns smoothly.
  const angTo = (a, b) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
  let cowN = 0;
  function Cow(pts, o) {
    o = o || {};
    const id = 'cowc' + (cowN++), body = o.body || '#f4f1ea', patch = o.patch || null, face = o.face || body, zebu = !!o.zebu;
    const H = holder(SPV), g = H.w, legNear = shade(body, .96), legFar = shade(body, .8), HOOF = '#3b3a3c', PINK = '#d9a7a0';
    const earCol = o.ear || patch || face, tuftCol = o.tuft || patch || '#4a3526', udder = o.udder !== false;
    const defs = mk('defs', {}, g), cp = mk('clipPath', {id}, defs);
    // legs: elbow or stifle, then the knee (front, bends forwards) or the hock (back, bends backwards), then fetlock and hoof.
    // A cow walks in four beats: left hind, left fore, right hind, right fore.
    const LEGS = [[10, 3.3, 14.8, 10.6, 7.8, 5.2, 1, .25, 3.4, [3.1, 2.1, 1.45]], [10, -3.3, 14.8, 10.6, 7.8, 5.2, 1, .75, 3.4, [3.1, 2.1, 1.45]],
      [-10.8, 3.7, 15.2, -12.6, 7.6, 6.4, -1, 0, 2.8, [3.9, 2.0, 1.45]], [-10.8, -3.7, 15.2, -12.6, 7.6, 6.4, -1, .5, 2.8, [3.9, 2.0, 1.45]]]
      .map(([x, y, z, hx, a, b, pole, off, lift, w]) => ({x, y, z, hx, a, b, pole, off, lift, w}));
    const legEl = LEGS.map(() => { const e = mk('g', {}, g); return {g: e, leg: mk('path', {stroke: INK, 'stroke-width': .6, 'stroke-linejoin': 'round'}, e), hoof: mk('path', {fill: HOOF, stroke: INK, 'stroke-width': .45, 'stroke-linejoin': 'round'}, e)}; });
    const udG = udder ? mk('g', {}, g) : null, teatO = udder && mk('path', {fill: 'none', stroke: INK, 'stroke-width': 1.5, 'stroke-linecap': 'round'}, udG),
      teat = udder && mk('path', {fill: 'none', stroke: PINK, 'stroke-width': .75, 'stroke-linecap': 'round'}, udG), udEl = udder && mk('path', {fill: PINK, stroke: INK, 'stroke-width': .55, 'stroke-linejoin': 'round'}, udG);
    const tg = mk('g', {}, g), tail = mk('path', {fill: 'none', stroke: INK, 'stroke-width': 1.05, 'stroke-linecap': 'round'}, tg), tuft = mk('ellipse', {rx: 1.15, ry: 2.1, fill: tuftCol, stroke: INK, 'stroke-width': .4}, tg);
    // the body is a few rounded pieces (barrel, hindquarters, neck, the zebu's hump) drawn as one: every outline first, then every fill
    const uO = mk('g', {}, g), uF = mk('g', {}, g);
    const pcs = [0, 1, 2].concat(zebu ? [3] : []).map(() => ({o: mk('path', {fill: body, stroke: INK, 'stroke-width': 1.5, 'stroke-linejoin': 'round'}, uO), f: mk('path', {fill: body}, uF), c: mk('path', {}, cp)}));
    const patches = mk('g', {'clip-path': `url(#${id})`}, g), patchEls = patch ? [0, 1, 2].map(() => mk('path', {fill: patch}, patches)) : [];
    const lines = mk('path', {fill: 'none', stroke: INK, 'stroke-width': .45, 'stroke-linecap': 'round', opacity: .55}, g);
    const hg = mk('g', {}, g);
    const earB = mk('path', {fill: earCol, stroke: INK, 'stroke-width': .5, 'stroke-linejoin': 'round'}, hg);
    const head = mk('path', {fill: face, stroke: INK, 'stroke-width': .75, 'stroke-linejoin': 'round'}, hg);
    const muzzle = mk('path', {fill: PINK, stroke: INK, 'stroke-width': .5, 'stroke-linejoin': 'round'}, hg), nose = mk('path', {fill: INK}, hg), eyes = mk('path', {fill: INK}, hg);
    const earF = mk('path', {fill: earCol, stroke: INK, 'stroke-width': .5, 'stroke-linejoin': 'round'}, hg), earFi = mk('path', {fill: PINK}, hg);
    const hornO = mk('path', {fill: 'none', stroke: INK, 'stroke-width': 2.1, 'stroke-linecap': 'round'}, hg), horn = mk('path', {fill: 'none', stroke: '#e6dcc4', 'stroke-width': 1.2, 'stroke-linecap': 'round'}, hg);
    const chew = flyer(o.eats != null ? o.eats : 1, 4.2);
    // side profiles (x along, z up, half-width): a deep barrel with a straight back, then hip bones, a sloping rump and the thighs
    const BARREL = [[11.5, 27.6, 4.4], [4, 27.3, 4.8], [-4, 27.2, 5.2], [-8.5, 27.6, 5.6], [-3, 20, 6.6], [6, 20, 6.3], [-9.6, 17.5, 6.2], [-7, 13.8, 5.4],
      [-1, 12.6, 5.6], [5, 12.8, 5.4], [10, 13.4, 4.8], [13.6, 15.4, 4.4], [15.2, 19.2, 4.4], [14.8, 23.4, 4.2], [13.2, 26.4, 4.2]];
    const HIND = [[-7, 28.3, 5.4], [-8.6, 28.7, 6.0], [-11.5, 28.1, 5.0], [-15.2, 27.9, 3.4], [-16.9, 26.4, 3.4], [-17.5, 22.5, 4.6], [-16.8, 17.5, 4.6],
      [-15.4, 13.8, 3.8], [-12.6, 12.8, 4.2], [-10.4, 13.6, 4.8], [-8.6, 17, 6.0], [-7.6, 22, 6.4]];
    const HUMP = [[6.5, 27, 3], [8, 31.6, 2.6], [10.5, 32.4, 2.6], [12.6, 30.6, 2.8], [13.4, 27, 3.2]];
    const UDDER = [[-10, 14.2, 2.2], [-9.8, 12, 2.6], [-8.6, 10.6, 2.6], [-5.6, 10.6, 2.6], [-4.4, 12, 2.4], [-4.6, 14.2, 2]];
    const PATCH = [[[2, 28], [9, 28], [10.4, 21.5], [5, 17.4], [0.6, 20.6]], [[-14.4, 28.4], [-6.4, 28.8], [-5.2, 22.4], [-9.2, 18.6], [-15.4, 20.4]], [[-4.4, 15.2], [1.4, 14.2], [0.4, 11.8], [-5.2, 12.2]]];
    // the head (a along it from the poll, b towards the face, half-width), turned on the neck
    const HEADP = [[-.6, .6, 2.0], [0, 1.4, 2.2], [2.6, 1.7, 3.2], [6.4, 1.3, 2.4], [9.6, 1.2, 2.5], [10.9, .9, 2.7], [11.5, -.5, 2.7], [11.1, -1.9, 2.4],
      [8.6, -2.4, 2.2], [5.2, -3.3, 2.4], [2.8, -4.4, 2.8], [.6, -3.7, 2.4]];
    const MUZ = [[9.3, 1.25], [10.95, .95], [11.55, -.5], [11.15, -2.0], [9.3, -2.2]];
    const NB = [11.5, 21], LN = 9.5, HSC = 1.15, STR = 15, BETA = .66;     // neck base, neck length, stride and the share of it a hoof is on the ground
    // the route: graze at each point, turn, walk on
    const V = o.v || 3.2, seq = []; let T = 0;
    const W2 = pts.map(v => PQ(v[0], v[1]));
    for (let i = 0; i < W2.length; i++) {
      const a = W2[i], b = W2[(i + 1) % W2.length], h = Math.atan2(b[1] - a[1], b[0] - a[0]), dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const GZ = o.graze || [9000, 7000, 11000], gz = GZ[i % GZ.length];
      seq.push({k: 'graze', t0: T, dur: gz, at: a}); T += gz;
      seq.push({k: 'turn', t0: T, dur: 1800, at: a, h}); T += 1800;
      seq.push({k: 'walk', t0: T, dur: dist / V * 1000, a, b, h}); T += dist / V * 1000;
    }
    seq.forEach((s, i) => { if (s.k === 'turn') { let j = i; do { j = (j + seq.length - 1) % seq.length; } while (seq[j].k !== 'walk'); s.h0 = seq[j].h; } });
    const nrm = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
    function ribbon(P, w) {          // a leg seen from anywhere: tapering from the body down to the fetlock, with a knobbly joint
      const n1 = nrm(P[0], P[1]), n2 = nrm(P[1], P[2]); let nj = [n1[0] + n2[0], n1[1] + n2[1]]; const lj = Math.hypot(nj[0], nj[1]) || 1; nj = [nj[0] / lj, nj[1] / lj];
      const mj = 1 / Math.max(.6, n1[0] * nj[0] + n1[1] * nj[1]), L = [[P[0], n1, w[0]], [P[1], nj, w[1] * mj], [P[2], n2, w[2]]];
      const side = s => L.map(([p, n, ww]) => [p[0] + s * n[0] * ww / 2, p[1] + s * n[1] * ww / 2]);
      return 'M' + side(1).concat(side(-1).reverse()).map(P2).join('L') + 'Z';
    }
    function quad(a, b, wa, wb) {     // a hoof: narrow at the pastern, wide where it meets the ground
      const n = nrm(a, b); return 'M' + [[a[0] + n[0] * wa, a[1] + n[1] * wa], [b[0] + n[0] * wb, b[1] + n[1] * wb], [b[0] - n[0] * wb, b[1] - n[1] * wb], [a[0] - n[0] * wa, a[1] - n[1] * wa]].map(P2).join('L') + 'Z';
    }
    const dot = (p, r) => `M${f2(p[0] - r)} ${f2(p[1])}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
    const M = {fp: [[W2[0][0], W2[0][1], 6]], update(ms) {
      const u = (((ms + (o.off || 0)) % T) + T) % T;
      let s = seq[0]; for (const x of seq) if (x.t0 <= u) s = x;
      const k = u - s.t0;
      let m, h, walking = 0, dist = 0, gz = 0;
      if (s.k === 'walk') { const t = k / s.dur; m = [lerp(s.a[0], s.b[0], t), lerp(s.a[1], s.b[1], t), 0]; h = s.h; walking = Math.min(1, k / 600, (s.dur - k) / 600); dist = k / 1000 * V / SPV; }
      else if (s.k === 'turn') { m = s.at; h = s.h0 + angTo(s.h0, s.h) * smooth(k / s.dur); walking = .45 * Math.sin(Math.PI * k / s.dur); dist = k / 1000 * 1.4 / SPV; }
      else { m = s.at; let j = seq.indexOf(s); do { j = (j + seq.length - 1) % seq.length; } while (seq[j].k !== 'walk'); h = seq[j].h; gz = Math.min(1, k / 900, (s.dur - k) / 900); }
      if (o.climb) { const sx = (m[0] - 30) / C, dy = (m[1] - 901) / C; m = [m[0], m[1], zAt((sx - dy) / 2, (sx + dy) / 2)]; }   // up the dump's mound
      M.fp[0] = [m[0], m[1], 6];
      const Ps = S(m);
      if (!inView(Ps[0], Ps[1], 50)) { H.hide(true); setA(chew, 'opacity', 0); return; }
      H.hide(false);
      const F = frame([0, 0, 0], h), near = Math.cos(h) >= 0 ? 1 : -1;      // the side towards us
      const cyc = dist / STR, bob = walking * .3 * Math.sin(4 * Math.PI * cyc);
      const B3 = (x, y, z) => F.toS([x, y, z + bob]);
      // head: carried low while walking, nodding with each front step; down in the rubbish to graze, chewing; now and then it looks up at us
      const look = s.k === 'graze' && s.dur > 8000 && k > s.dur * .45 && k < s.dur * .45 + 2200 ? Math.sin(Math.PI * (k - s.dur * .45) / 2200) : 0;
      const gk = gz * (1 - look * .85);
      const th = lerp(.28 + walking * .06 * Math.sin(4 * Math.PI * cyc + .6), -.95, gk), ph = lerp(-.8, -1.45 + .04 * Math.sin(ms / 260), gk);
      const psi = gz * .14 * Math.sin(ms / 2300 + (o.off || 0)) + look * .5 * near, cy = Math.cos(psi), sy = Math.sin(psi);
      const poll = [NB[0] + LN * Math.cos(th), NB[1] + LN * Math.sin(th)], ah = [Math.cos(ph), Math.sin(ph)], bh = [-ah[1], ah[0]];
      const hq = (a, b, y) => { a *= HSC; b *= HSC; y *= HSC; const x = poll[0] + a * ah[0] + b * bh[0] - NB[0], z = poll[1] + a * ah[1] + b * bh[1] + bob; return [NB[0] + x * cy - y * sy, x * sy + y * cy, z]; };
      const hS = (a, b, y) => F.toS(hq(a, b, y));
      // body pieces
      const piece = (L, e) => { const Q = []; L.forEach(([x, z, w]) => { Q.push(B3(x, w, z)); Q.push(B3(x, -w, z)); }); const d = smoothClosed(hull2(Q)); setA(e.o, 'd', d); setA(e.f, 'd', d); setA(e.c, 'd', d); };
      piece(BARREL, pcs[0]); piece(HIND, pcs[1]); if (zebu) piece(HUMP, pcs[3]);
      const Nk = []; [[9.2, 26.6, 3.8], [14.6, 15.6, 3.6], [12.6, 22, 4.4]].forEach(([x, z, w]) => { Nk.push(B3(x, w, z)); Nk.push(B3(x, -w, z)); });
      [[0, 1.3], [.6, -3.6], [1.6, 1.5], [1.8, -3.9]].forEach(([a, b]) => { Nk.push(hS(a, b, 2.3)); Nk.push(hS(a, b, -2.3)); });
      const thr = hq(.6, -3.7, 0), dw = zebu ? 3.4 : 1.5;     // the dewlap hangs under the neck
      [[.5, 1.2], [.25, 1]].forEach(([t, k_]) => { const x = lerp(14.6, thr[0], t), z = lerp(15.6, thr[2] - bob, t) - dw * k_, y = lerp(0, thr[1], t); Nk.push(B3(x, y + 1.4, z)); Nk.push(B3(x, y - 1.4, z)); });
      const nd = smoothClosed(hull2(Nk)); setA(pcs[2].o, 'd', nd); setA(pcs[2].f, 'd', nd); setA(pcs[2].c, 'd', nd);
      patchEls.forEach((e, j) => setA(e, 'd', 'M' + PATCH[j].map(([x, z]) => P2(B3(x, near * 6.5, z))).join('L') + 'Z'));
      const sd = near * 6.3;
      setA(lines, 'd', `M${P2(B3(-7.8, sd, 24.6))}Q${P2(B3(-6, sd + near * .4, 19.6))} ${P2(B3(-9.4, sd, 15))}`);     // the front of the thigh
      if (udder) {
        const Q = []; UDDER.forEach(([x, z, w]) => { Q.push(B3(x, w, z)); Q.push(B3(x, -w, z)); }); setA(udEl, 'd', smoothClosed(hull2(Q)));
        const td = [-8.4, -5.8].map(x => [1.3, -1.3].map(y => `M${P2(B3(x, y, 11))}L${P2(B3(x + .2, y, 9.4))}`).join('')).join('');
        setA(teatO, 'd', td); setA(teat, 'd', td);
      }
      // the head and its bits
      const Hd = []; HEADP.forEach(([a, b, w]) => { Hd.push(hS(a, b, w)); Hd.push(hS(a, b, -w)); });
      setA(head, 'd', smoothClosed(hull2(Hd)));
      const Mz = []; MUZ.forEach(([a, b]) => { Mz.push(hS(a, b, 2.75)); Mz.push(hS(a, b, -2.75)); }); setA(muzzle, 'd', smoothClosed(hull2(Mz)));
      const fwd = hq(12, -.5, 0), bk = hq(10, -.5, 0), front = F.dep([fwd[0] - bk[0], fwd[1] - bk[1], 0]) > .3 && gk < .5;
      setA(nose, 'd', front ? [1, -1].map(y => dot(hS(11.5, -.3, y * 1.05), .38)).join('') : '');
      const vis = y => F.dep([-y * sy, y * cy, 0]) > .12;     // is that side of the face towards us?
      setA(eyes, 'd', [1, -1].filter(vis).map(y => dot(hS(3.1, .3, y * 3.05), .68)).join(''));
      const flick = Math.pow(Math.max(0, Math.sin(ms / 900 + (o.off || 0) * .7)), 12) * 1.6;
      const ear = (y, inner) => {
        const q = inner ? .62 : 1, Z = zebu ? [[.2, .3], [-.2, -2.2, 4.8], [3.4, -5.6 + flick, 4.4], [3.8, -3.6, 3.0], [1.9, -1.5]] : [[.4, .2], [.2, -.4, 5.0], [3.4, -2.2 + flick, 6.0], [3.4, -2.8, 4.2], [1.9, -1.5]];
        const at = (p, w) => hS(lerp(1.15, p[0], q), lerp(-.6, p[1], q), y * (inner ? lerp(2.1, w, .92) + .05 : w));
        return `M${P2(at(Z[0], 2.1))}Q${P2(at(Z[1], Z[1][2]))} ${P2(at(Z[2], Z[2][2]))}Q${P2(at(Z[3], Z[3][2]))} ${P2(at(Z[4], 2.1))}Z`;
      };
      const ny = vis(1) ? 1 : -1;
      setA(earB, 'd', ear(-ny)); setA(earF, 'd', ear(ny)); setA(earFi, 'd', ear(ny, true));
      if (o.horns !== false) {
        const hd = y => zebu ? `M${P2(hS(.2, 1.2, y * 1.4))}Q${P2(hS(-.2, 3.4, y * 2.4))} ${P2(hS(.6, 5.0, y * 2.0))}` : `M${P2(hS(.3, 1.0, y * 1.7))}Q${P2(hS(-.6, 2.4, y * 4.4))} ${P2(hS(.4, 4.2, y * 4.9))}`;
        const d = hd(1) + hd(-1); setA(hornO, 'd', d); setA(horn, 'd', d);
      }
      // legs
      LEGS.forEach((L, j) => {
        const phs = ((cyc + L.off) % 1 + 1) % 1, A = BETA * STR / 2 * walking;
        let hx, hz;
        if (phs < BETA) { hx = A * (1 - 2 * phs / BETA); hz = 0; }
        else { const t = (phs - BETA) / (1 - BETA); hx = -A + 2 * A * smooth(t); hz = L.lift * walking * Math.sin(Math.PI * t); }
        const top = [L.x, L.y, L.z + bob], fet = [L.hx + hx, L.y, 1.9 + hz];
        const [jt, fe] = ik3(top, fet, L.a, L.b, [L.pole, 0, .05]);
        const ex = fe[0] - jt[0], ez = fe[2] - jt[2], el = Math.hypot(ex, ez) || 1, hb = [fe[0] + ex / el * 1.9 + .3, L.y, Math.max(0, fe[2] + ez / el * 1.9)];
        const e = legEl[j], Sx = [F.toS(top), F.toS(jt), F.toS(fe)], ht = F.toS([lerp(fe[0], hb[0], .3), L.y, lerp(fe[2], hb[2], .3)]);
        setA(e.leg, 'd', ribbon(Sx, L.w)); setA(e.leg, 'fill', L.y * near > 0 ? legNear : legFar);
        setA(e.hoof, 'd', quad(ht, F.toS(hb), .8, 1.15));
        e.dep = F.dep([L.x, L.y, 0]);
      });
      // tail swishing
      const sw = 2.6 * Math.sin(ms / 620 + (o.off || 0)), t0 = B3(-15.9, 0, 27.4), t1 = B3(-18.4, sw * .5, 21), t2 = F.toS([-17.8, sw, 11.4]);
      setA(tail, 'd', `M${P2(t0)}Q${P2(t1)} ${P2(t2)}`); setA(tuft, 'cx', f2(t2[0])); setA(tuft, 'cy', f2(t2[1] + 1.4));
      // order: everything under or behind the body by depth, then the body, then the tail and head if they are on our side
      const headNear = F.dep([20, 0, 0]) > -12, tailNear = F.dep([-17, 0, 0]) > 0, pre = legEl.map(e => [e.dep, e.g]);
      if (udder) pre.push([F.dep([-7.2, 0, 0]), udG]);
      if (!headNear) pre.push([F.dep(hq(4, 0, 0)), hg]);
      if (!tailNear) pre.push([F.dep([-17, 0, 0]), tg]);
      pre.sort((a, b) => a[0] - b[0]);
      const order = pre.map(v => v[1]).concat([uO, uF, lines, patches]);
      if (tailNear) order.push(tg);
      if (headNear) order.push(hg);
      const key = order.map(e => e === hg ? 'h' : e === tg ? 't' : e === udG ? 'u' : e === uO ? 'b' : legEl.findIndex(l => l.g === e)).join();
      if (key !== M.key) { M.key = key; order.forEach(e => g.appendChild(e)); }
      H.at(m, 0, [6, 2.4, h, 10]);
      // a bit of plastic at its mouth while it grazes, gone when it lifts its head
      if (gz > .6 && look < .2) { const mp = hS(11.2, -2, 0); flyTo(chew, [Ps[0] + mp[0] * SPV, Ps[1] + mp[1] * SPV + .4 * Math.sin(ms / 260)], [0, 0], 0, 0, 20 * Math.sin(ms / 300), SPV * .9); }
      else setA(chew, 'opacity', 0);
    }};
    actors.push(M); return M;
  }
  // ---------- the sea and the beach: swimmers doing the crawl, someone floating in a ring, and beachgoers who drop litter
  const limbPair = (parent, w, fill) => { const g = mk('g', {}, parent); return {g, p: [mk('path', {fill: 'none', stroke: INK, 'stroke-width': w + 1.14, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}, g), mk('path', {fill: 'none', stroke: fill || '#fff', 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}, g)]}; };
  const setLimb = (L, d) => { setA(L.p[0], 'd', d); setA(L.p[1], 'd', d); };
  function ringPath(F, r, z, ry) { let d = ''; for (let i = 0; i <= 24; i++) { const t = i / 24 * TAU; d += (i ? 'L' : 'M') + P2(F.toS([Math.cos(t) * r, Math.sin(t) * (ry || r), z || 0])); } return d + 'Z'; }
  function Swimmer(a, b, o) {
    o = o || {};
    const A = PQ(a[0], a[1]), B = PQ(b[0], b[1]), L = Math.hypot(B[0] - A[0], B[1] - A[1]), V = o.v || 4.2, TS = L / V * 1000, TT = 2600, T = 2 * (TS + TT);
    const h0 = Math.atan2(B[1] - A[1], B[0] - A[0]);
    const H = holder(SPV), g = H.w;
    const under = mk('path', {fill: '#fff', opacity: .35}, g), wake = mk('path', {fill: 'none', stroke: '#fff', 'stroke-width': 1.1, 'stroke-linecap': 'round', opacity: .9}, g);
    const rip = [0, 1].map(() => mk('path', {fill: 'none', stroke: '#fff', 'stroke-width': .9}, g));
    const arms = [limbPair(g, 2.5), limbPair(g, 2.5)], head = mk('circle', {r: 3.75, fill: '#fff', stroke: INK, 'stroke-width': .57}, g);
    const cap = o.cap ? mk('path', {fill: o.cap, stroke: INK, 'stroke-width': .45}, g) : null;
    const splash = mk('g', {}, g), drops = [0, 1, 2].map(() => mk('circle', {r: .8, fill: '#fff', stroke: '#6eaada', 'stroke-width': .3}, splash));
    const M = {update(ms) {
      const u = (((ms + (o.off || 0)) % T) + T) % T;
      let m, h, swim = 1;
      if (u < TS) { const t = u / TS; m = [lerp(A[0], B[0], t), lerp(A[1], B[1], t), 0]; h = h0; }
      else if (u < TS + TT) { const t = (u - TS) / TT; m = [B[0], B[1], 0]; h = h0 + Math.PI * smooth(t); swim = .35; }
      else if (u < 2 * TS + TT) { const t = (u - TS - TT) / TS; m = [lerp(B[0], A[0], t), lerp(B[1], A[1], t), 0]; h = h0 + Math.PI; }
      else { const t = (u - 2 * TS - TT) / TT; m = [A[0], A[1], 0]; h = h0 + Math.PI + Math.PI * smooth(t); swim = .35; }
      const Ps = S(m);
      if (!inView(Ps[0], Ps[1], 30)) { H.hide(true); return; }
      H.hide(false);
      const F = frame([0, 0, 0], h), near = Math.cos(h) >= 0 ? 1 : -1, bob = .5 * Math.sin(ms / 420);
      // the body under the water, offset back from the head
      let ud = ''; for (let i = 0; i <= 20; i++) { const t = i / 20 * TAU; ud += (i ? 'L' : 'M') + P2(F.toS([-6 + Math.cos(t) * 8, Math.sin(t) * 3, -.3])); } setA(under, 'd', ud + 'Z');
      setA(wake, 'd', swim > .5 ? `M${P2(F.toS([-3, 2.6, 0]))}L${P2(F.toS([-16, 7, 0]))}M${P2(F.toS([-3, -2.6, 0]))}L${P2(F.toS([-16, -7, 0]))}` : '');
      rip.forEach((r, j) => { const k = ((ms / 1400 + j / 2) % 1), rr = 5 + 9 * k; setA(r, 'd', ringPath(F, rr, 0, rr)); setA(r, 'opacity', f2((1 - k) * .9)); });
      const hc = F.toS([2.6, 0, 2.2 + bob]); setA(head, 'cx', f2(hc[0])); setA(head, 'cy', f2(hc[1]));
      if (cap) setA(cap, 'd', `M${f2(hc[0] - 3.75)} ${f2(hc[1] - .2)}A3.75 3.75 0 0 1 ${f2(hc[0] + 3.75)} ${f2(hc[1] - .2)}Z`);
      // the crawl: each arm comes over the water in turn
      let sp = -1;
      const order = [];
      arms.forEach((L, i) => {
        const sd = i ? -1 : 1, ph = ((ms * swim / 1500 + i / 2) % 1), w = ph * 2;
        if (w < 1 && swim > .5) {
          const sh = [.6, sd * 3.2, .6], el = [lerp(-3, 5, w), sd * 5, 1 + 6 * Math.sin(Math.PI * w)], hd = [lerp(-6, 11, w), sd * 3.8, 4.2 * Math.sin(Math.PI * w)];
          setLimb(L, 'M' + [sh, el, hd].map(v => P2(F.toS(v))).join('L'));
          if (w > .86) sp = i;
        } else setLimb(L, '');
        order.push([L.g, sd * near]);
      });
      if (sp >= 0) { const e = F.toS([11.5, (sp ? -1 : 1) * 3.8, 0]); drops.forEach((d, j) => { setA(d, 'cx', f2(e[0] + (j - 1) * 2)); setA(d, 'cy', f2(e[1] - 1.5 - (j % 2) * 1.5)); }); setA(splash, 'opacity', 1); } else setA(splash, 'opacity', 0);
      const key = order.map(o_ => o_[1] > 0 ? 1 : 0).join();
      if (key !== M.key) { M.key = key; order.filter(o_ => o_[1] < 0).forEach(o_ => g.appendChild(o_[0])); g.appendChild(head); if (cap) g.appendChild(cap); order.filter(o_ => o_[1] >= 0).forEach(o_ => g.appendChild(o_[0])); g.appendChild(splash); }
      H.at(m);
    }};
    actors.push(M); return M;
  }
  // someone floating in a rubber ring, bobbing on the waves and waving now and then
  function Floater(at_, o) {
    o = o || {};
    const G0 = PQ(at_[0], at_[1]), H = holder(SPV), g = H.w, h = o.h == null ? 1.9 : o.h, RC = o.ring || '#f6a542';
    const rip = mk('path', {fill: 'none', stroke: '#fff', 'stroke-width': .9}, g);
    const ringB = mk('path', {fill: 'none', stroke: INK, 'stroke-width': 4.6, 'stroke-linejoin': 'round'}, g), ringF = mk('path', {fill: 'none', stroke: RC, 'stroke-width': 3.4, 'stroke-linejoin': 'round'}, g);
    const torso = limbPair(g, 6.3), head = mk('circle', {r: 3.75, fill: '#fff', stroke: INK, 'stroke-width': .57}, g);
    const ringN = mk('path', {fill: 'none', stroke: INK, 'stroke-width': 4.6, 'stroke-linejoin': 'round'}, g), ringNF = mk('path', {fill: 'none', stroke: RC, 'stroke-width': 3.4, 'stroke-linejoin': 'round'}, g);
    const stripe = mk('path', {fill: 'none', stroke: '#fff', 'stroke-width': 1.2, 'stroke-dasharray': '2.4 3.2'}, g);
    const arms = [limbPair(g, 2.5), limbPair(g, 2.5)];
    const M = {update(ms) {
      ms += o.off || 0;
      const Ps = S(G0);
      if (!inView(Ps[0], Ps[1], 30)) { H.hide(true); return; }
      H.hide(false);
      const hh = h + .25 * Math.sin(ms / 2600), F = frame([0, 0, 0], hh), bob = .7 * Math.sin(ms / 700), z0 = 1 + bob;
      setA(rip, 'd', ringPath(F, 9.5 + .6 * Math.sin(ms / 500), 0));
      // the ring in two halves, the far one behind the body and the near one in front of it
      const half = (a0, a1) => { let d = ''; for (let i = 0; i <= 12; i++) { const t = a0 + (a1 - a0) * i / 12; d += (i ? 'L' : 'M') + P2(F.toS([Math.cos(t) * 5.6, Math.sin(t) * 5.6, z0])); } return d; };
      const back = half(Math.PI - hh, TAU - hh), front = half(-hh, Math.PI - hh);
      setA(ringB, 'd', back); setA(ringF, 'd', back); setA(ringN, 'd', front); setA(ringNF, 'd', front); setA(stripe, 'd', front);
      setLimb(torso, `M${P2(F.toS([0, 0, z0]))}L${P2(F.toS([0, 0, z0 + 5.2]))}`);
      const hc = F.toS([.3, 0, z0 + 9.6]); setA(head, 'cx', f2(hc[0])); setA(head, 'cy', f2(hc[1]));
      const wv = ms % 9000, waving = wv > 5200 && wv < 8200, sw = Math.sin(ms / 160);
      arms.forEach((L, i) => {
        const sd = i ? -1 : 1, sh = [0, sd * 2.9, z0 + 4.4];
        if (i === 0 && waving) setLimb(L, 'M' + [sh, [.4, 6.4, z0 + 8.6], [.8, 7.4 + 1.5 * sw, z0 + 13.6]].map(v => P2(F.toS(v))).join('L'));
        else setLimb(L, 'M' + [sh, [2.6, sd * 5.8, z0 + 2.6], [4.6, sd * 4.4, z0 + 1.4]].map(v => P2(F.toS(v))).join('L'));
      });
      H.at(G0);
    }};
    actors.push(M); return M;
  }
  // litter left on the sand: it lies there a while, then the tide takes it out to sea
  const SEAWARD = (() => { const a = PQ(0, 0), b = PQ(.854, .521), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; })();
  function sandBit(kind) { const e = sprite(riverL, kind, 4.6); setA(e, 'opacity', 0); return e; }
  function showSand(e, rest, age, life, rot, drift) {
    if (age < 0 || age >= life) { setA(e, 'opacity', 0); return; }
    const out = Math.max(0, (age - (life - 7000)) / 7000), d = (drift || 15) * smooth(out), w = [rest[0] + SEAWARD[0] * d, rest[1] + SEAWARD[1] * d, 0], p = S(w);
    setA(e, 'transform', `translate(${f2(p[0])} ${f2(p[1] - .6 * Math.sin(out * 9))}) rotate(${f2(rot + 160 * out)}) scale(${SPV})`);
    setA(e, 'opacity', f2(Math.min(1, age / 200, (1 - out) / .3)));
  }
  // a beachgoer walking along the sand, dropping what they have finished with as they go; a beach bag on one shoulder
  function BeachWalker(acts, o) {
    o = o || {};
    const R = round(acts, {turn: 1.2});
    const H = holder(SPV), P = Puppet(H.w), bag = sackOn(P, o.bag || '#6eaada'), carry = flyer(0, 4.2);
    const DR = R.acts.map((a, i) => a.k === 'drop' ? i : -1).filter(i => i >= 0), kinds = o.kinds || [0, 2, 3, 5];
    const LIFE = Math.min(R.T - 4000, o.life || 42000), sand = DR.map((_, j) => sandBit(kinds[j % kinds.length]));
    const M = {H, R, lag: 0, hold: 0, off: o.off || 0, at(ms) { return where(R, ms + M.off - M.lag); }, update(ms) {
      const st = M.at(ms), q = st.q, a = q.a, Ps = S(st.p), u = (((ms + M.off - M.lag) % R.T) + R.T) % R.T;
      M.fp = [[st.p[0], st.p[1], 3]];
      DR.forEach((i, j) => { const A = R.acts[i], td = A.t0 + .55 * A.dur, rest = A_(A); showSand(sand[j], rest, (u - td + R.T) % R.T, LIFE, j * 70, o.drift || 14); });
      if (!inView(Ps[0], Ps[1], 40)) { H.hide(true); setA(carry, 'opacity', 0); return; }
      H.hide(false);
      const pose = walkPose(st.dist / SPV, st.k, 5.2);
      pose.arms[1] = {to: [-.8, -2.6, 32.4]};                     // hand on the bag's strap
      let hand = true;
      if (a.k === 'drop') {
        const t = q.ms / a.dur, s_ = t < .35 ? smooth(t / .35) : t < .6 ? 1 : 1 - smooth((t - .6) / .4);
        pose.arms[0] = {to: [lerp(5, 3, s_), lerp(2.2, 6.5, s_), lerp(17, 14, s_)]}; pose.lean = .06 * s_;
        if (t > .42) hand = false;
        if (t > .42 && t < .55) { const fr = P.hands[0] || [0, 0]; flyTo(carry, [Ps[0] + fr[0] * SPV, Ps[1] + fr[1] * SPV], S([A_(a)[0], A_(a)[1], 0]), (t - .42) / .13, 0, 90, SPV); }
      } else if (a.k === 'rest') {
        const t = q.ms / a.dur, dr = Math.sin(Math.PI * Math.min(1, t * 1.6)) * (t < .62 ? 1 : 0);   // a drink, looking out to sea
        pose.arms[0] = {to: [lerp(4, 3.2, dr), 1.6, lerp(17, 32, dr)]}; pose.lean = -.08 * dr;
      }
      draw3(P, [0, 0, 0], st.h, pose); H.at(st.p);
      bag.depth = P.F.dep([-1, -4.5, 22]) + .1; bag.draw(P.F.toS([-1.2, -4.6, 22]), .62, .1);
      // what they are holding: the next thing they will drop
      let nj = DR.findIndex(i => i > q.i || (i === q.i && hand)); if (nj < 0) nj = 0;
      const nk = kinds[nj % kinds.length];
      if (hand) { setKind(carry, nk); const fr = P.hands[0]; flyTo(carry, [Ps[0] + fr[0] * SPV, Ps[1] + fr[1] * SPV], [0, 0], 0, 0, -30, SPV); }
      else if (!(a.k === 'drop' && q.ms / a.dur < .55)) setA(carry, 'opacity', 0);
    }};
    const A_ = a => [a.at[0] + Math.cos(a.h) * 1.5 - Math.sin(a.h) * 4.2, a.at[1] + Math.sin(a.h) * 1.5 + Math.cos(a.h) * 4.2];   // beside them, on the hand's side
    actors.push(M); return M;
  }
  // someone on a towel by an umbrella: eats, then tosses the wrapper or the can on the sand beside them
  function Sitter(at_, faceTo, o) {
    o = o || {};
    const G0 = PQ(at_[0], at_[1]), FT = PQ(faceTo[0], faceTo[1]), hd = Math.atan2(FT[1] - G0[1], FT[0] - G0[0]);
    const H = holder(SPV), P = Puppet(H.w), TP = o.tp || 9000, kinds = o.kinds || [3, 2, 5, 1], NB = 6, LIFE = o.life || 40000;
    const towel = {name: 'towel', g: mk('g', {}, P.g), depth: -1e3};
    const tw = mk('path', {fill: o.towel || '#de4e2b', stroke: INK, 'stroke-width': .5, 'stroke-linejoin': 'round'}, towel.g), ts = mk('path', {fill: 'none', stroke: '#fff', 'stroke-width': 1.3}, towel.g);
    P.extra.push(towel);
    const thrown = flyer(3, 4.2), food = flyer(kinds[0], 4), sand = Array.from({length: NB}, (_, j) => sandBit(kinds[j % kinds.length]));
    const c = Math.cos(hd), sn = Math.sin(hd), toW = v => [G0[0] + (v[0] * c - v[1] * sn) * SPV, G0[1] + (v[0] * sn + v[1] * c) * SPV];
    const spot = j => toW([lerp(2, 14, ((j * 37) % 11) / 10), 10 + ((j * 53) % 7) * .9, 0]);
    const M = {fp: [[G0[0], G0[1], 6]], update(ms) {
      ms += o.off || 0;
      const n = Math.floor(ms / TP), w = ms - n * TP;
      for (let k = 0; k < NB; k++) { const jj = n - k, el = sand[((jj % NB) + NB) % NB]; setKind(el, kinds[((jj % kinds.length) + kinds.length) % kinds.length]); showSand(el, spot(jj), ms - (jj * TP + 6500), LIFE, jj * 50, o.drift || 24); }
      const Ps = S(G0);
      if (!inView(Ps[0], Ps[1], 40)) { H.hide(true); setA(thrown, 'opacity', 0); setA(food, 'opacity', 0); return; }
      H.hide(false);
      const pose = walkPose(0, 0);
      pose.hipY = 2.6; pose.hipX = 0; pose.lean = -.2; pose.feet = [[15.5, 0], [13.8, 0]];
      pose.arms[1] = {to: [-6.5, -4.6, 1.2]};                     // leaning back on one hand
      const eat = w < 5000 ? Math.max(0, Math.sin(Math.PI * ((w % 2500) / 2500) * 1.25)) : 0;
      if (w < 5000) pose.arms[0] = {to: [lerp(7, 1.6, eat), 2.4, lerp(8, 17.2, eat)]};
      else if (w < 6200) { const t = (w - 5000) / 1200; pose.arms[0] = {to: t < .5 ? [lerp(8, -1, smooth(t / .5)), lerp(3, 6, smooth(t / .5)), lerp(6.5, 9, smooth(t / .5))] : [lerp(-1, 6, smooth((t - .5) / .5)), lerp(6, 10, smooth((t - .5) / .5)), lerp(9, 15, smooth((t - .5) / .5))]}; }
      else pose.arms[0] = {to: [8, 3, 6.5]};
      const kind = kinds[n % kinds.length];
      draw3(P, [0, 0, 0], hd, pose);
      const tq = v => P2(P.F.toS(v));
      setA(tw, 'd', `M${tq([-9, -5.5, 0])}L${tq([19, -5.5, 0])}L${tq([19, 5.5, 0])}L${tq([-9, 5.5, 0])}Z`);
      setA(ts, 'd', `M${tq([-5, -5.5, 0])}L${tq([-5, 5.5, 0])}M${tq([15, -5.5, 0])}L${tq([15, 5.5, 0])}`);
      H.at(G0);
      const fr = P.hands[0];
      if (w < 5900) { setKind(food, kind); flyTo(food, [Ps[0] + fr[0] * SPV, Ps[1] + fr[1] * SPV], [0, 0], 0, 0, -20, SPV); } else setA(food, 'opacity', 0);
      if (w >= 5900 && w < 6500) { setKind(thrown, kind); const v = (w - 5900) / 600, rl = P.F.toS([6, 10, 15]); flyTo(thrown, [Ps[0] + rl[0] * SPV, Ps[1] + rl[1] * SPV], S([...spot(n), 0]), v, 6, 300 * v, SPV); }
      else setA(thrown, 'opacity', 0);
    }};
    actors.push(M); return M;
  }
  // a handcart pulled by its shaft: the waste picker's cart (recyclables) or the farmer's (compost)
  const BROWN = '#7a6557';
  function Carter(acts, o) {
    o = o || {};
    const R = round(acts, {turn: 1.9});
    const RC = 33 * SPV, Hm = holder(SPV), Hc = holder(SPV);
    const cart = Model(Hc.w, [
      {type: 'wheel', c: [0, -7.4, 6.8], r: 6.8, rh: 3.45, w: 1.9, fill: '#404041', sw: .57, hubFill: INK, hubStroke: '#a7a9ac'},
      {type: 'box', lo: [-13, -6.3, 3.8], hi: [15.3, 6.3, 21.3], fill: BROWN, sw: 1, topFill: '#5e4c40'},
      {type: 'heap', lo: [-12, -5.4], hi: [14.4, 5.4], u0: 21.3, H: 8, fill: o.load || '#ece5d3', sw: .7, bias: 2.5, items: o.items || [
        {kind: 0, size: 5, X: -.4, Y: .1, th: .3, rot: 20}, {kind: 2, size: 4.6, X: .35, Y: -.3, th: .5, rot: -30}, {kind: 4, size: 5, X: .1, Y: .4, th: .7, rot: 60}, {kind: 7, size: 4.4, X: .6, Y: .2, th: .85, rot: 5}]},
      {type: 'rod', a: [15.3, 0, 19.4], b: [26, 0, 19.4], w: 1.9, fill: BROWN},
      {type: 'rod', a: [26, -3.4, 19.4], b: [26, 3.4, 19.4], w: 1.9, fill: BROWN},
      {type: 'wheel', c: [0, 7.4, 6.8], r: 6.8, rh: 3.45, w: 1.9, fill: '#404041', sw: .57, hubFill: INK, hubStroke: '#a7a9ac'},
    ]);
    const heap = cart.parts.find(p => p.type === 'heap'), P = Puppet(Hm.w), bits = Array.from({length: 4}, (_, i) => flyer(o.bit != null ? o.bit : [0, 2, 4, 7][i], 4.8));
    let lv = 0; const start = []; for (let k = 0; k < 2; k++) R.acts.forEach((a, i) => { start[i] = lv; if (a.k === 'collect') lv = Math.min(1, lv + (a.share || .5)); if (a.k === 'unload') lv = 0; });
    const fill = q => { const a = q.a, s0 = start[q.i]; if (a.k === 'collect') return lerp(s0, Math.min(1, s0 + (a.share || .5)), c01((q.ms - 400) / (a.dur - 800))); if (a.k === 'unload') return s0 * (1 - smooth(c01((q.ms - 300) / (a.dur - 800)))); return s0; };
    const M = {R, cart: true, lag: 0, hold: 0, off: o.off || 0, at(ms) { return where(R, ms + M.off - M.lag); }, update(ms) {
      const st = M.at(ms), q = st.q, a = q.a, m = st.p, Ps = S(m);
      bits.forEach(e => setA(e, 'opacity', 0));
      let w = trail(st, RC); if (!w) w = [m[0] - RC * Math.cos(st.h), m[1] - RC * Math.sin(st.h), m[2]];
      M.fp = [[m[0], m[1], 3], [(m[0] + w[0]) / 2, (m[1] + w[1]) / 2, 8], [w[0], w[1], 10]];   // the cart and its shafts sweep wide on corners: lorries keep further back
      if (!inView(Ps[0], Ps[1], 60)) { Hm.hide(true); Hc.hide(true); return; }
      Hm.hide(false); Hc.hide(false);
      const hc = Math.atan2(m[1] - w[1], m[0] - w[0]), cc = Math.cos(hc), cs = Math.sin(hc);
      heap.k = fill(q);
      cart.update([0, 0, (w[2] || 0) - (m[2] || 0) * 0], hc); const Pc = Hc.at([w[0], w[1], w[2] || 0], 0, [4, 3, hc, 9]);
      const grip = [w[0] + (26 * cc - 2.6 * cs) * SPV, w[1] + (26 * cs + 2.6 * cc) * SPV, (w[2] || 0) + 19.4 * SPV], gl = frame(m, st.h).toLocal(grip);
      const pose = walkPose(st.dist / SPV, st.k);
      pose.arms[0] = {to: [gl[0] / SPV, gl[1] / SPV, gl[2] / SPV]};
      if (a.k === 'collect' || a.k === 'unload') { const r = Math.sin(Math.PI * c01((q.ms % 1900 - 200) / 1300)); pose.arms[1] = {a: (a.k === 'unload' ? 2.2 : 1.6) * r, e: .3 * r}; }
      draw3(P, [0, 0, 0], st.h, pose); Hm.at(m, 0, [1, 1, null, 15]);
      const top = [Pc[0] + cart.scr([0, 0, 24])[0] * SPV, Pc[1] + cart.scr([0, 0, 24])[1] * SPV];
      if (a.k === 'collect' && a.from) { const j = Math.floor(q.ms / 1900), u = (q.ms - j * 1900 - 500) / 800; if (u >= 0 && u <= 1 && j * 1900 + 1300 < a.dur) flyTo(bits[j % 4], SPQ(a.from[0], a.from[1], 3), top, smooth(u), 12, 200 * u, SPV, Math.min(1, u / .15)); }
      if (a.k === 'unload' && a.to) { const T = SPQ(a.to[0], a.to[1], 2); for (let k = 0; k < 4; k++) { const u = (q.ms - 300 - k * 380) / 700; if (u >= 0 && u <= 1) flyTo(bits[k], top, [T[0] + (k - 1.5) * 3, T[1]], u, 10, 200 * u, SPV); } }
    }};
    actors.push(M); return M;
  }
  // a waste picker on a bicycle, panniers of recyclables either side of the back wheel
  function Cyclist(acts, o) {
    o = o || {};
    const R = round(acts, {turn: 1.4});
    const H = holder(SPV); setA(H.w, 'data-a', 'bike'); const FR = '#de4e2b', wh = c => ({type: 'wheel', c, r: 5.6, rh: 1.2, w: .9, fill: '#e6e7e8', sw: .7, hubFill: INK});
    const bike = Model(H.w, [
      wh([-9, 0, 5.6]),
      {type: 'rod', a: [-9, 0, 5.6], b: [-1, 0, 6.4], w: 1.1, fill: FR}, {type: 'rod', a: [-9, 0, 5.6], b: [-3.6, 0, 15], w: 1.1, fill: FR},
      {type: 'rod', a: [-1, 0, 6.4], b: [-3.6, 0, 15], w: 1.2, fill: FR}, {type: 'rod', a: [-3.6, 0, 15], b: [6.4, 0, 15.6], w: 1.2, fill: FR},
      {type: 'rod', a: [-1, 0, 6.4], b: [6.4, 0, 15.6], w: 1.2, fill: FR}, {type: 'rod', a: [6.4, 0, 15.6], b: [9.6, 0, 5.6], w: 1.1, fill: FR},
      {type: 'rod', a: [6.4, 0, 15.6], b: [7, 0, 19], w: 1, fill: '#58595b'}, {type: 'rod', a: [7, -3.4, 19], b: [7, 3.4, 19], w: 1.1, fill: '#58595b'},
      {type: 'rod', a: [-5.6, 0, 16.2], b: [-2.2, 0, 16.2], w: 1.6, fill: INK},
      {type: 'box', lo: [-13.6, -2.4, 12.2], hi: [-5.4, 2.4, 13], fill: '#58595b', sw: .5},
      {type: 'rod', a: [-12.8, 2.2, 12.4], b: [-9, .8, 5.6], w: .7, fill: '#58595b'}, {type: 'rod', a: [-12.8, -2.2, 12.4], b: [-9, -.8, 5.6], w: .7, fill: '#58595b'},
      // a pannier hung either side of the back wheel, the waste she has picked showing at the top
      ...[1, -1].map(sd => ({type: 'box', lo: [-14.4, sd > 0 ? 2.6 : -6, 4.2], hi: [-6.2, sd > 0 ? 6 : -2.6, 13.4], fill: '#c49a6c', sw: .55,
        decals: [{face: sd > 0 ? '+s' : '-s', fill: '#a97c50', pts: [[-14.4, sd * 6, 13.4], [-6.2, sd * 6, 13.4], [-6.2, sd * 6, 10.2], [-14.4, sd * 6, 10.2]]},
          {face: sd > 0 ? '+s' : '-s', fill: '#58595b', w: .35, pts: [[-10.9, sd * 6, 10.2], [-9.7, sd * 6, 10.2], [-9.7, sd * 6, 7.2], [-10.9, sd * 6, 7.2]]}]})),
      ...[1, -1].map(sd => ({type: 'heap', lo: [-14, sd > 0 ? 2.9 : -5.7], hi: [-6.6, sd > 0 ? 5.7 : -2.9], u0: 13.4, H: 6.5, fill: '#ece5d3', sw: .6, bias: .6,
        items: [{kind: sd > 0 ? 0 : 7, size: 4.2, X: -.3, Y: 0, th: .35, rot: 15 * sd}, {kind: sd > 0 ? 2 : 4, size: 3.8, X: .4, Y: .2, th: .6, rot: -20 * sd}]})),
      wh([9.6, 0, 5.6]),
    ]);
    const heaps = bike.parts.filter(p => p.type === 'heap'), P = Puppet(H.w), bits = Array.from({length: 4}, (_, i) => flyer([0, 2, 4, 7][i], 4.8));
    let lv = 0; const start = []; for (let k = 0; k < 2; k++) R.acts.forEach((a, i) => { start[i] = lv; if (a.k === 'collect') lv = 1; if (a.k === 'unload') lv = 0; });
    const M = {R, isV: true, bike: true, lag: 0, hold: 0, off: o.off || 0, at(ms) { return where(R, ms + M.off - M.lag); }, update(ms) {
      const st = M.at(ms), q = st.q, a = q.a, Ps = S(st.p);
      M.fp = [[st.p[0], st.p[1], 6, st.h, 8]];
      bits.forEach(e => setA(e, 'opacity', 0));
      if (!inView(Ps[0], Ps[1], 50)) { H.hide(true); return; }
      H.hide(false);
      const hk = Math.max(.25, a.k === 'collect' ? lerp(start[q.i], 1, c01(q.ms / (a.dur - 600))) : a.k === 'unload' ? (1 - smooth(c01((q.ms - 300) / (a.dur - 900)))) * start[q.i] : start[q.i]);
      heaps.forEach(h_ => { h_.k = hk; });
      bike.update([0, 0, 0], st.h);
      const ph = st.dist / SPV / 9, riding = !!a.path && st.k > 0;
      const pose = {hipY: 17.2, hipX: -3.4, lean: .42, feet: [0, 1].map(k => { const t = ph + k * Math.PI; return [-1 + 3.3 * Math.cos(t), -(6.4 + 3.3 * Math.sin(t))]; }), arms: [{to: [7 - .4, 3, 19.2]}, {to: [7 - .4, -3, 19.2]}]};
      if (!riding) { pose.feet = [[-1, -3.6], [1.6, 0]]; pose.lean = .3; }
      if (a.k === 'collect' || a.k === 'unload') { const r = Math.sin(Math.PI * c01((q.ms % 1600) / 1300)); pose.arms[1] = {a: 1.4 * r, e: .3 * r}; }
      draw3(P, [0, 0, 0], st.h, pose);
      // the rider sits in front of the bike's far parts and behind its near parts: keep him between them
      if (P.g.parentNode !== H.w || P.g.nextSibling !== null) H.w.appendChild(P.g);
      H.at(st.p, 0, [5, 1.2, st.h, 15]);
      const rack = [Ps[0] + bike.scr([-10, 0, 20])[0] * SPV, Ps[1] + bike.scr([-10, 0, 20])[1] * SPV];
      if (a.k === 'collect' && a.from) { const j = Math.floor(q.ms / 1600), u = (q.ms - j * 1600 - 300) / 800; if (u >= 0 && u <= 1 && j * 1600 + 1100 < a.dur) flyTo(bits[j % 4], SPQ(a.from[0], a.from[1], 3), rack, smooth(u), 10, 200 * u, SPV, Math.min(1, u / .15)); }
      if (a.k === 'unload' && a.to) { const T = SPQ(a.to[0], a.to[1], 2); for (let k = 0; k < 4; k++) { const u = (q.ms - 300 - k * 380) / 700; if (u >= 0 && u <= 1) flyTo(bits[k], rack, [T[0] + (k - 1.5) * 3, T[1]], u, 10, 200 * u, SPV); } }
    }};
    actors.push(M); return M;
  }
  // the street sweeper: rakes in short strokes, shuffling slowly along
  function Sweeper(at_, hd) {
    const H = holder(SPV), P = Puppet(H.w), G0 = PQ(at_[0], at_[1]);
    const pole = {name: 'pole', g: mk('g', {}, P.g), depth: 0};
    const lines = [0, 1].map(k => mk('path', {fill: 'none', stroke: k ? '#fff' : INK, 'stroke-width': k ? 1.1 : 2.24, 'stroke-linecap': 'round'}, pole.g));
    const head = mk('path', {fill: '#c49a6c', stroke: INK, 'stroke-width': .6, 'stroke-linejoin': 'round'}, pole.g); P.extra.push(pole);
    const HS = hd, SD = -1.4;
    const M = {update(ms) {
      const drift = -6 * Math.sin(2 * Math.PI * ms / 9000), m = [G0[0] + drift * Math.cos(HS) * SPV, G0[1] + drift * Math.sin(HS) * SPV, 0], Ps = S(m);
      M.fp = [[m[0], m[1], 4]];
      if (!inView(Ps[0], Ps[1], 40)) { H.hide(true); return; }
      H.hide(false);
      const th = 2 * Math.PI * ms / 1250, s = Math.sin(th);
      const T = [10.6 + 1.4 * s, SD, 37.6 - .4 * Math.cos(th)];
      let B = [16 + 4.2 * s, SD, 8.4 - .5 * Math.max(0, Math.cos(th))];
      const v = [B[0] - T[0], B[2] - T[2]], vl = Math.hypot(v[0], v[1]); B = [T[0] + v[0] / vl * 29.4, SD, T[2] + v[1] / vl * 29.4];
      const pose = walkPose(drift, 1, 2.6); pose.lean = .1 + .05 * s; pose.hipY = 18.1;
      const on = u => [lerp(T[0], B[0], u), SD, lerp(T[2], B[2], u)];
      pose.arms[0] = {to: on(.27)}; pose.arms[1] = {to: on(.5)};
      pole.depth = frame([0, 0, 0], HS).dep(on(.5)) + .5;
      draw3(P, [0, 0, 0], HS, pose);
      const Ts = P.F.toS(T), Bs = P.F.toS(B), d = 'M' + P2(Ts) + 'L' + P2(Bs);
      lines.forEach(p => setA(p, 'd', d));
      const cs = Math.cos(HS + Math.PI / 2), sn = Math.sin(HS + Math.PI / 2), hb = (k, z) => P2([Bs[0] + 4 * k * cs, Bs[1] + K * 4 * k * sn - z]);
      setA(head, 'd', `M${hb(-1, 0)}L${hb(1, 0)}L${hb(1, 1.6)}L${hb(-1, 1.6)}Z`);
      H.at(m);
    }};
    actors.push(M); return M;
  }
  // a sweeper who works along a path: brushes as he shuffles along, stops to sweep up where the litter lies, then works back
  // (Ed, 18 Dec 2026: the park sweeper should move about, not stand behind a tree)
  function SweeperOn(nodes, o) {
    o = o || {};
    const legs = [], stops = o.stops || [];
    let k0 = 0;
    stops.concat([nodes.length - 1]).forEach((k, j) => { legs.push(walk(nodes.slice(k0, k + 1), {v: 5, ln: 0, tag: j ? undefined : 'out'})); legs.push({k: 'sweep', dur: o.sweep || 4200}); k0 = k; });
    const back = nodes.slice().reverse(), rs = stops.map(k => nodes.length - 1 - k).reverse(); k0 = 0;
    rs.concat([nodes.length - 1]).forEach(k => { legs.push(walk(back.slice(k0, k + 1), {v: 5, ln: 0})); legs.push({k: 'sweep', dur: o.sweep || 4200}); k0 = k; });
    const R = round(legs, {turn: 1.6});
    const H = holder(SPV), P = Puppet(H.w);
    if (o.vest) setA(P.parts.torso.p[1], 'stroke', VEST);
    const pole = {name: 'pole', g: mk('g', {}, P.g), depth: 0};
    const lines = [0, 1].map(k => mk('path', {fill: 'none', stroke: k ? '#fff' : INK, 'stroke-width': k ? 1.1 : 2.24, 'stroke-linecap': 'round'}, pole.g));
    const head = mk('path', {fill: '#c49a6c', stroke: INK, 'stroke-width': .6, 'stroke-linejoin': 'round'}, pole.g); P.extra.push(pole);
    const SD = -1.4;
    const M = {H, R, lag: 0, hold: 0, off: o.off || 0, at(ms) { return where(R, ms + M.off - M.lag); }, update(ms) {
      const st = M.at(ms), Ps = S(st.p);
      M.fp = [[st.p[0], st.p[1], 3]];
      if (!inView(Ps[0], Ps[1], 40)) { H.hide(true); return; }
      H.hide(false);
      const th = 2 * Math.PI * ms / (st.k > .1 ? 1500 : 1150), s_ = Math.sin(th);
      const T = [10.6 + 1.4 * s_, SD, 37.6 - .4 * Math.cos(th)];
      let B = [16 + 4.2 * s_, SD, 8.4 - .5 * Math.max(0, Math.cos(th))];
      const v = [B[0] - T[0], B[2] - T[2]], vl = Math.hypot(v[0], v[1]); B = [T[0] + v[0] / vl * 29.4, SD, T[2] + v[1] / vl * 29.4];
      const pose = walkPose(st.dist / SPV, Math.max(st.k, .25), 2.6); pose.lean = .1 + .05 * s_; pose.hipY = 18.1;
      const on = u => [lerp(T[0], B[0], u), SD, lerp(T[2], B[2], u)];
      pose.arms[0] = {to: on(.27)}; pose.arms[1] = {to: on(.5)};
      pole.depth = frame([0, 0, 0], st.h).dep(on(.5)) + .5;
      draw3(P, [0, 0, 0], st.h, pose);
      const Ts = P.F.toS(T), Bs = P.F.toS(B), d = 'M' + P2(Ts) + 'L' + P2(Bs);
      lines.forEach(p => setA(p, 'd', d));
      const cs = Math.cos(st.h + Math.PI / 2), sn = Math.sin(st.h + Math.PI / 2), hb = (k, z) => P2([Bs[0] + 4 * k * cs, Bs[1] + K * 4 * k * sn - z]);
      setA(head, 'd', `M${hb(-1, 0)}L${hb(1, 0)}L${hb(1, 1.6)}L${hb(-1, 1.6)}Z`);
      H.at(st.p);
    }};
    actors.push(M); return M;
  }
  // someone dropping litter: flicks a piece into the drain by their feet every few seconds; it runs off down the drain
  function Litterer(at_, hd, drainPath, o) {
    const H = holder(SPV), P = Puppet(H.w), G0 = PQ(at_[0], at_[1]), TP = 4200, FLOW = 9000, NFL = 4;
    const thrown = flyer(0, 6), runs = Array.from({length: NFL}, () => sprite(riverL, 0, 5.5));
    const DL = line(route(drainPath, {}));
    const M = {fp: [[G0[0], G0[1], 3]], update(ms) {
      const Ps = S(G0), vis = inView(Ps[0], Ps[1], 60);
      H.hide(!vis);
      const pose = walkPose(0, 0); pose.hipY = 18.3 + .25 * Math.sin(2 * Math.PI * ms / 2600); pose.arms[1] = {a: -.1, e: .2};
      const j = Math.floor(ms / TP), u = ms - j * TP, kind = [0, 2, 3, 5, 1, 7, 4][j % 7];
      pose.arms[0] = {a: u < 400 ? lerp(.5, -1.1, smooth(u / 400)) : u < 650 ? lerp(-1.1, 1.7, smooth((u - 400) / 250)) : u < 1100 ? lerp(1.7, .5, smooth((u - 650) / 450)) : .5, e: u < 400 ? .6 : .2};
      if (vis) { draw3(P, [0, 0, 0], hd, pose); H.at(G0); }
      const L0 = S(along(DL, 0));
      if (vis && u >= 560 && u < 1160) { setKind(thrown, kind); const v = (u - 560) / 600, h0 = P.F.toS([6, 0, 30]); flyTo(thrown, [Ps[0] + h0[0] * SPV, Ps[1] + h0[1] * SPV], L0, v, 8, 540 * v, 1); }
      else setA(thrown, 'opacity', 0);
      for (let i = 0; i < NFL; i++) {
        const J = Math.floor(ms / TP), jj = J - ((J - i) % NFL + NFL) % NFL, ft = ms - (jj * TP + 1160), el = runs[i];
        if (!vis || ft < 0 || ft > FLOW) { setA(el, 'opacity', 0); continue; }
        setKind(el, [0, 2, 3, 5, 1, 7, 4][((jj % 7) + 7) % 7]);
        const p = S(along(DL, ft / FLOW * DL.len)); setA(el, 'transform', `translate(${f2(p[0])} ${f2(p[1])}) rotate(${f2(30 * Math.sin(ft / 700 + jj))})`); setA(el, 'opacity', f2(Math.min(1, (FLOW - ft) / 800)));
      }
    }};
    actors.push(M); return M;
  }

  // =====================================================================================================================
  // ---------- the cast. Routes are plateau points (p along the main road, q towards the viewer); vehicles keep left.
  const W = p => p;                                    // stops face world points already
  const hdTo = (a, b) => { const A = PQ(a[0], a[1]), B = PQ(b[0], b[1]); return Math.atan2(B[1] - A[1], B[0] - A[0]); };
  const BJ = [882.5, 466.5], BN = [962, 336], FBW1 = N.FB1.W, FBE1 = N.FB1.E, FBW2 = N.FB2.W, FBE2 = N.FB2.E, Q4 = Math.PI / 2;

  // dust cart 1: houses off the main road and the town street, to the landfill at the bottom left. It goes in by the site
  // entrance, stops on the weighbridge to be weighed, then takes the site road behind the landfill round to the tipping area
  Lorry('rcv', [
    {k: 'load', dur: 4200, from: [[244, 490], [262, 492]], share: .45},
    drive([[250, 466.5], [-48, 466.5], [-48, 516]]),
    {k: 'weigh', dur: 3000},
    drive([[-48, 516], [-48, 548], [-42, 568], [-32, 584], [-22, 597], [138, 597], [138, 704]], {fout: true}),
    backUp(revArc(138, 704, Q4, 0, 20)),
    {k: 'tip', dur: 5200, to: [74, 684, -9]},
    drive([[118, 684], [138, 684], [138, 339], [220, 339]], {fin: true}),
    {k: 'load', dur: 4200, from: [[214, 357], [232, 357]], share: .45},
    drive([[220, 339], [309, 339], [309, 466.5], [250, 466.5]]),
  ], {off: 0});

  // dust cart 2: the skip on the lane, over the bridge and round by the beach, backing up to the incinerator's bunker door
  Lorry('rcv', [
    {k: 'load', dur: 4600, from: [[220, 618], [224, 616]], share: .6},
    drive([[226, 597], [138, 597], [138, 466.5], BJ, BN, [936, 326], [842, 326], [842, 264], [906, 264]], {fout: true}),
    backUp(revArc(906, 264, 0, Q4, 18)),
    {k: 'tip', dur: 5200, to: [888, 232, 5]},
    drive([[888, 246], [888, 268], [842, 268], [842, 326], [936, 326], BN, BJ, [309, 466.5], [309, 597], [226, 597]], {fin: true}),
  ], {off: 21000});

  // the green recycling lorry: offices and the market, backing up to the recycling plant's door over the bridge
  Lorry('recy', [
    {k: 'load', dur: 4200, from: [[204, 150], [218, 151]], share: .45},
    drive([[210, 165], [309, 165], [309, 339], [463.5, 339], [463.5, 412]]),
    {k: 'load', dur: 4200, from: [[446, 416], [449, 423]], share: .45},
    drive([[463.5, 412], [463.5, 466.5], [726, 466.5]]),
    Object.assign(drive([[726, 466.5], [746, 472.5], [776, 472.5]]), {clear: 80}),   // swings out across the road: waits for a clear road first
    backUp(revArc(776, 468, 0, Q4, 12)),
    {k: 'tip', dur: 5200, to: [764, 441, 3]},
    drive([[764, 456], [764, 466.5], [600, 466.5], [138, 466.5], [138, 165], [210, 165]], {fin: true}),
  ], {off: 9000});

  // the mustard flatbed: settlement and houses, to the open dump
  Lorry('flat', [
    {k: 'load', dur: 5200, from: [[396, 612], [410, 617], [420, 611]], share: .55},
    drive([[400, 597], [463.5, 597], [463.5, 165], [772, 165]], {fout: true}),
    backUp(revArc(772, 165, 0, Q4, 15)),
    {k: 'tip', dur: 5600, to: [757, 128, 4]},
    drive([[757, 150], [757, 165], [309, 165], [309, 560]], {fin: true}),
    {k: 'load', dur: 4600, from: [[296, 560], [299, 549]], share: .45},
    drive([[309, 560], [309, 597], [400, 597]]),
  ], {off: 4000});

  // the small green tipper: market food waste to the digester at the composting site
  Lorry('tipper', [
    {k: 'load', dur: 4800, from: [[420, 362], [436, 366], [404, 360]], share: .7},
    drive([[430, 339], [463.5, 339], [463.5, 59]], {fout: true}),
    // back round into the yard along its back edge, between the crates and the digester, so nothing tall stands in front of it
    backUp([0, 1, 2, 3, 4, 5, 6].map(k => { const t = k / 6 * Math.PI / 2; return [463.5 - 8 * (1 - Math.cos(t)), 59 + 8 * Math.sin(t)]; }).concat([[424, 67]])),
    {k: 'tip', dur: 5200, to: [405, 70, 3]},
    drive([[426, 67], [463.5, 67], [463.5, 339], [430, 339]], {fin: true}),
  ], {off: 30000});

  // a waste picker with a handcart: bottles and cans from the settlement, over the lower footbridge to the recycling yard
  const VERGE = [[799, 585], [863.5, 479.5]];   // the beach road's land-side verge, to the corner with the main road
  const CART = [[546, 602], [560, 604], [580, 628], [600, 650], [626, 662], [652, 671], FBW1, FBE1, [718, 624], [740, 615], [762, 613], [782, 613], [801, 602], ...VERGE, [822, 479.5], [822, 422]];   // far enough into the yard that the cart is off the road
  Carter([
    {k: 'collect', dur: 5700, from: [540, 614], share: 1},
    walk(CART, {tag: 'out', v: 15, ln: 0}),
    {k: 'unload', dur: 3600, to: [818, 413]},
    walk(CART.slice().reverse(), {v: 16, ln: 0}),
    {k: 'rest', dur: 2500},
  ], {off: 0});

  // a farmer fills a sack at the windrows and carries the compost across the track to the field
  Picker(null, [390, 92], [[392, 112], [402, 124], [412, 136]], null, [418, 142], {off: 12000, pick: 5200, sack: '#a98b6c', bits: [8, 8, 8, 8, 8]});

  // a waste picker on a bicycle: from the open dump along the farm track and over the bridge to the recycling yard
  const BIKE = [[724, 152], [720, 165], [463.5, 165], [463.5, 466.5], [830, 466.5], [830, 445]];
  Cyclist([
    {k: 'collect', dur: 4800, from: [728, 140]},
    walk(BIKE, {v: 26, tag: 'out', ln: 'bike', r: 9, fin: true, fout: true}),
    {k: 'unload', dur: 3400, to: [826, 428]},
    walk(BIKE.slice().reverse(), {v: 26, ln: 'bike', r: 9, fin: true, fout: true}),
  ], {off: 6000});

  // a waste picker on foot: picks over the small dump at the river mouth, carries the sack over the lower footbridge
  const FOOT = [[655, 719], [650, 716], [632, 692], [622, 676], [636, 666], [652, 671], FBW1, FBE1, [718, 624], [740, 615], [762, 613], [782, 613], [801, 602], ...VERGE, [812, 479.5], [812, 452]];
  Picker(null, [672, 730], FOOT, null, [814, 428], {off: 3000, pick: 7000, ln: 0});

  // residents and a hotel worker taking bags to the small dumps
  Dumper([604, 648], [648, 716], [664, 728], {via: [[632, 692]], door: PQ(598, 642), off: 0, rest: 7000});
  Dumper([566, 515], [590, 512], [600, 506], {door: PQ(560, 522), off: 5000, rest: 6000});
  Dumper([882, 386], [873, 378], [866, 372], {door: PQ(888, 392), off: 9000, rest: 8000});
  Litterer([536, 622], hdTo([536, 622], [536, 605.6]), [[536, 605.6], [548, 605.6], [566, 611], [584, 617], [597, 620]]);
  Sweeper([270, 349], hdTo([0, 0], [1, 0]));

  // cows grazing on the rubbish round the foot of the open dump's mound, out where they can be seen (Ed, 18 Dec: they were lost
  // among the heaps), wandering from bite to bite; clear of the flatbed's tipping place, the pickers' paths and the bike's track along the front.
  // One more at the dump behind the hotels.
  Cow([[684, 149], [700, 151], [714, 148], [698, 146]], {body: '#f4f1ea', patch: '#3b3a3c', off: 0, v: 4.6, graze: [3200, 2400, 3800, 2800]});
  Cow([[772, 140], [786, 133], [795, 121], [783, 127]], {body: '#a97c50', face: '#8a6240', off: 7000, v: 4.4, graze: [2800, 3600, 2600, 3400], eats: 6});
  Cow([[650, 149], [662, 152], [674, 151], [660, 147]], {body: '#b8673a', face: '#f4f1ea', ear: '#b8673a', tuft: '#f4f1ea', off: 4000, v: 4.2, graze: [3600, 2600, 3000, 2400], eats: 2});   // a red cow with a white face
  Cow([[854, 378], [864, 384], [850, 368]], {body: '#e6e1d3', zebu: true, off: 3000, graze: [8000, 12000, 7000], eats: 3});
  // two more (Ed, 18 Dec 2026): a black and white cow that walks down from the meadow to pick over the dump's far edge and back,
  // and a brown one that climbs the side of the mound to eat what has been tipped up there
  Cow([[822, 64], [814, 80], [806, 94], [796, 106], [806, 94], [814, 80]], {body: '#f4f1ea', patch: '#3b3a3c', off: 9000, v: 4.4, graze: [9000, 1500, 1500, 8000, 1500, 1500], eats: 0});
  Cow([[652, 106], [666, 104], [678, 102], [688, 100], [678, 102], [666, 104]], {body: '#8a5a3a', face: '#8a5a3a', off: 2000, v: 3.6, graze: [6000, 1000, 1000, 9000, 1000, 1000], eats: 4, climb: 1});
  // the sea and the beach: two swimmers doing lengths, someone in a rubber ring, and beachgoers who leave their litter
  // on the sand for the tide to take
  { const BA = (t, d) => [lerp(962, 806, t) + .854 * d, lerp(336, 592, t) + .521 * d], SEA = (t, d) => PQ(...BA(t, d));
    Swimmer(BA(.2, 78), BA(.44, 78), {off: 0, cap: '#de4e2b'});
    Swimmer(BA(.58, 80), BA(.86, 76), {off: 9000});
    Floater(BA(.5, 90), {off: 2000});
    BeachWalker([
      walk([BA(.18, 47), BA(.2, 44), BA(.3, 44)], {v: 13, ln: 0}), {k: 'drop', dur: 1600},
      walk([BA(.3, 44), BA(.46, 44)], {v: 13, ln: 0}), {k: 'drop', dur: 1600},
      walk([BA(.46, 44), BA(.62, 44)], {v: 13, ln: 0}), {k: 'drop', dur: 1600},
      walk([BA(.62, 44), BA(.78, 44)], {v: 13, ln: 0}), {k: 'rest', dur: 6500, faceTo: SEA(.78, 80)}, {k: 'drop', dur: 1600},
      walk([BA(.78, 44), BA(.78, 47), BA(.18, 47)], {v: 14, ln: 0}), {k: 'rest', dur: 5000, faceTo: SEA(.18, 80)},
    ], {off: 0, bag: '#f6a542', kinds: [0, 2, 3, 5, 4]});
    Sitter(BA(.93, 34), BA(.93, 80), {off: 1500, towel: '#6eaada', kinds: [3, 2, 1, 5]}); }

  // the waste characterisation study by the landfill: three sorters at the sample heap, a recorder at the scale
  { const HP = [190, 745], B = [167, 733], O = [173, 751], Mt = [164, 745], G = [207, 734], Y = [208, 752];
    Sorter([178, 737], HP, [[0, B], [8, O], [2, Mt], [6, B], [8, O], [5, B], [2, Mt]], {off: 0});
    Sorter([202, 744], HP, [[4, G], [7, Y], [4, G], [7, Y], [1, Y]], {off: 1300, tc: 2800});
    Recorder([236, 746], [224, 744.5], {off: 2000}); }

  // ---------- round 7: the land round the old town
  // dust cart 3: the supermarket's bins, round the block, then backing in to tip at the transfer station
  Lorry('rcv', [
    {k: 'load', dur: 4200, from: [[-58, 404], [-58, 410]], share: .5},
    drive([[-70, 406], [-70, 466.5], [138, 466.5], [138, 339], [-70, 339], [-70, 228]], {fout: true}),
    backUp(revArc(-70, 228, -Q4, 0, 18)),
    {k: 'tip', dur: 5200, to: [-110, 236, 0]},
    drive([[-88, 246], [-70, 246], [-70, 406]], {fin: true}),
  ], {off: 14000});
  // a waste picker brings a handcart of bottles along the front street to the junk shop
  { const JS = [[506, 815], [206, 815], [196, 824], [193, 836]];
    Carter([
      {k: 'collect', dur: 5200, from: [500, 802], share: 1},
      walk(JS, {tag: 'out', v: 15, ln: 0}),
      {k: 'unload', dur: 3600, to: [182, 836]},
      walk(JS.slice().reverse(), {v: 16, ln: 0}),
      {k: 'rest', dur: 2500},
    ], {off: 5000}); }
  // the village with no collection: residents carry their bags to the pit and to the heap
  Dumper([368, -32], [404, -27], [412, -24], {door: PQ(362, -40), off: 2000, rest: 6000});
  Dumper([484, -44], [496, -49], [500, -52], {door: PQ(486, -34), off: 8000, rest: 9000});
  // the park after the festival: a sweeper works along the path, sweeping up as he goes
  SweeperOn([[-36, 116], [-50, 109], [-62.5, 96.8], [-70, 80], [-72.9, 61.8], [-71.5, 45]], {stops: [1, 3], vest: 1, off: 3000});
  // the beach clean: volunteers fill sacks along the tide line and carry them up to the pile
  Picker(null, [1110, 256], [[1102, 248], [1094, 254], [1090, 258]], null, [1088, 260], {off: 1000, pick: 6000, ln: 0, sack: '#f4f1ea'});
  Picker(null, [1040, 340], [[1034, 332], [1044, 316], [1054, 300]], null, [1057, 296], {off: 4000, pick: 7000, ln: 0, sack: '#f4f1ea'});
  Picker(null, [730, 800], [[706, 784], [698, 796], [690, 806]], null, [686, 810], {off: 2500, pick: 6500, ln: 0, sack: '#6fae9a'});   // a fisher clearing what the tide brought in
  // the open dump (Ed, 18 Dec 2026): waste pickers climb the mound, fill the sacks on their backs and carry them down to
  // their store at its left foot, where each tips out on the heap for its material (bottles, cans, card and film)
  Picker(null, [704, 100], [[700, 106], [684, 116], [668, 126], [652, 136], [634, 140], [622, 139]], null, [620, 132], {off: 0, pick: 7000, ln: 0, sack: '#f4f1ea', bits: [0, 4, 0, 6, 0]});
  Picker(null, [730, 98], [[726, 104], [712, 118], [694, 130], [672, 140], [650, 142], [634, 139]], null, [632, 132], {off: 5200, pick: 8000, ln: 0, sack: '#f4f1ea', bits: [2, 2, 7, 2, 2]});
  Picker(null, [756, 98], [[752, 104], [748, 118], [730, 132], [704, 142], [672, 146], [652, 140], [640, 130]], null, [638, 121], {off: 9800, pick: 7500, ln: 0, sack: '#e6e1d3', bits: [3, 1, 6, 1, 3]});
  Picker(null, [712, 118], [[708, 124], [692, 134], [668, 144], [646, 144], [626, 140]], null, [620, 132], {off: 14000, pick: 6000, ln: 0, sack: '#f4f1ea', bits: [5, 0, 0, 4, 0]});
  // and two more clearing the park after the festival: they pick up the litter into bin bags and empty them into the bins
  Picker(null, [-28, 82], [[-36, 78], [-46, 75], [-56, 73]], null, [-62, 70], {off: 1500, pick: 7000, ln: 0, sack: '#3b3a3c', vest: 1, bits: [0, 2, 5, 1, 3]});
  Picker(null, [-48, 98], [[-42, 102], [-33, 107], [-25, 112]], null, [-20, 116], {off: 6500, pick: 6000, ln: 0, sack: '#3b3a3c', vest: 1, bits: [3, 0, 2, 5, 0]});

  ['dust cart to landfill', 'dust cart to incinerator', 'recycling lorry', 'flatbed', 'tipper', 'handcart picker', 'farmer', 'cyclist', 'picker on foot', 'resident (settlement)', 'resident (houses)', 'hotel worker', 'litterer', 'sweeper', 'cow (open dump)', 'cow (open dump, brown)', 'cow (open dump, red)', 'cow (hotel dump)', 'cow (meadow to dump)', 'cow (on the mound)', 'swimmer 1', 'swimmer 2', 'floater', 'beach walker', 'sitter', 'sorter 1', 'sorter 2', 'recorder', 'dust cart to transfer station', 'handcart picker (junk shop)', 'resident (village)', 'resident (village, heap)', 'sweeper (park)', 'volunteer 1', 'volunteer 2', 'fisher (tide line)', 'dump picker 1', 'dump picker 2', 'dump picker 3', 'dump picker 4', 'park cleaner 1', 'park cleaner 2'].forEach((n, i) => { if (actors[i]) actors[i].name = n; });

  // ---------- smoke: puffs rising from every fire and drifting left with the wind
  const FIRES = (Wd.spots.fires || []).map(([p, q, s, z], j) => ({at: SPQ(p, q, 2 + (z || 0)), s, el: Array.from({length: 7}, () => mk('circle', {r: 1, fill: '#8a8c8f', stroke: '#58595b', 'stroke-width': .5, opacity: 0}, smokeL)), ph: j * 610}));
  // bits blowing off the dumps, the fishing beach and the lay-by, hopping left: debris shown on the move, not with arrows. None from the
  // sanitary landfill: its face is covered each day and fenced (Ed, 18 Dec 2026)
  const BLOW = [[758, 106, 3], [724, 102, 2], [664, 730, 2], [600, 506, 1], [866, 372, 1], [716, 818, 2], [1068, 290, 2], [800, 140, 2], [1064, 60, 1]].map(([p, q, n], j) =>
    ({a: SPQ(p, q, 3 + zAt(p, q)), el: Array.from({length: n}, (_, i) => sprite(fxL, [6, 1, 3, 5, 2][(i + j) % 5], 5)), ph: j * 830}));
  // litter washing down the river and out to sea
  const iTop = nearI(RIV, 830, 132), RL = line(RIV.slice(iTop).map(v => PQ(v[0], v[1], 0)).concat([PQ(905, 760, 0), PQ(940, 790, 0)]));
  const FLOAT = Array.from({length: 11}, (_, i) => ({el: sprite(riverL, [0, 2, 3, 5, 1, 7, 4, 6][i % 8], 5.5), ph: i / 11, sd: sx(i, 3) * 2 - 1}));
  const RIVT = 70000;
  function emit(ms) {
    FIRES.forEach(F => {
      const vis = inView(F.at[0], F.at[1] - 40, 60);
      F.el.forEach((c, i) => {
        if (!vis) { if (c.vis !== 0) { setA(c, 'opacity', 0); c.vis = 0; } return; }
        const u = ((ms + F.ph + i * 600) % 4200) / 4200, s = .6 + F.s;
        setA(c, 'cx', f2(F.at[0] - 26 * s * u * u + 2 * Math.sin(u * 9 + i))); setA(c, 'cy', f2(F.at[1] - 6 - 58 * s * u));
        setA(c, 'r', f2((2.2 + 9 * u) * s)); setA(c, 'opacity', f2(.62 * Math.min(1, u / .12) * (1 - u))); c.vis = 1;
      });
    });
    BLOW.forEach(B => {
      const vis = inView(B.a[0], B.a[1], 50);
      B.el.forEach((e, i) => {
        if (!vis) { setA(e, 'opacity', 0); return; }
        const u = ((ms + B.ph + i * 1700) % 3600) / 3600;
        setA(e, 'transform', `translate(${f2(B.a[0] - 34 * u)} ${f2(B.a[1] - 2 * u - 9 * Math.abs(Math.sin(Math.PI * 2.5 * u)))}) rotate(${f2(-400 * u)})`);
        setA(e, 'opacity', f2(Math.min(1, u / .1, (1 - u) / .3)));
      });
    });
    FLOAT.forEach(F => {
      const u = (ms / RIVT + F.ph) % 1, d = u * RL.len, p = along(RL, d), j = Math.min(RIV.length - 1, iTop + Math.round(u * (RIV.length - iTop))), w = Math.min(RIV[j][2], 30) * .45;
      const h = headingAt(RL, d, 6), x = p[0] - Math.sin(h) * w * F.sd, y = p[1] + Math.cos(h) * w * F.sd, s = S([x, y, 0]);
      if (!inView(s[0], s[1], 20)) { setA(F.el, 'opacity', 0); return; }
      setA(F.el, 'transform', `translate(${f2(s[0])} ${f2(s[1])}) rotate(${f2(25 * Math.sin(ms / 900 + F.ph * 20))})`);
      setA(F.el, 'opacity', f2(Math.min(1, u / .03, (1 - u) / .08)));
    });
  }

  // ---------- the clock: runs while the figure is on screen and the page is visible; one still frame for reduced motion
  let raf = 0, last = 0, clock = opt.t0 || 0, onScreen = true;
  // lorries wait for anyone in front of them (people crossing, a handcart, the lorry ahead), easing to a stop and away again
  const toPQ = w => { const s_ = (w[0] - 30) / C, d = (w[1] - 901) / C; return [(s_ - d) / 2, (s_ + d) / 2]; };
  // is (x, y) in the strip ahead of a lorry (behind it when it backs up)?
  function inLane(st, x, y, lo, hi, w) {
    const c = Math.cos(st.h), sn = Math.sin(st.h), dir = st.q.a.rev ? -1 : 1, dx = x - st.p[0], dy = y - st.p[1], al = (dx * c + dy * sn) * dir;
    return al > lo && al < hi && Math.abs(-dx * sn + dy * c) < w;
  }
  // a lorry's body as points along its length
  const body = f => { const c = Math.cos(f[3]), sn = Math.sin(f[3]), L = f[4] || 18; return [-1, -.67, -.33, 0, .33, .67, 1].map(u => [f[0] + c * u * L, f[1] + sn * u * L, u ? 32 : 46]); };
  const inWay = (st, f) => body(f).some(v => inLane(st, v[0], v[1], 0, v[2], 4.5));
  const roadOf = st => { const P = toPQ(st.p), Q = toPQ([st.p[0] + Math.cos(st.h), st.p[1] + Math.sin(st.h)]); return roadW(P[0], P[1], Q[0] - P[0], Q[1] - P[1]); };
  // the farm track is one lorry wide: a lorry about to drive onto it waits while another comes the other way along it
  const TRACK = {q: 165, p0: 466, p1: 800, hw: 7}, onTrack = P => Math.abs(P[1] - TRACK.q) < TRACK.hw && P[0] > TRACK.p0 && P[0] < TRACK.p1;
  function trackWait(A, st, ms) {
    const P0 = toPQ(st.p), P1 = toPQ(A.at(ms + 1500).p), F = toPQ([st.p[0] + 18 * Math.cos(st.h), st.p[1] + 18 * Math.sin(st.h)]);
    if (onTrack(P0) || (Math.abs(F[1] - TRACK.q) < 12 && F[0] > TRACK.p0 && F[0] < TRACK.p1) || !onTrack(P1)) return null;   // once its nose is in the lane it keeps going
    const dA = Math.sign(P1[0] - P0[0]);
    for (const B of actors) {
      if (!B.isV || B.bike || B === A || !B.fp) continue;
      const Q0 = toPQ(B.at(ms).p), Q1 = toPQ(B.at(ms + 1500).p), dB = Q1[0] - Q0[0];
      if (Math.abs(dB) < 4 || Math.sign(dB) !== -dA) continue;
      const ahead = (Q0[0] - P1[0]) * dA > -20;
      if ((onTrack(Q0) && ahead) || (!onTrack(Q0) && onTrack(Q1) && actors.indexOf(B) < actors.indexOf(A))) return B.name;
    }
    return null;
  }
  // is B's centre inside A's body (footprint f), with margin m?
  const inBox = (f, b, aBike, bBike, m) => { if (!f) return false; const c = Math.cos(f[3]), sn = Math.sin(f[3]), dx = b[0] - f[0], dy = b[1] - f[1];
    return Math.abs(dx * c + dy * sn) < (aBike ? 8 : 18) + (bBike ? 4 : 6) * m && Math.abs(-dx * sn + dy * c) < (aBike ? 3 : 5.5) + (bBike ? 2 : 4) * m; };
  function blocked(A, ms, soft) {
    A.why = '';
    if (A.force > 0) return false;
    const st = A.at(ms), a = st.q.a; if (!a.path) return false;
    if (!A.bike) { const w = trackWait(A, st, ms); if (w) { A.why = w; return true; } }
    for (const f of soft) {
      if (inLane(st, f[0], f[1], 8, 30 + f[2], (A.bike ? 3.3 : 5.8) + f[2] / 3)) { A.why = f[4] || 'someone'; return true; }
    }
    for (const B of actors) {
      if (!B.isV || B === A || !B.fp) continue;
      const f = B.fp[0], sb = B.at(ms), bMoving = B.hold < .5 && !!sb.q.a.path;
      if (a.clear && st.q.ms < 300 && bMoving && Math.hypot(f[0] - st.p[0], f[1] - st.p[1]) < a.clear) { A.why = B.name; return true; }
      if (a.rev) { if (bMoving && Math.hypot(f[0] - st.p[0], f[1] - st.p[1]) < 44) { A.why = B.name; return true; } continue; }   // backing up: wait for any lorry going by
      if (B.bike && !A.bike && !(B.why === A.name && B.hold > .3) && Math.hypot(f[0] - st.p[0], f[1] - st.p[1]) < 40 && !inBox(A.fp && A.fp[0], f, A.bike, B.bike, 0)) {
        // turning: would our body swing over someone right beside us?
        if ([350, 700].some(d => { const s2 = A.at(ms + d); return inBox([s2.p[0], s2.p[1], 0, s2.h], f, A.bike, B.bike, 1); })) { A.why = B.name; return true; }
      }
      if (!inWay(st, f)) continue;
      if (Math.cos(f[3] - st.h) < -.3 && !sb.q.a.rev && !body(f).some(v => inLane(st, v[0], v[1], 0, 26, 4))) continue;   // passing the other way: no need to stop
      if (B.why === A.name && B.hold > .3) {                                   // both waiting for each other
        const aStuck = body(f).some(v => inLane(st, v[0], v[1], 0, 34, 4.5)), bStuck = body(A.fp[0]).some(v => inLane(sb, v[0], v[1], 0, 34, 4.5));
        if (bStuck && !aStuck) continue;                                       // it is boxed in by us: we go
        if (aStuck === bStuck) { const wa = roadOf(st), wb = roadOf(sb); if (wa > wb || (wa === wb && actors.indexOf(A) < actors.indexOf(B))) continue; }
      }
      A.why = B.name; return true;
    }
    return false;
  }
  // people wait at the roadside rather than walk into a lorry's way; the handcart man turns his cart round only with no lorry coming
  function pblocked(A, ms) {
    A.why = '';
    if (A.force > 0 || !A.R) return false;
    const st = A.at(ms), a = st.q.a;
    if (A.cart && a.k === 'turn') {
      for (const B of actors) if (B.isV && B.fp && B.hold < .5 && Math.hypot(B.fp[0][0] - st.p[0], B.fp[0][1] - st.p[1]) < 50) { A.why = B.name; return true; }
      return false;
    }
    if (!a.path) return false;
    // look a couple of seconds ahead: would we and a lorry (or bike) on the move meet?
    const mine = [400, 800, 1200, 1600, 2000].map(d => A.at(ms + d).p);
    for (const B of actors) {
      if (!B.isV || !B.fp) continue;
      if (B.why === A.name && B.hold > .3) continue;                        // it is waiting for us: go on
      const L = B.bike ? 8 : 18, Wh = B.bike ? 3 : 5.5, moving = B.hold < .5;
      const inside = (f, x, y, m) => { const c = Math.cos(f[3]), sn = Math.sin(f[3]), dx = x - f[0], dy = y - f[1]; return Math.abs(dx * c + dy * sn) < L + m && Math.abs(-dx * sn + dy * c) < Wh + m; };
      const now = B.fp[0];
      if (inside(now, st.p[0], st.p[1], 1.5)) continue;                     // already in its way: step out
      for (let k = 0; k < mine.length; k++) {
        const bs = moving ? B.at(ms + 400 * (k + 1)) : null, f = bs && bs.q.a.path ? [bs.p[0], bs.p[1], 9, bs.h] : now;
        if (inside(f, mine[k][0], mine[k][1], 4) || (k < 2 && inside(now, mine[k][0], mine[k][1], 4))) { A.why = B.name; return true; }
      }
    }
    return false;
  }
  // easing to a stop and away again; anyone kept waiting over 14 seconds goes anyway, so nothing can lock up
  function settle(A, b, dt) {
    A.hold += ((b ? 1 : 0) - A.hold) * Math.min(1, dt / 140); A.lag += dt * A.hold;
    if (A.force > 0) A.force -= dt;
    A.waitT = A.hold > .5 ? (A.waitT || 0) + dt : 0;
    if (A.waitT > 14000) { A.force = 2500; A.waitT = 0; }
  }
  let soft = [];
  function stepAll(ms, dt) {
    clock = ms;
    for (const A of actors) if (A.isV) { if (dt) settle(A, blocked(A, ms, soft), dt); A.update(ms); }
    soft = [];
    for (const A of actors) if (!A.isV) { if (dt && A.R) settle(A, pblocked(A, ms), dt); A.update(ms); if (A.fp) A.fp.forEach(f => { f[4] = A.name; f[5] = A; soft.push(f); }); }
    emit(ms);
  }
  // the town steps 30 times a second, on the same frames as the small things in steps.js (deco): the frames in between change
  // nothing and cost almost nothing, so a busy machine keeps up instead of redrawing the whole town every frame
  const SLOT = 1000 / 30; let slot = -1;
  function tick(now) {
    raf = requestAnimationFrame(tick);
    const sl = Math.floor(now / SLOT); if (sl === slot) return; slot = sl;
    const dt = last ? Math.min(80, now - last) : 16; last = now;
    if (!onScreen || document.hidden) return;
    stepAll(clock + dt, dt);
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; }).observe(svg);
  const api = {
    view(r) { VIEW = r.slice(); stepAll(clock); },
    start() { if (!raf && !opt.still) { last = 0; raf = requestAnimationFrame(tick); } },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    frame: stepAll,
    sim(t, dt) { stepAll(t, dt); return actors.map(A => ({n: A.name, v: !!A.isV, fp: A.fp, lag: A.lag || 0, hold: A.hold || 0, force: A.force > 0, why: A.why || ''})); },
    get clock() { return clock; },
    acts(i) { const A = actors.filter(A => A.R)[i]; return {off: A.off, T: A.R.T, acts: A.R.acts.map(a => ({k: a.k || 'path', t0: a.t0, dur: a.dur, at: S(a.path ? a.path[Math.floor(a.path.length / 2)] : a.at)}))}; },
    wpaths() { return actors.filter(A => A.R).map(A => A.R.acts.filter(a => a.path).map(a => a.path)); },
    routes() { return actors.filter(A => A.R).map(A => A.R.acts.filter(a => a.path).map(a => a.path.map(S))); },
  };
  stepAll(clock);
  api.start();
  return api;
};
