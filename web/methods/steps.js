/* Click-through methods figure (round 7). Needs world.js (window.buildWorld), island.js (window.buildIsland) and sprites.json.
   The viewer moves one step at a time with the numbered buttons, Back/Next or the arrow keys;
   each step moves the camera, shows its labels and its explanation, then waits.
   The viewer can also look around on their own: drag to move, wheel / pinch / +− to zoom, and click a place
   (a hotspot) for a card that says what happens there and which step covers it.
   The town is one municipality of an invented island country (island.js). The figure opens on the whole island, then its
   province, then the town (three clicks before step 1), so the viewer knows from the start that the town is a small part of a
   country; at step 5 every municipality's emissions rise as a column and are added up; clicking a municipality shows its numbers. */
(() => {
const root = document.querySelector('.mf'); if (!root) return;
const BASE = root.dataset.base || '';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// MFA fates, in the site's terms and colours (shares from SPOT's 2020 release, world means)
const FATE = ['Recycled', 'Composted', 'Incinerated', 'Controlled disposal', 'Uncontrolled disposal', 'Lost in collection', 'Uncollected', 'Littered'];
const COL = ['#2f9e53', '#9bc27d', '#8a8c8f', '#4a78b0', '#a97c50', '#f2b044', '#de6133', '#edc721'];
const BURNC = '#e4292c', DEBC = '#edc721';
const AGG = {"muns": [{"name": "Lagos", "state": "Lagos", "pop": 11849170.34, "wg": 3581547.04, "shares": [9.157, 0.912, 0, 0, 41.304, 0.221, 48.02, 0.385], "em": 306498.54, "burn": 160427.85, "deb": 146070.7}, {"name": "Port Harcourt", "state": "Rivers", "pop": 1128396.95, "wg": 298522.57, "shares": [10.767, 0.481, 0, 0, 43.018, 0.226, 45.139, 0.37], "em": 20409.86, "burn": 10998.61, "deb": 9411.25}, {"name": "Malumfashi", "state": "Katsina", "pop": 267035.83, "wg": 58159.94, "shares": [6.881, 0.271, 0, 0, 34.346, 0.375, 57.198, 0.929], "em": 4588.75, "burn": 2307.22, "deb": 2281.53}, {"name": "Bakassi", "state": "Cross River", "pop": 45079.3, "wg": 11019.99, "shares": [6.241, 0.29, 0, 0, 39.061, 0.378, 53.243, 0.786], "em": 825.88, "burn": 424.47, "deb": 401.41}],
  "nga": {"n": 756, "pop": 208261372.47, "wg": 48557197.04, "shares": [8.393, 0.355, 0, 0, 37.047, 0.355, 53.032, 0.818], "em": 3586860.78, "burn": 1837563.29, "deb": 1749297.5},
  "ssa": {"n": 51, "em": 13502482.42, "burn": 6136190.31, "deb": 7366292.12},
  "world": {"em": 53919536.23, "burn": 29971426.82, "deb": 23948109.41, "shares": [12.276, 2.544, 7.439, 38.057, 24.155, 0.406, 14.646, 0.477]}, "rest": 752};

const PAPER = [null,
  "Activity data from four global and two national waste management databases were checked for errors, harmonised to a consistent basis and corrected where needed. The result is the first quality-controlled, city-level solid waste database with worldwide coverage, representing 12.2% of the world's population across every World Bank income group.",
  "Quantile regression random forest models use national and sub-national socio-economic indicators to predict waste management data, with their uncertainty, for all 50,702 municipalities in the world.",
  "A Monte Carlo material flow analysis (5,000 iterations) maps municipal solid waste and its plastic through 81 processes after use, from generation and collection to sorting, recycling, recovery and disposal, for each municipality.",
  "Sub-models estimate the plastic that escapes from uncollected waste, littering, the collection system, uncontrolled disposal, and rejects from sorting and reprocessing. They use data on behaviour, material value, socio-economic development, population density and waste management performance, and split emissions into open burning and debris.",
  "Municipal flows and their uncertainty are added up to the national scale, in line with reporting for SDG indicator 11.6.1, then to regional and global scales."];

const SHORT = ['Overview', 'Data', 'Predict', 'Flows', 'Emissions', 'Add up'];
const TITLE = ['A town that could be anywhere', 'Start from measured data', 'Predict the rest, with a range', 'Follow the waste', 'Find the plastic that escapes', 'Add it all up'];
const TEXT = [
  "",
  "We gathered what towns and cities have measured: how much waste people produce, how much is collected, what it is made of and where it ends up. Records from four global and two national databases were checked for errors and put on one footing.",
  "Most places have never measured their waste. Machine learning models, trained on the places that have, predict the same figures for every municipality from social and economic indicators. Each prediction comes with a range, and that uncertainty is carried through every later step.",
  "For each municipality, a material flow model traces the waste, and the plastic in it, through 81 processes: collected or not, sorted, recycled, composted, incinerated or put in landfill. It runs 5,000 times with different plausible values, so every flow has a range.",
  "Five sub-models estimate the plastic that gets out of the waste system. Each source is split into plastic burned in the open, which goes up as smoke, and debris, which stays on land or washes into rivers and the sea.",
  "Back out to the whole of Calvessa. Each of its 31 municipalities has its emissions worked out the same way as the town's, with a range, then they are added up by province or state and into a national inventory. One municipality's range is wide; added together, the national range is much narrower."];
// step 0 comes in three views, one click each: the whole island country, the town's province, then the town
const INTRO = ['The country', 'The province', 'The municipality'];

// camera: the part of the town (screen units of the town drawing) to fit in the stage
const RECT = W => { const B = W.box; return [[B[0], B[1] + 50, B[2], B[3]], [262, 205, 800, 540], [180, 150, 920, 560], [B[0], B[1] + 70, B[2], B[3]], [360, 110, 1300, 560], IS ? IS.view : B]; };
const IBOX = () => IS ? IS.box : [-4259, -1658, 2179, 2207];       // the island drawing (a close guess until it has been drawn)

let isT = 0, SPR, W, svg, cam, IS, ov, V, cur = -1, timers = [], shown = [], life, lv, HOT, card = -1, user = false, dragged = false, isOn = false, lifeOff = false, sumRaf = 0, lvl = 0, per = 0, intro = 0;
const $ = s => root.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const f1 = v => Math.round(v * 10) / 10;
const pct = v => (v >= 9.95 ? Math.round(v) : f1(v)) + '%';
const t = v => v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 1 : 2) + ' Mt' : Math.round(v).toLocaleString('en-GB') + ' t';
const ppl = v => v >= 1e6 ? (v / 1e6).toFixed(1) + ' million' : Math.round(v / 1000) + ',000';

function icon(id, size) {
  const s = SPR.sprites[id], [x0, y0, x1, y1] = s.box, w = x1 - x0, h = y1 - y0, m = Math.max(w, h);
  return `<svg viewBox="${x0 - (m - w) / 2} ${y0 - (m - h) / 2} ${m} ${m}" width="${size}" height="${size}" aria-hidden="true">${s.svg}</svg>`;
}
// the keys for step 4 match the town: open burning a red dotted line rising to a chevron, debris yellow dots drifting with bits of litter
const BURN = () => `<svg class="ki burn" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M7 18c1.5-4 6-5 5.4-13" fill="none" stroke="#de4e2b" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="0 4.6"/><path d="M9.2 7.4L12.3 3.6L15.2 7.6" fill="none" stroke="#de4e2b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const DEB = () => `<svg class="ki deb" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M2.5 6.5c5 0 7 7 15 9" fill="none" stroke="#e0b100" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="0 4.6"/><rect x="13.6" y="11" width="4.2" height="2.6" rx=".4" transform="rotate(-24 15.7 12.3)" fill="#6eaada" stroke="#231f20" stroke-width=".8"/><path d="M4 10.6l2.6-.9.6 2.2-2.4.6z" fill="#fff" stroke="#231f20" stroke-width=".8" stroke-linejoin="round"/></svg>`;
const tile = (id, cls) => { const s = SPR.sprites[id], [x0, y0, x1, y1] = s.box; return `<svg class="${cls || 'tile'}" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${s.svg}</svg>`; };
const lab = (small, span, pre) => `${pre || ''}<div><small>${small}</small><span>${span}</span></div>`;

// the five emission sources (and where debris goes), for step 4
const SRC = [[[500, 690, 8], [-20, 100], 'Uncollected waste', 'Burned in yards, dumped nearby', () => BURN() + DEB()],
  [[880, 520, 2], [50, -50], 'Littering', 'Dropped on the beach and streets', () => DEB()],
  [[220, 618, 8], [-30, -70], 'Collection system', 'Spills from skips and carts', () => DEB()],
  ['dumpfire', [-70, -46], 'Uncontrolled disposal', 'A fire on the open dump; bits blow away', () => BURN() + DEB()],
  [null, [-120, -40], 'Sorting rejects', 'Burned or dumped at the yard', () => BURN() + DEB()],
  [[800, 712, 0], [80, 40], 'Debris', 'Washed down the river to the sea', () => DEB()]];
// places to click while looking around: at = [p, q, z], r = size in town units, s = the steps that cover it
const PLACES = sp => [
  {at: [200, 400, 10], r: 46, t: 'Homes', x: 'Every household makes waste. How much each person makes a day is one of the first numbers SPOT needs for each municipality.', s: [1, 2]},
  {at: sp.cbd, r: 62, t: 'Offices and hotels', x: 'Businesses in the town centre add their waste to what households put out.', s: [1, 2]},
  {at: sp.hall, r: 32, t: 'City Hall', x: 'The council runs the waste service: it plans the collection rounds, pays for the landfill and keeps the records, down to every weighbridge ticket. Figures that councils report, gathered into national and global databases, are the measured data SPOT starts from.', s: [1], f: 1},
  {at: sp.market, r: 34, t: 'Market', x: 'Stalls and shops make waste too, much of it food and packaging.', s: [1, 2]},
  {at: sp.study, r: 30, t: 'Waste characterisation study', x: 'A small team sorts a sample of the town\'s waste by material and weighs each tub. Studies like this tell SPOT what the waste is made of, and how much of it is plastic.', s: [1, 2]},
  {at: sp.skip, r: 20, t: 'Collection', x: 'Dust carts and lorries pick up from skips, bins and doorsteps. Some waste spills or is lost on the way.', s: [1, 3, 4]},
  {at: sp.landfill, r: 58, t: 'Sanitary landfill', x: 'Controlled disposal. Every load is weighed in at the gate and tipped on the working face, where a compactor crushes it down. Soil covers it at the end of each day, and a liner underneath catches what drains out.', s: [3]},
  {at: sp.lfyard, r: 22, t: 'Landfill yard', x: 'The site office keeps the weighbridge records. The soil heap is for covering each day\'s waste, so it does not blow about or draw gulls and rats.', s: [3]},
  {at: sp.inc, r: 38, t: 'Incinerator', x: 'Waste is burned under control, usually to make electricity.', s: [3]},
  {at: sp.rec, r: 30, t: 'Recycling centre', x: 'Sorted plastic, paper, glass and metal are baled and sent to be made into new things.', s: [3]},
  {at: sp.rejects, r: 16, t: 'Sorting yard', x: 'Waste pickers sell what they have gathered. What cannot be sold, the rejects, is dumped or burned here.', s: [3, 4]},
  {at: sp.comp, r: 32, t: 'Composting', x: 'Food and garden waste is turned into compost for the fields.', s: [3]},
  {at: sp.dump, r: 40, t: 'Open dump', x: 'Uncontrolled disposal: waste is tipped in the open and piles up into a mound. Waste pickers climb it for anything they can sell, cows graze on it, light plastic blows away, and fires break out and smoulder.', s: [3, 4]},
  {at: sp.pstore, r: 16, t: "Pickers' store", x: 'Waste pickers carry what they find on the dump down to their store, sort it into bottles, cans, card and film, and weigh it before it is sold on. In many towns, waste pickers do much of the recycling.', s: [3], f: 1},
  {at: sp.home, r: 26, t: 'Uncollected waste', x: 'Where no one collects, people burn their waste in the yard or dump it nearby.', s: [3, 4]},
  {at: sp.dump2, r: 20, t: 'Dump by the river', x: 'Waste dumped by the water burns, and what is left washes away downstream.', s: [4]},
  {at: sp.beach, r: 34, t: 'Beach', x: 'Litter dropped on the beach and in the streets is one of the ways plastic escapes. Left on the sand, it is soon washed into the sea.', s: [4]},
  {at: sp.mouth, r: 30, t: 'River mouth', x: 'Debris from the dumps, streets and drains is carried down the river to the sea.', s: [4]},
  // round 7: the land round the old town. f = offered under "Look closer"; o = outside what SPOT counts
  {at: sp.hamlet, r: 44, t: 'Village with no collection', x: 'No dust cart comes here. Each household burns its waste, buries it or tips it nearby. Worldwide, about two thirds of plastic emissions come from waste that is never collected.', s: [3, 4], f: 1},
  {at: sp.park, r: 40, t: 'Park after a festival', x: 'Litter is waste dropped where it was used. In richer countries, where nearly all waste is collected, littering is the largest source of plastic emissions. Street sweeping picks much of it up.', s: [4], f: 1},
  {at: sp.transfer, r: 30, t: 'Transfer station', x: 'Dust carts tip their loads here and one big lorry takes it on to the landfill, which saves every cart the long drive.', s: [3]},
  {at: sp.hwrc, r: 30, t: 'Household recycling centre', x: 'People bring what the dust cart will not take and put each material in its own skip.', s: [3]},
  {at: sp.depot, r: 26, t: 'Dust cart depot', x: 'Where the collection crews start and end the day. How much of a town they reach is one of the numbers that matters most.', s: [1, 3]},
  {at: sp.shop, r: 30, t: 'Supermarket', x: 'Most plastic packaging comes home from the shops. The bottle banks and the deposit machine by the door take some of it back.', s: [1]},
  {at: sp.factory, r: 34, t: 'Packaging factory', x: 'Where the plastic starts. SPOT picks up the story later, once a product has been used and thrown away.', s: [], o: 1},
  {at: sp.capped, r: 30, t: 'Capped landfill', x: 'A finished part of the landfill, sealed with clay and soil and grassed over. Gas vents come up through the cap, and solar panels use the space.', s: [3]},
  {at: sp.reproc, r: 34, t: 'Plastics reprocessor', x: 'Bales of sorted plastic are washed, shredded and melted into pellets for new products. What cannot be used, the rejects, is sometimes dumped or burned out the back.', s: [3, 4], f: 1},
  {at: sp.fishing, r: 34, t: 'Fishing village', x: 'The tide brings plastic back up the beach, and the boats bring it up in their nets.', s: [4]},
  {at: sp.cleanup, r: 30, t: 'Beach clean', x: 'Volunteers bag what has washed up. A clean-up helps the beach, but more arrives with every tide until the sources are dealt with.', s: [4], f: 1},
  {at: sp.ship, r: 30, t: 'Waste for export', x: 'Bales of plastic waste on their way to be recycled in another country. Exports of plastic waste are not counted in SPOT.', s: [], o: 1, f: 1},
  {at: sp.drift, r: 26, t: 'Floating debris', x: 'Wind and currents gather floating plastic into drifts. The rest sinks, breaks into small pieces or washes back ashore.', s: [4]},
  {at: sp.seabed, r: 26, t: 'Under the water', x: 'Plastic does not float for ever. It sinks to the sea bed and breaks into tiny pieces, and fish and other animals eat it.', s: [4], f: 1},
  {at: sp.gate, r: 16, t: 'Weighbridge', x: 'Every load is weighed on its way in to the landfill. Records like these are the measured data SPOT starts from.', s: [1, 3]},
  {at: sp.gas, r: 16, t: 'Landfill gas', x: 'Buried waste gives off gas as it rots. Wells draw it off to an engine that makes electricity, and a flare burns the rest.', s: [3], f: 1},
  {at: sp.leachate, r: 18, t: 'Leachate pond', x: 'Liquid that drains through the waste is caught by the liner under the landfill and treated here, so that it does not reach the river.', s: [3]},
  {at: sp.junk, r: 18, t: 'Junk shop', x: 'Waste pickers sell the plastic, metal and card they have collected, by weight. In many towns most recycling starts this way.', s: [3], f: 1},
  {at: sp.mangrove, r: 16, t: 'Mangroves', x: 'Roots at the water\'s edge trap floating plastic, where it breaks into smaller and smaller pieces.', s: [4]},
  {at: sp.flytip, r: 16, t: 'Dumped by the road', x: 'Waste dumped in a lay-by instead of being taken to a proper site. Where collection is missing or costs money, roadsides, gullies and empty plots fill up like this.', s: [4]},
  {at: sp.net, r: 22, t: 'Fishing gear', x: 'Nets and lines lost at sea are plastic too, and they go on catching. Sea-based sources are not counted in SPOT.', s: [], o: 1, f: 1},
  {at: sp.boom, r: 14, t: 'Litter boom', x: 'A floating boom holds back some of the plastic drifting downstream. It only stops what floats, and someone has to empty it.', s: [4], f: 1},
  {at: sp.drain, r: 12, t: 'Storm drain', x: 'Litter swept off the streets ends up in the drains, and the drains empty into the river.', s: [4]},
  {at: sp.bear, r: 12, t: 'A bear', x: 'Passing through. A nod to Bear Bones Science, whose drawings this town is built from.', s: [], f: 1}];
// labels for each step: at = [p, q, z] on the plateau, d = leader offset in px
function PINS() {
  const range = (a, b, m) => `<span class="rg"><i style="left:${a}%;width:${b - a}%"></i><b style="left:${m}%"></b></span>`;
  const sw = i => `<i class="sw" style="background:${COL[i]}"></i>`;
  const sh = AGG.world.shares, sp = W.spots;
  return [
    [],
    [{at: [200, 400, 10], d: [36, -84], h: lab('Waste generated', 'kg per person a day')},
     {at: sp.study, d: [44, 54], h: lab('What it is made of', 'share that is plastic')},
     {at: [220, 618, 8], d: [74, 18], h: lab('Collected', 'share picked up')},
     {at: [50, 680, 0], d: [-56, 46], h: lab('Where it goes', 'landfill, recycling, burning')},
     {at: sp.hall, d: [-10, -80], h: lab('City Hall', 'runs the service, keeps the records')}],
    [{at: [200, 400, 10], d: [-56, -74], h: lab('Waste generated', 'Predicted' + range(22, 64, 41))},
     {at: sp.study, d: [44, 50], h: lab('What it is made of', 'Predicted' + range(30, 58, 45))},
     {at: [220, 618, 8], d: [70, 18], h: lab('Collected', 'Predicted' + range(40, 86, 66))},
     {at: [50, 680, 0], d: [-54, 46], h: lab('Where it goes', 'Predicted' + range(15, 55, 33))}],
    [[0, ...sp.rec, 60, 30], [1, ...sp.comp, -64, 24], [2, ...sp.inc, 56, -40], [3, 50, 680, 0, -40, 50], [4, ...sp.dumptop, -20, -66], [6, 500, 690, 8, -40, 66], [7, 880, 520, 2, 56, 20]]
      .map(([i, p, q, z, dx, dy]) => ({at: [p, q, z], d: [dx, dy], h: sw(i) + lab(FATE[i], pct(sh[i])), c: sw(i) + `<span>${pct(sh[i])}</span>`})),
    SRC.map((v, j) => ({at: typeof v[0] === 'string' ? sp[v[0]] : v[0] || sp.rejects, d: v[1], h: lab(v[2], v[3], v[4]()), c: j < 5 ? `<b class="no">${j + 1}</b>` : DEB()})),
    []];
}

// ---------------------------------------------------------------- build
function build() {
  root.innerHTML = `<div class="top"><div class="stage" aria-label="A town drawn as a diorama, with labels for the current step">
      <div class="cam"><div class="world"></div><div class="load">Drawing the town…</div></div><div class="hot"></div><div class="pins"></div>
      <nav class="crumb" aria-label="Where you are" hidden></nav><div class="isum" aria-live="off"></div>${lvsHTML('st')}<div class="agg" aria-label="The same sum with real data"></div>
      <div class="zb"><button class="zi" type="button" aria-label="Zoom in">+</button><button class="zo" type="button" aria-label="Zoom out">−</button><button class="zw" type="button" aria-label="See the whole island" title="See the whole island"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M2.6 12.2c.6-3 3.300-5.200 6.400-5.400 2.300-.2 3.200 1 5 .9 1.600-.1 3.100 1.300 3.300 3 .3 2.400-2 3.900-4.600 4.300-3 .5-6.800.6-8.800-.4-1-.5-1.500-1.300-1.300-2.400Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12.600" cy="10.700" r="1.500" fill="currentColor"/></svg></button><button class="zr" type="button" aria-label="Back to this step's view" title="Back to this step's view"><svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M4.6 7.4A6.2 6.2 0 1 1 3.8 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M3.2 3.4v4.6h4.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
      <div class="card" role="dialog" aria-live="polite" hidden></div>
      <div class="hint" aria-hidden="true"><span class="ms">Drag to look around, scroll to zoom, click a place to find out more</span><span class="tc">Pinch to zoom, tap a place to find out more</span></div></div>
    <div class="panel" aria-live="polite"></div></div>
    <nav class="bar" aria-label="Steps"><button class="nav back" type="button">‹ Back</button>
      <ol class="dots">${[1, 2, 3, 4, 5].map(i => `<li><button type="button" data-i="${i}" aria-label="Step ${i}: ${SHORT[i]}"><b>${i}</b><span>${SHORT[i]}</span></button></li>`).join('')}</ol>
      <button class="nav next" type="button">Start ›</button></nav>`;
  wireSG($('.stage'));
  $('.back').onclick = back;
  $('.next').onclick = next;
  root.querySelectorAll('.dots button').forEach(b => b.onclick = () => go(+b.dataset.i));
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape' && card >= 0) { closeCard(); return; }
    if (e.key === 'ArrowRight' && cur < 5) { next(); e.preventDefault(); }
    if (e.key === 'ArrowLeft' && (cur > 0 || intro > 0)) { back(); e.preventDefault(); }
  });
}

