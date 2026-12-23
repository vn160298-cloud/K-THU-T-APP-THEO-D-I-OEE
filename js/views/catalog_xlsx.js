// Danh mục ⇄ Excel: xuất toàn bộ danh mục (mỗi mục 1 sheet) và nhập nhanh lại từ chính file đó.
// Nhập = THÊM MỚI + CẬP NHẬT theo mã/tên, KHÔNG XÓA (muốn bỏ thì đặt "Đang dùng" = Không).
// Trước khi nhập: xem trước số dòng thêm / sửa / lỗi, rồi xác nhận bằng PIN của admin.
import { S, sb, cat, can, loadCatalog, verifyPin, errText } from '../api.js';
import { esc, icon, hm, pad, today, NHOM_TT, LOAI_LOI, MUC_DO, VAI_TRO, noAccent, toNum, xlsxSheet, CACH_TINH, GIAI_DOAN, LOAI_DS, BAO_BI, sortCat } from '../lib.js';
import { selectField, el, $, toast, openSheet, inputField } from '../ui.js';

// ---------- Xác nhận bằng PIN admin ----------
/** Hỏi xác nhận + PIN của người đang đăng nhập. Trả về true nếu PIN đúng. */
export function confirmPin(text, { ok = 'Xác nhận', title = 'Xác nhận bằng PIN', danger = false } = {}) {
  return new Promise((res) => {
    let done = false;
    const body = el(`<div><p>${esc(text)}</p></div>`);
    const f = inputField({ label: `PIN đăng nhập của ${S.profile.ho_ten} (${S.profile.ma_nv})`, type: 'password', inputmode: 'numeric', req: true, attrs: 'maxlength="6" autocomplete="off"' });
    body.append(f);
    const okB = el(`<button class="nn-btn ${danger ? 'nn-btn-danger' : 'nn-btn-primary'} nn-btn-lg">${icon('lock', 18)}${esc(ok)}</button>`);
    const noB = el('<button class="nn-btn nn-btn-secondary nn-btn-lg">Hủy</button>');
    const s = openSheet({ title, body, foot: [noB, okB], onClose: () => { if (!done) res(false); } });
    const go = async () => {
      const pin = f.input.value.trim();
      if (!/^\d{4,6}$/.test(pin)) return toast('Nhập PIN gồm 4–6 chữ số', 'warning');
      okB.disabled = true;
      try { await verifyPin(pin); done = true; s.close(); res(true); } catch (e) { okB.disabled = false; f.input.value = ''; f.input.focus(); toast(errText(e), 'danger'); }
    };
    okB.onclick = go;
    f.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    noB.onclick = () => { done = true; s.close(); res(false); };
    setTimeout(() => f.input.focus(), 50);
  });
}

// ---------- Tiện ích ----------
const nmName = (id) => S.cat.byId.nha_may[id]?.ten || '';
const yn = (b) => (b ? 'Có' : 'Không');
const k = (s) => noAccent(String(s ?? '').trim()).replace(/\s+/g, ' ');
const str = (v) => String(v ?? '').trim();
// v1.15: "Cách tính" của máy: Liên tục / Theo mẻ / Phụ trợ (để trống = giữ như cũ, máy mới = Liên tục)
const ctOf = (v, cu) => { const x = k(v); if (!x) return cu || 'lien_tuc';
  if (x.includes('phu tro')) return 'phu_tro'; if (x.includes('lien tuc')) return 'lien_tuc'; if (/\bme\b/.test(x)) return 'theo_me';
  throw new Error(`Cách tính "${v}" không hợp lệ — ghi Liên tục, Theo mẻ hoặc Phụ trợ`); };
const ALL_NM = '(admin tổng)';
const ALL_BP = '(tất cả)';
const MAY_DON = 'Máy đơn';
const LOAI_PC = { van_hanh: 'Vận hành', to_truong: 'Tổ trưởng', ky_thuat: 'Kỹ thuật' };
const KIEU_HM = { dat: 'Đạt / Không đạt', so: 'Ghi số' };
// v1.17: chữ trong ô -> mã. Ô trống: giữ giá trị cũ (cu) hoặc mặc định (def)
const pickOf = (v, map, label, { cu = null, def = null, getLabels = (x) => [x] } = {}) => {
  if (!str(v)) return cu ?? def;
  const x = Object.keys(map).find((key) => k(key) === k(v) || getLabels(map[key]).some((t) => k(t) === k(v)));
  if (!x) throw new Error(`${label} "${v}" không có (${Object.values(map).map((t) => getLabels(t)[0]).join(', ')})`);
  return x;
};
const gdLabels = (g) => [g.ngan, g.label];
const gdOf = (v, cu) => pickOf(v, GIAI_DOAN, 'Giai đoạn', { cu, def: 'san_xuat', getLabels: gdLabels });
/** Cột có trong file không (file xuất từ bản cũ thiếu cột mới -> giữ nguyên giá trị đang có) */
const hasCol = (r, col) => Object.prototype.hasOwnProperty.call(r, col);

const boolOf = (v, def = true) => {
  if (v === '' || v == null) return def;
  if (typeof v === 'boolean') return v;
  const s = k(v);
  if (['co', 'x', '1', 'true', 'yes', 'dang dung', 'dang hoat dong'].includes(s)) return true;
  if (['khong', '0', 'false', 'no', 'ngung'].includes(s)) return false;
  throw new Error(`"${v}" không phải Có/Không`);
};
const timeOf = (v) => {
  if (v instanceof Date) return `${pad(v.getHours())}:${pad(v.getMinutes())}`;
  if (typeof v === 'number' && v >= 0 && v < 1) { const m = Math.round(v * 1440); return `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`; }
  const m = str(v).match(/^(\d{1,2})[:hH.](\d{2})/);
  if (!m) throw new Error(`Giờ "${v}" không hợp lệ (dạng 06:00)`);
  return `${pad(m[1])}:${m[2]}`;
};
const numOf = (v, label, { req = false, def = null } = {}) => {
  if (v === '' || v == null) { if (req) throw new Error(`Thiếu ${label}`); return def; }
  const n = toNum(v);
  if (n == null) throw new Error(`${label} "${v}" không phải số`);
  return n;
};
const need = (v, label) => { const s = str(v); if (!s) throw new Error(`Thiếu ${label}`); return s; };

// ---------- XUẤT ----------
/** v1.22: các sheet danh mục xuất được (theo thứ tự trong file) — trang Xuất dữ liệu → tab Danh mục cho tick từng sheet */
export const CATALOG_SHEETS = [
  { ten: 'Nhà máy', mota: 'Danh sách nhà máy' }, { ten: 'Bộ phận', mota: 'Bộ phận của từng nhà máy' }, { ten: 'Khu vực', mota: 'Khu vực trong nhà máy' },
  { ten: 'Máy', mota: 'Máy: khu vực, bộ phận, OEE mục tiêu, ngưỡng màu, cách tính (liên tục / theo mẻ / phụ trợ)' },
  { ten: 'Lỗi sản phẩm', mota: 'Bộ lỗi theo sản phẩm và giai đoạn (nguyên liệu, trong quá trình, QC đầu vào, đóng gói), có nhóm lỗi' },
  { ten: 'Mã lỗi', mota: 'Mã lỗi dừng máy theo máy: nhóm 6 tổn thất, loại lỗi, mức độ xử lý' },
  { ten: 'Dây chuyền', mota: 'Dây chuyền sản xuất / đóng gói' }, { ten: 'Dây chuyền - Máy', mota: 'Máy thuộc từng dây chuyền, thứ tự, máy cuối chuyền' },
  { ten: 'Sản phẩm', mota: 'Sản phẩm: mã, ĐVT, loại bao bì' }, { ten: 'SP & tốc độ theo máy', mota: 'Sản phẩm chạy được trên từng máy và tốc độ định mức (máy theo mẻ: phút / mẻ)' },
  { ten: 'SP & tốc độ theo chuyền', mota: 'Sản phẩm chạy được trên từng dây chuyền và tốc độ định mức' },
  { ten: 'Ca làm việc', mota: 'Ca: bộ phận, giờ bắt đầu / kết thúc, nghỉ' }, { ten: 'Kíp', mota: 'Kíp và ca của kíp' },
  { ten: 'Nhân sự', mota: 'Tài khoản đăng nhập: vai trò, bộ phận, ca, kíp, dùng chung (không gồm PIN)' }, { ten: 'Nhân sự theo ca', mota: 'Công nhân theo bộ phận + ca (không cần tài khoản)' },
  { ten: 'Định biên (chỉ xem)', mota: 'Số người mỗi ca, tự đếm từ Nhân sự theo ca — chỉ để xem, nhập lại bị bỏ qua' }, { ten: 'Phân công', mota: 'Phân công người theo ca + máy / dây chuyền' },
  { ten: 'Lý do dừng KH', mota: 'Lý do dừng có kế hoạch' }, { ten: 'Hạng mục kiểm tra KT', mota: 'Hạng mục kiểm tra của Kỹ thuật theo máy' },
  { ten: 'Quy cách đóng gói TP', mota: 'Quy cách đóng gói thành phẩm (dùng chung mọi nhà máy)' }, { ten: 'Danh sách nhập nhanh', mota: 'Lý do tăng ca, lỗi kỷ luật, loại nguyên liệu, hạng mục 5S (dùng chung)' },
  { ten: 'Cài đặt', mota: 'Ngưỡng dừng ngắn, cảnh báo quá hạn của từng nhà máy' },
];
/**
 * opts: { sheets: Set tên sheet cần xuất (không có = tất cả), nm: chỉ 1 nhà máy (admin tổng; trống = tất cả), chiDangDung: bỏ dòng đã ngưng }
 */
