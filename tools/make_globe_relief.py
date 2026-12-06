"""The Globe page's Relief look, shaded the same way as the Maps tab's relief (web/relief.js shade()).

Ed (6 Dec 2026): the flat map shows the sea floor and the globe did not. The globe's relief was a land-only hillshade from
NASA's GEBCO heights plus a blurred sea-depth tone; this draws land and sea floor together from the flat map's own source,
Terrain Tiles on AWS (Mapzen/Tilezen "terrarium" PNGs, no key; height in metres = R*256 + G + B/256 - 32768), with
relief.js's light (north-west, 42 degrees up) and tones: land lit at full strength, the sea floor lighter over the shelves,
darker in the deep ocean, its ridges shaded at 40%. One grey picture, 128 = no change under soft-light, as WebP (the busy
sea floor made a JPEG half as big again).

    python tools/make_globe_relief.py [cache-folder]   ->  web/assets/globe/looks/relief.webp (4096 x 2048, equirectangular)

The tiles are read at zoom 4 (16 x 16 tiles, about 10 km a pixel at the equator, the picture's own scale) and turned from
Web Mercator into latitude and longitude rows; past them, from 83 degrees, the shading fades out. Slopes
are exaggerated as relief.js does at the matching zoom (see the shading below).
"""
import io
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parents[1]
CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO / '.terrarium-cache'
URL = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png'
Z, SIZE, W, H = 4, 256, 4096, 2048
EARTH = 40075016.686
COARSE, FINE, SEA = (float(v) for v in sys.argv[2:5]) if len(sys.argv) > 4 else (0.75, 0.45, 2.0)
QUALITY = int(sys.argv[5]) if len(sys.argv) > 5 else 72


def tile(x, y):
    path = CACHE / f'{Z}-{x}-{y}.png'
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(URL.format(z=Z, x=x, y=y), timeout=60) as r:
            path.write_bytes(r.read())
    rgb = np.asarray(Image.open(path).convert('RGB'), np.float64)
    return rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768


n = 2 ** Z
merc = np.block([[tile(x, y) for x in range(n)] for y in range(n)])  # rows from 85.05 N down to 85.05 S

# Web Mercator rows to latitude rows, interpolating between the two nearest
lat = (90 - (np.arange(H) + 0.5) / H * 180) * np.pi / 180
lim = np.arctan(np.sinh(np.pi))
row = (1 - np.log(np.tan(np.pi / 4 + np.clip(lat, -lim, lim) / 2)) / np.pi) / 2 * merc.shape[0] - 0.5
row = np.clip(row, 0, merc.shape[0] - 1)
r0 = np.floor(row).astype(int)
r1 = np.minimum(r0 + 1, merc.shape[0] - 1)
f = (row - r0)[:, None]
cols = (np.arange(W) + 0.5) * merc.shape[1] / W - 0.5
c0 = np.floor(cols).astype(int) % merc.shape[1]
c1 = (c0 + 1) % merc.shape[1]
g = (cols - np.floor(cols))[None, :]
h = (merc[r0][:, c0] * (1 - g) + merc[r0][:, c1] * g) * (1 - f) + (merc[r1][:, c0] * (1 - g) + merc[r1][:, c1] * g) * f

# relief.js shade(): the same light and tones, on latitude-longitude pixels. The Maps tab shades coarse heights on its world
# view and finer ones as you zoom in; the globe has one picture for every zoom, so it adds the two: the slopes of the heights
# smoothed to about the Maps tab's world-view tiles (zoom 2, exaggerated as relief.js does there), which still show once the
# globe draws the picture small, and the zoom-4 slopes for the detail seen closer in.
az, alt = np.radians(315), np.radians(42)
LX, LY, LZ = np.cos(alt) * np.sin(az), np.cos(alt) * np.cos(az), np.sin(alt)
mx = (EARTH * np.clip(np.cos(lat), 0.02, 1) / W)[:, None]
my = EARTH / 2 / H


def exaggeration(z, max_zoom=15):
    return 2 ** ((max_zoom - z) * .3 + max(0, 6 - z) * .8)


def blur(a, sigma):
    """Gaussian smoothing: round the world east to west, the edge row repeated north and south."""
    r = int(3 * sigma)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    p = np.pad(a, ((0, 0), (r, r)), mode='wrap')
    a = sum(k[i] * p[:, i:i + a.shape[1]] for i in range(2 * r + 1))
    p = np.pad(a, ((r, r), (0, 0)), mode='edge')
    return sum(k[i] * p[i:i + a.shape[0]] for i in range(2 * r + 1))


def light(h, ex):
    nx = -(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * ex / (2 * mx)
    down, up = np.vstack([h[1:], h[-1:]]), np.vstack([h[:1], h[:-1]])
    ny = (down - up) * ex / (2 * my)
    return (nx * LX + ny * LY + LZ) / np.sqrt(nx * nx + ny * ny + 1) - LZ


lit = COARSE * light(blur(h, 2), exaggeration(2)) + FINE * light(h, exaggeration(4))
depth = -h
lift = 30 * np.minimum(1, depth / 120)
deep = 75 * np.minimum(1, np.maximum(0, (depth - 200) / 5300)) ** .6
tone = np.where(h >= 0, np.clip(128 + lit * 230, 20, 235), np.clip(128 + lift - deep + lit * 90 * SEA, 40, 230))
# the tiles stop at 85 degrees: the shading fades to no change from 83 degrees to there, so the poles are left as they are
polar = np.clip((np.abs(lat) - np.radians(83)) / (lim - np.radians(83)), 0, 1)[:, None]
tone = tone * (1 - polar) + 128 * polar
out = REPO / 'web' / 'assets' / 'globe' / 'looks' / 'relief.webp'
Image.fromarray(tone.round().astype(np.uint8), 'L').save(out, quality=QUALITY, method=6)
print(out, tone.shape, 'coarse', COARSE, 'fine', FINE, 'sea', SEA, 'percentiles', np.percentile(tone, [1, 50, 99]).round())
