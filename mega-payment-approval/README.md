# MEGA Payment Approval

Hệ thống **đề nghị & duyệt thanh toán nhiều cấp**, đa công ty (chi nhánh), song ngữ **EN / VI** (mặc định tiếng Anh), có mã PIN xác nhận duyệt, kiểm soát ngân sách, dashboard điều hành và báo cáo.

## Trạng thái

| Phase | Nội dung | |
|---|---|---|
| 1 | Nền tảng: đăng nhập + PIN, đa công ty, phân quyền, danh mục, biểu mẫu động, tạo/sửa/gửi phiếu, đính kèm, lịch sử xử lý | ✅ |
| 2 | Luồng duyệt theo chức danh (≤ 3 cấp), duyệt hàng loạt bằng PIN, ủy quyền, hàng chờ kế toán, email song ngữ, song ngữ toàn hệ thống | ✅ |
| 3 | Ngân sách (chặn / cảnh báo), dashboard CEO/FD, thời gian xử lý, báo cáo + xuất Excel/CSV, phiếu chi PDF | ✅ |
| 4 | Bàn giao: Docker + HTTPS, sao lưu/khôi phục, gia cố bảo mật, nhập người dùng CSV, tối ưu hiệu năng, tài liệu, UAT, kiểm thử tự động | ✅ |

## Tài liệu

| | |
|---|---|
| [docs/DEPLOY.md](docs/DEPLOY.md) | Triển khai (Docker Compose, HTTPS, SMTP, sao lưu, nâng cấp, giám sát) |
| [docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md) | Cấu hình ban đầu cho Admin, vai trò, nhập người dùng CSV, ngân sách |
| [docs/UAT.md](docs/UAT.md) | Kịch bản nghiệm thu theo vai trò + biên bản |
| [docs/SECURITY.md](docs/SECURITY.md) | Các lớp bảo mật, danh sách kiểm tra trước go-live, hạn chế đã biết |
| [tests/README.md](tests/README.md) | Kiểm thử tự động |

## Công nghệ

- **API**: Node.js 22, Fastify, TypeScript, PostgreSQL 16 (`pg`, migration SQL thuần), JWT cookie httpOnly, scrypt, helmet, rate-limit, ExcelJS, PDFKit, nodemailer
- **Web**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, React Router
- **Đóng gói**: Dockerfile nhiều giai đoạn, Docker Compose (app + PostgreSQL + Caddy HTTPS tuỳ chọn)

## Chạy để phát triển / dùng thử

```bash
# 1. PostgreSQL: tạo user + database
#    CREATE USER mega WITH PASSWORD 'mega_dev' CREATEDB;  CREATE DATABASE mega_payment OWNER mega;
npm install
cp apps/api/.env.example apps/api/.env
npm run migrate
npm run seed                 # dữ liệu demo (thêm  -- --reset  để xoá và nạp lại. CHỈ môi trường thử)
npm run dev:api              # http://localhost:4000
npm run dev:web              # http://localhost:5173
```

Tài khoản demo (mật khẩu `Mega@2026`, PIN `123456`): `admin@mega.vn`, `ceo@mega.vn`, `fd@mega.vn`, `gd.hcm@mega.vn`, `tp.kd.hcm@mega.vn`, `ktt.hcm@mega.vn`, `kt1.hcm@mega.vn`, `nv.kd1.hcm@mega.vn` (chi nhánh `hcm`, `hn`, `dn`, `ct`, `hp`).

> **Triển khai thật** thì không dùng `seed`/tài khoản demo: xem [docs/DEPLOY.md](docs/DEPLOY.md) (`bootstrap` tạo Admin + danh mục chuẩn).

## Cấu trúc

```
apps/api      Fastify API  (src/, migrations/, assets/fonts, dist/ sau khi build)
apps/web      React app    (src/pages, src/components, src/lib/i18n + vi.ts)
docs/         Tài liệu bàn giao
tests/        Kiểm thử API + giao diện
scripts/      backup.sh, restore.sh
deploy/       Caddyfile (HTTPS)
Dockerfile · docker-compose.yml · .env.production.example
```

## Quy tắc nghiệp vụ đã chốt

- **Luồng duyệt theo chức danh người đề nghị** (Admin sửa được): Staff/Specialist → Trưởng phòng → GĐ chi nhánh → Kế toán trưởng; Trưởng phòng → GĐ chi nhánh → KTT; GĐ chi nhánh → GĐ Tài chính → CEO.
- Người đề nghị **chọn kế toán viên** hoặc để trống (kế toán chi nhánh tự phân công).
- Phiếu **bị trả lại hoặc bị từ chối** vẫn **sửa và gửi lại** được (tăng "lần gửi"); mọi bước được lưu trong `request_events`.
- Phiếu đang chờ duyệt / đã duyệt không sửa được. Mã phiếu: `<CÔNG TY>-<NĂM>-<SỐ>`.
- **PIN 6 số** cho Duyệt / Trả lại / Từ chối (một lần cho cả lô); sai 5 lần khoá 15 phút.
- **Ngân sách** theo tháng × phòng ban × hạng mục; mỗi dòng *Chặn* hoặc *Chỉ cảnh báo*. Tháng tính theo giờ Việt Nam (`APP_TIMEZONE`).
- Song ngữ: giao diện, danh mục (`name`/`name_vi`), lỗi API (header `X-Lang`), email (theo ngôn ngữ người nhận), Excel/PDF.
