'use strict';
// Stand-off: a second hidden treat on the SPOT globes (Ed, 4 Dec 2026), beside the visitors in globe-aliens.js. A faint
// station button brings a claw-shaped battle station out of deep space. Its masked overlord, Daft Vader (Ed's name for him),
// orders his guards to destroy the planet and the cannon between the claws starts to charge, until a young pilot in a little
// yellow fighter cuts in front of it, holds up a plastic bottle and says "It's not worth it, Dad. They've already destroyed
// the place." The cannon powers down, the station turns round and leaves, and the pilot follows. Our own characters and drawings,
// nothing fetched. Mounts itself on any page with a #gstage globe stage, and must load before the page's own script so it can
// learn where the page puts the globe. Reduced motion fades the craft in and out; the x button or Escape ends it early.
(function () {
  const stage = document.getElementById('gstage');
  if (!stage || stage.querySelector('.gx-btn')) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Where the globe is: the page's own placement, caught as the page mounts its globe, times the zoom. Without it, the core's
  // default (middle of the stage, radius 0.42 of the shorter side).
  let placed = null, globe = null;
  const G = window.SPOTGlobe;
  if (G && G.mount) {
    const mount = G.mount;
    G.mount = function (o) {
      const ours = o && o.stage === stage;
      if (ours && o.place) { const own = o.place; o.place = (w, h) => (placed = own(w, h)); }
      const api = mount.apply(this, arguments);
      if (ours) globe = api;
      return api;
    };
  }
  const globeAt = (W, H) => {
    const pl = placed || {r: Math.min(W, H) * 0.42, cx: W / 2, cy: H / 2};
    // labMin / labMax: the strip clear of the page's own panels (globe.js's layer panel, the trial homepage's copy)
    return {x: pl.cx, y: pl.cy, r: pl.r * ((globe && globe.zoom) || 1), x0: pl.labMin || 0, x1: pl.labMax || W};
  };

  const WHO = {
    boss: {name: 'Daft Vader', colour: '#ff9db0'},
    guard: {name: 'Guard', colour: '#ffb455'},
    pilot: {name: 'Young pilot', colour: '#74e6d2'}
  };
  const LINES = {
    order: ['boss', 'A little blue planet. Guards! Charge the cannon and destroy it!'],
    charge: ['guard', 'Yes, Your Darkness! Charging…'],
    plea: ['pilot', 'It’s not worth it, Dad. They’ve already destroyed the place.'],
    leave: ['boss', '…Is that plastic? Ugh. Power down. We’re leaving.']
  };

  const css = document.createElement('style');
  css.textContent = `
.gx-btn{position:absolute;top:44px;right:10px;z-index:2;width:30px;height:30px;padding:4px;border:0;border-radius:50%;background:transparent;opacity:.32;cursor:pointer;transition:opacity .2s,background .2s}
.gx-btn:hover,.gx-btn:focus-visible{opacity:1;background:rgba(255,255,255,.08)}
.gx-btn:disabled,#gstage[data-egg] .gx-btn,#gstage[data-egg] .ga-btn{opacity:0;pointer-events:none}
.gx-btn svg{display:block;width:100%;height:100%}
.gx-sky{position:absolute;inset:0;z-index:5;pointer-events:none;overflow:hidden}
.gx-station,.gx-fighter{position:absolute;left:0;top:0;opacity:0;will-change:transform,opacity}
.gx-station svg,.gx-fighter svg,.gx-bottle svg{display:block;width:100%;height:100%;overflow:visible}
.gx-hover,.gx-flip{width:100%;height:100%}
.gx-flip{position:relative}
.gx-flip.flip{transform:scaleX(-1)}
.gx-bottle{position:absolute;opacity:0;transform-origin:50% 100%}
.gx-thrust,.gx-jet{opacity:0;transition:opacity .5s}
.go .gx-thrust,.go .gx-jet{opacity:1}
.go .gx-thrust ellipse,.go .gx-jet{animation:gx-flick .09s steps(2) infinite alternate}
.gx-arcs{opacity:0}
.gx-station.zap .gx-arcs{opacity:1;animation:gx-zap .12s steps(2) infinite}
.gx-station.zap .gx-arcs path:last-child{animation:gx-zap .15s steps(2) infinite reverse}
.gx-station.shake svg{animation:gx-shake .11s linear infinite alternate}
.gx-pulse{transform-box:fill-box;transform-origin:center;animation:gx-pulse .5s ease-in-out infinite alternate}
.gx-beacon{animation:gx-blink 1.1s steps(2) infinite}
.gx-dome{transition:fill-opacity .3s}
.gx-station.talk .gx-dome{animation:gx-blink .3s ease-in-out infinite alternate}
.gx-aim{position:absolute;left:0;top:0;height:2px;margin-top:-1px;transform-origin:0 50%;background:repeating-linear-gradient(90deg,#ff4fd8 0 9px,transparent 9px 15px);opacity:0;transition:opacity .4s}
.gx-reticle{position:absolute;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border:2px solid #ff4fd8;border-radius:50%;opacity:0;transition:opacity .4s}
.gx-reticle::before,.gx-reticle::after{content:"";position:absolute;background:#ff4fd8;left:50%;top:-8px;bottom:-8px;width:2px;margin-left:-1px}
.gx-reticle::after{top:50%;left:-8px;right:-8px;bottom:auto;width:auto;height:2px;margin:-1px 0 0}
.gx-sky.lock .gx-aim{opacity:.85}
.gx-sky.lock .gx-reticle{opacity:.9;animation:gx-lock .7s ease-in-out infinite alternate}
.gx-comm{position:absolute;top:10px;left:12px;width:min(460px,calc(100% - 64px));box-sizing:border-box;display:flex;gap:10px;align-items:flex-start;padding:8px 34px 8px 8px;border-radius:14px;color:#fff;font:500 14px/1.35 Poppins,system-ui,sans-serif;text-align:left;pointer-events:auto;opacity:0;
  background:repeating-linear-gradient(0deg,rgba(255,255,255,.035) 0 1px,transparent 1px 3px),rgba(9,14,28,.93);border:1px solid rgba(140,200,255,.38);box-shadow:0 8px 24px rgba(0,0,0,.45)}
.gx-face{flex:0 0 56px;height:56px;border-radius:10px;overflow:hidden;background:#000;box-shadow:inset 0 0 0 1px rgba(255,255,255,.15)}
.gx-face svg{display:block;width:100%;height:100%}
.gx-said{flex:1;min-width:0}
.gx-who{display:block;margin:1px 0 2px;font:700 11px/1.2 Poppins,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase}
.gx-line{position:relative;margin:0}
.gx-ghost{visibility:hidden}
.gx-typed{position:absolute;inset:0}
.gx-meter{display:flex;align-items:center;gap:8px;margin-top:5px;font:600 10.5px/1 Poppins,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#ffc2ee;visibility:hidden}
.gx-meter.on{visibility:visible}
.gx-meter i{flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden}
.gx-meter b{display:block;height:100%;background:linear-gradient(90deg,#ffb703,#ff4fd8);transform-origin:0 50%;transform:scaleX(0)}
.gx-pct{min-width:3.2em;text-align:right;font-variant-numeric:tabular-nums}
.gx-skip{position:absolute;top:4px;right:4px;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:transparent;color:#cbd6e2;font:500 20px/28px system-ui,sans-serif;cursor:pointer}
.gx-skip:hover,.gx-skip:focus-visible{background:rgba(255,255,255,.12);color:#fff}
.gx-face.talk .visor,.gx-face.talk .eye{animation:gx-blink .18s ease-in-out infinite alternate}
.gx-face .mouth{transform-box:fill-box;transform-origin:center}
.gx-face.talk .mouth{animation:gx-yap .15s ease-in-out infinite alternate}
.gx-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@media (max-width:520px){.gx-comm{font-size:13px;gap:8px;padding:7px 32px 7px 7px}.gx-face{flex-basis:46px;height:46px}}
@keyframes gx-flick{from{opacity:.65}to{opacity:1}}
@keyframes gx-zap{from{opacity:1}to{opacity:.15}}
@keyframes gx-shake{from{transform:translate(-1.2px,.8px)}to{transform:translate(1.2px,-.8px)}}
@keyframes gx-pulse{from{transform:scale(.9)}to{transform:scale(1.12)}}
@keyframes gx-blink{from{opacity:1}to{opacity:.4}}
@keyframes gx-yap{from{transform:scaleY(.4)}to{transform:scaleY(1.6)}}
@keyframes gx-lock{from{transform:scale(1)}to{transform:scale(.8)}}
@media (prefers-reduced-motion:reduce){.gx-station.zap .gx-arcs,.gx-station.zap .gx-arcs path,.gx-station.shake svg,.gx-pulse,.gx-sky.lock .gx-reticle{animation:none}}
`;
  document.head.appendChild(css);

  /* ---------- drawings (all our own) ---------- */
  const D = Math.PI / 180, n1 = v => +v.toFixed(1);
  const pt = (r, a) => `${n1(r * Math.cos(a * D))} ${n1(r * Math.sin(a * D))}`;

  // The station: a thick claw, open towards the planet (local -x), the cannon charging between its two fangs at (-68, 0).
  // Command tower on top with the overlord's silhouette in the dome; engines at the back.
  function stationSVG() {
    let seams = '', yellow = '', red = '', fins = '', seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let a = 234; a <= 486; a += 18) seams += `M${pt(57, a)}L${pt(97, a)}`;
    for (const [r, step] of [[88, 6], [66, 8]]) {
      for (let a = 222; a <= 498; a += step) {
        const m = a % 360;
        if ((r === 88 && m > 256 && m < 284) || (m > 348 || m < 12) && r === 88 || rnd() < 0.3) continue;
        const c = `<circle cx="${n1(r * Math.cos(a * D))}" cy="${n1(r * Math.sin(a * D))}" r="1.6"/>`;
        if (rnd() < 0.14) red += c; else yellow += c;
      }
    }
    for (const a of [232, 302, 326, 34, 58, 128]) fins += `M${pt(96, a - 5)}L${pt(117, a)}L${pt(96, a + 5)}Z`;
    return `<svg viewBox="-140 -150 270 280" aria-hidden="true">
  <defs>
    <linearGradient id="gx-hull" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7d889a"/><stop offset=".45" stop-color="#465061"/><stop offset="1" stop-color="#1d222b"/></linearGradient>
    <radialGradient id="gx-core"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#ffd3f5"/><stop offset=".62" stop-color="#ff4fd8" stop-opacity=".85"/><stop offset="1" stop-color="#ff4fd8" stop-opacity="0"/></radialGradient>
    <radialGradient id="gx-flame"><stop offset="0" stop-color="#f4fbff"/><stop offset=".45" stop-color="#7fd8ff" stop-opacity=".85"/><stop offset="1" stop-color="#7fd8ff" stop-opacity="0"/></radialGradient>
    <radialGradient id="gx-domeg" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#c9edff" stop-opacity=".7"/><stop offset="1" stop-color="#3a7bb0" stop-opacity=".5"/></radialGradient>
  </defs>
  <g class="gx-thrust"><ellipse cx="124" cy="-14" rx="17" ry="6.5" fill="url(#gx-flame)"/><ellipse cx="124" cy="14" rx="17" ry="6.5" fill="url(#gx-flame)"/></g>
  <path d="M95-21h15v14h-15zM95 7h15v14h-15z" fill="#2a303b" stroke="#12161d" stroke-width="1.5"/>
  <path d="${fins}" fill="#3b4353" stroke="#12161d" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M-17-96L-12-120H12L17-96Z" fill="#3b4353" stroke="#12161d" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M0-131V-143" stroke="#8a95a8" stroke-width="1.6"/><circle class="gx-beacon" cx="0" cy="-145" r="2.8" fill="#ff4d4d"/>
  <path d="M-4.5-120v-5q0-5.5 4.5-5.5t4.5 5.5v5z" fill="#2a1638"/>
  <path d="M-4.2-126.5q-5-1.2-4.2 3.4M4.2-126.5q5-1.2 4.2 3.4" fill="none" stroke="#eadfc4" stroke-width="1.5" stroke-linecap="round"/>
  <rect x="-2.8" y="-125" width="5.6" height="1.3" rx=".65" fill="#ffb703"/>
  <path class="gx-dome" d="M-13-120A13 12 0 0 1 13-120Z" fill="url(#gx-domeg)" stroke="#d9f1ff" stroke-opacity=".7" stroke-width="1.2"/>
  <path d="M-80.9-58.8A100 100 0 1 1-80.9 58.8L-43.7 31.8A54 54 0 1 0-43.7-31.8Z" fill="url(#gx-hull)" stroke="#12161d" stroke-width="2" stroke-linejoin="round"/>
  <path d="M${pt(77, 216)}A77 77 0 1 1 ${pt(77, 144)}" fill="none" stroke="#262c37" stroke-width="9"/>
  <path d="${seams}" stroke="#12161d" stroke-opacity=".55" stroke-width="1.1"/>
  <path d="M${pt(96, 222)}A96 96 0 0 1 ${pt(96, 300)}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2.5" stroke-linecap="round"/>
  <g fill="#ffd36b">${yellow}</g><g fill="#ff6b6b">${red}</g>
  <path class="gx-rim" d="M-43.7 31.8A54 54 0 1 0-43.7-31.8" fill="none" stroke="#ff4fd8" stroke-width="6" stroke-linecap="round" opacity="0"/>
  <path d="M-80.9-58.8L-43.7-31.8L-66-15ZM-80.9 58.8L-43.7 31.8L-66 15Z" fill="#2c323e" stroke="#12161d" stroke-width="1.5" stroke-linejoin="round"/>
  <g class="gx-emit" fill="#ff4fd8" opacity=".35"><circle cx="-66" cy="-16" r="3.6"/><circle cx="-66" cy="16" r="3.6"/></g>
  <g class="gx-arcs" fill="none" stroke="#ffe3fb" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M-66-13l5 4-7 3 4 5"/><path d="M-66 13l-5-4 7-3-4-5"/></g>
  <g class="gx-orb" transform="translate(-68 0) scale(.02)"><g class="gx-pulse"><circle r="21" fill="url(#gx-core)"/><circle r="6.5" fill="#fff"/></g></g>
</svg>`;
  }

  // The young pilot's little fighter, side on and facing +x: no guns, a bubble canopy, a ginger head with goggles.
  const FIGHTER = `<svg viewBox="-78 -34 136 64" aria-hidden="true">
  <defs>
    <linearGradient id="gx-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe682"/><stop offset=".6" stop-color="#ffc23c"/><stop offset="1" stop-color="#d98e12"/></linearGradient>
    <radialGradient id="gx-glass" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#e6fbff" stop-opacity=".65"/><stop offset="1" stop-color="#58c4dd" stop-opacity=".42"/></radialGradient>
    <radialGradient id="gx-jetg"><stop offset="0" stop-color="#fff3c4"/><stop offset=".5" stop-color="#ff9b3d" stop-opacity=".85"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse class="gx-jet" cx="-62" cy="0" rx="17" ry="6.5" fill="url(#gx-jetg)"/>
  <path d="M-51-6h8v12h-8z" fill="#55606d" stroke="#2b323b" stroke-width="1"/>
  <path d="M-40-8L-53-30H-42L-22-12Z" fill="#ef5b3c" stroke="#8c2b17" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="M-44-2C-44-12-26-14-6-14C18-14 40-8 54 2C40 10 18 14-6 14C-26 14-44 10-44 4Z" fill="url(#gx-body)" stroke="#8a5a0b" stroke-width="1.4"/>
  <path d="M-40 3H49" stroke="#18a999" stroke-width="3.2" stroke-linecap="round"/>
  <path d="M-18 6L-35 25H-23L6 8Z" fill="#ef5b3c" stroke="#8c2b17" stroke-width="1.2" stroke-linejoin="round"/>
  <circle cx="7" cy="-20" r="7" fill="#f4c7a1"/>
  <path d="M0-21.5l.5-6.5 3 2.5 1.5-6 3 4.5 3-4 .5 5.5 3-1-1.5 5Q7-26 0-21.5Z" fill="#e8743b"/>
  <path d="M.5-21.5h13" stroke="#5b3a1e" stroke-width="1.7"/><circle cx="11.5" cy="-21.5" r="2" fill="#ffd166" stroke="#5b3a1e" stroke-width=".8"/>
  <circle cx="11" cy="-18" r="1" fill="#1b2430"/>
  <path d="M-12-13C-10-32 24-32 28-13Z" fill="url(#gx-glass)" stroke="#e6fbff" stroke-width="1.2"/>
  <path d="M-4-22q6-6 14-5" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="2" stroke-linecap="round"/>
  <circle cx="47" cy="3" r="2.2" fill="#fff"/>
</svg>`;

  // a squashed plastic bottle held up in a fist
  const BOTTLE = `<svg viewBox="0 0 24 44" aria-hidden="true"><g transform="rotate(10 12 22)">
  <path d="M7 34L6 24L8.5 21L6.5 17L8.5 13.5V10H15.5V13.5L17.5 17L15.5 21L18 24L17 34Z" fill="#d4ecff" fill-opacity=".92" stroke="#4a9be0" stroke-width="1.3" stroke-linejoin="round"/>
  <rect x="8.6" y="6" width="6.8" height="4.4" rx="1.2" fill="#2a7de1"/><path d="M7 26.5h10.6" stroke="#fff" stroke-width="3" opacity=".9"/></g>
  <path d="M12 44V37" stroke="#18a999" stroke-width="5" stroke-linecap="round"/><ellipse cx="12" cy="34.5" rx="4.8" ry="3.8" fill="#f4c7a1" stroke="#c9906a" stroke-width=".8"/></svg>`;

  // faces for the call screen (64 x 64)
  const FACES = {
    boss: `<svg viewBox="0 0 64 64" aria-hidden="true">
  <defs><radialGradient id="gx-fb" cx=".5" cy=".4" r=".75"><stop offset="0" stop-color="#5c1a33"/><stop offset="1" stop-color="#1a0a14"/></radialGradient></defs>
  <rect width="64" height="64" fill="url(#gx-fb)"/>
  <path d="M3 64L11 45L21 53L32 48L43 53L53 45L61 64Z" fill="#9b1d32"/>
  <path d="M11 45L15 34L23 50ZM53 45L49 34L41 50Z" fill="#c42a46"/>
  <path d="M19 48V31Q19 13.5 32 12.5Q45 13.5 45 31V48Q32 53 19 48Z" fill="#4b2d63" stroke="#28153a" stroke-width="1.2"/>
  <path d="M32 13V27.5M19.5 30.5H44.5" stroke="#d4a72c" stroke-width="2"/>
  <path d="M22.5 32.6L29.5 34.6M41.5 32.6L34.5 34.6" stroke="#d4a72c" stroke-width="1.7" stroke-linecap="round"/>
  <rect class="visor" x="22" y="36" width="20" height="3.8" rx="1.9" fill="#ffb703"/>
  <path d="M25.5 43.5Q32 47 38.5 43.5" fill="none" stroke="#28153a" stroke-width="1.4"/><circle cx="32" cy="48" r="1.3" fill="#d4a72c"/>
  <path d="M20 24C9 18 3 28 8 35C12 40 18 35 14 31M44 24C55 18 61 28 56 35C52 40 46 35 50 31" fill="none" stroke="#eadfc4" stroke-width="4" stroke-linecap="round"/>
</svg>`,
    guard: `<svg viewBox="0 0 64 64" aria-hidden="true">
  <rect width="64" height="64" fill="#13233f"/>
  <path d="M7 64Q9 50 32 49Q55 50 57 64Z" fill="#6c7a89"/><path d="M23 50h18v7H23z" fill="#f28c28"/>
  <path d="M32 14V7" stroke="#9aa7b4" stroke-width="2"/><circle cx="32" cy="6" r="2.8" fill="#ff5d5d"/>
  <circle cx="15" cy="30" r="3.2" fill="#9aa7b4"/><circle cx="49" cy="30" r="3.2" fill="#9aa7b4"/>
  <circle cx="32" cy="30" r="17" fill="#f28c28" stroke="#b85f12" stroke-width="1.2"/>
  <rect x="19" y="23.5" width="26" height="14" rx="7" fill="#1d2b3a"/>
  <circle class="eye" cx="32" cy="30.5" r="5" fill="#6be3ff"/><circle cx="33.6" cy="29" r="1.5" fill="#fff"/>
  <path class="mouth" d="M26.5 42.5h11M27.5 45.5h9" stroke="#8a450c" stroke-width="1.5" stroke-linecap="round"/>
</svg>`,
    pilot: `<svg viewBox="0 0 64 64" aria-hidden="true">
  <rect width="64" height="64" fill="#0f3b4c"/>
  <path d="M5 64Q7 50 29 48Q46 50 50 64Z" fill="#1fb5a6"/>
  <path d="M17 50Q29 56 41 50L43 54.5Q29 61 15 54.5Z" fill="#ffc93c"/>
  <ellipse cx="29" cy="32" rx="12.5" ry="14" fill="#f4c7a1"/>
  <path d="M16.5 29L15.5 18.5L20.5 21.5L21.5 12L26.5 18L29.5 10L32.5 17L37.5 12L38.5 20.5L43 17.5L41.5 29Q36 21 29 21.5Q21.5 21.5 16.5 29Z" fill="#e8743b"/>
  <path d="M16.5 24H41.5" stroke="#5b3a1e" stroke-width="2.4"/>
  <circle cx="24.5" cy="24" r="3.6" fill="#ffd166" stroke="#5b3a1e" stroke-width="1.4"/><circle cx="34" cy="24" r="3.6" fill="#ffd166" stroke="#5b3a1e" stroke-width="1.4"/>
  <path d="M22 30L26.5 28.8M36 30L31.5 28.8" stroke="#a4532b" stroke-width="1.5" stroke-linecap="round"/>
  <circle cx="25" cy="33" r="1.8" fill="#1b2430"/><circle cx="33" cy="33" r="1.8" fill="#1b2430"/>
  <g fill="#d9895b"><circle cx="21.5" cy="37" r=".8"/><circle cx="23.5" cy="38.5" r=".8"/><circle cx="34.5" cy="38.5" r=".8"/><circle cx="36.5" cy="37" r=".8"/></g>
  <ellipse class="mouth" cx="29" cy="41.5" rx="3" ry="1.4" fill="#8a3b2a"/>
  <path d="M51 64V47" stroke="#1fb5a6" stroke-width="7" stroke-linecap="round"/>
  <g transform="translate(40 8) scale(.95)">${BOTTLE.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
</svg>`
  };

  const ICON = '<svg viewBox="0 0 30 30" aria-hidden="true"><path d="M14 4.4h2V6h-2z" fill="#fff"/><path d="M7.7 9.7A9 9 0 1 1 7.7 20.3L11 17.9A5 5 0 1 0 11 12.1Z" fill="#c9d2de" stroke="#fff" stroke-width=".8" stroke-linejoin="round"/><circle cx="8.6" cy="15" r="1.9" fill="#ff4fd8"/></svg>';

  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'gx-btn'; btn.innerHTML = ICON;
  btn.setAttribute('aria-label', 'A battle station arrives'); btn.title = 'Battle station';
  stage.appendChild(btn);

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const STOP = {};

  async function standoff() {
    btn.disabled = true; stage.dataset.egg = 'standoff';
    const W = stage.clientWidth, H = stage.clientHeight, g = globeAt(W, H);
    const sky = document.createElement('div'); sky.className = 'gx-sky';
    sky.innerHTML = `<div class="gx-aim"></div><div class="gx-reticle"></div>
<div class="gx-station"><div class="gx-hover">${stationSVG()}</div></div>
<div class="gx-fighter"><div class="gx-hover"><div class="gx-flip">${FIGHTER}<div class="gx-bottle">${BOTTLE}</div></div></div></div>
<div class="gx-comm"><div class="gx-face"></div><div class="gx-said"><b class="gx-who"></b><p class="gx-line"><span class="gx-ghost"></span><span class="gx-typed"></span></p>
<div class="gx-meter"><span>Cannon charge</span><i><b></b></i><span class="gx-pct">0%</span></div></div>
<button type="button" class="gx-skip" aria-label="End the scene">×</button></div>
<p class="gx-sr" aria-live="polite"></p>`;
    stage.appendChild(sky);
    const $ = s => sky.querySelector(s);
    const station = $('.gx-station'), fighter = $('.gx-fighter'), comm = $('.gx-comm'), face = $('.gx-face'), who = $('.gx-who');
    const ghost = $('.gx-ghost'), typed = $('.gx-typed'), meter = $('.gx-meter'), bar = $('.gx-meter b'), pctEl = $('.gx-pct'), sr = $('.gx-sr');
    const orb = $('.gx-orb'), rim = $('.gx-rim'), emit = $('.gx-emit'), aim = $('.gx-aim'), reticle = $('.gx-reticle'), bottle = $('.gx-bottle');

    // stopping early: every wait rejects with STOP, and the finally block clears the stage
    let stopped = false;
    const pending = new Set();
    const stop = () => { if (stopped) return; stopped = true; [...pending].forEach(c => c()); pending.clear(); };
    const sleep = ms => new Promise((res, rej) => {
      if (stopped) return rej(STOP);
      const cancel = () => { clearTimeout(t); rej(STOP); }, t = setTimeout(() => { pending.delete(cancel); res(); }, ms);
      pending.add(cancel);
    });
    const anim = (el, frames, opt) => el.animate(frames, {fill: 'forwards', ...opt});
    const run = (el, frames, opt) => {
      if (stopped) return Promise.reject(STOP);
      const a = anim(el, frames, opt), cancel = () => a.cancel();
      pending.add(cancel);
      return a.finished.then(() => { pending.delete(cancel); if (stopped) throw STOP; }, () => { throw STOP; });
    };
    const onKey = e => { if (e.key === 'Escape') stop(); };
    $('.gx-skip').addEventListener('click', stop);
    document.addEventListener('keydown', onKey);

    // ---- layout: the call screen over the globe's top, the station off its shoulder, jaws to the globe ----
    const cw = comm.offsetWidth;
    comm.style.left = clamp(g.x - cw / 2, Math.max(12, Math.min(g.x0, W - cw - 48)), W - cw - 48) + 'px';
    const top = 10 + comm.offsetHeight;
    const S = clamp(Math.min(W, H) * 0.42, 140, 300), k = S / 270, ox = 140 * k, oy = 150 * k;
    station.style.width = S + 'px'; station.style.height = 280 * k + 'px'; station.style.transformOrigin = `${ox}px ${oy}px`;
    const xa = Math.max(S * 0.45 + 6, g.x0 + S * 0.4), xb = Math.max(xa, Math.min(W - S * 0.45 - 6, g.x1 - S * 0.2));
    const cl = comm.offsetLeft, yb = Math.max(top + S * 0.5, H - S * 0.45 - 56);
    const spot = a => {
      const d = g.r + S * 0.62, x = clamp(g.x + d * Math.cos(a * D), xa, xb);
      const ya = x + S * 0.45 > cl - 8 && x - S * 0.45 < cl + cw + 8 ? top + S * 0.5 : 10 + S * 0.5;
      return [x, clamp(g.y + d * Math.sin(a * D), ya, Math.max(ya, yb))];
    };
    // upper right first; a spot clear of the globe wins, else the clearest, each later choice handicapped a little
    let best = null;
    [-35, -10, -60, 15, -145, -170, -120, 165, 40].some((a, i) => {
      const [x, y] = spot(a), dist = Math.hypot(x - g.x, y - g.y), score = dist - i * S * 0.1;
      if (!best || score > best.score) best = {x, y, score};
      if (dist >= g.r + S * 0.3) { best = {x, y}; return true; }
      return false;
    });
    // jaws to the globe, tower kept on top: with the globe to its right the station is drawn mirrored instead of upside down
    const sx = best.x, sy = best.y, toG = Math.atan2(g.y - sy, g.x - sx), mir = Math.cos(toG) > 0 ? -1 : 1, rot = toG / D - (mir < 0 ? 0 : 180);
    const ux = -Math.cos(toG), uy = -Math.sin(toG); // away from the globe
    const st = (x, y, r, s, fx = mir) => `translate(${x - ox}px, ${y - oy}px) rotate(${r}deg) scale(${s * fx}, ${s})`;
    // the cannon's mouth on screen, and the line from it to the globe's edge
    const mx = sx + Math.cos(toG) * 68 * k, my = sy + Math.sin(toG) * 68 * k;
    const toM = Math.hypot(g.x - mx, g.y - my), aimLen = Math.max(24, toM - g.r * 0.85);
    aim.style.width = aimLen + 'px';
    aim.style.transform = `translate(${mx}px, ${my}px) rotate(${toG / D}deg)`;
    reticle.style.left = mx + Math.cos(toG) * aimLen + 'px'; reticle.style.top = my + Math.sin(toG) * aimLen + 'px';
    // the fighter stops in the line of fire, nose to the station; drawn facing right, so mirrored when the station is to its left
    const F = clamp(S * 0.42, 70, 120), FH = F * 64 / 136;
    fighter.style.width = F + 'px'; fighter.style.height = FH + 'px';
    const fd = clamp(Math.min(aimLen * 0.55, S * 0.5), F * 0.7, 400);
    const px = clamp(mx + Math.cos(toG) * fd, F / 2 + 4, W - F / 2 - 4), py = clamp(my + Math.sin(toG) * fd, top + FH, H - FH);
    const toS = Math.atan2(sy - py, sx - px) / D, flip = Math.cos(toS * D) < 0;
    const fa = flip ? 180 + 0.45 * (((toS + 360) % 360) - 180) : 0.45 * toS;
    if (flip) $('.gx-flip').classList.add('flip');
    const turn = a => { let r = flip ? a - 180 : a; while (r > 180) r -= 360; while (r < -180) r += 360; return r; };
    const ft = (x, y, a, s) => `translate(${x - F / 2}px, ${y - FH / 2}px) rotate(${turn(a)}deg) scale(${s})`;
    const bh = F * 0.42;
    Object.assign(bottle.style, {height: bh + 'px', width: bh * 24 / 44 + 'px', left: F * 0.62 - bh * 12 / 44 + 'px', top: FH * 0.08 - bh + 'px'});

    // ---- the cannon's charge, 0 to 1 ----
    let level = 0, tw = 0;
    const setLevel = L => {
      level = L;
      orb.setAttribute('transform', `translate(-68 0) scale(${(0.02 + 0.98 * L).toFixed(3)})`);
      rim.setAttribute('opacity', (0.85 * L).toFixed(2)); emit.setAttribute('opacity', (0.35 + 0.65 * L).toFixed(2));
      station.classList.toggle('zap', L > 0.12); station.classList.toggle('shake', L > 0.6 && !reduce);
      sky.classList.toggle('lock', L > 0.45);
      bar.style.transform = `scaleX(${L.toFixed(3)})`; pctEl.textContent = Math.round(L * 100) + '%';
    };
    const tweenLevel = (to, ms) => {
      const id = ++tw, from = level, t0 = performance.now();
      return new Promise(res => {
        const step = now => {
          if (id !== tw || stopped) return res();
          const p = Math.min(1, (now - t0) / ms);
          setLevel(from + (to - from) * (to > from ? p : 1 - (1 - p) * (1 - p)));
          if (p < 1) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      });
    };

    // ---- speech on the call screen ----
    async function say(key, typedThen) {
      const [w, text] = LINES[key], c = WHO[w];
      if (face.dataset.who !== w) {
        if (face.dataset.who) await run(face, [{transform: 'scaleY(1)'}, {transform: 'scaleY(.06)'}], {duration: 110});
        face.innerHTML = FACES[w]; face.dataset.who = w; who.textContent = c.name; who.style.color = c.colour;
        await run(face, [{transform: 'scaleY(.06)'}, {transform: 'scaleY(1)'}], {duration: 150});
      }
      ghost.textContent = text; typed.textContent = ''; sr.textContent = c.name + ': ' + text;
      face.classList.add('talk'); station.classList.toggle('talk', w === 'boss');
      if (reduce) typed.textContent = text;
      else {
        // about 36 letters a second, with a pause at each ellipsis; paced by the clock so a busy page can't drag it out
        const due = [...text].reduce((a, ch) => (a.push(a[a.length - 1] + (ch === '…' ? 300 : 28)), a), [0]).slice(1), t0 = performance.now();
        for (let i = 0; i < text.length;) {
          await sleep(28);
          const t = performance.now() - t0;
          while (i < text.length && due[i] <= t) i++;
          typed.textContent = text.slice(0, i);
        }
      }
      face.classList.remove('talk'); station.classList.remove('talk');
      if (typedThen) typedThen();
      await sleep(Math.max(1300, text.length * 42));
    }

    const hover = el => { if (!reduce) anim(el.querySelector('.gx-hover'), [{transform: 'translateY(-3px)'}, {transform: 'translateY(3px)'}], {duration: 1500, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out'}); };
    const fade = (el, to, ms) => run(el, [{opacity: +getComputedStyle(el).opacity}, {opacity: to}], {duration: ms || 400});

    try {
      // 1. the station slides out of deep space, engines blazing, and swings its jaws to the planet
      const far = Math.max(W, H) * 0.55 + S * 0.5;
      if (reduce) { station.style.transform = st(sx, sy, rot, 1); await fade(station, 1, 500); }
      else {
        station.classList.add('go');
        await run(station, [
          {transform: st(sx + ux * far, sy + uy * far, rot + 14, 0.8), opacity: 0},
          {opacity: 1, offset: 0.2},
          {transform: st(sx - ux * S * 0.06, sy - uy * S * 0.06, rot - 3, 1.01), offset: 0.82},
          {transform: st(sx, sy, rot, 1), opacity: 1}
        ], {duration: 2900, easing: 'cubic-bezier(.2,.7,.3,1)'});
        station.classList.remove('go');
      }
      hover(station);
      await sleep(300);
      await run(comm, [{opacity: 0, transform: 'translateY(-14px)'}, {opacity: 1, transform: 'none'}], {duration: 320, easing: 'ease-out'});

      // 2. the order, and the cannon starts to charge
      await say('order');
      meter.classList.add('on');
      const charging = tweenLevel(1, 7000);
      await say('charge');
      await sleep(700);

      // 3. the pilot cuts in front of the cannon; the charge stops where it is
      const pa = fa, rx = Math.cos(pa * D), ry = Math.sin(pa * D), nx = -ry, ny = rx, side = ny > 0 ? 1 : -1;
      const fly = Math.max(W, H) * 0.7;
      if (reduce) { fighter.style.transform = ft(px, py, pa, 1); await fade(fighter, 1, 400); }
      else {
        fighter.classList.add('go');
        await run(fighter, [
          {transform: ft(px - rx * fly + nx * side * fly * 0.45, py - ry * fly + ny * side * fly * 0.45, pa - side * 25, 0.6), opacity: 1},
          {transform: ft(px - rx * fly * 0.3 + nx * side * fly * 0.12, py - ry * fly * 0.3 + ny * side * fly * 0.12, pa - side * 12, 0.9), offset: 0.55},
          {transform: ft(px + rx * 12, py + ry * 12, pa + side * 6, 1.02), offset: 0.85},
          {transform: ft(px, py, pa, 1), opacity: 1}
        ], {duration: 1500, easing: 'cubic-bezier(.25,.6,.35,1)'});
        fighter.classList.remove('go');
      }
      tw++; // hold the charge
      await charging;
      hover(fighter);
      await sleep(350);

      // 4. the plea, bottle held up
      run(bottle, reduce ? [{opacity: 0}, {opacity: 1}] : [{opacity: 0, transform: 'scale(0) rotate(-20deg)'}, {opacity: 1, transform: 'scale(1.2) rotate(8deg)', offset: 0.65}, {opacity: 1, transform: 'scale(1) rotate(0)'}], {duration: 420, easing: 'ease-out'}).catch(() => {});
      if (!reduce) anim(bottle, [{transform: 'rotate(-7deg)'}, {transform: 'rotate(7deg)'}], {duration: 420, delay: 420, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out', composite: 'add'});
      await say('plea');

      // 5. Daft Vader gives up; the cannon powers down
      bottle.getAnimations().forEach(a => a.cancel());
      anim(bottle, [{opacity: 1}, {opacity: 0}], {duration: 300});
      await say('leave', () => tweenLevel(0, 900).then(() => meter.classList.remove('on')));

      // 6. the station turns and leaves; the pilot follows it home
      await run(comm, [{opacity: 1}, {opacity: 0, transform: 'translateY(-14px)'}], {duration: 280, easing: 'ease-in'});
      if (reduce) await Promise.all([fade(station, 0, 500), fade(fighter, 0, 500)]);
      else {
        station.getAnimations().forEach(a => a.cancel()); station.style.opacity = 1;
        await run(station, [{transform: st(sx, sy, rot, 1)}, {transform: st(sx, sy, rot, 1, -mir)}], {duration: 1200, easing: 'ease-in-out'});
        station.classList.add('go'); fighter.classList.add('go');
        const awayA = Math.atan2(uy, ux) / D, gone = far + S;
        await Promise.all([
          run(station, [{transform: st(sx, sy, rot, 1, -mir), opacity: 1}, {transform: st(sx + ux * gone, sy + uy * gone, rot, 0.7, -mir), opacity: 0.2}], {duration: 1800, easing: 'cubic-bezier(.5,0,.8,.6)'}),
          run(fighter, [
            {transform: ft(px, py, pa, 1), opacity: 1},
            {transform: ft((px + sx) / 2, (py + sy) / 2 + 30 * side, awayA, 1), offset: 0.45},
            {transform: ft(sx + ux * gone, sy + uy * gone, awayA, 0.6), opacity: 0.3}
          ], {duration: 2000, delay: 250, easing: 'cubic-bezier(.45,0,.75,.6)'})
        ]);
      }
    } catch (e) {
      if (e !== STOP) throw e;
    } finally {
      document.removeEventListener('keydown', onKey);
      tw++;
      if (stopped) await sky.animate([{opacity: 1}, {opacity: 0}], {duration: 250, fill: 'forwards'}).finished.catch(() => {});
      sky.remove(); delete stage.dataset.egg; btn.disabled = false;
    }
  }
  btn.addEventListener('click', () => { if (!btn.disabled && !stage.dataset.egg) standoff(); });
})();
