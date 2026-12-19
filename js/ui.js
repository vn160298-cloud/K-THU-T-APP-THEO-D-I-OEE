// Thành phần giao diện dùng chung: toast, sheet, ô chọn có tìm kiếm, lịch chọn ngày
import { esc, icon, fmtDate, today, parseISO, toISO, pad, DOW, MONTHS, noAccent, addDays, monthStart, monthEnd, toInt, toNum, numInput } from './lib.js';

export const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- Toast ----------
// v1.19: in / PDF — ô nhập trong bảng co vừa khung (.dg-fit) bị cắt chữ dài; trước khi in chép giá trị ra thẻ chữ xuống dòng được (.pv)
if (typeof window !== 'undefined') {
  window.addEventListener('beforeprint', () => {
    document.querySelectorAll('.dg-fit input.nn-input').forEach((i) => {
      let p = i.nextElementSibling;
      if (!p || !p.classList.contains('pv')) { p = document.createElement('span'); p.className = 'pv'; i.after(p); }
      p.textContent = i.type === 'date' && i.value ? i.value.split('-').reverse().join('/') : i.value;
    });
  });
}
export function toast(text, tone = 'success', title = '') {
  const ic = { success: 'pass', warning: 'warn', danger: 'fail', info: 'info' }[tone];
  const n = el(`<div class="nn-alert nn-alert-${tone}" role="${tone === 'danger' ? 'alert' : 'status'}">
    <span class="nn-alert-icon nn-tone-${tone}">${icon(ic, 20)}</span>
    <div class="nn-alert-body">${title ? `<div class="nn-alert-title">${esc(title)}</div>` : ''}<div class="nn-alert-text">${esc(text)}</div></div></div>`);
  $('#toasts').append(n);
  setTimeout(() => n.remove(), tone === 'danger' ? 7000 : 3500);
}

// ---------- Sheet (hộp thoại trượt lên trên điện thoại) ----------
export function openSheet({ title, body, foot, onClose, wide }) {
  const back = el(`<div class="sheet-back"><div class="sheet" role="dialog" aria-modal="true" ${wide ? 'style="max-width:900px"' : ''}>
    <div class="sheet-head"><div class="t-h3">${esc(title)}</div>
    <button class="nn-btn nn-btn-ghost nn-btn-sm" data-x aria-label="Đóng">${icon('x', 18)}</button></div>
    <div class="sheet-body"></div>${foot ? '<div class="sheet-foot"></div>' : ''}</div></div>`);
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  $('[data-x]', back).onclick = close;
  document.addEventListener('keydown', onKey);
  const b = $('.sheet-body', back);
  typeof body === 'string' ? (b.innerHTML = body) : b.append(body);
  if (foot) { const f = $('.sheet-foot', back); typeof foot === 'string' ? (f.innerHTML = foot) : f.append(...[].concat(foot)); }
  document.body.append(back);
  return { el: back, body: b, close };
}

export function confirmBox(text, { ok = 'Xác nhận', danger = false, title = 'Xác nhận' } = {}) {
  return new Promise((res) => {
    let done = false;
    const okB = el(`<button class="nn-btn ${danger ? 'nn-btn-danger' : 'nn-btn-primary'} nn-btn-lg">${esc(ok)}</button>`);
    const noB = el('<button class="nn-btn nn-btn-secondary nn-btn-lg">Hủy</button>');
    const s = openSheet({ title, body: `<p>${esc(text)}</p>`, foot: [noB, okB], onClose: () => { if (!done) res(false); } });
    okB.onclick = () => { done = true; s.close(); res(true); };
    noB.onclick = () => { done = true; s.close(); res(false); };
  });
}

// ---------- Ô nhập ----------
let fid = 0;
const nextId = () => `f${++fid}`;
const wrapField = (label, inner, { req, msg, span, cls = '' } = {}) => {
  const id = nextId();
  const f = el(`<div class="nn-field ${span ? 'span-2' : ''} ${cls}">
    <label class="nn-label ${req ? 'req' : ''}" for="${id}">${esc(label)}</label>${inner.replace('__ID__', id)}
    ${msg ? `<div class="nn-field-msg">${msg}</div>` : '<div class="nn-field-msg" hidden></div>'}</div>`);
  return f;
};
export const setFieldError = (f, text) => {
  const m = $('.nn-field-msg', f);
  f.classList.toggle('nn-field-error', !!text);
  if (text) { m.hidden = false; m.innerHTML = `${icon('fail', 14)}${esc(text)}`; } else if (!m.dataset.keep) { m.hidden = true; m.innerHTML = ''; }
};

