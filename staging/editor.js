/* محرر الرسم — منقول من النسخة القديمة (الجذر) */
(function () {
  const $ = (id) => document.getElementById(id);
  const toast = (m) => { try { if (window.__toast) window.__toast(m); } catch (e) { /* تجاهل */ } };
  const AR = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
  const toAr = (n) => String(n).replace(/[0-9]/g, (d) => AR[+d]);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const loadSrc = (src) => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('src-error'));
    im.src = src;
  });
  const CSS = '/* ---------- editor ---------- */\n.editor {position:fixed;inset:0;background:#0a1220;z-index:50;display:flex;flex-direction:column}\n.ed-top {display:flex;align-items:center;justify-content:space-between;gap:8px;padding:calc(8px + env(safe-area-inset-top)) 12px 8px;background:#0a1220;color:#fff}\n.ed-top .t {font-weight:800;font-size:15px;opacity:.9}\n.ed-btn {min-height:40px;padding:0 14px;border-radius:11px;background:rgba(255,255,255,.12);color:#fff;font-weight:800;font-size:14px}\n.ed-btn.save {background:#1f9d55}\n.ed-stage {flex:1;min-height:0;position:relative;overflow:hidden;display:grid;place-items:center;touch-action:none}\n.ed-stage canvas {position:absolute;margin:auto;inset:0}\n.ed-nav {display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 10px;background:#0a1220;color:#fff;font-size:13px}\n.ed-nav button:disabled {opacity:.35}\n.ed-tools {display:grid;grid-template-columns:repeat(4,1fr);gap:7px;padding:8px 10px 6px;background:#0e182a}\n.tool {\n  min-height:52px;border-radius:13px;background:rgba(255,255,255,.09);color:#fff;\n  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;\n  font-weight:800;font-size:11.5px;border:2px solid transparent;padding:5px 2px;line-height:1.2;\n}\n.tool .sw {width:18px;height:18px;border-radius:6px;display:block}\n.tool svg {display:block}\n.tool.on {border-color:#fff;background:rgba(255,255,255,.18)}\n.tool-mini {font-size:11.5px}\n.ed-colors {display:flex;gap:6px;justify-content:center;align-items:center;padding:2px 10px calc(10px + env(safe-area-inset-bottom));background:#0e182a;overflow-x:auto}\n.ed-colors .chip {min-height:35px;padding:2px 6px;display:flex;align-items:center;gap:4px;justify-content:center;font-size:11px;font-weight:800;color:#fff;background:#263449;white-space:nowrap;border-radius:8px;border:2px solid rgba(255,255,255,.35)}\n.ed-colors .chip span {display:block;width:14px;height:14px;border-radius:50%;background:var(--chip-color);border:1px solid #fff8}\n@media(max-width:350px){.ed-colors .chip{padding:2px 3px;font-size:10px;gap:3px}}\n.ed-colors .chip.on {border-color:#fff;box-shadow:0 0 0 2px rgba(255,255,255,.35)}\n.ed-colors .wlbl {color:#cfe0f8;font-size:11px;font-weight:700;flex:0 0 auto}\n.chip-w {min-width:40px;flex:0 0 auto;height:34px;border-radius:10px;background:rgba(255,255,255,.1);color:#fff;font-size:12px;font-weight:800;border:2px solid transparent;padding:0 4px}\n.chip-w.on {border-color:#fff;background:rgba(255,255,255,.2)}\n/* ---------- export sheet ---------- */\n.sheet-wrap {position:fixed;inset:0;background:rgba(10,18,32,.45);z-index:80;display:flex;align-items:flex-end}\n\n/* ---------- text dialog ---------- */\n.icon-grid {display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:12px}\n.icon-grid .ic-card {background:#f7f9fd;border:1.5px solid var(--line);border-radius:14px;padding:10px 8px;display:flex;flex-direction:column;align-items:center;gap:6px;font-weight:800;font-size:13px;color:var(--blue-d)}\n.icon-grid .ic-card canvas {width:84px;height:84px;display:block}\n.icon-grid .ic-card:active {background:#eef5ff}\n.txtdlg {position:fixed;inset:0;z-index:70;background:rgba(10,18,32,.62);display:flex;align-items:center;justify-content:center;padding:18px}\n.txtbox {background:#fff;border-radius:18px;padding:16px;width:100%;max-width:380px}\n.txtbox h4 {margin:0 0 8px;font-size:16px;color:#123c78;font-weight:900}\n.txtbox textarea {width:100%;min-height:84px;border:1.5px solid #dbe3ef;border-radius:12px;padding:10px;font-size:16px;margin-bottom:10px;outline:none}\n.txtbox .row {display:flex;gap:8px}\n.editor.hidden,.sheet-wrap.hidden,.txtdlg.hidden{display:none!important}\n.editor{display:flex}\n';
  const HTML = '<div class="editor hidden" id="editor">\n  <div class="ed-top">\n    <button class="ed-btn" id="edCancel">إلغاء</button>\n    <span class="t" id="edTitle">صورة</span>\n    <button class="ed-btn save" id="edSave">تم</button>\n  </div>\n  <div class="ed-stage" id="edStage"><canvas id="edCanvas"></canvas></div>\n  <div class="ed-nav hidden" id="edNav"><button class="ed-btn" id="edPrev" type="button">السابق</button><span id="edPosition" aria-live="polite"></span><button class="ed-btn" id="edNext" type="button">التالي</button></div>\n  <div class="ed-tools">\n    <button class="tool" data-tool="select"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 3l14 10-7 1-3 7z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>تحديد</button>\n    <button class="tool on" data-tool="arrow" data-color="green"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 20L17 7" stroke="#22c55e" stroke-width="3.2" stroke-linecap="round"/><path d="M10 6h8v8" fill="none" stroke="#22c55e" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>مسار إيرث</button>\n    <button class="tool" data-tool="arrow" data-color="blue"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 20L17 7" stroke="#3b82f6" stroke-width="3.2" stroke-linecap="round"/><path d="M10 6h8v8" fill="none" stroke="#3b82f6" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>مسار داتا</button>\n    <button class="tool" data-tool="line"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 20l4.2-1 9.6-9.6-3.2-3.2L5 15.8 4 20z" fill="#f87171" stroke="#f87171" stroke-width="1.4" stroke-linejoin="round"/></svg>رسم حر</button>\n    <button class="tool" data-tool="rect"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="4" y="6.5" width="16" height="11" rx="1.5" fill="none" stroke="#f5c518" stroke-width="2.6"/></svg>مستطيل</button>\n    <button class="tool" data-tool="ellipse"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="#f5c518" stroke-width="2.6"/></svg>دايرة</button>\n    <button class="tool" data-tool="text"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 6h14" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M12 6v13" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>نص</button>\n    <button class="tool" id="edIconsBtn"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="3" width="7.5" height="7.5" rx="1.2" fill="none" stroke="#93c5fd" stroke-width="2"/><circle cx="17.2" cy="6.8" r="3.6" fill="none" stroke="#93c5fd" stroke-width="2"/><path d="M6.8 13.5l3.6 7H3.2z" fill="none" stroke="#93c5fd" stroke-width="2" stroke-linejoin="round"/><rect x="14" y="14" width="7" height="7" rx="1.2" fill="none" stroke="#93c5fd" stroke-width="2"/></svg>أيقونات</button>\n    <button class="tool tool-mini" id="edUndo"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 14L4 9l5-5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h9a6 6 0 010 12H8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>تراجع</button>\n    <button class="tool tool-mini" id="edClear"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 7h16" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M9 7V4h6v3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/><path d="M6 7l1 13h10l1-13" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>مسح</button>\n    <button class="tool tool-mini" id="edClearAll"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>مسح الكل</button>\n  </div>\n  <div class="ed-colors" id="edWidth">\n    <span class="wlbl">مقاس</span>\n    <button class="chip-w" data-s="0.5">½″</button>\n    <button class="chip-w" data-s="0.75">¾″</button>\n    <button class="chip-w" data-s="1">١″</button>\n    <button class="chip-w" data-s="1.25">١¼″</button>\n    <button class="chip-w on" data-s="1.5">١½″</button>\n    <button class="chip-w" data-s="2">٢″</button>\n  </div>\n  <div class="ed-colors hidden" id="edColors">\n    <button type="button" class="chip" data-c="green" aria-label="إيرث أخضر"><span></span>إيرث أخضر</button>\n    <button type="button" class="chip" data-c="blue" aria-label="داتا أزرق"><span></span>داتا أزرق</button>\n    <button type="button" class="chip" data-c="#e0342b" aria-label="أحمر"><span></span>أحمر</button>\n    <button type="button" class="chip" data-c="#f5c518" aria-label="أصفر"><span></span>أصفر</button>\n  </div>\n</div>\n\n<div class="sheet-wrap hidden" id="iconSheet">\n  <div class="sheet">\n    <h3>حط أيقونة</h3>\n    <p class="hint">اختار الأيقونة، وبعدين اسحبها في مكانها، وكبّرها ولفّها من المقابض.</p>\n    <div class="icon-grid" id="iconGrid"></div>\n    <button class="close" id="iconClose">إغلاق</button>\n  </div>\n</div>\n\n<div class="txtdlg hidden" id="txtDlg">\n  <div class="txtbox">\n    <h4>اكتب النص</h4>\n    <textarea id="txtInput" placeholder="مثال: هنا هنتفتح كذا"></textarea>\n    <div class="row">\n      <button class="btn btn-ghost" id="txtCancel">إلغاء</button>\n      <button class="btn btn-primary" id="txtOk">تمام</button>\n    </div>\n  </div>\n</div>';
  function ensureDom() {
    if (document.getElementById('editor')) return;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    const wrap = document.createElement('div');
    wrap.innerHTML = HTML;
    document.body.appendChild(wrap);
    bindEditor();
    if(window.ResizeObserver){
      new ResizeObserver(() => { if(ed.img && !$("editor").classList.contains("hidden")){ layoutEditor(); edDraw(); } }).observe($("edStage"));
    }
    preloadIcons();
  }