function fx() {
  const S = W.S, P = (p, q, z) => S(p, q, z || 0).map(v => v.toFixed(1)).join(' ');
  const sh = AGG.world.shares, O = [215, 420, 14];
  // arcs from the homes to where the waste ends up, width by world share
  const sp = W.spots, ends = [[0, ...sp.rec], [1, ...sp.comp], [2, ...sp.inc], [3, 60, 676, 2], [4, ...sp.dumptop], [6, 500, 690, 8], [7, 880, 520, 2]];
  let a = '';
  ends.slice().sort((x, y) => sh[y[0]] - sh[x[0]]).forEach((e, j) => {
    const [i, p1, q1, z1] = e, dist = Math.hypot(p1 - O[0], q1 - O[1]), H = 40 + dist * .12;
    const pts = []; for (let k = 0; k <= 32; k++) { const u = k / 32; pts.push(S(O[0] + (p1 - O[0]) * u, O[1] + (q1 - O[1]) * u, O[2] + (z1 - O[2]) * u + H * Math.sin(Math.PI * u))); }
    const d = 'M' + pts.map(v => v[0].toFixed(1) + ' ' + v[1].toFixed(1)).join('L'), w = 2.2 + sh[i] * .32, del = `style="transition-delay:${j * 160}ms"`;
    a += `<path class="arc" pathLength="1" d="${d}" stroke="#fff" stroke-width="${(w + 2.4).toFixed(1)}" ${del}/><path class="arc" pathLength="1" d="${d}" stroke="${COL[i]}" stroke-width="${w.toFixed(1)}" ${del}/>` +
         `<path class="flow" d="${d}" stroke-width="${Math.max(1.2, w * .35).toFixed(1)}"/>`;
  });
  a += `<circle cx="${S(...O)[0]}" cy="${S(...O)[1]}" r="5" fill="#fff" stroke="#16273a" stroke-width="1.5"/>`;
  // fires glowing and debris washing down the river (step 4)
  const glow = [[500, 690, 4], [562, 726, 4], [484, 250, 4], [682, 706, 5], [sp.dumpfire[0], sp.dumpfire[1], sp.dumpfire[2] + 3], [sp.rejects[0] + 2, sp.rejects[1], 5]].map(v => { const s = S(...v); return `<circle class="glow" cx="${s[0].toFixed(1)}" cy="${s[1].toFixed(1)}" r="16" fill="url(#mfglow)"/>`; }).join('');
  const riv = [[790, 134], [818, 150], [812, 172], [772, 200], [728, 212], [694, 246], [690, 296], [708, 342], [684, 392], [646, 424], [624, 466], [630, 498], [622, 528], [606, 556], [600, 586], [614, 614], [648, 636], [694, 654], [740, 672], [772, 688], [798, 700], [822, 712], [848, 726], [876, 740], [905, 752]];
  const dr = 'M' + riv.map(v => P(v[0], v[1], 0)).join('L');
  svg.insertAdjacentHTML('beforeend', `<defs><radialGradient id="mfglow"><stop offset="0" stop-color="#ffb02e" stop-opacity=".9"/><stop offset=".5" stop-color="#f26a1b" stop-opacity=".35"/><stop offset="1" stop-color="#f26a1b" stop-opacity="0"/></radialGradient></defs>
    <g class="fx fx3">${a}</g><g class="fx fx4">${glow}<path class="flow deb" d="${dr}" stroke-width="3"/></g>`);
}

