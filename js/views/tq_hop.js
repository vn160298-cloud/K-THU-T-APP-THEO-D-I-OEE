// v1.38 — TỔNG QUAN: 10 ô. Mỗi ô: { so, ten, rong, loc: [ô lọc], macDinh, ve(ctx) -> { tieuDe?, html, xuat: [{ sheet, rows }] } }.
// ctx = { f (bộ lọc đang áp cho ô), k ({from,to}), kho (dữ liệu đã tải), o (lựa chọn riêng trong ô), dang (nhiều nhà máy?) }. Không tự tải dữ liệu.
import { S, cat, can } from '../api.js';
import { xepHangOEE, donViOEE, groupEntries } from '../data.js';
import { aggregate, teep, loading, pareto } from '../kpi.js';
import { esc, fmtNum, fmtDate, addDays, daysBetween, hm, stopAgeHours, NHOM_TT, TINH_TRANG, badge, oeeBadge } from '../lib.js';
import { tinhConNguoi, tinhBoPhan } from './tq_ngay.js';
import { locPhieu, mayLoc, mocNgay, kyTruoc, theoMoc, congSuat, caThieu, conNguoiKip, NHOM_SP, spTrongPhieu } from './tq_tinh.js';

export const MT = { OEE: 0.85, A: 0.9, P: 0.95, Q: 0.99 };
const HS = { OEE: 'OEE', A: 'Availability', P: 'Performance', Q: 'Quality' };
const pc = (x, d = 1) => (x == null || !isFinite(x) ? '—' : fmtNum(x * 100, d));
const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1000) / 10);
const so1 = (x, d = 1) => (x == null || !isFinite(x) ? null : +x.toFixed(d));

// ---------------------------------------------------------------- biểu đồ
const cot = (vals, { nhan, w = 560, h = 130, mau = 'var(--tq-mot)', hai, mau2, chong, fmt = (v) => fmtNum(v), ten = '' } = {}) => {
  const n = vals.length; if (!n) return '<div class="db-none">Không có số liệu</div>';
  const v2 = hai || vals.map(() => 0);
  const max = Math.max(1e-9, ...vals.map((v, i) => (chong ? (v || 0) + (v2[i] || 0) : Math.max(v || 0, v2[i] || 0)))) * 1.18;
  const bw = w / n, H = h - 20, y = (v) => H - ((v || 0) / max) * (H - 14), rong = Math.min(28, Math.max(3, bw * (hai && !chong ? 0.34 : 0.55)));
  const thanh = (x, top, wd, day, m, t) => { if (day - top < 0.5) return ''; const r = Math.min(4, wd / 2, day - top); return `<path d="M${x},${day} V${top + r} q0,-${r} ${r},-${r} h${wd - 2 * r} q${r},0 ${r},${r} V${day} Z" style="fill:${m}"><title>${esc(t)}</title></path>`; };
  const buoc = Math.ceil(n / Math.max(4, Math.floor(w / 46))), lon = Math.max(...vals.map((v) => v || 0));
  let s = `<line x1="0" y1="${H}" x2="${w}" y2="${H}" style="stroke:var(--line-strong)"/>`;
  vals.forEach((v, i) => {
    const cx = i * bw + bw / 2, t = `${nhan[i]}: ${v == null ? '—' : fmt(v)}`;
    if (chong) {
      s += `<rect x="${cx - rong / 2}" y="${y(v)}" width="${rong}" height="${H - y(v)}" style="fill:${mau}"><title>${esc(t)}</title></rect>`;
      if (v2[i]) s += thanh(cx - rong / 2, y((v || 0) + v2[i]), rong, y(v) - 2, mau2, `${nhan[i]}: vắng ${v2[i]}`);
      if (n <= 14 && v != null) s += `<text x="${cx}" y="${y((v || 0) + v2[i]) - 4}" text-anchor="middle">${fmt(v)}${v2[i] ? ` +${v2[i]}` : ''}</text>`;
    } else if (hai) {
      s += thanh(cx - rong - 1, y(v), rong, H, mau, `${nhan[i]}: phát sinh ${v || 0}`) + thanh(cx + 1, y(v2[i]), rong, H, mau2, `${nhan[i]}: đã xử lý ${v2[i] || 0}`);
    } else {
      s += thanh(cx - rong / 2, y(v), rong, H, mau, `${ten}${t}`);
      if (v != null && (i === n - 1 || v === lon)) s += `<text x="${cx}" y="${y(v) - 4}" text-anchor="middle">${fmt(v)}</text>`;
    }
    if (i % buoc === 0 || i === n - 1) s += `<text x="${cx}" y="${h - 5}" text-anchor="middle">${esc(nhan[i])}</text>`;
  });
  return `<svg class="tq-svg" viewBox="0 0 ${w} ${h}" role="img">${s}</svg>`;
};
const duong = (vals, { nhan, w = 560, h = 140, muc, mau = 'var(--tq-mot)', tron = 10, san } = {}) => {
  const co = vals.filter((v) => v != null); if (!co.length) return '<div class="db-none">Không có số liệu</div>';
  const lo = san ?? Math.max(0, Math.floor((Math.min(...co, muc ?? Infinity) - tron / 2) / tron) * tron), hi = Math.max(lo + tron, Math.ceil(Math.max(...co, muc ?? 0) / tron) * tron);
  const n = vals.length, H = h - 20, x = (i) => 30 + (n === 1 ? (w - 70) / 2 : (i * (w - 70)) / (n - 1)), y = (v) => H - ((v - lo) / (hi - lo)) * (H - 10);
  let s = [lo, (lo + hi) / 2, hi].map((v) => `<line x1="28" x2="${w - 36}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(--line)"/><text x="0" y="${y(v) + 4}">${fmtNum(v, v % 1 ? 1 : 0)}</text>`).join('');
  if (muc != null) s += `<line x1="28" x2="${w - 36}" y1="${y(muc)}" y2="${y(muc)}" style="stroke:var(--success)" stroke-dasharray="5 4" stroke-width="1.5"/><text x="${w - 32}" y="${y(muc) - 4}">${muc}</text>`;
  let seg = [];
  const xa = () => { if (seg.length > 1) s += `<polyline fill="none" style="stroke:${mau}" stroke-width="2" points="${seg.join(' ')}"/>`; seg = []; };
  vals.forEach((v, i) => { if (v == null) xa(); else seg.push(`${x(i)},${y(v)}`); }); xa();
  const buoc = Math.ceil(n / Math.max(4, Math.floor(w / 46)));
  vals.forEach((v, i) => {
    if (v != null) s += `<circle cx="${x(i)}" cy="${y(v)}" r="${n > 20 ? 2.5 : 4}" style="fill:${mau};stroke:var(--surface-raised)" stroke-width="2"><title>${esc(nhan[i])}: ${fmtNum(v, 1)}</title></circle>`;
    if (i % buoc === 0 || i === n - 1) s += `<text x="${x(i)}" y="${h - 5}" text-anchor="middle">${esc(nhan[i])}</text>`;
  });
  let li = n - 1; while (li >= 0 && vals[li] == null) li--;
  s += `<text class="tq-val" x="${x(li) + 8}" y="${y(vals[li]) + 4}">${fmtNum(vals[li], 1)}</text>`;
  return `<svg class="tq-svg" viewBox="0 0 ${w} ${h}" role="img">${s}</svg>`;
};
/** Thanh ngang: rows = [{ ten, v, chu?, mau?, vach?, duoi? }] */
const ngang = (rows, { mau = 'var(--tq-mot)', nm = 150, max } = {}) => {
  if (!rows.length) return '<div class="db-none">Không có số liệu</div>';
  const mx = max || Math.max(1e-9, ...rows.map((r) => r.v || 0));
  return rows.map((r) => `<div class="tq-hb" style="--nm:${nm}px"><span class="n" title="${esc(r.ten)}">${esc(r.ten)}</span><span class="r"><u style="width:${Math.min(100, Math.max(0, ((r.v || 0) / mx) * 100))}%;background:${r.mau || mau}"></u>${r.vach != null ? `<s style="left:${(r.vach / mx) * 100}%"></s>` : ''}</span><span class="v">${r.chu ?? fmtNum(r.v)}</span>${r.duoi != null ? `<span class="d">${esc(r.duoi)}</span>` : ''}</div>`).join('');
};
const the = (ds) => `<div class="tq-the">${ds.map(([l, v, d, c]) => `<div class="tq-t${c === 'do' ? ' do' : ''}"><span>${l}</span><b>${v}</b>${d ? `<em class="${c && c !== 'do' ? c : ''}">${d}</em>` : ''}</div>`).join('')}</div>`;
const tieu = (t, phu = '') => `<div class="tq-tieu">${esc(t)}${phu ? ` <span>${esc(phu)}</span>` : ''}</div>`;
const chuGiai = (ds) => `<div class="tq-chu">${ds.map(([m, t]) => `<span><i style="background:${m}"></i>${esc(t)}</span>`).join('')}</div>`;
const soLon = (v, dv, phu) => `<div class="tq-to"><div class="v">${v}<small>${dv}</small></div><span>${phu}</span></div>`;
const doiChieu = (cur, truoc, { donVi = ' điểm', nguoc, he = 100 } = {}) => {
  if (cur == null || truoc == null) return 'Chưa có kỳ trước để so';
  const d = (cur - truoc) * he, tot = nguoc ? d <= 0 : d >= 0;
  return `<b class="${tot ? 'nx-up' : 'nx-down'}">${d >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(d), 1)}${donVi}</b> so kỳ trước`;
};
const gop = (rows) => aggregate(rows.map((r) => r.c));
const sapXepNhan = (m) => m.map((x) => x.nhan);

