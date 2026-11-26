# MEGA Payment Approval

Hệ thống đề nghị & duyệt thanh toán nhiều cấp, đa công ty (chi nhánh), có mã PIN xác nhận duyệt.

## Trạng thái

| Phase | Nội dung | Trạng thái |
|---|---|---|
| 1 | Nền tảng: đăng nhập + PIN, đa công ty, phân quyền, danh mục, biểu mẫu động, tạo/sửa/gửi phiếu, đính kèm, lịch sử xử lý | ✅ Hoàn thành |
| 2 | Workflow duyệt theo chức danh (tối đa 3 cấp), hộp duyệt + duyệt hàng loạt (PIN), email, ủy quyền, hàng chờ kế toán | ⏳ |
| 3 | Budget (chặn / không chặn), dashboard CEO/FD, thời gian xử lý, báo cáo + xuất Excel/PDF | ⏳ |
| 4 | Dữ liệu demo lớn, tối ưu, hướng dẫn deploy, UAT | ⏳ |

## Công nghệ

- **API**: Node.js 22, Fastify, TypeScript, PostgreSQL (`pg`, migration SQL thuần), JWT cookie httpOnly, scrypt cho mật khẩu và PIN
- **Web**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router

## Chạy local

```bash
# 1. PostgreSQL: tạo user + database
#    CREATE USER mega WITH PASSWORD 'mega_dev' CREATEDB;  CREATE DATABASE mega_payment OWNER mega;

# 2. Cài thư viện
npm install

# 3. Cấu hình
cp apps/api/.env.example apps/api/.env      # chỉnh DATABASE_URL, JWT_SECRET

# 4. Tạo bảng + nạp dữ liệu demo
npm run migrate
npm run seed                                # thêm  -- --reset  để xoá & nạp lại (CHỈ khi dev)

# 5. Chạy (2 terminal)
npm run dev:api     # http://localhost:4000
npm run dev:web     # http://localhost:5173
```

Tài khoản demo (mật khẩu `Mega@2026`, PIN `123456`):
`admin@mega.vn`, `ceo@mega.vn`, `fd@mega.vn`, `nv.kd1.hcm@mega.vn` (người đề nghị), `kt1.hcm@mega.vn` (kế toán), `tp.kd.hcm@mega.vn` (trưởng phòng), `gd.hcm@mega.vn` (giám đốc chi nhánh).
Chi nhánh: `hcm`, `hn`, `dn`, `ct`, `hp`.

> Đổi toàn bộ mật khẩu/PIN demo và `JWT_SECRET` trước khi dùng thật.

## Quy tắc nghiệp vụ đã chốt

- Người đề nghị có thể **chọn kế toán viên** hoặc để trống (kế toán chi nhánh tự phân công).
- Phiếu **bị trả lại hoặc bị từ chối** vẫn được **chỉnh sửa và gửi lại** (tăng "lần gửi"); mọi bước được lưu trong `request_events` để theo dõi workflow.
- Phiếu đang chờ duyệt / đã duyệt không sửa được.
- Mã phiếu: `<MÃ CÔNG TY>-<NĂM>-<SỐ THỨ TỰ>`, sinh khi gửi lần đầu.
- PIN 6 số: sai 5 lần khoá 15 phút; Admin đặt lại được.