/**
 * num: 'int' -> số nguyên, tự thêm dấu chấm hàng nghìn khi gõ (12450 -> 12.450);
 *      'dec' -> số thập phân, định dạng khi rời ô (1234,5 -> 1.234,5). onInput vẫn nhận chuỗi; đọc bằng toInt / toNum.
 */
export function inputField({ label, value = '', type = 'text', unit, inputmode, placeholder = '', req, msg, span, readonly, onInput, size = 'lg', attrs = '', num }) {
  if (num) { inputmode = num === 'int' ? 'numeric' : 'decimal'; value = typeof value === 'number' ? numInput(value) : value; }
  const f = wrapField(label, `<div class="nn-input-wrap nn-input-${size} ${readonly ? 'auto-fill' : ''}">
    <input id="__ID__" class="nn-input" type="${type}" ${inputmode ? `inputmode="${inputmode}"` : ''} value="${esc(value)}" placeholder="${esc(placeholder)}" ${readonly ? 'readonly' : ''} ${attrs}>
    ${unit ? `<span class="nn-input-unit">${esc(unit)}</span>` : ''}</div>`, { req, msg, span });
  const inp = $('input', f);
  if (num) bindNum(inp, num);
  if (onInput) inp.addEventListener('input', () => onInput(inp.value, f));
  f.input = inp;
  return f;
}

/**
 * v1.4: Ô chọn giờ kiểu 24 tiếng (không SA/CH): 2 danh sách Giờ : Phút.
 * min / max ("HH:MM") giới hạn khung giờ được chọn — chỉ hiện giờ trong khung, kể cả ca qua đêm (22:00 → 06:00).
 * f.setRange(min, max) đổi khung giờ; f.value() lấy giá trị hiện tại.
 */
export function timeField({ label, value = '', req, msg, span, min = '', max = '', onInput, size = 'lg', placeholder = '--' }) {
  const f = wrapField(label, `<div class="nn-row" style="padding:0;gap:4px;flex-wrap:nowrap;align-items:center">
    <div class="nn-input-wrap nn-input-${size}" style="flex:1;min-width:0"><select id="__ID__" class="nn-input" data-hh aria-label="Giờ"></select></div>
    <b aria-hidden="true">:</b>
    <div class="nn-input-wrap nn-input-${size}" style="flex:1;min-width:0"><select class="nn-input" data-mm aria-label="Phút"></select></div></div>`, { req, msg, span });
  const sh = $('[data-hh]', f), sm = $('[data-mm]', f);
  const p2 = (n) => String(n).padStart(2, '0');
  const parse = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? [+m[1], +m[2]] : null; };
  let cur = parse(value), lo = parse(min), hi = parse(max);
  const hours = () => {
    if (!lo || !hi) return [...Array(24).keys()];
    const out = []; let h = lo[0];
    for (let i = 0; i < 24; i++) { out.push(h); if (h === hi[0] && !(i === 0 && lo[0] === hi[0] && lo[1] > hi[1])) break; h = (h + 1) % 24; }
    return out;
  };
  const minutes = (h) => {
    const all = [...Array(60).keys()];
    if (!lo || !hi || h == null) return all;
    if (lo[0] === hi[0] && lo[1] > hi[1]) return all;                 // ca gần 24 giờ, cùng giờ đầu/cuối
    return all.filter((m) => !(h === lo[0] && m < lo[1]) && !(h === hi[0] && m > hi[1]));
  };
  const paint = () => {
    const hs = hours();
    const out = cur && !hs.includes(cur[0]);                           // giá trị cũ nằm ngoài khung: vẫn hiện để không mất dữ liệu
    sh.innerHTML = `<option value="">${placeholder}</option>` + (out ? `<option value="${cur[0]}">${p2(cur[0])} (ngoài khung)</option>` : '')
      + hs.map((h) => `<option value="${h}">${p2(h)}</option>`).join('');
    sh.value = cur ? String(cur[0]) : '';
    const ms = cur ? minutes(cur[0]) : [...Array(60).keys()];
    const outM = cur && !ms.includes(cur[1]);
    sm.innerHTML = `<option value="">${placeholder}</option>` + (outM ? `<option value="${cur[1]}">${p2(cur[1])}</option>` : '')
      + ms.map((m) => `<option value="${m}">${p2(m)}</option>`).join('');
    sm.value = cur ? String(cur[1]) : '';
    sm.disabled = !cur;
  };
  const emit = () => onInput?.(cur ? `${p2(cur[0])}:${p2(cur[1])}` : '', f);
  sh.onchange = () => {
    if (sh.value === '') { cur = null; paint(); return emit(); }
    const h = +sh.value, ms = minutes(h);
    const m = cur && ms.includes(cur[1]) ? cur[1] : (lo && h === lo[0] ? ms[0] : hi && h === hi[0] ? ms[ms.length - 1] ?? 0 : 0);
    cur = [h, m]; paint(); emit();
  };
  sm.onchange = () => { if (!cur) return; cur = [cur[0], +sm.value || 0]; emit(); };
  paint();
  f.setRange = (a, b) => { lo = parse(a); hi = parse(b); paint(); };
  f.value = () => (cur ? `${p2(cur[0])}:${p2(cur[1])}` : '');
  f.input = sh;
  return f;
}

