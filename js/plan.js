'use strict';
// Man hinh lich tuan va danh sach ban thanh pham thieu
let ED = null;
const isOff = date => S.off[date] ?? dow(date) === 0;
const sterilOf = (code, fac) => (S.steril.find(x => x.code === code && x.nm === fac) || S.steril.find(x => x.code === code) || {}).prog || '';
const itemName = it => it.code && P[it.code] ? P[it.code].name : it.name;
const facOf = kip => KIPS.find(x => x.k === kip).fac;

// so lenh: tu tang theo ngay lam viec cua tung nha may tu so da nhap, sua duoc
function orderNumbers() {
  const out = {}, last = { LL: null, BC: null }, keys = Object.keys(S.orders);
  if (!keys.length) return out;
  const end = addDays(S.week, 6);
  for (let date = keys.map(k => k.slice(0, 10)).sort()[0]; date <= end; date = addDays(date, 1)) {
    if (isOff(date)) continue;
    for (const fac of ['LL', 'BC']) {
      const key = date + '|' + fac, val = S.orders[key] ?? (last[fac] === null ? '' : last[fac] + 1);
      out[key] = val;
      const n = parseInt(val, 10);
      if (!Number.isNaN(n)) last[fac] = n;
    }
  }
  return out;
}

// lenh con phai chay: tu hom nay, sau luc xuat file ton BTP cua nha may do (lenh da qua da cong vao ton)
function btpLines() {
  return S.items.filter(it => it.date >= D.today && !isOff(it.date) && afterLine(D.cuts[facOf(it.kip)], it))
    .sort((a, b) => a.date.localeCompare(b.date) || KIPS.find(k => k.k === a.kip).ca - KIPS.find(k => k.k === b.kip).ca);
}
function scheduled() {
  const out = {};
  for (const it of btpLines()) {
    if (it.code && P[it.code]) out[it.code] = (out[it.code] || 0) + it.qty * unitOf(P[it.code]).f;
  }
  return out;
}
const shortOf = (p, sch) => Math.max(0, p.need - p.stockBC - p.stockLL - (sch[p.code] || 0));
// phan du chi xet duoc khi da co don hang va ban thanh pham co he so
const canJudge = code => !!P[code] && !!S.loads.don && D.rated.has(code);
const over = (qty, left) => qty - left > 0.5 ? qty - left : 0;
// con phai lam (don vi tren phieu) neu khong tinh lenh dang xet
function leftBefore(code, skipId) {
  const p = P[code], f = unitOf(p).f;
  const done = btpLines().reduce((a, it) => a + (it.code === code && it.id !== skipId ? it.qty * f : 0), 0);
  return Math.max(0, p.need - p.stockBC - p.stockLL - done) / f;
}
// phan du cua tung lenh, tinh lan luot theo ngay va ca
function excessByLine() {
  const left = {}, out = {};
  for (const it of btpLines()) {
    if (!canJudge(it.code)) continue;
    const p = P[it.code];
    left[it.code] ??= Math.max(0, p.need - p.stockBC - p.stockLL) / unitOf(p).f;
    const extra = over(it.qty, left[it.code]);
    if (extra) out[it.id] = extra;
    left[it.code] = Math.max(0, left[it.code] - it.qty);
  }
  return out;
}
const warnLine = text => `<div class="warnline">${icon('warn', 12)}<span>${text}</span></div>`;
// canh bao tren the hang thieu: me goi y lon hon phan con thieu, hoac lich da xep du
function overNote(p, sch) {
  if (!canJudge(p.code)) return '';
  const u = unitOf(p), short = shortOf(p, sch), done = sch[p.code] || 0;
  if (short > 0) {
    const facs = S.fac !== 'all' ? [S.fac] : (p.ran.length ? p.ran : ['LL', 'BC']);
    const list = facs.map(f => [f, defaultQty(p.code, f)]).filter(([, q]) => q !== '' && over(q, short / u.f));
    if (!list.length) return '';
    if (list.length === facs.length && new Set(list.map(x => x[1])).size === 1) return warnLine(`Mẻ gợi ý ${fmt(list[0][1])} lớn hơn phần thiếu: dư ${fmt(over(list[0][1], short / u.f))} ${esc(u.label)}`);
    return list.map(([f, q]) => warnLine(`${FAC[f]}: mẻ gợi ý ${fmt(q)}, dư ${fmt(over(q, short / u.f))} ${esc(u.label)}`)).join('');
  }
  const extra = Math.min(done, done + p.stockBC + p.stockLL - p.need) / u.f;
  return done && extra > 0.5 ? warnLine(`Lịch đang xếp dư ${fmt(extra)} ${esc(u.label)}`) : '';
}
const prBadge = pr => pr ? `<span class="nn-status nn-tone-${TONE[pr][0]}">${icon(TONE[pr][1])}${pr}</span>` : '';

// muc gap con lai: ton BTP va lich da xep tu hom nay phu cho thanh pham gap truoc (src da xep san theo do gap)
function levelsLeft(p, sch) {
  let have = p.stockBC + p.stockLL + (sch[p.code] || 0), days = null;
  const by = {};
  for (const s of p.src) {
    const take = Math.min(have, s.btp);
    have -= take;
    if (s.btp - take <= 0.5) continue;
    by[s.pr] = (by[s.pr] || 0) + s.btp - take;
    if (s.days !== null && (days === null || s.days < days)) days = s.days;
  }
  return { by, days, level: Object.keys(RANK).find(k => by[k]) || null };
}

