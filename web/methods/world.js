/* A bigger municipality in Angeliki Savvantoglou's style (concept for round 6, version 7).
   Her own drawings (flats, bins, skip, facilities, trees, piles, fires, arrows, people) are cut from Figure 1 and placed,
   smaller, on a wider block; land, roads, river, hills, sea, houses, huts, shops, hotels and vehicles are drawn here in her
   palette and line. Ground: plateau coords (p, q); p runs from the left corner to the back corner, q from the left corner
   to the front corner. Screen: a ground point (a, b) sits at (a, 0.36 b) and heights go straight up, as in her drawing.
   Toward the viewer is (-p, +q); faces at q1 (front) and p0 (left) are the ones seen. */
window.buildWorld = function (SP, opt) {
  opt = opt || {};
  const LIVE = !!opt.live;
  const c = Math.SQRT1_2, K = .36, INK = '#231f20';
  const P = 1000, Q = 760, A0 = 30, B0 = 901, F = opt.scale || .62, DEPTH = 30;
  const G = (p, q) => [A0 + (p + q) * c, B0 + (q - p) * c];
  const S = (p, q, z) => { const g = G(p, q); return [g[0], K * g[1] - (z || 0)]; };
  const f = v => (Math.round(v * 100) / 100).toString();
  const pts = a => a.map(v => f(v[0]) + ',' + f(v[1])).join(' ');
  const P3 = a => a.map(v => S(v[0], v[1], v[2] || 0));
  const poly = (a, at) => `<polygon points="${pts(P3(a))}" ${at}/>`;
  const line = (a, at) => `<polyline points="${pts(P3(a))}" fill="none" ${at}/>`;
  let seed = opt.seed || 11, LFCLIP = '';
  // two random streams: the first draws the town exactly as before; everything added in round 7 draws from the second,
  // inside extra(() => ...), so nothing that was already placed moves
  const mkRnd = s0 => { let sd = s0; return () => { sd |= 0; sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const rndA = mkRnd(seed), rndB = mkRnd(7719);
  let rnd = rndA;
  const extra = fn => { const keep = rnd; rnd = rndB; try { return fn(); } finally { rnd = keep; } };
  const rndC = mkRnd(5150), extraC = fn => { const keep = rnd; rnd = rndC; try { return fn(); } finally { rnd = keep; } };   // the dump as redone on 18 Dec
  const R = (a, b) => a + (b - a) * rnd();
  const pick = a => a[Math.floor(rnd() * a.length)];
  const out = {under: [], ground: [], fields: [], pit: [], hills: [], items: [], top: []}, spots = {}, AUD = [];
  // an item can carry its ground footprint fp [p0, q0, p1, q1] and its box on screen bb [x0, y0, x1, y1]: the live town then
  // sorts a mover in front of or behind it by where each really stands, not only by the item's one key (see solids())
  const item = (key, svg, fp, bb) => out.items.push({key, svg, fp, bb});
  const ys = a => Math.max(...P3(a).map(v => v[1]));
  const ST = `stroke="${INK}" stroke-width=".6" stroke-linejoin="round"`;
  const lerp = (a, b, t) => a + (b - a) * t;
  function shade(hex, k) { k = k || .82; const n = parseInt(hex.slice(1), 16); return '#' + [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(Math.min(255, v * k)).toString(16).padStart(2, '0')).join(''); }
  function curve(a, closed) {
    const n = a.length; let d = `M${f(a[0][0])} ${f(a[0][1])}`;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = a[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], p1 = a[i], p2 = a[(i + 1) % n], p3 = a[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];
      d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
    }
    return d + (closed ? 'Z' : '');
  }
  // dense Catmull-Rom resampling of a (p, q, w) polyline
  function dense(L, n) {
    const o = [];
    for (let i = 0; i < L.length - 1; i++) {
      const a = L[Math.max(0, i - 1)], b = L[i], cc = L[i + 1], d = L[Math.min(L.length - 1, i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        const cr = j => .5 * (2 * b[j] + (-a[j] + cc[j]) * t + (2 * a[j] - 5 * b[j] + 4 * cc[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * cc[j] + d[j]) * t3);
        o.push([cr(0), cr(1), lerp(b[2], cc[2], t)]);
      }
    }
    o.push(L[L.length - 1].slice());
    return o;
  }
  function banks(D) {
    const l = [], r = [];
    D.forEach((v, i) => { const a = D[Math.max(0, i - 1)], b = D[Math.min(D.length - 1, i + 1)], dp = b[0] - a[0], dq = b[1] - a[1], n = Math.hypot(dp, dq) || 1; l.push([v[0] - dq / n * v[2], v[1] + dp / n * v[2]]); r.push([v[0] + dq / n * v[2], v[1] - dp / n * v[2]]); });
    return [l, r];
  }

  // ---------- sprites: her drawings, anchored where they meet the ground
  function sprite(id, p, q, s, z, mirror) {
    const sp = SP.sprites[id]; if (!sp) return '';
    const [x, y] = S(p, q, z || 0), k = F * (s || 1);
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(mirror ? -k : k)} ${f(k)}) translate(${-sp.ax} ${-sp.ay})">${sp.svg}</g>`;
  }
  const sprBB = (id, p, q, s, z, mir) => { const sp = SP.sprites[id], b = sp && sp.box; if (!b) return null; const [x, y] = S(p, q, z || 0), k = F * (s || 1), m = mir ? -1 : 1, a = x + (b[0] - sp.ax) * k * m, c = x + (b[2] - sp.ax) * k * m; return [Math.min(a, c), y + (b[1] - sp.ay) * k, Math.max(a, c), y + (b[3] - sp.ay) * k]; };
  const SMALL = {cart: 3, bins: 3, skip: 3, pileA: 3, pileB: 3};   // small sprites stand on a point (trees, people) or a little square
  const put = (id, p, q, s, z, key, mir) => { if (LIVE && /man$|sweeper/.test(id)) s = (s || 1) * 1.05; AUD.push([id, p, q, s || 1, z || 0]); const r = /^tree|man$|sweeper/.test(id) ? 1 : SMALL[id], pt = r && !z && key == null; item(key != null ? key : S(p, q)[1], sprite(id, p, q, s, z, mir), pt ? [p - r, q - r, p + r, q + r] : null, pt ? sprBB(id, p, q, s, z, mir) : null); };

  // ---------- coast, the block's sides, the land
  const COAST = [[P, 380], [975, 412], [955, 450], [930, 486], [905, 528], [880, 560], [860, 600], [835, 640], [812, 680], [790, 720], [768, 760]];
  const coastQ = p => { if (p >= P) return 380; if (p <= 768) return 1e9; for (let i = 0; i < COAST.length - 1; i++) { const a = COAST[i], b = COAST[i + 1]; if (p <= a[0] && p >= b[0]) return lerp(a[1], b[1], (a[0] - p) / (a[0] - b[0])); } return 1e9; };
  const inSea = (p, q, m) => q > coastQ(p) - (m || 0);
  const pSea = 768;
  // ---------- round 7: the municipality is no longer a square block but an irregular piece of an invented island. Its
  // outline runs from the foot of the landfill face (which stays straight, so the section still shows) round the south
  // shore, out to sea, back in over the headland, along the ridge behind the hills and down the west side
  const COASTX = [[1135, 236], [1100, 268], [1062, 310], [1030, 348]].concat(COAST, [[748, 796], [722, 836], [694, 872], [668, 902], [650, 930]]);
  const coastQX = p => { if (p >= 1135) return 236; if (p <= 650) return 1e9; for (let i = 0; i < COASTX.length - 1; i++) { const a = COASTX[i], b = COASTX[i + 1]; if (p <= a[0] && p >= b[0]) return lerp(a[1], b[1], (a[0] - p) / (a[0] - b[0])); } return 1e9; };
  const sea = (p, q, m) => q > coastQX(p) - (m || 0);
  const OUTC = [[0, 748], [4, 772], [26, 806], [70, 838], [130, 858], [210, 872], [300, 866], [380, 880], [470, 872], [550, 888], [620, 902],
    [700, 940], [800, 968], [900, 972], [1000, 950], [1090, 896], [1150, 810], [1185, 700], [1196, 580], [1180, 460], [1150, 350], [1128, 262],
    [1118, 170], [1098, 80], [1064, 0], [1020, -62],
    [940, -104], [850, -128], [750, -112], [650, -134], [540, -112], [430, -126], [320, -98], [210, -112], [100, -104], [10, -84],
    [-58, -36], [-106, 40], [-140, 130], [-152, 240], [-134, 350], [-142, 450], [-120, 540], [-64, 590], [-20, 603], [0, 606]];
  const OUT = dense(OUTC.map(v => [v[0], v[1], 0]), 8).map(v => [v[0], v[1]]);
  const inPoly = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const dOut = (p, q) => { let d = 1e9; for (let i = 0, j = OUT.length - 1; i < OUT.length; j = i++) { const a = OUT[j], b = OUT[i], dp = b[0] - a[0], dq = b[1] - a[1], t = Math.max(0, Math.min(1, ((p - a[0]) * dp + (q - a[1]) * dq) / (dp * dp + dq * dq || 1))); d = Math.min(d, Math.hypot(p - a[0] - t * dp, q - a[1] - t * dq)); } return d; };
  const inTown = (p, q, m) => inPoly(OUT, p, q) && (!m || dOut(p, q) > m);
  const SOUT = OUT.map(v => S(v[0], v[1]));
  const edgeL = [], edgeF = [];
  for (let i = 0; i <= 24; i++) { edgeL.push([0, Q * i / 24]); edgeF.push([pSea * i / 24, Q]); }
  const side = (top, at) => { const a = P3(top), b = a.slice().reverse().map(v => [v[0], v[1] + DEPTH]); return `<polygon points="${pts(a.concat(b))}" ${at}/>`; };
  // landfill: rim p 0..W, q a..b; walls slope in by s to a floor D down; waste filled to w below the rim
  const LF = {a: 610, b: 744, W: 106, D: 24, w: 9, s: 15}; LF.sw = LF.s * LF.w / LF.D;
  const faceL = at => { const top = P3([[0, 0, 0], [0, LF.a, 0], [0, LF.a + LF.sw, -LF.w], [0, LF.b - LF.sw, -LF.w], [0, LF.b, 0], [0, Q, 0]]), bot = [Q, 0].map(q => { const v = S(0, q); return [v[0], v[1] + DEPTH]; }); return `<polygon points="${pts(top.concat(bot))}" ${at}/>`; };
  { const n = OUT.length, E = [];
    for (let i = 0; i < n; i++) { const a = SOUT[i], b = SOUT[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      let nx = dy / l, ny = -dx / l; if (inPoly(SOUT, mx + nx * .6, my + ny * .6)) { nx = -nx; ny = -ny; }
      const A = OUT[i], B = OUT[(i + 1) % n];
      E.push({i, front: ny > .02, wet: sea((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0), lf: i === n - 1}); }
    let st = E.findIndex((e, i) => !e.front && E[(i + 1) % n].front); st = (st + 1) % n;
    const runs = []; let run = null;
    for (let k = 0; k < n; k++) { const e = E[(st + k) % n]; if (!e.front) { run = null; continue; } if (!run || run.wet !== e.wet) { run = {wet: e.wet, es: []}; runs.push(run); } run.es.push(e); }
    for (const r of runs) {
      const top = [], bot = [];
      r.es.forEach((e, k) => { const A = OUT[e.i], B = OUT[(e.i + 1) % n];
        if (!k) { top.push(S(A[0], A[1])); bot.push(S(A[0], A[1])); }
        if (e.lf) for (const v of [[0, LF.a, 0], [0, LF.a + LF.sw, -LF.w], [0, LF.b - LF.sw, -LF.w], [0, LF.b, 0]]) top.push(S(v[0], v[1], v[2]));
        top.push(S(B[0], B[1])); bot.push(S(B[0], B[1])); });
      const pg = pts(top.concat(bot.slice().reverse().map(v => [v[0], v[1] + DEPTH])));
      if (r.wet) { out.under.push(`<polygon points="${pg}" fill="#8cc4e8" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`);
        let s2 = '', acc = 0; for (let k = 1; k < bot.length; k++) { acc += Math.hypot(bot[k][0] - bot[k - 1][0], bot[k][1] - bot[k - 1][1]); if (acc > 15) { acc = 0; s2 += `M${f(bot[k][0] - 2)} ${f(bot[k][1] + 5 + (k % 3) * 6)}l6 ${f(DEPTH * .3)}`; } }
        out.under.push(`<path d="${s2}" stroke="#fff" stroke-width=".8" stroke-linecap="round" opacity=".8"/>`);
        // round 7: what is under the water, from its own random stream so that nothing else moves
        { const keep = rnd; rnd = mkRnd(911);
          const Lg = [0]; for (let k = 1; k < top.length; k++) Lg.push(Lg[k - 1] + Math.hypot(top[k][0] - top[k - 1][0], top[k][1] - top[k - 1][1]));
          const TL = Lg[Lg.length - 1], at2 = (u, d) => { const tt = Math.max(0, Math.min(1, u)) * TL; let k = 1; while (k < Lg.length - 1 && Lg[k] < tt) k++; const ww = (tt - Lg[k - 1]) / ((Lg[k] - Lg[k - 1]) || 1); return [lerp(top[k - 1][0], top[k][0], ww), lerp(top[k - 1][1], top[k][1], ww) + d]; };
          const bed = u => DEPTH - 4.5 - 1.6 * Math.sin(u * 23) - 1.1 * Math.sin(u * 57 + 1);
          const band = (d0, d1) => { const a = [], b = []; for (let u = 0; u <= 1.0001; u += .02) { a.push(at2(u, typeof d0 === 'function' ? d0(u) : d0)); b.push(at2(u, d1)); } return pts(a.concat(b.reverse())); };
          const LC = ['#ffffff', '#de4e2b', '#f6a542', '#edc721', '#f4f1ea', '#95d7df'];
          let w = `<clipPath id="twWet"><polygon points="${pg}"/></clipPath><g clip-path="url(#twWet)"><polygon points="${band(DEPTH * .4, DEPTH + 2)}" fill="#6aaedc" opacity=".45"/><polygon points="${band(DEPTH * .7, DEPTH + 2)}" fill="#4f93c6" opacity=".4"/>`;
          for (let i = 0; i < 170; i++) { const u = rnd(), [x, y] = at2(u, 2 + Math.pow(rnd(), .7) * (bed(u) - 3)); w += `<rect x="${f(x)}" y="${f(y)}" width=".5" height=".5" fill="${pick(LC)}" opacity=".85"/>`; }
          for (let i = 0; i < 13; i++) { const u = .04 + i * .074 + R(-.02, .02), [x, y] = at2(u, bed(u) + .5); for (const k of [-1.1, 0, 1.2]) w += `<path d="M${f(x + k)} ${f(y)}q${f(-1 + k * .3)} -2 0 -3.6t${f(.4 * k)} ${f(-3 - Math.abs(k))}" fill="none" stroke="#3f8f5f" stroke-width=".7" stroke-linecap="round"/>`; }
          w += `<polygon points="${band(bed, DEPTH + 2)}" fill="#e3cf9d" stroke="${INK}" stroke-width=".45" stroke-linejoin="round"/>`;
          for (let i = 0; i < 18; i++) { const u = .03 + i * .054 + R(-.015, .015), [x, y] = at2(u, bed(u) - .2), k = i % 5;
            w += k === 0 ? `<rect x="${f(x)}" y="${f(y - 1.2)}" width="3" height="1.2" rx=".5" fill="#bfe3ea" stroke="${INK}" stroke-width=".25"/><rect x="${f(x + 3)}" y="${f(y - .9)}" width=".7" height=".6" fill="#de4e2b"/>`
              : k === 1 ? `<path d="M${f(x)} ${f(y)}q.6 -2.4 2 -2.2q1.6 .2 2 2.2Z" fill="#f4f1ea" stroke="${INK}" stroke-width=".25"/>`
              : k === 2 ? `<ellipse cx="${f(x + 1.5)}" cy="${f(y - .7)}" rx="1.8" ry=".8" fill="none" stroke="${INK}" stroke-width=".9"/>`
              : k === 3 ? `<rect x="${f(x)}" y="${f(y - 1.7)}" width="1.3" height="1.7" fill="#c7c9cb" stroke="${INK}" stroke-width=".25"/>`
              : `<rect x="${f(x)}" y="${f(y - 1)}" width="2.2" height="1" fill="${pick(LC)}" stroke="${INK}" stroke-width=".25" transform="rotate(${f(R(-20, 20))} ${f(x)} ${f(y)})"/>`; }
          for (let i = 0; i < 18; i++) { const u = R(.03, .97), [x, y] = at2(u, R(4, bed(u) - 5)); w += `<g class="sink" style="animation-delay:-${f(R(0, 9))}s"><path d="M${f(x + .6)} ${f(y - .8)}v-2.6" stroke="#fff" stroke-width=".3" stroke-dasharray=".6 .6" opacity=".8"/><rect x="${f(x)}" y="${f(y)}" width="${f(R(1, 1.8))}" height="${f(R(.6, 1))}" fill="${pick(LC)}" stroke="${INK}" stroke-width=".2" transform="rotate(${f(R(-30, 30))} ${f(x)} ${f(y)})"/></g>`; }
          const FC = ['#f6a542', '#f4f1ea', '#8fb7d6', '#f6a542', '#e9c46a', '#8fb7d6', '#f4f1ea', '#f6a542', '#8fb7d6'];
          for (let i = 0; i < 9; i++) { const u = .07 + i * .105 + R(-.02, .02), [x, y] = at2(u, R(7, bed(u) - 6)), d = i % 3 ? 1 : -1, c = FC[i];
            if (i === 3 || i === 7) w += `<path d="M${f(x + 5.4 * d)} ${f(y - 1)}q1.3 -2.4 2.6 0l-.4 2.2l-.5 -1.5l-.4 1.8l-.5 -1.6l-.4 1.3Z" fill="#fff" stroke="${INK}" stroke-width=".25" opacity=".85"/>`;
            w += `<g class="fish" style="animation-delay:-${f(i * 1.3)}s"><path d="M${f(x)} ${f(y)}l${f(-1.7 * d)} -1.1v2.2Z" fill="${c}" stroke="${INK}" stroke-width=".3" stroke-linejoin="round"/><path d="M${f(x)} ${f(y)}q${f(2 * d)} -1.6 ${f(4.2 * d)} 0q${f(-2.2 * d)} 1.6 ${f(-4.2 * d)} 0Z" fill="${c}" stroke="${INK}" stroke-width=".3" stroke-linejoin="round"/><circle cx="${f(x + 3.2 * d)}" cy="${f(y - .2)}" r=".28" fill="${INK}"/></g>`; }
          out.under.push(w + `</g><polygon points="${pg}" fill="none" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`);
          { const m = OUT[r.es[Math.floor(r.es.length * .42)].i]; spots.seabed = [m[0], m[1], -DEPTH * .55]; }
          rnd = keep; } }
      else { out.under.push(`<polygon points="${pg}" fill="#b4a39c"/>`); out.under.push(`<polygon points="${pg}" fill="url(#pt4)" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`); }
    } }
  { // the section through the landfill on the cut face: waste in layers with cover soil between, on a black liner
    const {a, b, D, w, s: sl, sw} = LF, at = z => [a + sl * -z / D, b - sl * -z / D];
    let sec = poly([[0, a + sw, -w], [0, b - sw, -w], [0, b - sl, -D], [0, a + sl, -D]], `fill="#8f9193"`);
    for (const z of [-13, -17.5, -21.5]) { const [l, r] = at(z); sec += line([[0, l, z], [0, r, z]], `stroke="#b49a6c" stroke-width="1.6"`); }
    let dots = ''; for (let i = 0; i < 60; i++) { const z = R(-D + 1, -w - 1), [l, r] = at(z), [x, y] = S(0, R(l + 1, r - 1), z); dots += `<rect x="${f(x)}" y="${f(y)}" width="${f(R(.8, 1.8))}" height=".9" fill="${pick(['#e6e1d3', '#6eaada', '#de4e2b', '#f6a542', '#5f6062'])}"/>`; }
    sec += dots + line([[0, a + sw, -w], [0, a + sl, -D], [0, b - sl, -D], [0, b - sw, -w]], `stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`);
    out.under.push(sec); }
  out.ground.push(`<polygon id="twEdge" points="${pts(SOUT)}" fill="#c6e0a2" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`);

  // ---------- the river: out of the valley at the back corner, winding across the plain, under the road, out to the sea
  const RIV0 = [[960, 0, 3.5], [944, 22, 4.2], [921, 46, 5], [896, 70, 5.8], [872, 92, 6.5], [835, 128, 7.5], [812, 172, 8.5], [772, 200, 9], [728, 212, 9.5], [694, 246, 10], [690, 296, 10.5], [708, 342, 11], [684, 392, 11.5], [646, 424, 12], [624, 466, 12.5], [630, 498, 13], [622, 528, 13.5], [606, 556, 14], [600, 586, 14.5], [614, 614, 15.5], [648, 636, 16.5], [694, 654, 18.5], [740, 672, 22], [772, 688, 29], [798, 700, 44], [822, 712, 68], [848, 726, 94], [876, 740, 120]];
  const RIV = dense(RIV0, 8);
  // a tributary rises in the farmland, winds through the town and joins above the road bridge
  const TRIB = dense([[518, 88, 2.4], [548, 122, 2.8], [514, 158, 3.2], [552, 194, 3.6], [522, 228, 4], [568, 260, 4.4], [552, 294, 4.8], [598, 322, 5.2], [588, 356, 5.6], [622, 386, 6.4], [636, 408, 7.6], [647, 428, 11]], 8);
  const RIVUP = dense([[1034, -150, 2.2], [1016, -112, 2.4], [1000, -72, 2.7], [978, -34, 3.1], [960, 0, 3.5]], 8);   // upstream of the old block, in from the island
  const inRiver = (p, q, m) => RIV.some(v => Math.hypot(v[0] - p, v[1] - q) < v[2] + (m || 0)) || TRIB.some(v => Math.hypot(v[0] - p, v[1] - q) < v[2] + (m || 0)) || (q < 4 && RIVUP.some(v => Math.hypot(v[0] - p, v[1] - q) < v[2] + (m || 0)));
  const near = (L, p, q) => { let best = 0, bd = 1e9; L.forEach((v, i) => { const d = Math.hypot(v[0] - p, v[1] - q); if (d < bd) { bd = d; best = i; } }); return best; };

  // ---------- hills: rolling mounds either side of the valley, back to front
  const HILLS = [];
  function mound(pc, qc, rp, rq, h, fill, ph, trees) {
    const wob = t => 1 + .07 * Math.sin(3 * t + ph) + .045 * Math.cos(5 * t + 2 * ph);
    const prof = d => d >= 1 ? 0 : h * Math.pow(Math.cos(d * Math.PI / 2), 1.35);
    const zAt = (p, q) => { const dp = (p - pc) / rp, dq = (q - qc) / rq, t = Math.atan2(dq, dp); return prof(Math.hypot(dp, dq) / wob(t)); };
    const NA = 120, NR = 16, rings = [];
    for (let i = 0; i <= NR; i++) { const d = i / NR, rg = []; for (let j = 0; j <= NA; j++) { const t = j / NA * Math.PI * 2, w = wob(t); rg.push(S(pc + Math.cos(t) * rp * w * d, qc + Math.sin(t) * rq * w * d, prof(d))); } rings.push(rg); }
    const all = rings.flat(), x0 = Math.min(...all.map(v => v[0])), x1 = Math.max(...all.map(v => v[0])), NB = 90, top = new Array(NB + 1).fill(1e9), bot = new Array(NB + 1).fill(-1e9), bx = k => x0 + (x1 - x0) * k / NB;
    for (const rg of rings) for (let j = 0; j < rg.length - 1; j++) {
      const a = rg[j], b = rg[j + 1], lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]);
      for (let k = Math.ceil((lo - x0) / (x1 - x0) * NB); k <= Math.floor((hi - x0) / (x1 - x0) * NB); k++) { const x = bx(k), t = hi > lo ? (x - a[0]) / (b[0] - a[0]) : 0, y = a[1] + (b[1] - a[1]) * t; top[k] = Math.min(top[k], y); bot[k] = Math.max(bot[k], y); }
    }
    const T = [], B = [];
    for (let k = 0; k <= NB; k++) { if (top[k] < 1e8) T.push([bx(k), top[k]]); if (bot[k] > -1e8) B.push([bx(k), bot[k]]); }
    const sT = T, yT = Math.min(...T.map(v => v[1])), yB = Math.max(...B.map(v => v[1])), gid = 'hg' + HILLS.length;
    let s = `<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(yT)}" x2="0" y2="${f(yB)}"><stop offset="0" stop-color="${fill}"/><stop offset=".62" stop-color="${fill}"/><stop offset="1" stop-color="#c6e0a2"/></linearGradient></defs>`;
    s += `<path d="${curve(sT.concat(B.slice().reverse()), true)}" fill="url(#${gid})"/>`;
    s += `<path d="${curve(sT)}" fill="none" stroke="${shade(fill, .7)}" stroke-width=".75" stroke-linecap="round"/>`;
    // contour lines on the side facing us
    for (const lv of [.3, .62]) {
      const d = Math.acos(Math.pow(lv, 1 / 1.35)) * 2 / Math.PI, a = [];
      for (let j = 0; j <= NA; j++) { const t = j / NA * Math.PI * 2, w = wob(t), dp = Math.cos(t) * rp * w * d, dq = Math.sin(t) * rq * w * d; a.push({v: S(pc + dp, qc + dq, h * lv), front: (-dp / rp + dq / rq) > .25}); }
      let start = a.findIndex((v, i) => v.front && !a[(i - 1 + a.length) % a.length].front); if (start < 0) continue;
      const arc = []; for (let k = 0; k < a.length; k++) { const v = a[(start + k) % a.length]; if (!v.front) break; arc.push(v.v); }
      if (arc.length > 4) s += `<path d="${curve(arc)}" fill="none" stroke="${shade(fill, .87)}" stroke-width=".7" stroke-linecap="round"/>`;
    }
    // trees on the hill, drawn with it so nearer hills hide them
    const tr = [];
    for (let i = 0; i < trees; i++) { const t = R(0, Math.PI * 2), d = Math.sqrt(rnd()) * .82, p = pc + Math.cos(t) * rp * d, q = qc + Math.sin(t) * rq * d; tr.push([p, q]); }
    tr.sort((a, b) => S(a[0], a[1])[1] - S(b[0], b[1])[1]).forEach(v => { s += sprite(pick(['tree0', 'tree1', 'tree2', 'tree4', 'tree6']), v[0], v[1], R(.7, .95), zAt(v[0], v[1])); });
    HILLS.push({pc, qc, rp, rq, zAt, key: S(pc, qc)[1], svg: `<g>${s}</g>`});
  }
  mound(842, 22, 62, 34, 30, '#a9cb84', 1, 22);
  mound(735, 40, 88, 52, 52, '#b3d28e', 2, 34);
  mound(606, 52, 72, 50, 32, '#bad694', 3, 16);
  mound(512, 42, 46, 36, 18, '#c0da9b', 4, 5);
  mound(968, 112, 44, 74, 48, '#a9cb84', 5, 24);
  mound(955, 222, 52, 46, 26, '#b6d491', 6, 12);
  const onHill = (p, q, m) => HILLS.some(H => H.zAt(p, q) > 0 || Math.hypot((p - H.pc) / H.rp, (q - H.qc) / H.rq) < 1 + (m || 0) / Math.min(H.rp, H.rq));

  // ---------- smallholder farmland at the back: small irregular plots, footpaths, homesteads
  const CROP = [
    {fill: '#c9e08f', mark: 'rows', ink: '#6f9a4a'},           // maize
    {fill: '#d8b98a', mark: 'furrow', ink: '#a98a5e'},         // freshly hoed soil
    {fill: '#b9d68c', mark: 'dots', ink: '#5d8a4c'},           // cassava, beans
    {fill: '#e3d48f', mark: 'rows', ink: '#b49a4a'},           // ripe millet / sorghum
    {fill: '#cfe2a0', mark: '', ink: ''},                       // fallow
    {fill: '#bfdba0', mark: 'dots', ink: '#4f7d3f'}            // vegetables
  ];
  const plotMarks = (cor, cr) => {
    if (!cr.mark) return '';
    const [a, b, cc, d] = cor; let s = '';
    if (cr.mark === 'rows' || cr.mark === 'furrow') {
      for (let k = 1; k < 9; k++) { const t = k / 9, u = [lerp(a[0], d[0], t), lerp(a[1], d[1], t)], v = [lerp(b[0], cc[0], t), lerp(b[1], cc[1], t)]; const A = S(u[0] + (v[0] - u[0]) * .05, u[1] + (v[1] - u[1]) * .05), B2 = S(u[0] + (v[0] - u[0]) * .95, u[1] + (v[1] - u[1]) * .95); s += `M${f(A[0])} ${f(A[1])}L${f(B2[0])} ${f(B2[1])}`; }
      return `<path d="${s}" stroke="${cr.ink}" stroke-width="${cr.mark === 'rows' ? .9 : .5}" stroke-dasharray="${cr.mark === 'rows' ? '1.4 1.6' : 'none'}" opacity=".8"/>`;
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const u = (i + .5 + R(-.2, .2)) / 4, v = (j + .5 + R(-.2, .2)) / 4, p = lerp(lerp(a[0], b[0], u), lerp(d[0], cc[0], u), v), q = lerp(lerp(a[1], b[1], u), lerp(d[1], cc[1], u), v), [x, y] = S(p, q); s += `<circle cx="${f(x)}" cy="${f(y - .8)}" r="1.1" fill="${cr.ink}"/>`; }
    return s;
  };
  function plots(p0, q0, p1, q1, np, nq, skip) {
    const gp = [], cs = [];
    for (let i = 0; i <= np; i++) { gp.push([]); for (let j = 0; j <= nq; j++) { const e = i === 0 || i === np || j === 0 || j === nq; gp[i].push([lerp(p0, p1, i / np) + (e ? 0 : R(-8, 8)), lerp(q0, q1, j / nq) + (e ? 0 : R(-6, 6))]); } }
    for (let i = 0; i < np; i++) for (let j = 0; j < nq; j++) {
      const cor = [gp[i][j], gp[i + 1][j], gp[i + 1][j + 1], gp[i][j + 1]];
      if (skip && skip(cor)) continue;
      const cr = pick(CROP);
      out.fields.push(poly(cor, `fill="${cr.fill}" stroke="#9db27c" stroke-width=".7" stroke-linejoin="round"`) + plotMarks(cor, cr));
      cs.push(cor);
    }
    return cs;
  }

  // footbridges: plank decks straight across the river, the paths meeting both ends
  const plankFB = (p, q) => { const i = near(RIV, p, q), v = RIV[i], a = RIV[i - 3], b = RIV[i + 3], dp = b[0] - a[0], dq = b[1] - a[1], n = Math.hypot(dp, dq), np = -dq / n, nq = dp / n, L = v[2] + 4;
    const A = [v[0] + np * L, v[1] + nq * L], B = [v[0] - np * L, v[1] - nq * L]; return {v, dp: dp / n, dq: dq / n, A, B, W: A[0] < B[0] ? A : B, E: A[0] < B[0] ? B : A}; };
  const FB1 = plankFB(694, 654), FB2 = plankFB(815, 165);
  // ---------- roads and tracks: strokes first, then fills, so junctions join cleanly
  const ROADS = [
    {a: [0, 466.5], b: [882, 466.5], w: 23},        // main road, over the river to the beach
    {a: [0, 339], b: [560, 339], w: 18},             // town street
    {a: [0, 165], b: [309, 165], w: 18},             // business district street
    {a: [138, 0], b: [138, 760], w: 16},             // cross streets, back edge to front edge
    {a: [309, 0], b: [309, 760], w: 18},
    {a: [463.5, 339], b: [463.5, 604], w: 17},
    {a: [0, 597], b: [548, 597], w: 14},             // lane along the landfill and the settlement
    {a: [138, 690], b: [400, 690], w: 12},           // street through the houses at the front
    {a: [962, 336], b: [806, 592], w: 16},           // beachfront road
    {a: [962, 336], b: [936, 326], w: 12}, {a: [936, 326], b: [842, 326], w: 12}, {a: [842, 326], b: [842, 176], w: 11}  // to the waste plants
  ];
  // round 7: the old roads run on to the edge of the municipality (and on across the island), and a coast road leaves north-east
  const ROADS2 = [
    {a: [-170, 466.5], b: [0, 466.5], w: 23}, {a: [-170, 339], b: [0, 339], w: 18}, {a: [-170, 165], b: [0, 165], w: 18},
    {a: [138, -130], b: [138, 0], w: 16}, {a: [138, 760], b: [138, 880], w: 16}, {a: [309, -130], b: [309, 0], w: 18}, {a: [309, 760], b: [309, 826], w: 18},
    {a: [-80, 597], b: [0, 597], w: 14},
    {a: [-70, 165], b: [-70, 466.5], w: 12}, {a: [-48, 466.5], b: [-48, 548], w: 12, j: 1}, {a: [-48, 548], b: [-42, 568], w: 12, j: 1}, {a: [-42, 568], b: [-32, 584], w: 12, j: 1}, {a: [-32, 584], b: [-22, 597], w: 12}, {a: [138, 812], b: [592, 812], w: 12}, {a: [138, -62], b: [520, -62], w: 11}, {a: [58, -36], b: [138, -36], w: 10}, {a: [1074, 180], b: [1098, 198], w: 7},   // round 7 streets
    {a: [962, 336], b: [1012, 296], w: 14, j: 1}, {a: [1012, 296], b: [1050, 246], w: 14, j: 1}, {a: [1050, 246], b: [1074, 180], w: 14, j: 1}, {a: [1074, 180], b: [1086, 100], w: 14, j: 1}, {a: [1086, 100], b: [1088, 20], w: 14, j: 1}, {a: [1088, 20], b: [1070, -60], w: 14, j: 1}, {a: [1070, -60], b: [1040, -130], w: 14}
  ];
  const TRACKS = [
    {a: [309, 165], b: [FB2.W[0] - 4, 165], w: 9, farm: 1},   // farm track to the upper footbridge
    {a: [463.5, 55], b: [463.5, 339], w: 8, farm: 1},
    {a: [742, 165], b: [744, 146], w: 6},             // into the open dump
    {a: [463.5, 67], b: [458, 67], w: 6},             // into the composting site, along its back edge
    {a: [600, 650], b: [632, 692], w: 6}, {a: [632, 692], b: [650, 718], w: 6} // track to the dump
  ];
  // winding footpaths: settlement to the footbridges, on to the beach road; and through the settlement
  const PATHS = [
    [[600, 650], [626, 662], [652, 671], FB1.W],
    [FB1.E, [718, 624], [740, 615], [762, 613]],
    [[FB2.W[0] - 6, 165], FB2.W], [FB2.E, [834, FB2.E[1] + 3], [842, FB2.E[1] + 4]],
    [[560, 604], [580, 628], [600, 650]],
    [[420, 604], [428, 640], [414, 676], [432, 712], [424, 756]],
    [[478, 604], [470, 642], [492, 676], [520, 704], [512, 756]],
    [[400, 690], [440, 686], [480, 680], [540, 690], [590, 676], [620, 690]],
    [[540, 604], [552, 640], [580, 660], [586, 700], [610, 730]]
  ].map(L => dense(L.map(v => [v[0], v[1], 2.3]), 6));
  PATHS.forEach(L => { for (let i = 0; i < L.length - 1; i++) TRACKS.push({a: L[i], b: L[i + 1], w: 4.6, hidden: true}); });
  const quad = r => { const dp = r.b[0] - r.a[0], dq = r.b[1] - r.a[1], n = Math.hypot(dp, dq), np = -dq / n * r.w / 2, nq = dp / n * r.w / 2; return [[r.a[0] + np, r.a[1] + nq], [r.b[0] + np, r.b[1] + nq], [r.b[0] - np, r.b[1] - nq], [r.a[0] - np, r.a[1] - nq]]; };
  const segD = (r, p, q) => { const dp = r.b[0] - r.a[0], dq = r.b[1] - r.a[1], t = Math.max(0, Math.min(1, ((p - r.a[0]) * dp + (q - r.a[1]) * dq) / (dp * dp + dq * dq))); return Math.hypot(p - r.a[0] - t * dp, q - r.a[1] - t * dq); };
  const onRoad = (p, q, m) => ROADS.concat(TRACKS).some(r => segD(r, p, q) < r.w / 2 + (m || 0));
  const onRoad2 = (p, q, m) => onRoad(p, q, m) || ROADS2.some(r => segD(r, p, q) < r.w / 2 + (m || 0));
  const TR = TRACKS.filter(r => !r.hidden), RIB = PATHS.map(L => { const [l, r] = banks(L); return P3(l).concat(P3(r).reverse()); });
  out.ground.push(`<g stroke="#c2b59b" stroke-width="1.2" stroke-linejoin="round">${TR.map(r => poly(quad(r), 'fill="#c2b59b"')).join('')}${RIB.map(a => `<polygon points="${pts(a)}" fill="#c2b59b"/>`).join('')}</g><g>${TR.map(r => poly(quad(r), 'fill="#ecdfb8"')).join('')}${RIB.map(a => `<polygon points="${pts(a)}" fill="#ecdfb8"/>`).join('')}</g>`);
  const RJ = (r, g, col) => { const [x, y] = S(r.b[0], r.b[1]); return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r.w / 2 + g)}" ry="${f(r.w / 2 * K + g)}" fill="${col}"/>`; };
  out.ground.push(`<g stroke="#939598" stroke-width="1.5" stroke-linejoin="round">${ROADS.concat(ROADS2).map(r => poly(quad(r), 'fill="#939598"')).join('')}</g>${ROADS2.filter(r => r.j).map(r => RJ(r, .75, '#939598')).join('')}`);
  out.ground.push(`<g>${ROADS.concat(ROADS2).map(r => poly(quad(r), 'fill="#d1d3d4"')).join('')}${ROADS2.filter(r => r.j).map(r => RJ(r, 0, '#d1d3d4')).join('')}</g>`);
  { const T = dense([[812, 582, 8], [806, 592, 8], [801, 602, 7.2], [793, 609, 5.8], [782, 613, 4.4], [771, 614, 3.2], [761, 613, 2.3]], 6), [l, r] = banks(T);
    out.ground.push(`<polygon points="${pts(P3(l).concat(P3(r).reverse()))}" fill="#d1d3d4"/><path d="M${pts(P3(l))}M${pts(P3(r))}" fill="none" stroke="#939598" stroke-width="1.2" stroke-linejoin="round"/>`);
    for (let i = 0; i < T.length - 1; i++) TRACKS.push({a: T[i], b: T[i + 1], w: T[i][2] * 2 + 1, hidden: true}); }

  // ---------- open drain along the main road, out under the bridge
  // open concrete channels at the roadside, broken where a street crosses (it runs under in a culvert), out into the river
  const XS = [[130, 146], [300, 318], [455, 472]];
  const cut = (q, p0, p1) => { const o = []; let a = p0; for (const [x0, x1] of XS) { if (x1 < p0 || x0 > p1) continue; if (x0 > a) o.push([[a, q], [x0 - 1, q]]); a = x1 + 1; } if (a < p1) o.push([[a, q], [p1, q]]); return o; };
  const DRAINS = cut(452.6, 2, 609).concat(cut(480.6, 2, 613)).concat([[[404, 605.6], [548, 605.6], [566, 611], [584, 617], [597, 620]]]);
  { let g = '';
    for (const L of DRAINS) { const D = L.length > 2 ? dense(L.map(v => [v[0], v[1], 0]), 4) : L; g += line(D, `stroke="#6d6e71" stroke-width="3.4" stroke-linecap="butt" stroke-linejoin="round"`) + line(D, `stroke="#c9cbcc" stroke-width="2.6" stroke-linecap="butt" stroke-linejoin="round"`) + line(D, `stroke="#6f97a8" stroke-width="1.5" stroke-linecap="butt" stroke-linejoin="round"`);
      for (const e of [L[0], L[L.length - 1]]) { const [x, y] = S(e[0], e[1]); g += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="1.1" ry=".75" fill="#58595b"/>`; }
      for (let i = 0; i < L.length - 1; i++) TRACKS.push({a: L[i], b: L[i + 1], w: 4, hidden: true}); }
    out.ground.push(g); }
  spots.drain = [598, 481, 2];

  // ---------- beach, river, sea
  const BEACH = COASTX.map(v => [v[0] - 34, v[1] - 22]);
  out.ground.push(`<polygon points="${pts(P3(BEACH).concat(P3(COASTX).reverse()))}" fill="#f1e2b8"/>`);
  const [BL, BR] = banks(RIV), [TL, TRr] = banks(TRIB), [UL, UR] = banks(RIVUP);
  out.ground.push(`<g><polygon points="${pts(P3(UL).concat(P3(UR).reverse()))}" fill="#a8d4f1"/><polygon points="${pts(P3(BL).concat(P3(BR).reverse()))}" fill="#a8d4f1"/><polygon points="${pts(P3(TL).concat(P3(TRr).reverse()))}" fill="#a8d4f1"/></g>`);
  { const seaD = `${curve(P3(COASTX))}L${pts(P3([[650, 1300], [1500, 1300], [1500, 236]]))}Z`;   // the sea, paler in the shallows (as round the rest of the island): bands of even width on the ground
    const cd = 'M' + dense([[1244, 139, 0]].concat(COASTX.map(v => [v[0], v[1], 0]), [[600, 995, 0]]), 6).map(v => { const g2 = G(v[0], v[1]); return f(g2[0]) + ' ' + f(g2[1]); }).join('L');
    out.ground.push(`<path d="${seaD}" fill="#a8d4f1"/><clipPath id="twSea"><path d="${seaD}"/></clipPath><g clip-path="url(#twSea)"><g transform="scale(1 ${K})"><path d="${cd}" fill="none" stroke="#c4e4f7" stroke-width="330" stroke-linejoin="round"/><path d="${cd}" fill="none" stroke="#d6eefb" stroke-width="150" stroke-linejoin="round"/></g></g>`); }
  // the banks stop where they meet the sea, and the shore line breaks at the mouth, so the river opens into the sea
  const strokeRuns = (L, keep) => { let d = '', run = []; const flush = () => { if (run.length > 1) d += curve(P3(run)); run = []; }; L.forEach(v => { if (keep(v)) run.push(v); else flush(); }); flush(); return d; };
  const onBlock = v => inTown(v[0], v[1], .4);
  const nearRiv = (v, m) => RIV.some(u => Math.hypot(u[0] - v[0], u[1] - v[1]) < u[2] - m);
  const inTrib = v => TRIB.slice(-40).some(u => Math.hypot(u[0] - v[0], u[1] - v[1]) < u[2] - .3);
  out.ground.push(`<path d="${strokeRuns(BL, v => !inSea(v[0], v[1], -1) && onBlock(v) && !inTrib(v)) + strokeRuns(BR, v => !inSea(v[0], v[1], -1) && onBlock(v) && !inTrib(v)) + strokeRuns(TL, v => !nearRiv(v, .5) && onBlock(v)) + strokeRuns(TRr, v => !nearRiv(v, .5) && onBlock(v)) + strokeRuns(UL.slice(0, -2), onBlock) + strokeRuns(UR.slice(0, -2), onBlock)}" fill="none" stroke="${INK}" stroke-width=".8" stroke-linecap="round"/>`);
  const COASTD = dense(COASTX.map(v => [v[0], v[1], 0]), 10).filter(v => inTown(v[0], v[1], .4));
  const RIVL = RIV.filter(v => !inSea(v[0], v[1], 0));
  out.ground.push(`<path d="${strokeRuns(COASTD, v => !RIVL.some(u => Math.hypot(u[0] - v[0], u[1] - v[1]) < u[2] + 1))}" fill="none" stroke="${INK}" stroke-width=".8" stroke-linecap="round"/>`);
  { let d = '';
    for (let i = 0; i < 160; i++) { const p = R(pSea, P), q = R(380, Q); if (q < coastQ(p) + 14) continue; const [x, y] = S(p, q); d += `M${f(x)} ${f(y)}q1.8-1.3 3.6 0t3.6 0`; }
    for (let i = 20; i < RIV.length - 30; i += 9) { const [x, y] = S(RIV[i][0], RIV[i][1]); d += `M${f(x - 3)} ${f(y)}q1.6-1.2 3.2 0t3.2 0`; }
    for (let i = 30; i < TRIB.length - 4; i += 14) { const [x, y] = S(TRIB[i][0], TRIB[i][1]); d += `M${f(x - 2)} ${f(y)}q1-.8 2 0t2 0`; }
    out.ground.push(`<path d="${d}" fill="none" stroke="#fff" stroke-width=".6" stroke-linecap="round"/>`); }
  spots.mouth = [792, 702, 0];

  // ---------- the road bridge where the main road crosses the river
  { const i = near(RIV, 630, 466.5), w = RIV[i][2], pm = RIV[i][0], p0 = pm - w * 1.35 - 5, p1 = pm + w * 1.35 + 5, q0 = 454, q1 = 479, z = 2;
    let s = poly([[p0, q1, 0], [p1, q1, 0], [p1, q1, z], [p0, q1, z]], `fill="#a7a9ac" ${ST}`);
    s += poly([[p0, q0, z], [p1, q0, z], [p1, q1, z], [p0, q1, z]], `fill="#d1d3d4" ${ST}`);
    const wall = qq => poly([[p0, qq + 1.4, z], [p1, qq + 1.4, z], [p1, qq + 1.4, z + 2.6], [p0, qq + 1.4, z + 2.6]], `fill="#e6e1d3" ${ST}`) + poly([[p0, qq, z + 2.6], [p1, qq, z + 2.6], [p1, qq + 1.4, z + 2.6], [p0, qq + 1.4, z + 2.6]], `fill="#f4f1ea" ${ST}`);
    // the deck and the far parapet lie under anything crossing; only the near parapet is in front of it
    item(S(p1, q0)[1] - .2, `<g>${s}${wall(q0)}</g>`); item(S(p0, q1)[1] + .5, `<g>${wall(q1 - 1.4)}</g>`); }
  // wooden footbridges: plank deck, side boards, two rails
  for (const FB of [FB1, FB2]) { const A = FB.A, B = FB.B, hw = 3.6, z = 2, tp = FB.dp * hw, tq = FB.dq * hw;
    const deck = [[A[0] - tp, A[1] - tq, z], [B[0] - tp, B[1] - tq, z], [B[0] + tp, B[1] + tq, z], [A[0] + tp, A[1] + tq, z]];
    const fr = deck.slice().sort((m, n) => S(n[0], n[1])[1] - S(m[0], m[1])[1]).slice(0, 2);
    let s = poly([[fr[0][0], fr[0][1], 0], [fr[1][0], fr[1][1], 0], [fr[1][0], fr[1][1], z], [fr[0][0], fr[0][1], z]], `fill="#8a6440" ${ST}`);
    s += poly(deck, `fill="#c49a6c" ${ST}`);
    let pl = ''; for (let k = 1; k < 8; k++) { const t = k / 8, u = S(lerp(A[0], B[0], t) - tp, lerp(A[1], B[1], t) - tq, z), w2 = S(lerp(A[0], B[0], t) + tp, lerp(A[1], B[1], t) + tq, z); pl += `M${f(u[0])} ${f(u[1])}L${f(w2[0])} ${f(w2[1])}`; }
    s += `<path d="${pl}" stroke="#8a6440" stroke-width=".4"/>`;
    // the deck and the far rail lie under anyone crossing; only the near rail is in front of them
    const nsg = S(A[0] + tp, A[1] + tq)[1] + S(B[0] + tp, B[1] + tq)[1] > S(A[0] - tp, A[1] - tq)[1] + S(B[0] - tp, B[1] - tq)[1] ? 1 : -1; let near = '';
    for (const sg of [-1, 1]) { const ra = [A[0] + sg * tp, A[1] + sg * tq], rb = [B[0] + sg * tp, B[1] + sg * tq]; let r = ''; for (let k = 0; k <= 2; k++) { const t = k / 2, u = S(lerp(ra[0], rb[0], t), lerp(ra[1], rb[1], t), z), w2 = S(lerp(ra[0], rb[0], t), lerp(ra[1], rb[1], t), z + 3); r += `M${f(u[0])} ${f(u[1])}L${f(w2[0])} ${f(w2[1])}`; } const u = S(ra[0], ra[1], z + 3), w2 = S(rb[0], rb[1], z + 3); r += `M${f(u[0])} ${f(u[1])}L${f(w2[0])} ${f(w2[1])}`; const rl = `<path d="${r}" stroke="#8a6440" stroke-width=".6" stroke-linecap="round"/>`; if (sg === nsg) near = rl; else s += rl; }
    item(Math.min(...P3(deck).map(v => v[1])) - .2, `<g>${s}</g>`); item(ys(deck) + .3, `<g>${near}</g>`); }
  spots.footbridge = [FB1.v[0], FB1.v[1], 4];
  // streets cross the tributary on low decks with parapets
  for (const r of ROADS.concat(TRACKS.filter(t => t.farm))) {
    const dp = r.b[0] - r.a[0], dq = r.b[1] - r.a[1], n = Math.hypot(dp, dq), up = dp / n, uq = dq / n;
    const hit = TRIB.filter(v => segD(r, v[0], v[1]) < r.w / 2 + v[2]); if (!hit.length) continue;
    const ts = hit.map(v => (v[0] - r.a[0]) * up + (v[1] - r.a[1]) * uq), wmax = Math.max(...hit.map(v => v[2])), t0 = Math.min(...ts) - wmax - 3, t1 = Math.max(...ts) + wmax + 3;
    const hw = r.w < 12 ? r.w / 2 + 3 : r.w / 2;    // on a narrow track the bike rides at the very edge: the deck is wide enough for it
    const np = -uq * hw, nq = up * hw, A = [r.a[0] + up * t0, r.a[1] + uq * t0], B = [r.a[0] + up * t1, r.a[1] + uq * t1], z = 1.2;
    const deck = [[A[0] + np, A[1] + nq, z], [B[0] + np, B[1] + nq, z], [B[0] - np, B[1] - nq, z], [A[0] - np, A[1] - nq, z]];
    const road = r.w > 10 ? '#d1d3d4' : '#ecdfb8', wall = r.w > 10 ? '#e6e1d3' : '#c49a6c';
    let s2 = poly(deck, `fill="${road}" stroke="${shade(road, .75)}" stroke-width=".8"`), near = '';
    // the deck and the far parapet lie under anything crossing; only the near parapet is in front of it
    const sideY = sg => S(A[0] + sg * np, A[1] + sg * nq)[1] + S(B[0] + sg * np, B[1] + sg * nq)[1], nsg = sideY(1) > sideY(-1) ? 1 : -1;
    for (const sg of [1, -1]) { const e = [[A[0] + sg * np, A[1] + sg * nq], [B[0] + sg * np, B[1] + sg * nq]], w = poly([[e[0][0], e[0][1], z], [e[1][0], e[1][1], z], [e[1][0], e[1][1], z + 1.8], [e[0][0], e[0][1], z + 1.8]], `fill="${wall}" stroke="${INK}" stroke-width=".45"`); if (sg === nsg) near = w; else s2 += w; }
    item(Math.min(...P3(deck).map(v => v[1])) - .2, `<g>${s2}</g>`); item(ys(deck) + .2, `<g>${near}</g>`);
  }

  // ---------- placement: keep buildings off roads, water, hills and each other
  const OCC = [];
  const free = (p0, q0, p1, q1, m) => { m = m || 0; for (let p = p0; p <= p1 + .01; p += (p1 - p0) / 3) for (let q = q0; q <= q1 + .01; q += (q1 - q0) / 3) { if (onRoad(p, q, m) || inRiver(p, q, m + 2) || onHill(p, q, m) || inSea(p, q, 40)) return false; } return !OCC.some(o => p0 < o[2] + m && p1 > o[0] - m && q0 < o[3] + m && q1 > o[1] - m); };
  const claim = (p0, q0, p1, q1) => { OCC.push([p0, q0, p1, q1]); const it = out.items[out.items.length - 1]; if (LIVE && it && !it.fp && Math.abs(it.key - S(p0, q1)[1]) < 1.5) it.fp = [p0, q0, p1, q1]; };   // the item just made for this ground (a house, block, tower, hut) stands on it
  for (const B of [FB1, FB2]) { const ps = [B.A[0], B.B[0]], qs = [B.A[1], B.B[1]]; claim(Math.min(...ps) - 5, Math.min(...qs) - 5, Math.max(...ps) + 5, Math.max(...qs) + 5); }
  claim(0, LF.a - 4, LF.W + 6, LF.b + 4);     // the landfill
  const INCY = [850, 160, 902, 232], INCF = [847, 233, 926, 273], RECY = [748, 396, 830, 448], CMPY = [374, 62, 458, 109];   // incinerator, recycling plant, composting + digester
  for (const Y of [INCY, RECY, CMPY]) claim(Y[0] - 3, Y[1] - 3, Y[2] + 3, Y[3] + 3); claim(CMPY[0], CMPY[3], CMPY[2], CMPY[3] + 9);   // the digester stands out over the front fence
  const SHZ = [562, 96, 606, 156], SHR = [801, 78, 834, 152], SHF = [690, 171, 764, 198], SHI = OCC.length; for (const Z of [SHZ, SHR, SHF]) claim(Z[0], Z[1], Z[2], Z[3]);   // kept clear of fields for the shacks round the dump
  for (const FB of [FB1, FB2]) for (const e of [FB.A, FB.B]) claim(e[0] - 8, e[1] - 8, e[0] + 8, e[1] + 8);   // nothing built at the foot of a footbridge
  claim(198, 606, 246, 630);                  // the skip, on a paved bay off the lane
  { const i = near(RIV, 630, 466.5), w = RIV[i][2], pm = RIV[i][0]; claim(pm - w * 1.35 - 8, 450, pm + w * 1.35 + 8, 484); }
  claim(748, 598, 816, 624);   // where the beach road narrows into the footpath
  claim(548, 712, 574, 734);   // a yard where a household burns its rubbish
  const TREES = ['tree0', 'tree1', 'tree2', 'tree4', 'tree5', 'tree6'];
  function tree(p, q, s, id, ghost) { if (onRoad(p, q, 2) || inRiver(p, q, 3) || onHill(p, q, 4) || inSea(p, q, 6)) return; if (OCC.some(o => p > o[0] - 2 && p < o[2] + 2 && q > o[1] - 2 && q < o[3] + 2)) return; if (ghost || (p > 148 && p < 222 && q > 725)) { if (!id) pick(TREES); return; } const t = id || pick(TREES), k = s || R(.75, 1.05); item(S(p, q)[1], sprite(t, p, q, k), [p - 1, q - 1, p + 1, q + 1], sprBB(t, p, q, k)); }

  // ---------- buildings drawn in her manner: walls, roof, windows, outlined in ink
  function box(p0, q0, p1, q1, h, wall, sideC, roof) {
    return poly([[p0, q1, 0], [p1, q1, 0], [p1, q1, h], [p0, q1, h]], `fill="${wall}" ${ST}`) + poly([[p0, q0, 0], [p0, q1, 0], [p0, q1, h], [p0, q0, h]], `fill="${sideC}" ${ST}`) + poly([[p0, q0, h], [p1, q0, h], [p1, q1, h], [p0, q1, h]], `fill="${roof}" ${ST}`);
  }
  function win(p, q, z, w, h, face, col) {
    const a = face === 'q' ? [[p, q, z], [p + w, q, z], [p + w, q, z + h], [p, q, z + h]] : [[p, q, z], [p, q + w, z], [p, q + w, z + h], [p, q, z + h]];
    return poly(a, `fill="${col || '#95d7df'}" stroke="${INK}" stroke-width=".4"`);
  }
  const WALL = ['#f4efe4', '#fde6c4', '#f3d9a4', '#e6e1d3', '#f6d5c3', '#cfe3ef', '#d6e8c4', '#f2c9c4', '#f6e3a1', '#efe3c6'];
  const GROOF = ['#e8664a', '#c75b3f', '#a87540', '#804a46', '#783416', '#d27a4d'];
  const MROOF = ['#a7a9ac', '#8fa3b5', '#c75b3f', '#6e8fa8', '#bcbec0', '#a87540', '#b9c3c9'];
  const FROOF = ['#d1d3d4', '#bcbec0', '#e6e1d3', '#c9c2b2'];
  const DOOR = ['#783416', '#5f7f99', '#8fad84', '#a87540'];
  // a house w along p, d along q, facing a street on side S (+q), N (-q), W (-p) or E (+p); we see the S and W faces
  function house(p0, q0, w, d, face, type) {
    type = type || pick(['flat', 'flat', 'flat', 'mono', 'mono', 'mono', 'gable', 'gable']);
    const p1 = p0 + w, q1 = q0 + d, h = R(6.5, 8.5), wall = pick(WALL), side = shade(wall, .86), door = pick(DOOR);
    const fS = face === 'S' ? wall : side, fW = face === 'W' ? wall : (face === 'S' ? side : wall);
    let s = '';
    if (type === 'gable') {
      const r = R(4.6, 5.8);
      if (face === 'S' || face === 'N') {
        const qm = (q0 + q1) / 2;
        s += poly([[p0, q1, 0], [p1, q1, 0], [p1, q1, h], [p0, q1, h]], `fill="${fS}" ${ST}`) + poly([[p0, q0, 0], [p0, q1, 0], [p0, q1, h], [p0, qm, h + r], [p0, q0, h]], `fill="${side}" ${ST}`);
        s += poly([[p0 - 1, q1 + 1.1, h - .7], [p1 + 1, q1 + 1.1, h - .7], [p1 + 1, qm, h + r], [p0 - 1, qm, h + r]], `fill="${pick(GROOF)}" ${ST}`);
      } else {
        const pm = (p0 + p1) / 2;
        s += poly([[p0, q1, 0], [p1, q1, 0], [p1, q1, h], [pm, q1, h + r], [p0, q1, h]], `fill="${side}" ${ST}`) + poly([[p0, q0, 0], [p0, q1, 0], [p0, q1, h], [p0, q0, h]], `fill="${fW}" ${ST}`);
        s += poly([[p0 - 1.1, q0 - 1, h - .7], [p0 - 1.1, q1 + 1, h - .7], [pm, q1 + 1, h + r], [pm, q0 - 1, h + r]], `fill="${pick(GROOF)}" ${ST}`);
      }
    } else {
      // corner heights: flat, or a gentle single slope rising away from the street
      const r = type === 'mono' ? R(2, 3.2) : 0, z = {a: h, b: h, c: h, dd: h};        // a (p0,q0) b (p1,q0) c (p1,q1) dd (p0,q1)
      if (face === 'S') { z.a += r; z.b += r; } else if (face === 'N') { z.c += r; z.dd += r; } else if (face === 'W') { z.b += r; z.c += r; } else { z.a += r; z.dd += r; }
      s += poly([[p0, q1, 0], [p1, q1, 0], [p1, q1, z.c], [p0, q1, z.dd]], `fill="${fS}" ${ST}`) + poly([[p0, q0, 0], [p0, q1, 0], [p0, q1, z.dd], [p0, q0, z.a]], `fill="${fW}" ${ST}`);
      if (type === 'mono') {
        const o = 1, col = pick(MROOF), R4 = [[p0 - o, q0 - o, z.a], [p1 + o, q0 - o, z.b], [p1 + o, q1 + o, z.c], [p0 - o, q1 + o, z.dd]];
        s += poly(R4, `fill="${col}" ${ST}`);
        let ln = ''; const along = face === 'S' || face === 'N';
        for (let k = 1; k < 5; k++) { const t = k / 5, a = along ? S(lerp(p0, p1, t), q0 - o, z.a) : S(p0 - o, lerp(q0, q1, t), z.a), b = along ? S(lerp(p0, p1, t), q1 + o, z.c) : S(p1 + o, lerp(q0, q1, t), z.c); ln += `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`; }
        s += `<path d="${ln}" stroke="${shade(col, .78)}" stroke-width=".4"/>`;
      } else {
        const col = pick(FROOF);
        s += poly([[p0, q0, h], [p1, q0, h], [p1, q1, h], [p0, q1, h]], `fill="${col}" ${ST}`) + poly([[p0 + 1.1, q0 + 1.1, h], [p1 - 1.1, q0 + 1.1, h], [p1 - 1.1, q1 - 1.1, h], [p0 + 1.1, q1 - 1.1, h]], `fill="${shade(col, .9)}" stroke="${INK}" stroke-width=".3"`);
        if (rnd() < .35) { const [x, y] = S(p0 + w * .7, q0 + d * .35, h); s += `<rect x="${f(x - 1.8)}" y="${f(y - 4)}" width="3.6" height="4" fill="${pick(['#231f20', '#6eaada', '#f4f1ea'])}" stroke="${INK}" stroke-width=".35"/><ellipse cx="${f(x)}" cy="${f(y - 4)}" rx="1.8" ry=".7" fill="#808285" stroke="${INK}" stroke-width=".3"/>`; }
      }
    }
    // door on the street side when we can see it; windows on both faces we see
    if (face === 'S') s += win(p0 + w * .58, q1, 0, w * .14, h * .62, 'q', door) + win(p0 + w * .16, q1, h * .35, w * .22, h * .32, 'q') + win(p0 + w * .8, q1, h * .35, w * .1, h * .32, 'q');
    else s += win(p0 + w * .22, q1, h * .35, w * .2, h * .32, 'q') + win(p0 + w * .62, q1, h * .35, w * .2, h * .32, 'q');
    if (face === 'W') s += win(p0, q0 + d * .55, 0, d * .14, h * .62, 'p', door) + win(p0, q0 + d * .15, h * .35, d * .22, h * .32, 'p') + win(p0, q0 + d * .8, h * .35, d * .1, h * .32, 'p');
    else s += win(p0, q0 + d * .35, h * .35, d * .3, h * .3, 'p');
    if (ghostH) { OCC.push([p0, q0, p1, q1]); return; }     // drawn nowhere, but its draws and its ground are kept so nothing else moves
    item(S(p0, q1)[1], `<g>${s}</g>`);
    claim(p0, q0, p1, q1);
  }
  let ghostH = false;
  // rows: along p facing S or N, along q facing W or E
  function rowP(p0, p1, qa, d, face, treeChance) {
    let p = p0 + R(1, 3);
    while (p < p1 - 12) {
      const w = Math.min(R(14, 20), p1 - p); if (w < 12) break;
      if (rnd() < (treeChance || .08)) { tree(p + w / 2, qa + d / 2, R(.7, .85), null, ghostH); p += w * .7; continue; }
      if (free(p, qa, p + w, qa + d, 1)) house(p, qa, w, d, face);
      p += w + R(3, 6);
    }
  }
  function rowQ(q0, q1, pa, d, face) {
    let q = q0 + R(1, 3);
    while (q < q1 - 12) {
      const l = Math.min(R(14, 19), q1 - q); if (l < 12) break;
      if (free(pa, q, pa + d, q + l, 1)) house(pa, q, d, l, face);
      q += l + R(3, 5);
    }
  }
  // a block: houses down the cross streets at its ends, then along the streets in front and behind
  function block(p0, p1, q0, q1, o) {
    o = o || {}; const D = 13;
    if (o.W) rowQ(q0 + 1, q1 - 1, p0 + 1.5, D, 'W');
    if (o.E) rowQ(q0 + 1, q1 - 1, p1 - 1.5 - D, D, 'E');
    const a = p0 + (o.W ? D + 4 : 1), b = p1 - (o.E ? D + 4 : 1);
    if (o.N) rowP(a, b, q0 + 1.5, D, 'N', .12);
    if (o.S) rowP(a, b, q1 - 1.5 - D, D, 'S');
    gardens(a + 4, q0 + D + 6, b - 4, q1 - D - 6, Math.round((b - a) * (q1 - q0) / 2200));
  }
  function gardens(p0, q0, p1, q1, n) { for (let i = 0; i < n; i++) tree(R(p0, p1), R(q0, q1), R(.65, .85), null, ghostH); }
  const SHOPC = ['#f6a542', '#8fad84', '#de4e2b', '#6eaada', '#e2d792', '#b797b5'];
  let shopI = 0;
  function shop(p0, q0, w, d, h) {
    const p1 = p0 + w, q1 = q0 + d, wall = pick(['#e6e1d3', '#f4efe4', '#fde6c4', '#dfe8e6']);
    let s = box(p0, q0, p1, q1, h, wall, shade(wall, .86), '#bcbec0') + win(p0 + w * .1, q1, 0, w * .45, h * .55, 'q') + win(p0 + w * .64, q1, 0, w * .2, h * .6, 'q', '#783416') + win(p0 + w * .2, q1, h * .7, w * .6, h * .18, 'q', '#f4f1ea');
    s += poly([[p0, q1, h * .66], [p1, q1, h * .66], [p1, q1 + 5, h * .45], [p0, q1 + 5, h * .45]], `fill="${SHOPC[shopI++ % SHOPC.length]}" stroke="${INK}" stroke-width=".45"`);
    item(ys([[p0, q1 + 5]]), `<g>${s}</g>`);
    claim(p0, q0, p1, q1);
  }
  function shopRow(p0, p1, qFront) { for (let p = p0 + 2; p < p1 - 16; p += R(19, 22)) shop(p, qFront - 13, 17, 12, R(8, 11)); }

  // ---------- the business district in the left corner, drawn more freely (Ed's fifth notes): three tall towers of different
  // shapes and crowns round a plaza, then her own towers, a domed hall and mid-rise blocks with gaps, trees and squares between,
  // stepping down to low flats, terraced town houses and villas in gardens before the ordinary houses
  const prism = (p0, q0, p1, q1, z0, z1, wall, side, roof) => poly([[p0, q1, z0], [p1, q1, z0], [p1, q1, z1], [p0, q1, z1]], `fill="${wall}" ${ST}`) + poly([[p0, q0, z0], [p0, q1, z0], [p0, q1, z1], [p0, q0, z1]], `fill="${side}" ${ST}`) + (roof ? poly([[p0, q0, z1], [p1, q0, z1], [p1, q1, z1], [p0, q1, z1]], `fill="${roof}" ${ST}`) : '');
  const qd = a => 'M' + pts(P3(a)) + 'Z';
  // windows on the two faces we see: her slots, ribbon bands, tall strips, or a glass curtain wall
  function facade(p0, q0, p1, q1, z0, z1, kind, fh, col) {
    const w = p1 - p0, d = q1 - q0, nf = Math.max(1, Math.floor((z1 - z0 - 1) / fh));
    let A = '', B = '', L = '';
    const fq = (pa, pb, za, zb) => { A += qd([[pa, q1, za], [pb, q1, za], [pb, q1, zb], [pa, q1, zb]]); };
    const fp = (qa, qb, za, zb) => { B += qd([[p0, qa, za], [p0, qb, za], [p0, qb, zb], [p0, qa, zb]]); };
    if (kind === 'curtain') {
      fq(p0 + .8, p1 - .8, z0 + .8, z1 - .8); fp(q0 + .8, q1 - .8, z0 + .8, z1 - .8);
      for (let k = 1; k <= nf; k++) { const z = z0 + k * fh; if (z < z1 - 1) L += 'M' + pts(P3([[p0, q0 + .8, z], [p0, q1, z], [p1 - .8, q1, z]])); }
      for (let x = p0 + 4.5; x < p1 - 2; x += 4.5) L += 'M' + pts(P3([[x, q1, z0 + .8], [x, q1, z1 - .8]]));
      for (let y = q0 + 4.5; y < q1 - 2; y += 4.5) L += 'M' + pts(P3([[p0, y, z0 + .8], [p0, y, z1 - .8]]));
    } else if (kind === 'band') {
      for (let k = 0; k < nf; k++) { const z = z0 + k * fh + fh * .3, h = fh * .44; fq(p0 + 1.4, p1 - 1.4, z, z + h); fp(q0 + 1.4, q1 - 1.4, z, z + h); }
    } else if (kind === 'strip') {
      for (let x = p0 + 2.4; x < p1 - 3; x += 4.6) fq(x, x + 2, z0 + 2.4, z1 - 2);
      for (let y = q0 + 2.4; y < q1 - 3; y += 4.6) fp(y, y + 2, z0 + 2.4, z1 - 2);
      for (let k = 1; k < nf; k++) { const z = z0 + k * fh; L += 'M' + pts(P3([[p0, q0 + 1, z], [p0, q1, z], [p1 - 1, q1, z]])); }
    } else {   // her windows: short horizontal slots, two or three columns a face
      const nc = Math.max(2, Math.round(w / 11)), cw = w / nc, sw = Math.min(5.6, cw * .62), nd = Math.max(2, Math.round(d / 11)), dw = d / nd, sd = Math.min(5.6, dw * .62);
      for (let k = 0; k < nf; k++) { const z = z0 + k * fh + fh * .36, h = Math.min(2.8, fh * .42);
        for (let j = 0; j < nc; j++) { const a = p0 + cw * j + (cw - sw) / 2; fq(a, a + sw, z, z + h); }
        for (let j = 0; j < nd; j++) { const a = q0 + dw * j + (dw - sd) / 2; fp(a, a + sd, z, z + h); } }
    }
    const sw2 = kind === 'curtain' ? .55 : .45;
    return `<path d="${A}" fill="${col}" stroke="${INK}" stroke-width="${sw2}" stroke-linejoin="round"/><path d="${B}" fill="${shade(col, .86)}" stroke="${INK}" stroke-width="${sw2}" stroke-linejoin="round"/>` + (L ? `<path d="${L}" fill="none" stroke="${INK}" stroke-width=".3" opacity=".5"/>` : '');
  }
  const mast = (x, y, h, cross) => `<path d="M${f(x)} ${f(y)}V${f(y - h)}" stroke="${INK}" stroke-width=".8"/>` + (cross ? `<path d="M${f(x - 2.6)} ${f(y - h + 3)}H${f(x + 2.6)}M${f(x - 1.7)} ${f(y - h + 6)}H${f(x + 1.7)}" stroke="${INK}" stroke-width=".7"/>` : '');
  function crown(kind, p0, q0, p1, q1, z, wall, side, roof) {
    const w = p1 - p0, d = q1 - q0, pc = (p0 + p1) / 2, qc = (q0 + q1) / 2; let s = '';
    if (kind === 'pyr') {        // her hipped cap, two windows in it, a mast with cross-bars
      const ph = Math.min(w, d) * .5, a0 = pc - w * .2, a1 = pc + w * .2, b0 = qc - d * .2, b1 = qc + d * .2, zt = z + ph;
      s += poly([[p0, q1, z], [p1, q1, z], [a1, b1, zt], [a0, b1, zt]], `fill="${wall}" ${ST}`) + poly([[p0, q0, z], [p0, q1, z], [a0, b1, zt], [a0, b0, zt]], `fill="${side}" ${ST}`) + poly([[a0, b0, zt], [a1, b0, zt], [a1, b1, zt], [a0, b1, zt]], `fill="${roof}" ${ST}`);
      const at = (t, u) => [lerp(lerp(p0, p1, u), lerp(a0, a1, u), t), lerp(q1, b1, t), z + ph * t];
      let wd = ''; for (const [u0, u1] of [[.2, .44], [.56, .8]]) wd += qd([at(.28, u0), at(.28, u1), at(.6, u1), at(.6, u0)]);
      s += `<path d="${wd}" fill="#95d7df" stroke="${INK}" stroke-width=".45"/>`;
      const [x, y] = S(pc, qc, zt); s += mast(x, y, 16, true);
    } else if (kind === 'spire') {
      const ph = Math.max(w, d) * .95, zt = z + ph;
      s += poly([[p0, q1, z], [p1, q1, z], [pc, qc, zt]], `fill="${wall}" ${ST}`) + poly([[p0, q0, z], [p0, q1, z], [pc, qc, zt]], `fill="${side}" ${ST}`);
      const [x, y] = S(pc, qc, zt); s += mast(x, y, 14);
    } else if (kind === 'wedge') {   // a sloping glass roof rising to the back
      const sl = w * .6;
      s += poly([[p0, q0, z], [p1, q0, z + sl], [p1, q1, z + sl], [p0, q1, z]], `fill="#a9cbd8" ${ST}`) + poly([[p0, q1, z], [p1, q1, z], [p1, q1, z + sl]], `fill="${wall}" ${ST}`);
      let ln = ''; for (let k = 1; k < 6; k++) { const t = k / 6; ln += 'M' + pts(P3([[lerp(p0, p1, t), q0, z + sl * t], [lerp(p0, p1, t), q1, z + sl * t]])); }
      s += `<path d="${ln}" stroke="${INK}" stroke-width=".3" opacity=".6"/>`;
    } else if (kind === 'garden') {  // a roof garden: planters and small trees
      s += poly([[p0 + 2, q0 + 2, z], [p1 - 2, q0 + 2, z], [p1 - 2, q1 - 2, z], [p0 + 2, q1 - 2, z]], `fill="#a9cf80" stroke="#6f9a4a" stroke-width=".6"`);
      for (const [u, v] of [[.25, .35], [.7, .3], [.45, .72]]) s += sprite(pick(['tree0', 'tree2', 'tree4']), lerp(p0, p1, u), lerp(q0, q1, v), .5, z);
    } else if (kind === 'tank') {    // low flats: a water tank on legs
      const [x, y] = S(p0 + w * .3, q0 + d * .4, z);
      s += `<path d="M${f(x - 2.4)} ${f(y)}v-3M${f(x + 2.4)} ${f(y)}v-3" stroke="${INK}" stroke-width=".5"/><rect x="${f(x - 3.4)}" y="${f(y - 7.4)}" width="6.8" height="4.6" rx="1" fill="#6eaada" stroke="${INK}" stroke-width=".45"/>`;
    } else {                         // rooftop plant, and a dish if asked
      s += prism(pc - w * .22, qc - d * .2, pc + w * .12, qc + d * .14, z, z + 4, '#bcbec0', '#a7a9ac', '#d1d3d4');
      const [x, y] = S(pc + w * .2, qc - d * .1, z);
      if (kind === 'dish') s += `<path d="M${f(x)} ${f(y)}v-4" stroke="${INK}" stroke-width=".6"/><ellipse cx="${f(x)}" cy="${f(y - 6)}" rx="3.6" ry="2.2" transform="rotate(-28 ${f(x)} ${f(y - 6)})" fill="#f4f1ea" stroke="${INK}" stroke-width=".5"/>`;
      else s += mast(x, y, 10);
    }
    return s;
  }
  // a tower: tiers stack up and step in (step = [left, back, right, front] insets), the crown on the last one
  function tower(o) {
    let {p0, q0, p1, q1} = o, z = 0, s = '';
    o.hs.forEach((h, i) => {
      if (i) { const k = o.step || [4, 4, 4, 4]; p0 += k[0]; q0 += k[1]; p1 -= k[2]; q1 -= k[3]; }
      s += prism(p0, q0, p1, q1, z, z + h, o.wall, o.side, o.roof || '#bcbec0') + facade(p0, q0, p1, q1, z, z + h, o.win, o.fh || 6, o.wc || '#95d7df');
      if (o.rails) for (let k = 1; k * (o.fh || 6) < h - 1; k++) { const zz = z + k * (o.fh || 6) + .3; s += `<path d="M${pts(P3([[p0 + .8, q1 + 1, zz], [p1 - .8, q1 + 1, zz]]))}" stroke="${INK}" stroke-width=".5"/>`; }
      z += h;
    });
    s += o.crown === 'hip' ? hip(p0, q0, p1, q1, z, Math.min(p1 - p0, q1 - q0) * .34, o.rc || '#e8664a') : crown(o.crown, p0, q0, p1, q1, z, o.wall, o.side, o.roof || '#bcbec0');
    item(S(o.p0, o.q1)[1], `<g>${s}</g>`); claim(o.p0, o.q0, o.p1, o.q1);
  }
  // a round tower with ribbon windows
  function rotunda(pc, qc, r, h, fh, wall) {
    const [x, y] = S(pc, qc), yt = y - h, ry = r * K, body = `M${f(x - r)} ${f(yt)}V${f(y)}A${f(r)} ${f(ry)} 0 0 0 ${f(x + r)} ${f(y)}V${f(yt)}Z`;
    let s = `<path d="${body}" fill="${wall}" ${ST}/>`, b = '';
    for (let z = fh * .32; z < h - 2; z += fh) { const y0 = y - z, y1 = y0 - fh * .44; b += `M${f(x - r)} ${f(y0)}A${f(r)} ${f(ry)} 0 0 0 ${f(x + r)} ${f(y0)}V${f(y1)}A${f(r)} ${f(ry)} 0 0 1 ${f(x - r)} ${f(y1)}Z`; }
    s += `<path d="${b}" fill="#95d7df" stroke="${INK}" stroke-width=".4"/>`;
    let m = ''; for (const t of [-1.05, -.6, -.2, .2, .6, 1.05]) { const dx = r * Math.sin(t), dy = ry * Math.cos(t); m += `M${f(x + dx)} ${f(y + dy)}V${f(yt + dy)}`; }
    s += `<path d="${m}" stroke="${INK}" stroke-width=".35" opacity=".45"/><path d="${body}" fill="url(#cyl)"/>`;
    s += `<ellipse cx="${f(x)}" cy="${f(yt)}" rx="${f(r)}" ry="${f(ry)}" fill="#d1d3d4" ${ST}/>`;
    const r2 = r * .5, h2 = 7;
    s += `<path d="M${f(x - r2)} ${f(yt - h2)}V${f(yt)}A${f(r2)} ${f(r2 * K)} 0 0 0 ${f(x + r2)} ${f(yt)}V${f(yt - h2)}Z" fill="${shade(wall, .92)}" ${ST}/><ellipse cx="${f(x)}" cy="${f(yt - h2)}" rx="${f(r2)}" ry="${f(r2 * K)}" fill="#bcbec0" ${ST}/>` + mast(x, yt - h2, 20);
    item(y + ry, `<g>${s}</g>`); claim(pc - r, qc - r, pc + r, qc + r);
  }
  // a domed hall with a portico and a square in front
  function hall(p0, q0, w, d, h) {
    const p1 = p0 + w, q1 = q0 + d, wall = '#f4efe4', side = '#ddd3bf';
    let s = prism(p0, q0, p1, q1, 0, h, wall, side, '#e6e1d3'), A = '', B = '';
    for (let x = p0 + 3; x < p1 - 4; x += 6.5) for (const z of [2.2, h * .56]) A += qd([[x, q1, z], [x + 2.6, q1, z], [x + 2.6, q1, z + h * .3], [x, q1, z + h * .3]]);
    for (let y = q0 + 3; y < q1 - 4; y += 6.5) for (const z of [2.2, h * .56]) B += qd([[p0, y, z], [p0, y + 2.6, z], [p0, y + 2.6, z + h * .3], [p0, y, z + h * .3]]);
    s += `<path d="${A}" fill="#95d7df" stroke="${INK}" stroke-width=".4"/><path d="${B}" fill="${shade('#95d7df', .86)}" stroke="${INK}" stroke-width=".4"/>`;
    // drum and dome
    const qc = (q0 + q1) / 2, pm = (p0 + p1) / 2, [x, y] = S(pm, qc, h), r = Math.min(w, d) * .3, ry = r * K, hd = 6;
    s += `<path d="M${f(x - r)} ${f(y - hd)}V${f(y)}A${f(r)} ${f(ry)} 0 0 0 ${f(x + r)} ${f(y)}V${f(y - hd)}Z" fill="${wall}" ${ST}/>`;
    let dw = ''; for (const t of [-.9, -.3, .3, .9]) { const dx = r * Math.sin(t), dy = ry * Math.cos(t); dw += `M${f(x + dx - .8)} ${f(y + dy - 1.5)}h1.6v-3h-1.6Z`; }
    s += `<path d="${dw}" fill="#95d7df" stroke="${INK}" stroke-width=".35"/>`;
    s += `<path d="M${f(x - r)} ${f(y - hd)}A${f(r)} ${f(r * .92)} 0 0 1 ${f(x + r)} ${f(y - hd)}A${f(r)} ${f(ry)} 0 0 1 ${f(x - r)} ${f(y - hd)}Z" fill="#8fad84" ${ST}/>`;
    s += `<path d="M${f(x - r * .45)} ${f(y - hd - r * .55)}Q${f(x - r * .2)} ${f(y - hd - r * .9)} ${f(x + r * .05)} ${f(y - hd - r * .92)}" fill="none" stroke="#fff" stroke-width=".7" opacity=".6"/>`;
    s += `<rect x="${f(x - 1.6)}" y="${f(y - hd - r * .92 - 3.4)}" width="3.2" height="3.4" fill="${wall}" stroke="${INK}" stroke-width=".45"/>` + mast(x, y - hd - r * .92 - 3.4, 5);
    // the portico: steps, columns and a pediment in front of the door
    const pa = pm - w * .2, pb = pm + w * .2, qf = q1 + 6, hp = h * .78;
    s += poly([[pa - 1, q1, 0], [pb + 1, q1, 0], [pb + 1, qf + 1.5, 0], [pa - 1, qf + 1.5, 0]], `fill="#e6e1d3" ${ST}`) + win(pm - 2.2, q1, 0, 4.4, 7, 'q', '#783416');
    let col = ''; for (let k = 0; k <= 4; k++) { const xx = lerp(pa + 1, pb - 1, k / 4); col += 'M' + pts(P3([[xx, qf, 0], [xx, qf, hp]])); }
    s += `<path d="${col}" stroke="${INK}" stroke-width="2.2"/><path d="${col}" stroke="#f4f1ea" stroke-width="1.2"/>`;
    s += prism(pa, q1, pb, qf, hp, hp + 2, wall, side, '#e6e1d3');
    s += poly([[pa, qf, hp + 2], [pm, qf, hp + 7], [pm, q1, hp + 7], [pa, q1, hp + 2]], `fill="#bcbec0" ${ST}`) + poly([[pa, qf, hp + 2], [pb, qf, hp + 2], [pm, qf, hp + 7]], `fill="${wall}" ${ST}`);
    item(S(p0, qf)[1], `<g>${s}</g>`); claim(p0, q0, p1, qf + 2);
  }
  // her towers from the figure, larger now, standing among the others (anchored at the front corner of the base)
  const SPW = {towers: [40.3, 45.6], towerA: [20.2, 21], towerC: [18.4, 15.8]};
  const herTower = (id, p, q, sc, mir) => { put(id, p, q, sc, 0, null, mir); const [w, d] = SPW[id]; claim(p - (mir ? w * sc : 0), q - d * sc, p + (mir ? 0 : w * sc), q); };
  const plaza = (p0, q0, p1, q1) => { out.ground.push(poly([[p0, q0], [p1, q0], [p1, q1], [p0, q1]], `fill="#e6e1d3" stroke="#c2b59b" stroke-width=".8"`)); let ln = ''; for (let p = p0 + 6; p < p1; p += 6) ln += 'M' + pts(P3([[p, q0], [p, q1]])); out.ground.push(`<path d="${ln}" stroke="#d6cbb0" stroke-width=".4"/>`); };
  const fountain = (p, q, r) => { const [x, y] = S(p, q); out.ground.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * K)}" fill="#8cd3ea" stroke="#fff" stroke-width="1.4"/><ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * K)}" fill="none" stroke="#939598" stroke-width=".5"/>`); item(y, `<path d="M${f(x)} ${f(y)}v-6M${f(x - 2)} ${f(y - 1)}q2-6 4 0" fill="none" stroke="#6eaada" stroke-width=".8" stroke-linecap="round"/>`); claim(p - r * .8, q - r * .8, p + r * .8, q + r * .8); };
  const T0 = {wall: '#d1d3d4', side: '#bcbec0', roof: '#a7a9ac'};

  // the core: a glass tower with a spire, her pyramid-topped tower made big, a round tower, round a plaza with a fountain
  plaza(72, 66, 128, 150); fountain(104, 104, 12);
  [[80, 76], [122, 74], [84, 142], [122, 140], [100, 132], [16, 70], [30, 64]].forEach(v => tree(v[0], v[1], .8));
  tower({p0: 10, q0: 12, p1: 52, q1: 52, hs: [150, 26], step: [6, 6, 6, 6], win: 'curtain', fh: 6, wall: '#cfe6ee', side: '#a9cbd8', roof: '#bcbec0', wc: '#95d7df', crown: 'spire'});
  tower(Object.assign({p0: 80, q0: 16, p1: 116, q1: 52, hs: [132], win: 'slot', fh: 7.5, crown: 'pyr'}, T0));
  rotunda(44, 126, 20, 104, 6, '#f4efe4');
  // behind it: a tower with a sloping glass roof, her group of towers, a stepped block and a low arcade with a roof garden
  tower({p0: 154, q0: 10, p1: 190, q1: 46, hs: [112], win: 'band', fh: 6, wall: '#f3d9a4', side: '#dcc08a', crown: 'wedge'});
  herTower('towers', 226, 86, 1.3);
  tower({p0: 256, q0: 104, p1: 298, q1: 150, hs: [34, 20, 14], step: [8, 0, 0, 8], win: 'band', fh: 6, wall: '#cfe3ef', side: '#b3c9d6', crown: 'garden'});
  tower({p0: 158, q0: 108, p1: 208, q1: 148, hs: [16], win: 'strip', fh: 8, wall: '#e6e1d3', side: '#cfc6b2', crown: 'garden'});
  gardens(214, 96, 250, 150, 5);
  // mid-rise toward the town street: her tall tower, offices with strips and bands, flats with balconies, trees between
  herTower('towerA', 16, 220, 1.5);
  tower({p0: 74, q0: 180, p1: 112, q1: 214, hs: [78], win: 'strip', fh: 6, wall: '#e6e1d3', side: '#cfc6b2', crown: 'dish'});
  tower({p0: 62, q0: 238, p1: 120, q1: 270, hs: [30, 12], step: [0, 0, 14, 6], win: 'band', fh: 6, wall: '#f6d5c3', side: '#ddb6a4', crown: 'plant'});
  tower({p0: 8, q0: 248, p1: 46, q1: 276, hs: [30], win: 'slot', fh: 6, wall: '#f6e7cc', side: '#e0cba6', crown: 'tank', rails: 1});
  tower({p0: 14, q0: 298, p1: 60, q1: 322, hs: [22], win: 'slot', fh: 5.5, wall: '#f1cdbd', side: '#d9ad9a', crown: 'tank', rails: 1});
  tower({p0: 80, q0: 294, p1: 122, q1: 320, hs: [17], win: 'slot', fh: 5.5, wall: '#dfe8e6', side: '#c3cfcc', crown: 'hip', rc: '#c75b3f', rails: 1});
  gardens(10, 180, 60, 214, 3); gardens(50, 276, 126, 292, 3);
  // the town hall with its dome and square, her small tower, a mid-rise block, flats
  hall(160, 184, 58, 38, 18);
  plaza(160, 230, 218, 262); [[166, 256], [212, 256], [190, 258]].forEach(v => tree(v[0], v[1], .75));
  herTower('towerC', 248, 214, 1.6);
  tower({p0: 236, q0: 238, p1: 294, q1: 268, hs: [40], win: 'slot', fh: 6.5, wall: '#d6e8c4', side: '#bccfab', crown: 'plant'});
  tower({p0: 160, q0: 290, p1: 206, q1: 322, hs: [20], win: 'slot', fh: 5.5, wall: '#f6e7cc', side: '#e0cba6', crown: 'tank', rails: 1});
  tower({p0: 228, q0: 296, p1: 266, q1: 322, hs: [15], win: 'slot', fh: 5, wall: '#f2c9c4', side: '#d9ada8', crown: 'hip', rc: '#a87540', rails: 1});
  gardens(270, 280, 296, 326, 2); gardens(222, 178, 244, 226, 2);
  spots.cbd = [100, 110, 60];

  // ---------- in between: low flats and terraced town houses (her Town drawings), then villas in gardens
  const VWALL = ['#f4f1ea', '#fde6c4', '#f6e3a1', '#f4efe4', '#f6d5c3'], VROOF = ['#e8664a', '#c75b3f', '#d27a4d', '#a87540', '#804a46'];
  function hip(p0, q0, p1, q1, z, rr, col) {   // hipped roof, ridge along the longer side
    const o = 1.2, a0 = p0 - o, a1 = p1 + o, b0 = q0 - o, b1 = q1 + o, w = a1 - a0, d = b1 - b0;
    if (w >= d) { const qm = (b0 + b1) / 2, e = d / 2; return poly([[a0, b1, z], [a1, b1, z], [a1 - e, qm, z + rr], [a0 + e, qm, z + rr]], `fill="${col}" ${ST}`) + poly([[a0, b0, z], [a0, b1, z], [a0 + e, qm, z + rr]], `fill="${shade(col, .85)}" ${ST}`); }
    const pm = (a0 + a1) / 2, e = w / 2;
    return poly([[a0, b0, z], [a0, b1, z], [pm, b1 - e, z + rr], [pm, b0 + e, z + rr]], `fill="${shade(col, .85)}" ${ST}`) + poly([[a0, b1, z], [a1, b1, z], [pm, b1 - e, z + rr]], `fill="${col}" ${ST}`);
  }
  // a villa: two storeys under a hipped roof, a wing with a roof terrace, a pool, a drive, trees, a clipped hedge
  function villa(p0, q0, w, d, face) {
    const p1 = p0 + w, q1 = q0 + d, wall = pick(VWALL), side = shade(wall, .86), roof = pick(VROOF);
    out.fields.push(poly([[p0, q0], [p1, q0], [p1, q1], [p0, q1]], `fill="#b2d68b" stroke="#8db866" stroke-width=".8"`));
    const hp0 = p0 + w * R(.16, .22), hq0 = q0 + d * R(.18, .24), hw = w * R(.5, .56), hd = d * R(.32, .36), hp1 = hp0 + hw, hq1 = hq0 + hd, h = 14;
    // drive to the street, pool in front
    const dp0 = p1 - w * .17, dp1 = p1 - w * .05;
    out.fields.push(poly(face === 'N' ? [[dp0, q0], [dp1, q0], [dp1, hq0 + 3], [dp0, hq0 + 3]] : [[dp0, hq0 + 3], [dp1, hq0 + 3], [dp1, q1], [dp0, q1]], `fill="#e6e1d3" stroke="#c2b59b" stroke-width=".6"`));
    const pp0 = p0 + w * .1, pp1 = p0 + w * .4, pq0 = q1 - d * .24, pq1 = q1 - d * .08;
    out.fields.push(poly([[pp0 - 2, pq0 - 2], [pp1 + 2, pq0 - 2], [pp1 + 2, pq1 + 2], [pp0 - 2, pq1 + 2]], `fill="#efe9dc"`) + poly([[pp0, pq0], [pp1, pq0], [pp1, pq1], [pp0, pq1]], `fill="#8cd3ea" stroke="#5fb3d4" stroke-width=".6"`));
    // hedges round the plot
    const HS = 'stroke="#6f9a4a" stroke-width=".35" stroke-linejoin="round"', hg0 = (a0, b0, a1, b1) => item(S(a0, b1)[1] - .05, `<g>${poly([[a0, b1, 0], [a1, b1, 0], [a1, b1, 1.8], [a0, b1, 1.8]], `fill="#8cbf5f" ${HS}`)}${poly([[a0, b0, 0], [a0, b1, 0], [a0, b1, 1.8], [a0, b0, 1.8]], `fill="#7fb355" ${HS}`)}${poly([[a0, b0, 1.8], [a1, b0, 1.8], [a1, b1, 1.8], [a0, b1, 1.8]], `fill="#a3d073" ${HS}`)}</g>`, [a0, b0, a1, b1]);
    // a long hedge goes in short lengths, each sorted by its own front corner, so a lorry going by is never behind the far end of it
    const hg = (a0, b0, a1, b1) => { const al = a1 - a0 >= b1 - b0, n = Math.max(1, Math.ceil((al ? a1 - a0 : b1 - b0) / 5)); for (let i = 0; i < n; i++) { if (al) hg0(a0 + (a1 - a0) * i / n, b0, a0 + (a1 - a0) * (i + 1) / n, b1); else hg0(a0, b0 + (b1 - b0) * i / n, a1, b0 + (b1 - b0) * (i + 1) / n); } };
    hg(p0, q0, p1, q0 + 1.6); hg(p1 - 1.6, q0 + 1.6, p1, q1);
    // the house
    let s = prism(hp0, hq0, hp1, hq1, 0, h, wall, side, null) + hip(hp0, hq0, hp1, hq1, h, 6, roof), A = '', B = '';
    for (let x = hp0 + 2.4; x < hp1 - 3; x += 5.6) for (const z of [2.2, 8.2]) if (!(z < 5 && Math.abs(x + 1.3 - (hp0 + hw * .42)) < 3)) A += qd([[x, hq1, z], [x + 2.6, hq1, z], [x + 2.6, hq1, z + 3], [x, hq1, z + 3]]);
    for (let y = hq0 + 2.4; y < hq1 - 3; y += 5.6) for (const z of [2.2, 8.2]) B += qd([[hp0, y, z], [hp0, y + 2.6, z], [hp0, y + 2.6, z + 3], [hp0, y, z + 3]]);
    s += `<path d="${A}" fill="#95d7df" stroke="${INK}" stroke-width=".4"/><path d="${B}" fill="${shade('#95d7df', .86)}" stroke="${INK}" stroke-width=".4"/>` + win(hp0 + hw * .42 - 1.6, hq1, 0, 3.2, 5.6, 'q', pick(DOOR));
    item(S(hp0, hq1)[1], `<g>${s}</g>`);
    // a one-storey wing in front at the right, with a railed roof terrace
    const wp0 = hp1 - hw * .4, wq1 = hq1 + d * .16;
    let g = prism(wp0, hq1, hp1, wq1, 0, 6.5, wall, side, '#e6e1d3') + win(wp0 + 1.6, wq1, .4, (hp1 - wp0) - 3.2, 4.4, 'q') + `<path d="M${pts(P3([[wp0 + .5, wq1 - .5, 8.4], [hp1 - .5, wq1 - .5, 8.4]]))}M${pts(P3([[wp0 + .5, hq1 + .5, 8.4], [wp0 + .5, wq1 - .5, 8.4]]))}" stroke="${INK}" stroke-width=".55" fill="none"/>`;
    item(S(wp0, wq1)[1], `<g>${g}</g>`);
    hg(p0, q0 + 1.6, p0 + 1.6, q1); hg(p0, q1 - 1.6, p1, q1);
    // trees in the garden, one car on the drive
    [[p0 + 5, q0 + 6], [p0 + 6, q0 + d * .55], [p1 - w * .3, q0 + 5], [p1 - 5, q1 - d * .3]].forEach(v => item(S(v[0], v[1])[1], sprite(pick(['tree0', 'tree1', 'tree2', 'tree4', 'tree6']), v[0], v[1], R(.8, 1.05))));
    if (rnd() < .6) { const c = pick(['#6eaada', '#de4e2b', '#f4f1ea', '#231f20', '#8fad84']); if (face === 'S') vehicle(dp0 + .5, q1 - 14, 'q', 11, 6, 4, c, '#95d7df', 5, 'car'); }
    claim(p0, q0, p1, q1);
  }
  const TWALL = ['#f4f1ea', '#fde6c4', '#f6d5c3', '#cfe3ef', '#f6e3a1', '#d6e8c4', '#f2c9c4'];
  // terraced town houses facing the street (S): gable ends to the street, each its own colour and height
  function terrace(p0, q0, n, d) {
    const U = []; let p = p0;
    for (let i = 0; i < n; i++) { const uw = R(9, 11); U.push([p, p + uw, R(10.5, 14.5), pick(TWALL), pick(['#e8664a', '#c75b3f', '#d27a4d', '#e8664a', '#a87540'])]); p += uw; }
    const q1 = q0 + d; let s = '';
    for (let i = n - 1; i >= 0; i--) {
      const [a, b, h, wall, roof] = U[i], m = (a + b) / 2, r = (b - a) * .42, u = b - a;
      s += poly([[a, q0, 0], [a, q1, 0], [a, q1, h], [a, q0, h]], `fill="${shade(wall, .86)}" ${ST}`);
      s += poly([[a, q1, 0], [b, q1, 0], [b, q1, h], [m, q1, h + r], [a, q1, h]], `fill="${wall}" ${ST}`);
      s += poly([[a - .7, q0 - .6, h - .4], [a - .7, q1 + .8, h - .4], [m, q1 + .8, h + r], [m, q0 - .6, h + r]], `fill="${roof}" ${ST}`);
      s += win(a + u * .14, q1, 0, u * .24, h * .4, 'q', pick(DOOR)) + win(a + u * .52, q1, h * .14, u * .32, h * .24, 'q') + win(a + u * .2, q1, h * .58, u * .26, h * .22, 'q') + win(a + u * .56, q1, h * .58, u * .26, h * .22, 'q');
    }
    item(S(p0, q1)[1], `<g>${s}</g>`); claim(p0, q0, p, q1);
    return p;
  }
  // nearest the offices: low flats along the town street, terraces along the main road, a small green between
  tower({p0: 8, q0: 354, p1: 58, q1: 378, hs: [17], win: 'slot', fh: 5.5, wall: '#f6e7cc', side: '#e0cba6', crown: 'hip', rc: '#e8664a', rails: 1});
  tower({p0: 74, q0: 356, p1: 122, q1: 376, hs: [12], win: 'slot', fh: 5, wall: '#f4f1ea', side: '#ddd3bf', crown: 'hip', rc: '#d27a4d'});
  terrace(6, 430, 5, 14); terrace(70, 432, 5, 13);
  terrace(30, 394, 4, 13);
  gardens(8, 380, 30, 426, 2); gardens(80, 384, 124, 426, 4);
  // villas in gardens in the next block
  villa(150, 352, 46, 48, 'N'); villa(202, 350, 50, 46, 'N'); villa(258, 352, 38, 44, 'N');
  villa(152, 408, 44, 44, 'S'); villa(206, 404, 46, 48, 'S'); villa(258, 410, 38, 42, 'S');

  // ---------- houses: beyond the main road, down to the front edge
  shopRow(318, 456, 451);
  // market stalls in the square behind the shops
  function stall(p, q, i) {
    const w = 12, d = 7, c = SHOPC[i % SHOPC.length], fq = q + d + 2.6, pole = (pp, qq, z) => line([[pp, qq, 0], [pp, qq, z]], `stroke="${INK}" stroke-width=".7"`);
    let s = pole(p + .4, q - .6, 11) + prism(p, q, p + w, q + d, 0, 3.4, '#c49a6c', '#a97c50', '#dcc29a');
    for (let k = 0; k < 5; k++) { const [x, y] = S(p + 1.4 + k * (w - 2.6) / 5, q + R(2.5, d - 1.5), 3.4); s += `<ellipse cx="${f(x + 1)}" cy="${f(y - .7)}" rx="1.5" ry="1" fill="${pick(['#de4e2b', '#f6a542', '#8fbf5a', '#e2d792', '#6eaada', '#b797b5'])}" stroke="${INK}" stroke-width=".3"/>`; }
    s += pole(p + .4, fq, 8.4) + pole(p + w - .4, fq, 8.4);
    s += poly([[p - 1, q - 1, 11], [p + w + 1, q - 1, 11], [p + w + 1, fq, 8.4], [p - 1, fq, 8.4]], `fill="${c}" stroke="${INK}" stroke-width=".45"`);
    for (let k = 1; k < 7; k += 2) { const a = p - 1 + (w + 2) * k / 7, b = p - 1 + (w + 2) * (k + 1) / 7; s += poly([[a, q - 1, 11], [b, q - 1, 11], [b, fq, 8.4], [a, fq, 8.4]], `fill="#fff" opacity=".5"`); }
    s += poly([[p - 1, fq, 8.4], [p + w + 1, fq, 8.4], [p + w + 1, fq, 7.2], [p - 1, fq, 7.2]], `fill="${shade(c, .85)}" stroke="${INK}" stroke-width=".4"`);
    item(S(p - 1, fq)[1], `<g>${s}</g>`); claim(p - 1, q - 1, p + w + 1, fq);
  }
  out.ground.push(poly([[322, 354], [452, 354], [452, 430], [322, 430]], `fill="#e6e1d3" stroke="#c2b59b" stroke-width=".8"`));
  [328, 345, 362, 379, 396, 413].forEach((p, i) => { stall(p, 360, i); stall(p, 390, i + 3); });
  put('bins', 438, 420, .8); claim(426, 408, 452, 424); spots.market = [372, 402, 6];
  put('litterbits', 380, 414, .5); put('litterbits', 340, 416, .42); put('bagbits', 402, 416, .45);
  // school and its pitch
  out.fields.push(poly([[488, 360], [568, 360], [568, 412], [488, 412]], `fill="#9fcf7f" stroke="#fff" stroke-width=".9"`));
  { const a = S(528, 360), b = S(528, 412); out.fields.push(`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="#fff" stroke-width=".8"/>`); }
  claim(488, 360, 568, 412);
  item(ys([[540, 448]]), `<g>${box(486, 426, 540, 448, 11, '#f4efe4', '#ddd3bf', '#a87540')}${win(492, 448, 4, 6, 4, 'q')}${win(504, 448, 4, 6, 4, 'q')}${win(516, 448, 4, 6, 4, 'q')}${win(528, 448, 0, 5, 7, 'q', '#783416')}</g>`); claim(486, 426, 540, 448);
  // south of the main road: backs to the road, doors on the lane
  // (the houses behind the landfill went in Ed's notes of 18 Dec 2026: the landfill's own yard is there now, drawn in the round 7 block)
  ghostH = true; block(2, 129, 485, 570, {E: 1, N: 1}); ghostH = false; block(147, 299, 485, 589, {W: 1, E: 1, N: 1, S: 1}); block(319, 455, 485, 589, {W: 1, E: 1, N: 1, S: 1}); block(472, 560, 485, 589, {W: 1, N: 1, S: 1});
  out.ground.push(poly([[200, 606], [244, 606], [244, 628], [200, 628]], `fill="#d1d3d4" stroke="#939598" stroke-width=".8"`)); put('skip', 220, 626, .62); spots.skip = [220, 618, 6];
  // the houses spread on toward the front edge and the settlement by the river
  block(178, 299, 605, 682, {E: 1, N: 1, S: 1}); block(178, 299, 698, 758, {E: 1, N: 1});
  for (let p = 6; p < 124; p += R(9, 12)) tree(p, R(578, 586), R(.8, 1), null, p > 40);     // a belt of trees along the lane opposite the landfill (in front of its yard since 18 Dec 2026, none)
  for (let q = 612; q < 754; q += R(9, 12)) { const p = R(152, 170); tree(p, q, R(.8, 1), null, q > 726); }    // and along the street beside it (none where the study team works)
  block(318, 402, 605, 682, {W: 1, N: 1, S: 1}); block(318, 402, 698, 758, {W: 1, N: 1});

  // ---------- farmland under the hills, from the business district to the river: smallholder plots, homesteads, paddies
  function hut(p, q, r, h) {
    const [x, y] = S(p, q), ry = r * K * Math.SQRT2 * .72, rx = r;
    let s = `<path d="M${f(x - rx)} ${f(y)}A${f(rx)} ${f(ry)} 0 0 0 ${f(x + rx)} ${f(y)}V${f(y - h)}A${f(rx)} ${f(ry)} 0 0 1 ${f(x - rx)} ${f(y - h)}Z" fill="#e0c9a6" ${ST}/>`;
    s += `<rect x="${f(x - 1.4)}" y="${f(y - 4.2 + ry * .9)}" width="2.8" height="4.2" fill="#5a3f28"/>`;
    const R2 = r * 1.3, ry2 = ry * 1.3, top = y - h - r * 1.25;
    s += `<path d="M${f(x - R2)} ${f(y - h + 1)}A${f(R2)} ${f(ry2)} 0 0 0 ${f(x + R2)} ${f(y - h + 1)}L${f(x)} ${f(top)}Z" fill="#d9b26a" ${ST}/>`;
    s += `<path d="M${f(x - R2 * .5)} ${f(y - h + 1 + ry2 * .8)}L${f(x)} ${f(top)}M${f(x + R2 * .45)} ${f(y - h + 1 + ry2 * .85)}L${f(x)} ${f(top)}M${f(x)} ${f(y - h + 1 + ry2)}L${f(x)} ${f(top)}" stroke="#a98a4a" stroke-width=".5"/>`;
    item(y + ry, `<g>${s}</g>`, [p - r, q - r, p + r, q + r], [x - R2, top, x + R2, y + ry]); claim(p - r, q - r, p + r, q + r);
  }
  function banana(p, q, s) {
    const [x, y] = S(p, q); s = s || 1;
    let d = `<path d="M${f(x)} ${f(y)}V${f(y - 7 * s)}" stroke="#8a6440" stroke-width="${f(1.3 * s)}"/>`;
    for (const a of [-150, -110, -70, -30, -90]) { const t = a * Math.PI / 180, ex = x + Math.cos(t) * 7 * s, ey = y - 7 * s + Math.sin(t) * 5 * s; d += `<path d="M${f(x)} ${f(y - 7 * s)}Q${f((x + ex) / 2 + 1.5 * s)} ${f((y - 7 * s + ey) / 2 - 2.5 * s)} ${f(ex)} ${f(ey)}Q${f((x + ex) / 2 - 1 * s)} ${f((y - 7 * s + ey) / 2 + 1.2 * s)} ${f(x)} ${f(y - 7 * s)}Z" fill="#8fbf5a" stroke="${INK}" stroke-width=".4"/>`; }
    item(y, `<g>${d}</g>`, [p - 1, q - 1, p + 1, q + 1], [x - 7 * s, y - 15 * s, x + 7 * s, y]);
  }
  function goat(p, q, col) { const [x, y] = S(p, q); item(y, `<g><path d="M${f(x - 2.2)} ${f(y)}v-2.2M${f(x + 1.8)} ${f(y)}v-2.2" stroke="${INK}" stroke-width=".55"/><ellipse cx="${f(x)}" cy="${f(y - 3)}" rx="3" ry="1.6" fill="${col}" stroke="${INK}" stroke-width=".45"/><circle cx="${f(x + 3)}" cy="${f(y - 4.4)}" r="1.1" fill="${col}" stroke="${INK}" stroke-width=".45"/></g>`); }
  // ---------- open dump upstream, at the foot of the left-hand hills beside the river (Ed's spot A)
  const DU = {pc: 706, qc: 124, rp: 88, rq: 33};   // three times the area it had (Ed, 18 Dec)
  const inDump = (p, q, m) => Math.hypot((p - DU.pc) / (DU.rp + (m || 0)), (q - DU.qc) / (DU.rq + (m || 0))) < 1;
  { const rim = []; for (let j = 0; j < 40; j++) { const t = j / 40 * Math.PI * 2, w = 1 + .08 * Math.sin(3 * t + 1) + .05 * Math.cos(5 * t); rim.push([DU.pc + Math.cos(t) * DU.rp * w, DU.qc + Math.sin(t) * DU.rq * w]); }
    out.fields.push(`<path d="${curve(rim.map(v => S(v[0], v[1])), true)}" fill="#cbbd9c" stroke="#a8977a" stroke-width=".8"/>`);
    let sp = ''; for (let i = 0; i < 70; i++) { const t = R(0, Math.PI * 2), d = Math.sqrt(rnd()) * .95, [x, y] = S(DU.pc + Math.cos(t) * DU.rp * d, DU.qc + Math.sin(t) * DU.rq * d); sp += `<rect x="${f(x)}" y="${f(y)}" width="${f(R(.8, 1.8))}" height="${f(R(.6, 1.2))}" fill="${pick(['#ffffff', '#95d7df', '#f6a542', '#de4e2b', '#58595b', '#edc721', '#2f9e53'])}"/>`; }
    out.fields.push(sp); }
  claim(DU.pc - DU.rp - 4, DU.qc - DU.rq - 4, DU.pc + DU.rp + 4, DU.qc + DU.rq + 4);
  const HUTS = [[436, 192, 6, 6], [452, 180, 4.5, 5], [416, 184, 4, 4.5], [604, 280, 6, 6], [618, 270, 4.5, 5], [590, 104, 5.5, 6], [578, 148, 4, 4.5], [420, 268, 5.5, 5.5], [760, 352, 5.5, 5.5]];
  const nearHut = (p, q) => HUTS.some(h => Math.hypot(h[0] - p, h[1] - q) < 20);
  const fieldOK = cor => { const c0 = [(cor[0][0] + cor[2][0]) / 2, (cor[0][1] + cor[2][1]) / 2], smp = cor.concat([c0], cor.map((v, i) => [(v[0] + cor[(i + 1) % 4][0]) / 2, (v[1] + cor[(i + 1) % 4][1]) / 2]));
    return !smp.some(v => onHill(v[0], v[1], 1) || inRiver(v[0], v[1], 3) || onRoad(v[0], v[1], .5) || inSea(v[0], v[1], 30) || OCC.some(o => v[0] > o[0] && v[0] < o[2] && v[1] > o[1] && v[1] < o[3])) && !nearHut(c0[0], c0[1]); };
  [[320, 14, 458, 159, 5, 5], [469, 14, 800, 159, 11, 5], [320, 171, 458, 328, 5, 6], [469, 171, 730, 328, 9, 6]].forEach(z => plots(z[0], z[1], z[2], z[3], z[4], z[5], cor => !fieldOK(cor)));
  // the far bank: rice paddies by the river, small plots down to the main road
  const paddies = plots(722, 232, 836, 332, 3, 3, cor => !fieldOK(cor));
  paddies.forEach(cor => { out.fields.push(poly(cor, `fill="#bfe0cf" stroke="#9db27c" stroke-width="1.2" stroke-linejoin="round"`)); let s = ''; for (let i = 0; i < 9; i++) { const u = R(.15, .85), v = R(.15, .85), p = lerp(lerp(cor[0][0], cor[1][0], u), lerp(cor[3][0], cor[2][0], u), v), q = lerp(lerp(cor[0][1], cor[1][1], u), lerp(cor[3][1], cor[2][1], u), v), [x, y] = S(p, q); s += `M${f(x - 1)} ${f(y)}l-.5-2.5M${f(x)} ${f(y)}v-3M${f(x + 1)} ${f(y)}l.5-2.5`; } out.fields.push(`<path d="${s}" stroke="#5d8a4c" stroke-width=".5" stroke-linecap="round"/>`); });
  plots(722, 342, 872, 452, 4, 3, cor => !fieldOK(cor));
  HUTS.forEach(v => hut(v[0], v[1], v[2], v[3]));
  [[446, 204], [426, 198], [458, 194], [594, 292], [628, 282], [604, 114], [596, 152], [410, 260], [432, 276], [748, 346], [772, 360]].forEach(v => banana(v[0], v[1], R(.8, 1)));
  [[640, 236, '#f4efe4'], [652, 242, '#a97c50'], [648, 230, '#f4efe4'], [662, 234, '#5a3f28'], [630, 244, '#f4efe4']].forEach(v => goat(v[0], v[1], v[2]));
  put('pdman', 420, 150, .55); put('pkman', 610, 196, .55); put('pdman', 650, 250, .55); put('pkman', 780, 300, .55);
  spots.field = [470, 250, 6];

  // ---------- trees: along the river, on the plain, in the valley
  RIV.forEach((v, i) => { if (i < 30 || i % 4 || i > RIV.length - 60) return; for (const sg of [-1, 1]) { const a = RIV[Math.max(0, i - 2)], b = RIV[Math.min(RIV.length - 1, i + 2)], dp = b[0] - a[0], dq = b[1] - a[1], n = Math.hypot(dp, dq); if (rnd() < .45) tree(v[0] - sg * dq / n * (v[2] + R(5, 10)), v[1] + sg * dp / n * (v[2] + R(5, 10)), R(.6, .8)); } });
  for (let i = 0; i < 12; i++) { const p = R(330, 740), q = R(60, 330); if (!nearHut(p, q)) tree(p, q, R(.6, .8)); }
  TRIB.forEach((v, i) => { if (i % 6 || i < 8 || i > TRIB.length - 10) return; const sg = rnd() < .5 ? -1 : 1; tree(v[0] + sg * (v[2] + R(5, 8)), v[1] + R(-4, 4), R(.55, .7)); });
  for (let i = 0; i < 10; i++) tree(R(780, 960), R(150, 230), R(.7, .9));
  for (let i = 0; i < 9; i++) { const p = R(848, 930), q = R(236, 316); tree(p, q, R(.7, .9), undefined, p > INCF[0] - 5 && p < INCF[2] + 5 && q < INCF[3] + 5); }

  // ---------- the beachfront: road, hotels, palms, a beach bar and the beach itself
  function hotel(p0, q0, w, d, fl, wall, acc) {
    const h = fl * 6.2, p1 = p0 + w, q1 = q0 + d;
    let s = box(p0, q0, p1, q1, h, wall, shade(wall, .86), '#e6e1d3');
    for (let k = 0; k < fl; k++) { const z = 1.6 + k * 6.2; for (let j = 0; j < Math.floor(w / 6); j++) s += win(p0 + 1.6 + j * 6, q1, z, 3.4, 3, 'q'); for (let j = 0; j < Math.floor(d / 6); j++) s += win(p0, q0 + 1.6 + j * 6, z, 3.4, 3, 'p'); if (k) s += poly([[p0, q1, z - .6], [p1, q1, z - .6], [p1, q1 + 1.6, z - .6], [p0, q1 + 1.6, z - .6]], `fill="${acc}" stroke="${INK}" stroke-width=".35"`); }
    s += poly([[p0, q0, h], [p1, q0, h], [p1, q1, h], [p0, q1, h]], `fill="#d1d3d4" ${ST}`) + poly([[p0 + 1.5, q0 + 1.5, h], [p1 - 1.5, q0 + 1.5, h], [p1 - 1.5, q1 - 1.5, h], [p0 + 1.5, q1 - 1.5, h]], `fill="#e6e1d3" stroke="${INK}" stroke-width=".3"`);
    item(S(p0, q1)[1], `<g>${s}</g>`); claim(p0, q0, p1, q1);
  }
  function palm(p, q, s) {
    s = s || 1; const lean = R(-3, 4), [x, y] = S(p, q), tx = x + lean * s, ty = y - R(13, 16) * s;
    let d = `<path d="M${f(x)} ${f(y)}Q${f(x - 1 * s)} ${f(y - 9 * s)} ${f(tx)} ${f(ty)}" fill="none" stroke="${INK}" stroke-width="${f(2.4 * s)}" stroke-linecap="round"/><path d="M${f(x)} ${f(y)}Q${f(x - 1 * s)} ${f(y - 9 * s)} ${f(tx)} ${f(ty)}" fill="none" stroke="#a97c50" stroke-width="${f(1.3 * s)}" stroke-linecap="round"/>`;
    for (const a of [-170, -135, -95, -55, -15, 160]) { const t = a * Math.PI / 180, ex = tx + Math.cos(t) * 11 * s, ey = ty + Math.sin(t) * 5 * s + 4 * s; d += `<path d="M${f(tx)} ${f(ty)}Q${f((tx + ex) / 2)} ${f(Math.min(ty, ey) - 4 * s)} ${f(ex)} ${f(ey)}Q${f((tx + ex) / 2)} ${f(Math.min(ty, ey) + .5 * s)} ${f(tx)} ${f(ty)}Z" fill="#6fae5a" stroke="${INK}" stroke-width=".45"/>`; }
    item(y, `<g>${d}</g>`, [p - 1, q - 1, p + 1, q + 1], [Math.min(x, tx - 11 * s), ty - 9 * s, Math.max(x, tx + 11 * s), y]);
  }
  // hotels on the land side of the beach road
  const roadAt = t => [lerp(962, 806, t), lerp(336, 592, t)], landN = [-.854, -.521];
  [[.1, 26, 20, 5, '#f4f1ea', '#6eaada'], [.27, 22, 18, 4, '#fde6c4', '#f6a542'], [.66, 24, 18, 4, '#f4f1ea', '#de4e2b'], [.84, 20, 16, 3, '#dfe8e6', '#8fad84']].forEach(v => {
    const [p, q] = roadAt(v[0]), pc = p + landN[0] * 30, qc = q + landN[1] * 30;
    hotel(pc - v[1] / 2, qc - v[2] / 2, v[1], v[2], v[3], v[4], v[5]);
  });
  // a pool in front of one hotel
  { const [p, q] = roadAt(.42), pc = p + landN[0] * 26, qc = q + landN[1] * 26; out.ground.push(poly([[pc - 12, qc - 7], [pc + 12, qc - 7], [pc + 12, qc + 7], [pc - 12, qc + 7]], `fill="#8cd3ea" stroke="#fff" stroke-width="1.4"`)); claim(pc - 13, qc - 8, pc + 13, qc + 8); }
  // palms along the road
  for (let t = .05; t < 1; t += .15) { const [p, q] = roadAt(t + R(-.02, .02)); palm(p - landN[0] * 12, q - landN[1] * 12, R(.85, 1.05)); }
  for (const t of [.2, .55, .78]) { const [p, q] = roadAt(t); palm(p + landN[0] * 14, q + landN[1] * 14, R(.8, 1)); }
  // umbrellas and sunbeds on the sand
  function umbrella(p, q, col) {
    const [x, y] = S(p, q);
    let s = `<path d="M${f(x)} ${f(y)}V${f(y - 11)}" stroke="${INK}" stroke-width=".8"/>`;
    s += `<path d="M${f(x - 8)} ${f(y - 9.5)}Q${f(x)} ${f(y - 18)} ${f(x + 8)} ${f(y - 9.5)}Q${f(x)} ${f(y - 11.5)} ${f(x - 8)} ${f(y - 9.5)}Z" fill="${col}" stroke="${INK}" stroke-width=".6"/>`;
    s += `<path d="M${f(x - 2.6)} ${f(y - 10.4)}Q${f(x)} ${f(y - 17.4)} ${f(x + 2.6)} ${f(y - 10.4)}Z" fill="#fff" opacity=".9"/>`;
    s += poly([[p + 2, q + 3, .8], [p + 10, q + 3, .8], [p + 10, q + 6, 1.6], [p + 2, q + 6, 1.6]], `fill="#f4f1ea" stroke="${INK}" stroke-width=".4"`);
    item(y + 1, `<g>${s}</g>`);
  }
  const UMB = ['#de4e2b', '#6eaada', '#f6a542', '#8fad84', '#e2d792'];
  for (let t = .08, i = 0; t < .92; t += .07, i++) { const [p, q] = roadAt(t), m = 20 + (i % 2) * 8; umbrella(p - landN[0] * m, q - landN[1] * m, UMB[i % UMB.length]); }
  // beach bar
  { const [p, q] = roadAt(.5), pc = p - landN[0] * 16, qc = q - landN[1] * 16; stall(pc, qc, 3); }
  if (!LIVE) [[.2, 'pdman'], [.38, 'plman'], [.58, 'pkman'], [.76, 'pdman']].forEach(v => { const [p, q] = roadAt(v[0]); put(v[1], p - landN[0] * 34, q - landN[1] * 34, .55); });
  // swimmers
  if (!LIVE) { let s = ''; [[905, 470], [930, 452], [880, 520], [960, 430]].forEach(v => { const [x, y] = S(v[0] + 14, v[1] + 12); s += `<circle cx="${f(x)}" cy="${f(y - 1.5)}" r="1.6" fill="#f4efe4" stroke="${INK}" stroke-width=".5"/><path d="M${f(x - 4)} ${f(y)}q2-1.2 4 0t4 0" fill="none" stroke="#fff" stroke-width=".6"/>`; }); out.top.push(s); }
  spots.beach = [880, 520, 0];

  // ---------- the waste plants, each on its own site (Ed's fifth notes): the incinerator under the right-hand hills by the
  // river, the recycling plant and its sorting yard by the main road over the bridge; composting and the digester sit beside
  // the open dump
  const yard = (Y, fill) => { const [p0, q0, p1, q1] = Y; out.ground.push(poly([[p0, q0], [p1, q0], [p1, q1], [p0, q1]], `fill="${fill}" stroke="#b4a39c" stroke-width=".8"`)); out.ground.push(line([[p0 - 2, q1 + 2], [p0 - 2, q0 - 2], [p1 + 2, q0 - 2], [p1 + 2, q1 + 2], [p0 - 2, q1 + 2]], `stroke="#808285" stroke-width=".8" stroke-dasharray="2 1.5"`)); };
  // the incinerator, drawn bigger, in its own fenced yard
  yard(INCY, '#dcdad3');
  out.ground.push(poly([[INCF[0], INCF[1]], [INCF[2], INCF[1]], [INCF[2], INCF[3]], [INCF[0], INCF[3]]], `fill="#d1d3d4" stroke="#939598" stroke-width=".8"`));
  put('inc', 858, 226, 1.35, 0, LIVE ? S(902, 232)[1] : null);
  spots.inc = [878, 206, 30];
  // the recycling plant, its sorting yard beside it: bales of sorted material, rejects piled up and burned
  yard(RECY, '#dcdad3');
  out.ground.push(poly([[798, 400], [826, 400], [826, 444], [798, 444]], `fill="#d6cbb0" stroke="#b4a39c" stroke-width=".6"`));
  out.ground.push(poly([[762, 446], [776, 446], [776, 456], [762, 456]], `fill="#d1d3d4"`));
  put('rec', 754, 440, 1.1, 0, LIVE ? S(830, 448)[1] : null);
  { const BC = ['#6eaada', '#f4f1ea', '#c49a6c', '#8fad84', '#de4e2b', '#f6a542'];
    let s = ''; [[808, 402, 0], [814, 402, 0], [820, 402, 0], [808, 407, 0], [814, 407, 0], [811, 404.5, 4], [817, 404.5, 4]].forEach((v, i) => { const c = BC[i % BC.length]; s += prism(v[0], v[1], v[0] + 5.4, v[1] + 4.6, v[2], v[2] + 4, c, shade(c, .84), shade(c, 1.12)) + `<path d="M${pts(P3([[v[0] + 1.8, v[1] + 4.6, v[2]], [v[0] + 1.8, v[1] + 4.6, v[2] + 4]]))}M${pts(P3([[v[0] + 3.6, v[1] + 4.6, v[2]], [v[0] + 3.6, v[1] + 4.6, v[2] + 4]]))}" stroke="${INK}" stroke-width=".35"/>`; });
    item(S(808, 411.6)[1], `<g>${s}</g>`); }
  put('recycle', 818, 420, .42);
  put('pileB', 800, 432, .6, 0, LIVE ? S(830, 448)[1] - .6 : null); put('pileA', 808, 422, .48);   // the rejects heap, like its fire, behind the plant's far end
  spots.rec = [776, 420, 16];
  spots.rejects = [804, 426, 6];
  // composting and the anaerobic digester, tucked between the hills on the far side of the open dump
  { const [p0, q0, p1, q1] = CMPY;
    out.fields.push(poly([[p0, q0], [p1, q0], [p1, q1], [p0, q1]], `fill="#d6cbb0" stroke="#b4a39c" stroke-width=".8"`) + line([[p0 - 2, q1 + 2], [p0 - 2, q0 - 2], [p1 + 2, q0 - 2], [p1 + 2, q1 + 2], [p0 - 2, q1 + 2]], `stroke="#808285" stroke-width=".8" stroke-dasharray="2 1.5"`));
    put('comp', 389, 108, 1.12, 0, LIVE ? S(436, 118)[1] : null);   // sorted by the digester's front, so a lorry behind it stays behind it
    spots.comp = [416, 84, 14]; }
  spots.plants = spots.inc;

  // ---------- the landfill, cut by the front-left edge so the section shows
  { const {a, b, W, w, sw} = LF;
    const clipPts = [S(0, a), S(W, a), S(W, b), S(0, b), S(0, b - sw, -w), S(0, a + sw, -w)];
    LFCLIP = `<clipPath id="lfclip"><polygon points="${pts(clipPts)}"/></clipPath>`;
    let g = poly([[0, a, 0], [W, a, 0], [W - sw, a + sw, -w], [0, a + sw, -w]], `fill="#c9b9a7" ${ST}`);
    g += poly([[W, a, 0], [W, b, 0], [W - sw, b - sw, -w], [W - sw, a + sw, -w]], `fill="#b8a795" ${ST}`);
    g += poly([[0, a + sw, -w], [W - sw, a + sw, -w], [W - sw, b - sw, -w], [0, b - sw, -w]], `fill="#a3a5a7" ${ST}`);
    // older cells capped with soil at the back, the working face in front heaped with waste
    g += poly([[0, a + sw, -w], [W - sw, a + sw, -w], [W - sw, 652, -w], [0, 652, -w]], `fill="#cdb98f" ${ST}`);
    { let t = ''; for (let i = 0; i < 14; i++) { const [x, y] = S(R(6, W - sw - 6), R(a + sw + 4, 648), -w); t += `M${f(x)} ${f(y)}l-1-3M${f(x)} ${f(y)}l.3-3.6M${f(x)} ${f(y)}l1.3-2.6`; } g += `<path d="${t}" stroke="#7d9a52" stroke-width=".6" stroke-linecap="round"/>`; }
    const heaps = []; for (let i = 0; i < 16; i++) heaps.push([R(8, W - sw - 10), R(662, b - sw - 4), R(.6, 1.05), pick(['pileA', 'pileB'])]);
    heaps.sort((m, n) => S(m[0], m[1])[1] - S(n[0], n[1])[1]).forEach(h => { g += sprite(h[3], h[0], h[1], h[2], -w); });
    g += sprite('litterbits', 50, 700, .6, -w) + sprite('bagbits', 80, 690, .5, -w);
    out.pit.push(`<g clip-path="url(#lfclip)">${g}</g>` + poly([[0, a], [W, a], [W, b], [0, b]], `fill="none" stroke="${INK}" stroke-width=".9"`));
    // fence along the rim, a tipping pad off the cross street
    out.ground.push(line([[2, a - 3], [W + 3, a - 3], [W + 3, b + 2]], `stroke="#808285" stroke-width=".8" stroke-dasharray="2 1.5"`));
    out.ground.push(poly([[W + 3, 664], [131, 664], [131, 690], [W + 3, 690]], `fill="#d1d3d4" stroke="#939598" stroke-width=".8"`));
    spots.landfill = [50, 680, 0]; }

  // ---------- informal settlement between the lane and the river
  const HROOF = ['#a7a9ac', '#a97c50', '#bcbec0', '#808285', '#c49a6c', '#939598', '#6e8fa8'];
  for (let i = 0; i < 150; i++) {
    const p = R(404, 760), q = R(606, 756);
    const w = R(10, 15), d = R(8, 11), h = R(5.5, 7.5);
    if (!free(p, q, p + w, q + d, .5) || inSea(p, q, 30)) continue;
    let s = box(p, q, p + w, q + d, h, pick(['#d6cbb0', '#e0d6bd', '#cbbfa3', '#d9c7a6']), '#b4a39c', pick(HROOF));
    let ln = ''; for (let k = 1; k < 4; k++) { const a = S(p + w * k / 4, q, h), b = S(p + w * k / 4, q + d, h); ln += `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`; }
    s += `<path d="${ln}" stroke="${INK}" stroke-width=".3" opacity=".55"/>` + win(p + w * .55, q + d, 0, w * .2, h * .6, 'q', '#5a3f28');
    item(ys([[p + w, q + d]]), `<g>${s}</g>`); claim(p, q, p + w, q + d);
  }

  // ---------- informal dumping on the river bank by the mouth
  put('dump', 664, 730, 1); put('pileB', 688, 724, .75); claim(634, 704, 708, 754); spots.dump2 = [682, 714, 14];
  // ---------- the open dump upstream: heaps of her waste piles, litter, pickers, a flatbed tipping
  // (its heaps were drawn here until 18 Dec; their random draws are kept so that everything drawn after stays where it was.
  // The dump itself, a mound with the pickers' store at its foot, is drawn after the round 7 block, from its own stream.)
  for (let i = 0; i < 62; i++) { R(0, 1); rnd(); R(0, 1); pick([0, 1, 2]); }
  // pickers' shacks on the near side of the dump, between it and the hills
  OCC.splice(SHI, 3); claim(583, 97, 598, 112); claim(572, 141, 585, 155);   // the huts
  for (const [Z, N] of [[SHZ, 6], [SHR, 2], [SHF, 4]]) for (let i = 0, n = 0; i < 400 && n < N; i++) {
    const w = R(8, 11), d = R(7, 9), h = R(4.8, 6.5), p = R(Z[0], Z[2] - w), q = R(Z[1], Z[3] - d);
    if (!free(p, q, p + w, q + d, 2.2) || inDump(p + w / 2, q + d / 2, 4) || inRiver(p + w / 2, q + d / 2, 7)) continue;
    let sh = box(p, q, p + w, q + d, h, pick(['#d6cbb0', '#e0d6bd', '#cbbfa3', '#a97c50']), '#b4a39c', pick(HROOF));
    let ln = ''; for (let k = 1; k < 4; k++) { const a = S(p + w * k / 4, q, h), b = S(p + w * k / 4, q + d, h); ln += `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`; }
    sh += `<path d="${ln}" stroke="${INK}" stroke-width=".3" opacity=".55"/>` + win(p + w * .55, q + d, 0, w * .22, h * .6, 'q', '#5a3f28');
    item(ys([[p + w, q + d]]), `<g>${sh}</g>`); claim(p, q, p + w, q + d); n++;
  }
  put('bagbits', 700, 150, .45); put('litterbits', 806, 150, .4);

  // ---------- reeds where the river meets the sea
  for (let i = 0; i < 46; i++) { const t = R(0, 1), p = 730 + t * 70 + R(-20, 20), q = 650 + t * 70 + R(-18, 18); if (inRiver(p, q, -1) || inSea(p, q, -2) || onRoad(p, q, 1)) continue; const [x, y] = S(p, q); out.top.push(`<path d="M${f(x)} ${f(y)}l-1.2-4M${f(x)} ${f(y)}l.3-5M${f(x)} ${f(y)}l1.5-3.6" stroke="#5d8a4c" stroke-width=".7" stroke-linecap="round"/>`); }

  // ---------- vehicles in her manner: raised bodies, wheels showing, cabs with windows (the live page uses the rigged 3D models)
  // local frame: u from the back (0) to the front (L), v from the far side (0) to the near side (W); we see the near side, the back and the tops
  function vehicle(p, q, along, L, W, H, body, cab, cabL, kind) {
    kind = kind || (L < 13 ? 'car' : 'flat');
    const X = along === 'p' ? (u, v, z) => [p + u, q + v, z] : (u, v, z) => [p + W - v, q + L - u, z];
    const face = (a, fill, at) => poly(a.map(v => X(v[0], v[1], v[2])), `fill="${fill}" ${at || ST}`);
    const blk = (u0, u1, v0, v1, z0, z1, c, sl) => { const zf = z1 - (sl || 0); return face([[u0, v1, z0], [u1, v1, z0], [u1, v1, zf], [u0, v1, z1]], c) + face([[u0, v0, z0], [u0, v1, z0], [u0, v1, z1], [u0, v0, z1]], shade(c, .86)) + face([[u0, v0, z1], [u1, v0, zf], [u1, v1, zf], [u0, v1, z1]], shade(c, 1.12)); };
    const wheel = u => { const r = kind === 'car' ? 1.3 : 1.8, a = [], b = []; for (let k = 0; k < 12; k++) { const t = k / 12 * Math.PI * 2; a.push([u + Math.cos(t) * r, W + .2, r + Math.sin(t) * r]); b.push([u + Math.cos(t) * r * .4, W + .3, r + Math.sin(t) * r * .4]); } return face(a, INK, '') + face(b, '#a7a9ac', ''); };
    const pane = (u0, u1, z0, z1, c) => face([[u0, W, z0], [u1, W, z0], [u1, W, z1], [u0, W, z1]], c || '#95d7df', `stroke="${INK}" stroke-width=".35"`);
    let s = '';
    if (kind === 'bus') {
      s += blk(0, L, .3, W - .3, 1.2, H, body, 1.2) + pane(2, L - 4, H * .5, H * .82) + face([[L - 3, W, 1.3], [L - 1.2, W, 1.3], [L - 1.2, W, H * .82], [L - 3, W, H * .82]], '#4d5a63', `stroke="${INK}" stroke-width=".35"`);
      let ln = ''; for (let u = 2 + (L - 6) / 6; u < L - 4.5; u += (L - 6) / 6) ln += 'M' + pts(P3([X(u, W, H * .5), X(u, W, H * .82)]));
      s += `<path d="${ln}" stroke="${INK}" stroke-width=".35"/>` + face([[0, W, H * .35], [L, W, H * .35 - .01], [L, W, H * .4], [0, W, H * .4]], '#fff', '') + wheel(L * .2) + wheel(L * .78);
    } else if (kind === 'car') {
      s += blk(0, L, .4, W - .4, .9, 3.2, body) + blk(L * .22, L * .7, .9, W - .9, 3.2, 5.2, '#bfe3ea', .8) + face([[L * .22, .9, 5.2], [L * .7, .9, 4.4], [L * .7, W - .9, 4.4], [L * .22, W - .9, 5.2]], body) + wheel(L * .2) + wheel(L * .78);
    } else {   // flatbed: cab in front, an open tray with low sides behind, a load of waste on it
      s += blk(L - cabL, L, .3, W - .3, 1.3, H + 3, cab, 1.4) + pane(L - cabL + 1, L - 1.2, H + .2, H + 2) + blk(0, L - cabL - .6, 0, W, 1.3, 3.6, body) + face([[.6, .6, 3.6], [L - cabL - 1.2, .6, 3.6], [L - cabL - 1.2, W - .6, 3.6], [.6, W - .6, 3.6]], shade(body, .7), '') + wheel(L * .2) + wheel(L * .8);
      if (kind === 'flat') { const [pp, qq] = X((L - cabL) * .45, W * .55); s += sprite('pileA', pp, qq, .34, 3.2); }
    }
    AUD.push(['veh', p, q]);
    item(S(...X(0, W, 0))[1], `<g>${s}</g>`);
  }
  // her dust cart from the figure, wheels added; it runs along q as drawn, along p when mirrored
  function dustcart(p, q, mir) {
    const sp = SP.sprites.truck, [x, y] = S(p, q), k = F * .6;
    const wh = [[391.6, 445.6], [418.3, 444.6]].map(v => `<circle cx="${v[0]}" cy="${v[1]}" r="2.9" fill="${INK}"/><circle cx="${v[0]}" cy="${v[1]}" r="1.1" fill="#a7a9ac"/>`).join('');
    item(y + 1, `<g transform="translate(${f(x)} ${f(y)}) scale(${f(mir ? -k : k)} ${f(k)}) translate(${-sp.ax} ${-sp.ay})">${sp.svg}${wh}</g>`); AUD.push(['truck', p, q]);
  }
  const car = (p, q, along, col) => vehicle(p, q, along, 11, 6, 4, col, '#95d7df', 5, 'car');
  if (!LIVE) {
  vehicle(220, 458, 'p', 34, 8, 9, '#de4e2b', '#de4e2b', 2, 'bus');      // bus
  car(84, 458.5, 'p', '#6eaada'); car(400, 460.5, 'p', '#f6a542'); car(740, 466, 'p', '#bcbec0'); car(132, 380, 'q', '#808285'); car(790, 471, 'p', '#de4e2b');
  dustcart(116, 598, true);                                      // dust cart on the lane to the landfill
  dustcart(842, 254);                                            // and one on the road from the incinerator
  vehicle(480, 591.5, 'p', 22, 9, 5, '#d9a53a', '#d9a53a', 7);   // mustard flatbed on the lane by the settlement
  vehicle(734, 150, 'p', 22, 9, 5, '#d9a53a', '#d9a53a', 7);     // and one tipping at the open dump
  put('cart', 532, 600, .6);                                     // a handcart
  }

  // ---------- small dumps: on the river bank below the road bridge, and behind the hotels
  put('pileA', 600, 506, .45); put('litterbits', 594, 512, .45); put('bagbits', 606, 500, .38); spots.bank = [600, 506, 4];
  put('pileB', 866, 372, .42); put('bagbits', 872, 378, .4); put('litterbits', 860, 368, .4); spots.hoteldump = [866, 372, 4];
  // ---------- a waste characterisation study by the landfill: a sample on a tarp, sorted by material into tubs and weighed
  // ---------- a waste characterisation study between the landfill and the houses: a tarp, the sample heap,
  // one tub per material, a platform scale; the sorters and the recorder are in the moving layer
  { const T = [156, 729, 216, 757];
    out.ground.push(poly([[T[0], T[1]], [T[2], T[1]], [T[2], T[3]], [T[0], T[3]]], `fill="#6eaada" stroke="#3f6f97" stroke-width=".7" stroke-linejoin="round"`) +
      [T[0] + 19, T[0] + 39].map(p0 => line([[p0, T[1]], [p0, T[3]]], `stroke="#8fc0e6" stroke-width=".5"`)).join(''));
    put('pileA', 190, 745, .36); put('litterbits', 186, 750, .32); put('litterbits', 194, 740, .26);
    // tubs: plastic, food and garden, metal, glass, paper and card
    const TUBS = [[164, 730, '#4a78b0'], [170, 748, '#a97c50'], [161, 742, '#bcbec0'], [204, 731, '#5d9844'], [205, 749, '#f3ce2f']];
    TUBS.forEach(([p0, q0, c]) => item(S(p0 + 6, q0 + 6)[1], `<g>${prism(p0, q0, p0 + 6, q0 + 6, 0, 5, c, shade(c, .84), shade(c, .55))}<path d="M${[[p0 + .9, q0 + .9], [p0 + 5.1, q0 + .9], [p0 + 5.1, q0 + 5.1], [p0 + .9, q0 + 5.1]].map(([pp, qq]) => S(pp, qq, 5).map(f).join(' ')).join('L')}Z" fill="${shade(c, .4)}" stroke="none"/></g>`));
    // a platform scale with a tub on it, its dial on a post
    item(S(228, 748)[1], `<g>${prism(219, 740, 228, 749, 0, 1.4, '#a7a9ac', '#939598', '#d1d3d4')}${prism(221, 742, 226, 747, 1.4, 6, '#4a78b0', shade('#4a78b0', .84), shade('#4a78b0', .55))}</g>`);
    item(S(230, 740)[1], `<g>${prism(228.6, 738.6, 230.2, 740.2, 0, 10, '#808285', '#6d6e71', '#939598')}<circle cx="${f(S(230.2, 740.2, 10.6)[0])}" cy="${f(S(230.2, 740.2, 10.6)[1])}" r="2.1" fill="#fff" stroke="${INK}" stroke-width=".5"/><path d="M${f(S(230.2, 740.2, 10.6)[0])} ${f(S(230.2, 740.2, 10.6)[1])}l1.1 -1.1" stroke="#be1e2d" stroke-width=".45"/></g>`);
    // sample sacks waiting their turn
    [[151, 737], [152.5, 744], [150, 750]].forEach(([p0, q0], i) => put('bagbits', p0, q0, .36 + .03 * i));
    spots.study = [190, 745, 4]; }
  // ---------- people (her figures, smaller still)
  if (!LIVE) [[270, 342, 'swman'], [698, 730, 'pdman'], [514, 647, 'pdman'], [314, 640, 'pkman'], [170, 342, 'pkman'], [536, 622, 'plman']].forEach(v => put(v[2], v[0], v[1], .7));

  // ---------- emissions: fires with their smoke and a dotted line for open burning; debris shown moving (litter on the move)
  spots.fires = [];
  // open burning shown as a moving dotted line rising out of the flames (Ed, 18 Dec 2026: not her arrow, something more modern),
  // ending in a small chevron; the dots run upwards (.burnl in mf.css)
  function burnLine(p, q, s, z, key) {
    const [x, y] = S(p, q, z), u = F * s, x0 = x + 3 * u, y0 = y - 24 * u, w = Math.max(.9, 3 * u);
    const d = `M${f(x0)} ${f(y0)}c${f(3 * u)} ${f(-9 * u)} ${f(11 * u)} ${f(-13 * u)} ${f(10 * u)} ${f(-30 * u)}`, ex = x0 + 10 * u, ey = y0 - 30 * u;
    item(key, `<g class="burnl"><path d="${d}" fill="none" stroke="#de4e2b" stroke-width="${f(w)}" stroke-linecap="round" stroke-dasharray="0 ${f(w * 2.3)}" style="--dp:${f(w * 2.3)}px"/><path d="M${f(ex - 4 * u)} ${f(ey + 4.4 * u)}L${f(ex)} ${f(ey - .4 * u)}L${f(ex + 4.4 * u)} ${f(ey + 3.6 * u)}" fill="none" stroke="#de4e2b" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"/></g>`);
  }
  function fire(p, q, s, z, key) {
    z = z || 0; const k = key != null ? key : z ? S(p, q)[1] : null; put('fire1', p, q, s, z, k); burnLine(p, q, s, z, (k != null ? k : S(p, q)[1]) + .1); spots.fires.push([p, q, s, z]);
    if (LIVE) return;
    const [x, y] = S(p, q, z); let sm = '';
    for (let i = 0; i < 6; i++) sm += `<circle cx="${f(x - 2 - i * 3)}" cy="${f(y - 16 * s - i * 6.5)}" r="${f(2.2 + i * 1.2)}" fill="#d9dadb" stroke="#939598" stroke-width=".45" opacity="${f(.92 - i * .13)}"/>`;
    out.top.push(sm);
  }
  fire(500, 690, .6); put('pileA', 492, 688, .45); spots.home = [500, 690, 8];     // backyard burning (uncollected waste)
  fire(562, 726, .5); put('pileA', 556, 724, .4);
  fire(682, 706, .55);                                     // informal dumping by the mouth, burning
  fire(805, 427, .55, 0, LIVE ? S(830, 448)[1] - .5 : S(800, 440)[1] - .5);   // rejects burned at the sorting yard, behind the plant's far end
  fire(484, 250, .45); put('pileA', 476, 250, .45);         // burning in a field (beside the farm road, not on it)
  // litter carried down the drain, the river and into the sea and onto the beach
  for (let i = 60; i < RIV.length - 12; i += 17) put('litterbits', RIV[i][0] + R(-3, 3), RIV[i][1] + R(-3, 3), .3 + i / RIV.length * .15);
  [[520, 481, .28], [590, 481, .3], [500, 606, .28], [586, 617, .3], [870, 700, .45], [900, 640, .4], [930, 560, .4], [960, 700, .45], [990, 470, .35], [845, 610, .35], [860, 575, .35]].forEach(v => put('litterbits', v[0], v[1], v[2]));
  put('bagbits', 852, 640, .45);

  // ---------- a fishing boat
  { const p = 930, q = 660; let s = poly([[p, q, 0], [p + 18, q, 0], [p + 21, q + 7, 2.5], [p - 3, q + 7, 2.5]], `fill="#de4e2b" ${ST}`) + poly([[p - 3, q, 2.5], [p + 21, q, 2.5], [p + 21, q + 7, 2.5], [p - 3, q + 7, 2.5]], `fill="#f1e2b8" stroke="${INK}" stroke-width=".45"`);
    const a = S(p + 9, q + 3, 2.5), b = S(p + 9, q + 3, 20); s += `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${INK}" stroke-width=".7"/><polygon points="${f(b[0])},${f(b[1])} ${f(b[0] + 10)},${f(a[1] - 5)} ${f(b[0])},${f(a[1] - 3)}" fill="#fff" ${ST}/>`;
    item(S(p + 21, q + 7)[1], `<g>${s}</g>`); }

  // >>> round7
  // ---------- round 7: the new land round the old town. All of it is drawn after the old town and from its own random
  // stream (extra), so nothing in the layout Ed approved moves.
  extra(() => {
    const okAt = (p, q, m) => inTown(p, q, m == null ? 5 : m) && !sea(p, q, 5) && !onRoad2(p, q, 2) && !inRiver(p, q, 3) && !onHill(p, q, 2);
    const hit = (p0, q0, p1, q1, m) => OCC.some(o => p0 < o[2] + m && p1 > o[0] - m && q0 < o[3] + m && q1 > o[1] - m);
    const free2 = (p0, q0, p1, q1, m) => { m = m || 0; for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3; j++) if (!okAt(lerp(p0, p1, i / 3), lerp(q0, q1, j / 3))) return false; return !hit(p0, q0, p1, q1, m); };
    const tree2 = (p, q, s, id) => { if (!okAt(p, q, 4) || hit(p, q, p, q, 2)) return false; const t = id || pick(TREES), k = s || R(.75, 1.05); item(S(p, q)[1], sprite(t, p, q, k), [p - 1, q - 1, p + 1, q + 1], sprBB(t, p, q, k)); return true; };
    const rect = (p0, q0, p1, q1, z) => [[p0, q0, z || 0], [p1, q0, z || 0], [p1, q1, z || 0], [p0, q1, z || 0]];
    const pad = (p0, q0, p1, q1, fill, stroke) => out.ground.push(poly(rect(p0, q0, p1, q1), `fill="${fill}" stroke="${stroke || '#b4a39c'}" stroke-width=".8"`));
    const fence = (p0, q0, p1, q1) => out.ground.push(line([[p0 - 2, q1 + 2], [p0 - 2, q0 - 2], [p1 + 2, q0 - 2], [p1 + 2, q1 + 2], [p0 - 2, q1 + 2]], `stroke="#808285" stroke-width=".8" stroke-dasharray="2 1.5"`));
    const site = (p0, q0, p1, q1, fill) => { pad(p0, q0, p1, q1, fill || '#dcdad3'); fence(p0, q0, p1, q1); };
    const g1 = (key, s) => item(key, `<g>${s}</g>`);
    // a small sign on a post, facing us: readable only when zoomed right in
    const sign = (p, q, lines, o) => { o = o || {}; const h = o.h || 8, fs = o.fs || 1.9, [x, y] = S(p, q, 0), yt = S(p, q, h)[1];
      const w = Math.max(...lines.map((l, i) => l.length * (i ? fs * .82 * .66 : fs * .76))) + 2.8, bh = lines.length * fs * 1.22 + 1.3, bx = x - w / 2, by = yt - bh;
      g1(y, `<g class="sgn"><path d="M${f(x)} ${f(y)}V${f(yt)}" stroke="${INK}" stroke-width=".7"/><path d="M${f(x)} ${f(y)}V${f(yt)}" stroke="#a7a9ac" stroke-width=".35"/><rect x="${f(bx)}" y="${f(by)}" width="${f(w)}" height="${f(bh)}" rx=".5" fill="${o.bg || '#ffffff'}" stroke="${INK}" stroke-width=".35"/>` +
        lines.map((l, i) => `<text x="${f(x)}" y="${f(by + .55 + fs * (i + 1) * 1.16 - fs * .16)}" font-size="${f(i ? fs * .82 : fs)}" font-weight="${i ? 500 : 700}" text-anchor="middle" fill="${o.fg || INK}" font-family="Poppins,system-ui,sans-serif">${l.replace(/&/g, '&amp;')}</text>`).join('') + '</g>'); };
    // parked vehicles: the live town's moving lorries are drawn large, so its parked ones are enlarged about (p, q) to match
    const VK = LIVE ? 1.5 : 1;
    const big = (p, q, fn) => { const n = out.items.length; fn(); if (!LIVE) return; const [x, y] = S(p, q); for (let i = n; i < out.items.length; i++) out.items[i].svg = `<g transform="translate(${f(x)} ${f(y)}) scale(${VK}) translate(${f(-x)} ${f(-y)})">${out.items[i].svg}</g>`; };
    const at = (p, q, z) => { const v = S(p, q, z || 0); return f(v[0]) + ' ' + f(v[1]); };
    // a plain building: walls, a flat or pitched roof (ridge along p or q), openings on the two walls we see
    function bld(p0, q0, w, d, h, wall, roof, o) {
      o = o || {}; const p1 = p0 + w, q1 = q0 + d, side = shade(wall, .86); let s = '';
      if (o.ridge === 'p') { const qm = (q0 + q1) / 2, r = o.rise || d * .26;
        s += poly([[p0, q1, 0], [p1, q1, 0], [p1, q1, h], [p0, q1, h]], `fill="${wall}" ${ST}`) + poly([[p0, q0, 0], [p0, q1, 0], [p0, q1, h], [p0, qm, h + r], [p0, q0, h]], `fill="${side}" ${ST}`) + poly([[p0 - 1, q1 + 1, h - .5], [p1 + 1, q1 + 1, h - .5], [p1 + 1, qm, h + r], [p0 - 1, qm, h + r]], `fill="${roof}" ${ST}`);
      } else if (o.ridge === 'q') { const pm = (p0 + p1) / 2, r = o.rise || w * .26;
        s += poly([[p0, q1, 0], [p1, q1, 0], [p1, q1, h], [pm, q1, h + r], [p0, q1, h]], `fill="${wall}" ${ST}`) + poly([[p0, q0, 0], [p0, q1, 0], [p0, q1, h], [p0, q0, h]], `fill="${side}" ${ST}`) + poly([[p0 - 1, q0 - 1, h - .5], [p0 - 1, q1 + 1, h - .5], [pm, q1 + 1, h + r], [pm, q0 - 1, h + r]], `fill="${roof}" ${ST}`);
      } else s += box(p0, q0, p1, q1, h, wall, side, roof);
      for (const v of o.q || []) s += win(p0 + v[0], q1, v[1], v[2], v[3], 'q', v[4]);       // on the wall facing right: [along, up, wide, high, colour]
      for (const v of o.p || []) s += win(p0, q0 + v[0], v[1], v[2], v[3], 'p', v[4]);       // on the wall facing left
      g1(S(p0, q1)[1], s + (o.more || '')); claim(p0, q0, p1, q1);
    }
    const cyl = (p, q, r, h, col, z0, top) => { const [x, y] = S(p, q, z0 || 0), ry = r * K * Math.SQRT2 * .72; return `<path d="M${f(x - r)} ${f(y)}A${f(r)} ${f(ry)} 0 0 0 ${f(x + r)} ${f(y)}V${f(y - h)}A${f(r)} ${f(ry)} 0 0 1 ${f(x - r)} ${f(y - h)}Z" fill="${col}" ${ST}/><path d="M${f(x - r)} ${f(y)}A${f(r)} ${f(ry)} 0 0 0 ${f(x + r)} ${f(y)}V${f(y - h)}A${f(r)} ${f(ry)} 0 0 1 ${f(x - r)} ${f(y - h)}Z" fill="url(#cyl)"/><ellipse cx="${f(x)}" cy="${f(y - h)}" rx="${f(r)}" ry="${f(ry)}" fill="${top || shade(col, 1.12)}" ${ST}/>`; };
    const dome = (p, q, r, col) => { const [x, y] = S(p, q), ry = r * K * Math.SQRT2 * .72; return `<path d="M${f(x - r)} ${f(y)}A${f(r)} ${f(ry)} 0 0 0 ${f(x + r)} ${f(y)}A${f(r)} ${f(r * 1.15)} 0 0 0 ${f(x - r)} ${f(y)}Z" fill="${col}" ${ST}/><ellipse cx="${f(x)}" cy="${f(y - r * .86)}" rx="${f(r * .3)}" ry="${f(r * .14)}" fill="${INK}"/>`; };
    const cube = (p0, q0, w, d, z0, h, c) => prism(p0, q0, p0 + w, q0 + d, z0, z0 + h, c, shade(c, .84), shade(c, 1.12));
    const BALE = ['#6eaada', '#f4f1ea', '#c49a6c', '#8fad84', '#de4e2b', '#f6a542'];
    const bales = (p, q, n, cols) => { let s = ''; const L = []; for (let i = 0; i < n; i++) L.push([p + (i % 3) * 6, q + Math.floor(i / 3 % 2) * 5.2, Math.floor(i / 6) * 4.2]); L.sort((a, b) => a[2] - b[2] || S(a[0], a[1])[1] - S(b[0], b[1])[1]).forEach((v, i) => { const c = (cols || BALE)[i % (cols || BALE).length]; s += cube(v[0], v[1], 5.4, 4.6, v[2], 4, c) + `<path d="M${at(v[0] + 1.8, v[1] + 4.6, v[2])}L${at(v[0] + 1.8, v[1] + 4.6, v[2] + 4)}M${at(v[0] + 3.6, v[1] + 4.6, v[2])}L${at(v[0] + 3.6, v[1] + 4.6, v[2] + 4)}" stroke="${INK}" stroke-width=".35"/>`; }); g1(S(p, q + 10)[1], s); };
    // an open skip of one material: a long box, its load showing
    const skipBox = (p0, q0, w, d, c, load) => g1(S(p0, q0 + d)[1], prism(p0, q0, p0 + w, q0 + d, 0, 4.4, c, shade(c, .84), shade(c, .6)) + poly(rect(p0 + .8, q0 + .8, p0 + w - .8, q0 + d - .8, 4.4), `fill="${load}" stroke="${INK}" stroke-width=".3"`));
    const man = (id, p, q, s, mir) => put(id, p, q, s || .5, 0, null, mir);
    // a lorry with a box or a tank or a load of bales on its back, parked: along p (nose towards +p) or along q (nose towards -q)
    function lorry(p, q, along, L, body, cab, load) {
      const W2 = 8, X = along === 'p' ? (u, v, z) => [p + u, q + v, z] : (u, v, z) => [p + W2 - v, q + L - u, z];
      const face = (a, fill, st) => poly(a.map(v => X(v[0], v[1], v[2])), `fill="${fill}" ${st || ST}`);
      const blk = (u0, u1, v0, v1, z0, z1, c) => face([[u0, v1, z0], [u1, v1, z0], [u1, v1, z1], [u0, v1, z1]], c) + face([[u0, v0, z0], [u0, v1, z0], [u0, v1, z1], [u0, v0, z1]], shade(c, .86)) + face([[u0, v0, z1], [u1, v0, z1], [u1, v1, z1], [u0, v1, z1]], shade(c, 1.12));
      const wheel = u => { const r = 1.8, a = [], b = []; for (let k = 0; k < 12; k++) { const t = k / 12 * Math.PI * 2; a.push([u + Math.cos(t) * r, W2 + .2, r + Math.sin(t) * r]); b.push([u + Math.cos(t) * r * .4, W2 + .3, r + Math.sin(t) * r * .4]); } return face(a, INK, '') + face(b, '#a7a9ac', ''); };
      let s = blk(L - 7, L, .3, W2 - .3, 1.3, 8.6, cab) + face([[L - 6, W2, 5.4], [L - 1.2, W2, 5.4], [L - 1.2, W2, 7.6], [L - 6, W2, 7.6]], '#95d7df', `stroke="${INK}" stroke-width=".35"`);
      if (load === 'open') s += blk(0, L - 7.6, 0, W2, 1.3, 6.4, body) + face([[.7, .7, 6.4], [L - 8.3, .7, 6.4], [L - 8.3, W2 - .7, 6.4], [.7, W2 - .7, 6.4]], '#8a8c8f', `stroke="${INK}" stroke-width=".3"`);
      else s += blk(0, L - 7.6, 0, W2, 1.3, 10.4, body);
      s += wheel(L * .16) + wheel(L * .3) + wheel(L * .84);
      AUD.push(['veh', p, q]); g1(S(...X(0, W2, 0))[1], s);
    }
    const sacks = (p, q, n, col) => { let s = ''; for (let i = 0; i < n; i++) { const [x, y] = S(p + (i % 3) * 3.6 + R(-.4, .4), q + Math.floor(i / 3) * 3.2); s += `<path d="M${f(x - 2)} ${f(y)}q-.6-3.4 2-4.2q2.6.8 2 4.2Z" fill="${col || '#f4f1ea'}" stroke="${INK}" stroke-width=".4"/>`; } g1(S(p, q + 4)[1], s); };
    const litter = (p, q, n, r) => { let s = ''; for (let i = 0; i < n; i++) { const [x, y] = S(p + R(-r, r), q + R(-r, r)); s += `<rect x="${f(x)}" y="${f(y)}" width="${f(R(.8, 1.7))}" height="${f(R(.6, 1.1))}" fill="${pick(['#ffffff', '#95d7df', '#f6a542', '#de4e2b', '#edc721', '#6eaada'])}" stroke="${INK}" stroke-width=".15"/>`; } out.ground.push(s); };   // flat on the ground: under anyone walking over it
    const smokeS = (p, q, z, s) => { const [x, y] = S(p, q, z); let sm = '';
      if (LIVE) { for (let i = 0; i < 4; i++) sm += `<circle class="puff" cx="${f(x)}" cy="${f(y - 2)}" r="${f(2.6 * s)}" fill="#e6e7e8" stroke="#939598" stroke-width=".45" style="animation-delay:-${f(i * 1.5)}s"/>`; return sm; }
      for (let i = 0; i < 5; i++) sm += `<circle cx="${f(x - 2 - i * 3 * s)}" cy="${f(y - 4 - i * 6 * s)}" r="${f((2 + i * 1.1) * s)}" fill="#e6e7e8" stroke="#939598" stroke-width=".45" opacity="${f(.9 - i * .15)}"/>`; return sm; };

    // ================= the west side, across the old front-left edge: low things, so nothing behind is hidden =================
    // --- transfer station: dust carts tip here, a long trailer hauls it on to the landfill
    site(-134, 188, -84, 318);
    bld(-130, 194, 40, 34, 12, '#d9dde0', '#8fa3b5', {ridge: 'q', q: [[4, 0, 13, 9, '#3f4a52'], [22, 0, 13, 9, '#3f4a52']], p: [[6, 6, 8, 3], [20, 6, 8, 3]]});
    put('pileB', -112, 233, .5); put('bagbits', -98, 236, .4);
    big(-128, 270, () => { lorry(-128, 264, 'p', LIVE ? 25 : 34, '#4a78b0', '#f4f1ea', 'open'); put('pileA', LIVE ? -119 : -114, 269, .34, 6); });
    [[-126, 288, '#5d9844'], [-126, 300, '#a97c50'], [-106, 293, '#4a78b0']].forEach(v => g1(S(v[0], v[1] + 9)[1], cube(v[0], v[1], 17, 9, 0, 7, v[2]) + `<path d="M${at(v[0] + 4, v[1] + 9, 0)}L${at(v[0] + 4, v[1] + 9, 7)}M${at(v[0] + 8.5, v[1] + 9, 0)}L${at(v[0] + 8.5, v[1] + 9, 7)}M${at(v[0] + 13, v[1] + 9, 0)}L${at(v[0] + 13, v[1] + 9, 7)}" stroke="${INK}" stroke-width=".35" opacity=".6"/>`));
    bld(-100, 304, 12, 10, 6.5, '#f4efe4', '#a87540', {q: [[2, 2.4, 3.4, 2.6], [7.4, 0, 2.6, 4.6, '#783416']]});
    if (!LIVE) dustcart(-92, 250, true); claim(-134, 188, -84, 318); spots.transfer = [-110, 246, 6];
    // --- household recycling centre: a raised deck to tip from, a skip for each material
    site(-58, 188, -8, 318);
    { const SK = [['#4a78b0', '#e9e4d4'], ['#5d9844', '#9cc7a0'], ['#8a8c8f', '#c7c9cb'], ['#edc721', '#e8eef2'], ['#a97c50', '#7d9a52'], ['#b0623f', '#c49a6c']];
      SK.forEach((c, i) => skipBox(-54, 198 + i * 18, 14, 12, c[0], c[1]));
      g1(S(-38, 306)[1], prism(-38, 194, -24, 306, 0, 2.6, '#c9cbcc', '#a7a9ac', '#dfe0e1') + line([[-38, 194, 5.4], [-38, 306, 5.4]], `stroke="${INK}" stroke-width=".6"`) + SK.map((c, i) => line([[-38, 196 + i * 18, 2.6], [-38, 196 + i * 18, 5.4]], `stroke="${INK}" stroke-width=".5"`)).join(''));
      out.ground.push(poly([[-24, 306], [-24, 318], [-38, 318], [-38, 306]], `fill="#c9cbcc" stroke="#a7a9ac" stroke-width=".6"`));
      bld(-20, 296, 10, 10, 6.5, '#fde6c4', '#8fa3b5', {q: [[1.6, 2.4, 3, 2.6], [6.2, 0, 2.6, 4.6, '#5f7f99']]});
      put('recycle', -15, 200, .4); put('bins', -14, 262, .55);
      man('pdman', -30, 212, .46); man('plman', -31, 250, .46, true); man('pkman', -12, 232, .46);
      claim(-58, 188, -8, 318); spots.hwrc = [-36, 250, 5]; }
    // --- the dust cart depot (tidied, Ed 18 Dec 2026): three bays with roller doors, painted lines, one cart backed in
    // (the others are out on their rounds), the spare bins in a row by the fence
    site(-126, 354, -80, 452, '#d1d3d4');
    { const roller = o => { let t = ''; for (let z = 1.6; z < 13; z += 1.6) t += line([[-124 + o, 378, z], [-124 + o + 11, 378, z]], `stroke="#58595b" stroke-width=".35"`); return t; };
      bld(-124, 358, 40, 20, 15, '#e6e1d3', '#a7a9ac', {ridge: 'p', q: [[1.5, 0, 11, 13, '#6d7880'], [14.5, 0, 11, 13, '#2a2f33'], [27.5, 0, 11, 13, '#6d7880']], more: roller(1.5) + roller(27.5)});
      for (const p of [-123.6, -110.5, -97.5, -84.4]) out.ground.push(line([[p, 379], [p, 421]], `stroke="#ffffff" stroke-width=".7"`));
      out.ground.push(line([[-123.6, 421], [-84.4, 421]], `stroke="#edc721" stroke-width=".7" stroke-dasharray="1.6 1"`));
      // a dust cart as the moving ones are drawn (body, compactor at the back, cab), backed into its bay, cab facing out
      const rcvPark = (p, q) => { const DK = '#3b3a3c', B = '#7a6557'; let t = prism(p + 1.2, q + 1.4, p + 9.6, q + 34.6, 1.7, 3.6, DK, shade(DK, .86));
        t += prism(p + .3, q, p + 10.5, q + 5, 3, 15.5, '#939598', shade('#939598', .86), shade('#939598', 1.12));
        t += prism(p, q + 5, p + 10.8, q + 26.6, 3.3, 16.6, B, shade(B, .86), shade(B, 1.12));
        t += prism(p + .3, q + 26.6, p + 10.5, q + 36, 3.3, 14.8, B, shade(B, .86), shade(B, 1.12));
        t += poly([[p + 1.4, q + 36, 9], [p + 9.4, q + 36, 9], [p + 9.4, q + 36, 13.4], [p + 1.4, q + 36, 13.4]], `fill="#95d7df" stroke="${INK}" stroke-width=".35"`);
        t += poly([[p + .3, q + 28.4, 9], [p + .3, q + 33.4, 9], [p + .3, q + 33.4, 13.4], [p + .3, q + 28.4, 13.4]], `fill="#95d7df" stroke="${INK}" stroke-width=".35"`);
        t += line([[p, q + 6.5, 14.5], [p, q + 25, 14.5]], `stroke="#f4f1ea" stroke-width=".7"`);
        for (const u of [9.4, 29.2]) { const a = [], b = []; for (let k = 0; k < 14; k++) { const th = k / 14 * Math.PI * 2; a.push([p - .1, q + u + Math.cos(th) * 2.95, 2.95 + Math.sin(th) * 2.95]); b.push([p - .2, q + u + Math.cos(th) * 1.2, 2.95 + Math.sin(th) * 1.2]); }
          t += poly(a, `fill="${INK}"`) + poly(b, `fill="#a7a9ac"`); }
        item(S(p, q + 36)[1], `<g>${t}</g>`); claim(p, q, p + 10.8, q + 36); };
      rcvPark(-122.4, 380);
      put('bins', -92, 438, .5); put('bins', -92, 448, .5);
      man('swman', -104, 430, .46); claim(-126, 354, -80, 452); spots.depot = [-102, 404, 4]; }
    // --- supermarket: packaging in, a bottle bank and a deposit machine by the door
    pad(-60, 354, -6, 452, '#d1d3d4', '#939598');
    bld(-58, 356, 50, 30, 9.5, '#f4efe4', '#bcbec0', {q: [[3, 0, 30, 6, '#95d7df'], [36, 0, 8, 7, '#bfe3ea'], [2, 7.200, 46, 1.600, '#de4e2b']], p: [[4, 3, 22, 3.4, '#95d7df']]});
    { let ln = ''; for (let p = -54; p < -10; p += 8) ln += `M${at(p, 398)}L${at(p, 412)}M${at(p, 432)}L${at(p, 446)}`; out.ground.push(`<path d="${ln}" stroke="#fff" stroke-width=".7"/>`); }
    if (LIVE) { big(-47, 406, () => car(-50, 400, 'q', '#6eaada')); big(-27, 440, () => car(-30, 434, 'q', '#de4e2b')); } else { car(-52, 400, 'q', '#6eaada'); car(-36, 400, 'q', '#de4e2b'); car(-28, 434, 'q', '#f4f1ea'); car(-44, 434, 'q', '#808285'); }
    g1(S(-16, 398)[1], dome(-14, 394, 3.4, '#5d9844') + dome(-14, 402, 3.4, '#a97c50') + dome(-14, 410, 3.4, '#f4f1ea'));
    g1(S(-6, 390)[1], cube(-8.500, 387, 2.600, 3, 0, 6, '#4a78b0') + `<circle cx="${f(S(-8.5, 390, 4)[0] + 1)}" cy="${f(S(-8.5, 390, 4)[1])}" r=".8" fill="${INK}"/>`);
    man('pdman', -20, 404, .46); put('cart', -22, 424, .4); put('bins', -56, 406, .5); claim(-60, 354, -6, 452); spots.shop = [-30, 392, 6];
    // --- by the landfill: the weighbridge and its gatehouse at the site entrance, the leachate pond (the gas plant moved beside the solar farm)
        out.ground.push(poly(rect(-55, 494, -41, 536), `fill="#a7a9ac" stroke="${INK}" stroke-width=".5"`) + line([[-55, 494], [-55, 536]], `stroke="#edc721" stroke-width=".8"`) + line([[-41, 494], [-41, 536]], `stroke="#edc721" stroke-width=".8"`));
    bld(-34, 506, 10, 10, 6.5, '#f4efe4', '#8fa3b5', {q: [[1.6, 2.4, 3.2, 2.6], [6.4, 0, 2.6, 4.6, '#783416']], p: [[2, 2.4, 6, 2.6]]});
    g1(S(-36, 502)[1], line([[-37, 500, 0], [-37, 500, 4]], `stroke="${INK}" stroke-width=".7"`) + line([[-37, 500, 4], [-38.5, 500, 16.5]], `stroke="#de4e2b" stroke-width="1"`) + line([[-37, 500, 4], [-38.5, 500, 16.5]], `stroke="#fff" stroke-width="1" stroke-dasharray="2 2"`));   // the barrier up: lorries stop on the weighbridge, not at it
    claim(-58, 486, -22, 546); spots.gate = [-46, 516, 4];
    claim(-26, 554, 0, 582);   // (the gas plant stood here until 18 Dec 2026)
    // leachate: what drains from the landfill is collected in a lined pond and treated
    { fence(-118, 488, -84, 526); out.ground.push(poly(rect(-118, 488, -84, 526), `fill="#cdb98f" stroke="#8a7a5c" stroke-width=".7"`) + poly(rect(-114, 492, -88, 522), `fill="#5f5142" stroke="${INK}" stroke-width=".5"`) + poly(rect(-112, 494, -90, 520), `fill="#7a6a4f"`));
      g1(S(-114, 540)[1], cyl(-106, 536, 5, 7, '#4a78b0') + cyl(-94, 538, 3.2, 5, '#8fa3b5')); claim(-120, 486, -82, 546); spots.leachate = [-101, 508, 2]; }
    // --- the park, the morning after a festival: stalls packed up, bins overflowing, litter on the grass
    { const P0 = [[-92, 34], [-60, 6], [-10, 8], [-8, 148], [-128, 148], [-112, 86]];
      out.ground.push(poly(P0, `fill="#b4d98f" stroke="#9cc27e" stroke-width=".8" stroke-linejoin="round"`));
      out.ground.push(`<path d="M${at(-10, 120)}Q${at(-60, 118)} ${at(-70, 80)}T${at(-56, 16)}" fill="none" stroke="#e6dcc0" stroke-width="3.4" stroke-linecap="round"/>`);
      { const [x, y] = S(-88, 112); out.ground.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="15" ry="5.6" fill="#8cd3ea" stroke="#fff" stroke-width="1.2"/>`); claim(-104, 100, -72, 124); }
      stall(-52, 52, 1); stall(-36, 52, 4); stall(-50, 84, 2);
      g1(S(-30, 96)[1], cyl(-24, 92, 7, 1.6, '#e6e1d3') + [[-29, 90], [-19, 90], [-24, 96.500], [-24, 87]].map(v => line([[v[0], v[1], 1.6], [v[0], v[1], 9]], `stroke="${INK}" stroke-width=".6"`)).join('') + `<path d="M${at(-33, 92, 9)}L${at(-24, 92, 15)}L${at(-15, 92, 9)}Q${at(-24, 99, 9)} ${at(-33, 92, 9)}Z" fill="#de4e2b" ${ST}/>`); claim(-32, 84, -16, 100);
      put('bins', -62, 70, .6); put('bagbits', -58, 74, .42); put('bins', -20, 116, .55); put('litterbits', -44, 70, .5); put('litterbits', -30, 110, .45); put('litterbits', -66, 96, .42); put('bagbits', -40, 100, .36);
      litter(-44, 74, 26, 16); litter(-28, 104, 14, 10);
      if (!LIVE) { man('swman', -46, 106, .46); put('sweeper', -70, 60, .46); }   // in the live town the sweeper and two litter pickers move about (life.js)
      // trees round the edge; none on the festival ground where the cleaners work (each still takes its random draws)
      for (let i = 0; i < 26; i++) { const p = R(-124, -12), q = R(14, 144), k = R(.75, 1);
        if (p > -92 && q > 28 && q < 128) { if (okAt(p, q, 4) && !hit(p, q, p, q, 2)) pick(TREES); } else tree2(p, q, k); }
      spots.park = [-44, 78, 4]; }

    // ================= the front, beyond the old front-right edge =================
    // --- a finished part of the landfill: capped with soil and grass, gas vents through the cap, solar panels on top
    mound(80, 799, 42, 22, 7.5, '#b9d58f', 9, 0);
    { const H = HILLS[HILLS.length - 1]; let s = '';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const p = 58 + i * 11, q = 792 + j * 9, z = H.zAt(p + 4, q + 3); s += poly([[p, q, z + 3.2], [p + 8, q, z + 3.2], [p + 8, q + 5.4, z + 1], [p, q + 5.4, z + 1]], `fill="#3f6f97" stroke="${INK}" stroke-width=".4"`) + line([[p + 4, q, z + 3.2], [p + 4, q + 5.4, z + 1]], `stroke="#8fc0e6" stroke-width=".3"`) + line([[p, q + 5.4, z], [p, q + 5.4, z + 1]], `stroke="${INK}" stroke-width=".4"`) + line([[p + 8, q + 5.4, z], [p + 8, q + 5.4, z + 1]], `stroke="${INK}" stroke-width=".4"`); }
      for (const v of [[48, 800], [108, 796], [84, 812]]) { const z = H.zAt(v[0], v[1]); s += line([[v[0], v[1], z], [v[0], v[1], z + 4.4]], `stroke="#808285" stroke-width="1"`) + `<path d="M${at(v[0] - 1.2, v[1], z + 4.4)}h2.4" stroke="${INK}" stroke-width=".9"/>`; }
      g1(S(80, 822)[1], s); claim(36, 776, 124, 824); spots.capped = [80, 800, 8]; }
    // --- houses along a new street, a junk shop on the corner buying what waste pickers bring
    for (const [a, b] of [[150, 300], [322, 400]]) { let p = a + 2; while (p < b - 14) { const w = R(14, 19); if (free2(p, 789, p + w, 802, 1)) { house(p, 789, w, 13, 'S'); if (rnd() < .45) put('bagbits', p + w * .5, 804.5, .26); } p += w + R(3, 6); } }
    { let p = 196; while (p < 300 - 14) { const w = R(14, 19); if (free2(p, 821, p + w, 834, 1)) { house(p, 821, w, 13, 'N'); if (rnd() < .45) put('bagbits', p + w * .5, 819.6, .26); } p += w + R(3, 6); } }
    pad(150, 822, 190, 852, '#d6cbb0');
    bld(152, 824, 15, 11, 7, '#e0d6bd', '#a97c50', {q: [[2, 0, 5, 5, '#5a3f28'], [9, 2.600, 4, 2.400]]});
    sacks(170, 826, 6, '#f4f1ea'); sacks(170, 836, 5, '#cfe3ef');
    g1(S(152, 850)[1], cube(153, 840, 6, 5, 0, 3, '#c49a6c') + cube(153, 840, 6, 5, 3, 2.2, '#b08a5c') + cube(161, 842, 4, 4, 0, 2.6, '#8a8c8f'));
    g1(S(182, 848)[1], cube(180, 842, 5, 5, 0, 1, '#a7a9ac') + line([[185, 842, 0], [185, 842, 7]], `stroke="${INK}" stroke-width=".6"`) + `<circle cx="${f(S(185, 842, 7.6)[0])}" cy="${f(S(185, 842, 7.6)[1])}" r="1.7" fill="#fff" stroke="${INK}" stroke-width=".45"/>`);
    put('cart', 176, 856, LIVE ? .85 : .5); man('pkman', 166, 848, .46); if (!LIVE) man('pdman', 186, 838, .46, true); claim(150, 822, 190, 858); spots.junk = [170, 838, 4];
    // --- a pitch of beaten earth
    out.fields.push(poly(rect(410, 772, 470, 800), `fill="#d9c79c" stroke="#fff" stroke-width=".8"`) + line([[440, 772], [440, 800]], `stroke="#fff" stroke-width=".7"`)); claim(410, 772, 470, 800);
    g1(S(410, 790)[1], line([[410, 782, 0], [410, 782, 4], [410, 790, 4], [410, 790, 0]], `stroke="#fff" stroke-width=".8"`)); g1(S(470, 790)[1], line([[470, 782, 0], [470, 782, 4], [470, 790, 4], [470, 790, 0]], `stroke="#fff" stroke-width=".8"`));
    // --- a plastics reprocessor: bales in, washed, shredded and melted into pellets; what cannot be used is thrown out the back
    site(326, 824, 452, 862);
    bld(330, 828, 46, 22, 11, '#dfe8e6', '#8fa3b5', {ridge: 'p', q: [[4, 0, 11, 8, '#3f4a52'], [20, 4.400, 6, 3], [30, 4.400, 6, 3], [38, 0, 4, 6, '#5f7f99']], p: [[4, 4.400, 6, 3], [13, 4.400, 6, 3]]});
    bld(382, 828, 22, 14, 8, '#e6e1d3', '#a7a9ac', {q: [[3, 0, 8, 6, '#3f4a52'], [14, 3, 5, 2.600]], more: cyl(399, 833, 1.2, 15, '#808285') + smokeS(399, 833, 15, .7)});
    g1(S(410, 846)[1], cyl(414, 832, 4.4, 7, '#6eaada') + cyl(424, 834, 4.4, 7, '#6eaada') + line([[414, 832, 7.6], [424, 834, 7.6]], `stroke="#808285" stroke-width=".9"`));
    bales(336, 852, 9); bales(360, 853, 6, ['#f4f1ea', '#cfe3ef', '#e9e4d4']);
    { let s = ''; for (let i = 0; i < 5; i++) s += prism(384 + (i % 3) * 6.5, 848 + Math.floor(i / 3) * 6, 389 + (i % 3) * 6.5, 853 + Math.floor(i / 3) * 6, 0, 5, '#f4f1ea', '#d9d4c8', '#4a78b0'); g1(S(384, 860)[1], s); }
    big(404, 854, () => lorry(404, 850, 'p', LIVE ? 20 : 26, '#f4f1ea', '#de4e2b'));
    put('pileA', 442, 832, .5); put('bagbits', 446, 840, .4); fire(440, 846, .42); man('pkman', 372, 856, .46);
    claim(326, 824, 452, 862); spots.reproc = [372, 842, 8];
    // --- more of the settlement, then a fishing village on the shore
    claim(618, 826, 638, 846); claim(600, 856, 618, 869); claim(636, 808, 644, 816); claim(608, 796, 616, 804);
    for (let i = 0; i < 120; i++) { const p = R(476, 640), q = R(768, 872), w = R(10, 15), d = R(8, 11), h = R(5.5, 7.5);
      if (!free2(p, q, p + w, q + d, 1.5) || sea(p + w, q + d, 44)) continue;
      let s = box(p, q, p + w, q + d, h, pick(['#d6cbb0', '#e0d6bd', '#cbbfa3', '#d9c7a6', '#cfe3ef', '#f3d9a4']), '#b4a39c', pick(HROOF)), ln = ''; for (let k = 1; k < 4; k++) ln += `M${at(p + w * k / 4, q, h)}L${at(p + w * k / 4, q + d, h)}`;
      g1(ys([[p + w, q + d]]), s + `<path d="${ln}" stroke="${INK}" stroke-width=".3" opacity=".55"/>` + win(p + w * .55, q + d, 0, w * .2, h * .6, 'q', '#5a3f28')); claim(p, q, p + w, q + d); }
    { const boat = (p, q, c) => { const h = 3.4; g1(S(p, q + 8)[1], poly([[p, q + 7, 0], [p + 21, q + 7, 0], [p + 28, q + 3.5, h], [p + 22, q + 7, h], [p, q + 7, h]], `fill="${c}" ${ST}`) + poly([[p, q, h], [p + 22, q, h], [p + 28, q + 3.5, h], [p + 22, q + 7, h], [p, q + 7, h]], `fill="#f1e2b8" stroke="${INK}" stroke-width=".45"`) + poly([[p, q, 0], [p, q + 7, 0], [p, q + 7, h], [p, q, h]], `fill="${shade(c, .8)}" ${ST}`) + line([[p + 7, q, h], [p + 7, q + 7, h]], `stroke="#8a6440" stroke-width="1"`) + line([[p + 15, q, h], [p + 15, q + 7, h]], `stroke="#8a6440" stroke-width="1"`)); };
      boat(694, 814, '#de4e2b'); boat(680, 838, '#6eaada'); boat(710, 792, '#f6a542'); boat(660, 864, '#8fad84');
      // nets on drying poles, fish on racks
      g1(S(622, 842)[1], [[622, 830], [622, 842], [634, 830], [634, 842]].map(v => line([[v[0], v[1], 0], [v[0], v[1], 6]], `stroke="#8a6440" stroke-width=".7"`)).join('') + poly([[622, 830, 6], [634, 830, 6], [634, 842, 5], [622, 842, 5]], `fill="#6fae9a" fill-opacity=".45" stroke="#3f7f6c" stroke-width=".4" stroke-dasharray=".8 .8"`));
      g1(S(604, 866)[1], cube(604, 860, 10, 5, 2.6, .5, '#c49a6c') + [[604, 860], [614, 860], [604, 865], [614, 865]].map(v => line([[v[0], v[1], 0], [v[0], v[1], 2.6]], `stroke="#8a6440" stroke-width=".6"`)).join('') + [0, 1, 2, 3].map(i => `<ellipse cx="${f(S(606 + i * 2.2, 862.5, 3.3)[0])}" cy="${f(S(606 + i * 2.2, 862.5, 3.3)[1])}" rx="1.3" ry=".5" fill="#b9c3c9" stroke="${INK}" stroke-width=".25"/>`).join(''));
      palm(640, 812, .9); palm(612, 800, .85); palm(654, 880, .9);
      man('plman', 640, 846, .46); man('pdman', 690, 830, .46, true);
      // the tide line: what the sea brings back
      for (let i = 4; i < COASTX.length - 1; i++) { const a = COASTX[i], b = COASTX[i + 1]; for (let t = 0; t < 1; t += .34) { const p = lerp(a[0], b[0], t) - 9 + R(-2, 2), q = lerp(a[1], b[1], t) - 6 + R(-2, 2); if (p < 760 && inTown(p, q, 3)) litter(p, q, 4, 3); } }
      put('litterbits', 700, 842, .4); put('bagbits', 676, 874, .38);
      spots.fishing = [662, 836, 4]; }
    // mangroves at the end of the beach: their roots hold whatever floats in
    { const mg = (p, q, s) => { const [x, y] = S(p, q); let d = ''; for (const k of [-3, -1.500, 0, 1.500, 3]) d += `M${f(x + k * s)} ${f(y)}Q${f(x + k * .5 * s)} ${f(y - 3 * s)} ${f(x)} ${f(y - 4.6 * s)}`; g1(y, `<path d="${d}" fill="none" stroke="#6b4a2e" stroke-width="${f(.6 * s)}"/><ellipse cx="${f(x)}" cy="${f(y - 7 * s)}" rx="${f(4.6 * s)}" ry="${f(3.4 * s)}" fill="#4f9a63" stroke="#1d6f56" stroke-width=".5"/><ellipse cx="${f(x - 2 * s)}" cy="${f(y - 8.600 * s)}" rx="${f(2.6 * s)}" ry="${f(2 * s)}" fill="#63b077" stroke="#1d6f56" stroke-width=".4"/>`); };
      [[676, 884, 1.5], [666, 890, 1.3], [686, 886, 1.2], [672, 898, 1.6], [660, 902, 1.3], [680, 900, 1.2], [666, 911, 1.4], [654, 908, 1.2], [674, 912, 1.1], [690, 878, 1.1]].sort((a, b) => S(a[0], a[1])[1] - S(b[0], b[1])[1]).forEach(v => { if (inTown(v[0], v[1], 3) && !sea(v[0], v[1], -2)) mg(v[0], v[1], v[2]); });
      litter(680, 890, 10, 5); put('bagbits', 670, 898, .3); spots.mangrove = [676, 892, 4]; }

    // ================= the back, behind the business district and the hills =================
    // --- a factory making plastic packaging: where the plastic starts (before it is waste, so outside what SPOT counts)
    site(-4, -68, 58, -12, '#dcdad3');
    g1(S(40, -70)[1], cyl(14, -76, 5, 18, '#f4f1ea') + cyl(26, -78, 5, 18, '#f4f1ea') + line([[14, -76, 18.6], [26, -78, 18.6]], `stroke="#808285" stroke-width=".9"`) + cyl(40, -78, 2.6, 36, '#c75b3f') + cyl(40, -78, 2.7, 3, '#f4f1ea', 26) + smokeS(40, -78, 36, 1));
    for (let i = 0; i < 3; i++) bld(i * 18, -64, 18, 32, 12, '#e6e1d3', i % 2 ? '#8fa3b5' : '#a7a9ac', {ridge: 'q', q: i === 1 ? [[4, 0, 10, 8, '#3f4a52']] : [[3, 4, 5, 3], [10, 4, 5, 3]], p: i ? [] : [[4, 4, 6, 3], [13, 4, 6, 3], [22, 4, 6, 3]]});
    big(2, -24, () => lorry(2, -28, 'p', LIVE ? 20 : 28, '#6eaada', '#f4f1ea'));
    { let s = ''; [[36, -30, '#de4e2b'], [43, -30, '#8fad84'], [50, -30, '#f6a542'], [36, -24, '#6eaada'], [43, -24, '#e2d792']].forEach(v => { s += cube(v[0], v[1], 5.5, 4.5, 0, .7, '#c49a6c') + cube(v[0] + .4, v[1] + .4, 4.7, 3.7, .7, 3.6, v[2]); }); g1(S(36, -18)[1], s); }
    claim(-4, -84, 58, -12); spots.factory = [27, -46, 14];
    // --- houses behind the centre, their rubbish out for collection day
    for (const [q0, face] of [[-87, 'S'], [-51, 'N']]) { let p = 150; while (p < 300 - 14) { const w = R(14, 19); if (free2(p, q0, p + w, q0 + 13, 1)) { house(p, q0, w, 13, face); if (rnd() < .5) put('bagbits', p + w * .5, face === 'S' ? q0 + 15.5 : q0 - 2.5, .26); } p += w + R(3, 6); } }
    for (let i = 0; i < 12; i++) tree2(R(150, 300), R(-34, -8), R(.7, .9));
    g1(S(318, -48)[1], dome(322, -50, 3.2, '#5d9844') + dome(322, -43, 3.2, '#4a78b0')); claim(318, -54, 326, -39);
    // --- a village with no collection: every household burns, buries or tips its own
    { const HT = [[346, -92, 5, 6], [372, -86, 4.600, 5.600], [398, -96, 5, 6], [362, -40, 5, 6], [392, -32, 4.600, 5.600], [430, -44, 5, 6], [456, -92, 4.600, 5.600], [486, -34, 5, 6], [470, -100, 4.400, 5.400], [420, -98, 4.400, 5.400]];
      HT.forEach(v => { if (free2(v[0] - v[2], v[1] - v[2], v[0] + v[2], v[1] + v[2], 1)) hut(v[0], v[1], v[2], v[3]); });
      fire(356, -78, .42); put('pileA', 350, -80, .34); fire(444, -30, .4); put('pileA', 438, -32, .32); fire(480, -86, .4);
      { const [x, y] = S(412, -24); out.ground.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="7" ry="2.8" fill="#6b5a44" stroke="${INK}" stroke-width=".5"/><ellipse cx="${f(x)}" cy="${f(y + .5)}" rx="5.4" ry="1.9" fill="#4a3d2e"/>`); put('litterbits', 412, -24, .3); put('bagbits', 418, -20, .26); claim(402, -30, 422, -18); }
      put('pileB', 500, -52, .4); put('litterbits', 506, -46, .36); put('bagbits', 496, -44, .3);
      banana(340, -34, 1); banana(408, -84, .9); banana(446, -70, 1); banana(376, -26, .9); goat(424, -74, '#f4f1ea'); goat(380, -62, '#a97c50'); goat(504, -44, '#58595b');
      g1(S(388, -66)[1], cyl(390, -68, 2.4, 2.4, '#bcbec0') + line([[390, -68, 2.4], [390, -68, 6]], `stroke="${INK}" stroke-width=".6"`) + line([[388.500, -68, 5.400], [392.500, -68, 5.400]], `stroke="${INK}" stroke-width=".6"`));
      for (let i = 0; i < 16; i++) tree2(R(330, 516), R(-112, -12), R(.7, .95));
      spots.hamlet = [420, -62, 6]; }
    // --- wooded hills along the back, wind turbines on the ridge
    mound(592, -62, 56, 28, 26, '#a3c784', 11, 22); mound(694, -68, 68, 32, 36, '#9cc27e', 12, 30); mound(802, -70, 60, 30, 28, '#a3c784', 13, 22); mound(886, -58, 42, 24, 18, '#aacb88', 14, 12);
    [[592, -62, 26], [694, -68, 36], [802, -70, 28]].forEach(([p, q, z], i) => { const [x, y] = S(p, q, z), H2 = 40, hub = [x, y - H2], a0 = [.5, 2.1, 3.9][i]; let b = ''; for (let k = 0; k < 3; k++) { const t = a0 + k * 2.094, ex = hub[0] + Math.cos(t) * 17, ey = hub[1] + Math.sin(t) * 17; b += `<path d="M${f(hub[0])} ${f(hub[1])}L${f(hub[0] + Math.cos(t + .16) * 6)} ${f(hub[1] + Math.sin(t + .16) * 6)}L${f(ex)} ${f(ey)}Z" fill="#fff" stroke="${INK}" stroke-width=".4" stroke-linejoin="round"/>`; }
      out.top.unshift(`<g class="turb"><path d="M${f(x - 1.1)} ${f(y)}L${f(hub[0] - .6)} ${f(hub[1])}h1.2L${f(x + 1.1)} ${f(y)}Z" fill="#f4f1ea" stroke="${INK}" stroke-width=".4"/><g class="rotor" style="transform-origin:${f(hub[0])}px ${f(hub[1])}px">${b}</g><circle cx="${f(hub[0])}" cy="${f(hub[1])}" r="1.5" fill="#d1d3d4" stroke="${INK}" stroke-width=".4"/></g>`); });
    for (let i = 0; i < 70; i++) tree2(R(530, 1050), R(-118, -6), R(.75, 1.05));
    // a bear in the woods (for Bear Bones Science)
    // (redrawn 18 Dec 2026, Ed: "a bit more like a bear"): the shoulder hump, a low head with a long snout and a paler muzzle,
    // round ears, thick legs mid-stride, a stub of a tail
    { const [x, y] = S(657, -21), B = '#7a5638', D = '#5a3f28', L = '#b58a62', O = `stroke="${INK}" stroke-width=".8" stroke-linejoin="round"`;
      const leg = (dx, c) => `<path d="M${12.6 + dx} -7L${12.8 + dx} -.3Q${13.2 + dx} .3 ${15.6 + dx} .2Q${16.3 + dx} -.1 ${15.7 + dx} -.9L${15.8 + dx} -6.6Z" fill="${c}" ${O}/>`;
      const hind = (dx, c) => `<path d="M${.3 + dx} -8.4C${-.3 + dx} -5 ${.5 + dx} -2 ${.9 + dx} -.3Q${1.3 + dx} .3 ${3.8 + dx} .2Q${4.5 + dx} -.1 ${3.9 + dx} -.9L${4.5 + dx} -6.2Z" fill="${c}" ${O}/>`;
      const g = leg(-2.2, D) + hind(2.4, D)
        + `<ellipse cx="-1" cy="-9.4" rx=".9" ry=".8" fill="${B}" ${O}/>`
        + `<path d="M-1 -7.6C-1.6 -11 1 -12.2 4 -12.1C7 -12 9 -12.6 11.6 -14.1C13.6 -14.8 15.6 -13.2 16.6 -11.1C17.6 -9 17.5 -6.4 15.4 -5L2 -4.7C0 -4.7 -.9 -6 -1 -7.6Z" fill="${B}" ${O}/>`
        + `<path d="M2.4 -11.3C5.4 -11.4 8.6 -11.8 11.4 -13.3" fill="none" stroke="#9a7350" stroke-width=".7" stroke-linecap="round"/>`
        + leg(0, B) + hind(0, B)
        + `<circle cx="18.7" cy="-14" r=".95" fill="${D}" ${O}/>`
        + `<path d="M15.6 -12.4C16.3 -14 19.4 -14.4 20.6 -12.3L23 -10.5C23.9 -9.9 23.5 -8.4 22.4 -8.3L19.4 -8C17.4 -7.8 15.5 -9 15.3 -10.7Z" fill="${B}" ${O}/>`
        + `<path d="M20.4 -11.7L22.9 -10.2C23.5 -9.7 23.2 -8.6 22.4 -8.5L20.2 -8.3C19.6 -9 19.7 -10.9 20.4 -11.7Z" fill="${L}"/>`
        + `<circle cx="17.2" cy="-13.7" r="1.05" fill="${B}" ${O}/><circle cx="17.2" cy="-13.7" r=".45" fill="${D}"/>`
        + `<circle cx="23.2" cy="-9.7" r=".6" fill="${INK}"/><circle cx="19.9" cy="-11.5" r=".36" fill="${INK}"/>`;
      g1(y, `<g transform="translate(${f(x - 6.2)} ${f(y)}) scale(.56)">${g}</g>`); claim(640, -28, 658, -16); spots.bear = [648, -22, 4]; }
    // --- waste dumped in a lay-by on the coast road
    pad(1052, 44, 1076, 70, '#cdbf9f', '#a89a78');
    put('pileB', 1064, 58, .5); put('bagbits', 1058, 64, .42); put('bagbits', 1070, 50, .36); put('litterbits', 1066, 66, .4);
    g1(S(1056, 56)[1], cube(1055, 50, 3, 3, 0, 6, '#f4f1ea') + `<ellipse cx="${f(S(1062, 68)[0])}" cy="${f(S(1062, 68)[1] - .8)}" rx="2.4" ry="1" fill="none" stroke="${INK}" stroke-width="1.1"/><ellipse cx="${f(S(1066, 70)[0])}" cy="${f(S(1066, 70)[1] - .8)}" rx="2.4" ry="1" fill="none" stroke="${INK}" stroke-width="1.1"/>`);
    claim(1052, 44, 1076, 70); spots.flytip = [1064, 58, 4];
    // waste tipped on the river bank upstream
    put('pileA', 986, -52, .4); put('litterbits', 992, -46, .36); put('bagbits', 982, -44, .3);

    // ================= the cove beyond the hotels =================
    // --- a lighthouse on the point, a cottage below it
    { const p = 1100, q = 208; g1(S(p, q)[1] + 1, cyl(p, q, 5.2, 2, '#bcbec0') + cyl(p, q, 3.8, 8, '#f4f1ea', 2) + cyl(p, q, 3.5, 6, '#de4e2b', 10) + cyl(p, q, 3.2, 8, '#f4f1ea', 16) + cyl(p, q, 4.2, 1, '#58595b', 24) + cyl(p, q, 2.4, 4.4, '#fbe9a0', 25, '#de4e2b') + `<path d="M${at(p - 2.4, q, 29.400)}L${at(p, q, 33)}L${at(p + 2.4, q, 29.400)}Z" fill="#de4e2b" ${ST}/>`); claim(p - 6, q - 6, p + 6, q + 6);
      bld(1082, 214, 12, 10, 6.5, '#f4efe4', '#c75b3f', {ridge: 'p', q: [[2, 2.400, 3, 2.400], [7.4, 0, 2.6, 4.6, '#5f7f99']]});
      spots.lighthouse = [1100, 208, 14]; }
    // --- a beach clean: volunteers bagging what has washed up along the tide line
    { for (let t = .05; t < 1; t += .09) { const p = lerp(1128, 1036, t) - 8, q = lerp(242, 340, t) - 5; litter(p + R(-2, 2), q + R(-2, 2), 5, 3.4); }
      put('litterbits', 1096, 262, .4); put('bagbits', 1112, 246, .34);
      sacks(1086, 258, 5, '#f4f1ea'); sacks(1056, 294, 3, '#f4f1ea');
      if (!LIVE) { man('pkman', 1104, 244, .46); man('pdman', 1074, 280, .46, true); man('plman', 1044, 316, .46); }
      for (const v of [[1112, 224], [1096, 236], [1060, 278]]) palm(v[0], v[1], R(.85, 1));
      for (let i = 0; i < 14; i++) tree2(R(1018, 1118), R(96, 232), R(.75, 1));
      spots.cleanup = [1080, 276, 2]; }

    // ================= on the river =================
    // --- a floating boom slung across the river: it holds back some of what floats down, until someone empties it
    { const A = [662, 623], B = [655, 657], C = [667, 643]; let s = `<path d="M${at(A[0], A[1], .4)}Q${at(C[0], C[1], .4)} ${at(B[0], B[1], .4)}" fill="none" stroke="#b5442a" stroke-width=".7"/>`, l2 = '';
      for (let i = 0; i <= 12; i++) { const u = i / 12, a1 = lerp(A[0], C[0], u), b1 = lerp(A[1], C[1], u), a2 = lerp(C[0], B[0], u), b2 = lerp(C[1], B[1], u), [x, y] = S(lerp(a1, a2, u), lerp(b1, b2, u), .5); s += `<circle cx="${f(x)}" cy="${f(y)}" r=".95" fill="#f6a542" stroke="${INK}" stroke-width=".3"/>`; }
      for (let i = 0; i < 34; i++) { const u = R(.08, .92), a1 = lerp(A[0], C[0], u), b1 = lerp(A[1], C[1], u), a2 = lerp(C[0], B[0], u), b2 = lerp(C[1], B[1], u), k = R(1, 9) * (1 - Math.abs(u - .5) * 1.2), [x, y] = S(lerp(a1, a2, u) - k * .93, lerp(b1, b2, u) - k * .36, .3); l2 += `<rect x="${f(x)}" y="${f(y)}" width="${f(R(.8, 1.7))}" height="${f(R(.5, 1))}" fill="${pick(['#ffffff', '#95d7df', '#f6a542', '#de4e2b', '#edc721', '#6eaada'])}" stroke="${INK}" stroke-width=".15"/>`; }
      s += [A, B].map(v => line([[v[0], v[1], 0], [v[0], v[1], 3]], `stroke="#6b4a2e" stroke-width="1"`)).join('');
      g1(S(B[0], B[1])[1], l2 + s); spots.boom = [660, 640, 1]; }

    // ================= out at sea =================
    // --- a ship loading bales of plastic waste for export (not counted in SPOT, which stops at the border)
    { const p0 = 1088, q0 = 500, L = 78, Wd = 15, H2 = 6, q1 = q0 + Wd, qm = q0 + Wd / 2, pb = p0 + L * .84;
      let s = poly([[p0, q1, 0], [pb, q1, 0], [p0 + L, qm, 0], [p0 + L, qm, H2 + 1.6], [pb, q1, H2], [p0, q1, H2]], `fill="#3d4f66" ${ST}`) + poly([[p0, q1, 0], [pb, q1, 0], [p0 + L, qm, 0], [p0 + L, qm, 1.4], [pb, q1, 1.4], [p0, q1, 1.4]], `fill="#b5442a"`) + poly([[p0, q0, 0], [p0, q1, 0], [p0, q1, H2], [p0, q0, H2]], `fill="#33435a" ${ST}`);
      s += poly([[p0, q0, H2], [pb, q0, H2], [p0 + L, qm, H2 + 1.6], [pb, q1, H2], [p0, q1, H2]], `fill="#b9c3c9" ${ST}`);
      s += prism(p0 + 2, q0 + 2, p0 + 14, q1 - 2, H2, H2 + 11, '#f4f1ea', '#d9d4c8', '#e6e1d3') + win(p0 + 3, q1 - 2, H2 + 7.4, 10, 2.2, 'q') + win(p0 + 3, q1 - 2, H2 + 3, 10, 2, 'q') + win(p0 + 2, q0 + 3.5, H2 + 7.4, 8, 2.2, 'p') + cyl(p0 + 6, qm, 2, 6, '#de4e2b', H2 + 11, '#231f20');
      const C2 = ['#de6133', '#4a78b0', '#5d9844', '#c49a6c', '#8a8c8f'];
      for (let i = 0; i < 5; i++) s += cube(p0 + 17 + i * 9, q0 + 2, 8.2, Wd - 4, H2, i === 4 ? 4.6 : 5, C2[i]) + (i < 3 ? cube(p0 + 17 + i * 9, q0 + 2, 8.2, Wd - 4, H2 + 5, 5, C2[(i + 2) % 5]) : '');
      BALE.forEach((c, i) => { s += cube(p0 + 44.5 + (i % 3) * 5.4, q0 + 3 + Math.floor(i / 3) * 4.8, 5, 4.4, H2 + 5, 4, c); });
      g1(S(p0, q1)[1], `<g class="bob">${s}</g>`);
      out.top.push(`<path d="M${at(p0 - 3, q1 + 3)}q2-1.400 4 0t4 0M${at(p0 + 20, q1 + 5)}q2-1.400 4 0t4 0M${at(p0 + 50, q1 + 4)}q2-1.400 4 0t4 0M${at(p0 - 10, qm)}q2-1.400 4 0t4 0" fill="none" stroke="#fff" stroke-width=".7"/>`);
      spots.ship = [p0 + 38, qm, 8]; }
    // --- a fishing boat hauling its net; fishing gear lost at sea is plastic too (sea-based sources are not counted in SPOT)
    { const p = 868, q = 884; let s = poly([[p - 3, q, 0], [p - 3, q + 8, 0], [p - 3, q + 8, 3], [p - 3, q, 3]], `fill="#3d6796" ${ST}`) + poly([[p - 3, q + 8, 0], [p + 18, q + 8, 0], [p + 25, q + 4, 3], [p + 20, q + 8, 3], [p - 3, q + 8, 3]], `fill="#4a78b0" ${ST}`) + poly([[p - 3, q, 3], [p + 20, q, 3], [p + 25, q + 4, 3], [p + 20, q + 8, 3], [p - 3, q + 8, 3]], `fill="#f1e2b8" stroke="${INK}" stroke-width=".45"`) + prism(p + 10, q + 1.5, p + 17, q + 6.5, 3, 8.5, '#f4f1ea', '#d9d4c8', '#de4e2b') + line([[p + 3, q + 4, 3], [p + 3, q + 4, 14], [p - 6, q + 4, 6]], `stroke="${INK}" stroke-width=".6"`);
      g1(S(p + 23, q + 8)[1], `<g class="bob" style="animation-delay:-1.7s">${s}</g>`);
      let n = `<path d="M${at(p - 6, q + 4, 6)}Q${at(p - 20, q + 6)} ${at(p - 38, q + 16)}" fill="none" stroke="#3f7f6c" stroke-width=".6" stroke-dasharray="1.2 1"/><path d="M${at(p - 16, q + 2)}Q${at(p - 30, q + 2)} ${at(p - 42, q + 12)}Q${at(p - 30, q + 20)} ${at(p - 14, q + 12)}Z" fill="#6fae9a" fill-opacity=".35" stroke="#3f7f6c" stroke-width=".45" stroke-dasharray="1 .8"/>`;
      for (let i = 0; i < 6; i++) { const [x, y] = S(p - 16 - i * 5, q + 2 + (i > 3 ? (i - 3) * 4 : 0)); n += `<circle cx="${f(x)}" cy="${f(y)}" r=".9" fill="#f6a542" stroke="${INK}" stroke-width=".3"/>`; }
      // a lost net drifting, a turtle caught beside it
      const [gx, gy] = S(990, 870), [tx, ty] = S(1004, 878);
      n += `<path d="M${f(gx - 9)} ${f(gy)}q4-4.600 9-1.600t9-1q1 3.600-4 5t-9-.6t-5-1.800Z" fill="#6fae9a" fill-opacity=".4" stroke="#3f7f6c" stroke-width=".45" stroke-dasharray="1 .8"/><circle cx="${f(gx - 5)}" cy="${f(gy - 2)}" r=".8" fill="#f6a542" stroke="${INK}" stroke-width=".3"/><circle cx="${f(gx + 6)}" cy="${f(gy - 2.600)}" r=".8" fill="#f6a542" stroke="${INK}" stroke-width=".3"/>`;
      n += `<g><path d="M${f(tx - 3.4)} ${f(ty - 1)}l-2.600-1.400M${f(tx - 3)} ${f(ty + 1)}l-2.400 1.600M${f(tx + 2.4)} ${f(ty - 1.2)}l1.800-1.800M${f(tx + 2.4)} ${f(ty + 1.2)}l1.600 1.800" stroke="#5f8f4e" stroke-width="1.2" stroke-linecap="round"/><ellipse cx="${f(tx)}" cy="${f(ty)}" rx="3.6" ry="2.3" fill="#7fae5f" stroke="${INK}" stroke-width=".4"/><path d="M${f(tx - 2)} ${f(ty)}h4M${f(tx)} ${f(ty - 1.6)}v3.200" stroke="#4f7f3f" stroke-width=".35"/><circle cx="${f(tx + 4.4)}" cy="${f(ty)}" r="1.1" fill="#7fae5f" stroke="${INK}" stroke-width=".35"/></g>`;
      out.top.push(n); spots.net = [p - 8, q + 8, 4]; }
    // --- a drift of floating debris, gathered by wind and current
    { let s = ''; for (let i = 0; i < 46; i++) { const t = R(0, 6.283), d = Math.sqrt(rnd()), [x, y] = S(1062 + Math.cos(t) * d * 30, 668 + Math.sin(t) * d * 16); s += `<rect x="${f(x)}" y="${f(y)}" width="${f(R(.9, 2))}" height="${f(R(.6, 1.2))}" fill="${pick(['#ffffff', '#95d7df', '#f6a542', '#de4e2b', '#edc721', '#6eaada', '#f4f1ea'])}" stroke="${INK}" stroke-width=".15"/>`; }
      out.top.push(s); put('litterbits', 1058, 664, .42); put('bagbits', 1046, 672, .3);
      // gulls over it
      let gl = ''; [[1050, 656, 16], [1072, 660, 22], [1064, 676, 12]].forEach(v => { const [x, y] = S(v[0], v[1], v[2]); gl += `<path class="gull" style="animation-delay:-${f(v[2] * .4)}s" d="M${f(x - 3)} ${f(y - 1)}q1.600-1.600 3 0q1.400-1.600 3 0" fill="none" stroke="${INK}" stroke-width=".7" stroke-linecap="round"/>`; });
      out.top.push(gl); spots.drift = [1062, 668, 0]; }
    // a buoy marking the channel
    { const [x, y] = S(1010, 760); out.top.push(`<g class="bob" style="animation-delay:-.8s"><path d="M${f(x - 2)} ${f(y)}l.8-5h2.400l.8 5Z" fill="#de4e2b" stroke="${INK}" stroke-width=".4"/><path d="M${f(x)} ${f(y - 5)}v-3" stroke="${INK}" stroke-width=".5"/></g><path d="M${f(x - 4)} ${f(y + .6)}q2-1.200 4 0t4 0" fill="none" stroke="#fff" stroke-width=".6"/>`); }
    // gulls over the working face of the landfill and the open dump: they scatter what they pick at
    { let gl = ''; [[36, 672, 26], [60, 690, 34], [74, 664, 22], [48, 700, 30], [744, 120, 30], [766, 132, 38], [730, 140, 26]].forEach((v, i) => { const [x, y] = S(v[0], v[1], v[2]); gl += `<path class="gull" style="animation-delay:-${f(i * .9)}s" d="M${f(x - 3)} ${f(y - 1)}q1.600-1.600 3 0q1.400-1.600 3 0" fill="none" stroke="${INK}" stroke-width=".7" stroke-linecap="round"/>`; }); out.top.push(gl); }
    // ================= signs, small enough to need zooming in =================
    // a board painted on a wall that faces us (the +q face, from p0 to p1, between heights z0 and z1)
    const wallSign = (p0, p1, q, z0, z1, txt, bg, fg, key) => { const [x, y] = S(p0, q, z1), a = Math.SQRT1_2, b = -K * Math.SQRT1_2, L = p1 - p0, H = z1 - z0, fs = H * .62;
      g1(key != null ? key : S(p0 - .5, q + .5)[1], `<g class="sgn" transform="matrix(${f(a)} ${f(b)} 0 1 ${f(x)} ${f(y)})"><rect width="${f(L)}" height="${f(H)}" fill="${bg}" stroke="${INK}" stroke-width=".3"/><text x="${f(L / 2)}" y="${f(H * .5 + fs * .36)}" font-size="${f(fs)}" font-weight="700" text-anchor="middle" textLength="${f(L - 1)}" lengthAdjust="spacingAndGlyphs" fill="${fg || INK}" font-family="Poppins,system-ui,sans-serif">${txt}</text></g>`); };
    sign(-80, 323, ['TRANSFER STATION', 'Dust carts only'], {bg: '#2f6f9f', fg: '#ffffff'});
    sign(-10, 323, ['RECYCLING CENTRE', 'Household waste · free'], {bg: '#2f9e53', fg: '#ffffff'});
    wallSign(152.6, 166.4, 835, 5.2, 6.8, 'JUNK SHOP · WE BUY PLASTIC', '#f6c344');
    sign(-36, 490, ['WEIGHBRIDGE', 'All vehicles stop'], {bg: '#ffffff'});
    sign(-80, 528, ['LEACHATE', 'Keep out'], {bg: '#ffffff'});
    sign(58, 815, ['CLOSED LANDFILL', 'Solar farm · keep off'], {bg: '#ffffff'});
    sign(321, 852, ['PLASTIC RECYCLING', 'Bales in, pellets out'], {bg: '#4a78b0', fg: '#ffffff'});
    sign(1078, 74, ['NO DUMPING', 'Offenders will be fined'], {bg: '#de4e2b', fg: '#ffffff'});
    sign(596, 852, ['FRESH FISH'], {bg: '#6eaada', fg: '#ffffff'});

    // ================= the sanitary landfill as a working site (Ed, 18 Dec 2026) =================
    // Every load is weighed in at the gate, then goes along the site road behind the landfill to the tipping area. The houses that
    // stood behind it are gone: the landfill's own yard is there, with its office, the machines that spread and compact the waste
    // and the soil that covers it each evening, screened from the main road by a hedge. The gas engine and flare stand by the solar
    // farm on the finished, capped part. (No random draws here, so nothing drawn after this moves.)
    const treeAt = (p, q, k, id) => item(S(p, q)[1], sprite(id || ['tree0', 'tree2', 'tree4', 'tree1'][Math.abs(Math.round(p * 7 + q * 3)) % 4], p, q, k), [p - 1, q - 1, p + 1, q + 1], sprBB(id || 'tree0', p, q, k));
    // the yard: gravel, fenced, its gate on the site road; a belt of woodland between it and the town to the west
    { const Y = [44, 490, 128, 574];
      out.ground.push(poly(rect(Y[0], Y[1], Y[2], Y[3]), `fill="#dcd6c6" stroke="#b4a39c" stroke-width=".8"`));
      out.ground.push(line([[86, Y[3] + 1.5], [Y[0] - 1.5, Y[3] + 1.5], [Y[0] - 1.5, Y[1] - 1.5], [Y[2] + 1.5, Y[1] - 1.5], [Y[2] + 1.5, Y[3] + 1.5], [100, Y[3] + 1.5]], `stroke="#808285" stroke-width=".8" stroke-dasharray="2 1.5"`));
      // a low clipped hedge along the main road screens the yard (low, and in short lengths each sorted by its own front corner, so
      // it never stands in front of a lorry on the road); a small wood fills the corner by the gate road
      { const HS = 'stroke="#6f9a4a" stroke-width=".35" stroke-linejoin="round"', b0 = 484, b1 = 485.8, z = 1.8;
        for (let a0 = 6; a0 < 130; a0 += 5) { const a1 = a0 + 5;
          item(S(a0, b1)[1] - .05, `<g>${poly([[a0, b1, 0], [a1, b1, 0], [a1, b1, z], [a0, b1, z]], `fill="#8cbf5f" ${HS}`)}${poly([[a0, b0, 0], [a0, b1, 0], [a0, b1, z], [a0, b0, z]], `fill="#7fb355" ${HS}`)}${poly([[a0, b0, z], [a1, b0, z], [a1, b1, z], [a0, b1, z]], `fill="#a3d073" ${HS}`)}</g>`, [a0, b0, a1, b1]); } }
      [10, 21, 32].forEach((p, i) => [496, 508, 520, 532, 544, 556, 568].forEach((q, j) => treeAt(p + ((i + j) % 2) * 4, q + (i % 2) * 3, .78 + ((i * 7 + j * 3) % 5) * .05)));
      // the site office: two cabins stacked, stairs up the end, the landfill's name on the front
      bld(47, 560, 26, 10, 5, '#f4efe4', '#8fa3b5', {q: [[2, 0, 3, 4, '#5f7f99'], [8, 1.6, 5, 2.4], [16, 1.6, 5, 2.4]], p: [[3, 1.6, 4, 2.4]]});
      g1(S(47, 570)[1] + .2, prism(48, 560.5, 72, 569.5, 5, 10, '#f4efe4', shade('#f4efe4', .86), '#d1d3d4') + [[50, 2], [56, 2], [62, 2], [68, 1.6]].map(v => poly([[v[0], 569.5, 6.4], [v[0] + 3.4, 569.5, 6.4], [v[0] + 3.4, 569.5, 8.6], [v[0], 569.5, 8.6]], `fill="#95d7df" stroke="${INK}" stroke-width=".35"`)).join('')
        + line([[73, 570, 0], [73, 564, 5]], `stroke="${INK}" stroke-width=".9"`) + line([[73, 570, 0], [73, 564, 5]], `stroke="#a7a9ac" stroke-width=".45" stroke-dasharray=".6 .6"`));
      wallSign(51, 69, 569.5, 10.3, 11.9, 'SANITARY LANDFILL', '#2f6f9f', '#ffffff');
      // staff cars
      big(80, 560, () => car(80, 560, 'q', '#de4e2b')); big(92, 560, () => car(92, 560, 'q', '#6eaada'));
      // the soil kept to cover the waste at the end of each day
      mound(104, 510, 20, 12, 7, '#b08a5c', 4, 0);
      // a bulldozer, parked (the compactor is out on the working face, below)
      { const p = 80, q = 532, Y_ = '#edc721'; let t = cube(p, q, 11, 1.6, 0, 2.6, '#3b3a3c') + cube(p, q + 4.6, 11, 1.6, 0, 2.6, '#3b3a3c') + cube(p + 1, q + 1, 9, 4.6, 1.4, 3.4, Y_) + cube(p + 1.4, q + 1.2, 4.4, 4, 4.8, 4.2, '#f6d75a');
        t += poly([[p + 1.4, q + 5.2, 5.6], [p + 5.8, q + 5.2, 5.6], [p + 5.8, q + 5.2, 8.4], [p + 1.4, q + 5.2, 8.4]], `fill="#95d7df" stroke="${INK}" stroke-width=".35"`);
        t += poly([[p + 12.6, q - 1, 0], [p + 12.6, q + 7.2, 0], [p + 13.2, q + 7.2, 3.8], [p + 13.2, q - 1, 3.8]], `fill="#d1b62d" stroke="${INK}" stroke-width=".5"`);
        g1(S(p, q + 7.2)[1], t); }
      claim(Y[0], Y[1], Y[2], Y[3]); spots.lfyard = [80, 536, 6]; }
    // the gas plant by the solar farm: the vents on the cap feed a header pipe to the engine, which makes electricity; a flare burns the rest
    { const pipe = line([[108, 796, 1.2], [124, 796, 1.2], [124, 790, 1.2], [128, 790, 1.2]], `stroke="#edc721" stroke-width="1.2" stroke-linejoin="round"`) + line([[124, 796, 1.2], [124, 804, 1.2], [134, 804, 1.2]], `stroke="#edc721" stroke-width="1.2" stroke-linejoin="round"`);
      out.ground.push(poly(rect(126, 782, 148, 812), `fill="#d1d3d4" stroke="#939598" stroke-width=".7"`)); fence(126, 782, 148, 812);
      g1(S(128, 794)[1], pipe + cube(128, 784, 14, 8, 0, 6.5, '#5d9844') + line([[131, 788, 6.5], [131, 788, 10.5]], `stroke="#808285" stroke-width="1.2"`) + line([[140, 790, 6.5], [146, 790, 6.5], [146, 790, 0]], `stroke="#3b3a3c" stroke-width=".7"`));
      g1(S(138, 806)[1], cyl(138, 805, 1.5, 17, '#a7a9ac') + `<path class="flick" d="M${at(138, 805, 17)}q-2.600-3.600 0-7.400q.6 2.200 1.700 1.700q1.900 2.900-1.700 5.700Z" fill="#f6a542" stroke="#de4e2b" stroke-width=".5"/>`);
      claim(124, 780, 150, 814); spots.gas = [136, 796, 8];
      sign(146, 814, ['DANGER', 'Landfill gas · no smoking'], {bg: '#edc721'}); }
    // on the working face: a compactor (steel wheels with teeth) drives back and forth over the waste tipped that day, crushing it
    // down so it takes less room; in the capped cells behind, the gas wells. Drawn into the landfill's own clip, below the rim.
    { const compactor = (p, q, z) => { const Y_ = '#edc721'; let t = cube(p, q, 13, 6, z + 2.6, 4.4, Y_) + cube(p + 6.5, q + .8, 5, 4.4, z + 7, 4.6, '#f6d75a');
        t += poly([[p + 7, q + 5.2, z + 7.6], [p + 11, q + 5.2, z + 7.6], [p + 11, q + 5.2, z + 10.8], [p + 7, q + 5.2, z + 10.8]], `fill="#95d7df" stroke="${INK}" stroke-width=".35"`);
        for (const u of [2.4, 11]) { const [x, y] = S(p + u, q + 6.4, z + 2.8); t += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="3.1" ry="3.1" fill="#58595b" stroke="${INK}" stroke-width=".5"/><ellipse cx="${f(x)}" cy="${f(y)}" rx="1.2" ry="1.2" fill="#a7a9ac" stroke="${INK}" stroke-width=".35"/>`;
          for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; t += `<path d="M${f(x + Math.cos(a) * 3.1)} ${f(y + Math.sin(a) * 3.1)}l${f(Math.cos(a) * .9)} ${f(Math.sin(a) * .9)}" stroke="${INK}" stroke-width=".7"/>`; } }
        t += poly([[p + 13, q - .5, z + .3], [p + 15.5, q - .5, z + .3], [p + 15.5, q + 6.5, z + .3], [p + 13, q + 6.5, z + 4]], `fill="#808285" stroke="${INK}" stroke-width=".45"`);
        return t; };
      const w_ = -LF.w, well = (p, q) => cyl(p, q, .9, 4.2, '#a7a9ac', w_, '#58595b') + line([[p, q, w_ + 3.4], [p + 2.6, q, w_ + 3.4]], `stroke="#edc721" stroke-width=".7"`);
      const [dx, dy] = (a => [a[0] - S(0, 0)[0], a[1] - S(0, 0)[1]])(S(16, 0));   // 16 units along the face, on screen
      out.pit.push(`<g clip-path="url(#lfclip)">${[[16, 626], [38, 640], [60, 624], [80, 642], [26, 648], [90, 626]].map(v => well(v[0], v[1])).join('')}`
        + `<g class="lfcomp" style="--dx:${f(dx)}px;--dy:${f(dy)}px">${compactor(34, 672, w_)}</g></g>`);
      spots.lfface = [48, 678, -6]; }
    wallSign(-110, -86, 378, 13.3, 14.8, 'CLEANSING DEPOT', '#2f6f9f', '#ffffff', S(-124, 378)[1] + .05);   // over the depot's doors
    // City Hall (Ed, 18 Dec 2026): its name over the portico. The council runs the waste service and keeps its records;
    // its card says so.
    { const pm = 189, pa = pm - 11.6, pb = pm + 11.6, qf = 228, hp = 18 * .78;
      wallSign(pa + 1.5, pb - 1.5, qf, hp + .25, hp + 1.85, 'CITY HALL', '#f4efe4', INK, S(160, 228)[1] + .05);
      spots.hall = [189, 204, 14]; }
  });
  // <<< round7
  // ---------- the open dump, redone (Ed, 18 Dec 2026): a tall mound of waste with things on it that stand out, one small fire
  // instead of smoke everywhere, the pickers' paths up its face and their store at its left foot, where they sort what they
  // bring down. From its own random stream, so nothing else in the town moves.
  const HEAP = {pc: 726, qc: 108, rp: 58, rq: 30, H: 36, top: .2, N: 16};
  const heapW = t => 1 + .07 * Math.sin(3 * t + 1) + .05 * Math.cos(5 * t + 2);
  const heapD = (p, q) => { const a = (p - HEAP.pc) / HEAP.rp, b = (q - HEAP.qc) / HEAP.rq; return Math.hypot(a, b) / heapW(Math.atan2(b, a)); };
  // the height above the ground: a flat top where the waste is tipped, falling away at about the same slope all round
  const heapG = d => d >= 1 ? 0 : d <= HEAP.top ? 1 : 1 - Math.pow((d - HEAP.top) / (1 - HEAP.top), 1.15);
  const heapZ = (p, q) => HEAP.H * heapG(heapD(p, q));
  // the drawn mound is N layers; what stands on it stands on the layer that shows there
  const heapZs = (p, q) => { const z = heapZ(p, q); return Math.floor(z / HEAP.H * HEAP.N + 1e-6) * HEAP.H / HEAP.N; };
  extraC(() => {
    const {pc, qc, rp, rq, H, N} = HEAP, ST5 = `stroke="${INK}" stroke-width=".45" stroke-linejoin="round"`;
    const at = (p, q, z) => { const v = S(p, q, z || 0); return f(v[0]) + ' ' + f(v[1]); };
    const ring = (d, z) => { const L = []; for (let j = 0; j < 64; j++) { const t = j / 64 * Math.PI * 2, w = heapW(t) * d; L.push([pc + Math.cos(t) * rp * w, qc + Math.sin(t) * rq * w, z]); } return L; };
    const dOf = g => g >= 1 ? HEAP.top : HEAP.top + (1 - HEAP.top) * Math.pow(1 - g, 1 / 1.15);
    const inHeap = (p, q, m) => heapD(p, q) < 1 - (m || 0);
    // the mound, one layer at a time from the bottom: each a little lighter, flecked with what it is made of
    const TER = ['#6b645b', '#81796e', '#988e80', '#b1a694'];
    const FLECK = ['#ffffff', '#ffffff', '#f4f1ea', '#95d7df', '#6eaada', '#3b3a3c', '#58595b', '#de4e2b', '#f6a542', '#edc721', '#2f9e53', '#8fad84', '#bcbec0'];
    const fl = Array.from({length: N}, () => '');
    for (let i = 0; i < 2600; i++) { const p = R(pc - rp * 1.1, pc + rp * 1.1), q = R(qc - rq * 1.1, qc + rq * 1.1); if (!inHeap(p, q, .02)) continue;
      const z = heapZs(p, q), k = Math.min(N - 1, Math.round(z / H * N)), [x, y] = S(p, q, z), c = pick(FLECK), w = R(.7, 1.9), h = R(.45, 1.1);
      fl[k] += rnd() < .3 ? `<path d="M${f(x)} ${f(y)}l${f(w)} ${f(-h * .4)}l${f(-w * .3)} ${f(h)}z" fill="${c}"/>` : `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${c}"/>`; }
    // bin bags, mostly white, a few black and blue, tied at the neck
    for (let i = 0; i < 520; i++) { const p = R(pc - rp, pc + rp), q = R(qc - rq, qc + rq); if (!inHeap(p, q, .05)) continue;
      const z = heapZs(p, q), k = Math.min(N - 1, Math.round(z / H * N)), [x, y] = S(p, q, z), r = R(.9, 1.6), c = rnd() < .72 ? '#ffffff' : pick(['#3b3a3c', '#6eaada', '#f4f1ea', '#95d7df']);
      fl[k] += `<path d="M${f(x - r)} ${f(y)}q0 ${f(-r * 1.3)} ${f(r)} ${f(-r * 1.3)}q${f(r)} 0 ${f(r)} ${f(r * 1.3)}z" fill="${c}" stroke="${INK}" stroke-width=".25"/><path d="M${f(x - .3)} ${f(y - r * 1.3)}l.3 -.6l.3 .6" fill="none" stroke="${INK}" stroke-width=".25"/>`; }
    // its outline on screen: the hull of every layer, filled with the darkest colour and inked, so the mound reads as one heap
    const all = []; for (let k = 0; k <= N; k++) P3(ring(k ? dOf(Math.min(1, k / N)) : 1, Math.min(N, k) * H / N)).forEach(v => all.push(v));
    const hull = (() => { const a = all.slice().sort((u, v) => u[0] - v[0] || u[1] - v[1]), cr = (o, u, v) => (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]), lo = [], up = [];
      for (const v of a) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], v) <= 0) lo.pop(); lo.push(v); }
      for (const v of a.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], v) <= 0) up.pop(); up.push(v); }
      return lo.slice(0, -1).concat(up.slice(0, -1)); })();
    const hx = hull.map(v => v[0]), gid = 'heapsh' + (LIVE ? 'L' : '');
    let mound = `<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${f(Math.min(...hx))}" x2="${f(Math.max(...hx))}" y1="0" y2="0"><stop offset="0" stop-color="#231f20" stop-opacity=".34"/><stop offset=".55" stop-color="#231f20" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient></defs>`;
    mound += `<polygon points="${pts(hull)}" fill="${TER[0]}" stroke="${INK}" stroke-width=".8" stroke-linejoin="round"/>`;
    for (let k = 0; k < N; k++) { const z = k * H / N, d = k ? dOf(k / N) : 1;
      const ter = k % 4 === 0 && k;          // every fourth layer is the lip of a terrace, inked
      mound += `<polygon points="${pts(P3(ring(d, z)))}" fill="${TER[k >> 2]}" stroke="${ter ? INK : shade(TER[k >> 2], .9)}" stroke-width="${ter ? .6 : .45}" stroke-linejoin="round"/>` + fl[k]; }
    // light from the right: the left flank in shade
    mound += `<polygon points="${pts(hull)}" fill="url(#${gid})"/><polygon points="${pts(hull)}" fill="none" stroke="${INK}" stroke-width=".8" stroke-linejoin="round"/>`;
    // the whole mound sorts by its back edge: what is behind it is drawn first and hidden, what stands on it or in front comes after
    item(Math.min(...ring(1, 0).map(v => S(v[0], v[1])[1])) - .5, `<g>${mound}</g>`);

    // ---- things that stand out on it, each sorted by where it stands
    const on = (p, q) => heapZs(p, q);
    const g1 = (p, q, s, fp) => { item(S(p, q)[1], `<g>${s}</g>`, fp || [p - 1, q - 1, p + 1, q + 1], null); };   // sorted by its nearest corner (p, q)
    const cyl = (p, q, r, h, col, z0, top) => { const [x, y] = S(p, q, z0 || 0), ry = r * K * Math.SQRT2 * .72; return `<path d="M${f(x - r)} ${f(y)}A${f(r)} ${f(ry)} 0 0 0 ${f(x + r)} ${f(y)}V${f(y - h)}A${f(r)} ${f(ry)} 0 0 1 ${f(x - r)} ${f(y - h)}Z" fill="${col}" ${ST5}/><ellipse cx="${f(x)}" cy="${f(y - h)}" rx="${f(r)}" ry="${f(ry)}" fill="${top || shade(col, 1.12)}" ${ST5}/>`; };
    const cube = (p0, q0, w, d, z0, h, c) => prism(p0, q0, p0 + w, q0 + d, z0, z0 + h, c, shade(c, .84), shade(c, 1.12));
    // tyres, stacked or lying about
    const tyres = (p, q, n) => { const z = on(p, q); let s = ''; for (let i = 0; i < n; i++) { const [x, y] = S(p + (i % 2) * .5, q, z + i * 1.3), r = 2.5, ry = r * K * Math.SQRT2 * .72;
      s += `<path d="M${f(x - r)} ${f(y)}A${f(r)} ${f(ry)} 0 0 0 ${f(x + r)} ${f(y)}V${f(y - 1.3)}A${f(r)} ${f(ry)} 0 0 1 ${f(x - r)} ${f(y - 1.3)}Z" fill="#3b3a3c" ${ST5}/><ellipse cx="${f(x)}" cy="${f(y - 1.3)}" rx="${f(r)}" ry="${f(ry)}" fill="#58595b" ${ST5}/><ellipse cx="${f(x)}" cy="${f(y - 1.3)}" rx="${f(r * .48)}" ry="${f(ry * .48)}" fill="#231f20"/>`; }
      g1(p - 1.8, q + 1.8, s, [p - 2.5, q - 2.5, p + 2.5, q + 2.5]); };
    // a fridge standing, one lying on its back
    const fridge = (p, q, lying) => { const z = on(p, q); if (lying) { g1(p, q + 4, cube(p, q, 8, 4, z, 3.4, '#f4f1ea') + `<path d="M${at(p + 5.6, q + 4, z + .4)}L${at(p + 5.6, q + 4, z + 3)}" stroke="${INK}" stroke-width=".35"/>`, [p, q, p + 8, q + 4]); return; }
      g1(p, q + 3.4, cube(p, q, 3.6, 3.4, z, 8.2, '#f4f1ea') + `<path d="M${at(p, q + 3.4, z + 5.4)}L${at(p + 3.6, q + 3.4, z + 5.4)}M${at(p + 3, q + 3.4, z + 6.2)}L${at(p + 3, q + 3.4, z + 7.6)}M${at(p + 3, q + 3.4, z + 2.6)}L${at(p + 3, q + 3.4, z + 4.6)}" stroke="${INK}" stroke-width=".4"/>`, [p, q, p + 3.6, q + 3.4]); };
    // a washing machine with its round door
    const washer = (p, q) => { const z = on(p, q), [x, y] = S(p + 1.8, q + 3.4, z + 2.1); g1(p, q + 3.4, cube(p, q, 3.4, 3.4, z, 4, '#e6e1d3') + `<ellipse cx="${f(x + 1.2)}" cy="${f(y)}" rx="1.05" ry="1.25" fill="#6e8fa8" ${ST5}/>`, [p, q, p + 3.4, q + 3.4]); };
    // a car with no wheels, gone to rust
    const wreck = (p, q) => { const z = on(p, q), RU = '#b5652b';
      let s = cube(p, q, 13, 6, z + .6, 3, RU) + cube(p + 3.4, q + .7, 6, 4.6, z + 3.6, 2.6, '#c47a3d');
      s += poly([[p + 3.6, q + 5.3, z + 4], [p + 9.2, q + 5.3, z + 4], [p + 9.2, q + 5.3, z + 5.8], [p + 3.6, q + 5.3, z + 5.8]], `fill="#95d7df" ${ST5}`) + poly([[p + 3.4, q + 1.2, z + 4], [p + 3.4, q + 5, z + 4], [p + 3.4, q + 5, z + 5.8], [p + 3.4, q + 1.2, z + 5.8]], `fill="#3b3a3c" ${ST5}`);
      s += `<path d="M${at(p + 1, q + 6, z + 1.4)}L${at(p + 12, q + 6, z + 1.4)}" stroke="#7a3d17" stroke-width=".5" stroke-dasharray="1.6 1.1"/>` + `<ellipse cx="${f(S(p + 2.6, q + 6, z + .7)[0])}" cy="${f(S(p + 2.6, q + 6, z + .7)[1])}" rx="1.3" ry=".9" fill="#231f20"/><ellipse cx="${f(S(p + 10.4, q + 6, z + .7)[0])}" cy="${f(S(p + 10.4, q + 6, z + .7)[1])}" rx="1.3" ry=".9" fill="#231f20"/>`;
      g1(p, q + 6, s, [p, q, p + 13, q + 6]); };
    // a mattress, a broken sofa, plastic drums, crates, a pallet, an old television
    const mattress = (p, q) => { const z = on(p, q); let s = cube(p, q, 9, 5.6, z, 1.4, '#dfe9f1'); for (let i = 1; i < 5; i++) s += `<path d="M${at(p + i * 1.8, q, z + 1.4)}L${at(p + i * 1.8, q + 5.6, z + 1.4)}" stroke="#8fbcd8" stroke-width=".5"/>`; g1(p, q + 5.6, s, [p, q, p + 9, q + 5.6]); };
    const sofa = (p, q) => { const z = on(p, q), C = '#c4483a'; g1(p, q + 4, cube(p, q, 8, 1.4, z, 5, C) + cube(p, q + 1.4, 8, 2.6, z, 2.4, shade(C, 1.08)) + cube(p, q + 1.4, 1.3, 2.6, z, 3.6, C) + cube(p + 6.7, q + 1.4, 1.3, 2.6, z, 3.6, C) + `<path d="M${at(p + 3.2, q + 4, z + 2.4)}l.6 -1.4l.9 .8" fill="none" stroke="#f4f1ea" stroke-width=".5"/>`, [p, q, p + 8, q + 4]); };
    const drum = (p, q, c) => { const z = on(p, q); g1(p - 1, q + 1, cyl(p, q, 1.5, 3.8, c, z) + `<path d="M${at(p - 1.5, q, z + 1.3)}L${at(p + 1.5, q, z + 1.3)}M${at(p - 1.5, q, z + 2.6)}L${at(p + 1.5, q, z + 2.6)}" stroke="${shade(c, .7)}" stroke-width=".4"/>`, [p - 1.5, q - 1.5, p + 1.5, q + 1.5]); };
    const crate = (p, q, c, n) => { const z = on(p, q); let s = ''; for (let i = 0; i < (n || 1); i++) s += cube(p, q, 3, 3, z + i * 2.2, 2.2, c) + `<path d="M${at(p + 1, q + 3, z + i * 2.2 + .5)}h1.4M${at(p, q + 1, z + i * 2.2 + .5)}" stroke="${shade(c, .6)}" stroke-width=".5"/>`; g1(p, q + 3, s, [p, q, p + 3, q + 3]); };
    const pallet = (p, q) => { const z = on(p, q); let s = cube(p, q, 6, 5, z, .9, '#c49a6c'); for (let i = 1; i < 5; i++) s += `<path d="M${at(p + i * 1.2, q, z + .9)}L${at(p + i * 1.2, q + 5, z + .9)}" stroke="#8a6440" stroke-width=".4"/>`; g1(p, q + 5, s, [p, q, p + 6, q + 5]); };
    const tv = (p, q) => { const z = on(p, q); g1(p, q + 2.6, cube(p, q, 3, 2.6, z, 2.8, '#808285') + poly([[p + .4, q + 2.6, z + .5], [p + 2.6, q + 2.6, z + .5], [p + 2.6, q + 2.6, z + 2.4], [p + .4, q + 2.6, z + 2.4]], `fill="#231f20"`), [p, q, p + 3, q + 2.6]); };
    // heaps of bags, and her own dump drawings, lying on the layer where they are
    const bags = (p, q, s) => put('bagbits', p, q, s, on(p, q), S(p, q)[1]);
    const lit = (p, q, s) => put('litterbits', p, q, s, on(p, q), S(p, q)[1]);
    const her = (id, p, q, s, mir) => put(id, p, q, s, on(p, q), S(p, q)[1], mir);
    // (placed off the pickers' paths up the face, which life.js walks)
    [[672, 104, .55, 'pileA'], [694, 92, .5, 'pileB'], [748, 94, .55, 'pileA'], [776, 104, .5, 'pileB'], [706, 132, .5, 'pileB'], [764, 124, .5, 'pileA'], [730, 92, .5, 'pileA'], [684, 128, .48, 'pileA'], [740, 136, .45, 'pileB'], [660, 124, .45, 'pileB'],
      [676, 118, .42, 'pileB'], [690, 110, .4, 'pileA'], [698, 126, .42, 'pileA'], [722, 124, .45, 'pileB'], [736, 120, .4, 'pileA'], [756, 128, .42, 'pileB'], [770, 116, .4, 'pileA'], [718, 104, .42, 'pileB'], [742, 100, .4, 'pileB'], [700, 100, .4, 'pileA']].forEach(v => her(v[3], v[0], v[1], v[2]));
    her('dump', 712, 98, .6); her('dump', 752, 106, .48, true);
    tyres(690, 98, 3); tyres(760, 115, 2); tyres(744, 130, 1); tyres(678, 106, 1);
    fridge(716, 99); fridge(734, 95, true); washer(686, 121);
    wreck(724, 112);
    mattress(772, 114); sofa(758, 123); tv(701, 96);
    drum(708, 104, '#4a78b0'); drum(770, 108, '#f6a542'); drum(740, 106, '#2f9e53');
    crate(764, 101, '#edc721', 2); crate(712, 92, '#de4e2b'); pallet(716, 126);
    [[704, 112, .5], [746, 114, .5], [676, 132, .45], [768, 98, .45], [726, 128, .45], [696, 140, .42], [662, 132, .42]].forEach(v => bags(v[0], v[1], v[2]));
    [[728, 104, .5], [698, 120, .45], [756, 112, .45], [680, 100, .45], [748, 134, .42], [668, 118, .4], [712, 138, .4]].forEach(v => lit(v[0], v[1], v[2]));
    spots.dump = [720, 110, H + 6];
    // one small fire, at the back of the top; its smoke is the only smoke on the dump
    { const fp = 762, fq = 110; fire(fp, fq, .55, on(fp, fq)); spots.dumpfire = [fp, fq, on(fp, fq)]; }
    spots.dumptop = [718, 108, H];

    // ---- the pickers' store at the dump's left foot: a tarp on poles over sacks of sorted material, heaps of bottles,
    // cans and card in the open, a scale to weigh what is sold, a handcart
    const SY = [608, 113, 645, 148];
    out.fields.push(poly([[SY[0], SY[1]], [SY[2], SY[1]], [SY[2], SY[3]], [SY[0], SY[3]]], `fill="#d6cbb0" stroke="#b4a39c" stroke-width=".7"`));
    // the shelter: four poles, a blue tarp sloping down to the front; under it, white sacks filled with sorted plastic
    { const p0 = 613, q0 = 115, p1 = 632, q1 = 125, zb = 9, zf = 7.4; let s = '';
      [[p0 + 1, q0 + 1, 'p', '#6eaada'], [p0 + 6, q0 + 1, 'p', '#f4f1ea'], [p0 + 11, q0 + 1, 'p', '#95d7df'], [p0 + 3.4, q0 + 5, 'p', '#f4f1ea'], [p0 + 8.4, q0 + 5, 'p', '#edc721'], [p0 + 13.4, q0 + 5, 'p', '#f4f1ea']]
        .forEach(([p, q, , c]) => { s += cube(p, q, 4, 4, 0, 4.6, '#f4f1ea') + poly([[p + .5, q + .5, 4.6], [p + 3.5, q + .5, 4.6], [p + 3.5, q + 3.5, 4.6], [p + .5, q + 3.5, 4.6]], `fill="${c}" ${ST5}`); });
      s += [[p0, q0, zb], [p1, q0, zb], [p0, q1, zf], [p1, q1, zf]].map(v => `<path d="M${at(v[0], v[1], 0)}L${at(v[0], v[1], v[2])}" stroke="${INK}" stroke-width=".9"/><path d="M${at(v[0], v[1], 0)}L${at(v[0], v[1], v[2])}" stroke="#a97c50" stroke-width=".45"/>`).join('');
      s += poly([[p0 - 1.5, q0 - 1, zb + .3], [p1 + 1.5, q0 - 1, zb + .3], [p1 + 1.5, q1 + 1.5, zf - .3], [p0 - 1.5, q1 + 1.5, zf - .3]], `fill="#4a78b0" ${ST}`) + `<path d="M${at(p0 + 6, q0 - 1, zb + .3)}L${at(p0 + 6, q1 + 1.5, zf - .3)}M${at(p0 + 12, q0 - 1, zb + .3)}L${at(p0 + 12, q1 + 1.5, zf - .3)}" stroke="#3a6390" stroke-width=".5"/>`;
      item(S(p0, q1)[1], `<g>${s}</g>`, [p0, q0, p1, q1], null); }
    // what the pickers have brought down, sorted: bottles, cans, card in bundles, film in white sacks
    const heapOf = (p, q, r, cols, base) => { const [x, y] = S(p, q), ry = r * .42; let s = `<path d="M${f(x - r)} ${f(y)}Q${f(x - r * .5)} ${f(y - ry * 2.6)} ${f(x)} ${f(y - ry * 2.8)}Q${f(x + r * .5)} ${f(y - ry * 2.6)} ${f(x + r)} ${f(y)}Q${f(x)} ${f(y + ry)} ${f(x - r)} ${f(y)}Z" fill="${base}" ${ST5}/>`;
      for (let i = 0; i < r * 5; i++) { const u = R(-.85, .85), v = R(0, 1) * (1 - Math.abs(u)) * 2.4; s += `<rect x="${f(x + u * r - .5)}" y="${f(y - v * ry - .4)}" width="${f(R(.8, 1.4))}" height="${f(R(.5, .9))}" fill="${pick(cols)}"/>`; }
      g1(p, q, s, [p - r * .7, q - r * .7, p + r * .7, q + r * .7]); };
    heapOf(620, 132, 4.8, ['#95d7df', '#ffffff', '#6eaada', '#8fad84'], '#cfe9ee');          // bottles
    heapOf(632, 132, 4, ['#bcbec0', '#808285', '#de4e2b', '#edc721'], '#a7a9ac');            // cans
    { let s = ''; [[636, 117, 0], [636, 121.2, 0], [636, 117, 2.6]].forEach(v => { s += cube(v[0], v[1], 4.2, 4, v[2], 2.6, '#c49a6c') + `<path d="M${at(v[0] + 2.1, v[1] + 4, v[2])}L${at(v[0] + 2.1, v[1] + 4, v[2] + 2.6)}" stroke="#f4f1ea" stroke-width=".5"/>`; });
      g1(636, 125.2, s, [636, 117, 640.2, 125.2]); }                                                            // card in bundles
    // a platform scale with its dial on a post
    item(S(610, 144)[1], `<g>${prism(610, 139, 615, 144, 0, 1, '#a7a9ac', '#939598', '#d1d3d4')}${prism(614.2, 138, 615, 138.8, 0, 7, '#808285', '#6d6e71', '#939598')}<circle cx="${f(S(615, 138.8, 7.6)[0])}" cy="${f(S(615, 138.8, 7.6)[1])}" r="1.5" fill="#fff" stroke="${INK}" stroke-width=".4"/></g>`, [610, 138, 615, 144], null);
    put('cart', 611, 130, .42);
    spots.pstore = [624, 128, 6];
    claim(SY[0], SY[1], SY[2], SY[3]);
  });
  HILLS.sort((a, b) => a.key - b.key).forEach(H => out.hills.push(H.svg));
  out.items.sort((a, b) => a.key - b.key);
  const X0 = Math.floor(Math.min(...SOUT.map(v => v[0])) - 14), X1 = Math.ceil(Math.max(...SOUT.map(v => v[0])) + 14), Y0 = Math.floor(Math.min(...SOUT.map(v => v[1])) - 100), Y1 = Math.ceil(Math.max(...SOUT.map(v => v[1])) + DEPTH + 16);
  const W = X1, H = Y1;
  // live mode: items in bands two units deep by their sort key, so a mover can be dropped into the band it stands in
  // live mode: the ground footprint, key and box on screen of each item that has them, for life.js to sort movers against
  // [key, p0, q0, p1, q1, x0, y0, x1, y1]; a box not given is read off the item's polygons (and big()'s scaling, if any)
  function polyBB(svg) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0;
    svg.replace(/points="([^"]+)"/g, (m, a) => { const v = a.trim().split(/[\s,]+/).map(Number); for (let i = 0; i + 1 < v.length; i += 2) { x0 = Math.min(x0, v[i]); x1 = Math.max(x1, v[i]); y0 = Math.min(y0, v[i + 1]); y1 = Math.max(y1, v[i + 1]); n++; } return m; });
    if (!n) return null;
    const t = svg.match(/^<g transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\) translate/);
    if (t) { const cx = +t[1], cy = +t[2], k = +t[3]; return [cx + (x0 - cx) * k, cy + (y0 - cy) * k, cx + (x1 - cx) * k, cy + (y1 - cy) * k]; }
    return [x0, y0, x1, y1];
  }
  function solids() { const L = []; out.items.forEach(i => { if (!i.fp) return; const b = i.bb || polyBB(i.svg); if (b) L.push([i.key].concat(i.fp, b).map(v => Math.round(v * 100) / 100)); }); return L; }
  function bands() { const NB = Math.ceil((H - Y0) / 2) + 2, B = Array.from({length: NB}, () => []); out.items.forEach(i => B[Math.max(0, Math.min(NB - 1, Math.floor((i.key - Y0) / 2)))].push(i.svg)); return B.map((a, k) => `<g data-b="${k}">${a.join('')}</g>`).join(''); }
  const net = {RIV, RIVUP, TRIB, FB1, FB2, DRAINS, LF, INCY, INCF, RECY, CMPY, DU, HEAP, heapZ, P, Q, OUT, COASTX, RD: ROADS.concat(ROADS2, TRACKS).map(r => ({a: r.a, b: r.b, w: r.w}))};
  return {w: W, h: H, box: [X0, Y0, X1, Y1], S, G, P, Q, F, spots, net, inTown, sea, solids: LIVE ? solids() : null, aud: opt.audit ? {AUD, OCC, inRiver, onRoad, onHill, inSea, inDump} : null,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${X0} ${Y0} ${X1 - X0} ${Y1 - Y0}"><defs>${SP.defs.base}${SP.defs.over}<linearGradient id="cyl" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".4"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#231f20" stop-opacity=".22"/></linearGradient><clipPath id="plat"><polygon points="${pts(SOUT)}"/></clipPath>${LFCLIP}</defs><g id="twUnder">${out.under.join('')}</g>${out.ground[0]}<g clip-path="url(#plat)">${out.fields.join('')}${out.ground.slice(1).join('')}</g><g id="twWash"></g>${out.pit.join('')}${LIVE ? '<g id="lifeRiver"></g>' : ''}${out.hills.join('')}${LIVE ? bands() : out.items.map(i => i.svg).join('')}${out.top.join('')}${LIVE ? '<g id="lifeTop"></g>' : ''}</svg>`};
};
