// v1.21 — CÔNG THỨC tính các chỉ số OEE và liên quan (A, P, Q, OEE, TEEP, OPE, Loading, MTBF, MTTR, 6 tổn thất lớn)
// + quy ước theo loại thiết bị (liên tục / theo mẻ / phụ trợ). Trang chỉ đọc, ai cũng xem được. Nguồn: DAC_TA_APP.md mục 5.
import { icon } from '../lib.js';

const bang = (cols, rows, cls = '') => `<div class="nn-table-wrap"><table class="nn-table ${cls}"><thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>
  ${rows.map((r) => `<tr>${r.map((c, i) => `<td${i === 0 ? ' style="font-weight:600"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const ct = (s) => `<span class="nn-mono">${s}</span>`;

export async function render(main) {
  main.innerHTML = `<div class="page-head"><div><div class="t-page">Công thức tính chỉ số</div>
    <div class="muted">OEE · A · P · Q · TEEP · OPE · Loading · MTBF · MTTR · 6 tổn thất lớn — và quy ước theo từng loại thiết bị</div></div>
    <div class="nn-row no-print" style="padding:0"><a class="nn-btn nn-btn-secondary nn-btn-lg" href="#/hom-nay">${icon('chart', 18)}Xem tổng quan</a>
    <button class="nn-btn nn-btn-primary nn-btn-lg" data-print>${icon('print', 18)}In / Lưu PDF</button></div></div>

    <section class="card section"><div class="card-head"><div class="t-h2">1. Công thức các chỉ số</div></div>
      ${bang(['Chỉ số', 'Công thức', 'Giải thích'], [
        ['Thời gian ca', ct('Giờ kết thúc − Giờ bắt đầu'), 'Giờ thực tế ghi trên phiếu (qua đêm vẫn tính đúng).'],
        ['PPT — thời gian chạy kế hoạch', ct('Thời gian ca − Nghỉ − Dừng có kế hoạch'), 'Phần thời gian máy được yêu cầu chạy. Nghỉ giữa ca, họp đầu ca, không có đơn hàng… không tính là tổn thất.'],
        ['Run time — thời gian chạy thực', ct('PPT − Tổng thời gian dừng'), 'Trừ mọi lần dừng máy (kể cả dừng ngắn), kể cả lần dừng phái sinh do máy khác trong chuyền gây lỗi.'],
        ['CT lý tưởng', ct('1 ÷ Tốc độ định mức'), 'Phút cho 1 sản phẩm (máy theo mẻ: phút cho 1 mẻ). Tốc độ định mức khai ở Danh mục theo máy / dây chuyền × sản phẩm.'],
        ['A — Availability (độ sẵn sàng)', ct('Run time ÷ PPT'), 'Máy chạy được bao nhiêu % thời gian yêu cầu.'],
        ['P — Performance (hiệu suất)', ct('(Tổng SL × CT lý tưởng) ÷ Run time'), 'Trong thời gian chạy, máy chạy nhanh bằng bao nhiêu % tốc độ định mức.'],
        ['Q — Quality (chất lượng)', ct('SL đạt ÷ Tổng SL'), 'SL đạt = Tổng SL − lỗi trong quá trình − lỗi khởi động. Lỗi QC đầu vào của Đóng gói chỉ ghi nhận, không trừ.'],
        ['OEE', ct('A × P × Q') + ' = ' + ct('(SL đạt × CT lý tưởng) ÷ PPT'), 'Thời gian tạo ra sản phẩm đạt ÷ thời gian yêu cầu chạy. Xanh ≥ 85%, vàng 60–85%, đỏ &lt; 60% (chỉnh riêng từng máy ở Danh mục → Máy).'],
        ['Loading', ct('PPT ÷ Thời gian lịch'), 'Thời gian lịch = 24 giờ × số ngày × số dây chuyền / máy đơn (mỗi dây chuyền tính 1 lần).'],
        ['TEEP', ct('Thời gian sản xuất hiệu quả ÷ Thời gian lịch') + ' = ' + ct('OEE × Loading'), 'OEE tính trên cả 24 giờ, cho thấy còn bao nhiêu công suất chưa dùng.'],
        ['OPE — OEE toàn dây chuyền / nhà máy', ct('Σ Thời gian sản xuất hiệu quả ÷ Σ PPT'), 'Mỗi dây chuyền tính 1 lần theo máy cuối chuyền; không gồm máy phụ trợ. OEE từng máy trong 1 chuyền bằng nhau vì cùng sản lượng cuối chuyền.'],
        ['MTBF', ct('Run time ÷ Số lần dừng do hỏng hóc'), 'Trung bình bao lâu hỏng 1 lần. Chỉ tính lần dừng gốc nhóm Hỏng hóc; máy sản xuất và máy phụ trợ tính riêng.'],
        ['MTTR', ct('Tổng phút dừng do hỏng hóc ÷ Số lần dừng do hỏng hóc'), 'Trung bình mất bao nhiêu phút để sửa 1 lần hỏng.'],
      ])}</section>

    <section class="card section"><div class="card-head"><div class="t-h2">2. Sáu tổn thất lớn <span class="t-cap">(quy ra phút để vẽ Pareto)</span></div></div>
      ${bang(['Nhóm', 'Cách tính'], [
        ['1. Hỏng hóc thiết bị', 'Tổng phút các lần dừng thuộc nhóm 1.'],
        ['2. Chuẩn bị / điều chỉnh', 'Vệ sinh, đổi dòng sản phẩm, đổi tem / chai / nắp… (các mã lỗi nhóm 2).'],
        ['3. Dừng ngắn / chạy không tải', 'Các lần dừng dưới ngưỡng dừng ngắn (mặc định 5 phút) và các mã lỗi nhóm 3.'],
        ['4. Giảm tốc độ', ct('Run time − Tổng SL × CT lý tưởng') + ' (cộng thêm các lần dừng gắn nhóm 4).'],
        ['5. Lỗi trong quá trình', ct('SL lỗi trong quá trình × CT lý tưởng') + '.'],
        ['6. Lỗi khởi động', ct('SL lỗi khởi động × CT lý tưởng') + '.'],
      ])}</section>

    <section class="card section"><div class="card-head"><div class="t-h2">3. Quy ước theo loại thiết bị <span class="t-cap">(chọn ở Danh mục → Máy → Cách tính chỉ số)</span></div></div>
      ${bang(['Loại thiết bị', 'A (độ sẵn sàng)', 'P (hiệu suất)', 'Q (chất lượng)', 'Lưu ý quan trọng', 'Trong app'], [
        ['Máy chạy liên tục<br><span class="t-cap">(đóng gói, dây chuyền, máy đơn có tốc độ sp/phút)</span>',
          ct('Run time ÷ PPT'), ct('(SL × CT) ÷ Run time'), ct('SL đạt ÷ Tổng SL'),
          'Dây chuyền tính theo máy cuối chuyền; tốc độ lấy theo máy nút cổ chai.', '<b>Cách tính: Liên tục</b> — tính đủ A, P, Q, OEE.'],
        ['Máy theo mẻ<br><span class="t-cap">(máy hấp, hệ pha chế, hệ tạo sợi, bồn nấu, nồi tiệt trùng)</span>',
          ct('Giờ chạy thực ÷ Giờ kế hoạch'), ct('(Số mẻ × Thời gian chuẩn 1 mẻ) ÷ Giờ chạy thực') + '<br>so sánh thời gian mẻ thực tế với chuẩn',
          ct('Mẻ đạt ngay lần đầu ÷ Tổng số mẻ'),
          'Phải chốt rõ <i>Thời gian chuẩn 1 mẻ</i> gồm những bước nào (nạp, xử lý / nấu, xả, tráng / vệ sinh giữa mẻ) và dùng đúng một cách cho cả nhà máy. Tỷ lệ tải (kg / mẻ) theo dõi riêng, chưa tính vào P.',
          '<b>Cách tính: Theo mẻ</b> — sản lượng là số mẻ, CT lý tưởng là phút / mẻ (nhập ở Danh mục → SP &amp; tốc độ theo máy). Đã tính đủ A, P, Q, OEE.'],
        ['Lò hơi',
          ct('Giờ sẵn sàng cấp hơi ÷ Giờ lịch sản xuất'), 'Hiệu suất sinh hơi (hoặc suất tiêu hao nhiên liệu so với định mức)',
          '% thời gian áp suất hơi đạt chuẩn và nước cấp đạt chuẩn',
          'Ưu tiên theo dõi <b>Availability</b> và <b>định mức nhiên liệu</b> hơn là con số OEE tổng.',
          '<b>Cách tính: Phụ trợ</b> — hiện chỉ tính A, MTBF, MTTR; P, Q ghi quy ước, <u>chưa tính</u>.'],
        ['Máy nén khí',
          ct('Giờ sẵn sàng cấp khí ÷ Giờ lịch sản xuất'), 'Tỷ lệ chạy có tải: ' + ct('Load ÷ (Load + Unload)'),
          '% thời gian đạt áp suất chuẩn và khí khô, không lẫn nước / dầu',
          'Chạy không tải (Unload) nhiều làm giảm P và tốn điện trực tiếp.',
          '<b>Cách tính: Phụ trợ</b> — hiện chỉ tính A, MTBF, MTTR; P, Q ghi quy ước, <u>chưa tính</u>.'],
      ], 'ct-loai')}
      <p class="t-cap" style="margin-top:8px">Máy phụ trợ (lò hơi, khí nén, nước làm mềm…) không có sản lượng nên <b>không vào OEE, TEEP, OPE và 6 tổn thất</b> của nhà máy; độ sẵn sàng, MTBF, MTTR của chúng tính riêng.</p></section>

    <section class="card section"><div class="card-head"><div class="t-h2">4. Ví dụ tính</div></div>
      ${bang(['', 'Máy chạy liên tục', 'Máy theo mẻ'], [
        ['Số liệu', 'Ca 8 giờ = 480 phút, nghỉ 30, dừng máy 50 phút; tốc độ 100 sp/phút; chạy 36.000 sp, lỗi 1.000.',
          'Ca 480 phút, nghỉ 30, dừng 30 phút; chuẩn 60 phút / mẻ; chạy 6 mẻ, 1 mẻ lỗi.'],
        ['PPT · Run time', 'PPT = 480 − 30 = 450 · Run time = 450 − 50 = 400', 'PPT = 450 · Run time = 450 − 30 = 420'],
        ['A', '400 ÷ 450 = <b>88,9%</b>', '420 ÷ 450 = <b>93,3%</b>'],
        ['P', '(36.000 × 0,01) ÷ 400 = <b>90,0%</b>', '(6 × 60) ÷ 420 = <b>85,7%</b>'],
        ['Q', '35.000 ÷ 36.000 = <b>97,2%</b>', '5 ÷ 6 = <b>83,3%</b>'],
        ['OEE', '88,9% × 90,0% × 97,2% = <b>77,8%</b><br><span class="t-cap">(kiểm: 35.000 × 0,01 ÷ 450 = 77,8%)</span>', '93,3% × 85,7% × 83,3% = <b>66,7%</b><br><span class="t-cap">(kiểm: 5 × 60 ÷ 450 = 66,7%)</span>'],
      ])}</section>`;
  main.querySelector('[data-print]').onclick = () => window.print();
}
