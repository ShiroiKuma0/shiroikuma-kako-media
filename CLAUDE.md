# CLAUDE.md — 白い熊 Media (`media@shiroikuma`)

Guidance for Claude Code in this repository. It captures the fork's facts so a fresh session can
pick up where the last one left off.

## Project

**白い熊 Media** — 白い熊's fork of *Media Downloader*, a small add-on that lists the images and
videos on a page, for **白い熊 火狐** (`~/git/shiroikuma-kako`, Firefox 154) on desktop and Android.
A WebExtension: **manifest v2**, one popup, no background page, no content script, no build system.

## ⚠ There is no upstream

This is the one thing that makes this repo unlike its sisters. *Media Downloader* was uploaded to
AMO once by user **QQ88** (account `18668502`) on 2024-12-15, signed 2024-12-16 as **1.0**, and
never touched again. It shipped no homepage, no support URL, no source, no licence, and GitHub has
no copy of its code. Mozilla has since **disabled** it — listing, download and author account all
404, and the AMO API answers `is_disabled_by_mozilla: true`. It is *not* blocklisted, so installed
copies still run.

So: **there is no `upstream` remote, no rebase, no sync** — the global “up” says so and ends. `master`
holds the add-on unpacked verbatim from the last surviving artefact and will never move again.

| Ref          | Role                                                                                | Update mode                                     |
| ------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------- |
| `origin`     | `git@github.com:ShiroiKuma0/shiroikuma-kako-media.git` — our fork, push here        | `git push`, through the global “c”             |
| `master`     | one commit: upstream 1.0 unpacked verbatim. **Frozen. Never develop here**          | never                                           |
| **`custom`** | **all fork work.** This is the working branch and GitHub's default branch           | ordinary commits, no rebasing                   |

Because `custom` never rebases, `git push origin custom` is a plain fast-forward — the
`--force-with-lease` the sister forks need does not apply here.

**Sync, commit and release are the global skills “up”, “c”, “p”**, with this repository's facts in
the sheet `~/.claude/skills/up/repos/shiroikuma-kako-media.md`.

The provenance, if it is ever questioned: the base XPI is SHA-256
`1bbe2fe7b9de0e1acf5d72a0adbd3ff4968c72b6c9f3a7421a0642ec8dd79d0b`, byte-identical to the copy the
Wayback Machine archived from AMO on 2025-03-06, and still installed in the Firefox profile at
`~/.mozilla/firefox/sma9qfyj.default-release/extensions/{02743a32-3e89-430c-93f6-8b3f123853dc}.xpi`.

## Layout

`src/` **is** the extension — web-ext packs that directory as-is. Everything else is ours:

| Path                     | What                                                                    |
| ------------------------ | ----------------------------------------------------------------------- |
| `src/manifest.json`      | the real manifest; the build stamps `version` into it                   |
| `src/popup.html/.js/.css`| the popup                                                               |
| `src/stream.js`          | the HLS stitcher, injected **into the page** (see below)                |
| `src/page.js`            | fetches previews and whole files **in the page** (see below)            |
| `src/_locales/{en,ja}/`  | every string the popup shows; the two key sets must be identical        |
| `src/icons/icon*.png`    | generated — never hand-edit                                             |
| `graphics/icon.svg`      | the icon master, with every coordinate's provenance in its header       |
| `graphics/make-icons.py` | regenerates `src/icons/` and `graphics/icon-512.png`. Needs `rsvg-convert` |
| `tools/build-fork.mjs`   | the only build entry point                                              |
| `tools/measure/`         | headless-Firefox harness that proves the 2.50-row geometry still holds  |
| `fork.properties`        | `UPSTREAM_VERSION`, `VERSION_BASE`, `BUILD_NUMBER`                      |
| `amo.properties`         | AMO API key pair (**gitignored**)                                       |

## Our customizations

