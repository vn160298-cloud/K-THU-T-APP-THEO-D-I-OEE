// v1.27 — BIÊN BẢN GIAO CA vẽ bằng canvas theo biểu mẫu giấy GMP01-BM03 (A4 dọc: 1240 × 1754 px = 150 dpi, đúng tỉ lệ 210 × 297 mm).
// Dùng cho ảnh gửi Zalo và bản in. Không phụ thuộc phần còn lại của app (chỉ nhận dữ liệu `bb`), nên thử riêng được.
//
// bb = {
//   meta:   { ma, pb, ngay }                       // Mã tài liệu / Phiên bản / Ngày ban hành (chữ)
//   boPhan: 'SẢN XUẤT',  ca: 'CA 1', kip: 'Kíp 3', ngay: '16/12/2026', gio: '06:00 – 14:00',
//   sections: [{ n: 1, ten: 'Năng suất', phu: '(Số lượng?)', cols: 3 | 1,
//               rows: [{ k: 'h' | 'b' | 'b2' | 't', t: 'chữ', a: 'cột hoàn thành', dv: 'ĐVT', b: 'cột còn lại' }] }],   // cols = 3: có cột số; 1: chữ chạy suốt
//   dvt: true | false,     // v1.34: có cột ĐVT (Đóng gói); v1.35: đứng trước cột hoàn thành
//   hop: true | false,
//   ky: { img: HTMLImageElement | null, ten: 'Họ tên' },     // chữ ký (nền trong suốt) + họ tên người thực hiện
// }
// Chữ tự co (60% → 150%) cho vừa 1 tờ; nếu ở 60% vẫn không vừa thì tách thêm tờ (trang 2…), chữ ký nằm ở tờ cuối.

export const MAC_DINH = { ma: 'GMP01-BM03-v00', pb: '01', ngay: '01/12/2023' };

const W = 1240, H = 1754, MX = 54, TOP = 46, BOT = 36, TW = W - MX * 2;
// bề rộng cột: nhãn | nội dung | ĐVT | hoàn thành | còn lại | vị trí họp (tổng luôn = TW)
let C1, C2, C3, CD, C4, C5, W13;   // W13 = bề rộng khi nội dung chạy suốt các cột giữa
function datCot(coDvt) {
  [C1, C2, C3, CD, C4, C5] = coDvt ? [200, 402, 150, 90, 140, 150] : [230, 372, 190, 0, 190, 150];
  W13 = C2 + C3 + CD + C4;
}
const HD_H = 104, BP_H = 46, TH_H = 68, KY_H = 214, GAP = 16;       // đầu trang, dải bộ phận, hàng tiêu đề, khung ký, khoảng cách
const S_MIN = 0.6, S_MAX = 1.5, S_TRANG = 0.8;                      // co chữ tối thiểu; cỡ chữ khi phải tách nhiều tờ
const FONT = '"Times New Roman", Times, serif';
const DARK = '#222', LITE = '#c9cde0', INK = '#000';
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

/** Đo 1 hàng ở cỡ chữ s -> { lines, h, ... } */
function doHang(ctx, sec, r, s) {
  const fs = 19 * s, lh = fs * 1.38, padY = 5 * s + 3 * s;
  const ind = r.k === 'b' ? 22 * s : r.k === 'b2' ? 44 * s : 0;
  const wMax = (sec.cols === 3 ? C2 : W13) - 28 - ind;
  ctx.font = f(fs, r.k === 'h');
  const lines = wrap(ctx, r.t, wMax);
  let hNum = 0;
  if (sec.cols === 3) {
    ctx.font = f(fs, true);
    for (const [v, w] of [[r.a, C3], [r.dv, CD], [r.b, C4]]) if (v && w) hNum = Math.max(hNum, wrap(ctx, v, w - 20).length * lh);
  }
  return { r, sec, lines, fs, lh, ind, h: Math.max(lines.length * lh, hNum, lh) + padY * 2 };
}