// ---------------------------------------------------------------- 1. CON NGƯỜI
const VANG_TEN = { ca_ngay: 'Nghỉ cả ngày', nua_buoi: 'Nghỉ nửa buổi', gio: 'Nghỉ theo giờ' };
function o1({ f, k, kho }) {
  const kipRow = S.cat.byId.kip?.[f.kip], ca = kipRow ? S.cat.byId.ca[kipRow.ca_id] : null;
  const tieuDe = kipRow ? `Con người — ${kipRow.ten}${ca?.bo_phan_id ? ` · ${cat.name('bo_phan', ca.bo_phan_id)}` : ''}` : 'Con người';
  if (!kipRow) return { tieuDe, html: '<div class="db-none">Chưa chọn được kíp. Khai kíp trong Danh mục → Kíp &amp; ca làm việc.</div>', xuat: [] };
  const motNgay = k.from === k.to, tu = motNgay ? addDays(k.to, -6) : k.from;
  const tatCa = kho.gcs.filter((g) => g.kip_id === f.kip && g.ngay >= tu && g.ngay <= k.to);
  const roster = (S.cat.nhan_su_ca || []).filter((n) => n.kip_id === f.kip && n.hoat_dong !== false);
  const ky = conNguoiKip(tatCa.filter((g) => g.ngay >= k.from), roster);   // đúng khoảng đang xem
  const rong = conNguoiKip(tatCa, roster);                                   // cửa sổ vẽ biểu đồ (1 ngày -> 7 ngày)
  const khoa = (x) => !f.nguoi || x.k === f.nguoi;
  const nguoi = ky.nguoi.filter(khoa), khung = motNgay ? '7 ngày' : `${daysBetween(k.from, k.to)} ngày`;
  const trangThai = (x) => {
    const v = x.ngayVang.get(k.to), tc = x.ngayTC.get(k.to), kl = x.kl.find((y) => y.ngay === k.to);
    if (!ky.soBaoCao) return ['', 'Chưa có báo cáo'];
    if (v) return ['vang', `✕ ${VANG_TEN[v.loai] || 'Vắng'}${v.loai === 'gio' && v.so_gio ? ` ${fmtNum(v.so_gio, 1)} giờ` : ''}`];
    if (kl) return ['kl', `⚑ Kỷ luật · ${kl.loi || kl.ghi_chu}`];
    if (tc) return ['tc', `⏱ Tăng ca +${fmtNum(tc, 1)} giờ`];
    if (ky.ngayNghi.has(k.to)) return ['', 'Ngày nghỉ · không đi làm'];
    return ['ok', '✓ Có mặt'];
  };
  const tomKy = (x) => [x.vang.length ? `✕ vắng ${x.vang.length}` : '✓ đủ công', x.tc ? `⏱ ${fmtNum(x.tc, 1)} giờ TC` : '', x.kl.length ? `⚑ kỷ luật ${x.kl.length}` : ''].filter(Boolean).join(' · ');
  const soDo = `<div class="tq-nguoi">${nguoi.map((x) => { const [c, t] = motNgay ? trangThai(x) : [x.vang.length ? 'vang' : x.kl.length ? 'kl' : x.tc ? 'tc' : 'ok', tomKy(x)]; return `<div class="ng ${c}">${esc(x.ten)}<small>${esc(t)}</small></div>`; }).join('') || '<div class="db-none">Kíp chưa khai nhân sự</div>'}</div>`;
  const ngayDs = []; for (let d = tu; d <= k.to; d = addDays(d, 1)) ngayDs.push(d);
  const moc = mocNgay(tu, k.to), trong = (m, fn) => ngayDs.filter((d) => d >= m.from && d <= m.to).reduce((s, d) => s + fn(d), 0);
  let bieuDo;
  if (f.nguoi) {
    const x = rong.nguoi.find((y) => y.k === f.nguoi);
    bieuDo = tieu('Theo ngày của người này', khung) + `<div class="tq-dai">${ngayDs.map((d) => { const coBC = rong.ngay.has(d), v = x?.ngayVang.get(d), tc = x?.ngayTC.get(d), nn = rong.ngayNghi.has(d); return `<span class="${!coBC ? 'trong' : v ? 'vang' : tc ? 'tc' : nn ? 'trong' : 'ok'}" title="${fmtDate(d)}: ${!coBC ? 'không có báo cáo' : v ? VANG_TEN[v.loai] || 'vắng' : tc ? `tăng ca ${fmtNum(tc, 1)} giờ` : nn ? 'ngày nghỉ' : 'có mặt'}">${d.slice(8)}<small>${!coBC ? '·' : v ? '✕' : tc ? `+${fmtNum(tc, 1)}` : nn ? '·' : '✓'}</small></span>`; }).join('')}</div>`;
  } else {
    bieuDo = tieu('Có mặt và vắng theo ngày', khung) + chuGiai([['var(--tq-mot)', 'Có mặt'], ['var(--tq-mo)', 'Vắng']])
      + cot(moc.map((m) => trong(m, (d) => rong.ngay.get(d)?.comat || 0)), { nhan: sapXepNhan(moc), chong: true, hai: moc.map((m) => trong(m, (d) => rong.ngay.get(d)?.vang || 0)), mau2: 'var(--tq-mo)', w: 380, h: 190 });
  }
  const nguon = motNgay ? rong : ky, chonNg = nguon.nguoi.filter(khoa);
  const tcTop = chonNg.filter((x) => x.tc > 0).sort((a, b) => b.tc - a.tc).slice(0, 8);
  const loai = { ca_ngay: 0, nua_buoi: 0, gio: 0 };
  for (const x of chonNg) for (const v of x.vang) if (v.loai in loai) loai[v.loai]++;
  const vangKy = nguoi.reduce((s, x) => s + x.vang.length, 0), gioKy = nguoi.reduce((s, x) => s + x.tc, 0), klKy = nguoi.reduce((s, x) => s + x.kl.length, 0);
  const html = `${ky.soBaoCao ? '' : `<div class="db-none">Kíp này chưa gửi báo cáo giao ca trong ${motNgay ? `ngày ${fmtDate(k.to)}` : 'khoảng đang xem'}</div>`}`
    + the([motNgay && ky.ngayNghi.has(k.to) ? ['Đi làm ngày nghỉ', `${fmtNum(nguoi.filter((x) => x.tc > 0).length)} <small>người</small>`, 'tính tăng ca'] : ['Có mặt / định biên', ky.dinh ? `${fmtNum(ky.comat)} <small>/ ${fmtNum(ky.dinh)}</small>` : '—', ky.dinh ? `${fmtNum((ky.comat / ky.dinh) * 100, 0)}%${motNgay ? '' : ` · ${ky.soBaoCao} ca`}` : ''],
      [motNgay ? 'Vắng' : 'Lượt vắng', `${fmtNum(vangKy)} <small>${motNgay ? 'người' : 'lượt'}</small>`, ''], ['Tăng ca', `${fmtNum(gioKy, 1)} <small>giờ</small>`, `${nguoi.filter((x) => x.tc > 0).length} người`], ['Kỷ luật', `${fmtNum(klKy)} <small>lượt</small>`, '']])
    + `<div class="tq-ba"><div>${tieu(motNgay ? `Sơ đồ người của kíp — ${fmtDate(k.to)}` : 'Người của kíp trong kỳ')}${soDo}</div><div>${bieuDo}</div>
      <div>${tieu('Giờ tăng ca theo người', khung)}${ngang(tcTop.map((x) => ({ ten: x.ten, v: x.tc, chu: `${fmtNum(x.tc, 1)}h` })), { nm: 120 })}
      ${tieu('Lý do vắng', khung)}${ngang(Object.entries(VANG_TEN).map(([key, ten]) => ({ ten, v: loai[key] })), { mau: 'var(--tq-mo)', nm: 120 })}</div></div>`;
  return { tieuDe, html, xuat: [{ sheet: 'ConNguoi', rows: nguoi.map((x) => ({ 'Kíp': kipRow.ten, 'Từ ngày': fmtDate(k.from), 'Đến ngày': fmtDate(k.to), 'Mã NV': x.ma, 'Họ tên': x.ten, 'Lượt vắng': x.vang.length, 'Giờ tăng ca': x.tc, 'Lượt kỷ luật': x.kl.length,
    'Lý do vắng': x.vang.map((v) => `${fmtDate(v.ngay)} ${VANG_TEN[v.loai] || ''}${v.ly_do ? ` (${v.ly_do})` : ''}`).join('; '), 'Kỷ luật': x.kl.map((v) => `${fmtDate(v.ngay)} ${v.loi}`).join('; ') })) }] };
}

