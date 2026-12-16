/* SPOT globe core (shared). Used by the homepage globe preview (homepage-globe/) and the globe with layers page (globe-layers/).
   Needs three.js r128 loaded first. Exposes window.SPOTGlobe = {mount, FIRE, FIRE_KEYS, SMOKE_ST, ...}.
   Extracted 3 Dec 2026 from homepage-globe/index.html v8 (08:14 UTC: v7 smoke styles and two-finger control, v8 spread fires and intensity sliders): earth texture, coast and border ribbons, stars, glow,
   flame atlas, smoke styles, litter, quaternion drag / flick / Reset turning, two-finger turn, twist and pinch, render loop.
   Added for the layers page: wheel zoom option, wider zoom range, flyTo, land repaint (choropleth), marker layers with picking and hover,
   keyboard turning, sprite size easing when zoomed. Page-specific layout, copy and controls stay on each page.
   Added 3 Dec 2026 (evening) for municipal areas: tile overlays (addTiles, pickTiles, on.tile, and the tile hit as on.hover's 4th argument):
   Web Mercator squares draped on the globe, a level per square by its size on screen, coarse squares first while finer ones load.
   Changed 4 Dec 2026: drags keep north up (turnUp; no twist), a flick glides to a stop and the globe then holds still until
   Reset view; the wheel and zoom buttons ease (zoomSmooth); detailed outline squares send only their own patch of the texture.
   Later on 4 Dec 2026: lakes stay on top of tile layers (lakeCut paints them over municipal areas; a click there picks nothing),
   and rivers widen at deep zoom.
   5 Dec 2026: rivers stay hidden on the world and country views and fade in from 3x (riverA), as hairlines that thicken only
   close up; the first picture is painted once with its lakes and look (o.water and o.look given as loaded data), not three times;
   the glow and rim are skipped once the globe fills the view; the sea's shine fades out from 2x to 3x and the land is then lit
   more cheaply (Lambert); repaints of a detailed square draw only that part of the pictures and lakes.
   5 Dec 2026 (afternoon), for the Maps tab's ways on the globe (globe-explore.js): on.tap (the page takes taps first), countryAt and
   lonLatAt (what is under a point), toScreen, outline (highlight lines: hover, chosen place, places to compare), getView and
   setView (Back), radius, and tile layers that can sit under others (def.order) and darken what is under them (def.blend 'multiply',
   for the street base map).
   6 Dec 2026 (night), for saved clips (clip.js): film.begin/shoot/end draws chosen frames on demand (orientation, zoom, time)
   while the page's own loop waits, sharper if asked (film.begin({dpr})), and says when map squares are still loading.
   Editing rule: one thread edits this file at a time; message the other globe thread first and re-read the file just before writing. */
(function () {
'use strict';
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const rnd = (a, b) => a + Math.random() * (b - a);
// intensity sliders: 0 to 100 maps to x0.03 to x32 on a log scale (50 = x1). Every country is scaled alike, so they stay in proportion
const mult = v => Math.pow(10, ((v == null ? 50 : v) - 50) / 50 * 1.5);
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

/* ---------- litter sprites (Angeliki's pieces in litter-atlas.png, 4 x 2 cells of 128 px) ---------- */
const SPR_K = [1, 0.95, 0.95, 1, 0.8, 0.85, 0.5, 0.8];
const SPR_P = [0.2, 0.18, 0.12, 0.12, 0.1, 0.08, 0.12, 0.08];
const pickSpr = () => { let r = Math.random(); for (let i = 0; i < SPR_P.length; i++) { r -= SPR_P[i]; if (r <= 0) return i; } return 0; };

/* ---------- fire styles: crisp flat flames drawn in code, each a seamless loop (phase p from 0 to 1) ---------- */
function tongue(g, x, base, w, h, sway) {
  g.beginPath(); g.moveTo(x - w / 2, base);
  g.bezierCurveTo(x - w / 2, base - h * 0.42, x + sway - w * 0.16, base - h * 0.7, x + sway, base - h);
  g.bezierCurveTo(x + sway + w * 0.16, base - h * 0.7, x + w / 2, base - h * 0.42, x + w / 2, base);
  g.quadraticCurveTo(x, base + w * 0.24, x - w / 2, base); g.fill();
}
const FLAME_LAYERS = [['#E4572E', 1, 1, 1], ['#F8941C', 0.72, 0.76, 0.8], ['#F3CE2F', 0.42, 0.48, 0.6]];
function drawFlames(g, base, parts) { FLAME_LAYERS.forEach(([col, kw, kh, ks]) => { g.fillStyle = col; parts.forEach(([x, w, h, sw]) => tongue(g, x, base, w * kw, h * kh, sw * ks)); }); }
function spike(g, x, base, w, h, lean) {
  g.beginPath(); g.moveTo(x - w / 2, base);
  g.bezierCurveTo(x - w * 0.5, base - h * 0.46, x + lean * 0.45 - w * 0.1, base - h * 0.64, x + lean, base - h);
  g.bezierCurveTo(x + lean * 0.4 + w * 0.06, base - h * 0.6, x + w * 0.5, base - h * 0.42, x + w / 2, base);
  g.closePath(); g.fill();
}
// the classic flame icon: round bottom, pointed tip, and (optionally) a small lick on the left
function iconPath(g, x, base, w, h, sway, lick) {
  const r = w / 2, cy = base - r;
  g.beginPath(); g.moveTo(x + sway, base - h);
  g.bezierCurveTo(x + sway + r * 0.3, base - h * 0.78, x + r, base - h * 0.56, x + r, cy);
  g.arc(x, cy, r, 0, Math.PI, false);
  if (lick) {
    const lx = x - r * 0.74 + sway * 0.25, ly = base - h * (0.64 + lick);
    g.bezierCurveTo(x - r, cy - r * 0.62, x - r * 0.92, ly + h * 0.12, lx, ly);
    g.bezierCurveTo(x - r * 0.56, ly + h * 0.1, x - r * 0.38, base - h * 0.48, x - r * 0.22, base - h * 0.5);
    g.bezierCurveTo(x - r * 0.08, base - h * 0.64, x + sway - r * 0.24, base - h * 0.84, x + sway, base - h);
  } else g.bezierCurveTo(x - r, base - h * 0.56, x + sway - r * 0.3, base - h * 0.78, x + sway, base - h);
  g.closePath();
}
const FIRE = {
  tongues: {name: 'Tongues', rate: 1.3, w: 0.62, draw(g, x, base, w, h, p, s) {
    const f = (k, a) => Math.sin(TAU * (k * p + s) + a);
    drawFlames(g, base, [[x - w * 0.27, w * 0.46, h * (0.58 + 0.07 * f(2, 1.3)), w * 0.07 * f(1, 2.1)], [x + w * 0.29, w * 0.5, h * (0.68 + 0.08 * f(2, 0.7)), w * 0.08 * f(1, 0.4)], [x, w * 0.72, h * (0.9 + 0.1 * f(1, 0)), w * 0.1 * f(1, 1.7)]]);
  }},
  cartoon: {name: 'Cartoon', rate: 1.1, w: 0.62, draw(g, x, base, w, h, p, s) {
    const f = (k, a) => Math.sin(TAU * (k * p + s) + a);
    [['#E4572E', 1, 1], ['#F8941C', 0.7, 0.72], ['#F3CE2F', 0.4, 0.44]].forEach(([col, k, kh], li) => {
      g.fillStyle = col;
      const bw = w * k, ry = Math.min(bw * 0.34, h * 0.2 * k + 2), by = base - ry;
      g.beginPath(); g.ellipse(x, by, bw / 2, ry, 0, 0, TAU); g.fill();
      if (li < 2) {
        tongue(g, x - bw * 0.24, by, bw * 0.5, h * kh * (0.6 + 0.07 * f(2, 1)) - ry, bw * (-0.16 + 0.07 * f(1, 2)));
        tongue(g, x + bw * 0.25, by, bw * 0.52, h * kh * (0.7 + 0.07 * f(2, 3)) - ry, bw * (0.15 + 0.07 * f(1, 4)));
      }
      tongue(g, x, by, bw * 0.68, h * kh * (0.9 + 0.08 * f(1, 0)) - ry, bw * 0.1 * f(1, 5));
    });
    g.fillStyle = '#F8941C';
    for (let j = 0; j < 2; j++) {
      const u = (p * 2 + j * 0.5 + s) % 1, sz = w * 0.13 * Math.pow(1 - u, 0.8) * Math.min(1, u * 8);
      if (sz < 0.5) continue;
      const fx = x + (j ? 0.18 : -0.14) * w + Math.sin(u * TAU + j) * w * 0.05, fy = base - h * (0.66 + 0.3 * u);
      tongue(g, fx, fy, sz, sz * 1.7, sz * 0.2);
    }
  }},
  blaze: {name: 'Blaze', rate: 1.6, w: 0.74, draw(g, x, base, w, h, p, s) {
    const SP = [[-0.36, 0.3, 0.5, -1], [-0.19, 0.34, 0.8, -0.5], [0, 0.38, 1, 0.15], [0.2, 0.34, 0.7, 0.6], [0.38, 0.28, 0.46, 1]];
    [['#D63A2B', 1, 1], ['#F8941C', 0.72, 0.74], ['#F3CE2F', 0.42, 0.46]].forEach(([col, k, kh]) => {
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, base - h * 0.08 * k, w * 0.5 * k, h * 0.1 * k + 1, 0, 0, TAU); g.fill();
      SP.forEach(([ox, sw, sh, ln], i) => {
        const wob = Math.sin(TAU * (2 * p + s) + i * 1.9), hh = h * kh * sh * (0.84 + 0.16 * wob);
        spike(g, x + ox * w * k, base - h * 0.04, w * k * sw, hh, w * k * (0.14 * ln + 0.08 * Math.sin(TAU * (p + s) + i * 2.3)));
      });
    });
    g.fillStyle = '#F3CE2F';
    for (let j = 0; j < 3; j++) {
      const u = (p * 2 + j / 3 + s) % 1, d = w * 0.045 * (1 - u);
      if (d < 0.4) continue;
      const sx = x + (j - 1) * w * 0.22 + Math.sin(u * 5 + j) * w * 0.06, sy = base - h * (0.55 + 0.42 * u);
      g.beginPath(); g.moveTo(sx, sy - d * 1.6); g.lineTo(sx + d, sy); g.lineTo(sx, sy + d * 1.6); g.lineTo(sx - d, sy); g.closePath(); g.fill();
    }
  }},
  line: {name: 'Line', rate: 0.8, w: 0.5, draw(g, x, base, w, h, p, s, bg) {
    const q = Math.sin(TAU * (p + s)), q2 = Math.sin(TAU * (2 * p + s) + 1), lw = Math.max(1.5, w * 0.11);
    g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = lw;
    const ow = w - lw, oh = h * (0.95 + 0.05 * q2) - lw;
    iconPath(g, x, base - lw / 2, ow, oh, ow * 0.1 * q, 0.02 + 0.03 * q2);
    if (bg) { g.fillStyle = bg; g.fill(); }
    g.strokeStyle = '#F8941C'; g.stroke();
    iconPath(g, x + ow * 0.02 * q, base - lw * 1.6, ow * 0.44, oh * 0.46, ow * 0.06 * Math.sin(TAU * (p + s) + 0.8), 0);
    g.strokeStyle = '#F3CE2F'; g.stroke();
  }},
  glossy: {name: 'Glossy', rate: 0.9, w: 0.58, draw(g, x, base, w, h, p, s) {
    const q = Math.sin(TAU * (p + s)), q2 = Math.sin(TAU * (2 * p + s) + 0.6);
    const ww = w * (1 - 0.04 * q2), hh = h * (0.93 + 0.07 * q2), sw = ww * 0.1 * q;
    let gr = g.createLinearGradient(0, base - hh, 0, base); gr.addColorStop(0, '#D93A2A'); gr.addColorStop(0.5, '#EE5F28'); gr.addColorStop(1, '#F8941C');
    iconPath(g, x, base, ww, hh, sw, 0.04 + 0.02 * q); g.fillStyle = gr; g.fill();
    gr = g.createLinearGradient(0, base - hh * 0.55, 0, base); gr.addColorStop(0, '#F8B21C'); gr.addColorStop(1, '#FFE9A0');
    iconPath(g, x + sw * 0.3, base - ww * 0.06, ww * 0.5, hh * 0.52, sw * 0.6, 0); g.fillStyle = gr; g.fill();
    g.fillStyle = 'rgba(255,255,255,.38)'; g.beginPath(); g.ellipse(x + ww * 0.24 + sw * 0.4, base - hh * 0.5, ww * 0.06, hh * 0.12, -0.35, 0, TAU); g.fill();
  }}
};
const FIRE_KEYS = Object.keys(FIRE);

/* ---------- smoke styles: how much, how big, how dark, how it moves. Colours are grey levels from start (c0) to settled (c1) ---------- */
const SMOKE_ST = {
  grey:   {name: 'Grey', rate: 1, fup: 1, fside: 1, size: 1, grow: 2.6, life: [3.2, 4.8], alpha: 0.3, c0: 0.4, c1: [0.5, 0.66], damp: 0.25, shape: 0, edge: 0.84},
  thickdark: {name: 'Thick dark', rate: 2.2, fup: 0.95, fside: 1, size: 1.6, grow: 3.4, life: [4, 6], alpha: 0.62, c0: 0.08, c1: [0.16, 0.26], damp: 0.3, shape: 0, edge: 0.84},
  dark:   {name: 'Dark', rate: 1.6, fup: 1.1, fside: 1.1, size: 1.3, grow: 3.2, life: [4, 6], alpha: 0.62, c0: 0.08, c1: [0.16, 0.26], damp: 0.25, shape: 0, edge: 0.84},
  thick:  {name: 'Thick', rate: 2.2, fup: 0.85, fside: 0.9, size: 1.6, grow: 3.4, life: [4, 6], alpha: 0.45, c0: 0.36, c1: [0.48, 0.6], damp: 0.3, shape: 0, edge: 0.84},
  light:  {name: 'Light', rate: 0.7, fup: 1.25, fside: 0.6, size: 0.6, grow: 1.8, life: [2.4, 3.6], alpha: 0.24, c0: 0.78, c1: [0.86, 0.96], damp: 0.2, shape: 0, edge: 0.84},
  clouds: {name: 'Clouds', rate: 0.55, fup: 0.9, fside: 0.8, size: 1.25, grow: 1.2, life: [3, 4.4], alpha: 0.92, c0: 0.6, c1: [0.8, 0.88], damp: 0.25, shape: 1, edge: 0.9},
  haze:   {name: 'Haze', rate: 1.1, fup: 0.3, fside: 1.8, size: 2, grow: 3, life: [5, 7.5], alpha: 0.16, c0: 0.5, c1: [0.58, 0.68], damp: 0.1, shape: 0, edge: 0},
  column: {name: 'Column', rate: 2.4, fup: 1.7, fside: 0.2, size: 0.7, grow: 1.4, life: [3, 4], alpha: 0.42, c0: 0.28, c1: [0.42, 0.52], damp: 0.05, shape: 0, edge: 0.84},
  none:   {name: 'None', rate: 0, fup: 1, fside: 1, size: 1, grow: 1, life: [1, 1], alpha: 0, c0: 0.5, c1: [0.5, 0.5], damp: 0.25, shape: 0, edge: 0.84}
};

/* ---------- earth texture: sea gradient, land green varied per country (or a fill(id) colour), plus a specular mask ---------- */
const landGreen = id => {
  let s = 7; for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) % 9973;
  const r1 = (s % 97) / 97, r2 = (s % 89) / 89, r3 = (s % 83) / 83;
  return id === 'GRL' ? '#dbe6ec' : `hsl(${(96 + r1 * 14).toFixed(0)},${(38 + r2 * 10).toFixed(0)}%,${(34 + r3 * 7).toFixed(0)}%)`;
};
const ringsOf = gm => gm.type === 'Polygon' ? [gm.coordinates] : gm.coordinates;
// the painted sea: open water at the equator, mid by the tropics, pole at the poles, a shore line along the coasts and the lakes'
// colour; mount's o.sea replaces it (the Globe page takes the Maps tab's sea, Ed 6 Dec 2026), else this deep blue
const SEA_PAINT = {open: '#1b66b8', mid: '#1556a1', pole: '#0c3262', shore: 'rgba(70,156,224,.4)', lake: '#1f6cbd'};
// water (decodeWater) adds the lakes, in the sea's colour and as shiny as the sea
// look (optional): {image (satellite or night picture, equirectangular), overlay (0-1: shading fills over the image), relief (grey
// hillshade, 128 = flat, laid over the land with soft-light), reliefK, sea (grey sea-floor map, 128 = neutral), seaK,
// seaPaint (mount's o.sea, see SEA_PAINT)}
// detail (optional): squares of detailed land (see the outline below), each {box: [w, s, e, n], parts: [[id, polygon rings], ...]},
// painted over the coarse land inside their square; partial: paint only those squares onto the existing canvases
function paintEarth(geo, w, fill, into, water, look, detail, partial) {
  look = look || {};
  const h = w / 2, map = into && into.map || document.createElement('canvas'), spec = into && into.spec || document.createElement('canvas');
  if (!partial) { map.width = spec.width = w; map.height = spec.height = h; }
  const P = {g: map.getContext('2d'), sg: spec.getContext('2d'), w, h, fill, look, water, img: look.image || null};
  if (!partial) paintLand(P, geo.features.map(f => [f.properties.id, ringsOf(f.geometry)]), null);
  if (detail) detail.forEach(d => paintLand(P, d.parts.map(([id, rings]) => [id, [rings]]), d.box));
  return {map, spec};
}
// one pass of paintEarth: sea, coastal shallows, land, relief and lakes, for feats [[id, polygons[rings[]]], ...], within box if given
function paintLand(P, feats, box) {
  const {g, sg, w, h, fill, look, water, img} = P, seaP = look.seaPaint || SEA_PAINT;
  const X = lon => (lon + 180) / 360 * w, Y = lat => (90 - lat) / 180 * h;
  // a whole-earth picture laid over the canvas; within a box only that part of it is drawn (far less work when a square repaints)
  let blit = im => g.drawImage(im, 0, 0, w, h);
  if (box) {
    const x0 = Math.floor(X(box[0])), y0 = Math.floor(Y(box[3])), x1 = Math.ceil(X(box[2])), y1 = Math.ceil(Y(box[1]));
    for (const c of [g, sg]) { c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip(); }
    blit = im => { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, kx = iw / w, ky = ih / h; g.drawImage(im, x0 * kx, y0 * ky, (x1 - x0) * kx, (y1 - y0) * ky, x0, y0, x1 - x0, y1 - y0); };
  }
  if (img) blit(img);
  else {
    const sea = g.createLinearGradient(0, 0, 0, h);
    [[0, seaP.pole], [0.28, seaP.mid], [0.5, seaP.open], [0.72, seaP.mid], [1, seaP.pole]].forEach(([o, c]) => sea.addColorStop(o, c));
    g.fillStyle = sea; g.fillRect(0, 0, w, h);
    if (look.sea) { g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = look.seaK != null ? look.seaK : 0.9; blit(look.sea); g.restore(); }
  }
  sg.fillStyle = '#fff'; sg.fillRect(0, 0, w, h);
  const all = new Path2D(), per = [];
  for (const [id, polys] of feats) {
    const p = new Path2D();
    for (const poly of polys) for (const ring of poly) { ring.forEach(([lo, la], i) => i ? p.lineTo(X(lo), Y(la)) : p.moveTo(X(lo), Y(la))); p.closePath(); }
    all.addPath(p); per.push([id, p]);
  }
  if (!img) { g.save(); g.lineJoin = 'round'; g.strokeStyle = seaP.shore; g.lineWidth = w / 420; g.stroke(all); g.restore(); }
  for (const [id, p] of per) {
    if (img) { const c = fill && id && fill(id); if (c) { g.globalAlpha = look.overlay != null ? look.overlay : 0.72; g.fillStyle = c; g.fill(p, 'evenodd'); g.globalAlpha = 1; } }
    else { g.fillStyle = (fill && id && fill(id)) || landGreen(id || '_'); g.fill(p, 'evenodd'); }
    sg.fillStyle = '#000'; sg.fill(p, 'evenodd');
  }
  if (look.relief && !img) { g.save(); g.clip(all, 'evenodd'); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = look.reliefK != null ? look.reliefK : 0.85; blit(look.relief); g.restore(); }
  if (water && water.lakes.length && !img) {
    const lp = new Path2D();
    for (const lake of water.lakes) if (!box || (lake.box[0] < box[2] && lake.box[2] > box[0] && lake.box[1] < box[3] && lake.box[3] > box[1])) for (const rings of lake.polys) for (const ring of rings) { ring.forEach(([lo, la], i) => i ? lp.lineTo(X(lo), Y(la)) : lp.moveTo(X(lo), Y(la))); lp.closePath(); }
    g.fillStyle = seaP.lake; g.fill(lp, 'evenodd'); sg.fillStyle = '#fff'; sg.fill(lp, 'evenodd');
  }
  if (box) { g.restore(); sg.restore(); }
}

