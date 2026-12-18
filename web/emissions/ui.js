/* Emissions concept figure: the page around the drawing.
   Steps the viewer clicks through one at a time, labels, a place chooser with SPOT's numbers,
   looking around (drag, wheel, pinch) and places that can be clicked. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var EORDER = ['unc_deb', 'unc_burn', 'lit_deb', 'col_deb', 'dis_deb', 'dis_burn', 'rej_deb', 'rej_burn'];
  var SRC = [
    { id: 'unc', name: 'Uncollected waste', col: '#6EAADA', fates: ['unc_deb', 'unc_burn'], idx: [0, 1], what: 'Never collected, so people dump it or burn it themselves.' },
    { id: 'dis', name: 'Disposal', col: '#3DB991', fates: ['dis_deb', 'dis_burn'], idx: [4, 5], what: 'Blown, washed or burned out of dumpsites.' },
    { id: 'lit', name: 'Litter', col: '#DC6133', fates: ['lit_deb'], idx: [2], what: 'Dropped, and never swept up.' },
    { id: 'col', name: 'Collection system', col: '#F2B044', fates: ['col_deb'], idx: [3], what: 'Lost from open bins and uncovered vehicles.' },
    { id: 'rej', name: 'Rejects', col: '#B797B5', fates: ['rej_deb', 'rej_burn'], idx: [6, 7], what: 'Discarded by sorting and reprocessing.' }
  ];
  var SRCBY = {}; SRC.forEach(function (s) { SRCBY[s.id] = s; });
  var DEB = '#EDC721', BURN = '#E4292C';

  /* ---------- numbers ---------- */
  function num(v, d) { return v.toLocaleString('en-GB', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function tonnes(t) {
    if (t >= 99.5e6) return num(t / 1e6) + ' million tonnes';
    if (t >= 0.995e6) return num(t / 1e6, 1) + ' million tonnes';
    if (t >= 9950) return num(Math.round(t / 1000) * 1000) + ' tonnes';
    if (t >= 995) return num(Math.round(t / 100) * 100) + ' tonnes';
    return num(Math.round(t)) + ' tonnes';
  }
  function pc(v) { if (v > 0 && v < 0.05) return 'under 0.1%'; return num(v, 1) + '%'; }
  function people(n) {
    if (n >= 0.995e9) return num(n / 1e9, 2) + ' billion';
    if (n >= 9.95e6) return num(n / 1e6) + ' million';
    if (n >= 0.995e6) return num(n / 1e6, 1) + ' million';
    if (n >= 1000) return num(Math.round(n / 1000) * 1000);
    return num(Math.round(n));
  }
  function srcShare(p, s) { var t = p.s.reduce(function (a, b) { return a + (b || 0); }, 0) || 1; return s.idx.reduce(function (a, i) { return a + (p.s[i] || 0); }, 0) / t * 100; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- the steps ---------- */
  var STEPS = [
    { key: 'over', short: 'Overview', view: 'all', demo: null },
    { key: 'gen', short: 'Generated', view: 'gen', demo: null },
    { key: 'man', short: 'Managed', view: 'man', demo: ['rec', 'efw', 'lf'] },
    { key: 'mis', short: 'Mismanaged', view: 'mis', demo: ['dump', 'dump', 'dump', 'dump', 'lit_deb', 'col_deb', 'dis_deb', 'dis_burn', 'rej_deb'] },
    { key: 'bnd', short: 'Boundary', view: 'bnd', demo: EORDER },
    { key: 'five', short: 'Five ways', view: 'five', demo: EORDER },
    { key: 'two', short: 'Two kinds', view: 'two', demo: ['unc_deb', 'unc_burn', 'dis_burn', 'lit_deb', 'unc_burn', 'dis_deb'] },
    { key: 'next', short: 'Afterwards', view: 'next', demo: ['unc_deb', 'lit_deb', 'dis_deb', 'col_deb', 'unc_deb'] },
    { key: 'cmp', short: 'Compare', view: 'all', demo: null }
  ];
  var VIEWS = {
    wide: { all: [0, 0, 1600, 900], gen: [0, 225, 600, 450], man: [240, 6, 560, 420], mis: [240, 474, 560, 420], bnd: [520, 150, 800, 745], five: [300, 360, 1000, 540], two: [840, 140, 760, 740], next: [930, 262, 610, 632] },
    tall: { all: [0, 0, 900, 1620], gen: [110, 0, 680, 720], man: [0, 262, 470, 440], mis: [430, 262, 470, 440], bnd: [0, 600, 900, 420], five: [330, 270, 570, 680], two: [0, 640, 900, 980], next: [60, 880, 700, 740] }
  };

  function waffle(p) {
    var e = p.pct, d = e * p.deb / (p.em || 1), nd = Math.round(d), nb = Math.round(e) - nd, o = '<div class="ef-waf" role="img" aria-label="100 squares, one for each of 100 pieces of plastic waste">';
    if (nb < 0) { nb = 0; }
    for (var i = 0; i < 100; i++) o += '<i class="' + (i < nb ? 'b' : i < nb + nd ? 'd' : '') + '" style="--d:' + (i * 12) + 'ms"></i>';
    o += '</div><div class="ef-wl"><span><i style="background:' + BURN + '"></i>Open burned</span><span><i style="background:' + DEB + '"></i>Debris</span><span><i style="background:#dfe6ee"></i>Still contained</span></div>';
    return o;
  }
  function statHead(p) { return '<div class="ef-pl">' + esc(p.n) + '</div>'; }
  function big(v, t) { return '<div class="ef-fig"><b>' + v + '</b><span>' + t + '</span></div>'; }

  function panelHTML(step, p, st) {
    var k = step.key, o = '';
    if (k === 'over') {
      o += '<h3>When does plastic waste become pollution?</h3>' +
        '<p>SPOT counts plastic as <b>emitted</b> at the moment it leaves human control.</p>' +
        '<p>Left of the dashed line, waste is contained: in bins, lorries, facilities, even dumpsites. Right of it is the environment, where nothing holds it. Every piece that crosses is an emission.</p>' +
        '<div class="ef-stat">' + statHead(p) + big(pc(p.pct), 'of plastic waste crosses the boundary: ' + tonnes(p.em) + ' a year') + waffle(p) + '</div>' +
        '<button class="ef-start" data-go="1">Step through it</button>';
    } else if (k === 'gen') {
      o += '<h3>It starts as waste</h3>' +
        '<p>Homes, shops and businesses throw plastic away every day.</p>' +
        '<p>Each piece then goes one of three ways: into the <b>managed</b> system, into the <b>mismanaged</b> system, or it is <b>never collected</b> at all. The width of each band shows the share that goes that way.</p>' +
        '<div class="ef-stat">' + statHead(p) + big(tonnes(p.pwg).replace(' tonnes', ''), 'tonnes of plastic waste a year, about ' + num(p.pwg / p.pop * 1000, p.pwg / p.pop * 1000 < 10 ? 1 : 0) + ' kg for each person') + '</div>';
    } else if (k === 'man') {
      o += '<h3>Managed: held where it is meant to be</h3>' +
        '<p>Recycling, energy from waste and controlled landfill are engineered or dedicated facilities. Plastic that reaches them is <b>contained</b>: it is where it is intended to be.</p>' +
        '<div class="ef-stat">' + statHead(p) + big(pc(p.sdg), 'of municipal solid waste is managed in controlled facilities') + '</div>' +
        '<p class="ef-note">In SPOT\'s data, energy from waste is counted with controlled disposal for most countries.</p>';
    } else if (k === 'mis') {
      o += '<h3>Mismanaged: basic control, and leaks</h3>' +
        '<p>Dumpsites, open bins, uncovered collection vehicles, litter. This waste is still under a form of control, however basic: most of what is tipped at a dumpsite is buried by later loads and stays there.</p>' +
        '<p>But pieces blow, wash and fall out, and dumps are often set alight.</p>' +
        '<div class="ef-stat">' + statHead(p) + big(pc(p.m[4] || 0), 'of municipal solid waste goes to uncontrolled disposal') + '</div>';
    } else if (k === 'bnd') {
      o += '<h3>The emission boundary</h3>' +
        '<blockquote>“We define plastic emissions as material that has moved from the managed or mismanaged systems (in which waste is subject to a form of control, however basic; contained state) to the unmanaged system (the environment; uncontained state) with no control.”<cite>Cottom, Cook &amp; Velis, Nature, 2024</cite></blockquote>' +
        '<p>The boundary is a change of state, not a place on a map. A bottle in a bin is contained. The same bottle on the verge beside it has been emitted.</p>';
    } else if (k === 'five') {
      o += '<h3>Five ways across</h3><p>Every emission passes one of five gates. Choose one to watch it.</p><div class="ef-stat">' + statHead(p) + '<div class="ef-srcs">';
      SRC.forEach(function (s) {
        var v = srcShare(p, s);
        o += '<button class="ef-src' + (st.src === s.id ? ' on' : '') + '" data-src="' + s.id + '"><i style="background:' + s.col + '"></i><span><b>' + s.name + '</b><small>' + s.what + '</small><em style="--w:' + Math.max(v, 0.6).toFixed(1) + '%;background:' + s.col + '"></em></span><strong>' + pc(v) + '</strong></button>';
      });
      o += '</div><div class="ef-note">Share of the plastic emitted. ' + (p.nocol > 0 ? people(p.nocol) + ' people here have no waste collection.' : '') + '</div></div>';
    } else if (k === 'two') {
      var db = p.deb / (p.em || 1) * 100;
      o += '<h3>Two kinds of emission</h3>' +
        '<p><b class="ef-kd">Debris</b>: pieces larger than 5 mm, loose in the environment.</p>' +
        '<p><b class="ef-kb">Open burned</b>: plastic set alight in open, uncontrolled fires, on dumpsites or wherever uncollected waste is burned. SPOT counts the mass of plastic that is burned this way.</p>' +
        '<div class="ef-stat">' + statHead(p) + '<div class="ef-two"><i style="width:' + db.toFixed(1) + '%;background:' + DEB + '"></i><i style="width:' + (100 - db).toFixed(1) + '%;background:' + BURN + '"></i></div>' +
        '<div class="ef-two-l"><span><b>' + tonnes(p.deb) + '</b>debris, ' + pc(db) + '</span><span><b>' + tonnes(p.burn) + '</b>open burned, ' + pc(100 - db) + '</span></div>' +
        (p.exp > 0 ? '<div class="ef-note">' + people(p.exp) + ' people here live where waste is burned in the open.</div>' : '') + '</div>';
    } else if (k === 'next') {
      o += '<h3>What happens afterwards</h3>' +
        '<p>SPOT is an emission inventory. It counts what crosses the boundary, and stops there.</p>' +
        '<p>Where the plastic goes next, across land, down rivers and out to sea, is a separate question of transport.</p>' +
        '<p>Once loose, larger pieces are technically and economically hard to recover, and they break down into ever smaller ones. A little is brought back by sweeping and clean-ups.</p>';
    } else if (k === 'cmp') {
      o += '<h3>Same picture, different places</h3>' +
        '<p>Where everything is collected and disposal is controlled, almost nothing crosses. Where collection is missing, most emissions are waste that was never collected.</p>' +
        '<div class="ef-stat"><div class="ef-pl">Share of plastic waste emitted</div><div class="ef-cmp">';
      ['hic', 'umc', 'lmc', 'lic', 'world'].forEach(function (id) {
        var q = st.PL[id]; o += '<button class="ef-cmpr' + (st.place === id ? ' on' : '') + '" data-place="' + id + '"><span>' + esc(q.n) + '</span><em><i style="width:' + Math.max(q.pct, 0.7).toFixed(1) + '%"></i></em><strong>' + pc(q.pct) + '</strong></button>';
      });
      o += '</div>' + (st.PL[st.place].k === 'group' && ['hic', 'umc', 'lmc', 'lic', 'world'].indexOf(st.place) >= 0 ? '' : '<div class="ef-cmp"><button class="ef-cmpr on" data-place="' + st.place + '"><span>' + esc(p.n) + '</span><em><i style="width:' + Math.max(p.pct, 0.7).toFixed(1) + '%"></i></em><strong>' + pc(p.pct) + '</strong></button></div>') +
        '<div class="ef-note">Choose a row, or any country or region from the list above the drawing, and watch the flows change.</div></div>';
    }
    return o;
  }

  /* ---------- places that can be clicked ---------- */
  var HOT = [
    { id: 'homes', k: 'H', x: 236, y: 372, r: 118, t: 'Where waste starts', b: 'Households, shops and businesses generate plastic waste. SPOT starts from how much each municipality produces.', n: function (p) { return tonnes(p.pwg) + ' of plastic waste a year'; } },
    { id: 'rec', k: 'M', x: 111, y: 190, r: 64, t: 'Recycled', b: 'Collected for recycling and passed on to sorting and reprocessing. Contained.', f: ['rec'] },
    { id: 'efw', k: 'M', x: 420, y: 186, r: 84, t: 'Energy from waste', b: 'Burned inside an engineered plant, with the gases cleaned. This is not open burning.', f: ['efw'] },
    { id: 'lf', k: 'M', x: 306, y: 380, r: 112, t: 'Landfill', b: 'Engineered and operated to hold waste. Her drawing shows a lined cell, with the gas collected to make power.', f: ['lf'], n: function (p) { return pc(p.sdg) + ' of municipal solid waste managed in controlled facilities'; } },
    { id: 'dump', k: 'X', x: 150, y: 300, r: 92, t: 'Dumpsites', b: 'Uncontrolled disposal. Most material is buried by later loads and stays put. The exposed surface is open to wind, rain and fire.', f: ['dump', 'dump', 'dis_deb', 'dis_burn'], n: function (p) { return pc(p.m[4] || 0) + ' of municipal solid waste goes to uncontrolled disposal'; } },
    { id: 'veh', k: 'X', x: 410, y: 190, r: 84, t: 'Unsecured vehicles', b: 'Uncovered loads shed light plastic on the way to disposal.', f: ['col_deb'] },
    { id: 'bins', k: 'X', x: 200, y: 432, r: 62, t: 'Unsecured bins', b: 'Open or overflowing containers lose plastic to wind, rain and animals.', f: ['col_deb'] },
    { id: 'litr', k: 'X', x: 458, y: 380, r: 56, t: 'Littering', b: 'Dropped rather than binned. Some is swept up later. What is never swept up has been emitted.', f: ['lit_deb'] },
    { id: 'sort', k: 'X', x: 338, y: 446, r: 48, t: 'Sorting and reprocessing', b: 'Not everything collected for recycling can be used. Where there is no controlled disposal, the rejects are dumped or burned.', f: ['rej_deb', 'rej_burn'] },
    { id: 'pile', k: 'U', x: 78, y: 238, r: 62, t: 'Uncollected litter', b: 'Litter that no one comes to sweep up stays in the environment.' },
    { id: 'river', k: 'U', x: 176, y: 326, r: 52, t: 'Rivers', b: 'Rivers carry debris onwards. SPOT counts the plastic when it crosses the boundary and does not follow it downstream.', f: ['unc_deb', 'lit_deb', 'dis_deb'] },
    { id: 'river2', k: 'U', x: 150, y: 452, r: 50, same: 'river' },
    { id: 'fire', k: 'U', x: 402, y: 312, r: 86, t: 'Open burned', b: 'Waste burned in the open with no controls, by households without a collection or on dumpsites.', f: ['unc_burn', 'unc_burn', 'dis_burn'], n: function (p) { return tonnes(p.burn) + ' of plastic open burned a year'; } },
    { id: 'dumping', k: 'U', x: 330, y: 446, r: 62, t: 'Informal (dispersed) dumping', b: 'With no collection, households dump waste on open land or into water.', f: ['unc_deb'], n: function (p) { return p.nocol > 0 ? people(p.nocol) + ' people without waste collection' : ''; } }
  ];
  var GATECARD = {
    unc: 'Waste that is never collected. People with no service have little choice but to manage it themselves, by dumping or burning it.',
    col: 'Plastic lost while waste is being collected: from open or overflowing bins and from uncovered vehicles.',
    lit: 'Plastic dropped as litter and never swept up.',
    dis: 'Plastic that escapes from uncontrolled disposal sites, carried off by wind and water or burned on the site.',
    rej: 'Material rejected by sorting and reprocessing that is then dumped or burned.'
  };

  function mount(root, opt) {
    opt = opt || {};
    var base = opt.base || '';
    root.classList.add('ef');
    if (opt.sprites && opt.places) { start(root, opt.sprites, opt.places, opt); return; }
    root.innerHTML = '<div class="ef-load">Loading the drawing…</div>';
    Promise.all([fetch(base + 'sprites.json').then(function (r) { return r.json(); }), fetch(base + 'places.json').then(function (r) { return r.json(); })])
      .then(function (d) { start(root, d[0], d[1], opt); })
      .catch(function (e) { root.innerHTML = '<div class="ef-load">The drawing could not be loaded.</div>'; if (window.console) console.error(e); });
  }

  function start(root, SP, PL, opt) {
    var st = { step: 0, place: opt.place && PL[opt.place] ? opt.place : 'world', tall: null, src: null, PL: PL, moved: false, paused: false };
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.innerHTML =
      '<div class="ef-head"><div class="ef-ttl"><h2>The emission boundary</h2><p>When plastic waste stops being contained, SPOT counts it as an emission.</p></div>' +
      '<label class="ef-place"><span>Numbers for</span><select aria-label="Place"></select></label>' +
      '<button class="ef-pp" type="button" aria-pressed="false"></button></div>' +
      '<div class="ef-top"><div class="ef-stage" tabindex="0" role="application" aria-label="Animated drawing: plastic waste moving from homes into managed and mismanaged systems, and across the emission boundary into the environment. Drag to move, scroll or pinch to zoom.">' +
      '<div class="ef-cam"></div>' +
      '<div class="ef-foot"><div class="ef-key"><span class="d">Debris</span><span class="b">Open burned</span><span class="ef-live"></span></div><button class="ef-follow" type="button">Follow one piece</button></div>' +
      '<div class="ef-cap" hidden><span class="ef-chip"></span><span class="ef-cap-t" aria-live="polite"></span><button class="ef-cap-again" type="button">Another</button><button class="ef-cap-x" type="button" aria-label="Stop following">&times;</button></div>' +
      '<div class="ef-zoom"><button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out">&minus;</button></div>' +
      '<button class="ef-backview" type="button" hidden>Back to this step</button>' +
      '<div class="ef-card" hidden></div></div>' +
      '<div class="ef-panel"></div></div>' +
      '<div class="ef-bar"><button class="ef-nav prev" type="button">Back</button><ol class="ef-dots"></ol><button class="ef-nav next" type="button">Next</button></div>' +
      '<p class="ef-credit">' + (opt.credit || 'Drawings by Dr Angeliki Savvantoglou, <a href="https://bearbonesscience.com/" target="_blank" rel="noopener">Bear Bones Science</a>, from Cottom, Cook &amp; Velis (2024), <i>Nature</i>, CC BY 4.0, rearranged and animated here. Numbers: SPOT, the latest data. Pieces are drawn far larger than life.') + '</p>';
    function q(s) { return root.querySelector(s); }
    var stage = q('.ef-stage'), camEl = q('.ef-cam'), panel = q('.ef-panel'), dots = q('.ef-dots'), sel = q('.ef-place select'), card = q('.ef-card'),
      live = q('.ef-live'), backview = q('.ef-backview'), pp = q('.ef-pp'), cap = q('.ef-cap'), chip = q('.ef-chip'), capT = q('.ef-cap-t');
    var svg, G, life, cam = { k: 1, x: 0, y: 0 }, fitK = 1;

    /* place list */
    (function () {
      var groups = [['', []], ['Income groups', []], ['Regions', []], ['Countries', []]];
      Object.keys(PL).forEach(function (id) { var p = PL[id]; (id === 'world' ? groups[0][1] : p.k === 'group' ? groups[1][1] : p.k === 'region' ? groups[2][1] : groups[3][1]).push([id, p.n]); });
      groups[2][1].sort(function (a, b) { return a[1].localeCompare(b[1]); }); groups[3][1].sort(function (a, b) { return a[1].localeCompare(b[1]); });
      var o = '';
      groups.forEach(function (g) { var inner = g[1].map(function (e) { return '<option value="' + e[0] + '">' + esc(e[1]) + '</option>'; }).join(''); o += g[0] ? '<optgroup label="' + g[0] + '">' + inner + '</optgroup>' : inner; });
      sel.innerHTML = o; sel.value = st.place;
    })();
    STEPS.forEach(function (s, i) { var li = document.createElement('li'); li.innerHTML = '<button type="button" data-step="' + i + '" aria-label="' + (i ? 'Step ' + i + ': ' : '') + s.short + '"><b>' + (i || '&#9679;') + '</b><span>' + s.short + '</span></button>'; dots.appendChild(li); });

    /* ---------- the drawing ---------- */
    function mk(tag, attrs, parent, text) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; }
    function buildScene() {
      var tall = root.clientWidth < 760;
      st.tall = tall; root.classList.toggle('ef-tall', tall);
      if (life) life.stop();
      var b = EFScene.build(SP, tall); G = b.G;
      camEl.innerHTML = '<svg class="ef-svg now" xmlns="' + NS + '" width="' + G.W + '" height="' + G.H + '" viewBox="0 0 ' + G.W + ' ' + G.H + '" aria-hidden="true">' + b.svg + '</svg>';
      svg = camEl.firstChild; svg.style.setProperty('--ef-dash', tall ? '-23.25' : '-15');
      life = new EFLife.Life(svg, G, SP, {});
      fol = null; cap.hidden = true;
      labels(); hotspots();
      life.onTick = onTick;
      life.setPlace(PL[st.place]);
      life.seed(reduce ? 90 : 70);
      life.onCount = onCount;
      applyStep(false);
      if (!st.paused) life.start();
      setPP();
    }

    /* labels drawn on the stage, in the site's type */
    var gatePct = {};
    function labels() {
      var top = svg.querySelector('#ef-top'), U = G.tall ? 1.5 : 1, defs = svg.querySelector('defs');
      var hdr = mk('g', { 'class': 'ef-hdr' }, top);
      function text(x, y, str, size, o) { o = o || {}; var a = { x: x, y: y, 'font-size': size, 'class': 'ef-t ' + (o.cls || '') }; if (o.anchor) a['text-anchor'] = o.anchor; if (o.rot != null) a.transform = 'rotate(' + o.rot + ' ' + x + ' ' + y + ')'; return mk('text', a, o.cls === 'ef-t-b' ? top : hdr, str); }
      // titles bent round the top of each circle
      [['H', 'GENERATED', '#16273a'], ['M', 'MANAGED', '#0B7A31'], ['X', 'MISMANAGED', '#A45A00'], ['U', 'UNMANAGED: THE ENVIRONMENT', '#16273a']].forEach(function (d) {
        var c = G.c[d[0]], R = c.r + 13 * U, sz = Math.max(15 * U, Math.min(27 * U, c.r * 0.105));
        mk('path', { id: 'ef-arc-' + d[0], d: 'M' + (c.x - R) + ',' + c.y + 'A' + R + ',' + R + ' 0 0 1 ' + (c.x + R) + ',' + c.y }, defs);
        var t = mk('text', { 'class': 'ef-t ef-t-arc', 'font-size': sz.toFixed(1), fill: d[2] }, top);
        mk('textPath', { href: '#ef-arc-' + d[0], startOffset: '50%', 'text-anchor': 'middle' }, t, d[1]);
      });
      if (!G.tall) {
        text(34, 66, 'Contained', 40, { cls: 'ef-t-h' }); text(36, 94, 'in engineered or dedicated facilities', 16, { cls: 'ef-t-s' }); text(36, 116, '(intended to be there)', 16, { cls: 'ef-t-s' });
        text(1566, 66, 'Uncontained', 40, { cls: 'ef-t-h', anchor: 'end' }); text(1564, 94, 'in the natural or built environment', 16, { cls: 'ef-t-s', anchor: 'end' }); text(1564, 116, '(unintentionally present)', 16, { cls: 'ef-t-s', anchor: 'end' });
        text(891, 142, 'EMISSION BOUNDARY', 17, { cls: 'ef-t-b', anchor: 'middle', rot: -90 });
      } else {
        text(24, 64, 'Contained', 44, { cls: 'ef-t-h' }); text(26, 94, 'in engineered or', 20, { cls: 'ef-t-s' }); text(26, 120, 'dedicated facilities', 20, { cls: 'ef-t-s' }); text(26, 146, '(intended to be there)', 20, { cls: 'ef-t-s' });
        text(24, 812, 'Uncontained', 44, { cls: 'ef-t-h' }); text(26, 840, 'in the natural or built environment', 19, { cls: 'ef-t-s' }); text(26, 865, '(unintentionally present)', 19, { cls: 'ef-t-s' });
        text(24, 742, 'EMISSION BOUNDARY', 23, { cls: 'ef-t-b' });
      }
      // each gate: its share of the emissions
      Object.keys(G.gates).forEach(function (id) {
        var g = G.gates[id], w = 50 * U, h = 21 * U, x = g.x + g.w / 2 - w + 7 * U, y = g.y - g.h / 2 - h * 0.45;
        var gg = mk('g', { 'class': 'ef-gp' }, top);
        mk('rect', { x: x.toFixed(1), y: y.toFixed(1), width: w, height: h, rx: h / 2, fill: g.col, stroke: '#fff', 'stroke-width': 2 * U }, gg);
        gatePct[id] = mk('text', { x: (x + w / 2).toFixed(1), y: (y + h * 0.72).toFixed(1), 'font-size': 13 * U, 'text-anchor': 'middle', 'class': 'ef-t ef-t-gp' }, gg, '');
      });
      setGatePct();
      // recovered from the environment, and where the plastic goes on to
      var rp = life.retPath, rm = rp.at(rp.len * 0.5);
      mk('text', { x: rm[0].toFixed(0), y: (rm[1] - 12 * U).toFixed(0), 'font-size': 13.5 * U, 'text-anchor': 'middle', 'class': 'ef-t ef-t-rec' }, top, 'Recovered');
      var on = mk('g', { 'class': 'ef-only-next' }, top), m0 = G.S('U', 116, 536), m1 = G.S('U', 104, 566), sc = G.c.U.r / 310;
      mk('path', { d: 'M' + m0[0].toFixed(0) + ',' + m0[1].toFixed(0) + 'L' + m1[0].toFixed(0) + ',' + m1[1].toFixed(0) + 'm' + (9 * sc).toFixed(1) + ',' + (-9 * sc).toFixed(1) + 'l' + (-9 * sc).toFixed(1) + ',' + (9 * sc).toFixed(1) + 'l' + (-3 * sc).toFixed(1) + ',' + (-12.5 * sc).toFixed(1), fill: 'none', stroke: '#2f6fb0', 'stroke-width': 4 * sc, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, on);
      mk('text', { x: (m1[0] - 4).toFixed(0), y: (m1[1] + 22 * U).toFixed(0), 'font-size': 14.5 * U, 'text-anchor': 'middle', 'class': 'ef-t ef-t-on' }, on, 'Onwards by river to the sea:');
      mk('text', { x: (m1[0] - 4).toFixed(0), y: (m1[1] + 40 * U).toFixed(0), 'font-size': 14.5 * U, 'text-anchor': 'middle', 'class': 'ef-t ef-t-on' }, on, 'transport, not counted here');
      halo = mk('circle', { r: 21 * U, 'class': 'ef-halo', opacity: 0 }, top);
    }
    var halo = null;
    function setGatePct() { var p = PL[st.place]; SRC.forEach(function (s) { if (gatePct[s.id]) { var v = srcShare(p, s); gatePct[s.id].textContent = v > 0 && v < 0.05 ? '<0.1%' : num(v, v < 10 ? 1 : 0) + '%'; } }); }

    function hotspots() {
      var g = mk('g', { id: 'ef-hot' }, svg);
      HOT.forEach(function (h) { var c = G.S(h.k, h.x, h.y); mk('circle', { cx: c[0].toFixed(1), cy: c[1].toFixed(1), r: (h.r * G.c[h.k].r / 270).toFixed(1), 'class': 'ef-hs', 'data-h': h.same || h.id }, g); });
      Object.keys(G.gates).forEach(function (id) { var t = G.gates[id]; mk('rect', { x: t.x - t.w / 2, y: t.y - t.h / 2, width: t.w, height: t.h, rx: 6, 'class': 'ef-hs', 'data-h': 'gate-' + id }, g); });
    }

    /* ---------- the camera ---------- */
    function insets() { return st.tall ? { t: 6, b: 40, l: 6, r: 6 } : { t: 8, b: 44, l: 8, r: 8 }; }
    function rectCam(r) {
      var sw = stage.clientWidth, sh = stage.clientHeight, m = insets(), aw = sw - m.l - m.r, ah = sh - m.t - m.b;
      var k = Math.min(aw / r[2], ah / r[3]);
      return { k: k, x: m.l + (aw - r[2] * k) / 2 - r[0] * k, y: m.t + (ah - r[3] * k) / 2 - r[1] * k };
    }
    function setCam(c, anim) {
      cam = c; svg.classList.toggle('now', !anim);
      svg.style.transform = 'translate(' + c.x.toFixed(1) + 'px,' + c.y.toFixed(1) + 'px) scale(' + c.k.toFixed(4) + ')';
      stage.classList.toggle('zoomed', c.k > fitK * 1.15);
      placeCard();
    }
    function stepView(anim) {
      var V = VIEWS[st.tall ? 'tall' : 'wide'];
      fitK = rectCam(V.all).k;
      setCam(rectCam(V[STEPS[st.step].view]), anim); st.moved = false; backview.hidden = true;
    }
    function clampCam(c) {
      var sw = stage.clientWidth, sh = stage.clientHeight;
      c.k = Math.max(fitK * 0.85, Math.min(fitK * 9, c.k));
      var w = G.W * c.k, h = G.H * c.k, mx = sw * 0.5, my = sh * 0.5;
      c.x = Math.max(mx - w, Math.min(sw - mx, c.x)); c.y = Math.max(my - h, Math.min(sh - my, c.y));
      return c;
    }
    function zoomAt(px, py, f, anim) {
      var k = Math.max(fitK * 0.85, Math.min(fitK * 9, cam.k * f)), r = k / cam.k;
      setCam(clampCam({ k: k, x: px - (px - cam.x) * r, y: py - (py - cam.y) * r }), anim); userMoved();
    }
    function userMoved() { st.moved = true; backview.hidden = false; }

    var ptrs = {}, drag = null, pinch = null, tapHS = null, tapPc = null;
    function pos(e) { var r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    stage.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.ef-zoom,.ef-backview,.ef-card,.ef-foot,.ef-cap')) return;
      ptrs[e.pointerId] = pos(e); var ids = Object.keys(ptrs);
      if (ids.length === 1) { drag = { p: pos(e), cam: cam, far: false }; tapHS = e.target.getAttribute && e.target.getAttribute('data-h'); var pg = e.target.closest && e.target.closest('.ef-pc'); tapPc = pg && pg.__p ? pg.__p : null; }
      else if (ids.length === 2) { var a = ptrs[ids[0]], b = ptrs[ids[1]]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, cam: cam, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; drag = null; tapHS = null; }
    });
    stage.addEventListener('pointermove', function (e) {
      if (!ptrs[e.pointerId]) return; ptrs[e.pointerId] = pos(e);
      if (pinch) {
        var ids = Object.keys(ptrs); if (ids.length < 2) return; var a = ptrs[ids[0]], b = ptrs[ids[1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        var k = Math.max(fitK * 0.85, Math.min(fitK * 9, pinch.cam.k * d / pinch.d)), r = k / pinch.cam.k;
        setCam(clampCam({ k: k, x: c[0] - (pinch.c[0] - pinch.cam.x) * r, y: c[1] - (pinch.c[1] - pinch.cam.y) * r }), false); userMoved(); e.preventDefault();
      } else if (drag) {
        var p = pos(e), dx = p[0] - drag.p[0], dy = p[1] - drag.p[1];
        if (!drag.far && Math.hypot(dx, dy) < 6) return;
        if (!drag.far) { drag.far = true; stage.classList.add('drag'); try { stage.setPointerCapture(e.pointerId); } catch (x) { } }
        setCam(clampCam({ k: drag.cam.k, x: drag.cam.x + dx, y: drag.cam.y + dy }), false); userMoved(); if (fol) fol.free = true;
      }
    });
    function up(e) {
      var was = drag; delete ptrs[e.pointerId]; if (Object.keys(ptrs).length < 2) pinch = null; if (!Object.keys(ptrs).length) { drag = null; stage.classList.remove('drag'); }
      if (e.type === 'pointerup' && was && !was.far) { if (tapPc && !tapPc.dead) follow(tapPc); else if (tapHS) openCard(tapHS, pos(e)); else if (!e.target.closest('.ef-card')) closeCard(); }
      tapHS = null; tapPc = null;
    }
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', function (e) { e.preventDefault(); var p = pos(e); zoomAt(p[0], p[1], Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)), false); }, { passive: false });
    q('.ef-zoom').addEventListener('click', function (e) { var z = e.target.getAttribute('data-z'); if (z) zoomAt(stage.clientWidth / 2, stage.clientHeight / 2, z === 'in' ? 1.5 : 1 / 1.5, true); });
    backview.addEventListener('click', function () { stepView(true); });

    /* ---------- following one piece from the bin to wherever it ends ---------- */
    var fol = null;
    function narr(p) {
      var f = p.fate, out = p.counted, end = p.dead || p.resting, y = EFLife.FATES[f].y, t, fl = p.g.classList.contains('ef-float'), RIV = 'Carried off down the river. SPOT does not follow it further.';
      var c = p.recovered ? ['Recovered', 'rec'] : out ? (y === 'burn' ? ['Emitted: open burned', 'burn'] : ['Emitted: debris', 'deb']) : ['Contained', 'con'];
      if (p.recovered) t = end ? 'Swept up and taken to landfill.' : 'Picked up by a sweeper and brought back.';
      else if (f === 'rec') t = end ? 'Into the recycling bin. Contained.' : 'Collected for recycling.';
      else if (f === 'efw') t = end ? 'Burned inside an engineered plant. Contained.' : 'Collected, and sent to energy from waste.';
      else if (f === 'lf') t = end ? 'Buried in a controlled landfill. Contained.' : 'Collected, and sent to a controlled landfill.';
      else if (f === 'dump') t = end ? 'Buried in the dump. Still contained, just.' : 'Collected, then tipped at a dumpsite.';
      else if (f === 'unc_deb') t = !out ? 'Never collected. The household has to deal with it.' : end ? (fl ? RIV : 'Dumped on open ground. It stays in the environment.') : 'Across the boundary: dumped by hand.';
      else if (f === 'unc_burn') t = !out ? 'Never collected. The household has to deal with it.' : end ? 'Burned in the open.' : 'Across the boundary: on its way to an open fire.';
      else if (f === 'lit_deb') t = !out ? 'Dropped as litter.' : end ? (fl ? RIV : 'Litter that stays in the environment.') : 'Never swept up: across the boundary.';
      else if (f === 'col_deb') t = !out ? 'Put out for collection, in an open bin or on an uncovered vehicle.' : end ? (fl ? RIV : 'Lost during collection. It stays in the environment.') : 'Blown off: across the boundary.';
      else if (f === 'dis_deb') t = !out ? 'Collected, then tipped at a dumpsite.' : end ? (fl ? RIV : 'Escaped from the dump. It stays in the environment.') : 'Blown or washed off the dump: across the boundary.';
      else if (f === 'dis_burn') t = !out ? 'Collected, then tipped at a dumpsite.' : 'The dump was set alight. Burned in the open.';
      else if (f === 'rej_deb') t = !out ? 'Collected for recycling, then rejected at sorting.' : end ? (fl ? RIV : 'A sorting reject, loose in the environment.') : 'Dumped: across the boundary.';
      else t = !out ? 'Collected for recycling, then rejected at sorting.' : 'Burned in the open after being rejected.';
      return [c, t];
    }
    function follow(p) {
      if (!p) return;
      fol = { p: p, free: false, txt: '' }; cap.hidden = false; closeCard();
      if (!life.running()) { st.paused = false; life.start(); setPP(); }
      userMoved();
    }
    function stopFollow() { fol = null; cap.hidden = true; if (halo) halo.setAttribute('opacity', 0); }
    function onTick(clock, dt) {
      if (!fol) return;
      var p = fol.p, n = narr(p), key = n[0][1] + n[1];
      if (key !== fol.txt) { fol.txt = key; chip.textContent = n[0][0]; chip.className = 'ef-chip ' + n[0][1]; capT.textContent = n[1]; }
      var end = p.dead || p.resting;
      halo.setAttribute('cx', p.x.toFixed(1)); halo.setAttribute('cy', p.y.toFixed(1)); halo.setAttribute('opacity', end ? Math.max(0, +halo.getAttribute('opacity') - dt * 0.6) : 1);
      if (end || fol.free) return;
      var sw = stage.clientWidth, sh = stage.clientHeight, k = Math.max(cam.k, fitK * 2.3), a = 1 - Math.exp(-dt * 3.2);
      var tx = sw / 2 - p.x * k, ty = sh * 0.52 - p.y * k;
      setCam({ k: cam.k + (k - cam.k) * a, x: cam.x + (tx - cam.x) * a, y: cam.y + (ty - cam.y) * a }, false);
    }
    q('.ef-follow').addEventListener('click', function () { follow(life.spawnOne()); });
    cap.addEventListener('click', function (e) { if (e.target.closest('.ef-cap-x')) { stopFollow(); stepView(true); } else if (e.target.closest('.ef-cap-again')) follow(life.spawnOne()); });

    /* ---------- cards for the places that can be clicked ---------- */
    var cardAt = null;
    function openCard(id, at) {
      var p = PL[st.place], o = '', f = null;
      if (id.indexOf('gate-') === 0) {
        var s = SRCBY[id.slice(5)], v = srcShare(p, s); f = s.fates;
        o = '<h4><i style="background:' + s.col + '"></i>' + s.name + '</h4><p>' + GATECARD[s.id] + '</p><p class="ef-cn"><b>' + pc(v) + '</b> of the plastic emitted (' + esc(p.n) + ')</p>';
      } else {
        var h = HOT.filter(function (x) { return x.id === id; })[0]; if (!h) return; f = h.f;
        var n = h.n ? h.n(p) : '';
        o = '<h4>' + h.t + '</h4><p>' + h.b + '</p>' + (n ? '<p class="ef-cn">' + n + ' (' + esc(p.n) + ')</p>' : '');
      }
      card.innerHTML = '<button class="ef-x" type="button" aria-label="Close">&times;</button>' + o + (f ? '<button class="ef-send" type="button">Send pieces this way</button>' : '');
      card.hidden = false; cardAt = { s: [(at[0] - cam.x) / cam.k, (at[1] - cam.y) / cam.k], f: f };
      placeCard();
    }
    function placeCard() {
      if (card.hidden || !cardAt) return;
      if (st.tall) { card.style.left = '8px'; card.style.right = '8px'; card.style.top = 'auto'; card.style.bottom = '46px'; return; }
      var x = cardAt.s[0] * cam.k + cam.x, y = cardAt.s[1] * cam.k + cam.y, w = card.offsetWidth, h = card.offsetHeight, sw = stage.clientWidth, sh = stage.clientHeight;
      var L = x + 22; if (L + w > sw - 8) L = x - 22 - w; L = Math.max(8, Math.min(sw - w - 8, L));
      var T = Math.max(8, Math.min(sh - h - 52, y - h / 2));
      card.style.left = L + 'px'; card.style.top = T + 'px'; card.style.right = 'auto'; card.style.bottom = 'auto';
    }
    function closeCard() { card.hidden = true; cardAt = null; }
    card.addEventListener('click', function (e) {
      if (e.target.closest('.ef-x')) closeCard();
      else if (e.target.closest('.ef-send') && cardAt && cardAt.f) { life.burst(cardAt.f, Math.max(1, Math.round(6 / cardAt.f.length))); if (!life.running() && !reduce) { st.paused = false; life.start(); setPP(); } }
    });

    /* ---------- steps ---------- */
    function fullMix() { return !STEPS[st.step].demo; }
    function applyStep(anim) {
      var s = STEPS[st.step];
      root.setAttribute('data-step', s.key);
      life.clearQueue(); life.setDemo(st.step === 5 && st.src ? SRCBY[st.src].fates : s.demo);
      life.resetCounts(); stopFollow();
      life.sweepGap = s.key === 'next' ? 6 : 26; if (s.key === 'next') life.sweepSoon();
      panel.innerHTML = '<div class="ef-k"><b>' + (st.step || '&#9679;') + '</b><span>' + (st.step ? 'Step ' + st.step + ' of ' + (STEPS.length - 1) : 'Overview') + '</span></div>' + panelHTML(s, PL[st.place], st);
      panel.classList.remove('swap'); void panel.offsetWidth; panel.classList.add('swap');
      [].forEach.call(dots.children, function (li, i) { li.className = i < st.step ? 'done' : i === st.step ? 'cur' : ''; var b = li.firstChild; if (i === st.step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      q('.ef-nav.prev').disabled = st.step === 0; q('.ef-nav.next').disabled = st.step === STEPS.length - 1;
      closeCard(); stepView(anim); onCount(life.counts());
    }
    function go(i) { i = Math.max(0, Math.min(STEPS.length - 1, i)); if (i === st.step) return; st.step = i; st.src = null; applyStep(true); }
    function setPlace(id, quiet) {
      if (!PL[id]) return; st.place = id; sel.value = id;
      if (!quiet && opt.onPlace) opt.onPlace(id);
      life.setPlace(PL[id]); setGatePct();
      var s = STEPS[st.step];
      panel.innerHTML = '<div class="ef-k"><b>' + (st.step || '&#9679;') + '</b><span>' + (st.step ? 'Step ' + st.step + ' of ' + (STEPS.length - 1) : 'Overview') + '</span></div>' + panelHTML(s, PL[id], st);
      if (!card.hidden) closeCard();
    }
    function onCount(c) {
      if (!fullMix()) { live.textContent = ''; return; }
      live.textContent = c.gen ? c.gen + ' pieces so far, ' + c.em + ' across the boundary' + (c.gen >= 40 ? ' (' + num(c.em / c.gen * 100, 0) + '%)' : '') : '';
    }
    q('.ef-bar').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('prev')) go(st.step - 1); else if (b.classList.contains('next')) go(st.step + 1); else if (b.hasAttribute('data-step')) go(+b.getAttribute('data-step'));
    });
    panel.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-go')) go(+b.getAttribute('data-go'));
      else if (b.hasAttribute('data-src')) {
        var id = b.getAttribute('data-src'); st.src = st.src === id ? null : id;
        [].forEach.call(panel.querySelectorAll('.ef-src'), function (x) { x.classList.toggle('on', x.getAttribute('data-src') === st.src); });
        life.clearQueue(); life.setDemo(st.src ? SRCBY[st.src].fates : STEPS[st.step].demo);
        if (st.src) life.burst(SRCBY[st.src].fates, 2);
      } else if (b.hasAttribute('data-place')) setPlace(b.getAttribute('data-place'));
    });
    sel.addEventListener('change', function () { setPlace(sel.value); });
    root.addEventListener('keydown', function (e) {
      if (e.target.tagName === 'SELECT') return;
      if (e.key === 'ArrowRight') { go(st.step + 1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { go(st.step - 1); e.preventDefault(); } else if (e.key === 'Escape') { closeCard(); if (fol) { stopFollow(); stepView(true); } }
    });

    /* ---------- running and resting ---------- */
    function setPP() { var on = life && life.running(); pp.textContent = on ? 'Pause' : 'Play'; pp.setAttribute('aria-pressed', on ? 'false' : 'true'); }
    pp.addEventListener('click', function () { if (life.running()) { life.stop(); st.paused = true; } else { life.start(); st.paused = false; } setPP(); });
    var seen = true;
    function wake() { if (!life) return; var should = seen && !document.hidden && !st.paused; if (should && !life.running()) life.start(); else if (!should && life.running()) life.stop(); setPP(); }
    if (reduce) st.paused = true;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; wake(); }, { threshold: 0.05 }).observe(stage);
    document.addEventListener('visibilitychange', wake);

    var rt = 0, lastW = 0;
    function onResize() {
      var w = root.clientWidth; if (!w || w === lastW) return; lastW = w;
      if ((w < 760) !== st.tall) buildScene(); else stepView(false);
    }
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(onResize, 120); });
    if ('ResizeObserver' in window) { var sz = ''; new ResizeObserver(function () { var k = stage.clientWidth + 'x' + stage.clientHeight; if (k === sz) return; sz = k; if (svg && (root.clientWidth < 760) === st.tall && !st.moved && !fol) stepView(false); }).observe(stage); }
    lastW = root.clientWidth; buildScene();
    root.__ef = { go: go, setPlace: setPlace, life: function () { return life; }, state: st, cam: function () { return cam; } };
  }

  window.EF = { mount: mount };
})();