export function exportCatalog(opts = {}) {
  if (!window.XLSX) return toast('Chưa tải được thư viện Excel — kiểm tra mạng', 'danger');
  const chonSheets = opts.sheets instanceof Set ? opts.sheets : null, chiDang = !!opts.chiDangDung;
  const scope = can.adminTong() ? (opts.nm ? [opts.nm] : S.cat.nha_may.map((n) => n.id)) : [S.nm];
  const inScope = (r) => scope.includes(r.nha_may_id);
  const mayOf = (id) => S.cat.byId.may[id];
  const mayIn = (r) => scope.includes(mayOf(r.may_id)?.nha_may_id);
  const lineIn = (r) => scope.includes(S.cat.byId.day_chuyen[r.day_chuyen_id]?.nha_may_id);
  const sp = (id) => S.cat.byId.san_pham[id];
  const wb = XLSX.utils.book_new();
  // v1.37: opts.loc = { 'Tên sheet': (bản ghi) => giữ? } — xuất đúng các dòng đang lọc trên màn hình
  const L = (name, arr) => (opts.loc?.[name] ? arr.filter(opts.loc[name]) : arr);
  const add = (name, arr, header) => {
    if (chonSheets && name !== 'Hướng dẫn' && !chonSheets.has(name)) return;
    if (chiDang && name !== 'Hướng dẫn') arr = arr.filter((r) => r['Đang dùng'] !== 'Không' && r['Đang hoạt động'] !== 'Không');
    XLSX.utils.book_append_sheet(wb, xlsxSheet(arr.length ? arr : [Object.fromEntries(header.map((h) => [h, '']))], { header }), name);
  };

  add('Hướng dẫn', [
    { 'Hướng dẫn nhập lại file này vào app': '1. Sửa hoặc thêm dòng ở các sheet. Giữ nguyên tên sheet và tên cột.' },
    { 'Hướng dẫn nhập lại file này vào app': '2. Dòng trùng mã/tên với dữ liệu đang có = cập nhật; dòng mới = thêm. App KHÔNG xóa gì: muốn bỏ thì đặt "Đang dùng" = Không.' },
    { 'Hướng dẫn nhập lại file này vào app': '3. Cột có chữ "(chỉ xem)" app bỏ qua khi nhập. Cột Có/Không ghi "Có" hoặc "Không".' },
    { 'Hướng dẫn nhập lại file này vào app': '4. Vào Danh mục → Nhập từ Excel → chọn file → xem trước → nhập PIN admin để xác nhận.' },
    { 'Hướng dẫn nhập lại file này vào app': `5. Nhóm 6 tổn thất ghi số 1–6 (vd "1. ${NHOM_TT[1]}"). Loại lỗi: ${LOAI_LOI.join(', ')}. Vai trò: ${Object.values(VAI_TRO).join(', ')}.` },
    { 'Hướng dẫn nhập lại file này vào app': `6. Mã lỗi có cột "Mức độ xử lý": ${Object.values(MUC_DO).map((x) => x.label).join(' hoặc ')}. Để trống = ${MUC_DO.dung_ngay.label}.` },
    { 'Hướng dẫn nhập lại file này vào app': `7. Lỗi sản phẩm — Giai đoạn: ${Object.values(GIAI_DOAN).map((g) => g.ngan).join(', ')}. Sản phẩm — Loại bao bì: ${Object.values(BAO_BI).join(' / ')}.` },
    { 'Hướng dẫn nhập lại file này vào app': '8. Cột "Ca" để trống = mọi ca. Ca trùng tên ở nhiều bộ phận thì app chọn ca của đúng bộ phận ghi trên dòng.' },
    { 'Hướng dẫn nhập lại file này vào app': '9. Sheet "Định biên (chỉ xem)" app tự đếm từ sheet Nhân sự theo ca — muốn đổi định biên thì thêm / bớt người ở sheet Nhân sự theo ca.' },
    { 'Hướng dẫn nhập lại file này vào app': '10. Sheet Quy cách đóng gói TP và Danh sách nhập nhanh dùng chung mọi nhà máy: chỉ admin tổng nhập được.' },
  ], ['Hướng dẫn nhập lại file này vào app']);
  add('Nhà máy', L('Nhà máy', S.cat.nha_may.filter((n) => scope.includes(n.id))).map((n) => ({ 'Mã': n.ma, 'Tên nhà máy': n.ten, 'Đang dùng': yn(n.hoat_dong), 'Thứ tự': n.thu_tu })), SHEETS.nha_may.cols);
  add('Bộ phận', L('Bộ phận', S.cat.bo_phan.filter(inScope)).map((b) => ({ 'Nhà máy': nmName(b.nha_may_id), 'Bộ phận': b.ten, 'Đang dùng': yn(b.hoat_dong), 'Thứ tự': b.thu_tu })), SHEETS.bo_phan.cols);
  add('Khu vực', L('Khu vực', S.cat.khu_vuc.filter(inScope)).map((x) => ({ 'Nhà máy': nmName(x.nha_may_id), 'Khu vực': x.ten, 'Đang dùng': yn(x.hoat_dong), 'Thứ tự': x.thu_tu })), SHEETS.khu_vuc.cols);
  add('Máy', L('Máy', S.cat.may.filter(inScope)).map((m) => ({ 'Nhà máy': nmName(m.nha_may_id), 'Mã máy': m.ma, 'Tên máy': m.ten, 'Khu vực': cat.name('khu_vuc', m.khu_vuc_id), 'Bộ phận': cat.name('bo_phan', m.bo_phan_id),
    'Dây chuyền (chỉ xem)': cat.lineNames(m.id) || MAY_DON, 'OEE mục tiêu (%)': m.oee_muc_tieu, 'Ngưỡng xanh (%)': m.nguong_xanh, 'Ngưỡng vàng (%)': m.nguong_vang, 'Đang dùng': yn(m.hoat_dong), 'Thứ tự': m.thu_tu, 'Cách tính': CACH_TINH[m.cach_tinh || 'lien_tuc'] })), SHEETS.may.cols);
  add('Lỗi sản phẩm', (S.cat.loi_san_pham || []).filter((l) => inScope(S.cat.byId.san_pham[l.san_pham_id] || {})).map((l) => { const sp = S.cat.byId.san_pham[l.san_pham_id];
    return { 'Nhà máy': nmName(sp.nha_may_id), 'Mã sản phẩm': sp.ma, 'Sản phẩm (chỉ xem)': sp.ten, 'Giai đoạn': (GIAI_DOAN[l.giai_doan] || GIAI_DOAN.san_xuat).ngan, 'Nhóm': l.nhom || '', 'Mã lỗi': l.ma || '', 'Tên lỗi': l.ten,
      'Đang dùng': yn(l.hoat_dong), 'Thứ tự': l.thu_tu }; }), SHEETS.loi_san_pham.cols);
  add('Mã lỗi', S.cat.ma_loi.filter(mayIn).map((l) => ({ 'Nhà máy': nmName(mayOf(l.may_id)?.nha_may_id), 'Mã máy': mayOf(l.may_id)?.ma, 'Tên máy (chỉ xem)': mayOf(l.may_id)?.ten, 'Mã lỗi': l.ma, 'Tên lỗi': l.ten,
    'Nhóm 6 tổn thất': `${l.nhom_ton_that}. ${NHOM_TT[l.nhom_ton_that]}`, 'Loại lỗi': l.loai_loi,
    'Mức độ xử lý': (MUC_DO[l.muc_do] || MUC_DO.dung_ngay).label, 'Đang dùng': yn(l.hoat_dong), 'Thứ tự': l.thu_tu })), SHEETS.ma_loi.cols);
  add('Dây chuyền', S.cat.day_chuyen.filter(inScope).map((l) => ({ 'Nhà máy': nmName(l.nha_may_id), 'Mã dây chuyền': l.ma || '', 'Dây chuyền': l.ten, 'Số máy (chỉ xem)': cat.members(l.id).length,
    'Đang dùng': yn(l.hoat_dong), 'Thứ tự': l.thu_tu })), SHEETS.day_chuyen.cols);
  add('Dây chuyền - Máy', S.cat.day_chuyen_may.filter(lineIn).sort((a, b) => a.thu_tu - b.thu_tu).map((x) => { const l = S.cat.byId.day_chuyen[x.day_chuyen_id]; return {
    'Nhà máy': nmName(l.nha_may_id), 'Dây chuyền': l.ten, 'Thứ tự': x.thu_tu, 'Mã máy': mayOf(x.may_id)?.ma, 'Tên máy (chỉ xem)': mayOf(x.may_id)?.ten, 'Máy cuối chuyền': yn(x.la_may_cuoi) }; }), SHEETS.day_chuyen_may.cols);
  add('Sản phẩm', L('Sản phẩm', S.cat.san_pham.filter(inScope)).map((p) => ({ 'Nhà máy': nmName(p.nha_may_id), 'Mã': p.ma, 'Sản phẩm': p.ten, 'ĐVT': p.dvt, 'Loại bao bì': BAO_BI[p.loai_bao_bi] || '', 'Đang dùng': yn(p.hoat_dong), 'Thứ tự': p.thu_tu })), SHEETS.san_pham.cols);
  const speedRows = (assign, speed, col) => {
    const m = new Map();
    for (const x of assign) m.set(`${x[col]}|${x.san_pham_id}`, { [col]: x[col], san_pham_id: x.san_pham_id, sp_phut: '' });
    for (const x of speed) m.set(`${x[col]}|${x.san_pham_id}`, { [col]: x[col], san_pham_id: x.san_pham_id, sp_phut: x.sp_phut });
    return [...m.values()];
  };
  add('SP & tốc độ theo máy', speedRows(S.cat.may_san_pham, S.cat.toc_do, 'may_id').filter(mayIn).map((r) => ({
    'Nhà máy': nmName(mayOf(r.may_id)?.nha_may_id), 'Mã máy': mayOf(r.may_id)?.ma, 'Tên máy (chỉ xem)': mayOf(r.may_id)?.ten, 'Mã sản phẩm': sp(r.san_pham_id)?.ma, 'Sản phẩm (chỉ xem)': sp(r.san_pham_id)?.ten,
    ...(cat.cachTinh(r.may_id) === 'theo_me' ? { 'Phút / mẻ (máy theo mẻ)': r.sp_phut > 0 ? +(1 / r.sp_phut).toFixed(2) : '' } : { 'Tốc độ (sp/phút)': r.sp_phut }) })), SHEETS.toc_do.cols);
  add('SP & tốc độ theo chuyền', speedRows(S.cat.day_chuyen_san_pham, S.cat.toc_do_day_chuyen, 'day_chuyen_id').filter(lineIn).map((r) => { const l = S.cat.byId.day_chuyen[r.day_chuyen_id]; return {
    'Nhà máy': nmName(l.nha_may_id), 'Dây chuyền': l.ten, 'Mã sản phẩm': sp(r.san_pham_id)?.ma, 'Sản phẩm (chỉ xem)': sp(r.san_pham_id)?.ten, 'Tốc độ (sp/phút)': r.sp_phut }; }), SHEETS.toc_do_day_chuyen.cols);
  add('Ca làm việc', S.cat.ca.filter(inScope).map((c) => ({ 'Nhà máy': nmName(c.nha_may_id), 'Bộ phận': cat.name('bo_phan', c.bo_phan_id) || ALL_BP, 'Ca': c.ten, 'Giờ bắt đầu': hm(c.gio_bd), 'Giờ kết thúc': hm(c.gio_kt), 'Nghỉ (phút)': c.nghi_phut, 'Đang dùng': yn(c.hoat_dong), 'Thứ tự': c.thu_tu })), SHEETS.ca.cols);
  add('Lý do dừng KH', S.cat.ly_do_ke_hoach.filter(inScope).map((l) => ({ 'Nhà máy': nmName(l.nha_may_id), 'Lý do': l.ten, 'Đang dùng': yn(l.hoat_dong), 'Thứ tự': l.thu_tu })), SHEETS.ly_do_ke_hoach.cols);
  add('Nhân sự', L('Nhân sự', S.cat.nhan_su.filter((n) => (!n.nha_may_id && can.adminTong()) || scope.includes(n.nha_may_id))).map((n) => ({ 'Nhà máy': n.nha_may_id ? nmName(n.nha_may_id) : ALL_NM, 'Bộ phận': cat.name('bo_phan', n.bo_phan_id),
    'Mã NV': n.ma_nv, 'Họ tên': n.ho_ten, 'Vai trò': VAI_TRO[n.vai_tro], 'Ca': cat.name('ca', n.ca_id) || '', 'Kíp': cat.name('kip', n.kip_id) || '', 'Dùng chung cả kíp': yn(n.dung_chung),
    'Đã cấp tài khoản (chỉ xem)': yn(!!n.user_id), 'Đang hoạt động': yn(n.hoat_dong) })), SHEETS.nhan_su.cols);
  // v1.17: các danh mục thêm từ bản 1.6 trở đi
  const caBp = (c) => (c ? cat.name('bo_phan', c.bo_phan_id) || ALL_BP : '');
  add('Kíp', L('Kíp', sortCat((S.cat.kip || []).filter(inScope))).map((x) => { const c = S.cat.byId.ca[x.ca_id]; return {
    'Nhà máy': nmName(x.nha_may_id), 'Kíp': x.ten, 'Ca': c?.ten || '', 'Bộ phận của ca': caBp(c), 'Đang dùng': yn(x.hoat_dong), 'Thứ tự': x.thu_tu }; }), SHEETS.kip.cols);
  const nscSort = (a, b) => `${nmName(a.nha_may_id)}|${cat.name('bo_phan', a.bo_phan_id)}|${cat.name('ca', a.ca_id)}`.localeCompare(`${nmName(b.nha_may_id)}|${cat.name('bo_phan', b.bo_phan_id)}|${cat.name('ca', b.ca_id)}`, 'vi') || a.thu_tu - b.thu_tu;
  add('Nhân sự theo ca', L('Nhân sự theo ca', (S.cat.nhan_su_ca || []).filter(inScope)).sort(nscSort).map((x) => ({ 'Nhà máy': nmName(x.nha_may_id), 'Bộ phận': cat.name('bo_phan', x.bo_phan_id),
    'Ca': cat.name('ca', x.ca_id) || '', 'Mã NV': x.ma_nv || '', 'Họ tên': x.ho_ten, 'Đang dùng': yn(x.hoat_dong), 'Thứ tự': x.thu_tu, 'Kíp': cat.name('kip', x.kip_id) || '' })), SHEETS.nhan_su_ca.cols);
  add('Định biên (chỉ xem)', dinhBienRows(scope), DB_COLS);
  add('Hạng mục kiểm tra KT', (S.cat.hang_muc_kt || []).filter(mayIn).sort((a, b) => (mayOf(a.may_id)?.ma || '').localeCompare(mayOf(b.may_id)?.ma || '') || a.thu_tu - b.thu_tu).map((h) => ({
    'Nhà máy': nmName(mayOf(h.may_id)?.nha_may_id), 'Mã máy': mayOf(h.may_id)?.ma, 'Tên máy (chỉ xem)': mayOf(h.may_id)?.ten, 'Nhóm': h.nhom || '', 'Hạng mục': h.ten,
    'Kiểu nhập': KIEU_HM[h.kieu] || KIEU_HM.dat, 'Đơn vị': h.don_vi || '', 'Đang dùng': yn(h.hoat_dong), 'Thứ tự': h.thu_tu })), SHEETS.hang_muc_kt.cols);
  add('Quy cách đóng gói TP', L('Quy cách đóng gói TP', sortCat(S.cat.quy_cach_tp || [])).map((q) => Object.fromEntries(QC_COLS.map(([f, h]) => [h, f === 'hoat_dong' ? yn(q.hoat_dong) : f === 'btp_chinh' ? yn(q.btp_chinh) : q[f] ?? '']))), SHEETS.quy_cach_tp.cols);
  add('Danh sách nhập nhanh', L('Danh sách nhập nhanh', (S.cat.ds_nhap_nhanh || []).filter((d) => LOAI_DS[d.loai])).sort((a, b) => Object.keys(LOAI_DS).indexOf(a.loai) - Object.keys(LOAI_DS).indexOf(b.loai) || a.thu_tu - b.thu_tu)
    .map((d) => ({ 'Loại': LOAI_DS[d.loai], 'Nội dung': d.ten, 'Đang dùng': yn(d.hoat_dong), 'Thứ tự': d.thu_tu })), SHEETS.ds_nhap_nhanh.cols);
  add('Phân công', (S.cat.phan_cong || []).filter(inScope).map((x) => { const c = S.cat.byId.ca[x.ca_id]; const n = x.nhan_su_ca_id ? S.cat.byId.nhan_su_ca?.[x.nhan_su_ca_id] : S.cat.byId.nhan_su[x.nhan_su_id]; return {
    'Nhà máy': nmName(x.nha_may_id), 'Ca': c?.ten, 'Bộ phận của ca': cat.name('bo_phan', c?.bo_phan_id) || ALL_BP, 'Loại': x.day_chuyen_id ? 'Dây chuyền' : MAY_DON,
    'Dây chuyền / Mã máy': x.day_chuyen_id ? S.cat.byId.day_chuyen[x.day_chuyen_id]?.ten : cat.name('may', x.may_id, 'ma'), 'Mã NV': n?.ma_nv, 'Họ tên (chỉ xem)': n?.ho_ten, 'Vai trò phân công': LOAI_PC[x.vai_tro] }; }), SHEETS.phan_cong.cols);
  add('Cài đặt', S.cat.cai_dat.filter((c) => scope.includes(c.nha_may_id)).map((c) => ({ 'Nhà máy': nmName(c.nha_may_id), 'Ngưỡng dừng ngắn (phút)': c.nguong_dung_ngan, 'Cảnh báo quá hạn (giờ)': c.gio_qua_han })), SHEETS.cai_dat.cols);
  if (chonSheets && wb.SheetNames.length <= 1) return toast('Chưa chọn sheet danh mục nào để xuất', 'warning');
  XLSX.writeFile(wb, `DanhMuc_OEE_${today()}${chonSheets ? `_${wb.SheetNames.length - 1}sheet` : ''}.xlsx`);
  toast(chonSheets ? `Đã xuất ${wb.SheetNames.length - 1} sheet danh mục (không gồm PIN)` : 'Đã xuất danh mục (không gồm PIN). File này dùng làm mẫu để nhập lại.', 'success');
}

