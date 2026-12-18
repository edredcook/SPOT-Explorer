/* Emissions concept figure: the drawing.
   Four round scenes after Dr Angeliki Savvantoglou's Managed / Mismanaged / Unmanaged waste circles (Bear Bones Science),
   rebuilt from her own drawings (sprites.json: traced from her artwork) so each part can move.
   Stage units: 1600 x 900. Each circle is drawn in her picture space (560 x 560, centre 280,280, radius 270). */
(function () {
  'use strict';
  var INK = '#000', SKY = '#E2F2F4', GRASS = '#D1E2A3', RIVER = '#B9D9F4';
  var G = { DEB: '#EDC721', BURN: '#E4292C', MAN: '#0C913B', MIS: '#C98A1B' };
  var GATES = { unc: ['#6EAADA', 'Uncollected waste'], col: ['#F2B044', 'Collection system'], lit: ['#DC6133', 'Litter'], dis: ['#3DB991', 'Disposal'], rej: ['#B797B5', 'Rejects'] };
  function setLayout(tall) {
    G.tall = !!tall;
    if (!tall) {
      G.W = 1600; G.H = 900; G.b = [[905, 26], [905, 886]];
      G.c = { H: { x: 165, y: 450, r: 135 }, M: { x: 515, y: 222, r: 180 }, X: { x: 515, y: 678, r: 180 }, U: { x: 1275, y: 490, r: 310 } };
      G.gates = { unc: { x: 905, y: 440, w: 86 }, col: { x: 905, y: 556, w: 66 }, lit: { x: 905, y: 650, w: 66 }, dis: { x: 905, y: 744, w: 66 }, rej: { x: 905, y: 838, w: 66 } };
    } else {
      G.W = 900; G.H = 1620; G.b = [[20, 760], [880, 760]];
      G.c = { H: { x: 450, y: 160, r: 122 }, M: { x: 214, y: 492, r: 186 }, X: { x: 686, y: 492, r: 186 }, U: { x: 450, y: 1250, r: 340 } };
      G.gates = { unc: { x: 450, y: 760, w: 104 }, col: { x: 570, y: 760, w: 76 }, lit: { x: 656, y: 760, w: 76 }, dis: { x: 742, y: 760, w: 76 }, rej: { x: 828, y: 760, w: 76 } };
    }
    Object.keys(G.gates).forEach(function (id) { G.gates[id].col = GATES[id][0]; G.gates[id].name = GATES[id][1]; });
  }
  setLayout(false);
  // picture space <-> stage
  function T(k) { var c = G.c[k], s = c.r / 270; return { s: s, ox: c.x - 280 * s, oy: c.y - 280 * s }; }
  G.T = T;
  G.S = function (k, x, y) { var t = T(k); return [t.ox + x * t.s, t.oy + y * t.s]; };   // picture -> stage
  G.L = function (k, x, y) { var t = T(k); return [(x - t.ox) / t.s, (y - t.oy) / t.s]; }; // stage -> picture

  function f(n) { return (Math.round(n * 10) / 10).toString(); }
  function smooth(p, close) {
    var d = 'M' + f(p[0][0]) + ',' + f(p[0][1]), n = p.length;
    for (var i = 0; i < n - 1; i++) {
      var p0 = p[Math.max(i - 1, 0)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(i + 2, n - 1)];
      d += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ',' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        f(p2[0] - (p3[0] - p1[0]) / 6) + ',' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f(p2[0]) + ',' + f(p2[1]);
    }
    return d + (close ? 'Z' : '');
  }
  G.smooth = smooth;

  var SP = null;
  function asp(id) { return SP[id].h / SP[id].w; }
  // sprite by top-left corner and width
  function S(id, x, y, w, extra) {
    return '<use href="#ef-' + id + '" x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(w * asp(id)) + '"' + (extra || '') + '/>';
  }
  // sprite standing on a point: centre x, base y
  function SB(id, cx, by, w, extra) { return S(id, cx - w / 2, by - w * asp(id), w, extra); }
  G.spr = S; G.sprB = SB; G.asp = asp;

  // her plain bush: a low cloud of three bumps
  function bushP(cx, by, w, col) {
    var h = w * 0.52, x = cx - w / 2, y = by;
    return '<path d="M' + f(x + w * 0.04) + ',' + f(y) + 'C' + f(x - w * 0.08) + ',' + f(y - h * 0.5) + ' ' + f(x + w * 0.14) + ',' + f(y - h * 0.72) + ' ' + f(x + w * 0.27) + ',' + f(y - h * 0.6) +
      'C' + f(x + w * 0.3) + ',' + f(y - h * 1.1) + ' ' + f(x + w * 0.62) + ',' + f(y - h * 1.12) + ' ' + f(x + w * 0.68) + ',' + f(y - h * 0.66) +
      'C' + f(x + w * 0.86) + ',' + f(y - h * 0.84) + ' ' + f(x + w * 1.08) + ',' + f(y - h * 0.4) + ' ' + f(x + w * 0.96) + ',' + f(y) + 'Z" fill="' + col + '" stroke="' + INK + '" stroke-width="3.2" stroke-linejoin="round"/>';
  }
  var LG = '#94C11F', DG = '#0B8E36';

  // her pictogram person, standing. x = centre, y = feet. pose: {armR:[dx,dy], armL:[dx,dy]} hand offsets from the shoulder
  function person(x, y, h, pose) {
    var k = h / 127, o = '';
    function limb(x1, y1, x2, y2, wB, wW) {
      return '<line x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '" stroke="' + INK + '" stroke-width="' + f(wB * k) + '" stroke-linecap="round"/>' +
        '<line x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '" stroke="#fff" stroke-width="' + f(wW * k) + '" stroke-linecap="round"/>';
    }
    pose = pose || {};
    var aL = pose.armL || [-3, 44], aR = pose.armR || [3, 44];
    var sy = y - 84 * k, hy = y - 48 * k;
    o += limb(x - 17 * k, sy, x - 17 * k + aL[0] * k, sy + aL[1] * k, 11.5, 5.5);
    o += limb(x - 6.5 * k, hy, x - 6.5 * k, y - 6 * k, 13.5, 7.5);
    o += limb(x + 6.5 * k, hy, x + 6.5 * k, y - 6 * k, 13.5, 7.5);
    o += limb(x, sy + 4 * k, x, hy, 27, 21);
    o += limb(x + 17 * k, sy, x + 17 * k + aR[0] * k, sy + aR[1] * k, 11.5, 5.5);
    o += '<circle cx="' + f(x) + '" cy="' + f(y - 112 * k) + '" r="' + f(13.5 * k) + '" fill="#fff" stroke="' + INK + '" stroke-width="' + f(3.2 * k) + '"/>';
    return '<g>' + o + '</g>';
  }
  G.person = person;

  // her litter bit: a small grey square, turned
  function bit(x, y, s, a) {
    return '<rect x="' + f(-s / 2) + '" y="' + f(-s / 2) + '" width="' + f(s) + '" height="' + f(s) + '" fill="#9D9D9C" stroke="' + INK + '" stroke-width="' + f(Math.max(1.6, s * 0.2)) + '" transform="translate(' + f(x) + ',' + f(y) + ') rotate(' + a + ')"/>';
  }
  G.bit = bit;

  function label(x, y, lines, size) {
    var o = '<text class="ef-art-t" x="' + f(x) + '" y="' + f(y) + '" font-size="' + (size || 22) + '" text-anchor="middle">';
    lines.forEach(function (l, i) { o += '<tspan x="' + f(x) + '" dy="' + (i ? (size || 22) * 1.16 : 0) + '">' + l + '</tspan>'; });
    return o + '</text>';
  }

  /* one round scene. hz = horizon points in picture space (the ends are moved onto the circle) */
  function disc(k, hz, back, front, opts) {
    opts = opts || {};
    var t = T(k), R = 270, C = 280;
    function onCircle(y, left) { var dx = Math.sqrt(Math.max(0, R * R - (y - C) * (y - C))); return left ? C - dx : C + dx; }
    hz[0][0] = onCircle(hz[0][1], true); hz[hz.length - 1][0] = onCircle(hz[hz.length - 1][1], false);
    var a = hz[0], b = hz[hz.length - 1], hd = smooth(hz);
    var lowLarge = (a[1] < C || b[1] < C) ? 1 : 0;
    var o = '<g id="ef-c-' + k + '" class="ef-disc" transform="translate(' + f(t.ox) + ',' + f(t.oy) + ') scale(' + t.s.toFixed(4) + ')">';
    o += '<clipPath id="ef-clip-' + k + '"><circle cx="280" cy="280" r="270"/></clipPath>';
    o += '<g clip-path="url(#ef-clip-' + k + ')">';
    o += '<rect x="0" y="0" width="560" height="560" fill="' + SKY + '"/>';
    o += '<g id="ef-sky-' + k + '"></g>';
    o += '<path d="' + hd + 'L570,' + f(b[1]) + 'L570,570L-10,570L-10,' + f(a[1]) + 'Z" fill="' + GRASS + '"/>';
    o += (opts.under || '');
    o += '<path d="' + hd + '" fill="none" stroke="' + INK + '" stroke-width="6.5" stroke-linecap="round"/>';
    o += '<g id="ef-back-' + k + '">' + back + '</g>';
    o += '<g id="ef-life-' + k + '"></g>';
    o += '<g id="ef-front-' + k + '">' + (front || '') + '</g>';
    o += '<g id="ef-air-' + k + '"></g>';
    o += '</g>';
    // outline: thick below the horizon, dashed over the sky, as she draws it
    o += '<path d="M' + f(a[0]) + ',' + f(a[1]) + 'A270,270 0 ' + lowLarge + ' 0 ' + f(b[0]) + ',' + f(b[1]) + '" fill="none" stroke="' + INK + '" stroke-width="8.5" stroke-linecap="round"/>';
    o += '<path d="M' + f(b[0]) + ',' + f(b[1]) + 'A270,270 0 ' + (1 - lowLarge) + ' 0 ' + f(a[0]) + ',' + f(a[1]) + '" fill="none" stroke="' + INK + '" stroke-width="4.6" stroke-dasharray="10 9.5"/>';
    o += '</g>';
    return o;
  }

  function build(sprites, tall) {
    SP = sprites; setLayout(tall);
    var defs = '<defs>';
    Object.keys(SP).forEach(function (id) { defs += '<symbol id="ef-' + id + '" viewBox="0 0 ' + SP[id].w + ' ' + SP[id].h + '">' + SP[id].b + '</symbol>'; });
    defs += '<radialGradient id="ef-glow"><stop offset="0" stop-color="#FFB13B" stop-opacity=".85"/><stop offset="1" stop-color="#FFB13B" stop-opacity="0"/></radialGradient>';
    defs += '<linearGradient id="ef-envbg" x1="0" ' + (G.tall ? 'x2="0" y1="0" y2="1"' : 'x2="1" y1="0" y2="0"') + '><stop offset="0" stop-color="#F1F6EC" stop-opacity="0"/><stop offset=".06" stop-color="#F1F6EC"/><stop offset="1" stop-color="#EEF5F1"/></linearGradient>';
    defs += '</defs>';
    var o = defs;
    // the two sides
    // (drawn far past the edges of the figure, so it still fills the frame when the viewer zooms out or pans)
    o += G.tall ? '<rect class="ef-bg-env" x="-3000" y="' + (G.b[0][1] - 30) + '" width="' + (G.W + 6000) + '" height="' + (G.H - G.b[0][1] + 30) + '" fill="url(#ef-envbg)"/><rect x="-3000" y="' + (G.H - 1) + '" width="' + (G.W + 6000) + '" height="4000" fill="#EEF5F1"/>'
      : '<rect class="ef-bg-env" x="' + (G.b[0][0] - 40) + '" y="-3000" width="' + (G.W - G.b[0][0] + 40) + '" height="' + (G.H + 6000) + '" fill="url(#ef-envbg)"/><rect x="' + (G.W - 1) + '" y="-3000" width="4000" height="' + (G.H + 6000) + '" fill="#EEF5F1"/>';
    o += '<g id="ef-ribbons"></g>';

    /* ---- Generated: homes ---- */
    var H = '';
    H += SB('tree', 452, 330, 128);
    H += SB('houses', 232, 440, 330);
    H += bushP(448, 452, 60, LG) + bushP(92, 360, 44, DG);
    H += '<g id="ef-g-hbin">' + wheelie(395, 470, 46) + '</g>';
    o += disc('H', [[0, 300], [120, 292], [260, 300], [400, 296], [0, 302]], H, '');

    /* ---- Managed ---- */
    var M = '';
    M += SB('recbin', 111, 232, 98);
    M += SB('bush_d', 205, 194, 52) + bushP(241, 202, 28, LG);
    M += SB('tree', 298, 192, 78);
    M += SB('efw', 420, 256, 158);
    M += SB('bush_d', 322, 252, 50) + bushP(284, 260, 46, LG);
    M += SB('tree', 70, 458, 118) + bushP(104, 460, 32, DG);
    M += S('landfill', 165, 330, 292);
    M += label(111, 262, ['Recycled']) + label(424, 290, ['Energy from', 'waste']) + label(226, 456, ['Landfill']);
    o += disc('M', [[0, 176], [70, 170], [130, 181], [190, 158], [245, 172], [300, 198], [360, 208], [430, 214], [490, 221], [0, 212]], M, '');

    /* ---- Mismanaged ---- */
    var X = '';
    X += SB('tree', 150, 214, 112);
    X += SB('bush_d', 74, 236, 46) + bushP(40, 244, 34, LG);
    X += '<g id="ef-g-pickup">' + S('pickup', 322, 150, 176) + '</g>';
    X += '<g id="ef-g-wind" class="ef-wind">' + S('wind', 262, 118, 58) + '</g>';
    X += S('dumpheap', 36, 262, 236);
    X += S('openbin', 138, 378, 126) + SB('bush_l', 122, 492, 60);
    X += S('sorter', 292, 392, 92);
    X += '<g id="ef-g-litterer">' + person(432, 424, 116, { armR: [34, 8] }) + '</g>';
    X += S('lit_bag', 468, 398, 42) + S('lit_cup', 458, 380, 14) + bit(480, 368, 9, 20) + bit(496, 386, 7, 50);
    X += bushP(486, 322, 44, DG);
    X += label(150, 367, ['Dumpsites'], 20) + label(222, 514, ['Unsecured bins'], 18) + label(406, 262, ['Unsecured vehicles'], 18) + label(454, 446, ['Littering'], 18);
    o += disc('X', [[0, 212], [48, 206], [88, 230], [140, 224], [210, 212], [330, 214], [440, 210], [0, 208]], X, '');

    /* ---- Unmanaged: the environment ---- */
    var riverL = [[60, 197], [128, 213], [180, 243], [181, 268], [146, 298], [127, 330], [119, 378], [106, 412], [62, 448]];
    var riverR = [[188, 532], [208, 452], [196, 384], [201, 342], [228, 302], [234, 270], [216, 236], [190, 213], [142, 199]];
    var riv = smooth(riverL) + 'L' + f(riverR[0][0]) + ',' + f(riverR[0][1]) + smooth(riverR).replace(/^M[^C]+/, '') + 'Z';
    var under = '<path d="' + riv + '" fill="' + RIVER + '"/><g id="ef-river"></g>' +
      '<path d="' + smooth(riverL) + '" fill="none" stroke="' + INK + '" stroke-width="5.2" stroke-linecap="round"/>' +
      '<path d="' + smooth(riverR) + '" fill="none" stroke="' + INK + '" stroke-width="5.2" stroke-linecap="round"/>';
    var U = '';
    U += SB('bush_l', 211, 196, 52) + bushP(246, 207, 32, DG);
    U += SB('bush_d', 342, 238, 60) + bushP(300, 246, 46, LG);
    U += SB('tree_d', 487, 244, 150) + bushP(512, 248, 38, DG);
    U += S('pile', 24, 210, 100);
    // a sign at the edge of the dumping ground, readable only close up: with no collection, it does not stop anyone
    U += noDumping(240, 452) + bit(258, 455, 6, 25) + bit(226, 458, 5, 60) + S('lit_cup', 247, 446, 11);
    U += label(82, 290, ['Uncollected', 'litter'], 21) + label(410, 404, ['Open burned'], 21) + label(330, 478, ['Informal (dispersed)', 'dumping'], 19);
    var Uf = SB('tree', 73, 264, 132);
    o += disc('U', [[0, 196], [60, 200], [120, 181], [170, 165], [215, 178], [250, 200], [300, 204], [345, 239], [400, 238], [450, 222], [500, 206], [0, 202]], U, Uf, { under: under });
    G.river = { L: riverL, R: riverR };

    /* ---- the emission boundary and its five gates ---- */
    o += '<g id="ef-boundary"><line class="ef-bglow" x1="' + G.b[0][0] + '" y1="' + G.b[0][1] + '" x2="' + G.b[1][0] + '" y2="' + G.b[1][1] + '" stroke="#f6a542" stroke-width="' + (G.tall ? 30 : 20) + '" stroke-linecap="round" opacity="0"/><line class="ef-bline" x1="' + G.b[0][0] + '" y1="' + G.b[0][1] + '" x2="' + G.b[1][0] + '" y2="' + G.b[1][1] + '" stroke="' + INK + '" stroke-width="3.6" stroke-dasharray="11 9" stroke-linecap="round"/></g>';
    o += '<g id="ef-gates">';
    Object.keys(G.gates).forEach(function (id) {
      var g = G.gates[id], h = g.w * asp('tile_' + id); g.h = h;
      // a = where a piece arrives on the contained side, b = where it leaves on the uncontained side
      if (G.tall) { g.a = [g.x, g.y - h / 2 - 10]; g.b = [g.x, g.y + h / 2 + 10]; } else { g.a = [g.x - g.w / 2 - 10, g.y]; g.b = [g.x + g.w / 2 + 10, g.y]; }
      o += '<g class="ef-gate" id="ef-gate-' + id + '" data-g="' + id + '"><g class="ef-gate-in"><rect x="' + f(g.x - g.w / 2 + 2) + '" y="' + f(g.y - h / 2 + 2) + '" width="' + f(g.w - 4) + '" height="' + f(h - 4) + '" rx="' + f(g.w * 0.1) + '" fill="#fff"/>' +
        S('tile_' + id, g.x - g.w / 2, g.y - h / 2, g.w) + '</g></g>';
    });
    o += '</g>';
    o += '<g id="ef-fx"></g><g id="ef-pieces"></g><g id="ef-top"></g>';
    return { svg: o, G: G };
  }

  // a small sign on a post (drawn in her line)
  function noDumping(x, by) {
    return '<g class="ef-sign"><line x1="' + f(x) + '" y1="' + f(by) + '" x2="' + f(x) + '" y2="' + f(by - 32) + '" stroke="' + INK + '" stroke-width="4.4" stroke-linecap="round"/>' +
      '<line x1="' + f(x) + '" y1="' + f(by) + '" x2="' + f(x) + '" y2="' + f(by - 32) + '" stroke="#B98A56" stroke-width="2" stroke-linecap="round"/>' +
      '<rect x="' + f(x - 26) + '" y="' + f(by - 47) + '" width="52" height="17" rx="2.5" fill="#fff" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<text class="ef-art-t" x="' + f(x) + '" y="' + f(by - 36.2) + '" font-size="6.8" font-weight="700" text-anchor="middle" fill="#E4292C" style="fill:#E4292C">NO DUMPING</text></g>';
  }
  // a plain wheelie bin for the homes (drawn in her line)
  function wheelie(cx, by, h) {
    var w = h * 0.62, x = cx - w / 2, y = by - h;
    return '<path d="M' + f(x + w * 0.08) + ',' + f(y + h * 0.2) + 'L' + f(x + w * 0.16) + ',' + f(by - h * 0.06) + 'L' + f(x + w * 0.84) + ',' + f(by - h * 0.06) + 'L' + f(x + w * 0.92) + ',' + f(y + h * 0.2) + 'Z" fill="#C6C6C6" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<rect x="' + f(x) + '" y="' + f(y + h * 0.08) + '" width="' + f(w) + '" height="' + f(h * 0.13) + '" rx="3" fill="#DADADA" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="' + f(x + w * 0.26) + '" cy="' + f(by - h * 0.05) + '" r="' + f(h * 0.07) + '" fill="#575756" stroke="' + INK + '" stroke-width="2.2"/>';
  }

  window.EFScene = { build: build, G: G };
})();
