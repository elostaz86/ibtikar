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
    if (eN) out += kvRow('يوم إضافي', (eN > 1 ? toAr(eN) + ' أيام' : 'يوم') + (p.extraWhy ? ' · ' + p.extraWhy : ''));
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
    const boss = isBossRole();
    const adminOnly = state.user && state.user.role === 'admin';
    $$('#adTabs .tab').forEach((b) => {
      const tab = b.getAttribute('data-tab');
      if (tab !== 'users' && !adminOnly) { b.classList.add('hidden'); } else { b.classList.remove('hidden'); }
      b.classList.toggle('on', b.getAttribute('data-tab') === state.adminTab);
      b.onclick = () => { state.adminTab = b.getAttribute('data-tab'); setRoute('admin/' + state.adminTab); paintAdminTabs(); renderAdmin(); };
    });
  }

  function renderAdmin() {
    const box = $('#adBody');
    if (!(state.user && state.user.role === 'admin') && state.adminTab !== 'users') state.adminTab = 'users';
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
    /* المدير مايشوفش حساب مسؤول النظام، ومايشوفش مديرين تانيين غير نفسه */
    if (state.user && state.user.role === 'manager') {
      users = users.filter((u) => u.role !== 'admin' && (u.role !== 'manager' || u.id === state.user.id));
    }
    box.innerHTML = '<div class="sec"><h2>مستخدم جديد</h2><div class="sheet">' +
      '<div class="field"><label>الاسم</label><input id="nuName" placeholder="اسم الكوردينيتور"></div>' +
      '<div class="field"><label>اسم المستخدم</label><input id="nuUser" autocapitalize="none" spellcheck="false" placeholder="مثال: ahmed"></div>' +
      '<div class="field"><label>الباسورد</label>' +
      '<div class="row"><input id="nuPass" placeholder="8 حروف على الأقل"><button class="btn btn-sm btn-soft" id="nuGen">توليد</button></div>' +
      '<p class="hint" style="margin-top:6px">ابعتله اسم المستخدم والباسورد، وأول ما يدخل هيطلب منه يسجل البصمة.</p></div>' +
      '<div class="field"><label>الصلاحية</label><select id="nuRole">' +
      '<option value="coordinator">كوردينيتور</option><option value="tech">فني</option>' +
      (state.user && state.user.role === 'admin' ? '<option value="manager">مدير</option>' : '') +
      '</select></div>' +
      '<button class="btn btn-primary" id="nuSave">إنشاء الحساب</button><div class="msg" id="nuMsg"></div></div></div>' +
      '<div class="sec"><h2>الحسابات (' + users.length + ')</h2><div class="sheet" style="padding:4px 12px">' +
      users.map((u) => (
        '<div class="ucard">' +
        '<div class="uinfo"><b>' + esc(u.name) + '</b>' +
        '<div class="hint" style="font-size:12.5px">' + esc(u.username) + ' · ' + esc(ROLE_LABEL[u.role] || u.role) +
        (u.active ? '' : ' · <span style="color:#a52020">موقوف</span>') +
        (Number(u.perms) ? ' · ' + u.perms + ' قسم' : '') + '</div></div>' +
        '<div class="uacts">' +
        '<button class="btn btn-sm btn-ghost" data-act="loc" data-id="' + esc(u.id) + '" data-name="' + esc(u.name) + '">الموقع</button>' +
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
        if (act === 'loc') { locShowUser(id, b.getAttribute('data-name') || ''); return; }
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
  let driveState = { connected: false, email: '', last_error: '', pending: 0 };
  async function driveRefresh() {
    try {
      const d = await api('/api/google/status');
      driveState = { connected: !!d.connected, email: d.email || '', last_error: d.last_error || '', pending: 0 };
      try {
        const q = await api('/api/google/queue');
        driveState.pending = Number((q && q.pending) || 0);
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
      if (driveState.pending > 0) txt += ' فيه ' + toAr(String(driveState.pending)) + ' نسخة مستنية الرفع — هتترفع لوحدها أول ما النت يرجع.';
      if (driveState.last_error) txt += ' آخر محاولة: ' + String(driveState.last_error).slice(0, 70);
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
  const FCM_CONFIG = {
    apiKey: 'AIzaSyBiqtAZs-rGDJGObVSiXxlRKLyj_cVIaX0',
    authDomain: 'servefy-push.firebaseapp.com',
    projectId: 'servefy-push',
    messagingSenderId: '240578502816',
    appId: '1:240578502816:web:21825e2d8c91dc5384a9c5',
    vapidKey: 'BGKTALvtTgm9974wFZGlYu4kj5RZJuSeiQDR-kiJIcYo3ekVjDvN3Djivn7g1rjjyXaUPnuXabhN5uuc-vSOoIg',
  };
  const PUSH_ENDPOINT = 'https://script.google.com/macros/s/AKfycbyuCcaON5fcyaICDfGHsXjp22qIwlGaufOYkxt9UlyDsGtGxo9EbCEJcNRYRf9AhyiXqg/exec';
  const FCM_TOKEN_KEY = 'srv2:fcmToken';
  function pushSupported() { return typeof Notification !== 'undefined' && 'serviceWorker' in navigator; }
  function pushTokenLocal() { try { return localStorage.getItem(FCM_TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function pushLoadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => res();
      s.onerror = () => rej(new Error('script'));
      document.head.appendChild(s);
    });
  }
  /* رابط الـSW ثابت — ممنوع أي ?v= هنا عشان التوكن ميموتش مع كل نسخة */
  function pushSwUrl() { return 'sw.js'; }
  async function pushGetToken() {
    if (!pushSupported() || Notification.permission !== 'granted') return '';
    if (!window.firebase) {
      await pushLoadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
      await pushLoadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
    }
    if (!window.firebase) throw new Error('no-firebase');
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) reg = await navigator.serviceWorker.register('sw.js', { scope: './' });
    try { await reg.update(); } catch (e) { /* تجاهل */ }
    try { if (firebase.apps && !firebase.apps.length) firebase.initializeApp(FCM_CONFIG); } catch (e) { /* تجاهل */ }
    const msg = firebase.messaging();
    try { msg.useServiceWorker(reg); } catch (e) { /* تجاهل */ }
    try {
      msg.onMessage((payload) => {
        /* التطبيق مفتوح: فايربيز بيسلّم الرسالة للصفحة — نعرضها كإشعار نظام */
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
        const n = (payload && payload.notification) || {};
        const d = (payload && payload.data) || {};
        const body = n.body || d.body || d.message || '';
        navigator.serviceWorker.getRegistration().then((r) => {
          const opts = { body, icon: '../icon-192.png', badge: './notif-icon.png', dir: 'rtl', lang: 'ar', data: d };
          if (r && r.showNotification) r.showNotification('ابتكار', opts);
          else new Notification('ابتكار', opts);
        }).catch(() => { try { new Notification('ابتكار', { body, dir: 'rtl' }); } catch (e2) { /* تجاهل */ } });
      });
    } catch (e) { /* تجاهل */ }
    return (await msg.getToken({ vapidKey: FCM_CONFIG.vapidKey, serviceWorkerRegistration: reg })) || '';
  }
  async function pushSendToken(token) {
    if (!token) return;
    try {
      await fetch(PUSH_ENDPOINT, {
        method: 'POST', mode: 'no-cors',
        headers: { 'content-type': 'text/plain' },
        body: JSON.stringify({ token }),
      });
    } catch (e) { /* تجاهل */ }
    try { await api('/api/push/token', { method: 'POST', body: { token } }); } catch (e) { /* تجاهل */ }
  }
  /* بيتنفذ لوحده كل مرة التطبيق يفتح أو الـSW يتحدث — من غير أي تدخل */
  async function pushRefresh() {
    if (!pushSupported()) return;
    if (Notification.permission !== 'granted') { pushPaint(); return; }
    try {
      const token = await pushGetToken();
      if (!token) return;
      const old = pushTokenLocal();
      try { localStorage.setItem(FCM_TOKEN_KEY, token); } catch (e) { /* تجاهل */ }
      if (token !== old) await pushSendToken(token);
      else {
        /* حتى لو نفس التوكن، نتأكد إنه متسجل على السيرفر بعد أي تحديث */
        try { await api('/api/push/token', { method: 'POST', body: { token } }); } catch (e) { /* تجاهل */ }
      }
    } catch (e) { /* مفيش إزعاج */ }
    pushPaint();
  }
  async function pushEnable() {
    if (!pushSupported()) { toast('التليفون أو المتصفح ده مش بيدعم الإشعارات'); return; }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('الإشعارات مقفولة — تشغلها من إعدادات المتصفح لو حبيت'); pushPaint(); return; }
      toast('بيجهّز الإشعارات…');
      const token = await pushGetToken();
      if (!token) { toast('مقدرتش أجيب توكن الإشعارات'); return; }
      try { localStorage.setItem(FCM_TOKEN_KEY, token); } catch (e) { /* تجاهل */ }
      await pushSendToken(token);
      toast('الإشعارات اتشغلت');
      pushPaint();
    } catch (e) { toast('مش قادر أشغل الإشعارات دلوقتي'); }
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
    el.textContent = perm === 'granted' ? (pushTokenLocal() ? 'شغالة' : 'مسموح — بيجهّز') : (perm === 'denied' ? 'مقفولة من المتصفح' : 'مقفولة');
    if (btn) {
      btn.classList.toggle('hidden', perm === 'granted');
      btn.textContent = 'فعّل';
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
  function locCapture(force) {
    try {
      /* الخصوصية: مفيش أي تتبع موقع لحساب غير حساب المالك (مسؤول النظام) — ولا حتى طلب إذن */
      if (!state.user || state.user.role !== 'admin') return;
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
        } catch (e) { /* مفيش إزعاج */ }
      }, () => { /* الإذن مرفوض أو GPS مقفول — نتجاهل بهدوء */ }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    } catch (e) { /* تجاهل */ }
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
  function pushMaybePrompt() {
    try {
      if (!pushSupported() || !state.user) return;
      if (state.user.pushPrompted) return;
      if (Notification.permission !== 'default') return;
      if (document.getElementById('pushPrompt')) return;
      const el = document.createElement('div');
      el.id = 'pushPrompt';
      el.className = 'picker';
      el.innerHTML = '<div class="picker-box">' +
        '<h3>فعّل الإشعارات</h3>' +
        '<p class="hint" style="margin:0 4px 14px;font-size:14px">عشان يوصلك تذكير التايم شيت والملخص الشهري على طول.</p>' +
        '<button class="btn btn-primary btn-wide" id="pushPromptGo">فعّل الإشعارات</button>' +
        '<div style="height:8px"></div>' +
        '<button class="btn btn-ghost btn-wide" id="pushPromptLater">مش دلوقتي</button>' +
        '</div>';
      document.body.appendChild(el);
      const mark = async () => {
        state.user.pushPrompted = true;
        try { await api('/api/push/prompted', { method: 'POST', body: {} }); } catch (e) { /* تجاهل */ }
      };
      el.querySelector('#pushPromptGo').onclick = async () => { el.remove(); await pushEnable(); await mark(); };
      el.querySelector('#pushPromptLater').onclick = async () => { el.remove(); await mark(); };
    } catch (e) { /* تجاهل */ }
  }


  /* ---------- الملخص الشهري ---------- */
  function sumPrevMonth() {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  async function summaryData(month) {
    const [ts, sv] = await Promise.all([
      api('/api/records?kind=timesheet'),
      api('/api/records?kind=survey').catch(() => ({ records: [] })),
    ]);
    const tAll = (ts.records || []).filter((r) => String(r.date || '').slice(0, 7) === month);
    const sAll = (sv.records || []).filter((r) => String(r.date || '').slice(0, 7) === month);
    const out = { month, sites: sAll.length, workDays: 0, bonusCount: 0, travelDays: 0, extraDays: 0, leaveDays: 0 };
    tAll.forEach((r) => {
      const p = payloadOf(r);
      const k = p.kind || 'work';
      if (k === 'work') {
        out.workDays++;
        if (p.bonus === 'yes') out.bonusCount += Number(p.bonusNum || 0) || 0;
        if (p.travel === 'yes') out.travelDays += Number(p.travelNum || 0) || 0;
        if (p.extra === 'yes') out.extraDays += Number(p.extraNum || 0) || 0;
      } else if (k === 'off_unpaid') out.leaveDays++;
    });
    const rates = (window.__tsRates ? window.__tsRates() : { bonus: 70, travel: 150 });
    const base = Number(state.user && state.user.salary || 0);
    out.rates = rates;
    out.expected5 = base ? Math.max(0, base - Math.round(out.leaveDays * base / 30)) : 0;
    out.expected20 = Math.round((Number(out.bonusCount) || 0) * (Number(rates.bonus) || 0) + (Number(out.travelDays) || 0) * (Number(rates.travel) || 0));
    out.total = out.expected5 + out.expected20;
    out.hasData = !!(out.sites || out.workDays || out.bonusCount || out.travelDays || out.extraDays);
    return out;
  }
  function summaryRows(d) {
    return [
      ['الشهر', tsMonthName(d.month)],
      ['عدد المواقع', toAr(d.sites)],
      ['أيام الحضور', toAr(d.workDays) + ' يوم'],
      ['حوافز الإنتاج', toAr(d.bonusCount) + ' × ' + money(Number(d.rates.bonus) || 0) + ' = ' + money((Number(d.bonusCount) || 0) * (Number(d.rates.bonus) || 0)) + ' جنيه'],
      ['أيام البدل', toAr(d.travelDays) + ' يوم × ' + money(Number(d.rates.travel) || 0) + ' = ' + money((Number(d.travelDays) || 0) * (Number(d.rates.travel) || 0)) + ' جنيه'],
      ['أيام الإضافي', toAr(d.extraDays) + ' يوم (بتتدفع مع الحوافز يوم ٢٠)'],
      ['إجازات من الراتب', toAr(d.leaveDays) + ' يوم'],
      ['المتوقع يوم ٥', d.expected5 ? money(d.expected5) + ' جنيه' : 'حدد راتبك الأساسي'],
      ['المتوقع يوم ٢٠', money(d.expected20) + ' جنيه'],
      ['الإجمالي المتوقع', money(d.total) + ' جنيه'],
    ];
  }
  function summaryHTML(d) {
    const rows = summaryRows(d).map((r) => '<div class="kv"><span class="k">' + esc(r[0]) + '</span><span class="v">' + esc(r[1]) + '</span></div>').join('');
    return '<div class="sheet" style="text-align:right"><h3>ملخص ' + esc(tsMonthName(d.month)) + '</h3>' + rows +
      '<div class="hint" style="margin-top:8px">تقديري — بيتحسب من السجلات المسجلة على السيرفر.</div></div>';
  }
  async function summaryCanvas(d) {
    const W = 1080, pad = 56;
    const rows = summaryRows(d);
    const lineH = 62;
    const H = 300 + rows.length * lineH + 90;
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
    let y = 232 + lineH / 2 + 8;
    rows.forEach((r, i) => {
      if (i % 2 === 0) { g.fillStyle = '#f6f9fd'; g.fillRect(pad, y - lineH / 2, W - pad * 2, lineH); }
      g.fillStyle = '#33415c'; g.font = '700 26px ' + F; g.textAlign = 'right';
      g.fillText(r[0], W - pad - 14, y);
      g.fillStyle = '#101a2b'; g.font = '400 26px ' + F;
      g.fillText(r[1], pad + 14, y);
      y += lineH;
    });
    g.fillStyle = '#5b6a80'; g.font = '400 20px ' + F; g.textAlign = 'center';
    g.fillText('IBTIKAR for Telecommunication Services · تقديري', W / 2, H - 40);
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
    $('#hmOut').addEventListener('click', logout);
    $('#hmSettings').addEventListener('click', openSettings);
    $('#nwBack').addEventListener('click', goHome);
    $('#stBack').addEventListener('click', goHome);
    $('#stOut').addEventListener('click', logout);
    const saveSelf = async (body, msg) => {
      try {
        const d = await api('/api/me', { method: 'PATCH', body: Object.assign({ empno: state.user.empno || '' }, body) });
        if (d && d.user) { state.user.salary = d.user.salary; state.user.bonusRate = d.user.bonusRate; state.user.travelRate = d.user.travelRate; }
        toast(msg);
        openSettings();
      } catch (e) { toast(e.message || 'مش قادر أحفظ'); }
    };
    const salBtn = $('#stSalBtn');
    if (salBtn) salBtn.onclick = () => {
      const cur = Number(state.user.salary || 0);
      const v = prompt('الراتب الأساسي الشهري بالجنيه:', cur ? String(cur) : '');
      if (v === null) return;
      saveSelf({ salary: v }, 'اتحفظ الراتب الأساسي');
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
    if (ratesBtn) ratesBtn.onclick = () => {
      const b = prompt('سعر حافز الإنتاج (جنيه لكل موقع):', String(Number(state.user.bonusRate == null ? 70 : state.user.bonusRate)));
      if (b === null) return;
      const tr = prompt('سعر يوم البدل (جنيه لليوم خارج القاهرة):', String(Number(state.user.travelRate == null ? 150 : state.user.travelRate)));
      if (tr === null) return;
      saveSelf({ bonusRate: b, travelRate: tr }, 'اتحفظت الأسعار');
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
    if (state.token) {
      try {
        const d = await api('/api/me');
        state.user = d.user;
        state.grants = d.grants || [];
        state.byKind = d.byKind || {};
        restoreRoute();
        try { bkAuto(); } catch (e) { /* تجاهل */ }
        try { offCount(); offFlush(); } catch (e) { /* تجاهل */ }
        /* مؤجلة بعد ما الشاشة تستقر — عشان مفيش أي حاجة ترسم أو تطلب إذن في أول ثانية */
        try { setTimeout(() => { pushRefresh(); }, 3500); } catch (e) { /* تجاهل */ }
        try { setTimeout(() => { pushMaybePrompt(); }, 6000); } catch (e) { /* تجاهل */ }
        try { setTimeout(() => { summaryAutoCheck(); }, 9000); } catch (e) { /* تجاهل */ }
        try { setTimeout(() => { locCapture(true); }, 4000); } catch (e) { /* تجاهل */ }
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
  });
  async function doInstall() {
    if (!installEvt) { toast('من قائمة المتصفح: «إضافة إلى الشاشة الرئيسية»'); return; }
    installEvt.prompt();
    try { await installEvt.userChoice; } catch (e) {}
    installEvt = null;
    const b = document.getElementById('hubInstall');
    if (b) b.classList.add('hidden');
  }


  /* ================= خطة التوزيع (v67) ================= */
  const DIST_INP = 'width:100%;min-height:44px;border:1.5px solid var(--line);border-radius:10px;padding:0 10px;background:#fff';
  const DIST_DEFAULTS = {
    operator: ['Vodafone', 'Etisalat', 'Orange', 'WE'],
    company: ['فودافون', 'ستيبواي', 'سيجنتل', 'بارك سيستمز', 'نيتوورك'],
    project: ['Fixed Account'],
    safety: ['مع رفيق', 'بدون بلان', 'مع رفيق - بدون بلان'],
    tools: ['Network Tool', 'Rent', 'NA'],
  };
  const DIST_DEFAULT_VALUES = { operator: 'Vodafone', company: 'فودافون', project: 'Fixed Account', safety: 'مع رفيق', tools: 'Network Tool' };
  const DIST_LABELS = { operator: 'المشغل', company: 'الشركة', project: 'المشروع', safety: 'بلانة السيفتي', tools: 'العدة' };
  const DIST_MAX_TEAMS = 100;

  function distOpts(field) {
    const base = (DIST_DEFAULTS[field] || []).slice();
    const extra = (state.opts && state.opts[field]) || [];
    extra.forEach((v) => { if (base.indexOf(v) < 0) base.push(v); });
    return base;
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
  function distMemberOpts() {
    const out = (state.techNames || []).slice();
    ((state.opts && state.opts.members) || []).forEach((v) => { if (out.indexOf(v) < 0) out.push(v); });
    return out;
  }
  function distSelect(field, value, attrs) {
    const opts = distOpts(field);
    const cur = value || DIST_DEFAULT_VALUES[field] || (opts[0] || '');
    return '<select ' + (attrs || '') + ' data-dist="' + field + '" style="' + DIST_INP + '">' +
      opts.map((o) => '<option' + (o === cur ? ' selected' : '') + '>' + esc(o) + '</option>').join('') +
      '<option value="__add__">＋ إضافة…</option></select>';
  }
  function distNewTeam(n) {
    return {
      team_no: String(n), operator: DIST_DEFAULT_VALUES.operator, company: DIST_DEFAULT_VALUES.company,
      project: DIST_DEFAULT_VALUES.project, site: '', work: '', gov: '', city: '',
      safety: DIST_DEFAULT_VALUES.safety, members: [], driver: '', plate: '',
      tools: DIST_DEFAULT_VALUES.tools, install_time: '',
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
        '<div class="field"><label>العدة</label>' + distSelect('tools', t.tools, 'data-tf="tools" data-ti="' + ti + '"') + '</div>' +
        distField('المحافظة', 'gov', ti, 'الإسكندرية', t.gov) +
        distField('المدينة', 'city', ti, 'سموحة', t.city) +
        distField('السواق', 'driver', ti, 'اسم السواق', t.driver) +
        distField('رقم لوحة السيارة', 'plate', ti, 'مثال: ٢٤٥٨ أ ب ج', t.plate) +
        '<div class="field" style="grid-column:1/-1"><label>تفاصيل الشغل</label>' +
          '<textarea data-tf="work" data-ti="' + ti + '" rows="2" placeholder="مثال: تركيب بولة + تزريع كابل ٤٠ متر" style="' + DIST_INP + 'height:auto;padding:8px 10px;line-height:1.6">' + esc(t.work || '') + '</textarea></div>' +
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
      '</div></div>';
  }
  function distFormHTML() {
    if (!state.distTeams || !state.distTeams.length) state.distTeams = [distNewTeam(1)];
    state.distDelivery = state.distDelivery || { car: '', driver: '' };
    return '<div class="sheet"><h3>خطة التوزيع</h3>' +
        '<div class="field"><label>التاريخ</label><input type="date" id="nwDate" value="' + esc(state.distDate || todayISO()) + '" style="' + DIST_INP + '"></div>' +
        '<div class="hint full">كل فريق في بلوك لوحده. أي خانة تسيبها فاضية بتتسجل «-».</div>' +
      '</div>' +
      '<div class="sheet"><h3>الفرق <span class="hint" id="distCount"></span></h3>' +
        '<div id="distTeams" class="full"></div>' +
        '<button class="btn btn-soft btn-wide" id="distAddTeam" type="button">＋ فريق</button>' +
      '</div>' +
      '<div class="sheet"><h3>سيارة الدليفري</h3>' +
        '<div class="field"><label>سيارة الدليفري</label><input id="distCar" placeholder="رقم أو وصف السيارة" value="' + esc(state.distDelivery.car || '') + '" style="' + DIST_INP + '"></div>' +
        '<div class="field"><label>سائق سيارة الدليفري</label><input id="distCarDriver" placeholder="اسم السائق" value="' + esc(state.distDelivery.driver || '') + '" style="' + DIST_INP + '"></div>' +
      '</div>';
  }
  function paintDistTeams() {
    const box = $('#distTeams');
    if (!box) return;
    box.innerHTML = (state.distTeams || []).map((t, i) => distTeamHTML(t, i)).join('');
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
          el.innerHTML = distOpts(key).map((o) => '<option>' + esc(o) + '</option>').join('') + '<option value="__add__">＋ إضافة…</option>';
          if (v) { el.value = v; t[key] = v; }
          else { el.value = t[key] || DIST_DEFAULT_VALUES[key] || ''; }
          return;
        }
        t[key] = el.value;
      };
      el.oninput = () => { const t = state.distTeams[ti]; if (t) t[key] = el.value; };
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
        if (t.members.indexOf(v) < 0) t.members.push(v);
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
    if (car) car.oninput = () => { state.distDelivery.car = car.value; };
    const cd = $('#distCarDriver');
    if (cd) cd.oninput = () => { state.distDelivery.driver = cd.value; };
  }
  function bindDistForm() {
    state.techNames = state.techNames || [];
    paintDistTeams();
    if (!state.techNames.length) {
      api('/api/techs').then((d) => {
        state.techNames = (d.techs || []).map((t) => String(t.name || '')).filter(Boolean);
        paintDistTeams();
      }).catch(() => { });
    }
    loadOptions().then(() => paintDistTeams());
  }
  function distVal(v) { const x = String(v == null ? '' : v).trim(); return x || '-'; }
  function distPayload() {
    const teams = (state.distTeams || []).map((t) => ({
      team_no: distVal(t.team_no), operator: distVal(t.operator), company: distVal(t.company),
      project: distVal(t.project), site: distVal(t.site), work: distVal(t.work),
      gov: distVal(t.gov), city: distVal(t.city), safety: distVal(t.safety),
      members: (t.members || []).map((m) => String(m).trim()).filter(Boolean),
      driver: distVal(t.driver), plate: distVal(t.plate), tools: distVal(t.tools),
      install_time: distVal(t.install_time),
    }));
    return {
      v: 1, date: state.distDate || (($('#nwDate') || {}).value || '') || todayISO(),
      teams: teams,
      delivery: { car: distVal(state.distDelivery && state.distDelivery.car), driver: distVal(state.distDelivery && state.distDelivery.driver) },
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
        '</tr>';
    }).join('');
    const del = p.delivery || {};
    return '<div class="sheet" style="display:block"><h3>خطة التوزيع — ' + esc(fmtDate(p.date || r.date)) + '</h3>' +
      '<div class="hint" style="margin-bottom:10px">' + toAr(teams.length) + ' فريق · سيارة الدليفري: ' + esc(del.car || '-') + ' · السائق: ' + esc(del.driver || '-') + '</div>' +
      '<div class="dist-scroll"><table class="dist-table"><thead><tr>' +
        ['#', 'فريق', 'المشغل', 'الشركة', 'المشروع', 'الموقع', 'السيرفي', 'وقت التركيب', 'تفاصيل الشغل', 'المحافظة', 'المدينة', 'بلانة السيفتي', 'أفراد التيم', 'السواق', 'اللوحة', 'العدة']
          .map((h) => '<th>' + esc(h) + '</th>').join('') +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="16">مفيش فرق</td></tr>') + '</tbody></table></div></div>';
  }

  /* ---------- تحديث أوتوماتيك — من غير أي إعادة تحميل ظاهرة ---------- */
  const APP_VERSION = '67';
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
      return 'pending';
    } catch (e) { return 'error'; }
  }
  function maybeRunPendingUpdate() {
    if (!state.updatePending) return;
    setTimeout(() => { checkUpdate(); }, 900);
  }
  try { window.__checkUpdate = checkUpdate; } catch (e) { /* تجاهل */ }
  try { window.__pendingVersion = getPendingVersion; } catch (e) { /* تجاهل */ }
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
            return navigator.serviceWorker.register(pushSwUrl(), { scope: './', updateViaCache: 'none' });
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
    if (document.visibilityState === 'visible') checkUpdate();
  });
  window.addEventListener('focus', () => { if (!formOpenNow()) checkUpdate(); });
})();
