// BÁO CÁO GIAO CA (biểu mẫu GMP01-BM03-v00) cho bộ phận Sản xuất / Đóng gói.
// 1 báo cáo / bộ phận + ngày + ca + kíp. Lưu nháp sửa thoải mái; bấm "Gửi báo cáo" là xong và khóa (v1.7 — không còn bước nhận ca).
// Sản xuất: Năng suất / Chất lượng / Máy móc tự lấy từ phiếu ghi nhận vận hành. Đóng gói: năng suất nhập theo từng xe SX (mẫu Excel
// "Báo cáo số lượng đóng gói"), Tổng SKU / Tổng chai-hũ tự tính theo Quy cách đóng gói.
import { S, sb, cat, can, rpc, errText } from '../api.js';
import { loadCalc, groupEntries, entryLabel } from '../data.js';
import { esc, icon, today, addDays, hm, fmtNum, fmtGio, fmtDate, fmtDateTime, toInt, toNum, TINH_TRANG, isLoiKhac, GIAI_DOAN, LOI_KHAC, LOI_CHAO, noAccent, minutesBetween, nowHM, timeInRange, loaiNgayNghi, TEN_NGAY_NGHI } from '../lib.js';
import { $, el, toast, selectField, rangeField, dateField, bindNum, segmented, multiField, confirmBox, chonNhieu, openSheet } from '../ui.js';
import { go, drawHeader } from '../app.js';
import { lsSet } from '../store.js';
import { askText, historyHtml } from './form.js';
import { gopPhan } from './chia_dg.js';
import { selWrap, colgroup, xeKe, xeDs, chonXe, nutXe, tenTP, tpOf, tpCuaSp, tpChinhDs, tpNhieuBtp, heSoTong, tieuHao, laChao, QC_TAY, QC_TAY_NHAN, hoiQuyCach, hoiKipSX } from './sl_dg.js';
import { MAC_DINH, veBienBan, inCacTo } from './bienban.js';
import { veToPhu } from './bienban_phu.js';
import { layChuKy } from './chuky.js';

const MA_BM = 'GMP01-BM03-v00';
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export async function render(main, { params, q = {} }) {
  if (!params[0]) return list(main, q.bp || '');
  return editor(main, params[0] === 'moi' ? null : params[0], q.bp || '');
}

const tieuDe = (g) => `${cat.name('bo_phan', g.bo_phan_id)} · ${fmtDate(g.ngay)} · ${cat.name('ca', g.ca_id)}${g.kip_id ? ` · ${cat.name('kip', g.kip_id)}` : ''}`;
const TT = {
  nhap: ['info', 'edit', 'Nháp'],
  da_gui: ['success', 'pass', 'Đã gửi'],
  da_nhan: ['success', 'lock', 'Đã nhận ca'],
};
const ttBadgeGC = (g) => { const [tone, ic, t] = TT[g.trang_thai] || TT.nhap; return `<span class="nn-status nn-tone-${tone}">${icon(ic, 14)}${t}</span>`; };
const dsNhanh = (loai) => (S.cat.ds_nhap_nhanh || []).filter((x) => x.loai === loai && x.hoat_dong).sort((a, b) => a.thu_tu - b.thu_tu).map((x) => x.ten);

// ================= DANH SÁCH =================
/** v1.31: tổ trưởng / tổ phó xem được báo cáo ĐÃ GỬI của mọi bộ phận trong nhà máy (phiếu nháp của bộ phận khác bị ẩn ở máy chủ) */
const dsBoPhanGC = () => (can.giaoCa() ? S.cat.bo_phan.filter((b) => b.nha_may_id === S.nm && b.hoat_dong) : cat.boPhan());
/** Chọn để gộp PDF / ảnh / Zalo: chỉ báo cáo ĐÃ GỬI của Sản xuất, Đóng gói (Kỹ thuật chưa có biên bản A4) */
const duocChon = (g) => g.trang_thai !== 'nhap' && !cat.laKyThuat(g.bo_phan_id);

async function list(main, bp0) {
  const st = { from: addDays(today(), -6), to: today(), bp: dsBoPhanGC().some((b) => b.id === bp0) ? bp0 : '' };
  const chon = new Set();
  main.innerHTML = `<div class="page-head"><div><div class="t-page">Báo cáo giao ca</div><div class="muted">Biểu mẫu ${MA_BM} · Sản xuất / Đóng gói · Kỹ thuật</div></div>
    <div class="nn-row" style="padding:0">
    ${can.giaoCa() || (can.giaoCaKT() && cat.laKyThuat(st.bp)) ? `<a class="nn-btn nn-btn-primary nn-btn-lg" href="#/giao-ca/moi${st.bp ? `?bp=${st.bp}` : ''}">${icon('plus', 20)}Lập báo cáo giao ca</a>` : ''}</div></div>
    <div class="filters" data-f></div>
    <div class="gc-chon no-print" data-chon>
      <label class="gc-chon-all"><input type="checkbox" data-all>Chọn tất cả</label>
      <span class="t-cap" data-dem>Chưa chọn báo cáo nào</span>
      <span class="gc-chon-nut">
        <button class="nn-btn nn-btn-secondary nn-btn-md" data-do="pdf" disabled title="Gộp các báo cáo đã chọn thành 1 tệp PDF A4">${icon('download', 18)}Tải PDF</button>
        <button class="nn-btn nn-btn-secondary nn-btn-md" data-do="anh" disabled title="Mỗi biên bản 1 ảnh">${icon('copy', 18)}Tải ảnh</button>
        <button class="nn-btn nn-btn-secondary nn-btn-md" data-do="zalo" disabled>${icon('send', 18)}Gửi Zalo</button></span></div>
    <div data-body></div>`;
  $('[data-f]', main).append(
    rangeField({ from: st.from, to: st.to, onChange: (a, b) => { st.from = a; st.to = b; load(); } }),
    selectField({ label: 'Bộ phận', size: 'md', placeholder: 'Tất cả', value: st.bp, options: dsBoPhanGC().map((b) => ({ value: b.id, label: b.ten })), onChange: (v) => { st.bp = v; load(); } }),
  );
  let dsHienTai = [];
  const hopChon = () => dsHienTai.filter(duocChon);
  const capNhat = () => {
    const n = chon.size, tong = hopChon().length, all = $('[data-all]', main);
    $('[data-dem]', main).textContent = n ? `Đã chọn ${n} / ${tong} báo cáo` : tong ? `Chưa chọn báo cáo nào (${tong} báo cáo chọn được)` : 'Chưa có báo cáo đã gửi để chọn';
    all.checked = tong > 0 && n === tong; all.indeterminate = n > 0 && n < tong; all.disabled = !tong;
    main.querySelectorAll('[data-do]').forEach((b) => { b.disabled = !n; });
  };
  $('[data-all]', main).onchange = (e) => {
    chon.clear(); if (e.target.checked) hopChon().forEach((g) => chon.add(g.id));
    main.querySelectorAll('[data-pick]').forEach((x) => { x.checked = chon.has(x.dataset.pick); }); capNhat();
  };
  main.querySelector('[data-chon]').onclick = async (e) => {
    const b = e.target.closest('[data-do]'); if (!b || b.disabled) return;
    const ds = (await import('./giaoca_nhieu.js')).sapXep(dsHienTai.filter((g) => chon.has(g.id) && duocChon(g)));
    if (!ds.length) return;
    const tenLoc = [st.from, st.to, st.bp ? cat.name('bo_phan', st.bp) : ''];
    const m = await import('./giaoca_nhieu.js');
    if (b.dataset.do === 'zalo') return m.chiaSeNhieu(ds, layBienBan, tenLoc);
    if (ds.length > 40 && !(await confirmBox(`Có ${ds.length} báo cáo — tạo tệp có thể mất vài phút. Tiếp tục?`, { ok: 'Tiếp tục' }))) return;
    b.disabled = true;
    try { await (b.dataset.do === 'pdf' ? m.taiPdfNhieu(ds, layBienBan, tenLoc) : m.taiAnhNhieu(ds, layBienBan)); }
    catch (err) { toast(errText(err), 'danger'); } finally { capNhat(); }
  };
  async function load() {
    $('[data-body]', main).innerHTML = '<div class="empty">Đang tải…</div>';
    let q = sb.from('giao_ca').select('*').eq('nha_may_id', S.nm).gte('ngay', st.from).lte('ngay', st.to).order('ngay', { ascending: false });
    if (st.bp) q = q.eq('bo_phan_id', st.bp);
    const { data, error } = await q;
    if (error) { $('[data-body]', main).innerHTML = `<div class="empty">${esc(errText(error))}${/giao_ca/.test(error.message || '') ? ' — chạy lại file supabase/01_schema.sql bản mới' : ''}</div>`; return; }
    dsHienTai = data; chon.clear();
    $('[data-body]', main).innerHTML = data.length ? `<div class="list-cards">${data.map((g) => `<div class="gc-item">${duocChon(g)
      ? `<label class="gc-pick" title="Chọn báo cáo này"><input type="checkbox" data-pick="${g.id}" aria-label="Chọn báo cáo"></label>`
      : '<span class="gc-pick gc-pick-off" title="Chỉ chọn được báo cáo Sản xuất / Đóng gói đã gửi"></span>'}<a class="lc" href="#/giao-ca/${g.id}" style="text-decoration:none;color:inherit">
      <div class="lc-row"><b>${esc(tieuDe(g))}</b>${ttBadgeGC(g)}</div>
      <div class="t-cap">${g.luc_giao ? `Gửi: ${esc(cat.person(g.nguoi_giao) || '—')} · ${fmtDateTime(g.luc_giao)}` : `Nháp — ${esc(cat.person(g.nguoi_giao) || '')}`}</div>
      <div class="t-cap">${cat.laKyThuat(g.bo_phan_id) ? `${(g.kt?.may || []).filter((m) => m.trang_thai === 'hoat_dong').length} máy hoạt động · ${(g.kt?.su_co || []).length} sự cố${g.luc_nhan ? ` · Nhận ca: ${esc(cat.person(g.nguoi_nhan) || '')} ${fmtDateTime(g.luc_nhan)}` : ''}`
        : `${g.nang_suat.length} dòng năng suất · ${g.chat_luong.length} dòng lỗi · ${g.may_moc.length} lần dừng${g.da_hop ? ' · Đã họp giao ca' : ''}`}</div></a></div>`).join('')}</div>`
      : '<div class="empty">Chưa có báo cáo giao ca trong khoảng này</div>';
    $('[data-body]', main).onchange = (e) => { const p = e.target.closest('[data-pick]'); if (!p) return; if (p.checked) chon.add(p.dataset.pick); else chon.delete(p.dataset.pick); capNhat(); };
    capNhat();
  }
  load();
}

// ================= CỘT CÁC BẢNG =================
// [khóa, nhãn, độ rộng tối thiểu (px), kiểu]: text (tự xuống dòng) | num | auto (tự tính) | date | sel:<danh sách>
const COLS = {
  ns_sx: [['nd', 'Nội dung / sản phẩm', 220], ['ke_hoach', 'SL kế hoạch', 90, 'num'], ['hoan_thanh', 'SL hoàn thành', 90, 'num'], ['con_lai', 'SL còn lại', 80, 'auto']],
  // v1.8: mã thành phẩm theo danh mục Quy cách đóng gói (file QUI CÁCH ĐÓNG GÓI); ngày SX mặc định = ngày đóng gói
  // v1.9: Ca / Ngày đóng gói / Nhà máy lấy theo báo cáo; Tên SP = tên BTP trong Quy cách (bỏ chữ "BTP"), Mã SP tự theo tên;
  // Quy cách = chọn tên thành phẩm của sản phẩm đó; Tổng SKU = Thùng × số TP / thùng + Lẻ (lẻ = số thành phẩm); Tổng số lượng = SKU × số BTP / TP
  ns_dg: [['ca_dg', 'Ca đóng gói', 60, 'auto'], ['ngay_dg', 'Ngày đóng gói', 90, 'auto'], ['ngay_sx', 'Ngày sản xuất', 130, 'date'], ['ma_sp_hien', 'Mã sản phẩm', 90, 'auto'],
    ['ma_sp', 'Tên sản phẩm', 190, 'sel:btp'], ['ma_lo', 'Mã lô', 70], ['stt_xe', 'STT xe SX', 90, 'xe'], ['kip_sx', 'Kíp SX', 90, 'sel:kip'], ['ma_don_hang', 'Mã đơn hàng', 90], ['ma_tp', 'Quy cách đóng gói', 210, 'sel:tpsp'],
    ['thung', 'Thùng', 70, 'num'], ['le', 'Lẻ', 60, 'num'], ['tong_sku', 'Tổng SKU', 90, 'tay'], ['tong_chai', 'Tổng số lượng', 100, 'tay'], ['nha_may', 'Nhà máy', 100, 'auto']],
  // v1.31: khung "Hàng QC lần 2" (chỉ Đóng gói, bấm mới hiện): ghi riêng, không cộng vào Năng suất
  qc2: [['ma_sp', 'Tên BTP', 190, 'sel:btp'], ['ngay_sx', 'Ngày sản xuất', 130, 'date'], ['ma_tp', 'Quy cách đóng gói', 210, 'sel:tpsp'], ['thung', 'Số thùng', 70, 'num'], ['le', 'Lẻ', 60, 'num'],
    ['tong_sku', 'Tổng SKU', 90, 'tay'], ['tong_chai', 'Tổng sản lượng', 100, 'tay']],
  // v1.8: lỗi sản phẩm (chuyển từ phiếu sang) — mỗi giai đoạn 1 bảng; tên lỗi chọn trong danh mục hoặc gõ tay
  // v1.10: lỗi trong quá trình đóng gói ghi giống lỗi trong quá trình sản xuất (cl_sx)
  cl_sx: [['sp', 'Sản phẩm', 170, 'sel:spca'], ['loi', 'Lỗi', 200, 'list:loi'], ['sl', 'SL lỗi', 80, 'num'], ['ghi_chu', 'Ghi chú', 160]],
  // v1.10: lỗi nguyên liệu trước sản xuất — truy nguồn gốc (lô, ngày nhập, ngày SX của chai, nắp…); 1 dòng nhiều lỗi, mỗi lỗi 1 số lượng
  cl_nl: [['loai_nl', 'Loại NL / bao bì', 130, 'list:loai_nl'], ['ncc', 'Nhà cung cấp', 140], ['lo_nl', 'Lô NL', 90], ['ngay_nhap', 'Ngày nhập', 130, 'date'],
    ['ngay_sx_nl', 'Ngày SX của NL', 130, 'date'], ['sp', 'Sản phẩm đang chạy', 170, 'sel:sp'], ['loi_ds', 'Lỗi · số lượng', 290, 'loids'], ['tong_loi', 'Tổng SL lỗi', 80, 'auto'], ['ghi_chu', 'Ghi chú', 150]],
  // v1.10: QA đầu vào đóng gói theo file "CÁC LOẠI LỖI VÀ CÁCH GHI CHO QC ĐẦU VÀO ĐÓNG GÓI": yến lon (mẻ pha chế) / yến chai (mã lô).
  // Loại lon / chai theo Danh mục → Bán thành phẩm; danh sách lỗi theo loại (Danh mục → Danh sách nhập nhanh)
  cl_qa: [['ngay_dg', 'Ngày đóng gói', 90, 'auto'], ['ngay_sx', 'Ngày SX', 130, 'date'], ['ma_sp_hien', 'Mã SP', 80, 'auto'], ['ma_sp', 'Tên sản phẩm', 190, 'sel:btp'],
    ['loai_bb', 'Loại', 60, 'auto'], ['ma_lo', 'Mã lô / Mẻ pha chế', 90], ['stt_xe', 'STT xe SX', 90, 'xe'], ['kip_sx', 'Kíp SX', 90, 'sel:kip'],
    ['tong_kiem', 'SL tổng kiểm', 90, 'num'], ['loi_ds', 'Lỗi · số lượng', 290, 'loids'], ['tong_loi', 'Tổng lỗi', 70, 'auto'],
    ['ty_le', 'Tỷ lệ lỗi', 70, 'auto'], ['ghi_chu', 'Ghi chú', 140], ['du', 'Số lượng dư', 64, 'num']],   // v1.39: số dư ghi cho kế toán, không trừ vào lỗi
  // v1.10: người vắng / tăng ca chọn theo danh mục Nhân sự theo ca (lọc nhà máy + bộ phận + ca) hoặc gõ tay
  vg: [['ns', 'Người vắng', 200, 'list:nsca'], ['loai', 'Hình thức', 150, 'sel:vang'], ['so_gio', 'Số giờ nghỉ', 80, 'dec'], ['ly_do', 'Lý do', 160]],
  mm: [['tb', 'Line / thiết bị', 180], ['loi', 'Tình trạng / lỗi', 180], ['gio', 'Khung giờ', 100], ['phut', 'Dừng (phút)', 70, 'num'], ['xu_ly', 'Xử lý', 110], ['ghi_chu', 'Ghi chú', 150]],
  // v1.18: 1 dòng chọn được nhiều người cùng số giờ + lý do (bấm ô -> tích danh sách); khi lưu tách lại mỗi người 1 dòng
  tc: [['ns_ds', 'Người tăng ca', 240, 'multi:nsca'], ['gio', 'Số giờ', 80, 'listdec:gio_tc'], ['ly_do', 'Lý do tăng ca', 200, 'list:ly_do_tang_ca'], ['ghi_chu', 'Ghi chú (bắt buộc khi lý do khác)', 180]],
  // v1.12: kỷ luật lao động theo từng người — 1 người nhiều lỗi
  kl: [['ns', 'Người vi phạm', 200, 'list:nsca'], ['loi', 'Lỗi vi phạm', 300, 'chk:loi_ky_luat'], ['ghi_chu', 'Ghi chú (bắt buộc khi lỗi khác)', 200]],
};
const TONG = { qc2: [['thung', 'Thùng'], ['tong_sku', 'SKU'], ['tong_chai', 'Chai/hũ']], ns_sx: [['hoan_thanh', 'SL hoàn thành']], ns_dg: [['thung', 'Thùng'], ['tong_sku', 'SKU'], ['tong_chai', 'Chai/hũ']], cl_sx: [['sl', 'SL lỗi']], cl_nl: [['tong_loi', 'SL lỗi']], cl_qa: [['tong_kiem', 'Tổng kiểm'], ['tong_loi', 'SL lỗi']], mm: [['phut', 'Dừng (phút)']], tc: [['gio', 'Giờ tăng ca']], kl: [], vg: [['so_gio', 'Giờ nghỉ']] };
// v1.14: ô tự tính nhưng sửa tay được (để trống = theo công thức)
const TAYK = { tong_sku: 'sku_tay', tong_chai: 'sl_tay' };
// v1.33: cột lỗi của tờ kiểm soát lỗi QC theo mẫu giấy: [tên lỗi trong app, chữ trên tờ, nhóm cột]
const TO_LOI = {
  chai: { ten: 'YẾN', ma: 'GMP 01-BM-07', hl: '03-05-2025', rong: 36, loi: [
    ['Chấm đen', 'Chấm đen', 'Dị vật'], ['Côn trùng', 'Côn trùng', 'Dị vật'], ['Gỗ/giấy/bao tay/kim loại, thủy tinh, nhựa', 'Gỗ, giấy, Nhựa cao su, kim loại/ Thủy tinh', 'Dị vật'], ['Phế phẩm (lông, trứng…)', 'Phế phẩm (lông, trứng, chân đông trùng)', 'Dị vật'],
    ['Hụt nước', 'Hụt nước', 'Thiếu nguyên liệu'], ['Ít yến', 'Ít yến', 'Thiếu nguyên liệu'], ['Nhiều yến', 'Nhiều yến', 'Thiếu nguyên liệu'], ['Thiếu/dư nguyên liệu', 'Thiếu nguyên liệu', 'Thiếu nguyên liệu'],
    ['Ngoại quan (dơ, trầy…)', 'Ngoại quan (dơ, trầy..)', 'Nắp'], ['Bung, lỏng nắp', 'Bung, lỏng nắp', 'Nắp'], ['Nắp phồng', 'Nắp phồng', 'Nắp'], ['Nắp dính dị vật (đông trùng…)', 'Nắp dính dị vật (đông trùng, sâm..)', 'Nắp'], ['Nắp bị rỉ sét', 'Nắp bị rỉ sét', 'Nắp'],
    ['Bể, vỡ, nứt, đục, dị vật (chấm đen…)', 'Bể, vỡ, nứt, đục, chấm đen…', 'Chai']] },
  lon: { ten: 'YẾN LON', ma: 'GMP 01-BM-07', hl: '03-05-2025', rong: 46, loi: ['Cấn-móp xì rỉ', 'Căng, phồng lon', 'Lỗi ghép mí', 'Móp-xước trầy nặng', 'Lon nhẹ, hụt nước, thiếu trọng lượng', 'Dư trọng lượng', 'Móp trầy xước nhẹ', 'In code thiếu, sai, mờ nét', 'Màng bát, lon mềm', 'Ngoại quan dơ']
    .map((t) => [t, t, 'Ngoại quan']) },
  chao: { ten: 'BÁT CHÁO', ma: '', hl: '' },
};
const VANG = { ca_ngay: 'Nghỉ cả ngày', nua_buoi: 'Nghỉ nửa buổi', gio: 'Xin nghỉ theo giờ' };
/** 2 giai đoạn lỗi theo bộ phận */
const gdOf = (dg) => (dg ? ['qc_dau_vao', 'dong_goi'] : ['nguyen_lieu', 'san_xuat']);

