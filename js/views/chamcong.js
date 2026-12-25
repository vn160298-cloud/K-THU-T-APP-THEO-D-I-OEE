// v1.43 — BẢNG CHẤM CÔNG: công và giờ tăng ca từng kíp / từng người, lấy từ Báo cáo giao ca ĐÃ GỬI (mục 3. Con người).
// Công (ngày thường): người trong danh sách kíp của báo cáo = 1; vắng cả ngày 0; nửa buổi 0,5; nghỉ theo giờ trừ số giờ / giờ ca.
// Ngày nghỉ (Chủ nhật / lễ): không tính công, giờ đi làm là tăng ca. Hệ số tăng ca: thường 1,5 · Chủ nhật 2 · lễ 3 (chưa tính hệ số đêm).
import { S, sb, cat, errText } from '../api.js';
import { esc, icon, fmtGio, fmtDate, today, addDays, monthStart, monthEnd, minutesBetween, hm, isLoiKhac, loaiNgayNghi, xlsxSheet } from '../lib.js';
import { el, $, toast, dateField, selectField, segmented } from '../ui.js';

export const HE_SO = { '': 1.5, cn: 2, le: 3 };
const LOAI = { '': 'Ngày thường', cn: 'Chủ nhật', le: 'Ngày lễ' };
const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const thu = (d) => THU[new Date(`${d}T00:00:00`).getDay()];
const tach = (ns) => { const t = String(ns || '').trim(), i = t.lastIndexOf(' - '); return i > 0 ? { ten: t.slice(0, i).trim(), ma: t.slice(i + 3).trim() } : { ten: t, ma: '' }; };
const tenNS = (n) => (n.ma_nv ? `${n.ho_ten} - ${n.ma_nv}` : n.ho_ten);
const so = (v) => fmtGio(Math.round((+v || 0) * 100) / 100);
const tong = (ds, f) => ds.reduce((a, x) => a + (+f(x) || 0), 0);

/** Gộp các báo cáo giao ca đã gửi thành công của từng người theo ngày. Trả { nguoi: [...], ngayNghi: Map(ngày -> 'cn'|'le') } */
export function tinhCong(gcs, roster, caById) {
  const nguoi = new Map(), ngayNghi = new Map();
  const lay = (ns) => {
    const x = tach(ns), k = (x.ma || x.ten).toLowerCase();
    if (nguoi.has(k)) return nguoi.get(k);
    const trung = [...nguoi.values()].find((y) => y.ten.toLowerCase() === x.ten.toLowerCase() && (!x.ma || !y.ma));
    if (trung) { if (!trung.ma) trung.ma = x.ma; return trung; }
    const n = { ...x, k, kip_id: null, ngay: new Map() }; nguoi.set(k, n); return n;
  };
  const o = (n, d) => { if (!n.ngay.has(d)) n.ngay.set(d, { cong: null, vang: '', gioNghi: 0, lyDoVang: '', tc: [] }); return n.ngay.get(d); };
  // báo cáo Kỹ thuật không có mục Con người -> bỏ qua
  const ds = gcs.filter((g) => { const c = g.con_nguoi || {}; return c.co_mat != null || (c.tang_ca || []).length || (c.vang_ds || []).length; })
    .sort((a, b) => a.ngay.localeCompare(b.ngay));
  for (const g of ds) {
    const cn = g.con_nguoi, loai = loaiNgayNghi(g.ngay, cn), ca = caById[g.ca_id];
    const gioCa = ca ? Math.max(0.5, (minutesBetween(hm(ca.gio_bd), hm(ca.gio_kt)) - (+ca.nghi_phut || 0)) / 60) : 8;
    if (loai && ngayNghi.get(g.ngay) !== 'le') ngayNghi.set(g.ngay, loai);
    if (!loai) {
      // danh sách kíp chụp lúc gửi (từ bản 1.43); báo cáo cũ hơn lấy Nhân sự theo ca hiện tại
      const kip = cn.ds_kip || roster.filter((r) => g.kip_id && r.kip_id === g.kip_id).map(tenNS);
      for (const ns of kip) { const n = lay(ns); n.kip_id = g.kip_id; const c = o(n, g.ngay); if (c.cong == null) c.cong = 1; }
      for (const r of cn.vang_ds || []) {
        if (!r.ns) continue;
        const n = lay(r.ns); n.kip_id ||= g.kip_id; const c = o(n, g.ngay);
        const gio = r.loai === 'gio' ? +r.so_gio || 0 : 0;
        const cong = r.loai === 'ca_ngay' ? 0 : r.loai === 'nua_buoi' ? 0.5 : Math.max(0, 1 - gio / gioCa);
        if (c.cong == null || cong < c.cong) Object.assign(c, { cong, vang: r.loai, gioNghi: gio, lyDoVang: r.ly_do || '' });
      }
    }
    for (const r of cn.tang_ca || []) {
      if (!r.ns) continue;
      const n = lay(r.ns); n.kip_id ||= g.kip_id;
      o(n, g.ngay).tc.push({ gio: +r.gio || 0, loai, ly_do: isLoiKhac(r.ly_do) && r.ghi_chu ? r.ghi_chu : r.ly_do || '', ghi_chu: r.ghi_chu || '' });
    }
  }
  for (const n of nguoi.values()) {
    const t = { cong: 0, nghiNgay: 0, nuaBuoi: 0, gioNghi: 0, th: 0, cn: 0, le: 0, qd: 0 };
    for (const c of n.ngay.values()) {
      t.cong += c.cong || 0; t.gioNghi += c.gioNghi;
      if (c.vang === 'ca_ngay') t.nghiNgay++; else if (c.vang === 'nua_buoi') t.nuaBuoi++;
      for (const x of c.tc) { t[x.loai || 'th'] += x.gio; t.qd += x.gio * HE_SO[x.loai]; }
    }
    t.cong = Math.round(t.cong * 100) / 100;
    n.tong = t;
  }
  return { nguoi: [...nguoi.values()], ngayNghi };
}