function aggHTML() {
  const bar = s => `<div class="mini">${s.map((v, i) => `<i style="width:${v}%;background:${COL[i]}"></i>`).join('')}</div>`;
  const em = (b, d) => `<div class="mini" style="height:7px;margin-top:3px"><i style="width:${b / (b + d) * 100}%;background:${BURNC}"></i><i style="width:${d / (b + d) * 100}%;background:${DEBC}"></i></div>`;
  const tiles = ['ct0', 'ct2', 'ct3', 'ct1'];
  let h = '<button class="aggx" type="button">‹ Back to the island</button><div class="muns">' + AGG.muns.map((m, i) => `<div class="mun it" style="--d:${150 + i * 200}ms">${tile(tiles[i])}<h5>${esc(m.name)}${m.state !== m.name ? ` <span>${esc(m.state)}</span>` : ''}</h5><div class="nt">${ppl(m.pop)} people · ${t(m.wg)} waste a year</div>${bar(m.shares)}<div class="nt" style="grid-column:2">Plastic emitted: <b style="color:var(--ink)">${t(m.em)}</b>${em(m.burn, m.deb)}</div></div>`).join('') +
    `<div class="more it" style="--d:950ms">+ ${AGG.rest} more municipalities in Nigeria</div></div>`;
  const N = AGG.nga, S = AGG.ssa, Wd = AGG.world;
  h += `<div class="right"><div class="nat it" style="--d:1500ms">${tile('regional')}<h4>Nigeria</h4><div class="nt">${N.n} municipalities · ${ppl(N.pop)} people</div>${bar(N.shares)}<div class="fig2" style="grid-column:1/-1"><div><b>${t(N.wg)}</b>waste a year</div><div><b>${t(N.em)}</b>plastic emitted</div></div></div>`;
  const row = (name, v, n, b, d, j) => `<div class="r it" style="--d:${j}ms"><h5>${name}</h5><span class="v">${t(v)}</span><div class="hb"><i style="--w:${b / Wd.em * 100}%;--d:${j + 200}ms;background:${BURNC}"></i><i style="--w:${d / Wd.em * 100}%;--d:${j + 200}ms;background:${DEBC}"></i></div><div class="nt">${n}</div></div>`;
  h += `<div class="lad">${row('Nigeria', N.em, `${t(N.burn)} open burned · ${t(N.deb)} debris`, N.burn, N.deb, 2000)}<div class="ar it" style="--d:2500ms">↓ plus 50 more countries</div>` +
    `${row('Sub-Saharan Africa', S.em, S.n + ' countries', S.burn, S.deb, 2700)}<div class="ar it" style="--d:3200ms">↓ plus every other region</div>` +
    `${row('World', Wd.em, `plastic emitted in 2020: ${Math.round(Wd.burn / Wd.em * 100)}% open burned, ${Math.round(Wd.deb / Wd.em * 100)}% debris`, Wd.burn, Wd.deb, 3400)}</div></div>`;
  return h;
}

function lines() {
  const st = $('.stage'), agg = $('.agg'), old = agg.querySelector('.lines'); if (old) old.remove();
  if (!root.classList.contains('real') || innerWidth <= 640) return;
  const r0 = agg.getBoundingClientRect(), nat = agg.querySelector('.nat').getBoundingClientRect();
  let s = `<svg class="lines" width="${r0.width}" height="${r0.height}" aria-hidden="true">`;
  agg.querySelectorAll('.mun,.more').forEach((m, j) => { const r = m.getBoundingClientRect(), x0 = r.right - r0.left, y0 = r.top + r.height / 2 - r0.top, x1 = nat.left - r0.left, y1 = nat.top + nat.height / 2 - r0.top;
    s += `<path pathLength="1" d="M${x0} ${y0}C${x0 + 24} ${y0} ${x1 - 24} ${y1} ${x1} ${y1}" fill="none" stroke="#f6a542" stroke-width="2" style="--d:${1150 + j * 120}ms"/>`; });
  agg.insertAdjacentHTML('afterbegin', s + '</svg>');
  const L = agg.querySelector('.lines'); void L.getBoundingClientRect(); requestAnimationFrame(() => L.classList.add('on'));
}

// ---------------------------------------------------------------- panel
const lvsHTML = cls => { const b = (k, v, lab) => `<button type="button" data-${k}="${v}" aria-pressed="${(k === 'l' ? lvl : per) === v}">${lab}</button>`;
  return `<div class="lvs ${cls}"><div class="sg" role="group" aria-label="Add up by">${b('l', 0, 'Municipalities')}${b('l', 1, 'Provinces')}${b('l', 2, 'Island')}</div><div class="sg" role="group" aria-label="Show">${b('p', 0, 'Total')}${b('p', 1, 'Per person')}</div></div>`; };
