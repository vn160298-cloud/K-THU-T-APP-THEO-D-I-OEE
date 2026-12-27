// v1.22 — XUẤT DỮ LIỆU ra Excel. Hai tab:
//  1) Dữ liệu ghi nhận: các bảng theo dõi 31–56 (cùng tên, cùng cột như schema "theo_doi" trên Supabase — file 08), lọc rồi tick bảng cần xuất.
//  2) Danh mục (Admin): tick từng sheet danh mục, lọc nhà máy / chỉ dòng đang dùng, xuất theo định dạng nhập lại được.
// Dữ liệu ghi nhận lấy từ phiếu (loadCalc) + báo cáo giao ca (bảng giao_ca); mỗi bảng 1 sheet, mỗi dòng dữ liệu = 1 dòng Excel.
import { S, sb, cat, can, errText } from '../api.js';
import { loadCalc } from '../data.js';
import { esc, icon, today, addDays, fmtDate, fmtDateTime, fmtNum, hm, xlsxSheet, NHOM_TT } from '../lib.js';
import { $, rangeField, selectField, comboField, segmented, toast } from '../ui.js';
import { tinhDong } from './sl_dg.js';
import { gopPhan } from './chia_dg.js';
import { exportCatalog, CATALOG_SHEETS } from './catalog_xlsx.js';

const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1000) / 10);
const nmName = (id) => S.cat.byId.nha_may?.[id]?.ten || '';
/** Ngày (iso 'YYYY-MM-DD' hoặc 'DD/MM/YYYY') -> số ngày của Excel */
const serial = (v) => {
  let s = String(v || '').trim(), m;
  if ((m = s.match(/^(\d{4})-(\d\d)-(\d\d)/))) s = `${m[1]}-${m[2]}-${m[3]}`;
  else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) s = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  else return null;
  const [y, mo, d] = s.split('-').map(Number);
  return (Date.UTC(y, mo - 1, d) - Date.UTC(1899, 11, 30)) / 864e5;
};
const so = (v) => { if (v == null || v === '') return null; return typeof v === 'number' ? v : /^-?\d+(\.\d+)?$/.test(String(v).trim()) ? +String(v).trim() : null; };
const DATE_HEAD = new Set(['Ngày', 'Ngày đóng gói', 'Ngày SX', 'Ngày nhập NL', 'Ngày SX của NL']);
const spByMa = (nm, ma) => (ma ? S.cat.san_pham.find((p) => p.ma === ma && p.nha_may_id === nm) || null : null);
const tenSpMa = (nm, ma) => spByMa(nm, ma)?.ten || '';
const loaiBp = (bpId) => (cat.laDongGoi(bpId) ? 'dg' : cat.laKyThuat(bpId) ? 'kt' : 'sx');
const GC_TT = { nhap: 'Nháp', da_gui: 'Đã gửi', da_nhan: 'Đã nhận' };
const GC_TT_PHIEU = { nhap: 'nhap', da_gui: 'da_gui', da_nhan: 'da_xac_nhan' };
const ttPhieu = (t) => (t === 'da_xac_nhan' ? 'Đã xác nhận' : 'Chờ xác nhận');
const VANG = { ca_ngay: 'Nghỉ cả ngày', nua_buoi: 'Nghỉ nửa buổi', gio: 'Xin nghỉ theo giờ' };
const tenNs = (x) => (S.cat.byId.nhan_su?.[x] ? cat.person(x) : x || '');
const gioDen = (t) => { const s = String(t || '').replace('–', '-').split('-'); return [s[0]?.trim() || null, s[1]?.trim() || null]; };

/** Sheet Excel: ngày thành ngày thật (lọc / pivot được), tự co cột, có bộ lọc ở hàng tiêu đề */
function mkSheet(rows) {
  const ws = xlsxSheet(rows.length ? rows : [{ 'Ghi chú': 'Không có dữ liệu' }]);
  const ref = ws['!ref']; if (!ref) return ws;
  const rg = XLSX.utils.decode_range(ref), w = [];
  for (let c = rg.s.c; c <= rg.e.c; c++) {
    const head = ws[XLSX.utils.encode_cell({ r: 0, c })]?.v;
    let mx = String(head ?? '').length;
    for (let r = rg.s.r + 1; r <= rg.e.r; r++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (!cell) continue;
      if (DATE_HEAD.has(head) && cell.t === 'n') cell.z = 'dd/mm/yyyy';
      mx = Math.max(mx, String(cell.v ?? '').length);
    }
    w.push({ wch: Math.min(45, Math.max(8, mx + 2)) });
  }
  ws['!cols'] = w; ws['!autofilter'] = { ref };
  return ws;
}
/** Mới nhất lên trước (giữ nguyên thứ tự trong cùng ngày) */
const sapXep = (rows) => rows.map((r, i) => [r, i]).sort((a, b) => ((b[0]['Ngày'] ?? b[0]['Ngày đóng gói'] ?? 0) - (a[0]['Ngày'] ?? a[0]['Ngày đóng gói'] ?? 0)) || a[1] - b[1]).map((x) => x[0]);

