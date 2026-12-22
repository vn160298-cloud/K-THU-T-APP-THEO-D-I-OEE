// v1.31 — Chọn NHIỀU báo cáo giao ca trong danh sách rồi: Tải PDF (gộp 1 file), Tải ảnh (mỗi ảnh 1 tệp) hoặc Gửi Zalo (ảnh hoặc PDF, không kèm chữ).
// Không phụ thuộc giaoca.js: nhận hàm layBB(id) -> dữ liệu biên bản (xem bienban.js) từ nơi gọi, nên thử riêng được.
import { S, cat } from '../api.js';
import { icon } from '../lib.js';
import { el, toast, openSheet } from '../ui.js';
import { veBienBan } from './bienban.js';
import { veToPhu } from './bienban_phu.js';
import { PdfA4, luuTep, tenTep } from './pdf_a4.js';

const blobPng = (cv) => new Promise((res) => cv.toBlob(res, 'image/png'));
/** Tên tệp không đuôi: Bộ phận_Ngày_Ca_Kíp */
const goc = (...ds) => tenTep(...ds).replace(/\.pdf$/, '');
const tenGoc = (g) => goc(cat.name('bo_phan', g.bo_phan_id), g.ngay, cat.name('ca', g.ca_id), g.kip_id ? cat.name('kip', g.kip_id) : '');

/** Thứ tự trong tệp gộp: ngày tăng dần, rồi bộ phận, rồi giờ bắt đầu ca */
export function sapXep(ds) {
  const gio = (g) => String(S.cat.byId.ca?.[g.ca_id]?.gio_bd || '');
  return [...ds].sort((a, b) => (a.ngay > b.ngay ? 1 : a.ngay < b.ngay ? -1 : 0)
    || String(cat.name('bo_phan', a.bo_phan_id)).localeCompare(String(cat.name('bo_phan', b.bo_phan_id)), 'vi')
    || (gio(a) > gio(b) ? 1 : gio(a) < gio(b) ? -1 : 0));
}

/** Dựng 1 file PDF A4 từ các báo cáo (mỗi báo cáo: biên bản + các tờ kèm theo của Đóng gói). Trả Blob, hoặc null nếu không dựng được tờ nào. */
export async function dungPdf(ds, layBB) {
  const pdf = new PdfA4();
  let i = 0;
  for (const g of ds) {
    toast(`Đang tạo PDF… ${++i} / ${ds.length}`, 'info');
    const bb = await layBB(g.id);
    if (bb) for (const cv of [...veBienBan(bb, { k: 1.75 }), ...veToPhu(bb, { k: 1.75 })]) await pdf.them(cv);   // v1.33: PDF kèm các tờ Đóng gói (ảnh thì chỉ biên bản)
  }
  return pdf.soTrang ? { blob: pdf.xong(), soTrang: pdf.soTrang } : null;
}

/** Dựng ảnh PNG (1240×1754) của từng báo cáo: [{ ten, blob }] — báo cáo dài 2 tờ thì ra 2 ảnh (_to1, _to2) */
export async function dungAnh(ds, layBB) {
  const out = [];
  let i = 0;
  for (const g of ds) {
    toast(`Đang tạo ảnh… ${++i} / ${ds.length}`, 'info');
    const bb = await layBB(g.id);
    if (!bb) continue;
    const cvs = veBienBan(bb, { k: 1 });
    for (let j = 0; j < cvs.length; j++) out.push({ ten: `${tenGoc(g)}${cvs.length > 1 ? `_to${j + 1}` : ''}.png`, blob: await blobPng(cvs[j]) });
  }
  return out;
}

/** Tải PDF gộp: 1 tệp cho tất cả báo cáo đã chọn */
export async function taiPdfNhieu(ds, layBB, tenLoc) {
  const r = await dungPdf(ds, layBB);
  if (!r) return toast('Không dựng được biên bản nào', 'warning');
  luuTep(r.blob, tenTep('BienBan_GiaoCa', ...tenLoc));
  toast(`Đã tải PDF ${r.soTrang} tờ A4 (${ds.length} báo cáo)`, 'success');
}

