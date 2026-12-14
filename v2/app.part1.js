/* ابتكار — واجهة السيرفر */
(function () {
  'use strict';

  const DEFAULT_API = 'https://servefy-v2.elostaz86.workers.dev';
  const qs = new URLSearchParams(location.search);
  const API = qs.get('api') || localStorage.getItem('srv2.api') || DEFAULT_API;
  if (qs.get('api')) localStorage.setItem('srv2.api', qs.get('api'));

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));

  const state = {
    token: localStorage.getItem('srv2.token') || '',
    user: null,
    kind: 'survey',
    counts: {},
    records: [],
    q: '',
    adminTab: 'users',
    permsUser: '',
    permsData: null,
  };

  const ROLE_LABEL = { admin: 'مسؤول النظام', manager: 'مدير', coordinator: 'كوردينيتور', tech: 'فني' };
  const KIND_LABEL = {
    survey: 'السيرفيهات',
    timesheet: 'التايم شيت',
    custody: 'تصفية العهدة',
    distribution: 'خطة التوزيع',
    handover: 'التسليمات',
  };
  const KIND_ICON = { survey: 'س', timesheet: 'ت', custody: 'ع', distribution: 'خ', handover: 'تس' };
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
    'إكراميات', 'مصاريف نثرية', 'نت + موبايل', 'نقل واتوبيس', 'صيانة', 'نظافة ومحلفات',
    'بوفيه وصباغة', 'غاز + كهرباء + مياه', 'ض.ق.م', 'ض.الجدول', 'حامات', 'عدد وأدوات',
    'إيجارات', 'مزايا عينية', 'أدوات مكتبية', 'تأمينات', 'جراج'
  ];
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
    const v = Math.round(Number(n || 0) * 100) / 100;
    return v.toLocaleString('ar-EG', { maximumFractionDigits: 2 });
  }
  function setRoute(hash) {
    try { history.replaceState(null, '', '#/' + hash); } catch (e) { /* تجاهل */ }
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
      state.byKind = d.byKind || {};
    } catch (e) { /* مش مشكلة */ }
  }

  async function afterLogin() {
    state.mode = 'hub';
    setRoute('home');
    state.q = '';
    state.kind = 'survey';
    await refreshMeta();
    goHome();
  }

  function openSettings() {
    if (!state.user) return;
    setRoute('settings');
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
  /* سجل يوم واحد: بنفضّل السجل الصريح على «إجازة أسبوعية» الافتراضية، وبعدها الأحدث */
  function recDayKind(r) { try { return String((payloadOf(r) || {}).kind || 'work'); } catch (e) { return 'work'; } }
  function dedupeDays(list) {
    const byDate = {};
    (list || []).forEach((r) => {
      if (!r) return;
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
    if (state.user && state.user.role !== 'admin') {
      /* خطة التوزيع مقفولة على مسؤول النظام بس لحد ما تخلص التجربة */
      return Object.keys(KIND_LABEL).filter((k) => k !== 'distribution' && (
        state.user.role !== 'coordinator' ? true : ((state.grants || []).includes(k) || (state.byKind || {})[k] > 0)
      ));
    }
    if (state.user && state.user.role === 'coordinator') {
      const g = state.grants || [];
      const own = state.byKind || {};
      return Object.keys(KIND_LABEL).filter((k) => g.includes(k) || (own[k] || 0) > 0);
    }
    return Object.keys(KIND_LABEL);
  }

  function paintTabs() {
    const tabs = $('#hmTabs');
    if (!tabs) return;
    const back = '<button class="tab" id="hmBackHub">‹ رجوع</button>';
    tabs.innerHTML = back + visibleKinds().map((k) => {
      const n = state.counts[k] || 0;
      return '<button class="tab' + (state.kind === k ? ' on' : '') + '" data-kind="' + k + '">' +
        esc(KIND_LABEL[k]) + (n ? ' <span style="opacity:.75">(' + n + ')</span>' : '') + '</button>';
    }).join('');
    const bk = $('#hmBackHub');
    if (bk) bk.onclick = () => { state.mode = 'hub'; state.q = ''; setRoute('home'); renderHome(); };
    $$('#hmTabs .tab[data-kind]').forEach((b) => b.addEventListener('click', () => {
      state.kind = b.getAttribute('data-kind');
      /* الشاشة بتتبني من الأول عشان بلوكات القسم (إجمالي العهدة/تصدير الشهر) ما تفضلش من التاب اللي قبله */
      renderList($('#hmBody'));
      loadRecords();
    }));
  }

  function isTech() { return state.user && state.user.role === 'tech'; }

  async function goHome() {
    if (!state.user) return;
    $('#hmName').textContent = state.user.name || state.user.username;
    $('#hmRole').textContent = (ROLE_LABEL[state.user.role] || '') + (state.user.empno ? ' · ' + toAr(String(state.user.empno)) : '');
    if (!state.mode) state.mode = 'hub';
    setRoute(state.mode === 'month' ? 'month/' + (state.tsMonthView || '') : (state.mode === 'list' ? 'list/' + state.kind : 'home'));
    show('scr-home');
    renderHome();
    try { paintAvatar(); } catch (e) { /* تجاهل */ }
    if (state.mode === 'list') await loadRecords();
    maybeRunPendingUpdate();
  }

  function brandBlock() {
    return '<div class="home-brand"><img src="../icon-192.png" alt="ابتكار"><div><b>ابتكار</b><span>by Mohamed Farag</span></div></div>';
  }

  function renderHome() {
    const body = $('#hmBody');
    if (state.mode === 'hub') return renderHub(body);
    if (state.mode === 'month') return renderMonthView();
    return renderList(body);
  }

  function renderHub(body) {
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
        '<div class="home-actions">' +
          all.map((k) => {
            /* كل الأقسام بتظهر للكل — اللي مالوش صلاحية بيظهر مطفي ومكتوب عليه «ليس لديك صلاحية» */
            const built = k !== 'handover';
            /* خطة التوزيع: كل الناس تشوفها مطفيّة «ليس لديك صلاحية» غير مسؤول النظام */
            const open = built && mine.includes(k);
            if (!open) {
              const why = built ? 'ليس لديك صلاحية' : 'متاح قريبًا';
              const cls = built ? 'soon soon-deny' : 'soon';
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
    loadTsStatus().then((st) => {
      const card = $('#hubTsCard');
      const hint = $('#hubTsHint');
      if (!card || !hint || !st) return;
      if (!st.days.length && st.today) { card.classList.add('hidden'); return; }
      hint.textContent = tsHintText(st);
      card.classList.remove('hidden');
    });
  }

  function renderList(body) {
    body.innerHTML = brandBlock() +
      '<div class="tabs" id="hmTabs"><button class="tab" id="hmBackHub">‹ الأقسام</button></div>' +
      (state.kind === 'timesheet'
        ? '<div class="search" style="display:flex;gap:8px">' +
            '<input id="hmSearch" placeholder="دوّر بالاسم أو رقم الموقع…" style="flex:1" value="' + esc(state.q) + '">' +
            '<button class="btn btn-sm btn-soft" id="hmExport" style="flex:none">تحميل</button>' +
          '</div>'
        : '<div class="search" style="display:flex;gap:6px;align-items:stretch">' +
            '<select id="hmSearchBy" aria-label="البحث بإيه" style="flex:none;width:auto;' + inpStyle + '">' +
              [['site', 'رقم الموقع'], ['tech', 'الفني'], ['coord', 'الكوردينيتور'], ['date', 'التاريخ']]
                .map((o) => '<option value="' + o[0] + '"' + ((state.searchBy || 'site') === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') +
            '</select>' +
            '<input id="hmSearch" list="hmSearchList" autocomplete="off" placeholder="' + esc(searchPlaceholder()) + '" style="flex:1" value="' + esc(state.q) + '">' +
            '<datalist id="hmSearchList"></datalist>' +
            '<button class="btn btn-sm btn-soft" id="hmExport" style="flex:none">تحميل</button>' +
          '</div>') +
      '<div class="alert-card hidden" id="tsListCard"><b id="tsListHint"></b></div>' +
      (state.kind === 'custody'
        ? '<div id="cuBar" style="margin-bottom:10px">' +
            '<div class="row" style="gap:8px;margin-bottom:8px">' +
              '<button class="btn btn-sm btn-soft" data-quick="month" style="flex:1">الشهر الحالي</button>' +
              '<button class="btn btn-sm btn-soft" data-quick="year" style="flex:1">السنة الحالية</button>' +
              '<button class="btn btn-sm btn-ghost" data-quick="all" style="flex:1">الكل</button>' +
            '</div>' +
            '<div class="row" style="gap:8px;align-items:center;margin-bottom:8px">' +
              '<input id="cuFrom" type="date" value="' + esc(state.cuFrom || '') + '" style="flex:1;' + inpStyle + '">' +
              '<input id="cuTo" type="date" value="' + esc(state.cuTo || '') + '" style="flex:1;' + inpStyle + '">' +
              '<button class="btn btn-sm btn-primary" id="cuApply" style="flex:none">تصفية</button>' +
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
    $('#hmBackHub').onclick = () => { state.mode = 'hub'; state.q = ''; setRoute('home'); renderHome(); };
    paintTabs();
    $('#hmExport').addEventListener('click', exportCurrent);
    const cuApply = $('#cuApply');
    if (cuApply) {
      cuApply.onclick = () => {
        state.cuFrom = ($('#cuFrom') || {}).value || '';
        state.cuTo = ($('#cuTo') || {}).value || '';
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
        const f = $('#cuFrom'); const tt = $('#cuTo');
        if (f) f.value = state.cuFrom;
        if (tt) tt.value = state.cuTo;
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
      const d = await api('/api/records?kind=' + encodeURIComponent(state.kind) + q);
      if (Array.isArray(d.grants)) state.grants = d.grants;
      if (d.byKind) state.byKind = d.byKind;
      state.records = d.records || [];
      const allowed = visibleKinds();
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
    if (!rows.length) {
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

  function recordCardHTML(r) {
    const mine = !!r.can_edit;
    return '<div class="rec-card">' +
      '<button class="item" data-open="' + esc(r.id) + '">' +
        '<span class="ico">' + esc(KIND_ICON[r.kind] || '•') + '</span>' +
        '<span class="txt"><b>' + esc(r.title || r.id) +
          (r.pending ? ' <span class="chip-synced" style="color:#92400e;background:#fef3c7">مستني المزامنة</span>' : (r.synced ? ' <span class="chip-synced">اتزامن</span>' : '')) + '</b>' +
        '<span>' + esc(fmtDate(r.date)) + (r.ref ? ' · ' + esc(r.ref) : '') + '</span></span>' +
        '<span class="go">‹</span></button>' +
      '<div class="ops-acts">' +
        (mine ? '<button class="ops-btn" data-act="edit" data-id="' + esc(r.id) + '"><span class="ic">✎</span>تعديل</button>' : '') +
        (mine ? '<button class="ops-btn del" data-act="del" data-id="' + esc(r.id) + '"><span class="ic">🗑</span>مسح</button>' : '') +
        '<button class="ops-btn wa" data-act="share" data-id="' + esc(r.id) + '"><span class="ic">↗</span>شير</button>' +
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
    if (!groups.length) return '<div class="empty">مفيش شهور مسجلة لسه.<br>سجّل يوم من «سجل جديد» وهتلاقي الشهر هنا.</div>';
    return groups.map((g) => {
      /* اليوم بيتحسب مرة واحدة حتى لو فيه أكتر من سجل بنفس التاريخ */
      const uniq = dedupeDays(g.records);
      const days = uniq.length;
      const workDays = uniq.filter((r) => ((payloadOf(r).kind) || 'work') === 'work').length;
      return '<div class="rec-card">' +
        '<button class="item" data-month="' + esc(g.month) + '">' +
          '<span class="ico">ت</span>' +
          '<span class="txt"><b>تايم شيت ' + esc(tsMonthName(g.month)) + '</b>' +
          '<span>' + toAr(days) + ' يوم مسجل · ' + toAr(workDays) + ' يوم عمل</span></span>' +
          '<span class="go">‹</span></button></div>';
    }).join('');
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

  async function deleteRecordUI(id) {
    const rec = (state.records || []).find((x) => x.id === id);
    const name = rec ? (rec.title || id) : id;
    if (!confirm('هيتشال «' + name + '» نهائي. متأكد؟')) return;
    try {
      await api('/api/records/' + encodeURIComponent(id), { method: 'DELETE' });
      toast('اتمسح');
      state.editId = null;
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
    function tsAll() {
      const out = {};
      (RECORDS || []).forEach((r) => {
        if (!r || r.kind !== 'timesheet') return;
        const m = String(r.date || '').slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(m)) return;
        const d = parseInt(String(r.date).slice(8, 10), 10);
        if (!d) return;
        out[m] = out[m] || {};
        const day = String(d);
        const prev = out[m][day];
        const p = payloadOf(r);
        /* لو فيه سجل صريح لليوم، مايتغطاش بـ«إجازة أسبوعية» افتراضية */
        if (!prev || String(prev.kind || 'work') === 'off_week' || String(p.kind || 'work') !== 'off_week') out[m][day] = p;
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

function tsBonusAmount(r){
  if(!r) return 0;
  if(r.bonusAmt) return Number(r.bonusAmt) || 0;
  return tsBonusCount(r) * tsRates().bonus;
}

function tsTravelAmount(r){
  if(!r) return 0;
  if(r.travelAmt) return Number(r.travelAmt) || 0;
  return tsTravelCount(r) * tsRates().travel;
}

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
      txt(String(it[0]), cx[0] + cw[0] / 2, y + rowH / 2, 7.5, "center", cw[0] - 2);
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

function tsBonusAmount(r){
  if(!r) return 0;
  if(r.bonusAmt) return Number(r.bonusAmt) || 0;
  return tsBonusCount(r) * tsRates().bonus;
}

function tsTravelAmount(r){
  if(!r) return 0;
  if(r.travelAmt) return Number(r.travelAmt) || 0;
  return tsTravelCount(r) * tsRates().travel;
}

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
  [19,"إيجارات"],[14,"مزايا عينية"],[15,"أدوات مكتبية"],[16,"تأمينات"],[17,"جراج"]
];

    return { tsFormCanvas, cuFormCanvas, setRecords, setProfileName };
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
      if (p.bonus === 'yes') push('حافز إنتاج', toAr(p.bonusNum || '') + ' = ' + money(Number(p.bonusNum || 0) * RATES.bonus) + ' جنيه');
      if (p.travel === 'yes') push('بدل سفر', toAr(p.travelNum || '') + ' = ' + money(Number(p.travelNum || 0) * RATES.travel) + ' جنيه');
      if (p.extra === 'yes') push('يوم إضافي', toAr(p.extraNum || '') + (p.extraWhy ? ' · ' + p.extraWhy : ''));
      notes = p.notes || '';
    } else if (r.kind === 'custody') {
      push('IBT-Code', p.ibt);
      push('Site ID', p.site);
      push('الكوردينيتور', p.coord);
      (Array.isArray(p.items) ? p.items : []).forEach((it) => {
        if (it && (Number(it.amount) || it.note)) push(it.name, money(it.amount) + (it.note ? ' — ' + it.note : ''));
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
    let totalH = 0, totalBonus = 0, totalTravel = 0, workDays = 0;
    days.forEach((r) => {
      const p = payloadOf(r);
      if ((p.kind || 'work') === 'work') { workDays++; totalH += tsDayHours(p); }
      if (p.bonus === 'yes') totalBonus += Number(p.bonusNum || 0);
      if (p.travel === 'yes') totalTravel += Number(p.travelNum || 0);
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
      money(totalBonus * RATES.bonus) + ' جنيه  ·  إجمالي بدل السفر: ' + money(totalTravel * RATES.travel) + ' جنيه', W - pad, y + 10);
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
        if (it && (Number(it.amount) || it.note)) lines.push('• ' + it.name + ': ' + money(it.amount) + (it.note ? ' — ' + it.note : ''));
      });
      lines.push('الإجمالي: ' + money(p.total));
    }
    if (p.notes) lines.push('ملاحظات: ' + p.notes);
    lines.push('by Mohamed Farag — 01027754700');
    return lines.filter((x) => String(x).trim() !== '').join('\n');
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
          const d2 = await api('/api/records?kind=timesheet');
          RootExport.setRecords(d2.records || []);
          const ow = ownerOf(r);
          RootExport.setProfileName(ow.name, ow.empno);
          try { cv = await RootExport.tsFormCanvas(String(r.date).slice(0, 7), {}); }
          finally { RootExport.setProfileName('', ''); }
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
  function monthTotals(month, records) {
    const out = { bonusCount: 0, travelDays: 0, extraDays: 0, leaveDays: 0, days: 0 };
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
    });
    return out;
  }
  function paintExpected(month, records) {
    const box = $('#moExpected');
    if (!box) return;
    const base = Number(state.user && state.user.salary || 0);
    const rates = (window.__tsRates ? window.__tsRates() : { bonus: 70, travel: 150 });
    const prev = prevMonthOf(month);
    const prevPrev = prevMonthOf(prev);
    const cur = monthTotals(month, records);
    const a = monthTotals(prev, records);
    const b = monthTotals(prevPrev, records);
    const deduct = base ? Math.round(cur.leaveDays * base / 30) : 0;
    const day5 = Math.max(0, base - deduct);
    /* اليوم الإضافي بيتدفع مع الحوافز يوم ٢٠ بقيمة الأساسي ÷ ٣٠ */
    const extraDayPay = base ? Math.round(base / 30) : 0;
    const day20 = Math.round(a.bonusCount * rates.bonus + b.travelDays * rates.travel + a.extraDays * extraDayPay);
    const rows = [];
    rows.push('<div class="kv"><span class="k">المتوقع يوم ٥ (الأساسي)</span><span class="v">' +
      (base ? money(day5) + ' جنيه' : 'حدد راتبك الأساسي من الإعدادات') + '</span></div>');
    rows.push('<div class="kv"><span class="k">المتوقع يوم ٢٠ (حافز إنتاج وبدلات)</span><span class="v">' + money(day20) + ' جنيه</span></div>');
    const bits = [];
    if (base && cur.leaveDays) bits.push('خصم ' + toAr(cur.leaveDays) + ' يوم إجازة من الراتب (' + money(deduct) + ' جنيه)');
    bits.push('حافز إنتاج ' + tsMonthName(prev) + ': ' + toAr(a.bonusCount) + ' × ' + money(rates.bonus) + ' = ' + money(a.bonusCount * rates.bonus) + ' جنيه');
    bits.push('بدلات ' + tsMonthName(prevPrev) + ': ' + toAr(b.travelDays) + ' يوم × ' + money(rates.travel) + ' = ' + money(b.travelDays * rates.travel) + ' جنيه');
    if (a.extraDays) bits.push('أيام إضافي ' + tsMonthName(prev) + ': ' + toAr(a.extraDays) + (extraDayPay ? (' × ' + money(extraDayPay) + ' = ' + money(a.extraDays * extraDayPay) + ' جنيه') : ' يوم'));
    box.innerHTML = '<h3>المتوقع <span class="hint" style="font-weight:400">(تقديري — مش جزء من الفورمة المطبوعة)</span></h3>' +
      rows.join('') + '<div class="hint" style="margin-top:8px">' + bits.join(' · ') + '</div>';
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
      '<div class="sheet" id="moExpected" style="text-align:right"><h3>المتوقع</h3><div class="hint">بيتحسب…</div></div>' +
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
      const d = await api('/api/records?kind=timesheet');
      const all = d.records || [];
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
      const d = await api('/api/records?kind=timesheet');
      RootExport.setRecords(d.records || []);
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
    if (state.user && state.user.role === 'admin') return ['survey', 'timesheet', 'custody', 'distribution'];
    if (isBossRole()) return ['survey', 'timesheet', 'custody'];
    if (r === 'tech') return ['survey', 'timesheet', 'custody'];
    return ['survey', 'custody'];
  }
  const SOON_KINDS = { handover: true };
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
      const d = await api('/api/records?kind=timesheet');
      const set = new Set((d.records || []).map((r) => r.date).filter(Boolean));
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
            if (d) { d.value = oldest; d.dispatchEvent(new Event('change')); }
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

  function dateField(value, hint) {
    return '<div class="field"><label>التاريخ</label>' +
      '<div class="row" style="gap:8px;align-items:center">' +
        '<input id="nwDate" type="date" value="' + esc(value) + '" style="flex:1;' + inpStyle + '">' +
        '<button class="btn btn-sm btn-soft" id="nwToday" type="button">اليوم</button>' +
      '</div><div class="hint" id="nwDateHint">' + esc(hint || '') + '</div></div>';
  }
  function bindToday() {
    const b = $('#nwToday');
    if (b) b.onclick = () => { const d = $('#nwDate'); if (d) d.value = todayISO(); };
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
      '<p class="hint" style="margin:0 4px 10px;font-size:14px">اكتب رقمك الوظيفي عشان يظهر في تايم شيت وفورمة تصفية العهدة.</p>' +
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
    state.distDate = todayISO();
    setRoute('new/' + state.newKind);
    show('scr-new');
    renderNew();
  }

  const SAVE_LABEL = { survey: 'حفظ', timesheet: 'حفظ اليوم', custody: 'حفظ التصفية', distribution: 'حفظ خطة اليوم', handover: 'حفظ' };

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
        '<div class="hint" style="margin-top:6px">الرقم بيظهر في تايم شيت وفورمة تصفية العهدة.</div></div>' + html;
    }
    html += '<div class="sec" style="padding:0 14px 24px">' +
      '<button class="btn btn-primary btn-wide" id="nwSave">' + esc(SAVE_LABEL[k] || 'حفظ') + '</button>' +
      (k === 'survey' ? '<button class="btn btn-soft btn-wide" id="nwSaveNum" style="margin-top:8px">ترقيم وحفظ</button>' : '') +
      (k === 'survey' ? '<button class="btn btn-ghost btn-wide" id="nwExport" style="margin-top:8px">تصدير ملف السيرفي</button>' : '') +
      '<div class="msg" id="nwMsg"></div></div>';
    setHTML($('#nwBody'), html);
    if (k === 'survey') bindSurveyForm();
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
    set('#nwDate', p.date || r.date);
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
      }));
      const dv = p.delivery || {};
      state.distDelivery = { car: dv.car === '-' ? '' : (dv.car || ''), driver: dv.driver === '-' ? '' : (dv.driver || '') };
      paintDistTeams();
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
  function openSectionPicker(kind) {
    const allowed = allowedKinds();
    const canNew = kind !== 'handover' && allowed.includes(kind);
    const old = $('#secPicker');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'secPicker';
    el.className = 'picker';
    el.innerHTML = '<div class="picker-box">' +
      '<h3>' + esc(KIND_LABEL[kind] || '') + '</h3>' +
      (canNew
        ? '<button class="btn btn-primary btn-wide" data-pick="new">سجل جديد</button>'
        : '<button class="btn btn-disabled btn-wide" disabled>سجل جديد<span class="' + (kind === 'handover' ? 'soon' : 'soon soon-deny') + '">' + (kind === 'handover' ? 'متاح قريبًا' : 'ليس لديك صلاحية') + '</span></button>') +
      '<button class="btn btn-soft btn-wide" data-pick="saved">السجلات المحفوظة</button>' +
      '<button class="btn btn-ghost btn-wide" data-cancel="1">إلغاء</button>' +
      '</div>';
    document.body.appendChild(el);
    el.addEventListener('click', (ev) => {
      if (ev.target === el || (ev.target.closest && ev.target.closest('[data-cancel]'))) { el.remove(); return; }
      const b = ev.target.closest ? ev.target.closest('[data-pick]') : null;
      if (!b) return;
      const what = b.getAttribute('data-pick');
      el.remove();
      if (what === 'new') openNew(kind);
      else {
        state.kind = kind;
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
      b.onclick = () => {
        const i = +b.getAttribute('data-draw');
        const ph = (state.newPhotos || [])[i];
        if (!ph || !window.ServefyEditor) { toast('محرر الرسم مش محمّل'); return; }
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
      const editor = window.ServefyEditor, photos = state.newPhotos;
      if (!files.length || cam.disabled || gal.disabled) return;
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
          '<div class="field"><label>الموقع</label><input id="nwSite" maxlength="80" placeholder="اسم الموقع أو العميل"></div>' +
          '<div class="field"><label>المدينة</label><input id="nwGov" maxlength="40" placeholder="اسم المدينة"></div></div>' +
        '<div class="sheet"><h3>الإضافات</h3>' +
          numSelect('nwBonus', 'حافز إنتاج', 'بدون حافز', 'حافز إنتاج', 'nwBonusHint') +
          numSelect('nwTravel', 'بدل سفر', 'بدون بدل سفر', 'بدل سفر', 'nwTravelHint') +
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
      $('#nwExtraNumWrap').classList.toggle('hidden', !extra);
      $('#nwExtraWhyWrap').classList.toggle('hidden', !extra);
      const bN = bonus ? (Number($('#nwBonusNum').value || 0) || 0) : 0;
      const tN = travel ? (Number($('#nwTravelNum').value || 0) || 0) : 0;
      $('#nwBonusHint').textContent = bN ? ('= ' + money(bN * RATES.bonus) + ' جنيه') : '';
      $('#nwTravelHint').textContent = tN ? ('= ' + money(tN * RATES.travel) + ' جنيه') : '';
    };
    ['#nwKind', '#nwBonus', '#nwTravel', '#nwExtra', '#nwBonusNum', '#nwTravelNum'].forEach((sel) => {
      const el = $(sel);
      if (el) el.onchange = sync;
    });
    sync();
  }

  /* ---------- تصفية العهدة ---------- */
  function custodyFormHTML() {
    return '<div class="sheet"><h3>البيانات</h3>' + dateField(todayISO(), '') +
        '<div class="field"><label>IBT-Code</label><input id="nwIbt" maxlength="30" placeholder="IBT-Code"></div>' +
        '<div class="field"><label>Site ID</label><input id="nwSite" maxlength="30" placeholder="رقم الموقع"></div>' +
        '<div class="field"><label>الفني (اللي بيتعمله التصفية)</label><select id="nwTech"><option value="">—</option></select><div class="hint" id="nwTechEmp"></div></div>' +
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
        '<textarea id="nwNotes" rows="3" placeholder="أي ملاحظات على التصفية" style="' + taStyle() + '"></textarea></div></div>';
  }

  /* قايمة الفنيين — التصفية بتتعمل باسم الفني المختار مش باسم اللي بيعملها */
  function techOptions() {
    const list = (Array.isArray(state.techList) ? state.techList : []).slice();
    const self = state.user ? { id: state.user.id, name: state.user.name, username: state.user.username, empno: state.user.empno, role: state.user.role } : null;
    if (self && self.role !== 'tech' && !list.some((u) => u.id === self.id)) list.unshift(self);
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
      '<div class="field"><label>رقم الموقع</label><input id="nwSite" placeholder="مثال: 1240"></div>' +
      '<div class="field"><label>الكوردينيتور</label><input id="nwCoord" placeholder="اختياري"></div>' +
      '<div class="field"><label>ملاحظات</label><textarea id="nwNotes" rows="3" style="' + taStyle() + '"></textarea></div></div>';
  }

  async function exportSurveyFile() {
    const msg = $('#nwMsg');
    msg.textContent = '';
    const date = ($('#nwDate') ? $('#nwDate').value : '') || todayISO();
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
    const date = ($('#nwDate') ? $('#nwDate').value : '') || todayISO();
    let payload, title, ref, recDate;

    if (k === 'survey') {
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
      if (!state.user || state.user.role !== 'admin') { msg.textContent = 'خطة التوزيع للمسؤول بس دلوقتي'; return; }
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
      title = 'تصفية عهدة' + (site ? ' — موقع ' + site : (ibt ? ' — ' + ibt : ''));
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

    const editId = state.editId || null;
    if (editId) { try { payload.id = (state.editRec && state.editRec.payload && state.editRec.payload.id) || payload.id; } catch (e) {} }
    btn.disabled = true;
    try {
      const body = { kind: k, id: editId || payload.id, date: recDate, ref, title, payload };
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
      toast(editId ? 'اتحدّث السجل' : (k === 'timesheet' ? 'اليوم اتحفظ' : (k === 'custody' ? 'التصفية اتحفظت' : 'اتحفظ السجل')));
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
          const sd = await api('/api/records?kind=survey');
          (sd.records || []).forEach((x) => {
            const st = String(x.p_site || (payloadOf(x).f || {}).site || x.ref || '').trim();
            if (st) distSites[st] = 1;
          });
        } catch (e) { /* مفيش سيرفيهات */ }
      }
      if (r.kind === 'survey') html = renderSurvey(p, r);
      else if (r.kind === 'timesheet') html = renderTimesheet(p, r);
      else if (r.kind === 'custody') html = renderCustody(p);
      else if (r.kind === 'distribution') html = renderDistribution(p, r, distSites);
      else html = renderHandover(p, r);
      /* زرار مشاركة واضح فوق الملخص — بيبعت الورقة نفسها كصورة */
      html = '<div class="sec" style="padding:12px 14px 2px">' +
        (r.kind === 'distribution' ? '' : '<button class="btn btn-primary btn-wide" id="rcShareBig">' +
        (r.kind === 'custody' ? 'شارك ورقة التصفية' : (r.kind === 'survey' ? 'شارك الملف المضغوط (PDF + صور)' : 'شارك السجل')) +
        '</button>') +
        (r.kind === 'survey' ? '<button class="btn btn-soft btn-wide" id="rcDownload" style="margin-top:8px">تحميل (تقرير PDF + الصور)</button>' : '') +
        (r.kind === 'survey' ? '<button class="btn btn-ghost btn-wide" id="rcCompare" style="margin-top:8px">⇄ قارن بسيرفي تاني لنفس الموقع</button>' : '') +
        '</div>' + html;
      if (p && p.noteAudio) {
        html += '<div class="sheet"><h3>ملاحظة صوتية</h3>' +
          '<audio controls preload="metadata" style="width:100%" src="' + String(p.noteAudio) + '"></audio></div>';
      }
      setHTML($('#rcBody'), html);
      const sb = $('#rcShareBig');
      if (sb) sb.onclick = () => { sb.disabled = true; shareRecord(id).finally(() => { sb.disabled = false; }); };
      const dl = $('#rcDownload');
      if (dl) dl.onclick = () => { dl.disabled = true; downloadRecordZip(id).finally(() => { dl.disabled = false; }); };
      const cmpBtn = $('#rcCompare');
      if (cmpBtn) cmpBtn.onclick = () => openCompare(id, r);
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
        const d = await api('/api/records?kind=survey');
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
