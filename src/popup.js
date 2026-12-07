// The popup scans the moment it opens and shows what it found; the only things to press are the
// sort/filter pills, the per-row tick boxes and the bulk download. Everything below therefore runs
// on load rather than behind a scan button.
//
// The same page runs in two places. Opened from the toolbar it is the popup, which Firefox
// destroys the instant the window loses focus. Opened as `popup.html?standing=1` in a window of
// its own it is the STANDING window, which survives that and re-scans on a timer, so the list
// keeps up with the page underneath while you browse it.

const STANDING = new URLSearchParams(location.search).has("standing");
// How the popup recognises its own standing window among chrome.extension.getViews().
window.__skStanding = STANDING;
if (STANDING) { document.documentElement.classList.add("standing"); }

// Every string the popup shows, in the browser's language: _locales/en and _locales/ja, which
// must hold the same keys. popup.html carries the English as a fallback and names its keys in
// data-i18n / data-i18n-title.
const t = (key, ...subs) =>
  (chrome.i18n && chrome.i18n.getMessage(key, subs.map(String))) || key;
document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
document.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); });

// The user agent is Firefox's own here, and it is the only signal there is.
const ANDROID = navigator.userAgent.indexOf("Android") !== -1;

// May the popup itself ask the network for a media URL — an <img> of its own — and may it open a
// tab itself? On the desktop, yes, as it always has. On Android the tab may be a WireGuard tab of
// 白い熊 火狐, whose requests leave through its tunnel, and a request the popup makes is not the
// tab's: it has no session context, so it goes out beside the tunnel and with another cookie jar,
// and so does a tab the popup opens. There, everything is fetched inside the page instead
// (page.js), where it is the tab's own.
//
// 白い熊 火狐 says which kind of tab it is: `kakoWg` on a tabs.Tab is "" on an ordinary tab and the
// profile's name on a WireGuard tab. A browser that has the key at all also gives a tab opened
// from the popup the context of the tab underneath. No key means a browser that cannot say, and
// then the worst is assumed. Both are settled before the first scan (see the bottom of the file).
let direct = !ANDROID;
let safeLinks = !ANDROID;
// The same promise covers a load the popup makes itself: with the key present its own session
// carries the context of the tab underneath, so an <img> of its own leaves through that tab's
// tunnel. On a WireGuard tab the page is still asked first — its request has the page's cookies
// and Referer — and the popup's own load is what is left when the page may not read the file.
let ownLoads = !ANDROID;
// On Android the popup is not a popup: the browser shows it as a full page, so the 600px box and
// the 2.50-row solve mean nothing there, and the list takes the whole screen.
if (ANDROID) { document.documentElement.classList.add("android"); }

// Following a page ACROSS a navigation is the one thing activeTab cannot do: the grant is dropped
// the moment the tab loads something else. Declared optional, never required, so a fresh install
// still asks for nothing beyond activeTab and downloads — this is requested only if the standing
// window is actually told to follow.
const FOLLOW = { origins: ["<all_urls>"] };

