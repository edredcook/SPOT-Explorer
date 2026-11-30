"""Cacheable municipal map tiles: images only, never vectors.

The map is cut into standard Web Mercator XYZ tiles, as web maps do, so the
browser keeps what it has already loaded and only asks for new squares when
the view moves. Each tile is 512 device pixels for 256 CSS pixels, so borders
stay sharp on high-density screens.

None of the tiles depends on a metric or statistic:

* ``units``: a 16-bit greyscale PNG whose pixel value is the 1-based position
  of a native unit in the country's ordered ID list (0 means no unit). The
  browser colours it from the released values it already holds, so all metrics
  share one tile set and switching metric needs no new image.
* ``borders``: an 8-bit greyscale PNG of antialiased unit-border coverage.
* ``outline``: a transparent PNG with one selected unit's antialiased outline.

Shapes come from the same prepared display levels as the existing PNG renderer
(or its canonical projection fallback). Tiles carry no coordinates; unit
positions in a tile are pixels, as in the existing rendered maps.
"""
from __future__ import annotations

from collections import OrderedDict
from hashlib import sha256
from io import BytesIO
import json
import math
from pathlib import Path
import threading

import numpy as np

from municipal_geometry import SELECTION_ORANGE, projected_feature
from municipal_paint import LODS, pack

TILE = 512                      # device pixels per tile
CSS_TILE = 256                  # CSS pixels per tile (2x density)
SUPERSAMPLE = 2                 # antialiasing for borders and outlines
MAX_ZOOM = 20                   # keeps tile-relative pixel coordinates in int32
RENDERER = 'spot-municipal-tiles/v1'
BORDER_ALPHA = 178              # unit borders: 70% white
BORDER_WIDTH = 0.75             # CSS px
BORDER_FADE = (0.25, 6, 26)     # minimum strength; fade from 6 to 32 device px across
OUTLINE = (((255, 255, 255, 255), 4.0), (SELECTION_ORANGE, 2.0))  # halo, stroke (CSS px)
MARGIN = 8                      # device px: strokes near a tile edge appear on both sides
MAX_UNITS = 65535               # unit positions fit a 16-bit tile pixel
TILE_CACHE_BYTES = 48 * 1024 * 1024
LEVEL_SLOTS = 4
TWO_PI = 2 * math.pi
KINDS = ('units', 'borders')


class StaleTileVersion(Exception):
    """A tile URL from an earlier geometry or renderer version."""


def tile_tolerance(z, latitude):
    """Prepared display level for a zoom: about 0.35 device px, as the PNG renderer.

    One level per country and zoom (at the country's latitude nearest the
    equator, the finest it needs), so neighbouring tiles always join exactly.
    """
    degrees = 0.35 * math.cos(math.radians(latitude)) * 360 / (TILE * 2 ** z)
    if degrees <= LODS[0]:
        return LODS[0]
    return min(LODS[-1], LODS[0] * 2 ** math.floor(math.log2(degrees / LODS[0])))


def validate_tile(z, x, y):
    if (any(type(value) is not int for value in (z, x, y)) or not 0 <= z <= MAX_ZOOM or
            not 0 <= x < 2 ** z or not 0 <= y < 2 ** z):
        raise ValueError('Use a map tile within the supported zoom range.')


def png(image):
    output = BytesIO()
    image.save(output, format='PNG', optimize=False, compress_level=6)
    return output.getvalue()


class _Level:
    """One country's projected display shapes at one level, as typed arrays."""
    __slots__ = ('xy', 'bounds', 'rings', 'polygons', 'features', 'owner', 'extent', 'nbytes')

    def __init__(self, arrays):
        self.xy = arrays['coordinates']
        self.bounds = arrays['bounds']
        self.rings = arrays['ring_offsets'].astype(np.intp)
        self.polygons = arrays['polygon_offsets'].astype(np.intp)
        self.features = arrays['feature_offsets'].astype(np.intp)
        # Polygon -> 1-based unit position, in the country's native-ID order.
        self.owner = np.repeat(np.arange(1, len(self.features), dtype=np.int64), np.diff(self.features))
        # Each polygon's larger side in projected units (for border fading).
        self.extent = np.maximum(self.bounds[:, 2] - self.bounds[:, 0], self.bounds[:, 3] - self.bounds[:, 1])
        self.nbytes = sum(int(getattr(self, name).nbytes) for name in self.__slots__[:-1])

    def rings_of(self, polygon):
        return [self.xy[self.rings[r]:self.rings[r + 1]]
                for r in range(self.polygons[polygon], self.polygons[polygon + 1])]

    def hits(self, ox, oy, span, margin, first=0, last=None):
        """Polygons touching a tile, with the world copy (shift) that touches it."""
        bounds = self.bounds[first:last]
        rows = (bounds[:, 3] >= oy - margin) & (bounds[:, 1] <= oy + span + margin)
        found = []
        for shift in (-TWO_PI, 0.0, TWO_PI):
            selected = np.flatnonzero(rows & (bounds[:, 2] + shift >= ox - margin) &
                                      (bounds[:, 0] + shift <= ox + span + margin))
            found.extend((first + int(index), shift) for index in selected)
        found.sort()
        return found