/* ---------- lakes and rivers: Natural Earth (public domain), the SPOT site's web/assets/map_water.json (tools/prepare_water.py) ----------
   Each lake and river keeps Natural Earth's suggested zoom (min). The globe shows only the largest (min 2) at zoom 1, those
   up to 2.1 from zoom 1.3, up to 3 from zoom 1.8 and up to 4.7 from zoom 2.8 (WATER_TIERS), so smaller ones join as you
   zoom in. Rivers wait for closer views (riverA, WATER_TIERS river) and thicken as you zoom in (riverK). Coordinates arrive as
   whole-number steps: x0, y0, then the change to each next point, in 1/scale degrees. */
// river: the zoom from which that tier's rivers show. Rivers are left off the world and country views (riverA): they fade in
// from 3x and the smaller ones join later
const WATER_TIERS = [{min: 2, zoom: 0, river: 3}, {min: 2.1, zoom: 1.3, river: 3.4}, {min: 3, zoom: 1.8, river: 3.9}, {min: 4.7, zoom: 2.8, river: 4.6}];
// river width (x the rank widths below, in px) by globe zoom: hairlines (about half a pixel) as they fade in at 3x, full width by
// 6x and up to 1.6 times that by 10x, so they still read over municipal areas close up
const riverK = z => 0.55 + 0.45 * Math.max(0, Math.min(1, (z - 3) / 3)) + 0.6 * Math.max(0, Math.min(1, (z - 6) / 4));
// how much rivers show: none below 3x (world and country views), fading in to full by 4.5x
const riverA = z => { const u = Math.max(0, Math.min(1, (z - 3) / 1.5)); return u * u * (3 - 2 * u); };
function decodeWater(p) {
  const sc = p.scale, top = WATER_TIERS[WATER_TIERS.length - 1].min;
  const line = flat => { const out = []; let x = 0, y = 0; for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; out.push([x / sc, y / sc]); } return out; };
  const boxOf = polys => { let w = 180, e = -180, s = 90, n = -90; for (const rings of polys) for (const [lo, la] of rings[0]) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < s) s = la; if (la > n) n = la; } return [w, s, e, n]; };
  return {lakes: p.lakes.filter(r => r[0] <= top).map(([min, name, parts]) => { const polys = parts.map(rings => rings.map(line)); return {min, name, polys, box: boxOf(polys)}; }),
    rivers: p.rivers.filter(r => r[0] <= top).map(([min, rank, name, parts]) => ({min, rank, name, lines: parts.map(line)}))};
}

// a coarse map of which country owns each 0.25 degree cell (0 = sea), used to place litter all over each country and along its own coast
function idGrid(geo) {
  const MW = 1440, MH = 720, cv = document.createElement('canvas'); cv.width = MW; cv.height = MH;
  const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, MW, MH);
  const X = lon => (lon + 180) / 360 * MW, Y = lat => (90 - lat) / 180 * MH, idx = new Map();
  geo.features.forEach((f, i) => {
    idx.set(f.properties.id, i + 1);
    const p = new Path2D();
    for (const poly of ringsOf(f.geometry)) for (const ring of poly) { ring.forEach(([lo, la], j) => j ? p.lineTo(X(lo), Y(la)) : p.moveTo(X(lo), Y(la))); p.closePath(); }
    g.fillStyle = `rgb(${(i + 1) & 255},${(i + 1) >> 8},0)`; g.fill(p, 'evenodd');
  });
  const d = g.getImageData(0, 0, MW, MH).data;
  const at = (lon, lat) => { let x = Math.floor((lon + 180) / 360 * MW) % MW; if (x < 0) x += MW; const y = Math.max(0, Math.min(MH - 1, Math.floor((90 - lat) / 180 * MH))), k = (y * MW + x) * 4; return d[k] + d[k + 1] * 256; };
  return {at, idx, d, MW, MH};
}

/* ---------- mount ----------
   o.canvas, o.stage (sized box the canvas fills), o.observe (element watched for being on screen; default stage), o.labels (box for label spans)
   o.geo (countries.json), o.rows (national.json), o.settings (live object: fire, fstyle, smoke, litter, amount)
   o.place(W, H) -> {r, cx, cy, labMin, labMax}: globe radius in px at zoom 1 and its centre; labels are hidden left of labMin / right of labMax
   o.zoom {min, max, wheel: 'pinch' (ctrl+wheel and trackpad pinch only, so the page still scrolls) | 'always'}
   o.spriteZoom: 0 keeps flames, smoke and litter at true scale when zoomed; 0.5 lets them grow only by the square root of the zoom
   o.topLabels (number of biggest emitters labelled), o.atlas (litter atlas url), o.reduce, o.keys (arrow keys turn, +/- zoom)
   o.settings also takes fireI and litI (0-100, 50 = x1): the fire and litter intensity sliders, see mult()
   o.fireMin (40,000 t: at least one fire), o.fireUnit (75,000 t: one fire per this many tonnes burned), o.debMin (30,000 t)
   o.water: lakes and rivers, as water.json's url or its parsed contents (left out: none); settings.water false hides them, then refresh('water')
   o.outline: folder of the detailed coasts and borders (web/assets/globe/outline/), loaded square by square once zoomed in (left out: coarse only)
   o.sea {open, mid, pole, shore, lake}: the painted sea's colours (see SEA_PAINT; left out: the deep blue)
   o.stars {gain, twinkle, size, more}: brighter stars (gain 1 as before), how much they twinkle and now and then glint (twinkle 0 as
         before, 1 for the Globe page), how big (1 as before) and how many more (1 as before)
   o.on {fail(msg), ready(), facing(row), select(row|null), free(bool), zoom(z), marker(hit|null, ev), hover(hit|null, x, y, tileHit|null), frame(t),
         tap(ev) -> false to let the core handle a tap (tiles, then the nearest country); anything else and the page has handled it,
         tile({layer, hit, lon, lat}, ev) -> false to let the tap through to the country (a tap on a tile layer: see addTiles),
         escape(x, y, dx, dy, size, sprite, rot, vr) -> true if the page takes a litter piece flying off the globe (client px; litter above about x4)} */
