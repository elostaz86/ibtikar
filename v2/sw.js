/* ابتكار — سيرفس وركر (v149)
   القواعد:
   ١) أي تعديل في أي ملف واجهة لازم يغيّر SW_VERSION *و* رقم ?v= في index.html
      مع بعض — الكاش بيتسمّى بالنسخة، فأي نسخة جديدة بتبدأ من كاش فاضي.
   ٢) الصفحة (HTML) بتيجي من الشبكة الأول — عشان أي تحديث يبان فورًا.
   ٣) الملفات الثابتة (app.js, styles.css, cureq.js...) بقت «الكاش الأول».
      اسمها فيه رقم النسخة (?v=147) يعني محتواها ما بيتغيّرش، فمفيش أي لزوم
      نستنى الشبكة في كل فتحة — وده كان سبب بطء الفتح: كل فتحة كانت بتنزّل
      الواجهة كلها من الأول تاني (حوالي ٢٨٥ كيلو).
   ٤) version.json عمره ما يتخزن — بيتقري من الشبكة كل مرة. */
const SW_VERSION = 'v2-149';
const CACHE = 'servefy-' + SW_VERSION;
const V = '?v=149';
const ASSETS = [
  './',
  './index.html' + V,
  './app.js' + V,
  './cureq.js' + V,
  './styles.css' + V,
  './webauthn.js' + V,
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

/* الملفات الثابتة: الكاش الأول، والشبكة بس لو مش موجود */
async function cacheFirst(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) {
    const copy = res.clone();
    try { await c.put(req, copy); } catch (e) { /* تجاهل */ }
  }
  return res;
}

/* الصفحة: الشبكة الأول، والكاش بس لو مفيش نت */
async function networkFirstHtml(req) {
  const c = await caches.open(CACHE);
  try {
    const res = await fetch(req, { cache: 'no-store' });
    if (res && res.ok) {
      const copy = res.clone();
      try { await c.put(req, copy); } catch (e) { /* تجاهل */ }
    }
    return res;
  } catch (err) {
    const r = await c.match(req);
    if (r) return r;
    const f = (await c.match('./index.html' + V)) || (await c.match('./index.html'));
    if (f) return f;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; /* الـ API على دومين تاني — مفيش تدخل */

  /* نسخة التطبيق لازم تتقري من الشبكة — لو اتخزنت، التحديث ما هيبانش */
  if (/\/version\.json$/.test(url.pathname)) return;

  if (req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') >= 0) {
    e.respondWith(networkFirstHtml(req));
    return;
  }

  e.respondWith(cacheFirst(req));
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

/* ---------- إشعارات Web Push (VAPID) ---------- */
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