/** Chiều cao tối thiểu của ô nhãn (số + tên mục + ghi chú nhỏ) */
function hNhan(ctx, sec, s) {
  const lh = 17 * s * 1.35;
  ctx.font = f(17 * s); const t = wrap(ctx, `${sec.n} ${sec.ten}`, C1 - 24).length;
  ctx.font = f(14 * s); const p = sec.phu ? wrap(ctx, String(sec.phu).replace(/<br>/g, '\n'), C1 - 24).length : 0;
  return 20 + t * lh + p * 14 * s * 1.3 + 8;
}

/** Đo toàn bộ ở cỡ chữ s */
function doTatCa(ctx, bb, s) {
  return bb.sections.map((sec) => {
    const rows = sec.rows.map((r) => doHang(ctx, sec, r, s));
    const hr = rows.reduce((a, x) => a + x.h, 0), hn = hNhan(ctx, sec, s);
    return { sec, rows, hr, h: Math.max(hr, hn) };
  });
}

/** Chia các hàng vào nhiều tờ (khi chữ 60% vẫn không vừa 1 tờ) */
function chiaTrang(secs) {
  const capDay = H - TOP - BOT - HD_H - BP_H - TH_H + 6;      // tờ không có khung ký
  const capKy = capDay - KY_H - GAP;                             // tờ cuối (có khung ký)
  const units = secs.flatMap((x, si) => x.rows.map((hang, ri) => ({ si, hang, first: ri === 0 })));
  let pages = [[]], used = 0;
  for (const u of units) {
    if (used + u.hang.h > capDay && pages[pages.length - 1].length) { pages.push([]); used = 0; }
    pages[pages.length - 1].push(u); used += u.hang.h;
  }
  // tờ cuối phải chừa chỗ cho khung ký: nếu quá thì đẩy hàng cuối xuống 1 tờ riêng (kèm khung ký)
  const tot = (p) => p.reduce((a, u) => a + u.hang.h, 0);
  const cuoi = pages[pages.length - 1];
  if (tot(cuoi) > capKy) pages.push(cuoi.length > 1 ? [cuoi.pop()] : []);
  return { pages, capDay, capKy };
}

// ---------- vẽ ----------
const linH = (ctx, x1, y, x2, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); };
const linV = (ctx, x, y1, y2, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke(); };
const rectK = (ctx, x, y, w, h) => { ctx.strokeStyle = DARK; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h); };
function ct(ctx, text, x, y, { font, align = 'left', base = 'top', color = INK } = {}) {
  if (font) ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base; ctx.fillText(text, x, y);
}

function veDau(ctx, bb, y0, soTrang, tongTrang) {
  const m = { ma: bb.meta?.ma || MAC_DINH.ma, pb: bb.meta?.pb || MAC_DINH.pb, ngay: bb.meta?.ngay || MAC_DINH.ngay };
  let y = y0;
  // ô logo | tiêu đề | 3 dòng mã tài liệu
  rectK(ctx, MX, y, TW, HD_H);
  linV(ctx, MX + C1, y, y + HD_H, 2, DARK); linV(ctx, MX + TW - 330, y, y + HD_H, 2, DARK);
  ct(ctx, 'NUTRINEST &', MX + C1 / 2, y + HD_H / 2 - 13, { font: f(22), align: 'center', base: 'middle' });
  ct(ctx, 'ZUMMY', MX + C1 / 2, y + HD_H / 2 + 13, { font: f(22), align: 'center', base: 'middle' });
  ct(ctx, 'BIÊN BẢN GIAO CA NHÀ MÁY', MX + C1 + (TW - 330 - C1) / 2, y + HD_H / 2, { font: f(34, true), align: 'center', base: 'middle' });
  const mx = MX + TW - 330, rh = HD_H / 3;
  [`Mã tài liệu: ${m.ma}`, `Phiên bản: ${m.pb}`, `Ngày ban hành: ${m.ngay}`].forEach((t, i) => {
    if (i) linH(ctx, mx, y + rh * i, MX + TW, 2, DARK);
    ct(ctx, t, mx + 9, y + rh * i + rh / 2, { font: f(14.5, true), base: 'middle' });
  });
  // dải bộ phận
  y += HD_H - 2;
  rectK(ctx, MX, y, TW, BP_H);
  ct(ctx, `${bb.boPhan}${tongTrang > 1 ? `  ·  Trang ${soTrang}/${tongTrang}` : ''}`, W / 2, y + BP_H / 2, { font: f(25, true), align: 'center', base: 'middle' });
  // hàng tiêu đề bảng
  y += BP_H - 2;
  rectK(ctx, MX, y, TW, TH_H);
  [C1, C1 + C2, C1 + C2 + CD, C1 + C2 + CD + C3, C1 + C2 + CD + C3 + C4].forEach((dx) => linV(ctx, MX + dx, y, y + TH_H, 2, DARK));
  ct(ctx, bb.kip ? `${bb.ca}: ${bb.kip}` : bb.ca, MX + 12, y + 21, { font: f(21, true), base: 'middle' });
  ct(ctx, `${bb.ngay} · ${bb.gio}`, MX + 12, y + 47, { font: f(13), base: 'middle' });
  const tc = (txt, cx) => { const ls = txt.split('\n'); ls.forEach((l, i) => ct(ctx, l, cx, y + TH_H / 2 + (i - (ls.length - 1) / 2) * 17, { font: f(15, true), align: 'center', base: 'middle' })); };
  tc('NỘI DUNG', MX + C1 + C2 / 2); tc('SỐ LƯỢNG\nHOÀN THÀNH', MX + C1 + C2 + CD + C3 / 2); if (CD) tc('ĐVT', MX + C1 + C2 + CD / 2);
  tc('SỐ LƯỢNG\nCÒN LẠI', MX + C1 + C2 + C3 + CD + C4 / 2); tc('VỊ TRÍ HỌP', MX + TW - C5 / 2);
  return y + TH_H - 2;   // y bắt đầu phần thân
}

