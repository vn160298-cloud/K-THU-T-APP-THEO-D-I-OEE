'use strict';
// Tinh toan va doc file. Khong goi may chu, khong dung giao dien.
let D = null, P = {};

// So trong file la so luc xuat file (nap moi tuan). Lenh va dong goi sau luc do duoc cong, tru them.
const localDate = t => { const d = new Date(t); return iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); };
// date: ngay xuat file; ca: so ca cua ngay do da nam trong file (0, 1, 2)
const cutOf = load => { const t = load?.file_time || load?.created_at; return t ? { date: localDate(t), ca: load.data.cut || 0 } : null; };
const afterLine = (cut, it) => !cut || it.date > cut.date || (it.date === cut.date && KIPS.find(k => k.k === it.kip).ca > cut.ca);
const afterPack = (cut, day) => !!cut && (day > cut.date || (day === cut.date && cut.ca < 2));

// ghep danh muc va so lieu moi nhat thanh bang tinh: ban thanh pham thieu, NVL
function derive(cat, loads, today, rush = [], run = {}) {
  const c = cat || { products: {}, tpMap: {}, comps: {}, bom: {}, mat: {}, cfg: { whse: {}, owner: '' } };
  // file don hang nap theo cach cu (4 muc uu tien) thi coi nhu chua nap
  const oldDon = !!loads.don && loads.don.data.v !== 2;
  const don = oldDon ? undefined : loads.don?.data, btpStock = { BC: loads.BC?.data.stock || {}, LL: loads.LL?.data.stock || {} }, nvl = loads.nvl?.data.stock || {};
  const RK = { 'Đơn gấp': 0, 'Rất gấp': 1, 'Gấp': 2, 'Chưa gấp': 3 };
  const need = {}, src = {}, unmapped = [], tpShort = {};
  let nShort = 0;
  const add = (b, n, s) => { need[b] = (need[b] || 0) + n; (src[b] || (src[b] = [])).push(s); };
  const bump = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  // lenh da chay (ngay truoc hom nay, sau luc xuat file): them ton BTP, tru NVL va BTP thanh phan
  const cuts = { don: oldDon ? null : cutOf(loads.don), BC: cutOf(loads.BC), LL: cutOf(loads.LL), nvl: cutOf(loads.nvl) };
  const factor = b => c.products[b]?.unit === 'Gram' ? 1000 : 1;
  const off = d => run.off?.[d] ?? dow(d) === 0;
  const flow = { ran: { BC: {}, LL: {} }, used: { BC: {}, LL: {} }, packed: { BC: {}, LL: {} } }, matUsed = {}, tpPacked = {};
  for (const it of run.items || []) {
    if (!it.code || it.date >= today || off(it.date)) continue;
    const fac = KIPS.find(k => k.k === it.kip).fac, qty = it.qty * factor(it.code);
    if (cuts[fac] && afterLine(cuts[fac], it)) {
      bump(flow.ran[fac], it.code, qty);
      for (const [b, q] of c.comps[it.code] || []) bump(flow.used[fac], b, qty * q);
    }
    if (cuts.nvl && afterLine(cuts.nvl, it)) for (const [m, q] of c.bom[it.code] || []) bump(matUsed, m, qty * q);
  }
  // dong goi: tru vao don gap truoc, phan con lai moi tru vao phan thieu trong file; BTP thi tru het
  const rushLeft = rush.map(o => ({ ...o, qty: +o.qty, left: +o.qty }));
  for (const e of (run.packing || []).slice().sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))) {
    let spare = +e.qty;
    for (const o of rushLeft) {
      if (o.tp !== e.tp || o.left <= 0 || Date.parse(o.created_at) > Date.parse(e.created_at)) continue;
      const take = Math.min(spare, o.left); o.left -= take; spare -= take;
    }
    if (spare > 0 && afterPack(cuts.don, e.day)) bump(tpPacked, e.tp, spare);
    if (afterPack(cuts[e.factory], e.day)) for (const [b, k] of Object.entries(c.tpMap[e.tp] || {})) bump(flow.packed[e.factory], b, +e.qty * k);
  }
  // ton BTP hien tai; nha may nay am thi lay bu nha may kia, van am thi ghi lai de canh bao
  const stockNow = { BC: {}, LL: {} }, negative = {};
  for (const b of new Set(['BC', 'LL'].flatMap(x => [btpStock[x], flow.ran[x], flow.used[x], flow.packed[x]].flatMap(o => Object.keys(o))))) {
    const value = x => (btpStock[x][b] || 0) + (flow.ran[x][b] || 0) - (flow.used[x][b] || 0) - (flow.packed[x][b] || 0);
    let bc = value('BC'), ll = value('LL');
    if (bc < 0) { ll += bc; bc = 0; }
    if (ll < 0) { bc += ll; ll = 0; }
    if (bc < 0) { negative[b] = Math.round(-bc); bc = 0; }
    stockNow.BC[b] = Math.round(bc); stockNow.LL[b] = Math.round(ll);
  }
  for (const r of don?.rows || []) {
    tpShort[r.tp] = r.short;
    const packed = tpPacked[r.tp] || 0, left = Math.max(0, r.short - packed);
    if (left <= 0) continue;
    nShort++;
    const map = c.tpMap[r.tp];
    if (!map) { unmapped.push({ code: r.tp, name: r.name, unit: r.unit, short: left, pr: r.pr }); continue; }
    for (const [b, k] of Object.entries(map)) add(b, left * k, { code: r.tp, name: r.name, unit: r.unit, fc: r.fc, stock: r.stock, fileShort: r.short, packed, short: left, k, btp: Math.round(left * k), days: r.days, pr: r.pr });
  }
  // don gap con lai: cong them vao phan thieu trong file
  const rushQty = {}, byTp = Object.fromEntries((don?.rows || []).map(r => [r.tp, r]));
  for (const o of rushLeft.filter(o => o.left > 0)) {
    const r = byTp[o.tp] || {};
    for (const [b, k] of Object.entries(c.tpMap[o.tp] || {})) {
      bump(rushQty, b, o.left * k);
      add(b, o.left * k, { code: o.tp, name: r.name || o.tp, unit: r.unit || '', fc: null, stock: null, short: o.left, k, btp: Math.round(o.left * k), days: null, pr: 'Đơn gấp', rush: true });
    }
  }
  const info = b => c.products[b] || {};
  const least = list => { const d = list.map(s => s.days).filter(x => x !== null && x !== undefined); return d.length ? Math.min(...d) : null; };
  // thanh phan cua chao: tinh tren phan con phai lam cua ban thanh pham cha
  for (const [parent, list] of Object.entries(c.comps)) {
    const net = Math.max(0, (need[parent] || 0) - (stockNow.BC[parent] || 0) - (stockNow.LL[parent] || 0));
    if (net <= 0) continue;
    // chia phan con phai lam cua cha theo muc gap: ton cua cha phu cho muc gap truoc
    let have = (stockNow.BC[parent] || 0) + (stockNow.LL[parent] || 0);
    const by = {};
    for (const s of src[parent].slice().sort((a, z) => RK[a.pr] - RK[z.pr] || (a.days ?? 999) - (z.days ?? 999))) {
      const take = Math.min(have, s.btp);
      have -= take;
      if (s.btp - take <= 0) continue;
      const x = by[s.pr] || (by[s.pr] = { qty: 0, sources: [] });
      x.qty += s.btp - take; x.sources.push(s);
    }
    if (rushQty[parent]) for (const [b, q] of list) rushQty[b] = (rushQty[b] || 0) + Math.min(net, rushQty[parent]) * q;
    for (const [pr, x] of Object.entries(by)) for (const [b, q] of list) add(b, x.qty * q, { code: parent, name: 'Thành phần của ' + (info(parent).name || parent), unit: info(parent).unit || '', fc: null, stock: null, short: Math.round(x.qty), k: Math.round(q * 100) / 100, btp: Math.round(x.qty * q), days: least(x.sources), pr });
  }
  const products = {};
  const codes = new Set([...Object.keys(need), ...Object.keys(c.products).filter(b => c.products[b].slip)]);
  for (const b of codes) {
    const x = info(b), list = (src[b] || []).slice().sort((a, z) => RK[a.pr] - RK[z.pr] || (a.days ?? 999) - (z.days ?? 999));
    const name = x.name || loads.BC?.data.names?.[b] || loads.LL?.data.names?.[b] || b;
    const qty = x.qty || { LL: [], BC: [] };
    products[b] = { code: b, name, full: x.full || name, unit: x.unit || '', group: x.group || 'Khác', qty, ran: ['LL', 'BC'].filter(f => qty[f].length),
      need: Math.round(need[b] || 0), stockBC: stockNow.BC[b] || 0, stockLL: stockNow.LL[b] || 0,
      parts: { fileBC: btpStock.BC[b] || 0, fileLL: btpStock.LL[b] || 0, ran: (flow.ran.BC[b] || 0) + (flow.ran.LL[b] || 0), used: (flow.used.BC[b] || 0) + (flow.used.LL[b] || 0), packed: (flow.packed.BC[b] || 0) + (flow.packed.LL[b] || 0), negative: negative[b] || 0 },
      lot: x.lot || { LL: '', BC: '' }, notes: x.notes || [],
      rush: Math.round(rushQty[b] || 0), pr: list.length ? list[0].pr : null, days: least(list), src: list };
  }
  const mat = {};
  for (const [m, x] of Object.entries(c.mat)) {
    // tru phan da dung cho lenh da chay: tru hang dat truoc, thieu moi tru hang cho kiem
    const fileOk = nvl[m]?.ok || 0, fileWait = nvl[m]?.wait || 0, used = matUsed[m] || 0;
    mat[m] = { name: x.name, unit: x.unit, fileOk, fileWait, spent: used, ok: Math.max(0, fileOk - used), wait: Math.max(0, fileWait - Math.max(0, used - fileOk)), has: m in nvl };
  }
  // ban thanh pham co he so (hoac la thanh phan): moi tinh duoc phan du
  const rated = new Set([...Object.values(c.tpMap).flatMap(m => Object.keys(m)), ...Object.values(c.comps).flatMap(l => l.map(x => x[0]))]);
  return { today, oldDon, rated, cuts, tpPacked, rush: rushLeft.filter(o => o.left > 0), hasCatalog: !!cat, cfg: c.cfg, month: don?.month?.replace('FC ', '') || '', products, bom: c.bom, mat, unmapped, tpShort, btpStock,
    btpCodes: Object.keys(c.products), mapped: Object.keys(c.tpMap), nShortTP: nShort };
}