// ---------------- Dữ liệu nền (giống view _phieu_ct / _giao_ca của file 08) ----------------
const spP = (p) => S.cat.byId.san_pham?.[p.san_pham_id];
const mayDc = (p) => (p.day_chuyen_id ? cat.name('day_chuyen', p.day_chuyen_id) : `${cat.name('may', p.may_id, 'ma')} · ${cat.name('may', p.may_id)}`);
const phuTro = ({ p, c }) => !!(p.giao_ca_id || c.kt);
const slDat = (p) => Math.max(0, (+p.tong_sl || 0) - (+p.sl_loi_kd || 0) - (+p.sl_loi_qt || 0));
const maKey = (p) => p.nhom_id || p.id;
/** Mỗi dây chuyền (phiếu ghi chung) 1 dòng = máy cuối chuyền, máy đơn 1 dòng, bỏ máy phụ trợ — như cột la_don_vi của file 08 */
function donVi(rows) {
  const idx = new Map(rows.map((r, i) => [r, i])), seen = new Set(), out = [];
  for (const r of [...rows].sort((a, b) => (b.c.demSl ? 1 : 0) - (a.c.demSl ? 1 : 0))) {
    if (phuTro(r)) continue;
    const k = r.p.nhom_id && r.p.day_chuyen_id ? r.p.nhom_id : r.p.id;
    if (seen.has(k)) continue;
    seen.add(k); out.push(r);
  }
  return out.sort((a, b) => idx.get(a) - idx.get(b));
}
const pBase = (p) => ({ 'Ngày': serial(p.ngay), 'Ca': cat.name('ca', p.ca_id), 'Kíp': cat.name('kip', p.kip_id), 'Nhà máy': nmName(p.nha_may_id), 'Bộ phận': cat.name('bo_phan', p.bo_phan_id) });
const gBase = (g) => ({ 'Ngày': serial(g.ngay), 'Ca': cat.name('ca', g.ca_id), 'Kíp': cat.name('kip', g.kip_id), 'Nhà máy': nmName(g.nha_may_id), 'Bộ phận': cat.name('bo_phan', g.bo_phan_id) });
const gTail = (g) => ({ 'Trạng thái báo cáo': GC_TT[g.trang_thai] || g.trang_thai, 'Người giao': cat.person(g.nguoi_giao), 'Mã báo cáo': g.id });
/** Danh sách lỗi của 1 dòng: loi_ds nếu có, không thì lỗi đơn (báo cáo cũ) */
const dsLoi = (x) => (Array.isArray(x.loi_ds) && x.loi_ds.length ? x.loi_ds : [{ loi: x.loi, sl: x.sl }]);

