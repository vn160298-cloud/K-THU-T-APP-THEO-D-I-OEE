// v1.23 — GỬI BÁO CÁO GIAO CA QUA ZALO (giải pháp A): app vẽ sẵn ẢNH + ĐOẠN CHỮ tóm tắt (v1.27: ảnh = biên bản A4, mỗi tờ 1 ảnh);
// trên điện thoại hiện bảng chia sẻ của máy -> người gửi chọn Zalo -> chọn nhóm -> Gửi. Không dùng máy chủ, không cần tài khoản Zalo nào.
// Dữ liệu vào là `tt` = { tieuDe, phu, nguoi, blocks: [{ h, lines: [chuỗi] }], tenFile } do giaoca.js dựng từ báo cáo.
// Dòng bắt đầu "• " = gạch đầu dòng, "– " = gạch con, "!" ở đầu = in đậm.
import { icon, esc } from '../lib.js';
import { el, toast, openSheet } from '../ui.js';
import { veBienBan } from './bienban.js';   // v1.27: ảnh gửi Zalo = biên bản giao ca A4 như giấy (veAnh cũ chỉ còn dự phòng)

const W = 1080, PAD = 44, FONT = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const MAU = { nen: '#FFFFFF', dau: '#7A2E10', vach: '#C9531E', chu: '#1F2328', phu: '#5B6470', hd: '#FBEFE8', dam: '#7A2E10' };
const TOI_DA = 16;   // mỗi mục hiện tối đa bấy nhiêu dòng trong ảnh (còn lại gộp "… và N dòng nữa"); chữ gửi kèm luôn đủ

/** Đoạn chữ gửi kèm ảnh (Zalo không hiểu định dạng, dùng chữ thường + gạch đầu dòng) */
export function tomTatChu(tt) {
  const out = [tt.tieuDe.toUpperCase(), tt.phu];
  if (tt.nguoi) out.push(tt.nguoi);
  for (const b of tt.blocks) {
    out.push('', b.h.toUpperCase());
    for (const l of b.lines) out.push(String(l).replace(/^!/, ''));
  }
  return out.join('\n');
}

/** Cắt chữ theo bề rộng (xuống dòng ở dấu cách; từ quá dài thì cắt giữa từ) */
function boc(ctx, text, maxW) {
  const rows = [];
  for (const para of String(text).split('\n')) {
    let cur = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(t).width <= maxW) { cur = t; continue; }
      if (cur) rows.push(cur);
      cur = w;
      while (ctx.measureText(cur).width > maxW && cur.length > 1) {
        let n = cur.length - 1; while (n > 1 && ctx.measureText(cur.slice(0, n)).width > maxW) n--;
        rows.push(cur.slice(0, n)); cur = cur.slice(n);
      }
    }
    rows.push(cur);
  }
  return rows;
}