/* ---- ma lo: nam + ky hieu + so ---- */
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function lotParts(lot, symbol) {
  const m = String(lot || '').trim().toUpperCase().match(symbol ? new RegExp('^(\\d\\d)' + escRe(symbol) + '(\\d{3,})$') : /^(\d\d)(.+)(\d{3})$/);
  if (!m) return null;
  return symbol ? { yy: m[1], symbol, num: +m[2] } : { yy: m[1], symbol: m[2], num: +m[3] };
}
// Moi ngay co chay mon do tang 1 (hai ca cung ngay chung so), rieng tung san pham va nha may, sang nam moi danh lai 001.
// Chi danh so cho lenh tu hom nay tro di ma lo de trong hoac dang de tu dong; lo go tay va ngay da qua giu nguyen.
function numberLots(items, products, today, isOffDay) {
  const kip = it => KIPS.find(k => k.k === it.kip);
  const order = items.filter(it => it.code && !isOffDay(it.date)).sort((a, b) => a.date.localeCompare(b.date) || kip(a).ca - kip(b).ca);
  const seen = {};   // ky hieu doc tu lo gan nhat, dung khi danh muc chua khai
  for (const it of order) { const p = lotParts(it.lot); if (p) seen[it.code + '|' + kip(it).fac] = p.symbol; }
  const last = {};
  for (const it of order) {
    const fac = kip(it).fac, symbol = products[it.code]?.lot?.[fac] || seen[it.code + '|' + fac];
    if (!symbol) continue;
    const yy = it.date.slice(2, 4), prev = last[symbol];
    if (it.date >= today && (it.lotAuto || !it.lot)) {
      if (!prev) continue;
      const num = prev.yy !== yy ? 1 : prev.date === it.date ? prev.num : prev.num + 1;
      it.lot = yy + symbol + String(num).padStart(3, '0');
      it.lotAuto = '1';
      last[symbol] = { yy, num, date: it.date };
    } else {
      const p = lotParts(it.lot, symbol);
      if (p) last[symbol] = { yy: p.yy, num: p.num, date: it.date };
    }
  }
}