/* ---- bang lich ---- */
const DOW_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
function itemHtml(it, k, excess) {
  const p = P[it.code], u = unitOf(p);
  const steril = it.steril ?? (p ? sterilOf(it.code, k.fac) : '');
  const wrong = p && p.ran.length && !p.ran.includes(k.fac);
  return `<button class="item" draggable="true" data-item="${it.id}"><b>${esc(itemName(it))}</b>`
    + `<span class="qty">${fmt(it.qty)}${u.f > 1 ? ' kg' : ''}</span>`
    + (it.lot ? ` <span class="meta lot">${esc(it.lot)}</span>` : '')
    + (steril ? `<span class="meta">${esc(steril)}</span>` : '')
    + (it.note ? `<span class="meta">${esc(it.note)}</span>` : '')
    + (wrong ? `<span class="warnline">${icon('warn', 12)}${FAC[k.fac]} chưa chạy món này</span>` : '')
    + (excess[it.id] ? `<span class="warnline">${icon('warn', 12)}Dư ${fmt(excess[it.id])}${u.f > 1 ? ' kg' : ''}</span>` : '')
    + '</button>';
}
// dien thoai: xem tung ngay
function renderDay() {
  const start = S.week, end = addDays(start, 6);
  if (S.day < start || S.day > end) S.day = D.today >= start && D.today <= end ? D.today : addDays(start, 1);
  const date = S.day, off = isOff(date), facs = S.fac === 'all' ? ['LL', 'BC'] : [S.fac], nums = orderNumbers(), excess = excessByLine();
  let h = '<div class="days">' + DOW_SHORT.map((name, i) => {
    const d = addDays(start, i), n = S.items.filter(x => x.date === d && facs.includes(facOf(x.kip))).length;
    return `<button type="button" class="day${isOff(d) ? ' off' : ''}" data-day="${d}" aria-pressed="${d === date}" aria-label="${name} ${dm(d)}">${name}<b>${d.slice(8)}</b><i>${'●'.repeat(Math.min(4, n))}</i></button>`;
  }).join('') + '</div>';
  const counted = ['BC', 'LL'].some(f => D.cuts[f] && date >= D.cuts[f].date);
  h += `<div class="day-head"><label class="off-toggle"><input type="checkbox" data-off="${date}" ${off ? 'checked' : ''}>Ngày nghỉ</label>${date < D.today ? `<span class="card-meta">${counted ? 'Đã chạy, cộng vào tồn' : 'Đã qua'}</span>` : ''}</div>`;
  if (off) h += '<div class="shift"><b>Nghỉ</b><div class="card-meta">Bỏ dấu ngày nghỉ để xếp lịch.</div></div>';
  else for (const fac of facs) {
    h += `<div class="day-fac"><b>${FAC[fac]}</b><label class="lenh">Lệnh <input inputmode="numeric" data-order="${date}|${fac}" value="${esc(nums[date + '|' + fac] ?? '')}" aria-label="Lệnh sản xuất ${FAC[fac]} ngày ${dm(date)}"></label></div>`;
    for (const k of KIPS.filter(x => x.fac === fac)) {
      const items = S.items.filter(x => x.date === date && x.kip === k.k), broken = S.down[date + '|' + k.k];
      h += `<section class="shift"><h3><span>Ca ${k.ca} · KIP ${k.k}</span><span>${items.length || broken ? '' : 'Trống'}</span></h3>`
        + (broken ? `<div class="down">${icon('warn', 14)}Máy hư</div>` : '')
        + items.map(it => itemHtml(it, k, excess)).join('')
        + `<div class="cell-btns">${broken ? '' : `<button class="add" data-add="${date}|${k.k}">+ Thêm món</button>`}${date >= D.today ? `<button class="add chg" data-change="${date}|${k.k}">Đổi lịch</button>` : ''}</div></section>`;
    }
  }
  $('dayView').innerHTML = h;
  if (!can('edit')) $('dayView').querySelectorAll('input').forEach(x => { x.disabled = true; });
  $('weekTitle').textContent = `Tuần ${weekNo(start)} · ${dm(start)} – ${dm(end)}`;
}
function renderBoard() {
  const start = S.week;
  $('dayView').hidden = !phone.matches;
  document.querySelector('#viewPlan .board-wrap').hidden = phone.matches;
  document.querySelectorAll('#facSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === S.fac)));
  $('undoShift').hidden = !S.undo;
  if (phone.matches) return renderDay();
  const kips = KIPS.filter(k => S.fac === 'all' || k.fac === S.fac);
  const facs = [...new Set(kips.map(k => k.fac))];
  const nums = orderNumbers();
  const excess = excessByLine();
  let h = '<thead><tr><th class="col-day" rowspan="2">Ngày</th>';
  h += facs.map(f => `<th class="fac" colspan="2">${FAC[f]}</th>`).join('');
  h += '</tr><tr>' + kips.map(k => `<th>KIP ${k.k}<small>Ca ${k.ca}</small></th>`).join('') + '</tr></thead><tbody>';
  const DOW = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const totals = {};
  for (let i = 0; i < 7; i++) {
    const date = addDays(start, i), off = isOff(date);
    const counted = ['BC', 'LL'].some(f => D.cuts[f] && date >= D.cuts[f].date);
    h += `<tr class="${date < D.today ? (counted ? 'past counted' : 'past') : ''}"><td class="day"><b>${DOW[i]}</b>${dm(date)}`;
    if (!off) h += facs.map(f => `<div class="lenh">Lệnh ${f}<input inputmode="numeric" data-order="${date}|${f}" value="${esc(nums[date + '|' + f] ?? '')}" aria-label="Lệnh sản xuất ${FAC[f]} ngày ${dm(date)}"></div>`).join('');
    h += `<label class="off-toggle"><input type="checkbox" data-off="${date}" ${off ? 'checked' : ''}>Nghỉ</label></td>`;
    if (off) { h += `<td class="off" colspan="${kips.length}">OFF</td></tr>`; continue; }
    for (const k of kips) {
      h += `<td class="slot" data-date="${date}" data-kip="${k.k}" data-label="KIP ${k.k} – ${FAC[k.fac]}, ca ${k.ca}">`;
      if (S.down[date + '|' + k.k]) h += `<div class="down">${icon('warn', 14)}Máy hư</div>`;
      for (const it of S.items.filter(x => x.date === date && x.kip === k.k)) {
        if (unitOf(P[it.code]).f === 1) totals[k.k] = (totals[k.k] || 0) + it.qty;
        h += itemHtml(it, k, excess);
      }
      h += '<div class="cell-btns">' + (S.down[date + '|' + k.k] ? '' : `<button class="add" data-add="${date}|${k.k}">+ Thêm</button>`)
        + (date >= D.today ? `<button class="add chg" data-change="${date}|${k.k}" aria-label="Đổi lịch KIP ${k.k} ngày ${dm(date)}">Đổi lịch</button>` : '') + '</div></td>';
    }
    h += '</tr>';
  }
  const facTotal = f => kips.filter(k => k.fac === f).reduce((a, k) => a + (totals[k.k] || 0), 0);
  h += '<tr class="total"><td>Tổng kíp</td>' + kips.map(k => `<td data-label="KIP ${k.k}">${fmt(totals[k.k] || 0)}</td>`).join('') + '</tr>';
  h += '<tr class="total"><td>Tổng nhà máy</td>' + facs.map(f => `<td colspan="2" data-label="${FAC[f]}">${fmt(facTotal(f))}</td>`).join('') + '</tr></tbody>';
  $('board').innerHTML = h;
  if (!can('edit')) $('board').querySelectorAll('input, [draggable]').forEach(x => { if (x.tagName === 'INPUT') x.disabled = true; else x.draggable = false; });
  const end = addDays(start, 6);
  $('weekTitle').textContent = `Tuần ${weekNo(start)}  (${dmy(start)} – ${dmy(end)})`;
}

/* ---- danh sach thieu ---- */
function card(p, sch) {
  const u = unitOf(p), short = shortOf(p, sch), done = sch[p.code] || 0, now = levelsLeft(p, sch);
  const split = Object.keys(RANK).filter(k => now.by[k]).map(k => `${k} ${fmt(now.by[k] / u.f)}`).join(' · ');
  let badge = short > 0 ? prBadge(now.level || p.pr) : done && p.need > p.stockBC + p.stockLL
    ? `<span class="nn-status nn-tone-success">${icon('pass')}Đã xếp đủ</span>`
    : `<span class="nn-status nn-tone-info">${icon('pass')}Không thiếu</span>`;
  const src = p.src.map(s => s.rush ? `<li><b>Đơn gấp</b> – ${esc(s.name)} (${esc(s.code)}): thêm ${fmt(s.short)} ${esc(s.unit)}</li>` : s.fc === null
    ? `<li>${esc(s.name)}: còn phải làm ${fmt(s.short)}, cần ${fmt(s.btp / u.f)} ${esc(u.label)}</li>`
    : `<li><b>${s.pr}</b> – ${esc(s.name)} (${s.code}): thiếu ${fmt(s.short)} ${esc(s.unit)}, ${s.days === null ? 'chưa có số ngày tồn' : 'tồn đủ ' + String(s.days).replace('.', ',') + ' ngày'}</li>`).join('');
  return `<div class="card" draggable="true" tabindex="0" data-code="${p.code}">
    <div class="card-top"><span class="card-name">${esc(p.name)}</span>${badge}</div>
    <div class="card-short">${fmt(short / u.f)}<small>${esc(u.label)} còn thiếu</small></div>
    <div class="card-meta">Tồn BC ${fmt(p.stockBC / u.f)} · LL ${fmt(p.stockLL / u.f)} · Đã xếp ${fmt(done / u.f)}</div>
    ${p.parts.ran || p.parts.packed || p.parts.used ? `<div class="card-meta">Từ lúc nạp file: ${[p.parts.ran ? 'đã chạy +' + fmt(p.parts.ran / u.f) : '', p.parts.packed ? 'đóng gói −' + fmt(p.parts.packed / u.f) : '', p.parts.used ? 'làm BTP khác −' + fmt(p.parts.used / u.f) : ''].filter(Boolean).join(' · ')}</div>` : ''}
    ${p.parts.negative ? warnLine(`Đóng gói nhiều hơn tồn ${fmt(p.parts.negative / u.f)} ${esc(u.label)}, kiểm lại số lệnh hoặc số đóng gói`) : ''}
    ${split ? `<div class="card-meta">Theo mức: ${split}</div>` : ''}
    <div class="card-meta">${now.days === null ? '' : 'Thành phẩm còn đủ ' + String(now.days).replace('.', ',') + ' ngày · '}${p.ran.length ? 'Đã chạy ở ' + p.ran.map(f => FAC[f]).join(', ') : 'Chưa có trong phiếu'}</div>
    ${p.rush ? `<div class="card-meta"><b>Gồm đơn gấp ${fmt(p.rush / u.f)} ${esc(u.label)}</b></div>` : ''}
    ${overNote(p, sch)}
    ${src ? `<details><summary>Xem thành phẩm đang thiếu (${p.src.length})</summary><ul>${src}</ul></details>` : ''}
    ${p.src.length || done ? `<button type="button" class="link" data-calc="${esc(p.code)}">Cách tính</button>` : ''}
    ${can('edit') ? `<button type="button" class="nn-btn nn-btn-primary nn-btn-lg phone-only" data-plan="${esc(p.code)}">Xếp lịch</button>` : ''}
  </div>`;
}
function openCalc(code) {
  const p = P[code], u = unitOf(p), n = v => fmt(v / u.f);
  const lines = btpLines().filter(it => it.code === code);
  const done = lines.reduce((a, it) => a + it.qty * u.f, 0), left = p.need - p.stockBC - p.stockLL - done;
  const src = p.src.map(s => s.rush ? `<tr><td colspan="4">Đơn gấp còn lại: ${esc(s.name)} <span class="card-meta">${esc(s.code)}</span></td><td class="num">${fmt(s.short)} ${esc(s.unit)}</td><td class="num">× ${numIn(s.k)}</td><td class="num">${n(s.btp)}</td></tr>` : s.fc === null
    ? `<tr><td colspan="5">${esc(s.name)}: còn phải làm ${fmt(s.short)} × ${numIn(s.k)}</td><td class="num">×</td><td class="num">${n(s.btp)}</td></tr>`
    : `<tr><td>${esc(s.name)} <span class="card-meta">${s.code}</span></td><td class="num">${fmt(s.fc)}</td><td class="num">${fmt(s.stock)}</td><td class="num">${s.packed ? fmt(s.packed) : '—'}</td><td class="num">${fmt(s.short)} ${esc(s.unit)}</td><td class="num">× ${numIn(s.k)}</td><td class="num">${n(s.btp)}</td></tr>`).join('');
  const minus = (label, v) => `<tr><td>${label}</td><td class="num">− ${n(v)}</td></tr>`;
  const x = p.parts, plus = (label, v) => `<tr><td>${label}</td><td class="num">+ ${n(v)}</td></tr>`;
  const day = k => D.cuts[k] ? ` (file ngày ${dm(D.cuts[k].date)})` : ' (chưa nạp)';
  const now = `<tr><td>Tồn trong file Bình Chiểu${day('BC')}</td><td class="num">${n(x.fileBC)}</td></tr><tr><td>Tồn trong file Lò Lu${day('LL')}</td><td class="num">${n(x.fileLL)}</td></tr>`
    + (x.ran ? plus('Đã chạy theo lịch từ lúc xuất file', x.ran) : '') + (x.used ? minus('Đã dùng làm bán thành phẩm khác', x.used) : '') + (x.packed ? minus('Đã đóng gói', x.packed) : '')
    + `<tr class="sum"><td>Tồn hiện tại</td><td class="num">${n(p.stockBC + p.stockLL)}</td></tr>`;
  $('calcTitle').textContent = `Cách tính: ${p.name}`;
  $('calcBody').innerHTML = `<div class="nn-label">1. Bán thành phẩm cần làm (${esc(u.label)})</div>
    <div class="nn-table-wrap"><table class="nn-table calc"><thead><tr><th>Thành phẩm</th><th class="num">Dự báo ${esc(D.month)}</th><th class="num">Tồn TP</th><th class="num">Đã đóng</th><th class="num">Còn thiếu</th><th class="num">Hệ số</th><th class="num">BTP cần</th></tr></thead>
    <tbody>${src || '<tr><td colspan="7">Không có thành phẩm nào đang thiếu.</td></tr>'}<tr class="sum"><td colspan="6">Tổng BTP cần</td><td class="num">${n(p.need)}</td></tr></tbody></table></div>
    <div class="nn-label">2. Tồn bán thành phẩm hiện tại (${esc(u.label)})</div>
    <div class="nn-table-wrap"><table class="nn-table calc"><tbody>${now}</tbody></table></div>
    <div class="nn-label">3. Còn phải xếp (${esc(u.label)})</div>
    <div class="nn-table-wrap"><table class="nn-table calc"><tbody>
      <tr><td>BTP cần</td><td class="num">${n(p.need)}</td></tr>
      ${minus('Tồn hiện tại', p.stockBC + p.stockLL)}
      ${lines.map(it => minus(`Đã xếp ${DAY(it.date)}, KIP ${it.kip}`, it.qty * u.f)).join('')}
      <tr class="sum"><td>${left >= 0 ? 'Còn thiếu' : 'Đang dư'}</td><td class="num">${n(Math.abs(left))}</td></tr>
    </tbody></table></div>
    <div class="card-meta">Còn thiếu của thành phẩm = cột Nhu cầu đóng gói trong file (dự báo tháng − tồn kho thành phẩm). Số đã đóng gói được trừ ra, đơn gấp được cộng thêm. Hệ số = số đơn vị bán thành phẩm cho 1 đơn vị thành phẩm. Lệnh của ngày đã qua coi là chạy đủ: chạy thiếu thì sửa số trên lịch tuần.</div>`;
  $('calc').showModal();
}
function renderList() {
  const sch = scheduled();
  const all = Object.values(P).filter(p => S.fac === 'all' || !p.ran.length || p.ran.includes(S.fac));
  const order = (a, b) => {
    const x = levelsLeft(a, sch), y = levelsLeft(b, sch);
    return (RANK[x.level] ?? 9) - (RANK[y.level] ?? 9) || (x.days ?? 999) - (y.days ?? 999) || shortOf(b, sch) - shortOf(a, sch);
  };
  // mon co don gap nam rieng o o "Don gap", khong lap lai o danh sach duoi
  const urgent = all.filter(p => p.rush > 0).sort(order), normal = all.filter(p => !p.rush);
  const short = normal.filter(p => shortOf(p, sch) > 0).sort(order);
  const done = normal.filter(p => shortOf(p, sch) === 0 && sch[p.code] && p.need > p.stockBC + p.stockLL).sort(order);
  const rest = normal.filter(p => !short.includes(p) && !done.includes(p)).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  $('counts').innerHTML = Object.keys(RANK).map(pr => {
    const n = [...urgent.filter(p => shortOf(p, sch) > 0), ...short].filter(p => levelsLeft(p, sch).level === pr).length;
    return n ? `<span class="nn-status nn-tone-${TONE[pr][0]}">${icon(TONE[pr][1])}${pr}: ${n}</span>` : '';
  }).join('');
  let h = rushBox(urgent, sch) + (short.map(p => card(p, sch)).join('') || '<div class="extra">Không còn mã nào thiếu.</div>');
  if (done.length) h += `<details class="extra"><summary>Đã xếp đủ (${done.length})</summary>${done.map(p => card(p, sch)).join('')}</details>`;
  if (S.showAll) h += rest.map(p => card(p, sch)).join('');
  h += `<details class="extra"><summary>${D.unmapped.length} mã thành phẩm thiếu chưa quy đổi được</summary><ul>`
    + D.unmapped.map(x => `<li>${x.code} – ${esc(x.name)}: thiếu ${fmt(x.short)} ${esc(x.unit)}</li>`).join('') + '</ul></details>';
  $('list').innerHTML = h;
  const nShort = short.length + urgent.filter(p => shortOf(p, sch) > 0).length;
  $('navShort').textContent = nShort; $('navShort').hidden = !nShort;
  if (!can('edit')) $('list').querySelectorAll('.card').forEach(x => { x.draggable = false; });
  $('showAll').checked = S.showAll;
}
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
}

