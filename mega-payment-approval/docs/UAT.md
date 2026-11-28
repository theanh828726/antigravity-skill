# Kịch bản nghiệm thu (UAT)

Mục đích: đội nghiệp vụ tự kiểm tra hệ thống trước khi dùng thật. **Môi trường thử** (dữ liệu demo): chạy `npm run seed -- --reset` rồi mở http://localhost:5173 (hoặc địa chỉ môi trường thử). Mật khẩu mọi tài khoản demo: `Mega@2026`, PIN `123456`.

Với dữ liệu **thật**: thay tài khoản demo bằng người dùng thật cùng vai trò (xem [ADMIN-GUIDE.md](ADMIN-GUIDE.md)), và chuẩn bị 1 biểu mẫu + 1 ngân sách thật.

Cột "Kết quả": ghi **Đạt / Không đạt** và ghi chú.

## A. Đăng nhập và tài khoản

| # | Tài khoản | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| A1 | bất kỳ | Đăng nhập sai mật khẩu 1 lần | Báo "Incorrect email or password" (đổi EN/VI theo nút ngôn ngữ), không lộ tài khoản có tồn tại hay không | |
| A2 | `nv.kd1.mega@mega.vn` | Đăng nhập đúng; bấm VI rồi tải lại trang | Toàn bộ giao diện tiếng Việt và giữ nguyên sau khi tải lại | |
| A3 | `nv.kd1.mega@mega.vn` | Account → đổi mật khẩu (sai mật khẩu hiện tại) | Báo lỗi; đúng thì đổi được | |
| A4 | người dùng mới nhập CSV | Đăng nhập lần đầu | Có banner đỏ "đổi mật khẩu tạm thời"; đổi xong banner biến mất | |
| A5 | `tp.kd.mega@mega.vn` | Nhập PIN sai 5 lần liên tiếp khi duyệt | PIN bị khoá 15 phút, báo rõ; Admin đặt lại được | |

## B. Đề nghị thanh toán (Người đề nghị)

| # | Tài khoản | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| B1 | `nv.kd1.mega` | New request → chọn biểu mẫu *Supplier payment*, điền, **bỏ trống chứng từ**, Gửi | Báo "This form requires an attached document" | |
| B2 | `nv.kd1.mega` | Đính kèm PDF, thêm 2 dòng chi tiết (VAT 8% và 10%), Gửi | Tổng = Σ(tiền × (1+VAT)); phiếu có mã `MEGA-2026-xxxxx`, trạng thái Chờ duyệt | |
| B3 | `nv.kd1.mega` | Lưu nháp rồi mở lại, sửa, xoá nháp | Nháp lưu/sửa/xoá được; phiếu đã gửi không xoá được | |
| B4 | `nv.kd1.mega` | Chọn kế toán viên cụ thể ở mục Accountant | Sau khi duyệt xong, email/hàng chờ đến đúng kế toán đó | |
| B5 | `nv.kd1.mega` | Mở phiếu đang chờ duyệt → Edit | Không cho sửa (đang trong quy trình); có nút Huỷ phiếu | |
| B6 | `nv.kd2.mega` | Mở phiếu của `nv.kd1` bằng đường dẫn trực tiếp | Từ chối quyền xem | |

## C. Luồng duyệt và PIN

| # | Tài khoản | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| C1 | `tp.kd.mega` | Approvals → phiếu của Sales hiện ở "Department head 1/3" | Chỉ thấy phiếu của phòng mình | |
| C2 | `tp.kd.mega` | Duyệt với PIN sai | Báo "Incorrect PIN (4 attempts left)" | |
| C3 | `tp.kd.mega` | Chọn nhiều phiếu → Reject **không ghi lý do** | Không cho (bắt buộc lý do) | |
| C4 | `tp.kd.mega` | Chọn nhiều phiếu → Approve với PIN đúng | Một lần nhập PIN duyệt cả lô; phiếu chuyển sang Giám đốc chi nhánh | |
| C5 | `gd.mega` | Duyệt tiếp; mở chi tiết phiếu | Thanh tiến trình: cấp 1 ✓, cấp 2 ✓, cấp 3 đang chờ; lịch sử xử lý đầy đủ | |
| C6 | `ktt.mega` | Duyệt cấp 3 | Phiếu thành *Approved*, người đề nghị nhận email | |
| C7 | `tp.mkt.mega` | Trả lại (Return) một phiếu có lý do | Người đề nghị thấy lý do, nhận email | |
| C8 | `nv.mkt.mega` | Sửa phiếu bị trả lại theo yêu cầu, Gửi lại | Hiện "lần 2"; luồng duyệt chạy lại từ cấp 1; lịch sử cũ còn nguyên | |
| C9 | `tp.kv.mega` | Từ chối (Reject) một phiếu | Người đề nghị vẫn **sửa và gửi lại** được | |
| C10 | người đề nghị bất kỳ | Thử duyệt phiếu của chính mình | Không thể | |