// v1.40: dòng công thức hiện dưới tên ô, thay đúng số app đang tính (trường ct của mỗi ô)
const gio = (phut) => `${fmtNum(phut / 60, 1)} giờ`;
const pct1 = (v) => (v == null ? '—' : `${fmtNum(v * 100, 1)}%`);

// ---------------------------------------------------------------- 2. SẢN LƯỢNG VÀ LỖI THEO BỘ PHẬN
function o2({ f, k, kho }) {
  const truoc = kyTruoc(k), moc = mocNgay(k.from, k.to);
  const rows = locPhieu(kho.rows, f, k), rowsT = locPhieu(kho.rows, f, truoc);
  const gcs = kho.gcs.filter((g) => (!f.nm || g.nha_may_id === f.nm) && g.ngay >= k.from && g.ngay <= k.to);
  const bpChon = f.bp ? (cat.laDongGoi(f.bp) ? [true] : cat.laSanXuat(f.bp) ? [false] : []) : [false, true];
  const xuat = [], xSp = [], xLoi = [], cts = [];
  const html = bpChon.map((laDG) => {
    const ten = laDG ? 'Đóng gói' : 'Sản xuất', mau = laDG ? 'var(--tq-dg)' : 'var(--tq-sx)', dv = laDG ? 'chai/hũ' : 'sp';
    const d = tinhBoPhan(rows, rowsT, gcs, laDG);
    const ngay = moc.map((m) => tinhBoPhan(rows.filter((r) => r.p.ngay >= m.from && r.p.ngay <= m.to), [], [], laDG));
    moc.forEach((m, i) => { if (ngay[i].n) xuat.push({ 'Bộ phận': ten, 'Từ ngày': fmtDate(m.from), 'Đến ngày': fmtDate(m.to), 'Sản lượng đạt': ngay[i].dat, 'Hàng lỗi': ngay[i].lo, 'Tỷ lệ lỗi (%)': ngay[i].tyLo == null ? null : so1(ngay[i].tyLo * 100, 2) }); });
    d.spTop.forEach((x) => xSp.push({ 'Bộ phận': ten, 'Sản phẩm': x.ten, 'Sản lượng đạt': x.dat }));
    d.loaiTop.forEach((x) => xLoi.push({ 'Bộ phận': ten, 'Loại lỗi': x.ten, 'Số lượng': x.sl }));
    if (d.tyLo != null) cts.push(`${ten}: <em>${fmtNum(d.lo)} ÷ (${fmtNum(d.dat)} + ${fmtNum(d.lo)}) = ${fmtNum(d.tyLo * 100, 2)}%</em>`);
    const dl = d.datTruoc ? (d.dat - d.datTruoc) / d.datTruoc : null;
    return `<div><div class="tq-bp" style="--mau:${mau}">${ten}</div>${d.n ? `${the([['Sản lượng đạt', `${fmtNum(d.dat)} <small>${dv}</small>`, dl == null ? '' : `${dl >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(dl) * 100, 1)}% so kỳ trước`, dl == null ? '' : dl >= 0 ? 'nx-up' : 'nx-down'],
      ['Hàng lỗi', `${fmtNum(d.lo)} <small>${dv}</small>`, laDG && d.qa ? `QC đầu vào: ${fmtNum(d.qa)}` : ''], ['Tỷ lệ lỗi', d.tyLo == null ? '—' : `${fmtNum(d.tyLo * 100, 2)} <small>%</small>`, d.tyLoTruoc == null ? '' : `Kỳ trước ${fmtNum(d.tyLoTruoc * 100, 2)}%`]])}
      ${tieu('Sản lượng đạt theo ngày')}${cot(ngay.map((x) => (x.n ? x.dat : null)), { nhan: sapXepNhan(moc), mau, fmt: (v) => (v >= 10000 ? `${fmtNum(v / 1000, 0)}k` : fmtNum(v)) })}
      ${tieu('Tỷ lệ lỗi theo ngày (%)')}${duong(ngay.map((x) => (x.tyLo == null ? null : x.tyLo * 100)), { nhan: sapXepNhan(moc), mau, tron: 1, san: 0, h: 100 })}
      <div class="tq-hai"><div>${tieu('Sản phẩm nhiều nhất')}${ngang(d.spTop.slice(0, 5).map((x) => ({ ten: x.ten, v: x.dat })), { mau, nm: 110 })}</div>
      <div>${tieu('Loại lỗi nhiều nhất')}${d.loaiTop.length ? ngang(d.loaiTop.slice(0, 5).map((x) => ({ ten: x.ten, v: x.sl })), { mau, nm: 110 }) : '<div class="db-none">Chưa ghi loại lỗi</div>'}</div></div>`
      : `<div class="db-none">Chưa có phiếu ${ten} trong khoảng đang xem</div>`}</div>`;
  }).join('');
  const ct = `Tỷ lệ lỗi = Hàng lỗi ÷ (Sản lượng đạt + Hàng lỗi)${cts.length ? `<br>${cts.join(' · ')}` : ''}`;
  return { ct, html: bpChon.length ? `<div class="${bpChon.length > 1 ? 'tq-hai' : ''}">${html}</div>` : '<div class="db-none">Ô này chỉ tính bộ phận Sản xuất và Đóng gói</div>', xuat: [{ sheet: 'SanLuong', rows: xuat }, { sheet: 'SanPham', rows: xSp }, { sheet: 'LoaiLoi', rows: xLoi }] };
}

