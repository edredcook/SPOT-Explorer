/* "Contained or emitted?": eight cases that test where SPOT draws the emission boundary.
   Each small round scene is put together from Dr Angeliki Savvantoglou's drawings. */
(function () {
  'use strict';
  function num(v, d) { return v.toLocaleString('en-GB', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  var USE = ['recbin', 'bottle', 'dumpheap', 'bag', 'flame_big', 'efw', 'pickup', 'wind', 'fly_pink', 'fly_cup', 'lit_cup', 'pile', 'sorter', 'lit_bag', 'lit_bottle'];

  function mount(root, opt) {
    var SP = opt.sprites, W = opt.places.world, uid = 'eq' + Math.random().toString(36).slice(2, 7);
    function U(id, x, y, w, extra) { return '<use href="#' + uid + '-' + id + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + (w * SP[id].h / SP[id].w).toFixed(1) + '"' + (extra || '') + '/>'; }
    function person(x, y, h, armR, armL) {
      var k = h / 127, o = '';
      function limb(x1, y1, x2, y2, wB, wW) { return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#000" stroke-width="' + (wB * k).toFixed(1) + '" stroke-linecap="round"/><line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#fff" stroke-width="' + (wW * k).toFixed(1) + '" stroke-linecap="round"/>'; }
      var sy = y - 84 * k, hy = y - 48 * k; armL = armL || [-3, 44]; armR = armR || [3, 44];
      o += limb(x - 17 * k, sy, x - 17 * k + armL[0] * k, sy + armL[1] * k, 11.5, 5.5) + limb(x - 6.5 * k, hy, x - 6.5 * k, y - 6 * k, 13.5, 7.5) + limb(x + 6.5 * k, hy, x + 6.5 * k, y - 6 * k, 13.5, 7.5) +
        limb(x, sy + 4 * k, x, hy, 27, 21) + limb(x + 17 * k, sy, x + 17 * k + armR[0] * k, sy + armR[1] * k, 11.5, 5.5);
      return o + '<circle cx="' + x + '" cy="' + (y - 112 * k).toFixed(1) + '" r="' + (13.5 * k).toFixed(1) + '" fill="#fff" stroke="#000" stroke-width="' + (3.2 * k).toFixed(1) + '"/>';
    }
    var n = 0;
    function scene(hz, inner, under) {
      var id = uid + 'c' + (n++);
      return '<svg viewBox="0 0 200 200" aria-hidden="true"><clipPath id="' + id + '"><circle cx="100" cy="100" r="92"/></clipPath><g clip-path="url(#' + id + ')"><rect width="200" height="200" fill="#E2F2F4"/>' +
        '<path d="M0,' + hz + 'Q50,' + (hz - 9) + ' 100,' + hz + 'T200,' + (hz - 2) + 'V200H0Z" fill="#D1E2A3"/>' + (under || '') + '<path d="M0,' + hz + 'Q50,' + (hz - 9) + ' 100,' + hz + 'T200,' + (hz - 2) + '" fill="none" stroke="#000" stroke-width="3"/>' + inner + '</g>' +
        '<path d="M8.5,' + (hz - 3) + 'A92,92 0 0 0 191.5,' + (hz - 2) + '" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round"/><path d="M191.5,' + (hz - 2) + 'A92,92 0 0 0 8.5,' + (hz - 3) + '" fill="none" stroke="#000" stroke-width="2.3" stroke-dasharray="5 4.6"/></svg>';
    }
    var smoke = function (x, y, dark) { return [0, 1, 2].map(function (i) { return '<circle class="efq-puff efq-d' + i + '" cx="' + x + '" cy="' + y + '" r="7" fill="' + (dark ? '#4d5157' : '#fff') + '"' + (dark ? '' : ' stroke="#9aa5b1" stroke-width="1"') + '/>'; }).join(''); };
    var dis = (W.s[4] || 0) + (W.s[5] || 0), unc = (W.s[0] || 0) + (W.s[1] || 0);
    var CASES = [
      { q: 'A bottle goes into a recycling bin.', a: 'c', why: 'It is inside the waste system, where it is meant to be.',
        art: scene(104, U('recbin', 62, 62, 76) + '<g class="efq-drop">' + U('bottle', 93, 14, 13) + '</g>') },
      { q: 'A bag is tipped at a dumpsite and buried by the next load.', a: 'c', why: 'Surprisingly, yes. A dumpsite is uncontrolled disposal, but it is still a form of control, however basic. SPOT counts plastic that stays buried there as retained.',
        art: scene(96, '<g class="efq-tip">' + U('bag', 86, 50, 28) + '</g>' + U('dumpheap', 18, 104, 164)) },
      { q: 'Then the dumpsite is set alight.', a: 'b', why: 'Plastic burned in open, uncontrolled fires is an emission. Disposal sites are the source of ' + num(dis, 1) + '% of the world\'s plastic emissions, nearly all of it by burning.',
        art: scene(96, smoke(104, 62, 1) + '<g class="efq-flame">' + U('flame_big', 74, 60, 56) + '</g>' + U('dumpheap', 18, 104, 164)) },
      { q: 'Plastic is burned in an energy from waste plant.', a: 'c', why: 'Burning inside an engineered plant is managed treatment. Only open, uncontrolled fires count as open burning.',
        art: scene(112, smoke(143, 44, 0) + U('efw', 34, 46, 132)) },
      { q: 'A wrapper blows off an uncovered collection truck.', a: 'd', why: 'It was collected, then lost on the way. SPOT counts this under the collection system.',
        art: scene(112, '<g class="efq-wind">' + U('wind', 22, 48, 34) + '</g>' + U('pickup', 34, 74, 124) + '<g class="efq-fly">' + U('fly_pink', 62, 62, 24) + '</g><g class="efq-fly efq-fly2">' + U('fly_cup', 78, 58, 13) + '</g>') },
      { q: 'A cup is dropped in the street and swept up the next morning.', a: 'c', why: 'Litter that is swept up re-enters the waste system. SPOT counts only uncollected litter as an emission.',
        art: scene(104, person(74, 158, 84, [16, 34]) + '<line x1="94" y1="118" x2="116" y2="158" stroke="#000" stroke-width="3" stroke-linecap="round"/><path d="M108,152l14,-5l5,12l-15,5z" fill="#F2B044" stroke="#000" stroke-width="2" stroke-linejoin="round"/><g class="efq-sweep">' + U('lit_cup', 128, 146, 15) + '</g>' +
          '<path d="M160,128l3,30h20l3,-30z" fill="#C6C6C6" stroke="#000" stroke-width="2.4" stroke-linejoin="round"/><rect x="157" y="123" width="32" height="6" rx="2" fill="#DADADA" stroke="#000" stroke-width="2.4"/>') },
      { q: 'A household with no collection dumps its waste by the river.', a: 'd', why: 'Uncollected waste is the largest source: ' + num(unc, 1) + '% of the world\'s plastic emissions. Where nobody collects, people have little choice but to dump it or burn it.',
        art: scene(100, person(56, 150, 76, [14, 36]) + U('bag', 62, 108, 22) + U('pile', 84, 118, 64) + '<g class="efq-float">' + U('lit_bottle', 150, 150, 13) + '</g>',
          '<path d="M118,200C128,176 150,168 170,150C184,138 190,120 200,112V200Z" fill="#B9D9F4" stroke="#000" stroke-width="3"/>') },
      { q: 'A recycler\'s rejects are dumped on open ground.', a: 'd', why: 'Material that sorting and reprocessing cannot use becomes an emission when it is dumped or burned instead of going to controlled disposal.',
        art: scene(100, U('sorter', 36, 50, 86) + U('lit_bag', 128, 134, 34) + U('lit_cup', 150, 126, 12) + '<g class="efq-toss">' + U('lit_bottle', 112, 112, 12) + '</g>') }
    ];
    var VERD = { c: ['Contained', 'con'], d: ['Emitted: debris', 'deb'], b: ['Emitted: open burned', 'burn'] };

    root.classList.add('ef', 'efq');
    var o = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' + USE.map(function (k) { return '<symbol id="' + uid + '-' + k + '" viewBox="0 0 ' + SP[k].w + ' ' + SP[k].h + '">' + SP[k].b + '</symbol>'; }).join('') + '</defs></svg>' +
      '<div class="efq-head"><div class="efq-ttl"><h2>Contained or emitted?</h2><p>Eight cases. Where does SPOT draw the line?</p></div><div class="efq-score" aria-live="polite"></div><button class="efq-re" type="button">Start again</button></div><div class="efq-grid">';
    CASES.forEach(function (c, i) {
      o += '<article class="efq-card" data-i="' + i + '"><div class="efq-art">' + c.art + '</div><p class="efq-q">' + c.q + '</p>' +
        '<div class="efq-btns"><button type="button" data-a="c">Contained</button><button type="button" data-a="e">Emitted</button></div>' +
        '<div class="efq-ans" hidden><div class="efq-v"><span class="ef-chip ' + VERD[c.a][1] + '">' + VERD[c.a][0] + '</span><b class="efq-mark"></b></div><p>' + c.why + '</p></div></article>';
    });
    o += '</div><p class="ef-credit">' + (opt.credit || 'Drawings by Dr Angeliki Savvantoglou, <a href="https://bearbonesscience.com/" target="_blank" rel="noopener">Bear Bones Science</a>, rearranged. Rules after Cottom, Cook &amp; Velis (2024), <i>Nature</i>. Numbers: SPOT, the latest data.') + '</p>';
    root.innerHTML = o;
    var score = root.querySelector('.efq-score'), done = 0, right = 0;
    function show() { score.textContent = done ? right + ' right of ' + done + (done === CASES.length ? '' : ' so far') : ''; }
    root.querySelector('.efq-grid').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-a]'); if (!b) return;
      var card = b.closest('.efq-card'); if (card.classList.contains('done')) return;
      var c = CASES[+card.getAttribute('data-i')], ok = (b.getAttribute('data-a') === 'c') === (c.a === 'c');
      card.classList.add('done', VERD[c.a][1], ok ? 'ok' : 'no'); b.classList.add('pick');
      [].forEach.call(card.querySelectorAll('.efq-btns button'), function (x) { x.disabled = true; });
      card.querySelector('.efq-mark').textContent = ok ? 'Yes' : 'Not quite';
      card.querySelector('.efq-ans').hidden = false; done++; if (ok) right++; show();
    });
    root.querySelector('.efq-re').addEventListener('click', function () {
      [].forEach.call(root.querySelectorAll('.efq-card'), function (card) {
        card.className = 'efq-card'; card.querySelector('.efq-ans').hidden = true;
        [].forEach.call(card.querySelectorAll('.efq-btns button'), function (x) { x.disabled = false; x.classList.remove('pick'); });
      });
      done = 0; right = 0; show();
    });
  }
  window.EFQ = { mount: mount };
})();
