/* /emissions: starts the three emission boundary figures once the drawings and the numbers are in.
   ui.js is the click-through figure, hundred.js "Of every 100 pieces", cases.js "Contained or emitted?".
   The place chosen in the first two is shared. */
(function () {
  'use strict';
  function start() {
    var a = document.getElementById('ef'), b = document.getElementById('ef100'), c = document.getElementById('efq');
    if (!a || !window.EF) return;
    var base = a.getAttribute('data-base') || '', year = a.getAttribute('data-year') || '';
    var by = function (what) { return window.SPOTFoot && window.SPOTFoot.artCredit ? window.SPOTFoot.artCredit(what) : what + ' by Dr Angeliki Savvantoglou, Bear Bones Science'; };
    var numbers = 'Numbers: SPOT ' + year + ' release means';
    var paper = 'Cottom, Cook &amp; Velis (2024), <a href="https://doi.org/10.1038/s41586-024-07758-6" target="_blank" rel="noopener">Nature 633, 101&ndash;108</a>';
    a.innerHTML = '<div class="ef-load">Loading the drawing…</div>';
    Promise.all([fetch(base + 'sprites.json').then(function (r) { return r.json(); }), fetch(base + 'places.json').then(function (r) { return r.json(); })]).then(function (d) {
      var hundred = null;
      window.EF.mount(a, { sprites: d[0], places: d[1], onPlace: function (id) { if (hundred) hundred.setPlace(id, true); },
        credit: by('Drawings') + ', from ' + paper + ', CC BY 4.0; rearranged and set in motion for SPOT. ' + numbers + '. Pieces are drawn far larger than life.' });
      if (b && window.EF100) hundred = window.EF100.mount(b, { sprites: d[0], places: d[1], onPlace: function (id) { a.__ef.setPlace(id, true); },
        credit: by('Item drawings') + '. ' + numbers + ', rounded to whole pieces.' });
      if (c && window.EFQ) window.EFQ.mount(c, { sprites: d[0], places: d[1], credit: by('Drawings') + ', rearranged. The rules follow ' + paper + '. ' + numbers + '.' });
    }).catch(function (e) { a.innerHTML = '<div class="ef-load">The drawing could not be loaded.</div>'; if (window.console) console.error(e); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
