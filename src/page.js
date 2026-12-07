/*
 * 白い熊 Media — fetch on the page's behalf: previews and whole files.
 *
 * Injected INTO the page, like stream.js, and for the same reason plus one more. A request made
 * here is the page's own request: it carries the page's cookies and Referer, and — the part that
 * matters in 白い熊 火狐 — the tab's session context. A WireGuard tab sends every channel of its
 * context through its tunnel, and a request made by the popup has no such context: it would leave
 * beside the tunnel, with another cookie jar, and a CDN that checks either answers it with 403.
 * So whatever the popup needs from the network on such a tab is fetched here and handed back.
 *
 * It is also the only way to save a file on Android at all: the downloads API is accepted there
 * and then never answered.
 *
 * Two jobs, both polled from the popup because a result cannot be awaited across executeScript in
 * a way worth trusting:
 *
 *   thumbs(urls) / collect()        previews, as small JPEG data: URLs
 *   save(id, url, name) / progress(id)   a whole file, saved through a blob: link
 *
 * What it cannot do: read a cross-origin file whose server sends no CORS headers. Nothing running
 * in a page can. Such a preview comes back null and such a save ends in "error", and the popup
 * decides what, if anything, is safe to try instead.
 */

(() => {
  "use strict";
  if (window.__skPage) { return; }

  // 2x the 182px thumb box, as in the scan.
  const BOX = 364;
  // A page with two dozen missing previews must not open two dozen sockets to one CDN.
  const WORKERS = 4;

  // With the page's cookies first, because that is the request the page itself made and a
  // cookie-gated file answers nothing else. A CDN that says "Access-Control-Allow-Origin: *"
  // refuses exactly that request, by rule, and answers the anonymous one — hence the second try.
  const grab = async (url) => {
    let last = null;
    for (const credentials of ["include", "omit"]) {
      try {
        // Named outright: a fetch from an injected script carries no Referer by itself, and a
        // CDN that guards against hotlinking answers only the page it knows.
        const res = await fetch(url, { credentials: credentials, referrer: location.href });
        if (res.ok) { return res; }
        last = new Error(`${res.status} on ${url.slice(0, 80)}`);
      } catch (e) {
        last = e;
      }
    }
    throw last || new Error("fetch failed");
  };

  /* ---- previews -------------------------------------------------------------------------- */

  const finished = {};
  const queue = [];
  const asked = new Set();
  let running = 0;

  // A canvas drawn from bytes we fetched ourselves is not tainted, which is the whole difference
  // from the snapshot the scan tried first.
  const shrink = async (blob) => {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(BOX / bitmap.width, BOX / bitmap.height, 1);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bitmap.width * scale));
    c.height = Math.max(1, Math.round(bitmap.height * scale));
    c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
    if (bitmap.close) { bitmap.close(); }
    return c.toDataURL("image/jpeg", 0.72);
  };

  const pump = () => {
    while (running < WORKERS && queue.length) {
      const url = queue.shift();
      running += 1;
      grab(url)
        .then((res) => res.blob())
        .then(shrink)
        .then((data) => { finished[url] = data; }, () => { finished[url] = null; })
        .then(() => { running -= 1; pump(); });
    }
  };

  /* ---- whole files ----------------------------------------------------------------------- */

  const jobs = new Map();

  const link = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    // the download reads from the object URL asynchronously; do not revoke it immediately
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 60000);
  };

  window.__skPage = {
    thumbs(urls) {
      urls.forEach((url) => {
        if (asked.has(url)) { return; }
        asked.add(url);
        queue.push(url);
      });
      pump();
    },
    // What was refused may be allowed now: the add-on has been given leave to read more.
    forget() { asked.clear(); },
    // Everything finished since the last call, and how much is still to come.
    collect() {
      const done = {};
      Object.keys(finished).forEach((url) => { done[url] = finished[url]; delete finished[url]; });
      return { done: done, pending: queue.length + running };
    },
    save(id, url, filename) {
      const job = { phase: "fetching", error: null };
      jobs.set(id, job);
      grab(url)
        .then((res) => res.blob())
        .then((blob) => {
          job.phase = "saving";
          link(blob, filename);
          job.phase = "done";
        })
        .catch((e) => {
          job.phase = "error";
          job.error = String((e && e.message) || e);
        });
    },
    progress(id) {
      const job = jobs.get(id);
      return job ? { phase: job.phase, error: job.error } : { phase: "error", error: "no such job" };
    },
  };
})();
