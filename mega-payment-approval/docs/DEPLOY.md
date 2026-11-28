# Hướng dẫn triển khai (Deployment)

Hệ thống gồm 3 phần: **ứng dụng** (API + giao diện web trong một tiến trình Node.js), **PostgreSQL 16** và (tuỳ chọn) **Caddy** làm HTTPS. Cách khuyến nghị: Docker Compose trên một máy chủ Linux.

## 1. Yêu cầu

| Hạng mục | Khuyến nghị |
|---|---|
| Máy chủ | Linux (Ubuntu 22.04/24.04), 2 vCPU, 4 GB RAM, 40 GB SSD. Quy mô 300 người dùng, ~1.000 phiếu/tháng chạy thoải mái (đã đo ở 15.000 phiếu: mọi API < 300 ms, riêng xuất Excel 12 tháng ~1,5 s) |
| Phần mềm | Docker Engine 24+ và Docker Compose v2 |
| Tên miền | Ví dụ `pay.your-company.vn`, trỏ A record về IP máy chủ |
| Cổng mạng | 80 và 443 mở ra Internet (hoặc mạng nội bộ). Cổng 4000 chỉ mở cho localhost |
| Email | Một mailbox/SMTP riêng cho hệ thống (host, cổng, user, mật khẩu, địa chỉ gửi) |

## 2. Cài đặt lần đầu

```bash
git clone <repo-url> mega-payment && cd mega-payment/mega-payment-approval
cp .env.production.example .env
nano .env            # điền WEB_URL, DOMAIN, POSTGRES_PASSWORD, JWT_SECRET, SMTP_*
```

Tạo `JWT_SECRET` và mật khẩu CSDL ngẫu nhiên:

```bash
openssl rand -hex 32          # dán vào JWT_SECRET
openssl rand -base64 24       # dán vào POSTGRES_PASSWORD
```

