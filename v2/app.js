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

  const ROLE_LABEL = { admin: 'مسؤول النظام', coordinator: 'كوردينيتور', tech: 'فني' };
  const KIND_LABEL = {
    survey: 'السيرفيهات',
    timesheet: 'التايم شيت',
    custody: 'تصفية العهدة',
    handover: 'التسليمات',
  };
  const KIND_ICON = { survey: 'س', timesheet: 'ت', custody: 'ع', handover: 'تس' };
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
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2800);
  }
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

  async function api(path, opts) {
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
    const ver = $('#stVer');
    if (ver) ver.textContent = APP_VERSION;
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
  function visibleKinds() {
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
      loadRecords();
    }));
  }

  function isTech() { return state.user && state.user.role === 'tech'; }

  async function goHome() {
    if (!state.user) return;
    $('#hmName').textContent = state.user.name || state.user.username;
    $('#hmRole').textContent = ROLE_LABEL[state.user.role] || '';
    if (!state.mode) state.mode = 'hub';
    setRoute(state.mode === 'month' ? 'month/' + (state.tsMonthView || '') : (state.mode === 'list' ? 'list/' + state.kind : 'home'));
    show('scr-home');
    renderHome();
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
    const all = ['survey', 'timesheet', 'custody', 'handover'];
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
            const open = k === 'handover' ? false : mine.includes(k);
            if (!open) {
              return '<button class="btn btn-disabled btn-wide" disabled>' + esc(KIND_LABEL[k]) + '<span class="soon">متاح قريبًا</span></button>';
            }
            return '<button class="btn btn-soft btn-wide" data-sec="' + k + '">' + esc(KIND_LABEL[k]) + '</button>';
          }).join('') +
          (role === 'admin' ? '<button class="btn btn-ghost btn-wide" id="hubAdmin">الإدارة</button>' : '') +
          '<button class="btn btn-ghost btn-wide hidden" id="hubInstall">تثبيت التطبيق على الموبايل</button>' +
        '</div>' +
        (role === 'coordinator' && !mine.length
          ? '<p class="hint" style="text-align:center;margin-top:16px">مفيش أقسام مفتوحة لحسابك لسه — كلم مسؤول النظام.</p>'
          : '') +
        '<div class="home-foot">IBTIKAR for Telecommunication Services</div>' +
        '<div class="home-foot" id="homeVer" style="font-size:11px;opacity:.6;margin-top:2px">v' + esc(APP_VERSION) + '</div>' +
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
      '<div class="search" style="display:flex;gap:8px">' +
        '<input id="hmSearch" placeholder="دوّر بالاسم أو رقم الموقع…" style="flex:1" value="' + esc(state.q) + '">' +
        '<button class="btn btn-sm btn-soft" id="hmExport" style="flex:none">تحميل</button>' +
      '</div>' +
      '<div class="alert-card hidden" id="tsListCard"><b id="tsListHint"></b></div>' +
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
    const mb = $('#tsMonthBtn');
    if (mb) {
      mb.onclick = () => {
        const inp = $('#tsMonth');
        state.tsExportMonth = (inp && inp.value) || todayISO().slice(0, 7);
        exportMonth();
      };
    }
    let tt = null;
    $('#hmSearch').addEventListener('input', (e) => {
      clearTimeout(tt);
      const v = e.target.value.trim();
      tt = setTimeout(() => { state.q = v; loadRecords(); }, 300);
    });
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
        const hint = state.user.role === 'admin'
          ? 'تقدر تستورد نسخة البيانات من صفحة الإدارة، أو تضيف سجل جديد من زرار ＋.'
          : (state.user.role === 'tech' ? 'اضغط ＋ فوق واعمل أول سجل باسمك.' : 'لو المفروض تشوف حاجة، كلم مسؤول النظام.');
        list.innerHTML = '<div class="empty">مفيش سجلات هنا لسه.<br>' + hint + '</div>';
        return;
      }
      if (state.kind === 'timesheet') {
        list.innerHTML = monthCardsHTML(state.records);
        bindMonthCards();
      } else {
        list.innerHTML = state.records.map(recordCardHTML).join('');
        bindRecordActions();
      }
    } catch (e) {
      list.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }

  function recordCardHTML(r) {
    const mine = !!r.can_edit;
    return '<div class="rec-card">' +
      '<button class="item" data-open="' + esc(r.id) + '">' +
        '<span class="ico">' + esc(KIND_ICON[r.kind] || '•') + '</span>' +
        '<span class="txt"><b>' + esc(r.title || r.id) + '</b>' +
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
      const days = g.records.length;
      const workDays = g.records.filter((r) => ((payloadOf(r).kind) || 'work') === 'work').length;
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
    function setRecords(list) { RECORDS = list || []; }
    const PROFILE = { get: () => ({ name: (state.user && state.user.name) || '', empno: (state.user && state.user.empno) || '' }) };
    function tsAll() {
      const out = {};
      (RECORDS || []).forEach((r) => {
        if (!r || r.kind !== 'timesheet') return;
        const m = String(r.date || '').slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(m)) return;
        const d = parseInt(String(r.date).slice(8, 10), 10);
        if (!d) return;
        out[m] = out[m] || {};
        out[m][String(d)] = payloadOf(r);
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
  const a = tsAll()[month] || {};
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
    const extra = exN ? tsCountLabel(exN) : (r.extraText ? String(r.extraText) : "");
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
      txt(src.note || "", cx[3] + 1, y + rowH / 2, 8, "left", cw[3] - 3);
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
  const out = {};
  Object.keys(TS_RATES_DEF).forEach(k => {
    const v = Number(s[k]);
    out[k] = (isFinite(v) && v >= 0) ? v : TS_RATES_DEF[k];
  });
  return out;
}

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

    return { tsFormCanvas, cuFormCanvas, setRecords };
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
        if (p.extra === 'yes') lines.push('يوم إضافي: ' + toAr(p.extraNum || '') + (p.extraWhy ? ' · ' + p.extraWhy : ''));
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
      let blob = null;
      try {
        let cv = null;
        if (r.kind === 'timesheet' && r.date) {
          const d2 = await api('/api/records?kind=timesheet');
          RootExport.setRecords(d2.records || []);
          cv = await RootExport.tsFormCanvas(String(r.date).slice(0, 7), {});
        } else if (r.kind === 'custody') {
          cv = await RootExport.cuFormCanvas(payloadOf(r));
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
      '<div class="row" style="gap:8px;margin:0 0 12px">' +
        '<button class="btn btn-primary" id="moShare" style="flex:1">شير الشهر</button>' +
        '<button class="btn btn-soft" id="moExport" style="flex:1">تصدير</button>' +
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
    $('#moExport').onclick = () => {
      if (!blob) { toast('الصورة لسه بتتججهز'); return; }
      downloadBlob(blob, 'تايم-شيت-' + month + '.png');
      toast('اتحمّلت صورة الشهر');
    };
    try {
      const d = await api('/api/records?kind=timesheet');
      const all = d.records || [];
      const mine = all.filter((r) => String(r.date || '').slice(0, 7) === month);
      RootExport.setRecords(all);
      const cv = await RootExport.tsFormCanvas(month, {});
      blob = await canvasToBlob(cv);
      const img = $('#moImg');
      if (img) img.outerHTML = '<img id="moImg" alt="تايم شيت" style="width:100%;height:auto;border-radius:10px" src="' + cv.toDataURL('image/png') + '">';
      const box = $('#moDays');
      if (box) {
        box.innerHTML = mine.length ? mine.map(recordCardHTML).join('') : '<div class="empty">مفيش أيام مسجلة في الشهر ده.</div>';
        bindRecordActions();
      }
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

  function allowedKinds() {
    const r = state.user ? state.user.role : 'coordinator';
    if (r === 'admin') return ['survey', 'timesheet', 'custody'];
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
  function tsRemindCheck() {
    if (!state.user) return;
    if (new Date().getHours() < 21) return;
    const iso = todayISO();
    let seen = '';
    try { seen = localStorage.getItem(TS_REMIND_KEY) || ''; } catch (e) { seen = ''; }
    if (seen === iso) return;
    loadTsStatus().then((st) => {
      if (!st || st.today) return;
      if ($('#tsRemind')) return;
      try { localStorage.setItem(TS_REMIND_KEY, iso); } catch (e) { /* تجاهل */ }
      const el = document.createElement('div');
      el.id = 'tsRemind';
      el.className = 'picker';
      el.innerHTML = '<div class="picker-box">' +
        '<h3>تذكير التايم شيت</h3>' +
        '<p class="hint" style="margin:0 4px 12px;font-size:14px">النهارده ' + toAr(+iso.slice(8, 10)) + ' ' + tsMonthName(iso.slice(0, 7)).split(' ')[0] +
        ' ومش مسجل في التايم شيت. سجّله عشان ما يضيعش.</p>' +
        '<button class="btn btn-primary btn-wide" data-remind="go">سجّل النهارده</button>' +
        '<button class="btn btn-ghost btn-wide" data-remind="later">بعدين</button>' +
        '</div>';
      document.body.appendChild(el);
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest ? ev.target.closest('[data-remind]') : null;
        if (!b) return;
        const what = b.getAttribute('data-remind');
        el.remove();
        if (what === 'go') openNew('timesheet');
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
  const RATES = { bonus: 70, travel: 150 };
  const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  function toAr(n) { return String(n).replace(/[0-9]/g, (d) => AR_DIGITS[+d]); }
  function taStyle() { return 'width:100%;' + inpStyle + ';height:auto;padding:10px;font-family:inherit'; }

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
  function openNew(kind) {
    const kinds = allowedKinds();
    state.newKind = kinds.includes(kind) ? kind : kinds[0];
    state.newPhotos = [];
    state.editId = null;
    state.editRec = null;
    setRoute('new/' + state.newKind);
    show('scr-new');
    renderNew();
  }

  const SAVE_LABEL = { survey: 'حفظ', timesheet: 'حفظ اليوم', custody: 'حفظ التصفية', handover: 'حفظ' };

  function renderNew() {
    const k = state.newKind;
    $('#nwSub').textContent = (state.editRec ? 'تعديل · ' : '') + (KIND_LABEL[k] || '');
    let html = '';
    if (k === 'survey') html = surveyFormHTML();
    else if (k === 'timesheet') html = tsFormHTML();
    else if (k === 'custody') html = custodyFormHTML();
    else html = handoverFormHTML();
    html += '<div class="sec" style="padding:0 14px 24px">' +
      '<button class="btn btn-primary btn-wide" id="nwSave">' + esc(SAVE_LABEL[k] || 'حفظ') + '</button>' +
      (k === 'survey' ? '<button class="btn btn-ghost btn-wide" id="nwExport" style="margin-top:8px">تصدير ملف السيرفي</button>' : '') +
      '<div class="msg" id="nwMsg"></div></div>';
    $('#nwBody').innerHTML = html;
    if (k === 'survey') bindSurveyForm();
    if (k === 'timesheet') bindTsForm();
    if (k === 'custody') bindCustodyForm();
    $('#nwSave').onclick = saveNew;
    const ex = $('#nwExport');
    if (ex) ex.onclick = exportSurveyFile;
    if (state.editRec) fillForm(state.editRec);
  }

  function fillForm(r) {
    const p = r.payload || {};
    const set = (sel, v) => { const el = $(sel); if (el && v !== undefined && v !== null) el.value = String(v); };
    set('#nwDate', p.date || r.date);
    set('#nwNotes', p.notes || '');
    if (r.kind === 'survey') {
      const f = p.f || {};
      $$('#nwBody [data-f]').forEach((inp) => { const k = inp.getAttribute('data-f'); if (f[k] !== undefined && f[k] !== null) inp.value = f[k]; });
      state.newPhotos = (Array.isArray(p.photos) ? p.photos : []).map((ph) => ({ src: typeof ph === 'string' ? ph : (ph && ph.src) || '' })).filter((x) => x.src);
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
        : '<button class="btn btn-disabled btn-wide" disabled>سجل جديد<span class="soon">متاح قريبًا</span></button>') +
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
      '<button class="btn btn-soft btn-wide" id="nwAddPhoto" type="button">📷 إضافة صورة</button>' +
      '<input type="file" id="nwFilePhotos" accept="image/*" multiple class="hidden">' +
      '<div id="nwPhotos" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px"></div>' +
      '<div class="hint" id="nwPhotoEmpty">مفيش صور لسه — اضغط «إضافة صورة»</div></div>';
    return h;
  }

  function paintPhotos() {
    const box = $('#nwPhotos');
    if (!box) return;
    const list = state.newPhotos || [];
    box.innerHTML = list.map((p, i) =>
      '<div style="position:relative">' +
        '<img src="' + p.src + '" alt="" style="width:84px;height:84px;object-fit:cover;border-radius:10px;border:1px solid var(--line)">' +
        '<button type="button" data-del="' + i + '" style="position:absolute;top:-6px;left:-6px;width:24px;height:24px;border-radius:50%;border:0;background:#d33;color:#fff;font-weight:700">✕</button>' +
      '</div>').join('');
    const cnt = $('#nwPhotoCount');
    if (cnt) cnt.textContent = toAr(list.length) + ' صورة';
    const emp = $('#nwPhotoEmpty');
    if (emp) emp.classList.toggle('hidden', list.length > 0);
    $$('#nwPhotos [data-del]').forEach((b) => {
      b.onclick = () => { state.newPhotos.splice(+b.getAttribute('data-del'), 1); paintPhotos(); };
    });
  }

  async function compressImage(file, max, q) {
    const im = await new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); res(img); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('صورة غير مقروءة')); };
      img.src = url;
    });
    const w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height;
    const sc = Math.min(1, max / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * sc)), h = Math.max(1, Math.round(h0 * sc));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(im, 0, 0, w, h);
    return c.toDataURL('image/jpeg', q);
  }

  function bindSurveyForm() {
    bindToday();
    paintPhotos();
    $('#nwAddPhoto').onclick = () => $('#nwFilePhotos').click();
    $('#nwFilePhotos').onchange = async (ev) => {
      const files = Array.from(ev.target.files || []);
      ev.target.value = '';
      for (const f of files) {
        if ((state.newPhotos || []).length >= 6) { toast('٦ صور بالكتير في السجل الواحد'); break; }
        try {
          const src = await compressImage(f, 1280, 0.6);
          state.newPhotos.push({ src, ts: Date.now() });
          paintPhotos();
        } catch (e) { toast('مش قادر أقرا الصورة دي'); }
      }
    };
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
        '<div class="field"><label>الاسم والرقم الوظيفي</label><div class="kv" style="border:0;padding:0"><span class="v" id="nwWho">—</span></div></div>' +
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

  function bindCustodyForm() {
    bindToday();
    const who = $('#nwWho');
    if (who) who.textContent = (state.user && state.user.name ? state.user.name : '—') + (state.user && state.user.empno ? (' — ' + state.user.empno) : '');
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
      sel.innerHTML = '<option value="">—</option>' + list.map((u) => '<option value="' + esc(u.name || u.username) + '">' + esc(u.name || u.username) + '</option>').join('');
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
      const photos = (state.newPhotos || []).map((p) => p.src);
      payload = { v: 1, id: 'srv-' + now.toString(36), date, f, notes, photos, createdAt: now, updatedAt: now };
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
      payload = d;
      title = (TS_KINDS[kind] || 'تايم شيت') + ' — ' + fmtDate(date);
      ref = date;
      recDate = date;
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
      payload = { id: 'cu-' + now.toString(36), date, ibt, site, coord, items, total, notes, ts: now };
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

    const editId = state.editId || null;
    if (editId) { try { payload.id = (state.editRec && state.editRec.payload && state.editRec.payload.id) || payload.id; } catch (e) {} }
    btn.disabled = true;
    try {
      const d = await api('/api/records', { method: 'POST', body: { kind: k, id: editId || payload.id, date: recDate, ref, title, payload } });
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
    $('#rcTitle').textContent = 'بيحمّل…';
    $('#rcSub').textContent = '';
    $('#rcBody').innerHTML = '';
    try {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const r = d.record;
      const p = r.payload || {};
      setRoute('record/' + encodeURIComponent(id));
      $('#rcTitle').textContent = r.title || id;
      $('#rcSub').textContent = KIND_LABEL[r.kind] + ' · ' + fmtDate(r.date);
      let html = '';
      if (r.kind === 'survey') html = renderSurvey(p, r);
      else if (r.kind === 'timesheet') html = renderTimesheet(p, r);
      else if (r.kind === 'custody') html = renderCustody(p);
      else html = renderHandover(p, r);
      $('#rcBody').innerHTML = html;
    } catch (e) {
      $('#rcTitle').textContent = 'خطأ';
      $('#rcBody').innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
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
        photos.slice(0, 12).map((ph) => {
          const src = typeof ph === 'string' ? ph : (ph && (ph.src || ph.data || ph.url)) || '';
          if (!src) return '';
          return '<img src="' + esc(src) + '" alt="" style="width:96px;height:96px;object-fit:cover;border-radius:10px;border:1px solid var(--line)">';
        }).join('') + '</div></div>';
    }
    if (p.photos_omitted) out += '<div class="sheet"><h3>الصور</h3><div class="hint">' + p.photos_omitted + ' صورة موجودة في النسخة الأصلية على التليفون، واتسابت بره النسخة السحابية عشان الحجم.</div></div>';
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
    if (bN) out += kvRow('حافز إنتاج', toAr(bN) + ' = ' + money(bN * RATES.bonus) + ' جنيه');
    if (tN) out += kvRow('بدل سفر', toAr(tN) + ' = ' + money(tN * RATES.travel) + ' جنيه');
    if (eN) out += kvRow('يوم إضافي', toAr(eN) + (p.extraWhy ? ' · ' + p.extraWhy : ''));
    out += '</div>';
    if (p.notes) out += '<div class="sheet"><h3>ملاحظات</h3><div class="note">' + esc(p.notes) + '</div></div>';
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
      rows += '<div class="tsrow"><div><b>' + n + '</b> ' + esc(kind) +
        (meta.length ? '<div class="hint" style="font-size:12px">' + esc(meta.join(' · ')) + '</div>' : '') +
        (d.notes ? '<div class="hint" style="font-size:12px">' + esc(d.notes) + '</div>' : '') +
        '</div></div>';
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
      '<div class="kv"><span class="k">' + esc(it.name) + (it.note ? '<br><span style="font-size:12px">' + esc(it.note) + '</span>' : '') +
      '</span><span class="v">' + money(it.amount) + '</span></div>'
    )).join('');
    return '<div class="sheet"><h3>تصفية عهدة</h3>' +
      '<div class="kv"><span class="k">التاريخ</span><span class="v">' + esc(fmtDate(p.date)) + '</span></div>' +
      (p.site ? '<div class="kv"><span class="k">رقم الموقع</span><span class="v">' + esc(p.site) + '</span></div>' : '') +
      (p.ibt ? '<div class="kv"><span class="k">IBT-Code</span><span class="v">' + esc(p.ibt) + '</span></div>' : '') +
      (p.coord ? '<div class="kv"><span class="k">الكوردينيتور</span><span class="v">' + esc(p.coord) + '</span></div>' : '') +
      '<div class="kv"><span class="k">الإجمالي</span><span class="v">' + money(p.total) + '</span></div>' +
      '</div><div class="sheet"><h3>البنود</h3>' + (rows || '<div class="hint">مفيش بنود بمبالغ.</div>') + '</div>' +
      (p.notes ? '<div class="sheet"><h3>ملاحظات</h3><div class="note">' + esc(p.notes) + '</div></div>' : '');
  }

  function renderHandover(p, r) {
    return '<div class="sheet"><h3>تسليم موقع</h3>' +
      '<div class="kv"><span class="k">التاريخ</span><span class="v">' + esc(fmtDate(p.date || r.date)) + '</span></div>' +
      (p.site ? '<div class="kv"><span class="k">رقم الموقع</span><span class="v">' + esc(p.site) + '</span></div>' : '') +
      '</div>' + (p.notes ? '<div class="sheet"><h3>ملاحظات</h3><div class="note">' + esc(p.notes) + '</div></div>' : '');
  }

  /* ---------- الإدارة ---------- */
  function openAdmin(tab) {
    state.adminTab = ['users', 'perms', 'import'].includes(tab) ? tab : 'users';
    setRoute('admin/' + state.adminTab);
    show('scr-admin');
    $('#adWho').textContent = state.user ? (state.user.name + ' · ' + state.user.username) : '';
    paintAdminTabs();
    renderAdmin();
  }

  function paintAdminTabs() {
    $$('#adTabs .tab').forEach((b) => {
      b.classList.toggle('on', b.getAttribute('data-tab') === state.adminTab);
      b.onclick = () => { state.adminTab = b.getAttribute('data-tab'); setRoute('admin/' + state.adminTab); paintAdminTabs(); renderAdmin(); };
    });
  }

  function renderAdmin() {
    const box = $('#adBody');
    if (state.adminTab === 'users') return renderUsers(box);
    if (state.adminTab === 'perms') return renderPerms(box);
    return renderImport(box);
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
    box.innerHTML = '<div class="sec"><h2>مستخدم جديد</h2><div class="sheet">' +
      '<div class="field"><label>الاسم</label><input id="nuName" placeholder="اسم الكوردينيتور"></div>' +
      '<div class="field"><label>اسم المستخدم</label><input id="nuUser" autocapitalize="none" spellcheck="false" placeholder="مثال: ahmed"></div>' +
      '<div class="field"><label>الباسورد</label>' +
      '<div class="row"><input id="nuPass" placeholder="8 حروف على الأقل"><button class="btn btn-sm btn-soft" id="nuGen">توليد</button></div>' +
      '<p class="hint" style="margin-top:6px">ابعتله اسم المستخدم والباسورد، وأول ما يدخل هيطلب منه يسجل البصمة.</p></div>' +
      '<div class="field"><label>الصلاحية</label><select id="nuRole"><option value="coordinator">كوردينيتور</option><option value="tech">فني</option></select></div>' +
      '<button class="btn btn-primary" id="nuSave">إنشاء الحساب</button><div class="msg" id="nuMsg"></div></div></div>' +
      '<div class="sec"><h2>الحسابات (' + users.length + ')</h2><div class="sheet" style="padding:4px 12px">' +
      users.map((u) => (
        '<div class="ucard">' +
        '<div class="uinfo"><b>' + esc(u.name) + '</b>' +
        '<div class="hint" style="font-size:12.5px">' + esc(u.username) + ' · ' + esc(ROLE_LABEL[u.role] || u.role) +
        (u.active ? '' : ' · <span style="color:#a52020">موقوف</span>') +
        (Number(u.perms) ? ' · ' + u.perms + ' قسم' : '') + '</div></div>' +
        '<div class="uacts">' +
        '<button class="btn btn-sm btn-ghost" data-act="pass" data-id="' + esc(u.id) + '">باسورد</button>' +
        '<button class="btn btn-sm btn-ghost" data-act="act" data-id="' + esc(u.id) + '">' + (u.active ? 'إيقاف' : 'تشغيل') + '</button>' +
        (state.user && u.id === state.user.id ? '' : '<button class="btn btn-sm btn-danger" data-act="del" data-id="' + esc(u.id) + '">حذف</button>') +
        '</div></div>'
      )).join('') + '</div></div>';

    $('#nuGen').onclick = () => {
      const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
      const buf = new Uint32Array(12);
      crypto.getRandomValues(buf);
      let s = '';
      for (let i = 0; i < buf.length; i++) s += chars[buf[i] % chars.length];
      $('#nuPass').value = s;
    };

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
            password: $('#nuPass').value,
            role: $('#nuRole').value,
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
        const u = users.find((x) => x.id === id);
        try {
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
      box.innerHTML = '<div class="empty">الصلاحيات بتتحدد للكوردينيتور بس.<br>اعمل حساب كوردينيتور الأول من تبويب المستخدمين.<br>(الفني بيشوف سجلاته هو بس، والمسؤول بيشوف الكل.)</div>';
      return;
    }
    if (!state.permsUser || !users.some((u) => u.id === state.permsUser)) state.permsUser = users[0].id;
    box.innerHTML = '<div class="sec"><h2>صلاحيات مين؟</h2><div class="sheet">' +
      '<div class="field"><select id="pmUser">' + users.map((u) =>
        '<option value="' + esc(u.id) + '"' + (u.id === state.permsUser ? ' selected' : '') + '>' + esc(u.name + ' — ' + u.username) + '</option>').join('') +
      '</select></div>' +
      '<p class="hint">علّم على الأقسام اللي يشوفها. لو القسم مش متعلّم، مش هيشوف منه أي حاجة خالص.<br>كل كوردينيتور بيقدر كمان يسجل لنفسه سيرفي أو تصفية عهدة، وبيشوف اللي سجله هو دايماً.</p>' +
      '<div id="pmKinds" style="margin-top:10px">بيحمّل…</div>' +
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
    (d.grants || []).forEach((g) => { on[g.kind] = true; });
    holder.innerHTML = Object.keys(KIND_LABEL).map((k) => (
      '<label class="check" style="cursor:pointer">' +
      '<input type="checkbox" data-kind="' + k + '"' + (on[k] ? ' checked' : '') + '>' +
      '<div style="flex:1"><b style="font-size:14.5px">' + esc(KIND_LABEL[k]) + '</b>' +
      '<div class="hint" style="font-size:12px">يشوف ' + esc(KIND_LABEL[k]) + ' عند كل الناس</div></div></label>'
    )).join('');
    $('#pmSave').onclick = async () => {
      const kinds = $$('#pmKinds input[data-kind]').filter((c) => c.checked).map((c) => c.getAttribute('data-kind'));
      const btn = $('#pmSave');
      btn.disabled = true;
      try {
        await api('/api/permissions/bulk', { method: 'POST', body: { user_id: state.permsUser, kinds } });
        toast('اتحفظت الصلاحيات (' + kinds.length + ' قسم)');
      } catch (e) { toast(e.message); }
      btn.disabled = false;
    };
  }

  function renderImport(box) {
    box.innerHTML = '<div class="sec"><h2>استيراد النسخة الاحتياطية</h2><div class="sheet">' +
      '<p class="hint">من الأبليكيشن الحالي: الإعدادات ← تصدير، وهيطلع ملف JSON. اختار الملف هنا وهيترفع السيرفيهات والتايم شيت وتصفية العهدة والتسليمات.</p>' +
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
  function bind() {
    $('#setupForm').addEventListener('submit', doSetup);
    $('#loginForm').addEventListener('submit', doLogin);
    $('#hmOut').addEventListener('click', logout);
    $('#hmSettings').addEventListener('click', openSettings);
    $('#nwBack').addEventListener('click', goHome);
    $('#stBack').addEventListener('click', goHome);
    $('#stOut').addEventListener('click', logout);
    const upd = $('#stUpdate');
    if (upd) upd.onclick = async () => {
      const r = await checkUpdate(true);
      if (r === 'same') toast('إنت على آخر نسخة (' + APP_VERSION + ')');
      else if (r === 'reloading') toast('فيه تحديث — بيحدّث…');
      else toast('مش قادر أتأكد من التحديث دلوقتي');
    };
    $('#rcBack').addEventListener('click', goHome);
    $('#adBack').addEventListener('click', goHome);
  }

  async function restoreRoute() {
    const r = parseRoute();
    if (!state.user) { setRoute('login'); show('scr-login'); return; }
    if (r.name === 'admin' && state.user && state.user.role === 'admin') { openAdmin(r.arg); return; }
    if (r.name === 'settings') { openSettings(); return; }
    if (r.name === 'new') { openNew(r.arg); return; }
    if (r.name === 'section' && r.arg && KIND_LABEL[r.arg]) {
      state.mode = 'hub';
      goHome();
      return;
    }
    if (r.name === 'month' && /^\d{4}-\d{2}$/.test(r.arg)) {
      openMonthView(r.arg);
      return;
    }
    if (r.name === 'list' && r.arg && KIND_LABEL[r.arg]) {
      state.mode = 'list';
      state.kind = r.arg;
      goHome();
      return;
    }
    if (r.name === 'record' && r.arg) {
      state.mode = 'list';
      goHome().then(() => openRecord(decodeURIComponent(r.arg)));
      return;
    }
    goHome();
  }

  let navLock = false;
  window.addEventListener('hashchange', () => {
    if (navLock || !state.user) return;
    navLock = true;
    restoreRoute().finally(() => { setTimeout(() => { navLock = false; }, 300); });
  });

  async function boot() {
    bind();
    if (state.token) {
      try {
        const d = await api('/api/me');
        state.user = d.user;
        state.grants = d.grants || [];
        state.byKind = d.byKind || {};
        restoreRoute();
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
  });
  async function doInstall() {
    if (!installEvt) { toast('من قائمة المتصفح: «إضافة إلى الشاشة الرئيسية»'); return; }
    installEvt.prompt();
    try { await installEvt.userChoice; } catch (e) {}
    installEvt = null;
    const b = document.getElementById('hubInstall');
    if (b) b.classList.add('hidden');
  }

  /* ---------- تحديث أوتوماتيك ---------- */
  const APP_VERSION = '20';
  function formOpenNow() {
    const nw = $('#scr-new');
    const ad = $('#scr-admin');
    return !!((nw && nw.classList.contains('active')) || (ad && ad.classList.contains('active')));
  }
  async function hardReload() {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (e) { /* تجاهل */ }
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (e) { /* تجاهل */ }
    try { location.reload(); } catch (e) { /* تجاهل */ }
  }
  async function checkUpdate(force) {
    try {
      const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return 'no-file';
      const d = await res.json();
      const remote = String((d && d.version) || '');
      window.__lastVersionCheck = { remote, running: APP_VERSION, at: Date.now() };
      if (!remote || remote === APP_VERSION) return 'same';
      if (!force && formOpenNow()) { state.updatePending = remote; return 'deferred'; }
      let done = '';
      try { done = sessionStorage.getItem('srv2.updated') || ''; } catch (e) { done = ''; }
      if (done === remote) return 'already';
      try { sessionStorage.setItem('srv2.updated', remote); } catch (e) { /* تجاهل */ }
      await hardReload();
      return 'reloading';
    } catch (e) { return 'error'; }
  }
  function maybeRunPendingUpdate() {
    if (!state.updatePending) return;
    setTimeout(() => { checkUpdate(); }, 900);
  }
  try { window.__checkUpdate = checkUpdate; } catch (e) { /* تجاهل */ }
  try {
    window.__makeRecordImage = async (id) => {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const cv = await recordCanvas(d.record);
      return cv.toDataURL('image/png');
    };
    window.__makeMonthImage = async (month) => {
      const d = await api('/api/records?kind=timesheet');
      RootExport.setRecords(d.records || []);
      const cv = await RootExport.tsFormCanvas(month, {});
      return cv.toDataURL('image/png');
    };
    window.__makeCustodyImage = async (id) => {
      const d = await api('/api/records/' + encodeURIComponent(id));
      const cv = await RootExport.cuFormCanvas(payloadOf(d.record));
      return cv.toDataURL('image/png');
    };
  } catch (e) { /* تجاهل */ }

  /* سيرفس وركر خاص بالنسخة دي — كاش بنسخة، والشبكة الأول للصفحات */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    });
  }

  tsRemindStart();
  boot().finally(() => {
    const bs = $('#bootSplash');
    if (bs) bs.classList.add('hidden');
    checkUpdate();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkUpdate();
  });
  window.addEventListener('focus', () => { if (!formOpenNow()) checkUpdate(); });
})();
