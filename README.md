<div align="center">

<img src="graphics/icon-512.png" width="128" alt="白い熊 Media">

# 白い熊 Media

**See every image and video on the page, open the one you want in its own tab, and decide there — in 白い熊 火狐, on the desktop and on Android.**

A personal fork of *Media Downloader*, a small add-on Mozilla has since removed from
addons.mozilla.org, carrying its own add-on ID and its own black-and-yellow identity.

📥 **[Latest release](https://github.com/ShiroiKuma0/shiroikuma-kako-media/releases/latest)** — a
Mozilla-signed `.xpi` that installs in any Firefox, including stock release builds.
[All releases »](https://github.com/ShiroiKuma0/shiroikuma-kako-media/releases)

</div>

## What it does

Click the toolbar icon, press **Scan for media**, and the popup lists the `src` of every `<img>` and
`<video>` on the page. Click an entry and it opens in a new tab, where the browser's own **Save
Page As** decides what happens next.

It deliberately does **not** download anything itself. Opening the media in a tab is the point: you
look at it full size first and keep it only if it is worth keeping. That is the behaviour the fork
exists to preserve, not a limitation to be fixed.

It asks for one permission, `activeTab` — granted only for the tab you are looking at, only at the
moment you click, and only until you navigate away. Nothing is sent anywhere, ever.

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
