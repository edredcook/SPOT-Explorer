/* Emissions concept figure: everything that moves.
   Plastic pieces leave the homes and take one of twelve routes, in the proportions SPOT gives for the chosen place.
   A piece that passes a gate on the emission boundary has been emitted: as debris, or as open burning. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  function mk(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  /* a smooth route through points, walked by distance */
  function Path(pts) {
    var P = [], n = pts.length;
    for (var i = 0; i < n - 1; i++) {
      var p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n - 1)];
      var steps = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 9));
      for (var j = 0; j < steps; j++) {
        var t = j / steps, t2 = t * t, t3 = t2 * t;
        P.push([0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
      }
    }
    P.push(pts[n - 1].slice());
    var L = [0];
    for (i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    this.P = P; this.L = L; this.len = L[L.length - 1];
  }
  Path.prototype.at = function (d) {
    var L = this.L, P = this.P, lo = 0, hi = L.length - 1;
    if (d <= 0) return [P[0][0], P[0][1], Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0])];
    if (d >= this.len) { var a = P[hi - 1], b = P[hi]; return [b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0])]; }
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (L[m] <= d) lo = m; else hi = m; }
    var t = (d - L[lo]) / (L[hi] - L[lo] || 1);
    return [P[lo][0] + (P[hi][0] - P[lo][0]) * t, P[lo][1] + (P[hi][1] - P[lo][1]) * t, Math.atan2(P[hi][1] - P[lo][1], P[hi][0] - P[lo][0])];
  };
  Path.prototype.d = function () { return 'M' + this.P.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join('L'); };

  /* the twelve routes. e: source of an emission, y: its type */
  var FATES = {
    rec: { to: 'M' }, efw: { to: 'M' }, lf: { to: 'M' }, dump: { to: 'X' },
    unc_deb: { e: 'unc', y: 'deb' }, unc_burn: { e: 'unc', y: 'burn' },
    lit_deb: { e: 'lit', y: 'deb' }, col_deb: { e: 'col', y: 'deb' },
    dis_deb: { e: 'dis', y: 'deb' }, dis_burn: { e: 'dis', y: 'burn' },
    rej_deb: { e: 'rej', y: 'deb' }, rej_burn: { e: 'rej', y: 'burn' }
  };
  var EORDER = ['unc_deb', 'unc_burn', 'lit_deb', 'col_deb', 'dis_deb', 'dis_burn', 'rej_deb', 'rej_burn'];

  /* shares of a place's plastic waste taking each route (they add to 1) */
  function mix(p) {
    var E = (p.pct || 0) / 100, s = p.s.map(function (v) { return v || 0; }), tot = s.reduce(function (a, b) { return a + b; }, 0) || 1, m = {};
    EORDER.forEach(function (id, i) { m[id] = E * s[i] / tot; });
    var C = 1 - E, rec = clamp((p.rec || 0) / p.pwg - (m.rej_deb + m.rej_burn), 0, C), rest = C - rec;
    var inc = p.m[1] || 0, con = p.m[3] || 0, unc = p.m[4] || 0, t = inc + con + unc;
    if (!t) { con = 1; t = 1; }
    m.rec = rec; m.efw = rest * inc / t; m.lf = rest * con / t; m.dump = rest * unc / t;
    return m;
  }

  function Life(svg, G, SP, opts) {
    opts = opts || {};
    var self = this, U = G.tall ? 1.55 : 1;      // stage-level sizes are larger in the tall layout, which is shown smaller
    var $ = function (id) { return svg.querySelector('#' + id); };
    var gRib = $('ef-ribbons'), gPc = $('ef-pieces'), gFx = $('ef-fx'), gTop = $('ef-top'), gFrag = mk('g', { id: 'ef-frags' }, gFx);
    var A = G.S, c = G.c;
    function rim(k, tx, ty, inset) { var q = c[k], dx = tx - q.x, dy = ty - q.y, d = Math.hypot(dx, dy) || 1; return [q.x + dx / d * (q.r - (inset || 0)), q.y + dy / d * (q.r - (inset || 0))]; }
    function mid(a, b, t, bend) { var x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; return [x - dy / d * (bend || 0), y + dx / d * (bend || 0)]; }

    /* ---------- fixed places ---------- */
    var doors = [A('H', 178, 428), A('H', 302, 396)];
    var gate = G.gates;
    var hOut = { M: rim('H', c.M.x, c.M.y, 6), X: rim('H', c.X.x, c.X.y, 6), U: rim('H', gate.unc.a[0], gate.unc.a[1], 6) };
    var mIn = rim('M', c.H.x, c.H.y, 4), xIn = rim('X', c.H.x, c.H.y, 4);
    var spot = {
      bin: A('M', 111, 150), binTop: A('M', 111, 96), efw: A('M', 372, 236), pit: A('M', 372, 438), pitTop: A('M', 372, 384),
      heap: function () { return A('X', rnd(80, 230), rnd(282, 318)); }, heapFire: A('X', 168, 292),
      load: function () { return A('X', rnd(345, 395), rnd(172, 186)); },
      obin: function () { return A('X', rnd(190, 230), rnd(386, 400)); },
      hand: A('X', 468, 348), drop: function () { return A('X', rnd(462, 506), rnd(404, 420)); },
      table: A('X', 338, 462), rejFire: A('X', 312, 496),
      fire: A('U', 402, 322), sky: function () { return A('U', rnd(230, 470), rnd(56, 150)); }
    };
    // where each gate's ribbon leaves the mismanaged circle and enters the environment
    var xOut = {}, uIn = {};
    ['col', 'lit', 'dis', 'rej'].forEach(function (id) { xOut[id] = rim('X', gate[id].a[0], gate[id].a[1], 2); });
    Object.keys(gate).forEach(function (id) {
      var b = gate[id].b, q = c.U, tgt = G.tall ? [b[0] + (q.x - b[0]) * 0.25, q.y] : [q.x, b[1] + (q.y - b[1]) * 0.35];
      uIn[id] = rim('U', tgt[0] - (q.x - tgt[0]) * 0, tgt[1], 0);
      // the point on the rim nearest the gate, pulled a little towards the middle of the circle
      var dx = b[0] - q.x, dy = b[1] - q.y, d = Math.hypot(dx, dy);
      if (d < q.r) uIn[id] = b.slice(); else { var mx = (b[0] + tgt[0]) / 2, my = (b[1] + tgt[1]) / 2; uIn[id] = rim('U', mx, my, 2); }
    });
    // the river, as a line down its middle (picture space of U)
    var RIV = [[100, 199], [152, 222], [204, 252], [208, 282], [180, 315], [163, 352], [158, 400], [152, 446], [124, 498], [112, 540]];
    var riverPath = new Path(RIV.map(function (p) { return A('U', p[0], p[1]); }));
    var ZONES = {
      west: [45, 100, 332, 398], south: [392, 452, 436, 476], east: [446, 500, 392, 424], midl: [262, 330, 250, 272], heap: [248, 352, 416, 448]
    };
    function inZone(z) { var q = ZONES[z]; return A('U', rnd(q[0], q[1]), rnd(q[2], q[3])); }

    /* ---------- ribbons: one band per route family, width in proportion to the share of plastic waste ---------- */
    var RW = 96 * U;      // band width for 100% of plastic waste
    var ribbons = {};
    function ribbonPts() {
      var r = {};
      r.hm = [hOut.M, mid(hOut.M, mIn, 0.5, G.tall ? -14 : 10), mIn];
      r.hx = [hOut.X, mid(hOut.X, xIn, 0.5, G.tall ? 14 : -10), xIn];
      r.unc = [hOut.U, mid(hOut.U, gate.unc.a, 0.5, 0), gate.unc.a, gate.unc.b, uIn.unc];
      ['col', 'lit', 'dis', 'rej'].forEach(function (id) { r[id] = [xOut[id], gate[id].a, gate[id].b, uIn[id]]; });
      return r;
    }
    var RP = ribbonPts(), RPATH = {};
    Object.keys(RP).forEach(function (id) {
      var p = new Path(RP[id]); RPATH[id] = p;
      var col = gate[id] ? gate[id].col : '#93A4B4';
      var g = mk('g', { 'class': 'ef-rib ef-rib-' + id }, gRib);
      ribbons[id] = { band: mk('path', { d: p.d(), fill: 'none', stroke: col, 'stroke-linecap': 'round', 'stroke-opacity': gate[id] ? 0.5 : 0.34, 'class': 'ef-rib-band' }, g),
        dash: mk('path', { d: p.d(), fill: 'none', stroke: '#fff', 'stroke-linecap': 'round', 'class': 'ef-rib-dash', 'stroke-dasharray': (2 * U) + ' ' + (13 * U) }, g) };
    });
    function setRibbons(m) {
      var w = { hm: m.rec + m.efw + m.lf, hx: m.dump + m.col_deb + m.lit_deb + m.dis_deb + m.dis_burn + m.rej_deb + m.rej_burn, unc: m.unc_deb + m.unc_burn,
        col: m.col_deb, lit: m.lit_deb, dis: m.dis_deb + m.dis_burn, rej: m.rej_deb + m.rej_burn };
      Object.keys(w).forEach(function (id) {
        var px = w[id] <= 0 ? 0 : Math.max(3 * U, w[id] * RW);
        ribbons[id].band.style.strokeWidth = px.toFixed(1) + 'px';
        ribbons[id].dash.style.strokeWidth = Math.max(0, Math.min(2.2 * U, px * 0.4)).toFixed(1) + 'px';
        ribbons[id].w = px;
      });
      self.widths = w;
    }

    /* ---------- pieces ---------- */
    var KINDS = [['fly_blue', 27], ['fly_pink', 24], ['lit_bag', 25], ['fly_cup', 15], ['lit_cup', 13], ['fly_can', 17], ['lit_bottle', 16], ['bottle', 9.5], ['fly_blue', 25], ['lit_bag', 22]];
    var pieces = [], resting = [], MAXREST = opts.maxRest || 54;
    var counts;
    function resetCounts() { counts = { gen: 0, man: 0, mis: 0, em: 0, deb: 0, burn: 0, src: { unc: 0, col: 0, lit: 0, dis: 0, rej: 0 } }; }
    resetCounts();

    function Piece(fate, kind) {
      kind = kind || pick(KINDS);
      var w = kind[1] * U, h = w * SP[kind[0]].h / SP[kind[0]].w;
      this.g = mk('g', { 'class': 'ef-pc' }, gPc); this.g.__p = this;
      this.ring = mk('circle', { r: (Math.max(w, h) * 0.62).toFixed(1), 'class': 'ef-pc-ring' }, this.g);
      this.u = mk('use', { href: '#ef-' + kind[0], x: (-w / 2).toFixed(1), y: (-h / 2).toFixed(1), width: w.toFixed(1), height: h.toFixed(1) }, this.g);
      this.fate = fate; this.x = 0; this.y = 0; this.rot = rnd(-40, 40); this.sc = 0; this.op = 1; this.spin = rnd(-30, 30);
      this.off = rnd(-1, 1); this.steps = []; this.i = 0; this.t = 0; this.size = Math.max(w, h);
    }
    Piece.prototype.draw = function () {
      this.g.setAttribute('transform', 'translate(' + this.x.toFixed(1) + ',' + this.y.toFixed(1) + ') rotate(' + this.rot.toFixed(0) + ') scale(' + this.sc.toFixed(3) + ')');
      if (this.op !== this._op) { this.g.setAttribute('opacity', this.op.toFixed(2)); this._op = this.op; }
    };
    Piece.prototype.kill = function () { if (this.g.parentNode) this.g.parentNode.removeChild(this.g); this.dead = true; if (self.onEnd) self.onEnd(this); };

    /* steps a piece can take:
       {mv: Path, v: speed, band: ribbon id (keeps a lane inside the band), wob: amplitude of fluttering}
       {hop: [x,y], up: height, dur}  an arc through the air     {wait: s}   {call: fn}   {fade: s}   {rest: true} */
    function advance(p, dt) {
      var s = p.steps[p.i];
      if (!s) { p.kill(); return; }
      if (!s._on) {
        s._on = true; p.t = 0;
        if (s.mv) { s._len = s.mv.len; s._d = 0; }
        if (s.hop) { s._x0 = p.x; s._y0 = p.y; s._r0 = p.rot; }
        if (s.call) { s.call(p); p.i++; return advance(p, 0); }
      }
      p.t += dt;
      if (p.sc < 1 && !s.fade) p.sc = Math.min(1, p.sc + dt * 3);
      if (s.mv) {
        s._d += (s.v || 70) * U * dt;
        var q = s.mv.at(s._d), k = clamp(Math.min(s._d, s._len - s._d) / (26 * U), 0, 1), lane = 0;
        if (s.band && ribbons[s.band]) lane = p.off * Math.max(0, ribbons[s.band].w / 2 - 2.5 * U) * k;
        var wob = s.wob ? Math.sin(s._d * 0.07 / U + p.off * 9) * s.wob * U * k : 0;
        p.x = q[0] - Math.sin(q[2]) * (lane + wob); p.y = q[1] + Math.cos(q[2]) * (lane + wob);
        p.rot += p.spin * dt * (s.wob ? 5 : 1);
        if (s._d >= s._len) p.i++;
      } else if (s.hop) {
        var t = clamp(p.t / s.dur, 0, 1), e = s.lin ? t : ease(t);
        p.x = s._x0 + (s.hop[0] - s._x0) * e; p.y = s._y0 + (s.hop[1] - s._y0) * e - Math.sin(Math.PI * t) * (s.up || 0) * U;
        p.rot = s._r0 + t * (s.turn == null ? 120 : s.turn);
        if (s.shrink) p.sc = 1 - t * s.shrink;
        if (t >= 1) p.i++;
      } else if (s.wait != null) {
        if (s.bob) p.y += Math.sin(p.t * 5) * 0.06 * U;
        if (p.t >= s.wait) p.i++;
      } else if (s.fade != null) {
        p.op = 1 - clamp(p.t / s.fade, 0, 1); if (s.sink) p.sc = Math.max(0.3, 1 - p.t / s.fade * 0.6);
        if (p.t >= s.fade) { p.kill(); return; }
      } else if (s.rest) {
        p.resting = true; resting.push(p); p.i++;
        while (resting.length > MAXREST) { var o = resting.shift(); if (o.dead) continue; o.steps = [{ call: fragment }, { fade: 0.9 }]; o.i = 0; o.resting = false; pieces.push(o); }
        return 'rest';
      } else p.i++;
    }

    function emit(p) {
      var f = FATES[p.fate]; if (!f.e || p.counted) return; p.counted = true;
      counts.em++; counts[f.y]++; counts.src[f.e]++;
      p.g.classList.add('ef-out', 'ef-' + f.y);
      pulseGate(f.e, f.y, p.x, p.y);
      if (self.onCount) self.onCount(counts, f);
    }
    function pulseGate(id, type, x, y) {
      var el = $('ef-gate-' + id); if (el) { el.classList.remove('ef-pulse'); void el.getBoundingClientRect(); el.classList.add('ef-pulse'); }
      var r = mk('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 4 * U, 'class': 'ef-cross ef-cross-' + type }, gFx);
      setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 900);
    }

    /* smoke: what an open-burned piece becomes */
    function toSmoke(p) {
      p.g.removeChild(p.u); p.g.classList.add('ef-smoke');
      [[-5, 2, 6.5], [4, 3, 7.5], [0, -4, 8.5]].forEach(function (q) { mk('circle', { cx: q[0] * U, cy: q[1] * U, r: q[2] * U, 'class': 'ef-smk' }, p.g); });
      p.rot = 0; p.spin = 0; p.sc = 0.4;
    }
    function flare(el) { if (!el) return; el.classList.remove('ef-flare'); void el.getBoundingClientRect(); el.classList.add('ef-flare'); }

    /* the script for one piece */
    function script(p) {
      var f = p.fate, door = pick(doors), S = [], V = 62;
      p.x = door[0]; p.y = door[1];
      function go(pts, o) { var s = { mv: new Path(pts), v: V }; if (o) for (var k in o) s[k] = o[k]; S.push(s); }
      function toX(target) { go([door, mid(door, hOut.X, 0.6, 8), hOut.X]); S.push({ mv: RPATH.hx, v: V, band: 'hx' }); go([xIn, mid(xIn, target, 0.5, -18 * U), target], { v: 54 }); }
      function throughGate(id, from, wob) {
        var a = gate[id].a, b = gate[id].b;
        go([from, mid(from, xOut[id], 0.55, 10 * U), xOut[id]], { v: 50, wob: wob });
        go([xOut[id], a, b], { v: V, band: id, wob: wob ? wob * 0.5 : 0 });
        S.push({ call: emit });
      }
      function land(id, zone, riverShare) {
        var b = gate[id].b;
        if (Math.random() < riverShare) {
          var d0 = rnd(0.02, 0.3) * riverPath.len, q = riverPath.at(d0);
          go([b, uIn[id], mid(uIn[id], q, 0.5, 12 * U), [q[0], q[1]]], { v: 56, wob: 3 });
          S.push({ call: function (pc) { pc.g.classList.add('ef-float'); splash(q[0], q[1]); } });
          var pts = []; for (var d = d0; d < riverPath.len; d += 28 * U) { var r = riverPath.at(d); pts.push([r[0] + rnd(-7, 7) * U * (c.U.r / 310), r[1]]); }
          pts.push(riverPath.at(riverPath.len).slice(0, 2));
          if (pts.length > 1) go(pts, { v: 17, wob: 1.5 });
          S.push({ fade: 1.4 });
        } else {
          var z = inZone(zone);
          go([b, uIn[id], mid(uIn[id], z, 0.55, rnd(-20, 20) * U), z], { v: 56, wob: 4 });
          S.push({ hop: [z[0] + rnd(-6, 6) * U, z[1] + rnd(2, 6) * U], up: 7, dur: 0.5, turn: rnd(-90, 90) });
          S.push({ rest: true });
        }
      }
      function smokeOut(id, from) {
        S.push({ call: function (pc) { toSmoke(pc); } });
        var a = gate[id].a, b = gate[id].b, sky = spot.sky();
        go([from, mid(from, xOut[id], 0.5, -16 * U), xOut[id], a, b], { v: 46, wob: 2 });
        S.push({ call: emit });
        go([b, uIn[id], mid(uIn[id], sky, 0.6, 30 * U), sky], { v: 40, wob: 5 });
        S.push({ fade: 3.2 });
      }

      if (f === 'rec' || f === 'efw' || f === 'lf') {
        go([door, mid(door, hOut.M, 0.6, -8), hOut.M]);
        S.push({ mv: RPATH.hm, v: V, band: 'hm' });
        if (f === 'rec') { go([mIn, mid(mIn, spot.binTop, 0.5, 26 * U), spot.binTop], { v: 56 }); S.push({ call: function () { lid(); } }); S.push({ hop: spot.bin, up: 4, dur: 0.45, shrink: 0.5 }); S.push({ fade: 0.25 }); }
        else if (f === 'efw') { go([mIn, mid(mIn, spot.efw, 0.5, 14 * U), spot.efw], { v: 56 }); S.push({ call: function () { glow(); } }); S.push({ fade: 0.5, sink: 1 }); }
        else { go([mIn, mid(mIn, spot.pitTop, 0.5, -12 * U), spot.pitTop], { v: 56 }); S.push({ hop: [spot.pit[0] + rnd(-16, 16) * (c.M.r / 270), spot.pit[1]], up: 3, dur: 0.6, turn: 60 }); S.push({ wait: 2.5 }); S.push({ fade: 1.2 }); }
        S.push({ call: function () { counts.man++; } });
      } else if (f === 'dump') {
        var h = spot.heap(); toX([h[0], h[1] - 26 * U]);
        S.push({ hop: h, up: 3, dur: 0.5, turn: 70 }); S.push({ call: function () { counts.mis++; } }); S.push({ wait: 3.5 }); S.push({ fade: 1.6 });
      } else if (f === 'unc_deb' || f === 'unc_burn') {
        go([door, mid(door, hOut.U, 0.6, 0), hOut.U]);
        S.push({ mv: new Path([hOut.U, mid(hOut.U, gate.unc.a, 0.5, 0), gate.unc.a, gate.unc.b]), v: V, band: 'unc' });
        S.push({ call: emit });
        if (f === 'unc_burn') {
          go([gate.unc.b, uIn.unc, mid(uIn.unc, spot.fire, 0.5, 26 * U), [spot.fire[0] + rnd(-24, 24) * U, spot.fire[1] - 62 * (c.U.r / 270)]], { v: 58 });
          S.push({ hop: [spot.fire[0] + rnd(-14, 14) * U, spot.fire[1] - 20 * (c.U.r / 270)], up: 2, dur: 0.45, shrink: 0.35 });
          S.push({ call: function (pc) { flare($('ef-fire-U')); puff('U', 402, 246, 3, 1); } });
          S.push({ fade: 0.5, sink: 1 });
        } else land('unc', Math.random() < 0.72 ? 'heap' : 'midl', 0.42);
      } else if (f === 'col_deb') {
        var fromBin = Math.random() < 0.35, l = fromBin ? spot.obin() : spot.load();
        toX([l[0], l[1] - 18 * U]); S.push({ hop: l, up: 2, dur: 0.4 }); S.push({ wait: rnd(1.2, 3), bob: !fromBin });
        S.push({ call: function () { gust(); } });
        var up = [l[0] + rnd(8, 26) * U, l[1] - rnd(20, 34) * U];
        S.push({ hop: up, up: 8, dur: 0.6, turn: 200 });
        throughGate('col', up, 7); land('col', 'south', 0.4);
      } else if (f === 'lit_deb') {
        toX(spot.hand); S.push({ call: function () { toss(); } });
        var d = spot.drop(); S.push({ hop: d, up: 16, dur: 0.6, turn: 260 }); S.push({ wait: rnd(0.8, 2) });
        throughGate('lit', d, 3); land('lit', 'west', 0.25);
      } else if (f === 'dis_deb') {
        var h2 = spot.heap(); toX([h2[0], h2[1] - 26 * U]); S.push({ hop: h2, up: 3, dur: 0.5 }); S.push({ wait: rnd(1.5, 4) });
        S.push({ call: function () { gust(); } });
        throughGate('dis', h2, 7); land('dis', 'south', 0.55);
      } else if (f === 'dis_burn') {
        var h3 = [spot.heapFire[0] + rnd(-34, 34) * (c.X.r / 270), spot.heapFire[1] + rnd(-4, 10) * (c.X.r / 270)];
        toX([h3[0], h3[1] - 26 * U]); S.push({ hop: h3, up: 3, dur: 0.5 }); S.push({ wait: rnd(0.8, 2.4) });
        S.push({ call: function () { flare($('ef-fire-X')); } });
        smokeOut('dis', h3);
      } else if (f === 'rej_deb') {
        toX(spot.table); S.push({ wait: rnd(0.8, 1.6) });
        var r1 = [spot.table[0] + rnd(18, 34) * U, spot.table[1] + rnd(8, 16) * U]; S.push({ hop: r1, up: 12, dur: 0.5, turn: 200 });
        throughGate('rej', r1, 3); land('rej', Math.random() < 0.5 ? 'south' : 'east', 0.12);
      } else if (f === 'rej_burn') {
        toX(spot.table); S.push({ wait: rnd(0.8, 1.6) });
        S.push({ hop: spot.rejFire, up: 10, dur: 0.5, turn: 160 });
        S.push({ call: function () { flare($('ef-fire-R')); } });
        smokeOut('rej', spot.rejFire);
      }
      p.steps = S;
    }

    /* ---------- ambient life ---------- */
    function fire(parentId, id, x, y, k, small) {
      var g = mk('g', { id: id, 'class': 'ef-fire', transform: 'translate(' + x + ',' + y + ') scale(' + k + ')' }, $(parentId));
      mk('circle', { r: 74, cy: -46, fill: 'url(#ef-glow)', 'class': 'ef-fglow' }, g);
      var a = mk('g', { 'class': 'ef-fl ef-fl1' }, g); mk('use', { href: '#ef-flame_big', x: -56, y: -128, width: 112, height: 124.4 }, a);
      if (!small) {
        var b = mk('g', { 'class': 'ef-fl ef-fl2' }, g); mk('use', { href: '#ef-flame_s1', x: -84, y: -118, width: 22, height: 45.5 }, b);
        var d = mk('g', { 'class': 'ef-fl ef-fl3' }, g); mk('use', { href: '#ef-flame_s2', x: 50, y: -150, width: 22, height: 53 }, d);
      }
      return g;
    }
    // the open fire of the environment sits behind her pile of waste
    fire('ef-life-U', 'ef-fire-U', 402, 356, 1);
    mk('use', { href: '#ef-pile_f', x: 319, y: 276, width: 166, height: (166 * SP.pile_f.h / SP.pile_f.w).toFixed(1) }, $('ef-life-U'));
    fire('ef-life-X', 'ef-fire-X', 168, 300, 0.42, true);
    fire('ef-life-X', 'ef-fire-R', 312, 508, 0.2, true);

    // puffs of smoke and steam, in the picture space of one circle
    var puffs = [];
    function puff(k, x, y, n, dark, big) {
      for (var i = 0; i < (n || 1); i++) {
        var e = mk('circle', { 'class': dark ? 'ef-puff' : 'ef-steam', r: 1 }, $('ef-air-' + k));
        puffs.push({ e: e, x: x + rnd(-6, 6), y: y + rnd(-5, 5), vx: rnd(5, 14) * (dark ? 1 : 0.5), vy: -rnd(16, 26) * (dark ? 1 : 0.7), r: rnd(6, 9) * (big || 1), life: 0, max: rnd(4.2, 6.2), dark: dark });
      }
    }
    var emitters = [
      { k: 'U', x: 402, y: 240, every: 0.42, dark: 1, big: 1.25 }, { k: 'X', x: 168, y: 248, every: 0.75, dark: 1, big: 0.62 },
      { k: 'X', x: 312, y: 484, every: 1.9, dark: 1, big: 0.34 }, { k: 'M', x: 456, y: 104, every: 0.9, dark: 0, big: 0.9 }
    ];
    emitters.forEach(function (m) { m.t = rnd(0, m.every); });

    // ripples drifting down the river
    var ripples = [];
    for (var i = 0; i < 7; i++) {
      var re = mk('path', { 'class': 'ef-ripple', d: 'M-9,0q4.5,-4 9,0t9,0' }, $('ef-river'));
      ripples.push({ e: re, d: i / 7, off: rnd(-9, 9) });
    }
    var rivLocal = new Path(RIV);

    // the collection lorry of the managed system: in, tip, reverse out
    var lorry = mk('g', { 'class': 'ef-lorry' }, $('ef-life-M'));
    var lh = 86 * SP.lorry.h / SP.lorry.w; mk('use', { href: '#ef-lorry', x: -43, y: (-lh).toFixed(1), width: 86, height: lh.toFixed(1) }, lorry);
    function lorryAt(t) {
      var T0 = 17, u = t % T0, x;
      if (u < 5) x = -70 + ease(u / 5) * 300; else if (u < 8.5) x = 230; else if (u < 13.5) x = 230 - ease((u - 8.5) / 5) * 300; else x = -70;
      lorry.setAttribute('transform', 'translate(' + x.toFixed(1) + ',' + (326 + (u > 5 && u < 8.5 ? 0 : Math.sin(t * 22) * 0.5)).toFixed(1) + ')');
    }
    function lid() { var b = svg.querySelector('#ef-back-M use[href="#ef-recbin"]'); flare(b); }
    function glow() { flare(svg.querySelector('#ef-back-M use[href="#ef-efw"]')); }
    function gust() { flare($('ef-g-wind')); flare($('ef-g-pickup')); }
    var armT = -9;
    function toss() { armT = clock; }
    function splash(x, y) {
      var r = mk('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 3 * U, 'class': 'ef-splash' }, gFx);
      setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 700);
    }
    // the litterer's throwing arm (the last pair of lines but one in her figure)
    var litArm = (function () { var g = $('ef-g-litterer'); if (!g) return null; var L = g.querySelectorAll('line'); return [L[8], L[9]]; })();
    var armBase = litArm ? { x1: +litArm[0].getAttribute('x1'), y1: +litArm[0].getAttribute('y1') } : null;


    /* ---------- breaking up: a piece left lying in the environment ends as ever smaller bits ---------- */
    var frags = [], FCOL = ['#8fb9e3', '#f4a3b8', '#ece7d8', '#c3c9cf', '#f3d36d', '#9fd3c7'];
    function fragment(p) {
      for (var i = 0; i < 7; i++) {
        var z = rnd(2, 3.4) * U, e = mk('rect', { width: z.toFixed(1), height: z.toFixed(1), rx: (0.5 * U).toFixed(1), fill: pick(FCOL), stroke: '#000', 'stroke-width': (0.7 * U).toFixed(1) }, gFrag);
        frags.push({ e: e, x: p.x + rnd(-5, 5) * U, y: p.y + rnd(-4, 4) * U, vx: rnd(-7, 7) * U, vy: rnd(-4, 4) * U, a: rnd(0, 90), life: 0, max: rnd(10, 18) });
      }
      while (frags.length > 160) { var f = frags.shift(); if (f.e.parentNode) f.e.parentNode.removeChild(f.e); }
    }
    function stepFrags(dt) {
      for (var i = frags.length - 1; i >= 0; i--) {
        var f = frags[i]; f.life += dt; var t = f.life / f.max;
        if (t >= 1) { if (f.e.parentNode) f.e.parentNode.removeChild(f.e); frags.splice(i, 1); continue; }
        f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= (1 - 1.6 * dt); f.vy *= (1 - 1.6 * dt);
        if (noDraw) continue;
        f.e.setAttribute('transform', 'translate(' + f.x.toFixed(1) + ',' + f.y.toFixed(1) + ') rotate(' + f.a.toFixed(0) + ') scale(' + (t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4 * 0.7).toFixed(2) + ')');
        f.e.setAttribute('opacity', (t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25).toFixed(2));
      }
    }

    /* ---------- people: her pictogram figure, walking. Each lives in the picture space of one circle ---------- */
    var walkers = [];
    function Walker(k, h) {
      var kk = h / 127, W = this, g = mk('g', { 'class': 'ef-walker', opacity: 0 }, $('ef-life-' + k)), legs = mk('g', {}, g), up = mk('g', {}, g);
      function limb(par, wB, wW) { return [mk('line', { stroke: '#000', 'stroke-width': (wB * kk).toFixed(2), 'stroke-linecap': 'round' }, par), mk('line', { stroke: '#fff', 'stroke-width': (wW * kk).toFixed(2), 'stroke-linecap': 'round' }, par)]; }
      function set(l, x1, y1, x2, y2) { l.forEach(function (e) { e.setAttribute('x1', (x1 * kk).toFixed(2)); e.setAttribute('y1', (y1 * kk).toFixed(2)); e.setAttribute('x2', (x2 * kk).toFixed(2)); e.setAttribute('y2', (y2 * kk).toFixed(2)); }); }
      var armB = limb(up, 11.5, 5.5), legB = limb(legs, 13.5, 7.5), legF = limb(legs, 13.5, 7.5), body = limb(up, 27, 21), item = mk('g', {}, up), armF = limb(up, 11.5, 5.5);
      mk('circle', { r: (13.5 * kk).toFixed(2), cy: (-112 * kk).toFixed(2), fill: '#fff', stroke: '#000', 'stroke-width': (3.2 * kk).toFixed(2) }, up);
      set(body, 0, -80, 0, -48);
      W.k = k; W.x = 0; W.y = 0; W.dir = 1; W.ph = 0; W.carry = null; W.bend = 0; W.script = []; W.i = 0; W.t = 0; W.g = g; W._carry = null; W._vis = 0;
      W.draw = function (moving) {
        var sw = moving ? Math.sin(W.ph) : 0, l1 = moving ? Math.max(0, Math.cos(W.ph)) : 0, l2 = moving ? Math.max(0, -Math.cos(W.ph)) : 0;
        set(legB, -4, -48, -4 - sw * 15, -6 - l2 * 5); set(legF, 4, -48, 4 + sw * 15, -6 - l1 * 5);
        if (W.carry) set(armF, 9, -84, 21, -52); else set(armF, 9, -84, 9 - sw * 12 + W.bend * 16, -40 - Math.abs(sw) * 3 + W.bend * 4);
        set(armB, -9, -84, -9 + sw * 12, -40 - Math.abs(sw) * 3);
        if (W.carry !== W._carry) {
          W._carry = W.carry; while (item.firstChild) item.removeChild(item.firstChild);
          if (W.carry) { var w = (W.carry === 'sack' ? 44 : 34) * kk, hh = w * SP.bag.h / SP.bag.w; mk('use', { href: '#ef-bag', x: (21 * kk - w * 0.5).toFixed(2), y: (-50 * kk).toFixed(2), width: w.toFixed(2), height: hh.toFixed(2) }, item); }
        }
        up.setAttribute('transform', W.bend ? 'rotate(' + (W.bend * 42).toFixed(1) + ' 0 ' + (-48 * kk).toFixed(2) + ')' : '');
        g.setAttribute('transform', 'translate(' + W.x.toFixed(1) + ',' + W.y.toFixed(1) + ') scale(' + W.dir + ',1)');
      };
      W.update = function (dt) {
        if (!W.script.length || W.i >= W.script.length) { W.script = W.plan ? W.plan(W) : []; W.i = 0; if (!W.script.length) return; }
        var s = W.script[W.i];
        if (!s._on) {
          s._on = true; W.t = 0;
          if (s.set) for (var q in s.set) W[q] = s.set[q];
          if (s.show != null) { W._vis = s.show ? 1 : 0; g.setAttribute('opacity', W._vis); }
          if (s.go) { s._x0 = W.x; s._y0 = W.y; s._d = Math.hypot(s.go[0] - W.x, s.go[1] - W.y); if (Math.abs(s.go[0] - W.x) > 1.5) W.dir = s.go[0] > W.x ? 1 : -1; }
          if (s.call) s.call(W);
        }
        W.t += dt; var done = false;
        if (s.go) { var T = (s._d / (s.v || 24)) || 0.01, u = Math.min(1, W.t / T); W.x = s._x0 + (s.go[0] - s._x0) * u; W.y = s._y0 + (s.go[1] - s._y0) * u; W.ph += dt * 8.5; if (!noDraw) W.draw(true); done = u >= 1; }
        else if (s.wait != null) { W.bend = s.bend ? Math.sin(Math.min(1, W.t / s.wait) * Math.PI) : 0; if (!noDraw) W.draw(false); done = W.t >= s.wait; if (done) W.bend = 0; }
        else done = true;
        if (done) { s._on = false; W.i++; }
      };
      W.stage = function () { return A(k, W.x, W.y); };
      walkers.push(W);
    }

    // the resident takes a bag out to the bin
    var resident = new Walker('H', 62);
    resident.plan = function () {
      return [{ set: { x: 178, y: 432, carry: 'bag' }, show: true }, { go: [300, 470], v: 26 }, { go: [372, 476], v: 26 }, { wait: 0.7, bend: 1 }, { set: { carry: null }, call: function () { flare($('ef-g-hbin')); } },
        { wait: 0.5 }, { go: [300, 470], v: 26 }, { go: [178, 432], v: 26 }, { show: false }, { wait: rnd(5, 9) }];
    };
    // a waste picker works the dumpsite and carries a sack to the sorting table
    var picker = new Walker('X', 60);
    picker.plan = function () {
      return [{ set: { x: 262, y: 338, carry: null }, show: true }, { go: [rnd(196, 246), rnd(326, 334)], v: 20 }, { wait: 1.3, bend: 1 }, { set: { carry: 'sack' } }, { wait: 0.3 },
        { go: [270, 348], v: 20 }, { go: [279, 392], v: 20 }, { go: [283, 474], v: 20 }, { wait: 0.8, bend: 1 }, { set: { carry: null } }, { wait: rnd(1.5, 3) }, { go: [279, 392], v: 22 }, { go: [262, 338], v: 22 }, { wait: rnd(0.5, 2) }];
    };
    // with no collection, someone carries the household's waste out: to the fire, the open ground or the river
    mk('path', { d: 'M138,296L240,300', stroke: '#000', 'stroke-width': 15, 'stroke-linecap': 'round' }, $('ef-life-U'));
    mk('path', { d: 'M138,296L240,300', stroke: '#B98A56', 'stroke-width': 10.5, 'stroke-linecap': 'round' }, $('ef-life-U'));
    mk('path', { d: 'M152,291.5v10M168,292v10M184,292.8v10M200,293.4v10M216,294v10M230,294.6v10', stroke: '#000', 'stroke-width': 1.6 }, $('ef-life-U'));
    var carrier = new Walker('U', 56);
    carrier.plan = function () {
      var r = Math.random(), from = G.tall ? [128, 196] : [16, 318], S0 = [{ set: { x: from[0], y: from[1], carry: 'bag' }, show: true }];
      if (G.tall) S0.push({ go: [120, 262], v: 24 });
      if (r < 0.3) return S0.concat([{ go: [118, 352], v: 24 }, { go: [138, 372], v: 24 }, { wait: 0.7, bend: 1 }, { set: { carry: null }, call: function (w) { var q = A('U', 162, 372); splash(q[0], q[1]); } }, { wait: 0.8 }, { go: [118, 352], v: 24 }, { go: from, v: 24 }, { show: false }, { wait: rnd(4, 8) }]);
      var burn = r < 0.65, tgt = burn ? [352, 372] : [rnd(262, 318), rnd(416, 436)];
      return S0.concat([{ go: [130, 297], v: 24 }, { go: [246, 301], v: 24 }, { go: tgt, v: 24 }, { wait: 0.7, bend: 1 },
        { set: { carry: null }, call: function () { if (burn) { flare($('ef-fire-U')); puff('U', 402, 246, 2, 1); } } }, { wait: 0.7 }, { go: [246, 301], v: 24 }, { go: [130, 297], v: 24 }, { go: from, v: 24 }, { show: false }, { wait: rnd(4, 8) }]);
    };
    // a sweeper brings a little back: recovered from the environment
    var retA = rim('U', c.M.x, c.M.y, 0), retB = rim('M', c.U.x, c.U.y, 3);
    var retPath = new Path([retA, mid(retA, retB, 0.5, G.tall ? -34 : 56), retB]);
    var retEl = mk('g', { 'class': 'ef-ret' }, gRib);
    mk('path', { d: retPath.d(), fill: 'none', stroke: '#0C913B', 'stroke-width': 3 * U, 'stroke-dasharray': (2 * U) + ' ' + (8 * U), 'stroke-linecap': 'round' }, retEl);
    (function () { var e = retPath.at(retPath.len - 1), a = e[2] * 180 / Math.PI; mk('path', { d: 'M-11,-7L2,0L-11,7', fill: 'none', stroke: '#0C913B', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: 'translate(' + e[0].toFixed(1) + ',' + e[1].toFixed(1) + ') rotate(' + a.toFixed(0) + ') scale(' + U + ')' }, retEl); })();
    var sweeper = new Walker('U', 56), sweepHome = [300, 300];
    function recover(p) {
      var i = resting.indexOf(p); if (i >= 0) resting.splice(i, 1);
      p.resting = false; p.g.classList.remove('ef-out', 'ef-deb'); p.g.classList.add('ef-rec'); p.recovered = true;
      var pit = [spot.pit[0] + rnd(-14, 14) * (c.M.r / 270), spot.pit[1]];
      p.steps = [{ mv: new Path([[p.x, p.y], mid([p.x, p.y], retA, 0.5, -20 * U), retA]), v: 60 }, { mv: retPath, v: 60 }, { mv: new Path([retB, mid(retB, spot.pitTop, 0.5, 14 * U), spot.pitTop]), v: 56 }, { hop: pit, up: 3, dur: 0.6, turn: 60 }, { wait: 2 }, { fade: 1.2 }];
      p.i = 0; pieces.push(p); counts.rec = (counts.rec || 0) + 1; sweepNext = clock + self.sweepGap * rnd(0.7, 1.3);
      if (self.onCount) self.onCount(counts, null);
    }
    sweeper.plan = function (w) {
      if (!w._in) { w._in = true; return [{ set: { x: sweepHome[0], y: sweepHome[1] }, show: true }, { wait: 1 }]; }
      // the nearest piece lying on the right bank
      var best = null, bd = 1e9;
      resting.forEach(function (p) { var q = G.L('U', p.x, p.y); if (q[0] < 236 || p.dead) return; var d = Math.hypot(q[0] - w.x, q[1] - w.y); if (d < bd && d > 12) { bd = d; best = [p, q]; } });
      if (!best || !self.sweeping || clock < sweepNext) return [{ go: [sweepHome[0] + rnd(-30, 40), sweepHome[1] + rnd(-6, 14)], v: 18 }, { wait: rnd(2, 4) }];
      return [{ go: [best[1][0] - 9, best[1][1] + 5], v: 26 }, { wait: 0.9, bend: 1, call: function () { setTimeout(function () { if (!best[0].dead && best[0].resting) recover(best[0]); }, 420 / (self.speed || 1)); } }, { wait: rnd(0.6, 1.6) }];
    };
    self.sweeping = true; self.sweepGap = 24; var sweepNext = 12;

    /* a cow grazes at the edge of the dump (drawn in her manner: flat colour, black line) */
    var cowHead = (function () {
      var g = mk('g', { 'class': 'ef-cow', transform: 'translate(20,347) scale(0.9)' }, $('ef-life-X'));
      [[14, 0], [21, 1], [40, 0], [47, 1]].forEach(function (q) { mk('line', { x1: q[0], y1: 22, x2: q[0], y2: 37, stroke: '#000', 'stroke-width': 5.2, 'stroke-linecap': 'round' }, g); mk('line', { x1: q[0], y1: 22, x2: q[0], y2: 37, stroke: q[1] ? '#E9E2D0' : '#F6F2E6', 'stroke-width': 2.8, 'stroke-linecap': 'round' }, g); });
      mk('path', { d: 'M8,12q-6,5 -3,15', fill: 'none', stroke: '#000', 'stroke-width': 1.8, 'stroke-linecap': 'round' }, g);
      mk('path', { d: 'M7,16C7,8 16,6 30,6C45,6 56,7 56,16C56,24 48,27 30,27C14,27 7,23 7,16Z', fill: '#F6F2E6', stroke: '#000', 'stroke-width': 2.2 }, g);
      mk('path', { d: 'M20,7.4C26,10 29,16 24,20C19,22 15,17 16,11Z M37,9C44,9 48,14 45,20C41,22 37,18 36,13Z', fill: '#3B3A3C' }, g);
      var h = mk('g', {}, g);
      mk('path', { d: 'M56,3l-1,-5', stroke: '#000', 'stroke-width': 2, 'stroke-linecap': 'round' }, h);
      mk('path', { d: 'M50,7C54,1 66,2 70,7C73,11 72,16 67,17C61,18 56,16 52,17C48,16 48,10 50,7Z', fill: '#F6F2E6', stroke: '#000', 'stroke-width': 2.2, 'stroke-linejoin': 'round' }, h);
      mk('path', { d: 'M53,4.5l-4.5,-3.5l1,6Z', fill: '#F6F2E6', stroke: '#000', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, h);
      mk('circle', { cx: 62, cy: 8.5, r: 1.3, fill: '#000' }, h);
      mk('path', { d: 'M67.5,15.2q3,-.6 3.6,-4', fill: 'none', stroke: '#D9A7A0', 'stroke-width': 2.8, 'stroke-linecap': 'round' }, h);
      return h;
    })();

    /* ---------- small things for those who zoom in ---------- */
    // gulls circling over the dumpsite and over the open ground
    var gulls = [[ 'X', 196, 70, 58, 11, 0.5, 0, 1.35 ], [ 'X', 196, 70, 58, 11, 0.5, 2.6, 1.35 ], [ 'U', 318, 108, 62, 15, 0.38, 1.2, 1 ]].map(function (q) {
      var g = mk('g', { 'class': 'ef-gull' }, $('ef-air-' + q[0]));
      var w = mk('g', {}, g);
      mk('path', { d: 'M-10,1Q-5,-6 0,0.5Q5,-6 10,1', fill: 'none', stroke: '#000', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, w);
      return { g: g, w: w, cx: q[1], cy: q[2], rx: q[3], ry: q[4], sp: q[5], ph: q[6], k: q[7] };
    });
    function stepGulls() {
      gulls.forEach(function (b) {
        var a = clock * b.sp + b.ph, x = b.cx + Math.cos(a) * b.rx, y = b.cy + Math.sin(a) * b.ry + Math.sin(clock * 1.3 + b.ph) * 3;
        var flap = 0.55 + 0.45 * Math.sin(clock * 8 + b.ph * 3), dir = Math.sin(a) > 0 ? -1 : 1;
        b.g.setAttribute('transform', 'translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') scale(' + (dir * b.k) + ',' + b.k + ')');
        b.w.setAttribute('transform', 'scale(1,' + flap.toFixed(2) + ')');
      });
    }
    // now and then a fish jumps in the river, among the floating plastic
    var fish = mk('g', { 'class': 'ef-fish', opacity: 0 }, $('ef-life-U')), fishT = 5, fishJ = null;
    mk('path', { d: 'M-8,0C-4,-5.5 5,-5.5 9,0C5,5.5 -4,5.5 -8,0ZM-8,0L-14.5,-5.5L-13.5,5.5Z', fill: '#8FB9E3', stroke: '#000', 'stroke-width': 1.9, 'stroke-linejoin': 'round' }, fish);
    mk('circle', { cx: 4.6, cy: -1.2, r: 1.1, fill: '#000' }, fish);
    function stepFish(dt) {
      fishT -= dt;
      if (!fishJ && fishT <= 0) { var q = rivLocal.at(rnd(0.5, 0.92) * rivLocal.len); fishJ = { x: q[0], y: q[1], t: 0, dir: Math.random() < 0.5 ? -1 : 1 }; var s0 = A('U', q[0] - fishJ.dir * 12, q[1]); splash(s0[0], s0[1]); }
      if (!fishJ) return;
      fishJ.t += dt; var u = fishJ.t / 0.95;
      if (u >= 1) { var s1 = A('U', fishJ.x + fishJ.dir * 13, fishJ.y); splash(s1[0], s1[1]); fishJ = null; fishT = rnd(6, 11); fish.setAttribute('opacity', 0); return; }
      if (noDraw) return;
      fish.setAttribute('opacity', 1);
      fish.setAttribute('transform', 'translate(' + (fishJ.x + fishJ.dir * (u - 0.5) * 26).toFixed(1) + ',' + (fishJ.y - Math.sin(u * Math.PI) * 24).toFixed(1) + ') scale(' + fishJ.dir + ',1) rotate(' + (-55 + 110 * u).toFixed(0) + ')');
    }

    /* ---------- the clock ---------- */
    var clock = 0, last = 0, running = false, raf = 0, spawnT = 0, deck = [], rate = opts.rate || 4, place = null, theMix = null, queue = [], demo = null, noDraw = false;
    function buildDeck(m) {
      var N = 400, ids = Object.keys(FATES), cards = [], rem = [];
      ids.forEach(function (id) { var v = (m[id] || 0) * N, n = Math.floor(v); for (var i = 0; i < n; i++) cards.push(id); rem.push([v - n, id]); });
      rem.sort(function (a, b) { return b[0] - a[0]; });
      for (var i = 0; cards.length < N && i < rem.length; i++) if (rem[i][0] > 0) cards.push(rem[i][1]);
      for (i = cards.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = cards[i]; cards[i] = cards[j]; cards[j] = t; }
      return cards;
    }
    function spawn(fate) {
      if (pieces.length > 150) return;
      var p = new Piece(fate); script(p); pieces.push(p); counts.gen++;
      if (self.onCount) self.onCount(counts, null);
      return p;
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
      if (self.speed) dt *= self.speed;
      step(dt);
    }
    function step(dt) {
      clock += dt;
      // new pieces: the queue (demonstrations asked for by the steps) first, then the place's own mix
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = 1 / (queue.length ? Math.max(rate, 4) : demo ? Math.min(rate, 2.4) : rate);
        if (queue.length) spawn(queue.shift());
        else if (demo) spawn(pick(demo));
        else if (theMix && !self.holdMix) { if (!deck.length) deck = buildDeck(theMix); spawn(deck.pop()); }
      }
      for (var i = pieces.length - 1; i >= 0; i--) {
        var p = pieces[i], r = advance(p, dt);
        if (p.dead || r === 'rest') { pieces.splice(i, 1); if (!p.dead) p.draw(); continue; }
        if (!noDraw) p.draw();
      }
      // smoke and steam
      emitters.forEach(function (m) { m.t -= dt; if (m.t <= 0) { m.t = m.every * rnd(0.7, 1.3); puff(m.k, m.x, m.y, 1, m.dark, m.big); } });
      for (i = puffs.length - 1; i >= 0; i--) {
        var q = puffs[i]; q.life += dt; var t = q.life / q.max;
        if (t >= 1) { q.e.parentNode.removeChild(q.e); puffs.splice(i, 1); continue; }
        q.x += q.vx * dt * (1 + t); q.y += q.vy * dt; q.vy *= (1 - 0.12 * dt);
        q.e.setAttribute('cx', q.x.toFixed(1)); q.e.setAttribute('cy', q.y.toFixed(1)); q.e.setAttribute('r', (q.r * (0.7 + 2.1 * t)).toFixed(1));
        q.e.setAttribute('opacity', ((q.dark ? 0.62 : 0.9) * (t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88)).toFixed(2));
      }
      // river
      ripples.forEach(function (r) {
        r.d = (r.d + dt * 0.035) % 1; var q = rivLocal.at(r.d * rivLocal.len), o = Math.sin(r.d * Math.PI);
        r.e.setAttribute('transform', 'translate(' + (q[0] + r.off).toFixed(1) + ',' + q[1].toFixed(1) + ')'); r.e.setAttribute('opacity', (o * 0.9).toFixed(2));
      });
      stepFrags(dt);
      walkers.forEach(function (w) { w.update(dt); });
      if (!noDraw) stepGulls();
      stepFish(dt);
      if (!noDraw) { var cg = Math.max(0, Math.sin(clock * 0.5)) * (0.75 + 0.25 * Math.sin(clock * 7)); cowHead.setAttribute('transform', 'rotate(' + (cg * 46).toFixed(1) + ' 51 13)'); }
      lorryAt(clock);
      if (litArm) {
        var u = clock - armT, sw = u < 0.5 ? Math.sin(u / 0.5 * Math.PI) : 0, k = 116 / 127;
        var dx = 34 * k + sw * 4, dy = 8 * k - sw * 30 * k;
        litArm.forEach(function (l) { l.setAttribute('x2', (armBase.x1 + dx).toFixed(1)); l.setAttribute('y2', (armBase.y1 + dy).toFixed(1)); });
      }
      if (self.onTick) self.onTick(clock, dt);
    }

    /* ---------- what the page can ask for ---------- */
    this.counts = function () { return counts; };
    this.setPlace = function (p, keep) {
      place = p; theMix = mix(p); deck = []; setRibbons(theMix);
      if (!keep) { resetCounts(); if (self.onCount) self.onCount(counts, null); }
      return theMix;
    };
    this.mix = function () { return theMix; };
    this.burst = function (fates, n) { for (var i = 0; i < (n || 1); i++) fates.forEach(function (f) { queue.push(f); }); };
    this.clearQueue = function () { queue = []; };
    this.start = function () { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); svg.classList.add('ef-run'); };
    this.stop = function () { running = false; cancelAnimationFrame(raf); svg.classList.remove('ef-run'); };
    this.running = function () { return running; };
    this.step = step;                         // for tests and for a still picture
    this.seed = function (sec) { var s = self.onCount; self.onCount = null; noDraw = true; for (var i = 0; i < sec * 30; i++) step(1 / 30); noDraw = false; pieces.forEach(function (p) { p.draw(); }); self.onCount = s; if (s) s(counts, null); };
    this.setDemo = function (f) { demo = f && f.length ? f : null; };
    this.resetCounts = function () { resetCounts(); if (self.onCount) self.onCount(counts, null); };
    this.rate = function (r) { if (r) rate = r; return rate; };
    this.clock = function () { return clock; };
    this.pieces = function () { return pieces; };
    this.spawnOne = function () { if (!theMix) return null; if (!deck.length) deck = buildDeck(theMix); return spawn(deck.pop()); };
    this.walkers = function () { return walkers; };
    this.sweepSoon = function () { sweepNext = Math.min(sweepNext, clock + 2); };
    this.retPath = retPath;
    this.gatePoint = function (id) { return gate[id]; };
    this.FATES = FATES;
  }

  window.EFLife = { Life: Life, mix: mix, Path: Path, FATES: FATES };
})();