/**
 * v1.6: Chọn nhiều mục (ví dụ người hỗ trợ): các chip đã chọn (bấm × để bỏ) + ô chọn để thêm.
 * value: mảng id; options: [{ value, label, sub }]; onChange(mảng id mới)
 */
export function multiField({ label, value = [], options = [], placeholder = '— Thêm người —', span, onChange, size = 'lg' }) {
  let cur = [...(value || [])];
  const f = el(`<div class="nn-field ${span ? 'span-2' : ''}"><span class="nn-label">${esc(label)}</span>
    <div class="nn-row" style="padding:0 0 6px;gap:6px;flex-wrap:wrap" data-chips></div></div>`);
  const chips = $('[data-chips]', f);
  const pick = comboField({ label: '', size, placeholder, options: [], onChange: (v) => { if (v && !cur.includes(v)) { cur.push(v); paint(); onChange?.(cur); } } });
  $('.nn-label', pick)?.remove();
  f.append(pick);
  function paint() {
    const name = (id) => options.find((o) => o.value === id)?.label || '(không rõ)';
    chips.innerHTML = cur.map((id) => `<span class="chip" style="gap:4px">${esc(name(id))}<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-rm="${esc(id)}" aria-label="Bỏ ${esc(name(id))}" style="min-height:0;padding:0 4px">${icon('x', 12)}</button></span>`).join('')
      || '<span class="t-cap">Chưa chọn</span>';
    pick.setOptions(options.filter((o) => !cur.includes(o.value)), '');
  }
  chips.onclick = (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; cur = cur.filter((x) => x !== b.dataset.rm); paint(); onChange?.(cur); };
  paint();
  f.value = () => cur;
  return f;
}

/**
 * v1.18: hộp chọn nhiều (sổ danh sách, tick hàng loạt). options = [{ value, label, sub }].
 * grid = true: ô số xếp lưới (STT xe). Trả về mảng giá trị đã chọn (theo thứ tự danh sách) hoặc null khi bấm Hủy / đóng.
 */