## D. Ủy quyền

| # | Tài khoản | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| D1 | `ktt.mega` | Account → ủy quyền cho `kt1.mega` hôm nay | Tạo được; ngày kết thúc < bắt đầu bị từ chối | |
| D2 | `kt1.mega` | Mở Approvals | Thấy phiếu của KTT, ghi "duyệt thay"; duyệt được | |
| D3 | `ktt.mega` | Mở phiếu đó | Bước 3 ghi rõ "kt1 duyệt thay KTT" | |
| D4 | `ktt.mega` | Thu hồi ủy quyền | `kt1` không còn thấy phiếu | |

## E. Kế toán

| # | Tài khoản | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| E1 | `kt1.mega` | Accounting → tab *Unassigned* → Claim | Phiếu chuyển sang "Assigned to me"; nhận lần hai bị từ chối | |
| E2 | `kt1.mega` | Thử Assign cho người khác | Không có quyền (chỉ Kế toán trưởng) | |
| E3 | `ktt.mega` | Assign phiếu cho `kt2.mega` | `kt2` nhận email; `kt1` không chi được phiếu đó | |
| E4 | `kt1.mega` | Mark as paid **không nhập số chứng từ** | Không cho | |
| E5 | `kt1.mega` | Mark as paid có số chứng từ | Trạng thái *Paid*; người đề nghị nhận email; tab *Paid* có phiếu | |

## F. Ngân sách

| # | Tài khoản | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| F1 | `fd@mega.vn` | Budgets: tạo dòng cho phòng IT / hạng mục bất kỳ, áp dụng cả năm, chọn **Block** | Dòng xuất hiện ở các tháng đã chọn | |
| F2 | `nv.kd1.mega` | Lập phiếu vượt ngân sách của dòng **Block** | Hộp *Budget check* đỏ, nút Gửi bị khoá | |
| F3 | `nv.kd1.mega` | Lập phiếu vượt dòng **Warn only** | Cảnh báo vàng; vẫn Gửi được | |
| F4 | `tp.kd.mega` | Mở phiếu F3 | Cờ đỏ *Over budget* ở hộp duyệt + thẻ ngân sách trong chi tiết | |
| F5 | `nv.kd1.mega` | Mở Budgets / sửa ngân sách | Không có quyền | |
| F6 | `fd@mega.vn` | Nâng ngân sách dòng đó; lập lại phiếu | Hết cảnh báo | |

## G. Dashboard và báo cáo

| # | Tài khoản | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| G1 | `ceo@mega.vn` | Dashboard, 6 tháng, tất cả chi nhánh | Có KPI, biểu đồ theo tháng/phòng ban/hạng mục, thời gian xử lý từng cấp | |
| G2 | `ceo@mega.vn` | Đổi bộ lọc sang 1 chi nhánh + 1 phòng ban + "This month" | Số liệu đổi tương ứng; tổng khớp Reports | |
| G3 | `ceo@mega.vn` | Bấm nút bảng (⊞) trên một biểu đồ | Hiện bảng số liệu tương ứng | |
| G4 | `gd.mega` | Dashboard; thử chọn chi nhánh khác | Chỉ thấy chi nhánh mình | |
| G5 | `nv.kd1.mega` / `kt1.mega` | Mở `/dashboard`, `/reports` | Không có quyền / không có menu | |
| G6 | `ceo@mega.vn` | Reports → Excel · full report (tất cả phòng ban) | Mở bằng Excel: 2 sheet, công thức tổng, số tiền định dạng, tiếng đúng ngôn ngữ đang chọn | |
| G7 | `ceo@mega.vn` | Reports → chọn **một phòng ban** → export | File chỉ chứa phòng ban đó | |
| G8 | `ceo@mega.vn` | Mở phiếu đã chi → *Voucher PDF* | PDF 1 trang, đủ dấu tiếng Việt, có quá trình duyệt và ô ký | |

