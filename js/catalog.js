'use strict';
// Tab Danh muc: Quan tri them, sua, xoa ngay trong app; Ke hoach chi xem.
// Moi lan sua la mot ban danh muc moi (bang loads, loai 'catalog'); may chu chi cho Quan tri ghi.
let catView = 'prod', catDirty = false, PE = null, RE = null;
const isAdmin = () => ME?.role === 'admin';
const catData = () => S.loads.catalog?.data.catalog || null;

// so kieu Viet Nam: 1.250 la mot nghin hai tram nam muoi, 1,25 la so le
const numIn = v => typeof v === 'number' ? v.toLocaleString('vi-VN', { maximumFractionDigits: 12 }) : '';
function parseNum(text) {
  let t = String(text).replace(/\s/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^\d*\.?\d+$/.test(t) ? Number(t) : NaN;
}
// o so chua sua thi giu nguyen so goc, khong lam tron lai
const readNum = el => el.dataset.v !== undefined && el.value === numIn(Number(el.dataset.v)) ? Number(el.dataset.v) : parseNum(el.value);
const tpInfo = () => Object.fromEntries((S.loads.don?.data.rows || []).map(r => [r.tp, r]));
const sterilAt = (code, nm) => (S.steril.find(x => x.code === code && x.nm === nm) || {}).prog || '';

/* ---- ve ---- */
function renderCatalogView() {
  const c = catData(), admin = isAdmin();
  document.querySelectorAll('#catSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === catView)));
  const plain = ['other', 'steril', 'notes'].includes(catView);
  $('catAdd').hidden = !admin || !c || plain;
  $('catAdd').textContent = catView === 'rate' ? 'Thêm hệ số' : 'Thêm sản phẩm';
  $('catImport').hidden = !admin;
  $('catExport').hidden = !c;
  $('catFindBox').hidden = !c || plain;
  if (!c) { $('catBody').innerHTML = `<div class="card-meta">Chưa có danh mục. ${admin ? 'Bấm "Nạp từ Excel", chọn file DANH_MUC_APP.xlsx.' : 'Báo Quản trị nạp danh mục.'}</div>`; return; }
  if (catView === 'other') { if (!catDirty) renderOther(c); return; }
  if (catView === 'steril' || catView === 'notes') { if (!catDirty) renderNames(c); return; }
  catView === 'rate' ? renderRates(c) : renderProducts(c);
}
function renderProducts(c) {
  const q = $('catFind').value.trim().toLowerCase();
  const nTp = {};
  for (const m of Object.values(c.tpMap)) for (const b of Object.keys(m)) nTp[b] = (nTp[b] || 0) + 1;
  const list = Object.entries(c.products).filter(([code, p]) => !q || `${code} ${p.name} ${p.full}`.toLowerCase().includes(q))
    .sort((a, b) => a[1].name.localeCompare(b[1].name, 'vi'));
  const rows = list.map(([code, p]) => `<tr>
    <td class="nn-mono">${esc(code)}</td>
    <td><b>${esc(p.name)}</b><div class="card-meta">${esc(p.full)}</div></td>
    <td>${esc(p.unit)}</td>
    <td>${c.bom[code] ? c.bom[code].length + ' dòng' : `<span class="nn-status nn-tone-warning">${icon('warn')}Chưa có</span>`}</td>
    <td>${nTp[code] || '—'}</td>
    <td>${esc(sterilAt(code, 'LL') || '—')}</td>
    <td>${esc(sterilAt(code, 'BC') || '—')}</td>
    <td><button class="nn-btn nn-btn-secondary nn-btn-sm" data-prod="${esc(code)}">${isAdmin() ? 'Sửa' : 'Xem'}</button></td></tr>`).join('');
  $('catBody').innerHTML = `<div class="card-meta">${list.length} bán thành phẩm. Mở một dòng để xem tên, sản lượng hay chạy, tiệt trùng, màu, định mức, thành phần và hệ số.</div>
    <div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Mã BTP</th><th>Tên</th><th>ĐVT</th><th>Định mức</th><th>Mã TP</th><th>Tiệt trùng Lò Lu</th><th>Tiệt trùng Bình Chiểu</th><th></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8">Không tìm thấy.</td></tr>'}</tbody></table></div>`;
}
// hai danh sach ten: chuong trinh tiet trung va ghi chu chon nhanh
function renderNames(c) {
  const sterilTab = catView === 'steril', admin = isAdmin(), list = sterilTab ? programList() : S.notes.filter(Boolean);
  const count = name => sterilTab ? new Set(S.steril.filter(x => x.prog === name && c.products[x.code]).map(x => x.code)).size
    : Object.values(c.products).filter(p => (p.notes || []).includes(name)).length;
  $('catBody').innerHTML = `<div class="card-meta">${sterilTab ? 'Danh sách hiện ở ô xổ xuống khi chọn tiệt trùng.' : 'Danh sách ghi chú để chọn nhanh trên lịch và trong sản phẩm.'} Sửa tên ở đây thì sản phẩm đang dùng đổi theo.</div>
    ${admin ? `<div class="add-row"><span class="nn-input-wrap nn-input-lg"><input class="nn-input" id="nameNew" placeholder="${sterilTab ? 'Ví dụ: 1.5 bar, time 30' : 'Ghi chú mới'}" aria-label="${sterilTab ? 'Chương trình tiệt trùng mới' : 'Ghi chú mới'}" autocomplete="off"></span><button class="nn-btn nn-btn-primary nn-btn-lg" data-nameadd>Thêm</button></div>` : ''}
    <div id="nameErr" role="alert"></div>
    ${list.map((n, i) => `<div class="name-row"><div><b>${esc(n)}</b><div class="card-meta">${count(n) ? 'Đang dùng ở ' + count(n) + ' sản phẩm' : 'Chưa dùng'}</div></div>${admin ? `<span class="acts"><button class="nn-btn nn-btn-ghost nn-btn-md" data-rename="${i}">Sửa</button><button class="nn-btn nn-btn-ghost nn-btn-md" data-remove="${i}">Bỏ</button></span>` : ''}</div>`).join('') || '<div class="card-meta">Chưa có dòng nào.</div>'}`;
}
async function changeNames(label, list, renameFrom, renameTo) {
  const sterilTab = catView === 'steril';
  if (sterilTab) {
    S.programs = list;
    if (renameFrom !== undefined) {
      for (const x of S.steril) if (x.prog === renameFrom) x.prog = renameTo;
      for (const it of S.items) if (it.steril === renameFrom) it.steril = renameTo;
    }
  } else S.notes = list;
  catDirty = false;
  return commit(label, cat => {
    if (!sterilTab && renameFrom !== undefined) for (const p of Object.values(cat.products)) if (p.notes) p.notes = p.notes.map(n => n === renameFrom ? renameTo : n);
  });
}
async function nameClick(b) {
  const sterilTab = catView === 'steril', list = sterilTab ? programList() : S.notes.filter(Boolean), c = catData();
  const taken = (v, at) => list.some((n, i) => i !== at && n.toLowerCase() === v.toLowerCase());
  if (b.dataset.nameadd !== undefined) {
    const v = $('nameNew').value.trim();
    if (!v) return errBox('nameErr', 'Chưa gõ nội dung.');
    if (taken(v, -1) || v.includes('|') || v.includes(';')) return errBox('nameErr', taken(v, -1) ? 'Đã có trong danh sách.' : 'Không dùng dấu ; hoặc |.');
    b.disabled = true;
    if (await changeNames('thêm ' + v, [...list, v])) toast('Đã thêm ' + v);
    return;
  }
  if (b.dataset.rename !== undefined) {
    const i = +b.dataset.rename, row = b.closest('.name-row');
    catDirty = true;
    row.innerHTML = `<span class="nn-input-wrap nn-input-md" style="flex:1"><input class="nn-input" id="nameEdit" value="${esc(list[i])}" aria-label="Tên mới"></span><button class="nn-btn nn-btn-primary nn-btn-md" data-namesave="${i}">Lưu</button>`;
    $('nameEdit').focus();
    return;
  }
  if (b.dataset.namesave !== undefined) {
    const i = +b.dataset.namesave, v = $('nameEdit').value.trim();
    if (!v || taken(v, i) || v.includes('|') || v.includes(';')) return errBox('nameErr', !v ? 'Chưa gõ nội dung.' : taken(v, i) ? 'Đã có trong danh sách.' : 'Không dùng dấu ; hoặc |.');
    const next = list.slice(); next[i] = v;
    b.disabled = true;
    if (await changeNames('sửa tên ' + v, next, list[i], v)) toast('Đã lưu');
    return;
  }
  if (b.dataset.remove !== undefined) {
    const i = +b.dataset.remove, name = list[i];
    const used = sterilTab ? S.steril.some(x => x.prog === name && c.products[x.code]) : Object.values(c.products).some(p => (p.notes || []).includes(name));
    if (used) return errBox('nameErr', `Đang có sản phẩm dùng "${name}". Đổi ở sản phẩm trước rồi mới bỏ.`);
    if (rateArmed !== 'name' + i) { rateArmed = 'name' + i; b.textContent = 'Bấm lần nữa'; return; }
    rateArmed = '';
    if (await changeNames('bỏ ' + name, list.filter((_, k) => k !== i))) toast('Đã bỏ ' + name);
  }
}
function renderRates(c) {
  const q = $('catFind').value.trim().toLowerCase(), tp = tpInfo(), admin = isAdmin();
  const name = b => c.products[b]?.name || b;
  const list = [];
  for (const [t, m] of Object.entries(c.tpMap)) for (const [b, k] of Object.entries(m)) list.push({ t, b, k, name: tp[t]?.name || '', unit: tp[t]?.unit || '' });
  const shownList = list.filter(x => !q || `${x.t} ${x.name} ${x.b} ${name(x.b)}`.toLowerCase().includes(q))
    .sort((a, b) => name(a.b).localeCompare(name(b.b), 'vi') || a.t.localeCompare(b.t));
  const missing = D.unmapped.length ? `<div class="nn-label">Thành phẩm đang thiếu, chưa có hệ số (${D.unmapped.length})</div>
    <div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Mã TP</th><th>Tên thành phẩm</th><th>Còn thiếu</th><th></th></tr></thead><tbody>
    ${D.unmapped.map(x => `<tr><td class="nn-mono">${esc(x.code)}</td><td>${esc(x.name)}</td><td>${fmt(x.short)} ${esc(x.unit)}</td><td>${admin ? `<button class="nn-btn nn-btn-secondary nn-btn-sm" data-newrate="${esc(x.code)}">Thêm hệ số</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '';
  $('catBody').innerHTML = `<div class="card-meta"><b>Hệ số</b> là số đơn vị bán thành phẩm cần để làm ra 1 đơn vị thành phẩm. Ví dụ thành phẩm đóng lốc 4 chai thì hệ số là 4; thành phẩm tính theo chai thì hệ số là 1.</div>
    ${missing}
    <div class="nn-label">Hệ số đang dùng (${list.length})</div>
    <div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Mã TP</th><th>Tên thành phẩm</th><th>ĐVT</th><th>Bán thành phẩm</th><th>Hệ số</th><th></th></tr></thead><tbody>
    ${shownList.map(x => `<tr><td class="nn-mono">${esc(x.t)}</td><td>${esc(x.name || '—')}</td><td>${esc(x.unit || '—')}</td><td>${esc(name(x.b))}</td><td><b>${numIn(x.k)}</b></td>
      <td><span class="acts">${admin ? `<button class="nn-btn nn-btn-secondary nn-btn-sm" data-rate="${esc(x.t)}|${esc(x.b)}">Sửa</button><button class="nn-btn nn-btn-ghost nn-btn-sm" data-ratedel="${esc(x.t)}|${esc(x.b)}">Bỏ</button>` : ''}</span></td></tr>`).join('') || '<tr><td colspan="6">Không tìm thấy.</td></tr>'}
    </tbody></table></div>`;
}
const field = (id, label, value, extra = '') => `<div class="nn-field"><label class="nn-label" for="${id}">${label}</label><div class="nn-input-wrap nn-input-md"><input class="nn-input" id="${id}" value="${esc(value)}" autocomplete="off" ${extra}></div></div>`;
const area = (id, label, value, off) => `<div class="nn-field full"><label class="nn-label" for="${id}">${label}</label><textarea id="${id}" ${off}>${esc(value)}</textarea></div>`;
function renderOther(c) {
  const off = isAdmin() ? '' : 'disabled';
  $('catBody').innerHTML = `<div class="foot-grid">
    ${field('oCompany', 'Tên công ty trên phiếu', S.form.company, off)}
    ${field('oFormCode', 'Mã biểu mẫu', S.form.code, off)}
    ${field('oVersion', 'Lần ban hành', S.form.version, off)}
    ${field('oDate', 'Ngày ban hành', S.form.date, off)}
    ${field('oSigner', 'Người ký phiếu (Quản đốc nhà máy)', S.signer, off)}
    ${area('oFoot', 'Lưu ý cuối phiếu (mỗi dòng một ý)', S.footNotes, off)}
    ${field('oWhBC', 'Mã kho tồn BTP Bình Chiểu', c.cfg.whse.BC, off)}
    ${field('oWhLL', 'Mã kho tồn BTP Lò Lu', c.cfg.whse.LL, off)}
    ${field('oWhTP', 'Mã kho thành phẩm', c.cfg.whse.TP, off)}
    ${field('oOwner', 'Chủ hàng được tính tồn NVL', c.cfg.owner, off)}
  </div>
  ${isAdmin() ? '<div><button class="nn-btn nn-btn-primary nn-btn-md" id="oSave">Lưu thay đổi</button></div><div id="oErr" role="alert"></div>' : ''}`;
}

/* ---- luu ---- */
// so hai ban danh muc khong phu thuoc thu tu khoa
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);
// kiem khong co ai vua sua, luu cai dat, roi ghi ban danh muc moi neu co doi
async function commit(label, mutate) {
  try {
    await sync();
    const latest = await DB.latest('catalog');
    if (latest.id !== S.loads.catalog.id) throw new Error('conflict');
    clearTimeout(settingsTimer);
    if (!(await saveSettings())) return false;
    const next = JSON.parse(JSON.stringify(latest.data.catalog));
    mutate?.(next);
    const used = new Set(Object.values(next.bom).flatMap(l => l.map(x => x[0])));
    for (const m of Object.keys(next.mat)) if (!used.has(m)) delete next.mat[m];
    if (stable(next) !== stable(latest.data.catalog)) {
      await DB.addLoad({ kind: 'catalog', file_name: 'Sửa trong app: ' + label, data: { catalog: next, settings: settingsData(), schedule: [], orders: [] } });
    }
    catDirty = false;
    await reload(); render();
    return true;
  } catch (e) { catDirty = false; await recover(e); return false; }
}

/* ---- hop san pham ---- */
const removeBtn = () => '<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm adm" data-del>Bỏ</button>';
const cellIn = (cls, value, extra = '') => `<input class="${cls}" value="${esc(value)}" autocomplete="off" ${extra}>`;
const numCell = (cls, v, label) => cellIn(cls, numIn(v), `inputmode="decimal" aria-label="${label}"${typeof v === 'number' ? ` data-v="${v}"` : ''}`);
const unitSelect = unit => `<select class="bUnit" aria-label="Đơn vị tính">${[...new Set([...Object.keys(UNITS), unit].filter(Boolean))].map(u => `<option${u === unit ? ' selected' : ''}>${esc(u)}</option>`).join('')}</select>`;
const bomRow = (m = '', name = '', unit = 'Gram', q) => `<tr><td>${cellIn('bCode', m, 'list="matList" aria-label="Mã NVL"')}</td><td>${cellIn('bName', name, 'aria-label="Tên NVL"')}</td><td>${unitSelect(unit)}</td><td>${numCell('bQty', q, 'Định mức')}</td><td>${removeBtn()}</td></tr>`;
const compRow = (self, child = '', q) => `<tr><td><select class="cCode" aria-label="Bán thành phẩm thành phần"><option value="">Chọn</option>${Object.entries(catData().products).filter(([b]) => b !== self).sort((a, b) => a[1].name.localeCompare(b[1].name, 'vi')).map(([b, p]) => `<option value="${esc(b)}"${b === child ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></td><td>${numCell('cQty', q, 'Lượng')}</td><td>${removeBtn()}</td></tr>`;
const rateRow = (t = '', k) => `<tr><td>${cellIn('rCode', t, 'list="tpList" aria-label="Mã thành phẩm"')}</td><td class="card-meta rName">${esc(tpInfo()[t]?.name || '')}</td><td>${numCell('rQty', k, 'Hệ số')}</td><td>${removeBtn()}</td></tr>`;

function openProduct(code) {
  const c = catData(), isNew = !code;
  const p = c.products[code] || { name: '', full: '', unit: 'Chai', group: '', slip: true, qty: { LL: [], BC: [] } };
  PE = { code, isNew, armed: false };
  $('prodTitle').textContent = isNew ? 'Thêm bán thành phẩm' : p.name;
  $('pCode').value = code || ''; $('pCode').readOnly = !isNew;
  $('pUnit').value = p.unit; $('pName').value = p.name; $('pFull').value = p.full; $('pGroup').value = p.group;
  $('pSlip').checked = p.slip;
  $('pQtyLL').value = p.qty.LL.map(numIn).join('; '); $('pQtyBC').value = p.qty.BC.map(numIn).join('; ');
  $('pSterilLL').innerHTML = programOptions(code ? sterilAt(code, 'LL') : '', 'Chưa chọn');
  $('pSterilBC').innerHTML = programOptions(code ? sterilAt(code, 'BC') : '', 'Chưa chọn');
  $('pLotLL').value = p.lot?.LL || ''; $('pLotBC').value = p.lot?.BC || '';
  $('pNotes').innerHTML = [...new Set([...S.notes.filter(Boolean), ...(p.notes || [])])].map(n => `<button type="button" class="chip" data-pnote="${esc(n)}" aria-pressed="${(p.notes || []).includes(n)}">${esc(n)}</button>`).join('') || '<span class="card-meta">Thêm ghi chú ở mục Ghi chú.</span>';
  const color = S.colors[code] || { c: '', row: false };
  $('pColor').innerHTML = Object.entries(COLORS).map(([k, t]) => `<option value="${k}"${k === color.c ? ' selected' : ''}>${t}</option>`).join('');
  $('pRow').checked = color.row;
  $('pBom').innerHTML = (c.bom[code] || []).map(([m, q]) => bomRow(m, c.mat[m]?.name, c.mat[m]?.unit, q)).join('');
  $('pComp').innerHTML = (c.comps[code] || []).map(([b, q]) => compRow(code, b, q)).join('');
  $('pRate').innerHTML = Object.entries(c.tpMap).filter(([, m]) => code in m).map(([t, m]) => rateRow(t, m[code])).join('');
  $('matList').innerHTML = Object.entries(c.mat).map(([m, x]) => `<option value="${esc(m)}">${esc(x.name)}</option>`).join('');
  $('tpList').innerHTML = Object.values(tpInfo()).map(x => `<option value="${esc(x.tp)}">${esc(x.name)}</option>`).join('');
  $('groupList').innerHTML = [...new Set(Object.values(c.products).map(x => x.group).filter(Boolean))].map(g => `<option value="${esc(g)}">`).join('');
  $('pDelete').textContent = 'Xóa sản phẩm';
  errBox('pErr', '');
  const admin = isAdmin(), dlg = $('prodDlg');
  dlg.querySelectorAll('input, select, [data-pnote]').forEach(x => { x.disabled = !admin; });
  dlg.querySelectorAll('.adm').forEach(x => { x.hidden = !admin; });
  $('pDelete').hidden = !admin || isNew;
  $('pCancel').textContent = admin ? 'Hủy' : 'Đóng';
  dlg.showModal();
}
const rowsOf = id => [...$(id).querySelectorAll('tr')];
function readProduct() {
  const c = catData(), code = $('pCode').value.trim(), name = $('pName').value.trim(), unit = $('pUnit').value.trim();
  const fail = m => { throw new Error(m); };
  if (!/^[0-9A-Za-z._-]{3,20}$/.test(code)) fail('Mã BTP gồm 3 đến 20 chữ hoặc số, không dấu, không cách.');
  if (PE.isNew && c.products[code]) fail('Mã BTP này đã có.');
  if (!name) fail('Chưa nhập tên trên phiếu.');
  if (!unit) fail('Chưa nhập đơn vị tính.');
  const list = (id, label) => $(id).value.split(';').map(s => s.trim()).filter(Boolean).map(s => { const n = parseNum(s); if (!(n > 0)) fail(`${label}: "${s}" không phải số. Nhiều số cách nhau bằng dấu chấm phẩy.`); return n; });
  const qty = { LL: list('pQtyLL', 'Sản lượng hay chạy Lò Lu'), BC: list('pQtyBC', 'Sản lượng hay chạy Bình Chiểu') };
  const bom = [], mats = {}, comps = [], rates = [], seen = new Set();
  const once = (key, label) => { if (seen.has(key)) fail(label + ' bị lặp.'); seen.add(key); };
  for (const tr of rowsOf('pBom')) {
    const v = cls => tr.querySelector('.' + cls);
    const m = v('bCode').value.trim();
    if (!m && !v('bQty').value.trim()) continue;
    if (!m) fail('Định mức có dòng chưa nhập mã NVL.');
    once('b' + m, 'Mã NVL ' + m);
    const q = readNum(v('bQty'));
    if (!(q > 0)) fail(`Định mức của ${m} phải là số lớn hơn 0.`);
    if (!v('bName').value.trim()) fail(`Chưa nhập tên NVL ${m}.`);
    bom.push([m, q]); mats[m] = { name: v('bName').value.trim(), unit: v('bUnit').value };
  }
  for (const tr of rowsOf('pComp')) {
    const b = tr.querySelector('.cCode').value, el = tr.querySelector('.cQty');
    if (!b && !el.value.trim()) continue;
    if (!b) fail('Thành phần có dòng chưa chọn bán thành phẩm.');
    once('c' + b, 'Thành phần');
    if ((c.comps[b] || []).some(x => x[0] === code)) fail(`${c.products[b].name} đang dùng món này làm thành phần, không chọn ngược lại được.`);
    const q = readNum(el);
    if (!(q > 0)) fail('Lượng thành phần phải là số lớn hơn 0.');
    comps.push([b, q]);
  }
  for (const tr of rowsOf('pRate')) {
    const t = tr.querySelector('.rCode').value.trim(), el = tr.querySelector('.rQty');
    if (!t && !el.value.trim()) continue;
    if (!t) fail('Hệ số có dòng chưa nhập mã thành phẩm.');
    once('r' + t, 'Mã thành phẩm ' + t);
    const q = readNum(el);
    if (!(q > 0)) fail(`Hệ số của ${t} phải là số lớn hơn 0.`);
    rates.push([t, q]);
  }
  const lot = { LL: $('pLotLL').value.trim().toUpperCase(), BC: $('pLotBC').value.trim().toUpperCase() };
  if (Object.values(lot).some(v => v && !/^[A-ZĐ0-9]{1,8}$/.test(v))) fail('Ký hiệu mã lô gồm chữ và số viết liền, tối đa 8 ký tự.');
  const notes = [...$('pNotes').querySelectorAll('[data-pnote][aria-pressed="true"]')].map(b => b.dataset.pnote);
  const product = { name, full: $('pFull').value.trim() || name, unit, group: $('pGroup').value.trim(), slip: $('pSlip').checked, qty, lot, notes };
  return { code, product, bom, mats, comps, rates };
}
async function saveProduct() {
  let x;
  try { x = readProduct(); } catch (e) { return errBox('pErr', e.message); }
  const { code, product } = x;
  for (const nm of ['LL', 'BC']) {
    const prog = $('pSteril' + nm).value.trim(), old = S.steril.find(s => s.code === code && s.nm === nm);
    if (old) { old.prog = prog; old.name = product.name; } else if (prog) S.steril.push({ code, name: product.name, nm, prog });
  }
  const color = $('pColor').value;
  if (color) S.colors[code] = { c: color, row: $('pRow').checked }; else delete S.colors[code];
  $('pSave').disabled = true;
  const done = await commit(product.name, cat => {
    cat.products[code] = product;
    if (x.bom.length) cat.bom[code] = x.bom; else delete cat.bom[code];
    Object.assign(cat.mat, x.mats);
    if (x.comps.length) cat.comps[code] = x.comps; else delete cat.comps[code];
    for (const [t, m] of Object.entries(cat.tpMap)) { delete m[code]; if (!Object.keys(m).length) delete cat.tpMap[t]; }
    for (const [t, k] of x.rates) (cat.tpMap[t] || (cat.tpMap[t] = {}))[code] = k;
  });
  $('pSave').disabled = false;
  if (done) { $('prodDlg').close(); toast('Đã lưu ' + product.name); }
}
async function deleteProduct() {
  const c = catData(), code = PE.code;
  if (S.items.some(it => it.code === code)) return errBox('pErr', 'Món này đã có trong lịch nên không xóa được. Muốn ẩn khỏi danh sách chọn thì bỏ dấu "Luôn có trong danh sách".');
  const parent = Object.entries(c.comps).find(([, l]) => l.some(y => y[0] === code));
  if (parent) return errBox('pErr', `Đang là thành phần của ${c.products[parent[0]]?.name || parent[0]}, hãy bỏ ở đó trước.`);
  if (!PE.armed) { PE.armed = true; $('pDelete').textContent = 'Bấm lần nữa: xóa cả định mức, hệ số'; return; }
  const name = c.products[code].name;
  S.steril = S.steril.filter(s => s.code !== code); delete S.colors[code];
  const done = await commit('xóa ' + name, cat => {
    delete cat.products[code]; delete cat.bom[code]; delete cat.comps[code];
    for (const [t, m] of Object.entries(cat.tpMap)) { delete m[code]; if (!Object.keys(m).length) delete cat.tpMap[t]; }
  });
  if (done) { $('prodDlg').close(); toast('Đã xóa ' + name); }
}

/* ---- hop he so ---- */
function openRate(tp = '', btp = '') {
  const c = catData();
  RE = { tp, btp };
  $('rateTitle').textContent = btp ? 'Sửa hệ số' : 'Thêm hệ số';
  $('rTp').value = tp; $('rTp').readOnly = !!btp;
  $('rBtp').innerHTML = '<option value="">Chọn</option>' + Object.entries(c.products).sort((a, b) => a[1].name.localeCompare(b[1].name, 'vi')).map(([b, p]) => `<option value="${esc(b)}"${b === btp ? ' selected' : ''}>${esc(p.name)} (${esc(p.unit)})</option>`).join('');
  $('rBtp').disabled = !!btp;
  const k = c.tpMap[tp]?.[btp];
  $('rK').value = numIn(k);
  if (k !== undefined) $('rK').dataset.v = k; else delete $('rK').dataset.v;
  $('tpList').innerHTML = Object.values(tpInfo()).map(x => `<option value="${esc(x.tp)}">${esc(x.name)}</option>`).join('');
  errBox('rErr', '');
  rateHint();
  $('rateDlg').showModal();
}
function rateHint() {
  const t = tpInfo()[$('rTp').value.trim()], p = catData().products[$('rBtp').value], k = readNum($('rK'));
  $('rHint').textContent = (t ? t.name + '. ' : '') + (p && k > 0 ? `1 ${t?.unit || 'đơn vị thành phẩm'} cần ${numIn(k)} ${p.unit} ${p.name}.` : '');
}
async function saveRate() {
  const tp = $('rTp').value.trim(), btp = $('rBtp').value, k = readNum($('rK'));
  if (!tp) return errBox('rErr', 'Chưa nhập mã thành phẩm.');
  if (!btp) return errBox('rErr', 'Chưa chọn bán thành phẩm.');
  if (!(k > 0)) return errBox('rErr', 'Hệ số phải là số lớn hơn 0.');
  if (!RE.btp && catData().tpMap[tp]?.[btp] !== undefined) return errBox('rErr', 'Cặp mã này đã có, hãy bấm Sửa ở dòng đó.');
  $('rSave').disabled = true;
  const done = await commit('hệ số ' + tp, cat => { (cat.tpMap[tp] || (cat.tpMap[tp] = {}))[btp] = k; });
  $('rSave').disabled = false;
  if (done) { $('rateDlg').close(); toast('Đã lưu hệ số ' + tp); }
}

/* ---- xuat Excel dung mau, nap lai duoc ---- */
function catalogBook() {
  const c = catData(), head = names => names.map(n => [n, 1]);
  const products = Object.entries(c.products);
  return writeXlsx([
    { name: 'SAN_PHAM', widths: [12, 24, 40, 8, 16, 10, 8, 10, 20, 20], rows: [head(['Mã BTP', 'Tên trên phiếu', 'Tên đầy đủ', 'ĐVT', 'Nhóm', 'Trên phiếu', 'Màu', 'Tô cả dòng', 'SL hay chạy Lò Lu', 'SL hay chạy Bình Chiểu', 'Ký hiệu lô Lò Lu', 'Ký hiệu lô Bình Chiểu', 'Ghi chú mặc định']),
      ...products.map(([code, p]) => [code, p.name, p.full, p.unit, p.group, p.slip ? 'x' : '', S.colors[code]?.c || '', S.colors[code]?.row ? 'x' : '', p.qty.LL.join(';'), p.qty.BC.join(';'), p.lot?.LL || '', p.lot?.BC || '', (p.notes || []).join(' | ')])] },
    { name: 'QUY_DOI', widths: [12, 12, 10], rows: [head(['Mã TP', 'Mã BTP', 'Hệ số']), ...Object.entries(c.tpMap).flatMap(([t, m]) => Object.entries(m).map(([b, k]) => [t, b, k]))] },
    { name: 'THANH_PHAN', widths: [12, 18, 10], rows: [head(['Mã BTP', 'Mã BTP thành phần', 'Lượng']), ...Object.entries(c.comps).flatMap(([b, l]) => l.map(([x, q]) => [b, x, q]))] },
    { name: 'DINH_MUC', widths: [12, 12, 44, 8, 14], rows: [head(['Mã BTP', 'Mã NVL', 'Tên NVL', 'ĐVT', 'Định mức']), ...Object.entries(c.bom).flatMap(([b, l]) => l.map(([m, q]) => [b, m, c.mat[m]?.name || '', c.mat[m]?.unit || '', q]))] },
    { name: 'TIET_TRUNG', widths: [12, 10, 40], rows: [head(['Mã BTP', 'Nhà máy', 'Chương trình']), ...S.steril.map(x => [x.code, x.nm, x.prog])] },
    { name: 'CT_TIET_TRUNG', widths: [30], rows: [head(['Chương trình']), ...programList().map(n => [n])] },
    { name: 'GHI_CHU', widths: [40], rows: [head(['Ghi chú']), ...S.notes.map(n => [n])] },
    { name: 'CAI_DAT', widths: [16, 40], rows: [head(['Khóa', 'Giá trị']), ['signer', S.signer], ['company', S.form.company], ['form_code', S.form.code], ['form_version', S.form.version], ['form_date', S.form.date],
      ['whse_BC', c.cfg.whse.BC], ['whse_LL', c.cfg.whse.LL], ['whse_TP', c.cfg.whse.TP], ['owner', c.cfg.owner]] },
    { name: 'LUU_Y', widths: [90], rows: [head(['Lưu ý']), ...S.footNotes.split('\n').filter(Boolean).map(n => [n])] }
  ]);
}

/* ---- su kien ---- */
$('catSeg').onclick = e => { const v = e.target.dataset.c; if (v) { catView = v; catDirty = false; $('catFind').value = ''; renderCatalogView(); } };
$('catFind').oninput = renderCatalogView;
$('catAdd').onclick = () => (catView === 'rate' ? openRate() : openProduct(''));
$('catImport').onclick = () => { S.view = 'load'; render(); $('files').click(); };
$('catExport').onclick = () => saveFile(`Danh_muc_${todayISO()}.xlsx`, catalogBook(), 'catMsg');
let rateArmed = '';
$('catBody').onclick = async e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (['nameadd', 'rename', 'namesave', 'remove'].some(k => b.dataset[k] !== undefined)) return nameClick(b);
  if (b.dataset.prod) return openProduct(b.dataset.prod);
  if (b.dataset.newrate) return openRate(b.dataset.newrate);
  if (b.dataset.rate) return openRate(...b.dataset.rate.split('|'));
  if (b.dataset.ratedel) {
    if (rateArmed !== b.dataset.ratedel) { rateArmed = b.dataset.ratedel; b.textContent = 'Bấm lần nữa'; return; }
    const [t, code] = b.dataset.ratedel.split('|'); rateArmed = '';
    if (await commit('bỏ hệ số ' + t, cat => { delete cat.tpMap[t]?.[code]; if (cat.tpMap[t] && !Object.keys(cat.tpMap[t]).length) delete cat.tpMap[t]; })) toast('Đã bỏ hệ số ' + t);
    return;
  }
  if (b.id !== 'oSave') return;
  const v = id => $(id).value.trim();
  if (['oWhBC', 'oWhLL', 'oWhTP', 'oOwner'].some(id => !v(id))) return errBox('oErr', 'Mã kho và chủ hàng không được để trống.');
  S.form = { company: v('oCompany'), code: v('oFormCode'), version: v('oVersion'), date: v('oDate') };
  S.signer = v('oSigner');
  S.footNotes = $('oFoot').value;
  const cfg = { whse: { BC: v('oWhBC'), LL: v('oWhLL'), TP: v('oWhTP') }, owner: v('oOwner') };
  b.disabled = true;
  if (await commit('phiếu, kho', cat => { cat.cfg = cfg; })) toast('Đã lưu');
  else b.disabled = false;
};
$('catBody').addEventListener('input', e => { if (catView === 'other' || e.target.id === 'nameNew') catDirty = true; });
$('catBody').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.target.id === 'nameNew' || e.target.id === 'nameEdit')) { e.preventDefault(); $('catBody').querySelector(e.target.id === 'nameNew' ? '[data-nameadd]' : '[data-namesave]').click(); } });
$('prodDlg').addEventListener('click', e => {
  if (e.target.closest('[data-del]')) return e.target.closest('tr').remove();
  const note = e.target.closest('[data-pnote]');
  if (note) return note.setAttribute('aria-pressed', String(note.getAttribute('aria-pressed') !== 'true'));
  const add = e.target.closest('[data-addrow]')?.dataset.addrow;
  if (add === 'pBom') $('pBom').insertAdjacentHTML('beforeend', bomRow());
  if (add === 'pComp') $('pComp').insertAdjacentHTML('beforeend', compRow($('pCode').value.trim()));
  if (add === 'pRate') $('pRate').insertAdjacentHTML('beforeend', rateRow());
});
$('prodDlg').addEventListener('change', e => {
  const tr = e.target.closest('tr');
  if (e.target.classList.contains('bCode')) {
    const x = catData().mat[e.target.value.trim()];
    if (x) { tr.querySelector('.bName').value = x.name; tr.querySelector('.bUnit').value = x.unit; }
  }
  if (e.target.classList.contains('rCode')) tr.querySelector('.rName').textContent = tpInfo()[e.target.value.trim()]?.name || '';
});
$('pSave').onclick = saveProduct;
$('pDelete').onclick = deleteProduct;
$('pCancel').onclick = () => $('prodDlg').close();
for (const id of ['rTp', 'rBtp', 'rK']) $(id).addEventListener('input', rateHint);
$('rSave').onclick = saveRate;
$('rCancel').onclick = () => $('rateDlg').close();
