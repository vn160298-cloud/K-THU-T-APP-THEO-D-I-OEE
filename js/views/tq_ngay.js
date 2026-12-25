// v1.29 — TỔNG QUAN THEO NGÀY: ô "Con người" (báo cáo giao ca: có mặt, người nghỉ, người tăng ca, người bị kỷ luật)
// + 2 ô "Sản xuất" và "Đóng gói" (sản lượng ĐẠT = không gồm hàng lỗi, lỗi, OEE). Mới vào trang luôn hiện NGÀY HÔM QUA.
// Kế toán (gioiHan = true): chỉ thấy Con người và phần Sản lượng (ẩn lỗi + OEE).
import { S, sb, cat, errText } from '../api.js';
import { loadCalc } from '../data.js';
import { aggregate } from '../kpi.js';
import { esc, icon, fmtNum, fmtPct, fmtDate, today, addDays, loaiNgayNghi } from '../lib.js';

const VANG = { ca_ngay: 'Cả ngày', nua_buoi: 'Nửa buổi', gio: 'Theo giờ' };
/** "Họ tên - Mã NV" -> { ten, ma } */
const tachNguoi = (ns) => { const t = String(ns || '').trim(); const i = t.lastIndexOf(' - '); return i > 0 ? { ten: t.slice(0, i).trim(), ma: t.slice(i + 3).trim() } : { ten: t, ma: '' }; };
const kipTen = (g) => [cat.name('bo_phan', g.bo_phan_id), g.kip_id ? cat.name('kip', g.kip_id) : cat.name('ca', g.ca_id)].filter(Boolean).join(' · ');
const num = (v) => (+v || 0);
const spIdMa = (ma) => S.cat.san_pham.find((p) => p.ma === ma && p.nha_may_id === S.nm) || S.cat.san_pham.find((p) => p.ma === ma);
const tenSp = (ma) => spIdMa(ma)?.ten || ma || '—';

// ---------------------------------------------------------------- dữ liệu
/** Con người: gộp từ các báo cáo giao ca đã gửi trong ngày */
export function tinhConNguoi(gcs) {
  const out = { dinh: 0, comat: 0, coDinh: false, vang: [], tangCa: [], kyLuat: [], gioTC: 0, nBao: gcs.length, theoKip: [] };
  for (const g of gcs) {
    const cn = g.con_nguoi || {}, nghi = loaiNgayNghi(g.ngay, cn);   // v1.42: ngày nghỉ không tính vào có mặt / định biên
    const dinh = nghi || cn.dinh_bien == null ? null : num(cn.dinh_bien), comat = cn.co_mat == null ? null : num(cn.co_mat);
    const k = { ten: kipTen(g), dinh, comat, vang: 0, tc: 0, gio: 0, nghi };
    if (!nghi) out.ngayThuong = true;
    if (dinh != null && comat != null) { out.dinh += dinh; out.comat += comat; out.coDinh = true; }
    for (const r of nghi ? [] : cn.vang_ds || []) {
      if (!r.ns) continue; k.vang++;
      out.vang.push({ ...tachNguoi(r.ns), loai: r.loai === 'gio' ? `${fmtNum(num(r.so_gio))} giờ` : VANG[r.loai] || r.loai || '', ly_do: r.ly_do || '', kip: kipTen(g) });
    }
    for (const r of cn.tang_ca || []) {
      if (!r.ns) continue; k.tc++; k.gio += num(r.gio);
      out.tangCa.push({ ...tachNguoi(r.ns), gio: num(r.gio), ly_do: r.ly_do || '', kip: kipTen(g) }); out.gioTC += num(r.gio);
    }
    for (const r of cn.ky_luat_ds || []) {
      if (!r.ns) continue;
      out.kyLuat.push({ ...tachNguoi(r.ns), loi: (r.loi || []).join(', '), ghi_chu: r.ghi_chu || '', kip: kipTen(g) });
    }
    out.theoKip.push(k);
  }
  return out;
}

