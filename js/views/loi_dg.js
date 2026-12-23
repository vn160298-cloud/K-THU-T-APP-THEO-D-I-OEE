// v1.14 — Lỗi trên phiếu ghi nhận vận hành máy của Đóng gói: chép các trường của báo cáo giao ca Đóng gói
// (QC đầu vào đóng gói + Lỗi trong quá trình đóng gói), bỏ các trường đã có ở thông tin chung (ngày đóng gói, ca, nhà máy).
// SL lỗi tính OEE (chất lượng Q) = tổng lỗi trong quá trình đóng gói; QC đầu vào là lỗi từ khâu sản xuất -> chỉ ghi nhận.
// Báo cáo giao ca bấm "Lấy số từ phiếu" để chép 2 bảng này sang.
// v1.18: bảng QC đầu vào theo mẫu Excel "mẫu nhập lỗi đóng gói": mỗi xe SX 1 hàng, tự sinh từ bảng sản lượng
// (ngày ĐG, ngày SX, sản phẩm, mã lô, STT xe, kíp SX tự hiện); mỗi lỗi 1 cột (Danh mục → Lỗi sản phẩm, giai đoạn QC đầu vào,
// có hàng nhóm); ô lỗi chọn 1–20 hoặc gõ số; hàng TỔNG cuối bảng. Dữ liệu lưu giữ nguyên dạng cũ (loi_ds = [{ loi, sl }]).
import { S } from '../api.js';
import { esc, icon, fmtNum, toInt, toNum, isLoiKhac, LOI_KHAC, LOI_CHAO, noAccent } from '../lib.js';
import { $$, bindNum, toast } from '../ui.js';
import { tenSp, xeDs, xeCmp, colgroup, loaiBB, laChao } from './sl_dg.js';

export { loaiBB };   // v1.21: dùng chung với sl_dg.js
const xep = (ds) => [...ds].sort((a, b) => (a.thu_tu ?? 0) - (b.thu_tu ?? 0));
const tenDs = (ds) => [...new Set([...xep(ds).map((l) => l.ten), LOI_KHAC.ten])];
const spOf = (ma) => S.cat.san_pham.find((x) => x.ma === ma && x.nha_may_id === S.nm) || S.cat.san_pham.find((x) => x.ma === ma);
/** Bộ lỗi (bản ghi danh mục) theo giai đoạn của sản phẩm; sản phẩm chưa khai thì lấy bộ lỗi cùng giai đoạn của sản phẩm cùng loại lon / chai (QC) hoặc cả nhà máy */
function dsCua(ma, gd) {
  const all = (S.cat.loi_san_pham || []).filter((l) => l.hoat_dong && (l.giai_doan || 'san_xuat') === gd);
  const sp = spOf(ma);
  const rieng = sp ? all.filter((l) => l.san_pham_id === sp.id) : [];
  if (rieng.length) return xep(rieng);
  const nm = all.filter((l) => S.cat.byId.san_pham[l.san_pham_id]?.nha_may_id === S.nm);
  if (gd === 'qc_dau_vao') {
    if (laChao(ma)) return LOI_CHAO.flatMap(([, ds]) => ds).map((ten, i) => ({ ten, thu_tu: i }));   // v1.33
    const loai = loaiBB(ma) || 'chai';
    const cung = nm.filter((l) => { const m = S.cat.byId.san_pham[l.san_pham_id]?.ma; return loaiBB(m) === loai && !laChao(m); });
    // nhiều sản phẩm cùng loại có lỗi QA: lấy bộ của sản phẩm đầu tiên (tránh trùng tên)
    const sp1 = cung[0]?.san_pham_id;
    return xep(cung.filter((l) => l.san_pham_id === sp1));
  }
  return xep(nm);
}
const loiCua = (ma, gd) => tenDs(dsCua(ma, gd));
const kt = (s) => noAccent(String(s ?? '').trim()).replace(/\s+/g, ' ');