// ---------------------------------------------------------------- 3. OEE
const yeuNhat = (a) => {
  const g = [['Dừng máy (A)', MT.A - a.A], ['Chạy chậm (P)', MT.P - a.P], ['Hàng lỗi (Q)', MT.Q - a.Q]].filter((x) => isFinite(x[1])).sort((x, y) => y[1] - x[1])[0];
  return !g ? '' : g[1] <= 0 ? 'Đạt cả A, P, Q' : `Yếu nhất: ${g[0]}`;
};
function o3({ f, k, kho, o }) {
  const hs = o.hs || 'OEE', giam = o.sx === 'giam';
  const rows = locPhieu(kho.rows, f, k), a = gop(rows), ap = gop(locPhieu(kho.rows, f, kyTruoc(k)));
  const moc = mocNgay(k.from, k.to), xh = xepHangOEE(rows, mayLoc(f)).hang;
  const muc = MT[hs] * 100, mauCua = (v) => (v >= MT[hs] ? 'var(--success)' : v >= MT[hs] - (hs === 'Q' ? 0.02 : 0.25) ? 'var(--warning)' : 'var(--danger)');
  const san = hs === 'Q' ? 0.9 : 0;
  const ds = xh.filter((x) => x.a[hs] != null).sort((x, y) => (giam ? y.a[hs] - x.a[hs] : x.a[hs] - y.a[hs]));
  const thanh = ds.map((x) => ({ ten: x.ten, v: Math.max(0, x.a[hs] - san), mau: mauCua(x.a[hs]), vach: MT[hs] - san, chu: `${pc(x.a[hs])}%`, duoi: hs === 'OEE' ? yeuNhat(x.a) : null }));
  const html = `<div class="tq-hang tq-giua"><span class="tq-seg" role="group" aria-label="Hệ số">${Object.keys(HS).map((h) => `<button type="button" data-o="hs" data-v="${h}" class="${h === hs ? 'on' : ''}">${h}</button>`).join('')}</span>
      <button type="button" class="nn-btn nn-btn-secondary nn-btn-sm" data-o="sx" data-v="${giam ? 'tang' : 'giam'}">Sắp xếp: ${giam ? 'Cao → thấp' : 'Thấp → cao (cần chú ý trước)'}</button></div>
    <div class="tq-oee"><div>${soLon(pc(a[hs]), '%', `${HS[hs]} ${f.muc ? '' : 'toàn hệ thống'} ${hs === 'OEE' ? oeeBadge(a.OEE, 85, 60, true) : ''}<br>Mục tiêu ${fmtNum(muc)}% · ${doiChieu(a[hs], ap[hs])}`)}
      <div class="tq-hang"><span class="tq-mini">A<b>${pc(a.A)}%</b></span><span class="tq-mini">P<b>${pc(a.P)}%</b></span><span class="tq-mini">Q<b>${pc(a.Q)}%</b></span></div>
      ${tieu(`${HS[hs]} theo ngày`)}${duong(theoMoc(rows, moc, (g) => (g[hs] == null ? null : g[hs] * 100)), { nhan: sapXepNhan(moc), muc: Math.round(muc), w: 360, h: 160 })}</div>
      <div>${tieu(`Xếp hạng theo ${HS[hs]}`, `vạch đen: mục tiêu ${fmtNum(muc)}%${san ? ' · trục bắt đầu từ 90%' : ''} · máy trong dây chuyền không tính riêng`)}${ngang(thanh, { max: 1 - san, nm: 230 })}
      ${a.missingSpeed ? `<div class="tq-canh">${a.missingSpeed} phiếu thiếu tốc độ định mức — chưa tính vào OEE.</div>` : ''}${a.invalid ? `<div class="tq-canh">${a.invalid} phiếu có thời gian chạy kế hoạch bằng 0 — không tính vào OEE.</div>` : ''}</div></div>`;
  const ct = `OEE = A × P × Q = <em>${pct1(a.A)} × ${pct1(a.P)} × ${pct1(a.Q)} = ${pct1(a.OEE)}</em><br>
    A = Giờ chạy ÷ Giờ chạy kế hoạch = <em>${gio(a.run)} ÷ ${gio(a.ppt)}</em><br>
    P = Giờ chạy lý tưởng (Tổng SL ÷ Tốc độ định mức) ÷ Giờ chạy = <em>${gio(a.ideal)} ÷ ${gio(a.runS)}</em><br>
    Q = Giờ làm ra hàng đạt ÷ Giờ chạy lý tưởng = <em>${gio(a.goodTime)} ÷ ${gio(a.ideal)}</em>${a.missingSpeed || a.invalid ? '<br>Có phiếu thiếu tốc độ / thời gian kế hoạch bằng 0 nên tích A × P × Q có thể lệch nhẹ so với OEE.' : ''}`;
  return { ct, html, xuat: [{ sheet: 'OEE', rows: ds.map((x) => ({ 'Mã · Tên': x.ten, 'Loại': x.loai, 'OEE (%)': r1(x.a.OEE), 'A (%)': r1(x.a.A), 'P (%)': r1(x.a.P), 'Q (%)': r1(x.a.Q), 'Dừng (phút)': Math.round(x.a.stopLoss), 'Số phiếu': x.n })) },
    { sheet: 'OEE_TheoNgay', rows: moc.map((m) => { const g = gop(rows.filter((r) => r.p.ngay >= m.from && r.p.ngay <= m.to)); return { 'Từ ngày': fmtDate(m.from), 'Đến ngày': fmtDate(m.to), 'OEE (%)': r1(g.OEE), 'A (%)': r1(g.A), 'P (%)': r1(g.P), 'Q (%)': r1(g.Q) }; }) }] };
}

