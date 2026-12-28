'use strict';
// Trang thai, ve man hinh, dong bo voi may chu, khoi dong.
const CFG = window.APP_CONFIG || {};
const PREF_KEY = 'kh-giao-dien';
const PREFS = ['fac', 'showAll', 'view', 'nvlMode', 'nvlAll', 'slipFac', 'packFac'];
const HISTORY_DAYS = 400;

let ME = null;          // ho so nguoi dang dang nhap
let server = null;      // ban sao du lieu dang co tren may chu, de biet da doi gi
let lastStamp = null;
let syncing = false, syncAgain = false, settingsTimer = 0, pollTimer = 0;

function freshState() {
  return {
    week: weekStartOf(todayISO()), fac: 'all', showAll: false, view: 'plan', nvlMode: 'board', nvlAll: false, slipFac: 'LL', slipDay: '',
    items: [], down: {}, off: {}, orders: {}, undo: null, issued: {},
    steril: [], notes: [], colors: {}, footNotes: '', signer: '', form: { company: '', code: '', version: '', date: '' }, signDate: todayISO(),
    loads: {}, history: [], users: [], authLog: [], rush: [], rushMissing: false, tpFilter: 'short', packing: [], packMissing: false, packDay: todayISO(), packFac: 'BC', programs: null, day: todayISO(), mob: 'lich'
  };
}
let S = freshState();

const me = () => ME;
const can = what => !!ME && !!ROLES[ME.role][what];

/* ---- luu va dong bo ---- */
const lineRow = it => ({
  id: it.id, day: it.date, kip: it.kip, code: it.code || '', name: it.name || '', qty: it.qty, lot: it.lot || '', note: it.note || '', steril: it.steril ?? null,
  hand: Object.fromEntries([...HAND.map(([f]) => [f, it[f] || '']), ['lotAuto', it.lotAuto || '']].filter(x => x[1]))
});
const fromRow = r => ({ id: r.id, date: r.day, kip: r.kip, code: r.code, name: r.name, qty: +r.qty, lot: r.lot, note: r.note, steril: r.steril, ...(r.hand || {}) });
// programs chi ghi khi Quan tri da sua danh sach, de nguoi khac luu cuoi phieu khong dung toi
const settingsData = () => ({ steril: S.steril, notes: S.notes, colors: S.colors, footNotes: S.footNotes, signer: S.signer, form: S.form, ...(S.programs ? { programs: S.programs } : {}) });

function diff() {
  const p = { upsert: [], remove: [], down_add: [], down_del: [], days: [], orders: [] };
  const seen = new Set();
  for (const it of S.items) {
    seen.add(it.id);
    const row = lineRow(it), old = server.lines.get(it.id);
    if (!old || old.json !== JSON.stringify(row)) p.upsert.push({ ...row, rev: old ? old.rev : null });
  }
  for (const [id, old] of server.lines) if (!seen.has(id)) p.remove.push({ id, rev: old.rev });
  const slot = key => { const [day, kip] = key.split('|'); return { day, kip }; };
  for (const k of Object.keys(S.down)) if (!server.down.has(k)) p.down_add.push(slot(k));
  for (const k of server.down) if (!S.down[k]) p.down_del.push(slot(k));
  for (const [day, off] of Object.entries(S.off)) if (server.off[day] !== off) p.days.push({ day, off });
  for (const k of new Set([...Object.keys(S.orders), ...Object.keys(server.orders)])) {
    if (String(S.orders[k] ?? '') !== String(server.orders[k] ?? '')) { const [day, factory] = k.split('|'); p.orders.push({ day, factory, value: String(S.orders[k] ?? '') }); }
  }
  return p;
}
const isEmpty = p => Object.values(p).every(x => !x.length);
const dirty = () => !!server && can('edit') && (syncing || !isEmpty(diff()) || JSON.stringify(settingsData()) !== server.settings);

