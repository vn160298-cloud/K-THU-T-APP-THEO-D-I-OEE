// v1.16 — NỘI DUNG HƯỚNG DẪN SỬ DỤNG trong app (soạn theo file DỮ LIỆU/HUONG_DAN_SU_DUNG_APP_v1.15.docx). v1.25: cập nhật menu theo vai trò, Tổng quan sản xuất, Kíp & ca, Nhân sự theo ca. v1.27: mục 5.5 Biên bản giao ca A4, chữ ký Kíp ở 8.11. v1.28: nghỉ có kế hoạch theo kíp (8.11), Thành phẩm / Bán thành phẩm / Xếp xe (8.12), quy cách gõ tự do. v1.31: Báo cáo giao ca chọn nhiều phiếu tải PDF / ảnh / gửi Zalo, tổ trưởng xem phiếu mọi bộ phận (5.5), sửa Con người sau khi gửi (5.4), khung Hàng QC lần 2 và cột Mã đơn hàng (5.4), mỗi STT xe 1 dòng (4.2). v1.41: Kế toán xem 2 ô Tổng quan mới, Quản lý mọi nhà máy, nghỉ theo chế độ (8.13). v1.40: phiếu Đóng gói gộp bảng theo dây chuyền / máy (4.1–4.3), phiếu ghi dở, công thức ở Tổng quan, bản in ghi tên thành phẩm + kíp. v1.39: lại 1 dòng nhiều xe, bỏ số lớp, thêm Số lượng dư (4.2), tên BTP đầy đủ khi in (5.5). v1.30.2: loại lỗi bắt buộc chọn ở Chất lượng giao ca. v1.30: nhật ký xóa được bằng PIN (7.5), người xử lý + tình trạng lỗi bắt buộc (3.4), số lớp bỏ cho sản phẩm Gói (4.2), người vắng / tăng ca theo kíp (5.4). v1.29: sản lượng đạt (3.3), Tổng quan theo ngày (7.1), Kế toán + Nhân sự kíp của tôi (8.13), Tải PDF A4 (5.5), ô nhập tay.
// Cấu trúc: chương (c) -> mục (s) -> khối nội dung. Khối: p (đoạn), steps (các bước đánh số; mục [chữ, [ý con]]),
// bullets (gạch đầu dòng), box (tip / warn), table (head, rows). **chữ** = in đậm, dấu xuống dòng trong ô bảng = xuống dòng.
// ai: nhóm vai trò của chương — all: mọi người · sx/dg: vận hành Sản xuất / Đóng gói · tt: tổ trưởng · kt: kỹ thuật · ql: quản lý · ad: admin.
export const HUONG_DAN = [
 {
  "id": "c1",
  "t": "1. Giới thiệu chung",
  "ai": "all",
  "parts": [
   {
    "id": "c1-0",
    "t": "",
    "b": [
     {
      "t": "p",
      "x": "App dùng để ghi nhận vận hành máy theo ca, theo dõi lỗi dừng máy, lập báo cáo giao ca và tự tính các chỉ số OEE, TEEP, OPE, MTBF, MTTR, 6 tổn thất lớn cho từng máy, dây chuyền, bộ phận và nhà máy."
     },
     {
      "t": "p",
      "x": "App chạy trên trình duyệt (điện thoại hoặc máy tính), cài được lên màn hình chính điện thoại như một ứng dụng, và **vẫn ghi phiếu được khi mất mạng** (phiếu tự gửi khi có mạng lại)."
     }
    ]
   },
   {
    "id": "s1-1",
    "t": "1.1. Các vai trò",
    "b": [
     {
      "t": "table",
      "head": [
       "Vai trò",
       "Ai dùng",
       "Việc chính"
      ],
      "rows": [
       [
        "Vận hành",
        "Công nhân đứng máy Sản xuất / Đóng gói",
        "Ghi phiếu ghi nhận vận hành máy mỗi ca; ghi các lần dừng máy; xem **Danh sách phiếu** của bộ phận mình. Thường **mỗi kíp dùng chung 1 tài khoản**: người ghi chọn đúng người đứng máy ở ô Người vận hành"
       ],
       [
        "Tổ phó / Tổ trưởng",
        "Tổ trưởng, tổ phó ca",
        "**Mỗi người 1 tài khoản riêng.** Ghi phiếu thay vận hành; kiểm tra và **xác nhận, khóa phiếu**; yêu cầu mở khóa; lập **báo cáo giao ca**"
       ],
       [
        "Kỹ thuật",
        "Nhân viên bộ phận Kỹ thuật",
        "Cập nhật **tình trạng xử lý lỗi**; lập giao ca Kỹ thuật (lò hơi, khí nén, nước làm mềm…)"
       ],
       [
        "Quản lý",
        "Quản lý xưởng / nhà máy",
        "**Mỗi người 1 tài khoản riêng.** Theo dõi **Tổng quan sản xuất** (chỉ số OEE, lỗi, trạng thái máy), danh sách phiếu, giao ca, báo cáo; xác nhận phiếu; **mở khóa phiếu**, duyệt yêu cầu mở khóa; xem nhật ký thao tác; trả lời góp ý"
       ],
       [
        "Kế toán",
        "Kế toán nhà máy (từ bản 1.29)",
        "Chỉ **xem**: Tổng quan (Con người, Sản lượng), **Báo cáo giao ca** (tải PDF A4 để in), **Xuất dữ liệu** sản lượng và chấm có mặt / tăng ca (xem mục 8.13). Không ghi, sửa, xóa được gì."
       ],
       [
        "Admin nhà máy",
        "Người quản trị app của 1 nhà máy",
        "Mọi quyền của Quản lý + **Danh mục** (máy, mã lỗi, sản phẩm, tốc độ, kíp & ca, nhân sự, phân công…), cấp PIN, lưu trữ, nhập dữ liệu cũ"
       ],
       [
        "Admin tổng",
        "Admin không gắn nhà máy",
        "Như Admin nhà máy nhưng xem và quản lý **tất cả nhà máy**"
       ]
      ]
     },
     {
      "t": "box",
      "kind": "tip",
      "items": [
       "Vận hành, tổ phó, tổ trưởng đã gán bộ phận **chỉ thấy máy, phiếu và báo cáo giao ca của bộ phận mình**. Kỹ thuật, Quản lý, Admin thấy mọi bộ phận của nhà máy.",
       "Mỗi người chỉ thấy nhà máy của mình; riêng Admin tổng đổi được nhà máy đang xem.",
       "**Menu theo vai trò:** Vận hành chỉ có **Phiếu ghi nhận vận hành máy** và **Danh sách phiếu** của bộ phận mình; Tổ trưởng / Tổ phó thêm **Phiếu báo cáo giao ca**; Quản lý và Admin có **Tổng quan sản xuất**, Lỗi cần xử lý, Theo dõi và Quản trị. Ai cũng có **Hướng dẫn sử dụng**, **Góp ý app**, **Tài khoản**."
      ]
     }
    ]
   },
   {
    "id": "s1-2",
    "t": "1.2. Bảng quyền tóm tắt",
    "b": [
     {
      "t": "table",
      "head": [
       "Thao tác",
       "Vận hành",
       "Tổ phó / Tổ trưởng",
       "Kỹ thuật",
       "Quản lý",
       "Admin"
      ],
      "rows": [
       [
        "Ghi phiếu vận hành máy",
        "✓",
        "✓ (phải chọn người vận hành)",
        "—",
        "✓",
        "✓"
       ],
       [
        "Sửa / xóa phiếu chưa khóa",
        "Phiếu mình tạo",
        "Phiếu bộ phận mình",
        "—",
        "✓",
        "✓"
       ],
       [
        "Xác nhận và khóa phiếu",
        "—",
        "✓",
        "—",
        "✓",
        "✓"
       ],
       [
        "Sửa / xóa phiếu đã khóa",
        "Không ai được — phải mở khóa trước",
        "",
        "",
        "",
        ""
       ],
       [
        "Yêu cầu mở khóa",
        "Phiếu mình tạo",
        "✓",
        "—",
        "(mở thẳng)",
        "(mở thẳng)"
       ],
       [
        "Mở khóa, duyệt / từ chối yêu cầu",
        "—",
        "—",
        "—",
        "✓",
        "✓"
       ],
       [
        "Cập nhật tình trạng lỗi",
        "—",
        "—",
        "✓",
        "✓",
        "✓"
       ],
       [
        "Lập / gửi giao ca Sản xuất, Đóng gói",
        "Chỉ xem",
        "✓ (bộ phận mình)",
        "Chỉ xem",
        "✓",
        "✓"
       ],
       [
        "Lập / nhận giao ca Kỹ thuật",
        "—",
        "✓",
        "✓",
        "✓",
        "✓"
       ],
       [
        "Mở khóa giao ca",
        "—",
        "—",
        "—",
        "✓",
        "✓"
       ],
       [
        "Xóa báo cáo giao ca",
        "—",
        "—",
        "—",
        "—",
        "✓"
       ],
       [
        "Nhật ký thao tác, Yêu cầu mở khóa (menu)",
        "—",
        "—",
        "—",
        "✓",
        "✓"
       ],
       [
        "Danh mục, Dung lượng & lưu trữ, Nhập dữ liệu cũ",
        "—",
        "—",
        "—",
        "—",
        "✓"
       ],
       [
        "Trả lời góp ý",
        "—",
        "—",
        "—",
        "✓",
        "✓"
       ]
      ]
     },
     {
      "t": "box",
      "kind": "warn",
      "items": [
       "Phiếu đã **xác nhận và khóa** thì **không ai** sửa hay xóa được, kể cả Admin. Muốn sửa phải mở khóa (Quản lý / Admin, có ghi lý do), sửa xong xác nhận lại. Mọi thao tác đều được ghi vào nhật ký, không xóa được."
      ]
     }
    ]
   }
  ]
 },
 {
  "id": "c2",
  "t": "2. Bắt đầu sử dụng (mọi người)",
  "ai": "all",
  "parts": [
   {
    "id": "s2-1",
    "t": "2.1. Đăng nhập",
    "b": [
     {
      "t": "steps",
      "items": [
       "Mở địa chỉ app trên điện thoại (Chrome hoặc Safari) hoặc máy tính.",
       "Nhập **Mã nhân viên** và **Mã PIN** (4–6 số) do Admin cấp.",
       "Bấm **Đăng nhập**. Lần sau mở app sẽ vào thẳng, kể cả khi mất mạng."
      ]
     },
     {
      "t": "table",
      "head": [
       "Thông báo",
       "Cách xử lý"
      ],
      "rows": [
       [
        "Sai mã nhân viên hoặc PIN",
        "Kiểm tra lại mã, PIN. Quên PIN thì nhờ Admin cấp lại."
       ],
       [
        "Tài khoản chưa được gán nhân sự — liên hệ Admin",
        "Admin chưa tạo nhân sự cho mã này."
       ],
       [
        "Tài khoản đã ngưng hoạt động",
        "Admin đã tắt tài khoản; liên hệ Admin."
       ]
      ]
     }
    ]
   },
   {
    "id": "s2-2",
    "t": "2.2. Cài app lên màn hình chính điện thoại",
    "b": [
     {
      "t": "bullets",
      "items": [
       "**Android (Chrome):** bấm menu ⋮ → **Thêm vào màn hình chính** (hoặc **Cài đặt ứng dụng**).",
       "**iPhone (Safari):** bấm nút **Chia sẻ** → **Thêm vào MH chính**.",
       "Sau đó mở app từ biểu tượng trên màn hình chính: app chạy toàn màn hình, không có thanh địa chỉ."
      ]
     }
    ]
   },
   {
    "id": "s2-3",
    "t": "2.3. Bố cục màn hình",
    "b": [
     {
      "t": "p",
      "x": "**Trên điện thoại**, thanh dưới cùng đổi theo vai trò. **Vận hành**: **Ghi phiếu**, **Danh sách**, **Thêm**. **Tổ trưởng / Tổ phó**: **Ghi phiếu**, **Giao ca**, **Danh sách**, **Thêm**. **Quản lý / Admin**: **Tổng quan**, **Lỗi** (số đỏ = lỗi quá hạn chưa xử lý), **Phiếu**, **Thêm**. Nút **Thêm** mở các mục còn lại, trong đó luôn có **Hướng dẫn sử dụng**, **Góp ý app** và **Tài khoản**."
     },
     {
      "t": "p",
      "x": "**Trên máy tính**, menu nằm bên trái. Vận hành và Tổ trưởng chỉ thấy các mục của bộ phận mình (**Phiếu ghi nhận vận hành máy**, **Phiếu báo cáo giao ca** — riêng tổ trưởng —, **Danh sách phiếu**) và mục **Cá nhân**. Quản lý / Admin thấy **Tổng quan sản xuất**, **Lỗi cần xử lý**, nhóm **Theo dõi** (Danh sách phiếu, Báo cáo giao ca, Lịch tháng, Báo cáo, Xuất dữ liệu), nhóm **Quản trị** và **Cá nhân**. Kỹ thuật vẫn thấy các nhóm Sản xuất / Đóng gói / Kỹ thuật như trước."
     },
     { "t": "box", "kind": "tip", "items": ["Nút **?** trên đầu trang (cạnh tên của bạn) mở **Hướng dẫn sử dụng** đúng phần của trang đang xem. Hướng dẫn đầy đủ ở **Thêm → Hướng dẫn sử dụng** (máy tính: menu bên trái, nhóm Cá nhân)."] },
     {
      "t": "p",
      "x": "Trang **Tổng quan sản xuất** (Quản lý, Admin, Kỹ thuật) gồm **10 ô**: con người, sản lượng và lỗi, OEE, TEEP, OPE, MTBF, MTTR, lỗi dừng máy, 6 tổn thất, việc tồn đọng. Mới mở ra xem **7 ngày qua**; đổi ở **thanh lọc chung** trên cùng hoặc lọc riêng ngay trong từng ô. Xem chi tiết ở mục 7.1."
     }
    ]
   },
   {
    "id": "s2-4",
    "t": "2.4. Tài khoản: đổi PIN, giao diện, đăng xuất",
    "b": [
     {
      "t": "p",
      "x": "Bấm biểu tượng người ở góc phải trên (hoặc **Thêm** → **Tài khoản**)."
     },
     {
      "t": "bullets",
      "items": [
       "**Đổi PIN:** nhập **PIN mới (4–6 số)** và **Nhập lại PIN mới** → bấm **Đổi PIN**.",
       "**Giao diện:** chọn Sáng / Tối.",
       "**Tải lại dữ liệu & bản mới:** bấm khi app mới được cập nhật hoặc danh mục vừa thay đổi.",
       "**Đăng xuất:** nếu còn phiếu chưa gửi, app sẽ hỏi lại; phiếu đó tự gửi khi đăng nhập lại."
      ]
     }
    ]
   },
   {
    "id": "s2-5",
    "t": "2.5. Khi mất mạng",
    "b": [
     {
      "t": "bullets",
      "items": [
       "Vẫn ghi phiếu và bấm **Gửi phiếu** bình thường. App báo phiếu đã lưu trên máy và **tự gửi khi có mạng**.",
       "Đầu trang hiện **Ngoại tuyến · n** hoặc **Chờ gửi n**. Có mạng lại, app tự gửi và báo \"Đã gửi n phiếu chờ đồng bộ\".",
       "Phiếu bị máy chủ từ chối: mở **Ghi phiếu**, khối **Chờ gửi lên máy chủ**, bấm vào phiếu để sửa rồi gửi lại.",
       "Các trang số liệu (Tổng quan sản xuất, Lỗi…) cần có mạng mới cập nhật."
      ]
     },
     {
      "t": "box",
      "kind": "tip",
      "items": [
       "Phiếu đang ghi dở được **tự lưu** theo tài khoản (\"Đã tự lưu lúc …\"). Thoát app hoặc đổi sang máy khác vẫn mở tiếp được trong **Ghi phiếu → Phiếu đang ghi dở**."
      ]
     }
    ]
   },
   {
    "id": "s2-6",
    "t": "2.6. Góp ý app",
    "b": [
     {
      "t": "p",
      "x": "Vào **Thêm → Góp ý app**. Chọn **Loại góp ý** (Đề xuất / Báo lỗi / Khác), ghi **Ở màn hình nào** (không bắt buộc) và **Nội dung góp ý** → **Gửi góp ý**. Bạn xem được góp ý của mình và câu trả lời của Quản lý / Admin."
     }
    ]
   }
  ]
 },
 {
  "id": "c3",
  "t": "3. Vận hành — Bộ phận Sản xuất",
  "ai": "sx",
  "parts": [
   {
    "id": "c3-0",
    "t": "",
    "b": [
     {
      "t": "p",
      "x": "Mỗi ca, mỗi máy đơn hoặc mỗi dây chuyền ghi **1 phiếu ghi nhận vận hành máy**. Phiếu dây chuyền ghi chung cho cả chuyền; sản lượng đếm ở máy cuối chuyền, lỗi dừng gắn vào máy gây lỗi."
     }
    ]
   },
   {
    "id": "s3-1",
    "t": "3.1. Mở phiếu mới",
    "b": [
     {
      "t": "steps",
      "items": [
       "Bấm **Ghi phiếu** ở thanh dưới (máy tính: **Sản xuất → Phiếu ghi nhận vận hành máy**).",
       "Trang **Ghi phiếu** hiện các phiếu đang ghi dở. Bấm **Tạo phiếu mới**. Đang có phiếu ghi dở mà bấm **Ghi phiếu mới** thì app hỏi: **Mở phiếu ghi dở** hay **Tạo phiếu mới** (từ bản 1.40). Tải lại trang hoặc đóng app khi đang ghi, mở lại sẽ vào đúng phiếu đó."
      ]
     }
    ]
   },
   {
    "id": "s3-2",
    "t": "3.2. Phần \"Thông tin chung\"",
    "b": [
     {
      "t": "steps",
      "items": [
       [
        "**Bộ phận**, **Khu vực sản xuất**: chọn để thu hẹp danh sách máy.",
        null
       ],
       [
        "**Dây chuyền / Máy**: chọn dây chuyền (nếu máy thuộc chuyền) hoặc máy đơn.",
        [
         "Phiếu dây chuyền hiện **Các máy chạy trong ca**: bỏ tích máy không chạy. Máy cuối chuyền không bỏ tích được."
        ]
       ],
       [
        "**Ngày**, **Ca**: app tự chọn theo giờ hiện tại và tự điền giờ ca. Chọn **Kíp** nếu có.",
        null
       ],
       [
        "**Sản phẩm**: chỉ hiện sản phẩm đã khai cho máy / chuyền đó.",
        null
       ],
       [
        "**Tốc độ định mức**: tự điền theo danh mục (khóa, không sửa). Chưa khai thì app cho nhập tạm. Máy chạy theo mẻ thì ô này là **Thời gian chuẩn / mẻ**.",
        null
       ],
       [
        "**Người vận hành**: tự điền chính bạn. Có thể chọn **Tổ trưởng / Tổ phó** và **Kỹ thuật** của ca.",
        null
       ]
      ]
     },
     {
      "t": "box",
      "kind": "tip",
      "items": [
       "Khi 2–3 dây chuyền / máy cùng chạy một sản phẩm, tích **Ghi chung nhiều dây chuyền / máy** để ghi một lần: mỗi line có ô giờ chạy, người vận hành, Tổng SL, SL lỗi riêng."
      ]
     }
    ]
   },
   {
    "id": "s3-3",
    "t": "3.3. Phần \"Thời gian & sản lượng\"",
    "b": [
     {
      "t": "bullets",
      "items": [
       "**Giờ bắt đầu / Giờ kết thúc**: giờ chạy thực tế (sửa được nếu chạy sớm / trễ hơn ca).",
       "**Nghỉ + dừng có kế hoạch** (phút): cộng chung nghỉ giữa ca, họp đầu ca, bảo trì định kỳ, không có đơn hàng… Phần này **không tính là tổn thất**.",
       "**SL kế hoạch**: để báo cáo giao ca tính SL còn lại.",
       "**Sản lượng đạt (không gồm hàng lỗi)** (từ bản 1.29): chỉ nhập số hàng ĐẠT (phiếu dây chuyền: đếm ở máy cuối chuyền).",
       "**Tổng SL lỗi**: tổng số lỗi trong ca. Phiếu chỉ ghi tổng số lỗi; **loại lỗi** tổ trưởng chọn ở Báo cáo giao ca (mục Chất lượng) — dòng lỗi tự chép từ phiếu để trống loại lỗi và **bắt buộc chọn** trước khi gửi. App tự cộng lỗi vào sản lượng đạt thành ô **Máy đếm được (tính OEE)** nên **OEE không đổi**. Phiếu ghi trước bản 1.29 vẫn giữ số cũ (đã gồm lỗi) và app tự trừ lỗi khi hiển thị sản lượng đạt.",
       "Máy theo mẻ: hai ô thành **Số mẻ đạt** và **Số mẻ lỗi**."
      ]
     }
    ]
   },
   {
    "id": "s3-4",
    "t": "3.4. Ghi các lần dừng máy",
    "b": [
     {
      "t": "p",
      "x": "Mỗi lần máy dừng ngoài kế hoạch, bấm **Thêm lần dừng** và điền:"
     },
     {
      "t": "bullets",
      "items": [
       "**Máy gây lỗi** (phiếu dây chuyền).",
       "**Tên lỗi**: gõ để tìm. Mã lỗi, nhóm tổn thất, loại lỗi, mức độ **tự điền**. Không có trong danh sách thì chọn **Lỗi khác (ghi rõ ở ghi chú)** — khi đó phải chọn **Nhóm 6 tổn thất**, **Loại lỗi** và **bắt buộc ghi chú**.",
       "**Mức độ xử lý**: \"Dừng máy — chỉnh ngay\" hoặc \"Chạy tạm — chỉnh sau\".",
       "**Bắt đầu dừng / Kết thúc dừng**: phải nằm trong giờ chạy của phiếu. Máy còn đang dừng thì để trống giờ kết thúc. Dừng dưới 5 phút tự tính là **dừng ngắn**.",
       "**Cả chuyền dừng** (phiếu dây chuyền): tích nếu cả chuyền phải dừng theo.",
       "**Người xử lý chính** (bắt buộc), **Người hỗ trợ**, **Tình trạng lỗi** (bắt buộc, không điền sẵn: phải chọn 1 trong Chờ xử lý / Chờ vật tư / Đã xử lý / Chưa khắc phục được), **Ghi chú**."
      ]
     }
    ]
   },
   {
    "id": "s3-5",
    "t": "3.5. Kiểm tra chỉ số tạm tính, xem lại và gửi",
    "b": [
     {
      "t": "steps",
      "items": [
       "Cuối phiếu có **Chỉ số tạm tính** (OEE, Availability, Performance, Quality). Nếu Performance trên 100%, kiểm tra lại tốc độ / sản lượng / giờ.",
       "Bấm **Gửi phiếu**. App kiểm tra; thiếu gì sẽ báo \"Chưa gửi được phiếu\" kèm danh sách lỗi.",
       "Hộp **Xem lại phiếu trước khi gửi** hiện ra: bấm **Quay lại sửa** nếu cần, hoặc **Xác nhận gửi**.",
       "App báo \"Đã gửi phiếu — chờ tổ trưởng xác nhận\"."
      ]
     },
     {
      "t": "table",
      "head": [
       "App báo",
       "Nghĩa là / cách sửa"
      ],
      "rows": [
       [
        "Chưa chọn dây chuyền / máy, ca, sản phẩm",
        "Chọn đủ các ô có dấu *"
       ],
       [
        "Chưa có tốc độ định mức",
        "Nhập tạm tốc độ, báo Admin khai vào danh mục"
       ],
       [
        "Tổng SL lỗi lớn hơn tổng sản lượng",
        "Kiểm tra lại số"
       ],
       [
        "Lần dừng i: chọn \"Lỗi khác…\" thì phải ghi rõ lỗi cụ thể vào ô Ghi chú",
        "Ghi chú lỗi cụ thể"
       ],
       [
        "Lần dừng i: giờ bắt đầu … nằm ngoài giờ chạy",
        "Giờ dừng phải nằm trong giờ bắt đầu – kết thúc của phiếu"
       ],
       [
        "Tổng thời gian dừng vượt thời gian ca",
        "Kiểm tra lại giờ các lần dừng"
       ],
       [
        "Đã có phiếu của máy X ngày … ca này — mở phiếu đó để sửa",
        "Mỗi máy + ngày + ca chỉ có 1 phiếu; mở phiếu cũ để sửa"
       ],
       [
        "Máy dùng chung … đã có phiếu ca này ở dây chuyền khác",
        "Máy dùng chung chỉ tính cho dây chuyền ghi phiếu trước"
       ]
      ]
     }
    ]
   },
   {
    "id": "s3-6",
    "t": "3.6. Xem, sửa, xóa phiếu đã gửi",
    "b": [
     {
      "t": "steps",
      "items": [
       "Vào **Sản xuất → Danh sách phiếu** (điện thoại: **Thêm → Sản xuất → Danh sách phiếu**). Mặc định xem 7 ngày gần nhất, luôn kèm các phiếu **chưa xác nhận** cũ hơn.",
       "Bấm vào một dòng để mở **chi tiết phiếu**: chỉ số, thông tin phiếu, các lần dừng máy, lịch sử thao tác.",
       "Phiếu **Chờ xác nhận** do bạn tạo: bấm **Sửa phiếu** để sửa, hoặc **Xóa phiếu**.",
       "Phiếu **Đã xác nhận** (khóa): bấm **Yêu cầu mở khóa**, ghi rõ sai chỗ nào, cần sửa gì → chờ Quản lý duyệt."
      ]
     }
    ]
   },
   {
    "id": "s3-7",
    "t": "3.7. Theo dõi lỗi cần xử lý",
    "b": [
     {
      "t": "p",
      "x": "Nút **Lỗi** liệt kê mọi lần dừng chưa xử lý xong của các máy. Lỗi quá 4 giờ chưa xử lý được đánh dấu. Vận hành chỉ xem; bấm **Gửi qua Zalo** để chia sẻ lỗi vào nhóm, **Xem phiếu** để mở phiếu gốc. Việc cập nhật tình trạng do Kỹ thuật làm (mục 6)."
     }
    ]
   }
  ]
 },
 {
  "id": "c4",
  "t": "4. Vận hành — Bộ phận Đóng gói",
  "ai": "dg",
  "parts": [
   {
    "id": "c4-0",
    "t": "",
    "b": [
     {
      "t": "p",
      "x": "Phiếu Đóng gói giống phiếu Sản xuất ở phần **Thông tin chung** và **Các lần dừng máy** (mục 3), khác ở các điểm sau:"
     }
    ]
   },
   {
    "id": "s4-1",
    "t": "4.1. Thông tin chung và thời gian",
    "b": [
     {
      "t": "bullets",
      "items": [
       "**Dây chuyền / máy chạy trong ca** (từ bản 1.40) là một bảng chung: bấm **Thêm dây chuyền / máy**, tích một hoặc nhiều dòng. Mỗi dòng ghi **Sản phẩm chạy** (bấm ô để xổ danh sách, tích nhiều sản phẩm cùng lúc), tốc độ định mức (\"theo danh mục\" hoặc nhập tạm), **Giờ bắt đầu**, **Giờ kết thúc**, **Người vận hành**. Dây chuyền có nút **máy chạy** để bỏ tích máy không chạy.",
       "Không có ô Nghỉ (phút) và SL kế hoạch. Thay bằng **Nghỉ / dừng có kế hoạch (từ giờ – đến giờ)**: tự điền theo kíp đã chọn (chưa chọn kíp thì theo ca): nghỉ giữa ca và **Vệ sinh cuối ca** (15 phút cuối ca), sửa hoặc xóa được; muốn thêm thì bấm **Thêm khoảng nghỉ / dừng**, nhập **Từ**, **Đến**, **Lý do**."
      ]
     }
    ]
   },
   {
    "id": "s4-2",
    "t": "4.2. Bảng \"Sản lượng theo sản phẩm / lô / xe\"",
    "b": [
     {
      "t": "bullets",
      "items": [
       "Sản lượng của mọi dây chuyền / máy ghi chung **một bảng**. **Một sản phẩm (cùng ngày SX, mã lô) ghi 1 hàng**: chọn sản phẩm ở bảng trên thì bảng này tự có sẵn hàng. Trong hàng ghi 1 lần Tên sản phẩm, Ngày SX, Mã lô, STT xe SX, Kíp SX; khác ngày SX hoặc mã lô thì bấm **Thêm sản phẩm / lô**.",
       "Ô **Dây chuyền / Máy**: tích **một hoặc nhiều** dây chuyền / máy cùng làm sản phẩm đó.",
       "Mỗi **quy cách đóng gói** 1 dòng trong hàng (Thùng, Lẻ): bấm **Thêm quy cách đóng gói** để thêm. **STT xe SX** ghi chung cho cả hàng: bấm ô, tích các xe (yến chai 1–100, yến lon 4A1…4K10) rồi bấm **Xong**; xe ngoài danh sách gõ ở ô **Nhập thêm**.",
       "**Tổng SKU** = Thùng × số thành phẩm/thùng + Lẻ; **Tổng số lượng** = SKU × số BTP/thành phẩm. Hai ô này tự tính, sửa tay được (để trống thì tính lại).",
       "Nút **chép** ở đầu hàng chép cả hàng: hàng 1 xe thì hàng mới nhảy sang **xe kế tiếp chưa dùng**; hàng nhiều xe thì để trống xe và số lượng. Cuối bảng có tổng theo từng sản phẩm.",
       "**Quy cách đóng gói** chọn trong danh sách hoặc bấm **✎ Nhập tay quy cách…** (cuối danh sách) để gõ tự do. Gõ tự do thì app không tự tính được Tổng SKU / Tổng số lượng: bạn tự nhập hai ô này.",
       "Mỗi dây chuyền / máy **chỉ chọn được sản phẩm chạy trên nó** (khai ở Danh mục → Bán thành phẩm → Sửa → Máy chạy). Bỏ tích 1 sản phẩm khỏi dây chuyền thì dây chuyền đó rút khỏi hàng của sản phẩm ấy; hàng không còn dây chuyền nào thì bị xóa.",
       "**Nhiều dây chuyền cùng làm 1 hàng**: app tự chia sản lượng để tính OEE theo **giờ chạy thực × tốc độ định mức** (trừ trước giờ dành cho sản phẩm chạy riêng), và hiện bảng chia ở dưới. Vì chia theo cách này nên các dây chuyền chạy chung có **P gần bằng nhau**; muốn thấy chuyền nào chạy chậm thì ghi mỗi chuyền một hàng theo số thật.",
       "**Bảng Lỗi QC đầu vào** tự lấy từ bảng sản lượng: mỗi sản phẩm (cùng ngày SX, mã lô, kíp) **1 hàng**, dù đóng gói nhiều quy cách hay ở nhiều dây chuyền; xe gộp lại. **Số lượng tổng kiểm** bạn tự gõ, là tổng của các xe trong hàng (tối đa **15.000 mỗi xe**). Cột **Số lượng dư** ngoài cùng bên phải chỉ ghi lại để kế toán trừ vào số lỗi khi tính KPI — app không tự trừ."
      ]
     }
    ]
   },
   {
    "id": "s4-3",
    "t": "4.3. Lỗi sản phẩm",
    "b": [
     {
      "t": "bullets",
      "items": [
       "**Lỗi QC đầu vào đóng gói**: mỗi **bộ lỗi một bảng riêng** (sản phẩm cùng danh sách lỗi thì chung bảng: Chai, Lon, Ly, Bát…). Mỗi hàng ghi **SL tổng kiểm**, số lỗi từng cột, **Số lượng dư** (chỉ để kế toán tham khảo). Phần này **chỉ ghi nhận**, không trừ vào OEE.",
       "**Lỗi trong quá trình đóng gói** ghi chung một bảng: chọn **Dây chuyền / máy gây lỗi**, **Máy trong chuyền** (không bắt buộc), Sản phẩm, Lỗi, SL lỗi (lỗi khác thì bắt buộc ghi chú). Phần này **tính vào SL lỗi của OEE** của dây chuyền / máy đã chọn."
      ]
     },
     {
      "t": "box",
      "kind": "warn",
      "items": [
       "App chặn gửi nếu: dây chuyền / máy nào chưa có sản lượng, chưa chọn quy cách đóng gói, chưa nhập thùng / lẻ, thiếu tốc độ định mức của sản phẩm (nhập tạm ở bảng dây chuyền), hoặc khoảng nghỉ chưa đủ giờ từ – đến."
      ]
     }
    ]
   }
  ]
 },
 {
  "id": "c5",
  "t": "5. Tổ phó / Tổ trưởng",
  "ai": "tt",
  "parts": [
   {
    "id": "c5-0",
    "t": "",
    "b": [
     {
      "t": "p",
      "x": "Tổ phó và tổ trưởng có quyền như nhau. Ngoài việc ghi phiếu như vận hành (mục 3, 4), bạn làm thêm:"
     }
    ]
   },
   {
    "id": "s5-1",
    "t": "5.1. Ghi phiếu thay vận hành",
    "b": [
     {
      "t": "p",
      "x": "Khi tổ trưởng / tổ phó ghi phiếu, **bắt buộc chọn Người vận hành** của máy (ô gợi ý người được phân công; bấm **Xem tất cả nhân sự** nếu người làm thay). Tổ trưởng / tổ phó sửa được mọi phiếu chưa khóa của bộ phận mình."
     },
     {
      "t": "p",
      "x": "Ở cuối phiếu có ô **Xác nhận và khóa phiếu luôn**: tích nếu muốn gửi và khóa ngay."
     }
    ]
   },
   {
    "id": "s5-2",
    "t": "5.2. Xác nhận và khóa phiếu",
    "b": [
     {
      "t": "steps",
      "items": [
       "Mở **Danh sách phiếu**, lọc **Trạng thái: Chờ xác nhận**.",
       "Bấm vào phiếu, kiểm tra sản lượng, giờ, các lần dừng.",
       "Đúng thì bấm **Xác nhận và khóa** → **Xác nhận và khóa** ở hộp hỏi lại. Sai thì bấm **Sửa phiếu** để sửa trước."
      ]
     }
    ]
   },
   {
    "id": "s5-3",
    "t": "5.3. Yêu cầu mở khóa phiếu đã khóa",
    "b": [
     {
      "t": "steps",
      "items": [
       "Mở phiếu **Đã xác nhận**, bấm **Yêu cầu mở khóa**.",
       "Ghi rõ **nhập sai chỗ nào, cần sửa gì** (bắt buộc) → **Gửi yêu cầu**.",
       "Quản lý / Admin duyệt thì phiếu mở lại; sửa xong nhớ **xác nhận lại**."
      ]
     }
    ]
   },
   {
    "id": "s5-4",
    "t": "5.4. Lập báo cáo giao ca (Sản xuất / Đóng gói)",
    "b": [
     {
      "t": "steps",
      "items": [
       "Vào **Sản xuất** (hoặc **Đóng gói**) **→ Phiếu báo cáo giao ca** → **Lập báo cáo giao ca**.",
       "Chọn **Ngày**, **Ca**, **Kíp** (Bộ phận đã chọn sẵn).",
       "Bấm **Lấy số từ phiếu ghi nhận vận hành của ca này**: app tự điền Năng suất, Chất lượng, Máy móc từ các phiếu đúng bộ phận, ngày, ca, kíp.",
       "Bổ sung các phần còn lại (xem bảng dưới).",
       "Bấm **Lưu nháp** để lưu tạm, hoặc **Gửi báo cáo**. **Gửi xong là khóa**; muốn sửa phải nhờ Quản lý / Admin mở khóa (riêng phần **3. Con người** thì tổ trưởng tự sửa được, xem bảng dưới)."
      ]
     },
     {
      "t": "table",
      "head": [
       "Phần",
       "Nội dung"
      ],
      "rows": [
       [
        "1. Năng suất",
        "Sản xuất: Nội dung / sản phẩm, SL kế hoạch, SL hoàn thành, SL còn lại (tự tính).\nĐóng gói: số lượng đóng gói theo lô, mỗi dòng chọn được nhiều xe SX (ngày SX, mã SP, lô, xe, kíp SX, **Mã đơn hàng** — nhập tay, quy cách, thùng, lẻ, tổng).\nĐóng gói có thêm nút **Thêm khung Hàng QC lần 2** (dưới bảng Năng suất): bấm mới hiện khung gồm Tên BTP, Ngày sản xuất, Quy cách đóng gói, Số thùng, Lẻ, Tổng SKU, Tổng sản lượng. Số này **ghi riêng, không cộng** vào Năng suất; không dùng thì không bấm (**Bỏ khung này** để bỏ)."
       ],
       [
        "2. Chất lượng",
        "Sản xuất: Lỗi nguyên liệu trước khi sản xuất + Lỗi trong quá trình sản xuất.\nĐóng gói: Lỗi QC đầu vào + Lỗi trong quá trình đóng gói. Bấm **Thêm lỗi**, **+ lỗi**. **Loại lỗi bắt buộc chọn** (không còn dòng \"Lỗi (chưa phân loại)\"): dòng lỗi tự chép từ phiếu để trống loại lỗi, chọn xong mới gửi được."
       ],
       [
        "3. Con người",
        "Định biên (tự đếm theo danh mục), Sĩ số có mặt (= Định biên − Vắng cả ngày), bảng Người vắng, Tăng ca, Kỷ luật lao động (Tốt / Có vi phạm). Danh sách chọn người vắng / tăng ca **chỉ hiện nhân sự của kíp** trong báo cáo (Danh mục → Nhân sự theo ca, Tổ trưởng cập nhật ở Nhân sự kíp của tôi), không hiện tài khoản; vẫn gõ tên tay được.\n**Gửi rồi vẫn sửa được phần này**: Tổ trưởng / Tổ phó của bộ phận (và Quản lý / Admin) mở báo cáo đã gửi, sửa phần 3 rồi bấm **Lưu phần Con người** ở cuối trang. Các phần khác vẫn khóa; nhật ký ghi lại lần sửa."
       ],
       [
        "4. Máy móc",
        "Line / thiết bị, tình trạng / lỗi, khung giờ, số phút dừng, xử lý."
       ],
       [
        "5. Vệ sinh — 5S",
        "Đạt / Không đạt (Không đạt thì bắt buộc ghi chú)."
       ],
       [
        "6. Cần chú ý?",
        "Việc ca sau cần lưu ý; tích **Đã họp giao ca**."
       ]
      ]
     },
     {
      "t": "box",
      "kind": "warn",
      "items": [
       "Mỗi bộ phận + ngày + ca + kíp chỉ có 1 báo cáo. Nếu báo \"Đã có báo cáo giao ca…\", mở báo cáo đó để sửa.",
       "App chặn gửi khi: chưa nhập sĩ số có mặt, chưa đánh giá 5S (hoặc Không đạt mà thiếu ghi chú), có vi phạm kỷ luật mà chưa thêm người, dòng tăng ca / người vắng thiếu thông tin."
      ]
     }
    ]
   },
   {
    "id": "s5-5",
    "t": "5.5. Biên bản giao ca A4: gửi Zalo và in (có chữ ký)",
    "b": [
     {
      "t": "p",
      "x": "Từ bản 1.27, báo cáo giao ca **Sản xuất** và **Đóng gói** được xuất thành **biên bản giao ca đúng mẫu giấy GMP01-BM03** (khổ A4 dọc): đầu trang có mã tài liệu, phiên bản, ngày ban hành; bảng 6 mục; ô **Vị trí họp**. Số lượng ghi kèm đơn vị; biên bản Đóng gói ghi **tên thành phẩm**, NSX và **kíp sản xuất** (từ bản 1.40); lỗi QC và Sản xuất ghi tên như Danh mục → Bán thành phẩm; mục **Máy móc** chia theo **dây chuyền** (kèm máy và lỗi) và **máy đơn**, chỉ ghi tên máy; khi **Nhập tay quy cách** ở Đóng gói, ghi **số lốc vào ô Tổng SKU**; Đóng gói có **cột ĐVT** (lốc, hộp, chai, lon…), tách theo **ngày sản xuất**, ghi **(số thùng, lẻ)** và **Mã Đơn Hàng**, không cộng gộp nhiều sản phẩm; mục **Hàng QC lần 2** chỉ hiện khi phiếu có ghi; lỗi trong quá trình đóng gói không in (vẫn lưu trong app và Excel). Từ bản 1.33, khi **In** hoặc **Tải PDF**, báo cáo **Đóng gói** in kèm tờ **Số lượng đóng gói - xuất hàng** (từng xe SX) và tờ **Kiểm soát sản phẩm lỗi QC** (khổ ngang; riêng yến chai, yến lon, bát cháo — ca chạy dòng nào in tờ đó); ảnh gửi Zalo chỉ có biên bản. Cuối trang có ô **Người thực hiện** (chữ ký + họ tên của kíp) và ô **Người thẩm tra** để trống ký tay sau khi in."
     },
     {
      "t": "steps",
      "items": [
       "Sau khi bấm **Gửi báo cáo**, app hỏi **Gửi báo cáo lên nhóm Zalo?** — bấm **Gửi Zalo** → chọn **Zalo** → chọn **nhóm** → **Gửi**. Mỗi ca là **1 ảnh**; nội dung quá dài thì chữ tự nhỏ lại, vẫn quá dài thì tách thêm ảnh thứ 2.",
       "Mở lại báo cáo đã gửi: **Gửi Zalo** để gửi lại; **In / PDF** để in. **Sản xuất** in ra đúng biên bản A4. **Đóng gói** chọn **In báo cáo (rút gọn)** = biên bản A4, hoặc **In lưu trữ (đầy đủ)** = in mọi bảng như trên màn hình.",
       "Khi in, chọn khổ giấy **A4**; mỗi tờ là 1 trang, không cần chỉnh lề.",
       "**Tải PDF A4** (từ bản 1.29): trong báo cáo, bấm **Tải PDF A4** để tải biên bản về máy (đúng như ảnh Zalo, có chữ ký) rồi in. **Chọn nhiều báo cáo** (từ bản 1.31): ở danh sách Báo cáo giao ca, tích ô vuông bên trái từng báo cáo (hoặc **Chọn tất cả** các báo cáo đang lọc), rồi bấm **Tải PDF** (gộp **1 file**), **Tải ảnh** (mỗi biên bản 1 ảnh, tải lần lượt — trình duyệt hỏi tải nhiều tệp thì bấm Cho phép) hoặc **Gửi Zalo** (chọn gửi **Ảnh** hoặc **PDF** → bấm Gửi Zalo → chọn nhóm; không kèm chữ). Chỉ chọn được báo cáo **đã gửi** của Sản xuất / Đóng gói.",
       "**Xem phiếu của bộ phận khác**: Tổ trưởng / Tổ phó xem, tải và gửi Zalo được báo cáo **đã gửi** của **mọi bộ phận trong nhà máy** (Sản xuất, Đóng gói, Kỹ thuật); báo cáo nháp của bộ phận khác không hiện. Chỉ **sửa / gửi** được báo cáo của bộ phận mình."
      ]
     },
     {
      "t": "box",
      "kind": "info",
      "items": [
       "**Chữ ký** gắn với **kíp** (mỗi kíp 1 người ký cố định). Chữ ký được **chụp vào báo cáo lúc gửi**: sau này đổi chữ ký của kíp thì báo cáo cũ vẫn giữ chữ ký cũ. Báo cáo gửi trước bản 1.27, hoặc kíp chưa có chữ ký, thì ô ký để trống và in tên người gửi.",
       "Báo cáo còn **nháp** vẫn xuất / in được (dùng chữ ký hiện tại của kíp)."
      ]
     }
    ]
   }
  ]
 },
 {
  "id": "c6",
  "t": "6. Kỹ thuật",
  "ai": "kt",
  "parts": [
   {
    "id": "c6-0",
    "t": "",
    "b": [
     {
      "t": "p",
      "x": "Kỹ thuật **không ghi phiếu vận hành máy**, nhưng xem được mọi bộ phận. Hai việc chính: xử lý lỗi dừng máy và lập giao ca Kỹ thuật."
     }
    ]
   },
   {
    "id": "s6-1",
    "t": "6.1. Cập nhật tình trạng xử lý lỗi",
    "b": [
     {
      "t": "steps",
      "items": [
       "Bấm **Lỗi** ở thanh dưới. Mặc định **Hiển thị: Đang mở** (mọi lỗi chưa xử lý). Lọc theo **Máy**, **Tình trạng** nếu cần.",
       "Ở thẻ lỗi, bấm **Cập nhật**.",
       "Chọn **Tình trạng lỗi** (Chờ xử lý / Chờ vật tư / Đã xử lý / Chưa khắc phục được), **Người xử lý chính** (mặc định là bạn), **Người hỗ trợ**, ghi **Ghi chú xử lý** (đã làm gì, thay vật tư gì).",
       "Bấm **Lưu tình trạng**."
      ]
     },
     {
      "t": "box",
      "kind": "tip",
      "items": [
       "Cập nhật tình trạng lỗi được cả khi phiếu đã khóa. Số đỏ trên nút **Lỗi** đếm các lỗi chưa xử lý quá 4 giờ (Admin chỉnh được số giờ trong Cài đặt)."
      ]
     }
    ]
   },
   {
    "id": "s6-2",
    "t": "6.2. Phiếu báo cáo giao ca Kỹ thuật",
    "b": [
     {
      "t": "steps",
      "items": [
       "Vào **Kỹ thuật → Phiếu báo cáo giao ca** → **Lập báo cáo giao ca**. Khung **Việc cần ưu tiên từ ca trước** hiện việc tồn đọng và sự cố chưa xong.",
       [
        "**1. Thông tin chung**: Ngày, Ca, Kíp, **Người giao ca**, **Người nhận ca**. Ở **Tình trạng máy kỹ thuật**, chọn cho từng máy: **Hoạt động / Dự phòng / Dừng sửa**.",
        [
         "Máy hoạt động: ca đầu ngày ghi giờ bắt đầu khởi động, ca cuối ngày ghi giờ dừng máy."
        ]
       ],
       "**2. Nhật ký vận hành & chỉ số**: với mỗi máy đang hoạt động, đánh giá từng hạng mục kiểm tra **Đạt / Không đạt** (Không đạt phải ghi nguyên nhân) hoặc ghi số đo.",
       "**3. Sự cố & dừng máy**: **Thêm lần dừng** cho máy đang hoạt động: mã lỗi hoặc mô tả, giờ, mức độ, người xử lý, tình trạng. Sự cố tự vào trang **Lỗi** và tính MTBF / MTTR, **không tính OEE**.",
       "**4. Bàn giao tồn đọng, 5S & xác nhận**: ghi công việc tồn đọng (nút **Lấy từ sự cố chưa dứt điểm**); kiểm tra 5S & rò rỉ từng hạng mục — Không đạt thì ghi chú hoặc **Chụp / chọn ảnh**.",
       "Bấm **Lưu nháp** hoặc **Xác nhận giao ca**. Người nhận ca mở báo cáo và bấm **Xác nhận nhận ca**. Trạng thái: Nháp → Đã giao ca — chờ nhận → Đã nhận ca."
      ]
     },
     {
      "t": "box",
      "kind": "warn",
      "items": [
       "Người nhận ca phải khác người giao ca. Nếu đã chọn Người nhận ca thì chỉ người đó (hoặc Quản lý / Admin) bấm nhận được.",
       "Nếu khi lưu app báo \"Máy X đã có phiếu ghi nhận ngày…, ca này\": máy đó đã có phiếu trong ca — xóa phiếu đó hoặc chọn máy khác."
      ]
     }
    ]
   }
  ]
 },
 {
  "id": "c7",
  "t": "7. Quản lý",
  "ai": "ql",
  "parts": [
   {
    "id": "c7-0",
    "t": "",
    "b": [
     {
      "t": "p",
      "x": "Quản lý thấy mọi bộ phận của nhà máy, ghi và xác nhận phiếu như tổ trưởng (mục 5), cập nhật lỗi như kỹ thuật (mục 6), và thêm các việc sau."
     }
    ]
   },
   {
    "id": "s7-1",
    "t": "7.1. Tổng quan sản xuất (10 ô)",
    "b": [
     {
      "t": "steps",
      "items": [
       "Bấm **Tổng quan sản xuất** (điện thoại: **Tổng quan**). Trên cùng là **thanh lọc chung**: Khoảng ngày (mở ra là **7 ngày qua**), Nhà máy, Khu vực, Bộ phận, Dây chuyền / máy, Sản phẩm.",
       "Muốn ô nào xem khác thì đổi bộ lọc **ngay trong ô đó** (bộ lọc riêng được tô vàng). Bấm **↺ Theo lọc chung** để trả về; bấm **Bỏ lọc** ở trên để trả cả trang về mặc định.",
       "Xuất 1 ô: bấm **Xuất** ở góc ô. Xuất nhiều ô: bấm **Xuất báo cáo**, đánh dấu ô cần lấy, chọn **PDF** (có biểu đồ; ở hộp in chọn **Lưu thành PDF**) hoặc **Excel**, rồi bấm **Xuất … ô**."
      ]
     },
     {
      "t": "table",
      "head": [
       "Ô",
       "Cho biết",
       "Mặc định / cách dùng"
      ],
      "rows": [
       [
        "**1. Con người**",
        "Có mặt / định biên, vắng, tăng ca, kỷ luật; sơ đồ từng người của kíp; biểu đồ 7 ngày",
        "**Hôm qua**, kíp của tài khoản. Lấy từ báo cáo giao ca **đã gửi**"
       ],
       [
        "**2. Sản lượng và lỗi**",
        "Sản xuất và Đóng gói: sản lượng đạt, hàng lỗi, tỷ lệ lỗi, theo ngày, sản phẩm và loại lỗi nhiều nhất",
        "Sản lượng **không gồm** hàng lỗi"
       ],
       [
        "**3. OEE**",
        "OEE, A, P, Q; theo ngày; xếp hạng dây chuyền / máy đơn",
        "Bấm **OEE / A / P / Q** để xem từng hệ số; bấm **Sắp xếp** để đổi thấp→cao. Mục tiêu 85 / 90 / 95 / 99%"
       ],
       [
        "**4. TEEP**",
        "Muốn tăng sản lượng thì cải tiến là đủ, thêm ca, hay **phải thêm máy**",
        "**30 ngày**. Chọn sản phẩm (hoặc tất cả yến chai / lon / cháo), nhập **% muốn tăng**, số ca tối đa / ngày, số ngày / tháng"
       ],
       [
        "**5. OPE**",
        "OPE toàn bộ và theo nhà máy, theo ngày",
        "Mỗi dây chuyền / máy đơn tính 1 lần"
       ],
       [
        "**6. MTBF · 7. MTTR**",
        "Thời gian giữa 2 lần hỏng; thời gian sửa trung bình; 4 tuần gần nhất; máy đáng chú ý",
        "MTBF càng cao càng tốt, MTTR càng thấp càng tốt"
       ],
       [
        "**8. Lỗi dừng máy · 9. 6 tổn thất**",
        "Lỗi tốn nhiều phút nhất; phút-máy theo 6 tổn thất",
        "Ô 8 chọn **Top 8 / 15 / Tất cả**"
       ],
       [
        "**10. Việc tồn đọng**",
        "Lỗi đang mở, quá hạn, đã xử lý 14 ngày; việc cần làm trước; **Ca thiếu phiếu (7 ngày)**",
        "Lọc theo tình trạng, người xử lý"
       ]
      ]
     },
     {
      "t": "box",
      "kind": "tip",
      "items": [
       "**Ngày nghỉ không cần ghi phiếu:** Admin khai **ngày nghỉ hằng tuần** và **ngày lễ** ở **Danh mục → Cài đặt**. Ca nghỉ đột xuất: Admin mở **Ca thiếu phiếu** ở ô 10 rồi bấm **Không chạy ca này**.",
       "Ca thiếu phiếu chỉ tính những ca mà dây chuyền / máy đó có chạy trong khoảng 4 tuần gần đây."
      ]
     },
     {
      "t": "box",
      "kind": "warn",
      "items": [
       "Phiếu **thiếu tốc độ định mức** không được tính vào OEE, P, Q. Hãy nhờ Admin khai tốc độ.",
       "Ô TEEP là **ước tính** theo sản phẩm và tốc độ đang chạy, chưa tính người và nguyên liệu."
      ]
     }
    ]
   },
   {
    "id": "s7-2",
    "t": "7.2. Báo cáo và Lịch tháng",
    "b": [
     {
      "t": "p",
      "x": "**Báo cáo**: chọn **Kỳ báo cáo** (Ngày / Tuần / Tháng), **Khoảng ngày**, **Bộ phận** → xem bản \"BÁO CÁO HIỆU SUẤT THIẾT BỊ (OEE)\" gồm chỉ số tổng, chỉ số theo máy, 6 tổn thất lớn, top 10 lỗi. Bấm **Xuất Excel** hoặc **In / Lưu PDF**."
     },
     {
      "t": "p",
      "x": "**Lịch tháng**: mỗi ngày tô màu theo OEE (xanh ≥ 85%, vàng 60–85%, đỏ dưới 60%), kèm số lỗi còn mở. Bấm vào một ngày để mở Tổng quan sản xuất của ngày đó."
     }
    ]
   },
   {
    "id": "s7-3",
    "t": "7.3. Mở khóa phiếu và duyệt yêu cầu mở khóa",
    "b": [
     {
      "t": "steps",
      "items": [
       "Vào **Yêu cầu mở khóa** (menu Quản trị). Mặc định hiện các yêu cầu **Đang chờ duyệt**.",
       "Bấm **Xem phiếu** để kiểm tra, rồi **Duyệt mở khóa** (ghi chú không bắt buộc) hoặc **Từ chối** (bắt buộc ghi lý do).",
       "Muốn mở thẳng một phiếu đã khóa: mở phiếu → **Mở khóa** → ghi **Lý do mở khóa** (bắt buộc, lưu vào nhật ký). Sửa xong nhớ xác nhận lại."
      ]
     }
    ]
   },
   {
    "id": "s7-4",
    "t": "7.4. Mở khóa báo cáo giao ca",
    "b": [
     {
      "t": "p",
      "x": "Mở báo cáo giao ca đã gửi → **Mở khóa** → ghi lý do. Báo cáo quay về **Nháp** để tổ trưởng sửa và gửi lại."
     }
    ]
   },
   {
    "id": "s7-5",
    "t": "7.5. Nhật ký thao tác",
    "b": [
     {
      "t": "p",
      "x": "Menu **Nhật ký thao tác** ghi lại mọi thao tác trên phiếu: tạo, sửa (giá trị cũ → mới), xóa, xác nhận & khóa, mở khóa, đổi tình trạng lỗi, yêu cầu / từ chối mở khóa, chuyển lưu trữ. Lọc theo khoảng ngày, thao tác, người thực hiện. Không ai sửa được nhật ký. **Chỉ Admin xóa được** (từ bản 1.30): chọn khoảng ngày (và thao tác nếu cần) rồi bấm **Xóa nhật ký đang lọc** → xem số dòng sẽ xóa → nhập lại **PIN** của Admin. Xóa là xóa hẳn, không khôi phục và không để lại dấu vết."
     }
    ]
   },
   {
    "id": "s7-6",
    "t": "7.6. Trả lời góp ý",
    "b": [
     {
      "t": "p",
      "x": "Trong **Góp ý app**, Quản lý / Admin thấy góp ý của mọi người trong nhà máy, bấm **Trả lời / đổi trạng thái** (Mới / Đang xử lý / Đã xong / Không làm)."
     }
    ]
   }
  ]
 },
 {
  "id": "c8",
  "t": "8. Admin nhà máy và Admin tổng",
  "ai": "ad",
  "parts": [
   {
    "id": "c8-0",
    "t": "",
    "b": [
     {
      "t": "p",
      "x": "Admin có mọi quyền của Quản lý, thêm các mục **Danh mục**, **Dung lượng & lưu trữ**, **Nhập dữ liệu cũ**. Nên làm trên máy tính."
     }
    ]
   },
   {
    "id": "s8-1",
    "t": "8.1. Danh mục — thao tác chung",
    "b": [
     {
      "t": "bullets",
      "items": [
       "Vào **Danh mục**. Chọn tab cần sửa (Máy, Mã lỗi, Dây chuyền, Sản phẩm…). Mỗi tab có ô **Tìm…**, bộ lọc theo cột, nút **Bỏ lọc**.",
       "**Thêm** để thêm dòng mới; **Sửa** trên từng dòng; nút xóa ở cuối dòng.",
       "Dòng đang được phiếu dùng thì **không xóa được** — bấm **Sửa** rồi tắt **Đang dùng** để ẩn đi mà vẫn giữ dữ liệu cũ.",
       "**Xuất Excel** (tích các mục cần xuất) để sao lưu / sửa hàng loạt; **Nhập từ Excel** để nạp lại (mục 8.6); **Tải lại** (hỏi PIN) để nạp lại danh mục."
      ]
     }
    ]
   },
   {
    "id": "s8-2",
    "t": "8.2. Thứ tự khai báo khi bắt đầu",
    "b": [
     {
      "t": "table",
      "head": [
       "Bước",
       "Tab",
       "Khai gì"
      ],
      "rows": [
       [
        "1",
        "Bộ phận, Khu vực",
        "Tên bộ phận phải có chữ \"Sản xuất\", \"Đóng gói\", \"Kỹ thuật\" để app nhận đúng nhóm menu và kiểu phiếu"
       ],
       [
        "2",
        "Kíp & ca làm việc",
        "Mỗi kíp 1 dòng: **tên kíp**, nhà máy, **bộ phận**, **tên ca**, giờ bắt đầu – kết thúc, phút nghỉ (xem mục 8.11)"
       ],
       [
        "3",
        "Máy",
        "Mã, tên, khu vực, bộ phận, **Cách tính chỉ số**: Liên tục (sp/phút) / Theo mẻ (phút/mẻ) / Phụ trợ (không tính OEE); OEE mục tiêu, ngưỡng màu"
       ],
       [
        "4",
        "Mã lỗi",
        "Chọn máy → thêm mã, tên lỗi, **nhóm 6 tổn thất**, loại lỗi, mức độ xử lý. **Sao chép từ máy khác** sẽ **thay thế** toàn bộ bộ mã của máy đích"
       ],
       [
        "5",
        "Dây chuyền",
        "Các máy theo thứ tự chạy, máy cuối chuyền (đếm sản lượng), máy dùng chung"
       ],
       [
        "6",
        "Sản phẩm, Lỗi sản phẩm",
        "Mã, tên, ĐVT, loại bao bì; nút **Máy chạy** để gán sản phẩm cho máy / dây chuyền; lỗi sản phẩm theo 4 giai đoạn"
       ],
       [
        "7",
        "Tốc độ định mức",
        "Theo dây chuyền hoặc theo máy đơn: tích **Chạy**, nhập sp/phút (máy theo mẻ: phút/mẻ) → **Lưu**"
       ],
       [
        "8",
        "Quy cách đóng gói, Danh sách nhập nhanh, Hạng mục kiểm tra KT",
        "Quy cách TP (dùng chung mọi nhà máy); lý do tăng ca, lỗi kỷ luật, loại nguyên liệu, hạng mục 5S; hạng mục kiểm tra đầu ca của máy kỹ thuật"
       ],
       [
        "9",
        "Nhân sự theo ca",
        "Danh sách công nhân từng **kíp** (không cần tài khoản) — dùng để chọn người đứng máy, **phân công vận hành**, đếm **Định biên**, chọn người vắng / tăng ca. Có nút **Dán danh sách từ Excel**"
       ],
       [
        "10",
        "Nhân sự (tài khoản)",
        "Người đăng nhập app: mã NV, họ tên, vai trò, bộ phận, kíp; cấp PIN. **Tổ trưởng, quản lý: mỗi người 1 tài khoản. Vận hành: mỗi kíp 1 tài khoản dùng chung** (tích **Tài khoản dùng chung cả kíp**)"
       ],
       [
        "11",
        "Phân công",
        "Theo ca × dây chuyền / máy: tổ trưởng / tổ phó và kỹ thuật (chọn từ tài khoản), **người vận hành (chọn từ Nhân sự theo ca)** — phiếu sẽ tự gợi ý đúng người"
       ],
       [
        "12",
        "Cài đặt",
        "Ngưỡng dừng ngắn (phút, mặc định 5), Cảnh báo lỗi quá hạn sau (giờ, mặc định 4), **Ngày nghỉ hằng tuần** (mặc định Chủ nhật), **Ngày lễ / ngày nghỉ**, danh sách **Ca đã báo không chạy**"
       ]
      ]
     }
    ]
   },
   {
    "id": "s8-3",
    "t": "8.3. Tạo tài khoản và cấp lại PIN",
    "b": [
     {
      "t": "steps",
      "items": [
       "Tab **Nhân sự (tài khoản)** → **Thêm nhân sự**: nhập **Mã nhân viên**, **Họ tên**, **Vai trò**, **Bộ phận**, **Thuộc ca** → **Lưu**.",
       "Ở dòng nhân sự vừa thêm (cột Tài khoản ghi \"Chưa cấp\"), bấm **Cấp PIN** → nhập PIN 4–6 số → **Lưu PIN**.",
       "Báo cho nhân viên mã NV + PIN để đăng nhập. Họ có thể tự đổi PIN trong Tài khoản.",
       "Nhân viên quên PIN: bấm **Đổi PIN** ở dòng của họ và đặt PIN mới.",
       "Nghỉ việc: **Sửa** → tắt **Đang hoạt động** (không xóa để giữ lịch sử phiếu)."
      ]
     },
     {
      "t": "box",
      "kind": "tip",
      "items": [
       "Vận hành, tổ phó, tổ trưởng **nên gán bộ phận** để họ chỉ thấy máy, phiếu của bộ phận mình.",
       "**Cách cấp tài khoản:** mỗi tổ trưởng / tổ phó / quản lý 1 tài khoản riêng. Người vận hành: **mỗi kíp 1 tài khoản dùng chung** — tạo nhân sự vai trò Vận hành, chọn **Kíp**, tích **Tài khoản dùng chung cả kíp**. Khi ghi phiếu, tài khoản này bắt buộc chọn người đứng máy trong **Nhân sự theo ca** (mục 8.5).",
       "Chỉ Admin tổng chọn được ô Nhà máy khi thêm nhân sự; thêm một Admin và để trống ô Nhà máy = tạo thêm một **Admin tổng**."
      ]
     }
    ]
   },
   {
    "id": "s8-4",
    "t": "8.4. Phân công theo ca",
    "b": [
     {
      "t": "p",
      "x": "Tab **Phân công**: chọn **Bộ phận**, **Kíp / ca**, **Dây chuyền / Máy đơn**, rồi thêm người vào 3 khối: **Tổ trưởng / Tổ phó** và **Kỹ thuật** (chọn từ Nhân sự — tài khoản), **Người vận hành** (chọn từ **Nhân sự theo ca**, công nhân không cần tài khoản). Khi ghi phiếu, app tự điền tổ trưởng và chỉ gợi ý những người đã phân công (vẫn chọn được người làm thay). Bản 1.25 tự chuyển các phân công vận hành đã nhập trước đó từ tài khoản sang Nhân sự theo ca."
     }
    ]
   },
   {
    "id": "s8-5",
    "t": "8.5. Định biên và Nhân sự theo ca",
    "b": [
     {
      "t": "p",
      "x": "Tab **Nhân sự theo ca**: mỗi công nhân 1 dòng gồm **Mã NV**, **Họ tên**, **Kíp** (bộ phận và ca lấy theo kíp; để trống kíp = người làm mọi ca của bộ phận). Có nút **Dán danh sách từ Excel** (chọn bộ phận, kíp rồi dán 2 cột Mã NV + Họ tên). Danh sách này dùng để chọn người vận hành, phân công và báo cáo giao ca.\nTab **Định biên** **chỉ xem**: app tự đếm số người của mỗi bộ phận × ca từ tab **Nhân sự theo ca**. Muốn đổi định biên thì sửa danh sách Nhân sự theo ca."
     }
    ]
   },
   {
    "id": "s8-6",
    "t": "8.6. Xuất / nhập danh mục bằng Excel",
    "b": [
     {
      "t": "steps",
      "items": [
       "Bấm **Xuất Excel**, tích các mục cần (hoặc **Chọn tất cả**), sửa hoặc thêm dòng trong file (giữ nguyên tên sheet và cột).",
       "Bấm **Nhập từ Excel** → **Chọn file Excel**. App hiện bảng xem trước: Thêm mới / Cập nhật / Giữ nguyên / Lỗi. Có lỗi thì app **không nhập gì**.",
       "Bấm **Nhập vào danh mục** và nhập **PIN của bạn** để xác nhận."
      ]
     },
     {
      "t": "box",
      "kind": "warn",
      "items": [
       "Nhập Excel chỉ **thêm và cập nhật**, không xóa dòng nào.",
       "File xuất chưa có các sheet Kíp, Định biên, Quy cách, Nhân sự theo ca, Hạng mục KT — các danh mục này sửa trực tiếp trên app."
      ]
     }
    ]
   },
   {
    "id": "s8-7",
    "t": "8.7. Nhập dữ liệu cũ",
    "b": [
     {
      "t": "steps",
      "items": [
       "Vào **Nhập dữ liệu cũ** → **Tải file Excel mẫu** (sheet Phieu, DungMay, DungKeHoach, DanhMuc).",
       "Điền phiếu cũ: ngày dạng 20/10/2026, giờ dạng 06:00. Tình trạng lỗi để trống = Đã xử lý.",
       "Tải file lên, xem kết quả kiểm tra (n / m phiếu hợp lệ), bấm **Nhập n phiếu**. Phiếu nhập vào ở trạng thái **Đã xác nhận**."
      ]
     }
    ]
   },
   {
    "id": "s8-8",
    "t": "8.8. Dung lượng & lưu trữ",
    "b": [
     {
      "t": "bullets",
      "items": [
       "Xem dung lượng đã dùng / còn lại của gói Supabase và các bảng lớn nhất.",
       "**Lưu trữ phiếu cũ**: chuyển các phiếu đã xác nhận, đã xử lý hết lỗi, cũ hơn 6 tháng sang kho lưu trữ (bấm **Chuyển n phiếu sang lưu trữ**). App chạy nhanh hơn; phiếu lưu trữ **chỉ xem**, không sửa được. Lưu trữ **không giảm dung lượng**."
      ]
     }
    ]
   },
   {
    "id": "s8-9",
    "t": "8.9. Xóa báo cáo giao ca",
    "b": [
     {
      "t": "p",
      "x": "Chỉ Admin: mở báo cáo giao ca → **Xóa báo cáo** → ghi lý do. Không khôi phục được. Với giao ca Kỹ thuật, các phiếu và lần dừng tự tạo từ báo cáo cũng bị xóa theo."
     }
    ]
   },
   {
    "id": "s8-10",
    "t": "8.10. Riêng Admin tổng",
    "b": [
     {
      "t": "bullets",
      "items": [
       "**Tài khoản → Nhà máy đang xem**: chọn nhà máy để làm việc.",
       "**Danh mục**: có ô **Lọc theo nhà máy** (gồm **Tất cả nhà máy**) và tab **Nhà máy**.",
       "**Tổng quan sản xuất**: thanh lọc chung có bộ lọc **Nhà máy** (mặc định tất cả); từng ô cũng chọn nhà máy riêng được.",
       "Khi ghi phiếu, chọn được ô **Nhà máy**."
      ]
     }
    ]
   },
   {
    "id": "s8-11",
    "t": "8.11. Kíp và ca làm việc (đã gộp từ bản 1.25)",
    "b": [
     {
      "t": "p",
      "x": "Tab **Kíp & ca làm việc** thay cho hai tab Ca làm việc và Kíp cũ. **Mỗi kíp 1 dòng** và cho biết rõ: kíp thuộc **nhà máy** nào, **bộ phận** nào, làm **ca** nào, **giờ** nào, **nghỉ** bao nhiêu phút. Ví dụ: Kíp A · Lò Lu · Sản xuất · Ca 1 · 06:00–14:00 · nghỉ 30 phút."
     },
     {
      "t": "steps",
      "items": [
       "Vào **Danh mục → Kíp & ca làm việc → Thêm**.",
       "Nhập **Tên kíp**, chọn **Bộ phận** (để trống = ca dùng chung mọi bộ phận), nhập **Tên ca**, **Giờ bắt đầu**, **Giờ kết thúc**, **Nghỉ giữa ca (phút)** → **Lưu**.",
       "Khi ghi phiếu hoặc lập báo cáo giao ca, chọn **Kíp** thì app tự điền nhà máy, bộ phận, ca và giờ của kíp đó (vẫn sửa được)."
      ]
     },
     {
      "t": "box",
      "kind": "warn",
      "items": [
       "Ca nào **chưa có kíp** thì không hiện để chọn trên phiếu. Ca cũ chưa gán kíp: hãy tạo kíp cho ca đó.",
       "Hai kíp có thể dùng chung 1 ca (cùng tên, bộ phận, giờ). Đổi giờ của 1 kíp chỉ áp dụng cho kíp đó; phiếu đã ghi giữ nguyên.",
       "**Nghỉ có kế hoạch (từ bản 1.28):** điền **Nghỉ có kế hoạch từ giờ / đến giờ / Lý do** (ví dụ Kíp HC 11:30–12:00 Nghỉ giữa ca). Phiếu ghi nhận vận hành **Đóng gói** chọn kíp đó thì tự điền sẵn dòng nghỉ, sửa hoặc xóa được. Để trống = không điền sẵn.",
       "**Kíp tự hiện theo tài khoản:** kíp lấy từ ô Kíp của tài khoản (Danh mục → Nhân sự); tài khoản chưa gắn kíp thì app tìm theo **mã NV trong Nhân sự theo ca**. **Người vận hành** trên phiếu chỉ hiện người thuộc đúng kíp (bấm **Xem tất cả nhân sự** để chọn người làm thay).",
       "Muốn nhập nhiều ca / kíp cùng lúc: dùng **Xuất / Nhập Excel** (sheet Ca làm việc và Kíp)."
      ]
     },
     {
      "t": "p",
      "x": "**Người ký và chữ ký của kíp (từ bản 1.27)** — dùng cho biên bản giao ca (mục 5.5). Chỉ **Admin** tải lên."
     },
     {
      "t": "steps",
      "items": [
       "Vào **Danh mục → Kíp & ca làm việc**, bấm **Sửa** ở kíp cần thêm chữ ký.",
       "Ô **Người ký biên bản giao ca (họ tên)**: nhập họ tên đầy đủ (in dưới chữ ký).",
       "Ô **Chữ ký**: bấm **Chọn ảnh chữ ký**, chọn ảnh chụp **riêng nét ký** trên giấy trắng, đủ sáng (không kèm tên viết tay hay chữ in). App **tự xóa nền** và hiện xem trước. Nét còn dày thì bấm **Mảnh** hoặc **Rất mảnh**.",
       "Bấm **Lưu**. Muốn bỏ chữ ký: **Xóa chữ ký** → **Lưu**."
      ]
     },
     {
      "t": "box",
      "kind": "info",
      "items": [
       "Ảnh chữ ký lưu trong kho riêng (không công khai). Mỗi lần tải ảnh mới, báo cáo đã gửi trước đó vẫn giữ chữ ký cũ.",
       "**Mã tài liệu / Phiên bản / Ngày ban hành** in ở đầu biên bản: sửa ở **Danh mục → Bộ phận → Sửa** (mỗi bộ phận 1 bộ). Để trống = GMP01-BM03-v00 / 01 / 01/12/2023."
      ]
     }
    ]
   },
   {
    "id": "s8-12",
    "t": "8.12. Thành phẩm, Bán thành phẩm, mã dây chuyền và Excel (từ bản 1.37)",
    "b": [
     {
      "t": "p",
      "x": "Từ bản 1.37, tab **Sản phẩm** gộp vào **Bán thành phẩm**, tab **Quy cách đóng gói** gộp vào **Thành phẩm**. Dữ liệu cũ giữ nguyên."
     },
     {
      "t": "bullets",
      "items": [
       "**Thành phẩm → Thêm / Sửa**: mã, tên, ĐVT và **quy cách đóng gói** ngay trong form. Bấm **Thêm BTP**, chọn bán thành phẩm theo tên, nhập số BTP trong 1 thành phẩm; nhiều BTP thì đánh dấu 1 dòng **BTP chính**. **Số thành phẩm / 1 thùng** để trống nếu không đóng thùng.",
       "**Bán thành phẩm → Thêm / Sửa**: mã (cũng là mã sản phẩm trên phiếu), tên, ĐVT, loại bao bì, và tích **nhà máy** làm sản phẩm đó (1 hoặc nhiều). Bỏ tích một nhà máy = chuyển **Ngưng** ở nhà máy đó, phiếu cũ giữ nguyên. Nút **Máy chạy** nằm ngay dưới từng nhà máy.",
       "**Xóa**: chỉ xóa hẳn được mã chưa có phiếu / quy cách nào dùng (admin tổng); còn lại app chuyển sang **Ngưng**.",
       "**Kiểm tra quy cách** nằm ở tab **Thành phẩm**: liệt kê sản phẩm Đóng gói chưa hiện quy cách trên phiếu và quy cách ghi sai mã BTP.",
       "**Dây chuyền**: mỗi dây chuyền có **Mã dây chuyền** (bạn tự đặt, không trùng trong một nhà máy), hiện dạng \"Mã · Tên\". Thêm / bớt máy: bấm vào thẻ dây chuyền → **Thêm máy vào dây chuyền** hoặc nút thùng rác ở máy → **Lưu**.",
       "**OEE** tính theo **dây chuyền** (máy cuối chuyền) và **máy đơn**. Máy trong dây chuyền không có OEE riêng, chỉ có bảng **Độ tin cậy từng máy** (lần dừng, phút dừng, MTBF, MTTR).",
       "**Excel**: **Xuất Excel** ở đầu trang để tích đúng mục cần; **Xuất Excel mục này** chỉ xuất tab đang xem (đúng các dòng đang lọc). Khi **Nhập**, tích mục muốn nhập; app chỉ thêm và cập nhật, không xóa.",
       "**Biên bản giao ca**: \"Lỗi khác\", \"Lý do khác\" được in bằng nội dung **Ghi chú**; Sản xuất có cột **ĐVT**.",
       "**Xếp xe**: không còn dùng từ bản 1.39 (phiếu và giao ca không ghi số lớp, SL tổng kiểm gõ tay)."
      ]
     }
    ]
   },
   {
    "id": "s8-13",
    "t": "8.13. Tài khoản Kế toán và Tổ trưởng tự cập nhật nhân sự kíp (từ bản 1.29)",
    "b": [
     {
      "t": "p",
      "x": "**Tài khoản Kế toán nhà máy**: chỉ **xem** và lấy dữ liệu sản lượng, chấm công, tăng ca. Tạo ở **Danh mục → Nhân sự (tài khoản) → Thêm**: chọn **Vai trò = Kế toán**, chọn **Nhà máy** (kế toán chỉ thấy nhà máy đó) → **Lưu** → **Cấp PIN**."
     },
     {
      "t": "bullets",
      "items": [
       "**Thấy**: Tổng quan (từ bản 1.41: 2 ô **Con người** và **Sản lượng và lỗi theo bộ phận**, có lọc ngày / bộ phận / sản phẩm, xuất PDF / Excel; không có OEE), **Báo cáo giao ca** (xem và **Tải PDF A4** để in), **Xuất dữ liệu** (3 bảng: 32 SX Sản lượng, 42 ĐG Sản lượng, 53 Con người), Hướng dẫn, Góp ý, Tài khoản.",
       "**Không có**: ghi phiếu, danh sách phiếu, lỗi cần xử lý, báo cáo OEE, lịch, danh mục, nhật ký. Không tạo, sửa, xóa, gửi hay xác nhận được gì — máy chủ chặn luôn."
      ]
     },
     {
      "t": "p",
      "x": "**Tổ trưởng / Tổ phó tự cập nhật nhân sự kíp**: menu có mục **Nhân sự kíp của tôi** (máy tính: nhóm **Kíp của tôi**; điện thoại: **Thêm**). Bạn chỉ sửa được người của **kíp gắn với tài khoản của mình** (Danh mục → Nhân sự → ô Kíp; chưa gắn thì app tìm theo mã NV trong Nhân sự theo ca)."
     },
     {
      "t": "steps",
      "items": [
       "Bấm **Nhân sự kíp của tôi**.",
       "**Thêm người**: nhập Mã NV (không bắt buộc, không được trùng trong nhà máy) và Họ tên → **Lưu**. Hoặc **Dán danh sách từ Excel** (2 cột Mã NV + Họ tên).",
       "**Sửa** để đổi tên hoặc mã; **Ngưng làm** khi người đó nghỉ việc (báo cáo cũ vẫn hiện đúng tên), **Làm lại** để bật lại."
      ]
     },
     {
      "t": "box",
      "kind": "info",
      "items": [
       "Không xóa hẳn và không chuyển người sang kíp khác được — nhờ Admin.",
       "Người ở đây là danh sách chọn **Người vận hành**, người vắng, tăng ca. Cột **Cập nhật gần nhất** cho biết ai sửa lần cuối.",
       "**Nghỉ theo chế độ** (từ bản 1.41, VD thai sản mỗi ngày nghỉ 1 giờ): bấm **Sửa** ở người đó, chọn **Hình thức** (theo giờ / nửa buổi / cả ngày), số giờ nếu theo giờ, lý do, từ ngày, đến ngày (để trống = đến khi bỏ). Khi lập **Phiếu báo cáo giao ca** của kíp, app tự điền sẵn dòng nghỉ ở mục **Con người**, vẫn sửa / xóa được. Admin khai được ở **Danh mục → Nhân sự theo ca**.",
       "**Quản lý xem mọi nhà máy**: Admin tổng mở **Danh mục → Nhân sự → Sửa** tài khoản Quản lý, để trống ô **Nhà máy**. Quản lý đó đổi nhà máy đang xem ở **Tài khoản → Nhà máy đang xem**; Danh mục vẫn chỉ Admin."
      ]
     },
     {
      "t": "p",
      "x": "**Ô nhập tay (từ bản 1.29)**: những ô là danh sách chữ cho gõ tự do ngoài danh sách — **Quy cách đóng gói**, **Kíp SX**, **STT xe SX** (ô Nhập thêm), **Người vận hành** (gõ tên người làm thay rồi bấm **Dùng chữ đang gõ**), người tăng ca. Ô gắn với danh mục (Dây chuyền / Máy, Sản phẩm, Kíp, Ca, Bộ phận, Mã lỗi dừng máy) vẫn chỉ được chọn, vì app cần tốc độ định mức để tính OEE."
     }
    ]
   }
  ]
 },
 {
  "id": "c9",
  "t": "9. Phụ lục",
  "ai": "all",
  "parts": [
   {
    "id": "s9-1",
    "t": "9.1. Ý nghĩa các chỉ số",
    "b": [
     {
      "t": "table",
      "head": [
       "Chỉ số",
       "Cách tính",
       "Ý nghĩa"
      ],
      "rows": [
       [
        "Availability (A)",
        "Thời gian chạy ÷ Thời gian sản xuất kế hoạch (PPT)",
        "Máy sẵn sàng chạy bao nhiêu %"
       ],
       [
        "Performance (P)",
        "Tổng SL × chu kỳ lý tưởng ÷ Thời gian chạy",
        "Chạy đúng tốc độ định mức bao nhiêu %"
       ],
       [
        "Quality (Q)",
        "SL đạt ÷ Tổng SL",
        "Tỷ lệ hàng đạt"
       ],
       [
        "OEE",
        "A × P × Q",
        "Hiệu suất tổng thể thiết bị. Mục tiêu 85%"
       ],
       [
        "Loading",
        "PPT ÷ thời gian lịch (24 giờ × số ngày)",
        "Mức sử dụng thời gian lịch"
       ],
       [
        "TEEP",
        "≈ OEE × Loading",
        "Hiệu suất trên toàn bộ thời gian lịch"
       ],
       [
        "OPE",
        "OEE gộp cả nhà máy (mỗi dây chuyền tính 1 lần, không gồm phụ trợ)",
        "Hiệu suất chung nhà máy"
       ],
       [
        "MTBF",
        "Thời gian chạy ÷ số lần hỏng hóc",
        "Trung bình bao lâu máy hỏng 1 lần (giờ)"
       ],
       [
        "MTTR",
        "Tổng phút hỏng hóc ÷ số lần hỏng hóc",
        "Trung bình sửa 1 lần mất bao lâu (phút)"
       ]
      ]
     },
     {
      "t": "p",
      "x": "**6 tổn thất lớn**: 1. Hỏng hóc thiết bị · 2. Chuẩn bị / điều chỉnh · 3. Dừng ngắn / chạy không tải · 4. Giảm tốc độ · 5. Lỗi trong quá trình · 6. Lỗi khởi động."
     },
     {
      "t": "p",
      "x": "**Màu đánh giá**: xanh ≥ 85% · vàng 60–85% · đỏ dưới 60% (Admin chỉnh ngưỡng riêng cho từng máy được)."
     },
     {
      "t": "p",
      "x": "**Máy phụ trợ** (lò hơi, máy nén khí…): không tính OEE, chỉ tính độ sẵn sàng, MTBF, MTTR; ghi qua giao ca Kỹ thuật."
     }
    ]
   },
   {
    "id": "s9-2",
    "t": "9.2. Câu hỏi thường gặp",
    "b": [
     {
      "t": "table",
      "head": [
       "Tình huống",
       "Cách làm"
      ],
      "rows": [
       [
        "Không thấy máy cần ghi trong danh sách",
        "Máy thuộc bộ phận khác, đang bị tắt \"Đang dùng\", hoặc chọn sai khu vực. Báo Admin kiểm tra danh mục."
       ],
       [
        "Không thấy sản phẩm",
        "Sản phẩm chưa được gán cho máy / dây chuyền (Danh mục → Bán thành phẩm → Sửa → Máy chạy)."
       ],
       [
        "Tên lỗi không có trong danh sách",
        "Chọn \"Lỗi khác (ghi rõ ở ghi chú)\" và ghi rõ; báo Admin thêm mã lỗi mới."
       ],
       [
        "Ghi sai phiếu đã khóa",
        "Mở phiếu → Yêu cầu mở khóa (ghi rõ cần sửa gì)."
       ],
       [
        "App không hiện bản mới / danh mục mới",
        "Tài khoản → Tải lại dữ liệu & bản mới."
       ],
       [
        "Phiếu kẹt ở \"Chờ gửi\"",
        "Kiểm tra mạng; mở Ghi phiếu → Chờ gửi lên máy chủ → Gửi lại. Nếu bị từ chối, bấm vào phiếu xem lỗi và sửa."
       ],
       [
        "Quên PIN",
        "Nhờ Admin Đổi PIN trong Danh mục → Nhân sự (tài khoản)."
       ]
      ]
     }
    ]
   }
  ]
 },
 {
  "id": "c10",
  "t": "10. Chấm công, tăng ca ngày nghỉ, nhiều khoảng dừng",
  "ai": "all",
  "parts": [
   {
    "id": "s10-1",
    "t": "10.1. Một lỗi bị dừng nhiều lần trong ca (vận hành)",
    "b": [
     {
      "t": "steps",
      "items": [
       "Ở phần **Lần dừng máy** bấm **Thêm lần dừng**, chọn máy, tên lỗi, người xử lý, tình trạng như bình thường.",
       "Lỗi đó bị lại: bấm **Thêm khoảng dừng** ngay trong thẻ, nhập giờ Bắt đầu dừng và Kết thúc dừng.",
       "Nút **×** bên cạnh để xóa 1 khoảng; biểu tượng thùng rác ở đầu thẻ xóa cả lần dừng."
      ]
     },
     {
      "t": "box",
      "kind": "tip",
      "items": [
       "Mỗi khoảng vẫn tính là **1 lần dừng**. Các khoảng trước tự ghi **Đã xử lý**, khoảng cuối giữ tình trạng bạn chọn. Các khoảng không được trùng giờ.",
       "Lần nào người khác xử lý hoặc cần ghi chú riêng thì tạo **lần dừng mới**."
      ]
     }
    ]
   },
   {
    "id": "s10-2",
    "t": "10.2. Giao ca ngày Chủ nhật, ngày lễ (tổ trưởng)",
    "b": [
     {
      "t": "bullets",
      "items": [
       "Chọn ngày **Chủ nhật** thì mục 3. Con người tự chuyển sang tăng ca: không có Định biên, không có Người vắng. Chỉ cần thêm **Người đi làm**, số giờ (điền sẵn theo giờ ca) và lý do.",
       "Chủ nhật làm bù: tích **Đây là ngày làm bù, tính như ngày thường**.",
       "Ngày lễ: tích **Hôm nay nghỉ lễ**."
      ]
     },
     {
      "t": "box",
      "kind": "warn",
      "items": [
       "Ngày thường vẫn chọn người tăng ca và người vắng như trước. Công và giờ tăng ca của cả tháng lấy từ các báo cáo **đã gửi**, nên ngày nào cũng phải gửi báo cáo."
      ]
     }
    ]
   },
   {
    "id": "s10-3",
    "t": "10.3. Bảng chấm công (Admin, Quản lý, Kế toán, Tổ trưởng)",
    "b": [
     {
      "t": "p",
      "x": "Menu **Bảng chấm công**. Chọn **Từ ngày – Đến ngày** (mặc định cả tháng), bộ phận, kíp, người; xem **Theo kíp** (lưới ngày) hoặc **Theo người** (từng lần tăng ca kèm lý do). Bấm **Xuất Excel** để lấy 3 sheet: Tổng hợp, Bảng công, Chi tiết tăng ca. Tổ trưởng chỉ xem kíp mình."
     },
     {
      "t": "table",
      "head": [
       "Mục",
       "Cách tính"
      ],
      "rows": [
       [
        "Công",
        "Đi làm 1 · nghỉ nửa buổi 0,5 · nghỉ theo giờ trừ số giờ / giờ ca · nghỉ cả ngày 0. Chủ nhật và lễ không tính công"
       ],
       [
        "Giờ tăng ca quy đổi",
        "Ngày thường × 1,5 · Chủ nhật × 2 · ngày lễ × 3. Chưa tính hệ số ban đêm"
       ],
       [
        "Ngày trống",
        "Kíp chưa gửi báo cáo giao ca ngày đó"
       ]
      ]
     },
     {
      "t": "box",
      "kind": "warn",
      "items": [
       "Danh sách người của kíp được chụp lại lúc gửi báo cáo (từ bản 1.43). Báo cáo gửi trước đó lấy theo **Nhân sự theo ca** hiện tại.",
       "Bộ phận Kỹ thuật chưa có mục Con người trong giao ca nên chưa chấm công được."
      ]
     }
    ]
   }
  ]
 }
];
