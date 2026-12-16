# Mầm — Giai đoạn 1: Lõi + Cùng chăm + Tiêm chủng

- Ngày: 2026-12-16
- Trạng thái: chờ duyệt spec
- Mã nguồn: `mam-app/` (repo này)

## 1. Mục tiêu

Mầm là ứng dụng đồng hành nuôi con cho **gia đình dùng nội bộ**. Giai đoạn 1 giải quyết ba việc hằng ngày:

1. Ghi nhanh việc chăm bé: bú, ngủ, thay tã, hút sữa, tăng trưởng.
2. Chia việc giữa các thành viên chăm bé: bố, mẹ, ông bà, người giúp việc.
3. Theo dõi lịch chích ngừa: mũi nào sắp đến hạn, mũi nào đã tiêm, phản ứng sau tiêm.

Thành công khi gia đình dùng thay sổ tay giấy được ít nhất 2 tuần liền. Cụ thể: mọi người cùng thấy một dữ liệu, ghi được cả lúc nửa đêm khi mất mạng, và không bỏ lỡ mũi tiêm.

Thương hiệu, giao diện, câu chữ và minh hoạ là của riêng Mầm, không sao chép ứng dụng tham khảo.

## 2. Phạm vi

**Trong phạm vi:** tài khoản, gia đình và vai trò, hồ sơ bé (nhiều bé), màn Hôm nay, ghi nhanh 6 loại, lịch sử, thống kê 7 ngày, Cùng chăm (ca, giao việc, việc lặp lại, nhắc việc), Tiêm chủng (lịch theo chương trình Tiêm chủng mở rộng, ghi mũi đã tiêm, mũi dịch vụ tự thêm, nhắc lịch, phản ứng sau tiêm, sổ tiêm in được), chế độ đêm, PWA offline.

**Ngoài phạm vi (làm ở giai đoạn sau):** trợ lý AI, kỷ niệm và ảnh, ăn dặm, cột mốc phát triển, biểu đồ tăng trưởng WHO, thai kỳ, gói Premium và thanh toán, ứng dụng native, đa ngôn ngữ (giai đoạn 1 chỉ có tiếng Việt).

## 3. Kiến trúc

```
mam-app/
├── apps/web   React + Vite + TypeScript + Tailwind, vite-plugin-pwa (Workbox)
├── apps/api   Fastify + TypeScript + PostgreSQL (pg), zod
├── packages/shared   schema zod, kiểu dữ liệu, hàm tính toán dùng chung (dự đoán cữ bú, lịch tiêm)
├── deploy/    docker-compose (postgres, api, caddy), Caddyfile
└── tests/     API test, Playwright E2E
```

- **npm workspaces**, cùng cấu trúc với `mega-payment-approval` để dùng lại pattern.
- **Đăng nhập:** email + mật khẩu (argon2). Phiên dùng access token ngắn hạn và refresh token lưu trong cookie httpOnly.
- **Offline-first:**
  - Bản ghi được ghi vào IndexedDB trước, rồi đẩy lên qua hàng đợi (outbox).
  - Mỗi bản ghi có `id` UUID tạo từ máy; API làm upsert theo `id`, nên gửi lại nhiều lần cũng không tạo bản trùng.
  - Khi mở app hoặc có mạng lại: kéo về các thay đổi từ mốc `updated_at` lần đồng bộ trước.
- **Cập nhật tức thì:** SSE `/families/:id/events`. Khi có thay đổi, máy nhận sẽ kéo dữ liệu mới về.
- **Nhắc việc và nhắc tiêm:** Web Push (VAPID). API có một bộ lập lịch chạy mỗi phút, đọc bảng `notifications_due` để gửi. Trên iOS, thông báo chỉ nhận được khi app đã được thêm vào màn hình chính (iOS 16.4 trở lên); app có màn hướng dẫn cách thêm.
- **Múi giờ:** tính ngày và ca theo giờ Việt Nam (`APP_TIMEZONE=Asia/Ho_Chi_Minh`).
- **Triển khai:** Docker Compose gồm Postgres 16, API (phục vụ luôn bản build web) và Caddy (HTTPS tự động). PWA bắt buộc chạy trên HTTPS.

## 4. Dữ liệu