const wireSG = el => el.querySelectorAll('.sg button').forEach(b => b.onclick = () => { if (!IS) return; closeCard(); if (b.dataset.l) setView(+b.dataset.l, per); else setView(lvl, +b.dataset.p); });
// step 0's three views: what each one says, and the button that moves on
function introHTML() {
  const pr = provName(), n = IS ? IS.regs[IS.town.reg].muns.length : 10, all = IS ? IS.muns.length : 31;
  if (intro === 0) return `<h3>Start with a whole country</h3><p>This is Calvessa, an invented island country with four provinces or states and ${all} municipalities. A country's plastic pollution is often given as one national figure. SPOT builds it from the bottom up instead, municipality by municipality, for all 50,702 in the world.</p><p class="mfn">The marked town, ${esc(townName())}, is the one we will follow. Its province first.</p><button class="start" type="button">Zoom into ${esc(pr)} province ›</button>`;
  if (intro === 1) return `<h3>Then one province</h3><p>${esc(pr)} province is one of Calvessa's four. It has ${n} municipalities, from busy towns to farming villages, and each one collects and gets rid of its waste in its own way.</p><p class="mfn">${esc(townName())}, on the coast, is the town we follow through the five steps.</p><button class="start" type="button">Zoom into ${esc(townName())} ›</button>`;
  return `<h3>${TITLE[0]}</h3><p>${esc(townName())} is one of ${esc(pr)} province's ${n} municipalities, and it stands in for any of the 50,702 in the world. Click through the five steps to see how each part is worked out, or look around and click a place. At step 5 the town is added back into its province and the whole country.</p>`;
}
function panel(i) {
  const p = $('.panel'), sh = AGG.world.shares;
  let x = i ? `<div class="k"><b>${i}</b>Step ${i} of 5</div>` : `<div class="k">How SPOT works · ${INTRO[intro]}</div>`;
  x += i ? `<h3>${TITLE[i]}</h3><p>${TEXT[i]}</p>` : introHTML();
  if (i === 1 || i === 2) {
    const cells = Array.from({length: 100}, (_, j) => j < 12 ? `<i class="m" style="--d:${300 + j * 70}ms"></i>` : i === 2 ? `<i class="p" style="--d:${250 + (j - 12) * 14}ms"></i>` : '<i></i>').join('');
    x += i === 1 ? `<div><div class="big" data-count="12.2">0%</div><div class="mfn">of the world's population lives where waste has been measured</div></div>`
                 : `<div><div class="big">50,702</div><div class="mfn">municipalities, every one given predicted figures</div></div>`;
    x += `<div class="waf" aria-hidden="true">${cells}</div><div class="wl"><span><i style="background:var(--or)"></i>Measured: 12.2% of the world's population</span>${i === 2 ? '<span><i style="background:var(--blue)"></i>Predicted, with a range: everyone else</span>' : ''}</div>`;
  }
  if (i === 3) x += `<div class="mfn">Where the world's municipal waste goes, 2020</div><div class="sbar">${sh.map((v, j) => `<i style="width:${v}%;background:${COL[j]}" title="${FATE[j]} ${pct(v)}"></i>`).join('')}</div>
    <div class="sleg">${FATE.map((n, j) => `<span><i style="background:${COL[j]}"></i>${n}<b>${pct(sh[j])}</b></span>`).join('')}</div><div class="mfn">The arrows on the town use the same colours, widths by share.</div>`;
  if (i === 4) x += `<ol class="srcs">${SRC.map((v, j) => `<li>${j < 5 ? `<b class="no">${j + 1}</b>` : DEB()}<span><b>${v[2]}:</b> ${v[3][0].toLowerCase() + v[3].slice(1)}</span></li>`).join('')}</ol><div class="key"><i>${BURN()}Open burning</i><i>${DEB()}Debris</i></div><div class="mfn sh4">Worldwide, the paper finds uncollected waste gives 68% of plastic emissions, uncontrolled disposal 25% and sorting rejects about 2%. In richer countries littering is the biggest source.</div>`;
  if (i === 5) { const N = AGG.nga, S = AGG.ssa, Wd = AGG.world;
    const row = (name, v, n, b, d, j) => `<div class="r it" style="--d:${j}ms"><h5>${name} <span>${n}</span></h5><span class="v">${t(v)}</span><div class="hb"><i style="--w:${b / Wd.em * 100}%;--d:${j + 200}ms;background:${BURNC}"></i><i style="--w:${d / Wd.em * 100}%;--d:${j + 200}ms;background:${DEBC}"></i></div></div>`;
    x += `${lvsHTML('pn')}
      <div class="key"><i><span style="width:14px;height:10px;border-radius:2px;background:${BURNC}"></span>Open burned</i><i><span style="width:14px;height:10px;border-radius:2px;background:${DEBC}"></span>Debris</i><i><span class="whk"></span>Range</i></div>
      <div class="mfn">SPOT does this with real data. Plastic emitted in 2020 (means):</div><div class="lad">${row('Nigeria', N.em, N.n + ' municipalities', N.burn, N.deb, 2600)}${row('Sub-Saharan Africa', S.em, S.n + ' countries', S.burn, S.deb, 3000)}${row('World', Wd.em, 'every region', Wd.burn, Wd.deb, 3400)}</div>`; }
  if (PAPER[i]) x += `<details><summary>In the paper's words</summary><p>${PAPER[i]}</p></details>`;
  if (i === 0 && intro === 2) x += `<button class="start" type="button">Start with step 1</button><div class="find"><div class="mfn">Or look closer</div><div class="chips">${(HOT || []).map((h, j) => h.f ? `<button type="button" data-j="${j}">${esc(h.t)}</button>` : '').join('')}</div></div>`;
  p.innerHTML = x; p.classList.remove('swap'); void p.offsetWidth; p.classList.add('swap');
  const b = p.querySelector('.start'); if (b) b.onclick = next;
  p.querySelectorAll('.find button').forEach(b2 => b2.onclick = () => flyTo(+b2.dataset.j));
  wireSG(p);
  const c = p.querySelector('[data-count]');
  if (c) { const to = +c.dataset.count, t0 = performance.now() + 300, dur = reduced ? 0 : 1100;
    const tick = now => { const u = dur ? Math.max(0, Math.min(1, (now - t0) / dur)) : 1; c.textContent = (to * (1 - (1 - u) ** 3)).toFixed(1) + '%'; if (u < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick); }
}

// ---------------------------------------------------------------- camera and labels
function fit0(r) {
  const st = $('.stage'), w = st.clientWidth, h = st.clientHeight, m = w < 600 ? 8 : 18;
  const k = Math.min((w - 2 * m) / (r[2] - r[0]), (h - 2 * m) / (r[3] - r[1]));
  return {k, tx: w / 2 - (r[0] + r[2]) / 2 * k, ty: h / 2 - (r[1] + r[3]) / 2 * k};
}
const fit = r => IS && r === IS.view && (cur === 5 || cur === 0) ? fitI(r) : r === PROV ? fitP(r) : fit0(r);
// where the camera goes: step 0 has its three views (country, province, town); the other steps their own part of the town
const needIsland = () => cur === 5 || (cur === 0 && intro < 2);
const provName = () => IS ? IS.regs[IS.town.reg].name : 'Eastern';
const townName = () => IS ? IS.town.name : 'Selvara';                       // the town the steps follow (an invented name, like the island's)
let PROV = null;
function provRect() {
  if (PROV || !IS) return PROV || RECT(W)[0];
  const T = IS.town, xs = [], ys = [], mine = IS.muns.filter(m => m.reg === T.reg && !m.here && m.poly), put = v => { const q = IS.S(v[0], v[1]); xs.push(q[0]); ys.push(q[1]); };
  const inP = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const p = P[i], q = P[j]; if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) c = !c; } return c; };
  mine.forEach(m => m.poly.forEach(v => { if (IS.inLand(v[0], v[1])) put(v); }));                    // its borders on land
  IS.land.forEach(v => { if (mine.some(m => inP(m.poly, v[0], v[1]))) put(v); });                  // and its coast
  W.net.OUT.forEach(v => { const q = W.S(v[0], v[1]); xs.push(q[0]); ys.push(q[1]); });
  return PROV = [Math.min(...xs), Math.min(...ys) - 60, Math.max(...xs), Math.max(...ys) + 20];
}
const target = () => cur === 0 ? (intro === 0 && IS ? IS.view : intro === 1 && IS ? provRect() : RECT(W)[0]) : RECT(W)[cur];
// the province: fitted below the trail of places (top left) and clear of the zoom buttons (top right)
function fitP(r) {
  const st = $('.stage'), w = st.clientWidth, h = st.clientHeight, sr = st.getBoundingClientRect(), m = w < 600 ? 8 : 18;
  const cb = $('.crumb'), zb = $('.zb'), top = cb && !cb.hidden ? cb.getBoundingClientRect().bottom - sr.top + 6 : m, rgt = zb ? sr.right - zb.getBoundingClientRect().left + 6 : m;
  const k = Math.min((w - m - rgt) / (r[2] - r[0]), (h - top - m) / (r[3] - r[1]));
  return {k, tx: m + (w - m - rgt) / 2 - (r[0] + r[2]) / 2 * k, ty: top + (h - top - m) / 2 - (r[1] + r[3]) / 2 * k};
}
// the whole island at step 5: the running total (top left), the switches (bottom) and the zoom buttons (top right) sit over the
// picture, so the island is placed, and made smaller only if it must be, where none of them covers its land, a column or a name
function fitI(r) {
  const st = $('.stage'), w = st.clientWidth, h = st.clientHeight, b0 = fit0(r), sr = st.getBoundingClientRect(), K = IS.S(0, 1)[1];
  const box = (el, grow) => { if (!el) return null; const a = el.getBoundingClientRect(); return a.width ? [a.left - sr.left - 8, a.top - sr.top - 8, a.right - sr.left + 8, a.bottom - sr.top + 8 + (grow || 0)] : null; };
  const OB = (cur === 5 ? [box($('.isum'), w < 600 ? 22 : 44), box($('.lvs.st')), box($('.zb'))] : [box($('.crumb')), box($('.zb'))]).filter(Boolean);
  const L = IS.land.map(v => IS.S(v[0], v[1]));
  // each column with its name: [seat x, seat y, half width, height above, depth below], in pixels on screen
  // (at step 0 only the names of the provinces and the town's marker show)
  const c = colK(), Z = cur === 5 ? IS.muns.map(m => [...IS.S(m.c[0], m.c[1]), 32, 92 * c + 4, 18]).concat(IS.regs.map(m => [...IS.S(m.c[0], m.c[1]), 58, 118 * c + 22, 22]), [[...IS.S(IS.nat.c[0], IS.nat.c[1]), 44, 140 * c + 22, 22]])
    : IS.regs.map(m => [...IS.S(m.c[0], m.c[1]), 62, 6, 24]).concat([[...IS.S(IS.town.c[0], IS.town.c[1]), 40, 26, 8]]);
  const bad = (k, tx, ty) => { let n = 0;
    for (const v of L) { const x = v[0] * k + tx, y = v[1] * k + ty; if (x < 4 || y < 4 || x > w - 4 || y > h - 4) return 1e9; for (const o of OB) if (x > o[0] && x < o[2] && y > o[1] && y < o[3]) n++; }
    for (const z of Z) { const x = z[0] * k + tx, y = z[1] * k + ty, a = [x - z[2], y - z[3], x + z[2], y + z[4]]; if (a[1] < 2) n += 5; if (cur === 0 && (a[0] < 2 || a[2] > w - 2)) n += 5;
      for (const o of OB) if (a[0] < o[2] && a[2] > o[0] && a[1] < o[3] && a[3] > o[1]) n += 5; }
    for (const o of OB) if (IS.inLand(((o[0] + o[2]) / 2 - tx) / k, ((o[1] + o[3]) / 2 - ty) / k / K)) n += 50;   // a box wholly over the land
    return n; };
  let best = b0, bn = bad(b0.k, b0.tx, b0.ty);
  for (let i = 0, k = b0.k; i < 24 && bn; i++, k *= .97) {
    const xs = L.map(v => v[0] * k), ys = L.map(v => v[1] * k), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const tc = w / 2 - (r[0] + r[2]) / 2 * k, tyc = h / 2 - (r[1] + r[3]) / 2 * k, C = [];
    for (let a = 0; a <= 16; a++) for (let b = 0; b <= 16; b++) { const tx = 6 - x0 + (w - 12 - (x1 - x0)) * a / 16, ty = 6 - y0 + (h - 12 - (y1 - y0)) * b / 16; C.push([Math.hypot(tx - tc, ty - tyc), tx, ty]); }
    C.sort((p, q) => p[0] - q[0]);
    for (const c of C) { const n = bad(k, c[1], c[2]); if (n < bn) { bn = n; best = {k, tx: c[1], ty: c[2]}; if (!n) break; } }
  }
  return best;
}
// the part of the town on screen, so the moving people and vehicles outside it can rest
function seen() { const st = $('.stage'); return [-V.tx / V.k, -V.ty / V.k, (st.clientWidth - V.tx) / V.k, (st.clientHeight - V.ty) / V.k]; }
const K0 = () => fit(RECT(W)[0]).k, KI = () => fit(IBOX()).k;
// --k (the zoom) keeps the island's lines and labels the same width on screen. It is set only on the island, its overlay and the
// town's wash, and only while the island can be seen: set on the whole camera it made the browser restyle all 48,000 parts of
// the drawing on every frame of every move (Ed, 18 Dec 2026: the figure lagged)
let islOffT = 0;
const setK = () => { for (const e of [cam.querySelector('.isl'), ov, svg && svg.querySelector('#twWash')]) if (e) e.style.setProperty('--k', V.k); };
const apply = () => { cam.style.transform = `translate(${V.tx}px,${V.ty}px) scale(${V.k})`; if (isOn || crum || performance.now() < islOffT) setK(); };
// the island shows (and the town loses its cut sides) at step 5 and whenever the viewer zooms out past the town
function island(on) { if (on && !ensureIsland()) on = false; if (on) crumbleStop(); if (isOn && !on) islOffT = performance.now() + 1000; isOn = on; if (on) setK(); root.classList.toggle('island', on); root.classList.remove('ilo'); }
// going into the town, the land round it cracks and falls away, from the town's edge outwards, leaving the town on its own
// piece (Ed, 18 Dec 2026). The island is cut away a piece at a time, and each piece of land drops as a block of earth.
let crum = null, crumImg = null;
function crumbleStop() {
  if (!crum) return; clearTimeout(crum.t); clearTimeout(crum.tc); crum.cut.forEach(a => { try { a.finish(); } catch (e) {} }); crum.anims.forEach(a => a.cancel()); crum.fx.remove(); root.classList.remove('crum'); crum = null;
}
// a picture of the island where the camera is going, made while it moves and painted once onto a canvas, so that each falling
// piece is a small canvas cut from it (moved by the browser's compositor, so the fall stays smooth on a slow machine)
function crumPrep() {
  if (crumImg) { URL.revokeObjectURL(crumImg.url); crumImg = null; }
  const isl = cam.querySelector('.isl'); if (reduced || !isl || !IS || !window.XMLSerializer) return;
  const r = seen(), mg = 30 / V.k, R = [r[0] - mg, r[1] - mg, r[2] + mg, r[3] + mg], f = v => Math.round(v * 10) / 10;
  const k = Math.min(V.k * Math.min(2, window.devicePixelRatio || 1), 4096 / (R[2] - R[0]), 4096 / (R[3] - R[1]));
  const job = {R, k: V.k, ready: false, url: '', cv: null}; crumImg = job;
  setTimeout(() => { if (crumImg !== job) return;
    const c = isl.cloneNode(true), b = c.querySelector('.isb'); if (b) b.remove();
    const st = ['it', 'il', 'itk', 'iw', 'ir0', 'ir1'].map(n => { const e = isl.querySelector('.' + n); return e ? `.${n}{stroke-width:${getComputedStyle(e).strokeWidth}}` : ''; }).join('');
    c.insertAdjacentHTML('afterbegin', `<style>${st}</style>`); c.removeAttribute('style'); c.removeAttribute('class');
    const pw = Math.round((R[2] - R[0]) * k), ph = Math.round((R[3] - R[1]) * k);
    c.setAttribute('viewBox', `${f(R[0])} ${f(R[1])} ${f(R[2] - R[0])} ${f(R[3] - R[1])}`); c.setAttribute('width', pw); c.setAttribute('height', ph);
    job.url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)], {type: 'image/svg+xml'}));
    const im = new Image(); im.src = job.url;
    (im.decode ? im.decode() : new Promise(res => { im.onload = res; })).then(() => { if (crumImg !== job) return;
      const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; cv.getContext('2d').drawImage(im, 0, 0, pw, ph); job.cv = cv; job.ready = true; }, () => {});
  }, 60);
}
function crumble() {
  crumbleStop();
  const isl = cam.querySelector('.isl');
  if (reduced || !isl || !IS || !isl.animate || !window.Path2D) return;
  const K = IS.S(0, 1)[1], r = seen(), mg = 30 / V.k, x0 = r[0] - mg, y0 = r[1] - mg, x1 = r[2] + mg, y1 = r[3] + mg, f = v => Math.round(v * 10) / 10;
  // without the picture the pieces would not match the land, so the island just fades as it used to
  const img = crumImg && crumImg.ready && Math.abs(crumImg.k / V.k - 1) < .02 && Math.abs(crumImg.R[0] - x0) < 2 / V.k && Math.abs(crumImg.R[1] - y0) < 2 / V.k ? crumImg : null;
  if (!img) return;
  const nx = Math.max(8, Math.round((x1 - x0) * V.k / 74)), ny = Math.max(6, Math.round((y1 - y0) * V.k / 58));
  let sd = 11; const rn = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  const G = []; for (let j = 0; j <= ny; j++) { G.push([]); for (let i = 0; i <= nx; i++) G[j].push([x0 + (i + (i % nx ? (rn() - .5) * .7 : 0)) / nx * (x1 - x0), y0 + (j + (j % ny ? (rn() - .5) * .7 : 0)) / ny * (y1 - y0)]); }
  const OUTS = W.net.OUT.map(v => W.S(v[0], v[1]));
  const inP = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const p = P[i], q = P[j]; if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) c = !c; } return c; };
  const edgeD = (x, y) => { let b = 1e9; for (let i = 0; i < OUTS.length; i++) { const A = OUTS[i], B = OUTS[(i + 1) % OUTS.length], dx = B[0] - A[0], dy = B[1] - A[1], u = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy || 1))); b = Math.min(b, Math.hypot(x - A[0] - u * dx, y - A[1] - u * dy)); } return b; };
  const cells = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const P = [G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]], cx = (P[0][0] + P[1][0] + P[2][0] + P[3][0]) / 4, cy = (P[0][1] + P[1][1] + P[2][1] + P[3][1]) / 4;
    if (P.every(v => inP(OUTS, v[0], v[1]))) continue;                          // wholly under the town
    if (![[cx, cy]].concat(P).some(v => IS.inLand(v[0], v[1] / K))) continue;   // only sea: the sea fades as one sheet
    cells.push({P, cy, d: (inP(OUTS, cx, cy) ? 0 : edgeD(cx, cy)) + rn() * 40});
  }
  cells.sort((a, b) => a.d - b.d);
  const C0 = 320, SPAN = Math.min(1200, 70 * cells.length), FALL = 950, D = 26, INKC = '#231f20', lw = 1.4 / V.k + .4, drop = 280 / V.k;
  const land = new Path2D(IS.landD), ks = img.cv.width / (img.R[2] - img.R[0]), px = Math.min(ks, V.k * Math.min(2, window.devicePixelRatio || 1));
  const fx = document.createElement('div'); fx.className = 'crumfx'; fx.setAttribute('aria-hidden', 'true');
  fx.style.cssText = `left:${f(x0)}px;top:${f(y0)}px;width:${f(x1 - x0)}px;height:${f(y1 - y0)}px`;
  // a canvas for part of the picture, in camera units, painted at screen resolution
  const sheet = (bx0, by0, bx1, by1, paint) => { const cv = document.createElement('canvas'), w = bx1 - bx0, h = by1 - by0;
    cv.width = Math.max(1, Math.ceil(w * px)); cv.height = Math.max(1, Math.ceil(h * px)); cv.style.cssText = `left:${f(bx0 - x0)}px;top:${f(by0 - y0)}px;width:${f(w)}px;height:${f(h)}px`;
    const g = cv.getContext('2d'); g.scale(cv.width / w, cv.height / h); g.translate(-bx0, -by0); g.lineJoin = 'round'; paint(g); return cv; };
  const pic = (g, bx0, by0, bx1, by1) => { const sx = Math.max(0, (bx0 - img.R[0]) * ks), sy = Math.max(0, (by0 - img.R[1]) * ks), ex = Math.min(img.cv.width, (bx1 - img.R[0]) * ks), ey = Math.min(img.cv.height, (by1 - img.R[1]) * ks);
    if (ex > sx && ey > sy) g.drawImage(img.cv, sx, sy, ex - sx, ey - sy, img.R[0] + sx / ks, img.R[1] + sy / ks, (ex - sx) / ks, (ey - sy) / ks); };
  const poly = (g, P) => { g.beginPath(); g.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) g.lineTo(P[i][0], P[i][1]); g.closePath(); };
  // the sea (and anything off the land) is one sheet that fades while the land breaks up
  const sea = sheet(x0, y0, x1, y1, g => { const nl = new Path2D(); nl.rect(x0, y0, x1 - x0, y1 - y0); nl.addPath(land); g.clip(nl, 'evenodd'); pic(g, x0, y0, x1, y1); });
  fx.appendChild(sea);
  // each piece of land: its top cut from the picture and, where it faces the viewer, a side of earth below it
  const pcs = cells.map(c => { const xs = c.P.map(v => v[0]), ys = c.P.map(v => v[1]), bx0 = Math.min(...xs) - lw, by0 = Math.min(...ys) - lw, bx1 = Math.max(...xs) + lw, by1 = Math.max(...ys) + D + lw;
    return sheet(bx0, by0, bx1, by1, g => { g.clip(land);
      for (let k = 0; k < 4; k++) { const A = c.P[k], B = c.P[(k + 1) % 4]; if (A[0] - B[0] <= Math.abs(B[1] - A[1])) continue;   // only edges that face the viewer
        poly(g, [A, B, [B[0], B[1] + D], [A[0], A[1] + D]]); g.fillStyle = '#b4a39c'; g.fill(); g.save(); g.clip();
        g.strokeStyle = '#8c7b74'; g.lineWidth = lw * .6; g.beginPath(); for (let t = .12; t < 1; t += .22) { const x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t; g.moveTo(x, y + D * .25); g.lineTo(x - D * .3, y + D * .85); } g.stroke(); g.restore();
        poly(g, [A, B, [B[0], B[1] + D], [A[0], A[1] + D]]); g.strokeStyle = INKC; g.lineWidth = lw; g.stroke(); }
      g.save(); poly(g, c.P); g.clip(); pic(g, bx0, by0, bx1, by1 - D); g.restore();
      poly(g, c.P); g.strokeStyle = INKC; g.lineWidth = lw * .55; g.stroke(); }); });
  // nearer pieces are stacked over farther ones, so a piece's side shows only once the piece in front has gone
  cells.map((c, i) => i).sort((a, b) => cells[a].cy - cells[b].cy).forEach(i => fx.appendChild(pcs[i]));
  const NS = 'http://www.w3.org/2000/svg', ck = document.createElementNS(NS, 'svg');
  ck.setAttribute('viewBox', `${f(x0)} ${f(y0)} ${f(x1 - x0)} ${f(y1 - y0)}`); ck.setAttribute('width', f(x1 - x0)); ck.setAttribute('height', f(y1 - y0)); ck.setAttribute('class', 'ck');
  ck.innerHTML = `<path d="${cells.map(c => 'M' + c.P.map(v => f(v[0]) + ' ' + f(v[1])).join('L') + 'Z').join('')}" fill="none" stroke="${INKC}" stroke-width="${f(lw)}" stroke-linejoin="round" clip-path="url(#isLand)"/>`;
  fx.appendChild(ck);
  isl.insertAdjacentElement('afterend', fx);   // under the town's own drawing, so pieces behind the town fall behind it
  root.classList.add('crum');
  // every animation starts in the same frame and holds until its turn (the wait is part of its keyframes), so the browser
  // hands them all to the compositor at once rather than restarting work on the page for each piece as it begins to fall
  const TOT = C0 + SPAN + FALL, o = v => Math.max(0, Math.min(1, v / TOT)), run = {duration: TOT, fill: 'both'};
  const anims = [ck.animate([{opacity: 0}, {opacity: .6, offset: o((C0 + SPAN) * .25)}, {opacity: .6, offset: o((C0 + SPAN) * .55)}, {opacity: 0, offset: o(C0 + SPAN)}, {opacity: 0}], run),
    sea.animate([{opacity: 1}, {opacity: 1, offset: o(C0), easing: 'ease-in'}, {opacity: 0, offset: o(C0 + SPAN + FALL * .6)}, {opacity: 0}], run)];
  cells.forEach((c, k) => { const t = C0 + SPAN * k / Math.max(1, cells.length - 1), rot = (rn() - .5) * 16, dx = (rn() - .5) * 30 / V.k, el = pcs[k];
    anims.push(el.animate([{transform: 'none'}, {transform: 'none', offset: o(t), easing: 'cubic-bezier(.5,0,.9,.6)'}, {transform: `translate(${f(dx)}px,${f(drop)}px) rotate(${f(rot)}deg)`, offset: o(t + FALL)}, {transform: `translate(${f(dx)}px,${f(drop)}px) rotate(${f(rot)}deg)`}], run),
      el.animate([{opacity: 1}, {opacity: 1, offset: o(t + FALL * .55)}, {opacity: 0, offset: o(t + FALL)}, {opacity: 0}], run)); });
  // the town's cut sides fade in as the island goes; a fade on part of the town redraws the whole town drawing every frame,
  // so here they hold, then switch on in one step as the first pieces drop
  const cut = ['#twUnder', '#twEdge'].map(q => svg && svg.querySelector(q)).filter(e => e && e.getAnimations).flatMap(e => e.getAnimations()); cut.forEach(a => a.pause());
  crum = {fx, anims, cut, t: setTimeout(crumbleStop, C0 + SPAN + FALL + 50), tc: setTimeout(() => cut.forEach(a => a.finish()), C0 + 130)};
  return C0 + SPAN * .7;   // the town comes to life as the last pieces go
}
// the town's small moving things inside clipped or crowded parts of the drawing: litter sinking and fish in the sea's cut face,
// smoke from the fires, boats bobbing, the compactor on the landfill. As CSS animations they made the browser repaint far more of
// the town than they cover, every frame, so they are moved here, about 30 times a second, which repaints only them (18 Dec 2026)
// the town's moving things (here and in life.js) step together on the same frames, 30 times a second: on a busy machine a
// frame that changes nothing costs almost nothing, so the browser keeps up instead of redrawing the whole town every frame
const SLOT = 1000 / 30;
function deco() {
  if (reduced || !svg) return;
  const ago = e => -(parseFloat(e.style.animationDelay) || 0), D = [], ease = v => (1 - Math.cos(Math.PI * v)) / 2, back = (t, T) => { const v = (t / T) % 2; return ease(v > 1 ? 2 - v : v); };
  svg.querySelectorAll('.sink').forEach(e => D.push({e, a: ago(e), sea: 1, f: (e, t) => { const u = (t % 9) / 9; e.setAttribute('transform', `translate(0 ${(-3 + 8 * u).toFixed(2)})`); e.setAttribute('opacity', (u < .15 ? u / .15 : u > .85 ? (1 - u) / .15 : 1).toFixed(2)); }}));
  svg.querySelectorAll('.fish').forEach(e => D.push({e, a: ago(e), sea: 1, f: (e, t) => e.setAttribute('transform', `translate(${(-5 + 10 * back(t, 7)).toFixed(2)} 0)`)}));
  svg.querySelectorAll('.bob').forEach(e => D.push({e, a: ago(e), f: (e, t) => e.setAttribute('transform', `translate(0 ${(-.5 + 1.2 * back(t, 3.6)).toFixed(2)})`)}));
  svg.querySelectorAll('.lfcomp').forEach(e => { const dx = parseFloat(e.style.getPropertyValue('--dx')) || 0, dy = parseFloat(e.style.getPropertyValue('--dy')) || 0;
    D.push({e, a: 0, f: (e, t) => { const v = back(t, 8); e.setAttribute('transform', `translate(${(dx * v).toFixed(2)} ${(dy * v).toFixed(2)})`); }}); });
  svg.querySelectorAll('.puff').forEach(e => { const x = +e.getAttribute('cx'), y = +e.getAttribute('cy'), r = +e.getAttribute('r');
    D.push({e, a: ago(e), f: (e, t) => { const u = (t % 6) / 6; e.setAttribute('cx', (x - 11 * u).toFixed(2)); e.setAttribute('cy', (y - 27 * u).toFixed(2)); e.setAttribute('r', (r * (.5 + 1.8 * u)).toFixed(2)); e.setAttribute('opacity', (.9 * (1 - u)).toFixed(2)); }}); });
  // wind turbines, the fire's flicker, gulls, the burning lines' dots, and (steps 3 and 4) the flow dots and the fires' glow:
  // CSS animations would repaint the town on every frame in between the town's own steps, so they step with it
  const cl = root.classList, go34 = () => cl.contains('go3') || cl.contains('go4'), go4 = () => cl.contains('go4');
  svg.querySelectorAll('.turb .rotor').forEach(e => { const T = e.parentNode.matches('.turb:nth-of-type(2)') ? 6.4 : 5.5;
    D.push({e, a: ago(e), f: (e, t) => { e.style.transform = `rotate(${((t / T) % 1 * 360).toFixed(1)}deg)`; }}); });
  svg.querySelectorAll('.flick').forEach(e => D.push({e, a: ago(e), f: (e, t) => { const v = back(t, .7); e.style.transform = `scale(${(.92 + .14 * v).toFixed(3)},${(.86 + .3 * v).toFixed(3)})`; }}));
  svg.querySelectorAll('.gull').forEach(e => D.push({e, a: ago(e), f: (e, t) => { let v = (t / 8) % 2; v = v > 1 ? 2 - v : v;
    const A = v < .5 ? [-7, 2, 3, -3] : [3, -3, 9, 1], u = ease(v < .5 ? v / .5 : (v - .5) / .5);
    e.style.transform = `translate(${(A[0] + (A[2] - A[0]) * u).toFixed(2)}px,${(A[1] + (A[3] - A[1]) * u).toFixed(2)}px)`; }}));
  svg.querySelectorAll('.burnl path:first-child').forEach(e => { const dp = parseFloat(e.style.getPropertyValue('--dp')) || 6;
    D.push({e, a: ago(e), f: (e, t) => { e.style.strokeDashoffset = (dp * (1 - (t / 1.1) % 1)).toFixed(2) + 'px'; }}); });
  svg.querySelectorAll('.flow').forEach(e => D.push({e, a: 0, w: go34, f: (e, t) => { e.style.strokeDashoffset = (-14 * ((t / 1) % 1)).toFixed(2); }}));
  svg.querySelectorAll('.glow').forEach(e => D.push({e, a: 0, w: go4, f: (e, t) => { const v = back(t, 1.6); e.style.opacity = (.35 + .55 * v).toFixed(3); e.style.transform = `scale(${(.8 + .35 * v).toFixed(3)})`; },
    off: e => { e.style.opacity = ''; e.style.transform = ''; }}));
  if (!D.length) return;
  D.forEach(d => { if (!d.w) d.f(d.e, d.a); });
  let slot = -1;
  const run = now => { requestAnimationFrame(run); const sl = Math.floor(now / SLOT); if (sl === slot) return; slot = sl;
    if (cl.contains('far')) return; const sea = !cl.contains('island'), t = now / 1000;
    for (const d of D) { if (d.w) { const on = d.w(); if (!on) { if (d.on) { d.on = false; if (d.off) d.off(d.e); } continue; } d.on = true; }
      if (sea || !d.sea) d.f(d.e, t + d.a); } };
  requestAnimationFrame(run);
}
// far out: the town's hotspots and its moving people would be specks, so they rest
function far() {
  const f = V.k < K0() * .55; root.classList.toggle('far', f);
  if (life && cur !== 5) { if (f && !lifeOff) { lifeOff = true; life.stop(); } else if (!f && lifeOff) { lifeOff = false; life.start(); } }
}
function camera(now) {
  if (!svg) return;
  cancelAnimationFrame(tw); user = false; $('.stage').classList.remove('moved', 'zoomed');
  const was = V && seen(), wasK = V && V.k, need = needIsland();
  if (need) ensureIsland();
  V = fit(target());
  const ms = wasK && Math.abs(Math.log(V.k / wasK)) > .8 ? 2000 : 1250;          // the long pull back to the island takes longer
  // going into the town, the island stays round it until the camera arrives, then fades and leaves the town's cut sides
  // (on the way in, the town's people and vehicles wait until the camera arrives: moving them on every frame while the whole island
  // is on screen made the browser re-sort the entire drawing each frame)
  const goingIn = !(need || now || !isOn);
  clearTimeout(isT); if (!goingIn) island(need && !!IS); else root.classList.add('ilo'), crumPrep(), isT = setTimeout(() => { if (!user && !needIsland()) { island(false); const d = crumble(); if (d) isT = setTimeout(() => { if (!user) far(); }, d); else far(); } }, ms);
  cam.style.setProperty('--ms', ms + 'ms');
  cam.classList.toggle('now', !!now); if (now) void cam.getBoundingClientRect();
  apply();
  if (life && cur !== 5) { const r = seen(); clearTimeout(lv);
    life.view(was && !now ? [Math.min(was[0], r[0]), Math.min(was[1], r[1]), Math.max(was[2], r[2]), Math.max(was[3], r[3])] : r);
    if (was && !now) lv = setTimeout(() => life.view(seen()), 1300); }
  placeHot(); zoomBtns(); if (!goingIn) far();
}
const scr = (p, q, z) => { const s = W.S(p, q, z || 0); return [s[0] * V.k + V.tx, s[1] * V.k + V.ty]; };
function placePin(d, P) {
  const st = $('.stage'), Wd = st.clientWidth, Hd = st.clientHeight, xy = scr(...P.at), lb = d.querySelector('.lab');
  d.style.left = xy[0] + 'px'; d.style.top = xy[1] + 'px';
  d.classList.toggle('out', xy[0] < -4 || xy[1] < -4 || xy[0] > Wd + 4 || xy[1] > Hd + 4);
  const lw = lb.offsetWidth, lh = lb.offsetHeight;
  if (P.tag) { lb.style.left = Math.max(4 - xy[0], Math.min(Wd - 4 - lw - xy[0], -lw / 2)) + 'px'; lb.style.top = (-lh / 2) + 'px'; return; }
  let [dx, dy] = P.d; if (Wd < 600) { dx *= d.classList.contains('cmp') ? .45 : .7; dy *= d.classList.contains('cmp') ? .45 : .7; }
  let lx = dx - (dx < 0 ? lw : 0), ly = dy - lh / 2;
  lx = Math.max(6 - xy[0], Math.min(Wd - 6 - lw - xy[0], lx)); ly = Math.max(6 - xy[1], Math.min(Hd - 6 - lh - xy[1], ly));
  lb.style.left = lx + 'px'; lb.style.top = ly + 'px';
  const ex = lx + (dx < 0 ? lw : 0), ey = ly + lh / 2, ld = d.querySelector('.ld');
  ld.style.width = Math.hypot(ex, ey) + 'px'; ld.style.transform = `rotate(${Math.atan2(ey, ex)}rad)`;
}
function showPins(list, t0) {
  const box = $('.pins'); box.innerHTML = ''; shown = [];
  list.forEach((P, j) => {
    const d = document.createElement('div'); d.className = 'pin' + (P.tag ? ' tag' : '');
    const cmp = P.c && $('.stage').clientWidth < 600; if (cmp) d.classList.add('cmp');
    d.innerHTML = `<div class="ld"></div><div class="dot"></div><div class="lab">${P.tag ? esc(P.tag) : cmp ? P.c : P.h}</div>`;
    box.appendChild(d); placePin(d, P); shown.push([d, P]);
    timers.push(setTimeout(() => d.classList.add('on'), reduced ? 0 : t0 + j * 260));
  });
}

