# Changelog

Upstream published no changelog and no release notes — its single version was uploaded once and
never described. Everything below is therefore ours.

## 1.0.1.8

- **The best rendition, not the first.** A dynamic player lists its `<source>` children
  worst-first — `label=240`, then `720`, then `original selected` — and a download menu beside it
  does the same. Taking the first match therefore picked the *worst* copy on offer every time: on
  one such player returned `..._240p.mp4` while the dimensions beside it read 1080×1920,
  because the URL and the dimensions were coming from different places. Candidates are now ranked
  by what their filename names: `source`/`original` beats any numbered rendition, which beats an
  unlabelled URL, which beats a `blob:`.
- Only the basename is examined and the query is stripped first, so a `Policy=` blob containing
  "1080p" cannot pose as a resolution and a host called `sourceforge` cannot pose as a source
  rendition. A trailing frame rate reads correctly: `1080p60` ranks 1080, and a two-digit `60p`
  is ignored entirely.
- All nearby download links are collected rather than just the first, since the menu offers one
  per quality.

- **The popup prints its running version** in the footer, and the status line counts videos apart
  from the total ("19 items · 2 videos"), so a video that is found but buried still reports as
  found.

## 1.0.1.6

### Videos whose element knows nothing about them

- **A `<video>` whose URL is on a sibling download link is now found.** Video.js and every other
  lazy player leave `src` null, `currentSrc` empty and their `<source>` children with **no `src`
  at all** until playback starts, hanging the real file on an `<a href>` beside the player. Both
  videos on a message page using such a player were being dropped outright; the scan now walks up to four
  containers looking for a link with a video extension. Their base64 `poster` gives the thumbnail
  with no network at all.
- **A real URL always beats a `blob:` one**, whatever order the candidates came in.
- **An `<img>` wrapped in a link to an image** offers that link as a candidate — a thumbnail
  linking its own full-size copy is the common case.

### Legibility

- Every font size is **×1.5**.
- The kind and pixel dimensions are full `#FFFF00`; the URL beneath is `--muted`.
- The URL now **fills the column** beside the thumbnail instead of being crushed onto one line:
  the origin on the first line, the whole filename after a `.../` wrapped over as many lines as it
  takes, then as much of the query tail as still fits, in `--dim` because none of it is worth
  reading. The tail is `word-break: break-all` so every line is packed — the browser would
  otherwise spend a whole line on the two characters before `?`.
- The column is clipped to the height of the thumbnail column, so none of this can grow a row.
- Bigger fonts move the chrome from 138 px to **167**, leaving **433** for the list, so `--thumb-h`
  is re-solved to **121 px** to keep the third row cut exactly in half. Popup width 600 px, so a
  long filename no longer orphans its last character.

## 1.0.1.5

- **Secondary text is readable.** It was drawn in `#666600`, the tone the sister modules use for a
  switched-off icon — about 3.5:1 on black, which is not a text colour. Text now uses a separate
  `--muted` of `#BFBF00`; `--dim` keeps its old value for borders and disabled controls. This
  also fixes the status line and the footer link, which had the same problem.
- **The URL is one line, not a paragraph.** It used to wrap under the thumbnail and push the row
  taller than the preview beside it. It is now elided in the middle: the head gives way and the
  **filename never does**, since that is the part worth reading. The whole URL is on hover.
- **A `largest` button, top right.** Re-sorts biggest to smallest by pixel area (`w × h`), and back
  to newest on a second press. Items whose dimensions are unknown — a streamed video — sort last.
  Rows are moved rather than rebuilt, so a pill that already says "saved" keeps saying it.
- The button is absolutely positioned so it adds nothing to the chrome height, and the URL line is
  `nowrap`, so a row is still 185 px and the list still shows exactly 2.50 of them.

## 1.0.1.4

### Detection — it finds what upstream missed

- **`srcset` candidates.** An `<img>` advertising 400w / 800w / 2400w handed back the 400w
  thumbnail the layout asked for. The widest `w` now wins, then the densest `x`.
- **`<picture>` sources.** Only the inner `<img>` fallback was read, so an AVIF or WebP offered by
  a `<source>` was invisible and the JPEG of last resort was taken instead.
- **`<source>` children of `<video>`.** A video fed by MSE or HLS has a `blob:` `src` that is
  worthless outside the page. Its `<source>` children usually carry the real file and are now
  consulted first — this was most of the "missing videos".
