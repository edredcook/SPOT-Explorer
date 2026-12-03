# SPOT Explorer

A public, read-only explorer for the released SPOT MFA V1.4.1-G-0426 baseline results for model year 2020. Five tabs hold the analysis: Maps, Country profile, Compare, Relationships and Data. All views use the saved release; this stage does not run the model or accept uploaded data. Invitation-only accounts are separate from public chart access, and an optional download form (off by default) can ask for contact details before file downloads.

## Run locally

Use Python 3.12. From this project folder on Windows:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
.\.venv\Scripts\python.exe -m flask --app app run --host 127.0.0.1 --port 5000
```

Open <http://127.0.0.1:5000>. On macOS/Linux, replace `.\.venv\Scripts\python.exe` with `.venv/bin/python`. Gunicorn is installed on Linux/macOS for deployment; Windows uses Flask's local development server. Local development mode is not the public hosting configuration.

## Deploy to Render

1. Put **this folder's contents** in a GitHub repository, with `app.py`, `requirements.txt` and `render.yaml` at the repository root. Do not upload the parent research folder, original large workbooks, private handovers or `.venv`.
2. In Render, create a **Blueprint** and connect that repository. Select `render.yaml`. Review the generated `spot-explorer` web service and create it.
3. The blueprint installs the pinned dependencies, prepares the private municipal map asset, starts `gunicorn app:app` with **one worker and four threads**, and uses `/healthz` for readiness. The first build selectively downloads the municipal GIS member from Zenodo and can take several minutes. It requests a free web-service plan and no database or persistent disk. An existing manually configured Render service must use the same build command and one worker: account tokens live in a bounded server-side memory vault, which is not shared across workers.
4. Enable GitHub Actions for the repository. The supplied workflow checks the public API, data/export contracts and a Linux Gunicorn smoke test. Automatic deployments use Render's `checksPass` trigger. Ensure the deployment branch has the verification workflow enabled.
5. After the initial deploy, open the Render service URL and verify a country profile, a comparison, a CSV download and the provenance panel. Check `/healthz` and `/api/provenance` directly.

If this app is kept inside a larger repository instead, configure the Render service root directory and workflow working directory accordingly. The supplied files assume a dedicated repository root. Domain setup and service creation happen in the hosting account; these files do not create a remote service by themselves.

## Invitation-only accounts

The `/account` interface provides sign-in, invitation activation, password recovery and owner-only invitation management. Public charts, data tables and exports remain open. This account layer does not yet store projects or run the model.

Configure these **server-side Render environment variables**, using the existing Supabase authentication project:

- `SPOT_SUPABASE_URL`: the project's HTTPS origin.
- `SPOT_SUPABASE_PUBLISHABLE_KEY`: the publishable key (legacy anon key is also supported).
- `SPOT_SUPABASE_SECRET_KEY`: the server-only secret key (legacy service-role key is also supported).
- `SPOT_ADMIN_EMAIL`: the confirmed provider identity that will manage invitations.
- `SPOT_PUBLIC_ORIGIN`: the SPOT service's HTTPS origin, used for private links; Render's external URL is the fallback.
- `SPOT_SESSION_SECRET`: an optional long random cookie-signing secret. If omitted, a fresh strong secret is generated on process startup. Restarting the service signs users out in either case because the token vault is in memory.

The configured owner signs in with their existing provider password. Successful verified sign-in establishes the independent SPOT owner record. The owner can create a private invitation link and share it directly; the application does not send invitation email. Existing confirmed identities activate SPOT with their existing password and a SPOT-only one-time nonce. New identities confirm their provider invitation and choose a password. SPOT approval lives only in `app_metadata.spot_explorer`; COP31 permissions are neither copied nor granted. Revoking SPOT access leaves other applications unchanged.

For password recovery, add the exact production URL `https://spot-explorer.onrender.com/account/reset` to Supabase's allowed redirect URLs. Preserve the shared Site URL and existing COP31 redirect entries. The standard recovery email template must retain `{{ .ConfirmationURL }}` so it honours the request-specific return address. The sign-in page's **Forgot password?** form requests a reset email for an eligible confirmed SPOT user or the configured owner. Open the email link in the same browser within 15 minutes. The server keeps the PKCE verifier and expected identity in memory, exchanges the one-time callback code, and presents a separate password form. A reset session cannot manage invitations or access an ordinary signed-in session before the password is saved. Restarting the service expires pending resets; request another email if needed.

