"""Country-scoped municipal results and server-rendered map images.

The source geometries stay outside public assets and downloads. The browser
receives one metric's released summaries and a bounded-size image, rather than
the full workbook or a global vector layer.
"""
from __future__ import annotations

from collections import OrderedDict
import gzip
import json
from hashlib import sha256
import math
from pathlib import Path
import threading

from flask import Response, jsonify, request

from municipal_data import MunicipalDataError, MunicipalStore


def register_municipal(app, bundle, *, data_root=None, geometry_root=None):
    from municipal_anchors import AnchorStore
    from municipal_geometry import GeoStore
    from municipal_tiles import WORLD, StaleTileVersion, TileStore

    base = Path(__file__).resolve().parent
    store = MunicipalStore(data_root)
    geometry = GeoStore(geometry_root or base / '.runtime' / 'municipal')
    tiles = TileStore(geometry)
    anchors = AnchorStore(geometry)
    definitions = {m['id']: m for m in bundle['metrics'] if m['family'] == 'outputs'}
    countries = {row['id']: row for row in bundle['entities']}
    app.extensions['municipal_store'] = store
    app.extensions['municipal_geometry'] = geometry
    app.extensions['municipal_tiles'] = tiles
    app.extensions['municipal_anchors'] = anchors
    # Published responses are immutable for this worker. Retain a small number
    # of compressed bodies without keeping several countries' decoded rows.
    compressed_bodies = OrderedDict()
    compressed_bytes = 0
    compression_lock = threading.Lock()
    compression_limit = 3 * 1024 * 1024

    def gzip_body(raw):
        nonlocal compressed_bytes
        key = sha256(raw).digest()
        with compression_lock:
            if key in compressed_bodies:
                compressed_bodies.move_to_end(key)
                return compressed_bodies[key]
        # A faster compression level trades a little bandwidth for less work on
        # the shared CPU. The decompressed JSON bytes remain exactly the same.
        body = gzip.compress(raw, compresslevel=1, mtime=0)
        with compression_lock:
            if key in compressed_bodies:
                return compressed_bodies[key]
            if len(body) <= compression_limit:
                while compressed_bodies and (len(compressed_bodies) >= 12 or
                                               compressed_bytes + len(body) > compression_limit):
                    _, expired = compressed_bodies.popitem(last=False)
                    compressed_bytes -= len(expired)
                compressed_bodies[key] = body
                compressed_bytes += len(body)
        return body

    def error(message, status=400):
        return jsonify(error={'code': 'municipal_unavailable' if status == 503 else 'invalid_query',
                              'message': message}), status

    def selectors(extra=()):
        allowed = {'country', 'metric', 'statistic', 'area', *extra}
        for key in request.args:
            if key not in allowed or len(request.args.getlist(key)) != 1:
                raise ValueError('Use each recognised municipal selector once.')
        country = request.args.get('country', 'IND')
        metric = request.args.get('metric', 'plas_em')
        statistic = request.args.get('statistic', 'Mean')
        area = request.args.get('area')
        if country not in countries:
            raise ValueError('Select a recognised country or territory.')
        if metric not in definitions:
            raise ValueError('Select a recognised municipal output metric.')
        if statistic not in ('Mean', 'Median'):
            raise ValueError('Select Mean or Median for municipal results.')
        if area is not None and (not area or len(area) > 250):
            raise ValueError('Select a native area from the chosen country.')
        return country, metric, statistic, area

    def compressed_json(payload):
        response = Response(payload, mimetype='application/json') if isinstance(payload, bytes) else jsonify(payload)
        response.vary.add('Accept-Encoding')
        if request.accept_encodings['gzip'] > 0 and len(response.get_data()) > 1024:
            response.set_data(gzip_body(response.get_data()))
            response.headers['Content-Encoding'] = 'gzip'
        return response

    def geometry_metadata(country=None):
        # Geometry readiness is explicit; numeric tables remain usable if the
        # optional build asset is absent. The full vector data is never returned.
        return geometry.metadata(country)

    # The world range of each output over every country's municipalities
    # (tools/prepare_municipal_ranges.py), so the maps colour every country on
    # one key. Left out when the file is missing or was made from another
    # municipal release; the maps then fall back to the chosen country's range.
    world_ranges = None

    def world_range(metric):
        nonlocal world_ranges
        if world_ranges is None:
            world_ranges = {}
            try:
                path = store.root.parent / 'municipal_ranges.json'
                ranges = json.loads(path.read_text(encoding='utf8'))
                manifest = sha256((store.root / 'manifest.json').read_bytes()).hexdigest()
                if ranges.get('schema') == 'spot-municipal-ranges/v1' and ranges.get('source_manifest_sha256') == manifest:
                    world_ranges = ranges
            except (OSError, ValueError):
                pass
        if not world_ranges:
            return None
        return {'metric': world_ranges['metrics'].get(metric), 'per_person': world_ranges['per_person'].get(metric)}

    def matching_release(released):
        expected = bundle['release']
        version = lambda item: item.get('version') or item.get('model_version') or item.get('id')
        if version(released) != version(expected) or released.get('model_year') != expected.get('model_year'):
            raise MunicipalDataError('Municipal and national release identities differ.')

    def country_values(country, metric, statistic, area):
        payload = store.country(country, [metric], statistic, area)
        matching_release(payload['release'])
        spatial = geometry_metadata(country)
        payload['country'] = {**countries[country], **payload['country']}
        payload.update(metric=payload['metrics'][0], count=payload['unit_count'], level='municipal')
        payload['geometry_ready'] = bool(spatial.get('available', spatial.get('geometry_ready', False)))
        if spatial.get('bounds'):
            payload['bounds'] = spatial['bounds']
            if area is not None:
                native_area = next((a for a in spatial.get('areas', []) if a['id'] == area), None)
                if native_area and native_area.get('bounds'):
                    payload['bounds'] = native_area['bounds']
        values = [row['values'][metric]['value'] for row in payload['rows']
                  if row['values'][metric]['value'] is not None]
        payload['legend'] = {'minimum': min(values, default=None),
                             'maximum': max(values, default=None), 'scale': 'log1p'}
        if statistic == 'Mean':
            payload['world'] = world_range(metric)
        return payload

    def numeric(name, low, high, *, integer=False):
        try:
            raw = request.args[name]
            value = int(raw) if integer else float(raw)
        except (KeyError, TypeError, ValueError):
            raise ValueError('Use a valid map viewport.') from None
        if not math.isfinite(value) or not low <= value <= high:
            raise ValueError('The map viewport is outside the supported range.')
        return value

    def viewport():
        width = numeric('width', 100, 2000, integer=True)
        height = numeric('height', 100, 1400, integer=True)
        if width * height > 2_000_000:
            raise ValueError('Use a map viewport of at most two million pixels.')
        return (width, height, numeric('scale', 1, 100_000_000),
                numeric('tx', -1e9, 1e9), numeric('ty', -1e9, 1e9))

    def handled(fn):
        def invoke(*args, **kwargs):
            try:
                return fn(*args, **kwargs)
            except (KeyError, ValueError) as exc:
                return error(str(exc).strip("'"))
            except (FileNotFoundError, MunicipalDataError):
                return error('Municipal detail is unavailable. National and regional maps remain available.', 503)
        invoke.__name__ = fn.__name__
        return invoke

    @app.get('/api/municipal/meta')
    @handled
    def municipal_metadata():
        if request.args:
            raise ValueError('Municipal metadata does not accept query parameters.')
        payload = store.metadata()
        if payload.get('available'):
            matching_release(payload['release'])
            if {country['id'] for country in payload['countries']} != set(countries):
                raise MunicipalDataError('Municipal and national country registries differ.')
        spatial_manifest = geometry_metadata()
        payload['geometry'] = {key: spatial_manifest[key] for key in ('available', 'count', 'source', 'simplification')
                               if key in spatial_manifest}
        rows = []
        for item in payload.get('countries', []):
            spatial = geometry_metadata(item['id'])
            row = {**countries[item['id']], **item, 'count': item['units'],
                   'geometry_ready': bool(spatial.get('available', spatial.get('geometry_ready', False)))}
            if spatial.get('bounds'):
                row['bounds'] = spatial['bounds']
            spatial_areas = {a['id']: a for a in spatial.get('areas', [])}
            row['areas'] = [{**area, **({'bounds': spatial_areas[area['id']]['bounds']}
                                      if spatial_areas.get(area['id'], {}).get('bounds') else {})}
                            for area in item['areas']]
            rows.append(row)
        payload['countries'] = rows
        return compressed_json(payload)

    @app.get('/api/municipal/values')
    @handled
    def municipal_values():
        return compressed_json(country_values(*selectors()))

    @app.get('/api/municipal/map.png')
    @handled
    def municipal_image():
        country, metric, statistic, area = selectors(('width', 'height', 'scale', 'tx', 'ty'))
        width, height, scale, tx, ty = viewport()
        payload = country_values(country, metric, statistic, area)
        values = {r['id']: r['values'][metric]['value'] for r in payload['rows']}
        image = geometry.render_png(country, values, area, width, height, scale, tx, ty,
                                    payload['legend']['maximum'])
        return Response(image, mimetype='image/png')

    @app.get('/api/municipal/selection.png')
    @handled
    def municipal_selection():
        allowed = {'country', 'municipality', 'area', 'width', 'height', 'scale', 'tx', 'ty'}
        for key in request.args:
            if key not in allowed or len(request.args.getlist(key)) != 1:
                raise ValueError('Use each recognised selection selector once.')
        country = request.args.get('country')
        native_id = request.args.get('municipality', '')
        area = request.args.get('area')
        if country not in countries:
            raise ValueError('Select a recognised country or territory.')
        if not native_id or len(native_id) > 160 or native_id.split('.', 1)[0] != country:
            raise ValueError('Select a native municipality from the chosen country.')
        metadata = store.metadata()
        matching_release(metadata.get('release', {}))
        entry = next((row for row in metadata['countries'] if row['id'] == country), None)
        if entry is None:
            raise MunicipalDataError('Municipal and national country registries differ.')
        if area is not None and area not in {row['id'] for row in entry['areas']}:
            raise ValueError('Select a native area from the chosen country.')
        # Identification and drawing use the private geometry registry. Selecting
        # an outline needs neither all metric values nor another base-map paint.
        image = geometry.render_selection_png(country, native_id, area, *viewport())
        return Response(image, mimetype='image/png')

    def tile_response(body):
        # Tile URLs carry a geometry/renderer version, so a tile never changes.
        response = Response(body, mimetype='image/png') if body else Response(status=204)
        response.headers['Cache-Control'] = 'public, max-age=31536000, immutable'
        return response

    def tile_or_stale(*args):
        try:
            return tile_response(tiles.tile(*args))
        except StaleTileVersion as exc:
            response = jsonify(error={'code': 'stale_tiles', 'message': str(exc)})
            response.status_code = 404
            response.headers['Cache-Control'] = 'no-store'
            return response

    def tile_country(country):
        if request.args:
            raise ValueError('Map tiles do not accept query parameters.')
        if country not in countries and country != WORLD:
            raise ValueError('Select a recognised country or territory.')
        return country

    @app.get('/api/municipal/tileset')
    @handled
    def municipal_tileset():
        for key in request.args:
            if key != 'country' or len(request.args.getlist(key)) != 1:
                raise ValueError('Use the country selector once.')
        country = request.args.get('country')
        # WLD: every country's municipalities in one tile set, for whole-world views.
        if country != WORLD and country not in countries:
            raise ValueError('Select a recognised country or territory.')
        response = compressed_json(tiles.world_tileset() if country == WORLD else tiles.tileset(country))
        # Always recheck: it names the current tile version, which a deploy changes.
        response.headers['Cache-Control'] = 'no-cache'
        response.add_etag()
        return response.make_conditional(request)

    # ---------- the whole world at Municipalities ----------
    # One metric's means for every municipality, in the world tile set's order
    # (rounded to four significant figures: they only colour the map; popups
    # and cards use the country's own values), and the populations for per
    # person colours. Kept for a few metrics, as JSON bytes.
    world_bodies = OrderedDict()
    world_lock = threading.Lock()

    def world_column(name, values_by_id):
        tileset = tiles.world_tileset()
        if not tileset.get('available'):
            raise FileNotFoundError('Municipal geometry is unavailable.')
        short = lambda v: None if v is None or not math.isfinite(v) else float(f'{v:.4g}')
        return {'token': tileset['token'], 'count': len(tileset['ids']),
                name: [short(values_by_id.get(native_id)) for native_id in tileset['ids']]}

    def world_body(key, build):
        with world_lock:
            if key in world_bodies:
                world_bodies.move_to_end(key)
                return world_bodies[key]
        payload = json.dumps(build(), separators=(',', ':'), allow_nan=False).encode()
        with world_lock:
            world_bodies[key] = payload
            while len(world_bodies) > 8:
                world_bodies.popitem(last=False)
        return payload

    def world_response(payload):
        response = compressed_json(payload)
        # The values follow the tile set's order, which a deploy may change.
        response.headers['Cache-Control'] = 'no-cache'
        response.add_etag()
        return response.make_conditional(request)

    @app.get('/api/municipal/world/values')
    @handled
    def municipal_world_values():
        for key in request.args:
            if key != 'metric' or len(request.args.getlist(key)) != 1:
                raise ValueError('Use the metric selector once.')
        metric = request.args.get('metric', 'plas_em')
        if metric not in definitions:
            raise ValueError('Select a recognised municipal output metric.')
        return world_response(world_body(('values', metric), lambda: {
            'metric': metric, 'statistic': 'Mean', 'world': world_range(metric),
            **world_column('mean', store.world_means(metric))}))

    @app.get('/api/municipal/world/population')
    @handled
    def municipal_world_population():
        if request.args:
            raise ValueError('World population does not accept query parameters.')
        return world_response(world_body(('population',), lambda: world_column('population', store.world_population())))

    @app.get('/api/municipal/anchors')
    @handled
    def municipal_anchors():
        # One rounded label point per unit, for circles and pies. Metric
        # independent; revalidated like the tileset, since a deploy may change it.
        for key in request.args:
            if key != 'country' or len(request.args.getlist(key)) != 1:
                raise ValueError('Use the country selector once.')
        country = request.args.get('country')
        if country not in countries:
            raise ValueError('Select a recognised country or territory.')
        response = compressed_json(anchors.anchors(country))
        response.headers['Cache-Control'] = 'no-cache'
        response.add_etag()
        return response.make_conditional(request)

    @app.get('/api/municipal/area')
    @handled
    def municipal_area():
        # Area (km²) of one municipality, or of a country as the sum of its
        # municipalities, measured on the WGS84 ellipsoid from the prepared
        # released boundaries. Only the number leaves the server.
        for key in request.args:
            if key != 'id' or len(request.args.getlist(key)) != 1:
                raise ValueError('Use the id selector once.')
        place = request.args.get('id', '')
        country = place.split('.', 1)[0]
        if not place or len(place) > 160 or country not in countries:
            raise ValueError('Select a recognised country or municipality.')
        areas = geometry.unit_areas(country)
        if place == country:
            value, units = sum(areas.values()), len(areas)
        elif place in areas:
            value, units = areas[place], 1
        else:
            raise ValueError('Select a recognised country or municipality.')
        response = jsonify(id=place, area_km2=float(f'{value:.4g}'), units=units)
        response.headers['Cache-Control'] = 'public, max-age=3600'
        return response

    @app.get('/api/municipal/shape.png')
    @handled
    def municipal_shape():
        # One municipality on its own for a Compare card, filled with the
        # card's colour (the map's colour for its value). A picture, like the
        # map tiles: the boundary itself never leaves the server.
        for key in request.args:
            if key not in {'id', 'width', 'height', 'fill'} or len(request.args.getlist(key)) != 1:
                raise ValueError('Use each shape selector once.')
        place = request.args.get('id', '')
        country = place.split('.', 1)[0]
        if not place or len(place) > 160 or country not in countries:
            raise ValueError('Select a recognised municipality.')
        width = numeric('width', 16, 1200, integer=True)
        height = numeric('height', 16, 800, integer=True)
        fill = request.args.get('fill', 'cdd0cc')
        if len(fill) != 6 or any(c not in '0123456789abcdefABCDEF' for c in fill):
            raise ValueError('Use a six-digit hex colour.')
        image = geometry.render_unit_png(country, place, width, height, tuple(int(fill[i:i + 2], 16) for i in (0, 2, 4)))
        response = Response(image, mimetype='image/png')
        response.headers['Cache-Control'] = 'public, max-age=3600'
        return response

    GLOBE_METRICS = ('plas_em', 'plas_burn_em', 'plas_debris_em', 'plas_em_per_cap', 'col_cov_pct_gen_exc_lit', 'people_no_col')
    # Where each unit's waste goes, for the globe's facility symbols: waste generated
    # (t a year) and the shares sent to each kind of facility. Appended after lon and lat.
    GLOBE_FLOWS = ('wg', 'cont_disp_pct_gen', 'uncont_disp_pct_gen', 'incin_pct_gen', 'compost_pct_gen', 'recy_pct_gen')
    GLOBE_COLUMNS = ['id', 'name', 'area', 'population', *GLOBE_METRICS, 'lon', 'lat', *GLOBE_FLOWS]

    @app.get('/api/municipal/globe')
    @handled
    def municipal_globe():
        # One country's municipalities for the globe page: names, six released means,
        # each unit's label point (the same rounded points the maps use for circles)
        # and where its waste goes. lon and lat are null when the geometry is not
        # prepared. No boundary leaves the server.
        for key in request.args:
            if key != 'country' or len(request.args.getlist(key)) != 1:
                raise ValueError('Use the country selector once.')
        country = request.args.get('country')
        if country not in countries:
            raise ValueError('Select a recognised country or territory.')
        payload = store.country(country, [*GLOBE_METRICS, *GLOBE_FLOWS], 'Mean')
        matching_release(payload['release'])
        try:
            points = anchors.anchors(country)
        except (FileNotFoundError, MunicipalDataError, OSError, ValueError):
            points = {'available': False}
        at = points.get('anchors', {}) if points.get('available') else {}
        short = lambda v: None if v is None or not math.isfinite(v) else float(f'{v:.4g}')
        rows = []
        for row in payload['rows']:
            values = [short(row['values'][metric]['mean']) for metric in GLOBE_METRICS]
            if values[0] is None:
                continue
            lon, lat = at.get(row['id']) or (None, None)
            flows = [short(row['values'][metric]['mean']) for metric in GLOBE_FLOWS]
            rows.append([row['id'], row['name'], row['admin_names'][0] or '', round(row['population'] or 0),
                         *values, lon, lat, *flows])
        return compressed_json({'release': bundle['release'], 'country_id': country, 'statistic': 'Mean',
                                'positions': bool(at), 'columns': GLOBE_COLUMNS, 'rows': rows})

    @app.get('/api/municipal/tiles/<token>/<country>/<any(units, borders):kind>/<int:z>/<int:x>/<int:y>.png')
    @handled
    def municipal_tile(token, country, kind, z, x, y):
        return tile_or_stale(token, tile_country(country), kind, z, x, y)

    @app.get('/api/municipal/tiles/<token>/<country>/outline/<int:unit>/<int:z>/<int:x>/<int:y>.png')
    @handled
    def municipal_outline_tile(token, country, unit, z, x, y):
        return tile_or_stale(token, tile_country(country), 'outline', z, x, y, unit)

    @app.get('/api/municipal/inspect')
    @handled
    def municipal_inspect():
        country, metric, statistic, area = selectors(('lon', 'lat'))
        lon, lat = numeric('lon', -180, 180), numeric('lat', -90, 90)
        payload = country_values(country, metric, statistic, area)
        identifier = geometry.inspect(country, lon, lat, area)
        row = next((row for row in payload['rows'] if row['id'] == identifier), None)
        return compressed_json({'country_id': country, 'metric': payload['metric'],
                                'statistic': statistic, 'area': area, 'release': bundle['release'], 'row': row})
