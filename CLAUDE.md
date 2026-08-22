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

So: **there is no `upstream` remote, no rebase, no `/upstream-new-version`, no sync.** `master`
holds the add-on unpacked verbatim from the last surviving artefact and will never move again.

| Ref          | Role                                                                                | Update mode                                     |
| ------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------- |
| `origin`     | `git@github.com:ShiroiKuma0/shiroikuma-kako-media.git` — our fork, push here        | `git push` (only on 白い熊's explicit go-ahead) |
| `master`     | one commit: upstream 1.0 unpacked verbatim. **Frozen. Never develop here**          | never                                           |
| **`custom`** | **all fork work.** This is the working branch and GitHub's default branch           | ordinary commits, no rebasing                   |

Because `custom` never rebases, `git push origin custom` is a plain fast-forward — the
`--force-with-lease` the sister forks need does not apply here.

The provenance, if it is ever questioned: the base XPI is SHA-256
`1bbe2fe7b9de0e1acf5d72a0adbd3ff4968c72b6c9f3a7421a0642ec8dd79d0b`, byte-identical to the copy the
Wayback Machine archived from AMO on 2025-03-06, and still installed in the Firefox profile at
`~/.mozilla/firefox/sma9qfyj.default-release/extensions/{02743a32-3e89-430c-93f6-8b3f123853dc}.xpi`.

## Layout

`src/` **is** the extension — web-ext packs that directory as-is. Everything else is ours:

| Path                     | What                                                                    |
| ------------------------ | ----------------------------------------------------------------------- |
| `src/manifest.json`      | the real manifest; the build stamps `version` into it                   |
| `src/popup.html/.js/.css`| the whole add-on                                                        |
| `src/icons/icon*.png`    | generated — never hand-edit                                             |
| `graphics/icon.svg`      | the icon master, with every coordinate's provenance in its header       |
| `graphics/make-icons.py` | regenerates `src/icons/` and `graphics/icon-512.png`. Needs `rsvg-convert` |
| `tools/build-fork.mjs`   | the only build entry point                                              |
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
| Behaviour               | scans on open, newest first; no button, no alert (see below)                       |

## Behaviour that must not be "fixed"

**Clicking a result opens the media in a new tab; it does not download.** Upstream's `<a download>`
hint is ignored cross-origin, and 白い熊 wants exactly that: look at it full size, then decide.
This is the point of the add-on, not a bug. Do not add the `downloads` permission or a save button
unless 白い熊 asks for one.

**Only `<img>` and `<video>` are collected.** That is also wanted. The open work is that some videos
are *missed* — widen the detection, do not widen the scope.

**Newest first, and no button.** The popup scans on open and reverses the list. Both are explicit
requirements: 白い熊 does not want to press anything, and does not want to scroll to reach what was
just on screen. Do not reintroduce a scan button or restore document order.

## Open threads

1. **Some videos are missed.** Only `el.src || el.currentSrc` is read, so `<source>` children,
   `srcset`, and anything fed by blob/HLS never appear. This is the next piece of work.
2. **"Newest" is document order reversed, not click order.** `querySelectorAll` walks the DOM, so
   reversing surfaces whatever sits *last in the document* — which is the right answer for a feed
   that appends as it scrolls, but not necessarily the item 白い熊 actually clicked if that item
   was mid-page. Pinning the genuinely-clicked element would need a content script recording it
   before the popup opens; not built, and not asked for.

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
  has taken about 40 minutes, longer than web-ext waits even at the raised 30-minute timeout.

## HARD RULES

- **Never `git push` without 白い熊's explicit go-ahead.** Build, let them test, and push only on
  "Push".
- **Never `git commit --amend` on published history.**
- **No Claude/Anthropic attribution** in commits, PRs, the README, the changelog or release notes.
  End commit messages at the last line of the body. (Global rule: `~/.claude/CLAUDE.md`.)
- **`~/git` is outside the sandbox's write allowlist.** Reads work sandboxed; every write, build and
  git command in this repo needs `dangerouslyDisableSandbox: true`.
- **Never delete or overwrite a build in `~/tmp`** — not even a superseded unsigned one.
