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
    setRoute(state.mode === 'list' ? 'list/' + state.kind : 'home');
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
        ? '<div class="row" style="gap:8px;margin-bottom:10px;align-items:center">' +
            '<input id="tsMonth" type="month" value="' + esc(state.tsExportMonth || todayISO().slice(0, 7)) + '" style="flex:1;' + inpStyle + '">' +
            '<button class="btn btn-primary btn-sm" id="tsMonthBtn" style="flex:none">تصدير الشهر</button>' +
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
      list.innerHTML = state.records.map((r) => {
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
      }).join('');
      $$('#hmList [data-open]').forEach((b) => b.addEventListener('click', () => openRecord(b.getAttribute('data-open'))));
      $$('#hmList .ops-btn').forEach((b) => {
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
    } catch (e) {
      list.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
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
        const cv = await recordCanvas(r);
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

  async function exportMonth() {
    const month = (state.tsExportMonth || todayISO().slice(0, 7));
    try {
      const d = await api('/api/records?kind=timesheet');
      const cv = await monthCanvas(month, d.records || []);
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
  const APP_VERSION = '19';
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
      const cv = await monthCanvas(month, d.records || []);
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