## H. Email và cấu hình

| # | Tài khoản | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| H1 | Admin | Email templates → sửa, Preview, Send me a test | Preview đúng; email thử đến hộp thư (hoặc ghi ở Email log nếu chưa có SMTP) | |
| H2 | Admin | Người nhận có ngôn ngữ VI vs EN | Email tiếng Việt / tiếng Anh tương ứng | |
| H3 | Admin | Approval chains: đổi chuỗi của 1 chức danh; lưu | Phiếu mới theo chuỗi mới; phiếu đang chạy giữ chuỗi cũ | |
| H4 | Admin | Users → Import CSV với vài dòng lỗi | Báo lỗi từng dòng; chỉ nhập các dòng hợp lệ; tải được file mật khẩu | |
| H5 | Admin | Forms: thêm trường bắt buộc | Người đề nghị phải điền mới gửi được | |

## I. Giao diện và thiết bị

| # | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|
| I1 | Mở bằng điện thoại: đăng nhập, duyệt 1 phiếu bằng PIN | Dùng được, không tràn ngang | |
| I2 | Trình duyệt Chrome, Edge, Safari | Hiển thị và chức năng như nhau | |
| I3 | Mở 1 hộp thoại ở trang có danh sách dài (Users) | Hộp thoại hiện giữa màn hình | |

## J. Biểu mẫu Đông Á, duyệt nhanh, nhắc quá hạn

| # | Tài khoản | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| J1 | `nv.kd1.mega` | New request: chọn *Giấy đề nghị thanh toán*; nhập 2.579.400 ₫ | Hiện đúng "Hai triệu năm trăm bảy mươi chín nghìn bốn trăm đồng"; có Lý do, Mã chi phí; ô cam kết bắt buộc tích | |
| J2 | `nv.kd1.mega` | Gửi duyệt; mở phiếu → *Voucher PDF* | PDF theo mẫu Đông Á: Kính gửi, bảng kê, cam kết, 4 khối chữ ký (Giám đốc, Kế toán trưởng, Trưởng bộ phận, Người trình) | |
| J3 | Hộp thư thử | Mở email "Cần xử lý" gửi `tp.kd.mega` | Có đoạn "Xử lý nhanh bằng mã PIN" + liên kết; tiêu đề có `[TRIAL → …]` nếu đang chạy thử | |
| J4 | (không cần đăng nhập) | Mở liên kết, thử PIN sai, rồi PIN đúng | Báo sai PIN; PIN đúng thì duyệt thành công; phiếu sang Giám đốc | |
| J5 | (không cần đăng nhập) | Mở lại liên kết đã dùng | "Không dùng được liên kết này" | |
| J6 | `tp.kd.mega` | Duyệt phiếu bằng màn hình thường rồi mở liên kết cũ của phiếu đó | Liên kết đã vô hiệu | |
| J7 | Admin | Reminders & quick approve → *Run now* | Hiện số nhắc nhở/báo cấp trên đã gửi; xem trong Email log | |
| J8 | Admin | Đổi hạn nhắc xuống 1 giờ, *Run now* | Người đang giữ phiếu quá 1 giờ nhận email nhắc, kèm liên kết duyệt nhanh | |

## Nghiệm thu

| Họ tên | Vai trò | Kết quả | Chữ ký / ngày |
|---|---|---|---|
| | Đại diện Tài chính | ☐ Đạt ☐ Đạt có điều kiện ☐ Không đạt | |
| | Đại diện Kế toán | ☐ Đạt ☐ Đạt có điều kiện ☐ Không đạt | |
| | Đại diện CNTT | ☐ Đạt ☐ Đạt có điều kiện ☐ Không đạt | |

**Tự động hoá**: `npm test` (136 kiểm tra API) và `npm run test:e2e` (108 lượt mở trang × 8 vai trò × 2 ngôn ngữ) chạy lại các luồng trên bằng máy; xem [tests/README.md](../tests/README.md).
