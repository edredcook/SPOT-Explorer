'use strict';
// The flat map rolling up into the globe, and the globe flattening into the map (Ed, 16 Dec 2026: the Maps tab and the
// globe "merge seamlessly from one to the other"). One sheet of the world, in longitude and latitude, is bent onto a
// sphere of radius s / k: k = 0 is the flat map (Web Mercator, as the Maps tab draws it), k = 1 the globe (as globe-core.js
// draws it, through the same lens). The sheet carries two pictures: the flat map as it was on the page and the globe as it
// will be (or the other way round), each laid on at the place it shows, so the first and last frames are those views
// exactly; between them the pictures blend, and the globe's own painted world fills anything neither shows. The page
// (mapglobe.js) takes the pictures, swaps the views and runs the clock; this file only draws, and its sums are tested.
(function () {
  const PI = Math.PI, TAU = 2 * PI, LIMIT = 85.051129 * PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrap = a => a - TAU * Math.floor((a + PI) / TAU);
  const merc = phi => Math.log(Math.tan(PI / 4 + clamp(phi, -LIMIT, LIMIT) / 2));
  const unmerc = y => 2 * Math.atan(Math.exp(y)) - PI / 2;
  // smooth in and out
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  // ---------- the sums (tested in tests/test_globe_morph.js) ----------
  // The ends, in the morph canvas's px (its top left is the top left of the map frame, where both the flat map and the globe
  // start):
  //   flat: {scale (px a radian), lam (the longitude in the middle, radians), v0 (the Mercator y there), cx, cy (where that
  //   middle is drawn), W, H (the flat map's size)}: the Maps tab draws (lon, lat) at x = cx + scale * (lon - lam),
  //   y = cy - scale * (merc(lat) - v0).
  //   globe: {f (the lens, px), D (camera to the globe's middle, in globe radii), lam, phi (the place facing you), cx, cy, W, H}.
  // The sheet at t (0 flat, 1 globe): its bend k, its scale s (px a radian at its middle), the longitude and latitude in
  // its middle, where that middle is drawn, and the lens.
  function frameAt(t, flat, globe, o = {}) {
    t = clamp(t, 0, 1);
    const e = ease(t), sg = globe.f / (globe.D - 1);
    // half way the view eases back a little, so the sheet can be seen curling (as in the concept, Ed 6 Dec 2026), when the
    // map shows most of the world round: closer in, the two pictures cover little more than the view, and easing back
    // would show their edges
    const most = clamp((flat.W / (flat.scale * TAU) - .5) / .4, 0, 1);
    const back = (o.back ?? .18 * most) * Math.sin(PI * e);
    const s = Math.exp(lerp(Math.log(flat.scale), Math.log(sg), e)) * (1 - back);
    const lam = flat.lam + wrap(globe.lam - flat.lam) * e;
    const phi = lerp(unmerc(flat.v0), globe.phi, e);
    return {t, k: e, w: e, s, lam, phi, v0: lerp(merc(phi), phi, e), cx: lerp(flat.cx, globe.cx, e), cy: lerp(flat.cy, globe.cy, e), f: globe.f};
  }
  // Where the sheet at frame m draws (lon, lat), in canvas px, as the vertex shader does (for tests and checks).
  function sheetPoint(m, lon, lat) {
    const u = wrap(lon - m.lam), v = lerp(merc(lat), lat, m.w);
    let X, Y, Z;
    if (m.k < 1e-4) { X = m.s * u; Y = m.s * (v - m.v0); Z = 0; }
    else {
      const r = m.s / m.k, th = m.k * u, ps = m.k * v, a = m.k * m.v0;
      const Sx = Math.cos(ps) * Math.sin(th), Sy = Math.sin(ps), Sz = Math.cos(ps) * Math.cos(th);
      const Nx = Sx, Ny = Sy * Math.cos(a) - Sz * Math.sin(a), Nz = Sy * Math.sin(a) + Sz * Math.cos(a);
      X = r * Nx; Y = r * Ny; Z = r * Nz - r;
    }
    const depth = m.f - Z;
    return {x: m.cx + m.f * X / depth, y: m.cy - m.f * Y / depth, depth};
  }
  // The globe's px a radian at its middle for a flat map's scale, and back: the whole flat world (fit, px a radian) is the
  // whole globe (whole, px a radian at zoom 1), and close in both keep the same size at the middle (the flat map is
  // 1 / cos(lat) bigger there, Web Mercator's stretch). In between the flat map stays a little further out, as in the concept.
  function flatScale(sg, lat, whole, fit) {
    const c = Math.cos(clamp(lat || 0, -LIMIT, LIMIT));
    return Math.max(fit, sg * c * Math.pow(fit / (whole * c), whole / sg));
  }
  function globeScale(sf, lat, whole, fit) {
    if (sf <= fit * 1.0001) return whole;
    let lo = whole * 1e-3, hi = Math.max(whole, sf / Math.cos(clamp(lat || 0, -LIMIT, LIMIT))) * 4;
    for (let i = 0; i < 60; i++) { const m = Math.sqrt(lo * hi); if (flatScale(m, lat, whole, fit) < sf) lo = m; else hi = m; }
    return Math.sqrt(lo * hi);
  }
  // How far round the sheet reaches, in radians from its middle, to cover the canvas at both ends (and the ease back):
  // all of the world for the whole world, a patch round the place close in, so its cells stay small on screen. A flat map
  // of the whole world can show more than once round (its ends repeat), so the sheet may run past half way round each
  // side; draw() trims it as it bends, so it never wraps past the back of the ball.
  function reach(flat, globe, Wc, Hc) {
    const sg = globe.f / (globe.D - 1), half = Math.hypot(Wc, Hc) / 2;
    const lat = unmerc(flat.v0), du = half / Math.min(flat.scale, sg * Math.cos(clamp(globe.phi, -1.4, 1.4)) || sg) * 1.6 + .08;
    const dv = half / Math.min(flat.scale / Math.cos(clamp(lat, -1.4, 1.4)), sg) * 1.6 + .08;
    return {u: Math.min(1.6 * PI, du), v: Math.min(PI / 2, dv)};
  }

  // ---------- drawing ----------
  const VS = `precision highp float;
attribute vec2 aP;
uniform float uK, uS, uLam, uV0, uW, uF, uPhi;
uniform vec2 uC, uView, uExt;
varying vec2 vLL; varying vec3 vN;
float mc(float p){p=clamp(p,-1.4844222,1.4844222);return log(tan(.78539816+.5*p));}
void main(){
  float u=aP.x*uExt.x, ph=clamp(uPhi+aP.y*uExt.y,-1.5706,1.5706), v=mix(mc(ph),ph,uW);
  vec3 P, N;
  if(uK<1e-4){P=vec3(uS*u,uS*(v-uV0),0.);N=vec3(0.,0.,1.);}
  else{float r=uS/uK,th=uK*u,ps=uK*v,a=uK*uV0;
    vec3 S=vec3(cos(ps)*sin(th),sin(ps),cos(ps)*cos(th));
    N=vec3(S.x,S.y*cos(a)-S.z*sin(a),S.y*sin(a)+S.z*cos(a));P=r*N-vec3(0.,0.,r);}
  float d=uF-P.z;
  vec2 q=uC+vec2(uF*P.x,-uF*P.y)/d;
  vLL=vec2(u+uLam,ph); vN=N;
  float z=clamp((d-uF)/(3.*uS+uF)*2.-1.,-1.,1.);
  gl_Position=vec4((q.x/uView.x*2.-1.)*d,(1.-q.y/uView.y*2.)*d,z*d,d);
}`;
  const FS = `precision highp float;
uniform sampler2D uBase, uFlat, uGlobe;
uniform float uK, uHasFlat, uHasGlobe, uHasBase;
uniform vec4 uFlatEnd;   // scale, lam, v0, unused
uniform vec4 uFlatBox;   // cx, cy, W, H (the flat picture covers 0..W, 0..H)
uniform vec4 uGlobeEnd;  // f, s (f / (D - 1)), lam, phi
uniform vec4 uGlobeBox;  // cx, cy, W, H
uniform vec3 uSea;
varying vec2 vLL; varying vec3 vN;
float mc(float p){p=clamp(p,-1.4844222,1.4844222);return log(tan(.78539816+.5*p));}
float wrapA(float a){return a-6.2831853*floor((a+3.1415927)/6.2831853);}
void main(){
  float lon=vLL.x, lat=vLL.y;
  vec3 base=uSea;
  if(uHasBase>.5) base=texture2D(uBase,vec2(fract(wrapA(lon)/6.2831853+.5),(1.5707963-lat)/3.1415927)).rgb;
  // the flat map's picture, where it covered
  vec4 cf=vec4(0.);
  // (lon runs on round past half way, as the flat map's repeated ends do; its edges soften once it starts to bend)
  if(uHasFlat>.5&&abs(lat)<1.4844){
    vec2 p=vec2(uFlatBox.x+uFlatEnd.x*(lon-uFlatEnd.y),uFlatBox.y-uFlatEnd.x*(mc(lat)-uFlatEnd.z))/uFlatBox.zw;
    float soft=.08*smoothstep(0.,.2,uK), in_=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
    if(in_>0.) cf=vec4(texture2D(uFlat,p).rgb,soft>0.?smoothstep(0.,soft,in_):1.);
  }
  // the globe's picture, where its face was turned to you
  vec4 cg=vec4(0.);
  if(uHasGlobe>.5){
    float u=wrapA(lon-uGlobeEnd.z), a=uGlobeEnd.w;
    vec3 S=vec3(cos(lat)*sin(u),sin(lat),cos(lat)*cos(u));
    vec3 N=vec3(S.x,S.y*cos(a)-S.z*sin(a),S.y*sin(a)+S.z*cos(a));
    // near its rim the globe's picture is squeezed thin: until the sheet is nearly round, only its face is used
    float rim=mix(.3,.04,smoothstep(.6,1.,uK));
    if(N.z>rim){
      float r=uGlobeEnd.y, d=uGlobeEnd.x+r-r*N.z;
      vec2 p=(uGlobeBox.xy+vec2(uGlobeEnd.x*r*N.x,-uGlobeEnd.x*r*N.y)/d)/uGlobeBox.zw;
      // its edges soft until it lands, as the flat picture's are once it starts to bend
      float soft=.04*(1.-smoothstep(.8,1.,uK)), in_=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
      if(in_>0.) cg=vec4(texture2D(uGlobe,p).rgb,smoothstep(rim,rim+.08,N.z)*(soft>0.?smoothstep(0.,soft,in_):1.));
    }
  }
  // the globe's painted world under both, lit as it curls
  vec3 n=normalize(vN); float g=uK*uK, l=max(dot(n,normalize(vec3(-.5,.55,.75))),0.);
  vec3 lit=base*mix(1.,.74+.34*l,g);
  vec3 F=cf.rgb*mix(1.,.86+.18*l,g), G=cg.rgb;
  // each end's own picture most of the way, blending in the middle; where one picture fades out at its edge, the other
  // shows through it (not the sea), so no edge shows as a line; the globe's only once the sheet has begun to bend, the
  // flat map's only until it is nearly round
  vec3 fromFlat=mix(mix(lit,G,cg.a*smoothstep(0.,.25,uK)),F,cf.a);
  vec3 fromGlobe=mix(mix(lit,F,cf.a*(1.-smoothstep(.75,1.,uK))),G,cg.a);
  float wg=smoothstep(.3,.78,uK);
  vec3 c=mix(fromFlat,fromGlobe,wg);
  // the globe's blue rim of air, as it rounds
  c=mix(c,vec3(.74,.86,1.),pow(1.-clamp(n.z,0.,1.),2.5)*.45*g*(1.-cg.a));
  gl_FragColor=vec4(c,1.);
}`;
  // the background: the map's sea, then the globe's sky (the frame's own dark gradient, globe.css, with the globe's picture of
  // its stars and glow over it, outside its disc)
  const BVS = `attribute vec2 aQ; varying vec2 vQ; void main(){vQ=aQ*.5+.5; gl_Position=vec4(aQ,0.,1.);}`;
  const BFS = `precision highp float;
uniform sampler2D uGlobe; uniform float uHasGlobe, uMix; uniform vec3 uSea; uniform vec4 uGlobeBox, uDisc; uniform vec2 uView;
varying vec2 vQ;
void main(){
  vec2 px=vec2(vQ.x,1.-vQ.y)*uView;
  // radial-gradient(ellipse 75% 85% at 50% 45%, #0b1a33 0, #040912 55%, #000 100%) over the globe's frame
  float r=length(vec2((px.x-.5*uGlobeBox.z)/(.75*uGlobeBox.z),(px.y-.45*uGlobeBox.w)/(.85*uGlobeBox.w)));
  vec3 sp=r<.55?mix(vec3(.043,.102,.2),vec3(.016,.035,.071),r/.55):mix(vec3(.016,.035,.071),vec3(0.),clamp((r-.55)/.45,0.,1.));
  if(uHasGlobe>.5){vec2 p=px/uGlobeBox.zw; float out_=smoothstep(uDisc.z+1.,uDisc.z+6.,distance(px,uDisc.xy));
    if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.){vec4 g=texture2D(uGlobe,p); sp=mix(sp,g.rgb,g.a*out_);}}
  gl_FragColor=vec4(mix(uSea,sp,uMix),1.);
}`;

  function create(canvas) {
    const gl = canvas.getContext('webgl', {antialias: true, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false});
    if (!gl) return null;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
    const program = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); return p; };
    const sheet = program(VS, FS), bg = program(BVS, BFS);
    const U = (p, names) => Object.fromEntries(names.map(n => [n, gl.getUniformLocation(p, n)]));
    const us = U(sheet, ['uK', 'uS', 'uLam', 'uV0', 'uW', 'uF', 'uPhi', 'uC', 'uView', 'uExt', 'uBase', 'uFlat', 'uGlobe', 'uHasFlat', 'uHasGlobe', 'uHasBase', 'uFlatEnd', 'uFlatBox', 'uGlobeEnd', 'uGlobeBox', 'uSea']);
    const ub = U(bg, ['uGlobe', 'uHasGlobe', 'uMix', 'uSea', 'uGlobeBox', 'uDisc', 'uView']);
    // the sheet: NU x NV cells over [-1, 1] x [-1, 1], spread over the reach in the vertex shader
    const NU = 256, NV = 128, pos = new Float32Array((NU + 1) * (NV + 1) * 2), idx = new Uint16Array(NU * NV * 6);
    for (let j = 0, p = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { pos[p++] = -1 + 2 * i / NU; pos[p++] = -1 + 2 * j / NV; }
    for (let j = 0, p = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, c = a + NU + 1; idx.set([a, a + 1, c, a + 1, c + 1, c], p); p += 6; }
    const meshBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    const idxBuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    function texture(unit, wrapS) {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    const tex = {base: texture(0, false), flat: texture(1, false), globe: texture(2, false)}, has = {base: false, flat: false, globe: false};
    // a picture too big for the graphics card is drawn smaller first
    function fit(img) {
      const w = img.width, h = img.height, k = Math.min(1, max / Math.max(w, h));
      if (k >= 1) return img;
      const c = document.createElement('canvas'); c.width = Math.floor(w * k); c.height = Math.floor(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
    }
    function picture(which, img) {
      const unit = {base: 0, flat: 1, globe: 2}[which];
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex[which]);
      has[which] = false;
      if (!img) return;
      try { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fit(img)); has[which] = true; }
      catch (error) { has[which] = false; } // a picture from another site cannot be used
    }
    const rgb = hex => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ''); return m ? [1, 2, 3].map(i => parseInt(m[i], 16) / 255) : [.45, .63, .81]; };
    let ends = null, look = {sea: rgb('#72a0cf')};
    function setEnds(flat, globe, o = {}) { ends = {flat, globe, disc: o.disc || null}; if (o.sea) look.sea = rgb(o.sea); }
    // draws the frame at t (0 flat, 1 globe) on a canvas of Wc x Hc page px at ratio dpr
    function draw(t, Wc, Hc, dpr) {
      if (!ends) return null;
      const w = Math.round(Wc * dpr), h = Math.round(Hc * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const {flat, globe} = ends, m = frameAt(t, flat, globe), sg = globe.f / (globe.D - 1), ext = reach(flat, globe, Wc, Hc);
      gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      // background
      gl.useProgram(bg);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad); const aq = gl.getAttribLocation(bg, 'aQ'); gl.enableVertexAttribArray(aq); gl.vertexAttribPointer(aq, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(ub.uGlobe, 2); gl.uniform1f(ub.uHasGlobe, has.globe ? 1 : 0); gl.uniform1f(ub.uMix, clamp((m.k - .15) / .7, 0, 1));
      gl.uniform3fv(ub.uSea, look.sea);
      gl.uniform4f(ub.uGlobeBox, 0, 0, globe.W, globe.H); const disc = ends.disc || {x: globe.cx, y: globe.cy, r: 0};
      gl.uniform4f(ub.uDisc, disc.x, disc.y, disc.r, 0); gl.uniform2f(ub.uView, Wc, Hc);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      // the sheet
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(sheet);
      gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf); const ap = gl.getAttribLocation(sheet, 'aP'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.uniform1f(us.uK, m.k); gl.uniform1f(us.uS, m.s); gl.uniform1f(us.uLam, m.lam); gl.uniform1f(us.uV0, m.v0); gl.uniform1f(us.uW, m.w); gl.uniform1f(us.uF, m.f);
      // the sheet's rows run from pole to pole at most: their middle moves in from a pole, so none are wasted past it
      gl.uniform1f(us.uPhi, clamp(m.phi, -PI / 2 + ext.v, PI / 2 - ext.v)); gl.uniform2f(us.uC, m.cx, m.cy); gl.uniform2f(us.uView, Wc, Hc); gl.uniform2f(us.uExt, Math.min(ext.u, PI / Math.max(m.k, 1e-3) + .02), ext.v);
      gl.uniform1i(us.uBase, 0); gl.uniform1i(us.uFlat, 1); gl.uniform1i(us.uGlobe, 2);
      gl.uniform1f(us.uHasBase, has.base ? 1 : 0); gl.uniform1f(us.uHasFlat, has.flat ? 1 : 0); gl.uniform1f(us.uHasGlobe, has.globe ? 1 : 0);
      gl.uniform4f(us.uFlatEnd, flat.scale, flat.lam, flat.v0, 0); gl.uniform4f(us.uFlatBox, flat.cx, flat.cy, flat.W, flat.H);
      gl.uniform4f(us.uGlobeEnd, globe.f, sg, globe.lam, globe.phi); gl.uniform4f(us.uGlobeBox, globe.cx, globe.cy, globe.W, globe.H);
      gl.uniform3fv(us.uSea, look.sea);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      return m;
    }
    function dispose() { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (error) {} }
    return {gl, picture, setEnds, draw, dispose, get has() { return {...has}; }};
  }

  const api = {create, frameAt, sheetPoint, flatScale, globeScale, reach, merc, unmerc, wrap, ease};
  if (typeof window !== 'undefined') window.SPOTMorph = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