| Bảng | Cột chính |
|---|---|
| `users` | id, email, name, password_hash, created_at |
| `families` | id, name, created_at |
| `family_members` | family_id, user_id, role (`parent` \| `caregiver`), nickname ("Bà nội"), color |
| `invites` | token, family_id, role, expires_at, used_at |
| `children` | id, family_id, name, birth_date, sex, birth_weight_g, avatar_color, archived_at |
| `care_logs` | id (uuid từ máy), child_id, type (`bottle` \| `breast` \| `sleep` \| `diaper` \| `pump` \| `growth`), started_at, ended_at, data jsonb, note, created_by, updated_at, deleted_at |
| `task_templates` | id, family_id, child_id, type, title, time_of_day, shift, assignee_id, repeat (`daily` \| `none`), active |
| `care_tasks` | id, family_id, child_id, date, time, shift (`morning` \| `afternoon` \| `evening` \| `night`), type, title, assignee_id, template_id, done_at, done_by, log_id, updated_at, deleted_at |
| `vaccine_schedule` | id, program (`tcmr`), code, disease_vi, vaccine_vi, dose_no, min_age_days, recommended_age_days, max_age_days, interval_from_code, interval_days, note_vi, source_url, source_version — **dữ liệu mẫu chỉ đọc** |
| `child_vaccinations` | id (uuid từ máy), child_id, schedule_id (null nếu là mũi dịch vụ), name_vi, due_date, status (`planned` \| `done` \| `skipped`), given_at, vaccine_brand, lot_no, place, reaction jsonb, note, created_by, updated_at, deleted_at |
| `push_subscriptions` | id, user_id, endpoint, keys, created_at |
| `notifications_due` | id, user_id, kind, ref_id, send_at, sent_at |

Nội dung `care_logs.data` theo từng loại (kiểm tra bằng zod):
- `bottle`: `{ ml, milk: 'formula' | 'breastmilk' }`
- `breast`: `{ left_sec, right_sec, last_side }`
- `sleep`: `{}`, thời gian lấy từ `started_at` và `ended_at`
- `diaper`: `{ wet, dirty }`
- `pump`: `{ ml_left, ml_right }`
- `growth`: `{ weight_g?, height_mm?, head_mm? }`

## 5. Vai trò và quyền

| Quyền | Bố/Mẹ (`parent`) | Người chăm (`caregiver`) |
|---|---|---|
| Ghi, sửa bản ghi của mình | ✓ | ✓ |
| Sửa, xoá bản ghi của người khác | ✓ | ✗ |
| Đánh dấu việc "Đã làm" | ✓ | ✓ |
| Tạo, giao việc, giao ca | ✓ | ✗ |
| Xem lịch tiêm | ✓ | ✓ |
| Ghi, sửa mũi tiêm | ✓ | ✗ |
| Mời, xoá thành viên; thêm bé | ✓ | ✗ |

API kiểm tra quyền ở mọi endpoint. Giao diện ẩn những nút người dùng không có quyền bấm.

## 6. Tính năng

### 6.1 Bắt đầu sử dụng
1. Đăng ký → tạo gia đình → thêm bé (tên, ngày sinh, giới tính, cân nặng lúc sinh).
2. Mời người thân bằng link có vai trò, hết hạn sau 7 ngày, chia sẻ được qua Zalo hoặc copy.
3. Người được mời mở link → đăng ký hoặc đăng nhập → vào gia đình.

### 6.2 Màn Hôm nay
Màn hình gồm, từ trên xuống:
- Chọn bé, kèm tuổi tự tính theo tuần hoặc tháng.
- Thẻ **Việc sắp tới**: 2 việc gần nhất, có nút "Đã làm".
- Thẻ **Sắp đến lịch tiêm**: chỉ hiện khi có mũi đến hạn trong 7 ngày tới hoặc đã quá hạn.
- 6 ô ghi nhanh.
- Thẻ **Cữ bú tiếp theo, khoảng HH:MM – HH:MM**.
- Tổng kết hôm nay: tổng ml, số cữ, tổng giờ ngủ, tã ướt/bẩn, ml hút, số đo gần nhất.
- Danh sách **Vừa ghi**, có tên người ghi.

**Cách dự đoán cữ bú:**
- Dữ liệu: các cữ `bottle` và `breast` trong 48 giờ gần nhất. Cần ít nhất 3 khoảng cách giữa các cữ; ít hơn thì không hiển thị thẻ.
- Khoảng dự đoán = giờ cữ gần nhất + [phân vị 25 ; phân vị 75] của các khoảng cách.
- Luôn ghi chữ "khoảng" và ghi chú "dựa trên các cữ đã ghi".