// ---------------------------------------------------------------- 4. TEEP
const KQ = { 1: ['v1', 'Đủ sẵn'], 2: ['v2', 'Cải tiến OEE là đủ'], 3: ['v3', 'Cần thêm ca'], 4: ['v4', 'Phải thêm máy'] };
const nhomTeep = (rows) => { const u = donViOEE(rows.filter((r) => !r.c.kt)); return { a: gop(u.rows), units: u.units }; };
function o4({ f, k, kho, o }) {
  const rows = locPhieu(kho.rows, f, k), n = daysBetween(k.from, k.to), moc = mocNgay(k.from, k.to);
  const tang = o.tang ?? 30, maxCa = o.maxCa ?? 2, ngayThang = o.ngayThang ?? 26, sp = o.sp || '';
  const u = nhomTeep(rows), T = teep(u.a, n, u.units), LD = loading(u.a, n, u.units);
  const xh = xepHangOEE(rows, mayLoc(f)).hang;
  const ds = congSuat(xh, n, { sp, tang, maxCa, ngayThang, oeeMT: MT.OEE });
  const spDs = spTrongPhieu(rows), tenSpChon = sp ? NHOM_SP.find(([v]) => v === sp)?.[1] || spDs.find((x) => x.value === sp)?.label || sp : 'tất cả sản phẩm';
  const dem = (m) => ds.filter((x) => x.muc === m).length;
  const html = `${soLon(pc(T), '%', `TEEP · Loading ${pc(LD)}% · hiệu suất trên toàn bộ thời gian lịch`)}
    ${duong(moc.map((m) => { const x = rows.filter((r) => r.p.ngay >= m.from && r.p.ngay <= m.to); if (!x.length) return null; const g = nhomTeep(x), v = teep(g.a, daysBetween(m.from, m.to), g.units); return v == null ? null : v * 100; }), { nhan: sapXepNhan(moc), h: 100 })}
    <div class="tq-nhap"><label>Muốn tăng sản lượng của <select data-o="sp" class="nn-input"><option value="">Tất cả sản phẩm</option>${NHOM_SP.map(([v, t]) => `<option value="${v}" ${v === sp ? 'selected' : ''}>${t}</option>`).join('')}<optgroup label="Từng sản phẩm">${spDs.map((x) => `<option value="${esc(x.value)}" ${x.value === sp ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</optgroup></select></label>
      <label>thêm <input data-o="tang" class="nn-input so" inputmode="numeric" value="${tang}"> %</label>
      <label>tối đa <input data-o="maxCa" class="nn-input so" inputmode="numeric" value="${maxCa}"> ca/ngày</label>
      <label><input data-o="ngayThang" class="nn-input so" inputmode="numeric" value="${ngayThang}"> ngày/tháng</label></div>
    ${the([['Đủ sẵn hoặc cải tiến OEE là đủ', `${dem(1) + dem(2)} <small>chuyền</small>`, ''], ['Cần thêm ca', `${dem(3)} <small>chuyền</small>`, ''], ['Phải thêm máy', `${dem(4)} <small>chuyền</small>`, '', dem(4) ? 'do' : '']])}
    ${chuGiai([['var(--tq-mot)', 'Đang dùng (TEEP)'], ['var(--tq-xong)', 'Thêm nhờ cải tiến OEE'], ['var(--tq-ca)', 'Thêm nhờ thêm ca'], ['var(--brand-red)', 'Mức cần đạt']])}
    ${ds.map((x) => `<div class="tq-cs"><span><b>${esc(x.ten)}</b><small>OEE ${pc(x.oee, 0)}% · chạy ${pc(x.load, 0)}% lịch</small></span><span class="r" title="Đang dùng ${pc(x.teep)}% · tối đa không mua máy ${pc(x.max)}% · cần ${pc(x.can)}%"><i style="width:${x.teep * 100}%;background:var(--tq-mot)"></i><i style="width:${(x.ct - x.teep) * 100}%;background:var(--tq-xong)"></i><i style="width:${(x.max - x.ct) * 100}%;background:var(--tq-ca)"></i><s style="left:${Math.min(99, x.can * 100)}%"></s></span>
      <span><span class="tq-nhan ${KQ[x.muc][0]}">${KQ[x.muc][1]}</span><small>${x.toiDa == null ? '' : `tối đa +${fmtNum(Math.max(0, x.toiDa), 0)}% nếu không mua máy`}</small></span></div>`).join('') || `<div class="db-none">Không có dây chuyền / máy nào chạy ${esc(tenSpChon)} trong khoảng này</div>`}
    <div class="tq-ghi">Cả thanh = 100% thời gian lịch. Cải tiến tính tới OEE ${MT.OEE * 100}%. Ước tính theo sản phẩm và tốc độ đang chạy, chưa tính người và nguyên liệu.</div>`;
  const lich = n * 1440 * u.units;
  const ct = `TEEP = Giờ làm ra hàng đạt ÷ Thời gian lịch = <em>${gio(u.a.goodTime)} ÷ ${gio(lich)} = ${pct1(T)}</em><br>
    Thời gian lịch = 24 giờ × ${fmtNum(n)} ngày × ${fmtNum(u.units)} dây chuyền / máy · Loading = Giờ chạy kế hoạch ÷ Thời gian lịch = <em>${pct1(LD)}</em> · TEEP ≈ OEE × Loading<br>
    Mức cần đạt = TEEP hiện tại + phần sản phẩm muốn tăng × ${fmtNum(tang)}%. Vượt mức OEE ${MT.OEE * 100}% trên giờ đang chạy → cần thêm ca; vượt cả ${fmtNum(maxCa)} ca × ${fmtNum(ngayThang)} ngày → phải thêm máy`;
  return { ct, html, xuat: [{ sheet: 'TEEP', rows: ds.map((x) => ({ 'Dây chuyền / máy': x.ten, 'Sản phẩm muốn tăng': tenSpChon, 'Tăng (%)': tang, 'Số ca tối đa': maxCa, 'Ngày / tháng': ngayThang, 'OEE (%)': r1(x.oee), 'Loading (%)': r1(x.load), 'TEEP (%)': r1(x.teep), 'Cần đạt (%)': r1(x.can), 'Tối đa không mua máy (%)': r1(x.max), 'Kết luận': KQ[x.muc][1] })) }] };
}

// ---------------------------------------------------------------- 5. OPE
function o5({ f, k, kho }) {
  const rows = locPhieu(kho.rows, f, k).filter((r) => !r.c.kt), truoc = locPhieu(kho.rows, f, kyTruoc(k)).filter((r) => !r.c.kt), moc = mocNgay(k.from, k.to);
  const ope = (x) => gop(donViOEE(x).rows).OEE, a = ope(rows), ap = ope(truoc);
  const theoNm = S.cat.nha_may.filter((n) => !f.nm || n.id === f.nm).map((n) => ({ ten: n.ten, v: ope(rows.filter((r) => r.p.nha_may_id === n.id)) })).filter((x) => x.v != null);
  const ngay = moc.map((m) => { const v = ope(rows.filter((r) => r.p.ngay >= m.from && r.p.ngay <= m.to)); return v == null ? null : v * 100; });
  const html = `${soLon(pc(a), '%', `Mỗi dây chuyền / máy đơn tính 1 lần<br>${doiChieu(a, ap)}`)}${tieu('OPE theo ngày')}${duong(ngay, { nhan: sapXepNhan(moc), muc: 85 })}
    ${tieu('Theo nhà máy')}${ngang(theoNm.map((x) => ({ ten: x.ten, v: x.v, chu: `${pc(x.v)}%` })), { max: 1, nm: 130 })}`;
  const g = gop(donViOEE(rows).rows);
  const ct = `OPE = Σ Giờ làm ra hàng đạt ÷ Σ Giờ chạy kế hoạch = <em>${gio(g.goodTime)} ÷ ${gio(g.pptS)} = ${pct1(a)}</em> (mỗi dây chuyền / máy đơn tính 1 lần)`;
  return { ct, html, xuat: [{ sheet: 'OPE', rows: moc.map((m, i) => ({ 'Từ ngày': fmtDate(m.from), 'Đến ngày': fmtDate(m.to), 'OPE (%)': ngay[i] == null ? null : so1(ngay[i]) })) }] };
}

// ---------------------------------------------------------------- 6, 7. MTBF / MTTR
function doTinCay(loai) {
  const laMTBF = loai === 'MTBF';
  return ({ f, k, kho }) => {
    const a = gop(locPhieu(kho.rows, f, k)), ap = gop(locPhieu(kho.rows, f, kyTruoc(k)));
    const doi = (g) => (g[loai] == null ? null : laMTBF ? g[loai] / 60 : g[loai]);
    const tuan = [0, 1, 2, 3].map((i) => { const to = addDays(k.to, -7 * (3 - i)); return { from: addDays(to, -6), to, nhan: `${addDays(to, -6).slice(8)}/${addDays(to, -6).slice(5, 7)}` }; });
    const tv = tuan.map((m) => doi(gop(locPhieu(kho.rows, f, m))));
    const may = xepHangOEE(locPhieu(kho.rows, f, k), mayLoc(f)).may.filter((x) => x.a.bdCount > 0 && x.a[loai] != null).sort((x, y) => (laMTBF ? x.a.MTBF - y.a.MTBF : y.a.MTTR - x.a.MTTR));
    const v = doi(a), vp = doi(ap), dv = laMTBF ? 'giờ' : 'phút';
    const html = `${soLon(v == null ? '—' : fmtNum(v, laMTBF ? 1 : 0), dv, `${laMTBF ? `${a.bdCount} lần hỏng` : `Tổng ${fmtNum(a.bdMin)} phút hỏng`}<br>${doiChieu(v, vp, { donVi: ` ${dv}`, nguoc: !laMTBF, he: 1 })} (càng ${laMTBF ? 'cao' : 'thấp'} càng tốt)`)}
      ${tieu(`${loai} 4 tuần gần nhất (${dv})`)}${cot(tv, { nhan: sapXepNhan(tuan), h: 120, fmt: (x) => fmtNum(x, laMTBF ? 1 : 0) })}
      ${tieu(laMTBF ? 'Máy hay hỏng nhất (MTBF thấp)' : 'Máy sửa lâu nhất')}${may.length ? ngang(may.slice(0, 6).map((x) => ({ ten: `${x.m.ten} · ${x.thuoc}`, v: doi(x.a), chu: `${fmtNum(doi(x.a), laMTBF ? 1 : 0)} ${dv}` })), { nm: 190 }) : '<div class="db-none">Không có lần hỏng trong khoảng này</div>'}`;
    const ct = laMTBF ? `MTBF = Giờ máy chạy ÷ Số lần hỏng = <em>${a.bdCount ? `${gio(a.run)} ÷ ${fmtNum(a.bdCount)} = ${fmtNum(v, 1)} giờ` : 'chưa có lần hỏng'}</em>`
      : `MTTR = Tổng phút dừng do hỏng ÷ Số lần hỏng = <em>${a.bdCount ? `${fmtNum(a.bdMin)} phút ÷ ${fmtNum(a.bdCount)} = ${fmtNum(v, 0)} phút` : 'chưa có lần hỏng'}</em>`;
    return { ct, html, xuat: [{ sheet: loai, rows: xepHangOEE(locPhieu(kho.rows, f, k), mayLoc(f)).may.map((x) => ({ 'Mã máy': x.m.ma, 'Tên máy': x.m.ten, 'Thuộc': x.thuoc, 'Lần dừng': x.lan, 'Dừng (phút)': x.phut, 'Số lần hỏng': x.a.bdCount, 'MTBF (giờ)': x.a.MTBF == null ? null : so1(x.a.MTBF / 60, 2), 'MTTR (phút)': so1(x.a.MTTR) })) }] };
  };
}

// ---------------------------------------------------------------- 8. LỖI DỪNG MÁY
function o8({ f, k, kho, o }) {
  const par = pareto(locPhieu(kho.rows, f, k).flatMap((r) => r.p.dung_may || [])), top = o.top || 8;
  const ds = top === 'all' ? par : par.slice(0, +top), tong = par.reduce((s, r) => s + r.phut, 0);
  const ba = par.slice(0, 3).reduce((s, r) => s + r.phut, 0);
  const html = `<div class="tq-hang tq-giua">${soLon(fmtNum(tong), 'phút', `Tổng thời gian dừng${tong ? ` · 3 lỗi đầu chiếm ${fmtNum((ba / tong) * 100, 0)}%` : ''}`)}
      <label class="tq-nho no-print">Hiện <select data-o="top" class="nn-input">${[['8', 'Top 8'], ['15', 'Top 15'], ['all', 'Tất cả']].map(([v, t]) => `<option value="${v}" ${String(top) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    ${tieu('Phút dừng · số lần')}${ngang(ds.map((r) => ({ ten: `${r.ma ? `${r.ma} · ` : ''}${r.ten}`, v: r.phut, chu: `${fmtNum(r.phut)}′`, duoi: `${r.lan} lần` })), { nm: 200 })}<a class="db-more" href="#/loi">Xem danh sách lỗi →</a>`;
  const ct = `% của 3 lỗi đầu = Phút dừng 3 lỗi nhiều nhất ÷ Tổng phút dừng${tong ? ` = <em>${fmtNum(ba)} ÷ ${fmtNum(tong)} = ${fmtNum((ba / tong) * 100, 0)}%</em>` : ''}`;
  return { ct, html, xuat: [{ sheet: 'LoiDungMay', rows: par.map((r) => ({ 'Mã lỗi': r.ma, 'Tên lỗi': r.ten, 'Số lần': r.lan, 'Phút': r.phut, 'Tỷ lệ (%)': r1(r.tyLe), 'Lũy kế (%)': r1(r.luyKe) })) }] };
}

// ---------------------------------------------------------------- 9. 6 TỔN THẤT LỚN
function o9({ f, k, kho }) {
  const a = gop(locPhieu(kho.rows, f, k)), ds = [1, 2, 3, 4, 5, 6].map((i) => ({ i, v: a.L[i] })), tong = ds.reduce((s, x) => s + x.v, 0);
  const lon = [...ds].sort((x, y) => y.v - x.v)[0];
  const html = `${soLon(fmtNum(tong), 'phút', tong ? `Phút-máy · lớn nhất: ${esc(NHOM_TT[lon.i])} (${fmtNum((lon.v / tong) * 100, 0)}%)` : 'Phút-máy')}
    ${tieu('Phút-máy · tỷ lệ')}${ngang(ds.map((x) => ({ ten: `${x.i}. ${NHOM_TT[x.i]}`, v: x.v, chu: fmtNum(x.v), duoi: tong ? `${fmtNum((x.v / tong) * 100, 0)}%` : '' })), { nm: 200 })}`;
  const ct = 'Hỏng hóc, chuẩn bị / điều chỉnh, dừng ngắn = tổng phút dừng của nhóm đó · Giảm tốc độ = Giờ chạy − Tổng SL ÷ Tốc độ định mức · Lỗi trong quá trình, lỗi khởi động = SL lỗi ÷ Tốc độ định mức';
  return { ct, html, xuat: [{ sheet: 'TonThat', rows: ds.map((x) => ({ 'Nhóm': `${x.i}. ${NHOM_TT[x.i]}`, 'Phút': Math.round(x.v), 'Tỷ lệ (%)': tong ? r1(x.v / tong) : null })) }] };
}

// ---------------------------------------------------------------- 10. VIỆC TỒN ĐỌNG
function o10({ f, k, kho, o }) {
  const mo = f.ngay === 'mo', tu = mo ? addDays(kho.homNay, -13) : k.from, den = mo ? kho.homNay : k.to;
  const hop = (d) => (!f.nm || d.phieu.nha_may_id === f.nm) && (!f.muc || (f.muc.startsWith('dc:') ? d.phieu.day_chuyen_id === f.muc.slice(3) : d.phieu.may_id === f.muc.slice(2))) && (!f.nguoiXL || d.nguoi_xu_ly_id === f.nguoiXL);
  const tatCa = kho.loi.filter(hop), dangMo = tatCa.filter((d) => d.tinh_trang !== 'da_xu_ly');
  const trongKy = tatCa.filter((d) => d.phieu.ngay >= tu && d.phieu.ngay <= den);
  const tt = f.tt || 'chua';
  const danhSach = (mo ? (tt === 'chua' ? dangMo : tatCa) : trongKy).filter((d) => (tt === 'chua' ? d.tinh_trang !== 'da_xu_ly' : tt === 'all' ? true : d.tinh_trang === tt));
  const gioHan = (d) => (cat.caiDatOf(d.phieu.nha_may_id).gio_qua_han || 4);
  const tuoi = (d) => Math.max(0, stopAgeHours(d, d.phieu) || 0);
  const quaHan = dangMo.filter((d) => tuoi(d) > gioHan(d));
  const xongLuc = (d) => (d.cap_nhat_luc ? String(new Date(d.cap_nhat_luc).toLocaleDateString('sv-SE')) : d.phieu.ngay);
  const daXong = tatCa.filter((d) => d.tinh_trang === 'da_xu_ly' && xongLuc(d) >= tu && xongLuc(d) <= den);
  const lau = daXong.filter((d) => d.cap_nhat_luc).map((d) => { const bd = new Date(`${d.phieu.ngay}T${hm(d.gio_bd) || '00:00'}:00`); if (d.phieu.gio_bd && hm(d.gio_bd) < hm(d.phieu.gio_bd)) bd.setDate(bd.getDate() + 1); return (new Date(d.cap_nhat_luc) - bd) / 36e5; }).filter((x) => x >= 0);
  const tb = lau.length ? lau.reduce((a, x) => a + x, 0) / lau.length : null;
  const moc = mocNgay(tu, den);
  const tuoiTxt = (h) => (h < 1 ? `${Math.round(h * 60)} phút` : h < 24 ? `${fmtNum(h, 0)} giờ` : `${fmtNum(h / 24, 0)} ngày`);
  const theoDv = new Map();
  for (const d of dangMo) { const ten = d.phieu.day_chuyen_id ? cat.name('day_chuyen', d.phieu.day_chuyen_id) : cat.name('may', d.phieu.may_id); theoDv.set(ten, (theoDv.get(ten) || 0) + 1); }
  const uuTien = [...danhSach].sort((a, b) => (a.tinh_trang === 'da_xu_ly' ? 1 : 0) - (b.tinh_trang === 'da_xu_ly' ? 1 : 0) || tuoi(b) - tuoi(a));
  // ca thiếu phiếu 7 ngày gần nhất + số việc khác
  const fDv = { nm: f.nm, muc: f.muc };
  const thieu = caThieu({ from: addDays(kho.homNay, -6), to: kho.homNay, f: fDv, rows: kho.rows, lich: kho.lich, khongChay: kho.khongChay });
  const bay = addDays(kho.homNay, -6), gan = locPhieu(kho.rows, fDv, { from: bay, to: kho.homNay });
  const cho = groupEntries(gan).filter((e) => e.rep.p.trang_thai === 'da_gui').length, thieuTD = gop(gan).missingSpeed;
  const nhap = kho.gcNhap.filter((g) => !f.nm || g.nha_may_id === f.nm).length;
  const html = the([['Đang mở', `${fmtNum(dangMo.length)} <small>lỗi</small>`, Object.keys(TINH_TRANG).filter((x) => x !== 'da_xu_ly').map((x) => [dangMo.filter((d) => d.tinh_trang === x).length, TINH_TRANG[x].label.toLowerCase()]).filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(' · ')],
    ['Quá hạn', `${fmtNum(quaHan.length)} <small>lỗi</small>`, quaHan.length ? `Lâu nhất ${tuoiTxt(Math.max(...quaHan.map(tuoi)))}` : '', quaHan.length ? 'do' : ''],
    [mo ? 'Đã xử lý (14 ngày)' : 'Đã xử lý trong kỳ', `${fmtNum(daXong.length)} <small>lỗi</small>`, ''], ['Thời gian xử lý trung bình', tb == null ? '—' : tb < 24 ? `${fmtNum(tb, 1)} <small>giờ</small>` : `${fmtNum(tb / 24, 1)} <small>ngày</small>`, '']])
    + `<div class="tq-ba mot"><div>${tieu('Phát sinh và đã xử lý theo ngày')}${chuGiai([['var(--tq-mo)', 'Phát sinh'], ['var(--tq-xong)', 'Đã xử lý']])}${cot(moc.map((m) => trongKy.filter((d) => d.phieu.ngay >= m.from && d.phieu.ngay <= m.to).length), { nhan: sapXepNhan(moc), hai: moc.map((m) => daXong.filter((d) => { const x = xongLuc(d); return x >= m.from && x <= m.to; }).length), mau: 'var(--tq-mo)', mau2: 'var(--tq-xong)', w: 430, h: 180 })}</div>
      <div>${tieu('Lỗi mở theo tuổi')}${ngang([['Dưới 4 giờ', 0, 4], ['4 – 24 giờ', 4, 24], ['1 – 3 ngày', 24, 72], ['Trên 3 ngày', 72, Infinity]].map(([ten, a, b]) => ({ ten, v: dangMo.filter((d) => tuoi(d) >= a && tuoi(d) < b).length })), { mau: 'var(--tq-mo)', nm: 90 })}
        ${tieu('Lỗi mở theo dây chuyền / máy')}${ngang([...theoDv].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([ten, v]) => ({ ten, v })), { nm: 120 })}</div>
      <div>${tieu(tt === 'chua' ? 'Cần làm trước' : 'Danh sách')}<div class="tq-cuon"><table class="tq-ds"><thead><tr><th>Lỗi · máy</th><th>Mở</th><th>Tình trạng</th></tr></thead><tbody>${uuTien.slice(0, 8).map((d) => `<tr><td><b>${esc(d.ten_loi || 'Chưa đặt tên')}</b> · ${esc(cat.name('may', d.phieu.may_id))}<small>${fmtDate(d.phieu.ngay)}${d.nguoi_xu_ly_id ? ` · ${esc(cat.person(d.nguoi_xu_ly_id))}` : ''}</small></td><td>${d.tinh_trang === 'da_xu_ly' ? '—' : tuoiTxt(tuoi(d))}</td>
        <td>${d.tinh_trang !== 'da_xu_ly' && tuoi(d) > gioHan(d) ? badge('danger', 'warn', 'Quá hạn') : badge(TINH_TRANG[d.tinh_trang]?.tone || 'info', TINH_TRANG[d.tinh_trang]?.icon || 'info', TINH_TRANG[d.tinh_trang]?.label || '')}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Không có lỗi nào khớp bộ lọc</td></tr>'}</tbody></table></div>
        <div class="tq-chu"><span>Phiếu chờ xác nhận: <b>${cho}</b></span><span>Giao ca còn nháp: <b>${nhap}</b></span><span>Phiếu thiếu tốc độ: <b>${thieuTD}</b></span><a href="#/loi">Xem danh sách lỗi →</a></div></div></div>
    <div class="print-only">Ca thiếu phiếu (7 ngày): <b>${thieu.thieu.length}</b></div>
    <div class="tq-thieu"><button type="button" class="nn-btn nn-btn-secondary nn-btn-md" data-o="moThieu" data-v="${o.moThieu ? '' : '1'}">${o.moThieu ? '▾' : '▸'} Ca thiếu phiếu (7 ngày): <b class="${thieu.thieu.length ? 'nx-down' : ''}">${thieu.thieu.length}</b></button>
      <span class="tq-ghi">Không tính ${thieu.bo} ca: ngày nghỉ theo lịch hoặc đã báo không chạy.${kho.thieuSql ? ' Chưa chạy file SQL 1.38 nên chưa lưu được lịch nghỉ.' : ''}</span></div>
    ${o.moThieu ? `<div class="tq-cuon"><table class="tq-ds"><thead><tr><th>Ngày</th><th>Ca</th><th>Dây chuyền / máy</th><th></th></tr></thead><tbody>${thieu.thieu.slice(0, 100).map((x, i) => `<tr><td>${fmtDate(x.ngay)}</td><td>${esc(x.ca.ten)}</td><td>${esc(x.dv.ten)}</td>
      <td class="tq-nut">${can.ghiPhieu() ? '<a class="nn-btn nn-btn-secondary nn-btn-sm" href="#/ghi-phieu/moi">Ghi phiếu</a>' : ''}${can.admin() ? `<button type="button" class="nn-btn nn-btn-secondary nn-btn-sm" data-khongchay="${i}">Không chạy ca này</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Không thiếu ca nào</td></tr>'}</tbody></table></div>` : ''}`;
  return { html, thieu: thieu.thieu, xuat: [{ sheet: 'ViecTonDong', rows: uuTien.map((d) => ({ 'Ngày': fmtDate(d.phieu.ngay), 'Ca': cat.name('ca', d.phieu.ca_id), 'Dây chuyền': d.phieu.day_chuyen_id ? cat.name('day_chuyen', d.phieu.day_chuyen_id) : '', 'Máy': cat.name('may', d.phieu.may_id), 'Lỗi': d.ten_loi || '', 'Phút dừng': d.phut, 'Tình trạng': TINH_TRANG[d.tinh_trang]?.label || '', 'Người xử lý': cat.person(d.nguoi_xu_ly_id), 'Ghi chú': d.ghi_chu || '' })) },
    { sheet: 'CaThieuPhieu', rows: thieu.thieu.map((x) => ({ 'Ngày': fmtDate(x.ngay), 'Ca': x.ca.ten, 'Dây chuyền / máy': x.dv.ten })) }] };
}

/** loc: các ô chọn hiện trong đầu ô; macDinh: giá trị khi chưa lọc (ghi đè bộ lọc chung) */
export const CAC_O = [
  { so: 1, ten: 'Con người', rong: true, loc: ['ngay', 'nm', 'kip', 'nguoi'], macDinh: { ngay: 'homqua' }, ve: o1 },
  { so: 2, ten: 'Sản lượng và lỗi theo bộ phận', rong: true, loc: ['ngay', 'nm', 'bp', 'sp'], macDinh: {}, ve: o2 },
  { so: 3, ten: 'OEE toàn hệ thống', rong: true, loc: ['ngay', 'nm', 'bp', 'muc', 'kv', 'sp'], macDinh: {}, ve: o3 },
  { so: 4, ten: 'TEEP — có phải đầu tư thêm máy không?', loc: ['ngay', 'nm', 'muc'], macDinh: { ngay: '30d' }, ve: o4 },
  { so: 5, ten: 'OPE', loc: ['ngay', 'nm', 'muc'], macDinh: {}, ve: o5 },
  { so: 6, ten: 'MTBF — thời gian giữa 2 lần hỏng', loc: ['ngay', 'nm', 'muc'], macDinh: {}, ve: doTinCay('MTBF') },
  { so: 7, ten: 'MTTR — thời gian sửa trung bình', loc: ['ngay', 'nm', 'muc'], macDinh: {}, ve: doTinCay('MTTR') },
  { so: 8, ten: 'Lỗi dừng máy nhiều nhất', loc: ['ngay', 'nm', 'muc'], macDinh: {}, ve: o8 },
  { so: 9, ten: '6 tổn thất lớn', loc: ['ngay', 'nm', 'muc', 'sp'], macDinh: {}, ve: o9 },
  { so: 10, ten: 'Việc tồn đọng — lỗi cần xử lý', rong: true, loc: ['ngay', 'nm', 'muc', 'tt', 'nguoiXL'], macDinh: { ngay: 'mo' }, ve: o10 },
];
