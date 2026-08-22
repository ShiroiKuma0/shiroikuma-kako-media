// The popup has no controls: it scans the moment it opens and shows what it found. Everything
// below therefore runs on load rather than behind a button.

// Injected into the page under activeTab. Returns one record per media element — not one per URL:
// a single <img> can advertise a dozen srcset candidates, and listing them all would bury the page
// in its own thumbnails. For each element we keep the *largest* URL it offers, which is the one
// worth having.
//
// No template literal, no regex escape: this whole snippet is itself inside a template literal, so
// a backslash here would be eaten before the page ever saw it.
const SCAN = `
  (() => {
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

    const rows = [];
    const seen = new Set();

    document.querySelectorAll("img, video").forEach((el) => {
      if (el.tagName === "IMG") {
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
        if (url && !seen.has(url)) {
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
        if (url && !seen.has(url)) {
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
      } else if (el.readyState >= 2) {
        rec.thumb = snap(el, el.videoWidth, el.videoHeight);
      }
    }

    return rows.map((r) => r.rec);
  })();
`;

const status = document.getElementById("status");
const sortButton = document.getElementById("sort");
const controls = document.getElementById("controls");
const showAllButton = document.getElementById("showall");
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
  if (item.poster) { return item.poster; }
  return item.kind === "image" ? item.url : null;
};

const placeholder = (text) => {
  const div = document.createElement("div");
  div.className = "noshot";
  div.textContent = text;
  return div;
};

// Drive the in-page stitcher. Injecting stream.js as a FILE rather than a code string keeps it
// readable and lets it use ordinary regular expressions; it also runs in the page, which is what
// makes the CDN answer at all and what lets the work outlive the popup — and the popup dies the
// moment the window loses focus, which for a video of any size it will.
const poll = (pill) => {
  chrome.tabs.executeScript({ code: "window.__skMedia.progress()" }, (results) => {
    if (chrome.runtime.lastError || !results || !results[0]) { return; }
    const p = results[0];
    if (p.phase === "done") { pill.textContent = "saved"; return; }
    if (p.phase === "error") {
      pill.textContent = "failed";
      pill.title = p.error || "";
      pill.disabled = false;
      return;
    }
    if (p.phase === "manifest") { pill.textContent = "reading…"; }
    else if (p.phase === "saving") { pill.textContent = "saving…"; }
    else if (p.phase === "fetching") {
      pill.textContent = p.total ? `${Math.round((100 * p.done) / p.total)}%` : "fetching…";
    }
    setTimeout(() => { poll(pill); }, 500);
  });
};

// A blob: names nothing, so the file is named after the manifest, with the extension it will
// actually have once the segments are joined.
const streamName = (manifest) => {
  const base = splitUrl(manifest).name.replace(/\.(m3u8|mpd)$/i, "");
  return base && base !== "index" && base !== "master" ? `${base}.mp4` : "video.mp4";
};

const saveStream = (item, pill) => {
  pill.disabled = true;
  pill.textContent = "starting…";
  chrome.tabs.executeScript({ file: "stream.js" }, () => {
    if (chrome.runtime.lastError) {
      pill.textContent = "failed";
      pill.title = chrome.runtime.lastError.message;
      pill.disabled = false;
      return;
    }
    const call = `window.__skMedia.start(${JSON.stringify(item.stream)}, ` +
                 `${JSON.stringify(streamName(item.stream))})`;
    chrome.tabs.executeScript({ code: call }, () => { poll(pill); });
  });
};

