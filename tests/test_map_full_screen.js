'use strict';
// Full screen on the Maps tab and the globe (Ed, 6 Dec 2026: "I haven't managed to make the full screen work on any
// device yet"). The four-corners tool was Zoom to the selected place; the site had no full screen. map.js fullView
// covers the window with the map's column on every browser and asks for the browser's own full screen where there is
// one (not on an iPhone, where Safari gives it only to videos).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const map = require(path.join(root, 'web/map.js'));

function classes() {
  const set = new Set();
  return {contains: c => set.has(c), toggle: (c, on) => { if (on) set.add(c); else set.delete(c); return on; }, set};
}
function target() {
  const handlers = {};
  return {handlers, addEventListener: (type, fn) => { (handlers[type] = handlers[type] || []).push(fn); }, fire(type, event = {}) { for (const fn of handlers[type] || []) fn(event); }};
}
// A page with or without the browser's own full screen.
function page({browserFull = true} = {}) {
  const doc = target(), asked = [];
  const root = {classList: classes(), requestFullscreen: browserFull ? function () { asked.push('ask'); doc.fullscreenElement = this; doc.fire('fullscreenchange'); return Promise.resolve(); } : undefined};
  Object.assign(doc, {documentElement: root, fullscreenElement: null, fullscreenEnabled: browserFull, querySelector: () => null,
    exitFullscreen() { asked.push('leave'); doc.fullscreenElement = null; doc.fire('fullscreenchange'); return Promise.resolve(); }});
  const svg = {innerHTML: ''}, attrs = {};
  const button = Object.assign(target(), {title: '', setAttribute: (k, v) => { attrs[k] = v; }, querySelector: () => svg, attrs, svg});
  let open = null;
  const box = {classList: classes(), querySelector: () => open, setOpen: el => { open = el; }};
  global.document = doc;
  return {doc, root, button, box, asked};
}
const escape = (over = {}) => ({key: 'Escape', target: {closest: () => null}, ...over});

test('on a desktop or an iPad the column fills the window and the browser goes full screen too; the button is the way out', () => {
  const {doc, root, button, box, asked} = page();
  const seen = [];
  const full = map.fullView({button, box, onChange: on => seen.push(on)});
  assert.equal(button.attrs['aria-label'], 'Full screen');
  button.fire('click');
  assert.equal(full.on, true);
  assert.ok(box.classList.contains('is-full') && root.classList.contains('has-full-map'));
  assert.deepEqual(asked, ['ask']);
  assert.equal(button.attrs['aria-label'], 'Exit full screen');
  assert.equal(button.title, 'Exit full screen');
  assert.match(button.svg.innerHTML, /M9 4v5H4/, 'the corners turn inwards');
  button.fire('click');
  assert.equal(full.on, false);
  assert.ok(!box.classList.contains('is-full') && !root.classList.contains('has-full-map'));
  assert.deepEqual(asked, ['ask', 'leave']);
  assert.equal(doc.fullscreenElement, null);
  assert.deepEqual(seen, [true, false]);
  assert.match(button.svg.innerHTML, /M4 9V4h5/);
});

test("the browser's own way out (its Escape or X) ends full screen on the page too", () => {
  const {doc, box, button} = page();
  const full = map.fullView({button, box});
  full.enter();
  doc.fullscreenElement = null; doc.fire('fullscreenchange');
  assert.equal(full.on, false);
  assert.ok(!box.classList.contains('is-full'));
});

test('Safari on an iPad leaving its full screen while you type in Search keeps the column filling the window', () => {
  const {doc, box, button} = page();
  const search = {matches: s => s.includes('input')};
  box.contains = el => el === search;
  const full = map.fullView({button, box});
  full.enter();
  doc.activeElement = search;
  doc.fullscreenElement = null; doc.fire('fullscreenchange');
  assert.equal(full.on, true);
  assert.ok(box.classList.contains('is-full'));
  button.fire('click');
  assert.equal(full.on, false);
});

test('on an iPhone (no full screen but for videos) the column still fills the window, and Escape or the button ends it', () => {
  const {box, button, asked, doc} = page({browserFull: false});
  const full = map.fullView({button, box});
  button.fire('click');
  assert.equal(full.on, true);
  assert.ok(box.classList.contains('is-full'));
  assert.deepEqual(asked, [], 'nothing is asked of the browser');
  // Escape closes an open panel first (its own handler), and only then leaves full screen.
  box.setOpen({});
  doc.fire('keydown', escape());
  assert.equal(full.on, true);
  box.setOpen(null);
  doc.fire('keydown', escape({target: {closest: () => ({})}}));
  assert.equal(full.on, true, 'Escape in the search box is the search box’s');
  doc.fire('keydown', escape());
  assert.equal(full.on, false);
});

test('leaving the map for another tab ends full screen', () => {
  const {box, button} = page({browserFull: false});
  const full = map.fullView({button, box});
  full.enter();
  map.leaveFull();
  assert.equal(full.on, false);
  map.leaveFull();
  assert.equal(full.on, false);
});

test('every map page has Full screen as the last tool, and Zoom to the selected place no longer looks like it', () => {
  const corners = '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>';
  // the Map + globe trial has one tools column for both (mapglobe.js, 16 Dec 2026); Pause, shown only with the globe,
  // sits just before Full screen
  for (const file of ['web/index.html', 'web/globe.html', 'web/map-globe.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    const tools = html.slice(html.indexOf('<div class="map-tools"'), html.indexOf('<div id="map-search-panel"'));
    const buttons = [...tools.matchAll(/<button id="([a-z-]+)"/g)].map(m => m[1]);
    assert.equal(buttons.at(-1), 'map-full', file);
    const fit = tools.slice(tools.indexOf('<button id="map-fit"'), tools.indexOf('</button>', tools.indexOf('<button id="map-fit"')));
    assert.ok(!fit.includes(corners), file + ': Zoom to the selected place has its own icon');
    const fullButton = tools.slice(tools.indexOf('<button id="map-full"'));
    assert.ok(fullButton.includes(corners) && fullButton.includes('aria-label="Full screen"'), file);
  }
  assert.match(fs.readFileSync(path.join(root, 'web/globe-explore.js'), 'utf8'), /M\.fullView\(\{button: \$\('map-full'\), box: atlas/);
  // the two share one control on the one button: a second fullView on it listens rather than toggling twice
  assert.ok(fs.readFileSync(path.join(root, 'web/map.js'), 'utf8').includes('if (button.spotFull) { button.spotFull.listen(onChange); return button.spotFull; }'));
  assert.match(fs.readFileSync(path.join(root, 'web/app.js'), 'utf8'), /if \(!onMaps\(name\)\) window\.SPOTMap\?\.leaveFull\?\.\(\);/);
  assert.match(fs.readFileSync(path.join(root, 'web/styles.css'), 'utf8'), /#app-main \.map-main\.is-full\{position:fixed;inset:0;/);
});
