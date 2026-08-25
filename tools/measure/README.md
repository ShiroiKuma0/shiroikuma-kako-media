# Measuring the popup

CLAUDE.md's geometry rules are arithmetic, not taste: Firefox caps a popup at 600px, the chrome
takes 167, the list gets 433, a row is 173, and 433 / 173 = 2.50 — the third row cut exactly in
half, which is what tells 白い熊 the list scrolls without a scrollbar having to argue the point.
Any change to a font size, to the chrome, or to the row invalidates that and has to be re-solved.

This renders the real `src/popup.html`, `src/popup.css` and `src/popup.js` in headless Firefox —
`stub.js` supplies just enough of the `chrome` API for `popup.js` to run outside an extension — and
prints the numbers onto the screenshot.

```bash
tools/measure/run.sh popup                             # the popup, 600px wide
tools/measure/run.sh standing "?standing=1" 626 820    # the standing window
CLEAN=1 OUT=~/tmp/look.png tools/measure/run.sh popup  # no overlay, for looking at
```

The page it renders is assembled from `src/` on every run, so it can never drift from what ships.

The screenshot lands beside the script as `<name>.png`. `report.js` ticks two rows before it
measures, because a status line carrying the bulk-download bar is the tallest that line ever gets.

Gates, all of which must hold for the popup:

    chrome = 167   list = 433   row = 173   rows = 2.50   status = 29   listTop = 100

They deliberately do **not** hold for the standing window, which is an ordinary window rather than
a popup and lets the list take whatever height it has.