/** Vẽ phần thân: nhóm = [{ sec, rows:[{hang, h}], tiep }] */
function veThan(ctx, bb, nhom, y0, s, hop) {
  let y = y0;
  const xNd = MX + C1, xR = MX + C1 + W13;
  for (const g of nhom) {
    const hg = g.rows.reduce((a, x) => a + x.h, 0), top = y;
    // ô nhãn
    rectK(ctx, MX, top, C1, hg);
    ct(ctx, `${g.sec.n}`, MX + 12, top + 10 + 17 * s * 0.67, { font: f(17 * s, true), base: 'middle' });
    ctx.font = f(17 * s, true); const nw = ctx.measureText(`${g.sec.n}`).width + 6;
    ct(ctx, g.sec.ten, MX + 12 + nw, top + 10 + 17 * s * 0.67, { font: f(17 * s), base: 'middle' });
    let ly = top + 10 + 17 * s * 1.35;
    const phu = [...String(g.sec.phu || '').split(/<br>|\n/), ...(g.tiep ? ['(tiếp theo)'] : [])].filter(Boolean);
    phu.forEach((l) => { ct(ctx, l, MX + 12, ly + 7 * s, { font: f(14 * s), base: 'middle' }); ly += 14 * s * 1.3; });
    // các hàng
    let ry = top;
    g.rows.forEach((x, i) => {
      const { hang } = x, hh = x.h;
      const ba = g.sec.cols === 3;
      // vạch ngang: đậm ở đầu mục, mảnh giữa các hàng
      if (i === 0) linH(ctx, xNd - 1, ry, xR + 1, 2, DARK); else linH(ctx, ba ? xNd : xNd + 14, ry, ba ? xR : xR - 14, 1, LITE);
      // chữ
      const fs = hang.fs, pad = 8 * s, r = hang.r;
      ctx.font = f(fs, r.k === 'h');
      let tx = xNd + 14 + (r.k === 'b' ? 8 * s : r.k === 'b2' ? 30 * s : 0);
      const dx = xNd + 14 + hang.ind;
      if (r.k === 'b') ct(ctx, '•', tx, ry + pad, { font: f(fs), base: 'top' });
      if (r.k === 'b2') ct(ctx, '–', tx, ry + pad, { font: f(fs), base: 'top' });
      hang.lines.forEach((l, j) => ct(ctx, l, r.k === 'b' || r.k === 'b2' ? dx : xNd + 14, ry + pad + j * hang.lh, { font: f(fs, r.k === 'h'), base: 'top' }));
      if (ba) {
        for (const [v, cx0, w] of [[r.dv, xNd + C2, CD], [r.a, xNd + C2 + CD, C3], [r.b, xNd + C2 + CD + C3, C4]]) {
          if (!v || !w) continue;
          ctx.font = f(fs, true); const ls = wrap(ctx, v, w - 20);
          ls.forEach((l, j) => ct(ctx, l, cx0 + w / 2, ry + pad + j * hang.lh, { font: f(fs, true), align: 'center', base: 'top' }));
        }
        linV(ctx, xNd, ry, ry + hh, 2, DARK); linV(ctx, xNd + C2, ry, ry + hh, 2, DARK); linV(ctx, xNd + C2 + CD, ry, ry + hh, 2, DARK); linV(ctx, xNd + C2 + CD + C3, ry, ry + hh, 2, DARK); linV(ctx, xR, ry, ry + hh, 2, DARK);
      } else {
        linV(ctx, xNd, ry, ry + hh, 2, DARK); linV(ctx, xR, ry, ry + hh, 2, DARK);
      }
      ry += hh;
    });
    y = top + hg;
  }
  // đường đáy
  linH(ctx, MX, y, MX + TW - C5, 2, DARK);
  // ô Vị trí họp (gộp suốt phần thân)
  const vx = MX + TW - C5, vh = y - y0;
  rectK(ctx, vx, y0, C5, vh);
  const cb = (on, x, yy) => { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(x, yy, 17, 17);
    if (on) { ctx.beginPath(); ctx.moveTo(x + 3, yy + 9); ctx.lineTo(x + 7, yy + 13); ctx.lineTo(x + 14, yy + 4); ctx.stroke(); } };
  const tl = hop ? 'Đã họp giao ca' : 'Chưa họp giao ca';
  ctx.font = f(17, true); const ls = wrap(ctx, tl, C5 - 16 - 24);
  cb(hop, vx + 10, y0 + 18);
  ls.forEach((l, i) => ct(ctx, l, vx + 34, y0 + 17 + i * 21, { font: f(17, true), base: 'top' }));
  ['Họp ở nhà ăn,', 'theo mô hình', 'vòng tròn.'].forEach((l, i, a) => ct(ctx, l, vx + C5 / 2, y - 12 - (a.length - 1 - i) * 18, { font: f(13.5), align: 'center', base: 'bottom' }));
  return y;
}

