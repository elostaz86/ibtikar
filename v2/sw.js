/* ابتكار — سيرفس وركر
   القاعدة: أي تحديث للواجهة لازم يغيّر SW_VERSION، وده بيغيّر اسم الكاش
   فالمتصفح مايستخدمش نسخة قديمة من الملفات. */
const SW_VERSION = 'v2-144';
const CACHE = 'servefy-' + SW_VERSION;
const ASSETS = [
  './',
  './index.html?v=144',
  './app.js?v=144',
  './cureq.js?v=144',
  './editor.js?v=144',
  './styles.css?v=144',
  './webauthn.js?v=144',
  './manifest.json',
  './notif-icon.png'
];

/* النسخة الجديدة بتاخد السيطرة على طول — من غير ما نستنى قفل التطبيق */
self.addEventListener('install', (e) => {
  try { self.skipWaiting(); } catch (err) { /* تجاهل */ }
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  try { e.waitUntil(self.clients.claim()); } catch (err) { /* تجاهل */ }
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.indexOf('servefy-') === 0).map((k) => caches.delete(k))))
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
          return caches.match('./index.html?v=144').then((x) => x || caches.match('./index.html'));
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

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'CLEAR_CACHE') {
    e.waitUntil(
      caches.keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .then(() => self.skipWaiting())
    );
  }
});

/* ---------- إشعارات Web Push (VAPID) ----------
   ملحوظة v136: بلوك فايربيز القديم اتشال. كان بيسحب سكربتين من جوجل في كل
   تشغيل للـ SW وبيسجّل مستمع push وnotificationclick تاني — والاشتراك بقى
   Web Push مباشر، فمفيش لازمة ليه. */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { try { d = { body: e.data ? e.data.text() : '' }; } catch (e2) { d = {}; } }
  const title = d.title || 'ابتكار';
  const body = d.body || d.message || '';
  if (!title && !body) return;
  const tag = d.tag || ('ibtak-' + Date.now());
  const opts = {
    body: body,
    icon: '../icon-192.png',
    badge: './notif-icon.png',
    dir: 'rtl',
    lang: 'ar',
    tag: tag,
    renotify: true,
    vibrate: [140, 70, 140, 70, 260],
    data: { url: d.url || './' },
  };
  e.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener('notificationclick', (e) => {
  try { e.notification.close(); } catch (err) { /* تجاهل */ }
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.indexOf(self.registration.scope) === 0) {
          try { c.focus(); } catch (err) { /* تجاهل */ }
          return null;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      return null;
    })
  );
});