export const tongLoi = (r) => { const ds = (r.loi_ds || []).filter((x) => x.sl != null); return ds.length ? ds.reduce((a, x) => a + (+x.sl || 0), 0) : null; };
const tyLe = (r) => { const t = tongLoi(r); return t != null && +r.tong_kiem > 0 ? `${fmtNum((t / r.tong_kiem) * 100, 2)}%` : ''; };
/** SL lỗi tính OEE = tổng lỗi trong quá trình đóng gói */
export const tongQT = (loi) => (loi?.qt || []).reduce((a, r) => a + (+r.sl || 0), 0);
export const tongQA = (loi) => (loi?.qa || []).reduce((a, r) => a + (tongLoi(r) || 0), 0);
export const moiLoi = () => ({ qa: [], qt: [] });
/** v1.19: số lớp trên xe: > 0 và ≤ 15 (gợi ý 1–6 bước 0,5, trên 6 gõ tay); SL tổng kiểm: 0 – 4000 */
export const LOP_MAX = 15, KIEM_MAX = 4000;
/**
 * v1.30: sản phẩm KHÔNG ghi số lớp trên xe: yến lon (xe riêng 4A1…) và sản phẩm có ĐVT là "Gói" (gói phôi cháo, gói cháo…).
 * ĐVT lấy ở Danh mục → Bán thành phẩm; chưa khai thì lấy ĐVT BTP trong Quy cách đóng gói.
 */
export function khongGhiLop(ma) {
  if (!ma) return false;
  if (loaiBB(ma) === 'lon') return true;
  const sp = S.cat.san_pham.find((x) => x.ma === ma && x.nha_may_id === S.nm) || S.cat.san_pham.find((x) => x.ma === ma);
  const dvt = String(sp?.dvt || (S.cat.quy_cach_tp || []).find((q) => q.ma_btp === ma)?.dvt_btp || '').trim();
  return /^g[oó]i$/i.test(dvt);
}
export const lopOk = (v) => v == null || v === '' || (+v > 0 && +v <= LOP_MAX);
export const kiemOk = (v) => v == null || v === '' || (+v >= 0 && +v <= KIEM_MAX);
const LOP_DS = Array.from({ length: 11 }, (_, k) => 1 + k * 0.5);
/**
 * v1.28: gợi ý Số lượng tổng kiểm theo số lớp trên xe (Danh mục → Xếp xe): khai theo đúng sản phẩm thì ưu tiên, không thì theo từ khóa
 * trong tên sản phẩm (từ khóa dài hơn ưu tiên hơn). Không có trong danh mục -> null (người ghi tự nhập).
 */
