/* سيرفي — service worker بسيط: يخلي الأبليكيشن يفتح من غير نت */
const CACHE = "servefy-v1";
const ASSETS = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; /* العدّادات وأي حاجة برّه بتعدي على النت */

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "CLEAR_CACHE") {
    e.waitUntil(
      caches.keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .then(() => self.skipWaiting())
    );
  }
});

/* =====================  إشعارات (Firebase Cloud Messaging)  =====================
   الإعدادات بتيجي في رابط التسجيل من التطبيق (نفس المكان الواحد في الكود).
   لو الشبكة مش متاحة أو Firebase فشل، الـ service worker بيكمل عادي ويشتغل أوفلاين. */
const _q = new URL(self.location.href).searchParams;
const _fcm = {
  apiKey: _q.get("apiKey") || "",
  authDomain: _q.get("authDomain") || "",
  projectId: _q.get("projectId") || "",
  messagingSenderId: _q.get("messagingSenderId") || "",
  appId: _q.get("appId") || ""
};
if (_fcm.apiKey && _fcm.projectId && _fcm.appId) {
  try {
    importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
    importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
    if (!firebase.apps.length) firebase.initializeApp(_fcm);
    const _msg = firebase.messaging();
    _msg.onBackgroundMessage((payload) => {
      const n = (payload && payload.notification) || {};
      const d = (payload && payload.data) || {};
      self.registration.showNotification(n.title || d.title || "سيرفي", {
        body: n.body || d.body || "عندك تنبيه جديد.",
        icon: "./icon-192.png",
        badge: "./icon-192.png",
        dir: "rtl",
        lang: "ar",
        tag: d.tag || "servefy",
        data: { url: d.url || "./" }
      });
    });
  } catch (e) { /* من غير نت: نكمل عادي */ }
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.indexOf(self.registration.scope) === 0 && "focus" in c) return c.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
