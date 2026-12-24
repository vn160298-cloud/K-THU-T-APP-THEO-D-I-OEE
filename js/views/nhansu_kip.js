// v1.29 — "Nhân sự kíp của tôi": Tổ trưởng / Tổ phó tự thêm, sửa, ngưng làm người trong ĐÚNG KÍP của mình (bảng Nhân sự theo ca).
// Máy chủ chỉ cho ghi dòng thuộc kíp của tài khoản (chính sách tt_them / tt_sua + trigger dong_bo, xem supabase/01_schema.sql v1.29);
// không xóa hẳn và không chuyển sang kíp khác (nhờ Admin). Mã NV không trùng trong nhà máy.
import { S, sb, cat, can, loadCatalog, errText } from '../api.js';
import { esc, icon, hm, noAccent, fmtDate, fmtDateTime, toNum } from '../lib.js';
import { el, $, toast, openSheet, inputField, selectField, confirmBox } from '../ui.js';

/** v1.41.1: hình thức nghỉ theo chế độ (trùng mã với bảng Người vắng của phiếu giao ca); 'khong' = không có */
export const LOAI_CHE_DO = [['khong', 'Không có'], ['gio', 'Xin nghỉ theo giờ'], ['nua_buoi', 'Nghỉ nửa buổi'], ['ca_ngay', 'Nghỉ cả ngày']];
export const loaiCheDo = (n) => n.che_do_loai || (+n.che_do_gio > 0 ? 'gio' : '');
/** đã chạy SQL bản 1.41.1 (có cột hình thức) */
export const coLoaiCheDo = () => !(S.cat.nhan_su_ca || []).length || 'che_do_loai' in S.cat.nhan_su_ca[0];
export function cheDoChu(n) {
  const loai = loaiCheDo(n);
  if (!loai) return '—';
  const dau = loai === 'gio' ? `${String(+n.che_do_gio).replace('.', ',')} giờ/ngày` : loai === 'ca_ngay' ? 'Nghỉ cả ngày' : 'Nghỉ nửa buổi';
  return `${dau}${n.che_do_ly_do ? ` · ${n.che_do_ly_do}` : ''}${n.che_do_den ? ` · đến ${fmtDate(n.che_do_den)}` : ''}`;
}

