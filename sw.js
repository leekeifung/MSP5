// MSP5 service worker: network first, so new units appear at once; the cache is only for offline.
// Other sites on this origin (MSP2, MSP4) share the cache storage: only touch "msp5-" caches.
const CACHE = "msp5-pwa-v3";
const SCOPE = new URL("./", self.location.href);

// Enough to open the hub and the app pages offline. Lesson pages are cached when visited.
const SHELL = [
  "./", "index.html", "manifest.webmanifest",
  "css/theme.css", "css/dictation.css", "css/chinese.css", "js/chinese-player.js",
  "assets/icons/icon.svg", "assets/icons/apple-touch-icon.png", "assets/icons/icon-192.png",
  "app/dashboard.html", "app/dashboard.js", "app/practice.html", "app/practice.js",
  "app/dictation.html", "app/dictation.js", "app/teacher-log.js",
  "app/chinese-dictation.html", "app/chinese-dictation.js",
  "js/adapters.js", "js/bridge.js", "js/catalog.js", "js/catalog-logic.js", "js/chinese-logic.js",
  "js/cloud-sync.js", "js/config.js", "js/dictation-logic.js", "js/export-csv.js", "js/filters.js",
  "js/profile.js", "js/pwa.js", "js/tracker.js", "js/tts-engine.js",
  "data/catalog.json", "data/units/j5-dec.json", "data/units/chi-2027-01-05-terracotta.json"
];

self.addEventListener("install", event => {
  self.skipWaiting();
  // One missing file must not stop the others from being cached.
  event.waitUntil(caches.open(CACHE).then(cache =>
    Promise.allSettled(SHELL.map(path => cache.add(new Request(new URL(path, SCOPE), { cache: "no-cache" }))))));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith("msp5-") && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

// An installed app has no Back button, so the offline notice needs its own way home.
function offlinePage() {
  return new Response(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>MSP5 ｜ 離線</title>
<body style="font:18px system-ui;padding:48px 20px;text-align:center">
<p>目前離線，這一頁未曾儲存在本機。</p>
<p><a href="${new URL("index.html", SCOPE)}" style="display:inline-block;padding:12px 20px">← 返回首頁</a></p>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function networkFirst(request) {
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response.status === 200) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
    }
    return response;
  } catch (error) {
    const cache = await caches.open(CACHE);
    const page = request.mode === "navigate";
    // app/dictation.html?unit=... is the same file for every unit.
    const saved = await cache.match(request) || (page && await cache.match(request, { ignoreSearch: true }));
    if (saved) return saved;
    if (page) return offlinePage();
    throw error;
  }
}

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  // Leave writes and other origins (Firebase, Firestore, Google APIs, fonts, CDNs) to the browser.
  if (request.method !== "GET" || url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  event.respondWith(networkFirst(request));
});