/* =====================  رسم العلامات  ===================== */
const PATH_GREEN = "#0f9d4f", PATH_BLUE = "#1a6ff2";
/* =====================  أيقونات (صور مضمّنة)  ===================== */
const ICON_SRC = {
  ladder: "data:image/png;base64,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",
  fence: "data:image/png;base64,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",
  pole: "data:image/png;base64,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Z589hl/79d+Aqq0aARoseu85HGQAUmHcf7+1p6acODfWSawYI6rVKv7mscfw5rfei+99729x7tYxGCw7O8Rsza0bebb6Zn1yU42Ynp7GsWPH8Mu//Gv44ZNPoVwur+wIMUCcG2tPTTncfz9DsIA4FygiEXkCtfb0dfqHJrgSZk6cQxoCztk2ib/534/hne95H15z96sxe/hOjI6MQk0heXfJa8Dkdfyw+qpwuroajOaPraoG060u01sNRk9RDQZAVCg2Uw1GAQiarRYeeOBz+MrCH+PJJ5/CxPg4QsxOgzNVgyAV6B8+8fB4O5/vMwSL9lXgIijserdLrqjtqY6Wv6ohvjBqVBFxZtkOkWajieVGA1fuvxw+SVbtNFj5d0+B1O7DK1d6W/lLncJUvQ/0PmclSNekUO+V33re/6QfPVd8W2mimeKv//pRVKtVlCsVxPwcYDNT77xzif9es96+4bvfXngM/XfZEmIA0v8rR44ccQ888IBPk23XGPD7UN2uGtsQKZsB3jt457C4tLx2j+kpL9K2mQyRMz4sZ/navGoWRIDR0dFugYc8ddvO+TKce1qAw6Xw7NfvuOOOOMdiqAxAKhwHQK+49pafiKp/5J3bmqatmFXsy3jv1ukmfThQOmlE2IniTvDlv1upVPFR9bh37pZvP/RHf9pZBuwKxeS5CArNarVa8vWvfel70+df+AUnlgjcAZc4cS67DbpOO5x3InBOBB8zw71/8acPfqNWqyWPP/44qyNwBEgcCWajoCuuvfkV2UzRhqpviGSD2m8/9ODXTm4zERXerM9ubCdxBEiFzcFZPwtgftia1WnT/DynvEREREREREREREQF8X8B7jDkDQBnJEcAAAAASUVORK5CYII=",
  pipes: "data:image/png;base64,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",
};
const ICON_IMGS = {};
function preloadIcons(){
  Object.keys(ICON_SRC).forEach(k => {
    const im = new Image();
    im.onload = () => { ICON_IMGS[k] = im; try { if(!$("editor").classList.contains("hidden")) edDraw(); } catch(e){} };
    im.src = ICON_SRC[k];
  });
}

function colorOf(c){ return c === "green" ? PATH_GREEN : c === "blue" ? PATH_BLUE : (c || PATH_GREEN); }

