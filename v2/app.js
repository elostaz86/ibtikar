/* ابتكار — لودر مؤقت
   الكود الفعلي مقسوم على app.part1.js + app.part2.js (حد المحرر على GitHub ٢٥٦ كيلو).
   بيجيبهم نص واحد ويعمل منهم Blob ويتحقن كـ classic script في الـglobal scope —
   يعني نفس سلوك app.js الأصلي بالحرف. أول ما يتوفر توكين رفع، الملف ده بيترجع ملف واحد. */
(function () {
  'use strict';
  var PARTS = ['./app.part1.js?v=67', './app.part2.js?v=67'];
  var fail = function (msg) {
    try {
      document.body.innerHTML = '<div style="padding:28px 18px;font-family:Tahoma,Arial,sans-serif;text-align:center;color:#a52020;line-height:1.8">' +
        '<b style="font-size:18px">مش قادر أحمّل ملفات التطبيق</b><br>' +
        'جرّب تحدّث الصفحة، ولو المشكلة فضلت ابعت الرسالة دي لمسؤول النظام.<br>' +
        '<span style="color:#6b7789;font-size:12px">' + String(msg || '') + '</span></div>';
    } catch (e) { /* تجاهل */ }
  };
  var get = function (u) {
    return fetch(u, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' — ' + u);
      return r.text();
    });
  };
  Promise.all(PARTS.map(get)).then(function (txt) {
    var blob = new Blob([txt.join('')], { type: 'text/javascript' });
    var url = URL.createObjectURL(blob);
    var s = document.createElement('script');
    s.src = url;
    s.onload = function () { setTimeout(function () { URL.revokeObjectURL(url); }, 4000); };
    s.onerror = function () { fail('script error'); };
    document.head.appendChild(s);
  }).catch(function (e) { fail(e && e.message ? e.message : e); });
})();