def tile_frame(z, x, y):
    span = TWO_PI / 2 ** z
    return -math.pi + x * span, -math.pi + y * span, span, TILE / span


def render_units_and_borders(level, z, x, y):
    """Unit-position tile and antialiased border tile, or None where empty."""
    from PIL import Image, ImageDraw
    ox, oy, span, scale = tile_frame(z, x, y)
    hits = level.hits(ox, oy, span, MARGIN / scale)
    if not hits:
        return None, None
    labels = Image.new('I', (TILE, TILE), 0)
    label_drawing = ImageDraw.Draw(labels)
    lines = Image.new('L', (TILE * SUPERSAMPLE, TILE * SUPERSAMPLE), 0)
    line_drawing = ImageDraw.Draw(lines)
    width = max(1, round(BORDER_WIDTH * TILE / CSS_TILE * SUPERSAMPLE))
    strokes = []
    for polygon, shift in hits:
        code = int(level.owner[polygon])
        offset = np.array([shift - ox, -oy])
        rings = [(ring + offset) * scale for ring in level.rings_of(polygon)]
        # Units only a few pixels across get fainter borders, so dense areas
        # keep their colour at overview zooms instead of turning white.
        fade = min(1.0, max(BORDER_FADE[0], (level.extent[polygon] * scale - BORDER_FADE[1]) / BORDER_FADE[2]))
        strokes.append((round(BORDER_ALPHA * fade), rings))
        if len(rings) == 1:
            label_drawing.polygon(rings[0].ravel().tolist(), fill=code)
        else:
            # Same deterministic overlap rule as the PNG renderer: holes keep
            # any unit drawn earlier instead of erasing it.
            west, north, east, south = (level.bounds[polygon] + [shift - ox, -oy, shift - ox, -oy]) * scale
            left, top = max(0, math.floor(west - 1)), max(0, math.floor(north - 1))
            right, bottom = min(TILE, math.ceil(east + 1)), min(TILE, math.ceil(south + 1))
            if left < right and top < bottom:
                mask = Image.new('L', (right - left, bottom - top))
                mask_drawing = ImageDraw.Draw(mask)
                local = [(ring - [left, top]).ravel().tolist() for ring in rings]
                mask_drawing.polygon(local[0], fill=255)
                for hole in local[1:]:
                    mask_drawing.polygon(hole, fill=0)
                labels.paste(code, (left, top, right, bottom), mask)
    # Faintest first, so a shared edge keeps the stronger of its two borders.
    for alpha, rings in sorted(strokes, key=lambda stroke: stroke[0]):
        for ring in rings:
            line_drawing.line((ring * SUPERSAMPLE).ravel().tolist(), fill=alpha, width=width, joint='curve')
    codes = np.asarray(labels, dtype=np.uint32)
    units = None
    if codes.any():
        if codes.max() > MAX_UNITS:
            raise ValueError('This country has more native units than a map tile can index.')
        # 16-bit greyscale PNG: the browser reads the numbers itself rather than
        # through a canvas, which privacy tools may perturb.
        units = png(Image.fromarray(codes.astype(np.uint16)))
    alpha = lines.reduce(SUPERSAMPLE)
    # 8-bit greyscale PNG of border coverage (the browser draws it in white).
    borders = png(alpha) if alpha.getbbox() is not None else None
    return units, borders


def render_outline(level, unit, z, x, y):
    """Halo and orange stroke for one unit (1-based position), or None."""
    from PIL import Image, ImageDraw
    ox, oy, span, scale = tile_frame(z, x, y)
    hits = level.hits(ox, oy, span, MARGIN / scale, level.features[unit - 1], level.features[unit])
    if not hits:
        return None
    # A transparent white background keeps the halo's antialiased edge white.
    image = Image.new('RGBA', (TILE * SUPERSAMPLE, TILE * SUPERSAMPLE), (255, 255, 255, 0))
    drawing = ImageDraw.Draw(image)
    factor = scale * SUPERSAMPLE
    rings = [(ring + [shift - ox, -oy]) * factor for polygon, shift in hits for ring in level.rings_of(polygon)]
    for colour, css_width in OUTLINE:
        width = max(1, round(css_width * TILE / CSS_TILE * SUPERSAMPLE))
        for ring in rings:
            drawing.line(ring.ravel().tolist(), fill=colour, width=width, joint='curve')
    image = image.reduce(SUPERSAMPLE)
    return png(image) if image.getbbox() is not None else None