function hexA(hex, a){
  const h = String(hex).replace("#", "");
  const r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
  return "rgba(" + r + "," + g + "," + b + "," + a + ")";
}
function hexA(hex, a){
  const h = String(hex).replace("#", "");
  const r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), bl = parseInt(h.substr(4, 2), 16);
  return "rgba(" + r + "," + g + "," + bl + "," + a + ")";
}
function roundPath(ctx, pts, r){
  if(ctx.beginPath) ctx.beginPath();
  if(!pts || pts.length < 2) return;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for(let i = 1; i < pts.length - 1; i++){
    const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
    const d1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
    const d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1;
    const rr = Math.min(r, d1 * 0.45, d2 * 0.45);
    if(rr < 1.5){ ctx.lineTo(p1[0], p1[1]); continue; }
    const a = [p1[0] + (p0[0] - p1[0]) / d1 * rr, p1[1] + (p0[1] - p1[1]) / d1 * rr];
    const b = [p1[0] + (p2[0] - p1[0]) / d2 * rr, p1[1] + (p2[1] - p1[1]) / d2 * rr];
    ctx.lineTo(a[0], a[1]);
    ctx.quadraticCurveTo(p1[0], p1[1], b[0], b[1]);
  }
  const lp = pts[pts.length - 1];
  ctx.lineTo(lp[0], lp[1]);
}
function drawPath(ctx, pts, col, baseW){
  if(!pts || pts.length < 2) return;
  const n = pts.length;
  const last = pts[n - 1], prev = pts[n - 2];
  const dx = last[0] - prev[0], dy = last[1] - prev[1], len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const head = Math.max(baseW * 1.5, Math.min(baseW * 2.4, len * 0.35));
  const body = pts.slice(0, n - 1).concat([[last[0] - ux * head * 0.72, last[1] - uy * head * 0.72]]);
  const nx = -uy, ny = ux;
  const inner = baseW - Math.max(2.5, baseW * 0.26);
  const trace = () => roundPath(ctx, body, baseW * 1.25);
  ctx.save();
  ctx.lineCap = "butt"; ctx.lineJoin = "round"; ctx.miterLimit = 2;
  ctx.shadowColor = "rgba(255,255,255,0.85)"; ctx.shadowBlur = Math.max(3, baseW * 0.45);
  ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = baseW + Math.max(3, baseW * 0.24);
  trace(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = col; ctx.lineWidth = baseW; trace(); ctx.stroke();
  ctx.strokeStyle = hexA(col, 0.32); ctx.lineWidth = inner; trace(); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = Math.max(1.4, baseW * 0.16);
  ctx.beginPath();
  for(let i = 0; i < body.length; i++){
    const x = body[i][0] + nx * baseW * 0.2, y = body[i][1] + ny * baseW * 0.2;
    if(i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], baseW / 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hexA(col, 0.32);
  ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], Math.max(1, inner / 2), 0, Math.PI * 2); ctx.fill();
  const bx = last[0] - ux * head, by = last[1] - uy * head, hw = baseW * 1.02;
  ctx.beginPath();
  ctx.moveTo(last[0], last[1]);
  ctx.lineTo(bx + nx * hw, by + ny * hw);
  ctx.lineTo(bx - nx * hw, by - ny * hw);
  ctx.closePath();
  ctx.fillStyle = col; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = Math.max(1, baseW * 0.09); ctx.stroke();
  ctx.restore();
}
function silverGrad(ctx, x0, w){
  const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  g.addColorStop(0, "#eef1f4"); g.addColorStop(0.26, "#b7c0ca");
  g.addColorStop(0.55, "#8d97a3"); g.addColorStop(0.8, "#c9d0d8"); g.addColorStop(1, "#e6eaef");
  return g;
}
function strokeSilver(ctx, draw, w, lw){
  ctx.save();
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.shadowColor = "rgba(0,0,0,0.38)"; ctx.shadowBlur = Math.max(2, lw * 1.2);
  ctx.strokeStyle = "rgba(30,37,47,0.78)"; ctx.lineWidth = w + Math.max(1.8, lw * 0.34);
  draw(); ctx.stroke();
  ctx.strokeStyle = silverGrad(ctx, -60, 120); ctx.lineWidth = w;
  draw(); ctx.stroke();
  ctx.restore();
}
function drawManhole(ctx, h, color){
  const r = h*.5, ink = colorOf(color);
  ctx.save();
  ctx.fillStyle = "#c4c7c5";
  ctx.fillRect(-r,-r,h,h);
  ctx.strokeStyle = "#243648"; ctx.lineWidth = Math.max(.65,h*.065);
  ctx.strokeRect(-r,-r,h,h);
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(.8,h*.10);
  ctx.strokeRect(-r*.80,-r*.80,h*.80,h*.80);
  ctx.lineWidth = Math.max(.42,h*.023);
  ctx.beginPath();
  for(let i=-1;i<=1;i++){
    const d=i*r*.32, g=r*.63;
    ctx.moveTo(d,-g); ctx.lineTo(d,g);
    ctx.moveTo(-g,d); ctx.lineTo(g,d);
  }
  ctx.stroke(); ctx.restore();
}
function drawIcon(ctx, k, h, lw, color){
  if(k === "manhole") { drawManhole(ctx,h,color); return; }
  const im = ICON_IMGS[k];
  if(!im) return;
  const w = h * (im.width / im.height);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.38)";
  ctx.shadowBlur = Math.max(2, h * 0.035);
  ctx.shadowOffsetX = h * 0.014;
  ctx.shadowOffsetY = h * 0.014;
  ctx.drawImage(im, -w / 2, -h / 2, w, h);
  ctx.restore();
}
function drawPhotoNumber(ctx, n, imgW, imgH, scale, dx, dy){
  const fs = Math.max(13, imgH * scale * 0.048);
  const pad = fs * 0.38, w = fs * 1.5 + pad, h = fs * 1.5;
  const m = imgW * scale * 0.025;
  const x0 = dx + imgW * scale - w - m, y0 = dy + m, r = h * 0.28;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0); ctx.lineTo(x0 + w - r, y0);
  ctx.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  ctx.lineTo(x0 + w, y0 + h - r);
  ctx.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  ctx.lineTo(x0 + r, y0 + h);
  ctx.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  ctx.lineTo(x0, y0 + r);
  ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
  ctx.closePath();
  ctx.fillStyle = "rgba(16,26,43,0.78)"; ctx.fill();
  ctx.lineWidth = Math.max(1.5, fs * 0.09); ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.font = "900 " + fs + "px Cairo, Tajawal, 'Noto Naskh Arabic', system-ui, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(toAr(n), x0 + w / 2, y0 + h / 2 + fs * 0.04);
  ctx.restore();
}
function drawMarks(ctx, marks, imgW, imgH, scale, dx, dy, opt){
  if(!marks || !marks.length) return;
  const lw = Math.max(2.6, Math.max(imgW, imgH) * scale * 0.0068);
  const X = v => v * imgW * scale + dx, Y = v => v * imgH * scale + dy;
  marks.forEach(m => {
    const col = colorOf(m.c);
    if(m.t === "arrow"){
      const bw = Math.max(5, Math.max(imgW, imgH) * scale * 0.0085) * (m["in"] || 1.5);
      drawPath(ctx, (m.pts || []).map(q => [X(q[0]), Y(q[1])]), col, bw);
    } else if(m.t === "line"){
      if(!m.pts || m.pts.length < 2) return;
      ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.shadowColor = "rgba(255,255,255,0.9)"; ctx.shadowBlur = Math.max(2, lw * 1.5);
      ctx.strokeStyle = col; ctx.lineWidth = lw * 0.85;
      ctx.beginPath(); ctx.moveTo(X(m.pts[0][0]), Y(m.pts[0][1]));
      for(let i = 1; i < m.pts.length; i++) ctx.lineTo(X(m.pts[i][0]), Y(m.pts[i][1]));
      ctx.stroke(); ctx.restore();
    } else if(m.t === "ellipse"){
      const cx = (X(m.x1) + X(m.x2)) / 2, cy = (Y(m.y1) + Y(m.y2)) / 2;
      const rx = Math.abs(X(m.x2) - X(m.x1)) / 2, ry = Math.abs(Y(m.y2) - Y(m.y1)) / 2;
      ctx.save(); ctx.lineJoin = "round";
      ctx.shadowColor = "rgba(255,255,255,0.9)"; ctx.shadowBlur = Math.max(2, lw * 1.5);
      ctx.strokeStyle = col; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if(m.t === "rect"){
      const x1 = X(Math.min(m.x1, m.x2)), y1 = Y(Math.min(m.y1, m.y2));
      const w = Math.abs(X(m.x2) - X(m.x1)), h = Math.abs(Y(m.y2) - Y(m.y1));
      ctx.save(); ctx.lineJoin = "round";
      ctx.shadowColor = "rgba(255,255,255,0.9)"; ctx.shadowBlur = Math.max(2, lw * 1.5);
      ctx.strokeStyle = col; ctx.lineWidth = lw;
      ctx.strokeRect(x1, y1, w, h); ctx.restore();
    } else if(m.t === "text"){
      const fs = Math.max(9, (m.size || 0.05) * imgH * scale);
      ctx.save();
      ctx.font = "800 " + fs + "px Cairo, Tajawal, 'Noto Naskh Arabic', system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
      ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = Math.max(3, fs * 0.22);
      const lines = String(m.s || "").split("\n");
      lines.forEach((ln, i) => {
        const yy = Y(m.y) + (i - (lines.length - 1) / 2) * fs * 1.25;
        ctx.lineWidth = Math.max(2, fs * 0.22);
        ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.strokeText(ln, X(m.x), yy);
        ctx.fillStyle = col; ctx.fillText(ln, X(m.x), yy);
      });
      ctx.restore();
    } else if(m.t === "icon"){
      const hh = Math.max(m.k === "manhole" ? 2 : 8, (m.h || 0.25) * imgH * scale);
      const ww = Math.max(m.k === "manhole" ? 2 : 8, iconW(m) * imgW * scale);
      ctx.save();
      ctx.translate(X(m.x), Y(m.y));
      ctx.rotate(m.a || 0);
      if(Math.abs(ww - hh) > 0.01) ctx.scale(ww / hh, 1);
      drawIcon(ctx, m.k || "ladder", hh, lw, m.c);
      ctx.restore();
    } else if(m.t === "tag"){
      const R = Math.max(7, (m.r || 0.035) * imgH * scale);
      ctx.save();
      ctx.shadowColor = "rgba(255,255,255,0.95)"; ctx.shadowBlur = Math.max(3, R * 0.35);
      ctx.beginPath(); ctx.arc(X(m.x), Y(m.y), R, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(3.5, R * 0.52); ctx.strokeStyle = col; ctx.stroke();
      ctx.restore();
    }
  });
  if(opt && opt.handles && opt.sel >= 0 && marks[opt.sel]){
    const m = marks[opt.sel];
    const pts = handlePoints(m);
    ctx.save();
    pts.forEach(pt => {
      ctx.beginPath(); ctx.arc(X(pt[0]), Y(pt[1]), 9, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = "#1c56a8"; ctx.stroke();
      ctx.beginPath(); ctx.arc(X(pt[0]), Y(pt[1]), 3.2, 0, Math.PI * 2);
      ctx.fillStyle = "#1c56a8"; ctx.fill();
    });
    const bp = bendHandlePoint(m);
    if(bp){
      const bx = X(bp[0]), by = Y(bp[1]);
      ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = "#e08a00"; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 4, by - 4); ctx.lineTo(bx + 4, by - 4); ctx.lineTo(bx + 4, by + 4);
      ctx.strokeStyle = "#e08a00"; ctx.lineWidth = 2.2; ctx.stroke();
    }
    const rh = rotateHandlePoint(m);
    const bb2 = bboxOf(m, imgAspect());
    ctx.beginPath();
    ctx.moveTo(X((bb2.x1 + bb2.x2) / 2), Y(bb2.y1)); ctx.lineTo(X(rh[0]), Y(rh[1]));
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(X(rh[0]), Y(rh[1]), 10, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = "#1c56a8"; ctx.stroke();
    ctx.beginPath(); ctx.arc(X(rh[0]), Y(rh[1]), 4.2, 0.6, Math.PI * 1.7);
    ctx.strokeStyle = "#1c56a8"; ctx.lineWidth = 2; ctx.stroke();
    const sh = sizeHandlePoint(m);
    const sx = X(sh[0]), sy = Y(sh[1]);
    ctx.beginPath(); ctx.arc(sx, sy, 11, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(28,86,168,0.95)"; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = "#fff"; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - 5, sy); ctx.lineTo(sx + 5, sy);
    ctx.moveTo(sx, sy - 5); ctx.lineTo(sx, sy + 5);
    ctx.lineWidth = 2.2; ctx.strokeStyle = "#fff"; ctx.stroke();
    ctx.restore();
  }
}
function handlePoints(m){
  if(m.t === "arrow") return (m.pts || []).slice();
  if(m.t === "rect" || m.t === "ellipse") return [[m.x1, m.y1], [m.x2, m.y1], [m.x2, m.y2], [m.x1, m.y2],
    [(m.x1 + m.x2) / 2, m.y1], [m.x2, (m.y1 + m.y2) / 2], [(m.x1 + m.x2) / 2, m.y2], [m.x1, (m.y1 + m.y2) / 2]];
  if(m.t === "line") return m.pts && m.pts.length ? [m.pts[0], m.pts[m.pts.length - 1]] : [];
  if(m.t === "icon"){
    const w = iconW(m) / 2, h = (m.h || 0.25) / 2;
    return [[m.x, m.y - h], [m.x + w, m.y], [m.x, m.y + h], [m.x - w, m.y]];
  }
  if(m.t === "tag") return [[m.x, m.y]];
  if(m.t === "text") return [[m.x, m.y]];
  return [];
}

function bboxOf(m, imgAspect){
  const ar = imgAspect || 1;
  if(m.t === "arrow"){
    const xs = m.pts.map(q => q[0]), ys = m.pts.map(q => q[1]);
    return {x1:Math.min.apply(null, xs), y1:Math.min.apply(null, ys), x2:Math.max.apply(null, xs), y2:Math.max.apply(null, ys)};
  }
  if(m.t === "rect" || m.t === "ellipse"){
    return {x1:Math.min(m.x1, m.x2), y1:Math.min(m.y1, m.y2), x2:Math.max(m.x1, m.x2), y2:Math.max(m.y1, m.y2)};
  }
  if(m.t === "line"){
    const xs = m.pts.map(p => p[0]), ys = m.pts.map(p => p[1]);
    return {x1:Math.min.apply(null, xs), y1:Math.min.apply(null, ys), x2:Math.max.apply(null, xs), y2:Math.max.apply(null, ys)};
  }
  if(m.t === "text"){
    const fs = m.size || 0.05, len = Math.max(2, String(m.s || "").length);
    const w = len * fs * 0.55 / ar, h = fs * 1.2;
    return {x1:m.x - w / 2, y1:m.y - h / 2, x2:m.x + w / 2, y2:m.y + h / 2};
  }
  if(m.t === "icon"){
    const w = iconW(m) / 2, h = (m.h || 0.25) / 2;
    return {x1:m.x - w, y1:m.y - h, x2:m.x + w, y2:m.y + h};
  }
  if(m.t === "tag"){
    const r = m.r || 0.035;
    return {x1:m.x - r / ar, y1:m.y - r, x2:m.x + r / ar, y2:m.y + r};
  }
  return {x1:0, y1:0, x2:0, y2:0};
}
function imgAspect(){ return ed.img ? (ed.img.height / ed.img.width) : 1; }
/* عرض الأيقونة المحفوظ؛ لو مش موجود (رسومات قديمة) بتبقى مربعة زي الأول */
function iconW(m){
  if(m.w != null && m.w > 0) return m.w;
  const h = m.h || 0.25, ar = imgAspect();
  if(m.k === "manhole") return h * ar;
  const im = ICON_IMGS[m.k || "ladder"];
  return h * ar * (im ? im.width / im.height : 1);
}
function sizeHandlePoint(m){
  const b = bboxOf(m, imgAspect());
  if(m.t === "icon" && m.k === "manhole") return [Math.min(.98,Math.max(.02,m.x+(m.x>.85?-1:1)*Math.max(b.x2-m.x,34/(ed.img.width*ed.view.scale)))), Math.min(.98,Math.max(.02,m.y+(m.y>.85?-1:1)*Math.max(b.y2-m.y,32/(ed.img.height*ed.view.scale))))];
  if(m.t === "icon") return [Math.min(.99, b.x2 + 16 / (ed.img.width * ed.view.scale)), Math.min(.99, b.y2 + 16 / (ed.img.height * ed.view.scale))];
  return [b.x2, b.y2];
}
function bendHandlePoint(m){
  if(!m || m.t !== "arrow" || !m.pts || m.pts.length < 2) return null;
  const n = m.pts.length, lp = m.pts[n - 1], pv = m.pts[n - 2];
  const dx = lp[0] - pv[0], dy = lp[1] - pv[1], len = Math.hypot(dx, dy) || 1;
  const ar = imgAspect();
  return [lp[0] + (dx / len) * 0.05, lp[1] + (dy / len) * 0.05 / ar];
}
function hitBendHandle(e){
  if(ed.sel < 0 || !ed.marks[ed.sel]) return false;
  const bp = bendHandlePoint(ed.marks[ed.sel]);
  if(!bp) return false;
  const p = canvasPt(e), c = ptToCanvas(bp[0], bp[1]);
  return Math.hypot(c.x - p.x, c.y - p.y) < 14;
}
function rotateHandlePoint(m){
  const b = bboxOf(m, imgAspect());
  if(m.t === "icon" && m.k === "manhole") return [m.x, m.y+(m.y<.15?1:-1)*Math.max(m.y-b.y1,34/(ed.img.height*ed.view.scale))];
  return [(b.x1 + b.x2) / 2, b.y1 - 0.05];
}
function scaleMark(m, k, cx, cy){
  k = Math.max(0.2, Math.min(6, k));
  if(m.t === "arrow"){
    m.pts = m.pts.map(q => [cx + (q[0] - cx) * k, cy + (q[1] - cy) * k]);
  } else if(m.t === "rect" || m.t === "ellipse"){
    m.x1 = cx + (m.x1 - cx) * k; m.y1 = cy + (m.y1 - cy) * k;
    m.x2 = cx + (m.x2 - cx) * k; m.y2 = cy + (m.y2 - cy) * k;
  } else if(m.t === "line"){
    m.pts = m.pts.map(p => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]);
  } else if(m.t === "text"){
    m.size = Math.max(0.012, Math.min(0.3, (m.size || 0.05) * k));
  } else if(m.t === "tag"){
    m.r = Math.max(0.012, Math.min(0.25, (m.r || 0.035) * k));
  } else if(m.t === "icon"){
    const w = iconW(m);
    m.h = Math.max(m.k === "manhole" ? (0.007 / imgAspect()) : 0.05, Math.min(1.2, (m.h || 0.25) * k));
    m.w = Math.max(0.007, Math.min(1.5, w * k));
  }
}
function clamp01(v){ return Math.max(0, Math.min(1, v)); }
function clampMark(m){
  if(m.t === "arrow"){
    m.pts = m.pts.map(q => [clamp01(q[0]), clamp01(q[1])]);
  } else if(m.t === "rect" || m.t === "ellipse"){
    m.x1 = clamp01(m.x1); m.y1 = clamp01(m.y1); m.x2 = clamp01(m.x2); m.y2 = clamp01(m.y2);
  } else if(m.t === "line"){
    m.pts = m.pts.map(p => [clamp01(p[0]), clamp01(p[1])]);
  } else if(m.t === "text"){
    m.x = clamp01(m.x); m.y = clamp01(m.y);
  } else {
    m.x = clamp01(m.x); m.y = clamp01(m.y);
    if(m.h) m.h = Math.max(m.k === "manhole" ? (0.007 / imgAspect()) : 0.05, Math.min(1.2, m.h));
    if(m.w) m.w = Math.max(0.007, Math.min(1.5, m.w));
  }
}

function moveMark(m, dxn, dyn){
  if(m.t === "arrow"){ m.pts = m.pts.map(q => [q[0] + dxn, q[1] + dyn]); }
  else if(m.t === "line"){ m.pts = m.pts.map(q => [q[0] + dxn, q[1] + dyn]); }
  else if(m.t === "rect" || m.t === "ellipse"){ m.x1 += dxn; m.y1 += dyn; m.x2 += dxn; m.y2 += dyn; }
  else if(m.t === "line"){ m.pts = m.pts.map(p => [p[0] + dxn, p[1] + dyn]); }
  else { m.x += dxn; m.y += dyn; }
}
function snapEnd(x1, y1, x2, y2){
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  if(len < 1e-6) return {x:x2, y:y2};
  let ang = Math.atan2(dy, dx) * 180 / Math.PI;
  const n45 = Math.round(ang / 45) * 45;
  const diff45 = Math.abs(ang - n45);
  let target = (n45 % 90 !== 0 && diff45 <= 11) ? n45 : Math.round(ang / 90) * 90;
  const r = target * Math.PI / 180;
  return {x:x1 + Math.cos(r) * len, y:y1 + Math.sin(r) * len};
}
async function makeThumb(p, idx){
  try {
    const img = await loadSrc(p.src);
    const w = p.w || img.width, h = p.h || img.height;
    const MAX = 460, sc = Math.min(1, MAX / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * sc)); c.height = Math.max(1, Math.round(h * sc));
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    drawMarks(ctx, p.marks || [], w, h, sc, 0, 0);
    if(idx) drawPhotoNumber(ctx, idx, w, h, sc, 0, 0);
    return c.toDataURL("image/jpeg", 0.62);
  } catch(e){ return p.src; }
}

/* =====================  المحرر  ===================== */
const ptrs = new Map();
const ed = {idx:-1, img:null, marks:[], tool:"arrow", color:"green", pipeSize:1.5, pinch:null,
            view:{scale:1,dx:0,dy:0,w:1,h:1,dpr:1}, drag:null, sel:-1, dirty:false, textAt:null};



function layoutEditor(){
  const stage = $("edStage"), cv = $("edCanvas"), img = ed.img;
  if(!img) return;
  const r = stage.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(1, Math.floor(r.width)), H = Math.max(1, Math.floor(r.height));
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + "px"; cv.style.height = H + "px";
  const scale = Math.min(W / img.width, H / img.height);
  ed.view = {scale:scale, dx:(W - img.width * scale) / 2, dy:(H - img.height * scale) / 2, w:W, h:H, dpr:dpr};
}
function edDraw(){
  const cv = $("edCanvas"), img = ed.img, v = ed.view;
  if(!img) return;
  const ctx = cv.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  ctx.fillStyle = "#0a1220"; ctx.fillRect(0, 0, v.w, v.h);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, v.dx, v.dy, img.width * v.scale, img.height * v.scale);
  const live = ed.marks.concat(ed.drag && ed.drag.preview ? [ed.drag.preview] : []);
  drawMarks(ctx, live, img.width, img.height, v.scale, v.dx, v.dy, {handles:ed.tool === "select", sel:ed.sel});
}
function evtToNorm(e){
  const cv = $("edCanvas"), r = cv.getBoundingClientRect(), v = ed.view, img = ed.img;
  const cx = e.clientX - r.left, cy = e.clientY - r.top;
  return {x:Math.max(0, Math.min(1, (cx - v.dx) / (img.width * v.scale))),
          y:Math.max(0, Math.min(1, (cy - v.dy) / (img.height * v.scale)))};
}
function canvasPt(e){
  const cv = $("edCanvas"), r = cv.getBoundingClientRect();
  return {x:e.clientX - r.left, y:e.clientY - r.top};
}
function ptToCanvas(x, y){
  const v = ed.view, img = ed.img;
  return {x:x * img.width * v.scale + v.dx, y:y * img.height * v.scale + v.dy};
}
function hitRotateHandle(e){
  if(ed.sel < 0 || !ed.marks[ed.sel]) return false;
  const p = canvasPt(e), rp = rotateHandlePoint(ed.marks[ed.sel]);
  const c = ptToCanvas(rp[0], rp[1]);
  return Math.hypot(c.x - p.x, c.y - p.y) < 14;
}
function hitSizeHandle(e){
  if(ed.sel < 0 || !ed.marks[ed.sel]) return false;
  const p = canvasPt(e), sh = sizeHandlePoint(ed.marks[ed.sel]);
  const c = ptToCanvas(sh[0], sh[1]);
  return Math.hypot(c.x - p.x, c.y - p.y) < 14;
}
function hitHandle(e){
  if(ed.sel < 0 || !ed.marks[ed.sel]) return -1;
  const p = canvasPt(e), pts = handlePoints(ed.marks[ed.sel]);
  for(let i = 0; i < pts.length; i++){
    const c = ptToCanvas(pts[i][0], pts[i][1]);
    if(Math.hypot(c.x - p.x, c.y - p.y) < 13) return i;
  }
  return -1;
}
// Hit the visible geometry in CSS pixels, with a small touch margin.
const iconMasks = new WeakMap();
function hitIcon(m, p, center, imageHeight){
  if(m.k === "manhole"){
    const dx=p.x-center.x, dy=p.y-center.y, a=-(m.a || 0);
    const r=Math.max(2,(m.h || .25)*imageHeight)/2+5;
    return Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<=r && Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<=r;
  }
  const im = ICON_IMGS[m.k || "ladder"];
  if(!im) return false;
  const h = Math.max(8, (m.h || 0.25) * imageHeight), w = Math.max(8, iconW(m) * (ed.img ? ed.img.width : 1));
  const a = -(m.a || 0), x = p.x - center.x, y = p.y - center.y;
  const u = x * Math.cos(a) - y * Math.sin(a) + w / 2;
  const v = x * Math.sin(a) + y * Math.cos(a) + h / 2;
  if(u < -4 || v < -4 || u > w + 4 || v > h + 4) return false;
  let mask = iconMasks.get(im);
  if(!mask){
    const cv = document.createElement("canvas");
    cv.width = im.width; cv.height = im.height;
    const ctx = cv.getContext("2d", {willReadFrequently:true});
    ctx.drawImage(im, 0, 0);
    mask = ctx.getImageData(0, 0, cv.width, cv.height).data;
    iconMasks.set(im, mask);
  }
  for(let dy = -4; dy <= 4; dy += 2){
    for(let dx = -4; dx <= 4; dx += 2){
      if(dx * dx + dy * dy > 16) continue;
      const ix = Math.floor((u + dx) * im.width / w), iy = Math.floor((v + dy) * im.height / h);
      if(ix >= 0 && iy >= 0 && ix < im.width && iy < im.height && mask[(iy * im.width + ix) * 4 + 3] >= 48) return true;
    }
  }
  return false;
}
function hitMark(e){
  const p = canvasPt(e), img = ed.img, sc = ed.view.scale;
  const ctx = $("edCanvas").getContext("2d"), ih = img.height * sc;
  const lw = Math.max(2.6, Math.max(img.width, img.height) * sc * 0.0068);
  const pad = e.pointerType === "touch" ? 5 : 3;
  const pt = (x, y) => ptToCanvas(x, y);
  const onStroke = (path, w, cap = "round") => {
    ctx.lineWidth = w + 2 * pad; ctx.lineCap = cap;
    return ctx.isPointInStroke(path, p.x, p.y);
  };
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.lineJoin = "round";
  try {
    for(let i = ed.marks.length - 1; i >= 0; i--){
      const m = ed.marks[i], path = new Path2D();
      if((m.t === "arrow" || m.t === "line") && m.pts && m.pts.length >= 2){
        const q = m.pts.map(([x, y]) => { const t = pt(x, y); return [t.x, t.y]; });
        if(m.t === "line"){
          path.moveTo(...q[0]); q.slice(1).forEach(a => path.lineTo(...a));
          if(onStroke(path, lw * 0.85)) return i;
        } else {
          const bw = Math.max(5, Math.max(img.width, img.height) * sc * 0.0085) * (m["in"] || 1.5);
          const [x,y] = q[q.length-1], [px,py] = q[q.length-2];
          const len = Math.hypot(x-px,y-py) || 1, ux = (x-px)/len, uy = (y-py)/len;
          const head = Math.max(bw * 1.5, Math.min(bw * 2.4, len * 0.35));
          roundPath(path, q.slice(0,-1).concat([[x-ux*head*.72,y-uy*head*.72]]), bw * 1.25);
          if(onStroke(path, bw + Math.max(3, bw * 0.24))) return i;
          const tip = new Path2D(), bx = x-ux*head, by = y-uy*head, hw = bw*1.02;
          tip.moveTo(x,y); tip.lineTo(bx-uy*hw,by+ux*hw); tip.lineTo(bx+uy*hw,by-ux*hw); tip.closePath();
          if(ctx.isPointInPath(tip,p.x,p.y) || onStroke(tip, Math.max(1,bw*.09))) return i;
        }
      } else if(m.t === "rect" || m.t === "ellipse"){
        const a = pt(m.x1,m.y1), b = pt(m.x2,m.y2), w = Math.abs(b.x-a.x), h = Math.abs(b.y-a.y);
        if(m.t === "rect") path.rect(Math.min(a.x,b.x),Math.min(a.y,b.y),w,h);
        else path.ellipse((a.x+b.x)/2,(a.y+b.y)/2,Math.max(1,w/2),Math.max(1,h/2),0,0,2*Math.PI);
        if(onStroke(path,lw)) return i;
      } else if(m.t === "tag"){
        const c = pt(m.x,m.y), r = Math.max(7,(m.r || 0.035)*ih);
        path.arc(c.x,c.y,r,0,2*Math.PI);
        if(onStroke(path,Math.max(3.5,r*.52))) return i;
      } else if(m.t === "icon"){
        if(hitIcon(m,p,pt(m.x,m.y),ih)) return i;
      } else if(m.t === "text"){
        const c = pt(m.x,m.y), fs = Math.max(9,(m.size || 0.05)*ih), lines = String(m.s || "").split("\n");
        ctx.font = "800 " + fs + "px Cairo, Tajawal, 'Noto Naskh Arabic', system-ui, sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        if(lines.some((line,j) => {
          if(!line.trim()) return false;
          const t = ctx.measureText(line), y = c.y+(j-(lines.length-1)/2)*fs*1.25;
          return p.x >= c.x-t.actualBoundingBoxLeft-pad && p.x <= c.x+t.actualBoundingBoxRight+pad &&
                 p.y >= y-t.actualBoundingBoxAscent-pad && p.y <= y+t.actualBoundingBoxDescent+pad;
        })) return i;
      }
    }
    return -1;
  } finally { ctx.restore(); }
}
function setToolUI(){
  document.querySelectorAll(".ed-tools .tool[data-tool]").forEach(b => {
    const t = b.getAttribute("data-tool");
    const c = b.getAttribute("data-color");
    const on = (ed.tool === t) && (!c || c === ed.color || (t === "arrow" && ed.color !== "green" && ed.color !== "blue" && c === ed.routeShortcut));
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  const selMark = ed.sel >= 0 ? ed.marks[ed.sel] : null;
  const manhole = ed.tool === "select" && selMark?.t === "icon" && selMark.k === "manhole";
  const showColors = ed.tool !== "select" || manhole;
  $("edColors").classList.toggle("hidden", !showColors);
  const showWidth = (ed.tool === "arrow") || !!(selMark && selMark.t === "arrow");
  $("edWidth").classList.toggle("hidden", !showWidth);
  const curS = (selMark && selMark.t === "arrow" && selMark["in"]) ? selMark["in"] : ed.pipeSize;
  document.querySelectorAll("#edWidth .chip-w").forEach(ch => {
    ch.classList.toggle("on", Math.abs(parseFloat(ch.getAttribute("data-s")) - curS) < 0.01);
  });
  document.querySelectorAll("#edColors .chip").forEach(ch => {
    const c = ch.getAttribute("data-c"), on = c === (manhole ? selMark.c : ed.color);
    ch.style.setProperty("--chip-color", colorOf(c));
    ch.classList.toggle("on", on); ch.setAttribute("aria-pressed", String(on));
  });
}

function askText(at){
  ed.textAt = at;
  $("txtInput").value = "";
  $("txtDlg").classList.remove("hidden");
  setTimeout(() => { try { $("txtInput").focus(); } catch(e){} }, 120);
}
function bindEditor(){
  const cv = $("edCanvas");
  cv.addEventListener("pointerdown", e => {
    if(!ed.img) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch(err){}
    if(ed.tool !== "select" && ptrs.size > 0) return;
    if(ptrs.size >= 2) return;
    ptrs.set(e.pointerId, canvasPt(e));
    if(ptrs.size === 2){
      const arr = Array.from(ptrs.values());
      const mi = ed.sel;
      if(mi >= 0 && ed.marks[mi]){
        ed.sel = mi;
        const m = ed.marks[mi], b = bboxOf(m, imgAspect());
        ed.pinch = {d0:Math.max(16, Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y)),
                    orig:clone(m), cx:(b.x1 + b.x2) / 2, cy:(b.y1 + b.y2) / 2};
        ed.drag = null; edDraw();
      }
      return;
    }
    if(ed.tool === "select"){
      if(hitBendHandle(e)){
        const m = ed.marks[ed.sel];
        const lp = m.pts[m.pts.length - 1];
        ed.drag = {mode:"bend", id:e.pointerId, mark:m, x1:lp[0], y1:lp[1], x2:lp[0], y2:lp[1], preview:null};
        edDraw(); return;
      }
      if(hitRotateHandle(e)){
        const m = ed.marks[ed.sel], b = bboxOf(m, imgAspect());
        const cc = ptToCanvas((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2), cp = canvasPt(e);
        ed.drag = {mode:"rotate", id:e.pointerId, mark:m, cx:(b.x1 + b.x2) / 2, cy:(b.y1 + b.y2) / 2,
                   a0:Math.atan2(cp.y - cc.y, cp.x - cc.x), ma0:m.a || 0};
        edDraw(); return;
      }
      if(hitSizeHandle(e)){
        const m = ed.marks[ed.sel], b = bboxOf(m, imgAspect());
        const c = ptToCanvas((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2), p0 = canvasPt(e);
        ed.drag = {mode:"scale", id:e.pointerId, mark:m, orig:clone(m),
                   cx:(b.x1 + b.x2) / 2, cy:(b.y1 + b.y2) / 2,
                   d0:Math.max(12, Math.hypot(p0.x - c.x, p0.y - c.y))};
        edDraw(); return;
      }
      const h = hitHandle(e);
      if(h >= 0 && ed.sel >= 0){
        ed.drag = {mode:"handle", h:h, id:e.pointerId, mark:ed.marks[ed.sel], start:evtToNorm(e)};
        edDraw(); return;
      }
      const hit = hitMark(e);
      ed.sel = hit;
      ed.drag = hit >= 0 ? {mode:"move", id:e.pointerId, mark:ed.marks[hit], last:evtToNorm(e)} : null;
      if(hit < 0) setToolUI();
      edDraw(); return;
    }
    const p = evtToNorm(e);
    if(ed.tool === "text"){ askText(p); return; }
    if(ed.tool === "arrow"){
      ed.drag = {mode:"arrow", id:e.pointerId, x1:p.x, y1:p.y, x2:p.x, y2:p.y, preview:null};
    } else if(ed.tool === "rect"){
      ed.drag = {mode:"rect", id:e.pointerId, x1:p.x, y1:p.y, x2:p.x, y2:p.y, preview:null};
    } else if(ed.tool === "ellipse"){
      ed.drag = {mode:"ellipse", id:e.pointerId, x1:p.x, y1:p.y, x2:p.x, y2:p.y, preview:null};
    } else if(ed.tool === "line"){
      ed.drag = {mode:"line", id:e.pointerId, pts:[[p.x, p.y]], preview:null};
    }
    edDraw();
  });
  cv.addEventListener("pointermove", e => {
    if(ptrs.has(e.pointerId) || ed.pinch) ptrs.set(e.pointerId, canvasPt(e));
    if(ed.pinch && ptrs.size >= 2){
      e.preventDefault();
      const arr = Array.from(ptrs.values()).slice(-2);
      const k = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y) / ed.pinch.d0;
      const m = ed.marks[ed.sel];
      if(m){
        ["x1","y1","x2","y2","x","y","size","h","w","r","pts"].forEach(kk => { if(ed.pinch.orig[kk] !== undefined) m[kk] = clone(ed.pinch.orig[kk]); });
        scaleMark(m, k, ed.pinch.cx, ed.pinch.cy);
        clampMark(m); ed.dirty = true; edDraw();
      }
      return;
    }
    const d = ed.drag;
    if(!d || d.id !== e.pointerId) return;
    e.preventDefault();
    const p = evtToNorm(e);
    if(d.mode === "rotate"){
      const cp = canvasPt(e), cc = ptToCanvas(d.cx, d.cy);
      d.mark.a = d.ma0 + (Math.atan2(cp.y - cc.y, cp.x - cc.x) - d.a0);
      ed.dirty = true; edDraw(); return;
    }
    if(d.mode === "scale"){
      const cp = canvasPt(e), cc = ptToCanvas(d.cx, d.cy);
      const k = Math.hypot(cp.x - cc.x, cp.y - cc.y) / d.d0;
      const m = d.mark;
      ["x1","y1","x2","y2","x","y","size","h","w","r","pts"].forEach(kk => { if(d.orig[kk] !== undefined) m[kk] = clone(d.orig[kk]); });
      scaleMark(m, k, d.cx, d.cy);
      clampMark(m); ed.dirty = true; edDraw(); return;
    }
    if(d.mode === "handle"){
      const m = d.mark;
      if(m.t === "arrow"){
        if(d.h === 0 && m.pts.length > 1){
          const nb = m.pts[1];
          const s = snapEnd(nb[0], nb[1], p.x, p.y);
          m.pts[0] = [s.x, s.y];
        } else if(d.h === m.pts.length - 1 && m.pts.length > 1){
          const pv = m.pts[m.pts.length - 2];
          const s = snapEnd(pv[0], pv[1], p.x, p.y);
          m.pts[m.pts.length - 1] = [s.x, s.y];
        } else {
          m.pts[d.h] = [p.x, p.y];
        }
      } else if(m.t === "rect"){
        if(d.h === 0){ m.x1 = p.x; m.y1 = p.y; } else if(d.h === 2){ m.x2 = p.x; m.y2 = p.y; }
        else if(d.h === 1){ m.x2 = p.x; m.y1 = p.y; } else if(d.h === 3){ m.x1 = p.x; m.y2 = p.y; }
        else if(d.h === 4){ m.y1 = p.y; } else if(d.h === 5){ m.x2 = p.x; }
        else if(d.h === 6){ m.y2 = p.y; } else { m.x1 = p.x; }
      } else if(m.t === "line"){
        m.pts[d.h === 0 ? 0 : m.pts.length - 1] = [p.x, p.y];
      } else if(m.t === "ellipse"){
        if(d.h === 4){ m.y1 = p.y; } else if(d.h === 5){ m.x2 = p.x; }
        else if(d.h === 6){ m.y2 = p.y; } else if(d.h === 7){ m.x1 = p.x; }
        else {
          if(d.h === 0 || d.h === 3) m.x1 = p.x; else m.x2 = p.x;
          if(d.h === 0 || d.h === 1) m.y1 = p.y; else m.y2 = p.y;
        }
      } else if(m.t === "icon"){
        const w = iconW(m), h = m.h || 0.25;
        /* تثبيت المقاسين الأول: الشد من حرف واحد يغيّر اتجاه واحد بس */
        m.w = w; m.h = h;
        const minPx = 12;
        const minH = Math.max(m.k === "manhole" ? (0.007 / imgAspect()) : 0.02, minPx / (ed.img.height * ed.view.scale));
        const minW = Math.max(m.k === "manhole" ? (0.007 / imgAspect()) : 0.02, minPx / (ed.img.width * ed.view.scale));
        if(d.h === 0){
          const bot = m.y + h / 2, nh = Math.max(minH, bot - p.y);
          m.h = Math.min(1.2, nh); m.y = bot - m.h / 2;
        } else if(d.h === 2){
          const top = m.y - h / 2, nh = Math.max(minH, p.y - top);
          m.h = Math.min(1.2, nh); m.y = top + m.h / 2;
        } else if(d.h === 1){
          const left = m.x - w / 2, nw = Math.max(minW, p.x - left);
          m.w = Math.min(1.5, nw); m.x = left + m.w / 2;
        } else {
          const right = m.x + w / 2, nw = Math.max(minW, right - p.x);
          m.w = Math.min(1.5, nw); m.x = right - m.w / 2;
        }
      } else { m.x = p.x; m.y = p.y; }
      clampMark(m); ed.dirty = true; edDraw(); return;
    }
    if(d.mode === "move"){
      moveMark(d.mark, p.x - d.last.x, p.y - d.last.y);
      clampMark(d.mark);
      d.last = p; ed.dirty = true; edDraw(); return;
    }
    if(d.mode === "bend"){
      d.x2 = p.x; d.y2 = p.y;
      d.preview = {t:"arrow", c:d.mark.c, pts:d.mark.pts.concat([[p.x, p.y]]), "in":d.mark["in"] || 1.5};
    } else if(d.mode === "arrow"){
      d.x2 = p.x; d.y2 = p.y;
      d.preview = {t:"arrow", c:ed.color, pts:[[d.x1, d.y1], [p.x, p.y]], "in":ed.pipeSize};
    } else if(d.mode === "rect"){
      d.x2 = p.x; d.y2 = p.y;
      d.preview = {t:"rect", c:ed.color, x1:d.x1, y1:d.y1, x2:d.x2, y2:d.y2};
    } else if(d.mode === "ellipse"){
      d.x2 = p.x; d.y2 = p.y;
      d.preview = {t:"ellipse", c:ed.color, x1:d.x1, y1:d.y1, x2:d.x2, y2:d.y2};
    } else if(d.mode === "line"){
      const last = d.pts[d.pts.length - 1];
      if(Math.hypot(p.x - last[0], p.y - last[1]) > 0.004) d.pts.push([p.x, p.y]);
      d.preview = {t:"line", c:ed.color, pts:d.pts};
    }
    edDraw();
  });
  const finish = e => {
    ptrs.delete(e.pointerId);
    if(ptrs.size < 2) ed.pinch = null;
    const d = ed.drag;
    if(!d || d.id !== e.pointerId) return;
    ed.drag = null;
    if(d.mode === "arrow" && d.preview && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) > 0.01){
      const s = snapEnd(d.x1, d.y1, d.x2, d.y2);
      ed.marks.push({t:"arrow", c:ed.color, pts:[[d.x1, d.y1], [s.x, s.y]], "in":ed.pipeSize});
      ed.dirty = true;
    } else if(d.mode === "bend" && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) > 0.01){
      const s = snapEnd(d.x1, d.y1, d.x2, d.y2);
      d.mark.pts = d.mark.pts.concat([[s.x, s.y]]);
      ed.sel = ed.marks.indexOf(d.mark); ed.dirty = true;
      toast("اتعمل كسر — الماسورة بقت متصلة");
    } else if(d.mode === "rect" && d.preview && Math.abs(d.x2 - d.x1) > 0.02 && Math.abs(d.y2 - d.y1) > 0.02){
      ed.marks.push({t:"rect", c:ed.color, x1:d.x1, y1:d.y1, x2:d.x2, y2:d.y2});
      ed.dirty = true;
    } else if(d.mode === "ellipse" && d.preview && Math.abs(d.x2 - d.x1) > 0.02 && Math.abs(d.y2 - d.y1) > 0.02){
      ed.marks.push({t:"ellipse", c:ed.color, x1:d.x1, y1:d.y1, x2:d.x2, y2:d.y2});
      ed.dirty = true;
    } else if(d.mode === "line" && d.pts && d.pts.length > 2){
      ed.marks.push({t:"line", c:ed.color, pts:d.pts});
      ed.dirty = true;
    } else if(d.mode === "handle" || d.mode === "move"){
      setToolUI();
    }
    edDraw();
  };
  cv.addEventListener("pointerup", finish);
  cv.addEventListener("pointercancel", () => { ed.drag = null; ed.pinch = null; ptrs.clear(); edDraw(); });

  document.querySelectorAll(".ed-tools .tool[data-tool]").forEach(b => {
    b.addEventListener("click", () => {
      ed.drag = null; ed.pinch = null; ptrs.clear();
      ed.tool = b.getAttribute("data-tool");
      const c = b.getAttribute("data-color");
      if(c) { ed.color = c; if(ed.tool === "arrow") ed.routeShortcut = c; }
      ed.sel = -1;
      setToolUI(); edDraw();
    });
  });
  document.querySelectorAll("#edColors .chip").forEach(ch => {
    ch.addEventListener("click", () => {
      const c = ch.getAttribute("data-c"), mark = ed.marks[ed.sel];
      if(ed.tool === "select" && mark?.t === "icon" && mark.k === "manhole"){
        mark.c = c; ed.dirty = true; edDraw();
      } else { ed.color = c; }
      setToolUI();
    });
  });
  document.querySelectorAll("#edWidth .chip-w").forEach(ch => {
    ch.addEventListener("click", () => {
      ed.pipeSize = parseFloat(ch.getAttribute("data-s"));
      const sm = ed.sel >= 0 ? ed.marks[ed.sel] : null;
      if(sm && sm.t === "arrow"){ sm["in"] = ed.pipeSize; ed.dirty = true; edDraw(); }
      setToolUI();
    });
  });
  $("txtOk").addEventListener("click", () => {
    const v = $("txtInput").value.trim();
    $("txtDlg").classList.add("hidden");
    if(v && ed.textAt){
      ed.marks.push({t:"text", c:ed.color, x:ed.textAt.x, y:ed.textAt.y, s:v, size:0.045});
      ed.dirty = true; edDraw();
    }
    ed.textAt = null;
  });
  $("txtCancel").addEventListener("click", () => { $("txtDlg").classList.add("hidden"); ed.textAt = null; });
  $("edUndo").addEventListener("click", () => {
    if(!ed.marks.length){ toast("مفيش حاجة تترجع"); return; }
    ed.marks.pop(); ed.sel = -1; ed.dirty = true; setToolUI(); edDraw(); toast("تم التراجع");
  });
  $("edClear").addEventListener("click", () => {
    if(!ed.marks.length){ toast("مفيش حاجة تتمسح"); return; }
    const i = ed.sel >= 0 ? ed.sel : ed.marks.length - 1;
    ed.marks.splice(i, 1);
    ed.sel = -1; ed.dirty = true; setToolUI(); edDraw();
    toast("تم مسح العنصر");
  });
  $("edClearAll").addEventListener("click", () => {
    if(!ed.marks.length){ toast("مفيش حاجة تتمسح"); return; }
    if(!confirm("تمسح كل الرسم اللي على الصورة (" + toAr(ed.marks.length) + " عنصر)؟")) return;
    ed.marks = []; ed.sel = -1; ed.dirty = true; setToolUI(); edDraw();
    toast("تم مسح كل الرسم");
  });
  $("edIconsBtn").addEventListener("click", openIconSheet);
  $("iconClose").addEventListener("click", () => $("iconSheet").classList.add("hidden"));
  $("iconSheet").addEventListener("click", e => { if(e.target === $("iconSheet")) $("iconSheet").classList.add("hidden"); });
  $("edSave").addEventListener("click", saveEditorNew);
  $("edPrev").addEventListener("click", () => stepPhoto(-1));
  $("edNext").addEventListener("click", () => stepPhoto(1));
  $("edCancel").addEventListener("click", () => {
    if(ed.busy) return;
    if((batch || ed.dirty) && !confirm(batch ? "تلغي إضافة الصور اللي اخترتها؟" : "تقفل من غير حفظ التعديل؟")) return;
    closeEditorNew();
  });
}

