// v1.26 — DASHBOARD "Tổng quan sản xuất": 10 thẻ theo 4 câu hỏi (Máy có chạy đúng không? · Vì sao máy dừng? · Chuyền nào cần chú ý? · Hôm nay cần làm gì?).
// File này chỉ dựng HTML + vẽ biểu đồ SVG từ số liệu đã tính sẵn ở kpis.js (không tự gọi máy chủ). Màu chỉ dùng token của css/nutrinest.css.
import { esc, icon, badge, oeeBadge, oeeLevel, fmtNum, fmtPct, fmtMin, fmtDate, hm, ttBadge, NHOM_TT } from '../lib.js';

const pct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : fmtNum(x * 100, d));
const MUC_TIEU = 85;
const LV_CLASS = { g: 'db-t-ok', y: 'db-t-warn', r: 'db-t-bad' };
const info = (text) => `<span class="db-i" tabindex="0" role="img" aria-label="${esc(text)}" data-tip="${esc(text)}">${icon('info', 16)}</span>`;
const num = (n) => `<span class="db-n">${n}</span>`;
const head = (n, title, per, tipText, right = '') => `<div class="db-card-h"><div class="db-card-t">${num(n)}<h3>${esc(title)}</h3>${per ? `<span class="db-per">${esc(per)}</span>` : ''}${tipText ? info(tipText) : ''}</div>${right}</div>`;
const owner = (t) => `<div class="db-owner">${esc(t)}</div>`;
const tipRow = (html) => ` data-tip="${esc(html)}"`;

// ---------------------------------------------------------------- HTML
export function dashboardHtml(c) {
  const rangeTxt = c.from === c.to ? fmtDate(c.from) : `${fmtDate(c.from)} – ${fmtDate(c.to)}`;
  return `<div class="db-root">${c.hasData ? sectionAB(c, rangeTxt) + sectionC(c, rangeTxt) : ''}${sectionD(c)}</div>`;
}