// v1.29: free = true | (chữ) => giá trị hoặc null: có ô "Nhập thêm" để thêm mục ngoài danh sách (VD người làm thay, xe ngoài danh sách)
export function chonNhieu({ title, options = [], value = [], grid = false, search = !grid && options.length > 8, free = false }) {
  return new Promise((res) => {
    const cur = new Set(value || []);
    let done = false, kw = '';
    const body = el(`<div>${search ? `<div class="nn-input-wrap nn-input-md" style="margin-bottom:8px">${icon('search', 18, 'muted')}<input class="nn-input" placeholder="Tìm…" data-kw></div>` : ''}
      <div class="nn-row" style="padding:0 0 8px;gap:8px"><button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-all>Chọn tất cả</button>
      <button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-none>Bỏ chọn hết</button><span class="t-cap" data-n></span></div>
      ${free ? `<div class="nn-row" style="padding:0 0 8px;gap:8px"><div class="nn-input-wrap nn-input-md" style="flex:1"><input class="nn-input" placeholder="Nhập thêm (không có trong danh sách)" data-free autocomplete="off"></div><button type="button" class="nn-btn nn-btn-secondary nn-btn-md" data-addfree>${icon('plus', 16)}Thêm</button></div>` : ''}
      <div data-ds class="${grid ? 'chon-luoi' : 'chon-ds'}"></div></div>`);
    const ds = $('[data-ds]', body);
    const hop = (o) => !kw || noAccent(`${o.label} ${o.sub || ''}`).includes(kw);
    const paint = () => {
      // o.off = true: mục bị khóa (đã dùng ở nơi khác) — mờ, không tích được; o.sub giải thích lý do
      ds.innerHTML = options.filter(hop).map((o) => `<label class="${grid ? 'chon-o' : 'chon-dong'}${cur.has(o.value) ? ' on' : ''}${o.off ? ' off' : ''}"${o.off && o.sub ? ` title="${esc(o.sub)}"` : ''}><input type="checkbox" value="${esc(o.value)}" ${cur.has(o.value) ? 'checked' : ''} ${o.off ? 'disabled' : ''}>
        <span>${esc(o.label)}${o.sub && !grid ? `<span class="t-cap"> · ${esc(o.sub)}</span>` : ''}</span></label>`).join('') || '<div class="t-cap">Không có trong danh sách</div>';
      $('[data-n]', body).textContent = `Đã chọn ${cur.size}`;
    };
    ds.onchange = (e) => { const x = e.target; if (x.type !== 'checkbox') return; x.checked ? cur.add(x.value) : cur.delete(x.value); x.parentElement.classList.toggle('on', x.checked); $('[data-n]', body).textContent = `Đã chọn ${cur.size}`; };
    $('[data-all]', body).onclick = () => { options.filter((o) => hop(o) && !o.off).forEach((o) => cur.add(o.value)); paint(); };
    $('[data-none]', body).onclick = () => { options.filter(hop).forEach((o) => cur.delete(o.value)); paint(); };
    const k = $('[data-kw]', body); if (k) k.oninput = () => { kw = noAccent(k.value.trim()); paint(); };
    if (free) {
      const fi = $('[data-free]', body), them = () => {
        const raw = fi.value.trim(); if (!raw) return;
        const v = typeof free === 'function' ? free(raw) : raw;
        if (v == null || v === '') { toast('Giá trị nhập không hợp lệ', 'warning'); return; }
        if (!options.some((o) => o.value === v)) options.push({ value: v, label: v, sub: 'nhập tay' });
        cur.add(v); fi.value = ''; kw = ''; if (k) k.value = ''; paint();
      };
      $('[data-addfree]', body).onclick = them;
      fi.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); them(); } };
    }
    const okB = el(`<button class="nn-btn nn-btn-primary nn-btn-lg">${icon('pass', 18)}Xong</button>`);
    const noB = el('<button class="nn-btn nn-btn-secondary nn-btn-lg">Hủy</button>');
    const s = openSheet({ title, body, foot: [noB, okB], onClose: () => { if (!done) res(null); } });
    okB.onclick = () => { done = true; s.close(); res(options.map((o) => o.value).filter((v) => cur.has(v))); };
    noB.onclick = () => { done = true; s.close(); res(null); };
    paint();
    if (k) setTimeout(() => k.focus(), 50);
  });
}

/** Gắn định dạng số kiểu Việt Nam cho 1 ô input (dùng cả cho ô tự dựng trong bảng) */
export function bindNum(inp, kind = 'int') {
  if (kind === 'int') {
    inp.addEventListener('input', () => {
      const raw = inp.value, pos = inp.selectionStart ?? raw.length;
      const digitsBefore = raw.slice(0, pos).replace(/\D/g, '').length;
      const n = toInt(raw);
      const out = n == null ? '' : numInput(n);
      if (out === raw) return;
      inp.value = out;
      let i = 0, seen = 0;
      while (i < out.length && seen < digitsBefore) { if (/\d/.test(out[i])) seen++; i++; }
      try { inp.setSelectionRange(i, i); } catch { /* type không hỗ trợ */ }
    });
  } else {
    inp.addEventListener('blur', () => { const n = toNum(inp.value); if (n != null) inp.value = numInput(n); });
  }
}

