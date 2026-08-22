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

    const first = (list) => {
      for (let i = 0; i < list.length; i++) {
        const a = abs(list[i]);
        if (a) { return a; }
      }
      return null;
    };

    const out = [];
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
        candidates.push(el.currentSrc);
        candidates.push(el.getAttribute("src"));
        const url = first(candidates);
        if (url && !seen.has(url)) {
          seen.add(url);
          out.push({ url: url, kind: "image", w: el.naturalWidth, h: el.naturalHeight,
                     shown: abs(el.currentSrc) || url, poster: null });
        }
      } else {
        // A <video> fed by MSE or HLS has a blob: src that belongs to the page's origin and is
        // useless to us; its <source> children normally carry the real file, so they come first.
        const candidates = [];
        el.querySelectorAll("source").forEach((s) => { candidates.push(s.getAttribute("src")); });
        candidates.push(el.getAttribute("src"));
        candidates.push(el.currentSrc);
        const url = first(candidates);
        if (url && !seen.has(url)) {
          seen.add(url);
          out.push({ url: url, kind: "video", w: el.videoWidth, h: el.videoHeight,
                     shown: abs(el.currentSrc) || url, poster: abs(el.getAttribute("poster")) });
        }
      }
    });

    return out;
  })();
`;

const status = document.getElementById("status");
const mediaListContainer = document.getElementById("mediaList");
const mediaItems = document.getElementById("mediaItems");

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

  status.textContent = `${found.length} ${found.length === 1 ? "item" : "items"}, newest first`;
  mediaListContainer.style.display = "block";
  found.forEach((item) => {
    const listItem = document.createElement("li");
    const link = document.createElement("a");
    link.href = item.url;
    link.textContent = item.url;
    // Open it, never save it: the point is to see the thing full size and decide there.
    link.target = "_blank";
    listItem.appendChild(link);
    mediaItems.appendChild(listItem);
  });
});
