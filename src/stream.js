/*
 * 白い熊 Media — save a streamed video.
 *
 * A video delivered by MSE or HLS never gives the browser a file: the page fetches hundreds of
 * small segments, stitches them in JavaScript and hands the <video> element a blob: URL that means
 * nothing outside that page. There is no single URL to download, which is why such a row used to
 * show a disabled "no file" pill.
 *
 * This runs INSIDE the page rather than in the popup, and that is the whole trick. The segments
 * live on a CDN that answers the page's origin and nobody else's, so a fetch from a
 * moz-extension:// page would be refused by CORS while the same fetch from here succeeds — the
 * page has already been making it. It also means the work survives the popup closing, which it
 * does the moment the window loses focus.
 *
 * Injected as a file, not as a code string, so ordinary regular expressions are usable here; the
 * scan snippet in popup.js cannot have them, being itself inside a template literal.
 *
 * Scope, honestly: plain and AES-128 HLS, including byte-range segments and an fMP4 init map.
 * DASH is recognised but not stitched, and DRM is out of reach by design.
 */

(() => {
  "use strict";
  if (window.__skMedia) { return; }

  const state = { phase: "idle", done: 0, total: 0, error: null };

  const abs = (u, base) => new URL(u, base).href;

  const get = async (url, range) => {
    const opts = { credentials: "include" };
    if (range) { opts.headers = { Range: `bytes=${range.start}-${range.start + range.length - 1}` }; }
    const res = await fetch(url, opts);
    if (!res.ok) { throw new Error(`${res.status} on ${url.slice(0, 80)}`); }
    return res;
  };

  // Bytes for one request. A server that does not implement Range answers 200 with the whole file
  // instead of 206 with the slice — appending that whole file would silently produce a corrupt,
  // oversized video, so cut the range out here when the server would not.
  const bytesOf = async (url, range) => {
    const res = await get(url, range);
    const buf = await res.arrayBuffer();
    if (range && res.status !== 206 && buf.byteLength > range.length) {
      return buf.slice(range.start, range.start + range.length);
    }
    return buf;
  };

  /* ---- playlist parsing ------------------------------------------------------------------ */

  const attrs = (line) => {
    // KEY=VALUE pairs, values optionally quoted, commas inside quotes are not separators
    const out = {};
    const re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
    let m;
    while ((m = re.exec(line)) !== null) {
      out[m[1]] = m[2].replace(/^"|"$/g, "");
    }
    return out;
  };

  // A master playlist lists renditions; pick the fattest, to match the rule the popup already
  // follows everywhere else — 白い熊 keeps the biggest copy, whatever is being watched.
  const pickVariant = (text, base) => {
    const lines = text.split("\n").map((l) => l.trim());
    let best = null;
    let bestRate = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].indexOf("#EXT-X-STREAM-INF") !== 0) { continue; }
      const a = attrs(lines[i]);
      const rate = Number(a.BANDWIDTH || a["AVERAGE-BANDWIDTH"] || 0);
      const uri = lines[i + 1];
      if (uri && uri[0] !== "#" && rate > bestRate) { bestRate = rate; best = abs(uri, base); }
    }
    return best;
  };

  const parseMedia = (text, base) => {
    const lines = text.split("\n").map((l) => l.trim());
    const segments = [];
    let key = null;
    let map = null;
    let range = null;
    let seq = 0;

    for (const line of lines) {
      if (line.indexOf("#EXT-X-MEDIA-SEQUENCE:") === 0) {
        seq = Number(line.slice(22)) || 0;
      } else if (line.indexOf("#EXT-X-KEY:") === 0) {
        const a = attrs(line);
        key = a.METHOD === "NONE" ? null : { method: a.METHOD, uri: abs(a.URI, base), iv: a.IV || null };
      } else if (line.indexOf("#EXT-X-MAP:") === 0) {
        const a = attrs(line);
        map = { url: abs(a.URI, base), range: null };
        if (a.BYTERANGE) {
          const [len, off] = a.BYTERANGE.split("@");
          map.range = { length: Number(len), start: Number(off || 0) };
        }
      } else if (line.indexOf("#EXT-X-BYTERANGE:") === 0) {
        const [len, off] = line.slice(17).split("@");
        range = { length: Number(len), start: off === undefined ? null : Number(off) };
      } else if (line && line[0] !== "#") {
        segments.push({ url: abs(line, base), key: key, range: range, seq: seq + segments.length });
        range = null;
      }
    }
    return { segments, map };
  };

  /* ---- AES-128 -------------------------------------------------------------------------- */

  const ivFor = (segment) => {
    if (segment.key.iv) {
      const hex = segment.key.iv.replace(/^0[xX]/, "");
      const out = new Uint8Array(16);
      for (let i = 0; i < 16; i++) { out[i] = parseInt(hex.substr(i * 2, 2), 16); }
      return out;
    }
    // no IV given: the media sequence number, big-endian in the low 4 bytes
    const out = new Uint8Array(16);
    new DataView(out.buffer).setUint32(12, segment.seq);
    return out;
  };

  const keyCache = new Map();
  const cryptoKey = async (uri) => {
    if (!keyCache.has(uri)) {
      const raw = await (await get(uri)).arrayBuffer();
      keyCache.set(uri, await crypto.subtle.importKey("raw", raw, "AES-CBC", false, ["decrypt"]));
    }
    return keyCache.get(uri);
  };

  /* ---- the run --------------------------------------------------------------------------- */

  const save = (parts, filename) => {
    const url = URL.createObjectURL(new Blob(parts, { type: "video/mp4" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    // the download reads from the object URL asynchronously; do not revoke it immediately
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 60000);
  };

  const run = async (manifestUrl, filename) => {
    state.phase = "manifest";
    state.error = null;
    state.done = 0;
    state.total = 0;

    let url = manifestUrl;
    let text = await (await get(url)).text();
    if (text.indexOf("#EXT-X-STREAM-INF") !== -1) {
      const variant = pickVariant(text, url);
      if (!variant) { throw new Error("no rendition in the master playlist"); }
      url = variant;
      text = await (await get(url)).text();
    }

    const { segments, map } = parseMedia(text, url);
    if (!segments.length) { throw new Error("no segments in the playlist"); }

    state.phase = "fetching";
    state.total = segments.length;

    const parts = [];
    if (map) { parts.push(await bytesOf(map.url, map.range)); }

    // Sequential on purpose: a browser will happily open sixty sockets to one CDN and be rate
    // limited for it, and the segments must be concatenated in order anyway.
    for (const segment of segments) {
      let buf = await bytesOf(segment.url, segment.range);
      if (segment.key && segment.key.method === "AES-128") {
        buf = await crypto.subtle.decrypt(
          { name: "AES-CBC", iv: ivFor(segment) }, await cryptoKey(segment.key.uri), buf);
      }
      parts.push(buf);
      state.done += 1;
    }

    state.phase = "saving";
    save(parts, filename);
    state.phase = "done";
  };

  window.__skMedia = {
    start(manifestUrl, filename) {
      if (state.phase !== "idle" && state.phase !== "done" && state.phase !== "error") { return; }
      run(manifestUrl, filename).catch((e) => {
        state.phase = "error";
        state.error = String((e && e.message) || e);
      });
    },
    progress() {
      return { phase: state.phase, done: state.done, total: state.total, error: state.error };
    },
  };
})();
