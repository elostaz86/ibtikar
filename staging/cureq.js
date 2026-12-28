/* ============================================================
   شاشات طلب العهدة — طلباتي / المطلوب مني / التحويل والتسوية /
   التذكير بالتسوية / الإشعارات. بتشتغل جوه شاشة الأقسام (#hmBody).
   ============================================================ */
(function () {
  const B = () => window.__IBT || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dt = (ts) => {
    if (!ts) return '—';
    try { return new Date(Number(ts)).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return '—'; }
  };
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const toArNum = (n) => String(Number(n) || 0).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
  /* ضغط الصور قبل الرفع — نفس فكرة صور السيرفي */
  function compressImage(file, maxSide, quality) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          try {
            const sc = Math.min(1, (maxSide || 1280) / Math.max(img.width || 1, img.height || 1));
            const w = Math.max(1, Math.round((img.width || 1) * sc));
            const h = Math.max(1, Math.round((img.height || 1) * sc));
            const cv = document.createElement('canvas');
            cv.width = w; cv.height = h;
            cv.getContext('2d').drawImage(img, 0, 0, w, h);
            resolve(cv.toDataURL('image/jpeg', quality || 0.7));
          } catch (e) { reject(e); }
        };
        img.onerror = () => reject(new Error('صورة مش مقروءة'));
        img.src = String(fr.result);
      };
      fr.onerror = () => reject(new Error('مش قادر أقرا الصورة'));
      fr.readAsDataURL(file);
    });
  }

  let S = { tab: 'mine', list: [], todo: [], acc: [], approvers: [], accountant: false, loaded: false, filterDays: 0, targets: [], picked: {}, newPhotos: [], clearFiles: [], receipts: [], summary: null };

  function api(path, opts) {
    const f = B().api;
    if (!f) return Promise.reject(new Error('مش جاهز'));
    return f(path, opts);
  }
  function toast(m) { try { B().toast(m); } catch (e) { /* تجاهل */ } }

  const REMIND_AFTER_MIN = 10;   /* نفس رقم السيرفر */
  const REMIND_COOLDOWN = { requester: 10, manager: 0, admin: 0 }; /* 0 = مفيش قفل */
  const REMIND_BTN_LABEL = 'تذكير بالعهد'; /* الاسم في متغير واحد لو اتغير */
  function remindLockKey() { return 'srv2.remindAt'; }
  function remindCooldownMin() {
    const u = (B().state && B().state.user) || {};
    if (u.role === 'admin') return REMIND_COOLDOWN.admin;
    if (u.role === 'manager') return REMIND_COOLDOWN.manager;
    return REMIND_COOLDOWN.requester;
  }
  function remindLockLeft() {
    const mins = remindCooldownMin();
    if (mins <= 0) return 0;
    try {
      const at = Number(localStorage.getItem(remindLockKey()) || 0);
      if (!at) return 0;
      const left = mins * 60000 - (Date.now() - at);
      return left > 0 ? Math.ceil(left / 60000) : 0;
    } catch (e) { return 0; }
  }
  function setRemindLock() { try { localStorage.setItem(remindLockKey(), String(Date.now())); } catch (e) { /* تجاهل */ } }
  const ST_LABEL = {
    p1: 'مستني الموافقة الأولى', p2: 'مستني الموافقة التانية',
    approved: 'معتمد — مستني التحويل من المحاسب',
    transferred: 'اتحوّل — مستني تأكيد استلامك للمبلغ',
    received: 'استلمت المبلغ — مستني تسويتك',
    clearing: 'التسوية اترفعت — مستني اعتماد المحاسب',
    settled: 'تم التسوية',
    cleared: 'تم التسوية', returned: 'رجع للتعديل', closed: 'مقفول',
  };
  const ST_COLOR = {
    p1: '#b26a00', p2: '#b26a00', approved: '#123c78', transferred: '#123c78',
    received: '#b26a00', clearing: '#b26a00', settled: '#0f9d4f',
    cleared: '#0f9d4f', returned: '#b23a3a', closed: '#6b7789',
  };

  /* ---------- نغمة + اهتزاز ---------- */
  let actx = null;
  function beep(kind) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = actx || new AC();
      if (actx.state === 'suspended') actx.resume();
      const notes = kind === 'error' ? [420, 300] : [660, 880];
      notes.forEach((f, i) => {
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        const t0 = actx.currentTime + i * 0.16;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
        o.connect(g); g.connect(actx.destination);
        o.start(t0); o.stop(t0 + 0.17);
      });
    } catch (e) { /* الصوت مش أساسي */ }
  }
  function buzz() { try { if (navigator.vibrate) navigator.vibrate([140, 70, 140, 70, 260]); } catch (e) { /* تجاهل */ } }
  function alertNew() { beep(); buzz(); }

  /* ---------- إشعارات ---------- */
  let lastUnread = null;
  async function pollNotifs(quiet) {
    try {
      const d = await api('/api/notif');
      const unread = Number(d.unread || 0);
      if (!quiet && lastUnread !== null && unread > lastUnread) { alertNew(); toast('عندك إشعار جديد'); }
      lastUnread = unread;
      paintBell(unread);
      return d;
    } catch (e) { return null; }
  }
  function paintBell(n) {
    const el = document.getElementById('cqBell');
    if (!el) return;
    el.innerHTML = 'الإشعارات' + (n ? ' <span style="background:#d33a3a;color:#fff;border-radius:10px;padding:0 6px;font-size:11px">' + n + '</span>' : '');
  }
  let pollTimer = null;
  function startPoll() {
    if (pollTimer) return;
    pollTimer = setInterval(() => pollNotifs(false), 45000);
  }

  /* ---------- تحميل ---------- */
  async function load() {
    const [mine, todo, appr] = await Promise.all([
      api('/api/cureq/list?scope=mine').catch(() => ({ requests: [] })),
      api('/api/cureq/list?scope=todo').catch(() => ({ requests: [], accountant: false })),
      api('/api/cureq/approvers').catch(() => ({ approvers: [] })),
    ]);
    S.list = mine.requests || [];
    S.todo = todo.requests || [];
    S.accountant = !!todo.accountant;
    S.acc = S.todo.filter((r) => r.status === 'approved' || r.status === 'transferred' || r.status === 'clearing');
    S.approvers = appr.approvers || [];
    S.loaded = true;
    S.summary = null;
    paint();
  }

  /* ---------- رسم ---------- */
  function render(body) {
    body.innerHTML = '<div id="cqWrap" style="padding:12px 12px 90px"></div>';
    if (!S.loaded) { load().catch(() => { document.getElementById('cqWrap').innerHTML = '<div class="empty">مش قادر أجيب الطلبات</div>'; }); }
    else paint();
    startPoll();
    pollNotifs(true);
  }

  function paint() {
    const wrap = document.getElementById('cqWrap');
    if (!wrap) return;
    const tabs = [
      ['mine', 'طلباتي', S.list.length],
      ['todo', 'المطلوب مني', S.todo.length],
    ];
    if (S.accountant) tabs.push(['acc', 'تحويل وتسوية', S.acc.length]);
    wrap.innerHTML =
      '<div class="row" style="display:flex;gap:6px;align-items:center;margin-bottom:10px">' +
        '<button class="btn btn-sm btn-ghost" id="cqBack" style="flex:none">‹ الأقسام</button>' +
        '<button class="btn btn-sm btn-soft" id="cqBell" style="flex:none;margin-inline-start:auto">الإشعارات</button>' +
      '</div>' +
      '<div class="tabs" style="display:flex;gap:6px;margin-bottom:10px">' +
        tabs.map(([k, label, n]) =>
          '<button class="tab' + (S.tab === k ? ' on' : '') + '" data-cqtab="' + k + '">' + esc(label) + (n ? ' (' + n + ')' : '') + '</button>'
        ).join('') +
      '</div>' +
      '<div id="cqSum" style="display:flex;gap:6px;margin-bottom:10px"></div>' +
      '<button class="btn btn-primary btn-wide" id="cqNew" style="margin-bottom:8px">+ طلب عهدة جديد</button>' +
      '<button class="btn btn-soft btn-wide" id="cqRemindStuck" style="margin-bottom:12px">🔔 ' + REMIND_BTN_LABEL + '</button>' +
      '<div id="cqBody"></div>';
    paintSummary();
    document.getElementById('cqBack').onclick = () => { const b = B(); if (b.goHome) b.goHome(); };
    document.getElementById('cqBell').onclick = openNotifs;
    document.getElementById('cqNew').onclick = newForm;
    const rsBtn = document.getElementById('cqRemindStuck');
    if (rsBtn) {
      const paintLock = () => {
        const left = remindLockLeft();
        rsBtn.disabled = left > 0;
        rsBtn.textContent = left > 0 ? ('⏳ ' + REMIND_BTN_LABEL + ' — باقي ' + toArNum(left) + ' دقيقة') : ('🔔 ' + REMIND_BTN_LABEL);
      };
      paintLock();
      rsBtn.onclick = async () => {
        rsBtn.disabled = true;
        try {
          const d = await api('/api/cureq/remind-stuck', { method: 'POST', body: {} });
          toast('اتبعت تذكير لـ' + toArNum((d && d.sent) || 0) + ' عهدة');
          setRemindLock();
          beep();
        } catch (e) { toast((e && e.message) || 'مفيش عهد واقفة تحتاج تذكير'); }
        paintLock();
      };
    }
    wrap.querySelectorAll('[data-cqtab]').forEach((b) => b.onclick = () => { S.tab = b.getAttribute('data-cqtab'); paint(); });
    paintTab();
  }

  async function paintSummary() {
    const box = document.getElementById('cqSum');
    if (!box) return;
    let d = S.summary;
    if (!d) {
      try { d = await api('/api/cureq/summary'); S.summary = d; } catch (e) { return; }
    }
    const cell = (label, box2, color) => '<div style="flex:1;padding:9px;border:1px solid #dde3ea;border-radius:12px;background:#fff;text-align:center">' +
      '<div style="font-size:11px;color:#6b7789;font-weight:800">' + esc(label) + '</div>' +
      '<div style="font-size:16px;font-weight:900;color:' + color + ';margin-top:2px">' + money((box2 || {}).amount || 0) + '</div>' +
      '<div style="font-size:10px;color:#93a0ad;margin-top:1px">' + toArNum((box2 || {}).count || 0) + ' طلب</div></div>';
    const accMode = d.mode === 'accountant';
    box.innerHTML = (accMode
      ? cell('طلبات معلقة', d.pending, '#b26a00') + cell('عهد لم يتم تسويتها', d.debt, '#b23a3a') + cell('عهد تم تسويتها', d.settled, '#0f9d4f')
      : cell('طلب معلق', d.pending, '#b26a00') + cell('مديونية لم يتم تسويتها', d.debt, '#b23a3a') + cell('تم تسويته', d.settled, '#0f9d4f'));
  }

  function paintTab() {
    const box = document.getElementById('cqBody');
    if (!box) return;
    const rows = S.tab === 'mine' ? S.list : (S.tab === 'todo' ? S.todo : S.acc);
    if (!rows.length) {
      box.innerHTML = '<div class="empty" style="padding:26px;text-align:center;color:#6b7789">' +
        (S.tab === 'mine' ? 'مفيش طلبات لسه — ابدأ بطلب جديد' : (S.tab === 'todo' ? 'مفيش حاجة مستنياك' : 'مفيش عهد مستنية تحويل أو تسوية')) + '</div>';
      return;
    }
    box.innerHTML = rows.map(card).join('');
    box.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => {
      const id = b.getAttribute('data-id');
      const act = b.getAttribute('data-act');
      const req = rows.filter((r) => r.id === id)[0];
      if (!req) return;
      if (act === 'approve') approveSheet(req);
      else if (act === 'reject') rejectSheet(req);
      else if (act === 'edit') editForm(req);
      else if (act === 'transfer') doTransfer(req);
      else if (act === 'clear') clearSheet(req);
      else if (act === 'log') logSheet(req);
      else if (act === 'del') deleteRequest(req);
      else if (act === 'received') doReceived(req);
      else if (act === 'notrec') doNotReceived(req);
      else if (act === 'settle') doSettle(req, true);
      else if (act === 'settlerej') doSettle(req, false);
      else if (act === 'photos') showPhotos(req);
      else if (act === 'clfiles') showClearanceFiles(req);
      else if (act === 'receipt') showReceipt(req);
    });
  }

  function card(r) {
    const p = r.payload || {};
    const st = r.status || p.status || 'p1';
    const who = [
      p.a1 ? 'أول: ' + p.a1.name : '',
      p.a2 ? 'تاني: ' + p.a2.name : '',
    ].filter(Boolean).join(' · ');
    const actions = [];
    if (S.tab === 'todo') {
      if (st === 'p1' || st === 'p2') { actions.push(['approve', 'موافقة', 'pri'], ['reject', 'رفض', '']); }
      if (st === 'approved' && S.accountant) actions.push(['transfer', 'تم التحويل', 'pri']);
      if (st === 'clearing' && S.accountant) actions.push(['settle', 'تم التسوية', 'pri'], ['settlerej', 'لم يتم التسوية', '']);
    }
    if (S.tab === 'mine' && st === 'transferred') {
      actions.push(['received', 'تم استلام المبلغ', 'pri'], ['notrec', 'لم يتم استلام المبلغ', '']);
    }
    if (S.tab === 'mine' && st === 'received') actions.push(['clear', 'تسوية العهدة', 'pri']);
    if (S.tab === 'mine' && ['p1', 'p2', 'returned'].includes(st)) actions.push(['edit', 'تعديل', '']);
    if (S.tab === 'mine' && ['p1', 'p2', 'returned', 'approved'].includes(st)) actions.push(['del', 'حذف الطلب', 'danger']);
    if (r.photo_count) actions.push(['photos', 'الصور (' + toArNum(r.photo_count) + ')', 'ghost']);
    if (p.clearance && p.clearance.files) actions.push(['clfiles', 'مرفقات التسوية (' + toArNum(p.clearance.files) + ')', 'ghost']);
    if (r.receipt_count) actions.push(['receipt', 'إيصال التحويل (' + toArNum(r.receipt_count) + ')', 'ghost']);
    actions.push(['log', 'السجل', 'ghost']);
    return '<div class="card" style="padding:12px;margin-bottom:10px;border:1px solid #dde3ea;border-radius:12px;background:#fff">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
        '<b style="font-size:15px">' + esc(r.title || 'طلب عهدة') + '</b>' +
        '<span style="font-size:12px;font-weight:800;color:' + (ST_COLOR[st] || '#333') + '">' + esc(ST_LABEL[st] || st) + '</span>' +
      '</div>' +
      '<div style="font-size:13px;color:#5b6b7a;margin-top:4px">' + esc(r.owner_name || '') + ' · ' + esc(r.date || '') +
        ' · <b>' + money(p.approved_total || p.total) + '</b></div>' +
      (who ? '<div style="font-size:12px;color:#6b7789;margin-top:3px">' + esc(who) + '</div>' : '') +
      (p.settle_reject && p.settle_reject.note ? '<div style="font-size:12px;color:#b23a3a;margin-top:3px">رجعت من المحاسب: ' + esc(p.settle_reject.note) + '</div>' : '') +
      (p.not_received ? '<div style="font-size:12px;color:#b26a00;margin-top:3px">الطالب قال إن المبلغ ماوصلش' + (p.not_received.note ? ': ' + esc(p.not_received.note) : '') + '</div>' : '') +
      '<div style="display:flex;gap:6px;margin-top:9px;flex-wrap:wrap">' +
        actions.map(([a, label, cls]) =>
          '<button class="btn btn-sm ' + (cls === 'pri' ? 'btn-primary' : (cls === 'ghost' ? 'btn-ghost' : (cls === 'danger' ? 'btn-soft' : 'btn-soft'))) + '"' +
            (cls === 'danger' ? ' style="color:#c0392b;border-color:#e6b3ac"' : '') +
            ' data-act="' + a + '" data-id="' + esc(r.id) + '">' + esc(label) + '</button>'
        ).join('') +
      '</div></div>';
  }

  /* ---------- حذف الطلب ---------- */
  function deleteRequest(r) {
    const p = r.payload || {};
    const msg = 'هتحذف الطلب نهائي من قوايمك وقوايم الموافقين؟\n' +
      (r.title || 'طلب عهدة') + ' · ' + money(p.approved_total || p.total);
    let ok = false;
    try { ok = window.confirm(msg); } catch (e) { ok = true; }
    if (!ok) return;
    api('/api/cureq/' + encodeURIComponent(r.id) + '/delete', { method: 'POST', body: {} })
      .then(() => { toast('الطلب اتحذف'); return load(); })
      .catch((e) => toast((e && e.message) || 'مش قادر أحذف الطلب'));
  }

  /* ---------- فورم طلب جديد ---------- */
  function itemsTable(items, editable) {
    const list = items && items.length ? items : B().cuItems().map((n) => ({ name: n, amount: 0, note: '' }));
    return '<div id="cqItems">' + list.map((it, i) =>
      '<div class="row" style="display:flex;gap:6px;align-items:center;margin-bottom:6px" data-i="' + i + '">' +
        '<span style="flex:1;font-size:13px">' + esc(it.name) + '</span>' +
        (editable
          ? '<input class="cq-amt" type="number" inputmode="decimal" step="0.01" value="' + (Number(it.amount) || '') + '" placeholder="0" style="width:88px;padding:6px;border:1px solid #dde3ea;border-radius:8px">' +
            '<input class="cq-note" type="text" value="' + esc(it.note || '') + '" placeholder="ملاحظة" style="width:110px;padding:6px;border:1px solid #dde3ea;border-radius:8px">'
          : '<b style="width:88px;text-align:center">' + (Number(it.amount) ? money(it.amount) : '—') + '</b>' +
            '<span style="width:110px;font-size:12px;color:#6b7789">' + esc(it.note || '') + '</span>') +
      '</div>').join('') + '</div>' +
      '<div style="display:flex;justify-content:space-between;margin-top:8px;font-weight:800">' +
        '<span>الإجمالي</span><span id="cqTotal">' + money(list.reduce((a, b) => a + (Number(b.amount) || 0), 0)) + '</span></div>';
  }

  function readItems() {
    const out = [];
    document.querySelectorAll('#cqItems [data-i]').forEach((row) => {
      const name = row.querySelector('span').textContent;
      const amt = row.querySelector('.cq-amt');
      const note = row.querySelector('.cq-note');
      out.push({ name: name, amount: parseFloat((amt && amt.value || '').replace(/[^0-9.\-]/g, '')) || 0, note: (note && note.value || '').trim() });
    });
    return out;
  }
  function bindTotals() {
    const upd = () => {
      const t = readItems().reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const el = document.getElementById('cqTotal');
      if (el) el.textContent = money(t);
    };
    document.querySelectorAll('#cqItems .cq-amt').forEach((i) => i.addEventListener('input', upd));
  }

  function newForm() {
    const wrap = document.getElementById('cqBody');
    wrap.innerHTML = '<div class="card" style="padding:14px;border:1px solid #dde3ea;border-radius:12px;background:#fff">' +
      '<h3 style="margin:0 0 10px">طلب عهدة جديد</h3>' +
      '<div id="cqWarn" class="hidden" style="margin:0 0 10px;padding:9px;border:1px solid #f3d19e;background:#fffaeb;color:#8a5a00;border-radius:10px;font-size:12px;font-weight:700"></div>' +
      '<div class="field" style="margin-bottom:8px"><label>الموقع</label><input id="cqSite" placeholder="رقم الموقع" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px"></div>' +
      '<div class="field" style="margin-bottom:8px"><label>IBT-Code</label><input id="cqIbt" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px"></div>' +
      '<div class="field" style="margin-bottom:8px"><label>التاريخ</label><input id="cqDate" type="date" value="' + todayISO() + '" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px"></div>' +
      '<div class="field" style="margin-bottom:8px"><label>الموافق الأول</label><select id="cqA1" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px">' +
        '<option value="">— اختار —</option>' +
        S.approvers.map((u) => '<option value="' + esc(u.id) + '">' + esc(u.name) + ' — ' + (u.role === 'manager' ? 'مدير' : 'كوردينيتور') + '</option>').join('') +
      '</select><div class="hint" style="font-size:12px;color:#6b7789">الموافق التاني هو اللي بيختاره بعد ما يوافق.</div></div>' +
      '<div style="margin:10px 0 6px;font-weight:800">البنود</div>' + itemsTable(null, true) +
      '<div style="margin:12px 0 6px;font-weight:800">صور أو مستندات <span class="hint" style="font-weight:400;font-size:12px">(اختياري)</span></div>' +
      '<input type="file" id="cqPhotoInput" accept="image/*" capture="environment" multiple style="display:none">' +
      '<button class="btn btn-soft btn-wide" id="cqAddPhoto" type="button">📷 إضافة صورة</button>' +
      '<div id="cqPhotoList" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"></div>' +
      '<div class="field" style="margin:10px 0 8px"><label>ملاحظات</label><input id="cqNotes" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px"></div>' +
      '<div id="cqMsg" style="color:#b23a3a;font-size:13px;min-height:18px"></div>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost" id="cqCancel" style="flex:1">إلغاء</button>' +
      '<button class="btn btn-primary" id="cqSave" style="flex:2">إرسال الطلب</button></div></div>';
    bindTotals();
    S.newPhotos = [];
    paintNewPhotos();
    document.getElementById('cqAddPhoto').onclick = () => document.getElementById('cqPhotoInput').click();
    document.getElementById('cqPhotoInput').onchange = async (ev) => {
      const files = Array.prototype.slice.call(ev.target.files || []);
      ev.target.value = '';
      for (const f of files) {
        if (S.newPhotos.length >= 8) { toast('الحد الأقصى ٨ صور'); break; }
        try {
          const data = await compressImage(f, 1280, 0.7);
          S.newPhotos.push(data);
        } catch (e) { toast('صورة مش مقروءة'); }
      }
      paintNewPhotos();
    };
    document.getElementById('cqCancel').onclick = () => { S.tab = 'mine'; paint(); };
    /* تنبيه (مش منع): لو عنده عهدة قديمة لسه ما اتسوّتش */
    (async () => {
      try {
        const d = await api('/api/cureq/list?scope=mine');
        const open = (d.requests || []).filter((x) => x.status === 'received' || x.status === 'clearing');
        const box = document.getElementById('cqWarn');
        if (!open.length || !box) return;
        const tot = open.reduce((a, b) => a + (Number((b.payload || {}).approved_total || (b.payload || {}).total) || 0), 0);
        box.innerHTML = '⚠️ عندك ' + toArNum(open.length) + ' عهدة لسه ما اتسوّتش بمبلغ ' + money(tot) + ' — كمّل تسويتها من «طلباتي». (ده تنبيه بس، تقدر تكمّل الطلب عادي)';
        box.classList.remove('hidden');
      } catch (e) { /* التنبيه مش أساسي */ }
    })();
    document.getElementById('cqSave').onclick = async () => {
      const msg = document.getElementById('cqMsg');
      const items = readItems();
      const body = {
        site: (document.getElementById('cqSite').value || '').trim(),
        ibt: (document.getElementById('cqIbt').value || '').trim(),
        date: document.getElementById('cqDate').value || todayISO(),
        notes: (document.getElementById('cqNotes').value || '').trim(),
        a1: document.getElementById('cqA1').value,
        items,
        photos: (S.newPhotos || []).slice(0, 8),
      };
      if (!body.a1) { msg.textContent = 'اختار الموافق الأول'; return; }
      if (!items.some((i) => i.amount) && !body.site) { msg.textContent = 'اكتب مبلغ أو رقم موقع'; return; }
      try {
        await api('/api/cureq/create', { method: 'POST', body });
        toast('الطلب اتبعت للموافق الأول');
        beep();
        S.tab = 'mine';
        S.loaded = false;
        await load();
      } catch (e) { msg.textContent = e.message || 'مش قادر أرسل'; }
    };
  }

  function editForm(r) {
    const p = r.payload || {};
    const wrap = document.getElementById('cqBody');
    wrap.innerHTML = '<div class="card" style="padding:14px;border:1px solid #dde3ea;border-radius:12px;background:#fff">' +
      '<h3 style="margin:0 0 10px">تعديل الطلب</h3>' +
      '<div class="hint" style="font-size:12px;color:#b26a00;margin-bottom:8px">أي تعديل بيرجّع الموافقتين من الأول.</div>' +
      '<div class="field" style="margin-bottom:8px"><label>الموقع</label><input id="cqSite" value="' + esc(p.site || '') + '" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px"></div>' +
      '<div style="margin:10px 0 6px;font-weight:800">البنود</div>' + itemsTable(p.items, true) +
      '<div class="field" style="margin:10px 0 8px"><label>ملاحظات</label><input id="cqNotes" value="' + esc(p.notes || '') + '" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px"></div>' +
      '<div id="cqMsg" style="color:#b23a3a;font-size:13px;min-height:18px"></div>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost" id="cqCancel" style="flex:1">إلغاء</button>' +
      '<button class="btn btn-primary" id="cqSave" style="flex:2">حفظ التعديل</button></div></div>';
    bindTotals();
    document.getElementById('cqCancel').onclick = () => paint();
    document.getElementById('cqSave').onclick = async () => {
      const items = readItems();
      try {
        await api('/api/cureq/' + encodeURIComponent(r.id) + '/edit', {
          method: 'POST',
          body: { items, notes: (document.getElementById('cqNotes').value || '').trim(), site: (document.getElementById('cqSite').value || '').trim() },
        });
        toast('اتعدّل — رجع للموافقة الأولى');
        S.loaded = false; await load();
      } catch (e) { document.getElementById('cqMsg').textContent = e.message || 'مش قادر أعدّل'; }
    };
  }

  /* ---------- موافقة ---------- */
  function approveSheet(r) {
    const p = r.payload || {};
    const stage1 = (r.status === 'p1');
    const wrap = document.getElementById('cqBody');
    wrap.innerHTML = '<div class="card" style="padding:14px;border:1px solid #dde3ea;border-radius:12px;background:#fff">' +
      '<h3 style="margin:0 0 8px">' + (stage1 ? 'الموافقة الأولى' : 'الموافقة التانية') + '</h3>' +
      '<div style="font-size:13px;color:#5b6b7a;margin-bottom:10px">' + esc(r.title) + ' · <b>' + money(p.total) + '</b></div>' +
      (stage1
        ? '<div class="field" style="margin-bottom:8px"><label>الموافق التاني</label><select id="cqA2" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px">' +
            '<option value="">— اختار —</option>' +
            S.approvers.filter((u) => !p.a1 || u.id !== p.a1.id).map((u) => '<option value="' + esc(u.id) + '">' + esc(u.name) + ' — ' + (u.role === 'manager' ? 'مدير' : 'كوردينيتور') + '</option>').join('') +
          '</select></div>'
        : '') +
      '<div class="field" style="margin-bottom:8px"><label>ملاحظة (اختياري)</label><input id="cqNote" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px"></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-bottom:8px"><input type="checkbox" id="cqDoEdit"> تعديل المبالغ قبل الاعتماد</label>' +
      '<div id="cqEditBox" style="display:none">' + itemsTable(p.items, true) + '</div>' +
      '<div id="cqMsg" style="color:#b23a3a;font-size:13px;min-height:18px"></div>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost" id="cqCancel" style="flex:1">إلغاء</button>' +
      '<button class="btn btn-primary" id="cqOk" style="flex:2">اعتماد</button></div></div>';
    bindTotals();
    document.getElementById('cqCancel').onclick = () => paint();
    document.getElementById('cqDoEdit').onchange = (e) => {
      const box = document.getElementById('cqEditBox');
      box.style.display = e.target.checked ? 'block' : 'none';
      if (e.target.checked) bindTotals();
    };
    document.getElementById('cqOk').onclick = async () => {
      const body = { note: (document.getElementById('cqNote').value || '').trim() };
      if (stage1) {
        body.a2 = document.getElementById('cqA2').value;
        if (!body.a2) { document.getElementById('cqMsg').textContent = 'اختار الموافق التاني'; return; }
      }
      if (document.getElementById('cqDoEdit').checked) body.edits = { items: readItems() };
      try {
        await api('/api/cureq/' + encodeURIComponent(r.id) + '/approve', { method: 'POST', body });
        toast('تم الاعتماد');
        beep();
        S.loaded = false; await load();
      } catch (e) { document.getElementById('cqMsg').textContent = e.message || 'مش قادر أعتمد'; }
    };
  }

  function rejectSheet(r) {
    const wrap = document.getElementById('cqBody');
    wrap.innerHTML = '<div class="card" style="padding:14px;border:1px solid #dde3ea;border-radius:12px;background:#fff">' +
      '<h3 style="margin:0 0 8px">رفض الطلب</h3>' +
      '<div style="font-size:13px;color:#5b6b7a;margin-bottom:10px">' + esc(r.title) + '</div>' +
      '<div class="field" style="margin-bottom:8px"><label>السبب (اختياري)</label><input id="cqReason" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px"></div>' +
      '<label style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><input type="radio" name="cqAct" value="edit" checked> يرجع لصاحب الطلب يعدّله</label>' +
      '<label style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><input type="radio" name="cqAct" value="close"> يتقفل خلاص</label>' +
      '<div id="cqMsg" style="color:#b23a3a;font-size:13px;min-height:18px"></div>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost" id="cqCancel" style="flex:1">إلغاء</button>' +
      '<button class="btn btn-primary" id="cqOk" style="flex:2">رفض</button></div></div>';
    document.getElementById('cqCancel').onclick = () => paint();
    document.getElementById('cqOk').onclick = async () => {
      const act = (document.querySelector('input[name="cqAct"]:checked') || {}).value || 'edit';
      try {
        await api('/api/cureq/' + encodeURIComponent(r.id) + '/reject', {
          method: 'POST',
          body: { action: act, reason: (document.getElementById('cqReason').value || '').trim() },
        });
        toast(act === 'close' ? 'اتقفل' : 'رجع للتعديل');
        S.loaded = false; await load();
      } catch (e) { document.getElementById('cqMsg').textContent = e.message || 'مش قادر'; }
    };
  }

  /* ---------- معاينة صور الطلب الجديد ---------- */
  function paintNewPhotos() {
    const box = document.getElementById('cqPhotoList');
    if (!box) return;
    box.innerHTML = (S.newPhotos || []).map((src, i) =>
      '<div style="position:relative"><img src="' + esc(src) + '" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid #dde3ea">' +
      '<button data-rmphoto="' + i + '" type="button" style="position:absolute;top:-6px;inset-inline-end:-6px;border:0;background:#c0392b;color:#fff;border-radius:50%;width:20px;height:20px;font-size:12px;cursor:pointer">×</button></div>').join('');
    box.querySelectorAll('[data-rmphoto]').forEach((b) => {
      b.onclick = () => { S.newPhotos.splice(Number(b.getAttribute('data-rmphoto')), 1); paintNewPhotos(); };
    });
  }

  function paintClearFiles() {
    const box = document.getElementById('cqClList');
    if (!box) return;
    box.innerHTML = (S.clearFiles || []).map((src, i) => {
      const isPdf = String(src).indexOf('application/pdf') >= 0;
      return '<div style="position:relative">' + (isPdf
        ? '<div style="width:72px;height:72px;border-radius:10px;border:1px solid #dde3ea;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;background:#f7f9fc">PDF</div>'
        : '<img src="' + esc(src) + '" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid #dde3ea">') +
        '<button data-rmcl="' + i + '" type="button" style="position:absolute;top:-6px;inset-inline-end:-6px;border:0;background:#c0392b;color:#fff;border-radius:50%;width:20px;height:20px;font-size:12px;cursor:pointer">×</button></div>';
    }).join('');
    box.querySelectorAll('[data-rmcl]').forEach((b) => {
      b.onclick = () => { S.clearFiles.splice(Number(b.getAttribute('data-rmcl')), 1); paintClearFiles(); };
    });
  }

  /* مرفقات التسوية للمحاسب */
  async function showClearanceFiles(r) {
    try {
      const p = r.payload || {};
      const recId = (p.clearance || {}).record_id;
      if (!recId) { toast('مفيش مرفقات تسوية على الطلب ده'); return; }
      const d = await api('/api/records/' + encodeURIComponent(recId));
      const photos = ((d.record || {}).payload || {}).photos || [];
      if (!photos.length) { toast('التسوية اتعملت من غير مرفقات'); return; }
      const el = document.createElement('div');
      el.className = 'picker';
      el.style.alignItems = 'flex-start';
      el.innerHTML = '<div class="picker-box" style="max-height:88vh;overflow:auto"><h3>مرفقات التسوية</h3>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
        photos.map((src) => (String(src).indexOf('application/pdf') >= 0
          ? '<a href="' + esc(src) + '" target="_blank" rel="noopener" style="width:46%;padding:14px;border:1px solid #dde3ea;border-radius:10px;text-align:center;font-weight:800">PDF</a>'
          : '<img src="' + esc(src) + '" alt="" style="width:46%;border-radius:10px;border:1px solid #dde3ea">')).join('') +
        '</div><button class="btn btn-ghost btn-wide" data-close="1" style="margin-top:10px">إغلاق</button></div>';
      document.body.appendChild(el);
      el.addEventListener('click', (ev) => {
        if (ev.target === el || (ev.target.closest && ev.target.closest('[data-close]'))) el.remove();
      });
    } catch (e) { toast((e && e.message) || 'مش قادر أجيب المرفقات'); }
  }

  /* ---------- صور الطلب بعد الرفع ---------- */
  async function showPhotos(r) {
    try {
      const d = await api('/api/cureq/' + encodeURIComponent(r.id));
      const photos = ((d && d.request && d.request.payload && d.request.payload.photos) || []);
      if (!photos.length) { toast('الطلب ده مفيهوش صور'); return; }
      const el = document.createElement('div');
      el.className = 'picker';
      el.style.alignItems = 'flex-start';
      el.innerHTML = '<div class="picker-box" style="max-height:88vh;overflow:auto"><h3>صور الطلب</h3>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
        photos.map((src) => '<img src="' + esc(src) + '" alt="" style="width:46%;border-radius:10px;border:1px solid #dde3ea">').join('') +
        '</div><button class="btn btn-ghost btn-wide" data-close="1" style="margin-top:10px">إغلاق</button></div>';
      document.body.appendChild(el);
      el.addEventListener('click', (ev) => {
        if (ev.target === el || (ev.target.closest && ev.target.closest('[data-close]'))) el.remove();
      });
    } catch (e) { toast((e && e.message) || 'مش قادر أجيب الصور'); }
  }

  /* ---------- تأكيد الاستلام / عدم الاستلام ---------- */
  async function doReceived(r) {
    let ok = false;
    try { ok = window.confirm('تأكيد إنك استلمت مبلغ العهدة؟'); } catch (e) { ok = true; }
    if (!ok) return;
    try {
      await api('/api/cureq/' + encodeURIComponent(r.id) + '/received', { method: 'POST', body: {} });
      toast('اتأكد الاستلام — اعمل تسوية العهدة دلوقتي');
      beep();
      S.loaded = false; await load();
    } catch (e) { toast((e && e.message) || 'مش قادر أسجل الاستلام'); }
  }

  async function doNotReceived(r) {
    let note = '';
    try { note = window.prompt('المبلغ ماوصلش — اكتب ملاحظة (اختياري)', '') || ''; } catch (e) { note = ''; }
    try {
      await api('/api/cureq/' + encodeURIComponent(r.id) + '/not-received', { method: 'POST', body: { note } });
      toast('اتبعت تنبيه للمحاسب إن المبلغ ماوصلش');
      S.loaded = false; await load();
    } catch (e) { toast((e && e.message) || 'مش قادر أسجل'); }
  }

  /* ---------- تسوية المحاسب ---------- */
  async function doSettle(r, ok) {
    let note = '';
    if (ok) {
      let c = false;
      try { c = window.confirm('تأكيد تسوية العهدة؟'); } catch (e) { c = true; }
      if (!c) return;
    } else {
      try { note = window.prompt('سبب عدم التسوية (إجباري)', '') || ''; } catch (e) { note = ''; }
      if (!String(note).trim()) { toast('لازم تكتب السبب'); return; }
    }
    try {
      await api('/api/cureq/' + encodeURIComponent(r.id) + '/settle', { method: 'POST', body: { ok: !!ok, note } });
      toast(ok ? 'تم التسوية' : 'رجعت للطالب بسبب');
      if (ok) beep();
      S.loaded = false; await load();
    } catch (e) { toast((e && e.message) || 'مش قادر'); }
  }

  /* ---------- تفاصيل الطلب (من الإشعار) ---------- */
  async function openRequestDetail(id) {
    let d = null;
    try { d = await api('/api/cureq/' + encodeURIComponent(id)); } catch (e) { toast((e && e.message) || 'مش قادر أفتح الطلب'); return; }
    const rq = d.request || {};
    const p = rq.payload || {};
    const st = rq.status || p.status || 'p1';
    const mine = String(p.requester_id || '') === String((B().state && B().state.user && B().state.user.id) || '');
    const acts = [];
    if ((st === 'p1' || st === 'p2') && ((p.a1 && p.a1.id === (B().state.user || {}).id) || (p.a2 && p.a2.id === (B().state.user || {}).id))) {
      acts.push(['approve', 'موافقة'], ['reject', 'رفض']);
    }
    if (st === 'approved' && S.accountant) acts.push(['transfer', 'تم التحويل']);
    if (st === 'clearing' && S.accountant) acts.push(['settle', 'تم التسوية'], ['settlerej', 'لم يتم التسوية']);
    if (mine && st === 'transferred') acts.push(['received', 'تم استلام المبلغ'], ['notrec', 'لم يتم استلام المبلغ']);
    if (mine && st === 'received') acts.push(['clear', 'تسوية العهدة']);
    if (rq.photo_count || (p.photos && p.photos.length)) acts.push(['photos', 'الصور']);
    if (p.clearance && p.clearance.files) acts.push(['clfiles', 'مرفقات التسوية']);
    if (p.transfer_receipt && p.transfer_receipt.length) acts.push(['receipt', 'إيصال التحويل']);
    const el = document.createElement('div');
    el.className = 'picker';
    el.style.alignItems = 'flex-start';
    el.innerHTML = '<div class="picker-box" style="max-height:88vh;overflow:auto">' +
      '<h3>' + esc(rq.title || 'طلب عهدة') + '</h3>' +
      '<div style="font-size:12px;font-weight:800;color:' + (ST_COLOR[st] || '#333') + ';margin-bottom:6px">' + esc(ST_LABEL[st] || st) + '</div>' +
      '<div style="font-size:13px;color:#5b6b7a">' + esc(p.requester_name || '') + ' · ' + esc(rq.date || '') + ' · <b>' + money(p.approved_total || p.total) + '</b></div>' +
      '<div style="font-size:12px;color:#6b7789;margin:4px 0 10px">' + [p.a1 ? 'أول: ' + p.a1.name : '', p.a2 ? 'تاني: ' + p.a2.name : ''].filter(Boolean).map(esc).join(' · ') + '</div>' +
      ((p.items || []).length ? '<div style="border-top:1px solid #eef2f8;padding-top:8px">' + p.items.map((it) => '<div style="display:flex;justify-content:space-between;font-size:13px;padding:3px 0"><span>' + esc(it.name || '') + '</span><b>' + money(it.amount) + '</b></div>').join('') + '</div>' : '') +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px">' +
        acts.map(([a, label]) => '<button class="btn btn-sm btn-soft" data-dact="' + a + '">' + esc(label) + '</button>').join('') +
      '</div>' +
      '<button class="btn btn-ghost btn-wide" data-close="1" style="margin-top:10px">إغلاق</button></div>';
    document.body.appendChild(el);
    el.addEventListener('click', async (ev) => {
      if (ev.target === el || (ev.target.closest && ev.target.closest('[data-close]'))) { el.remove(); return; }
      const b = ev.target.closest && ev.target.closest('[data-dact]');
      if (!b) return;
      const a = b.getAttribute('data-dact');
      el.remove();
      const req = { id: rq.id, title: rq.title, date: rq.date, payload: p, status: st, photo_count: rq.photo_count };
      if (a === 'approve') approveSheet(req);
      else if (a === 'reject') rejectSheet(req);
      else if (a === 'transfer') doTransfer(req);
      else if (a === 'settle') doSettle(req, true);
      else if (a === 'settlerej') doSettle(req, false);
      else if (a === 'received') doReceived(req);
      else if (a === 'notrec') doNotReceived(req);
      else if (a === 'clear') clearSheet(req);
      else if (a === 'photos') showPhotos(req);
      else if (a === 'clfiles') showClearanceFiles(req);
      else if (a === 'receipt') showReceipt(req);
    });
  }

  /* ---------- تحويل وتسوية ---------- */
  function doTransfer(r) {
    const el = document.createElement('div');
    el.className = 'picker';
    el.innerHTML = '<div class="picker-box" style="max-height:88vh;overflow:auto"><h3>تم التحويل</h3>' +
      '<div class="hint" style="margin:0 4px 10px">أكد إن مبلغ العهدة اتحول لصاحبها. تقدر ترفع صورة إيصال التحويل (اختياري) كإثبات.</div>' +
      '<input type="file" id="cqRcInput" accept="image/*" capture="environment" multiple style="display:none">' +
      '<button class="btn btn-soft btn-wide" id="cqRcAdd" type="button">📷 إضافة صورة الإيصال</button>' +
      '<div id="cqRcList" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"></div>' +
      '<button class="btn btn-primary btn-wide" id="cqRcOk" type="button" style="margin-top:10px">تأكيد التحويل</button>' +
      '<div style="height:8px"></div><button class="btn btn-ghost btn-wide" data-cancel="1" type="button">إلغاء</button></div>';
    document.body.appendChild(el);
    S.receipts = [];
    const paintRc = () => {
      const box = el.querySelector('#cqRcList');
      box.innerHTML = (S.receipts || []).map((src, i) =>
        '<div style="position:relative"><img src="' + esc(src) + '" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid #dde3ea">' +
        '<button data-rmrc="' + i + '" type="button" style="position:absolute;top:-6px;inset-inline-end:-6px;border:0;background:#c0392b;color:#fff;border-radius:50%;width:20px;height:20px;font-size:12px;cursor:pointer">×</button></div>').join('');
      box.querySelectorAll('[data-rmrc]').forEach((b) => b.onclick = () => { S.receipts.splice(Number(b.getAttribute('data-rmrc')), 1); paintRc(); });
    };
    paintRc();
    el.querySelector('#cqRcAdd').onclick = () => el.querySelector('#cqRcInput').click();
    el.querySelector('#cqRcInput').onchange = async (ev) => {
      const files = Array.prototype.slice.call(ev.target.files || []);
      ev.target.value = '';
      for (const f of files) {
        if (S.receipts.length >= 2) { toast('أقصى عدد صورتين'); break; }
        try { S.receipts.push(await compressImage(f, 1280, 0.7)); } catch (e) { toast('صورة مش مقروءة'); }
      }
      paintRc();
    };
    el.addEventListener('click', (ev) => {
      if (ev.target === el || (ev.target.closest && ev.target.closest('[data-cancel]'))) el.remove();
    });
    el.querySelector('#cqRcOk').onclick = async () => {
      const btn = el.querySelector('#cqRcOk');
      btn.disabled = true;
      try {
        await api('/api/cureq/' + encodeURIComponent(r.id) + '/transfer', { method: 'POST', body: { photos: (S.receipts || []).slice(0, 2) } });
        toast('تم التحويل');
        el.remove();
        S.loaded = false; await load();
      } catch (e) { toast((e && e.message) || 'مش قادر'); btn.disabled = false; }
    };
  }

  /* إيصال التحويل */
  async function showReceipt(r) {
    try {
      const d = await api('/api/cureq/' + encodeURIComponent(r.id));
      const photos = ((d.request || {}).payload || {}).transfer_receipt || [];
      if (!photos.length) { toast('مفيش إيصال تحويل على الطلب ده'); return; }
      const el = document.createElement('div');
      el.className = 'picker';
      el.style.alignItems = 'flex-start';
      el.innerHTML = '<div class="picker-box" style="max-height:88vh;overflow:auto"><h3>إيصال التحويل</h3>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
        photos.map((src) => '<img src="' + esc(src) + '" alt="" style="width:46%;border-radius:10px;border:1px solid #dde3ea">').join('') +
        '</div><button class="btn btn-ghost btn-wide" data-close="1" style="margin-top:10px">إغلاق</button></div>';
      document.body.appendChild(el);
      el.addEventListener('click', (ev) => {
        if (ev.target === el || (ev.target.closest && ev.target.closest('[data-close]'))) el.remove();
      });
    } catch (e) { toast((e && e.message) || 'مش قادر أجيب الإيصال'); }
  }

  function clearSheet(r) {
    const p = r.payload || {};
    const wrap = document.getElementById('cqBody');
    wrap.innerHTML = '<div class="card" style="padding:14px;border:1px solid #dde3ea;border-radius:12px;background:#fff">' +
      '<h3 style="margin:0 0 8px">تسوية العهدة</h3>' +
      '<div class="hint" style="font-size:12px;color:#6b7789;margin-bottom:8px">التقسيم على البنود مسموح، والإجمالي لازم يساوي المبلغ المعتمد (' + money(p.approved_total || p.total) + ').</div>' +
      itemsTable(p.items, true) +
      '<div style="margin:12px 0 6px;font-weight:800">مرفقات التسوية <span class="hint" style="font-weight:400;font-size:12px">(اختياري — صور فواتير أو ملفات)</span></div>' +
      '<input type="file" id="cqClFiles" accept="image/*,application/pdf" multiple style="display:none">' +
      '<button class="btn btn-soft btn-wide" id="cqClAdd" type="button">📎 إضافة صورة أو ملف</button>' +
      '<div id="cqClList" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"></div>' +
      '<div class="field" style="margin:10px 0 8px"><label>ملاحظات</label><input id="cqNotes" value="' + esc(p.notes || '') + '" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px"></div>' +
      '<div id="cqMsg" style="color:#b23a3a;font-size:13px;min-height:18px"></div>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost" id="cqCancel" style="flex:1">إلغاء</button>' +
      '<button class="btn btn-primary" id="cqOk" style="flex:2">حفظ التسوية</button></div></div>';
    bindTotals();
    S.clearFiles = [];
    paintClearFiles();
    document.getElementById('cqClAdd').onclick = () => document.getElementById('cqClFiles').click();
    document.getElementById('cqClFiles').onchange = async (ev) => {
      const files = Array.prototype.slice.call(ev.target.files || []);
      ev.target.value = '';
      for (const f of files) {
        if (S.clearFiles.length >= 8) { toast('الحد الأقصى ٨ مرفقات'); break; }
        try {
          if (String(f.type || '').indexOf('pdf') >= 0) {
            if (f.size > 900000) { toast('ملف PDF كبير — الحد حوالي ٩٠٠ كيلو'); continue; }
            const data = await new Promise((res, rej) => {
              const fr = new FileReader();
              fr.onload = () => res(String(fr.result));
              fr.onerror = () => rej(new Error('مش قادر أقرا الملف'));
              fr.readAsDataURL(f);
            });
            S.clearFiles.push(data);
          } else {
            S.clearFiles.push(await compressImage(f, 1280, 0.7));
          }
        } catch (e) { toast('مرفق مش مقروء'); }
      }
      paintClearFiles();
    };
    document.getElementById('cqCancel').onclick = () => paint();
    document.getElementById('cqOk').onclick = async () => {
      try {
        const itemsNow = readItems();
        const totNow = itemsNow.reduce((a, b) => a + (Number(b.amount) || 0), 0);
        const apprNow = Number(p.approved_total || p.total || 0);
        if (Math.abs(totNow - apprNow) > 0.009) {
          document.getElementById('cqMsg').textContent = 'الإجمالي لازم يساوي المبلغ المعتمد (' + money(apprNow) + ') — عدّل البنود الأول';
          return;
        }
        const res = await api('/api/cureq/' + encodeURIComponent(r.id) + '/clear', {
          method: 'POST',
          body: { items: readItems(), notes: (document.getElementById('cqNotes').value || '').trim(), photos: (S.clearFiles || []).slice(0, 8) },
        });
        toast('اتعملت التسوية — الورقة جاهزة من سجلات التسوية');
        beep();
        S.loaded = false; await load();
        if (res && res.record_id && B().openCustodyRecord) B().openCustodyRecord(res.record_id);
      } catch (e) { document.getElementById('cqMsg').textContent = e.message || 'مش قادر'; }
    };
  }

  /* ---------- سجل الطلب ---------- */
  function logSheet(r) {
    const p = r.payload || {};
    const rows = (p.log || []).slice().reverse();
    const rem = (p.reminders || []).slice().reverse();
    const wrap = document.getElementById('cqBody');
    wrap.innerHTML = '<div class="card" style="padding:14px;border:1px solid #dde3ea;border-radius:12px;background:#fff">' +
      '<h3 style="margin:0 0 10px">سجل الطلب</h3>' +
      rows.map((l) => '<div style="font-size:13px;padding:6px 0;border-bottom:1px solid #eef2f8">' +
        '<b>' + esc(l.by_name || '') + '</b> · ' + esc(actionLabel(l.action)) +
        (l.note ? ' — <span style="color:#6b7789">' + esc(l.note) + '</span>' : '') +
        '<div style="font-size:11px;color:#93a0ad">' + dt(l.at) + '</div></div>').join('') +
      (rem.length ? '<div style="margin-top:10px;font-weight:800">التذكيرات</div>' + rem.map((x) =>
        '<div style="font-size:13px;color:#5b6b7a">' + dt(x.at) + ' — ' + esc(x.by_name || '') + '</div>').join('') : '') +
      '<button class="btn btn-ghost btn-wide" id="cqClose" style="margin-top:12px">رجوع</button></div>';
    document.getElementById('cqClose').onclick = () => paint();
    wrap.querySelectorAll('[data-notif]').forEach((el2) => {
      el2.onclick = () => {
        const n = rows[Number(el2.getAttribute('data-notif'))];
        if (n && n.record_id) openRequestDetail(n.record_id);
      };
    });
  }
  function actionLabel(a) {
    return ({
      create: 'عمل الطلب', approve1: 'وافق (أولى)', approve2: 'وافق (تانية)',
      manager_edit_approve: 'عدّل واعتمد كم دير', reject_edit: 'رفض ورجّعه للتعديل',
      reject_close: 'رفض وقفل الطلب', requester_edit: 'عدّل الطلب', transfer: 'عمل التحويل',
      clear: 'عمل التسوية', reminder_sent: 'اتبعت له تذكير',
      clear_rejected: 'حاول تسوية بمبلغ مش مطابق — اترفضت', received: 'أكد استلام المبلغ',
      not_received: 'قال إن المبلغ ماوصلش', settle: 'عمل التسوية', settle_reject: 'رفض التسوية',
    })[a] || a || '';
  }

  /* ---------- الإشعارات ---------- */
  async function openNotifs() {
    const wrap = document.getElementById('cqBody');
    wrap.innerHTML = '<div class="empty">بيحمّل…</div>';
    const d = await pollNotifs(true);
    const rows = (d && d.notifications) || [];
    wrap.innerHTML = '<div class="card" style="padding:14px;border:1px solid #dde3ea;border-radius:12px;background:#fff">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
        '<h3 style="margin:0">الإشعارات</h3>' +
        '<button class="btn btn-sm btn-soft" id="cqReadAll">تحديد الكل كمقروء</button></div>' +
      (rows.length ? rows.map((n, i) =>
        '<div data-notif="' + i + '" style="padding:8px 0;border-bottom:1px solid #eef2f8;cursor:pointer;' + (n.read_at ? 'opacity:.6' : '') + '">' +
          '<b style="font-size:14px">' + esc(n.title || '') + '</b>' +
          '<div style="font-size:13px;color:#5b6b7a">' + esc(n.body || '') + '</div>' +
          '<div style="font-size:11px;color:#93a0ad">' + dt(n.created_at) + '</div></div>').join('')
        : '<div class="empty">مفيش إشعارات</div>') +
      '<button class="btn btn-ghost btn-wide" id="cqClose" style="margin-top:12px">رجوع</button></div>';
    document.getElementById('cqClose').onclick = () => paint();
    document.getElementById('cqReadAll').onclick = async () => {
      try { await api('/api/notif/read', { method: 'POST', body: {} }); } catch (e) { /* تجاهل */ }
      pollNotifs(true);
      openNotifs();
    };
  }

  /* ---------- التذكير ---------- */
  async function reminderSheet() {
    const host = document.getElementById('hmBody') || document.getElementById('cqWrap');
    if (!host) return;
    const prev = host.innerHTML;
    host.innerHTML = '<div id="cqRemind" style="padding:12px"><div class="empty">بيحمّل…</div></div>';
    const box = document.getElementById('cqRemind');
    const loadT = async (days) => {
      S.filterDays = days;
      const d = await api('/api/cureq/targets?days=' + days).catch(() => ({ targets: [] }));
      S.targets = d.targets || [];
      S.picked = {};
      S.targets.forEach((t) => { S.picked[t.user_id] = true; });
      paintT();
    };
    const paintT = () => {
      box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
        '<b>تذكير بتسوية العهدة</b><button class="btn btn-sm btn-ghost" id="rmClose">رجوع</button></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' +
          [[0, 'الكل'], [3, 'أكتر من ٣ أيام'], [7, '٧ أيام'], [15, '١٥ يوم']].map(([d, label]) =>
            '<button class="chip' + (S.filterDays === d ? ' on' : '') + '" data-days="' + d + '" style="padding:6px 12px;border-radius:16px;border:1px solid #dde3ea;background:' + (S.filterDays === d ? '#16202b' : '#eef1f5') + ';color:' + (S.filterDays === d ? '#fff' : '#3b4855') + '">' + label + '</button>').join('') +
        '</div>' +
        (S.targets.length ? S.targets.map((t) =>
          '<label style="display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid #eef2f8">' +
            '<input type="checkbox" data-pick="' + esc(t.user_id) + '"' + (S.picked[t.user_id] ? ' checked' : '') + '>' +
            '<div style="flex:1"><b>' + esc(t.name || '') + '</b>' +
              '<div style="font-size:12px;color:#5b6b7a">' + t.count + ' عهدة · ' + money(t.total) +
              ' · أقدم تحويل ' + dt(t.oldest) + ' · آخر تذكير ' + (t.last_reminder ? dt(t.last_reminder) : 'مفيش') + '</div></div>' +
          '</label>').join('') : '<div class="empty" style="padding:18px;text-align:center;color:#6b7789">مفيش حد مستني تسوية في المدة دي</div>') +
        '<div style="display:flex;gap:8px;margin-top:12px">' +
          '<button class="btn btn-soft" id="rmAll" style="flex:1">اختيار الكل</button>' +
          '<button class="btn btn-primary" id="rmSend" style="flex:2">إرسال التذكير</button></div>' +
        '<div id="rmMsg" style="color:#b23a3a;font-size:13px;min-height:18px;margin-top:6px"></div>';
      document.getElementById('rmClose').onclick = () => {
        const b = B();
        if (b && b.openCustodyRecord) b.openCustodyRecord();
        else host.innerHTML = prev;
      };
      box.querySelectorAll('[data-days]').forEach((b) => b.onclick = () => loadT(Number(b.getAttribute('data-days'))));
      box.querySelectorAll('[data-pick]').forEach((c) => c.onchange = () => { S.picked[c.getAttribute('data-pick')] = c.checked; });
      document.getElementById('rmAll').onclick = () => { S.targets.forEach((t) => { S.picked[t.user_id] = true; }); paintT(); };
      document.getElementById('rmSend').onclick = async () => {
        const ids = Object.keys(S.picked).filter((k) => S.picked[k]);
        if (!ids.length) { document.getElementById('rmMsg').textContent = 'اختار حد الأول'; return; }
        try {
          const r = await api('/api/cureq/remind', { method: 'POST', body: { userIds: ids } });
          toast('اتبعت التذكير لـ' + ids.length + ' (' + (r.sent || 0) + ' عهدة)');
          beep();
          loadT(S.filterDays);
        } catch (e) { document.getElementById('rmMsg').textContent = e.message || 'مش قادر أبعت'; }
      };
    };
    loadT(0);
  }

  window.CUREQ = {
    render, reminderSheet, openRequestDetail,
    openTab: (tab, opts) => {
      S.tab = tab || 'mine';
      const b = B();
      if (b && b.state) b.state.mode = 'cureq';
      render(document.getElementById('hmBody'));
      if (opts && opts.newForm) setTimeout(newForm, 60);
    },
    open: () => window.CUREQ.openTab('mine'),
  };
})();
