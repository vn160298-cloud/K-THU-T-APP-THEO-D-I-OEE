// v1.26 — dashboard 10 thẻ (views/dashboard.js) + bảng chi tiết bên dưới.
// v1.25 — TỔNG QUAN SẢN XUẤT (gộp trang Hôm nay + Chỉ số OEE): chỉ số OEE, A, P, Q, TEEP, OPE, MTBF, MTTR, 6 tổn thất lớn, Pareto,
// trạng thái dây chuyền / máy theo ca, lỗi đang mở, phiếu đã ghi — có bộ lọc và xuất báo cáo theo bộ lọc. Mặc định: hôm nay.
import { S, sb, cat, can, errText, fetchOpenFaults } from '../api.js';
import { xepHangOEE, loadCalc, groupEntries, donViOEE } from '../data.js';
import { aggregate, teep, loading, pareto } from '../kpi.js';
import { esc, icon, today, addDays, daysBetween, fmtDate, fmtNum, fmtPct, fmtMin, fmtDateTime, hm, nowHM, stopAgeHours, NHOM_TT, TINH_TRANG, TRANG_THAI_PHIEU, oeeBadge, xlsxSheet, badge } from '../lib.js';
import { $, rangeField, selectField, comboField, toast } from '../ui.js';
import { go } from '../app.js';
import { offlineNote, bangPhieuHtml, soPhieuDuKien, shiftsOf } from './today.js';
import { dashboardHtml, dashboardBind } from './dashboard.js';
import { queue } from '../store.js';
import { ganTongQuanNgay } from './tq_ngay.js';   // v1.29: Con người + Sản xuất + Đóng gói theo ngày

let unbind = null; // gỡ tooltip / bộ quan sát kích thước của dashboard khi vẽ lại hoặc rời trang
const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1000) / 10); // tỷ lệ -> % 1 số lẻ

