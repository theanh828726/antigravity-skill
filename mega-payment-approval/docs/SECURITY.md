# Bảo mật

## Đã có

| Lớp | Chi tiết |
|---|---|
| Mật khẩu & PIN | Băm bằng `scrypt` có muối riêng cho từng giá trị; không lưu mật khẩu rõ. Mật khẩu ≥ 8 ký tự |
| Mã PIN | 6 số, xác nhận mọi thao tác Duyệt / Trả lại / Từ chối (kể cả hàng loạt); sai 5 lần khoá 15 phút |
| Phiên đăng nhập | JWT trong cookie `HttpOnly`, `SameSite=Lax`, `Secure` khi dùng https; hết hạn 12 giờ |
| Chống dò mật khẩu | Khoá tạm theo cặp IP + email sau 10 lần sai; giới hạn yêu cầu đăng nhập theo IP |
| Giới hạn tốc độ | Theo **từng người dùng đã đăng nhập** (không theo IP để không chặn nhầm cả văn phòng dùng chung IP); theo IP với người chưa đăng nhập |
| CSRF | Cookie SameSite + từ chối yêu cầu ghi có `Origin` lạ |
| Header bảo mật | CSP chặt (chỉ tài nguyên của chính hệ thống + Google Fonts), HSTS (khi https), `X-Content-Type-Options`, `frame-ancestors 'none'`, Referrer-Policy |
| Phân quyền | Kiểm tra ở **máy chủ** theo công ty × vai trò cho mọi API (không chỉ ẩn nút). Người duyệt/được ủy quyền chỉ thấy phiếu thuộc quyền |
| Toàn vẹn nghiệp vụ | Phiếu đang duyệt/đã duyệt không sửa được; người đề nghị không tự duyệt; mọi bước ghi vào lịch sử không xoá; thao tác nhạy cảm (đăng nhập, đặt PIN, nhập người dùng, sửa ngân sách, xuất báo cáo) ghi `audit_logs` |
| Tệp đính kèm | Chỉ nhận định dạng cho phép (PDF, ảnh, Office, CSV, TXT), ≤ 15 MB, tên lưu ngẫu nhiên, tải xuống phải qua kiểm tra quyền xem |
| Cấu hình production | Từ chối khởi động nếu `JWT_SECRET` yếu/mặc định, mật khẩu CSDL demo, hoặc `WEB_URL` không phải https |
| Truy vấn | Toàn bộ tham số hoá (chống SQL injection); validate đầu vào bằng schema |
| Nhật ký | Cookie/Authorization được ẩn khỏi log |
| Duyệt nhanh qua email | Liên kết ngẫu nhiên 256 bit, chỉ lưu bản băm; gắn đúng (người duyệt, bước); dùng một lần (đánh dấu nguyên tử); hết hạn; vô hiệu khi bước đã xử lý; trang chỉ lộ tóm tắt phiếu; **vẫn bắt buộc PIN** (có khoá khi sai); giới hạn tốc độ; ghi `audit_logs` |
| Hạ tầng | CSDL không mở ra ngoài (chỉ container app truy cập); app chạy bằng người dùng không phải root trong container |

## Danh sách kiểm tra trước khi chạy thật

- [ ] Chạy `bootstrap` (không phải `seed`); **không có** tài khoản demo / mật khẩu `Mega@2026` trên hệ thống thật
- [ ] `JWT_SECRET`, `POSTGRES_PASSWORD` ngẫu nhiên, dài; `.env` không nằm trong git
- [ ] HTTPS hoạt động (khoá xanh); `WEB_URL` là https
- [ ] SMTP thật đã thử; SPF/DKIM/DMARC của tên miền gửi đã cấu hình để email không vào spam
- [ ] Đã sao lưu tự động, chép ra ngoài máy chủ và **đã thử khôi phục**
- [ ] Tường lửa chỉ mở 80/443 (và SSH hạn chế IP); không mở 5432, 4000
- [ ] Tất cả người dùng đã đổi mật khẩu tạm và đặt PIN
- [ ] Người nghỉ việc đã bị vô hiệu hoá; danh sách Admin ≤ 2–3 người
- [ ] Cập nhật hệ điều hành và image Docker định kỳ (`docker compose pull && docker compose up -d --build`)

## Hạn chế đã biết (cần cân nhắc khi mở rộng)

| Hạn chế | Ảnh hưởng | Hướng xử lý |
|---|---|---|
| Bộ đếm đăng nhập sai và giới hạn tốc độ nằm trong bộ nhớ của tiến trình | Chỉ đúng khi chạy **một** bản app (đủ cho quy mô này). Khởi động lại thì đếm lại từ đầu | Nếu chạy nhiều bản app: chuyển sang Redis |
| Chứng từ đính kèm lưu trên ổ đĩa (volume) | Cần sao lưu cùng CSDL; không dùng chung giữa nhiều máy | Chuyển sang S3 khi cần |
| Không có xác thực hai yếu tố cho đăng nhập (PIN chỉ xác nhận duyệt) | Mật khẩu bị lộ ⇒ người lạ xem được dữ liệu (chưa duyệt được nếu không có PIN) | Thêm SSO/2FA khi công ty có IdP |
| Ai nhận được email duyệt nhanh *và* biết PIN của người duyệt thì duyệt thay được | Rủi ro thấp (cần cả hai); PIN sai 5 lần bị khoá, liên kết hết hạn và chỉ dùng một lần | Có thể tắt tính năng ở *Reminders & quick approve*; nhắc người duyệt không chia sẻ PIN |
