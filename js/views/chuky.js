// v1.27 — CHỮ KÝ người thực hiện biên bản giao ca: tải lên (Danh mục → Kíp & ca, chỉ admin), tự tách nền trắng, đọc từ kho riêng "chu_ky".
// Ảnh nằm trong kho riêng của Supabase (không công khai, không đưa lên GitHub).
import { sb } from '../api.js';
import { el, toast } from '../ui.js';
import { icon, esc } from '../lib.js';

const cache = new Map();
/** Tải ảnh chữ ký (PNG nền trong suốt) từ kho riêng -> HTMLImageElement; lỗi / chưa có thì null */
export function layChuKy(path) {
  if (!path) return Promise.resolve(null);
  if (cache.has(path)) return cache.get(path);
  const p = (async () => {
    try {
      const { data, error } = await sb.storage.from('chu_ky').download(path);
      if (error || !data) return null;
      const im = new Image(); im.src = URL.createObjectURL(data); await im.decode();
      return im;
    } catch { return null; }
  })();
  cache.set(path, p);
  p.then((v) => { if (!v) cache.delete(path); });   // lỗi mạng: lần sau thử lại
  return p;
}

// ---------- tách nền ----------
const MANH = { thuong: 0.45, manh: 0.58, ratmanh: 0.70 };   // ngưỡng theo đỉnh cục bộ: càng cao nét càng mảnh
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/** Lọc cực đại theo 2 chiều (cửa sổ vuông bán kính r) */
function locMax(a, w, h, r) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = -1e9; const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r); for (let i = x0; i <= x1; i++) { const v = a[y * w + i]; if (v > m) m = v; } t[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = -1e9; const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r); for (let j = y0; j <= y1; j++) { const v = t[j * w + x]; if (v > m) m = v; } o[y * w + x] = m; }
  return o;
}
function locTB(a, w, h, r) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) { s += a[y * w + i]; n++; } t[y * w + x] = s / n; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++) { s += t[j * w + x]; n++; } o[y * w + x] = s / n; }
  return o;
}

/**
 * Ảnh chụp / quét chữ ký -> { blob, w, h } PNG nền trong suốt, cắt sát nét, mực xanh đen.
 * - Ảnh PNG đã trong suốt: chỉ cắt sát và thu nhỏ.
 * - manh: 'thuong' | 'manh' | 'ratmanh'.
 * Khuyên dùng: chụp RIÊNG nét ký trên giấy trắng, đủ sáng (không kèm tên viết tay hay chữ in xung quanh).
 */
export async function tachNen(file, manh = 'manh') {
  const bm = await createImageBitmap(file);
  const sc = Math.min(4, 1000 / Math.max(bm.width, bm.height));
  const w = Math.max(8, Math.round(bm.width * sc)), h = Math.max(8, Math.round(bm.height * sc));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.imageSmoothingQuality = 'high'; cx.drawImage(bm, 0, 0, w, h);
  const px = cx.getImageData(0, 0, w, h), d = px.data, n = w * h;
  let trong = 0; for (let i = 0; i < n; i += 7) if (d[i * 4 + 3] < 250) trong++;
  const A = new Float32Array(n);
  let ink = [32, 40, 100];
  if (trong > n / 7 * 0.01) {
    // đã có nền trong suốt
    for (let i = 0; i < n; i++) A[i] = d[i * 4 + 3] / 255;
    let r = 0, g = 0, b = 0, c = 0; for (let i = 0; i < n; i++) if (A[i] > 0.9) { r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; c++; }
    if (c) ink = [r / c, g / c, b / c];
  } else {
    const L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    const rb = Math.max(6, Math.round(Math.max(w, h) / 60));
    const bg = locTB(locMax(L, w, h, rb), w, h, 3);            // nền giấy cục bộ (chịu được bóng đổ không đều)
    const D = new Float32Array(n); for (let i = 0; i < n; i++) D[i] = Math.max(0, bg[i] - L[i]);
    const M = locMax(D, w, h, Math.max(3, Math.round(rb / 2)));
    const frac = MANH[manh] ?? MANH.manh;
    for (let i = 0; i < n; i++) A[i] = M[i] > 22 ? smooth((D[i] - frac * M[i]) / (0.2 * M[i])) : 0;
    // bỏ đốm / mảnh bụi nhỏ
    const lab = new Int32Array(n), areas = [0], st = [];
    for (let i = 0; i < n; i++) {
      if (A[i] <= 0.15 || lab[i]) continue;
      const id = areas.length; let c = 0; st.push(i); lab[i] = id;
      while (st.length) { const p = st.pop(); c++; const px0 = p % w, py0 = (p / w) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = px0 + dx, y = py0 + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue; const q = y * w + x; if (A[q] > 0.15 && !lab[q]) { lab[q] = id; st.push(q); } } }
      areas.push(c);
    }
    const big = Math.max(0, ...areas);
    const keep = new Float32Array(n); for (let i = 0; i < n; i++) if (lab[i] && areas[lab[i]] >= big * 0.04) keep[i] = 1;
    const kd = locMax(keep, w, h, 2);
    for (let i = 0; i < n; i++) A[i] = kd[i] > 0 && A[i] > 0.06 ? A[i] : 0;
    ink = [30, 38, 98];   // mực bi xanh đen (ảnh chụp bằng điện thoại thường bị xám nên không lấy màu từ ảnh)
  }
  // khung sát nét
  let x0 = w, y0 = h, x1 = -1, y1 = -1, dem = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (A[y * w + x] > 0.2) { dem++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (dem < 40) throw new Error('Không thấy nét chữ ký trong ảnh — hãy chụp riêng chữ ký trên giấy trắng, đủ sáng, rồi chọn lại');
  const pad = 8; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const out = document.createElement('canvas'); out.width = cw; out.height = ch;
  const oc = out.getContext('2d'), od = oc.createImageData(cw, ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const a = A[(y + y0) * w + (x + x0)], k = (y * cw + x) * 4; od.data[k] = ink[0]; od.data[k + 1] = ink[1]; od.data[k + 2] = ink[2]; od.data[k + 3] = Math.round(a * 255); }
  oc.putImageData(od, 0, 0);
  // thu nhỏ cho nhẹ (tối đa 700 px) — vẫn đủ nét để in A4
  const s2 = Math.min(1, 700 / Math.max(cw, ch)), fw = Math.max(1, Math.round(cw * s2)), fh = Math.max(1, Math.round(ch * s2));
  const fin = document.createElement('canvas'); fin.width = fw; fin.height = fh;
  const fc = fin.getContext('2d'); fc.imageSmoothingQuality = 'high'; fc.drawImage(out, 0, 0, fw, fh);
  const blob = await new Promise((res) => fin.toBlob(res, 'image/png'));
  return { blob, w: fw, h: fh };
}

