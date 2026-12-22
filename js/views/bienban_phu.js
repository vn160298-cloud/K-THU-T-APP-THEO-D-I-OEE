// v1.33 — CÁC TỜ KÈM THEO biên bản giao ca Đóng gói (khi In / Tải PDF, KHÔNG gửi ảnh Zalo):
// báo cáo số lượng đóng gói - xuất hàng (A4 dọc) và tờ kiểm soát sản phẩm lỗi QC đầu vào theo từng dòng sản phẩm (A4 ngang).
// Chỉ vẽ theo dữ liệu nhận vào (không phụ thuộc phần còn lại của app), nên thử riêng được.
//
// bb.phu = [{
//   ngang: true | false,
//   tieuDe: 'BÁO CÁO …', phuDe: '( Nhà máy … )', ma: 'GMP01-BM12v00', pb: '01', hl: '16/06/2025',
//   thongTin: ['Ngày đóng gói: 21/12/2026', 'Ca: 1', 'Nhà máy: Bình Chiểu'],
//   cot: [{ t: 'Tiêu đề', w: 50, a: 'l' | 'c' | 'r', nhom: 'Dị vật' }],   // w = tỷ lệ bề rộng; nhom: các cột liền nhau cùng nhóm
//                                                                          // nằm dưới 1 ô nhóm ('' = ô nhóm trống); không có nhom = tiêu đề cao 2 hàng
//   dong: [['ô', …]],
//   cong: { nhan: 'Cộng', gop: 7, o: ['ô', …] },       // hàng tổng: ô nhãn gộp `gop` cột đầu, rồi các ô còn lại
//   ghiChu: true,                                        // thêm ô "Ghi chú:" trước khung ký
// }]
// Chữ ký (bb.ky) chỉ ở ô NGƯỜI THỰC HIỆN cuối tờ. Dài quá thì sang trang, lặp lại đầu tờ và tiêu đề cột.

const MX = 34, TOP = 30, BOT = 30, DAU_H = 100, TT_H = 46, NHOM_H = 30, KY_H = 160, GC_H = 50, GAP = 12;
const FONT = '"Times New Roman", Times, serif';
const NET = '#222';
const f = (px, bold, nghieng) => `${nghieng ? 'italic ' : ''}${bold ? '700 ' : ''}${px}px ${FONT}`;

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

const duong = (ctx, x1, y1, x2, y2, w = 1.2) => { ctx.strokeStyle = NET; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
const khung = (ctx, x, y, w, h, net = 1.2) => { ctx.strokeStyle = NET; ctx.lineWidth = net; ctx.strokeRect(x, y, w, h); };
function chu(ctx, text, x, y, { font, align = 'left' } = {}) {
  if (font) ctx.font = font; ctx.fillStyle = '#000'; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y);
}
function chuO(ctx, lines, x, y, w, h, { font, lh, a = 'l', pad = 3 }) {
  const y0 = y + h / 2 - (lines.length * lh) / 2 + lh / 2;
  const tx = a === 'r' ? x + w - pad : a === 'c' ? x + w / 2 : x + pad;
  lines.forEach((l, i) => chu(ctx, l, tx, y0 + i * lh, { font, align: a === 'r' ? 'right' : a === 'c' ? 'center' : 'left' }));
}

/** Đo 1 hàng: cells = [{ t, x, w, a }] */
function hang(ctx, cells, { font, lh, minH, pad = 3, padY = 4 }) {
  ctx.font = font;
  const ds = cells.map((c) => wrap(ctx, c.t, c.w - pad * 2));
  const h = Math.max(minH, Math.max(1, ...ds.map((x) => x.length)) * lh + padY * 2);
  return { h, ve(y) { cells.forEach((c, i) => { khung(ctx, c.x, y, c.w, h); chuO(ctx, ds[i], c.x, y, c.w, h, { font, lh, a: c.a, pad }); }); } };
}