/** Vẽ ảnh tóm tắt -> canvas */
export function veAnh(tt) {
  const cv = document.createElement('canvas'); cv.width = W;
  const ctx = cv.getContext('2d');
  const F = (px, bold) => { ctx.font = `${bold ? '700 ' : ''}${px}px ${FONT}`; };
  const rong = W - PAD * 2;
  // 1) đo
  let y = 0;
  const ops = [];   // [kiểu, y, ...]
  F(40, true); const tieu = boc(ctx, tt.tieuDe, rong);
  F(28); const phu = boc(ctx, tt.phu, rong); const nguoi = tt.nguoi ? boc(ctx, tt.nguoi, rong) : [];
  const caoDau = 28 + tieu.length * 50 + phu.length * 38 + nguoi.length * 36 + 22;
  y = caoDau + 22;
  for (const b of tt.blocks) {
    ops.push(['h', y, b.h]); y += 54;
    let ls = b.lines;
    if (ls.length > TOI_DA) ls = [...ls.slice(0, TOI_DA), `… và ${ls.length - TOI_DA} dòng nữa (xem đủ trong app)`];
    for (const raw of ls) {
      let l = String(raw), dam = false, ind = 0, bullet = '';
      if (l.startsWith('!')) { dam = true; l = l.slice(1); }
      if (l.startsWith('• ')) { bullet = '•'; l = l.slice(2); ind = 26; } else if (l.startsWith('– ')) { bullet = '–'; l = l.slice(2); ind = 62; }
      F(28, dam); const rows = boc(ctx, l, rong - ind - (bullet ? 0 : 0));
      ops.push(['l', y, rows, ind, bullet, dam]); y += rows.length * 38 + 6;
    }
    y += 14;
  }
  const cao = y + 70;
  cv.height = cao;
  // 2) vẽ
  ctx.fillStyle = MAU.nen; ctx.fillRect(0, 0, W, cao);
  ctx.fillStyle = MAU.dau; ctx.fillRect(0, 0, W, caoDau);
  ctx.textBaseline = 'top'; ctx.fillStyle = '#FFFFFF';
  let yy = 28; F(40, true);
  for (const r of tieu) { ctx.fillText(r, PAD, yy); yy += 50; }
  F(28); ctx.fillStyle = '#F7D9C9';
  for (const r of phu) { ctx.fillText(r, PAD, yy); yy += 38; }
  ctx.fillStyle = '#FFFFFF';
  for (const r of nguoi) { ctx.fillText(r, PAD, yy); yy += 36; }
  for (const o of ops) {
    if (o[0] === 'h') {
      ctx.fillStyle = MAU.hd; ctx.fillRect(PAD - 12, o[1], W - (PAD - 12) * 2, 44);
      ctx.fillStyle = MAU.vach; ctx.fillRect(PAD - 12, o[1], 8, 44);
      ctx.fillStyle = MAU.dam; F(28, true); ctx.fillText(o[2], PAD + 8, o[1] + 8);
    } else {
      const [, y0, rows, ind, bullet, dam] = o;
      F(28, dam); ctx.fillStyle = dam ? MAU.dam : MAU.chu;
      if (bullet) ctx.fillText(bullet, PAD + ind - 22, y0);
      rows.forEach((r, i) => ctx.fillText(r, PAD + ind, y0 + i * 38));
    }
  }
  ctx.fillStyle = MAU.phu; F(22); ctx.fillText(`Gửi từ app NutriNest — Báo cáo sản xuất · ${new Date().toLocaleString('vi-VN')}`, PAD, cao - 48);
  return cv;
}

const blobCua = (cv) => new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));

/**
 * Mở hộp "Gửi Zalo": xem ảnh biên bản + nút Gửi Zalo (bảng chia sẻ), Sao chép chữ, Sao chép / Tải ảnh.
 * opts.hoi = true: hiện ngay sau khi gửi báo cáo ("Gửi lên nhóm Zalo?") có nút "Để sau".
 * opts.bb = dữ liệu biên bản (xem bienban.js): có thì vẽ biên bản A4 (1 hoặc nhiều tờ); không có thì dùng ảnh tóm tắt cũ.
 */