/** Lấy số từ các phiếu ghi nhận vận hành của bộ phận + ngày + ca (+ kíp). Đóng gói: năng suất nhập theo xe nên không ghi đè. */
async function tuPhieu(g) {
  const dg = cat.laDongGoi(g.bo_phan_id);
  const rows = (await loadCalc(g.ngay, g.ngay, { force: true }))
    .filter(({ p }) => p.bo_phan_id === g.bo_phan_id && p.ca_id === g.ca_id && (!g.kip_id || !p.kip_id || p.kip_id === g.kip_id));
  const ns = [], cl = [], mm = [], qa = [];
  let coLoiDG = false;
  for (const e of groupEntries(rows)) {
    const { p, c } = e.rep;
    const sp = cat.name('san_pham', p.san_pham_id) || 'Chưa chọn sản phẩm', ten = entryLabel(e);
    if (!dg) ns.push({ nd: `${sp} — ${ten}`, ke_hoach: p.sl_ke_hoach ?? null, hoan_thanh: c.good ?? null });
    // v1.13: phiếu Đóng gói có sản lượng theo sản phẩm / lô / xe -> chép sang Năng suất
    else for (const r of p.sl_dg || []) ns.push({ ngay_sx: r.ngay_sx || g.ngay, ma_sp: r.ma_sp || '', ma_lo: r.ma_lo || '', stt_xe: r.stt_xe || '', kip_sx: r.kip_sx || '', ma_tp: r.ma_tp || '', thung: r.thung ?? null, le: r.le ?? null,
      sku_tay: r.sku_tay ?? null, sl_tay: r.sl_tay ?? null, ...(r.chung ? { chung: r.chung, goc: r.goc } : {}) });
    // v1.14: phiếu Đóng gói ghi lỗi QC đầu vào + lỗi trong quá trình đóng gói -> chép sang 2 bảng lỗi
    const ldg = dg && p.loi_dg && typeof p.loi_dg === 'object' ? p.loi_dg : null;
    if (ldg && ((ldg.qa || []).length || (ldg.qt || []).length)) {
      coLoiDG = true;
      for (const r of ldg.qa || []) qa.push({ gd: gdOf(dg)[0], ngay_sx: r.ngay_sx || '', ma_sp: r.ma_sp || '', ma_lo: r.ma_lo || '', stt_xe: r.stt_xe || '', kip_sx: r.kip_sx || '',
        ...(r.so_lop != null ? { so_lop: r.so_lop } : {}), du: r.du ?? null, tong_kiem: r.tong_kiem ?? null, loi_ds: (r.loi_ds || []).map((x) => ({ loi: x.loi || '', sl: x.sl ?? null })), ghi_chu: r.ghi_chu || '' });
      for (const r of ldg.qt || []) cl.push({ gd: gdOf(dg)[1], sp: r.ma_sp || '', loi: r.loi || '', sl: r.sl ?? null, ghi_chu: r.ghi_chu || '' });
      for (const ch of e.children) for (const s of (ch.p.dung_may || []).filter((x) => x.goc !== false).sort((a, b) => (a.gio_bd > b.gio_bd ? 1 : -1))) {
        mm.push({ tb: cat.mayLabel(ch.p.may_id), loi: s.ten_loi || '', gio: `${hm(s.gio_bd)}–${hm(s.gio_kt)}`, phut: s.phut ?? null, xu_ly: TINH_TRANG[s.tinh_trang]?.label || '', ghi_chu: s.ghi_chu || '', ...(e.kind === 'chuyen' && e.line ? { dc: e.line.ten } : {}) });
      }
      continue;
    }
    const loi = (p.loi_sp || []).length ? p.loi_sp : ((+p.sl_loi_kd || 0) + (+p.sl_loi_qt || 0) ? [{ ten: 'Lỗi (chưa phân loại)', so_luong: (+p.sl_loi_kd || 0) + (+p.sl_loi_qt || 0) }] : []);
    const maSp = S.cat.byId.san_pham[p.san_pham_id]?.ma || '';
    /* v1.30.2: phiếu chỉ ghi tổng số lỗi (chưa có loại) -> dòng để TRỐNG loại lỗi, tổ trưởng bắt buộc chọn trước khi gửi */
    for (const x of loi) cl.push({ gd: gdOf(dg)[1], sp: maSp, loi: x.ten === 'Lỗi (chưa phân loại)' ? '' : x.ten, sl: x.so_luong, ghi_chu: x.ghi_chu || '' });
    for (const ch of e.children) for (const s of (ch.p.dung_may || []).filter((x) => x.goc !== false).sort((a, b) => (a.gio_bd > b.gio_bd ? 1 : -1))) {
      mm.push({ tb: cat.mayLabel(ch.p.may_id), loi: s.ten_loi || '', gio: `${hm(s.gio_bd)}–${hm(s.gio_kt)}`, phut: s.phut ?? null, xu_ly: TINH_TRANG[s.tinh_trang]?.label || '', ghi_chu: s.ghi_chu || '', ...(e.kind === 'chuyen' && e.line ? { dc: e.line.ten } : {}) });
    }
  }
  // v1.44: phiếu chia 1 hàng cho nhiều chuyền -> gộp lại đúng số đã ghi
  if (dg) ns.splice(0, ns.length, ...gopPhan(ns).map(({ chung, goc, _ms, ...r }) => r));
  return { nang_suat: dg && !ns.length ? null : ns, chat_luong: cl, qa: coLoiDG ? qa : null, may_moc: mm, so_phieu: groupEntries(rows).length };
}