// Định biên = số nhân sự theo ca đang dùng (người "mọi ca" tính vào mọi ca) — giống tab Danh mục → Định biên
const DB_COLS = ['Nhà máy', 'Bộ phận', 'Ca', 'Giờ ca', 'Người của ca này', 'Người mọi ca', 'Định biên', 'Ghi chú'];
function dinhBienRows(scope) {
  const nsc = (S.cat.nhan_su_ca || []).filter((r) => r.hoat_dong !== false);
  const out = [];
  for (const nm of scope) {
    for (const bp of sortCat(S.cat.bo_phan.filter((b) => b.hoat_dong && b.nha_may_id === nm))) {
      const ns = nsc.filter((r) => r.nha_may_id === nm && r.bo_phan_id === bp.id);
      for (const c of sortCat(S.cat.ca.filter((x) => x.hoat_dong && x.nha_may_id === nm && (!x.bo_phan_id || x.bo_phan_id === bp.id)))) {
        const rieng = ns.filter((r) => r.ca_id === c.id).length, chung = ns.filter((r) => !r.ca_id).length;
        const cu = (S.cat.dinh_bien || []).find((d) => d.hoat_dong && d.bo_phan_id === bp.id && d.ca_id === c.id && !d.kip_id)?.so_nguoi;
        if (!ns.length && cu == null) continue;
        out.push({ 'Nhà máy': nmName(nm), 'Bộ phận': bp.ten, 'Ca': c.ten, 'Giờ ca': `${hm(c.gio_bd)}–${hm(c.gio_kt)}`, 'Người của ca này': ns.length ? rieng : '', 'Người mọi ca': ns.length ? chung : '',
          'Định biên': ns.length ? rieng + chung : cu, 'Ghi chú': ns.length ? '' : 'Khai tay cũ — chưa có nhân sự theo ca' });
      }
    }
  }
  return out;
}

