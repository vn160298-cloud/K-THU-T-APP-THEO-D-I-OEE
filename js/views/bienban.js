// v1.27 — BIÊN BẢN GIAO CA vẽ bằng canvas theo biểu mẫu giấy GMP01-BM03 (A4 dọc: 1240 × 1754 px = 150 dpi, đúng tỉ lệ 210 × 297 mm).
// v1.32 — bố cục gọn: mục 1, 2 là bảng chi tiết tràn hết bề ngang (không còn cột nhãn, cột Vị trí họp); Vị trí họp nằm trong mục 3.
// Dùng cho ảnh gửi Zalo, PDF và bản in. Không phụ thuộc phần còn lại của app (chỉ nhận dữ liệu `bb`), nên thử riêng được.
//
// bb = {
//   meta:   { ma, pb, ngay }                       // Mã tài liệu / Phiên bản / Ngày ban hành (chữ)
//   boPhan: 'ĐÓNG GÓI',  ca: 'CA 1', kip: 'Kíp HC', ngay: '21/12/2026', gio: '07:00 – 15:30',
//   hop: true | false,
//   ky: { img: HTMLImageElement | null, ten: 'Họ tên' },     // chữ ký (nền trong suốt) + họ tên người thực hiện
//   sections: [
//     // mục dạng BẢNG (tràn hết bề ngang), mỗi mục 1 hay nhiều bảng:
//     { n: 1, ten: 'Năng suất', phu: '(Số lượng?)', bang: [{
//         ten: 'Hàng QC lần 2',      // bỏ trống ở bảng đầu = dùng tên mục
//         them: 'QC đầu vào',        // chữ thường sau tên mục
//         phai: 'Tổng: …',           // số tổng, nằm bên phải thanh tên
//         cot: [{ t: 'Tiêu đề cột', w: 100, a: 'l' | 'c' | 'r' }],     // w cộng lại = 1172 (bề ngang trang)
//         dong: [{ cong: false, o: ['chữ', { t: 'chữ', s: 2, a: 'r' }] }],   // s = gộp s cột
//     }] },
//     // mục dạng CHỮ (cột nhãn hẹp + nội dung):
//     { n: 3, ten: 'Con người', phu: 'Sĩ số · Kỷ luật lao động', dong: [{ t: 'chữ', dam: false }, { hop: true }] },
//   ],
// }
// Chữ tự phóng to (100% → 125%) khi còn chỗ; không vừa 1 tờ ở 100% thì sang trang (KHÔNG thu nhỏ chữ), lặp lại đầu phiếu,
// tên mục và tiêu đề cột; chữ ký nằm ở tờ cuối.

export const MAC_DINH = { ma: 'GMP01-BM03-v00', pb: '01', ngay: '01/12/2023' };

const W = 1240, H = 1754, MX = 34, TOP = 30, BOT = 34, TW = W - MX * 2;
const HD_H = 84, TT_H = 42, KY_H = 148, GAP = 12, NHAN_W = 222;
const S_MIN = 1, S_MAX = 1.25;
const FONT = '"Times New Roman", Times, serif';
const DARK = '#222', NET = '#333', MO = '#c4c7d2', INK = '#000';
const NEN_MUC = '#cfd3e3', NEN_COT = '#eceef5', NEN_CONG = '#f4f5f8';
const HOP_O = 'Họp ở nhà ăn, theo mô hình vòng tròn.';
const f = (px, bold) => `${bold ? '700 ' : ''}${px}px ${FONT}`;

