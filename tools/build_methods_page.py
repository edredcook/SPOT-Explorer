"""Turn the animated Methods figure preview into the SPOT site's /methods trial page.

The preview is Angeliki Savvantoglou's Figure 1 from Cottom, Cook and Velis (2024), Nature,
brought to life step by step (project files methods-graphic/: preview/ and build/).

Writes web/methods.html, web/methods.css, web/methods.js and web/assets/methods/ into the repo.
The site's CSP allows only same-origin script files, so the inline script moves to a file,
three.js and the globe core are served from /static, fonts are the site's own Poppins (the
figure's lettering falls back from Arimo to Helvetica or Arial, which have the same widths),
and the page gets the site masthead, the art credit caption and the site footer.

Usage: python tools/build_methods_page.py PREVIEW_DIR GLOBE_DATA_DIR .
  PREVIEW_DIR     the preview build: index.html, fig_under.svg, fig_base.svg, fig_over.svg
  GLOBE_DATA_DIR  project files globe-core/: countries.json and national.json (2020 country means)
"""
import json
import re
import sys
from pathlib import Path

PREVIEW, DATA, REPO = (Path(a) for a in sys.argv[1:4])
src = (PREVIEW / 'index.html').read_text(encoding='utf-8')
ASSETS = '/static/assets/methods/'


def between(text, a, b):
    i = text.index(a) + len(a)
    return text[i:text.index(b, i)]


def rep(text, a, b, n=1):
    assert text.count(a) == n, (a[:80], text.count(a))
    return text.replace(a, b)


# ---------- CSS ----------
css = between(src, '<style>\n', '</style>')
# the site is light only
css = rep(css, ':root{color-scheme:light dark;', ':root{color-scheme:light;')
css = rep(css, ':root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}\n', '')
# the preview's stand-in masthead gives way to the site's (below)
mock = css[css.index('.mast{background:var(--mast)'):css.index('.band{')]
assert mock.count('\n') == 8, mock
css = css.replace(mock, '')
fonts = ''.join(line + '\n' for line in (REPO / 'web' / 'styles.css').read_text(encoding='utf-8').splitlines() if line.startswith('@font-face{font-family:Poppins'))
assert fonts.count('@font-face') >= 3
css = '/* How SPOT works: the animated Methods figure. Built from the methods-graphic preview (project files) by tools/build_methods_page.py. */\n' + fonts + css
css += '''
/* site masthead (Navy ink), as on /globe */
.gut{padding-left:max(3vw,16px,env(safe-area-inset-left,0px));padding-right:max(3vw,16px,env(safe-area-inset-right,0px))}
.mast{position:relative;z-index:3;display:flex;align-items:center;gap:26px;min-height:56px;background:#16273a;color:#fff}
.mast:after{content:"";position:absolute;left:0;right:0;bottom:-4px;height:4px;background:linear-gradient(90deg,#F8941C 0 20%,#F3CE2F 20% 34%,#5D9844 34% 50%,#58A9DC 50% 66%,#698DBF 66% 80%,#B84C97 80% 92%,#C9B1D5 92%)}
.mast .brand{display:flex;align-items:center;gap:8px;text-decoration:none;color:#fff}
.mast .brand img{height:24px;width:auto;display:block}
.mast .brand span{font-size:17px;font-weight:700}
.tabs{display:flex;align-self:stretch}
.tabs a,.ident a{display:flex;align-items:center;padding:0 14px;font-size:14px;font-weight:500;color:#bfcbd8;text-decoration:none;white-space:nowrap;flex:none}
.tabs a:hover,.ident a:hover{color:#fff;background:#1f3550}
.tabs a[aria-current]{color:#fff;box-shadow:inset 0 -3px 0 #fff}
.ident{margin-left:auto;display:flex;align-self:stretch;align-items:center}
.ident a.acct{border:1px solid rgba(255,255,255,.4);border-radius:6px;padding:6px 10px;margin-left:8px;color:#fff}
.mast>.trial-link{margin-left:auto;display:flex;align-items:center;align-self:stretch;padding:0 12px;font-size:14px;font-weight:600;color:#fff;text-decoration:none;white-space:nowrap}
.mast>.trial-link:hover{background:#1f3550}
.mast>.trial-link~.ident{margin-left:-14px}
.trial-link span{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;background:#F3CE2F;color:#16273a;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;vertical-align:1px}
@media(min-width:1201px) and (max-width:1400px){.mast{gap:16px}.tabs a,.ident a{padding:0 10px}.mast>.trial-link~.ident{margin-left:-10px}}
@media(min-width:1201px) and (max-width:1280px){.mast{gap:10px}.tabs a,.ident a{padding:0 8px}.mast>.trial-link{padding:0 8px}.mast>.trial-link~.ident{margin-left:-8px}}
@media(max-width:1180px){.tabs a,.ident a{padding:0 9px}}
@media(max-width:1200px){
  .mast{flex-wrap:wrap;gap:0 18px}
  .mast .brand,.ident,.mast>.trial-link{min-height:52px}
  .tabs{order:3;flex:1 0 100%;margin-inline:-12px;overflow-x:auto;scrollbar-width:none;border-top:1px solid rgba(255,255,255,.12)}
  .tabs a{min-height:42px;padding:0 12px}
}
@media(max-width:899px){
  .ident a:not(.acct){display:none}
  .mast>.trial-link{order:4;flex:1 0 100%;justify-content:center;min-height:40px;margin-inline:calc(-1 * max(3vw,16px));border-top:1px solid rgba(255,255,255,.12);background:#1f3550}
  .mast>.trial-link~.ident{margin-left:auto}
}
/* the art credit names the paper too */
.art-credit a{color:inherit}
/* site footer (as in site.css) */
.site-foot{max-width:1240px;margin:28px auto 0;border-top:1px solid #9fadbd;padding:26px 4px 40px;display:grid;grid-template-columns:minmax(0,4fr) minmax(0,6fr);gap:24px 48px;color:#16273a}
.site-foot h2{font-size:11px;font-weight:600;line-height:1.2;letter-spacing:.12em;text-transform:uppercase;color:#46566a;margin:0 0 8px}
.site-foot .sf-upd{font-size:19px;font-weight:600;line-height:1.3;margin:0 0 22px}
.site-foot .sf-cite{border:1px solid #c4ced9;border-left:4px solid #F8941C;border-radius:6px;padding:12px 14px;font-size:13.5px;line-height:1.6;overflow-wrap:anywhere;background:#fff}
.site-foot .sf-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin-top:10px;font-size:13px}
.sf-copy{font:600 13px Poppins,sans-serif;border:1px solid #9fadbd;background:#fff;color:#16273a;border-radius:6px;padding:6px 12px;cursor:pointer}
.sf-copy:hover{border-color:#a8570c;color:#a8570c}
.site-foot .sf-credits{margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px 24px}
.site-foot .sf-credits>div{border-left:3px solid #c4ced9;padding-left:12px}
.site-foot dt{font-size:11px;font-weight:600;line-height:1.2;letter-spacing:.12em;text-transform:uppercase;color:#46566a;margin-bottom:4px}
.site-foot dd{margin:0;font-size:14px;line-height:1.45}
.site-foot a{color:#16273a}
@media (max-width:760px){.site-foot{grid-template-columns:minmax(0,1fr)}}
'''

