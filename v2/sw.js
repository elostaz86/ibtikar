/* ابتكار — سيرفس وركر
   القاعدة: أي تحديث للواجهة لازم يغيّر SW_VERSION، وده بيغيّر اسم الكاش
   فالمتصفح مايستخدمش نسخة قديمة من الملفات. */
const SW_VERSION = 'v2-39';
const CACHE = 'servefy-' + SW_VERSION;
const ASSETS = [
  './',
  './index.html?v=39',
  './app.js?v=39',
  './editor.js?v=39',
  './styles.css?v=39',
  './webauthn.js?v=39',
  './manifest.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).catch(() => {}).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.indexOf('servefy-') === 0).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; /* الـ API على دومين تاني — مفيش تدخل */

  /* الصفحات: الشبكة الأول عشان أي تحديث يبان فورًا، والكاش بس لو مفيش نت */
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') >= 0) {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => {
          if (r) return r;
          return caches.match('./index.html?v=39').then((x) => x || caches.match('./index.html'));
        }))
    );
    return;
  }

  /* الملفات: الشبكة الأول (عشان أي تحديث يبان فورًا)، والكاش لو مفيش نت */
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

/* ---------- إشعارات Firebase (لو الإعدادات جاية في الرابط) ---------- */
try {
  const q = new URL(location.href).searchParams;
  const cfg = {
    apiKey: q.get('apiKey'), authDomain: q.get('authDomain'), projectId: q.get('projectId'),
    messagingSenderId: q.get('messagingSenderId'), appId: q.get('appId'),
  };
  if (cfg.apiKey && cfg.projectId && cfg.messagingSenderId && cfg.appId) {
    importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
    importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
    if (firebase.apps && !firebase.apps.length) firebase.initializeApp(cfg);
    const messaging = firebase.messaging();
    messaging.onBackgroundMessage((payload) => {
      const n = (payload && (payload.notification || {})) || {};
      const d = (payload && payload.data) || {};
      /* لو الرسالة فيها notification block، Firebase بيعرضها لوحده — منعرضهاش تاني */
      if (n && (n.title || n.body)) return;
      /* رسائل data-only: اسم التطبيق دايمًا «ابتكار» */
      const body = d.body || d.message || '';
      self.registration.showNotification('ابتكار', { body, icon: './icon-192.png', badge: './icon-192.png', data: d });
    });
  }
} catch (e) { /* مفيش نت أو Firebase مش متاح — نتجاهل */ }

self.addEventListener('notificationclick', (event) => {
  try {
    event.notification.close();
    event.waitUntil(clients.matchAll({ type: 'window' }).then((list) => {
      for (const c of list) { if (c.url.indexOf('/ibtikar/') >= 0 && 'focus' in c) return c.focus(); }
      if (clients.openWindow) return clients.openWindow('./');
    }));
  } catch (e) { /* تجاهل */ }
});
