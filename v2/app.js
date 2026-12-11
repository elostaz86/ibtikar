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
    ['site', 'رقم الموقع'], ['bldg', 'ارتفاع المبنى'], ['it', 'مكان غرفة IT'],
    ['pole_h', 'ارتفاع البولة المراد تركيبها'], ['pole_p', 'مكان البولة'],
    ['mat', 'طريقة رفع الماتريال'], ['data_len', 'طول كابل الداتا المتوقع'],
    ['power_len', 'طول كابل الباور'], ['earth', 'الايرث سيستم'], ['earth_len', 'طول كابل الايرث'],
    ['pipes', 'كميات المواسير'], ['flex', 'كميات فليكسبل'], ['ladder', 'سلم بحارى'], ['fence', 'سور معدنى'],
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
    if (bk) bk.onclick = () => { state.mode = 'section'; state.section = state.kind; state.q = ''; renderHome(); };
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
    $('#hmNew').classList.toggle('hidden', state.mode !== 'list');
    setRoute(state.mode === 'list' ? 'list/' + state.kind : (state.mode === 'section' ? 'section/' + state.section : 'home'));
    show('scr-home');
    renderHome();
    if (state.mode === 'list') await loadRecords();
  }

  function brandBlock() {
    return '<div class="home-brand"><img src="../icon-192.png" alt="ابتكار"><div><b>ابتكار</b><span>by Mohamed Farag</span></div></div>';
  }

  function renderHome() {
    const body = $('#hmBody');
    $('#hmNew').classList.toggle('hidden', state.mode !== 'list');
    if (state.mode === 'hub') return renderHub(body);
    if (state.mode === 'section') return renderSection(body);
    return renderList(body);
  }

  const SEC_LABEL = {
    survey: { title: 'السيرفيهات', newBtn: 'سيرفي جديد', listBtn: 'السيرفيهات المحفوظة' },
    timesheet: { title: 'التايم شيت', newBtn: 'تسجيل يوم', listBtn: 'مشاهدة تايم شيت' },
    custody: { title: 'تصفية العهدة', newBtn: 'تصفية عهدة جديدة', listBtn: 'التصفيات المحفوظة' },
    handover: { title: 'تسليم موقع', newBtn: 'تسليم موقع جديد', listBtn: 'التسليمات المحفوظة' },
  };

  function renderSection(body) {
    const k = state.section;
    const meta = SEC_LABEL[k] || { title: KIND_LABEL[k] || '', newBtn: 'جديد', listBtn: 'المحفوظات' };
    const canNew = allowedKinds().includes(k);
    body.innerHTML =
      '<div class="hub" style="padding:14px">' +
        '<div class="row" style="margin-bottom:6px"><button class="btn btn-sm btn-ghost" id="secBackHub">‹ الرئيسية</button></div>' +
        '<h2 style="font-size:19px;font-weight:900;margin:6px 4px 14px;color:var(--blue-d)">' + esc(meta.title) + '</h2>' +
        '<div class="home-actions" style="margin-top:0">' +
          (canNew
            ? '<button class="btn btn-primary btn-wide" id="secNew">' + esc(meta.newBtn) + '</button>'
            : '<button class="btn btn-disabled btn-wide" disabled>' + esc(meta.newBtn) + '<span class="soon">متاح قريبًا</span></button>') +
          '<button class="btn btn-soft btn-wide" id="secList">' + esc(meta.listBtn) + '</button>' +
        '</div>' +
      '</div>';
    $('#secBackHub').onclick = () => { state.mode = 'hub'; renderHome(); };
    const nb = $('#secNew');
    if (nb) nb.onclick = () => openNew(k);
    $('#secList').onclick = () => {
      state.mode = 'list';
      state.kind = k;
      renderHome();
      loadRecords();
    };
  }

  function renderHub(body) {
    const role = state.user.role;
    let kinds = visibleKinds();
    if (role === 'tech') kinds = ['survey', 'timesheet', 'custody'];
    if ((state.byKind || {}).handover > 0 && !kinds.includes('handover')) kinds = kinds.concat(['handover']);
    body.innerHTML =
      '<div class="hub" style="padding:14px">' +
        '<div class="home" style="text-align:center;max-width:420px;margin:0 auto">' +
          '<div class="logo-card"><img src="../icon-192.png" alt="ابتكار"></div>' +
          '<div class="brand-line">ابتكار</div>' +
          '<div class="brand-sub">by Mohamed Farag</div>' +
          '<div class="brand-sub"><span class="num-ltr">01027754700</span></div>' +
        '</div>' +
        '<div class="home-actions">' +
          '<button class="btn btn-primary btn-wide" id="hubNew">＋ سجل جديد</button>' +
          kinds.map((k) => {
            const soon = k === 'handover';
            return soon
              ? '<button class="btn btn-disabled btn-wide" disabled>' + esc(KIND_LABEL[k]) + '<span class="soon">متاح قريبًا</span></button>'
              : '<button class="btn btn-soft btn-wide" data-sec="' + k + '">' + esc(KIND_LABEL[k]) + '</button>';
          }).join('') +
          (role === 'admin' ? '<button class="btn btn-ghost btn-wide" id="hubAdmin">الإدارة</button>' : '') +
          '<button class="btn btn-ghost btn-wide hidden" id="hubInstall">تثبيت التطبيق على الموبايل</button>' +
        '</div>' +
        (role === 'coordinator' && !kinds.length
          ? '<p class="hint" style="text-align:center;margin-top:16px">مفيش أقسام مفتوحة لحسابك لسه — كلم مسؤول النظام.</p>'
          : '') +
        '<div class="home-foot">IBTIKAR for Telecommunication Services</div>' +
      '</div>';
    $('#hubNew').onclick = () => openNew(allowedKinds()[0]);
    const adm = $('#hubAdmin');
    if (adm) adm.onclick = openAdmin;
    const ins = $('#hubInstall');
    if (ins) {
      ins.onclick = doInstall;
      if (installEvt) ins.classList.remove('hidden');
    }
    $$('#hmBody [data-sec]').forEach((b) => {
      b.onclick = () => { state.section = b.getAttribute('data-sec'); state.mode = 'section'; renderHome(); };
    });
  }

  function renderList(body) {
    body.innerHTML = brandBlock() +
      '<div class="tabs" id="hmTabs"><button class="tab" id="hmBackHub">‹ الأقسام</button></div>' +
      '<div class="search" style="display:flex;gap:8px">' +
        '<input id="hmSearch" placeholder="دوّر بالاسم أو رقم الموقع…" style="flex:1" value="' + esc(state.q) + '">' +
        '<button class="btn btn-sm btn-soft" id="hmExport" style="flex:none">تحميل</button>' +
      '</div>' +
      '<div class="list" id="hmList"></div>';
    $('#hmBackHub').onclick = () => { state.mode = 'section'; state.section = state.kind; state.q = ''; renderHome(); };
    paintTabs();
    $('#hmExport').addEventListener('click', exportCurrent);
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
      if (!state.records.length) {
        const hint = state.user.role === 'admin'
          ? 'تقدر تستورد نسخة البيانات من صفحة الإدارة، أو تضيف سجل جديد من زرار ＋.'
          : (state.user.role === 'tech' ? 'اضغط ＋ فوق واعمل أول سجل باسمك.' : 'لو المفروض تشوف حاجة، كلم مسؤول النظام.');
        list.innerHTML = '<div class="empty">مفيش سجلات هنا لسه.<br>' + hint + '</div>';
        return;
      }
      list.innerHTML = state.records.map((r) => (
        '<button class="item" data-id="' + esc(r.id) + '">' +
        '<span class="ico">' + esc(KIND_ICON[r.kind] || '•') + '</span>' +
        '<span class="txt"><b>' + esc(r.title || r.id) + '</b>' +
        '<span>' + esc(fmtDate(r.date)) + (r.ref ? ' · ' + esc(r.ref) : '') + (r.can_edit ? ' · تعديل' : '') + '</span></span>' +
        '<span class="go">‹</span></button>'
      )).join('');
      $$('#hmList .item').forEach((b) => b.addEventListener('click', () => openRecord(b.getAttribute('data-id'))));
    } catch (e) {
      list.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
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

  function openNew(kind) {
    const kinds = allowedKinds();
    state.newKind = kinds.includes(kind) ? kind : kinds[0];
    setRoute('new/' + state.newKind);
    show('scr-new');
    renderNew();
  }

  const inpStyle = 'min-height:44px;border:1.5px solid var(--line);border-radius:10px;padding:0 10px;min-width:0';

  function renderNew() {
    const kinds = allowedKinds();
    const k = state.newKind;
    $('#nwSub').textContent = KIND_LABEL[k] || '';
    let html = '';
    const allTypes = ['survey', 'timesheet', 'custody', 'handover'];
    html += '<div class="sheet"><h3>النوع</h3><div class="row" style="flex-wrap:wrap">' +
      allTypes.map((x) => {
        if (!kinds.includes(x)) {
          return '<button class="btn btn-disabled" style="flex:1 1 40%" disabled>' + esc(KIND_LABEL[x]) + '<span class="soon">متاح قريبًا</span></button>';
        }
        return '<button class="btn ' + (k === x ? 'btn-primary' : 'btn-ghost') + '" style="flex:1 1 40%" data-nk="' + x + '">' + esc(KIND_LABEL[x]) + '</button>';
      }).join('') +
      '</div></div>';
    html += '<div class="sheet"><h3>الأساسيات</h3>';
    if (k === 'timesheet') {
      html += '<div class="field"><label>الشهر</label><input id="nwMonth" type="month" value="' + thisMonth() + '"></div>' +
        '<div class="grouphead">أيام الشهر</div><div id="nwDays"></div>' +
        '<div style="height:8px"></div><button class="btn btn-soft" id="nwAddDay">+ أضف يوم</button>';
    } else {
      html += '<div class="field"><label>التاريخ</label><input id="nwDate" type="date" value="' + todayISO() + '"></div>' +
        '<div class="field"><label>رقم الموقع</label><input id="nwSite" inputmode="numeric" placeholder="مثال: 1240"></div>';
    }
    if (k === 'survey') {
      GROUPS.forEach((g) => {
        html += '<div class="grouphead">' + esc(g[0]) + '</div>';
        g[1].forEach((key) => {
          if (key === 'site') return;
          const label = (FIELDS.find((x) => x[0] === key) || [key, key])[1];
          html += '<div class="field"><label>' + esc(label) + '</label><input data-f="' + key + '"></div>';
        });
      });
    }
    if (k === 'custody') {
      html += '<div class="field"><label>IBT-Code</label><input id="nwIbt" placeholder="اختياري"></div>' +
        '<div class="grouphead">البنود</div><div class="cu-list" id="nwItems">' +
        CU_ITEMS.map((name, i) => (
          '<div class="cu-row" data-i="' + i + '">' +
          '<div class="cu-nm"><b>' + (i + 1) + '</b>' + esc(name) + '</div>' +
          '<input class="cu-amt" inputmode="decimal" placeholder="0" value="">' +
          '<input class="cu-note" maxlength="80" placeholder="ملاحظات" value="">' +
          '</div>'
        )).join('') + '</div>' +
        '<div class="kv" style="margin-top:10px"><span class="k">الإجمالي</span><span class="v" id="nwTotal">0</span></div>';
    }
    if (k === 'handover') {
      html += '<div class="field"><label>الكوردينيتور</label><input id="nwCoord" placeholder="اختياري"></div>';
    }
    html += '<div class="field" style="margin-top:12px"><label>ملاحظات</label><textarea id="nwNotes" rows="3" style="width:100%;' + inpStyle + 'height:auto;padding:10px"></textarea></div></div>' +
      '<div class="sec" style="padding:0 14px"><button class="btn btn-primary" id="nwSave">حفظ السجل</button><div class="msg" id="nwMsg"></div></div>';
    $('#nwBody').innerHTML = html;

    $$('#nwBody [data-nk]').forEach((b) => { b.onclick = () => { state.newKind = b.getAttribute('data-nk'); renderNew(); }; });

    if (k === 'custody') {
      const recalc = () => {
        let sum = 0;
        $$('#nwItems .cu-amt').forEach((inp) => {
          const v = parseFloat((inp.value || '').replace(/[^0-9.\-]/g, ''));
          if (isFinite(v)) sum += v;
        });
        const el = $('#nwTotal');
        if (el) el.textContent = money(sum);
        return sum;
      };
      $$('#nwItems .cu-amt').forEach((inp) => {
        inp.addEventListener('input', recalc);
        inp.addEventListener('focus', () => { try { inp.select(); } catch (e) {} });
      });
      recalc();
    }

    if (k === 'timesheet') {
      const box = $('#nwDays');
      const addDay = () => {
        const row = document.createElement('div');
        row.className = 'day-row';
        row.style.cssText = 'border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:8px';
        row.innerHTML =
          '<div class="irow">' +
            '<input class="day" placeholder="يوم" inputmode="numeric" data-day>' +
            '<select data-kind>' +
              Object.keys(TS_KINDS).map((kk) => '<option value="' + kk + '">' + esc(TS_KINDS[kk]) + '</option>').join('') +
            '</select>' +
          '</div>' +
          '<div class="irow">' +
            '<input placeholder="الموقع" data-site>' +
            '<input class="hh" placeholder="من" data-from>' +
            '<input class="hh" placeholder="إلى" data-to>' +
          '</div>' +
          '<div class="row">' +
            '<label class="hint" style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" data-bonus>حافز</label>' +
            '<label class="hint" style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" data-travel>بدل سفر</label>' +
          '</div>';
        box.appendChild(row);
      };
      $('#nwAddDay').onclick = addDay;
      addDay();
    }

    $('#nwSave').onclick = saveNew;
  }

  async function saveNew() {
    const k = state.newKind;
    const msg = $('#nwMsg');
    const btn = $('#nwSave');
    msg.textContent = '';
    const now = Date.now();
    const notes = ($('#nwNotes') ? $('#nwNotes').value : '').trim();
    const date = ($('#nwDate') ? $('#nwDate').value : '') || todayISO();
    const site = ($('#nwSite') ? $('#nwSite').value.trim() : '');
    let payload, title, ref, recDate;

    if (k === 'survey') {
      const f = {};
      $$('#nwBody [data-f]').forEach((inp) => {
        const v = (inp.value || '').trim();
        if (v) f[inp.getAttribute('data-f')] = v;
      });
      if (site) f.site = site;
      if (!Object.keys(f).length && !notes) { msg.textContent = 'اكتب بيانات السجل الأول'; return; }
      payload = { v: 1, id: 'srv-' + now.toString(36), date, f, notes, photos: [], createdAt: now, updatedAt: now };
      title = site ? 'موقع ' + site : 'سيرفي';
      ref = site || f.site || '';
      recDate = date;
    } else if (k === 'custody') {
      const items = [];
      $$('#nwItems .cu-row').forEach((r) => {
        const i = parseInt(r.getAttribute('data-i'), 10);
        const amt = parseFloat((r.querySelector('.cu-amt').value || '').replace(/[^0-9.\-]/g, ''));
        const note = (r.querySelector('.cu-note').value || '').trim();
        items.push({ name: CU_ITEMS[i], amount: isFinite(amt) ? amt : 0, note });
      });
      const any = items.some((it) => it.amount || it.note);
      if (!any && !notes && !site) { msg.textContent = 'اكتب مبلغ في بند أو ملاحظة'; return; }
      const total = items.reduce((a, b) => a + (Number(b.amount) || 0), 0);
      payload = { id: 'cu-' + now.toString(36), date, ibt: ($('#nwIbt') ? $('#nwIbt').value : '') || '', site, coord: '', items, total, notes, ts: now };
      title = 'تصفية عهدة' + (site ? ' — موقع ' + site : '');
      ref = site;
      recDate = date;
    } else if (k === 'handover') {
      if (!site && !notes) { msg.textContent = 'اكتب رقم الموقع أو ملاحظة'; return; }
      payload = { id: 'ho-' + now.toString(36), date, site, coord: ($('#nwCoord') ? $('#nwCoord').value : '') || '', notes, ts: now };
      title = 'تسليم موقع' + (site ? ' — موقع ' + site : '');
      ref = site;
      recDate = date;
    } else {
      const month = ($('#nwMonth') ? $('#nwMonth').value : '') || thisMonth();
      const days = {};
      $$('#nwDays .day-row').forEach((r) => {
        const dnum = parseInt((r.querySelector('[data-day]').value || '').replace(/[^0-9]/g, ''), 10);
        if (!dnum || dnum < 1 || dnum > 31) return;
        const kind = r.querySelector('[data-kind]').value;
        const row = { kind };
        const s = (r.querySelector('[data-site]').value || '').trim();
        const from = (r.querySelector('[data-from]').value || '').trim();
        const to = (r.querySelector('[data-to]').value || '').trim();
        if (s) row.site = s;
        if (from) row.from = from;
        if (to) row.to = to;
        if (r.querySelector('[data-bonus]').checked) { row.bonus = 'yes'; row.bonusNum = '1'; }
        if (r.querySelector('[data-travel]').checked) { row.travel = 'yes'; row.travelNum = '1'; }
        days[dnum] = row;
      });
      const count = Object.keys(days).length;
      if (!count) { msg.textContent = 'ضيف يوم واحد على الأقل'; return; }
      payload = { month, days };
      title = 'تايم شيت ' + month + ' (' + count + ' يوم)';
      ref = month;
      recDate = month + '-01';
    }

    btn.disabled = true;
    try {
      const d = await api('/api/records', { method: 'POST', body: { kind: k, id: payload.id, date: recDate, ref, title, payload } });
      toast('اتحفظ السجل');
      state.kind = k;
      state.section = k;
      state.mode = 'list';
      await refreshMeta();
      await goHome();
      openRecord(d.id);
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
      else if (r.kind === 'timesheet') html = renderTimesheet(p);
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

  function renderTimesheet(p) {
    const days = p.days || {};
    const nums = Object.keys(days).map(Number).sort((a, b) => a - b);
    let workDays = 0, bonus = 0, travel = 0;
    let rows = '';
    nums.forEach((n) => {
      const d = days[n] || {};
      const kind = TS_KINDS[d.kind] || TS_KINDS.work;
      if ((d.kind || 'work') === 'work') workDays++;
      const b = Number(d.bonusAmt || 0) || (d.bonus === 'yes' ? Number(d.bonusNum || 0) * 70 : 0);
      const t = Number(d.travelAmt || 0) || (d.travel === 'yes' ? Number(d.travelNum || 0) * 150 : 0);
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
    $('#hmNew').addEventListener('click', () => openNew('survey'));
    $('#nwBack').addEventListener('click', goHome);
    $('#stBack').addEventListener('click', goHome);
    $('#stOut').addEventListener('click', logout);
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
      state.mode = 'section';
      state.section = r.arg;
      goHome();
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

  /* سيرفس وركر خاص بالنسخة دي — كاش بنسخة، والشبكة الأول للصفحات */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    });
  }

  boot();
})();
