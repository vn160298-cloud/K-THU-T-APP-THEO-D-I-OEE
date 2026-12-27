// v1.44 — Đóng gói: 1 hàng sản lượng có thể là của NHIỀU dây chuyền / máy (r._ms). Khi lưu, app chia số lượng cho từng
// chuyền để tính OEE: theo giờ còn lại của chuyền (giờ chạy − thời gian cần cho sản phẩm chạy riêng) × tốc độ định mức.
// Phần của mỗi chuyền lưu vào phiếu của chuyền đó, kèm `chung` + `goc` (số của cả hàng) để mở sửa / lập giao ca thì gộp lại.
// File này không import gì để thử được bằng node.

/** Chia số nguyên theo trọng số (phần dư lớn nhất): tổng các phần luôn đúng bằng total */
export function chiaNguyen(total, w) {
  const tong = w.reduce((a, x) => a + x, 0);
  const t = w.map((x) => (tong > 0 ? (total * x) / tong : total / w.length));
  const ra = t.map((x) => Math.floor(x + 1e-9));
  const du = total - ra.reduce((a, x) => a + x, 0);
  t.map((x, i) => [x - ra[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, du).forEach(([, i]) => { ra[i] += 1; });
  return ra;
}

const sach = (r) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('_') && k !== 'chung' && k !== 'goc'));
export const chuyenCua = (r) => (r._ms?.length ? r._ms : [r._m]);

/**
 * rows: hàng sản lượng trên phiếu. o = { chay(key) -> phút chạy, speed(key, maSp) -> tốc độ hoặc null,
 *   tinh(r) -> { sku, chai, per (số TP / thùng), heso (số chai / 1 SKU) }, id() -> mã ngẫu nhiên }
 * Trả về { phan: Map(khóa chuyền -> dòng lưu), bang: [{ ma_sp, keys, dong: [{ key, phut, toc, toiDa, sl }], tong }] }
 */
export function chiaSanLuong(rows, o) {
  const id = o.id || (() => Math.random().toString(36).slice(2, 10));
  const tinh = new Map(rows.map((r) => [r, o.tinh(r)]));
  const sl = (r) => +tinh.get(r).chai || 0;
  const phan = new Map();
  const them = (k, r) => (phan.get(k) || phan.set(k, []).get(k)).push(r);
  const chungRows = rows.filter((r) => chuyenCua(r).length > 1);
  // thời gian mỗi chuyền đã dành cho hàng chạy riêng
  const rieng = new Map();
  for (const r of rows) {
    const ms = chuyenCua(r);
    if (ms.length !== 1) continue;
    const v = o.speed(ms[0], r.ma_sp);
    if (v > 0) rieng.set(ms[0], (rieng.get(ms[0]) || 0) + sl(r) / v);
  }
  const chay = new Map(), conLai = (k) => Math.max(0, chay.get(k) - (rieng.get(k) || 0));
  for (const r of chungRows) for (const k of r._ms) if (!chay.has(k)) chay.set(k, o.chay(k) || 0);
  // thời gian (tính theo 1 chuyền) mỗi hàng chung cần -> chuyền chạy chung nhiều hàng thì chia giờ của nó theo tỷ lệ này
  const can = new Map(chungRows.map((r) => {
    const vs = r._ms.map((k) => o.speed(k, r.ma_sp)).filter((v) => v > 0);
    return [r, vs.length ? sl(r) / (vs.reduce((a, v) => a + v, 0) / vs.length) : sl(r)];
  }));
  const tongCan = new Map();
  for (const r of chungRows) for (const k of r._ms) tongCan.set(k, (tongCan.get(k) || 0) + can.get(r));

  const bang = new Map();
  for (const r of rows) {
    const ms = chuyenCua(r);
    if (ms.length < 2) { them(ms[0], sach(r)); continue; }
    const toc = ms.map((k) => +o.speed(k, r.ma_sp) || 0);
    const thieu = toc.some((v) => !(v > 0));
    const phanGio = (k) => (tongCan.get(k) > 0 ? can.get(r) / tongCan.get(k) : 1);
    let phut = ms.map((k) => conLai(k) * phanGio(k));
    if (!phut.some((x) => x > 0)) phut = ms.map((k) => chay.get(k) * phanGio(k));   // hàng riêng đã chiếm hết giờ: chia theo giờ chạy
    let w = phut.map((x, i) => x * toc[i]);
    if (thieu || !w.some((x) => x > 0)) w = ms.map(() => 1);                        // chưa đủ giờ / tốc độ: tạm chia đều (chưa gửi được)
    const c = tinh.get(r);
    const sku = c.sku != null ? chiaNguyen(+c.sku, w) : null;
    const theoThung = r.sku_tay == null && r.sl_tay == null && c.per > 0 && sku;
    const chai = theoThung ? sku.map((x) => x * (c.heso || 1)) : c.chai != null ? chiaNguyen(+c.chai, w) : null;
    const goc = { thung: r.thung ?? null, le: r.le ?? null, sku_tay: r.sku_tay ?? null, sl_tay: r.sl_tay ?? null, muc: [...ms], n: ms.length };
    const chung = id();
    ms.forEach((k, i) => {
      const so = theoThung
        ? { thung: Math.floor(sku[i] / c.per), le: sku[i] % c.per, sku_tay: null, sl_tay: null }
        : { thung: null, le: null, sku_tay: sku ? sku[i] : null, sl_tay: chai ? chai[i] : null };
      them(k, { ...sach(r), ...so, chung, goc });
    });
    const khoa = `${r.ma_sp}|${ms.join(',')}`;
    const b = bang.get(khoa) || { ma_sp: r.ma_sp, keys: ms, dong: ms.map((k, i) => ({ key: k, phut: 0, toc: toc[i] || null, toiDa: 0, sl: 0 })), tong: 0 };
    ms.forEach((k, i) => { b.dong[i].phut += phut[i]; b.dong[i].toiDa += phut[i] * toc[i]; b.dong[i].sl += chai ? chai[i] : 0; });
    b.tong += sl(r);
    bang.set(khoa, b);
  }
  return { phan, bang: [...bang.values()] };
}

/**
 * Gộp lại các phần đã chia (cùng `chung`) thành 1 hàng với số của cả hàng (goc). Thiếu phần nào (phiếu của chuyền đó đã bị
 * xóa) thì giữ nguyên từng phần. lay(item) -> dòng sản lượng; dung(cacItem, dongGop) -> item kết quả.
 */
export function gopPhan(items, lay = (x) => x, dung = (ds, x) => x) {
  const nhom = new Map();
  for (const it of items) { const k = lay(it).chung; if (k) (nhom.get(k) || nhom.set(k, []).get(k)).push(it); }
  const xong = new Set(), ra = [];
  for (const it of items) {
    const r = lay(it), ds = r.chung ? nhom.get(r.chung) : null;
    if (!ds || !r.goc || ds.length !== r.goc.n) { ra.push(it); continue; }
    if (xong.has(r.chung)) continue;
    xong.add(r.chung);
    const tong = (c) => (ds.some((x) => lay(x)[c] != null) ? ds.reduce((a, x) => a + (+lay(x)[c] || 0), 0) : undefined);
    const { chung, goc, ...giu } = r;
    const x = { ...giu, thung: goc.thung, le: goc.le, sku_tay: goc.sku_tay, sl_tay: goc.sl_tay, _ms: [...goc.muc] };
    for (const c of ['tong_sku', 'tong_chai']) if (tong(c) !== undefined) x[c] = tong(c);
    ra.push(dung(ds, x));
  }
  return ra;
}