| What                    | Value                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------- |
| Add-on ID               | `media@shiroikuma`                                                                 |
| Name, author, homepage  | 白い熊 Media, 白い熊, this repo                                                     |
| Icon                    | measured black-yellow outline, 7 assets, from `graphics/icon.svg`                  |
| Paint                   | popup repainted black ground / yellow ink, `color-scheme: dark`                    |
| Android                 | `gecko_android.strict_min_version` declared so the toolbar popup works on Android  |
| Data collection         | `data_collection_permissions: {required: ["none"]}`; min versions 140 / 142        |
| Removed                 | upstream's `host_permissions` — an MV3 key in an MV2 manifest, always inert        |
| Permissions             | `activeTab` + `downloads` (the pill; `<a download>` is same-origin only)           |
| Optional permission     | `<all_urls>`, never required — only the standing window asks, only when told to    |
| Behaviour               | scans on open, newest first, 137px thumbnails + download pill (see below)          |
| Multi-select            | a tick box per row; `all` / `download N` in the status line                        |
| Standing window         | `keep open` detaches the list into a window of its own, which follows the tab      |

## Behaviour that must not be "fixed"

**Only `<img>` and `<video>` are collected.** That is wanted, and it is a scope boundary: widen the
*detection* — more ways of finding the URL an element really offers — never the *scope*. No CSS
background images, no `<audio>`, no network sniffing.

**Embedded frames are listed and opened — never fetched, never downloaded** (白い熊, 2026-12-07).
The one widening of that scope, asked for after a Guardian page whose film was a YouTube player
showed nothing at all: without a row there is no telling that a video is embedded. An `<iframe>`,
`<embed>` or `<object>` pointing at another host becomes a row of kind `embed`: the page's own
description of it (`title` / `aria-label`), an **open** pill and a disabled tick box. The scan
reads only the address the page itself wrote; it does not enter the frame, and needs no
permission for it. `pageOf` turns the embed address of YouTube, Vimeo and Dailymotion into the
ordinary page behind it, because a bare `/embed/` URL shows a player and nothing else. A frame
under 160px either way — adverts, consent boxes, trackers — is furniture, hidden like the small
pictures. Rows in the same list and a count in the status line, **no button**: 白い熊 chose that
over a third pill, which does not fit beside the title. Do not fetch a thumbnail for such a row
from the foreign site, and do not try to download from it.

**Newest first, and no button.** The popup scans on open and reverses the list. Both are explicit
requirements: 白い熊 does not want to press anything, and does not want to scroll to reach what was
just on screen. Do not reintroduce a scan button or restore document order.

**The thumbnail opens full size; the pill downloads; the tick box selects.** Three distinct
actions per row, each chosen deliberately — the thumbnail is the look-closer path for when 137px is
not enough to judge by, the pill is *this file, now*, the tick box is *this file among others,
shortly*. Do not collapse any of them into another; in particular do not make the tick box imply a
download, or the pill imply a selection.

**Nothing may grow the chrome or the row.** The 2.50-row figure depends on the chrome staying
**167px** and a row staying **173px**. That is why `#controls` and `#persist` are absolutely
positioned in the two empty corners beside the centred title, and why `#status` now carries a
**pinned 29px height**: it holds the bulk-download bar, and anything in there taller than 29px
would push the list down and invalidate the whole derivation. That is also why the status line's
buttons are flatter than the pills in `#controls` — they have 29px to fit inside, and `font:
inherit` in the shared paint rule resets `line-height`, so they carry an explicit height instead.

**Re-measure after touching any of it.** `tools/measure/run.sh` renders the real
`src/popup.html` and `src/popup.js` in headless Firefox behind a stubbed `chrome`, and prints
`chrome=167 list=433 row=173 rows=2.50 status=29 listTop=100` onto the screenshot (`LOCALE=ja` for
the Japanese strings). It ticks two
rows first, because a status line carrying the bulk bar is the tallest that line ever gets.

**The tick box is a leading column, not an overlay.** 18px plus the 12px gap, taken off the URL
column, which had it to spare — and shorter than the shot column beside it, so it adds nothing to
the row height. Laying it over the thumbnail would win those 30px back but put a control on top of
a link that has its own job.

**The standing window is not the popup, and none of this arithmetic applies there.** Firefox's
600px cap is a property of a popup; `popup.html?standing=1` is an ordinary window, so
`html.standing` lets the list take whatever height it has (`max-height: none`) and the body go
fluid. Do not try to make the 2.50-row figure mean something there.

**`--dim` is not a text colour.** `#666600` is the sister modules' switched-off tone, about 3.5:1 on
black. It is for borders and disabled controls. Secondary *text* uses `--muted` (`#BFBF00`). 白い熊
called the original unreadable, and it was.