export async function render(main) {
  if (!can.nhanSuKip()) { main.innerHTML = '<div class="empty">Chỉ Tổ trưởng / Tổ phó dùng trang này</div>'; return; }
  const kip = cat.kipCuaToi();
  if (!kip) {
    main.innerHTML = `<div class="page-head"><div><div class="t-page">Nhân sự kíp của tôi</div></div></div>
      <div class="nn-alert nn-alert-warning"><span class="nn-alert-icon nn-tone-warning">${icon('warn', 20)}</span><div class="nn-alert-body"><div class="nn-alert-title">Tài khoản chưa gắn kíp</div>
      <div class="nn-alert-text">Nhờ Admin gắn kíp cho tài khoản của bạn ở Danh mục → Nhân sự (tài khoản) → ô Kíp. Có kíp rồi bạn mới cập nhật được nhân sự.</div></div></div>`;
    return;
  }
  const ca = S.cat.byId.ca[kip.ca_id];
  const dsKip = () => (S.cat.nhan_su_ca || []).filter((n) => n.kip_id === kip.id).sort((a, b) => (b.hoat_dong === false ? -1 : 0) - (a.hoat_dong === false ? -1 : 0) || (a.thu_tu - b.thu_tu) || String(a.ho_ten).localeCompare(String(b.ho_ten), 'vi'));
  const gan = (n) => ({ nha_may_id: kip.nha_may_id, kip_id: kip.id, ca_id: kip.ca_id || null, bo_phan_id: ca?.bo_phan_id || S.profile.bo_phan_id || null });

  const coCheDo = () => !(S.cat.nhan_su_ca || []).length || 'che_do_gio' in S.cat.nhan_su_ca[0];   // đã chạy SQL bản 1.41

  async function luu(fn, ok) {
    try { const { error } = await fn(); if (error) throw error; await loadCatalog(true); toast(ok, 'success'); ve(); return true; }
    catch (e) { toast(errText(e), 'danger'); return false; }
  }

  function form(n) {
    const v = { ma: n?.ma_nv || '', ten: n?.ho_ten || '' };
    const cd = { ...(coLoaiCheDo() ? { che_do_loai: (n && loaiCheDo(n)) || 'khong' } : {}), che_do_gio: n?.che_do_gio ?? null, che_do_ly_do: n?.che_do_ly_do || '', che_do_tu: n?.che_do_tu || null, che_do_den: n?.che_do_den || null };
    const body = el('<div class="form-grid"></div>');
    body.append(
      inputField({ label: 'Mã nhân viên', value: v.ma, size: 'md', msg: 'Không bắt buộc. Không được trùng mã đã có trong nhà máy', onInput: (x) => { v.ma = x.trim(); } }),
      inputField({ label: 'Họ tên', value: v.ten, size: 'md', req: true, onInput: (x) => { v.ten = x.trim(); } }),
      el(`<div class="nn-field span-2"><span class="nn-label">Kíp · Bộ phận · Ca</span><span class="chip dept" style="height:40px">${esc(kip.ten)}${ca ? ` · ${esc(cat.name('bo_phan', ca.bo_phan_id) || '')} · ${esc(ca.ten)} ${hm(ca.gio_bd)}–${hm(ca.gio_kt)}` : ''}</span><span class="nn-field-msg">Cố định theo kíp của bạn</span></div>`));
    if (coCheDo()) {
      const gio = inputField({ label: 'Số giờ nghỉ mỗi ngày', value: cd.che_do_gio ?? '', size: 'md', inputmode: 'decimal', msg: 'VD 1', onInput: (x) => { cd.che_do_gio = toNum(x); } });
      const hienGio = () => { gio.hidden = coLoaiCheDo() && cd.che_do_loai !== 'gio'; };
      if (coLoaiCheDo()) body.append(selectField({ label: 'Nghỉ theo chế độ: hình thức', value: cd.che_do_loai, size: 'md', msg: 'Thai sản, nuôi con nhỏ… Phiếu báo cáo giao ca tự điền sẵn dòng nghỉ',
        options: LOAI_CHE_DO.map(([value, label]) => ({ value, label })), onChange: (x) => { cd.che_do_loai = x || 'khong'; hienGio(); } }));
      body.append(gio,
        inputField({ label: 'Lý do chế độ', value: cd.che_do_ly_do, size: 'md', msg: 'VD: Chế độ thai sản', onInput: (x) => { cd.che_do_ly_do = x.trim(); } }),
        inputField({ label: 'Áp dụng từ ngày', type: 'date', value: cd.che_do_tu || '', size: 'md', onInput: (x) => { cd.che_do_tu = x || null; } }),
        inputField({ label: 'Đến ngày', type: 'date', value: cd.che_do_den || '', size: 'md', msg: 'Để trống = cho đến khi bạn bỏ', onInput: (x) => { cd.che_do_den = x || null; } }));
      hienGio();
    }
    const ok = el(`<button class="nn-btn nn-btn-primary nn-btn-lg">${icon('pass', 18)}Lưu</button>`);
    const s = openSheet({ title: n ? 'Sửa người trong kíp' : `Thêm người vào ${kip.ten}`, body, foot: [ok] });
    ok.onclick = async () => {
      if (!v.ten) return toast('Chưa nhập họ tên', 'warning');
      const loai = cd.che_do_loai;
      if (loai === 'gio' && !(cd.che_do_gio > 0)) return toast('Nghỉ theo giờ: nhập số giờ mỗi ngày', 'warning');
      if ((!loai || loai === 'gio') && cd.che_do_gio != null && !(cd.che_do_gio > 0 && cd.che_do_gio <= 12)) return toast('Số giờ nghỉ theo chế độ phải lớn hơn 0 và không quá 12', 'warning');
      if (cd.che_do_tu && cd.che_do_den && cd.che_do_den < cd.che_do_tu) return toast('"Đến ngày" phải sau "Áp dụng từ ngày"', 'warning');
      const them = coCheDo() ? { ...cd, che_do_ly_do: cd.che_do_ly_do || null, ...(loai ? { che_do_loai: loai === 'khong' ? null : loai, che_do_gio: loai === 'gio' ? cd.che_do_gio : null } : {}) } : {};
      ok.disabled = true;
      const done = n ? await luu(() => sb.from('nhan_su_ca').update({ ma_nv: v.ma || null, ho_ten: v.ten, ...them }).eq('id', n.id), 'Đã lưu')
        : await luu(() => sb.from('nhan_su_ca').insert({ ...gan(), ma_nv: v.ma || null, ho_ten: v.ten, ...them, hoat_dong: true, thu_tu: dsKip().length + 1 }), `Đã thêm ${v.ten} vào ${kip.ten}`);
      if (done) s.close(); else ok.disabled = false;
    };
  }

  function dan() {
    let txt = '';
    const body = el('<div class="form-grid"></div>');
    const t = el(`<div class="nn-field span-2"><label class="nn-label req">Danh sách (copy 2 cột Mã NV + Họ tên trong Excel rồi dán vào đây; hoặc mỗi dòng 1 họ tên)</label>
      <div class="nn-input-wrap nn-input-md ta"><textarea class="nn-input" rows="8" placeholder="NN-062&#9;Trần Văn Tuấn&#10;NN-063&#9;Nguyễn Thị Lan"></textarea></div></div>`);
    $('textarea', t).oninput = (e) => { txt = e.target.value; };
    body.append(t);
    const ok = el(`<button class="nn-btn nn-btn-primary nn-btn-lg">${icon('upload', 18)}Thêm vào ${esc(kip.ten)}</button>`);
    const s = openSheet({ title: 'Dán danh sách từ Excel', body, foot: [ok] });
    ok.onclick = async () => {
      const co = new Set((S.cat.nhan_su_ca || []).filter((n) => n.nha_may_id === kip.nha_may_id).map((n) => noAccent(String(n.ma_nv || '')).toLowerCase()).filter(Boolean));
      const ten0 = new Set(dsKip().map((n) => noAccent(String(n.ho_ten))));
      const rows = txt.split(/\r?\n/).map((l) => l.split('\t').map((x) => x.trim()).filter(Boolean)).filter((c) => c.length)
        .map((c) => (c.length >= 2 ? { ma_nv: c[0], ho_ten: c[1] } : { ma_nv: null, ho_ten: c[0] }))
        .filter((r) => { const k = r.ma_nv ? noAccent(r.ma_nv).toLowerCase() : ''; if (k ? co.has(k) : ten0.has(noAccent(r.ho_ten))) return false; if (k) co.add(k); else ten0.add(noAccent(r.ho_ten)); return true; })
        .map((r, i) => ({ ...gan(), ...r, hoat_dong: true, thu_tu: dsKip().length + i + 1 }));
      if (!rows.length) return toast('Không có người mới để thêm (trống hoặc đã có hết)', 'warning');
      ok.disabled = true;
      if (await luu(() => sb.from('nhan_su_ca').insert(rows), `Đã thêm ${rows.length} người`)) s.close(); else ok.disabled = false;
    };
  }

  function ve() {
    const ds = dsKip(), dang = ds.filter((n) => n.hoat_dong !== false).length;
    main.innerHTML = `<div class="page-head"><div><div class="t-page">Nhân sự kíp của tôi</div>
      <div class="muted">${esc(S.profile.ho_ten)} · ${esc(kip.ten)}${ca ? ` · ${esc(cat.name('bo_phan', ca.bo_phan_id) || '')} · ${esc(ca.ten)} ${hm(ca.gio_bd)}–${hm(ca.gio_kt)}` : ''}</div></div>
      <div class="nn-row" style="padding:0"><button class="nn-btn nn-btn-secondary nn-btn-lg" data-dan>${icon('upload', 18)}Dán danh sách từ Excel</button>
      <button class="nn-btn nn-btn-primary nn-btn-lg" data-add>${icon('plus', 20)}Thêm người</button></div></div>
      <section class="card"><div class="card-head"><div class="t-h2">Danh sách người làm của ${esc(kip.ten)} <span class="chip">${dang} đang làm</span></div></div>
      <div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Mã NV</th><th>Họ tên</th><th>Nghỉ theo chế độ</th><th>Trạng thái</th><th>Cập nhật gần nhất</th><th></th></tr></thead><tbody>
      ${ds.map((n) => `<tr><td class="nn-mono">${esc(n.ma_nv || '—')}</td><td>${esc(n.ho_ten)}</td><td>${esc(cheDoChu(n))}</td>
        <td>${n.hoat_dong === false ? '<span class="t-cap">Đã ngưng làm</span>' : '<span class="nx-ok">Đang làm</span>'}</td>
        <td class="t-cap">${n.cap_nhat_luc ? `${esc(fmtDateTime(n.cap_nhat_luc))}${n.cap_nhat_boi ? ` · ${esc(n.cap_nhat_boi)}` : ''}` : '—'}</td>
        <td style="white-space:nowrap"><button class="nn-btn nn-btn-ghost nn-btn-sm" data-sua="${n.id}">${icon('edit', 14)}Sửa</button>
          <button class="nn-btn nn-btn-ghost nn-btn-sm" data-tg="${n.id}">${n.hoat_dong === false ? 'Làm lại' : 'Ngưng làm'}</button></td></tr>`).join('')
        || '<tr><td colspan="6" class="muted">Kíp chưa có người nào — bấm Thêm người</td></tr>'}</tbody></table></div>
      <div class="nx-warn" style="margin-top:12px">Bạn chỉ sửa được người của <b>${esc(kip.ten)}</b>. Muốn chuyển người sang kíp khác hoặc xóa hẳn: nhờ Admin. “Ngưng làm” giữ lại lịch sử (báo cáo cũ vẫn hiện đúng tên). Mã NV không được trùng trong nhà máy.</div></section>`;
  }
  ve();
  main.onclick = async (e) => {
    if (e.target.closest('[data-add]')) return form(null);
    if (e.target.closest('[data-dan]')) return dan();
    const sua = e.target.closest('[data-sua]'); if (sua) return form(dsKip().find((n) => n.id === sua.dataset.sua));
    const tg = e.target.closest('[data-tg]');
    if (tg) {
      const n = dsKip().find((x) => x.id === tg.dataset.tg); if (!n) return;
      const bat = n.hoat_dong === false;
      if (!bat && !(await confirmBox(`Ngưng làm: ${n.ho_ten}${n.ma_nv ? ` (${n.ma_nv})` : ''}? Người này sẽ không còn trong danh sách chọn người vận hành, người vắng, tăng ca.`, { ok: 'Ngưng làm' }))) return;
      await luu(() => sb.from('nhan_su_ca').update({ hoat_dong: bat }).eq('id', n.id), bat ? `Đã cho ${n.ho_ten} làm lại` : `Đã ngưng làm: ${n.ho_ten}`);
    }
  };
}