/* ---- hop nhap lenh ---- */
const findCode = text => {
  const t = text.trim().toLowerCase();
  return Object.values(P).find(p => p.name.toLowerCase() === t || p.code === t)?.code || '';
};
const defaultQty = (code, fac) => P[code] ? (P[code].qty[fac][0] ?? P[code].qty[fac === 'LL' ? 'BC' : 'LL'][0] ?? '') : '';
const programList = () => S.programs ?? [...new Set(S.steril.map(x => x.prog).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
const programOptions = (value, none) => [`<option value="">${none}</option>`, ...[...new Set([...programList(), value].filter(Boolean))].map(v => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(v)}</option>`)].join('');
const defaultNotes = code => P[code]?.notes || [];
function setSteril(value) { $('edSteril').innerHTML = programOptions(value, 'Không ghi'); }
function onProduct(fillQty) {
  const fac = facOf(ED.kip), code = findCode($('edName').value), p = P[code];
  $('edUnit').textContent = unitOf(p).label || 'đơn vị';
  let msg = '';
  if (p && p.ran.length && !p.ran.includes(fac)) msg = `${icon('warn', 14)}${FAC[fac]} chưa từng chạy món này trong phiếu. Vẫn lưu được.`;
  else if (p) { const sch = scheduled(), sh = shortOf(p, sch); msg = sh > 0 ? `${levelsLeft(p, sch).level || p.pr}: còn thiếu ${fmt(sh / unitOf(p).f)} ${unitOf(p).label}` : 'Món này đang không thiếu.'; }
  else if ($('edName').value.trim()) msg = 'Tên tự do: không trừ vào danh sách thiếu.';
  $('edProdMsg').innerHTML = msg;
  const common = [5000, 10000, 20000, 24000, 30000];
  let list = p ? [...new Set([...p.qty[fac], ...p.qty[fac === 'LL' ? 'BC' : 'LL']])].slice(0, 6) : common;
  if (list.length < 3 && (!list.length || Math.max(...list) >= 10000)) list = [...new Set([...list, 10000, 20000, 24000, 30000])];
  $('qtyChips').innerHTML = list.map(n => `<button type="button" class="chip" data-qty="${n}">${fmt(n)}</button>`).join('');
  if (fillQty) $('edQty').value = defaultQty(code, fac) === '' ? '' : fmt(defaultQty(code, fac));
  if (!ED.sterilTouched) setSteril(p ? sterilOf(code, fac) : '');
  if (!ED.notesTouched) { ED.note = new Set(defaultNotes(code)); renderNoteChips(); }
  showOver();
  showLot();
  renderPick();
}
// ma lo tu dong: thu danh so tren ban sao lich co them lenh dang nhap
function showLot() {
  const code = findCode($('edName').value), fac = facOf(ED.kip), auto = $('edLotAuto');
  auto.hidden = !ED.lotManual || ED.date < D.today;
  if (ED.lotManual) { $('edLotMsg').textContent = 'Mã lô gõ tay, app giữ nguyên.'; return; }
  if (ED.date < D.today) { $('edLotMsg').textContent = 'Ngày đã qua, app không tự đánh số.'; return; }
  if (!code) { $('edLot').value = ''; $('edLotMsg').textContent = 'Chọn sản phẩm thì mã lô tự điền.'; return; }
  const draft = { id: ED.id || 'draft', date: ED.date, kip: ED.kip, code, lot: '', lotAuto: '1' };
  const copy = S.items.filter(x => x.id !== draft.id).map(x => ({ ...x }));
  copy.push(draft);
  numberLots(copy, P, D.today, isOff);
  $('edLot').value = draft.lot;
  const symbol = lotParts(draft.lot)?.symbol;
  const before = copy.filter(x => x.id !== draft.id && x.date < ED.date && x.code === code && facOf(x.kip) === fac && !isOff(x.date) && lotParts(x.lot)).sort((a, b) => b.date.localeCompare(a.date))[0];
  $('edLotMsg').textContent = !draft.lot ? 'Chưa có số trước đó: gõ mã lô lần đầu, từ đó app tự tăng.'
    : before ? `${before.date.slice(0, 4) !== ED.date.slice(0, 4) ? 'Năm mới, đánh lại từ 001' : 'Tự tăng'}. Lần chạy trước ngày ${dm(before.date)}: ${before.lot}` : symbol ? 'Tự tăng theo số đã có.' : '';
}
// dien thoai: chon nhanh san pham, chon ngay va ca ngay trong hop
function renderPick() {
  const box = $('edPick');
  box.hidden = !phone.matches || !!$('edName').value.trim();
  if (box.hidden) return;
  const sch = scheduled(), rank = p => shortOf(p, sch) > 0 ? RANK[levelsLeft(p, sch).level] ?? 8 : 9;
  box.innerHTML = Object.values(P).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'vi')).map(p => `<button type="button" class="chip${rank(p) < 9 ? ' need' : ''}" data-pick="${esc(p.code)}">${esc(p.name)}</button>`).join('');
}
function renderWhen() {
  const start = weekStartOf(ED.date), k = KIPS.find(x => x.k === ED.kip);
  $('edWhen').hidden = !phone.matches || ED.insert;
  $('edDays').innerHTML = DOW_SHORT.map((name, i) => { const d = addDays(start, i); return `<button type="button" class="day${isOff(d) ? ' off' : ''}" data-eday="${d}" aria-pressed="${d === ED.date}" ${isOff(d) ? 'disabled' : ''}>${name}<b>${d.slice(8)}</b></button>`; }).join('');
  $('edKips').innerHTML = KIPS.filter(x => !ME.factory || x.fac === ME.factory).map(x => {
    const has = S.items.filter(it => it.date === ED.date && it.kip === x.k && it.id !== ED.id).map(itemName).join(', ');
    const broken = S.down[ED.date + '|' + x.k];
    return `<button type="button" data-ekip="${x.k}" aria-pressed="${x.k === ED.kip}" ${broken ? 'disabled' : ''}>${FAC[x.fac]} · KIP ${x.k}<span>${broken ? 'máy hư' : esc(has) || 'đang trống'}</span></button>`;
  }).join('');
  $('edTitle').textContent = `${ED.insert ? 'Chen vào ' : ''}KIP ${ED.kip} – ${FAC[k.fac]}, ca ${k.ca}, ngày ${dmy(ED.date)}`;
  $('edSave').textContent = ED.insert ? 'Xem lịch mới' : phone.matches ? `Lưu vào KIP ${ED.kip}, ${dm(ED.date)}` : 'Lưu vào ca';
}
function moveEditor(date, kip) {
  const before = facOf(ED.kip);
  ED.date = date; ED.kip = kip;
  renderWhen();
  onProduct(!ED.id && !ED.qtyTouched && before !== facOf(kip));
}
function showOver() {
  const code = findCode($('edName').value), qty = parseInt($('edQty').value.replace(/[^\d]/g, ''), 10);
  let msg = '';
  if (qty && canJudge(code) && ED.date >= D.today) {
    const left = leftBefore(code, ED.id), extra = over(qty, left), label = esc(unitOf(P[code]).label);
    if (extra) msg = `${icon('warn', 14)}<span>${left > 0.5 ? `Chỉ còn thiếu ${fmt(left)} ${label}, dư ${fmt(extra)} ${label}` : `Món này không còn thiếu, dư ${fmt(extra)} ${label}`}. Vẫn lưu được.</span>`;
  }
  $('edOver').innerHTML = msg;
}
function renderNoteChips() {
  const all = [...new Set([...S.notes.filter(Boolean), ...ED.note])];
  $('noteChips').innerHTML = all.map(n => `<button type="button" class="chip" aria-pressed="${ED.note.has(n)}" data-note="${esc(n)}">${esc(n)}</button>`).join('');
}
function openEditor(date, kip, id, code, insert) {
  const it = id ? S.items.find(x => x.id === id) : null;
  const k = KIPS.find(x => x.k === kip);
  const parts = (it?.note || '').split(';').map(s => s.trim()).filter(Boolean);
  ED = { id, date, kip, note: new Set(parts.filter(n => S.notes.includes(n))), sterilTouched: !!(it && it.steril !== null && it.steril !== undefined) };
  ED.insert = !!insert;
  ED.notesTouched = !!it;
  ED.lotManual = !!(it && it.lot && !it.lotAuto);
  ED.qtyTouched = !!it;
  $('edName').value = it ? itemName(it) : code ? P[code].name : '';
  $('edLot').value = it?.lot || '';
  $('edNote').value = parts.filter(n => !S.notes.includes(n)).join('; ');
  setSteril(it?.steril ?? (it && P[it.code] ? sterilOf(it.code, k.fac) : ''));
  $('handGrid').innerHTML = HAND.map(([f, label]) => `<div class="nn-field"><label class="nn-label" for="h-${f}">${label}</label><div class="nn-input-wrap nn-input-md"><input class="nn-input" id="h-${f}" autocomplete="off" value="${esc(it?.[f] || '')}"></div></div>`).join('');
  $('handBox').open = HAND.some(([f]) => it?.[f]);
  $('edDelete').hidden = !it;
  renderWhen();
  renderNoteChips();
  onProduct(!it);
  if (it) $('edQty').value = fmt(it.qty);
  showOver();
  $('editor').showModal();
}
function saveEditor() {
  const name = $('edName').value.trim();
  const qty = parseInt($('edQty').value.replace(/[^\d]/g, ''), 10);
  if (!name) { $('edProdMsg').innerHTML = `${icon('warn', 14)}Chưa chọn sản phẩm.`; $('edName').focus(); return; }
  if (!qty) { $('edProdMsg').innerHTML = `${icon('warn', 14)}Chưa nhập sản lượng.`; $('edQty').focus(); return; }
  const code = findCode(name), fac = facOf(ED.kip);
  const typed = $('edSteril').value.trim();
  const item = ED.id ? S.items.find(x => x.id === ED.id) : { id: crypto.randomUUID(), date: ED.date, kip: ED.kip };
  if (!item) { $('editor').close(); toast('Lệnh này vừa bị người khác xóa.'); return; }
  const lot = $('edLot').value.trim().toUpperCase();
  Object.assign(item, {
    date: ED.date, kip: ED.kip, code, name: code ? '' : name, qty, lot, lotAuto: !ED.lotManual && lot && ED.date >= D.today ? '1' : '',
    steril: typed === (code ? sterilOf(code, fac) : '') ? null : typed,
    note: [...ED.note, $('edNote').value.trim()].filter(Boolean).join('; ')
  });
  for (const [f] of HAND) item[f] = $('h-' + f).value.trim();
  if (ED.insert) { $('editor').close(); previewShift(planInsert(ED.date, ED.kip, item)); return; }
  if (!ED.id) S.items.push(item);
  if (phone.matches) { S.day = ED.date; S.week = weekStartOf(ED.date); S.mob = 'lich'; }
  S.undo = null;
  $('editor').close(); render();
}

/* ---- doi lich trong mot cot kip: don den ngay trong dau tien, bo qua ngay nghi va ca may hu ---- */
const itemsAt = (date, kip) => S.items.filter(x => x.date === date && x.kip === kip);
function nextSlot(date, kip) {
  let d = addDays(date, 1);
  while (isOff(d) || S.down[d + '|' + kip]) d = addDays(d, 1);
  return d;
}
function pushChain(date, kip) {
  const moves = [];
  let cur = date, block = itemsAt(date, kip);
  while (block.length) {
    const nx = nextSlot(cur, kip), following = itemsAt(nx, kip);
    moves.push(...block.map(it => ({ it, to: nx })));
    block = following; cur = nx;
  }
  return moves;
}
const planInsert = (date, kip, item) => ({ type: 'insert', date, kip, add: item, remove: [], moves: pushChain(date, kip) });
const planDown = (date, kip) => ({ type: 'down', date, kip, remove: [], moves: pushChain(date, kip) });
function planPull(date, kip) {
  const moves = [];
  let cur = date, nx = nextSlot(date, kip);
  while (itemsAt(nx, kip).length) { moves.push(...itemsAt(nx, kip).map(it => ({ it, to: cur }))); cur = nx; nx = nextSlot(cur, kip); }
  return { type: 'pull', date, kip, remove: itemsAt(date, kip), moves };
}
const SHIFT_NAME = { insert: 'Chen món, lùi lịch', down: 'Máy hư ca này, lùi lịch', pull: 'Bỏ món, đôn lịch lên' };
const DAY = d => ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(d + 'T00:00:00Z').getUTCDay()] + ' ' + dm(d);
let PLAN = null;
function previewShift(plan) {
  PLAN = plan;
  const k = KIPS.find(x => x.k === plan.kip);
  const label = it => `${esc(itemName(it))} · ${fmt(it.qty)}`;
  const to = d => `<b>${DAY(d)}</b>${weekStartOf(d) !== weekStartOf(plan.date) ? ` <span class="nn-status nn-tone-warning">${icon('warn', 12)}sang tuần ${weekNo(weekStartOf(d))}</span>` : ''}`;
  const rows = [];
  if (plan.add) rows.push([label(plan.add), 'Món chen thêm', to(plan.date)]);
  if (plan.type === 'down') rows.push(['Máy hư', '', to(plan.date)]);
  rows.push(...plan.remove.map(it => [label(it), DAY(it.date), `<span class="nn-status nn-tone-danger">${icon('fail', 12)}Bỏ khỏi lịch</span>`]));
  rows.push(...plan.moves.map(m => [label(m.it), DAY(m.it.date), to(m.to)]));
  $('shiftTitle').textContent = `${SHIFT_NAME[plan.type]} – KIP ${plan.kip}, ${FAC[k.fac]} ca ${k.ca}`;
  $('shiftBody').innerHTML = `<div class="card-meta">Chỉ cột KIP ${plan.kip} thay đổi. Số lệnh ở lại theo ngày.${plan.remove.length ? ' Món bị bỏ trở lại danh sách thiếu.' : ''}</div>
    <div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Món</th><th>Ngày cũ</th><th>Ngày mới</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div>`;
  $('shift').showModal();
}
function applyShift() {
  S.undo = { items: S.items.map(x => ({ ...x })), down: { ...S.down } };
  const gone = new Set(PLAN.remove.map(x => x.id));
  S.items = S.items.filter(x => !gone.has(x.id));
  for (const m of PLAN.moves) { const it = S.items.find(x => x.id === m.it.id); if (it) it.date = m.to; }
  if (PLAN.add) S.items.push(PLAN.add);
  if (PLAN.type === 'down') S.down[PLAN.date + '|' + PLAN.kip] = true;
  PLAN = null;
  $('shift').close(); render(); toast('Đã đổi lịch. Bấm "Hoàn tác đổi lịch" nếu nhầm.');
}
let CELL = null;
function openCellMenu(date, kip) {
  const k = KIPS.find(x => x.k === kip), has = itemsAt(date, kip).length, broken = S.down[date + '|' + kip];
  CELL = { date, kip };
  $('cellTitle').textContent = `KIP ${kip} – ${FAC[k.fac]}, ca ${k.ca}, ngày ${dmy(date)}`;
  const btn = (act, title, note, on) => `<button class="nn-btn nn-btn-secondary nn-btn-md" data-act="${act}" ${on ? '' : 'disabled'}><div>${title}<span>${note}</span></div></button>`;
  $('cellBody').innerHTML = broken
    ? btn('up', 'Bỏ báo máy hư', 'Ca này trống trở lại, các ngày khác giữ nguyên', true)
    : btn('insert', 'Chen món, lùi lịch', 'Món mới vào ca này, món đang có và các ngày sau lùi lại', true)
    + btn('down', 'Máy hư ca này', 'Ca này nghỉ, món đang có và các ngày sau lùi lại', true)
    + btn('pull', 'Bỏ món, đôn lịch lên', 'Bỏ món của ca này, các ngày sau đôn lên', has);
  $('cellMenu').showModal();
}
$('cellBody').onclick = e => {
  const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
  const { date, kip } = CELL;
  $('cellMenu').close();
  if (act === 'insert') openEditor(date, kip, null, '', true);
  else if (act === 'down') previewShift(planDown(date, kip));
  else if (act === 'pull') previewShift(planPull(date, kip));
  else { S.undo = { items: S.items.map(x => ({ ...x })), down: { ...S.down } }; delete S.down[date + '|' + kip]; render(); }
};
$('cellClose').onclick = () => $('cellMenu').close();
$('shiftCancel').onclick = () => { PLAN = null; $('shift').close(); };
$('shiftOk').onclick = applyShift;
$('undoShift').onclick = () => { if (!S.undo) return; S.items = S.undo.items; S.down = S.undo.down; S.undo = null; render(); toast('Đã hoàn tác'); };

/* ---- dien thoai: cham vao mot lenh ---- */
let ITEM = null;
function openItemMenu(id) {
  const it = S.items.find(x => x.id === id);
  if (!it) return;
  ITEM = it;
  $('itemTitle').textContent = `${itemName(it)} · ${fmt(it.qty)}`;
  const btn = (act, label, tone = 'secondary') => `<button class="nn-btn nn-btn-${tone} nn-btn-lg" data-im="${act}">${label}</button>`;
  $('itemBody').innerHTML = btn('edit', 'Sửa sản lượng, mã lô, ghi chú')
    + (it.date >= D.today ? btn('insert', 'Chen món, lùi lịch') + btn('down', 'Máy hư ca này') + btn('pull', 'Bỏ món, đôn lịch lên') : '')
    + btn('del', 'Xóa lệnh', 'danger');
  $('itemMenu').showModal();
}
$('itemBody').onclick = e => {
  const act = e.target.closest('[data-im]')?.dataset.im; if (!act) return;
  const { id, date, kip } = ITEM;
  $('itemMenu').close();
  if (act === 'edit') openEditor(date, kip, id);
  else if (act === 'insert') openEditor(date, kip, null, '', true);
  else if (act === 'down') previewShift(planDown(date, kip));
  else if (act === 'pull') previewShift(planPull(date, kip));
  else { S.undo = { items: S.items.map(x => ({ ...x })), down: { ...S.down } }; S.items = S.items.filter(x => x.id !== id); render(); toast('Đã xóa. Bấm "Hoàn tác đổi lịch" nếu nhầm.'); }
};
$('itemClose').onclick = () => $('itemMenu').close();
// "Xep lich" tu danh sach thieu: goi y ca trong dau tien tu hom nay
function planFromList(code) {
  const p = P[code], facs = ME.factory ? [ME.factory] : S.fac !== 'all' ? [S.fac] : p.ran.length ? p.ran : ['LL', 'BC'];
  const kips = KIPS.filter(k => facs.includes(k.fac));
  let date = D.today > S.week && D.today <= addDays(S.week, 6) ? D.today : S.week;
  if (date < D.today) date = D.today;
  for (let i = 0; i < 14; i++, date = addDays(date, 1)) {
    const free = !isOff(date) && kips.find(k => !S.down[date + '|' + k.k] && !S.items.some(x => x.date === date && x.kip === k.k));
    if (free) return openEditor(date, free.k, null, code);
  }
  openEditor(D.today, kips[0].k, null, code);
}

/* ---- su kien ---- */
$('prev').onclick = () => { S.week = addDays(S.week, -7); render(); };
$('next').onclick = () => { S.week = addDays(S.week, 7); render(); };
$('facSeg').onclick = e => { const f = e.target.dataset.f; if (f) { S.fac = f; render(); } };
$('showAll').onchange = e => { S.showAll = e.target.checked; render(); };
let armed = 0;
$('clearWeek').onclick = () => {
  if (!armed) { $('clearWeek').textContent = 'Bấm lần nữa để xóa'; armed = setTimeout(() => { armed = 0; $('clearWeek').textContent = 'Xóa tuần này'; }, 3000); return; }
  clearTimeout(armed); armed = 0; $('clearWeek').textContent = 'Xóa tuần này';
  const a = S.week, b = addDays(a, 6);
  S.items = S.items.filter(x => x.date < a || x.date > b); S.undo = null;
  for (const x of Object.keys(S.down)) if (x >= a && x.slice(0, 10) <= b) delete S.down[x];
  render(); toast('Đã xóa lịch tuần ' + weekNo(S.week));
};
const onBoardClick = e => {
  const day = e.target.closest('[data-day]');
  if (day) { S.day = day.dataset.day; render(); return; }
  if (!can('edit')) return;
  const add = e.target.closest('[data-add]'), it = e.target.closest('[data-item]');
  const chg = e.target.closest('[data-change]');
  if (chg) { const [date, kip] = chg.dataset.change.split('|'); openCellMenu(date, kip); }
  else if (add) { const [date, kip] = add.dataset.add.split('|'); openEditor(date, kip, null); }
  else if (it) { if (phone.matches) openItemMenu(it.dataset.item); else { const x = S.items.find(v => v.id === it.dataset.item); openEditor(x.date, x.kip, x.id); } }
};
const onBoardChange = e => {
  if (e.target.dataset.order) { const v = e.target.value.trim(); if (v) S.orders[e.target.dataset.order] = v.slice(0, 20); else delete S.orders[e.target.dataset.order]; render(); }
  if (e.target.dataset.off) { S.off[e.target.dataset.off] = e.target.checked; render(); }
};
for (const id of ['board', 'dayView']) { $(id).addEventListener('click', onBoardClick); $(id).addEventListener('change', onBoardChange); }
document.addEventListener('dragstart', e => {
  const c = e.target.closest?.('[data-code], [data-item]');
  if (!c) return;
  e.dataTransfer.setData('text/plain', c.dataset.code ? 'code:' + c.dataset.code : 'item:' + c.dataset.item);
  e.dataTransfer.effectAllowed = 'copyMove';
});
$('board').addEventListener('dragover', e => { const td = e.target.closest('td.slot'); if (td) { e.preventDefault(); td.classList.add('over'); } });
$('board').addEventListener('dragleave', e => { const td = e.target.closest('td.slot'); if (td && !td.contains(e.relatedTarget)) td.classList.remove('over'); });
$('board').addEventListener('drop', e => {
  const td = e.target.closest('td.slot'); if (!td) return;
  e.preventDefault(); td.classList.remove('over');
  if (!can('edit')) return;
  if (S.down[td.dataset.date + '|' + td.dataset.kip]) { toast('Ca này đang báo máy hư, không xếp được.'); return; }
  S.undo = null;
  const [type, val] = e.dataTransfer.getData('text/plain').split(':');
  const { date, kip } = td.dataset, fac = facOf(kip);
  if (type === 'item') {
    const it = S.items.find(x => x.id === val); if (it) { it.date = date; it.kip = kip; render(); }
  } else if (type === 'code' && P[val]) {
    const qty = defaultQty(val, fac);
    if (qty === '') { openEditor(date, kip, null, val); return; }
    const extra = canJudge(val) && date >= D.today ? over(qty, leftBefore(val)) : 0;
    S.items.push({ id: crypto.randomUUID(), date, kip, code: val, name: '', qty, lot: '', lotAuto: '1', note: defaultNotes(val).join('; '), steril: null });
    render(); toast(`Đã xếp ${P[val].name} ${fmt(qty)} vào KIP ${kip}.${extra ? ` Dư ${fmt(extra)} so với phần còn thiếu.` : ''} Bấm vào ô để sửa.`);
  }
});
$('edName').addEventListener('input', () => onProduct(true));
$('edSteril').addEventListener('change', () => { ED.sterilTouched = true; });
$('qtyChips').onclick = e => { if (e.target.dataset.qty) { ED.qtyTouched = true; $('edQty').value = fmt(+e.target.dataset.qty); showOver(); } };
$('edQty').addEventListener('input', () => { ED.qtyTouched = true; showOver(); });
$('edLot').addEventListener('input', () => { ED.lotManual = !!$('edLot').value.trim(); showLot(); });
$('edLotAuto').onclick = () => { ED.lotManual = false; showLot(); };
$('edPick').onclick = e => { const code = e.target.closest('[data-pick]')?.dataset.pick; if (code) { $('edName').value = P[code].name; onProduct(true); } };
$('edDays').onclick = e => { const b = e.target.closest('[data-eday]'); if (b) moveEditor(b.dataset.eday, ED.kip); };
$('edKips').onclick = e => { const b = e.target.closest('[data-ekip]'); if (b) moveEditor(ED.date, b.dataset.ekip); };
$('list').addEventListener('click', e => { const code = e.target.closest('[data-plan]')?.dataset.plan; if (code) planFromList(code); });
$('list').addEventListener('click', e => { const code = e.target.closest('[data-calc]')?.dataset.calc; if (code) openCalc(code); });
$('calcClose').onclick = () => $('calc').close();
$('noteChips').onclick = e => {
  const n = e.target.dataset.note; if (!n) return;
  ED.notesTouched = true;
  ED.note.has(n) ? ED.note.delete(n) : ED.note.add(n); renderNoteChips();
};
$('edSave').onclick = saveEditor;
$('edCancel').onclick = () => $('editor').close();
$('edDelete').onclick = () => { S.undo = null; S.items = S.items.filter(x => x.id !== ED.id); $('editor').close(); render(); toast('Đã xóa lệnh'); };
$('editor').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); saveEditor(); } });