function veKy(ctx, bb, y) {
  const w = TW / 2;
  rectK(ctx, MX, y, TW, KY_H); linV(ctx, MX + w, y, y + KY_H, 2, DARK);
  [['NGƯỜI THỰC HIỆN', true], ['NGƯỜI THẨM TRA', false]].forEach(([tt, co], i) => {
    const cx = MX + w * i + w / 2;
    ct(ctx, tt, cx, y + 12, { font: f(16, true), align: 'center', base: 'top' });
    ct(ctx, '(ký, ghi rõ họ tên)', cx, y + 36, { font: f(13), align: 'center', base: 'top' });
    const ky = bb.ky || {}, boxY = y + 54, boxH = 118;
    if (co && ky.img) {
      // v1.28: chữ ký nhỏ lại ~70% (trước 300×118) -> nét cũng mảnh hơn theo
      const im = ky.img, sc = Math.min(210 / im.width, 82 / im.height), dw = im.width * sc, dh = im.height * sc;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im, cx - dw / 2, boxY + boxH - 6 - dh, dw, dh);
    }
    ctx.save(); ctx.setLineDash([1.5, 2.5]); linH(ctx, cx - w * 0.29, y + 176, cx + w * 0.29, 1, INK); ctx.restore();
    if (co && ky.ten) ct(ctx, ky.ten, cx, y + 183, { font: f(18), align: 'center', base: 'top' });
  });
}

/** Vẽ 1 tờ */
function veTo(cv, k, bb, s, nhom, { soTrang, tongTrang, cuoi, hop }) {
  cv.width = W * k; cv.height = H * k;
  const ctx = cv.getContext('2d');
  ctx.scale(k, k); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const yThan = veDau(ctx, bb, TOP, soTrang, tongTrang);
  const yEnd = veThan(ctx, bb, nhom, yThan, s, hop);
  if (cuoi) veKy(ctx, bb, yEnd + GAP);
}

