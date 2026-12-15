// v1.25: trang "Hôm nay" đã gộp vào "Tổng quan sản xuất" (views/kpis.js). File này giữ lại các khối dùng chung:
// trạng thái từng dây chuyền / máy đơn theo ca, bảng phiếu đã ghi nhận, ghi chú ngoại tuyến.
import { S, cat } from '../api.js';
import { entryLabel } from '../data.js';
import { aggregate } from '../kpi.js';
import { esc, icon, fmtDate, fmtNum, fmtPct, oeeLevel, phieuBadge, TINH_TRANG, badge } from '../lib.js';

/** Các ca (đang dùng) áp dụng cho 1 máy: cùng nhà máy, cùng bộ phận (hoặc ca dùng chung mọi bộ phận) */
const shiftsOf = (mayId) => { const m = S.cat.byId.may[mayId]; return S.cat.ca.filter((c) => c.nha_may_id === m?.nha_may_id && c.hoat_dong && cat.caCoKip(c.id) && (!c.bo_phan_id || c.bo_phan_id === m?.bo_phan_id)); };

const faultChips = (f, sz = 12) => {
  const fc = Object.keys(TINH_TRANG).filter((k) => k !== 'da_xu_ly').map((k) => [k, f.filter((x) => x.tinh_trang === k).length]).filter(([, n]) => n);
  return fc.length ? fc.map(([k, n]) => badge(TINH_TRANG[k].tone, TINH_TRANG[k].icon, `${TINH_TRANG[k].label} ${n}`, sz)).join('') : badge('success', 'pass', 'Không có lỗi mở', sz);
};

const caButtons = (shifts, mine) => shifts.map((c) => {
  const e = mine.find((x) => x.rep.p.ca_id === c.id);
  return e ? `<button class="nn-btn nn-btn-secondary nn-btn-sm" data-p="${e.key}">${icon(e.rep.p.trang_thai === 'da_xac_nhan' ? 'lock' : 'hold', 14)}${esc(c.ten)}</button>`
    : `<span class="chip">${esc(c.ten)}: chưa có</span>`;
}).join('');

function lineCard(l, entries, openF, suffix) {
  const mem = cat.members(l.id);
  const shifts = shiftsOf(mem[0].may_id);
  const mine = entries.filter((e) => e.kind === 'chuyen' && e.line?.id === l.id);
  const agg = aggregate(mine.map((e) => e.rep.c));
  const repM = S.cat.byId.may[cat.lastMay(l.id)];
  const lv = oeeLevel(agg.OEE, repM?.nguong_xanh, repM?.nguong_vang);
  const f = openF.filter((x) => x.phieu.day_chuyen_id === l.id && mem.some((mm) => mm.may_id === x.phieu.may_id));
  return `<div class="mc ${lv || ''}">
    <div class="lc-row"><b>${esc(l.ten)}${esc(suffix(l))}</b>${agg.OEE != null ? `<b>${fmtPct(agg.OEE)}</b>` : '<span class="t-cap">—</span>'}</div>
    <div class="t-cap">${mem.map((x) => { const n = f.filter((y) => y.phieu.may_id === x.may_id).length; return `${esc(cat.name('may', x.may_id, 'ma'))}${n ? ` (${n} lỗi)` : ''}`; }).join(' → ')}</div>
    <div class="nn-row" style="padding:0;gap:6px">${caButtons(shifts, mine)}</div>
    <div class="nn-row" style="padding:0;gap:6px">${faultChips(f)}</div></div>`;
}

function machineCard(m, entries, openF, suffix) {
  const mine = entries.filter((e) => e.kind === 'may' && e.rep.p.may_id === m.id);
  const agg = aggregate(mine.map((e) => e.rep.c));
  const lv = oeeLevel(agg.OEE, m.nguong_xanh, m.nguong_vang);
  const f = openF.filter((x) => x.phieu.may_id === m.id);
  return `<div class="mc ${lv || ''}">
    <div class="lc-row"><b class="nn-mono">${esc(m.ma)}</b>${agg.OEE != null ? `<b>${fmtPct(agg.OEE)}</b>` : '<span class="t-cap">—</span>'}</div>
    <div class="t-cap">${esc(m.ten)}${esc(suffix(m))}</div>
    <div class="nn-row" style="padding:0;gap:6px">${caButtons(shiftsOf(m.id), mine)}</div>
    <div class="nn-row" style="padding:0;gap:6px">${faultChips(f)}</div>
  </div>`;
}

