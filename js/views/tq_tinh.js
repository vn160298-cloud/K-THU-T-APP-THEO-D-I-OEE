// v1.38 — TỔNG QUAN: phần tính toán cho 10 ô (không dựng giao diện). Công thức OEE / TEEP / MTBF giữ nguyên ở kpi.js.
import { S, cat } from '../api.js';
import { aggregate } from '../kpi.js';
import { today, addDays, daysBetween, monthStart, hm, loaiNgayNghi } from '../lib.js';
import { shiftsOf } from './today.js';
import { loaiBB, laChao, tenSp } from './sl_dg.js';

export const KHOANG = [['homnay', 'Hôm nay'], ['homqua', 'Hôm qua'], ['7d', '7 ngày qua'], ['30d', '30 ngày qua'], ['thangnay', 'Tháng này'], ['thangtruoc', 'Tháng trước'], ['tuchon', 'Tự chọn…']];
/** preset -> { from, to } ('tuchon' dùng from / to đã chọn) */
export function khoang(preset, from, to) {
  const t = today();
  if (preset === 'homnay') return { from: t, to: t };
  if (preset === 'homqua') { const q = addDays(t, -1); return { from: q, to: q }; }
  if (preset === '30d') return { from: addDays(t, -29), to: t };
  if (preset === 'thangnay') return { from: monthStart(t), to: t };
  if (preset === 'thangtruoc') { const cuoi = addDays(monthStart(t), -1); return { from: monthStart(cuoi), to: cuoi }; }
  if (preset === 'tuchon') { const a = from || addDays(t, -6), b = to || t; return a <= b ? { from: a, to: b } : { from: b, to: a }; }
  return { from: addDays(t, -6), to: t };   // 7 ngày qua
}
/** Kỳ liền trước cùng độ dài */
export const kyTruoc = ({ from, to }) => { const n = daysBetween(from, to); return { from: addDays(from, -n), to: addDays(from, -1) }; };

/** Các mốc trên trục ngày: theo ngày; dài hơn 45 ngày thì gộp theo tuần. [{ from, to, nhan }] */
export function mocNgay(from, to) {
  const n = daysBetween(from, to), buoc = n > 45 ? 7 : 1, out = [];
  for (let d = from; d <= to; d = addDays(d, buoc)) {
    const e = buoc === 7 ? (addDays(d, 6) > to ? to : addDays(d, 6)) : d;
    out.push({ from: d, to: e, nhan: `${d.slice(8, 10)}/${d.slice(5, 7)}` });
  }
  return out;
}

export const bpCua = (p) => p.bo_phan_id || S.cat.byId.may[p.may_id]?.bo_phan_id;
const maCuaSp = (id) => S.cat.byId.san_pham[id]?.ma || '';

/** Danh sách máy theo bộ lọc (nhà máy, khu vực, bộ phận, dây chuyền / máy) */
export function mayLoc(f) {
  const thanhVien = f.muc?.startsWith('dc:') ? new Set(cat.members(f.muc.slice(3)).map((x) => x.may_id)) : null;
  return S.cat.may.filter((m) => m.hoat_dong && (!f.nm || m.nha_may_id === f.nm) && (!f.kv || m.khu_vuc_id === f.kv) && (!f.bp || m.bo_phan_id === f.bp)
    && (!thanhVien || thanhVien.has(m.id)) && (!f.muc?.startsWith('m:') || m.id === f.muc.slice(2)));
}
/** Phiếu (đã tính chỉ số) theo bộ lọc và khoảng ngày của ô */
export function locPhieu(rows, f, k = f) {
  const ids = new Set(mayLoc(f).map((m) => m.id));
  return rows.filter(({ p }) => p.ngay >= k.from && p.ngay <= k.to && ids.has(p.may_id) && (!f.muc?.startsWith('dc:') || p.day_chuyen_id === f.muc.slice(3))
    && (!f.sp || maCuaSp(p.san_pham_id) === f.sp || (p.sl_dg || []).some((r) => r.ma_sp === f.sp)));
}

