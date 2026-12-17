# Mầm — Cùng con lớn lên

PWA tiếng Việt cho gia đình chăm bé: ghi nhật ký bú/ngủ/tã/hút sữa/tăng trưởng, chia việc giữa các thành viên, theo dõi lịch tiêm chủng. Dùng nội bộ gia đình, chạy được khi mất mạng và tự đồng bộ khi có mạng lại.

## Tính năng (giai đoạn 1)

| Màn hình | Nội dung |
|---|---|
| **Hôm nay** | Dải 24 giờ “Nhịp hôm nay”, ước lượng giờ cữ bú tiếp theo, cảnh báo dị ứng của bé, ghi nhanh 6 loại (bấm giờ bú mẹ/giấc ngủ), việc sắp tới, mũi tiêm cần chú ý, tổng trong ngày |
| **Lịch sử / Thống kê** | Nhật ký theo ngày, lọc theo loại, sửa/xoá có hoàn tác; biểu đồ 7 ngày + bảng số liệu, bảng tăng trưởng |
| **Cùng chăm** | Việc theo ca (sáng/chiều/tối/đêm), giao việc, giao cả ca, việc lặp hằng ngày, “Đã làm” tự ghi nhật ký |
| **Sổ tiêm chủng** | Bố/Mẹ nhập từ sổ tiêm của bé (gợi ý tên vắc xin, “Lưu & nhập tiếp”), lịch hẹn mũi tiếp theo và nhắc trước 3 ngày/1 ngày, phản ứng sau tiêm, dấu hiệu cần đi khám, in A4/PDF. Mầm **không** tự sinh lịch tiêm |
| **Gia đình** | Nhiều bé; hồ sơ bé (ngày sinh, giới tính, cân nặng và chiều dài lúc sinh, nhóm máu, dị ứng — dị ứng hiện cảnh báo ở Hôm nay cho mọi người cùng chăm); thành viên với vai trò **Bố/Mẹ** hoặc **Người chăm**, lời mời bằng liên kết (7 ngày, dùng 1 lần) |
| **Cài đặt** | Chế độ đêm (tự động 21h–6h), thông báo đẩy (nhắc việc, nhắc lịch tiêm), tải toàn bộ dữ liệu, xoá gia đình |

Phân quyền: Người chăm ghi nhật ký, sửa bản ghi của chính mình và đánh dấu việc đã làm. Bố/Mẹ quản lý bé, việc, lịch tiêm, thành viên. Server kiểm tra lại mọi quyền.

## Kiến trúc

```
mam-app/
├─ packages/shared   Logic thuần + schema zod dùng chung (thống kê, dự đoán cữ bú, sổ tiêm, quyền)
├─ apps/api          Fastify 5 + PostgreSQL 16: phiên đăng nhập cookie, đồng bộ, SSE, Web Push, bộ lập lịch
├─ apps/web          React 19 + Vite 8 + Tailwind 4 + vite-plugin-pwa: kho offline IndexedDB + hàng đợi
├─ tests/e2e         Playwright: 2 người dùng, đồng bộ, phân quyền, offline, PWA, ảnh chụp sáng/đêm
├─ deploy/           Dockerfile, docker-compose (Postgres + app + Caddy HTTPS), sao lưu
└─ docs/             Deploy, cài lên điện thoại
```

- **Offline trước:** mọi thay đổi ghi vào IndexedDB và hàng đợi, gửi qua `POST /api/sync/push`, kéo về qua `GET /api/sync/pull?since=`; server gán `updated_at`, bản ghi sau thắng, xoá mềm.
- **Thời gian thực:** `GET /api/events` (SSE) báo thay đổi cho các máy cùng gia đình.
- **Múi giờ:** mọi phép tính ngày/ca theo `Asia/Ho_Chi_Minh`.

## Xem thử nhanh trên máy cá nhân (Windows / macOS, chỉ cần Docker)

1. Cài và mở **Docker Desktop**.
2. Lấy mã nguồn nhánh này (`git clone -b claude/eager-pasteur-vm8dgw …` hoặc tải ZIP của nhánh trên GitHub).
3. Mở Terminal / PowerShell tại thư mục `mam-app` và chạy:

   ```bash
   docker compose -f deploy/docker-compose.local.yml up --build
   ```

   Lần đầu mất vài phút để build. Khi thấy dòng `Mầm API chạy tại …`, mở **http://localhost:6868** và đăng ký tài khoản.

   Cổng 6868 đã có phần mềm khác dùng? Chọn cổng khác bằng `MAM_PORT` (liên kết mời cũng theo cổng này):

   ```powershell
   $env:MAM_PORT=7979; docker compose -f deploy/docker-compose.local.yml up
   ```
4. Dừng: `Ctrl+C`. Chạy lại lần sau: bỏ `--build`. Xoá hết dữ liệu thử: `docker compose -f deploy/docker-compose.local.yml down -v`.

Chế độ này (`LOCAL_PREVIEW=1`) chỉ nhận `http://localhost`, tắt thông báo đẩy và chỉ mở cổng cho chính máy đó; mọi tính năng khác chạy như bản thật. Xem như điện thoại: Chrome → F12 → biểu tượng điện thoại. Cài PWA lên điện thoại thật cần HTTPS, tức là sau khi triển khai lên VPS.

## Chạy trên máy (phát triển)

Yêu cầu: Node 22+, PostgreSQL 16.

```bash
cd mam-app
npm install
# tạo DB dev (một lần)
sudo -u postgres psql -c "CREATE ROLE mam LOGIN PASSWORD 'mam_dev'" -c "CREATE DATABASE mam OWNER mam" -c "CREATE DATABASE mam_test OWNER mam"
cp apps/api/.env.example apps/api/.env
npm run vapid -w apps/api     # dán 2 khoá VAPID vào apps/api/.env để thử thông báo
npm run migrate
npm run dev:api               # http://localhost:4100
npm run dev:web               # http://localhost:5174 (proxy /api → 4100)
```

## Kiểm thử

| Lệnh | Phạm vi |
|---|---|
| `npm test` | 53 unit test logic dùng chung + 28 test API trên DB `mam_test` |
| `npm run typecheck` | TypeScript cho shared, api, web |
| `npm run test:e2e` | 4 bộ Playwright (iPhone 14): `flows`, `offline`, `pwa`, `screens`; tự khởi động server nếu chưa chạy. Ảnh chụp lưu ở `screenshots/` |

Chạy một bộ: `node tests/e2e/run.cjs flows`.

## Triển khai

Xem [docs/DEPLOY.md](docs/DEPLOY.md). Cài lên điện thoại: [docs/CAI-DAT-DIEN-THOAI.md](docs/CAI-DAT-DIEN-THOAI.md).

## Lưu ý về nội dung y tế

- Sổ tiêm chỉ gồm các mũi gia đình tự nhập; Mầm không đưa ra lịch tiêm hay khuyến nghị mũi nào. Danh sách tên vắc xin chỉ là gợi ý để gõ nhanh.
- Danh sách dấu hiệu cần đi khám sau tiêm (`packages/shared/src/redFlags.ts`) tổng hợp từ Quyết định 2535/QĐ-BYT và Vinmec, đã được chủ dự án duyệt ngày 17/12/2026. Mầm không thay lời khuyên của bác sĩ; khi nghi ngờ, đưa bé đi khám.
