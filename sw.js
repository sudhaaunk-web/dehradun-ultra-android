const cacheName = "dehradun-ultra-app-v4";
const assets = ["index.html","app.js?v=4","mobile.js?v=4","style.css?v=4","manifest.webmanifest","icon-192.png","icon-512.png"];
const shell = path => new URL(path,self.registration.scope).href;
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets.map(shell))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  const ownPrefix = "dehradun-ultra-app-";
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(ownPrefix) && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const {request} = event;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.open(cacheName).then(cache => cache.match(shell("index.html")))));
  } else if (assets.some(path => shell(path) === request.url)) {
    event.respondWith(caches.open(cacheName).then(async cache => await cache.match(request) || fetch(request)));
  }
});