### 6.3 Ghi nhanh
- Mỗi loại mở một bottom sheet. Giá trị mặc định là lần ghi trước, nên thường chỉ cần 1–2 chạm.
- Giờ mặc định là bây giờ và chỉnh được.
- **Đồng hồ đếm giờ** cho bú mẹ (trái/phải, chuyển bên) và giấc ngủ:
  - Lưu giờ bắt đầu, không đếm trong bộ nhớ, nên đóng app vẫn đúng.
  - Có một banner nổi khi đồng hồ đang chạy.
  - Chỉ một đồng hồ chạy cho mỗi loại, mỗi bé.

### 6.4 Lịch sử và Thống kê
- **Lịch sử:** dòng thời gian theo ngày, lọc theo loại. Sửa, xoá theo quyền; xoá là xoá mềm, có nút "Hoàn tác" trong 5 giây.
- **Thống kê 7 ngày:**
  - Biểu đồ cột: ml mỗi ngày, giờ ngủ mỗi ngày, số tã mỗi ngày.
  - Bảng số đo tăng trưởng.
  - Có ghi chú "Chỉ tính dữ liệu gia đình đã ghi".

### 6.5 Cùng chăm
- Dải 7 ngày; việc chia theo ca: Sáng 06–12h, Chiều 12–18h, Tối 18–22h, Đêm 22–06h.
- Mỗi ca hiển thị số việc và nút **Giao cả ca** (gán mọi việc trong ca cho một người).
- Tạo việc: loại (bú bình, bú mẹ, ngủ, thay tã, hút sữa, tắm, nằm sấp, uống thuốc, khác), giờ, người phụ trách, lặp lại hằng ngày hoặc không.
  - Việc lặp lại được sinh từ `task_templates` mỗi ngày, trước 7 ngày.
  - Sửa mẫu chỉ ảnh hưởng các ngày từ hôm nay trở đi.
- **"Đã làm"** ghi người làm và giờ làm.
  - Với việc thuộc loại có ghi nhật ký (bú bình, thay tã…), app mở sẵn bảng ghi với dữ liệu điền trước.
  - Lưu xong, bản ghi nhật ký được liên kết với việc qua `log_id`.
- Thẻ tóm tắt ngày: "Hôm nay có N việc", kèm số việc của từng người.
- **Nhắc việc:** gửi thông báo đẩy cho người phụ trách đúng giờ của việc. Mỗi người tự bật/tắt trong Cài đặt.

### 6.6 Tiêm chủng (bổ sung theo yêu cầu ngày 2026-12-16)

> **Thay đổi ngày 2026-12-16 (sau khi code xong):** chủ dự án tự nhập từ sổ tiêm của bé. Bỏ lịch TCMR tự sinh và nhãn “Bản nháp”; Tiêm chủng trở thành **sổ tiêm điện tử**: mỗi dòng do Bố/Mẹ nhập (tên mũi, đã tiêm / lịch hẹn / bỏ qua, ngày, vắc xin, lô, nơi tiêm, phản ứng, ghi chú), có “Lưu & nhập tiếp” và “Sổ có hẹn mũi tiếp theo”. Nhắc theo ngày hẹn (3 ngày, 1 ngày trước, 8:00). Trạng thái: Đã tiêm, Bỏ qua, Quá hẹn, Sắp đến hẹn (≤ 7 ngày), Đã hẹn. Cột `schedule_code` bị bỏ (migration 002). Phần mô tả lịch tự sinh bên dưới không còn áp dụng.
- **Lịch mẫu theo chương trình Tiêm chủng mở rộng (TCMR):**
  - Nạp sẵn vào `vaccine_schedule`, mỗi dòng có `source_url` và `source_version`.
  - Khi thêm bé, app tự tạo các mũi `planned` với `due_date` tính từ ngày sinh. Mũi có khoảng cách tối thiểu (ví dụ viêm não Nhật Bản mũi 2 cách mũi 1 từ 1–2 tuần) được tính lại khi mũi trước đã tiêm.
- **Danh sách theo mốc tuổi:** sơ sinh, 2, 3, 4, 5, 9, 12, 18, 24 tháng… Trạng thái mỗi mũi:
  - **Đã tiêm** (ngày tiêm)
  - **Đến hạn** (trong 7 ngày)
  - **Quá hạn** (đỏ, kèm ghi chú "nên tiêm bù sớm, hỏi trạm y tế")
  - **Chưa đến**
  - **Bỏ qua** (ví dụ đã tiêm vắc xin dịch vụ thay thế; có ô ghi chú)
