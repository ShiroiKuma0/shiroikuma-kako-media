// Enough of the WebExtension API to let the real popup.js run in a plain page, so the geometry
// measured here is the geometry the popup actually has rather than a hand-copied imitation.
const PIX = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";

const ITEMS = [
  {url: "https://cdn.example.com/media/2026/08/a-fairly-long-photograph-name-2048.jpg?Policy=eyJTdGF0ZW1lbnQiOlt7IlJlc291cmNlIjoiaHR0cHM6Ly9jZG4uZXhhbXBsZS5jb20v", kind: "image", w: 2048, h: 1365, poster: null, thumb: PIX, furniture: false, stream: null},
  {url: "https://cdn.example.com/media/2026/08/clip-source.mp4", kind: "video", w: 1920, h: 1080, poster: null, thumb: PIX, furniture: false, stream: null},
  {url: "blob:https://example.com/9f2c1a44-1111-2222-3333-444455556666", kind: "video", w: 1280, h: 720, poster: null, thumb: null, furniture: false, stream: "https://cdn.example.com/hls/master.m3u8"},
  {url: "https://cdn.example.com/media/2026/08/another-picture-1600.png", kind: "image", w: 1600, h: 900, poster: null, thumb: PIX, furniture: false, stream: null},
  {url: "https://cdn.example.com/i/avatar-48.png", kind: "image", w: 48, h: 48, poster: null, thumb: PIX, furniture: true, stream: null},
  {url: "blob:https://example.com/deadbeef-0000-0000-0000-000000000000", kind: "video", w: 640, h: 360, poster: null, thumb: null, furniture: false, stream: null},
  {url: "https://www.youtube.com/watch?v=DZTgLBZ9Zuc", kind: "embed", w: 960, h: 540, poster: null, thumb: null, furniture: false, stream: null, title: "A film embedded from another site"},
];

window.chrome = {
  runtime: {
    lastError: undefined,
    getManifest: () => ({version: "1.0.1.12"}),
    getURL: (p) => new URL(p, location.href).href,
  },
  tabs: {
    create(o, cb) { if (cb) { cb({id: 8}); } },
    query(q, cb) { cb([{id: 7, windowId: 3, url: "https://example.com/gallery"}]); },
    executeScript(a, b, c) {
      const cb = typeof c === "function" ? c : (typeof b === "function" ? b : a);
      if (typeof cb === "function") { cb([ITEMS.slice()]); }
    },
  },
  // messages.js is written by run.sh from src/_locales/$LOCALE, so both languages can be measured.
  i18n: {
    getMessage(key, subs) {
      const m = (window.__messages || {})[key];
      if (!m) { return ""; }
      return m.message.replace(/\$(\d)/g, (all, n) => (subs || [])[n - 1] || "");
    },
  },
  downloads: {download(o, cb) { if (cb) { cb(1); } }},
  extension: {getViews: () => []},
  permissions: {
    contains(p, cb) { if (cb) { cb(window.__stubGranted === true); } },
    request(p, cb) { if (cb) { cb(false); } },
    remove(p, cb) { if (cb) { cb(true); } },
  },
  windows: {
    WINDOW_ID_NONE: -1,
    create(o, cb) { if (cb) { cb({id: 1}); } },
    remove(id, cb) { if (cb) { cb(); } },
    get(id, cb) { if (cb) { cb(null); } },
    getCurrent(cb) { cb({id: 9}); },
    onFocusChanged: {addListener() {}},
  },
};
