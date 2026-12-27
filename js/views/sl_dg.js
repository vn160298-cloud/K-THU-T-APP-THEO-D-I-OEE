// v1.13 — Sản lượng Đóng gói theo từng sản phẩm / lô / xe (cùng cột với phần Năng suất của báo cáo giao ca Đóng gói,
// bỏ các cột đã có ở thông tin chung: ca, ngày đóng gói, nhà máy). Dùng trong phiếu ghi nhận vận hành máy của Đóng gói.
// Tổng SKU = Thùng × số thành phẩm / thùng + Lẻ · Tổng số lượng = SKU × số BTP / thành phẩm (đơn vị = đơn vị sản lượng của phiếu).
// v1.18: mỗi sản phẩm chọn ở thông tin chung tự có sẵn 1 dòng; STT xe chọn nhiều xe ("1, 2, 3") — v1.31–1.38 mỗi dòng 1 xe, từ v1.39 lại chọn nhiều xe 1 dòng; bảng thu gọn vừa màn hình (điện thoại: thẻ).
import { S, cat } from '../api.js';
import { noAccent, esc, icon, fmtNum, toInt, fmtDate } from '../lib.js';
import { $$, bindNum, chonNhieu, el, openSheet, inputField, toast } from '../ui.js';

/**
 * v1.28: quy cách đóng gói chọn trong danh sách HOẶC gõ tự do. Gõ tự do thì lưu chữ vào chính ô mã thành phẩm (ma_tp);
 * không có số thành phẩm / thùng để tự tính nên người ghi tự nhập Tổng SKU / Tổng số lượng.
 */
export const QC_TAY = '__tay__';
export const QC_TAY_NHAN = '✎ Nhập tay quy cách…';
/** v1.29: hộp nhập chữ tự do (quy cách, kíp sản xuất…). Trả về chữ đã nhập hoặc null khi hủy */
export function hoiChu({ title, label, msg = '', cur = '', ok: nutOk = 'Dùng giá trị này' }) {
  return new Promise((res) => {
    let xong = false, v = String(cur || '');
    const f = inputField({ label, value: v, msg, onInput: (x) => { v = x.trim(); } });
    const ok = el(`<button class="nn-btn nn-btn-primary nn-btn-lg">${nutOk}</button>`);
    const no = el('<button class="nn-btn nn-btn-secondary nn-btn-lg">Hủy</button>');
    const s = openSheet({ title, body: f, foot: [no, ok], onClose: () => { if (!xong) res(null); } });
    const dong = (kq) => { xong = true; s.close(); res(kq); };
    ok.onclick = () => dong(v || null); no.onclick = () => dong(null);
    f.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); dong(v || null); } });
    setTimeout(() => f.input.focus(), 60);
  });
}
export const hoiQuyCach = (cur = '') => hoiChu({ title: 'Nhập quy cách đóng gói', label: 'Quy cách đóng gói (gõ tự do)', msg: 'VD: 1 Gói / 1 Ly — 16 Ly / 1 thùng. Gõ tự do thì Tổng SKU và Tổng số lượng bạn tự nhập.', cur: cur && !tpOf(cur) ? cur : '', ok: 'Dùng quy cách này' });
export const hoiKipSX = (cur = '') => hoiChu({ title: 'Nhập kíp sản xuất', label: 'Kíp SX (gõ tự do)', msg: 'VD: Kíp A. Dùng khi kíp không có trong danh sách', cur, ok: 'Dùng kíp này' });

/**
 * v1.24: thành phẩm NHIỀU BTP (Ly cháo, Hộp quà, KimKang…) = nhiều dòng quy_cach_tp cùng mã TP, mỗi BTP 1 dòng.
 * Phiếu / giao ca chọn thành phẩm theo BTP CHÍNH (dòng btp_chinh; chưa đánh dấu thì dòng đầu); Tổng số lượng = số thành phẩm;
 * số BTP tiêu hao của từng BTP = số thành phẩm × số BTP / 1 thành phẩm (tự tính, xem ở chân bảng).
 */