export function goiYKiem(maSp, soLop, nm = S.nm) {
  const lop = +soLop;
  if (!maSp || !(lop > 0)) return null;
  const rules = (S.cat.xep_xe || []).filter((x) => x.hoat_dong !== false && x.nha_may_id === nm && Math.abs(+x.so_lop - lop) < 1e-6);
  if (!rules.length) return null;
  const sp = S.cat.san_pham.find((x) => x.ma === maSp && x.nha_may_id === nm) || S.cat.san_pham.find((x) => x.ma === maSp);
  if (!sp) return null;
  const rieng = rules.find((x) => x.san_pham_id === sp.id);
  if (rieng) return +rieng.sl_kiem;
  const ten = noAccent(sp.ten);
  const tk = rules.filter((x) => !x.san_pham_id && String(x.tu_khoa || '').trim() && ten.includes(noAccent(String(x.tu_khoa).trim())))
    .sort((a, b) => String(b.tu_khoa).length - String(a.tu_khoa).length)[0];
  return tk ? +tk.sl_kiem : null;
}
/** Áp gợi ý vào hàng QC: chỉ điền khi ô tổng kiểm đang trống hoặc vẫn là số gợi ý lần trước (người ghi đã sửa tay thì giữ nguyên). Trả về true nếu có đổi. */
export function apGoiYKiem(r, nm = S.nm) {
  const sl = goiYKiem(r.ma_sp, r.so_lop, nm);
  const trong = r.tong_kiem == null || r.tong_kiem === '';
  const conGoiY = r._kiemGoi != null && r.tong_kiem === r._kiemGoi;
  if (sl != null && (trong || conGoiY)) { const doi = r.tong_kiem !== sl; r.tong_kiem = sl; r._kiemGoi = sl; return doi; }
  if (sl == null && conGoiY) { r.tong_kiem = null; r._kiemGoi = null; return true; }
  return false;
}
/** Chuẩn hóa dữ liệu đọc từ phiếu (phiếu cũ chỉ có 1 số lỗi -> 1 dòng "chưa phân loại") */
export function loiToDraft(x, slCu, maSp) {
  const l = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const qa = (l.qa || []).map(({ ten_sp, loai_bb, tong_loi, ty_le, ...r }) => ({ ...r, loi_ds: (r.loi_ds || []).map((y) => ({ loi: y.loi || '', sl: y.sl ?? null })) }));
  const qt = (l.qt || []).map(({ ten_sp, ...r }) => r);
  if (!qt.length && +slCu > 0) qt.push({ ma_sp: maSp || '', loi: '', sl: +slCu, ghi_chu: 'Số liệu trước bản 1.14 — chọn lại loại lỗi' });
  return { qa, qt };
}
const co = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length);
/** Hàng QC có số liệu nhập tay (hàng tự sinh theo xe mà chưa nhập gì thì không lưu) */
const coSoQA = (r) => (r.loi_ds || []).some((x) => +x.sl > 0) || co(r.tong_kiem) || co(r.so_lop) || co(String(r.ghi_chu ?? '').trim());
const sach = (loi) => ({
  qa: (loi?.qa || []).map(({ _mo, _m, _kiemGoi, ...r }) => ({ ...r, ...(khongGhiLop(r.ma_sp) ? { so_lop: null } : {}), loi_ds: (r.loi_ds || []).filter((x) => co(x.loi) && +x.sl > 0) })).filter(coSoQA),
  qt: (loi?.qt || []).filter((r) => Object.values(r).some(co)),
});
/** Dòng lưu lên máy chủ: bỏ dòng trống, kèm giá trị tự tính để in / xuất đúng như lúc ghi */
export function loiLuu(loi) {
  const s = sach(loi);
  return {
    qa: s.qa.map((r) => ({ ...r, ten_sp: r.ma_sp ? tenSp(r.ma_sp) : '', loai_bb: loaiBB(r.ma_sp), tong_loi: tongLoi(r), ty_le: tyLe(r) })),
    qt: s.qt.map((r) => ({ ...r, ten_sp: r.ma_sp ? tenSp(r.ma_sp) : '' })),
  };
}
/** Kiểm tra trước khi gửi */
export function kiemLoi(loi, ten, errs) {
  const s = sach(loi);
  s.qa.forEach((r) => {
    const t = `${ten} — QC đầu vào ${r.ma_sp ? tenSp(r.ma_sp) : ''}${r.stt_xe ? ` xe ${r.stt_xe}` : ''}`;
    if (!r.ma_sp) errs.push(`${t}: chưa có sản phẩm`);
    if (!lopOk(r.so_lop)) errs.push(`${t}: số lớp trên xe phải lớn hơn 0 và không quá ${LOP_MAX}`);
    if (!kiemOk(r.tong_kiem)) errs.push(`${t}: SL tổng kiểm phải từ 0 đến ${fmtNum(KIEM_MAX)}`);
    if (r.loi_ds.some((x) => isLoiKhac(x.loi)) && !String(r.ghi_chu || '').trim()) errs.push(`${t}: có "lỗi khác" thì phải ghi chú`);
    if (tongLoi(r) > 0 && +r.tong_kiem > 0 && tongLoi(r) > +r.tong_kiem) errs.push(`${t}: tổng lỗi lớn hơn SL tổng kiểm`);
  });
  s.qt.forEach((r, i) => {
    const t = `${ten} — lỗi trong quá trình dòng ${i + 1}`;
    if (!r.ma_sp) errs.push(`${t}: chưa chọn sản phẩm`);
    if (!String(r.loi || '').trim()) errs.push(`${t}: chưa chọn lỗi`);
    if (!(r.sl > 0)) errs.push(`${t}: chưa nhập SL`);
    if (isLoiKhac(r.loi) && !String(r.ghi_chu || '').trim()) errs.push(`${t}: lỗi khác thì phải ghi chú`);
  });
}

// ---------- Hàng QC theo xe: tự sinh từ bảng sản lượng ----------
/** Dấu hiệu đổi của 1 hàng: khóa + kíp SX + hàng mồ côi (kíp SX đổi ở bảng sản lượng cũng phải vẽ lại bảng QC) */
const dau = (r) => `${khoa(r)}~${r.kip_sx || ''}${r._mo ? '!' : ''}`;
const khoa = (r) => [r.ma_sp || '', r.ngay_sx || '', kt(r.ma_lo), r.stt_xe || '', r._m || ''].join('|');
/** Hàng cần có: mỗi dòng sản lượng × mỗi số xe (dòng không chọn xe = 1 hàng). Trùng khóa thì gộp. */
function hangCanCo(slRows) {
  const out = new Map();
  for (const r of slRows || []) {
    if (!r.ma_sp) continue;
    const xes = xeDs(r.stt_xe);
    for (const xe of xes.length ? xes : ['']) {
      const h = { ngay_sx: r.ngay_sx || '', ma_sp: r.ma_sp, ma_lo: r.ma_lo || '', stt_xe: xe, kip_sx: r.kip_sx || '' };
      if (r._m) h._m = r._m;   // phiếu ghi chung: hàng thuộc dây chuyền / máy nào (bảng QC gộp, không hiện cột)
      if (!out.has(khoa(h))) out.set(khoa(h), h);
    }
  }
  // v1.19: sắp theo sản phẩm (thứ tự xuất hiện), ngày SX, mã lô, STT xe
  const spIdx = [...new Set((slRows || []).map((r) => r.ma_sp).filter(Boolean))];
  return [...out.values()].sort((a, b) => spIdx.indexOf(a.ma_sp) - spIdx.indexOf(b.ma_sp) || (a.ngay_sx > b.ngay_sx ? 1 : a.ngay_sx < b.ngay_sx ? -1 : 0)
    || kt(a.ma_lo).localeCompare(kt(b.ma_lo), 'vi', { numeric: true }) || xeCmp(a.stt_xe, b.stt_xe));
}
/**
 * Đồng bộ loi.qa theo bảng sản lượng: giữ số đã nhập của hàng cùng khóa (sản phẩm + ngày SX + lô + xe; không khớp thì
 * khớp theo sản phẩm + xe). Hàng có số liệu mà không còn trong bảng sản lượng được giữ lại, đánh dấu _mo để người ghi xóa.
 * Trả về true nếu danh sách hàng thay đổi.
 */