/** Cắt chữ theo bề rộng (xuống dòng ở dấu cách; từ quá dài thì cắt giữa từ) */
function wrap(ctx, text, maxW) {
  const rows = [];
  for (const para of String(text ?? '').split('\n')) {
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

const linH = (ctx, x1, y, x2, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); };
const linV = (ctx, x, y1, y2, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke(); };
const khung = (ctx, x, y, w, h, net = 1.3, col = NET) => { ctx.strokeStyle = col; ctx.lineWidth = net; ctx.strokeRect(x, y, w, h); };
const nen = (ctx, x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
function ct(ctx, text, x, y, { font, align = 'left', base = 'middle', color = INK } = {}) {
  if (font) ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base; ctx.fillText(text, x, y);
}
/** Vẽ các dòng chữ vào ô [x, y, w, h], canh giữa theo chiều dọc */
function chuTrongO(ctx, lines, x, y, w, h, { font, lh, a = 'l', pad = 6 }) {
  const y0 = y + h / 2 - (lines.length * lh) / 2 + lh / 2;
  const tx = a === 'r' ? x + w - pad : a === 'c' ? x + w / 2 : x + pad;
  lines.forEach((l, i) => ct(ctx, l, tx, y0 + i * lh, { font, align: a === 'r' ? 'right' : a === 'c' ? 'center' : 'left' }));
}

// ---------- đo từng hàng ----------
/** Thanh tên mục / tên bảng: tên bên trái (đậm + phụ chữ thường), số tổng bên phải */
function hangMuc(ctx, s, { dam, thuong, phai }) {
  const fs = 20 * s, lh = fs * 1.2, pad = 5 * s;
  ctx.font = f(fs, true); const w1 = ctx.measureText(dam).width;
  ctx.font = f(fs * 0.96); const w2 = thuong ? ctx.measureText(` ${thuong}`).width : 0;
  const trai = w1 + w2 + 10;
  ctx.font = f(fs * 0.97, true); const ds = phai ? wrap(ctx, phai, Math.max(200, TW - trai - 30)) : [];
  const h = Math.max(1, ds.length) * lh + pad * 2;
  return { h, ve(y) {
    nen(ctx, MX, y, TW, h, NEN_MUC); khung(ctx, MX, y, TW, h, 2, DARK);
    ct(ctx, dam, MX + 8, y + h / 2, { font: f(fs, true) });
    if (thuong) ct(ctx, ` ${thuong}`, MX + 8 + w1, y + h / 2, { font: f(fs * 0.96) });
    ds.forEach((l, i) => ct(ctx, l, MX + TW - 9, y + h / 2 + (i - (ds.length - 1) / 2) * lh, { font: f(fs * 0.97, true), align: 'right' }));
  } };
}
/** 1 hàng của bảng: cells = [{ t, x, w, a, bold }] */
function hangO(ctx, cells, { fs, padY, pad = 6, bg = null }) {
  const lh = fs * 1.2;
  const ds = cells.map((c) => { ctx.font = f(fs, c.bold); return wrap(ctx, c.t, c.w - pad * 2); });
  const h = Math.max(1, ...ds.map((x) => x.length)) * lh + padY * 2;
  return { h, ve(y) {
    if (bg) nen(ctx, MX, y, TW, h, bg);
    cells.forEach((c, i) => {
      khung(ctx, c.x, y, c.w, h);
      chuTrongO(ctx, ds[i], c.x, y, c.w, h, { font: f(fs, c.bold), lh, a: c.a, pad });
    });
  } };
}
function oCuaDong(cot, o, bold) {
  let x = MX, i = 0;
  return o.map((v) => {
    const c = typeof v === 'object' && v ? v : { t: v };
    const span = c.s || 1;
    let w = 0; for (let k = 0; k < span; k++) w += cot[i + k]?.w || 0;
    const out = { t: c.t ?? '', x, w, a: c.a || (span > 1 ? 'l' : cot[i]?.a || 'l'), bold };
    x += w; i += span;
    return out;
  });
}
/** Hàng nội dung của mục chữ (3–6) */
function hangChu(ctx, s, d, hop) {
  const fs = 18.5 * s, lh = fs * 1.25, padY = 4 * s, x = MX + NHAN_W, w = TW - NHAN_W;
  if (d.hop) {
    const h = lh + padY * 2;
    return { h, ve(y) {
      let tx = x + 9; const cy = y + h / 2;
      ct(ctx, 'Vị trí họp: ', tx, cy, { font: f(fs, true) }); ctx.font = f(fs, true); tx += ctx.measureText('Vị trí họp: ').width;
      ct(ctx, HOP_O, tx, cy, { font: f(fs) }); ctx.font = f(fs); tx += ctx.measureText(HOP_O).width + 18 * s;
      const c = 16 * s; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(tx, cy - c / 2, c, c);
      if (hop) { ctx.beginPath(); ctx.moveTo(tx + c * 0.18, cy); ctx.lineTo(tx + c * 0.42, cy + c * 0.26); ctx.lineTo(tx + c * 0.84, cy - c * 0.28); ctx.stroke(); }
      ct(ctx, hop ? 'Đã họp giao ca' : 'Chưa họp giao ca', tx + c + 7, cy, { font: f(fs, true) });
    } };
  }
  ctx.font = f(fs, d.dam); const lines = wrap(ctx, d.t, w - 18);
  const h = lines.length * lh + padY * 2;
  return { h, ve(y) { chuTrongO(ctx, lines, x, y, w, h, { font: f(fs, d.dam), lh, pad: 9 }); } };
}

/**
 * Đo toàn bộ ở cỡ chữ s -> danh sách "khối" không tách rời:
 * { sec, hangs: [hàng], lai: [hàng phải vẽ lại khi khối này đứng đầu trang], chu: true nếu là mục chữ }
 */
function doKhoi(ctx, bb, s) {
  const out = [];
  bb.sections.forEach((sec, si) => {
    if (!sec.bang) {
      const rows = sec.dong.length ? sec.dong : [{ t: '—' }];
      rows.forEach((d) => out.push({ si, chu: true, hangs: [hangChu(ctx, s, d, !!bb.hop)], lai: [] }));
      return;
    }
    sec.bang.forEach((b, bi) => {
      const dam = b.ten || `${sec.n}. ${sec.ten.toUpperCase()}`;
      const thuong = [bi ? '' : sec.phu, b.them ? `— ${b.them}` : ''].filter(Boolean).join(' ');
      const muc = hangMuc(ctx, s, { dam, thuong, phai: b.phai });
      const tiep = hangMuc(ctx, s, { dam, thuong: '(tiếp theo)' });
      const cot = b.cot || [];
      const tieuDe = cot.some((c) => c.t) ? hangO(ctx, oCuaDong(cot, cot.map((c) => ({ t: c.t, a: 'c' })), true), { fs: 15.5 * s, padY: 2 * s, pad: 3, bg: NEN_COT }) : null;
      const rows = (b.dong || []).map((d) => ({ cong: d.cong, h: hangO(ctx, oCuaDong(cot, d.o, !!d.cong), { fs: 17 * s, padY: 3 * s, bg: d.cong ? NEN_CONG : null }) }));
      const lai = [tiep, ...(tieuDe ? [tieuDe] : [])];
      // hàng "Cộng" luôn đi cùng dòng ngay trước nó
      const cum = [];
      for (const r of rows) { if (r.cong && cum.length) cum[cum.length - 1].push(r.h); else cum.push([r.h]); }
      const dau = [muc, ...(tieuDe ? [tieuDe] : [])];
      if (!cum.length) out.push({ si, hangs: dau, lai: [] });
      cum.forEach((c, i) => out.push({ si, hangs: i ? c : [...dau, ...c], lai: i ? lai : [] }));
    });
  });
  return out;
}

const cao = (hangs) => hangs.reduce((a, x) => a + x.h, 0);

/** Chia khối vào các trang; trang cuối phải còn chỗ cho khung ký */
function chiaTrang(khoi) {
  const cap = H - TOP - BOT - HD_H - TT_H;
  const trang = [[]]; let used = 0;
  for (const k of khoi) {
    let p = trang[trang.length - 1];
    const can = cao(k.hangs) + (p.length ? 0 : cao(k.lai));
    if (used + can > cap && p.length) { p = []; trang.push(p); used = 0; }
    used += cao(k.hangs) + (p.length ? 0 : cao(k.lai));
    p.push(k);
  }
  const caoTrang = (p) => (p.length ? cao(p[0].lai) : 0) + p.reduce((a, k) => a + cao(k.hangs), 0);
  const cuoi = trang[trang.length - 1];
  if (caoTrang(cuoi) + GAP + KY_H > cap) trang.push(cuoi.length > 1 ? [cuoi.pop()] : []);
  return trang;
}

// ---------- vẽ ----------
function veDau(ctx, bb, soTrang, tongTrang) {
  const m = { ma: bb.meta?.ma || MAC_DINH.ma, pb: bb.meta?.pb || MAC_DINH.pb, ngay: bb.meta?.ngay || MAC_DINH.ngay };
  let y = TOP;
  const c1 = 204, c3 = 292, mx = MX + TW - c3;
  khung(ctx, MX, y, TW, HD_H, 2, DARK);
  linV(ctx, MX + c1, y, y + HD_H, 2, DARK); linV(ctx, mx, y, y + HD_H, 2, DARK);
  ct(ctx, 'NUTRINEST &', MX + c1 / 2, y + HD_H / 2 - 11, { font: f(19), align: 'center' });
  ct(ctx, 'ZUMMY', MX + c1 / 2, y + HD_H / 2 + 11, { font: f(19), align: 'center' });
  ct(ctx, 'BIÊN BẢN GIAO CA NHÀ MÁY', MX + c1 + (TW - c3 - c1) / 2, y + HD_H / 2, { font: f(31, true), align: 'center' });
  [`Mã tài liệu: ${m.ma}`, `Phiên bản: ${m.pb}`, `Ngày ban hành: ${m.ngay}`].forEach((t, i) => {
    const rh = HD_H / 3;
    if (i) linH(ctx, mx, y + rh * i, MX + TW, 1.3, DARK);
    ct(ctx, t, mx + 9, y + rh * i + rh / 2, { font: f(17, true) });
  });
  // 1 dòng: bộ phận · ca · kíp · ngày · giờ
  y += HD_H;
  khung(ctx, MX, y, TW, TT_H, 2, DARK);
  const dong = [bb.boPhan, bb.ca, bb.kip, bb.ngay, bb.gio, tongTrang > 1 ? `Trang ${soTrang}/${tongTrang}` : ''].filter(Boolean).join('   ·   ');
  let co = 21; ctx.font = f(co, true);
  while (co > 14 && ctx.measureText(dong).width > TW - 20) ctx.font = f(--co, true);
  ct(ctx, dong, W / 2, y + TT_H / 2, { font: f(co, true), align: 'center' });
  return y + TT_H;
}

function veNhan(ctx, sec, y, h, s, tiep) {
  khung(ctx, MX, y, NHAN_W, h, 2, DARK);
  const fs = 18.5 * s, lh = fs * 1.25, padY = 4 * s;
  const dam = `${sec.n}. ${sec.ten}`, phu = [sec.phu, tiep ? '(tiếp theo)' : ''].filter(Boolean).join(' ');
  ct(ctx, dam, MX + 8, y + padY + lh / 2, { font: f(fs, true) });
  if (!phu) return;
  ctx.font = f(fs, true); const w1 = ctx.measureText(`${dam} `).width;
  ctx.font = f(fs * 0.84);
  if (w1 + ctx.measureText(phu).width <= NHAN_W - 16) ct(ctx, phu, MX + 8 + w1, y + padY + lh / 2, { font: f(fs * 0.84) });
  else if (h >= lh * 2) wrap(ctx, phu, NHAN_W - 16).forEach((l, i) => { const ly = y + padY + lh * (i + 1) + lh / 2; if (ly + lh / 2 <= y + h + 2) ct(ctx, l, MX + 8, ly, { font: f(fs * 0.84) }); });
}

function veKy(ctx, bb, y) {
  const w = TW / 2;
  khung(ctx, MX, y, TW, KY_H, 2, DARK); linV(ctx, MX + w, y, y + KY_H, 2, DARK);
  [['NGƯỜI THỰC HIỆN', true], ['NGƯỜI THẨM TRA', false]].forEach(([tt, co], i) => {
    const cx = MX + w * i + w / 2, ghi = ' (ký, ghi rõ họ tên)';
    ctx.font = f(17, true); const w1 = ctx.measureText(tt).width;
    ctx.font = f(14); const x0 = cx - (w1 + ctx.measureText(ghi).width) / 2;
    ct(ctx, tt, x0, y + 18, { font: f(17, true) });
    ct(ctx, ghi, x0 + w1, y + 18, { font: f(14) });
    const ky = bb.ky || {};
    if (co && ky.img) {
      const im = ky.img, sc = Math.min(210 / im.width, 76 / im.height), dw = im.width * sc, dh = im.height * sc;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im, cx - dw / 2, y + 108 - dh, dw, dh);
    }
    ctx.save(); ctx.setLineDash([1.5, 2.5]); linH(ctx, cx - w * 0.29, y + 112, cx + w * 0.29, 1, INK); ctx.restore();
    if (co && ky.ten) ct(ctx, ky.ten, cx, y + 130, { font: f(19, true), align: 'center' });
  });
}

/** Vẽ 1 tờ */
function veTo(cv, k, bb, s, khoi, { soTrang, tongTrang, cuoi }) {
  cv.width = W * k; cv.height = H * k;
  const ctx = cv.getContext('2d');
  ctx.scale(k, k); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  let y = veDau(ctx, bb, soTrang, tongTrang);
  // ĐO LẠI trên chính canvas này: hàm vẽ của mỗi hàng gắn với canvas đã đo
  const moi = doKhoi(ctx, bb, s);
  const ds = khoi.map((i) => moi[i]);
  let nhan = null;   // mục chữ đang mở: { si, top, tiep }
  const dong = () => {
    if (!nhan) return;
    veNhan(ctx, bb.sections[nhan.si], nhan.top, y - nhan.top, s, nhan.tiep);
    khung(ctx, MX, nhan.top, TW, y - nhan.top, 2, DARK);
    nhan = null;
  };
  ds.forEach((kh, i) => {
    if (nhan && (!kh.chu || nhan.si !== kh.si)) dong();
    if (!i) for (const h of kh.lai) { h.ve(y); y += h.h; }
    if (kh.chu) {
      if (!nhan) nhan = { si: kh.si, top: y, tiep: khoi[i] > 0 && moi[khoi[i] - 1].si === kh.si };
      else linH(ctx, MX + NHAN_W, y, MX + TW, 1, MO);
    }
    for (const h of kh.hangs) { h.ve(y); y += h.h; }
  });
  dong();
  if (cuoi) veKy(ctx, bb, y + GAP);
}

/**
 * Vẽ biên bản -> mảng canvas (mỗi tờ A4 1 canvas).
 * opts.k: hệ số phóng (1 = 1240×1754 cho Zalo; 2 = 2480×3508 cho in).
 */
export function veBienBan(bb, { k = 1 } = {}) {
  const probe = document.createElement('canvas').getContext('2d');
  const cap = H - TOP - BOT - HD_H - TT_H - KY_H - GAP;
  let s = S_MAX, khoi = null;
  for (; s >= S_MIN - 1e-9; s = Math.round((s - 0.05) * 100) / 100) {
    khoi = doKhoi(probe, bb, s);
    if (khoi.reduce((a, x) => a + cao(x.hangs), 0) <= cap) break;
  }
  let trang;
  if (s >= S_MIN - 1e-9) trang = [khoi];
  else { s = S_MIN; khoi = doKhoi(probe, bb, s); trang = chiaTrang(khoi); }
  return trang.map((p, i) => {
    const cv = document.createElement('canvas');
    veTo(cv, k, bb, s, p.map((x) => khoi.indexOf(x)), { soTrang: i + 1, tongTrang: trang.length, cuoi: i === trang.length - 1 });
    return cv;
  });
}

export const blobCua = (cv, type = 'image/png') => new Promise((res) => cv.toBlob((b) => res(b), type));

/**
 * In các tờ A4: mở hộp thoại in của máy với đúng khổ A4, mỗi tờ 1 ảnh (không lề). Trả về khi đã gọi in.
 * canvases nên vẽ với k = 2 (300 dpi) cho nét chữ ký sắc.
 */
export function inCacTo(canvases) {
  return new Promise((resolve) => {
    const urls = canvases.map((cv) => cv.toDataURL('image/png'));
    const fr = document.createElement('iframe');
    fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.append(fr);
    const d = fr.contentWindow.document;
    d.open();
    d.write(`<!doctype html><html><head><meta charset="utf-8"><title>Biên bản giao ca</title><style>@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0;background:#fff}img{display:block;width:210mm;height:297mm;page-break-after:always;break-after:page}img:last-child{page-break-after:auto;break-after:auto}</style></head><body>${urls.map((u) => `<img src="${u}" alt="">`).join('')}</body></html>`);
    d.close();
    const xong = () => { setTimeout(() => { fr.remove(); }, 500); resolve(); };
    const chay = () => { const w = fr.contentWindow; w.addEventListener('afterprint', xong, { once: true }); w.focus(); w.print(); setTimeout(xong, 120000); };
    Promise.all([...d.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })))).then(() => setTimeout(chay, 200));
  });
}