// ---------------------------------------------------------------- Ô 4: TEEP — có phải thêm máy không
export const NHOM_SP = [['nhom:chai', 'Tất cả yến chai'], ['nhom:lon', 'Tất cả yến lon'], ['nhom:chao', 'Tất cả cháo']];
const nhomCua = (ma) => (laChao(ma) ? 'nhom:chao' : loaiBB(ma) === 'lon' ? 'nhom:lon' : 'nhom:chai');
const chonDuoc = (ma, chon) => !!ma && (chon.startsWith('nhom:') ? nhomCua(ma) === chon : ma === chon);
/** Phần thời gian hiệu quả của 1 phiếu dành cho sản phẩm đang chọn (phiếu Đóng gói nhiều sản phẩm: chia theo số lượng) */
export function tyPhan({ p }, chon) {
  if (!chon) return 1;
  const ds = (p.sl_dg || []).filter((r) => r.ma_sp);
  if (ds.length) {
    const sl = (r) => +r.tong_chai || +r.tong_sku || 0, tong = ds.reduce((a, r) => a + sl(r), 0);
    return tong > 0 ? ds.filter((r) => chonDuoc(r.ma_sp, chon)).reduce((a, r) => a + sl(r), 0) / tong : 0;
  }
  return chonDuoc(maCuaSp(p.san_pham_id), chon) ? 1 : 0;
}
/** Sản phẩm có trong phiếu (để chọn ở ô TEEP) */
export function spTrongPhieu(rows) {
  const m = new Map();
  for (const { p } of rows) {
    for (const r of p.sl_dg || []) if (r.ma_sp && !m.has(r.ma_sp)) m.set(r.ma_sp, tenSp(r.ma_sp));
    const ma = maCuaSp(p.san_pham_id); if (ma && !m.has(ma)) m.set(ma, S.cat.byId.san_pham[p.san_pham_id].ten);
  }
  return [...m].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'vi'));
}
/** Phút chạy kế hoạch của 1 ca của máy (trung bình các ca của bộ phận; chưa khai thì 7,5 giờ) */
function phutCa(mayId) {
  const ds = shiftsOf(mayId).map((c) => {
    const ph = (t) => { const [h, m] = hm(t).split(':').map(Number); return h * 60 + m; };
    if (!c.gio_bd || !c.gio_kt) return null;
    let d = ph(c.gio_kt) - ph(c.gio_bd); if (d <= 0) d += 1440;
    return d - (+c.nghi_phut || 0);
  }).filter((x) => x > 0);
  return ds.length ? ds.reduce((a, x) => a + x, 0) / ds.length : 450;
}
/**
 * Mỗi dây chuyền / máy đơn: đang dùng bao nhiêu % thời gian lịch (TEEP), thêm được bao nhiêu nhờ cải tiến OEE, nhờ thêm ca,
 * và mức cần đạt khi tăng sản lượng sản phẩm đã chọn thêm `tang` %. muc: 1 đủ sẵn · 2 cải tiến OEE là đủ · 3 cần thêm ca · 4 phải thêm máy.
 * donVi = xepHangOEE(...).hang ; days = số ngày của kỳ.
 */
export function congSuat(donVi, days, { sp = '', tang = 30, maxCa = 2, ngayThang = 26, oeeMT = 0.85 } = {}) {
  const lich = days * 1440;
  return donVi.map((u) => {
    const rows = u.rows.filter((r) => !r.c.kt && r.c.hasSpeed && r.c.ppt > 0);
    const good = rows.reduce((a, r) => a + r.c.goodTime, 0), ppt = rows.reduce((a, r) => a + r.c.ppt, 0);
    if (!ppt || !lich) return null;
    const goodSp = rows.reduce((a, r) => a + r.c.goodTime * tyPhan(r, sp), 0);
    if (sp && !goodSp) return null;   // không chạy sản phẩm đang chọn
    const teep = good / lich, load = ppt / lich, oee = good / ppt;
    const mayDau = u.line ? cat.members(u.line.id)[0]?.may_id : u.may.id;
    const lmax = (maxCa * phutCa(mayDau) * ngayThang) / (30 * 1440);
    const ct = Math.max(teep, load * oeeMT), max = Math.max(ct, lmax * oeeMT), them = (goodSp / lich) * (tang / 100), can = teep + them;
    const muc = tang <= 0 || can <= teep ? 1 : can <= ct + 1e-9 ? 2 : can <= max + 1e-9 ? 3 : 4;
    return { ten: u.ten, teep, load, oee, ct, max, can, muc, toiDa: goodSp > 0 ? ((max - teep) / (goodSp / lich)) * 100 : null, phanSp: good > 0 ? goodSp / good : 0 };
  }).filter(Boolean).sort((a, b) => b.muc - a.muc || (a.toiDa ?? 0) - (b.toiDa ?? 0));
}