let qcCache = { src: null, byTp: new Map(), main: new Map() };
function qcIndex() {
  const ds = S.cat.quy_cach_tp || [];
  if (qcCache.src !== ds) {
    const byTp = new Map(), main = new Map();
    for (const q of ds) { const a = byTp.get(q.ma_tp); if (a) a.push(q); else byTp.set(q.ma_tp, [q]); }
    for (const [ma, rows] of byTp) main.set(ma, rows.find((q) => q.btp_chinh) || rows[0]);
    qcCache = { src: ds, byTp, main };
  }
  return qcCache;
}
/** dòng BTP chính của thành phẩm (mã TP, tên TP, số TP / thùng… đều lấy ở đây) */
export const tpOf = (ma) => qcIndex().main.get(ma);
/** các dòng BTP đang dùng của 1 thành phẩm */
export const tpBtps = (ma) => (qcIndex().byTp.get(ma) || []).filter((q) => q.hoat_dong !== false);
export const tpNhieuBtp = (ma) => tpBtps(ma).length > 1;
/** mỗi thành phẩm 1 dòng (BTP chính) */
export const tpChinhDs = () => [...qcIndex().main.values()];
/** Số BTP / 1 TP dùng để tính Tổng số lượng: thành phẩm nhiều BTP tính theo SỐ THÀNH PHẨM (hệ số 1), còn lại như cũ */
export const heSoTong = (ma) => (tpNhieuBtp(ma) ? 1 : (+tpOf(ma)?.sl_btp_tp || 1));
const tenBtp = (q) => String(q.ten_btp || q.ma_btp || '').replace(/^BTP\s+/i, '');
/**
 * v1.21: tên thành phẩm hiển thị gọn: bỏ tiền tố trước dấu " - " ĐẦU TIÊN ("NutriNest 42g - Hũ đơn" → "Hũ đơn",
 * "Green Bird … 185ml - Lốc 6 - USA" → "Lốc 6 - USA"); tên không có " - " giữ nguyên. Dữ liệu trong Danh mục / Excel không đổi.
 * Hai thành phẩm CÙNG sản phẩm (BTP) mà sau khi bỏ tiền tố trùng chữ thì giữ tên đầy đủ để phân biệt.
 */
let tenTPCache = { src: null, map: new Map() };
export function tenTP(x) {
  const ds = tpChinhDs();
  const q = typeof x === 'string' ? tpOf(x) : x;
  if (!q) return typeof x === 'string' ? x : '';
  if (tenTPCache.src !== S.cat.quy_cach_tp) {
    const gon = (t) => { t = String(t || ''); const i = t.indexOf(' - '); return i > 0 && t.slice(i + 3).trim() ? t.slice(i + 3).trim() : t; };
    const dem = new Map();
    for (const y of ds) { const k = `${y.ma_btp || ''}|${gon(y.ten_tp).toLowerCase()}`; dem.set(k, (dem.get(k) || 0) + 1); }
    const map = new Map();
    for (const y of ds) map.set(y.ma_tp, dem.get(`${y.ma_btp || ''}|${gon(y.ten_tp).toLowerCase()}`) > 1 ? y.ten_tp : gon(y.ten_tp));
    tenTPCache = { src: S.cat.quy_cach_tp, map };
  }
  return tenTPCache.map.get(q.ma_tp) ?? q.ten_tp;
}
/** thành phẩm chọn được khi sản phẩm (BTP) này là BTP chính của thành phẩm */
export const tpCuaSp = (maSp) => tpChinhDs().filter((q) => q.hoat_dong && q.ma_btp === maSp);
// v1.14: Tổng SKU / Tổng số lượng tự tính theo công thức nhưng sửa tay được (sku_tay / sl_tay; để trống = theo công thức)
export const TAY = { tong_sku: 'sku_tay', tong_chai: 'sl_tay' };
/** Giá trị theo công thức (Tổng số lượng tính từ Tổng SKU đang dùng — kể cả SKU sửa tay) */
export function congThuc(r) {
  const q = tpOf(r.ma_tp);
  const sku = q && (r.thung != null || r.le != null) ? (+r.thung || 0) * (+q.sl_tp_thung || 0) + (+r.le || 0) : null;
  const skuDung = r.sku_tay ?? sku;
  return { tong_sku: sku, tong_chai: skuDung != null ? skuDung * heSoTong(r.ma_tp) : null };
}
/**
 * v1.24: tiêu hao BTP của các dòng thuộc thành phẩm NHIỀU BTP: [{ ma, ten, sl, tp: [tên TP] }] (mỗi BTP 1 dòng, cộng mọi dòng).
 * sl = Tổng SKU (số thành phẩm, kể cả sửa tay) × số BTP / 1 TP của BTP đó.
 */
export function tieuHao(rows) {
  const m = new Map();
  for (const r of rows || []) {
    if (!r.ma_tp || !tpNhieuBtp(r.ma_tp)) continue;
    const sku = tinhDong(r).tong_sku || 0; if (!sku) continue;
    for (const q of tpBtps(r.ma_tp)) {
      const x = m.get(q.ma_btp) || { ma: q.ma_btp, ten: tenBtp(q), sl: 0, tp: [] };
      x.sl += sku * (+q.sl_btp_tp || 1); const t = tenTP(r.ma_tp); if (!x.tp.includes(t)) x.tp.push(t); m.set(q.ma_btp, x);
    }
  }
  return [...m.values()];
}
export function tinhDong(r) {
  const ct = congThuc(r);
  return { tong_sku: r.sku_tay ?? ct.tong_sku, tong_chai: r.sl_tay ?? ct.tong_chai };
}
export const tenSp = (ma) => (S.cat.san_pham.find((p) => p.ma === ma && p.nha_may_id === S.nm) || S.cat.san_pham.find((p) => p.ma === ma))?.ten || ma;
/** v1.14: tổng theo từng sản phẩm: [{ ma, ten, sku, chai }] */
export function tongTheoSp(rows) {
  const m = new Map();
  for (const r of rows || []) {
    if (!r.ma_sp) continue;
    const t = tinhDong(r); const x = m.get(r.ma_sp) || { ma: r.ma_sp, ten: tenSp(r.ma_sp), sku: 0, chai: 0 };
    x.sku += t.tong_sku || 0; x.chai += t.tong_chai || 0; m.set(r.ma_sp, x);
  }
  return [...m.values()];
}
export const tongChai = (rows) => (rows || []).reduce((a, r) => a + (tinhDong(r).tong_chai || 0), 0);