/**
 * Ô "Chữ ký" trong hộp sửa Kíp: xem chữ ký hiện tại, chọn ảnh mới (tự tách nền, xem trước), chọn độ mảnh, xóa.
 * onChange({ blob }) khi có ảnh mới; onChange({ xoa: true }) khi bấm Xóa; onChange(null) khi bỏ ảnh vừa chọn.
 */
export function chuKyField({ path, hint, onChange }) {
  const st = { file: null, manh: 'manh', blob: null, xoa: false };
  const box = el(`<div class="nn-field"><span class="nn-label">Chữ ký người ký</span>
    <div data-pv style="min-height:120px;border:1px solid #E3E6EA;border-radius:8px;background:#fff;display:flex;align-items:center;justify-content:center;padding:8px"></div>
    <div class="nn-row" style="padding:8px 0 0;gap:8px;flex-wrap:wrap">
      <label class="nn-btn nn-btn-secondary nn-btn-md" style="cursor:pointer">${icon('upload', 18)}Chọn ảnh chữ ký<input type="file" accept="image/*" hidden data-file></label>
      <button type="button" class="nn-btn nn-btn-ghost nn-btn-md" data-xoa>${icon('trash', 18)}Xóa chữ ký</button></div>
    <div data-manh class="nn-row" style="padding:8px 0 0;gap:6px;flex-wrap:wrap;display:none"><span class="t-cap">Độ mảnh của nét:</span></div>
    <span class="t-cap" data-msg style="margin-top:6px;display:block">${esc(hint || '')}</span></div>`);
  const pv = box.querySelector('[data-pv]'), manhBox = box.querySelector('[data-manh]'), msg = box.querySelector('[data-msg]');
  let url = '';
  const ve = (src, chu) => { pv.innerHTML = src ? `<img src="${src}" alt="Chữ ký" style="max-width:100%;max-height:160px">` : `<span class="muted">${esc(chu || 'Chưa có chữ ký')}</span>`; };
  const chip = (k, t) => { const b = el(`<button type="button" class="chip" style="cursor:pointer;border:1px solid #cfd4da">${t}</button>`); b.dataset.k = k; return b; };
  const chips = [['thuong', 'Thường'], ['manh', 'Mảnh'], ['ratmanh', 'Rất mảnh']].map(([k, t]) => chip(k, t));
  manhBox.append(...chips);
  const paintChips = () => chips.forEach((b) => { const on = b.dataset.k === st.manh; b.style.background = on ? '#7A2E10' : ''; b.style.color = on ? '#fff' : ''; });
  async function xuLy() {
    if (!st.file) return;
    try {
      ve('', 'Đang tách nền…');
      const { blob } = await tachNen(st.file, st.manh);
      st.blob = blob; st.xoa = false;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob); ve(url);
      msg.textContent = 'Đã tách nền. Bấm Lưu để cập nhật chữ ký của kíp này. Nét còn dày thì chọn "Mảnh" hoặc "Rất mảnh".';
      onChange({ blob });
    } catch (e) { st.blob = null; toast(e.message || 'Không xử lý được ảnh', 'danger'); ve('', 'Không xử lý được ảnh'); onChange(null); }
  }
  box.querySelector('[data-file]').onchange = (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (!/^image\//.test(f.type)) return toast('Chọn file ảnh (JPG, PNG…)', 'warning');
    st.file = f; manhBox.style.display = 'flex'; paintChips(); xuLy();
  };
  chips.forEach((b) => { b.onclick = () => { st.manh = b.dataset.k; paintChips(); xuLy(); }; });
  box.querySelector('[data-xoa]').onclick = () => {
    st.file = null; st.blob = null; st.xoa = true; manhBox.style.display = 'none';
    if (url) { URL.revokeObjectURL(url); url = ''; }
    ve('', 'Sẽ xóa chữ ký khi bấm Lưu'); msg.textContent = hint || ''; onChange({ xoa: true });
  };
  if (path) layChuKy(path).then((im) => { if (!st.file && !st.xoa) ve(im?.src, 'Không tải được chữ ký (kiểm tra mạng)'); }); else ve('');
  return box;
}