// build(ctx) -> mảng dòng. ctx = { rows: phiếu đã lọc [{p,c}], dv: phiếu "đơn vị", gcs: giao ca đã lọc, sp: mã SP đang lọc }
const spOk = (ctx, ma) => !ctx.sp || ma === ctx.sp;
const TABLES = [
  { k: '31', nhom: 'Sản xuất', sheet: '31 SX Lỗi nguyên liệu', mota: 'Báo cáo giao ca Sản xuất: lỗi nguyên liệu / bao bì trước sản xuất (1 dòng = 1 lỗi), có nhà cung cấp, lô, ngày nhập, ngày SX của NL',
    build: (ctx) => ctx.gcs.filter((g) => loaiBp(g.bo_phan_id) === 'sx').flatMap((g) => (g.chat_luong || []).filter((x) => x.gd === 'nguyen_lieu' && spOk(ctx, x.sp)).flatMap((x) => dsLoi(x).map((y) => ({
      ...gBase(g), 'Loại NL / bao bì': x.loai_nl, 'Nhà cung cấp': x.ncc, 'Lô NL': x.lo_nl, 'Ngày nhập NL': serial(x.ngay_nhap), 'Ngày SX của NL': serial(x.ngay_sx_nl),
      'Mã SP đang chạy': x.sp, 'Tên SP đang chạy': tenSpMa(g.nha_may_id, x.sp), 'Lỗi': y.loi, 'SL lỗi': so(y.sl), 'Ghi chú': x.ghi_chu, ...gTail(g) })))) },

  { k: '32', nhom: 'Sản xuất', sheet: '32 SX Sản lượng', mota: 'Sản lượng Sản xuất: phiếu ghi nhận (mỗi dây chuyền 1 dòng = máy cuối chuyền) + phần Năng suất của báo cáo giao ca',
    build: (ctx) => [
      ...ctx.dv.filter(({ p }) => loaiBp(p.bo_phan_id) === 'sx').map(({ p }) => ({ 'Nguồn': 'Phiếu nhập', ...pBase(p), 'Máy / dây chuyền': mayDc(p), 'Mã SP': spP(p)?.ma, 'Tên SP': spP(p)?.ten,
        'Đơn vị': cat.cachTinh(p.may_id) === 'theo_me' ? 'mẻ' : spP(p)?.dvt || 'sp', 'SL kế hoạch': so(p.sl_ke_hoach), 'Tổng SL': so(p.tong_sl), 'SL lỗi': (+p.sl_loi_kd || 0) + (+p.sl_loi_qt || 0), 'SL đạt': slDat(p),
        'Còn lại': p.sl_ke_hoach != null ? p.sl_ke_hoach - slDat(p) : null, 'Trạng thái': ttPhieu(p.trang_thai), 'Mã phiếu / báo cáo': maKey(p) })),
      ...ctx.gcs.filter((g) => loaiBp(g.bo_phan_id) === 'sx').flatMap((g) => (g.nang_suat || []).filter(() => !ctx.sp).map((x) => { const t = String(x.nd || '').split(' — ');
        return { 'Nguồn': 'Giao ca', ...gBase(g), 'Máy / dây chuyền': t[1] || null, 'Mã SP': null, 'Tên SP': t[0] || null, 'Đơn vị': null, 'SL kế hoạch': so(x.ke_hoach), 'Tổng SL': null, 'SL lỗi': null,
          'SL đạt': so(x.hoan_thanh), 'Còn lại': so(x.con_lai), 'Trạng thái': GC_TT[g.trang_thai] || g.trang_thai, 'Mã phiếu / báo cáo': g.id }; })),
    ] },

  { k: '41', nhom: 'Đóng gói', sheet: '41 ĐG Lỗi QC đầu vào', mota: 'Lỗi QC đầu vào đóng gói: 1 dòng = 1 lỗi của 1 lô / xe; "SL tổng kiểm" chỉ ghi ở dòng lỗi đầu tiên để cộng cột không bị trùng',
    build: (ctx) => {
      const src = [
        ...ctx.dv.flatMap(({ p }) => ((p.loi_dg && p.loi_dg.qa) || []).map((x) => ({ nguon: 'Phiếu nhập', b: pBase(p), md: mayDc(p), nm: p.nha_may_id, x, tt: ttPhieu(p.trang_thai), ma: maKey(p) }))),
        ...ctx.gcs.filter((g) => loaiBp(g.bo_phan_id) === 'dg').flatMap((g) => (g.chat_luong || []).filter((x) => x.gd === 'qc_dau_vao').map((x) => ({ nguon: 'Giao ca', b: gBase(g), md: null, nm: g.nha_may_id, x, tt: GC_TT[g.trang_thai] || g.trang_thai, ma: g.id }))),
      ].filter((s) => spOk(ctx, s.x.ma_sp || s.x.sp));
      return src.flatMap((s) => {
        const { x } = s, ma = x.ma_sp || x.sp, kiem = so(x.tong_kiem);
        const ds = Array.isArray(x.loi_ds) && x.loi_ds.length ? x.loi_ds : (x.loi ? [{ loi: x.loi, sl: x.sl }] : [null]);
        const lb = x.loai_bb || spByMa(s.nm, x.ma_sp)?.loai_bao_bi;
        return ds.map((y, j) => ({ 'Nguồn': s.nguon, 'Ngày đóng gói': s.b['Ngày'], 'Ca': s.b['Ca'], 'Kíp': s.b['Kíp'], 'Nhà máy': s.b['Nhà máy'], 'Bộ phận': s.b['Bộ phận'], 'Máy / dây chuyền': s.md,
          'Ngày SX': serial(x.ngay_sx), 'Mã SP': ma, 'Tên SP': x.ten_sp || tenSpMa(s.nm, ma), 'Loại bao bì': lb === 'lon' ? 'Lon' : lb === 'chai' ? 'Chai' : null,
          'Mã lô / mẻ pha chế': x.ma_lo, 'STT xe SX': x.stt_xe, 'Kíp SX': x.kip_sx, 'Số lớp trên xe': so(x.so_lop), 'SL tổng kiểm': j === 0 ? kiem : null,
          'Lỗi': y ? y.loi : null, 'SL lỗi': y ? so(y.sl) : null, 'Tỷ lệ lỗi %': y && so(y.sl) != null && kiem ? Math.round((so(y.sl) / kiem) * 10000) / 100 : null,
          'Ghi chú': x.ghi_chu, 'Trạng thái': s.tt, 'Mã phiếu / báo cáo': s.ma, 'Số lượng dư': j === 0 ? so(x.du) : null }));   // v1.39: thêm ở cuối để không lệch cột cũ
      });
    } },

  { k: '42', nhom: 'Đóng gói', sheet: '42 ĐG Sản lượng', mota: 'Sản lượng Đóng gói theo sản phẩm / lô / xe: phiếu ghi nhận (sl_dg) + phần Năng suất của báo cáo giao ca Đóng gói',
    build: (ctx) => {
      const tpTen = (ma) => (S.cat.quy_cach_tp || []).find((q) => q.ma_tp === ma)?.ten_tp;
      const src = [
        ...gopPhan(ctx.dv.filter(({ p }) => loaiBp(p.bo_phan_id) === 'dg').flatMap(({ p }) => {
          const ds = Array.isArray(p.sl_dg) && p.sl_dg.length ? p.sl_dg : [{ ngay_sx: p.ngay_sx, ma_sp: spP(p)?.ma, ma_lo: p.lo, thung: p.so_thung, tong_chai: p.tong_sl }];   // phiếu cũ chưa ghi theo lô
          return ds.map((x) => ({ nguon: 'Phiếu nhập', b: pBase(p), md: mayDc(p), nm: p.nha_may_id, x, tt: ttPhieu(p.trang_thai), ma: maKey(p) }));
        }), (s) => s.x, (ds, x) => ({ ...ds[0], x, md: [...new Set(ds.map((s) => s.md))].join(' + ') })),   // v1.44: hàng chia cho nhiều chuyền -> 1 dòng
        ...ctx.gcs.filter((g) => loaiBp(g.bo_phan_id) === 'dg').flatMap((g) => (g.nang_suat || []).map((x) => ({ nguon: 'Giao ca', b: gBase(g), md: null, nm: g.nha_may_id, x, tt: GC_TT[g.trang_thai] || g.trang_thai, ma: g.id }))),
        // v1.31: khung "Hàng QC lần 2" của báo cáo giao ca Đóng gói (ghi riêng — lọc cột Nguồn để không cộng chung với sản lượng chính)
        ...ctx.gcs.filter((g) => loaiBp(g.bo_phan_id) === 'dg').flatMap((g) => (g.qc_lan2 || []).map((x) => ({ nguon: 'Giao ca — Hàng QC lần 2', b: gBase(g), md: null, nm: g.nha_may_id, x, tt: GC_TT[g.trang_thai] || g.trang_thai, ma: g.id }))),
      ].filter((s) => spOk(ctx, s.x.ma_sp));
      return src.map((s) => { const { x } = s, t = tinhDong(x);
        return { 'Nguồn': s.nguon, 'Ngày đóng gói': s.b['Ngày'], 'Ca': s.b['Ca'], 'Kíp': s.b['Kíp'], 'Nhà máy': s.b['Nhà máy'], 'Bộ phận': s.b['Bộ phận'], 'Máy / dây chuyền': s.md,
          'Ngày SX': serial(x.ngay_sx), 'Mã SP': x.ma_sp, 'Tên SP': x.ten_sp || tenSpMa(s.nm, x.ma_sp), 'Mã lô': x.ma_lo, 'STT xe SX': x.stt_xe, 'Kíp SX': x.kip_sx, 'Mã đơn hàng': x.ma_don_hang, 'Mã TP': x.ma_tp,
          'Tên thành phẩm': x.ten_tp || tpTen(x.ma_tp), 'Thùng': so(x.thung), 'Lẻ': so(x.le), 'Tổng SKU': so(x.sku_tay) ?? so(x.tong_sku) ?? t.tong_sku, 'Tổng SL (chai / hũ)': so(x.sl_tay) ?? so(x.tong_chai) ?? t.tong_chai,
          'Trạng thái': s.tt, 'Mã phiếu / báo cáo': s.ma }; });
    } },

  { k: '51', nhom: 'Chung Sản xuất + Đóng gói', sheet: '51 Lỗi trong quá trình', mota: 'Lỗi sản phẩm phát sinh trong quá trình (tính vào chỉ số Q), 1 dòng = 1 lỗi: phiếu ghi nhận + báo cáo giao ca',
    build: (ctx) => {
      const out = [];
      for (const { p } of ctx.dv) {
        const bp = loaiBp(p.bo_phan_id), dg = bp === 'dg', ma0 = spP(p)?.ma, qt = dg ? (p.loi_dg && p.loi_dg.qt) : p.loi_sp;
        const ds = Array.isArray(qt) && qt.length ? qt.map((x) => ({ ma: dg ? x.ma_sp || ma0 : ma0, loai: 'Trong quá trình', loi: dg ? x.loi : x.ten, sl: so(dg ? x.sl : x.so_luong), gc: x.ghi_chu }))
          : [...(+p.sl_loi_kd > 0 ? [{ ma: ma0, loai: 'Khởi động', loi: 'Lỗi khởi động (chưa phân loại)', sl: so(p.sl_loi_kd) }] : []), ...(+p.sl_loi_qt > 0 ? [{ ma: ma0, loai: 'Trong quá trình', loi: 'Lỗi trong quá trình (chưa phân loại)', sl: so(p.sl_loi_qt) }] : [])];
        for (const l of ds) if (spOk(ctx, l.ma)) out.push({ 'Nguồn': 'Phiếu nhập', 'Khu': dg ? 'Đóng gói' : 'Sản xuất', ...pBase(p), 'Máy / dây chuyền': mayDc(p), 'Mã SP': l.ma, 'Tên SP': tenSpMa(p.nha_may_id, l.ma),
          'Loại lỗi': l.loai, 'Lỗi': l.loi, 'SL lỗi': l.sl, 'Ghi chú': l.gc, 'Trạng thái': ttPhieu(p.trang_thai), 'Mã phiếu / báo cáo': maKey(p) });
      }
      for (const g of ctx.gcs) {
        const bp = loaiBp(g.bo_phan_id); if (bp === 'kt') continue;
        for (const x of g.chat_luong || []) {
          if (x.gd === 'nguyen_lieu' || x.gd === 'qc_dau_vao') continue;
          const ma = x.sp || x.ma_sp; if (ctx.sp && ma !== ctx.sp) continue;
          out.push({ 'Nguồn': 'Giao ca', 'Khu': bp === 'dg' ? 'Đóng gói' : 'Sản xuất', ...gBase(g), 'Máy / dây chuyền': null, 'Mã SP': ma, 'Tên SP': tenSpMa(g.nha_may_id, ma), 'Loại lỗi': 'Trong quá trình', 'Lỗi': x.loi,
            'SL lỗi': so(x.sl), 'Ghi chú': x.ghi_chu, 'Trạng thái': GC_TT[g.trang_thai] || g.trang_thai, 'Mã phiếu / báo cáo': g.id });
        }
      }
      return out;
    } },

  { k: '52', nhom: 'Chung Sản xuất + Đóng gói', sheet: '52 Dừng máy', mota: 'Từng lần dừng máy: phiếu ghi nhận (gồm sự cố giao ca Kỹ thuật) + phần Máy móc của báo cáo giao ca. "Lỗi gốc" = Không là dòng phái sinh',
    build: (ctx) => [
      ...ctx.rows.flatMap(({ p, c }) => (p.dung_may || []).map((d) => { const nhom = d.dung_ngan ? 3 : d.nhom_ton_that ?? 1;
        return { 'Nguồn': p.giao_ca_id ? 'Giao ca Kỹ thuật' : 'Phiếu nhập', ...pBase(p), 'Máy': `${cat.name('may', p.may_id, 'ma')} · ${cat.name('may', p.may_id)}`, 'Dây chuyền': cat.name('day_chuyen', p.day_chuyen_id) || null,
          'Máy phụ trợ': phuTro({ p, c }) ? 'Có' : 'Không', 'Mã lỗi': d.ma_loi, 'Tên lỗi': d.ten_loi, 'Nhóm tổn thất': nhom, 'Tên nhóm tổn thất': NHOM_TT[nhom] || '', 'Loại lỗi': d.loai_loi,
          'Mức độ': d.muc_do === 'dung_ngay' ? 'Dừng máy — chỉnh ngay' : d.muc_do === 'chay_tam' ? 'Chạy tạm — chỉnh sau' : d.muc_do, 'Giờ bắt đầu': hm(d.gio_bd), 'Giờ kết thúc': hm(d.gio_kt), 'Số phút': so(d.phut),
          'Dừng ngắn': d.dung_ngan ? 'Có' : 'Không', 'Lỗi gốc': d.goc === false ? 'Không' : 'Có', 'Máy gây lỗi': cat.name('may', d.may_goc_id, 'ma') || null,
          'Tình trạng': ({ cho_xu_ly: 'Chờ xử lý', cho_vat_tu: 'Chờ vật tư', da_xu_ly: 'Đã xử lý', chua_khac_phuc: 'Chưa khắc phục' })[d.tinh_trang] || d.tinh_trang, 'Người xử lý': cat.person(d.nguoi_xu_ly_id) || null,
          'Ghi chú': d.ghi_chu, 'Ghi chú xử lý': d.ghi_chu_xu_ly, 'Trạng thái': ttPhieu(p.trang_thai), 'Mã phiếu / báo cáo': maKey(p) }; })),
      ...ctx.gcs.filter((g) => loaiBp(g.bo_phan_id) !== 'kt').flatMap((g) => (g.may_moc || []).filter(() => !ctx.sp).map((x) => { const [bd, kt] = gioDen(x.gio);
        return { 'Nguồn': 'Giao ca', ...gBase(g), 'Máy': x.tb, 'Dây chuyền': null, 'Máy phụ trợ': null, 'Mã lỗi': null, 'Tên lỗi': x.loi, 'Nhóm tổn thất': null, 'Tên nhóm tổn thất': null, 'Loại lỗi': null, 'Mức độ': null,
          'Giờ bắt đầu': bd, 'Giờ kết thúc': kt, 'Số phút': so(x.phut), 'Dừng ngắn': null, 'Lỗi gốc': 'Có', 'Máy gây lỗi': null, 'Tình trạng': x.xu_ly, 'Người xử lý': null, 'Ghi chú': null, 'Ghi chú xử lý': null,
          'Trạng thái': GC_TT[g.trang_thai] || g.trang_thai, 'Mã phiếu / báo cáo': g.id }; })),
    ] },

  { k: '53', nhom: 'Chung Sản xuất + Đóng gói', sheet: '53 Con người', mota: 'Báo cáo giao ca: mỗi báo cáo 1 dòng "Tổng hợp ca" + từng dòng Vắng / Tăng ca / Kỷ luật (cộng cột "Số giờ" theo Loại dòng)',
    build: ({ gcs }) => gcs.flatMap((g) => {
      const cn = g.con_nguoi || {}; if (!Object.keys(cn).length) return [];
      const b = gBase(g), t = gTail(g), z = { 'Người': null, 'Hình thức / kết quả': null, 'Số giờ': null, 'Lý do / lỗi vi phạm': null, 'Ghi chú': null, 'Định biên': null, 'Có mặt': null, 'Vắng cả ngày': null, 'Giờ vắng': null, 'Giờ tăng ca': null };
      const kl = cn.ky_luat === 'vi_pham';
      return [
        { ...b, 'Loại dòng': 'Tổng hợp ca', ...z, 'Hình thức / kết quả': kl ? 'Kỷ luật: có vi phạm' : 'Kỷ luật: tốt', 'Định biên': so(cn.dinh_bien), 'Có mặt': so(cn.co_mat), 'Vắng cả ngày': so(cn.vang), 'Giờ vắng': so(cn.gio_vang), 'Giờ tăng ca': so(cn.tong_gio_tang_ca), ...t },
        ...(cn.vang_ds || []).map((x) => ({ ...b, 'Loại dòng': 'Vắng', ...z, 'Người': tenNs(x.ns), 'Hình thức / kết quả': VANG[x.loai] || x.loai, 'Số giờ': so(x.so_gio), 'Lý do / lỗi vi phạm': x.ly_do, 'Ghi chú': x.ghi_chu, ...t })),
        ...(cn.tang_ca || []).map((x) => ({ ...b, 'Loại dòng': 'Tăng ca', ...z, 'Người': tenNs(x.ns), 'Số giờ': so(x.gio), 'Lý do / lỗi vi phạm': x.ly_do, 'Ghi chú': x.ghi_chu, ...t })),
        ...(kl ? (Array.isArray(cn.ky_luat_ds) ? cn.ky_luat_ds.map((x) => ({ ns: x.ns, loi: (x.loi || []).join(', '), gc: x.ghi_chu }))
          : (cn.ky_luat_nguoi || []).map((ns) => ({ ns, loi: (cn.ky_luat_loi || []).join(', '), gc: cn.ky_luat_ghi_chu }))) : []).map((x) => ({ ...b, 'Loại dòng': 'Kỷ luật', ...z, 'Người': tenNs(x.ns), 'Lý do / lỗi vi phạm': x.loi, 'Ghi chú': x.gc, ...t })),
      ];
    }) },

  { k: '54', nhom: 'Chung Sản xuất + Đóng gói', sheet: '54 Vệ sinh 5S', mota: 'Đánh giá 5S khu vực (Sản xuất / Đóng gói) + từng hạng mục 5S và rò rỉ của Kỹ thuật',
    build: ({ gcs }) => gcs.flatMap((g) => (loaiBp(g.bo_phan_id) === 'kt'
      ? ((g.kt && g.kt.s5) || []).map((x) => ({ ...gBase(g), 'Hạng mục': x.ten, 'Kết quả': x.kq === 'dat' ? 'Đạt' : x.kq === 'khong' ? 'Không đạt' : x.kq, 'Ghi chú': x.ghi_chu, 'Số ảnh': (x.anh || []).length, ...gTail(g) }))
      : (g.ve_sinh && g.ve_sinh.danh_gia ? [{ ...gBase(g), 'Hạng mục': 'Vệ sinh 5S khu vực', 'Kết quả': g.ve_sinh.danh_gia, 'Ghi chú': g.ve_sinh.ghi_chu, 'Số ảnh': (g.ve_sinh.anh || []).length, ...gTail(g) }] : []))) },

  { k: '55', nhom: 'Chung Sản xuất + Đóng gói', sheet: '55 Danh sách phiếu', mota: 'Mỗi phiếu máy 1 dòng (phiếu dây chuyền: mỗi máy 1 dòng): giờ, sản lượng, lỗi, A %, OEE %, người vận hành, trạng thái, xác nhận',
    build: ({ rows }) => rows.map(({ p, c }) => { const pt = phuTro({ p, c }), ct = cat.cachTinh(p.may_id);
      return { ...pBase(p), 'Loại phiếu': p.giao_ca_id ? 'Giao ca Kỹ thuật (tự tạo)' : p.nhom_id && p.day_chuyen_id ? 'Dây chuyền' : 'Máy', 'Dây chuyền': cat.name('day_chuyen', p.day_chuyen_id) || null,
        'Mã máy': cat.name('may', p.may_id, 'ma'), 'Tên máy': cat.name('may', p.may_id), 'Cách tính': ct === 'theo_me' ? 'Theo mẻ' : ct === 'phu_tro' ? 'Phụ trợ' : 'Liên tục',
        'Máy cuối chuyền': p.day_chuyen_id && c.demSl ? 'Có' : p.day_chuyen_id ? 'Không' : null, 'Mã SP': spP(p)?.ma, 'Tên SP': spP(p)?.ten, 'Giờ bắt đầu': hm(p.gio_bd), 'Giờ kết thúc': hm(p.gio_kt),
        'Nghỉ (phút)': so(p.nghi_phut), 'Dừng kế hoạch (phút)': c.keHoach, 'SL kế hoạch': so(p.sl_ke_hoach), 'Tổng SL': so(p.tong_sl), 'Lỗi khởi động': so(p.sl_loi_kd), 'Lỗi quá trình': so(p.sl_loi_qt), 'SL đạt': slDat(p),
        'Đơn vị': ct === 'theo_me' ? 'mẻ' : spP(p)?.dvt || 'sp', 'Số lần dừng': (p.dung_may || []).filter((d) => d.goc !== false).length, 'Dừng (phút)': c.stopLoss,
        'A %': !pt && c.ppt > 0 ? r1(c.A) : null, 'OEE %': !pt && c.hasSpeed && c.ppt > 0 ? r1(c.OEE) : null, 'Người vận hành': cat.vanHanh(p), 'Tổ trưởng': cat.person(p.to_truong_id), 'Kỹ thuật': cat.person(p.ky_thuat_id),
        'Người tạo': cat.person(p.nguoi_tao), 'Trạng thái': ttPhieu(p.trang_thai), 'Xác nhận bởi': cat.person(p.xac_nhan_boi) || null, 'Xác nhận lúc': p.xac_nhan_luc ? fmtDateTime(p.xac_nhan_luc) : null,
        'Lúc tạo': p.created_at ? fmtDateTime(p.created_at) : null, 'Lúc sửa': p.updated_at ? fmtDateTime(p.updated_at) : null, 'Ghi chú': p.ghi_chu, 'Đã lưu trữ': p._luu_tru ? 'Có' : 'Không',
        'Mã phiếu': p.id, 'Mã phiếu dây chuyền': p.nhom_id || null }; }) },

  { k: '56', nhom: 'Chung Sản xuất + Đóng gói', sheet: '56 Danh sách giao ca', mota: 'Mỗi báo cáo giao ca 1 dòng: người giao / nhận, trạng thái, họp giao ca, cần chú ý, số dòng từng phần',
    build: ({ gcs }) => gcs.map((g) => ({ ...gBase(g), 'Trạng thái': GC_TT[g.trang_thai] || g.trang_thai, 'Người giao': cat.person(g.nguoi_giao), 'Lúc giao': g.luc_giao ? fmtDateTime(g.luc_giao) : null,
      'Người nhận': cat.person(g.nguoi_nhan) || null, 'Lúc nhận': g.luc_nhan ? fmtDateTime(g.luc_nhan) : null, 'Ghi chú nhận ca': g.ghi_chu_nhan, 'Đã họp giao ca': g.da_hop ? 'Có' : 'Không',
      'Cần chú ý / tồn đọng': g.can_chu_y || g.kt?.ton_dong || null, 'Số dòng năng suất': (g.nang_suat || []).length, 'Số dòng lỗi': (g.chat_luong || []).length,
      'Số dòng máy móc / sự cố': (g.may_moc || []).length + ((g.kt && g.kt.su_co) || []).length, 'Lúc tạo': g.created_at ? fmtDateTime(g.created_at) : null, 'Lúc sửa': g.updated_at ? fmtDateTime(g.updated_at) : null, 'Mã báo cáo': g.id })) },
];