/**
 * Tốc độ hiệu dụng của 1 dây chuyền / máy chạy nhiều sản phẩm = Tổng SL / Σ(SL sản phẩm / tốc độ sản phẩm).
 * speed(spId) -> tốc độ (sp/phút) hoặc null. Trả về { v, thieu: [spId thiếu tốc độ] }.
 */
export function tocDoHieuDung(rows, speed) {
  const theoSp = new Map();
  for (const r of rows || []) { const sp = spIdOf(r.ma_sp); const c = tinhDong(r).tong_chai || 0; if (sp && c) theoSp.set(sp, (theoSp.get(sp) || 0) + c); }
  let tong = 0, lyTuong = 0; const thieu = [];
  for (const [sp, c] of theoSp) { const v = speed(sp); tong += c; if (v > 0) lyTuong += c / v; else thieu.push(sp); }
  return { v: !thieu.length && lyTuong > 0 ? tong / lyTuong : null, thieu };
}
export const spIdOf = (ma) => S.cat.san_pham.find((p) => p.ma === ma && p.nha_may_id === S.nm)?.id || S.cat.san_pham.find((p) => p.ma === ma)?.id || '';

/** Dòng có số liệu thật (dòng tự thêm sẵn cho sản phẩm mà chưa nhập gì thì không lưu) */
export const coSoLieu = (r) => r.thung != null || r.le != null || r.sku_tay != null || r.sl_tay != null;
/** Dòng lưu lên máy chủ: kèm giá trị tự tính + tốc độ của sản phẩm (chụp lại lúc ghi) */
// v1.29: da = 1 -> dòng ghi theo cách mới (số ĐẠT, không gồm hàng lỗi); dòng cũ không có dấu này (gồm cả hàng lỗi)
export const dongLuu = (rows, speed, da = false) => (rows || []).filter(coSoLieu)
  .map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith('_'))))
  .map((r) => ({ ...r, san_pham_id: spIdOf(r.ma_sp) || null, ...tinhDong(r), toc_do: speed(spIdOf(r.ma_sp)) ?? null, ...(da ? { da: 1 } : {}) }));

