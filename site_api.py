"""Read-only routes used by the redesigned explorer.

Every number returned here is copied from the published release, except the
World Bank regions, which the release does not have: their means are summed
from the released country means in world_bank.py and flagged ``calculated``.
No percentile is estimated from another statistic.
Calculated display units (for example mass per person where the release has
no per-person output) are made in the browser from the released mean and the
released population, and are labelled there as calculated.
"""
from __future__ import annotations

import csv
import gzip
import io
import threading

from flask import Response, jsonify, request

STAT_KEYS = (('Mean', 'mean'), ('5th percentile', 'p5'), ('Lower quartile', 'q1'),
             ('Median', 'median'), ('Upper quartile', 'q3'), ('95th percentile', 'p95'))
SCHEMES = {'UN Region': 'region', 'UN Subregion': 'subregion',
           'UN Intermediate region': 'intermediate_region', 'OECD region': 'oecd',
           'Income category': 'income', 'World': None, 'World Bank region': 'wb_region'}
ENTITY_FIELDS = ('id', 'name', 'population', 'rural_share', 'income', 'region',
                 'subregion', 'intermediate_region', 'oecd', 'wb_region')
FAMILIES = ('outputs', 'processes', 'coefficients')
# Municipal CSV column -> key in the municipal store's values.
MUNICIPAL_CSV_STATISTICS = {'mean': 'mean', '5th_percentile': 'low', '25th_percentile': 'q1', 'median': 'median',
                            '75th_percentile': 'q3', '95th_percentile': 'high'}


def _released(source, calculated=False):
    values = {short: source.get(long) for long, short in STAT_KEYS}
    if calculated:
        values['calculated'] = True
    return values


INTERMEDIATE = 'UN Intermediate region'


def intermediate_cover(entities, groups):
    """Released UN groups that cover the world once, for a map of intermediate regions.

    The UN defines intermediate regions only for some subregions (Sub-Saharan
    Africa and Latin America and the Caribbean, plus the Channel Islands in
    Northern Europe). The release puts every other country in one 'NA'
    intermediate region, which is not a region. Here a subregion is split into
    its intermediate regions only where they hold all its countries; any other
    subregion is one area, and an intermediate region inside it (the Channel
    Islands) is listed under ``contains`` rather than drawn, as the subregion's
    released values already include it. Every country is in exactly one row, so
    the rows add up to the world. Returns ``(group_id, members, contains)``.
    """
    by_name = {(g['scheme'], g['name']): key for key, g in groups.items()}
    subregions = {}
    for entity in entities.values():
        subregions.setdefault(entity['subregion'], []).append(entity)
    cover = []
    for subregion, members in subregions.items():
        names = {e['intermediate_region'] for e in members}
        if 'NA' not in names:
            for name in sorted(names):
                cover.append((by_name[(INTERMEDIATE, name)],
                              [e['id'] for e in members if e['intermediate_region'] == name], []))
        else:
            contains = [by_name[(INTERMEDIATE, name)] for name in sorted(names - {'NA'})]
            cover.append((by_name[('UN Subregion', subregion)], [e['id'] for e in members], contains))
    return sorted(cover, key=lambda row: row[0])


