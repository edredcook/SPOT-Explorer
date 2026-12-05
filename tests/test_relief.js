'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const zlib = require('node:zlib');
const relief = require(path.resolve(__dirname, '..', 'web/relief.js'));

// A terrarium PNG of the given heights (metres), with a different PNG filter on each row.
function terrariumPNG(heights, size) {
  const raw = Buffer.alloc((size * 3 + 1) * size), rgb = Buffer.alloc(size * size * 3);
  heights.forEach((h, i) => { const v = h + 32768, r = Math.floor(v / 256), g = Math.floor(v - r * 256), b = Math.round((v - r * 256 - g) * 256); rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = Math.min(255, b); });
  for (let y = 0; y < size; y++) {
    const filter = y % 5, out = y * (size * 3 + 1); raw[out] = filter;
    for (let i = 0; i < size * 3; i++) {
      const x = rgb[y * size * 3 + i], a = i >= 3 ? rgb[y * size * 3 + i - 3] : 0, b = y ? rgb[(y - 1) * size * 3 + i] : 0, c = y && i >= 3 ? rgb[(y - 1) * size * 3 + i - 3] : 0;
      let p = 0;
      if (filter === 1) p = a; else if (filter === 2) p = b; else if (filter === 3) p = (a + b) >> 1;
      else if (filter === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      raw[out + 1 + i] = (x - p) & 255;
    }
  }
  const chunk = (name, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); return Buffer.concat([len, Buffer.from(name), data, Buffer.alloc(4)]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

test('terrarium tiles decode back to their heights, whatever the PNG filter', async () => {
  const size = 16, heights = Array.from({length: size * size}, (_, i) => Math.round(((i * 37) % 9000) - 4000));
  const image = await relief.decodePNG(terrariumPNG(heights, size));
  assert.equal(image.width, size); assert.equal(image.channels, 3);
  const back = relief.heights(image);
  heights.forEach((h, i) => assert.ok(Math.abs(back[i] - h) < 0.01, `${i}: ${back[i]} vs ${h}`));
});

test('a PNG that is not 8-bit colour is refused rather than misread', async () => {
  const png = terrariumPNG([0, 0, 0, 0], 2); png[24] = 16; // bit depth
  await assert.rejects(relief.decodePNG(png));
  await assert.rejects(relief.decodePNG(Buffer.from('not a png')));
});

test('flat land leaves the colours alone; slopes facing the north-west light are lighter', () => {
  const size = 32, z = 10, y = 400;
  const flat = relief.shade(new Float32Array(size * size).fill(250), z, y, size);
  assert.ok(flat.every(v => v === 128));
  // Rising to the east: the slope faces west, towards the light.
  const east = relief.shade(Float32Array.from({length: size * size}, (_, i) => 500 + (i % size) * 40), z, y, size);
  // Rising to the west: the slope faces east, away from it.
  const west = relief.shade(Float32Array.from({length: size * size}, (_, i) => 500 - (i % size) * 40), z, y, size);
  assert.ok(east[size * 10 + 10] > 140, String(east[size * 10 + 10]));
  assert.ok(west[size * 10 + 10] < 116, String(west[size * 10 + 10]));
  // Rising to the south faces north, also towards the light.
  const south = relief.shade(Float32Array.from({length: size * size}, (_, i) => 500 + Math.floor(i / size) * 40), z, y, size);
  assert.ok(south[size * 10 + 10] > 140);
  // Edges are shaded like the middle, so neighbouring tiles meet without a seam.
  assert.ok(Math.abs(east[size * 10] - east[size * 10 + 10]) <= 1 && Math.abs(east[size * 10 + size - 1] - east[size * 10 + 10]) <= 1);
});

test('the sea floor is lighter over the shelf and darker in the deep ocean', () => {
  const size = 8, z = 4, y = 7, at = h => relief.shade(new Float32Array(size * size).fill(h), z, y, size)[27];
  assert.ok(at(-150) > 150, String(at(-150)));
  assert.ok(at(-5000) < 95, String(at(-5000)));
  assert.ok(Math.abs(at(-3) - 128) <= 1, 'land just below sea level, such as polders, barely changes');
});

test('mountains are exaggerated more as the map zooms out', () => {
  assert.equal(relief.exaggeration(15), 1);
  for (let z = 0; z < 15; z++) assert.ok(relief.exaggeration(z) > relief.exaggeration(z + 1));
  assert.ok(relief.exaggeration(2) > 100 && relief.exaggeration(2) < 200);
});

test('tiles are chosen at about one tile pixel to a screen pixel, wrapping round the world', () => {
  assert.equal(relief.tileZoom(256 / (2 * Math.PI)), 0);
  assert.equal(relief.tileZoom(256 * 2 ** 9 / (2 * Math.PI)), 9);
  assert.equal(relief.tileZoom(1e12), relief.MAX_ZOOM);
  // The world at zoom 2 is 1024 px wide; a 1500 px view shows a column twice.
  const scale = 1024 / (2 * Math.PI), camera = {scale, tx: 750, ty: 512};
  const list = relief.visibleTiles(camera, 1500, 900, 2);
  assert.ok(list.every(t => t.wx >= 0 && t.wx < 4 && t.y >= 0 && t.y < 4));
  assert.ok(list.length > 16);
  const first = list[0];
  assert.ok(Math.hypot(first.left + first.size / 2 - 750, first.top + first.size / 2 - 450) <= first.size, 'nearest the centre first');
});
