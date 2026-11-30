"""Download registration for SPOT data files.

The first download on a browser asks for name, email, organisation, sector,
purpose and an optional release-email opt-in. Records go to SPOT-only tables
(``public.spot_download_registrations`` and ``public.spot_download_events``)
in the existing Supabase project, written from the server with the secret
key. Row level security is on with no policies, so browsers cannot read or
write them. Nothing here touches Supabase Auth or COP31 data.

The form is only required when ``SPOT_DOWNLOAD_FORM=1`` is set and the tables
exist. Otherwise downloads stay open, so the site never depends on Supabase.
"""
from __future__ import annotations

import csv
import html
import io
import json
import logging
import os
import re
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

from flask import Response, jsonify, request, session
from itsdangerous import BadSignature, URLSafeTimedSerializer

COOKIE = 'spot_download'
COOKIE_DAYS = 400
GATED = {'/api/download': 'download', '/api/snapshot': 'snapshot', '/api/municipal/download': 'municipal'}
SECTORS = {'', 'Research or academia', 'Government or public body', 'International organisation',
           'Non-profit or civil society', 'Business or consultancy', 'Media', 'Student', 'Other'}
LIMITS = {'name': 200, 'email': 254, 'organisation': 200, 'purpose': 1000}
REGISTRATIONS = 'spot_download_registrations'
EVENTS = 'spot_download_events'
WEB = Path(__file__).resolve().parent / 'web'
log = logging.getLogger(__name__)


class StoreError(Exception):
    pass


class SupabaseTables:
    """Minimal PostgREST client for the two SPOT tables (server side only)."""

    def __init__(self, url, secret_key, *, opener=urlopen, clock=time.monotonic):
        parsed = urlsplit(url or '')
        if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.path not in ('', '/'):
            raise ValueError('Use the Supabase HTTPS origin.')
        self.url, self.key, self.opener, self.clock = url.rstrip('/'), secret_key, opener, clock
        self._ready, self._checked = None, 0.0
        self.lock = threading.Lock()

    def call(self, method, path, body=None, *, prefer=None):
        headers = {'apikey': self.key, 'Accept': 'application/json'}
        if self.key.count('.') == 2:  # legacy JWT service key
            headers['Authorization'] = 'Bearer ' + self.key
        if prefer:
            headers['Prefer'] = prefer
        data = None if body is None else json.dumps(body, allow_nan=False).encode('utf-8')
        if data is not None:
            headers['Content-Type'] = 'application/json'
        try:
            with self.opener(Request(self.url + '/rest/v1/' + path, data=data, headers=headers, method=method), timeout=8) as response:
                raw = response.read(4 * 1024 * 1024 + 1)
        except HTTPError as exc:
            exc.close()
            raise StoreError(f'Supabase returned {exc.code}') from None
        except (URLError, TimeoutError, OSError) as exc:
            raise StoreError('Supabase is unreachable') from exc
        if len(raw) > 4 * 1024 * 1024:
            raise StoreError('Supabase response too large')
        return json.loads(raw) if raw else None

    def ready(self):
        """True when both tables answer. Checked at most every ten minutes."""
        with self.lock:
            if self._ready is not None and self.clock() - self._checked < 600:
                return self._ready
            try:
                self.call('GET', REGISTRATIONS + '?select=id&limit=1')
                self.call('GET', EVENTS + '?select=id&limit=1')
                self._ready = True
            except (StoreError, ValueError):
                self._ready = False
            self._checked = self.clock()
            return self._ready

    def register(self, record):
        rows = self.call('POST', REGISTRATIONS, record, prefer='return=representation')
        if not isinstance(rows, list) or not rows or not isinstance(rows[0].get('id'), str):
            raise StoreError('Supabase did not return the new registration')
        return rows[0]['id']

    def event(self, registration_id, kind, detail, release):
        self.call('POST', EVENTS, {'registration_id': registration_id, 'kind': kind, 'detail': detail,
                                    'release': release}, prefer='return=minimal')

    def unsubscribe(self, registration_id):
        rid = str(uuid.UUID(registration_id))
        self.call('PATCH', f'{REGISTRATIONS}?id=eq.{rid}', {'release_emails': False, 'unsubscribed_at': datetime.now(timezone.utc).isoformat()},
                  prefer='return=minimal')

    def registrations(self):
        return self.call('GET', REGISTRATIONS + '?select=id,created_at,name,email,organisation,sector,purpose,'
                         'release_emails,unsubscribed_at,release&order=created_at.desc&limit=5000') or []

    def event_counts(self):
        rows = self.call('GET', EVENTS + '?select=registration_id,kind&order=created_at.desc&limit=50000') or []
        counts = {}
        for row in rows:
            counts[row.get('registration_id')] = counts.get(row.get('registration_id'), 0) + 1
        return counts, len(rows)


