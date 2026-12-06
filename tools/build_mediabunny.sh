#!/bin/sh
# Rebuild web/vendor/mediabunny-<version>.min.mjs: the parts of Mediabunny (https://github.com/Vanilagy/mediabunny, MPL-2.0)
# that saved MP4 clips use (web/clip.js), bundled unchanged as one ES module, plus its standalone worker file (used instead of
# blob: workers, which the site's Content-Security-Policy does not allow). Needs Node and network access to npm.
#   sh tools/build_mediabunny.sh 1.66.5
set -e
V=${1:-1.66.5}
REPO=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
cd "$TMP"
npm init -y >/dev/null
npm install --silent "mediabunny@$V" esbuild@0.25.12
cat > entry.mjs <<JS
export { Output, Mp4OutputFormat, BufferTarget, CanvasSource, QUALITY_HIGH, canEncodeVideo } from 'mediabunny';
JS
npx esbuild entry.mjs --bundle --minify --format=esm --legal-comments=inline \
  --banner:js="/* Mediabunny $V (https://github.com/Vanilagy/mediabunny), MPL-2.0: the classes SPOT Explorer's clips use, bundled unchanged by tools/build_mediabunny.sh */" \
  --outfile="$REPO/web/vendor/mediabunny-$V.min.mjs"
cp node_modules/mediabunny/dist/bundles/mediabunny.worker.js "$REPO/web/vendor/mediabunny-$V.worker.js"
cp node_modules/mediabunny/LICENSE "$REPO/web/vendor/MEDIABUNNY_LICENSE.txt"
rm -rf "$TMP"
