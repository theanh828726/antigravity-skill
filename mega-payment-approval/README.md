# MEGA Payment Approval

Hệ thống đề nghị & duyệt thanh toán nhiều cấp, đa công ty (chi nhánh), có mã PIN xác nhận duyệt.

## Trạng thái

| Phase | Nội dung | Trạng thái |
|---|---|---|
| 1 | Nền tảng: đăng nhập + PIN, đa công ty, phân quyền, danh mục, biểu mẫu động, tạo/sửa/gửi phiếu, đính kèm, lịch sử xử lý | ✅ Hoàn thành |
| 2 | Workflow duyệt theo chức danh (tối đa 3 cấp), hộp duyệt + duyệt hàng loạt (PIN), email song ngữ, ủy quyền, hàng chờ kế toán, song ngữ EN/VI | ✅ Hoàn thành |
| 3 | Budget (chặn / không chặn), dashboard CEO/FD, thời gian xử lý, báo cáo + xuất Excel/CSV/PDF | ✅ Hoàn thành |
| 4 | Dữ liệu demo lớn, tối ưu, hướng dẫn deploy, UAT | ⏳ |

## Budget, Dashboard, Báo cáo (Phase 3)

- **Budget**: lập theo công ty × phòng ban × hạng mục × **tháng** (menu *Budgets*). Mỗi dòng có công tắc **Chặn** (không gửi được phiếu làm vượt) hoặc **Chỉ cảnh báo** (gửi được, người duyệt thấy cờ *Over budget*). Chỉ Admin / Giám đốc Tài chính / CEO được sửa. Tháng tính theo ngày gửi phiếu; "đã dùng" = đã duyệt + đã chi + đang chờ duyệt.
- **Lập phiếu**: panel *Budget check* hiện ngân sách còn lại theo thời gian thực; nút Gửi bị khoá khi bị chặn.
- **Dashboard** (`/dashboard`, CEO / FD / Admin; Giám đốc chi nhánh chỉ thấy chi nhánh mình): chi tiêu theo tháng so với budget, theo phòng ban và hạng mục, trạng thái phiếu, **thời gian xử lý theo từng cấp** và từ lúc gửi đến khi duyệt / chi, người duyệt chậm nhất, phiếu chờ lâu nhất, khoản vượt ngân sách lớn nhất, so sánh chi nhánh. Mỗi biểu đồ có nút xem dạng bảng.
- **Báo cáo** (`/reports`): lọc chi nhánh (hoặc tất cả) × phòng ban (hoặc tất cả) × kỳ; xuất **Excel** (báo cáo đầy đủ / ngân sách và thực chi có công thức / danh sách phiếu) và **CSV**; in / lưu PDF từ trình duyệt. Phiếu chi **PDF** từng phiếu: nút *Voucher PDF* ở trang chi tiết.

## Song ngữ (EN mặc định / VI)

- Giao diện: `apps/web/src/lib/i18n.tsx` + từ điển `lib/vi.ts` (khoá là câu tiếng Anh `t('…')`; thiếu bản dịch sẽ rơi về tiếng Anh, chế độ dev cảnh báo `[i18n-missing]`).
- Danh mục (công ty, phòng ban, chức danh, hạng mục, biểu mẫu + trường) có cột `name`/`name_vi`.
- Thông báo lỗi API: gốc tiếng Anh, dịch theo header `X-Lang` (`apps/api/src/i18n.ts`).
- Email: mỗi người nhận nhận theo ngôn ngữ hồ sơ (`users.lang`); mẫu EN/VI chỉnh được trong Cấu hình → Email templates.

## Email

Đặt `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `WEB_URL` trong `apps/api/.env`. Chưa đặt `SMTP_HOST` thì email chỉ được ghi vào Cấu hình → Email log (trạng thái `logged`).

## Luồng duyệt (đã chốt)

| Chức danh người đề nghị | Chuỗi duyệt |
|---|---|
| Staff / Specialist | Department head → Branch director → Chief accountant |
| Department head | Branch director → Chief accountant |
| Branch director | Finance director → CEO |
| Finance director | CEO |

Admin sửa được trong Cấu hình → Approval chains. Người duyệt được xác định theo vai trò công ty; Trưởng phòng là người có vai trò `approver` cùng phòng ban và chức danh cao hơn người đề nghị. Ủy quyền có thời hạn, mọi thao tác ghi rõ "duyệt thay".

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
`admin@mega.vn`, `ceo@mega.vn`, `fd@mega.vn`, `nv.kd1.hcm@mega.vn` (người đề nghị), `tp.kd.hcm@mega.vn` (trưởng phòng), `gd.hcm@mega.vn` (giám đốc chi nhánh), `ktt.hcm@mega.vn` (kế toán trưởng, giao diện VI), `kt1.hcm@mega.vn` (kế toán).
Chi nhánh: `hcm`, `hn`, `dn`, `ct`, `hp`.

> Đổi toàn bộ mật khẩu/PIN demo và `JWT_SECRET` trước khi dùng thật.

## Quy tắc nghiệp vụ đã chốt

- Người đề nghị có thể **chọn kế toán viên** hoặc để trống (kế toán chi nhánh tự phân công).
- Phiếu **bị trả lại hoặc bị từ chối** vẫn được **chỉnh sửa và gửi lại** (tăng "lần gửi"); mọi bước được lưu trong `request_events` để theo dõi workflow.
- Phiếu đang chờ duyệt / đã duyệt không sửa được.
- Mã phiếu: `<MÃ CÔNG TY>-<NĂM>-<SỐ THỨ TỰ>`, sinh khi gửi lần đầu.
- PIN 6 số: sai 5 lần khoá 15 phút; Admin đặt lại được.
