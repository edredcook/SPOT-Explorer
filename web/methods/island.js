/* The invented island the town belongs to (round 7). The town from world.js is one of its municipalities; the others are
   drawn here, more simply, in the same projection and in Angeliki Savvantoglou's palette and line: coast, mountains, rivers,
   forest, farmland, roads, a capital, towns and villages, each with its landfill or its dump. Ground: world coords (a, b),
   a across the screen, b towards the viewer, z up; screen = (a, 0.36 b - z), exactly as the town's.
   buildIsland(W) -> {svg, box, S, muns, land, sea}. The island and every number on it are invented: they show how SPOT's
   municipal results add up to a country, they are not data. */
window.buildIsland = function (W, opt) {
  opt = opt || {};
  const K = .36, INK = '#231f20', C = Math.SQRT1_2;
  const f = v => (Math.round(v * 10) / 10).toString();
  const S = (a, b, z) => [a, K * b - (z || 0)];
  const toPQ = (a, b) => { const s = (a - 30) / C, d = (b - 901) / C; return [(s - d) / 2, (s + d) / 2]; };
  const lerp = (a, b, t) => a + (b - a) * t;
  let sd = 4242;
  const rnd = () => { sd |= 0; sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const R = (a, b) => a + (b - a) * rnd(), pick = a => a[Math.floor(rnd() * a.length)];
  const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = t => t * t * (3 - 2 * t); return lerp(lerp(hash(i, j), hash(i + 1, j), s(u)), lerp(hash(i, j + 1), hash(i + 1, j + 1), s(u)), s(v)); };
  const fbm = (x, y) => (noise(x, y) + .5 * noise(x * 2.03 + 11, y * 2.03 + 7) + .25 * noise(x * 4.1 + 3, y * 4.1 + 19)) / 1.75;
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return '#' + [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(Math.max(0, Math.min(255, v * k))).toString(16).padStart(2, '0')).join(''); };
  function spline(L, n, closed) {
    const o = [], N = L.length, at = i => closed ? L[(i + N) % N] : L[Math.max(0, Math.min(N - 1, i))];
    for (let i = 0; i < (closed ? N : N - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, cr = j => .5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3); o.push([cr(0), cr(1), b.length > 2 ? lerp(b[2], c[2], t) : 0]); } }
    if (!closed) o.push(L[N - 1].slice());
    return o;
  }
  const inPoly = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const pathOf = (P, z) => 'M' + P.map(v => { const s = S(v[0], v[1], z || 0); return f(s[0]) + ' ' + f(s[1]); }).join('L') + 'Z';
  const lineOf = P => 'M' + P.map(v => { const s = S(v[0], v[1], v[2] || 0); return f(s[0]) + ' ' + f(s[1]); }).join('L');

  // ---------- the coast: round from the town's north shore, over the north cape, down the west side, round the south cape
  // and back up to the town's south shore; the town's own coast closes the ring
  const CX = W.net.COASTX.map(v => W.G(v[0], v[1])), cN = CX[0], cS = CX[CX.length - 1];
  const RING = [cN, [1008, 120], [1060, -60], [1190, -250], [1270, -480], [1215, -720], [1050, -850], [915, -1040], [890, -1280], [980, -1500], [1110, -1700], [1150, -1960], [1040, -2260],
    [820, -2520], [560, -2760], [240, -2960], [-120, -3120], [-520, -3180], [-900, -3080], [-1220, -2900], [-1420, -2640], [-1700, -2500], [-2040, -2520], [-2380, -2380], [-2680, -2120],
    [-2900, -1800], [-3060, -1420], [-3300, -1100], [-3560, -760], [-3700, -380], [-3660, 40], [-3460, 380], [-3380, 760], [-3520, 1140], [-3600, 1560], [-3480, 1980], [-3220, 2320],
    [-2940, 2500], [-2700, 2470], [-2520, 2640], [-2470, 2940], [-2560, 3260], [-2400, 3640], [-2100, 3960], [-1720, 4220], [-1300, 4400], [-860, 4520], [-420, 4480], [-60, 4300],
    [220, 4020], [420, 3700], [480, 3340], [640, 3040], [900, 2820], [1140, 2560], [1300, 2240], [1340, 1900], [1262, 1600], [1190, 1340], [1158, 1180], cS];
  const ring = spline(RING, 14);
  { const n = ring.length; ring.forEach((v, i) => { const a = ring[Math.max(0, i - 1)], b = ring[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, fade = Math.min(1, i / 30, (n - 1 - i) / 30), w = (fbm(v[0] / 420, v[1] / 420) - .5) * 190 * fade; v[0] += dy / l * w; v[1] -= dx / l * w; }); }
  { const segX = (A, B, Cc, D) => { const r = [B[0] - A[0], B[1] - A[1]], q = [D[0] - Cc[0], D[1] - Cc[1]], den = r[0] * q[1] - r[1] * q[0]; if (Math.abs(den) < 1e-9) return null; const t = ((Cc[0] - A[0]) * q[1] - (Cc[1] - A[1]) * q[0]) / den, u = ((Cc[0] - A[0]) * r[1] - (Cc[1] - A[1]) * r[0]) / den; return t > 0 && t < 1 && u > 0 && u < 1 ? [A[0] + r[0] * t, A[1] + r[1] * t, 0] : null; };
    for (let i = 0; i < ring.length - 3; i++) for (let j = Math.min(ring.length - 2, i + 70); j >= i + 2; j--) { const Xp = segX(ring[i], ring[i + 1], ring[j], ring[j + 1]); if (Xp) { ring.splice(i + 1, j - i, Xp); break; } }
    for (let pass = 0; pass < 2; pass++) { const c = ring.map(v => v.slice()); for (let i = 2; i < ring.length - 2; i++) { ring[i][0] = (c[i - 1][0] + 2 * c[i][0] + c[i + 1][0]) / 4; ring[i][1] = (c[i - 1][1] + 2 * c[i][1] + c[i + 1][1]) / 4; } } }
  const LAND = ring.map(v => [v[0], v[1]]).concat(CX.slice(1, -1).reverse());
  const inLand = (a, b) => inPoly(LAND, a, b);
  const CST = LAND.filter((v, i) => i % 3 === 0);
  const dCoast = (a, b) => { let d = 1e9; for (const v of CST) { const e = Math.hypot(v[0] - a, v[1] - b); if (e < d) d = e; } return d; };
  const inTown = (a, b, m) => { const pq = toPQ(a, b); return W.inTown(pq[0], pq[1]) || (m ? W.net.OUT.some(v => Math.hypot(v[0] - pq[0], v[1] - pq[1]) < m) : false); };
  const TC = W.G(500, 380);                                            // about the middle of the town
  // small islets off the coast
  const ISLETS = [[1720, -1250, 150, 110], [1890, -1010, 80, 60], [-3960, 2700, 170, 120], [-3780, 3010, 90, 70], [1010, 3700, 120, 150], [-1660, -3420, 130, 80]].map(([a, b, ra, rb], j) => { const P = []; for (let i = 0; i < 26; i++) { const t = i / 26 * 2 * Math.PI, w = 1 + .22 * Math.sin(3 * t + j) + .12 * Math.cos(5 * t + 2 * j); P.push([a + Math.cos(t) * ra * w, b + Math.sin(t) * rb * w]); } return P; });

  // ---------- the mountains: a spine from the north cape down the middle, foothills on towards the town
  const SPINE = spline([[-150, -2500], [-560, -1900], [-900, -1250], [-1220, -560], [-1420, 120], [-1380, 820], [-1220, 1500], [-1000, 2200], [-900, 2800]], 12);
  const dSpine = (a, b) => { let d = 1e9; for (const v of SPINE) { const e = Math.hypot(v[0] - a, v[1] - b); if (e < d) d = e; } return d; };
  const MTN = [];
  for (let i = 0; i < SPINE.length; i += 4) { const v = SPINE[i], t = i / SPINE.length, big = 1 - Math.abs(t - .45) * 1.1;
    MTN.push({a: v[0] + R(-140, 140), b: v[1] + R(-140, 140), ra: R(330, 470) * (.75 + .4 * big), rb: R(420, 560) * (.75 + .4 * big), h: R(190, 300) * (.6 + .6 * big), rock: 1});
    for (const sg of [-1, 1]) if (rnd() < .85) { const a = SPINE[Math.max(0, i - 2)], b = SPINE[Math.min(SPINE.length - 1, i + 2)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, o = R(330, 620) * sg;
      MTN.push({a: v[0] + dy / l * o + R(-80, 80), b: v[1] - dx / l * o + R(-80, 80), ra: R(220, 330), rb: R(280, 400), h: R(80, 150)}); } }
  // foothills behind the town, either side of the valley its river comes down
  [[330, -260, 250, 300, 92], [820, -330, 210, 260, 70], [-120, 120, 240, 280, 80], [80, -700, 280, 330, 118], [620, -900, 220, 260, 66], [-560, -260, 300, 340, 128], [-420, 560, 220, 250, 56],
   [-2500, -900, 260, 300, 82], [-2100, 1050, 240, 300, 70], [-300, 2900, 250, 300, 74], [-1600, 3300, 230, 280, 60], [-2900, 1100, 220, 260, 58], [300, 1900, 180, 220, 44], [-1900, -1700, 280, 320, 96], [700, -2050, 230, 280, 72]]
    .forEach(([a, b, ra, rb, h]) => MTN.push({a, b, ra, rb, h}));
  const hillAt = (a, b, m) => MTN.some(M => Math.hypot((a - M.a) / (M.ra + (m || 0)), (b - M.b) / (M.rb + (m || 0))) < 1);

  // ---------- rivers: from the mountains to the sea; the first is the town's own river, upstream of the town
  const TR = W.net.RIVUP[0], trW = W.G(TR[0], TR[1]);
  const RIVERS = [
    [[-330, -1420, 5], [-60, -1080, 7], [150, -900, 8], [300, -560, 9], [470, -330, 10], [560, -90, 11], [trW[0], trW[1], 11]],
    [[-760, -1700, 5], [-600, -2150, 9], [-380, -2500, 13], [-330, -2850, 18], [-250, -3130, 30]],
    [[-1560, -700, 5], [-1900, -980, 9], [-2350, -1000, 13], [-2800, -1130, 17], [-3290, -1130, 30]],
    [[-1620, 760, 5], [-1950, 1240, 9], [-2260, 1640, 13], [-2560, 2060, 18], [-2760, 2490, 34]],
    [[-1060, 2500, 5], [-820, 3050, 9], [-860, 3560, 13], [-700, 4040, 18], [-680, 4520, 34]],
    [[-640, 1560, 5], [-240, 1900, 8], [140, 2420, 12], [520, 2760, 16], [860, 2850, 30]],
    [[-1380, -260, 4], [-1500, -100, 8]]
  ].map(L => spline(L, 10).map((v, i) => [v[0] + (fbm(v[0] / 130, v[1] / 130) - .5) * 70 * Math.min(1, i / 6, (L.length * 10 - i) / 10), v[1] + (fbm(v[1] / 130 + 9, v[0] / 130) - .5) * 70 * Math.min(1, i / 6, (L.length * 10 - i) / 10), v[2]]));
  const LAKE = (() => { const P = []; for (let i = 0; i < 30; i++) { const t = i / 30 * 2 * Math.PI, w = 1 + .2 * Math.sin(2 * t + 1) + .1 * Math.cos(5 * t); P.push([-1560 + Math.cos(t) * 230 * w, -20 + Math.sin(t) * 170 * w]); } return P; })();
  const nearRiver = (a, b, m) => RIVERS.some(L => L.some(v => Math.hypot(v[0] - a, v[1] - b) < v[2] + m)) || Math.hypot((a + 1560) / (260 + m), (b + 20) / (200 + m)) < 1;
  const banks = D => { const l = [], r = []; D.forEach((v, i) => { const a = D[Math.max(0, i - 1)], b = D[Math.min(D.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1; l.push([v[0] - dy / n * v[2], v[1] + dx / n * v[2]]); r.push([v[0] + dy / n * v[2], v[1] - dx / n * v[2]]); }); return [l, r]; };

  // ---------- the municipalities: a seat for each (its main settlement), the land shared out to the nearest seat
  // kind: city, town, rural; cov = share of waste collected; ctrl = share of what is collected that goes to controlled disposal
  const M0 = [
    ['Tamber', 700, -640, 'town', 46, .74, .35], ['Oru Head', 640, -1820, 'rural', 9, .31, 0], ['Calde', 250, -2520, 'rural', 7, .22, 0], ['Port Senna', -720, -2700, 'town', 61, .8, .6],
    ['Ilmet', -1740, -2160, 'rural', 12, .36, 0], ['Varr', -2480, -1480, 'rural', 8, .25, 0], ['Westmere', -3180, -560, 'town', 38, .68, .2], ['Loma', -2940, 420, 'rural', 11, .3, 0],
    ['Edra', -3060, 1500, 'rural', 14, .42, 0], ['Marisol', -2700, 2160, 'city', 412, .93, .85], ['Dunmar', -2050, 3080, 'town', 88, .82, .7], ['Skerry', -1480, 3880, 'rural', 10, .28, 0],
    ['Port Alba', -520, 4020, 'town', 52, .71, .3], ['Nessa', 20, 3260, 'rural', 13, .33, 0], ['Coral Bay', 760, 2560, 'town', 33, .95, .9], ['Sandro', 830, 1830, 'rural', 16, .44, .1],
    ['Hollin', -520, 1330, 'rural', 12, .3, 0], ['Brae', -640, 330, 'rural', 9, .24, 0], ['Upper Tam', -160, -640, 'rural', 6, .18, 0], ['Kessel', -420, -1560, 'rural', 5, .15, 0],
    ['Highmoor', -1620, -1120, 'town', 27, .58, .15], ['Arden', -2060, -560, 'rural', 7, .2, 0], ['Stoneside', -1820, 330, 'rural', 4, .12, 0], ['Vale', -2360, 620, 'rural', 15, .38, 0],
    ['Midmarket', -1960, 1480, 'town', 74, .77, .4], ['Farrow', -1140, 2140, 'rural', 13, .29, 0], ['Low Farrow', -300, 2330, 'rural', 15, .35, 0], ['Sutter', -1240, 3080, 'rural', 9, .26, 0],
    ['Rill', -1000, -480, 'rural', 5, .14, 0], ['Marsh End', 130, 1940, 'rural', 11, .31, 0]
  ];
  const muns = M0.map(([name, a, b, kind, pop, cov, ctrl], id) => ({id, name, c: [a, b], kind, pop: pop * 1000, cov, ctrl}));
  // no mountain over a seat: one that would cover a settlement is drawn smaller, or left out
  for (let i = MTN.length - 1; i >= 0; i--) { const M = MTN[i]; for (const m of muns) { const need = m.kind === 'city' ? 430 : m.kind === 'town' ? 250 : 150, d = Math.hypot((m.c[0] - M.a) / (M.ra + need), (m.c[1] - M.b) / (M.rb + need)); if (d < 1) { const k = Math.max(0, (Math.hypot(m.c[0] - M.a, m.c[1] - M.b) - need) / Math.max(M.ra, M.rb)); M.ra *= k; M.rb *= k; M.h *= Math.max(.45, k); } } if (M.ra < 130) MTN.splice(i, 1); }
  // nor over a river once it has left its source, nor over the lake
  { const WET = []; RIVERS.forEach(L => L.forEach((v, i) => { if (i > L.length * .3) WET.push(v); })); LAKE.forEach(v => WET.push(v));
    for (let i = MTN.length - 1; i >= 0; i--) { const M = MTN[i]; let dm = 9; for (const v of WET) { const d = Math.hypot((v[0] - M.a) / (M.ra + 50), (v[1] - M.b) / (M.rb + 50)); if (d < dm) dm = d; } if (dm < 1) { const k = Math.max(0, dm * .96); M.ra *= k; M.rb *= k; M.h *= Math.max(.5, k); } if (M.ra < 130) MTN.splice(i, 1); } }
  const TOWN = {id: muns.length, name: 'This town', c: [TC[0], TC[1]], kind: 'town', pop: 196000, cov: .78, ctrl: .55, here: true};
  // whose land is it? (the town piece lies on top of its neighbours)
  const owner = (a, b) => { let best = 0, bd = 1e18; for (const m of muns) { const d = (m.c[0] - a) ** 2 + (m.c[1] - b) ** 2; if (d < bd) { bd = d; best = m.id; } } return best; };
  // each cell: the box cut by the line half way to every other seat, then its edges bent with the same noise on both sides
  const warp = v => [v[0] + (fbm(v[0] / 520 + 31, v[1] / 520) - .5) * 300, v[1] + (fbm(v[0] / 520, v[1] / 520 + 57) - .5) * 300];
  muns.forEach(m => {
    let P = [[-4600, -4200], [2400, -4200], [2400, 5600], [-4600, 5600]];
    for (const o of muns) { if (o === m) continue;
      const nx = o.c[0] - m.c[0], ny = o.c[1] - m.c[1], k = (o.c[0] * o.c[0] + o.c[1] * o.c[1] - m.c[0] * m.c[0] - m.c[1] * m.c[1]) / 2, side = v => nx * v[0] + ny * v[1] - k, Q = [];
      for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], sa = side(A), sb = side(B); if (sa <= 0) Q.push(A); if ((sa < 0) !== (sb < 0) && sa !== sb) { const t = sa / (sa - sb); Q.push([lerp(A[0], B[0], t), lerp(A[1], B[1], t)]); } }
      P = Q; if (!P.length) break; }
    const D = []; P.forEach((A, i) => { const B = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 70)); for (let k2 = 0; k2 < n; k2++) D.push(warp([lerp(A[0], B[0], k2 / n), lerp(A[1], B[1], k2 / n)])); });
    m.poly = D;
  });

  // ---------- roads: the coast road right round, a highway from the town to the capital, roads up into the hills
  const X = (p, q) => W.G(p, q), seat = i => muns[i].c;
  const RDS = [
    [X(-150, 466.5), [60, 1500], [-240, 1420], seat(16), [-900, 1500], [-1500, 1560], seat(24), [-2300, 1800], seat(9)],                              // the highway
    [X(138, 880), [900, 1560], seat(15), [1060, 2200], seat(14), [520, 2960], seat(13), [-200, 3760], seat(12), [-1000, 4120], seat(11), [-1800, 3560], seat(10), [-2300, 2700], seat(9)],   // coast road south
    [seat(9), [-3200, 1900], seat(8), [-3240, 960], seat(7), [-3320, -60], seat(6), [-2860, -1040], seat(5), [-2100, -1900], seat(4), [-1240, -2540], seat(3), [-240, -2800], seat(2), [480, -2180], seat(1), [820, -1300], seat(0), [900, -200], X(1087, 46)],   // coast road north
    [X(138, -120), [-160, 420], seat(17), [-1000, 80], seat(22), seat(23)],                                                                            // west into the hills
    [X(309, -120), [120, 300], [-60, -200], seat(18), [-600, -760], seat(28), [-1300, -800], seat(20), seat(21), seat(6)],                              // north-west over the pass
    [seat(18), [-260, -1100], seat(19), [-560, -2100], seat(3)], [seat(20), [-1700, -1640], seat(4)],
    [seat(16), [-800, 1760], seat(25), [-1200, 2640], seat(27), seat(10)], [seat(25), [-700, 2260], seat(26), [-100, 2800], seat(13)], [seat(26), seat(29), seat(15)],
    [seat(24), [-2180, 1040], seat(23), seat(7)], [seat(27), [-1300, 3500], seat(11)]
  ].map(L => spline(L.map(v => [v[0], v[1], 0]), 8).map(v => [v[0], v[1]]));
  const nearRoad = (a, b, m) => RDS.some(L => L.some(v => Math.hypot(v[0] - a, v[1] - b) < m));

  // ---------- drawing ----------
  const g = {sea: '', ground: '', items: [], top: ''};
  const item = (key, svg) => g.items.push({key, svg});
  const ok = (a, b, m) => inLand(a, b) && dCoast(a, b) > (m || 40) && !inTown(a, b, 60);

  // the slab of sea the island stands in: an easy rounded outline, its near faces showing the water
  const cx = -1180, cy = K * 700, SLAB = [];
  { const pts = LAND.concat(...ISLETS).map(v => S(v[0], v[1])), NA = 96, rad = [];
    for (let i = 0; i < NA; i++) { const t = i / NA * 2 * Math.PI, ux = Math.cos(t), uy = Math.sin(t); let r = 0; for (const v of pts) { const d = (v[0] - cx) * ux + (v[1] - cy) * uy; if (d > r) r = d; } rad.push(r); }
    const sm = rad.map((_, i) => { let s2 = 0, w = 0; for (let k = -9; k <= 9; k++) { const ww = 10 - Math.abs(k); s2 += rad[(i + k + NA) % NA] * ww; w += ww; } return s2 / w; });
    const sup = [];
    for (let i = 0; i < NA; i++) { const t = i / NA * 2 * Math.PI; sup.push([Math.cos(t), Math.sin(t), sm[i] + 230 + 40 * Math.sin(3 * t + 1)]); }
    // the outline whose support in each direction is that distance: where neighbouring support lines meet
    for (let i = 0; i < NA; i++) { const A = sup[i], B = sup[(i + 1) % NA], det = A[0] * B[1] - A[1] * B[0]; SLAB.push([cx + (A[2] * B[1] - B[2] * A[1]) / det, cy + (A[0] * B[2] - B[0] * A[2]) / det]); } }
  const SD = 130, sx0 = Math.min(...SLAB.map(v => v[0])), sx1 = Math.max(...SLAB.map(v => v[0])), sy0 = Math.min(...SLAB.map(v => v[1])), sy1 = Math.max(...SLAB.map(v => v[1]));
  { const n = SLAB.length; let i0 = 0, i1 = 0; SLAB.forEach((v, i) => { if (v[0] < SLAB[i0][0]) i0 = i; if (v[0] > SLAB[i1][0]) i1 = i; });
    const front = []; for (let i = i1; ; i = (i + 1) % n) { front.push(SLAB[i]); if (i === i0) break; }                      // the near edge, right to left
    const d = 'M' + front.map(v => f(v[0]) + ' ' + f(v[1])).join('L') + 'L' + front.slice().reverse().map(v => f(v[0]) + ' ' + f(v[1] + SD)).join('L') + 'Z';
    let st = ''; front.forEach((v, i) => { if (i % 2) st += `M${f(v[0] - 6)} ${f(v[1] + 22 + (i % 3) * 24)}l22 ${f(SD * .3)}`; });
    let bed = 'M' + front.map((v, i) => f(v[0]) + ' ' + f(v[1] + SD - 14 - 10 * Math.sin(i * 1.7))).join('L') + 'L' + front.slice().reverse().map(v => f(v[0]) + ' ' + f(v[1] + SD)).join('L') + 'Z';
    g.sea += `<path d="${d}" fill="url(#isDeep)"/><path d="${bed}" fill="#d9c79c" opacity=".85"/><path d="${st}" class="iw" stroke="#fff" stroke-linecap="round" opacity=".7" fill="none"/><path d="${d}" class="il" fill="none" stroke="${INK}" stroke-linejoin="round"/>`;
    g.sea += `<path d="M${SLAB.map(v => f(v[0]) + ' ' + f(v[1])).join('L')}Z" fill="#a8d4f1" class="il" stroke="${INK}" stroke-linejoin="round"/>`; }
  // waves, shallows round the coast
  { let d = ''; for (let i = 0; i < 900; i++) { const x = R(sx0, sx1), y = R(sy0, sy1); if (!inPoly(SLAB, x, y) || !inPoly(SLAB, x + 60, y + 20) || !inPoly(SLAB, x - 30, y - 20)) continue; const a = x, b = y / K; if (inLand(a, b) || dCoast(a, b) < 70) continue; d += `M${f(x)} ${f(y)}q7-5 14 0t14 0`; }
    const all = pathOf(LAND) + ISLETS.map(P => pathOf(P)).join('');
    // shallows and sand as bands of even width on the ground (drawn in ground units, then foreshortened like everything else)
    const raw = P => 'M' + P.map(v => f(v[0]) + ' ' + f(v[1])).join('L') + 'Z', allR = raw(LAND) + ISLETS.map(raw).join('');
    g.sea += `<g transform="scale(1 ${K})"><path d="${allR}" fill="none" stroke="#c4e4f7" stroke-width="330" stroke-linejoin="round"/><path d="${allR}" fill="none" stroke="#d6eefb" stroke-width="150" stroke-linejoin="round"/></g><path d="${d}" class="iw" fill="none" stroke="#fff" stroke-linecap="round"/>`;
    g.ground += `<path d="${all}" fill="#c6e0a2"/><g clip-path="url(#isLand)"><g transform="scale(1 ${K})"><path d="${allR}" fill="none" stroke="#f1e2b8" stroke-width="84" stroke-linejoin="round"/></g></g>`; }

  // land cover: higher ground paler, forest darker, farmland in small plots round the settlements
  const CROP = ['#c9e08f', '#d8b98a', '#b9d68c', '#e3d48f', '#cfe2a0', '#bfdba0'], plotD = CROP.map(() => ''), paddyD = [''];
  { let hi = '', fo = '';
    for (const M of MTN) if (M.h > 60) { const P = []; for (let i = 0; i < 24; i++) { const t = i / 24 * 2 * Math.PI, w = 1.25 + .14 * Math.sin(3 * t + M.a); P.push([M.a + Math.cos(t) * M.ra * w, M.b + Math.sin(t) * M.rb * w]); } hi += pathOf(P); }
    g.ground += `<g clip-path="url(#isLand)"><path d="${hi}" fill="#b7d590" opacity=".8"/></g>`; }
  const forest = (a, b) => { const d = dSpine(a, b); return fbm(a / 600 + 5, b / 600 + 3) + (d < 900 ? .22 * (1 - d / 900) : 0) - (dCoast(a, b) < 200 ? .15 : 0); };
  const seatD = (a, b) => { let d = 1e9; for (const m of muns) { const e = Math.hypot(m.c[0] - a, m.c[1] - b) / (m.kind === 'city' ? 2.2 : m.kind === 'town' ? 1.4 : 1); if (e < d) d = e; } return d; };
  const Gp = (p, q) => W.G(p, q), quad = (p, q, w, d) => [Gp(p, q), Gp(p + w, q), Gp(p + w, q + d), Gp(p, q + d)];
  for (let p = -5300; p < 3900; p += 104) for (let q = -5600; q < 3600; q += 104) {
    const jp = p + R(-14, 14), jq = q + R(-14, 14), [ja, jb] = Gp(jp + 44, jq + 44);
    if (ja < -3760 || ja > 1460 || jb < -3260 || jb > 4620 || !ok(ja, jb, 96) || hillAt(ja, jb, -30) || nearRiver(ja, jb, 64)) continue;
    const sdist = seatD(ja, jb), farm = (sdist < 620 ? 1 : .35) * (1 - Math.max(0, forest(ja, jb) - .5) * 3) * (.6 + .6 * noise(ja / 300, jb / 300));
    if (rnd() > farm) continue;
    const cor = quad(jp, jq, R(72, 94), R(72, 94));
    if (nearRiver(ja, jb, 240) && rnd() < .3) paddyD[0] += pathOf(cor); else plotD[Math.floor(rnd() * CROP.length)] += pathOf(cor);
  }
  g.ground += plotD.map((d, i) => `<path d="${d}" fill="${CROP[i]}" stroke="#9db27c" class="it"/>`).join('') + `<path d="${paddyD[0]}" fill="#bfe0cf" stroke="#8fb39c" class="it"/>`;
  // roads, then rivers over them (the bridges are too small to draw at this size)
  { const dr = RDS.map(L => lineOf(L)).join('');
    g.ground += `<g clip-path="url(#isLand)"><path d="${dr}" fill="none" stroke="#8d9093" class="ir0" stroke-linejoin="round"/><path d="${dr}" fill="none" stroke="#d6d8d9" class="ir1" stroke-linejoin="round"/></g>`;
    let rv = '', rb = '';
    RIVERS.forEach(L => { const [l, r] = banks(L); rv += pathOf(l.concat(r.reverse())); rb += lineOf(l) + lineOf(r.slice().reverse()); });
    g.ground += `<g clip-path="url(#isLand)"><path d="${rv}${pathOf(LAKE)}" fill="#a8d4f1" stroke="#5c9cc4" class="it"/></g>`; }
  // coast line last, so the sand, fields and river mouths end cleanly on it
  g.ground += `<path d="${pathOf(LAND)}${ISLETS.map(P => pathOf(P)).join('')}" fill="none" stroke="${INK}" class="il" stroke-linejoin="round"/>`;

  // ---------- things that stand up, sorted from the back: mountains with their forest, trees, settlements, waste sites
  function mound(M, j) {
    const {a: pc, b: qc, ra: rp, rb: rq, h} = M, ph = j * 1.7, fill = M.rock ? '#a3c585' : '#b0cf8b';
    const wob = t => 1 + .09 * Math.sin(3 * t + ph) + .05 * Math.cos(5 * t + 2 * ph);
    const prof = d => d >= 1 ? 0 : h * Math.pow(Math.cos(d * Math.PI / 2), M.rock ? 1.7 : 1.35);
    M.zAt = (a, b) => { const dp = (a - pc) / rp, dq = (b - qc) / rq, t = Math.atan2(dq, dp); return prof(Math.hypot(dp, dq) / wob(t)); };
    const NA = 64, NR = 10, rings = [];
    for (let i = 0; i <= NR; i++) { const d = i / NR, rg = []; for (let k = 0; k <= NA; k++) { const t = k / NA * Math.PI * 2, w = wob(t); rg.push(S(pc + Math.cos(t) * rp * w * d, qc + Math.sin(t) * rq * w * d, prof(d))); } rings.push(rg); }
    const all = rings.flat(), x0 = Math.min(...all.map(v => v[0])), x1 = Math.max(...all.map(v => v[0])), NB = 48, top = new Array(NB + 1).fill(1e9), bot = new Array(NB + 1).fill(-1e9), bx = k => x0 + (x1 - x0) * k / NB;
    for (const rg of rings) for (let k2 = 0; k2 < rg.length - 1; k2++) { const A = rg[k2], B = rg[k2 + 1], lo = Math.min(A[0], B[0]), hi = Math.max(A[0], B[0]);
      for (let k = Math.ceil((lo - x0) / (x1 - x0) * NB); k <= Math.floor((hi - x0) / (x1 - x0) * NB); k++) { const x = bx(k), t = hi > lo ? (x - A[0]) / (B[0] - A[0]) : 0, y = A[1] + (B[1] - A[1]) * t; top[k] = Math.min(top[k], y); bot[k] = Math.max(bot[k], y); } }
    const T = [], B2 = []; for (let k = 0; k <= NB; k++) { if (top[k] < 1e8) T.push([bx(k), top[k]]); if (bot[k] > -1e8) B2.push([bx(k), bot[k]]); }
    const cur = P => { let d = `M${f(P[0][0])} ${f(P[0][1])}`; for (let i = 1; i < P.length; i++) d += `L${f(P[i][0])} ${f(P[i][1])}`; return d; };
    const yT = Math.min(...T.map(v => v[1])), yB = Math.max(...B2.map(v => v[1])), gid = 'im' + j;
    let s = `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(yT)}" x2="0" y2="${f(yB)}"><stop offset="0" stop-color="${M.rock && h > 200 ? '#b9b7a6' : fill}"/><stop offset="${M.rock && h > 200 ? .3 : .1}" stop-color="${fill}"/><stop offset=".66" stop-color="${fill}"/><stop offset="1" stop-color="#c6e0a2"/></linearGradient>`;
    s += `<path d="${cur(T.concat(B2.slice().reverse()))}Z" fill="url(#${gid})"/><path d="${cur(T)}" fill="none" stroke="${shade(fill, .62)}" class="il" stroke-linecap="round"/>`;
    // shading on the east flank, contour hints on the side facing us
    for (const lv of [.34, .66]) { const d = Math.acos(Math.pow(lv, 1 / (M.rock ? 1.7 : 1.35))) * 2 / Math.PI, arc = [];
      for (let k = 0; k <= NA; k++) { const t = k / NA * Math.PI * 2, w = wob(t), dp = Math.cos(t) * rp * w * d, dq = Math.sin(t) * rq * w * d; if (dq / rq > .2) arc.push(S(pc + dp, qc + dq, h * lv)); }
      if (arc.length > 4) s += `<path d="${cur(arc)}" fill="none" stroke="${shade(fill, .86)}" class="it" stroke-linecap="round"/>`; }
    // forest on its slopes
    let cr = '', tk = ''; const n = Math.round(rp * rq / (M.rock ? 2600 : 1900)), tr = [];
    for (let i = 0; i < n; i++) { const t = R(0, Math.PI * 2), d = Math.sqrt(rnd()) * .9; if (M.rock && d < .28 && h > 200) continue; const ta = pc + Math.cos(t) * rp * d, tb = qc + Math.sin(t) * rq * d; if (nearRoad(ta, tb, 30)) continue; tr.push([ta, tb]); }
    tr.sort((u, v) => u[1] - v[1]).forEach(v => { const [x, y] = S(v[0], v[1], M.zAt(v[0], v[1])), r = R(13, 19); tk += `M${f(x)} ${f(y)}v${f(-r * 1.1)}`; cr += `M${f(x - r * .62)} ${f(y - r * 1.3)}a${f(r * .62)} ${f(r * .8)} 0 1 0 ${f(r * 1.24)} 0a${f(r * .62)} ${f(r * .8)} 0 1 0 ${f(-r * 1.24)} 0`; });
    let rd = ''; for (const L of RDS) { let on = false; for (const v of L) { const z = M.zAt(v[0], v[1]); if (z > 1 && !MTN.some(o => o !== M && o.zAt && o.b > M.b && o.zAt(v[0], v[1]) > z)) { const t = S(v[0], v[1], z); rd += (on ? 'L' : 'M') + f(t[0]) + ' ' + f(t[1]); on = true; } else on = false; } }
    if (rd) s += `<path d="${rd}" fill="none" stroke="#8d9093" class="ir0" stroke-linejoin="round" stroke-linecap="round"/><path d="${rd}" fill="none" stroke="#d6d8d9" class="ir1" stroke-linejoin="round" stroke-linecap="round"/>`;
    s += `<path d="${tk}" stroke="#7a5a3c" class="itk" fill="none"/><path d="${cr}" fill="#3fb68e" stroke="#1d6f56" class="it"/>`;
    item(qc + rq * .2, `<g>${s}</g>`);
  }
  MTN.forEach((M, j) => { const ph = j * 1.7, wob = t => 1 + .09 * Math.sin(3 * t + ph) + .05 * Math.cos(5 * t + 2 * ph); M.zAt = (a, b) => { const dp = (a - M.a) / M.ra, dq = (b - M.b) / M.rb, d = Math.hypot(dp, dq) / wob(Math.atan2(dq, dp)); return d >= 1 ? 0 : M.h * Math.pow(Math.cos(d * Math.PI / 2), M.rock ? 1.7 : 1.35); }; });
  MTN.forEach((M, j) => { if (ok(M.a, M.b, 200) || inLand(M.a, M.b)) mound(M, j); });
  // lowland woods: trees in rows of depth so nearer ones overlap further ones
  { const rows = {};
    for (let i = 0; i < 6400; i++) { const a = R(-3700, 1400), b = R(-3200, 4560); if (!ok(a, b, 70) || hillAt(a, b, 10) || nearRiver(a, b, 30) || nearRoad(a, b, 34) || seatD(a, b) < 210) continue; if (forest(a, b) < .53 - (rnd() < .08 ? .2 : 0)) continue; const k = Math.floor(b / 60); (rows[k] = rows[k] || []).push([a, b]); }
    Object.keys(rows).forEach(k => { let cr = '', tk = ''; rows[k].sort((u, v) => u[1] - v[1]).forEach(v => { const [x, y] = S(v[0], v[1]), r = R(12, 18); tk += `M${f(x)} ${f(y)}v${f(-r * 1.1)}`; cr += `M${f(x - r * .62)} ${f(y - r * 1.3)}a${f(r * .62)} ${f(r * .8)} 0 1 0 ${f(r * 1.24)} 0a${f(r * .62)} ${f(r * .8)} 0 1 0 ${f(-r * 1.24)} 0`; });
      item(k * 60 + 30, `<path d="${tk}" stroke="#7a5a3c" class="itk" fill="none"/><path d="${cr}" fill="#3fb68e" stroke="#1d6f56" class="it"/>`); }); }

  // settlements: houses as small blocks with coloured roofs; towers in the capital; each with the way it deals with its waste
  const WALL = ['#f4efe4', '#fde6c4', '#f3d9a4', '#e6e1d3', '#f6d5c3', '#cfe3ef', '#d6e8c4'], ROOF = ['#e8664a', '#c75b3f', '#a87540', '#8fa3b5', '#bcbec0', '#d27a4d', '#a7a9ac', '#804a46'];
  const SH = (v, h) => { const t = S(v[0], v[1], h); return f(t[0]) + ' ' + f(t[1]); };
  // a block standing on the ground: p0,q0 its far corner, w along p, d along q; the wall facing right (wall), the one facing left (side), the roof
  function isoBox(p0, q0, w, d, h, z0) { z0 = z0 || 0; const A = Gp(p0, q0), B = Gp(p0 + w, q0), Cc = Gp(p0 + w, q0 + d), D = Gp(p0, q0 + d);
    return {side: `M${SH(A, z0)}L${SH(D, z0)}L${SH(D, h)}L${SH(A, h)}Z`, wall: `M${SH(D, z0)}L${SH(Cc, z0)}L${SH(Cc, h)}L${SH(D, h)}Z`, roof: `M${SH(A, h)}L${SH(B, h)}L${SH(Cc, h)}L${SH(D, h)}Z`, key: D[1]}; }
  const FIRES = [], ST1 = `stroke="${INK}" class="it"`;
  function settle(a0, b0, rad, o) {
    o = o || {}; const [pc, qc] = toPQ(a0, b0), PP = 33, QQ = 29, n = Math.ceil(rad / QQ), hs = []; let st = '';
    const good = (p, q) => { const [a, b] = Gp(p, q); return ok(a, b, 46) && !nearRiver(a, b, 22) && !hillAt(a, b, 4); };
    const jit = (p, q) => (hash(Math.round(p) + 7, Math.round(q) - 3) - .5);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const p = pc + i * PP, q = qc + j * QQ, dn = Math.hypot(i * PP, j * QQ) / rad; if (dn > 1) continue;
      const sp = ((i % 4) + 4) % 4 === 0, sq = ((j % 5) + 5) % 5 === 0;
      if (o.streets && (sp || sq)) { if (dn < .93 && good(p, q)) { const A = Gp(p, q); if (sp && good(p, q + QQ)) { const B = Gp(p, q + QQ); st += `M${SH(A, 0)}L${SH(B, 0)}`; } if (sq && good(p + PP, q)) { const B = Gp(p + PP, q); st += `M${SH(A, 0)}L${SH(B, 0)}`; } } continue; }
      if (rnd() > (o.dens || .8) * (1 - dn * dn * .8) || !good(p, q) || !good(p + 22, q + 20)) continue;
      const tall = o.towers && dn < .36 && rnd() < .55, mid = !tall && o.big && dn < .6 && rnd() < .16;
      hs.push({p: p + (tall ? 3 : 5 + jit(p, q) * 4), q: q + (tall ? 3 : 4 + jit(q, p) * 4), w: tall ? R(22, 27) : R(17, 24), d: tall ? R(20, 24) : R(15, 21), h: tall ? R(60, 210) * (1 - dn) + 40 : mid ? R(26, 40) : R(10, 16), tall, mid});
    }
    hs.sort((u, v) => (u.q + u.d - u.p) - (v.q + v.d - v.p));
    let s = '';
    for (const h of hs) { const D = isoBox(h.p, h.q, h.w, h.d, h.h), wall = h.tall ? pick(['#cfe6ee', '#d1d3d4', '#f3d9a4', '#e6e1d3', '#cfe3ef', '#bfd9ea']) : pick(WALL), roof = h.tall || h.mid ? pick(['#bcbec0', '#d1d3d4', '#a7a9ac']) : pick(ROOF);
      s += `<path d="${D.side}" fill="${shade(wall, .84)}" ${ST1}/><path d="${D.wall}" fill="${wall}" ${ST1}/><path d="${D.roof}" fill="${roof}" ${ST1}/>`;
      if (h.tall || h.mid) { let wd = ''; const A = Gp(h.p, h.q + h.d), B = Gp(h.p + h.w, h.q + h.d), Cc = Gp(h.p, h.q), u = .14; for (let z = 9; z < h.h - 5; z += 11) { wd += `M${SH([lerp(A[0], B[0], u), lerp(A[1], B[1], u)], z)}L${SH([lerp(A[0], B[0], 1 - u), lerp(A[1], B[1], 1 - u)], z)}M${SH([lerp(A[0], Cc[0], u), lerp(A[1], Cc[1], u)], z)}L${SH([lerp(A[0], Cc[0], 1 - u), lerp(A[1], Cc[1], 1 - u)], z)}`; } s += `<path d="${wd}" stroke="#6eaada" stroke-width="4.2" fill="none"/>`; } }
    if (st) g.ground += `<g clip-path="url(#isLand)"><path d="${st}" fill="none" stroke="#b9bbbd" stroke-width="10.5" stroke-linecap="round"/><path d="${st}" fill="none" stroke="#e3e4e2" stroke-width="8.4" stroke-linecap="round"/></g>`;
    if (s) item(b0 + rad * .55, `<g>${s}</g>`);
    return hs.length;
  }
  const puff = (a, b, s) => { const [x, y] = S(a, b); let d = ''; for (let i = 0; i < 5; i++) d += `<circle cx="${f(x - i * 9 * s - i * i * 1.6 * s)}" cy="${f(y - 14 * s - i * 17 * s)}" r="${f((6 + i * 4) * s)}" opacity="${f(.62 - i * .1)}"/>`; return `<g class="ismoke" fill="#9a9c9f" stroke="#6d6e71" stroke-width=".6">${d}</g>`; };
  const flame = (a, b, s) => { const [x, y] = S(a, b); return `<path d="M${f(x - 7 * s)} ${f(y)}q${f(-3 * s)} ${f(-10 * s)} ${f(4 * s)} ${f(-18 * s)}q${f(2 * s)} ${f(7 * s)} ${f(6 * s)} ${f(5 * s)}q${f(5 * s)} ${f(7 * s)} ${f(-2 * s)} ${f(13 * s)}Z" fill="#f6a542" stroke="#de4e2b" class="it"/>`; };
  const specks = (a, b, n, r, cols) => { let s = ''; for (let i = 0; i < n; i++) { const t = R(0, 6.283), d = Math.sqrt(rnd()) * r, [x, y] = S(a + Math.cos(t) * d * 1.3, b + Math.sin(t) * d); s += `<rect x="${f(x)}" y="${f(y)}" width="${f(R(4, 8))}" height="${f(R(3, 5))}" fill="${pick(cols || ['#ffffff', '#95d7df', '#f6a542', '#de4e2b', '#edc721', '#58595b'])}"/>`; } return s; };
  const clearSite = (a, b, m) => ok(a, b, m) && !hillAt(a, b, 40) && !nearRiver(a, b, 60) && !nearRoad(a, b, 40);
  muns.forEach(m => {
    const [a, b] = m.c, sp = m.kind === 'city' ? 520 : m.kind === 'town' ? 150 + Math.sqrt(m.pop) * .62 : 96 + Math.sqrt(m.pop) * .5;
    m.houses = settle(a, b, sp, {towers: m.kind === 'city', big: m.kind !== 'rural', streets: m.kind !== 'rural', dens: m.kind === 'rural' ? .55 : .84});
    // hamlets round about, each burning or dumping what nobody collects
    const nh = m.kind === 'rural' ? 4 : 3; m.fires = [];
    for (let i = 0, t = 0; i < nh && t < 80; t++) { const ang = R(0, 6.283), d = R(sp + 200, sp + 560), ha = a + Math.cos(ang) * d, hb = b + Math.sin(ang) * d; if (!ok(ha, hb, 120) || hillAt(ha, hb, 60) || owner(ha, hb) !== m.id || nearRiver(ha, hb, 60)) continue; settle(ha, hb, R(52, 74), {dens: .5}); i++;
      if (rnd() > m.cov) { const fa = ha + R(70, 100), fb = hb + R(-20, 50); if (!clearSite(fa, fb, 60)) continue; g.ground += specks(fa, fb, 9, 18); item(fb + 6, `<g>${flame(fa, fb, .8)}${puff(fa, fb, .9)}</g>`); m.fires.push([fa, fb]); FIRES.push([fa, fb, .9]); } }
    // where the collected waste goes: a landfill (lined cells, a fence, a gatehouse) or an open dump (heaps, fires, smoke)
    let wa = a, wb = b, found = false;
    for (let t = 0; t < 90 && !found; t++) { const ang = t < 8 ? -1.1 + t * .8 : R(0, 6.283), d = sp + (m.kind === 'city' ? 190 : 120) + (t > 30 ? R(0, 160) : 0); wa = a + Math.cos(ang) * d * 1.15; wb = b + Math.sin(ang) * d; found = clearSite(wa, wb, 130) && clearSite(wa + 80, wb, 100) && clearSite(wa - 80, wb, 100) && owner(wa, wb) === m.id; }
    m.site = [wa, wb]; if (!found) return;
    const [wp, wq] = toPQ(wa, wb);
    if (m.ctrl >= .5) { const w = m.kind === 'city' ? 150 : 100, d = w * .8; m.siteKind = 'landfill';
      let s = `<path d="${pathOf(quad(wp - w / 2, wq - d / 2, w, d))}" fill="#cdb98f" ${ST1}/><path d="${pathOf(quad(wp - w / 2 + 8, wq - d / 2 + 8, w / 2 - 10, d - 16))}" fill="#a9c58a" stroke="#7d9a52" class="it"/><path d="${pathOf(quad(wp + 4, wq - d / 2 + 8, w / 2 - 12, d - 16))}" fill="#8f9193" ${ST1}/>`;
      const cc = Gp(wp + w / 4, wq); g.ground += s + specks(cc[0], cc[1], 14, d / 4);
      const D = isoBox(wp - w / 2 - 4, wq + d / 2 + 6, 16, 12, 9); item(D.key, `<g><path d="${D.side}" fill="#d9d4c8" ${ST1}/><path d="${D.wall}" fill="#f4efe4" ${ST1}/><path d="${D.roof}" fill="#8fa3b5" ${ST1}/></g>`); }
    else { const r = m.kind === 'rural' ? 40 : 70, P = []; m.siteKind = 'dump'; for (let i = 0; i < 18; i++) { const t = i / 18 * 6.283, w = 1 + .2 * Math.sin(3 * t + m.id); P.push([wa + Math.cos(t) * r * 1.3 * w, wb + Math.sin(t) * r * w]); }
      g.ground += `<path d="${pathOf(P)}" fill="#bfae8c" stroke="#8a7a5c" class="it"/>${specks(wa, wb, m.kind === 'rural' ? 16 : 34, r * .8)}`;
      item(wb + 10, `<g>${flame(wa - 10, wb, 1.2)}${puff(wa - 10, wb, m.kind === 'rural' ? 1.1 : 1.6)}</g>`); m.fires.push([wa, wb]); FIRES.push([wa - 10, wb, m.kind === 'rural' ? 1.1 : 1.6]); }
    if (m.kind === 'city') {   // an incinerator with a tall stack
      for (let t = 0; t < 40 && !m.inc; t++) { const ang = R(0, 6.283), ia = a + Math.cos(ang) * (sp + 150) * 1.1, ib = b + Math.sin(ang) * (sp + 120); if (!clearSite(ia, ib, 110) || Math.hypot(ia - wa, ib - wb) < 260) continue; const [ip, iq] = toPQ(ia, ib);
        const D = isoBox(ip, iq, 64, 46, 34), D2 = isoBox(ip + 44, iq + 30, 9, 9, 120), D3 = isoBox(ip + 44, iq + 30, 9, 9, 120, 108);
        item(D.key + 4, `<g><path d="${D.side}" fill="#8f9193" ${ST1}/><path d="${D.wall}" fill="#a7a9ac" ${ST1}/><path d="${D.roof}" fill="#808285" ${ST1}/><path d="${D2.side}" fill="#a7a9ac" ${ST1}/><path d="${D2.wall}" fill="#d1d3d4" ${ST1}/><path d="${D3.side}" fill="#b5442a" ${ST1}/><path d="${D3.wall}" fill="#de4e2b" ${ST1}/><path d="${D3.roof}" fill="#58595b" ${ST1}/></g>`); m.inc = [ia, ib]; }
    }
  });
  // litter and debris: down the rivers from the settlements, in drifts off the river mouths, along the tide line
  { let s = '';
    RIVERS.forEach(L => { for (let i = Math.floor(L.length * .35); i < L.length; i += 3) if (rnd() < .5 && !inTown(L[i][0], L[i][1], 40)) s += specks(L[i][0], L[i][1], 1, L[i][2] * .6, ['#edc721', '#ffffff', '#f6a542']); const e = L[L.length - 1]; if (!inLand(e[0], e[1]) || dCoast(e[0], e[1]) < 60) s += specks(e[0], e[1] + 20, 26, 110, ['#edc721', '#ffffff', '#f6a542', '#95d7df']); });
    for (let i = 0; i < CST.length; i += 2) { const v = CST[i]; if (seatD(v[0], v[1]) < 700 && rnd() < .5 && !inTown(v[0], v[1], 80)) s += specks(v[0], v[1], 2, 20, ['#edc721', '#ffffff', '#de4e2b']); }
    g.top += s; }
  // boats: fishing boats off the towns, a ferry and a freighter off the capital
  const boat = (a, b, k, col, sail) => { const [x, y] = S(a, b); return `<g transform="translate(${f(x)} ${f(y)}) scale(${k})"><path d="M-20 0h40l-6 9h-28z" fill="${col}" stroke="${INK}" class="it"/>${sail ? `<path d="M0 0v-34l16 28z" fill="#fff" stroke="${INK}" class="it"/>` : `<path d="M-10 0v-9h18v9M-2-9v-8h6v8" fill="#f4f1ea" stroke="${INK}" class="it"/>`}<path d="M-30 12q5-4 10 0t10 0t10 0t10 0t10 0" fill="none" stroke="#fff" class="it"/></g>`; };
  muns.forEach(m => { if (m.kind === 'rural' || dCoast(m.c[0], m.c[1]) > 900) return; for (let i = 0, t = 0; i < 2 && t < 40; t++) { const a = m.c[0] + R(-900, 900), b = m.c[1] + R(-900, 900); if (inLand(a, b) || dCoast(a, b) < 150 || dCoast(a, b) > 420 || !inPoly(SLAB, a, K * b)) continue; g.top += boat(a, b, R(1.6, 2.2), pick(['#de4e2b', '#6eaada', '#f6a542', '#8fad84']), rnd() < .6); i++; } });
  { const [x, y] = S(-3500, 3050); g.top += `<g transform="translate(${f(x)} ${f(y)}) scale(2.6)"><path d="M-70 0h140l-12 14h-116z" fill="#4a5a68" stroke="${INK}" class="it"/><path d="M-52 0v-14h22v14M-28 0v-22h22v22M-4 0v-14h22v14M20 0v-20h20v20" fill="#de6133" stroke="${INK}" class="it"/><path d="M-28-22h22v8h-22zM20-20h20v7h-20z" fill="#6eaada" stroke="${INK}" class="it"/><path d="M48 0v-26h12v26" fill="#f4f1ea" stroke="${INK}" class="it"/></g>`; }

  // ---------- the numbers each municipality carries (invented, but worked out the way SPOT does: generation, collection,
  // disposal, then what escapes): tonnes of plastic a year
  const all = muns.concat([TOWN]);
  // the four provinces (or states) the municipalities are grouped into, by where the seat is
  const REG = ['Northern', 'Western', 'Southern', 'Eastern'], regOf = c => c[1] < -1000 ? 0 : c[1] >= 2700 ? 2 : c[0] > -1100 ? 3 : 1;
  all.forEach(m => { m.reg = regOf(m.c); m.cov0 = m.cov; m.ctrl0 = m.ctrl; });
  const calc = m => {
    const gen = m.kind === 'city' ? .68 : m.kind === 'town' ? .52 : .34, plastic = m.pop * gen * 365 / 1000 * .12;     // t of plastic waste a year (12% of the waste)
    const unc = plastic * (1 - m.cov), col = plastic * m.cov, rec = col * (m.kind === 'rural' ? .05 : .12), disp = col - rec, ctl = disp * m.ctrl, dump = disp - ctl;
    const burnU = unc * (m.kind === 'rural' ? .5 : .58), debU = unc * (m.kind === 'rural' ? .4 : .36), burnD = dump * .3, debD = dump * .006, lit = plastic * .012 * (m.kind === 'city' ? .5 : 1), coll = col * .004, rej = rec * .08;
    m.wg = m.pop * gen * 365 / 1000; m.plastic = plastic;
    m.fate = {rec, ctl, dump, unc};
    m.burn = burnU + burnD + rej * .5; m.deb = debU + debD + lit + coll + rej * .5; m.em = m.burn + m.deb;
    m.src = {unc: burnU + debU, dump: burnD + debD, lit, coll, rej};
    const u = m.kind === 'city' ? .34 : m.kind === 'town' ? .46 : .62; m.lo = m.em * (1 - u * .82); m.hi = m.em * (1 + u * 1.25);
    m.pc = m.em * 1000 / m.pop;                                                                                         // kg per person a year
    if (m.em0 == null) m.em0 = m.em;
    return m;
  };
  all.forEach(calc);
  // adding up: the means add; the ranges combine, so a sum's range is narrower (for its size) than its parts'
  const addUp = (L, o) => {
    Object.assign(o, {n: L.length, pop: 0, wg: 0, plastic: 0, em: 0, burn: 0, deb: 0, v: 0, src: {unc: 0, dump: 0, lit: 0, coll: 0, rej: 0}, fate: {rec: 0, ctl: 0, dump: 0, unc: 0}});
    L.forEach(m => { for (const k of ['pop', 'wg', 'plastic', 'em', 'burn', 'deb']) o[k] += m[k]; for (const k in o.src) o.src[k] += m.src[k]; for (const k in o.fate) o.fate[k] += m.fate[k]; o.v += ((m.hi - m.lo) / 3.29) ** 2; });
    const sdv = Math.sqrt(o.v) * 1.6; o.lo = Math.max(0, o.em - 1.645 * sdv); o.hi = o.em + 1.645 * sdv * 1.2; o.pc = o.em * 1000 / o.pop;
    if (o.em0 == null) o.em0 = o.em;
    return o;
  };
  const nat = {name: 'Calvessa', kind: 'island'}, regs = REG.map((name, id) => ({id, name, kind: 'region', muns: all.filter(m => m.reg === id)}));
  // a region's column stands on the seat nearest the middle of its seats; the island's on the seat nearest the middle of all
  const mid = (L, wt) => { const n = L.reduce((t, m) => t + (wt ? m.pop : 1), 0), a = L.reduce((t, m) => t + m.c[0] * (wt ? m.pop : 1), 0) / n, b = L.reduce((t, m) => t + m.c[1] * (wt ? m.pop : 1), 0) / n; return L.filter(m => !m.here).reduce((u, m) => Math.hypot(m.c[0] - a, m.c[1] - b) < Math.hypot(u.c[0] - a, u.c[1] - b) ? m : u).c; };
  regs.forEach(r => { r.c = mid(r.muns, 1); }); nat.c = mid(all);
  const sum = () => { addUp(all, nat); regs.forEach(r => addUp(r.muns, r)); };
  sum();

  // ---------- frame
  g.items.sort((u, v) => u.key - v.key);
  const X0 = Math.floor(sx0 - 40), X1 = Math.ceil(sx1 + 40), Y0 = Math.floor(Math.min(sy0, K * -3200 - 330) - 40), Y1 = Math.ceil(sy1 + SD + 40);
  const landD = pathOf(LAND) + ISLETS.map(P => pathOf(P)).join('');
  const lsx = LAND.map(v => S(v[0], v[1])), view = [Math.min(...lsx.map(v => v[0])) - 170, Math.min(...lsx.map(v => v[1])) - 330, Math.max(...lsx.map(v => v[0])) + 170, Math.max(...lsx.map(v => v[1])) + 110];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="isl" viewBox="${X0} ${Y0} ${X1 - X0} ${Y1 - Y0}" width="${X1 - X0}" height="${Y1 - Y0}" aria-hidden="true"><defs><clipPath id="isLand"><path d="${landD}"/></clipPath><linearGradient id="isDeep" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8cc4e8"/><stop offset="1" stop-color="#5d9fd0"/></linearGradient></defs>${g.sea}${g.ground}<g class="isb"></g>${g.items.map(i => i.svg).join('')}${g.top}</svg>`;
  return {svg, box: [X0, Y0, X1, Y1], view, S, toPQ, muns: all, nat, regs, calc, sum, landD, fires: FIRES, rivers: RIVERS, slab: SLAB, land: LAND, inLand, town: TOWN, cell: m => pathOf(m.poly || [])};
};