/* =====================  مكتبة الأيقونات  ===================== */
const ICON_LIST = [
  {k:"ladder", t:"سلم"},
  {k:"fence",  t:"سور"},
  {k:"pole",   t:"بولة"},
  {k:"manhole", t:"منهول"}
];
function openIconSheet(){
  const g = $("iconGrid");
  g.innerHTML = "";
  ICON_LIST.forEach(it => {
    const card = document.createElement("button");
    card.type = "button"; card.className = "ic-card";
    const cv = document.createElement("canvas");
    const S = 168; cv.width = S; cv.height = S;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#eef2f7"; ctx.fillRect(0, 0, S, S);
    const im = ICON_IMGS[it.k];
    if(it.k === "manhole"){
      ctx.translate(S/2,S/2); drawManhole(ctx,S*.72,ed.color);
    } else if(im){
      const hh = S * 0.72, ww = hh * (im.width / im.height);
      ctx.drawImage(im, (S - ww) / 2, (S - hh) / 2, ww, hh);
    } else {
      ctx.fillStyle = "#9aa6b8"; ctx.font = "700 14px system-ui"; ctx.textAlign = "center";
      ctx.fillText("...", S / 2, S / 2);
    }
    const lab = document.createElement("span"); lab.textContent = it.t;
    card.appendChild(cv); card.appendChild(lab);
    card.addEventListener("click", () => {
      ed.marks.push({t:"icon", k:it.k, x:0.5, y:0.5, h:it.k === "manhole" ? 0.02 / imgAspect() : 0.26, a:0, ...(it.k === "manhole" ? {c:ed.color} : {})});
      ed.drag = null; ed.pinch = null; ptrs.clear();
      ed.tool = "select"; ed.sel = ed.marks.length - 1; ed.dirty = true;
      setToolUI();
      $("iconSheet").classList.add("hidden");
      edDraw(); toast("اتحطت — اسحبها أو كبّرها أو لفّها");
    });
    g.appendChild(card);
  });
  $("iconSheet").classList.remove("hidden");
}


  let _cb = null, _cancel = null, batch = null;
  function paintNav(){
    $("edNav").classList.toggle("hidden", !batch || batch.items.length < 2);
    $("edPosition").textContent = batch ? "صورة " + toAr(batch.i+1) + " من " + toAr(batch.items.length) : "";
    $("edPrev").disabled = ed.busy || !batch || batch.i === 0;
    $("edNext").disabled = ed.busy || !batch || batch.i === batch.items.length-1;
    $("edSave").disabled = !!ed.busy || !ed.img;
  }
  async function loadEditorPhoto(item){
    ed.busy = true; ed.img = null; ed.drag = null; ed.pinch = null;
    ed.sel = -1; ed.dirty = false; ptrs.clear();
    ed.tool = "arrow"; ed.color = "green"; ed.routeShortcut = "green";
    ed.marks = clone(item.marks || []);
    $("edCanvas").style.visibility = "hidden";
    setToolUI(); paintNav();
    try {
      ed.img = await loadSrc(item.src);
      $("edCanvas").style.visibility = "";
      layoutEditor(); edDraw();
      return true;
    } catch(e){ toast("الصورة مااتفتحتش"); return false; }
    finally { ed.busy = false; paintNav(); }
  }
  function editorStart(){
    ensureDom();
    $("edTitle").textContent = "رسم على الصورة";
    $("editor").classList.remove("hidden");
  }
  async function openEditor(src, marks, onSave){
    if(window.ServefyEditor.isOpen()) return;
    _cb = onSave || null; _cancel = null; batch = null;
    editorStart();
    if(!await loadEditorPhoto({src, marks})) closeEditorNew();
  }
  async function openBatch(photos, onDone, onCancel){
    if(!photos.length || window.ServefyEditor.isOpen()) return false;
    batch = { i:0, items:photos.map(p => ({src:p.src, marks:[], dirty:false})), photos };
    _cb = onDone; _cancel = onCancel;
    editorStart();
    if(!await loadEditorPhoto(batch.items[0])) { closeEditorNew(); return false; }
    return true;
  }
  function storeBatchPhoto(){
    const item = batch.items[batch.i];
    item.marks = clone(ed.marks); item.dirty = item.dirty || ed.dirty;
  }
  async function stepPhoto(delta){
    if(ed.busy || !batch || ed.drag || ed.pinch) return;
    const from = batch.i, next = from + delta;
    if(next < 0 || next >= batch.items.length) return;
    storeBatchPhoto(); batch.i = next;
    if(!await loadEditorPhoto(batch.items[next])){
      batch.i = from;
      if(!await loadEditorPhoto(batch.items[from])) closeEditorNew();
    }
  }
  function flattenPhoto(img, marks){
    const outW = Math.max(img.width || 0, 600);
    const outH = Math.round(outW * (img.height / img.width));
    const c = document.createElement("canvas");
    c.width = outW; c.height = outH;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(img, 0, 0, outW, outH);
    drawMarks(ctx, marks, outW, outH, 1, 0, 0);
    return c.toDataURL("image/jpeg", 0.78);
  }
  async function saveEditorNew(){
    if(!ed.img || ed.busy || ed.drag || ed.pinch) return;
    const done = _cb;
    ed.busy = true; paintNav();
    try {
      let out;
      if(batch){
        storeBatchPhoto();
        out = [];
        for(let i = 0; i < batch.items.length; i++){
          const item = batch.items[i], original = batch.photos[i];
          if(!item.dirty || !item.marks.length) { out.push(original); continue; }
          const im = i === batch.i ? ed.img : await loadSrc(item.src);
          out.push({...original, src:flattenPhoto(im,item.marks), baseSrc:item.src, marks:item.marks, edited:1});
        }
      } else {
        out = {src:ed.dirty ? flattenPhoto(ed.img,ed.marks) : null, marks:clone(ed.marks)};
      }
      if(done) await done(out);
      closeEditorNew(true);
    } catch(e){ toast("مش قادر أحفظ الصور، جرّب تاني"); }
    finally { ed.busy = false; paintNav(); }
  }
  function closeEditorNew(saved){
    const cancel = _cancel;
    const el = $("editor"); if(el) el.classList.add("hidden");
    ed.drag = null; ed.pinch = null; ed.sel = -1; ptrs.clear();
    batch = null; _cb = null; _cancel = null;
    if(!saved && cancel) cancel();
  }
  window.__edClient = (nx, ny) => {
    try {
      const q = ptToCanvas(nx, ny);
      const r = document.getElementById('edCanvas').getBoundingClientRect();
      return { x: r.left + q.x, y: r.top + q.y };
    } catch (e) { return null; }
  };
  window.__edLastArrow = () => {
    try {
      for (let i = ed.marks.length - 1; i >= 0; i--) {
        const m = ed.marks[i];
        if (m.t === 'arrow' && m.pts && m.pts.length) return m.pts[m.pts.length - 1];
      }
    } catch (e) { /* تجاهل */ }
    return null;
  };
  window.__edTool = () => (typeof ed !== 'undefined' ? (ed.tool + '|' + ed.color + '|' + ed.pipeSize) : 'x');
  window.__edMarks = () => (typeof ed !== 'undefined' ? ed.marks.length : -1);
  window.__edMarksInfo = () => (typeof ed !== 'undefined' ? ed.marks.map((m) => ({ t: m.t, pts: (m.pts || []).length })) : []);
  window.ServefyEditor = {
    open: openEditor,
    openBatch,
    isOpen: () => !!(document.getElementById('editor') && !document.getElementById('editor').classList.contains('hidden')),
  };

})();
