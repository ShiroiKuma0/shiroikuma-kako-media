# Changelog

Upstream published none — its single version was uploaded once and never described — so this file
is ours alone, newest first.

## Unreleased

### 白い熊 Media

- **The build never overwrites an artefact.** `tools/build-fork.mjs` stops before packaging when
  the `.xpi` it would write already exists in `~/tmp`.
- **The changelog is `CHANGELOG-shiroikuma.md`**, its sections headed by the bare version.

## 1.0.1.21 — 2026-12-07

### 白い熊 Media

Android: the list fills the screen, previews and downloads get past a CDN that guards against
hotlinking, and one optional permission lets the add-on read what the page may only show.

Built on 1.0.1.17. The versions 1.0.1.19 and 1.0.1.20 between them were signed for testing on the
phone and not released; this version carries all of their changes.

#### Android

- **The list fills the screen.** Firefox for Android shows the add-on as a full page, and it still
  drew its 600px desktop box with two and a half rows. It now takes the full width, and the list
  runs down to the footer.
- **`allow every site`, once, for the previews a page may only show.** A picture on another site's
  server that sends no CORS headers can be displayed by a page and read by nothing in it. With the
  optional all-sites permission the add-on's script inside the page reads it — as the page's own
  request: its cookies, its Referer, and on a WireGuard tab its tunnel. A line under the status
  says which state is in force and carries the button; `withdraw` hands the permission back.
  Never asked for at install time, and never on the desktop popup.
- **Fixed: rows below the first few said `no preview`.** Previews used to be fetched for the newest
  24 rows only, and that count included the rows hidden as furniture — on a page with sixty small
  pictures the visible rows went without. A preview is now fetched when its row comes near the
  screen: a hidden row asks for nothing, a row scrolled to asks then.
- **Where the browser keeps the popup's own requests in the tab's context** (白い熊 火狐 from
  161.0.1+015), a preview the page could not read is tried by the popup itself as a last resort.
- **The footer names the tunnel**: `· WG <profile>` on a WireGuard tab.

#### Downloads

- **Fixed: downloads from a CDN that guards against hotlinking failed.** A download handed to the
  browser now names the tab's address as `Referer` — on the desktop too. A browser that refuses
  the header is asked again without it.
- **The fetch inside the page names the page as Referer as well.** A request from an injected
  script carries none by itself.

#### Under it

- Four more strings, in English and Japanese: 60 keys each.
- Proven with a test add-on in headless Firefox: with the all-sites permission an injected script
  reads a cross-origin file sent without CORS headers, even one marked
  `Cross-Origin-Resource-Policy: same-site`; without it the same fetch fails.
- The desktop popup is re-measured and unchanged:
  `chrome=167 list=433 row=173 rows=2.50 status=29 listTop=100`.
- On the phone: the full-screen layout, the tunnel name, downloads with Referer and the permission
  were seen working on a WireGuard tab; the fetch-when-near change was not yet confirmed there at
  the time of release.

## 1.0.1.17 — 2026-12-07

### 白い熊 Media

Downloads work on Android, the add-on stays inside a WireGuard tab's tunnel, the popup speaks
Japanese, and what a page embeds from another site is listed too.

A version 1.0.1.15 with the first three of these was submitted for signing and withdrawn before it
was signed; it was never released, and this version carries all of it.

#### Downloads on Android

- **Fixed: the pill sat on `saving…` for ever, on every site.** Firefox for Android accepts a
  `downloads.download` call and never answers it — GeckoView parks the request when the app
  registers no download delegate, and the browser registers none. No file, no error.
- **A file is now fetched inside the page and saved through a link there** (`src/page.js`), the
  way a streamed video already was. It needs no new permission.
- **The downloads API is the last resort on Android**, tried only when the page may not read the
  file — another origin whose server sends no CORS headers.
- **That last resort gets twelve seconds.** After that the pill says `failed` and its tooltip says
  why, and it can be pressed again. An answer that arrives late still counts.
- A bulk download takes the same path, row by row. The desktop is unchanged: files go straight to
  the downloads panel as before.

#### Inside a WireGuard tab's tunnel

- **Fixed: on a WireGuard tab of 白い熊 火狐 many rows showed `no preview`.** Such a tab is a
  session context, and the browser routes by the context of each request. A request the popup made
  itself had none: it left beside the tunnel, with another cookie jar, and the CDN refused the
  stranger. It was a leak as well as a blank.