function sectionAB(c, rangeTxt) {
  const a = c.agg, lv = oeeLevel(a.OEE, 85, 60);
  const gap = a.OEE == null ? null : a.OEE * 100 - MUC_TIEU;
  const gapTxt = gap == null ? '—' : gap >= 0 ? `+${fmtNum(gap, 1)} điểm` : `−${fmtNum(-gap, 1)} điểm`;
  const gapCls = gap == null ? '' : gap >= 0 ? 'db-c-ok' : 'db-c-warn';
  const par = c.par.slice(0, 8), maxPar = Math.max(1, ...par.map((r) => r.phut));
  const loss = [1, 2, 3, 4, 5, 6].map((i) => [i, c.L[i]]), maxLoss = Math.max(1, ...loss.map((x) => x[1]));
  const ltot = c.lossTotal;
  return `
  <section class="db-sec"><div class="db-sec-h"><h2>Máy có chạy đúng không?</h2><span>Hiệu suất thiết bị · mục tiêu OEE ${MUC_TIEU}%</span></div>
    <div class="db-grid">
      <article class="db-card db-c8 ${LV_CLASS[lv] || ''}">
        ${head(1, c.title1, rangeTxt, 'OEE = Availability × Performance × Quality. Xanh từ 85%, vàng 60–85%, đỏ dưới 60%.', `<span>${oeeBadge(a.OEE, 85, 60, true)}</span>`)}
        ${owner(`${c.nEntries} phiếu · ${c.withData} máy có số liệu`)}
        <div class="db-hero">
          <div><div class="db-hero-v">${pct(a.OEE)}<small>%</small></div><div class="db-hero-l">OEE kỳ này</div></div>
          <div class="db-stat"><b>${c.last7 == null ? '—' : `${pct(c.last7)}%`}</b><span>7 ngày gần nhất</span></div>
          <div class="db-stat"><b>${c.prev == null ? '—' : `${pct(c.prev)}%`}</b><span>Kỳ trước${c.prevRange ? ` <em>${esc(c.prevRange)}</em>` : ''}</span></div>
          <div class="db-stat"><b class="${gapCls}">${gapTxt}</b><span>So với mục tiêu ${MUC_TIEU}%</span></div>
        </div>
        <div class="db-trio">
          <div class="db-mini"><span class="nn-label">Availability</span><b>${pct(a.A)}%</b><small>Chạy ${fmtNum(a.run / 60, 1)} giờ</small></div>
          <div class="db-mini"><span class="nn-label">Performance</span><b>${pct(a.P)}%</b><small>Tổng SL ${fmtNum(a.tong)}</small></div>
          <div class="db-mini"><span class="nn-label">Quality</span><b>${pct(a.Q)}%</b><small>Lỗi ${fmtNum(a.kd + a.qt)} sp</small></div>
        </div>
        <div class="db-legend"><span><i></i>OEE ${c.trend.weekly ? 'theo tuần' : 'theo ngày'}</span><span><i class="g"></i>Mục tiêu ${MUC_TIEU}%</span>${c.prev != null ? `<span><i class="m"></i>Kỳ trước ${pct(c.prev)}%</span>` : ''}<span><i class="b"></i>Vùng theo dõi 60–85%</span><span>Trục dọc có thể không bắt đầu từ 0</span></div>
        <div class="db-chart" data-ch="oee"></div>
      </article>

      <article class="db-card db-c4">
        ${head(2, 'TEEP · OPE', rangeTxt, 'TEEP = OEE × Loading (Loading = thời gian kế hoạch ÷ giờ lịch 24 giờ). OPE = OEE gộp cả nhà máy, mỗi dây chuyền tính 1 lần, không gồm máy phụ trợ.')}
        ${owner('Quản lý sản xuất')}
        <div class="db-hero"><div><div class="db-hero-v">${c.T == null ? '—' : pct(c.T)}<small>%</small></div><div class="db-hero-l">TEEP — hiệu suất trên toàn bộ thời gian lịch</div></div></div>
        <div class="db-trio db-two">
          <div class="db-mini"><span class="nn-label">${c.multi ? 'OPE hệ thống' : 'OPE nhà máy'}</span><b>${c.plant.OEE == null ? '—' : `${pct(c.plant.OEE)}%`}</b><small>Mỗi chuyền tính 1 lần</small></div>
          <div class="db-mini"><span class="nn-label">Loading</span><b>${c.LD == null ? '—' : fmtPct(c.LD)}</b><small>24 giờ × ${c.days} ngày × ${c.units} chuyền / máy</small></div>
        </div>
        ${c.agg.missingSpeed ? `<div class="nn-alert nn-alert-warning db-push" role="status"><span class="nn-alert-icon nn-tone-warning">${icon('warn', 18)}</span><div class="nn-alert-body"><div class="nn-alert-text">${c.agg.missingSpeed} phiếu thiếu tốc độ định mức — chưa tính vào OEE. Khai tốc độ trong Danh mục.</div></div></div>` : ''}
        ${c.agg.invalid ? `<div class="nn-alert nn-alert-warning" role="status"><span class="nn-alert-icon nn-tone-warning">${icon('warn', 18)}</span><div class="nn-alert-body"><div class="nn-alert-text">${c.agg.invalid} phiếu có thời gian chạy kế hoạch bằng 0 — không tính vào OEE. Mở phiếu để sửa giờ.</div></div></div>` : ''}
      </article>
    </div>
  </section>

  <section class="db-sec"><div class="db-sec-h"><h2>Vì sao máy dừng?</h2><span>Độ tin cậy · lỗi dừng máy · 6 tổn thất lớn</span></div>
    <div class="db-grid">
      <article class="db-card db-c4">
        ${head(3, 'Độ tin cậy', rangeTxt, 'MTBF = thời gian chạy ÷ số lần hỏng hóc (giờ). MTTR = tổng phút hỏng ÷ số lần hỏng (phút).', badge('info', 'info', `${a.bdCount} lần hỏng`))}
        ${owner(a.phuTro ? 'Chỉ có máy phụ trợ trong bộ lọc' : 'Bộ phận Kỹ thuật · máy sản xuất')}
        <div class="db-trio db-two">
          <div><div class="nn-label">MTBF</div><div class="db-hero-v db-md">${a.MTBF == null ? '—' : fmtNum(a.MTBF / 60, 1)}<small>giờ</small></div><div class="db-hero-l">Giữa 2 lần hỏng</div></div>
          <div><div class="nn-label">MTTR</div><div class="db-hero-v db-md">${a.MTTR == null ? '—' : fmtNum(a.MTTR, 0)}<small>phút</small></div><div class="db-hero-l">Tổng ${fmtMin(a.bdMin)}</div></div>
        </div>
        <div class="db-legend"><span><i></i>MTBF theo tuần (giờ)</span></div>
        <div class="db-chart" data-ch="mtbf"></div>
      </article>

      <article class="db-card db-c8">
        ${head(4, 'Lỗi dừng máy nhiều nhất', `Top ${par.length || 8} theo thời gian dừng`, 'Chỉ tính lỗi gốc. Lũy kế cho biết các lỗi đứng đầu chiếm bao nhiêu % tổng thời gian dừng.', badge('info', 'info', fmtMin(c.par.reduce((s, r) => s + r.phut, 0))))}
        ${owner('Kỹ thuật · Sản xuất')}
        <div class="db-bars">${par.length ? par.map((r) => `<div class="db-brow"${tipRow(`<b>${esc(r.ten)}</b><br>${fmtNum(r.phut)} phút · ${r.lan} lần<br>Lũy kế ${fmtPct(r.luyKe, 0)} tổng thời gian dừng`)}>
          <div class="db-nm">${r.ma ? `<span class="nn-mono">${esc(r.ma)}</span>` : ''}${esc(r.ten)}</div><div class="db-track"><div class="db-fill" style="width:${(r.phut / maxPar) * 100}%"></div></div>
          <div class="db-v">${fmtNum(r.phut)}′<small>${r.lan} lần · ${fmtPct(r.luyKe, 0)}</small></div></div>`).join('') : '<div class="db-none">Không có lần dừng trong khoảng này</div>'}</div>
        <a class="db-more" href="#/loi">Xem danh sách lỗi →</a>
      </article>

      <article class="db-card db-c6">
        ${head(5, '6 tổn thất lớn', 'Quy đổi ra phút-máy', '1 Hỏng hóc · 2 Chuẩn bị / điều chỉnh · 3 Dừng ngắn · 4 Giảm tốc độ · 5 Lỗi trong quá trình · 6 Lỗi khởi động.', badge('info', 'info', fmtMin(ltot)))}
        ${owner('Quản lý sản xuất')}
        <div class="db-bars">${loss.map(([i, v]) => `<div class="db-brow"${tipRow(`<b>${i}. ${esc(NHOM_TT[i])}</b><br>${fmtNum(v)} phút-máy · ${fmtPct(ltot ? v / ltot : null, 0)} tổng tổn thất`)}>
          <div class="db-nm">${i}. ${esc(NHOM_TT[i])}</div><div class="db-track"><div class="db-fill" style="width:${(v / maxLoss) * 100}%"></div></div><div class="db-v">${fmtNum(v)}<small>${fmtPct(ltot ? v / ltot : null, 0)}</small></div></div>`).join('')}</div>
      </article>

      <article class="db-card db-c6">
        ${head(6, 'Máy phụ trợ', 'Độ sẵn sàng', 'Lò hơi, khí nén, nước làm mềm… không tính OEE. Độ sẵn sàng = giờ chạy ÷ giờ hoạt động yêu cầu.', c.aggKT.n || c.perKT.length ? badge('info', 'info', `${c.aggKT.bdCount || 0} lần hỏng`) : '')}
        ${owner('Kỹ thuật')}
        <div class="db-aux">${c.perKT.length ? c.perKT.map(({ m, a: k }) => `<div class="db-arow"${tipRow(`<b>${esc(m.ten)}</b><br>Độ sẵn sàng ${fmtPct(k.kt.A)}<br>${k.kt.bdCount} lần hỏng · MTBF ${k.kt.MTBF == null ? '—' : fmtNum(k.kt.MTBF / 60, 1) + ' giờ'} · MTTR ${k.kt.MTTR == null ? '—' : fmtNum(k.kt.MTTR) + ' phút'}`)}>
          <div><span class="nn-mono">${esc(m.ma)}</span> ${esc(m.ten)}<small>${k.kt.MTBF == null ? 'Không hỏng hóc' : `MTBF ${fmtNum(k.kt.MTBF / 60, 1)} giờ`}${k.kt.bdCount ? ` · ${k.kt.bdCount} lần hỏng` : ''}</small></div>
          <div class="db-track"><div class="db-fill" style="width:${Math.min(100, (k.kt.A || 0) * 100)}%"></div></div><div class="db-v">${fmtPct(k.kt.A)}</div></div>`).join('') : '<div class="db-none">Chưa có giao ca Kỹ thuật / máy phụ trợ trong bộ lọc</div>'}</div>
      </article>
    </div>
  </section>`;
}

