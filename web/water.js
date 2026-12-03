'use strict';
// Lakes and rivers for the maps, from Natural Earth (public domain), prepared
// by tools/prepare_water.py. The world file (1:50m) loads with a map. Finer
// 1:10m lakes and rivers come in 30-degree squares, loaded only for the part
// of the world in view and only once someone zooms in. Each lake and river
// keeps Natural Earth's suggested zoom (min), so smaller ones join as the map
// zooms in. Coordinates arrive as whole-number steps and are decoded once.
(function () {
  const ROOT = '/static/assets/';
  let world = null;
  const cells = new Map(), detail = {lakes: new Map(), rivers: new Map()};

  // x0, y0, dx1, dy1, ... in 1/scale degrees, to [[lon, lat], ...].
  function line(flat, scale) {
    const out = new Array(flat.length >> 1);
    let x = 0, y = 0;
    for (let i = 0, j = 0; i < flat.length; i += 2, j++) { x += flat[i]; y += flat[i + 1]; out[j] = [x / scale, y / scale]; }
    return out;
  }
  function boxOf(lines) {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const points of lines) for (const [x, y] of points) {
      if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y;
    }
    return box;
  }
  function lake([min, name, parts], scale) {
    const coordinates = parts.map(rings => rings.map(ring => line(ring, scale)));
    return {min, name, geometry: {type: 'MultiPolygon', coordinates}, box: boxOf(coordinates.map(rings => rings[0]))};
  }
  function river([min, rank, name, parts], scale) {
    const coordinates = parts.map(part => line(part, scale));
    return {min, rank, name, geometry: {type: 'MultiLineString', coordinates}, box: boxOf(coordinates)};
  }
  function decode(payload) {
    const scale = payload.scale;
    return {lakes: payload.lakes.map(row => lake(row, scale)), rivers: payload.rivers.map(row => river(row, scale)), detail: payload.detail || null};
  }
  async function fetchJSON(url) {
    const response = await fetch(url, {headers: {Accept: 'application/json'}});
    if (!response.ok) throw Error('Lakes and rivers could not be loaded.');
    return response.json();
  }
  function load() {
    if (!world) world = fetchJSON(ROOT + 'map_water.json').then(decode).catch(error => { world = null; throw error; });
    return world;
  }
  // The squares a box of [west, south, east, north] touches, as "column_row"
  // keys, keeping only those the world file lists (the rest hold no water).
  function cellKeys(box, info) {
    if (!info) return [];
    const size = info.cell, columns = 360 / size, rows = 180 / size, listed = new Set(info.cells), keys = [];
    const col = v => Math.max(0, Math.min(columns - 1, Math.floor((v + 180) / size)));
    const row = v => Math.max(0, Math.min(rows - 1, Math.floor((v + 90) / size)));
    for (let c = col(box[0]); c <= col(box[2]); c++) for (let r = row(box[1]); r <= row(box[3]); r++) {
      const key = c + '_' + r;
      if (listed.has(key)) keys.push(key);
    }
    return keys;
  }
  // Loads the detail squares for a box. Resolves true once any new square has
  // arrived (so the map draws again), false if all were already here.
  function loadDetail(box, info) {
    const wanted = cellKeys(box, info).filter(key => !cells.has(key));
    if (!wanted.length) return Promise.resolve(false);
    return Promise.all(wanted.map(key => {
      const job = fetchJSON(ROOT + info.path + key + '.json').then(payload => {
        // A lake or river in several squares arrives with each; one id keeps it once.
        for (const [id, ...row] of payload.lakes) if (!detail.lakes.has(id)) detail.lakes.set(id, lake(row, info.scale));
        for (const [id, ...row] of payload.rivers) if (!detail.rivers.has(id)) detail.rivers.set(id, river(row, info.scale));
        return true;
      }).catch(() => { cells.delete(key); return false; });
      cells.set(key, job);
      return job;
    })).then(done => done.some(Boolean));
  }
  // Whether every detail square for a box is here.
  function hasDetail(box, info) { return cellKeys(box, info).every(key => cells.has(key)); }
  // The lakes and rivers to draw: those whose suggested zoom has been reached
  // and whose box meets the given box. `extra` lets a map show them a little
  // earlier (positive) or later than Natural Earth suggests.
  function pick(list, z, box, extra = 0) {
    const out = [];
    for (const item of list) {
      if (item.min > z + extra) continue;
      const b = item.box;
      if (box && (b[2] < box[0] || b[0] > box[2] || b[3] < box[1] || b[1] > box[3])) continue;
      out.push(item);
    }
    return out;
  }
  const api = {load, decode, line, cellKeys, loadDetail, hasDetail, pick, detail: () => detail};
  if (typeof window !== 'undefined') window.SPOTWater = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