- **On Android the popup now loads no media itself.** A preview the scan cannot snapshot — a
  canvas tainted by cross-origin media — is fetched by the page, through the tab's tunnel and with
  its cookies and Referer, and shrunk there.
- **The thumbnail opens its full-size tab from the page**, not from the popup. A window a page
  opens stays in its opener's context; a tab the popup opened was a plain one.
- **A download is the page's own request**, for the same reason.
- **What no page can read stays unread.** A file on another origin without CORS headers shows
  `no preview` rather than being fetched in the open.
- **The browser can lift this for ordinary tabs.** The add-on reads `kakoWg` from the tab — empty
  on an ordinary tab, the profile's name on a WireGuard tab — and, where the key exists, lets an
  ordinary tab's popup load previews itself again. A browser without the key is treated as if
  every tab were a WireGuard tab.
- The fetch asks with the page's cookies first and anonymously second: a CDN that answers
  `Access-Control-Allow-Origin: *` refuses the first by rule.

#### English and Japanese

- **Every string of the popup is translated** — pills, counts, the status line, the follow bar,
  tooltips and failure reasons: 56 keys in `_locales/en` and `_locales/ja`, following the
  browser's language. The add-on's description in the add-ons manager is translated too.
- `stream.js` runs in the page and cannot translate, so its two own errors travel as codes and are
  worded by the popup.

#### Embedded from elsewhere

- **A frame from another site gets a row of its own.** A film that plays in a YouTube or Vimeo
  player is not in the page — it is that site's document in a frame, and the scan found no
  `<video>` to list. An `<iframe>`, `<embed>` or `<object>` pointing at another host now shows as a
  row marked `embedded`, in page order with everything else.
- **The row says what the page says about it**: the site, the description the page gave the frame
  (`title` or `aria-label`), and the address. Without a description the address takes its place.
- **`open` takes you to the real page.** The embed address of YouTube, Vimeo and Dailymotion is
  turned into the ordinary page behind it — the watch page, not the bare player. The pill and the
  preview box both open it in a tab of its own.
- **Listed and opened, never fetched.** Only the address the page itself wrote is read. The frame
  is not entered, nothing is requested from its site, no permission is added, and the tick box of
  such a row is disabled: there is no file to take.
- **Adverts and trackers stay out of the way.** A frame under 160px either way is furniture, hidden
  with the small pictures until `show all`.
- **The status line counts them**: `4 items · 3 embedded · 2 hidden, newest first`. No button was
  added.
- On Android `open` goes through `tabs.create` where the browser keeps the new tab in the context
  of the tab underneath (白い熊 火狐 from 161.0.1+015), and through the page otherwise.
- A player that a page inserts only once its own play button is pressed is listed from then on.

#### Under it

- 56 strings in each language.
- The geometry is re-measured in both languages and unchanged:
  `chrome=167 list=433 row=173 rows=2.50 status=29 listTop=100`. `LOCALE=ja tools/measure/run.sh`
  measures the Japanese popup.
- Not yet confirmed on the phone at the time of release: the Android paths were exercised in a
  simulation in headless Firefox, with an Android user agent and a downloads API that never
  answers.

## 1.0.1.13 — 2026-08-25

### 白い熊 Media

Two things you could not do before: take more than one file at a time, and keep the list up while
you browse the page underneath it.

#### Take several at once

- **A tick box leads every row.** Tick as many as you like and the status line becomes
  `3 of 12 selected · all · download 3`, which fetches the lot in one press. An **all** button
  ticks or clears everything on screen in one go.
- It is a **column of its own**, not a badge over the thumbnail — the thumbnail is a link with its
  own job. Three actions per row, kept deliberately apart: the thumbnail opens the media full size,
  the pill takes that one file, the tick box takes it among others.
- **A row with no file behind it has its box disabled**, so the count can never promise more than
  it can deliver.
- **Ordinary files go straight to the downloads panel**; a streamed video joins the stitcher's
  queue and is rebuilt in its turn. Each row is unticked as it is dispatched, so the button counts
  down to what is left.
- **Fixed on the way: two `save stream` pills pressed together used to lose one, silently.**
  `stream.js` keeps its job in a single global and `start()` returns without a word when another is
  already running. Every stream save now goes through a queue — which is also the only way a bulk
  download could include streamed video at all.

#### The list can stay open

- **A `keep open` tick at the top left** hands the list to a window of its own. Firefox destroys a
  popup the instant the window loses focus, which makes it a poor thing to consult while you are
  looking at a page; this one stays up.