/** Sản xuất / Đóng gói của 1 ngày: sản lượng ĐẠT (= máy đếm − lỗi), lỗi, OEE. Kèm ngày trước để so sánh. */
export function tinhBoPhan(rows, rowsTruoc, gcs, laDG) {
  const loc = (rs) => rs.filter((r) => !r.c.kt).filter((r) => { const bp = r.p.bo_phan_id || S.cat.byId.may[r.p.may_id]?.bo_phan_id; return laDG ? cat.laDongGoi(bp) : cat.laSanXuat(bp); });
  const mine = loc(rows), prev = loc(rowsTruoc);
  const a = aggregate(mine.map((r) => r.c)), ap = aggregate(prev.map((r) => r.c));
  const dem = mine.filter((r) => r.c.demSl !== false);
  const theoSp = new Map();
  const them = (ma, d, sku) => { const x = theoSp.get(ma) || { ten: tenSp(ma), dat: 0, sku: 0 }; x.dat += d; x.sku += sku; theoSp.set(ma, x); };
  let sku = 0, qa = 0;
  const loai = new Map();
  const loaiThem = (ten, sl) => { const t = String(ten || 'Lỗi khác').trim(); loai.set(t, (loai.get(t) || 0) + num(sl)); };
  for (const { p } of dem) {
    if (laDG) {
      const qt = new Map(); for (const r of (p.loi_dg?.qt || [])) { if (r.ma_sp) qt.set(r.ma_sp, (qt.get(r.ma_sp) || 0) + num(r.sl)); loaiThem(r.loi, r.sl); }
      const cu = (p.sl_dg || []).length > 0 && !(p.sl_dg || []).some((r) => r.da);   // phiếu ghi trước 1.29: các dòng còn gồm hàng lỗi
      const sp0 = new Set();
      for (const r of p.sl_dg || []) { sku += num(r.tong_sku); them(r.ma_sp, num(r.tong_chai), num(r.tong_sku)); sp0.add(r.ma_sp); }
      if (cu) for (const ma of sp0) { const x = theoSp.get(ma); if (x) x.dat = Math.max(0, x.dat - (qt.get(ma) || 0)); }
      for (const r of p.loi_dg?.qa || []) qa += r.tong_loi != null ? num(r.tong_loi) : (r.loi_ds || []).reduce((s, x) => s + num(x.sl), 0);
    } else {
      const ma = S.cat.byId.san_pham[p.san_pham_id]?.ma || '';
      const row = mine.find((r) => r.p === p);
      them(ma || p.san_pham_id || '—', row ? row.c.good : 0, 0);
    }
  }
  if (!laDG) {   // loại lỗi Sản xuất: từ báo cáo giao ca (phiếu chỉ giữ tổng số lỗi)
    for (const g of gcs.filter((x) => !cat.laDongGoi(x.bo_phan_id) && cat.laSanXuat(x.bo_phan_id))) {
      for (const r of g.chat_luong || []) {
        if (r.loi_ds) continue;                    // lỗi nguyên liệu: ghi nhận riêng
        if (r.gd && r.gd !== 'san_xuat') continue;  // chỉ lỗi trong quá trình
        loaiThem(r.loi, r.sl);
      }
    }
  }
  const lo = num(a.kd) + num(a.qt), loTruoc = num(ap.kd) + num(ap.qt);
  return {
    n: mine.length, oee: a.OEE, dat: num(a.good), datTruoc: prev.length ? num(ap.good) : null, sku, qa,
    lo, tyLo: a.tong > 0 ? lo / a.tong : null, tyLoTruoc: ap.tong > 0 ? loTruoc / ap.tong : null,
    spTop: [...theoSp.values()].sort((x, y) => y.dat - x.dat), loaiTop: [...loai.entries()].map(([ten, sl]) => ({ ten, sl })).filter((x) => x.sl > 0).sort((x, y) => y.sl - x.sl),
  };
}