export function dongBoQA(loi, slRows) {
  const truoc = loi.qa.map(dau).join('#');
  const cu = loi.qa, dung = new Set();
  const lay = (f) => { const i = cu.findIndex((r, j) => !dung.has(j) && f(r)); if (i < 0) return null; dung.add(i); return cu[i]; };
  const want = hangCanCo(slRows);
  const moi = want.map((w) => {
    const o = lay((r) => khoa(r) === khoa(w)) || lay((r) => r.ma_sp === w.ma_sp && (r.stt_xe || '') === w.stt_xe && (r._m || '') === (w._m || '') && !want.some((x) => khoa(x) === khoa(r)));
    const { _mo, ...giu } = o || {};
    return o ? { ...giu, ...w } : { ...w, loi_ds: [] };
  });
  const thua = cu.filter((r, j) => !dung.has(j) && coSoQA(r)).map((r) => ({ ...r, _mo: true }));
  loi.qa.splice(0, loi.qa.length, ...moi, ...thua);
  return loi.qa.map(dau).join('#') !== truoc;
}

/** Cột lỗi QC: gộp bộ lỗi của các sản phẩm trong bảng (trùng tên = 1 cột), theo nhóm; luôn có cột "Khác"; lỗi đã ghi mà ngoài danh mục cũng hiện */
function cotQA(qa, mas) {
  const cols = [], idx = new Map();
  const them = (ten, nhom) => { const k = kt(ten); if (!k || idx.has(k)) return; idx.set(k, cols.length); cols.push({ ten, nhom: nhom || '' }); };
  for (const m of mas) for (const l of dsCua(m, 'qc_dau_vao')) them(l.ten, l.nhom);
  const coNhom = cols.some((c) => c.nhom);
  if (!cols.some((c) => isLoiKhac(c.ten))) them(LOI_KHAC.ten, coNhom ? 'Khác' : '');
  for (const r of qa) for (const x of r.loi_ds || []) if (+x.sl > 0) them(x.loi, coNhom ? 'Khác' : '');
  // xếp theo nhóm (thứ tự nhóm xuất hiện đầu tiên), giữ thứ tự trong nhóm; lỗi chưa có nhóm để cuối
  const thuTu = [...new Set(cols.map((c) => c.nhom).filter(Boolean))];
  return cols.map((c, i) => ({ ...c, i })).sort((a, b) => (a.nhom ? thuTu.indexOf(a.nhom) : 99) - (b.nhom ? thuTu.indexOf(b.nhom) : 99) || a.i - b.i);
}
/** Lỗi áp dụng cho sản phẩm (khác sản phẩm thì ô hiện "·") */
const apDung = (ma) => new Set([...dsCua(ma, 'qc_dau_vao').map((l) => kt(l.ten)), kt(LOI_KHAC.ten)]);
const slCua = (r, ten) => (r.loi_ds || []).find((x) => kt(x.loi) === kt(ten))?.sl ?? null;
const ngan = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—');

const QT = [['ma_sp', 'Sản phẩm', 190, 'sp'], ['loi', 'Lỗi', 220, 'list'], ['sl', 'SL lỗi', 80, 'num'], ['ghi_chu', 'Ghi chú (bắt buộc khi lỗi khác)', 200, 'text']];
let seq = 0;