- **It re-scans every 1.5 seconds and merges what it finds in at the top**, so scrolling a feed
  fills the list as new pictures load — no scan button, and nothing to press.
- **The scan now skips what is already listed.** Re-snapshotting two dozen canvases twice a second
  would have cost real CPU for no new information; a steady-state tick is a DOM walk and nothing
  else.
- **Arrivals do not shove what you are reading.** The scroll is anchored to the first row already
  on screen, so new rows above it move the scrollbar and nothing else.
- **The list resets when the tab moves to another page**, rather than silting up with media from
  somewhere you are no longer looking. It keeps at most 200 rows.

#### Following, and the permission it costs

- **`<all_urls>` is declared optional and is never required.** Installing asks for exactly what it
  always did: `activeTab` and `downloads`.
- **Only the `follow every site` button inside the standing window requests it**, at the moment it
  is pressed. It lives there rather than in the popup for a concrete reason: a load handler is not
  a user gesture, so the prompt cannot be raised on its own, and raising it from the popup would
  mean the doorhanger destroying the very page waiting on the answer. Unticking `keep open` hands
  the access back.
- **Declined, the window still works.** `activeTab` is granted to the extension rather than to the
  page that asked for it, so it travels to the detached window and holds until the tab navigates.
  A feed that appends as you scroll keeps updating; a navigation is what breaks it.
- **A stale list says so.** When the tab moves out of reach the bar says as much instead of leaving
  the previous page's media looking current, and the list is kept rather than blanked — it is still
  the last true answer.
- **Desktop only.** Firefox for Android has no second window, so the tick is not offered there. No
  WebExtension API grants always-on-top either, so against a maximised browser the window sits
  behind it.

#### Under it

- **`#status` is pinned at 29px** now that it carries the bulk bar, so nothing put in it can ever
  push the list down again. The geometry is unchanged and re-measured:
  `chrome=167 list=433 row=173 rows=2.50`.
- **`tools/measure/`** is the harness that proves it — it renders the real `src/` in headless
  Firefox behind a stubbed `chrome` API and prints the numbers onto the screenshot. It moved out of
  gitignored scratch because CLAUDE.md now tells future sessions to run it.
- **The AMO approval timeout is an hour**, up from half of one. Approval has repeatedly taken about
  forty minutes; waiting costs nothing, and giving up early spends a version number AMO will never
  accept again.
- **`hidden` now actually hides.** `#controls { display: flex }` outranked the UA sheet's
  `[hidden] { display: none }`, so on a page that could not be scanned the sort buttons showed
  anyway.

## 1.0.1.11 — 2026-08-22

### 白い熊 Media

#### Streamed video can be saved

A video delivered by MSE or HLS never gives the browser a file: the page fetches hundreds of
segments, stitches them in JavaScript and hands the element a `blob:` URL that means nothing
outside that page. Those rows used to be dead.

- **The real source is recovered from resource timing.** The manifest behind a stream was an
  ordinary network request, and `performance.getEntriesByType("resource")` lists every one — so
  `.m3u8` and `.mpd` URLs are found with **no new permission**, no `webRequest`, no background
  page. The row shows the manifest instead of the meaningless `blob:`.
- **A `save stream` pill rebuilds the file**, in the page rather than in the popup. That is what
  makes it work at all: the segments sit on a CDN that answers the page's origin and refuses a
  `moz-extension://` one, so the same fetch succeeds from there and fails from here. It also means
  the download survives the popup closing, which it does the moment the window loses focus.
- Handles plain HLS, **AES-128** (decrypted with Web Crypto, IV from the tag or the media sequence
  number), **byte-range** segments, and an fMP4 `#EXT-X-MAP` init segment. A master playlist
  resolves to its **fattest** rendition, matching the rule the rest of the popup follows.
- A server that ignores `Range` and answers `200` with the whole file is detected and the slice
  taken locally — otherwise the output would be silently corrupt and oversized.
- The pill reports progress as a percentage as segments arrive.
- **Not covered:** DASH is recognised and shown but not stitched, and DRM is out of reach.

#### The page's own furniture is out of the way

- Placeholder SVGs (`data:image/svg+xml`, the grey box drawn while a real image loads) and anything
  under 160×160 (avatars, sprites, tracking pixels) are marked as furniture and hidden.
- **Nothing is discarded** — a `show all` button beside `largest` brings them back, and the status
  line always says how many are hidden. On a message page this turned 20 rows into 3.

## 1.0.1.9 — 2026-08-22

