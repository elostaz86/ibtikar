/* ابتكار — سيرفس وركر
   القاعدة: أي تحديث للواجهة لازم يغيّر SW_VERSION، وده بيغيّر اسم الكاش
   فالمتصفح مايستخدمش نسخة قديمة من الملفات. */
const SW_VERSION = 'v2-135';
const CACHE = 'servefy-' + SW_VERSION;
const ASSETS = [
  './',
  './index.html?v=135',
  './app.js?v=135',
  './cureq.js?v=135',
  './editor.js?v=135',
  './styles.css?v=135',
  './webauthn.js?v=135',
  './manifest.json',
  './notif-icon.png'
];

/* ملحوظة مهمة: مفيش skipWaiting ولا clients.claim.
   يعني النسخة الجديدة بتتحمّل وتستنى، وما بتاخدش السيطرة على الصفحة المفتوحة —
   عشان كده مفيش أي إعادة رسم أو وميض والتطبيق شغال. بتشتغل مع أول فتحة بعد كده. */
self.addEventListener('install', (e) => {
  /* النسخة الجديدة بتاخد السيطرة على طول — من غير ما نستنى قفل التطبيق */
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
          return caches.match('./index.html?v=135').then((x) => x || caches.match('./index.html'));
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

/* ---------- إشعارات Firebase (الإعدادات جوّه الملف — الرابط ثابت من غير ?v=) ---------- */
try {
  const FCM = {
    apiKey: 'AIzaSyBiqtAZs-rGDJGObVSiXxlRKLyj_cVIaX0',
    authDomain: 'servefy-push.firebaseapp.com',
    projectId: 'servefy-push',
    messagingSenderId: '240578502816',
    appId: '1:240578502816:web:21825e2d8c91dc5384a9c5',
  };
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
  if (firebase.apps && !firebase.apps.length) firebase.initializeApp(FCM);
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const n = (payload && (payload.notification || {})) || {};
    const d = (payload && payload.data) || {};
    /* لو الرسالة فيها notification block، Firebase بيعرضها لوحده — منعرضهاش تاني */
    if (n && (n.title || n.body)) return;
    const body = d.body || d.message || '';
    self.registration.showNotification('ابتكار', { body, icon: '../icon-192.png', badge: './notif-icon.png', dir: 'rtl', lang: 'ar', vibrate: [140, 70, 140, 70, 260], data: d });
  });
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

/* ---------- إشعارات Web Push (VAPID) ---------- */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { try { d = { body: e.data ? e.data.text() : '' }; } catch (e2) { d = {}; } }
  const title = d.title || 'ابتكار';
  const opts = {
    body: d.body || '',
    icon: '../icon-192.png',
    badge: './notif-icon.png',
    dir: 'rtl',
    lang: 'ar',
    tag: d.tag || 'ibtikar',
    data: { url: d.url || './' },
  };
  e.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.indexOf(self.location.origin) === 0) { try { c.focus(); } catch (err) { /* تجاهل */ } return null; }
    }
    return self.clients.openWindow(url);
  }));
});