// ---------------------------------------------------------------- looking around on your own
let tw = 0, lvT = 0, lvTo, ptrs = new Map(), g0 = null, lastPass = 0;
const kLim = () => [window.buildIsland ? KI() : K0(), K0() * 14];
function clampV(k, tx, ty, lo) {
  const st = $('.stage'), w = st.clientWidth, h = st.clientHeight, [k0, k1] = kLim(), m = 40;
  k = Math.max(lo || k0, Math.min(k1, k));
  const B = isOn || k < K0() * .999 ? IBOX() : W.box, cl = (v, D) => Math.max(Math.min(D - m, D / 2), Math.min(Math.max(m, D / 2), v));   // the drawing can't be pushed off the stage
  return {k, tx: cl(tx + B[0] * k, w - (B[2] - B[0]) * k) - B[0] * k, ty: cl(ty + B[1] * k, h - (B[3] - B[1]) * k) - B[1] * k};
}
// the view on screen now, even half way through a glide between steps
function syncV() { const m = getComputedStyle(cam).transform; if (m && m !== 'none') { const v = m.match(/-?[\d.e]+/g).map(Number); if (v.length >= 6) V = {k: v[0], tx: v[4], ty: v[5]}; } }
function lifeView() {
  if (!life) return; clearTimeout(lvTo);
  const now = performance.now(); if (now - lvT > 120) { lvT = now; life.view(seen()); } else lvTo = setTimeout(() => { lvT = performance.now(); life.view(seen()); }, 130);
}
function zoomBtns() { if (!V || !W) return; const [k0, k1] = kLim(); $('.zi').disabled = V.k >= k1 * .999; $('.zo').disabled = V.k <= k0 * 1.001; $('.zr').disabled = !user;
  const zw = $('.zw'), out = isOn && V.k < KI() * 1.25; zw.hidden = !window.buildIsland; zw.classList.toggle('in', out); zw.title = out ? 'Back to the town' : 'See the whole island'; zw.setAttribute('aria-label', zw.title); }