- **Relative URLs** are resolved against `document.baseURI`; previously they could not be opened
  at all. Identical URLs collapse to one row.

### Thumbnails

- Each row is a **137 px** thumbnail with a **download** pill under it. Clicking the thumbnail
  still opens the media full size in a new tab.
- Previews are captured **in the page** by drawing each element to a canvas: no second request, no
  hotlink check to fail, and for a video the frame that was on screen. Tainted canvases fall back
  to loading the URL, then to a video's poster, then to a placeholder. Only the newest 24 are
  captured, so a page of two hundred images does not return megabytes of data URLs.
- Row height is derived, not chosen: 462 px of list ÷ 185 px per row = **2.50 rows**, so the third
  is cut exactly in half and the list reads as scrollable without a scrollbar arguing the point.
- Each row also states kind and pixel dimensions.

### Downloads

- The `downloads` permission is added — `<a download>` works only same-origin, so nothing else can
  save a CDN-hosted file. The install prompt gains "Download files and read and modify the
  browser's download history"; `data_collection_permissions` stays `none`.
- The filename is the URL's basename, sanitised; Firefox decides when there isn't a usable one.
- A `blob:` row shows a disabled **no file** pill: that URL belongs to the page's origin and there
  is nothing behind it to fetch.

## 1.0.1.3

The first build of the fork, off *Media Downloader* 1.0.

### Identity

- Add-on ID is `media@shiroikuma`, so this installs beside the original rather than replacing it.
- Named **白い熊 Media**, author 白い熊, homepage this repository.
- `homepage_url` and a footer link in the popup point at the repository; upstream carried no links
  at all.

### Icon

- A black-and-yellow icon measured off upstream's 48×48 raster, which is too small and too
  gradient-heavy for potrace: upstream's circle and play triangle drawn as an open 4-unit line in
  `#FFFF00` on `#000000` — the heaviest open line that still leaves the triangle's interior open
  at 16 px.
- Upstream's download badge, concentric rings and inner rounded square are dropped — they carry no
  meaning and turn the 16 px toolbar icon to mud in two colours.
- Seven assets (16/19/32/38/48/64/128) regenerate from `graphics/icon.svg` via
  `graphics/make-icons.py`. Upstream shipped one 48 px PNG and declared only that size.

### Paint

- The popup is repainted black-on-yellow outright, replacing upstream's grey-on-off-white sheet
  rather than overriding it.
- `color-scheme: dark`, so the button and the scrollbar come up dark instead of light-on-black.
- Long media URLs wrap instead of widening the popup, and the list scrolls past 320 px.

### Manifest

- `browser_specific_settings.gecko_android` declared, so the popup opens from the toolbar on
  Android as it does on the desktop.
- `data_collection_permissions: {required: ["none"]}` declared — the add-on collects nothing — with
  `strict_min_version` raised to 140.0 desktop / 142.0 Android, the versions that understand the
  key. `web-ext lint` is clean: 0 errors, 0 warnings, 0 notices.
- Upstream's `host_permissions` for `*://*.facebook.com/*` and `*://*.fbcdn.net/*` removed: the key
  does not exist in manifest v2, so the grants were never live, and no code referenced them.
- `<meta charset="utf-8">` and `lang` added to the popup; without the charset the name renders as
  mojibake.

### Behaviour

- **Newest first.** Upstream listed media in document order, which put whatever loaded last at the
  bottom — the wrong end for a feed, where the thing you just looked at is the thing you want. The
  list is now reversed.
- **No button.** Upstream opened to a *Scan for Media* button and did nothing until it was pressed.
  The popup now scans the moment it opens and shows the list directly; the button, and the heading
  above the list, are gone. With nothing above it the list starts higher and holds 480 px before it
  scrolls at all.
- **A status line instead of an alert.** Upstream raised a modal `alert()` when a page had no
  media, which auto-scanning would have fired on every barren page. The popup says it inline,
  along with the item count when there is something to show.
- **Privileged pages report instead of throwing.** `about:*`, `addons.mozilla.org` and
  `view-source:` refuse injection; upstream would have thrown on the undefined result, which never
  happened before because scanning was behind a button.
- **The `download` attribute is dropped from each link.** Opening the media in a tab is the whole
  point, and that attribute quietly defeats it for same-origin media — the browser saves the file
  instead of opening it. Cross-origin it was already ignored.