// ---------------- Giao diện ----------------
export async function render(main) {
  const coDm = can.admin();
  main.innerHTML = `<div class="page-head"><div><div class="t-page">Xuất dữ liệu</div><div class="muted">${can.keToan() ? "Xuất Excel sản lượng (Sản xuất, Đóng gói) và con người (chấm có mặt, vắng, tăng ca)" : "Xuất Excel dữ liệu ghi nhận (bảng theo dõi 31–56) hoặc từng phần danh mục — lọc rồi chọn bảng cần xuất"}</div></div></div>
    ${coDm ? '<div class="no-print" style="margin-bottom:12px" data-tabs></div>' : ''}
    <div data-tab="gn"></div><div data-tab="dm" hidden></div>`;
  if (coDm) $('[data-tabs]', main).append(segmented([{ value: 'gn', label: 'Dữ liệu ghi nhận' }, { value: 'dm', label: 'Danh mục' }], 'gn', (v) => {
    $('[data-tab="gn"]', main).hidden = v !== 'gn'; $('[data-tab="dm"]', main).hidden = v !== 'dm'; }));
  if (coDm) tabDanhMuc($('[data-tab="dm"]', main));
  await tabGhiNhan($('[data-tab="gn"]', main));
}

async function tabGhiNhan(box) {
  // v1.29: Kế toán chỉ xuất 3 bảng: 32 SX Sản lượng, 42 ĐG Sản lượng, 53 Con người
  const BANG = can.keToan() ? TABLES.filter((t) => ['32', '42', '53'].includes(t.k)) : TABLES;
  const st = { from: addDays(today(), -6), to: today(), nm: S.nm, bp: '', ca: '', kip: '', mdc: '', sp: '', tt: '', ng: '' };
  const chon = new Set(BANG.map((t) => t.k));
  let data = { rows: [], gcs: [] }, built = {}, seq = 0;

  box.innerHTML = `<section class="card section"><div class="card-head"><div class="t-h2">1. Bộ lọc</div></div><div class="filters" data-f></div>
      <p class="t-cap" style="margin-top:6px">Máy / dây chuyền, sản phẩm chỉ lọc phiếu ghi nhận và các dòng có sản phẩm. Người ghi: phiếu = người tạo phiếu, giao ca = người giao. Trạng thái: Nháp / Chờ xác nhận (giao ca: Đã gửi) / Đã xác nhận (giao ca: Đã nhận).</p></section>
    <section class="card section"><div class="card-head"><div class="t-h2">2. Chọn bảng cần xuất</div>
      <div class="nn-row" style="padding:0"><button class="nn-btn nn-btn-ghost nn-btn-sm" data-all>Chọn hết</button><button class="nn-btn nn-btn-ghost nn-btn-sm" data-none>Bỏ hết</button>
      <button class="nn-btn nn-btn-primary nn-btn-md" data-xuat>${icon('download', 18)}Xuất Excel</button></div></div>
      <div data-tb></div></section>`;

  const F = $('[data-f]', box);
  const nmDung = () => st.nm || S.nm;
  const fBp = selectField({ label: 'Bộ phận', size: 'md', placeholder: 'Tất cả', options: [], onChange: (v) => { st.bp = v; tinh(); } });
  const fCa = selectField({ label: 'Ca', size: 'md', placeholder: 'Tất cả', options: [], onChange: (v) => { st.ca = v; tinh(); } });
  const fKip = selectField({ label: 'Kíp', size: 'md', placeholder: 'Tất cả', options: [], onChange: (v) => { st.kip = v; tinh(); } });
  const fMdc = comboField({ label: 'Máy / dây chuyền', size: 'md', placeholder: 'Tất cả', options: [], onChange: (v) => { st.mdc = v; tinh(); } });
  const fSp = comboField({ label: 'Sản phẩm', size: 'md', placeholder: 'Tất cả', options: [], onChange: (v) => { st.sp = v; tinh(); } });
  const fNg = comboField({ label: 'Người ghi', size: 'md', placeholder: 'Tất cả', options: [], onChange: (v) => { st.ng = v; tinh(); } });
  const fTt = selectField({ label: 'Trạng thái', size: 'md', placeholder: 'Tất cả', options: [{ value: 'nhap', label: 'Nháp' }, { value: 'da_gui', label: 'Chờ xác nhận / Đã gửi' }, { value: 'da_xac_nhan', label: 'Đã xác nhận / Đã nhận ca' }], onChange: (v) => { st.tt = v; tinh(); } });
  const rng = rangeField({ from: st.from, to: st.to, onChange: (a, b) => { st.from = a; st.to = b; napDuLieu(); } });
  F.append(rng);
  if (can.moiNhaMay()) F.append(selectField({ label: 'Nhà máy', size: 'md', value: st.nm, options: [{ value: '', label: 'Tất cả nhà máy' }, ...S.cat.nha_may.filter((n) => n.hoat_dong).map((n) => ({ value: n.id, label: n.ten }))],
    onChange: (v) => { st.nm = v; st.bp = st.ca = st.kip = st.mdc = st.sp = st.ng = ''; napDanhMuc(); napDuLieu(); } }));
  F.append(fBp, fCa, fKip, fMdc, fSp, fNg, fTt);

  function napDanhMuc() {
    const ids = (a) => (a || []).filter((x) => (!st.nm || x.nha_may_id === st.nm) && x.hoat_dong !== false);
    fBp.setOptions(ids(S.cat.bo_phan).map((b) => ({ value: b.id, label: b.ten })), st.bp);
    fCa.setOptions(ids(S.cat.ca).map((c) => ({ value: c.id, label: c.ten })), st.ca);
    fKip.setOptions(ids(S.cat.kip).map((k) => ({ value: k.id, label: k.ten })), st.kip);
    fMdc.setOptions([...ids(S.cat.day_chuyen).map((l) => ({ value: `dc:${l.id}`, label: cat.lineLabel(l), sub: 'Dây chuyền' })), ...ids(S.cat.may).map((m) => ({ value: `m:${m.id}`, label: `${m.ma} · ${m.ten}`, sub: 'Máy' }))], st.mdc);
    fSp.setOptions(ids(S.cat.san_pham).map((p) => ({ value: p.ma, label: p.ten, sub: p.ma })), st.sp);
    fNg.setOptions(ids(S.cat.nhan_su).map((n) => ({ value: n.id, label: n.ho_ten, sub: n.ma_nv })), st.ng);
  }
  async function napDuLieu() {
    const my = ++seq;
    $('[data-tb]', box).innerHTML = '<div class="empty">Đang tải dữ liệu…</div>';
    try {
      const nm = st.nm || null;
      const [rows, gcs] = await Promise.all([loadCalc(st.from, st.to, { force: true, nm }), napGiaoCa(nm)]);
      if (my !== seq) return;
      data = { rows, gcs }; tinh();
    } catch (e) { if (my === seq) $('[data-tb]', box).innerHTML = `<div class="empty">${esc(errText(e))}</div>`; }
  }
  async function napGiaoCa(nm) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      let q = sb.from('giao_ca').select('*').gte('ngay', st.from).lte('ngay', st.to);
      if (nm) q = q.eq('nha_may_id', nm);
      const { data: d, error } = await q.order('ngay').order('id').range(from, from + 999);
      if (error) throw error;
      out.push(...d); if (d.length < 1000) break;
    }
    return out;
  }
  function tinh() {
    const mdc = st.mdc;
    const phOk = ({ p }) => (!st.bp || p.bo_phan_id === st.bp) && (!st.ca || p.ca_id === st.ca) && (!st.kip || p.kip_id === st.kip) && (!st.tt || p.trang_thai === st.tt) && (!st.ng || p.nguoi_tao === st.ng)
      && (!mdc || (mdc.startsWith('dc:') ? p.day_chuyen_id === mdc.slice(3) : p.may_id === mdc.slice(2)))
      && (!st.sp || spP(p)?.ma === st.sp || (p.sl_dg || []).some((r) => r.ma_sp === st.sp));
    const gcOk = (g) => (!st.bp || g.bo_phan_id === st.bp) && (!st.ca || g.ca_id === st.ca) && (!st.kip || g.kip_id === st.kip) && (!st.tt || GC_TT_PHIEU[g.trang_thai] === st.tt) && (!st.ng || g.nguoi_giao === st.ng);
    const rows = data.rows.filter(phOk);
    const ctx = { rows, dv: donVi(rows), gcs: data.gcs.filter(gcOk), sp: st.sp };
    built = {};
    for (const t of BANG) { try { built[t.k] = sapXep(t.build(ctx)); } catch (e) { console.error(t.k, e); built[t.k] = []; toast(`Bảng “${t.sheet}” gặp lỗi khi dựng: ${errText(e)}`, 'danger'); } }
    ve();
  }
  function ve() {
    const nhoms = [...new Set(BANG.map((t) => t.nhom))];
    $('[data-tb]', box).innerHTML = nhoms.map((n) => `<div class="t-h3" style="margin:12px 0 6px">${esc(n)}</div>
      ${BANG.filter((t) => t.nhom === n).map((t) => `<label class="nn-row" style="padding:8px 0;gap:10px;align-items:flex-start;border-bottom:1px solid var(--line);cursor:pointer">
        <input type="checkbox" data-k="${t.k}" ${chon.has(t.k) ? 'checked' : ''} style="width:22px;height:22px;flex:none;margin-top:2px">
        <span style="flex:1"><b>${esc(t.sheet)}</b> <span class="chip">${fmtNum(built[t.k]?.length || 0)} dòng</span><br><span class="t-cap">${esc(t.mota)}</span></span></label>`).join('')}`).join('');
    capNhatNut();
  }
  function capNhatNut() {
    const n = [...chon].filter((k) => built[k]).length, b = $('[data-xuat]', box);
    b.disabled = !n; b.innerHTML = `${icon('download', 18)}Xuất Excel${n ? ` (${n} bảng)` : ''}`;
  }
  box.addEventListener('change', (e) => { const x = e.target.closest('[data-k]'); if (x) { x.checked ? chon.add(x.dataset.k) : chon.delete(x.dataset.k); capNhatNut(); } });
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-all]')) { BANG.forEach((t) => chon.add(t.k)); ve(); return; }
    if (e.target.closest('[data-none]')) { chon.clear(); ve(); return; }
    if (e.target.closest('[data-xuat]')) xuat();
  });
  function xuat() {
    if (!window.XLSX) return toast('Chưa tải được thư viện Excel — kiểm tra mạng', 'danger');
    const ds = BANG.filter((t) => chon.has(t.k));
    if (!ds.length) return toast('Chưa chọn bảng nào để xuất', 'warning');
    if (!ds.some((t) => built[t.k]?.length)) return toast('Các bảng đã chọn không có dòng dữ liệu nào trong bộ lọc này', 'warning');
    const wb = XLSX.utils.book_new();
    const loc = [['Khoảng ngày', `${fmtDate(st.from)} – ${fmtDate(st.to)}`], ['Nhà máy', st.nm ? nmName(st.nm) : 'Tất cả nhà máy'],
      ['Bộ phận', st.bp ? cat.name('bo_phan', st.bp) : 'Tất cả'], ['Ca', st.ca ? cat.name('ca', st.ca) : 'Tất cả'], ['Kíp', st.kip ? cat.name('kip', st.kip) : 'Tất cả'],
      ['Máy / dây chuyền', st.mdc ? (st.mdc.startsWith('dc:') ? cat.name('day_chuyen', st.mdc.slice(3)) : cat.name('may', st.mdc.slice(2))) : 'Tất cả'],
      ['Sản phẩm', st.sp ? tenSpMa(nmDung(), st.sp) || st.sp : 'Tất cả'], ['Người ghi', st.ng ? cat.person(st.ng) : 'Tất cả'],
      ['Trạng thái', st.tt ? ({ nhap: 'Nháp', da_gui: 'Chờ xác nhận / Đã gửi', da_xac_nhan: 'Đã xác nhận / Đã nhận ca' })[st.tt] : 'Tất cả'],
      ['Lập lúc', fmtDateTime(new Date())], ['Người lập', S.profile.ho_ten]];
    XLSX.utils.book_append_sheet(wb, xlsxSheet([...loc.map(([k, v]) => ({ 'Mục': k, 'Giá trị': v })), ...ds.map((t) => ({ 'Mục': `Sheet ${t.sheet}`, 'Giá trị': `${built[t.k].length} dòng` }))]), 'BoLoc');
    for (const t of ds) XLSX.utils.book_append_sheet(wb, mkSheet(built[t.k]), t.sheet);
    XLSX.writeFile(wb, `DuLieu_${st.from}_${st.to}.xlsx`);
    toast(`Đã xuất ${ds.length} bảng ra Excel`);
  }
  napDanhMuc();
  await napDuLieu();
}

