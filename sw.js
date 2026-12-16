// Service worker: guarda los archivos de la app para que abra rápido y sin conexión.
// Al publicar una versión nueva, subí el número de VERSION.
const VERSION = "garafa-v16";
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
      data: { url: d.url || "./#/hoy", taskIds: d.taskIds || "" },
      actions: d.taskIds ? [{ action: "snooze", title: "⏰ Mañana" }] : [],
    })
  );
});

// ---------- "Mañana": posponer las tareas del aviso sin abrir la app ----------
// Usa la sesión de Firebase que la app guarda en este navegador para pedir un token
// y actualizar Firestore por su API web. Los mismos datos que js/config.js (no son secretos).
const FIREBASE = { apiKey: "AIzaSyDB1uTeq_ADZ_gLZVQ60xbBlWxiuNGVbKg", projectId: "ga-rafa" };

function readAuthUser() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("firebaseLocalStorageDb");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      try {
        const tx = open.result.transaction("firebaseLocalStorage", "readonly");
        const req = tx.objectStore("firebaseLocalStorage").getAll();
        req.onsuccess = () => {
          const row = req.result.find((r) => String(r.fbase_key).startsWith(`firebase:authUser:${FIREBASE.apiKey}`));
          resolve(row?.value || null);
        };
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    };
  });
}

async function idToken() {
  const u = await readAuthUser();
  const sts = u?.stsTokenManager;
  if (!sts) throw new Error("sin sesión");
  if (sts.accessToken && sts.expirationTime > Date.now() + 60_000) return sts.accessToken;
  const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${FIREBASE.apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(sts.refreshToken)}`,
  });
  if (!res.ok) throw new Error("token " + res.status);
  return (await res.json()).id_token;
}

function tomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function snooze(taskIds) {
  const token = await idToken();
  const due = tomorrow();
  const base = `https://firestore.googleapis.com/v1/projects/${FIREBASE.projectId}/databases/(default)/documents/tasks`;
  let ok = 0;
  for (const id of taskIds) {
    const res = await fetch(
      `${base}/${encodeURIComponent(id)}?updateMask.fieldPaths=dueDate&updateMask.fieldPaths=calPending&currentDocument.exists=true`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        // calPending: la app mueve el evento del calendario la próxima vez que se abra.
        body: JSON.stringify({ fields: { dueDate: { stringValue: due }, calPending: { booleanValue: true } } }),
      }
    );
    if (res.ok) ok++;
  }
  return ok;
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  if (e.action === "snooze") {
    const ids = String(e.notification.data?.taskIds || "").split(",").filter(Boolean);
    e.waitUntil(
      snooze(ids)
        .then((n) =>
          self.registration.showNotification("Ga-Rafa", {
            body: n ? `Listo: ${n} tarea${n === 1 ? "" : "s"} para mañana ⏰` : "No se pudo posponer. Abrí la app para hacerlo.",
            icon: "icons/icon-192.png",
            tag: "garafa-resumen",
            silent: true,
          })
        )
        .catch(() =>
          self.registration.showNotification("Ga-Rafa", {
            body: "No se pudo posponer. Abrí la app para hacerlo.",
            icon: "icons/icon-192.png",
            tag: "garafa-resumen",
            silent: true,
          })
        )
    );
    return;
  }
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