def clean(value, field):
    if not isinstance(value, str):
        value = ''
    value = re.sub(r'\s+', ' ', value).strip()
    if field != 'sector' and not value:
        raise ValueError(f'Enter your {field}.')
    if len(value) > LIMITS.get(field, 200):
        raise ValueError(f'Your {field} is too long.')
    return value


def validate(payload):
    if not isinstance(payload, dict):
        raise ValueError('Submit the form again.')
    record = {field: clean(payload.get(field), field) for field in ('name', 'email', 'organisation', 'purpose')}
    record['email'] = record['email'].lower()
    if not re.fullmatch(r'[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+', record['email']):
        raise ValueError('Enter a valid email address.')
    sector = clean(payload.get('sector'), 'sector')
    if sector not in SECTORS:
        raise ValueError('Choose a sector from the list.')
    record['sector'] = sector or None
    record['release_emails'] = payload.get('release_emails') is True
    return record


def register_downloads(app, bundle, *, store=None):
    release = bundle['release'].get('version') or bundle['release'].get('model_version') or ''
    if store is None:
        url = os.environ.get('SPOT_SUPABASE_URL') or os.environ.get('SUPABASE_URL', '')
        key = os.environ.get('SPOT_SUPABASE_SECRET_KEY') or os.environ.get('SUPABASE_SECRET_KEY') or os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
        try:
            store = SupabaseTables(url.strip(), key.strip()) if url and key else None
        except ValueError:
            store = None
    app.extensions['spot_download_store'] = store
    attempts, attempts_lock = {}, threading.Lock()

    def tables():
        return app.extensions.get('spot_download_store')

    def switched_on():
        return app.config.get('SPOT_DOWNLOAD_FORM', os.environ.get('SPOT_DOWNLOAD_FORM') == '1')

    def required():
        return bool(switched_on() and tables() is not None and tables().ready())

    def signer(salt):
        return URLSafeTimedSerializer(app.secret_key, salt=salt)

    def registration():
        token = request.cookies.get(COOKIE)
        if not token:
            return None
        try:
            value = signer('spot-download').loads(token, max_age=COOKIE_DAYS * 86400)
        except BadSignature:
            return None
        return value if isinstance(value, dict) else None

    def same_origin():
        origin = request.headers.get('Origin')
        return origin is not None and origin.rstrip('/') == request.host_url.rstrip('/')

    def admit(key, limit=8):
        now = time.monotonic()
        with attempts_lock:
            for k in [k for k, v in attempts.items() if v[-1] < now - 3600]:
                del attempts[k]
            times = [t for t in attempts.get(key, []) if t > now - 3600]
            if len(times) >= limit:
                return False
            attempts[key] = times + [now]
            return True

    def record_event(registration_id, kind, detail):
        store = tables()
        if store is None:
            return

        def run():
            try:
                store.event(registration_id, kind, detail, release)
            except StoreError:
                log.warning('Download event was not recorded')
        threading.Thread(target=run, daemon=True).start()

    @app.before_request
    def gate_downloads():
        kind = GATED.get(request.path)
        if kind is None or not required():
            return None
        current = registration()
        if current is None:
            return jsonify(error={'code': 'registration_required',
                                  'message': 'Please fill in the short download form on the Data tab first.'}), 401
        detail = {k: request.args.get(k) for k in ('entities', 'entity', 'country', 'family', 'metric', 'statistic') if k in request.args}
        if current.get('r'):
            record_event(current['r'], kind, json.dumps(detail, separators=(',', ':'))[:1000])
        return None

    @app.get('/api/downloads/status')
    def download_status():
        return jsonify(required=required(), registered=registration() is not None)

    @app.post('/api/downloads/register')
    def download_register():
        if not same_origin():
            return jsonify(error={'code': 'invalid_request', 'message': 'Refresh the page and try again.'}), 403
        if request.content_length and request.content_length > 8192:
            return jsonify(error={'code': 'invalid_request', 'message': 'The form is too long.'}), 413
        if not admit(request.headers.get('X-Forwarded-For', request.remote_addr or '').split(',')[0].strip()):
            return jsonify(error={'code': 'rate_limited', 'message': 'Too many forms from this address. Try again later.'}), 429
        try:
            record = validate(request.get_json(silent=True))
        except ValueError as exc:
            return jsonify(error={'code': 'invalid_form', 'message': str(exc)}), 400
        registration_id, saved, store = None, False, tables()
        if store is not None:
            try:
                registration_id = store.register({**record, 'release': release})
                saved = True
            except StoreError:
                log.warning('Download registration was not saved')
        # If the store is unavailable the download still goes ahead, for one day.
        response = jsonify(registered=saved)
        response.set_cookie(COOKIE, signer('spot-download').dumps({'r': registration_id}),
                            max_age=COOKIE_DAYS * 86400 if saved else 86400, httponly=True, samesite='Lax',
                            secure=os.environ.get('SPOT_AUTH_LOCAL_PREVIEW') != '1')
        response.headers['Cache-Control'] = 'no-store'
        if saved:
            record_event(registration_id, 'registered', '{}')
        return response

    def unsubscribe_link(registration_id):
        origin = (os.environ.get('SPOT_PUBLIC_ORIGIN') or os.environ.get('RENDER_EXTERNAL_URL') or request.host_url).rstrip('/')
        return origin + '/downloads/unsubscribe?t=' + quote(signer('spot-unsubscribe').dumps({'u': registration_id}))

    def page(title, body, status=200):
        text = (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
                f'<title>{html.escape(title)} · SPOT Explorer</title><link rel="stylesheet" href="/static/styles.css"></head>'
                f'<body class="plain-page"><header class="app-header"><a href="/" class="app-brand"><img src="/static/assets/brand/spot-wordmark.png" alt="SPOT" width="90" height="20"><span>Explorer</span></a></header>'
                f'<main class="plain-main">{body}</main></body></html>')
        response = Response(text, status=status, content_type='text/html; charset=utf-8')
        response.headers['Cache-Control'] = 'no-store'
        response.headers['Referrer-Policy'] = 'no-referrer'
        return response

    @app.get('/downloads/unsubscribe')
    def download_unsubscribe():
        try:
            value = signer('spot-unsubscribe').loads(request.args.get('t', ''))
            tables().unsubscribe(value['u'])
        except (BadSignature, KeyError, TypeError, ValueError, AttributeError, StoreError):
            return page('Unsubscribe', '<h1>This link did not work</h1><p>Ask the SPOT team to remove you from release emails.</p>', 400)
        return page('Unsubscribed', '<h1>You are unsubscribed</h1><p>You will not receive further SPOT release emails.</p><p><a href="/">Return to SPOT Explorer</a></p>')

    @app.get('/privacy')
    def privacy():
        contact = os.environ.get('SPOT_PRIVACY_CONTACT', '').strip()
        text = (WEB / 'privacy.html').read_text(encoding='utf-8')
        text = text.replace('{{contact}}', html.escape(contact) if contact else 'the SPOT team, through the contact details on the <a href="https://doi.org/10.5281/zenodo.22231994">Zenodo record</a>')
        return Response(text, content_type='text/html; charset=utf-8')

    def owner_or_none():
        accounts = app.extensions.get('spot_accounts')
        if accounts is None or not getattr(accounts, 'enabled', False):
            return None
        try:
            record = accounts.validate(session.get('spot_handle'))
        except Exception:  # Any session failure means "not signed in".
            return None
        return record if record.email == accounts.admin_email else None

    @app.get('/admin/downloads')
    def download_admin():
        if owner_or_none() is None:
            return page('Sign in', '<h1>Owner sign-in needed</h1><p><a href="/account">Sign in</a> with the SPOT owner account, then reload this page.</p>', 403)
        store = tables()
        if store is None or not store.ready():
            return page('Downloads', '<h1>Downloads</h1><p>The download tables are not set up, so no registrations are recorded yet.</p>')
        try:
            rows = store.registrations()
            counts, total = store.event_counts()
        except StoreError:
            return page('Downloads', '<h1>Downloads</h1><p>Supabase could not be reached. Try again shortly.</p>', 503)
        body = [f'<h1>Download registrations</h1><p>{len(rows)} registrations, {total} recorded events. Form required: {"yes" if required() else "no"}. '
                '<a href="/admin/downloads.csv">Download as CSV</a></p><div class="table-scroll"><table><thead><tr>'
                '<th>Date</th><th>Name</th><th>Email</th><th>Organisation</th><th>Sector</th><th>Purpose</th><th>Release emails</th><th class="number">Events</th></tr></thead><tbody>']
        for row in rows:
            emails = 'yes' if row.get('release_emails') and not row.get('unsubscribed_at') else 'no'
            body.append('<tr>' + ''.join(f'<td>{html.escape(str(v or ""))}</td>' for v in (
                str(row.get('created_at', ''))[:10], row.get('name'), row.get('email'), row.get('organisation'),
                row.get('sector'), row.get('purpose'), emails)) + f'<td class="number">{counts.get(row.get("id"), 0)}</td></tr>')
        body.append('</tbody></table></div>')
        return page('Downloads', ''.join(body))

    @app.get('/admin/downloads.csv')
    def download_admin_csv():
        store = tables()
        if owner_or_none() is None or store is None:
            return jsonify(error={'code': 'forbidden', 'message': 'Owner sign-in needed.'}), 403
        try:
            rows = store.registrations()
            counts, _ = store.event_counts()
        except StoreError:
            return jsonify(error={'code': 'unavailable', 'message': 'Supabase could not be reached.'}), 503
        stream = io.StringIO(newline='')
        writer = csv.writer(stream, lineterminator='\r\n')
        writer.writerow(['created_at', 'name', 'email', 'organisation', 'sector', 'purpose', 'release_emails',
                         'unsubscribed_at', 'release', 'events', 'unsubscribe_link'])
        for row in rows:
            wants = bool(row.get('release_emails')) and not row.get('unsubscribed_at')
            writer.writerow([row.get('created_at'), row.get('name'), row.get('email'), row.get('organisation'),
                             row.get('sector') or '', row.get('purpose'), 'yes' if wants else 'no', row.get('unsubscribed_at') or '',
                             row.get('release'), counts.get(row.get('id'), 0), unsubscribe_link(row['id']) if wants else ''])
        response = Response('﻿' + stream.getvalue(), content_type='text/csv; charset=utf-8')
        response.headers['Content-Disposition'] = 'attachment; filename="SPOT_download_registrations.csv"'
        response.headers['Cache-Control'] = 'no-store, private'
        return response

    @app.after_request
    def private_download_pages(response):
        if request.path in GATED:
            response.headers['Cache-Control'] = 'private, max-age=300'
            response.vary.add('Cookie')
        if request.path.startswith('/admin/') or request.path.startswith('/api/downloads/'):
            response.headers['Cache-Control'] = 'no-store, private'
            response.headers['X-Frame-Options'] = 'DENY'
        return response