**Never take the first candidate for a video — rank them.** Players list `<source>` children
worst-first (`label=240`, `720`, `original selected`) and download menus do the same, so "first
match" reliably picks the worst copy. `rank()` scores the basename: `source`/`original` = 1000000,
a 3-4 digit `NNNp` marker = that number, unlabelled = 0, `blob:` = -1.

**Largest, never the rendition the player is set to — settled 2026-08-22.** These players let you
pick a resolution, so "biggest available" and "currently selected" are different answers. 白い熊
chose **biggest**: you watch at 720p to save bandwidth but you keep the source file. Do not switch
to the `selected` attribute or a `label`-matched download link; the question was asked and closed.

**`<all_urls>` is optional, and stays optional.** A fresh install still asks for `activeTab` and
`downloads` and nothing else — the README's two-permission story is intact. The origin permission
is declared under `optional_permissions` and requested by the **`follow every site` button inside
the standing window**, never at install time and never from the popup. It lives there for a
concrete reason: a load handler is not a user gesture, so the prompt cannot be raised
automatically, and raising it from the popup would mean the doorhanger destroying the very page
waiting on the answer. Do not promote it to `permissions`, and do not move the request into the
popup.

**On Android the same permission is asked for by the popup, and there it means something else**
(白い熊, 2026-12-08, after loyalfans' CDN refused both the popup's own `<img>` and the browser's
download). The popup is a full page there, so a prompt does not destroy it, and there is no
standing window to ask from. Holding `<all_urls>` lets `page.js` — the add-on's script inside the
page — read a file on another origin that sends no CORS headers, as the page's own request: the
tab's tunnel, cookies, and Referer. Proven in headless Firefox with a real extension: with the
permission the fetch succeeds even against `Cross-Origin-Resource-Policy: same-site`, without it
it is a NetworkError. The `#follow` bar carries it on Android (`readsSome` / `readEvery` /
`readsEvery` / `stopReading`); with it granted `direct` is false, so the page is asked first on
every tab. Still never at install time, and still never from the desktop popup.

Without it the standing window still works. `activeTab` is granted to the **extension** for that
tab, not to the page that asked for it, so it travels to the detached window and holds until the
tab navigates — a feed that appends as you scroll keeps updating, and a navigation is what breaks
it. That degraded mode is the whole of the no-permission story, and the follow bar says which of
the two is in force.

**Streams are stitched one at a time, through a queue.** `stream.js` keeps its job in a single
global and `start()` returns **silently** when another is already running, so two `save stream`
pills pressed together used to lose one without saying so. Every stream save now goes through
`streamQueue`, which is also what lets a bulk download include streamed videos at all. Do not call
`__skMedia.start` straight from a click handler again.

**A `<video>` often knows nothing about its own URL.** Video.js and friends leave `src` null and
their `<source>` children src-less until play is pressed, with the real file on an `<a href>`
beside the player — that was the case 白い熊 hit, where both videos vanished entirely. `linkNear`
walks up four containers for a link with a video extension. Do not "simplify" it away.

**The filename is never elided.** `.path .head` is the only part that shrinks (`flex: 0 1 auto`);
`.path .name` is `flex: 0 0 auto`. Giving the name any shrink factor truncates the extension, which
is the one thing the line exists to show. `text-align: right` on the head does nothing about the
character-boundary gap before the name, and `direction: rtl` closes it only by discarding the
domain — both were tried.

**121px is a derived number, not a taste.** Firefox caps a popup at 600px; chrome takes 167, so the
list gets 433, and a row is the thumbnail plus 52px of furniture. 121 makes a row 173px and
433 / 173 = 2.50 — the third row cut exactly in half, which is what tells 白い熊 the list scrolls.
`--thumb-h` in `src/popup.css` carries it and the README holds the table. **Any font-size change
moves the chrome and invalidates it** — re-solve as `(600 - chrome) / 2.5 - 52` and re-measure.

## `src/stream.js` runs in the page, on purpose

Segments live on a CDN that answers the page's origin and refuses `moz-extension://`, so a fetch
from the popup is blocked by CORS while the identical fetch from the page succeeds — the page has
been making it all along. Running there also means the download outlives the popup, which closes
the instant the window loses focus. It is injected with `executeScript({file})` rather than as a
code string, so unlike the scan snippet in `popup.js` it **can** use ordinary regular expressions.