// Quy cách đóng gói thành phẩm (dùng chung mọi nhà máy): [trường, tên cột]
const QC_COLS = [['ma_tp', 'Mã TP'], ['ten_tp', 'Tên thành phẩm'], ['dvt_tp', 'ĐVT TP'], ['ma_btp', 'Mã BTP (= mã sản phẩm)'], ['ten_btp', 'Tên BTP'], ['dvt_btp', 'ĐVT BTP'],
  ['sl_btp_tp', 'Số BTP trong 1 TP'], ['btp_chinh', 'BTP chính'], ['quy_cach_dong', 'Quy cách đóng'], ['ma_thung', 'Mã thùng'], ['ten_thung', 'Tên thùng'], ['sl_tp_thung', 'Số TP trong 1 thùng'],
  ['quy_cach_thung', 'Quy cách thùng'], ['ghi_chu', 'Ghi chú'], ['hoat_dong', 'Đang dùng'], ['thu_tu', 'Thứ tự']];

// ---------- NHẬP ----------
// Mỗi sheet: tên, bảng, đợt (đợt sau cần id của đợt trước), cột, và hàm dựng bản ghi từ 1 dòng.
// build(row, X) trả về { rec, old } — old = bản ghi đang có (nếu trùng khóa) — hoặc ném lỗi.
// X.find* trả về bản ghi có thật, hoặc { id: PENDING } khi bản ghi sẽ được tạo ở đợt trước (lúc xem trước).
const PENDING = '__moi__';
const PHASES = [1, 2, 3, 4, 5, 6];

