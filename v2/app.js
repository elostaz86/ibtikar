/* سيرفي — نسخة السيرفر (واجهة) */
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

  function afterLogin() {
    if (state.user && state.user.mustSetupPasskey) {
      $('#pkMsg').textContent = '';
      show('scr-passkey');
    } else {
      goHome();
    }
  }

  async function passkeyLogin() {
    const username = $('#lgUser').value.trim();
    if (!username) { loginError('اكتب اسم المستخدم الأول، وبعدها اضغط دخول بالبصمة'); $('#lgUser').focus(); return; }
    if (!window.ServefyPasskey.supported()) { loginError('المتصفح ده مش بيدعم البصمة'); return; }
    loginError('');
    try {
      const opt = await api('/api/passkey/login/options', { method: 'POST', body: { username } });
      const assertion = await window.ServefyPasskey.get(opt.options);
      const d = await api('/api/passkey/login/verify', { method: 'POST', body: { challengeId: opt.challengeId, response: assertion } });
      setToken(d.token);
      state.user = d.user;
      goHome();
    } catch (e) {
      if (e && (e.name === 'NotAllowedError' || e.name === 'AbortError')) loginError('اتلغت عملية البصمة');
      else loginError(e.message || 'تعذر الدخول بالبصمة');
    }
  }

  async function registerPasskey() {
    const btn = $('#pkRegBtn');
    const msg = $('#pkMsg');
    msg.textContent = '';
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = 'بيسجل…';
    try {
      const opt = await api('/api/passkey/register/options', { method: 'POST', body: {} });
      const att = await window.ServefyPasskey.create(opt.options);
      await api('/api/passkey/register/verify', {
        method: 'POST',
        body: { challengeId: opt.challengeId, response: att, label: navigator.platform || 'جهاز' },
      });
      state.user.mustSetupPasskey = false;
      state.user.hasPasskey = true;
      toast('تم تسجيل البصمة — من المرة الجاية ادخل بالبصمة');
      goHome();
    } catch (e) {
      if (e && (e.name === 'NotAllowedError' || e.name === 'AbortError')) msg.textContent = 'اتلغت العملية. جرب تاني.';
      else msg.textContent = e.message || 'تعذر تسجيل البصمة';
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  }

  function logout() {
    api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {});
    setToken('');
    state.user = null;
    show('scr-login');
  }

  /* ---------- الرئيسية ---------- */
  function paintTabs() {
    $('#hmTabs').innerHTML = Object.keys(KIND_LABEL).map((k) => {
      const n = state.counts[k] || 0;
      return '<button class="tab' + (state.kind === k ? ' on' : '') + '" data-kind="' + k + '">' +
        esc(KIND_LABEL[k]) + (n ? ' <span style="opacity:.75">(' + n + ')</span>' : '') + '</button>';
    }).join('');
    $$('#hmTabs .tab').forEach((b) => b.addEventListener('click', () => {
      state.kind = b.getAttribute('data-kind');
      loadRecords();
    }));
  }

  async function goHome() {
    if (!state.user) return;
    $('#hmName').textContent = state.user.name || state.user.username;
    $('#hmRole').textContent = (state.user.role === 'admin' ? 'مسؤول النظام' : 'كوردينيتور') +
      (state.user.hasPasskey ? ' · البصمة مفعّلة' : '');
    $('#hmAdmin').classList.toggle('hidden', state.user.role !== 'admin');
    show('scr-home');
    await loadRecords();
  }

  async function loadRecords() {
    const list = $('#hmList');
    list.innerHTML = '<div class="empty">بيحمّل…</div>';
    try {
      const q = state.q ? '&q=' + encodeURIComponent(state.q) : '';
      const d = await api('/api/records?kind=' + encodeURIComponent(state.kind) + q);
      state.records = d.records || [];
      state.counts[state.kind] = state.records.length;
      paintTabs();
      if (!state.records.length) {
        list.innerHTML = '<div class="empty">مفيش سجلات هنا لسه.<br>' +
          (state.user.role === 'admin' ? 'تقدر تستورد نسخة البيانات من صفحة الإدارة.' : 'لو المفروض تشوف حاجة، كلم مسؤول النظام.') + '</div>';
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
  function openAdmin() {
    show('scr-admin');
    $('#adWho').textContent = state.user ? (state.user.name + ' · ' + state.user.username) : '';
    paintAdminTabs();
    renderAdmin();
  }

  function paintAdminTabs() {
    $$('#adTabs .tab').forEach((b) => {
      b.classList.toggle('on', b.getAttribute('data-tab') === state.adminTab);
      b.onclick = () => { state.adminTab = b.getAttribute('data-tab'); paintAdminTabs(); renderAdmin(); };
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
      '<div class="field"><label>الصلاحية</label><select id="nuRole"><option value="coordinator">كوردينيتور</option><option value="admin">مسؤول</option></select></div>' +
      '<button class="btn btn-primary" id="nuSave">إنشاء الحساب</button><div class="msg" id="nuMsg"></div></div></div>' +
      '<div class="sec"><h2>الحسابات (' + users.length + ')</h2><div class="sheet" style="padding:6px 10px">' +
      '<table class="utable"><thead><tr><th>الاسم</th><th>المستخدم</th><th>بصمة</th><th>سجلات</th><th>الحالة</th><th></th></tr></thead><tbody>' +
      users.map((u) => (
        '<tr><td><b>' + esc(u.name) + '</b><div class="hint" style="font-size:12px">' + (u.role === 'admin' ? 'مسؤول' : 'كوردينيتور') + '</div></td>' +
        '<td>' + esc(u.username) + '</td>' +
        '<td>' + (Number(u.passkeys) ? '<span class="badge green">' + u.passkeys + '</span>' : '<span class="badge amber">لسه</span>') + '</td>' +
        '<td>' + Number(u.perms || 0) + '</td>' +
        '<td>' + (u.active ? '<span class="badge">شغال</span>' : '<span class="badge red">موقوف</span>') + '</td>' +
        '<td style="text-align:left"><button class="btn btn-sm btn-ghost" data-act="pass" data-id="' + esc(u.id) + '">باسورد</button> ' +
        '<button class="btn btn-sm btn-ghost" data-act="pk" data-id="' + esc(u.id) + '">بصمة</button> ' +
        '<button class="btn btn-sm btn-ghost" data-act="act" data-id="' + esc(u.id) + '">' + (u.active ? 'إيقاف' : 'تشغيل') + '</button></td></tr>'
      )).join('') +
      '</tbody></table></div></div>';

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
      users = (d.users || []).filter((u) => u.role !== 'admin');
    } catch (e) {
      box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
      return;
    }
    if (!users.length) {
      box.innerHTML = '<div class="empty">اعمل حساب كوردينيتور الأول من تبويب المستخدمين.</div>';
      return;
    }
    if (!state.permsUser) state.permsUser = users[0].id;
    box.innerHTML = '<div class="sec"><h2>صلاحيات مين؟</h2><div class="sheet">' +
      '<div class="field"><select id="pmUser">' + users.map((u) =>
        '<option value="' + esc(u.id) + '"' + (u.id === state.permsUser ? ' selected' : '') + '>' + esc(u.name + ' — ' + u.username) + '</option>').join('') +
      '</select></div><p class="hint">علّم على اللي المفروض يشوفه. لو مفيش علامة، مش هيشوفه خالص — ولا حتى لو طلبه من الـ API.</p>' +
      '</div></div><div id="pmList"><div class="empty">بيحمّل…</div></div>';

    $('#pmUser').onchange = (e) => { state.permsUser = e.target.value; loadPermsList(); };
    loadPermsList();
  }

  async function loadPermsList() {
    const holder = $('#pmList');
    if (!holder) return;
    holder.innerHTML = '<div class="empty">بيحمّل…</div>';
    let d;
    try {
      d = await api('/api/permissions?user_id=' + encodeURIComponent(state.permsUser));
    } catch (e) {
      holder.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
      return;
    }
    const granted = {};
    (d.granted || []).forEach((g) => { granted[g.record_id] = g; });
    const byKind = {};
    (d.records || []).forEach((r) => { (byKind[r.kind] = byKind[r.kind] || []).push(r); });
    let html = '';
    Object.keys(KIND_LABEL).forEach((k) => {
      const rows = byKind[k] || [];
      if (!rows.length) return;
      html += '<div class="grouphead">' + esc(KIND_LABEL[k]) + ' (' + rows.length + ')</div><div class="sheet" style="padding:6px 12px">' +
        rows.map((r) => (
          '<div class="check"><input type="checkbox" data-view="' + esc(r.id) + '"' + (granted[r.id] ? ' checked' : '') + '>' +
          '<div style="flex:1"><b style="font-size:14px">' + esc(r.title || r.id) + '</b>' +
          '<div class="hint" style="font-size:12px">' + esc(fmtDate(r.date)) + (r.ref ? ' · ' + esc(r.ref) : '') + '</div></div>' +
          '<label class="hint" style="font-size:12px;display:flex;gap:6px;align-items:center"><input type="checkbox" data-edit="' + esc(r.id) + '"' +
          (granted[r.id] && granted[r.id].can_edit ? ' checked' : '') + '>يعدّل</label></div>'
        )).join('') + '</div>';
    });
    html += '<div class="sec"><button class="btn btn-primary" id="pmSave">حفظ الصلاحيات</button></div>';
    holder.innerHTML = html || '<div class="empty">مفيش سجلات لسه — استورد البيانات الأول.</div>';

    $$('#pmList input[data-view]').forEach((cb) => {
      cb.onchange = () => {
        const ed = $('#pmList input[data-edit="' + cb.getAttribute('data-view') + '"]');
        if (ed && !cb.checked) ed.checked = false;
      };
    });
    $$('#pmList input[data-edit]').forEach((cb) => {
      cb.onchange = () => {
        const v = $('#pmList input[data-view="' + cb.getAttribute('data-edit') + '"]');
        if (cb.checked && v) v.checked = true;
      };
    });
    const save = $('#pmSave');
    if (save) save.onclick = async () => {
      const items = $$('#pmList input[data-view]').filter((c) => c.checked).map((c) => {
        const id = c.getAttribute('data-view');
        const ed = $('#pmList input[data-edit="' + id + '"]');
        return { record_id: id, can_edit: !!(ed && ed.checked) };
      });
      save.disabled = true;
      try {
        await api('/api/permissions/bulk', { method: 'POST', body: { user_id: state.permsUser, items } });
        toast('اتحفظت الصلاحيات (' + items.length + ' سجل)');
      } catch (e) { toast(e.message); }
      save.disabled = false;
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
        if (!obj || obj.format !== 'servefy-backup' || !obj.data) throw new Error('ده مش ملف نسخة احتياطية من سيرفي');
        const d = await api('/api/import', { method: 'POST', body: { data: obj.data } });
        msg.className = 'msg ok';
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
    $('#lgPasskey').addEventListener('click', passkeyLogin);
    $('#pkRegBtn').addEventListener('click', registerPasskey);
    $('#pkLogout').addEventListener('click', logout);
    $('#hmOut').addEventListener('click', logout);
    $('#hmAdmin').addEventListener('click', openAdmin);
    $('#rcBack').addEventListener('click', goHome);
    $('#adBack').addEventListener('click', goHome);
    let t = null;
    $('#hmSearch').addEventListener('input', (e) => {
      clearTimeout(t);
      const v = e.target.value.trim();
      t = setTimeout(() => { state.q = v; loadRecords(); }, 300);
    });
  }

  async function boot() {
    bind();
    if (!window.ServefyPasskey.supported()) {
      $('#lgPasskey').classList.add('hidden');
    }
    if (state.token) {
      try {
        const d = await api('/api/me');
        state.user = d.user;
        afterLogin();
        return;
      } catch (e) {
        setToken('');
      }
    }
    try {
      const h = await api('/api/health');
      if (h.needsSetup) { show('scr-setup'); return; }
    } catch (e) { /* لو السيرفر مش راد، نعرض الدخول */ }
    show('scr-login');
  }

  boot();
})();