A password reset changes the shared Supabase identity password, so it also changes the password used by any COP31 account with that identity. SPOT recovery preserves other applications' permission metadata. It does not approve COP31 access. Provider email delivery must be configured: the default Supabase mail service restricts recipients to project-team addresses and has a low sending limit. Wider client recovery needs a configured mail service. See [Supabase password recovery (year not stated; accessed 2026)](https://supabase.com/docs/guides/auth/passwords), [PKCE flow (year not stated; accessed 2026)](https://supabase.com/docs/guides/auth/sessions/pkce-flow), and [email delivery (year not stated; accessed 2026)](https://supabase.com/docs/guides/auth/auth-smtp).

Keep public signup and anonymous sign-in disabled on the shared provider. Never paste keys into source, chat, logs or downloaded handovers. `.env.example` contains placeholders only; the app reads environment variables rather than loading that file automatically. Run **one web worker** while sessions use the memory vault; a shared session store is needed before scaling to multiple workers/instances. Account responses are private and not cached; provider access/refresh tokens remain server-side. Unconfigured accounts fail closed while public results continue working. See [Supabase account configuration (year not stated; accessed 2026)](https://supabase.com/docs/guides/auth/general-configuration) and [server-owned user metadata (year not stated; accessed 2026)](https://supabase.com/docs/guides/auth/users).

## Download form (optional)

Charts, tables and the map are always open. When the form is switched on, the first file download in a browser (`/api/download`, `/api/snapshot`, `/api/municipal/download`) asks for a name, email address, organisation and how the data will be used, with an optional sector and an opt-in for release emails. There is no password. A signed, HttpOnly cookie then lets that browser download freely for 400 days, and each download is logged against the registration.

The form only appears when all of these hold:

- `SPOT_DOWNLOAD_FORM=1` is set on the service.
- `SPOT_SUPABASE_URL` and `SPOT_SUPABASE_SECRET_KEY` are set (the same server-side values the account layer uses).
- The tables `public.spot_download_registrations` and `public.spot_download_events` exist. Create them with `supabase/migrations/20261130160000_spot_download_registrations.sql`. RLS is on and only the service role can read or write them; they are separate from every COP31 table and do not touch Supabase Auth.

If Supabase is unavailable, the form is skipped or the download goes ahead anyway with a one-day cookie, so an outage never blocks the data. Registration posts must come from the site's own origin and are rate-limited per address. Release emails carry a signed unsubscribe link (`/downloads/unsubscribe`). The owner can see registrations and download counts at `/admin/downloads` and export them at `/admin/downloads.csv`.

Set a fixed `SPOT_SESSION_SECRET` before switching the form on: the download cookie and unsubscribe links are signed with it, so a generated per-process secret would ask people to fill in the form again after every restart and break older unsubscribe links.

`/privacy` explains what is collected and why. Set `SPOT_PRIVACY_CONTACT` to the contact address the notice should name; the retention period in `web/privacy.html` should be confirmed before the form is switched on.

## Public API

All routes are read-only. Invalid selectors, unknown query arguments and repeated query arguments return HTTP 400 with `{"error":{"code":"invalid_query","message":"..."}}`.

| Route | Purpose |
| --- | --- |
| `/healthz` | Readiness status |
| `/api/meta` | Release, entities, metric definitions, units and statistics |
| `/api/values?level=national&family=outputs&metric=plas_em` | Every released statistic (mean, 5th, quartiles, median, 95th) for one metric, for all countries or, with `level=regional&scheme=UN%20Region`, for the released group values with their member IDs. `scheme=World%20Bank%20region` gives the calculated World Bank regions (mean only, `calculated: true`) |
| `/api/search?q=lagos` | Countries, regions and municipalities by name (2 to 80 characters), exact matches first |
| `/api/municipal/unit?id=NGA.25_1` | One municipality's released values for every output |
| `/api/municipal/download?country=NGA` | CSV of every municipality and output for one country: mean, 5th, 25th, median, 75th and 95th percentile columns |
| `/api/profile?entity=IND` | One entity's country profile |
| `/api/map?basis=total&statistic=Mean` | All national plastic-emissions values and their released 5th/median/95th summaries |
| `/api/atlas?statistic=Mean` | All national entity metadata and all 68 released output metrics, with mean, median and 5th/95th summaries |
| `/api/compare?entities=IND,GBR&metric=plas_em&family=outputs&statistic=Mean` | Selected values and their released 5th/median/95th summaries |
| `/api/download` | CSV for the same selectors as comparison |
| `/api/snapshot?entity=IND` | Downloadable JSON country snapshot |
| `/api/provenance` | Source and derived-file provenance manifest |
| `/api/spatial/groups?scheme=UN%20Region&statistic=Mean` | Native regional summaries and explicit member-country IDs; schemes also include UN Subregion, UN Intermediate region, OECD region, Income category, World and the calculated World Bank region |
| `/api/municipal/meta` | Municipal source hashes, all country/area counts and map coverage |
| `/api/municipal/values?country=BRA&metric=plas_em&statistic=Mean` | One country's municipal values for one metric; optional `area` selects a native first-level area |
| `/api/municipal/tileset?country=BRA` | Current tile version, tile path and the country's ordered native IDs (tile pixel values index this list); always revalidated |
| `/api/municipal/tiles/<version>/<country>/units/<z>/<x>/<y>.png` | 512 px Web Mercator XYZ tile: 16-bit greyscale pixel = 1-based position in the tileset's ID list (0 = none); 204 when empty; immutable |
| `/api/municipal/tiles/<version>/<country>/borders/<z>/<x>/<y>.png` | Matching 8-bit greyscale coverage of antialiased unit borders; 204 when empty; immutable |
| `/api/municipal/tiles/<version>/<country>/outline/<position>/<z>/<x>/<y>.png` | Transparent antialiased outline of one unit (tileset position); 204 when it does not reach the tile; immutable |
| `/api/municipal/anchors?country=BRA` | One label point per native unit, `{native_id: [lon, lat]}` rounded to 0.001°, for circles and pies; metric independent; ETag, always revalidated |
| `/api/municipal/map.png` | Bounded PNG viewport from private geometry; country/metric/statistic/area plus width/height/scale/tx/ty (no longer used by the map, kept for compatibility) |
| `/api/municipal/selection.png` | Transparent highlight of one exact native municipality; country/municipality/optional area plus the same bounded viewport; no public vectors (no longer used by the map) |
| `/api/municipal/inspect?country=BRA&metric=plas_em&lon=-46.6&lat=-23.5` | Source record at a point in the selected country/area; no nearest-name placement |

Profile and snapshot default to `IND`. Comparison and CSV default to entities `IND,CHN,USA`, metric `plas_em`, family `outputs`, statistic `Mean`. CSV includes release, model year, entity identity, family, metric, statistic, value, unit and `value_basis` (`released`, or for World Bank regions how the mean was calculated). JSON represents unavailable values as `null`; CSV uses an empty value field. Known zero values remain `0`.

Map selectors are `basis=total|per_capita` and `statistic=Mean|Median`; defaults are `total` and `Mean`. Total emissions use the released `plas_em` output in tonnes/year. Per-person emissions use the separate released `plas_em_per_cap` output in kg/person/year, including its own uncertainty summaries. The legacy `/api/map` route returns national entities only. The map workspace also reads the spatial group and municipal routes below; regional and world profiles remain available through the country search. The map changes the linked country profile when a user selects a shape or a country in its values table.

The atlas API accepts only `statistic=Mean|Median`, defaulting to Mean. Each row retains the released entity metadata and a `values` object keyed by output ID. Each metric contains `value`, `mean`, `median`, `low` and `high`; none is recalculated from another metric. This supplies the map concepts and country relationship charts without transferring the full research workbook to the browser.

## Map levels

The Level selector changes the statistical unit explicitly. Camera zoom does not silently switch a country value into a municipal value. National views can be filtered by native UN region, income category and country. Regional maps use the separately released summaries: one group colours its member countries and appears once in the table or symbols. Filtering cannot manufacture region-by-income intersections with valid native uncertainty.

Municipal views load one country at a time, with native first-level area selectors, name/ID search, point inspection, a paginated table and a scoped numeric CSV. Total/per-person and Mean/Median select separate native values. This version shades municipal areas; the four existing national/regional concepts remain available at those levels. All 50,702 native units across 246 entities are included in the prepared data (SPOT release 2026, modelled year 2020). The 126 units with no modelled population keep null results. Other undefined ratios also remain null. Small source numerical residuals are preserved, including negative values down to about -2.22e-14.

Selecting a municipality on the map, in Find municipality or in the data table adds an orange outline with a white halo and a light tint. The tint appears at once from tiles already on screen; the outline arrives as small transparent outline tiles, so selecting a place does not repaint the country or fetch its numerical values again. It follows pan/zoom and survives metric/statistic changes; changing country or area clears it. The source vectors stay private.

### Municipal map tiles

The municipal map is drawn from tiles on the standard Web Mercator XYZ grid, as web maps are. Each tile is 512 device pixels for 256 CSS pixels, so borders stay sharp on high-density screens. While the view moves, tiles already loaded stay on screen (scaled) and sharpen as the new level arrives; zoom levels are requested only once a wheel or pinch settles. Plain mouse-wheel zoom is enabled on the national and municipal maps.

No tile depends on a metric or statistic. A *units* tile records which native unit owns each pixel, as a position in the country's ordered ID list from `/api/municipal/tileset`; the browser decodes these numbers itself (not through canvas read-back, which privacy tools may perturb) and colours them from the released values it already holds. Switching metric, statistic, area or selection therefore needs no new image. *Borders* tiles carry antialiased unit borders (fainter for units only a few pixels across, so dense areas keep their colour at overview zooms). Because the browser knows which unit is under each pixel, hover and click-through can be added without new server requests; clicking still asks the server, which identifies the unit from the finest prepared shapes.

Tiles are rendered on first request from the same prepared display levels as the PNG renderer (or its verified fallback) and kept in a bounded server cache (48 MB of tile bytes and four decoded levels). Their URLs carry a version derived from the geometry database, preparation and renderer code, so browsers and any CDN may keep them for a year; a deploy changes the version, and the tileset response is always revalidated. Measured on a desktop PC: 7–50 ms per tile, 2–55 KB each; a full Brazil view is about 25 tiles.

The browser never loads the 749 MB municipal workbook or global municipal vectors. Requests return only the selected metric. A private build-time index reads that metric without decoding the country's other 67 outputs; the verified compressed country partitions remain the fallback when the optional index is absent. The server retains one country's metadata, one metric and one country's simplified geometry. Image dimensions and compressed-response caching are bounded. Country/area colour limits change with the selected scope and appear in the legend. Performance measurements belong to the release receipt, not a blanket speed guarantee.

Municipal polygons retain the native model IDs and mixed administrative levels. “Municipal” therefore does not imply the same legal administrative unit in every country. Geometry simplification is for display and hit testing only; it does not change any modelled numbers. National and regional boundaries remain Natural Earth display outlines.

### Lakes and rivers

Every map draws Natural Earth's public-domain lakes and rivers over the colours (Layers > Lakes and rivers, on by default), and the hovered or chosen outline is drawn again over them. `tools/prepare_water.py` builds them from pinned Natural Earth 5.1.1 files: `web/assets/map_water.json` (1:50m, about 160 KB, loaded with the map and by the home page) and `web/assets/water/<column>_<row>.json` (1:10m in 30-degree squares, loaded only for the squares in view once the map is zoomed past a whole country). Each lake and river keeps Natural Earth's suggested zoom, so the largest show on the world view and smaller ones join as you zoom in. Lake centre lines are left out, since the lake is drawn.

The raster painter uses a separate overview tolerance of approximately 0.35 pixels at the viewport centre, quantized from 0.001° to 0.064°. Zooming in restores the finest prepared display shapes. Point identification always uses those finest prepared shapes, independently of the overview paint rings. Each reporting unit remains present; invalid simplified shapes fall back to the finest valid shape. The active policy is recorded under `/api/municipal/meta.geometry.simplification.adaptive_paint`.

The geometry build also prepares all seven projected display levels privately under `.runtime/municipal/paint`. This moves simplification and projection out of the first map request and works for every metric and native area without duplicating area files. Typed arrays contain no Python pickle objects. Each requested country/level is checked against its file hash, bounded array headers, dtypes, offsets and exact ordered native ID/area assignments. Cache identity includes the finest database hash, preparation identity, projection source code/constants and NumPy/Shapely/GEOS versions. Runtime keeps one decoded country/area/level and one viewport label raster; it does not load the global cache into memory. The finest shapes still determine point lookup, and selection overlays use the same display shapes.

Projected files use content-addressed names and atomic writes; the ready manifest is published only after the global build completes. Interrupted builds resume from verified files recorded in a private progress index. Both fresh geometry builds and prepared-geometry cache hits run this step. The host's private build cache can retain it between deployments. Missing, incompatible or corrupt projected assets fall back explicitly to the verified finest-source projection path, with bounded warnings for invalid assets; they never substitute another ID or area. No prepared vectors or arrays are exposed through public endpoints or committed to Git.

The matching municipal GIS member comes from the [SPOT release (2026)](https://doi.org/10.5281/zenodo.22231994). Its GADM-derived boundaries carry [GADM restrictions (year not stated; checked 16 October 2026)](https://gadm.org/license.html): academic/noncommercial use is allowed, while redistribution requires permission. The service renders PNG images and does not publish municipal vectors in GitHub, static assets or downloads. Map tiles are also images: like the rendered maps, they show which unit covers each pixel at the displayed resolution, but they carry no coordinates or vector geometry. For circles and pies the map also receives one label point per unit (the centroid of its largest part, or a point inside that part when the centroid falls outside it), rounded to 0.001° (about 100 m); a single point cannot reconstruct a boundary. Applying the noncommercial-use permission to this research website is an interpretation, not explicit written permission for this particular website; obtain clarification before commercial reuse or adding vector exports. The original notices remain applicable.

`python scripts/prepare_municipal_geometry.py --download` prepares both private runtime assets without changing the existing deployment command. It first builds the per-metric values index at `.runtime/municipal_values/results.sqlite` from the verified numeric country partitions, then builds the ignored `.runtime/municipal` geometry asset from the matching release member, with length, CRC, source-hash and exact native-ID checks. The values index binds to the source manifest's hash and checks each requested blob; a stale or corrupt index fails closed. `python scripts/prepare_municipal_values.py` prepares only the values index. A local geometry copy can be used with `--source-gpkg PATH`. The original source is never modified. Display simplification and any validity repairs are recorded in the private manifest; its source hash and display qualifications are also reported by `/api/municipal/meta`. No vector export route exists. Numerical tables still work if the optional map asset is unavailable.

`python tools/prepare_municipal.py --source-root PATH` rebuilds the compressed numeric country partitions from the released municipal Outputs worksheet and input registry. It needs `lxml` in the preparation environment, which the running website does not use. Source-file hashes, metric-specific worksheet locators, units, all country/area counts and each compressed partition's hash are retained in `data/municipal/manifest.json`.

`python tools/prepare_municipal_quartiles.py --download WORKDIR` (or `--source WORKBOOK`) adds the released 25th and 75th percentiles in `data/municipal_quartiles`: one ZIP per country with one JSON member per metric, so a request reads one metric only. It checks the workbook's length and SHA-256 against `data/municipal/manifest.json` and refuses to write unless every mean, median, 5th and 95th value equals the partitions exactly. `--download` fetches only the workbook member from the Zenodo archive by byte range. The quartile manifest binds to the partition manifest's hash; the map's municipal values then carry `q1` and `q3`, the pinned popup shows all five percentiles, and the municipal CSV has `25th_percentile` and `75th_percentile` columns.

## Analysis views

The layout follows Josh's review of the October site (amendment proposal, 30 November 2026).

- **Home:** the bare URL (and the SPOT logo) opens a 3D view of each country's released mean plastic emissions as a column, open burned below and debris above (0.4 m per tonne a year; countries under 5,000 t a year have no column). A short camera tour visits the five largest emitters and the largest in the Americas, giving each one's mean and 5th to 95th range. It stops when the map is dragged or paused, and does not run when the browser asks for reduced motion. The headline figures are the released world means and ranges, and the counter only spreads the world annual mean evenly over the year. The view uses [deck.gl](https://deck.gl) 9.2.11 (MIT), served from `web/vendor/` and loaded only when Home is shown; browsers without WebGL 2 keep the figures and are pointed to the Maps tab.
- **Maps:** one Web Mercator projection at every level (regional, national, municipal). The world view runs from just above Alaska (72°N) to just below Cape Horn (57°S) and sits at the top of the frame, so the populated world fills it; panning and zooming still reach the Arctic, and Antarctica (no SPOT values) is not drawn. At the regional and national levels the map frame takes the height of that band at the frame's width (`worldHeight()` in `web/map.js`), so no empty sea is left below South America, and the key is a bar under the map rather than a box on it; the municipal level keeps the full-height frame. The side panel holds only *where* (level, grouping, place) and *what* (one entry per output, with a separate Unit menu for total, per person, share or percentage). Search, layers and zoom sit on the map as an icon stack. Layers chooses country shading, proportional circles, debris/burned pies or the collection-and-emissions bivariate view, at every level including municipalities. Municipal circles and pies are drawn on a canvas at each unit's label point over neutral tiles, start at 70% of the national size with the whole country in view and grow with the square root of the zoom (up to 2.5x); the bivariate view colours each unit's tile by the thirds of its country's municipalities. Hovering shows a popup with the mean and the 5th to 95th range; clicking pins it with small charts and a link to the profile. **Compare places** (the labelled button by the map's title, `web/mapcompare.js`) picks 2 to 6 places of the level shown, by tap, click, Shift-click or Search: countries, the groups of the chosen grouping (regions or income groups) or municipalities. Chosen places lift out of the map with a number, and a tray under the map lists them (it never covers the map). Compare flies them into a grid of cards, each with six released means from the Country profile (plastic emissions with its 5th to 95th range, emissions and MSW generated per person, collection coverage, managed in controlled facilities, and the open burned share), with bars scaled across the places shown and percentages against 100%. The grid has its own Save bar (PNG, SVG, and a CSV of the means and ranges at full precision); its link (`?compare=` with the place ids) opens the same grid, and *Open in the Compare tab* hands countries and groups to the Compare tab. A *New* label shows on the button until someone uses it or 31 March 2027, with one short pulse on a browser's first visit to the Maps tab.
- **Country profile:** countries and released regional groups. Key figures with ranks (waste and plastic waste generated per person, collection coverage, controlled disposal, SDG 11.6.1, plastic emissions, largest source, highest-emitting municipality by total and per person). Three views:
  - *Waste flows:* a Sankey of mean MSW flows, resolved at the main stages, in the SHAPE/COP31 style. Means add exactly at every split.
  - *Material flows:* a simplified MFA where line width follows each flow's mean and every label gives the mean and the 5th to 95th range. The plastic view draws flows that are not released as dashed grey lines rather than inventing values.
  - *Sources:* the five emission sources as released-as-debris and open burned bars, following Fig. 4 of the 2024 Nature paper, in mass or per person. Per-person source values are calculated (source mean × 1,000 ÷ population) and labelled as such; they are means only.
- **Compare:** chosen places (up to 12 countries or groups) or a ranking of all countries with top-N, order, region (UN or World Bank) and income filters. Each row shows the mean, median, quartiles and 5th to 95th range. Exact ties use competition ranks (1, 1, 3). Ranks order central estimates, not statistical certainty.
- **Relationships:** a smaller scatterplot with four presets (generation against emissions by default), per-axis output and unit menus, and further options (log axes, colour, size, filters, find) folded away.
- **Data:** links to the full Zenodo release, the code on GitHub and the Nature paper, plus the site's own extracts (one country's values, one country's municipalities, a country snapshot). The Cite box uses Zenodo's suggested citation, with BibTeX, CSL, DataCite and CFF exports.

Values are rounded for display only: masses to the nearest tonne, rates and percentages to two decimal places. Exact zeros show as 0, tiny non-zero values as ≈ 0, and missing values as Unavailable. Downloads keep full precision.

### World Bank regions

The release has no World Bank regions, so `world_bank.py` adds the seven as calculated groups (`scheme: "World Bank region"`, `calculated: true`) when the app starts, and gives each entity a `wb_region`. Membership is `data/world_bank_regions.json`: the World Bank's current country list (retrieved 1 December 2026), which puts Afghanistan and Pakistan in Middle East, North Africa, Afghanistan & Pakistan. In 2020, the modelled year, they were in South Asia. The 31 territories the World Bank does not list on their own join the region of their geography; the file records each one.

Only the mean is calculated. Masses and people are summed from the country means, and per-person rates divide the summed mass by the summed population; both match exactly how the release's own regional means relate to their countries (checked for all 54 released groups). Percentages divide one summed mean by another (the `SHARES` table); the release's regional percentages average each draw's share instead, and on released groups of more than 100 million people the two differ by at most about one percentage point (largest gap 1.01 points). Medians, quartiles, percentiles and model coefficients stay blank. World Bank regions appear in the map's Grouping menu, the profile's Region picker and country links, Compare (chosen places and the ranking's region filter), Relationships (colour, filter and table) and the Data tab, always labelled as calculated.

These views describe cross-sectional model results for 2020. They do not provide a trend or independent evidence of causation. Associations can reflect shared model inputs and model structure. Waste-generation rates retain their native kg/person/day units; emission rates retain kg/person/year. No time sequence or annualisation is invented for display. UN region, OECD region and income labels remain the classifications supplied with this release; the classification year of its output income labels is not stated.

The map selection follows [Datawrapper's map guidance (2018)](https://www.datawrapper.de/blog/choroplethmaps): rate-based shading, symbols for absolute quantities, and scatterplots to inspect relationships. The concepts are implemented locally using the existing source bundle and map geometry.

The 5th and 95th values describe the released Monte Carlo summaries. The mean can fall outside that interval in a skewed distribution; it is not an error bound around the selected statistic. Summaries must not be added to invent new regional uncertainty intervals. Use the released regional/global results where available.

## Data and attribution

The original released estimates are from Cottom, Cook and Velis (2026), *SPOT model - MFA Version 1.4.1-G-0426* ([dataset DOI](https://doi.org/10.5281/zenodo.22231994)). The methodology is described by Cottom, Cook and Velis (2024), *A local-to-global emissions inventory of macroplastic pollution* ([Nature paper](https://doi.org/10.1038/s41586-024-07758-6)). Retain the source citation, model year, units and version when reusing downloads. See `LICENSE` for the supplied CC BY 4.0 attribution notice and third-party-source qualifications.

The explorer reads its packaged data relative to `app.py`, rather than relying on the launch directory. Its provenance manifest records the release source and hashes. It must not contain workstation paths, credentials or private review material. Preserve the current release files when adding a new release; update the manifest and run the checks before switching the website to new data.

`tools/prepare_data.py --source-root PATH --output data` rebuilds the derived bundle from a complete local release folder. It requires `openpyxl` in the **preparation environment**; the website runtime does not need it. Treat this as an explicit release-maintenance action because it replaces the packaged bundle. The source workbook comparison in `tests/test_data.py` runs when `openpyxl` and the sibling `MFA_V1.4.1-G-0426` source folder are available; it is skipped in a standalone deployment. The remaining checks verify the packaged release identity, hashes, numeric identities, quantiles and API/export behavior without the original research archive.

### Map boundaries

The map uses [Natural Earth Admin 0 map units, version 5.1.1](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-details/) (year not stated; retrieved 15 October 2026), with 50m-scale boundaries and selected 10m-scale supplements for small territories. Natural Earth permits redistribution and modification under its [public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/) (year not stated). The display layer matches all 246 SPOT reporting entities; a national estimate may colour several shapes and must not be added once per shape. The source's de facto boundaries are a display aid, not a reconstruction of the model's municipal geometry.

`web/assets/map_manifest.json` records source archive URLs and hashes, the prepared geometry hashes, the unchanged statistical bundle hash and mapping qualifications. `map_crosswalk.json` retains every source feature's match or neutral-background status and explicit overrides for SPOT's native keys. `python tools/prepare_map.py` reproduces these assets with the Python standard library and pinned source hashes; raw source archives stay under ignored `qa-artifacts/map-source/`. The hashed JSON/GeoJSON files are marked `-text` in `.gitattributes` to preserve their exact bytes on Windows and Linux. The winding convention is retained for D3's spherical rendering and documented in the manifest.

The Home view's lighter outline (`web/assets/home_world.json`) is made from the same display boundaries by `python tools/prepare_home_map.py` (Shapely simplification at 0.12°, parts under 0.06 square degrees dropped). It also records the point inside each entity's largest shape where its column stands. It holds no statistical values.

## Maintenance boundary

The site serves saved baseline data. It has no project accounts, upload service, model execution worker or shared-data submissions. Those capabilities require a separately versioned service. Review numerical model changes separately from this explorer so that the displayed release remains traceable.

## Interface style

The 15 October 2026 map revision follows the supplied SHAPE Foundation brand guidelines (November 2025, typography and colour pages 17–19) and the reviewed COP31-MFA chart controls. Poppins is served locally, with Arial and sans serif fallbacks. Since the 30 November 2026 revision the interface uses the SPOT logo palette (orange #F8941C, yellow #F3CE2F, green #5D9844, blues #58A9DC and #698DBF, magenta #B84C97, lilac #C9B1D5), with darker inks of the same hues for text so contrast stays above WCAG AA. The map ramp runs from light yellow (#FBE6A2, so low values read as data rather than as blank land) through orange and magenta to aubergine. The "Crisp" look (30 November 2026) sets a cool grey page (#E9EEF3) with deep navy ink (#16273A), 14px body text, bold headings and figures, and a 6px brand bar under the header. The Country profile sits on white: a tinted header band, and key-number cards coloured by waste stage with the flow diagram's own legend colours (slate generation, blue collection, green managed, magenta emissions; set by the `kpi-<stage>` classes in `profile.js`). Font and D3 licence notices are packaged beside the local assets under `web/vendor/`.

The zoom buttons and mouse wheel change the map view only. The source release contains one modelled year, 2020, so the interface does not interpolate a time series. Country searches and the numerical map table provide alternatives to pointer interaction and access to reporting entities without a displayed boundary. Numerical estimates, units and missing values are independent of the colour scale and zoom level.

On 16 October 2026, Ed requested a content-first analysis workspace: no straplines, promotional headlines or decorative footnotes; one analysis at a time in tabs, following the COP31-MFA arrangement. Plain chart titles, metric labels, years and units remain visible. Methods, sources and detailed qualifications stay in dedicated dialogs or data views. The Sankey and simplified material flow diagram now sit in the Country profile.

Implementation references checked 15 October 2026: [Flask 3.1.3](https://pypi.org/project/Flask/3.1.3/), [Gunicorn 26.2.0](https://pypi.org/project/gunicorn/26.2.0/), [Render Blueprint specification](https://render.com/docs/blueprint-spec), [GitHub checkout](https://github.com/actions/checkout), [GitHub setup-python](https://github.com/actions/setup-python).