const SHEETS = {
  nha_may: { sheet: 'Nhà máy', table: 'nha_may', phase: 1, cols: ['Mã', 'Tên nhà máy', 'Đang dùng', 'Thứ tự'], tongOnly: true,
    key: (r) => k(r['Mã']),
    build: (r) => {
      const ma = need(r['Mã'], 'mã nhà máy');
      return { rec: { ma, ten: need(r['Tên nhà máy'], 'tên nhà máy'), hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) },
        old: S.cat.nha_may.find((n) => k(n.ma) === k(ma)) };
    } },
  bo_phan: { sheet: 'Bộ phận', table: 'bo_phan', phase: 2, cols: ['Nhà máy', 'Bộ phận', 'Đang dùng', 'Thứ tự'],
    build: (r, X) => { const nm = X.nm(r); const ten = need(r['Bộ phận'], 'tên bộ phận');
      return { rec: { nha_may_id: nm, ten, hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) }, old: X.byName('bo_phan', nm, ten), pkey: `${nm}|${k(ten)}` }; } },
  khu_vuc: { sheet: 'Khu vực', table: 'khu_vuc', phase: 2, cols: ['Nhà máy', 'Khu vực', 'Đang dùng', 'Thứ tự'],
    build: (r, X) => { const nm = X.nm(r); const ten = need(r['Khu vực'], 'tên khu vực');
      return { rec: { nha_may_id: nm, ten, hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) }, old: X.byName('khu_vuc', nm, ten), pkey: `${nm}|${k(ten)}` }; } },
  san_pham: { sheet: 'Sản phẩm', table: 'san_pham', phase: 2, cols: ['Nhà máy', 'Mã', 'Sản phẩm', 'ĐVT', 'Loại bao bì', 'Đang dùng', 'Thứ tự'],
    build: (r, X) => { const nm = X.nm(r); const ma = need(r['Mã'], 'mã sản phẩm'); const old = X.findSp(nm, ma, true);
      // Loại bao bì: ô trống / file cũ không có cột -> giữ như cũ
      const bb = pickOf(r['Loại bao bì'], BAO_BI, 'Loại bao bì', { cu: old?.loai_bao_bi });
      return { rec: { nha_may_id: nm, ma, ten: need(r['Sản phẩm'], 'tên sản phẩm'), dvt: str(r['ĐVT']) || null, ...(bb || old ? { loai_bao_bi: bb ?? null } : {}),
        hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) }, old, pkey: `${nm}|${k(ma)}` }; } },
  // v1.17: 2 danh mục dùng chung mọi nhà máy — chỉ admin tổng nhập
  quy_cach_tp: { sheet: 'Quy cách đóng gói TP', table: 'quy_cach_tp', phase: 1, cols: QC_COLS.map(([, h]) => h), tongOnly: 'Quy cách đóng gói dùng chung mọi nhà máy',
    // v1.24: 1 thành phẩm nhiều BTP = nhiều dòng cùng Mã TP -> khóa là (Mã TP, Mã BTP)
    build: (r) => { const ma = need(r['Mã TP'], 'mã TP'); const maBtp = str(r['Mã BTP (= mã sản phẩm)']) || '';
      const old = (S.cat.quy_cach_tp || []).find((q) => k(q.ma_tp) === k(ma) && k(q.ma_btp || '') === k(maBtp)) || null;
      const rec = {};
      for (const [f, h] of QC_COLS) {
        if (f === 'btp_chinh') rec[f] = !hasCol(r, h) ? !!old?.btp_chinh : boolOf(r[h], false);   // file cũ thiếu cột: giữ như cũ
        else if (f === 'hoat_dong') rec[f] = boolOf(r[h]);
        else if (f === 'thu_tu') rec[f] = numOf(r[h], h, { def: 0 });
        else if (f === 'sl_btp_tp') { rec[f] = numOf(r[h], h, { req: true }); if (rec[f] <= 0) throw new Error(`${h} phải lớn hơn 0`); }
        else if (f === 'sl_tp_thung') rec[f] = numOf(r[h], h);
        else rec[f] = str(r[h]) || null;
      }
      rec.ma_tp = ma; rec.ten_tp = need(r['Tên thành phẩm'], 'tên thành phẩm');
      return { rec, old, pkey: `${k(ma)}|${k(maBtp)}` }; } },
  ds_nhap_nhanh: { sheet: 'Danh sách nhập nhanh', table: 'ds_nhap_nhanh', phase: 1, cols: ['Loại', 'Nội dung', 'Đang dùng', 'Thứ tự'], tongOnly: 'Danh sách nhập nhanh dùng chung mọi nhà máy',
    build: (r) => { const loai = pickOf(need(r['Loại'], 'loại'), LOAI_DS, 'Loại'); const ten = need(r['Nội dung'], 'nội dung');
      return { rec: { nha_may_id: null, loai, ten, hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) },
        old: (S.cat.ds_nhap_nhanh || []).find((d) => d.loai === loai && k(d.ten) === k(ten)) || null, pkey: `${loai}|${k(ten)}` }; } },
  ly_do_ke_hoach: { sheet: 'Lý do dừng KH', table: 'ly_do_ke_hoach', phase: 2, cols: ['Nhà máy', 'Lý do', 'Đang dùng', 'Thứ tự'],
    build: (r, X) => { const nm = X.nm(r); const ten = need(r['Lý do'], 'lý do');
      return { rec: { nha_may_id: nm, ten, hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) }, old: X.byName('ly_do_ke_hoach', nm, ten), pkey: `${nm}|${k(ten)}` }; } },
  cai_dat: { sheet: 'Cài đặt', table: 'cai_dat', phase: 2, cols: ['Nhà máy', 'Ngưỡng dừng ngắn (phút)', 'Cảnh báo quá hạn (giờ)'], pk: 'nha_may_id',
    build: (r, X) => { const nm = X.nm(r);
      return { rec: { nha_may_id: nm, nguong_dung_ngan: numOf(r['Ngưỡng dừng ngắn (phút)'], 'Ngưỡng dừng ngắn', { def: 5 }), gio_qua_han: numOf(r['Cảnh báo quá hạn (giờ)'], 'Cảnh báo quá hạn', { def: 4 }) },
        old: S.cat.cai_dat.find((c) => c.nha_may_id === nm), pkey: nm }; } },
  may: { sheet: 'Máy', table: 'may', phase: 3, cols: ['Nhà máy', 'Mã máy', 'Tên máy', 'Khu vực', 'Bộ phận', 'Dây chuyền (chỉ xem)', 'OEE mục tiêu (%)', 'Ngưỡng xanh (%)', 'Ngưỡng vàng (%)', 'Đang dùng', 'Thứ tự', 'Cách tính'],
    build: (r, X) => { const nm = X.nm(r); const ma = need(r['Mã máy'], 'mã máy');
      const bp = X.byName('bo_phan', nm, need(r['Bộ phận'], 'bộ phận'), 'bộ phận');
      const kv = str(r['Khu vực']) ? X.byName('khu_vuc', nm, r['Khu vực'], 'khu vực') : null;
      return { rec: { nha_may_id: nm, ma, ten: need(r['Tên máy'], 'tên máy'), bo_phan_id: bp.id, khu_vuc_id: kv?.id || null,
        oee_muc_tieu: numOf(r['OEE mục tiêu (%)'], 'OEE mục tiêu', { def: 85 }), nguong_xanh: numOf(r['Ngưỡng xanh (%)'], 'Ngưỡng xanh', { def: 85 }), nguong_vang: numOf(r['Ngưỡng vàng (%)'], 'Ngưỡng vàng', { def: 60 }),
        hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }), cach_tinh: ctOf(r['Cách tính'], X.findMay(nm, ma, true)?.cach_tinh) },
        old: X.findMay(nm, ma, true), pkey: `${nm}|${k(ma)}` }; } },
  ca: { sheet: 'Ca làm việc', table: 'ca', phase: 3, cols: ['Nhà máy', 'Bộ phận', 'Ca', 'Giờ bắt đầu', 'Giờ kết thúc', 'Nghỉ (phút)', 'Đang dùng', 'Thứ tự'],
    build: (r, X) => { const nm = X.nm(r); const ten = need(r['Ca'], 'tên ca');
      const bp = str(r['Bộ phận']) && k(r['Bộ phận']) !== k(ALL_BP) ? X.byName('bo_phan', nm, r['Bộ phận'], 'bộ phận') : null;
      return { rec: { nha_may_id: nm, bo_phan_id: bp?.id || null, ten, gio_bd: timeOf(need(r['Giờ bắt đầu'], 'giờ bắt đầu')), gio_kt: timeOf(need(r['Giờ kết thúc'], 'giờ kết thúc')),
        nghi_phut: numOf(r['Nghỉ (phút)'], 'Nghỉ', { def: 0 }), hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) },
        old: X.findCa(nm, r['Bộ phận'], ten, true), pkey: `${nm}|${k(bp?.ten || '')}|${k(ten)}` }; } },
  // v1.17: thêm cột Ca (ca_id) -> chuyển sang đợt 4 (sau Ca làm việc); Phân công sang đợt 5
  // v1.18: thêm cột Kíp + Dùng chung cả kíp -> đợt 5 (sau Kíp); Phân công sang đợt 6
  nhan_su: { sheet: 'Nhân sự', table: 'nhan_su', phase: 5, cols: ['Nhà máy', 'Bộ phận', 'Mã NV', 'Họ tên', 'Vai trò', 'Ca', 'Kíp', 'Dùng chung cả kíp', 'Đã cấp tài khoản (chỉ xem)', 'Đang hoạt động'],
    build: (r, X) => {
      const ma = need(r['Mã NV'], 'mã NV');
      const nm = k(r['Nhà máy']) === k(ALL_NM) || !str(r['Nhà máy']) ? (can.adminTong() ? null : X.nm({ 'Nhà máy': '' })) : X.nm(r);
      const vt = Object.keys(VAI_TRO).find((x) => k(VAI_TRO[x]) === k(r['Vai trò']) || x === str(r['Vai trò']));
      if (!vt) throw new Error(`Vai trò "${r['Vai trò']}" không có (${Object.values(VAI_TRO).join(', ')})`);
      const bp = str(r['Bộ phận']) ? (nm ? X.byName('bo_phan', nm, r['Bộ phận'], 'bộ phận') : null) : null;
      const old = S.cat.nhan_su.find((n) => k(n.ma_nv) === k(ma));
      // Ca: file cũ không có cột -> giữ như cũ; ô trống = mọi ca
      const caId = !hasCol(r, 'Ca') ? old?.ca_id ?? null : str(r['Ca']) && nm ? X.findCaBp(nm, r['Bộ phận'], r['Ca']).id : null;
      // Kíp / Dùng chung: file cũ không có cột -> giữ như cũ
      const kipId = !hasCol(r, 'Kíp') ? old?.kip_id ?? null : str(r['Kíp']) && nm ? X.byName('kip', nm, r['Kíp'], 'kíp').id : null;
      const dungChung = !hasCol(r, 'Dùng chung cả kíp') ? !!old?.dung_chung : boolOf(r['Dùng chung cả kíp'], false);
      if (old && !can.adminTong() && old.nha_may_id !== S.nm) throw new Error(`Mã NV ${ma} đã thuộc nhà máy khác`);
      if (old?.id === S.profile.id && (vt !== 'admin' || !boolOf(r['Đang hoạt động']))) throw new Error('Không tự đổi vai trò / ngưng tài khoản admin đang đăng nhập');
      return { rec: { ma_nv: ma, ho_ten: need(r['Họ tên'], 'họ tên'), vai_tro: vt, nha_may_id: nm, bo_phan_id: bp?.id || null, ca_id: caId, kip_id: kipId, dung_chung: dungChung, hoat_dong: boolOf(r['Đang hoạt động']) }, old, pkey: k(ma) };
    } },
  // v1.4: bỏ dây chuyền tổng — file cũ còn cột "Thuộc dây chuyền tổng" / sheet "Dây chuyền tổng" thì app bỏ qua
  day_chuyen: { sheet: 'Dây chuyền', table: 'day_chuyen', phase: 3, cols: ['Nhà máy', 'Mã dây chuyền', 'Dây chuyền', 'Số máy (chỉ xem)', 'Đang dùng', 'Thứ tự'],
    build: (r, X) => { const nm = X.nm(r); const ten = need(r['Dây chuyền'], 'tên dây chuyền');
      // v1.37: mã dây chuyền — chỉ ghi khi file có cột này và đã chạy SQL 1.37; khớp theo mã trước, rồi theo tên
      const ma = hasCol(r, 'Mã dây chuyền') && (!S.cat.day_chuyen.length || S.cat.day_chuyen.some((l) => 'ma' in l)) ? str(r['Mã dây chuyền']) : '';
      const theoMa = ma && nm !== PENDING ? S.cat.day_chuyen.find((l) => l.nha_may_id === nm && l.ma && k(l.ma) === k(ma)) : null;
      return { rec: { nha_may_id: nm, ten, hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }), ...(ma ? { ma } : {}) },
        old: theoMa || X.findLine(nm, ten, true), pkey: `${nm}|${k(ten)}` }; } },
  ma_loi: { sheet: 'Mã lỗi', table: 'ma_loi', phase: 4, cols: ['Nhà máy', 'Mã máy', 'Tên máy (chỉ xem)', 'Mã lỗi', 'Tên lỗi', 'Nhóm 6 tổn thất', 'Loại lỗi', 'Mức độ xử lý', 'Đang dùng', 'Thứ tự'],
    build: (r, X) => { const nm = X.nm(r); const m = X.findMay(nm, need(r['Mã máy'], 'mã máy')); const ma = need(r['Mã lỗi'], 'mã lỗi');
      const g = parseInt(str(r['Nhóm 6 tổn thất']), 10);
      if (!(g >= 1 && g <= 6)) throw new Error(`Nhóm 6 tổn thất "${r['Nhóm 6 tổn thất']}" phải bắt đầu bằng số 1–6`);
      const loai = LOAI_LOI.find((x) => k(x) === k(r['Loại lỗi']));
      if (!loai) throw new Error(`Loại lỗi "${r['Loại lỗi']}" không có (${LOAI_LOI.join(', ')})`);
      const ten = need(r['Tên lỗi'], 'tên lỗi');
      // Mức độ xử lý: để trống hoặc file cũ không có cột này -> mặc định phải dừng máy chỉnh ngay
      const mdTxt = str(r['Mức độ xử lý']);
      const md = !mdTxt ? 'dung_ngay' : (Object.keys(MUC_DO).find((x) => k(MUC_DO[x].label) === k(mdTxt) || k(MUC_DO[x].ngan) === k(mdTxt) || k(x) === k(mdTxt)));
      if (!md) throw new Error(`Mức độ xử lý "${mdTxt}" không có (${Object.values(MUC_DO).map((x) => x.label).join(', ')})`);
      // Khớp theo mã lỗi; nếu máy có nhiều mã trùng nhau (bộ mã tạm chép từ máy khác) thì khớp thêm theo tên lỗi
      const cand = m.id === PENDING ? [] : S.cat.ma_loi.filter((l) => l.may_id === m.id && k(l.ma) === k(ma));
      const old = cand.length > 1 ? cand.find((l) => k(l.ten) === k(ten)) || null : cand[0] || null;
      return { rec: { may_id: m.id, ma, ten, nhom_ton_that: g, loai_loi: loai, muc_do: md, hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) },
        old, pkey: `${k(r['Mã máy'])}|${k(ma)}|${k(ten)}` }; } },
  // v1.4: lỗi sản phẩm theo sản phẩm — khớp theo sản phẩm + tên lỗi
  // v1.17: khớp theo sản phẩm + giai đoạn + tên lỗi (cùng 1 tên lỗi có thể nằm ở 2 giai đoạn). File cũ không có cột Giai đoạn: khớp sản phẩm + tên như trước.
  loi_san_pham: { sheet: 'Lỗi sản phẩm', table: 'loi_san_pham', phase: 3, cols: ['Nhà máy', 'Mã sản phẩm', 'Sản phẩm (chỉ xem)', 'Giai đoạn', 'Nhóm', 'Mã lỗi', 'Tên lỗi', 'Đang dùng', 'Thứ tự'],
    build: (r, X) => { const nm = X.nm(r); const sp = X.findSp(nm, need(r['Mã sản phẩm'], 'mã sản phẩm')); const ten = need(r['Tên lỗi'], 'tên lỗi');
      const coGd = hasCol(r, 'Giai đoạn') && str(r['Giai đoạn']);
      const gd = coGd ? gdOf(r['Giai đoạn']) : null;
      const cand = sp.id === PENDING ? [] : (S.cat.loi_san_pham || []).filter((l) => l.san_pham_id === sp.id && k(l.ten) === k(ten));
      // File cũ: tên lỗi trùng ở nhiều giai đoạn thì ghép lần lượt từng dòng với từng lỗi đang có (theo thứ tự)
      const old = (coGd ? cand.find((l) => (l.giai_doan || 'san_xuat') === gd) : cand.find((l) => !X.used.has(l.id))) || null;
      if (old && !coGd) X.used.add(old.id);
      return { rec: { san_pham_id: sp.id, giai_doan: gd || old?.giai_doan || 'san_xuat',
        nhom: hasCol(r, 'Nhóm') ? str(r['Nhóm']) || null : old?.nhom ?? null, ma: str(r['Mã lỗi']) || null, ten, hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) },
        old, pkey: !coGd && old ? `id|${old.id}` : `${k(r['Mã sản phẩm'])}|${gd || ''}|${k(ten)}` }; } },
  // v1.17: Kíp (nhà máy + tên), thuộc 1 ca
  kip: { sheet: 'Kíp', table: 'kip', phase: 4, cols: ['Nhà máy', 'Kíp', 'Ca', 'Bộ phận của ca', 'Đang dùng', 'Thứ tự'],
    build: (r, X) => { const nm = X.nm(r); const ten = need(r['Kíp'], 'tên kíp');
      const c = str(r['Ca']) ? X.findCa(nm, r['Bộ phận của ca'], r['Ca']) : null;
      const old = nm === PENDING ? null : (S.cat.kip || []).find((x) => x.nha_may_id === nm && k(x.ten) === k(ten)) || null;
      return { rec: { nha_may_id: nm, ten, ca_id: c?.id || null, hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) }, old, pkey: `${nm}|${k(ten)}` }; } },
  // v1.17: Nhân sự theo ca (công nhân, không cần tài khoản). Khớp theo Mã NV trong nhà máy; dòng không có mã thì theo Họ tên + Bộ phận.
  nhan_su_ca: { sheet: 'Nhân sự theo ca', table: 'nhan_su_ca', phase: 4, cols: ['Nhà máy', 'Bộ phận', 'Ca', 'Mã NV', 'Họ tên', 'Đang dùng', 'Thứ tự', 'Kíp'],
    build: (r, X) => { const nm = X.nm(r); const bp = X.byName('bo_phan', nm, need(r['Bộ phận'], 'bộ phận'), 'bộ phận');
      const c = str(r['Ca']) ? X.findCaBp(nm, r['Bộ phận'], r['Ca']) : null;
      const ma = str(r['Mã NV']); const ten = need(r['Họ tên'], 'họ tên');
      const all = nm === PENDING ? [] : (S.cat.nhan_su_ca || []).filter((x) => x.nha_may_id === nm);
      const old = (ma ? all.find((x) => k(x.ma_nv) === k(ma)) : all.find((x) => !str(x.ma_nv) && k(x.ho_ten) === k(ten) && x.bo_phan_id === bp.id)) || null;
      // v1.25: cột Kíp (file cũ không có cột thì giữ kíp hiện có)
      const kipId = !hasCol(r, 'Kíp') ? old?.kip_id ?? null : str(r['Kíp']) ? X.byName('kip', nm, r['Kíp'], 'kíp').id : null;
      return { rec: { nha_may_id: nm, bo_phan_id: bp.id, ca_id: c?.id || null, kip_id: kipId, ma_nv: ma || null, ho_ten: ten, hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) },
        old, pkey: ma ? `${nm}|ma|${k(ma)}` : `${nm}|ten|${k(r['Bộ phận'])}|${k(ten)}` }; } },
  // v1.17: Hạng mục kiểm tra của máy Kỹ thuật — khớp theo máy + nhóm + hạng mục
  hang_muc_kt: { sheet: 'Hạng mục kiểm tra KT', table: 'hang_muc_kt', phase: 4, cols: ['Nhà máy', 'Mã máy', 'Tên máy (chỉ xem)', 'Nhóm', 'Hạng mục', 'Kiểu nhập', 'Đơn vị', 'Đang dùng', 'Thứ tự'],
    build: (r, X) => { const nm = X.nm(r); const m = X.findMay(nm, need(r['Mã máy'], 'mã máy')); const ten = need(r['Hạng mục'], 'hạng mục'); const nhom = str(r['Nhóm']) || null;
      const kieu = str(r['Kiểu nhập']) && /\bso\b/.test(k(r['Kiểu nhập'])) && !k(r['Kiểu nhập']).includes('dat') ? 'so' : pickOf(r['Kiểu nhập'], KIEU_HM, 'Kiểu nhập', { def: 'dat' });
      const old = m.id === PENDING ? null : (S.cat.hang_muc_kt || []).find((h) => h.may_id === m.id && k(h.nhom) === k(nhom) && k(h.ten) === k(ten)) || null;
      return { rec: { may_id: m.id, nhom, ten, kieu, don_vi: str(r['Đơn vị']) || null, hoat_dong: boolOf(r['Đang dùng']), thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }) },
        old, pkey: `${k(r['Mã máy'])}|${k(nhom)}|${k(ten)}` }; } },
  day_chuyen_may: { sheet: 'Dây chuyền - Máy', table: 'day_chuyen_may', phase: 4, cols: ['Nhà máy', 'Dây chuyền', 'Thứ tự', 'Mã máy', 'Tên máy (chỉ xem)', 'Máy cuối chuyền'],
    build: (r, X) => { const nm = X.nm(r); const l = X.findLine(nm, need(r['Dây chuyền'], 'dây chuyền')); const m = X.findMay(nm, need(r['Mã máy'], 'mã máy'));
      return { rec: { day_chuyen_id: l.id, may_id: m.id, thu_tu: numOf(r['Thứ tự'], 'Thứ tự', { def: 0 }), la_may_cuoi: boolOf(r['Máy cuối chuyền'], false) },
        old: l.id === PENDING || m.id === PENDING ? null : S.cat.day_chuyen_may.find((x) => x.day_chuyen_id === l.id && x.may_id === m.id), pkey: `${k(r['Dây chuyền'])}|${k(r['Mã máy'])}` }; } },
  toc_do: { sheet: 'SP & tốc độ theo máy', table: 'toc_do', phase: 4, cols: ['Nhà máy', 'Mã máy', 'Tên máy (chỉ xem)', 'Mã sản phẩm', 'Sản phẩm (chỉ xem)', 'Tốc độ (sp/phút)', 'Phút / mẻ (máy theo mẻ)'],
    speed: { col: 'may_id', assign: 'may_san_pham' },
    build: (r, X) => { const nm = X.nm(r); const m = X.findMay(nm, need(r['Mã máy'], 'mã máy')); const p = X.findSp(nm, need(r['Mã sản phẩm'], 'mã sản phẩm'));
      const pm = numOf(r['Phút / mẻ (máy theo mẻ)'], 'Phút / mẻ'); if (pm != null && pm <= 0) throw new Error('Phút / mẻ phải lớn hơn 0');
      const v = pm != null ? 1 / pm : numOf(r['Tốc độ (sp/phút)'], 'Tốc độ'); if (v != null && v <= 0) throw new Error('Tốc độ phải lớn hơn 0');
      return speedRec('may_id', 'may_san_pham', 'toc_do', m.id, p.id, v); } },
  toc_do_day_chuyen: { sheet: 'SP & tốc độ theo chuyền', table: 'toc_do_day_chuyen', phase: 4, cols: ['Nhà máy', 'Dây chuyền', 'Mã sản phẩm', 'Sản phẩm (chỉ xem)', 'Tốc độ (sp/phút)'],
    speed: { col: 'day_chuyen_id', assign: 'day_chuyen_san_pham' },
    build: (r, X) => { const nm = X.nm(r); const l = X.findLine(nm, need(r['Dây chuyền'], 'dây chuyền')); const p = X.findSp(nm, need(r['Mã sản phẩm'], 'mã sản phẩm'));
      const v = numOf(r['Tốc độ (sp/phút)'], 'Tốc độ'); if (v != null && v <= 0) throw new Error('Tốc độ phải lớn hơn 0');
      return speedRec('day_chuyen_id', 'day_chuyen_san_pham', 'toc_do_day_chuyen', l.id, p.id, v); } },
  phan_cong: { sheet: 'Phân công', table: 'phan_cong', phase: 6, cols: ['Nhà máy', 'Ca', 'Bộ phận của ca', 'Loại', 'Dây chuyền / Mã máy', 'Mã NV', 'Họ tên (chỉ xem)', 'Vai trò phân công'],
    build: (r, X) => { const nm = X.nm(r);
      const c = X.findCa(nm, r['Bộ phận của ca'], need(r['Ca'], 'ca'));
      const isLine = k(r['Loại']) === k('Dây chuyền');
      if (!isLine && k(r['Loại']) !== k(MAY_DON)) throw new Error('Cột Loại ghi "Dây chuyền" hoặc "Máy đơn"');
      const t = isLine ? X.findLine(nm, need(r['Dây chuyền / Mã máy'], 'dây chuyền')) : X.findMay(nm, need(r['Dây chuyền / Mã máy'], 'mã máy'));
      const ma = need(r['Mã NV'], 'mã NV');
      const vt = Object.keys(LOAI_PC).find((x) => k(LOAI_PC[x]) === k(r['Vai trò phân công']));
      if (!vt) throw new Error(`Vai trò phân công ghi ${Object.values(LOAI_PC).map((x) => `"${x}"`).join(', ')}`);
      // Vận hành: ưu tiên danh sách Nhân sự theo ca; không thấy thì dùng tài khoản (phân công cũ)
      const nc = vt === 'van_hanh' ? X.findNsCa(nm, ma) : null;
      const n = nc || X.findNs(ma);
      const rec = { nha_may_id: nm, ca_id: c.id, day_chuyen_id: isLine ? t.id : null, may_id: isLine ? null : t.id, nhan_su_id: nc ? null : n.id, nhan_su_ca_id: nc ? nc.id : null, vai_tro: vt };
      const old = [c.id, t.id, n.id].includes(PENDING) ? null : (S.cat.phan_cong || []).find((x) => x.ca_id === c.id && (x.day_chuyen_id || x.may_id) === t.id && (nc ? x.nhan_su_ca_id === nc.id : x.nhan_su_id === n.id) && x.vai_tro === vt);
      return { rec: old ? { ...rec, thu_tu: old.thu_tu } : rec, old, pkey: `${k(r['Ca'])}|${k(r['Dây chuyền / Mã máy'])}|${k(r['Mã NV'])}|${vt}` }; } },
};