export async function render(main, { q }) {
  // v1.29: Kế toán chỉ thấy Con người + Sản lượng (không OEE, lỗi, dừng máy)
  if (can.keToan()) {
    main.innerHTML = '<div class="page-head"><div><div class="t-page">Tổng quan</div><div class="muted">Con người (chấm công, tăng ca) · Sản lượng Sản xuất / Đóng gói</div></div></div><div data-ngay></div>';
    const kt = ganTongQuanNgay(main.querySelector('[data-ngay]'), { nm: S.nm, gioiHan: true });
    return () => kt.destroy();
  }
  const canAll = can.adminTong();
  const st = { from: q.from || q.d || today(), to: q.to || q.d || today(), nm: canAll ? '' : S.nm, kv: '', bp: '', may: '', sp: '' };
  const multi = () => !st.nm;                       // đang xem nhiều nhà máy
  const inNm = (r) => !st.nm || r.nha_may_id === st.nm;
  const suffix = (r) => (multi() ? ` · ${S.cat.byId.nha_may[r.nha_may_id]?.ten || ''}` : '');

  const optsKv = () => S.cat.khu_vuc.filter((k) => k.hoat_dong && inNm(k)).map((k) => ({ value: k.id, label: k.ten + suffix(k) }));
  const optsBp = () => S.cat.bo_phan.filter((b) => b.hoat_dong && inNm(b)).map((b) => ({ value: b.id, label: b.ten + suffix(b) }));
  const machineList = (ignoreMay) => S.cat.may.filter((m) => m.hoat_dong && inNm(m) && (!st.kv || m.khu_vuc_id === st.kv) && (!st.bp || m.bo_phan_id === st.bp) && (ignoreMay || !st.may || m.id === st.may));
  const optsMay = () => machineList(true).map((m) => ({ value: m.id, label: `${m.ma} · ${m.ten}${suffix(m)}` }));
  const optsSp = () => {
    const seen = new Map();
    for (const s of S.cat.san_pham) if (s.hoat_dong && inNm(s) && !seen.has(s.ma)) seen.set(s.ma, s);
    return [...seen.values()].map((s) => ({ value: s.ma, label: s.ten, sub: s.ma }));
  };

  main.innerHTML = `<div class="page-head"><div><div class="t-page">Tổng quan sản xuất</div><div class="muted" data-sub>OEE · TEEP · OPE · MTBF · MTTR · 6 tổn thất lớn · trạng thái dây chuyền / máy · lỗi đang mở</div></div>
    <div class="nn-row no-print" style="padding:0">${can.ghiPhieu() ? `<a class="nn-btn nn-btn-primary nn-btn-lg" href="#/ghi-phieu/moi">${icon('plus', 20)}Ghi phiếu mới</a>` : ''}<a class="nn-btn nn-btn-ghost nn-btn-lg" href="#/cong-thuc">${icon('help', 18)}Công thức</a><button class="nn-btn nn-btn-secondary nn-btn-lg" data-xlsx>${icon('download', 18)}Xuất Excel</button>
    <button class="nn-btn nn-btn-primary nn-btn-lg" data-print>${icon('print', 18)}In / Lưu PDF</button></div></div>
    <div data-ngay></div>
    <div class="db-sec-h no-print" style="margin-top:var(--space-6)"><h2>Hiệu suất thiết bị và vận hành</h2><span>Theo bộ lọc khoảng ngày bên dưới</span></div>
    <div class="filters no-print" data-f></div>
    <div class="print-only" data-ph></div>
    <div data-body><div class="empty">Đang tải…</div></div>`;

  const fNm = canAll ? selectField({ label: 'Nhà máy', size: 'md', placeholder: 'Tất cả nhà máy', value: st.nm, options: S.cat.nha_may.map((n) => ({ value: n.id, label: n.ten })),
    onChange: (v) => { st.nm = v; st.kv = st.bp = st.may = st.sp = ''; syncOpts(); load(); ngay.setNm(v); } }) : null;
  const fKv = selectField({ label: 'Khu vực', size: 'md', placeholder: 'Tất cả khu vực', options: optsKv(), onChange: (v) => { st.kv = v; syncOpts(); draw(); } });
  const fBp = selectField({ label: 'Bộ phận', size: 'md', placeholder: 'Tất cả bộ phận', options: optsBp(), onChange: (v) => { st.bp = v; syncOpts(); draw(); } });
  const fMay = comboField({ label: 'Máy', size: 'md', placeholder: 'Tất cả máy', options: optsMay(), onChange: (v) => { st.may = v; draw(); } });
  const fSp = comboField({ label: 'Sản phẩm', size: 'md', placeholder: 'Tất cả sản phẩm', options: optsSp(), onChange: (v) => { st.sp = v; draw(); } });
  $('[data-f]', main).append(
    rangeField({ from: st.from, to: st.to, onChange: (a, b) => { st.from = a; st.to = b; load(); } }),
    ...(fNm ? [fNm] : []), fKv, fBp, fMay, fSp);

  function syncOpts() {
    fKv.setOptions(optsKv(), st.kv); st.kv = fKv.input.value;
    fBp.setOptions(optsBp(), st.bp); st.bp = fBp.input.value;
    const may = optsMay();
    if (st.may && !may.some((o) => o.value === st.may)) st.may = '';
    fMay.setOptions(may, st.may);
    const sp = optsSp();
    if (st.sp && !sp.some((o) => o.value === st.sp)) st.sp = '';
    fSp.setOptions(sp, st.sp);
  }

  const ngay = ganTongQuanNgay(main.querySelector('[data-ngay]'), { nm: st.nm, gioiHan: false });   // v1.29
  let data = [], dataAll = [], faults = [], giaoNhap = null, view = null;
  // Số báo cáo giao ca còn ở trạng thái nháp trong khoảng đang xem (thẻ "Việc tồn đọng"); lỗi thì bỏ qua, hiện "—"
  async function demGiaoNhap() {
    let q = sb.from('giao_ca').select('id, bo_phan_id').eq('trang_thai', 'nhap').gte('ngay', st.from).lte('ngay', st.to);
    if (st.nm) q = q.eq('nha_may_id', st.nm);
    const { data: d, error } = await q;
    if (error) throw error;
    return d.filter((g) => !st.bp || g.bo_phan_id === st.bp).length;
  }
  async function load() {
    const body = $('[data-body]', main);
    if (!S.online) { body.innerHTML = offlineNote(); return; }
    body.innerHTML = '<div class="empty">Đang tải…</div>';
    try {
      // v1.26: nạp rộng hơn khoảng đang xem để so với kỳ trước (cùng độ dài), 7 ngày gần nhất, xu hướng MTBF 4 tuần, bản đồ nhiệt 14 ngày
      const len = daysBetween(st.from, st.to);
      const wideFrom = [st.from, addDays(st.to, -27), len <= 93 ? addDays(st.from, -len) : st.from].sort()[0];
      [dataAll, faults, giaoNhap] = await Promise.all([loadCalc(wideFrom, st.to, { nm: st.nm, force: true }), fetchOpenFaults(), demGiaoNhap().catch(() => null)]);
      data = dataAll.filter((r) => r.p.ngay >= st.from && r.p.ngay <= st.to);
      draw();
    } catch (e) { body.innerHTML = `<div class="empty">${esc(errText(e))}</div>`; }
  }

  const filterSummary = () => [
    ['Khoảng ngày', st.from === st.to ? fmtDate(st.from) : `${fmtDate(st.from)} – ${fmtDate(st.to)}`],
    ['Nhà máy', st.nm ? cat.name('nha_may', st.nm) : 'Tất cả nhà máy'],
    ['Khu vực', st.kv ? cat.name('khu_vuc', st.kv) : 'Tất cả'],
    ['Bộ phận', st.bp ? cat.name('bo_phan', st.bp) : 'Tất cả'],
    ['Máy', st.may ? cat.mayLabel(st.may) : 'Tất cả'],
    ['Sản phẩm', st.sp ? (optsSp().find((o) => o.value === st.sp)?.label || st.sp) : 'Tất cả'],
  ];

  function draw() {
    unbind?.(); unbind = null;
    const machines = machineList(false);
    const ids = new Set(machines.map((m) => m.id));
    const bySp = ({ p }) => !st.sp || S.cat.byId.san_pham[p.san_pham_id]?.ma === st.sp;
    const sel = (r) => ids.has(r.p.may_id) && bySp(r);
    const rows = data.filter(sel);
    const agg = aggregate(rows.map((r) => r.c));
    const days = daysBetween(st.from, st.to);
    // v1.12 / v1.15: máy phụ trợ (giao ca KT hoặc khai "Phụ trợ") không tính số phiếu / số máy / TEEP / OPE — tính riêng độ sẵn sàng, MTBF, MTTR
    const rowsOEE = rows.filter((r) => !r.c.kt);
    const withData = new Set(rowsOEE.map((r) => r.p.may_id)).size;
    // v1.15: TEEP / Loading / OPE: mỗi dây chuyền tính 1 lần (máy cuối chuyền), máy đơn / theo mẻ 1 lần, bỏ phụ trợ
    const u = donViOEE(rowsOEE), aggU = aggregate(u.rows.map((r) => r.c));
    const T = teep(aggU, days, u.units), LD = loading(aggU, days, u.units);
    const plant = aggregate(donViOEE(data.filter(bySp)).rows.map((r) => r.c)); // OPE toàn nhà máy (hoặc toàn hệ thống)
    const ktRows = rows.filter((r) => r.c.kt), aggKT = aggregate(ktRows.map((r) => r.c)).kt;
    const par = pareto(rows.flatMap((r) => r.p.dung_may || []));
    const nEntries = groupEntries(rowsOEE).length;
    $('[data-ph]', main).innerHTML = `<div class="pr-head"><img src="icons/logo.png" alt="NutriNest"><div class="pr-title">BÁO CÁO TỔNG QUAN SẢN XUẤT</div>
      <div class="t-cap" style="text-align:right">Lập lúc ${fmtDateTime(new Date())}<br>${esc(S.profile.ho_ten)}</div></div>
      <p>${filterSummary().map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v)}`).join(' · ')}</p>`;
    const body = $('[data-body]', main);
    view = null;
    $('[data-sub]', main).textContent = `${st.from === st.to ? fmtDate(st.from) : `${fmtDate(st.from)} – ${fmtDate(st.to)}`} · ${st.nm ? cat.name('nha_may', st.nm) : 'Tất cả nhà máy'}`;

    // ---- số phiếu, lỗi đang mở, trạng thái từng dây chuyền / máy đơn theo ca (ngày cuối của khoảng)
    const entriesAll = groupEntries(rows);
    const openF = faults.filter((f) => ids.has(f.phieu.may_id));
    const lines = S.cat.day_chuyen.filter((l) => l.hoat_dong && inNm(l) && cat.members(l.id).some((x) => ids.has(x.may_id)));
    const singles = machines.filter((m) => !cat.lineOfMay(m.id));
    const pending = queue.all().filter((x) => x.ngay >= st.from && x.ngay <= st.to);
    const pendingHtml = pending.length ? `<div class="nn-alert nn-alert-warning section"><span class="nn-alert-icon nn-tone-warning">${icon('sync', 20)}</span><div class="nn-alert-body"><div class="nn-alert-text">${pending.length} phiếu trong khoảng này đang chờ gửi lên máy chủ — chưa tính vào số liệu</div></div></div>` : '';

    const L = agg.L;
    const lossTotal = L.slice(1).reduce((s, v) => s + v, 0);
    const perMayAll = machines.map((m) => ({ m, a: aggregate(rows.filter((r) => r.p.may_id === m.id).map((r) => r.c)) })).filter((x) => x.a.n);
    const perMay = perMayAll.filter((x) => x.a.nSX).sort((x, y) => (y.a.OEE ?? -1) - (x.a.OEE ?? -1));
    const perKT = perMayAll.filter((x) => x.a.kt.n).sort((x, y) => (x.a.kt.A ?? 2) - (y.a.kt.A ?? 2));
    // OEE dây chuyền = OEE của máy cuối chuyền (cùng tốc độ dây chuyền, đếm sản lượng đạt ở máy cuối)
    const lineRows = S.cat.day_chuyen.filter((l) => l.hoat_dong && inNm(l)).map((l) => {
      const last = cat.lastMay(l.id);
      const mine = rows.filter((r) => r.p.day_chuyen_id === l.id && r.p.may_id === last);
      return { l: { ...l, ten: cat.lineLabel(l) }, last, a: aggregate(mine.map((r) => r.c)), n: mine.length, xanh: S.cat.byId.may[last]?.nguong_xanh, vang: S.cat.byId.may[last]?.nguong_vang };
    }).filter((x) => x.n).sort((x, y) => (x.a.OEE ?? 9) - (y.a.OEE ?? 9)); // chuyền thấp nhất lên đầu
    const tongRows = []; // v1.4: bỏ dây chuyền tổng — không hiện bảng này nữa
    const dates = []; for (let d = st.from; d <= st.to; d = addDays(d, 1)) dates.push(d);
    const perDay = dates.map((d) => aggregate(rows.filter((r) => r.p.ngay === d).map((r) => r.c)).OEE);
    const xh = xepHangOEE(rows, machines);
    view = { xh, rows, agg, T, LD, units: u.units, plant, par, perMay, perKT, aggKT, lineRows, tongRows, dates, perDay, machines, days, withData, nEntries };

    // ---- v1.26: số liệu cho dashboard (so kỳ trước, 7 ngày gần nhất, xu hướng, bản đồ nhiệt…)
    const pool = dataAll.filter(sel), byDay = new Map();
    for (const r of pool) { if (!byDay.has(r.p.ngay)) byDay.set(r.p.ngay, []); byDay.get(r.p.ngay).push(r); }
    const rangeAgg = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) { const x = byDay.get(d); if (x) out.push(...x); } return out.length ? aggregate(out.map((r) => r.c)) : null; };
    const last7 = rangeAgg(addDays(st.to, -6), st.to)?.OEE ?? null;
    const pFrom = addDays(st.from, -days), pTo = addDays(st.from, -1);
    const prev = days <= 93 ? (rangeAgg(pFrom, pTo)?.OEE ?? null) : null;
    const prevRange = prev == null ? '' : `${fmtDate(pFrom).slice(0, 5)} – ${fmtDate(pTo).slice(0, 5)}`;
    const tStep = days > 62 ? 7 : 1, tFrom = days < 7 ? addDays(st.to, -13) : st.from; // 1 ngày / vài ngày: xem 14 ngày gần nhất; khoảng dài: gộp theo tuần
    const trend = { labels: [], full: [], vals: [], weekly: tStep === 7 };
    for (let d = tFrom; d <= st.to; d = addDays(d, tStep)) {
      const e = tStep === 7 ? (addDays(d, 6) > st.to ? st.to : addDays(d, 6)) : d;
      trend.labels.push(fmtDate(d).slice(0, 5)); trend.full.push(tStep === 7 ? `${fmtDate(d)} – ${fmtDate(e)}` : fmtDate(d)); trend.vals.push(rangeAgg(d, e)?.OEE ?? null);
    }
    const mtbfWeeks = [0, 1, 2, 3].map((i) => {
      const e = addDays(st.to, -7 * (3 - i)), s0 = addDays(e, -6), g = rangeAgg(s0, e);
      return { label: fmtDate(s0).slice(0, 5), range: `${fmtDate(s0).slice(0, 5)} – ${fmtDate(e).slice(0, 5)}`, v: g && g.MTBF != null ? g.MTBF / 60 : null, n: g ? g.bdCount : 0 };
    });
    const hdays = Array.from({ length: 14 }, (_, i) => addDays(st.to, i - 13));
    const heat = { days: hdays, rows: lineRows.map((x) => ({ l: x.l, vals: hdays.map((d) => { const mine = (byDay.get(d) || []).filter((r) => r.p.day_chuyen_id === x.l.id && r.p.may_id === x.last); return mine.length ? aggregate(mine.map((r) => r.c)).OEE : null; }) })) };

    const toMin = (t) => { const [h, m] = String(t).slice(0, 5).split(':').map(Number); return h * 60 + m; };
    const nowM = toMin(nowHM()), isToday = st.to === today(), future = st.to > today();
    const caKey = (c) => `${c.ten}|${hm(c.gio_bd)}|${hm(c.gio_kt)}`;
    const entriesDay = groupEntries(rows.filter((r) => r.p.ngay === st.to)), colMap = new Map(), stRows = [];
    const addRow = (name, shifts, entryOf, faultOf) => {
      const cells = {};
      for (const c of shifts) {
        colMap.set(caKey(c), c);
        const e = entriesDay.find((x) => entryOf(x) && x.rep.p.ca_id === c.id);
        const fs = openF.find((f) => !f.gio_kt && f.phieu.ngay === st.to && f.phieu.ca_id === c.id && faultOf(f));
        let cell;
        if (fs) { const mins = isToday && fs.gio_bd ? Math.max(0, nowM - toMin(fs.gio_bd)) : 0; cell = { k: 'dung', key: e?.key, extra: mins ? ` ${mins}′` : '' }; }
        else if (e) cell = { k: 'ghi', key: e.key };
        else {
          const s0 = toMin(c.gio_bd); let e0 = toMin(c.gio_kt); if (e0 <= s0) e0 += 1440;
          cell = future || (isToday && nowM < s0) ? { k: 'chua' } : isToday && nowM < e0 ? { k: 'trong' } : { k: 'thieu' };
        }
        cells[caKey(c)] = cell;
      }
      stRows.push({ name, cells });
    };
    lines.forEach((l) => addRow(`${cat.lineLabel(l)}${multi() ? suffix(l) : ''}`, shiftsOf(cat.members(l.id)[0].may_id), (x) => x.kind === 'chuyen' && x.line?.id === l.id, (f) => f.phieu.day_chuyen_id === l.id));
    const singlesSX = singles.filter((m) => cat.cachTinh(m.id) !== 'phu_tro'); // máy phụ trợ không ghi phiếu theo ca: không đưa vào bảng trạng thái
    singlesSX.forEach((m) => addRow(`${m.ma} · ${m.ten}`, shiftsOf(m.id), (x) => x.kind === 'may' && x.rep.p.may_id === m.id, (f) => f.phieu.may_id === m.id));
    const cols = [...colMap.values()].sort((a, b) => toMin(a.gio_bd) - toMin(b.gio_bd));
    const status = { cols, rows: stRows.map((r) => ({ name: r.name, cells: cols.map((c) => r.cells[caKey(c)] || null) })), expected: soPhieuDuKien(lines, singlesSX), written: entriesDay.length,
      nDung: stRows.filter((r) => Object.values(r.cells).some((x) => x.k === 'dung')).length };

    const hOver = cat.caiDat().gio_qua_han || 4;
    const faultList = openF.map((f) => {
      const age = stopAgeHours(f, f.phieu) || 0;
      return { ma: f.ma_loi || '', ten: f.ten_loi || 'Lỗi chưa đặt tên', may: cat.name('may', f.phieu.may_id, 'ma'), when: `Mở ${age < 1 ? `${Math.round(age * 60)} phút` : `${fmtNum(age, 1)} giờ`} · ${cat.name('ca', f.phieu.ca_id)}`, tt: f.tinh_trang, late: age >= hOver, age };
    }).sort((a, b) => (b.late - a.late) || (b.age - a.age)).slice(0, 5);

    const ctx = {
      hasData: rows.length > 0, from: st.from, to: st.to, today: today(), nowHM: nowHM(), multi: multi(), suffix,
      title1: st.kv || st.bp || st.may || st.sp ? 'OEE theo bộ lọc' : multi() ? 'OEE toàn hệ thống' : 'OEE toàn nhà máy',
      agg, T, LD, plant, units: u.units, days, withData, nEntries, last7, prev, prevRange, trend, mtbfWeeks, par, L, lossTotal, perKT, aggKT, lineRows, heat,
      status, faultList, faultTotal: openF.length, overdueH: hOver,
      tiles: { cho: entriesAll.filter((e) => e.rep.p.trang_thai === 'da_gui').length, nhap: giaoNhap, thieuTD: agg.missingSpeed },
    };
    const dash = dashboardHtml(ctx);

    if (!rows.length) {
      body.innerHTML = `${pendingHtml}${dash}<div class="card empty section">Không có phiếu trong khoảng và bộ lọc đã chọn</div>`;
      unbind = dashboardBind(body.querySelector('.db-root'), ctx);
      return;
    }

    // ---- Bảng chi tiết (giữ nguyên số liệu cũ, dùng để đối chiếu / xuất Excel / in)
    const dayView = st.from === st.to;
    body.innerHTML = `${pendingHtml}${dash}
      <div class="db-detail"><div class="db-sec-h"><h2>Bảng chi tiết</h2><span>Số liệu theo bộ lọc đang chọn</span></div>
      <div class="grid-2 section">
        <section class="card"><div class="card-head"><div><div class="t-h2">6 tổn thất lớn</div><div class="t-cap">Quy đổi ra phút-máy · tổng ${fmtMin(lossTotal)}</div></div></div>
          <div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Nhóm tổn thất</th><th class="num">Phút</th><th class="num">Tỷ lệ</th></tr></thead><tbody>
          ${[1, 2, 3, 4, 5, 6].map((i) => `<tr><td>${i}. ${NHOM_TT[i]}</td><td class="num">${fmtNum(L[i])}</td><td class="num">${fmtPct(lossTotal ? L[i] / lossTotal : null)}</td></tr>`).join('')}</tbody></table></div></section>
        <section class="card"><div class="card-head"><div><div class="t-h2">Pareto lỗi dừng máy</div><div class="t-cap">Top 10 theo thời gian dừng (chỉ tính lỗi gốc)</div></div></div>
          <div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Lỗi</th><th class="num">Lần</th><th class="num">Phút</th><th class="num">Lũy kế</th></tr></thead><tbody>
          ${par.slice(0, 10).map((r) => `<tr><td class="wrap"><span class="nn-mono">${esc(r.ma || '')}</span> ${esc(r.ten)}</td><td class="num">${r.lan}</td><td class="num">${fmtNum(r.phut)}</td><td class="num">${fmtPct(r.luyKe, 0)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Không có lần dừng</td></tr>'}</tbody></table></div></section>
      </div>
      <section class="card section"><div class="card-head"><div><div class="t-h2">Xếp hạng OEE — dây chuyền và máy đơn</div><div class="t-cap">Máy trong dây chuyền không tính OEE riêng</div></div></div><div class="nn-table-wrap"><table class="nn-table"><thead><tr>
        <th>Mã · Tên</th><th>Loại</th><th class="num">OEE</th><th class="num">A</th><th class="num">P</th><th class="num">Q</th><th class="num">Dừng (phút)</th><th>Đánh giá</th></tr></thead><tbody>
        ${xh.hang.map((x) => `<tr>
          <td class="wrap">${esc(x.ten)}${esc(suffix(x.line || x.may))}</td><td class="wrap">${esc(x.loai)}</td>
          <td class="num"><b>${fmtPct(x.a.OEE)}</b></td><td class="num">${fmtPct(x.a.A)}</td><td class="num">${fmtPct(x.a.P)}</td><td class="num">${fmtPct(x.a.Q)}</td>
          <td class="num">${fmtNum(x.a.stopLoss)}</td><td>${oeeBadge(x.a.OEE, x.xanh, x.vang)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Không có dây chuyền / máy đơn nào trong bộ lọc</td></tr>'}</tbody></table></div></section>
      <section class="card section"><div class="card-head"><div><div class="t-h2">Độ tin cậy từng máy</div><div class="t-cap">Lần dừng và phút dừng do chính máy đó gây ra</div></div></div><div class="nn-table-wrap"><table class="nn-table"><thead><tr>
        <th>Máy</th><th>Thuộc</th><th class="num">Lần dừng</th><th class="num">Dừng (phút)</th><th class="num">MTBF (giờ)</th><th class="num">MTTR (phút)</th></tr></thead><tbody>
        ${xh.may.map(({ m, a, lan, phut, thuoc }) => `<tr>
          <td class="wrap"><span class="nn-mono">${esc(m.ma)}</span> <span class="t-cap">${esc(m.ten)}${esc(suffix(m))}</span></td><td class="wrap">${esc(thuoc)}</td>
          <td class="num">${lan}</td><td class="num">${fmtNum(phut)}</td>
          <td class="num">${a.MTBF == null ? '—' : fmtNum(a.MTBF / 60, 1)}</td><td class="num">${a.MTTR == null ? '—' : fmtNum(a.MTTR)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Không có máy sản xuất trong bộ lọc</td></tr>'}</tbody></table></div></section>
      ${perKT.length ? `<section class="card section"><div class="card-head"><div><div class="t-h2">Máy phụ trợ</div>
          <div class="t-cap">Lò hơi, khí nén, nước làm mềm… không có sản phẩm nên không tính OEE / TEEP / OPE. Độ sẵn sàng = giờ chạy / giờ hoạt động yêu cầu (các ca máy ở trạng thái "Hoạt động");
          MTBF = giờ chạy của chính máy phụ trợ / số lần hỏng hóc.</div></div></div>
        <div class="nn-row" style="padding:0 0 12px;flex-wrap:wrap">
          <span class="chip">Độ sẵn sàng <b>&nbsp;${fmtPct(aggKT.A)}</b></span><span class="chip">Giờ hoạt động <b>&nbsp;${fmtNum(aggKT.ppt / 60, 1)}</b></span>
          <span class="chip">Hỏng hóc <b>&nbsp;${aggKT.bdCount}</b> lần</span><span class="chip">MTBF <b>&nbsp;${aggKT.MTBF == null ? '—' : fmtNum(aggKT.MTBF / 60, 1)}</b> giờ</span>
          <span class="chip">MTTR <b>&nbsp;${aggKT.MTTR == null ? '—' : fmtNum(aggKT.MTTR)}</b> phút</span></div>
        <div class="nn-table-wrap"><table class="nn-table"><thead><tr><th>Máy</th><th class="num">Số ca</th><th class="num">Giờ hoạt động</th><th class="num">Dừng (phút)</th><th class="num">Độ sẵn sàng</th>
          <th class="num">Hỏng hóc (lần)</th><th class="num">MTBF (giờ)</th><th class="num">MTTR (phút)</th></tr></thead><tbody>
        ${perKT.map(({ m, a }) => `<tr><td class="wrap"><span class="nn-mono">${esc(m.ma)}</span> <span class="t-cap">${esc(m.ten)}${esc(suffix(m))}</span></td><td class="num">${a.kt.n}</td>
          <td class="num">${fmtNum(a.kt.ppt / 60, 1)}</td><td class="num">${fmtNum(a.kt.stop)}</td><td class="num"><b>${fmtPct(a.kt.A)}</b></td><td class="num">${a.kt.bdCount}</td>
          <td class="num">${a.kt.MTBF == null ? '—' : fmtNum(a.kt.MTBF / 60, 1)}</td><td class="num">${a.kt.MTTR == null ? '—' : fmtNum(a.kt.MTTR)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
      ${bangPhieuHtml(entriesAll, { nhieuNgay: !dayView, tieuDe: dayView ? 'Phiếu đã ghi nhận trong ngày' : 'Phiếu đã ghi nhận trong khoảng' })}</div>`;
    unbind = dashboardBind(body.querySelector('.db-root'), ctx);
  }

  // ---- Xuất Excel đúng theo nội dung đang lọc
  function exportXlsx() {
    if (!window.XLSX) return toast('Chưa tải được thư viện Excel — kiểm tra mạng', 'danger');
    if (!view) return toast('Không có dữ liệu để xuất', 'warning');
    const { rows, agg, T, LD, units, plant, par, perMay, perKT, aggKT, lineRows, tongRows, dates, perDay, withData, nEntries, days, xh } = view;
    const nmName = (r) => S.cat.byId.nha_may[r.nha_may_id]?.ten || '';
    const wb = XLSX.utils.book_new();
    const add = (name, arr) => XLSX.utils.book_append_sheet(wb, xlsxSheet(arr.length ? arr : [{ 'Ghi chú': 'Không có dữ liệu' }]), name);
    add('BoLoc', [...filterSummary().map(([k, v]) => ({ 'Mục': k, 'Giá trị': v })), { 'Mục': 'Lập lúc', 'Giá trị': fmtDateTime(new Date()) }, { 'Mục': 'Người lập', 'Giá trị': S.profile.ho_ten }]);
    add('ChiSo', [
      ['OEE (%)', r1(agg.OEE)], ['Availability (%)', r1(agg.A)], ['Performance (%)', r1(agg.P)], ['Quality (%)', r1(agg.Q)], ['TEEP (%)', r1(T)], ['Loading (%)', r1(LD)], ['Số dây chuyền / máy tính TEEP', units],
      [multi() ? 'OPE hệ thống (%)' : 'OPE nhà máy (%)', r1(plant.OEE)], ['MTBF (giờ)', agg.MTBF == null ? null : +(agg.MTBF / 60).toFixed(2)], ['MTTR (phút)', agg.MTTR == null ? null : +agg.MTTR.toFixed(1)],
      ['Phụ trợ — độ sẵn sàng (%)', r1(aggKT.A)], ['Phụ trợ — MTBF (giờ)', aggKT.MTBF == null ? null : +(aggKT.MTBF / 60).toFixed(2)], ['Phụ trợ — MTTR (phút)', aggKT.MTTR == null ? null : +aggKT.MTTR.toFixed(1)], ['Phụ trợ — số lần hỏng', aggKT.bdCount],
      ['Số phiếu', nEntries], ['Số máy có số liệu', withData], ['Số ngày', days], ['Tổng sản lượng', agg.tong], ['Sản lượng đạt', agg.good], ['Lỗi khởi động', agg.kd], ['Lỗi quá trình', agg.qt],
      ['Thời gian chạy kế hoạch (phút-máy)', Math.round(agg.ppt)], ['Thời gian chạy (phút-máy)', Math.round(agg.run)], ['Thời gian dừng (phút-máy)', Math.round(agg.stopLoss)],
    ].map(([k, v]) => ({ 'Chỉ số': k, 'Giá trị': v })));
    add('TheoNgay', dates.map((d, i) => ({ 'Ngày': fmtDate(d), 'OEE (%)': r1(perDay[i]), 'Số phiếu': rows.filter((r) => r.p.ngay === d).length })));
    add('XepHang', xh.hang.map((x) => ({ 'Nhà máy': nmName(x.line || x.may), 'Mã · Tên': x.ten, 'Loại': x.loai, 'Số phiếu': x.n, 'OEE (%)': r1(x.a.OEE), 'A (%)': r1(x.a.A), 'P (%)': r1(x.a.P), 'Q (%)': r1(x.a.Q), 'Dừng (phút)': Math.round(x.a.stopLoss), 'Mục tiêu OEE (%)': x.muc })));
    add('TheoMay', perMay.map(({ m, a }) => ({
      'Nhà máy': nmName(m), 'Mã máy': m.ma, 'Tên máy': m.ten, 'Khu vực': cat.name('khu_vuc', m.khu_vuc_id), 'Bộ phận': cat.name('bo_phan', m.bo_phan_id), 'Dây chuyền': cat.lineNames(m.id),
      'Số phiếu': a.n, 'PPT (phút)': Math.round(a.ppt), 'Chạy (phút)': Math.round(a.run), 'Dừng (phút)': Math.round(a.stopLoss), ...(cat.lineOfMay(m.id) ? {} : { 'A (%)': r1(a.A), 'P (%)': r1(a.P), 'Q (%)': r1(a.Q), 'OEE (%)': r1(a.OEE) }),
      'MTBF (giờ)': a.MTBF == null ? null : +(a.MTBF / 60).toFixed(2), 'MTTR (phút)': a.MTTR == null ? null : +a.MTTR.toFixed(1), 'Tổng SL': a.tong, 'SL đạt': a.good, ...(cat.lineOfMay(m.id) ? {} : { 'Mục tiêu OEE (%)': m.oee_muc_tieu }),
    })));
    if (perKT.length) add('PhuTro', perKT.map(({ m, a }) => ({ 'Nhà máy': nmName(m), 'Mã máy': m.ma, 'Tên máy': m.ten, 'Số ca': a.kt.n, 'Giờ hoạt động': +(a.kt.ppt / 60).toFixed(1),
      'Dừng (phút)': Math.round(a.kt.stop), 'Độ sẵn sàng (%)': r1(a.kt.A), 'Hỏng hóc (lần)': a.kt.bdCount, 'MTBF (giờ)': a.kt.MTBF == null ? null : +(a.kt.MTBF / 60).toFixed(2), 'MTTR (phút)': a.kt.MTTR == null ? null : +a.kt.MTTR.toFixed(1) })));
    add('DayChuyen', lineRows.map(({ l, last, a, n }) => ({ 'Nhà máy': nmName(l), 'Dây chuyền': l.ten, 'Máy cuối': cat.name('may', last, 'ma'), 'Số phiếu': n, 'OEE (%)': r1(a.OEE), 'A (%)': r1(a.A), 'P (%)': r1(a.P), 'Q (%)': r1(a.Q) })));
    if (tongRows.length) add('DayChuyenTong', tongRows.flatMap(({ t, fin, parts, a }) => parts.map(({ l, r }) => ({
      'Nhà máy': nmName(t), 'Dây chuyền tổng': t.ten, 'OEE tổng (%)': a ? r1(a.OEE) : null, 'Công đoạn': l.ten, 'Công đoạn cuối': l.id === fin?.id ? 'Có' : '',
      'Số phiếu': r?.n || 0, 'OEE công đoạn (%)': r ? r1(r.a.OEE) : null, 'A (%)': r ? r1(r.a.A) : null, 'P (%)': r ? r1(r.a.P) : null, 'Q (%)': r ? r1(r.a.Q) : null }))));
    const lt = agg.L.slice(1).reduce((s, v) => s + v, 0);
    add('SixBigLosses', [1, 2, 3, 4, 5, 6].map((i) => ({ 'Nhóm': `${i}. ${NHOM_TT[i]}`, 'Phút': Math.round(agg.L[i]), 'Tỷ lệ (%)': lt ? r1(agg.L[i] / lt) : null })));
    add('Pareto', par.map((r) => ({ 'Mã lỗi': r.ma, 'Tên lỗi': r.ten, 'Số lần': r.lan, 'Phút': r.phut, 'Tỷ lệ (%)': r1(r.tyLe), 'Lũy kế (%)': r1(r.luyKe) })));
    add('Phieu', rows.map(({ p, c }) => ({
      'Nhà máy': nmName(p), 'Ngày': fmtDate(p.ngay), 'Mã máy': cat.name('may', p.may_id, 'ma'), 'Dây chuyền': cat.name('day_chuyen', p.day_chuyen_id), 'Ca': cat.name('ca', p.ca_id),
      'Sản phẩm': cat.name('san_pham', p.san_pham_id), 'Tốc độ ĐM (sp/phút)': p.toc_do_dm, 'Giờ BĐ': hm(p.gio_bd), 'Giờ KT': hm(p.gio_kt), 'Nghỉ (phút)': p.nghi_phut, 'Dừng KH (phút)': c.keHoach,
      'PPT (phút)': c.ppt, 'Dừng tổn thất (phút)': c.stopLoss, 'Chạy (phút)': c.run, 'Tổng SL': p.tong_sl, 'Lỗi KĐ': p.sl_loi_kd, 'Lỗi QT': p.sl_loi_qt, 'SL đạt': c.good,
      'A (%)': r1(c.A), 'P (%)': r1(c.P), 'Q (%)': r1(c.Q), 'OEE (%)': r1(c.OEE), 'Vận hành': cat.vanHanh(p), 'Tổ trưởng': cat.person(p.to_truong_id),
      'Trạng thái': TRANG_THAI_PHIEU[p.trang_thai]?.label, 'Ghi chú': p.ghi_chu || '',
    })));
    add('DungMay', rows.flatMap(({ p }) => (p.dung_may || []).filter((s) => s.goc !== false).sort((a, b) => a.stt - b.stt).map((s) => ({
      'Nhà máy': nmName(p), 'Ngày': fmtDate(p.ngay), 'Mã máy': cat.name('may', p.may_id, 'ma'), 'Dây chuyền': cat.name('day_chuyen', p.day_chuyen_id), 'Ca': cat.name('ca', p.ca_id), 'Mã lỗi': s.ma_loi, 'Tên lỗi': s.ten_loi,
      'Nhóm tổn thất': NHOM_TT[s.dung_ngan ? 3 : s.nhom_ton_that], 'Loại lỗi': s.loai_loi, 'Từ': hm(s.gio_bd), 'Đến': hm(s.gio_kt), 'Phút': s.phut, 'Người xử lý': cat.person(s.nguoi_xu_ly_id),
      'Tình trạng': TINH_TRANG[s.tinh_trang]?.label, 'Ghi chú': s.ghi_chu || '', 'Ghi chú xử lý': s.ghi_chu_xu_ly || '',
    }))));
    XLSX.writeFile(wb, `OEE_${st.from}_${st.to}.xlsx`);
    toast('Đã xuất file Excel theo bộ lọc');
  }

  main.onclick = (e) => {
    const pr = e.target.closest('[data-p]'); if (pr) { go(`#/phieu/${pr.dataset.p}`); return; }
    if (e.target.closest('[data-print]')) window.print();
    if (e.target.closest('[data-xlsx]')) exportXlsx();
  };
  load();
  return () => { unbind?.(); unbind = null; ngay.destroy(); };
}