function mount(o) {
  const T = window.THREE, on = o.on || {}, S = o.settings || {}, cv = o.canvas, stage = o.stage, box = o.labels;
  const fail = text => { if (on.fail) on.fail(text); return null; };
  if (!T) return fail('The globe needs the three.js library, which did not load.');
  const reduce = o.reduce != null ? o.reduce : matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const ZMIN = (o.zoom && o.zoom.min) || 0.6, ZMAX = (o.zoom && o.zoom.max) || 2.2, WHEEL = (o.zoom && o.zoom.wheel) || 'pinch', SPRZ = o.spriteZoom || 0;
  // one small fire for every FIRE_UNIT tonnes open burned (at least one from FIRE_MIN), spread over the country's land
  const FIRE_MIN = o.fireMin || 40000, FIRE_UNIT = o.fireUnit || 75000, DEB_MIN = o.debMin || 30000;
  const FI = () => mult(S.fireI), LI = () => mult(S.litI);
  const SM = () => SMOKE_ST[S.smoke] || SMOKE_ST.grey;
  const amt = () => S.amount === 'calm' ? 0.45 : 1;
  let renderer;
  try { renderer = new T.WebGLRenderer({canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance'}); }
  catch (e) { return fail('The globe needs WebGL, which is turned off in this browser.'); }
  renderer.setClearColor(0x000000, 0);
  let dpr = Math.min(2, devicePixelRatio || 1);
  const FOV = 30, TANH = Math.tan(FOV * Math.PI / 360), DMIN = 1.02;
  let tanC = TANH; // the lens: from about 22x the camera stops getting closer (DMIN) and narrows its view instead, so deep zoom never clips
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(FOV, 1, 0.02, 200);
  const tilt = new T.Group(), spin = new T.Group(); tilt.add(spin); scene.add(tilt);
  const amb = new T.AmbientLight(0xffffff, 0.5); scene.add(amb);
  const sun = new T.DirectionalLight(0xffffff, 0.62); sun.position.set(-2.4, 1.7, 3); scene.add(sun);
  // o.look / setLook(look): see paintEarth, plus {ambient, sun, shine, ink: [r, g, b, a] coast and border lines, glow: [r, g, b]}
  let look = o.look || null;
  // flames, smoke and litter stop growing on screen beyond o.spriteMax (deep zoom)
  const SPRMAX = o.spriteMax || Infinity;
  const caps = renderer.capabilities, TEXW = caps.maxTextureSize >= 4096 && Math.max(innerWidth, innerHeight) >= 700 ? 4096 : 2048;
  // lakes given as data (o.water) and the look (o.look) go into the first picture, so it is painted and sent to the graphics card
  // once (each full repaint of the 4096 px picture and its upload stalled the globe for a moment as it started)
  let curFill = o.fill, water = o.water && typeof o.water === 'object' && o.water.lakes && o.water.rivers ? decodeWater(o.water) : null;
  const seaLook = () => o.sea ? Object.assign({}, look || {}, {seaPaint: Object.assign({}, SEA_PAINT, o.sea)}) : look;
  const paint = paintEarth(o.geo, TEXW, o.fill, null, water, seaLook());
  const mapTex = new T.CanvasTexture(paint.map), specTex = new T.CanvasTexture(paint.spec);
  mapTex.anisotropy = Math.min(8, caps.getMaxAnisotropy());
  const phongMat = new T.MeshPhongMaterial({map: mapTex, specularMap: specTex, specular: new T.Color(0x41607e), shininess: 22});
  const earth = new T.Mesh(new T.SphereGeometry(1, 256, 128), phongMat);
  spin.add(earth);
  // the sea's shine is a highlight on the whole globe; zoomed in it is barely seen, so it fades out from 2x to 3x and the land
  // is then lit per vertex (Lambert), which costs far less on every pixel of a screen-filling globe
  const lambMat = new T.MeshLambertMaterial({map: mapTex});
  let specBase = 0x41607e;
  function earthShine() {
    const k = 1 - Math.max(0, Math.min(1, (zoom - 2) / 1));
    phongMat.specular.setHex(specBase).multiplyScalar(k);
    const m = k > 0 && specBase ? phongMat : lambMat;
    if (earth.material !== m) { earth.material = m; need = Math.max(need, 2); }
  }
  const VS = 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
  const glowC = {value: new T.Vector3(0.32, 0.6, 1.0)}, rimC = {value: new T.Vector3(0.5, 0.75, 1.0)};
  const glow = new T.Mesh(new T.SphereGeometry(1.16, 64, 48), new T.ShaderMaterial({uniforms: {uC: glowC}, side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: VS,
    fragmentShader: 'uniform vec3 uC; varying vec3 vN; varying vec3 vV; void main(){ float k = clamp(-dot(vN, vV), 0.0, 1.0); gl_FragColor = vec4(uC, pow(k, 2.4) * 1.6); }'}));
  const rim = new T.Mesh(new T.SphereGeometry(1.004, 64, 48), new T.ShaderMaterial({uniforms: {uC: rimC}, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: VS,
    fragmentShader: 'uniform vec3 uC; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - clamp(dot(vN, vV), 0.0, 1.0); gl_FragColor = vec4(uC, pow(f, 5.0) * 0.75); }'}));
  glow.renderOrder = 1; rim.renderOrder = 2; scene.add(glow); tilt.add(rim);
  // stars (o.stars: brighter, twinkling and glinting now and then on the Globe page, Ed 6 Dec 2026)
  const SO = o.stars || {}, sGain = SO.gain || 1, sTw = SO.twinkle || 0, sSize = SO.size || 1;
  const NS = Math.round((coarse ? 900 : 1600) * (SO.more || 1)), sP = new Float32Array(NS * 3), sS = new Float32Array(NS), sPh = new Float32Array(NS);
  for (let i = 0; i < NS; i++) { let x, y, z, d; do { x = rnd(-1, 1); y = rnd(-1, 1); z = rnd(-1, 1); d = Math.hypot(x, y, z); } while (d > 1 || d < 0.1); sP.set([x / d * 60, y / d * 60, z / d * 60], i * 3); sS[i] = (0.7 + Math.random() ** 4 * 2.4) * sSize; sPh[i] = Math.random() * 6.283; }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sP, 3)); sg.setAttribute('aSize', new T.BufferAttribute(sS, 1)); sg.setAttribute('aPh', new T.BufferAttribute(sPh, 1));
  // twinkle 0 is the old star exactly; towards 1 each star breathes deeper and a few at a time glint (a short, bigger flash)
  const starMat = new T.ShaderMaterial({uniforms: {uT: {value: 0}, uDpr: {value: dpr}, uGain: {value: sGain}, uTw: {value: sTw}}, transparent: true, depthWrite: false,
    vertexShader: 'attribute float aSize; attribute float aPh; uniform float uT; uniform float uDpr; uniform float uGain; uniform float uTw; varying float vB; varying float vSoft; void main(){ float s = sin(uT * (0.5 + fract(aPh) * 1.6) + aPh); float g = pow(max(0.0, sin(uT * (0.23 + fract(aPh * 7.31) * 0.5) + aPh * 3.7)), 40.0) * uTw; vB = uGain * (0.6 - 0.15 * uTw + (0.4 + 0.15 * uTw) * s) + g * 1.4; vSoft = uTw; gl_PointSize = aSize * uDpr * (1.0 + g * 0.9); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vB; varying float vSoft; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float a = 1.0 - d; a = mix(a, a * a * (3.0 - 2.0 * a), vSoft); gl_FragColor = vec4(0.86, 0.91, 1.0, a * vB); }'});
  const stars = new T.Points(sg, starMat); stars.renderOrder = -1; stars.frustumCulled = false; scene.add(stars);

  // countries: fires where plastic is open burned, litter where debris is emitted
  const Y = new T.Vector3(0, 1, 0), rows = o.rows;
  const ll = (lon, lat) => { const ph = (lon + 180) * Math.PI / 180, th = (90 - lat) * Math.PI / 180; return new T.Vector3(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)); };
  const cols = rows.filter(r => r.em >= 5000 && r.lon != null).map(r => {
    const n = ll(r.lon, r.lat), e = new T.Vector3().crossVectors(Y, n).normalize(), nn = new T.Vector3().crossVectors(n, e);
    const bMt = r.burn / 1e6, dMt = r.deb / 1e6;
    const c = {r, n, e, nn, em: r.em, h: reduce ? 1 : 0, t: 0, ez: reduce ? 1 : -1, f: 0,
      nF: Math.max(1, Math.round(r.burn / FIRE_UNIT)), lR: 11 * dMt ** 0.75, reach: 1 + 1.6 * Math.min(1, Math.sqrt(dMt) / 1.5), sa: Math.random(), la: Math.random(),
      fz: 0.021 + 0.007 * Math.min(1, Math.sqrt(bMt) / 2.3), ss: 0.011 + 0.011 * Math.min(1, Math.sqrt(bMt) / 2.3), sites: []};
    c.sR = 0.9 * c.nF;
    for (let i = 0; i < c.nF; i++) { const a = rnd(0, 6.283), d = 0.013 * rnd(0.4, 3); const v = n.clone().addScaledVector(e, Math.cos(a) * d).addScaledVector(nn, Math.sin(a) * d).normalize(); c.sites.push({n: v, e: new T.Vector3().crossVectors(Y, v).normalize()}); }
    return c;
  });
  const byId = new Map(cols.map(c => [c.r.id, c]));
  const v3 = new T.Vector3(), v4 = new T.Vector3();
  // every 0.25 degree cell of each country's land, and the cells on its coast with the direction out to sea
  const GW = 1440, GH = 720, MG = idGrid(o.geo), NEAR4 = [[0.26, 0], [-0.26, 0], [0, 0.26], [0, -0.26]];
  {
    const M = MG, want = new Map(), d = M.d, v = k => d[k * 4] + d[k * 4 + 1] * 256, N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    cols.forEach(c => { c.land = []; c.coast = []; const own = M.idx.get(c.r.id); if ((c.r.deb >= DEB_MIN || c.r.burn >= FIRE_MIN) && own) want.set(own, c); });
    for (let y = 2; y < GH - 2; y++) for (let x = 0; x < GW; x++) {
      const k = y * GW + x, id = v(k), c = want.get(id); if (!c) continue;
      c.land.push(k);
      let ex = 0, ny = 0, sea = false;
      for (const [dx, dy] of N4) {
        const a1 = v((y + dy) * GW + (x + dx + GW) % GW), a2 = v((y + 2 * dy) * GW + (x + 2 * dx + GW) % GW);
        if (a1 === 0 || (a1 !== id && a2 === 0)) { ex += dx; ny -= dy; sea = true; }
      }
      if (sea) c.coast.push(k, ex || ny ? Math.atan2(ny, ex) : NaN);
    }
  }
  const cellPt = k => [((k % GW) + Math.random()) / GW * 360 - 180, 90 - (((k / GW) | 0) + Math.random()) / GH * 180];
  function landPt(c) { let q; for (let t = 0; t < 6; t++) { q = cellPt(c.land[(Math.random() * c.land.length) | 0]); if (Math.random() < Math.cos(q[1] * D2R)) break; } return q; }
  // fires too: many small ones scattered over the country's land rather than bunched at one point
  // (best of 4 random spots by distance from the fires already placed: spread out, but not a regular grid)
  cols.forEach(c => {
    if (c.r.burn < FIRE_MIN || !c.land.length) return;
    c.sites = [];
    for (let i = 0; i < c.nF; i++) {
      let best = null;
      for (let t = 0; t < 4; t++) { const [lo, la] = landPt(c), v = ll(lo, la), sep = c.sites.length ? Math.min(...c.sites.map(q => q.n.distanceTo(v))) : 1; if (!best || sep > best.sep) best = {v, sep}; }
      c.sites.push({n: best.v, e: new T.Vector3().crossVectors(Y, best.v).normalize()});
    }
  });
  // crisp coasts and borders: thin ribbons lying on the sphere (not painted into the texture), so they stay sharp at any size
  const inkU = {value: new T.Vector4(0.94, 0.98, 0.9, 0.46)};
  let inkA = 0.46, inkK = 1; // the look's strength for the lines, and how much of it shows (api.inkFade)
  const olMat = new T.ShaderMaterial({uniforms: {uHW: {value: 0.0015}, uInk: inkU}, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec3 aSide; uniform float uHW; varying float vF; void main(){ vec4 mv = modelViewMatrix * vec4(position + aSide * uHW, 1.0); vF = dot(normalize(normalMatrix * position), normalize(-mv.xyz)); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec4 uInk; varying float vF; void main(){ gl_FragColor = vec4(uInk.rgb, uInk.a * smoothstep(0.0, 0.22, vF)); }'});
  // The lines are cut into the 30 degree squares of the detailed outline (o.outline, below), so each square can swap to its own
  // detail. Lines lie just above the sphere (RR), as close as the depth test allows, so they do not drift off the land when seen
  // at an angle.
  const RR = 1.0003, OCELL = 30, OUT = new Map();
  const cellKey = (lo, la) => Math.max(0, Math.min(360 / OCELL - 1, Math.floor((lo + 180) / OCELL))) + '_' + Math.max(0, Math.min(180 / OCELL - 1, Math.floor((la + 90) / OCELL)));
  const outSq = k => {
    let q = OUT.get(k);
    if (!q) { const [c, r] = k.split('_').map(Number); q = {key: k, coarse: null, detail: null, state: 'idle', box: [-180 + c * OCELL, -90 + r * OCELL, -180 + (c + 1) * OCELL, -90 + (r + 1) * OCELL], parts: null}; OUT.set(k, q); }
    return q;
  };
  {
    const lists = new Map(), push = (k, run) => { if (run.length < 2) return; if (!lists.has(k)) lists.set(k, []); lists.get(k).push({pts: run, w: 1}); };
    for (const f of o.geo.features) for (const poly of ringsOf(f.geometry)) for (const ring of poly) {
      let run = [], key = null;
      ring.forEach(([lo, la], i) => {
        const k = cellKey(lo, la);
        if (i) {
          const [lo0, la0] = ring[i - 1];
          if ((Math.abs(lo) > 179.9 && Math.abs(lo0) > 179.9) || (la < -89.9 && la0 < -89.9) || Math.abs(lo - lo0) > 180) { push(key, run); run = []; }
          else if (k !== key) { run.push([lo, la]); push(key, run); run = [[lo0, la0]]; } // the step across the edge goes in both squares
        }
        key = k; run.push([lo, la]);
      });
      push(key, run);
    }
    lists.forEach((list, k) => { const m = new T.Mesh(ribbons(list, RR), olMat); m.renderOrder = 3; m.frustumCulled = false; spin.add(m); outSq(k).coarse = m; });
  }
  // detailed coasts and borders: o.outline is the folder of tools/prepare_globe_outline.py's squares (Natural Earth 1:10m, about
  // 0.5 km; the coarse outline is simplified by about 13 km, about a pixel below 2x). From zoom OUT_Z the squares in view load, two
  // at a time; each then draws its own lines instead of the coarse ones, and repaints its part of the texture, so coasts and
  // borders meet the municipal areas. Only that part goes to the graphics card (texPatch), not the whole 30 MB picture
  const OUT_Z = 2, outBase = o.outline ? o.outline.replace(/\/?$/, '/') : null;
  let outIndex = null, outJobs = 0, outAt = -1e9;
  const outDetail = () => [...OUT.values()].filter(q => q.state === 'ready');
  function outlineTick(t) {
    if (!outBase || zoom < OUT_Z || t - outAt < 300 || outIndex === false) return;
    outAt = t;
    if (!outIndex) { outIndex = fetch(outBase + 'index.json').then(r => r.ok ? r.json() : null).then(d => { outIndex = d && d.squares ? d : false; need = Math.max(need, 2); kick(); }).catch(() => { outIndex = false; }); return; }
    if (!outIndex.squares) return; // still loading
    spin.updateMatrixWorld(true); camera.updateMatrixWorld();
    const want = new Map();
    for (let j = 0; j <= 6; j++) for (let i = 0; i <= 6; i++) {
      const h = hitLL(W * i / 6, H * j / 6); if (!h) continue;
      const k = cellKey(h.lon, h.lat), d = Math.hypot(i - 3, j - 3); if (!want.has(k) || want.get(k) > d) want.set(k, d);
    }
    for (const [k] of [...want].sort((a, b) => a[1] - b[1])) {
      if (outJobs >= 2) break;
      const q = outSq(k); if (q.state !== 'idle' || !(k in outIndex.squares)) continue;
      q.state = 'loading'; outJobs++;
      fetch(outBase + k + '.json').then(r => { if (!r.ok) throw Error('outline'); return r.json(); }).then(d => outReady(q, d))
        .catch(() => { q.state = 'failed'; setTimeout(() => { q.state = 'idle'; }, 15000); })
        .finally(() => { outJobs--; need = Math.max(need, 2); kick(); });
    }
  }
  function outReady(q, d) {
    const sc = d.scale, dec = flat => { const out = []; let x = 0, y = 0; for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; out.push([x / sc, y / sc]); } return out; };
    q.parts = d.fill.map(([id, rings]) => [id, rings.map(dec)]);
    const m = new T.Mesh(ribbons(d.lines.map(l => ({pts: dec(l), w: 1})), RR), olMat); m.renderOrder = 3; m.frustumCulled = false; spin.add(m);
    q.detail = m; q.state = 'ready'; if (q.coarse) q.coarse.visible = false;
    paintEarth(o.geo, TEXW, curFill, paint, S.water !== false ? water : null, seaLook(), [q], true); texPatch(q.box);
  }
  // send the part of the globe's picture inside box [w, s, e, n] to the graphics card (colour and shine), or the whole picture
  // while it has not been sent yet. A whole 4096 px picture is 32 MB, and sending it stalled the globe each time a square landed
  const patchCv = document.createElement('canvas'), patchTex = new T.Texture(patchCv), patchAt = new T.Vector2();
  function texPatch(box) {
    const w = TEXW, h = w / 2, X = lon => (lon + 180) / 360 * w, Y = lat => (90 - lat) / 180 * h;
    const x0 = Math.max(0, Math.floor(X(box[0]))), y0 = Math.max(0, Math.floor(Y(box[3]))), x1 = Math.min(w, Math.ceil(X(box[2]))), y1 = Math.min(h, Math.ceil(Y(box[1])));
    if (x1 <= x0 || y1 <= y0) return;
    for (const [tex, src] of [[mapTex, paint.map], [specTex, paint.spec]]) {
      const pr = renderer.properties.get(tex);
      if (!pr.__webglInit || pr.__version !== tex.version) { tex.needsUpdate = true; continue; }
      patchCv.width = x1 - x0; patchCv.height = y1 - y0;
      patchCv.getContext('2d').drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
      // the picture is sent upside down (flipY), so rows count from its bottom
      renderer.copyTextureToTexture(patchAt.set(x0, tex.flipY ? h - y1 : y0), patchTex, tex);
    }
    need = Math.max(need, 2); kick();
  }
  // lakes and rivers (o.water): lakes painted into the texture with crisp shores like the coasts, rivers as thin light-blue
  // ribbons, wider for the big ones and thicker as you zoom in (riverK). Below 0.8 px a ribbon keeps 0.8 px and fades
  // instead (uA), so hairlines do not break up. Each tier of WATER_TIERS is its own pair of meshes, shown from its zoom.
  const rvMat = new T.ShaderMaterial({uniforms: {uHW: {value: 0.0015}, uA: {value: 0.9}}, transparent: true, depthWrite: false, vertexShader: olMat.vertexShader,
    fragmentShader: 'uniform float uA; varying float vF; void main(){ gl_FragColor = vec4(0.47, 0.76, 1.0, uA * smoothstep(0.0, 0.22, vF)); }'});
  const WM = [];
  function ribbons(list, RR) {
    const P = [], SD = [], IX = [], tg = new T.Vector3(), sd = new T.Vector3();
    const add = (pts, w) => {
      if (pts.length < 2) return;
      const b = P.length / 3;
      pts.forEach((v, i) => {
        tg.subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); sd.crossVectors(v, tg).normalize().multiplyScalar(w);
        P.push(v.x * RR, v.y * RR, v.z * RR, v.x * RR, v.y * RR, v.z * RR); SD.push(sd.x, sd.y, sd.z, -sd.x, -sd.y, -sd.z);
        if (i) { const k = b + (i - 1) * 2; IX.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      });
    };
    for (const {pts: line, w} of list) {
      let run = [];
      line.forEach(([lo, la], i) => {
        if (i) {
          const [lo0, la0] = line[i - 1];
          if (Math.abs(lo - lo0) > 180) { add(run, w); run = []; }
          else { const n = Math.ceil(Math.max(Math.abs(lo - lo0), Math.abs(la - la0)) / 0.6); for (let j = 1; j < n; j++) run.push(ll(lo0 + (lo - lo0) * j / n, la0 + (la - la0) * j / n)); }
        }
        run.push(ll(lo, la));
      });
      add(run, w);
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('aSide', new T.Float32BufferAttribute(SD, 3)); geo.setIndex(IX);
    return geo;
  }
  function showWater() { const on = S.water !== false; WM.forEach(w => { w.m.visible = on && zoom >= w.zoom && (!w.river || riverA(zoom) > 0); }); }
  function paintWater() { paintEarth(o.geo, TEXW, curFill, paint, S.water !== false ? water : null, seaLook(), outDetail()); mapTex.needsUpdate = true; specTex.needsUpdate = true; }
  // switch the globe's look (see paintEarth and o.look); null is the usual painted globe
  // painted: the picture already has this look (mount's o.look), so only the lights, lines and glow follow it
  function setLook(lk, painted) {
    look = lk || null; const L = look || {};
    if (!painted) { paintWater(); TL.forEach(Ly => Ly.api.redraw()); } // lakes in the tile layers follow the look
    amb.intensity = L.ambient != null ? L.ambient : 0.5; sun.intensity = L.sun != null ? L.sun : 0.62;
    phongMat.shininess = L.shine != null ? L.shine : 22; specBase = L.shine === 0 ? 0x000000 : 0x41607e; earthShine();
    const ink = L.ink || [0.94, 0.98, 0.9, 0.46]; inkA = ink[3]; inkU.value.set(ink[0], ink[1], ink[2], inkA * inkK);
    const gc = L.glow || [0.32, 0.6, 1.0]; glowC.value.set(gc[0], gc[1], gc[2]); rimC.value.set(Math.min(1, gc[0] + 0.18), Math.min(1, gc[1] + 0.15), 1.0);
    need = 2; kick();
  }
  // payload: water.json's contents. Given to mount as data, its lakes were painted in with the first picture (painted)
  function addWater(payload, painted) {
    if (WM.length || !payload || !payload.lakes || !payload.rivers) return;
    water = water || decodeWater(payload);
    WATER_TIERS.forEach((t, i) => {
      const lo = i ? WATER_TIERS[i - 1].min : -Infinity, inTier = x => x.min > lo && x.min <= t.min;
      const rivers = water.rivers.filter(inTier).flatMap(r => r.lines.map(pts => ({pts, w: r.rank <= 2 ? 1.25 : r.rank <= 4 ? 1 : 0.8})));
      const shores = water.lakes.filter(inTier).flatMap(l => l.polys.flatMap(rings => rings.map(pts => ({pts, w: 1}))));
      for (const [list, mat, R, river] of [[rivers, rvMat, RR - 0.00005, true], [shores, olMat, RR, false]]) {
        if (!list.length) continue;
        const m = new T.Mesh(ribbons(list, R), mat); m.renderOrder = 3; m.frustumCulled = false; spin.add(m); WM.push({m, zoom: river ? t.river : t.zoom, river});
      }
    });
    if (!painted) paintWater();
    showWater(); lakesChanged(); need = 2; kick();
  }

  // flames: one crisp animated flame sprite per fire site. Every style is pre-drawn as a 16-frame loop in one atlas (rows = styles)
  const FCELL = 128, FFR = 16, flameCv = document.createElement('canvas'); flameCv.width = FCELL * FFR; flameCv.height = FCELL * 8;
  { const g = flameCv.getContext('2d'); FIRE_KEYS.forEach((k, row) => { for (let i = 0; i < FFR; i++) { g.save(); g.beginPath(); g.rect(i * FCELL, row * FCELL, FCELL, FCELL); g.clip(); FIRE[k].draw(g, i * FCELL + FCELL / 2, row * FCELL + 120, FCELL * FIRE[k].w * 1.12, 110, i / FFR, 0); g.restore(); } }); }
  const flameTex = new T.CanvasTexture(flameCv); flameTex.anisotropy = Math.min(4, caps.getMaxAnisotropy());
  const flameMat = new T.ShaderMaterial({uniforms: {uPx: {value: 1}, uT: {value: 0}, uAsp: {value: 1}, uR: {value: 1}, uRow: {value: 0}, uRate: {value: 1}, uTex: {value: flameTex}}, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec3 aN; attribute vec4 aD; uniform float uPx; uniform float uT; uniform float uAsp; uniform float uR; uniform float uRate; varying float vAng; varying float vFr; varying float vFlip; varying float vOn; void main(){ float s = aD.x; vec3 p = position + aN * s * 0.4; vec4 mv = modelViewMatrix * vec4(p, 1.0); vec4 c0 = projectionMatrix * mv; vec4 o = projectionMatrix * (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)); vec2 d = c0.xy / c0.w - o.xy / o.w; float k = length(vec2(d.x * uAsp, d.y)) / uR; d.x *= uAsp; vAng = length(d) > 1e-5 ? clamp(atan(d.x, d.y), -1.25, 1.25) * smoothstep(0.45, 1.0, k) : 0.0; vFr = floor(fract(uT * uRate * (0.9 + 0.2 * fract(aD.y * 7.13)) + aD.y / 6.283) * 16.0); vFlip = aD.z; vOn = aD.w; gl_PointSize = aD.w > 0.01 ? s * uPx / -mv.z : 0.0; gl_Position = c0; }',
    fragmentShader: 'uniform sampler2D uTex; uniform float uRow; varying float vAng; varying float vFr; varying float vFlip; varying float vOn; void main(){ vec2 q = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y); float cs = cos(vAng), sn = sin(vAng); vec2 r = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) + 0.5; if (r.x < 0.02 || r.x > 0.98 || r.y < 0.0 || r.y > 0.98) discard; if (vFlip > 0.5) r.x = 1.0 - r.x; vec4 t = texture2D(uTex, vec2((vFr + r.x) / 16.0, (7.0 - uRow + r.y) / 8.0)); if (t.a < 0.5) discard; gl_FragColor = vec4(t.rgb / t.a, vOn); }'});
  const setFireStyle = () => { const k = FIRE[S.fstyle] ? S.fstyle : 'blaze'; flameMat.uniforms.uRow.value = FIRE_KEYS.indexOf(k); flameMat.uniforms.uRate.value = FIRE[k].rate; };
  setFireStyle();
  const FLS = [];
  cols.forEach(c => { if (c.r.burn < FIRE_MIN) return; c.sites.forEach((st, si) => { st.u = (si + Math.random()) / c.sites.length; FLS.push({c, st, p: st.n, size: c.fz * rnd(0.75, 1.3), ph: rnd(0, 6.283), shape: Math.random() < 0.5 ? 1 : 0}); }); });
  const flPos = new Float32Array(FLS.length * 3), flN = new Float32Array(FLS.length * 3), flD = new Float32Array(FLS.length * 4);
  FLS.forEach((f, i) => { flPos.set([f.p.x * 1.001, f.p.y * 1.001, f.p.z * 1.001], i * 3); flN.set([f.p.x, f.p.y, f.p.z], i * 3); flD.set([f.size, f.ph, f.shape, 0], i * 4); });
  const flG = new T.BufferGeometry(), flDA = new T.BufferAttribute(flD, 4); flDA.setUsage(T.DynamicDrawUsage);
  flG.setAttribute('position', new T.BufferAttribute(flPos, 3)); flG.setAttribute('aN', new T.BufferAttribute(flN, 3)); flG.setAttribute('aD', flDA);
  const flamePts = new T.Points(flG, flameMat); flamePts.frustumCulled = false; flamePts.renderOrder = 6; spin.add(flamePts);
  // the fire slider: below x1 fewer fires show (the earliest placed, which are already spread out); above x1 every fire grows
  function updFlames(dt) {
    let ch = false; const m = FI(), sm = m > 1 ? Math.pow(m, 0.33) : 1;
    FLS.forEach((f, i) => {
      const c = f.c, want = S.fire && c.f > -0.2 && f.st.u < m ? Math.max(0, c.ez) : 0, cur = flD[i * 4 + 3], v = want > cur ? Math.min(want, cur + dt * 2.5) : want; if (v !== cur) { flD[i * 4 + 3] = v; ch = true; }
      const z = Math.fround(f.size * sm); if (flD[i * 4] !== z) { flD[i * 4] = z; ch = true; }
    });
    if (ch) flDA.needsUpdate = true;
  }
  // smoke puffs (flat grey discs or little clouds, by smoke style) and litter sprites
  const PVS = 'attribute float aSize; attribute vec4 aCol; uniform float uPx; varying vec4 vCol; void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uPx / -mv.z; gl_Position = projectionMatrix * mv; }';
  const smokeMat = new T.ShaderMaterial({uniforms: {uPx: {value: 1}, uShape: {value: 0}, uEdge: {value: 0.84}}, transparent: true, depthWrite: false, vertexShader: PVS,
    fragmentShader: 'uniform float uShape; uniform float uEdge; varying vec4 vCol; float cd(vec2 q, vec2 c, float r){ return length(q - c) - r; } void main(){ vec2 q = gl_PointCoord; float a; if (uShape > 0.5) { float sd = min(min(cd(q, vec2(0.5, 0.56), 0.29), cd(q, vec2(0.27, 0.62), 0.2)), min(cd(q, vec2(0.73, 0.61), 0.21), cd(q, vec2(0.45, 0.37), 0.21))); if (sd > 0.0) discard; a = 1.0 - smoothstep(-0.02, 0.0, sd); } else { float d = length(q - 0.5) * 2.0; if (d > 1.0) discard; a = 1.0 - smoothstep(uEdge, 1.0, d); } gl_FragColor = vec4(vCol.rgb, vCol.a * a); }'});
  const setSmokeStyle = () => { smokeMat.uniforms.uShape.value = SM().shape; smokeMat.uniforms.uEdge.value = SM().edge; };
  setSmokeStyle();
  let need = 2;
  const atlasTex = new T.TextureLoader().load(o.atlas || 'litter-atlas.png', () => { need = 2; kick(); });
  const litMat = new T.ShaderMaterial({uniforms: {uPx: {value: 1}, uTex: {value: atlasTex}}, transparent: true, depthWrite: false,
    vertexShader: 'attribute float aSize; attribute vec3 aRIA; uniform float uPx; varying vec3 vRIA; void main(){ vRIA = aRIA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uPx / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D uTex; varying vec3 vRIA; void main(){ vec2 c = gl_PointCoord - 0.5; float cs = cos(vRIA.x), sn = sin(vRIA.x); vec2 r = vec2(cs * c.x - sn * c.y, sn * c.x + cs * c.y) + 0.5; if (r.x < 0.0 || r.x > 1.0 || r.y < 0.0 || r.y > 1.0) discard; float i = floor(vRIA.y + 0.5); float col = mod(i, 4.0), row = floor(i / 4.0 + 0.01); vec4 t = texture2D(uTex, vec2((col + r.x) / 4.0, 1.0 - (row + r.y) / 2.0)); if (t.a < 0.35) discard; gl_FragColor = vec4(t.rgb, t.a * vRIA.z); }'});
  function layer(max, extra, mat, order) {
    const g = new T.BufferGeometry(), arr = {}, attrs = [];
    [['position', 3], ...extra].forEach(([n, s]) => { const a = new Float32Array(max * s), b = new T.BufferAttribute(a, s); b.setUsage(T.DynamicDrawUsage); g.setAttribute(n, b); arr[n] = a; attrs.push([b, s]); });
    g.setDrawRange(0, 0);
    const p = new T.Points(g, mat); p.frustumCulled = false; p.renderOrder = order; spin.add(p);
    return {g, arr, max, list: [], flush(n) { attrs.forEach(([b, s]) => { b.updateRange.offset = 0; b.updateRange.count = n * s; b.needsUpdate = true; }); g.setDrawRange(0, n); }};
  }
  const SMOKE = layer(6000, [['aSize', 1], ['aCol', 4]], smokeMat, 5), LIT = layer(12000, [['aSize', 1], ['aRIA', 3]], litMat, 4);

  function spawnSmoke(c) {
    if (SMOKE.list.length >= SMOKE.max) return;
    const m = FI(), ns = c.sites.length; let kv = Math.min(ns, Math.floor(m * ns)); if (kv < ns && c.sites[kv].u < m) kv++; if (!kv) return;
    const hi = m > 1 ? Math.pow(m, 0.25) : 1;
    const st = SM(), s = c.sites[(Math.random() * kv) | 0], n = s.n, h = 1 + c.fz * hi * rnd(0.75, 0.95), up = rnd(0.03, 0.05) * st.fup * hi, w = rnd(0.01, 0.022) * st.fside * (Math.random() < 0.15 ? -0.5 : 1), g = rnd(st.c1[0], st.c1[1]);
    SMOKE.list.push({x: n.x * h, y: n.y * h, z: n.z * h, vx: n.x * up + s.e.x * w, vy: n.y * up + s.e.y * w, vz: n.z * up + s.e.z * w, age: 0, life: rnd(st.life[0], st.life[1]), sz: c.ss * st.size * hi * rnd(0.8, 1.2), g});
  }
  const LR = 1.0025;
  const rMax = () => Math.min(2.1, camera.position.z - 0.45);
  function spawnLitter(c) {
    if (LIT.list.length >= LIT.max) return;
    const idx = pickSpr(), p = {idx, rot: rnd(0, TAU), vr: rnd(-4, 4), sz: rnd(0.011, 0.016) * SPR_K[idx], t: 0, age: 0}, nc = c.coast.length / 2, nl = c.land.length;
    // far too much litter: a growing share lifts off and flies away into space (from about x3 on the slider)
    const m = LI(), fs = Math.min(0.85, Math.max(0, (Math.log10(m) - 0.45) / 1.05));
    if (fs && Math.random() < fs) {
      const a = nl ? ll(...landPt(c)) : nc ? ll(...cellPt(c.coast[((Math.random() * nc) | 0) * 2])) : c.n.clone();
      const e = new T.Vector3().crossVectors(Y, a).normalize(), nn = new T.Vector3().crossVectors(a, e), sp = rnd(0.12, 0.34) * Math.pow(m, 0.15), tw = rnd(-0.12, 0.12), tn = rnd(-0.12, 0.12);
      p.mode = 3; p.vr = rnd(-7, 7); p.x = a.x * LR; p.y = a.y * LR; p.z = a.z * LR;
      p.vx = a.x * sp + e.x * tw + nn.x * tn; p.vy = a.y * sp + e.y * tw + nn.y * tn; p.vz = a.z * sp + e.z * tw + nn.z * tn;
      LIT.list.push(p); return;
    }
    if (nc && (!nl || Math.random() < 0.5)) {
      // spills out to sea from a random point anywhere on the country's coast
      const i = (Math.random() * nc) | 0, [lo, la] = cellPt(c.coast[i * 2]), a0 = c.coast[i * 2 + 1], a = ll(lo, la);
      const e = new T.Vector3().crossVectors(Y, a).normalize(), nn = new T.Vector3().crossVectors(a, e);
      const ang = (Number.isNaN(a0) ? rnd(0, TAU) : a0) + rnd(-0.6, 0.6), sd = rnd(0.008, 0.035) * c.reach;
      const dir = e.multiplyScalar(Math.cos(ang)).addScaledVector(nn, Math.sin(ang));
      p.b = a; p.c = a.clone().multiplyScalar(Math.cos(sd)).addScaledVector(dir, Math.sin(sd)).normalize();
      p.mode = 1; p.dur = rnd(2.2, 3.4); p.hold = rnd(2.5, 4.5);
    } else if (nl) {
      // turns up on the land, at a random place anywhere in the country
      const [lo, la] = landPt(c); p.b = p.c = ll(lo, la); p.mode = 2; p.hold = rnd(2.5, 4.5); p.sz *= 0.9;
    } else {
      const ang = rnd(0, TAU), sd = rnd(0.006, 0.03) * c.reach, dir = new T.Vector3().copy(c.e).multiplyScalar(Math.cos(ang)).addScaledVector(c.nn, Math.sin(ang));
      p.b = c.n.clone(); p.c = new T.Vector3().copy(c.n).multiplyScalar(Math.cos(sd)).addScaledVector(dir, Math.sin(sd)).normalize();
      p.mode = 1; p.dur = rnd(1.6, 2.6); p.hold = rnd(2, 3.5);
    }
    p.x = p.b.x * LR; p.y = p.b.y * LR; p.z = p.b.z * LR;
    LIT.list.push(p);
  }
  // hand a piece flying off the globe to the page (o.on.escape), so it can carry on out across the screen
  const hv = new T.Vector3(), hc = new T.Vector3(); let hoF = -1, hoR = null, hoX = 0, hoY = 0;
  function handOff(p) {
    if (!on.escape || reduce || LI() <= 4 || Math.random() < 0.35) return false;
    hv.set(p.x, p.y, p.z); spin.localToWorld(hv);
    if (hv.z < 0.15) return false;
    const dist = camera.position.z - hv.z;
    hv.project(camera);
    if (Math.abs(hv.x) > 1 || Math.abs(hv.y) > 1) return false;
    if (hoF !== frames) { hoF = frames; hoR = cv.getBoundingClientRect(); hc.set(0, 0, 0); spin.localToWorld(hc); hc.project(camera); hoX = hoR.left + (hc.x + 1) / 2 * hoR.width; hoY = hoR.top + (1 - hc.y) / 2 * hoR.height; }
    const x = hoR.left + (hv.x + 1) / 2 * hoR.width, y = hoR.top + (1 - hv.y) / 2 * hoR.height;
    return !!on.escape(x, y, x - hoX, y - hoY, p.sz * (H / (2 * tanC)) / dist, p.idx, p.rot, p.vr * 0.6);
  }
  function lerpTo(p, A, B, u) { const x = A.x + (B.x - A.x) * u, y = A.y + (B.y - A.y) * u, z = A.z + (B.z - A.z) * u, k = LR / Math.hypot(x, y, z); p.x = x * k; p.y = y * k; p.z = z * k; }
  function stepParticles(dt) {
    const A = amt(), o0 = (Math.random() * cols.length) | 0, fi = FI(), li = LI();
    // start at a random country each frame, so when the particle pools are full no country is favoured
    for (let j = 0; j < cols.length; j++) {
      const c = cols[(j + o0) % cols.length];
      if (c.f < -0.12 || c.ez < 0.6) continue;
      if (S.fire && c.r.burn >= FIRE_MIN) { c.sa += dt * c.sR * A * SM().rate * (fi < 1 ? fi : Math.pow(fi, 0.6)); while (c.sa >= 1) { c.sa -= 1; spawnSmoke(c); } }
      if (S.litter && c.r.deb >= DEB_MIN) { c.la += dt * c.lR * A * li; while (c.la >= 1) { c.la -= 1; spawnLitter(c); } }
    }
    const kill = (L, i) => { L[i] = L[L.length - 1]; L.pop(); };
    let L = SMOKE.list;
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.age += dt; if (p.age >= p.life) { kill(L, i); continue; } const d = 1 - SM().damp * dt; p.vx *= d; p.vy *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    L = LIT.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.t += dt; p.age += dt;
      if (p.mode === 3) {
        const r = Math.hypot(p.x, p.y, p.z), k = 0.35 * dt / r, rm = rMax();
        p.vx += p.x * k; p.vy += p.y * k; p.vz += p.z * k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
        if (!p.off && r > Math.min(1.35, rm - 0.2)) { p.off = 1; if (handOff(p)) { kill(L, i); continue; } }
        if (r > rm || p.age > 9) kill(L, i);
        continue;
      }
      if (p.mode === 1) { const u = Math.min(1, p.t / p.dur); lerpTo(p, p.b, p.c, 1 - Math.pow(1 - u, 2.4)); p.rot += p.vr * dt * (1 - u); if (u >= 1) { p.mode = 2; p.t = 0; } }
      else { p.rot += p.vr * dt * 0.08; if (p.t > p.hold + 0.8) kill(L, i); }
    }
  }
  function flush() {
    const st = SM(); let P = SMOKE.arr.position, Z = SMOKE.arr.aSize, C = SMOKE.arr.aCol, n = 0;
    for (const p of SMOKE.list) {
      const t = p.age / p.life, m = Math.min(1, t * 2.2), c0 = st.c0;
      P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z; Z[n] = p.sz * (1 + st.grow * t);
      C[n * 4] = c0 + (p.g - c0) * m; C[n * 4 + 1] = c0 - 0.02 + (p.g + 0.02 - c0 + 0.02) * m; C[n * 4 + 2] = c0 - 0.03 + (p.g + 0.05 - c0 + 0.03) * m; C[n * 4 + 3] = st.alpha * Math.min(1, t / 0.1) * Math.pow(1 - t, 1.3); n++;
    }
    SMOKE.flush(n);
    P = LIT.arr.position; Z = LIT.arr.aSize; C = LIT.arr.aRIA; n = 0; const rm = rMax();
    for (const p of LIT.list) {
      const f = p.mode === 3 ? Math.min(1, p.age * 3, Math.max(0, (rm - Math.hypot(p.x, p.y, p.z)) / 0.35)) : p.mode === 2 && p.t > p.hold ? Math.max(0, 1 - (p.t - p.hold) / 0.8) : Math.min(1, p.age * 3);
      P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z; Z[n] = p.sz * (0.4 + 0.6 * f);
      C[n * 3] = p.rot; C[n * 3 + 1] = p.idx; C[n * 3 + 2] = f; n++;
    }
    LIT.flush(n);
  }

  // marker layers (facilities and the like): screen-sized sprites from a page-supplied atlas, faded at the limb, hidden on the far side
  const MVS = 'attribute float aOn; uniform float uSize; uniform float uDpr; uniform float uZk; uniform vec2 uOff; uniform vec2 uVP; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float f = dot(normalize(normalMatrix * position), normalize(-mv.xyz)); vA = smoothstep(0.0, 0.2, f) * aOn; gl_PointSize = f > 0.0 && aOn > 0.0 ? uSize * uDpr * uZk : 0.0; gl_Position = projectionMatrix * mv; gl_Position.xy += vec2(uOff.x, -uOff.y) / uVP * 2.0 * gl_Position.w; }';
  // upright drawings (facilities and the like): each stands on its site with its base at uAnc (cell units, y down), leans outward near the rim
  // like the flames, and is drawn back to front so nearer drawings overlap farther ones; the point is big enough for the drawing turned about its base.
  // Each drawing may have its own scale (aSc) and screen offset (aOff, in the layer's sizes, y down, turned with the lean), so several can stand in a row.
  const UVS = 'attribute float aOn; attribute vec2 aCell; attribute float aSc; attribute vec2 aOff; uniform float uSize; uniform float uDpr; uniform float uZk; uniform float uQ; uniform float uAsp; uniform float uR; uniform float uLean; uniform vec2 uVP; varying float vA; varying float vAng; varying vec2 vCell; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float f = dot(normalize(normalMatrix * position), normalize(-mv.xyz)); vA = smoothstep(0.0, 0.12, f) * aOn; vec4 c0 = projectionMatrix * mv; vec4 o = projectionMatrix * (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)); vec2 d = c0.xy / c0.w - o.xy / o.w; d.x *= uAsp; float k = length(d) / uR; vAng = length(d) > 1e-5 ? clamp(atan(d.x, d.y), -1.1, 1.1) * smoothstep(0.45, 1.0, k) * uLean : 0.0; vCell = aCell; gl_PointSize = f > 0.0 && aOn > 0.0 ? uSize * uDpr * uZk * 2.0 * uQ * aSc : 0.0; float cs = cos(vAng), sn = sin(vAng); vec2 off = vec2(aOff.x * cs - aOff.y * sn, -aOff.x * sn - aOff.y * cs); gl_Position = c0; gl_Position.xy += off * uSize * uZk / uVP * 2.0 * c0.w; }';
  const DVS = 'attribute float aOn; attribute vec3 aCol; attribute float aSz; uniform float uDpr; uniform float uZk; uniform float uFade; varying float vA; varying vec3 vCol; varying float vPx; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float f = dot(normalize(normalMatrix * position), normalize(-mv.xyz)); vA = smoothstep(0.0, 0.15, f) * aOn * uFade; vCol = aCol; vPx = aSz * uDpr * uZk + 2.0 * uDpr; gl_PointSize = f > 0.0 && aOn > 0.0 && uFade > 0.0 ? vPx : 0.0; gl_Position = projectionMatrix * mv; }';
  const DFS = 'uniform vec3 uEdge; uniform float uAl; uniform float uEs; varying float vA; varying vec3 vCol; varying float vPx; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float aa = 2.0 / vPx; if (d > 1.0) discard; float e = smoothstep(1.0 - 2.6 / vPx * 1.4 - aa, 1.0 - 2.6 / vPx * 1.4, d); gl_FragColor = vec4(mix(vCol, mix(uEdge, vCol * 0.42, uEs), e), (1.0 - smoothstep(1.0 - aa, 1.0, d)) * vA * mix(uAl, 1.0, e)); }';
  const UFS = 'uniform sampler2D uTex; uniform vec2 uGrid; uniform vec2 uAnc; uniform float uQ; varying float vA; varying float vAng; varying vec2 vCell; void main(){ vec2 q = (gl_PointCoord - 0.5) * 2.0 * uQ; float cs = cos(vAng), sn = sin(vAng); vec2 r = vec2(q.x * cs + q.y * sn, q.y * cs - q.x * sn) + uAnc; if (r.x < 0.0 || r.x > 1.0 || r.y < 0.0 || r.y > 1.0) discard; vec4 t = texture2D(uTex, vec2((vCell.x + r.x) / uGrid.x, 1.0 - (vCell.y + r.y) / uGrid.y)); if (t.a < 0.03) discard; gl_FragColor = vec4(t.rgb, t.a * vA); }';
  const MFS = 'uniform sampler2D uTex; uniform vec4 uCell; varying float vA; void main(){ vec2 q = gl_PointCoord; vec4 t = texture2D(uTex, vec2((uCell.x + q.x) / uCell.z, 1.0 - (uCell.y + q.y) / uCell.w)); if (t.a < 0.03) discard; gl_FragColor = vec4(t.rgb, t.a * vA); }';
  const MK = [];
  let markTex = null, zk = 1;
  function markerTexture(canvas) { if (markTex) { markTex.image = canvas; markTex.needsUpdate = true; } else { markTex = new T.CanvasTexture(canvas); markTex.anisotropy = Math.min(4, caps.getMaxAnisotropy()); } MK.forEach(m => { m.mat.uniforms.uTex.value = markTex; }); need = 2; kick(); return markTex; }
  // def: {id, sites: [{lon, lat}], cell: [col, row, cols, rows], size, visible, zoomPow}; upright drawings add
  // upright: {grid: [cols, rows], cellOf(site, i) -> [col, row], anchor: [x, y], lean: 0-1, hit: [x0, y0, x1, y1]} (cell units, y down)
  //   and optionally scale(site, i) -> size multiplier, offset(site, i) -> [x, y] screen offset in sizes (y down). Layers have remove().
  function addMarkers(def) {
    const n = def.sites.length, pos = new Float32Array(n * 3), onA = new Float32Array(n).fill(1), U = def.upright || null;
    const vs = def.sites.map((s, i) => { const v = ll(s.lon, s.lat); pos.set([v.x * 1.003, v.y * 1.003, v.z * 1.003], i * 3); return v; });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); const oa = new T.BufferAttribute(onA, 1); g.setAttribute('aOn', oa);
    const zp = def.zoomPow != null ? def.zoomPow : 0.4, zmax = def.zoomMax || Infinity, mzk = Math.pow(Math.min(zoom, zmax), zp), D = def.dots || null;
    let mat, order = null, keys = null, colA = null, szA = null;
    if (D) {
      colA = new Float32Array(n * 3); szA = new Float32Array(n);
      g.setAttribute('aCol', new T.BufferAttribute(colA, 3)); g.setAttribute('aSz', new T.BufferAttribute(szA, 1));
      mat = new T.ShaderMaterial({uniforms: {uDpr: {value: dpr}, uZk: {value: mzk}, uFade: {value: 1}, uEdge: {value: new T.Color(D.edge && D.edge !== 'shade' ? D.edge : '#0b1522')}, uAl: {value: D.alpha != null ? D.alpha : 1}, uEs: {value: D.edge === 'shade' ? 1 : 0}}, transparent: true, depthWrite: false, depthTest: false, vertexShader: DVS, fragmentShader: DFS});
    }
    else if (U) {
      const anc = U.anchor || [0.5, 0.9], qd = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => Math.hypot(x - anc[0], y - anc[1])));
      const cellA = new Float32Array(n * 2), scA = new Float32Array(n).fill(1), offA = new Float32Array(n * 2);
      def.sites.forEach((s, i) => { const c = U.cellOf ? U.cellOf(s, i) : [def.cell[0], def.cell[1]]; cellA[i * 2] = c[0]; cellA[i * 2 + 1] = c[1]; if (U.scale) scA[i] = U.scale(s, i); if (U.offset) { const f = U.offset(s, i); offA[i * 2] = f[0]; offA[i * 2 + 1] = f[1]; } });
      g.setAttribute('aCell', new T.BufferAttribute(cellA, 2)); g.setAttribute('aSc', new T.BufferAttribute(scA, 1)); g.setAttribute('aOff', new T.BufferAttribute(offA, 2));
      U.sc = scA; U.off = offA;
      order = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) order[i] = i; keys = new Float32Array(n);
      g.setIndex(new T.BufferAttribute(order, 1));
      mat = new T.ShaderMaterial({uniforms: {uTex: {value: markTex}, uGrid: {value: new T.Vector2(U.grid[0], U.grid[1])}, uAnc: {value: new T.Vector2(anc[0], anc[1])}, uQ: {value: qd}, uLean: {value: U.lean != null ? U.lean : 1}, uAsp: {value: W && H ? W / H : 1}, uR: {value: H ? rPx / (H / 2) : 1}, uSize: {value: def.size || 16}, uDpr: {value: dpr}, uZk: {value: mzk}, uVP: {value: new T.Vector2(W || 1, H || 1)}}, transparent: true, depthWrite: false, depthTest: false, vertexShader: UVS, fragmentShader: UFS});
      U.anc = anc; U.hit = U.hit || [0.12, 0.15, 0.88, anc[1]]; U.lean = mat.uniforms.uLean.value;
    }
    else mat = new T.ShaderMaterial({uniforms: {uTex: {value: markTex}, uCell: {value: new T.Vector4(def.cell[0], def.cell[1], def.cell[2], def.cell[3])}, uSize: {value: def.size || 16}, uDpr: {value: dpr}, uZk: {value: mzk}, uOff: {value: new T.Vector2()}, uVP: {value: new T.Vector2(1, 1)}}, transparent: true, depthWrite: false, depthTest: false, vertexShader: MVS, fragmentShader: MFS});
    const pts = new T.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 8 + MK.length; spin.add(pts);
    const m = {id: def.id, def, sites: def.sites, vs, pts, mat, on: onA, oa, size: def.size || 16, visible: def.visible !== false, zp, zmax, zk: mzk, U, order, keys, D, minZoom: def.minZoom || 0};
    pts.visible = m.visible;
    // dots: paint(color(site) -> css colour, size(site) -> px at zoom 1) recolours and resizes them
    if (D) {
      const cc = new T.Color();
      m.paint = (cf, sf) => { def.sites.forEach((s, i) => { cc.set(cf(s, i)); colA[i * 3] = cc.r; colA[i * 3 + 1] = cc.g; colA[i * 3 + 2] = cc.b; szA[i] = sf(s, i); }); g.attributes.aCol.needsUpdate = true; g.attributes.aSz.needsUpdate = true; need = 2; kick(); };
      m.paint(D.color, D.size);
      // edge: a colour, or 'shade' for a darker ring in each dot's own colour
      m.edge = c => { if (c === 'shade') mat.uniforms.uEs.value = 1; else { mat.uniforms.uEs.value = 0; mat.uniforms.uEdge.value.set(c); } need = 2; kick(); };
      m.fade = () => { const f = m.minZoom ? Math.min(1, Math.max(0, (zoom - m.minZoom) / (m.minZoom * 0.25))) : 1; mat.uniforms.uFade.value = f; pts.visible = m.visible && f > 0; };
      m.fade();
    }
    m.show = b => { m.visible = pts.visible = !!b; if (m.fade) m.fade(); if (!b && ring.visible && ringHit && ringHit.layer === m) highlight(null); need = 2; kick(); };
    m.style = (cell, size) => { if (cell && !U && !D) m.mat.uniforms.uCell.value.set(cell[0], cell[1], cell[2], cell[3]); if (size) { m.size = size; m.mat.uniforms.uSize.value = size; } if (ringHit && ringHit.layer === m) highlight(ringHit); need = 2; kick(); };
    m.filter = fn => { m.sites.forEach((s, i) => { onA[i] = fn(s, i) ? 1 : 0; }); oa.needsUpdate = true; need = 2; kick(); };
    m.remove = () => { const k = MK.indexOf(m); if (k < 0) return; MK.splice(k, 1); if (ringHit && ringHit.layer === m) highlight(null); spin.remove(pts); g.dispose(); mat.dispose(); need = 2; kick(); };
    MK.push(m); need = 2; kick();
    return m;
  }
  // a ring that marks the chosen marker
  const ringCv = document.createElement('canvas'); ringCv.width = ringCv.height = 128;
  { const g = ringCv.getContext('2d'); g.lineWidth = 10; g.strokeStyle = 'rgba(6,14,26,.85)'; g.beginPath(); g.arc(64, 64, 52, 0, TAU); g.stroke(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.beginPath(); g.arc(64, 64, 52, 0, TAU); g.stroke(); }
  const ringG = new T.BufferGeometry(); ringG.setAttribute('position', new T.BufferAttribute(new Float32Array(3), 3)); ringG.setAttribute('aOn', new T.BufferAttribute(new Float32Array([1]), 1));
  const ringMat = new T.ShaderMaterial({uniforms: {uTex: {value: new T.CanvasTexture(ringCv)}, uCell: {value: new T.Vector4(0, 0, 1, 1)}, uSize: {value: 30}, uDpr: {value: dpr}, uZk: {value: 1}, uOff: {value: new T.Vector2()}, uVP: {value: new T.Vector2(1, 1)}}, transparent: true, depthWrite: false, depthTest: false, vertexShader: MVS, fragmentShader: MFS});
  const ring = new T.Points(ringG, ringMat); ring.frustumCulled = false; ring.renderOrder = 40; ring.visible = false; spin.add(ring);
  let ringHit = null;
  function highlight(hit) {
    ringHit = hit || null;
    if (!hit) { ring.visible = false; need = 2; kick(); return; }
    const v = hit.layer.vs[hit.i]; ringG.attributes.position.array.set([v.x * 1.003, v.y * 1.003, v.z * 1.003]); ringG.attributes.position.needsUpdate = true;
    ringMat.uniforms.uSize.value = hit.layer.D ? hit.layer.pts.geometry.attributes.aSz.array[hit.i] * 1.25 + 10 : hit.layer.size * (hit.layer.U ? 1.08 * hit.layer.U.sc[hit.i] : 1.45); ringMat.uniforms.uZk.value = hit.layer.zk; ringMat.uniforms.uOff.value.set(0, 0); ring.visible = true; need = 2; kick();
  }
  // lean of an upright drawing at screen point (px, py): the same rule as the shader
  const leanAt = (m, px, py, c) => { const dx = px - c.x, dy = c.y - py, k = Math.hypot(dx, dy) / rPx; if (k < 1e-4) return 0; const s = Math.min(1, Math.max(0, (k - 0.45) / 0.55)); return Math.max(-1.1, Math.min(1.1, Math.atan2(dx, dy))) * s * s * (3 - 2 * s) * m.U.lean; };
  const ctr = {x: 0, y: 0};
  function centre() { v3.set(0, 0, 0).applyMatrix4(spin.matrixWorld).project(camera); ctr.x = (v3.x + 1) / 2 * W; ctr.y = (1 - v3.y) / 2 * H; return ctr; }
  // back to front for upright layers (higher on screen first), and keep the ring on the chosen drawing's middle
  function sortUpright() {
    const e = spin.matrixWorld.elements, D = camera.position.z;
    for (const m of MK) {
      if (!m.U || !m.visible) continue;
      const vs = m.vs, ks = m.keys, od = m.order, n = vs.length;
      for (let i = 0; i < n; i++) { const v = vs[i], y = e[1] * v.x + e[5] * v.y + e[9] * v.z, z = e[2] * v.x + e[6] * v.y + e[10] * v.z; ks[i] = y / Math.max(1e-3, D - z); }
      od.sort((a, b) => ks[b] - ks[a]);
      m.pts.geometry.index.needsUpdate = true;
    }
    if (ring.visible && ringHit && ringHit.layer.U) {
      const m = ringHit.layer, c = centre(); v3.copy(m.vs[ringHit.i]).multiplyScalar(1.003).applyMatrix4(spin.matrixWorld).project(camera);
      const px = (v3.x + 1) / 2 * W, py = (1 - v3.y) / 2 * H, a = leanAt(m, px, py, c), S0 = m.size * m.zk, s = S0 * m.U.sc[ringHit.i], ox = (0.5 - m.U.anc[0]) * s + m.U.off[ringHit.i * 2] * S0, oy = (0.5 - m.U.anc[1]) * s + m.U.off[ringHit.i * 2 + 1] * S0;
      ringMat.uniforms.uOff.value.set(ox * Math.cos(a) - oy * Math.sin(a), ox * Math.sin(a) + oy * Math.cos(a));
    }
  }
  const camW = new T.Vector3();
  function pickMarker(clientX, clientY) {
    if (!MK.length) return null;
    const rc = cv.getBoundingClientRect(), mx = clientX - rc.left, my = clientY - rc.top;
    camW.copy(camera.position);
    let best = null, bd = Infinity, up = null, upY = -Infinity;
    const c = centre();
    for (const m of MK) {
      if (!m.visible || (m.D && zoom < m.minZoom * 1.08)) continue;
      const rad = Math.max(10, m.size * m.zk / 2 + 3), s = m.size * m.zk, dsz = m.D ? m.pts.geometry.attributes.aSz.array : null;
      for (let i = 0; i < m.vs.length; i++) {
        if (!m.on[i]) continue;
        v3.copy(m.vs[i]).applyMatrix4(spin.matrixWorld);
        if (v4.subVectors(camW, v3).dot(v3) <= 0.02) continue;
        v3.project(camera);
        const px = (v3.x + 1) / 2 * W, py = (1 - v3.y) / 2 * H;
        if (m.U) {
          const a = leanAt(m, px, py, c), cs = Math.cos(a), sn = Math.sin(a), ox = m.U.off[i * 2] * s, oy = m.U.off[i * 2 + 1] * s, bx = px + ox * cs - oy * sn, by = py + ox * sn + oy * cs, si = s * m.U.sc[i], dx = mx - bx, dy = my - by;
          const rx = (dx * cs + dy * sn) / si + m.U.anc[0], ry = (dy * cs - dx * sn) / si + m.U.anc[1], h = m.U.hit;
          if (rx >= h[0] && rx <= h[2] && ry >= h[1] && ry <= h[3] + 0.04 && by > upY) { upY = by; up = {layer: m, i, site: m.sites[i], x: bx, y: by}; }
          continue;
        }
        const d = Math.hypot(px - mx, py - my), r = dsz ? Math.max(7, dsz[i] * m.zk / 2 + 3) : rad;
        if (d < r && d < bd) { bd = d; best = {layer: m, i, site: m.sites[i], x: px, y: py}; }
      }
    }
    return up || best;
  }

  // tile overlays (municipal areas and the like): Web Mercator XYZ squares of 512 px draped on the globe, each a small
  // curved mesh with its own texture, lit like the land, under the coast and border lines. For every square in view a layer
  // picks the coarsest level whose texels are about one screen pixel (coarser near the rim), keeps the nearest loaded
  // coarser square showing while finer ones load, and loads only inside its bounds, above its minZoom and once a pinch
  // has settled. Few squares are kept (fewer on touch screens), and their pixels are dropped once on the graphics card.
  // def: {id, bounds: [w, s, e, n], water (false keeps the layer over lakes), minZoom (globe zoom; fades in over the next 25%), maxLevel (tile level cap, 12),
  //       order (layers with a lower order draw first, under the others; default 0), blend ('multiply': unlit, darkens what is under it),
  //       load(z, x, y, signal) -> Promise<data | null (nothing to draw in this square)>,
  //       paint(data) -> {data: Uint8Array RGBA, width, height} | canvas, pick(data, fx, fy) -> hit | null (fx, fy: 0-1 across the square),
  //       covers(z, x, y) -> false where the square (and every square inside it) has nothing, so it is never asked for, visible, opacity,
  //       unload(data): the square's data is let go (dropped, or it arrived for a square no longer wanted)}
  // returns {id, show(b), redraw(filter(data) -> bool), remove(), stats()}; pickTiles(x, y) -> {layer, hit, lon, lat} | null
  const TL = [], TREC = new Map(), TR = RR - 0.0001, TLIM = 512 * (coarse ? 1.5 : 1.15);
  const TCAP = coarse ? 48 : 80, TKEEP = coarse ? 64 : 110, TJOBS = 6;
  let tJobs = 0, tAt = -1e9, tView = '', tTimer = 0, tDirty = false, tZoom = -1, tZoomAt = -1e9, tSeq = 0;
  const tRay = new T.Raycaster(), tNdc = new T.Vector2(), tInv = new T.Matrix4(), tP = new T.Vector3(), tC = new T.Vector3();
  const tileLat = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) / D2R;
  const mercY = la => Math.log(Math.tan(Math.PI / 4 + Math.max(-85.0511, Math.min(85.0511, la)) * D2R / 2));
  // where canvas point (sx, sy) meets the globe: lon, lat and Mercator y (radians), or null off the globe
  function hitLL(sx, sy) {
    tNdc.set(sx / W * 2 - 1, 1 - sy / H * 2); tRay.setFromCamera(tNdc, camera);
    const or = tRay.ray.origin, d = tRay.ray.direction, b = or.dot(d), disc = b * b - (or.lengthSq() - 1);
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc); if (t < 0) return null;
    tP.copy(d).multiplyScalar(t).add(or).applyMatrix4(tInv.copy(spin.matrixWorld).invert());
    const lat = Math.asin(Math.max(-1, Math.min(1, tP.y))) / D2R; let lon = Math.atan2(tP.z, -tP.x) / D2R - 180; if (lon < -180) lon += 360;
    return {lon, lat, my: mercY(lat)};
  }
  // canvas px of a point on the globe, or null when it is on the far side
  function projLL(lon, lat) {
    tP.copy(ll(lon, lat)).applyMatrix4(spin.matrixWorld);
    if (tC.subVectors(camera.position, tP).dot(tP) <= 0) return null;
    tP.project(camera); return {x: (tP.x + 1) / 2 * W, y: (1 - tP.y) / 2 * H};
  }
  function tileMesh(Ly, z, x, y) {
    const n = 2 ** z, seg = Math.max(4, Math.min(64, Math.ceil(360 / n / 1.5))), w = x / n * 360 - 180, e = (x + 1) / n * 360 - 180;
    const yN = Math.PI * (1 - 2 * y / n), yS = Math.PI * (1 - 2 * (y + 1) / n), m = seg + 1;
    const P = new Float32Array(m * m * 3), N = new Float32Array(m * m * 3), UV = new Float32Array(m * m * 2), IX = [];
    for (let j = 0, k = 0; j <= seg; j++) {
      const la = Math.atan(Math.sinh(yN + (yS - yN) * j / seg)) / D2R;
      for (let i = 0; i <= seg; i++, k++) { const v = ll(w + (e - w) * i / seg, la); P[k * 3] = v.x * TR; P[k * 3 + 1] = v.y * TR; P[k * 3 + 2] = v.z * TR; N[k * 3] = v.x; N[k * 3 + 1] = v.y; N[k * 3 + 2] = v.z; UV[k * 2] = i / seg; UV[k * 2 + 1] = j / seg; }
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * m + i, c = a + m; IX.push(a, c, a + 1, a + 1, c, c + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(UV, 2)); g.setIndex(IX);
    // def.blend 'multiply': unlit, and darkens what is under it (a light grey street map over the coloured land)
    const mult = Ly.def.blend === 'multiply', mat = mult ? new T.MeshBasicMaterial({transparent: true, depthWrite: false, opacity: Ly.fade * Ly.opacity, blending: T.MultiplyBlending, premultipliedAlpha: true})
      : new T.MeshLambertMaterial({transparent: true, depthWrite: false, opacity: Ly.fade * Ly.opacity});
    const mesh = new T.Mesh(g, mat); mesh.renderOrder = 1.5 + (Ly.def.order || 0) * 0.1 + z * 0.001; mesh.visible = false; mesh.frustumCulled = false; spin.add(mesh);
    return mesh;
  }
  // lakes stay on top: municipal areas often run across lakes (nobody lives there), so each square's lakes (the same Natural
  // Earth lakes as the globe's texture and shores) take the place of its painted pixels there, in the lake colour (lakeRGB),
  // mostly solid so the shore stays crisp when the globe's own picture is blurred by zooming in.
  // A layer can keep its lakes with def.water: false. The mask is drawn once per square and kept with it.
  const lakeCv = document.createElement('canvas'); lakeCv.width = lakeCv.height = 512;
  const LAKE_RGB = [1, 3, 5].map(i => parseInt(((o.sea && o.sea.lake) || SEA_PAINT.lake).slice(i, i + 2), 16)), LAKE_A = 0.8; // paintLand's lake colour
  // the lake colour: look.lake ([r, g, b]) if given, the open sea's colour in a satellite or night picture (a little bluer),
  // else paintLand's blue
  function lakeRGB() {
    if (!look) return LAKE_RGB;
    if (look.lake) return look.lake;
    if (!look.image) return LAKE_RGB;
    try { // mid-Pacific, 160-150 W and 5 S-5 N, averaged
      const im = look.image, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, c = document.createElement('canvas');
      c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(im, iw * 20 / 360, ih * 85 / 180, iw * 10 / 360, ih * 10 / 180, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data, sum = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
      look.lake = sum.map((v, k) => v / 64 * 0.65 + LAKE_RGB[k] * 0.35 | 0); // a little bluer, so a lake reads as water
    } catch (e) { look.lake = LAKE_RGB; }
    return look.lake;
  }
  let lakeBoxes = null;
  function lakeMask(z, x, y, size) {
    if (!water || S.water === false || !water.lakes.length) return null;
    if (!lakeBoxes) lakeBoxes = water.lakes.flatMap(l => l.polys.map(rings => { let w = 180, e = -180, s = 90, n = -90; rings[0].forEach(([lo, la]) => { if (lo < w) w = lo; if (lo > e) e = lo; if (la < s) s = la; if (la > n) n = la; }); return {box: [w, s, e, n], rings}; }));
    const k = 2 ** z, w = x / k * 360 - 180, e = (x + 1) / k * 360 - 180, la1 = tileLat(y, k), la0 = tileLat(y + 1, k);
    const hit = lakeBoxes.filter(l => l.box[0] < e && l.box[2] > w && l.box[1] < la1 && l.box[3] > la0);
    if (!hit.length) return null;
    const yN = Math.PI * (1 - 2 * y / k), yS = Math.PI * (1 - 2 * (y + 1) / k);
    if (lakeCv.width !== size) lakeCv.width = lakeCv.height = size;
    const g = lakeCv.getContext('2d'), p = new Path2D(), X = lo => (lo - w) / (e - w) * size, Y = la => (yN - mercY(la)) / (yN - yS) * size;
    g.clearRect(0, 0, size, size);
    for (const l of hit) for (const ring of l.rings) { ring.forEach(([lo, la], i) => i ? p.lineTo(X(lo), Y(la)) : p.moveTo(X(lo), Y(la))); p.closePath(); }
    g.fillStyle = '#000'; g.fill(p, 'evenodd');
    const d = g.getImageData(0, 0, size, size).data, m = new Uint8Array(size * size);
    let any = false; for (let i = 0; i < m.length; i++) if ((m[i] = d[i * 4 + 3])) any = true;
    return any ? m : null;
  }
  function lakeCut(rec, img) {
    if (rec.Ly.def.water === false || !img || !img.data || img.width !== img.height) return img;
    if (rec.lake === undefined) rec.lake = lakeMask(rec.z, rec.x, rec.y, img.width);
    const m = rec.lake; if (!m) return img;
    const px = img.data, rgb = lakeRGB();
    for (let i = 0, j = 0; i < m.length; i++, j += 4) {
      if (!m[i]) continue;
      const k = m[i] / 255, a = px[j + 3] / 255 * (1 - k), b = LAKE_A * k, t = a + b;
      for (let c = 0; c < 3; c++) px[j + c] = (px[j + c] * a + rgb[c] * b) / t + 0.5 | 0;
      px[j + 3] = t * 255 + 0.5 | 0;
    }
    return img;
  }
  function lakesChanged() { lakeBoxes = null; TREC.forEach(r => { r.lake = undefined; }); TL.forEach(Ly => Ly.api.redraw()); }
  // the page's painted pixels as a texture on the tile (its pixels are let go once they are on the graphics card)
  function tileImage(rec, img) {
    let tex = rec.mesh.material.map;
    if (!tex) {
      tex = img.data ? new T.DataTexture(img.data, img.width, img.height, T.RGBAFormat) : new T.Texture(img);
      tex.flipY = false; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = T.LinearFilter;
      tex.onUpdate = () => { if (tex.image && tex.image.data) tex.image = {data: null, width: tex.image.width, height: tex.image.height}; };
      rec.mesh.material.map = tex; rec.mesh.material.needsUpdate = true;
    }
    else tex.image = img;
    tex.needsUpdate = true;
  }
  function tileDrop(rec) {
    if (rec.ctl) rec.ctl.abort();
    if (rec.data != null && rec.Ly.def.unload) rec.Ly.def.unload(rec.data);
    if (rec.mesh) { spin.remove(rec.mesh); rec.mesh.geometry.dispose(); if (rec.mesh.material.map) rec.mesh.material.map.dispose(); rec.mesh.material.dispose(); }
    TREC.delete(rec.key);
  }
  function tileLoad(Ly, rec) {
    const ctl = new AbortController(), seq = rec.seq = ++tSeq; rec.state = 'loading'; rec.ctl = ctl; tJobs++;
    Promise.resolve().then(() => Ly.def.load(rec.z, rec.x, rec.y, ctl.signal)).then(data => {
      if (rec.seq !== seq || Ly.gone) { if (data != null && Ly.def.unload) Ly.def.unload(data); return; }
      if (data == null) { rec.state = 'empty'; return; }
      rec.data = data; rec.mesh = tileMesh(Ly, rec.z, rec.x, rec.y); tileImage(rec, lakeCut(rec, Ly.def.paint(data))); rec.state = 'ready';
    }).catch(e => { if (rec.seq !== seq) return; rec.state = ctl.signal.aborted || (e && e.name === 'AbortError') ? 'idle' : 'error'; rec.retry = performance.now() + 5000; })
      .finally(() => { tJobs--; if (rec.ctl === ctl) rec.ctl = null; tDirty = true; need = Math.max(need, 2); kick(); });
  }
  // the squares a layer would like on screen now: walk down from the whole world, keeping squares in its bounds and in view,
  // and stop at the first level whose square is no more than about 512 device px across on screen
  // A square only a corner of which faces you (zoomed far in, the part of the globe in view can be smaller than the square)
  // cannot be measured from its points, so it counts as big as it could be: its angle across times the px per radian
  // where the globe is nearest the camera (the most anywhere on it).
  function tileWant(Ly, hits, out) {
    const b = Ly.box, m = 48, st = [[0, 0, 0]], pxRad = H / 2 / tanC / Math.max(1e-6, camera.position.z - 1) * dpr;
    while (st.length) {
      const [z, x, y] = st.pop(), n = 2 ** z, w = x / n * 360 - 180, e = (x + 1) / n * 360 - 180, la1 = tileLat(y, n), la0 = tileLat(y + 1, n);
      if (la0 > b[3] || la1 < b[1]) continue;
      if (!(e > b[0] && w < b[2]) && !(e > b[0] - 360 && w < b[2] - 360)) continue;
      if (Ly.def.covers && !Ly.def.covers(z, x, y)) continue;
      let seen = false, front = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) {
        const p = projLL(w + (e - w) * i / 2, tileLat(y + j / 2, n)); if (!p) continue;
        front++;
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
        if (p.x > -m && p.x < W + m && p.y > -m && p.y < H + m) seen = true;
      }
      if (!seen) { const my0 = mercY(la0), my1 = mercY(la1); seen = hits.some(h => h.lon >= w && h.lon <= e && h.my >= my0 && h.my <= my1); }
      if (!seen) continue;
      let size = x1 > x0 ? Math.max(x1 - x0, y1 - y0) * dpr : 0;
      if (front < 2) { const eq = la0 * la1 <= 0 ? 0 : Math.min(Math.abs(la0), Math.abs(la1)); size = Math.max(size, Math.max(la1 - la0, (e - w) * Math.cos(eq * D2R)) * D2R * pxRad); }
      if (z >= Ly.maxLevel || (z >= 3 && size <= TLIM)) out.push({Ly, z, x, y, d: x1 > x0 ? Math.hypot((x0 + x1) / 2 - W / 2, (y0 + y1) / 2 - H / 2) : 1e6});
      else for (let k = 0; k < 4; k++) st.push([z + 1, x * 2 + (k & 1), y * 2 + (k >> 1)]);
    }
  }
  function tilesRun(now) {
    tileFade(); const live = TL.filter(Ly => Ly.fade > 0);
    const hits = [];
    if (live.length) { spin.updateMatrixWorld(true); camera.updateMatrixWorld(); for (let j = 0; j <= 5; j++) for (let i = 0; i <= 5; i++) { const h = hitLL(W * i / 5, H * j / 5); if (h) hits.push(h); } }
    let want = []; live.forEach(Ly => tileWant(Ly, hits, want));
    want.sort((a, b) => a.d - b.d); want = want.slice(0, TCAP);
    const settling = now - tZoomAt < 220, show = new Set(), wanted = new Set(), base = [], queue = [];
    const recAt = (Ly, z, x, y) => {
      const key = Ly.id + '/' + z + '/' + x + '/' + y; let rec = TREC.get(key);
      if (!rec) { rec = {key, Ly, z, x, y, state: 'idle', used: 0}; TREC.set(key, rec); }
      rec.used = now; wanted.add(key); return rec;
    };
    for (const t of want) {
      const rec = recAt(t.Ly, t.z, t.x, t.y);
      if (rec.state === 'ready') { show.add(rec); continue; }
      if (rec.state === 'empty') continue; // nothing here: a coarser square must not stand in for it
      queue.push(rec);
      // until it arrives: the nearest loaded coarser square, else the loaded finer ones inside it
      let found = false, coming = false;
      for (let dz = 1; dz <= Math.min(t.z, 8) && !found; dz++) {
        const f = 2 ** dz, a = TREC.get(t.Ly.id + '/' + (t.z - dz) + '/' + Math.floor(t.x / f) + '/' + Math.floor(t.y / f));
        if (a && (a.state === 'ready' || a.state === 'empty')) { found = true; a.used = now; if (a.state === 'ready') show.add(a); }
        // a coarser square on its way stays wanted, or the next pass would cancel it and fetch it again, forever
        else if (a && a.state === 'loading' && dz <= 3) { coming = true; a.used = now; wanted.add(a.key); }
      }
      if (!found) for (let k = 0; k < 4; k++) { const c = TREC.get(t.Ly.id + '/' + (t.z + 1) + '/' + (t.x * 2 + (k & 1)) + '/' + (t.y * 2 + (k >> 1))); if (c && c.state === 'ready') { c.used = now; show.add(c); } }
      // nothing to show here yet: first fetch a square three levels coarser (one for 64 of these), so the area fills in quickly, then sharpens
      if (!found && !coming && t.z > 3) { const f = 8; base.push(recAt(t.Ly, t.z - 3, Math.floor(t.x / f), Math.floor(t.y / f))); }
    }
    if (!settling) for (const rec of [...new Set(base), ...queue]) {
      if (tJobs >= TJOBS) break;
      if (rec.state === 'idle' || (rec.state === 'error' && now > rec.retry)) tileLoad(rec.Ly, rec);
    }
    if (settling || want.some(t => { const r = TREC.get(t.Ly.id + '/' + t.z + '/' + t.x + '/' + t.y); return r.state === 'idle' || r.state === 'loading'; })) tDirty = true;
    TL.forEach(Ly => { Ly.shown = []; });
    for (const rec of TREC.values()) {
      const on = show.has(rec);
      if (rec.mesh) { rec.mesh.visible = on; if (on) { rec.mesh.material.opacity = rec.Ly.fade * rec.Ly.opacity; rec.Ly.shown.push(rec); } }
      if (rec.state === 'loading' && !wanted.has(rec.key)) { rec.seq = 0; rec.ctl.abort(); rec.state = 'idle'; }
    }
    // let go of the squares unused for longest
    if (TREC.size > TKEEP) [...TREC.values()].filter(r => !show.has(r) && r.state !== 'loading').sort((a, b) => a.used - b.used).slice(0, TREC.size - TKEEP).forEach(tileDrop);
  }
  function tileFade() { TL.forEach(Ly => { Ly.fade = Ly.visible ? (Ly.minZoom ? Math.min(1, Math.max(0, (zoom - Ly.minZoom) / (Ly.minZoom * 0.25))) : 1) : 0; Ly.shown.forEach(r => { r.mesh.material.opacity = Ly.fade * Ly.opacity; }); }); }
  // squares follow the view at most four times a second (and again once loads land or a pinch settles)
  function tilesTick(t) {
    if (!TL.length) return;
    if (zoom !== tZoom) { tZoom = zoom; tZoomAt = t; tileFade(); }
    const key = Q.x.toFixed(5) + Q.y.toFixed(5) + Q.z.toFixed(5) + Q.w.toFixed(5) + '|' + zoom.toFixed(4) + '|' + W + 'x' + H + '@' + dpr;
    if (key === tView && !tDirty) return;
    if (t - tAt >= 250) { tAt = t; tView = key; tDirty = false; tilesRun(t); return; }
    if (!tTimer) tTimer = setTimeout(() => { tTimer = 0; need = Math.max(need, 2); kick(); }, 255 - (t - tAt));
  }
  function addTiles(def) {
    const bb = def.bounds || [-180, -85.0511, 180, 85.0511], box = [bb[0], bb[1], bb[2] < bb[0] ? bb[2] + 360 : bb[2], bb[3]];
    const Ly = {id: 't' + (TL.length + 1) + ':' + (def.id || ''), def, box, minZoom: def.minZoom || 0, maxLevel: def.maxLevel != null ? def.maxLevel : 12, visible: def.visible !== false, opacity: def.opacity != null ? def.opacity : 1, fade: 0, shown: [], gone: false};
    const recs = () => [...TREC.values()].filter(r => r.Ly === Ly);
    Ly.api = {
      id: def.id, def,
      show(b) { Ly.visible = !!b; tDirty = true; need = 2; kick(); },
      get visible() { return Ly.visible; },
      opacity(a) { Ly.opacity = a; tDirty = true; need = 2; kick(); },
      // repaint the loaded squares (all, or those filter(data) picks), for new colours or a new selection
      redraw(filter) { recs().forEach(r => { if (r.state === 'ready' && (!filter || filter(r.data))) tileImage(r, lakeCut(r, def.paint(r.data))); }); need = 2; kick(); },
      remove() { Ly.gone = true; recs().forEach(tileDrop); TL.splice(TL.indexOf(Ly), 1); need = 2; kick(); },
      stats() { const s = {}; recs().forEach(r => { s[r.state] = (s[r.state] || 0) + 1; }); s.shown = Ly.shown.length; s.levels = [...new Set(Ly.shown.map(r => r.z))].sort((a, b) => a - b); return s; }
    };
    TL.push(Ly); tDirty = true; need = 2; kick();
    return Ly.api;
  }
  // which tile layer (topmost first: the highest order, then the last added) has something under canvas client point (x, y)
  function pickTiles(clientX, clientY) {
    if (!TL.some(Ly => Ly.shown.length)) return null;
    const rc = cv.getBoundingClientRect(); spin.updateMatrixWorld(true); camera.updateMatrixWorld();
    const h = hitLL(clientX - rc.left, clientY - rc.top); if (!h) return null;
    const top = TL.map((Ly, i) => [Ly, i]).sort((a, b) => (b[0].def.order || 0) - (a[0].def.order || 0) || b[1] - a[1]).map(a => a[0]);
    for (const Ly of top) {
      if (!Ly.visible || Ly.fade < 0.3 || !Ly.def.pick) continue;
      let best = null;
      for (const r of Ly.shown) {
        const n = 2 ** r.z, fx = (h.lon + 180) / 360 * n - r.x, fy = (1 - h.my / Math.PI) / 2 * n - r.y;
        if (fx >= 0 && fx < 1 && fy >= 0 && fy < 1 && (!best || r.z > best.r.z)) best = {r, fx, fy};
      }
      if (!best) continue;
      const m = best.r.lake; // a lake cut out of the square picks nothing there
      if (m) { const s = Math.sqrt(m.length) | 0; if (m[Math.min(s - 1, best.fy * s | 0) * s + Math.min(s - 1, best.fx * s | 0)] > 127) continue; }
      const hit = Ly.def.pick(best.r.data, best.fx, best.fy);
      if (hit) return {layer: Ly.api, hit, lon: h.lon, lat: h.lat};
    }
    return null;
  }

  // highlight lines (globe-explore.js: the hovered place, the chosen one, places to compare): outline(key, rings, style) draws the rings
  // ([[lon, lat], ...]) as ribbons over the coasts and borders, style {color: [r, g, b, a], width: CSS px, order}; outline(key, null)
  // takes them away. A ring list is built into lines once and kept (by the list itself) for the next time it is shown
  const HL = new Map(), HLGEO = new WeakMap();
  const hlMat = (c, w) => new T.ShaderMaterial({uniforms: {uHW: {value: 0.0015}, uInk: {value: new T.Vector4(c[0], c[1], c[2], c[3] != null ? c[3] : 1)}}, transparent: true, depthWrite: false, depthTest: false, vertexShader: olMat.vertexShader, fragmentShader: olMat.fragmentShader});
  function outline(key, rings, style) {
    const old = HL.get(key);
    if (old) { spin.remove(old.mesh); old.mesh.material.dispose(); HL.delete(key); }
    if (rings && rings.length) {
      let geo = HLGEO.get(rings); if (!geo) { geo = ribbons(rings.map(r => ({pts: r, w: 1})), 1.0006); HLGEO.set(rings, geo); }
      const st = style || {}, mesh = new T.Mesh(geo, hlMat(st.color || [0.09, 0.15, 0.23, 1], st.width || 2));
      mesh.renderOrder = 3.5 + (st.order || 0) * 0.01; mesh.frustumCulled = false; spin.add(mesh);
      HL.set(key, {mesh, width: st.width || 2}); hlWidth();
    }
    need = 2; kick();
  }
  let hlK = 1;
  function hlWidth() { HL.forEach(h => { h.mesh.material.uniforms.uHW.value = h.width / 2 / hlK; }); }

  // labels for the biggest emitters, plus the selected one
  const TOP = box ? [...cols].sort((a, b) => b.em - a.em).slice(0, o.topLabels != null ? o.topLabels : 8) : [];
  TOP.forEach(c => { c.lab = document.createElement('span'); c.lab.className = 'glab'; c.lab.textContent = (o.name || (r => r.name))(c.r); box.appendChild(c.lab); });
  const selLab = box ? document.createElement('span') : null; if (selLab) { selLab.className = 'glab sel'; box.appendChild(selLab); }

  // view, camera, interaction
  const OMEGA = 4.5 * Math.PI / 180;
  let theta = o.theta != null ? o.theta : -Math.PI / 2 - 12 * Math.PI / 180, W = 0, H = 0, rPx = 1, plR = 1, zoom = 1, labMin = 40, labMax = 1e9, paused = o.paused != null ? o.paused : reduce, pinned = null, drag = null, raf = 0, last = 0, inView = true, frames = 0, riseAt = 0, hold = false;
  const gaps = [];
  // pixels a page pixel for a saved picture or clip: 1 to 4, and no more than about 16 million pixels in all (as phones draw)
  const sharpest = d => Math.max(1, Math.min(4, d, Math.sqrt(16e6 / Math.max(1, (stage.clientWidth || 1) * (stage.clientHeight || 1)))));
  function resize() {
    W = stage.clientWidth; H = stage.clientHeight; if (!W || !H) return;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    place();
  }
  // where the globe sits and how big it is; zoom comes from a pinch, the wheel or the page's buttons
  function place() {
    if (!W || !H) return;
    const pl = o.place ? o.place(W, H) : {r: Math.min(W, H) * 0.42, cx: W / 2, cy: H / 2};
    plR = pl.r; rPx = pl.r * zoom; labMin = pl.labMin != null ? pl.labMin : 40; labMax = pl.labMax != null ? pl.labMax : W - 40;
    let alpha = Math.atan(rPx / (H / 2) * TANH); tanC = TANH;
    if (1 / Math.sin(alpha) < DMIN) { alpha = Math.asin(1 / DMIN); tanC = Math.tan(alpha) * (H / 2) / rPx; }
    camera.fov = 2 * Math.atan(tanC) * 180 / Math.PI; camera.position.set(0, 0, 1 / Math.sin(alpha)); camera.aspect = W / H;
    camera.near = Math.max(0.0002, (1 / Math.sin(alpha) - 1) * 0.5); // deep zoom puts the camera very close to the surface
    camera.setViewOffset(W, H, W / 2 - pl.cx, H / 2 - pl.cy, W, H); camera.updateProjectionMatrix();
    // line widths: px per globe unit where the view meets the globe. Zoomed in, the camera is close and that is far more than rPx
    // (the globe's radius on screen: 4.6 times at 8x), so lines sized by rPx grew thick; sized by this they keep their width
    const lineK = Math.max(rPx, 0.8 * H / (2 * tanC) / (camera.position.z - 1));
    // country lines widen from about 1.1 to 2.6 px as you zoom in, so they stand out from municipal borders
    olMat.uniforms.uHW.value = (0.55 + 0.75 * Math.max(0, Math.min(1, (zoom - 1.5) / 2.5))) / lineK;
    hlK = lineK; hlWidth();
    { const k = riverK(zoom); rvMat.uniforms.uHW.value = 0.5 * Math.max(k, 0.8) / lineK; rvMat.uniforms.uA.value = riverA(zoom) * Math.min(1, 0.9 * k / 0.8); } showWater();
    // the glow and the rim show only at the globe's edge: once the globe fills the view, skip them (two passes over every pixel)
    const edge = Math.max(Math.hypot(pl.cx, pl.cy), Math.hypot(W - pl.cx, pl.cy), Math.hypot(pl.cx, H - pl.cy), Math.hypot(W - pl.cx, H - pl.cy)) > rPx * 0.995;
    glow.visible = rim.visible = edge;
    earthShine();
    const px = H * dpr / (2 * tanC), sk = zoom > SPRMAX ? Math.pow(SPRMAX, 1 - SPRZ) / zoom : Math.pow(zoom, -SPRZ);
    flameMat.uniforms.uPx.value = px * sk; flameMat.uniforms.uAsp.value = W / H; flameMat.uniforms.uR.value = rPx / (H / 2); smokeMat.uniforms.uPx.value = px * sk; litMat.uniforms.uPx.value = px * sk; starMat.uniforms.uDpr.value = dpr;
    zk = Math.pow(zoom, 0.4);
    MK.forEach(m => { const u = m.mat.uniforms; m.zk = Math.pow(Math.min(zoom, m.zmax), m.zp); u.uDpr.value = dpr; u.uZk.value = m.zk; if (m.U) { u.uAsp.value = W / H; u.uR.value = rPx / (H / 2); u.uVP.value.set(W, H); } else if (m.D) m.fade(); else u.uVP.value.set(W, H); });
    ringMat.uniforms.uDpr.value = dpr; ringMat.uniforms.uZk.value = ringHit ? ringHit.layer.zk : zk; ringMat.uniforms.uVP.value.set(W, H);
    need = 2; kick();
  }
  // orientation is a quaternion; natural turning is a fixed tilt plus a spin about the poles. A drag keeps north up (turnUp)
  const PHI0 = 0.3, Q = new T.Quaternion(), qa = new T.Quaternion(), qb = new T.Quaternion(), AX = new T.Vector3(1, 0, 0), AY = new T.Vector3(0, 1, 0);
  let mode = 'natural', free = null, back = null, zGoal = null;
  const natural = (th, out) => out.setFromAxisAngle(AX, PHI0).multiply(qb.setFromAxisAngle(AY, th));
  const cruise = () => OMEGA * (S.amount === 'calm' ? 0.75 : 1) / Math.max(1, zoom);
  // turn by a drag of (dx, dy) screen px, keeping north up: across spins the globe about its poles, up and down tilts it towards
  // a pole, never beyond LMAX, so it never ends up at an angle. (A free trackball let circling drags and twists roll it sideways.)
  const LMAX = 82 * D2R, nY = new T.Vector3();
  function turnUp(dx, dy) {
    if (dx) Q.multiply(qa.setFromAxisAngle(AY, dx / rPx));
    if (dy) Q.premultiply(qa.setFromAxisAngle(AX, dy / rPx));
    nY.set(0, 1, 0).applyQuaternion(Q); const lat = Math.atan2(nY.z, nY.y);
    if (Math.abs(lat) > LMAX) Q.premultiply(qa.setFromAxisAngle(AX, Math.sign(lat) * LMAX - lat));
    Q.normalize();
  }
  natural(theta, Q);
  const goFree = () => { if (mode === 'natural') { mode = 'free'; if (on.free) on.free(true); } };
  function resetTurning() {
    const vL = new T.Vector3(0, 0, 1).applyQuaternion(Q.clone().conjugate()), th = -Math.atan2(vL.x, vL.z);
    back = {u: reduce ? 1 : 0, q0: Q.clone(), q1: natural(th, new T.Quaternion()), th, z0: zoom, z1: 1}; free = null; zGoal = null; hold = false; if (on.free) on.free(false); need = 2; kick();
  }
  // turn to face a place (and zoom), then hold still there
  // How far from the middle of the view, in px, a point `theta` radians round the globe from it sits at zoom z, in place()'s
  // perspective (zoomed in, the camera comes close, so the middle is drawn far larger than rPx says); globe-explore.js fits
  // places with it. Past the horizon it is the globe's edge.
  function spanAt(theta, z) {
    if (!H) return 0;
    const r = plR * z; let alpha = Math.atan(r / (H / 2) * TANH), tc = TANH;
    if (1 / Math.sin(alpha) < DMIN) { alpha = Math.asin(1 / DMIN); tc = Math.tan(alpha) * (H / 2) / r; }
    const D = 1 / Math.sin(alpha), t = Math.min(theta, Math.acos(1 / D));
    return Math.sin(t) / (D - Math.cos(t)) / tc * H / 2;
  }
  function flyTo(lon, lat, z) {
    const ph = (lon + 180) * D2R, q1 = new T.Quaternion().setFromAxisAngle(AX, lat * D2R).multiply(new T.Quaternion().setFromAxisAngle(AY, Math.PI / 2 - ph));
    back = {u: reduce ? 1 : 0, q0: Q.clone(), q1, th: null, z0: zoom, z1: z != null ? Math.max(ZMIN, Math.min(ZMAX, z)) : zoom, hold: true}; free = null; zGoal = null; goFree(); need = 2; kick();
  }
  // the view as it is (getView) and back to it (setView), for the page's Back button
  const getView = () => ({q: Q.toArray(), zoom});
  function setView(v, instant) {
    if (!v || !v.q) return;
    back = {u: reduce || instant ? 1 : 0, q0: Q.clone(), q1: new T.Quaternion().fromArray(v.q), th: null, z0: zoom, z1: Math.max(ZMIN, Math.min(ZMAX, v.zoom || zoom)), hold: true}; free = null; zGoal = null; goFree(); need = 2; kick();
  }
  function facing(c) { return v3.copy(c.n).applyQuaternion(Q).z; }
  function updateCols(dt, live) {
    cols.forEach(c => {
      c.f = facing(c);
      if (c.f > 0.22) c.t = 1; else if (c.f < -0.25) c.t = 0;
      const goal = c.t;
      if (live) {
        if (goal > c.h) { if (c.wait > 0) c.wait -= dt; else c.h = Math.min(1, c.h + dt / 1.4); }
        else if (goal < c.h) c.h = Math.max(0, c.h - dt / 0.8);
      }
      c.ez = ease(c.h);
    });
  }
  let lastFacing = 0, facingId = '';
  function readout(now) {
    if (pinned || !on.facing) return;
    if (now - lastFacing < 350) return; lastFacing = now;
    let best = null; for (const c of cols) if (c.em >= 50000 && (!best || c.f > best.f)) best = c;
    if (!best || best.r.id === facingId) return; facingId = best.r.id;
    on.facing(best.r);
  }
  function select(c) {
    if (typeof c === 'string') c = byId.get(c) || null;
    pinned = c; facingId = '';
    if (!c) { if (selLab) selLab.style.opacity = 0; if (on.select) on.select(null); readout(1e12); need = 2; kick(); return; }
    if (selLab) selLab.textContent = (o.name || (r => r.name))(c.r);
    if (on.select) on.select(c.r);
    need = 2; kick();
  }
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  function pickCountry(ev) {
    const rc = cv.getBoundingClientRect();
    ndc.set((ev.clientX - rc.left) / rc.width * 2 - 1, -(ev.clientY - rc.top) / rc.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const g = ray.intersectObject(earth, false)[0];
    if (!g) return null;
    const p = spin.worldToLocal(g.point.clone()).normalize();
    let best = null, bd = Math.cos(5 * Math.PI / 180 / Math.sqrt(zoom));
    for (const c of cols) { const d = c.n.dot(p); if (d > bd) { bd = d; best = c; } }
    return best;
  }
  function tap(ev) {
    const hit = pickMarker(ev.clientX, ev.clientY);
    if (hit) { if (on.marker) on.marker(hit, ev); return; }
    if (on.marker) on.marker(null, ev);
    if (on.tap && on.tap(ev) !== false) return;
    const th = on.tile ? pickTiles(ev.clientX, ev.clientY) : null;
    if (th && on.tile(th, ev) !== false) return;
    const c = pickCountry(ev); if (c) select(c);
  }
  const pts = new Map(); let gest = null;
  const two = () => { const [a, b] = [...pts.values()]; return {mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x)}; };
  const setZoom = z => { z = Math.max(ZMIN, Math.min(ZMAX, z)); if (z !== zoom) { zoom = z; goFree(); place(); if (on.zoom) on.zoom(zoom); } };
  // ease to zoom x f (the wheel, the zoom buttons), never more than 1.6x ahead of the zoom on screen, so a burst of wheel
  // events (some mice send several per click) cannot throw the view from the whole earth to a single town
  const zoomSmooth = f => { if (reduce) { setZoom(zoom * f); return; } const g = Math.max(zoom / 1.6, Math.min(zoom * 1.6, (zGoal || zoom) * f)); zGoal = Math.max(ZMIN, Math.min(ZMAX, g)); back = null; need = 2; kick(); };
  cv.addEventListener('pointerdown', e => {
    pts.set(e.pointerId, {x: e.clientX, y: e.clientY}); try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    back = null; free = null;
    if (pts.size === 1) drag = {x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, vx: 0, vy: 0, tx: 0, ty: 0};
    else if (pts.size === 2) { gest = two(); if (drag) drag.moved = 99; }
    if (on.hover) on.hover(null);
    kick();
  });
  let hoverAt = 0;
  cv.addEventListener('pointermove', e => {
    const q = pts.get(e.pointerId);
    if (!q) {
      // hover: only for a mouse or pen, not touch
      if (on.hover && e.pointerType !== 'touch') { const now = performance.now(); if (now - hoverAt > 40) { hoverAt = now; const hit = pickMarker(e.clientX, e.clientY), th = hit || !on.tile ? null : pickTiles(e.clientX, e.clientY); cv.style.cursor = hit || th ? 'pointer' : ''; on.hover(hit, e.clientX, e.clientY, th); } }
      return;
    }
    q.x = e.clientX; q.y = e.clientY;
    // two fingers: move together to turn, pinch to zoom (a twist no longer turns it sideways: north stays up)
    if (gest && pts.size >= 2) {
      const g = two();
      turnUp(g.mx - gest.mx, g.my - gest.my);
      if (gest.d > 12 && g.d > 12) { zGoal = null; setZoom(zoom * g.d / gest.d); }
      gest = g; goFree(); hold = true; need = 2; kick(); return;
    }
    if (!drag) return;
    const now = performance.now(), dx = e.clientX - drag.x, dy = e.clientY - drag.y, ms = Math.max(8, now - drag.t);
    drag.x = e.clientX; drag.y = e.clientY; drag.t = now; drag.tx += dx; drag.ty += dy; drag.moved += Math.abs(dx) + Math.abs(dy);
    const k = Math.min(1, ms / 60); drag.vx += (dx / ms * 1000 - drag.vx) * k; drag.vy += (dy / ms * 1000 - drag.vy) * k;
    if (drag.moved < 6) return;
    goFree(); hold = true;
    turnUp(dx, dy);
    need = 2; kick();
  });
  // let go: a flick glides on and slows to a stop; then the globe holds still where it was left (Reset view sets it turning again)
  const end = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (gest) {
      if (pts.size >= 2) { gest = two(); return; }
      gest = null;
      if (pts.size === 1) { const [q] = [...pts.values()]; drag = {x: q.x, y: q.y, t: performance.now(), moved: 99, vx: 0, vy: 0, tx: 0, ty: 0}; }
      else drag = null;
      need = 2; kick(); return;
    }
    if (!drag || pts.size) return;
    if (drag.moved < 6) { if (e.type === 'pointerup') tap(e); }
    else {
      const sp = performance.now() - drag.t > 120 ? 0 : Math.hypot(drag.vx, drag.vy), k = Math.min(1, 2000 / Math.max(1, sp));
      hold = true; free = sp > 40 && !reduce ? {vx: drag.vx * k, vy: drag.vy * k} : null;
    }
    drag = null; need = 2; kick();
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerleave', () => { if (on.hover && !pts.size) on.hover(null); });
  // wheel: a trackpad pinch arrives as ctrl+wheel; a plain wheel zooms only when the page asks for it (so it can still scroll)
  // A wheel click reports about 100 px in most browsers, 3 lines in Firefox, and far more with some mice and settings: each
  // event counts as at most one click (about 1.2x), a trackpad's small steps as themselves
  cv.addEventListener('wheel', e => {
    if (!e.ctrlKey && WHEEL !== 'always') return; e.preventDefault();
    const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 100 : 1), lim = e.ctrlKey ? 25 : 100;
    zoomSmooth(Math.exp(-Math.max(-lim, Math.min(lim, px)) * (e.ctrlKey ? 0.01 : 0.0018)));
  }, {passive: false});
  if (o.keys !== false) cv.addEventListener('keydown', e => {
    const st = 0.09 / Math.max(1, zoom), K = {ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0]}[e.key];
    if (K) { e.preventDefault(); back = null; goFree(); hold = true; free = null; turnUp(K[1] * st * rPx, K[0] * st * rPx); need = 2; kick(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomSmooth(1.25); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomSmooth(1 / 1.25); }
  });

  // kick() from inside a frame (place() on a zoom step or a resolution step-down) must not start a second loop:
  // a second loop doubled the drawing and, with negative time steps, ran animations backwards
  let inFrame = false;
  // A clip being saved (clip.js): the page's own loop waits, and film.shoot draws each frame at the clip's orientation, zoom and time
  let film = null;
  function frame(t) {
    raf = 0;
    if (film && !film.now) return;
    inFrame = true;
    const raw = t - last, dt = Math.max(0, Math.min(0.05, raw / 1000)); last = t; frames++;
    if (frames === 2) riseAt = t + 600;
    const live = film ? true : !paused && frames > 2 && t > riseAt;
    const run = !paused && !drag && !pinned && !hold;
    if (film) {
      const f = film.now; Q.fromArray(f.q);
      if (f.zoom != null && f.zoom !== zoom) { zoom = Math.max(ZMIN, Math.min(ZMAX, f.zoom)); place(); if (on.zoom) on.zoom(zoom); }
    }
    else if (back) {
      back.u = Math.min(1, back.u + dt / 1.3); const e = ease(back.u);
      Q.copy(back.q0).slerp(back.q1, e);
      if (back.z1 !== back.z0) { zoom = Math.max(ZMIN, Math.min(ZMAX, back.z0 + (back.z1 - back.z0) * e)); place(); if (on.zoom) on.zoom(zoom); }
      if (back.u >= 1) { if (back.hold) { hold = true; } else { theta = back.th; mode = 'natural'; } back = null; }
    }
    else if (mode === 'natural') { if (run) theta -= cruise() * dt; natural(theta, Q); }
    else if (free && !drag) { turnUp(free.vx * dt, free.vy * dt); const k = Math.exp(-dt / 0.32); free.vx *= k; free.vy *= k; if (Math.hypot(free.vx, free.vy) < 6) free = null; }
    if (zGoal != null && !back && !film) { const r = zGoal / zoom; if (Math.abs(r - 1) < 0.002) { setZoom(zGoal); zGoal = null; } else setZoom(zoom * Math.pow(r, 1 - Math.exp(-dt / 0.09))); }
    spin.quaternion.copy(Q);
    if (frames === 3) cols.forEach(c => { const f = facing(c); c.wait = f > 0.22 ? 0.2 + (1 - f) * 1.6 : 0; });
    updateCols(dt, live || reduce);
    if (live) stepParticles(dt);
    flush(); updFlames(dt);
    starMat.uniforms.uT.value = t / 1000; if (!paused || film) flameMat.uniforms.uT.value = t / 1000;
    scene.updateMatrixWorld();
    tilesTick(t); outlineTick(t);
    sortUpright();
    renderer.render(scene, camera);
    // labels
    TOP.forEach(c => label(c.lab, c, c !== pinned && c.f > 0.3 && c.ez > 0.6));
    if (selLab) label(selLab, pinned, !!pinned && pinned.f > 0.05 && pinned.ez > 0.5);
    readout(t);
    if (on.frame) on.frame(t);
    // keep frames smooth: step the resolution down if draws are slow
    if (live && !film && frames > 90 && raw < 250) { gaps.push(raw); if (gaps.length >= 60) { gaps.sort((a, b) => a - b); const med = gaps[30]; gaps.length = 0; if (med > 24 && dpr > 1.5) { dpr = 1.5; resize(); } } }
    if (need > 0) need--;
    inFrame = false;
    if (!film && !asleep && !raf && inView && !document.hidden && (!paused || drag || back || free || zGoal != null || need > 0 || (reduce && frames < 3))) raf = requestAnimationFrame(frame);
  }
  function project(v, lift) {
    v3.copy(v).multiplyScalar(lift || 1.012).applyMatrix4(spin.matrixWorld);
    const front = v4.subVectors(camera.position, v3).dot(v3) > 0;
    v3.project(camera);
    return {x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H, front};
  }
  function label(el, c, vis) {
    if (vis) {
      const p = project(c.n);
      if (!p.front || p.x < labMin || p.x > labMax || p.y < 34 || p.y > H - 20) vis = false;
      else el.style.transform = `translate(${Math.max(56, Math.min(W - 56, p.x)).toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-115%)`;
    }
    if (el._vis !== vis) { el._vis = vis; el.style.opacity = vis ? 1 : 0; }
  }
  // asleep (sleep(true)): the page shows the flat map in the globe's place, so the globe draws nothing until it wakes
  let asleep = false;
  function kick() { if (!film && !asleep && !raf && !inFrame && inView && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  new IntersectionObserver(es => { inView = es[0].isIntersecting; kick(); }, {threshold: 0.02}).observe(o.observe || stage);
  document.addEventListener('visibilitychange', kick);
  const ro = new ResizeObserver(resize); ro.observe(stage);
  if (look) setLook(look, true);
  resize();
  if (on.ready) on.ready();
  if (o.water && typeof o.water === 'object') addWater(o.water, true);
  else if (o.water) fetch(o.water).then(r => r.ok ? r.json() : null).then(p => addWater(p)).catch(() => {});

  return {
    T, scene, spin, camera, renderer, ll, cols, byId,
    // call after changing o.settings: 'fire', 'fstyle', 'smoke', 'litter', 'amount' or 'water'
    refresh(k) {
      if (k === 'water') { paintWater(); showWater(); lakesChanged(); }
      if (k === 'fire' && !S.fire) SMOKE.list.length = 0;
      if (k === 'fstyle') setFireStyle();
      if (k === 'smoke') { SMOKE.list.length = 0; setSmokeStyle(); }
      if (k === 'litter' && !S.litter) LIT.list.length = 0;
      need = 2; kick();
    },
    pause(b) { paused = b == null ? !paused : !!b; need = 2; kick(); return paused; },
    get paused() { return paused; },
    get zoom() { return zoom; },
    get turning() { return mode !== 'natural' || !!back; },
    resetTurning, flyTo, select, setZoom, zoomBy: f => zoomSmooth(f), kick, relayout: place,
    // repaint the land (fill(id) -> css colour, or null for the usual greens)
    repaint(fill) { curFill = fill; paintWater(); need = 2; kick(); },
    setLook,
    // how much of the coast and border lines shows (0-1; 1 is the look's own strength): the municipal pages fade them out close in,
    // where the municipal areas draw their own coasts and borders
    inkFade(k) { k = Math.max(0, Math.min(1, k)); if (k === inkK) return; inkK = k; inkU.value.w = inkA * k; need = 2; kick(); },
    markerTexture, addMarkers, highlight, pickMarker, project,
    addTiles, pickTiles, outline, getView, setView,
    // Saved clips (clip.js): begin({dpr}) stops the page's loop (and draws sharper, for a big clip); shoot({q, zoom, t, dt}) draws one
    // frame at orientation q (getView's), zoom, time t (ms) and step dt (s), with its marks (on.frame); loading() says map squares are
    // still on their way (shoot the frame again once they land); end() puts the view back and starts the loop again.
    film: {
      begin(f) {
        if (film) return;
        film = {now: null, view: {q: Q.toArray(), zoom}, dpr, t: last};
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        const d = f && f.dpr ? sharpest(f.dpr) : dpr;
        if (d !== dpr) { dpr = d; resize(); }
      },
      shoot(f) {
        if (!film) return null;
        film.now = f; tAt = -1e9; outAt = -1e9; last = f.t - (f.dt || 1 / 30) * 1000;
        try { frame(f.t); } finally { film.now = null; inFrame = false; }
        return cv;
      },
      loading: () => tJobs > 0 || outJobs > 0 || (outIndex instanceof Promise),
      end() {
        if (!film) return;
        const v = film.view, d = film.dpr; film = null;
        Q.fromArray(v.q); spin.quaternion.copy(Q);
        if (zoom !== v.zoom) { zoom = v.zoom; if (on.zoom) on.zoom(zoom); }
        if (d !== dpr) { dpr = d; resize(); } else place();
        tAt = -1e9; tDirty = true; need = 2; kick();
      },
      get on() { return !!film; },
    },
    // A still picture of the globe as it is now, read back at once (a WebGL canvas cannot be read later), drawn at d pixels a page
    // pixel: Save and download's Resolution (savepanel.js), at least 2 so a picture is sharp even when the page has stepped its own
    // sharpness down to keep turning smooth. The page's own sharpness comes back straight after.
    still(d) {
      const old = dpr, k = sharpest(d || Math.max(2, old));
      try {
        if (k !== dpr) { dpr = k; resize(); }
        scene.updateMatrixWorld(); renderer.render(scene, camera);
        return cv.toDataURL('image/png');
      } catch (e) { return null; }
      finally { if (dpr !== old) { dpr = old; resize(); } need = 2; kick(); }
    },
    get radius() { return rPx; },
    // Asleep while the flat map shows in its place (the Maps tab and the globe are one view, mapglobe.js): no frames are drawn
    // until it wakes. Saved clips and the morph's pictures still draw frames through film.
    sleep(b) { asleep = !!b; if (asleep) { if (raf) { cancelAnimationFrame(raf); raf = 0; } } else { need = 2; kick(); } },
    get asleep() { return asleep; },
    // The camera at zoom z, for the morph between the globe and the flat map (globe-morph.js): f, the lens's focal length in px;
    // D, the camera's distance from the globe's middle in globe radii; cx, cy, where the globe's middle sits on the canvas; W, H.
    // The globe's middle is then drawn D - 1 globe radii from the camera, at f / (D - 1) px a radian.
    lens(z) {
      z = z == null ? zoom : Math.max(ZMIN, Math.min(ZMAX, z));
      const pl = o.place ? o.place(W, H) : {r: Math.min(W, H) * 0.42, cx: W / 2, cy: H / 2}, r = pl.r * z;
      let alpha = Math.atan(r / (H / 2) * TANH), tc = TANH;
      if (1 / Math.sin(alpha) < DMIN) { alpha = Math.asin(1 / DMIN); tc = Math.tan(alpha) * (H / 2) / r; }
      return {f: H / 2 / tc, D: 1 / Math.sin(alpha), cx: pl.cx, cy: pl.cy, W, H, zoom: z};
    },
    zoomLimits: () => ({min: ZMIN, max: ZMAX}),
    // measures the stage again now, as when it has just been shown (its observer only answers before the next paint)
    measure() { if (stage.clientWidth !== W || stage.clientHeight !== H) resize(); },
    // the turn that faces (lon, lat) with north up, as flyTo turns the globe, as getView's q
    facing(lon, lat) { const ph = (lon + 180) * D2R; return new T.Quaternion().setFromAxisAngle(AX, lat * D2R).multiply(new T.Quaternion().setFromAxisAngle(AY, Math.PI / 2 - ph)).toArray(); },
    // the turn of the globe turning by itself (Reset view) with lon in the middle: it leans PHI0 towards you, north up
    natural(lon) { return natural(Math.PI / 2 - (lon + 180) * D2R, new T.Quaternion()).toArray(); },
    tilt: PHI0 / D2R,
    // the view at once, with no flight (the morph's last picture becomes the globe): q (getView's) and zoom; turning: the
    // globe carries on turning from there, as after Reset view, else it holds still
    put(q, z, turning) {
      Q.fromArray(q); spin.quaternion.copy(Q); back = null; free = null; zGoal = null;
      if (z != null) { z = Math.max(ZMIN, Math.min(ZMAX, z)); if (z !== zoom) { zoom = z; place(); if (on.zoom) on.zoom(zoom); } }
      if (turning) { const vL = new T.Vector3(0, 0, 1).applyQuaternion(Q.clone().conjugate()); theta = -Math.atan2(vL.x, vL.z); mode = 'natural'; hold = false; if (on.free) on.free(false); }
      else { goFree(); hold = true; }
      need = 2; kick();
    },
    // the place in the middle of the view, {lon, lat}, from a view's q (getView's), or the view now
    middle(q) { const v = new T.Vector3(0, 0, 1).applyQuaternion(new T.Quaternion().fromArray(q || Q.toArray()).conjugate()); let lon = Math.atan2(v.z, -v.x) / D2R - 180; if (lon < -180) lon += 360; return {lon, lat: Math.asin(Math.max(-1, Math.min(1, v.y))) / D2R}; },
    // the globe's painted picture (plate carree: the land's colours, the sea and its relief), for the morph's far side
    get picture() { return paint.map; },
    get scale() { return spanAt(1e-4, zoom) / 1e-4; }, spanAt,
    // what is under client point (x, y): {lon, lat} (lonLatAt), and the country there by the 0.25 degree grid (countryAt: {id, lon, lat}), or null off the globe
    lonLatAt(x, y) { const rc = cv.getBoundingClientRect(); spin.updateMatrixWorld(true); camera.updateMatrixWorld(); const h = hitLL(x - rc.left, y - rc.top); return h ? {lon: h.lon, lat: h.lat} : null; },
    countryAt(x, y) { const h = this.lonLatAt(x, y); if (!h) return null; const k = MG.at(h.lon, h.lat), f = k && o.geo.features[k - 1]; return {id: f ? f.properties.id : null, lon: h.lon, lat: h.lat}; },
    // canvas px of a place, or null on the far side
    toScreen: projLL,
    // countries under the view, by the coarse outline: an n x n grid of screen points (default 7) -> [{id, n (points), d (px from the
    // middle), pts (the points, canvas px)}], nearest the middle first. Unlike a country's label point, this finds big countries
    // whose middle is off screen. solid: only points whose grid square matches at least three of its four neighbours, since the
    // grid's smoothed edges give the squares along a border a blend of two countries' numbers, which can be a third country's
    inView(n, solid) {
      n = n || 7; spin.updateMatrixWorld(true); camera.updateMatrixWorld();
      const out = new Map();
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = W * (i + 0.5) / n, y = H * (j + 0.5) / n, h = hitLL(x, y); if (!h) continue;
        const k = MG.at(h.lon, h.lat), f = k && o.geo.features[k - 1], id = f && f.properties.id; if (!id) continue;
        if (solid) { let same = 0; for (const [a, b] of NEAR4) if (MG.at(h.lon + a, Math.max(-90, Math.min(90, h.lat + b))) === k) same++; if (same < 3) continue; }
        const d = Math.hypot(x - W / 2, y - H / 2), e = out.get(id);
        if (e) { e.n++; e.d = Math.min(e.d, d); e.pts.push([x, y]); } else out.set(id, {id, n: 1, d, pts: [[x, y]]});
      }
      return [...out.values()].sort((a, b) => a.d - b.d);
    }
  };
}