/**
 * Vẽ 2 bảng lỗi vào box. o = { loi: {qa, qt}, spIds() (sản phẩm chọn ở thông tin chung), ngay() (ngày đóng gói),
 * slRows() (bảng sản lượng — sinh hàng QC theo xe), onChange(), canEdit }
 * Trả về { draw, sync } — sync(): gọi khi bảng sản lượng đổi (chỉ vẽ lại khi danh sách xe đổi).
 */
export function loiTable(box, o) {
  const id = `ldg${++seq}`;
  const loi = o.loi;
  const edit = o.canEdit !== false, dis = edit ? '' : 'disabled';
  const hienQA = o.hienQA !== false, hienQT = o.hienQT !== false;   // v1.19: phiếu ghi chung = 1 bảng QC gộp + mỗi chuyền / máy 1 bảng lỗi trong quá trình
  const sps = () => o.spIds().map((x) => S.cat.byId.san_pham[x]).filter(Boolean);
  const dl = (ma) => `${id}-qt-${String(ma || '').replace(/[^\w-]/g, '_')}`;
  const so = (v, d = 0) => (v == null || v === '' ? '' : fmtNum(v, d));
  let cols = [];

  // ----- QC đầu vào -----
  const INFO = [['ngay_dg', 'Ngày đóng gói', 48], ['ngay_sx', 'Ngày sản xuất', 48], ['ten_sp', 'Tên sản phẩm', 90], ['ma_sp', 'Mã sản phẩm', 56], ['ma_lo', 'Mã lô', 50],
    ['stt_xe', 'STT xe SX', 38], ['kip_sx', 'Kíp SX', 38], ['so_lop', 'Số lớp trên xe', 36], ['tong_kiem', 'Số lượng tổng kiểm', 52]];
  const infoCell = (r, i, c) => {
    if (c === 'so_lop') return khongGhiLop(r.ma_sp) ? '<span class="dg-off">—</span>'
      : `<input class="nn-input dg-so${lopOk(r.so_lop) ? '' : ' dg-bad'}" list="${id}-lop" data-q="${i}" data-c="so_lop" data-t="dec" inputmode="decimal" value="${esc(so(r.so_lop, 1))}" title="Lớn hơn 0, tối đa ${LOP_MAX}; chọn 1–6 hoặc gõ số. Có trong Danh mục → Xếp xe thì SL tổng kiểm tự điền gợi ý" ${dis}>`;
    if (c === 'tong_kiem') return `<input class="nn-input dg-so${kiemOk(r.tong_kiem) ? '' : ' dg-bad'}" data-q="${i}" data-c="tong_kiem" data-t="num" inputmode="numeric" value="${esc(so(r.tong_kiem))}" title="Từ 0 đến ${fmtNum(KIEM_MAX)}" ${dis}>`;
    const v = c === 'ngay_dg' ? ngan(o.ngay()) : c === 'ngay_sx' ? ngan(r.ngay_sx) : c === 'ten_sp' ? tenSp(r.ma_sp) : r[c];
    return `<span class="dg-auto">${esc(v || '—')}</span>`;
  };
  function headQA() {
    const coNhom = cols.some((c) => c.nhom), nRow = coNhom ? 3 : 2;
    const nhoms = []; for (const c of cols) { const last = nhoms.at(-1); if (last && last.nhom === c.nhom) last.n++; else nhoms.push({ nhom: c.nhom, n: 1 }); }
    const rs = (l) => `<th rowspan="${nRow}">${esc(l)}</th>`;
    return `<tr>${INFO.map(([, l]) => rs(l)).join('')}<th colspan="${cols.length}" class="dg-nhom">LỖI</th>${rs('Tổng lỗi')}${rs('Phần trăm lỗi (%)')}${rs('Ghi chú')}${edit ? `<th rowspan="${nRow}"></th>` : ''}</tr>
      ${coNhom ? `<tr>${nhoms.map((g) => `<th colspan="${g.n}" class="dg-nhom">${esc(g.nhom || 'Khác')}</th>`).join('')}</tr>` : ''}
      <tr>${cols.map((c) => `<th class="dg-ten">${esc(isLoiKhac(c.ten) ? 'Khác' : c.ten)}</th>`).join('')}</tr>`;
  }
  function rowQA(r, i) {
    const ok = apDung(r.ma_sp);
    return `<tr${r._mo ? ' class="dg-mo" title="Xe này không còn trong bảng sản lượng — sửa lại bảng sản lượng hoặc xóa hàng"' : ''}>
      ${INFO.map(([c, l]) => `<td data-l="${esc(l)}"${c === 'ten_sp' ? ' class="dg-rong"' : ''}>${infoCell(r, i, c)}</td>`).join('')}
      ${cols.map((c, j) => { const v = slCua(r, c.ten);
        return `<td data-l="${esc(isLoiKhac(c.ten) ? 'Khác' : c.ten)}">${ok.has(kt(c.ten)) || v != null
          ? `<input class="nn-input dg-so" list="${id}-1-20" data-q="${i}" data-loi="${j}" inputmode="numeric" value="${esc(so(v))}" ${dis}>` : '<span class="dg-off">·</span>'}</td>`; }).join('')}
      <td data-l="Tổng lỗi" class="num"><span class="dg-auto num" data-ta="${i}">${esc(so(tongLoi(r)))}</span></td>
      <td data-l="Phần trăm lỗi" class="num"><span class="dg-auto num" data-tl="${i}">${esc(tyLe(r))}</span></td>
      <td data-l="Ghi chú" class="dg-rong"><input class="nn-input" data-q="${i}" data-c="ghi_chu" value="${esc(r.ghi_chu ?? '')}" placeholder="${(r.loi_ds || []).some((x) => isLoiKhac(x.loi) && +x.sl > 0) ? 'Bắt buộc' : ''}" ${dis}></td>
      ${edit ? `<td class="dg-act">${r._mo ? `<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-rmqa="${i}" aria-label="Xóa hàng">${icon('x', 14)}</button>` : ''}</td>` : ''}</tr>`;
  }
  function footQA() {
    const qa = loi.qa, tk = qa.reduce((a, r) => a + (+r.tong_kiem || 0), 0), tl = qa.reduce((a, r) => a + (tongLoi(r) || 0), 0);
    return `<tr><td colspan="${INFO.length - 1}" class="dg-rong" style="text-align:right">TỔNG</td><td class="num" data-l="Số lượng tổng kiểm">${fmtNum(tk)}</td>
      ${cols.map((c) => `<td class="num" data-l="${esc(isLoiKhac(c.ten) ? 'Khác' : c.ten)}">${fmtNum(qa.reduce((a, r) => a + (+slCua(r, c.ten) || 0), 0))}</td>`).join('')}
      <td class="num" data-l="Tổng lỗi">${fmtNum(tl)}</td><td class="num" data-l="Phần trăm lỗi">${tk > 0 ? `${fmtNum((tl / tk) * 100, 2)}%` : ''}</td><td class="dg-trong"></td>${edit ? '<td class="dg-trong"></td>' : ''}</tr>`;
  }
  const bangQA = () => {
    if (!loi.qa.length) return `<div class="t-cap" style="padding:8px 0">${sps().length ? 'Chưa có xe — chọn STT xe SX ở bảng sản lượng phía trên, mỗi xe tự thành 1 hàng ở đây' : 'Chọn sản phẩm ở phần Thông tin chung trước'}</div>`;
    const ws = [...INFO.map((x) => x[2]), ...cols.map(() => 36), 40, 46, 60, ...(edit ? [24] : [])];
    return `<div class="dg-wrap dg-scroll"><table class="dg-fit dg-qc">${colgroup(ws)}<thead>${headQA()}</thead><tbody>${loi.qa.map(rowQA).join('')}</tbody><tfoot data-fqa>${footQA()}</tfoot></table></div>`;
  };

  // ----- Lỗi trong quá trình đóng gói (giữ như cũ) -----
  function cellQT(r, i, [c, , w, t]) {
    const st = `style="min-width:${w}px;width:100%"`, at = `data-b="qt" data-r="${i}" data-c="${c}"`;
    if (t === 'num') return `<input class="nn-input" ${st} ${at} data-t="num" inputmode="numeric" value="${esc(so(r[c]))}" ${dis}>`;
    if (t === 'list') return `<input class="nn-input" ${st} ${at} list="${dl(r.ma_sp)}" value="${esc(r[c] ?? '')}" placeholder="Chọn hoặc gõ lỗi" ${dis}>`;
    if (t === 'text') return `<input class="nn-input" ${st} ${at} value="${esc(r[c] ?? '')}" ${dis}>`;
    const opts = sps().map((p) => [p.ma, p.ten]); const cur = r[c] ?? '';
    return `<select class="nn-input" ${st} ${at} ${dis}><option value="">—</option>
      ${cur && !opts.some(([v]) => v === cur) ? `<option value="${esc(cur)}" selected>${esc(tenSp(cur))}</option>` : ''}
      ${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  }
  const bangQT = () => `<div class="nn-table-wrap"><table class="nn-table gc-tb"><thead><tr>${QT.map(([, l]) => `<th>${esc(l)}</th>`).join('')}${edit ? '<th></th>' : ''}</tr></thead><tbody>
    ${loi.qt.map((r, i) => `<tr>${QT.map((col) => `<td>${cellQT(r, i, col)}</td>`).join('')}${edit ? `<td><button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-rm="${i}" aria-label="Xóa dòng">${icon('x', 14)}</button></td>` : ''}</tr>`).join('')
      || `<tr><td colspan="${QT.length + 1}" class="muted">Không có lỗi</td></tr>`}</tbody></table></div>
    ${edit ? `<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-add style="margin:6px 0 10px">${icon('plus', 16)}Thêm dòng</button>` : ''}`;
  const tongHtml = () => [hienQT ? `SL lỗi tính OEE (lỗi trong quá trình): <b>${fmtNum(tongQT(loi))}</b>` : '', hienQA ? `lỗi QC đầu vào (chỉ ghi nhận): <b>${fmtNum(tongQA(loi))}</b>` : ''].filter(Boolean).join(' · ');

  function draw() {
    if (edit && hienQA) dongBoQA(loi, o.slRows());
    if (hienQA) cols = cotQA(loi.qa, [...new Set([...sps().map((p) => p.ma), ...loi.qa.map((r) => r.ma_sp)])].filter(Boolean));
    const mas = [...new Set([...sps().map((p) => p.ma), ...loi.qt.map((r) => r.ma_sp)])];
    box.innerHTML = `<datalist id="${id}-1-20">${Array.from({ length: 20 }, (_, k) => `<option value="${k + 1}">`).join('')}</datalist>
      <datalist id="${id}-lop">${LOP_DS.map((v) => `<option value="${String(v).replace('.', ',')}">`).join('')}</datalist>
      ${mas.map((m) => `<datalist id="${dl(m)}">${loiCua(m, 'dong_goi').map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`).join('')}
      ${hienQA ? `<div class="t-cap" style="margin:4px 0"><b>Lỗi QC đầu vào đóng gói</b> — mỗi xe SX 1 hàng (tự lấy từ bảng sản lượng); bấm ô lỗi chọn 1–20, trên 20 thì gõ số. Số lớp: lớn hơn 0, tối đa ${LOP_MAX} (yến lon và sản phẩm có ĐVT "Gói" không ghi số lớp). SL tổng kiểm: 0 – ${fmtNum(KIEM_MAX)}.</div>
      <div data-qa>${bangQA()}</div>` : ''}
      ${hienQT ? `<div class="t-cap" style="margin:12px 0 4px"><b>Lỗi trong quá trình đóng gói</b> — tính vào SL lỗi của OEE</div>
      <div data-qt>${bangQT()}</div>` : ''}
      <div class="t-cap" data-tongloi>${tongHtml()}</div>`;
    $$('[data-t="num"], [data-loi]', box).forEach((x) => bindNum(x, 'int'));
  }
  let ky = '';
  const kyHieu = () => loi.qa.map(dau).join('#') + '§' + sps().map((p) => p.ma).join(',');
  /** Bảng sản lượng đổi: chỉ vẽ lại bảng QC khi danh sách xe / sản phẩm đổi (không mất ô đang gõ) */
  function sync() {
    if (!edit || !hienQA) return;
    const doi = dongBoQA(loi, o.slRows());
    const k = kyHieu();
    if (!doi && k === ky) return;
    ky = k;
    cols = cotQA(loi.qa, [...new Set([...sps().map((p) => p.ma), ...loi.qa.map((r) => r.ma_sp)])].filter(Boolean));
    const q = box.querySelector('[data-qa]'); if (!q) return draw();
    q.innerHTML = bangQA();
    $$('[data-qa] [data-t], [data-qa] [data-loi]', box).forEach((x) => { if (x.dataset.t !== 'dec') bindNum(x, 'int'); });
    const t = box.querySelector('[data-tongloi]'); if (t) t.innerHTML = tongHtml();
  }
  const paintQA = (i) => {
    const r = loi.qa[i];
    const a = box.querySelector(`[data-ta="${i}"]`); if (a) a.textContent = so(tongLoi(r));
    const b = box.querySelector(`[data-tl="${i}"]`); if (b) b.textContent = tyLe(r);
    const f = box.querySelector('[data-fqa]'); if (f) f.innerHTML = footQA();
    const t = box.querySelector('[data-tongloi]'); if (t) t.innerHTML = tongHtml();
  };
  box.oninput = (e) => {
    const x = e.target;
    if (x.dataset.q != null) {
      const r = loi.qa[+x.dataset.q];
      if (x.dataset.loi != null) {
        const ten = cols[+x.dataset.loi].ten, n = toInt(x.value);
        r.loi_ds = (r.loi_ds || []).filter((y) => kt(y.loi) !== kt(ten));
        if (n > 0) r.loi_ds.push({ loi: ten, sl: n });
      } else {
        const c = x.dataset.c; r[c] = x.dataset.t === 'num' ? toInt(x.value) : x.dataset.t === 'dec' ? toNum(x.value) : x.value;
        if (c === 'so_lop') {   // v1.28: số lớp -> gợi ý Số lượng tổng kiểm theo Danh mục → Xếp xe
          apGoiYKiem(r);
          const t = box.querySelector(`[data-q="${x.dataset.q}"][data-c="tong_kiem"]`); if (t && document.activeElement !== t) t.value = r.tong_kiem != null ? so(r.tong_kiem) : '';
        }
      }
      paintQA(+x.dataset.q); o.onChange(); return;
    }
    if (x.dataset.b === 'qt' && x.tagName === 'INPUT') { const r = loi.qt[+x.dataset.r]; r[x.dataset.c] = x.dataset.t === 'num' ? toInt(x.value) : x.value; const t = box.querySelector('[data-tongloi]'); if (t) t.innerHTML = tongHtml(); o.onChange(); }
  };
  box.onchange = (e) => {
    const x = e.target;
    // v1.19: số lớp / SL tổng kiểm ngoài khoảng cho phép -> báo và xóa ô
    if (x.dataset.q != null && (x.dataset.c === 'so_lop' || x.dataset.c === 'tong_kiem')) {
      const r = loi.qa[+x.dataset.q], c = x.dataset.c, v = c === 'so_lop' ? toNum(x.value) : toInt(x.value);
      if (!(c === 'so_lop' ? lopOk(v) : kiemOk(v))) {
        toast(c === 'so_lop' ? `Số lớp phải lớn hơn 0 và không quá ${LOP_MAX}` : `SL tổng kiểm phải từ 0 đến ${fmtNum(KIEM_MAX)}`, 'warning');
        r[c] = null; x.value = ''; x.classList.remove('dg-bad'); paintQA(+x.dataset.q); o.onChange();
      }
      return;
    }
    if (x.dataset.b === 'qt' && x.tagName === 'SELECT') { loi.qt[+x.dataset.r][x.dataset.c] = x.value; draw(); o.onChange(); }
  };
  box.onclick = (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { const s = sps(); const truoc = loi.qt.at(-1); loi.qt.push({ ma_sp: truoc?.ma_sp || (s.length === 1 ? s[0].ma : '') }); draw(); o.onChange(); return; }
    const rm = e.target.closest('[data-rm]');
    if (rm) { loi.qt.splice(+rm.dataset.rm, 1); draw(); o.onChange(); return; }
    const rq = e.target.closest('[data-rmqa]');
    if (rq) { loi.qa.splice(+rq.dataset.rmqa, 1); draw(); o.onChange(); }
  };
  draw(); ky = kyHieu();
  return { draw, sync };
}

/** Bảng chỉ xem (trang chi tiết phiếu) */
export function loiHtml(l) {
  const qa = l?.qa || [], qt = l?.qt || [];
  if (!qa.length && !qt.length) return '';
  return `${qa.length ? `<div class="t-cap" style="margin-top:6px"><b>QC đầu vào đóng gói</b></div>${qa.map((r) => `${esc(r.ten_sp || tenSp(r.ma_sp))}${r.ma_lo ? ` · ${esc(r.ma_lo)}` : ''}${r.stt_xe ? ` · xe ${esc(r.stt_xe)}` : ''}${r.tong_kiem ? ` · kiểm ${fmtNum(r.tong_kiem)}` : ''}: ${(r.loi_ds || []).map((x) => `${esc(x.loi)} <b>${fmtNum(x.sl)}</b>`).join(', ') || '—'}${r.ty_le ? ` (${esc(r.ty_le)})` : ''}${r.ghi_chu ? ` <span class="t-cap">(${esc(r.ghi_chu)})</span>` : ''}`).join('<br>')}` : ''}
    ${qt.length ? `<div class="t-cap" style="margin-top:6px"><b>Lỗi trong quá trình đóng gói</b></div>${qt.map((r) => `${esc(r.ten_sp || tenSp(r.ma_sp))}: ${esc(r.loi)} <b>${fmtNum(r.sl)}</b>${r.ghi_chu ? ` <span class="t-cap">(${esc(r.ghi_chu)})</span>` : ''}`).join('<br>')}` : ''}`;
}