class TileStore:
    """Bounded caches: a few display levels and recently rendered tile bytes."""

    def __init__(self, geometry):
        self.geometry = geometry
        self.lock = threading.Lock()
        self.load_lock = threading.Lock()
        self.levels = OrderedDict()
        self.tiles = OrderedDict()
        self.tile_bytes = 0
        manifest = geometry.manifest
        self.token = None
        if manifest is not None:
            identity = {'renderer': RENDERER, 'database': manifest['database']['sha256'],
                        'preparation': manifest.get('preparation'),
                        'code': sha256(Path(__file__).read_bytes()).hexdigest()}
            self.token = sha256(json.dumps(identity, sort_keys=True).encode()).hexdigest()[:20]

    def tileset(self, country):
        metadata = self.geometry.metadata(country)
        if self.token is None or not metadata.get('available'):
            return {'available': False, 'country': country}
        ids = [native_id for native_id, _ in self.geometry.assignments(country)]
        if len(ids) > MAX_UNITS:
            return {'available': False, 'country': country}
        return {'available': True, 'country': country, 'token': self.token,
                'path': f'/api/municipal/tiles/{self.token}/{country}',
                'tile_size': CSS_TILE, 'pixel_ratio': TILE // CSS_TILE, 'max_zoom': MAX_ZOOM,
                'encoding': {'units': 'png-grey16-unit-position', 'borders': 'png-grey8-coverage',
                             'outline': 'png-rgba'},
                'bounds': metadata.get('bounds'), 'ids': ids}

    def _tolerance(self, country, z):
        west, south, east, north = self.geometry.metadata(country)['bounds']
        latitude = 0 if south <= 0 <= north else min(abs(south), abs(north))
        return tile_tolerance(z, latitude)

    def _level(self, country, tolerance):
        key = (country, tolerance)
        with self.lock:
            if key in self.levels:
                self.levels.move_to_end(key)
                return self.levels[key]
        with self.load_lock:
            with self.lock:
                if key in self.levels:
                    return self.levels[key]
            rows = self.geometry.assignments(country)
            arrays = None
            if self.geometry.paint_store is not None:
                arrays = self.geometry.paint_store.arrays(country, tolerance, rows)
            if arrays is None:
                # Verified finest shapes, projected exactly as the PNG renderer's fallback.
                data = self.geometry._country(country)
                arrays = pack([(native_id, projected_feature(shape, tolerance))
                               for native_id, _, shape in data.features], rows)
            level = _Level(arrays)
            with self.lock:
                self.levels[key] = level
                while len(self.levels) > LEVEL_SLOTS:
                    self.levels.popitem(last=False)
            return level

    def _cached(self, key):
        with self.lock:
            if key in self.tiles:
                self.tiles.move_to_end(key)
                return True, self.tiles[key] or None
        return False, None

    def _store(self, key, body):
        body = body or b''
        with self.lock:
            if key in self.tiles:
                return
            self.tiles[key] = body
            self.tile_bytes += len(body) + 256
            while self.tile_bytes > TILE_CACHE_BYTES and self.tiles:
                _, expired = self.tiles.popitem(last=False)
                self.tile_bytes -= len(expired) + 256

    def tile(self, token, country, kind, z, x, y, unit=None):
        """PNG bytes, or None for an empty tile."""
        validate_tile(z, x, y)
        if kind not in (*KINDS, 'outline'):
            raise ValueError('Select a recognised map tile layer.')
        if token != self.token or self.token is None:
            raise StaleTileVersion('This map tile version is no longer current.')
        if not self.geometry.metadata(country).get('available'):
            raise FileNotFoundError('Municipal geometry is unavailable.')
        key = (country, kind, z, x, y, unit)
        hit, body = self._cached(key)
        if hit:
            return body
        level = self._level(country, self._tolerance(country, z))
        if kind == 'outline':
            if type(unit) is not int or not 1 <= unit < len(level.features):
                raise ValueError('Select a native municipality from the chosen country.')
            body = render_outline(level, unit, z, x, y)
            self._store(key, body)
            return body
        units, borders = render_units_and_borders(level, z, x, y)
        self._store((country, 'units', z, x, y, None), units)
        self._store((country, 'borders', z, x, y, None), borders)
        return units if kind == 'units' else borders