export async function chiaSeZalo(tt, { hoi = false, bb = null } = {}) {
  const chu = tomTatChu(tt);
  let blobs = [], urls = [];
  const gui = el(`<button class="nn-btn nn-btn-primary nn-btn-lg" disabled>${icon('send', 18)}Gửi Zalo</button>`);
  const chepChu = el(`<button class="nn-btn nn-btn-secondary nn-btn-md">${icon('copy', 18)}Sao chép nội dung</button>`);
  const chepAnh = el(`<button class="nn-btn nn-btn-secondary nn-btn-md" disabled>${icon('copy', 18)}Sao chép ảnh</button>`);
  const tai = el(`<button class="nn-btn nn-btn-secondary nn-btn-md" disabled>${icon('download', 18)}Tải ảnh</button>`);
  const boQua = hoi ? el('<button class="nn-btn nn-btn-secondary nn-btn-lg">Để sau</button>') : null;
  const body = el(`<div><p class="t-cap" style="margin:0 0 8px">${hoi ? '<b>Báo cáo đã gửi.</b> ' : ''}Bấm <b>Gửi Zalo</b> → chọn <b>Zalo</b> → chọn <b>nhóm</b> → <b>Gửi</b>. Trên máy tính: bấm <b>Sao chép ảnh</b> rồi dán (Ctrl+V) vào nhóm Zalo, và <b>Sao chép nội dung</b> để dán thêm chữ.</p>
    <div data-pv style="text-align:center;min-height:120px;max-height:52vh;overflow:auto;border:1px solid #E3E6EA;border-radius:8px;background:#fff"><div class="muted" style="padding:40px 0">Đang tạo ảnh…</div></div>
    <div class="nn-row" style="padding:10px 0 0;flex-wrap:wrap;gap:8px" data-ph></div>
    <p class="t-cap" style="margin:8px 0 0" data-gc></p></div>`);
  body.querySelector('[data-ph]').append(chepChu, chepAnh, tai);
  const s = openSheet({ title: hoi ? 'Gửi báo cáo lên nhóm Zalo?' : 'Gửi báo cáo qua Zalo', body, foot: [...(boQua ? [boQua] : []), gui], onClose: () => { urls.forEach((u) => URL.revokeObjectURL(u)); } });
  if (boQua) boQua.onclick = () => s.close();

  const chepChuFn = async () => { try { await navigator.clipboard.writeText(chu); toast('Đã sao chép nội dung — dán vào Zalo', 'success'); return true; } catch { toast('Máy không cho sao chép tự động — hãy chọn chữ và sao chép tay', 'warning'); return false; } };
  chepChu.onclick = chepChuFn;

  try {
    const cvs = bb ? veBienBan(bb, { k: 1 }) : [veAnh(tt)];
    blobs = await Promise.all(cvs.map((c) => blobCua(c)));
    urls = blobs.map((b) => URL.createObjectURL(b));
    body.querySelector('[data-pv]').innerHTML = urls.map((u, i) => `<img src="${u}" alt="Biên bản giao ca${urls.length > 1 ? ` — tờ ${i + 1}/${urls.length}` : ''}" style="max-width:100%;display:block;margin:0 auto ${i < urls.length - 1 ? 10 : 0}px;${i ? 'border-top:2px solid #E3E6EA' : ''}">`).join('');
  } catch {
    body.querySelector('[data-pv]').innerHTML = '<div class="muted" style="padding:40px 0">Không tạo được ảnh — vẫn gửi được phần chữ.</div>';
  }
  const ten = tt.tenFile || 'GiaoCa', nhieu = blobs.length > 1;
  const files = blobs.map((b, i) => new File([b], `${ten}${nhieu ? `_to${i + 1}` : ''}.png`, { type: 'image/png' }));
  const coShareFile = !!(files.length && navigator.canShare?.({ files }));
  const gc = body.querySelector('[data-gc]');
  gui.disabled = false;
  if (!navigator.share) gc.textContent = 'Máy này chưa có bảng chia sẻ: dùng Sao chép ảnh / Tải ảnh rồi mở Zalo dán vào nhóm.';
  else if (coShareFile) gc.textContent = `${nhieu ? `Biên bản dài ${blobs.length} tờ — gửi kèm ${blobs.length} ảnh. ` : ''}Nếu Zalo chỉ nhận ảnh mà không có chữ, nội dung đã được tự sao chép — chỉ cần dán vào ô nhắn.`;

  if (blobs.length) {
    tai.disabled = false;
    tai.onclick = () => urls.forEach((u, i) => setTimeout(() => { const a = document.createElement('a'); a.href = u; a.download = files[i].name; document.body.append(a); a.click(); a.remove(); }, i * 350));
    if (window.ClipboardItem && navigator.clipboard?.write) {
      chepAnh.disabled = false;
      if (nhieu) chepAnh.lastChild.textContent = 'Sao chép ảnh (tờ 1)';
      chepAnh.onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobs[0] })]); toast(`Đã sao chép ảnh${nhieu ? ' tờ 1 — các tờ sau dùng nút Tải ảnh' : ''} — dán (Ctrl+V) vào nhóm Zalo`, 'success'); } catch { toast('Không sao chép được ảnh — dùng nút Tải ảnh', 'warning'); } };
    }
  }

  gui.onclick = async () => {
    if (!navigator.share) { if (blobs.length) tai.click(); await chepChuFn(); return; }
    // sao chép chữ trước (đồng bộ với thao tác bấm) để dán nếu Zalo bỏ phần chữ
    try { navigator.clipboard?.writeText(chu); } catch { /* bỏ qua */ }
    try {
      if (coShareFile) await navigator.share({ files, text: chu, title: tt.tieuDe });
      else await navigator.share({ text: chu, title: tt.tieuDe });
      s.close();
    } catch (e) {
      if (e?.name === 'AbortError') return;   // người dùng đóng bảng chia sẻ
      toast('Không mở được bảng chia sẻ — dùng Sao chép / Tải ảnh rồi mở Zalo', 'warning');
    }
  };
}
