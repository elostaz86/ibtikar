/* ابتكار — سيرفس وركر
   القاعدة: أي تحديث للواجهة لازم يغيّر SW_VERSION، وده بيغيّر اسم الكاش
   فالمتصفح مايستخدمش نسخة قديمة من الملفات. */
const SW_VERSION = 'v2-33';
const CACHE = 'servefy-' + SW_VERSION;
const ASSETS = [
  './',
  './index.html?v=33',
  './app.js?v=33',
  './editor.js?v=33',
  './styles.css?v=33',
  './webauthn.js?v=33',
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
          return caches.match('./index.html?v=33').then((x) => x || caches.match('./index.html'));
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