// ================= LẬP / XEM BÁO CÁO =================
async function editor(main, id, bp0 = '') {
  let g;
  if (id) {
    const { data, error } = await sb.from('giao_ca').select('*').eq('id', id).maybeSingle();
    if (error || !data) { main.innerHTML = `<div class="empty">${esc(error ? errText(error) : 'Không tìm thấy báo cáo giao ca')}</div>`; return; }
    g = data;
    if (cat.laKyThuat(g.bo_phan_id)) return (await import('./giaoca_kt.js')).editorKT(main, g);
  } else {
    if (cat.laKyThuat(bp0)) return (await import('./giaoca_kt.js')).editorKT(main, null, bp0);
    if (!can.giaoCa()) { main.innerHTML = '<div class="empty">Chỉ tổ trưởng, quản lý hoặc admin được lập báo cáo giao ca</div>'; return; }
    const bp = cat.boPhan().some((b) => b.id === bp0) ? bp0 : S.profile.bo_phan_id && cat.boPhan().some((b) => b.id === S.profile.bo_phan_id) ? S.profile.bo_phan_id : cat.boPhan()[0]?.id || '';
    g = { ngay: today(), ca_id: '', kip_id: '', bo_phan_id: bp, nha_may_id: S.nm, trang_thai: 'nhap', nang_suat: [], chat_luong: [], may_moc: [], con_nguoi: {}, ve_sinh: {}, can_chu_y: '', da_hop: false };
    // v1.18: báo cáo mới tự điền kíp của tài khoản (Danh mục → Nhân sự → Kíp); ca = ca của kíp -> ca của tài khoản -> ca đang chạy theo giờ. Sửa được.
    const k0 = cat.kipCuaToi(S.nm), cas = cat.ca(bp), now = nowHM();
    if (k0) g.kip_id = k0.id;
    g.ca_id = (k0?.ca_id && cas.find((c) => c.id === k0.ca_id)?.id) || (S.profile.ca_id && cas.find((c) => c.id === S.profile.ca_id)?.id)
      || cas.find((c) => timeInRange(now, hm(c.gio_bd), hm(c.gio_kt)))?.id || '';
  }
  g.con_nguoi ||= {}; g.ve_sinh ||= {};
  const cn = g.con_nguoi;
  cn.tang_ca ||= []; cn.ky_luat ||= 'tot'; cn.ky_luat_loi ||= []; cn.ky_luat_nguoi ||= []; cn.vang_ds ||= [];
  // v1.8: lỗi sản phẩm tách 2 bảng theo giai đoạn (dòng cũ chưa có giai đoạn -> bảng "trong quá trình")
  const splitCL = () => {
    const [a, b] = gdOf(cat.laDongGoi(g.bo_phan_id));
    // v1.10: bảng giai đoạn 1 (NL / QA đầu vào) ghi nhiều lỗi trên 1 dòng -> chuyển dòng cũ (1 lỗi / dòng) sang danh sách lỗi
    g.loi1 = (g.chat_luong || []).filter((r) => r.gd === a).map((r) => (r.loi_ds ? r : { ...r, ma_sp: r.ma_sp || r.sp, loi_ds: r.loi ? [{ loi: r.loi, sl: r.sl ?? null }] : [] }));
    /* v1.30.2: báo cáo còn nháp có dòng cũ "Lỗi (chưa phân loại)…" -> bỏ chữ đó, để trống cho tổ trưởng chọn lại loại lỗi */
    const sua = can.giaoCa() && (!id || g.trang_thai === 'nhap');
    g.loi2 = (g.chat_luong || []).filter((r) => r.gd !== a).map((r) => ({ ...r, gd: b, ...(sua && /^Lỗi \(chưa phân loại\)/.test(r.loi || '') ? { loi: '' } : {}) }));
  };
  splitCL();
  const tenNs = (x) => (S.cat.byId.nhan_su?.[x] ? cat.person(x) : x);
  cn.vang_ds.forEach((r) => { r.ns = tenNs(r.ns); }); cn.tang_ca.forEach((r) => { r.ns = tenNs(r.ns); }); cn.ky_luat_nguoi = cn.ky_luat_nguoi.map(tenNs);
  // v1.18: tăng ca gộp những người cùng số giờ + lý do + ghi chú vào 1 dòng để sửa; lưu vẫn mỗi người 1 dòng (báo cáo, Excel không đổi)
  const tcRows = [];
  for (const r of cn.tang_ca) {
    const key = [r.gio ?? '', r.ly_do || '', r.ghi_chu || ''].join('|');
    let d = tcRows.find((x) => x._k === key);
    if (!d) tcRows.push(d = { _k: key, ns_ds: [], gio: r.gio ?? null, ly_do: r.ly_do || '', ghi_chu: r.ghi_chu || '' });
    if (r.ns && !d.ns_ds.includes(r.ns)) d.ns_ds.push(r.ns);
  }
  tcRows.forEach((r) => { delete r._k; });
  const tachTC = (rows) => rows.flatMap((r) => (r.ns_ds?.length ? r.ns_ds : ['']).map((ns) => ({ ns, gio: r.gio ?? null, ly_do: r.ly_do || '', ghi_chu: r.ghi_chu || '' })));
  // v1.42: ngày nghỉ (Chủ nhật / lễ) — ai đi làm đều là tăng ca, không có Định biên / Vắng
  const nghi = () => loaiNgayNghi(g.ngay, cn);
  if (cn.dinh_bien == null && cn.dinh_bien_goc != null) cn.dinh_bien = cn.dinh_bien_goc;
  const tongNghi = () => { const ds = tachTC(tcRows).filter((r) => r.ns); return { nguoi: new Set(ds.map((r) => r.ns)).size, gio: ds.reduce((a, r) => a + (+r.gio || 0), 0) }; };
  const dongDauCN = () => { if (!nghi()) return null; const x = tongNghi(); return `Tăng ca ${nghi() === 'le' ? 'ngày lễ' : TEN_NGAY_NGHI[nghi()]}: ${fmtNum(x.nguoi)} người · ${fmtGio(x.gio)} giờ`; };
  // v1.12: kỷ luật ghi theo từng người (mỗi người nhiều lỗi, ghi chú riêng). Báo cáo cũ (gom chung) -> mỗi người 1 dòng cùng các lỗi đã chọn
  if (!Array.isArray(cn.ky_luat_ds)) {
    cn.ky_luat_ds = cn.ky_luat_nguoi.length ? cn.ky_luat_nguoi.map((ns) => ({ ns, loi: [...cn.ky_luat_loi], ghi_chu: cn.ky_luat_ghi_chu || '' }))
      : cn.ky_luat_loi.length ? [{ ns: '', loi: [...cn.ky_luat_loi], ghi_chu: cn.ky_luat_ghi_chu || '' }] : [];
  }
  (g.nang_suat || []).forEach((r) => { if (!r.ma_sp && r.ma_tp) r.ma_sp = tpOf(r.ma_tp)?.ma_btp || ''; });
  let nm = g.nha_may_id || S.nm;
  // v1.31: tổ trưởng / tổ phó chỉ SỬA báo cáo của bộ phận mình (xem được của bộ phận khác)
  const boPhanCuaToi = !can.boPhanRieng() || g.bo_phan_id === S.profile.bo_phan_id;
  const canEdit = can.giaoCa() && (!id || (g.trang_thai === 'nhap' && boPhanCuaToi));
  // v1.31: báo cáo ĐÃ GỬI vẫn sửa được phần 3. Con người (lưu bằng nút "Lưu phần Con người", máy chủ ghi nhật ký)
  const canCN = canEdit || (!!id && g.trang_thai !== 'nhap' && can.giaoCa() && boPhanCuaToi);
  const CN_KEYS = ['vg', 'tc', 'kl'];
  let ed = canEdit;   // quyền sửa của bảng đang vẽ (tbl() đặt lại theo từng bảng)
  const logs = id ? ((await sb.from('nhat_ky').select('*').eq('phieu_id', id).order('luc', { ascending: false }).limit(100)).data || []) : [];

  // --- danh sách chọn
  const qcList = () => (S.cat.quy_cach || []).filter((q) => q.nha_may_id === nm && q.hoat_dong);
  const spList = () => S.cat.san_pham.filter((p) => p.nha_may_id === nm && p.hoat_dong);
  const nsList = () => S.cat.nhan_su.filter((n) => n.hoat_dong && n.nha_may_id === nm)
    .sort((a, b) => (a.bo_phan_id === g.bo_phan_id ? 0 : 1) - (b.bo_phan_id === g.bo_phan_id ? 0 : 1) || a.ho_ten.localeCompare(b.ho_ten, 'vi'));
  /** v1.10: nhân sự theo ca (Danh mục → Nhân sự theo ca) lọc nhà máy + bộ phận + ca; chưa khai thì dùng danh sách tài khoản */
  const nsCa = () => {
    let ds = (S.cat.nhan_su_ca || []).filter((n) => n.hoat_dong && n.nha_may_id === nm && n.bo_phan_id === g.bo_phan_id);
    // v1.28: báo cáo đã chọn kíp (và kíp đó có người khai trong Nhân sự theo ca) -> chỉ hiện người đúng kíp
    const kipLoc = !!g.kip_id && ds.some((n) => n.kip_id === g.kip_id);
    if (kipLoc) ds = ds.filter((n) => n.kip_id === g.kip_id);
    const theoCa = ds.filter((n) => !n.ca_id || n.ca_id === g.ca_id);
    const list = (theoCa.length ? theoCa : ds).sort((a, b) => (a.thu_tu - b.thu_tu) || a.ho_ten.localeCompare(b.ho_ten, 'vi')).map((n) => (n.ma_nv ? `${n.ho_ten} - ${n.ma_nv}` : n.ho_ten));
    // v1.11: thêm tài khoản app đúng bộ phận + ca (tab Nhân sự có cột Ca)
    // v1.30: CHỈ nhân sự theo ca của kíp (bỏ hẳn nhân sự tài khoản). Kíp chưa khai ai thì lấy người cùng bộ phận + ca (vẫn không có tài khoản).
    return [...new Set(list)];
  };
  /** Loại bao bì của sản phẩm (mã BTP): Danh mục → Bán thành phẩm; chưa khai thì đoán theo ĐVT / tên có chữ "lon" */
  const loaiBB = (ma) => {
    if (!ma) return '';
    const sp = S.cat.san_pham.find((x) => x.ma === ma && x.nha_may_id === nm) || S.cat.san_pham.find((x) => x.ma === ma);
    if (sp?.loai_bao_bi) return sp.loai_bao_bi;
    const q = (S.cat.quy_cach_tp || []).find((x) => x.ma_btp === ma);
    return /^lon$/i.test(String(q?.dvt_btp || sp?.dvt || '').trim()) || /(^|\s)lon(\s|$)/i.test(btpName(ma)) ? 'lon' : 'chai';
  };
  /** v1.12: đổi nhà máy (admin tổng): bộ phận / ca / kíp lấy theo tên tương ứng ở nhà máy mới */
  const kipList = () => (can.moiNhaMay() ? (S.cat.kip || []).filter((k) => k.hoat_dong).sort((a, b) => (a.thu_tu ?? 0) - (b.thu_tu ?? 0)) : cat.kip(nm));
  function doiNM(v) {
    if (!v || v === nm) return;
    const bpTen = cat.name('bo_phan', g.bo_phan_id), caTen = cat.name('ca', g.ca_id);
    nm = v; g.nha_may_id = v; S.nm = v; lsSet('nm', v); drawHeader();
    g.bo_phan_id = cat.boPhan().find((b) => b.ten === bpTen)?.id || cat.boPhan()[0]?.id || '';
    g.ca_id = cat.ca(g.bo_phan_id).find((c) => c.ten === caTen)?.id || ''; g.kip_id = '';
  }
  const nmField = () => (can.moiNhaMay() && !id && S.cat.nha_may.filter((n) => n.hoat_dong).length > 1
    ? selectField({ label: 'Nhà máy', value: nm, req: true, options: S.cat.nha_may.filter((n) => n.hoat_dong).map((n) => ({ value: n.id, label: n.ten })),
      onChange: async (v) => { doiNM(v); g.nang_suat = []; g.chat_luong = []; splitCL(); await napSpCa(); build(); } })
    : el(`<div class="nn-field"><span class="nn-label">Nhà máy</span><span class="chip dept" style="height:40px">${esc(cat.name('nha_may', nm))}</span></div>`));
  const SEL = {
    sp: () => spList().map((p) => [p.ma, `${p.ma} · ${p.ten}`]),
    // v1.12: lỗi trong quá trình: chỉ sản phẩm có phiếu ghi nhận vận hành của ngày + ca + bộ phận này (chưa có phiếu nào thì hiện tất cả)
    spca: () => { const all = spList().map((p) => [p.ma, `${p.ma} · ${p.ten}`]); return spCa.size ? all.filter(([m]) => spCa.has(m)) : all; },
    kip: () => [...cat.kip(nm).map((k) => [k.ten, k.ten]), [QC_TAY, '✎ Nhập tay…']],   // v1.29: kíp SX gõ tự do
    loi_ky_luat: () => [...new Set([...dsNhanh('loi_ky_luat'), ...cn.ky_luat_ds.flatMap((r) => r.loi || [])])].map((x) => [x, x]),
    qc: () => qcList().map((q) => [q.ten, `${q.ten} (${+q.sku_thung}×${+q.chai_sku})`]),
    ns: () => nsList().map((n) => [n.id, `${n.ho_ten} · ${n.ma_nv}`]),
    tp: () => tpChinhDs().filter((q) => q.hoat_dong).map((q) => [q.ma_tp, `${q.ma_tp} · ${q.ten_tp}`]),
    btp: () => { const all = btpList(); return [...all.filter(([m]) => spCa.has(m)).map(([m, t]) => [m, `★ ${t}`]), ...all.filter(([m]) => !spCa.has(m))]; },
    tpsp: (r) => [...(r?.ma_sp ? tpCuaSp(r.ma_sp) : tpChinhDs().filter((q) => q.hoat_dong)).map((q) => [q.ma_tp, tenTP(q)]), [QC_TAY, QC_TAY_NHAN]],   // v1.24: thành phẩm theo BTP chính; v1.28: thêm "Nhập tay"
    vang: () => Object.entries(VANG),
  };
  /** Sản phẩm (BTP) trong Quy cách đóng gói: [mã, tên bỏ chữ "BTP"] */
  const btpName = (ma) => { const q = (S.cat.quy_cach_tp || []).find((x) => x.ma_btp === ma); return q ? String(q.ten_btp || '').replace(/^BTP\s+/i, '') : cat.name('san_pham', S.cat.san_pham.find((x) => x.ma === ma)?.id) || ma; };
  /** v1.39: tên bán thành phẩm IN ra giấy / tin nhắn: đúng tên trong Danh mục → Bán thành phẩm (giữ chữ "BTP"); màn hình không đổi */
  const btpKhai = (ma) => (ma && (S.cat.ban_thanh_pham || []).find((x) => x.ma === ma)?.ten) || '';
  const btpIn = (ma) => btpKhai(ma) || (S.cat.quy_cach_tp || []).find((x) => x.ma_btp === ma)?.ten_btp || btpName(ma);
  /** Sản xuất: ô Nội dung bắt đầu bằng tên sản phẩm ("Tên — chuyền / máy") -> thay bằng tên bán thành phẩm cùng mã */
  const ndIn = (nd) => {
    const s = String(nd || ''), i = s.indexOf(' — '), t = (i < 0 ? s : s.slice(0, i)).trim();
    const ten = btpKhai(S.cat.san_pham.find((x) => x.ten === t && x.nha_may_id === nm)?.ma);
    return ten ? `${ten}${i < 0 ? '' : s.slice(i)}` : s;
  };
  // v1.32: đơn vị cho biên bản / Zalo — số thành phẩm theo ĐVT thành phẩm (lốc, hộp…), tổng theo ĐVT bán thành phẩm (chai, hũ…).
  // Quy cách gõ tự do thì số thành phẩm không có đơn vị.
  const chuThuong = (v) => String(v || '').trim().toLowerCase();
  // v1.36: quy cách gõ tay có chữ "Lốc" (vd "… - Lốc 6 - USA") thì đơn vị là lốc
  const dvTP = (maTp) => chuThuong(tpOf(maTp)?.dvt_tp) || (!tpOf(maTp) && /(^|-)\s*lốc(\s|$)/i.test(String(maTp || '')) ? 'lốc' : '');
  const dvBTP = (maTp, maSp) => { const q = tpOf(maTp); if (q && tpNhieuBtp(maTp)) return chuThuong(q.dvt_tp); return chuThuong(q?.dvt_btp || (S.cat.quy_cach_tp || []).find((x) => x.ma_btp === maSp)?.dvt_btp); };
  const soDv = (v, dv) => (v == null || v === '' ? '' : `${fmtNum(+v)}${dv ? ` ${dv}` : ''}`);
  /** [[đơn vị, số]] -> "5.761 lốc · 875 hộp" (không cộng khác đơn vị) */
  const gopDv = (ds) => { const m = new Map(); for (const [dv, v] of ds) if (v != null) m.set(dv, (m.get(dv) || 0) + (+v || 0)); return [...m].map(([dv, v]) => soDv(v, dv)).join(' · '); };
  /**
   * v1.36: thành phẩm báo cáo theo CHAI: mọi "… - L6" và ĐÚNG 5 tên "… - Lốc 6" dưới đây (tên có đuôi như "Lốc 6 - USA" vẫn là lốc),
   * kể cả quy cách gõ tay. Lốc 6 = 6 chai.
   */
  const chuanTen = (v) => String(v || '').normalize('NFC').toLowerCase().replace(/\s*-\s*/g, ' - ').replace(/\s+/g, ' ').trim();
  const LOC6_CHAI = new Set(['Green Bird Saffron 185ml - Lốc 6', 'Green Bird Đông trùng 185ml - Lốc 6', 'Green Bird Collagen 185ml - Lốc 6', 'Green Bird Chè dưỡng nhan 175ml - Lốc 6', 'Green Bird Hạt chia 185ml - Lốc 6', 'Green Bird lon đường phèn 240ml - Lốc 6'].map(chuanTen));
  // v1.44.1: quy cách gõ tay chỉ ghi "Lốc 6" thì ghép tên bán thành phẩm vào rồi mới so 5 + 1 tên ở trên
  const laTPChai = (maTp, maSp) => {
    const rieng = chuanTen(tpOf(maTp)?.ten_tp || maTp);
    if (/(^|- )l6$/.test(rieng)) return true;
    const sp = !tpOf(maTp) && maSp ? chuanTen(btpName(maSp)) : '';
    return LOC6_CHAI.has(sp && !rieng.startsWith(`${sp} - `) ? `${sp} - ${rieng}` : rieng);
  };
  /** v1.44.1: thành phẩm tính theo đơn vị lẻ mà là hàng lon thì ghi "lon", còn lại ghi "chai" */
  const dvLe = (maTp, maSp) => (/(^|\s)lon(\s|$)/.test(chuanTen(tpOf(maTp)?.ten_tp || `${maSp ? btpName(maSp) : ''} ${maTp || ''}`)) ? 'lon' : 'chai');
  /** v1.36.1: số đơn vị trong 1 thùng — tính từ chính số liệu của dòng (SKU, thùng, lẻ); không chia hết thì lấy theo Quy cách */
  const moiThung = (maTp, thung, le, sku) => { const t = +thung || 0, l = +le || 0, s = +sku || 0; return t > 0 && s > l && (s - l) % t === 0 && (s - l) / t >= 4 ? (s - l) / t : +tpOf(maTp)?.sl_tp_thung || 0; };
  /**
   * Số SKU của dòng ĐÃ là chai (không được nhân 6 nữa): quy cách ghi ĐVT Chai, hoặc 1 thùng từ 24 đơn vị trở lên (thùng lốc chỉ 8, thùng chai 48)
   * — kể cả khi Danh mục đang ghi ĐVT là Lốc.
   */
  const skuLaChai = (maTp, thung, le, sku) => dvTP(maTp) === 'chai' || moiThung(maTp, thung, le, sku) >= 24;
  /** Số chai của 1 dòng: Tổng số lượng lớn hơn SKU thì đã là chai; SKU đã là chai thì giữ nguyên; còn lại là lốc × 6 */
  const soChai = (maTp, sku, chai, thung, le) => { const s = +sku || 0, c = +chai || 0; return c > s ? c : skuLaChai(maTp, thung, le, s) ? c || s : s * 6; };
  /** v1.34: "303 thùng lẻ 7"; lẻ đủ 1 thùng khi cộng nhiều xe quy đổi thành thùng.
   *  v1.42: số LẺ in y nguyên số đã ghi (L6 / Lốc 6 ghi lẻ theo lốc), không đổi đơn vị. */
  const thungLe = (maTp, thung, le, sku) => {
    const moi = moiThung(maTp, thung, le, sku);
    let t = +thung || 0, l = +le || 0;
    if (moi > 0 && l >= moi) { t += Math.floor(l / moi); l %= moi; }
    return t && l ? `${fmtNum(t)} thùng lẻ ${fmtNum(l)}` : t ? `${fmtNum(t)} thùng` : l ? `lẻ ${fmtNum(l)}` : '';
  };
  /** Số thành phẩm + ĐVT của 1 dòng báo cáo; không có số thành phẩm thì lấy tổng theo bán thành phẩm. quy = số chai đã tính từng dòng (khi cộng nhiều xe) */
  const slTP = (maTp, maSp, sku, chai, quy = soChai(maTp, sku, chai)) => (laTPChai(maTp, maSp) && quy ? { so: fmtNum(quy), dv: dvLe(maTp, maSp) } : +sku ? { so: fmtNum(+sku), dv: dvTP(maTp) } : +chai ? { so: fmtNum(+chai), dv: dvBTP(maTp, maSp) } : { so: '', dv: '' });
  /** v1.40: bản in / tin nhắn Đóng gói ghi TÊN THÀNH PHẨM; quy cách gõ tay thì ghép tên bán thành phẩm với quy cách đó */
  const tenIn = (ma, maTp) => {
    if (tpOf(maTp)?.ten_tp) return tpOf(maTp).ten_tp;
    const t = String(maTp || '').trim(), sp = ma ? btpName(ma) : '';
    if (!t) return btpIn(ma);
    return sp && chuanTen(t).startsWith(`${chuanTen(sp)} - `) ? t : `${btpIn(ma)} — ${t}`;
  };
  const kipIn = (v) => (!v ? '' : /^kíp/i.test(String(v).trim()) ? String(v).trim() : `Kíp ${String(v).trim()}`);
  /** v1.37: bản in / tin nhắn: "Lỗi khác", "Lý do khác" được thay bằng nội dung ghi chú (không có ghi chú thì giữ chữ cũ) */
  const thayKhac = (t, ghiChu) => (isLoiKhac(t) && String(ghiChu || '').trim() ? String(ghiChu).trim() : t);
  /** ĐVT của bán thành phẩm (cho dòng lỗi QC) */
  const dvSP = (ma) => dvBTP('', ma) || chuThuong(S.cat.san_pham.find((x) => x.ma === ma && x.nha_may_id === nm)?.dvt);
  /** Sản xuất: đơn vị theo sản phẩm (tên đứng đầu ô Nội dung); gõ tay tên khác thì không ghi đơn vị */
  const dvSX = (nd) => { const t = String(nd || '').split(' — ')[0].trim(); const sp = S.cat.san_pham.find((x) => x.ten === t && x.nha_may_id === nm); return sp ? chuThuong(sp.dvt) || dvBTP('', sp.ma) : ''; };
  /** Hàng QC lần 2 để in / gửi: chỉ dòng có số lượng — không có thì biên bản và tin nhắn không hiện mục này */
  const qc2In = () => (qc2Luu() || []).filter((r) => r.tong_sku != null || r.tong_chai != null);
  const btpList = () => [...new Set(tpChinhDs().filter((q) => q.hoat_dong && q.ma_btp).map((q) => q.ma_btp))].map((m) => [m, btpName(m)]).sort((a, b) => a[1].localeCompare(b[1], 'vi'));
  // Sản phẩm đã ghi trong phiếu ghi nhận vận hành của ngày + ca + bộ phận này -> hiện lên đầu danh sách (★)
  let spCa = new Set();
  async function napSpCa() {
    try {
      const rows = g.ngay && g.ca_id ? await loadCalc(g.ngay, g.ngay, { nm }) : [];
      spCa = new Set(rows.filter(({ p }) => p.ca_id === g.ca_id && p.bo_phan_id === g.bo_phan_id).map(({ p }) => S.cat.byId.san_pham[p.san_pham_id]?.ma).filter(Boolean));
    } catch { spCa = new Set(); }
  }
  /** Danh sách gõ nhanh (datalist): lỗi theo giai đoạn của bảng, lý do tăng ca */
  const LISTS = {
    loi: (gd) => [...new Set([...(S.cat.loi_san_pham || []).filter((l) => l.hoat_dong && (l.giai_doan || 'san_xuat') === gd
      && S.cat.byId.san_pham[l.san_pham_id]?.nha_may_id === nm).map((l) => l.ten), LOI_KHAC.ten])],
    ly_do_tang_ca: () => { const ds = dsNhanh('ly_do_tang_ca'); return ds.some((x) => isLoiKhac(x)) ? ds : [...ds, 'Lý do khác']; },
    nsca: () => nsCa(),
    gio_tc: () => Array.from({ length: 16 }, (_, i) => String((i + 1) / 2).replace('.', ',')),
    loai_nl: () => dsNhanh('loai_nguyen_lieu'),
  };
  /** Danh sách lỗi cho ô nhiều lỗi: QA đầu vào theo lon / chai; nguyên liệu theo danh mục lỗi sản phẩm */
  // v1.11: lỗi QA đầu vào = Lỗi sản phẩm (giai đoạn QA đầu vào) của chính sản phẩm; chưa khai thì dùng bộ lỗi của sản phẩm cùng loại Lon / Chai
  const loiVar = (k, r) => (k === 'cl_qa' ? `sp${String(r.ma_sp || '').replace(/[^\w-]/g, '_')}` : 'nl');
  const loiQA = (ma) => {
    const ten = (ds) => [...new Set([...ds.sort((a, b) => a.thu_tu - b.thu_tu).map((l) => l.ten), LOI_KHAC.ten])];
    const qa = (S.cat.loi_san_pham || []).filter((l) => l.hoat_dong && l.giai_doan === 'qc_dau_vao');
    const sp = S.cat.san_pham.find((x) => x.ma === ma && x.nha_may_id === nm);
    const rieng = sp ? qa.filter((l) => l.san_pham_id === sp.id) : [];
    if (rieng.length) return ten(rieng);
    if (laChao(ma)) return [...LOI_CHAO.flatMap(([, ds]) => ds), LOI_KHAC.ten];   // v1.33
    const loai = loaiBB(ma) || 'chai';
    return ten(qa.filter((l) => { const p = S.cat.byId.san_pham[l.san_pham_id]; return p && p.nha_may_id === nm && loaiBB(p.ma) === loai && !laChao(p.ma); }));
  };
  const maNM = () => (S.cat.byId.nha_may[nm]?.ma || '').slice(0, 1);
  /** Tự tính các ô "auto" của 1 dòng */
  const AUTO = {
    con_lai: (r) => (r.ke_hoach != null && r.hoan_thanh != null ? (+r.ke_hoach || 0) - (+r.hoan_thanh || 0) : null),
    ca_dg: () => cat.name('ca', g.ca_id).replace(/^Ca\s*/i, ''),
    ngay_dg: () => (g.ngay ? fmtDate(g.ngay) : ''),
    ten_tp: (r) => tpOf(r.ma_tp)?.ten_tp || '',
    ma_sp_hien: (r) => r.ma_sp || tpOf(r.ma_tp)?.ma_btp || '',
    quy_cach: (r) => { const q = tpOf(r.ma_tp); return q ? [q.quy_cach_dong, q.quy_cach_thung].filter(Boolean).join(' · ') : (r.ma_tp || ''); },   // v1.28: quy cách gõ tự do hiện nguyên chữ
    // Tổng SKU (thành phẩm) = Thùng × số TP / thùng + Lẻ; Tổng chai/hũ = SKU × số BTP / 1 TP
    // v1.14: sửa tay được (sku_tay / sl_tay)
    tong_sku: (r) => { if (r.sku_tay != null) return r.sku_tay; const q = tpOf(r.ma_tp); return q && (r.thung != null || r.le != null) ? (+r.thung || 0) * (+q.sl_tp_thung || 0) + (+r.le || 0) : null; },
    tong_chai: (r) => { if (r.sl_tay != null) return r.sl_tay; const q = tpOf(r.ma_tp); const sku = AUTO.tong_sku(r); return sku != null ? sku * heSoTong(r.ma_tp) : null; },   // v1.24: thành phẩm nhiều BTP = số thành phẩm
    nha_may: () => cat.name('nha_may', nm),
    loai_bb: (r) => ({ lon: 'Lon', chai: 'Chai' })[loaiBB(r.ma_sp)] || '',
    tong_loi: (r) => { const ds = (r.loi_ds || []).filter((x) => x.sl != null); return ds.length ? ds.reduce((a, x) => a + (+x.sl || 0), 0) : null; },
    ty_le: (r) => { const t = AUTO.tong_loi(r); return t != null && +r.tong_kiem > 0 ? `${fmtNum((t / r.tong_kiem) * 100, 2)}%` : ''; },
  };
  const dinhBien = () => {
    // v1.14: tự đếm theo Danh mục → Nhân sự theo ca; bộ phận chưa khai nhân sự theo ca thì dùng định biên khai tay cũ
    const nsc = (S.cat.nhan_su_ca || []).filter((r) => r.hoat_dong !== false && r.nha_may_id === nm && r.bo_phan_id === g.bo_phan_id);
    if (nsc.length) return g.ca_id ? nsc.filter((r) => !r.ca_id || r.ca_id === g.ca_id).length : null;
    const ds = (S.cat.dinh_bien || []).filter((d) => d.hoat_dong && d.bo_phan_id === g.bo_phan_id && d.ca_id === g.ca_id);
    return (ds.find((d) => g.kip_id && d.kip_id === g.kip_id) || ds.find((d) => !d.kip_id))?.so_nguoi ?? null;
  };

  /** v1.41: người có chế độ nghỉ hằng ngày (Nhân sự theo ca) của kíp đang chọn -> điền sẵn vào Người vắng khi LẬP báo cáo mới; sửa / xóa được */
  let cheDoKhoa = '', cheDoThem = [];
  function dienCheDo() {
    if (id || !g.ngay) return;
    const khoa = `${g.kip_id || ''}|${g.ngay}|${nghi()}`;
    if (khoa === cheDoKhoa) return;   // đã điền cho kíp + ngày này rồi (dòng người ghi đã xóa thì không thêm lại)
    cheDoKhoa = khoa;
    const ds = cn.vang_ds;
    // bỏ dòng đã tự điền cho kíp / ngày trước mà chưa sửa gì
    for (const cu of cheDoThem) { const i = ds.findIndex((r) => JSON.stringify(r) === cu); if (i >= 0) ds.splice(i, 1); }
    cheDoThem = [];
    if (!g.kip_id || nghi()) return;
    for (const n of S.cat.nhan_su_ca || []) {
      const loai = n.che_do_loai || (+n.che_do_gio > 0 ? 'gio' : '');   // v1.41.1: theo giờ / nửa buổi / cả ngày
      if (n.hoat_dong === false || n.nha_may_id !== nm || n.kip_id !== g.kip_id || !loai || (loai === 'gio' && !(+n.che_do_gio > 0))) continue;
      if ((n.che_do_tu && n.che_do_tu > g.ngay) || (n.che_do_den && n.che_do_den < g.ngay)) continue;
      const ten = n.ma_nv ? `${n.ho_ten} - ${n.ma_nv}` : n.ho_ten;
      if (ds.some((r) => r.ns === ten)) continue;
      const r = { ns: ten, loai, so_gio: loai === 'gio' ? +n.che_do_gio : null, ly_do: n.che_do_ly_do || 'Nghỉ theo chế độ' };
      ds.push(r); cheDoThem.push(JSON.stringify(r));
    }
    if (cheDoThem.length) toast(`Đã điền sẵn ${cheDoThem.length} người nghỉ theo chế độ ở mục Con người — sửa / xóa được`, 'info');
  }

  function build() {
    if (canEdit) dienCheDo();
    const dg = cat.laDongGoi(g.bo_phan_id);
    const locked = !canEdit;
    main.innerHTML = `<div class="page-head"><div><div class="t-page">Báo cáo giao ca — ${esc(cat.name('bo_phan', g.bo_phan_id) || '')}</div>
      <div class="muted">Biểu mẫu ${MA_BM}${g.luc_giao ? ` · Gửi: ${esc(cat.person(g.nguoi_giao) || '')} · ${fmtDateTime(g.luc_giao)}` : ''}</div></div>
      <div class="nn-row" style="padding:0">${id ? ttBadgeGC(g) : ''}<a class="nn-btn nn-btn-ghost nn-btn-md no-print" href="#/giao-ca${g.bo_phan_id ? `?bp=${g.bo_phan_id}` : ''}">${icon('chevL', 18)}Danh sách</a></div></div>
      ${id && locked && g.trang_thai !== 'nhap' ? `<div class="nn-alert nn-alert-info section"><span class="nn-alert-icon nn-tone-info">${icon('lock', 20)}</span><div class="nn-alert-body"><div class="nn-alert-text">Báo cáo đã gửi và khóa. Muốn sửa: quản lý / admin bấm Mở khóa kèm lý do (ghi nhật ký).${canCN ? ' <b>Riêng phần 3. Con người vẫn sửa được</b> — sửa xong bấm <b>Lưu phần Con người</b> ở cuối trang.' : ''}</div></div></div>` : ''}
      <section class="card section"><div class="form-grid" data-head></div></section>
      ${sec(1, 'Năng suất', dg ? 'Số lượng đóng gói theo từng xe SX' : 'Số lượng?', 'ns', dg ? 'in-luu-tru' : '')}
      ${dg ? qc2Html() : ''}
      ${dg ? `<section class="card section"><div class="card-head"><div class="t-h2">Năng suất — tổng hợp theo sản phẩm và quy cách đóng gói <span class="t-cap">(cộng các dòng cùng sản phẩm + quy cách; bỏ ngày SX, lô, xe, kíp)</span></div></div><div data-nstong></div></section>` : ''}
      <section class="card section"><div class="card-head"><div class="t-h2">2. Chất lượng <span class="t-cap">(Hàng lỗi?)</span></div></div>
        ${dg ? `<div class="in-bao-cao" data-qcsum></div>` : ''}
        ${gdOf(dg).map((gd, k) => `<div class="${dg && k === 0 ? 'in-luu-tru' : ''}"><div class="t-h3" style="margin:${k ? 16 : 0}px 0 8px">${esc(GIAI_DOAN[gd].label)} <span class="chip" data-tong="cl${k + 1}"></span></div><div data-tb="cl${k + 1}"></div>
          ${canEdit ? `<button class="nn-btn nn-btn-ghost nn-btn-sm" data-add="cl${k + 1}" style="margin-top:8px">${icon('plus', 16)}Thêm lỗi</button>` : ''}</div>`).join('')}
        <p class="t-cap" style="margin-top:8px">Mỗi dòng ${dg ? 'QA đầu vào' : 'nguyên liệu'} ghi được nhiều lỗi: bấm “+ lỗi” để thêm loại lỗi và số lượng.
          ${dg ? 'Cột và danh sách lỗi theo loại Lon / Chai của sản phẩm (Danh mục → Bán thành phẩm); danh sách lỗi sửa ở Danh mục → Danh sách nhập nhanh.' : 'Tên lỗi chọn trong danh sách (Danh mục → Lỗi sản phẩm) hoặc gõ tay.'}
          “${esc(LOI_KHAC.ten)}” bắt buộc ghi chú.</p></section>
      <section class="card section"><div class="card-head"><div class="t-h2">3. Con người</div>${nghi() ? `<span class="chip dept">${TEN_NGAY_NGHI[nghi()]} — ai đi làm đều tính tăng ca</span>` : ''}</div>
        <div class="nn-row" style="padding:0 0 10px;gap:18px;flex-wrap:wrap" data-ngaynghi></div><div class="form-grid" data-cn></div>
        <div class="nx-warn" data-nsnote hidden style="margin-top:12px"></div>
        ${nghi() ? '' : `<div class="t-h3" style="margin:16px 0 8px">Người vắng <span class="chip" data-tong="vg"></span></div><div data-tb="vg"></div>
        ${canCN ? `<button class="nn-btn nn-btn-ghost nn-btn-sm" data-add="vg" style="margin-top:8px">${icon('plus', 16)}Thêm người vắng</button>` : ''}`}
        <div class="t-h3" style="margin:16px 0 8px">${nghi() ? 'Người đi làm' : 'Tăng ca'} <span class="chip" data-tong="tc"></span></div><div data-tb="tc"></div>
        ${canCN ? `<button class="nn-btn nn-btn-ghost nn-btn-sm" data-add="tc" style="margin-top:8px">${icon('plus', 16)}${nghi() ? 'Thêm người đi làm' : 'Thêm người tăng ca'}</button>` : ''}
        <div class="t-h3" style="margin:16px 0 8px">Kỷ luật lao động</div><div class="form-grid" data-kl></div></section>
      ${sec(4, 'Máy móc', 'Tình trạng?', 'mm')}
      <section class="card section"><div class="card-head"><div class="t-h2">5. Vệ sinh — 5S</div></div><div class="form-grid" data-vs></div></section>
      <section class="card section"><div class="card-head"><div class="t-h2">6. Cần chú ý?</div></div><div data-ccy></div>
        <label class="nn-row" style="padding:12px 0 0;gap:8px"><input type="checkbox" data-hop ${g.da_hop ? 'checked' : ''} ${canEdit ? '' : 'disabled'} style="width:22px;height:22px">
        <span><b>Đã họp giao ca</b> — họp ở nhà ăn, theo mô hình vòng tròn.</span></label></section>
      <section class="card section no-print action-bar"><div class="nn-row" style="padding:0;justify-content:flex-end" data-act></div></section>
      ${id ? historyHtml(logs, []) : ''}`;

    // --- đầu phiếu
    const head = $('[data-head]', main);
    head.append(
      dateField({ label: 'Ngày', value: g.ngay, req: true, onChange: async (v) => { g.ngay = v; await napSpCa(); build(); } }),
      selectField({ label: 'Ca', value: g.ca_id, req: true, placeholder: '— Chọn ca —', options: cat.ca(g.bo_phan_id).map((c) => ({ value: c.id, label: `${c.ten} (${hm(c.gio_bd)}–${hm(c.gio_kt)})` })), onChange: async (v) => { g.ca_id = v; await napSpCa(); build(); } }),
      selectField({ label: 'Kíp', value: g.kip_id || '', placeholder: '— Chọn kíp —', options: kipList().map((k) => ({ value: k.id, label: `${k.ten}${k.nha_may_id !== nm ? ` · ${cat.name('nha_may', k.nha_may_id)}` : ''}${k.ca_id ? ` · ${cat.name('ca', k.ca_id)}` : ''}` })),
        onChange: async (v) => {
          // v1.12: chọn kíp -> tự điền nhà máy + ca của kíp (ca phải thuộc bộ phận đang chọn)
          const k = S.cat.byId.kip?.[v];
          if (k && k.nha_may_id !== nm) doiNM(k.nha_may_id);
          g.kip_id = v;
          if (k?.ca_id && cat.ca(g.bo_phan_id).some((c) => c.id === k.ca_id)) g.ca_id = k.ca_id;
          await napSpCa(); build();
        } }),
      selectField({ label: 'Bộ phận', value: g.bo_phan_id, req: true, options: cat.boPhan().map((b) => ({ value: b.id, label: b.ten })),
        onChange: (v) => { if (v === g.bo_phan_id) return;
          if (cat.laKyThuat(v)) return import('./giaoca_kt.js').then((m) => m.editorKT(main, null, v));
          g.bo_phan_id = v; g.nang_suat = []; g.chat_luong = []; splitCL(); napSpCa().then(build); } }),
      nmField(),
    );
    if (canEdit) head.append(el(`<div class="nn-field span-2"><button class="nn-btn nn-btn-secondary nn-btn-md" data-fill>${icon('sync', 18)}Lấy số từ phiếu ghi nhận vận hành của ca này</button>
      <span class="nn-field-msg">Tự điền Năng suất, Chất lượng, Máy móc từ các phiếu đã ghi (đúng bộ phận, ngày, ca, kíp). Sửa / thêm dòng được sau đó.</span></div>`));
    $$('[data-head] input, [data-head] select', main).forEach((x) => { x.disabled = !canEdit; });

    // --- bảng
    tbl('ns', dg ? 'ns_dg' : 'ns_sx', 'nang_suat');
    if (dg && g.qc_lan2) tbl('qc2');
    tbl('cl1'); tbl('cl2'); if (!nghi()) tbl('vg');
    { // v1.30: danh sách người vắng / tăng ca chỉ lấy Nhân sự theo ca của kíp; nhắc khi kíp chưa khai ai
      const nt = $('[data-nsnote]', main), ds = nsCa();
      const kipCoNguoi = !!g.kip_id && (S.cat.nhan_su_ca || []).some((n) => n.hoat_dong && n.kip_id === g.kip_id);
      if (nt) { nt.hidden = !(canCN && (!ds.length || (g.kip_id && !kipCoNguoi)));
        nt.textContent = !ds.length ? 'Chưa có nhân sự nào để chọn: nhờ Tổ trưởng cập nhật ở Nhân sự kíp của tôi (hoặc Admin ở Danh mục → Nhân sự theo ca). Vẫn gõ tên tay được.'
          : 'Kíp này chưa khai nhân sự nên đang hiện người cùng bộ phận và ca. Nhờ Tổ trưởng cập nhật ở Nhân sự kíp của tôi để chỉ hiện đúng người của kíp.'; }
    }
    tbl('mm', 'mm', 'may_moc');
    tbl('tc', 'tc', null);

    // --- con người: định biên (khóa) -> có mặt -> vắng tự trừ; điều động mượn / cho mượn -> thực tế đứng máy
    const db = dinhBien();
    if (canEdit) cn.dinh_bien = db;
    const bc = $('[data-cn]', main);
    const ro = (label, val, msg) => el(`<div class="nn-field"><span class="nn-label">${esc(label)}</span><div class="nn-input-wrap nn-input-md auto-fill"><input class="nn-input" readonly value="${esc(val ?? '')}" data-ro="${esc(label)}"></div>${msg ? `<div class="nn-field-msg">${msg}</div>` : ''}</div>`);
    const num = (label, k, msg, req) => { const f = el(`<div class="nn-field"><label class="nn-label ${req ? 'req' : ''}">${esc(label)}</label><div class="nn-input-wrap nn-input-md"><input class="nn-input" inputmode="numeric" value="${esc(cn[k] ?? '')}" ${canCN ? '' : 'disabled'}></div>${msg ? `<div class="nn-field-msg">${msg}</div>` : ''}</div>`);
      const i = $('input', f); bindNum(i, 'int'); i.oninput = () => { cn[k] = toInt(i.value); paintCN(); }; return f; };
    // v1.42: ô tích ngày làm bù (chỉ Chủ nhật) / ngày lễ
    const nnBox = $('[data-ngaynghi]', main);
    const tich = (k, label) => { const f = el(`<label class="nn-row" style="padding:0;gap:8px"><input type="checkbox" style="width:20px;height:20px" ${cn[k] ? 'checked' : ''} ${canCN ? '' : 'disabled'}><span>${esc(label)}</span></label>`);
      $('input', f).onchange = (e) => { cn[k] = e.target.checked; build(); }; return f; };
    if (g.ngay && new Date(`${g.ngay}T00:00:00`).getDay() === 0) nnBox.append(tich('lam_bu', 'Đây là ngày làm bù, tính như ngày thường'));
    nnBox.append(tich('nghi_le', 'Hôm nay nghỉ lễ'));
    if (nghi()) bc.append(ro('Số người đi làm', '', 'Đếm theo bảng Người đi làm'), ro('Tổng giờ tăng ca', ''), ro('Vắng mặt', 'Không tính', 'Ngày nghỉ không tính vắng'));
    else bc.append(
      ro('Định biên', cn.dinh_bien, db == null && canEdit ? 'Chưa có nhân sự theo ca của bộ phận + ca này (Danh mục → Nhân sự theo ca)' : 'Tự đếm theo Danh mục → Nhân sự theo ca'),
      cn.dinh_bien != null ? ro('Sĩ số có mặt', '', 'Tự tính = Định biên − Vắng cả ngày') : num('Sĩ số có mặt', 'co_mat', 'Chưa khai định biên nên nhập tay', true),
      ro('Vắng mặt', '', 'Số người nghỉ cả ngày (chọn ở bảng Người vắng)'),
    );
    paintCNref = paintCN;
    function paintCN() {
      if (nghi()) { const x = tongNghi(), a = $('[data-ro="Số người đi làm"]', main), b = $('[data-ro="Tổng giờ tăng ca"]', main);
        if (a) a.value = x.nguoi; if (b) b.value = fmtGio(x.gio); cn.co_mat = x.nguoi; cn.vang = 0; cn.thuc_te = x.nguoi; cn.gio_vang = 0; return; }
      const vang = cn.vang_ds.filter((r) => r.ns && r.loai === 'ca_ngay').length;
      if (cn.dinh_bien != null) { cn.co_mat = cn.dinh_bien - vang; const f = $('[data-ro="Sĩ số có mặt"]', main); if (f) f.value = cn.co_mat; }
      cn.vang = vang; cn.thuc_te = cn.co_mat ?? null;
      cn.gio_vang = cn.vang_ds.reduce((a, r) => a + (r.loai === 'gio' ? +r.so_gio || 0 : r.loai === 'nua_buoi' ? caGio() / 2 : 0), 0);
      $('[data-ro="Vắng mặt"]', main).value = vang ?? '';
    }
    paintCN();

    // --- kỷ luật: Tốt / Có vi phạm -> chọn lỗi (danh sách thêm bớt được), người vi phạm, ghi chú (bắt buộc nếu lỗi khác)
    const kl = $('[data-kl]', main);
    const seg = el('<div class="nn-field span-2"></div>');
    seg.append(segmented([{ value: 'tot', label: 'Tốt' }, { value: 'vi_pham', label: 'Có vi phạm' }], cn.ky_luat, (v) => { if (!canCN) return; cn.ky_luat = v; build(); }));
    kl.append(seg);
    if (cn.ky_luat === 'vi_pham') {
      kl.append(el(`<div class="nn-field span-2"><div class="t-cap">Mỗi người 1 dòng, tích các lỗi người đó vi phạm. Có “lỗi khác” thì bắt buộc ghi chú. <span class="chip" data-tong="kl"></span></div>
        <div data-tb="kl"></div>${canCN ? `<button class="nn-btn nn-btn-ghost nn-btn-sm" data-add="kl" style="margin-top:8px;align-self:flex-start">${icon('plus', 16)}Thêm người vi phạm</button>` : ''}</div>`));
      tbl('kl');
    }

    // --- 5S: Đạt / Không đạt (không đạt bắt buộc ghi chú)
    const vs = g.ve_sinh;
    const bv = $('[data-vs]', main);
    const s5 = el('<div class="nn-field span-2"><span class="nn-label req">Đánh giá</span></div>');
    s5.append(segmented([{ value: 'Đạt', label: 'Đạt' }, { value: 'Không đạt', label: 'Không đạt' }], vs.danh_gia || '', (v) => { if (!canEdit) return; vs.danh_gia = v; build(); }));
    bv.append(s5);
    const kd = vs.danh_gia === 'Không đạt';
    const f5 = el(`<div class="nn-field span-2"><label class="nn-label ${kd ? 'req' : ''}">Ghi chú${kd ? ' (bắt buộc khi Không đạt)' : ''}</label><div class="nn-input-wrap nn-input-md ta"><textarea class="nn-input" rows="1" placeholder="VD: người trực vệ sinh, khu vực chưa đạt…" ${canEdit ? '' : 'disabled'}>${esc(vs.ghi_chu || '')}</textarea></div></div>`);
    const t5 = $('textarea', f5); grow(t5); t5.oninput = () => { vs.ghi_chu = t5.value; grow(t5); };
    bv.append(f5);

    // --- cần chú ý
    const ta = el(`<div class="nn-input-wrap nn-input-lg ta"><textarea class="nn-input" rows="3" ${canEdit ? '' : 'disabled'} placeholder="Việc ca sau cần lưu ý…">${esc(g.can_chu_y || '')}</textarea></div>`);
    $('textarea', ta).oninput = (e) => { g.can_chu_y = e.target.value; };
    $('[data-ccy]', main).append(ta);
    $('[data-hop]', main).onchange = (e) => { g.da_hop = e.target.checked; };

    // --- nút
    $('[data-act]', main).innerHTML = [
      canEdit ? `<button class="nn-btn nn-btn-secondary nn-btn-lg" data-draft>${icon('edit', 18)}Lưu nháp</button>` : '',
      canEdit ? `<button class="nn-btn nn-btn-primary nn-btn-lg" data-send>${icon('send', 18)}Gửi báo cáo</button>` : '',
      id && !canEdit && canCN ? `<button class="nn-btn nn-btn-primary nn-btn-lg" data-savecn>${icon('edit', 18)}Lưu phần Con người</button>` : '',
      id && !canEdit && g.trang_thai !== 'nhap' && can.moKhoa() ? `<button class="nn-btn nn-btn-secondary nn-btn-lg" data-unlock>${icon('unlock', 18)}Mở khóa</button>` : '',
      id && g.trang_thai !== 'nhap' ? `<button class="nn-btn nn-btn-secondary nn-btn-lg" data-zalo>${icon('send', 18)}Gửi Zalo</button>` : '',
      id ? `<button class="nn-btn nn-btn-secondary nn-btn-lg" data-print>${icon('print', 18)}In / PDF</button>` : '',
      id ? `<button class="nn-btn nn-btn-secondary nn-btn-lg" data-pdf>${icon('download', 18)}Tải PDF A4</button>` : '',   // v1.29: tải biên bản A4 về máy để in
      id && can.admin() ? `<button class="nn-btn nn-btn-danger nn-btn-lg" data-xoa>${icon('trash', 18)}Xóa báo cáo</button>` : '',
    ].join('');
  }

  /** v1.31: khung "Hàng QC lần 2" — chỉ hiện khi bấm "Thêm khung"; không bấm thì báo cáo không có khung */
  const qc2Html = () => (g.qc_lan2
    ? `<section class="card section"><div class="card-head"><div class="t-h2">Hàng QC lần 2 <span class="t-cap">(ghi riêng, không cộng vào Năng suất)</span></div><span class="chip" data-tong="qc2"></span></div><div data-tb="qc2"></div>
      ${canEdit ? `<div class="nn-row" style="padding:8px 0 0;gap:8px"><button class="nn-btn nn-btn-ghost nn-btn-sm" data-add="qc2">${icon('plus', 16)}Thêm dòng</button><button class="nn-btn nn-btn-ghost nn-btn-sm" data-qc2off>${icon('x', 16)}Bỏ khung này</button></div>` : ''}</section>`
    : canEdit ? `<section class="card section no-print"><div class="nn-row" style="padding:0;gap:10px;flex-wrap:wrap"><button class="nn-btn nn-btn-secondary nn-btn-md" data-qc2on>${icon('plus', 18)}Thêm khung Hàng QC lần 2</button><span class="t-cap">Chỉ bấm khi ca này có hàng QC kiểm lần 2</span></div></section>` : '');
  const sec = (n, t, hint, key, cls = '') => `<section class="card section ${cls}"><div class="card-head"><div class="t-h2">${n}. ${esc(t)} <span class="t-cap">(${esc(hint)})</span></div>
    <span class="chip" data-tong="${key}"></span></div><div data-tb="${key}"></div>
    ${canEdit ? `<button class="nn-btn nn-btn-ghost nn-btn-sm" data-add="${key}" style="margin-top:8px">${icon('plus', 16)}Thêm dòng</button>` : ''}</section>`;

  let paintCNref = () => {};
  const caGio = () => { const c = S.cat.byId.ca[g.ca_id]; return c ? minutesBetween(hm(c.gio_bd), hm(c.gio_kt)) / 60 : 8; };
  const gioCaNghi = () => { const c = S.cat.byId.ca[g.ca_id]; return c ? Math.round(Math.max(0, minutesBetween(hm(c.gio_bd), hm(c.gio_kt)) - (+c.nghi_phut || 0)) / 30) / 2 : 8; };   // v1.42: giờ của ca trừ nghỉ giữa ca
  const FIELD = { ns: 'nang_suat', mm: 'may_moc', cl1: 'loi1', cl2: 'loi2', qc2: 'qc_lan2' };
  const rowsOf = (key) => (key === 'tc' ? tcRows : key === 'vg' ? g.con_nguoi.vang_ds : key === 'kl' ? g.con_nguoi.ky_luat_ds : g[FIELD[key]]);
  const colsKey = (key) => { const dg = cat.laDongGoi(g.bo_phan_id); return key === 'ns' ? (dg ? 'ns_dg' : 'ns_sx') : key === 'cl1' ? (dg ? 'cl_qa' : 'cl_nl') : key === 'cl2' ? 'cl_sx' : key; };
  const gdKey = (key) => gdOf(cat.laDongGoi(g.bo_phan_id))[key === 'cl1' ? 0 : 1];
  const valOf = (r, c, t) => (t === 'auto' || t === 'tay' ? AUTO[c]?.(r) : r[c]);
  /** v1.20: tổng hợp năng suất đóng gói: cộng các dòng cùng sản phẩm + quy cách đóng gói */
  function tongHopNS(theoNgay = false) {
    const m = new Map();
    for (const r of g.nang_suat || []) {
      const ma = AUTO.ma_sp_hien(r);
      if (!ma || !(r.thung != null || r.le != null || r.sku_tay != null || r.sl_tay != null)) continue;
      const k = `${ma}|${r.ma_tp || ''}${theoNgay ? `|${r.ngay_sx || ''}|${r.kip_sx || ''}` : ''}`;
      const x = m.get(k) || { ma, ma_tp: r.ma_tp || '', ngay_sx: theoNgay ? r.ngay_sx || '' : '', kip: theoNgay ? r.kip_sx || '' : '', thung: 0, le: 0, sku: 0, chai: 0, dh: [], rows: [] };
      x.rows.push(r);
      for (const d of String(r.ma_don_hang || '').split(/[,;]+/).map((v) => v.trim()).filter(Boolean)) if (!x.dh.includes(d)) x.dh.push(d);
      x.thung += +r.thung || 0; x.le += +r.le || 0; x.sku += +AUTO.tong_sku(r) || 0; x.chai += +AUTO.tong_chai(r) || 0;
      x.quy = (x.quy || 0) + soChai(r.ma_tp, AUTO.tong_sku(r), AUTO.tong_chai(r), r.thung, r.le);   // v1.36: số chai tính từng dòng rồi mới cộng
      m.set(k, x);
    }
    return [...m.values()].sort((a, b) => btpName(a.ma).localeCompare(btpName(b.ma), 'vi') || (tpOf(a.ma_tp) ? tenTP(tpOf(a.ma_tp)) : '').localeCompare(tpOf(b.ma_tp) ? tenTP(tpOf(b.ma_tp)) : '', 'vi') || a.ngay_sx.localeCompare(b.ngay_sx) || (a.kip || '').localeCompare(b.kip || '', 'vi'));
  }
  function paintNsTong() {
    const box = $('[data-nstong]', main); if (!box) return;
    const ds = tongHopNS(), t = (f) => ds.reduce((a, x) => a + x[f], 0);
    box.innerHTML = ds.length ? `<div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Sản phẩm</th><th>Quy cách đóng gói</th><th class="num">Thùng</th><th class="num">Lẻ</th><th class="num">Tổng SKU</th><th class="num">Tổng số lượng</th></tr></thead><tbody>
      ${ds.map((x) => `<tr><td>${esc(btpName(x.ma))}</td><td>${esc(tpOf(x.ma_tp) ? tenTP(tpOf(x.ma_tp)) : x.ma_tp || '—')}</td><td class="num">${fmtNum(x.thung)}</td><td class="num">${fmtNum(x.le)}</td><td class="num">${fmtNum(x.sku)}</td><td class="num">${fmtNum(x.chai)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="2"><b>Tổng cộng</b></td><td class="num"><b>${fmtNum(t('thung'))}</b></td><td class="num"><b>${fmtNum(t('le'))}</b></td><td class="num"><b>${fmtNum(t('sku'))}</b></td><td class="num"><b>${fmtNum(t('chai'))}</b></td></tr></tfoot></table></div>`
      : '<div class="t-cap">Chưa có số liệu năng suất</div>';
    const th = tieuHao(g.nang_suat);   // v1.24: thành phẩm nhiều BTP -> tiêu hao từng BTP
    if (th.length) box.insertAdjacentHTML('beforeend', `<div class="t-cap" style="margin-top:6px"><b>Tiêu hao BTP (tự tính):</b> ${th.map((x) => `${esc(x.ten)} ${fmtNum(x.sl)}`).join(' · ')}</div>`);
  }
  /** v1.20: QC đầu vào rút gọn cho bản in báo cáo: mỗi sản phẩm 1 dòng (tổng kiểm, tổng SL lỗi, % lỗi) */
  function qcTongHop() {
    const m = new Map();
    for (const r of g.loi1 || []) {
      const loi = AUTO.tong_loi(r), kiem = +r.tong_kiem || 0;
      if (loi == null && !kiem) continue;
      const x = m.get(r.ma_sp || '') || { kiem: 0, loi: 0 };
      x.kiem += kiem; x.loi += loi || 0; m.set(r.ma_sp || '', x);
    }
    const ds = [...m.entries()].sort((a, b) => btpName(a[0]).localeCompare(btpName(b[0]), 'vi'));
    const kiem = ds.reduce((a, [, x]) => a + x.kiem, 0), loi = ds.reduce((a, [, x]) => a + x.loi, 0);
    const pct = (l, k) => (k > 0 ? `${fmtNum((l / k) * 100, 2)}%` : '');
    return `<div class="t-h3" style="margin:0 0 8px">${esc(GIAI_DOAN[gdOf(true)[0]].label)} — tổng hợp theo sản phẩm</div>`
      + (ds.length ? `<table class="nn-table"><thead><tr><th>Sản phẩm</th><th class="num">Tổng kiểm</th><th class="num">Tổng SL lỗi</th><th class="num">% lỗi</th></tr></thead><tbody>
      ${ds.map(([ma, x]) => `<tr><td>${esc(ma ? btpName(ma) : '(chưa chọn sản phẩm)')}</td><td class="num">${fmtNum(x.kiem)}</td><td class="num">${fmtNum(x.loi)}</td><td class="num">${pct(x.loi, x.kiem)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td><b>Tổng cộng</b></td><td class="num"><b>${fmtNum(kiem)}</b></td><td class="num"><b>${fmtNum(loi)}</b></td><td class="num"><b>${pct(loi, kiem)}</b></td></tr></tfoot></table>` : '<div class="t-cap">Không có số liệu QC đầu vào</div>');
  }
  /** v1.23: tóm tắt báo cáo để gửi Zalo (ảnh + chữ) — dựng từ dữ liệu đang có trong phiếu */
  /**
   * v1.36: mục Máy móc theo DÂY CHUYỀN / MÁY ĐƠN (biên bản + tin nhắn). Máy thuộc dây chuyền trong Danh mục xếp dưới dây chuyền đó
   * (r.dc = dây chuyền của phiếu); máy không thuộc dây chuyền nào ghi "Máy đơn"; chỉ ghi tên máy, không ghi mã.
   * Trả [{ dau: true, t: tiêu đề } | { t: dòng lỗi }]; không có lần dừng thì trả [].
   */
  function mayMocDong() {
    const co = (v) => v != null && v !== '';
    const mm = (g.may_moc || []).filter((r) => co(r.tb) || co(r.loi) || co(r.phut));
    if (!mm.length) return [];
    const may = (S.cat.may || []).filter((m) => m.nha_may_id === nm);
    const timMay = (tb) => may.find((m) => cat.mayLabel(m.id) === tb) || may.find((m) => m.ten === tb || m.ma === tb);
    const tong = (ds) => ds.reduce((a, r) => a + (+r.phut || 0), 0);
    const chiTiet = (r) => `${r.gio ? ` (${r.gio})` : ''}${+r.phut > 0 ? ` · dừng ${fmtNum(r.phut)} phút` : ''}${r.xu_ly ? ` → ${r.xu_ly}` : ''}`;
    const nhom = new Map(), khac = [];
    for (const r of mm) {
      const tb = String(r.tb || '').trim(), m = tb ? timMay(tb) : null;
      const dcs = m ? cat.linesOfMay(m.id).map((l) => l.ten) : [];
      let dc = m ? (dcs.includes(r.dc) ? r.dc : dcs[0]) : (S.cat.day_chuyen || []).find((l) => l.nha_may_id === nm && l.ten === tb)?.ten;
      if (!m && !dc) { khac.push({ t: `${tb || '—'}: ${thayKhac(r.loi, r.ghi_chu) || '—'}${chiTiet(r)}` }); continue; }   // gõ tay tên khác danh mục
      const key = dc ? `dc:${dc}` : `may:${m.id}`;
      const x = nhom.get(key) || { ten: dc ? `Dây chuyền: ${cat.lineLabel((S.cat.day_chuyen || []).find((l) => l.nha_may_id === nm && l.ten === dc)) || dc}` : `Máy đơn: ${m.ten}`, rows: [], dong: [] };
      x.rows.push(r);
      x.dong.push({ t: `${dc && m ? `${m.ten}: ` : ''}${thayKhac(r.loi, r.ghi_chu) || '—'}${chiTiet(r)}` });
      nhom.set(key, x);
    }
    const out = [{ dau: true, t: `Tổng dừng: ${fmtNum(tong(mm))} phút` }, ...khac];
    for (const x of nhom.values()) out.push({ dau: true, t: `${x.ten}${tong(x.rows) > 0 ? ` — dừng ${fmtNum(tong(x.rows))} phút` : ''}` }, ...x.dong);
    return out;
  }
  function tomTat() {
    const dg = cat.laDongGoi(g.bo_phan_id), c = g.con_nguoi || {};
    const co = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length);
    const n = (v) => (v == null || v === '' ? '—' : fmtNum(v));
    const ten = (v) => String(v || '').split(' - ')[0];
    const ascii = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]+/g, '');
    const [, gb] = gdOf(dg);
    // 1. Năng suất
    const ns = [];
    if (dg) {
      const ds = tongHopNS(true);
      ds.forEach((x) => { const tl = thungLe(x.ma_tp, x.thung, x.le, x.sku), s = slTP(x.ma_tp, x.ma, x.sku, x.chai, x.quy);
        ns.push(`• ${tenIn(x.ma, x.ma_tp)}${x.ngay_sx ? ` · NSX ${fmtDate(x.ngay_sx)}` : ''}${x.kip ? ` · ${kipIn(x.kip)}` : ''}${tl ? ` (${tl})` : ''}: ${s.so}${s.dv ? ` ${s.dv}` : ''}${x.dh.length ? ` · Mã Đơn Hàng ${x.dh.join(', ')}` : ''}`); });
      const q2 = qc2In(); if (q2.length) { ns.push('!Hàng QC lần 2');
        q2.forEach((r) => { const tl = thungLe(r.ma_tp, r.thung, r.le, r.tong_sku), s = slTP(r.ma_tp, r.ma_sp, r.tong_sku, r.tong_chai, soChai(r.ma_tp, r.tong_sku, r.tong_chai, r.thung, r.le));
          ns.push(`• ${tenIn(r.ma_sp, r.ma_tp)}${r.ngay_sx ? ` · NSX ${fmtDate(r.ngay_sx)}` : ''}${tl ? ` (${tl})` : ''}: ${s.so}${s.dv ? ` ${s.dv}` : ''}`); }); }
      const th = tieuHao(g.nang_suat); if (th.length) ns.push(`– Tiêu hao BTP: ${th.map((x) => `${btpIn(x.ma)} ${fmtNum(x.sl)}`).join(', ')}`);
    } else {
      (g.nang_suat || []).filter((r) => co(r.nd) || co(r.ke_hoach) || co(r.hoan_thanh)).forEach((r) => ns.push(`• ${ndIn(r.nd) || '(chưa ghi nội dung)'}: KH ${soDv(r.ke_hoach, dvSX(r.nd)) || '—'} · HT ${soDv(r.hoan_thanh, dvSX(r.nd)) || '—'}${AUTO.con_lai(r) != null ? ` · còn ${soDv(AUTO.con_lai(r), dvSX(r.nd))}` : ''}`));
    }
    if (!ns.length) ns.push('Chưa có số liệu');
    // 2. Chất lượng
    const cl = [];
    const l1 = g.loi1 || [];
    if (dg) {
      const m = new Map();
      for (const r of l1) {
        const k = `${r.ma_sp || ''}|${r.ngay_sx || ''}`;
        const x = m.get(k) || { ma: r.ma_sp || '', nsx: r.ngay_sx || '', kiem: 0, loi: 0, du: 0, ds: new Map() };
        x.kiem += +r.tong_kiem || 0; x.du += +r.du || 0;
        for (const it of r.loi_ds || []) if (it.loi && it.sl > 0) { const ten = thayKhac(it.loi, r.ghi_chu); x.loi += +it.sl; x.ds.set(ten, (x.ds.get(ten) || 0) + +it.sl); }
        m.set(k, x);
      }
      const ds = [...m.values()].filter((x) => x.kiem || x.loi || x.du);
      if (ds.length) {
        cl.push(`!${GIAI_DOAN[gdOf(true)[0]].label}`);
        for (const x of ds) {
          cl.push(`• ${x.ma ? btpIn(x.ma) : '(chưa chọn sản phẩm)'}${x.nsx ? ` · NSX ${fmtDate(x.nsx)}` : ''}: kiểm ${fmtNum(x.kiem)} · lỗi ${fmtNum(x.loi)}${x.kiem > 0 ? ` (${fmtNum((x.loi / x.kiem) * 100, 2)}%)` : ''}${x.du > 0 ? ` · dư ${fmtNum(x.du)}` : ''}`);
          if (x.ds.size) cl.push(`– ${[...x.ds].map(([a, b]) => `${a} ${fmtNum(b)}`).join(', ')}`);
        }
      }
    } else {
      const rows = l1.filter((r) => (r.loi_ds || []).some((x) => x.sl > 0));
      if (rows.length) {
        cl.push(`!${GIAI_DOAN.nguyen_lieu.label}`);
        rows.forEach((r) => cl.push(`• ${r.loai_nl || 'Nguyên liệu'}${r.lo_nl ? ` (lô ${r.lo_nl})` : ''}: ${r.loi_ds.filter((x) => x.loi && x.sl > 0).map((x) => `${thayKhac(x.loi, r.ghi_chu)} ${fmtNum(x.sl)}`).join(', ')}`));
      }
    }
    const l2 = (g.loi2 || []).filter((r) => r.loi || r.sl > 0);
    if (l2.length) {
      cl.push(`!${GIAI_DOAN[gb].label} — tổng lỗi ${fmtNum(l2.reduce((a, r) => a + (+r.sl || 0), 0))}`);
      l2.forEach((r) => { const ten = thayKhac(r.loi, r.ghi_chu); cl.push(`• ${r.sp ? btpIn(r.sp) : '—'}: ${ten || '—'} ${n(r.sl)}${r.ghi_chu && ten === r.loi ? ` (${r.ghi_chu})` : ''}`); });
    }
    if (!cl.length) cl.push('Không ghi nhận lỗi');
    // 3. Con người
    const cg = [dongDauCN() || `Định biên ${n(c.dinh_bien)} · Có mặt ${n(c.co_mat)} · Vắng ${n(c.vang ?? 0)}`];
    (nghi() ? [] : c.vang_ds || []).filter((r) => r.ns && r.loai).forEach((r) => cg.push(`• Vắng ${ten(r.ns)} — ${VANG[r.loai] || r.loai}${r.loai === 'gio' && r.so_gio ? ` ${fmtGio(r.so_gio)} giờ` : ''}${r.ly_do ? ` (${r.ly_do})` : ''}`));
    tcRows.filter((r) => (r.ns_ds || []).length && r.gio > 0).forEach((r) => cg.push(`• Tăng ca ${r.ns_ds.map(ten).join(', ')}: ${fmtGio(r.gio)} giờ${r.ly_do ? ` (${thayKhac(r.ly_do, r.ghi_chu)})` : ''}`));
    if (c.ky_luat === 'vi_pham') (c.ky_luat_ds || []).filter((r) => r.ns || (r.loi || []).length).forEach((r) => cg.push(`• Vi phạm kỷ luật ${ten(r.ns) || '—'}: ${(r.loi || []).map((l) => thayKhac(l, r.ghi_chu)).join(', ')}`));
    else cg.push('Kỷ luật: Tốt');
    // 4. Máy móc
    const mmL = mayMocDong().map((x) => (x.dau ? `!${x.t}` : `• ${x.t}`));
    if (!mmL.length) mmL.push('Không ghi nhận sự cố');
    // 5, 6
    const vs = g.ve_sinh || {};
    const s5 = [`${vs.danh_gia || '—'}${vs.ghi_chu ? ` — ${vs.ghi_chu}` : ''}`];
    const cc = String(g.can_chu_y || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const nguoi = [cat.person(g.nguoi_giao) || S.profile?.ho_ten, g.luc_giao ? fmtDateTime(g.luc_giao) : ''].filter(Boolean).join(' · ');
    return {
      tieuDe: `Báo cáo giao ca — ${cat.name('bo_phan', g.bo_phan_id) || ''}`,
      phu: `${cat.name('nha_may', nm)} · ${fmtDate(g.ngay)} · ${cat.name('ca', g.ca_id)}${g.kip_id ? ` · ${cat.name('kip', g.kip_id)}` : ''}`,
      nguoi: nguoi ? `Người gửi: ${nguoi}` : '',
      blocks: [{ h: '1. Năng suất', lines: ns }, { h: '2. Chất lượng', lines: cl }, { h: '3. Con người', lines: cg }, { h: '4. Máy móc', lines: mmL },
        { h: '5. Vệ sinh — 5S', lines: s5 }, { h: '6. Cần chú ý', lines: [...(cc.length ? cc.map((x) => `• ${x}`) : ['Không có']), `Đã họp giao ca: ${g.da_hop ? 'Có' : 'Chưa'}`] }],
      tenFile: `GiaoCa_${ascii(cat.name('bo_phan', g.bo_phan_id))}_${g.ngay}_${ascii(cat.name('ca', g.ca_id))}`,
    };
  }
  /**
   * v1.27: dữ liệu BIÊN BẢN GIAO CA (mẫu giấy GMP01-BM03) cho ảnh Zalo / bản in A4 — cùng nội dung như tomTat() nhưng chia cột Hoàn thành / Còn lại.
   * Chữ ký: báo cáo đã gửi dùng chữ ký đã chụp lúc gửi (g.chu_ky); nháp (và ngay sau khi bấm Gửi) dùng chữ ký hiện tại của kíp;
   * báo cáo gửi trước bản 1.27 / kíp chưa có chữ ký thì để trống ô ký và in tên người gửi.
   */
  async function bienBan() {
    const dg = cat.laDongGoi(g.bo_phan_id), c = g.con_nguoi || {};
    const co = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length);
    const n = (v) => (v == null || v === '' ? '—' : fmtNum(v));
    const so = (v) => (v == null || v === '' ? '' : fmtNum(v));
    const ten = (v) => String(v || '').split(' - ')[0];
    const [, gb] = gdOf(dg);
    // 1. Năng suất — Đóng gói: mỗi sản phẩm + quy cách + ngày SX 1 dòng (chi tiết từng xe nằm ở tờ số lượng đóng gói)
    const ns = [];
    if (dg) {
      const ds = tongHopNS(true);
      ds.forEach((x) => { const tl = thungLe(x.ma_tp, x.thung, x.le, x.sku), s = slTP(x.ma_tp, x.ma, x.sku, x.chai, x.quy);
        ns.push({ k: 'b', t: `${tenIn(x.ma, x.ma_tp)}${x.ngay_sx ? ` · NSX ${fmtDate(x.ngay_sx)}` : ''}${x.kip ? ` · ${kipIn(x.kip)}` : ''}${tl ? ` (${tl})` : ''}${x.dh.length ? ` · Mã Đơn Hàng ${x.dh.join(', ')}` : ''}`, a: s.so, dv: s.dv }); });
      const q2 = qc2In();   // không có hàng QC lần 2 thì không hiện
      if (q2.length) {
        ns.push({ k: 'h', t: 'Hàng QC lần 2' });
        q2.forEach((r) => { const tl = thungLe(r.ma_tp, r.thung, r.le, r.tong_sku), s = slTP(r.ma_tp, r.ma_sp, r.tong_sku, r.tong_chai, soChai(r.ma_tp, r.tong_sku, r.tong_chai, r.thung, r.le));
          ns.push({ k: 'b', t: `${tenIn(r.ma_sp, r.ma_tp)}${r.ngay_sx ? ` · NSX ${fmtDate(r.ngay_sx)}` : ''}${tl ? ` (${tl})` : ''}`, a: s.so, dv: s.dv }); });
      }
      const th = tieuHao(g.nang_suat); if (th.length) ns.push({ k: 'b2', t: `Tiêu hao BTP: ${th.map((x) => `${btpIn(x.ma)} ${soDv(x.sl, dvBTP('', x.ma))}`).join(', ')}` });
    } else {
      (g.nang_suat || []).filter((r) => co(r.nd) || co(r.ke_hoach) || co(r.hoan_thanh)).forEach((r) => { const dv = dvSX(r.nd);
        ns.push({ k: 't', t: `${ndIn(r.nd) || '(chưa ghi nội dung)'}${co(r.ke_hoach) ? ` (KH ${soDv(r.ke_hoach, '')})` : ''}`, a: soDv(r.hoan_thanh, ''), dv: co(r.hoan_thanh) || co(AUTO.con_lai(r)) ? dv : '', b: soDv(AUTO.con_lai(r), '') }); });
    }
    if (!ns.length) ns.push({ k: 't', t: 'Chưa có số liệu' });
    // 2. Chất lượng — Đóng gói: QC đầu vào theo sản phẩm + ngày SX (lỗi trong quá trình đóng gói không in)
    const cl = [], l1 = g.loi1 || [];
    if (dg) {
      const m = new Map();
      for (const r of l1) {
        const k = `${r.ma_sp || ''}|${r.ngay_sx || ''}`;
        const x = m.get(k) || { ma: r.ma_sp || '', nsx: r.ngay_sx || '', kiem: 0, loi: 0, du: 0, ds: new Map() };
        x.kiem += +r.tong_kiem || 0; x.du += +r.du || 0;
        for (const it of r.loi_ds || []) if (it.loi && it.sl > 0) { const ten = thayKhac(it.loi, r.ghi_chu); x.loi += +it.sl; x.ds.set(ten, (x.ds.get(ten) || 0) + +it.sl); }
        m.set(k, x);
      }
      const ds = [...m.values()].filter((x) => x.kiem || x.loi || x.du).sort((a, b) => btpName(a.ma).localeCompare(btpName(b.ma), 'vi') || a.nsx.localeCompare(b.nsx));
      if (ds.length) {
        cl.push({ k: 'h', t: GIAI_DOAN[gdOf(true)[0]].label });
        for (const x of ds) {
          cl.push({ k: 'b', t: `${x.ma ? btpIn(x.ma) : '(chưa chọn sản phẩm)'}${x.nsx ? ` · NSX ${fmtDate(x.nsx)}` : ''}: kiểm ${fmtNum(x.kiem)} · lỗi ${fmtNum(x.loi)}${x.kiem > 0 ? ` (${fmtNum((x.loi / x.kiem) * 100, 2)}%)` : ''}${x.du > 0 ? ` · dư ${fmtNum(x.du)}` : ''}`, a: fmtNum(x.loi), dv: dvSP(x.ma) });
          if (x.ds.size) cl.push({ k: 'b2', t: [...x.ds].map(([a, b]) => `${a} ${fmtNum(b)}`).join(', ') });
        }
      } else cl.push({ k: 't', t: 'Không có số liệu QC đầu vào' });
    } else {
      const rows = l1.filter((r) => (r.loi_ds || []).some((x) => x.sl > 0));
      if (rows.length) {
        cl.push({ k: 'h', t: GIAI_DOAN.nguyen_lieu.label });
        rows.forEach((r) => { const it = r.loi_ds.filter((x) => x.loi && x.sl > 0);
          cl.push({ k: 'b', t: `${r.loai_nl || 'Nguyên liệu'}${r.lo_nl ? ` (lô ${r.lo_nl})` : ''}: ${it.map((x) => `${thayKhac(x.loi, r.ghi_chu)} ${fmtNum(x.sl)}`).join(', ')}`, a: fmtNum(it.reduce((a, x) => a + (+x.sl || 0), 0)) }); });
      }
      const l2 = (g.loi2 || []).filter((r) => r.loi || r.sl > 0);
      if (l2.length) {
        cl.push({ k: 'h', t: `${GIAI_DOAN[gb].label} — tổng lỗi ${fmtNum(l2.reduce((a, r) => a + (+r.sl || 0), 0))}` });
        l2.forEach((r) => { const ten = thayKhac(r.loi, r.ghi_chu); cl.push({ k: 'b', t: `${r.sp ? btpIn(r.sp) : '—'}: ${ten || '—'}${r.ghi_chu && ten === r.loi ? ` (${r.ghi_chu})` : ''}`, a: so(r.sl) }); });   // v1.38.1: lỗi trong quá trình không ghi đơn vị (lỗi nắp… không phải lúc nào cũng là chai)
      }
      if (!cl.length) cl.push({ k: 't', t: 'Không ghi nhận lỗi' });
    }
    // 3. Con người
    const cg = [{ k: 't', t: dongDauCN() || `Định biên ${n(c.dinh_bien)} · Có mặt ${n(c.co_mat)} · Vắng ${n(c.vang ?? 0)}` }];
    (nghi() ? [] : c.vang_ds || []).filter((r) => r.ns && r.loai).forEach((r) => cg.push({ k: 'b', t: `Vắng ${ten(r.ns)} — ${VANG[r.loai] || r.loai}${r.loai === 'gio' && r.so_gio ? ` ${fmtGio(r.so_gio)} giờ` : ''}${r.ly_do ? ` (${r.ly_do})` : ''}` }));
    tcRows.filter((r) => (r.ns_ds || []).length && r.gio > 0).forEach((r) => cg.push({ k: 'b', t: `Tăng ca ${r.ns_ds.map(ten).join(', ')}: ${fmtGio(r.gio)} giờ${r.ly_do ? ` (${thayKhac(r.ly_do, r.ghi_chu)})` : ''}` }));
    if (c.ky_luat === 'vi_pham') (c.ky_luat_ds || []).filter((r) => r.ns || (r.loi || []).length).forEach((r) => cg.push({ k: 'b', t: `Vi phạm kỷ luật ${ten(r.ns) || '—'}: ${(r.loi || []).map((l) => thayKhac(l, r.ghi_chu)).join(', ')}` }));
    else cg.push({ k: 't', t: 'Kỷ luật: Tốt' });
    // 4. Máy móc
    const mmL = mayMocDong().map((x) => ({ k: x.dau ? 'h' : 'b', t: x.t }));
    if (!mmL.length) mmL.push({ k: 't', t: 'Không ghi nhận sự cố' });
    // 5, 6
    const vs = g.ve_sinh || {};
    const cc = String(g.can_chu_y || '').split('\n').map((x) => x.trim()).filter(Boolean);
    // đầu biên bản
    const bp = S.cat.byId.bo_phan[g.bo_phan_id] || {}, caRow = S.cat.byId.ca[g.ca_id];
    const nguoiGui = cat.person(g.nguoi_giao) || S.profile?.ho_ten || '';
    let snap = g.chu_ky || null;
    if (!snap && g.trang_thai === 'nhap' && g.kip_id) { const k = S.cat.byId.kip?.[g.kip_id]; if (k?.chu_ky_path) snap = { ten: k.nguoi_ky_ten, path: k.chu_ky_path }; }
    const ky = { img: snap?.path ? await layChuKy(snap.path) : null, ten: (snap?.path && snap.ten) || nguoiGui };
    return {
      meta: { ma: bp.ma_tai_lieu || MAC_DINH.ma, pb: bp.phien_ban || MAC_DINH.pb, ngay: bp.ngay_ban_hanh || MAC_DINH.ngay },
      boPhan: String(cat.name('bo_phan', g.bo_phan_id) || '').toUpperCase(), ca: String(cat.name('ca', g.ca_id) || '').toUpperCase(), kip: g.kip_id ? cat.name('kip', g.kip_id) : '',
      ngay: fmtDate(g.ngay), gio: caRow ? `${hm(caRow.gio_bd)} – ${hm(caRow.gio_kt)}` : '', hop: !!g.da_hop, ky,
      dvt: true,   // v1.34: cột ĐVT; v1.37: cả Sản xuất
      sections: [
        { n: 1, ten: 'Năng suất', phu: '(Số lượng?)', cols: 3, rows: ns },
        { n: 2, ten: 'Chất lượng', phu: '(Hàng lỗi?)', cols: 3, rows: cl },
        { n: 3, ten: 'Con người', phu: 'Sĩ số<br>Kỷ luật lao động', cols: 1, rows: cg },
        { n: 4, ten: 'Máy móc', phu: '(Tình trạng?)', cols: 1, rows: mmL },
        { n: 5, ten: 'Vệ sinh - 5S', phu: '', cols: 1, rows: [{ k: 't', t: `${vs.danh_gia || '—'}${vs.ghi_chu ? ` — ${vs.ghi_chu}` : ''}` }] },
        { n: 6, ten: 'Cần chú ý?', phu: '', cols: 1, rows: cc.length ? cc.map((x) => ({ k: 'b', t: x })) : [{ k: 't', t: 'Không có' }] },
      ],
      phu: dg ? toKemTheo() : [],
    };
  }
  /**
   * v1.33: các tờ kèm biên bản Đóng gói (chỉ khi In / Tải PDF): số lượng đóng gói - xuất hàng, và tờ kiểm soát lỗi QC đầu vào
   * cho TỪNG DÒNG sản phẩm có số liệu (yến chai / yến lon / bát cháo). Xem bienban_phu.js.
   */
  function toKemTheo() {
    const out = [];
    const ca = String(cat.name('ca', g.ca_id) || '').replace(/^Ca\s*/i, '');
    const nhaMay = String(cat.name('nha_may', nm) || '').replace(/^Nhà máy\s*/i, '');
    const ngayNgan = (v) => (v ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(2, 4)}` : '');
    const kipNgan = (v) => String(v || '').replace(/^Kíp\s+/i, '');
    const so = (v) => (v == null || v === '' ? '' : fmtNum(+v));
    const thongTin = [`Ngày đóng gói: ${fmtDate(g.ngay)}`, `Ca: ${ca}`, `Nhà máy: ${nhaMay}`];
    const quy = (maTp) => (tpOf(maTp) ? tenTP(tpOf(maTp)) : maTp || '');
    // ----- tờ số lượng -----
    const coSL = (r) => r.thung != null || r.le != null || r.sku_tay != null || r.sl_tay != null;
    const dongSL = (g.nang_suat || []).filter(coSL).map((r) => { const ma = AUTO.ma_sp_hien(r); return { r, ma, sku: AUTO.tong_sku(r), chai: AUTO.tong_chai(r), dh: r.ma_don_hang || '', ghi: '' }; })
      .concat(qc2In().map((r) => ({ r, ma: r.ma_sp, sku: r.tong_sku, chai: r.tong_chai, dh: '', ghi: 'Hàng QC lần 2' })));
    if (dongSL.length) {
      const cong = (k) => dongSL.reduce((a, x) => a + (+x.r[k] || 0), 0);
      // v1.36: dòng ghi theo chai (kể cả gõ tay): cột chai = số chai quy đổi; cột lốc / hộp ghi đơn vị lốc
      for (const x of dongSL) {
        if (laTPChai(x.r.ma_tp, x.r.ma_sp)) { x.chai = soChai(x.r.ma_tp, x.sku, x.chai, x.r.thung, x.r.le) || null; continue; }
        // quy cách gõ tay "Lốc N …" mà chỉ gõ số lốc: cột chai = số lốc × N
        const moi = !tpOf(x.r.ma_tp) && +(chuanTen(x.r.ma_tp).match(/lốc (\d+)/)?.[1] || 0);
        if (moi && +x.sku > 0 && !(+x.chai > +x.sku)) x.chai = x.sku * moi;
      }
      const dvLoc = (x) => (laTPChai(x.r.ma_tp, x.r.ma_sp) ? (skuLaChai(x.r.ma_tp, x.r.thung, x.r.le, x.sku) ? dvLe(x.r.ma_tp, x.r.ma_sp) : 'lốc') : dvTP(x.r.ma_tp));   // đơn vị của cột SKU
      const dvC = (maTp, ma) => (laTPChai(maTp, ma) ? dvLe(maTp, ma) : dvBTP(maTp, ma));
      out.push({
        ngang: false, tieuDe: 'BÁO CÁO SỐ LƯỢNG ĐÓNG GÓI - XUẤT HÀNG', phuDe: `( Nhà máy ${nhaMay} )`, ma: 'GMP01-BM12v00', pb: '01', hl: '16/06/2025', ghiChu: true,
        thongTin: [thongTin[0]],
        cot: [{ t: 'Ca đóng gói', w: 30, a: 'c' }, { t: 'Ngày sản xuất', w: 50, a: 'c' }, { t: 'Tên sản phẩm', w: 138 }, { t: 'Mã sản phẩm', w: 54, a: 'c' }, { t: 'Mã lô', w: 32, a: 'c' },
          { t: 'Xe sản xuất', w: 30, a: 'c' }, { t: 'Kíp SX', w: 30, a: 'c' }, { t: 'Mã Đơn Hàng', w: 52, a: 'c' }, { t: 'Quy cách đóng gói', w: 50, a: 'c' },
          { t: 'thùng', w: 36, a: 'r', nhom: 'Tổng số lượng' }, { t: 'lẻ', w: 26, a: 'r', nhom: 'Tổng số lượng' },
          { t: 'Tổng SL đóng gói (lốc / hộp)', w: 66, a: 'r' }, { t: 'Tổng SL theo chai / hũ', w: 70, a: 'r' }, { t: 'Ghi chú', w: 86 }],
        dong: dongSL.map(({ r, ma, sku, chai, dh, ghi }) => [ca, ngayNgan(r.ngay_sx), tpOf(r.ma_tp)?.ten_tp || (ma ? btpIn(ma) : ''), ma || '', r.ma_lo || '', r.stt_xe || '', kipNgan(r.kip_sx), dh, quy(r.ma_tp),
          so(r.thung), so(r.le), soDv(sku, dvLoc({ r, sku })), soDv(chai, dvC(r.ma_tp, ma)), ghi]),
        cong: { nhan: 'Cộng', gop: 9, o: [fmtNum(cong('thung')), fmtNum(cong('le')), gopDv(dongSL.map((x) => [dvLoc(x), x.sku])).replace(/ · /g, '\n'),
          gopDv(dongSL.map((x) => [dvC(x.r.ma_tp, x.ma), x.chai])).replace(/ · /g, '\n'), ''] },
      });
    }
    // ----- tờ kiểm soát lỗi theo dòng sản phẩm -----
    const khoa = (s) => noAccent(String(s || '')).toLowerCase().replace(/[^a-z0-9]/g, '');
    const dongCua = (ma) => (laChao(ma) ? 'chao' : loaiBB(ma) === 'lon' ? 'lon' : 'chai');
    const rows = (g.loi1 || []).filter((r) => AUTO.tong_loi(r) != null || +r.tong_kiem > 0);
    for (const dong of ['chai', 'lon', 'chao']) {
      const ds = rows.filter((r) => dongCua(r.ma_sp) === dong);
      if (!ds.length) continue;
      const mau = dong === 'chao' ? { ...TO_LOI.chao, loi: LOI_CHAO.flatMap(([nhom, l]) => l.map((t) => [t, t, nhom])) } : TO_LOI[dong];
      const viTri = new Map(mau.loi.map(([ten], i) => [khoa(ten), i]));
      const tongCot = new Array(mau.loi.length + 1).fill(0);
      let tongKiem = 0, tongLoi = 0, tongDu = 0;
      const dongBang = ds.map((r) => {
        const o = new Array(mau.loi.length + 1).fill(0), khac = [];
        for (const it of r.loi_ds || []) {
          if (!it.loi || !(it.sl > 0)) continue;
          const i = viTri.get(khoa(it.loi));
          if (i == null) { o[mau.loi.length] += +it.sl; if (!isLoiKhac(it.loi)) khac.push(`${it.loi} ${fmtNum(+it.sl)}`); }
          else o[i] += +it.sl;
        }
        const t = o.reduce((a, x) => a + x, 0);
        o.forEach((x, i) => { tongCot[i] += x; }); tongKiem += +r.tong_kiem || 0; tongLoi += t; tongDu += +r.du || 0;
        return [ngayNgan(r.ngay_sx), r.ma_sp ? btpIn(r.ma_sp) : '', r.ma_sp || '', r.ma_lo || '', r.stt_xe || '', kipNgan(r.kip_sx),
          so(r.tong_kiem), ...o.map((x) => (x ? fmtNum(x) : '')), fmtNum(t), '', [...khac, r.ghi_chu || ''].filter(Boolean).join(', '), r.du > 0 ? fmtNum(r.du) : ''];
      });
      const rongLoi = mau.rong || 473 / mau.loi.length;
      out.push({
        ngang: true, tieuDe: `KIỂM SOÁT SẢN PHẨM LỖI TRONG QUÁ TRÌNH QC ĐÓNG GÓI ${mau.ten}`, ma: mau.ma, pb: '01', hl: mau.hl, thongTin,
        cot: [{ t: 'Ngày sản xuất', w: 54, a: 'c', nhom: '' }, { t: 'Tên sản phẩm', w: 128, nhom: '' }, { t: 'Mã sản phẩm', w: 58, a: 'c', nhom: '' }, { t: dong === 'lon' ? 'Mẻ pha chế' : 'Mã lô', w: 36, a: 'c', nhom: '' },
          { t: 'Xe sản xuất', w: 36, a: 'c', nhom: '' }, { t: 'Kíp sản xuất', w: 34, a: 'c', nhom: '' }, { t: 'Số lượng tổng kiểm', w: 56, a: 'r', nhom: '' },
          ...mau.loi.map(([, nhan, nhom]) => ({ t: nhan, w: rongLoi, a: 'c', nhom })),
          { t: 'Khác', w: 36, a: 'c' }, { t: 'Tổng Lỗi', w: 40, a: 'c' }, { t: 'QC', w: 40, a: 'c' }, { t: 'Ghi chú', w: 90 }, { t: 'Số lượng dư', w: 44, a: 'c' }],
        dong: dongBang,
        cong: { nhan: 'Cộng', gop: 6, o: [fmtNum(tongKiem), ...tongCot.map((x) => (x ? fmtNum(x) : '')), fmtNum(tongLoi), '', '', tongDu > 0 ? fmtNum(tongDu) : ''] },
      });
    }
    return out;
  }
  async function guiZalo(hoi) { (await import('./giaoca_zalo.js')).chiaSeZalo(tomTat(), { hoi, bb: await bienBan() }); }
  /** v1.20: Đóng gói có 2 kiểu in: báo cáo (rút gọn) / lưu trữ (đầy đủ như trên màn hình) */
  function chonKieuIn() {
    return new Promise((res) => {
      let done = false;
      const a = el(`<button class="nn-btn nn-btn-primary nn-btn-lg">${icon('print', 18)}In báo cáo (rút gọn)</button>`);
      const b = el(`<button class="nn-btn nn-btn-secondary nn-btn-lg">${icon('print', 18)}In lưu trữ (đầy đủ)</button>`);
      const s = openSheet({ title: 'In báo cáo giao ca', body: '<p><b>Báo cáo (rút gọn)</b>: biên bản giao ca A4 kèm tờ số lượng đóng gói - xuất hàng và tờ kiểm soát sản phẩm lỗi (tờ lỗi in ngang), có chữ ký.</p><p><b>Lưu trữ</b>: in đủ mọi bảng, mọi dòng như trên màn hình.</p>', foot: [b, a], onClose: () => { if (!done) res(null); } });
      a.onclick = () => { done = true; s.close(); res('bao-cao'); };
      b.onclick = () => { done = true; s.close(); res('luu-tru'); };
    });
  }
  /** v1.29: tải biên bản A4 (đúng như ảnh Zalo, có chữ ký) thành file PDF */
  /** v1.33: biên bản + các tờ kèm theo (dùng cho In và Tải PDF; ảnh Zalo chỉ có biên bản) */
  async function toIn() { const bb = await bienBan(); return [...veBienBan(bb, { k: 2 }), ...veToPhu(bb, { k: 2 })]; }
  async function taiPdf() {
    toast('Đang tạo PDF A4…', 'info');
    const { PdfA4, luuTep, tenTep } = await import('./pdf_a4.js');
    const pdf = new PdfA4();
    for (const cv of await toIn()) await pdf.them(cv);
    luuTep(pdf.xong(), tenTep('BienBan_GiaoCa', cat.name('bo_phan', g.bo_phan_id), g.ngay, cat.name('ca', g.ca_id), g.kip_id ? cat.name('kip', g.kip_id) : ''));
    toast('Đã tải file PDF', 'success');
  }
  async function inGiaoCa() {
    let kieu = 'bien-ban';   // v1.27: Sản xuất in thẳng biên bản A4; Đóng gói chọn rút gọn (= biên bản A4) hoặc lưu trữ (đầy đủ như màn hình)
    if (cat.laDongGoi(g.bo_phan_id)) { kieu = await chonKieuIn(); if (!kieu) return; if (kieu === 'bao-cao') kieu = 'bien-ban'; }
    if (kieu === 'bien-ban') { toast('Đang chuẩn bị bản in A4…', 'info'); await inCacTo(await toIn()); return; }
    const qs = $('[data-qcsum]', main); if (qs) qs.innerHTML = qcTongHop();
    paintNsTong();
    document.body.dataset.in = kieu;
    const xong = () => { delete document.body.dataset.in; window.removeEventListener('afterprint', xong); };
    window.addEventListener('afterprint', xong);
    setTimeout(() => window.print(), 150);
  }
  function tong(key) {
    if (key === 'ns') paintNsTong();
    const k = colsKey(key), rows = rowsOf(key) || [];
    if (key === 'vg') {
      const n = (l) => rows.filter((r) => r.ns && r.loai === l).length;
      $('[data-tong="vg"]', main).textContent = `Cả ngày: ${n('ca_ngay')} · nửa buổi: ${n('nua_buoi')} · theo giờ: ${fmtNum(rows.filter((r) => r.loai === 'gio').reduce((a, r) => a + (+r.so_gio || 0), 0), 1)} giờ`;
      return;
    }
    if (!TONG[k]) return;
    if (key === 'tc') { const ds = tachTC(rows).filter((r) => r.ns);
      $('[data-tong="tc"]', main).textContent = `${ds.length} người · Giờ tăng ca: ${fmtNum(ds.reduce((a, r) => a + (+r.gio || 0), 0), 1)}`; return; }
    if (key === 'kl') { $('[data-tong="kl"]', main).textContent = `${rows.filter((r) => r.ns).length} người · ${rows.reduce((a, r) => a + (r.loi || []).length, 0)} lỗi`; return; }
    $(`[data-tong="${key}"]`, main).textContent = TONG[k].map(([c, l]) => { const t = COLS[k].find((x) => x[0] === c)?.[3];
      return `${l}: ${fmtNum(rows.reduce((a, r) => a + (+valOf(r, c, t) || 0), 0), key === 'tc' ? 1 : 0)}`; }).join(' · ');
  }
  let listId = '', curK = '', fit = false;   // v1.19: Đóng gói — Năng suất / Chất lượng vừa khung màn hình, chữ dài xuống dòng, tiêu đề cố định
  const listOf = (t) => (t.startsWith('list:') ? t.slice(5) : t.startsWith('listdec:') ? t.slice(8) : null);
  const viGio = (v) => (v == null ? '' : String(v).replace('.', ','));
  function cell(r, i, [c, , w, t = 'text']) {
    const dis = ed ? '' : 'disabled';
    const st = fit ? 'style="min-width:0;width:100%"' : `style="min-width:${w}px;width:100%"`;
    // v1.10: nhiều lỗi trên 1 dòng — mỗi lỗi: tên (chọn hoặc gõ) + số lượng
    if (t === 'loids') {
      const v = loiVar(curK, r);
      return `<div class="gc-loids"${fit ? '' : ` style="min-width:${w}px"`}>${(r.loi_ds || []).map((x, j) => `<div class="nn-row" style="padding:0 0 4px;gap:4px;flex-wrap:nowrap">
        <input class="nn-input" style="flex:1;min-width:${fit ? 0 : 150}px" list="dl-${esc(listId)}-${v}" data-r="${i}" data-li="${j}" data-lf="loi" value="${esc(x.loi ?? '')}" placeholder="Chọn hoặc gõ lỗi" ${dis}>
        <input class="nn-input" style="width:${fit ? 52 : 72}px;flex:none" inputmode="numeric" data-r="${i}" data-li="${j}" data-lf="sl" data-t="num" value="${esc(x.sl != null ? fmtNum(x.sl) : '')}" placeholder="SL" ${dis}>
        ${ed ? `<button class="nn-btn nn-btn-ghost nn-btn-sm" data-lrm="${esc(listId)}:${i}:${j}" aria-label="Bỏ lỗi này">${icon('x', 14)}</button>` : ''}</div>`).join('')}
        ${ed ? `<button class="nn-btn nn-btn-ghost nn-btn-sm" data-ladd="${esc(listId)}:${i}">${icon('plus', 14)}lỗi</button>` : (r.loi_ds || []).length ? '' : '—'}</div>`;
    }
    if (t === 'xe') return nutXe(`data-xe="${listId}:${i}"`, r[c], dis);   // v1.39: 1 dòng chọn được nhiều xe
    if (t.startsWith('multi:')) {   // v1.18: chọn nhiều người trong 1 ô
      const ds = r[c] || [];
      const txt = ds.length ? ds.map((x) => esc(String(x).split(' - ')[0])).join(', ') : '';
      return `<button type="button" class="nn-input gc-multi" style="min-width:${w}px;width:100%;text-align:left;height:auto;min-height:40px;white-space:normal;cursor:pointer" data-multi="${i}" title="${esc(ds.join(', '))}" ${dis}>
        ${ds.length ? `<b>${ds.length} người:</b> ${txt}` : '<span class="muted">Bấm để chọn người…</span>'}</button>`;
    }
    if (t.startsWith('chk:')) {
      const cur = r[c] || [];
      return `<div class="nn-row" style="padding:0;gap:6px;flex-wrap:wrap;min-width:${w}px">${SEL[t.slice(4)](r).map(([v, l]) => `<label class="chip" style="gap:6px;cursor:pointer">
        <input type="checkbox" data-r="${i}" data-c="${c}" data-chk="${esc(v)}" ${cur.includes(v) ? 'checked' : ''} ${dis} style="width:18px;height:18px">${esc(l)}</label>`).join('') || '<span class="t-cap">Chưa có danh sách — Danh mục → Danh sách nhập nhanh</span>'}</div>`;
    }
    if (t.startsWith('listdec:')) return `<input class="nn-input" ${st} list="dl-${esc(listId)}-${listOf(t)}" data-r="${i}" data-c="${c}" data-t="dec" inputmode="decimal" value="${esc(viGio(r[c]))}" placeholder="Chọn hoặc gõ" ${dis}>`;
    if (t === 'tay') { const v = AUTO[c](r), man = r[TAYK[c]] != null;
      return `<input class="nn-input${man ? ' sl-tay' : ''}" ${st} data-r="${i}" data-c="${c}" data-t="tay" inputmode="numeric" value="${v == null ? '' : esc(fmtNum(v))}" title="${man ? 'Đã sửa tay — xóa trống ô để tính lại theo công thức' : 'Tự tính theo công thức — gõ số để sửa tay'}" ${dis}>`; }
    if (t === 'auto') { const v = AUTO[c]?.(r); return `<span class="gc-auto" data-auto="${i}:${c}">${v == null || v === '' ? '—' : typeof v === 'number' ? fmtNum(v) : esc(v)}</span>`; }
    if (t === 'num' || t === 'dec') return `<input class="nn-input" ${st} data-r="${i}" data-c="${c}" data-t="${t}" inputmode="${t === 'num' ? 'numeric' : 'decimal'}" value="${esc(r[c] != null ? fmtNum(r[c], t === 'dec' ? 1 : 0) : '')}" ${dis}>`;
    if (t === 'date') return `<input class="nn-input" type="date" ${st} data-r="${i}" data-c="${c}" value="${esc(r[c] || '')}" ${dis}>`;
    if (t.startsWith('sel:')) {
      const opts = SEL[t.slice(4)](r);
      const cur = r[c] ?? '';
      if (fit) return selWrap(`data-r="${i}" data-c="${c}"`, opts, cur, t === 'sel:ns' ? cat.person(cur) || cur : cur, dis);
      return `<select class="nn-input" ${st} data-r="${i}" data-c="${c}" ${dis}><option value="">—</option>${cur && !opts.some(([v]) => v === cur) ? `<option value="${esc(cur)}" selected>${esc(t === 'sel:ns' ? cat.person(cur) || cur : cur)}</option>` : ''}
        ${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    }
    if (t.startsWith('list:')) return `<input class="nn-input" ${st} list="dl-${esc(listId)}-${listOf(t)}" data-r="${i}" data-c="${c}" value="${esc(r[c] ?? '')}" placeholder="Chọn hoặc gõ" ${dis}>`;
    const ph = c === 'ma_lo' && curK === 'cl_qa' ? (loaiBB(r.ma_sp) === 'lon' ? 'Mẻ pha chế' : 'Mã lô') : '';
    return `<textarea class="nn-input gc-ta" rows="1" ${st} data-r="${i}" data-c="${c}" placeholder="${ph}" ${dis}>${esc(r[c] ?? '')}</textarea>`;
  }
  function tbl(key) {
    const k = colsKey(key), cols = COLS[k];
    const rows = rowsOf(key);
    const box = $(`[data-tb="${key}"]`, main);
    const lists = cols.map(([, , , t]) => t && listOf(t)).filter(Boolean);
    listId = key; curK = k; ed = canEdit || (canCN && CN_KEYS.includes(key));
    fit = cat.laDongGoi(g.bo_phan_id) && ['ns', 'cl1', 'cl2', 'qc2'].includes(key);
    const items = (l) => (l === 'loi' ? LISTS.loi(gdKey(key)) : LISTS[l]?.() || []);
    const dls = [...lists.map((l) => [l, items(l)]), ...(cols.some(([, , , t]) => t === 'loids') ? (k === 'cl_qa' ? [...new Set(rows.map((r) => r.ma_sp || ''))].map((m) => [loiVar(k, { ma_sp: m }), loiQA(m)]) : [['nl', LISTS.loi(gdKey(key))]]) : [])];
    box.innerHTML = `${dls.map(([l, ds]) => `<datalist id="dl-${key}-${l}">${ds.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`).join('')}
      <div class="${fit ? 'dg-wrap dg-scroll' : 'nn-table-wrap'}"><table class="${fit ? 'dg-fit gc-fit' : 'nn-table gc-tb'}">${fit ? colgroup([...cols.map((x) => x[2]), ...(ed ? [key === 'ns' ? 62 : 40] : [])]) : ''}<thead><tr>${cols.map(([, l]) => `<th>${esc(l)}</th>`).join('')}${ed ? '<th></th>' : ''}</tr></thead><tbody>
      ${rows.map((r, i) => `<tr>${cols.map((col) => `<td${fit ? ` data-l="${esc(col[1])}"` : ''}>${cell(r, i, col)}</td>`).join('')}
        ${ed ? `<td style="white-space:nowrap">${key === 'ns' && k === 'ns_dg' ? `<button class="nn-btn nn-btn-ghost nn-btn-sm" data-dup="${i}" title="Chép dòng này xuống dưới (STT xe +1)">${icon('copy', 14)}</button>` : ''}
          <button class="nn-btn nn-btn-ghost nn-btn-sm" data-rm="${key}:${i}" aria-label="Xóa dòng">${icon('x', 14)}</button></td>` : ''}</tr>`).join('')
        || `<tr><td colspan="${cols.length + 1}" class="muted">Chưa có dòng nào</td></tr>`}</tbody></table></div>`;
    $$('textarea.gc-ta', box).forEach(grow);
    $$('[data-t="num"], [data-t="tay"]', box).forEach((x) => bindNum(x, 'int'));
    $$('.gc-loids input', box).forEach((x) => { x.onkeydown = (ev) => { if (ev.key === 'Enter') ev.preventDefault(); }; });
    const paintAuto = (i) => { for (const [c, , , t] of cols) {
      if (t === 'auto') { const a = box.querySelector(`[data-auto="${i}:${c}"]`); const v = AUTO[c]?.(rows[i]); if (a) a.textContent = v == null || v === '' ? '—' : typeof v === 'number' ? fmtNum(v) : v; }
      if (t === 'tay') { const a = box.querySelector(`[data-r="${i}"][data-c="${c}"]`); if (a) { a.classList.toggle('sl-tay', rows[i][TAYK[c]] != null); if (document.activeElement !== a) { const v = AUTO[c](rows[i]); a.value = v == null ? '' : fmtNum(v); } } }
    } };
    const upd = (x, e) => {
      if (x.tagName === 'SELECT') { const lb = x.closest('.dg-sel')?.querySelector('.dg-sel-t'); if (lb) lb.textContent = x.selectedOptions[0]?.textContent || '—'; }
      const i = +x.dataset.r, c = x.dataset.c, t = x.dataset.t;
      if (x.dataset.chk != null) {                                  // ô tích nhiều lựa chọn
        const cur = rows[i][c] || [];
        rows[i][c] = x.checked ? [...new Set([...cur, x.dataset.chk])] : cur.filter((y) => y !== x.dataset.chk);
        tong(key); return;
      }
      if (x.dataset.li != null) {                                   // ô trong danh sách nhiều lỗi
        const it = rows[i].loi_ds[+x.dataset.li];
        it[x.dataset.lf] = x.dataset.lf === 'sl' ? toInt(x.value) : x.value;
        paintAuto(i); tong(key); return;
      }
      if (t === 'tay') {   // sửa tay: để trống hoặc trùng công thức -> bỏ sửa tay
        const n = toInt(x.value), kk = TAYK[c]; rows[i][kk] = null; rows[i][kk] = n == null || n === AUTO[c](rows[i]) ? null : n;
        if (e?.type === 'change') { const v = AUTO[c](rows[i]); x.value = v == null ? '' : fmtNum(v); }
        paintAuto(i); tong(key); return;
      }
      if ((c === 'ma_tp' || c === 'kip_sx') && x.value === QC_TAY) {   // v1.28 / v1.29: gõ tự do quy cách đóng gói, kíp SX
        if (e?.type === 'change') (c === 'ma_tp' ? hoiQuyCach(rows[i].ma_tp) : hoiKipSX(rows[i].kip_sx)).then((tx) => { if (tx != null) { rows[i][c] = tx; paintAuto(i); tong(key); } tbl(key); });
        return;
      }
      rows[i][c] = t === 'num' ? toInt(x.value) : t === 'dec' ? toNum(x.value) : x.value;
      if ((k === 'ns_dg' || k === 'qc2') && (c === 'ma_sp' || c === 'ngay_sx') && e?.type === 'change') {
        const r = rows[i];
        if (c === 'ma_sp') {
          if (r.ma_tp && tpOf(r.ma_tp) && tpOf(r.ma_tp).ma_btp !== r.ma_sp) r.ma_tp = '';   // quy cách gõ tự do (không có trong danh mục) thì giữ nguyên
          const ds = SEL.tpsp(r).filter(([v]) => v !== QC_TAY); if (!r.ma_tp && ds.length === 1) r.ma_tp = ds[0][0];
        }
        if (k === 'ns_dg' && !r.ma_lo) { const tr = rows.slice(0, i).reverse().find((y) => y.ma_sp === r.ma_sp && y.ngay_sx === r.ngay_sx && y.ma_lo); if (tr) r.ma_lo = tr.ma_lo; }
        return tbl(key);
      }
      // QA đầu vào: đổi sản phẩm -> đổi cột / danh sách lỗi theo lon - chai; mã lô, kíp lấy theo dòng năng suất cùng sản phẩm + ngày SX
      if (k === 'cl_qa' && (c === 'ma_sp' || c === 'ngay_sx') && e?.type === 'change') {
        const r = rows[i], ns = (g.nang_suat || []).find((y) => y.ma_sp === r.ma_sp && (!r.ngay_sx || y.ngay_sx === r.ngay_sx));
        if (ns) { r.ma_lo ||= ns.ma_lo || ''; r.kip_sx ||= ns.kip_sx || ''; r.ngay_sx ||= ns.ngay_sx; }
        return tbl(key);
      }
      if (x.tagName === 'TEXTAREA') grow(x);
      paintAuto(i); tong(key);
      if (key === 'vg' || key === 'tc') paintCNref();
    };
    box.oninput = (e) => { const x = e.target.closest('[data-r]'); if (x && x.dataset.chk == null) upd(x); };
    box.onchange = (e) => { const x = e.target.closest('[data-r]'); if (x) upd(x, e); };
    tong(key);
  }

  /** Lưu nháp hoặc gửi */
  const co = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length);
  // v1.10: bỏ lỗi trống trong danh sách lỗi của dòng trước khi xét dòng trống
  const clean = (arr) => arr.map((r) => (r.loi_ds ? { ...r, loi_ds: r.loi_ds.filter((x) => co(x.loi) || co(x.sl)) } : r)).filter((r) => Object.values(r).some(co));
  /** v1.31: kiểm tra phần 3. Con người (dùng khi Gửi báo cáo và khi Lưu phần Con người sau khi gửi) */
  function kiemCN(errs) {
    if (!nghi() && cn.co_mat == null) errs.push('Chưa nhập sĩ số có mặt');
    if (cn.ky_luat === 'vi_pham') {
      const ds = clean(cn.ky_luat_ds);
      if (!ds.length) errs.push('Có vi phạm kỷ luật thì thêm người vi phạm');
      ds.forEach((r, i) => { if (!String(r.ns || '').trim()) errs.push(`Kỷ luật dòng ${i + 1}: chọn người vi phạm`);
        if (!(r.loi || []).length) errs.push(`Kỷ luật dòng ${i + 1}: tích lỗi vi phạm`);
        if ((r.loi || []).some((x) => isLoiKhac(x)) && !String(r.ghi_chu || '').trim()) errs.push(`Kỷ luật ${r.ns || `dòng ${i + 1}`}: có "lỗi khác" thì phải ghi chú`); });
    }
    clean(tcRows).forEach((r, i) => { if (!(r.ns_ds || []).length || !(r.gio > 0)) errs.push(`Tăng ca dòng ${i + 1}: chọn người và nhập số giờ`);
      if (isLoiKhac(r.ly_do) && !String(r.ghi_chu || '').trim()) errs.push(`Tăng ca dòng ${i + 1}: lý do khác thì phải ghi chú`); });
    if (!nghi()) clean(cn.vang_ds).forEach((r, i) => { if (!r.ns || !r.loai) errs.push(`Người vắng dòng ${i + 1}: chọn người và hình thức`); else if (r.loai === 'gio' && !(r.so_gio > 0)) errs.push(`Người vắng dòng ${i + 1}: nhập số giờ nghỉ`); });
  }
  /** Phần Con người đúng dạng lưu: dòng trống bỏ, tăng ca tách mỗi người 1 dòng, kỷ luật theo từng người + bản gộp cho báo cáo cũ */
  function conNguoiBody() {
    const tc = clean(tachTC(clean(tcRows)));
    const ds = cn.ky_luat === 'vi_pham' ? clean(cn.ky_luat_ds) : [];
    const nn = nghi() ? { vang_ds: [], vang: 0, gio_vang: 0, dinh_bien: null, dinh_bien_goc: cn.dinh_bien ?? cn.dinh_bien_goc ?? null, co_mat: tongNghi().nguoi, thuc_te: tongNghi().nguoi } : { vang_ds: clean(cn.vang_ds), dinh_bien_goc: undefined };
    // v1.43: chụp danh sách người của kíp lúc lập / gửi (Bảng chấm công dùng) — sửa sau khi gửi thì giữ bản đã chụp
    const dsKip = canEdit ? (g.kip_id ? (S.cat.nhan_su_ca || []).filter((r) => r.hoat_dong !== false && r.nha_may_id === nm && r.kip_id === g.kip_id).map((r) => (r.ma_nv ? `${r.ho_ten} - ${r.ma_nv}` : r.ho_ten)) : undefined) : cn.ds_kip;
    return { ...cn, muon: undefined, cho_muon: undefined, dieu_dong: undefined, ghi_chu: undefined, ...nn, ds_kip: dsKip, tang_ca: tc, tong_gio_tang_ca: tc.reduce((a, r) => a + (+r.gio || 0), 0),
      ky_luat_ds: ds, ky_luat_loi: [...new Set(ds.flatMap((r) => r.loi || []))], ky_luat_nguoi: ds.map((r) => r.ns).filter(Boolean),
      ky_luat_ghi_chu: ds.filter((r) => String(r.ghi_chu || '').trim()).map((r) => `${r.ns}: ${r.ghi_chu}`).join('; ') };
  }
  /** v1.31: dòng khung Hàng QC lần 2 có số liệu (dòng chỉ có ngày mặc định thì bỏ) + giá trị tự tính để in / xuất đúng như lúc gửi */
  const qc2Co = (r) => ['ma_sp', 'ma_tp', 'thung', 'le', 'sku_tay', 'sl_tay'].some((k) => co(r[k]));
  const qc2Luu = () => (cat.laDongGoi(g.bo_phan_id) && Array.isArray(g.qc_lan2) ? g.qc_lan2.filter(qc2Co).map((r) => ({ ...r, ma_sp: AUTO.ma_sp_hien(r), ten_sp: btpName(AUTO.ma_sp_hien(r)), ten_tp: AUTO.ten_tp(r), quy_cach: AUTO.quy_cach(r), tong_sku: AUTO.tong_sku(r), tong_chai: AUTO.tong_chai(r) })) : null);

  async function luu(gui) {
    if (!g.ngay || !g.ca_id || !g.bo_phan_id) return toast('Chọn đủ ngày, ca, bộ phận', 'warning');
    const dg = cat.laDongGoi(g.bo_phan_id);
    if (gui) {
      const errs = [];
      kiemCN(errs);
      if (!g.ve_sinh.danh_gia) errs.push('Chưa đánh giá Vệ sinh 5S');
      if (g.ve_sinh.danh_gia === 'Không đạt' && !String(g.ve_sinh.ghi_chu || '').trim()) errs.push('5S Không đạt thì phải ghi chú');
      clean(g.loi2).forEach((r, i) => { if (!String(r.loi || '').trim()) errs.push(`Lỗi trong quá trình dòng ${i + 1}: chưa chọn loại lỗi`);
        if (isLoiKhac(r.loi) && !String(r.ghi_chu || '').trim()) errs.push(`Lỗi "${r.loi}" phải ghi chú`); if (!(r.sl > 0)) errs.push(`Lỗi "${r.loi || '?'}": chưa nhập SL`); });
      const t1 = dg ? 'QA đầu vào' : 'Lỗi nguyên liệu';
      clean(g.loi1).forEach((r, i) => {
        if (dg && !r.ma_sp) errs.push(`${t1} dòng ${i + 1}: chưa chọn sản phẩm`);
        if (!dg && !String(r.loai_nl || '').trim()) errs.push(`${t1} dòng ${i + 1}: chưa nhập loại nguyên liệu`);
        if (!r.loi_ds.length && !(dg && r.tong_kiem > 0)) errs.push(`${t1} dòng ${i + 1}: chưa ghi lỗi`);
        r.loi_ds.forEach((x) => { if (!String(x.loi || '').trim()) errs.push(`${t1} dòng ${i + 1}: có số lượng nhưng chưa chọn lỗi`); else if (!(x.sl > 0)) errs.push(`${t1} dòng ${i + 1}: lỗi "${x.loi}" chưa nhập SL`); });
        if (r.loi_ds.some((x) => isLoiKhac(x.loi)) && !String(r.ghi_chu || '').trim()) errs.push(`${t1} dòng ${i + 1}: có "lỗi khác" thì phải ghi chú`);
      });
      if (dg && Array.isArray(g.qc_lan2)) g.qc_lan2.filter(qc2Co).forEach((r, i) => { if (!AUTO.ma_sp_hien(r)) errs.push(`Hàng QC lần 2 dòng ${i + 1}: chưa chọn tên BTP`); if (!r.ma_tp) errs.push(`Hàng QC lần 2 dòng ${i + 1}: chưa chọn quy cách đóng gói`); if (AUTO.tong_chai(r) == null) errs.push(`Hàng QC lần 2 dòng ${i + 1}: chưa nhập số thùng / lẻ`); });
      if (dg) clean(g.nang_suat).forEach((r, i) => { if (r.ngay_sx && g.ngay && r.ngay_sx > g.ngay) errs.push(`Năng suất dòng ${i + 1}: ngày SX sau ngày đóng gói`);
        if (!AUTO.ma_sp_hien(r)) errs.push(`Năng suất dòng ${i + 1}: chưa chọn tên sản phẩm`); if (!r.ma_tp) errs.push(`Năng suất dòng ${i + 1}: chưa chọn quy cách đóng gói`); });
      if (errs.length) return toast(errs.slice(0, 4).join(' · '), 'danger', 'Chưa gửi được');
      if (!(await confirmBox('Gửi báo cáo giao ca? Sau khi gửi, báo cáo bị khóa — muốn sửa phải nhờ quản lý / admin mở khóa.', { ok: 'Gửi báo cáo' }))) return;
    }
    // Lưu giá trị tự tính vào dòng để xuất / in đúng như lúc gửi
    const ns = clean(g.nang_suat).map((r) => (dg ? { ...r, ca_dg: AUTO.ca_dg(), ngay_dg: AUTO.ngay_dg(), ma_sp: AUTO.ma_sp_hien(r), ten_sp: btpName(AUTO.ma_sp_hien(r)), ten_tp: AUTO.ten_tp(r),
      quy_cach: AUTO.quy_cach(r), tong_sku: AUTO.tong_sku(r), tong_chai: AUTO.tong_chai(r), nha_may: cat.name('nha_may', nm) }
      : { ...r, con_lai: AUTO.con_lai(r) }));
    const [ga, gb] = gdOf(dg);
    // lưu luôn giá trị tự tính (tổng lỗi, tỷ lệ, mã / tên SP…) để in, xuất đúng như lúc gửi; sl = tổng lỗi, loi = các lỗi nối lại (cho báo cáo cũ)
    const l1 = clean(g.loi1).map((r) => ({ ...r, gd: ga, sl: AUTO.tong_loi(r), loi: r.loi_ds.map((x) => x.loi).join(', '),
      ...(dg ? { ngay_dg: AUTO.ngay_dg(), ma_sp: r.ma_sp || '', sp: r.ma_sp || '', ten_sp: r.ma_sp ? btpName(r.ma_sp) : '', loai_bb: loaiBB(r.ma_sp), ty_le: AUTO.ty_le(r) } : {}) }));
    const chatLuong = [...l1, ...clean(g.loi2).map((r) => ({ ...r, gd: gb }))];
    const body = { ...g, gui, nang_suat: ns, chat_luong: chatLuong, may_moc: clean(g.may_moc), kip_id: g.kip_id || null, qc_lan2: qc2Luu(), con_nguoi: conNguoiBody() };
    const nid = await rpc('luu_giao_ca', { p: body });
    toast(gui ? 'Đã gửi báo cáo giao ca' : 'Đã lưu nháp', 'success');
    const tt = gui ? tomTat() : null;   // v1.23: dựng tóm tắt trước khi tải lại phiếu
    const bb = gui ? await bienBan().catch(() => null) : null;   // v1.27: biên bản A4 (chữ ký hiện tại của kíp — máy chủ vừa chụp đúng chữ ký này)
    if (nid !== id) go(`#/giao-ca/${nid}`); else editor(main, id);
    if (tt) (await import('./giaoca_zalo.js')).chiaSeZalo(tt, { hoi: true, bb });   // v1.23: hỏi gửi lên nhóm Zalo
  }

  main.onclick = async (e) => {
    const t = e.target;
    const add = t.closest('[data-add]');
    const xb = t.closest('[data-xe]');
    if (xb) { if (xb.disabled) return;
      const [k, i] = xb.dataset.xe.split(':'), r = rowsOf(k)[+i];
      const v = await chonXe(r.ma_sp, r.stt_xe);
      if (v != null) { r.stt_xe = v; tbl(k); }
      return; }
    const mu = t.closest('[data-multi]');
    if (mu) { if (mu.disabled) return;
      const r = tcRows[+mu.dataset.multi], cur = r.ns_ds || [];
      const opts = [...new Set([...LISTS.nsca(), ...cur])].map((v) => { const [ten, ...ma] = String(v).split(' - '); return { value: v, label: ten, sub: ma.join(' - ') }; });
      const v = await chonNhieu({ title: `${nghi() ? 'Người đi làm' : 'Người tăng ca'} (cùng số giờ, lý do)`, options: opts, value: cur, search: true, free: true });   // v1.29: người làm thay gõ tên tự do
      if (v) { r.ns_ds = v; tbl('tc'); paintCNref(); }
      return; }
    if (add) { const k = add.dataset.add, dg = cat.laDongGoi(g.bo_phan_id);
      rowsOf(k).push(k === 'ns' && dg ? { ngay_sx: g.ngay } : k === 'qc2' ? { ngay_sx: g.ngay } : k === 'tc' ? (nghi() ? { ns_ds: [], gio: gioCaNghi() } : { ns_ds: [] }) : k === 'vg' ? { loai: 'ca_ngay' } : k === 'kl' ? { loi: [] } : k === 'cl1' ? (dg ? { ngay_sx: g.ngay, loi_ds: [{}] } : { loi_ds: [{}] }) : {}); build(); return; }
    if (t.closest('[data-qc2on]')) { g.qc_lan2 = [{ ngay_sx: g.ngay }]; build(); return; }
    if (t.closest('[data-qc2off]')) {
      if ((g.qc_lan2 || []).some(qc2Co) && !(await confirmBox('Bỏ khung Hàng QC lần 2? Các dòng đã nhập trong khung sẽ mất.', { ok: 'Bỏ khung' }))) return;
      g.qc_lan2 = null; build(); return; }
    const la = t.closest('[data-ladd]');
    if (la) { const [k, i] = la.dataset.ladd.split(':'); const r = rowsOf(k)[+i]; (r.loi_ds ||= []).push({}); tbl(k); return; }
    const lr = t.closest('[data-lrm]');
    if (lr) { const [k, i, j] = lr.dataset.lrm.split(':'); rowsOf(k)[+i].loi_ds.splice(+j, 1); tbl(k); return; }
    const rm = t.closest('[data-rm]');
    if (rm) { const [k, i] = rm.dataset.rm.split(':'); rowsOf(k).splice(+i, 1); build(); return; }
    const dup = t.closest('[data-dup]');
    if (dup) { const i = +dup.dataset.dup, r = g.nang_suat[i], nhieu = xeDs(r.stt_xe).length > 1;   // dòng nhiều xe: chép thông tin, để trống xe và số lượng
      g.nang_suat.splice(i + 1, 0, nhieu ? { ...r, stt_xe: '', thung: null, le: null, sku_tay: null, sl_tay: null } : { ...r, stt_xe: r.stt_xe ? xeKe(r.ma_sp, r.stt_xe) : r.stt_xe }); build(); return; }
    try {
      if (t.closest('[data-fill]')) {
        if (!g.ca_id) return toast('Chọn ca trước', 'warning');
        const r = await tuPhieu(g);
        const de = (r.nang_suat && g.nang_suat.length) || g.loi2.length || g.may_moc.length || (r.qa && g.loi1.length);
        const t1 = cat.laDongGoi(g.bo_phan_id) ? 'QC đầu vào' : 'lỗi nguyên liệu';
        if (de && !(await confirmBox(`Ghi đè ${r.nang_suat ? 'Năng suất, ' : ''}${r.qa ? `${t1}, ` : ''}lỗi trong quá trình, Máy móc bằng số liệu từ phiếu?${r.qa ? '' : ` (Bảng ${t1} giữ nguyên)`}`, { ok: 'Ghi đè' }))) return;
        if (r.nang_suat) g.nang_suat = r.nang_suat;
        const ga = gdOf(cat.laDongGoi(g.bo_phan_id))[0];
        Object.assign(g, { chat_luong: [...(r.qa || g.loi1.map((x) => ({ ...x, gd: ga }))), ...r.chat_luong], may_moc: r.may_moc }); splitCL();
        build(); toast(r.so_phieu ? `Đã lấy số từ ${r.so_phieu} phiếu` : 'Không có phiếu nào của bộ phận, ngày, ca này', r.so_phieu ? 'success' : 'warning');
      } else if (t.closest('[data-savecn]')) {
        const errs = []; kiemCN(errs);
        if (errs.length) return toast(errs.slice(0, 4).join(' · '), 'danger', 'Chưa lưu được');
        await rpc('sua_con_nguoi_giao_ca', { p_id: id, p_con_nguoi: conNguoiBody() });
        toast('Đã lưu phần Con người của báo cáo', 'success'); editor(main, id);
      } else if (t.closest('[data-draft]')) await luu(false);
      else if (t.closest('[data-send]')) await luu(true);
      else if (t.closest('[data-unlock]')) {
        const ly = await askText('Mở khóa báo cáo giao ca', 'Lý do mở khóa (bắt buộc — lưu vào nhật ký)', '', 'Mở khóa');
        if (ly == null) return;
        await rpc('mo_khoa_giao_ca', { p_id: id, p_ly_do: ly }); toast('Đã mở khóa — báo cáo trở về nháp', 'info'); editor(main, id);
      } else if (t.closest('[data-xoa]')) {
        const ly = await askText(`Xóa hẳn: ${tieuDe(g)}`, 'Lý do xóa (bắt buộc — không khôi phục được, nhật ký giữ bản chụp)', '', 'Xóa hẳn');
        if (ly == null) return;
        await rpc('xoa_giao_ca', { p_id: id, p_ly_do: ly }); toast('Đã xóa báo cáo giao ca', 'info'); go(`#/giao-ca?bp=${g.bo_phan_id}`);
      } else if (t.closest('[data-zalo]')) await guiZalo(false);
      else if (t.closest('[data-print]')) await inGiaoCa();
      else if (t.closest('[data-pdf]')) await taiPdf();
    } catch (err) { toast(errText(err), 'danger'); }
  };
  await napSpCa();
  build();
  if (capBienBan) capBienBan(bienBan);   // v1.29: để layBienBan() (PDF gộp) lấy được hàm dựng biên bản của báo cáo này
}

/** v1.29: dựng biên bản của 1 báo cáo đã lưu mà không hiện ra màn hình (dùng cho PDF gộp) */
let capBienBan = null;
export async function layBienBan(id) {
  let fn = null;
  capBienBan = (f) => { fn = f; };
  try { await editor(document.createElement('div'), id, ''); } finally { capBienBan = null; }
  return fn ? fn() : null;
}

/** Ô chữ tự giãn chiều cao để chữ dài xuống dòng, không bị khuất */
function grow(t) { t.style.height = 'auto'; t.style.height = `${Math.max(36, t.scrollHeight + 2)}px`; }