function sectionC(c, rangeTxt) {
  const bad = c.lineRows.filter((x) => oeeLevel(x.a.OEE, S_xanh(x), S_vang(x)) === 'r').length;
  const days = c.heat.days;
  return `
  <section class="db-sec"><div class="db-sec-h"><h2>Chuyền nào cần chú ý?</h2><span>OEE theo dây chuyền và theo ngày</span></div>
    <div class="db-grid">
      <article class="db-card db-c7">
        ${head(7, 'OEE theo dây chuyền', rangeTxt, 'OEE dây chuyền = OEE của máy cuối chuyền. Vạch xanh trên thanh là ngưỡng đạt của máy cuối chuyền (mặc định 85%).', bad ? badge('danger', 'fail', `${bad} chuyền thấp`) : '')}
        ${owner('Xếp theo OEE tăng dần · chuyền thấp nhất ở trên')}
        ${c.lineRows.length ? `<div class="db-scroll"><table class="db-lines"><thead><tr><th>Dây chuyền</th><th class="db-barc">OEE</th><th>OEE</th><th>A</th><th>P</th><th>Q</th><th>Đánh giá</th></tr></thead><tbody>
        ${c.lineRows.map((x) => { const xn = S_xanh(x), vg = S_vang(x), lv = oeeLevel(x.a.OEE, xn, vg), w = Math.max(0, Math.min(100, (x.a.OEE || 0) * 100));
          return `<tr><td>${esc(x.l.ten)}${esc(c.suffix(x.l))}</td><td class="db-barc"><div class="db-otrack"><div class="db-fill ${lv === 'g' ? 'ok' : lv === 'y' ? 'warn' : 'bad'}" style="width:${w}%"></div><span class="db-tick" style="left:${xn}%"></span></div></td>
          <td><b>${fmtPct(x.a.OEE)}</b></td><td>${fmtPct(x.a.A)}</td><td>${fmtPct(x.a.P)}</td><td>${fmtPct(x.a.Q)}</td><td>${oeeBadge(x.a.OEE, xn, vg, true)}</td></tr>`; }).join('')}</tbody></table></div>`
        : '<div class="db-none">Chưa có phiếu dây chuyền trong bộ lọc</div>'}
      </article>

      <article class="db-card db-c5">
        ${head(8, 'Bản đồ nhiệt OEE', `${days.length} ngày đến ${fmtDate(c.to).slice(0, 5)}`, 'Ô càng đậm là OEE càng cao. Ô xám: không có phiếu của máy cuối chuyền. Rê chuột hoặc chạm vào ô để xem số.')}
        ${owner('Số trong ô là OEE (%)')}
        ${c.heat.rows.length ? `<div class="db-scroll"><div class="db-hm" role="table" aria-label="OEE theo dây chuyền và ngày" style="--n:${days.length}"><div></div>${days.map((d) => `<div class="db-dl">${d.slice(8)}</div>`).join('')}
        ${c.heat.rows.map((r) => `<div class="db-rl" title="${esc(r.l.ten)}">${esc(r.l.ten)}</div>${r.vals.map((v, i) => {
          if (v == null) return `<div class="db-cell off"${tipRow(`<b>${esc(r.l.ten)}</b> · ${fmtDate(days[i])}<br>Không có phiếu`)}>·</div>`;
          const p = Math.round(10 + Math.max(0, Math.min(1, (v * 100 - 50) / 40)) * 85);
          return `<div class="db-cell" style="background:color-mix(in srgb, var(--dept) ${p}%, var(--surface-raised));color:${p > 50 ? 'var(--on-dept)' : 'var(--ink)'}"${tipRow(`<b>${esc(r.l.ten)}</b> · ${fmtDate(days[i])}<br>OEE <b>${fmtPct(v)}</b>`)}>${Math.round(v * 100)}</div>`; }).join('')}`).join('')}</div></div>
        <div class="db-scale"><span>Thấp</span><span class="g"></span><span>Cao</span><span class="r"><i></i> Không có phiếu</span></div>`
        : '<div class="db-none">Chưa có dây chuyền có phiếu trong bộ lọc</div>'}
      </article>
    </div>
  </section>`;
}
const S_xanh = (x) => x.xanh ?? 85;
const S_vang = (x) => x.vang ?? 60;

