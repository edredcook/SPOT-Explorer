'use strict';
// The flat map rolling up into the globe and the globe flattening into the map (globe-morph.js; Ed, 16 Dec 2026: the Maps
// tab and the globe "merge seamlessly from one to the other"). The first and last frames of the bend must be exactly the
// flat map and the globe as the page draws them, or the swap at either end would jump.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const M = require(path.join(root, 'web/globe-morph.js'));

const D2R = Math.PI / 180;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
// the flat map as the Maps tab draws it, and the globe as globe-core.js does
const flat = {scale: 260, lam: 20 * D2R, v0: M.merc(10 * D2R), cx: 480, cy: 300, W: 960, H: 600};
const globe = {f: 1400, D: 6.2, lam: 35 * D2R, phi: 25 * D2R, cx: 480, cy: 320, W: 960, H: 640};
const places = [[0, 0], [20, 10], [35, 25], [-70, -33], [139.7, 35.7], [3.4, 6.5], [100, -60], [-150, 70]];

test('the first frame is the flat map exactly (Web Mercator, as the Maps tab draws it)', () => {
  const m = M.frameAt(0, flat, globe);
  assert.equal(m.k, 0);
  for (const [lon, lat] of places) {
    const p = M.sheetPoint(m, lon * D2R, lat * D2R);
    near(p.x, flat.cx + flat.scale * M.wrap(lon * D2R - flat.lam), 1e-6, `x of ${lon},${lat}`);
    near(p.y, flat.cy - flat.scale * (M.merc(lat * D2R) - flat.v0), 1e-6, `y of ${lon},${lat}`);
  }
});

test('the last frame is the globe exactly (a sphere seen through the globe\'s lens, its place facing you)', () => {
  const m = M.frameAt(1, flat, globe);
  assert.equal(m.k, 1);
  const {f, D, lam, phi} = globe;
  for (const [lon, lat] of places) {
    const u = lon * D2R - lam, la = lat * D2R;
    const S = [Math.cos(la) * Math.sin(u), Math.sin(la), Math.cos(la) * Math.cos(u)];
    const N = [S[0], S[1] * Math.cos(phi) - S[2] * Math.sin(phi), S[1] * Math.sin(phi) + S[2] * Math.cos(phi)];
    if (N[2] <= 0) continue;  // round the back
    const p = M.sheetPoint(m, lon * D2R, la);
    near(p.x, globe.cx + f * N[0] / (D - N[2]), 1e-6, `x of ${lon},${lat}`);
    near(p.y, globe.cy - f * N[1] / (D - N[2]), 1e-6, `y of ${lon},${lat}`);
  }
  // the place facing you is in the globe's middle
  const mid = M.sheetPoint(m, lam, phi);
  near(mid.x, globe.cx, 1e-6, 'middle x'); near(mid.y, globe.cy, 1e-6, 'middle y');
});

test('in between, the sheet bends a little at a time and stays on screen', () => {
  let last = -1;
  for (let i = 1; i < 20; i++) {
    const m = M.frameAt(i / 20, flat, globe);
    assert.ok(m.k > last && m.k < 1, `bend grows at ${i / 20}`);
    last = m.k;
    const p = M.sheetPoint(m, m.lam, m.phi);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && p.depth > 0, `middle drawn at ${i / 20}`);
    // the middle of the sheet moves from the map's middle to the globe's
    assert.ok(p.x >= Math.min(flat.cx, globe.cx) - 1e-6 && p.x <= Math.max(flat.cx, globe.cx) + 1e-6);
  }
  // the shortest way round: a map centred near the date line rolls up onto a globe facing just across it
  const a = {...flat, lam: 175 * D2R}, b = {...globe, lam: -170 * D2R};
  near(M.wrap(M.frameAt(.5, a, b).lam - 182.5 * D2R), 0, 1e-9, 'half way across the date line');
});

test('the whole flat world is the whole globe, and close in a place keeps its size', () => {
  const whole = 300, fit = 150;
  near(M.flatScale(whole, 0, whole, fit), fit, 1e-9, 'whole globe to whole map');
  near(M.globeScale(fit, 0.4, whole, fit), whole, 1e-9, 'whole map to whole globe');
  for (const lat of [0, 0.6, -1.1]) {
    let prev = 0;
    for (const sg of [whole * 1.2, whole * 3, whole * 20, whole * 400]) {
      const sf = M.flatScale(sg, lat, whole, fit);
      assert.ok(sf > prev, 'zooming the globe in zooms the map in'); prev = sf;
      near(M.globeScale(sf, lat, whole, fit) / sg, 1, 1e-6, `globe scale back from ${sf} at ${lat}`);
    }
    // far in, the map is Web Mercator's 1 / cos(lat) bigger at the middle, so the place is the same size on both
    near(M.flatScale(whole * 1e5, lat, whole, fit) / (whole * 1e5 * Math.cos(lat)), 1, 1e-3, `close in at ${lat}`);
  }
});

test('the view eases back half way only when the map shows most of the world', () => {
  const sgOf = g => g.f / (g.D - 1);
  // close in on a place: the sheet's scale stays between the two ends, so the pictures still cover the view
  const closeFlat = {...flat, scale: 6000}, closeGlobe = {...globe, D: 1 + globe.f / 7000};
  for (let i = 0; i <= 20; i++) {
    const s = M.frameAt(i / 20, closeFlat, closeGlobe).s;
    assert.ok(s >= Math.min(closeFlat.scale, sgOf(closeGlobe)) - 1e-6, `close in at ${i / 20}`);
  }
  // the whole world: it eases back, so the sheet can be seen curling
  const worldFlat = {...flat, scale: flat.W / (2 * Math.PI) * .95}, worldGlobe = {...globe, D: 1 + globe.f / 200};
  const mid = M.frameAt(.5, worldFlat, worldGlobe).s;
  near(mid / Math.sqrt(worldFlat.scale * sgOf(worldGlobe)), 1 - .18, 1e-9, 'eases back');
});