// ---------------------------------------------------------------- Ô 10: ca thiếu phiếu
/** Dây chuyền đang dùng + máy đơn sản xuất (không gồm máy phụ trợ) */
export function donViGhiPhieu(f) {
  const may = mayLoc(f), ids = new Set(may.map((m) => m.id)), out = [];
  for (const l of S.cat.day_chuyen.filter((x) => x.hoat_dong && (!f.nm || x.nha_may_id === f.nm))) {
    const mem = cat.members(l.id);
    if (mem.length && mem.some((x) => ids.has(x.may_id))) out.push({ key: `dc:${l.id}`, ten: cat.lineLabel(l), nm: l.nha_may_id, lineId: l.id, mayDau: mem[0].may_id });
  }
  for (const m of may) if (!cat.lineOfMay(m.id) && cat.cachTinh(m.id) !== 'phu_tro') out.push({ key: `m:${m.id}`, ten: `${m.ma} · ${m.ten}`, nm: m.nha_may_id, mayId: m.id, mayDau: m.id });
  return out;
}
const thu = (ngay) => new Date(`${ngay}T12:00:00`).getDay();
/** Ngày nghỉ của nhà máy: nghỉ hằng tuần (cai_dat.nghi_tuan, mặc định Chủ nhật) hoặc nằm trong lịch nghỉ */
export function laNgayNghi(nm, ngay, lich = []) {
  const tuan = S.cat.byId.cai_dat?.[nm]?.nghi_tuan;
  return (tuan ?? [0]).includes(thu(ngay)) || lich.some((x) => x.nha_may_id === nm && ngay >= x.tu && ngay <= x.den);
}
/**
 * Ca đã kết thúc mà chưa có phiếu trong khoảng [from, to]. rows = phiếu (mọi phiếu của khoảng, kể cả nháp).
 * Chỉ đòi phiếu ở ca mà dây chuyền / máy đó CÓ chạy trong dữ liệu đã tải (khoảng 4 tuần gần đây) — máy không theo dõi, ca không bao giờ chạy thì không tính.
 * Không tính: ngày nghỉ theo lịch, ca đã báo "không chạy".
 * Trả { thieu: [{ ngay, ca, dv }], bo: số ca không tính }.
 */
export function caThieu({ from, to, f, rows, lich = [], khongChay = [], bayGio = new Date() }) {
  const dv = donViGhiPhieu(f), thieu = [];
  let bo = 0;
  const co = new Set(), khoaCa = (c) => `${c?.ten}|${hm(c?.gio_bd)}|${hm(c?.gio_kt)}`;
  const chay = new Set();
  for (const { p } of rows) { const k = khoaCa(S.cat.byId.ca[p.ca_id]), u = p.day_chuyen_id ? `dc:${p.day_chuyen_id}` : `m:${p.may_id}`; co.add(`${u}|${p.ngay}|${k}`); chay.add(`${u}|${k}`); }
  for (let d = from; d <= to && d <= today(); d = addDays(d, 1)) {
    for (const u of dv) {
      const ca = new Map();
      for (const c of shiftsOf(u.mayDau)) { const k = khoaCa(c); if (!ca.has(k)) ca.set(k, []); ca.get(k).push(c); }
      for (const [k, ds] of ca) {
        if (!chay.has(`${u.key}|${k}`) || co.has(`${u.key}|${d}|${k}`)) continue;
        const c = ds[0];
        const [h, m] = hm(c.gio_kt).split(':').map(Number), kt = new Date(`${d}T00:00:00`); kt.setHours(h, m);
        if (hm(c.gio_kt) <= hm(c.gio_bd)) kt.setDate(kt.getDate() + 1);   // ca đêm
        if (kt > bayGio) continue;
        const ids = new Set(ds.map((x) => x.id));
        if (laNgayNghi(u.nm, d, lich) || khongChay.some((x) => x.ngay === d && ids.has(x.ca_id) && (x.day_chuyen_id ? `dc:${x.day_chuyen_id}` : `m:${x.may_id}`) === u.key)) { bo++; continue; }
        thieu.push({ ngay: d, ca: c, dv: u });
      }
    }
  }
  thieu.sort((a, b) => b.ngay.localeCompare(a.ngay) || String(a.ca.ten).localeCompare(String(b.ca.ten), 'vi', { numeric: true }) || a.dv.ten.localeCompare(b.dv.ten, 'vi', { numeric: true }));
  return { thieu, bo };
}