function stateCell(s) {
  if (!s) return '<td class="db-none-c">—</td>';
  const m = { ghi: ['success', 'pass', 'Đã ghi'], dung: ['danger', 'fail', 'Đang dừng'], thieu: ['warning', 'hold', 'Thiếu phiếu'], trong: ['info', 'info', 'Đang trong ca'] }[s.k];
  if (!m) return '<td class="db-none-c">Chưa tới ca</td>';
  const b = badge(m[0], m[1], m[2] + (s.extra || ''));
  return `<td>${s.key ? `<span class="db-go" role="button" tabindex="0" data-p="${esc(s.key)}">${b}</span>` : b}</td>`;
}

function sectionD(c) {
  const st = c.status, dayTxt = c.to === c.today ? 'Hôm nay' : fmtDate(c.to);
  const ca = st.cols;
  const f = c.faultList;
  const nQua = f.filter((x) => x.late).length;
  return `
  <section class="db-sec"><div class="db-sec-h"><h2>Hôm nay cần làm gì?</h2><span>${c.to === c.today ? 'Hôm nay' : 'Ngày'} ${fmtDate(c.to)}${c.to === c.today ? ` · cập nhật ${c.nowHM}` : ''}</span></div>
    <div class="db-grid">
      <article class="db-card db-c7">
        ${head(9, 'Trạng thái dây chuyền theo ca', dayTxt, 'Bấm vào ô "Đã ghi" để mở phiếu. "Đang dừng" = có lần dừng chưa kết thúc. "Thiếu phiếu" = ca đã qua mà chưa có phiếu.', st.nDung ? badge('danger', 'fail', `${st.nDung} đang dừng`) : badge('success', 'pass', 'Không có chuyền dừng'))}
        ${owner(`Đã ghi ${st.written} / ${st.expected} phiếu dự kiến`)}
        ${st.rows.length ? `<div class="db-scroll"><table class="db-ca"><thead><tr><th>Dây chuyền / máy</th>${ca.map((x) => `<th>${esc(x.ten)}<br><small>${hm(x.gio_bd)}–${hm(x.gio_kt)}</small></th>`).join('')}</tr></thead><tbody>
        ${st.rows.map((r) => `<tr><td>${esc(r.name)}</td>${r.cells.map(stateCell).join('')}</tr>`).join('')}</tbody></table></div>` : '<div class="db-none">Không có dây chuyền / máy trong bộ lọc</div>'}
      </article>

      <article class="db-card db-c5 ${nQua ? 'db-t-bad' : ''}">
        ${head(10, 'Việc tồn đọng', 'Cần xử lý', `Lỗi chưa xử lý quá ${c.overdueH} giờ được đánh dấu quá hạn (Admin chỉnh trong Cài đặt).`, nQua ? badge('danger', 'warn', `${nQua} quá hạn`) : f.length ? badge('warning', 'hold', `${c.faultTotal} lỗi mở`) : badge('success', 'pass', 'Không có lỗi mở'))}
        ${owner(`${c.faultTotal} lỗi đang mở${c.faultTotal > f.length ? `, hiện ${f.length} lỗi cần chú ý nhất` : ''}`)}
        <div class="db-flt">${f.length ? f.map((x) => `<div class="db-it"><div><span class="nn-mono">${esc(x.ma)}</span> <span class="db-ln">${esc(x.ten)}</span><div class="db-meta">${esc(x.may)} · ${esc(x.when)}</div></div>${x.late ? badge('danger', 'warn', 'Quá hạn') : ttBadge(x.tt)}</div>`).join('') : '<div class="db-none">Không có lỗi nào đang mở</div>'}</div>
        <div class="db-tiles">
          <a class="db-tile" href="#/danh-sach"><b>${c.tiles.cho}</b><span>Phiếu chờ xác nhận</span></a>
          <a class="db-tile" href="#/giao-ca"><b>${c.tiles.nhap == null ? '—' : c.tiles.nhap}</b><span>Giao ca còn nháp</span></a>
          <div class="db-tile"><b>${c.tiles.thieuTD}</b><span>Phiếu thiếu tốc độ</span></div>
        </div>
        <a class="db-more" href="#/loi">Xem danh sách lỗi →</a>
      </article>
    </div>
  </section>`;
}