/* ---- kiem tung loai file ---- */
const KINDS = { don: 'Đơn hàng thành phẩm', BC: 'Tồn BTP Bình Chiểu', LL: 'Tồn BTP Lò Lu', nvl: 'Tồn kho NVL (chung)', catalog: 'Danh mục' };
const OK_ST = ['ĐẠT', 'CHỜ KIỂM'];
const clean = h => String(h ?? '').replace(/\s+/g, ' ').trim();
const codeOf = v => String(v ?? '').replace(/\.0$/, '').trim();
function columns(header, need) {
  const map = {};
  header.forEach((h, i) => { const k = clean(h); if (!(k in map)) map[k] = i; });
  const missing = need.filter(n => !(n in map));
  if (missing.length) throw new Error('Thiếu cột: ' + missing.join(', ') + '. Xuất lại file đúng mẫu.');
  return map;
}
function isoDate(v) {
  if (typeof v === 'number') return iso(new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5));
  const m = String(v ?? '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}
// gom canh bao cung loai vao mot dong, liet ke chi tiet ben trong
function checker() {
  const map = new Map();
  return {
    add(level, text, detail) { const x = map.get(text) || map.set(text, { level, text, n: 0, detail: [] }).get(text); x.n++; if (detail) x.detail.push(detail); },
    list() { const rank = { error: 0, warn: 1, info: 2 }; return [...map.values()].sort((a, b) => rank[a.level] - rank[b.level]); }
  };
}

function parseStockRows(rows, col, chk, onRow) {
  let n = 0;
  for (const r of rows) {
    const code = codeOf(r[col['MÃ HÀNG']]);
    if (!code) { chk.add('warn', 'Dòng không có mã hàng, bỏ qua', `Dòng ${r.line}`); continue; }
    n++;
    const raw = r[col['CÓ SẴN']] ?? 0, qty = Number(raw), st = String(r[col['TRẠNG THÁI']] ?? '').trim();
    if (!Number.isFinite(qty) || qty < 0) { chk.add('error', 'Số CÓ SẴN không hợp lệ', `Dòng ${r.line}: ${code}, giá trị "${raw}"`); continue; }
    const hsd = isoDate(r[col['LOTTABLE05']]);
    if (!hsd) chk.add('warn', 'Dòng không đọc được hạn dùng, vẫn tính', `Dòng ${r.line}: ${code}`);
    const expired = hsd && hsd < D.today;
    if (expired) chk.add(st === 'ĐẠT' ? 'warn' : 'info', st === 'ĐẠT' ? 'Lô ghi ĐẠT nhưng đã hết hạn, không tính' : 'Lô đã hết hạn, không tính', `Dòng ${r.line}: ${code}, hạn ${dmy(hsd)}`);
    if (!OK_ST.includes(st)) chk.add('info', `Dòng trạng thái ${st || 'trống'}, không tính`, `Dòng ${r.line}: ${code}`);
    onRow(r, code, expired || !OK_ST.includes(st) ? null : qty, st);
  }
  return n;
}

function parseBtp(rows, fac) {
  const col = columns(rows[0], ['KHO HÀNG', 'MÃ HÀNG', 'TÊN HÀNG', 'TRẠNG THÁI', 'MÃ PALLET', 'CÓ SẴN', 'LOTTABLE05']);
  const chk = checker(), stock = {}, names = {};
  const n = parseStockRows(rows.slice(1), col, chk, (r, code, qty) => {
    const kho = String(r[col['KHO HÀNG']] ?? '');
    if (!kho.startsWith(D.cfg.whse[fac])) { chk.add('error', `Lẫn kho khác, file này chỉ được có kho ${D.cfg.whse[fac]}`, `Dòng ${r.line}: ${kho || 'trống'}`); return; }
    names[code] = String(r[col['TÊN HÀNG']] ?? '');
    if (!D.btpCodes.includes(code)) chk.add('warn', 'Mã chưa có trong danh mục', `${code} ${names[code]}`);
    if (qty === null) return;
    if (qty > 0 && /^(QC|RD)/.test(String(r[col['MÃ PALLET']] ?? ''))) chk.add('info', 'Dòng trên pallet QC, RD vẫn được tính', `Dòng ${r.line}: ${code}, ${fmt(qty)}`);
    stock[code] = (stock[code] || 0) + qty;
  });
  const old = D.btpStock[fac], codes = new Set([...Object.keys(stock), ...Object.keys(old)]);
  const changes = [...codes].map(c => ({ code: c, name: P[c]?.name || names[c] || c, before: old[c] || 0, after: Math.round(stock[c] || 0) }))
    .filter(x => x.before !== x.after).map(x => ({ ...x, before: fmt(x.before), after: fmt(x.after) }));
  const total = Object.values(stock).reduce((a, b) => a + b, 0);
  return { stats: [['Số dòng', fmt(n)], ['Mã BTP còn tồn', fmt(Object.keys(stock).length)], ['Tổng tồn tính được', fmt(total)]], checks: chk.list(), changes, data: { stock: Object.fromEntries(Object.entries(stock).map(([c, v]) => [c, Math.round(v)])), names } };
}

function parseNvl(rows) {
  const col = columns(rows[0], ['CHỦ HÀNG', 'MÃ HÀNG', 'TÊN HÀNG', 'TRẠNG THÁI', 'CÓ SẴN', 'ĐƠN VỊ NHỎ NHẤT', 'LOTTABLE05']);
  const chk = checker(), now = {}, UNIT = { 'Gram': 'GRAM', 'Cái': 'CAI', 'Hũ': 'HU', 'Chai': 'CHAI', 'Kg': 'KG', 'Mét': 'M' };
  const n = parseStockRows(rows.slice(1), col, chk, (r, code, qty, st) => {
    const m = D.mat[code];
    if (String(r[col['CHỦ HÀNG']]).trim() !== D.cfg.owner) { if (m) chk.add('info', 'Hàng của chủ khác, không tính', `Dòng ${r.line}: ${code}, ${r[col['CHỦ HÀNG']]}`); return; }
    const x = now[code] || (now[code] = { ok: 0, wait: 0 });
    const unit = String(r[col['ĐƠN VỊ NHỎ NHẤT']]).trim();
    if (m && unit !== UNIT[m.unit]) { chk.add('error', 'Đơn vị khác định mức', `Dòng ${r.line}: ${code} ghi ${unit}, định mức ${UNIT[m.unit] || m.unit}`); return; }
    if (qty !== null) x[st === 'ĐẠT' ? 'ok' : 'wait'] += qty;
  });
  const all = Object.keys(D.mat);
  for (const c of all) if (!now[c]) chk.add('warn', 'Mã trong định mức không có trong file', `${c} ${D.mat[c].name}`);
  const show = (v, m, unit) => v ? `${fmtU(v.ok, unit)}${v.wait ? ' + ' + fmtU(v.wait, unit) + ' chờ kiểm' : ''} ${uOf(unit).label}` : 'không có';
  const changes = all.map(c => {
    const m = D.mat[c], a = m.has ? { ok: m.fileOk, wait: m.fileWait } : null, b = now[c] || null;
    const same = a && b ? Math.abs(a.ok - b.ok) < .01 && Math.abs(a.wait - b.wait) < .01 : !a && !b;
    return same ? null : { code: c, name: m.name, before: show(a, m, m.unit), after: show(b, m, m.unit) };
  }).filter(Boolean);
  return { stats: [['Số dòng', fmt(n)], ['Mã trong định mức có tồn', `${all.filter(c => now[c]).length}/${all.length}`]], checks: chk.list(), changes, data: { stock: Object.fromEntries(Object.entries(now).map(([c, v]) => [c, { ok: Math.round(v.ok * 1000) / 1000, wait: Math.round(v.wait * 1000) / 1000 }])) } };
}

const fcCols = header => header.map(clean).filter(h => /^FC \d\d\/\d\d$/.test(h));
const nextFc = today => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1); return `FC ${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCFullYear()).slice(2)}`; };
const LEVELS = ['Rất gấp', 'Gấp', 'Chưa gấp'];
// muc gap theo mau cot so ngay ton trong file: do (duoi Min), vang (tren Max), trang
const levelOf = (days, min, max) => days < min ? 'Rất gấp' : days > max ? 'Gấp' : 'Chưa gấp';
const OVER_TEXT = 'Tồn kho vượt dự báo';
// chi doc sheet Report: phan thieu lay dung cot NHU CAU DONG GOI
function parseOrders(report, refreshed, today) {
  const E = 'NHU CẦU ĐÓNG GÓI', STOCK = 'TỒN KHO TP BÌNH CHIỂU';
  const rc = columns(report[0], ['SKU', 'TÊN HÀNG', 'ĐVT', STOCK, E, 'Số Ngày Min', 'Số Ngày Max']);
  const chk = checker();
  if (!refreshed) chk.add('error', 'Không đọc được ngày làm mới Pivot. Trong Excel bấm Data > Refresh All, lưu file rồi nạp lại.');
  else if (refreshed < addDays(today, -1)) chk.add('error', `Pivot làm mới lần cuối ${dmy(refreshed)} nên cột tồn kho đã cũ. Trong Excel bấm Data > Refresh All, lưu file rồi nạp lại.`);
  const months = fcCols(report[0]), at = m => report[0].findIndex(h => clean(h) === m);
  if (!months.length) throw new Error('Sheet Report không có cột FC.');
  const rows = report.slice(1).filter(r => codeOf(r[rc.SKU]));
  // cot E dang tinh theo FC thang nao: thang co nhieu dong khop FC - ton nhat
  const numbers = rows.filter(r => typeof r[rc[E]] === 'number');
  const fits = m => numbers.filter(r => Math.abs(r[rc[E]] - ((Number(r[at(m)]) || 0) - (Number(r[rc[STOCK]]) || 0))) <= 1).length;
  const expected = nextFc(today);
  const next = months.includes(expected) ? expected : months[0];
  let month = months.reduce((best, m) => fits(m) > fits(best) ? m : best, next);
  if (fits(month) < numbers.length * 0.9) month = next;
  if (numbers.length && fits(month) < numbers.length * 0.9) chk.add('warn', `Cột ${E} không bằng FC trừ tồn kho. App vẫn dùng số ở cột này, kiểm lại công thức trong file`);
  else if (month !== expected) chk.add('warn', `Cột ${E} đang tính theo ${month}, không phải tháng kế tiếp (${expected})`);
  const iDays = at(`Số ngày tồn (theo ${month})`);
  const seen = new Set(), now = {}, names = {}, pri = Object.fromEntries(LEVELS.map(k => [k, 0]));
  let nShort = 0, nOver = 0;
  const out = [];
  for (const r of rows) {
    const c = codeOf(r[rc.SKU]);
    if (seen.has(c)) chk.add('error', 'Mã TP bị lặp trong sheet Report', `Dòng ${r.line}: ${c}`);
    seen.add(c); names[c] = String(r[rc['TÊN HÀNG']] ?? '');
    const e = r[rc[E]], fc = Number(r[at(month)]) || 0, stock = Number(r[rc[STOCK]]) || 0;
    if (typeof e !== 'number' && clean(e) !== OVER_TEXT) chk.add('error', `Cột ${E} không phải số`, `Dòng ${r.line}: ${c}, "${clean(e) || 'trống'}"`);
    const short = typeof e === 'number' ? Math.max(0, Math.round(e)) : 0;
    // o so ngay ton de trong trong file (ma ton 0 moi them): khong xep muc gap, coi la Chua gap
    const noDays = iDays >= 0 && (r[iDays] === undefined || r[iDays] === '');
    const days = fc > 0 && !noDays ? stock / (fc / 26) : null;
    now[c] = short;
    const row = { tp: c, name: names[c], unit: String(r[rc['ĐVT']] ?? ''), fc: Math.round(fc), stock: Math.round(stock), short,
      over: short ? 0 : Math.max(0, Math.round(stock - fc)), days: days === null ? null : Math.round(days * 10) / 10, pr: '' };
    out.push(row);
    if (short <= 0) { if (typeof e !== 'number') nOver++; continue; }
    nShort++;
    row.pr = noDays ? 'Chưa gấp' : levelOf(days ?? 0, Number(r[rc['Số Ngày Min']]) || 0, Number(r[rc['Số Ngày Max']]) || 0);
    pri[row.pr]++;
    if (!D.mapped.includes(c)) chk.add('warn', 'Mã TP thiếu nhưng chưa quy đổi được sang BTP', `${c} ${names[c]}: thiếu ${fmt(short)} ${r[rc['ĐVT']]}`);
  }
  const changes = [...new Set([...Object.keys(now), ...Object.keys(D.tpShort)])]
    .filter(c => (now[c] || 0) !== (D.tpShort[c] || 0))
    .map(c => ({ code: c, name: names[c] || c, before: fmt(D.tpShort[c] || 0), after: fmt(now[c] || 0) }));
  return { stats: [['Mã thành phẩm', fmt(seen.size)], ['Đang thiếu', fmt(nShort)], ...LEVELS.map(k => [k, fmt(pri[k])]), ['Vượt dự báo', fmt(nOver)], ['Tính theo', month], ['Pivot làm mới', refreshed ? dmy(refreshed) : 'không rõ']],
    checks: chk.list(), changes, data: { v: 2, month: month, rows: out } };
}