// Injected into the page under activeTab. Returns one record per media element — not one per URL:
// a single <img> can advertise a dozen srcset candidates, and listing them all would bury the page
// in its own thumbnails. For each element we keep the *largest* URL it offers, which is the one
// worth having.
//
// `known` is every URL already on screen. The standing window re-scans every couple of seconds,
// and taking a fresh canvas snapshot of two dozen elements each time would cost real CPU for no
// new information — so anything already listed is skipped outright here, and a steady-state scan
// costs a DOM walk and nothing else.
//
// No template literal, no regex escape: this whole snippet is itself inside a template literal, so
// a backslash here would be eaten before the page ever saw it. The ${} substitution is fine — it
// happens when the string is built, long after this file was parsed.
const scanCode = (known) => `
  (() => {
    const KNOWN = new Set(${JSON.stringify(known)});

    // 2x the 182px thumb box, so the preview is sharp on a HiDPI screen.
    const BOX = 364;
    // Only the newest few are captured. A page with two hundred images would otherwise hand back
    // megabytes of data: URLs through executeScript, and nobody scrolls that far anyway.
    const CAP = 24;

    const abs = (u) => {
      if (!u) { return null; }
      try { return new URL(u, document.baseURI).href; } catch (e) { return null; }
    };

    // srcset is a comma-separated candidate list of "<url> <descriptor>". Prefer the widest w,
    // then the densest x, so what we hand back is the best copy the page knows about — which is
    // usually not the one the browser chose for the slot it had.
    const fromSrcset = (value) => {
      if (!value) { return null; }
      let best = null;
      let bestScore = -1;
      value.split(",").forEach((part) => {
        const bits = part.trim().split(" ").filter(Boolean);
        const url = bits[0];
        if (!url) { return; }
        const d = bits[1] || "";
        let score = 1;
        if (d.slice(-1) === "w") { score = parseFloat(d) || 1; }
        else if (d.slice(-1) === "x") { score = (parseFloat(d) || 1) * 1000; }
        if (score > bestScore) { bestScore = score; best = url; }
      });
      return best;
    };

    // A blob: URL belongs to the page's origin and is worthless to us, so any real URL beats
    // one — even a lower-priority candidate. Only fall back to the blob if nothing else exists.
    const first = (list) => {
      let blob = null;
      for (let i = 0; i < list.length; i++) {
        const a = abs(list[i]);
        if (!a) { continue; }
        if (a.slice(0, 5) !== "blob:") { return a; }
        if (!blob) { blob = a; }
      }
      return blob;
    };

    const VIDEO_EXT = ["mp4", "webm", "m4v", "mov", "mkv", "avi", "ogv"];
    const IMAGE_EXT = ["jpg", "jpeg", "png", "gif", "webp", "avif", "bmp"];

    // No regex: this snippet lives inside a template literal, where a backslash would be eaten.
    const extOf = (u) => {
      if (!u) { return ""; }
      const q = u.indexOf("?");
      const bare = q === -1 ? u : u.slice(0, q);
      const dot = bare.lastIndexOf(".");
      const slash = bare.lastIndexOf("/");
      return dot > slash ? bare.slice(dot + 1).toLowerCase() : "";
    };

    // A Video.js player — and every other lazy one — leaves its <source> elements with no src
    // until playback starts, and hangs the real files on download links beside the player. The
    // element itself therefore knows nothing. Walk up a few containers collecting those links —
    // all of them, because the menu usually offers one per quality and the caller wants the best.
    const linksNear = (el, wanted) => {
      const out = [];
      let node = el;
      for (let up = 0; up < 4; up++) {
        node = node.parentElement;
        if (!node) { break; }
        const links = node.querySelectorAll("a[href]");
        for (let i = 0; i < links.length; i++) {
          const href = links[i].getAttribute("href");
          if (href && wanted.indexOf(extOf(href)) !== -1 && out.indexOf(href) === -1) {
            out.push(href);
          }
        }
        if (out.length) { break; }
      }
      return out;
    };

    // How good a rendition a URL names, judged by its filename. A player lists its <source>
    // children worst-first — label=240, then 720, then original — and a download menu does the
    // same, so taking the first of anything reliably picks the worst copy on offer.
    const rank = (u) => {
      const q = u.indexOf("?");
      const bare = (q === -1 ? u : u.slice(0, q)).toLowerCase();
      if (bare.slice(0, 5) === "blob:") { return -1; }
      const name = bare.slice(bare.lastIndexOf("/") + 1);
      if (name.indexOf("source") !== -1 || name.indexOf("original") !== -1) { return 1000000; }
      // the "720" of a trailing 720p / 1080p / 2160p marker; 3-4 digits, so a "60p" frame rate
      // and a stray letter in a hash cannot be mistaken for a resolution
      let px = 0;
      for (let i = 1; i < name.length; i++) {
        if (name[i] !== "p") { continue; }
        let j = i - 1;
        let num = "";
        while (j >= 0 && name[j] >= "0" && name[j] <= "9") { num = name[j] + num; j -= 1; }
        if (num.length >= 3 && num.length <= 4) {
          const n = parseInt(num, 10);
          if (n > px) { px = n; }
        }
      }
      return px;
    };

    // The best candidate rather than the first. Ties keep document order.
    const best = (list) => {
      let winner = null;
      let winnerRank = -2;
      for (let i = 0; i < list.length; i++) {
        const a = abs(list[i]);
        if (!a) { continue; }
        const r = rank(a);
        if (r > winnerRank) { winnerRank = r; winner = a; }
      }
      return winner;
    };

    // The preview is taken here, in the page, rather than refetched by the popup: the media is
    // already decoded, so there is no second request and no hotlink check to fail, and for a
    // <video> the frame we get is the one on screen — for the clip just watched, exactly the
    // right frame. It throws SecurityError whenever the canvas is tainted by cross-origin media
    // without CORS, which is most of the web, so the popup can always fall back to the URL.
    const snap = (el, w, h) => {
      if (!w || !h) { return null; }
      try {
        const scale = Math.min(BOX / w, BOX / h, 1);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * scale));
        c.height = Math.max(1, Math.round(h * scale));
        c.getContext("2d").drawImage(el, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", 0.72);
      } catch (e) {
        return null;
      }
    };

    // Everything the page has actually fetched. A streamed video hands its element a blob: URL,
    // but the manifest behind it was an ordinary network request and resource timing lists every
    // one of those — so the real source is recoverable without webRequest, a background page, or
    // any permission beyond the activeTab we already hold.
    const manifests = [];
    try {
      performance.getEntriesByType("resource").forEach((entry) => {
        const ext = extOf(entry.name);
        if ((ext === "m3u8" || ext === "mpd") && manifests.indexOf(entry.name) === -1) {
          manifests.push(entry.name);
        }
      });
    } catch (err) { /* resource timing unavailable; blob rows simply stay dead */ }
    let nextManifest = 0;

    // A player embedded from another site is a document of its own, closed to us — but its
    // address is written here, in this page. Where the embed address of a known player has an
    // ordinary page behind it, that page is what is worth opening: a bare /embed/ URL shows the
    // player and nothing else.
    const hostIs = (host, site) =>
      host === site || host.slice(-(site.length + 1)) === "." + site;
    const pageOf = (u) => {
      const bits = u.pathname.split("/").filter(Boolean);
      const host = u.hostname;
      if ((hostIs(host, "youtube.com") || hostIs(host, "youtube-nocookie.com")) &&
          bits[0] === "embed" && bits[1]) {
        const list = u.searchParams.get("list");
        if (bits[1] === "videoseries") {
          return list ? "https://www.youtube.com/playlist?list=" + encodeURIComponent(list) : u.href;
        }
        return "https://www.youtube.com/watch?v=" + encodeURIComponent(bits[1]);
      }
      if (host === "player.vimeo.com" && bits[0] === "video" && bits[1]) {
        return "https://vimeo.com/" + encodeURIComponent(bits[1]);
      }
      if (hostIs(host, "dailymotion.com") && bits[0] === "embed" && bits[1] === "video" && bits[2]) {
        return "https://www.dailymotion.com/video/" + encodeURIComponent(bits[2]);
      }
      return u.href;
    };

    const rows = [];
    const seen = new Set();

    document.querySelectorAll("img, video, iframe, embed, object").forEach((el) => {
      if (el.tagName === "IFRAME" || el.tagName === "EMBED" || el.tagName === "OBJECT") {
        const raw = abs(el.getAttribute(el.tagName === "OBJECT" ? "data" : "src"));
        let u = null;
        try { u = raw ? new URL(raw) : null; } catch (e) { u = null; }
        // Only what comes from somewhere else: a frame of the page's own site is the page.
        if (!u || (u.protocol !== "https:" && u.protocol !== "http:") ||
            u.hostname === location.hostname) {
          return;
        }
        const url = pageOf(u);
        if (seen.has(url) || KNOWN.has(url)) { return; }
        seen.add(url);
        const box = el.getBoundingClientRect();
        const w = Math.round(box.width);
        const h = Math.round(box.height);
        // Adverts, consent boxes and trackers are frames too, and most are tiny or not drawn at
        // all. Flagged like the small pictures, never dropped.
        rows.push({ el: el, rec: { url: url, kind: "embed", w: w, h: h, poster: null, thumb: null,
                                   furniture: w < 160 || h < 160, stream: null,
                                   title: (el.getAttribute("title") ||
                                           el.getAttribute("aria-label") || "").slice(0, 200) } });
      } else if (el.tagName === "IMG") {
        // A <picture> wrapper often carries better sources than the <img> resolved to for the
        // slot it was rendered in.
        const candidates = [];
        const pic = el.closest("picture");
        if (pic) {
          pic.querySelectorAll("source").forEach((s) => {
            candidates.push(fromSrcset(s.getAttribute("srcset")));
          });
        }
        candidates.push(fromSrcset(el.getAttribute("srcset")));
        // a thumbnail wrapped in a link to an image is nearly always linking its full-size self
        const wrap = el.closest("a[href]");
        if (wrap && IMAGE_EXT.indexOf(extOf(wrap.getAttribute("href"))) !== -1) {
          candidates.push(wrap.getAttribute("href"));
        }
        candidates.push(el.currentSrc);
        candidates.push(el.getAttribute("src"));
        const url = first(candidates);
        if (url && !seen.has(url) && !KNOWN.has(url)) {
          seen.add(url);
          // Furniture, not content: an SVG data: URI is the grey box a page draws while a real
          // image loads, and anything this small is an avatar, a sprite or a tracking pixel.
          // Flagged rather than dropped — the popup hides it by default and can show it.
          const svgHolder = url.slice(0, 18) === "data:image/svg+xml";
          const tiny = el.naturalWidth < 160 && el.naturalHeight < 160;
          rows.push({ el: el, rec: { url: url, kind: "image", w: el.naturalWidth,
                                     h: el.naturalHeight, poster: null, thumb: null,
                                     furniture: svgHolder || tiny, stream: null } });
        }
      } else {
        // A <video> fed by MSE or HLS has a blob: src that belongs to the page's origin and is
        // useless to us; its <source> children normally carry the real file, so they come first.
        const candidates = [];
        el.querySelectorAll("source").forEach((s) => { candidates.push(s.getAttribute("src")); });
        candidates.push(el.getAttribute("src"));
        candidates.push(el.currentSrc);
        linksNear(el, VIDEO_EXT).forEach((href) => { candidates.push(href); });
        const url = best(candidates);
        if (url && !seen.has(url) && !KNOWN.has(url)) {
          seen.add(url);
          // Nothing but a blob: means the file has to be rebuilt from its segments. Hand the row
          // the next manifest the page fetched — ordered pairing, which is right when there is one
          // player and a reasonable guess when there are several.
          let stream = null;
          if (url.slice(0, 5) === "blob:" && nextManifest < manifests.length) {
            stream = manifests[nextManifest];
            nextManifest += 1;
          }
          rows.push({ el: el, rec: { url: url, kind: "video", w: el.videoWidth, h: el.videoHeight,
                                     poster: abs(el.getAttribute("poster")), thumb: null,
                                     furniture: false, stream: stream } });
        }
      }
    });

    // Newest last in the document, so the tail is what gets previewed.
    const from = Math.max(0, rows.length - CAP);
    for (let i = from; i < rows.length; i++) {
      const el = rows[i].el;
      const rec = rows[i].rec;
      if (el.tagName === "IMG") {
        if (el.complete) { rec.thumb = snap(el, el.naturalWidth, el.naturalHeight); }
      } else if (el.tagName === "VIDEO" && el.readyState >= 2) {
        rec.thumb = snap(el, el.videoWidth, el.videoHeight);
      }
    }

    return rows.map((r) => r.rec);
  })();
`;

