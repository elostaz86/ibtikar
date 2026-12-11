/* سيرفي — service worker للإشعارات (Firebase Cloud Messaging)
   الإعدادات بتيجي من التطبيق نفسه وقت التسجيل (نفس المكان الواحد في الكود). */
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

const q = new URL(self.location.href).searchParams;
const cfg = {
  apiKey: q.get("apiKey") || "",
  authDomain: q.get("authDomain") || "",
  projectId: q.get("projectId") || "",
  messagingSenderId: q.get("messagingSenderId") || "",
  appId: q.get("appId") || ""
};

try { firebase.initializeApp(cfg); } catch (e) {}

let messaging = null;
try { messaging = firebase.messaging(); } catch (e) {}

if (messaging) {
  messaging.onBackgroundMessage((payload) => {
    const n = (payload && payload.notification) || {};
    const d = (payload && payload.data) || {};
    const title = n.title || d.title || "سيرفي";
    const body = n.body || d.body || "عندك تنبيه جديد.";
    self.registration.showNotification(title, {
      body: body,
      icon: "../icon-192.png",
      badge: "../icon-192.png",
      dir: "rtl",
      lang: "ar",
      tag: d.tag || "servefy",
      data: { url: d.url || "../" }
    });
  });
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "../";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.indexOf(self.registration.scope) === 0 && "focus" in c) return c.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
