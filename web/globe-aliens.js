'use strict';
// Visitors: a small hidden treat on the SPOT globes (Ed, 4 Dec 2026). A faint saucer button in the corner of the globe
// brings a flying saucer in from a far-off planet. Its two passengers look down at the earth, one says "Oh my God, this
// place is full of plastic.", the other "Let's go somewhere else.", and they fly off again. Our own drawing, no assets.
// Mounts itself on any page with a #gstage globe stage. With reduced motion the saucer fades in and out instead of flying.
(function () {
  const stage = document.getElementById('gstage');
  if (!stage || stage.querySelector('.ga-btn')) return;
  const LINES = [['a', 'Oh my God, this place is full of plastic.'], ['b', 'Let’s go somewhere else.']];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const css = document.createElement('style');
  css.textContent = `
.ga-btn{position:absolute;top:10px;right:10px;z-index:2;width:30px;height:30px;padding:4px;border:0;border-radius:50%;background:transparent;opacity:.32;cursor:pointer;transition:opacity .2s,background .2s}
.ga-btn:hover,.ga-btn:focus-visible{opacity:1;background:rgba(255,255,255,.08)}
.ga-btn:disabled{opacity:0;pointer-events:none}
.ga-btn svg{display:block;width:100%;height:100%}
.ga-sky{position:absolute;inset:0;z-index:5;pointer-events:none;overflow:hidden}
.ga-planet{position:absolute;top:18px;right:52px;width:46px;opacity:0}
.ga-ship{position:absolute;left:0;top:0;width:min(270px,42vw);transform-origin:50% 50%;will-change:transform,opacity}
.ga-bob svg{display:block;width:100%;overflow:visible}
.ga-bub{position:absolute;bottom:100%;left:50%;margin:0 0 -2px;max-width:min(230px,62vw);width:max-content;padding:8px 12px;border-radius:14px;background:#fff;color:#14213a;font:600 14px/1.3 Poppins,system-ui,sans-serif;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,.35);opacity:0;transform:translate(-50%,6px) scale(.92);transition:opacity .25s,transform .25s}
.ga-bub.on{opacity:1;transform:translate(-50%,0)}
.ga-bub::after{content:"";position:absolute;top:100%;border:8px solid transparent;border-top-color:#fff}
.ga-bub.a::after{left:28%}
.ga-bub.b::after{right:28%}
.ga-al .eyes{transition:transform .35s ease}
.ga-al[data-look="earth"] .eyes{transform:translate(-2.5px,2.5px)}
.ga-al.a[data-look="friend"] .eyes{transform:translate(2.6px,0)}
.ga-al.b[data-look="friend"] .eyes{transform:translate(-2.6px,0)}
.ga-al .mouth{transform-box:fill-box;transform-origin:center}
.ga-al.talk .mouth{animation:ga-yap .16s ease-in-out infinite alternate}
@keyframes ga-yap{from{transform:scaleY(.35)}to{transform:scaleY(1.5)}}
.ga-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
`;
  document.head.appendChild(css);

  const SAUCER_ICON = '<svg viewBox="0 0 30 30" aria-hidden="true"><path d="M9.5 13.5a5.5 5 0 0 1 11 0Z" fill="#bfe6ff" stroke="#fff" stroke-width="1"/><ellipse cx="15" cy="16" rx="12" ry="4" fill="#dfe6ee" stroke="#fff" stroke-width="1"/><circle cx="9" cy="16.4" r="1" fill="#ffd23f"/><circle cx="15" cy="17.2" r="1" fill="#ff6b6b"/><circle cx="21" cy="16.4" r="1" fill="#6be3ff"/></svg>';
  const lights = [-56, -37, -18, 0, 18, 37, 56].map((x, i) => `<circle cx="${x}" cy="${10 - Math.abs(x) / 14}" r="4" fill="${['#ffd23f', '#ff6b6b', '#6be3ff'][i % 3]}"><animate attributeName="opacity" values="1;.25;1" dur=".9s" begin="${(i * 0.13).toFixed(2)}s" repeatCount="indefinite"/></circle>`).join('');
  const SHIP = `<svg viewBox="-100 -74 200 124" aria-hidden="true">
  <defs>
    <linearGradient id="ga-hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f5f9"/><stop offset=".55" stop-color="#b5c1cd"/><stop offset="1" stop-color="#6e7c8b"/></linearGradient>
    <radialGradient id="ga-glass" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#e8f7ff" stop-opacity=".55"/><stop offset="1" stop-color="#7cc4f2" stop-opacity=".28"/></radialGradient>
    <radialGradient id="ga-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#9ff0ff" stop-opacity=".55"/><stop offset="1" stop-color="#9ff0ff" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="0" cy="30" rx="70" ry="16" fill="url(#ga-glow)"/>
  <path d="M-46-2A46 44 0 0 1 46-2Z" fill="#1d3a5e"/>
  <g class="ga-al a" data-look="earth">
    <path d="M-27 2c0-9 4-14 10-14s10 5 10 14Z" fill="#5fbf45"/>
    <path d="M-23-34l-5-12M-11-34l4-12" stroke="#5fbf45" stroke-width="2.2" stroke-linecap="round"/><circle cx="-28" cy="-46" r="3.2" fill="#ffd23f"/><circle cx="-7" cy="-46" r="3.2" fill="#ffd23f"/>
    <ellipse cx="-17" cy="-24" rx="12" ry="13.5" fill="#7ed957"/>
    <g class="eyes"><ellipse cx="-22" cy="-26" rx="4.2" ry="5.6" fill="#14213a"/><ellipse cx="-12" cy="-26" rx="4.2" ry="5.6" fill="#14213a"/><circle cx="-23" cy="-28" r="1.3" fill="#fff"/><circle cx="-13" cy="-28" r="1.3" fill="#fff"/></g>
    <ellipse class="mouth" cx="-17" cy="-15.5" rx="3.6" ry="1.6" fill="#2d5a1f"/>
  </g>
  <g class="ga-al b" data-look="earth">
    <path d="M7 2c0-8 4-12 10-12s10 4 10 12Z" fill="#9a6fe0"/>
    <path d="M17-36v-11" stroke="#9a6fe0" stroke-width="2.2" stroke-linecap="round"/><circle cx="17" cy="-48" r="3.4" fill="#6be3ff"/>
    <ellipse cx="17" cy="-23" rx="11.5" ry="12.5" fill="#b48cf0"/>
    <g class="eyes"><ellipse cx="17" cy="-25" rx="6.4" ry="6.8" fill="#fff"/><circle cx="17" cy="-24.4" r="3.8" fill="#14213a"/><circle cx="15.8" cy="-26" r="1.2" fill="#fff"/></g>
    <ellipse class="mouth" cx="17" cy="-14.5" rx="3.4" ry="1.5" fill="#4b2f80"/>
  </g>
  <path d="M-46-2A46 44 0 0 1 46-2Z" fill="url(#ga-glass)" stroke="#dff3ff" stroke-opacity=".75" stroke-width="1.5"/>
  <path d="M-32-24a40 36 0 0 1 22-14" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="0" cy="6" rx="94" ry="19" fill="url(#ga-hull)" stroke="#55626f" stroke-width="1.5"/>
  <ellipse cx="0" cy="0" rx="58" ry="7" fill="#dfe7ef" opacity=".7"/>
  ${lights}
  <ellipse cx="0" cy="23" rx="28" ry="6" fill="#8796a5" stroke="#55626f" stroke-width="1.2"/>
</svg>`;
  const PLANET = '<svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="11" fill="#c77dff"/><circle cx="19" cy="19" r="3" fill="#e0b3ff"/><circle cx="27" cy="27" r="2" fill="#9d4edd"/><ellipse cx="23" cy="24" rx="21" ry="5.5" fill="none" stroke="#ffd6a5" stroke-width="2.2" transform="rotate(-18 23 23)"/></svg>';

  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'ga-btn'; btn.innerHTML = SAUCER_ICON;
  btn.setAttribute('aria-label', 'Visitors from another planet'); btn.title = 'Visitors';
  stage.appendChild(btn);

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const run = (el, frames, opt) => el.animate(frames, {fill: 'forwards', ...opt}).finished.catch(() => {});

  async function visit() {
    btn.disabled = true; stage.dataset.egg = 'visitors'; // one treat at a time (globe-standoff.js hides its button too)
    const W = stage.clientWidth, H = stage.clientHeight;
    const sky = document.createElement('div'); sky.className = 'ga-sky';
    sky.innerHTML = `<div class="ga-planet">${PLANET}</div><div class="ga-ship"><div class="ga-bob">${SHIP}<p class="ga-bub a"></p><p class="ga-bub b"></p></div></div><p class="ga-sr" aria-live="polite"></p>`;
    stage.appendChild(sky);
    const ship = sky.querySelector('.ga-ship'), bob = sky.querySelector('.ga-bob'), planet = sky.querySelector('.ga-planet'), sr = sky.querySelector('.ga-sr');
    const sw = ship.offsetWidth, sh = sw * 124 / 200;
    // hover to the upper right of the middle, with room for the speech bubbles above and to each side
    const tx = Math.max(130, Math.min(W - 130, W * 0.66)) - sw / 2, ty = Math.max(84, H * 0.22);
    const at = (x, y, s, r) => `translate(${x}px, ${y}px) scale(${s}) rotate(${r}deg)`;
    const px = W - 75 - sw / 2, py = 41 - sh / 2; // the far planet, top right
    const al = {a: sky.querySelector('.ga-al.a'), b: sky.querySelector('.ga-al.b')};
    try {
      if (reduce) await run(ship, [{opacity: 0, transform: at(tx, ty, 1, 0)}, {opacity: 1, transform: at(tx, ty, 1, 0)}], {duration: 400});
      else {
        await run(planet, [{opacity: 0, transform: 'scale(.6)'}, {opacity: 1, transform: 'none'}], {duration: 500, easing: 'ease-out'});
        bob.animate([{transform: 'translateY(-5px)'}, {transform: 'translateY(5px)'}], {duration: 1300, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out'});
        await run(ship, [
          {transform: at(px, py, 0.04, 0), opacity: 0},
          {transform: at(px - W * 0.05, py + H * 0.06, 0.25, -10), opacity: 1, offset: 0.25},
          {transform: at(tx + W * 0.08, ty - H * 0.04, 0.75, 14), offset: 0.7},
          {transform: at(tx - 8, ty + 6, 1.04, -6), offset: 0.88},
          {transform: at(tx, ty, 1, 0), opacity: 1}
        ], {duration: 2600, easing: 'cubic-bezier(.3,.1,.3,1)'});
        planet.animate([{opacity: 1}, {opacity: 0.35}], {duration: 800, fill: 'forwards'});
      }
      await sleep(500);
      for (const [who, text] of LINES) {
        const bub = sky.querySelector('.ga-bub.' + who), other = al[who === 'a' ? 'b' : 'a'];
        al[who].dataset.look = 'friend'; other.dataset.look = 'friend';
        await sleep(250);
        bub.textContent = text; bub.classList.add('on'); al[who].classList.add('talk'); sr.textContent = text;
        await sleep(Math.max(1300, text.length * 55));
        al[who].classList.remove('talk');
        await sleep(900);
        bub.classList.remove('on');
        al[who].dataset.look = 'earth'; other.dataset.look = 'earth';
        await sleep(250);
      }
      if (reduce) await run(ship, [{opacity: 1, transform: at(tx, ty, 1, 0)}, {opacity: 0, transform: at(tx, ty, 1, 0)}], {duration: 400});
      else {
        await run(ship, [{transform: at(tx, ty, 1, 0)}, {transform: at(tx + 14, ty + 10, 1, 10)}], {duration: 350, easing: 'ease-out'});
        planet.animate([{opacity: 0.35}, {opacity: 1}], {duration: 500, fill: 'forwards'});
        await run(ship, [
          {transform: at(tx + 14, ty + 10, 1, 10), opacity: 1},
          {transform: at(tx - W * 0.1, ty - H * 0.12, 0.6, -14), opacity: 1, offset: 0.45},
          {transform: at(px, py, 0.04, -20), opacity: 0}
        ], {duration: 1500, easing: 'cubic-bezier(.55,0,.75,.4)'});
        await run(planet, [{opacity: 1}, {opacity: 0, transform: 'scale(.6)'}], {duration: 500, easing: 'ease-in'});
      }
    } finally {
      sky.remove(); delete stage.dataset.egg; btn.disabled = false;
    }
  }
  btn.addEventListener('click', () => { if (!btn.disabled && !stage.dataset.egg) visit(); });
})();
