# Mầm — Cùng con lớn lên

PWA tiếng Việt cho gia đình chăm bé: ghi nhật ký bú/ngủ/tã/hút sữa/tăng trưởng, chia việc giữa các thành viên, theo dõi lịch tiêm chủng. Dùng nội bộ gia đình, chạy được khi mất mạng và tự đồng bộ khi có mạng lại.

## Tính năng (giai đoạn 1)

| Màn hình | Nội dung |
|---|---|
| **Hôm nay** | Dải 24 giờ “Nhịp hôm nay”, ước lượng giờ cữ bú tiếp theo, ghi nhanh 6 loại (bấm giờ bú mẹ/giấc ngủ), việc sắp tới, mũi tiêm cần chú ý, tổng trong ngày |
| **Lịch sử / Thống kê** | Nhật ký theo ngày, lọc theo loại, sửa/xoá có hoàn tác; biểu đồ 7 ngày + bảng số liệu, bảng tăng trưởng |
| **Cùng chăm** | Việc theo ca (sáng/chiều/tối/đêm), giao việc, giao cả ca, việc lặp hằng ngày, “Đã làm” tự ghi nhật ký |
| **Tiêm chủng** | Lịch Tiêm chủng mở rộng theo ngày sinh, ghi mũi đã tiêm/hẹn/bỏ qua, phản ứng sau tiêm, mũi dịch vụ, dấu hiệu cần đi khám, in A4/PDF |
| **Gia đình** | Nhiều bé, thành viên với vai trò **Bố/Mẹ** hoặc **Người chăm**, lời mời bằng liên kết (7 ngày, dùng 1 lần) |
| **Cài đặt** | Chế độ đêm (tự động 21h–6h), thông báo đẩy (nhắc việc, nhắc lịch tiêm), tải toàn bộ dữ liệu, xoá gia đình |

Phân quyền: Người chăm ghi nhật ký, sửa bản ghi của chính mình và đánh dấu việc đã làm. Bố/Mẹ quản lý bé, việc, lịch tiêm, thành viên. Server kiểm tra lại mọi quyền.

## Kiến trúc

```
mam-app/
├─ packages/shared   Logic thuần + schema zod dùng chung (thống kê, dự đoán cữ bú, lịch tiêm, quyền)
├─ apps/api          Fastify 5 + PostgreSQL 16: phiên đăng nhập cookie, đồng bộ, SSE, Web Push, bộ lập lịch
├─ apps/web          React 19 + Vite 8 + Tailwind 4 + vite-plugin-pwa: kho offline IndexedDB + hàng đợi
├─ tests/e2e         Playwright: 2 người dùng, đồng bộ, phân quyền, offline, PWA, ảnh chụp sáng/đêm
├─ deploy/           Dockerfile, docker-compose (Postgres + app + Caddy HTTPS), sao lưu
└─ docs/             Lịch tiêm TCMR, deploy, cài lên điện thoại
```

- **Offline trước:** mọi thay đổi ghi vào IndexedDB và hàng đợi, gửi qua `POST /api/sync/push`, kéo về qua `GET /api/sync/pull?since=`; server gán `updated_at`, bản ghi sau thắng, xoá mềm.
- **Thời gian thực:** `GET /api/events` (SSE) báo thay đổi cho các máy cùng gia đình.
- **Múi giờ:** mọi phép tính ngày/ca theo `Asia/Ho_Chi_Minh`.

## Chạy trên máy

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
| `npm test` | 49 unit test logic dùng chung + 22 test API trên DB `mam_test` |
| `npm run typecheck` | TypeScript cho shared, api, web |
| `npm run test:e2e` | 4 bộ Playwright (iPhone 14): `flows`, `offline`, `pwa`, `screens`; tự khởi động server nếu chưa chạy. Ảnh chụp lưu ở `screenshots/` |

Chạy một bộ: `node tests/e2e/run.cjs flows`.

## Triển khai

Xem [docs/DEPLOY.md](docs/DEPLOY.md). Cài lên điện thoại: [docs/CAI-DAT-DIEN-THOAI.md](docs/CAI-DAT-DIEN-THOAI.md).

## Lưu ý về nội dung y tế

- Lịch tiêm trong `packages/shared/src/vaccineSchedule.ts` đang là **bản nháp** (`TCMR_VERIFIED = false`); app hiển thị nhãn “Bản nháp”. Các điểm cần duyệt và nguồn: [docs/LICH-TIEM-TCMR.md](docs/LICH-TIEM-TCMR.md).
- Danh sách dấu hiệu cần đi khám sau tiêm (`redFlags.ts`) cũng cần được duyệt.
- App luôn ghi rõ: lịch chỉ để tham khảo, theo hướng dẫn của trạm y tế / bác sĩ.
