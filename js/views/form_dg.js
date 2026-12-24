// v1.40 — Phiếu vận hành ĐÓNG GÓI: mọi dây chuyền / máy chung một bảng (giờ, người vận hành, sản phẩm), sản lượng 1 bảng,
// lỗi QC đầu vào mỗi bộ lỗi 1 bảng, lỗi trong quá trình 1 bảng có chọn dây chuyền / máy gây lỗi.
// Bên trong vẫn là dạng phiếu ghi chung (d.muc: mỗi dây chuyền / máy 1 mục) nên máy chủ lưu như cũ; phiếu chỉ có 1 dây chuyền / máy
// thì gửi theo dạng phiếu thường (raMot) để sửa phiếu đã gửi không bị nhân đôi.
import { S, cat } from '../api.js';
import { esc, icon, fmtNum, toNum } from '../lib.js';
import { $, el, chonNhieu, confirmBox, timeField, toast } from '../ui.js';
import { slTable } from './sl_dg.js';
import { loiTable, tongQT } from './loi_dg.js';

const idCua = (key) => key.slice(key.indexOf(':') + 1);
const laChuyen = (key) => key.startsWith('dc:');

/** phiếu 1 dây chuyền / máy (dạng thường) -> dạng bảng */
export function vaoBang(d, key, moiLoi) {
  d.muc = key ? [{ key, sl_dg: d.sl_dg || [], toc_do_sp: d.toc_do_sp || {}, loi_dg: d.loi_dg || moiLoi(), sl_loi_qt: d.sl_loi_qt || 0, toc_do_dm: d.toc_do_dm, bo_may: d.bo_may || [],
    nguoi_van_hanh_id: d.nguoi_van_hanh_id || '', nguoi_vh_ten: d.nguoi_vh_ten || '', gio_bd: '', gio_kt: '', ...(d.sp_ds?.length ? { sp_ds: [...d.sp_ds] } : {}) }] : [];
  for (const x of d.dung_may || []) x.muc = key ? idCua(key) : '';
  Object.assign(d, { multi: true, _bang: true, may_id: '', day_chuyen_id: '', bo_may: [], sl_dg: [], loi_dg: moiLoi() });
}
/** đổi sang bộ phận khác: trả về dạng 1 dây chuyền / máy (giữ mục đầu) */
export function raBang(d, moiLoi) {
  const m = (d.muc || [])[0], line = m && laChuyen(m.key);
  Object.assign(d, { multi: false, _bang: false, muc: [], day_chuyen_id: line ? idCua(m.key) : '', may_id: m && !line ? idCua(m.key) : '', bo_may: m?.bo_may || [], sl_dg: [], loi_dg: moiLoi() });
  for (const x of d.dung_may || []) delete x.muc;
}
/** bảng chỉ có 1 dòng -> phiếu 1 dây chuyền / máy để gửi theo hàm thường */
export function raMot(d) {
  const m = d.muc[0], line = laChuyen(m.key), id = idCua(m.key);
  return { ...d, multi: false, muc: [], day_chuyen_id: line ? id : '', may_id: line ? '' : id, bo_may: m.bo_may || [],
    gio_bd: m.gio_bd || d.gio_bd, gio_kt: m.gio_kt || d.gio_kt, nguoi_van_hanh_id: m.nguoi_van_hanh_id || '', nguoi_vh_ten: m.nguoi_vh_ten || '',
    sl_dg: m.sl_dg, loi_dg: m.loi_dg, toc_do_sp: m.toc_do_sp || {}, sp_ds: m.sp_ds || d.sp_ds, san_pham_id: m.sp_ds?.[0] || d.san_pham_id,
    dung_may: (d.dung_may || []).map(({ muc, ...s }) => s) };
}
/** sản phẩm của từng dòng; phiếu / nháp cũ chưa ghi thì suy từ các dòng sản lượng, chưa có nữa thì lấy sản phẩm chung của phiếu */
export function chuanSp(d, duocChay) {
  for (const m of d.muc || []) {
    if (!Array.isArray(m.sp_ds)) {
      const co = new Set(duocChay(m.key).map((p) => p.id));
      const tuDong = [...new Set((m.sl_dg || []).map((r) => S.cat.san_pham.find((p) => p.ma === r.ma_sp && p.nha_may_id === S.nm)?.id).filter(Boolean))];
      m.sp_ds = tuDong.length ? tuDong : (d.sp_ds || []).filter((id) => co.has(id));
    }
  }
  if (d.muc?.length) { d.sp_ds = [...new Set(d.muc.flatMap((m) => m.sp_ds))]; d.san_pham_id = d.sp_ds[0] || ''; }
}

