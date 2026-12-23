// Nạp phiếu theo khoảng ngày, tính sẵn chỉ số, gộp phiếu con của dây chuyền
import { S, cat, fetchPhieu } from './api.js';
import { calcPhieu, aggregate } from './kpi.js';

const memo = new Map();
/** nm: id nhà máy (mặc định nhà máy đang chọn); '' = mọi nhà máy */
export async function loadCalc(from, to, { force, nm, moThem } = {}) {
  const nmId = nm === undefined ? S.nm : nm;
  const key = `${nmId}|${from}|${to}|${moThem ? 1 : 0}`;
  const hit = memo.get(key);
  if (hit && !force && Date.now() - hit.t < 60000) return hit.v;
  const list = await fetchPhieu({ from, to, nm: nmId, moThem });
  const lastOf = {};
  const v = list.map((p) => {
    const c = calcPhieu(p, cat.caiDatOf(p.nha_may_id).nguong_dung_ngan || 5);
    // v1.15: máy khai "Phụ trợ" trong Danh mục → Máy: không tính OEE, chỉ độ sẵn sàng / MTBF / MTTR (như phiếu tự tạo từ giao ca Kỹ thuật)
    if (cat.cachTinh(p.may_id) === 'phu_tro') c.kt = true;
    // Phiếu con của dây chuyền: chỉ máy cuối chuyền được tính sản lượng khi cộng nhiều máy (tránh cộng trùng)
    if (p.day_chuyen_id) {
      lastOf[p.day_chuyen_id] ??= cat.lastMay(p.day_chuyen_id);
      c.demSl = p.may_id === lastOf[p.day_chuyen_id];
    }
    return { p, c };
  });
  memo.set(key, { t: Date.now(), v });
  return v;
}
export const clearCalc = () => memo.clear();

/**
 * v1.15: đơn vị tính TEEP / OPE — mỗi dây chuyền chỉ tính 1 lần (phiếu máy cuối chuyền, đúng bằng OEE dây chuyền), máy đơn / máy theo mẻ tính 1 lần,
 * bỏ máy phụ trợ. Phiếu dây chuyền không có máy cuối trong bộ lọc thì lấy 1 phiếu đại diện. Trả { rows, units: số dây chuyền + máy đơn khác nhau }.
 */
export function donViOEE(rows) {
  const out = [], nhom = new Map();
  for (const r of rows) {
    if (r.c.kt) continue;
    if (!r.p.nhom_id || !r.p.day_chuyen_id) { out.push(r); continue; }
    const cu = nhom.get(r.p.nhom_id);
    if (!cu || (r.c.demSl !== false && cu.c.demSl === false)) nhom.set(r.p.nhom_id, r);
  }
  out.push(...nhom.values());
  return { rows: out, units: new Set(out.map((r) => (r.p.day_chuyen_id ? `dc:${r.p.day_chuyen_id}` : `m:${r.p.may_id}`))).size };
}

/**
 * Gộp các phiếu con của cùng 1 phiếu dây chuyền thành 1 dòng; phiếu máy đơn giữ nguyên.
 * Mỗi mục: { key, kind: 'chuyen' | 'may', line, rep, children } — rep = phiếu của máy cuối chuyền (đại diện OEE dây chuyền).
 * key = id phiếu dây chuyền (nhom_id) hoặc id phiếu máy; mở trang chi tiết bằng #/phieu/<key>.
 */
export function groupEntries(rows) {
  const out = [], seen = new Map();
  for (const r of rows) {
    const g = r.p.nhom_id;
    if (!g) { out.push({ key: r.p.id, kind: 'may', rep: r, children: [r] }); continue; }
    let e = seen.get(g);
    if (!e) {
      e = { key: g, kind: 'chuyen', line: S.cat.byId.day_chuyen[r.p.day_chuyen_id], children: [] };
      seen.set(g, e); out.push(e);
    }
    e.children.push(r);
  }
  for (const e of out) {
    if (e.kind !== 'chuyen') continue;
    const last = e.line ? cat.lastMay(e.line.id) : null;
    e.rep = e.children.find((x) => x.p.may_id === last) || e.children[e.children.length - 1];
  }
  return out;
}

/** Tên hiển thị của 1 mục: tên dây chuyền hoặc "mã máy · tên máy" */
export const entryLabel = (e) => (e.kind === 'chuyen' ? (cat.lineLabel(e.line) || 'Dây chuyền') : cat.mayLabel(e.rep.p.may_id));

/**
 * v1.37: OEE tính theo DÂY CHUYỀN (số liệu máy cuối chuyền) và theo MÁY ĐƠN; máy thuộc dây chuyền không có OEE riêng.
 * hang: bảng xếp hạng OEE (cao -> thấp). may: độ tin cậy từng máy (lần dừng / phút dừng do chính máy đó gây ra, MTBF, MTTR), nhiều phút dừng lên đầu.
 */
export function xepHangOEE(rows, machines) {
  const ids = new Set(machines.map((m) => m.id));
  const hang = [];
  for (const l of S.cat.day_chuyen.filter((x) => x.hoat_dong)) {
    const last = cat.lastMay(l.id); if (!last || !ids.has(last)) continue;
    const mine = rows.filter((r) => r.p.day_chuyen_id === l.id && r.p.may_id === last);
    const a = aggregate(mine.map((r) => r.c)); if (!mine.length || !a.nSX) continue;
    const m = S.cat.byId.may[last];
    hang.push({ ten: cat.lineLabel(l), loai: `Dây chuyền (${cat.members(l.id).length} máy)`, line: l, rows: mine, a, n: mine.length, xanh: m?.nguong_xanh, vang: m?.nguong_vang, muc: m?.oee_muc_tieu });
  }
  for (const m of machines) {
    if (cat.lineOfMay(m.id)) continue;
    const mine = rows.filter((r) => r.p.may_id === m.id), a = aggregate(mine.map((r) => r.c));
    if (mine.length && a.nSX) hang.push({ ten: `${m.ma} · ${m.ten}`, loai: 'Máy đơn', may: m, rows: mine, a, n: mine.length, xanh: m.nguong_xanh, vang: m.nguong_vang, muc: m.oee_muc_tieu });
  }
  hang.sort((x, y) => (y.a.OEE ?? -1) - (x.a.OEE ?? -1));
  const may = machines.map((m) => {
    const mine = rows.filter((r) => r.p.may_id === m.id), a = aggregate(mine.map((r) => r.c));
    let lan = 0, phut = 0;
    for (const r of mine) for (const s of r.p.dung_may || []) if (s.goc !== false) { lan++; phut += +s.phut || 0; }
    return { m, a, lan, phut, thuoc: cat.lineNames(m.id) || 'Máy đơn' };
  }).filter((x) => x.a.n && x.a.nSX).sort((x, y) => y.phut - x.phut || y.lan - x.lan);
  return { hang, may };
}