/** Ký hiệu 1 ô ngày: { chu, phu, cls } */
function o1Ngay(c, loaiNgay) {
  if (!c) return { chu: '', phu: '', cls: '' };
  const gio = tong(c.tc, (x) => x.gio);
  if (loaiNgay) return { chu: gio ? so(gio) : '', phu: '', cls: gio ? 'tc' : '' };
  const chu = c.vang === 'ca_ngay' ? 'P' : c.vang === 'nua_buoi' ? '½' : c.cong == null ? '' : '✓';
  const phu = [c.vang === 'gio' && c.gioNghi ? `−${so(c.gioNghi)}h` : '', gio ? `+${so(gio)}` : ''].filter(Boolean).join(' ');
  return { chu, phu, cls: c.vang === 'ca_ngay' || c.vang === 'nua_buoi' ? 'vg' : '' };
}

const CSS = `<style>
.cc-wrap{overflow:auto;max-height:70vh;border:1px solid var(--line);border-radius:8px}
.cc{border-collapse:separate;border-spacing:0;font-size:12.5px;width:100%}
.cc th,.cc td{border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:4px 3px;text-align:center;min-width:26px;background:#fff}
.cc thead th{position:sticky;top:0;background:#f3f1ec;z-index:2}
.cc th small{display:block;font-weight:400;font-size:10px;color:#6b7280}
.cc .cn{background:#fdeadb}.cc .le{background:#fbd9d9}
.cc .ten{position:sticky;left:0;z-index:1;text-align:left;min-width:130px;max-width:170px;padding-left:6px;font-weight:700}
.cc thead .ten{z-index:3}
.cc .ten small{display:block;font-weight:400;color:#6b7280;font-size:10.5px}
.cc td.vg{background:#fde2e2;color:#9b1c1c;font-weight:700}
.cc td.tc{font-weight:700;color:#a8440c}
.cc td b{display:block;color:#a8440c;font-size:11px;white-space:nowrap}
.cc .n{text-align:right;padding-right:6px;min-width:46px;white-space:nowrap}
.cc .trai{text-align:left;padding-left:8px}
.cc tr.nhom td{background:#eef2f7;text-align:left;font-weight:800;padding:5px 8px}
.cc tr.cong td{background:#f3f1ec;font-weight:800}
.cc tbody tr[data-nguoi]{cursor:pointer}
.cc-loc{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end}
.cc-loc>.nn-field{min-width:150px;margin:0}
@media (max-width:600px){.cc-loc>.nn-field{flex:1 1 120px;min-width:0}}
.cc-o{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:14px 0}
.cc-o>div{padding:10px 14px;background:#fff;border:1px solid var(--line);border-radius:12px}
</style>`;

