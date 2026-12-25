// Khởi động app, điều hướng, đồng bộ nền
import { S, sb, configured, loadProfile, loadCatalog, flushQueue, pullDrafts, can, fetchOpenFaults, cat } from './api.js';
import { queue, lsGet, drafts, dangGhi } from './store.js';
import { icon, esc, VAI_TRO, stopAgeHours } from './lib.js';
import { $, toast } from './ui.js';

const VIEWS = {
  'hom-nay': () => import('./views/kpis.js'),   // v1.25: Tổng quan sản xuất = Hôm nay + Chỉ số OEE
  'ghi-phieu': () => import('./views/form.js'),
  phieu: () => import('./views/form.js'),
  loi: () => import('./views/faults.js'),
  'chi-so': () => import('./views/kpis.js'),   // v1.25: trang cũ, nay là Tổng quan sản xuất (route() chuyển sang #/hom-nay)
  lich: () => import('./views/calendar.js'),
  'danh-sach': () => import('./views/list.js'),
  'bao-cao': () => import('./views/reports.js'),
  'danh-muc': () => import('./views/admin.js'),
  'nhap-du-lieu': () => import('./views/import.js'),
  'tai-khoan': () => import('./views/account.js'),
  'giao-ca': () => import('./views/giaoca.js'),
  'gop-y': () => import('./views/gopy.js'),
  'yeu-cau': () => import('./views/quantri.js'),
  'nhat-ky': () => import('./views/quantri.js'),
  'dung-luong': () => import('./views/quantri.js'),
  in: () => import('./views/print.js'),
  them: () => import('./views/account.js'),
  'huong-dan': () => import('./views/huongdan.js'),
  'cong-thuc': () => import('./views/congthuc.js'),
  'xuat-du-lieu': () => import('./views/xuatdl.js'),
  'cham-cong': () => import('./views/chamcong.js'),   // v1.43: công + giờ tăng ca theo kíp / người
  'nhan-su-kip': () => import('./views/nhansu_kip.js'),   // v1.29: Tổ trưởng / Tổ phó cập nhật nhân sự kíp của mình
};

