#!/bin/bash
# Re-render the real popup headlessly and screenshot it.
#
#   run.sh popup                            the popup, with the geometry printed on the shot
#   run.sh standing "?standing=1" 626 820   the standing window
#   CLEAN=1 run.sh popup                    no measurement overlay, for looking at
#   LOCALE=ja run.sh popup                  in Japanese (default: en)
#
# The page is assembled here rather than kept in the tree, so it can never drift from src/.
set -e
M="$(cd "$(dirname "$0")" && pwd)"
R="$(dirname "$(dirname "$M")")"
EXTRA=$([ -n "$CLEAN" ] && echo ticks.js || echo report.js)
sed -e "s#<script src=\"popup.js\"></script>#<script src=\"messages.js\"></script>\n  <script src=\"stub.js\"></script>\n  <script src=\"popup.js\"></script>\n  <script src=\"$EXTRA\"></script>#" \
    "$R/src/popup.html" > "$M/render.html"
cp "$R/src/popup.css" "$R/src/popup.js" "$M/"
{ printf 'window.__messages = '; cat "$R/src/_locales/${LOCALE:-en}/messages.json"; printf ';\n'; } > "$M/messages.js"
mkdir -p "$M/prof"
OUT="${OUT:-$M/$1.png}"
rm -f "$OUT"
timeout 90 firefox --headless -profile "$M/prof" --window-size="${3:-600}","${4:-900}" \
  --screenshot "$OUT" "file://$M/render.html$2" 2>&1 | grep -v headless || true
ls -la "$OUT"