const status = document.getElementById("status");
const statusText = document.getElementById("statusText");
const pickAllButton = document.getElementById("pickall");
const getPickedButton = document.getElementById("getpicked");
const sortButton = document.getElementById("sort");
const controls = document.getElementById("controls");
const showAllButton = document.getElementById("showall");
const persist = document.getElementById("persist");
const persistBox = document.getElementById("persistbox");
const follow = document.getElementById("follow");
const followText = document.getElementById("followText");
const followButton = document.getElementById("followbtn");
const mediaListContainer = document.getElementById("mediaList");
const mediaItems = document.getElementById("mediaItems");

// Which build is actually running. Without this, "it still does not find X" and "you are on the
// old build" are indistinguishable from the outside, which cost a round trip once already.
document.getElementById("version").textContent = chrome.runtime.getManifest().version;

// A URL split into the three things worth telling apart: where it came from, what it is called,
// and the signed-CDN tail that is pure noise. They are shown in that order and given decreasing
// weight, so the filename — the only part usually worth reading — sits in the middle where the
// eye lands.
const splitUrl = (url) => {
  const q = url.indexOf("?");
  const bare = q === -1 ? url : url.slice(0, q);
  const query = q === -1 ? "" : url.slice(q);
  const cut = bare.lastIndexOf("/") + 1;
  let name = bare.slice(cut);
  try { name = decodeURIComponent(name); } catch (e) { /* leave it percent-encoded */ }

  // scheme://host, without the path — enough to say which site this came from
  let origin = bare.slice(0, cut);
  const sep = bare.indexOf("://");
  if (sep !== -1) {
    const hostEnd = bare.indexOf("/", sep + 3);
    origin = hostEnd === -1 ? bare : bare.slice(0, hostEnd);
  }
  return { origin: origin, name: name || bare, query: query };
};

