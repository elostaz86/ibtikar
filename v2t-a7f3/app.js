/* ابتكار — واجهة السيرفر */
/* ===== v157: سعر الحافز/البدل بتاريخ سريان + تجميد مبلغ اليوم المسجّل ===== */
window.__rateHist = window.__rateHist || null;
function tsHasAmt(v){ return !(v === undefined || v === null || v === "" || (typeof v === "number" && !isFinite(v))); }
function tsRateAt(kind, day){
  const key = (kind === "travel") ? "travel" : "bonus";
  const d = String(day || "").slice(0, 10);
  let hist = null;
  try { hist = window.__rateHist ? window.__rateHist[key] : null; } catch (e) { hist = null; }
  if (hist && hist.length) {
    const list = hist.slice().sort((a, b) => String(a.from).localeCompare(String(b.from)));
    let best = list[0];
    list.forEach((h) => { if (d && String(h.from) <= d) best = h; });
    const v = Number(best && best.value);
    if (isFinite(v) && v >= 0) return v;
  }
  try { return Number(window.__tsRates ? window.__tsRates()[key] : (key === "travel" ? 150 : 70)) || 0; } catch (e) { return key === "travel" ? 150 : 70; }
}
function tsBonusCount(r){
  if (!r) return 0;
  if (r.bonus === "yes") return Number(r.bonusNum || 0) || 0;
  const v = Number(r.bonus || 0);
  return isFinite(v) ? v : 0;
}
function tsTravelCount(r){
  if (!r) return 0;
  return r.travel === "yes" ? (Number(r.travelNum || 0) || 0) : 0;
}
/* v172: مرتب صاحب الحساب بتاريخ معيّن */
function salaryAt(day){
  const d = String(day || "").slice(0, 10);
  let hist = null;
  try { hist = window.__salaryHist || null; } catch (e) { hist = null; }
  if (hist && hist.length) {
    const list = hist.slice().sort((a, b) => String(a.from).localeCompare(String(b.from)));
    let best = null;
    list.forEach((h) => { if (!d || String(h.from) <= d) best = h; });
    const pick = best || list[0];
    const v = Number(pick && pick.value);
    if (isFinite(v) && v >= 0) return v;
  }
  try { return Number((window.__me && window.__me.salary) || 0) || 0; } catch (e) { return 0; }
}
function firstOfMonthISO(){
  try {
    const t = new Date(Date.now() + 2 * 3600 * 1000);
    return t.getUTCFullYear() + "-" + String(t.getUTCMonth() + 1).padStart(2, "0") + "-01";
  } catch (e) { return ""; }
}
function tsBonusAmount(r, day){
  if (!r) return 0;
  if (tsHasAmt(r.bonusAmt)) return Number(r.bonusAmt) || 0;
  return tsBonusCount(r) * tsRateAt("bonus", day || r.date);
}
function tsTravelAmount(r, day){
  if (!r) return 0;
  if (tsHasAmt(r.travelAmt)) return Number(r.travelAmt) || 0;
  return tsTravelCount(r) * tsRateAt("travel", day || r.date);
}
(function () {
  'use strict';

  const APP_VERSION = '177';
  try {
    window.__srvLastTouch = Date.now();
    ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, () => { window.__srvLastTouch = Date.now(); }, { passive: true }));
  } catch (e) { /* تجاهل */ }
  const DEFAULT_API = 'https://servefy-v2.elostaz86.workers.dev';
  const qs = new URLSearchParams(location.search);
  const API = qs.get('api') || localStorage.getItem('srv2.api') || DEFAULT_API;
  if (qs.get('api')) localStorage.setItem('srv2.api', qs.get('api'));

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));

  /* ---------- تحميل وقت الحاجة (v147) ----------
     محرر الرسم (editor.js) مش بيتحمّل مع فتح التطبيق خلاص — بيتحمّل أول ما حد
     يدوس «رسم» أو يضيف صور، وفي الخلفية كمان بعد ما الشاشة تظهر. كان بياخد
     ~136 كيلو من كل فتحة من غير ما حد يستخدمه. */
  const _lazyScripts = {};
  function ensureScript(src) {
    if (_lazyScripts[src]) return _lazyScripts[src];
    _lazyScripts[src] = new Promise((resolve, reject) => {
      try {
        const el = document.createElement('script');
        el.src = src;
        el.async = true;
        el.onload = () => resolve(true);
        el.onerror = () => { delete _lazyScripts[src]; reject(new Error('مش قادر أحمّل ' + src)); };
        document.head.appendChild(el);
      } catch (e) { delete _lazyScripts[src]; reject(e); }
    });
    return _lazyScripts[src];
  }
  function ensureEditor() {
    if (window.ServefyEditor) return Promise.resolve(true);
    return ensureScript('editor.js?v=' + APP_VERSION);
  }

  const state = {
    token: localStorage.getItem('srv2.token') || '',
    user: null,
    kind: 'survey',
    scope: 'mine',
    counts: {},
    records: [],
    q: '',
    adminTab: 'users',
    permsUser: '',
    permsData: null,
    perms: {},
  };

  const ROLE_LABEL = { admin: 'مسؤول النظام', manager: 'مدير', coordinator: 'كوردينيتور', tech: 'فني', driver: 'سائق' };
  const KIND_LABEL = {
    survey: 'السيرفيهات',
    timesheet: 'التايم شيت',
    custody: 'العهدة',
    distribution: 'خطة التوزيع',
    handover: 'التسليمات',
  };
  const KIND_ICON = { survey: 'س', timesheet: 'ت', custody: 'ع', distribution: 'خ', handover: 'تس' };
  /* ===== v177: صلاحيات القسم بثلاث مفاتيح — يشوف / يعدّل / يحمّل ===== */
  function permOf(kind) {
    const p = (state.perms || {})[kind];
    if (p) return { view: p.view !== false, edit: p.view !== false && p.edit !== false, download: p.view !== false && p.download !== false };
    /* سيرفر قديم أو مفيش بيانات: القسم الممنوح = يشوف ويعدّل ويحمّل */
    const granted = (state.grants || []).indexOf(kind) >= 0;
    return { view: granted, edit: granted, download: granted };
  }
  function setPermsFrom(d) {
    const list = d && Array.isArray(d.perms) ? d.perms : null;
    if (!list) return;
    const out = {};
    list.forEach((g) => {
      if (!g || !g.kind) return;
      const v = Number(g.can_view) !== 0;
      out[g.kind] = { view: v, edit: v && Number(g.can_edit) !== 0, download: v && Number(g.can_download) !== 0 };
    });
    state.perms = out;
    state.grants = Object.keys(out).filter((k) => out[k].view);
  }
  /* مين يقدر ينزّل/يشارك سجلات القسم ده */
  function canDownloadKindUI(kind) {
    const role = state.user && state.user.role;
    if (role === 'admin' || role === 'manager') return true;
    if (role !== 'coordinator') return true;
    return permOf(kind).download;
  }
  /* سجل واحد: can_download جاي من السيرفر */
  function canTakeCopy(r) {
    if (!r) return true;
    return r.can_download === undefined || Number(r.can_download) !== 0;
  }
  const FIELDS = [
    ['site', 'رقم الموقع', 'مثال: 1240'],
    ['bldg', 'ارتفاع المبنى', 'مثال: 4 أدوار / 14 متر'],
    ['it', 'مكان غرفة IT', 'مثال: الدور الأول - الناحية الشمالية'],
    ['pole_h', 'ارتفاع البولة المراد تركيبها', 'مثال: 12 متر'],
    ['pole_p', 'مكان البولة', 'مثال: على السطح - الركن الشمالي'],
    ['mat', 'طريقة رفع الماتريال', 'مثال: ونش / سقالة / حبل'],
    ['data_len', 'طول كابل الداتا المتوقع', 'مثال: 35 متر'],
    ['power_len', 'طول كابل الباور', 'مثال: 20 متر'],
    ['earth', 'الايرث سيستم', 'مثال: إيرث سيستم جديد / قائم'],
    ['earth_len', 'طول كابل الايرث', 'مثال: 25 متر'],
    ['pipes', 'كميات المواسير', 'مثال: 30 متر مواسير PVC'],
    ['flex', 'كميات فليكسبل', 'مثال: 15 متر فليكسبل'],
    ['ladder', 'سلم بحارى', 'مثال: يحتاج سلم بحاري 3 متر'],
    ['fence', 'سور معدنى', 'مثال: سور معدني جديد حول الشيلتر'],
  ];
  const GROUPS = [
    ['بيانات الموقع', ['site', 'bldg', 'it']],
    ['البولة', ['pole_h', 'pole_p']],
    ['الماتريال والكابلات', ['mat', 'data_len', 'power_len']],
    ['الإيرث', ['earth', 'earth_len']],
    ['الكميات', ['pipes', 'flex']],
    ['الأمان', ['ladder', 'fence']],
  ];
  const TS_KINDS = {
    work: 'يوم عمل', phone: 'على تليفون', off_bal: 'إجازة رصيد', off_alt: 'إجازة بديلة',
    off_week: 'إجازة أسبوعية', off_official: 'إجازة رسمية', off_sick: 'إجازة مرضي',
    off_unpaid: 'إجازة من الراتب', course: 'حضور كورس',
  };
  const CU_ITEMS = [
    'انتقالات', 'سفر وإقامة', 'بنزين وزيت', 'رسوم حكومية', 'كورسات', 'تحليل وكشوفات',
    'إكراميات', 'مصاريف نثرية', 'نت+موبايل', 'نقل ونولون', 'صيانة', 'نظافة ومخلفات',
    'بوفيه وضيافة', 'غاز+كهرباء+مياه', 'ض.ق.م', 'ض.الجدول', 'خامات', 'عدد وأدوات',
    'إيجارات', 'مزايا عينية', 'أدوات مكتبية', 'تأمينات', 'جراج'
  ];
  /* v145: أسماء البنود تطابق الفورمة الورقية بالحرف، والسجلات القديمة تتصلّح وقت العرض */
  const CU_NAME_FIX = {
    'نقل واتوبيس': 'نقل ونولون',
    'نظافة ومحلفات': 'نظافة ومخلفات',
    'بوفيه وصباغة': 'بوفيه وضيافة',
    'حامات': 'خامات'
  };
  function cuItemName(n) {
    const s = String(n == null ? '' : n).trim();
    return CU_NAME_FIX[s] || s.replace(/\s*\+\s*/g, '+');
  }
  const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  /* ---------- أدوات ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function toast(msg) {
    /* لو الرسالة خطأ JavaScript، نسجل مكان اللي رماه (بيبان في الإعدادات) */
    try {
      if (/Cannot set properties|Cannot read propert|is not a function|is not defined/.test(String(msg))) {
        window.__lastErr = { msg: String(msg), at: Date.now(), stack: String((new Error()).stack || '').split('\n').slice(1, 7).join(' | ') };
      }
    } catch (e) { /* تجاهل */ }
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2800);
  }  try { window.__toast = toast; } catch (e) { /* تجاهل */ }

  function fmtDate(iso) {
    if (!iso) return '—';
    const p = String(iso).split('-');
    if (p.length < 3) return iso;
    const d = +p[2], m = +p[1], y = +p[0];
    if (!d || !m) return iso;
    return d + ' ' + MONTHS_AR[m - 1] + ' ' + y;
  }
  function money(n) {
    /* v159: أرقام لاتينية بفاصل آلاف , وخانتين عشريتين كحد أقصى — من غير رموز غريبة */
    const v = Math.round(Number(n || 0) * 100) / 100;
    const neg = v < 0;
    const a = Math.abs(v);
    let t = (Math.round(a * 100) % 100 === 0) ? String(Math.round(a)) : a.toFixed(2).replace(/0$/, '');
    const parts = t.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + parts.join('.');
  }
  /* ---------- التنقل وتاريخ الرجوع (زرار الرجوع في الأندرويد) ---------- */
  let navDepth = 0;
  let prevHash = '';
  let suppressPush = false;
  let lastBackAt = 0;
  let swallowing = false;
  function setRoute(hash) {
    const target = '#/' + hash;
    try {
      if (suppressPush || location.hash === target) {
        history.replaceState({ d: navDepth }, '', target);
      } else {
        navDepth += 1;
        history.pushState({ d: navDepth }, '', target);
      }
    } catch (e) { /* تجاهل */ }
    try { prevHash = location.hash; } catch (e) { /* تجاهل */ }
    try { if (routeIsHome()) setTimeout(() => { try { ensureHomeGuard(); } catch (e) { /* تجاهل */ } }, 60); } catch (e) { /* تجاهل */ }
  }
  function routeIsHome() {
    const h = String(location.hash || '').replace(/^#\/?/, '');
    return (!h || h === 'home' || h.indexOf('home') === 0);
  }
  let guardArmedMem = false;
  function armGuardNow() {
    try {
      history.pushState({ srvGuard: 1, t: Date.now() }, '', location.href);
      guardArmedMem = true;
      window.__srvGuardArmed = true;
    } catch (e) { /* تجاهل */ }
  }
  function ensureHomeGuard() {
    try {
      if (!routeIsHome()) return;
      if (history.state && history.state.srvGuard) { guardArmedMem = true; return; }
      armGuardNow();
    } catch (e) { /* تجاهل */ }
  }
  function backGuardStart() {
    if (window.__srvBackGuard) return;
    window.__srvBackGuard = true;
    try { prevHash = location.hash; } catch (e) { /* تجاهل */ }
    try { guardArmedMem = !!(history.state && history.state.srvGuard) || !!window.__srvGuardArmed; } catch (e) { /* تجاهل */ }
    try { ensureHomeGuard(); } catch (e) { /* تجاهل */ }
    setTimeout(ensureHomeGuard, 500);
    try {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') { guardArmedMem = false; setTimeout(ensureHomeGuard, 100); }
      });
      window.addEventListener('pageshow', () => { guardArmedMem = false; setTimeout(ensureHomeGuard, 100); });
    } catch (e) { /* تجاهل */ }
    window.addEventListener('popstate', () => {
      try {
        if (swallowing) { swallowing = false; return; }
        prevHash = location.hash;
        const atHome = routeIsHome();
        if (!atHome) { guardArmedMem = false; return; }  /* رجوع جوه التطبيق: نسيب الشاشة ترسم عادي */
        const now = Date.now();
        if (now - lastBackAt < 2000) {
          lastBackAt = 0;
          swallowing = true;
          try { window.close(); } catch (e) { /* تجاهل */ }
          try { history.back(); } catch (e) { /* تجاهل */ }
          return;
        }
        lastBackAt = now;
        guardArmedMem = false;
        armGuardNow();  /* الحارس بيترجع يتسلّح فورًا قبل أي حاجة */
        toast('اضغط مرة أخرى للخروج');
      } catch (e) { /* تجاهل */ }
    });
  }

  function parseRoute() {
    const h = String(location.hash || '').replace(/^#\/?/, '');
    const parts = h.split('/').filter(Boolean);
    return { name: parts[0] || '', arg: parts[1] || '' };
  }

  function show(id) {
    $$('.screen').forEach((s) => s.classList.remove('active'));
    const el = $('#' + id);
    if (el) el.classList.add('active');
    window.scrollTo(0, 0);
  }

  /* ---------- الشبكة ---------- */
  async function net(path, opts) {
    opts = opts || {};
    const headers = {};
    if (opts.body) headers['content-type'] = 'application/json';
    headers['x-app-version'] = APP_VERSION;
    if (state.token) headers.authorization = 'Bearer ' + state.token;
    const res = await fetch(API + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch (e) { /* ممكن يكون فاضي */ }
    if (!res.ok) {
      const err = new Error(data.error || ('خطأ في الاتصال (' + res.status + ')'));
      err.status = res.status;
      err.code = data.code;
      throw err;
    }
    return data;
  }

  /* ---------- أوفلاين: مخزن محلي + طابور مزامنة ---------- */
  const ODB_NAME = 'srv2-offline';
  const ODB_VER = 1;
  let _odb = null;
  function odbOpen() {
    if (_odb) return Promise.resolve(_odb);
    return new Promise((res, rej) => {
      let r;
      try { r = indexedDB.open(ODB_NAME, ODB_VER); } catch (e) { return rej(e); }
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('records')) db.createObjectStore('records', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id' });
      };
      r.onsuccess = () => { _odb = r.result; res(_odb); };
      r.onerror = () => rej(r.error);
    });
  }
  async function idbPut(store, val) {
    const db = await odbOpen();
    return new Promise((res, rej) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(val);
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    });
  }
  async function idbAll(store) {
    const db = await odbOpen();
    return new Promise((res, rej) => {
      const tx = db.transaction(store, 'readonly');
      const rq = tx.objectStore(store).getAll();
      rq.onsuccess = () => res(rq.result || []);
      rq.onerror = () => rej(rq.error);
    });
  }
  async function idbDel(store, key) {
    const db = await odbOpen();
    return new Promise((res, rej) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    });
  }
  const offState = { busy: false, queue: 0, online: (typeof navigator === 'undefined' ? true : navigator.onLine) };

  function offPaint() {
    let el = $('#offBar');
    const n = offState.queue;
    const show = !offState.online || n > 0;
    if (!show) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'offBar';
      el.className = 'off-bar';
      document.body.appendChild(el);
    }
    el.textContent = !offState.online
      ? ('أوفلاين — ' + toAr(n) + ' سجل مستني المزامنة')
      : ('بيزامن ' + toAr(n) + ' سجل…');
    el.classList.toggle('syncing', !!offState.online);
  }
  async function offCount() {
    try { const q = await idbAll('queue'); offState.queue = q.length; } catch (e) { offState.queue = 0; }
    offPaint();
    return offState.queue;
  }
  function offRecordShape(kind, id, body) {
    const now = Date.now();
    return {
      id: id,
      kind: kind,
      ref: String(body.ref || ''),
      title: String(body.title || ''),
      date: String(body.date || ''),
      payload: body.payload || {},
      updated_at: now,
      created_at: now,
      owner_id: (state.user && state.user.id) || null,
      by_name: (state.user && state.user.name) || '',
      can_edit: 1,
      _local: 1,
    };
  }
  async function offSaveRecord(kind, id, body) {
    const rec = offRecordShape(kind, id, body);
    const prev = (await idbAll('records')).find((r) => r.id === id);
    if (prev && prev.created_at) rec.created_at = prev.created_at;
    rec.pending = 1;
    await idbPut('records', rec);
    await idbPut('queue', { id: rec.id, op: 'save', kind, body: { kind, id, date: rec.date, ref: rec.ref, title: rec.title, payload: rec.payload }, ts: Date.now() });
    await offCount();
    return rec;
  }
  async function offDeleteRecord(id) {
    await idbDel('records', id);
    await idbPut('queue', { id, op: 'del', ts: Date.now() });
    await offCount();
  }
  async function offMirrorFromServer(recs) {
    try {
      const q = await idbAll('queue');
      const busy = new Set(q.map((x) => x.id));
      for (const r of recs) {
        if (busy.has(r.id)) continue;
        await idbPut('records', Object.assign({}, r, { _local: 0 }));
      }
    } catch (e) { /* تجاهل */ }
  }
  async function offLocalRecords(kind) {
    const all = await idbAll('records');
    return kind ? all.filter((r) => r.kind === kind) : all;
  }
  async function offMarkSynced(id) {
    try {
      const all = await idbAll('records');
      const rec = all.find((r) => r.id === id);
      if (rec) { rec.pending = 0; rec.synced = 1; await idbPut('records', rec); }
    } catch (e) { /* تجاهل */ }
  }
  async function offFlush() {
    if (offState.busy) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) { await offCount(); return; }
    offState.busy = true;
    try {
      const q = await idbAll('queue');
      q.sort((a, b) => a.ts - b.ts);
      for (const op of q) {
        try {
          if (op.op === 'del') {
            try { await net('/api/records/' + encodeURIComponent(op.id), { method: 'DELETE' }); } catch (e) { if (!e.status || e.status >= 500) throw e; }
          } else {
            let srv = null;
            try { srv = await net('/api/records/' + encodeURIComponent(op.id)); } catch (e) { srv = null; }
            if (srv && srv.record && Number(srv.record.updated_at || 0) > Number(op.ts || 0)) {
              await idbDel('queue', op.id);
              await idbPut('records', Object.assign({}, srv.record, { _local: 0, pending: 0, synced: 1 }));
              continue;
            }
            const local = (await idbAll('records')).find((r) => r.id === op.id);
            const body = local
              ? { kind: local.kind, id: local.id, date: local.date, ref: local.ref, title: local.title, payload: local.payload || {} }
              : op.body;
            try { (window.__flushLog = window.__flushLog || []).push(JSON.stringify(body).slice(0, 160)); } catch (e0) { /* تجاهل */ }
            await net('/api/records', { method: 'POST', body });
          }
          await idbDel('queue', op.id);
          if (op.op !== 'del') await offMarkSynced(op.id);
        } catch (e) {
          if (e && e.status === 401) break;
        }
      }
    } finally {
      offState.busy = false;
      await offCount();
    }
  }
  try { window.__offQueue = () => idbAll('queue'); window.__offRecords = () => idbAll('records'); } catch (e) { /* تجاهل */ }
  async function offlineFallback(path, opts) {
    const method = (opts && opts.method) || 'GET';
    const m1 = path.match(/^\/api\/records\?kind=([^&]+)/);
    if (method === 'GET' && /^\/api\/records(\?|$)/.test(path)) {
      const kind = m1 ? decodeURIComponent(m1[1]) : '';
      const recs = await offLocalRecords(kind);
      const counts = {};
      const all = await offLocalRecords('');
      all.forEach((r) => { counts[r.kind] = (counts[r.kind] || 0) + 1; });
      return { ok: true, records: recs, counts, byKind: counts, grants: state.grants || [], offline: true };
    }
    if (method === 'GET') {
      const m2 = path.match(/^\/api\/records\/(.+)$/);
      if (m2) {
        const id = decodeURIComponent(m2[1]);
        const rec = (await offLocalRecords('')).find((r) => r.id === id);
        if (!rec) { const e = new Error('السجل مش موجود محليًا'); e.status = 404; throw e; }
        return { ok: true, record: rec, offline: true };
      }
    }
    if (method === 'POST' && /^\/api\/records$/.test(path)) {
      const b = opts.body || {};
      const rec = await offSaveRecord(b.kind, b.id || (b.kind + '-' + Date.now().toString(36)), b);
      return { ok: true, id: rec.id, record: rec, offline: true };
    }
    if ((method === 'PATCH' || method === 'DELETE') && /^\/api\/records\//.test(path)) {
      const id = decodeURIComponent(path.replace('/api/records/', ''));
      if (method === 'DELETE') { await offDeleteRecord(id); return { ok: true, offline: true }; }
      const b = opts.body || {};
      const rec = await offSaveRecord(b.kind || 'survey', id, b);
      return { ok: true, id: rec.id, record: rec, offline: true };
    }
    return null;
  }

  async function api(path, opts) {
    opts = opts || {};
    try {
      const data = await net(path, opts);
      const method = opts.method || 'GET';
      if (method !== 'GET' && /^\/api\/cureq\//.test(path)) { try { setTimeout(() => { notifSync(); }, 400); } catch (e) { /* تجاهل */ } }
      if (method === 'GET' && /^\/api\/records(\?|$)/.test(path) && data && data.records) {
        offMirrorFromServer(data.records);
      } else if (method !== 'GET' && data && data.record) {
        try { await idbPut('records', Object.assign({}, data.record, { _local: 0, pending: 0 })); } catch (e) { /* تجاهل */ }
      }
      return data;
    } catch (e) {
      const offlineish = (!e.status) || e.status >= 500 || !navigator.onLine;
      if (offlineish) {
        try {
          const fb = await offlineFallback(path, opts);
          if (fb) { offState.online = false; offCount(); return fb; }
        } catch (e2) { throw e2; }
      }
      throw e;
    }
  }

  try {
    window.addEventListener('online', () => { offState.online = true; offPaint(); offFlush(); });
    window.addEventListener('offline', () => { offState.online = false; offCount(); });
    setInterval(() => { if (navigator.onLine) offFlush(); else offCount(); }, 20000);
  } catch (e) { /* تجاهل */ }

  function setToken(t) {
    state.token = t || '';
    if (t) localStorage.setItem('srv2.token', t);
    else localStorage.removeItem('srv2.token');
  }

  async function doSetup(ev) {
    ev.preventDefault();
    const msg = $('#suMsg');
    msg.textContent = '';
    const btn = $('#suBtn');
    btn.disabled = true;
    try {
      const d = await api('/api/setup', {
        method: 'POST',
        body: { name: $('#suName').value.trim(), username: $('#suUser').value.trim(), password: $('#suPass').value },
      });
      setToken(d.token);
      state.user = d.user;
      $('#suPass').value = '';
      afterLogin();
    } catch (e) {
      msg.textContent = e.message;
      btn.disabled = false;
    }
  }

  /* ---------- الدخول ---------- */

  /* ===== فتح التطبيق بالبصمة (اختياري بالكامل) ===== */
  const PK_KEY = 'srv2.pkUser';
  function pkApi() { return window.ServefyPasskey || null; }
  function pkSupported() { try { return !!(pkApi() && pkApi().supported && pkApi().supported()); } catch (e) { return false; } }
  /* البصمة/الوش لازم يكون متسجل على الجهاز نفسه — مش أي مفتاح خارجي */
  async function pkPlatformReady() {
    if (!pkSupported()) return false;
    try {
      if (!(window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable)) return false;
      return !!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
    } catch (e) { return false; }
  }
  function pkUnavailableText() {
    return 'البصمة مش متاحة للتطبيق على الجهاز ده دلوقتي. اتأكد إن فيه بصمة أو قفل شاشة متسجل في إعدادات الموبايل، وإن خدمة الملء التلقائي (Autofill) متظبطة على Google، وإن المتصفح محدَّث — وبعدها ارجع فعّلها من هنا. الباسورد شغال عادي.';
  }
  function pkFlagFor(username) { try { return localStorage.getItem(PK_KEY) === String(username || ''); } catch (e) { return false; } }
  function pkSetFlag(username) { try { if (username) localStorage.setItem(PK_KEY, String(username)); else localStorage.removeItem(PK_KEY); } catch (e) { /* تجاهل */ } }

  function pkWithTimeout(p, ms) {
    return new Promise((resolve, reject) => {
      let done = false;
      const t = setTimeout(() => { if (!done) { done = true; const err = new Error('timeout'); err.name = 'TimeoutError'; reject(err); } }, ms || 70000);
      Promise.resolve(p).then((v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } },
        (e) => { if (!done) { done = true; clearTimeout(t); reject(e); } });
    });
  }
  async function pkEnable() {
    if (!pkSupported()) { toast('الجهاز أو المتصفح ده مش بيدعم البصمة'); return; }
    if (!(await pkPlatformReady())) { toast(pkUnavailableText()); paintPasskeySetting(); return; }
    try {
      const o = await api('/api/passkey/register/options', { method: 'POST', body: {} });
      const cred = await pkWithTimeout(pkApi().create(o.options), 70000);
      await api('/api/passkey/register/verify', { method: 'POST', body: { challengeId: o.challengeId, response: cred } });
      pkSetFlag(state.user && state.user.username);
      if (state.user) state.user.hasPasskey = true;
      toast('اتفعّل — تقدر تفتح التطبيق بالبصمة');
      openSettings();
    } catch (e) {
      const info = { name: String((e && e.name) || ''), message: String((e && e.message) || '') };
      try { api('/api/passkey/fail', { method: 'POST', body: { stage: 'register', name: info.name, message: info.message } }).catch(() => {}); } catch (e2) { /* تجاهل */ }
      toast(pkErrorText(info));
      try { paintPasskeySetting(); } catch (e3) { /* تجاهل */ }
    }
  }
  function pkErrorText(info) {
    const n = String((info && info.name) || '');
    if (n === 'NotAllowedError') return 'البصمة اتلغت أو الوقت عدّى — جرّب تاني وخلي صباعك على الحساس';
    if (n === 'InvalidStateError') return 'البصمة مسجلة على الجهاز ده خلاص';
    if (n === 'NotSupportedError') return 'الجهاز أو المتصفح مش بيدعم النوع ده من البصمة — الباسورد شغال عادي';
    if (n === 'SecurityError') return 'المتصفح رافض البصمة على اللينك ده — الباسورد شغال عادي';
    if (n === 'TimeoutError') return 'شاشة البصمة علّقت — قفلتها ومفيش حاجة اتغيرت. جرّب تاني أو ادخل بالباسورد';
    return 'مش قادر أسجّل البصمة على الجهاز ده. أشهر سبب: خدمة الملء التلقائي (Autofill) في إعدادات الموبايل مش على Google — ظبّطها وجرّب تاني. وبرضه اتأكد إن المتصفح وGoogle Play Services محدثين. أو كمّل بالباسورد عادي — مفيش أي حاجة اتقفلت.';
  }
  async function pkDisable() {
    if (!confirm('هيتوقف فتح التطبيق بالبصمة على الجهاز ده. الباسورد هيفضل شغال عادي. متأكد؟')) return;
    try {
      await api('/api/passkey', { method: 'DELETE' });
      pkSetFlag('');
      if (state.user) state.user.hasPasskey = false;
      toast('اتوقف فتح التطبيق بالبصمة');
      openSettings();
    } catch (e) { toast((e && e.message) || 'مش قادر أوقفها'); }
  }
  async function pkLogin() {
    const user = ($('#lgUser') && $('#lgUser').value || '').trim();
    if (!user) { loginError('اكتب اسم المستخدم الأول'); return; }
    if (!(await pkPlatformReady())) { loginError('البصمة مش متاحة على الجهاز دلوقتي — ادخل بالباسورد'); paintPasskeyLogin(); return; }
    const btn = $('#lgPkBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'بيفتح…'; }
    try {
      const o = await api('/api/passkey/login/options', { method: 'POST', body: { username: user } });
      const cred = await pkWithTimeout(pkApi().get(o.options), 70000);
      const d = await api('/api/passkey/login/verify', { method: 'POST', body: { challengeId: o.challengeId, response: cred } });
      setToken(d.token);
      state.user = d.user;
      try { localStorage.setItem('srv2.lastUser', String(user || '').trim()); } catch (e) { /* تجاهل */ }
      afterLogin({ passkey: true });
    } catch (e) {
      const info = { name: String((e && e.name) || ''), message: String((e && e.message) || '') };
      try { api('/api/passkey/fail', { method: 'POST', body: { stage: 'login', name: info.name, message: info.message } }).catch(() => {}); } catch (e2) { /* تجاهل */ }
      loginError(pkErrorText(info) + ' — ادخل بالباسورد عادي');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'دخول بالبصمة'; }
    }
  }
  async function paintPasskeyLogin() {
    const btn = $('#lgPkBtn');
    if (!btn) return;
    const user = ($('#lgUser') && $('#lgUser').value || '').trim();
    let show = pkSupported() && !!user && pkFlagFor(user);
    if (show) show = await pkPlatformReady();
    btn.classList.toggle('hidden', !show);
  }

  function loginError(msg) {
    const m = $('#lgMsg');
    m.textContent = msg || '';
    m.classList.toggle('ok', false);
  }

  async function doLogin(ev) {
    ev.preventDefault();
    loginError('');
    const btn = $('#lgBtn');
    btn.disabled = true;
    btn.textContent = 'بيدخل…';
    try {
      const d = await api('/api/auth/login', {
        method: 'POST',
        body: { username: $('#lgUser').value.trim(), password: $('#lgPass').value },
      });
      setToken(d.token);
      state.user = d.user;
      try { localStorage.setItem('srv2.lastUser', String($('#lgUser').value || '').trim()); } catch (e) { /* تجاهل */ }
      $('#lgPass').value = '';
      afterLogin();
    } catch (e) {
      loginError(e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'دخول';
    }
  }

  async function refreshMeta() {
    try {
      const d = await api('/api/me');
      state.user = d.user;
      state.grants = d.grants || [];
      setPermsFrom(d);
      state.byKind = d.byKind || {};
      if (d.rateHistory) { state.rateHistory = d.rateHistory; window.__rateHist = d.rateHistory; }
      if (d.salaryHistory) { state.salaryHistory = d.salaryHistory; window.__salaryHist = d.salaryHistory; }
      window.__me = d.user || null;
    } catch (e) { /* مش مشكلة */ }
  }

  /* ===== v142: تغيير الباسورد الافتراضي إجباري أول دخول ===== */
  function forcePasswordChange() {
    return new Promise((resolve) => {
      if (document.getElementById('pwForce')) { resolve(); return; }
      const el = document.createElement('div');
      el.id = 'pwForce';
      el.className = 'picker';
      el.style.zIndex = '9998';
      el.innerHTML = '<div class="picker-box" style="border-radius:18px;max-width:520px;margin:0 auto">' +
        '<h3>أهلاً بيك في تطبيق ابتكار</h3>' +
        '<p class="hint" style="margin:0 4px 14px;font-size:14px">لازم تغيّر الباسورد دلوقتي عشان تكمّل.</p>' +
        '<div class="field"><label for="pfNew">الباسورد الجديد</label><input id="pfNew" type="password" autocomplete="new-password" placeholder="8 حروف على الأقل"></div>' +
        '<div class="field"><label for="pfNew2">تأكيد الباسورد الجديد</label><input id="pfNew2" type="password" autocomplete="new-password"></div>' +
        '<button class="btn btn-primary" id="pfGo" type="button">تغيير الباسورد</button>' +
        '<div class="msg" id="pfMsg"></div></div>';
      document.body.appendChild(el);
      const msg = el.querySelector('#pfMsg');
      const btn = el.querySelector('#pfGo');
      const a1 = el.querySelector('#pfNew');
      const a2 = el.querySelector('#pfNew2');
      btn.onclick = async () => {
        msg.textContent = '';
        const pw = a1.value;
        const pw2 = a2.value;
        if (!pw || pw.length < 8) { msg.textContent = 'الباسورد الجديد لازم 8 حروف على الأقل'; return; }
        if (pw !== pw2) { msg.textContent = 'الباسورد واللي أكده مش زي بعض'; return; }
        if (pw === '00000000') { msg.textContent = 'اختار باسورد غير الباسورد الافتراضي 00000000'; return; }
        btn.disabled = true;
        btn.textContent = 'بيحفظ…';
        try {
          await api('/api/me/password', { method: 'POST', body: { password: pw } });
          if (state.user) state.user.mustChangePassword = false;
          try { el.remove(); } catch (e) { /* تجاهل */ }
          toast('تم تغيير الباسورد');
          resolve();
        } catch (e) {
          msg.textContent = e.message || 'مش قادر أغيّر الباسورد';
          btn.disabled = false;
          btn.textContent = 'تغيير الباسورد';
        }
      };
    });
  }

  function askEffective(opts) {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'picker';
      el.style.zIndex = '9997';
      el.innerHTML = '<div class="picker-box" style="border-radius:18px;max-width:520px;margin:0 auto">' +
        '<h3>' + esc(opts.title) + '</h3>' +
        (opts.hint ? '<p class="hint" style="margin:0 4px 12px;font-size:13.5px">' + esc(opts.hint) + '</p>' : '') +
        (opts.fields || []).map((f) => '<div class="field"><label>' + esc(f.label) + '</label>' +
          '<input data-k="' + esc(f.key) + '" inputmode="decimal" value="' + esc(String(f.value == null ? '' : f.value)) + '" placeholder="' + esc(f.placeholder || '') + '"></div>').join('') +
        '<div class="field"><label>' + esc(opts.dateLabel || 'يسري من تاريخ') + ' (يوم/شهر/سنة)</label>' +
          '<input type="date" id="effDate" value="' + esc(opts.dateDef || todayISO()) + '" style="' + inpStyle + '">' +
          '<div class="hint" id="effDateHint" style="margin-top:6px"></div></div>' +
        '<button class="btn btn-primary btn-wide" id="effOk" type="button">' + esc(opts.okText || 'حفظ') + '</button>' +
        '<button class="btn btn-soft btn-wide" id="effCancel" type="button" style="margin-top:8px">إلغاء</button>' +
        '<div class="msg" id="effMsg"></div></div>';
      document.body.appendChild(el);
      const msg = el.querySelector('#effMsg');
      const dEl = el.querySelector('#effDate');
      const dHint = el.querySelector('#effDateHint');
      const paintD = () => {
        const v = String((dEl && dEl.value) || '');
        if (dHint) dHint.textContent = /^\d{4}-\d{2}-\d{2}$/.test(v) ? ('يسري من: ' + fmtDate(v)) : 'اختار التاريخ';
      };
      if (dEl) dEl.onchange = paintD;
      paintD();
      const close = (v) => { try { el.remove(); } catch (e) { } resolve(v); };
      el.querySelector('#effCancel').onclick = () => close(null);
      el.querySelector('#effOk').onclick = () => {
        msg.textContent = '';
        const vals = {};
        let bad = '';
        (opts.fields || []).forEach((f) => {
          const inp = el.querySelector('[data-k="' + f.key + '"]');
          const n = Number(String((inp && inp.value) || '').replace(/[^0-9.\-]/g, ''));
          if (!isFinite(n) || n <= 0) bad = f.label;
          vals[f.key] = n;
        });
        if (bad) { msg.textContent = 'اكتب ' + bad + ' بالأرقام'; return; }
        const dv = String((el.querySelector('#effDate') || {}).value || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dv)) { msg.textContent = 'اختار تاريخ سريان صحيح'; return; }
        close({ values: vals, date: dv });
      };
    });
  }

  function needSalary() {
    return !!(state.user && !(Number(state.user.salary) > 0));
  }
  function forceSalarySetup() {
    return new Promise((resolve) => {
      if (document.getElementById('salForce')) { resolve(); return; }
      const el = document.createElement('div');
      el.id = 'salForce';
      el.className = 'picker';
      el.style.zIndex = '9999';
      el.innerHTML = '<div class="picker-box" style="border-radius:18px;max-width:520px;margin:0 auto">' +
        '<h3>الرقم الوظيفي والمرتب</h3>' +
        '<p class="hint" style="margin:0 4px 14px;font-size:14px">لازم تسجّل رقمك الوظيفي ومرتبك الشهري قبل ما تكمّل — قيمة اليوم الإضافي بتتحسب من المرتب (÷ ٢٦).</p>' +
        '<div class="field"><label for="sfEmp">الرقم الوظيفي</label><input id="sfEmp" inputmode="numeric" placeholder="مثال: 93" value="' + esc((state.user && state.user.empno) || '') + '"></div>' +
        '<div class="field"><label for="sfSal">المرتب الشهري (جنيه)</label><input id="sfSal" inputmode="decimal" placeholder="مثال: 7500"></div>' +
        '<div class="field"><label for="sfFrom">المرتب يسري من تاريخ (يوم/شهر/سنة)</label><input id="sfFrom" type="date" value="' + esc(firstOfMonthISO()) + '" style="' + inpStyle + '"><div class="hint" id="sfFromHint" style="margin-top:6px"></div></div>' +
        '<button class="btn btn-primary" id="sfGo" type="button">حفظ ومتابعة</button>' +
        '<div class="msg" id="sfMsg"></div></div>';
      document.body.appendChild(el);
      const msg = el.querySelector('#sfMsg');
      const btn = el.querySelector('#sfGo');
      const eI = el.querySelector('#sfEmp');
      const sI = el.querySelector('#sfSal');
      const fI = el.querySelector('#sfFrom');
      const fHint = el.querySelector('#sfFromHint');
      const paintF = () => {
        const v = String((fI && fI.value) || '');
        if (fHint) fHint.textContent = /^\d{4}-\d{2}-\d{2}$/.test(v) ? ('يسري من: ' + fmtDate(v)) : 'اختار التاريخ';
      };
      if (fI) fI.onchange = paintF;
      paintF();
      btn.onclick = async () => {
        msg.textContent = '';
        const emp = String(eI.value || '').trim();
        const sal = Number(String(sI.value || '').replace(/[^0-9.]/g, ''));
        const sFrom = String((el.querySelector('#sfFrom') || {}).value || '').trim();
        if (!emp) { msg.textContent = 'اكتب الرقم الوظيفي'; return; }
        if (!isFinite(sal) || sal <= 0) { msg.textContent = 'اكتب المرتب الشهري بالأرقام'; return; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(sFrom)) { msg.textContent = 'اختار تاريخ سريان المرتب'; return; }
        btn.disabled = true;
        btn.textContent = 'بيحفظ…';
        try {
          const d = await api('/api/me', { method: 'PATCH', body: { empno: emp, salary: sal, salaryFrom: sFrom, screen: 'onboarding' } });
          if (d && d.user) { state.user.salary = d.user.salary; state.user.empno = d.user.empno; }
          if (d && d.salaryHistory) { state.salaryHistory = d.salaryHistory; window.__salaryHist = d.salaryHistory; }
          try { el.remove(); } catch (e) { /* تجاهل */ }
          toast('اتحفظ المرتب');
          resolve();
        } catch (e) {
          msg.textContent = e.message || 'مش قادر أحفظ';
          btn.disabled = false;
          btn.textContent = 'حفظ ومتابعة';
        }
      };
    });
  }

  async function afterLogin(opts) {
    const viaPasskey = !!(opts && opts.passkey);
    /* أول ما يدخل: نسجل موقعه على طول (لو الإذن متاح) ونوريه إن التسجيل شغال */
    try { setTimeout(() => { locCapture(true); locPaint(); }, 2500); } catch (e) { /* تجاهل */ }
    try { setTimeout(() => { notifRefresh(); }, 1200); } catch (e) { /* تجاهل */ }
    state.mode = 'hub';
    setRoute('home');
    state.q = '';
    state.kind = 'survey';
    await refreshMeta();
    /* v142: الباسورد الافتراضي بيتغيّر قبل أي شاشة تانية — مفيش طريق يتخطاه */
    if (state.user && state.user.mustChangePassword) { try { await forcePasswordChange(); } catch (e) { /* تجاهل */ } }
    if (needSalary()) { try { await forceSalarySetup(); } catch (e) { /* تجاهل */ } }
    goHome();
    try { await paintPermGate(); } catch (e) { /* تجاهل */ }
    if (!viaPasskey) setTimeout(() => { pkMaybeAsk().catch(() => {}); }, 2500);
  }

  async function paintPasskeySetting() {
    const st = $('#stPk');
    const btn = $('#stPkBtn');
    const hint = $('#stPkHint');
    if (!st || !btn) return;
    const on = !!(state.user && state.user.hasPasskey);
    const baseHint = 'اختياري خالص. لو شغّلته، تقدر تفتح التطبيق ببصمة إصبعك أو وشك على الجهاز ده — والباسورد بيفضل شغال في أي وقت كبديل.';
    if (!pkSupported()) {
      st.textContent = 'مش مدعوم على الجهاز ده';
      btn.classList.add('hidden');
      if (hint) hint.textContent = baseHint;
      return;
    }
    /* لو البصمة مفعّلة خلاص، بنعرض «إيقاف» على طول؛ وغير كده بنتأكد إن الجهاز فيه بصمة/قفل شاشة متسجل */
    let ready = on;
    if (!ready) {
      st.textContent = 'بيتحقق…';
      btn.classList.add('hidden');
      ready = await pkPlatformReady();
    }
    if (!ready) {
      st.textContent = 'مش متاح على الجهاز دلوقتي';
      btn.classList.add('hidden');
      if (hint) hint.textContent = pkUnavailableText();
      return;
    }
    if (hint) hint.textContent = baseHint;
    btn.classList.remove('hidden');
    st.textContent = on ? 'مفعّل' : 'مقفول';
    btn.textContent = on ? 'إيقاف' : 'تشغيل';
    btn.onclick = () => { btn.disabled = true; (on ? pkDisable() : pkEnable()).finally(() => { btn.disabled = false; }); };
  }
  function openSettings() {
    try { setTimeout(() => { notifRefresh().then(() => { try { notifPaintSetting(); } catch (e) {} }); }, 80); } catch (e) { /* تجاهل */ }
    try { setTimeout(() => { locPaint(); }, 60); } catch (e) { /* تجاهل */ }
    if (!state.user) return;
    /* سعر الحافز والبدل: لمسؤول النظام بس — بتتحسب هنا كل مرة تفتح الإعدادات */
    try { const _rb = $('#stRatesBtn'); if (_rb) _rb.classList.toggle('hidden', !(state.user && state.user.role === 'admin')); } catch (e) { /* تجاهل */ }
    setRoute('settings');
    try { paintPasskeySetting().catch(() => {}); } catch (e) { /* تجاهل */ }
    $('#stWho').textContent = state.user.username;
    $('#stName').textContent = state.user.name || '—';
    $('#stUser').textContent = state.user.username;
    $('#stRole').textContent = ROLE_LABEL[state.user.role] || '';
    const emp = $('#stEmpno');
    if (emp) emp.textContent = state.user.empno || '—';
    const sal = $('#stSalary');
    if (sal) sal.textContent = Number(state.user.salary || 0) ? money(state.user.salary) + ' جنيه' : 'حدد راتبك';
    const br = $('#stBonusRate');
    if (br) br.textContent = money(Number(state.user.bonusRate == null ? 70 : state.user.bonusRate)) + ' جنيه';
    const se = $('#stSumEmail');
    if (se) se.textContent = (state.user.sumEmail == null ? 1 : Number(state.user.sumEmail)) ? 'شغال' : 'متوقف';
    const ia = $('#stImgAuto');
    if (ia) ia.textContent = phAutoOn() ? 'شغال' : 'متوقف';
    const tr = $('#stTravelRate');
    if (tr) tr.textContent = money(Number(state.user.travelRate == null ? 150 : state.user.travelRate)) + ' جنيه';
    const ver = $('#stVer');
    if (ver) ver.textContent = APP_VERSION;
    const errLine = $('#stErr');
    if (errLine) {
      const le = (typeof window !== 'undefined' && window.__lastErr) || null;
      if (le) {
        errLine.classList.remove('hidden');
        errLine.textContent = 'آخر خطأ تقني: ' + String(le.msg || '').slice(0, 120) + ' — ' + String(le.stack || '').slice(0, 220);
      } else {
        errLine.classList.add('hidden');
        errLine.textContent = '';
      }
    }
    try { paintBk(); } catch (e) { /* تجاهل */ }
    try { driveRefresh(); } catch (e) { /* تجاهل */ }
    try { bindAvatar(); } catch (e) { /* تجاهل */ }
    try { pushPaint(); } catch (e) { /* تجاهل */ }
    show('scr-settings');
  }

  function logout() {
    api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {});
    setToken('');
    state.user = null;
    state.mode = 'hub';
    state.q = '';
    state.kind = 'survey';
    state.grants = [];
    state.perms = {};
    state.byKind = {};
    setRoute('login');
    show('scr-login');
  }

  /* ---------- الرئيسية ---------- */
  /* ---------- أدوات آمنة: ممنوع أي كود يقع لو العنصر مش موجود ---------- */
  function setHTML(el, html) {
    if (!el) { try { console.warn('[ibtikar] setHTML: element missing'); } catch (e) { /* تجاهل */ } return false; }
    try { el.innerHTML = html; return true; } catch (e) { return false; }
  }
  /* v148: مين صاحب السجل — ورقة التايم شيت ما تخلطش سجلات الحسابات ببعض */
  function recOwnerKey(r) {
    let p = {};
    try { p = payloadOf(r) || {}; } catch (e) { p = {}; }
    return {
      id: (r && r.owner_id !== undefined && r.owner_id !== null) ? String(r.owner_id) : '',
      empno: String((p && p.tech_empno) || (r && r.by_empno) || ''),
    };
  }
  function recBelongsTo(r, who) {
    const o = recOwnerKey(r);
    /* سجل قديم من غير أي علامة ملكية — يفضل ظاهر زي ما هو */
    if (!o.id && !o.empno) return true;
    const w = who || {};
    if (o.id) return String(w.id || '') ? (o.id === String(w.id)) : true;
    return String(w.empno || '') ? (o.empno === String(w.empno)) : true;
  }
  function currentWho() {
    const u = (typeof state !== 'undefined' && state && state.user) ? state.user : null;
    return u ? { id: u.id, empno: u.empno } : null;
  }
  /* سجلات التايم شيت بتاعة صاحب الحساب: بنطلب «سجلي» من السيرفر، ولو رجّع صفر
     بنجيب الكل ونصفّي محليًا — عشان الورقة ما تفضاش أبدًا */
  async function tsMineRecords() {
    try {
      const d = await api('/api/records?kind=timesheet&scope=mine');
      const recs = (d && d.records) || [];
      if (recs.length) return recs;
    } catch (e) { /* تجاهل — بنجرب الكل */ }
    /* الرجوع لـ«الكل» للأدمن/المدير بس — لغيره ممنوع يطلب سجلات الناس */
    const boss = state.user && (state.user.role === 'admin' || state.user.role === 'manager');
    if (!boss) return [];
    try {
      const all = await api('/api/records?kind=timesheet&scope=all');
      const who = currentWho();
      return ((all && all.records) || []).filter((r) => recBelongsTo(r, who));
    } catch (e) { return []; }
  }
  /* سجل يوم واحد: بنفضّل السجل الصريح على «إجازة أسبوعية» الافتراضية، وبعدها الأحدث */
  function recDayKind(r) { try { return String((payloadOf(r) || {}).kind || 'work'); } catch (e) { return 'work'; } }
  function dedupeDays(list) {
    const byDate = {};
    const who = currentWho();
    (list || []).forEach((r) => {
      if (!r) return;
      if (!recBelongsTo(r, who)) return;
      const d = String(r.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      const prev = byDate[d];
      if (!prev) { byDate[d] = r; return; }
      const prevDefault = recDayKind(prev) === 'off_week';
      const curDefault = recDayKind(r) === 'off_week';
      if (prevDefault && !curDefault) { byDate[d] = r; return; }
      if (prevDefault === curDefault && Number(r.updated_at || 0) > Number(prev.updated_at || 0)) byDate[d] = r;
    });
    return Object.keys(byDate).sort((a, b) => (a < b ? 1 : -1)).map((d) => byDate[d]);
  }

  function visibleKinds() {
    /* v152 (مواصفة محمد ٢٨ ديسمبر): السائق — تايم شيت وعهد بس، وبسجلاته هو.
       السيرفيهات والتسليمات وخطة التوزيع بتظهر في الرئيسية ومكتوب عليها «ليس لديك صلاحية». */
    if (state.user && state.user.role === 'driver') {
      return ['timesheet', 'custody'];
    }
    if (state.user && state.user.role !== 'admin') {
      /* خطة التوزيع مقفولة على مسؤول النظام بس لحد ما تخلص التجربة */
      const selfKinds = ['survey', 'timesheet', 'custody', 'handover'];
      const canDist = state.user.role === 'coordinator' && (state.grants || []).includes('distribution');
      return Object.keys(KIND_LABEL).filter((k) => (k !== 'distribution' || canDist) && (
        state.user.role !== 'coordinator' ? true
          : (selfKinds.indexOf(k) >= 0 || (state.grants || []).includes(k) || (state.byKind || {})[k] > 0)
      ));
    }
    if (state.user && state.user.role === 'coordinator') {
      const g = state.grants || [];
      const own = state.byKind || {};
      return Object.keys(KIND_LABEL).filter((k) => g.includes(k) || (own[k] || 0) > 0);
    }
    return Object.keys(KIND_LABEL);
  }

  function tabList() {
    const out = [];
    visibleKinds().forEach((k) => out.push({ kind: k, scope: 'mine', label: KIND_LABEL[k] }));
    /* تاب منفصلة لسجلات الآخرين — بس في الأقسام اللي الحساب ليه صلاحية عليها */
    if (state.user && state.user.role === 'coordinator') {
      /* v177: الأقسام الممنوحة له بس — مفيش سيرفي/تسليم مفتوح تلقائي */
      const kinds = Array.from(new Set((state.grants || []).filter((k) => permOf(k).view)));
      kinds.forEach((k) => {
        if (KIND_LABEL[k] && k !== 'distribution') out.push({ kind: k, scope: 'others', label: (KIND_LABEL[k] || k) + ' — الآخرون' });
      });
    }
    return out;
  }
  function paintTabs() {
    const tabs = $('#hmTabs');
    if (!tabs) return;
    const back = '<button class="tab" id="hmBackHub">‹ رجوع</button>';
    const curScope = state.scope || 'mine';
    tabs.innerHTML = back + tabList().map((t) => {
      const on = state.kind === t.kind && curScope === t.scope;
      const n = (t.scope === 'mine' && state.kind === t.kind) ? (state.counts[t.kind] || 0) : 0;
      return '<button class="tab' + (on ? ' on' : '') + '" data-kind="' + esc(t.kind) + '" data-scope="' + t.scope + '">' +
        esc(t.label) + (n ? ' <span style="opacity:.75">(' + n + ')</span>' : '') + '</button>';
    }).join('');
    const bk = $('#hmBackHub');
    if (bk) bk.onclick = () => { state.mode = 'hub'; state.q = ''; setRoute('home'); renderHome(); };
    $$('#hmTabs .tab[data-kind]').forEach((b) => b.addEventListener('click', () => {
      state.kind = b.getAttribute('data-kind');
      state.scope = b.getAttribute('data-scope') || 'mine';
      /* الشاشة بتتبني من الأول عشان بلوكات القسم (إجمالي العهدة/تصدير الشهر) ما تفضلش من التاب اللي قبله */
      renderList($('#hmBody'));
      loadRecords();
    }));
  }

  function isTech() { return state.user && state.user.role === 'tech'; }
  function isDriver() { return state.user && state.user.role === 'driver'; }

  async function goHome() {
    if (!state.user) return;
    $('#hmName').textContent = state.user.name || state.user.username;
    $('#hmRole').textContent = (ROLE_LABEL[state.user.role] || '') + (state.user.empno ? ' · ' + toAr(String(state.user.empno)) : '');
    try { setTimeout(() => { locPaint(); }, 50); } catch (e) { /* تجاهل */ }
    if (!state.mode) state.mode = 'hub';
    setRoute(state.mode === 'month' ? 'month/' + (state.tsMonthView || '') : (state.mode === 'list' ? 'list/' + state.kind : 'home'));
    show('scr-home');
    renderHome();
    try { paintAvatar(); } catch (e) { /* تجاهل */ }
    if (state.mode === 'list') await loadRecords();
    maybeRunPendingUpdate();
  }

  function brandBlock() {
    return '<div class="home-brand"><img src="../icon-192.png" alt="ابتكار" style="width:150px;height:150px;object-fit:contain"><div><b>ابتكار</b><span>by Mohamed Farag</span></div></div>';
  }

  /* ================= الإشعارات: حاجة مستنية إجراء ================= */
  let _notif = { open: 0, items: [], at: 0 };
  function notifPaintBadge() {
    const b = $('#hmBellBadge');
    if (!b) return;
    const n = Number(_notif.open || 0);
    if (n > 0) { b.textContent = n > 9 ? '9+' : String(n); b.classList.remove('hidden'); }
    else b.classList.add('hidden');
  }
  async function notifRefresh() {
    try {
      const d = await api('/api/notif');
      _notif = { open: Number(d.open || 0), items: d.notifications || [], at: Date.now() };
    } catch (e) { /* أوفلاين: بنسيب آخر قايمة */ }
    notifPaintBadge();
    try { paintNotifHomeCard(); } catch (e) { /* تجاهل */ }
    return _notif;
  }
  async function notifSync() {
    try { await api('/api/notif/sync', { method: 'POST', body: {} }); } catch (e) { /* تجاهل */ }
    try { await notifRefresh(); } catch (e) { /* تجاهل */ }
  }
  function notifOpenItems() { return (_notif.items || []).filter((x) => x.state === 'open'); }
  function notifAgo(ms) {
    const d = Math.max(0, Date.now() - Number(ms || 0));
    const m = Math.floor(d / 60000);
    if (m < 1) return 'دلوقتي';
    if (m < 60) return 'من ' + toAr(m) + ' دقيقة';
    const h = Math.floor(m / 60);
    if (h < 24) return 'من ' + toAr(h) + ' ساعة';
    return 'من ' + toAr(Math.floor(h / 24)) + ' يوم';
  }
  function notifRowHTML(n) {
    return '<div data-notif-row="' + esc(n.id) + '" style="padding:10px 0;border-bottom:1px solid #eef2f8;cursor:pointer">' +
      '<div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">' +
      '<b style="font-size:13.5px;color:#0f2b46">' + esc(n.title || '') + '</b>' +
      '<span class="hint" style="font-size:11px;white-space:nowrap">' + esc(notifAgo(n.created_at)) + '</span></div>' +
      (n.body ? '<div class="hint" style="font-size:12.5px">' + esc(n.body) + '</div>' : '') + '</div>';
  }
  function paintNotifHomeCard() {
    const host = $('#hubNotifCard');
    if (!host) return;
    const open = notifOpenItems();
    if (!open.length || !(state.user && state.user.notifOn)) { host.innerHTML = ''; return; }
    host.innerHTML = '<div class="alert-card" style="display:block;text-align:right">' +
      '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px">' +
      '<b style="font-size:13.5px">عندك ' + toAr(open.length) + ' حاجة مستنية إجراء</b>' +
      '<button class="btn btn-sm btn-ghost" id="hubNotifAll">شوف الكل</button></div>' +
      open.slice(0, 3).map(notifRowHTML).join('') + '</div>';
    const all = $('#hubNotifAll');
    if (all) all.onclick = () => openNotifSheet();
    $$('#hubNotifCard [data-notif-row]').forEach((el) => {
      el.onclick = () => notifTap(el.getAttribute('data-notif-row'));
    });
  }
  async function openNotifSheet() {
    await notifRefresh();
    const open = notifOpenItems();
    const done = (_notif.items || []).filter((x) => x.state !== 'open').slice(0, 10);
    const box = document.createElement('div');
    box.className = 'picker';
    box.id = 'notifPick';
    box.innerHTML = '<div class="picker-box" style="max-height:78vh;overflow:auto">' +
      '<h3 style="margin:0 0 8px">الإشعارات</h3>' +
      (open.length ? open.map(notifRowHTML).join('') : '<p class="hint">مفيش حاجة مستنية إجراء دلوقتي.</p>') +
      (done.length ? '<div class="hint" style="margin:12px 0 4px;font-weight:700">اتنفذت</div>' +
        done.map((n) => '<div style="padding:8px 0;border-bottom:1px solid #f1f4f8;opacity:.6">' +
          '<div style="font-size:13px">' + esc(n.title || '') + '</div></div>').join('') : '') +
      '<button class="btn btn-ghost btn-wide" id="notifClose" style="margin-top:10px">إغلاق</button></div>';
    document.body.appendChild(box);
    const close = () => { try { box.remove(); } catch (e) { /* تجاهل */ } };
    box.addEventListener('click', (ev) => { if (ev.target === box) close(); });
    const cb = $('#notifClose');
    if (cb) cb.onclick = close;
    $$('#notifPick [data-notif-row]').forEach((el) => {
      el.onclick = () => { const id = el.getAttribute('data-notif-row'); close(); notifTap(id); };
    });
  }
  async function notifTap(id) {
    const n = (_notif.items || []).find((x) => String(x.id) === String(id));
    if (!n) return;
    try { await api('/api/notif/read', { method: 'POST', body: { ids: [n.id] } }); } catch (e) { /* تجاهل */ }
    notifRefresh();
    let t = null;
    try { t = n.target ? JSON.parse(n.target) : null; } catch (e) { t = null; }
    if (t && t.sec === 'cureq' && t.id) {
      state.mode = 'cureq';
      if (window.CUREQ) {
        window.CUREQ.openTab('mine');
        setTimeout(() => { try { window.CUREQ.openRequestDetail(t.id); } catch (e) { /* تجاهل */ } }, 350);
      }
      return;
    }
    if (t && t.sec === 'new') { openNew(t.kind || 'timesheet'); return; }
    if (window.CUREQ) window.CUREQ.openTab('mine');
  }
  function notifPaintSetting() {
    const el = $('#stNotif');
    const btn = $('#stNotifBtn');
    if (!el || !state.user) return;
    const on = !!state.user.notifOn;
    el.textContent = on ? ('شغالة' + (_notif.open ? ' · ' + toAr(_notif.open) + ' مستنية' : '')) : 'مقفولة';
    if (btn) btn.textContent = on ? 'وقّفها' : 'شغّلها';
  }

  function renderHome() {
    const body = $('#hmBody');
    if (state.mode === 'cureq' && window.CUREQ) return window.CUREQ.render(body);
    if (state.mode === 'hub') return renderHub(body);
    if (state.mode === 'month') return renderMonthView();
    if (state.mode === 'people') return renderPeopleStep();
    return renderList(body);
  }

  function renderHub(body) {
    setTimeout(() => { try { paintNotifHomeCard(); } catch (e) { /* تجاهل */ } try { paintPermGate().catch(() => {}); } catch (e) { /* تجاهل */ } }, 30);
    const role = state.user.role;
    const mine = visibleKinds();
    const all = ['survey', 'timesheet', 'custody', 'distribution', 'handover'];
    body.innerHTML =
      '<div class="hub" style="padding:14px">' +
        '<div class="home" style="text-align:center;max-width:420px;margin:0 auto">' +
          '<div class="logo-card"><img src="../icon-192.png" alt="ابتكار"></div>' +
          '<div class="brand-line">ابتكار</div>' +
          '<div class="brand-sub">by Mohamed Farag</div>' +
          '<div class="brand-sub"><span class="num-ltr">01027754700</span></div>' +
        '</div>' +
        '<div class="alert-card hidden" id="hubTsCard"><b id="hubTsHint"></b></div>' +
        '<div id="hubPermBanner"></div>' +
        '<div id="hubNotifCard"></div>' +
        '<div class="home-actions">' +
          all.map((k) => {
            /* كل الأقسام بتظهر للكل — اللي مالوش صلاحية بيظهر مطفي ومكتوب عليه «ليس لديك صلاحية» */
            const built = true;
            /* خطة التوزيع: كل الناس تشوفها مطفيّة «ليس لديك صلاحية» غير مسؤول النظام */
            const open = built && mine.includes(k);
            if (!open) {
              const why = built ? 'ليس لديك صلاحية' : 'متاح قريبًا';
              const cls = built ? 'soon soon-deny' : 'soon';
              /* v152: القسم الممنوع بيفتح ويقول «ليس لديك صلاحية» — منع بالصلاحية مش إخفاء */
              if (built) return '<button class="btn btn-disabled btn-wide" data-deny="' + k + '">' + esc(KIND_LABEL[k]) + '<span class="' + cls + '">' + why + '</span></button>';
              return '<button class="btn btn-disabled btn-wide" disabled>' + esc(KIND_LABEL[k]) + '<span class="' + cls + '">' + why + '</span></button>';
            }
            return '<button class="btn btn-soft btn-wide" data-sec="' + k + '">' + esc(KIND_LABEL[k]) + '</button>';
          }).join('') +
          (isBossRole() ? '<button class="btn btn-ghost btn-wide" id="hubAdmin">الإدارة</button>' : '') +
          '<button class="btn btn-ghost btn-wide hidden" id="hubInstall">تثبيت التطبيق على الموبايل</button>' +
        '</div>' +
        (role === 'coordinator' && !mine.length
          ? '<p class="hint" style="text-align:center;margin-top:16px">مفيش أقسام مفتوحة لحسابك لسه — كلم مسؤول النظام.</p>'
          : '') +
        '<div class="home-foot" id="homeVer">IBTIKAR for Telecommunication Services · v' + esc(APP_VERSION) + '</div>' +
      '</div>';
    const adm = $('#hubAdmin');
    if (adm) adm.onclick = openAdmin;
    const ins = $('#hubInstall');
    if (ins) {
      ins.onclick = doInstall;
      if (installEvt) ins.classList.remove('hidden');
    }
    $$('#hmBody [data-sec]').forEach((btn) => {
      btn.onclick = () => openSectionPicker(btn.getAttribute('data-sec'));
    });
    $$('#hmBody [data-deny]').forEach((btn) => {
      btn.onclick = () => denySheet(btn.getAttribute('data-deny'));
    });
    loadTsStatus().then((st) => {
      const card = $('#hubTsCard');
      const hint = $('#hubTsHint');
      if (!card || !hint || !st) return;
      if (!st.days.length && st.today) { card.classList.add('hidden'); return; }
      hint.textContent = tsHintText(st);
      card.classList.remove('hidden');
    });
  }

  /* ===== معاينة: خطوة «توزيع الأفراد» لليوم (محلي) ===== */
  function peopleState() {
    if (!state.ppl) state.ppl = { date: todayISO(), teams: 3, rows: [] };
    return state.ppl;
  }
  async function loadPeopleForDate(date) {
    const st = peopleState();
    try {
      const d = await api('/api/records?kind=distribution&phase=people&scope=all');
      const rec = (d.records || []).filter((r) => String(r.date) === String(date))[0];
      st.rows = rec && Array.isArray(rec.payload.people) ? rec.payload.people : [];
      st.teams = rec && rec.payload.teams ? rec.payload.teams : 3;
      st.recId = rec ? rec.id : '';
    } catch (e) { st.rows = []; }
    return st;
  }
  async function peopleNames() {
    const out = [];
    try {
      const c = await api('/api/coordinators');
      (c.coordinators || []).forEach((u) => out.push({ id: u.id, name: u.name }));
    } catch (e) { /* تجاهل */ }
    try {
      const t = await api('/api/techs');
      (t.techs || t.tech || []).forEach((u) => out.push({ id: u.id, name: u.name }));
    } catch (e) { /* تجاهل */ }
    return out;
  }
  const PPL_STATUS = ['مخازن', 'إجازة مرضي', 'على التليفون', 'حضور المكتب', 'أجازه رصيد'];
  async function renderPeopleStep() {
    const body = $('#hmBody');
    const st = peopleState();
    if (!st.names) st.names = await peopleNames();
    const teams = Math.max(1, Math.min(12, Number(st.teams) || 1));
    st.teams = teams;
    const teamNums = Array.from({ length: teams }, (_, i) => i + 1);
    const rows = st.names.map((p) => {
      const cur = st.rows.filter((r) => r.name === p.name)[0] || { name: p.name, teams: [], lead: 0, status: '' };
      const chips = teamNums.map((n) => '<button type="button" class="tab' + ((cur.teams || []).indexOf(n) >= 0 ? ' on' : '') + '" data-ppl="' + esc(p.name) + '" data-team="' + n + '" style="min-width:44px">' + toAr(n) + '</button>').join('');
      const leadSel = '<select data-ppl-lead="' + esc(p.name) + '" style="' + DIST_INP + '"><option value="0">مش قائد</option>' +
        teamNums.map((n) => '<option value="' + n + '"' + (Number(cur.lead) === n ? ' selected' : '') + '>قائد فريق ' + toAr(n) + '</option>').join('') + '</select>';
      const stSel = '<select data-ppl-status="' + esc(p.name) + '" style="' + DIST_INP + '"><option value="">من غير حالة</option>' +
        PPL_STATUS.map((s) => '<option value="' + esc(s) + '"' + (cur.status === s ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select>';
      const conflict = (cur.teams || []).length && cur.status;
      return '<div class="rec-card" style="padding:8px"><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">' +
        '<b style="min-width:120px">' + esc(p.name) + '</b>' + chips +
        (conflict ? ' <span class="chip-synced" style="background:#fee2e2;color:#991b1b">متعارض: فريق + حالة</span>' : '') +
        '</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' + leadSel + stSel + '</div></div>';
    }).join('');
    body.innerHTML = '<div class="hub" style="padding:14px">' +
      '<div class="row" style="gap:8px;align-items:center;margin-bottom:10px">' +
        '<button class="btn btn-sm btn-ghost" id="pplBack">‹ خطة التوزيع</button>' +
        '<b style="flex:1;text-align:center;font-size:16px;color:var(--blue-d)">توزيع الأفراد</b></div>' +
      '<div class="sheet"><h3>توزيع الأفراد</h3>' +
        '<div class="field"><label>تاريخ اليوم</label>' +
          '<div class="row" style="gap:8px;align-items:center">' +
            dateInputHTML('pplDate', st.date, 'flex:1;' + DIST_INP) +
          '</div></div>' +
        '<div class="field"><label>عدد الفرق النهاردة</label><input type="number" min="1" max="12" id="pplTeams" value="' + teams + '" style="' + DIST_INP + '"></div>' +
        '<div class="hint">دوس على أرقام الفرق جنب الاسم عشان تضيفه لأكتر من فريق. القائد واحد لكل فريق. الحالة (مخازن/مرضي/على التليفون...) بديل عن التعيين في فريق مش إضافة عليه.</div>' +
      '</div>' +
      '<div class="list" id="pplRows">' + (rows || '<div class="empty">مفيش حسابات لسه</div>') + '</div>' +
      '<button class="btn btn-primary btn-wide" id="pplSave" style="margin-top:10px">حفظ توزيع اليوم</button>' +
      '</div>';
    $('#pplBack').onclick = () => { state.mode = 'hub'; renderHome(); };
    bindDateFields(document);
    $('#pplDate').onchange = async () => { const dv = dateVal('#pplDate'); if (!dv) return; st.date = dv; await loadPeopleForDate(st.date); renderPeopleStep(); };
    $('#pplTeams').onchange = (e) => { st.teams = Math.max(1, Math.min(12, Number(e.target.value) || 1)); renderPeopleStep(); };
    $$('#pplRows [data-ppl]').forEach((b) => b.addEventListener('click', () => {
      const nm = b.getAttribute('data-ppl'), tn = Number(b.getAttribute('data-team'));
      let row = st.rows.filter((r) => r.name === nm)[0];
      if (!row) { row = { name: nm, teams: [], lead: 0, status: '' }; st.rows.push(row); }
      row.teams = row.teams || [];
      const i = row.teams.indexOf(tn);
      if (i >= 0) row.teams.splice(i, 1); else row.teams.push(tn);
      renderPeopleStep();
    }));
    $$('#pplRows [data-ppl-lead]').forEach((s) => s.onchange = () => {
      const nm = s.getAttribute('data-ppl-lead');
      let row = st.rows.filter((r) => r.name === nm)[0];
      if (!row) { row = { name: nm, teams: [], lead: 0, status: '' }; st.rows.push(row); }
      row.lead = Number(s.value) || 0;
      renderPeopleStep();
    });
    $$('#pplRows [data-ppl-status]').forEach((s) => s.onchange = () => {
      const nm = s.getAttribute('data-ppl-status');
      let row = st.rows.filter((r) => r.name === nm)[0];
      if (!row) { row = { name: nm, teams: [], lead: 0, status: '' }; st.rows.push(row); }
      row.status = s.value;
      renderPeopleStep();
    });
    $('#pplSave').onclick = async () => {
      const payload = { phase: 'people', teams: teams, people: st.rows.filter((r) => (r.teams && r.teams.length) || r.status) };
      try {
        const res = await api('/api/records', { method: 'POST', body: { id: st.recId || '', kind: 'distribution', date: st.date, ref: st.date, title: 'توزيع أفراد ' + st.date, payload: payload } });
        st.recId = (res && res.id) ? res.id : (st.recId || '');
        toast('اتحفظ توزيع اليوم');
      } catch (e) { toast(e.message || 'مش قادر أحفظ'); }
    };
  }

  function renderList(body) {
    body.innerHTML = brandBlock() +
      '<div class="tabs" id="hmTabs"><button class="tab" id="hmBackHub">‹ الأقسام</button></div>' +
      (state.kind === 'timesheet'
        ? '<div class="search" style="display:flex;gap:8px">' +
            '<input id="hmSearch" placeholder="دوّر بالاسم أو رقم الموقع…" style="flex:1" value="' + esc(state.q) + '">' +
            (canDownloadKindUI(state.kind) ? '<button class="btn btn-sm btn-soft" id="hmExport" style="flex:none">تحميل</button>' : '') +
          '</div>'
        : '<div class="search" style="display:flex;gap:6px;align-items:stretch">' +
            '<select id="hmSearchBy" aria-label="البحث بإيه" style="flex:none;width:auto;' + inpStyle + '">' +
              [['site', 'رقم الموقع'], ['tech', 'الفني'], ['coord', 'الكوردينيتور'], ['date', 'التاريخ']]
                .map((o) => '<option value="' + o[0] + '"' + ((state.searchBy || 'site') === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') +
            '</select>' +
            '<input id="hmSearch" list="hmSearchList" autocomplete="off" placeholder="' + esc(searchPlaceholder()) + '" style="flex:1" value="' + esc(state.q) + '">' +
            '<datalist id="hmSearchList"></datalist>' +
            (canDownloadKindUI(state.kind) ? '<button class="btn btn-sm btn-soft" id="hmExport" style="flex:none">تحميل</button>' : '') +
          '</div>') +
      ((state.user && (state.user.role === 'admin' || state.user.role === 'manager'))
        ? '<div class="row" style="gap:8px;margin-bottom:8px">' +
            '<button class="btn btn-sm ' + (((state.scope || 'mine') === 'mine') ? 'btn-primary' : 'btn-soft') + '" id="hmScopeMine" style="flex:1">سجلي</button>' +
            '<button class="btn btn-sm ' + ((state.scope === 'all') ? 'btn-primary' : 'btn-soft') + '" id="hmScopeAll" style="flex:1">كل الحسابات</button>' +
          '</div>'
        : '') +
      '<div class="alert-card hidden" id="tsListCard"><b id="tsListHint"></b></div>' +
      (state.kind === 'custody'
        ? '<div id="cuBar" style="margin-bottom:10px">' +
            '<div class="row" style="gap:8px;margin-bottom:8px">' +
              '<button class="btn btn-sm btn-primary" id="cuReqOpen" style="flex:1">طلب عهدة</button>' +
              '<button class="btn btn-sm btn-soft" id="cuReqMine" style="flex:1">طلباتي</button>' +
              '<button class="btn btn-sm btn-soft" id="cuReqTodo" style="flex:1">المطلوب مني</button>' +
            '</div>' +
            ((isTech() || isDriver()) ? '' : '<div class="row" style="gap:8px;margin-bottom:8px">' +
              '<button class="btn btn-sm btn-soft" id="cuRemind" style="flex:1">تذكير بتسوية العهدة</button>' +
            '</div>') +
            '<div class="row" style="gap:8px;margin-bottom:8px">' +
              '<button class="btn btn-sm btn-soft" data-quick="month" style="flex:1">الشهر الحالي</button>' +
              '<button class="btn btn-sm btn-soft" data-quick="year" style="flex:1">السنة الحالية</button>' +
              '<button class="btn btn-sm btn-ghost" data-quick="all" style="flex:1">الكل</button>' +
            '</div>' +
            '<div class="row" style="gap:8px;align-items:center;margin-bottom:8px">' +
              dateInputHTML('cuFrom', state.cuFrom || '', 'flex:1;' + inpStyle) +
              dateInputHTML('cuTo', state.cuTo || '', 'flex:1;' + inpStyle) +
              '<button class="btn btn-sm btn-primary" id="cuApply" style="flex:none">اعرض</button>' +
            '</div>' +
            '<div class="alert-card" style="margin:0"><b id="cuTotal">الإجمالي: 0.00</b></div>' +
          '</div>'
        : '') +
      (state.kind === 'timesheet'
        ? '<div style="margin-bottom:10px">' +
            '<div class="field" style="margin:0 0 8px"><label>تصدير شهر معيّن</label>' +
            '<input id="tsMonth" type="month" value="' + esc(state.tsExportMonth || todayISO().slice(0, 7)) + '" style="width:100%;' + inpStyle + '"></div>' +
            '<button class="btn btn-soft btn-wide" id="tsMonthBtn">تصدير الشهر كصورة</button>' +
          '</div>'
        : '') +
      '<div class="list" id="hmList"></div>';
    try { bindDateFields(document); } catch (e) { /* تجاهل */ }
    $('#hmBackHub').onclick = () => { state.mode = 'hub'; state.q = ''; setRoute('home'); renderHome(); };
    paintTabs();
    const hmExp = $('#hmExport');
    if (hmExp) hmExp.addEventListener('click', exportCurrent);
    const sMine = $('#hmScopeMine');
    if (sMine) sMine.onclick = () => { state.scope = 'mine'; renderList($('#hmBody')); loadRecords(); };
    const sAll = $('#hmScopeAll');
    if (sAll) sAll.onclick = () => { state.scope = 'all'; renderList($('#hmBody')); loadRecords(); };
    const cuReqOpen = $('#cuReqOpen');
    if (cuReqOpen) cuReqOpen.onclick = () => { state.mode = 'cureq'; renderHome(); if (window.CUREQ) window.CUREQ.openTab('mine', { newForm: true }); };
    const cuReqMine = $('#cuReqMine');
    if (cuReqMine) cuReqMine.onclick = () => { state.mode = 'cureq'; renderHome(); if (window.CUREQ) window.CUREQ.openTab('mine'); };
    const cuReqTodo = $('#cuReqTodo');
    if (cuReqTodo) cuReqTodo.onclick = () => { state.mode = 'cureq'; renderHome(); if (window.CUREQ) window.CUREQ.openTab('todo'); };
    const cuRemind = $('#cuRemind');
    if (cuRemind) cuRemind.onclick = () => { if (window.CUREQ) window.CUREQ.reminderSheet(); };
    const cuApply = $('#cuApply');
    if (cuApply) {
      cuApply.onclick = () => {
        state.cuFrom = dateVal('#cuFrom');
        state.cuTo = dateVal('#cuTo');
        loadRecords();
      };
    }
    $$('#cuBar [data-quick]').forEach((b) => {
      b.onclick = () => {
        const what = b.getAttribute('data-quick');
        const today = todayISO();
        if (what === 'month') { state.cuFrom = today.slice(0, 7) + '-01'; state.cuTo = today; }
        else if (what === 'year') { state.cuFrom = today.slice(0, 4) + '-01-01'; state.cuTo = today; }
        else { state.cuFrom = ''; state.cuTo = ''; }
        setDateVal('#cuFrom', state.cuFrom);
        setDateVal('#cuTo', state.cuTo);
        loadRecords();
      };
    });
    const mb = $('#tsMonthBtn');
    if (mb) {
      mb.onclick = () => {
        const inp = $('#tsMonth');
        state.tsExportMonth = (inp && inp.value) || todayISO().slice(0, 7);
        exportMonth();
      };
    }
    const sb = $('#hmSearchBy');
    if (sb) {
      sb.onchange = () => {
        state.searchBy = sb.value;
        state.q = '';
        const inp = $('#hmSearch');
        if (inp) { inp.value = ''; inp.placeholder = searchPlaceholder(); }
        fillSearchSuggestions();
        paintRecords();
      };
    }
    let tt = null;
    $('#hmSearch').addEventListener('input', (e) => {
      clearTimeout(tt);
      const v = e.target.value.trim();
      tt = setTimeout(() => {
        state.q = v;
        if ($('#hmSearchBy')) paintRecords(); else loadRecords();
      }, 180);
    });
    const si = $('#hmSearch');
    if (si && $('#hmSearchBy')) si.addEventListener('focus', () => fillSearchSuggestions());
    fillSearchSuggestions();
  }

  async function exportCurrent() {
    try {
      if (!canDownloadKindUI(state.kind)) { toast('مالكش صلاحية تحميل القسم ده'); return; }
      const d = await api('/api/export?kind=' + encodeURIComponent(state.kind));
      const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'servefy-' + state.kind + '-' + todayISO() + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
      toast('اتحمّل ' + (d.count || 0) + ' سجل');
    } catch (e) {
      toast(e.message);
    }
  }

  async function loadRecords() {
    if (state.mode === 'list') setRoute('list/' + state.kind);
    const list = $('#hmList');
    list.innerHTML = '<div class="empty">بيحمّل…</div>';
    try {
      const q = state.q ? '&q=' + encodeURIComponent(state.q) : '';
      const boss = state.user && (state.user.role === 'admin' || state.user.role === 'manager');
      /* خطة التوزيع: المصرح له بإدارتها بيشوف كل الخطط، مش سجلاته بس */
      /* v148: «سجلي» هو الافتراضي لكل الأقسام — الأدمن/المدير بيبدّل لـ«كل الحسابات» من فوق الليستة.
         «سجلي» للأدمن بتتجاب من «الكل» + فلترة محلية، لأن سجلات قديمة كتير من غير owner_id
         فسيرفر «mine» بيرجّع صفر. */
      const wantMine = state.kind !== 'distribution' && (state.scope || 'mine') === 'mine';
      const sc = (state.kind === 'distribution') ? 'all' : (wantMine && boss ? 'all' : (state.scope || 'mine'));
      const d = await api('/api/records?kind=' + encodeURIComponent(state.kind) + '&scope=' + sc + q);
      if (Array.isArray(d.grants)) state.grants = d.grants;
      if (d.perms) setPermsFrom(d);
      if (d.byKind) state.byKind = d.byKind;
      const whoNow = currentWho();
      state.records = (wantMine && boss) ? (d.records || []).filter((r) => recBelongsTo(r, whoNow)) : (d.records || []);
      const allowed = visibleKinds();
      /* v152: السائق لو وصل لقسم ممنوع (رابط مباشر) بيشوف رسالة واضحة مش شاشة فاضية */
      if (isDriver() && !allowed.includes(state.kind)) {
        list.innerHTML = '<div class="empty">ليس لديك صلاحية على ' + esc(KIND_LABEL[state.kind] || 'القسم ده') + '.<br>لو محتاجها كلم مسؤول النظام.</div>';
        paintTabs();
        return;
      }
      if (allowed.length && !allowed.includes(state.kind) && !state._retab) {
        state._retab = true;
        state.kind = allowed[0];
        state._retab = false;
        return loadRecords();
      }
      if (!allowed.length) {
        list.innerHTML = '<div class="empty">مفيش أقسام مفتوحة لحسابك لسه.<br>كلم مسؤول النظام يحدد لك الأقسام اللي تشوفها.</div>';
        paintTabs();
        return;
      }
      state.counts[state.kind] = state.records.length;
      paintTabs();
      const tsCard = $('#tsListCard');
      if (tsCard) {
        if (state.kind === 'timesheet') {
          const set = new Set(state.records.map((r) => r.date).filter(Boolean));
          const m = todayISO().slice(0, 7);
          const st = { month: m, days: tsMissingDays(m, set), today: set.has(todayISO()) };
          $('#tsListHint').textContent = tsHintText(st);
          tsCard.classList.remove('hidden');
        } else {
          tsCard.classList.add('hidden');
        }
      }
      if (!state.records.length) {
        const hint = isBossRole()
          ? 'تقدر تستورد نسخة البيانات من صفحة الإدارة، أو تضيف سجل جديد من زرار ＋.'
          : (state.user.role === 'tech' ? 'اضغط ＋ فوق واعمل أول سجل باسمك.' : 'لو المفروض تشوف حاجة، كلم مسؤول النظام.');
        list.innerHTML = '<div class="empty">مفيش سجلات هنا لسه.<br>' + hint + '</div>';
        return;
      }
      paintRecords();
    } catch (e) {
      list.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }


  /* ---------- بحث وفلترة السجلات ---------- */
  function searchPlaceholder() {
    const by = state.searchBy || 'site';
    if (by === 'tech') return 'اسم الفني…';
    if (by === 'coord') return 'اسم الكوردينيتور…';
    if (by === 'date') return 'التاريخ…';
    return 'رقم الموقع…';
  }
  function searchFieldValue(r, by) {
    const p = payloadOf(r) || {};
    const f = p.f || {};
    if (by === 'tech') return String(r.p_tech || p.tech_name || r.by_name || '');
    if (by === 'coord') return String(r.p_coord || p.coord || '');
    if (by === 'date') return fmtDate(r.date) + ' ' + String(r.date || '');
    return String(r.p_site || f.site || r.ref || '');
  }
  function filteredRecords() {
    const rows = state.records || [];
    const q = String(state.q || '').trim().toLowerCase();
    if (!q) return rows;
    const by = state.searchBy || 'site';
    return rows.filter((r) => searchFieldValue(r, by).toLowerCase().indexOf(q) >= 0);
  }
  function fillSearchSuggestions() {
    const dl = $('#hmSearchList');
    if (!dl) return;
    const by = state.searchBy || 'site';
    const seen = {};
    (state.records || []).forEach((r) => {
      const v = searchFieldValue(r, by).trim();
      if (v && !seen[v]) seen[v] = 1;
    });
    dl.innerHTML = Object.keys(seen).slice(0, 80).map((v) => '<option value="' + esc(v) + '"></option>').join('');
  }
  function paintRecords() {
    const list = $('#hmList');
    if (!list) return;
    const rows = state.kind === 'timesheet' ? (state.records || []) : filteredRecords();
    /* v176: التايم شيت بيعرض كروت الشهور وكارت التقدير حتى لو الحساب مفيهوش ولا سجل */
    if (!rows.length && state.kind !== 'timesheet') {
      list.innerHTML = '<div class="empty">' + (String(state.q || '').trim() ? 'مفيش نتايج للبحث ده.' : 'مفيش سجلات هنا لسه.') + '</div>';
      return;
    }
    const sorted = rows.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (Number(b.updated_at || 0) - Number(a.updated_at || 0)));
    if (state.kind === 'timesheet') {
      list.innerHTML = monthCardsHTML(sorted);
      bindMonthCards();
      return;
    }
    if (state.kind === 'custody') {
      const from = state.cuFrom || '';
      const to = state.cuTo || '';
      const vis = sorted.filter((r) => {
        const d = String(r.date || '');
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      });
      let total = 0;
      vis.forEach((r) => { total += Number(payloadOf(r).total || 0) || 0; });
      const totEl = $('#cuTotal');
      if (totEl) totEl.textContent = 'الإجمالي: ' + money(total);
      list.innerHTML = vis.length ? vis.map(recordCardHTML).join('') : '<div class="empty">مفيش عهد في الفترة دي.</div>';
      bindRecordActions();
      return;
    }
    list.innerHTML = sorted.map(recordCardHTML).join('');
    bindRecordActions();
  }

  /* v144: مين صاحب العهدة في الصف + مين يقدر ينزّل الورقة */
  function cuWhoName(r) {
    if (!r || r.kind !== 'custody') return '';
    let p = {};
    try { p = payloadOf(r) || {}; } catch (e) { p = {}; }
    return String(r.p_tech || p.tech_name || p.requester_name || r.by_name || '').trim();
  }
  function cuWhoChip(r) {
    const n = cuWhoName(r);
    if (!n) return '';
    return ' · <span style="font-weight:800;color:#123c78">' + esc(n) + '</span>';
  }
  function canDownloadRecord(r) {
    if (!r || r.kind !== 'custody') return false;
    const role = state.user && state.user.role;
    if (!(role === 'admin' || role === 'manager' || role === 'coordinator')) return false;
    return canTakeCopy(r);
  }
  async function downloadCustodyRecord(id) {
    try {
      toast('بيجهّز الملف…');
      const d = await api('/api/records/' + encodeURIComponent(id));
      const r = d.record;
      const cu = payloadOf(r) || {};
      const owner = { name: String(cu.tech_name || r.by_name || ''), empno: String(cu.tech_empno || r.by_empno || '') };
      let cv = null;
      RootExport.setProfileName(owner.name, owner.empno);
      try { cv = await RootExport.cuFormCanvas(cu); } finally { RootExport.setProfileName('', ''); }
      if (!cv) { toast('مش قادر أجهّز ورقة العهدة'); return; }
      const blob = await canvasToBlob(cv);
      if (!blob) { toast('مش قادر أجهّز ورقة العهدة'); return; }
      const base = 'عهدة-' + String(r.date || todayISO()) + '-' + String(cu.site || cu.ibt || '').replace(/[^\w\u0600-\u06FF-]/g, '');
      downloadBlob(blob, base + '.png');
      /* أي صور مرفوعة مع العهدة تتنزّل لوحدها */
      const shots = Array.isArray(cu.photos) ? cu.photos : [];
      let n = 0;
      for (let i = 0; i < shots.length; i++) {
        const src = typeof shots[i] === 'string' ? shots[i] : (shots[i] && (shots[i].data || shots[i].url)) || '';
        if (!src) continue;
        n += 1;
        setTimeout(() => {
          try {
            const a = document.createElement('a');
            a.href = src;
            a.download = base + '-صورة-' + (i + 1) + '.jpg';
            document.body.appendChild(a);
            a.click();
            a.remove();
          } catch (e) { /* تجاهل */ }
        }, 350 * n);
      }
      toast(n ? ('نزّلنا الورقة و' + n + ' صورة') : 'نزّلنا ورقة العهدة');
    } catch (e) { toast((e && e.message) || 'مش قادر أنزّل الورقة'); }
  }

  function recordCardHTML(r) {
    const mine = !!r.can_edit;
    let noGeo = false;
    try {
      const pp = payloadOf(r) || {};
      /* v138: القايمة بترجع payload فاضي — السيرفر لازم يبعت p_geo_ok في لستة السجلات */
      const flag = (r.p_geo_ok !== undefined && r.p_geo_ok !== null) ? r.p_geo_ok : pp.geo_ok;
      noGeo = (r.kind === 'survey' || r.kind === 'handover') && (flag === false || flag === 0 || flag === '0');
    } catch (e) { noGeo = false; }
    const geoChip = noGeo ? '<span style="display:inline-block;margin-top:4px;margin-inline-start:6px;font-size:11.5px;font-weight:800;color:#fff;background:#b91c1c;border-radius:8px;padding:1px 7px">بدون موقع — مسودة</span>' : '';
    return '<div class="rec-card">' +
      '<button class="item" data-open="' + esc(r.id) + '">' +
        '<span class="ico">' + esc(KIND_ICON[r.kind] || '•') + '</span>' +
        '<span class="txt"><b>' + esc(r.title || r.id) +
          (r.pending ? ' <span class="chip-synced" style="color:#92400e;background:#fef3c7">مستني المزامنة</span>' : (r.synced ? ' <span class="chip-synced">اتزامن</span>' : '')) + '</b>' +
        '<span>' + esc(fmtDate(r.date)) + (r.ref ? ' · ' + esc(r.ref) : '') + cuWhoChip(r) + geoChip + '</span></span>' +
        '<span class="go">‹</span></button>' +
      '<div class="ops-acts">' +
        (mine ? '<button class="ops-btn" data-act="edit" data-id="' + esc(r.id) + '"><span class="ic">✎</span>تعديل</button>' : '') +
        (mine ? '<button class="ops-btn del" data-act="del" data-id="' + esc(r.id) + '"><span class="ic">🗑</span>مسح</button>' : '') +
        '<button class="ops-btn wa" data-act="share" data-id="' + esc(r.id) + '"><span class="ic">↗</span>شير</button>' +
        (canDownloadRecord(r) ? '<button class="ops-btn" data-act="download" data-id="' + esc(r.id) + '"><span class="ic">⤓</span>تحميل</button>' : '') +
      '</div></div>';
  }
  function bindRecordActions(root) {
    const box = root || document;
    $$('#hmList [data-open], #moDays [data-open]').forEach((b) => b.addEventListener('click', () => openRecord(b.getAttribute('data-open'))));
    $$('#hmList .ops-btn, #moDays .ops-btn').forEach((b) => {
      b.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const act = b.getAttribute('data-act');
        const id = b.getAttribute('data-id');
        if (act === 'edit') editRecord(id);
        else if (act === 'del') deleteRecordUI(id);
        else if (act === 'share') shareRecord(id);
        else if (act === 'download') downloadCustodyRecord(id);
      });
    });
  }
  function monthGroups(records) {
    const map = {};
    (records || []).forEach((r) => {
      const m = String(r.date || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(m)) return;
      map[m] = map[m] || [];
      map[m].push(r);
    });
    return Object.keys(map).sort().reverse().map((m) => ({ month: m, records: map[m] }));
  }
  function monthCardsHTML(records) {
    const groups = monthGroups(records);
    const cur = String(todayISO()).slice(0, 7);
    const nxt = nextMonthOf(cur);
    /* الشهر الحالي لازم يبان في القائمة حتى لو مفيش فيه ولا يوم مسجّل */
    if (!groups.some((g) => g.month === cur)) groups.push({ month: cur, records: [] });
    groups.sort((x, y) => String(y.month).localeCompare(String(x.month)));
    /* الشهر اللي لسه مجاش — كارت بره القائمة، فوقها */
    /* تقدير دفعة الشهر الجاي — نفس معادلة يوم ٢٠ (حافز الشهر الحالي + بدلات اللي قبله + إضافي الشهر الحالي) */
    const baseSal = Number(salaryAt(cur + '-28') || (state.user && state.user.salary) || 0);
    const rates = (window.__tsRates ? window.__tsRates() : { bonus: 70, travel: 150 });
    const curT = monthTotals(cur, records);
    const prevT = monthTotals(prevMonthOf(cur), records);
    /* v169: قيمة اليوم الإضافي = الأساسي ÷ ٢٦ (مش ÷ ٣٠) */
    const extraDayPay = baseSal ? Math.round((baseSal / 26) * 100) / 100 : 0;
    const daysInCur = new Date(parseInt(cur.slice(0, 4), 10), parseInt(cur.slice(5, 7), 10), 0).getDate();
    const estLabel = 'تقدير دفعة ٢٠ ' + esc(tsMonthName(nxt));
    const shortName = (m) => String(tsMonthName(m) || '').split(' ')[0];
    /* v176: الكارت بيطلع رقم دايماً من أول يوم في الشهر — مفيش حالة انتظار خالص */
    const est = Math.round(curT.bonusMoney + prevT.travelMoney + curT.extraDays * extraDayPay);
    const estHTML = '<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;width:100%">' +
      '<div style="width:100%;text-align:right;font-size:13px;color:#334155;font-weight:600">' + estLabel + '</div>' +
      '<div style="width:100%;text-align:right;font-size:24px;font-weight:800;color:#1d4ed8;line-height:1.3">' + money(est) + ' <span style="font-size:14px;font-weight:600">جنيه</span></div>' +
      '<div class="hint" style="width:100%;text-align:right">محسوب على ' + toAr(curT.days) + ' يوم من ' + toAr(daysInCur) + ' · بيتحدّث كل ما تسجّل يوم</div>' +
      (curT.days ? '' : '<div class="hint" style="width:100%;text-align:right;color:#8a5a00">الرقم ده على بدلات ' + shortName(prevMonthOf(cur)) + ' بس — حافز وإضافي ' + shortName(cur) + ' لسه صفر</div>') +
      '<div class="hint" style="width:100%;text-align:right">' +
        '<span style="display:inline-block;white-space:nowrap">حافز ' + shortName(cur) + ' ' + toAr(curT.bonusCount) + (Math.round(curT.bonusCount * rates.bonus) === Math.round(curT.bonusMoney) ? ' × ' + money(rates.bonus) : '') + ' = ' + money(curT.bonusMoney) + '</span>' +
        '<span style="display:inline-block;white-space:nowrap">· بدلات ' + shortName(prevMonthOf(cur)) + ' ' + toAr(prevT.travelDays) + (Math.round(prevT.travelDays * rates.travel) === Math.round(prevT.travelMoney) ? ' × ' + money(rates.travel) : '') + ' = ' + money(prevT.travelMoney) + '</span>' +
        '<span style="display:inline-block;white-space:nowrap">· إضافي ' + toAr(curT.extraDays) + (curT.extraDays ? (' × ' + money(extraDayPay)) : '') + '</span>' +
      '</div></div>';
    const upCard = '<div class="rec-card rec-upcoming" style="grid-column:1/-1;margin-bottom:6px">' +
      '<div style="font-size:12px;color:#64748b;margin:0 4px 4px;font-weight:600">الشهر الجاي</div>' +
      '<div class="item" style="cursor:default;border:1.5px dashed #94a3b8;background:#f8fafc;align-items:flex-start">' +
        '<span class="ico" style="background:#e2e8f0;color:#475569">◷</span>' +
        '<span class="txt"><b>تايم شيت ' + esc(tsMonthName(nxt)) +
          ' <span class="chip-synced" style="background:#eef2ff;color:#3730a3">لسه مجاش</span></b>' +
          '<span>هيبدأ يوم ١ ' + esc(tsMonthName(nxt)) + ' — هيظهر في قائمة الشهور أول ما يبدأ</span>' +
          estHTML + '</span>' +
        '<span class="go" style="opacity:.25">‹</span></div></div>';
    const cards = groups.map((g) => {
      /* اليوم بيتحسب مرة واحدة حتى لو فيه أكتر من سجل بنفس التاريخ */
      const uniq = dedupeDays(g.records);
      const days = uniq.length;
      const workDays = uniq.filter((r) => ((payloadOf(r).kind) || 'work') === 'work').length;
      const isCur = g.month === cur;
      const chip = isCur ? ' <span class="chip-synced" style="background:#dcfce7;color:#166534">الشهر الحالي</span>' : '';
      const line = days ? (toAr(days) + ' يوم مسجل · ' + toAr(workDays) + ' يوم عمل')
        : (isCur ? 'مفيش أيام مسجّلة لسه — ابدأ سجّل أول يوم' : 'مفيش أيام مسجّلة');
      return '<div class="rec-card">' +
        '<button class="item" data-month="' + esc(g.month) + '">' +
          '<span class="ico">ت</span>' +
          '<span class="txt"><b>تايم شيت ' + esc(tsMonthName(g.month)) + chip + '</b>' +
          '<span>' + line + '</span></span>' +
          '<span class="go">‹</span></button></div>';
    }).join('');
    return upCard + cards;
  }
  function bindMonthCards() {
    $$('#hmList [data-month]').forEach((b) => b.addEventListener('click', () => openMonthView(b.getAttribute('data-month'))));
  }

  /* ---------- تعديل / مسح / مشاركة ---------- */
  async function editRecord(id) {
    try {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const r = d.record;
      state.editId = r.id;
      state.editRec = r;
      state.newKind = r.kind;
      state.newPhotos = [];
      setRoute('new/' + r.kind);
      show('scr-new');
      renderNew();
    } catch (e) { toast(e.message || 'مش قادر أفتح السجل'); }
  }

  async function deleteDayRecord(id, rec) {
    const p = (rec && rec.payload) || {};
    const label = fmtDate(p.date || (rec && rec.date) || '');
    if (!confirm('هيتشال سجل يوم ' + label + ' نهائي من التايم شيت. متأكد؟')) return;
    try {
      await api('/api/records/' + encodeURIComponent(id), { method: 'DELETE' });
      toast('سجل اليوم اتمسح');
      await refreshMeta();
      const m = String(p.date || (rec && rec.date) || '').slice(0, 7);
      await goHome();
      if (/^\d{4}-\d{2}$/.test(m)) { try { await openMonthView(m); return; } catch (e) { /* تجاهل */ } }
    } catch (e) { toast(e.message || 'مش قادر أمسح السجل'); }
  }

  async function deleteRecordUI(id) {
    const rec = (state.records || []).find((x) => x.id === id);
    const name = rec ? (rec.title || id) : id;
    if (!confirm('هيتشال «' + name + '» نهائي. متأكد؟')) return;
    try {
      await api('/api/records/' + encodeURIComponent(id), { method: 'DELETE' });
      toast('اتمسح');
      state.editId = null;
    state.distMove = null;
      state.editRec = null;
      await refreshMeta();
      await loadRecords();
    } catch (e) { toast(e.message || 'مش قادر أمسح السجل'); }
  }


  /* ---------- فورمات الشركة الرسمية (منقولة حرفيًا من النسخة القديمة) ---------- */
  const RootExport = (() => {
    let RECORDS = [];
    /* الجمعة إجازة أسبوعية افتراضية (محمد اختار «أسبوعية») — وتتعدل لو سجلها بنفسه */
    const FRIDAY_KIND = 'off_week';
    try { window.__fridayKind = FRIDAY_KIND; } catch (e0) { /* تجاهل */ }
    function setRecords(list) { RECORDS = list || []; }
    let PROFILE_NAME = '';
    const PROFILE = { get: () => ({ name: PROFILE_NAME || (state.user && state.user.name) || '', empno: PROFILE_EMPNO || (state.user && state.user.empno) || '' }) };
    let PROFILE_EMPNO = '';
    function setProfileName(n, empno) { PROFILE_NAME = String(n || ''); PROFILE_EMPNO = String(empno || ''); }
    /* صاحب الورقة: اللي فاتح التطبيق، أو صاحب السجل وقت المشاركة */
    function sheetWho() {
      if (PROFILE_NAME || PROFILE_EMPNO) return { id: '', empno: PROFILE_EMPNO };
      return currentWho();
    }
    function tsAll() {
      const out = {};
      const stamp = {};
      const who = sheetWho();
      (RECORDS || []).forEach((r) => {
        if (!r || r.kind !== 'timesheet') return;
        /* v148: الورقة بتاخد سجلات صاحبها بس — مفيش أيام حساب تاني */
        if (!recBelongsTo(r, who)) return;
        const m = String(r.date || '').slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(m)) return;
        const d = parseInt(String(r.date).slice(8, 10), 10);
        if (!d) return;
        out[m] = out[m] || {};
        const day = String(d);
        const key = m + '-' + day;
        const prev = out[m][day];
        const p = payloadOf(r);
        const u = Number(r.updated_at || 0);
        if (!prev) { out[m][day] = p; stamp[key] = u; return; }
        const prevOff = String(prev.kind || 'work') === 'off_week';
        const curOff = String(p.kind || 'work') === 'off_week';
        /* سجل اليوم الصريح مايتغطاش بـ«إجازة أسبوعية» افتراضية */
        if (prevOff && !curOff) { out[m][day] = p; stamp[key] = u; return; }
        /* نفس النوع: الأحدث تحديثًا هو اللي يظهر — نفس قاعدة ليستة الأيام */
        if (prevOff === curOff && u > (stamp[key] || 0)) { out[m][day] = p; stamp[key] = u; }
      });
      return out;
    }
function tsArNum(v){ return String(v).replace(/[0-9]/g, d => "٠١٢٣٤٥٦٧٨٩"[+d]); }

function tsPad(n){ return String(n).padStart(2, "0"); }

function tsLastDay(m){
  const p = String(m).split("-");
  return new Date(parseInt(p[0], 10), parseInt(p[1], 10), 0).getDate();
}

function tsWeekday(iso){
  const p = String(iso).split("-");
  const d = new Date(parseInt(p[0],10), parseInt(p[1],10)-1, parseInt(p[2],10));
  return TS_DAYS_AR[d.getDay()] || "";
}

function tsMoney(n){
  const v = Math.round(Number(n) * 100) / 100;
  const s = (Math.abs(v - Math.round(v)) < 0.005) ? String(Math.round(v)) : String(v).replace(/0+$/, "").replace(/\.$/, "");
  return tsArNum(s);
}

function tsCountLabel(v){
  const k = String(Math.round(Number(v) * 100) / 100);
  return TS_BONUS[k] || tsArNum(k);
}

function tsKindOf(d){ return (d && TS_KINDS[d.kind]) ? d.kind : "work"; }

function tsKindLabel(d){ return TS_KINDS[tsKindOf(d)]; }

function tsSiteSplit(v){
  const s = String(v || "").trim();
  if(!s) return { code: "", name: "" };
  const isCode = t => /^[A-Za-z]{1,4}[- ]?\d{2,6}$/.test(t) || /^\d{3,6}$/.test(t);
  const isSep = t => /^[\/\-,\u060C]+$/.test(t);
  if(isCode(s)) return { code: s, name: "" };
  const tokens = s.split(/\s+/).filter(Boolean);
  const codes = tokens.filter(isCode);
  const rest = tokens.filter(t => !isCode(t) && !isSep(t));
  if(codes.length && !rest.length) return { code: tokens.filter(t => isCode(t) || isSep(t)).join(" "), name: "" };
  if(codes.length && rest.length) return { code: codes.join(" / "), name: rest.join(" ") };
  return { code: "", name: s };
}

/* v157: الدوال دي معرّفة في أول الملف (نطاق عام) عشان كل الشاشات تشوفها */

function tsBonusCount(r){
  if(!r) return 0;
  if(r.bonus === "yes") return Number(r.bonusNum || 0) || 0;
  const v = Number(r.bonus || 0);
  return isFinite(v) ? v : 0;
}

function tsTravelCount(r){
  if(!r) return 0;
  return r.travel === "yes" ? (Number(r.travelNum || 0) || 0) : 0;
}

function tsExtraCount(r){
  if(!r) return 0;
  if(r.extraNum !== undefined && r.extraNum !== null && r.extraNum !== "") return Number(r.extraNum) || 0;
  if(typeof r.extra === "number") return r.extra;
  const t = String(r.extra === undefined || r.extra === null ? "" : r.extra);
  if(/^[0-9]+([.][0-9]+)?$/.test(t)) return Number(t) || 0;
  if(t === "yes" || t === "true") return 1;
  return 0;
}

function tsExtraWhyOf(r){ return (r && r.extraWhy) ? String(r.extraWhy) : ""; }

function tsExtraCell(r){
  const n = tsExtraCount(r);
  if(!n) return (r && r.extraText) ? String(r.extraText) : "";
  const w = tsExtraWhyOf(r);
  return tsCountLabel(n) + (w ? " · " + w : "");
}

function tsExtraNumValue(r){
  const n = tsExtraCount(r);
  if(!n) return "1";
  const k = String(n);
  return TS_BONUS[k] ? k : "1";
}

function tsFormCanvas(month, opt){
  const empty = !!(opt && opt.empty);
  const S = 5, W = Math.round(210*S), H = Math.round(297*S);
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const PT = 1.333 * (S/3.7795);
  const FONT = "'Noto Sans Arabic','Segoe UI',Tahoma,Arial,sans-serif";
  const x = v => v*S;
  const INK = "#000", BRD = "#666", HEADBG = "#e6e6e6";
  g.fillStyle = "#fff"; g.fillRect(0,0,W,H);
  g.textBaseline = "middle"; g.direction = "rtl";
  const ln = (x1,y1,x2,y2,w) => { g.strokeStyle=BRD; g.lineWidth=(w||0.2)*PT; g.beginPath(); g.moveTo(x(x1),x(y1)); g.lineTo(x(x2),x(y2)); g.stroke(); };
  const box = (lx,ty,w,h) => { g.strokeStyle=BRD; g.lineWidth=0.2*PT; g.strokeRect(x(lx),x(ty),x(w),x(h)); };
  const setF = (pt,bold) => { g.font = (bold?"700 ":"") + (pt*PT) + "px " + FONT; };
  const txt = (t,lx,cy,pt,align,maxW,bold) => {
    if(t===undefined||t===null||t==="") return;
    setF(pt,bold); g.fillStyle=INK; g.textAlign=align||"center";
    g.fillText(String(t), x(lx), x(cy), maxW?x(maxW):undefined);
  };
  const fit = (t,targetW,bold) => {
    let lo = 4, hi = 40;
    for(let i=0;i<26;i++){ const mid=(lo+hi)/2; setF(mid,bold); if(g.measureText(t).width/S > targetW) hi=mid; else lo=mid; }
    return lo;
  };
  const p = PROFILE.get();
  const yy = String(month).split("-")[0], mmn = String(month).split("-")[1];
  const monAr = TS_MONTHS_AR[parseInt(mmn,10)-1] || mmn;
  const body = () => {

  /* ---- الهيدر ---- */
  const RX = 192;
  if(!empty){
    txt("الاسم : " + (p.name || ""), RX, 23.9, 8.9, "right", 62);
    txt("الرقم الوظيفي : " + (p.empno || ""), RX, 30.3, 8.9, "right", 62);
  }
  txt("الإدارة : إدارة المشروعات", RX, 36.6, 8.9, "right", 62);
  const mTxt = monAr + " " + tsArNum(yy);
  txt(mTxt, 100.9, 27.9, fit(mTxt, 27.6, true), "center", 90, true);
  const sTxt = "تيم شيت الموظفين لعام " + tsArNum(yy);
  txt(sTxt, 100.9, 35.5, fit(sTxt, 30.5, false), "center", 90);

  /* ---- الجدول ---- */
  const cols = [["اليوم",17.53],["التاريخ",22.48],["الحضور",14.48],["الانصراف",17.02],["الإضافي",20.83],["حافز",14.61],["البدل",22.73],["رقم الموقع",22.48],["المدينة",21.72]];
  const R = 191.83, top = 44.02, headH = 6.86, rowH = 6.696, totH = 6.51;
  const edges = [R];
  cols.forEach(c => edges.push(edges[edges.length-1] - c[1]));
  const L = edges[edges.length-1];
  const lastDay = tsLastDay(month);
  const a0 = tsAll()[month] || {};
  const a = Object.assign({}, a0);
  /* الجمعة إجازة افتراضية لو مفيش تسجيل — محمد بيغيّرها لو دخل عدّل */
  for (let d = 1; d <= lastDay; d++) {
    const iso0 = month + '-' + tsPad(d);
    if (!a[String(d)] && tsWeekdayAr(iso0) === 'الجمعة') a[String(d)] = { kind: FRIDAY_KIND, auto: 1 };
  }
  const tableBottom = top + headH + lastDay*rowH + totH;

  g.fillStyle = HEADBG; g.fillRect(x(L), x(top), x(R-L), x(headH));
  box(L, top, R-L, headH);
  cols.forEach((c,i) => {
    if(i>0) ln(edges[i], top, edges[i], top+headH);
    txt(c[0], (edges[i]+edges[i+1])/2, top+headH/2, 8.0, "center", c[1]-1.4);
  });

  let bonusSum = 0, travelSum = 0, nExtra = 0;
  for(let d=1; d<=lastDay; d++){
    const y0 = top + headH + (d-1)*rowH;
    const r = a[String(d)] || null;
    const iso = month + "-" + tsPad(d);
    const kind = r ? tsKindOf(r) : "";
    const work = kind === "work";
    const course = kind === "course";
    const sp = (r && work) ? tsSiteSplit(r.site) : { code:"", name:"" };
    const siteTxt = sp.code || sp.name || "";
    const cityTxt = (r && r.gov) ? String(r.gov) : (sp.code ? sp.name : "");
    box(L, y0, R-L, rowH);
    ln(edges[1], y0, edges[1], y0+rowH);
    if(empty || !r || work){
      for(let i=2;i<9;i++) ln(edges[i], y0, edges[i], y0+rowH);
    } else if(course){
      ln(edges[2], y0, edges[2], y0+rowH);
      ln(edges[3], y0, edges[3], y0+rowH);
      ln(edges[4], y0, edges[4], y0+rowH);
    } else {
      ln(edges[2], y0, edges[2], y0+rowH);
      ln(edges[5], y0, edges[5], y0+rowH);
      for(let i=6;i<9;i++) ln(edges[i], y0, edges[i], y0+rowH);
    }
    txt(tsWeekday(iso), (edges[0]+edges[1])/2, y0+rowH/2, 8.5, "center", cols[0][1]-1.4);
    txt(tsArNum(parseInt(mmn,10)) + "/" + tsArNum(d), (edges[1]+edges[2])/2, y0+rowH/2, 8.5, "center", cols[1][1]-1.4);
    if(empty) continue;
    if(course){
      const hh2 = v => { const t = String(v||"").split(":"); if(!t[0]) return ""; const h = parseInt(t[0],10); return tsArNum(String(((h+11)%12)+1)); };
      txt(hh2(r.from) || "-", (edges[2]+edges[3])/2, y0+rowH/2, 8.5, "center", cols[2][1]-2.2);
      txt(hh2(r.to) || "-", (edges[3]+edges[4])/2, y0+rowH/2, 8.5, "center", cols[3][1]-2.2);
      const lbl = "حضور كورس" + (r.course ? (" " + r.course) : "");
      txt(lbl, (L+edges[4])/2, y0+rowH/2, 8.5, "center", (edges[4]-L)-3);
      continue;
    }
    if(!work){
      if(r) txt(tsKindLabel(r), (edges[3]+edges[5])/2, y0+rowH/2, 8.5, "center", (edges[3]-edges[5])-3);
      continue;
    }
    const hh = v => { const t = String(v||"").split(":"); if(!t[0]) return ""; const h = parseInt(t[0],10); return tsArNum(String(((h+11)%12)+1)); };
    const bAmt = tsBonusAmount(r), tAmt = tsTravelAmount(r);
    const bonus = bAmt ? tsMoney(bAmt) : "";
    const travel = tAmt ? tsMoney(tAmt) : "";
    const exN = tsExtraCount(r);
    /* خانة الإضافي على الورقة: الرقم + كلمة «إضافي» + السبب، عشان تبان مش رقم سايب */
    const extra = exN ? (exN > 1 ? (tsCountLabel(exN) + ' × ') : '') + 'يوم إضافي' + (r.extraWhy ? ' · ' + String(r.extraWhy) : '') : (r.extraText ? String(r.extraText) : "");
    bonusSum += tsBonusCount(r); travelSum += tsTravelCount(r);
    if(exN) nExtra++;
    const vals = [hh(r.from) || "-", hh(r.to) || "-", extra || "-", bonus || "-", travel || "-", siteTxt || "-", cityTxt || "-"];
    vals.forEach((v,i) => {
      const ci = i + 2;
      const sTxt = String(v === undefined || v === null ? "" : v);
      const ltr = (ci === 7) && !/[\u0600-\u06FF]/.test(sTxt);
      const fs = (ci === 7) ? Math.max(5.2, Math.min(8.5, fit(sTxt, cols[ci][1]-2.4, false))) : 8.5;
      if(ltr) g.direction = "ltr";
      txt(sTxt, (edges[ci]+edges[ci+1])/2, y0+rowH/2, fs, "center", cols[ci][1]-2.2);
      if(ltr) g.direction = "rtl";
    });
  }

  /* ---- صف الإجمالي ---- */
  box(L, tableBottom-totH, R-L, totH);
  const totLabel = "إجمالي ساعات العمل";
  txt(totLabel, R-1.6, tableBottom-totH/2, 9.8, "right", 40);
  if(!empty){
    const totRaw = tsTotalHours(month);
    const parts = String(totRaw).split(":");
    const th = parseInt(parts[0],10) || 0, tm = parseInt(parts[1],10) || 0;
    if(th > 0 || tm > 0){
      setF(9.8, false);
      const lw = g.measureText(totLabel).width / S;
      txt(tsArNum(tsTotalText(month)), R-1.6-lw-6, tableBottom-totH/2, 9.8, "right", 42);
    }
  }

  /* ---- مستطيلات الهيدر: حافز انتاج / بدل سفر / أيام إضافي ---- */
  const HBW = 27.94, HBH = 9.4, HBY = 4.4;
  box(R-3*HBW, HBY, 3*HBW, HBH);
  ln(R-HBW, HBY, R-HBW, HBY+HBH);
  ln(R-2*HBW, HBY, R-2*HBW, HBY+HBH);
  const cnts = [["حافز انتاج", bonusSum], ["بدل سفر", travelSum], ["أيام إضافي", nExtra]];
  cnts.forEach((c,i) => {
    const xr = R - i*HBW;
    txt(c[0], xr-HBW/2, HBY+2.7, 6.8, "center", HBW-2);
    if(!empty) txt(tsCountLabel(c[1]), xr-HBW/2, HBY+6.7, 9.8, "center", HBW-3, true);
  });

  /* ---- التوقيعات ---- */
  const SY = tableBottom + 2.5;
  txt("توقيع الموظف", 185, SY, 8.8, "right", 30);
  box(150.24, SY+2.6, 41.66, 6.35);
  if(!empty && (p.name || p.empno)) txt((p.name || "") + (p.empno ? (" — " + p.empno) : ""), 189.5, SY+5.8, 7.4, "right", 37);
  box(59.69, SY+2.3, 48.64, 6.35);
  txt("المهندس منسق المشروع", 58.26, SY+5.5, 8.8, "right", 34);
  box(59.69, SY+13.2, 48.64, 6.3);
  txt("مدير المشروع", 58.26, SY+16.2, 8.8, "right", 34);
  };
  return Promise.resolve(typeof opsLogo === "function" ? opsLogo() : null).then(logo => {
    if(logo){
      const LW = 34.7, LX = 20.9, LY = 10.1;
      g.drawImage(logo, x(LX), x(LY), x(LW), x(LW));
    }
    body();
    return cv;
  });
}


/* ---------- تصدير «خطة التوزيع» كصورة شيت (زي فورمة الشركة الورقية) ---------- */
function distPlanCanvas(p) {
  const teams = (p && Array.isArray(p.teams)) ? p.teams : [];
  const del = (p && p.delivery) || {};
  const n = Math.max(1, teams.length);
  const val = (v) => { const x = String(v == null ? '' : v).trim(); return x || '-'; };
  const C = {
    label: '#F2F2F2', border: '#000', title: '#92D050', safety: '#00B0F0',
    coord: '#7030A0', members: '#FFFF66', gray: '#D9D9D9', date: '#FEF7C1', ink: '#000'
  };
  const FONT = "'Noto Sans Arabic','Segoe UI',Tahoma,Arial,sans-serif";
  const M = 24;                 /* هامش خارجي صغير */
  const TOP_H = 92, TITLE_H = 62, ROW_H = 54, MEM_H = 104, PAD_B = 24;
  const rows = [
    ['فريق رقم', 'team_no'], ['اسم المشغل للمشكلة', 'operator'], ['اسم الشركة الشغال لصالحها', 'company'],
    ['اسم المشروع', 'project'], ['رقم الموقع', 'site'], ['تفاصيل الشغل', 'work'],
    ['المحافظة', 'gov'], ['اسم المدينة', 'city'], ['وقت التركيب', 'install_time'],
    ['بلانة السيفتي', 'safety', C.safety], ['Project Co-Ordinator', '__coord__', C.coord],
    ['أفراد التيم', 'members', C.members, MEM_H],
    ['رقم لوحة السيارة', 'plate'], ['اسم السائق', 'driver'],
    ['العدة', 'tools', C.gray], ['سيارة الدليفري', '__car__', C.gray], ['اسم السائق', '__cardriver__']
  ];
  let H = M * 2 + TOP_H + TITLE_H + PAD_B;
  rows.forEach((r) => { H += (r[3] || ROW_H); });
  const W = 1800;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.textBaseline = 'middle'; g.direction = 'rtl';

  const gridW = W - 2 * M;
  const cols = n + 1;                       /* عمود العناوين + عمود لكل فريق */
  const colW = gridW / cols;                /* كل الأعمدة بنفس العرض */
  const colX = (i) => W - M - (i + 1) * colW;   /* i=0 عمود العناوين على اليمين */
  const cell = (i, span, y, h, fill) => {
    const x = colX(i + span - 1);
    const w = colW * span;
    if (fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }
    g.strokeStyle = C.border; g.lineWidth = 1.4; g.strokeRect(x + .7, y + .7, w - 1.4, h - 1.4);
    return { x: x, y: y, w: w, h: h };
  };
  const fit = (t, maxW, start, bold) => {
    let fs = start;
    for (let i = 0; i < 40; i++) {
      g.font = (bold ? '700 ' : '') + fs + 'px ' + FONT;
      if (g.measureText(String(t)).width <= maxW || fs <= 10) break;
      fs -= 1;
    }
    return fs;
  };
  const put = (t, b, opt) => {
    const o = opt || {};
    const str = String(t == null ? '' : t);
    if (!str) return;
    const fs = fit(str, b.w - 18, o.size || 24, o.bold);
    g.font = (o.bold ? '700 ' : '') + fs + 'px ' + FONT;
    g.fillStyle = o.color || C.ink;
    g.textAlign = 'center'; g.direction = 'rtl';
    g.fillText(str, b.x + b.w / 2, b.y + b.h / 2, b.w - 16);
  };
  const fmtDMY = (iso) => {
    const t = String(iso || '').slice(0, 10).split('-');
    return t.length === 3 ? (t[2] + '/' + t[1] + '/' + t[0]) : String(iso || '');
  };
  /* توحيد شكل اللوحة: حروف اللوحة الأول وبعدين الرقم (سواء اتكتبت بالعكس) */
  const normPlate = (v) => {
    const str = String(v == null ? '' : v).trim();
    if (!str || str === '-') return str;
    const a = str.match(/^(\D+?)\s*(\d+)\s*$/);      /* حروف… ثم رقم */
    if (a && a[1].trim()) return a[1].trim() + ' ' + a[2];
    const b2 = str.match(/^(\d+)\s*(\D+?)\s*$/);     /* رقم ثم حروف… */
    if (b2 && b2[2].trim()) return b2[2].trim() + ' ' + b2[1];
    return str;
  };
  const dateTxt = fmtDMY((p && p.date) || '');

  /* صف فوق: التاريخ + اللوجو — كله جوه الجدول */
  let y = M;
  put('التاريخ', cell(0, 1, y, TOP_H, C.label), { bold: true, size: 26 });
  put(dateTxt, cell(1, 1, y, TOP_H, C.date), { bold: true, size: 26 });
  const logoBox = cell(2, Math.max(1, n - 1), y, TOP_H, '#fff');

  /* العنوان الأخضر */
  y += TOP_H;
  put('خطة توزيع العمل بشركة ابتكار (' + dateTxt + ')', cell(0, cols, y, TITLE_H, C.title), { bold: true, size: 34 });

  /* الصفوف */
  y += TITLE_H;
  rows.forEach((r) => {
    const label = r[0], key = r[1], bg = r[2], hh = r[3] || ROW_H;
    put(label, cell(0, 1, y, hh, bg || C.label), { bold: true, size: 22, color: bg === C.coord ? '#fff' : C.ink });
    if (key === '__car__' || key === '__cardriver__') {
      put(val(key === '__car__' ? del.car : del.driver), cell(1, n, y, hh, bg), { size: 24 });
    } else {
      const stNames = {};
      ((p && Array.isArray(p.statuses)) ? p.statuses : []).forEach((x) => { const nm = String(x.name || '').trim(); if (nm) stNames[nm] = 1; });
      teams.forEach((t, i) => {
        const b = cell(i + 1, 1, y, hh, bg);
        if (key === '__coord__') { put((t && t.coord) ? t.coord : '-', b, { size: 24 }); return; }
        if (key === 'members') {
          const arr = (t && Array.isArray(t.members)) ? t.members.map((m) => String(m || '').trim()).filter((nm) => nm && nm !== '-' && !stNames[nm]) : [];
          if (!arr.length) { put('-', b, { size: 24 }); return; }
          /* الأسماء على سطور جوه الصف، والخط يصغر لحد ما يدخل */
          const maxLines = 3;
          let fs = 22;
          let lines = [];
          for (; fs >= 11; fs -= 1) {
            g.font = fs + 'px ' + FONT;
            lines = [];
            let cur = '';
            for (let k = 0; k < arr.length; k++) {
              const tst = cur ? (cur + ' · ' + arr[k]) : arr[k];
              if (g.measureText(tst).width <= b.w - 18) cur = tst;
              else { if (cur) lines.push(cur); cur = arr[k]; }
            }
            if (cur) lines.push(cur);
            if (lines.length <= maxLines) break;
          }
          const lh = Math.min(fs + 8, (b.h - 10) / Math.max(lines.length, 1));
          g.font = fs + 'px ' + FONT; g.fillStyle = C.ink; g.textAlign = 'center';
          const y0 = b.y + b.h / 2 - (lines.length - 1) * lh / 2;
          lines.forEach((ln, k) => g.fillText(ln, b.x + b.w / 2, y0 + k * lh, b.w - 16));
          return;
        }
        const raw = t ? t[key] : '';
        put(key === 'plate' ? val(normPlate(raw)) : val(raw), b, { size: 24 });
      });
    }
    y += hh;
  });

  return Promise.resolve(typeof opsLogo === 'function' ? opsLogo() : null).then((logo) => {
    if (logo) {
      const lh = logoBox.h - 10;
      const lw = lh * (logo.width && logo.height ? (logo.width / logo.height) : 1);
      g.drawImage(logo, logoBox.x + (logoBox.w - lw) / 2, logoBox.y + 5, lw, lh);
    }
    return cv;
  });
}

/* ---------- ملخص التوزيع كصورة (اسم + فريق/حالة) ---------- */
function distSummaryCanvas(p) {
  const teams = (p && Array.isArray(p.teams)) ? p.teams : [];
  const sts = (p && Array.isArray(p.statuses)) ? p.statuses : [];
  const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const arNum = (n) => String(n).replace(/[0-9]/g, (d) => AR[+d]);
  const rows = [];
  /* أي اسم ليه حالة يوم بيتشال من صفوف الفرق خالص */
  const statusNames = {};
  sts.forEach((x) => { const nm = String(x.name || '').trim(); if (nm) statusNames[nm] = 1; });
  /* الفرق بالترتيب الرقمي ١→٤ */
  const teamRows = teams.slice().sort((a, b) => (parseInt(a.team_no, 10) || 99) - (parseInt(b.team_no, 10) || 99));
  /* الشخص اللي في أكتر من فريق: صف واحد، وخانة الفريق فيها كل أرقام فرقه */
  const byName = [];
  const nameIdx = {};
  teamRows.forEach((t) => {
    const no = parseInt(t.team_no, 10);
    const label = isFinite(no) ? ('فريق ' + arNum(no)) : ('فريق ' + String(t.team_no || ''));
    (Array.isArray(t.members) ? t.members : []).forEach((m) => {
      const nm = String(m || '').trim();
      if (!nm || nm === '-' || statusNames[nm]) return;
      if (nameIdx[nm] === undefined) { nameIdx[nm] = byName.length; byName.push({ name: nm, labels: [] }); }
      const row = byName[nameIdx[nm]];
      if (row.labels.indexOf(label) < 0) row.labels.push(label);
    });
  });
  byName.forEach((r) => rows.push([r.name, r.labels.join('، ')]));
  /* بعدين الحالات: أجازه رصيد ثم أمين مخزن */
  ['أجازه رصيد', 'أمين مخزن'].forEach((st) => {
    sts.filter((x) => String(x.status || '') === st).forEach((x) => rows.push([String(x.name || ''), st]));
  });

  const FONT = "'Noto Sans Arabic','Segoe UI',Tahoma,Arial,sans-serif";
  const M = 30, HEAD_H = 58, ROW_H = 46, TITLE_H = 64;
  const W = 1100;
  const H = M * 2 + TITLE_H + HEAD_H + Math.max(rows.length, 1) * ROW_H;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.textBaseline = 'middle'; g.direction = 'rtl';
  const box = (x, y, w, h, fill) => {
    if (fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }
    g.strokeStyle = '#000'; g.lineWidth = 1.2; g.strokeRect(x + .6, y + .6, w - 1.2, h - 1.2);
  };
  const cell = (t, x, y, w, h, o) => {
    const opt = o || {};
    let fs = opt.size || 24;
    g.font = (opt.bold ? '700 ' : '') + fs + 'px ' + FONT;
    while (g.measureText(String(t)).width > w - 20 && fs > 12) { fs -= 1; g.font = (opt.bold ? '700 ' : '') + fs + 'px ' + FONT; }
    g.fillStyle = opt.color || '#000';
    g.textAlign = opt.align || 'center';
    g.fillText(String(t == null ? '' : t), opt.align === 'right' ? x + w - 12 : x + w / 2, y + h / 2, w - 16);
  };
  const d = String((p && p.date) || '').slice(0, 10).split('-');
  const dateTxt = d.length === 3 ? (d[2] + '/' + d[1] + '/' + d[0]) : '';
  const title = 'ملخص توزيع العمل' + (dateTxt ? ' — ' + dateTxt : '');
  g.font = '700 32px ' + FONT; g.fillStyle = '#000'; g.textAlign = 'center';
  g.fillText(title, W / 2, M + TITLE_H / 2, W - 40);

  const top = M + TITLE_H;
  const teamW = Math.round((W - 2 * M) * 0.42);
  const nameW = W - 2 * M - teamW;
  /* هيدر */
  box(M + teamW, top, nameW, HEAD_H, '#BDD7EE');
  cell('الاسم', M + teamW, top, nameW, HEAD_H, { bold: true, size: 26 });
  box(M, top, teamW, HEAD_H, '#BDD7EE');
  cell('الفريق', M, top, teamW, HEAD_H, { bold: true, size: 26 });
  /* الصفوف */
  let y = top + HEAD_H;
  if (!rows.length) { box(M, y, W - 2 * M, ROW_H); cell('مفيش أسماء', M, y, W - 2 * M, ROW_H); }
  rows.forEach((r) => {
    box(M + teamW, y, nameW, ROW_H);
    cell(r[0], M + teamW, y, nameW, ROW_H, { size: 24 });
    box(M, y, teamW, ROW_H);
    cell(r[1], M, y, teamW, ROW_H, { size: 24 });
    y += ROW_H;
  });
  return Promise.resolve(cv);
}

function cuFormCanvas(rec){
  const S = 5;                       /* بكسل لكل ملليمتر */
  const W = Math.round(210 * S), H = Math.round(297 * S);
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const PT = 1.333 * (S / 3.7795);   /* نقطة → بكسل */
  const FONT = "'Noto Sans Arabic','Segoe UI',Tahoma,Arial,sans-serif";
  const x = v => v * S;
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  g.direction = "ltr"; g.textBaseline = "middle";

  const line = (x1, y1, x2, y2, w) => {
    g.strokeStyle = "#777"; g.lineWidth = (w || 0.25) * PT;
    g.beginPath(); g.moveTo(x(x1), x(y1)); g.lineTo(x(x2), x(y2)); g.stroke();
  };
  const rect = (lx, ty, w, h) => {
    g.strokeStyle = "#666"; g.lineWidth = 0.25 * PT;
    g.strokeRect(x(lx), x(ty), x(w), x(h));
  };
  const txt = (t, lx, cy, pt, align, maxW) => {
    if(t === undefined || t === null || t === "") return;
    g.fillStyle = "#111"; g.font = (pt * PT) + "px " + FONT;
    g.textAlign = align || "center";
    const px = align === "left" ? x(lx) : (align === "right" ? x(lx) : x(lx));
    g.fillText(String(t), px, x(cy), maxW ? x(maxW) : undefined);
  };
  const field = (lx, ty, w, h, val, underline) => {
    if(underline) line(lx, ty + h, lx + w, ty + h, 0.25);
    else rect(lx, ty, w, h);
    txt(val, lx + w / 2, ty + h / 2 + 0.2, 9, "center", w - 1.5);
  };

  /* اللوجو */
  const p = PROFILE.get();
  return opsLogo().then(logo => {
    if(logo){
      const lh = x(14), lw = lh * (logo.width / logo.height);
      g.drawImage(logo, x(20), x(8), lw, lh);
    }
    /* سطر الكوردينيتور فوق الورقة */
    const co = coordinatorById(rec.coord);
    if(co){
      g.save();
      g.direction = "ltr"; g.textAlign = "center";
      g.fillStyle = "#111"; g.font = "800 " + (9 * PT) + "px " + FONT;
      g.fillText(co.en, x(105), x(5.4), x(150));
      g.restore();
    }

    line(20, 23, 56, 23);
    line(42, 27, 190, 27);
    txt("Custody Clearance Form", 116, 30.6, 7.5, "center", 148);
    line(42, 33.5, 190, 33.5);

    txt("Date", 20, 38, 7.5, "left");
    field(20, 41, 34, 6, dmy(rec.date) || "", true);
    txt("IBT-Code", 62, 38, 7.5, "left");
    field(62, 41, 34, 6, rec.ibt || "", false);
    txt("Site ID", 104, 38, 7.5, "left");
    field(104, 41, 36, 6, rec.site || "", false);
    txt("Name", 146, 38.5, 7.5, "left");
    field(158, 36, 32, 6, p.name || "", true);
    txt("ID .", 146, 45.5, 7.5, "left");
    field(158, 43, 32, 6, p.empno || "", true);

    /* جدول البنود */
    const tL = 20, tT = 55, tW = 170, rowH = 6.1;
    const cw = [0.09, 0.12, 0.15, 0.64].map(r => r * tW);
    const cx = [tL, tL + cw[0], tL + cw[0] + cw[1], tL + cw[0] + cw[1] + cw[2]];
    let y = tT;
    g.fillStyle = "#111"; g.font = (7.5 * PT) + "px " + FONT;
    ["مسلسل", "المصــــروف", "المبلغ", "ملاحظات"].forEach((h, i) => {
      txt(h, cx[i] + cw[i] / 2, y + rowH / 2, 7.5, "center", cw[i] - 2);
    });
    line(tL, y + rowH, tL + tW, y + rowH);
    y += rowH;

    const items = Array.isArray(rec.items) ? rec.items : [];
    CU_FORM_ITEMS.forEach((it, idx) => {
      const src = items[idx] || {};
      const amt = (Number(src.amount) > 0) ? String(src.amount) : "";
      /* v145: الترقيم من ترتيب الصف نفسه — مستحيل يتكرر أو ينط */
      txt(String(idx + 1), cx[0] + cw[0] / 2, y + rowH / 2, 7.5, "center", cw[0] - 2);
      txt(it[1], cx[1] + cw[1] / 2, y + rowH / 2, 7.5, "center", cw[1] - 2);
      txt(amt, cx[2] + cw[2] / 2, y + rowH / 2, 9, "center", cw[2] - 2);
      txt(src.note || "", cx[3] + cw[3] / 2, y + rowH / 2, 8, "center", cw[3] - 3);
      line(tL, y + rowH, tL + tW, y + rowH);
      y += rowH;
    });
    /* عمودي المبلغ */
    line(cx[2], tT, cx[2], y);
    line(cx[3], tT, cx[3], y);
    /* الإجمالي */
    txt("الإجمالي المبلغ", cx[1] + cw[1] / 2, y + rowH / 2, 7.5, "center", cw[1] - 2);
    txt(cuRecTotal(rec).toFixed(2), cx[2] + cw[2] / 2, y + rowH / 2, 9, "center", cw[2] - 2);
    line(tL, y + rowH, tL + tW, y + rowH);

    /* صناديق الأقسام */
    const bx = 211, bh = 6;
    const grp = (lx, w, labels) => {
      rect(lx, bx, w, bh);
      const each = w / labels.length;
      labels.forEach((lb, i) => {
        if(i > 0) line(lx + each * i, bx, lx + each * i, bx + bh);
        txt(lb, lx + each * (i + 0.5), bx + bh / 2, 7.5, "center", each - 1);
      });
      rect(lx, bx + bh, w, bh);
      labels.forEach((lb, i) => { if(i > 0) line(lx + each * i, bx + bh, lx + each * i, bx + bh * 2); });
    };
    grp(20, 78, ["Company", "Civil", "Telecom", "Supply"]);
    grp(116, 20, ["EHS"]);
    grp(144, 46, ["Fleet", "Administration"]);

    /* قائد السيارة / رقم السيارة */
    txt("قائد السيارة", 20, 236, 7.5, "left");
    rect(38, 233, 72, 6);
    txt("رقم السيارة", 148, 236, 7.5, "left");

    /* جدول المشاوير */
    const cL = 20, cT = 244, cW = 170;
    const cc = [0.09, 0.14, 0.14, 0.10, 0.10, 0.10, 0.33].map(r => r * cW);
    const cxs = [cL];
    cc.forEach((w2, i) => cxs.push(cxs[i] + w2));
    rect(cL, cT, cW, bh);
    ["مسلسل", "التاريخ", "بداية", "نهايه", "كيلو ميتر", "عدد الليترات", "المسئول"].forEach((h, i) => {
      if(i > 0) line(cxs[i], cT, cxs[i], cT + bh);
      txt(h, cxs[i] + cc[i] / 2, cT + bh / 2, 6.4, "center", cc[i] - 1);
    });
    [257, 263, 269].forEach((ly, i) => {
      line(cL, ly, cL + cW, ly);
      txt(String(i + 1), cL + 1, ly + 2.6, 7.5, "left");
    });

    /* التوقيعات */
    const sT = 274, sw = [0.36, 0.26, 0.38].map(r => r * cW);
    const sxs = [cL, cL + sw[0], cL + sw[0] + sw[1]];
    rect(cL, sT, cW, bh);
    ["Operation Manager", "Department Manager", "Employee"].forEach((h, i) => {
      if(i > 0) line(sxs[i], sT, sxs[i], sT + bh);
      txt(h, sxs[i] + 1, sT + bh / 2, 7.5, "left", sw[i] - 2);
    });
    rect(cL, sT + bh, cW, 14);
    [1, 2].forEach(i => line(sxs[i], sT + bh, sxs[i], sT + bh + 14));
    const sigRows = [
      ["Name :", "Position :", "Signature :"],
      ["Name :", "Position :", "Signature :"],
      ["Name : " + (p.name || ""), "ID : " + (p.empno || ""), "Signature :"]
    ];
    sigRows.forEach((rows, i) => {
      rows.forEach((r2, j) => {
        txt(r2, sxs[i] + 1, sT + bh + 3 + j * 3.6, 7.5, "left", sw[i] - 2);
      });
    });
    return cv;
  });
}

const LOGO = "data:image/jpeg;base64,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";

function opsLogo(){
  return new Promise(res => {
    try {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = LOGO;
    } catch(e){ res(null); }
  });
}

function opsWrap(g, text, x, y, maxW, lh){
  const words = String(text || "").split(/\s+/);
  let line = "", yy = y;
  for(let i = 0; i < words.length; i++){
    const test = line ? (line + " " + words[i]) : words[i];
    if(g.measureText(test).width > maxW && line){
      g.fillText(line, x, yy); yy += lh; line = words[i];
    } else line = test;
  }
  if(line) { g.fillText(line, x, yy); yy += lh; }
  return yy;
}

function opsDownloadFile(file, name){
  try {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
    toast("الصورة اتحملت");
  } catch(e){ toast("مش قادر يحفظ الصورة"); }
}

function dmy(iso){
  const p = String(iso || "").split("-");
  if(p.length !== 3) return "";
  return p[2] + "/" + p[1] + "/" + p[0];
}

function coordinatorById(id){
  const s = String(id || '').trim();
  if(!s) return null;
  return { id: s, en: s, ar: s };
}

function tsMonthName(m){
  const p = String(m).split("-");
  const i = parseInt(p[1], 10) - 1;
  return (TS_MONTHS_AR[i] || p[1]) + " " + p[0];
}

function tsMonthOf(iso){ return String(iso || "").slice(0, 7); }

function tsTotalHours(month){
  const a = tsAll()[month] || {};
  let mins = 0;
  Object.keys(a).forEach(k => {
    const r = a[k];
    if(!r || tsKindOf(r) !== "work") return;
    const f = String(r.from || "").split(":"), t = String(r.to || "").split(":");
    if(f.length < 2 || t.length < 2) return;
    const m1 = parseInt(f[0],10)*60 + parseInt(f[1],10);
    const m2 = parseInt(t[0],10)*60 + parseInt(t[1],10);
    if(m2 > m1) mins += (m2 - m1);
  });
  const h = Math.floor(mins/60), m = mins % 60;
  return h + ":" + String(m).padStart(2,"0");
}

function tsToday(){
  const d = new Date();
  return d.getFullYear() + "-" + tsPad(d.getMonth() + 1) + "-" + tsPad(d.getDate());
}

function tsNum(v){ return tsArNum(String(v)); }

const TS_BONUS = { "0.5":"٠٫٥", "1":"١", "1.5":"١٫٥", "2":"٢", "2.5":"٢٫٥", "3":"٣", "3.5":"٣٫٥", "4":"٤", "4.5":"٤٫٥", "5":"٥" };

const TS_MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];

const TS_RATES_DEF = { bonus: 70, travel: 150 };
function cuRecTotal(rec){
  const items = (rec && rec.items) || [];
  let sum = 0, any = false;
  items.forEach(it => {
    if(!it) return;
    const v = parseFloat(String(it.amount === undefined || it.amount === null ? "" : it.amount).replace(/[^0-9.\-]/g, ""));
    if(isFinite(v)){ sum += v; any = true; }
  });
  if(any) return sum;
  return Number(rec && rec.total) || 0;
}

function tsRates(){
  let s = {};
  try { s = JSON.parse(localStorage.getItem(TS_RATES_KEY) || "{}") || {}; } catch(e){ s = {}; }
  const u = (typeof state !== "undefined" && state && state.user) ? state.user : null;
  const srv = u ? { bonus: u.bonusRate, travel: u.travelRate } : {};
  const out = {};
  Object.keys(TS_RATES_DEF).forEach(k => {
    const a = Number(srv[k]);
    const b = Number(s[k]);
    out[k] = (isFinite(a) && a >= 0) ? a : ((isFinite(b) && b >= 0) ? b : TS_RATES_DEF[k]);
  });
  return out;
}
try { window.__tsRates = tsRates; } catch (e) { /* تجاهل */ }

function tsTotalText(month){
  const t = tsTotalHours(month);
  const parts = t.split(":");
  const h = parseInt(parts[0], 10) || 0, m = parseInt(parts[1], 10) || 0;
  if(!h && !m) return "0";
  if(!m) return h + " ساعة";
  return h + " ساعة و" + m + " دقيقة";
}

function tsKindLabel(d){ return TS_KINDS[tsKindOf(d)]; }

/* v157: الدوال دي معرّفة في أول الملف (نطاق عام) عشان كل الشاشات تشوفها */

function tsBonusCount(r){
  if(!r) return 0;
  if(r.bonus === "yes") return Number(r.bonusNum || 0) || 0;
  const v = Number(r.bonus || 0);
  return isFinite(v) ? v : 0;
}

function tsTravelCount(r){
  if(!r) return 0;
  return r.travel === "yes" ? (Number(r.travelNum || 0) || 0) : 0;
}

function tsSiteSplit(v){
  const s = String(v || "").trim();
  if(!s) return { code: "", name: "" };
  const isCode = t => /^[A-Za-z]{1,4}[- ]?\d{2,6}$/.test(t) || /^\d{3,6}$/.test(t);
  const isSep = t => /^[\/\-,\u060C]+$/.test(t);
  if(isCode(s)) return { code: s, name: "" };
  const tokens = s.split(/\s+/).filter(Boolean);
  const codes = tokens.filter(isCode);
  const rest = tokens.filter(t => !isCode(t) && !isSep(t));
  if(codes.length && !rest.length) return { code: tokens.filter(t => isCode(t) || isSep(t)).join(" "), name: "" };
  if(codes.length && rest.length) return { code: codes.join(" / "), name: rest.join(" ") };
  return { code: "", name: s };
}

function tsKindOf(d){ return (d && TS_KINDS[d.kind]) ? d.kind : "work"; }

function tsExtraCount(r){
  if(!r) return 0;
  if(r.extraNum !== undefined && r.extraNum !== null && r.extraNum !== "") return Number(r.extraNum) || 0;
  if(typeof r.extra === "number") return r.extra;
  const t = String(r.extra === undefined || r.extra === null ? "" : r.extra);
  if(/^[0-9]+([.][0-9]+)?$/.test(t)) return Number(t) || 0;
  if(t === "yes" || t === "true") return 1;
  return 0;
}

function tsExtraWhyOf(r){ return (r && r.extraWhy) ? String(r.extraWhy) : ""; }

function tsExtraCell(r){
  const n = tsExtraCount(r);
  if(!n) return (r && r.extraText) ? String(r.extraText) : "";
  const w = tsExtraWhyOf(r);
  return tsCountLabel(n) + (w ? " · " + w : "");
}

function tsExtraNumValue(r){
  const n = tsExtraCount(r);
  if(!n) return "1";
  const k = String(n);
  return TS_BONUS[k] ? k : "1";
}

const TS_DAYS_AR = ["الأحد","الاتنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const CU_FORM_ITEMS = [
  [1,"انتقالات"],[2,"سفر وإقامة"],[3,"بنزين وزيت"],[4,"رسوم حكومية"],[5,"كورسات"],[6,"تحليل وكشوفات"],
  [7,"إكراميات"],[8,"مصاريف نثرية"],[9,"نت+موبايل"],[10,"نقل ونولون"],[11,"صيانة"],[12,"نظافة ومخلفات"],
  [13,"بوفيه وضيافة"],[14,"غاز+كهرباء+مياه"],[15,"ض.ق.م"],[16,"ض.الجدول"],[17,"خامات"],[18,"عدد وأدوات"],
  [19,"إيجارات"],[20,"مزايا عينية"],[21,"أدوات مكتبية"],[22,"تأمينات"],[23,"جراج"]
];

    try { window.__cuCanvas = cuFormCanvas; window.__setProfile = setProfileName; window.__sumCanvas = distSummaryCanvas; window.__planCanvas = distPlanCanvas; } catch (e) { /* معاينة */ }
    return { tsFormCanvas, cuFormCanvas, distPlanCanvas, distSummaryCanvas, setRecords, setProfileName };
  })();

  /* ---------- صور المشاركة (كانفس) ---------- */
  const IMG_FONT = 'system-ui, "Segoe UI", Tahoma, sans-serif';
  const IMG_BLUE = '#123c78';
  const IMG_INK = '#101a2b';
  const IMG_MUTED = '#6b7789';
  const IMG_LINE = '#dde4ee';

  function loadImg(src) {
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });
  }
  function wrapLines(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    words.forEach((w) => {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = test;
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }
  function cvHeader(ctx, W, logo, sub) {
    let y = 54;
    if (logo) {
      const s = 108;
      ctx.drawImage(logo, W - 48 - s, y, s, s);
    }
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = IMG_BLUE;
    ctx.font = '800 52px ' + IMG_FONT;
    ctx.fillText('ابتكار', W - 176, y + 52);
    ctx.fillStyle = IMG_MUTED;
    ctx.font = '600 26px ' + IMG_FONT;
    ctx.fillText('IBTIKAR for Telecommunication Services', W - 176, y + 88);
    ctx.font = '600 26px ' + IMG_FONT;
    ctx.fillText('01027754700', W - 176, y + 122);
    y += 150;
    ctx.strokeStyle = IMG_BLUE;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(W - 48, y);
    ctx.stroke();
    return y + 54;
  }
  function cvFooter(ctx, W, H) {
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = IMG_MUTED;
    ctx.font = '600 24px ' + IMG_FONT;
    ctx.fillText('by Mohamed Farag — 01027754700', W / 2, H - 34);
  }

  async function recordCanvas(r) {
    const p = payloadOf(r);
    const W = 1080;
    const pad = 48;
    const logo = await loadImg('../icon-192.png');
    const rows = [];
    const push = (k, v) => { if (v !== undefined && v !== null && String(v).trim() !== '') rows.push([k, String(v)]); };
    let notes = '';

    if (r.kind === 'survey') {
      const f = p.f || {};
      GROUPS.forEach((g) => {
        g[1].forEach((k) => {
          const lab = (FIELDS.find((x) => x[0] === k) || [k, k])[1];
          push(lab, f[k]);
        });
      });
      notes = p.notes || '';
    } else if (r.kind === 'timesheet') {
      push('نوع اليوم', TS_KINDS[p.kind] || '');
      push('من', p.from);
      push('إلى', p.to);
      push('الموقع', p.site);
      push('المدينة', p.gov);
      push('الكورس', p.course);
      if (p.bonus === 'yes') push('حافز إنتاج', toAr(p.bonusNum || '') + ' = ' + money(tsBonusAmount(p, r && r.date)) + ' جنيه');
      if (p.travel === 'yes') push('بدل سفر', toAr(p.travelNum || '') + ' = ' + money(tsTravelAmount(p, r && r.date)) + ' جنيه');
      if (p.extra === 'yes') push('يوم إضافي', toAr(p.extraNum || '') + (p.extraWhy ? ' · ' + p.extraWhy : ''));
      notes = p.notes || '';
    } else if (r.kind === 'custody') {
      push('IBT-Code', p.ibt);
      push('Site ID', p.site);
      push('الكوردينيتور', p.coord);
      (Array.isArray(p.items) ? p.items : []).forEach((it) => {
        if (it && (Number(it.amount) || it.note)) push(cuItemName(it.name), money(it.amount) + (it.note ? ' — ' + it.note : ''));
      });
      push('الإجمالي', money(p.total) + ' جنيه');
      notes = p.notes || '';
    } else {
      push('رقم الموقع', p.site);
      push('الكوردينيتور', p.coord);
      notes = p.notes || '';
    }

    /* السجل هنا ورقة بيانات نصية بس — الصور مبتتحطش جوه أي صورة */
    const H = 340 + rows.length * 62 + (notes ? 170 : 0) + 70;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    let y = cvHeader(ctx, W, logo, '');
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = IMG_BLUE;
    ctx.font = '800 44px ' + IMG_FONT;
    ctx.fillText(String(r.title || KIND_LABEL[r.kind] || ''), W - pad, y);
    y += 44;
    ctx.fillStyle = IMG_MUTED;
    ctx.font = '600 28px ' + IMG_FONT;
    ctx.fillText(fmtDate(r.date) + '  ·  ' + (KIND_LABEL[r.kind] || ''), W - pad, y);
    y += 40;
    rows.forEach(([k, v]) => {
      ctx.textAlign = 'right';
      ctx.fillStyle = IMG_MUTED;
      ctx.font = '600 26px ' + IMG_FONT;
      ctx.fillText(k, W - pad, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = IMG_INK;
      ctx.font = '700 28px ' + IMG_FONT;
      const maxW = W - pad - 340;
      const lines = wrapLines(ctx, v, maxW);
      ctx.fillText(lines[0] + (lines.length > 1 ? ' …' : ''), pad, y);
      y += 30;
      ctx.strokeStyle = IMG_LINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(W - pad, y);
      ctx.stroke();
      y += 32;
    });
    if (notes) {
      y += 6;
      ctx.textAlign = 'right';
      ctx.fillStyle = IMG_MUTED;
      ctx.font = '600 26px ' + IMG_FONT;
      ctx.fillText('ملاحظات', W - pad, y);
      y += 34;
      ctx.fillStyle = IMG_INK;
      ctx.font = '600 27px ' + IMG_FONT;
      wrapLines(ctx, notes, W - pad * 2).slice(0, 4).forEach((ln) => {
        ctx.fillText(ln, W - pad, y);
        y += 34;
      });
    }
    /* مفيش أي تصدير صورة مجمّعة (تقرير + صور) — السيرفي بينزل حزمة ملفات بس */
    cvFooter(ctx, W, H);
    return cv;
  }

  function payloadOf(r) {
    const p = r && r.payload;
    if (typeof p === 'string') { try { return JSON.parse(p) || {}; } catch (e) { return {}; } }
    return p || {};
  }
  function tsDayHours(d) {
    if (!d || !d.from || !d.to) return 0;
    const [h1, m1] = String(d.from).split(':').map(Number);
    const [h2, m2] = String(d.to).split(':').map(Number);
    let mins = (h2 * 60 + (m2 || 0)) - (h1 * 60 + (m1 || 0));
    if (mins < 0) mins += 24 * 60;
    return mins / 60;
  }
  async function monthCanvas(month, records) {
    const W = 1500;
    const pad = 40;
    const logo = await loadImg('../icon-192.png');
    const days = (records || [])
      .filter((r) => r.kind === 'timesheet' && String(r.date || '').slice(0, 7) === month)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    days.forEach((r) => { r.payload = payloadOf(r); });
    let totalH = 0, totalBonus = 0, totalTravel = 0, totalBonusMoney = 0, totalTravelMoney = 0, workDays = 0;
    days.forEach((r) => {
      const p = payloadOf(r);
      if ((p.kind || 'work') === 'work') { workDays++; totalH += tsDayHours(p); }
      if (p.bonus === 'yes') totalBonus += Number(p.bonusNum || 0);
      if (p.travel === 'yes') totalTravel += Number(p.travelNum || 0);
      totalBonusMoney += tsBonusAmount(p, r.date);
      totalTravelMoney += tsTravelAmount(p, r.date);
    });
    const rowH = 56;
    const H = 300 + Math.max(days.length, 1) * rowH + 210;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    let y = cvHeader(ctx, W, logo, '');
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = IMG_BLUE;
    ctx.font = '800 46px ' + IMG_FONT;
    ctx.fillText('تايم شيت — ' + tsMonthName(month), W - pad, y);
    y += 52;
    ctx.fillStyle = IMG_MUTED;
    ctx.font = '600 26px ' + IMG_FONT;
    ctx.fillText('أيام العمل: ' + toAr(workDays) + '  ·  إجمالي الساعات: ' + toAr(Math.round(totalH * 10) / 10) +
      '  ·  الحوافز: ' + toAr(totalBonus) + '  ·  بدل السفر: ' + toAr(totalTravel), W - pad, y);
    y += 44;

    const cols = [
      { k: 'day', t: 'اليوم', w: 130, a: 'right' },
      { k: 'kind', t: 'نوع اليوم', w: 210, a: 'right' },
      { k: 'from', t: 'من', w: 110, a: 'right' },
      { k: 'to', t: 'إلى', w: 110, a: 'right' },
      { k: 'site', t: 'الموقع', w: 300, a: 'right' },
      { k: 'bonus', t: 'حوافز', w: 170, a: 'right' },
      { k: 'extra', t: 'إضافي', w: 150, a: 'right' },
      { k: 'notes', t: 'ملاحظات', w: 0, a: 'right' },
    ];
    const usedW = cols.reduce((s, c) => s + c.w, 0);
    cols[cols.length - 1].w = W - pad * 2 - usedW;
    const xs = [];
    let x = W - pad;
    cols.forEach((c) => { xs.push(x); x -= c.w; });

    ctx.fillStyle = '#eef2f8';
    ctx.fillRect(pad, y - 34, W - pad * 2, 48);
    ctx.fillStyle = IMG_BLUE;
    ctx.font = '800 25px ' + IMG_FONT;
    cols.forEach((c, i) => { ctx.textAlign = c.a; ctx.fillText(c.t, xs[i], y); });
    y += 40;

    if (!days.length) {
      ctx.fillStyle = IMG_MUTED;
      ctx.font = '600 28px ' + IMG_FONT;
      ctx.textAlign = 'right';
      ctx.fillText('مفيش أيام مسجلة في الشهر ده.', W - pad, y + 30);
      y += 70;
    }
    days.forEach((r) => {
      const p = payloadOf(r);
      const dd = String(r.date || '').slice(8, 10);
      const bonus = p.bonus === 'yes' ? ('حافز ' + toAr(p.bonusNum || '')) : '';
      const travel = p.travel === 'yes' ? (' سفر ' + toAr(p.travelNum || '')) : '';
      const extra = p.extra === 'yes' ? (toAr(p.extraNum || '') + (p.extraWhy ? ' · ' + p.extraWhy : '')) : '';
      const vals = [
        toAr(parseInt(dd, 10)) + ' ' + (TS_DAYS_AR[new Date(String(r.date).slice(0, 4), +String(r.date).slice(5, 7) - 1, +dd).getDay()] || ''),
        TS_KINDS[p.kind] || '',
        p.from || '', p.to || '',
        p.site || (p.course || ''),
        (bonus + travel).trim(),
        extra,
        p.notes || '',
      ];
      ctx.fillStyle = IMG_INK;
      ctx.font = '600 24px ' + IMG_FONT;
      cols.forEach((c, i) => {
        ctx.textAlign = c.a;
        let txt = vals[i];
        const maxW = c.w - 18;
        if (ctx.measureText(txt).width > maxW) {
          while (txt.length > 1 && ctx.measureText(txt + '…').width > maxW) txt = txt.slice(0, -1);
          txt += '…';
        }
        ctx.fillText(txt, xs[i], y);
      });
      y += 26;
      ctx.strokeStyle = IMG_LINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(W - pad, y);
      ctx.stroke();
      y += 30;
    });

    y += 14;
    ctx.textAlign = 'right';
    ctx.fillStyle = IMG_BLUE;
    ctx.font = '800 28px ' + IMG_FONT;
    ctx.fillText('إجمالي الساعات: ' + toAr(Math.round(totalH * 10) / 10) + ' ساعة  ·  إجمالي الحوافز: ' +
      money(totalBonusMoney) + ' جنيه  ·  إجمالي بدل السفر: ' + money(totalTravelMoney) + ' جنيه', W - pad, y + 10);
    cvFooter(ctx, W, H);
    return cv;
  }

  function canvasToBlob(cv) {
    return new Promise((res) => {
      cv.toBlob((b) => res(b), 'image/png', 0.95);
    });
  }
  function downloadBlob(blob, name) {
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
    } catch (e) { toast('مش قادر أحفظ الصورة'); }
  }
  async function shareImage(blob, name, title) {
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: title || 'ابتكار' });
        return true;
      } catch (e) {
        if (e && e.name === 'AbortError') return true;
      }
    }
    downloadBlob(blob, name);
    toast('اتحمّلت الصورة — ابعتها من واتساب');
    return false;
  }

  function recordShareText(r) {
    const p = r.payload || {};
    const lines = ['ابتكار — ' + (KIND_LABEL[r.kind] || ''), r.title || ''];
    if (r.date) lines.push('التاريخ: ' + fmtDate(r.date));
    if (r.kind === 'survey') {
      const f = p.f || {};
      GROUPS.forEach((g) => {
        g[1].forEach((k) => {
          const v = f[k];
          if (v === undefined || v === null || String(v).trim() === '') return;
          const lab = (FIELDS.find((x) => x[0] === k) || [k, k])[1];
          lines.push(lab + ': ' + v);
        });
      });
    } else if (r.kind === 'timesheet') {
      if (p.days) {
        const nums = Object.keys(p.days).map(Number).sort((a, b) => a - b);
        nums.forEach((n) => {
          const d = p.days[n] || {};
          lines.push(n + ': ' + (TS_KINDS[d.kind] || '') + (d.site ? ' — ' + d.site : ''));
        });
      } else {
        lines.push('نوع اليوم: ' + (TS_KINDS[p.kind] || ''));
        if (p.site) lines.push('الموقع: ' + p.site);
        if (p.gov) lines.push('المدينة: ' + p.gov);
        if (p.from && p.to) lines.push('الساعات: ' + p.from + ' - ' + p.to);
        if (p.course) lines.push('الكورس: ' + p.course);
        if (p.bonus === 'yes') lines.push('حافز إنتاج: ' + toAr(p.bonusNum || ''));
        if (p.travel === 'yes') lines.push('بدل سفر: ' + toAr(p.travelNum || ''));
        if (p.extra === 'yes') lines.push('يوم إضافي: ' + (Number(p.extraNum || 0) > 1 ? toAr(p.extraNum) + ' أيام' : 'يوم') + (p.extraWhy ? ' · ' + p.extraWhy : ''));
      }
    } else if (r.kind === 'custody') {
      if (p.ibt) lines.push('IBT-Code: ' + p.ibt);
      if (p.site) lines.push('Site ID: ' + p.site);
      if (p.coord) lines.push('الكوردينيتور: ' + p.coord);
      (Array.isArray(p.items) ? p.items : []).forEach((it) => {
        if (it && (Number(it.amount) || it.note)) lines.push('• ' + cuItemName(it.name) + ': ' + money(it.amount) + (it.note ? ' — ' + it.note : ''));
      });
      lines.push('الإجمالي: ' + money(p.total));
    } else if (r.kind === 'handover') {
      if (p.site) lines.push('رقم الموقع: ' + p.site);
      if (p.coord) lines.push('الكوردينيتور: ' + p.coord);
      const ph = Array.isArray(p.photos) ? p.photos.length : 0;
      if (ph) lines.push('الصور: ' + toAr(ph));
    }
    if (p.notes) lines.push('ملاحظات: ' + p.notes);
    lines.push('by Mohamed Farag — 01027754700');
    return lines.filter((x) => String(x).trim() !== '').join('\n');
  }

  async function shareDistPlan(id, mode) {
    try {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const p = payloadOf(d.record);
      const cv = mode === 'summary'
        ? await RootExport.distSummaryCanvas(p)
        : await RootExport.distPlanCanvas(p);
      const blob = await canvasToBlob(cv);
      if (!blob) { toast('مش قادر أجهّز الصورة'); return; }
      const base = mode === 'summary' ? 'ملخص-التوزيع-' : 'خطة-توزيع-';
      await shareImage(blob, base + String(d.record.date || '') + '.png', mode === 'summary' ? 'ملخص التوزيع' : 'خطة توزيع العمل');
    } catch (e) { toast(e.message || 'مش قادر أجهّز الصورة'); }
  }
  async function shareRecord(id) {
    try {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const r = d.record;
      /* السيرفي بيتشارك كملف مضغوط (تقرير + صور) — مش صورة */
      if (r && r.kind === 'survey') { await shareRecordZip(id); return; }
      let blob = null;
      try {
        let cv = null;
        /* الاسم والرقم الوظيفي على الورقة = صاحب السجل (الفني)، مش اللي فاتح التطبيق ولا الكوردينيتور */
        const ownerOf = (rec) => {
          const pp = payloadOf(rec) || {};
          return {
            name: String(pp.tech_name || rec.by_name || ''),
            empno: String(pp.tech_empno || rec.by_empno || ''),
          };
        };
        if (r.kind === 'timesheet' && r.date) {
          /* v148: لو بيشارك ورقة حد تاني (أدمن/مدير) بيجيب الكل ويصفّي على صاحب السجل */
          const ow0 = ownerOf(r);
          const ownSheet = !ow0.empno || !state.user || String(ow0.empno) === String(state.user.empno || '');
          const d2 = await api('/api/records?kind=timesheet&scope=' + (ownSheet ? 'mine' : 'all'));
          RootExport.setRecords(d2.records || []);
          const ow = ownerOf(r);
          RootExport.setProfileName(ow.name, ow.empno);
          try { cv = await RootExport.tsFormCanvas(String(r.date).slice(0, 7), {}); }
          finally { RootExport.setProfileName('', ''); }
        } else if (r.kind === 'distribution') {
          cv = await RootExport.distPlanCanvas(payloadOf(r));
        } else if (r.kind === 'custody') {
          const cu = payloadOf(r);
          const ow = ownerOf(r);
          RootExport.setProfileName(ow.name, ow.empno);
          try { cv = await RootExport.cuFormCanvas(cu); }
          finally { RootExport.setProfileName('', ''); }
        } else {
          cv = await recordCanvas(r);
        }
        blob = await canvasToBlob(cv);
      } catch (e) { blob = null; }
      if (blob) {
        const name = 'ابتكار-' + (r.date || todayISO()) + '.png';
        await shareImage(blob, name, r.title || 'ابتكار');
        return;
      }
      const text = recordShareText(r);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        toast('اتنسخ نص السجل — الصقه في أي مكان');
        return;
      }
      toast('مش قادر أعمل الصورة');
    } catch (e) { toast(e.message || 'مش قادر أشارك السجل'); }
  }

  function prevMonthOf(month) {
    const p = String(month || '').split('-');
    let y = parseInt(p[0], 10), m = parseInt(p[1], 10) - 1;
    if (m < 1) { m = 12; y -= 1; }
    return y + '-' + String(m).padStart(2, '0');
  }
  function nextMonthOf(month) {
    const p = String(month || '').split('-');
    let y = parseInt(p[0], 10), m = parseInt(p[1], 10) + 1;
    if (m > 12) { m = 1; y += 1; }
    return y + '-' + String(m).padStart(2, '0');
  }
  function monthTotals(month, records) {
    const out = { bonusCount: 0, travelDays: 0, extraDays: 0, leaveDays: 0, days: 0, bonusMoney: 0, travelMoney: 0 };
    /* يوم واحد بيتحسب مرة واحدة — التكرار في نفس التاريخ ما يضاعفش الحافز ولا البدل */
    dedupeDays((records || []).filter((r) => r && r.kind === 'timesheet')).forEach((r) => {
      if (r.kind !== 'timesheet') return;
      if (String(r.date || '').slice(0, 7) !== month) return;
      const p = payloadOf(r);
      out.days++;
      const k = p.kind || 'work';
      if (k === 'off_unpaid') { out.leaveDays++; return; }
      if (k !== 'work') return;
      if (p.bonus === 'yes') out.bonusCount += Number(p.bonusNum || 0) || 0;
      if (p.travel === 'yes') out.travelDays += Number(p.travelNum || 0) || 0;
      if (p.extra === 'yes') out.extraDays += Number(p.extraNum || 0) || 0;
      out.bonusMoney += tsBonusAmount(p, r.date);
      out.travelMoney += tsTravelAmount(p, r.date);
    });
    return out;
  }
  function paintExpected(month, records) {
    const box = $('#moExpected');
    if (!box) return;
    const base = Number(salaryAt(String(month || '') + '-28') || (state.user && state.user.salary) || 0);
    const rates = (window.__tsRates ? window.__tsRates() : { bonus: 70, travel: 150 });
    const prev = prevMonthOf(month);
    const prevPrev = prevMonthOf(prev);
    const cur = monthTotals(month, records);
    const a = monthTotals(prev, records);
    const b = monthTotals(prevPrev, records);
    const deduct = base ? Math.round(cur.leaveDays * base / 30) : 0;
    const day5 = Math.max(0, base - deduct);
    /* اليوم الإضافي بيتدفع مع الحوافز يوم ٢٠ بقيمة الأساسي ÷ ٣٠ */
    const extraDayPay = base ? Math.round((base / 26) * 100) / 100 : 0;
    const day20 = Math.round(a.bonusMoney + b.travelMoney + a.extraDays * extraDayPay);
    const rows = [];
    rows.push('<div class="kv"><span class="k">يوم ٥ (الأساسي)</span><span class="v">' +
      (base ? money(day5) + ' جنيه' : 'حدد راتبك الأساسي من الإعدادات') + '</span></div>');
    rows.push('<div class="kv"><span class="k">يوم ٢٠ (حافز إنتاج وبدلات)</span><span class="v">' + money(day20) + ' جنيه</span></div>');
    const bits = [];
    if (base && cur.leaveDays) bits.push('خصم ' + toAr(cur.leaveDays) + ' يوم إجازة من الراتب (' + money(deduct) + ' جنيه)');
    bits.push('حافز إنتاج ' + tsMonthName(prev) + ': ' + toAr(a.bonusCount) + (Math.round(a.bonusCount * rates.bonus) === Math.round(a.bonusMoney) ? ' × ' + money(rates.bonus) : '') + ' = ' + money(a.bonusMoney) + ' جنيه');
    bits.push('بدلات ' + tsMonthName(prevPrev) + ': ' + toAr(b.travelDays) + ' يوم' + (Math.round(b.travelDays * rates.travel) === Math.round(b.travelMoney) ? ' × ' + money(rates.travel) : '') + ' = ' + money(b.travelMoney) + ' جنيه');
    if (a.extraDays) bits.push('أيام إضافي ' + tsMonthName(prev) + ': ' + toAr(a.extraDays) + (extraDayPay ? (' × ' + money(extraDayPay) + ' = ' + money(a.extraDays * extraDayPay) + ' جنيه') : ' يوم'));
    box.innerHTML = '<h3>الدفعة اللي جاية يوم ٢٠ <span class="hint" style="font-weight:400">(تقديري — مش جزء من الفورمة المطبوعة)</span></h3>' +
      rows.join('') + '<div class="hint" style="margin-top:8px">تفاصيل الدفعة: ' + bits.join(' · ') + '</div>';
  }

  async function openMonthView(month) {
    state.tsMonthView = month;
    state.mode = 'month';
    setRoute('month/' + month);
    show('scr-home');
    await renderMonthView();
  }
  async function renderMonthView() {
    const month = state.tsMonthView || todayISO().slice(0, 7);
    const body = $('#hmBody');
    $('#hmName').textContent = state.user ? (state.user.name || state.user.username) : '';
    $('#hmRole').textContent = state.user ? (ROLE_LABEL[state.user.role] || '') : '';
    body.innerHTML =
      '<div class="row" style="gap:8px;align-items:center;margin-bottom:10px">' +
        '<button class="btn btn-sm btn-ghost" id="moBack">‹ الشهور</button>' +
        '<b style="flex:1;text-align:center;font-size:16px;color:var(--blue-d)">تايم شيت ' + esc(tsMonthName(month)) + '</b>' +
      '</div>' +
      '<div class="sheet" style="padding:8px"><div id="moImg" class="hint" style="text-align:center;padding:20px">بيجهّز صورة الشيت…</div></div>' +
      '<div class="sheet" id="moExpected" style="text-align:right"><h3>الدفعة اللي جاية يوم ٢٠</h3><div class="hint">بيتحسب…</div></div>' +
      '<div class="row" style="gap:8px;margin:0 0 12px">' +
        '<button class="btn btn-primary" id="moShare" style="flex:1">شير الشهر</button>' +
        '<button class="btn btn-soft" id="moExport" style="flex:1">تصدير</button>' +
      '</div>' +
      '<div class="row" style="gap:8px;margin:0 0 12px">' +
        '<button class="btn btn-soft" id="moSummary" style="flex:1">الملخص الشهري</button>' +
      '</div>' +
      '<div class="alert-card" style="text-align:right"><b>أيام الشهر (للتعديل)</b></div>' +
      '<div class="list" id="moDays"><div class="empty">بيحمّل…</div></div>';
    $('#moBack').onclick = () => { state.mode = 'list'; setRoute('list/timesheet'); renderHome(); loadRecords(); };
    let blob = null;
    const doShare = async () => {
      if (!blob) { toast('الصورة لسه بتتجهز'); return; }
      await shareImage(blob, 'تايم-شيت-' + month + '.png', 'تايم شيت ' + tsMonthName(month));
    };
    $('#moShare').onclick = doShare;
    const smBtn = $('#moSummary');
    if (smBtn) smBtn.onclick = () => openSummary(month);
    $('#moExport').onclick = () => {
      if (!blob) { toast('الصورة لسه بتتججهز'); return; }
      downloadBlob(blob, 'تايم-شيت-' + month + '.png');
      toast('اتحمّلت صورة الشهر');
    };
    try {
      /* v148: ورقة الشهر بتتبني من سجلات صاحب الحساب بس */
      const all = await tsMineRecords();
      const mine = dedupeDays(all.filter((r) => String(r.date || '').slice(0, 7) === month));
      RootExport.setRecords(all);
      const cv = await RootExport.tsFormCanvas(month, {});
      blob = await canvasToBlob(cv);
      const img = $('#moImg');
      if (img && img.parentNode) {
        const ni = document.createElement('img');
        ni.id = 'moImg';
        ni.alt = 'تايم شيت';
        ni.style.cssText = 'width:100%;height:auto;border-radius:10px';
        ni.src = cv.toDataURL('image/png');
        img.parentNode.replaceChild(ni, img);
      }
      const box = $('#moDays');
      if (setHTML(box, mine.length ? mine.map(recordCardHTML).join('') : '<div class="empty">مفيش أيام مسجلة في الشهر ده.</div>')) bindRecordActions();
      paintExpected(month, all);
    } catch (e) {
      const box = $('#moDays');
      if (box) box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }

  async function exportMonth() {
    const month = (state.tsExportMonth || todayISO().slice(0, 7));
    try {
      RootExport.setRecords(await tsMineRecords());
      const cv = await RootExport.tsFormCanvas(month, {});
      const blob = await canvasToBlob(cv);
      if (!blob) { toast('مش قادر أعمل الصورة'); return; }
      await shareImage(blob, 'تايم-شيت-' + month + '.png', 'تايم شيت ' + tsMonthName(month));
    } catch (e) { toast(e.message || 'مش قادر أعمل صورة الشهر'); }
  }

  /* ---------- سجل جديد ---------- */
  function todayISO() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function thisMonth() { return todayISO().slice(0, 7); }

  /* المسؤول والمدير بيعملوا كل أنواع السجلات */
  function isBossRole() { const r = state.user ? state.user.role : ''; return r === 'admin' || r === 'manager'; }
  function allowedKinds() {
    const r = state.user ? state.user.role : 'coordinator';
    /* خطة التوزيع للمسؤول بس دلوقتي */
    /* v146: التسليم بقى مفتوح زي باقي الأنواع */
    if (state.user && state.user.role === 'admin') return ['survey', 'timesheet', 'custody', 'distribution', 'handover'];
    /* v152: السائق بيسجل تايم شيت وتسوية عهدة بس — ممنوع عليه سيرفي أو تسليم موقع */
    if (state.user && state.user.role === 'driver') return ['timesheet', 'custody'];
    /* كوردينيتور ممنوح له إدارة خطة التوزيع */
    if (r === 'coordinator' && (state.grants || []).includes('distribution')) return ['survey', 'timesheet', 'custody', 'distribution', 'handover'];
    if (isBossRole()) return ['survey', 'timesheet', 'custody', 'handover'];
    /* كل حساب بيسجّل لنفسه في الأقسام — الاطلاع على شغل الناس بالصلاحيات */
    return ['survey', 'timesheet', 'custody', 'handover'];
  }
  const SOON_KINDS = {};
  const TS_REMIND_KEY = 'srv2.tsremind';
  const TS_DAYS_AR = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function tsPad(n) { return String(n).padStart(2, '0'); }
  function tsMonthName(m) { const p = String(m || '').split('-'); return ((MONTHS_AR[+p[1] - 1] || '') + ' ' + p[0]).trim(); }
  function tsWeekdayAr(iso) {
    const p = String(iso).split('-');
    const d = new Date(+p[0], +p[1] - 1, +p[2]);
    return TS_DAYS_AR[d.getDay()] || '';
  }
  function tsMissingDays(month, recorded) {
    const today = todayISO();
    const isCur = month === today.slice(0, 7);
    const last = isCur ? +today.slice(8, 10) : new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate();
    const out = [];
    for (let d = 1; d <= last; d++) {
      const iso = month + '-' + tsPad(d);
      if (recorded.has(iso)) continue;
      if (tsWeekdayAr(iso) === 'الجمعة') continue;
      out.push(d);
    }
    return out;
  }
  async function loadTsStatus() {
    try {
      const recs = await tsMineRecords();
      const set = new Set((recs || []).map((r) => r.date).filter(Boolean));
      const m = todayISO().slice(0, 7);
      state.tsMiss = { month: m, days: tsMissingDays(m, set), today: set.has(todayISO()) };
      return state.tsMiss;
    } catch (e) { state.tsMiss = null; return null; }
  }
  function tsHintText(st) {
    if (!st) return '';
    const name = tsMonthName(st.month).split(' ')[0];
    if (!st.days.length) return 'كل أيام ' + name + ' مسجلة ✓';
    return 'فاضل ' + toAr(st.days.length) + ' يوم مش مسجل في ' + name + ' (من غير الجمعة).';
  }
  const TS_REMIND_NEXT = 'srv2:tsremindNext';
  function tsRemindBase(now) {
    const b = new Date(now);
    b.setHours(16, 0, 0, 0);
    return b.getTime();
  }
  function tsRemindNextAt(now) {
    const base = tsRemindBase(now);
    if (now < base) return base;
    const slot = Math.floor((now - base) / (2 * 3600 * 1000)) + 1;
    return base + slot * 2 * 3600 * 1000;
  }
  function tsRemindSetNext(ts) {
    try { localStorage.setItem(TS_REMIND_NEXT, String(ts || 0)); } catch (e) { /* تجاهل */ }
  }
  function tsRemindGetNext() {
    try { return Number(localStorage.getItem(TS_REMIND_NEXT) || 0) || 0; } catch (e) { return 0; }
  }
  function tsRemindCheck() {
    if (!state.user) return;
    const now = Date.now();
    const base = tsRemindBase(now);
    if (now < base) return;
    if (now < tsRemindGetNext()) return;
    const iso = todayISO();
    loadTsStatus().then((st) => {
      try { window.__remindDbg = { st: !!st, today: !!(st && st.today), days: (st && st.days) ? st.days.length : -1, now: now }; } catch (e0) {}
      if (!st || st.today) { tsRemindSetNext(0); return; }
      if ($('#tsRemind')) return;
      tsRemindSetNext(tsRemindNextAt(now));
      const month = st.month;
      const todayNum = +todayISO().slice(8, 10);
      const nums = (st.days || []).slice().sort((a, b) => a - b);
      if (nums.indexOf(todayNum) < 0) { nums.push(todayNum); nums.sort((a, b) => a - b); }
      const isoOf = (n) => month + '-' + String(n).padStart(2, '0');
      const oldest = isoOf(nums[0]);
      const mName = tsMonthName(month).split(' ')[0];
      let line;
      if (nums.length === 1) {
        line = 'النهارده ' + toAr(nums[0]) + ' ' + mName + ' ومش مسجل في التايم شيت. سجّله عشان ما يضيعش.';
      } else {
        const shown = nums.slice(0, 7).map((n) => toAr(n));
        const list = shown.slice(0, -1).join(' و') + ' و' + shown[shown.length - 1];
        line = 'فاضل ' + toAr(nums.length) + ' يوم في ' + mName + ': ' + list +
          (nums.length > 7 ? ' وغيرهم' : '') + '. ابدأ بالأقدم عشان يتقفلوا.';
      }
      const el = document.createElement('div');
      el.id = 'tsRemind';
      el.className = 'picker';
      el.innerHTML = '<div class="picker-box">' +
        '<h3>تذكير التايم شيت</h3>' +
        '<p class="hint" style="margin:0 4px 12px;font-size:14px">' + line + '</p>' +
        '<button class="btn btn-primary btn-wide" data-remind="go">' +
          (nums.length > 1 ? 'سجّل ' + toAr(nums[0]) + ' ' + mName : 'سجّل النهارده') + '</button>' +
        '<button class="btn btn-ghost btn-wide" data-remind="later">بعدين</button>' +
        '</div>';
      document.body.appendChild(el);
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest ? ev.target.closest('[data-remind]') : null;
        if (!b) return;
        const what = b.getAttribute('data-remind');
        el.remove();
        if (what === 'go') {
          openNew('timesheet');
          setTimeout(() => {
            const d = $('#nwDate');
            if (d) { setDateVal(d, oldest); d.dispatchEvent(new Event('change')); }
          }, 500);
        } else tsRemindSetNext(tsRemindNextAt(Date.now()));
      });
    });
  }
  function tsRemindStart() {
    try { window.__tsCheck = tsRemindCheck; } catch (e) { /* تجاهل */ }
    try { tsRemindCheck(); } catch (e) { /* تجاهل */ }
    try { setInterval(tsRemindCheck, 60000); } catch (e) { /* تجاهل */ }
  }

  const inpStyle = 'min-height:44px;border:1.5px solid var(--line);border-radius:10px;padding:0 10px;min-width:0';
  const TS_NUMS = ['0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5'];
  const TS_WHY = ['تطبيق', 'بونص', 'عمل في إجازة رسمية', 'نزلة'];
  const RATES = {
    get bonus() { try { return Number(window.__tsRates ? window.__tsRates().bonus : 70); } catch (e) { return 70; } },
    get travel() { try { return Number(window.__tsRates ? window.__tsRates().travel : 150); } catch (e) { return 150; } },
  };
  const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  function toAr(n) { return String(n).replace(/[0-9]/g, (d) => AR_DIGITS[+d]); }
  function taStyle() { return 'width:100%;' + inpStyle + ';height:auto;padding:10px;font-family:inherit;text-align:center;direction:rtl'; }

  /* ===== خانة تاريخ ثابتة الشكل على أي جهاز (مش native date) ===== */
  const DATE_PH = 'يوم/شهر/سنة';
  function pad2(v) { const n = String(v); return n.length < 2 ? '0' + n : n; }
  function arToEnDigits(t) {
    return String(t == null ? '' : t).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  }
  function isoToDisp(iso) {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(iso || '').trim());
    return m ? (pad2(m[3]) + '/' + pad2(m[2]) + '/' + m[1]) : '';
  }
  function parseDispDate(txt) {
    const s = arToEnDigits(txt).replace(/\s+/g, '').trim();
    if (!s) return '';
    let m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(s);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return y + '-' + pad2(mo) + '-' + pad2(d);
      return '';
    }
    m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/.exec(s);
    if (m) {
      let y = Number(m[3]);
      if (y < 100) y += 2000;
      const d = Number(m[1]), mo = Number(m[2]);
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return y + '-' + pad2(mo) + '-' + pad2(d);
    }
    return '';
  }
  /* حقل تاريخ أصلي بتاع المتصفح: مفيش أي جافاسكريبت بيفتح المنتقي ولا بيعيد فتحه، والقيمة بتتقري من الحقل نفسه */
  function dateInputHTML(id, iso, style, attrs) {
    return '<input id="' + id + '" type="date" value="' + esc(String(iso || '').slice(0, 10)) + '" dir="ltr" autocomplete="off"' +
      ' style="text-align:center;direction:ltr;font-variant-numeric:tabular-nums;' + (style || '') + '"' + (attrs ? ' ' + attrs : '') + '>';
  }
  function dateEl(sel) { return (typeof sel === 'string') ? $(sel) : sel; }
  function dateVal(sel) {
    const el = dateEl(sel);
    if (!el) return '';
    const raw = String(el.value || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = parseDispDate(raw);
    if (parsed) return parsed;
    return String(el.getAttribute('data-iso') || '');
  }
  function setDateVal(sel, iso) {
    const el = dateEl(sel);
    if (!el) return;
    el.value = String(iso || '').slice(0, 10);
    el.setAttribute('data-iso', iso || '');
    el.style.borderColor = '';
  }
  /* اتشال: منتقي التاريخ بقى حقل التاريخ الأصلي بتاع المتصفح — مفيش فتح/إعادة فتح بالجافاسكريبت */
  function bindDateFields(root) {
    (root || document).querySelectorAll('input[data-datefield]').forEach((el) => {
      if (el._dateBound) return;
      if (String(el.type || '').toLowerCase() === 'date') return;
      el._dateBound = true;
      const fix = () => {
        const raw = String(el.value || '').trim();
        if (!raw) { el.setAttribute('data-iso', ''); el.style.borderColor = ''; return; }
        const p = parseDispDate(raw);
        if (p) { el.value = isoToDisp(p); el.setAttribute('data-iso', p); el.style.borderColor = ''; }
        else { el.style.borderColor = '#ef4444'; }
      };
      el.addEventListener('input', fix);
      el.addEventListener('change', fix);
      el.addEventListener('blur', fix);
    });
  }
  function dateField(value, hint) {
    return '<div class="field"><label>التاريخ</label>' +
      '<div class="row" style="gap:8px;align-items:center">' +
        dateInputHTML('nwDate', value, 'flex:1;' + inpStyle) +
        '<button class="btn btn-sm btn-soft" id="nwToday" type="button">اليوم</button>' +
      '</div><div class="hint" id="nwDateHint">' + esc(hint || '') + '</div></div>';
  }
  function bindToday() {
    bindDateFields(document);
    const b = $('#nwToday');
    if (b) b.onclick = () => { setDateVal('#nwDate', todayISO()); const d = $('#nwDate'); if (d) d.dispatchEvent(new Event('change')); };
    const nd = $('#nwDate');
    /* هاندلر خطة التوزيع بيتعلق بس على فورمة التوزيع — قبل كده كان بيتعلق على أي فورم فيه نفس الخانة (تايم شيت وغيره) */
    if (nd && !nd._boundDist && (state.newKind === 'distribution' || $('#distTeams'))) {
      nd._boundDist = true;
      nd.onchange = async () => {
        state.distDate = dateVal(nd) || todayISO();
        state.distAffected = [];
        await loadDistPeople(state.distDate);
        computeDistAffected();
        paintDistTeams();
        const host = $('#distPeopleBannerHost');
        if (host) host.innerHTML = distPeopleBanner() + distAffectedBanner();
        bindDistPeopleHandlers();
        refreshDistSaveState();
      };
    }
  }

  /* ---------- سجل جديد: نفس فورمات النسخة القديمة ---------- */
  async function askEmpno(force) {
    if (state.user.empno && !force) return;
    if ($('#empnoAsk')) return;
    const el = document.createElement('div');
    el.id = 'empnoAsk';
    el.className = 'picker';
    el.innerHTML = '<div class="picker-box">' +
      '<h3>الرقم الوظيفي</h3>' +
      '<p class="hint" style="margin:0 4px 10px;font-size:14px">اكتب رقمك الوظيفي عشان يظهر في تايم شيت وفورمة تسوية العهدة.</p>' +
      '<div class="field"><input id="empnoInput" inputmode="numeric" maxlength="30" placeholder="مثال: 1024" value="' + esc(state.user.empno || '') + '" style="width:100%"></div>' +
      '<button class="btn btn-primary btn-wide" data-emp="save">حفظ</button>' +
      '<button class="btn btn-ghost btn-wide" data-emp="later">بعدين</button>' +
      '</div>';
    document.body.appendChild(el);
    el.addEventListener('click', async (ev) => {
      const b = ev.target.closest ? ev.target.closest('[data-emp]') : null;
      if (!b) return;
      const what = b.getAttribute('data-emp');
      if (what === 'save') {
        const v = ($('#empnoInput') || {}).value || '';
        try {
          const d = await api('/api/me', { method: 'PATCH', body: { empno: v.trim() } });
          if (d && d.user) { state.user.empno = d.user.empno; }
          toast('اتحفظ الرقم الوظيفي');
        } catch (e) { toast(e.message || 'مش قادر أحفظ'); }
      }
      el.remove();
      renderNew();
    });
  }

  function openNew(kind) {
    const kinds = allowedKinds();
    state.newKind = kinds.includes(kind) ? kind : kinds[0];
    state.newPhotos = [];
    state.newAudio = null;
    state.editId = null;
    state.editRec = null;
    state.distTeams = null;
    state.distDelivery = null;
    state.distStatuses = [];
    state.distDate = todayISO();
    setRoute('new/' + state.newKind);
    show('scr-new');
    renderNew();
  }

  const SAVE_LABEL = { survey: 'حفظ', timesheet: 'حفظ اليوم', custody: 'حفظ التسوية', distribution: 'حفظ خطة اليوم', handover: 'حفظ' };

  function renderNew() {
    const k = state.newKind;
    $('#nwSub').textContent = (state.editRec ? 'تعديل · ' : '') + (KIND_LABEL[k] || '');
    let html = '';
    if (k === 'survey') html = surveyFormHTML();
    else if (k === 'timesheet') html = tsFormHTML();
    else if (k === 'custody') html = custodyFormHTML();
    else if (k === 'distribution') html = distFormHTML();
    else html = handoverFormHTML();
    if (!state.user.empno) {
      html = '<div class="sheet" id="empnoCard"><h3>الرقم الوظيفي</h3>' +
        '<div class="field"><label>رقمك الوظيفي</label><input id="empnoInput" inputmode="numeric" maxlength="30" placeholder="مثال: 1024" value="' + esc(state.user.empno || '') + '"></div>' +
        '<button class="btn btn-soft btn-wide" id="empnoSave">حفظ الرقم الوظيفي</button>' +
        '<div class="hint" style="margin-top:6px">الرقم بيظهر في تايم شيت وفورمة تسوية العهدة.</div></div>' + html;
    }
    html += '<div class="sec" style="padding:0 14px 24px">' +
      '<button class="btn btn-primary btn-wide" id="nwSave">' + esc(SAVE_LABEL[k] || 'حفظ') + '</button>' +
      (k === 'survey' ? '<button class="btn btn-soft btn-wide" id="nwSaveNum" style="margin-top:8px">ترقيم وحفظ</button>' : '') +
      (k === 'survey' ? '<button class="btn btn-ghost btn-wide" id="nwExport" style="margin-top:8px">تصدير ملف السيرفي</button>' : '') +
      '<div class="msg" id="nwMsg"></div></div>';
    setHTML($('#nwBody'), html);
    if (k === 'survey') bindSurveyForm();
    if (k === 'handover') bindSurveyForm();  /* v146: نفس أدوات الصور */
    if (k === 'timesheet') bindTsForm();
    if (k === 'custody') bindCustodyForm();
    if (k === 'distribution') bindDistForm();
    try { mountVoice(); } catch (e) { /* تجاهل */ }
    const empSave = $('#empnoSave');
    if (empSave) {
      empSave.onclick = async () => {
        const v = (($('#empnoInput') || {}).value || '').trim();
        try {
          const d = await api('/api/me', { method: 'PATCH', body: { empno: v } });
          if (d && d.user) state.user.empno = d.user.empno;
          toast('اتحفظ الرقم الوظيفي');
          renderNew();
        } catch (e) { toast(e.message || 'مش قادر أحفظ'); }
      };
    }
    $('#nwSave').onclick = saveNew;
    const sn = $('#nwSaveNum');
    if (sn) sn.onclick = () => {
      /* «ترقيم وحفظ»: بيطبع رقم كل صورة جوه الصورة نفسها وبعدها يحفظ */
      state.numOnSave = true;
      const p = saveNew();
      p.finally(() => { state.numOnSave = false; });
    };
    const ex = $('#nwExport');
    if (ex) ex.onclick = exportSurveyFile;
    if (state.editRec) fillForm(state.editRec);
  }

  function fillForm(r) {
    const p = r.payload || {};
    const set = (sel, v) => { const el = $(sel); if (el && v !== undefined && v !== null) el.value = String(v); };
    setDateVal('#nwDate', p.date || r.date);
    set('#nwNotes', p.notes || '');
    if (r.kind === 'distribution') {
      state.distDate = p.date || r.date || todayISO();
      state.distTeams = (Array.isArray(p.teams) && p.teams.length ? p.teams : [distNewTeam(1)]).map((t, i) => ({
        team_no: t.team_no || String(i + 1), operator: t.operator || DIST_DEFAULT_VALUES.operator,
        company: t.company || DIST_DEFAULT_VALUES.company, project: t.project || DIST_DEFAULT_VALUES.project,
        site: t.site === '-' ? '' : (t.site || ''), work: t.work === '-' ? '' : (t.work || ''),
        gov: t.gov === '-' ? '' : (t.gov || ''), city: t.city === '-' ? '' : (t.city || ''),
        safety: t.safety || DIST_DEFAULT_VALUES.safety, members: Array.isArray(t.members) ? t.members : [],
        driver: t.driver === '-' ? '' : (t.driver || ''), plate: t.plate === '-' ? '' : (t.plate || ''),
        tools: t.tools || DIST_DEFAULT_VALUES.tools, install_time: t.install_time === '-' ? '' : (t.install_time || ''),
        coord: t.coord === '-' ? '' : (t.coord || ''),
        dayTeam: Number(t.dayTeam) || 0, manual: Array.isArray(t.manual) ? t.manual : [],
        move: (t.move && typeof t.move === 'object') ? Object.assign({}, t.move) : null,
      }));
      const dv = p.delivery || {};
      state.distDelivery = { car: dv.car === '-' ? '' : (dv.car || ''), driver: dv.driver === '-' ? '' : (dv.driver || '') };
      state.distMove = (p.move && typeof p.move === 'object') ? Object.assign({}, p.move) : null;
      state.distStatuses = (Array.isArray(p.statuses) ? p.statuses : []).map((x) => ({ name: String(x.name || ''), status: String(x.status || '') })).filter((x) => x.name);
      paintDistTeams();
      paintStatusList();
      return;
    }
    if (r.kind === 'survey') {
      const f = p.f || {};
      $$('#nwBody [data-f]').forEach((inp) => { const k = inp.getAttribute('data-f'); if (f[k] !== undefined && f[k] !== null) inp.value = f[k]; });
      state.newPhotos = (Array.isArray(p.photos) ? p.photos : []).map((ph) => ({ src: typeof ph === 'string' ? ph : (ph && ph.src) || '' })).filter((x) => x.src);
      state.newAudio = p.noteAudio ? { dataUrl: String(p.noteAudio), ms: Number(p.noteAudioMs || 0) } : null;
      paintPhotos();
    } else if (r.kind === 'timesheet') {
      set('#nwKind', p.kind || 'work');
      set('#nwSite', p.site); set('#nwGov', p.gov);
      set('#nwFrom', p.from || '09:00'); set('#nwTo', p.to || '17:00');
      set('#nwCourse', p.course);
      set('#nwBonus', p.bonus === 'yes' ? 'yes' : '');
      set('#nwBonusNum', p.bonusNum || '1');
      set('#nwTravel', p.travel === 'yes' ? 'yes' : '');
      set('#nwTravelNum', p.travelNum || '1');
      set('#nwTravelAmt', (p.travelAmt === undefined || p.travelAmt === null || p.travelAmt === '') ? '' : String(p.travelAmt));
      set('#nwExtra', p.extra === 'yes' ? 'yes' : '');
      set('#nwExtraNum', p.extraNum || '1');
      set('#nwExtraWhy', p.extraWhy || 'تطبيق');
      ['#nwKind', '#nwBonus', '#nwTravel', '#nwExtra'].forEach((sel) => {
        const el = $(sel);
        if (el) el.dispatchEvent(new Event('change'));
      });
    } else if (r.kind === 'custody') {
      set('#nwIbt', p.ibt); set('#nwSite', p.site);
      if (p.tech_id) set('#nwTech', p.tech_id);
      syncTechHint();
      const items = Array.isArray(p.items) ? p.items : [];
      $$('#nwItems .cu-row').forEach((row) => {
        const i = parseInt(row.getAttribute('data-i'), 10);
        const it = items[i] || {};
        const amt = row.querySelector('.cu-amt');
        const note = row.querySelector('.cu-note');
        if (amt) amt.value = (it.amount || it.amount === 0) && it.amount ? String(it.amount) : '';
        if (note) note.value = it.note || '';
      });
      const first = $('#nwItems .cu-amt');
      if (first) first.dispatchEvent(new Event('input'));
    }
  }

  /* سؤال القسم: جديد ولا محفوظ؟ */
  /* v152: رسالة «ليس لديك صلاحية» — بتظهر في نفس المكان اللي بيحاول منه */
  function denySheet(kind) {
    const old = $('#denySheet');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'denySheet';
    el.className = 'picker';
    el.innerHTML = '<div class="picker-box">' +
      '<h3>' + esc(KIND_LABEL[kind] || '') + '</h3>' +
      '<p class="hint" style="margin:0 4px 14px;font-size:14px">ليس لديك صلاحية على ' + esc(KIND_LABEL[kind] || 'القسم ده') + '. لو محتاجها كلم مسؤول النظام.</p>' +
      '<button class="btn btn-ghost btn-wide" data-close="1">تمام</button></div>';
    document.body.appendChild(el);
    el.addEventListener('click', (ev) => {
      if (ev.target === el || (ev.target.closest && ev.target.closest('[data-close]'))) el.remove();
    });
  }

  function openSectionPicker(kind) {
    const allowed = allowedKinds();
    const canNew = allowed.includes(kind);
    const old = $('#secPicker');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'secPicker';
    el.className = 'picker';
    el.innerHTML = '<div class="picker-box">' +
      '<h3>' + esc(KIND_LABEL[kind] || '') + '</h3>' +
      (kind === 'custody'
        ? '<button class="btn btn-primary btn-wide" data-pick="cureq">طلب عهدة</button>' +
          '<button class="btn btn-soft btn-wide" data-pick="new">تسوية العهدة</button>'
        : canNew && kind === 'distribution'
        ? '<button class="btn btn-primary btn-wide" data-pick="people">توزيع الأفراد</button>' +
          '<button class="btn btn-soft btn-wide" data-pick="new">إنشاء خطة عمل</button>'
        : canNew
        ? '<button class="btn btn-primary btn-wide" data-pick="new">سجل جديد</button>'
        : '<button class="btn btn-disabled btn-wide" disabled>سجل جديد<span class="soon soon-deny">ليس لديك صلاحية</span></button>') +
      '<button class="btn btn-soft btn-wide" data-pick="saved">' + (kind === 'custody' ? 'العهد المحفوظة' : 'السجلات المحفوظة') + '</button>' +
      '<button class="btn btn-ghost btn-wide" data-cancel="1">إلغاء</button>' +
      '</div>';
    document.body.appendChild(el);
    el.addEventListener('click', (ev) => {
      if (ev.target === el || (ev.target.closest && ev.target.closest('[data-cancel]'))) { el.remove(); return; }
      const b = ev.target.closest ? ev.target.closest('[data-pick]') : null;
      if (!b) return;
      const what = b.getAttribute('data-pick');
      el.remove();
      if (what === 'cureq') { state.mode = 'cureq'; renderHome(); if (window.CUREQ) window.CUREQ.openTab('mine', { newForm: true }); return; }
      if (what === 'people') { state.mode = 'people'; state.ppl = null; renderHome(); loadPeopleForDate(todayISO()).then(() => renderPeopleStep()); }
      else if (what === 'new') openNew(kind);
      else {
        state.kind = kind;
        state.scope = 'mine';
        state.mode = 'list';
        state.q = '';
        setRoute('list/' + kind);
        renderHome();
        loadRecords();
      }
    });
  }

  /* ---------- سيرفي ---------- */
  function surveyFormHTML() {
    let h = '<div class="sheet"><h3>تاريخ السيرفي</h3>' + dateField(todayISO(), '') + '</div>';
    let n = 0;
    GROUPS.forEach((g) => {
      h += '<div class="sheet"><h3>' + esc(g[0]) + '</h3>';
      g[1].forEach((key) => {
        const f = FIELDS.find((x) => x[0] === key);
        if (!f) return;
        n++;
        h += '<div class="field"><label><span class="num">' + toAr(n) + '</span> ' + esc(f[1]) + '</label>' +
          '<input data-f="' + key + '" placeholder="' + esc(f[2] || '') + '" autocomplete="off"></div>';
      });
      h += '</div>';
    });
    h += '<div class="sheet"><h3>ملاحظات</h3><div class="field">' +
      '<textarea id="nwNotes" rows="3" placeholder="أي ملاحظات على الموقع، عوائق، احتياجات خاصة..." style="' + taStyle() + '"></textarea></div></div>';
    h += '<div class="sheet"><h3>الصور <span class="hint" id="nwPhotoCount">٠ صورة</span></h3>' +
      '<button class="btn btn-soft btn-wide" id="nwAddPhoto" type="button">📷 صوّر دلوقتي</button>' +
      '<div style="height:8px"></div>' +
      '<button class="btn btn-ghost btn-wide" id="nwGalPhoto" type="button">🖼 اختار من الجاليري</button>' +
      '<div style="height:8px"></div>' +
      '<button class="btn btn-soft btn-wide" id="nwToolsBtn" type="button">🧰 من مكتبة الأدوات</button>' +
      '<input type="file" id="nwFilePhotos" accept="image/*" multiple class="hidden">' +
      '<input type="file" id="nwFileCam" accept="image/*" capture="environment" class="hidden">' +
      '<div class="hint hidden" id="nwPhotoOrderHint">دوس مطوّل على الصورة واسحبها علشان تغيّر ترتيبها</div>' +
      '<div id="nwPhotos"></div><div class="sr-photo-order" id="nwPhotoOrderStatus" aria-live="polite"></div>' +
      '<div class="hint" id="nwPhotoEmpty">مفيش صور لسه — اضغط «إضافة صورة»</div></div>';
    return h;
  }

  /* ---------- ملاحظة صوتية: بتتسجل بضغطة صريحة بس، مفيش أي تسجيل في الخلفية ---------- */
  const VOICE_MAX_MS = 90000;
  const VOICE_MAX_B64 = 900000;
  const voice = { rec: null, chunks: [], startedAt: 0, timer: null, stream: null };

  function voiceBlockHTML() {
    return '<div class="sheet"><h3>ملاحظة صوتية <span class="hint" id="nwVoiceState"></span></h3>' +
      '<button class="btn btn-soft btn-wide" id="nwVoiceBtn" type="button">🎤 سجّل ملاحظة صوتية</button>' +
      '<div id="nwVoiceWrap" class="hidden" style="margin-top:10px">' +
        '<audio id="nwVoiceAudio" controls style="width:100%"></audio>' +
        '<div style="height:8px"></div>' +
        '<button class="btn btn-ghost btn-wide" id="nwVoiceDel" type="button">امسح التسجيل</button>' +
      '</div></div>';
  }
  function voicePaint() {
    const wrap = $('#nwVoiceWrap');
    const st = $('#nwVoiceState');
    const btn = $('#nwVoiceBtn');
    const au = $('#nwVoiceAudio');
    const a = state.newAudio;
    if (wrap) wrap.classList.toggle('hidden', !a);
    if (au && a && a.dataUrl && au.getAttribute('src') !== a.dataUrl) au.setAttribute('src', a.dataUrl);
    if (st) st.textContent = voice.rec ? 'بيسجّل…' : (a ? 'مسجّلة (' + toAr(Math.max(1, Math.round((a.ms || 0) / 1000))) + ' ثانية)' : '');
    if (btn) btn.textContent = voice.rec ? '⏹ وقّف التسجيل' : (a ? '🎤 سجّل من جديد' : '🎤 سجّل ملاحظة صوتية');
  }
  function voiceStopTracks() {
    try {
      const t = voice.stream && voice.stream.getTracks ? voice.stream.getTracks() : [];
      t.forEach((x) => { try { x.stop(); } catch (e) { /* تجاهل */ } });
    } catch (e) { /* تجاهل */ }
    voice.stream = null;
  }
  function voiceDataUrl(blob) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result || ''));
      fr.onerror = () => rej(new Error('read'));
      fr.readAsDataURL(blob);
    });
  }
  async function voiceStart() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast('جهازك مش بيدعم تسجيل الصوت');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voice.stream = stream;
      const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      let mime = '';
      for (const t of types) { try { if (MediaRecorder.isTypeSupported(t)) { mime = t; break; } } catch (e) { /* تجاهل */ } }
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 24000 }) : new MediaRecorder(stream);
      voice.rec = rec;
      voice.chunks = [];
      voice.startedAt = Date.now();
      rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) voice.chunks.push(ev.data); };
      rec.onstop = async () => {
        const ms = Date.now() - voice.startedAt;
        clearTimeout(voice.timer);
        voiceStopTracks();
        voice.rec = null;
        try {
          const blob = new Blob(voice.chunks, { type: mime || 'audio/webm' });
          voice.chunks = [];
          if (!blob.size) { toast('التسجيل فاضي — جرّب تاني'); voicePaint(); return; }
          const dataUrl = await voiceDataUrl(blob);
          if (dataUrl.length > VOICE_MAX_B64) { toast('التسجيل طويل — خليه أقصر من دقيقة ونص'); voicePaint(); return; }
          state.newAudio = { dataUrl: dataUrl, ms: ms };
          toast('التسجيل جاهز — هيتحفظ مع السجل');
        } catch (e) { toast('مش قادر أحفظ التسجيل'); }
        voicePaint();
      };
      rec.start();
      clearTimeout(voice.timer);
      voice.timer = setTimeout(() => {
        if (voice.rec) { try { voice.rec.stop(); } catch (e) { /* تجاهل */ } toast('وصلنا للحد الأقصى (٩٠ ثانية)'); }
      }, VOICE_MAX_MS);
      voicePaint();
    } catch (e) {
      voiceStopTracks();
      voice.rec = null;
      const n = String((e && e.name) || '');
      toast(n === 'NotAllowedError' ? 'لازم تسمح بالمايك من المتصفح مرة واحدة' : 'مش قادر أفتح المايك');
      voicePaint();
    }
  }
  function voiceToggle() {
    if (voice.rec) { try { voice.rec.stop(); } catch (e) { /* تجاهل */ } return; }
    voiceStart();
  }
  function bindVoice() {
    const b = $('#nwVoiceBtn');
    if (b) b.onclick = voiceToggle;
    const d = $('#nwVoiceDel');
    if (d) d.onclick = () => { state.newAudio = null; voicePaint(); };
    voicePaint();
  }
  /* بنحط بلوك الصوت بعد خانة الملاحظات في أي فورم */
  function mountVoice() {
    if ($('#nwVoiceBtn')) { bindVoice(); return; }
    const notes = $('#nwNotes');
    if (!notes) return;
    const sheet = notes.closest ? notes.closest('.sheet') : null;
    if (!sheet || !sheet.parentNode) return;
    const holder = document.createElement('div');
    holder.innerHTML = voiceBlockHTML();
    const blk = holder.firstElementChild;
    sheet.parentNode.insertBefore(blk, sheet.nextSibling);
    bindVoice();
  }

  let cancelPhotoDrag = null;
  function moveDraftPhoto(from, to, restoreFocus) {
    const list = state.newPhotos || [];
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
    const photo = list.splice(from, 1)[0];
    list.splice(to, 0, photo);
    paintPhotos();
    const status = $('#nwPhotoOrderStatus');
    if (status) status.textContent = 'الصورة بقت رقم ' + toAr(to + 1);
    if (restoreFocus) $('#nwPhotos [data-photo-grip="' + to + '"]')?.focus();
  }
  function bindPhotoSort(grip, box, list) {
    const from = Number(grip.dataset.photoGrip), tile = grip.closest('[data-photo-pos]');
    grip.onkeydown = (e) => {
      const delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? 1 : 0;
      if (!delta) return;
      e.preventDefault(); moveDraftPhoto(from, from + delta, true);
    };
    grip.oncontextmenu = (e) => e.preventDefault();
    grip.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || cancelPhotoDrag || list.length < 2) return;
      const id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
      let active = false, target = null, ghost = null, timer;
      function cleanup() {
        clearTimeout(timer);
        tile.classList.remove('photo-held');
        if (target) target.classList.remove('photo-target');
        if (ghost) ghost.remove();
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', finish);
        grip.removeEventListener('pointercancel', cancel);
        grip.removeEventListener('lostpointercapture', cancel);
        window.removeEventListener('blur', cancel);
        try { if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id); } catch (err) { /* no capture */ }
        cancelPhotoDrag = null;
      }
      function cancel(ev) { if (!ev || ev.pointerId == null || ev.pointerId === id) cleanup(); }
      function aim(x, y) {
        const hit = document.elementFromPoint(x, y)?.closest('[data-photo-pos]');
        const next = hit && box.contains(hit) && hit !== tile ? hit : null;
        if (next !== target) {
          if (target) target.classList.remove('photo-target');
          target = next;
          if (target) target.classList.add('photo-target');
        }
        if (ghost) ghost.style.transform = 'translate3d(' + (x - 38) + 'px,' + (y - 56) + 'px,0)';
      }
      function move(ev) {
        if (ev.pointerId !== id) return;
        if (!active) {
          if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 11) cleanup();
          return;
        }
        aim(ev.clientX, ev.clientY);
      }
      function finish(ev) {
        if (ev.pointerId !== id) return;
        if (active) aim(ev.clientX, ev.clientY);
        const to = active && target ? Number(target.dataset.photoPos) : -1;
        cleanup();
        if (to >= 0 && state.newPhotos === list && box.isConnected) moveDraftPhoto(from, to, false);
      }
      cancelPhotoDrag = cleanup;
      try { grip.setPointerCapture(id); } catch (err) { cleanup(); return; }
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', finish);
      grip.addEventListener('pointercancel', cancel);
      grip.addEventListener('lostpointercapture', cancel);
      window.addEventListener('blur', cancel);
      timer = setTimeout(() => {
        if (!grip.isConnected || state.newPhotos !== list) { cleanup(); return; }
        active = true;
        tile.classList.add('photo-held');
        ghost = tile.querySelector('img').cloneNode(false); ghost.className = 'photo-ghost'; ghost.setAttribute('aria-hidden','true');
        document.body.appendChild(ghost); aim(x0, y0);
      }, e.pointerType === 'mouse' ? 120 : 300);
    };
  }
  function paintPhotos() {
    const box = $('#nwPhotos');
    if (!box) return;
    const list = state.newPhotos || [];
    if (cancelPhotoDrag) cancelPhotoDrag();
    box.innerHTML = list.map((p, i) =>
      '<div class="photo-tile" data-photo-pos="' + i + '">' +
        '<button type="button" class="photo-grip" data-photo-grip="' + i + '" aria-label="ترتيب صورة ' + toAr(i + 1) + '" aria-describedby="nwPhotoOrderHint"><img draggable="false" src="' + esc(p.src) + '" alt=""><span class="photo-grip-icon" aria-hidden="true">⠿</span></button>' +
        '<button type="button" data-del="' + i + '" style="position:absolute;top:-6px;left:-6px;width:24px;height:24px;border-radius:50%;border:0;background:#d33;color:#fff;font-weight:700">✕</button>' +
        '<span class="ph-num">' + toAr(i + 1) + '</span>' +
        '<button type="button" data-draw="' + i + '" style="position:absolute;bottom:-4px;right:-4px;padding:2px 8px;border-radius:10px;border:1px solid var(--line);background:#fff;font-size:11px;font-weight:700;color:var(--blue-d)">رسم</button>' +
      '</div>').join('');
    const cnt = $('#nwPhotoCount');
    if (cnt) cnt.textContent = toAr(list.length) + ' صورة';
    const emp = $('#nwPhotoEmpty');
    if (emp) emp.classList.toggle('hidden', list.length > 0);
    $('#nwPhotoOrderHint')?.classList.toggle('hidden', list.length < 2);
    $$('#nwPhotos [data-photo-grip]').forEach(grip => bindPhotoSort(grip, box, list));
    $$('#nwPhotos [data-del]').forEach((b) => {
      b.onclick = () => { state.newPhotos.splice(+b.getAttribute('data-del'), 1); paintPhotos(); };
    });
    $$('#nwPhotos [data-draw]').forEach((b) => {
      b.onclick = async () => {
        const i = +b.getAttribute('data-draw');
        const ph = (state.newPhotos || [])[i];
        if (!ph) return;
        try { await ensureEditor(); } catch (e) { /* تجاهل */ }
        if (!window.ServefyEditor) { toast('محرر الرسم مش محمّل'); return; }
        const photos = state.newPhotos, baseSrc = ph.baseSrc || ph.src;
        window.ServefyEditor.open(baseSrc, ph.baseSrc ? (ph.marks || []) : [], async (out) => {
          if (!out.src) return;
          let src = out.src;
          try { src = await shrinkPhotoSrc(src); } catch (e) { /* keep the rendered image */ }
          if (state.newPhotos !== photos || photos[i] !== ph) return;
          photos[i] = { ...ph, src, baseSrc, marks: out.marks, edited: 1, kb: kbOf(src), ts: Date.now() };
          paintPhotos();
          toast('الرسم اتحفظ على الصورة');
        });
      };
    });
  }



  /* ---------- مكتبة الأدوات: الصورة بتتحفظ زي ما هي — نفس الأبعاد والنسبة والشفافية ---------- */
  const TOOLS_DB = 'servefy-tools', TOOLS_STORE = 'tools';
  function toolsDbOpen() {
    return new Promise((res, rej) => {
      try {
        const r = indexedDB.open(TOOLS_DB, 1);
        r.onupgradeneeded = () => { try { r.result.createObjectStore(TOOLS_STORE, { keyPath: 'id' }); } catch (e) { /* موجود */ } };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    });
  }
  async function toolAll() {
    try {
      const db = await toolsDbOpen();
      return await new Promise((res) => {
        const out = [];
        const q = db.transaction(TOOLS_STORE, 'readonly').objectStore(TOOLS_STORE).openCursor();
        q.onsuccess = () => {
          const c = q.result;
          if (c) { out.push(c.value); c.continue(); } else res(out.sort((a, b) => (b.ts || 0) - (a.ts || 0)));
        };
        q.onerror = () => res(out);
      });
    } catch (e) { return []; }
  }
  async function toolPut(item) {
    try {
      const db = await toolsDbOpen();
      await new Promise((res) => {
        const tx = db.transaction(TOOLS_STORE, 'readwrite');
        tx.objectStore(TOOLS_STORE).put(item);
        tx.oncomplete = () => res(); tx.onerror = () => res();
      });
      return true;
    } catch (e) { return false; }
  }
  async function toolDelete(id) {
    try {
      const db = await toolsDbOpen();
      await new Promise((res) => {
        const tx = db.transaction(TOOLS_STORE, 'readwrite');
        tx.objectStore(TOOLS_STORE).delete(id);
        tx.oncomplete = () => res(); tx.onerror = () => res();
      });
    } catch (e) { /* تجاهل */ }
  }
  function fileAsDataUrl(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result || ''));
      fr.onerror = () => rej(fr.error);
      fr.readAsDataURL(file);
    });
  }
  /* الملف الأصلي بيتخزن زي ما هو: مفيش كانفس ولا تحويل JPEG ولا تصغير — الأبعاد والنسبة والشفافية بتفضل زي الأصل */
  async function toolAddFiles(files) {
    const list = Array.from(files || []);
    let n = 0;
    for (const f of list) {
      try {
        if (!/^image\//.test(String(f.type || ''))) continue;
        const src = await fileAsDataUrl(f);
        if (!src) continue;
        const im = await loadImg(src);
        const w = im ? (im.naturalWidth || im.width || 0) : 0;
        const h = im ? (im.naturalHeight || im.height || 0) : 0;
        const name = String(f.name || '').replace(/\.[^.]+$/, '').trim() || 'أداة';
        const ok = await toolPut({
          id: 'tool-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
          name: name, src: src, mime: String(f.type || ''), w: w, h: h, bytes: Number(f.size || 0), ts: Date.now(),
        });
        if (ok) n++;
      } catch (e) { /* تجاهل الملف ده */ }
    }
    return n;
  }
  function toolModalClose() { const old = document.getElementById('toolLib'); if (old) old.remove(); }
  async function openToolLibrary(onPick) {
    const items = await toolAll();
    toolModalClose();
    const el = document.createElement('div');
    el.id = 'toolLib';
    el.className = 'tlv';
    el.innerHTML =
      '<div class="tlv-bar"><b>مكتبة الأدوات</b>' +
      '<button class="tlv-x" id="tlvClose" type="button" aria-label="قفل">✕</button></div>' +
      '<div class="tlv-hint">دوس على الأداة تضيفها للسجل. الصور بتتخزن زي ما هي — نفس المقاس والنسبة والشفافية.</div>' +
      '<div class="tlv-grid" id="tlvGrid"></div>' +
      '<div class="tlv-foot"><button class="btn btn-primary btn-wide" id="tlvAdd" type="button">＋ أضف أداة للمكتبة</button></div>' +
      '<input type="file" id="tlvFile" accept="image/*" multiple class="hidden">';
    document.body.appendChild(el);
    const paint = () => {
      const g = el.querySelector('#tlvGrid');
      if (!g) return;
      g.innerHTML = items.length ? items.map((t) =>
        '<div class="tlv-tile"><button type="button" class="tlv-pick" data-pick="' + esc(t.id) + '">' +
          '<img src="' + esc(t.src) + '" alt="' + esc(t.name) + '">' +
          '<span class="tlv-name">' + esc(t.name) + '</span></button>' +
        '<button type="button" class="tlv-del" data-tdel="' + esc(t.id) + '" aria-label="مسح الأداة">✕</button></div>').join('')
        : '<div class="empty">المكتبة فاضية — اضغط «أضف أداة».</div>';
      g.querySelectorAll('[data-pick]').forEach((b) => {
        b.onclick = () => {
          const t = items.filter((x) => x.id === b.getAttribute('data-pick'))[0];
          if (!t) return;
          if (onPick) onPick(t);
          toolModalClose();
        };
      });
      g.querySelectorAll('[data-tdel]').forEach((b) => {
        b.onclick = async () => {
          const id = b.getAttribute('data-tdel');
          await toolDelete(id);
          for (let i = items.length - 1; i >= 0; i--) { if (items[i].id === id) items.splice(i, 1); }
          paint();
        };
      });
    };
    paint();
    el.querySelector('#tlvClose').onclick = toolModalClose;
    el.querySelector('#tlvAdd').onclick = () => { const f = el.querySelector('#tlvFile'); if (f) f.click(); };
    const fi = el.querySelector('#tlvFile');
    fi.onchange = async () => {
      const files = Array.from(fi.files || []);
      fi.value = '';
      if (!files.length) return;
      const n = await toolAddFiles(files);
      if (n) toast('اتضافت ' + toAr(n) + ' أداة للمكتبة');
      const fresh = await toolAll();
      items.length = 0;
      fresh.forEach((x) => items.push(x));
      paint();
    };
  }

  /* ---------- تحسين الصور أوتوماتيك ---------- */
  const PH_MAX_SIDE = 1600;
  const PH_TARGET_KB = 350;
  const PH_MIN_KB = 150;
  const PH_QUALITY = 0.72;
  const MAX_PHOTOS = 100;
  const PH_RETRY_SIDE = 1200;
  const PH_RETRY_KB = 180;

  function phAutoOn() {
    return !state.user || state.user.imgAuto == null ? true : !!Number(state.user.imgAuto);
  }
  function enhancePixels(ctx, w, h) {
    let data;
    try { data = ctx.getImageData(0, 0, w, h); } catch (e) { return; }
    const px = data.data;
    const n = px.length;
    const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
    for (let i = 0; i < n; i += 4) {
      hist[0][px[i]]++; hist[1][px[i + 1]]++; hist[2][px[i + 2]]++;
    }
    const total = w * h;
    const clip = Math.max(1, Math.round(total * 0.01));
    const lo = [0, 0, 0], hi = [255, 255, 255];
    // نطاق عام (سطوع) للقنوات اللي مفيهاش توزيع كفاية
    const luma = new Uint32Array(256);
    for (let v = 0; v < 256; v++) luma[v] = hist[0][v] + hist[1][v] + hist[2][v];
    let glo = 0, ghi = 255, acc0 = 0;
    for (let v = 0; v < 256; v++) { acc0 += luma[v]; if (acc0 > clip * 3) { glo = v; break; } }
    acc0 = 0;
    for (let v = 255; v >= 0; v--) { acc0 += luma[v]; if (acc0 > clip * 3) { ghi = v; break; } }
    const gSpanOk = (ghi - glo) >= 12;
    for (let c = 0; c < 3; c++) {
      let acc = 0;
      for (let v = 0; v < 256; v++) { acc += hist[c][v]; if (acc > clip) { lo[c] = v; break; } }
      acc = 0;
      for (let v = 255; v >= 0; v--) { acc += hist[c][v]; if (acc > clip) { hi[c] = v; break; } }
      if (hi[c] - lo[c] < 12) {
        if (gSpanOk) { lo[c] = glo; hi[c] = ghi; }
        else { lo[c] = 0; hi[c] = 255; }
      }
    }
    const lut = [new Uint8ClampedArray(256), new Uint8ClampedArray(256), new Uint8ClampedArray(256)];
    for (let c = 0; c < 3; c++) {
      const span = Math.max(1, hi[c] - lo[c]);
      for (let v = 0; v < 256; v++) lut[c][v] = Math.round(((v - lo[c]) * 255) / span);
    }
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    for (let i = 0; i < n; i += 4) {
      if (px[i + 3] < 8) continue;
      sr += lut[0][px[i]]; sg += lut[1][px[i + 1]]; sb += lut[2][px[i + 2]]; cnt++;
    }
    const gray = cnt ? (sr + sg + sb) / (3 * cnt) : 128;
    const wb = [1, 1, 1];
    if (cnt) {
      const mr = sr / cnt || 1, mg = sg / cnt || 1, mb = sb / cnt || 1;
      const blend = 0.35;
      wb[0] = 1 + ((gray / mr) - 1) * blend;
      wb[1] = 1 + ((gray / mg) - 1) * blend;
      wb[2] = 1 + ((gray / mb) - 1) * blend;
    }
    const sat = 1.08;
    for (let i = 0; i < n; i += 4) {
      let r = lut[0][px[i]] * wb[0];
      let g = lut[1][px[i + 1]] * wb[1];
      let b = lut[2][px[i + 2]] * wb[2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      r = l + (r - l) * sat;
      g = l + (g - l) * sat;
      b = l + (b - l) * sat;
      px[i] = r < 0 ? 0 : r > 255 ? 255 : r;
      px[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      px[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
    ctx.putImageData(data, 0, 0);
  }
  function sharpen(ctx, w, h) {
    let src;
    try { src = ctx.getImageData(0, 0, w, h); } catch (e) { return; }
    const a = src.data;
    const out = ctx.createImageData(w, h);
    const b = out.data;
    const amount = 0.32;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
          b[i] = a[i]; b[i + 1] = a[i + 1]; b[i + 2] = a[i + 2]; b[i + 3] = a[i + 3];
          continue;
        }
        const up = i - w * 4, dn = i + w * 4, lf = i - 4, rt = i + 4;
        for (let c = 0; c < 3; c++) {
          const center = a[i + c];
          const around = (a[up + c] + a[dn + c] + a[lf + c] + a[rt + c]) / 4;
          const v = center + (center - around) * amount;
          b[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
        b[i + 3] = a[i + 3];
      }
    }
    ctx.putImageData(out, 0, 0);
  }
  function loadImageFile(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); res(img); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('صورة غير مقروءة')); };
      img.src = url;
    });
  }
  function drawScaled(im, maxSide) {
    const w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height;
    const sc = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * sc)), h = Math.max(1, Math.round(h0 * sc));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(im, 0, 0, w, h);
    return { c, ctx, w, h };
  }
  function kbOf(dataUrl) { return Math.round((dataUrl.length - 23) * 3 / 4 / 1024); }
  function encodeToTarget(c, q0, targetKb, minKb) {
    const tgt = targetKb || PH_TARGET_KB, lo = minKb || PH_MIN_KB;
    let q = q0;
    let out = c.toDataURL('image/jpeg', q);
    let kb = kbOf(out);
    let guard = 0;
    while (kb > tgt && guard < 8) {
      guard++;
      q = Math.max(0.45, q - 0.07);
      out = c.toDataURL('image/jpeg', q);
      kb = kbOf(out);
      if (q <= 0.45) break;
    }
    if (kb < lo && q < 0.9) {
      const better = c.toDataURL('image/jpeg', Math.min(0.9, q + 0.12));
      if (kbOf(better) <= tgt) { out = better; kb = kbOf(out); }
    }
    return { out, kb, q };
  }
  try {
    window.__imgAutoState = () => ({ on: phAutoOn(), user: (state.user && state.user.imgAuto), err: window.__lastEnhErr || '' });
    window.__setImgAuto = (v) => { if (state.user) state.user.imgAuto = v ? 1 : 0; };
  } catch (e) { /* تجاهل */ }
  async function shrinkPhotoSrc(src) {
    const im = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('src-error'));
      i.src = src;
    });
    const s = drawScaled(im, PH_MAX_SIDE);
    return encodeToTarget(s.c, PH_QUALITY).out;
  }
  async function reencodeSmall(src) {
    const im = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('src-error'));
      i.src = src;
    });
    const s = drawScaled(im, PH_RETRY_SIDE);
    return encodeToTarget(s.c, 0.6, PH_RETRY_KB, 90).out;
  }
  function isTooLargeError(e) {
    const st = Number(e && e.status);
    if (st === 413 || st === 422) return true;
    return /too large|payload|entity|حجم|كبير/i.test(String((e && e.message) || ''));
  }
  async function processPhoto(file) {
    const im = await loadImageFile(file);
    const plain = drawScaled(im, PH_MAX_SIDE);
    let res = encodeToTarget(plain.c, PH_QUALITY);
    if (!phAutoOn()) return { src: res.out, kb: res.kb, enhanced: false };
    try {
      const better = drawScaled(im, PH_MAX_SIDE);
      enhancePixels(better.ctx, better.w, better.h);
      sharpen(better.ctx, better.w, better.h);
      const res2 = encodeToTarget(better.c, PH_QUALITY);
      if (res2.kb <= PH_TARGET_KB) { res = res2; }
      return { src: res.out, kb: res.kb, enhanced: true };
    } catch (e) {
      try { window.__lastEnhErr = String(e && e.message || e); } catch (e2) { /* تجاهل */ }
      return { src: res.out, kb: res.kb, enhanced: false };
    }
  }

  function bindSurveyForm() {
    bindToday();
    paintPhotos();
    /* محرر الرسم بيتحمّل هنا في الخلفية — يعني جاهز قبل ما حد يدوس «رسم»،
       ومن غير ما ياخد حاجة من سرعة فتح التطبيق نفسه (v147) */
    try { ensureEditor().catch(() => {}); } catch (e) { /* تجاهل */ }
    const cam = $('#nwAddPhoto');
    if (cam) cam.onclick = () => { try { locCapture(true); } catch (e) { /* تجاهل */ } const c = $('#nwFileCam'); if (c) c.click(); };
    const gal = $('#nwGalPhoto');
    if (gal) gal.onclick = () => { const g = $('#nwFilePhotos'); if (g) g.click(); };
    const tl = $('#nwToolsBtn');
    if (tl) tl.onclick = () => openToolLibrary((t) => {
      const photos = state.newPhotos || [];
      if (photos.length >= MAX_PHOTOS) { toast('الحد الأقصى ' + toAr(MAX_PHOTOS) + ' صورة في السجل الواحد'); return; }
      photos.push({ src: t.src, tool: 1, toolName: t.name, ts: Date.now() });
      paintPhotos();
      toast('اتضافت أداة: ' + t.name);
    });
    const onPhotoFiles = async (ev) => {
      const input = ev.target, files = Array.from(input.files || []);
      input.value = '';
      if (!files.length || cam.disabled || gal.disabled) return;
      try { await ensureEditor(); } catch (e) { /* تجاهل */ }
      const editor = window.ServefyEditor, photos = state.newPhotos;
      if (!editor || !editor.openBatch) { toast('محرر الرسم مش محمّل'); return; }
      const pending = files.slice(0, Math.max(0, MAX_PHOTOS - photos.length));
      if (pending.length < files.length) toast('الحد الأقصى ' + toAr(MAX_PHOTOS) + ' صورة في السجل الواحد');
      if (!pending.length) return;
      const save = $('#nwSave'), exp = $('#nwExport');
      const controls = [cam, gal, save, exp].filter(Boolean);
      controls.forEach(b => { b.disabled = true; });
      const empty = $('#nwPhotoEmpty');
      if (empty) { empty.classList.remove('hidden'); empty.textContent = 'بيجهّز الصور…'; }
      const release = () => {
        controls.forEach(b => { b.disabled = false; });
        if (empty) empty.textContent = 'مفيش صور لسه، اضغط «صوّر دلوقتي» أو «اختار من الجاليري»';
        if (input.isConnected && state.newPhotos === photos) paintPhotos();
      };
      try {
        const prepared = [];
        for (const f of pending) {
          try {
            const out = await processPhoto(f);
            prepared.push({ src: out.src, kb: out.kb, ts: Date.now() });
          } catch (e) { toast('مش قادر أقرا الصورة دي'); }
          if (!input.isConnected || state.newPhotos !== photos) { release(); return; }
        }
        if (!prepared.length) { release(); return; }
        const opened = await editor.openBatch(prepared, async (reviewed) => {
          for (const p of reviewed) {
            if (!p.edited) continue;
            try { p.src = await shrinkPhotoSrc(p.src); } catch (e) { /* keep the rendered image */ }
            p.kb = kbOf(p.src);
          }
          if (input.isConnected && state.newPhotos === photos) photos.push(...reviewed);
          release();
        }, release);
        if (!opened) release();
      } catch(e) { release(); toast('مش قادر أفتح الصور'); }
    };
    const fp = $('#nwFilePhotos');
    if (fp) fp.onchange = onPhotoFiles;
    const fc = $('#nwFileCam');
    if (fc) fc.onchange = onPhotoFiles;
  }

  /* ---------- تايم شيت: يوم واحد ---------- */
  function numSelect(id, label, offText, onText, hintId) {
    return '<div class="field"><label>' + esc(label) + '</label>' +
      '<select id="' + id + '"><option value="">' + esc(offText) + '</option><option value="yes">' + esc(onText) + '</option></select></div>' +
      '<div class="field hidden" id="' + id + 'NumWrap"><label>العدد</label><select id="' + id + 'Num">' +
        TS_NUMS.map((n) => '<option value="' + n + '"' + (n === '1' ? ' selected' : '') + '>' + toAr(n.replace('.', '٫')) + '</option>').join('') +
      '</select></div><div class="hint" id="' + hintId + '"></div>';
  }

  function tsFormHTML() {
    return '<div class="sheet"><h3>التاريخ</h3>' + dateField(todayISO(), '') +
        '<div class="field"><label>نوع اليوم</label><select id="nwKind">' +
          Object.keys(TS_KINDS).map((k) => '<option value="' + k + '">' + esc(TS_KINDS[k]) + '</option>').join('') +
        '</select></div></div>' +
      '<div class="sheet hidden" id="nwHours"><h3>الساعات</h3>' +
        '<div class="field"><label>من</label><input id="nwFrom" type="time" value="09:00"></div>' +
        '<div class="field"><label>إلى</label><input id="nwTo" type="time" value="17:00"></div></div>' +
      '<div class="sheet hidden" id="nwCourseWrap"><h3>الكورس</h3><div class="field"><label>اسم الكورس</label>' +
        '<input id="nwCourse" maxlength="40" placeholder="مثال: سيفتي"></div></div>' +
      '<div id="nwWork">' +
        '<div class="sheet"><h3>الشغل</h3>' +
          '<div class="field"><label>الموقع</label><input id="nwSite" maxlength="80" placeholder="اسم الموقع أو العميل — لو أكتر من موقع اكتبهم بينهم -"></div>' +
          '<div class="field"><label>المدينة</label><input id="nwGov" maxlength="40" placeholder="اسم المدينة"></div></div>' +
        '<div class="sheet"><h3>الإضافات</h3>' +
          numSelect('nwBonus', 'حافز إنتاج', 'بدون حافز', 'حافز إنتاج', 'nwBonusHint') +
          numSelect('nwTravel', 'بدل سفر', 'بدون بدل سفر', 'بدل سفر', 'nwTravelHint') +
          '<div class="field hidden" id="nwTravelAmtWrap"><label>مبلغ البدل (جنيه) — اختياري</label>' +
            '<input id="nwTravelAmt" inputmode="decimal" placeholder="سيبه فاضي = يتحسب أوتوماتيك"></div>' +
          '<div class="field"><label>يوم إضافي</label><select id="nwExtra"><option value="">بدون يوم إضافي</option><option value="yes">يوم إضافي</option></select></div>' +
          '<div class="field hidden" id="nwExtraNumWrap"><label>العدد</label><select id="nwExtraNum">' +
            TS_NUMS.map((n) => '<option value="' + n + '"' + (n === '1' ? ' selected' : '') + '>' + toAr(n.replace('.', '٫')) + '</option>').join('') +
          '</select></div>' +
          '<div class="field hidden" id="nwExtraWhyWrap"><label>السبب</label><select id="nwExtraWhy">' +
            TS_WHY.map((w) => '<option value="' + esc(w) + '">' + esc(w) + '</option>').join('') +
          '</select></div>' +
        '</div></div>' +
      '<div class="sheet"><h3>ملاحظات</h3><div class="field">' +
        '<textarea id="nwNotes" rows="3" placeholder="أي ملاحظات على اليوم" style="' + taStyle() + '"></textarea></div></div>';
  }

  function bindTsForm() {
    bindToday();
    const sync = () => {
      const kind = ($('#nwKind') || {}).value || 'work';
      $('#nwWork').classList.toggle('hidden', kind !== 'work');
      $('#nwHours').classList.toggle('hidden', !(kind === 'work' || kind === 'course'));
      $('#nwCourseWrap').classList.toggle('hidden', kind !== 'course');
      const bonus = ($('#nwBonus').value || '') === 'yes';
      const travel = ($('#nwTravel').value || '') === 'yes';
      const extra = ($('#nwExtra').value || '') === 'yes';
      $('#nwBonusNumWrap').classList.toggle('hidden', !bonus);
      $('#nwTravelNumWrap').classList.toggle('hidden', !travel);
      const amtWrap = $('#nwTravelAmtWrap');
      if (amtWrap) amtWrap.classList.toggle('hidden', !travel);
      $('#nwExtraNumWrap').classList.toggle('hidden', !extra);
      $('#nwExtraWhyWrap').classList.toggle('hidden', !extra);
      const bN = bonus ? (Number($('#nwBonusNum').value || 0) || 0) : 0;
      const tN = travel ? (Number($('#nwTravelNum').value || 0) || 0) : 0;
      $('#nwBonusHint').textContent = bN ? ('= ' + money(bN * RATES.bonus) + ' جنيه') : '';
      const amtEl = $('#nwTravelAmt');
      const amtV = amtEl ? Number(String(amtEl.value || '').replace(/[^0-9.\-]/g, '')) : NaN;
      $('#nwTravelHint').textContent = (travel && isFinite(amtV) && amtV > 0)
        ? ('المبلغ اليدوي: ' + money(amtV) + ' جنيه')
        : (tN ? ('= ' + money(tN * RATES.travel) + ' جنيه') : '');
    };
    ['#nwKind', '#nwBonus', '#nwTravel', '#nwExtra', '#nwBonusNum', '#nwTravelNum', '#nwTravelAmt'].forEach((sel) => {
      const el = $(sel);
      if (el) el.onchange = sync;
    });
    sync();
  }

  /* ---------- تسوية العهدة ---------- */
  function custodyFormHTML() {
    return '<div class="sheet"><h3>البيانات</h3>' + dateField(todayISO(), '') +
        '<div class="field"><label>IBT-Code</label><input id="nwIbt" maxlength="30" placeholder="IBT-Code"></div>' +
        '<div class="field"><label>Site ID</label><input id="nwSite" maxlength="30" placeholder="رقم الموقع"></div>' +
        '<div class="field"><label>الفني (اللي بيتعمله التسوية)</label><select id="nwTech"><option value="">—</option></select><div class="hint" id="nwTechEmp"></div></div>' +
        '<div class="field"><label>الكوردينيتور</label><select id="nwCoord"><option value="">—</option></select></div>' +
      '</div>' +
      '<div class="sheet"><h3>البنود</h3><div class="cu-list" id="nwItems">' +
        CU_ITEMS.map((name, i) => (
          '<div class="cu-row" data-i="' + i + '">' +
          '<div class="cu-nm"><b>' + (i + 1) + '</b>' + esc(name) + '</div>' +
          '<input class="cu-amt" inputmode="decimal" placeholder="0" value="">' +
          '<input class="cu-note" maxlength="80" placeholder="ملاحظات" value="">' +
          '</div>'
        )).join('') +
      '</div><div class="kv" style="margin-top:10px"><span class="k">إجمالي المبلغ</span><span class="v" id="nwTotal">0.00</span></div></div>' +
      '<div class="sheet"><h3>ملاحظات عامة</h3><div class="field">' +
        '<textarea id="nwNotes" rows="3" placeholder="أي ملاحظات على التسوية" style="' + taStyle() + '"></textarea></div></div>';
  }

  /* قايمة الفنيين — التسوية بتتعمل باسم الفني المختار مش باسم اللي بيعملها */
  function techOptions() {
    const list = (Array.isArray(state.techList) ? state.techList : []).slice();
    const self = state.user ? { id: state.user.id, name: state.user.name, username: state.user.username, empno: state.user.empno, role: state.user.role } : null;
    if (self && self.role !== 'tech' && self.role !== 'driver' && !list.some((u) => u.id === self.id)) list.unshift(self);
    return list;
  }
  function syncTechHint() {
    const sel = $('#nwTech');
    const hint = $('#nwTechEmp');
    if (!sel || !hint) return;
    const o = sel.options[sel.selectedIndex];
    if (!sel.value || !o) { hint.textContent = ''; return; }
    const emp = o.getAttribute('data-emp') || '';
    hint.textContent = emp ? ('الرقم الوظيفي: ' + emp) : 'الفني ده ملوش رقم وظيفي — يتكتب في بياناته';
  }
  function fillTechSelect() {
    const sel = $('#nwTech');
    if (!sel) return;
    const opts = techOptions();
    state.techOpts = opts;
    if (!opts.length) {
      sel.innerHTML = '<option value="">مفيش فني مسجل — ضيفه من الإدارة</option>';
      syncTechHint();
      return;
    }
    sel.innerHTML = '<option value="">— اختار الفني —</option>' + opts.map((u) => (
      '<option value="' + esc(u.id) + '" data-emp="' + esc(u.empno || '') + '">' + esc(u.name || u.username || '') + (u.empno ? (' — ' + esc(u.empno)) : '') + '</option>'
    )).join('');
    const pp = (state.editRec && state.editRec.payload) || {};
    let wanted = String(pp.tech_id || '');
    if (!wanted && pp.tech_name) {
      const m = opts.find((u) => String(u.name || '') === String(pp.tech_name));
      if (m) wanted = m.id;
    }
    if (!wanted && state.user) {
      const me = opts.find((u) => u.id === state.user.id);
      if (me) wanted = me.id;
    }
    if (wanted && opts.some((u) => u.id === wanted)) sel.value = wanted;
    syncTechHint();
  }

  function bindCustodyForm() {
    bindToday();
    const selT = $('#nwTech');
    if (selT) selT.onchange = syncTechHint;
    api('/api/techs').then((d) => {
      state.techList = Array.isArray(d.techs) ? d.techs : [];
      fillTechSelect();
    }).catch(() => { fillTechSelect(); });
    const recalc = () => {
      let sum = 0;
      $$('#nwItems .cu-amt').forEach((inp) => {
        const v = parseFloat((inp.value || '').replace(/[^0-9.\-]/g, ''));
        if (isFinite(v)) sum += v;
      });
      const el = $('#nwTotal');
      if (el) el.textContent = sum.toFixed(2);
      return sum;
    };
    $$('#nwItems .cu-amt').forEach((inp) => {
      inp.addEventListener('input', recalc);
      inp.addEventListener('focus', () => { try { inp.select(); } catch (e) {} });
    });
    recalc();
    api('/api/coordinators').then((d) => {
      const sel = $('#nwCoord');
      if (!sel) return;
      const list = Array.isArray(d.coordinators) ? d.coordinators : [];
      state.coordList = list;
      state.coordMap = {};
      list.forEach((u) => { state.coordMap[u.name || u.username] = u.empno || ''; });
      if (!list.length) {
        sel.innerHTML = '<option value="">مفيش كوردينيتور مسجل — ضيفه من الإدارة</option>';
        return;
      }
      sel.innerHTML = '<option value="">— اختار الكوردينيتور —</option>' + list.map((u) => '<option value="' + esc(u.name || u.username) + '">' + esc(u.name || u.username) + '</option>').join('');
      const wanted = (state.editRec && state.editRec.payload && state.editRec.payload.coord) || '';
      if (wanted) sel.value = wanted;
      else if (state.user && state.user.role === 'coordinator') sel.value = state.user.name || '';
    }).catch(() => {});
  }

  function handoverFormHTML() {
    return '<div class="sheet"><h3>تسليم موقع</h3>' + dateField(todayISO(), '') +
        '<div class="field"><label>رقم الموقع</label><input id="nwSite" maxlength="40" placeholder="مثال: 1240"></div>' +
        '<div class="field"><label>الكوردينيتور</label><input id="nwCoord" maxlength="40" placeholder="اختياري"></div></div>' +
      '<div class="sheet"><h3>ملاحظات</h3><div class="field">' +
        '<textarea id="nwNotes" rows="3" placeholder="أي ملاحظات على التسليم" style="' + taStyle() + '"></textarea></div></div>' +
      '<div class="sheet"><h3>الصور <span class="hint" id="nwPhotoCount">٠ صورة</span></h3>' +
        '<button class="btn btn-soft btn-wide" id="nwAddPhoto" type="button">📷 صوّر دلوقتي</button>' +
        '<div style="height:8px"></div>' +
        '<button class="btn btn-ghost btn-wide" id="nwGalPhoto" type="button">🖼 اختار من الجاليري</button>' +
        '<div style="height:8px"></div>' +
        '<button class="btn btn-soft btn-wide" id="nwToolsBtn" type="button">🧰 من مكتبة الأدوات</button>' +
        '<input type="file" id="nwFilePhotos" accept="image/*" multiple class="hidden">' +
        '<input type="file" id="nwFileCam" accept="image/*" capture="environment" class="hidden">' +
        '<div class="hint hidden" id="nwPhotoOrderHint">دوس مطوّل على الصورة واسحبها علشان تغيّر ترتيبها</div>' +
        '<div id="nwPhotos"></div><div class="sr-photo-order" id="nwPhotoOrderStatus" aria-live="polite"></div>' +
        '<div class="hint" id="nwPhotoEmpty">مفيش صور لسه — اضغط «إضافة صورة»</div></div>';
  }

  async function exportSurveyFile() {
    const msg = $('#nwMsg');
    msg.textContent = '';
    const date = dateVal('#nwDate') || todayISO();
    const f = {};
    $$('#nwBody [data-f]').forEach((inp) => {
      const v = (inp.value || '').trim();
      if (v) f[inp.getAttribute('data-f')] = v;
    });
    if (!Object.keys(f).length) { msg.textContent = 'اكتب بيانات السيرفي الأول'; return; }
    const now = Date.now();
    const rec = { v: 1, id: 'srv-' + now.toString(36), date, f, notes: ($('#nwNotes') ? $('#nwNotes').value : '').trim(), photos: (state.newPhotos || []).map((p) => p.src), createdAt: now, updatedAt: now };
    const blob = new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'سيرفي-' + date + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
    toast('اتصدّر ملف السيرفي');
  }

  async function saveNew() {
    const k = state.newKind;
    const msg = $('#nwMsg');
    const btn = $('#nwSave');
    msg.textContent = '';
    const now = Date.now();
    const notes = ($('#nwNotes') ? $('#nwNotes').value : '').trim();
    const date = dateVal('#nwDate') || todayISO();
    let payload, title, ref, recDate;

    if (k === 'handover') {
      /* v146: التسليم بقى ليه حفظه الخاص — الموقع والكوردينيتور والملاحظات والصور */
      const site = ($('#nwSite') ? $('#nwSite').value : '').trim();
      const coord = ($('#nwCoord') ? $('#nwCoord').value : '').trim();
      const photos = (state.newPhotos || []).map((p) => p.src);
      if (!site && !notes && !photos.length) { msg.textContent = 'اكتب رقم الموقع أو ملاحظة، أو ضيف صورة — الأول'; return; }
      payload = {
        v: 1, id: 'hnd-' + now.toString(36), date, site, coord, notes, photos,
        tech_name: (state.user && state.user.name) || '', tech_empno: (state.user && state.user.empno) || '',
        createdAt: now, updatedAt: now,
      };
      title = 'تسليم موقع' + (site ? ' — ' + site : ' — ' + fmtDate(date));
      ref = site || '';
      recDate = date;
    } else if (k === 'survey') {
      const f = {};
      $$('#nwBody [data-f]').forEach((inp) => {
        const v = (inp.value || '').trim();
        if (v) f[inp.getAttribute('data-f')] = v;
      });
      if (!Object.keys(f).length && !notes) { msg.textContent = 'اكتب بيانات السجل الأول'; return; }
      let photos = (state.newPhotos || []).map((p) => p.src);
      if (state.numOnSave && photos.length) {
        const btn0 = $('#nwSaveNum');
        if (btn0) btn0.disabled = true;
        if (msg) msg.textContent = 'بيطبع الأرقام على الصور…';
        const burned = [];
        for (let pi = 0; pi < photos.length; pi++) burned.push(await burnPhotoNumber(photos[pi], pi + 1));
        photos = burned;
        state.photosNumberedNow = true;
        if (msg) msg.textContent = '';
        if (btn0) btn0.disabled = false;
      }
      const numberedFlag = !!state.photosNumberedNow || !!state.editRec && false;
      state.photosNumberedNow = false;
      payload = { v: 1, id: 'srv-' + now.toString(36), date, f, notes, photos, photos_numbered: numberedFlag, tech_name: (state.user && state.user.name) || '', tech_empno: (state.user && state.user.empno) || '', createdAt: now, updatedAt: now };
      title = 'سيرفي' + (f.site ? ' — موقع ' + f.site : ' — ' + fmtDate(date));
      ref = f.site || '';
      recDate = date;
    } else if (k === 'timesheet') {
      const kind = ($('#nwKind') ? $('#nwKind').value : 'work') || 'work';
      const d = { ts: now, kind };
      if (kind === 'work') {
        d.site = ($('#nwSite').value || '').trim();
        d.from = $('#nwFrom').value || '';
        d.to = $('#nwTo').value || '';
        d.gov = ($('#nwGov').value || '').trim();
        d.notes = notes;
        d.bonus = ($('#nwBonus').value || '') === 'yes' ? 'yes' : '';
        d.bonusNum = d.bonus ? ($('#nwBonusNum').value || '') : '';
        d.travel = ($('#nwTravel').value || '') === 'yes' ? 'yes' : '';
        d.travelNum = d.travel ? ($('#nwTravelNum').value || '') : '';
        d.extra = ($('#nwExtra').value || '') === 'yes' ? 'yes' : '';
        d.extraNum = d.extra ? ($('#nwExtraNum').value || '') : '';
        d.extraWhy = d.extra ? ($('#nwExtraWhy').value || '') : '';
        /* v156: تجميد مبلغ الحافز/البدل بسعر اليوم المسجّل نفسه — تغيير السعر بعدين مش بيرجع يغيّره */
        if (d.bonus === 'yes') d.bonusAmt = Math.round((Number(d.bonusNum || 0) || 0) * tsRateAt('bonus', date));
        if (d.travel === 'yes') {
          const rawAmt = String(($('#nwTravelAmt') || {}).value || '').replace(/[^0-9.\-]/g, '');
          const manual = parseFloat(rawAmt);
          d.travelAmt = (isFinite(manual) && manual > 0)
            ? Math.round(manual * 100) / 100
            : Math.round((Number(d.travelNum || 0) || 0) * tsRateAt('travel', date));
        }
        if (d.extra === 'yes' && needSalary()) { msg.textContent = 'سجّل مرتبك الأول من شاشة «الرقم الوظيفي والمرتب» عشان نقدر نحسب اليوم الإضافي'; return; }
        const hasAny = d.site || d.notes || d.extra || d.bonus || d.travel;
        if (!hasAny) { msg.textContent = 'اليوم فاضي — مفيش حاجة تتحفظ'; return; }
      } else if (kind === 'course') {
        d.course = ($('#nwCourse').value || '').trim();
        d.from = $('#nwFrom').value || '';
        d.to = $('#nwTo').value || '';
        d.notes = notes;
      } else {
        d.notes = notes;
      }
      /* بيانات صاحب اليوم جوّه السجل — الطباعة بتاخدها من هنا مش من اللي فاتح التطبيق */
      d.tech_name = (state.user && state.user.name) || '';
      d.tech_empno = (state.user && state.user.empno) || '';
      payload = d;
      title = (TS_KINDS[kind] || 'تايم شيت') + ' — ' + fmtDate(date);
      ref = date;
      recDate = date;
    } else if (k === 'distribution') {
      const canDist = state.user && (state.user.role === 'admin' || state.user.role === 'manager' || (state.user.role === 'coordinator' && (state.grants || []).includes('distribution')));
      if (!canDist) { msg.textContent = 'مالكش صلاحية خطة التوزيع'; return; }
      if (!state.distPeople) { msg.textContent = 'مفيش توزيع أفراد لليوم ده — اعمله الأول'; return; }
      if (distConflicts().length) { msg.textContent = 'توزيع اليوم فيه تعارض (فريق + حالة) — حله الأول'; return; }
      const dp = distPayload();
      if (!dp.teams.length) { msg.textContent = 'ضيف فريق الأول'; return; }
      payload = dp;
      title = 'خطة التوزيع — ' + fmtDate(dp.date);
      ref = dp.date;
      recDate = dp.date;
    } else if (k === 'custody') {
      const items = [];
      $$('#nwItems .cu-row').forEach((r) => {
        const i = parseInt(r.getAttribute('data-i'), 10);
        const amt = parseFloat((r.querySelector('.cu-amt').value || '').replace(/[^0-9.\-]/g, ''));
        const note = (r.querySelector('.cu-note').value || '').trim();
        items.push({ name: CU_ITEMS[i], amount: isFinite(amt) ? amt : 0, note });
      });
      const total = items.reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const ibt = ($('#nwIbt') ? $('#nwIbt').value : '').trim();
      const site = ($('#nwSite') ? $('#nwSite').value : '').trim();
      const coord = ($('#nwCoord') ? $('#nwCoord').value : '') || '';
      const any = items.some((it) => it.amount || it.note) || notes || site || ibt;
      if (!any) { msg.textContent = 'مفيش أي مبلغ أو ملاحظة — اكتب حاجة الأول'; return; }
      if ((state.coordList || []).length && !coord) { msg.textContent = 'اختار الكوردينيتور الأول'; return; }
      const techSel = $('#nwTech');
      const techId = techSel ? String(techSel.value || '') : '';
      const techOpt = (state.techOpts || []).find((u) => u.id === techId) || null;
      if ((state.techOpts || []).length && !techId) { msg.textContent = 'اختار الفني الأول'; return; }
      const techName = techOpt ? String(techOpt.name || '') : ((state.user && state.user.name) || '');
      const techEmp = techOpt ? String(techOpt.empno || '') : ((state.user && state.user.empno) || '');
      payload = { id: 'cu-' + now.toString(36), date, ibt, site, coord, coord_empno: ((state.coordMap || {})[coord] || ''), tech_id: techId, tech_name: techName, tech_empno: techEmp, items, total, notes, ts: now };
      title = 'تسوية عهدة' + (site ? ' — موقع ' + site : (ibt ? ' — ' + ibt : ''));
      ref = site || ibt;
      recDate = date;
    } else {
      const site = ($('#nwSite') ? $('#nwSite').value : '').trim();
      if (!site && !notes) { msg.textContent = 'اكتب رقم الموقع أو ملاحظة'; return; }
      payload = { id: 'ho-' + now.toString(36), date, site, coord: ($('#nwCoord') ? $('#nwCoord').value : '') || '', notes, ts: now };
      title = 'تسليم موقع' + (site ? ' — موقع ' + site : '');
      ref = site;
      recDate = date;
    }

    /* الملاحظة الصوتية بتحفظ مع السجل (لو فيه واحدة) */
    try {
      if (state.newAudio && state.newAudio.dataUrl) {
        payload.noteAudio = state.newAudio.dataUrl;
        payload.noteAudioMs = Math.round(Number(state.newAudio.ms || 0));
      } else if (payload && ('noteAudio' in payload)) {
        delete payload.noteAudio;
        delete payload.noteAudioMs;
      }
    } catch (e) { /* تجاهل */ }

    /* رفع شغل السيرفيه / التسليم: لازم إذن الموقع، والإحداثيات لو جت تتسجل مع السجل */
    if (k === 'survey' || k === 'handover') {
      /* v137: إذن الموقع مطلوب ومحاول كل مرة، بس الشغل ما يضيعش — السجل بيتحفظ مسودة من غير موقع */
      const g = await ensureGeoForAction();
      payload.geo = g.coords || null;
      payload.geo_ok = !!g.coords;
      payload.geo_at = Date.now();
      payload.draft = !g.coords;
      if (!g.coords) { try { toast('اتحفظ كمسودة من غير موقع — حدّد الموقع عشان يبقى سجل كامل'); } catch (e) { /* تجاهل */ } }
    }

    const editId = state.editId || null;
    if (editId) { try { payload.id = (state.editRec && state.editRec.payload && state.editRec.payload.id) || payload.id; } catch (e) {} }
    /* يوم تايم شيت متسجل قبل كده: بنحدّث نفس السجل بدل ما نعمل نسخة جديدة */
    let saveId = editId || payload.id;
    let mergedDay = false;
    if (!editId && k === 'timesheet') {
      try {
        const ex = { records: await tsMineRecords() };
        const dayKey = String(recDate || '').slice(0, 10);
        /* v148: بنحدّث سجلنا إحنا بس — سجل حد تاني ما يتكتبش فوقه */
        const dup = (ex.records || []).find((rr) => rr && String(rr.date || '').slice(0, 10) === dayKey && recBelongsTo(rr, currentWho()));
        if (dup && dup.id) {
          saveId = dup.id;
          mergedDay = true;
          try { payload.id = (dup.payload && dup.payload.id) || payload.id; } catch (e) {}
        }
      } catch (e) { /* لو الفحص فشل، بنحفظ عادي */ }
    }
    btn.disabled = true;
    try {
      const body = { kind: k, id: saveId, date: recDate, ref, title, payload };
      let d;
      try {
        d = await api('/api/records', { method: 'POST', body });
      } catch (e0) {
        /* سجل كبير: بنعيد ضغط الصور مرة واحدة وأصغر، بدل ما السجل كله يضيع */
        if (k !== 'survey' || !Array.isArray(payload.photos) || !payload.photos.length || !isTooLargeError(e0)) throw e0;
        toast('السجل كبير — بضغط الصور تاني');
        const smaller = [];
        const toolIdx = {};
        (state.newPhotos || []).forEach((pp, pi) => { if (pp && pp.tool) toolIdx[pi] = 1; });
        for (let si = 0; si < payload.photos.length; si++) {
          const src = payload.photos[si];
          if (toolIdx[si]) { smaller.push(src); continue; }
          try { smaller.push(await reencodeSmall(src)); } catch (e1) { smaller.push(src); }
        }
        payload.photos = smaller;
        payload.photos_shrunk = 1;
        d = await api('/api/records', { method: 'POST', body });
      }
      state.editId = null;
      state.editRec = null;
      toast(editId ? 'اتحدّث السجل' : (mergedDay ? 'اتحدّث اليوم' : (k === 'timesheet' ? 'اليوم اتحفظ' : (k === 'custody' ? 'التسوية اتحفظت' : 'اتحفظ السجل'))));
      state.kind = k;
      state.mode = 'list';
      await refreshMeta();
      await goHome();
      openRecord(d.id);
      maybeRunPendingUpdate();
    } catch (e) {
      msg.textContent = e.message;
      btn.disabled = false;
    }
  }

  /* v137: تحديد موقع سجل محفوظ كمسودة، وبعدها يبقى سجل كامل */
  async function geoFixRecord(r, quiet) {
    try {
      const g = await ensureGeoForAction();
      if (!g || !g.coords) { if (!quiet) toast('الموقع لسه مش متاح — اسمح بالموقع وجرب تاني'); return false; }
      const p = Object.assign({}, r.payload || {});
      p.geo = g.coords;
      p.geo_ok = true;
      p.geo_at = Date.now();
      p.draft = false;
      await api('/api/records', { method: 'POST', body: { kind: r.kind, id: r.id, date: r.date, ref: r.ref || '', title: r.title || '', payload: p } });
      toast('اتسجل الموقع — السجل بقى كامل');
      try { await loadRecords(); } catch (e) { /* تجاهل */ }
      try { await openRecord(r.id); } catch (e) { /* تجاهل */ }
      return true;
    } catch (e) {
      if (!quiet) toast(e.message || 'مش قادر أحدّث السجل');
      return false;
    }
  }

  /* ---------- عرض سجل ---------- */
  async function openRecord(id) {
    show('scr-record');
    state.viewId = id;
    $('#rcTitle').textContent = 'بيحمّل…';
    $('#rcSub').textContent = '';
    setHTML($('#rcBody'), '');
    try {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const r = d.record;
      const p = r.payload || {};
      setRoute('record/' + encodeURIComponent(id));
      $('#rcTitle').textContent = r.title || id;
      $('#rcSub').textContent = KIND_LABEL[r.kind] + ' · ' + fmtDate(r.date);
      let html = '';
      let distSites = null;
      if (r.kind === 'distribution') {
        distSites = {};
        try {
          const sd = await api('/api/records?kind=survey&scope=all');
          (sd.records || []).forEach((x) => {
            const st = String(x.p_site || (payloadOf(x).f || {}).site || x.ref || '').trim();
            if (st) distSites[st] = 1;
          });
        } catch (e) { /* مفيش سيرفيهات */ }
      }
      const noGeo = (r.kind === 'survey' || r.kind === 'handover') && p && p.geo_ok === false;
      if (r.kind === 'survey') html = renderSurvey(p, r);
      else if (r.kind === 'timesheet') html = renderTimesheet(p, r);
      else if (r.kind === 'custody') html = renderCustody(p);
      else if (r.kind === 'distribution') html = renderDistribution(p, r, distSites);
      else html = renderHandover(p, r);
      /* زرار مشاركة واضح فوق الملخص — بيبعت الورقة نفسها كصورة */
      html = (noGeo
        ? '<div class="sec" style="padding:12px 14px 2px"><div class="alert-card" style="display:block;text-align:right;background:#fee2e2;border-color:#fca5a5">' +
            '<b style="color:#b91c1c">مسودة — السجل محفوظ من غير موقع</b>' +
            '<div class="hint" style="font-size:12.5px">الشغل محفوظ ومش هيضيع، بس السجل مش كامل ومش بيتبعت لحد لحد ما الموقع يتحدد.</div>' +
            '<button class="btn btn-primary btn-wide" id="rcFixGeo" style="margin-top:8px">حدّد الموقع دلوقتي</button></div></div>'
        : '') +
        '<div class="sec" style="padding:12px 14px 2px">' +
        (r.kind === 'distribution' ? '<button class="btn btn-primary btn-wide" id="rcShareDist">شارك خطة اليوم (صورة)</button>' +
          '<button class="btn btn-soft btn-wide" id="rcShareSum" style="margin-top:8px">شارك الملخص (صورة)</button>' : '') +
        (r.kind === 'distribution' || !canTakeCopy(r) ? '' : '<button class="btn btn-primary btn-wide" id="rcShareBig">' +
        (r.kind === 'custody' ? 'شارك ورقة التسوية' : (r.kind === 'survey' ? 'شارك الملف المضغوط (PDF + صور)' : 'شارك السجل')) +
        '</button>') +
        (r.kind === 'survey' && canTakeCopy(r) ? '<button class="btn btn-soft btn-wide" id="rcDownload" style="margin-top:8px">تحميل (تقرير PDF + الصور)</button>' : '') +
        (r.kind === 'survey' ? '<button class="btn btn-ghost btn-wide" id="rcCompare" style="margin-top:8px">⇄ قارن بسيرفي تاني لنفس الموقع</button>' : '') +
        ((r.kind === 'survey' || r.kind === 'handover') && r.can_edit
          ? '<button class="btn btn-soft btn-wide" id="rcEditSurvey" style="margin-top:8px">تعديل البيانات والملاحظات</button>' : '') +
        ((isBossRole() || (state.user && state.user.role === 'coordinator')) && (r.kind === 'survey' || r.kind === 'handover')
          ? '<button class="btn btn-soft btn-wide" id="rcAssignTech" style="margin-top:8px">إعادة فتح / تعيين فني</button>' : '') +
        '</div>' + html;
      if (p && p.noteAudio) {
        html += '<div class="sheet"><h3>ملاحظة صوتية</h3>' +
          '<audio controls preload="metadata" style="width:100%" src="' + String(p.noteAudio) + '"></audio></div>';
      }
      html += '<div class="sheet" id="rcHistory"><h3>سجل التعديلات</h3><div class="hint">بيحمّل…</div></div>';
      setHTML($('#rcBody'), html);
      if (noGeo) {
        /* السجل مسودة: الإرسال مقفول، ومحاولة تحديد الموقع كل مرة يتفتح السجل ده */
        setTimeout(() => {
          ['#rcShareBig', '#rcDownload'].forEach((sel) => {
            const b = $(sel);
            if (!b) return;
            b.style.opacity = '.55';
            b.onclick = () => { toast('السجل مسودة من غير موقع — حدّد الموقع الأول'); };
          });
          const fx = $('#rcFixGeo');
          if (fx) fx.onclick = () => { fx.disabled = true; geoFixRecord(r).catch(() => { fx.disabled = false; }); };
        }, 0);
        setTimeout(() => { geoFixRecord(r, true).catch(() => {}); }, 500);
      }
      (async () => {
        const box = $('#rcHistory');
        if (!box) return;
        try {
          const d = await api('/api/records/' + encodeURIComponent(id) + '/history');
          const rows = (d && d.history) || [];
          box.innerHTML = '<h3>سجل التعديلات</h3>' + (rows.length
            ? rows.map(historyRowHTML).join('')
            : '<div class="hint">مفيش حركة مسجلة على السجل ده.</div>')
            + '<div class="hint" style="margin-top:6px">ده جوه التطبيق بس — مش بيطلع في التقرير المطبوع ولا في التصدير.</div>';
        } catch (e) {
          box.innerHTML = '<h3>سجل التعديلات</h3><div class="hint">مش قادر أجيب السجل دلوقتي.</div>';
        }
      })();
      const sb = $('#rcShareBig');
      if (sb) sb.onclick = () => { sb.disabled = true; shareRecord(id).finally(() => { sb.disabled = false; }); };
      const sd1 = $('#rcShareDist');
      if (sd1) sd1.onclick = () => { sd1.disabled = true; shareDistPlan(id, 'plan').finally(() => { sd1.disabled = false; }); };
      const sd2 = $('#rcShareSum');
      if (sd2) sd2.onclick = () => { sd2.disabled = true; shareDistPlan(id, 'summary').finally(() => { sd2.disabled = false; }); };
      $$('#rcBody [data-rcmvsend]').forEach((btn) => {
        btn.onclick = async () => {
          const ti = Number(btn.getAttribute('data-rcmvsend'));
          const tm = document.querySelector('#rcBody [data-rcmvtime="' + ti + '"]');
          const nm = document.querySelector('#rcBody [data-rcmvnotes="' + ti + '"]');
          const t = String((tm ? tm.value : '') || '').trim();
          const n = String((nm ? nm.value : '') || '').trim();
          if (!t) { toast('اكتب ميعاد التحرك الأول'); return; }
          btn.disabled = true;
          try {
            const d = await sendMoveNow(id, ti, t, n);
            const sent = Number((d && d.sent) || 0);
            const un = (d && d.unmatched) || [];
            toast('اتبعت لتيم ' + toAr(ti + 1) + ' — ' + toAr(sent) + ' واحد' + (un.length ? ' · مش لاقي حساب: ' + un.slice(0, 3).join('، ') : ''));
            openRecord(id);
          } catch (e) { toast((e && e.message) || 'الإرسال فشل'); }
          btn.disabled = false;
        };
      });
      const dl = $('#rcDownload');
      if (dl) dl.onclick = () => { dl.disabled = true; downloadRecordZip(id).finally(() => { dl.disabled = false; }); };
      const cmpBtn = $('#rcCompare');
      if (cmpBtn) cmpBtn.onclick = () => openCompare(id, r);
      const esBtn = $('#rcEditSurvey');
      if (esBtn) esBtn.onclick = () => editSurveyData(r, p);
      const asBtn = $('#rcAssignTech');
      if (asBtn) asBtn.onclick = () => assignTechSheet(r);
      const tsEd = $('#tsEditBtn');
      if (tsEd) tsEd.onclick = () => editRecord(id);
      const tsDel = $('#tsDelBtn');
      if (tsDel) tsDel.onclick = () => deleteDayRecord(id, r);
      try {
        const shots = Array.prototype.slice.call(document.querySelectorAll('#rcBody .ph-shot'));
        const plist = (Array.isArray(p.photos) ? p.photos : [])
          .map((ph) => (typeof ph === 'string' ? ph : (ph && (ph.src || ph.data || ph.url)) || ''))
          .filter(Boolean);
        shots.forEach((el) => {
          el.onclick = () => openPhotoViewer(plist, Number(el.getAttribute('data-i')) || 0);
        });
      } catch (e) { /* تجاهل */ }

    } catch (e) {
      $('#rcTitle').textContent = 'خطأ';
      setHTML($('#rcBody'), '<div class="empty">' + esc(e.message) + '</div>');
    }
  }


  /* ---------- مقارنة سيرفيين لنفس الموقع ---------- */
  function surveySiteOf(r) {
    const p = payloadOf(r) || {};
    const f = p.f || {};
    return String(r.p_site || f.site || r.ref || '').trim();
  }
  function cmpClose() { const old = document.getElementById('cmpBox'); if (old) old.remove(); }
  async function openCompare(id, rec) {
    const site = surveySiteOf(rec);
    if (!site) { toast('مفيش رقم موقع في السجل ده'); return; }
    let all = (state.records || []).filter((x) => x.kind === 'survey' && surveySiteOf(x) === site && x.id !== id);
    if (!all.length) {
      try {
        const d = await api('/api/records?kind=survey&scope=all');
        all = (d.records || []).filter((x) => surveySiteOf(x) === site && x.id !== id);
      } catch (e) { all = []; }
    }
    if (!all.length) { toast('مفيش سيرفي تاني للموقع ' + site); return; }
    all.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    cmpClose();
    const el = document.createElement('div');
    el.id = 'cmpBox';
    el.className = 'cmp';
    el.innerHTML = '<div class="cmp-bar"><b>سيرفيهات الموقع ' + esc(site) + '</b>' +
      '<button class="cmp-x" id="cmpClose" type="button" aria-label="قفل">✕</button></div>' +
      '<div class="cmp-list">' + all.map((x) =>
        '<button class="cmp-item" data-cmp="' + esc(x.id) + '"><b>' + esc(fmtDate(x.date)) + '</b><span>' +
        esc(String(payloadOf(x).tech_name || x.by_name || '')) + '</span></button>').join('') + '</div>';
    document.body.appendChild(el);
    el.querySelector('#cmpClose').onclick = cmpClose;
    el.querySelectorAll('[data-cmp]').forEach((b) => {
      b.onclick = async () => {
        const otherId = b.getAttribute('data-cmp');
        b.disabled = true;
        try {
          const d = await api('/api/records/' + encodeURIComponent(otherId));
          showCompare(rec, d.record);
        } catch (e) { toast((e && e.message) || 'مش قادر أقرا السجل'); b.disabled = false; }
      };
    });
  }
  function showCompare(recA, recB) {
    let a = recA, bb = recB;
    if (String(a.date || '') > String(bb.date || '')) { a = recB; bb = recA; }
    const pa = payloadOf(a) || {}, pb = payloadOf(bb) || {};
    const fa = pa.f || {}, fb = pb.f || {};
    const rows = FIELDS.map((fd) => ({
      label: fd[1],
      a: String(fa[fd[0]] == null ? '' : fa[fd[0]]).trim(),
      b: String(fb[fd[0]] == null ? '' : fb[fd[0]]).trim(),
    }));
    const changed = rows.filter((r) => r.a !== r.b);
    const same = rows.filter((r) => r.a === r.b);
    const phA = Array.isArray(pa.photos) ? pa.photos : [];
    const phB = Array.isArray(pb.photos) ? pb.photos : [];
    const norm = (x) => (typeof x === 'string' ? x : (x && (x.src || x.data || x.url)) || '');
    const setA = {};
    phA.forEach((x) => { setA[norm(x)] = 1; });
    const newShots = phB.map(norm).filter((src) => src && !setA[src]);
    const notesChanged = String(pa.notes || '') !== String(pb.notes || '');
    cmpClose();
    const el = document.createElement('div');
    el.id = 'cmpBox';
    el.className = 'cmp';
    el.innerHTML =
      '<div class="cmp-bar"><b>اللي اتغير — موقع ' + esc(surveySiteOf(bb)) + '</b>' +
      '<button class="cmp-x" id="cmpClose" type="button" aria-label="قفل">✕</button></div>' +
      '<div class="cmp-dates">' + esc(fmtDate(a.date)) + ' ← ' + esc(fmtDate(bb.date)) + '</div>' +
      '<div class="cmp-body">' +
        (changed.length ? changed.map((r) =>
          '<div class="cmp-row"><div class="cmp-lab">' + esc(r.label) + '</div>' +
          '<div class="cmp-old">' + esc(r.a || '—') + '</div>' +
          '<div class="cmp-new">' + esc(r.b || '—') + '</div></div>').join('')
          : '<div class="empty">مفيش أي بند اتغير بين السجلين.</div>') +
        (notesChanged ? '<div class="cmp-row"><div class="cmp-lab">ملاحظات</div>' +
          '<div class="cmp-old">' + esc(pa.notes || '—') + '</div>' +
          '<div class="cmp-new">' + esc(pb.notes || '—') + '</div></div>' : '') +
        '<div class="cmp-photos"><b>الصور: ' + toAr(phA.length) + ' ← ' + toAr(phB.length) + '</b>' +
          (newShots.length ? '<div class="cmp-shots">' + newShots.slice(0, 12).map((src) => '<img src="' + esc(src) + '" alt="">').join('') + '</div>'
            : '<div class="hint">مفيش صور جديدة</div>') +
        '</div>' +
        (same.length ? '<details class="cmp-same"><summary>بنود زي ما هي (' + toAr(same.length) + ')</summary>' +
          same.map((r) => '<div class="cmp-kv">' + esc(r.label) + ': ' + esc(r.b || '—') + '</div>').join('') + '</details>' : '') +
      '</div>';
    document.body.appendChild(el);
    el.querySelector('#cmpClose').onclick = cmpClose;
  }

  /* ---------- الرقم محروق جوه الصورة (مش أوفرلاي) ---------- */
  const PH_BURN_CACHE = {};
  function dataUrlToBlob(u) {
    const m = String(u || '').match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/);
    if (!m) return new Blob([], { type: 'image/jpeg' });
    const type = m[1] || 'image/jpeg';
    let bin = '';
    try { bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]); } catch (e) { bin = ''; }
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: type });
  }
  function burnPhotoNumber(src, n) {
    const key = String(n) + '|' + String(src).length + '|' + String(src).slice(-48);
    if (PH_BURN_CACHE[key]) return Promise.resolve(PH_BURN_CACHE[key]);
    return loadImg(src).then((im) => {
      if (!im) return src;
      const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
      if (!w || !h) return src;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d');
      g.drawImage(im, 0, 0, w, h);
      const S = Math.min(w, h);
      const rad = Math.max(16, Math.round(S * 0.055));
      const pad = Math.max(8, Math.round(S * 0.028));
      const cx = w - pad - rad, cy = pad + rad;
      g.save();
      g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.fillStyle = 'rgba(18,60,120,0.95)'; g.fill();
      g.lineWidth = Math.max(2, Math.round(rad * 0.14)); g.strokeStyle = '#ffffff'; g.stroke();
      g.fillStyle = '#ffffff';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 ' + Math.round(rad * 1.2) + 'px system-ui, Tahoma, Arial, sans-serif';
      g.fillText(toAr(n), cx, cy + Math.round(rad * 0.05));
      g.restore();
      const out = cv.toDataURL('image/jpeg', 0.9);
      PH_BURN_CACHE[key] = out;
      return out;
    }).catch(() => src);
  }
  /* ---------- تصدير السجل: ZIP فيه تقرير PDF منسق + الصور بترتيبها ---------- */
  function bytesFromDataUrl(u) {
    const m = String(u || '').match(/^data:[^;,]*(;base64)?,([\s\S]*)$/);
    if (!m) return new Uint8Array(0);
    let bin = '';
    try { bin = m[1] ? atob(m[2]) : decodeURIComponent(m[2]); } catch (e) { bin = ''; }
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function canvasJpegBytes(cv, q) { return bytesFromDataUrl(cv.toDataURL('image/jpeg', q || 0.92)); }
  function crc32(buf) {
    let c, crc = 0xFFFFFFFF;
    for (let n = 0; n < buf.length; n++) {
      c = (crc ^ buf[n]) & 0xFF;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      crc = (crc >>> 8) ^ c;
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function u16(n) { return new Uint8Array([n & 255, (n >>> 8) & 255]); }
  function u32(n) { return new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]); }
  function catBytes(list) {
    let total = 0;
    list.forEach((x) => { total += x.length; });
    const out = new Uint8Array(total);
    let at = 0;
    list.forEach((x) => { out.set(x, at); at += x.length; });
    return out;
  }
  function buildZip(files) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    files.forEach((f) => {
      const name = enc.encode(f.name);
      const data = f.data;
      const crc = crc32(data);
      const local = catBytes([
        u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), name,
      ]);
      parts.push(local, data);
      central.push(catBytes([
        u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0),
        u16(0), u16(0), u32(0), u32(offset), name,
      ]));
      offset += local.length + data.length;
    });
    const cd = catBytes(central);
    const end = catBytes([
      u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(cd.length), u32(offset), u16(0),
    ]);
    return new Blob([catBytes(parts), cd, end], { type: 'application/zip' });
  }
  function buildPdfFromJpegs(pages, wPx, hPx) {
    const enc = new TextEncoder();
    const chunks = [];
    const offsets = [];
    let len = 0;
    const push = (u8) => { chunks.push(u8); len += u8.length; };
    const str = (s) => push(enc.encode(s));
    const startObj = (n) => { offsets[n] = len; str(n + ' 0 obj\n'); };
    str('%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n');
    const n = pages.length;
    const kids = [];
    for (let i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    startObj(1); str('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    startObj(2); str('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>\nendobj\n');
    for (let i = 0; i < n; i++) {
      const pageObj = 3 + i * 3, contObj = 4 + i * 3, imgObj = 5 + i * 3;
      startObj(pageObj);
      str('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] ' +
        '/Resources << /XObject << /Im0 ' + imgObj + ' 0 R >> >> /Contents ' + contObj + ' 0 R >>\nendobj\n');
      const content = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q\n';
      startObj(contObj);
      str('<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream\nendobj\n');
      const jpg = pages[i];
      startObj(imgObj);
      str('<< /Type /XObject /Subtype /Image /Width ' + wPx + ' /Height ' + hPx +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n');
      push(jpg);
      str('\nendstream\nendobj\n');
    }
    const xrefPos = len;
    let xref = 'xref\n0 ' + (3 + n * 3) + '\n0000000000 65535 f \n';
    for (let i = 1; i <= 2 + n * 3; i++) {
      xref += String(offsets[i] || 0).padStart(10, '0') + ' 00000 n \n';
    }
    str(xref);
    str('trailer\n<< /Size ' + (3 + n * 3) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n');
    return new Blob(chunks, { type: 'application/pdf' });
  }

  /* تقرير السيرفي على صفحات A4 — نص عربي مرسوم بالكانفس عشان يطلع نضيف */
  async function surveyReportPages(rec) {
    const p = rec.payload || {};
    const f = p.f || {};
    const W = 1240, H = 1754, pad = 70, footH = 60;
    const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const enDate = (iso) => {
      const q = String(iso || '').split('-');
      if (q.length < 3) return String(iso || '');
      const m = EN_MONTHS[+q[1] - 1] || '';
      return (+q[2]) + ' ' + m + ' ' + q[0];
    };
    let logo = null;
    try { logo = await loadImg('../icon-192.png'); } catch (e) { logo = null; }
    const pages = [];
    let cv = null, g = null, y = 0;
    const newPage = (first) => {
      cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.direction = 'rtl';
      g.textBaseline = 'alphabetic';
      pages.push(cv);
      if (first) {
        if (logo) { const s = 92; g.drawImage(logo, W - pad - s, 48, s, s); }
        g.fillStyle = IMG_BLUE;
        g.textAlign = 'right';
        g.font = '800 44px ' + IMG_FONT;
        g.fillText('ابتكار', W - pad - 112, 94);
        g.fillStyle = '#6b7787';
        g.font = '600 21px ' + IMG_FONT;
        g.fillText('IBTIKAR for Telecommunication Services', W - pad - 112, 126);
        g.strokeStyle = IMG_BLUE; g.lineWidth = 4;
        g.beginPath(); g.moveTo(pad, 166); g.lineTo(W - pad, 166); g.stroke();
        y = 214;
        /* العنوان بالإنجليزي */
        g.save();
        g.direction = 'ltr';
        g.textAlign = 'right';
        g.fillStyle = '#0f172a';
        g.font = '800 44px ' + IMG_FONT;
        const site = String(f.site || rec.ref || '').trim();
        g.fillText(site ? ('Survey Report — Site ' + site) : 'Survey Report', W - pad, y);
        g.fillStyle = '#6b7787';
        g.font = '600 26px ' + IMG_FONT;
        g.fillText(enDate(p.date || rec.date), W - pad, y + 42);
        g.restore();
        y += 70;
        g.strokeStyle = '#dbe3ef'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(pad, y); g.lineTo(W - pad, y); g.stroke();
        y += 46;
      } else {
        y = 80;
      }
      return g;
    };
    const need = (h) => { if (y + h > H - footH - 24) newPage(false); };
    /* بند رأسي: اللابل في سطر، والقيمة تحته بلون تاني */
    const rowStack = (label, value) => {
      const v = String(value === undefined || value === null ? '' : value).trim();
      if (!v) return;
      g.font = '700 30px ' + IMG_FONT;
      const lines = wrapLines(g, v, W - pad * 2);
      const h = 30 + lines.length * 38 + 14;
      need(h);
      g.textAlign = 'right';
      g.fillStyle = '#8a94a6';
      g.font = '700 24px ' + IMG_FONT;
      g.fillText(label, W - pad, y);
      g.fillStyle = '#123c78';
      g.font = '700 30px ' + IMG_FONT;
      lines.forEach((ln, i) => { g.fillText(ln, W - pad, y + 36 + i * 38); });
      y += h;
    };
    newPage(true);
    GROUPS.forEach((grp) => {
      grp[1].forEach((k) => {
        const label = (FIELDS.find((x) => x[0] === k) || [k, k])[1];
        rowStack(label, f[k]);
      });
    });
    if (p.notes) {
      need(130);
      y += 10;
      g.textAlign = 'right';
      g.fillStyle = '#0f172a'; g.font = '800 32px ' + IMG_FONT;
      g.fillText('ملاحظات', W - pad, y);
      y += 46;
      const lines = wrapLines(g, String(p.notes), W - pad * 2);
      need(lines.length * 42 + 10);
      g.fillStyle = '#123c78'; g.font = '600 29px ' + IMG_FONT;
      lines.forEach((ln, i) => { g.fillText(ln, W - pad, y + i * 42); });
      y += lines.length * 42;
    }
    pages.forEach((page, i) => {
      const gg = page.getContext('2d');
      gg.direction = 'rtl';
      gg.strokeStyle = '#e5eaf2'; gg.lineWidth = 2;
      gg.beginPath(); gg.moveTo(pad, H - 58); gg.lineTo(W - pad, H - 58); gg.stroke();
      gg.fillStyle = '#8c99ac'; gg.font = '600 20px ' + IMG_FONT;
      gg.textAlign = 'center';
      gg.fillText('صفحة ' + toAr(i + 1) + ' من ' + toAr(pages.length), W / 2, H - 26);
    });
    return pages;
  }

  /* ---------- مكان التحميل: بيتسأل مرة واحدة وبيتفتكر ---------- */
  function fsDbOpen() {
    return new Promise((res, rej) => {
      try {
        const r = indexedDB.open('servefy-fs', 1);
        r.onupgradeneeded = () => { try { r.result.createObjectStore('dirs'); } catch (e) { /* موجود */ } };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    });
  }
  async function fsDirGet(key) {
    try {
      const db = await fsDbOpen();
      return await new Promise((res) => {
        const g = db.transaction('dirs', 'readonly').objectStore('dirs').get(key);
        g.onsuccess = () => res(g.result || null);
        g.onerror = () => res(null);
      });
    } catch (e) { return null; }
  }
  async function fsDirSet(key, val) {
    try {
      const db = await fsDbOpen();
      await new Promise((res) => {
        const tx = db.transaction('dirs', 'readwrite');
        tx.objectStore('dirs').put(val, key);
        tx.oncomplete = () => res();
        tx.onerror = () => res();
      });
    } catch (e) { /* تجاهل */ }
  }
  async function saveFilesSmart(files, folder, zipBlob) {
    if (typeof window.showDirectoryPicker === 'function') {
      try {
        const key = 'dir:' + ((state.user && state.user.id) || 'anon');
        let dir = await fsDirGet(key);
        let ok = false;
        if (dir && dir.queryPermission) {
          let perm = 'prompt';
          try { perm = await dir.queryPermission({ mode: 'readwrite' }); } catch (e) { perm = 'prompt'; }
          if (perm === 'granted') ok = true;
          else if (perm === 'prompt') {
            try { ok = (await dir.requestPermission({ mode: 'readwrite' })) === 'granted'; } catch (e) { ok = false; }
          }
        }
        if (!ok) { dir = await window.showDirectoryPicker({ mode: 'readwrite' }); await fsDirSet(key, dir); }
        const top = await dir.getDirectoryHandle(folder, { create: true });
        const inner = await top.getDirectoryHandle('Survey', { create: true });
        for (let i = 0; i < files.length; i++) {
          const parts = files[i].name.split('/');
          const fn = parts[parts.length - 1];
          const fh = await inner.getFileHandle(fn, { create: true });
          const w = await fh.createWritable();
          await w.write(new Blob([files[i].data]));
          await w.close();
        }
        toast('اتحفظ في الفولدر اللي اخترته');
        return true;
      } catch (e) {
        if (e && e.name === 'AbortError') return true;
      }
    }
    downloadBlob(zipBlob, folder + '.zip');
    toast('اتحمّل ملف ' + folder + '.zip');
    return false;
  }

  async function buildRecordZip(id) {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const r = d.record || {};
      const p = r.payload || {};
      const f = p.f || {};
      const site = String(f.site || r.ref || '').trim() || String(r.title || 'سجل').replace(/\s+/g, '-');
      const folder = site.replace(/[\\/:*?"<>|]+/g, '-');
      toast('بيجهّز الملفات…');
      const pages = await surveyReportPages(r);
      const jpegs = pages.map((cv) => canvasJpegBytes(cv, 0.92));
      const pdf = buildPdfFromJpegs(jpegs, pages[0].width, pages[0].height);
      const files = [{
        name: folder + '/Survey/' + folder + ' - تقرير.pdf',
        data: new Uint8Array(await pdf.arrayBuffer()),
      }];
      const photos = (Array.isArray(p.photos) ? p.photos : [])
        .map((ph) => (typeof ph === 'string' ? ph : (ph && (ph.src || ph.data || ph.url)) || ''))
        .filter(Boolean);
      const numbered = !!p.photos_numbered;
      for (let i = 0; i < photos.length; i++) {
        const src = numbered ? photos[i] : await burnPhotoNumber(photos[i], i + 1);
        const n2 = String(i + 1).padStart(2, '0');
        files.push({ name: folder + '/Survey/' + n2 + '.jpg', data: bytesFromDataUrl(src) });
      }
      const zip = buildZip(files);
      return { zip: zip, folder: folder, files: files };
  }
  async function downloadRecordZip(id) {
    try {
      const out = await buildRecordZip(id);
      await saveFilesSmart(out.files, out.folder, out.zip);
    } catch (e) { toast((e && e.message) || 'مش قادر أجهّز الملف'); }
  }
  async function shareRecordZip(id) {
    try {
      toast('بيجهّز الملف للمشاركة…');
      const out = await buildRecordZip(id);
      const file = new File([out.zip], out.folder + '.zip', { type: 'application/zip' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: out.folder }); return; }
        catch (e) { if (e && e.name === 'AbortError') return; }
      }
      downloadBlob(out.zip, out.folder + '.zip');
      toast('نزّلنا ' + out.folder + '.zip — اعمله مشاركة من الملفات');
    } catch (e) { toast((e && e.message) || 'مش قادر أجهّز الملف'); }
  }

  /* ---------- عارض الصور: عرض بس (مفيش أدوات تعديل) ---------- */
  function openPhotoViewer(list, start) {
    const photos = (list || []).filter(Boolean);
    if (!photos.length) return;
    let i = Math.max(0, Math.min(photos.length - 1, Number(start) || 0));
    const old = document.getElementById('phViewer');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'phViewer';
    el.className = 'phv';
    el.innerHTML =
      '<div class="phv-bar"><button class="phv-x" id="phvClose" type="button" aria-label="قفل">✕</button>' +
      '<span class="phv-count" id="phvCount"></span></div>' +
      '<div class="phv-stage" id="phvStage"><img id="phvImg" alt=""></div>' +
      '<button class="phv-nav phv-prev" id="phvPrev" type="button" aria-label="السابق">›</button>' +
      '<button class="phv-nav phv-next" id="phvNext" type="button" aria-label="التالي">‹</button>';
    document.body.appendChild(el);
    const img = el.querySelector('#phvImg');
    const cnt = el.querySelector('#phvCount');
    const paint = () => {
      img.src = photos[i];
      cnt.textContent = toAr(i + 1) + ' من ' + toAr(photos.length);
    };
    const go = (d) => { const n = i + d; if (n < 0 || n >= photos.length) return; i = n; paint(); };
    const onKey = (e) => {
      if (e.key === 'Escape') { close(); }
      else if (e.key === 'ArrowLeft') { go(1); }
      else if (e.key === 'ArrowRight') { go(-1); }
    };
    const close = () => {
      document.removeEventListener('keydown', onKey, true);
      el.remove();
      document.body.classList.remove('phv-open');
    };
    el.querySelector('#phvClose').onclick = close;
    el.querySelector('#phvPrev').onclick = () => go(-1);
    el.querySelector('#phvNext').onclick = () => go(1);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.id === 'phvStage') close();
    });
    let sx = 0, sy = 0;
    el.addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
    el.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) go(1); else go(-1); }
    });
    document.addEventListener('keydown', onKey, true);
    document.body.classList.add('phv-open');
    paint();
  }

  /* إعادة فتح سجل قديم وتعيين فني تاني عليه — نفس صلاحيات صاحب السجل، وكل حركة بتتسجل باسمه */
  async function assignTechSheet(r) {
    let techs = [];
    try {
      const d = await api('/api/techs');
      techs = d.techs || [];
    } catch (e) { toast('مش قادر أجيب قايمة الفنيين'); return; }
    const pl = r.payload || {};
    const assigned = Array.isArray(pl.assigned) ? pl.assigned.map((a) => a && a.id) : [];
    const avail = techs.filter((t) => t.id !== r.owner_id && assigned.indexOf(t.id) < 0);
    const el = document.createElement('div');
    el.className = 'picker';
    el.innerHTML = '<div class="picker-box" style="max-height:86vh;overflow:auto">' +
      '<h3>إعادة فتح / تعيين فني</h3>' +
      '<div class="hint" style="margin:0 4px 10px">الفني اللي هتعيّنه هيبقى له نفس صلاحيات صاحب السجل — يعدّل ويضيف ويحذف، وكل حركة بتتسجل باسمه ووقته في سجل التعديلات.</div>' +
      (avail.length
        ? avail.map((t) => '<button class="btn btn-soft btn-wide" data-tech="' + esc(t.id) + '" style="margin-bottom:8px">' + esc(t.name || t.username || '') + '</button>').join('')
        : '<div class="hint">مفيش فنيين متاحين للتعيين على السجل ده.</div>') +
      '<button class="btn btn-ghost btn-wide" data-cancel="1">إلغاء</button>' +
      '</div>';
    document.body.appendChild(el);
    el.addEventListener('click', async (ev) => {
      if (ev.target === el || (ev.target.closest && ev.target.closest('[data-cancel]'))) { el.remove(); return; }
      const b = ev.target.closest('[data-tech]');
      if (!b) return;
      b.disabled = true;
      try {
        await api('/api/records/' + encodeURIComponent(r.id) + '/assign', { method: 'POST', body: { user_id: b.getAttribute('data-tech') } });
        toast('الفني اتعيّن على السجل');
        el.remove();
        openRecord(r.id);
      } catch (e) {
        toast((e && e.message) || 'مش قادر أعيّن الفني');
        b.disabled = false;
      }
    });
  }

  /* تعديل بيانات السيرفي والملاحظات من غير ما الصور أو باقي الحقول تتأثر */
  function editSurveyData(r, p) {
    const src = p || {};
    const f = src.f || {};
    const el = document.createElement('div');
    el.className = 'picker';
    el.style.alignItems = 'flex-start';
    el.innerHTML = '<div class="picker-box" style="max-height:88vh;overflow:auto">' +
      '<h3>تعديل بيانات السيرفي</h3>' +
      '<div class="hint" style="margin:0 4px 10px">التعديل بيتسجل باسمك في سجل التعديلات جوه التطبيق.</div>' +
      FIELDS.map((x) => '<div class="field" style="margin-bottom:8px"><label>' + esc(x[1]) + '</label>' +
        '<input data-sf="' + esc(x[0]) + '" value="' + esc(f[x[0]] == null ? '' : f[x[0]]) + '" style="width:100%;padding:9px;border:1px solid #dde3ea;border-radius:9px"></div>').join('') +
      '<div class="field"><label>ملاحظات</label><textarea data-sfnotes style="width:100%;min-height:80px;padding:9px;border:1px solid #dde3ea;border-radius:9px">' + esc(src.notes || '') + '</textarea></div>' +
      '<button class="btn btn-primary btn-wide" id="sfSave" type="button">حفظ التعديل</button>' +
      '<div style="height:8px"></div>' +
      '<button class="btn btn-ghost btn-wide" id="sfCancel" type="button">إلغاء</button>' +
      '</div>';
    document.body.appendChild(el);
    const close = () => el.remove();
    el.querySelector('#sfCancel').onclick = close;
    const saveBtn = el.querySelector('#sfSave');
    saveBtn.onclick = async () => {
      const nf = Object.assign({}, f);
      el.querySelectorAll('[data-sf]').forEach((inp) => {
        const k = inp.getAttribute('data-sf');
        nf[k] = String(inp.value || '').trim();
      });
      const notesEl = el.querySelector('[data-sfnotes]');
      const payload = Object.assign({}, src, { f: nf, notes: String((notesEl && notesEl.value) || '').trim() });
      saveBtn.disabled = true;
      try {
        await api('/api/records/' + encodeURIComponent(r.id), {
          method: 'PATCH',
          body: { kind: r.kind, title: r.title, date: r.date, ref: r.ref, payload },
        });
        toast('التعديل اتحفظ');
        close();
        openRecord(r.id);
      } catch (e) {
        toast((e && e.message) || 'مش قادر أحفظ التعديل');
        saveBtn.disabled = false;
      }
    };
  }

  function renderSurvey(p, r) {
    const f = p.f || {};
    let out = '<div class="sheet"><h3>بيانات السيرفي</h3>' +
      '<div class="kv"><span class="k">التاريخ</span><span class="v">' + esc(fmtDate(p.date || r.date)) + '</span></div>';
    GROUPS.forEach((g) => {
      const rows = g[1].filter((k) => {
        const v = f[k];
        return v !== undefined && v !== null && String(v).trim() !== '';
      });
      if (!rows.length) return;
      out += '</div><div class="sheet"><h3>' + esc(g[0]) + '</h3>';
      rows.forEach((k) => {
        const label = (FIELDS.find((x) => x[0] === k) || [k, k])[1];
        out += '<div class="kv"><span class="k">' + esc(label) + '</span><span class="v">' + esc(f[k]) + '</span></div>';
      });
    });
    out += '</div>';
    if (p.notes) out += '<div class="sheet"><h3>ملاحظات</h3><div class="note">' + esc(p.notes) + '</div></div>';
    const photos = Array.isArray(p.photos) ? p.photos : [];
    if (photos.length) {
      out += '<div class="sheet"><h3>الصور (' + photos.length + ')</h3><div style="display:flex;flex-wrap:wrap;gap:8px">' +
        photos.map((ph, i) => {
          const src = typeof ph === 'string' ? ph : (ph && (ph.src || ph.data || ph.url)) || '';
          if (!src) return '';
          return '<div style="position:relative;display:inline-block">'
            + '<img loading="lazy" class="ph-shot" data-i="' + i + '" src="' + esc(src) + '" alt="" style="width:96px;height:96px;object-fit:cover;border-radius:10px;border:1px solid var(--line);cursor:zoom-in">'
            + '<span class="ph-num">' + toAr(i + 1) + '</span></div>';
        }).join('') + '</div></div>';
    }
    if (p.photos_omitted) out += '<div class="sheet"><h3>الصور</h3><div class="hint">' + p.photos_omitted + ' صورة موجودة في النسخة الأصلية على التليفون، واتسابت بره النسخة السحابية عشان الحجم.</div></div>';
    const asg = Array.isArray(p.assigned) ? p.assigned : [];
    out += '<div class="sheet"><h3>الفنيين على السجل</h3>' +
      '<div class="kv"><span class="k">الفني الأصلي</span><span class="v">' + esc(p.tech_name || (r && r.by_name) || '—') + '</span></div>' +
      asg.map((a) => '<div class="kv"><span class="k">اتعيّن بعد كده</span><span class="v">' + esc((a && a.name) || '') +
        (a && a.at ? ' · ' + esc(fmtStamp(a.at)) : '') + (a && a.by_name ? ' · بواسطة ' + esc(a.by_name) : '') + '</span></div>').join('') +
      '</div>';
    return out;
  }

  function kvRow(k, v) {
    return '<div class="kv"><span class="k">' + esc(k) + '</span><span class="v">' + esc(v) + '</span></div>';
  }

  function renderTimesheet(p, r) {
    if (p && p.days) return renderTimesheetMonth(p);
    const kind = TS_KINDS[p.kind] || TS_KINDS.work;
    let out = '<div class="sheet"><h3>تايم شيت</h3>' +
      kvRow('نوع اليوم', kind) + kvRow('التاريخ', fmtDate(p.date || (r && r.date)));
    if (p.site) out += kvRow('الموقع', p.site);
    if (p.gov) out += kvRow('المدينة', p.gov);
    if (p.from && p.to) out += kvRow('الساعات', p.from + ' - ' + p.to);
    if (p.course) out += kvRow('الكورس', p.course);
    const bN = p.bonus === 'yes' ? Number(p.bonusNum || 0) : 0;
    const tN = p.travel === 'yes' ? Number(p.travelNum || 0) : 0;
    const eN = p.extra === 'yes' ? Number(p.extraNum || 0) : 0;
    if (bN) out += kvRow('حافز إنتاج', toAr(bN) + ' = ' + money(tsBonusAmount(p, r && r.date)) + ' جنيه');
    if (tN) out += kvRow('بدل سفر', toAr(tN) + ' = ' + money(tsTravelAmount(p, r && r.date)) + ' جنيه');
    if (eN) out += kvRow('يوم إضافي', (eN > 1 ? toAr(eN) + ' أيام' : 'يوم') + (p.extraWhy ? ' · ' + p.extraWhy : ''));
    out += '</div>';
    if (p.notes) out += '<div class="sheet"><h3>ملاحظات</h3><div class="note">' + esc(p.notes) + '</div></div>';
    if (r && r.can_edit) {
      out += '<div class="sec" style="padding:4px 14px 8px">' +
        '<button class="btn btn-primary btn-wide" id="tsEditBtn" type="button">تعديل سجل اليوم</button>' +
        '<button class="btn btn-soft btn-wide" id="tsDelBtn" type="button" style="margin-top:8px;color:#c0392b;border-color:#e6b3ac">حذف سجل اليوم</button>' +
        '</div>';
    }
    return out;
  }

  function renderTimesheetMonth(p) {
    const days = p.days || {};
    const nums = Object.keys(days).map(Number).sort((a, b) => a - b);
    let workDays = 0, bonus = 0, travel = 0;
    let rows = '';
    nums.forEach((n) => {
      const d = days[n] || {};
      const kind = TS_KINDS[d.kind] || TS_KINDS.work;
      if ((d.kind || 'work') === 'work') workDays++;
      const b = Number(d.bonusAmt || 0) || (d.bonus === 'yes' ? Number(d.bonusNum || 0) * RATES.bonus : 0);
      const t = Number(d.travelAmt || 0) || (d.travel === 'yes' ? Number(d.travelNum || 0) * RATES.travel : 0);
      bonus += b; travel += t;
      const meta = [];
      if (d.site) meta.push('موقع ' + d.site);
      if (d.from && d.to) meta.push(d.from + '-' + d.to);
      if (d.gov) meta.push(d.gov);
      if (b) meta.push('حافز ' + money(b));
      if (t) meta.push('بدل سفر ' + money(t));
      const dayDate = String(p.month || '') + '-' + pad2(n);
      const recOfDay = (state.records || []).filter((x) => x && x.kind === 'timesheet' && String(x.date || '').slice(0, 10) === dayDate)[0];
      rows += '<div class="tsrow" style="display:flex;align-items:center;gap:8px"><div style="flex:1"><b>' + n + '</b> ' + esc(kind) +
        (meta.length ? '<div class="hint" style="font-size:12px">' + esc(meta.join(' · ')) + '</div>' : '') +
        (d.notes ? '<div class="hint" style="font-size:12px">' + esc(d.notes) + '</div>' : '') +
        '</div>' +
        (recOfDay ? ('<button class="ops-btn" data-act="edit" data-id="' + esc(recOfDay.id) + '" type="button">✎</button>' +
          '<button class="ops-btn del" data-act="del" data-id="' + esc(recOfDay.id) + '" type="button">🗑</button>') : '') +
        '</div>';
    });
    const m = String(p.month || '').split('-');
    const title = m.length === 2 ? MONTHS_AR[+m[1] - 1] + ' ' + m[0] : String(p.month || '');
    return '<div class="sheet"><h3>تايم شيت ' + esc(title) + '</h3>' +
      '<div class="kv"><span class="k">أيام العمل</span><span class="v">' + workDays + ' من ' + nums.length + ' يوم مسجل</span></div>' +
      (bonus ? '<div class="kv"><span class="k">إجمالي الحافز</span><span class="v">' + money(bonus) + '</span></div>' : '') +
      (travel ? '<div class="kv"><span class="k">إجمالي بدل السفر</span><span class="v">' + money(travel) + '</span></div>' : '') +
      '</div><div class="sheet"><h3>الأيام</h3>' + (rows || '<div class="hint">مفيش أيام مسجلة.</div>') + '</div>';
  }

  function renderCustody(p) {
    const items = Array.isArray(p.items) ? p.items.filter((it) => (it && (Number(it.amount) || it.note))) : [];
    let rows = items.map((it) => (
      '<div class="kv"><span class="k">' + esc(cuItemName(it.name)) + (it.note ? '<br><span style="font-size:12px">' + esc(it.note) + '</span>' : '') +
      '</span><span class="v">' + money(it.amount) + '</span></div>'
    )).join('');
    return '<div class="sheet"><h3>تسوية عهدة</h3>' +
      '<div class="kv"><span class="k">التاريخ</span><span class="v">' + esc(fmtDate(p.date)) + '</span></div>' +
      (p.site ? '<div class="kv"><span class="k">رقم الموقع</span><span class="v">' + esc(p.site) + '</span></div>' : '') +
      (p.ibt ? '<div class="kv"><span class="k">IBT-Code</span><span class="v">' + esc(p.ibt) + '</span></div>' : '') +
      (p.coord ? '<div class="kv"><span class="k">الكوردينيتور</span><span class="v">' + esc(p.coord) + '</span></div>' : '') +
      '<div class="kv"><span class="k">الإجمالي</span><span class="v">' + money(p.total) + '</span></div>' +
      '</div><div class="sheet"><h3>البنود</h3>' + (rows || '<div class="hint">مفيش بنود بمبالغ.</div>') + '</div>' +
      (p.notes ? '<div class="sheet"><h3>ملاحظات</h3><div class="note">' + esc(p.notes) + '</div></div>' : '');
  }

  function renderHandover(p, r) {
    let out = '<div class="sheet"><h3>تسليم موقع</h3>' +
      kvRow('التاريخ', fmtDate(p.date || r.date));
    if (p.site) out += kvRow('رقم الموقع', p.site);
    if (p.coord) out += kvRow('الكوردينيتور', p.coord);
    if (p.tech_name) out += kvRow('الفني', p.tech_name);
    out += '</div>';
    if (p.notes) out += '<div class="sheet"><h3>ملاحظات</h3><div class="note">' + esc(p.notes) + '</div></div>';
    const photos = Array.isArray(p.photos) ? p.photos : [];
    if (photos.length) {
      out += '<div class="sheet"><h3>الصور (' + photos.length + ')</h3><div style="display:flex;flex-wrap:wrap;gap:8px">' +
        photos.map((ph, i) => {
          const src = typeof ph === 'string' ? ph : (ph && (ph.src || ph.data || ph.url)) || '';
          if (!src) return '';
          return '<div style="position:relative;display:inline-block">' +
            '<img loading="lazy" class="ph-shot" data-i="' + i + '" src="' + esc(src) + '" alt="" style="width:96px;height:96px;object-fit:cover;border-radius:10px;border:1px solid var(--line);cursor:zoom-in">' +
            '<span class="ph-num">' + toAr(i + 1) + '</span></div>';
        }).join('') + '</div></div>';
    }
    return out;
  }

  /* ---------- الاقتراحات ---------- */
  let _suggImg = '';
  let _suggAudio = '';
  let _suggRec = null;
  let _suggTimer = null;
  let _suggDur = 0;

  function suggShrink(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          const max = 1280;
          let w = im.width; let hh = im.height;
          if (w > max || hh > max) { const k = Math.min(max / w, max / hh); w = Math.round(w * k); hh = Math.round(hh * k); }
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = hh;
          cv.getContext('2d').drawImage(im, 0, 0, w, hh);
          res(cv.toDataURL('image/jpeg', 0.8));
        };
        im.onerror = () => rej(new Error('الصورة مش مقروءة'));
        im.src = String(fr.result || '');
      };
      fr.onerror = () => rej(new Error('الصورة مش مقروءة'));
      fr.readAsDataURL(file);
    });
  }

  function openSuggest() {
    _suggImg = ''; _suggAudio = ''; _suggDur = 0;
    const box = document.createElement('div');
    box.className = 'picker';
    box.id = 'suggPick';
    box.innerHTML = '<div class="picker-box" style="max-height:82vh;overflow:auto">' +
      '<h3 style="margin:0 0 4px">اقتراح</h3>' +
      '<div class="hint" style="margin:0 0 10px">هيتبعت باسم: ' + esc((state.user && (state.user.name || state.user.username)) || '') + (state.user && state.user.username ? ' (' + esc(state.user.username) + ')' : '') + '</div>' +
      '<div class="field"><label>اكتب اقتراحك</label><textarea id="sgText" rows="4" placeholder="إيه اللي نفسك يتغير أو يتضاف؟"></textarea></div>' +
      '<div class="field"><label>صورة (اختياري)</label><div class="row">' +
      '<button class="btn btn-sm btn-soft" id="sgImgBtn">اختار صورة</button>' +
      '<input type="file" id="sgImgIn" accept="image/*" class="hidden"><span class="hint" id="sgImgNote"></span></div></div>' +
      '<div class="field"><label>تسجيل صوتي (اختياري)</label><div class="row">' +
      '<button class="btn btn-sm btn-soft" id="sgRecBtn">ابدأ التسجيل</button><span class="hint" id="sgRecNote"></span></div>' +
      '<div class="hint" id="sgRecHint">لو سجلت صوت، ابدأ بكلمة تعرّف بنفسك.</div></div>' +
      '<button class="btn btn-primary btn-wide" id="sgSend" style="margin-top:10px">إرسال الاقتراح</button>' +
      '<button class="btn btn-ghost btn-wide" id="sgClose" style="margin-top:8px">إغلاق</button>' +
      '<div class="msg" id="sgMsg"></div></div>';
    document.body.appendChild(box);
    const close = () => {
      try { if (_suggRec && _suggRec.state === 'recording') _suggRec.stop(); } catch (e) { /* تجاهل */ }
      try { clearInterval(_suggTimer); } catch (e) { /* تجاهل */ }
      try { box.remove(); } catch (e) { /* تجاهل */ }
    };
    box.addEventListener('click', (ev) => { if (ev.target === box) close(); });
    $('#sgClose').onclick = close;

    const imgBtn = $('#sgImgBtn');
    const imgIn = $('#sgImgIn');
    const imgNote = $('#sgImgNote');
    imgBtn.onclick = () => imgIn.click();
    imgIn.onchange = async () => {
      const f = imgIn.files && imgIn.files[0];
      if (!f) return;
      imgNote.textContent = 'بيجهّز…';
      try {
        _suggImg = await suggShrink(f);
        imgNote.textContent = 'الصورة اتضافت';
      } catch (e) { imgNote.textContent = 'مش قادر أقرا الصورة'; _suggImg = ''; }
    };

    const recBtn = $('#sgRecBtn');
    const recNote = $('#sgRecNote');
    const canRec = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
    if (!canRec) { recBtn.classList.add('hidden'); recNote.textContent = 'التسجيل مش مدعوم على الجهاز ده'; }
    recBtn.onclick = async () => {
      if (_suggRec && _suggRec.state === 'recording') { try { _suggRec.stop(); } catch (e) { /* تجاهل */ } return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks = [];
        const mr = new MediaRecorder(stream);
        _suggRec = mr;
        _suggDur = 0;
        mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        mr.onstop = () => {
          clearInterval(_suggTimer);
          stream.getTracks().forEach((t) => { try { t.stop(); } catch (e) { /* تجاهل */ } });
          const type = mr.mimeType || 'audio/webm';
          const blob = new Blob(chunks, { type });
          const fr = new FileReader();
          fr.onload = () => {
            _suggAudio = String(fr.result || '');
            recNote.textContent = 'اتسجل ' + String(_suggDur) + ' ثانية';
            recBtn.textContent = 'سجّل تاني';
          };
          fr.readAsDataURL(blob);
        };
        mr.start();
        recBtn.textContent = 'وقّف التسجيل';
        _suggTimer = setInterval(() => {
          _suggDur += 1;
          recNote.textContent = String(_suggDur) + ' ثانية';
          if (_suggDur >= 60) { try { mr.stop(); } catch (e) { /* تجاهل */ } }
        }, 1000);
      } catch (e) {
        toast('محتاج إذن المايك عشان تسجل');
      }
    };

    $('#sgSend').onclick = async () => {
      const msg = $('#sgMsg');
      const btn = $('#sgSend');
      const text = ($('#sgText').value || '').trim();
      if (!text && !_suggImg && !_suggAudio) { msg.textContent = 'اكتب حاجة أو ضيف صورة أو تسجيل'; return; }
      btn.disabled = true;
      msg.textContent = 'بيبعت…';
      try {
        await api('/api/suggest', { method: 'POST', body: { text, img: _suggImg, audio: _suggAudio || '', dur: _suggDur } });
        toast('وصل الاقتراح — شكرًا');
        close();
      } catch (e) {
        msg.textContent = e.message || 'مش قادر أبعت';
        btn.disabled = false;
      }
    };
  }

  async function renderSuggestions(box) {
    box.innerHTML = '<div class="empty">بيحمّل…</div>';
    let d = null;
    try { d = await api('/api/suggest'); } catch (e) { box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; return; }
    const items = (d && d.items) || [];
    if (!items.length) { box.innerHTML = '<div class="empty">مفيش اقتراحات لسه.</div>'; return; }
    box.innerHTML = '<div class="sec"><h2>الاقتراحات (' + items.length + ')</h2><div class="sheet" style="padding:6px 12px">' +
      items.map((s) => '<div style="padding:10px 0;border-bottom:1px solid #eef2f7">' +
        '<div style="font-weight:700;font-size:14px">' + esc(s.name || s.user_name || '—') + '</div>' +
        '<div class="hint" style="font-size:12px">' + esc(s.username || '') +
        (s.role ? ' · ' + esc(ROLE_LABEL[s.role] || s.role) : '') + ' · ' +
        esc(new Date(Number(s.created_at) || 0).toLocaleString('ar-EG')) +
        (s.status === 'done' ? ' · <span style="color:#1a7f37">تم</span>' : ' · <b>جديد</b>') + '</div>' +
        (s.text ? '<div style="margin-top:4px;white-space:pre-wrap">' + esc(s.text) + '</div>' : '') +
        (s.img ? '<div style="margin-top:6px"><img src="' + s.img + '" alt="" style="max-width:100%;border-radius:10px;border:1px solid #dde3ea"></div>' : '') +
        (s.audio ? '<div class="hint" data-durlab="' + esc(s.id) + '" style="margin-top:6px">مدة التسجيل: ' + esc(String(Math.round(Number(s.dur) || 0))) + ' ثانية</div>' +
          '<audio controls preload="metadata" data-audio="' + esc(s.id) + '" src="' + s.audio + '" style="width:100%;margin-top:4px"></audio>' : '') +
        (s.status === 'done' ? '' : '<button class="btn btn-sm btn-soft" data-sdone="' + esc(s.id) + '" style="margin-top:6px">تم</button>') +
        '</div>').join('') + '</div></div>';
    /* بعض تسجيلات الويب بتوصل من غير مدة (Infinity) — بنقراها من الملف نفسه ونحدّث السطر */
    $$('#adBody audio[data-audio]').forEach((au) => {
      const lab = document.querySelector('[data-durlab="' + au.getAttribute('data-audio') + '"]');
      const paint = () => {
        if (!lab) return;
        if (isFinite(au.duration) && au.duration > 0) lab.textContent = 'مدة التسجيل: ' + String(Math.round(au.duration)) + ' ثانية';
      };
      au.addEventListener('loadedmetadata', () => {
        if (!isFinite(au.duration)) { try { au.currentTime = 1e101; } catch (e) { /* تجاهل */ } }
        paint();
      });
      au.addEventListener('durationchange', paint);
      au.addEventListener('seeked', () => { try { au.currentTime = 0; } catch (e) { /* تجاهل */ } paint(); });
    });
    $$('#adBody [data-sdone]').forEach((b) => {
      b.onclick = async () => {
        try {
          await api('/api/suggest/done', { method: 'POST', body: { id: b.getAttribute('data-sdone') } });
          renderSuggestions(box);
        } catch (e) { toast(e.message); }
      };
    });
  }

  /* ---------- الإدارة ---------- */
  function openAdmin(tab) {
    state.adminTab = ['users', 'perms', 'import', 'usage', 'suggest'].includes(tab) ? tab : 'users';
    setRoute('admin/' + state.adminTab);
    show('scr-admin');
    $('#adWho').textContent = state.user ? (state.user.name + ' · ' + state.user.username) : '';
    paintAdminTabs();
    renderAdmin();
  }

  function paintAdminTabs() {
    const boss = isBossRole();
    const adminOnly = state.user && state.user.role === 'admin';
    $$('#adTabs .tab').forEach((b) => {
      const tab = b.getAttribute('data-tab');
      const mgrTab = tab === 'users' || tab === 'perms';
      if (!mgrTab && !adminOnly) { b.classList.add('hidden'); } else { b.classList.remove('hidden'); }
      b.classList.toggle('on', b.getAttribute('data-tab') === state.adminTab);
      b.onclick = () => { state.adminTab = b.getAttribute('data-tab'); setRoute('admin/' + state.adminTab); paintAdminTabs(); renderAdmin(); };
    });
  }

  function renderAdmin() {
    const box = $('#adBody');
    if (!(state.user && state.user.role === 'admin') && state.adminTab !== 'users' && state.adminTab !== 'perms') state.adminTab = 'users';
    if (state.adminTab === 'users') return renderUsers(box);
    if (state.adminTab === 'perms') return renderPerms(box);
    if (state.adminTab === 'usage') return renderUsage(box);
    if (state.adminTab === 'suggest') return renderSuggestions(box);
    return renderImport(box);
  }

  /* ===== الاستخدام (مسؤول النظام بس) — زرار بيفتحه وقت ما يحب ===== */
  /* أرقام لاتينية في الشاشة دي بالظبط: ٥ العربي بيتقري ٠ على الموبايل، وده لبّس علينا */
  function arPlural(n, one, two, few, many) {
    const x = Math.round(Number(n) || 0);
    if (x === 1) return one;
    if (x === 2) return two;
    if (x >= 3 && x <= 10) return few;
    return many;
  }
  function fmtMinAr(m) {
    const n = Math.max(0, Math.round(Number(m) || 0));
    if (n < 60) return String(n) + ' ' + arPlural(n, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة');
    const h = Math.floor(n / 60);
    const r = n % 60;
    return String(h) + ' ' + arPlural(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') + (r ? ' و' + String(r) + ' ' + arPlural(r, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة') : '');
  }
  function fmtSess(n) {
    const x = Math.round(Number(n) || 0);
    return String(x) + ' ' + arPlural(x, 'جلسة', 'جلستين', 'جلسات', 'جلسة');
  }
  function fmtDays(n) {
    const x = Math.round(Number(n) || 0);
    return String(x) + ' ' + arPlural(x, 'يوم', 'يومين', 'أيام', 'يوم');
  }
  function fmtClock(ms) {
    const d = new Date(Number(ms) || 0);
    if (!Number(ms) || isNaN(d.getTime())) return '—';
    const h24 = d.getHours();
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return String(h12) + ':' + String(d.getMinutes()).padStart(2, '0') + (h24 < 12 ? ' ص' : ' م');
  }
  function fmtDayAr(day) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''));
    if (!m) return String(day || '—');
    return String(Number(m[3])) + ' ' + (MONTHS_AR[Number(m[2]) - 1] || m[2]);
  }
  async function renderUsage(box) {
    if (!state.usageFrom) {
      const iso = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
      state.usageFrom = iso(new Date(Date.now() - 13 * 86400000));
      state.usageTo = iso(new Date());
    }
    box.innerHTML = '<div class="sec"><h2>الاستخدام</h2><div class="sheet">' +
      '<div class="row" style="gap:8px">' +
      '<div class="field" style="flex:1;margin:0"><label>من</label>' + dateInputHTML('usFrom', state.usageFrom, inpStyle) + '</div>' +
      '<div class="field" style="flex:1;margin:0"><label>لـ</label>' + dateInputHTML('usTo', state.usageTo, inpStyle) + '</div>' +
      '</div>' +
      '<div style="height:10px"></div>' +
      '<button class="btn btn-primary" id="usGo">اعرض</button>' +
      '<p class="hint" style="margin-top:8px">الدقايق دي نشاط فعلي (بخانات ٥ دقايق): الوقت اللي التطبيق كان مفتوح فيه وبيكلم السيرفر — مش طول اليوم.</p>' +
      '</div><div id="usOut"><div class="empty">بيحمّل…</div></div></div>';
    bindDateFields(box);
    const go = async () => {
      const from = dateVal('#usFrom') || state.usageFrom;
      const to = dateVal('#usTo') || state.usageTo;
      state.usageFrom = from;
      state.usageTo = to;
      const out = $('#usOut');
      out.innerHTML = '<div class="empty">بيحمّل…</div>';
      let d = null;
      try {
        d = await api('/api/usage?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to));
      } catch (e) {
        out.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
        return;
      }
      const rows = (d && d.rows) || [];
      const totals = (d && d.totals) || [];
      const users = (d && d.users) || [];
      const byId = {};
      users.forEach((u) => { byId[u.id] = u; });
      const tmap = {};
      totals.forEach((t) => { tmap[t.user_id] = t; });
      const dayMap = {};
      rows.forEach((r) => { (dayMap[r.user_id] = dayMap[r.user_id] || []).push(r); });
      const list = users.slice().sort((a, b) => Number((tmap[b.id] || {}).active_min || 0) - Number((tmap[a.id] || {}).active_min || 0));
      const totalAll = totals.reduce((a, t) => a + Number(t.active_min || 0), 0);
      let html = '<div class="sec"><h2>من ' + esc(fmtDayAr(from)) + ' لـ ' + esc(fmtDayAr(to)) + '</h2>' +
        '<div class="hint" style="margin-bottom:8px">إجمالي نشاط كل الحسابات: ' + esc(fmtMinAr(totalAll)) + '</div>' +
        '<div class="sheet" style="padding:4px 12px">';
      if (!rows.length) {
        html += '<div class="empty">مفيش نشاط مسجل في الفترة دي.</div>';
      } else {
        list.forEach((u) => {
          const t = tmap[u.id];
          const days = (dayMap[u.id] || []).slice().sort((a, b) => String(b.day).localeCompare(String(a.day)));
          if (!t && !days.length) return;
          html += '<div style="grid-column:1/-1;width:100%;padding:10px 0;border-bottom:1px solid #eef0f3">' +
            '<div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">' +
            '<b>' + esc(u.name || u.username || '—') + '</b>' +
            '<b style="color:#0b6b3a">' + esc(fmtMinAr((t || {}).active_min || 0)) + '</b></div>' +
            '<div class="hint" style="font-size:12.5px">' + esc(ROLE_LABEL[u.role] || u.role || '') +
            ' · ' + fmtDays((t || {}).days || 0) + ' · ' + fmtSess((t || {}).sessions || 0) +
            ' · آخر نشاط: ' + esc(fmtDateTime((t || {}).last_seen || 0)) + '</div>' +
            days.map((r) => '<div class="hint" style="font-size:12.5px;opacity:.85">' +
              esc(fmtDayAr(r.day)) + ' · من ' + esc(fmtClock(r.first_seen)) + ' لـ ' + esc(fmtClock(r.last_seen)) +
              ' · ' + esc(fmtMinAr(r.active_min)) + ' · ' + esc(fmtSess(r.sessions || 0)) + '</div>').join('') +
            '</div>';
        });
      }
      const idle = users.filter((u) => !tmap[u.id] || !Number((tmap[u.id] || {}).active_min || 0));
      if (idle.length) {
        html += '<div style="grid-column:1/-1;width:100%;padding:10px 0"><b style="font-size:13.5px">حسابات مافيش لها نشاط في الفترة دي (' + idle.length + ')</b>' +
          idle.map((u) => '<div class="hint" style="font-size:12.5px">' + esc(u.name || u.username) + ' · ' + esc(ROLE_LABEL[u.role] || u.role || '') +
            ' · ' + (u.last_login_at ? ('آخر دخول: ' + esc(fmtDateTime(u.last_login_at))) : 'لسه مادخلش خالص') + '</div>').join('') +
          '</div>';
      }
      html += '</div></div>';
      out.innerHTML = html;
    };
    $('#usGo').onclick = go;
    go();
  }

  /* ===== v141: تعديل ومشاركة حسابات المستخدمين — مسؤول النظام بس ===== */
  const APP_SHARE_LINK = 'https://elostaz86.github.io/ibtikar/v2/';
  function genPass12() {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const buf = new Uint32Array(12);
    crypto.getRandomValues(buf);
    let out = '';
    for (let i = 0; i < buf.length; i++) out += chars[buf[i] % chars.length];
    return out;
  }
  function waLink(phone, text) {
    const digits = String(phone || '').replace(/[^\d]/g, '');
    return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text);
  }
  function openUserEdit(u, box) {
    if (!u) return;
    if (document.getElementById('usrEdit')) return;
    const el = document.createElement('div');
    el.id = 'usrEdit';
    el.className = 'picker';
    el.innerHTML = '<div class="picker-box" style="border-radius:18px;max-width:520px;margin:0 auto">' +
      '<h3>تعديل حساب ' + esc(u.name) + '</h3>' +
      '<div class="field"><label>الاسم</label><input id="euName" value="' + esc(u.name) + '"></div>' +
      '<div class="field"><label>اسم المستخدم</label><input id="euUser" autocapitalize="none" spellcheck="false" value="' + esc(u.username) + '"></div>' +
      '<div class="field"><label>باسورد جديد (سيبه فاضي لو مش عايز تغيّره)</label>' +
        '<div class="row"><input id="euPass" placeholder="8 حروف على الأقل"><button class="btn btn-sm btn-soft" id="euGen" type="button">توليد</button></div>' +
        '<p class="hint" style="margin-top:6px">لو غيّرت الباسورد، هيتطلب منه يسجل البصمة من جديد، وهيبقى مجبور يغيّره أول دخول.</p>' +
        '<label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-top:6px"><input type="checkbox" id="euKeep" style="width:auto;min-height:auto"> الباسورد يفضل زي ما هو (مش مجبور يغيّره)</label></div>' +
      '<div class="field"><label>رقم واتساب (بصيغة دولية)</label><input id="euPhone" inputmode="tel" placeholder="2010xxxxxxxx" value="' + esc(u.phone || '') + '"></div>' +
      '<div class="field"><label>الصلاحية</label><select id="euRole">' +
        ['tech', 'driver', 'coordinator', 'manager'].map((r) => '<option value="' + r + '"' + (u.role === r ? ' selected' : '') + '>' + esc(ROLE_LABEL[r] || r) + '</option>').join('') +
      '</select></div>' +
      '<button class="btn btn-primary" id="euSave" type="button">حفظ التعديل</button>' +
      '<div style="height:8px"></div>' +
      '<button class="btn btn-ghost" id="euCancel" type="button">إلغاء</button>' +
      '<div class="msg" id="euMsg"></div></div>';
    document.body.appendChild(el);
    const close = () => { try { el.remove(); } catch (e) { /* تجاهل */ } };
    el.querySelector('#euCancel').onclick = close;
    el.querySelector('#euGen').onclick = () => { el.querySelector('#euPass').value = genPass12(); };
    el.querySelector('#euSave').onclick = async () => {
      const msg = el.querySelector('#euMsg');
      const btn = el.querySelector('#euSave');
      const name = el.querySelector('#euName').value.trim();
      const uname = el.querySelector('#euUser').value.trim();
      const pw = el.querySelector('#euPass').value;
      const role = el.querySelector('#euRole').value;
      msg.textContent = '';
      if (!name) { msg.textContent = 'اكتب الاسم'; return; }
      if (pw && pw.length < 8) { msg.textContent = 'الباسورد لازم 8 حروف على الأقل'; return; }
      btn.disabled = true;
      try {
        const body = {};
        if (name !== u.name) body.name = name;
        if (role !== u.role) body.role = role;
        const phone = el.querySelector('#euPhone').value.trim();
        if (phone !== String(u.phone || '')) body.phone = phone;
        if (pw) { body.password = pw; body.keep_password = !!el.querySelector('#euKeep').checked; }
        if (Object.keys(body).length) await api('/api/users/' + u.id, { method: 'PATCH', body: body });
        if (uname && uname !== u.username) {
          await api('/api/users/' + u.id + '/username', { method: 'POST', body: { username: uname } });
        }
        toast('اتحفظ التعديل');
        close();
        if (box) renderUsers(box);
      } catch (e) {
        msg.textContent = e.message || 'مش قادر أحفظ';
        btn.disabled = false;
      }
    };
  }
  /* v143: مشاركة بشير شيت واحد — زرار واحد، رسالة واحدة، ومفيش كتابة رقم */
  function shareAccountText(u) {
    return 'بيانات حسابك في تطبيق ابتكار\n' +
      'اللينك: ' + APP_SHARE_LINK + '\n' +
      'اسم المستخدم: ' + String(u.username || '') + '\n' +
      'الباسورد: 00000000\n' +
      'لازم تغيّر الباسورد أول ما تدخل — التطبيق مش هيسيبك تكمّل قبل كده.';
  }
  function copyText(text) {
    return new Promise((resolve) => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => resolve(true)).catch(() => resolve(false));
          return;
        }
      } catch (e) { /* تجاهل */ }
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        ta.remove();
        resolve(!!ok);
      } catch (e) { resolve(false); }
    });
  }
  function openUserShare(u) {
    if (!u) return;
    if (document.getElementById('usrShare')) return;
    const text = shareAccountText(u);
    const el = document.createElement('div');
    el.id = 'usrShare';
    el.className = 'picker';
    el.innerHTML = '<div class="picker-box" style="border-radius:18px;max-width:520px;margin:0 auto">' +
      '<h3>مشاركة حساب ' + esc(u.name) + '</h3>' +
      '<p class="hint" style="margin:0 4px 12px;font-size:13.5px">زرار واحد بيفتح شير شيت الموبايل. تختار واتساب، وبعدين تختار الشخص من عندك — الرسالة واحدة فيها كل حاجة.</p>' +
      (u.phone
        ? '<div class="field"><label>رقم واتساب المحفوظ على الحساب</label><input readonly value="' + esc(u.phone) + '"></div>'
        : '<p class="hint" style="margin:0 4px 12px;font-size:12.5px">مفيش رقم محفوظ على الحساب — مش مشكلة، هتختار الشخص من واتساب نفسه.</p>') +
      '<div class="field"><label>لينك التطبيق</label><input readonly dir="ltr" style="text-align:left" value="' + esc(APP_SHARE_LINK) + '"></div>' +
      '<div class="field"><label>اسم المستخدم</label><input readonly value="' + esc(u.username) + '"></div>' +
      '<div class="field"><label>الباسورد الافتراضي</label><input readonly value="00000000"></div>' +
      '<div class="field"><label>الرسالة اللي هتتبعت</label>' +
        '<div class="hint" style="white-space:pre-line;background:#f7f9fd;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:12.5px">' + esc(text) + '</div></div>' +
      '<button class="btn btn-primary" id="shSend" type="button">مشاركة</button>' +
      '<div style="height:8px"></div>' +
      '<button class="btn btn-ghost" id="shClose" type="button">إغلاق</button>' +
      '<div class="msg" id="shMsg"></div></div>';
    document.body.appendChild(el);
    const $q = (sel) => el.querySelector(sel);
    const close = () => { try { el.remove(); } catch (e) { /* تجاهل */ } };
    $q('#shClose').onclick = close;
    $q('#shSend').onclick = async () => {
      const btn = $q('#shSend');
      const msg = $q('#shMsg');
      msg.textContent = '';
      btn.disabled = true;
      try {
        if (navigator.share) {
          try {
            await navigator.share({ title: 'بيانات حسابك في تطبيق ابتكار', text: text });
            btn.disabled = false;
            return;
          } catch (e) {
            if (e && (e.name === 'AbortError' || String(e.name || '').indexOf('Abort') === 0)) { btn.disabled = false; return; }
          }
        }
        const ok = await copyText(text);
        toast(ok ? 'تم النسخ' : 'مش قادر أنسخ — انسخ من النص اللي فوق');
        if (!ok) msg.textContent = 'المتصفح مش بيدعم الشير — انسخ النص من فوق وابعته بنفسك.';
      } catch (e) {
        toast('مش قادر أشارك');
      }
      btn.disabled = false;
    };
  }

  async function renderUsers(box) {
    box.innerHTML = '<div class="empty">بيحمّل…</div>';
    let users = [];
    try {
      const d = await api('/api/users');
      users = d.users || [];
    } catch (e) {
      box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
      return;
    }
    /* المدير مايشوفش حساب مسؤول النظام، ومايشوفش مديرين تانيين غير نفسه */
    if (state.user && state.user.role === 'manager') {
      users = users.filter((u) => u.role !== 'admin' && (u.role !== 'manager' || u.id === state.user.id));
    }
    const isAdmin = !!(state.user && state.user.role === 'admin');
    box.innerHTML = '<div class="sec"><h2>مستخدم جديد</h2><div class="sheet">' +
      '<div class="field"><label>الاسم</label><input id="nuName" placeholder="اسم الكوردينيتور"></div>' +
      '<div class="field"><label>اسم المستخدم</label><input id="nuUser" autocapitalize="none" spellcheck="false" placeholder="مثال: ahmed"></div>' +
      '<div class="field"><label>الباسورد</label>' +
      '<p class="hint" style="margin:0">كل حساب جديد بيبدأ بباسورد افتراضي <b>00000000</b>، وأول دخول لازم يغيّره. ابعتله البيانات من زرار «مشاركة».</p></div>' +
      '<div class="field"><label>رقم واتساب (اختياري — بصيغة دولية)</label><input id="nuPhone" inputmode="tel" placeholder="2010xxxxxxxx"></div>' +
      '<div class="field"><label>الصلاحية</label><select id="nuRole">' +
      '<option value="coordinator">كوردينيتور</option><option value="tech">فني</option>' +
      (state.user && state.user.role === 'admin' ? '<option value="driver">سائق</option><option value="manager">مدير</option>' : '') +
      '</select></div>' +
      '<button class="btn btn-primary" id="nuSave">إنشاء الحساب</button><div class="msg" id="nuMsg"></div></div></div>' +
      '<div class="sec"><h2>الحسابات (' + users.length + ')</h2><div class="sheet" style="padding:4px 12px">' +
      users.map((u) => (
        '<div class="ucard">' +
        '<div class="uinfo"><b>' + esc(u.name) + '</b>' +
        '<div class="hint" style="font-size:12.5px">' + esc(u.username) + ' · ' + esc(ROLE_LABEL[u.role] || u.role) +
        (u.active ? '' : ' · <span style="color:#a52020">موقوف</span>') +
        (u.must_change_password ? ' · <span style="color:#8a5a00;font-weight:800">لسه على الباسورد الافتراضي</span>' : '') +
        (Number(u.perms) ? ' · ' + u.perms + ' قسم' : '') + '</div></div>' +
        '<div class="uacts">' +
        '<button class="btn btn-sm btn-ghost" data-act="loc" data-id="' + esc(u.id) + '" data-name="' + esc(u.name) + '">الموقع</button>' +
        (isAdmin
          ? /* v141: تعديل/مشاركة/حذف — لمسؤول النظام بس، ومش موجودين خالص لغيره */
            '<button class="btn btn-sm btn-soft" data-act="edit" data-id="' + esc(u.id) + '">تعديل</button>' +
            (u.id === state.user.id ? '' : '<button class="btn btn-sm btn-soft" data-act="share" data-id="' + esc(u.id) + '">مشاركة</button>') +
            (u.id === state.user.id ? '' : '<button class="btn btn-sm btn-danger" data-act="del" data-id="' + esc(u.id) + '">حذف</button>')
          : '<button class="btn btn-sm btn-ghost" data-act="pass" data-id="' + esc(u.id) + '">باسورد</button>' +
            '<button class="btn btn-sm btn-ghost" data-act="act" data-id="' + esc(u.id) + '">' + (u.active ? 'إيقاف' : 'تشغيل') + '</button>') +
        '</div></div>'
      )).join('') + '</div></div>';

    $('#nuSave').onclick = async () => {
      const msg = $('#nuMsg');
      msg.textContent = '';
      const btn = $('#nuSave');
      btn.disabled = true;
      try {
        await api('/api/users', {
          method: 'POST',
          body: {
            name: $('#nuName').value.trim(),
            username: $('#nuUser').value.trim(),
            role: $('#nuRole').value,
            phone: $('#nuPhone').value.trim(),
          },
        });
        toast('اتعمل الحساب');
        renderUsers(box);
      } catch (e) {
        msg.textContent = e.message;
        btn.disabled = false;
      }
    };

    $$('#adBody button[data-act]').forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute('data-id');
        const act = b.getAttribute('data-act');
        if (act === 'loc') { locShowUser(id, b.getAttribute('data-name') || ''); return; }
        const u = users.find((x) => x.id === id);
        if (act === 'edit') { openUserEdit(u, box); return; }
        if (act === 'share') { openUserShare(u); return; }
        try {
          if (act === 'uname') {
            const nw = prompt('اسم المستخدم الجديد لـ ' + u.name + '\nالحالي: ' + u.username + '\n(حروف إنجليزي وأرقام و . _ - من غير مسافات، 3 لـ32 حرف)');
            if (!nw) return;
            const r = await api('/api/users/' + id + '/username', { method: 'POST', body: { username: String(nw).trim() } });
            toast(r && r.unchanged ? 'الاسم زي ما هو' : 'اتغير اسم المستخدم');
            renderUsers(box);
            return;
          }
          if (act === 'pass') {
            const pw = prompt('باسورد جديد لـ ' + u.name + ' (8 حروف على الأقل):');
            if (!pw) return;
            await api('/api/users/' + id, { method: 'PATCH', body: { password: pw } });
            toast('اتغير الباسورد — هيسجل البصمة من جديد');
          } else if (act === 'pk') {
            if (!confirm('مسح بصمات ' + u.name + '؟ هيسجل بصمة جديدة أول دخول.')) return;
            await api('/api/users/' + id, { method: 'PATCH', body: { reset_passkeys: true } });
            toast('اتمسحت البصمات');
          } else if (act === 'act') {
            await api('/api/users/' + id, { method: 'PATCH', body: { active: !u.active } });
            toast(u.active ? 'اتوقف الحساب' : 'اتشغل الحساب');
          } else if (act === 'del') {
            if (!confirm('هيتشال حساب «' + u.name + '» (' + u.username + ') نهائي ومش هيعرف يدخل تاني.\nالسجلات اللي عملها هتفضل موجودة. متأكد؟')) return;
            await api('/api/users/' + id, { method: 'DELETE' });
            toast('اتمسح الحساب');
          }
          renderUsers(box);
        } catch (e) { toast(e.message); }
      };
    });
  }

  async function renderPerms(box) {
    box.innerHTML = '<div class="empty">بيحمّل…</div>';
    let users = [];
    try {
      const d = await api('/api/users');
      users = (d.users || []).filter((u) => u.role === 'coordinator');
    } catch (e) {
      box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
      return;
    }
    if (!users.length) {
      box.innerHTML = '<div class="empty">الصلاحيات بتتحدد للكوردينيتور بس.<br>اعمل حساب كوردينيتور الأول من تبويب المستخدمين.<br>(الفني بيشوف سجلاته هو بس، والسائق تايم شيت وعهد بتاعه، والمسؤول بيشوف الكل.)</div>';
      return;
    }
    if (!state.permsUser || !users.some((u) => u.id === state.permsUser)) state.permsUser = users[0].id;
    box.innerHTML = '<div class="sec"><h2>صلاحيات مين؟</h2><div class="sheet">' +
      '<div class="field"><select id="pmUser">' + users.map((u) =>
        '<option value="' + esc(u.id) + '"' + (u.id === state.permsUser ? ' selected' : '') + '>' + esc(u.name + ' — ' + u.username) + '</option>').join('') +
      '</select></div>' +
      '<p class="hint">لكل قسم ٣ مفاتيح: <b>يشوف</b> يفتح القسم، و<b>يعدّل</b> و<b>يحمّل</b> مايشتغلوش غير لما «يشوف» مفتوح (لو قفلت «يشوف» بيتقفلوا معاه).<br>كل كوردينيتور بيسجل لنفسه في كل الأقسام وبيشوف اللي سجله هو دايماً.</p>' +
      '<div id="pmKinds" class="full" style="margin-top:10px">بيحمّل…</div>' +
      '<div style="height:14px"></div><button class="btn btn-primary" id="pmSave">حفظ الصلاحيات</button><div class="msg" id="pmMsg"></div>' +
      '</div></div>';
    $('#pmUser').onchange = (e) => { state.permsUser = e.target.value; loadGrants(); };
    loadGrants();
  }

  async function loadGrants() {
    const holder = $('#pmKinds');
    if (!holder) return;
    holder.innerHTML = 'بيحمّل…';
    let d;
    try {
      d = await api('/api/permissions?user_id=' + encodeURIComponent(state.permsUser));
    } catch (e) {
      holder.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
      return;
    }
    const on = {};
    (d.grants || []).forEach((g) => {
      on[g.kind] = { view: Number(g.can_view) !== 0, edit: Number(g.can_edit) !== 0, download: Number(g.can_download) !== 0 };
    });
    const kinds = Object.keys(KIND_LABEL);
    const q = (k, key) => holder.querySelector('input[data-kind="' + k + '"][data-perm="' + key + '"]');
    const rowHtml = (k, key, label, hint, off, chk) =>
      '<label class="check" style="cursor:pointer;align-items:flex-start;' + (off ? 'opacity:.45' : '') + '">' +
      '<input type="checkbox" data-kind="' + k + '" data-perm="' + key + '"' + (chk ? ' checked' : '') + (off ? ' disabled' : '') + '>' +
      '<div style="flex:1"><b style="font-size:14px">' + label + '</b>' +
      '<span class="hint" style="font-size:12px"> — ' + hint + '</span></div></label>';
    holder.innerHTML = kinds.map((k) => {
      const g = on[k] || { view: false, edit: false, download: false };
      return '<div class="full" style="border:1px solid #ececec;border-radius:12px;padding:10px 12px;margin-bottom:10px">' +
        '<b style="font-size:15px">' + esc(KIND_LABEL[k]) + '</b>' +
        '<div style="margin-top:6px">' +
        rowHtml(k, 'view', 'يشوف', 'شغل كل الناس في ' + esc(KIND_LABEL[k]), false, g.view) +
        rowHtml(k, 'edit', 'يعدّل', 'يعدّل سجلات غيره', !g.view, g.edit) +
        rowHtml(k, 'download', 'يحمّل', 'ينزّل أو يشارك سجلات غيره', !g.view, g.download) +
        '</div></div>';
    }).join('');
    const sync = () => {
      kinds.forEach((k) => {
        const v = q(k, 'view');
        const e = q(k, 'edit');
        const dl = q(k, 'download');
        if (!v || !e || !dl) return;
        if (!v.checked) { e.checked = false; dl.checked = false; }
        e.disabled = !v.checked;
        dl.disabled = !v.checked;
        [e, dl].forEach((el) => { const lb = el.closest('label'); if (lb) lb.style.opacity = el.disabled ? '.45' : '1'; });
      });
    };
    kinds.forEach((k) => { const v = q(k, 'view'); if (v) v.addEventListener('change', sync); });
    sync();
    $('#pmSave').onclick = async () => {
      const perms = [];
      kinds.forEach((k) => {
        const v = q(k, 'view');
        if (!v || !v.checked) return;
        const e = q(k, 'edit');
        const dl = q(k, 'download');
        perms.push({ kind: k, can_view: 1, can_edit: e && e.checked ? 1 : 0, can_download: dl && dl.checked ? 1 : 0 });
      });
      const btn = $('#pmSave');
      btn.disabled = true;
      try {
        await api('/api/permissions/bulk', { method: 'POST', body: { user_id: state.permsUser, perms } });
        toast('اتحفظت الصلاحيات (' + perms.length + ' قسم)');
        loadGrants();
      } catch (e) { toast(e.message); }
      btn.disabled = false;
    };
  }

  function renderImport(box) {
    box.innerHTML = '<div class="sec"><h2>استيراد النسخة الاحتياطية</h2><div class="sheet">' +
      '<p class="hint">من الأبليكيشن الحالي: الإعدادات ← تصدير، وهيطلع ملف JSON. اختار الملف هنا وهيترفع السيرفيهات والتايم شيت وتسوية العهدة والتسليمات.</p>' +
      '<div style="height:12px"></div><input type="file" id="imFile" accept="application/json,.json" style="width:100%">' +
      '<div style="height:12px"></div><button class="btn btn-primary" id="imGo">استورد</button>' +
      '<div class="msg" id="imMsg"></div></div></div>';
    $('#imGo').onclick = async () => {
      const f = $('#imFile').files && $('#imFile').files[0];
      const msg = $('#imMsg');
      msg.textContent = '';
      if (!f) { msg.textContent = 'اختار الملف الأول'; return; }
      const btn = $('#imGo');
      btn.disabled = true;
      btn.textContent = 'بيرفع…';
      try {
        const txt = await f.text();
        let obj;
        try { obj = JSON.parse(txt); } catch (e) { throw new Error('الملف مش JSON صحيح'); }
        if (!obj || obj.format !== 'servefy-backup' || !obj.data) throw new Error('ده مش ملف نسخة احتياطية من ابتكار');
        const d = await api('/api/import', { method: 'POST', body: { data: obj.data } });
        msg.className = 'msg ok';
        await refreshMeta();
        msg.textContent = 'تم الاستيراد: ' + (d.total || 0) + ' سجل (' +
          Object.keys(d.imported || {}).map((k) => (KIND_LABEL[k] || k) + ': ' + d.imported[k]).join(' · ') + ')';
        toast('البيانات اتستوردت');
      } catch (e) {
        msg.className = 'msg';
        msg.textContent = e.message;
      }
      btn.disabled = false;
      btn.textContent = 'استورد';
    };
  }

  /* ---------- ربط ---------- */

  /* ---------- النسخ الاحتياطي ---------- */
  const GOOGLE_CLIENT_ID = '384455960708-33lv0o0rt5kbapgrmbi2sn3ii18tgama.apps.googleusercontent.com';
  const GOOGLE_SCOPES = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/gmail.send';
  const BK_LAST_KEY = 'srv2:bkLast';
  const BK_DRIVE_KEY = 'srv2:bkdrive';
  let _gTok = { token: '', exp: 0 };

  function gisLoad() {
    return new Promise((res, rej) => {
      if (window.google && window.google.accounts && window.google.accounts.oauth2) return res();
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => res();
      s.onerror = () => rej(new Error('gis'));
      document.head.appendChild(s);
    });
  }
  function gTokenCached() {
    if (_gTok.token && Date.now() < _gTok.exp - 60000) return _gTok.token;
    return '';
  }
  /* allowPopup لازم يبقى true بس من ضغطة مستخدم.
     أي مسار أوتوماتيك بياخد توكن من الكاش بس، وما بيفتحش نافذة جوجل —
     النافذة دي كانت بتعمل فريم أسود في وش التطبيق كل ما يتفتح. */
  function gToken(quiet, allowPopup) {
    if (_gTok.token && Date.now() < _gTok.exp - 60000) return Promise.resolve(_gTok.token);
    if (!allowPopup) return Promise.reject(new Error('needs-user'));
    return gisLoad().then(() => new Promise((res, rej) => {
      let done = false;
      const finish = (ok, val) => { if (done) return; done = true; ok ? res(val) : rej(new Error(val || 'oauth')); };
      let client;
      try {
        client = google.accounts.oauth2.initTokenClient({
          client_id: GOOGLE_CLIENT_ID,
          scope: GOOGLE_SCOPES,
          callback: (r) => {
            if (r && r.access_token) {
              _gTok = { token: r.access_token, exp: Date.now() + (Number(r.expires_in || 3600) * 1000) };
              finish(true, r.access_token);
            } else finish(false, 'no-token');
          },
        });
      } catch (e) { return finish(false, 'init'); }
      setTimeout(() => finish(false, 'timeout'), quiet ? 9000 : 120000);
      try { client.requestAccessToken({ prompt: quiet ? 'none' : '' }); } catch (e) { finish(false, 'request'); }
    }));
  }
  function bkLastGet() { try { return Number(localStorage.getItem(BK_LAST_KEY) || 0) || 0; } catch (e) { return 0; } }
  function bkLastSet(ts) { try { localStorage.setItem(BK_LAST_KEY, String(ts || Date.now())); } catch (e) { /* تجاهل */ } }
  function bkDriveOn() { try { return localStorage.getItem(BK_DRIVE_KEY) === '1'; } catch (e) { return false; } }
  function bkDriveSet(v) { try { localStorage.setItem(BK_DRIVE_KEY, v ? '1' : '0'); } catch (e) { /* تجاهل */ } }
  function bkEveryHours() { const n = Number(state.user && state.user.bkEvery); return isFinite(n) && n > 0 ? n : 24; }
  function bkDue() { const last = bkLastGet(); return !last || (Date.now() - last) >= bkEveryHours() * 3600 * 1000; }
  /* تاريخ + وقت بتوقيت الجهاز (القاهرة لمحمد): «١٢ ديسمبر ٢٠٢٦ — ٢:٣٥ م» */
  /* ===== سجل التعديلات (هيستوري السجل) ===== */
  const HIST_LABEL = {
    record_create: 'أنشأ السجل', record_update: 'عدّل السجل', record_delete: 'مسح السجل',
    cureq_create: 'عمل طلب عهدة', cureq_approve1: 'الموافقة الأولى', cureq_approve2: 'الموافقة التانية',
    cureq_reject: 'رفض الطلب', cureq_edit: 'عدّل الطلب', cureq_transfer: 'حوّل المبلغ',
    cureq_clear: 'عمل التسوية', cureq_delete: 'مسح الطلب',
    record_assign: 'اتعيّن فني على السجل',
  };
  const HIST_FIELD = {
    title: 'العنوان', date: 'التاريخ', ref: 'المرجع', site: 'الموقع', ibt: 'IBT', notes: 'الملاحظات',
    items: 'البنود', photos: 'الصور', total: 'الإجمالي', f: 'بيانات السيرفي', tech_name: 'الفني',
    coord: 'الكوردينيتور', noteAudio: 'ملاحظة صوتية', geo: 'الإحداثيات', f2: 'بيانات السيرفي',
  };
  function fmtStamp(ms) {
    const n = Number(ms);
    if (!n || !isFinite(n)) return '—';
    const d = new Date(n);
    if (isNaN(d.getTime())) return '—';
    const p2 = (x) => String(x).padStart(2, '0');
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' +
      p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds());
  }
  function historyRowHTML(h) {
    let det = null;
    try { det = h.detail ? JSON.parse(h.detail) : null; } catch (e) { det = null; }
    const label = HIST_LABEL[h.action] || String(h.action || '');
    let extra = '';
    if (det && Array.isArray(det.fields) && det.fields.length) {
      extra = ' — ' + det.fields.map((f) => HIST_FIELD[f] || f).join('، ');
    }
    return '<div class="kv"><span class="k" style="direction:ltr;text-align:left">' + esc(fmtStamp(h.ts)) + '</span>' +
      '<span class="v">' + esc(h.user_name || '—') + ' · ' + esc(label) + esc(extra) + '</span></div>';
  }

  function fmtDateTime(ms) {
    const n = Number(ms);
    if (!n || !isFinite(n)) return '—';
    const d = new Date(n);
    if (isNaN(d.getTime())) return '—';
    const mon = MONTHS_AR[d.getMonth()] || '';
    const h24 = d.getHours();
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const mm = String(d.getMinutes()).padStart(2, '0');
    const suf = h24 < 12 ? 'ص' : 'م';
    return toAr(String(d.getDate())) + ' ' + mon + ' ' + toAr(String(d.getFullYear())) + ' — ' + toAr(String(h12)) + ':' + toAr(mm) + ' ' + suf;
  }
  try { window.__fmtDateTime = fmtDateTime; } catch (e) { /* تجاهل */ }

  function bkFileName() {
    /* تاريخ + وقت (سنة-شهر-يوم_ساعة-دقيقة) عشان الأسماء تترتب صح وما تتكررش */
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    return 'ibtikar-backup-' + d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate())
      + '_' + p2(d.getHours()) + '-' + p2(d.getMinutes()) + '.json';
  }
  try { window.__bkFileName = bkFileName; } catch (e) { /* تجاهل */ }
  async function bkSnapshot() {
    const d = await api('/api/backup');
    if (!d || !d.backup) throw new Error('مش قادر أجهّز النسخة');
    return d.backup;
  }
  function bkSummary(counts) {
    const c = counts || {};
    const parts = [];
    if (c.records) parts.push('سجلات: ' + toAr(c.records));
    ['survey', 'timesheet', 'custody', 'handover'].forEach((k) => { if (c[k]) parts.push(KIND_LABEL[k] + ': ' + toAr(c[k])); });
    if (c.users) parts.push('حسابات: ' + toAr(c.users));
    return parts.join(' · ') || 'مفيش بيانات';
  }
  async function bkDownloadNow() {
    try {
      toast('بيجهّز النسخة…');
      const snap = await bkSnapshot();
      downloadBlob(new Blob([JSON.stringify(snap, null, 1)], { type: 'application/json' }), bkFileName());
      bkLastSet(Date.now());
      paintBk();
      toast('نزلت النسخة على الموبايل');
    } catch (e) { toast(e.message || 'مش قادر أنزّل النسخة'); }
  }
  async function bkUploadDrive(quiet, allowPopup) {
    const snap = await bkSnapshot();
    const tok = await gToken(!!quiet, !!allowPopup);
    const boundary = 'servefy' + Date.now();
    const meta = { name: bkFileName(), mimeType: 'application/json' };
    const body = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'
      + JSON.stringify(meta)
      + '\r\n--' + boundary + '\r\nContent-Type: application/json\r\n\r\n'
      + JSON.stringify(snap)
      + '\r\n--' + boundary + '--';
    const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'multipart/related; boundary=' + boundary },
      body: body,
    });
    if (!r.ok) throw new Error('drive ' + r.status);
    bkDriveSet(true);
    bkLastSet(Date.now());
    await bkPruneDrive(tok);
    return true;
  }
  async function bkPruneDrive(tok) {
    try {
      const q = encodeURIComponent("(name contains 'ibtikar-backup' or name contains 'servefy-backup') and trashed = false");
      const r = await fetch('https://www.googleapis.com/drive/v3/files?q=' + q + '&orderBy=createdTime desc&pageSize=100&fields=files(id,name,createdTime)', {
        headers: { Authorization: 'Bearer ' + tok },
      });
      if (!r.ok) return;
      const d = await r.json();
      const files = d.files || [];
      for (const f of files.slice(7)) {
        await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.id), { method: 'DELETE', headers: { Authorization: 'Bearer ' + tok } });
      }
    } catch (e) { /* تجاهل */ }
  }
  async function bkDriveListFiles(tok) {
    const q = encodeURIComponent("(name contains 'ibtikar-backup' or name contains 'servefy-backup') and trashed = false");
    const r = await fetch('https://www.googleapis.com/drive/v3/files?q=' + q + '&orderBy=createdTime desc&pageSize=30&fields=files(id,name,createdTime,size)', {
      headers: { Authorization: 'Bearer ' + tok },
    });
    if (!r.ok) throw new Error('drive ' + r.status);
    const d = await r.json();
    return d.files || [];
  }
  function bkCountsOf(data) {
    const c = {};
    const recs = (data && data.records) || [];
    c.records = recs.length;
    recs.forEach((r) => { c[r.kind] = (c[r.kind] || 0) + 1; });
    if (data && data.users) c.users = data.users.length;
    return c;
  }
  async function bkRestoreText(txt) {
    let obj = null;
    try { obj = JSON.parse(txt); } catch (e) { toast('الملف مش مقروء'); return; }
    const pack = obj && obj.backup ? obj.backup : obj;
    if (!pack || pack.format !== 'servefy-backup' || !pack.data) { toast('الملف ده مش نسخة احتياطية من التطبيق'); return; }
    const c = bkCountsOf(pack.data);
    const ok = confirm('هيترجع من الملف:\n' + bkSummary(c) + '\n\nالسجلات اللي بنفس الرقم هتتحدّث. الحسابات بتترجع بالاسم والدور والراتب — كلمات السر مش بتتنقل. متأكد؟');
    if (!ok) return;
    try {
      toast('بيرجع البيانات…');
      const d = await api('/api/backup/restore', { method: 'POST', body: { backup: pack } });
      await refreshMeta();
      toast('تم الاستيراد: ' + bkSummary(d.restored));
      paintBk();
      renderHome();
    } catch (e) { toast(e.message || 'مش قادر أستورد'); }
  }
  async function bkPickDrive() {
    try {
      toast('بيفتح جوجل…');
      const tok = await gToken(false, true);
      const files = await bkDriveListFiles(tok);
      if (!files.length) { toast('مفيش نسخ على درايف'); return; }
      const box = document.createElement('div');
      box.className = 'picker';
      box.id = 'bkPick';
      box.innerHTML = '<div class="picker-box"><h3>نسخ درايف</h3>'
        + files.map((f) => '<button class="btn btn-soft btn-wide" data-bkf="' + esc(f.id) + '" style="margin-bottom:8px">'
          + esc(f.name) + '<span class="hint" style="display:block;font-size:11px">' + esc(String(f.createdTime || '').slice(0, 10)) + '</span></button>').join('')
        + '<button class="btn btn-ghost btn-wide" data-bkf="">إلغاء</button></div>';
      document.body.appendChild(box);
      box.addEventListener('click', async (ev) => {
        const b = ev.target.closest ? ev.target.closest('[data-bkf]') : null;
        if (!b) return;
        const id = b.getAttribute('data-bkf');
        box.remove();
        if (!id) return;
        try {
          toast('بينزّل النسخة…');
          const r = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media', { headers: { Authorization: 'Bearer ' + tok } });
          if (!r.ok) throw new Error('drive ' + r.status);
          await bkRestoreText(await r.text());
        } catch (e) { toast(e.message || 'مش قادر أنزّل النسخة'); }
      });
    } catch (e) { toast(e.message || 'جوجل مش رد'); }
  }
  async function bkEmailNow() {
    try {
      toast('بيجهّز الإيميل…');
      const snap = await bkSnapshot();
      const tok = await gToken(false, true);
      const prof = await (await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { Authorization: 'Bearer ' + tok } })).json();
      const to = (prof && prof.emailAddress) || '';
      if (!to) throw new Error('مش عارف بريد الحساب');
      const raw = [
        'To: ' + to,
        'Subject: =?UTF-8?B?' + btoa(unescape(encodeURIComponent('نسخة احتياطية — ابتكار ' + bkFileName().replace('ibtikar-backup-', '').replace('.json', '')))) + '?=',
        'MIME-Version: 1.0',
        'Content-Type: multipart/mixed; boundary="bk' + Date.now() + '"',
        '',
        '--bk' + Date.now(),
        'Content-Type: text/plain; charset="UTF-8"',
        '',
        'نسخة احتياطية من تطبيق ابتكار — ' + bkSummary(snap.counts),
        '',
        '--bk' + Date.now(),
        'Content-Type: application/json; name="' + bkFileName() + '"',
        'Content-Disposition: attachment; filename="' + bkFileName() + '"',
        'Content-Transfer-Encoding: base64',
        '',
        btoa(unescape(encodeURIComponent(JSON.stringify(snap)))),
        '',
        '--bk' + Date.now() + '--',
      ].join('\r\n');
      const body = JSON.stringify({ raw: btoa(unescape(encodeURIComponent(raw))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') });
      const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
        body: body,
      });
      if (!r.ok) throw new Error('gmail ' + r.status);
      bkLastSet(Date.now());
      paintBk();
      toast('اتبعثت النسخة على ' + to);
    } catch (e) { toast(e.message || 'مش قادر أبعت الإيميل'); }
  }
  async function bkServerNow() {
    try {
      const d = await api('/api/backup/server', { method: 'POST', body: {} });
      toast('اتعملت نسخة على السيرفر (' + bkSummary(d.counts) + ')');
      paintBk();
    } catch (e) { toast(e.message || 'مش قادر أعمل نسخة'); }
  }
  async function bkServerPaint() {
    const box = $('#bkServerList');
    if (!box) return;
    if (!state.user || state.user.role !== 'admin') { box.textContent = ''; return; }
    try {
      const d = await api('/api/backup/server');
      const list = d.backups || [];
      const isAll = !!d.all;
      box.innerHTML = list.length
        ? (isAll ? '<div class="hint" style="margin-bottom:6px">مسؤول النظام: دي نسخ كل الحسابات. كل فتح لنسخة حد تاني بيتسجل.</div>' : '')
          + list.map((b) => '<div class="kv"><span class="k">' + esc(fmtDateTime(b.created_at))
            + (b.kind === 'manual' ? ' (يدوي)' : '')
            + (isAll ? ' · ' + esc(b.owner_name || b.owner_username || '—') : '')
            + '</span><span class="v"><button class="btn btn-sm btn-soft" data-bksrv="' + esc(b.id) + '" data-owner="' + esc(b.owner_id || '') + '">نزّل</button></span></div>').join('')
        : '<div class="hint">مفيش نسخ على السيرفر لسه.</div>';
    } catch (e) { box.textContent = ''; }
  }
  async function bkServerDownload(id) {
    try {
      if (state.user && state.user.role === 'admin') {
        /* المسؤول بس هو اللي ممكن ينزّل نسخة حد تاني — بنأكد قبلها وبنقول إنها بتتسجل */
        const btn = $$('#bkServerList [data-bksrv]').find((b) => b.getAttribute('data-bksrv') === id);
        const owner = btn ? String(btn.getAttribute('data-owner') || '') : '';
        if (owner && owner !== String(state.user.id) && !confirm('دي نسخة حساب تاني. فتحها بيتسجل في سجل النظام باسمك. تكمل؟')) return;
      }
      const d = await api('/api/backup/server/' + encodeURIComponent(id));
      downloadBlob(new Blob([JSON.stringify(d.backup, null, 1)], { type: 'application/json' }), bkFileName());
      toast('نزلت النسخة');
    } catch (e) { toast(e.message || 'مش قادر أنزّل النسخة'); }
  }
  /* ---------- درايف عبر السيرفر (refresh token على السيرفر، مش في المتصفح) ---------- */
  let driveState = { connected: false, email: '', last_error: '', pending: 0, waitingSpace: 0 };
  /* v151: رسائل درايف بلغة مفهومة — مفيش نص أخطاء جوجل الخام قدام المستخدم */
  function driveErrText(code) {
    const k = String(code || '').trim();
    if (!k) return '';
    if (k === 'space') return 'مساحة جوجل درايف مليانة — أول ما تفضّي شوية مساحة النسخ هتترفع لوحدها';
    if (k === 'revoked' || k === 'token-unreadable') return 'محتاج تربط درايف تاني مرة واحدة من الإعدادات';
    if (k === 'refresh-failed') return 'جوجل رفض الترخيص — اربط درايف تاني مرة واحدة من الإعدادات';
    return 'آخر محاولة مانجحتش — هيحاول لوحده تاني';
  }
  async function driveRefresh() {
    try {
      const d = await api('/api/google/status');
      driveState = { connected: !!d.connected, email: d.email || '', last_error: d.last_error || '', pending: 0, waitingSpace: 0 };
      try {
        const q = await api('/api/google/queue');
        driveState.pending = Number((q && q.pending) || 0);
        driveState.waitingSpace = Number((q && q.waitingSpace) || 0);
      } catch (e) { /* تجاهل */ }
    } catch (e) { /* تجاهل */ }
    paintDriveNote();
    return driveState;
  }
  /* ---------- صورة المستخدم (بتتحفظ على الحساب على السيرفر) ---------- */
  const AVATAR_MAX = 512;
  function avatarFromFile(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          try {
            const sw = img.width || 1;
            const sh = img.height || 1;
            const scale = Math.min(1, AVATAR_MAX / Math.max(sw, sh));
            const w = Math.max(1, Math.round(sw * scale));
            const h = Math.max(1, Math.round(sh * scale));
            const cv = document.createElement('canvas');
            cv.width = w;
            cv.height = h;
            const cx = cv.getContext('2d');
            cx.drawImage(img, 0, 0, w, h);
            res(cv.toDataURL('image/jpeg', 0.82));
          } catch (e) { rej(new Error('مش قادر أجهّز الصورة')); }
        };
        img.onerror = () => rej(new Error('الصورة مش مقروءة'));
        img.src = String(fr.result || '');
      };
      fr.onerror = () => rej(new Error('الصورة مش مقروءة'));
      fr.readAsDataURL(file);
    });
  }
  function paintAvatar() {
    const av = (state.user && state.user.avatar) || '';
    const hdr = $('#hmAvatar');
    if (hdr) {
      if (av) { hdr.src = av; hdr.classList.remove('hidden'); }
      else { hdr.removeAttribute('src'); hdr.classList.add('hidden'); }
    }
    const st = $('#stAvatar');
    if (st) {
      if (av) { st.src = av; st.classList.remove('hidden'); }
      else { st.removeAttribute('src'); st.classList.add('hidden'); }
    }
    const ph = $('#stAvatarPh');
    if (ph) ph.classList.toggle('hidden', !!av);
    const del = $('#stAvatarDel');
    if (del) del.classList.toggle('hidden', !av);
  }
  async function saveAvatar(file) {
    try {
      const dataUrl = await avatarFromFile(file);
      const d = await api('/api/me', { method: 'PATCH', body: { avatar: dataUrl } });
      if (d && d.user) state.user = Object.assign({}, state.user, { avatar: d.user.avatar || '' });
      paintAvatar();
      toast('الصورة اتحفظت');
    } catch (e) { toast(e.message || 'مش قادر أحفظ الصورة'); }
  }
  function bindAvatar() {
    const cam = $('#stAvatarCam');
    const gal = $('#stAvatarGal');
    const del = $('#stAvatarDel');
    const fin = $('#stAvatarFile');
    const fcam = $('#stAvatarFileCam');
    if (cam && fcam) cam.onclick = () => fcam.click();
    if (gal && fin) gal.onclick = () => fin.click();
    const onPick = async (ev) => {
      const f = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (f) await saveAvatar(f);
    };
    if (fin) fin.onchange = onPick;
    if (fcam) fcam.onchange = onPick;
    if (del) del.onclick = async () => {
      try {
        await api('/api/me', { method: 'PATCH', body: { avatar: '' } });
        state.user.avatar = '';
        paintAvatar();
        toast('الصورة اتمسحت');
      } catch (e) { toast(e.message || 'مش قادر أمسح الصورة'); }
    };
    paintAvatar();
  }

  /* ---------- مشاركة التطبيق (اللينك بس — مفيش أي سجلات) ---------- */
  const APP_SHARE_URL = 'https://elostaz86.github.io/ibtikar/v2/';
  async function shareApp() {
    const payload = {
      title: 'ابتكار',
      text: 'ابتكار — تطبيق شغل المواقع والعهد والتايم شيت. افتح الرابط وسجّل دخول بحسابك.',
      url: APP_SHARE_URL,
    };
    try {
      if (navigator.share) {
        await navigator.share(payload);
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return; /* المستخدم قفل نافذة المشاركة بنفسه */
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(APP_SHARE_URL);
        toast('الرابط اتنسخ');
        return;
      }
    } catch (e) { /* تجاهل — بنجرب الطريقة القديمة */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = APP_SHARE_URL;
      ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast('الرابط اتنسخ');
    } catch (e) { toast('الرابط: ' + APP_SHARE_URL); }
  }
  try { window.__shareApp = shareApp; } catch (e) { /* تجاهل */ }

  function paintDriveNote() {
    const el = $('#bkDriveNote');
    if (!el) return;
    let txt = '';
    if (driveState.connected) {
      txt = 'درايف مربوط' + (driveState.email ? ' (' + driveState.email + ')' : '') + ' — النسخة التلقائية بتترفع من السيرفر من غير أي دوسة.';
      if (driveState.pending > 0) {
        txt += ' فيه ' + toAr(String(driveState.pending)) + ' نسخة مستنية الرفع';
        txt += driveState.waitingSpace > 0 ? ' — مستنية مساحة في درايف، مش مشكلة نت.' : ' — هتترفع لوحدها أول ما النت يرجع.';
      }
      const errTxt = driveErrText(driveState.last_error);
      if (errTxt) txt += ' ' + errTxt + '.';
    } else if (state.bkDriveNeedsLogin || bkDriveOn()) {
      txt = 'درايف مش مربوط. اضغط «ارفع على درايف» مرة واحدة ووافق على جوجل — بعد كده بيشتغل لوحده على طول.';
    }
    if (txt) { el.textContent = txt; el.classList.remove('hidden'); }
    else { el.textContent = ''; el.classList.add('hidden'); }
  }

  function paintBk() {
    const on = $('#bkOnTxt');
    if (on) on.textContent = (state.user && Number(state.user.bkOn)) ? 'شغال' : 'متوقف';
    const ev = $('#bkEveryTxt');
    if (ev) ev.textContent = toAr(bkEveryHours()) + ' ساعة';
    const ls = $('#bkLastTxt');
    if (ls) {
      const last = bkLastGet();
      ls.textContent = last ? fmtDateTime(last) : 'لسه مفيش';
    }
    try { paintDriveNote(); } catch (e) { /* تجاهل */ }
    /* نسخ السيرفر بقت لكل مستخدم: هو بس اللي يشوف نسخه وينزّلها */
    const adminBox = $('#bkAdminBox');
    if (adminBox) adminBox.classList.toggle('hidden', !state.user);
    if (state.user) bkServerPaint();
  }
  async function bkAuto() {
    if (!state.user || !Number(state.user.bkOn)) return false;
    if (!bkDriveOn() || !bkDue()) return false;
    /* الرفع بقى من السيرفر بالـrefresh token — مفيش أي نافذة جوجل ولا توكن في المتصفح */
    try {
      const r = await api('/api/google/drive-backup', { method: 'POST', body: {} });
      bkLastSet(Date.now());
      state.bkDriveNeedsLogin = false;
      if (r && r.ok === false && r.queued) {
        /* اتخزنت ومستنية الرفع — بتترفع لوحدها */
        try { driveRefresh(); } catch (e2) { /* تجاهل */ }
        paintBk();
        return false;
      }
      toast('النسخة اترفعت على درايف لوحدها');
      paintBk();
      return true;
    } catch (e) {
      const msg = String((e && e.message) || '');
      if (msg.indexOf('ربط') >= 0 || msg.indexOf('ترخيص') >= 0) { state.bkDriveNeedsLogin = true; paintDriveNote(); }
      return false;
    }
  }

  /* ---------- إشعارات (Firebase Cloud Messaging) ---------- */
  /* ---------- إشعارات الموبايل: Web Push مباشر بمفاتيح VAPID (بدون فايربيز وبدون سكربت جوجل) ---------- */
  const PUSH_SUB_KEY = 'srv2:pushSub';
  function pushSupported() { return typeof Notification !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window; }
  function pushSubLocal() { try { return localStorage.getItem(PUSH_SUB_KEY) || ''; } catch (e) { return ''; } }
  function b64uToBytes(v) {
    const t = String(v || '').replace(/-/g, '+').replace(/_/g, '/');
    const p = t + '='.repeat((4 - (t.length % 4)) % 4);
    const bin = atob(p);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function pushReg() {
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) reg = await navigator.serviceWorker.register('sw.js', { scope: './' });
    return reg;
  }
  /* يسجّل اشتراك جديد لو مفيش، ويبعت بياناته للسيرفر — كل مرة التطبيق يفتح */
  /* ملحوظة: مفيش أي طلب إذن هنا. الطلب بس من دوسة المستخدم (pushEnable). */
  async function pushEnsureSub() {
    if (!pushSupported() || Notification.permission !== 'granted') return '';
    const reg = await pushReg();
    const kd = await api('/api/push/key');
    if (!kd || !kd.key) throw new Error('no-key');
    const want = b64uToBytes(kd.key);
    let sub = await reg.pushManager.getSubscription();
    if (sub) {
      /* الاشتراك القديم لو متسجل بمفتاح تاني (زي مفتاح فايربيز القديم) بس هو اللي يتشال */
      const cur = sub.options && sub.options.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
      let same = !!cur && cur.length === want.length;
      if (same) { for (let i = 0; i < want.length; i += 1) { if (cur[i] !== want[i]) { same = false; break; } } }
      if (!same) { try { await sub.unsubscribe(); } catch (e) { /* تجاهل */ } sub = null; }
    }
    if (!sub) {
      try {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
      } catch (e) {
        /* الاشتراك القديم ساعات بيبقى متعلق بمفتاح مش موجود — بنشيله ونجرب مرة واحدة */
        try {
          const old = await reg.pushManager.getSubscription();
          if (old) await old.unsubscribe();
        } catch (e2) { /* تجاهل */ }
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
      }
    }
    const j = sub.toJSON ? sub.toJSON() : { endpoint: sub.endpoint, keys: {} };
    const keys = j.keys || {};
    if (!j.endpoint || !keys.p256dh || !keys.auth) throw new Error('bad-sub');
    await api('/api/push/sub', { method: 'POST', body: { endpoint: j.endpoint, p256dh: keys.p256dh, auth: keys.auth, ua: String(navigator.userAgent || '').slice(0, 180) } });
    try { localStorage.setItem(PUSH_SUB_KEY, j.endpoint); } catch (e) { /* تجاهل */ }
    state.pushErr = '';
    return j.endpoint;
  }
  /* بيتنفذ لوحده كل مرة التطبيق يفتح — بس لما الإذن مسموح، ومن غير أي طلب إذن */
  async function pushRefresh() {
    if (!pushSupported()) return;
    if (Notification.permission !== 'granted') { pushPaint(); return; }
    try { await pushEnsureSub(); } catch (e) {
      state.pushErr = String((e && (e.name || e.message)) || '');
    }
    pushPaint();
  }
  /* الطلب الوحيد للإذن — جوه دوسة المستخدم وبس */
  async function pushEnable() {
    if (!pushSupported()) { toast('التليفون أو المتصفح ده مش بيدعم الإشعارات'); return; }
    try {
      if (Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          toast(perm === 'denied' ? 'المتصفح رفض الإشعارات — تفتحها من العلامة 🔒 جنب اللينك' : 'الإشعارات لسه مقفولة');
          pushPaint();
          try { await paintPermGate(); } catch (e2) { /* تجاهل */ }
          return;
        }
      } else if (Notification.permission === 'denied') {
        toast('الإشعارات مرفوضة من المتصفح — العلامة 🔒 جنب اللينك ← الأذونات ← الإشعارات ← السماح');
        pushPaint();
        try { await paintPermGate(); } catch (e2) { /* تجاهل */ }
        return;
      }
      toast('بيجهّز الإشعارات…');
      const ep = await pushEnsureSub();
      if (!ep) { toast('مقدرتش أسجل الإشعارات'); return; }
      toast('الإشعارات اتشغلت');
      pushPaint();
      try { await paintPermGate(); } catch (e2) { /* تجاهل */ }
    } catch (e) {
      const nm = String((e && (e.name || e.message)) || '');
      state.pushErr = nm;
      toast('مش قادر أشغل الإشعارات' + (nm ? ' (' + nm + ')' : ''));
      pushPaint();
    }
  }
  function pushPaint() {
    const el = $('#stPush');
    if (!el) return;
    const btn = $('#stPushBtn');
    const hint = $('#stPushHint');
    if (!pushSupported()) {
      el.textContent = 'مش مدعوم على الجهاز ده';
      if (btn) btn.classList.add('hidden');
      if (hint) hint.classList.add('hidden');
      return;
    }
    const perm = Notification.permission;
    const subbed = !!pushSubLocal();
    if (perm === 'granted') {
      el.textContent = subbed ? 'شغالة' : (state.pushErr ? 'مسموح بس مش متسجل (' + state.pushErr + ')' : 'مسموح — بيتسجل');
    } else {
      el.textContent = perm === 'denied' ? 'مقفولة من المتصفح' : 'مقفولة';
    }
    if (btn) {
      btn.classList.toggle('hidden', perm === 'granted' && subbed);
      btn.textContent = perm === 'granted' ? 'جرب تاني' : 'فعّل';
    }
    if (hint) hint.classList.toggle('hidden', perm !== 'denied');
  }


  /* ---------- تسجيل الموقع ---------- */
  let _locLast = 0;
  function locRelTime(ts) {
    const d = Date.now() - Number(ts || 0);
    if (!ts) return 'مفيش تسجيل';
    const m = Math.floor(d / 60000);
    if (m < 1) return 'دلوقتي حالًا';
    if (m < 60) return 'من ' + toAr(m) + (m === 1 ? ' دقيقة' : (m === 2 ? ' دقيقتين' : (m <= 10 ? ' دقايق' : ' دقيقة')));
    const h = Math.floor(m / 60);
    if (h < 24) return 'من ' + toAr(h) + (h === 1 ? ' ساعة' : (h === 2 ? ' ساعتين' : (h <= 10 ? ' ساعات' : ' ساعة')));
    const dd = Math.floor(h / 24);
    if (dd === 1) return 'امبارح';
    if (dd === 2) return 'من يومين';
    if (dd < 30) return 'من ' + toAr(dd) + ' يوم';
    const mo = Math.floor(dd / 30);
    return 'من ' + toAr(mo) + (mo === 1 ? ' شهر' : ' شهر');
  }
  function locFullTime(ts) {
    try {
      const d = new Date(Number(ts));
      const p2 = (n) => String(n).padStart(2, '0');
      return toAr(d.getDate()) + '/' + toAr(d.getMonth() + 1) + '/' + toAr(d.getFullYear()) + ' · ' +
        toAr(p2(d.getHours())) + ':' + toAr(p2(d.getMinutes())) + ':' + toAr(p2(d.getSeconds()));
    } catch (e) { return ''; }
  }
  async function locAreaName(lat, lon) {
    try {
      const r = await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=ar');
      const d = await r.json();
      const parts = [d.locality || d.city || d.principalSubdivision, d.principalSubdivision, d.countryName].filter(Boolean);
      const uniq = [];
      parts.forEach((x) => { if (uniq.indexOf(x) < 0) uniq.push(x); });
      return uniq.join('، ').slice(0, 110);
    } catch (e) { return ''; }
  }
  const LOC_ON_KEY = 'srv2.locOn';
  const LOC_LAST_KEY = 'srv2.locLast';
  const LOC_TOLD_KEY = 'srv2.locTold';
  function locOn() { try { return localStorage.getItem(LOC_ON_KEY) === '1'; } catch (e) { return false; } }
  function locOnSet(v) { try { if (v) localStorage.setItem(LOC_ON_KEY, '1'); else localStorage.removeItem(LOC_ON_KEY); } catch (e) { /* تجاهل */ } }
  function locLastGet() { try { return JSON.parse(localStorage.getItem(LOC_LAST_KEY) || 'null'); } catch (e) { return null; } }
  function locLastSet(area) { try { localStorage.setItem(LOC_LAST_KEY, JSON.stringify({ ts: Date.now(), area: area || '' })); } catch (e) { /* تجاهل */ } }
  /* تسجيل الموقع لكل الحسابات النشطة (قرار محمد ١٧ ديسمبر): بيتسجل كل ما يفتح التطبيق، وبحد أقصى قراءة كل دقيقة */
  function locCapture(force) {
    try {
      /* مقفول افتراضيًا للجميع: مفيش أي قراءة غير لما صاحب الحساب يفعّله بنفسه */
      if (!state.user || !state.token || !state.user.locOn) return;
      if (!navigator.geolocation) return;
      const now = Date.now();
      if (!force && now - _locLast < 60000) return;
      _locLast = now;
      navigator.geolocation.getCurrentPosition(async (pos) => {
        try {
          const c = pos.coords;
          /* قراءة ضعيفة (تقدير شبكة) مش موقع — مش بنسجلها */
          if (c.accuracy && c.accuracy > 100) return;
          const area = await locAreaName(c.latitude, c.longitude);
          await api('/api/loc', {
            method: 'POST',
            body: { lat: c.latitude, lon: c.longitude, acc: c.accuracy, ts: Date.now(), area },
          });
          locOnSet(true);
          locLastSet(area);
          try {
            if (localStorage.getItem(LOC_TOLD_KEY) !== '1') {
              localStorage.setItem(LOC_TOLD_KEY, '1');
              toast('الموقع بيتسجل — هيتسجل كل ما تفتح التطبيق');
            }
          } catch (e) { /* تجاهل */ }
          locPaint();
        } catch (e) { /* مفيش إزعاج */ }
      }, () => { locPaint(); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    } catch (e) { /* تجاهل */ }
  }
  /* حالة تسجيل الموقع تظهر للمستخدم في الإعدادات وفي الرئيسية — مش خفية */
  async function locPaint() {
    const el = $('#stLoc');
    const chip = $('#hmLocChip');
    const btn = $('#stLocBtn');
    const hint = $('#stLocHint');
    let st = 'unknown';
    try { st = await geoState(); } catch (e) { st = 'unknown'; }
    const last = locLastGet();
    const on = !!(state.user && state.user.locOn);
    const txt = !on ? 'مقفول (محدش بيتسجل موقعه غير لما تفتحه بنفسك)'
      : ((st === 'granted' && locOn()) ? ('شغال' + (last && last.area ? ' · آخر قراءة: ' + last.area : ''))
        : (st === 'denied' ? 'مفعّل بس المتصفح رافض الإذن' : 'مفعّل — مستني أول قراءة'));
    if (el) el.textContent = txt;
    if (btn) {
      btn.classList.remove('hidden');
      btn.textContent = on ? 'وقّفه' : 'شغّله';
    }
    if (hint) hint.classList.toggle('hidden', !(on && st === 'denied'));
    if (chip) {
      if (on && st === 'granted' && locOn()) { chip.textContent = '📍 الموقع بيتسجل'; chip.style.color = '#0b6b3a'; chip.classList.remove('hidden'); }
      else { chip.textContent = ''; chip.classList.add('hidden'); }
    }
  }
  async function locShowUser(userId, name) {
    try {
      const d = await api('/api/locations');
      const row = (d.users || []).find((u) => u.user_id === userId);
      const box = document.createElement('div');
      box.className = 'picker';
      box.id = 'locPick';
      if (!row || !row.ts) {
        box.innerHTML = '<div class="picker-box"><h3>موقع ' + esc(name) + '</h3><p class="hint">مفيش أي موقع متسجل للحساب ده.</p><button class="btn btn-ghost btn-wide" data-loc="">إغلاق</button></div>';
      } else {
        const mapUrl = 'https://maps.google.com/?q=' + row.lat + ',' + row.lon;
        box.innerHTML = '<div class="picker-box"><h3>موقع ' + esc(name) + '</h3>' +
          '<div class="kv"><span class="k">المكان</span><span class="v">' + esc(row.area || 'مش معروف') + '</span></div>' +
          '<div class="kv"><span class="k">آخر تحديث</span><span class="v">' + esc(locRelTime(row.ts)) + '</span></div>' +
          '<div class="kv"><span class="k">بالثانية</span><span class="v">' + esc(locFullTime(row.ts)) + '</span></div>' +
          '<div class="kv"><span class="k">الإحداثيات</span><span class="v num-ltr">' + Number(row.lat).toFixed(5) + ', ' + Number(row.lon).toFixed(5) + '</span></div>' +
          '<div class="kv"><span class="k">دقة القياس</span><span class="v">' + (row.acc ? toAr(Math.round(row.acc)) + ' متر' : '—') + '</span></div>' +
          '<div style="height:10px"></div>' +
          '<a class="btn btn-primary btn-wide" href="' + mapUrl + '" target="_blank" rel="noopener">افتح على الخريطة</a>' +
          '<div style="height:8px"></div>' +
          '<button class="btn btn-ghost btn-wide" data-loc="">إغلاق</button></div>';
      }
      document.body.appendChild(box);
      box.addEventListener('click', (ev) => {
        const b = ev.target.closest ? ev.target.closest('[data-loc]') : null;
        if (b) box.remove();
      });
    } catch (e) { toast(e.message || 'مش قادر أجيب الموقع'); }
  }





  try { window.__pushPromptCheck = pushMaybePrompt; } catch (e) { /* تجاهل */ }


  /* ===== شاشة الصلاحيات الإلزامية (إشعارات + موقع) ===== */
  const GEO_OK_KEY = 'srv2.geoOk';
  function notifState() {
    try {
      if (!('Notification' in window)) return 'unsupported';
      return Notification.permission || 'prompt';
    } catch (e) { return 'unsupported'; }
  }
  async function geoState() {
    try {
      if (!navigator.geolocation) return 'unsupported';
      if (navigator.permissions && navigator.permissions.query) {
        try {
          const st = await navigator.permissions.query({ name: 'geolocation' });
          if (st && st.state) return st.state;
        } catch (e) { /* مش مدعوم في المتصفح ده */ }
      }
      try { return localStorage.getItem(GEO_OK_KEY) === '1' ? 'granted' : 'prompt'; } catch (e) { return 'prompt'; }
    } catch (e) { return 'unsupported'; }
  }
  function permReady(st) { return st === 'granted' || st === 'unsupported'; }
  function permRowHTML(key, title, why, st) {
    const denied = st === 'denied';
    const ok = st === 'granted';
    const label = ok ? 'متاح' : (st === 'unsupported' ? 'الجهاز مش بيدعمها' : (denied ? 'مرفوض من المتصفح' : 'مطلوب'));
    const color = ok ? '#166534' : (denied ? '#b91c1c' : '#92400e');
    let btn = '';
    if (!ok && st !== 'unsupported') {
      btn = '<button class="btn btn-primary btn-wide" data-perm="' + key + '" type="button" style="margin-top:6px">' +
        (denied ? 'جرب تاني' : (key === 'notif' ? 'اسمح بالإشعارات' : 'اسمح بالموقع')) + '</button>';
    }
    return '<div class="sheet" style="margin:0 0 10px;padding:12px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
        '<b style="font-size:15px">' + esc(title) + '</b>' +
        '<span style="font-size:12px;font-weight:800;color:' + color + '">' + esc(label) + '</span>' +
      '</div>' +
      '<div class="hint" style="margin:4px 0 0;font-size:13px">' + esc(why) + '</div>' +
      btn + '</div>';
  }
  /* ===== إذن الإشعارات: شيت مرة واحدة عند أول دخول + شريط في الرئيسية — ومفيش أي حجب للتطبيق ===== */
  const PERM_ASKED_KEY = 'srv2.permAskedAt';
  const PERM_LATER_KEY = 'srv2.permLaterAt';
  function permStamp(key) { try { return Number(localStorage.getItem(key) || 0) || 0; } catch (e) { return 0; } }
  function permMark(key) { try { localStorage.setItem(key, String(Date.now())); } catch (e) { /* تجاهل */ } }
  function permLaterActive() { const t = permStamp(PERM_LATER_KEY); return !!t && (Date.now() - t) < 3 * 24 * 3600 * 1000; }

  function permGateHTML(ns) {
    const denied = ns === 'denied';
    return '<div class="picker-box" style="border-radius:18px;max-width:520px;margin:0 auto">' +
      '<h3>تفعيل الإشعارات</h3>' +
      '<p class="hint" style="margin:0 4px 12px;font-size:14px">عشان يوصلك إشعار التحرك وطلبات العهدة أول ما تحصل، حتى والتطبيق مقفول. مش إجباري — تقدر تفعّلها بعدين من الإعدادات.</p>' +
      '<div class="sheet" style="margin:0 0 10px;padding:12px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
          '<b style="font-size:15px">الإشعارات</b>' +
          '<span style="font-size:12px;font-weight:800;color:' + (denied ? '#b91c1c' : '#92400e') + '">' + (denied ? 'مرفوض من المتصفح' : 'مطلوب') + '</span>' +
        '</div>' +
        '<div class="hint" style="margin:4px 0 0;font-size:13px">' + (denied
          ? 'المتصفح مش هيسأل تاني لوحده. دوس على العلامة 🔒 (أو «إعدادات الموقع») جنب عنوان اللينك ← الأذونات ← الإشعارات ← السماح، وبعدها «جرب تاني».'
          : 'دوس «اسمح بالإشعارات» ووافق من الرسالة اللي هتظهر.') + '</div>' +
      '</div>' +
      '<button class="btn btn-primary btn-wide" id="permGo" type="button">' + (denied ? 'جرب تاني' : 'اسمح بالإشعارات') + '</button>' +
      '<div style="height:8px"></div>' +
      '<button class="btn btn-ghost btn-wide" id="permLater" type="button">مش دلوقتي — أكمل التطبيق</button>' +
      '</div>';
  }

  function permBannerHTML(ns) {
    const denied = ns === 'denied';
    return '<div class="alert-card" style="display:block;text-align:right;margin:0 0 10px">' +
      '<b style="font-size:13.5px">' + (denied ? 'الإشعارات مقفولة من المتصفح' : 'فعّل الإشعارات') + '</b>' +
      '<div class="hint" style="font-size:12.5px;margin:4px 0 8px">' + (denied
        ? 'المتصفح مش هيسأل تاني لوحده. العلامة 🔒 جنب اللينك ← الأذونات ← الإشعارات ← السماح، وبعدها «جرب تاني».'
        : 'عشان يوصلك إشعار التحرك وطلبات العهدة حتى والتطبيق مقفول.') + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="btn btn-sm btn-primary" id="permBannerGo" type="button">' + (denied ? 'جرب تاني' : 'اسمح بالإشعارات') + '</button>' +
        '<button class="btn btn-sm btn-ghost" id="permBannerLater" type="button">مش دلوقتي</button>' +
      '</div></div>';
  }

  async function paintPermGate() {
    const gate = $('#permGate');
    const host = $('#hubPermBanner');
    const ns = notifState();
    const need = !!state.user && !!state.token && ns !== 'granted' && ns !== 'unsupported';
    /* الشريط في الرئيسية */
    if (host) {
      if (!need || permLaterActive()) { host.innerHTML = ''; }
      else {
        host.innerHTML = permBannerHTML(ns);
        const go = $('#permBannerGo');
        if (go) go.onclick = async () => { go.disabled = true; await pushEnable(); try { await paintPermGate(); } catch (e) { /* تجاهل */ } };
        const later = $('#permBannerLater');
        if (later) later.onclick = () => { permMark(PERM_LATER_KEY); host.innerHTML = ''; };
      }
    }
    if (!gate) return;
    /* الشيت بيفتح مرة واحدة بس على الجهاز، وبعدها مفيش أي حجب */
    if (!need || permStamp(PERM_ASKED_KEY) || permLaterActive()) { gate.classList.add('hidden'); return; }
    permMark(PERM_ASKED_KEY);
    gate.innerHTML = permGateHTML(ns);
    gate.classList.remove('hidden');
    const go = $('#permGo');
    if (go) go.onclick = async () => { go.disabled = true; await pushEnable(); gate.classList.add('hidden'); try { await paintPermGate(); } catch (e) { /* تجاهل */ } };
    const later = $('#permLater');
    if (later) later.onclick = () => { permMark(PERM_LATER_KEY); gate.classList.add('hidden'); };
  }

  /* الموقع بيتطلب وقت رفع الشغل بس — مش حجب على كل التطبيق */
  function geoSheetHTML(st) {
    const denied = st === 'denied';
    return '<div class="picker-box">' +
      '<h3>محتاجين إذن الموقع</h3>' +
      '<p class="hint" style="margin:0 4px 12px;font-size:14px">عشان نرفع شغل السيرفيه بإحداثيات الموقع. لو الـGPS نفسه مش جاي، الرفع هيكمل عادي من غير إحداثيات.</p>' +
      (denied
        ? '<div class="hint" style="margin:0 4px 12px;font-size:13px"><b>المتصفح مش هيسأل تاني:</b><br>١) دوس على العلامة 🔒 جنب اللينك.<br>٢) Permissions / الأذونات.<br>٣) Location → Allow.<br>٤) ارجع واضغط «جرب تاني».</div>'
        : '') +
      '<button class="btn btn-primary btn-wide" id="geoAllowBtn" type="button">' + (denied ? 'جرب تاني' : 'اسمح بالموقع') + '</button>' +
      '<div style="height:8px"></div>' +
      '<button class="btn btn-ghost btn-wide" id="geoCancelBtn" type="button">إلغاء</button>' +
      '</div>';
  }
  async function ensureGeoForAction() {
    const st = await geoState();
    if (st === 'unsupported') return { ok: true, coords: null };
    if (st === 'granted') {
      const c = await geoTryGet();
      return { ok: true, coords: c };
    }
    /* prompt أو denied: لازم المستخدم يدوس بنفسه */
    const choice = await new Promise((resolve) => {
      const el = document.createElement('div');
      el.id = 'geoAsk';
      el.className = 'picker';
      el.innerHTML = geoSheetHTML(st);
      document.body.appendChild(el);
      const close = (v) => { el.remove(); resolve(v); };
      const allow = el.querySelector('#geoAllowBtn');
      const cancel = el.querySelector('#geoCancelBtn');
      cancel.onclick = () => close('cancel');
      allow.onclick = async () => {
        allow.disabled = true;
        const now = await geoState();
        if (now === 'denied') { close('denied'); return; }
        const c = await geoTryGet();
        const after = await geoState();
        if (after === 'denied') { close('denied'); return; }
        close(c ? 'ok' : 'ok');  /* الإذن اتقبل — الإحداثيات ممكن تكون جت أو لأ */
      };
    });
    if (choice === 'cancel') return { ok: false, coords: null };
    if (choice === 'denied') { toast('الإذن لسه مرفوض — افتح إعدادات الموقع من العلامة 🔒 وبعدين جرب تاني'); return { ok: false, coords: null }; }
    const c = await geoTryGet();
    return { ok: true, coords: c };
  }
  function geoTryGet() {
    return new Promise((resolve) => {
      try {
        if (!navigator.geolocation) return resolve(null);
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            try { localStorage.setItem(GEO_OK_KEY, '1'); } catch (e) { /* تجاهل */ }
            const c = pos.coords;
            resolve({ lat: c.latitude, lon: c.longitude, acc: Math.round(Number(c.accuracy) || 0) });
          },
          () => resolve(null),
          { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
        );
      } catch (e) { resolve(null); }
    });
  }

  async function askGeoPermission() {
    if (!navigator.geolocation) { toast('الجهاز أو المتصفح مش بيدعم الموقع'); return; }
    await new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => { try { localStorage.setItem(GEO_OK_KEY, '1'); } catch (e) { /* تجاهل */ } resolve(true); },
        (err) => { resolve(false); },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
      );
    });
  }

  /* ===== اقتراح تشغيل البصمة أول دخول (مرة واحدة لكل حساب على الجهاز) ===== */
  function pkAskKey(username) { return 'srv2.pkAsked.' + String(username || ''); }
  function pkAsked(username) { try { return localStorage.getItem(pkAskKey(username)) === '1'; } catch (e) { return true; } }
  function pkAskMark(username) { try { localStorage.setItem(pkAskKey(username), '1'); } catch (e) { /* تجاهل */ } }
  async function pkMaybeAsk() {
    try {
      if (!state.user || !state.user.username) return;
      if (document.getElementById('pkAsk')) return;
      if (state.user.hasPasskey) return;
      if (pkAsked(state.user.username)) return;
      if (!pkSupported()) return;
      if (!(await pkPlatformReady())) return;
      const el = document.createElement('div');
      el.id = 'pkAsk';
      el.className = 'picker';
      el.innerHTML = '<div class="picker-box">' +
        '<h3>تحب تفتح التطبيق بالبصمة؟</h3>' +
        '<p class="hint" style="margin:0 4px 14px;font-size:14px">تقدر تفتح التطبيق ببصمة إصبعك أو وشك على الجهاز ده. الباسورد بيفضل شغال في أي وقت كبديل، وتقدر توقفها من الإعدادات.</p>' +
        '<button class="btn btn-primary btn-wide" id="pkAskGo">شغّلها</button>' +
        '<div style="height:8px"></div>' +
        '<button class="btn btn-ghost btn-wide" id="pkAskLater">مش دلوقتي</button>' +
        '</div>';
      document.body.appendChild(el);
      const uname = state.user.username;
      el.querySelector('#pkAskLater').onclick = () => { pkAskMark(uname); el.remove(); };
      el.querySelector('#pkAskGo').onclick = async () => {
        el.remove();
        pkAskMark(uname);
        await pkEnable();
      };
    } catch (e) { /* تجاهل */ }
  }

  function pushMaybePrompt() {
    /* اتشال في v136: مفيش أي طلب إذن تلقائي — الطلب بقى من الشريط أو الإعدادات بس، وجوه دوسة */
  }


  /* ---------- الملخص الشهري ---------- */
  function sumPrevMonth() {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  /* v160: أرقام المواقع المختلفة في الشهر — الكود أو اسم الموقع، من غير تكرار */
  function siteTokensOf(v) {
    const s = String(v || '').trim();
    if (!s) return [];
    return s.split(/[\/\-,،+]+/).map((x) => x.trim()).filter(Boolean).map((t) => {
      if (/^[A-Za-z]{1,4}[- ]?\d{2,6}$/.test(t) || /^\d{3,6}$/.test(t)) return t.toUpperCase().replace(/\s+/g, '');
      return t.replace(/\s+/g, ' ');
    });
  }
  async function summaryData(month) {
    const [ts, sv] = await Promise.all([
      tsMineRecords().catch(() => []),
      api('/api/records?kind=survey').catch(() => ({ records: [] })),
    ]);
    /* v159: يوم واحد بيتحسب مرة واحدة — نفس قاعدة شاشة الشهر (التكرار ما يضاعفش الحافز ولا البدل) */
    const tAll = dedupeDays((ts || []).filter((r) => String(r.date || '').slice(0, 7) === month));
    const sAll = (sv.records || []).filter((r) => String(r.date || '').slice(0, 7) === month);
    const out = { month, sites: 0, surveyCount: sAll.length, workDays: 0, hours: 0, bonusCount: 0, travelDays: 0, extraDays: 0, leaveDays: 0, bonusMoney: 0, travelMoney: 0 };
    const siteSet = {};
    tAll.forEach((r) => {
      const p = payloadOf(r);
      const k = p.kind || 'work';
      if (k === 'work') {
        out.workDays++;
        if (p.bonus === 'yes') { out.bonusCount += Number(p.bonusNum || 0) || 0; out.bonusMoney += tsBonusAmount(p, r.date); }
        /* v161: عدّ البدل = مجموع المعاملات كما هي (١ / ١٫٥ / ٢ …) — التوتال هو المهم */
        if (p.travel === 'yes') { out.travelDays += Number(p.travelNum || 0) || 0; out.travelMoney += tsTravelAmount(p, r.date); }
        if (p.extra === 'yes') out.extraDays += Number(p.extraNum || 0) || 0;
        siteTokensOf(p.site).forEach((t) => { siteSet[t] = 1; });
        out.hours += tsDayHours(p) || 0;
      } else if (k === 'off_unpaid') out.leaveDays++;
    });
    out.sites = Object.keys(siteSet).length;
    const rates = (window.__tsRates ? window.__tsRates() : { bonus: 70, travel: 150 });
    const monthEnd = String(month || '') + '-28';
    const base = Number(salaryAt(monthEnd) || (state.user && state.user.salary) || 0);
    out.rates = rates;
    out.base = base;
    out.payMonthName = tsMonthName((function () {
      const p = String(month || '').split('-');
      let y = parseInt(p[0], 10), m = parseInt(p[1], 10) + 1;
      while (m > 12) { m -= 12; y += 1; }
      return y + '-' + String(m).padStart(2, '0');
    })());
    out.openTag = (String(month || '') === String(todayISO()).slice(0, 7)) ? ' (الشهر لسه مفتوح)' : '';
    out.dayRate = base ? Math.round((base / 26) * 100) / 100 : 0;
    out.extraMoney = Math.round((Number(out.extraDays) || 0) * (Number(out.dayRate) || 0) * 100) / 100;
    out.expected5 = base ? Math.max(0, base - Math.round(out.leaveDays * base / 30)) : 0;
    /* v165: يوم ٢٠ = حوافز الشهر + أيام الإضافي. بدل السفر بيتأخر شهرين (بدل ديسمبر ← ٢٠ فبراير) */
    out.expected20 = Math.round(((Number(out.bonusMoney) || 0) + (Number(out.extraMoney) || 0)) * 100) / 100;
    out.total = Math.round((out.expected5 + out.expected20 + (Number(out.travelMoney) || 0)) * 100) / 100;
    out.travelPayMonth = (function () {
      const p = String(month || '').split('-');
      let y = parseInt(p[0], 10), m = parseInt(p[1], 10) + 2;
      while (m > 12) { m -= 12; y += 1; }
      return y + '-' + String(m).padStart(2, '0');
    })();
    out.travelPayMonthName = tsMonthName(out.travelPayMonth);
    out.hasData = !!(out.sites || out.workDays || out.bonusCount || out.travelDays || out.extraDays);
    return out;
  }
  function summaryRows(d) {
    return [
      ['الشهر', tsMonthName(d.month)],
      ['أيام الحضور', money(d.workDays) + ' يوم · ' + money(Math.round((Number(d.hours) || 0) * 10) / 10) + ' ساعة'],
      ['حوافز الإنتاج', money(d.bonusCount) + (Math.round((Number(d.bonusCount) || 0) * (Number(d.rates.bonus) || 0)) === Math.round(Number(d.bonusMoney) || 0) ? ' × ' + money(Number(d.rates.bonus) || 0) : '') + ' = ' + money(Number(d.bonusMoney) || 0) + ' جنيه'],
      ['بدل السفر', money(d.travelDays) + (Math.round((Number(d.travelDays) || 0) * (Number(d.rates.travel) || 0)) === Math.round(Number(d.travelMoney) || 0) ? ' × ' + money(Number(d.rates.travel) || 0) : '') + ' = ' + money(Number(d.travelMoney) || 0) + ' جنيه'],
      ['أيام إضافي', money(d.extraDays) + (d.dayRate ? ' × ' + money(d.dayRate) + ' = ' + money(d.extraMoney) : '') + ' جنيه'],
      ['الراتب الأساسي', d.base ? money(d.base) + ' جنيه' : 'حدد راتبك'],
      ['§الدفعات المتوقعة', ''],
      ['يوم ٥ ' + (d.payMonthName || '') + ' — الراتب', d.expected5 ? money(d.expected5) + ' جنيه' : 'حدد راتبك الأساسي'],
      ['يوم ٢٠ ' + (d.payMonthName || '') + ' — حوافز ' + money(Number(d.bonusMoney) || 0) + ' + إضافي ' + money(Number(d.extraMoney) || 0) + d.openTag, money(d.expected20) + ' جنيه'],
      ['يوم ٢٠ ' + (d.travelPayMonthName || '') + ' — بدل ' + tsMonthName(d.month).split(' ')[0] + d.openTag, money(Number(d.travelMoney) || 0) + ' جنيه'],
      ['الإجمالي', money(d.total) + ' جنيه'],
    ];
  }
  function summaryHTML(d) {
    const rows = summaryRows(d).map((r) => (String(r[0]).charAt(0) === '§')
      ? '<div class="kv" style="border-bottom:0;padding:14px 0 4px"><span class="k" style="font-weight:800;color:#123c78;font-size:14.5px;max-width:100%">' + esc(String(r[0]).slice(1)) + '</span><span class="v"></span></div>'
      : '<div class="kv"><span class="k">' + esc(r[0]) + '</span><span class="v">' + esc(r[1]) + '</span></div>').join('');
    return '<div class="sheet" style="text-align:right"><h3>ملخص ' + esc(tsMonthName(d.month)) + '</h3>' + rows +
      '<div class="hint" style="margin-top:8px">تقديري — بيتحسب من السجلات المسجلة على السيرفر.</div></div>';
  }
  async function summaryCanvas(d) {
    const W = 1080, pad = 56;
    const rows = summaryRows(d);
    const lineH = 62;
    /* v164: الارتفاع على قد المحتوى بالظبط — هامش سفلي صغير ثابت */
    const rowsTop = 232 + 8 + lineH / 2;
    const H = Math.round(rowsTop + rows.length * lineH + 58);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.direction = 'rtl'; g.textBaseline = 'middle';
    const F = "'Noto Sans Arabic','Segoe UI',Tahoma,Arial,sans-serif";
    try { const logo = await loadImg('../icon-192.png'); g.drawImage(logo, W - pad - 110, 40, 110, 110); } catch (e) { /* تجاهل */ }
    g.fillStyle = '#123c78'; g.font = '800 44px ' + F; g.textAlign = 'right';
    g.fillText('ابتكار', W - pad - 130, 80);
    g.fillStyle = '#5b6a80'; g.font = '400 24px ' + F;
    g.fillText('by Mohamed Farag', W - pad - 130, 118);
    g.fillStyle = '#123c78'; g.font = '800 36px ' + F;
    g.fillText('ملخص ' + tsMonthName(d.month), W - pad, 200);
    g.strokeStyle = '#cfd8e6'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(pad, 232); g.lineTo(W - pad, 232); g.stroke();
    let y = rowsTop;
    /* v163: كل صف بيتقاس — لو النص طويل بنصغّر الخط بدل ما يتقص */
    const fitFont = (txt, weight, maxW, startPx, minPx) => {
      let px = startPx;
      g.font = weight + ' ' + px + 'px ' + F;
      while (g.measureText(txt).width > maxW && px > minPx) {
        px -= 1;
        g.font = weight + ' ' + px + 'px ' + F;
      }
      return px;
    };
    rows.forEach((r, i) => {
      if (String(r[0]).charAt(0) === '§') {
        g.fillStyle = '#123c78';
        g.textAlign = 'right';
        fitFont(String(r[0]).slice(1), '800', W - pad * 2 - 20, 30, 18);
        g.fillText(String(r[0]).slice(1), W - pad - 14, y);
        g.strokeStyle = '#cfd8e6'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(pad, y + lineH / 2 - 6); g.lineTo(W - pad, y + lineH / 2 - 6); g.stroke();
        y += lineH;
        return;
      }
      if (i % 2 === 0) { g.fillStyle = '#f6f9fd'; g.fillRect(pad, y - lineH / 2, W - pad * 2, lineH); }
      const labelW = Math.min(430, (W - pad * 2) * 0.42);
      const valueW = (W - pad * 2) - labelW - 28;
      g.textAlign = 'right';
      g.fillStyle = '#33415c';
      fitFont(r[0], '700', labelW, 26, 16);
      g.fillText(r[0], W - pad - 14, y);
      g.fillStyle = '#101a2b';
      fitFont(r[1], '600', valueW, 26, 15);
      g.textAlign = 'left';
      g.fillText(r[1], pad + 14, y);
      y += lineH;
    });
    g.fillStyle = '#5b6a80'; g.font = '400 20px ' + F; g.textAlign = 'center';
    g.fillText('IBTIKAR for Telecommunication Services · تقديري', W / 2, H - 30);
    return cv;
  }
  async function openSummary(month) {
    const m = month || sumPrevMonth();
    show('scr-summary');
    setRoute('summary/' + m);
    const body = $('#smBody');
    if (body) body.innerHTML = '<div class="empty">بيحسب…</div>';
    try {
      const d = await summaryData(m);
      state.summary = d;
      try { window.__summaryDbg = d; } catch (e0) { /* تجاهل */ }
      if (body && !(Number(d.base) > 0)) {
        body.innerHTML = '<div class="sheet" style="text-align:right"><h3>ملخص ' + esc(tsMonthName(m)) + '</h3><div class="hint">سجّل مرتبك الأول من الإعدادات عشان نقدر نحسب الملخص والدفعات.</div></div>';
        return;
      }
      if (body) {
        body.innerHTML = (d.hasData ? summaryHTML(d) : '<div class="sheet"><h3>ملخص ' + esc(tsMonthName(m)) + '</h3><div class="hint">مفيش بيانات للشهر ده.</div></div>') +
          '<div class="row" style="gap:8px;margin-top:10px">' +
          '<button class="btn btn-primary" id="smShare" style="flex:1">شير كصورة</button>' +
          '<button class="btn btn-soft" id="smEmail" style="flex:1">ابعت على الإيميل</button>' +
          '</div>' +
          '<div class="row" style="gap:8px;margin-top:8px">' +
          '<button class="btn btn-soft" id="smNow" style="flex:1">ملخص الشهر الحالي</button>' +
          '</div>';
        const sh = $('#smShare');
        if (sh) sh.onclick = async () => {
          try {
            const cv = await summaryCanvas(d);
            const blob = await canvasToBlob(cv);
            await shareImage(blob, 'ملخص-' + d.month + '.png', 'ملخص ' + tsMonthName(d.month));
          } catch (e) { toast('مش قادر أعمل الصورة'); }
        };
        const em = $('#smEmail');
        if (em) em.onclick = () => summaryEmail(d);
        const now = $('#smNow');
        if (now) now.onclick = () => openSummary(todayISO().slice(0, 7));
      }
    } catch (e) {
      if (body) body.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }
  async function summaryEmail(d) {
    if (!d.hasData) { toast('مفيش بيانات تتبعت للشهر ده'); return; }
    try {
      toast('بيبعت…');
      const cv = await summaryCanvas(d);
      const dataUrl = cv.toDataURL('image/png');
      const b64 = dataUrl.split(',')[1];
      const tok = await gToken(false, true);
      const prof = await (await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { Authorization: 'Bearer ' + tok } })).json();
      const to = (prof && prof.emailAddress) || '';
      if (!to) throw new Error('مش عارف بريد الحساب');
      const bnd = 'sm' + Date.now();
      const raw = [
        'To: ' + to,
        'Subject: =?UTF-8?B?' + btoa(unescape(encodeURIComponent('ملخص ' + tsMonthName(d.month)))) + '?=',
        'MIME-Version: 1.0',
        'Content-Type: multipart/mixed; boundary="' + bnd + '"',
        '',
        '--' + bnd,
        'Content-Type: text/plain; charset="UTF-8"',
        '',
        summaryRows(d).map((r) => r[0] + ': ' + r[1]).join('\n'),
        '',
        '--' + bnd,
        'Content-Type: image/png; name="summary.png"',
        'Content-Disposition: attachment; filename="summary.png"',
        'Content-Transfer-Encoding: base64',
        '',
        b64,
        '',
        '--' + bnd + '--',
      ].join('\r\n');
      const body = JSON.stringify({ raw: btoa(unescape(encodeURIComponent(raw))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') });
      const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body,
      });
      if (!r.ok) throw new Error('gmail ' + r.status);
      toast('الملخص اتبعت على ' + to);
      try { localStorage.setItem('srv2:sumSent:' + d.month, '1'); } catch (e) { /* تجاهل */ }
    } catch (e) { toast(e.message || 'مش قادر أبعت الملخص'); }
  }
  async function summaryAutoCheck() {
    try {
      if (!state.user) return;
      if (!(state.user.sumEmail == null ? 1 : Number(state.user.sumEmail))) return;
      const d = new Date();
      if (d.getDate() !== 1) return;
      const m = sumPrevMonth();
      let sent = '';
      try { sent = localStorage.getItem('srv2:sumSent:' + m) || ''; } catch (e) { sent = ''; }
      if (sent) return;
      const data = await summaryData(m);
      if (!data.hasData) return;
      /* الإرسال الأوتوماتيك محتاج توكن جاهز — ما بنفتحش نافذة جوجل لوحدنا */
      if (!gTokenCached()) return;
      try { await summaryEmail(data); } catch (e) { /* تجاهل */ }
    } catch (e) { /* تجاهل */ }
  }

  function bindBk() {
    const t = $('#bkToggle');
    if (t) t.onclick = async () => {
      const next = Number(state.user.bkOn) ? 0 : 1;
      try {
        const d = await api('/api/me', { method: 'PATCH', body: { empno: state.user.empno || '', bkOn: next } });
        if (d && d.user) state.user.bkOn = d.user.bkOn;
        paintBk();
        toast(next ? 'النسخ التلقائي شغال' : 'النسخ التلقائي اتوقف');
      } catch (e) { toast(e.message || 'مش قادر أحفظ'); }
    };
    const e = $('#bkEveryBtn');
    if (e) e.onclick = async () => {
      const v = prompt('النسخ التلقائي كل كام ساعة؟ (مثلاً 24)', String(bkEveryHours()));
      if (v === null) return;
      const n = Math.round(Number(String(v).replace(/[^0-9]/g, '')));
      if (!n || n < 1) { toast('اكتب رقم ساعات صحيح'); return; }
      try {
        const d = await api('/api/me', { method: 'PATCH', body: { empno: state.user.empno || '', bkEvery: n } });
        if (d && d.user) state.user.bkEvery = d.user.bkEvery;
        paintBk();
        toast('بقى كل ' + toAr(bkEveryHours()) + ' ساعة');
      } catch (err) { toast(err.message || 'مش قادر أحفظ'); }
    };
    const dl = $('#bkDownload');
    if (dl) dl.onclick = bkDownloadNow;
    const im = $('#bkImport');
    if (im) im.onclick = () => { const f = $('#bkFile'); if (f) f.click(); };
    const fl = $('#bkFile');
    if (fl) fl.onchange = async () => {
      const file = fl.files && fl.files[0];
      fl.value = '';
      if (!file) return;
      try { await bkRestoreText(await file.text()); } catch (e) { toast('الملف مش مقروء'); }
    };
    const du = $('#bkDriveUp');
    if (du) du.onclick = async () => {
      try {
        const st = await driveRefresh();
        if (!st.connected) {
          /* ضغطة المستخدم = السماح بفتح نافذة الموافقة (مرة واحدة في العمر) */
          toast('بيفتح جوجل…');
          const d = await api('/api/google/start');
          if (!d || !d.url) { toast('مش قادر أفتح جوجل'); return; }
          try { window.open(d.url, '_blank', 'noopener'); } catch (e) { location.href = d.url; }
          return;
        }
        toast('بيرفع على درايف…');
        const r = await api('/api/google/drive-backup', { method: 'POST', body: {} });
        bkLastSet(Date.now());
        bkDriveSet(true);
        paintBk();
        if (r && r.ok === false && r.queued) toast('النسخة اتخزنت ومستنية الرفع — هتترفع لوحدها');
        else toast('اترفعت على درايف');
      } catch (e) { toast(e.message || 'مش قادر أرفع على درايف'); }
    };
    const di = $('#bkDriveIn');
    if (di) di.onclick = bkPickDrive;
    const em = $('#bkEmail');
    if (em) em.onclick = bkEmailNow;
    const shApp = $('#stShareApp');
    if (shApp) shApp.onclick = shareApp;
    const sn = $('#bkServerNow');
    if (sn) sn.onclick = bkServerNow;
    const box = $('#bkServerList');
    if (box) box.addEventListener('click', (ev) => {
      const b = ev.target.closest ? ev.target.closest('[data-bksrv]') : null;
      if (b) bkServerDownload(b.getAttribute('data-bksrv'));
    });
  }

  function bind() {
    $('#setupForm').addEventListener('submit', doSetup);
    $('#loginForm').addEventListener('submit', doLogin);
    try {
      const bell = $('#hmBell');
    if (bell) bell.onclick = () => openNotifSheet();
    const nbtn = $('#stNotifBtn');
    if (nbtn) nbtn.onclick = async () => {
      if (!state.user) return;
      const on = !state.user.notifOn;
      try {
        const d = await api('/api/me/notif', { method: 'POST', body: { on } });
        state.user.notifOn = !!(d && d.notifOn);
        toast(state.user.notifOn ? 'الإشعارات اتشغلت' : 'الإشعارات اتقفلت');
      } catch (e) { toast(e.message || 'مش قادر أغير الإعداد'); }
      await notifRefresh();
      notifPaintSetting();
    };
    const suggBtn = $('#stSuggBtn');
    if (suggBtn) suggBtn.onclick = () => openSuggest();
    const locBtn = $('#stLocBtn');
    if (locBtn) locBtn.onclick = async () => {
      const on = !!(state.user && state.user.locOn);
      if (on) {
        if (!confirm('تقفل تسجيل الموقع على حسابك؟')) return;
        try {
          const d = await api('/api/me/loc', { method: 'POST', body: { on: false } });
          state.user.locOn = !!(d && d.locOn);
          try { locOnSet(false); } catch (e) { /* تجاهل */ }
          toast('تسجيل الموقع اتقفل');
        } catch (e) { toast(e.message || 'مش قادر أقفله'); }
        await locPaint();
        return;
      }
      if (!confirm('تفتح تسجيل الموقع على حسابك؟ الموقع هيتسجل كل ما تفتح التطبيق.')) return;
      try {
        const d = await api('/api/me/loc', { method: 'POST', body: { on: true } });
        state.user.locOn = !!(d && d.locOn);
      } catch (e) { toast(e.message || 'مش قادر أفعّله'); return; }
      await askGeoPermission();
      await locCapture(true);
      await locPaint();
    };
    const pkb = $('#lgPkBtn');
      if (pkb) pkb.onclick = pkLogin;
      const lgu = $('#lgUser');
      if (lgu) {
        lgu.addEventListener('input', () => { paintPasskeyLogin().catch(() => {}); });
        lgu.addEventListener('change', () => { paintPasskeyLogin().catch(() => {}); });
        try { const last = localStorage.getItem('srv2.lastUser') || ''; if (last && !lgu.value) lgu.value = last; } catch (e) { /* تجاهل */ }
      }
      paintPasskeyLogin().catch(() => {});
    } catch (e) { /* تجاهل */ }
    $('#hmOut').addEventListener('click', logout);
    $('#hmSettings').addEventListener('click', openSettings);
    $('#nwBack').addEventListener('click', goHome);
    $('#stBack').addEventListener('click', goHome);
    $('#stOut').addEventListener('click', logout);
    const saveSelf = async (body, msg) => {
      try {
        const d = await api('/api/me', { method: 'PATCH', body: Object.assign({ empno: state.user.empno || '' }, body) });
        if (d && d.user) { state.user.salary = d.user.salary; state.user.bonusRate = d.user.bonusRate; state.user.travelRate = d.user.travelRate; }
        if (d && d.rateHistory) { state.rateHistory = d.rateHistory; window.__rateHist = d.rateHistory; }
        if (d && d.salaryHistory) { state.salaryHistory = d.salaryHistory; window.__salaryHist = d.salaryHistory; }
        if (d && d.user) window.__me = d.user;
        toast(msg);
        openSettings();
      } catch (e) { toast(e.message || 'مش قادر أحفظ'); }
    };
    const salBtn = $('#stSalBtn');
    if (salBtn) salBtn.onclick = async () => {
      const cur = Number(state.user.salary || 0);
      const r = await askEffective({
        title: 'الراتب الأساسي الشهري',
        hint: 'الشهور اللي قبل تاريخ السريان بتفضل على قيمتها القديمة.',
        fields: [{ key: 'salary', label: 'الراتب (جنيه)', value: cur ? String(cur) : '', placeholder: 'مثال: 7500' }],
        dateDef: todayISO(), okText: 'حفظ الراتب'
      });
      if (!r) return;
      saveSelf({ salary: r.values.salary, salaryFrom: r.date, screen: 'settings' }, 'اتحفظ الراتب — ساري من ' + r.date);
    };
    const seBtn = $('#stSumEmailBtn');
    if (seBtn) seBtn.onclick = async () => {
      const next = (state.user.sumEmail == null ? 1 : Number(state.user.sumEmail)) ? 0 : 1;
      try {
        const d = await api('/api/me', { method: 'PATCH', body: { empno: state.user.empno || '', sumEmail: next } });
        if (d && d.user) state.user.sumEmail = d.user.sumEmail;
        openSettings();
        toast(next ? 'الملخص الشهري هيتابع على الإيميل' : 'إرسال الملخص اتوقف');
      } catch (e) { toast(e.message || 'مش قادر أحفظ'); }
    };
    const pushBtn = $('#stPushBtn');
    if (pushBtn) pushBtn.onclick = pushEnable;
    const pushTestBtn = $('#stPushTest');
    if (pushTestBtn) pushTestBtn.onclick = async () => {
      pushTestBtn.disabled = true;
      toast('بيبعت إشعار تجريبي…');
      try {
        const d = await api('/api/push/test', { method: 'POST', body: {} });
        const r = (d && d.result) || {};
        const sent = Number(r.sent || 0);
        toast(sent ? 'اتبعت — استنى الإشعار على التليفون' : ('مش راح: ' + (r.error || (r.errors && r.errors[0]) || 'سبب غير معروف')));
      } catch (e) { toast(e.message || 'الإرسال فشل'); }
      pushTestBtn.disabled = false;
    };
    const iaBtn = $('#stImgAutoBtn');
    if (iaBtn) iaBtn.onclick = async () => {
      const next = phAutoOn() ? 0 : 1;
      try {
        const d = await api('/api/me', { method: 'PATCH', body: { empno: state.user.empno || '', imgAuto: next } });
        if (d && d.user) state.user.imgAuto = d.user.imgAuto;
        paintBk();
        toast(next ? 'تحسين الصور شغال' : 'تحسين الصور اتوقف');
      } catch (e) { toast(e.message || 'مش قادر أحفظ'); }
    };
    const ratesBtn = $('#stRatesBtn');
    /* سعر البدل والحافز: مسؤول النظام بس */
    const canRates = !!(state.user && state.user.role === 'admin');
    if (ratesBtn) ratesBtn.classList.toggle('hidden', !canRates);
    if (ratesBtn) ratesBtn.onclick = async () => {
      const r = await askEffective({
        title: 'سعر الحافز والبدل',
        hint: 'الأيام اللي قبل تاريخ السريان بتفضل بسعرها القديم.',
        fields: [
          { key: 'bonus', label: 'حافز الإنتاج (جنيه لكل موقع)', value: String(Number(state.user.bonusRate == null ? 70 : state.user.bonusRate)) },
          { key: 'travel', label: 'بدل السفر (جنيه لليوم)', value: String(Number(state.user.travelRate == null ? 150 : state.user.travelRate)) }
        ],
        dateDef: todayISO(), okText: 'حفظ الأسعار'
      });
      if (!r) return;
      saveSelf({ bonusRate: r.values.bonus, travelRate: r.values.travel, rateFrom: r.date, screen: 'settings' }, 'اتحفظت الأسعار — سارية من ' + r.date);
    };
    const empBtn = $('#stEmpBtn');
    if (empBtn) empBtn.onclick = () => askEmpno(true);
    const upd = $('#stUpdate');
    if (upd) upd.onclick = async () => {
      const r = await checkUpdate(true);
      if (r === 'same') toast('إنت على آخر نسخة (' + APP_VERSION + ')');
      else if (r === 'reloading') toast('فيه تحديث — بيحدّث…');
      else toast('مش قادر أتأكد من التحديث دلوقتي');
    };
    $('#rcBack').addEventListener('click', goHome);
    $('#rcShare').addEventListener('click', () => {
      const id = state.viewId;
      if (!id) { toast('افتح السجل الأول'); return; }
      const b = $('#rcShare');
      b.disabled = true;
      shareRecord(id).finally(() => { b.disabled = false; });
    });
    const smBack = $('#smBack');
    if (smBack) smBack.addEventListener('click', goHome);
    $('#adBack').addEventListener('click', goHome);
    bindBk();
  }

  async function restoreRoute() {
    suppressPush = true;
    try { return await restoreRouteInner(); } finally { suppressPush = false; }
  }
  async function restoreRouteInner() {
    const r = parseRoute();
    if (!state.user) { setRoute('login'); show('scr-login'); return; }
    if (r.name === 'admin' && isBossRole()) { return openAdmin(r.arg); }
    if (r.name === 'settings') { return openSettings(); }
    if (r.name === 'new') { return openNew(r.arg); }
    if (r.name === 'section' && r.arg && KIND_LABEL[r.arg]) {
      state.mode = 'hub';
      return goHome();
    }
    if (r.name === 'month' && /^\d{4}-\d{2}$/.test(r.arg)) {
      return openMonthView(r.arg);
    }
    if (r.name === 'summary' && /^\d{4}-\d{2}$/.test(r.arg)) {
      return openSummary(r.arg);
    }
    if (r.name === 'list' && r.arg && KIND_LABEL[r.arg]) {
      state.mode = 'list';
      state.kind = r.arg;
      return goHome();
    }
    if (r.name === 'record' && r.arg) {
      state.mode = 'list';
      return goHome().then(() => openRecord(decodeURIComponent(r.arg)));
    }
    return goHome();
  }

  let navLock = false;
  window.addEventListener('hashchange', () => {
    if (navLock || !state.user) return;
    navLock = true;
    restoreRoute().finally(() => { setTimeout(() => { navLock = false; }, 300); });
  });

  async function boot() {
    bind();
    backGuardStart();
    /* v139: بوابة التثبيت — مفيش دخول ولا إذن إشعارات قبل ما التطبيق يتثبت */
    try { await obRun(); } catch (e) { /* تجاهل */ }
    await bootFlow();
  }

  async function bootFlow() {
    if (state.token) {
      try {
        const d = await api('/api/me');
        state.user = d.user;
        state.grants = d.grants || [];
        setPermsFrom(d);
        state.byKind = d.byKind || {};
        if (d.rateHistory) { state.rateHistory = d.rateHistory; window.__rateHist = d.rateHistory; }
        if (d.salaryHistory) { state.salaryHistory = d.salaryHistory; window.__salaryHist = d.salaryHistory; }
        window.__me = d.user || null;
        /* v142: لو لسه على الباسورد الافتراضي، الشاشة الإجبارية الأول */
        if (state.user && state.user.mustChangePassword) { try { await forcePasswordChange(); } catch (e) { /* تجاهل */ } }
        if (needSalary()) { try { await forceSalarySetup(); } catch (e) { /* تجاهل */ } }
        restoreRoute();
        try { bkAuto(); } catch (e) { /* تجاهل */ }
        try { offCount(); offFlush(); } catch (e) { /* تجاهل */ }
        /* مؤجلة بعد ما الشاشة تستقر — عشان مفيش أي حاجة ترسم أو تطلب إذن في أول ثانية */
        try { paintPermGate().catch(() => {}); } catch (e) { /* تجاهل */ }
        try { setTimeout(() => { pushRefresh(); }, 3500); } catch (e) { /* تجاهل */ }
        try { setTimeout(() => { pushMaybePrompt(); }, 6000); } catch (e) { /* تجاهل */ }
        try { setTimeout(() => { summaryAutoCheck(); }, 9000); } catch (e) { /* تجاهل */ }
        try { setTimeout(() => { locCapture(true); }, 4000); } catch (e) { /* تجاهل */ }
        try { setTimeout(() => { notifRefresh(); }, 1500); } catch (e) { /* تجاهل */ }
        try { loadOptions(); } catch (e) { /* تجاهل */ }
        return;
      } catch (e) {
        setToken('');
      }
    }
    try {
      const h = await api('/api/health');
      if (h.needsSetup) { setRoute('setup'); show('scr-setup'); return; }
    } catch (e) { /* لو السيرفر مش راد، نعرض الدخول */ }
    setRoute('login');
    show('scr-login');
  }

  /* تثبيت التطبيق على الموبايل */
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvt = e;
    const b = document.getElementById('hubInstall');
    if (b) b.classList.remove('hidden');
    /* لو إحنا واقفين على خطوة التثبيت، الزرار بيظهر على طول */
    try { if (!OB.done && OB.step === 'install') obRenderInstall(); } catch (err) { /* تجاهل */ }
  });
  async function doInstall() {
    if (!installEvt) { toast('من قائمة المتصفح: «إضافة إلى الشاشة الرئيسية»'); return; }
    installEvt.prompt();
    try { await installEvt.userChoice; } catch (e) {}
    installEvt = null;
    const b = document.getElementById('hubInstall');
    if (b) b.classList.add('hidden');
  }


  /* ================= الأونبوردننج (v139) =================
     الترتيب اللي محمد حدده:
       ١) ثبّت التطبيق  ٢) اسمح بالإشعارات (إجباري)  ٣) اسمح بالموقع (إجباري + قراءة فعلية)  ٤) دخول
     الكاميرا والمايك والمعرض مش هنا خالص — بتتطلب وقت الاستخدام.
     كل خطوة بزرارها لوحدها وطلب واحد بس: ممنوع طلبين ورا بعض،
     كروم بيرفض الطلبات المتلزقة (permissions cooldown).
     مفيش تعدّي من غير إذن، ومفيش طريق مسدود: «جرب تاني» + خطوات
     المتصفح، ورقم مسؤول النظام لو الإذن مش راضي يفتح. */
  const OB = { queue: [], at: 0, step: '', done: false, resolve: null, timer: 0, waited: false, tried: {}, fix: null };

  function obIsStandalone() {
    try {
      const m = window.matchMedia;
      if (m && (m('(display-mode: standalone)').matches || m('(display-mode: fullscreen)').matches || m('(display-mode: minimal-ui)').matches)) return true;
    } catch (e) { /* تجاهل */ }
    if (navigator.standalone === true) return true;
    try { if (String(document.referrer || '').indexOf('android-app://') === 0) return true; } catch (e) { /* تجاهل */ }
    return false;
  }
  function obIsIOS() {
    const ua = String(navigator.userAgent || '');
    if (/iPad|iPhone|iPod/i.test(ua)) return true;
    /* آيباد الجديد بيتعرّف كـ Mac — بنفرقه باللمس */
    return /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  }
  function obNotifState() {
    const s = notifState();
    return s === 'default' ? 'prompt' : s;
  }
  const GEO_FIX_KEY = 'srv2.geoFixAt';
  function obGeoFixOk() { try { return Number(localStorage.getItem(GEO_FIX_KEY) || 0) > 0; } catch (e) { return false; } }
  function obGeoFixMark() { try { localStorage.setItem(GEO_FIX_KEY, String(Date.now())); } catch (e) { /* تجاهل */ } }
  function obSetMsg(t) {
    const el = $('#obMsg');
    if (el) el.textContent = t || '';
  }
  function obChip(st) {
    if (st === 'granted') return '<span class="ob-chip ok">تم</span>';
    if (st === 'denied') return '<span class="ob-chip no">محظور من المتصفح</span>';
    if (st === 'nofix') return '<span class="ob-chip wait">مسموح — مفيش قراءة</span>';
    if (st === 'unsupported') return '<span class="ob-chip wait">الجهاز مش بيدعمها</span>';
    return '<span class="ob-chip wait">مطلوب</span>';
  }
  function obStepsBox(title, items, foot) {
    return '<div class="inst-steps-h">' + title + '</div><ol class="inst-ol">' +
      items.map((t) => '<li>' + t + '</li>').join('') + '</ol>' +
      (foot ? '<div class="hint" style="margin-top:8px">' + foot + '</div>' : '');
  }
  const OB_HELP_LINE = '<div class="hint" style="margin-top:10px;text-align:center">لو الإذن مش راضي يفتح خالص: كلّم مسؤول النظام على <span class="num-ltr">01027754700</span></div>';
  function obManualStepsHTML() {
    if (obIsIOS()) {
      return obStepsBox('التثبيت على الآيفون / الآيباد (سفاري)', [
        'دوس على زر المشاركة <span class="inst-ico">⬆</span> في شريط سفاري اللي تحت.',
        'اختار «إضافة إلى الشاشة الرئيسية» <span class="inst-ico">➕</span>.',
        'دوس «إضافة» فوق على اليمين.',
        'اقفل المتصفح وافتح «ابتكار» من الأيقونة الجديدة.',
      ], 'لو زر المشاركة مش ظاهر: افتح اللينك في سفاري الأول، وبعدين كرر الخطوات.');
    }
    return obStepsBox('خطوات التثبيت اليدوي', [
      'دوس على النقط الثلاثة <span class="inst-ico">⋮</span> في المتصفح (أو أيقونة التثبيت في شريط العنوان).',
      'اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',
      'أكّد «تثبيت».',
      'افتح «ابتكار» من الأيقونة اللي اتضافت.',
    ], 'لو مش لاقي «تثبيت التطبيق»: دوّر على أيقونة التثبيت في شريط العنوان، أو «إضافة إلى الشاشة الرئيسية» في قائمة المتصفح.');
  }
  function obNotifHelpHTML() {
    return obStepsBox('لو المتصفح حظر الإشعارات', [
      'دوس على العلامة <span class="inst-ico">🔒</span> (أو «إعدادات الموقع») جنب عنوان اللينك.',
      'اختار «الأذونات» ← «الإشعارات».',
      'حوّلها لـ«السماح»، وارجع للتطبيق.',
      'دوس «جرب تاني» — الحالة بتتحدث لوحدها.',
    ]) + OB_HELP_LINE;
  }
  function obGeoHelpHTML() {
    return obStepsBox('لو المتصفح حظر الموقع', [
      'دوس على العلامة <span class="inst-ico">🔒</span> جنب عنوان اللينك.',
      'اختار «الأذونات» ← «الموقع».',
      'حوّلها لـ«السماح»، وارجع للتطبيق.',
      'دوس «جرب تاني» — الحالة بتتحدث لوحدها.',
    ]) + OB_HELP_LINE;
  }
  function obNoFixHelpHTML() {
    return obStepsBox('الإذن تمام بس مفيش قراءة للموقع', [
      'شغّل الـGPS من إعدادات التليفون (أو اسحب شريط الإشعارات ودوس الموقع).',
      'اتأكد إن وضع الطيران مقفول، واطلع مكان مكشوف شوية.',
      'ارجع للتطبيق ودوس «جرب تاني».',
    ], 'لازم التطبيق يقرا موقعك فعليًا مرة واحدة قبل ما نكمل — مش كفاية إن الإذن مسموح.') + OB_HELP_LINE;
  }

  /* ---------- رسم الخطوات ---------- */
  /* خطوة التثبيت: الزرار الأساسي بيظهر بس لو المتصفح فعلاً عارض التثبيت
     (beforeinstallprompt موجود). غير كده الخطوات اليدوية + «أكمل في
     المتصفح» بيظهروا على طول — عشان مفيش حد يدوس زرار وميحصلش حاجة. */
  function obRenderInstall() {
    const body = $('#obBody');
    if (!body) return;
    const canPrompt = !!installEvt;
    const ios = obIsIOS();
    body.innerHTML = '<h2 class="ob-title">ثبّت التطبيق الأول</h2>' +
      '<p class="hint ob-sub">التطبيق لازم يتفتح من الأيقونة اللي على شاشتك، مش من جوه المتصفح. التثبيت هو اللي بيخلّي الإشعارات توصل والسجل يتحفظ صح.</p>' +
      '<button class="btn btn-primary' + (canPrompt ? '' : ' hidden') + '" id="obInstallBtn" type="button">ثبّت التطبيق</button>' +
      '<div class="msg" id="obMsg"></div>' +
      '<div class="inst-steps' + (canPrompt ? ' hidden' : '') + '" id="obStepsBox">' + (canPrompt ? '' : obManualStepsHTML()) + '</div>' +
      '<button class="btn btn-ghost' + (canPrompt || ios ? ' hidden' : '') + '" id="obSkip" type="button" style="margin-top:10px">أكمل في المتصفح</button>';
    const btn = $('#obInstallBtn');
    if (btn) btn.onclick = () => { obInstallNow().catch(() => {}); };
    const skip = $('#obSkip');
    if (skip) skip.onclick = () => { obSetMsg(''); obNext(); };
  }
  function obShowManualSteps() {
    if (OB.done || OB.step !== 'install') return;
    const box = $('#obStepsBox');
    if (!box) return;
    if (!box.innerHTML) box.innerHTML = obManualStepsHTML();
    box.classList.remove('hidden');
    const btn = $('#obInstallBtn');
    if (btn) { btn.classList.add('hidden'); btn.disabled = false; }
    /* المخرج الضيق ده للحالة دي بس: المتصفح مش عارض تثبيت خالص + مش آيفون */
    const skip = $('#obSkip');
    if (skip && !obIsIOS()) skip.classList.remove('hidden');
  }
  async function obInstallNow() {
    const btn = $('#obInstallBtn');
    /* الحدث مش موجود وقت الدوسة: الخطوات اليدوية على طول — مش زرار معطّل */
    if (!installEvt) { obShowManualSteps(); obSetMsg(''); return; }
    const evt = installEvt;
    if (btn) btn.disabled = true;
    obSetMsg('');
    let outcome = '';
    try {
      const pr = evt.prompt();
      if (pr && typeof pr.then === 'function') { try { await pr; } catch (e) { /* تجاهل */ } }
      /* لو نافذة التثبيت معلّقتش أو المتصفح رفض يفتحها، بنفتح الطريق اليدوي
         بدل ما الزرار يفضل معطّل للأبد */
      outcome = await Promise.race([
        Promise.resolve(evt.userChoice).then((r) => (r && r.outcome) || 'dismissed').catch(() => 'dismissed'),
        new Promise((res) => setTimeout(() => res('timeout'), 2500)),
      ]);
    } catch (e) { outcome = 'error'; }
    const hub = document.getElementById('hubInstall');
    if (hub) hub.classList.add('hidden');
    if (outcome === 'accepted') {
      obSetMsg('تمام — كمّل التثبيت من نافذة المتصفح.');
      /* لو المتصفح مابعتش appinstalled، منسيبش حد واقف */
      setTimeout(() => {
        if (OB.done || OB.step !== 'install') return;
        if (obIsStandalone()) { obSetMsg(''); obNext(); return; }
        installEvt = null;
        obShowManualSteps();
        obSetMsg('لو نافذة التثبيت لسه مفتوحة كمّلها، أو استخدم الخطوات اللي تحت.');
      }, 4000);
      return;
    }
    installEvt = null;
    if (btn) btn.disabled = false;
    obShowManualSteps();
    obSetMsg(outcome === 'timeout' ? 'المتصفح مفتحش نافذة التثبيت — استخدم الخطوات اللي تحت.' : 'التثبيت مكملش — جرّب الخطوات اللي تحت.');
  }

  function obRenderNotif(st) {
    const body = $('#obBody');
    if (!body) return;
    const granted = st === 'granted';
    const un = st === 'unsupported';
    const blocked = st === 'denied';
    const label = (granted || un) ? 'التالي' : (blocked ? 'جرب تاني' : 'اسمح بالإشعارات');
    const help = blocked || !!OB.tried.notif;
    body.innerHTML = '<h2 class="ob-title">اسمح بالإشعارات</h2>' +
      '<p class="hint ob-sub">الإشعارات هي اللي بتوصلك بيها طلب عهدة أو ميعاد تحرك أول ما يحصل. لازم تسمح بيها قبل ما نكمل.</p>' +
      '<div class="ob-state"><span class="ob-state-l">حالة الإذن</span>' + obChip(st) + '</div>' +
      '<button class="btn btn-primary" id="obNotifBtn" type="button">' + label + '</button>' +
      '<div class="inst-steps' + (help ? '' : ' hidden') + '">' + obNotifHelpHTML() + '</div>';
    const btn = $('#obNotifBtn');
    if (btn) btn.onclick = async () => {
      if (st === 'granted' || st === 'unsupported') { obNext(); return; }
      btn.disabled = true;
      OB.tried.notif = true;
      /* طلب واحد بس — من جوه دوسة المستخدم */
      if (st === 'prompt') {
        try { await Notification.requestPermission(); } catch (e) { /* تجاهل */ }
      }
      btn.disabled = false;
      obRenderNotif(obNotifState());
    };
  }

  function obRenderGeo(st) {
    const body = $('#obBody');
    if (!body) return;
    const ok = st === 'granted';
    const un = st === 'unsupported';
    const blocked = st === 'denied';
    const label = (ok || un) ? 'التالي' : (st === 'prompt' ? 'اسمح بالموقع' : 'جرب تاني');
    const help = blocked || st === 'nofix' || !!OB.tried.geo;
    body.innerHTML = '<h2 class="ob-title">اسمح بالموقع</h2>' +
      '<p class="hint ob-sub">الموقع بيتسجل مع صور السيرفي عشان نعرف مكان الشغل على الموقع. لازم نقرا موقعك مرة واحدة قبل ما نكمل.</p>' +
      '<div class="ob-state"><span class="ob-state-l">حالة الإذن</span>' + obChip(st) + '</div>' +
      '<button class="btn btn-primary" id="obGeoBtn" type="button">' + label + '</button>' +
      '<div class="inst-steps' + (help ? '' : ' hidden') + '">' + (st === 'nofix' ? obNoFixHelpHTML() : obGeoHelpHTML()) + '</div>';
    const btn = $('#obGeoBtn');
    if (btn) btn.onclick = async () => {
      if (ok || un) { obNext(); return; }
      btn.disabled = true;
      OB.tried.geo = true;
      const next = await obGeoAsk();
      btn.disabled = false;
      obRenderGeo(next);
    };
  }
  async function obGeoAsk() {
    const before = await geoState();
    if (before === 'unsupported') return 'unsupported';
    if (before === 'denied') return 'denied';
    /* مش كفاية الإذن مسموح — لازم قراءة فعلية بإحداثيات */
    const c = await geoTryGet();
    const after = await geoState();
    if (after === 'denied') return 'denied';
    if (c) { obGeoFixMark(); return 'granted'; }
    return after === 'granted' ? 'nofix' : 'prompt';
  }

  /* ---------- التحكم في الترتيب ---------- */
  /* ترتيب الخطوات ثابت (تثبيت ← إشعارات ← موقع) حتى لو خطوة عدّت خلاص،
     عشان الرقم يفضل مفهوم: خطوة ٢ من ٣ دايمًا هي الإشعارات. */
  const OB_SCALE = ['install', 'notif', 'geo'];
  function obPaintHead() {
    const stepEl = $('#obStep');
    const dots = $('#obDots');
    const idx = Math.max(0, OB_SCALE.indexOf(OB.step));
    if (stepEl) stepEl.textContent = 'خطوة ' + (idx + 1) + ' من ' + OB_SCALE.length;
    if (dots) {
      let h = '';
      for (let i = 0; i < OB_SCALE.length; i++) h += '<i class="' + (i < idx ? 'done' : (i === idx ? 'on' : '')) + '"></i>';
      dots.innerHTML = h;
    }
  }
  function obRender() {
    if (OB.done) return;
    const step = OB.queue[OB.at] || '';
    OB.step = step;
    if (!step) { obFinish(); return; }
    obPaintHead();
    if (step === 'install') { obRenderInstall(); return; }
    if (step === 'notif') { obRenderNotif(obNotifState()); return; }
    if (step === 'geo') {
      obRenderGeo(obGeoFixOk() ? 'granted' : 'prompt');
      geoState().then((st) => {
        if (OB.done || OB.step !== 'geo') return;
        if (st === 'denied' || st === 'unsupported') { obRenderGeo(st); return; }
        if (st === 'granted' && !obGeoFixOk()) obRenderGeo('nofix');
      }).catch(() => {});
    }
  }
  function obNext() {
    if (OB.done) return;
    OB.at += 1;
    if (OB.at >= OB.queue.length) { obFinish(); return; }
    obRender();
  }
  function obFinish() {
    if (OB.done) return;
    OB.done = true;
    try { clearTimeout(OB.timer); } catch (e) { /* تجاهل */ }
    /* شيت الإشعارات القديم بعد الدخول ما يسألش تاني — الأونبوردننج سأل خلاص */
    try { permMark(PERM_ASKED_KEY); } catch (e) { /* تجاهل */ }
    const scr = $('#scr-onboard');
    if (scr) scr.classList.remove('active');
    const r = OB.resolve;
    OB.resolve = null;
    if (typeof r === 'function') r(true);
  }
  async function obRun() {
    /* نسخة اختبار بس: تخطّي شاشة التثبيت/الأذونات (?nob=1) */
    try { if (/[?&]nob=1/.test(location.search)) return true; } catch (e) { /* تجاهل */ }
    const q = [];
    if (!obIsStandalone()) q.push('install');
    const ns = obNotifState();
    if (ns !== 'granted' && ns !== 'unsupported') q.push('notif');
    let gs = 'prompt';
    try { gs = await geoState(); } catch (e) { gs = 'prompt'; }
    if (gs !== 'unsupported' && (gs !== 'granted' || !obGeoFixOk())) q.push('geo');
    if (!q.length) return true;
    const scr = $('#scr-onboard');
    /* لو الشاشة مش موجودة لأي سبب، منقفلش التطبيق على الناس */
    if (!scr) return true;
    OB.queue = q;
    OB.at = 0;
    OB.done = false;
    return new Promise((resolve) => {
      OB.resolve = resolve;
      show('scr-onboard');
      try { hideSplash(); } catch (e) { /* تجاهل */ }
      obRender();
    });
  }
  /* التثبيت خلص في نفس الجلسة: نكمّل للخطوة اللي بعدها على طول من غير ريفريش */
  window.addEventListener('appinstalled', () => {
    try { if (!OB.done && OB.step === 'install') { obSetMsg(''); obNext(); } } catch (e) { /* تجاهل */ }
  });
  try {
    const dmq = window.matchMedia('(display-mode: standalone)');
    const dmChange = () => {
      try { if (!OB.done && OB.step === 'install' && obIsStandalone()) { obSetMsg(''); obNext(); } } catch (e) { /* تجاهل */ }
    };
    if (dmq.addEventListener) dmq.addEventListener('change', dmChange);
    else if (dmq.addListener) dmq.addListener(dmChange);
  } catch (e) { /* تجاهل */ }

  /* ================= خطة التوزيع (v67) ================= */
  const DIST_INP = 'width:100%;min-height:44px;border:1.5px solid var(--line);border-radius:10px;padding:0 10px;background:#fff';
  const DIST_DEFAULTS = {
    operator: ['Vodafone', 'Etisalat', 'Orange', 'WE'],
    company: ['Stepway', 'Signtel', 'Barq Systems'],
    project: ['Fixed Account'],
    safety: ['بلان سيفتي', 'بدون بلان', 'مع رفيق - بدون بلان'],
    tools: ['Network Tool', 'NA'],
    car: ['Rent', 'NA'],
  };
  const DIST_DEFAULT_VALUES = { operator: 'Vodafone', company: 'Stepway', project: 'Fixed Account', safety: 'بلان سيفتي', tools: 'Network Tool', car: '' };
  const DIST_LABELS = { operator: 'المشغل', company: 'الشركة', project: 'المشروع', safety: 'بلانة السيفتي', tools: 'العدة', car: 'سيارة الدليفري', driver: 'السواق', plate: 'رقم اللوحة', coord: 'Project Co-Ordinator' };
  const DIST_MAX_TEAMS = 100;

  function distOpts(field) {
    const base = (DIST_DEFAULTS[field] || []).slice();
    /* v152: قايمة الأسماء بتتفلتر بالدور — السواق بيشوف السواقين، الكوردينيتور الكوردينيتورز، الأفراد الفنيين.
       والأسماء المحفوظة قبل كده بتفضل موجودة زي ما هي عشان الخطط القديمة ما تتأثرش. */
    const byRole = field === 'driver' ? (state.driverNames || [])
      : field === 'coord' ? (state.coordNames || [])
      : field === 'members' ? (state.techNames || [])
      : [];
    byRole.forEach((v) => { const sv = String(v == null ? '' : v).trim(); if (sv && base.indexOf(sv) < 0) base.push(sv); });
    const extra = (state.opts && state.opts[field]) || [];
    extra.forEach((v) => { if (base.indexOf(v) < 0) base.push(v); });
    return base;
  }
  function distMemberOpts() {
    const out = [];
    (state.techNames || []).forEach((n) => { const v = String(n == null ? '' : n).trim(); if (v && out.indexOf(v) < 0) out.push(v); });
    ((state.opts && state.opts.members) || []).forEach((n) => { const v = String(n == null ? '' : n).trim(); if (v && out.indexOf(v) < 0) out.push(v); });
    return out;
  }
  async function loadOptions() {
    try {
      const d = await api('/api/options');
      state.opts = (d && d.fields) || {};
    } catch (e) { state.opts = state.opts || {}; }
  }
  async function addOptionValue(field) {
    const label = DIST_LABELS[field] || field;
    let v = '';
    try { v = String(window.prompt('اكتب ' + label + ' الجديدة') || '').trim(); } catch (e) { v = ''; }
    if (!v) return '';
    try {
      const d = await api('/api/options', { method: 'POST', body: { field: field, value: v } });
      if (d && d.ok) {
        state.opts = state.opts || {};
        state.opts[field] = (state.opts[field] || []).concat([v]);
        toast('اتضافت ' + label + ': ' + v);
        return v;
      }
    } catch (e) { toast((e && e.message) || 'مش قادر أضيف'); }
    return '';
  }
  function distSelect(field, value, attrs) {
    const opts = distOpts(field);
    const cur = value || DIST_DEFAULT_VALUES[field] || (opts[0] || '');
    return '<select ' + (attrs || '') + ' data-dist="' + field + '" style="' + DIST_INP + '">' +
      opts.map((o) => '<option' + (o === cur ? ' selected' : '') + '>' + esc(o) + '</option>').join('') +
      '<option value="__add__">＋ إضافة…</option></select>';
  }
  function distSelOptionsHTML(field, value) {
    const cur = String(value == null ? '' : value).trim();
    const opts = distOpts(field).slice();
    if (cur && opts.indexOf(cur) < 0) opts.push(cur);
    return '<option value=""' + (cur ? '' : ' selected') + '>-</option>' +
      opts.map((o) => '<option' + (o === cur ? ' selected' : '') + '>' + esc(o) + '</option>').join('') +
      '<option value="__add__">＋ إضافة…</option>';
  }
  function distSelWithAdd(field, value, attrs) {
    return '<select ' + (attrs || '') + ' style="' + DIST_INP + '">' + distSelOptionsHTML(field, value) + '</select>';
  }
  function refreshDistSelect(sel, field, current) {
    if (!sel) return;
    const cur = String(current == null ? '' : current).trim();
    sel.innerHTML = distSelOptionsHTML(field, cur);
    sel.value = cur;
  }
  function distCarSelect(value) {
    return '<select id="distCar" data-dist="car" style="' + DIST_INP + '">' + distSelOptionsHTML('car', value) + '</select>';
  }
  function refreshCarSelect() {
    const cur = String((state.distDelivery && state.distDelivery.car) || '').trim();
    refreshDistSelect($('#distCar'), 'car', cur);
    if (state.distDelivery) state.distDelivery.car = cur;
  }
  function refreshDeliveryDriver() {
    const cur = String((state.distDelivery && state.distDelivery.driver) || '').trim();
    refreshDistSelect($('#distCarDriver'), 'driver', cur);
    if (state.distDelivery) state.distDelivery.driver = cur;
  }
  function distNewTeam(n) {
    return {
      team_no: String(n), operator: DIST_DEFAULT_VALUES.operator, company: DIST_DEFAULT_VALUES.company,
      project: DIST_DEFAULT_VALUES.project, site: '', work: '', gov: '', city: '',
      safety: DIST_DEFAULT_VALUES.safety, members: [], manual: [], dayTeam: 0, driver: '', plate: '',
      tools: DIST_DEFAULT_VALUES.tools, install_time: '', coord: '',
    };
  }
  function distField(label, key, ti, ph, value) {
    return '<div class="field"><label>' + esc(label) + '</label>' +
      '<input data-tf="' + esc(key) + '" data-ti="' + ti + '" placeholder="' + esc(ph || '') + '" value="' + esc(value || '') + '" style="' + DIST_INP + '"></div>';
  }
  function distTeamHTML(t, ti) {
    return '<div class="dist-team" data-team="' + ti + '">' +
      '<h4>الفريق ' + toAr(ti + 1) + ' <button type="button" data-team-del="' + ti + '" style="float:left;color:#c33;font-weight:800">✕</button></h4>' +
      '<div class="dist-form-grid">' +
        distField('رقم الفريق', 'team_no', ti, 'مثال: ٤', t.team_no) +
        '<div class="field"><label>المشغل</label>' + distSelect('operator', t.operator, 'data-tf="operator" data-ti="' + ti + '"') + '</div>' +
        '<div class="field"><label>اسم الشركة الشغال لصالحها</label>' + distSelect('company', t.company, 'data-tf="company" data-ti="' + ti + '"') + '</div>' +
        '<div class="field"><label>المشروع</label>' + distSelect('project', t.project, 'data-tf="project" data-ti="' + ti + '"') + '</div>' +
        distField('رقم الموقع', 'site', ti, 'مثال: FA3764', t.site) +
        distField('وقت التركيب', 'install_time', ti, 'مثال: 10:00 ص', t.install_time) +
        '<div class="field"><label>بلانة السيفتي</label>' + distSelect('safety', t.safety, 'data-tf="safety" data-ti="' + ti + '"') + '</div>' +
        '<div class="field"><label>Project Co-Ordinator</label>' + distSelWithAdd('coord', t.coord, 'data-tf="coord" data-ti="' + ti + '"') + '</div>' +
        '<div class="field"><label>العدة</label>' + distSelect('tools', t.tools, 'data-tf="tools" data-ti="' + ti + '"') + '</div>' +
        distField('المحافظة', 'gov', ti, 'الإسكندرية', t.gov) +
        distField('المدينة', 'city', ti, 'سموحة', t.city) +
        '<div class="field"><label>السواق</label>' + distSelWithAdd('driver', t.driver, 'data-tf="driver" data-ti="' + ti + '"') + '</div>' +
        '<div class="field"><label>رقم لوحة السيارة</label>' + distSelWithAdd('plate', t.plate, 'data-tf="plate" data-ti="' + ti + '"') + '</div>' +
        '<div class="field" style="grid-column:1/-1"><label>تفاصيل الشغل</label>' +
          '<textarea data-tf="work" data-ti="' + ti + '" rows="2" placeholder="مثال: تركيب بولة + تزريع كابل ٤٠ متر" style="' + DIST_INP + 'height:auto;padding:8px 10px;line-height:1.6">' + esc(t.work || '') + '</textarea></div>' +
        '<div class="field"><label>فريق توزيع اليوم</label>' + distDayTeamSelect(ti, t.dayTeam) + '</div>' +
        '<div class="field" style="grid-column:1/-1"><label>أفراد التيم</label>' +
          '<div data-members="' + ti + '">' + (t.members || []).map((m, mi) =>
            '<span class="dist-chip">' + esc(m) + '<button type="button" data-mdel="' + ti + '" data-mdi="' + mi + '" style="color:#c33;font-weight:800">✕</button></span>').join('') +
            (t.members && t.members.length ? '' : '<span class="hint">مفيش أفراد لسه</span>') + '</div>' +
          '<div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap">' +
            '<select data-madd="' + ti + '" style="' + DIST_INP + 'flex:1;min-width:160px">' +
              distMemberOpts().map((n) => '<option>' + esc(n) + '</option>').join('') +
              '<option value="__add__">＋ إضافة اسم…</option></select>' +
            '<button type="button" class="btn btn-soft" data-maddbtn="' + ti + '" style="width:auto;padding:0 14px;min-height:44px">إضافة</button>' +
          '</div></div>' +
        distTeamMoveFields(t, ti) +
        '<div class="field" style="grid-column:1/-1">' +
          '<button type="button" class="btn btn-primary btn-wide" data-mvsend="' + ti + '">إرسال تحرك التيم ده</button>' +
          '<div class="hint" data-mvstate="' + ti + '">' + esc(distTeamMoveState(t)) + '</div>' +
        '</div>' +
      '</div></div>';
  }
  /* ===== ربط خطة العمل بتوزيع أفراد نفس اليوم ===== */
  async function loadDistPeople(date) {
    state.distDate = date || state.distDate || todayISO();
    try {
      const d = await api('/api/records?kind=distribution&phase=people&scope=all');
      const rec = (d.records || []).filter((r) => String(r.date) === String(state.distDate))[0];
      state.distPeople = (rec && rec.payload) ? { teams: Number(rec.payload.teams) || 0, people: rec.payload.people || [] } : null;
    } catch (e) { state.distPeople = null; }
    return state.distPeople;
  }
  function distConflicts() {
    const dp = state.distPeople;
    if (!dp) return [];
    return (dp.people || []).filter((p) => (p.teams && p.teams.length) && p.status);
  }
  function distTeamNames(teamNo) {
    const dp = state.distPeople;
    if (!dp || !teamNo) return [];
    return (dp.people || []).filter((p) => (p.teams || []).indexOf(Number(teamNo)) >= 0 && !p.status).map((p) => String(p.name));
  }
  function computeDistAffected() {
    state.distAffected = [];
    if (!state.distPeople) return;
    (state.distTeams || []).forEach((t) => {
      if (!t.dayTeam) return;
      const auto = distTeamNames(t.dayTeam).slice().sort().join('|');
      const mine = (t.members || []).filter((m) => (t.manual || []).indexOf(m) < 0).slice().sort().join('|');
      if (auto !== mine) state.distAffected.push(String(t.site || ('فريق ' + t.team_no) || '—'));
    });
  }
  function distPeopleBanner() {
    const dp = state.distPeople;
    const dateTxt = fmtDate(state.distDate);
    if (!dp) {
      return '<div class="alert-card" style="border:1.5px solid #f59e0b;background:#fffbeb;text-align:right">' +
        '<b>مفيش توزيع أفراد لتاريخ ' + esc(dateTxt) + '</b>' +
        '<div class="hint">خطة العمل بتاخد أسماء الفرق من «توزيع الأفراد» لنفس التاريخ. اعمل توزيع أفراد لليوم ده الأول.</div>' +
        '<button class="btn btn-soft btn-wide" id="distGoPeople" type="button" style="margin-top:8px">روح لتوزيع الأفراد على نفس التاريخ</button></div>';
    }
    const conf = distConflicts();
    if (conf.length) {
      return '<div class="alert-card" style="border:1.5px solid #ef4444;background:#fef2f2;text-align:right">' +
        '<b>توزيع اليوم فيه تعارض — مش هينفع تحفظ الخطة قبل ما يتحل</b>' +
        '<div class="hint">' + conf.map((p) => esc(p.name) + ' (' + esc(p.status) + ')').join(' · ') +
          ' — عضو في فريق وعليه حالة في نفس الوقت.</div>' +
        '<button class="btn btn-soft btn-wide" id="distGoPeople" type="button" style="margin-top:8px">روح لتوزيع الأفراد</button></div>';
    }
    return '';
  }
  function distAffectedBanner() {
    const list = state.distAffected || [];
    if (!list.length) return '';
    return '<div class="alert-card" style="border:1.5px solid #f59e0b;background:#fffbeb;text-align:right">' +
      '<b>توزيع اليوم اتغيّر بعد ما المواقع دي اتحفظت</b>' +
      '<div class="hint">المواقع دي أفرادها في الخطة مش مطابقين لتوزيع النهاردة — راجعها وعدّلها لو محتاجة. مفيش حاجة اتغيرت تلقائيًا.</div>' +
      '<div style="margin-top:6px">' + list.map((s) => '<span class="dist-chip">' + esc(s) + '</span>').join('') + '</div></div>';
  }
  function distDayTeamSelect(ti, cur) {
    const n = state.distPeople ? Math.max(0, Number(state.distPeople.teams) || 0) : 0;
    if (!n) return '<select disabled style="' + DIST_INP + '"><option>مفيش توزيع لليوم</option></select>';
    let out = '<select data-dayteam="' + ti + '" style="' + DIST_INP + '"><option value="0">مش محدد</option>';
    for (let i = 1; i <= n; i++) out += '<option value="' + i + '"' + (Number(cur) === i ? ' selected' : '') + '>فريق ' + toAr(i) + '</option>';
    return out + '</select>';
  }
  function distFormHTML() {
    if (!state.distTeams || !state.distTeams.length) state.distTeams = [distNewTeam(1)];
    state.distDelivery = state.distDelivery || { car: '', driver: '' };
    return '<div id="distPeopleBannerHost">' + distPeopleBanner() + distAffectedBanner() + '</div>' +
      '<div class="sheet"><h3>خطة التوزيع</h3>' +
        '<div class="field"><label>التاريخ</label>' +
          '<div class="row" style="gap:8px;align-items:center">' +
            dateInputHTML('nwDate', state.distDate || todayISO(), 'flex:1;' + DIST_INP) +
          '</div></div>' +
        '<div class="hint full">كل فريق في بلوك لوحده. أي خانة تسيبها فاضية بتتسجل «-».</div>' +
      '</div>' +
      '<div class="sheet"><h3>الفرق <span class="hint" id="distCount"></span></h3>' +
        '<div id="distTeams" class="full"></div>' +
        '<button class="btn btn-soft btn-wide" id="distAddTeam" type="button">＋ فريق</button>' +
      '</div>' +
      '<div class="sheet"><h3>حالات اليوم</h3>' +
        '<div class="hint">أي حد حالته «أجازه رصيد» أو «أمين مخزن» النهاردة. الحالات دي مش بتتحسب في أي فريق.</div>' +
        '<div id="distStatusList" style="margin:8px 0"></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<select id="distStatusName" style="' + DIST_INP + 'flex:1;min-width:150px"></select>' +
          '<select id="distStatusKind" style="' + DIST_INP + 'flex:1;min-width:120px">' +
            '<option>أجازه رصيد</option><option>أمين مخزن</option>' +
          '</select>' +
          '<button type="button" class="btn btn-soft" id="distStatusAdd" style="width:auto;padding:0 14px;min-height:44px">إضافة</button>' +
        '</div>' +
      '</div>' +
      '<div class="sheet"><h3>سيارة الدليفري</h3>' +
        '<div class="field"><label>سيارة الدليفري</label>' + distCarSelect(state.distDelivery.car) + '</div>' +
        '<div class="field"><label>سائق سيارة الدليفري</label>' + distSelWithAdd('driver', state.distDelivery.driver, 'id="distCarDriver"') + '</div>' +
      '</div>';
  }

  /* ===== ميعاد التحرك — لكل تيم لوحده، والقايد بتاع التيم هو اللي بيبعته ===== */
  function distTeamMoveState(t) {
    const mv = (t && t.move && typeof t.move === 'object') ? t.move : null;
    if (!mv) return 'لسه مابعتش لسه';
    const when = mv.sentAt ? ('اتبعت ' + fmtDateTime(Number(mv.sentAt) || 0)) : 'مكتوب ولسه مابعتش';
    return (mv.time ? mv.time + ' — ' : '') + when + (mv.sentByName ? ' — بواسطة ' + mv.sentByName : '');
  }
  function distTeamMoveFields(t, ti, prefix) {
    const mv = (t && t.move && typeof t.move === 'object') ? t.move : {};
    const p = prefix || 'mv';
    return '<div class="field"><label>ميعاد تحرك التيم</label>' +
        '<input type="time" data-' + p + 'time="' + ti + '" value="' + esc(mv.time || '') + '" style="' + DIST_INP + '"></div>' +
      '<div class="field"><label>ملاحظات التحرك (اختياري)</label>' +
        '<textarea data-' + p + 'notes="' + ti + '" rows="2" placeholder="تعليمات التيم" style="' + DIST_INP + 'height:auto;padding:8px 10px;line-height:1.6">' + esc(mv.notes || '') + '</textarea></div>';
  }
  async function sendMoveNow(recId, teamIndex, t, n) {
    return await api('/api/dist/send-move', { method: 'POST', body: { recordId: recId, teamIndex: teamIndex, time: t, notes: n } });
  }
  function distIsLeaderOf(t) {
    const me = String((state.user && state.user.name) || '').replace(/\s+/g, ' ').trim();
    if (!me) return false;
    return String((t && t.coord) || '').replace(/\s+/g, ' ').trim() === me;
  }
  async function distSendTeamMove(ti, recId) {
    const t = (state.distTeams || [])[ti];
    if (!t) return;
    const tm = ($('#distTeams') ? $('#distTeams').querySelector('[data-mvtime="' + ti + '"]') : null);
    const nm = ($('#distTeams') ? $('#distTeams').querySelector('[data-mvnotes="' + ti + '"]') : null);
    const time = String((tm ? tm.value : (t.move && t.move.time)) || '').trim();
    const notes = String((nm ? nm.value : (t.move && t.move.notes)) || '').trim();
    if (!time) { toast('اكتب ميعاد تحرك التيم الأول'); return; }
    try {
      let id = recId || state.editId || '';
      if (!id) {
        const dp = distPayload();
        dp.teams[ti].move = { time: time, notes: notes };
        const saved = await api('/api/records', { method: 'POST', body: { id: '', kind: 'distribution', date: dp.date, ref: dp.date, title: 'خطة التوزيع — ' + fmtDate(dp.date), payload: dp } });
        id = (saved && saved.id) || '';
        if (id) state.editId = id;
      }
      if (!id) throw new Error('مش قادر أحفظ الخطة');
      const d = await sendMoveNow(id, ti, time, notes);
      t.move = (d && d.move) || { time: time, notes: notes, sentAt: Date.now(), sentByName: (state.user && state.user.name) || '' };
      const sent = Number((d && d.sent) || 0);
      const un = (d && d.unmatched) || [];
      toast('اتبعت لتيم ' + toAr(ti + 1) + ' — ' + toAr(sent) + ' واحد' + (un.length ? ' · مش لاقي حساب: ' + un.slice(0, 3).join('، ') : ''));
      paintDistTeams();
    } catch (e) { toast((e && e.message) || 'الإرسال فشل'); }
  }
  function paintDistTeams() {
    const box = $('#distTeams');
    if (!box) return;
    box.innerHTML = (state.distTeams || []).map((t, i) => distTeamHTML(t, i)).join('');
    try { bindDistPeopleHandlers(); } catch (e) { /* لسه */ }
    const cnt = $('#distCount');
    if (cnt) cnt.textContent = toAr((state.distTeams || []).length) + ' فريق (الحد ' + toAr(DIST_MAX_TEAMS) + ')';
    box.querySelectorAll('[data-tf]').forEach((el) => {
      const ti = Number(el.getAttribute('data-ti'));
      const key = el.getAttribute('data-tf');
      el.onchange = async () => {
        const t = state.distTeams[ti];
        if (!t) return;
        if (el.value === '__add__') {
          const v = await addOptionValue(key);
          const nv = v || t[key] || DIST_DEFAULT_VALUES[key] || '';
          t[key] = nv;
          paintDistTeams();
          refreshDeliveryDriver();
          return;
        }
        t[key] = el.value;
      };
      el.oninput = () => { const t = state.distTeams[ti]; if (t) t[key] = el.value; };
    });
    box.querySelectorAll('[data-mvtime],[data-mvnotes]').forEach((el) => {
      const ti = Number(el.getAttribute('data-mvtime') != null ? el.getAttribute('data-mvtime') : el.getAttribute('data-mvnotes'));
      el.oninput = () => {
        const t = state.distTeams[ti];
        if (!t) return;
        t.move = t.move || {};
        if (el.hasAttribute('data-mvtime')) t.move.time = el.value; else t.move.notes = el.value;
      };
      el.onchange = el.oninput;
    });
    box.querySelectorAll('[data-mvsend]').forEach((b) => {
      b.onclick = async () => {
        const ti = Number(b.getAttribute('data-mvsend'));
        b.disabled = true;
        await distSendTeamMove(ti);
        b.disabled = false;
      };
    });
    box.querySelectorAll('[data-team-del]').forEach((b) => {
      b.onclick = () => {
        const ti = Number(b.getAttribute('data-team-del'));
        state.distTeams.splice(ti, 1);
        if (!state.distTeams.length) state.distTeams = [distNewTeam(1)];
        paintDistTeams();
      };
    });
    box.querySelectorAll('[data-mdel]').forEach((b) => {
      b.onclick = () => {
        const ti = Number(b.getAttribute('data-mdel'));
        const mi = Number(b.getAttribute('data-mdi'));
        const t = state.distTeams[ti];
        if (t) { t.members.splice(mi, 1); paintDistTeams(); }
      };
    });
    box.querySelectorAll('[data-maddbtn]').forEach((b) => {
      b.onclick = async () => {
        const ti = Number(b.getAttribute('data-maddbtn'));
        const t = state.distTeams[ti];
        const sel = box.querySelector('[data-madd="' + ti + '"]');
        if (!t || !sel) return;
        let v = sel.value;
        if (v === '__add__') {
          v = await addOptionValue('members');
          if (!v) return;
          sel.innerHTML = distOpts('members').map((o) => '<option>' + esc(o) + '</option>').join('') + '<option value="__add__">＋ إضافة اسم…</option>';
        }
        if (!v) return;
        t.members = t.members || [];
        t.manual = t.manual || [];
        if (t.members.indexOf(v) < 0) t.members.push(v);
        if (t.manual.indexOf(v) < 0) t.manual.push(v);
        paintDistTeams();
      };
    });
    const add = $('#distAddTeam');
    if (add) add.onclick = () => {
      if ((state.distTeams || []).length >= DIST_MAX_TEAMS) { toast('الحد الأقصى ' + toAr(DIST_MAX_TEAMS) + ' فريق في اليوم'); return; }
      state.distTeams.push(distNewTeam(state.distTeams.length + 1));
      paintDistTeams();
    };
    const car = $('#distCar');
    if (car) {
      car.onchange = async () => {
        if (car.value === '__add__') {
          const v = await addOptionValue('car');
          if (v) state.distDelivery.car = v;
          refreshCarSelect();
          return;
        }
        state.distDelivery.car = car.value;
      };
      car.oninput = () => { state.distDelivery.car = car.value; };
    }
    const cd = $('#distCarDriver');
    if (cd) {
      cd.onchange = async () => {
        if (cd.value === '__add__') {
          const v = await addOptionValue('driver');
          if (v) state.distDelivery.driver = v;
          refreshDeliveryDriver();
          paintDistTeams();
          return;
        }
        state.distDelivery.driver = cd.value;
      };
      cd.oninput = () => { state.distDelivery.driver = cd.value; };
    }
  }
  function paintStatusList() {
    const box = $('#distStatusList');
    if (!box) return;
    const list = state.distStatuses || [];
    box.innerHTML = list.length
      ? list.map((x, i) => '<span class="dist-chip">' + esc(x.name) + ' — ' + esc(x.status) +
        '<button type="button" data-sdel="' + i + '" style="color:#c33;font-weight:800">✕</button></span>').join('')
      : '<span class="hint">مفيش حالات النهاردة</span>';
    const sel = $('#distStatusName');
    if (sel) {
      const cur = sel.value;
      sel.innerHTML = distMemberOpts().map((n) => '<option>' + esc(n) + '</option>').join('');
      if (cur) sel.value = cur;
    }
    box.querySelectorAll('[data-sdel]').forEach((b) => {
      b.onclick = () => { state.distStatuses.splice(Number(b.getAttribute('data-sdel')), 1); paintStatusList(); };
    });
    const add = $('#distStatusAdd');
    if (add) {
      add.onclick = () => {
        const n = $('#distStatusName'), k = $('#distStatusKind');
        const name = n ? String(n.value || '').trim() : '';
        const status = k ? String(k.value || '').trim() : '';
        if (!name) { toast('اختار اسم الأول'); return; }
        state.distStatuses = state.distStatuses || [];
        if (state.distStatuses.some((x) => x.name === name)) { toast('الاسم متسجل بالفعل'); return; }
        state.distStatuses.push({ name, status });
        paintStatusList();
      };
    }
  }
  function bindDistForm() {
    state.techNames = state.techNames || [];
    const mvBtn = $('#distMoveSend');
    if (mvBtn) mvBtn.onclick = distSendMove;
    paintDistTeams();
    /* توزيع أفراد نفس اليوم — بيحدد أسماء الفرق */
    if (!state.distPeopleLoaded || state.distPeopleLoadedFor !== state.distDate) {
      state.distPeopleLoaded = true;
      state.distPeopleLoadedFor = state.distDate;
      loadDistPeople(state.distDate).then(() => {
        computeDistAffected();
        paintDistTeams();
        const host = $('#nwBody') || document.body;
        const b = $('#distPeopleBannerHost');
        if (b) b.innerHTML = distPeopleBanner() + distAffectedBanner();
        bindDistPeopleHandlers();
        refreshDistSaveState();
      });
    }
    bindDistPeopleHandlers();
    refreshDistSaveState();
    bindDateFields(document);
    const nd = $('#nwDate');
    if (nd) {
      const dv0 = dateVal(nd);
      if (dv0) state.distDate = dv0;
      nd.onchange = async () => {
        state.distDate = dateVal(nd) || todayISO();
        state.distAffected = [];
        await loadDistPeople(state.distDate);
        computeDistAffected();
        renderNew();
      };
    }
    if (!state.techNames.length) {
      api('/api/techs').then((d) => {
        state.techNames = (d.techs || []).map((t) => String(t.name || '')).filter(Boolean);
        paintDistTeams();
      }).catch(() => { });
    }
    /* v152: أسامي السواقين والكوردينيتورز للقوايم المفلترة بالدور */
    if (!state.driverNames) {
      api('/api/drivers').then((d) => {
        state.driverNames = (d.drivers || []).map((u) => String(u.name || '')).filter(Boolean);
        paintDistTeams();
        refreshDeliveryDriver();
      }).catch(() => { state.driverNames = state.driverNames || []; });
    }
    if (!state.coordNames) {
      api('/api/coordinators').then((d) => {
        state.coordNames = (d.coordinators || []).map((u) => String(u.name || '')).filter(Boolean);
        paintDistTeams();
      }).catch(() => { state.coordNames = state.coordNames || []; });
    }
    paintStatusList();
    loadOptions().then(() => { paintDistTeams(); refreshCarSelect(); refreshDeliveryDriver(); paintStatusList(); });
  }
  function bindDistPeopleHandlers() {
    const box = $('#distTeams');
    if (box) {
      box.querySelectorAll('[data-dayteam]').forEach((s) => {
        s.onchange = () => {
          const ti = Number(s.getAttribute('data-dayteam'));
          const t = state.distTeams[ti];
          if (!t) return;
          t.dayTeam = Number(s.value) || 0;
          const auto = distTeamNames(t.dayTeam);
          t.manual = t.manual || [];
          const merged = auto.slice();
          t.manual.forEach((m) => { if (merged.indexOf(m) < 0) merged.push(m); });
          t.members = merged;
          paintDistTeams();
        };
      });
    }
    const go = $('#distGoPeople');
    if (go) go.onclick = async () => {
      state.mode = 'people';
      state.ppl = { date: state.distDate || todayISO(), teams: 3, rows: [] };
      await loadPeopleForDate(state.ppl.date);
      renderPeopleStep();
    };
  }
  function refreshDistSaveState() {
    const btn = $('#nwSave');
    if (!btn) return;
    const blocked = !state.distPeople || distConflicts().length > 0;
    btn.disabled = !!blocked;
    btn.classList.toggle('btn-disabled', !!blocked);
    btn.textContent = !state.distPeople ? 'اعمل توزيع الأفراد الأول' : (distConflicts().length ? 'حلّ تعارض توزيع اليوم الأول' : 'حفظ خطة اليوم');
  }
  function distVal(v) { const x = String(v == null ? '' : v).trim(); return x || '-'; }
  function distPayload() {
    const teams = (state.distTeams || []).map((t) => ({
      team_no: distVal(t.team_no), operator: distVal(t.operator), company: distVal(t.company),
      project: distVal(t.project), site: distVal(t.site), work: distVal(t.work),
      gov: distVal(t.gov), city: distVal(t.city), safety: distVal(t.safety),
      members: (t.members || []).map((m) => String(m).trim()).filter(Boolean),
      driver: distVal(t.driver), plate: distVal(t.plate), tools: distVal(t.tools),
      install_time: distVal(t.install_time), coord: distVal(t.coord),
      dayTeam: Number(t.dayTeam) || 0,
      move: (t.move && typeof t.move === 'object') ? t.move : null,
    }));
    return {
      v: 1, date: state.distDate || dateVal('#nwDate') || todayISO(),
      teams: teams,
      delivery: { car: distVal(state.distDelivery && state.distDelivery.car), driver: distVal(state.distDelivery && state.distDelivery.driver) },
      statuses: (state.distStatuses || []).map((x) => ({ name: String(x.name || '').trim(), status: String(x.status || '').trim() })).filter((x) => x.name && x.status),
      status: 'draft',
    };
  }
  function renderDistribution(p, r, surveySites) {
    const teams = Array.isArray(p.teams) ? p.teams : [];
    const sites = surveySites || {};
    let rows = teams.map((t, i) => {
      const site = String(t.site || '').trim();
      const done = site && site !== '-' && sites[site];
      return '<tr>' +
        '<td>' + toAr(i + 1) + '</td>' +
        '<td>' + esc(t.team_no || '-') + '</td>' +
        '<td>' + esc(t.operator || '-') + '</td>' +
        '<td>' + esc(t.company || '-') + '</td>' +
        '<td>' + esc(t.project || '-') + '</td>' +
        '<td><b>' + esc(site || '-') + '</b></td>' +
        '<td>' + (done ? '<span class="dist-ok">✓ اتعمله سيرفي</span>' : '<span class="dist-wait">⏳ لسه</span>') + '</td>' +
        '<td>' + esc(t.install_time || '-') + '</td>' +
        '<td>' + esc(t.work || '-') + '</td>' +
        '<td>' + esc(t.gov || '-') + '</td>' +
        '<td>' + esc(t.city || '-') + '</td>' +
        '<td>' + esc(t.safety || '-') + '</td>' +
        '<td>' + ((t.members || []).length ? (t.members || []).map((m) => '<span class="dist-chip">' + esc(m) + '</span>').join('') : '-') + '</td>' +
        '<td>' + esc(t.driver || '-') + '</td>' +
        '<td>' + esc(t.plate || '-') + '</td>' +
        '<td>' + esc(t.tools || '-') + '</td>' +
        '<td>' + (t.move && t.move.time ? ('<b>' + esc(t.move.time) + '</b>' + (t.move.sentAt ? ' ✓' : '')) : '-') + '</td>' +
        '</tr>';
    }).join('');
    const del = p.delivery || {};
    /* بلوك لكل تيم: القايد بتاعه بس هو اللي بيشوفه ويبعت منه */
    const leaderBoxes = teams.map((t, i) => {
      if (!distIsLeaderOf(t)) return '';
      const mv = (t.move && typeof t.move === 'object') ? t.move : {};
      return '<div class="sheet"><h3>تحرك الفريق ' + toAr(i + 1) + (t.site && t.site !== '-' ? ' — موقع ' + esc(t.site) : '') + '</h3>' +
        '<div class="field"><label>ميعاد التحرك</label>' +
          '<input type="time" data-rcmvtime="' + i + '" value="' + esc(mv.time || '') + '" style="' + DIST_INP + '"></div>' +
        '<div class="field"><label>ملاحظات (اختياري)</label>' +
          '<textarea data-rcmvnotes="' + i + '" rows="2" placeholder="أي تعليمات للتيم" style="' + DIST_INP + 'height:auto;padding:8px 10px;line-height:1.6">' + esc(mv.notes || '') + '</textarea></div>' +
        '<button class="btn btn-primary btn-wide" data-rcmvsend="' + i + '" type="button">إرسال التحرك للتيم ده</button>' +
        '<div class="hint">هيوصل إشعار لأفراد التيم ده وسواقه بس، ويتسجل جوّه الخطة.</div></div>';
    }).join('');
    const movesList = teams.filter((t) => t.move && t.move.time).map((t, i) => '<div class="kv"><span class="k">' + esc(t.team_no || '-') + (t.site && t.site !== '-' ? ' · ' + esc(t.site) : '') + '</span><span class="v"><b>' + esc(t.move.time) + '</b>' + (t.move.sentAt ? ' ✓' : ' (لسه)') + '</span></div>').join('');
    const movesBox = movesList ? ('<div class="sheet"><h3>تحرك الفرق</h3>' + movesList + '</div>') : '';
    return leaderBoxes + movesBox + '<div class="sheet" style="display:block"><h3>خطة التوزيع — ' + esc(fmtDate(p.date || r.date)) + '</h3>' +
      '<div class="hint" style="margin-bottom:10px">' + toAr(teams.length) + ' فريق · سيارة الدليفري: ' + esc(del.car || '-') + ' · السائق: ' + esc(del.driver || '-') + '</div>' +
      '<div class="dist-scroll"><table class="dist-table"><thead><tr>' +
        ['#', 'فريق', 'المشغل', 'الشركة', 'المشروع', 'الموقع', 'السيرفي', 'وقت التركيب', 'تفاصيل الشغل', 'المحافظة', 'المدينة', 'بلانة السيفتي', 'أفراد التيم', 'السواق', 'اللوحة', 'العدة', 'التحرك']
          .map((h) => '<th>' + esc(h) + '</th>').join('') +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="17">مفيش فرق</td></tr>') + '</tbody></table></div></div>';
  }

  /* ---------- تحديث أوتوماتيك — من غير أي إعادة تحميل ظاهرة ---------- */
  const PENDING_KEY = 'srv2.pendingVersion';
  function formOpenNow() {
    const nw = $('#scr-new');
    const ad = $('#scr-admin');
    return !!((nw && nw.classList.contains('active')) || (ad && ad.classList.contains('active')));
  }
  function getPendingVersion() { try { return localStorage.getItem(PENDING_KEY) || ''; } catch (e) { return ''; } }
  function setPendingVersion(v) { try { if (v) localStorage.setItem(PENDING_KEY, v); else localStorage.removeItem(PENDING_KEY); } catch (e) { /* تجاهل */ } }
  function paintUpdateNote(remote) {
    state.updatePending = remote || '';
    const el = $('#stUpdNote');
    if (!el) return;
    if (!remote) { el.textContent = ''; el.classList.add('hidden'); return; }
    el.textContent = 'فيه نسخة v' + remote + ' جاهزة — هتشتغل لما تقفل التطبيق وتفتحه تاني.';
    el.classList.remove('hidden');
  }
  function swBackgroundUpdate() {
    try {
      if (!('serviceWorker' in navigator)) return;
      navigator.serviceWorker.getRegistration()
        .then((reg) => { if (reg) reg.update().catch(() => {}); })
        .catch(() => {});
    } catch (e) { /* تجاهل */ }
  }
  /* ده بيتنادى بس لما المستخدم يدوس «تحديث التطبيق» بنفسه */
  async function hardReload() {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (e) { /* تجاهل */ }
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) { try { await reg.update(); } catch (e) { /* تجاهل */ } }
      }
    } catch (e) { /* تجاهل */ }
    try { setPendingVersion(''); } catch (e) { /* تجاهل */ }
    try { location.reload(); } catch (e) { /* تجاهل */ }
  }
  async function checkUpdate(force) {
    try {
      const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return 'no-file';
      const d = await res.json();
      const remote = String((d && d.version) || '');
      window.__lastVersionCheck = { remote, running: APP_VERSION, at: Date.now() };
      if (!remote || remote === APP_VERSION) { setPendingVersion(''); paintUpdateNote(''); return 'same'; }
      /* نسخة أحدث: بنسجّلها وبنسيب الـSW يحدّث نفسه في الخلفية.
         مفيش reload ولا مسح كاش — الشاشة ما تتقطعش، والنسخة الجديدة بتشتغل لوحدها في أول فتحة بعد كده. */
      setPendingVersion(remote);
      paintUpdateNote(remote);
      swBackgroundUpdate();
      /* تحديث تلقائي مرة واحدة لكل نسخة — من غير ما نستنى المستخدم يدوس */
      try {
        const done = 'srv2.autoUpd.' + remote;
        const idleMs = Date.now() - Number(window.__srvLastTouch || 0);
        if (!sessionStorage.getItem(done) && !formOpenNow() && document.visibilityState === 'visible' && idleMs > 30000) {
          sessionStorage.setItem(done, '1');
          setTimeout(() => { hardReload(); }, 2000);
        }
      } catch (e) { /* تجاهل */ }
      return 'pending';
    } catch (e) { return 'error'; }
  }
  function maybeRunPendingUpdate() {
    if (!state.updatePending) return;
    setTimeout(() => { checkUpdate(); }, 900);
  }
  try { window.__checkUpdate = checkUpdate; } catch (e) { /* تجاهل */ }
  try { window.__pkMaybeAsk = pkMaybeAsk; } catch (e) { /* تجاهل */ }
  try { window.__paintPermGate = paintPermGate; } catch (e) { /* تجاهل */ }
  try { window.__ensureGeo = ensureGeoForAction; } catch (e) { /* تجاهل */ }
  try { window.__pendingVersion = getPendingVersion; } catch (e) { /* تجاهل */ }
  try {
    window.__makeDistImage = async (id) => {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const cv = await RootExport.distPlanCanvas(payloadOf(d.record));
      return cv.toDataURL('image/png');
    };
    window.__makeDistSummaryImage = async (id) => {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const cv = await RootExport.distSummaryCanvas(payloadOf(d.record));
      return cv.toDataURL('image/png');
    };
  } catch (e) { /* تجاهل */ }
  try {
    window.__makeRecordImage = async (id) => {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const cv = await recordCanvas(d.record);
      return cv.toDataURL('image/png');
    };
    window.__makeMonthImage = async (month) => {
      RootExport.setRecords(await tsMineRecords());
      const cv = await RootExport.tsFormCanvas(month, {});
      return cv.toDataURL('image/png');
    };
    window.__makeCustodyImage = async (id) => {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const pp = payloadOf(d.record) || {};
      RootExport.setProfileName(String(pp.tech_name || d.record.by_name || ''), String(pp.tech_empno || d.record.by_empno || ''));
      try {
        const cv = await RootExport.cuFormCanvas(pp);
        return cv.toDataURL('image/png');
      } finally { RootExport.setProfileName('', ''); }
    };
  } catch (e) { /* تجاهل */ }

  /* سيرفس وركر خاص بالنسخة دي — كاش بنسخة، والشبكة الأول للصفحات. الرابط ثابت من غير ?v= */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => {
      setTimeout(() => {
        navigator.serviceWorker.getRegistration()
          .then((reg) => {
            if (reg) { try { return reg.update(); } catch (e) { return null; } }
            return navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' });
          })
          .catch(() => {});
      }, 5000);
    });
  }

  /* ---------- شاشة البداية: تفضل ثابتة لحد ما أول شاشة تجهز، وبعدها تبديل ناعم ---------- */
  let splashDone = false;
  function fadeSplash() {
    const bs = $('#bootSplash');
    if (!bs || splashDone) return;
    splashDone = true;
    let killed = false;
    const kill = () => {
      if (killed) return;
      killed = true;
      bs.classList.add('gone');
      bs.classList.add('hidden');
    };
    bs.classList.add('out');
    bs.addEventListener('transitionend', kill, { once: true });
    setTimeout(kill, 500);
  }
  function hideSplash() {
    const bs = $('#bootSplash');
    if (!bs || splashDone) return;
    /* نستنى رسمتين (أول paint للشاشة اللي ورا الغطا) + الخطوط، وبعدها fade */
    let frames = 0;
    const afterPaint = () => {
      frames += 1;
      if (frames < 2) { requestAnimationFrame(afterPaint); return; }
      let fontsReady = false;
      const go = () => { if (fontsReady) return; fontsReady = true; fadeSplash(); };
      try {
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(go).catch(go);
        else go();
      } catch (e) { go(); }
      setTimeout(go, 800);
    };
    requestAnimationFrame(afterPaint);
  }
  try { window.__hideSplash = hideSplash; } catch (e) { /* تجاهل */ }
  try {
    window.__IBT = {
      api: api, toast: toast, esc: esc, state: state,
      cuItems: () => CU_ITEMS,
      goHome: () => { state.mode = 'hub'; state.q = ''; renderHome(); },
      rerender: () => { state.mode = 'cureq'; renderHome(); },
      openCustodyRecord: () => { state.mode = 'list'; state.kind = 'custody'; renderHome(); loadRecords(); },
    };
  } catch (e) { /* تجاهل */ }

  /* رجوع من نافذة موافقة جوجل */
  try {
    const qs = new URLSearchParams(location.search || '');
    const g = qs.get('google');
    if (g) {
      const nice = g === 'ok' ? 'تم ربط درايف — النسخ التلقائي شغال' : (g === 'denied' ? 'ماتوافقش على جوجل — درايف لسه مش مربوط' : 'ربط درايف مكتملش');
      setTimeout(() => { toast(nice); }, 1500);
      try { driveRefresh(); } catch (e) { /* تجاهل */ }
      try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* تجاهل */ }
    }
  } catch (e) { /* تجاهل */ }

  tsRemindStart();
  try { paintUpdateNote(getPendingVersion() === APP_VERSION ? '' : getPendingVersion()); } catch (e) { /* تجاهل */ }
  setTimeout(() => {
    /* حزام أمان: لو حاجة علّقت، الغطا ما يفضلش للأبد — وما نسيبش الشاشة بيضا فاضية */
    try { if (!document.querySelector('.screen.active')) show('scr-login'); } catch (e) { /* تجاهل */ }
    hideSplash();
  }, 6000);
  boot().finally(() => {
    hideSplash();
    checkUpdate();
  });
  /* مفيش أي reload أوتوماتيك بعد كده — بنسجّل النسخة الجديدة بس */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkUpdate();
      try { paintPermGate().catch(() => {}); } catch (e) { /* تجاهل */ }
      try { if (state.user && state.token) pushRefresh(); } catch (e) { /* تجاهل */ }
    }
  });
  window.addEventListener('focus', () => { if (!formOpenNow()) checkUpdate(); });
})();