/** v1.18: STT xe SX ghi nhiều xe trong 1 ô ("1, 2, 3") -> mảng số xe (chuỗi), bỏ trùng, xếp tăng dần */
/** v1.21: STT xe SX: số (1–100) hoặc mã dạng 4A1…4K10 của yến lon; tách theo dấu phẩy / khoảng trắng, bỏ trùng, sắp theo thứ tự tự nhiên */
export const xeCmp = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
const xeKey = (x) => (/^\d+$/.test(x) ? String(+x) : x.toUpperCase());
export const xeDs = (v) => [...new Set(String(v ?? '').split(/[,;\s]+/).map((x) => x.trim()).filter((x) => /^[0-9A-Za-z]+$/.test(x)).map(xeKey))].sort(xeCmp);
export const xeChu = (ds) => ds.join(', ');
export const XE_OPTS = Array.from({ length: 100 }, (_, k) => ({ value: String(k + 1), label: String(k + 1) }));
/** Yến lon: 4A1…4A10, 4B1…4B10 … 4K10 (11 chữ cái × 10 = 110 xe) */
export const XE_LON = Array.from({ length: 110 }, (_, k) => `4${String.fromCharCode(65 + Math.floor(k / 10))}${(k % 10) + 1}`);
/** Loại bao bì của sản phẩm (mã): Danh mục → Bán thành phẩm; chưa khai thì đoán theo ĐVT / tên có chữ "lon" */
export function loaiBB(ma) {
  if (!ma) return '';
  const sp = S.cat.san_pham.find((x) => x.ma === ma && x.nha_may_id === S.nm) || S.cat.san_pham.find((x) => x.ma === ma);
  if (sp?.loai_bao_bi) return sp.loai_bao_bi;
  const q = (S.cat.quy_cach_tp || []).find((x) => x.ma_btp === ma);
  return /^lon$/i.test(String(q?.dvt_btp || sp?.dvt || '').trim()) || /(^|\s)lon(\s|$)/i.test(tenSp(ma)) ? 'lon' : 'chai';
}
/** Danh sách xe chọn được theo sản phẩm: lon = 4A1…4K10, còn lại 1–100 */
/** v1.33: dòng sản phẩm cháo (nhận theo chữ "cháo" trong tên) — có bộ lỗi QC và tờ kiểm soát lỗi riêng */
export function laChao(ma) {
  if (!ma) return false;
  const sp = S.cat.san_pham.find((x) => x.ma === ma && x.nha_may_id === S.nm) || S.cat.san_pham.find((x) => x.ma === ma);
  return /(^|[^a-z])chao([^a-z]|$)/i.test(noAccent(`${sp?.ten || ''} ${tenSp(ma)}`));
}
export const xeOpts = (ma) => (loaiBB(ma) === 'lon' ? XE_LON : XE_OPTS.map((o) => o.value)).map((v) => ({ value: v, label: v }));
/** Xe kế tiếp trong danh sách của sản phẩm (hết danh sách thì giữ nguyên) */
export const xeKe = (ma, last) => { const ds = xeOpts(ma).map((o) => o.value), i = ds.indexOf(String(last)); return i >= 0 && i < ds.length - 1 ? ds[i + 1] : last; };
/** Ô chọn hiện chữ tự xuống dòng (select trong suốt phủ lên trên — bấm vào vẫn mở danh sách như bình thường) */
export function selWrap(attrs, opts, cur, curLabel, dis) {
  const nhan = cur ? (opts.find(([v]) => v === cur)?.[1] ?? curLabel ?? cur) : '—';
  return `<span class="dg-sel${dis ? ' dis' : ''}"><span class="dg-sel-t">${esc(nhan)}</span><select ${attrs} ${dis} aria-label="Chọn"><option value="">—</option>
    ${cur && !opts.some(([v]) => v === cur) ? `<option value="${esc(cur)}" selected>${esc(curLabel ?? cur)}</option>` : ''}
    ${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></span>`;
}
/**
 * v1.39: hộp chọn NHIỀU xe cho 1 dòng (lưới ô bấm + nhập thêm xe ngoài danh sách).
 * khoa = Map(xe -> chỗ đã ghi): mờ, không tích được. Trả về chuỗi "1, 2, 3" hoặc null khi hủy.
 */
export async function chonXe(ma, cur, khoa = new Map()) {
  const dang = xeDs(cur), ds = xeOpts(ma).map((o) => o.value);
  const options = [...ds, ...dang.filter((x) => !ds.includes(x))].map((v) => ({ value: v, label: v, off: khoa.has(v) && !dang.includes(v), sub: khoa.has(v) ? `Đã ghi ở ${khoa.get(v)}` : '' }));
  const v = await chonNhieu({ title: 'STT xe SX — chọn một hoặc nhiều xe', options, value: dang, grid: true, search: true,
    free: (raw) => { if (!/^[0-9A-Za-z]+$/.test(raw)) return null; const x = xeKey(raw); return khoa.has(x) ? null : x; } });
  return v == null ? null : xeChu(xeDs(v.join(',')));
}
/** Ô STT xe trong bảng: bấm để mở hộp chọn */
export function nutXe(attrs, v, dis) {
  const ds = xeDs(v);
  return `<button type="button" class="nn-input dg-xe" ${attrs} title="Bấm để chọn một hoặc nhiều xe" ${dis}>${ds.length ? esc(xeChu(ds)) : '<span class="muted">Chọn xe…</span>'}</button>`;
}
/** Thẻ colgroup theo độ rộng tương đối (bảng table-layout: fixed vừa khung) */
export const colgroup = (ws) => { const tw = ws.reduce((a, x) => a + x, 0); return `<colgroup>${ws.map((w) => `<col style="width:${((w / tw) * 100).toFixed(2)}%">`).join('')}</colgroup>`; };

// [cột, tiêu đề, độ rộng tương đối, kiểu]
// v1.44: 1 hàng = 1 sản phẩm / ngày SX / lô / kíp; bên trong hàng nhiều dòng quy cách đóng gói. Các cột CHUNG ghi 1 lần cho cả hàng.
const COLS_CHUNG = [['ma_sp', 'Tên sản phẩm', 150, 'sp'], ['ma_sp_hien', 'Mã SP', 68, 'auto'], ['ngay_sx', 'Ngày SX', 104, 'date'], ['ma_lo', 'Mã lô', 70, 'text'],
  ['stt_xe', 'STT xe SX', 96, 'stt'], ['kip_sx', 'Kíp SX', 60, 'kip']];
const COLS_QC = [['ma_tp', 'Quy cách đóng gói', 140, 'tp'], ['thung', 'Thùng', 56, 'num'], ['le', 'Lẻ', 50, 'num'],
  ['tong_sku', 'Tổng SKU', 66, 'tay'], ['tong_chai', 'SL đạt (chai / hũ)', 78, 'tay']];   // v1.29: số đạt, không gồm hàng lỗi