- **Ghi mũi đã tiêm:** ngày, tên vắc xin hoặc hãng, số lô, nơi tiêm, ghi chú.
- **Mũi dịch vụ:** bố mẹ tự thêm (tên, ngày dự kiến hoặc ngày đã tiêm). Giai đoạn 1 **không** nạp sẵn lịch vắc xin dịch vụ, để tránh đưa dữ liệu y tế chưa kiểm chứng.
- **Theo dõi phản ứng sau tiêm:**
  - Sau khi ghi "Đã tiêm", app nhắc theo dõi bé trong 24–48 giờ.
  - Ghi nhanh: sốt (nhiệt độ), sưng/đỏ chỗ tiêm, quấy khóc, khác.
  - Có hộp **dấu hiệu cần đưa bé đi khám ngay**, lấy từ hướng dẫn chính thức của Bộ Y tế, kèm nguồn.
- **Nhắc lịch tiêm:** thông báo đẩy cho Bố/Mẹ lúc 08:00, 3 ngày và 1 ngày trước `due_date`.
- **Sổ tiêm in được:** trang `/children/:id/vaccines/print` theo khổ A4; dùng chức năng In / Lưu PDF của trình duyệt.
- **Câu miễn trừ hiển thị cố định:** "Lịch chỉ để tham khảo, hãy theo hướng dẫn của trạm y tế / bác sĩ."

**Dữ liệu lịch TCMR — yêu cầu kiểm chứng trước khi phát hành:**
- Bản nháp dưới đây tổng hợp từ các nguồn đã tra cứu. Khi triển khai, dữ liệu phải được đối chiếu với nguồn chính thức (Cục Phòng bệnh / tiemchungmorong.vn, Thông tư 52/2025/TT-BYT), ghi nguồn vào từng dòng, và **anh duyệt bảng trước khi đưa vào dùng**.
- Các điểm các nguồn chưa thống nhất (vắc xin Rota, bại liệt tiêm IPV mũi 2, sởi đơn hay sởi–rubella lúc 18 tháng) phải được chốt theo nguồn chính thức, không đoán.

| Mốc | Mũi (bản nháp) |
|---|---|
| Sơ sinh | Viêm gan B sơ sinh (trong 24 giờ đầu); Lao BCG (càng sớm càng tốt, trong tháng đầu) |
| 2 tháng | DPT-VGB-Hib (5 trong 1) mũi 1; bại liệt uống (OPV) lần 1; Rota lần 1 *(cần xác minh phạm vi áp dụng)* |
| 3 tháng | DPT-VGB-Hib mũi 2; OPV lần 2; Rota lần 2 *(cần xác minh)* |
| 4 tháng | DPT-VGB-Hib mũi 3; OPV lần 3 |
| 5 tháng | Bại liệt tiêm (IPV) mũi 1 |
| 9 tháng | Sởi mũi 1 *(IPV mũi 2: cần xác minh)* |
| 12 tháng | Viêm não Nhật Bản mũi 1; mũi 2 cách 1–2 tuần |
| 18 tháng | DPT nhắc (mũi 4); Sởi–Rubella (MR) |
| 24 tháng | Viêm não Nhật Bản mũi 3 (khoảng 1 năm sau mũi 2) |