function veDau(ctx, to, W, y) {
  const TW = W - MX * 2, c1 = 190, c3 = 300, mx = MX + TW - c3;
  khung(ctx, MX, y, TW, DAU_H, 2);
  duong(ctx, MX + c1, y, MX + c1, y + DAU_H, 2); duong(ctx, mx, y, mx, y + DAU_H, 2);
  ['NUTRINEST', '&', 'ZUMMY'].forEach((t, i) => chu(ctx, t, MX + c1 / 2, y + DAU_H / 2 + (i - 1) * 24, { font: f(19, true), align: 'center' }));
  const giua = MX + c1 + (TW - c1 - c3) / 2;
  let co = to.ngang ? 31 : 28; ctx.font = f(co, true);
  while (co > 18 && ctx.measureText(to.tieuDe).width > TW - c1 - c3 - 16) ctx.font = f(--co, true);
  chu(ctx, to.tieuDe, giua, y + DAU_H / 2 - (to.phuDe ? 14 : 0), { font: f(co, true), align: 'center' });
  if (to.phuDe) chu(ctx, to.phuDe, giua, y + DAU_H / 2 + 22, { font: f(21, false, true), align: 'center' });
  [`Mã số: ${to.ma || ''}`, `Phiên bản: ${to.pb || ''}`, `Ngày hiệu lực: ${to.hl || ''}`].forEach((t, i) => {
    const rh = DAU_H / 3;
    if (i) duong(ctx, mx, y + rh * i, MX + TW, y + rh * i, 1.5);
    chu(ctx, t, mx + 9, y + rh * i + rh / 2, { font: f(17) });
  });
  y += DAU_H;
  const tt = to.thongTin || [];
  tt.forEach((t, i) => {
    const cuoi = i === tt.length - 1 && i > 0;
    chu(ctx, t, i === 0 ? MX + 6 : cuoi ? MX + TW - 6 : W / 2, y + TT_H / 2, { font: f(20, true), align: i === 0 ? 'left' : cuoi ? 'right' : 'center' });
  });
  return y + TT_H;
}

/** Vị trí các cột: co giãn cho vừa bề ngang trang */
function viTri(to, TW) {
  const tong = to.cot.reduce((a, c) => a + c.w, 0);
  let x = MX;
  return to.cot.map((c) => { const w = (c.w * TW) / tong, o = { ...c, x, w }; x += w; return o; });
}

/** Tiêu đề cột 2 tầng -> { h, ve(y) } */
function tieuDe(ctx, cot) {
  const font = f(15, true), lh = 17;
  ctx.font = font;
  const coNhom = cot.some((c) => c.nhom != null);
  const ds = cot.map((c) => wrap(ctx, c.t, c.w - 4));
  // cột nằm trong nhóm chỉ cao bằng hàng dưới; cột không nhóm cao cả 2 hàng
  const hDuoi = Math.max(44, ...cot.map((c, i) => ds[i].length * lh + 8 - (coNhom && c.nhom == null ? NHOM_H : 0)));
  const h = hDuoi + (coNhom ? NHOM_H : 0);
  return { h, ve(y) {
    for (let i = 0; i < cot.length; i++) {
      const c = cot[i], trong = coNhom && c.nhom != null;
      if (trong && (i === 0 || cot[i - 1].nhom !== c.nhom)) {
        let w = 0; for (let j = i; j < cot.length && cot[j].nhom === c.nhom; j++) w += cot[j].w;
        khung(ctx, c.x, y, w, NHOM_H);
        let co = 16; ctx.font = f(co, true); while (co > 11 && ctx.measureText(c.nhom).width > w - 6) ctx.font = f(--co, true);   // tên nhóm dài thì thu cho vừa ô
        chu(ctx, c.nhom, c.x + w / 2, y + NHOM_H / 2, { font: f(co, true), align: 'center' });
      }
      const cy = trong ? y + NHOM_H : y, ch = trong ? hDuoi : h;
      khung(ctx, c.x, cy, c.w, ch); chuO(ctx, ds[i], c.x, cy, c.w, ch, { font, lh, a: 'c', pad: 2 });
    }
  } };
}