# ---------- markup ----------
body = src[src.index('</style>') + len('</style>'):src.rindex('<script>')].strip('\n')
mast_mock = body[body.index('<header class="mast">'):body.index('</header>') + len('</header>')]
body = body.replace(mast_mock, '''<header class="mast gut">
  <a class="brand" href="/" aria-label="SPOT Explorer home"><img src="/static/assets/brand/spot-wordmark.png" alt="SPOT" width="90" height="20"><span>Explorer</span></a>
  <nav class="tabs" aria-label="Views">
    <a href="/#maps">Maps</a>
    <a href="/globe">Globe</a>
    <a href="/#country">Country profile</a>
    <a href="/#compare">Compare</a>
    <a href="/#relationships">Relationships</a>
    <a href="/#data">Data</a>
    <a href="/methods" aria-current="page">How it works</a>
  </nav>
  <a class="trial-link" href="/home-globe" title="A trial homepage with a turning globe, for feedback">New homepage <span>trial</span></a>
  <div class="ident"><a href="/credits#cite">Cite</a><a href="/credits">Credits</a><a class="acct" href="/account">Account</a></div>
</header>''')
body = rep(body, '<span class="note">Concept preview for a Methods page</span>', '<span class="note">Trial for feedback</span>')
# Angeliki is credited in a caption under her graphic only (site rule); the paper's figure is CC BY 4.0
body = rep(body, '<p class="art-credit">Illustration by <a href="https://bearbonesscience.com/">Dr Angeliki Savvantoglou, Bear Bones Science</a>. Figure 1 of',
           '<p class="art-credit"><span data-art-credit="Illustration"></span>. Figure 1 of')