Khởi chạy (có HTTPS tự động qua Caddy/Let's Encrypt):

```bash
docker compose --profile https up -d --build
docker compose ps             # app và db phải ở trạng thái healthy
```

Không có tên miền (chạy thử trong mạng nội bộ, HTTP): đặt `WEB_URL=http://<ip>:4000`, `ALLOW_INSECURE_HTTP=true`, rồi `docker compose up -d --build` (không dùng `--profile https`).

> Ứng dụng **từ chối khởi động** nếu `JWT_SECRET` ngắn/mặc định, mật khẩu CSDL là mật khẩu demo, hoặc `WEB_URL` không phải https (trừ khi `ALLOW_INSECURE_HTTP=true`). Đây là chủ ý.

## 3. Tạo tài khoản Admin đầu tiên (không có dữ liệu demo)

```bash
docker compose exec -e ADMIN_EMAIL=it@your-company.vn -e ADMIN_NAME="IT Admin" \
  app node apps/api/dist/bootstrap.js
```

Lệnh in **mật khẩu tạm thời một lần** (hoặc đặt `-e ADMIN_PASSWORD=...`). Đăng nhập, đổi mật khẩu và đặt mã PIN. Lệnh này cũng nạp sẵn: 3 công ty (Mega, Đông Á, Maxxcare), 6 chức danh + luồng duyệt đã chốt, 10 hạng mục chi phí, biểu mẫu *Giấy đề nghị thanh toán* (Đông Á) và 10 mẫu email song ngữ. Chạy lại an toàn (không ghi đè). Tiếp theo làm theo [ADMIN-GUIDE.md](ADMIN-GUIDE.md).

> **Không** chạy `npm run seed` trên hệ thống thật: seed là dữ liệu demo và có thể xoá sạch dữ liệu.

## 4. Biến môi trường

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `WEB_URL` | ✔ | Địa chỉ công khai, dùng trong email và cookie. Phải là `https://...` |
| `DOMAIN` | khi dùng HTTPS | Tên miền cho Caddy |
| `POSTGRES_PASSWORD` | ✔ | Mật khẩu CSDL |
| `JWT_SECRET` | ✔ | Khoá ký phiên đăng nhập, ≥ 32 ký tự. Đổi khoá = mọi người phải đăng nhập lại |
| `SMTP_HOST/PORT/USER/PASS/FROM` | khuyến nghị | Để trống `SMTP_HOST` thì email chỉ được ghi vào *Settings → Email log* (không gửi thật) |
| `MAIL_REDIRECT_TO` | không | **Chế độ chạy thử**: mọi email gửi về địa chỉ này (tiêu đề ghi người nhận dự kiến). Để trống khi chạy thật |
| `APP_TIMEZONE` | không | Múi giờ nghiệp vụ, mặc định `Asia/Ho_Chi_Minh` (quyết định tháng của ngân sách và bộ lọc ngày) |
| `RATE_LIMIT_PER_MINUTE` | không | Giới hạn yêu cầu/phút cho **mỗi người dùng đã đăng nhập** (mặc định 600) |
| `LOGIN_RATE_LIMIT` | không | Yêu cầu đăng nhập/phút/IP (mặc định 120, vì cả văn phòng thường dùng chung một IP) |
| `APP_PORT` | không | Cổng publish trên localhost (mặc định 4000) |

## 5. Cập nhật phiên bản

```bash
./scripts/backup.sh                       # luôn sao lưu trước khi nâng cấp
git pull
docker compose --profile https up -d --build
docker compose logs -f app                # migration chạy tự động khi khởi động
```

Migration là tuần tự, chỉ chạy các tệp chưa áp dụng, và nằm trong transaction.

## 6. Sao lưu và khôi phục

```bash
./scripts/backup.sh                        # tạo backups/mega-<thời gian>.sql.gz + .uploads.tar.gz (giữ 30 ngày)
./scripts/restore.sh backups/mega-20261126-020000
```

Lên lịch hằng đêm (crontab của người dùng chạy docker):

```
0 2 * * *  cd /opt/mega-payment/mega-payment-approval && ./scripts/backup.sh >> backups/backup.log 2>&1
```

Hãy **chép thư mục `backups/` sang nơi khác** (NAS, S3, máy chủ khác) và **thử khôi phục định kỳ** trên máy thử. Có 2 nơi chứa dữ liệu: CSDL (volume `pgdata`) và chứng từ đính kèm (volume `uploads`); sao lưu cả hai.

## 7. Giám sát

| Cách kiểm tra | Lệnh / địa chỉ |
|---|---|
| Sống / sẵn sàng | `GET /api/live`, `GET /api/health` (kiểm tra cả CSDL). Dùng cho UptimeRobot, Zabbix... |
| Nhật ký ứng dụng | `docker compose logs -f app` (cookie/token đã được ẩn) |
| Email có gửi được không | *Settings → Email log* (sent / failed / logged) |
| Dung lượng | `docker system df`, `du -sh backups` |

## 8. Chạy không dùng Docker (tuỳ chọn)

Cần Node.js 22, PostgreSQL 16.

```bash
npm ci && npm run build
export NODE_ENV=production DATABASE_URL=postgres://mega:***@localhost:5432/mega_payment JWT_SECRET=*** WEB_URL=https://pay.your-company.vn UPLOAD_DIR=/var/lib/mega/uploads
npm run migrate:prod -w apps/api
ADMIN_EMAIL=it@your-company.vn npm run bootstrap:prod -w apps/api
node apps/api/dist/server.js          # chạy dưới systemd/pm2, đặt Nginx/Caddy phía trước để có HTTPS
```

Ví dụ `systemd`: `ExecStart=/usr/bin/node /opt/mega/apps/api/dist/server.js`, `EnvironmentFile=/etc/mega.env`, `Restart=always`, `User=mega`.

## 9. Sự cố thường gặp

| Triệu chứng | Nguyên nhân / cách xử lý |
|---|---|
| App thoát ngay, báo *Unsafe production configuration* | Sửa `.env` theo thông báo (JWT_SECRET, mật khẩu CSDL, https) |
| Đăng nhập xong bị văng ra | `WEB_URL` phải đúng địa chỉ người dùng đang mở và là https; kiểm tra Caddy chuyển tiếp `X-Forwarded-*` |
| 429 "Too many…" | Vượt giới hạn tốc độ; nâng `RATE_LIMIT_PER_MINUTE`/`LOGIN_RATE_LIMIT` nếu cần |
| Email không đến | Xem *Email log*: `logged` = chưa cấu hình SMTP; `failed` = đọc cột lỗi; kiểm tra SPF/DKIM của tên miền gửi |
| Quên mã PIN | Admin: *Settings → Users → sửa người dùng → Reset PIN*; người dùng tự đặt lại PIN mới |
| Phiếu không gửi được: "No approver found for step: …" | Chưa gán vai trò cho cấp đó ở chi nhánh (vd. chưa có Giám đốc chi nhánh). Gán trong *Settings → Users* |