// ---------------------------------------------------------------- Tooltip + biểu đồ SVG
const f1 = (x) => fmtNum(x, 1);
function lineSvg(el, { W, H = 240, m, labels, vals, ref, tgt, tipFn, markers }) {
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const vv = vals.filter((v) => v != null);
  const lo = Math.max(0, Math.min(50, Math.floor((Math.min(...vv, 60) - 5) / 10) * 10)), hi = Math.max(100, Math.ceil(Math.max(...vv, 100) / 10) * 10);
  const n = vals.length, X = (i) => m.l + (n === 1 ? pw / 2 : (pw * i) / (n - 1)), Y = (v) => m.t + ph * (1 - (v - lo) / (hi - lo));
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ OEE">`;
  if (tgt != null) s += `<rect x="${m.l}" y="${Y(85)}" width="${pw}" height="${Math.max(0, Y(60) - Y(85))}" style="fill:var(--surface-sunken)"/>`;
  for (let v = lo; v <= hi; v += 10) s += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--line)"/><text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}%</text>`;
  s += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(tgt)}" y2="${Y(tgt)}" style="stroke:var(--success)" stroke-width="2" stroke-dasharray="6 4"/><text class="tgt" x="${m.l + pw + 8}" y="${Y(tgt) + 4}">Mục tiêu ${tgt}%</text>`;
  if (ref != null && Math.abs(ref - tgt) > 3) s += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(ref)}" y2="${Y(ref)}" style="stroke:var(--ink-muted)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${m.l + pw + 8}" y="${Y(ref) + 4}">Kỳ trước ${f1(ref)}%</text>`;
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 56))));
  labels.forEach((t, i) => { if (i % step === 0 || i === n - 1) s += `<text x="${X(i)}" y="${H - 6}" text-anchor="${i === 0 && n > 1 ? 'start' : 'middle'}">${esc(t)}</text>`; });
  let seg = [];
  const flush = () => { if (seg.length > 1) s += `<polyline fill="none" style="stroke:var(--dept)" stroke-width="2" stroke-linejoin="round" points="${seg.join(' ')}"/>`; seg = []; };
  vals.forEach((v, i) => { if (v == null) flush(); else seg.push(`${X(i)},${Y(v)}`); }); flush();
  vals.forEach((v, i) => { if (v != null && markers) s += `<circle cx="${X(i)}" cy="${Y(v)}" r="4" style="fill:var(--dept);stroke:var(--surface-raised)" stroke-width="2"/>`; });
  let li = vals.length - 1; while (li >= 0 && vals[li] == null) li--;
  if (li >= 0) s += `<text class="val" x="${Math.min(X(li), m.l + pw - 4)}" y="${Y(vals[li]) - 12}" text-anchor="middle">${f1(vals[li])}</text>`;
  s += `<line data-xh y1="${m.t}" y2="${m.t + ph}" style="stroke:var(--line-strong)" visibility="hidden"/><circle data-xd r="7" fill="none" style="stroke:var(--ink)" stroke-width="2" visibility="hidden"/>`;
  s += `<rect data-hit x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent"/></svg>`;
  el.innerHTML = s;
  const hit = el.querySelector('[data-hit]'), xh = el.querySelector('[data-xh]'), xd = el.querySelector('[data-xd]');
  return { hit, xh, xd, X, Y, n, pw, m, W, tipFn };
}