// The basename of the URL's path, if it is usable as a filename. Firefox rejects a download
// filename holding a path separator, and refuses to guess from one that is empty.
const nameFrom = (url) => {
  const name = splitUrl(url).name;
  const safe = name.replace(/[\\/:*?"<>|]/g, "_").trim();
  return safe.includes(".") ? safe : null;
};

const preview = (item) => {
  // The captured frame if we got one; a video's poster if not; the image itself as a last
  // resort, which is also the case that a hotlink-protected CDN will refuse.
  if (item.thumb) { return item.thumb; }
  if (!direct) { return null; }
  if (item.poster) { return item.poster; }
  return item.kind === "image" ? item.url : null;
};

// What page.js is asked to fetch instead, where the popup may not: the same choice, minus what no
// fetch can read.
const previewSource = (item) => {
  if (item.thumb || direct) { return null; }
  if (item.poster) { return item.poster; }
  return item.kind === "image" && !item.url.startsWith("blob:") ? item.url : null;
};

const placeholder = (text) => {
  const div = document.createElement("div");
  div.className = "noshot";
  div.textContent = text;
  return div;
};

// Which tab everything is injected into. In the popup that is simply the active tab of the current
// window, which is what executeScript already means when no tab is named. The standing window has
// no tabs of its own, so there it must name the tab it is following — and until the first scan has
// found one there is nothing to inject into at all.
let targetTab = null;

const inject = (opts, cb) => {
  if (!STANDING) { chrome.tabs.executeScript(opts, cb); return; }
  if (targetTab === null) { cb(undefined); return; }
  chrome.tabs.executeScript(targetTab, opts, cb);
};

/* ---- streams: one at a time, in a queue --------------------------------------------------- */

// stream.js keeps its single job in one global and start() returns silently when another is
// already running, so two "save stream" pills pressed together used to lose one without saying
// so. Every stream save goes through this queue instead — which is also what lets a bulk download
// include streamed videos at all.
const streamQueue = [];
let streamRunning = false;

// Drive the in-page stitcher. Injecting stream.js as a FILE rather than a code string keeps it
// readable and lets it use ordinary regular expressions; it also runs in the page, which is what
// makes the CDN answer at all and what lets the work outlive the popup — and the popup dies the
// moment the window loses focus, which for a video of any size it will.
const STREAM_ERRORS = { "no-rendition": "errNoRendition", "no-segments": "errNoSegments" };

const poll = (pill, done) => {
  inject({ code: "window.__skMedia.progress()" }, (results) => {
    if (chrome.runtime.lastError || !results || !results[0]) { done(); return; }
    const p = results[0];
    if (p.phase === "done") { pill.textContent = t("saved"); done(); return; }
    if (p.phase === "error") {
      pill.textContent = t("failed");
      // stream.js runs in the page and cannot translate; it names the two errors that are its own.
      pill.title = STREAM_ERRORS[p.error] ? t(STREAM_ERRORS[p.error]) : (p.error || "");
      pill.disabled = false;
      done();
      return;
    }
    if (p.phase === "manifest") { pill.textContent = t("reading"); }
    else if (p.phase === "saving") { pill.textContent = t("saving"); }
    else if (p.phase === "fetching") {
      pill.textContent = p.total ? `${Math.round((100 * p.done) / p.total)}%` : t("fetching");
    }
    setTimeout(() => { poll(pill, done); }, 500);
  });
};

// A blob: names nothing, so the file is named after the manifest, with the extension it will
// actually have once the segments are joined.
const streamName = (manifest) => {
  const base = splitUrl(manifest).name.replace(/\.(m3u8|mpd)$/i, "");
  return base && base !== "index" && base !== "master" ? `${base}.mp4` : "video.mp4";
};

const runNextStream = () => {
  const job = streamQueue.shift();
  if (!job) { streamRunning = false; return; }
  streamRunning = true;
  const pill = job.pill;
  const finish = () => { runNextStream(); };
  pill.textContent = t("starting");
  inject({ file: "stream.js" }, () => {
    if (chrome.runtime.lastError) {
      pill.textContent = t("failed");
      pill.title = chrome.runtime.lastError.message;
      pill.disabled = false;
      finish();
      return;
    }
    const call = `window.__skMedia.start(${JSON.stringify(job.item.stream)}, ` +
                 `${JSON.stringify(streamName(job.item.stream))})`;
    inject({ code: call }, () => { poll(pill, finish); });
  });
};

const saveStream = (item, pill) => {
  pill.disabled = true;
  pill.textContent = streamRunning ? t("queued") : t("starting");
  streamQueue.push({ item: item, pill: pill });
  if (!streamRunning) { runNextStream(); }
};

/* ---- fetched in the page: previews and files ------------------------------------------------ */

const thumbWaiters = new Map();
let thumbPolling = false;
// How many answers in a row said that nothing is left to come while rows were still waiting. One
// such answer can simply have crossed a new request on its way; two cannot.
let thumbIdle = 0;

const failThumbs = () => {
  thumbWaiters.forEach((list) => { list.forEach((set) => { set(null); }); });
  thumbWaiters.clear();
  thumbPolling = false;
};

const pollThumbs = () => {
  inject({ code: "window.__skPage.collect()" }, (results) => {
    // The page went away, and page.js with it: nothing more is coming.
    if (chrome.runtime.lastError || !results || !results[0]) { failThumbs(); return; }
    const answer = results[0];
    Object.keys(answer.done).forEach((url) => {
      (thumbWaiters.get(url) || []).forEach((set) => { set(answer.done[url]); });
      thumbWaiters.delete(url);
    });
    if (thumbWaiters.size === 0) { thumbPolling = false; return; }
    thumbIdle = answer.pending === 0 ? thumbIdle + 1 : 0;
    if (thumbIdle >= 2) { failThumbs(); return; }
    setTimeout(pollThumbs, 400);
  });
};

// Each row that has no preview and may not load one itself says which URL would do (`wanted`);
// page.js fetches those as the page and the row is filled in when its answer arrives.
const askThumbs = (asking) => {
  const giveUp = () => { asking.forEach((row) => { row.setThumb(null); }); };
  inject({ file: "page.js" }, () => {
    if (chrome.runtime.lastError) { giveUp(); return; }
    const urls = asking.map((row) => row.wanted);
    inject({ code: `window.__skPage.thumbs(${JSON.stringify(urls)})` }, () => {
      if (chrome.runtime.lastError) { giveUp(); return; }
      asking.forEach((row) => {
        if (!thumbWaiters.has(row.wanted)) { thumbWaiters.set(row.wanted, []); }
        thumbWaiters.get(row.wanted).push(row.setThumb);
      });
      thumbIdle = 0;
      if (!thumbPolling) { thumbPolling = true; pollThumbs(); }
    });
  });
};

// A preview is fetched when its row comes near the screen, and not before. There used to be a cap
// instead — the newest 24 — and it counted the rows that are hidden as furniture, so on a page
// with sixty small pictures most of the cap was spent on rows nobody saw and the visible ones
// below the first few said "no preview". Now a hidden row asks for nothing, a row scrolled to asks
// then, and a long page costs only what is looked at.
const thumbRows = new Map();
const thumbSeen = new IntersectionObserver((entries) => {
  const batch = [];
  entries.forEach((entry) => {
    if (!entry.isIntersecting) { return; }
    const row = thumbRows.get(entry.target);
    thumbRows.delete(entry.target);
    thumbSeen.unobserve(entry.target);
    if (row) { batch.push(row); }
  });
  if (batch.length) { askThumbs(batch); }
}, { rootMargin: "600px" });

const fetchThumbs = (fresh) => {
  fresh.forEach((row) => {
    if (!row.wanted) { return; }
    thumbRows.set(row.node, row);
    thumbSeen.observe(row.node);
  });
};

// How long the downloads API gets to answer where it is known not to. Firefox for Android accepts
// the call and, with no download delegate in the app, parks it for ever: no id, no error.
const API_TIMEOUT = 12000;

const saveByApi = (item, pill, why) => {
  const opts = { url: item.url };
  const name = nameFrom(item.url);
  if (name) { opts.filename = name; }
  let timer = null;
  if (ANDROID) {
    timer = setTimeout(() => {
      timer = null;
      pill.textContent = t("failed");
      pill.title = (why ? `${t(why)} ` : "") + t("noAnswer");
      pill.disabled = false;
    }, API_TIMEOUT);
  }
  const answer = (id) => {
    // An answer that comes after the timeout is still the answer.
    if (timer !== null) { clearTimeout(timer); timer = null; }
    if (chrome.runtime.lastError || id === undefined) {
      pill.textContent = t("failed");
      pill.title = chrome.runtime.lastError ? chrome.runtime.lastError.message : "";
      pill.disabled = false;
    } else {
      pill.textContent = t("saved");
      pill.title = "";
      pill.disabled = true;
    }
  };
  // The browser's own download knows nothing of the page it was asked from, and a CDN that guards
  // against hotlinking answers only the page it knows — so the page is named as Referer, the one
  // header of that kind Firefox lets an add-on set. A browser that refuses the header is asked
  // again without it.
  inject({ code: "location.href" }, (results) => {
    void chrome.runtime.lastError;
    const page = results && typeof results[0] === "string" ? results[0] : "";
    if (!/^https?:/.test(page)) { chrome.downloads.download(opts, answer); return; }
    const withReferer = Object.assign({ headers: [{ name: "Referer", value: page }] }, opts);
    try {
      chrome.downloads.download(withReferer, (id) => {
        if (chrome.runtime.lastError && id === undefined) {
          chrome.downloads.download(opts, answer);
          return;
        }
        answer(id);
      });
    } catch (e) {
      chrome.downloads.download(opts, answer);
    }
  });
};

// The file is fetched by the page and saved through a blob: link there. When the page may not
// read it — another origin, no CORS headers — the downloads API is what is left; in 白い熊 火狐 that
// is the browser's own download, which is given the tab's context on its side.
let saveSeq = 0;

const pollSave = (id, item, pill) => {
  inject({ code: `window.__skPage.progress(${JSON.stringify(id)})` }, (results) => {
    if (chrome.runtime.lastError || !results || !results[0]) {
      saveByApi(item, pill, "whyGone");
      return;
    }
    const p = results[0];
    if (p.phase === "done") { pill.textContent = t("saved"); return; }
    if (p.phase === "error") { saveByApi(item, pill, "whyUnreadable"); return; }
    setTimeout(() => { pollSave(id, item, pill); }, 400);
  });
};

const saveInPage = (item, pill) => {
  saveSeq += 1;
  const id = `save${saveSeq}`;
  inject({ file: "page.js" }, () => {
    if (chrome.runtime.lastError) { saveByApi(item, pill, "whyUnreachable"); return; }
    const call = `window.__skPage.save(${JSON.stringify(id)}, ${JSON.stringify(item.url)}, ` +
                 `${JSON.stringify(nameFrom(item.url) || "")})`;
    inject({ code: call }, () => { pollSave(id, item, pill); });
  });
};

// A tab of its own for an address, in the context of the tab underneath. Where the browser cannot
// promise that for a tab the popup opens, the page opens it instead.
const openInTab = (url) => {
  if (safeLinks && chrome.tabs && chrome.tabs.create) {
    chrome.tabs.create({ url: url }, () => { void chrome.runtime.lastError; });
    return;
  }
  const call = `void window.open(${JSON.stringify(url)}, "_blank", "noopener")`;
  inject({ code: call }, () => { void chrome.runtime.lastError; });
};

/* ---- rows --------------------------------------------------------------------------------- */

// Returns the node plus the two handles the list needs afterwards: the tick box, and whatever
// "download this one" means for this row. The pill and the bulk button both call `save`, so a row
// behaves identically however it was set off.
const buildRow = (item) => {
  const li = document.createElement("li");

  // A blob: URL belongs to the page's origin; there is no file behind it for us to fetch.
  const streamed = item.url.startsWith("blob:");
  // Something embedded from another site is listed and opened, never fetched: there is no file
  // of it that we can see.
  const embedded = item.kind === "embed";
  const savable = !embedded && (!streamed || Boolean(item.stream));

  const pick = document.createElement("input");
  pick.className = "pick";
  pick.type = "checkbox";
  pick.disabled = !savable;
  pick.title = savable ? t("pickTitle") : t("pickNothingTitle");
  li.appendChild(pick);

  const shot = document.createElement("div");
  shot.className = "shot";

  // The thumbnail is the look-closer affordance: it still opens the media full size in a tab.
  const thumbLink = document.createElement("a");
  thumbLink.className = "thumb";
  thumbLink.href = item.url;
  thumbLink.target = "_blank";
  thumbLink.rel = "noreferrer";
  thumbLink.title = embedded ? t("openEmbedTitle") : t("openTitle");
  // Where a tab opened by the popup would be a plain one, the page opens it instead: a window a
  // page opens stays in its opener's context, and so in its tunnel. An embedded item always goes
  // to a tab of its own — it is a page to browse, not a picture to look at.
  thumbLink.addEventListener("click", (event) => {
    if (safeLinks && !embedded) { return; }
    event.preventDefault();
    openInTab(item.url);
  });

  const noShot = () => placeholder(
    embedded ? t("embed") : (item.kind === "video" ? t("video") : t("noPreview")));
  const showShot = (src) => {
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.src = src;
    // A CDN that checks Referer answers a moz-extension:// request with 403; say so rather
    // than leaving a broken-image glyph.
    img.addEventListener("error", () => {
      thumbLink.replaceChildren(placeholder(t("noPreview")));
    });
    thumbLink.replaceChildren(img);
  };

  // A preview the page has to fetch arrives later, through setThumb.
  const wanted = previewSource(item);
  const src = preview(item);
  if (src) {
    showShot(src);
  } else {
    thumbLink.appendChild(wanted ? placeholder("…") : noShot());
  }
  const setThumb = (data) => {
    if (data) { showShot(data); return; }
    // The page could not read it. Where the popup's own request stays in the tab's context, try
    // that: an <img> needs no CORS headers. A refusal ends in "no preview" (see showShot).
    if (ownLoads && wanted) { showShot(wanted); return; }
    thumbLink.replaceChildren(noShot());
  };
  shot.appendChild(thumbLink);

  const pill = document.createElement("button");
  pill.className = "pill";
  pill.type = "button";

  // A pill that is already disabled is either working or finished, and either way pressing it
  // again — or sweeping it up in a bulk download — must not start a second copy.
  let save = () => {};

  if (embedded) {
    pill.textContent = t("open");
    pill.title = t("openEmbedTitle");
    pill.addEventListener("click", () => { openInTab(item.url); });
  } else if (streamed && item.stream) {
    // There is no file, but there is a recipe for one.
    pill.textContent = t("saveStream");
    pill.title = t("rebuildTitle", item.stream.slice(0, 90));
    save = () => { if (!pill.disabled) { saveStream(item, pill); } };
  } else if (streamed) {
    pill.disabled = true;
    pill.textContent = t("noFile");
    pill.title = t("noManifestTitle");
  } else {
    pill.textContent = t("download");
    save = () => {
      if (pill.disabled) { return; }
      pill.disabled = true;
      pill.textContent = t("saving");
      // Not a question of `direct`: on Android the downloads API is the last resort whatever
      // the tab is, because it may never answer.
      if (ANDROID) { saveInPage(item, pill); } else { saveByApi(item, pill, ""); }
    };
  }
  pill.addEventListener("click", () => { save(); });
  shot.appendChild(pill);
  li.appendChild(shot);

  const meta = document.createElement("div");
  meta.className = "meta";

  // An embedded item says what it is even when its frame is not drawn and has no size to give.
  if ((item.w && item.h) || embedded) {
    const size = document.createElement("span");
    size.className = "size";
    size.textContent = item.w && item.h ? `${t(item.kind)} · ${item.w}×${item.h}` : t(item.kind);
    meta.appendChild(size);
  }

  // The URL fills the column beside the thumbnail rather than being crushed onto one line: the
  // origin on the first line, then the whole filename wrapped over as many lines as it needs,
  // then whatever query tail still fits. The column is clipped to the height of the thumbnail
  // column, so nothing here can make a row taller.
  // A blob: URL is a handle, not an address — show the stream it stands for instead.
  const shownUrl = item.stream || item.url;
  const parts = splitUrl(shownUrl);
  meta.title = item.stream ? `${item.url}\n${item.stream}` : item.url;

  const origin = document.createElement("span");
  origin.className = "origin";
  origin.textContent = parts.origin;
  meta.appendChild(origin);

  // An embedded item has no filename worth reading. What says what it is, is the description the
  // page gave its frame; the address — query included, which for a watch page IS the address —
  // comes after it, or instead of it when the page gave none.
  const rest = item.url.slice(parts.origin.length);
  const file = document.createElement("span");
  file.className = "file";
  file.textContent = embedded ? (item.title || rest) : `.../${parts.name}`;
  meta.appendChild(file);

  const tail = embedded ? (item.title ? rest : "") : (parts.query ? `…${parts.query}` : "");
  if (tail) {
    const trash = document.createElement("span");
    trash.className = "trash";
    trash.textContent = tail;
    meta.appendChild(trash);
  }

  li.appendChild(meta);
  return { node: li, pick: pick, save: save, savable: savable, wanted: wanted, setThumb: setThumb };
};

/* ---- the list ----------------------------------------------------------------------------- */

// Rows are built once and reordered by moving the existing nodes, so a pill that already says
// "saved" — or a tick box already ticked — survives a re-sort, a filter change, and in the
// standing window every later re-scan.
let rows = [];
let byLargest = false;
let showAll = false;
let countText = "";

const shownRows = () => (showAll ? rows : rows.filter((row) => !row.item.furniture));

// What the status line says when nothing is ticked. Selecting replaces it, because the count of
// what you are about to download matters more at that moment than the count of what is on screen.
const refreshBulk = () => {
  const shown = shownRows();
  const pickable = shown.filter((row) => row.savable);
  const picked = pickable.filter((row) => row.pick.checked);

  pickAllButton.hidden = pickable.length === 0;
  pickAllButton.textContent = picked.length === pickable.length ? t("none") : t("all");
  getPickedButton.hidden = picked.length === 0;
  getPickedButton.textContent = t("downloadN", picked.length);
  statusText.textContent = picked.length
    ? t("selected", picked.length, pickable.length)
    : countText;
};

// `toTop` says this is a new list — a re-sort, a filter change, a different page — which belongs
// at the top the way it always has. Everything else is the standing window merging in what it just
// found, and must leave the scroll where 白い熊 put it.
const place = (toTop) => {
  const shown = shownRows();
  const order = byLargest
    ? shown.slice().sort((a, b) => (b.item.w * b.item.h) - (a.item.w * a.item.h))
    : shown;

  // Only actually touch the DOM when the order has really changed: a re-scan that found nothing
  // new must not rebuild the list twice a second underneath a hand that is scrolling it.
  const wanted = order.map((row) => row.node);
  const current = Array.from(mediaItems.children);
  const same = wanted.length === current.length && wanted.every((n, i) => n === current[i]);
  if (!same) {
    // New rows arrive at the TOP, so simply restoring scrollTop would shove whatever is being
    // looked at downwards by their height every couple of seconds. Pin the row at the top of the
    // viewport instead and put the scroll back relative to that, so only the scrollbar moves.
    // The first row is the anchor because a merge only ever PREPENDS: everything new goes above
    // it, so however far it moved down is exactly how much was inserted, and adding that to the
    // scroll leaves every visible row where it was.
    const before = mediaItems.scrollTop;
    const anchor = toTop || before === 0 ? null : current[0];
    const was = anchor ? anchor.offsetTop : 0;
    mediaItems.replaceChildren(...wanted);
    mediaItems.scrollTop = anchor && anchor.isConnected ? before + (anchor.offsetTop - was) : 0;
  }

  const videos = shown.filter((row) => row.item.kind === "video").length;
  const embeds = shown.filter((row) => row.item.kind === "embed").length;
  const hidden = rows.length - shown.length;
  countText = t(shown.length === 1 ? "countItem" : "countItems", shown.length) +
              (videos ? ` · ${t(videos === 1 ? "countVideo" : "countVideos", videos)}` : "") +
              (embeds ? ` · ${t("countEmbedded", embeds)}` : "") +
              (hidden ? ` · ${t("countHidden", hidden)}` : "") + t("countJoin") +
              (byLargest ? t("largestFirst") : t("newestFirst"));
  sortButton.textContent = byLargest ? t("newest") : t("largest");
  showAllButton.textContent = showAll ? t("hideExtras") : t("showAll");
  refreshBulk();
};

sortButton.addEventListener("click", () => {
  byLargest = !byLargest;
  place(true);
});

showAllButton.addEventListener("click", () => {
  showAll = !showAll;
  place(true);
});

pickAllButton.addEventListener("click", () => {
  const pickable = shownRows().filter((row) => row.savable);
  const want = pickable.some((row) => !row.pick.checked);
  pickable.forEach((row) => { row.pick.checked = want; });
  refreshBulk();
});

// Fired in one go. Ordinary files go straight to the downloads API, which is happy to take a
// dozen at once; a streamed video joins the stitcher's queue instead and is rebuilt in turn,
// because there is only one of it in the page and it can only do one at a time. Each row is
// unticked as it goes, so the button counts down to what is left.
getPickedButton.addEventListener("click", () => {
  shownRows().filter((row) => row.savable && row.pick.checked).forEach((row) => {
    row.pick.checked = false;
    row.save();
  });
  refreshBulk();
});

mediaItems.addEventListener("change", (event) => {
  if (event.target.classList.contains("pick")) { refreshBulk(); }
});

/* ---- the standing window ------------------------------------------------------------------ */

// The popup finds its own standing window among the extension's live pages; there is no
// background page to ask, and none is needed.
const standingView = () => {
  if (!chrome.extension || !chrome.extension.getViews) { return null; }
  const views = chrome.extension.getViews() || [];
  for (const view of views) {
    try {
      if (view !== window && view.__skStanding) { return view; }
    } catch (e) { /* a window on its way out; skip it */ }
  }
  return null;
};

const closeStanding = (view) => {
  if (view.__skWindowId !== undefined && chrome.windows && chrome.windows.remove) {
    chrome.windows.remove(view.__skWindowId);
  } else {
    view.close();
  }
};

// Android has one window and no way to open a second, so the tick box would be a button that
// cannot work.
const CAN_DETACH = Boolean(chrome.windows && chrome.windows.create) && !ANDROID;

if (!STANDING) {
  if (!CAN_DETACH) {
    persist.hidden = true;
  } else {
    persistBox.checked = Boolean(standingView());
    persistBox.addEventListener("change", () => {
      const open = standingView();
      if (open) {
        closeStanding(open);
        // The explicit off switch gives the access back as well. Closing the standing window by
        // its own X does not — that is just closing a window, and re-opening it should not have
        // to ask again.
        if (chrome.permissions) { chrome.permissions.remove(FOLLOW, () => {}); }
        persistBox.checked = false;
        return;
      }
      if (!persistBox.checked) { return; }
      // 600px of body, plus room for a scrollbar and the window's own frame.
      chrome.windows.create({
        url: chrome.runtime.getURL("popup.html?standing=1"),
        type: "popup",
        width: 626,
        height: 820,
      }, () => {
        // The popup is about to be destroyed by the focus change anyway; nothing to update.
        if (chrome.runtime.lastError) { persistBox.checked = false; }
      });
    });
  }
}

/* ---- following a tab ---------------------------------------------------------------------- */

// Only the standing window from here down.
let selfWindowId = null;
let lastNormalWindow = null;
let followKey = null;
let following = false;

const STANDING_CAP = 200;
const STANDING_INTERVAL = 1500;

// The page the followed tab is on. Without the origin permission tab.url is not readable at all,
// which is exactly the case where we are not following navigations either — so an unknown URL
// simply never triggers a reset.
const keyOf = (tab) => {
  const url = tab.url || "";
  const hash = url.indexOf("#");
  return `${tab.id}|${hash === -1 ? url : url.slice(0, hash)}`;
};

// True when the tab moved out from under us and we hold nothing that lets us look at it again.
// Only ever the un-followed case: with the origin permission there is no such thing as out of
// reach, only a page that refuses injection to anybody.
let stale = false;

const setStale = (value) => {
  if (stale === value) { return; }
  stale = value;
  if (stale) {
    followText.textContent = t("staleTab");
  } else {
    showFollow();
  }
};

const showFollow = () => {
  followText.textContent = following
    ? t("followingFront")
    : t("thisTabOnly");
  followButton.textContent = following ? t("stopFollowing") : t("followEvery");
};

const applyScan = (found, replace) => {
  // A replacing scan is a different page: the nodes standing in the list describe somewhere else
  // now, so they go with the rows they belong to. Without this, navigating to a page with no
  // media at all left the previous page's list sitting there looking current.
  if (replace) { rows = []; mediaItems.replaceChildren(); }
  // Newest first. querySelectorAll walks the document in order, so whatever was added last — the
  // newest row of a feed, the clip that just loaded — comes back last. Reversing puts it at the
  // top, where it does not have to be scrolled to; in the standing window that also means new
  // arrivals land above what is already there rather than at the bottom out of sight.
  const fresh = found.slice().reverse().map((item) => {
    const row = buildRow(item);
    return { item: item, node: row.node, pick: row.pick, save: row.save, savable: row.savable,
             wanted: row.wanted, setThumb: row.setThumb };
  });
  fetchThumbs(fresh);
  rows = fresh.concat(rows);
  if (STANDING && rows.length > STANDING_CAP) { rows = rows.slice(0, STANDING_CAP); }

  if (rows.length === 0) {
    mediaListContainer.style.display = "none";
    controls.hidden = true;
    // ...and so must everything that describes a list that is no longer there.
    pickAllButton.hidden = true;
    getPickedButton.hidden = true;
    return;
  }
  mediaListContainer.style.display = "block";
  controls.hidden = false;
  // only worth offering when there is something behind it
  showAllButton.hidden = !rows.some((row) => row.item.furniture);
  place(replace);
};

// `done(err)` is called either way. A failed injection deliberately leaves the list alone: what is
// on screen is still the last true answer, and blanking it would lose that for nothing.
const scanInto = (replace, done) => {
  const known = replace ? [] : rows.map((row) => row.item.url);
  inject({ code: scanCode(known) }, (results) => {
    // A privileged page — about:*, addons.mozilla.org, view-source: — refuses injection, and so
    // does any page at all once activeTab has lapsed and we hold nothing in its place.
    if (chrome.runtime.lastError || !results) {
      done(chrome.runtime.lastError || new Error("no result"));
      return;
    }
    const found = results[0] || [];
    // Nothing new on a page we are already showing: leave the list exactly as it is rather than
    // re-rendering it under 白い熊's scrolling hand twice a second.
    if (found.length || replace) { applyScan(found, replace); }
    done(null);
  });
};

const followTick = () => {
  chrome.tabs.query({ active: true, windowType: "normal" }, (tabs) => {
    if (chrome.runtime.lastError || !tabs || tabs.length === 0) { return; }
    // With several browser windows open, "the site below" is the one that was last in front —
    // never this window, which is not a normal one and cannot be the answer anyway.
    const tab = tabs.find((t) => t.windowId === lastNormalWindow) || tabs[0];
    const key = keyOf(tab);
    // A different tab, or the same tab on a different page: the old list describes somewhere
    // 白い熊 is no longer looking, so it goes rather than silting up underneath the new one.
    const moved = key !== followKey;
    followKey = key;
    targetTab = tab.id;
    scanInto(moved, (err) => {
      setStale(Boolean(err) && !following);
      if (err || rows.length) { return; }
      statusText.textContent = t("nothingHere");
      countText = statusText.textContent;
    });
  });
};

if (STANDING) {
  follow.hidden = false;
  if (chrome.windows && chrome.windows.getCurrent) {
    chrome.windows.getCurrent((w) => { if (w) { selfWindowId = window.__skWindowId = w.id; } });
  }
  if (chrome.windows && chrome.windows.onFocusChanged) {
    chrome.windows.onFocusChanged.addListener((id) => {
      if (id !== chrome.windows.WINDOW_ID_NONE && id !== selfWindowId) { lastNormalWindow = id; }
    });
  }

  const checkFollow = (after) => {
    if (!chrome.permissions) { showFollow(); if (after) { after(); } return; }
    chrome.permissions.contains(FOLLOW, (has) => {
      following = Boolean(has);
      showFollow();
      if (after) { after(); }
    });
  };

  // A load handler is not a user gesture, so the prompt cannot be raised here — which is the whole
  // reason this lives in the standing window rather than in the popup: here the click that raises
  // it does not also destroy the page waiting on the answer.
  followButton.addEventListener("click", () => {
    if (following) {
      chrome.permissions.remove(FOLLOW, () => { checkFollow(); });
    } else {
      chrome.permissions.request(FOLLOW, () => { checkFollow(); });
    }
  });

  checkFollow(() => {
    statusText.textContent = t("scanning");
    followTick();
    setInterval(followTick, STANDING_INTERVAL);
  });
} else {
  const begin = () => {
    scanInto(true, (err) => {
      if (rows.length) { return; }
      statusText.textContent = err
        ? t("cannotScan")
        : t("nothingOnPage");
      countText = statusText.textContent;
    });
  };
  // Android only. A file on another site's server, sent without CORS headers, can be shown by the
  // page and read by nothing in it — unless the add-on holds the permission for that site, in
  // which case page.js, being the add-on's script, may read it as the page's own request: the
  // tab's tunnel, its cookies, its Referer. That is the same optional <all_urls> the standing
  // window asks for on the desktop, and it is asked for here the same way: by a button, once,
  // never at install time. Without it everything works as far as the sites allow.
  let reads = false;
  const showReads = () => {
    followText.textContent = reads ? t("readsEvery") : t("readsSome");
    followButton.textContent = reads ? t("stopReading") : t("readEvery");
  };
  const checkReads = (after) => {
    if (!chrome.permissions) { after(); return; }
    chrome.permissions.contains(FOLLOW, (has) => {
      void chrome.runtime.lastError;
      reads = Boolean(has);
      // With it the page is asked first even on an ordinary tab: its request carries the Referer
      // and the cookies that an <img> of the popup's own cannot.
      if (reads) { direct = false; }
      follow.hidden = false;
      showReads();
      after();
    });
  };
  if (ANDROID && chrome.permissions) {
    followButton.addEventListener("click", () => {
      const settled = () => {
        void chrome.runtime.lastError;
        // What page.js already tried and failed at is worth trying again now, and not otherwise.
        inject({ code: "window.__skPage && window.__skPage.forget && window.__skPage.forget()" },
          () => { void chrome.runtime.lastError; checkReads(begin); });
      };
      if (reads) { chrome.permissions.remove(FOLLOW, settled); }
      else { chrome.permissions.request(FOLLOW, settled); }
    });
  }
  if (ANDROID) {
    // Which kind of tab this is has to be known before the first row is built.
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      void chrome.runtime.lastError;
      const tab = tabs && tabs[0];
      if (tab && typeof tab.kakoWg === "string") {
        safeLinks = true;
        ownLoads = true;
        direct = tab.kakoWg === "";
        // Say which tunnel this is, beside the version: it is the one thing here that cannot be
        // seen any other way.
        if (tab.kakoWg) {
          document.getElementById("version").textContent += ` · WG ${tab.kakoWg}`;
        }
      }
      checkReads(begin);
    });
  } else {
    begin();
  }
}
