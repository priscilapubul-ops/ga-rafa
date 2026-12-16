// Service worker: guarda los archivos de la app para que abra rápido y sin conexión.
// Al publicar una versión nueva, subí el número de VERSION.
const VERSION = "garafa-v15";
const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/app.css",
  "js/app.js",
  "js/config.js",
  "js/dates.js",
  "js/recurrence.js",
  "js/store.js",
  "js/ui.js",
  "js/members.js",
  "js/calendar.js",
  "js/digest.js",
  "js/importer.js",
  "js/shopping.js",
  "js/receipts.js",
  "js/stats.js",
  "js/money.js",
  "js/expenses.js",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "fonts/nunito-latin-400-normal.woff2",
  "fonts/nunito-latin-700-normal.woff2",
  "fonts/nunito-latin-800-normal.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// Avisos (resumen diario). Llegan como mensajes de datos de Firebase Cloud Messaging.
self.addEventListener("push", (e) => {
  let payload = {};
  try {
    payload = e.data ? e.data.json() : {};
  } catch {
    payload = { data: { body: e.data?.text() } };
  }
  const d = payload.data || payload.notification || {};
  e.waitUntil(
    self.registration.showNotification(d.title || "Ga-Rafa", {
      body: d.body || "",
      icon: "icons/icon-192.png",
      badge: "icons/icon-192.png",
      tag: "garafa-resumen",
      data: { url: d.url || "./#/hoy" },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "./#/hoy";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.registration.scope));
      return open ? open.focus().then((c) => c.navigate?.(url)) : self.clients.openWindow(url);
    })
  );
});

// Archivos propios: primero la red (para tener siempre lo último) y, sin conexión, la copia guardada.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
  );
});