The manifest is found through `performance.getEntriesByType("resource")` — every URL the page has
fetched, available under plain `activeTab`. Do not reach for `webRequest` and a background page;
this needs neither.

Covered: plain and AES-128 HLS, byte ranges, `#EXT-X-MAP`, master-playlist rendition choice (the
fattest, matching the rule everywhere else). A server answering `200` to a `Range` request is
detected and sliced locally — without that guard the output is silently corrupt. Not covered: DASH
stitching, DRM.

## `src/page.js` — on Android the popup asks the network for nothing itself

Two facts about 白い熊 火狐 on Android, both read from its source on 2026-12-07:

- **`downloads.download` is accepted and never answered.** GeckoView parks the request when the app
  registers no `WebExtension.DownloadDelegate`, and Fenix registers none — no id, no error, a pill
  stuck on "saving…" on every site. The Kako chat was asked to add the delegate.
- **A request the popup makes is not the tab's.** A WireGuard tab is a session context
  (`kako-wg:<profile>`), and the proxy filter routes by the channel's context alone. The popup's
  session has none, so an `<img>` of its own, and a tab opened by its own `target="_blank"` link,
  go out **beside the tunnel** with another cookie jar. That is a leak, and it is also why such a
  tab showed "no preview" for item after item: the CDN refused the stranger.

So on Android everything is fetched **inside the page** by `page.js`, where it carries the tab's
context, cookies and Referer:

- **Previews**: the scan's canvas snapshot first; where the canvas is tainted, `page.js` fetches the
  image (CORS) and shrinks it. No answer means "no preview" — never a load from the popup.
- **Downloads**: `page.js` fetches the file and clicks a `blob:` link. Only when the page may not
  read it (another origin, no CORS headers) is the downloads API tried, with a 12 s timeout
  (`API_TIMEOUT`) so that silence reads "failed". On Android the API is the **last** resort, never
  the first.
- **The thumbnail** is opened by `window.open` in the page, not by the popup's link.

`direct` and `safeLinks` in `popup.js` hold this. They are `true` on the desktop and are relaxed on
Android only by what the browser itself says: `tabs.Tab.kakoWg` — `""` on an ordinary tab, the
profile name on a WireGuard tab (agreed with the Kako chat 2026-12-07; in the browser from
161.0.1+015, unverified on a device when this was written). The key being present at all is the
browser's promise that what the popup opens stays in the context of the tab underneath: from that
build the popup's own session carries the selected WireGuard tab's context, a `target="_blank"`
link loads inside the popup view, and `tabs.create` makes a tab of the same profile. The same
build answers `downloads.download` — GET and http/https only, the promise resolving at "started",
no page cookies — through the tab's tunnel. **No key means assume the worst.** Do not put a
popup-side load back on Android "because it worked on ordinary tabs".

What nothing in a page can do: read a cross-origin file whose server sends no CORS headers. Those
previews stay empty on a WireGuard tab, and those downloads depend on the browser's delegate.

**A fetch from an injected script sends no Referer by itself** — measured, not assumed — so
`page.js` names `location.href` as `referrer`, and `saveByApi` hands the page's address to
`downloads.download` as a `Referer` header (the one such header Firefox lets an add-on set; a
refusal is retried without it). A CDN guarding against hotlinking answers nothing else.

`fetch` tries `credentials: "include"` first and `"omit"` second, in that order on purpose: the
first is the request the page itself made, and a CDN answering `Access-Control-Allow-Origin: *`
refuses exactly that one by rule.

## Strings

Every string the popup shows is a key in `src/_locales/en/messages.json` and
`src/_locales/ja/messages.json`, read through `t()`; `popup.html` names its keys in `data-i18n` /
`data-i18n-title`. A string added in one file and not the other is a build that is not done.
`stream.js` and `page.js` run in the page and cannot translate, so `stream.js` names its own two
errors by code (`STREAM_ERRORS`). Measure both languages — `LOCALE=ja tools/measure/run.sh popup` —
the gates hold in both, and the Japanese controls sit 4px clear of the title, so a longer word
there needs a look.

## Open threads

