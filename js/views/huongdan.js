// v1.16 — HƯỚNG DẪN SỬ DỤNG ngay trong app, theo vai trò.
// Mở ra là phần của vai trò đang đăng nhập + phần chung; ô "Xem hướng dẫn cho" để xem vai trò khác
// (phần Admin chỉ Quản lý / Admin thấy). Nút ? trên đầu trang mở đúng mục của trang đang xem: #/huong-dan?muc=s3-1
import { S, cat, can } from '../api.js';
import { esc, icon, noAccent, VAI_TRO } from '../lib.js';
import { $, $$, selectField, inputField } from '../ui.js';
import { HUONG_DAN } from '../huongdan_noidung.js';
import { nhomBoPhan } from '../app.js';

const NHOM_AI = { sx: 'Vận hành — Sản xuất', dg: 'Vận hành — Đóng gói', tt: 'Tổ phó / Tổ trưởng', kt: 'Kỹ thuật', ql: 'Quản lý', ad: 'Admin' };

/** Bộ phận (sanxuat / doc / kythuat) của 1 id bộ phận, theo tên bộ phận như menu */
const loaiBp = (bpId) => (bpId && nhomBoPhan().find((x) => x.bp.id === bpId)?.i) || '';

/** Các nhóm nội dung dành cho người đang đăng nhập */
export function nhomCuaToi() {
  const vt = S.profile?.vai_tro;
  const bp = loaiBp(S.profile?.bo_phan_id);
  // Đóng gói cần cả phần Sản xuất (phiếu ĐG dùng chung phần Thông tin chung, Lần dừng máy của mục 3)
  const vh = bp === 'sanxuat' ? ['sx'] : ['sx', 'dg'];
  if (vt === 'van_hanh') return ['all', ...vh];
  if (vt === 'to_truong' || vt === 'to_pho') return ['all', ...vh, 'tt'];
  if (vt === 'ky_thuat') return ['all', 'kt'];
  if (vt === 'quan_ly') return ['all', 'sx', 'dg', 'tt', 'kt', 'ql'];
  return ['all', 'sx', 'dg', 'tt', 'kt', 'ql', 'ad'];
}
/** Phần Admin chỉ Quản lý / Admin xem được */
const duocXem = (ai) => ai !== 'ad' || can.moKhoa();

/** Mục hướng dẫn ứng với trang đang xem (cho nút ? trên đầu trang) */
export function mucTheoTrang(route, q = {}) {
  const bp = loaiBp(q.bp) || loaiBp(S.profile?.bo_phan_id);
  const xacNhan = can.xacNhan();
  const M = {
    'hom-nay': can.moKhoa() || can.xuLyLoi() ? 's7-1' : 's2-3', them: 's2-4', 'cham-cong': 's10-3', 'tai-khoan': 's2-4', 'gop-y': 's2-6',
    'ghi-phieu': bp === 'doc' ? 's4-1' : 's3-1', phieu: bp === 'doc' ? 's4-1' : 's3-1',
    'danh-sach': xacNhan ? 's5-2' : 's3-6',
    loi: can.xuLyLoi() ? 's6-1' : 's3-7',
    'giao-ca': bp === 'kythuat' ? 's6-2' : 's5-4',
    'chi-so': 's7-1', lich: 's7-2', 'bao-cao': 's7-2', in: 's7-2',
    'yeu-cau': 's7-3', 'nhat-ky': 's7-5',
    'danh-muc': 's8-1', 'dung-luong': 's8-8', 'nhap-du-lieu': 's8-7',
  };
  return M[route] || '';
}

// **đậm** và xuống dòng
const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const li = (it) => (Array.isArray(it)
  ? `<li>${md(it[0])}${it[1] ? `<ul>${it[1].map((x) => `<li>${md(x)}</li>`).join('')}</ul>` : ''}</li>`
  : `<li>${md(it)}</li>`);

function bang(b) {
  const head = `<thead><tr>${b.head.map((h) => `<th>${md(h)}</th>`).join('')}</tr></thead>`;
  const rows = b.rows.map((r) => {
    // ô trống liền sau ô có chữ -> gộp ô (dòng "Không ai được…" trong bảng quyền)
    let n = r.length; while (n > 1 && r[n - 1] === '') n--;
    const cells = r.slice(0, n).map((c, i) => {
      const gop = i === n - 1 && n < r.length;
      return `<td data-l="${esc(gop ? 'Mọi vai trò' : b.head[i])}"${gop ? ` colspan="${r.length - n + 1}"` : ''}>${md(c)}</td>`;
    });
    return `<tr>${cells.join('')}</tr>`;
  }).join('');
  // bảng nhiều cột (bảng quyền): trên điện thoại mỗi dòng thành 1 thẻ cho dễ đọc
  return `<div class="nn-table-wrap hd-table${b.head.length > 3 ? ' hd-stack' : ''}"><table class="nn-table">${head}<tbody>${rows}</tbody></table></div>`;
}