let st = null;   // giữ bộ lọc khi rời trang rồi quay lại

export async function render(main) {
  const vai = S.profile?.vai_tro;
  if (!['admin', 'quan_ly', 'ke_toan', 'to_truong', 'to_pho'].includes(vai)) { main.innerHTML = '<div class="empty">Tài khoản này không xem được Bảng chấm công</div>'; return; }
  const toTruong = vai === 'to_truong' || vai === 'to_pho';
  const kipToi = toTruong ? cat.kipCuaToi() : null;   // D4: tổ trưởng / tổ phó chỉ xem kíp mình
  if (toTruong && !kipToi) {
    main.innerHTML = `<div class="page-head"><div><div class="t-page">Bảng chấm công</div></div></div>
      <div class="nn-alert nn-alert-warning"><span class="nn-alert-icon nn-tone-warning">${icon('warn', 20)}</span><div class="nn-alert-body"><div class="nn-alert-title">Tài khoản chưa gắn kíp</div>
      <div class="nn-alert-text">Nhờ Admin gắn kíp cho tài khoản của bạn ở Danh mục → Nhân sự (tài khoản) → ô Kíp.</div></div></div>`;
    return;
  }
  const t = today();
  if (!st || st.nm !== S.nm || st.user !== S.profile.id) st = { nm: S.nm, user: S.profile.id, from: monthStart(t), to: monthEnd(t), bp: '', kip: '', nguoi: '', xem: 'kip' };
  if (toTruong) Object.assign(st, { kip: kipToi.id, bp: '' });

  main.innerHTML = `${CSS}<div class="page-head"><div><div class="t-page">Bảng chấm công</div>
      <div class="muted">${esc(cat.name('nha_may', S.nm))} · lấy từ Báo cáo giao ca đã gửi — ngày chưa gửi báo cáo thì để trống</div></div></div>
    <section class="card section"><div class="cc-loc" data-loc></div></section>
    <div data-kq><div class="empty">Đang tải…</div></div>`;
  const loc = $('[data-loc]', main), kq = $('[data-kq]', main);
  let gcs = [], kq0 = null;

  const ngayDs = () => { const out = []; for (let x = st.from; x <= st.to && out.length < 62; x = addDays(x, 1)) out.push(x); return out; };
  const kipTen = (id) => (id ? cat.name('kip', id) || '—' : 'Chưa chọn kíp');
  const tinh = () => {
    const roster = (S.cat.nhan_su_ca || []).filter((n) => n.hoat_dong !== false && n.nha_may_id === S.nm);
    kq0 = tinhCong(gcs.filter((g) => (!st.kip || g.kip_id === st.kip) && (!st.bp || g.bo_phan_id === st.bp)), roster, S.cat.byId.ca);
    kq0.nguoi.sort((a, b) => kipTen(a.kip_id).localeCompare(kipTen(b.kip_id), 'vi') || a.ten.localeCompare(b.ten, 'vi'));
    if (st.nguoi && !kq0.nguoi.some((n) => n.k === st.nguoi)) st.nguoi = '';
  };
  const chon = () => (st.nguoi ? kq0.nguoi.filter((n) => n.k === st.nguoi) : kq0.nguoi);

  async function tai() {
    if (st.to < st.from) { kq.innerHTML = '<div class="empty">“Đến ngày” phải sau “Từ ngày”</div>'; return; }
    if (ngayDs().at(-1) !== st.to) { kq.innerHTML = '<div class="empty">Chọn tối đa 62 ngày</div>'; return; }
    kq.innerHTML = '<div class="empty">Đang tải…</div>';
    const ds = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await sb.from('giao_ca').select('id, ngay, ca_id, kip_id, bo_phan_id, trang_thai, con_nguoi')
        .eq('nha_may_id', S.nm).neq('trang_thai', 'nhap').gte('ngay', st.from).lte('ngay', st.to).order('ngay').order('id').range(i, i + 999);
      if (error) { kq.innerHTML = `<div class="empty">${esc(errText(error))}</div>`; return; }
      ds.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    gcs = ds; ve();
  }

  function veLoc() {
    loc.innerHTML = '';
    loc.append(
      dateField({ label: 'Từ ngày', value: st.from, onChange: (v) => { st.from = v; tai(); } }),
      dateField({ label: 'Đến ngày', value: st.to, onChange: (v) => { st.to = v; tai(); } }),
    );
    if (!toTruong) {
      const kips = cat.kip().filter((k) => !st.bp || S.cat.byId.ca[k.ca_id]?.bo_phan_id === st.bp || !S.cat.byId.ca[k.ca_id]?.bo_phan_id);
      loc.append(
        selectField({ label: 'Bộ phận', value: st.bp, placeholder: 'Tất cả', options: cat.boPhan().map((b) => ({ value: b.id, label: b.ten })), onChange: (v) => { st.bp = v; st.kip = ''; ve(); } }),
        selectField({ label: 'Kíp', value: st.kip, placeholder: 'Tất cả', options: kips.map((k) => ({ value: k.id, label: k.ten })), onChange: (v) => { st.kip = v; ve(); } }),
      );
    } else loc.append(el(`<div class="nn-field"><span class="nn-label">Kíp</span><span class="chip dept" style="height:40px">${esc(kipToi.ten)}</span></div>`));
    loc.append(selectField({ label: 'Người', value: st.nguoi, placeholder: 'Tất cả', options: kq0.nguoi.map((n) => ({ value: n.k, label: n.ma ? `${n.ten} - ${n.ma}` : n.ten })), onChange: (v) => { st.nguoi = v; if (v) st.xem = 'nguoi'; ve(); } }));
    loc.append(segmented([{ value: 'kip', label: 'Theo kíp' }, { value: 'nguoi', label: 'Theo người' }], st.xem, (v) => { st.xem = v; ve(); }));
    const b = el(`<button class="nn-btn nn-btn-secondary nn-btn-lg" data-xuat style="margin-left:auto">${icon('download', 18)}Xuất Excel</button>`);
    b.onclick = xuat;
    loc.append(b);
  }

  function veTheoKip() {
    const days = ngayDs(), ds = chon(), nghi = (x) => kq0.ngayNghi.get(x) || (thu(x) === 'CN' ? 'cn' : '');
    const dau = days.map((x) => `<th class="${nghi(x)}">${+x.slice(8)}<small>${thu(x)}</small></th>`).join('');
    let truoc, hang = '';
    for (const n of ds) {
      if (n.kip_id !== truoc) { truoc = n.kip_id; hang += `<tr class="nhom"><td colspan="${days.length + 6}">${esc(kipTen(n.kip_id))}</td></tr>`; }
      hang += `<tr data-nguoi="${esc(n.k)}"><td class="ten">${esc(n.ten)}<small>${esc(n.ma)}</small></td>${days.map((x) => {
        const c = n.ngay.get(x), m = o1Ngay(c, kq0.ngayNghi.get(x));
        return `<td class="${nghi(x)} ${m.cls}">${m.chu}${m.phu ? `<b>${m.phu}</b>` : ''}</td>`;
      }).join('')}<td class="n">${so(n.tong.cong)}</td><td class="n">${so(n.tong.th)}</td><td class="n">${so(n.tong.cn)}</td><td class="n">${so(n.tong.le)}</td><td class="n"><strong>${so(n.tong.qd)}</strong></td></tr>`;
    }
    const c = (k) => so(tong(ds, (n) => n.tong[k]));
    return `<div class="cc-wrap"><table class="cc"><thead><tr><th class="ten">Họ tên</th>${dau}<th class="n">Công</th><th class="n">TC thường</th><th class="n">TC CN</th><th class="n">TC lễ</th><th class="n">Quy đổi</th></tr></thead>
      <tbody>${hang}<tr class="cong"><td class="ten">Cộng</td><td colspan="${days.length}"></td><td class="n">${c('cong')}</td><td class="n">${c('th')}</td><td class="n">${c('cn')}</td><td class="n">${c('le')}</td><td class="n">${c('qd')}</td></tr></tbody></table></div>
      <p class="t-cap" style="margin-top:8px">✓ đi làm · ½ nghỉ nửa buổi · P nghỉ cả ngày · −1h nghỉ theo giờ · +2 giờ tăng ca · cột cam = Chủ nhật, đỏ = ngày lễ (số trong ô là giờ tăng ca). Bấm vào tên để xem chi tiết.</p>`;
  }

  const chiTiet = (ds) => ds.flatMap((n) => [...n.ngay].flatMap(([ngay, c]) => c.tc.map((x) => ({ n, ngay, ...x, qd: x.gio * HE_SO[x.loai] })))).sort((a, b) => a.ngay.localeCompare(b.ngay) || a.n.ten.localeCompare(b.n.ten, 'vi'));
  const nghiDs = (n) => [...n.ngay].filter(([, c]) => c.vang).sort((a, b) => a[0].localeCompare(b[0])).map(([ngay, c]) => `${fmtDate(ngay)}: ${c.vang === 'ca_ngay' ? 'cả ngày' : c.vang === 'nua_buoi' ? 'nửa buổi' : `${so(c.gioNghi)} giờ`}${c.lyDoVang ? ` (${c.lyDoVang})` : ''}`);

  function veTheoNguoi() {
    if (!st.nguoi) {
      return `<div class="cc-wrap"><table class="cc"><thead><tr><th class="ten">Họ tên</th><th class="trai">Kíp</th><th class="n">Công</th><th class="n">Ngày nghỉ</th><th class="n">Giờ nghỉ</th><th class="n">TC thường ×1,5</th><th class="n">TC CN ×2</th><th class="n">TC lễ ×3</th><th class="n">Giờ quy đổi</th></tr></thead><tbody>
        ${kq0.nguoi.map((n) => `<tr data-nguoi="${esc(n.k)}"><td class="ten">${esc(n.ten)}<small>${esc(n.ma)}</small></td><td class="trai">${esc(kipTen(n.kip_id))}</td><td class="n">${so(n.tong.cong)}</td><td class="n">${so(n.tong.nghiNgay + n.tong.nuaBuoi / 2)}</td><td class="n">${so(n.tong.gioNghi)}</td><td class="n">${so(n.tong.th)}</td><td class="n">${so(n.tong.cn)}</td><td class="n">${so(n.tong.le)}</td><td class="n"><strong>${so(n.tong.qd)}</strong></td></tr>`).join('')}</tbody></table></div>
        <p class="t-cap" style="margin-top:8px">Bấm vào một người để xem từng lần tăng ca và lý do.</p>`;
    }
    const n = chon()[0], ct = chiTiet([n]), nghi = nghiDs(n);
    return `<div class="t-h3" style="margin:0 0 8px">${esc(n.ten)}${n.ma ? ` · ${esc(n.ma)}` : ''} · ${esc(kipTen(n.kip_id))} — công ${so(n.tong.cong)}</div>
      <div class="cc-wrap"><table class="cc"><thead><tr><th class="trai">Ngày</th><th class="trai">Thứ</th><th class="trai">Loại ngày</th><th class="n">Giờ tăng ca</th><th class="n">Hệ số</th><th class="n">Giờ quy đổi</th><th class="trai">Lý do tăng ca</th></tr></thead><tbody>
      ${ct.map((x) => `<tr><td class="trai ${x.loai}">${fmtDate(x.ngay)}</td><td class="trai ${x.loai}">${thu(x.ngay)}</td><td class="trai ${x.loai}">${LOAI[x.loai]}</td><td class="n ${x.loai}">${so(x.gio)}</td><td class="n ${x.loai}">×${so(HE_SO[x.loai])}</td><td class="n ${x.loai}"><strong>${so(x.qd)}</strong></td><td class="trai ${x.loai}">${esc(x.ly_do)}</td></tr>`).join('') || '<tr><td colspan="7">Không có tăng ca trong kỳ</td></tr>'}
      <tr class="cong"><td class="trai" colspan="3">Cộng</td><td class="n">${so(tong(ct, (x) => x.gio))}</td><td></td><td class="n">${so(tong(ct, (x) => x.qd))}</td><td></td></tr></tbody></table></div>
      <p class="t-cap" style="margin-top:8px"><b>Ngày nghỉ:</b> ${nghi.length ? nghi.map(esc).join(' · ') : 'không có'}</p>`;
  }

  function ve() {
    tinh(); veLoc();
    const ds = chon();
    if (!kq0.nguoi.length) { kq.innerHTML = '<div class="empty">Chưa có báo cáo giao ca đã gửi trong khoảng này</div>'; return; }
    const c = (k) => so(tong(ds, (n) => n.tong[k]));
    kq.innerHTML = `<div class="cc-o">${[['Số người', ds.length], ['Tăng ca ngày thường (×1,5)', `${c('th')} giờ`], ['Tăng ca Chủ nhật (×2)', `${c('cn')} giờ`], ['Tăng ca ngày lễ (×3)', `${c('le')} giờ`], ['Giờ tăng ca quy đổi', `${c('qd')} giờ`]]
      .map(([l, v]) => `<div><div class="t-cap">${l}</div><div class="t-h2">${v}</div></div>`).join('')}</div>
      <section class="card section">${st.xem === 'kip' ? veTheoKip() : veTheoNguoi()}</section>`;
  }

  function xuat() {
    if (!window.XLSX) return toast('Chưa tải được thư viện Excel — kiểm tra mạng', 'danger');
    const ds = chon(), days = ngayDs();
    if (!ds.length) return toast('Không có dữ liệu để xuất', 'warning');
    const wb = XLSX.utils.book_new();
    const them = (ten, rows, cotNgay) => {
      const ws = xlsxSheet(rows.length ? rows : [{ 'Ghi chú': 'Không có dữ liệu' }]);
      ws['!cols'] = Object.keys(rows[0] || { 'Ghi chú': '' }).map((k) => ({ wch: /^\d\d\/\d\d /.test(k) ? 7 : k === 'Họ tên' ? 26 : k.startsWith('Lý do') ? 34 : Math.max(10, k.length + 2) }));
      if (cotNgay != null) for (let r = 1; r <= rows.length; r++) { const o = ws[XLSX.utils.encode_cell({ r, c: cotNgay })]; if (o && o.t === 'n') o.z = 'dd/mm/yyyy'; }
      XLSX.utils.book_append_sheet(wb, ws, ten);
    };
    const serial = (x) => (Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000;
    const goc = (n) => ({ 'Mã NV': n.ma, 'Họ tên': n.ten, 'Kíp': kipTen(n.kip_id) });
    them('Tổng hợp', ds.map((n) => ({ ...goc(n), 'Công': n.tong.cong, 'Nghỉ cả ngày': n.tong.nghiNgay, 'Nghỉ nửa buổi': n.tong.nuaBuoi, 'Giờ nghỉ': n.tong.gioNghi,
      'TC ngày thường (giờ)': n.tong.th, 'TC Chủ nhật (giờ)': n.tong.cn, 'TC ngày lễ (giờ)': n.tong.le, 'Giờ tăng ca quy đổi': n.tong.qd })));
    them('Bảng công', ds.map((n) => ({ ...goc(n), ...Object.fromEntries(days.map((x) => { const m = o1Ngay(n.ngay.get(x), kq0.ngayNghi.get(x)); return [`${x.slice(8)}/${x.slice(5, 7)} ${thu(x)}`, [m.chu, m.phu].filter(Boolean).join(' ')]; })),
      'Công': n.tong.cong, 'Giờ tăng ca quy đổi': n.tong.qd })));
    them('Chi tiết tăng ca', chiTiet(ds).map((x) => ({ 'Ngày': serial(x.ngay), 'Thứ': thu(x.ngay), 'Loại ngày': LOAI[x.loai], 'Mã NV': x.n.ma, 'Họ tên': x.n.ten, 'Kíp': kipTen(x.n.kip_id),
      'Giờ tăng ca': x.gio, 'Hệ số': HE_SO[x.loai], 'Giờ quy đổi': x.qd, 'Lý do tăng ca': x.ly_do, 'Ghi chú': x.ghi_chu })), 0);
    XLSX.writeFile(wb, `ChamCong_${st.from}_${st.to}.xlsx`);
  }

  kq.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-nguoi]'); if (!tr) return;
    st.nguoi = tr.dataset.nguoi; st.xem = 'nguoi'; ve();
  });
  await tai();
}