async function sync() {
  if (!server || !can('edit')) return;
  if (syncing) { syncAgain = true; return; }
  const p = diff();
  if (isEmpty(p)) return;
  syncing = true;
  try {
    const revs = await DB.apply(p);
    for (const row of p.upsert) { const { rev, ...rest } = row; server.lines.set(row.id, { json: JSON.stringify(rest), rev: revs[row.id] }); }
    for (const row of p.remove) server.lines.delete(row.id);
    for (const x of p.down_add) server.down.add(x.day + '|' + x.kip);
    for (const x of p.down_del) server.down.delete(x.day + '|' + x.kip);
    for (const x of p.days) server.off[x.day] = x.off;
    for (const x of p.orders) { const k = x.day + '|' + x.factory; if (x.value) server.orders[k] = x.value; else delete server.orders[k]; }
  } catch (e) {
    syncAgain = false;
    await recover(e);
  } finally {
    syncing = false;
  }
  if (syncAgain) { syncAgain = false; await sync(); }
}
async function saveSettings() {
  if (!server || !can('edit') || !D.hasCatalog) return true;
  const json = JSON.stringify(settingsData());
  if (json === server.settings) return true;
  try {
    server.settingsRev = await DB.saveSettings(JSON.parse(json), server.settingsRev);
    server.settings = json;
    return true;
  } catch (e) { await recover(e); return false; }
}
async function recover(e) {
  const clash = /conflict|duplicate/i.test(e.message || '');
  toast(clash ? 'Người khác vừa sửa mục này. Đã tải lại, hãy làm lại thao tác.' : 'Chưa lưu được: ' + (e.message || 'mất kết nối') + '. Đã tải lại số trên máy chủ.');
  S.undo = null;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  try { await reload(); render(); } catch (err) { toast('Không kết nối được máy chủ. Thao tác vừa rồi chưa được lưu.'); }
}
function save() {
  try {
    // Dong goi bi khoa vao nha may cua minh: khong ghi bo loc do cho nguoi dung sau tren cung may
    const old = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    const keep = PREFS.filter(k => !(ME?.factory && (k === 'fac' || k === 'slipFac')));
    localStorage.setItem(PREF_KEY, JSON.stringify({ ...old, ...Object.fromEntries(keep.map(k => [k, S[k]])) }));
  } catch (e) { /* khong sao */ }
  sync();
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(saveSettings, 700);
}

// tinh lai ca khi sua lich: lenh ngay da qua lam doi ton BTP va NVL
function recompute() {
  D = derive(S.loads.catalog?.data.catalog || null, S.loads, todayISO(), S.rush, { items: S.items, off: S.off, packing: S.packing });
  P = D.products;
}

/* ---- tai du lieu ---- */
async function reload() {
  const stampNow = await DB.stamp();
  const from = addDays(todayISO(), -HISTORY_DAYS);
  const stockKinds = ME.role === 'pack' ? [] : ['don', 'BC', 'LL', 'nvl'];
  const [sched, catalog, history, ...stocks] = await Promise.all([DB.schedule(from), DB.latest('catalog'), ME.role === 'pack' ? [] : DB.history(), ...stockKinds.map(k => DB.latest(k))]);
  const loads = { catalog };
  stockKinds.forEach((k, i) => { loads[k] = stocks[i]; });
  let rush = [];
  S.rushMissing = false;
  if (ME.role !== 'pack') {
    // chua chay file SQL 05 thi van dung duoc phan con lai cua app
    try { rush = await DB.rush(); } catch (e) { if (/rush_orders|schema cache|does not exist/i.test(e.message || '')) S.rushMissing = true; else throw e; }
  }
  S.rush = rush.map(x => ({ ...x, qty: +x.qty }));
  let packing = [];
  S.packMissing = false;
  if (ME.role !== 'pack') {
    try { packing = await DB.packing(addDays(todayISO(), -120)); } catch (e) { if (/packing|schema cache|does not exist/i.test(e.message || '')) S.packMissing = true; else throw e; }
  }
  S.packing = packing.map(x => ({ ...x, qty: +x.qty }));
  S.loads = loads;
  S.history = history;
  S.items = sched.lines.map(fromRow);
  S.down = Object.fromEntries(sched.down.map(x => [x.day + '|' + x.kip, true]));
  S.off = Object.fromEntries(sched.days.map(x => [x.day, x.off]));
  S.orders = Object.fromEntries(sched.orders.map(x => [x.day + '|' + x.factory, x.value]));
  S.issued = {};
  for (const x of sched.issued) (S.issued[x.week + '|' + x.factory] || (S.issued[x.week + '|' + x.factory] = [])).push(x.snapshot);
  const set = sched.settings?.data || catalog?.data.settings;
  if (set) {
    const copy = JSON.parse(JSON.stringify(set));
    Object.assign(S, { steril: copy.steril || [], notes: copy.notes || [], colors: copy.colors || {}, footNotes: copy.footNotes || '', signer: copy.signer || '', form: copy.form || S.form, programs: copy.programs || null });
  }
  recompute();
  server = {
    lines: new Map(sched.lines.map(r => [r.id, { json: JSON.stringify(lineRow(fromRow(r))), rev: r.rev }])),
    down: new Set(Object.keys(S.down)), off: { ...S.off }, orders: { ...S.orders },
    // chua co dong cai dat tren may chu thi lan sau sua se tao moi
    settings: JSON.stringify(settingsData()), settingsRev: sched.settings ? sched.settings.rev : null
  };
  lastStamp = stampNow;
  $('prodList').innerHTML = Object.values(P).sort((a, b) => a.name.localeCompare(b.name, 'vi')).map(x => `<option value="${esc(x.name)}">${x.code}</option>`).join('');
}

