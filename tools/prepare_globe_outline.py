"""Prepare the detailed country outlines the globes load when zoomed in.

The globes' whole-world outline (web/assets/home_world.json) is simplified by
0.12 degrees, about 13 km, which is right for the whole world but drifts well
off the municipal areas once you zoom in. These are Natural Earth 1:10m map
units in 30-degree squares, loaded only for the squares in view once someone
zooms in:

- web/assets/globe/outline/<column>_<row>.json: for one square,
  "fill": the countries' land, cut to the square (with a small overlap), for
  repainting that part of the globe's texture: [SPOT id or null, rings[]];
  "lines": every coast and border inside the square, once each, for the crisp
  lines lying on the globe. Lines are cut exactly at the square's edges, so
  neighbouring squares join.
- web/assets/globe/outline/index.json: which squares exist, and the source.

Columns count from 180W and rows from 90S, as for the water squares
(tools/prepare_water.py). Coordinates are whole numbers of 1/scale degrees,
each line or ring stored as x0, y0 then the change to each next point.
Countries are matched to SPOT ids through the Maps tab's own crosswalk
(web/assets/world_boundaries.geojson, by Natural Earth GU_A3 code), so the
fill colours match the rest of the globe. The 1:10m map units split a few
countries that the 1:50m boundaries keep whole (Somalia and Puntland, Iraq and
Iraqi Kurdistan, mainland Netherlands, Norway and Syria under codes of their
own): those take their country's id (ADM0_A3) and join its land, so they are
coloured and have no border inside, as on the Maps tab.

No statistical value is read or written. The download is pinned by SHA256 and
cached under ignored qa-artifacts/map-source.
Run: python tools/prepare_globe_outline.py
"""
from __future__ import annotations

import hashlib
import json
import urllib.request
from pathlib import Path

import shapely
from shapely.geometry import box, shape
from shapely.ops import linemerge, unary_union

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "web" / "assets"
CACHE = ROOT / "qa-artifacts" / "map-source"
VERSION = "5.1.1"
RAW = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v{VERSION}/geojson/"
SOURCE = {"file": "ne_10m_admin_0_map_units.geojson",
          "sha256": "57da82be755f4afccd8f3b14251bb2752f5df1395f47d2d86f817470c4a48862"}
OUTPUT, CELL, DECIMALS = "globe/outline", 30, 3
LINE_TOL = 0.005    # degrees, about 0.5 km: under a pixel at the globes' closest zoom
MIN_LINE = 0.02     # degrees: closed rings smaller than this across (tiny islets) are left out
FILL_TOL = 0.025    # degrees: well under one texel of the globe's 4096 px texture (0.088 degrees)
MIN_FILL = 0.0005   # square degrees: smaller islets are not painted (under a texel)
PAD = 0.25          # degrees of overlap beyond the square, so a repainted square has no seam


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def source(cache=CACHE):
    path = cache / SOURCE["file"]
    if not path.exists():
        request = urllib.request.Request(RAW + SOURCE["file"], headers={"User-Agent": "SPOT-explorer-map-preparation/1"})
        with urllib.request.urlopen(request, timeout=180) as response:
            blob = response.read()
        if digest(blob) != SOURCE["sha256"]:
            raise ValueError("Unrecognised source. Review a new version before changing the pinned hash.")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(blob)
    blob = path.read_bytes()
    if digest(blob) != SOURCE["sha256"]:
        raise ValueError(f"Cached source checksum differs: {path}")
    return json.loads(blob)


def encode(coordinates):
    scale = 10 ** DECIMALS
    out, last = [], None
    for x, y, *_ in coordinates:
        point = (round(x * scale), round(y * scale))
        if point == last:
            continue
        out.extend(point if last is None else (point[0] - last[0], point[1] - last[1]))
        last = point
    return out


def parts(geometry, kind):
    if geometry.is_empty:
        return []
    if geometry.geom_type == kind:
        return [geometry]
    if hasattr(geometry, "geoms"):
        return [g for item in geometry.geoms for g in parts(item, kind)]
    return []


def crosswalk():
    """Natural Earth codes -> SPOT ids, from the Maps tab's prepared boundaries: by map unit (GU_A3), and by country
    (ADM0_A3, where all its units have one id) for the 1:10m units the 1:50m boundaries do not split out."""
    boundaries = json.loads((ASSETS / "world_boundaries.geojson").read_text(encoding="utf-8"))
    units, countries = {}, {}
    for feature in boundaries["features"]:
        p = feature["properties"]
        if p.get("spot_id"):
            units[p["gu_a3"]] = p["spot_id"]
            countries.setdefault(p["adm0_a3"], set()).add(p["spot_id"])
    return units, {code: next(iter(found)) for code, found in countries.items() if len(found) == 1}