// ---- file danh muc ----
const CATALOG_SHEETS = ['SAN_PHAM', 'QUY_DOI', 'THANH_PHAN', 'DINH_MUC', 'TIET_TRUNG', 'GHI_CHU', 'CAI_DAT', 'LUU_Y'];
async function parseCatalog(wb) {
  const missing = CATALOG_SHEETS.filter(s => !wb.sheets.includes(s));
  if (missing.length) throw new Error('File danh mục thiếu sheet: ' + missing.join(', ') + '.');
  const chk = checker();
  const table = async (sheet, names) => {
    const rows = await wb.rows(sheet);
    const col = columns(rows[0] || [], names);
    return rows.slice(1).map(r => ({ line: r.line, get: k => String(r[col[k]] ?? '').trim(), raw: k => r[col[k]] }));
  };
  const number = (row, key, sheet) => {
    const v = Number(row.raw(key));
    if (!(v > 0)) chk.add('error', `Số không hợp lệ ở sheet ${sheet}, cột ${key}`, `Dòng ${row.line}: "${row.get(key)}"`);
    return v;
  };
  const yes = v => v !== '';
  const products = {}, tpMap = {}, comps = {}, bom = {}, mat = {}, steril = [], colors = {};
  const list = v => v.split(';').map(Number).filter(n => n > 0);
  for (const r of await table('SAN_PHAM', ['Mã BTP', 'Tên trên phiếu', 'Tên đầy đủ', 'ĐVT', 'Nhóm', 'Trên phiếu', 'Màu', 'Tô cả dòng', 'SL hay chạy Lò Lu', 'SL hay chạy Bình Chiểu'])) {
    const c = codeOf(r.get('Mã BTP')); if (!c) continue;
    if (products[c]) chk.add('error', 'Mã BTP bị lặp ở SAN_PHAM', `Dòng ${r.line}: ${c}`);
    products[c] = { name: r.get('Tên trên phiếu') || r.get('Tên đầy đủ') || c, full: r.get('Tên đầy đủ'), unit: r.get('ĐVT'), group: r.get('Nhóm'), slip: yes(r.get('Trên phiếu')),
      qty: { LL: list(r.get('SL hay chạy Lò Lu')), BC: list(r.get('SL hay chạy Bình Chiểu')) },
      lot: { LL: r.get('Ký hiệu lô Lò Lu').toUpperCase(), BC: r.get('Ký hiệu lô Bình Chiểu').toUpperCase() }, notes: r.get('Ghi chú mặc định').split('|').map(s => s.trim()).filter(Boolean) };
    const color = r.get('Màu');
    if (color) { if (!COLORS[color]) chk.add('warn', 'Màu không đúng (cam, xanh, xanhdam), bỏ qua', `Dòng ${r.line}: ${color}`); else colors[c] = { c: color, row: yes(r.get('Tô cả dòng')) }; }
  }
  const known = (c, sheet, line) => { if (!products[c]) chk.add('warn', `Mã BTP ở sheet ${sheet} không có trong SAN_PHAM`, `Dòng ${line}: ${c}`); };
  for (const r of await table('QUY_DOI', ['Mã TP', 'Mã BTP', 'Hệ số'])) {
    const tp = codeOf(r.get('Mã TP')), b = codeOf(r.get('Mã BTP')); if (!tp || !b) continue;
    known(b, 'QUY_DOI', r.line); (tpMap[tp] || (tpMap[tp] = {}))[b] = number(r, 'Hệ số', 'QUY_DOI');
  }
  for (const r of await table('THANH_PHAN', ['Mã BTP', 'Mã BTP thành phần', 'Lượng'])) {
    const b = codeOf(r.get('Mã BTP')), c = codeOf(r.get('Mã BTP thành phần')); if (!b || !c) continue;
    known(c, 'THANH_PHAN', r.line); (comps[b] || (comps[b] = [])).push([c, number(r, 'Lượng', 'THANH_PHAN')]);
  }
  for (const r of await table('DINH_MUC', ['Mã BTP', 'Mã NVL', 'Tên NVL', 'ĐVT', 'Định mức'])) {
    const b = codeOf(r.get('Mã BTP')), m = codeOf(r.get('Mã NVL')); if (!b || !m) continue;
    known(b, 'DINH_MUC', r.line); (bom[b] || (bom[b] = [])).push([m, number(r, 'Định mức', 'DINH_MUC')]);
    if (mat[m] && mat[m].unit !== r.get('ĐVT')) chk.add('error', 'Một mã NVL có 2 đơn vị tính', `Dòng ${r.line}: ${m}`);
    mat[m] = { name: r.get('Tên NVL'), unit: r.get('ĐVT') };
  }
  for (const r of await table('TIET_TRUNG', ['Mã BTP', 'Nhà máy', 'Chương trình'])) {
    const c = codeOf(r.get('Mã BTP')), nm = r.get('Nhà máy'); if (!c) continue;
    if (!FAC[nm]) { chk.add('error', 'Nhà máy phải là BC hoặc LL', `TIET_TRUNG dòng ${r.line}`); continue; }
    steril.push({ code: c, name: products[c]?.name || c, nm, prog: r.get('Chương trình') });
  }
  const lines = async (sheet, col) => (await table(sheet, [col])).map(r => r.get(col)).filter(Boolean);
  const set = Object.fromEntries((await table('CAI_DAT', ['Khóa', 'Giá trị'])).map(r => [r.get('Khóa'), r.get('Giá trị')]));
  for (const k of ['whse_BC', 'whse_LL', 'whse_TP', 'owner']) if (!set[k]) chk.add('error', 'Sheet CAI_DAT thiếu khóa', k);
  const schedule = [], orders = [];
  if (wb.sheets.includes('LICH')) for (const r of await table('LICH', ['Ngày', 'Kíp', 'Mã BTP', 'Tên', 'Sản lượng', 'Mã lô', 'Ghi chú'])) {
    const day = isoDate(r.raw('Ngày')), kip = r.get('Kíp').toUpperCase();
    if (!day || !['A', 'B', 'C', 'D'].includes(kip)) { chk.add('error', 'Sheet LICH: ngày hoặc kíp không đúng', `Dòng ${r.line}`); continue; }
    schedule.push({ day, kip, code: codeOf(r.get('Mã BTP')), name: r.get('Tên'), qty: number(r, 'Sản lượng', 'LICH'), lot: r.get('Mã lô'), note: r.get('Ghi chú') });
  }
  if (wb.sheets.includes('SO_LENH')) for (const r of await table('SO_LENH', ['Ngày', 'Nhà máy', 'Số lệnh'])) {
    const day = isoDate(r.raw('Ngày')), nm = r.get('Nhà máy');
    if (day && FAC[nm] && r.get('Số lệnh')) orders.push({ day, factory: nm, value: r.get('Số lệnh') });
  }
  const programs = wb.sheets.includes('CT_TIET_TRUNG') ? await lines('CT_TIET_TRUNG', 'Chương trình') : null;
  const data = {
    catalog: { products, tpMap, comps, bom, mat, cfg: { whse: { BC: set.whse_BC, LL: set.whse_LL, TP: set.whse_TP }, owner: set.owner } },
    settings: { steril, notes: await lines('GHI_CHU', 'Ghi chú'), colors, footNotes: (await lines('LUU_Y', 'Lưu ý')).join('\n'), signer: set.signer,
      form: { company: set.company, code: set.form_code, version: set.form_version, date: set.form_date } },
    schedule, orders
  };
  if (programs) data.settings.programs = programs;
  return { stats: [['Bán thành phẩm', fmt(Object.keys(products).length)], ['Mã TP có hệ số', fmt(Object.keys(tpMap).length)], ['Nguyên liệu, bao bì', fmt(Object.keys(mat).length)], ['Lệnh lịch sẵn có', fmt(schedule.length)]], checks: chk.list(), changes: null, data };
}
