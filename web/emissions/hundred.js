/* "Of every 100 pieces of plastic waste": a picture count in Dr Angeliki Savvantoglou's item drawings.
   All hundred start contained. The ones SPOT counts as emitted for the chosen place cross the boundary,
   as debris or as open burning. Numbers are rounded to whole pieces. */
(function () {
  'use strict';
  var KINDS = ['fly_blue', 'fly_pink', 'lit_bag', 'fly_cup', 'lit_cup', 'fly_can', 'lit_bottle', 'bottle', 'fly_blue', 'lit_bag'];
  var QUICK = [['world', 'World'], ['hic', 'High income'], ['umc', 'Upper middle'], ['lmc', 'Lower middle'], ['lic', 'Low income']];
  function num(v, d) { return v.toLocaleString('en-GB', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function tonnes(t) {
    if (t >= 99.5e6) return num(t / 1e6) + ' million tonnes';
    if (t >= 0.995e6) return num(t / 1e6, 1) + ' million tonnes';
    if (t >= 9950) return num(Math.round(t / 1000) * 1000) + ' tonnes';
    if (t >= 995) return num(Math.round(t / 100) * 100) + ' tonnes';
    return num(Math.round(t)) + ' tonnes';
  }
  function pc(v) { if (v > 0 && v < 0.05) return 'under 0.1%'; return num(v, 1) + '%'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function split(p) { var e = Math.round(p.pct), d = Math.round(p.pct * p.deb / (p.em || 1)); if (d > e) d = e; return { e: e, d: d, b: e - d }; }

  function mount(root, opt) {
    var SP = opt.sprites, PL = opt.places, place = opt.place && PL[opt.place] ? opt.place : 'world';
    var uid = 'e1' + Math.random().toString(36).slice(2, 7), reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.classList.add('ef', 'ef100');
    var ids = KINDS.filter(function (k, i) { return KINDS.indexOf(k) === i; }).concat(['flame_s1']);
    root.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' + ids.map(function (k) { return '<symbol id="' + uid + '-' + k + '" viewBox="0 0 ' + SP[k].w + ' ' + SP[k].h + '">' + SP[k].b + '</symbol>'; }).join('') + '</defs></svg>' +
      '<div class="ef100-head"><div class="ef100-ttl"><h2>Of every 100 pieces of plastic waste</h2><p class="ef100-sub"></p></div><div class="ef100-chips" role="group" aria-label="Place"></div><button class="ef100-re" type="button">Replay</button></div>' +
      '<div class="ef100-body"><div class="ef100-stage"><div class="ef100-line"></div><div class="ef100-bl">EMISSION BOUNDARY</div>' +
      '<div class="ef100-lab con"><b>100</b><span>stay contained</span></div><div class="ef100-lab deb"><b>0</b><span>cross as debris</span></div><div class="ef100-lab burn"><b>0</b><span>are burned in the open</span></div></div>' +
      '<div class="ef100-say" aria-live="polite"></div></div>' +
      '<p class="ef-credit">' + (opt.credit || 'Item drawings by Dr Angeliki Savvantoglou, <a href="https://bearbonesscience.com/" target="_blank" rel="noopener">Bear Bones Science</a>. Numbers: SPOT, the latest data, rounded to whole pieces.') + '</p>';
    function q(s) { return root.querySelector(s); }
    var stage = q('.ef100-stage'), line = q('.ef100-line'), bl = q('.ef100-bl'), chips = q('.ef100-chips'), sub = q('.ef100-sub'), say = q('.ef100-say');
    var lab = { con: q('.ef100-lab.con'), deb: q('.ef100-lab.deb'), burn: q('.ef100-lab.burn') };
    QUICK.forEach(function (c) { var b = document.createElement('button'); b.type = 'button'; b.textContent = c[1]; b.setAttribute('data-p', c[0]); chips.appendChild(b); });

    var items = [];
    for (var i = 0; i < 100; i++) {
      var k = KINDS[(i * 7 + (i >> 3)) % KINDS.length], e = document.createElement('i');
      e.className = 'ef100-i';
      e.innerHTML = '<svg class="fl" viewBox="0 0 ' + SP.flame_s1.w + ' ' + SP.flame_s1.h + '"><use href="#' + uid + '-flame_s1"/></svg><svg class="it" viewBox="0 0 ' + SP[k].w + ' ' + SP[k].h + '"><use href="#' + uid + '-' + k + '"/></svg>';
      e.firstChild.nextSibling.style.transform = 'rotate(' + (((i * 37) % 50) - 25) + 'deg)';
      var a = SP[k].h / SP[k].w; e.setAttribute('data-a', a.toFixed(3));
      stage.appendChild(e); items.push({ e: e, a: a });
    }

    var L = null, timers = [], played = false;
    function clear() { timers.forEach(clearTimeout); timers = []; }
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
    function layout() {
      var p = PL[place], n = split(p), W = stage.clientWidth, wide = W >= 640, s, o = { n: n, wide: wide };
      if (wide) {
        s = Math.max(20, Math.min(38, (W - 150) / 22)); o.s = s; o.x0 = 6; o.y0 = 58; o.xb = o.x0 + 10 * s + 34; o.xd = o.xb + 40; o.cols = 6; o.xn = o.xd + 6 * s + 30;
        o.yd = o.y0; o.H = o.y0 + 10 * s + 10;
      } else {
        s = Math.max(20, Math.min(34, (W - 12) / 10)); o.s = s; o.x0 = (W - 10 * s) / 2; o.y0 = 54; o.yb = o.y0 + 10 * s + 30; o.cols = 5; o.xd = o.x0 - 3; o.xn = o.x0 + 5 * s + 3; o.yd = o.yb + 74;
        o.H = o.yd + Math.max(1, Math.ceil(Math.max(n.d, n.b) / 5)) * s + 10;
      }
      stage.style.height = o.H + 'px';
      items.forEach(function (it) { var z = s * 0.8, w = it.a > 1 ? z / it.a : z, h = it.a > 1 ? z : z * it.a, sv = it.e.lastChild; it.e.style.width = s + 'px'; it.e.style.height = s + 'px'; sv.setAttribute('width', w.toFixed(1)); sv.setAttribute('height', h.toFixed(1)); });
      if (wide) { line.style.cssText = 'left:' + o.xb + 'px;top:8px;height:' + (o.H - 12) + 'px;width:0;border-left:3px dashed #000'; bl.style.cssText = 'left:' + (o.xb - 19) + 'px;top:' + (o.H - 8) + 'px;transform:rotate(-90deg);transform-origin:0 0'; }
      else { line.style.cssText = 'left:0;right:0;top:' + o.yb + 'px;height:0;border-top:3px dashed #000'; bl.style.cssText = 'left:2px;top:' + (o.yb - 19) + 'px'; }
      lab.con.style.left = o.x0 + 'px'; lab.con.style.top = '4px';
      lab.deb.style.left = (o.xd + 3) + 'px'; lab.deb.style.top = (wide ? 4 : o.yb + 12) + 'px';
      lab.burn.style.left = (o.xn + 3) + 'px'; lab.burn.style.top = (wide ? 4 : o.yb + 12) + 'px';
      lab.deb.style.width = lab.burn.style.width = (o.cols * s - 6) + 'px';
      L = o; return o;
    }
    function cell(i) { return [L.x0 + (i % 10) * L.s, L.y0 + Math.floor(i / 10) * L.s]; }
    function slot(kind, j) { var x = kind === 'deb' ? L.xd : L.xn; return [x + (j % L.cols) * L.s, L.yd + Math.floor(j / L.cols) * L.s]; }
    function put(it, xy) { it.e.style.transform = 'translate(' + xy[0].toFixed(1) + 'px,' + xy[1].toFixed(1) + 'px)'; }
    function setNum(k, v) { lab[k].firstChild.textContent = v; }
    function sentence() {
      var p = PL[place], n = L.n;
      say.innerHTML = '<div class="ef-pl">' + esc(p.n) + '</div><div class="ef-fig"><b>' + pc(p.pct) + '</b><span>of plastic waste is emitted: ' + tonnes(p.em) + ' a year</span></div>' +
        '<p>' + tonnes(p.deb) + ' as debris, ' + tonnes(p.burn) + ' open burned.' + (n.e ? '' : ' Fewer than 1 piece in 100 crosses the boundary here.') + '</p>';
      say.classList.add('on');
    }
    function play(instant) {
      clear(); layout(); played = true;
      var n = L.n, keep = 100 - n.e, p = PL[place];
      sub.textContent = p.n + ': all of it starts contained. This many pieces cross the boundary.';
      [].forEach.call(chips.children, function (b) { b.classList.toggle('on', b.getAttribute('data-p') === place); });
      items.forEach(function (it, i) { it.e.classList.remove('deb', 'burn', 'go'); put(it, cell(i)); });
      setNum('con', 100); setNum('deb', 0); setNum('burn', 0); say.classList.remove('on');
      // the pieces that cross are the last of the hundred: debris and open burned take turns
      var order = [], d = 0, b = 0;
      while (d < n.d || b < n.b) { if (d < n.d && (b >= n.b || d / (n.d || 1) <= b / (n.b || 1))) order.push(['deb', d++]); else order.push(['burn', b++]); }
      var gap = instant ? 0 : Math.max(45, Math.min(150, 3600 / (n.e || 1))), t0 = instant ? 0 : 700, c = { con: 100, deb: 0, burn: 0 };
      order.forEach(function (o, j) {
        var it = items[99 - j];
        function go() { it.e.classList.add('go'); put(it, slot(o[0], o[1])); }
        function land() { it.e.classList.add(o[0]); c.con--; c[o[0]]++; setNum('con', c.con); setNum(o[0], c[o[0]]); }
        if (instant) { go(); land(); } else { later(go, t0 + j * gap); later(land, t0 + j * gap + 520); }
      });
      if (instant) sentence(); else later(sentence, t0 + order.length * gap + 700);
    }
    function setPlace(id, quiet) { if (!PL[id]) return; place = id; play(reduce); if (!quiet && opt.onPlace) opt.onPlace(id); }

    chips.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setPlace(b.getAttribute('data-p')); });
    q('.ef100-re').addEventListener('click', function () { play(false); });
    var rt = 0, lastW = stage.clientWidth;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (stage.clientWidth !== lastW) { lastW = stage.clientWidth; play(true); } }, 150); });
    layout(); items.forEach(function (it, i) { put(it, cell(i)); });
    sub.textContent = PL[place].n + ': all of it starts contained. This many pieces cross the boundary.';
    [].forEach.call(chips.children, function (b) { b.classList.toggle('on', b.getAttribute('data-p') === place); });
    if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting && !played) { play(reduce); io.disconnect(); } }, { threshold: 0.35 }); io.observe(stage); }
    else play(reduce);
    root.__ef100 = { setPlace: setPlace, play: play };
    return root.__ef100;
  }
  window.EF100 = { mount: mount };
})();