function speedRec(col, assignT, speedT, tid, pid, v) {
  const pend = tid === PENDING || pid === PENDING;
  const a = pend ? null : S.cat[assignT].find((x) => x[col] === tid && x.san_pham_id === pid);
  const o = pend ? null : S.cat[speedT].find((x) => x[col] === tid && x.san_pham_id === pid);
  // "old" giả lập để so sánh: đã gán + tốc độ hiện có
  const old = a || o ? { id: o?.id || a?.id, [col]: tid, san_pham_id: pid, sp_phut: o?.sp_phut ?? null } : null;
  return { rec: { [col]: tid, san_pham_id: pid, sp_phut: v }, old, pkey: `${tid}|${pid}`, speed: true };
}

/** Bộ tra cứu: trong lúc xem trước, bản ghi sẽ được tạo ở đợt trước được coi là có (id = PENDING) */
function makeX(pending) {
  const has = (t, key) => pending[t]?.has(key);
  const nmScope = () => (can.adminTong() ? null : S.nm);
  const X = {
    used: new Set(), // id lỗi sản phẩm đã ghép (file cũ không có cột Giai đoạn)
    nm: (r) => {
      const v = str(r['Nhà máy']);
      if (!v) { if (!can.adminTong()) return S.nm; throw new Error('Thiếu cột Nhà máy'); }
      const n = S.cat.nha_may.find((x) => k(x.ten) === k(v) || k(x.ma) === k(v));
      if (n) { if (nmScope() && n.id !== nmScope()) throw new Error(`Không được sửa danh mục của nhà máy "${v}"`); return n.id; }
      if (can.adminTong() && [...(pending.nha_may_ten || [])].includes(k(v))) return PENDING;
      throw new Error(`Không có nhà máy "${v}"`);
    },
    byName: (t, nm, name, label) => {
      const found = nm === PENDING ? null : (S.cat[t] || []).find((x) => x.nha_may_id === nm && k(x.ten) === k(name));
      if (found) return found;
      if (has(t, `${nm}|${k(name)}`) || nm === PENDING) return { id: PENDING };
      if (label) throw new Error(`Không có ${label} "${name}"`);
      return null;
    },
    findMay: (nm, ma, soft) => {
      const m = nm === PENDING ? null : S.cat.may.find((x) => x.nha_may_id === nm && k(x.ma) === k(ma));
      if (m || soft) return m || null;
      if (has('may', `${nm}|${k(ma)}`) || nm === PENDING) return { id: PENDING };
      throw new Error(`Không có máy "${ma}"`);
    },
    findSp: (nm, ma, soft) => {
      const p = nm === PENDING ? null : S.cat.san_pham.find((x) => x.nha_may_id === nm && k(x.ma) === k(ma));
      if (p || soft) return p || null;
      if (has('san_pham', `${nm}|${k(ma)}`) || nm === PENDING) return { id: PENDING };
      throw new Error(`Không có sản phẩm mã "${ma}"`);
    },
    findLine: (nm, ten, soft) => {
      const l = nm === PENDING ? null : S.cat.day_chuyen.find((x) => x.nha_may_id === nm && k(x.ten) === k(ten));
      if (l || soft) return l || null;
      if (has('day_chuyen', `${nm}|${k(ten)}`) || nm === PENDING) return { id: PENDING };
      throw new Error(`Không có dây chuyền "${ten}"`);
    },
    findCa: (nm, bpName, ten, soft) => {
      const bpAll = !str(bpName) || k(bpName) === k(ALL_BP);
      const list = nm === PENDING ? [] : S.cat.ca.filter((x) => x.nha_may_id === nm && k(x.ten) === k(ten));
      const c = list.find((x) => (bpAll ? !x.bo_phan_id : k(cat.name('bo_phan', x.bo_phan_id)) === k(bpName))) || (bpAll && list.length === 1 ? list[0] : null);
      if (c || soft) return c || null;
      if (has('ca', `${nm}|${bpAll ? '' : k(bpName)}|${k(ten)}`) || nm === PENDING) return { id: PENDING };
      throw new Error(`Không có ca "${ten}"${bpAll ? '' : ` của bộ phận ${bpName}`}`);
    },
    // Ca theo tên, ưu tiên ca của đúng bộ phận, rồi ca chung (không gắn bộ phận); tên ca chỉ có 1 thì lấy luôn
    findCaBp: (nm, bpName, ten) => {
      const list = nm === PENDING ? [] : S.cat.ca.filter((x) => x.nha_may_id === nm && k(x.ten) === k(ten));
      const c = list.length === 1 ? list[0] : list.find((x) => x.bo_phan_id && k(cat.name('bo_phan', x.bo_phan_id)) === k(bpName)) || list.find((x) => !x.bo_phan_id);
      if (c) return c;
      if (nm === PENDING || [...(pending.ca || [])].some((x) => x.startsWith(`${nm}|`) && x.endsWith(`|${k(ten)}`))) return { id: PENDING };
      throw new Error(list.length ? `Ca "${ten}" có ở nhiều bộ phận nhưng không có ca của bộ phận "${bpName}"` : `Không có ca "${ten}"`);
    },
    // v1.25: Người vận hành phân công theo Nhân sự theo ca (khớp Mã NV trong nhà máy)
    findNsCa: (nm, ma) => {
      const n = nm === PENDING ? null : (S.cat.nhan_su_ca || []).find((x) => x.nha_may_id === nm && x.ma_nv && k(x.ma_nv) === k(ma));
      if (n) return n;
      if (nm === PENDING || has('nhan_su_ca', `${nm}|ma|${k(ma)}`)) return { id: PENDING };
      return null;
    },
    findNs: (ma) => {
      const n = S.cat.nhan_su.find((x) => k(x.ma_nv) === k(ma));
      if (n) return n;
      if (has('nhan_su', k(ma))) return { id: PENDING };
      throw new Error(`Không có nhân sự mã "${ma}"`);
    },
  };
  return X;
}

