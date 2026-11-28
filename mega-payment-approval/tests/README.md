# Kiểm thử tự động

| Lệnh | Làm gì | Cần |
|---|---|---|
| `npm test` | 136 kiểm tra API (phase 2, 3, 5): luồng duyệt, PIN, ủy quyền, kế toán, ngân sách chặn/cảnh báo, dashboard, xuất Excel/CSV/PDF, phân quyền, song ngữ | API chạy ở `API_URL` (mặc định `http://localhost:4000`) + `npm run seed -- --reset` ngay trước đó |
| `npm run test:e2e` | 106 lượt mở trang: 8 vai trò × tất cả trang × EN/VI. Lỗi nếu có lỗi JS, thiếu bản dịch, hoặc banner lỗi | API + web dev (`npm run dev:api`, `npm run dev:web`) + `npm i -D playwright` |
| `node tests/e2e-quick.cjs` | Duyệt nhanh từ liên kết email trên trình duyệt (EN + VI + mobile): PIN sai, duyệt, dùng lại, liên kết lỗi | như trên |
| `node tests/e2e-import.cjs` | Nhập CSV người dùng qua giao diện: xem trước lỗi, nhập, tải mật khẩu, đăng nhập lần đầu | như trên |
| `node tests/clean-install.api.mjs '<mật khẩu admin>'` | Cài mới sạch: bootstrap → nhập 300 người dùng → đăng nhập lần đầu | DB **trống** đã `migrate` + `bootstrap`, API production đang chạy (`API_URL`) |

> `seed --reset` xoá toàn bộ dữ liệu: **chỉ dùng cho môi trường thử**.
> Trên môi trường dev có thể đặt `LOGIN_RATE_LIMIT=1000` (đã có trong `apps/api/.env`) để các bộ test đăng nhập liên tiếp không bị giới hạn.

> Bộ `phase5` kiểm tra thêm chế độ thử email nếu API được khởi động với `MAIL_REDIRECT_TO=...`.
