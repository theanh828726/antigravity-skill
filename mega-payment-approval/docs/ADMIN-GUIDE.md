# Hướng dẫn cấu hình cho Admin

Làm theo thứ tự dưới đây (mỗi bước nằm trong **Settings**, menu bên trái). Ngôn ngữ giao diện đổi ở nút **EN | VI** trên cùng.

## Danh sách việc cần làm

| # | Việc | Ở đâu | Ghi chú |
|---|---|---|---|
| 1 | Đổi mật khẩu Admin, đặt PIN | Avatar → Account | |
| 2 | Kiểm tra **Công ty** | Companies / Branches | Đã có sẵn: Công ty Mega, Công ty Đông Á, Công ty Maxxcare. Thêm/sửa tuỳ ý. Mã viết tắt (MEGA, DONGA, MAXX…) là tiền tố mã phiếu `MEGA-2026-00001`. Nhập tên **Tiếng Anh** (bắt buộc) và **Tiếng Việt** |
| 3 | Tạo **Phòng ban** của từng chi nhánh | Departments | Cùng mã phòng ban ở nhiều chi nhánh sẽ được gộp khi xem báo cáo toàn hệ thống |
| 4 | Kiểm tra **Chức danh** | Job titles | Đã có sẵn Staff → CEO. "Level" càng lớn càng cao; Trưởng phòng của một phòng là người có chức danh cao hơn người đề nghị |
| 5 | Kiểm tra **Luồng duyệt** | Approval chains | Mặc định đã chốt: Staff/Specialist → Trưởng phòng → GĐ chi nhánh → Kế toán trưởng; Trưởng phòng → GĐ chi nhánh → KTT; GĐ chi nhánh → GĐ Tài chính → CEO. Tối đa 3 cấp. Chỉ áp dụng cho phiếu gửi từ lúc đổi |
| 6 | Nhập **Người dùng** + vai trò | Users | Từng người, hoặc **Import CSV** cho số lượng lớn (xem bên dưới) |
| 7 | Hạng mục chi phí | Expense categories | Dùng chung hoặc riêng từng công ty |
| 8 | **Biểu mẫu**: đã có *Giấy đề nghị thanh toán* (Đông Á); thêm biểu mẫu khác | Forms | Thêm/bớt trường, bắt buộc/không, có chứng từ bắt buộc không, nhãn EN + VI. Biểu mẫu nào cũng in được PDF; riêng *Giấy đề nghị thanh toán* in đúng bố cục mẫu Đông Á |
| 9 | **Ngân sách** | Budgets (menu chính) | Theo tháng × phòng ban × hạng mục. Mỗi dòng chọn *Chỉ cảnh báo* hoặc *Chặn* |
| 10 | **Mẫu email** | Email templates | Sửa nội dung EN/VI, xem trước, "Send me a test". Kiểm tra *Email log* |
| 11 | **Nhắc quá hạn & duyệt nhanh** | Reminders & quick approve | Chỉnh số giờ nhắc / báo cấp trên, khung giờ gửi, hiệu lực liên kết duyệt nhanh. Nút *Run now* kiểm tra ngay |
| 12 | Kế toán, GĐ… tự đặt PIN | Mỗi người | Chưa có PIN thì không duyệt được |

## Vai trò (gán theo từng công ty)

| Vai trò | Quyền chính |
|---|---|
| Requester | Tạo, sửa, gửi phiếu của mình |
| Department head (`approver`) | Duyệt cấp 1 cho nhân viên **cùng phòng ban** |
| Branch director | Duyệt cấp 2; xem mọi phiếu và Dashboard của chi nhánh mình |
| Chief accountant | Duyệt cấp 3, phân công phiếu cho kế toán viên |
| Accountant | Nhận phiếu, ghi nhận chi |
| Finance director / CEO | Dashboard + Báo cáo toàn hệ thống; sửa Ngân sách; duyệt theo luồng |
| Admin (cờ riêng) | Toàn quyền cấu hình |

> Một người có thể giữ nhiều vai trò, ở nhiều công ty. Người đề nghị **không bao giờ** duyệt được phiếu của chính mình.

## Nhập người dùng hàng loạt (CSV)