const CHUNG = ['_ms', '_m', 'ma_sp', 'ngay_sx', 'ma_lo', 'stt_xe', 'kip_sx'];
let hangSeq = 0;
const hangId = () => `h${Date.now().toString(36)}${++hangSeq}`;
/** dòng chưa thuộc hàng nào: gom theo sản phẩm + ngày SX + mã lô + xe + kíp + chuyền */
function ganHang(rows) {
  const theo = new Map();
  for (const r of rows) {
    r._ms ||= r._m ? [r._m] : [];
    if (r._h) continue;
    const k = [r._ms.join(','), r.ma_sp || '', r.ngay_sx || '', String(r.ma_lo ?? '').trim().toLowerCase(), r.stt_xe || '', r.kip_sx || ''].join('|');
    if (!theo.has(k)) theo.set(k, hangId());
    r._h = theo.get(k);
  }
}
/** xếp các dòng cùng hàng nằm liền nhau (giữ thứ tự xuất hiện của hàng) */
function xepHang(rows) {
  const m = new Map();
  for (const r of rows) (m.get(r._h) || m.set(r._h, []).get(r._h)).push(r);
  rows.splice(0, rows.length, ...[...m.values()].flat());
  return [...m.keys()].map((h) => ({ h, idx: rows.map((r, i) => (r._h === h ? i : -1)).filter((i) => i >= 0) }));
}

/**
 * Vẽ bảng sản lượng vào box. o = { rows, spIds (sản phẩm chọn ở thông tin chung), ngay, onChange(), canEdit,
 *   cotMuc() -> [[khóa, tên]] (dây chuyền / máy), mucCuaSp(maSp) -> [khóa] chuyền / máy chạy sản phẩm đó }
 */