// ---------------------------------------------------------------- Ô 1: con người của 1 kíp
const tach = (ns) => { const t = String(ns || '').trim(), i = t.lastIndexOf(' - '); return i > 0 ? { ten: t.slice(0, i).trim(), ma: t.slice(i + 3).trim() } : { ten: t, ma: '' }; };
const khoaNguoi = (x) => (x.ma || x.ten).toLowerCase();
/** gcs = báo cáo giao ca đã gửi của kíp trong kỳ; roster = nhân sự theo ca của kíp. */
export function conNguoiKip(gcs, roster) {
  const nguoi = new Map();
  // cùng 1 người: trùng mã; hoặc trùng tên khi một bên không ghi mã (gõ tay)
  const lay = (ns) => {
    const x = tach(ns), k = khoaNguoi(x);
    if (nguoi.has(k)) return nguoi.get(k);
    const trung = [...nguoi.values()].find((y) => y.ten.toLowerCase() === x.ten.toLowerCase() && (!x.ma || !y.ma));
    if (trung) return trung;
    nguoi.set(k, { ...x, k, vang: [], tc: 0, kl: [], ngayTC: new Map(), ngayVang: new Map() }); return nguoi.get(k);
  };
  for (const n of roster) lay(n.ma_nv ? `${n.ho_ten} - ${n.ma_nv}` : n.ho_ten);
  const ngayNghi = new Map();   // v1.42: ngày mà mọi báo cáo đều là ngày nghỉ (Chủ nhật / lễ)
  const ngay = new Map(), loaiVang = { ca_ngay: 0, nua_buoi: 0, gio: 0 };
  let dinh = 0, comat = 0, vang = 0, gio = 0, kl = 0;
  for (const g of [...gcs].sort((a, b) => a.ngay.localeCompare(b.ngay))) {
    const cn = g.con_nguoi || {}, d = ngay.get(g.ngay) || { comat: 0, vang: 0, dinh: 0 };
    const nghi = !!loaiNgayNghi(g.ngay, cn);
    ngayNghi.set(g.ngay, nghi && ngayNghi.get(g.ngay) !== false);
    if (nghi) d.comat += +cn.co_mat || 0;   // chỉ để vẽ biểu đồ, không tính vào tỷ lệ có mặt
    else if (cn.dinh_bien != null && cn.co_mat != null) { dinh += +cn.dinh_bien || 0; comat += +cn.co_mat || 0; d.dinh += +cn.dinh_bien || 0; d.comat += +cn.co_mat || 0; }
    for (const r of nghi ? [] : cn.vang_ds || []) {
      if (!r.ns) continue;
      const x = lay(r.ns); x.vang.push({ ngay: g.ngay, loai: r.loai, gio: +r.so_gio || 0, ly_do: r.ly_do || '' }); x.ngayVang.set(g.ngay, r);
      vang++; d.vang++; if (r.loai in loaiVang) loaiVang[r.loai]++;
    }
    for (const r of cn.tang_ca || []) { if (!r.ns) continue; const x = lay(r.ns); x.tc += +r.gio || 0; gio += +r.gio || 0; x.ngayTC.set(g.ngay, (x.ngayTC.get(g.ngay) || 0) + (+r.gio || 0)); }
    for (const r of cn.ky_luat_ds || []) { if (!r.ns) continue; const x = lay(r.ns); x.kl.push({ ngay: g.ngay, loi: (r.loi || []).join(', '), ghi_chu: r.ghi_chu || '' }); kl++; }
    ngay.set(g.ngay, d);
  }
  return { ngayNghi: new Set([...ngayNghi].filter(([, v]) => v).map(([d]) => d)), nguoi: [...nguoi.values()], ngay, loaiVang, dinh, comat, vang, gio, kl, soBaoCao: gcs.length };
}

/** OEE / A / P / Q theo từng mốc ngày */
export const theoMoc = (rows, moc, f) => moc.map((m) => { const x = rows.filter((r) => r.p.ngay >= m.from && r.p.ngay <= m.to); return x.length ? f(aggregate(x.map((r) => r.c)), x, m) : null; });