const same = (a, b) => {
  if ((a == null || a === '') && (b == null || b === '')) return true;
  if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b);
  if (typeof a === 'boolean' || typeof b === 'boolean') return !!a === !!b;
  if (/^\d{2}:\d{2}/.test(String(a)) && /^\d{2}:\d{2}/.test(String(b))) return String(a).slice(0, 5) === String(b).slice(0, 5);
  return String(a) === String(b);
};
const changedFields = (rec, old) => Object.keys(rec).filter((f) => !same(rec[f], old[f]));

/** Đọc file, kiểm tra từng dòng. dry = true: xem trước (chưa ghi). Trả về kế hoạch theo sheet. */
function plan(wb, phases, pending = {}, only = null) {
  const X = makeX(pending);
  const out = [];
  // Theo thứ tự đợt: lúc xem trước, sheet sau tra được bản ghi sẽ tạo ở sheet trước
  for (const spec of Object.values(SHEETS).sort((x, y) => x.phase - y.phase)) {
    if (!phases.includes(spec.phase)) continue;
    const ws = wb.Sheets[spec.sheet];
    const res = { spec, add: [], upd: [], same: 0, errors: [], present: !!ws };
    out.push(res);
    if (!ws) continue;
    if (only && !only.has(spec.sheet)) continue;   // v1.37: mục không tích thì bỏ qua
    if (spec.tongOnly && !can.adminTong()) { res.skipped = typeof spec.tongOnly === 'string' ? `${spec.tongOnly}: chỉ admin tổng được sửa — bỏ qua sheet này` : 'Chỉ admin tổng được sửa danh sách nhà máy — bỏ qua sheet này'; continue; }
    const rows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: true });
    const seen = new Set();
    rows.forEach((r, i) => {
      const line = i + 2;
      if (Object.values(r).every((v) => str(v) === '')) return;
      try {
        const { rec, old, pkey, speed } = spec.build(r, X);
        const key = pkey ?? spec.key?.(r);
        if (key != null) { if (seen.has(key)) throw new Error('Trùng với một dòng phía trên trong cùng sheet'); seen.add(key); }
        if (!old) {
          res.add.push({ line, rec });
          if (key != null) { (pending[spec.table] ||= new Set()).add(key); }
          if (spec.table === 'nha_may') (pending.nha_may_ten ||= new Set()).add(k(rec.ten));
        } else {
          const diff = changedFields(rec, old);
          if (diff.length) res.upd.push({ line, rec: speed ? rec : { ...rec, [spec.pk || 'id']: old[spec.pk || 'id'] }, diff });
          else res.same++;
        }
      } catch (e) { res.errors.push(`Dòng ${line}: ${e.message}`); }
    });
    // Mỗi dây chuyền chỉ 1 máy cuối / mỗi dây chuyền tổng chỉ 1 công đoạn cuối
    if (spec.table === 'day_chuyen_may') checkOneFlag(rows, 'Dây chuyền', 'Máy cuối chuyền', 'máy cuối chuyền', res);
    if (spec.table === 'day_chuyen') checkOneFlag(rows, 'Thuộc dây chuyền tổng', 'Công đoạn cuối', 'công đoạn cuối', res);
  }
  return out;
}

function checkOneFlag(rows, groupCol, flagCol, label, res) {
  const cnt = {};
  for (const r of rows) { try { if (str(r[groupCol]) && boolOf(r[flagCol], false)) cnt[k(r[groupCol])] = (cnt[k(r[groupCol])] || 0) + 1; } catch { /* lỗi đã báo ở trên */ } }
  for (const [g, n] of Object.entries(cnt)) if (n > 1) res.errors.push(`"${g}": có ${n} dòng đánh dấu ${label} — chỉ được 1`);
}

const chunk = (arr, n = 500) => { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; };

async function writePlan(list) {
  let n = 0;
  for (const res of list) {
    const { spec } = res;
    if (res.skipped) continue;
    if (spec.speed) {
      const { col, assign } = spec.speed;
      const recs = [...res.add, ...res.upd].map((x) => x.rec);
      for (const c of chunk(recs.map((r) => ({ [col]: r[col], san_pham_id: r.san_pham_id })))) {
        const { error } = await sb.from(assign).upsert(c, { onConflict: `${col},san_pham_id`, ignoreDuplicates: true }); if (error) throw error;
      }
      const sp = recs.filter((r) => r.sp_phut > 0);
      for (const c of chunk(sp)) { const { error } = await sb.from(spec.table).upsert(c, { onConflict: `${col},san_pham_id` }); if (error) throw error; }
      n += recs.length;
      continue;
    }
    for (const c of chunk(res.add.map((x) => x.rec))) { const { error } = await sb.from(spec.table).insert(c); if (error) throw error; }
    for (const c of chunk(res.upd.map((x) => x.rec))) { const { error } = await sb.from(spec.table).upsert(c, spec.pk ? { onConflict: spec.pk } : undefined); if (error) throw error; }
    n += res.add.length + res.upd.length;
    if (spec.table === 'nha_may' && res.add.length) {
      await loadCatalog(true);
      const ids = S.cat.nha_may.filter((x) => res.add.some((a) => a.rec.ma === x.ma)).map((x) => ({ nha_may_id: x.id }));
      if (ids.length) await sb.from('cai_dat').upsert(ids, { onConflict: 'nha_may_id', ignoreDuplicates: true });
    }
  }
  return n;
}