0. **The standing window cannot be on top, and does not exist on Android.** No WebExtension API
   offers always-on-top, so against a maximised browser it sits behind. A sidebar would be docked
   and always visible, but Firefox for Android has neither sidebars nor a second window, and this
   add-on targets Android too — `CAN_DETACH` in `popup.js` hides the tick there rather than
   offering a button that cannot work.
1. **DASH (`.mpd`) is found but not stitched.** A `<video>` with only a `blob:` src — MSE, HLS — gets
   The manifest is surfaced on the row, but only HLS is rebuilt. A DASH parser is a separate
   piece of work; the pill stays disabled for it.
2. **"Newest" is document order reversed, not click order.** `querySelectorAll` walks the DOM, so
   reversing surfaces whatever sits *last in the document* — the right answer for a feed that
   appends as it scrolls, but not necessarily the item 白い熊 clicked if that item was mid-page.
   Pinning the genuinely-clicked element needs a content script recording it before the popup
   opens; not built, not asked for.
3. **Nothing filters tracking pixels.** 1x1 GIFs and sprite icons take a row each. A minimum-size
   filter was considered and left out: 白い熊's complaint was that media went *missing*, and a
   filter is the wrong direction to move without being asked.
4. **`object-fit: contain`, not `cover`.** The whole frame is shown and odd aspect ratios get bars.
   Chosen so a crop cannot hide the thing being judged; one line in `popup.css` flips it.

## Building

Needs **Node ≥ 20** — `web-ext` bundles undici, and on the system Node 18 `build` works but `lint`
and `sign` die with `File is not defined`. `tools/build-fork.mjs` refuses to run below 20.

```bash
. ~/.nvm/nvm.sh && nvm use 24          # in every shell; shell state does not persist
node tools/build-fork.mjs              # unsigned -> ~/tmp/*.xpi, bumps BUILD_NUMBER
node tools/build-fork.mjs --sign       # release only
web-ext lint --source-dir=src          # must stay 0/0/0
```

**An unsigned build never leaves the PC** — only a signed `.xpi` is delivered to the phone (global
rule: `~/.claude/CLAUDE.md`). **Iterate unsigned**; sign only at release.

## Versioning

`VERSION_BASE.BUILD_NUMBER` → `1.0.1.<N>`. Upstream's `1.0` spends only two of the four components
Firefox allows, so the family's `<P*100+N>` rule for four-component upstreams **cannot ever apply
here**. `VERSION_BASE` sits one patch above upstream's so the two can never be confused, and
upstream can never move to collide with it.

`BUILD_NUMBER` is bumped by every build and never reused. The same string is the manifest version,
the git tag, the release title and the `.xpi` filename. Output is
`~/tmp/shiroikuma-kako-media_<version>.xpi` when **signed** and `…_<version>-unsigned.xpi` when not,
so the plain name always means "signed, installable anywhere" and the two can never overwrite each
other.

## Signing

Through **addons.mozilla.org**, `--channel=unlisted`: Mozilla signs the `.xpi` and it installs in
any Firefox, including stock release builds, without being published or reviewed.

- Credentials are **per AMO account and shared by every extension fork** — `amo.properties`
  (`AMO_JWT_ISSUER` / `AMO_JWT_SECRET`), gitignored, mirroring `keystore.properties` in the Android
  forks. Master record: `~/〇/[666] 私資料/[666][27] 暗号/firefox-amo-api-keys.org`, which also
  holds the "Extension IDs we own" table — `media@shiroikuma` is recorded there.
- **Never generate a new key pair** — it invalidates the existing one for every other extension.
- **Never echo the credentials** into the chat, a log, or a process listing. `build-fork.mjs`
  passes them through the environment for exactly that reason.
- Bump the version on every upload; AMO rejects a version it has already seen.
- Expect slowness: on the sister forks AMO's *approval* — which is what produces the signature —
  has taken about 40 minutes, which is why `--approval-timeout` is a full hour.

## HARD RULES

- **Never `git commit --amend` on published history.**
- **No Claude/Anthropic attribution** in commits, PRs, the README, the changelog or release notes.
  End commit messages at the last line of the body. (Global rule: `~/.claude/CLAUDE.md`.)
- **`~/git` is outside the sandbox's write allowlist.** Reads work sandboxed; every write, build and
  git command in this repo needs `dangerouslyDisableSandbox: true`.
- **Never delete or overwrite a build in `~/tmp`** — not even a superseded unsigned one.
