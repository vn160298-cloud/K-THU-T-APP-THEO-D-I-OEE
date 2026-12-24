// v1.38 — TỔNG QUAN SẢN XUẤT: thanh lọc chung + 10 ô (views/tq_hop.js), mỗi ô lọc riêng được; xuất PDF / Excel theo ô.
// Tải 1 lần khoảng ngày rộng đủ cho mọi ô rồi lọc trong trình duyệt. Kế toán: chỉ Con người + Sản lượng như trước (tq_ngay.js).
import { S, sb, cat, can, errText } from '../api.js';
import { loadCalc } from '../data.js';
import { esc, icon, today, addDays, fmtDate, fmtDateTime, xlsxSheet } from '../lib.js';
import { el, $, toast, openSheet, selectField, inputField } from '../ui.js';
import { offlineNote } from './today.js';
import { ganTongQuanNgay } from './tq_ngay.js';
import { KHOANG, khoang, kyTruoc } from './tq_tinh.js';
import { CAC_O } from './tq_hop.js';

const TEN_LOC = { ngay: 'Ngày', nm: 'Nhà máy', kv: 'Khu vực', bp: 'Bộ phận', muc: 'Dây chuyền / máy', sp: 'Sản phẩm', kip: 'Kíp', nguoi: 'Người', tt: 'Tình trạng', nguoiXL: 'Người xử lý' };
const LY_DO = ['Không có đơn hàng', 'Bảo trì', 'Nghỉ bù', 'Khác'];