export function textField({ label, value = '', placeholder = '', span = true, onInput, size = 'lg' }) {
  const f = wrapField(label, `<div class="nn-input-wrap nn-input-${size} ta"><textarea id="__ID__" class="nn-input" rows="2" placeholder="${esc(placeholder)}">${esc(value)}</textarea></div>`, { span });
  const t = $('textarea', f);
  if (onInput) t.addEventListener('input', () => onInput(t.value, f));
  f.input = t;
  return f;
}

export function selectField({ label, value = '', options = [], req, placeholder = '— Chọn —', onChange, size = 'lg', span, msg }) {
  const f = wrapField(label, `<div class="nn-input-wrap nn-input-${size}"><select id="__ID__" class="nn-input">
    <option value="">${esc(placeholder)}</option>
    ${options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
    </select><span class="sel-caret">${icon('chevD', 18)}</span></div>`, { req, span, msg: msg ? esc(msg) : '' });
  const s = $('select', f);
  if (onChange) s.addEventListener('change', () => onChange(s.value, f));
  f.input = s;
  /** Đổi danh sách lựa chọn (giữ giá trị cũ nếu còn hợp lệ) */
  f.setOptions = (opts, v) => {
    const cur = v !== undefined ? v : s.value;
    s.innerHTML = `<option value="">${esc(placeholder)}</option>` + opts.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
    s.value = opts.some((o) => String(o.value) === String(cur)) ? cur : '';
  };
  return f;
}

/** Danh sách xổ xuống có ô tìm kiếm — dùng cho danh sách dài (máy, mã lỗi, nhân sự) */
/** more: {label, options: () => [...]} -> cuối danh sách có nút mở rộng (vd. "Xem tất cả nhân sự") */
// v1.29: free = (chữ đã gõ) => giá trị: cho phép dùng chữ gõ tự do ngoài danh sách (hiện dòng "✎ Dùng chữ đang gõ"); freeLabel(giá trị) => nhãn hiển thị
export function comboField({ label, value = '', options = [], req, placeholder = '— Chọn —', onChange, size = 'lg', span, msg, allowClear = true, more, free, freeLabel }) {
  const f = wrapField(label, `<div class="nn-input-wrap nn-input-${size}">
    <button type="button" id="__ID__" class="combo-btn"></button><span class="sel-caret">${icon('search', 18)}</span></div>`, { req, span, msg });
  const btn = $('.combo-btn', f);
  let cur = value;
  const paint = () => {
    const o = options.find((x) => String(x.value) === String(cur)) || (more && cur ? more.options().find((x) => String(x.value) === String(cur)) : null);
    const fl = !o && free && cur ? (freeLabel ? freeLabel(cur) : String(cur)) : null;
    btn.textContent = o ? o.label : fl || placeholder;
    btn.classList.toggle('placeholder', !o && !fl);
  };
  paint();
  btn.onclick = () => {
    const box = el(`<div><div class="nn-input-wrap nn-input-lg" style="margin-bottom:12px">${icon('search', 18, 'muted')}
      <input class="nn-input" placeholder="Gõ để tìm (không cần dấu)…" autocomplete="off"></div><ul class="opt-list"></ul></div>`);
    const q = $('input', box), ul = $('ul', box);
    let expanded = false;
    const draw = () => {
      const k = noAccent(q.value);
      const list = (expanded ? more.options() : options).filter((o) => !k || noAccent(`${o.label} ${o.sub || ''} ${o.group || ''}`).includes(k));
      let g = null, html = '';
      if (allowClear && cur) html += `<li><button type="button" data-v="">${icon('x', 16)}<span class="muted">Bỏ chọn</span></button></li>`;
      for (const o of list.slice(0, 300)) {
        if (o.group && o.group !== g) { g = o.group; html += `<li class="opt-group nn-label">${esc(g)}</li>`; }
        html += `<li><button type="button" data-v="${esc(o.value)}" class="${String(o.value) === String(cur) ? 'is-on' : ''}">
          <span>${esc(o.label)}</span>${o.sub ? `<span class="opt-sub">${esc(o.sub)}</span>` : ''}</button></li>`;
      }
      if (!html || !list.length) html += '<li class="empty">Không tìm thấy</li>';
      const tx = q.value.trim();
      if (free && tx && !list.some((o) => noAccent(o.label) === noAccent(tx))) html += `<li><button type="button" data-free class="opt-free">${icon('edit', 16)}<span>Dùng chữ đang gõ: “${esc(tx)}”</span></button></li>`;
      if (more && !expanded) html += `<li><button type="button" data-more>${icon('plus', 16)}<span>${esc(more.label)}</span></button></li>`;
      ul.innerHTML = html;
    };
    draw();
    q.addEventListener('input', draw);
    const s = openSheet({ title: label, body: box });
    ul.addEventListener('click', (e) => {
      if (e.target.closest('button[data-more]')) { expanded = true; draw(); q.focus(); return; }
      if (e.target.closest('button[data-free]')) { const v = free(q.value.trim()); if (v == null || v === '') return; cur = v; paint(); s.close(); onChange?.(cur, f); return; }
      const b = e.target.closest('button[data-v]'); if (!b) return;
      cur = b.dataset.v; paint(); s.close(); onChange?.(cur, f);
    });
    setTimeout(() => q.focus(), 50);
  };
  f.setOptions = (opts, v) => { options = opts; if (v !== undefined) cur = v; paint(); };
  f.getValue = () => cur;
  f.setValue = (v) => { cur = v; paint(); };
  return f;
}