/* ---- ve ---- */
function dataLine() {
  if (ME.role === 'pack') return '';
  const warn = t => `<span class="warn">${icon('warn', 14)}${t}</span>`;
  if (!D.hasCatalog) return warn('Chưa có danh mục. Quản trị nạp file danh mục ở tab Nạp file.');
  if (D.oldDon) return warn('File đơn hàng đang lưu được nạp theo cách cũ. Nạp lại file đơn hàng.');
  // nap moi tuan vao thu 6: nhac khi lan nap moi nhat cu hon thu 6 gan nhat
  const today = todayISO(), friday = addDays(today, -((dow(today) + 2) % 7));
  const old = [];
  const parts = [['don', 'Đơn hàng'], ['BC', 'Tồn BTP BC'], ['LL', 'Tồn BTP LL'], ['nvl', 'Tồn NVL']].map(([k, label]) => {
    const x = S.loads[k];
    if (!x) { old.push(label); return `${label}: chưa nạp`; }
    if (iso(new Date(x.created_at)) < friday) old.push(label);
    return `${label} ${stamp(x.created_at)}`;
  });
  return (old.length ? warn(`Chưa nạp file tuần này (thứ 6 ${dm(friday)}): ` + old.join(', ') + '.') + ' ' : '') + 'Đang dùng: ' + parts.join(' · ') + (D.month ? ` · dự báo tháng ${D.month}` : '');
}
function render() {
  $('boot').hidden = true;
  $('login').hidden = !!ME; $('app').hidden = !ME; $('acct').hidden = !ME;
  if (!ME) return;
  recompute();
  numberLots(S.items, P, D.today, isOff);
  const role = ROLES[ME.role];
  if (!role.tabs.includes(S.view)) S.view = role.tabs[0];
  if (ME.factory) { S.fac = ME.factory; S.slipFac = ME.factory; }
  document.body.classList.toggle('ro', !role.edit);
  document.querySelectorAll('#views button').forEach(b => { b.hidden = !role.tabs.includes(b.dataset.view); b.setAttribute('aria-selected', String(b.dataset.view === S.view)); });
  $('facSeg').hidden = !!ME.factory; $('sFac').hidden = !!ME.factory;
  $('openSend').hidden = !role.send;
  $('backup').hidden = !role.edit;
  $('addRush').hidden = !role.rush;
  document.querySelector('#viewSlip details').hidden = !role.edit;
  $('acct').innerHTML = `<span class="acct-full">${esc(ME.name)} · ${role.name}</span><span class="acct-short">${esc(ME.code)}</span> ▾`;
  $('acct').setAttribute('aria-label', `Tài khoản ${ME.name}`);
  for (const v of ['plan', 'tp', 'dg', 'nvl', 'slip', 'load', 'catalog', 'users']) $('view' + v[0].toUpperCase() + v.slice(1)).hidden = S.view !== v;
  $('dataLine').innerHTML = dataLine();
  renderBoard();
  if (ME.role !== 'pack') { renderList(); renderNvl(); }
  document.querySelector('#viewPlan aside').hidden = ME.role === 'pack';
  if (S.view === 'slip') renderSlip();
  if (S.view === 'load') renderLoad();
  if (S.view === 'catalog') renderCatalogView();
  if (S.view === 'tp') renderTp();
  if (S.view === 'dg') renderPack();
  if (S.view === 'users') renderUsers();
  renderTabbar();
  save();
}
$('views').onclick = e => {
  const b = e.target.closest('[data-view]');
  if (!b) return;
  S.view = b.dataset.view;
  if (S.view === 'users') loadUsers();
  render();
};

