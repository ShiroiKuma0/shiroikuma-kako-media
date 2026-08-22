#!/usr/bin/env python3
"""Generate 白い熊 Media's icon set.

Upstream's add-on shipped one 48x48 raster and no vector master, so `graphics/icon.svg`
is a *measured* reconstruction of its subject rather than a potrace of it — the header of
that file records where every coordinate came from. What survives is upstream's circle and
the play triangle inside it, drawn as an open line in the house palette of pure yellow on
black, the treatment `shiroikuma-kuchusen` gives its launcher icon.

    python3 graphics/make-icons.py

rewrites every PNG in `src/icons/` and refreshes `graphics/icon-512.png`, the flat preview
used by the README and the release pages. Needs `rsvg-convert` (librsvg2-bin).

One state only. Upstream had no disabled icon and this fork has nothing to switch off — the
popup either finds media on the page or says it did not.
"""

import pathlib
import re
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent
ICONS = REPO / "src" / "icons"

BLACK = "#000000"
YELLOW = "#FFFF00"

# The sizes the manifest declares, in `icons` and in `browser_action.default_icon`.
# 19 and 38 are Firefox's 1x/2x toolbar pair; 16/32 are the same for the add-ons manager.
SIZES = [16, 19, 32, 38, 48, 64, 128]

# The flat preview; also the largest size AMO will ever want.
PREVIEW = 512

MASTER = (HERE / "icon.svg").read_text()
RX_PALETTE = re.compile(r'(<style id="palette">).*?(</style>)', re.S)

# The line is 4 units on a 48 unit viewBox — 白い熊's choice, the heaviest open line that still
# leaves the triangle's interior open at 16px. See icon.svg for what 5.0 and 2.0 cost.
STROKE = 4


def palette(tile, ink, stroke):
    """The master SVG with its palette block rewritten."""
    body = ('\n    .tile { fill: %s; }'
            '\n    .ink  { fill: none; stroke: %s; stroke-width: %s; stroke-linejoin: round; }'
            '\n  ' % (tile, ink, stroke))
    svg, n = RX_PALETTE.subn(lambda m: m.group(1) + body + m.group(2), MASTER)
    if n != 1:
        sys.exit('graphics/icon.svg: expected exactly one <style id="palette"> block')
    return svg


def render(svg, out, px):
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["rsvg-convert", "-w", str(px), "-h", str(px), "-o", str(out)],
                   input=svg.encode(), check=True)


def main():
    svg = palette(BLACK, YELLOW, STROKE)
    for px in SIZES:
        render(svg, ICONS / ("icon%d.png" % px), px)
    print("wrote %d PNGs under %s" % (len(SIZES), ICONS))

    render(svg, HERE / "icon-512.png", PREVIEW)
    print("wrote graphics/icon-512.png")


if __name__ == "__main__":
    try:
        subprocess.run(["rsvg-convert", "--version"], check=True, capture_output=True)
    except (OSError, subprocess.CalledProcessError):
        sys.exit("rsvg-convert not found — install librsvg2-bin")
    main()
