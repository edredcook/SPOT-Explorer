"""One display point per municipal unit, for circles and pies on the map.

Proportional circles and pies need somewhere to sit. The browser has no
municipal shapes (tiles are images), so the server gives it one rounded label
point per native unit: the centroid of the unit's largest part, or a point
guaranteed inside that part when the centroid falls outside it (a crescent,
or a hole). Points are rounded to 0.001 degrees (about 100 m). A label point
cannot reconstruct a boundary; no vector geometry leaves the server.

Points come from the same prepared display level the tiles use (or its
verified fallback), in the country's native-ID order, and are cached per
country. They do not depend on a metric or statistic.
"""
from __future__ import annotations

from collections import OrderedDict
import math
import threading

from municipal_geometry import projected_feature
from municipal_paint import LODS, pack

LOD = LODS[2]       # 0.004 degrees: well inside a unit at any useful zoom
DECIMALS = 3        # about 100 m
SLOTS = 8           # a few countries' points; Brazil's 5,504 are about 0.2 MB


def unproject(x, y):
    """Mercator radians (as the prepared arrays) to rounded lon/lat degrees."""
    lon = (math.degrees(x) + 180) % 360 - 180
    lat = math.degrees(2 * math.atan(math.exp(-y)) - math.pi / 2)
    return [round(lon, DECIMALS), round(lat, DECIMALS)]


def label_point(polygon):
    """The polygon's centroid, or a point inside it when that falls outside."""
    try:
        point = polygon.centroid
        if not polygon.covers(point):
            point = polygon.representative_point()
        if not point.is_empty and math.isfinite(point.x) and math.isfinite(point.y):
            return point.x, point.y
    except Exception:  # an unusable simplified ring: fall back to its box
        pass
    west, south, east, north = polygon.bounds
    return (west + east) / 2, (south + north) / 2


def anchors_from_arrays(arrays):
    """{native_id: [lon, lat]} from one country's projected display arrays."""
    from shapely.geometry import Polygon

    xy = arrays['coordinates']
    rings, polygons, features = (arrays[name] for name in ('ring_offsets', 'polygon_offsets', 'feature_offsets'))
    output = {}
    for i, native_id in enumerate(arrays['native_ids']):
        best, best_area = None, -1.0
        for j in range(int(features[i]), int(features[i + 1])):
            parts = [xy[int(rings[k]):int(rings[k + 1])] for k in range(int(polygons[j]), int(polygons[j + 1]))]
            if not parts or len(parts[0]) < 3:
                continue
            polygon = Polygon(parts[0], [ring for ring in parts[1:] if len(ring) >= 3])
            area = polygon.area
            if area > best_area:
                best, best_area = polygon, area
        if best is not None and not best.is_empty:
            output[str(native_id)] = unproject(*label_point(best))
    return output


class AnchorStore:
    """Small LRU of per-country label points; geometry stays on the server."""

    def __init__(self, geometry):
        self.geometry = geometry
        self.lock = threading.Lock()
        self.load_lock = threading.Lock()
        self.cache = OrderedDict()

    def _arrays(self, country):
        rows = self.geometry.assignments(country)
        arrays = None
        if self.geometry.paint_store is not None:
            arrays = self.geometry.paint_store.arrays(country, LOD, rows)
        if arrays is None:
            # Verified finest shapes, projected exactly as the tiles' fallback.
            data = self.geometry._country(country)
            arrays = pack([(native_id, projected_feature(shape, LOD))
                           for native_id, _, shape in data.features], rows)
        return arrays

    def anchors(self, country):
        """{'available': bool, 'country': id, 'anchors': {native_id: [lon, lat]}}."""
        if not self.geometry.metadata(country).get('available'):
            return {'available': False, 'country': country}
        with self.lock:
            if country in self.cache:
                self.cache.move_to_end(country)
                return self.cache[country]
        with self.load_lock:
            with self.lock:
                if country in self.cache:
                    return self.cache[country]
            payload = {'available': True, 'country': country, 'decimals': DECIMALS,
                       'anchors': anchors_from_arrays(self._arrays(country))}
            with self.lock:
                self.cache[country] = payload
                while len(self.cache) > SLOTS:
                    self.cache.popitem(last=False)
            return payload