const maCua = (ids) => new Set(ids.map((id) => S.cat.byId.san_pham[id]?.ma).filter(Boolean));
/** bỏ sản phẩm khỏi 1 dòng -> xóa luôn mọi dòng sản lượng, lỗi, tốc độ tạm của nó */
function datSp(d, m, ds) {
  const giu = maCua(ds);
  for (const rs of [m.sl_dg, m.loi_dg.qa, m.loi_dg.qt]) for (let i = rs.length - 1; i >= 0; i--) if (rs[i].ma_sp && !giu.has(rs[i].ma_sp)) rs.splice(i, 1);
  for (const k of Object.keys(m.toc_do_sp || {})) if (!ds.includes(k)) delete m.toc_do_sp[k];
  m.sp_ds = ds;
  d.sp_ds = [...new Set(d.muc.flatMap((x) => x.sp_ds || []))]; d.san_pham_id = d.sp_ds[0] || '';
}

/**
 * Bảng "Dây chuyền / máy chạy trong ca". o = { d, changed(), build(), tOf(key), ten(key), dsChuyen() -> [{value,label}],
 * duocChay(key) -> [sản phẩm], oNguoi(m) -> ô chọn người vận hành, moiMuc(key) -> mục mới, chiMot (đang sửa phiếu đã gửi 1 chuyền) }
 */