function userView(v) {
  const c = clampV(v.k, v.tx, v.ty), st = $('.stage');
  user = true; V = c; root.classList.remove('ilo'); if (!isOn && V.k < K0() * .9) island(true);
  st.classList.add('moved'); st.classList.toggle('zoomed', V.k > (isOn ? KI() : K0()) * 1.02); hint(false);
  cam.classList.add('now'); apply();
  shown.forEach(([d, P]) => placePin(d, P)); placeHot(); placeCard(); lifeView(); zoomBtns(); far();
}
function zoomAt(f, x, y, lo) { const k = clampV(V.k * f, 0, 0, lo).k, g = k / V.k; userView({k, tx: x - (x - V.tx) * g, ty: y - (y - V.ty) * g}); }
// glide to a view: the middle of the view moves in a straight line while the scale changes evenly
function glideTo(to, ms, done) {
  cancelAnimationFrame(tw); syncV();
  const st = $('.stage'), w = st.clientWidth / 2, h = st.clientHeight / 2, A = V, t0 = performance.now();
  const ca = [(w - A.tx) / A.k, (h - A.ty) / A.k], cb = [(w - to.tx) / to.k, (h - to.ty) / to.k];
  const step = now => {
    const u = reduced ? 1 : Math.min(1, (now - t0) / ms), e = u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2, k = A.k * Math.pow(to.k / A.k, e);
    userView({k, tx: w - (ca[0] + (cb[0] - ca[0]) * e) * k, ty: h - (ca[1] + (cb[1] - ca[1]) * e) * k});
    if (u < 1) tw = requestAnimationFrame(step); else if (done) done();
  };
  tw = requestAnimationFrame(step);
}
function zoomBy(f) { syncV(); const st = $('.stage'), w = st.clientWidth / 2, h = st.clientHeight / 2, k = clampV(V.k * f, 0, 0).k, g = k / V.k; glideTo({k, tx: w - (w - V.tx) * g, ty: h - (h - V.ty) * g}, 320); }
const glideMs = to => Math.round(700 + 520 * Math.abs(Math.log(to.k / V.k)));
function resetView() { syncV(); const to = fit(target()); glideTo(to, glideMs(to), () => { user = false; $('.stage').classList.remove('moved', 'zoomed'); island(needIsland()); zoomBtns(); far(); }); }
function wholeIsland() { if (!ensureIsland()) return; syncV(); closeCard();
  if (cur === 0) { setIntro(isOn && V.k < KI() * 1.25 ? 2 : 0); return; }       // at step 0 the island and the town are its first and last views
  if (isOn && V.k < KI() * 1.25) { const to = cur === 5 ? fit(RECT(W)[0]) : fit(RECT(W)[cur]); glideTo(to, glideMs(to), () => { if (cur !== 5) { user = false; $('.stage').classList.remove('moved', 'zoomed'); island(false); } zoomBtns(); }); return; }
  island(true); const to = fit(IS.view); glideTo(to, glideMs(to)); }
function hint(on) { const h = $('.hint'); if (h) h.classList.toggle('off', !on); }

// hotspots: one button per place, kept over it as the view moves
function hot() {
  HOT = PLACES(W.spots).filter(h => h.at);
  $('.hot').innerHTML = HOT.map((h, j) => `<button type="button" class="hs" data-j="${j}" aria-label="${esc(h.t)}: what happens here"><span>${esc(h.t)}</span></button>`).join('');
  $('.hot').querySelectorAll('.hs').forEach(b => b.onclick = e => { e.stopPropagation(); if (!dragged) openCard(+b.dataset.j); });
}
function placeHot() {
  if (!HOT || !V) return;
  $('.hot').querySelectorAll('.hs').forEach((b, j) => {
    const h = HOT[j], c = scr(...h.at), rx = Math.max(14, Math.min(130, h.r * V.k)), ry = rx * .72;
    b.style.cssText = `left:${(c[0] - rx).toFixed(1)}px;top:${(c[1] - ry).toFixed(1)}px;width:${(2 * rx).toFixed(1)}px;height:${(2 * ry).toFixed(1)}px`;
  });
}
function openCard(j) {
  const h = HOT[j], c = $('.card');
  card = j; hint(false);
  $('.hot').querySelectorAll('.hs').forEach((b, k) => b.classList.toggle('sel', k === j));
  c.innerHTML = `<button class="x" type="button" aria-label="Close">×</button><h4>${esc(h.t)}</h4><p>${esc(h.x)}</p>${h.o ? '<div class="nt outs">Outside what SPOT counts</div>' : ''}<div class="gs">${V.k < flyK(h) * .7 ? '<button type="button" data-z="1">Zoom in here ›</button>' : ''}${h.s.map(n => `<button type="button" data-n="${n}">${n === cur ? 'This step' : 'Step ' + n}: ${SHORT[n]} ›</button>`).join('')}</div>`;
  c.hidden = false; c.querySelector('.x').onclick = closeCard;
  c.querySelectorAll('.gs button').forEach(b => b.onclick = () => { if (b.dataset.z) { flyTo(j); return; } const n = +b.dataset.n; if (n === cur) { closeCard(); resetView(); } else go(n); });
  placeCard();
}
// fly to a place and open its card: close enough to see what is there
const flyK = h => { const st = $('.stage'); return Math.max(K0() * 1.5, Math.min(K0() * 10, Math.min(st.clientWidth, st.clientHeight) * .2 / h.r)); };
function flyTo(j) {
  const h = HOT[j], st = $('.stage'), w = st.clientWidth, hh = st.clientHeight, k = flyK(h), s = W.S(...h.at);
  closeCard(); syncV();
  const to = clampV(k, w * (w < 600 ? .5 : .4) - s[0] * k, hh * (w < 600 ? .36 : .5) - s[1] * k);
  glideTo(to, glideMs(to), () => openCard(j));
}
function closeCard() { card = -1; const c = $('.card'); if (c) c.hidden = true; root.querySelectorAll('.hs.sel').forEach(b => b.classList.remove('sel')); if (ov) cam.querySelectorAll('.ov .sel,.gcell.sel').forEach(b => b.classList.remove('sel')); }
// mark a municipality, province or the island as picked: its column, and its patch of ground
function pick(id) { ov.querySelectorAll(`[data-m="${id}"]`).forEach(b => b.classList.add('sel')); cam.querySelectorAll(`.gcell[data-g="${id}"]`).forEach(b => b.classList.add('sel')); }
function cardAnchor() {
  if (card >= 1000) { const m = unit(card - 1000), s = IS.S(m.c[0], m.c[1]); return {p: [s[0] * V.k + V.tx, s[1] * V.k + V.ty], rx: 18}; }
  const H = HOT[card]; return {p: scr(...H.at), rx: Math.max(14, Math.min(130, H.r * V.k))};
}
function placeCard() {
  if (card < 0) return;
  const c = $('.card'), st = $('.stage'), w = st.clientWidth, h = st.clientHeight;
  if (w < 600) { c.style.left = c.style.top = ''; return; }                 // phones: the card sits along the bottom
  const {p, rx} = cardAnchor(), cw = c.offsetWidth, ch = c.offsetHeight;
  let x = p[0] + rx + 12; if (x + cw > w - 10) x = p[0] - rx - 12 - cw; x = Math.max(10, Math.min(w - 10 - cw, x));
  const y = Math.max(10, Math.min(h - 10 - ch, p[1] - ch / 2));
  c.style.left = x + 'px'; c.style.top = y + 'px';
}