const buildRow = (item) => {
  const li = document.createElement("li");

  const shot = document.createElement("div");
  shot.className = "shot";

  // The thumbnail is the look-closer affordance: it still opens the media full size in a tab.
  const thumbLink = document.createElement("a");
  thumbLink.className = "thumb";
  thumbLink.href = item.url;
  thumbLink.target = "_blank";
  thumbLink.rel = "noreferrer";
  thumbLink.title = "Open full size in a new tab";

  const src = preview(item);
  if (src) {
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.src = src;
    // A CDN that checks Referer answers a moz-extension:// request with 403; say so rather
    // than leaving a broken-image glyph.
    img.addEventListener("error", () => {
      thumbLink.replaceChildren(placeholder("no preview"));
    });
    thumbLink.appendChild(img);
  } else {
    thumbLink.appendChild(placeholder(item.kind === "video" ? "video" : "no preview"));
  }
  shot.appendChild(thumbLink);

  const pill = document.createElement("button");
  pill.className = "pill";
  pill.type = "button";
  // A blob: URL belongs to the page's origin; there is no file behind it for us to fetch.
  const streamed = item.url.startsWith("blob:");
  if (streamed && item.stream) {
    // There is no file, but there is a recipe for one.
    pill.textContent = "save stream";
    pill.title = `Rebuild it from its segments — ${item.stream.slice(0, 90)}`;
    pill.addEventListener("click", () => { saveStream(item, pill); });
  } else if (streamed) {
    pill.disabled = true;
    pill.textContent = "no file";
    pill.title = "Streamed in pieces, and the page fetched no manifest we can see — nothing to save.";
  } else {
    pill.textContent = "download";
    pill.addEventListener("click", () => {
      pill.disabled = true;
      pill.textContent = "saving…";
      const opts = { url: item.url };
      const name = nameFrom(item.url);
      if (name) { opts.filename = name; }
      chrome.downloads.download(opts, (id) => {
        if (chrome.runtime.lastError || id === undefined) {
          pill.textContent = "failed";
          pill.title = chrome.runtime.lastError ? chrome.runtime.lastError.message : "";
          pill.disabled = false;
        } else {
          pill.textContent = "saved";
        }
      });
    });
  }
  shot.appendChild(pill);
  li.appendChild(shot);

  const meta = document.createElement("div");
  meta.className = "meta";

  if (item.w && item.h) {
    const size = document.createElement("span");
    size.className = "size";
    size.textContent = `${item.kind} · ${item.w}×${item.h}`;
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

  const file = document.createElement("span");
  file.className = "file";
  file.textContent = `.../${parts.name}`;
  meta.appendChild(file);

  if (parts.query) {
    const trash = document.createElement("span");
    trash.className = "trash";
    trash.textContent = `…${parts.query}`;
    meta.appendChild(trash);
  }

  li.appendChild(meta);
  return li;
};

// Rows are built once and reordered by moving the existing nodes, so a pill that already says
// "saved" keeps saying it across a re-sort.
let rows = [];
let byLargest = false;
let showAll = false;

const place = () => {
  const shown = showAll ? rows : rows.filter((row) => !row.item.furniture);
  const order = byLargest
    ? shown.slice().sort((a, b) => (b.item.w * b.item.h) - (a.item.w * a.item.h))
    : shown;

  mediaItems.replaceChildren();
  order.forEach((row) => { mediaItems.appendChild(row.node); });
  mediaItems.scrollTop = 0;

  const videos = shown.filter((row) => row.item.kind === "video").length;
  const hidden = rows.length - shown.length;
  status.textContent = `${shown.length} ${shown.length === 1 ? "item" : "items"}` +
                       (videos ? ` · ${videos} video${videos === 1 ? "" : "s"}` : "") +
                       (hidden ? ` · ${hidden} hidden` : "") + ", " +
                       (byLargest ? "largest first" : "newest first");
  sortButton.textContent = byLargest ? "newest" : "largest";
  showAllButton.textContent = showAll ? "hide extras" : "show all";
};

sortButton.addEventListener("click", () => {
  byLargest = !byLargest;
  place();
});

showAllButton.addEventListener("click", () => {
  showAll = !showAll;
  place();
});

chrome.tabs.executeScript({ code: SCAN }, (results) => {
  // A privileged page — about:*, addons.mozilla.org, view-source: — refuses injection. The popup
  // now opens on those too, so say so rather than throwing on an undefined result.
  if (chrome.runtime.lastError || !results) {
    status.textContent = "This page cannot be scanned.";
    return;
  }

  // Newest first. querySelectorAll walks the document in order, so whatever was added last — the
  // newest row of a feed, the clip that just loaded — comes back last. Reversing puts it at the
  // top, where it does not have to be scrolled to.
  const found = (results[0] || []).reverse();

  if (found.length === 0) {
    status.textContent = "No images or videos on this page.";
    return;
  }

  rows = found.map((item) => ({ item: item, node: buildRow(item) }));
  mediaListContainer.style.display = "block";
  controls.hidden = false;
  // only worth offering when there is something behind it
  showAllButton.hidden = !rows.some((row) => row.item.furniture);
  place();
});