function drawOee(root, c, tip) {
  const el = root.querySelector('[data-ch="oee"]'); if (!el) return;
  const W = Math.max(300, el.clientWidth), t = c.trend;
  const vals = t.vals.map((v) => (v == null ? null : v * 100));
  const g = lineSvg(el, { W, m: { l: 40, r: 92, t: 14, b: 26 }, labels: t.labels, vals, ref: c.prev == null ? null : c.prev * 100, tgt: MUC_TIEU, markers: vals.length <= 31 });
  const move = (e) => {
    const r = el.getBoundingClientRect(), px = (e.clientX - r.left) * (W / r.width);
    const i = Math.max(0, Math.min(g.n - 1, Math.round(((px - g.m.l) / g.pw) * (g.n - 1))));
    if (vals[i] == null) { g.xh.setAttribute('visibility', 'hidden'); g.xd.setAttribute('visibility', 'hidden'); tip.show(`<b>${esc(t.full[i])}</b><br>Không có phiếu`, e.clientX, e.clientY); return; }
    g.xh.setAttribute('x1', g.X(i)); g.xh.setAttribute('x2', g.X(i)); g.xh.setAttribute('visibility', 'visible');
    g.xd.setAttribute('cx', g.X(i)); g.xd.setAttribute('cy', g.Y(vals[i])); g.xd.setAttribute('visibility', 'visible');
    tip.show(`<b>${esc(t.full[i])}</b><br>OEE <b>${f1(vals[i])}%</b><br>${oeeBadge(vals[i] / 100, 85, 60, true)}`, e.clientX, e.clientY);
  };
  g.hit.addEventListener('mousemove', move);
  g.hit.addEventListener('mouseleave', () => { g.xh.setAttribute('visibility', 'hidden'); g.xd.setAttribute('visibility', 'hidden'); tip.hide(); });
}