/** Số phiếu dự kiến trong 1 ngày = mỗi dây chuyền / máy đơn × số ca của nó */
export function soPhieuDuKien(lines, singles) {
  return lines.reduce((s, l) => s + shiftsOf(cat.members(l.id)[0].may_id).length, 0) + singles.reduce((s, m) => s + shiftsOf(m.id).length, 0);
}

/** Khối "Trạng thái dây chuyền" + "Trạng thái máy đơn" (chỉ dùng khi xem 1 ngày) */
export function trangThaiHtml({ entries, openF, lines, singles, suffix = () => '' }) {
  return `${lines.length ? `<section class="card section"><div class="card-head"><div class="t-h2">Trạng thái dây chuyền</div><span class="t-cap">Bấm vào ca để mở phiếu</span></div>
      <div class="machine-grid">${lines.map((l) => lineCard(l, entries, openF, suffix)).join('')}</div></section>` : ''}
    <section class="card section"><div class="card-head"><div class="t-h2">Trạng thái máy đơn</div><span class="t-cap">Máy không thuộc dây chuyền</span></div>
      <div class="machine-grid">${singles.map((m) => machineCard(m, entries, openF, suffix)).join('') || '<div class="empty">Không có máy đơn</div>'}</div></section>`;
}

/** Bảng phiếu đã ghi nhận (mỗi dây chuyền gộp 1 dòng). nhieuNgay = có cột Ngày. */
export function bangPhieuHtml(entries, { nhieuNgay = false, tieuDe = 'Phiếu đã ghi nhận' } = {}) {
  const ds = [...entries].sort((a, b) => b.rep.p.ngay.localeCompare(a.rep.p.ngay) || entryLabel(a).localeCompare(entryLabel(b), 'vi', { numeric: true }) || String(a.rep.p.ca_id).localeCompare(b.rep.p.ca_id));
  return `<section class="card section"><div class="card-head"><div class="t-h2">${esc(tieuDe)} (${ds.length})</div></div>
    ${ds.length ? `<div class="nn-table-wrap"><table class="nn-table"><thead><tr>${nhieuNgay ? '<th>Ngày</th>' : ''}<th>Dây chuyền / Máy</th><th>Ca</th><th>Sản phẩm</th><th>Vận hành</th><th class="num">Tổng SL</th><th class="num">Dừng</th><th class="num">OEE</th><th>Trạng thái</th></tr></thead><tbody>
    ${ds.map((e) => { const { p, c } = e.rep; return `<tr class="clickable" data-p="${e.key}">${nhieuNgay ? `<td>${fmtDate(p.ngay)}</td>` : ''}
      <td class="wrap">${e.kind === 'chuyen' ? `${esc(entryLabel(e))} <span class="chip dept">${e.children.length} máy</span>` : `<span class="nn-mono">${esc(cat.name('may', p.may_id, 'ma'))}</span>`}</td><td>${esc(cat.name('ca', p.ca_id))}</td><td class="wrap">${esc(cat.name('san_pham', p.san_pham_id))}</td>
      <td>${esc(cat.vanHanh(p))}</td><td class="num">${fmtNum(p.tong_sl)}</td><td class="num">${fmtNum(c.stopLoss)} phút</td>
      <td class="num">${fmtPct(c.OEE)}</td><td>${phieuBadge(p.trang_thai)}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">Chưa có phiếu nào trong khoảng đã chọn</div>'}</section>`;
}

export const offlineNote = () => `<div class="nn-alert nn-alert-info"><span class="nn-alert-icon nn-tone-info">${icon('wifiOff', 20)}</span><div class="nn-alert-body">
  <div class="nn-alert-title">Đang ngoại tuyến</div><div class="nn-alert-text">Vẫn ghi phiếu được bình thường — phiếu tự gửi khi có mạng. Số liệu tổng hợp cần kết nối mạng.</div></div></div>`;