Nguồn đã tra cứu: [VNVC – lịch tiêm chủng mở rộng](https://vnvc.vn/lich-tiem-chung-mo-rong-quoc-gia-cho-tre-em/), [Trạm y tế xã Cần Thạnh – lịch TCMR 2025](https://tytxacanthanh.medinet.gov.vn/chuyen-muc/lich-tiem-chung-mo-rong-nam-2025-c15345-207668.aspx), [Thông tư 52/2025/TT-BYT](https://luatvietnam.vn/y-te/thong-tu-52-2025-tt-byt-danh-muc-benh-truyen-nhiem-va-vac-xin-bat-buoc-422882-d1.html), [Kế hoạch TCMR 2025 sửa đổi](https://thuvienphapluat.vn/chinh-sach-phap-luat-moi/vn/ho-tro-phap-luat/chinh-sach-moi/81021/sua-doi-bo-sung-mot-so-noi-dung-cua-ke-hoach-tiem-chung-mo-rong-nam-2025).

### 6.7 Thương hiệu và giao diện
- **Tên:** Mầm. Biểu tượng là mầm hai lá trong vòng tròn.
- **Màu:**
  - Xanh lá non `#4E8B57` (chủ đạo), nền kem `#FBF7EF`, đất nung `#C8714E` (điểm nhấn), mực `#22312A`.
  - Trạng thái: đến hạn vàng, quá hạn đỏ `#C0392B`, đã xong xanh.
- **Chế độ đêm:** nền `#1C1A17`, chữ kem, không dùng màu xanh lam; độ sáng thấp.
- **Chữ:** Be Vietnam Pro, nhúng qua `@fontsource` để offline vẫn hiển thị đúng. Cỡ chữ tối thiểu 15px; vùng chạm tối thiểu 44px.
- **Thiết kế:** mobile-first (360–430px). Trên máy tính, app hiển thị ở khung giữa rộng tối đa 480px. Thanh điều hướng dưới gồm: Hôm nay · Cùng chăm · Tiêm chủng · Gia đình.
- **Trợ năng:** tương phản đạt WCAG AA; có nhãn cho trình đọc màn hình; tôn trọng `prefers-reduced-motion`.

## 7. Xử lý lỗi và an toàn dữ liệu
- zod kiểm tra ở cả hai phía. API trả lỗi `{ code, message_vi }`; app hiện toast tiếng Việt.
- Mất mạng: banner "Đang offline — dữ liệu sẽ tự đồng bộ", badge "Chưa đồng bộ (n)". Gửi lại với độ trễ tăng dần; lỗi 4xx thì báo người dùng xử lý, không gửi lại.
- Xung đột khi hai người cùng sửa: bản ghi có `updated_at` mới hơn được giữ.
- Giới hạn số lần thử đăng nhập theo tài khoản; mật khẩu tối thiểu 8 ký tự.
- Dữ liệu sức khỏe trẻ em là dữ liệu nhạy cảm (Nghị định 13/2023):
  - Dữ liệu đặt trên máy chủ của gia đình.
  - Có chức năng xuất toàn bộ dữ liệu (JSON) và xoá gia đình.
  - Không dùng công cụ phân tích hành vi của bên thứ ba.
- Sao lưu: script `pg_dump` hằng ngày, giữ 14 bản.

## 8. Kiểm thử
| Loại | Nội dung |
|---|---|
| Unit (Vitest) | Dự đoán cữ bú; thống kê 7 ngày; tính `due_date` và trạng thái tiêm (kể cả mũi phụ thuộc mũi trước); sinh việc từ mẫu; chia ca theo giờ VN |
| API (node:test + Postgres thật) | Đăng ký, đăng nhập, refresh; mời và vai trò; ma trận quyền ở mục 5; upsert không tạo bản trùng; đồng bộ theo `updated_at`; CRUD việc, giao cả ca; tiêm chủng |
| E2E (Playwright, khung iPhone 14) | Đăng ký → tạo bé → mời người chăm → ghi bú bình → máy thứ hai thấy ngay; offline ghi 3 bản → online → đồng bộ đủ, không trùng; tạo việc lặp lại → "Đã làm" → ra nhật ký; lịch tiêm: ghi đã tiêm, thêm mũi dịch vụ, in sổ |
| Thủ công | Build + dev server + chụp màn hình mọi màn hình (sáng và đêm); Lighthouse PWA có thể cài đặt được; anh thử trên iPhone thật (thêm vào màn hình chính, nhận thông báo đẩy) |

## 9. Definition of Done
- [ ] Tất cả tính năng ở mục 6 chạy được end-to-end với dữ liệu thật nhập qua giao diện; không còn placeholder.
- [ ] Bảng lịch TCMR đã đối chiếu nguồn chính thức, mỗi dòng có nguồn, **được anh duyệt**.
- [ ] Unit, API, E2E đều pass; `npm run build` và `npm run typecheck` sạch.
- [ ] Ma trận quyền ở mục 5 được kiểm thử ở API.
- [ ] Ca offline → online không mất và không trùng dữ liệu.
- [ ] Ảnh chụp mọi màn hình (sáng và đêm) gửi anh xem.
- [ ] Có `README` (chạy dev), `docs/DEPLOY.md` (VPS + Docker Compose + HTTPS), hướng dẫn thêm app vào màn hình chính iPhone/Android.
- [ ] Commit và push lên nhánh làm việc.

## 10. Rủi ro và điểm mở
- **Thông báo đẩy trên iOS** chỉ hoạt động khi đã thêm app vào màn hình chính. Nếu gia đình không làm bước này thì không có nhắc; khi đó nhắc vẫn hiển thị trong app ở màn Hôm nay.
- **Lịch TCMR thay đổi theo năm và theo địa phương.** Vì vậy dữ liệu có `source_version`, và bố mẹ luôn sửa hoặc bỏ qua được từng mũi.
- **Máy chủ triển khai (VPS, tên miền):** anh cung cấp khi đến bước triển khai. Trong lúc phát triển, app chạy và được kiểm thử ở môi trường local.
