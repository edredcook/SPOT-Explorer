"""The Maps tab's own styles for the Globe page (web/globe-maps.css).

The globe uses the Maps tab's controls, popups and place cards, key, search and
layers panels, Compare places and the Save and Share bar (globe-explore.js).
The credit bar at the foot of the page (.app-foot, foot.js) and its Share this page
row come over too. Their rules are taken from web/styles.css and web/site.css, so the two pages
look the same and stay the same: rebuild after changing those rules with

    python tools/globe_maps_css.py .

(tools/build_globe_explorer.py runs it too; tests/test_site.py checks the file is
up to date). Only rules for those parts are kept: a selector is kept when it
names one of KEEP and none of SKIP, which are the Maps tab's page layout.
"""
import re
import sys
from pathlib import Path

KEEP = ('.map-detail', '.map-breadcrumb', '.crumb-sep', '.map-where-bar', '.map-status', '.map-tools', '.map-tool',
        '.map-popover', '.map-search', '.search-empty', '.map-layers-panel', '.layers-', '.map-popup', '.popup-', '.strip-',
        '.map-prompt', '.mini-', '.map-legend', '.legend-', '.bivariate-grid', '.bv-', '.map-attribution', '.cmp-',
        '.map-compare-open', '.button', '.plain-button', '.secondary-button', '.sr-only', '.chart-legend', '.swatch-',
        '.map-style-', '.map-look-', '.map-layer', '.map-switch', '.spot-bar', '.spot-share', '.spot-sharebtn', '.spot-morebtn', '.spot-save', '.spot-note', '.plot-edition', '.sps-')
# kept even though SKIP has '.app-': the credit bar is at the foot of the Globe page too
ALSO = ('.app-foot',)
SKIP = ('.map-main', '.map-stage', '.world-map', '.plot-heading', '.analysis-', '.home-', '.compare-', '.kpi-', '.app-',
        '.cmp-lift', '.cmp-shadow', '.cmp-badge', '.map-countries', '.rel-', '.profile', '.site-foot')
HEAD = ('/* The Maps tab\'s own rules for its controls, popups, key, search and layers panels, Compare places and the Save and\n'
        '   Share bar, for the Globe page (globe-explore.js). Taken from styles.css and site.css by tools/globe_maps_css.py: do\n'
        '   not edit here; change those files and run it again. globe.css places them over the globe. */\n')


def wanted(selector):
    return any(k in selector for k in ALSO) or (any(k in selector for k in KEEP) and not any(k in selector for k in SKIP))


def rules(text):
    """Top-level rules and @-blocks of a stylesheet, comments removed: [(prelude, body)]."""
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    out, i, n = [], 0, len(text)
    while i < n:
        j = text.find('{', i)
        if j < 0:
            break
        prelude, depth, k = text[i:j].strip(), 1, j + 1
        while depth and k < n:
            depth += {'{': 1, '}': -1}.get(text[k], 0)
            k += 1
        out.append((prelude, text[j + 1:k - 1]))
        i = k
    return out


def selectors(prelude):
    """A rule's selectors: its prelude split at the commas outside :is(...), [...] and the like."""
    out, depth, start = [], 0, 0
    for i, c in enumerate(prelude):
        depth += {'(': 1, '[': 1, ')': -1, ']': -1}.get(c, 0)
        if c == ',' and depth == 0:
            out.append(prelude[start:i]); start = i + 1
    return [s.strip() for s in out + [prelude[start:]]]


def keep(text):
    lines = []
    for prelude, body in rules(text):
        if prelude.startswith('@keyframes'):
            if 'cmp-' in prelude:
                lines.append(prelude + '{' + body.strip() + '}')
        elif prelude.startswith('@media'):
            inner = keep(body)
            if inner:
                lines.append(prelude + '{\n' + '\n'.join('  ' + line for line in inner) + '\n}')
        elif not prelude.startswith('@'):
            sels = [s for s in selectors(prelude) if wanted(s)]
            if sels:
                lines.append(','.join(sels) + '{' + body.strip() + '}')
    return lines


def extract(repo):
    web = Path(repo) / 'web'
    root = rules((web / 'styles.css').read_text(encoding='utf-8'))
    variables = next(body for prelude, body in root if prelude == ':root')
    parts = [':root{' + ' '.join(variables.split()) + '}']
    for name in ('styles.css', 'site.css'):
        parts += keep((web / name).read_text(encoding='utf-8'))
    return HEAD + '\n'.join(parts) + '\n'


if __name__ == '__main__':
    repo = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
    (repo / 'web' / 'globe-maps.css').write_text(extract(repo), encoding='utf-8')
    print('ok')