// ---------------------------------------------------------------- HTML
const delta = (cur, truoc, gocNho = false) => {
  if (truoc == null || !isFinite(truoc) || truoc === 0) return '<span class="t-cap">Không có số hôm trước để so sánh</span>';
  const d = (cur - truoc) / truoc, tot = gocNho ? d <= 0 : d >= 0;
  return `<span class="${tot ? 'nx-up' : 'nx-down'}">${d >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(d) * 100, 1)}%</span> <span class="t-cap">so với hôm trước (${fmtNum(truoc)})</span>`;
};
const bars = (list, top, cls = '', donVi = '') => {
  const ds = list.slice(0, top), mx = Math.max(1, ...ds.map((x) => x.v));
  const khac = list.slice(top).reduce((s, x) => s + x.v, 0);
  return `<div class="db-bars">${ds.map((x) => `<div class="db-brow"><div class="db-nm" title="${esc(x.ten)}">${esc(x.ten)}</div><div class="db-track"><div class="db-fill ${cls}" style="width:${(x.v / mx) * 100}%"></div></div><div class="db-v">${fmtNum(x.v)}${x.sub ? `<small>${esc(x.sub)}</small>` : donVi ? `<small>${donVi}</small>` : ''}</div></div>`).join('')}
    ${khac > 0 ? `<div class="db-brow"><div class="db-nm t-cap">Khác (${list.length - top} mục)</div><div class="db-track"></div><div class="db-v">${fmtNum(khac)}</div></div>` : ''}</div>`;
};

function nguoiHtml(cn, ngay) {
  const tile = (v, nho, mo) => `<div class="nx-tile"><b>${v}<small>${nho || ''}</small></b><span>${mo}</span></div>`;
  const dsNguoi = (ds, f) => (ds.length ? ds.map(f).join('') : '<div class="t-cap" style="padding:8px 0">Không có</div>');
  const it = (x, phai, phu) => `<div class="nx-it"><span><b>${esc(x.ten)}</b>${x.ma ? ` · ${esc(x.ma)}` : ''}</span><span class="nx-t">${esc(phai)}</span><small>${esc(x.kip)}${phu ? ` — ${esc(phu)}` : ''}</small></div>`;
  const vangLoai = cn.vang.reduce((m, x) => { m[x.loai === 'Cả ngày' ? 0 : x.loai === 'Nửa buổi' ? 1 : 2]++; return m; }, [0, 0, 0]);
  return `<section class="db-sec"><div class="db-sec-h"><h2>Con người</h2><span>Toàn nhà máy · báo cáo giao ca đã gửi · ${fmtDate(ngay)}</span></div>
  <article class="db-card" style="gap:16px">
    <div class="db-card-h"><div class="db-card-t"><span class="db-n">1</span><h3>Chấm công và tăng ca trong ngày</h3><span class="db-per">${cn.nBao} báo cáo giao ca</span></div><span class="chip">Nguồn: Báo cáo giao ca</span></div>
    ${cn.nBao ? `<div class="nx-tiles">
      ${!cn.ngayThuong ? tile(fmtNum(new Set(cn.tangCa.map((x) => x.ma || x.ten)).size), ' người', 'Đi làm ngày nghỉ (tính tăng ca)') : tile(cn.coDinh ? `${fmtNum(cn.comat)}` : '—', cn.coDinh ? ` / ${fmtNum(cn.dinh)}` : '', cn.coDinh ? `Có mặt / định biên${cn.dinh ? ` (${fmtNum((cn.comat / cn.dinh) * 100, 0)}%)` : ''}` : 'Có mặt / định biên (chưa khai định biên)')}
      ${tile(fmtNum(cn.vang.length), ' người', `Nghỉ: ${vangLoai[0]} cả ngày · ${vangLoai[1]} nửa buổi · ${vangLoai[2]} theo giờ`)}
      ${tile(fmtNum(new Set(cn.tangCa.map((x) => x.ma || x.ten)).size), ' người', `Tăng ca: tổng ${fmtNum(cn.gioTC, 1)} giờ`)}
      ${tile(fmtNum(cn.kyLuat.length), ' người', 'Bị kỷ luật trong ngày')}</div>
    <table class="nx-bp"><thead><tr><th>Bộ phận · kíp</th><th>Định biên</th><th>Có mặt</th><th>Nghỉ</th><th>Tăng ca (người / giờ)</th></tr></thead><tbody>
      ${cn.theoKip.map((k) => `<tr><td>${esc(k.ten)}</td><td>${k.nghi ? 'Ngày nghỉ' : k.dinh == null ? '—' : fmtNum(k.dinh)}</td><td>${k.comat == null ? '—' : fmtNum(k.comat)}</td><td>${k.vang}</td><td>${k.tc} / ${fmtNum(k.gio, 1)}</td></tr>`).join('')}</tbody></table>
    <div class="nx-cols">
      <div class="nx-list"><h4>Người nghỉ <span class="chip">${cn.vang.length}</span></h4>${dsNguoi(cn.vang, (x) => it(x, x.loai, x.ly_do ? `Lý do: ${x.ly_do}` : ''))}</div>
      <div class="nx-list"><h4>Người tăng ca <span class="chip">${cn.tangCa.length}</span></h4>${dsNguoi(cn.tangCa, (x) => it(x, `${fmtNum(x.gio, 1)} giờ`, x.ly_do ? `Lý do: ${x.ly_do}` : ''))}
        ${cn.tangCa.length ? `<div class="nx-it" style="border-top:2px solid var(--line-strong)"><span><b>Tổng tăng ca</b></span><span class="nx-t">${fmtNum(cn.gioTC, 1)} giờ</span></div>` : ''}</div>
      <div class="nx-list"><h4>Người bị kỷ luật <span class="chip">${cn.kyLuat.length}</span></h4>${dsNguoi(cn.kyLuat, (x) => it(x, x.loi || 'Kỷ luật', x.ghi_chu ? `Ghi chú: ${x.ghi_chu}` : ''))}</div>
    </div>` : `<div class="db-none">Chưa có báo cáo giao ca đã gửi trong ngày ${fmtDate(ngay)}</div>`}
  </article></section>`;
}