// v1.37: nhóm mục để chọn khi xuất Excel: [tên hiện, các sheet]
const NHOM_XUAT = [['Máy', ['Máy']], ['Dây chuyền', ['Dây chuyền', 'Dây chuyền - Máy']], ['Sản phẩm (bán thành phẩm)', ['Sản phẩm']], ['Thành phẩm + quy cách', ['Quy cách đóng gói TP']],
  ['Lỗi sản phẩm', ['Lỗi sản phẩm']], ['Mã lỗi', ['Mã lỗi']], ['Tốc độ định mức', ['SP & tốc độ theo máy', 'SP & tốc độ theo chuyền']], ['Kíp & ca làm việc', ['Kíp', 'Ca làm việc']],
  ['Nhân sự theo ca', ['Nhân sự theo ca']], ['Nhân sự (tài khoản)', ['Nhân sự']], ['Phân công', ['Phân công']], ['Định biên (chỉ xem)', ['Định biên (chỉ xem)']],
  ['Hạng mục kiểm tra KT', ['Hạng mục kiểm tra KT']], ['Danh sách nhập nhanh', ['Danh sách nhập nhanh']], ['Lý do dừng có kế hoạch', ['Lý do dừng KH']],
  ['Bộ phận', ['Bộ phận']], ['Khu vực', ['Khu vực']], ['Nhà máy', ['Nhà máy']], ['Cài đặt', ['Cài đặt']]];

/** Hộp "Xuất Excel danh mục": chọn nhà máy (admin tổng) + tích các mục cần xuất */
export function chonXuat({ nm = '' } = {}) {
  const chon = new Set();
  let nmChon = nm;
  const body = el(`<div class="nn-stack" style="padding:0"><div class="form-grid" data-nm></div><div class="t-h3">Chọn mục cần xuất</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px 16px">${NHOM_XUAT.map(([t], i) => `<label class="nn-row" style="padding:0;gap:8px"><input type="checkbox" data-i="${i}" style="width:20px;height:20px;flex:none"> ${esc(t)}</label>`).join('')}</div>
    <div class="nn-row" style="padding:0;gap:8px"><button class="nn-btn nn-btn-ghost nn-btn-sm" data-all>Chọn tất cả</button><button class="nn-btn nn-btn-ghost nn-btn-sm" data-none>Bỏ chọn</button></div></div>`);
  if (can.adminTong()) $('[data-nm]', body).append(selectField({ label: 'Nhà máy', size: 'md', placeholder: 'Tất cả nhà máy', value: nmChon, options: S.cat.nha_may.map((n) => ({ value: n.id, label: n.ten })), onChange: (v) => { nmChon = v || ''; } }));
  const ok = el(`<button class="nn-btn nn-btn-primary nn-btn-lg" disabled>${icon('download', 18)}<span>Xuất</span></button>`);
  openSheet({ title: 'Xuất Excel danh mục', body, foot: [ok], wide: true });
  const ve = () => { ok.disabled = !chon.size; ok.querySelector('span').textContent = chon.size ? `Xuất ${chon.size} mục` : 'Xuất'; };
  const dat = (on) => { body.querySelectorAll('[data-i]').forEach((x) => { x.checked = on; on ? chon.add(+x.dataset.i) : chon.delete(+x.dataset.i); }); ve(); };
  body.addEventListener('change', (e) => { if (e.target.dataset.i == null) return; e.target.checked ? chon.add(+e.target.dataset.i) : chon.delete(+e.target.dataset.i); ve(); });
  body.addEventListener('click', (e) => { if (e.target.closest('[data-all]')) dat(true); if (e.target.closest('[data-none]')) dat(false); });
  ok.onclick = () => exportCatalog({ sheets: new Set([...chon].flatMap((i) => NHOM_XUAT[i][1])), nm: nmChon });
}

/** Mở hộp chọn file → xem trước → xác nhận PIN → nhập. done(): làm mới màn hình sau khi nhập. */
export function importCatalog(done, { chi } = {}) {
  if (!window.XLSX) return toast('Chưa tải được thư viện Excel — kiểm tra mạng', 'danger');
  const body = el(`<div class="nn-stack" style="padding:0">
    <p>Dùng file <b>Xuất Excel</b> làm mẫu: sửa/thêm dòng rồi tải lên. Dòng trùng mã/tên sẽ được <b>cập nhật</b>, dòng mới được <b>thêm</b>. App <b>không xóa</b> dữ liệu nào.</p>
    <label class="nn-btn nn-btn-secondary nn-btn-lg" style="align-self:flex-start">${icon('upload', 18)}Chọn file Excel<input type="file" accept=".xlsx,.xls" hidden data-file></label>
    <div data-pv></div></div>`);
  const run = el(`<button class="nn-btn nn-btn-primary nn-btn-lg" disabled>${icon('upload', 18)}Nhập vào danh mục</button>`);
  const s = openSheet({ title: 'Nhập danh mục từ Excel', body, foot: [run], wide: true });
  let wb = null, preview = null, ten = '';
  let chon = new Set();   // các mục (sheet) sẽ nhập

  $('[data-file]', body).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
      const known = Object.values(SHEETS).map((x) => x.sheet);
      if (!wb.SheetNames.some((n) => known.includes(n))) throw new Error('File không có sheet danh mục nào (dùng file "Xuất Excel" làm mẫu)');
      chon = new Set(wb.SheetNames.filter((n) => known.includes(n) && (!chi || chi.has(n))));
      ten = f.name; preview = plan(wb, PHASES, {}, chon);
      drawPreview(ten);
    } catch (err) { wb = null; preview = null; run.disabled = true; $('[data-pv]', body).innerHTML = ''; toast(`Không đọc được file: ${err.message}`, 'danger'); }
    e.target.value = '';
  };

  function drawPreview(name) {
    const rows = preview.filter((r) => r.present);
    const tot = rows.reduce((a, r) => ({ add: a.add + r.add.length, upd: a.upd + r.upd.length, err: a.err + r.errors.length }), { add: 0, upd: 0, err: 0 });
    $('[data-pv]', body).innerHTML = `<div class="t-h3">${esc(name)}</div>
      <div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Nhập</th><th>Mục (sheet)</th><th class="num">Thêm mới</th><th class="num">Cập nhật</th><th class="num">Giữ nguyên</th><th class="num">Lỗi</th></tr></thead><tbody>
      ${rows.map((r) => { const on = chon.has(r.spec.sheet), v = (x) => (on ? x : '—'); return `<tr><td><input type="checkbox" data-muc="${esc(r.spec.sheet)}" ${on ? 'checked' : ''} style="width:20px;height:20px" aria-label="Nhập mục này"></td><td>${esc(r.spec.sheet)}${r.skipped ? `<div class="t-cap">${esc(r.skipped)}</div>` : ''}</td><td class="num">${v(r.add.length)}</td><td class="num">${v(r.upd.length)}</td><td class="num">${v(r.same)}</td>
        <td class="num">${r.errors.length ? `<b class="nn-tone-danger">${r.errors.length}</b>` : v(0)}</td></tr>`; }).join('')}
      </tbody></table></div>
      ${tot.err ? `<div class="nn-alert nn-alert-danger"><span class="nn-alert-icon nn-tone-danger">${icon('fail', 20)}</span><div class="nn-alert-body"><div class="nn-alert-title">Có ${tot.err} dòng lỗi — sửa file rồi chọn lại. Chưa nhập gì.</div>
        <div class="nn-alert-text">${rows.flatMap((r) => r.errors.map((x) => `<div><b>${esc(r.spec.sheet)}</b> · ${esc(x)}</div>`)).slice(0, 40).join('')}${tot.err > 40 ? `<div>… và ${tot.err - 40} lỗi khác</div>` : ''}</div></div></div>`
        : `<div class="nn-alert nn-alert-info"><span class="nn-alert-icon nn-tone-info">${icon('info', 20)}</span><div class="nn-alert-body"><div class="nn-alert-text">Sẽ thêm <b>${tot.add}</b> dòng, cập nhật <b>${tot.upd}</b> dòng. Bấm "Nhập vào danh mục" rồi nhập PIN để xác nhận.</div></div></div>`}`;
    run.disabled = !!tot.err || !(tot.add + tot.upd);
    $('[data-pv]', body).querySelectorAll('[data-muc]').forEach((x) => { x.onchange = () => { x.checked ? chon.add(x.dataset.muc) : chon.delete(x.dataset.muc); preview = plan(wb, PHASES, {}, chon); drawPreview(name); }; });
  }

  run.onclick = async () => {
    if (!wb) return;
    if (!(await confirmPin('Ghi các thay đổi trong file Excel vào danh mục? Thao tác này áp dụng ngay cho mọi người dùng.', { ok: 'Nhập vào danh mục' }))) return;
    run.disabled = true;
    let n = 0;
    try {
      // Ghi theo đợt; sau mỗi đợt tải lại danh mục để đợt sau tra được id vừa tạo
      for (const ph of PHASES) {
        await loadCatalog(true);
        const list = plan(wb, [ph], {}, chon).filter((r) => r.present && chon.has(r.spec.sheet));
        const errs = list.flatMap((r) => r.errors.map((x) => `${r.spec.sheet} · ${x}`));
        if (errs.length) throw new Error(errs.slice(0, 3).join(' | '));
        n += await writePlan(list);
      }
      await loadCatalog(true);
      s.close(); toast(`Đã nhập ${n} dòng danh mục`, 'success'); done?.();
    } catch (e) {
      await loadCatalog(true).catch(() => {});
      run.disabled = false;
      toast(`${errText(e)}${n ? ` (đã ghi ${n} dòng trước khi lỗi)` : ''}`, 'danger', 'Nhập chưa xong');
      done?.();
    }
  };
}