/** Tải ảnh: mỗi biên bản 1 (hoặc 2) tệp PNG, tải lần lượt */
export async function taiAnhNhieu(ds, layBB) {
  const fs = await dungAnh(ds, layBB);
  if (!fs.length) return toast('Không dựng được biên bản nào', 'warning');
  fs.forEach((f, i) => setTimeout(() => luuTep(f.blob, f.ten), i * 450));
  toast(`Đang tải ${fs.length} ảnh — nếu trình duyệt hỏi “tải nhiều tệp” hãy chọn Cho phép`, 'success');
}

/** Gửi Zalo nhiều báo cáo: chọn Ảnh hoặc PDF -> tạo tệp -> bấm Gửi Zalo (bảng chia sẻ của máy), không kèm chữ */
export function chiaSeNhieu(ds, layBB, tenLoc) {
  const body = el(`<div><p style="margin:0 0 10px">Đã chọn <b>${ds.length}</b> báo cáo. Gửi dưới dạng:</p>
    <div class="nn-row" style="padding:0;gap:8px;flex-wrap:wrap">
      <button class="nn-btn nn-btn-secondary nn-btn-lg" data-k="anh">${icon('copy', 18)}Ảnh (mỗi biên bản 1 ảnh)</button>
      <button class="nn-btn nn-btn-secondary nn-btn-lg" data-k="pdf">${icon('download', 18)}PDF (gộp 1 tệp)</button></div>
    <p class="t-cap" style="margin:10px 0 0" data-tt>${ds.length > 8 ? 'Chọn nhiều báo cáo nên gửi <b>PDF</b> cho gọn (Zalo giới hạn số ảnh mỗi lần gửi).' : ''}</p></div>`);
  const gui = el(`<button class="nn-btn nn-btn-primary nn-btn-lg" disabled>${icon('send', 18)}Gửi Zalo</button>`);
  const s = openSheet({ title: 'Gửi nhiều báo cáo qua Zalo', body, foot: [gui] });
  const tt = body.querySelector('[data-tt]');
  let files = [];
  const tai = () => files.forEach((f, i) => setTimeout(() => luuTep(f, f.name), i * 450));
  const coShare = () => !!(files.length && navigator.canShare?.({ files }));
  const chon = async (kieu) => {
    body.querySelectorAll('[data-k]').forEach((b) => { b.disabled = true; });
    gui.disabled = true; files = [];
    tt.textContent = 'Đang tạo tệp, vui lòng chờ…';
    try {
      if (kieu === 'pdf') {
        const r = await dungPdf(ds, layBB);
        if (r) files = [new File([r.blob], tenTep('BienBan_GiaoCa', ...tenLoc), { type: 'application/pdf' })];
      } else files = (await dungAnh(ds, layBB)).map((f) => new File([f.blob], f.ten, { type: 'image/png' }));
    } catch { files = []; }
    body.querySelectorAll('[data-k]').forEach((b) => { b.disabled = false; });
    if (!files.length) { tt.textContent = 'Không tạo được tệp nào — thử lại.'; return; }
    gui.disabled = false;
    tt.textContent = coShare()
      ? `Đã tạo ${files.length} tệp. Bấm Gửi Zalo → chọn Zalo → chọn nhóm → Gửi.`
      : `Đã tạo ${files.length} tệp. Máy này chưa có bảng chia sẻ: bấm Gửi Zalo để tải tệp về máy, rồi mở Zalo và đính kèm vào nhóm.`;
  };
  body.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => chon(b.dataset.k); });
  gui.onclick = async () => {
    if (!coShare()) { tai(); return; }
    try { await navigator.share({ files }); s.close(); }
    catch (e) { if (e?.name === 'AbortError') return; toast('Không mở được bảng chia sẻ — tệp được tải về máy', 'warning'); tai(); }
  };
}