1. *Settings → Users → Import CSV → Download template* (mở bằng Excel, điền, lưu **CSV**).
2. Cột: `email, full_name, position, company, department, roles, lang, password`.
   - `position` = mã chức danh (NV, CV, TP, GD, FD, CEO); `company`/`department` = mã; `roles` ngăn cách bằng `;`; `lang` = `en`/`vi`; `password` để trống để hệ thống tạo mật khẩu tạm.
   - `company` = `ALL` để cấp vai trò ở mọi công ty (dùng cho CEO/Giám đốc Tài chính).
3. Tải lên: hệ thống **kiểm tra từng dòng** (email trùng, mã sai, vai trò sai…) và chưa tạo gì.
4. Sửa file, hoặc bấm *Import N valid users* để chỉ nhập các dòng hợp lệ.
5. **Tải file mật khẩu tạm (CSV) ngay** (chỉ hiện một lần) và gửi riêng cho từng người. Lần đăng nhập đầu họ bị nhắc đổi mật khẩu.

## Ngân sách: chặn hay cảnh báo?

- **Chỉ cảnh báo**: phiếu vẫn gửi được; người duyệt thấy cờ đỏ *Over budget* và thẻ ngân sách trong phiếu.
- **Chặn**: người đề nghị thấy thông báo ngay khi lập phiếu và không bấm Gửi được.
- "Đã dùng" = đã duyệt + đã chi + đang chờ duyệt trong **tháng gửi phiếu** (theo giờ Việt Nam). Phiếu bị trả lại/từ chối không tính.
- Dòng không có ngân sách thì không bị kiểm tra.

## Ủy quyền khi vắng mặt

Người duyệt vào *Account → Approval delegation*, chọn đồng nghiệp và khoảng ngày. Người được ủy quyền thấy phiếu trong hộp duyệt, mọi quyết định ghi rõ "duyệt thay ai". Thu hồi bất cứ lúc nào.

## Việc định kỳ

| Tần suất | Việc |
|---|---|
| Hằng ngày | Kiểm tra *Email log* không có `failed`; sao lưu tự động chạy |
| Hằng tháng | Lập/sao chép ngân sách tháng tới (*Budgets → Copy previous month*) |
| Khi nhân sự đổi | Cập nhật vai trò, chức danh; vô hiệu hoá (bỏ chọn *Active*) người nghỉ việc |
| Hằng quý | Thử khôi phục bản sao lưu trên máy thử |

## Email: chạy thử và chạy thật

- **Chạy thử**: đặt `MAIL_REDIRECT_TO=chamsockhachhang@dongapharma.com` (đã có trong `.env.production.example`). Mọi email, kể cả nhắc quá hạn, đều về hộp thư này, tiêu đề ghi `[TRIAL → người nhận dự kiến]`. Cần SMTP đã cấu hình thì mới gửi thật; chưa có SMTP thì xem nội dung ở *Email log*.
- **Chạy thật**: xoá `MAIL_REDIRECT_TO`, nhập email thật cho từng người dùng, kiểm tra SPF/DKIM của tên miền gửi.

## Duyệt nhanh từ email

Email "cần duyệt" và email nhắc có liên kết **dùng một lần** tới trang tóm tắt phiếu. Người duyệt chọn *Duyệt / Trả lại / Từ chối* và nhập **PIN** (không cần đăng nhập). Liên kết gắn đúng người và đúng bước, hết hạn (mặc định 48 giờ) và tự vô hiệu khi phiếu đã được xử lý bằng cách khác. Có thể tắt hẳn ở *Reminders & quick approve*.

## Nhắc quá hạn

| Tình huống | Mặc định | Ai nhận |
|---|---|---|
| Phiếu chờ một cấp duyệt quá 24 giờ | nhắc lại mỗi 24 giờ | Người duyệt (và người được ủy quyền), kèm liên kết duyệt nhanh |
| Quá 72 giờ | báo cấp trên (không lặp nhiều hơn mỗi 24 giờ) | Trưởng phòng → GĐ chi nhánh → GĐ Tài chính → CEO |
| Phiếu đã duyệt nhưng chưa chi quá 48 giờ | nhắc lại mỗi 24 giờ | Kế toán được giao, hoặc toàn bộ kế toán chi nhánh |

Chỉ gửi trong khung giờ cấu hình (mặc định 8h–18h giờ Việt Nam, không gửi Chủ nhật). Đồng hồ tính theo giờ thực, không loại trừ cuối tuần.