/* ---- dien thoai: thanh duoi man hinh ---- */
const phone = window.matchMedia('(max-width: 700px)');
phone.addEventListener('change', () => { if (ME) render(); });
const VIEW_NAMES = { plan: 'Lịch tuần', tp: 'Thành phẩm', dg: 'Đóng gói', nvl: 'NVL thiếu', slip: 'Phiếu xuất', load: 'Nạp file', catalog: 'Danh mục', users: 'Tài khoản' };
function renderTabbar() {
  const tabs = ROLES[ME.role].tabs, main = ['plan', 'catalog'];
  const on = { lich: S.view === 'plan' && S.mob === 'lich', thieu: S.view === 'plan' && S.mob === 'thieu', dm: S.view === 'catalog' };
  on.more = !on.lich && !on.thieu && !on.dm;
  $('tabbar').hidden = false;
  document.querySelectorAll('#tabbar button').forEach(b => {
    const t = b.dataset.tab;
    b.hidden = (t === 'thieu' && ME.role === 'pack') || (t === 'dm' && !tabs.includes('catalog')) || (t === 'more' && !tabs.some(v => !main.includes(v)));
    b.setAttribute('aria-current', String(!!on[t]));
  });
  document.body.classList.toggle('mob-thieu', S.mob === 'thieu');
}
function goView(v) {
  S.view = v;
  if (v === 'users') loadUsers();
  render();
  window.scrollTo(0, 0);
}
$('tabbar').onclick = e => {
  const t = e.target.closest('[data-tab]')?.dataset.tab;
  if (!t) return;
  if (t === 'lich' || t === 'thieu') { S.mob = t; goView('plan'); }
  else if (t === 'dm') goView('catalog');
  else {
    $('moreBody').innerHTML = ROLES[ME.role].tabs.filter(v => v !== 'plan' && v !== 'catalog').map(v => `<button class="nn-btn nn-btn-secondary nn-btn-lg" data-go="${v}">${VIEW_NAMES[v]}</button>`).join('');
    $('moreDlg').showModal();
  }
};
$('moreBody').onclick = e => { const v = e.target.closest('[data-go]')?.dataset.go; if (v) { $('moreDlg').close(); goView(v); } };
$('moreClose').onclick = () => $('moreDlg').close();

/* ---- may khac sua thi tu tai lai ---- */
async function poll() {
  if (!ME || document.hidden) return;
  if (expired()) { await logout(); return; }
  if (dirty() || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
  try {
    const profile = await DB.profile();
    if (!profile || !profile.active) { await logout(); return; }
    ME = profile;
    const n = await DB.stamp();
    if (n === lastStamp && D.today === todayISO()) return;
    const before = JSON.stringify([...server.lines.values()].map(x => x.json).sort());
    if (dirty()) return;
    await reload();
    S.undo = null;
    render();
    if (before !== JSON.stringify([...server.lines.values()].map(x => x.json).sort())) toast('Lịch vừa được cập nhật.');
  } catch (e) { /* mat mang: thu lai lan sau */ }
}
document.addEventListener('visibilitychange', poll);
window.addEventListener('focus', poll);
window.addEventListener('beforeunload', e => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });

/* ---- khoi dong ---- */
async function enter() {
  const profile = await DB.profile();
  if (!profile || !profile.active) {
    await DB.signOut();
    showLogin('Tài khoản đã khóa hoặc chưa được cấp quyền. Báo Quản trị.');
    return;
  }
  ME = profile;
  S = freshState();
  try { Object.assign(S, JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); } catch (e) { /* dung mac dinh */ }
  if (ME.factory) S.fac = ME.factory; else if (!['all', 'BC', 'LL'].includes(S.fac)) S.fac = 'all';
  await reload();
  render();
  clearInterval(pollTimer);
  pollTimer = setInterval(poll, 20000);
  if (ME.must_change_pin) openPin(true);
}
async function boot() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
  if (!CFG.SUPABASE_URL || !CFG.SUPABASE_KEY || /DIEN_/.test(CFG.SUPABASE_URL + CFG.SUPABASE_KEY)) {
    showLogin('Chưa cấu hình: điền địa chỉ và khóa Supabase vào js/config.js.');
    return;
  }
  try {
    DB.init(CFG);
    if (await DB.session()) {
      if (expired()) { await DB.signOut(); showLogin(''); } else await enter();
    } else showLogin('');
  } catch (e) {
    showLogin('Không kết nối được máy chủ. Kiểm tra mạng rồi tải lại trang.');
  }
}
boot();