body = rep(body, '<a href="https://doi.org/10.1038/s41586-024-07758-6">Nature 633, 101&ndash;108</a>',
           '<a href="https://doi.org/10.1038/s41586-024-07758-6" target="_blank" rel="noopener">Nature 633, 101&ndash;108</a>')
body = rep(body, '''  <footer class="band"><div class="wrap foot">Step text drafted from the paper's Methods for review. Animation is a concept; nothing here is on the live site yet.</div></footer>''',
           '''  <section class="band"><div class="wrap foot">A trial for feedback: the animation and the step text, drafted from the paper's Methods, are still being worked on.</div></section>
  <section class="band"><footer class="site-foot" data-updated="2026-12-06"></footer></section>''')
assert 'onrender.com' not in body and '<script' not in body

# ---------- script ----------
js = between(src, '<script>', '</script>')
js = rep(js, "add('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', () => add('globe-core.js', mountGlobe));",
         "add('/static/vendor/three-0.128.0.min.js', () => add('/static/globe-core.js', mountGlobe));")
js = rep(js, "['countries.json', 'national.json'].map(u => fetch(u)", f"['{ASSETS}countries.json', '{ASSETS}national.json'].map(u => fetch(u)")
js = rep(js, "'litter-atlas.png'", "'/static/assets/globe/litter-atlas.png'", 2)
js = rep(js, "['fig_under.svg', 'fig_base.svg', 'fig_over.svg'].map(u => fetch(u)", f"['{ASSETS}fig_under.svg', '{ASSETS}fig_base.svg', '{ASSETS}fig_over.svg'].map(u => fetch(u)")
assert 'cdnjs' not in js and 'https://' not in js.replace('https://doi.org', '').replace('http://www.w3.org', ''), re.findall(r'https?://[^\'"\s]+', js)
js = '/* How SPOT works: the animated Methods figure. Built from the methods-graphic preview (project files) by tools/build_methods_page.py. */\n' + js.strip('\n') + '\n'

html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>How SPOT works · SPOT Explorer</title>
<meta name="robots" content="noindex">
<meta name="description" content="How SPOT builds its plastic pollution inventory from the bottom up, in five steps: Angeliki Savvantoglou's Figure 1 from Cottom, Cook and Velis (2024), Nature, animated.">
<link rel="icon" type="image/png" href="/static/assets/brand/spot-icon.png">
<link rel="stylesheet" href="/static/methods.css">
<script src="/static/foot.js" defer></script>
<script src="/static/methods.js" defer></script>
<link rel="preload" href="{ASSETS}fig_base.svg" as="fetch" crossorigin>
<link rel="preload" href="{ASSETS}fig_over.svg" as="fetch" crossorigin>
</head>
<body>
{body}
</body>
</html>
'''
(REPO / 'web' / 'methods.html').write_text(html, encoding='utf-8')
(REPO / 'web' / 'methods.css').write_text(css, encoding='utf-8')
(REPO / 'web' / 'methods.js').write_text(js, encoding='utf-8')

# ---------- the figure's layers and the finale globe's data ----------
out = REPO / 'web' / 'assets' / 'methods'
out.mkdir(parents=True, exist_ok=True)
for name in ('fig_under.svg', 'fig_base.svg', 'fig_over.svg'):
    svg = (PREVIEW / name).read_text(encoding='utf-8')
    # copies taken from project files carry a content-credentials block; the figure doesn't need it
    svg = re.sub(r'<metadata>\s*<c2pa:manifest.*?</metadata>', '', svg, flags=re.S).replace(' xmlns:c2pa="http://c2pa.org/manifest"', '')
    assert '<script' not in svg and 'c2pa' not in svg, name
    (out / name).write_text(svg, encoding='utf-8')
(out / 'countries.json').write_bytes((DATA / 'countries.json').read_bytes())
rows = json.loads((DATA / 'national.json').read_text(encoding='utf-8'))
# the finale globe draws fires and litter from each country's open burned and debris means; it
# never shows the uncollected share, which the preview's copy took from the wrong column
keep = ('id', 'name', 'pop', 'inc', 'reg', 'lon', 'lat', 'em', 'lo', 'hi', 'deb', 'burn', 'pc', 'pcl', 'pch')
rows = [{k: r[k] for k in keep if k in r} for r in rows]
(out / 'national.json').write_text(json.dumps(rows, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
print('wrote web/methods.html, methods.css, methods.js and', len(list(out.iterdir())), 'files in web/assets/methods/')
