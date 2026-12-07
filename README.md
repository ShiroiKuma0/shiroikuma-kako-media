<div align="center">

<img src="graphics/icon-512.png" width="128" alt="白い熊 Media">

# 白い熊 Media

**See every image and video on the page as a thumbnail, and save the one you want without leaving the popup — in 白い熊 火狐, on the desktop and on Android.**

A personal fork of *Media Downloader*, a small add-on Mozilla has since removed from
addons.mozilla.org, carrying its own add-on ID and its own black-and-yellow identity.

📥 **Latest release: [`1.0.1.21`](https://github.com/ShiroiKuma0/shiroikuma-kako-media/releases/latest)**
— a Mozilla-signed `.xpi` that installs in any Firefox, including stock release builds.
[All releases »](https://github.com/ShiroiKuma0/shiroikuma-kako-media/releases)

</div>

## What it does

Click the toolbar icon. The popup scans immediately — there is nothing to press — and shows every
`<img>` and `<video>` on the page as a **137 px thumbnail**, **newest first**, so whatever you were
just looking at is at the top rather than buried at the bottom.

Each row carries three things you can do with it, kept deliberately apart. Clicking the
**thumbnail** opens the media full size in a new tab, for when the preview is not enough to judge
by. The **download** pill under it saves that one file. And the **tick box** beside it selects the
row for a bulk download: tick as many as you like and the status line turns into
`3 of 12 selected · all · download 3`, which fetches the lot in one press. Ordinary files go
straight to the downloads panel; a streamed video joins the stitcher's queue and is rebuilt in its
turn, because there is only one stitcher in the page and it can only do one at a time.

### Keeping the list open

Firefox destroys a popup the instant the window loses focus, which makes it a poor thing to consult
while you browse. The **keep open** tick at the top left hands the list to a window of its own,
which stays up, re-scans every second and a half, and merges what it finds in at the top — so
scrolling a feed fills the list as new pictures load, without a scan button and without the list
jumping out from under you (whatever row you are looking at stays put).

That window follows the tab you are on. Following it **across a navigation** is the one thing
`activeTab` cannot do — the grant is dropped the moment the tab loads something else — so the
window carries a **follow every site** button that asks for access to all sites at the moment you
press it, and not before. Decline it and the window still works; it just goes stale when you
navigate, and says so. The bar tells you which of the two is in force.

Desktop only: Firefox for Android has no second window to put it in, so the tick is not shown
there.

Beside each thumbnail the URL fills the column rather than being crushed onto one line: the kind
and pixel dimensions in full yellow, then the site it came from, then the **whole filename** after
a `.../`, wrapped over as many lines as it needs, then whatever of the signed-CDN query tail still
fits before the column runs out. A **largest** button at the top right re-sorts biggest to smallest
by pixel area, and back to newest again.

### Layout

The row height is not a taste decision. Firefox caps a popup at **600 px**; the title, status line,
footer and padding take **167**, leaving **433** for the list. A row is the thumbnail plus 52 px of
fixed furniture, so the thumbnail size decides how much you see before scrolling:

| Thumbnail | Row | Rows visible |
| --------: | --: | -----------: |
| 64 px | 116 px | 3.73 |
| 100 px | 152 px | 2.85 |
| **121 px** | **173 px** | **2.50** |
| 140 px | 192 px | 2.26 |
| 160 px | 212 px | 2.04 |

121 px is the size at which the third row is cut exactly in half — big enough to judge by, and
self-evidently scrollable without a scrollbar having to argue the point. `--thumb-h` in
`src/popup.css` is that number; changing it, **or any font size**, moves everything in this table.

### Permissions

Two, and a third that is never asked for unless you ask for it.

`activeTab`, granted only for the tab you are looking at, only at the moment you click, and only
until you navigate away; and `downloads`, which is what the pill needs — `<a download>` works only
same-origin, so there is no way to save a CDN-hosted file without it.

`<all_urls>` is declared **optional**. Installing asks for nothing of the sort. On the desktop the
only thing that ever requests it is the **follow every site** button inside the keep-open window,
and unticking **keep open** hands it back. On Android it is the **allow every site** button on the
add-on's page, and **withdraw** hands it back. Nothing is sent anywhere, ever, and the manifest declares
`data_collection_permissions: none`.

## What this fork changes

### 🆔 Its own add-on identity

`media@shiroikuma`, permanently ours. AMO will not sign an ID registered to somebody else, add-on
updates are keyed to the ID forever, and owning it is what lets this build sit beside the original
in the same profile — for as long as anyone still has a copy of the original.

### 🎨 A black-and-yellow icon

Upstream shipped one blurred 48×48 raster and no vector master, so nothing here could be traced with
potrace the way `shiroikuma-kako-stylus` traced its own upstream. Instead every shape in
`graphics/icon.svg` is **measured** off that raster, with the measurement recorded beside it: the
tile radius from where the flat top ends, the ring from the circle's bounding box, the play triangle
from the gold shape's own width-to-height ratio.

What survives is upstream's subject — its circle and the play triangle inside it — drawn as an open
line in pure yellow `#FFFF00` on black. Upstream's small download badge, its concentric purple rings
and its inner rounded square are gone: the rings and the square carry no meaning and turn the 16 px
toolbar icon to mud in two colours. All seven assets regenerate from that one master with
`python3 graphics/make-icons.py`.

### 🎨 Black and yellow

The popup is repainted outright — black ground, yellow text, yellow-bordered controls, and a
`color-scheme: dark` declaration so the scrollbar and the button come up dark rather than
light-on-black. Upstream's grey-on-off-white sheet is replaced rather than overridden, so none of it
can show through at the edges.

### 📱 Android

`browser_specific_settings.gecko_android` is declared, so the popup opens from the toolbar in
白い熊 火狐 on Android exactly as it does on the desktop.

On Android the popup asks the network for nothing itself: previews and downloads are fetched
**inside the page**. Firefox for Android accepts a `downloads.download` call and never answers it,
so a file is fetched by the page and saved through a link there; the downloads API is only the
last resort, for a file on another origin whose server sends no CORS headers, and it is given
twelve seconds before the pill says "failed" rather than "saving…" for ever.

The popup is a full page there, and the list fills it. A file on another site's server that sends
no CORS headers can be shown by a page but read by nothing in it — so such previews stay empty
until you press **allow every site**, once. With that permission the add-on's script reads the
file as the page's own request, with the page's cookies and Referer, which is what a CDN that
guards against hotlinking insists on. A preview is fetched when its row comes near the screen.

### 🛡 It stays inside a WireGuard tab's tunnel

A WireGuard tab of 白い熊 火狐 sends its requests through its tunnel — and a request made by an
add-on's popup is not the tab's: it would leave beside the tunnel, with another cookie jar. So on
such a tab nothing is loaded by the popup. A preview the page cannot snapshot is fetched by the
page, a download is the page's own request, and the thumbnail opens its full-size tab from the
page, which keeps it in the same tunnel. What the page may not read — a file on another origin
without CORS headers — is read by the add-on's script inside the page once **allow every site** is
granted, still as the tab's own request. The footer names the tunnel the tab is in.

### 🔗 It shows what is embedded from elsewhere

A film that plays in a YouTube or Vimeo player is not in the page at all — it is another site's
document in a frame, and no add-on can list what is inside. What the page does say is where that
frame comes from. Each one gets a row marked **embedded**, with the description the page gave it
and an **open** pill that takes you to its real page — the YouTube watch page rather than the bare
player — so you can see that it is there and decide what to do with it. It is never fetched and
never downloaded, and the frames of adverts and trackers are hidden with the rest of the page's
furniture.

### 🇯🇵 English and Japanese

Every string of the popup is translated; it follows the browser's language.

### 🔍 It finds what upstream missed

Upstream read `el.src || el.currentSrc`, which is whatever the browser resolved for the slot it was
painting — routinely the worst copy on offer, or none. This fork reads what the page actually has:
the widest `srcset` candidate rather than the thumbnail the layout asked for, `<picture>` `<source>`
entries rather than only the `<img>` fallback, and a `<video>`'s `<source>` children before its
`src` — which is where the real file lives when the element itself holds an MSE `blob:`. Relative
URLs are resolved, and repeats collapse to one row.

Thumbnails are captured **in the page**, by drawing each element to a canvas, so there is no second
request and no hotlink check to fail — and for a video the frame you get is the one that was on
screen. Where the canvas is tainted by cross-origin media, the popup falls back to loading the URL,
then to a video's poster, then to a placeholder.

### 🎞 It can save a streamed video

Some sites never hand the browser a file at all: the page pulls the video down in hundreds of
segments, stitches them in JavaScript, and gives the `<video>` element a `blob:` URL that means
nothing outside that page. Those used to be dead rows.

The manifest behind such a stream *was* an ordinary network request, so resource timing still
knows about it — the `.m3u8` is recovered from there, with no extra permission and no request
sniffing. A **save stream** pill then rebuilds the file from its segments: plain or AES-128,
byte-range or whole, taking the fattest rendition a master playlist offers. The work happens
inside the page, which is both why the CDN answers it and why it keeps going after the popup
closes.

DASH is shown but not yet stitched, and DRM is out of reach.

### ☑ Take several at once

A tick box leads every row. Tick as many as you like and the status line turns into
`3 of 12 selected · all · download 3`, which fetches the lot in one press — no going back down the
list pressing pills one at a time.

It is a column of its own rather than a badge laid over the thumbnail, because the thumbnail is a
link with its own job: opening the media full size. Three things you can do with a row, kept
deliberately apart — look closer, take this one, take this one among others.

A row with nothing behind it has its box disabled rather than hidden, so the count can never
promise more than it can deliver. Ordinary files go straight to the downloads panel; a streamed
video joins the stitcher's queue and is rebuilt in its turn, because there is only one stitcher in
the page and it can only do one at a time.

### 📌 The list can stay open while you browse

Firefox destroys a popup the instant the window loses focus, which makes it a poor thing to consult
while you are actually looking at a page. **keep open** hands the list to a window of its own,
which stays up, re-scans every second and a half, and merges what it finds in at the top — so
scrolling a feed fills the list as new pictures load, with no scan button and no jumping: whatever
row you are reading stays exactly where it is when new ones arrive above it.

Following that tab **across a navigation** is the one thing `activeTab` cannot do — the grant is
dropped the moment the tab loads something else. So the window carries a **follow every site**
button that asks for access at the moment you press it, and never before. Decline it and the window
still works; it simply goes stale when you navigate, and says so rather than quietly looking
current. Unticking **keep open** hands the access back.

Desktop only — Firefox for Android has no second window to put it in, so the tick is not offered
there. And no extension can ask to be always-on-top, so against a maximised browser the window will
sit behind it.

### 🧹 The page's own furniture stays out of the way

Placeholder SVGs and anything under 160×160 — avatars, sprites, tracking pixels — are hidden, which
on a busy message page turns twenty rows into three. Nothing is thrown away: a **show all** button
brings them back and the status line always says how many are hidden.

### 🧹 A broken manifest key removed

Upstream's manifest declared `host_permissions` for `*://*.facebook.com/*` and `*://*.fbcdn.net/*`.
That key does not exist in manifest v2, so Firefox ignored it and the grants were never live —
and nothing in the code touches Facebook in any case. It is gone rather than left to puzzle over.

## Upstream

There is nothing left of it. *Media Downloader* was uploaded once to AMO by user **QQ88** (account
`18668502`) on **2024-12-15**, signed on **2024-12-16** as version **1.0**, and never updated. It
declared no homepage, no support URL and no source repository, and a search of GitHub for its
distinctive strings returns nothing — no public source has ever existed.

Mozilla has since **disabled** the listing: the add-on page and the download both 404, the author's
account 404s, and the AMO API answers `is_disabled_by_mozilla: true`. It is not on the blocklist, so
copies already installed keep working. The `master` branch of this repository holds the add-on
unpacked verbatim from the last surviving artefact — the signed XPI, SHA-256
`1bbe2fe7b9de0e1acf5d72a0adbd3ff4968c72b6c9f3a7421a0642ec8dd79d0b`, byte-identical to the copy the
Wayback Machine archived from AMO on 2025-03-06. `master` will never move again.

Upstream shipped no licence of any kind, so none is claimed or restated here.

## Building

Needs **Node ≥ 20** (`web-ext` bundles undici) and `web-ext`, both under nvm. The system `node` is
18, so every build must select a newer one first — in *every* shell, since shell state does not
persist between calls:

```bash
. ~/.nvm/nvm.sh && nvm use 24
node tools/build-fork.mjs               # unsigned -> ~/tmp/*.xpi, bumps BUILD_NUMBER
node tools/build-fork.mjs --sign        # release only: AMO-signed .xpi
web-ext lint --source-dir=src           # 0 errors, 0 warnings
```

There is no build system: `src/` **is** the extension. The script only stamps the version from
`fork.properties` into `src/manifest.json` and hands the directory to `web-ext`.

**An unsigned build never leaves the PC.** Iterate unsigned — 白い熊 火狐 desktop is built with
`MOZ_REQUIRE_SIGNING` unset and installs them directly, and `about:debugging` → *Load Temporary
Add-on* on `src/` is faster still. Sign only at release: every signing run is an AMO round-trip and
burns a version number AMO will never accept again.

## Versioning

`VERSION_BASE.BUILD_NUMBER` — `1.0.1` plus a counter that every build increments. Firefox and AMO
accept nothing else there: one to four plain dot-separated integers, no zero padding, no build
metadata. `VERSION_BASE` starts one patch above upstream's `1.0` so a version of ours can never be
mistaken for one of theirs, and upstream can never move to collide with it.