/**
 * Vẽ biên bản -> mảng canvas (mỗi tờ A4 1 canvas).
 * opts.k: hệ số phóng (1 = 1240×1754 cho Zalo; 2 = 2480×3508 cho in).
 */
export function veBienBan(bb, { k = 1 } = {}) {
  const mk = () => document.createElement('canvas');
  const probe = mk().getContext('2d');
  const hop = !!bb.hop;
  datCot(!!bb.dvt);
  const cap = H - TOP - BOT - HD_H - BP_H - TH_H + 6 - KY_H - GAP;   // chỗ cho phần thân khi có khung ký
  // 1) một tờ: tìm cỡ chữ lớn nhất vừa chỗ
  let chon = null;
  for (let s = S_MAX; s >= S_MIN - 1e-9; s = Math.round((s - 0.02) * 100) / 100) {
    const secs = doTatCa(probe, bb, s), tong = secs.reduce((a, x) => a + x.h, 0);
    if (tong <= cap) { chon = { s, secs, tong }; break; }
  }
  if (chon) {
    // còn thừa chỗ -> chia đều cho các mục (mục dài được nhiều hơn), trong mục chia đều cho các hàng
    const extra = cap - chon.tong;
    const nhom = chon.secs.map((x) => {
      const them = extra * (x.h / chon.tong), nr = x.rows.length || 1, dh = Math.max(0, x.h - x.hr) + them;   // chỗ dư của ô nhãn cũng dồn vào hàng
      return { sec: x.sec, tiep: false, rows: x.rows.map((hang) => ({ hang, h: hang.h + dh / nr })) };
    });
    const cv = mk(); veTo(cv, k, bb, chon.s, nhom, { soTrang: 1, tongTrang: 1, cuoi: true, hop });
    return [cv];
  }
  // 2) nhiều tờ: cỡ chữ cố định S_TRANG
  const secs = doTatCa(probe, bb, S_TRANG);
  const { pages, capDay, capKy } = chiaTrang(secs);
  const out = [];
  pages.forEach((units, i) => {
    const cuoi = i === pages.length - 1, capT = cuoi ? capKy : capDay;
    const nhom = [];
    for (const u of units) {
      let g = nhom[nhom.length - 1];
      if (!g || g.si !== u.si) nhom.push(g = { si: u.si, sec: secs[u.si].sec, tiep: !u.first, rows: [] });
      g.rows.push({ hang: u.hang, h: u.hang.h });
    }
    const tong = units.reduce((a, u) => a + u.hang.h, 0), extra = Math.max(0, capT - tong);
    if (units.length) for (const g of nhom) {
      const hg = g.rows.reduce((a, x) => a + x.h, 0), them = extra * (hg / (tong || 1)) / g.rows.length;
      g.rows.forEach((x) => { x.h += them; });
    }
    const cv = mk(); veTo(cv, k, bb, S_TRANG, nhom, { soTrang: i + 1, tongTrang: pages.length, cuoi, hop }); out.push(cv);
  });
  return out;
}

export const blobCua = (cv, type = 'image/png') => new Promise((res) => cv.toBlob((b) => res(b), type));

/**
 * In các tờ A4: mở hộp thoại in của máy với đúng khổ A4, mỗi tờ 1 ảnh (không lề). Trả về khi đã gọi in.
 * canvases nên vẽ với k = 2 (300 dpi) cho nét chữ ký sắc.
 */
export function inCacTo(canvases) {
  return new Promise((resolve) => {
    // v1.33: tờ ngang (tờ lỗi QC) xoay 90° để in chung trên giấy A4 dọc
    const doc = (cv) => {
      if (cv.width <= cv.height) return cv;
      const r = document.createElement('canvas'); r.width = cv.height; r.height = cv.width;
      const c = r.getContext('2d'); c.translate(r.width, 0); c.rotate(Math.PI / 2); c.drawImage(cv, 0, 0);
      return r;
    };
    const urls = canvases.map((cv) => doc(cv).toDataURL('image/png'));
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