/* ---------- litter flying off the globe and across the screen (litter slider above about x4) ----------
   burst({canvas, img (litter atlas image), settings, reduce}) -> {on(), add(x, y, dx, dy, size, sprite, rot, vr), clear()}.
   Pass add as mount's on.escape. The canvas is a fixed full-screen layer above the page with pointer-events none. */
function burst(o) {
  const cv = o.canvas, ctx = cv.getContext('2d'), items = [], S = o.settings || {}, IMG = o.img;
  const reduce = o.reduce != null ? o.reduce : matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LI = () => mult(S.litI);
  let W = 0, H = 0, dpr = 1, raf = 0, last = 0, clock = 0;
  const resize = () => { W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
  function frame(t) {
    raf = 0; const dt = Math.min(0.05, (t - last) / 1000); last = t; clock += dt;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    const ok = IMG && IMG.complete && IMG.naturalWidth;
    for (let i = items.length - 1; i >= 0; i--) {
      const p = items[i]; p.age += dt;
      p.vx += Math.sin(clock * 1.1 + p.ph) * 45 * dt; p.vy += Math.cos(clock * 0.9 + p.ph * 1.7) * 45 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.s = Math.min(p.s1, p.s + p.gs * dt);
      if (p.x < -140 || p.x > W + 140 || p.y < -140 || p.y > H + 140 || p.age > 16) { items[i] = items[items.length - 1]; items.pop(); continue; }
      if (!ok) continue;
      const c = Math.cos(p.rot) * dpr, sn = Math.sin(p.rot) * dpr;
      ctx.globalAlpha = 0.95; ctx.setTransform(c, sn, -sn, c, p.x * dpr, p.y * dpr);
      ctx.drawImage(IMG, (p.idx % 4) * 128, (p.idx >> 2) * 128, 128, 128, -p.s / 2, -p.s / 2, p.s, p.s);
    }
    ctx.globalAlpha = 1;
    if (items.length && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf && items.length && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  addEventListener('resize', resize); document.addEventListener('visibilitychange', kick); resize();
  const B = {
    on: () => !reduce && S.litter !== false && LI() > 4,
    clear() { items.length = 0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); },
    // a piece leaving the globe at screen point x, y, heading away from the globe's centre (dx, dy), s px across
    add(x, y, dx, dy, s, idx, rot, vr) {
      if (!B.on() || items.length >= 700) return false;
      const d = Math.hypot(dx, dy) || 1, sp = rnd(90, 300) * Math.pow(LI() / 4, 0.3);
      items.push({x, y, vx: dx / d * sp + rnd(-40, 40), vy: dy / d * sp + rnd(-40, 40), s: Math.max(5, s), s1: rnd(30, 72) * SPR_K[idx], gs: rnd(8, 24), idx, rot, vr: vr || rnd(-5, 5), ph: rnd(0, 6.283), age: 0});
      kick(); return true;
    }
  };
  return B;
}

window.SPOTGlobe = {mount, burst, mult, FIRE, FIRE_KEYS, SMOKE_ST, SPR_K, SPR_P, pickSpr, tongue, drawFlames, spike, iconPath, paintEarth, idGrid, decodeWater, WATER_TIERS, riverK, rnd, ease, TAU, D2R};
})();