// ---------------- Tab Danh mục ----------------
function tabDanhMuc(box) {
  const st = { nm: '', dang: true };
  const chon = new Set(CATALOG_SHEETS.map((s) => s.ten));
  box.innerHTML = `<section class="card section"><div class="card-head"><div class="t-h2">1. Bộ lọc</div></div><div class="filters" data-f></div>
      <p class="t-cap" style="margin-top:6px">File xuất theo định dạng nhập lại được (Danh mục → Nhập từ Excel); không gồm PIN. Sheet "Hướng dẫn" luôn có trong file. Quy cách đóng gói TP và Danh sách nhập nhanh dùng chung mọi nhà máy nên không lọc theo nhà máy.</p></section>
    <section class="card section"><div class="card-head"><div class="t-h2">2. Chọn phần danh mục cần xuất</div>
      <div class="nn-row" style="padding:0"><button class="nn-btn nn-btn-ghost nn-btn-sm" data-all>Chọn hết</button><button class="nn-btn nn-btn-ghost nn-btn-sm" data-none>Bỏ hết</button>
      <button class="nn-btn nn-btn-primary nn-btn-md" data-xuat>${icon('download', 18)}Xuất Excel</button></div></div><div data-tb></div></section>`;
  const F = $('[data-f]', box);
  if (can.moiNhaMay()) F.append(selectField({ label: 'Nhà máy', size: 'md', value: st.nm, options: [{ value: '', label: 'Tất cả nhà máy' }, ...S.cat.nha_may.filter((n) => n.hoat_dong).map((n) => ({ value: n.id, label: n.ten }))], onChange: (v) => { st.nm = v; } }));
  F.append(selectField({ label: 'Dòng dữ liệu', size: 'md', value: 'dang', options: [{ value: 'dang', label: 'Chỉ dòng đang dùng' }, { value: 'tat', label: 'Tất cả (cả dòng đã ngưng)' }], onChange: (v) => { st.dang = v === 'dang'; } }));
  const nut = () => { const b = $('[data-xuat]', box); b.disabled = !chon.size; b.innerHTML = `${icon('download', 18)}Xuất Excel${chon.size ? ` (${chon.size} sheet)` : ''}`; };
  const ve = () => {
    $('[data-tb]', box).innerHTML = CATALOG_SHEETS.map((s) => `<label class="nn-row" style="padding:8px 0;gap:10px;align-items:flex-start;border-bottom:1px solid var(--line);cursor:pointer">
      <input type="checkbox" data-s="${esc(s.ten)}" ${chon.has(s.ten) ? 'checked' : ''} style="width:22px;height:22px;flex:none;margin-top:2px">
      <span style="flex:1"><b>${esc(s.ten)}</b><br><span class="t-cap">${esc(s.mota)}</span></span></label>`).join('');
    nut();
  };
  box.addEventListener('change', (e) => { const x = e.target.closest('[data-s]'); if (x) { x.checked ? chon.add(x.dataset.s) : chon.delete(x.dataset.s); nut(); } });
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-all]')) { CATALOG_SHEETS.forEach((s) => chon.add(s.ten)); ve(); return; }
    if (e.target.closest('[data-none]')) { chon.clear(); ve(); return; }
    if (e.target.closest('[data-xuat]')) exportCatalog({ sheets: new Set(chon), nm: st.nm, chiDangDung: st.dang });
  });
  ve();
}