// ---------------------------------------------------------------- the island the town belongs to
function ensureIsland() {
  if (IS) return true; if (!window.buildIsland || !W) return false;
  IS = window.buildIsland(W);
  cam.insertAdjacentHTML('afterbegin', IS.svg);
  const s = cam.querySelector('.isl'); s.style.left = IS.box[0] + 'px'; s.style.top = IS.box[1] + 'px';
  overlay(); sumHTML(); crumb();
  return true;
}
// municipal boundaries, a column of emissions on each seat (open burned below, debris above, a whisker for the range) and its name;
// the columns and names keep their size on screen at any zoom
const unit = id => id >= 2999 ? IS.nat : id >= 2000 ? IS.regs[id - 2000] : IS.muns[id];
const kg = v => (v >= 9.95 ? Math.round(v) : v.toFixed(1)) + ' kg';
const RGC = ['#a9d8f5', '#ffd98f', '#dcc4f2', '#f7c1b3'];           // a wash for each province: north, west, south, east
// on a phone the columns are shorter, so the island can stay large under them
const colK = () => $('.stage').clientWidth < 600 ? .6 : 1;
function colsHTML(re) {
  const f = v => Math.round(v * 10) / 10, U = lvl === 0 ? IS.muns : lvl === 1 ? IS.regs : [IS.nat], H = [92, 118, 140][lvl] * colK(), w = [11, 17, 24][lvl], h2 = w / 2;
  const val = (m, k) => per ? m[k] * 1000 / m.pop : m[k], mx = Math.max(...U.map(m => val(m, 'hi')));
  let s = '';
  U.slice().sort((a, b) => a.c[1] - b.c[1]).forEach((m, j) => {
    const [x, y] = IS.S(m.c[0], m.c[1]), hb = f(val(m, 'burn') / mx * H), hd = f(val(m, 'deb') / mx * H), lo = f(val(m, 'lo') / mx * H), hi = f(val(m, 'hi') / mx * H);
    const id = lvl === 0 ? m.id : lvl === 1 ? 2000 + m.id : 2999, nm = lvl === 1 ? m.name + ' province' : m.name;
    s += `<g transform="translate(${f(x)} ${f(y)})"><g class="col ${m.kind}${m.here ? ' here' : ''}${(lvl === 1 ? m.id : m.reg) === IS.town.reg ? ' mine' : ''}" data-m="${id}" style="--d:${re ? j * (lvl ? 70 : 14) : m.d}ms"><g class="bar"><ellipse rx="${f(h2 * 1.6)}" ry="${f(h2 * .58)}" fill="rgba(22,39,58,.28)"/><rect x="${-h2}" y="${-hb}" width="${w}" height="${hb}" fill="${BURNC}"/><rect x="${-h2}" y="${f(-hb - hd)}" width="${w}" height="${hd}" fill="${DEBC}"/><rect class="ol" x="${-h2}" y="${f(-hb - hd)}" width="${w}" height="${f(hb + hd)}"/><path class="wh" d="M0 ${-lo}V${-hi}M-3.5 ${-lo}h7M-3.5 ${-hi}h7"/>${lvl ? `<text class="vl" y="${f(-hi - 5)}" text-anchor="middle">${per ? kg(m.pc) : t(m.em)}</text>` : ''}</g><text class="nm" y="${lvl ? 17 : 14}" text-anchor="middle">${esc(nm)}</text></g></g>`;
  });
  return s;
}
// the municipalities and the province borders are drawn on the island's ground, under its houses and trees, and stay at every zoom
// (the town's own wash goes on the town's ground). Over everything: an invisible shape per municipality to click, and on each seat
// a column of emissions (open burned below, debris above, a whisker for the range) with its name, the same size on screen at any zoom
function overlay() {
  const B = IS.box, M = IS.muns, T = IS.town, tc = T.c, f = v => Math.round(v * 10) / 10;
  M.slice().sort((a, b) => Math.hypot(a.c[0] - tc[0], a.c[1] - tc[1]) - Math.hypot(b.c[0] - tc[0], b.c[1] - tc[1])).forEach((m, j) => { m.d = 250 + j * 95; });   // from the town outwards
  const OUTS = W.net.OUT.map(v => W.S(v[0], v[1])), townD = 'M' + OUTS.map(q => f(q[0]) + ' ' + f(q[1])).join('L') + 'Z', pv = borders(OUTS);
  let cells = '', hits = '';
  for (const m of M) if (!m.here) { const d = IS.cell(m); cells += `<path class="gcell rg${m.reg}${m.reg === T.reg ? ' mine' : ''}" data-g="${m.id}" d="${d}" style="--d:${m.d}ms"/>`; hits += `<path class="cell" data-m="${m.id}" d="${d}"/>`; }
  cam.querySelector('.isl .isb').innerHTML = `<clipPath id="isOut"><path clip-rule="evenodd" d="M${B[0]} ${B[1]}H${B[2]}V${B[3]}H${B[0]}Z${townD}"/></clipPath>
    <clipPath id="isMain"><path d="${IS.cell({poly: IS.land})}"/></clipPath>
    <g clip-path="url(#isLand)"><g clip-path="url(#isOut)">${cells}<g clip-path="url(#isMain)"><path class="pvc" d="${pv.a}"/><path class="pv" d="${pv.a}"/></g></g><path class="gtownc" d="${townD}"/><path class="gtown" d="${townD}"/><path class="pvc te" d="${pv.t}"/><path class="pv te" d="${pv.t}"/></g>`;
  const tg = svg.querySelector('#twWash'); if (tg) tg.setAttribute('clip-path', 'url(#isLand)'), tg.innerHTML = `<path class="gcell here mine rg${T.reg}" data-g="${T.id}" d="${townD}" style="--d:${T.d}ms"/>`;
  const ts = IS.S(T.c[0], T.c[1]);
  cam.insertAdjacentHTML('beforeend', `<svg class="ov" xmlns="http://www.w3.org/2000/svg" viewBox="${B[0]} ${B[1]} ${B[2] - B[0]} ${B[3] - B[1]}" width="${B[2] - B[0]}" height="${B[3] - B[1]}" style="left:${B[0]}px;top:${B[1]}px" aria-hidden="true">
    <defs><clipPath id="ovLand"><path d="${IS.landD}"/></clipPath><clipPath id="ovOut"><path clip-rule="evenodd" d="M${B[0]} ${B[1]}H${B[2]}V${B[3]}H${B[0]}Z${townD}"/></clipPath></defs>
    <g clip-path="url(#ovLand)"><g clip-path="url(#ovOut)">${hits}</g><path class="cell here" data-m="${T.id}" d="${townD}"/></g><g class="cols">${colsHTML()}</g><g transform="translate(${f(ts[0])} ${f(ts[1])})"><g class="tlab"><circle r="5.5"/><text y="-11" text-anchor="middle">${esc(T.name)}</text></g></g></svg>`);
  ov = cam.querySelector('.ov');
  ov.addEventListener('click', e => { const c = e.target.closest('[data-m]'); if (c && !dragged) openMun(+c.dataset.m); });
  const hov = id => cam.querySelectorAll('.gcell').forEach(g => g.classList.toggle('hov', +g.dataset.g === id));
  ov.addEventListener('pointerover', e => { const c = e.target.closest('.cell'); hov(c ? +c.dataset.m : -1); });
  ov.addEventListener('pointerout', e => { if (!(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.ov .cell'))) hov(-1); });
}
// the province borders: the edges two municipalities in different provinces share (their cells have the same points along a shared
// edge), chained into lines (a); and the stretches of the town's edge that face a municipality in another province (t)
function borders(OUTS) {
  const f = v => Math.round(v * 10) / 10, key = v => Math.round(v[0] * 2) + ',' + Math.round(v[1] * 2), seen = new Map(), segs = [];
  for (const m of IS.muns) { if (m.here || !m.poly) continue; const P = m.poly;
    for (let i = 0; i < P.length; i++) { const A = P[i], Bp = P[(i + 1) % P.length], ka = key(A), kb = key(Bp); if (ka === kb) continue;
      const k = ka < kb ? ka + '|' + kb : kb + '|' + ka, o = seen.get(k);
      if (!o) seen.set(k, {reg: m.reg, A, B: Bp, ka, kb}); else if (o.reg !== m.reg) segs.push(o); } }
  // chain the pieces end to end, so the line has proper joins
  const ends = new Map(), add = (k, s) => { if (!ends.has(k)) ends.set(k, []); ends.get(k).push(s); };
  segs.forEach(s => { add(s.ka, s); add(s.kb, s); });
  const used = new Set(), lines = [];
  for (const s0 of segs) { if (used.has(s0)) continue; used.add(s0);
    const L = [s0.A, s0.B], grow = (atEnd) => { for (;;) { const tip = atEnd ? L[L.length - 1] : L[0], n = (ends.get(key(tip)) || []).find(s => !used.has(s)); if (!n) return; used.add(n); const nx = key(n.A) === key(tip) ? n.B : n.A; if (atEnd) L.push(nx); else L.unshift(nx); } };
    grow(true); grow(false); lines.push(L); }
  const S = v => IS.S(v[0], v[1]), a = lines.map(L => 'M' + L.map(v => { const q = S(v); return f(q[0]) + ' ' + f(q[1]); }).join('L')).join('');
  // the town: for each stretch of its edge, whose land lies just outside it?
  const inP = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const p = P[i], q = P[j]; if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) c = !c; } return c; };
  const SP = IS.muns.filter(m => !m.here && m.poly).map(m => ({m, P: m.poly.map(S)})), T = IS.town;
  let t = '', open = false;
  for (let i = 0; i < OUTS.length; i++) { const A = OUTS[i], Bq = OUTS[(i + 1) % OUTS.length], mx = (A[0] + Bq[0]) / 2, my = (A[1] + Bq[1]) / 2, L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]) || 1;
    let nx = (Bq[1] - A[1]) / L * 6, ny = -(Bq[0] - A[0]) / L * 6; if (inP(OUTS, mx + nx, my + ny)) { nx = -nx; ny = -ny; }
    const o = SP.find(c => inP(c.P, mx + nx, my + ny)), diff = o && o.m.reg !== T.reg;
    if (diff) { t += (open ? '' : `M${f(A[0])} ${f(A[1])}`) + `L${f(Bq[0])} ${f(Bq[1])}`; open = true; } else open = false; }
  return {a, t};
}
// what the columns stand for: each municipality, each province or the whole island (l), in total or per person (p)
// per person at Municipalities: each municipality washed by its kg per person, in five steps fixed from the starting numbers
const PPC = ['#fdebc8', '#f9c98d', '#f2a05f', '#e06a3c', '#b53b27'];
let PPT = null;
function tint() {
  if (!IS || !ov) return;
  if (!PPT) { const v = IS.muns.map(m => m.em0 * 1000 / m.pop).sort((a, b) => a - b); PPT = [.2, .4, .6, .8].map(u => v[Math.floor(u * (v.length - 1))]); }
  cam.querySelectorAll('.gcell[data-g]').forEach(c => { const m = IS.muns[+c.dataset.g]; if (!m) return; const j = PPT.filter(x => m.pc > x).length; c.style.setProperty('--pcf', PPC[j]); });
  const k = $('.isum .pk'); if (k) k.innerHTML = `<span>Under ${f1(PPT[0])} kg</span>${PPC.map(c => `<i style="background:${c}"></i>`).join('')}<span>over ${f1(PPT[3])} kg per person</span>`;
}
function setView(l, p, quiet) {
  lvl = l; per = p; root.dataset.lv = l; root.classList.toggle('pp', !!p); tint();
  if (ov) { const g = ov.querySelector('.cols'); g.classList.toggle('re', !quiet); g.innerHTML = colsHTML(!quiet); if (card >= 1000) pick(card - 1000); }
  root.querySelectorAll('.sg [data-l]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.l === l));
  root.querySelectorAll('.sg [data-p]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.p === p));
  hud();
}
function munBody(m) {
  const N = IS.nat, fb = [[m.fate.rec, COL[0], 'Recycled'], [m.fate.ctl, COL[3], 'Controlled disposal'], [m.fate.dump, COL[4], 'Uncontrolled disposal'], [m.fate.unc, COL[6], 'Uncollected']];
  const ch = Math.abs(m.em - m.em0) > .5;
  return `<div class="nt">${Math.round(m.pop / 1000).toLocaleString('en-GB')},000 people · ${t(m.plastic)} of plastic waste a year</div>
    <div class="mini">${fb.map(v => `<i style="width:${v[0] / m.plastic * 100}%;background:${v[1]}"></i>`).join('')}</div>
    <div class="fl">${fb.filter(v => v[0] / m.plastic > .004).map(v => `<span><i style="background:${v[1]}"></i>${v[2]} ${pct(v[0] / m.plastic * 100)}</span>`).join('')}</div>
    <div class="em"><b>${t(m.em)}</b> of plastic emitted a year${ch ? ` <s>${t(m.em0)}</s>` : ''}<span>range ${t(m.lo)} to ${t(m.hi)}</span></div>
    <div class="mini" style="height:7px"><i style="width:${m.burn / m.em * 100}%;background:${BURNC}"></i><i style="width:${m.deb / m.em * 100}%;background:${DEBC}"></i></div>
    <div class="nt">${m.pc.toFixed(1)} kg per person${m.kind === 'island' ? '' : ` · ${pct(m.em / N.em * 100)} of the island's total`}</div>`;
}
function openMun(id) {
  const m = unit(id), c = $('.card'), mun = id < 2000;
  closeCard(); card = 1000 + id; hint(false);
  pick(id);
  const kind = m.here ? 'the town in the steps' : m.kind === 'city' ? 'the capital' : m.kind === 'town' ? 'a town' : m.kind === 'rural' ? 'a rural municipality' : m.kind === 'region' ? `${m.n} municipalities` : `all ${m.n} municipalities`;
  const sl = (k, lab) => `<label><span>${lab} <b>${Math.round(m[k] * 100)}%</b></span><input type="range" min="0" max="100" step="1" value="${Math.round(m[k] * 100)}" data-k="${k}" aria-label="${lab}"></label>`;
  c.innerHTML = `<button class="x" type="button" aria-label="Close">×</button><h4>${esc(m.kind === 'region' ? m.name + ' province' : m.name)} <span>${kind}</span></h4>
    <div class="mb">${munBody(m)}</div>
    ${mun ? `<div class="wi"><div class="wk">What if? <button type="button" class="rs" hidden>Reset</button></div>${sl('cov', 'Waste collected')}${sl('ctrl', 'Of that, to controlled disposal')}</div>` : ''}
    <div class="nt inv">Invented numbers, worked out the way SPOT does it.</div>
    <div class="gs">${m.here ? '<button type="button" data-n="1">Step 1: Data ›</button>' : ''}${mun ? '<button type="button" data-z="1">Zoom in here ›</button>' : ''}</div>`;
  c.hidden = false; c.querySelector('.x').onclick = closeCard;
  c.querySelectorAll('.gs button').forEach(b => b.onclick = () => {
    if (b.dataset.n) { go(+b.dataset.n); return; }
    const s = IS.S(m.c[0], m.c[1]), st = $('.stage'), k = K0() * (m.here ? 1 : 1.5);
    const to = m.here ? fit(RECT(W)[0]) : {k, tx: st.clientWidth / 2 - s[0] * k, ty: st.clientHeight / 2 - s[1] * k};
    closeCard(); syncV(); glideTo(to, glideMs(to)); });
  if (mun) {
    const rs = c.querySelector('.rs'), ins = [...c.querySelectorAll('.wi input')];
    const upd = () => { IS.calc(m); IS.sum(); c.querySelector('.mb').innerHTML = munBody(m); rs.hidden = m.cov === m.cov0 && m.ctrl === m.ctrl0;
      ins.forEach(i => { i.value = Math.round(m[i.dataset.k] * 100); i.parentNode.querySelector('b').textContent = i.value + '%'; });
      if (ov) { const g = ov.querySelector('.cols'); g.classList.remove('re'); g.innerHTML = colsHTML(); pick(id); }
      tint(); hud(); };
    ins.forEach(i => { i.oninput = () => { m[i.dataset.k] = +i.value / 100; upd(); }; });
    rs.onclick = () => { m.cov = m.cov0; m.ctrl = m.ctrl0; upd(); };
    rs.hidden = m.cov === m.cov0 && m.ctrl === m.ctrl0;
  }
  placeCard();
}
// the running total at step 5: municipalities are added one by one, from the town outwards
function sumHTML() {
  const N = IS.nat;
  $('.isum').innerHTML = `<div class="kk">Calvessa, an invented island, with illustrative numbers</div><div class="cnt"><b class="n">0</b> of ${N.n} <span class="lg">municipalities </span>added</div>
    <div class="tot"><b class="v">0 t</b><span class="vu">of plastic emitted a year</span></div>
    <div class="hb2"><i class="b1" style="background:${BURNC}"></i><i class="b2" style="background:${DEBC}"></i><u></u></div>
    <div class="nt rg"></div><div class="pk"></div><div class="nt was" hidden></div>
    <button class="real" type="button"><span class="lg">See it with real data</span><span class="sm">Real data</span> ›</button>`;
  $('.isum .real').onclick = () => { root.classList.add('real'); closeCard(); requestAnimationFrame(lines); };
  hud();
}
// the total as it stands (after the count-up, a change of measure or a what-if)
function hud() {
  const el = $('.isum'); if (!IS || !el || !el.firstChild) return;
  const N = IS.nat, sc = Math.max(N.hi, N.em0 * 1.3), u = el.querySelector('u'), ch = Math.abs(N.em - N.em0) > .5, was = el.querySelector('.was');
  u.style.left = N.lo / sc * 96 + '%'; u.style.width = (N.hi - N.lo) / sc * 96 + '%';
  el.querySelector('.rg').textContent = per ? `Range ${kg(N.lo * 1000 / N.pop)} to ${kg(N.hi * 1000 / N.pop)} · ${t(N.em)} in all` : `Range ${t(N.lo)} to ${t(N.hi)} · ${N.pc.toFixed(1)} kg per person`;
  el.querySelector('.vu').textContent = per ? 'of plastic emitted per person a year' : 'of plastic emitted a year';
  was.hidden = !ch; if (ch) was.innerHTML = `What-if: was ${per ? kg(N.em0 * 1000 / N.pop) : t(N.em0)} <button type="button">Reset all</button>`;
  const rb = was.querySelector('button'); if (rb) rb.onclick = () => { IS.muns.forEach(m => { if (m.cov !== m.cov0 || m.ctrl !== m.ctrl0) { m.cov = m.cov0; m.ctrl = m.ctrl0; IS.calc(m); } }); IS.sum(); const j = card; setView(lvl, per, true); if (j >= 1000 && j < 3000) openMun(j - 1000); };
  if (!el.classList.contains('done')) return;
  el.querySelector('.v').textContent = per ? kg(N.pc) : t(N.em);
  el.querySelector('.b1').style.width = N.burn / sc * 96 + '%'; el.querySelector('.b2').style.width = N.deb / sc * 96 + '%';
}
function sum5() {
  cancelAnimationFrame(sumRaf); if (!IS) return;
  const el = $('.isum'), M = IS.muns, N = IS.nat, sc = Math.max(N.hi, N.em0 * 1.3), t0 = performance.now(), n1 = el.querySelector('.n'), v1 = el.querySelector('.v'), b1 = el.querySelector('.b1'), b2 = el.querySelector('.b2');
  el.classList.remove('done'); root.classList.remove('sum');
  const tick = now => {
    if (cur !== 5) return; let n = 0, em = 0, bu = 0;
    for (const m of M) { const u = reduced ? 1 : Math.max(0, Math.min(1, (now - t0 - m.d) / 420)); if (u > 0) n++; em += m.em * u; bu += m.burn * u; }
    n1.textContent = n; v1.textContent = t(em); b1.style.width = bu / sc * 96 + '%'; b2.style.width = (em - bu) / sc * 96 + '%';
    if (em < N.em - .5) sumRaf = requestAnimationFrame(tick); else { el.classList.add('done'); root.classList.add('sum'); hud(); }
  };
  sumRaf = requestAnimationFrame(tick);
}

function explore() {
  const st = $('.stage');
  $('.zi').onclick = () => zoomBy(1.6); $('.zo').onclick = () => zoomBy(1 / 1.6); $('.zr').onclick = resetView; $('.zw').onclick = wholeIsland;
  const gest = () => { const p = [...ptrs.values()], n = p.length; return {cx: p.reduce((a, v) => a + v[0], 0) / n, cy: p.reduce((a, v) => a + v[1], 0) / n, d: n > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0, V: Object.assign({}, V)}; };
  st.addEventListener('pointerdown', e => {
    if (!svg || e.button > 0 || e.target.closest('.zb,.card,.isum,.agg,.lvs')) return;
    if (!ptrs.size) { dragged = false; cancelAnimationFrame(tw); syncV(); }
    ptrs.set(e.pointerId, [e.clientX, e.clientY]); g0 = gest();
  });
  st.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    const g = gest();
    if (!dragged) { if (ptrs.size < 2 && Math.hypot(g.cx - g0.cx, g.cy - g0.cy) < 6) return; dragged = true; st.classList.add('drag'); try { st.setPointerCapture(e.pointerId); } catch (_) {} }
    const r = st.getBoundingClientRect(), k = clampV(g0.V.k * (g0.d && g.d ? g.d / g0.d : 1), 0, 0).k, s = k / g0.V.k;
    userView({k, tx: g.cx - r.left - (g0.cx - r.left - g0.V.tx) * s, ty: g.cy - r.top - (g0.cy - r.top - g0.V.ty) * s});
  });
  const up = e => { if (!ptrs.delete(e.pointerId)) return; if (ptrs.size) g0 = gest(); else st.classList.remove('drag'); };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  st.addEventListener('click', e => { if (!dragged && card >= 0 && !e.target.closest('.card,.zb,.hs,.isum,.lvs,[data-m]')) closeCard(); });
  st.addEventListener('wheel', e => {
    if (!svg || e.target.closest('.agg,.card')) return;
    const now = performance.now(), dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, floor = isOn ? KI() : K0();   // the wheel stops at the town unless the island is already showing
    if (!e.ctrlKey && (now - lastPass < 350 || (dy > 0 && V.k <= floor * 1.001))) { lastPass = now; return; }   // a page scroll passing over, or zoomed right out: the page scrolls
    e.preventDefault(); cancelAnimationFrame(tw); syncV();
    const r = st.getBoundingClientRect();
    zoomAt(Math.exp(-Math.max(-60, Math.min(60, dy)) * (e.ctrlKey ? .012 : .0035)), e.clientX - r.left, e.clientY - r.top, floor);
  }, {passive: false});
}