function khoi(b) {
  if (b.t === 'p') return `<p>${md(b.x)}</p>`;
  if (b.t === 'steps') return `<ol class="hd-list">${b.items.map(li).join('')}</ol>`;
  if (b.t === 'bullets') return `<ul class="hd-list">${b.items.map(li).join('')}</ul>`;
  if (b.t === 'table') return bang(b);
  if (b.t === 'box') {
    const warn = b.kind === 'warn';
    return `<div class="nn-alert ${warn ? 'nn-alert-warning' : 'nn-alert-info'} hd-box"><span class="nn-alert-icon ${warn ? 'nn-tone-warning' : 'nn-tone-info'}">${icon(warn ? 'warn' : 'info', 20)}</span>
      <div class="nn-alert-body"><div class="nn-alert-title">${warn ? 'Lưu ý' : 'Mẹo'}</div>${b.items.map((x) => `<div class="nn-alert-text">${md(x)}</div>`).join('')}</div></div>`;
  }
  return '';
}
const textOf = (p) => noAccent(`${p.t} ${JSON.stringify(p.b)}`.replace(/\*\*/g, ''));

export async function render(main, { q }) {
  const cuaToi = nhomCuaToi();
  const p = S.profile;
  const tatCa = Object.keys(NHOM_AI).filter(duocXem);
  const st = { loc: 'toi', tim: '' };
  // mở từ nút ? : nếu mục đó không thuộc phần của mình thì chuyển sang xem tất cả
  const chMuc = q.muc && HUONG_DAN.find((c) => c.parts.some((x) => x.id === q.muc));
  if (chMuc && !cuaToi.includes(chMuc.ai) && duocXem(chMuc.ai)) st.loc = 'tat_ca';

  const vt = `${VAI_TRO[p.vai_tro] || ''}${p.vai_tro === 'admin' && !p.nha_may_id ? ' tổng' : p.vai_tro === 'quan_ly' && !p.nha_may_id ? ' (mọi nhà máy)' : ''}`;
  const bpTen = p.bo_phan_id ? cat.name('bo_phan', p.bo_phan_id) : '';
  main.innerHTML = `<div class="page-head"><div><div class="t-page">Hướng dẫn sử dụng</div>
      <div class="muted">Bạn đang dùng tài khoản <b>${esc(vt)}</b>${bpTen ? ` · ${esc(bpTen)}` : ''}. Mặc định hiện phần chung và phần dành cho vai trò của bạn.</div></div></div>
    <section class="card section hd-bar"><div class="form-grid" data-f></div>
      <p class="t-cap hd-hint">${icon('help', 16)}<span>Ở mọi trang, bấm nút <b>?</b> trên đầu trang để mở đúng phần hướng dẫn của trang đó.</span></p></section>
    <nav class="hd-toc section" data-toc aria-label="Mục lục"></nav>
    <div data-body></div>`;

  const f = $('[data-f]', main);
  // ô chọn: giá trị rỗng = vai trò của tôi
  f.append(selectField({ label: 'Xem hướng dẫn cho', value: st.loc === 'toi' ? '' : st.loc, size: 'md', placeholder: `Vai trò của tôi (${vt})`,
    options: [{ value: 'tat_ca', label: 'Tất cả vai trò' }, ...tatCa.map((k) => ({ value: k, label: NHOM_AI[k] }))],
    onChange: (v) => { st.loc = v || 'toi'; ve(); } }),
  inputField({ label: 'Tìm trong hướng dẫn', type: 'search', size: 'md', placeholder: 'VD: mở khóa, đổi PIN, giao ca…', attrs: 'autocomplete="off"',
    onInput: (v) => { st.tim = noAccent(v.trim()); ve(); } }));

  const hien = (c) => duocXem(c.ai) && (st.loc === 'toi' ? cuaToi.includes(c.ai) : st.loc === 'tat_ca' || c.ai === 'all' || c.ai === st.loc);

  function ve() {
    const chs = HUONG_DAN.filter(hien).map((c) => ({ ...c, parts: st.tim ? c.parts.filter((x) => textOf(x).includes(st.tim)) : c.parts }))
      .filter((c) => c.parts.length);
    $('[data-toc]', main).innerHTML = st.tim ? '' : chs.map((c) => `<button type="button" class="hd-chip" data-goto="${c.id}">${esc(c.t)}</button>`).join('');
    $('[data-body]', main).innerHTML = chs.length ? chs.map((c) => `<section class="card section hd-ch" id="hd-${c.id}">
        <div class="hd-ch-head"><div class="t-h2">${esc(c.t)}</div>${c.ai !== 'all' ? `<span class="nn-status nn-tone-info">${esc(NHOM_AI[c.ai])}</span>` : ''}</div>
        ${c.parts.map((x) => (x.t ? `<details class="hd-part" id="hd-${x.id}"${st.tim || x.id === q.muc ? ' open' : ''}>
            <summary>${icon('chevR', 18)}<span>${esc(x.t)}</span></summary><div class="hd-body">${x.b.map(khoi).join('')}</div></details>`
          : `<div class="hd-body hd-intro" id="hd-${x.id}">${x.b.map(khoi).join('')}</div>`)).join('')}
      </section>`).join('')
      : `<div class="empty">Không tìm thấy nội dung phù hợp. Thử từ khóa khác hoặc chọn "Tất cả vai trò".</div>`;
  }
  ve();

  main.onclick = (e) => {
    const g = e.target.closest('[data-goto]');
    if (g) $(`#hd-${g.dataset.goto}`, main)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // mở đúng mục khi vào từ nút ?
  if (q.muc) {
    const t = $(`#hd-${q.muc}`, main);
    if (t) {
      if (t.tagName === 'DETAILS') t.open = true;
      requestAnimationFrame(() => { t.scrollIntoView({ block: 'start' }); t.classList.add('hd-hl'); });
    }
  }
  return () => { $$('.hd-hl', main).forEach((x) => x.classList.remove('hd-hl')); };
}