function veKy(ctx, ky, W, y) {
  const TW = W - MX * 2, w = TW / 2;
  khung(ctx, MX, y, TW, KY_H, 2); duong(ctx, MX + w, y, MX + w, y + KY_H, 2);
  [['NGƯỜI THỰC HIỆN', true], ['NGƯỜI THẨM TRA', false]].forEach(([tt, co], i) => {
    const cx = MX + w * i + w / 2;
    chu(ctx, tt, cx, y + 18, { font: f(17, true), align: 'center' });
    chu(ctx, '(ký, ghi rõ họ tên)', cx, y + 40, { font: f(14), align: 'center' });
    if (co && ky.img) {
      const im = ky.img, sc = Math.min(210 / im.width, 70 / im.height), dw = im.width * sc, dh = im.height * sc;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im, cx - dw / 2, y + 126 - dh, dw, dh);
    }
    if (co && ky.ten) chu(ctx, ky.ten, cx, y + 142, { font: f(19), align: 'center' });
  });
}

/** 1 tờ (có thể nhiều trang) -> mảng canvas */
function veMotTo(bb, to, k) {
  const W = to.ngang ? 1754 : 1240, H = to.ngang ? 1240 : 1754, TW = W - MX * 2;
  const mk = () => { const cv = document.createElement('canvas'); cv.width = W * k; cv.height = H * k; const ctx = cv.getContext('2d'); ctx.scale(k, k); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); return { cv, ctx }; };
  const cot = viTri(to, TW);
  const oHang = (ds) => cot.map((c, i) => ({ t: ds[i] ?? '', x: c.x, w: c.w, a: c.a || 'l' }));
  const kieuHang = { font: f(17), lh: 20, minH: to.ngang ? 36 : 40 };
  const trangMoi = () => {
    const t = mk();
    let y = veDau(t.ctx, to, W, TOP);
    const td = tieuDe(t.ctx, cot); td.ve(y); y += td.h;
    return { ...t, y };
  };
  // hàng tổng
  const oCong = (ctx) => {
    if (!to.cong) return null;
    const { nhan, gop, o } = to.cong;
    const gopW = cot.slice(0, gop).reduce((a, c) => a + c.w, 0);
    const cells = [{ t: nhan, x: MX, w: gopW, a: 'r' }, ...o.map((t, i) => ({ t, x: cot[gop + i].x, w: cot[gop + i].w, a: cot[gop + i].a || 'l' }))];
    return hang(ctx, cells, { ...kieuHang, font: f(17, true) });
  };
  let p = trangMoi();
  const out = [p];
  for (const d of to.dong) {
    let r = hang(p.ctx, oHang(d), kieuHang);
    if (p.y + r.h > H - BOT) { p = trangMoi(); out.push(p); r = hang(p.ctx, oHang(d), kieuHang); }
    r.ve(p.y); p.y += r.h;
  }
  // phần cuối: hàng tổng + ghi chú + khung ký phải nằm cùng trang
  const cuoiH = () => (oCong(p.ctx)?.h || 0) + (to.ghiChu ? GC_H : 0) + GAP + KY_H;
  if (p.y + cuoiH() > H - BOT) { p = trangMoi(); out.push(p); }
  // hàng trống cho đủ tờ như mẫu giấy (ghi tay thêm được)
  const trong = () => hang(p.ctx, oHang([]), kieuHang);
  for (let r = trong(); p.y + r.h + cuoiH() <= H - BOT; r = trong()) { r.ve(p.y); p.y += r.h; }
  const c = oCong(p.ctx);
  if (c) { c.ve(p.y); p.y += c.h; }
  if (to.ghiChu) { khung(p.ctx, MX, p.y, TW, GC_H); chu(p.ctx, 'Ghi chú:', MX + 8, p.y + 18, { font: f(18, true) }); p.y += GC_H; }
  veKy(p.ctx, bb.ky || {}, W, p.y + GAP);
  if (out.length > 1) out.forEach((t, i) => chu(t.ctx, `Trang ${i + 1}/${out.length}`, W - MX, H - BOT / 2, { font: f(15), align: 'right' }));
  return out.map((t) => t.cv);
}

/** Các tờ kèm theo -> mảng canvas (tờ ngang có width > height). opts.k như veBienBan */
export function veToPhu(bb, { k = 1 } = {}) {
  return (bb.phu || []).flatMap((to) => veMotTo(bb, to, k));
}
