# Triển khai Mầm lên VPS

PWA bắt buộc **HTTPS** để cài lên điện thoại và nhận thông báo. Cách dưới dùng Caddy tự lấy chứng chỉ Let's Encrypt.

## 1. Chuẩn bị

| Cần có | Ghi chú |
|---|---|
| VPS Linux 1 vCPU / 1 GB RAM trở lên | Ubuntu 22.04/24.04 |
| Docker Engine + Docker Compose v2 | `curl -fsSL https://get.docker.com \| sh` |
| Tên miền | Bản ghi **A** trỏ về IP VPS, ví dụ `mam.giadinh.vn` |
| Cổng 80 và 443 mở | Caddy cần để xin chứng chỉ |

## 2. Cấu hình

```bash
git clone <repo> && cd <repo>/mam-app/deploy
cp .env.example .env
openssl rand -base64 32          # → POSTGRES_PASSWORD
```

Tạo khoá Web Push (trên máy có Node, trong thư mục `mam-app`): `npm install && npm run vapid -w apps/api`, rồi điền vào `deploy/.env`:

```
DOMAIN=mam.giadinh.vn
POSTGRES_PASSWORD=<chuỗi ngẫu nhiên>
VAPID_PUBLIC_KEY=<khoá công khai>
VAPID_PRIVATE_KEY=<khoá bí mật>
VAPID_SUBJECT=mailto:<email quản trị>
```

> Giữ `VAPID_*` cố định sau khi chạy: đổi khoá sẽ làm mất đăng ký thông báo trên mọi máy.
> Không commit `deploy/.env`.

## 3. Chạy

```bash
docker compose up -d --build
docker compose logs -f app     # thấy "Mầm API chạy tại ..." là xong
```

App tự chạy migration khi khởi động. Khi cấu hình production chưa an toàn (thiếu HTTPS, thiếu VAPID, dùng mật khẩu mẫu) app sẽ dừng và in lý do.

Kiểm tra: mở `https://<DOMAIN>/api/health` → `{"ok":true}`.

## 4. Sao lưu

```bash
chmod +x backup.sh
./backup.sh                                     # thử một lần → ../backups/mam-YYYYMMDD-HHMMSS.sql.gz
crontab -e
# 17 2 * * * /đường/dẫn/mam-app/deploy/backup.sh >> /var/log/mam-backup.log 2>&1
```

Giữ 14 bản mới nhất (đổi bằng biến `KEEP`). Nên chép thư mục `backups/` sang nơi khác (Google Drive, máy khác).

Khôi phục:

```bash
gunzip -c ../backups/mam-<ngày>.sql.gz | docker compose exec -T db psql -U mam -d mam
```

## 5. Cập nhật phiên bản

```bash
git pull
docker compose up -d --build app
```

Người dùng nhận bản mới ở lần mở app kế tiếp (service worker tự cập nhật).

## 6. Build sau proxy có chứng chỉ riêng

Nếu mạng nội bộ chặn TLS bằng proxy doanh nghiệp:

```bash
docker build --secret id=ca,src=/đường/dẫn/ca.crt -f deploy/Dockerfile -t mam-app ..
```

## Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Caddy không lấy được chứng chỉ | Kiểm tra bản ghi A, cổng 80/443, `docker compose logs caddy` |
| Đồng bộ chậm, không thấy thay đổi ngay | Kiểm tra proxy phía trước Caddy (Cloudflare…) có đệm SSE không |
| “Máy chủ chưa cấu hình thông báo đẩy” | Thiếu `VAPID_*` trong `deploy/.env` |
| iPhone không bật được thông báo | Phải cài lên Màn hình chính và mở từ biểu tượng (iOS 16.4+) |