// ---------- Lịch ----------
/** Vẽ lưới tháng. opts: {month:'YYYY-MM-01', sel, from, to, decorate(iso)->{cls, html}} */
export function calendarGrid({ month, sel, from, to, decorate, big }) {
  const first = parseISO(month);
  const startDow = (first.getDay() + 6) % 7; // Thứ 2 đầu tuần
  const start = new Date(first); start.setDate(1 - startDow);
  const t = today();
  let html = `<div class="cal ${big ? 'cal-big' : ''}"><div class="cal-grid">${DOW.map((d) => `<div class="cal-dow">${d}</div>`).join('')}`;
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const iso = toISO(d);
    if (i >= 35 && d.getMonth() !== first.getMonth()) break;
    const dec = decorate?.(iso) || {};
    const cls = ['cal-day', d.getMonth() !== first.getMonth() && 'out', iso === t && 'today', (iso === sel || iso === from || iso === to) && 'sel',
      from && to && iso > from && iso < to && 'in-range', dec.cls].filter(Boolean).join(' ');
    html += `<button type="button" class="${cls}" data-d="${iso}" aria-label="${fmtDate(iso)}"><span class="cd-n">${d.getDate()}</span>${dec.html || ''}</button>`;
  }
  return html + '</div></div>';
}

function calHeader(month) {
  const d = parseISO(month);
  return `<div class="cal-head"><button type="button" class="nn-btn nn-btn-secondary nn-btn-md" data-nav="-1" aria-label="Tháng trước">${icon('chevL', 18)}</button>
    <div class="t-h3">${MONTHS[d.getMonth()]} ${d.getFullYear()}</div>
    <button type="button" class="nn-btn nn-btn-secondary nn-btn-md" data-nav="1" aria-label="Tháng sau">${icon('chevR', 18)}</button></div>`;
}
const shiftMonth = (m, n) => { const d = parseISO(m); d.setMonth(d.getMonth() + n); return toISO(d).slice(0, 8) + '01'; };

/** Chọn 1 ngày bằng bảng lịch */
export function pickDate(value, title = 'Chọn ngày') {
  return new Promise((res) => {
    let month = monthStart(value || today());
    const box = el('<div></div>');
    const draw = () => { box.innerHTML = calHeader(month) + calendarGrid({ month, sel: value }); };
    draw();
    const todayB = el('<button class="nn-btn nn-btn-secondary nn-btn-md">Hôm nay</button>');
    let picked = null;
    const s = openSheet({ title, body: box, foot: [todayB], onClose: () => res(picked) });
    todayB.onclick = () => { picked = today(); s.close(); };
    box.addEventListener('click', (e) => {
      const n = e.target.closest('[data-nav]'); if (n) { month = shiftMonth(month, +n.dataset.nav); draw(); return; }
      const d = e.target.closest('[data-d]'); if (d) { picked = d.dataset.d; s.close(); }
    });
  });
}

