"""The maps' lakes and rivers: provenance, detail squares and well-known water."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import prepare_water  # noqa: E402

ASSETS = ROOT / "web" / "assets"
WORLD = json.loads((ASSETS / prepare_water.WORLD_FILE).read_text(encoding="utf-8"))
DETAIL = WORLD["detail"]


def points(flat, scale):
    x = y = 0
    for i in range(0, len(flat), 2):
        x += flat[i]; y += flat[i + 1]
        yield x / scale, y / scale


def signed_area(ring):
    return sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1])) / 2


def cells():
    for key in DETAIL["cells"]:
        yield key, json.loads((ASSETS / DETAIL["path"] / f"{key}.json").read_text(encoding="utf-8"))


class MapWaterChecks(unittest.TestCase):
    def test_provenance_matches_the_pinned_sources(self):
        source = WORLD["source"]
        self.assertEqual(source["version"], prepare_water.VERSION)
        self.assertEqual(source["license"], "Public domain")
        for tier, (lakes, rivers, _tolerance, decimals) in prepare_water.TIERS.items():
            files = source[tier]["files"]
            self.assertEqual(source[tier]["scale"], 10 ** decimals)
            for key in (lakes, rivers):
                self.assertEqual(files[key]["sha256"], prepare_water.SOURCES[key]["sha256"])
                self.assertTrue(files[key]["url"].endswith(prepare_water.SOURCES[key]["file"]))

    def test_lists_rise_in_suggested_zoom(self):
        # The map and the home page read up to a zoom, so each list must be in order.
        for kind in ("lakes", "rivers"):
            zooms = [row[0] for row in WORLD[kind]]
            self.assertEqual(zooms, sorted(zooms), kind)
            self.assertTrue(all(0 <= z <= 10 for z in zooms), kind)

    def test_every_listed_square_is_served_and_no_other(self):
        on_disk = sorted(path.stem for path in (ASSETS / DETAIL["path"]).glob("*.json"))
        self.assertEqual(on_disk, sorted(DETAIL["cells"]))
        lakes, rivers = set(), set()
        for key, cell in cells():
            column, row = map(int, key.split("_"))
            self.assertTrue(0 <= column < 360 // DETAIL["cell"] and 0 <= row < 180 // DETAIL["cell"], key)
            self.assertTrue(cell["lakes"] or cell["rivers"], key)
            lakes.update(item[0] for item in cell["lakes"])
            rivers.update(item[0] for item in cell["rivers"])
        # Every lake and river is in at least one square, under one id.
        self.assertEqual(lakes, set(range(DETAIL["lakes"])))
        self.assertEqual(rivers, set(range(DETAIL["rivers"])))

    def test_lakes_wind_as_d3_expects(self):
        # d3-geo reads a clockwise outer ring as the inside; the other way
        # round a lake would fill the whole world.
        scale = WORLD["scale"]
        for _min, name, parts in WORLD["lakes"]:
            for rings in parts:
                outer = list(points(rings[0], scale))
                self.assertLess(signed_area(outer), 0, name)
                for hole in rings[1:]:
                    self.assertGreater(signed_area(list(points(hole, scale))), 0, name)

    def test_well_known_water_is_where_it_should_be(self):
        scale = WORLD["scale"]

        def box(parts):
            xs, ys = zip(*(p for flat in parts for p in points(flat, scale)))
            return min(xs), min(ys), max(xs), max(ys)

        lakes = {row[1]: box([rings[0] for rings in row[2]]) for row in WORLD["lakes"]}
        rivers = {row[2]: box(row[3]) for row in WORLD["rivers"]}
        for name, (lon, lat), table in (("Lake Victoria", (33, -1), lakes), ("Lake Baikal", (108, 53), lakes),
                                        ("Ganges", (85, 25.5), rivers), ("Amazonas", (-60, -3), rivers), ("Nile", (31.5, 22), rivers)):
            self.assertIn(name, table)
            west, south, east, north = table[name]
            self.assertTrue(west <= lon <= east and south <= lat <= north, (name, table[name]))

    def test_files_stay_light(self):
        # The world file loads with every map; a detail square only when zoomed in there.
        self.assertLess((ASSETS / prepare_water.WORLD_FILE).stat().st_size, 200_000)
        self.assertLess(max((ASSETS / DETAIL["path"] / f"{key}.json").stat().st_size for key in DETAIL["cells"]), 250_000)


if __name__ == "__main__":
    unittest.main()