// v1.10: 3 nhóm chính theo bộ phận (tìm theo tên bộ phận của nhà máy đang chọn). Mỗi nhóm: Phiếu ghi nhận OEE, Báo cáo giao ca,
// Danh sách phiếu — mở sẵn đúng bộ phận đó. Tổ trưởng / vận hành chỉ thấy nhóm của bộ phận mình; quản lý, admin thấy cả 3.
const NHOM = [['Sản xuất', /s[aả]n xu[aấ]t/i, 'sanxuat'], ['Đóng gói', /[dđ][oó]ng g[oó]i/i, 'doc'], ['Kỹ thuật', /k[yỹ] thu[aậ]t/i, 'kythuat']];
export function nhomBoPhan() {
  const bps = cat.boPhan();
  return NHOM.map(([t, re, i]) => ({ t, i, bp: bps.find((b) => re.test(b.ten)) })).filter((x) => x.bp);
}
// v1.25: menu theo vai trò. Vận hành / Tổ trưởng / Tổ phó chỉ thấy phiếu của bộ phận mình + Hướng dẫn, Góp ý, Tài khoản.
// Quản lý / Admin: Tổng quan, Lỗi, Theo dõi (danh sách phiếu, giao ca, lịch, báo cáo…), Quản trị, Cá nhân. Kỹ thuật: như trước (bỏ Chỉ số OEE vì đã gộp vào Tổng quan).
const vaiTro = () => S.profile?.vai_tro;
export const laVanHanh = () => vaiTro() === 'van_hanh';
export const laToTruong = () => ['to_truong', 'to_pho'].includes(vaiTro());
/** v1.29: Kế toán nhà máy — chỉ xem Tổng quan (Con người, Sản lượng), Báo cáo giao ca, Xuất dữ liệu */
export const laKeToan = () => vaiTro() === 'ke_toan';
const TRANG_KE_TOAN = ['hom-nay', 'cham-cong', 'giao-ca', 'xuat-du-lieu', 'huong-dan', 'gop-y', 'tai-khoan', 'them'];
/** Vận hành / Tổ trưởng / Tổ phó: không có trang tổng quan */
export const laNguoiNhapPhieu = () => laVanHanh() || laToTruong();
/** Trang mở đầu tiên: người nhập phiếu vào Danh sách phiếu của bộ phận mình, còn lại vào Tổng quan sản xuất */
export function trangDau() {
  if (laKeToan() || !laNguoiNhapPhieu()) return 'hom-nay';
  const bp = S.profile?.bo_phan_id || nhomBoPhan()[0]?.bp.id;
  return `danh-sach${bp ? `?bp=${bp}` : ''}`;
}
const CA_NHAN = () => [
  { sep: 'Cá nhân' },
  { r: 'huong-dan', t: 'Hướng dẫn sử dụng', i: 'help' },
  !laNguoiNhapPhieu() && !laKeToan() && { r: 'cong-thuc', t: 'Công thức chỉ số', i: 'chart' },
  { r: 'gop-y', t: 'Góp ý app', i: 'edit' },
  { r: 'tai-khoan', t: 'Tài khoản', i: 'user' },
];
const NAV = () => {
  if (laKeToan()) {   // v1.29: Kế toán — chỉ xem
    return [
      { r: 'hom-nay', t: 'Tổng quan', tt: 'Tổng quan', i: 'home', tab: true },
      { r: 'giao-ca', t: 'Báo cáo giao ca', tt: 'Giao ca', i: 'users', tab: true },
      { r: 'cham-cong', t: 'Bảng chấm công', tt: 'Chấm công', i: 'cal', tab: true },
      { r: 'xuat-du-lieu', t: 'Xuất dữ liệu', tt: 'Xuất dữ liệu', i: 'download', tab: true },
      ...CA_NHAN(),
    ].filter(Boolean);
  }
  const nhom = nhomBoPhan();
  const kt = (bp) => cat.laKyThuat(bp.id);
  if (laNguoiNhapPhieu()) {
    // 1 bộ phận (người đã gán bộ phận): các mục nằm thẳng ở menu + thanh dưới. Chưa gán bộ phận: giữ nhóm Sản xuất / Đóng gói / Kỹ thuật.
    const phang = nhom.length === 1;
    const muc = ({ t, i, bp }) => [
      !phang && { grp: bp.id, t, i },
      !kt(bp) && can.ghiPhieu() && { r: 'ghi-phieu', bp: bp.id, g: phang ? undefined : bp.id, t: 'Phiếu ghi nhận vận hành máy', tt: 'Ghi phiếu', i: 'plus', tab: phang },
      laToTruong() && { r: 'giao-ca', bp: bp.id, g: phang ? undefined : bp.id, t: 'Phiếu báo cáo giao ca', tt: 'Giao ca', i: 'users', tab: phang },
      { r: 'danh-sach', bp: bp.id, g: phang ? undefined : bp.id, t: 'Danh sách phiếu', tt: 'Danh sách', i: 'list', tab: phang },
    ];
    return [
      ...nhom.flatMap(muc),
      !phang && { r: 'ghi-phieu', t: 'Ghi phiếu', i: 'plus', tab: true, an: true },
      !phang && { r: 'danh-sach', t: 'Danh sách phiếu', tt: 'Danh sách', i: 'list', tab: true, an: true },
      laToTruong() && { sep: 'Kíp của tôi' },
      laToTruong() && { r: 'nhan-su-kip', t: 'Nhân sự kíp của tôi', i: 'users' },
      laToTruong() && { r: 'cham-cong', t: 'Bảng chấm công', i: 'cal' },
      ...CA_NHAN(),
    ].filter(Boolean);
  }
  if (can.moKhoa()) {   // Quản lý + Admin
    return [
      { r: 'hom-nay', t: 'Tổng quan sản xuất', tt: 'Tổng quan', i: 'home', tab: true },
      can.ghiPhieu() && { r: 'ghi-phieu', t: 'Ghi phiếu', i: 'plus', badge: 'nhap' },   // v1.40: Admin / Quản lý vào được phiếu đang ghi dở
      { r: 'loi', t: 'Lỗi cần xử lý', tt: 'Lỗi', i: 'warn', tab: true, badge: 'faults' },
      { sep: 'Theo dõi' },
      { r: 'danh-sach', t: 'Danh sách phiếu', tt: 'Phiếu', i: 'list', tab: true },
      { r: 'giao-ca', t: 'Báo cáo giao ca', i: 'users' },
      { r: 'cham-cong', t: 'Bảng chấm công', i: 'cal' },
      { r: 'lich', t: 'Lịch tháng', i: 'cal' },
      { r: 'bao-cao', t: 'Báo cáo', i: 'print' },
      { r: 'xuat-du-lieu', t: 'Xuất dữ liệu', i: 'download' },
      { sep: 'Quản trị' },
      { r: 'yeu-cau', t: 'Yêu cầu mở khóa', i: 'unlock', badge: 'yc' },
      can.admin() && { r: 'danh-muc', t: 'Danh mục', i: 'gear' },
      { r: 'nhat-ky', t: 'Nhật ký thao tác', i: 'list' },
      can.admin() && { r: 'dung-luong', t: 'Dung lượng & lưu trữ', i: 'chart' },
      can.admin() && { r: 'nhap-du-lieu', t: 'Nhập dữ liệu cũ', i: 'upload' },
      ...CA_NHAN(),
    ].filter(Boolean);
  }
  // Kỹ thuật: giữ như trước (Tổng quan thay cho Hôm nay + Chỉ số OEE)
  const theoBp = nhom.flatMap(({ t, i, bp }) => [{ grp: bp.id, t, i },
    !kt(bp) && can.ghiPhieu() && { r: 'ghi-phieu', bp: bp.id, g: bp.id, t: 'Phiếu ghi nhận vận hành máy', i: 'plus' },
    { r: 'giao-ca', bp: bp.id, g: bp.id, t: 'Phiếu báo cáo giao ca', i: 'users' },
    { r: 'danh-sach', bp: bp.id, g: bp.id, t: 'Danh sách phiếu', i: 'list' }]);
  return [
    { r: 'hom-nay', t: 'Tổng quan sản xuất', tt: 'Tổng quan', i: 'home', tab: true },
    can.ghiPhieu() && { r: 'ghi-phieu', t: 'Ghi phiếu', i: 'plus', tab: true, an: nhom.length > 0 },
    { r: 'loi', t: 'Lỗi cần xử lý', tt: 'Lỗi', i: 'warn', tab: true, badge: 'faults' },
    ...theoBp,
    nhom.length && { sep: 'Theo dõi' },
    { r: 'lich', t: 'Lịch tháng', i: 'cal' },
    !nhom.length && { r: 'danh-sach', t: 'Danh sách phiếu', i: 'list' },
    !nhom.length && { r: 'giao-ca', t: 'Báo cáo giao ca', i: 'users' },
    { r: 'bao-cao', t: 'Báo cáo', i: 'print' },
    { r: 'xuat-du-lieu', t: 'Xuất dữ liệu', i: 'download' },
    ...CA_NHAN(),
  ].filter(Boolean);
};
/** v1.10: các mục cho trang "Thêm" trên điện thoại (mọi mục không nằm ở thanh dưới) */
export const navThem = () => NAV().filter((x) => !x.tab && x.r !== 'tai-khoan');
const hrefOf = (it) => `#/${it.r}${it.bp ? `?bp=${it.bp}` : ''}`;
/** v1.12: nhóm đang mở (Sản xuất / Đóng gói / Kỹ thuật). Nhóm chứa trang đang xem luôn mở. */
export const moNhom = new Set();
/** Vẽ danh sách menu có nhóm thu gọn: header = nút mở / đóng, mục con chỉ hiện khi nhóm mở */
export function navHtml(items, { route, q, badge = () => '', aCls = '', grpCls = 'nav-grp' }) {
  items.filter((it) => it.g && isActive(it, route, q)).forEach((it) => moNhom.add(it.g));
  return items.filter((it) => !it.an && (!it.g || moNhom.has(it.g))).map((it) => (it.sep ? `<div class="nn-label">${esc(it.sep)}</div>`
    : it.grp ? `<button type="button" class="${grpCls}" data-grp="${it.grp}" aria-expanded="${moNhom.has(it.grp)}">${icon(it.i, 20)}<span>${esc(it.t)}</span>${icon(moNhom.has(it.grp) ? 'chevD' : 'chevR', 18)}</button>`
      : `<a href="${hrefOf(it)}" class="${aCls} ${it.g ? 'nav-sub' : ''} ${isActive(it, route, q) ? 'is-active' : ''}">${icon(it.i, 20)}<span>${esc(it.t)}</span>${badge(it)}${aCls ? icon('chevR', 18) : ''}</a>`)).join('');
}
const isActive = (it, route, q) => route === it.r && (it.bp ? q.bp === it.bp : !q.bp || (it.tab && !it.bp));