export function dateField({ label, value, req, onChange, size = 'lg' }) {
  const f = wrapField(label, `<div class="nn-input-wrap nn-input-${size}"><button type="button" id="__ID__" class="combo-btn"></button><span class="sel-caret">${icon('cal', 18)}</span></div>`, { req });
  const btn = $('button', f);
  let cur = value;
  const paint = () => { btn.textContent = cur ? fmtDate(cur) : 'Chọn ngày'; btn.classList.toggle('placeholder', !cur); };
  paint();
  btn.onclick = async () => { const v = await pickDate(cur, label); if (v) { cur = v; paint(); onChange?.(v, f); } };
  f.getValue = () => cur;
  f.setValue = (v) => { cur = v; paint(); };
  return f;
}

/** Chọn khoảng ngày: nút nhanh + bảng lịch chọn 2 lần */
export function rangeField({ label = 'Khoảng ngày', from, to, onChange, size = 'md' }) {
  const f = wrapField(label, `<div class="nn-input-wrap nn-input-${size}"><button type="button" id="__ID__" class="combo-btn"></button><span class="sel-caret">${icon('cal', 18)}</span></div>`, {});
  const btn = $('button', f);
  const paint = () => { btn.textContent = from === to ? fmtDate(from) : `${fmtDate(from)} – ${fmtDate(to)}`; };
  paint();
  btn.onclick = () => {
    let a = from, b = to, picking = false, month = monthStart(to);
    const box = el('<div></div>');
    const t = today();
    const presets = [
      ['Hôm nay', t, t], ['7 ngày', addDays(t, -6), t], ['30 ngày', addDays(t, -29), t],
      ['Tháng này', monthStart(t), t], ['Tháng trước', monthStart(addDays(monthStart(t), -1)), monthEnd(addDays(monthStart(t), -1))],
      ['Năm nay', t.slice(0, 4) + '-01-01', t],
    ];
    const draw = () => {
      box.innerHTML = `<div class="nn-row" style="padding:0 0 12px">${presets.map((p, i) => `<button type="button" class="nn-btn nn-btn-secondary nn-btn-sm" data-p="${i}">${p[0]}</button>`).join('')}</div>
        <p class="t-cap">${picking ? 'Chọn ngày kết thúc' : 'Chọn ngày bắt đầu'} · Đang chọn: <b>${fmtDate(a)} – ${fmtDate(b)}</b></p>
        ${calHeader(month)}${calendarGrid({ month, from: a, to: b })}`;
    };
    draw();
    const okB = el('<button class="nn-btn nn-btn-primary nn-btn-lg">Áp dụng</button>');
    const s = openSheet({ title: label, body: box, foot: [okB] });
    const apply = () => { from = a; to = b; paint(); s.close(); onChange?.(from, to); };
    okB.onclick = apply;
    box.addEventListener('click', (e) => {
      const p = e.target.closest('[data-p]'); if (p) { [, a, b] = presets[+p.dataset.p]; apply(); return; }
      const n = e.target.closest('[data-nav]'); if (n) { month = shiftMonth(month, +n.dataset.nav); draw(); return; }
      const d = e.target.closest('[data-d]'); if (!d) return;
      const v = d.dataset.d;
      if (!picking) { a = v; b = v; picking = true; } else { if (v < a) { b = a; a = v; } else b = v; picking = false; }
      draw();
    });
  };
  f.set = (a, b) => { from = a; to = b; paint(); };
  return f;
}

export function segmented(options, value, onChange) {
  const s = el(`<div class="seg" role="group">${options.map((o) => `<button type="button" data-v="${esc(o.value)}" class="${o.value === value ? 'is-on' : ''}">${esc(o.label)}</button>`).join('')}</div>`);
  s.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $$('button', s).forEach((x) => x.classList.toggle('is-on', x === b));
    onChange(b.dataset.v);
  });
  return s;
}

export const kpiCard = ({ label, value, unit = '', foot = '', status = '', small }) => `<div class="nn-kpi">
  <div class="nn-kpi-top"><span class="nn-label">${esc(label)}</span>${status}</div>
  <div class="nn-kpi-value ${small ? 'sm' : ''}">${value}${unit ? `<span class="nn-kpi-unit">${esc(unit)}</span>` : ''}</div>
  <div class="nn-kpi-foot">${foot}</div></div>`;

export const cssVar = (n) => getComputedStyle(document.body).getPropertyValue(n).trim();
export { pad };