function drawMtbf(root, c, tip) {
  const el = root.querySelector('[data-ch="mtbf"]'); if (!el) return;
  const data = c.mtbfWeeks, ok = data.filter((d) => d.v != null);
  if (!ok.length) { el.innerHTML = '<div class="db-none">Không có hỏng hóc trong 4 tuần gần nhất</div>'; return; }
  const W = Math.max(220, el.clientWidth), H = 130, m = { l: 34, r: 14, t: 18, b: 24 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
  const hi = Math.max(10, Math.ceil(Math.max(...ok.map((d) => d.v)) / 10) * 10);
  const X = (i) => m.l + pw * ((i + 0.5) / data.length), Y = (v) => m.t + ph * (1 - v / hi);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="MTBF theo tuần">`;
  [0, hi / 2, hi].forEach((v) => { s += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--line)"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`; });
  let seg = [];
  const flush = () => { if (seg.length > 1) s += `<polyline fill="none" style="stroke:var(--dept)" stroke-width="2" points="${seg.join(' ')}"/>`; seg = []; };
  data.forEach((d, i) => { if (d.v == null) flush(); else seg.push(`${X(i)},${Y(d.v)}`); }); flush();
  data.forEach((d, i) => {
    s += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${esc(d.label)}</text>`;
    if (d.v != null) s += `<circle cx="${X(i)}" cy="${Y(d.v)}" r="4" style="fill:var(--dept);stroke:var(--surface-raised)" stroke-width="2" data-tip="${esc(`<b>${d.range}</b><br>MTBF ${f1(d.v)} giờ · ${d.n} lần hỏng`)}"/><text class="val" x="${X(i)}" y="${Y(d.v) - 10}" text-anchor="middle">${f1(d.v)}</text>`;
  });
  el.innerHTML = s + '</svg>';
}

export function dashboardBind(root, c) {
  const tipEl = document.createElement('div');
  tipEl.className = 'db-tip'; tipEl.hidden = true; document.body.append(tipEl);
  const tip = {
    show(html, x, y) {
      tipEl.innerHTML = html; tipEl.hidden = false;
      const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
      tipEl.style.left = `${Math.min(Math.max(8, x + 14), innerWidth - w - 8)}px`;
      tipEl.style.top = `${y + 18 + h > innerHeight ? Math.max(8, y - h - 12) : y + 18}px`;
    },
    hide() { tipEl.hidden = true; },
  };
  const all = () => { drawOee(root, c, tip); drawMtbf(root, c, tip); };
  all();
  let rt, lastW = root.clientWidth;
  const ro = new ResizeObserver(() => { if (root.clientWidth === lastW) return; lastW = root.clientWidth; clearTimeout(rt); rt = setTimeout(all, 100); });
  ro.observe(root);
  const onMove = (e) => { const t = e.target.closest?.('[data-tip]'); if (t) tip.show(t.dataset.tip, e.clientX, e.clientY); else if (!e.target.closest?.('[data-ch]')) tip.hide(); };
  const onFocus = (e) => { const t = e.target.closest?.('[data-tip]'); if (t) { const r = t.getBoundingClientRect(); tip.show(t.dataset.tip, r.left, r.bottom - 12); } };
  root.addEventListener('mousemove', onMove);
  root.addEventListener('mouseleave', tip.hide);
  root.addEventListener('focusin', onFocus);
  root.addEventListener('focusout', tip.hide);
  root.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.db-go')) { e.preventDefault(); e.target.click(); } });
  return () => { clearTimeout(rt); ro.disconnect(); tipEl.remove(); };
}