export async function render(main, { q = {} } = {}) {
  if (can.keToan()) {
    main.innerHTML = '<div class="page-head"><div><div class="t-page">Tổng quan</div><div class="muted">Con người (chấm công, tăng ca) · Sản lượng Sản xuất / Đóng gói</div></div></div><div data-ngay></div>';
    const kt = ganTongQuanNgay(main.querySelector('[data-ngay]'), { nm: S.nm, gioiHan: true });
    return () => kt.destroy();
  }
  const tong = can.adminTong();
  const chungMacDinh = () => ({ ngay: '7d', from: '', to: '', nm: tong ? '' : S.nm, kv: '', bp: '', muc: '', sp: '' });
  let chung = chungMacDinh();
  const rieng = {}, chonO = {};   // theo số ô: bộ lọc riêng, lựa chọn trong ô
  if (q.d) { const mot = { ngay: 'tuchon', from: q.d, to: q.d }; Object.assign(chung, mot); rieng[1] = { ...mot }; }   // bấm 1 ngày ở Lịch tháng
  const kho = { rows: [], gcs: [], gcNhap: [], loi: [], lich: [], khongChay: [], thieuSql: false, homNay: today(), tu: '', nm: null };
  const ketQua = {};
  let gen = 0, song = true;

  // ---------------- bộ lọc ----------------
  const locCua = (o) => {
    const f = { ...chung, kip: '', nguoi: '', tt: 'chua', nguoiXL: '', ...o.macDinh, ...rieng[o.so] };
    if (o.so === 1) { f.nm = f.nm || S.nm || S.cat.nha_may[0]?.id; f.kip = kipCua(f); }
    return f;
  };
  const kyCua = (f) => khoang(f.ngay === 'mo' ? '7d' : f.ngay, f.from, f.to);
  const kipDs = (nm) => cat.kip(nm);
  function kipCua(f) {
    const ds = kipDs(f.nm), co = (id) => ds.some((x) => x.id === id);
    if (f.kip && co(f.kip)) return f.kip;
    if (co(S.profile?.kip_id)) return S.profile.kip_id;
    const moi = [...kho.gcs].filter((g) => g.nha_may_id === f.nm && co(g.kip_id)).sort((a, b) => b.ngay.localeCompare(a.ngay) || String(b.luc_giao || '').localeCompare(String(a.luc_giao || '')))[0];
    return moi?.kip_id || ds[0]?.id || '';
  }
  const inNm = (nm) => (r) => !nm || r.nha_may_id === nm;
  const hauTo = (nm, r) => (!nm && S.cat.nha_may.length > 1 ? ` · ${S.cat.byId.nha_may[r.nha_may_id]?.ten || ''}` : '');
  function luaChon(key, f) {
    if (key === 'ngay') return KHOANG.map(([v, t]) => ({ value: v, label: t }));
    if (key === 'nm') return S.cat.nha_may.filter((n) => tong || n.id === S.nm).map((n) => ({ value: n.id, label: n.ten }));
    if (key === 'kv') return S.cat.khu_vuc.filter((x) => x.hoat_dong && inNm(f.nm)(x)).map((x) => ({ value: x.id, label: x.ten + hauTo(f.nm, x) }));
    if (key === 'bp') return S.cat.bo_phan.filter((x) => x.hoat_dong && inNm(f.nm)(x)).map((x) => ({ value: x.id, label: x.ten + hauTo(f.nm, x) }));
    if (key === 'muc') return [...S.cat.day_chuyen.filter((l) => l.hoat_dong && inNm(f.nm)(l)).map((l) => ({ value: `dc:${l.id}`, label: cat.lineLabel(l) + hauTo(f.nm, l) })),
      ...S.cat.may.filter((m) => m.hoat_dong && inNm(f.nm)(m)).map((m) => ({ value: `m:${m.id}`, label: `${m.ma} · ${m.ten}${hauTo(f.nm, m)}` }))];
    if (key === 'sp') { const m = new Map(); for (const p of S.cat.san_pham) if (p.hoat_dong && inNm(f.nm)(p) && !m.has(p.ma)) m.set(p.ma, p.ten); return [...m].map(([value, label]) => ({ value, label })); }
    if (key === 'kip') return kipDs(f.nm).map((x) => { const c = S.cat.byId.ca[x.ca_id]; return { value: x.id, label: `${x.ten}${c?.bo_phan_id ? ` · ${cat.name('bo_phan', c.bo_phan_id)}` : ''}` }; });
    if (key === 'nguoi') return (S.cat.nhan_su_ca || []).filter((n) => n.kip_id === f.kip && n.hoat_dong !== false).map((n) => ({ value: (n.ma_nv || n.ho_ten).toLowerCase(), label: n.ho_ten }));
    if (key === 'tt') return [{ value: 'chua', label: 'Chưa xong' }, { value: 'cho_xu_ly', label: 'Chờ xử lý' }, { value: 'cho_vat_tu', label: 'Chờ vật tư' }, { value: 'chua_khac_phuc', label: 'Chưa khắc phục được' }, { value: 'da_xu_ly', label: 'Đã xử lý' }, { value: 'all', label: 'Tất cả' }];
    if (key === 'nguoiXL') { const ids = new Set(kho.loi.map((d) => d.nguoi_xu_ly_id).filter(Boolean)); return S.cat.nhan_su.filter((n) => ids.has(n.id)).map((n) => ({ value: n.id, label: n.ho_ten })); }
    return [];
  }
  const NHAN_TRONG = { nm: 'Tất cả', kv: 'Tất cả', bp: 'Tất cả', muc: 'Tất cả', sp: 'Tất cả', nguoi: 'Cả kíp', nguoiXL: 'Tất cả' };
  function oChon(key, o, f) {
    let ds = luaChon(key, f);
    if (key === 'ngay' && o.so === 10) ds = [{ value: 'mo', label: 'Đang mở (mọi ngày)' }, ...ds];
    if (key === 'nm' && !tong) return '';
    const trong = NHAN_TRONG[key] != null && !(key === 'nm' && o.so === 1);
    const cur = f[key] ?? '';
    const sel = `<label class="tq-o${rieng[o.so]?.[key] !== undefined ? ' rieng' : ''}"><i>${TEN_LOC[key]}</i><select data-loc="${key}" aria-label="${TEN_LOC[key]}">${trong ? `<option value="">${NHAN_TRONG[key]}</option>` : ''}${ds.map((x) => `<option value="${esc(x.value)}" ${String(x.value) === String(cur) ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>`;
    if (key !== 'ngay' || cur !== 'tuchon') return sel;
    const k = kyCua(f);
    return `${sel}<input type="date" class="tq-ngay" data-loc="from" value="${k.from}" aria-label="Từ ngày"><input type="date" class="tq-ngay" data-loc="to" value="${k.to}" aria-label="Đến ngày">`;
  }
  const tomLoc = (o) => {
    const f = locCua(o), k = kyCua(f);
    const out = [['Khoảng ngày', f.ngay === 'mo' ? 'Lỗi đang mở (mọi ngày)' : k.from === k.to ? fmtDate(k.from) : `${fmtDate(k.from)} – ${fmtDate(k.to)}`]];
    for (const key of ['nm', 'kv', 'bp', 'muc', 'sp', 'kip', 'nguoi', 'tt', 'nguoiXL']) {
      if (!f[key] || (!o.loc.includes(key) && !['nm', 'kv', 'bp', 'muc', 'sp'].includes(key))) continue;
      if (key === 'tt' && !o.loc.includes('tt')) continue;
      out.push([TEN_LOC[key], luaChon(key, f).find((x) => String(x.value) === String(f[key]))?.label || f[key]]);
    }
    return out;
  };

  // ---------------- tải dữ liệu ----------------
  // Supabase trả tối đa 1.000 dòng mỗi lần -> tải từng đợt cho đủ
  async function lay(tao) {
    const out = [];
    for (let i = 0; ; i += 1000) {
      const r = await tao().order('id').range(i, i + 999);
      if (r.error) throw r.error;
      out.push(...(r.data || []));
      if ((r.data || []).length < 1000) return out;
    }
  }
  function khoangCan() {
    let tu = addDays(today(), -27);
    for (const o of CAC_O) {
      const k = kyCua(locCua(o)), som = [kyTruoc(k).from, addDays(k.to, -27)].sort()[0];
      if (som < tu) tu = som;
    }
    return tu;
  }
  async function tai(bat) {
    const my = ++gen, tu = khoangCan(), nm = tong ? '' : S.nm;
    if (!bat && kho.tu && tu >= kho.tu) return veTatCa();
    if (!S.online) { $('[data-luoi]', main).innerHTML = offlineNote(); return; }
    $('[data-tt]', main).textContent = 'Đang tải số liệu…';
    const theoNm = (q, cot = 'nha_may_id') => (nm ? q.eq(cot, nm) : q);
    const SEL = '*, phieu!inner(id, ngay, ca_id, may_id, nha_may_id, trang_thai, gio_bd, day_chuyen_id, nhom_id, giao_ca_id)';
    try {
      const [rows, gcs, gcNhap, mo, gan] = await Promise.all([
        loadCalc(tu, today(), { nm, force: true }),
        lay(() => theoNm(sb.from('giao_ca').select('*').neq('trang_thai', 'nhap').gte('ngay', tu).lte('ngay', today()))),
        lay(() => theoNm(sb.from('giao_ca').select('id, nha_may_id').eq('trang_thai', 'nhap').gte('ngay', addDays(today(), -6)))),
        lay(() => theoNm(sb.from('dung_may').select(SEL).eq('goc', true).neq('tinh_trang', 'da_xu_ly'), 'phieu.nha_may_id')),
        lay(() => theoNm(sb.from('dung_may').select(SEL).eq('goc', true).gte('phieu.ngay', tu), 'phieu.nha_may_id')),
      ]);
      const lich = await taiLich(nm);
      if (my !== gen || !song) return;
      const loi = [...new Map([...gan, ...mo].map((d) => [d.id, d])).values()];
      Object.assign(kho, { rows, gcs: gcs.filter((g) => !cat.laKyThuat(g.bo_phan_id)), gcNhap, loi, ...lich, homNay: today(), tu });
      $('[data-tt]', main).textContent = `Cập nhật lúc ${fmtDateTime(new Date())}`;
      veTatCa();
    } catch (e) { if (my === gen) { $('[data-tt]', main).textContent = ''; $('[data-luoi]', main).innerHTML = `<div class="empty">${esc(errText(e))}</div>`; } }
  }
  async function taiLich(nm) {
    try {
      const [lich, khongChay] = await Promise.all(['lich_nghi', 'ca_khong_chay'].map((t) => lay(() => { const x = sb.from(t).select('*'); return nm ? x.eq('nha_may_id', nm) : x; })));
      return { lich, khongChay, thieuSql: false };
    } catch { return { lich: [], khongChay: [], thieuSql: true }; }
  }

  // ---------------- vẽ ----------------
  function veO(o) {
    const hop = $(`[data-so="${o.so}"]`, main); if (!hop) return;
    const f = locCua(o), k = kyCua(f);
    let kq;
    try { kq = o.ve({ f, k, kho, o: chonO[o.so] ||= {} }); } catch (e) { console.error(e); kq = { html: `<div class="db-none">Không dựng được ô này: ${esc(errText(e))}</div>`, xuat: [] }; }
    ketQua[o.so] = kq;
    const dangLoc = Object.keys(rieng[o.so] || {}).length;
    hop.innerHTML = `<div class="tq-h"><span class="db-n">${o.so}</span><h3>${esc(kq.tieuDe || o.ten)}</h3><button type="button" class="nn-btn nn-btn-secondary nn-btn-sm no-print" data-xuat="${o.so}">${icon('download', 14)}Xuất</button></div>
      <div class="tq-loc no-print">${o.loc.map((key) => oChon(key, o, f)).join('')}${dangLoc ? '<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-reset>↺ Theo lọc chung</button>' : ''}</div>
      <div class="print-only tq-in-loc">${tomLoc(o).map(([a, b]) => `<b>${esc(a)}:</b> ${esc(b)}`).join(' · ')}</div>${kq.ct ? `<div class="tq-ct"><b>ƒ Công thức</b>${kq.ct}</div>` : ''}${kq.html}`;
  }
  const veTatCa = () => CAC_O.forEach(veO);

  function veChung() {
    const box = $('[data-chung]', main);
    const f = chung;
    const chon = (key) => {
      if (key === 'nm' && !tong) return '';
      const ds = luaChon(key, f), cur = f[key] ?? '';
      const sel = `<label class="tq-o"><i>${key === 'ngay' ? 'Khoảng ngày' : TEN_LOC[key]}</i><select data-chung-loc="${key}">${NHAN_TRONG[key] != null ? `<option value="">${NHAN_TRONG[key]}</option>` : ''}${ds.map((x) => `<option value="${esc(x.value)}" ${String(x.value) === String(cur) ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>`;
      if (key !== 'ngay' || cur !== 'tuchon') return sel;
      const k = kyCua(f);
      return `${sel}<input type="date" class="tq-ngay" data-chung-loc="from" value="${k.from}" aria-label="Từ ngày"><input type="date" class="tq-ngay" data-chung-loc="to" value="${k.to}" aria-label="Đến ngày">`;
    };
    box.innerHTML = `${['ngay', 'nm', 'kv', 'bp', 'muc', 'sp'].map(chon).join('')}<button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-bo>Bỏ lọc</button>`;
  }

  // ---------------- xuất file ----------------
  function hopXuat(sanChon) {
    const chon = new Set(sanChon);
    let kieu = 'pdf';
    const body = el(`<div class="nn-stack" style="padding:0"><div class="t-h3">Chọn ô cần xuất</div>
      <div class="tq-chon">${CAC_O.map((o) => `<label class="nn-row" style="padding:0;gap:8px"><input type="checkbox" data-o="${o.so}" ${chon.has(o.so) ? 'checked' : ''} style="width:20px;height:20px;flex:none"> ${o.so}. ${esc(o.ten)}</label>`).join('')}</div>
      <div class="nn-row" style="padding:0;gap:8px"><button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-all>Chọn tất cả</button><button type="button" class="nn-btn nn-btn-ghost nn-btn-sm" data-none>Bỏ chọn</button></div>
      <div class="t-h3">Định dạng</div>
      <label class="nn-row" style="padding:0;gap:8px"><input type="radio" name="kieu" value="pdf" checked style="width:20px;height:20px"> PDF — giống màn hình, có biểu đồ (bấm In rồi chọn "Lưu thành PDF")</label>
      <label class="nn-row" style="padding:0;gap:8px"><input type="radio" name="kieu" value="xlsx" style="width:20px;height:20px"> Excel — số liệu của từng ô, mỗi bảng 1 sheet</label>
      <div class="t-cap">Mỗi ô xuất đúng theo bộ lọc đang xem ở ô đó.</div></div>`);
    const ok = el(`<button class="nn-btn nn-btn-primary nn-btn-lg">${icon('download', 18)}<span></span></button>`);
    const s = openSheet({ title: 'Xuất báo cáo Tổng quan', body, foot: [ok] });
    const ve = () => { ok.disabled = !chon.size; ok.querySelector('span').textContent = `Xuất ${chon.size} ô`; };
    ve();
    body.addEventListener('change', (e) => { const n = +e.target.dataset.o; if (n) e.target.checked ? chon.add(n) : chon.delete(n); if (e.target.name === 'kieu') kieu = e.target.value; ve(); });
    body.addEventListener('click', (e) => {
      const tat = e.target.closest('[data-all]'), khong = e.target.closest('[data-none]'); if (!tat && !khong) return;
      body.querySelectorAll('[data-o]').forEach((x) => { x.checked = !!tat; tat ? chon.add(+x.dataset.o) : chon.delete(+x.dataset.o); }); ve();
    });
    ok.onclick = () => { s.close(); kieu === 'pdf' ? inPdf(chon) : xuatExcel(chon); };
  }
  function inPdf(chon) {
    main.querySelectorAll('[data-so]').forEach((h) => h.classList.toggle('tq-an-in', !chon.has(+h.dataset.so)));
    const don = () => { main.querySelectorAll('.tq-an-in').forEach((h) => h.classList.remove('tq-an-in')); window.removeEventListener('afterprint', don); };
    window.addEventListener('afterprint', don);
    setTimeout(() => window.print(), 300);
  }
  function xuatExcel(chon) {
    if (!window.XLSX) return toast('Chưa tải được thư viện Excel — kiểm tra mạng', 'danger');
    const wb = XLSX.utils.book_new();
    const them = (ten, rows) => XLSX.utils.book_append_sheet(wb, xlsxSheet(rows.length ? rows : [{ 'Ghi chú': 'Không có dữ liệu' }]), ten.slice(0, 31));
    const o = CAC_O.filter((x) => chon.has(x.so));
    them('BoLoc', [...o.flatMap((x) => tomLoc(x).map(([a, b]) => ({ 'Ô': `${x.so}. ${x.ten}`, 'Mục': a, 'Giá trị': b }))), { 'Ô': '', 'Mục': 'Lập lúc', 'Giá trị': fmtDateTime(new Date()) }, { 'Ô': '', 'Mục': 'Người lập', 'Giá trị': S.profile.ho_ten }]);
    for (const x of o) for (const sh of ketQua[x.so]?.xuat || []) them(`${x.so}_${sh.sheet}`, sh.rows);
    XLSX.writeFile(wb, `TongQuan_${today()}.xlsx`);
    toast(`Đã xuất Excel ${o.length} ô`);
  }

  // ---------------- ca không chạy (Admin) ----------------
  function hopKhongChay(x) {
    if (kho.thieuSql) return toast('Chạy file supabase/01_schema.sql bản 1.38 trước', 'warning');
    const v = { ly: LY_DO[0], ghi: '', tu: x.ngay, den: x.ngay };
    const body = el('<div class="nn-stack" style="padding:0"><p style="margin:0"></p><div class="form-grid"></div></div>');
    body.querySelector('p').textContent = `${x.dv.ten} · ${x.ca.ten}. Các ngày chọn sẽ không tính là thiếu phiếu.`;
    body.querySelector('.form-grid').append(
      selectField({ label: 'Lý do', size: 'md', value: v.ly, options: LY_DO.map((t) => ({ value: t, label: t })), onChange: (a) => { v.ly = a; } }),
      inputField({ label: 'Ghi chú', size: 'md', onInput: (a) => { v.ghi = a.trim(); } }),
      inputField({ label: 'Từ ngày', type: 'date', size: 'md', value: v.tu, onInput: (a) => { v.tu = a; } }),
      inputField({ label: 'Đến ngày', type: 'date', size: 'md', value: v.den, onInput: (a) => { v.den = a; } }));
    const ok = el(`<button class="nn-btn nn-btn-primary nn-btn-lg">${icon('pass', 18)}Lưu</button>`);
    const s = openSheet({ title: 'Không chạy ca này', body, foot: [ok] });
    ok.onclick = async () => {
      if (!v.ly || !v.tu || !v.den || v.den < v.tu) return toast('Chọn lý do và khoảng ngày hợp lệ', 'warning');
      if (v.ly === 'Khác' && !v.ghi) return toast('Lý do "Khác" cần ghi chú', 'warning');
      ok.disabled = true;
      try {
        for (let d = v.tu, i = 0; d <= v.den && i < 62; d = addDays(d, 1), i++) {
          const { error } = await sb.from('ca_khong_chay').insert({ nha_may_id: x.dv.nm, ngay: d, ca_id: x.ca.id, day_chuyen_id: x.dv.lineId || null, may_id: x.dv.mayId || null, ly_do: v.ghi ? `${v.ly}: ${v.ghi}` : v.ly });
          if (error && !/duplicate|unique/i.test(error.message || '')) throw error;
        }
        Object.assign(kho, await taiLich(tong ? '' : S.nm)); s.close(); toast('Đã lưu'); veO(CAC_O[9]);
      } catch (e) { ok.disabled = false; toast(errText(e), 'danger'); }
    };
  }

  // ---------------- trang ----------------
  main.innerHTML = `<div class="page-head no-print"><div><div class="t-page">Tổng quan sản xuất</div><div class="muted" data-tt></div></div>
    <div class="nn-row" style="padding:0">${can.ghiPhieu() ? `<a class="nn-btn nn-btn-primary nn-btn-lg" href="#/ghi-phieu/moi">${icon('plus', 20)}Ghi phiếu mới</a>` : ''}<a class="nn-btn nn-btn-ghost nn-btn-lg" href="#/cong-thuc">${icon('help', 18)}Công thức</a>
    <button type="button" class="nn-btn nn-btn-secondary nn-btn-lg" data-xuat-tat>${icon('download', 18)}Xuất báo cáo</button></div></div>
    <div class="print-only"><h2 style="margin:0 0 8px">BÁO CÁO TỔNG QUAN SẢN XUẤT</h2><div>Lập bởi ${esc(S.profile.ho_ten)}</div></div>
    <section class="tq-chung no-print"><h2>Hiệu suất thiết bị và vận hành — bộ lọc chung cho cả trang</h2><div class="tq-loc" data-chung></div></section>
    <div class="tq-luoi" data-luoi>${CAC_O.map((o) => `<article class="db-card tq-bx${o.rong ? ' rong' : ''}" data-so="${o.so}"><div class="empty">Đang tải…</div></article>`).join('')}</div>`;
  const root = main;
  veChung();

  const doiChung = () => { veChung(); tai(false); };
  root.onchange = (e) => {
    const c = e.target.closest('[data-chung-loc]');
    if (c) { const key = c.dataset.chungLoc; chung[key] = c.value; if (key === 'nm') chung.kv = chung.bp = chung.muc = chung.sp = ''; if (key === 'ngay' && c.value === 'tuchon') Object.assign(chung, khoang('7d')); return doiChung(); }
    const hop = e.target.closest('[data-so]'); if (!hop) return;
    const o = CAC_O[+hop.dataset.so - 1];
    const l = e.target.closest('[data-loc]');
    if (l) {
      const key = l.dataset.loc, r = (rieng[o.so] ||= {});
      r[key] = l.value;
      if (key === 'ngay' && l.value === 'tuchon') Object.assign(r, khoang('7d'));
      if (key === 'nm') Object.assign(r, { kv: '', bp: '', muc: '', sp: '', kip: '', nguoi: '' });
      if (key === 'kip') r.nguoi = '';
      return khoangCan() < kho.tu ? tai(true) : veO(o);
    }
    const t = e.target.closest('[data-o]');
    if (t && t.tagName !== 'BUTTON') {
      const key = t.dataset.o, so = (chonO[o.so] ||= {});
      so[key] = ['tang', 'maxCa', 'ngayThang'].includes(key) ? Math.max(0, parseInt(t.value, 10) || 0) : t.value;
      if (key === 'maxCa') so[key] = Math.min(3, Math.max(1, so[key]));
      if (key === 'ngayThang') so[key] = Math.min(31, Math.max(1, so[key]));
      veO(o);
    }
  };
  root.onclick = (e) => {
    if (e.target.closest('[data-xuat-tat]')) return hopXuat(CAC_O.map((o) => o.so));
    if (e.target.closest('[data-bo]')) { chung = chungMacDinh(); Object.keys(rieng).forEach((k) => delete rieng[k]); veChung(); return tai(false); }
    const x = e.target.closest('[data-xuat]'); if (x) return hopXuat([+x.dataset.xuat]);
    const hop = e.target.closest('[data-so]'); if (!hop) return;
    const o = CAC_O[+hop.dataset.so - 1];
    if (e.target.closest('[data-reset]')) { delete rieng[o.so]; return veO(o); }
    const kc = e.target.closest('[data-khongchay]'); if (kc) return hopKhongChay(ketQua[10].thieu[+kc.dataset.khongchay]);
    const b = e.target.closest('button[data-o]');
    if (b) { (chonO[o.so] ||= {})[b.dataset.o] = b.dataset.v; veO(o); }
  };

  await tai(true);
  return () => { song = false; root.onclick = null; root.onchange = null; };
}
