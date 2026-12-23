// v1.37 — Danh mục THÀNH PHẨM (kèm quy cách đóng gói) và BÁN THÀNH PHẨM (kèm nhà máy làm sản phẩm).
// Thay 2 tab cũ "Sản phẩm" và "Quy cách đóng gói"; dữ liệu vẫn nằm ở các bảng cũ (san_pham, ban_thanh_pham, thanh_pham, quy_cach_tp),
// nên phiếu cũ, Excel xuất / nhập không đổi. Trả về cấu hình cho bảng danh mục dùng chung (crud ở admin.js).
import { S, sb, cat, can, errText } from '../api.js';
import { esc, icon, toNum, BAO_BI } from '../lib.js';
import { el, $, toast, openSheet, confirmBox, inputField, selectField, comboField } from '../ui.js';

const nmName = (id) => S.cat.byId.nha_may[id]?.ten || '';
const yes = (v) => (v ? `<span class="nn-status nn-tone-success">${icon('pass', 14)}Đang dùng</span>` : `<span class="nn-status nn-tone-info">${icon('info', 14)}Ngưng</span>`);
const qcCua = (maTp) => (S.cat.quy_cach_tp || []).filter((q) => q.ma_tp === maTp).sort((a, b) => (b.btp_chinh ? 1 : 0) - (a.btp_chinh ? 1 : 0) || (a.thu_tu ?? 0) - (b.thu_tu ?? 0));
const chu = (v) => String(v ?? '').trim();
const so = (v) => (v == null || v === '' ? null : +v);
const ok1 = (r) => { if (r.error) throw r.error; return r; };

/** Thành phẩm = danh mục thành phẩm + mã thành phẩm mới chỉ có trong quy cách (vd. nhập từ Excel) */
export function dsThanhPham() {
  const ds = (S.cat.thanh_pham || []).map((t) => ({ ...t }));
  const co = new Set(ds.map((t) => t.ma));
  for (const q of S.cat.quy_cach_tp || []) {
    if (!q.ma_tp || co.has(q.ma_tp)) continue;
    co.add(q.ma_tp);
    ds.push({ id: `qc:${q.ma_tp}`, ma: q.ma_tp, ten: q.ten_tp || q.ma_tp, dvt: q.dvt_tp || '', hoat_dong: qcCua(q.ma_tp).some((x) => x.hoat_dong !== false), thu_tu: q.thu_tu || 0 });
  }
  return ds.sort((a, b) => (a.thu_tu ?? 0) - (b.thu_tu ?? 0) || String(a.ma).localeCompare(String(b.ma), 'vi', { numeric: true }));
}

/** Bán thành phẩm = hợp của danh mục bán thành phẩm và sản phẩm của các nhà máy (nối bằng MÃ) */
export function dsBanThanhPham(nm) {
  const m = new Map();
  for (const b of S.cat.ban_thanh_pham || []) m.set(b.ma, { id: b.ma, ma: b.ma, btp: b, sp: [] });
  for (const p of S.cat.san_pham) {
    if (!m.has(p.ma)) m.set(p.ma, { id: p.ma, ma: p.ma, btp: null, sp: [] });
    m.get(p.ma).sp.push(p);
  }
  const out = [...m.values()].map((x) => {
    const p = x.sp.find((s) => s.nha_may_id === (nm || S.nm)) || x.sp[0];
    return { ...x, ten: x.btp?.ten || p?.ten || x.ma, dvt: x.btp?.dvt || p?.dvt || '', loai_bao_bi: x.sp.find((s) => s.loai_bao_bi)?.loai_bao_bi || '',
      hoat_dong: x.btp?.hoat_dong !== false && (!x.sp.length || x.sp.some((s) => s.hoat_dong !== false)), thu_tu: x.btp?.thu_tu ?? p?.thu_tu ?? 0 };
  });
  // lọc theo nhà máy đang xem: giữ cả mã chưa gán nhà máy nào để còn tích được
  return out.filter((x) => !nm || !x.sp.length || x.sp.some((s) => s.nha_may_id === nm))
    .sort((a, b) => (a.thu_tu ?? 0) - (b.thu_tu ?? 0) || String(a.ma).localeCompare(String(b.ma), 'vi', { numeric: true }));
}

