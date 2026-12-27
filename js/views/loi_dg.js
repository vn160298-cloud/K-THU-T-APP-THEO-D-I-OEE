// v1.14 — Lỗi trên phiếu ghi nhận vận hành máy của Đóng gói: chép các trường của báo cáo giao ca Đóng gói
// (QC đầu vào đóng gói + Lỗi trong quá trình đóng gói), bỏ các trường đã có ở thông tin chung (ngày đóng gói, ca, nhà máy).
// SL lỗi tính OEE (chất lượng Q) = tổng lỗi trong quá trình đóng gói; QC đầu vào là lỗi từ khâu sản xuất -> chỉ ghi nhận.
// Báo cáo giao ca bấm "Lấy số từ phiếu" để chép 2 bảng này sang.
// v1.18: bảng QC đầu vào theo mẫu Excel "mẫu nhập lỗi đóng gói": mỗi xe SX 1 hàng, tự sinh từ bảng sản lượng
// (ngày ĐG, ngày SX, sản phẩm, mã lô, STT xe, kíp SX tự hiện); mỗi lỗi 1 cột (Danh mục → Lỗi sản phẩm, giai đoạn QC đầu vào,
// có hàng nhóm); ô lỗi chọn 1–20 hoặc gõ số; hàng TỔNG cuối bảng. Dữ liệu lưu giữ nguyên dạng cũ (loi_ds = [{ loi, sl }]).
// v1.39: mỗi DÒNG sản lượng 1 hàng QC (1 hàng nhiều xe; trùng sản phẩm + ngày SX + mã lô + kíp thì gộp), bỏ cột Số lớp,
// thêm cột Số lượng dư (du) ngoài cùng — chỉ ghi lại cho kế toán, không trừ vào tổng lỗi. Hàng do bản mới tạo có dấu gop: 1.
// v1.40: phiếu vận hành chia bảng QC theo bộ lỗi (tachBang); bảng lỗi trong quá trình có cột dây chuyền / máy gây lỗi + máy trong chuyền (muc).
import { S } from '../api.js';
import { esc, icon, fmtNum, toInt, isLoiKhac, LOI_KHAC, LOI_CHAO, noAccent } from '../lib.js';
import { $$, bindNum, toast } from '../ui.js';
import { tenSp, xeDs, xeChu, xeCmp, colgroup, loaiBB, laChao } from './sl_dg.js';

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
/** SL tổng kiểm: tối đa 15.000 cho mỗi xe trong dòng (v1.39: 1 dòng nhiều xe; v1.44: 4.000 -> 15.000, mọi sản phẩm) */
export const KIEM_MAX = 15000;
export const kiemMax = (r) => KIEM_MAX * Math.max(1, xeDs(r?.stt_xe).length);
export const kiemOk = (v, r) => v == null || v === '' || (+v >= 0 && +v <= kiemMax(r));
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
const coSoQA = (r) => (r.loi_ds || []).some((x) => +x.sl > 0) || co(r.tong_kiem) || co(r.so_lop) || +r.du > 0 || co(String(r.ghi_chu ?? '').trim());
const sach = (loi) => ({
  qa: (loi?.qa || []).map(({ _mo, _m, _kiemGoi, ...r }) => ({ ...r, loi_ds: (r.loi_ds || []).filter((x) => co(x.loi) && +x.sl > 0) })).filter(coSoQA),
  qt: (loi?.qt || []).map(({ _m, ...r }) => r).filter((r) => Object.values(r).some(co)),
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
    if (!kiemOk(r.tong_kiem, r)) errs.push(`${t}: SL tổng kiểm phải từ 0 đến ${fmtNum(kiemMax(r))}`);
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

// ---------- Hàng QC: tự sinh từ bảng sản lượng ----------
/** Dấu hiệu đổi của 1 hàng: khóa + xe + hàng mồ côi (đổi xe / kíp ở bảng sản lượng cũng phải vẽ lại bảng QC) */
const dau = (r) => `${khoa(r)}~${r.stt_xe || ''}${r._mo ? '!' : ''}`;
const khoa = (r) => [r.ma_sp || '', r.ngay_sx || '', kt(r.ma_lo), r.kip_sx || ''].join('|');
/** v1.39: mỗi dòng sản lượng 1 hàng; dòng trùng sản phẩm + ngày SX + mã lô + kíp SX (và chuyền / máy) gộp 1 hàng, xe gộp lại */
function hangCanCo(slRows) {
  const out = new Map();
  for (const r of slRows || []) {
    if (!r.ma_sp) continue;
    const h = { ngay_sx: r.ngay_sx || '', ma_sp: r.ma_sp, ma_lo: r.ma_lo || '', kip_sx: r.kip_sx || '' };
    if (r._m) h._m = r._m;   // phiếu ghi chung: hàng được lưu ở phiếu của dây chuyền / máy nào (bảng QC không hiện cột)
    const k = khoa(h), x = out.get(k) || { h, xe: [] };
    x.xe.push(...xeDs(r.stt_xe));
    out.set(k, x);
  }
  // v1.19: sắp theo sản phẩm (thứ tự xuất hiện), ngày SX, mã lô, STT xe
  const spIdx = [...new Set((slRows || []).map((r) => r.ma_sp).filter(Boolean))];
  return [...out.values()].map(({ h, xe }) => ({ ...h, stt_xe: xeChu(xeDs(xe.join(','))) })).sort((a, b) => spIdx.indexOf(a.ma_sp) - spIdx.indexOf(b.ma_sp)
    || (a.ngay_sx > b.ngay_sx ? 1 : a.ngay_sx < b.ngay_sx ? -1 : 0) || kt(a.ma_lo).localeCompare(kt(b.ma_lo), 'vi', { numeric: true }) || xeCmp(a.stt_xe, b.stt_xe));
}
/** Hai hàng có chung xe (hoặc cùng chưa chọn xe) */
const trungXe = (a, b) => { const x = xeDs(a.stt_xe), y = xeDs(b.stt_xe); return (!x.length && !y.length) || x.some((v) => y.includes(v)); };
/** v1.44: phiếu ghi trước đó mỗi chuyền 1 hàng QC -> cùng sản phẩm + ngày SX + lô + kíp thì cộng làm 1 */
function gopQA(qa) {
  const ra = [], theo = new Map();
  const cong = (a, b) => (a == null && b == null ? a : (+a || 0) + (+b || 0));
  for (const r of qa) {
    const k = r.gop ? khoa(r) : null, x = k ? theo.get(k) : null;
    if (!x) { ra.push(r); if (k) theo.set(k, r); continue; }
    const loi = new Map();
    for (const y of [...(x.loi_ds || []), ...(r.loi_ds || [])]) loi.set(y.loi, (loi.get(y.loi) || 0) + (+y.sl || 0));
    const gc = [...new Set([x.ghi_chu, r.ghi_chu].map((t) => String(t ?? '').trim()).filter(Boolean))].join('; ');
    Object.assign(x, { stt_xe: xeChu(xeDs(`${x.stt_xe || ''},${r.stt_xe || ''}`)), loi_ds: [...loi].map(([ten, sl]) => ({ loi: ten, sl })),
      tong_kiem: cong(x.tong_kiem, r.tong_kiem), du: cong(x.du, r.du), ...(gc ? { ghi_chu: gc } : {}) });
  }
  return ra;
}
/**
 * Đồng bộ loi.qa theo bảng sản lượng: giữ số đã nhập của hàng cùng khóa (sản phẩm + ngày SX + lô + kíp; không khớp thì
 * khớp theo sản phẩm + xe). Hàng ghi trước bản 1.39 (mỗi xe 1 hàng, không có dấu gop) còn số liệu thì GIỮ NGUYÊN, không tự gộp.
 * Hàng có số liệu mà không còn trong bảng sản lượng được giữ lại, đánh dấu _mo để người ghi xóa.
 * Trả về true nếu danh sách hàng thay đổi.
 */
export function dongBoQA(loi, slRows) {
  const truoc = loi.qa.map(dau).join('#');
  const cu = gopQA(loi.qa), dung = new Set();
  const lay = (f) => { const i = cu.findIndex((r, j) => !dung.has(j) && f(r)); if (i < 0) return null; dung.add(i); return cu[i]; };
  const want = hangCanCo(slRows), coKhoa = new Set(want.map(khoa));
  const moi = [];
  for (const w of want) {
    const xw = xeDs(w.stt_xe);
    let con = xw, giuCu = 0, o;
    const motPhan = (r) => { const x = xeDs(r.stt_xe); return x.length > 0 && x.length < xw.length && x.every((v) => con.includes(v)); };
    while ((o = lay((r) => !r.gop && khoa(r) === khoa(w) && coSoQA(r) && motPhan(r)))) {
      const { _mo, ...giu } = o, x = new Set(xeDs(o.stt_xe));
      moi.push({ ...giu, ...w, stt_xe: o.stt_xe }); con = con.filter((v) => !x.has(v)); giuCu++;
    }
    if (giuCu && !con.length) continue;
    const h = giuCu ? { ...w, stt_xe: xeChu(con) } : w;
    o = lay((r) => khoa(r) === khoa(h)) || lay((r) => r.ma_sp === h.ma_sp && !coKhoa.has(khoa(r)) && trungXe(r, h));
    const { _mo, ...giu } = o || {};
    moi.push(o ? { ...giu, ...h, gop: 1 } : { ...h, loi_ds: [], gop: 1 });
  }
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
  let cols = [], nhom = [];
  /** v1.40: chia bảng QC theo bộ lỗi — sản phẩm cùng danh sách lỗi thì chung 1 bảng, tên bảng theo đơn vị (Chai · Hũ, Lon, Ly, Bát…) */
  const boLoi = (ma) => dsCua(ma, 'qc_dau_vao').map((l) => kt(l.ten)).sort().join('|');
  const dvtCua = (ma) => String(spOf(ma)?.dvt || (S.cat.quy_cach_tp || []).find((q) => q.ma_btp === ma)?.dvt_btp || (loaiBB(ma) === 'lon' ? 'Lon' : 'Chai')).trim();
  function chiaNhom() {
    const hang = loi.qa.map((r, i) => [r, i]);
    if (!o.tachBang) { nhom = [{ ten: '', hang, cols: cotQA(loi.qa, [...new Set([...sps().map((p) => p.ma), ...loi.qa.map((r) => r.ma_sp)])].filter(Boolean)) }]; return; }
    const m = new Map();
    for (const h of hang) { const k = boLoi(h[0].ma_sp); (m.get(k) || m.set(k, []).get(k)).push(h); }
    nhom = [...m.values()].map((ds) => { const mas = [...new Set(ds.map(([r]) => r.ma_sp))];
      return { ten: [...new Set(mas.map(dvtCua))].join(' · '), hang: ds, cols: cotQA(ds.map(([r]) => r), mas) }; });
  }

  // ----- QC đầu vào -----
  const INFO = [['ngay_dg', 'Ngày đóng gói', 48], ['ngay_sx', 'Ngày sản xuất', 48], ['ten_sp', 'Tên sản phẩm', 90], ['ma_sp', 'Mã sản phẩm', 56], ['ma_lo', 'Mã lô', 50],
    ['stt_xe', 'STT xe SX', 62], ['kip_sx', 'Kíp SX', 38], ['tong_kiem', 'Số lượng tổng kiểm', 52]];
  const infoCell = (r, i, c) => {
    if (c === 'tong_kiem') return `<input class="nn-input dg-so${kiemOk(r.tong_kiem, r) ? '' : ' dg-bad'}" data-q="${i}" data-c="tong_kiem" data-t="num" inputmode="numeric" value="${esc(so(r.tong_kiem))}" title="Từ 0 đến ${fmtNum(kiemMax(r))} (${fmtNum(KIEM_MAX)} mỗi xe)" ${dis}>`;
    const v = c === 'ngay_dg' ? ngan(o.ngay()) : c === 'ngay_sx' ? ngan(r.ngay_sx) : c === 'ten_sp' ? tenSp(r.ma_sp) : r[c];
    return `<span class="dg-auto">${esc(v || '—')}</span>`;
  };
  function headQA(cols) {
    const coNhom = cols.some((c) => c.nhom), nRow = coNhom ? 3 : 2;
    const nhoms = []; for (const c of cols) { const last = nhoms.at(-1); if (last && last.nhom === c.nhom) last.n++; else nhoms.push({ nhom: c.nhom, n: 1 }); }
    const rs = (l) => `<th rowspan="${nRow}">${esc(l)}</th>`;
    return `<tr>${INFO.map(([, l]) => rs(l)).join('')}<th colspan="${cols.length}" class="dg-nhom">LỖI</th>${rs('Tổng lỗi')}${rs('Phần trăm lỗi (%)')}${rs('Ghi chú')}${rs('Số lượng dư')}${edit ? `<th rowspan="${nRow}"></th>` : ''}</tr>
      ${coNhom ? `<tr>${nhoms.map((g) => `<th colspan="${g.n}" class="dg-nhom">${esc(g.nhom || 'Khác')}</th>`).join('')}</tr>` : ''}
      <tr>${cols.map((c) => `<th class="dg-ten">${esc(isLoiKhac(c.ten) ? 'Khác' : c.ten)}</th>`).join('')}</tr>`;
  }
  function rowQA(r, i, cols) {
    const ok = apDung(r.ma_sp);
    return `<tr${r._mo ? ' class="dg-mo" title="Hàng này không còn khớp bảng sản lượng — chép số sang hàng đúng rồi xóa, hoặc sửa lại bảng sản lượng"' : ''}>
      ${INFO.map(([c, l]) => `<td data-l="${esc(l)}"${c === 'ten_sp' ? ' class="dg-rong"' : ''}>${infoCell(r, i, c)}</td>`).join('')}
      ${cols.map((c) => { const v = slCua(r, c.ten);
        return `<td data-l="${esc(isLoiKhac(c.ten) ? 'Khác' : c.ten)}">${ok.has(kt(c.ten)) || v != null
          ? `<input class="nn-input dg-so" list="${id}-1-20" data-q="${i}" data-loiten="${esc(c.ten)}" inputmode="numeric" value="${esc(so(v))}" ${dis}>` : '<span class="dg-off">·</span>'}</td>`; }).join('')}
      <td data-l="Tổng lỗi" class="num"><span class="dg-auto num" data-ta="${i}">${esc(so(tongLoi(r)))}</span></td>
      <td data-l="Phần trăm lỗi" class="num"><span class="dg-auto num" data-tl="${i}">${esc(tyLe(r))}</span></td>
      <td data-l="Ghi chú" class="dg-rong"><input class="nn-input" data-q="${i}" data-c="ghi_chu" value="${esc(r.ghi_chu ?? '')}" placeholder="${(r.loi_ds || []).some((x) => isLoiKhac(x.loi) && +x.sl > 0) ? 'Bắt buộc' : ''}" ${dis}></td>
      <td data-l="Số lượng dư"><input class="nn-input dg-so" data-q="${i}" data-c="du" data-t="num" inputmode="numeric" value="${esc(so(r.du))}" title="Ghi lại cho kế toán — không trừ vào tổng lỗi" ${dis}></td>
      ${edit ? `<td class="dg-act">${r._mo ? `<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-rmqa="${i}" aria-label="Xóa hàng">${icon('x', 14)}</button>` : ''}</td>` : ''}</tr>`;
  }
  function footQA(n) {
    const qa = n.hang.map(([r]) => r), cols = n.cols, tk = qa.reduce((a, r) => a + (+r.tong_kiem || 0), 0), tl = qa.reduce((a, r) => a + (tongLoi(r) || 0), 0);
    return `<tr><td colspan="${INFO.length - 1}" class="dg-rong" style="text-align:right">TỔNG</td><td class="num" data-l="Số lượng tổng kiểm">${fmtNum(tk)}</td>
      ${cols.map((c) => `<td class="num" data-l="${esc(isLoiKhac(c.ten) ? 'Khác' : c.ten)}">${fmtNum(qa.reduce((a, r) => a + (+slCua(r, c.ten) || 0), 0))}</td>`).join('')}
      <td class="num" data-l="Tổng lỗi">${fmtNum(tl)}</td><td class="num" data-l="Phần trăm lỗi">${tk > 0 ? `${fmtNum((tl / tk) * 100, 2)}%` : ''}</td><td class="dg-trong"></td><td class="num" data-l="Số lượng dư">${fmtNum(qa.reduce((a, r) => a + (+r.du || 0), 0))}</td>${edit ? '<td class="dg-trong"></td>' : ''}</tr>`;
  }
  const bangQA = () => {
    if (!loi.qa.length) return `<div class="t-cap" style="padding:8px 0">${sps().length ? 'Chưa có hàng — thêm dòng ở bảng sản lượng phía trên, mỗi dòng tự thành 1 hàng ở đây' : 'Chọn sản phẩm trước'}</div>`;
    return nhom.map((n, g) => {
      const ws = [...INFO.map((x) => x[2]), ...n.cols.map(() => 36), 40, 46, 60, 46, ...(edit ? [24] : [])];
      return `${n.ten ? `<div class="dg-bo">${esc(n.ten)}</div>` : ''}<div class="dg-wrap dg-scroll"><table class="dg-fit dg-qc">${colgroup(ws)}<thead>${headQA(n.cols)}</thead><tbody>${n.hang.map(([r, i]) => rowQA(r, i, n.cols)).join('')}</tbody><tfoot data-fqa="${g}">${footQA(n)}</tfoot></table></div>`;
    }).join('');
  };

  // ----- Lỗi trong quá trình đóng gói (giữ như cũ) -----
  const cotQT = o.muc ? [['_m', 'Dây chuyền / máy gây lỗi', 170, 'muc'], ['may_gay', 'Máy trong chuyền (không bắt buộc)', 170, 'may'], ...QT] : QT;
  const spQT = (r) => (o.muc ? o.muc.spCua(r) : sps());
  function cellQT(r, i, [c, , w, t]) {
    const st = `style="min-width:${w}px;width:100%"`, at = `data-b="qt" data-r="${i}" data-c="${c}"`;
    if (t === 'num') return `<input class="nn-input" ${st} ${at} data-t="num" inputmode="numeric" value="${esc(so(r[c]))}" ${dis}>`;
    if (t === 'list') return `<input class="nn-input" ${st} ${at} list="${dl(r.ma_sp)}" value="${esc(r[c] ?? '')}" placeholder="Chọn hoặc gõ lỗi" ${dis}>`;
    if (t === 'text') return `<input class="nn-input" ${st} ${at} value="${esc(r[c] ?? '')}" ${dis}>`;
    const opts = t === 'muc' ? o.muc.ds() : t === 'may' ? o.muc.mayCua(r._m) : spQT(r).map((p) => [p.ma, p.ten]); const cur = r[c] ?? '';
    if (t === 'may' && !opts.length) return '<span class="dg-off">—</span>';
    return `<select class="nn-input" ${st} ${at} ${dis}><option value="">—</option>
      ${cur && !opts.some(([v]) => v === cur) ? `<option value="${esc(cur)}" selected>${esc(t === 'may' ? r.may_gay_ten || cur : tenSp(cur))}</option>` : ''}
      ${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  }
  const bangQT = () => `<div class="nn-table-wrap"><table class="nn-table gc-tb"><thead><tr>${cotQT.map(([, l]) => `<th>${esc(l)}</th>`).join('')}${edit ? '<th></th>' : ''}</tr></thead><tbody>
    ${loi.qt.map((r, i) => `<tr>${cotQT.map((col) => `<td>${cellQT(r, i, col)}</td>`).join('')}${edit ? `<td><button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-rm="${i}" aria-label="Xóa dòng">${icon('x', 14)}</button></td>` : ''}</tr>`).join('')
      || `<tr><td colspan="${cotQT.length + 1}" class="muted">Không có lỗi</td></tr>`}</tbody></table></div>
    ${edit ? `<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-add style="margin:6px 0 10px">${icon('plus', 16)}Thêm dòng</button>` : ''}`;
  const tongHtml = () => [hienQT ? `SL lỗi tính OEE (lỗi trong quá trình): <b>${fmtNum(tongQT(loi))}</b>` : '', hienQA ? `lỗi QC đầu vào (chỉ ghi nhận): <b>${fmtNum(tongQA(loi))}</b>` : ''].filter(Boolean).join(' · ');

  function draw() {
    if (edit && hienQA) dongBoQA(loi, o.slRows());
    if (hienQA) chiaNhom();
    const mas = [...new Set([...sps().map((p) => p.ma), ...loi.qt.map((r) => r.ma_sp)])];
    box.innerHTML = `<datalist id="${id}-1-20">${Array.from({ length: 20 }, (_, k) => `<option value="${k + 1}">`).join('')}</datalist>
      ${mas.map((m) => `<datalist id="${dl(m)}">${loiCua(m, 'dong_goi').map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`).join('')}
      ${hienQA ? `<div class="t-cap" style="margin:4px 0"><b>Lỗi QC đầu vào đóng gói</b> — mỗi sản phẩm (cùng ngày SX, mã lô, kíp) 1 hàng, dù đóng gói mấy quy cách hay ở mấy dây chuyền (STT xe tự lấy từ bảng sản lượng); bấm ô lỗi chọn 1–20, trên 20 thì gõ số. SL tổng kiểm: tối đa ${fmtNum(KIEM_MAX)} mỗi xe. Số lượng dư: chỉ ghi lại cho kế toán, không trừ vào tổng lỗi.</div>
      <div data-qa>${bangQA()}</div>` : ''}
      ${hienQT ? `<div class="t-cap" style="margin:12px 0 4px"><b>Lỗi trong quá trình đóng gói</b> — tính vào SL lỗi của OEE</div>
      <div data-qt>${bangQT()}</div>` : ''}
      <div class="t-cap" data-tongloi>${tongHtml()}</div>`;
    $$('[data-t="num"], [data-loiten]', box).forEach((x) => bindNum(x, 'int'));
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
    chiaNhom();
    const q = box.querySelector('[data-qa]'); if (!q) return draw();
    q.innerHTML = bangQA();
    $$('[data-qa] [data-t], [data-qa] [data-loiten]', box).forEach((x) => bindNum(x, 'int'));
    const t = box.querySelector('[data-tongloi]'); if (t) t.innerHTML = tongHtml();
  }
  const paintQA = (i) => {
    const r = loi.qa[i];
    const a = box.querySelector(`[data-ta="${i}"]`); if (a) a.textContent = so(tongLoi(r));
    const b = box.querySelector(`[data-tl="${i}"]`); if (b) b.textContent = tyLe(r);
    box.querySelectorAll('[data-fqa]').forEach((f) => { const n = nhom[+f.dataset.fqa]; if (n) f.innerHTML = footQA(n); });
    const t = box.querySelector('[data-tongloi]'); if (t) t.innerHTML = tongHtml();
  };
  box.oninput = (e) => {
    const x = e.target;
    if (x.dataset.q != null) {
      const r = loi.qa[+x.dataset.q];
      if (x.dataset.loiten != null) {
        const ten = x.dataset.loiten, n = toInt(x.value);
        r.loi_ds = (r.loi_ds || []).filter((y) => kt(y.loi) !== kt(ten));
        if (n > 0) r.loi_ds.push({ loi: ten, sl: n });
      } else {
        const c = x.dataset.c; r[c] = x.dataset.t === 'num' ? toInt(x.value) : x.value;
      }
      paintQA(+x.dataset.q); o.onChange(); return;
    }
    if (x.dataset.b === 'qt' && x.tagName === 'INPUT') { const r = loi.qt[+x.dataset.r]; r[x.dataset.c] = x.dataset.t === 'num' ? toInt(x.value) : x.value; const t = box.querySelector('[data-tongloi]'); if (t) t.innerHTML = tongHtml(); o.onChange(); }
  };
  box.onchange = (e) => {
    const x = e.target;
    // v1.19: SL tổng kiểm ngoài khoảng cho phép -> báo và xóa ô
    if (x.dataset.q != null && x.dataset.c === 'tong_kiem') {
      const r = loi.qa[+x.dataset.q];
      if (!kiemOk(toInt(x.value), r)) {
        toast(`SL tổng kiểm phải từ 0 đến ${fmtNum(kiemMax(r))}`, 'warning');
        r.tong_kiem = null; x.value = ''; x.classList.remove('dg-bad'); paintQA(+x.dataset.q); o.onChange();
      }
      return;
    }
    if (x.dataset.b === 'qt' && x.tagName === 'SELECT') {
      const r = loi.qt[+x.dataset.r], c = x.dataset.c; r[c] = x.value;
      if (c === '_m') { delete r.may_gay; delete r.may_gay_ten; const ds = spQT(r); if (!ds.some((p) => p.ma === r.ma_sp)) r.ma_sp = ds[0]?.ma || ''; }
      if (c === 'may_gay') { if (x.value) r.may_gay_ten = x.selectedOptions[0].textContent; else { delete r.may_gay; delete r.may_gay_ten; } }
      draw(); o.onChange();
    }
  };
  box.onclick = (e) => {
    const add = e.target.closest('[data-add]');
    if (add) {
      const truoc = loi.qt.at(-1), dong = {};
      if (o.muc) { dong._m = truoc?._m || o.muc.ds()[0]?.[0]; if (!dong._m) return toast('Thêm dây chuyền / máy trước', 'warning'); }
      const sp = spQT(dong); dong.ma_sp = truoc && sp.some((p) => p.ma === truoc.ma_sp) ? truoc.ma_sp : sp.length === 1 ? sp[0].ma : '';
      loi.qt.push(dong); draw(); o.onChange(); return; }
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
  return `${qa.length ? `<div class="t-cap" style="margin-top:6px"><b>QC đầu vào đóng gói</b></div>${qa.map((r) => `${esc(r.ten_sp || tenSp(r.ma_sp))}${r.ma_lo ? ` · ${esc(r.ma_lo)}` : ''}${r.stt_xe ? ` · xe ${esc(r.stt_xe)}` : ''}${r.tong_kiem ? ` · kiểm ${fmtNum(r.tong_kiem)}` : ''}: ${(r.loi_ds || []).map((x) => `${esc(x.loi)} <b>${fmtNum(x.sl)}</b>`).join(', ') || '—'}${r.ty_le ? ` (${esc(r.ty_le)})` : ''}${+r.du > 0 ? ` · dư <b>${fmtNum(r.du)}</b>` : ''}${r.ghi_chu ? ` <span class="t-cap">(${esc(r.ghi_chu)})</span>` : ''}`).join('<br>')}` : ''}
    ${qt.length ? `<div class="t-cap" style="margin-top:6px"><b>Lỗi trong quá trình đóng gói</b></div>${qt.map((r) => `${esc(r.ten_sp || tenSp(r.ma_sp))}: ${esc(r.loi)} <b>${fmtNum(r.sl)}</b>${r.may_gay_ten ? ` <span class="t-cap">[${esc(r.may_gay_ten)}]</span>` : ''}${r.ghi_chu ? ` <span class="t-cap">(${esc(r.ghi_chu)})</span>` : ''}`).join('<br>')}` : ''}`;
}