export function bangMuc(o) {
  const { d } = o;
  const box = el('<div class="nn-field span-2"><span class="nn-label req">Dây chuyền / máy chạy trong ca</span><div class="dg-wrap"><table class="dg-fit dg-muc"><colgroup></colgroup><thead></thead><tbody></tbody></table></div><div class="nn-row" style="padding:0;gap:8px" data-duoi></div></div>');
  const cot = [['Dây chuyền / Máy', 17], ['Sản phẩm chạy', 25], ['Tốc độ định mức', 17], ['Giờ bắt đầu', 10], ['Giờ kết thúc', 10], ['Người vận hành', 17], ['', 4]];
  const tong = cot.reduce((a, x) => a + x[1], 0);
  $('colgroup', box).innerHTML = cot.map(([, w]) => `<col style="width:${((w / tong) * 100).toFixed(2)}%">`).join('');
  $('thead', box).innerHTML = `<tr>${cot.map(([t]) => `<th>${t}</th>`).join('')}</tr>`;
  const tb = $('tbody', box);
  if (!d.muc.length) tb.innerHTML = '<tr><td colspan="7" class="muted dg-rong">Chưa chọn — bấm "Thêm dây chuyền / máy"</td></tr>';
  d.muc.forEach((m, i) => {
    const dang = new Set(d.muc.map((x) => x.key));
    const ds = o.dsChuyen().filter((x) => x.value === m.key || !dang.has(x.value));
    if (!ds.some((x) => x.value === m.key)) ds.unshift({ value: m.key, label: o.ten(m.key) });
    const tr = el(`<tr>${cot.map(([t], k) => `<td data-l="${esc(t)}"${k < 2 ? ' class="dg-rong"' : ''}></td>`).join('')}</tr>`);
    const td = tr.children;
    // dây chuyền / máy
    const sel = el(`<select class="nn-input" aria-label="Dây chuyền / máy">${ds.map((x) => `<option value="${esc(x.value)}" ${x.value === m.key ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>`);
    sel.onchange = () => {
      const cu = idCua(m.key);
      m.key = sel.value; m.bo_may = [];
      for (const x of d.dung_may) if (x.muc === cu) { x.muc = idCua(m.key); x.may_id = ''; x.ma_loi_id = ''; x.ma_loi = ''; x.ten_loi = ''; }
      for (const r of [...m.sl_dg, ...m.loi_dg.qa, ...m.loi_dg.qt]) { if (r._m) r._m = m.key; delete r.may_gay; delete r.may_gay_ten; }
      const co = new Set(o.duocChay(m.key).map((p) => p.id));
      datSp(d, m, (m.sp_ds || []).filter((id) => co.has(id)));
      o.changed(); o.build();
    };
    td[0].append(sel);
    if (laChuyen(m.key)) {
      const mem = cat.members(idCua(m.key)), cuoi = cat.lastMay(idCua(m.key));
      const nut = el(`<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" title="Bỏ tích máy không chạy trong ca">${mem.length - (m.bo_may || []).length}/${mem.length} máy chạy</button>`);
      nut.onclick = async () => {
        const v = await chonNhieu({ title: `Máy chạy trong ca — ${o.ten(m.key)}`, options: mem.map((x) => ({ value: x.may_id, label: cat.mayLabel(x.may_id), off: x.may_id === cuoi, sub: x.may_id === cuoi ? 'máy cuối chuyền' : '' })),
          value: mem.map((x) => x.may_id).filter((id) => !(m.bo_may || []).includes(id)) });
        if (v == null) return;
        m.bo_may = mem.map((x) => x.may_id).filter((id) => id !== cuoi && !v.includes(id));
        for (const x of d.dung_may) if (x.muc === idCua(m.key) && m.bo_may.includes(x.may_id)) x.may_id = '';
        o.changed(); o.build();
      };
      td[0].append(nut);
    }
    // sản phẩm: xổ danh sách, tích nhiều sản phẩm cùng lúc
    const chon = (m.sp_ds || []).map((id) => S.cat.byId.san_pham[id]).filter(Boolean);
    const nutSp = el(`<button type="button" class="nn-input dg-xe" title="Bấm để tích chọn sản phẩm">${chon.length ? chon.map((p) => `<span class="dg-chip">${esc(p.ten)}</span>`).join(' ') : '<span class="muted">Chọn sản phẩm…</span>'}</button>`);
    nutSp.onclick = async () => {
      const duoc = o.duocChay(m.key);
      const v = await chonNhieu({ title: `Sản phẩm chạy trên ${o.ten(m.key)}`, options: duoc.map((p) => ({ value: p.id, label: p.ten, sub: p.dvt ? `${p.ma} · ${p.dvt}` : p.ma })), value: m.sp_ds || [] });
      if (v == null) return;
      datSp(d, m, v); o.changed(); o.build();
    };
    td[1].append(nutSp);
    // tốc độ theo từng sản phẩm
    if (!chon.length) td[2].innerHTML = '<span class="muted">—</span>';
    for (const p of chon) {
      const dm = cat.speedFor(o.tOf(m.key), p.id), ten = chon.length > 1 ? `<div class="t-cap">${esc(p.ten)}</div>` : '';
      if (dm != null) td[2].append(el(`<div>${ten}<b>${fmtNum(dm, Number.isInteger(+dm) ? 0 : 2)}</b> <span class="t-cap">${esc(p.dvt || 'sp')}/phút</span></div>`));
      else {
        const r = el(`<div>${ten}<input class="nn-input" inputmode="decimal" placeholder="${esc(p.dvt || 'sp')}/phút — nhập tạm" value="${esc(m.toc_do_sp?.[p.id] ?? '')}" aria-label="Tốc độ ${esc(p.ten)}"></div>`);
        $('input', r).oninput = (e) => { m.toc_do_sp ||= {}; m.toc_do_sp[p.id] = toNum(e.target.value); o.changed(); };
        td[2].append(r);
      }
    }
    td[3].append(timeField({ label: 'Bắt đầu chạy', value: m.gio_bd || d.gio_bd, size: 'md', onInput: (v) => { m.gio_bd = v; o.changed(); } }));
    td[4].append(timeField({ label: 'Kết thúc chạy', value: m.gio_kt || d.gio_kt, size: 'md', onInput: (v) => { m.gio_kt = v; o.changed(); } }));
    td[5].append(o.oNguoi(m));
    if (!o.chiMot) {
      const x = el(`<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" aria-label="Bỏ dây chuyền / máy này">${icon('x', 14)}</button>`);
      x.onclick = async () => {
        const coSo = m.sl_dg.some((r) => r.thung != null || r.le != null || r.sku_tay != null || r.sl_tay != null) || m.loi_dg.qt.some((r) => r.sl);
        if (coSo && !(await confirmBox(`Bỏ ${o.ten(m.key)}? Sản lượng và lỗi đã nhập của dây chuyền / máy này sẽ mất.`, { ok: 'Bỏ', danger: true }))) return;
        d.muc.splice(i, 1);
        for (const s of d.dung_may) if (s.muc === idCua(m.key)) { s.muc = ''; s.may_id = ''; s.ma_loi_id = ''; s.ma_loi = ''; s.ten_loi = ''; }
        d.sp_ds = [...new Set(d.muc.flatMap((y) => y.sp_ds || []))]; d.san_pham_id = d.sp_ds[0] || '';
        o.changed(); o.build();
      };
      td[6].append(x);
    }
    tb.append(tr);
  });
  const duoi = $('[data-duoi]', box);
  if (o.chiMot) duoi.append(el('<span class="t-cap">Phiếu đã gửi theo 1 dây chuyền / máy — cần ghi thêm dây chuyền khác thì tạo phiếu mới.</span>'));
  else {
    const them = el(`<button type="button" class="nn-btn nn-btn-secondary nn-btn-md">${icon('plus', 16)}Thêm dây chuyền / máy</button>`);
    them.onclick = async () => {
      const dang = new Set(d.muc.map((x) => x.key)), ds = o.dsChuyen().filter((x) => !dang.has(x.value));
      if (!ds.length) return toast('Không còn dây chuyền / máy nào để thêm', 'warning');
      const v = await chonNhieu({ title: 'Chọn dây chuyền / máy chạy trong ca', options: ds.map((x) => ({ value: x.value, label: x.label, sub: x.group || '' })), value: [] });
      if (!v?.length) return;
      for (const key of v) d.muc.push(o.moiMuc(key));
      o.changed(); o.build();
    };
    duoi.append(them);
  }
  return box;
}

/**
 * Bảng sản lượng chung + lỗi QC đầu vào (mỗi bộ lỗi 1 bảng) + lỗi trong quá trình (1 bảng).
 * o = { d, g2 (vùng chứa), changed(), ten(key), duocChay(key), capInfo() }
 */
export function bangSanLuong(o) {
  const { d, g2 } = o;
  const gan = (rs, m) => rs.map((r) => { r._m = m.key; return r; });
  const gom = d.muc.flatMap((m) => gan(m.sl_dg, m));
  const gomQA = { qa: d.muc.flatMap((m) => gan(m.loi_dg.qa, m)), qt: [] };
  const gomQT = { qa: [], qt: d.muc.flatMap((m) => gan(m.loi_dg.qt, m)) };
  const chia = () => d.muc.forEach((m) => {
    m.sl_dg.splice(0, m.sl_dg.length, ...gom.filter((r) => r._m === m.key));
    m.loi_dg.qa.splice(0, m.loi_dg.qa.length, ...gomQA.qa.filter((r) => r._m === m.key));
    m.loi_dg.qt.splice(0, m.loi_dg.qt.length, ...gomQT.qt.filter((r) => r._m === m.key));
    m.sl_loi_qt = tongQT(m.loi_dg);
  });
  const mucCua = (key) => d.muc.find((m) => m.key === key);
  const spCua = (r) => (mucCua(r._m)?.sp_ds || []).map((id) => S.cat.byId.san_pham[id]).filter(Boolean);
  const cotMuc = () => d.muc.map((m) => [m.key, o.ten(m.key)]);

  const tb = el('<div class="nn-field span-2"><span class="nn-label req">Sản lượng theo sản phẩm / lô / xe</span><span class="t-cap" data-slcap></span><div data-sl></div></div>');
  const qb = el('<div class="nn-field span-2"><span class="nn-label">Lỗi QC đầu vào đóng gói</span><div data-loi></div></div>');
  const lb = el('<div class="nn-field span-2"><span class="nn-label">Lỗi trong quá trình đóng gói</span><div data-loi></div></div>');
  g2.append(tb, qb, lb);

  let qa = null;
  slTable($('[data-sl]', tb), {
    rows: gom, ngay: () => d.ngay, spIds: () => d.sp_ds, cotMuc, spCua,
    capThem: () => d.muc.flatMap((m) => (m.sp_ds || []).map((id) => ({ _m: m.key, ma: S.cat.byId.san_pham[id]?.ma })).filter((x) => x.ma)),
    onChange: () => { chia(); o.changed(); qa?.sync(); },
  });
  chia();
  qa = loiTable($('[data-loi]', qb), { loi: gomQA, spIds: () => d.sp_ds, ngay: () => d.ngay, slRows: () => gom, hienQT: false, tachBang: true,
    onChange: () => { chia(); o.changed(); } });
  loiTable($('[data-loi]', lb), { loi: gomQT, spIds: () => d.sp_ds, ngay: () => d.ngay, slRows: () => gom, hienQA: false,
    muc: { ds: cotMuc, spCua, mayCua: (key) => (key && laChuyen(key) ? cat.members(idCua(key)).filter((x) => !(mucCua(key)?.bo_may || []).includes(x.may_id)).map((x) => [x.may_id, cat.mayLabel(x.may_id)]) : []) },
    onChange: () => { chia(); o.changed(); } });
  chia();
}