export function slTable(box, o) {
  const { rows } = o;
  const edit = o.canEdit !== false, dis = edit ? '' : 'disabled';
  const sps = () => o.spIds().map((id) => S.cat.byId.san_pham[id]).filter(Boolean);
  const COLS = [...(o.cotMuc ? [['_ms', 'Dây chuyền / Máy', 125, 'muc']] : []), ...COLS_CHUNG, ...COLS_QC];
  const nChung = COLS.length - COLS_QC.length;
  const tenMuc = (k) => o.cotMuc?.().find(([v]) => v === k)?.[1] || '';
  const kips = () => cat.kipSX().map((k) => k.ten);   // v1.19: chỉ kíp sản xuất
  const auto = (r, c) => (c === 'ma_sp_hien' ? r.ma_sp || '' : tinhDong(r)[c]);
  const tayTitle = (man) => (man ? 'Đã sửa tay — xóa trống ô để tính lại theo công thức' : 'Tự tính theo công thức — gõ số để sửa tay');
  const chuyen = (ma, cu = []) => { const duoc = o.mucCuaSp ? o.mucCuaSp(ma) : []; const giu = cu.filter((k) => duoc.includes(k)); return giu.length ? giu : duoc; };
  const hangMoi = (ma, ms, them = {}) => { const r = { ngay_sx: o.ngay(), ma_sp: ma, kip_sx: '', ...them, _ms: ms, _m: ms[0] || '', _h: hangId() }; const ds = tpCuaSp(ma); if (ds.length === 1) r.ma_tp = ds[0].ma_tp; return r; };
  /** Sản phẩm chọn ở bảng dây chuyền mà chưa có hàng nào -> tự thêm 1 hàng, tích sẵn mọi chuyền / máy chạy sản phẩm đó */
  const themDongSp = () => { let n = 0;
    for (const p of sps()) if (!rows.some((r) => r.ma_sp === p.ma)) { const ms = chuyen(p.ma); if (o.cotMuc && !ms.length) continue; rows.push(hangMoi(p.ma, ms)); n++; }
    return n; };
  /** v1.31: xe đã ghi ở HÀNG khác của bảng này (cùng sản phẩm + ngày SX + mã lô) */
  const xeDung = (h) => { const r = rows.find((x) => x._h === h), lo = String(r.ma_lo ?? '').trim().toLowerCase(), out = new Set();
    for (const y of rows) if (y._h !== h && y.ma_sp === r.ma_sp && (y.ngay_sx || '') === (r.ngay_sx || '') && String(y.ma_lo ?? '').trim().toLowerCase() === lo) xeDs(y.stt_xe).forEach((x) => out.add(x));
    return out; };
  const cell = (r, i, [c, , , t]) => {
    const at = `data-r="${i}" data-c="${c}"`;
    if (t === 'tay') {
      const v = tinhDong(r)[c], man = r[TAY[c]] != null;
      return `<input class="nn-input num${man ? ' sl-tay' : ''}" ${at} data-t="tay" inputmode="numeric" value="${v == null ? '' : esc(fmtNum(v))}" title="${tayTitle(man)}" ${dis}>`;
    }
    if (t === 'auto') { const v = auto(r, c); return `<span class="dg-auto" data-a="${i}:${c}">${v == null || v === '' ? '—' : typeof v === 'number' ? fmtNum(v) : esc(v)}</span>`; }
    if (t === 'num') return `<input class="nn-input num" ${at} data-t="num" inputmode="numeric" value="${esc(r[c] != null ? fmtNum(r[c]) : '')}" ${dis}>`;
    if (t === 'date') return `<input class="nn-input" type="date" ${at} value="${esc(r[c] || '')}" title="${esc(r[c] ? fmtDate(r[c]) : '')}" ${dis}>`;
    if (t === 'text') return `<input class="nn-input" ${at} value="${esc(r[c] || '')}" ${dis}>`;
    if (t === 'stt') return nutXe(`data-xe="${r._h}"`, r[c], dis);   // v1.39: 1 hàng chọn được nhiều xe
    if (t === 'muc') return `<button type="button" class="nn-input dg-xe" data-muc="${r._h}" title="Bấm để tích một hoặc nhiều dây chuyền / máy" ${dis}>${r._ms.length ? r._ms.map((k) => `<span class="dg-cd">${esc(tenMuc(k))}</span>`).join('') : '<span class="muted">Chọn…</span>'}</button>`;
    const daDung = new Set(rows.filter((x) => x !== r && x._h === r._h).map((x) => x.ma_tp));
    const opts = t === 'sp' ? sps().map((p) => [p.ma, p.ten]) : t === 'kip' ? [...kips().map((k) => [k, k]), [QC_TAY, '✎ Nhập tay…']] : [...tpCuaSp(r.ma_sp).filter((q) => !daDung.has(q.ma_tp)).map((q) => [q.ma_tp, tenTP(q)]), [QC_TAY, QC_TAY_NHAN]];
    const cur = r[c] ?? '';
    return selWrap(at, opts, cur, t === 'tp' ? (tpOf(cur) ? tenTP(tpOf(cur)) : cur) : t === 'sp' ? tenSp(cur) : cur, dis);
  };
  const tongHang = (h) => rows.filter((r) => r._h === h).reduce((a, r) => a + (tinhDong(r).tong_chai || 0), 0);
  /** v1.14: dòng tổng của từng sản phẩm + tổng tất cả sản phẩm (cột Tổng SKU, Tổng số lượng) */
  function foot() {
    const ds = tongTheoSp(rows), n = COLS.length - 2, tail = edit ? '<td class="dg-trong"></td>' : '';
    const b = (v, on) => (on ? `<b>${v}</b>` : v);
    const dong = (l, sku, chai, on) => `<tr><td colspan="${n}" class="dg-rong" style="text-align:right">${b(esc(l), on)}</td><td class="num" data-l="Tổng SKU">${b(fmtNum(sku), on)}</td><td class="num" data-l="Tổng số lượng">${b(fmtNum(chai), on)}</td>${tail}</tr>`;
    const tong = (k) => ds.reduce((a, x) => a + x[k], 0);
    const th = tieuHao(rows).map((x) => `<tr><td colspan="${n}" class="dg-rong" style="text-align:right;color:#5B6470">Tiêu hao BTP — ${esc(x.ten)} <span class="t-cap">(${esc(x.tp.join(', '))})</span></td><td class="num" data-l="Tổng SKU"></td><td class="num" data-l="Tổng số lượng" style="color:#5B6470">${fmtNum(x.sl)}</td>${tail}</tr>`).join('');
    return `${ds.length > 1 ? ds.map((x) => dong(`Tổng ${x.ten}`, x.sku, x.chai)).join('') : ''}${dong(ds.length === 1 ? `Tổng sản lượng — ${ds[0].ten}` : 'Tổng sản lượng tất cả sản phẩm', tong('sku'), tong('chai'), true)}${th}`;
  }
  const hangHtml = ({ h, idx }) => {
    const span = idx.length + (edit ? 1 : 0), rong = (t) => (t === 'sp' || t === 'tp' || t === 'muc' ? ' class="dg-rong"' : '');
    const dong = idx.map((i, k) => `<tr${k < idx.length - 1 || edit ? ' class="dg-lien"' : ''}>${k === 0 ? COLS.slice(0, nChung).map((col) => `<td rowspan="${span}" data-l="${esc(col[1])}"${rong(col[3])}>${cell(rows[i], i, col)}</td>`).join('') : ''}
      ${COLS_QC.map((col) => `<td data-l="${esc(col[1])}"${rong(col[3])}>${cell(rows[i], i, col)}</td>`).join('')}${edit ? `<td class="dg-act">
        ${k === 0 ? `<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-dup="${h}" title="Chép cả hàng (sang xe kế tiếp)">${icon('copy', 14)}</button>` : ''}
        <button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-rm="${i}" aria-label="Xóa dòng quy cách">${icon('x', 14)}</button></td>` : ''}</tr>`).join('');
    const them = edit ? `<tr class="dg-them"><td colspan="3" class="dg-rong"><button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-qc="${h}">${icon('plus', 14)}Thêm quy cách đóng gói</button></td>
      <td colspan="2" class="num" data-th="${h}">${idx.length > 1 ? `Cộng <b>${fmtNum(tongHang(h))}</b>` : ''}</td><td class="dg-trong"></td></tr>` : '';
    return dong + them;
  };
  const draw = () => {
    ganHang(rows);
    const hang = xepHang(rows);
    box.innerHTML = `<div class="dg-wrap"><table class="dg-fit">${colgroup([...COLS.map((x) => x[2]), ...(edit ? [62] : [])])}
      <thead><tr>${COLS.map(([, l]) => `<th>${esc(l)}</th>`).join('')}${edit ? '<th></th>' : ''}</tr></thead><tbody>
      ${hang.map(hangHtml).join('') || `<tr><td colspan="${COLS.length + 1}" class="muted dg-rong">${sps().length ? 'Chưa có hàng — bấm Thêm sản phẩm / lô' : 'Chọn sản phẩm cho dây chuyền / máy ở bảng phía trên trước'}</td></tr>`}</tbody>
      <tfoot data-foot>${foot()}</tfoot></table></div>
      ${edit ? `<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-add style="margin-top:6px">${icon('plus', 16)}Thêm sản phẩm / lô</button>` : ''}`;
    $$('[data-t="num"], [data-t="tay"]', box).forEach((x) => bindNum(x, 'int'));
  };
  const paint = (i) => {
    const a = box.querySelector(`[data-a="${i}:ma_sp_hien"]`); if (a) a.textContent = rows[i].ma_sp || '—';
    for (const c of Object.keys(TAY)) {
      const x = box.querySelector(`[data-r="${i}"][data-c="${c}"]`); if (!x) continue;
      const man = rows[i][TAY[c]] != null; x.classList.toggle('sl-tay', man); x.title = tayTitle(man);
      if (document.activeElement !== x) { const v = tinhDong(rows[i])[c]; x.value = v == null ? '' : fmtNum(v); }
    }
    const t = box.querySelector(`[data-th="${rows[i]._h}"]`);
    if (t && rows.filter((r) => r._h === rows[i]._h).length > 1) t.innerHTML = `Cộng <b>${fmtNum(tongHang(rows[i]._h))}</b>`;
    const f = box.querySelector('[data-foot]'); if (f) f.innerHTML = foot();
  };
  /** ô chung của hàng: ghi cho mọi dòng quy cách trong hàng */
  const datChung = (h, v) => { for (const r of rows) if (r._h === h) Object.assign(r, v, v._ms ? { _ms: [...v._ms] } : {}); };
  const upd = (x, change) => {
    const i = +x.dataset.r, c = x.dataset.c, r = rows[i];
    if (x.dataset.t === 'tay') {   // sửa tay: để trống hoặc trùng công thức -> bỏ sửa tay
      const n = toInt(x.value), k = TAY[c];
      r[k] = null; r[k] = n == null || n === congThuc(r)[c] ? null : n;
      if (change) { const v = tinhDong(r)[c]; x.value = v == null ? '' : fmtNum(v); }
      paint(i); o.onChange(); return;
    }
    if (change && (c === 'ma_tp' || c === 'kip_sx') && x.value === QC_TAY) {   // v1.28 / v1.29: gõ tự do quy cách, kíp SX
      (c === 'ma_tp' ? hoiQuyCach(r.ma_tp) : hoiKipSX(r.kip_sx)).then((t) => { if (t != null) { if (c === 'kip_sx') datChung(r._h, { kip_sx: t }); else r[c] = t; o.onChange(); } draw(); });
      return;
    }
    const v = x.dataset.t === 'num' ? toInt(x.value) : x.value;
    if (CHUNG.includes(c)) datChung(r._h, { [c]: v }); else r[c] = v;
    if (change && x.tagName === 'SELECT') { const t = x.closest('.dg-sel')?.querySelector('.dg-sel-t'); if (t) t.textContent = x.selectedOptions[0]?.textContent || '—'; }
    if (change && (c === 'ma_sp' || c === 'ngay_sx' || c === 'ma_lo' || c === 'kip_sx')) {
      if (c === 'ma_sp') {
        const trong = rows.filter((y) => y._h === r._h), ms = chuyen(r.ma_sp, r._ms), ds = tpCuaSp(r.ma_sp);
        datChung(r._h, { _ms: ms, _m: ms[0] || '' });
        for (const y of trong) { if (y.ma_tp && tpOf(y.ma_tp) && tpOf(y.ma_tp).ma_btp !== y.ma_sp) y.ma_tp = '';   /* quy cách gõ tự do (không có trong danh mục) thì giữ nguyên */ if (!y.ma_tp && ds.length === 1) y.ma_tp = ds[0].ma_tp; }
      }
      if (c !== 'ma_lo' && !r.ma_lo) { const tr = rows.slice(0, i).reverse().find((y) => y._h !== r._h && y.ma_sp === r.ma_sp && y.ngay_sx === r.ngay_sx && y.ma_lo); if (tr) datChung(r._h, { ma_lo: tr.ma_lo }); }
      draw(); o.onChange(); return;
    }
    if (change && c === 'ma_tp') { draw(); o.onChange(); return; }   // quy cách đã chọn thì dòng khác trong hàng không chọn lại
    paint(i); o.onChange();
  };
  box.oninput = (e) => { const x = e.target.closest('[data-r]'); if (x && x.tagName === 'INPUT' && x.type !== 'date') upd(x, false); };
  box.onchange = (e) => { const x = e.target.closest('[data-r]'); if (x) upd(x, true); };
  const sauHang = (h) => rows.reduce((a, r, i) => (r._h === h ? i : a), -1) + 1;
  box.onclick = async (e) => {
    if (e.target.closest('[data-add]')) {
      const truoc = rows.at(-1), ds = sps();
      const ma = truoc && ds.some((p) => p.ma === truoc.ma_sp) ? truoc.ma_sp : ds.length === 1 ? ds[0].ma : '';
      const ms = ma ? chuyen(ma, truoc?._ms) : [];
      if (o.cotMuc && !o.cotMuc().length) return toast('Thêm dây chuyền / máy trước', 'warning');
      rows.push(hangMoi(ma, ms, { ngay_sx: truoc?.ngay_sx || o.ngay(), kip_sx: truoc?.kip_sx || '' })); draw(); o.onChange(); return; }
    const mb = e.target.closest('[data-muc]');
    if (mb) {
      const h = mb.dataset.muc, r = rows.find((x) => x._h === h);
      const duoc = r.ma_sp && o.mucCuaSp ? o.mucCuaSp(r.ma_sp) : o.cotMuc().map(([k]) => k);
      const v = await chonNhieu({ title: 'Sản phẩm này đóng gói ở dây chuyền / máy nào', options: o.cotMuc().filter(([k]) => duoc.includes(k)).map(([k, t]) => ({ value: k, label: t })), value: r._ms });
      if (v == null) return;
      if (!v.length) return toast('Phải chọn ít nhất 1 dây chuyền / máy', 'warning');
      datChung(h, { _ms: v, _m: v[0] }); draw(); o.onChange(); return;
    }
    const qc = e.target.closest('[data-qc]');
    if (qc) {
      const h = qc.dataset.qc, trong = rows.filter((x) => x._h === h), r = trong[0];
      const con = tpCuaSp(r.ma_sp).filter((q) => !trong.some((x) => x.ma_tp === q.ma_tp));
      rows.splice(sauHang(h), 0, { ...Object.fromEntries(CHUNG.map((c) => [c, c === '_ms' ? [...r._ms] : r[c]])), _h: h, ma_tp: con.length === 1 ? con[0].ma_tp : '' });
      draw(); o.onChange(); return;
    }
    const xb = e.target.closest('[data-xe]');
    if (xb) {   // xe đã ghi ở hàng khác thì mờ, không chọn lại được
      const h = xb.dataset.xe, r = rows.find((x) => x._h === h);
      const v = await chonXe(r.ma_sp, r.stt_xe, new Map([...xeDung(h)].map((x) => [x, 'hàng khác'])));
      if (v != null) { datChung(h, { stt_xe: v }); draw(); o.onChange(); }
      return;
    }
    const d = e.target.closest('[data-dup]');
    if (d) {
      const h = d.dataset.dup, trong = rows.filter((x) => x._h === h), r = trong[0], dung = xeDung(h), moi = hangId(); let sau = '';
      const nhieu = xeDs(r.stt_xe).length > 1;   // hàng nhiều xe: chép thông tin, để trống xe và số lượng
      if (!nhieu && xeDs(r.stt_xe).length) { sau = xeKe(r.ma_sp, xeDs(r.stt_xe).at(-1)); for (let k = 0; k < 120 && sau && (dung.has(sau) || sau === xeDs(r.stt_xe).at(-1)); k++) { const n = xeKe(r.ma_sp, sau); if (n === sau) { sau = ''; break; } sau = n; } }
      rows.splice(sauHang(h), 0, ...trong.map((x) => ({ ...x, _ms: [...x._ms], _h: moi, stt_xe: sau, ...(nhieu ? { thung: null, le: null, sku_tay: null, sl_tay: null } : {}) })));
      draw(); o.onChange(); return; }
    const rm = e.target.closest('[data-rm]');
    if (rm) { rows.splice(+rm.dataset.rm, 1); draw(); o.onChange(); }
  };
  ganHang(rows);
  const them = edit ? themDongSp() : 0;
  draw();
  if (them) o.onChange();
  return { draw };
}