/** Có phiếu / báo cáo giao ca nào đang dùng mã này không. Không kiểm được thì coi như CÓ (để không xóa nhầm). */
async function dangDung(kieu, ma, spIds = []) {
  const k = JSON.stringify([{ [kieu]: ma }]);
  const hoi = [sb.from('phieu').select('id').contains('sl_dg', k).limit(1), sb.from('giao_ca').select('id').contains('nang_suat', k).limit(1), sb.from('giao_ca').select('id').contains('qc_lan2', k).limit(1)];
  if (spIds.length) hoi.push(sb.from('phieu').select('id').in('san_pham_id', spIds).limit(1));
  try { return (await Promise.all(hoi)).some((r) => r.error || (r.data || []).length); } catch { return true; }
}

// ================= THÀNH PHẨM + QUY CÁCH =================
export function cfgThanhPham(ctx) {
  const tom = (r) => {
    const ds = qcCua(r.ma);
    if (!ds.length) return '<span class="t-cap">Chưa khai</span>';
    const thung = ds.find((q) => q.sl_tp_thung > 0);
    return ds.map((q) => `${esc(`${so(q.sl_btp_tp) ?? ''} ${q.dvt_btp || ''} ${q.ten_btp || q.ma_btp || ''}`.replace(/\s+/g, ' ').trim())}${q.btp_chinh && ds.length > 1 ? ' ★' : ''}${q.hoat_dong === false ? ' <span class="t-cap">(ngưng)</span>' : ''}`).join('<br>')
      + (thung ? `<br><span class="t-cap">${esc(`${+thung.sl_tp_thung} ${r.dvt || ''} / 1 thùng`)}</span>` : '');
  };
  return {
    title: 'Thành phẩm (dùng chung)', table: 'thanh_pham', nmCol: true, rows: dsThanhPham(),
    cols: [['ma', 'Mã TP', 'mono'], ['ten', 'Tên thành phẩm'], ['dvt', 'ĐVT'], [tom, 'Quy cách đóng gói', 'html'], [(r) => yes(r.hoat_dong), 'Trạng thái', 'html']],
    filters: [{ key: 'btp', label: 'Bán thành phẩm', values: () => [...new Set((S.cat.quy_cach_tp || []).map((q) => q.ten_btp || q.ma_btp).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')).map((v) => ({ value: v, label: v })),
      match: (r, v) => qcCua(r.ma).some((q) => (q.ten_btp || q.ma_btp) === v) }, { key: 'dvt', label: 'ĐVT', get: (r) => r.dvt || 'Chưa có ĐVT' }],
    headerExtra: () => `<button class="nn-btn nn-btn-secondary nn-btn-md" data-qckt title="Tìm sản phẩm Đóng gói chưa hiện quy cách trên phiếu và quy cách ghi sai mã BTP">${icon('search', 18)}Kiểm tra quy cách</button>`,
    def: () => ({ ma: '', ten: '', dvt: '', hoat_dong: true, thu_tu: dsThanhPham().length + 1 }),
    sua: (row, refresh) => suaThanhPham(ctx, row, refresh),
    xoa: (row, refresh) => xoaThanhPham(ctx, row, refresh),
  };
}

function suaThanhPham(ctx, row, refresh) {
  const moi = !row.id;
  const v = { ma: row.ma, ten: row.ten, dvt: row.dvt || '', hoat_dong: row.hoat_dong !== false, thu_tu: row.thu_tu ?? 0 };
  const cu = moi ? [] : qcCua(row.ma);
  const dong = cu.map((q) => ({ id: q.id, ma_btp: q.ma_btp || '', sl: q.sl_btp_tp, chinh: !!q.btp_chinh, hd: q.hoat_dong !== false, thu_tu: q.thu_tu }));
  const dau = cu.find((q) => q.sl_tp_thung > 0) || cu[0] || {};
  const thung = { sl: dau.sl_tp_thung ?? null, ma: cu.find((q) => q.ma_thung)?.ma_thung || '' };
  const body = el('<div class="nn-stack" style="padding:0"><div class="form-grid" data-g></div><div class="t-h3">Quy cách đóng gói</div><div data-qc></div><div><button class="nn-btn nn-btn-secondary nn-btn-sm" data-them>＋ Thêm BTP</button></div><div class="form-grid" data-t></div><div data-hd></div></div>');
  const g = $('[data-g]', body);
  g.append(inputField({ label: 'Mã thành phẩm', value: v.ma, req: true, size: 'md', readonly: !moi, msg: moi ? '' : 'Không đổi mã sau khi đã tạo', onInput: (x) => { v.ma = x.trim(); } }),
    inputField({ label: 'Tên thành phẩm', value: v.ten, req: true, size: 'md', onInput: (x) => { v.ten = x.trim(); } }),
    inputField({ label: 'Đơn vị tính (ĐVT)', value: v.dvt, size: 'md', msg: 'VD: Ly, Hộp, Lốc, Chai', onInput: (x) => { v.dvt = x.trim(); } }),
    inputField({ label: 'Thứ tự', value: v.thu_tu, size: 'md', inputmode: 'numeric', onInput: (x) => { v.thu_tu = toNum(x) ?? 0; } }));
  const btp = dsBanThanhPham('');
  const opts = (cur) => {
    const o = btp.filter((b) => b.hoat_dong || b.ma === cur).map((b) => ({ value: b.ma, label: `${b.ten}${b.dvt ? ` (${b.dvt})` : ''}`, sub: b.ma }));
    if (cur && !o.some((x) => x.value === cur)) o.unshift({ value: cur, label: `${cur} (chưa có trong danh mục)`, sub: cur });
    return o;
  };
  const ve = () => {
    const box = $('[data-qc]', body);
    box.innerHTML = dong.length ? `<div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Bán thành phẩm (chọn theo tên)</th><th>Mã BTP</th><th>ĐVT</th><th class="num">Số BTP / 1 thành phẩm</th><th>BTP chính</th><th></th></tr></thead><tbody>
      ${dong.map((d, i) => `<tr><td data-c="${i}" style="min-width:240px"></td><td class="nn-mono">${esc(d.ma_btp || '—')}</td><td>${esc(btp.find((b) => b.ma === d.ma_btp)?.dvt || '')}</td>
        <td class="num"><input class="nn-input" style="width:90px;border:1px solid var(--line);border-radius:6px;padding:4px 8px" inputmode="decimal" data-sl="${i}" value="${esc(d.sl ?? '')}" aria-label="Số bán thành phẩm"></td>
        <td><input type="radio" name="btpchinh" data-chinh="${i}" ${d.chinh ? 'checked' : ''} style="width:20px;height:20px" aria-label="BTP chính">${d.hd ? '' : ' <span class="t-cap">ngưng</span>'}</td>
        <td><button class="nn-btn nn-btn-ghost nn-btn-sm" data-bo="${i}" aria-label="Bỏ dòng">${icon('trash', 14)}</button></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="t-cap">Chưa khai quy cách. Bấm "Thêm BTP" để khai (thành phẩm chưa có quy cách thì phiếu Đóng gói không chọn được).</div>';
    dong.forEach((d, i) => { const c = $(`[data-c="${i}"]`, box); if (c) c.append(comboField({ label: '', value: d.ma_btp, size: 'md', options: opts(d.ma_btp), onChange: (x) => { d.ma_btp = x || ''; ve(); } })); });
  };
  ve();
  body.addEventListener('click', (e) => {
    if (e.target.closest('[data-them]')) { dong.push({ ma_btp: '', sl: 1, chinh: !dong.length, hd: v.hoat_dong }); ve(); }
    const b = e.target.closest('[data-bo]'); if (b) { dong.splice(+b.dataset.bo, 1); ve(); }
  });
  body.addEventListener('input', (e) => { if (e.target.dataset.sl != null) dong[+e.target.dataset.sl].sl = toNum(e.target.value); });
  body.addEventListener('change', (e) => { if (e.target.dataset.chinh != null) dong.forEach((d, i) => { d.chinh = i === +e.target.dataset.chinh; }); });
  $('[data-t]', body).append(inputField({ label: 'Số thành phẩm / 1 thùng', value: thung.sl ?? '', size: 'md', inputmode: 'decimal', msg: 'Để trống nếu không đóng thùng', onInput: (x) => { thung.sl = toNum(x); } }),
    inputField({ label: 'Mã thùng (có thể để trống)', value: thung.ma, size: 'md', onInput: (x) => { thung.ma = x.trim(); } }));
  const hd = el(`<label class="nn-row" style="padding:0;gap:8px"><input type="checkbox" ${v.hoat_dong ? 'checked' : ''} style="width:22px;height:22px"> Đang dùng</label>`);
  $('input', hd).onchange = (e) => { v.hoat_dong = e.target.checked; };
  $('[data-hd]', body).append(hd);
  const ok = el(`<button class="nn-btn nn-btn-primary nn-btn-lg">${icon('pass', 18)}Lưu</button>`);
  const s = openSheet({ title: moi ? 'Thêm thành phẩm' : 'Sửa thành phẩm', body, foot: [ok], wide: true });
  ok.onclick = async () => {
    if (!v.ma || !v.ten) return toast('Nhập mã và tên thành phẩm', 'warning');
    if (moi && dsThanhPham().some((t) => t.ma === v.ma)) return toast(`Mã thành phẩm ${v.ma} đã có`, 'warning');
    if (dong.some((d) => !d.ma_btp)) return toast('Có dòng chưa chọn bán thành phẩm', 'warning');
    if (dong.some((d) => !(d.sl > 0))) return toast('Số bán thành phẩm phải lớn hơn 0', 'warning');
    if (new Set(dong.map((d) => d.ma_btp)).size !== dong.length) return toast('Mỗi bán thành phẩm chỉ khai 1 dòng', 'warning');
    if (dong.length && !dong.some((d) => d.chinh)) dong[0].chinh = true;
    ok.disabled = true;
    try {
      ok1(await sb.from('thanh_pham').upsert({ ma: v.ma, ten: v.ten, dvt: v.dvt || null, hoat_dong: v.hoat_dong, thu_tu: v.thu_tu }, { onConflict: 'ma' }));
      const bo = cu.filter((q) => !dong.some((d) => d.id === q.id)).map((q) => q.id);
      if (bo.length) ok1(await sb.from('quy_cach_tp').delete().in('id', bo));
      const doiHD = !moi && v.hoat_dong !== (row.hoat_dong !== false);
      let tt = Math.max(0, ...(S.cat.quy_cach_tp || []).map((q) => q.thu_tu || 0));
      for (const d of dong) {
        const b = btp.find((x) => x.ma === d.ma_btp), qcu = cu.find((q) => q.id === d.id);
        const ten_btp = b?.ten ?? qcu?.ten_btp ?? null, dvt_btp = b?.dvt || qcu?.dvt_btp || null;
        const rec = { ma_tp: v.ma, ten_tp: v.ten, dvt_tp: v.dvt || null, ma_btp: d.ma_btp, ten_btp, dvt_btp, sl_btp_tp: d.sl, btp_chinh: d.chinh,
          sl_tp_thung: thung.sl > 0 ? thung.sl : null, ma_thung: thung.ma || null, hoat_dong: moi || doiHD || !d.id ? v.hoat_dong : d.hd,
          quy_cach_dong: `${d.sl} ${dvt_btp || ''} / 1 ${v.dvt || ''}`.replace(/\s+/g, ' ').trim(), quy_cach_thung: thung.sl > 0 ? `${thung.sl} ${v.dvt || ''} / 1 thùng`.replace(/\s+/g, ' ').trim() : null };
        if (d.id) ok1(await sb.from('quy_cach_tp').update(rec).eq('id', d.id));
        else ok1(await sb.from('quy_cach_tp').insert({ ...rec, thu_tu: ++tt }));
      }
      await ctx.reload(); s.close(); toast('Đã lưu thành phẩm'); refresh();
    } catch (e) { ok.disabled = false; toast(errText(e), 'danger'); }
  };
}

async function xoaThanhPham(ctx, row, refresh) {
  if (!row) return;
  const n = qcCua(row.ma).length;
  try {
    if (can.adminTong() && !(await dangDung('ma_tp', row.ma))) {
      if (!(await confirmBox(`Xóa hẳn "${row.ten}" và ${n} dòng quy cách? Chưa có phiếu nào dùng. Không khôi phục được.`, { ok: 'Xóa hẳn', danger: true, title: 'Xóa thành phẩm' }))) return;
      ok1(await sb.from('quy_cach_tp').delete().eq('ma_tp', row.ma));
      ok1(await sb.from('thanh_pham').delete().eq('ma', row.ma));
      await ctx.reload(); toast(`Đã xóa "${row.ten}"`); refresh(); return;
    }
    if (!(await confirmBox(`"${row.ten}" đã có phiếu dùng (hoặc bạn không phải admin tổng) nên không xóa. Chuyển sang "Ngưng"? Phiếu và báo cáo cũ giữ nguyên.`, { ok: 'Chuyển Ngưng', title: 'Ngưng thành phẩm' }))) return;
    ok1(await sb.from('thanh_pham').upsert({ ma: row.ma, ten: row.ten, dvt: row.dvt || null, hoat_dong: false, thu_tu: row.thu_tu ?? 0 }, { onConflict: 'ma' }));
    ok1(await sb.from('quy_cach_tp').update({ hoat_dong: false }).eq('ma_tp', row.ma));
    await ctx.reload(); toast(`Đã chuyển "${row.ten}" sang Ngưng`); refresh();
  } catch (e) { toast(errText(e), 'danger'); }
}

// ================= BÁN THÀNH PHẨM + NHÀ MÁY =================
export function cfgBanThanhPham(ctx) {
  const nm = ctx.nm();
  const chip = (r) => (r.sp.length ? r.sp.map((p) => `<span class="chip"${p.hoat_dong === false ? ' style="opacity:.55"' : ''}>${esc(nmName(p.nha_may_id).replace(/^Nhà máy\s*/i, ''))}${p.hoat_dong === false ? ' (ngưng)' : ''}</span>`).join(' ') : '<span class="t-cap">Chưa gán</span>');
  return {
    title: 'Bán thành phẩm', table: 'ban_thanh_pham', nmCol: true, rows: dsBanThanhPham(nm),
    cols: [['ma', 'Mã BTP', 'mono'], ['ten', 'Tên bán thành phẩm'], ['dvt', 'ĐVT'], [(r) => BAO_BI[r.loai_bao_bi] || '—', 'Loại bao bì'], [chip, 'Nhà máy', 'html'],
      [(r) => { const n = (S.cat.quy_cach_tp || []).filter((q) => q.ma_btp === r.ma).length; return n ? `${n} quy cách` : '<span class="t-cap">Chưa có</span>'; }, 'Quy cách', 'html'], [(r) => yes(r.hoat_dong), 'Trạng thái', 'html']],
    filters: [{ key: 'nm', label: 'Nhà máy', values: () => S.cat.nha_may.map((n) => ({ value: n.id, label: n.ten })), match: (r, v) => r.sp.some((p) => p.nha_may_id === v) },
      { key: 'dvt', label: 'ĐVT', get: (r) => r.dvt || 'Chưa có ĐVT' }, { key: 'bb', label: 'Loại bao bì', get: (r) => BAO_BI[r.loai_bao_bi] || 'Chưa chọn' }],
    def: () => ({ ma: '', ten: '', dvt: '', loai_bao_bi: 'chai', hoat_dong: true, thu_tu: dsBanThanhPham('').length + 1, sp: [] }),
    sua: (row, refresh) => suaBanThanhPham(ctx, row, refresh),
    xoa: (row, refresh) => xoaBanThanhPham(ctx, row, refresh),
  };
}

function suaBanThanhPham(ctx, row, refresh) {
  const moi = !row.id;
  const v = { ma: row.ma, ten: row.ten, dvt: row.dvt || '', bb: row.loai_bao_bi || (moi ? 'chai' : ''), hoat_dong: row.hoat_dong !== false, thu_tu: row.thu_tu ?? 0 };
  const nms = S.cat.nha_may.filter((n) => can.adminTong() || n.id === S.nm);
  const spOf = (nmId) => S.cat.san_pham.find((p) => p.ma === row.ma && p.nha_may_id === nmId && !moi);
  const tick = new Set(moi ? [ctx.nm() || S.nm] : nms.filter((n) => { const p = spOf(n.id); return p && (p.hoat_dong !== false || !v.hoat_dong); }).map((n) => n.id));
  const body = el('<div class="nn-stack" style="padding:0"><div class="form-grid" data-g></div><div class="t-h3">Nhà máy làm sản phẩm này <span class="t-cap">(chọn 1 hoặc nhiều)</span></div><div class="nn-stack" style="padding:0;gap:6px" data-nm></div><div data-hd></div></div>');
  $('[data-g]', body).append(
    inputField({ label: 'Mã bán thành phẩm', value: v.ma, req: true, size: 'md', readonly: !moi, msg: moi ? 'Cũng là mã sản phẩm trên phiếu' : 'Không đổi mã sau khi đã tạo', onInput: (x) => { v.ma = x.trim(); } }),
    inputField({ label: 'Tên bán thành phẩm', value: v.ten, req: true, size: 'md', onInput: (x) => { v.ten = x.trim(); } }),
    inputField({ label: 'Đơn vị tính (ĐVT)', value: v.dvt, size: 'md', msg: 'VD: Gói, Hũ, Chai, Lon', onInput: (x) => { v.dvt = x.trim(); } }),
    selectField({ label: 'Loại bao bì', value: v.bb, size: 'md', msg: 'Lỗi QC đầu vào hiện cột và danh sách lỗi theo loại này', options: Object.entries(BAO_BI).map(([k, t]) => ({ value: k, label: t })), onChange: (x) => { v.bb = x; } }),
    inputField({ label: 'Thứ tự', value: v.thu_tu, size: 'md', inputmode: 'numeric', onInput: (x) => { v.thu_tu = toNum(x) ?? 0; } }));
  const veNm = () => {
    $('[data-nm]', body).innerHTML = nms.map((n) => {
      const p = spOf(n.id);
      const sl = p ? S.cat.day_chuyen_san_pham.filter((x) => x.san_pham_id === p.id).length + S.cat.may_san_pham.filter((x) => x.san_pham_id === p.id).length : 0;
      return `<div class="lc-row" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;gap:12px;justify-content:flex-start;flex-wrap:wrap">
        <label class="nn-row" style="padding:0;gap:8px"><input type="checkbox" data-nmid="${n.id}" ${tick.has(n.id) ? 'checked' : ''} style="width:22px;height:22px"> <b>${esc(n.ten)}</b></label>
        ${p ? `<button class="nn-btn nn-btn-secondary nn-btn-sm" data-may="${p.id}">Máy chạy</button><span class="t-cap">${sl ? `Đang khai: ${sl} dây chuyền / máy` : 'Chưa khai máy chạy (hiện ở mọi máy)'}${p.hoat_dong === false ? ' · đang Ngưng' : ''}</span>`
    : '<span class="t-cap">Chưa làm ở nhà máy này</span>'}</div>`;
    }).join('');
  };
  veNm();
  body.addEventListener('change', (e) => { const id = e.target.dataset.nmid; if (id) e.target.checked ? tick.add(id) : tick.delete(id); });
  body.addEventListener('click', (e) => { const b = e.target.closest('[data-may]'); if (b) ctx.mayChay(b.dataset.may, () => { veNm(); refresh(); }); });
  const hd = el(`<label class="nn-row" style="padding:0;gap:8px"><input type="checkbox" ${v.hoat_dong ? 'checked' : ''} style="width:22px;height:22px"> Đang dùng</label>`);
  $('input', hd).onchange = (e) => { v.hoat_dong = e.target.checked; };
  $('[data-hd]', body).append(hd);
  const ok = el(`<button class="nn-btn nn-btn-primary nn-btn-lg">${icon('pass', 18)}Lưu</button>`);
  const del = moi ? null : el(`<button class="nn-btn nn-btn-danger nn-btn-lg">${icon('trash', 18)}Xóa</button>`);
  const s = openSheet({ title: moi ? 'Thêm bán thành phẩm' : 'Sửa bán thành phẩm', body, foot: [del, ok].filter(Boolean), wide: true });
  if (del) del.onclick = () => xoaBanThanhPham(ctx, row, () => { s.close(); refresh(); });
  ok.onclick = async () => {
    if (!v.ma || !v.ten) return toast('Nhập mã và tên bán thành phẩm', 'warning');
    if (moi && dsBanThanhPham('').some((x) => x.ma === v.ma)) return toast(`Mã ${v.ma} đã có — bấm Sửa ở dòng đó`, 'warning');
    ok.disabled = true;
    try {
      ok1(await sb.from('ban_thanh_pham').upsert({ ma: v.ma, ten: v.ten, dvt: v.dvt || null, hoat_dong: v.hoat_dong, thu_tu: v.thu_tu }, { onConflict: 'ma' }));
      for (const n of nms) {
        const p = spOf(n.id);
        if (tick.has(n.id)) {
          const rec = { ten: v.ten, dvt: v.dvt || null, loai_bao_bi: v.bb || null, hoat_dong: v.hoat_dong, thu_tu: v.thu_tu };
          if (p) ok1(await sb.from('san_pham').update(rec).eq('id', p.id));
          else ok1(await sb.from('san_pham').insert({ ...rec, nha_may_id: n.id, ma: v.ma }));
        } else if (p && p.hoat_dong !== false) ok1(await sb.from('san_pham').update({ hoat_dong: false }).eq('id', p.id));   // bỏ tích = Ngưng, không xóa
      }
      ok1(await sb.from('quy_cach_tp').update({ ten_btp: v.ten, dvt_btp: v.dvt || null }).eq('ma_btp', v.ma));
      await ctx.reload(); s.close(); toast('Đã lưu bán thành phẩm'); refresh();
    } catch (e) { ok.disabled = false; toast(errText(e), 'danger'); }
  };
}

async function xoaBanThanhPham(ctx, row, refresh) {
  if (!row) return;
  const sp = S.cat.san_pham.filter((p) => p.ma === row.ma), nqc = (S.cat.quy_cach_tp || []).filter((q) => q.ma_btp === row.ma).length;
  try {
    if (can.adminTong() && !nqc && !(await dangDung('ma_sp', row.ma, sp.map((p) => p.id)))) {
      if (!(await confirmBox(`Xóa hẳn "${row.ten}"? Chưa có phiếu hay quy cách nào dùng. Lỗi sản phẩm, tốc độ, máy chạy của mã này bị xóa theo. Không khôi phục được.`, { ok: 'Xóa hẳn', danger: true, title: 'Xóa bán thành phẩm' }))) return;
      if (sp.length) ok1(await sb.from('san_pham').delete().in('id', sp.map((p) => p.id)));
      ok1(await sb.from('ban_thanh_pham').delete().eq('ma', row.ma));
      await ctx.reload(); toast(`Đã xóa "${row.ten}"`); refresh(); return;
    }
    const lydo = nqc ? `đang nằm trong ${nqc} quy cách` : can.adminTong() ? 'đã có phiếu dùng' : 'bạn không phải admin tổng';
    if (!(await confirmBox(`Không xóa "${row.ten}" vì ${lydo}. Chuyển sang "Ngưng" ở ${can.adminTong() ? 'mọi nhà máy' : 'nhà máy của bạn'}? Phiếu và báo cáo cũ giữ nguyên.`, { ok: 'Chuyển Ngưng', title: 'Ngưng bán thành phẩm' }))) return;
    const ids = sp.filter((p) => can.adminTong() || p.nha_may_id === S.nm).map((p) => p.id);
    if (ids.length) ok1(await sb.from('san_pham').update({ hoat_dong: false }).in('id', ids));
    if (can.adminTong()) ok1(await sb.from('ban_thanh_pham').upsert({ ma: row.ma, ten: row.ten, dvt: row.dvt || null, hoat_dong: false, thu_tu: row.thu_tu ?? 0 }, { onConflict: 'ma' }));
    await ctx.reload(); toast(`Đã chuyển "${row.ten}" sang Ngưng`); refresh();
  } catch (e) { toast(errText(e), 'danger'); }
}