// ---------------------------------------------------------------- steps
function next() { if (cur === 0 && intro < 2) setIntro(intro + 1); else go(cur === 5 ? 0 : cur + 1); }
function back() { if (cur === 0) { if (intro > 0) setIntro(intro - 1); } else go(cur - 1, 2); }
// the bar: Back is there from the province on; Next moves through the three views, then starts the steps
function barState() {
  $('.back').disabled = cur === 0 && intro === 0;
  $('.next').textContent = cur === 0 ? (intro < 2 ? 'Next ›' : 'Start ›') : cur === 5 ? 'Start again' : 'Next ›';
  if (cur === 0) root.dataset.in = intro; else delete root.dataset.in;
  crumb();
}
// the trail of places on the picture: the country, the province, the town; the one in view is marked
function crumb() {
  const c = $('.crumb'); if (!c) return;
  if (!IS) { c.hidden = true; return; }
  const at = cur === 0 ? intro : 2, pr = provName();
  if (!c.firstChild) { c.innerHTML = [['Calvessa', ''], [pr, ' province'], [townName(), '']].map(([a, b], j) => `${j ? '<i aria-hidden="true">›</i>' : ''}<button type="button" data-c="${j}">${esc(a)}<span class="lg">${b}</span></button>`).join('');
    c.querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); const j = +b.dataset.c;
      if (cur === 0) { setIntro(j); return; }
      if (j === 2) { closeCard(); resetView(); return; }
      ensureIsland(); syncV(); closeCard(); island(true); const to = fit(j ? provRect() : IS.view); glideTo(to, glideMs(to)); }); }
  c.hidden = false;
  c.querySelectorAll('button').forEach(b => b.toggleAttribute('aria-current', +b.dataset.c === at));
}
// one of step 0's three views
function setIntro(n) {
  n = Math.max(0, Math.min(2, n));
  if (cur !== 0) { go(0, n); return; }
  intro = n; timers.forEach(clearTimeout); timers = []; closeCard();
  if (n < 2) ensureIsland();
  const l0 = n === 0 ? 1 : 0; if (IS && (lvl !== l0 || per)) setView(l0, 0, true);
  barState(); panel(0); hint(false);
  camera();
}
function go(i, n) {
  i = Math.max(0, Math.min(5, i)); if (!W) return;
  if (i === 0 && cur === 0) { setIntro(n || 0); return; }
  if (i === cur) return;
  const first = cur < 0;
  intro = i === 0 ? n || 0 : 2;
  if (i === 0 && intro < 2) ensureIsland();
  timers.forEach(clearTimeout); timers = []; closeCard(); if (!first) hint(false);
  root.classList.remove('go3', 'go4', 'go5', 'real', 'sum'); cancelAnimationFrame(sumRaf);
  const l0 = i === 0 && intro === 0 ? 1 : 0; if (IS && (lvl !== l0 || per)) setView(l0, 0, true);    // the country view names its provinces
  shown.forEach(([d]) => d.classList.remove('on'));
  cur = i; root.dataset.s = i;
  root.querySelectorAll('.dots li').forEach((li, j) => { li.className = j + 1 < i ? 'done' : j + 1 === i ? 'cur' : ''; li.querySelector('button').toggleAttribute('aria-current', j + 1 === i); });
  barState();
  panel(i);
  camera(first);
  if (life) { if (i === 5) timers.push(setTimeout(() => { life.stop(); lifeOff = true; }, 900)); else if (!root.classList.contains('far')) { life.start(); lifeOff = false; } }
  const wait = first || reduced ? 0 : i === 5 ? 2100 : 1150;          // at step 5 the count starts once the camera has arrived and the total is showing
  timers.push(setTimeout(() => {
    if (i >= 3) root.classList.add('go' + i);
    if (i === 5) { sum5(); return; }
    showPins(PINS()[i], i === 3 ? 1000 : 0);
  }, wait));
}

// a new stage size refits the step's view; a viewer's own view keeps its middle and scale
let rz, sz = '';
new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => {
  if (!W) return;
  const st = $('.stage'), now = st.clientWidth + 'x' + st.clientHeight;
  if (now !== sz) { const was = sz; sz = now;
    if (user && was) { const [w0, h0] = was.split('x').map(Number); userView({k: V.k, tx: V.tx + (st.clientWidth - w0) / 2, ty: V.ty + (st.clientHeight - h0) / 2}); }
    else camera(true); }
  shown.forEach(([d, P]) => placePin(d, P)); placeHot(); placeCard(); lines(); }, 120); }).observe(root);

build();
fetch(BASE + 'sprites.json').then(r => r.json()).then(sp => {
  SPR = sp; W = window.buildWorld(sp, {live: !!window.startLife});
  cam = $('.world'); cam.innerHTML = W.svg; svg = cam.querySelector('svg'); $('.load').remove();
  svg.classList.add('tw'); svg.setAttribute('width', W.box[2] - W.box[0]); svg.setAttribute('height', W.box[3] - W.box[1]); svg.style.left = W.box[0] + 'px'; svg.style.top = W.box[1] + 'px'; svg.setAttribute('aria-hidden', 'true');
  fx(); $('.agg').innerHTML = aggHTML(); $('.aggx').onclick = () => root.classList.remove('real'); hot(); explore();
  if (window.startLife) life = window.startLife(svg, W, {still: reduced});
  deco();
  const s = /^#step-([0-5])$/.exec(location.hash); go(s ? +s[1] : 0);
  root.dataset.ready = 1;
  // the island is drawn once the town is up, in a quiet moment (or at once if step 5 or a zoom out asks for it first)
  (window.requestIdleCallback || (fn => setTimeout(fn, 400)))(() => { ensureIsland(); zoomBtns(); }, {timeout: 2500});
}).catch(e => { const l = $('.load'); if (l) l.textContent = 'The drawing could not be loaded.'; else throw e; });
})();