function boPhanHtml(sx, dg, ngay, gioiHan) {
  const ngayTruoc = fmtDate(addDays(ngay, -1));
  const the = (so, ten, cls, d, laDG) => {
    const spBars = bars(d.spTop.map((x) => ({ ten: x.ten, v: x.dat, sub: laDG && x.sku ? `${fmtNum(x.sku)} SKU` : '' })), laDG ? 4 : 5);
    const loiBars = bars(d.loaiTop.map((x) => ({ ten: x.ten, v: x.sl })), 3, 'bad');
    return `<article class="db-card db-c6 nx-dept ${cls}">
      <div class="db-card-h"><div class="db-card-t"><span class="db-n">${so}</span><h3>${ten}</h3><span class="db-per">${fmtDate(ngay)}</span></div>${gioiHan ? '' : `<span class="chip">OEE&nbsp;<b>${d.oee == null ? '—' : fmtPct(d.oee)}</b></span>`}</div>
      ${d.n ? `<div class="nx-sub">Sản lượng đạt</div>
      <div class="nx-big"><div><div class="v">${fmtNum(d.dat)}<small>${laDG ? 'chai / hũ' : 'sp'}</small></div><div class="l">Không gồm hàng lỗi</div></div>
        ${laDG ? `<div><div class="v">${fmtNum(d.sku)}<small>SKU</small></div><div class="l">Tổng SKU (thành phẩm)</div></div>` : ''}
        <div>${delta(d.dat, d.datTruoc)}</div></div>
      ${spBars}
      ${gioiHan ? '' : `<div class="nx-sub">Hàng lỗi (tách riêng, không nằm trong sản lượng trên)</div>
      <div class="nx-big"><div><div class="v">${fmtNum(d.lo)}<small>sp</small></div><div class="l">${laDG ? 'Lỗi trong quá trình đóng gói (tính OEE)' : 'Lỗi trong quá trình + lỗi khởi động'}</div></div>
        <div><div class="v">${d.tyLo == null ? '—' : fmtNum(d.tyLo * 100, 2)}<small>%</small></div><div class="l">Tỷ lệ lỗi${d.tyLoTruoc == null ? '' : ` · ${ngayTruoc}: ${fmtNum(d.tyLoTruoc * 100, 2)}%`}</div></div>
        ${laDG ? `<div><div class="v">${fmtNum(d.qa)}<small>sp</small></div><div class="l">Lỗi QC đầu vào (chỉ ghi nhận, không trừ vào sản lượng)</div></div>` : ''}</div>
      ${d.loaiTop.length ? loiBars : ''}`}`
      : `<div class="db-none">Chưa có phiếu ghi nhận vận hành ${ten} trong ngày ${fmtDate(ngay)}</div>`}
    </article>`;
  };
  return `<section class="db-sec"><div class="db-sec-h"><h2>Sản lượng${gioiHan ? '' : ' và lỗi'} theo bộ phận</h2><span>${fmtDate(ngay)} · so với ${ngayTruoc}</span></div>
    <div class="db-grid">${the(2, 'Sản xuất', 'nx-sx', sx, false)}${the(3, 'Đóng gói', 'nx-dg', dg, true)}</div></section>`;
}