def countries_of(features, units, countries):
    """[(SPOT id or None, land)] for the map units: a unit the crosswalk does not name takes its country's id (the unit named
    by the country's own code, else the one id all its units share) and joins the land of that country's named unit, if it
    has one (Puntland and Somalia together; Iraqi Kurdistan with Iraq)."""
    groups, home = {}, {}
    for feature in features:
        p = feature["properties"]
        if p["GU_A3"] in units:
            home.setdefault((p["ADM0_A3"], units[p["GU_A3"]]), p["GU_A3"])
    for feature in features:
        p = feature["properties"]
        geometry = shape(feature["geometry"])
        if not geometry.is_valid:
            geometry = geometry.buffer(0)
        if p["GU_A3"] in units:
            key, spot = p["GU_A3"], units[p["GU_A3"]]
        else:
            spot = units.get(p["ADM0_A3"]) or countries.get(p["ADM0_A3"])
            key = home.get((p["ADM0_A3"], spot), (p["ADM0_A3"], spot)) if spot else p["GU_A3"]
        groups.setdefault(key, (spot, []))[1].append(geometry)
    return [(spot, shapes[0] if len(shapes) == 1 else unary_union(shapes)) for spot, shapes in groups.values()]


def build(cache=CACHE, assets=ASSETS):
    countries = countries_of(source(cache)["features"], *crosswalk())

    # Every coast and border once: the union of all outlines, less the artificial
    # edges along 180 degrees and the South Pole.
    seams = unary_union([box(179.999, -90, 180, 90), box(-180, -90, -179.999, 90), box(-180, -90, 180, -89.999)])
    linework = linemerge(unary_union([g.boundary for _, g in countries])).difference(seams)
    lines = []
    for line in parts(linework, "LineString"):
        line = line.simplify(LINE_TOL, preserve_topology=False)
        x0, y0, x1, y1 = line.bounds
        if line.is_empty or (line.is_closed and max(x1 - x0, y1 - y0) < MIN_LINE):
            continue
        lines.append(line)
    lines = shapely.STRtree(lines), lines
    fills = [(key, geometry.simplify(FILL_TOL, preserve_topology=True)) for key, geometry in countries]

    folder = assets / OUTPUT
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.json"):
        old.unlink()
    squares, total = {}, 0
    for column in range(360 // CELL):
        for row in range(180 // CELL):
            west, south = -180 + column * CELL, -90 + row * CELL
            cell = box(west, south, west + CELL, south + CELL)
            padded = box(west - PAD, south - PAD, west + CELL + PAD, south + CELL + PAD)
            fill = []
            for key, geometry in fills:
                if not geometry.intersects(padded):
                    continue
                for polygon in parts(geometry.intersection(padded), "Polygon"):
                    if polygon.area < MIN_FILL:
                        continue
                    rings = [encode(polygon.exterior.coords)] + [encode(r.coords) for r in polygon.interiors]
                    rings = [r for r in rings if len(r) >= 6]
                    if rings:
                        fill.append([key, rings])
            cut = []
            tree, items = lines
            for index in tree.query(cell):
                for piece in parts(items[index].intersection(cell), "LineString"):
                    flat = encode(piece.coords)
                    if len(flat) >= 4:
                        cut.append(flat)
            if not fill and not cut:
                continue
            key = f"{column}_{row}"
            blob = json.dumps({"scale": 10 ** DECIMALS, "fill": fill, "lines": cut}, separators=(",", ":")).encode()
            (folder / f"{key}.json").write_bytes(blob)
            squares[key] = len(blob)
            total += len(blob)
    index = {
        "source": {"name": "Natural Earth Admin 0 map units, 1:10m", "version": VERSION,
                   "url": RAW + SOURCE["file"], "sha256": SOURCE["sha256"], "license": "Public domain",
                   "license_url": "https://www.naturalearthdata.com/about/terms-of-use/",
                   "lines": f"Unique coasts and borders, Shapely simplify {LINE_TOL} degrees; closed rings under {MIN_LINE} degrees across left out",
                   "fill": f"Shapely simplify {FILL_TOL} degrees; parts under {MIN_FILL} square degrees left out; cut {PAD} degrees beyond each square",
                   "ids": "SPOT ids through web/assets/world_boundaries.geojson (GU_A3 code, else the country's ADM0_A3 code, joined to its land); null where no SPOT result"},
        "scale": 10 ** DECIMALS, "cell": CELL,
        "encoding": "Whole numbers of 1/scale degrees; each line or ring is x0, y0 then the change to each next point",
        "squares": dict(sorted(squares.items())),
    }
    (folder / "index.json").write_text(json.dumps(index, indent=1) + "\n", encoding="utf-8")
    return len(squares), total


if __name__ == "__main__":
    count, total = build()
    print(f"Wrote {count} squares, {total:,} bytes, to web/assets/{OUTPUT}/")