### 白い熊 Media

The first release, built on *Media Downloader* 1.0 (the last and only version of it, uploaded to
AMO 2024-12-15 and since disabled by Mozilla).

#### Identity

- Add-on ID `media@shiroikuma`, permanently ours, so this installs beside the original rather than
  replacing it.
- Named **白い熊 Media**, author 白い熊, `homepage_url` and a popup footer link pointing at this
  repository. Upstream carried no links of any kind.
- The popup prints its own running version in the footer.

#### Detection — it finds what upstream could not

- **`srcset` candidates.** An `<img>` advertising 400w / 800w / 2400w handed back the 400w
  thumbnail the layout asked for. The widest `w` now wins, then the densest `x`.
- **`<picture>` sources.** Only the inner `<img>` fallback was read, so an AVIF or WebP offered by
  a `<source>` was invisible and the JPEG of last resort was taken instead.
- **`<source>` children of `<video>`**, consulted before the element's own `src` — which on a
  streamed video is a worthless `blob:`.
- **Players that hide their file.** A lazy player leaves `src` null, `currentSrc` empty and its
  `<source>` children with **no `src` at all** until playback starts, hanging the real file on a
  download link beside the player. Such videos were dropped outright; the scan now walks up to
  four containers collecting links with a video extension.
- **The best rendition, not the first.** Players list `<source>` children worst-first — 240, then
  720, then original — and download menus do the same, so first-match reliably picked the *worst*
  copy. Candidates are ranked by filename: `source`/`original` beats a numbered rendition, which
  beats an unlabelled URL, which beats a `blob:`. Only the basename is read and the query stripped
  first, so a signed `Policy=` blob containing "1080p" cannot pose as a resolution; `1080p60`
  ranks 1080 and a two-digit `60p` frame rate is ignored.
- **An `<img>` wrapped in a link to an image** offers that link — usually its own full-size copy.
- **Relative URLs** resolve against `document.baseURI`; previously they could not be opened at all.
- Duplicate URLs collapse to one row.

#### Thumbnails and downloads

- Every row is a **121 px preview** with a **download** pill under it; the thumbnail itself opens
  the media full size in a new tab.
- Previews are captured **in the page** by drawing each element to a canvas: no second request, no
  hotlink check to fail, and for a video the frame that was on screen. A tainted canvas falls back
  to loading the URL, then to the video's poster, then to a placeholder. Capped at the newest 24.
- The `downloads` permission is added — `<a download>` is honoured only same-origin, so nothing
  else can save a CDN-hosted file. Filenames come from the URL basename, sanitised.
- A `blob:`-only video shows a disabled **no file** pill: that URL belongs to the page's origin and
  there is nothing behind it to fetch.

#### Interface

- **Scans on open.** Upstream opened to a *Scan for Media* button and did nothing until pressed.
- **Newest first.** Upstream listed media in document order, putting whatever loaded last at the
  bottom — the wrong end.
- A **largest** button re-sorts by pixel area, biggest first, and back again. Rows are moved rather
  than rebuilt, so a pill already reading "saved" keeps saying it.
- The status line counts videos apart from the total.
- Beside each thumbnail: kind and dimensions in full yellow, then the origin, the whole filename
  after a `.../` wrapped over as many lines as it needs, and as much of the query tail as fits.
- Row height is derived, not chosen — 433 px of list ÷ 173 px per row = **2.50 rows**, so the third
  is cut exactly in half and the list reads as scrollable without a scrollbar arguing the point.
- A modal `alert()` on an empty page is replaced by an inline line, and a privileged page
  (`about:*`, `view-source:`) reports instead of throwing.

#### Theming

- Pure yellow `#FFFF00` on black throughout, replacing upstream's grey-on-off-white sheet outright
  rather than overriding it. `color-scheme: dark` so controls and the scrollbar match.
- A black-and-yellow icon in seven sizes, measured off upstream's 48×48 raster — too small and too
  gradient-heavy for potrace — and drawn as an open 4-unit line. Upstream shipped one 48 px PNG.

#### Packaging

- `browser_specific_settings.gecko_android` declared, so the popup opens from the toolbar on
  Android as it does on the desktop.
- `data_collection_permissions: {required: ["none"]}` — the add-on collects nothing.
- Upstream's `host_permissions` removed: a manifest v3 key sitting in a v2 manifest, so it never
  granted anything and no code referenced it.
- `web-ext lint` clean: 0 errors, 0 warnings, 0 notices.