def register_site(app, bundle):
    entities = {row['id']: row for row in bundle['entities']}
    groups = {row['id']: row for row in bundle.get('groups', [])}
    metrics = {(row['family'], row['id']): row for row in bundle['metrics']}
    release = bundle['release']
    search_lock = threading.Lock()
    search_state = {'index': None}

    class Invalid(ValueError):
        pass

    @app.errorhandler(Invalid)
    def invalid(exc):
        return jsonify(error={'code': 'invalid_query', 'message': str(exc)}), 400

    def only(allowed):
        for key in request.args:
            if key not in allowed:
                raise Invalid(f'Unsupported query parameter: {key}')
            if len(request.args.getlist(key)) != 1:
                raise Invalid(f'Use {key} once.')

    def members_of(scheme, group):
        field = SCHEMES[scheme]
        return [e['id'] for e in entities.values() if field is None or e.get(field) == group['name']]

    @app.get('/api/values')
    def released_values():
        """All released statistics of one metric for every country or group.

        ``fill=subregion`` (UN intermediate regions only) gives the map's
        version: countries with no intermediate region take their subregion,
        so each country is in one row and the rows add up to the world.
        """
        only({'level', 'scheme', 'family', 'metric', 'fill'})
        level = request.args.get('level', 'national')
        family = request.args.get('family', 'outputs')
        metric = request.args.get('metric', 'plas_em')
        fill = request.args.get('fill')
        if level not in ('national', 'regional'):
            raise Invalid('Select national or regional values.')
        if family not in FAMILIES or (family, metric) not in metrics:
            raise Invalid('Select a released metric.')
        rows = []

        def group_row(key, members, **extra):
            group = groups[key]
            calculated = bool(group.get('calculated'))
            return {'id': key, 'name': group['name'], 'scheme': group['scheme'],
                    'population': group.get('population'), 'rural_share': group.get('rural_share'),
                    'members': members, 'calculated': calculated, **extra,
                    'v': _released(bundle['aggregated'][key][family][metric], calculated)}

        if level == 'national':
            if fill is not None:
                raise Invalid('fill applies to regional values only.')
            for key, entity in entities.items():
                rows.append({**{f: entity.get(f) for f in ENTITY_FIELDS},
                             'v': _released(bundle['national'][key][family][metric])})
            scheme = None
        else:
            scheme = request.args.get('scheme', 'UN Region')
            if scheme not in SCHEMES:
                raise Invalid('Select a published regional grouping.')
            if fill is not None and (fill != 'subregion' or scheme != INTERMEDIATE):
                raise Invalid('fill=subregion applies to UN intermediate regions only.')
            if fill:
                for key, members, contains in intermediate_cover(entities, groups):
                    rows.append(group_row(key, members, **({'contains': contains} if contains else {})))
            else:
                for key, group in groups.items():
                    if group['scheme'] == scheme:
                        rows.append(group_row(key, members_of(scheme, group)))
        return jsonify(release=release, level=level, scheme=scheme, metric=metrics[(family, metric)],
                       statistics=[short for _, short in STAT_KEYS], rows=rows,
                       **({'fill': fill} if fill else {}))

    def search_index():
        with search_lock:
            if search_state['index'] is None:
                store = app.extensions.get('municipal_store')
                names = []
                try:
                    meta = store.metadata() if store else {'available': False}
                    if meta.get('available'):
                        for country in meta['countries']:
                            for row in store.names(country['id']):
                                names.append((row['name'] or '', row['id'], country['id'],
                                              (row.get('admin_names') or [None])[0]))
                except Exception:  # Search must not take the site down.
                    app.logger.exception('Municipal search index could not be built')
                search_state['index'] = names
            return search_state['index']

    @app.get('/api/search')
    def search():
        """Countries, released groups and municipalities whose names match."""
        only({'q'})
        text = request.args.get('q', '').strip()
        if not 2 <= len(text) <= 80:
            raise Invalid('Type between 2 and 80 characters.')
        needle = text.casefold()

        def rank(name, code=''):
            folded = name.casefold()
            if folded == needle or code.casefold() == needle:
                return 0
            if folded.startswith(needle):
                return 1
            if needle in folded:
                return 2
            return None

        results = []
        for entity in entities.values():
            r = rank(entity['name'], entity['id'])
            if r is not None:
                results.append((r, entity['name'], {'kind': 'country', 'id': entity['id'], 'name': entity['name']}))
        for key, group in groups.items():
            r = rank(group['name'])
            if r is not None:
                results.append((r + .5, group['name'], {'kind': 'group', 'id': key, 'name': group['name'],
                                                        'scheme': group['scheme']}))
        municipal = []
        for name, unit_id, country, area in search_index():
            r = rank(name, unit_id)
            if r is not None:
                municipal.append((r + 1, name, {'kind': 'municipality', 'id': unit_id, 'name': name,
                                                'country': country, 'country_name': entities[country]['name'],
                                                'area': area}))
                if len(municipal) > 400:
                    break
        results.sort(key=lambda item: (item[0], item[1]))
        municipal.sort(key=lambda item: (item[0], item[1]))
        top = [item[2] for item in results[:12]] + [item[2] for item in municipal[:20]]
        return jsonify(query=text, results=top)

    @app.get('/api/municipal/unit')
    def municipal_unit():
        """Every released output for one municipality (for the map's pinned popup)."""
        only({'id'})
        unit_id = request.args.get('id', '')
        store = app.extensions.get('municipal_store')
        if not unit_id or len(unit_id) > 160 or unit_id.split('.', 1)[0] not in entities:
            raise Invalid('Select a recognised municipality.')
        try:
            payload = store.profile(unit_id)
        except KeyError:
            raise Invalid('Select a recognised municipality.') from None
        except Exception:
            return jsonify(error={'code': 'municipal_unavailable', 'message': 'Municipal results are unavailable.'}), 503
        return jsonify(release=release, country=payload['country_id'], row=payload['row'])

    @app.get('/api/municipal/download')
    def municipal_download():
        """One country's released municipal results, every output, as CSV."""
        only({'country'})
        country = request.args.get('country', '')
        if country not in entities:
            raise Invalid('Select a recognised country or territory.')
        store = app.extensions.get('municipal_store')
        meta = store.metadata() if store else {'available': False}
        if not meta.get('available'):
            return jsonify(error={'code': 'municipal_unavailable', 'message': 'Municipal results are unavailable.'}), 503
        ids = [m['id'] for m in meta['metrics']]
        units = {m['id']: m.get('display_unit') or m.get('unit') or '' for m in meta['metrics']}
        names = {m['id']: m.get('name', m['id']) for m in meta['metrics']}
        version = release.get('version') or release.get('model_version')
        year = release.get('model_year', 2020)
        doi = (release.get('links') or {}).get('dataset', '')

        def generate():
            stream = io.StringIO(newline='')
            writer = csv.writer(stream, lineterminator='\r\n')
            stream.write('﻿')
            # The release's six statistics, in the release's order. The 25th
            # and 75th percentiles (the release's lower and upper quartiles)
            # come from data/municipal_quartiles and stay blank without it.
            writer.writerow(['release', 'model_year', 'source_doi', 'country_id', 'municipality_id',
                             'municipality_name', 'admin_1', 'population', 'model_status', 'metric_id',
                             'metric_name', *MUNICIPAL_CSV_STATISTICS, 'unit'])
            for metric in ids:
                payload = store.country(country, [metric], 'Mean')
                for row in payload['rows']:
                    v = row['values'][metric]
                    writer.writerow([version, year, doi, country, row['id'], row['name'],
                                     (row.get('admin_names') or [None])[0] or '', row.get('population'),
                                     row.get('status'), metric, names[metric],
                                     *['' if v.get(k) is None else v[k] for k in MUNICIPAL_CSV_STATISTICS.values()],
                                     units[metric]])
                yield stream.getvalue()
                stream.seek(0)
                stream.truncate(0)

        return Response(generate(), content_type='text/csv; charset=utf-8', headers={
            'Content-Disposition': f'attachment; filename="SPOT_{version}_{country}_municipal_results.csv"'})

    @app.after_request
    def compress(response):
        # Released JSON is repetitive; gzip it when the browser accepts it.
        if (request.path.startswith('/api/') and response.status_code == 200 and
                response.mimetype == 'application/json' and not response.direct_passthrough and
                'Content-Encoding' not in response.headers and
                request.accept_encodings['gzip'] > 0):
            body = response.get_data()
            if len(body) > 2048:
                response.set_data(gzip.compress(body, compresslevel=5, mtime=0))
                response.headers['Content-Encoding'] = 'gzip'
                response.vary.add('Accept-Encoding')
        return response