let faultCount = 0;
let ycCount = 0;   // v1.5: số yêu cầu mở khóa đang chờ duyệt
let cleanup = null;

export function parseHash() {
  const h = location.hash.replace(/^#\/?/, '') || trangDau();
  const [path, qs] = h.split('?');
  const [route, ...rest] = path.split('/');
  return { route, params: rest, q: Object.fromEntries(new URLSearchParams(qs || '')) };
}
export const go = (h) => { location.hash = h; };

function drawNav() {
  const { route, q } = parseHash();
  const items = NAV();
  const badge = (it) => {
    const n = it.badge === 'faults' ? faultCount : it.badge === 'yc' ? ycCount : it.badge === 'nhap' ? drafts.dangDo().length : 0;
    return n ? `<span class="badge-dot">${n > 99 ? '99+' : n}</span>` : '';
  };
  const side = $('#side');
  side.hidden = false;
  side.innerHTML = navHtml(items, { route, q, badge });
  side.onclick = (e) => { const b = e.target.closest('[data-grp]'); if (!b) return; const k = b.dataset.grp; if (moNhom.has(k)) moNhom.delete(k); else moNhom.add(k); drawNav(); };
  const tabs = items.filter((x) => x.tab);
  const more = !tabs.some((t) => isActive(t, route, q));
  const tb = $('#tabbar');
  tb.hidden = false;
  tb.style.gridTemplateColumns = `repeat(${tabs.length + 1}, 1fr)`;
  tb.innerHTML = tabs.map((it) => `<a href="${hrefOf(it)}" class="${isActive(it, route, q) ? 'is-active' : ''}">${icon(it.i, 22)}<span>${esc(it.tt || it.t)}</span>${badge(it)}</a>`).join('')
    + `<a href="#/them" class="${more ? 'is-active' : ''}">${icon('menu', 22)}<span>Thêm</span></a>`;
  // v1.5: chiều cao thanh menu dưới -> thanh nút thao tác nổi đặt ngay phía trên
  requestAnimationFrame(() => document.documentElement.style.setProperty('--tabbar-h', `${tb.offsetHeight || 0}px`));
}

export function drawHeader() {
  const p = S.profile;
  const pend = queue.all().length;
  const net = !S.online
    ? `<span class="hdr-net" title="Phiếu sẽ tự gửi khi có mạng">${icon('wifiOff', 14)}Ngoại tuyến${pend ? ` · ${pend}` : ''}</span>`
    : pend ? `<span class="hdr-net">${icon('sync', 14)}Chờ gửi ${pend}</span>` : '';
  const nm = S.cat && S.nm ? cat.name('nha_may', S.nm) : '';
  // v1.16: nút ? mở hướng dẫn đúng mục của trang đang xem
  const help = p ? `<button type="button" class="hdr-btn" data-help aria-label="Hướng dẫn sử dụng" title="Hướng dẫn sử dụng">${icon('help', 22)}</button>` : '';
  $('#hdrEnd').innerHTML = p ? `${net}${help}<span class="nn-header-user hdr-user">${esc(p.ho_ten)} · ${esc(VAI_TRO[p.vai_tro])}${nm ? ` · ${esc(nm)}` : ''}</span>
    <a class="hdr-btn" href="#/tai-khoan" aria-label="Tài khoản" title="${esc(p.ho_ten)}">${icon('user', 22)}</a>` : net;
  $('#hdrEnd').onclick = async (e) => {
    if (!e.target.closest('[data-help]')) return;
    const { route: r, q } = parseHash();
    if (r === 'huong-dan') return;
    const { mucTheoTrang } = await import('./views/huongdan.js');
    const muc = mucTheoTrang(r, q);
    go(`#/huong-dan${muc ? `?muc=${muc}` : ''}`);
  };
}

export async function refreshFaultBadge() {
  if (!S.online || !S.profile || laKeToan()) return;
  try {
    const list = await fetchOpenFaults();
    const h = cat.caiDat().gio_qua_han || 4;
    faultCount = list.filter((d) => d.tinh_trang !== 'da_xu_ly' && stopAgeHours(d, d.phieu) >= h).length || 0;
    S.openFaults = list;
    if (can.moKhoa()) {
      const { count } = await sb.from('yeu_cau_mo_khoa').select('id', { count: 'exact', head: true }).eq('trang_thai', 'cho_duyet');
      ycCount = count || 0;
    }
    drawNav();
  } catch { /* bỏ qua */ }
}

async function route() {
  if (!S.profile) return;
  let { route: r, params, q } = parseHash();
  if (r !== 'ghi-phieu') dangGhi.xoa();   // v1.40: đã rời trang ghi phiếu thì lần mở sau không tự quay lại
  // v1.25: trang cũ "Chỉ số OEE" đã gộp vào Tổng quan; Vận hành / Tổ trưởng không có trang tổng quan -> về trang đầu của họ
  if (r === 'chi-so') { history.replaceState(null, '', `#/hom-nay${location.hash.includes('?') ? `?${location.hash.split('?')[1]}` : ''}`); ({ route: r, params, q } = parseHash()); }
  if (laNguoiNhapPhieu() && ['hom-nay', 'lich', 'bao-cao', 'xuat-du-lieu'].includes(r)) { go(`#/${trangDau()}`); return; }
  if (laKeToan() && !TRANG_KE_TOAN.includes(r)) { go('#/hom-nay'); return; }   // v1.29: Kế toán chỉ vào các trang xem
  const loader = VIEWS[r] || VIEWS['hom-nay'];
  drawNav();
  try { cleanup?.(); } catch { /* */ }
  cleanup = null;
  const main = $('#main');
  main.onclick = null; main.onchange = null; main.oninput = null;
  main.innerHTML = '<div class="empty">Đang tải…</div>';
  try {
    const mod = await loader();
    cleanup = await mod.render(main, { route: r, params, q }) || null;
  } catch (e) {
    console.error(e);
    // v1.6.1: app vừa được cập nhật trong lúc tab đang mở -> trình duyệt còn giữ file cũ trong bộ nhớ, trộn với file mới
    // ("does not provide an export…", không tải được module). Tự tải lại trang 1 lần để lấy toàn bộ bản mới.
    const doiBan = /does not provide an export|dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(e?.message || '');
    let daThu = false;
    try { daThu = Date.now() - +(sessionStorage.getItem('oee:reload') || 0) < 30000; } catch { /* */ }
    if (doiBan && !daThu && S.online) {
      try { sessionStorage.setItem('oee:reload', String(Date.now())); } catch { /* */ }
      main.innerHTML = '<div class="empty">App vừa có bản mới — đang tải lại…</div>';
      location.reload();
      return;
    }
    main.innerHTML = `<div class="nn-alert nn-alert-danger" role="alert"><span class="nn-alert-icon nn-tone-danger">${icon('fail', 20)}</span>
      <div class="nn-alert-body"><div class="nn-alert-title">Không mở được trang</div><div class="nn-alert-text">${esc(e.message || e)}</div></div></div>`;
  }
  window.scrollTo(0, 0);
}

async function sync(manual) {
  if (!S.online || !S.profile) return;
  const r = await flushQueue();
  if (r.sent) toast(`Đã gửi ${r.sent} phiếu chờ đồng bộ`, 'success');
  if (r.failed) toast(`${r.failed} phiếu không gửi được — mở "Ghi phiếu" để xem lỗi`, 'danger');
  if (manual) await pullDrafts();
  drawHeader();
}

export async function startApp() {
  $('#side').hidden = false; $('#tabbar').hidden = false;
  await loadCatalog().catch((e) => toast(`Không tải được danh mục: ${e.message}`, 'danger'));
  drawHeader(); drawNav();
  window.addEventListener('hashchange', route);
  // v1.40: đang ghi phiếu mà đóng app -> mở lại vào đúng phiếu đó
  const dg = dangGhi.get();
  if (dg && drafts.get(dg) && ['', '#', '#/'].includes(location.hash)) history.replaceState(null, '', `#/ghi-phieu/nhap/${dg}`);
  await route();
  sync(true);
  refreshFaultBadge();
}

async function boot() {
  const theme = lsGet('theme', 'light');
  document.documentElement.dataset.theme = theme;
  if ('serviceWorker' in navigator) {
    // v1.19.3: trang đang mở vẫn chạy mã cũ sau khi có bản mới -> nhắc bấm F5 (tránh báo lỗi theo logic cũ)
    const coBanCu = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (coBanCu) toast('Đã có bản app mới — nhấn F5 (hoặc Ctrl+F5) để dùng bản mới', 'info', 'Cập nhật'); });
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  window.addEventListener('online', () => { S.online = true; drawHeader(); sync(true); refreshFaultBadge(); });
  window.addEventListener('offline', () => { S.online = false; drawHeader(); });
  setInterval(() => { sync(); }, 60000);
  setInterval(() => { refreshFaultBadge(); }, 5 * 60000);

  const main = $('#main');
  if (!configured) {
    main.innerHTML = `<div class="card login"><div class="t-h2">Chưa cấu hình Supabase</div>
      <p>Mở file <span class="nn-mono">js/config.js</span> và điền <b>SUPABASE_URL</b>, <b>SUPABASE_ANON_KEY</b>. Xem hướng dẫn trong <span class="nn-mono">HUONG_DAN_TRIEN_KHAI.md</span>.</p></div>`;
    return;
  }
  const { data } = await sb.auth.getSession();
  S.session = data.session;
  const cachedProfile = lsGet('profile');
  if (S.session || (cachedProfile && !navigator.onLine)) {
    try { await loadProfile(); return startApp(); } catch (e) { toast(e.message, 'danger'); }
  }
  const { render } = await import('./views/login.js');
  render(main);
}

boot();