// ---------------------------------------------------------------- gắn vào trang
/**
 * Gắn khối "theo ngày" vào box. opts = { nm: id nhà máy ('' = mọi nhà máy), gioiHan: true (Kế toán: ẩn lỗi + OEE) }.
 * Trả về { setNm(nm), destroy() }.
 */
export function ganTongQuanNgay(box, opts = {}) {
  const st = { day: addDays(today(), -1), nm: opts.nm ?? S.nm };
  let gen = 0;
  box.innerHTML = `<div class="nx-day no-print">
      <span class="nx-d" data-d></span>
      <button class="nx-btn" data-go="-1">‹ Ngày trước</button><button class="nx-btn" data-go="y">Hôm qua</button><button class="nx-btn" data-go="t">Hôm nay</button><button class="nx-btn" data-go="+1">Ngày sau ›</button>
      <input type="date" class="nn-input nx-date" data-date aria-label="Chọn ngày">
      <span class="t-cap">Mới vào trang luôn hiện hôm qua. Hai phần bên dưới (Con người, Sản lượng${opts.gioiHan ? '' : ' và lỗi'}) theo ngày này.</span></div>
    <div data-nx><div class="empty">Đang tải…</div></div>`;
  const nx = box.querySelector('[data-nx]');
  async function load() {
    const my = ++gen, day = st.day;
    box.querySelector('[data-d]').textContent = `Ngày xem: ${fmtDate(day)}${day === addDays(today(), -1) ? ' (hôm qua)' : day === today() ? ' (hôm nay)' : ''}`;
    box.querySelector('[data-date]').value = day;
    box.querySelectorAll('[data-go="y"]').forEach((b) => b.classList.toggle('on', day === addDays(today(), -1)));
    box.querySelectorAll('[data-go="t"]').forEach((b) => b.classList.toggle('on', day === today()));
    if (!S.online) { nx.innerHTML = '<div class="empty">Đang ngoại tuyến — cần kết nối mạng để xem số liệu tổng hợp</div>'; return; }
    nx.innerHTML = '<div class="empty">Đang tải…</div>';
    try {
      let q = sb.from('giao_ca').select('id, bo_phan_id, kip_id, ca_id, trang_thai, con_nguoi, chat_luong, ngay').eq('ngay', day).neq('trang_thai', 'nhap');
      if (st.nm) q = q.eq('nha_may_id', st.nm);
      const [rows, truoc, gc] = await Promise.all([loadCalc(day, day, { nm: st.nm, force: true }), loadCalc(addDays(day, -1), addDays(day, -1), { nm: st.nm }), q]);
      if (gc.error) throw gc.error;
      if (my !== gen) return;   // đã đổi ngày trong lúc tải
      const gcs = (gc.data || []).filter((g) => !cat.laKyThuat(g.bo_phan_id));
      const sx = tinhBoPhan(rows, truoc, gcs, false), dg = tinhBoPhan(rows, truoc, gcs, true);
      nx.innerHTML = nguoiHtml(tinhConNguoi(gcs), day) + boPhanHtml(sx, dg, day, !!opts.gioiHan);
    } catch (e) { if (my === gen) nx.innerHTML = `<div class="empty">${esc(errText(e))}</div>`; }
  }
  const dat = (d) => { st.day = d; load(); };
  box.onclick = (e) => {
    const b = e.target.closest('[data-go]'); if (!b) return;
    const g = b.dataset.go;
    dat(g === 'y' ? addDays(today(), -1) : g === 't' ? today() : addDays(st.day, g === '+1' ? 1 : -1));
  };
  box.addEventListener('change', (e) => { if (e.target.matches('[data-date]') && e.target.value) dat(e.target.value); });
  load();
  return { setNm(nm) { st.nm = nm; load(); }, destroy() { gen++; box.onclick = null; } };
}
