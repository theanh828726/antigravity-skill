# Mầm Giai đoạn 1 — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây PWA "Mầm" cho gia đình: ghi nhanh chăm bé, Cùng chăm (ca, giao việc), Tiêm chủng, chạy được offline, đồng bộ giữa các thành viên.

**Architecture:** Monorepo npm workspaces gồm 3 phần:
- `packages/shared`: schema zod và các hàm tính toán thuần (dự đoán cữ bú, thống kê, ca, kế hoạch tiêm). Dùng chung cho web và API.
- `apps/api`: Fastify + PostgreSQL, với một endpoint đồng bộ chung `push/pull` theo `updated_at`.
- `apps/web`: React PWA, đọc/ghi IndexedDB trước, đẩy lên qua hàng đợi outbox, nhận tín hiệu thay đổi qua SSE.

**Tech Stack:** Node 22, TypeScript, Fastify 5, pg, zod 4, web-push; React 19, Vite 8, Tailwind 4, vite-plugin-pwa 2, idb 8, react-router 7, recharts 3, lucide-react, @fontsource/be-vietnam-pro; Vitest, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-mam-giai-doan-1-design.md`

## Global Constraints

- Toàn bộ giao diện và lỗi API bằng **tiếng Việt**. API trả lỗi dạng `{ code, message_vi }`.
- Ngày và ca tính theo `APP_TIMEZONE=Asia/Ho_Chi_Minh`. Ca: Sáng 06–12, Chiều 12–18, Tối 18–22, Đêm 22–06.
- Vai trò `parent` | `caregiver` theo ma trận quyền ở spec mục 5. API kiểm tra quyền ở mọi endpoint.
- Mọi bản ghi đồng bộ có `id` UUID tạo từ máy; API upsert theo id; xoá mềm bằng `deleted_at`.
- Màu: chủ đạo `#4E8B57`, nền `#FBF7EF`, điểm nhấn `#C8714E`, mực `#22312A`, quá hạn `#C0392B`. Nền chế độ đêm `#1C1A17`.
- Font Be Vietnam Pro qua `@fontsource`; chữ tối thiểu 15px; vùng chạm tối thiểu 44px; khung giữa tối đa 480px.
- Mật khẩu tối thiểu 8 ký tự. Không dùng công cụ phân tích của bên thứ ba.
- Dữ liệu tiêm chủng: chỉ lịch TCMR, mỗi mũi có `source`. Không nạp sẵn vắc xin dịch vụ. Luôn hiển thị câu miễn trừ "Lịch chỉ để tham khảo, hãy theo hướng dẫn của trạm y tế / bác sĩ."

## Quyết định kỹ thuật (chi tiết hoá spec)

1. **Phiên đăng nhập:** dùng token ngẫu nhiên trong cookie httpOnly `mam_sid`, lưu dạng sha256 trong bảng `sessions`, hạn 90 ngày và tự gia hạn khi dùng. Thay cho cặp access + refresh JWT: đơn giản hơn, thu hồi được, phù hợp PWA dùng lâu dài.
2. **Lịch TCMR là hằng số có phiên bản trong `packages/shared`**, thay cho bảng `vaccine_schedule`. Nhờ vậy web tính được lịch cả khi offline. `child_vaccinations` chỉ lưu bản ghi thực tế (đã tiêm, bỏ qua, mũi dịch vụ), gắn theo `schedule_code`.
3. **Đồng bộ chung một endpoint:** `POST /api/sync/push` và `GET /api/sync/pull?since=` cho các thực thể `children`, `care_logs`, `task_templates`, `care_tasks`, `child_vaccinations`. Bản ghi nào server nhận sau thì được giữ; `updated_at` do server gán.
4. **Việc lặp lại** được server sinh cho 7 ngày tới (khi pull và theo job hằng ngày). `id` là UUID v5 từ (template_id, date) nên sinh lại không bị trùng.

## Cấu trúc file

```
mam-app/
  package.json, tsconfig.base.json, .gitignore, README.md
  packages/shared/src/  index.ts schemas.ts time.ts feeding.ts stats.ts shifts.ts tasks.ts vaccines.ts vaccineSchedule.ts age.ts
  packages/shared/test/ feeding.test.ts stats.test.ts shifts.test.ts tasks.test.ts vaccines.test.ts age.test.ts
  apps/api/migrations/001_init.sql
  apps/api/src/ config.ts db.ts migrate.ts errors.ts app.ts server.ts
                session.ts authRoutes.ts familyRoutes.ts syncRoutes.ts permissions.ts
                events.ts push.ts scheduler.ts exportRoutes.ts
  apps/api/test/ helpers.ts auth.test.ts family.test.ts sync.test.ts permissions.test.ts tasks.test.ts vaccines.test.ts
  apps/web/ index.html vite.config.ts public/(icons, manifest assets)
  apps/web/src/ main.tsx App.tsx index.css sw.ts
    lib/ api.ts store.ts sync.ts session.tsx theme.tsx push.ts format.ts useLive.ts
    components/ ui.tsx Sheet.tsx BottomNav.tsx ChildSwitcher.tsx TimerBanner.tsx OfflineBadge.tsx
                quicklog/ QuickLogSheet.tsx BottleForm.tsx BreastForm.tsx SleepForm.tsx DiaperForm.tsx PumpForm.tsx GrowthForm.tsx
    pages/ Login.tsx Register.tsx Onboarding.tsx InviteAccept.tsx Today.tsx History.tsx Stats.tsx
           Care.tsx Vaccines.tsx VaccinePrint.tsx Family.tsx Settings.tsx InstallGuide.tsx
  tests/e2e/ run.cjs flows.cjs offline.cjs screens.cjs
  deploy/ docker-compose.yml Dockerfile Caddyfile backup.sh .env.example
  docs/ DEPLOY.md CAI-DAT-DIEN-THOAI.md
```

---

### Task 1: Khung monorepo + `packages/shared` (logic thuần, TDD)

**Files:** tạo `mam-app/package.json`, `tsconfig.base.json`, `.gitignore`, `packages/shared/**`

**Interfaces — Produces:**
- `time.ts`:
  - `TZ`
  - `localDate(d: Date): string` (YYYY-MM-DD)
  - `localMinutes(d: Date): number` (phút trong ngày)
  - `addDays(date: string, n: number): string`
  - `daysBetween(a: string, b: string): number`
- `age.ts`:
  - `ageLabel(birth: string, today: string): string`, ví dụ "3 ngày", "11 tuần", "5 tháng", "2 tuổi 3 tháng"
- `feeding.ts`:
  - `predictNextFeed(feeds: { started_at: string }[], now: Date): { from: Date; to: Date } | null`
  - Quy tắc: chỉ lấy các cữ trong 48 giờ; cần ≥ 4 cữ (tức ≥ 3 khoảng cách); khoảng = cữ cuối + [p25, p75]
- `stats.ts`:
  - `daySummary(logs, date): { bottleMl, bottleCount, breastCount, breastMin, sleepMin, wet, dirty, pumpMl, lastGrowth }`
  - `weekSeries(logs, endDate): { date, bottleMl, sleepMin, diapers }[]` (7 phần tử)
  - Giấc ngủ vắt qua nửa đêm được tách theo từng ngày
- `shifts.ts`:
  - `type Shift = 'morning' | 'afternoon' | 'evening' | 'night'`
  - `shiftOf(time: 'HH:MM'): Shift`
  - `SHIFT_LABEL`
  - `SHIFT_ORDER`
- `tasks.ts`:
  - `taskIdFor(templateId: string, date: string): string` (UUID v5 dựng bằng sha1 của node:crypto; bản web dùng WebCrypto async `taskIdForAsync`)
  - `expandTemplates(templates, fromDate, days): CareTaskDraft[]`
- `vaccineSchedule.ts`:
  - `TCMR_VERSION`
  - `TCMR_SCHEDULE: VaccineDose[]`, với `VaccineDose = { code, disease, vaccine, doseNo, recommendedAgeDays, after?: { code, minDays, maxDays? }, note?, source }`
- `vaccines.ts`:
  - `buildVaccinePlan(birth: string, records: ChildVaccination[], today: string): PlanItem[]`
  - `PlanItem = { key, scheduleCode|null, title, dueDate, status: 'done'|'skipped'|'overdue'|'due'|'upcoming', record? }`
  - Quy tắc trạng thái: `due` nếu dueDate trong 0..7 ngày tới; `overdue` nếu dueDate < today và chưa tiêm/bỏ qua; mũi có `after` được tính từ ngày tiêm thực tế của mũi trước nếu đã có
- `schemas.ts`: zod cho `Child`, `CareLog` (dùng `discriminatedUnion` theo `type`), `TaskTemplate`, `CareTask`, `ChildVaccination`, `SyncPush`, và `ENTITY_NAMES`

- [ ] **Step 1:** Tạo workspace (`npm init`, workspaces `apps/*`, `packages/*`), tsconfig, cài Vitest.
- [ ] **Step 2:** Viết test trước cho từng file:
  - `predictNextFeed`:
    - 4 cữ cách đều 3h → khoảng [cuối+3h, cuối+3h]
    - Chỉ 2 cữ → null
    - Cữ cũ hơn 48h bị bỏ qua
  - `shiftOf`: '05:59' → night, '06:00' → morning, '12:00' → afternoon, '18:00' → evening, '22:00' → night
  - `daySummary`: giấc ngủ 21:00–03:00 được tính 180 phút cho mỗi ngày
  - `buildVaccinePlan`:
    - Bé sinh 2026-10-01, hôm nay 2026-12-01: mũi 2 tháng là `due` hoặc `overdue` đúng theo ngày
    - Mũi VNNB 2 tính từ ngày tiêm thực tế của VNNB 1 + 7 ngày
    - Bản ghi `skipped` vẫn được giữ
    - Mũi dịch vụ (`scheduleCode = null`) có trong danh sách, xếp theo dueDate
  - `ageLabel`: các mốc ngày, tuần, tháng, tuổi
  - `expandTemplates`: id ổn định khi gọi lại; không sinh việc cho mẫu `active = false`
- [ ] **Step 3:** Chạy `npm test -w packages/shared` → FAIL.
- [ ] **Step 4:** Cài đặt các hàm.
- [ ] **Step 5:** Chạy lại → PASS. Commit `feat(mam): shared logic`.

### Task 2: Xác minh dữ liệu lịch TCMR

**Files:** `packages/shared/src/vaccineSchedule.ts`, `docs/LICH-TIEM-TCMR.md`

- [ ] **Step 1:** Tra nguồn chính thức (tiemchungmorong.vn / Cục Phòng bệnh, Thông tư 52/2025/TT-BYT, các trạm y tế .gov.vn). Chốt 3 điểm còn lệch giữa các nguồn: Rota, IPV mũi 2, sởi / MR.
- [ ] **Step 2:** Điền `TCMR_SCHEDULE`: mỗi mũi có `source`; phần nào chưa chắc thì ghi rõ trong `note`.
- [ ] **Step 3:** Viết `docs/LICH-TIEM-TCMR.md`: bảng lịch + nguồn + ngày tra cứu + các điểm cần anh duyệt.
- [ ] **Step 4:** Chạy lại test vaccines → PASS. Commit.

### Task 3: API — DB, phiên đăng nhập, xử lý lỗi

**Files:** `apps/api/{package.json,tsconfig.json}`, `migrations/001_init.sql`, `src/{config,db,migrate,errors,app,server,session,authRoutes}.ts`, `test/{helpers,auth.test}.ts`

**Interfaces — Produces:**
- `buildApp(): Promise<FastifyInstance>`
- `requireUser` (preHandler gắn `req.user = { id, email, name }`)
- `httpError(status, code, message_vi)`
- Endpoint:
  - `POST /api/auth/register {email,name,password}`
  - `POST /api/auth/login`
  - `POST /api/auth/logout`
  - `GET /api/me` → `{ user, families: [{ id, name, role, nickname }] }`

**Schema `001_init.sql`:** các bảng ở spec mục 4, cộng `sessions(id_hash, user_id, expires_at)`, `user_settings(user_id, push_tasks, push_vaccines)`, `notifications_sent(user_id, kind, ref, PRIMARY KEY)`. Có index `(family_id, updated_at)` trên mọi bảng đồng bộ.

- [ ] **Step 1:** Test `auth.test.ts` (node:test + `app.inject`, DB `mam_test` được reset trong `helpers.ts`):
  - Đăng ký → cookie `mam_sid` → `/api/me` trả về đúng user
  - Email trùng → 409 `email_taken`
  - Mật khẩu < 8 ký tự → 400
  - Sai mật khẩu → 401
  - Sai quá 10 lần trong 15 phút → 429
  - Đăng xuất → `/api/me` trả 401
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Cài đặt (scrypt như MEGA; helmet; rate-limit; chặn request từ origin lạ). **Step 4:** PASS. **Step 5:** Commit.

### Task 4: API — gia đình, mời thành viên, quyền

**Files:** `src/{familyRoutes,permissions}.ts`, `test/family.test.ts`

**Interfaces — Produces:**
- `memberOf(userId, familyId): Promise<{ role } | null>`
- `assertParent(...)`
- Endpoint:
  - `POST /api/families {name}`: người tạo là parent
  - `GET /api/families/:id/members`
  - `PATCH /api/families/:id/members/:userId {nickname?, role?}`: chỉ parent
  - `DELETE /api/families/:id/members/:userId`: parent; không cho xoá parent cuối cùng
  - `POST /api/families/:id/invites {role}` → `{ token, url, expires_at }` (hạn 7 ngày)
  - `GET /api/invites/:token` → `{ familyName, role, valid }`
  - `POST /api/invites/:token/accept`

- [ ] Viết test trước:
  - Tạo gia đình → mời caregiver → người thứ hai chấp nhận → danh sách có 2 thành viên
  - Token hết hạn hoặc đã dùng → 410
  - Caregiver tạo lời mời → 403
  - Xoá parent cuối cùng → 400
- [ ] FAIL → cài đặt → PASS → commit.

### Task 5: API — đồng bộ (push/pull) + SSE + ma trận quyền

**Files:** `src/{syncRoutes,events}.ts`, `test/{sync,permissions}.test.ts`

**Interfaces — Produces:**
- `POST /api/sync/push {familyId, changes:[{entity, record}]}` → `{ applied:[id], rejected:[{id, code, message_vi}] }`
  - Kiểm tra zod; kiểm tra bản ghi thuộc gia đình (qua `child_id`); kiểm tra quyền; upsert `ON CONFLICT (id) DO UPDATE` với `updated_at = now()`
  - Không cho đổi `created_by` hay `family_id` của bản ghi đã có
- `GET /api/sync/pull?familyId&since=ISO` → `{ now, children, care_logs, task_templates, care_tasks, child_vaccinations, members }`
  - Trước khi trả, sinh việc lặp lại cho 7 ngày tới
- `GET /api/events?familyId`: SSE gửi `event: changed` sau mỗi lần push thành công; ping mỗi 25 giây
- `bus.emit(familyId)`

- [ ] Viết test trước:
  - Push cùng một id 2 lần → chỉ có 1 dòng
  - Pull `since` chỉ trả bản ghi mới hơn
  - Ma trận quyền (spec mục 5):
    - caregiver sửa log của người khác → rejected `forbidden`
    - caregiver sửa log của mình → ok
    - caregiver tạo task / template → forbidden
    - caregiver đánh dấu done (chỉ đổi `done_at`, `done_by`, `log_id`) → ok
    - caregiver ghi `child_vaccinations` → forbidden
    - caregiver tạo bé → forbidden
  - Người ngoài gia đình push → 403
  - Log có `type = bottle` mà `data.ml` âm → rejected `invalid`
  - Template daily → pull sinh đúng 7 việc, gọi lại không tăng
- [ ] FAIL → cài đặt → PASS → commit.

### Task 6: API — thông báo đẩy, bộ lập lịch, xuất/xoá dữ liệu

**Files:** `src/{push,scheduler,exportRoutes}.ts`, `test/{tasks,vaccines}.test.ts`, script `vapid` trong package.json

**Interfaces — Produces:**
- `GET /api/push/key`
- `POST /api/push/subscribe {endpoint, keys}`
- `DELETE /api/push/subscribe`
- `GET/PUT /api/settings {push_tasks, push_vaccines}`
- `GET /api/families/:id/export`: JSON toàn bộ dữ liệu; chỉ parent
- `DELETE /api/families/:id {confirmName}`: chỉ parent
- `collectDueNotifications(now: Date): Promise<Notice[]>`: hàm thuần với DB, test được không cần push thật
  - Việc: `date = hôm nay` và `time ∈ (now-1 phút, now]`, chưa done, có người phụ trách, `push_tasks` bật
  - Tiêm: lúc 08:00 giờ VN, các mũi `planned` có dueDate = hôm nay + 3 hoặc hôm nay + 1, gửi cho mọi parent có `push_vaccines` bật
  - Chống gửi trùng bằng `notifications_sent`
- `startScheduler()`: mỗi phút gọi collect → `webpush.sendNotification`; xoá subscription khi nhận 404/410; mỗi ngày lúc 00:05 sinh việc lặp lại

- [ ] Viết test trước cho `collectDueNotifications`:
  - Đúng giờ → có thông báo
  - Gọi lần hai → không có (đã ghi `notifications_sent`)
  - Việc đã done → không có
  - `push_tasks` tắt → không có
  - Mũi tiêm còn 3 ngày và còn 1 ngày → có lúc 08:00, không có lúc 09:00
  - Export: caregiver → 403
- [ ] FAIL → cài đặt → PASS → commit.

### Task 7: Web — nền tảng (thương hiệu, store offline, đồng bộ, phiên)

**Files:** `apps/web/{package.json,vite.config.ts,index.html,public/*}`, `src/{main,App,index.css,sw}.tsx|ts`, `src/lib/*`, `src/components/{ui,Sheet,BottomNav,OfflineBadge,ChildSwitcher}.tsx`

**Interfaces — Produces:**
- `store.ts` (idb, các store: `children`, `care_logs`, `task_templates`, `care_tasks`, `child_vaccinations`, `members`, `outbox`, `meta`):
  - `put(entity, record)`: ghi local, thêm vào outbox, phát sự kiện thay đổi
  - `all(entity)`
  - `subscribe(cb)`
- `useLive<T>(entity, filter?)`: hook đọc từ store, cập nhật lại khi store đổi
- `sync.ts`:
  - `startSync(familyId)`: push outbox → pull since → lắng nghe SSE và sự kiện online/visibility
  - Gửi lại với độ trễ tăng dần; lỗi 4xx thì bỏ khỏi outbox và báo toast
  - `pendingCount()`
- `session.tsx`: `SessionProvider` (`/api/me`), `useSession()` → `{ user, family, role, setFamily }`
- `theme.tsx`: chế độ `light` | `night` | `auto` (tự chuyển 21h–6h), lưu trong localStorage
- `ui.tsx`: Button, Card, Field, Toast, EmptyState, Badge, Segmented
- Icon PWA: lá mầm vẽ bằng SVG, xuất ra PNG 192/512 và maskable
- Manifest: `name` "Mầm", `theme_color #4E8B57`

- [ ] **Step 1:** Scaffold Vite React TS + Tailwind 4 + vite-plugin-pwa (`injectManifest`, `sw.ts` có precache và xử lý `push` / `notificationclick`).
- [ ] **Step 2:** Viết store, sync, session, theme.
- [ ] **Step 3:** `npm run build -w apps/web` sạch; Lighthouse đánh dấu installable. Commit.

### Task 8: Web — tài khoản, bắt đầu sử dụng, gia đình

**Files:** `pages/{Login,Register,Onboarding,InviteAccept,Family,Settings,InstallGuide}.tsx`

- Onboarding: tên gia đình → thông tin bé (tên, ngày sinh, giới tính, cân nặng sinh) → mời người thân (có thể bỏ qua).
- Family:
  - Danh sách thành viên với màu và vai trò
  - Sửa tên gọi
  - Tạo link mời: copy hoặc `navigator.share` (Zalo hiện trong share sheet)
  - Thêm và sửa bé
- Settings:
  - Chế độ đêm
  - Bật thông báo (xin quyền → subscribe), tách riêng nhắc việc / nhắc tiêm
  - Xuất dữ liệu; xoá gia đình (phải nhập đúng tên)
  - Đăng xuất
  - Link hướng dẫn cài app lên màn hình chính

- [ ] Kiểm tra bằng E2E ở Task 12. Build sạch. Commit.

### Task 9: Web — Hôm nay, Ghi nhanh, Lịch sử, Thống kê

**Files:** `pages/{Today,History,Stats}.tsx`, `components/quicklog/*`, `components/TimerBanner.tsx`

- Today theo spec mục 6.2: dùng `predictNextFeed`, `daySummary`, thẻ "Việc sắp tới", thẻ "Sắp đến lịch tiêm" (từ `buildVaccinePlan`), nút + nổi.
- Ghi nhanh: các form theo spec mục 6.3. Đồng hồ lưu `started_at` trong bản ghi có `ended_at = null`; TimerBanner hiển thị bản ghi đang mở. Mặc định điền theo lần ghi trước.
- History: nhóm theo ngày, lọc theo chip loại; sửa/xoá theo quyền (`canEditLog(role, userId, log)` trong shared); hoàn tác trong 5 giây.
- Stats: recharts 3 biểu đồ từ `weekSeries`, bảng số đo tăng trưởng, ghi chú về dữ liệu.

- [ ] Thêm `canEditLog` và test vào shared. Build sạch. Commit.

### Task 10: Web — Cùng chăm

**Files:** `pages/Care.tsx`, `components/care/{DayStrip,ShiftSection,TaskRow,TaskForm,AssignShiftSheet}.tsx`

- Dải 7 ngày → các ca theo `SHIFT_ORDER`, mỗi ca có số việc. Thẻ tóm tắt ngày với số việc từng người.
- TaskForm: loại, giờ, người phụ trách, lặp lại hằng ngày (lưu thành `task_templates` + việc của hôm nay), ghi chú.
- "Giao cả ca": cập nhật `assignee_id` cho mọi việc của ca trong ngày đó.
- Bấm "Đã làm":
  - Với loại có ghi nhật ký, mở QuickLogSheet đã điền sẵn; lưu xong ghi `done_at`, `done_by`, `log_id`
  - Với loại khác, đánh dấu luôn
  - Bỏ đánh dấu được
- Ẩn các nút tạo/giao việc với caregiver.

- [ ] Build sạch. Commit.

### Task 11: Web — Tiêm chủng

**Files:** `pages/{Vaccines,VaccinePrint}.tsx`, `components/vaccine/{DoseRow,DoseSheet,CustomDoseSheet,ReactionSheet,RedFlags}.tsx`

- Danh sách nhóm theo mốc tuổi, kèm badge trạng thái màu. Bộ lọc: Tất cả / Cần tiêm / Đã tiêm.
- DoseSheet (parent): ngày tiêm, vắc xin/hãng, số lô, nơi tiêm, ghi chú; "Bỏ qua" kèm lý do.
- CustomDoseSheet: thêm mũi dịch vụ.
- ReactionSheet: nhiệt độ, sưng/đỏ, quấy khóc, khác; lưu vào `reaction` của bản ghi.
- RedFlags: nội dung và nguồn lấy từ Task 2.
- Câu miễn trừ luôn hiển thị.
- VaccinePrint: bố cục A4, có tên bé, ngày sinh, bảng mũi; nút In.

- [ ] Build sạch. Commit.

### Task 12: Kiểm thử E2E, ảnh chụp, triển khai, tài liệu

**Files:** `tests/e2e/*`, `deploy/*`, `docs/*`, `README.md`

- [ ] `flows.cjs` (Playwright, iPhone 14):
  - A đăng ký → onboarding → tạo bé
  - A tạo link mời caregiver; B (context khác) chấp nhận
  - A ghi bú bình 120ml; trang của B hiện bản ghi trong ≤ 5 giây (SSE)
  - A tạo việc lặp lại 07:00 giao cho B; B bấm "Đã làm" → bản ghi xuất hiện trong lịch sử
  - B không thấy nút "Thêm việc"
  - A ghi mũi tiêm đã tiêm, thêm mũi dịch vụ, mở trang in
- [ ] `offline.cjs`: `context.setOffline(true)` → ghi 3 bản → badge "Chưa đồng bộ (3)" → online → badge mất, API có đúng 3 dòng.
- [ ] `screens.cjs`: chụp mọi màn hình ở chế độ sáng và đêm vào `mam-app/screenshots/`. Kiểm tra không có lỗi JS trên console.
- [ ] `deploy/`:
  - Dockerfile (build web và API; API phục vụ luôn web)
  - docker-compose (postgres, api, caddy)
  - `backup.sh` (pg_dump, giữ 14 bản)
  - `.env.example`
- [ ] Docs:
  - README (chạy dev, test)
  - `docs/DEPLOY.md`
  - `docs/CAI-DAT-DIEN-THOAI.md` (iPhone: Safari → Chia sẻ → Thêm vào MH chính; Android: Chrome → Cài đặt ứng dụng)
- [ ] Chạy toàn bộ: `npm test` (shared + api), `npm run typecheck`, `npm run build`, E2E. Commit và push.

## Ánh xạ spec → task
| Spec | Task |
|---|---|
| 3 Kiến trúc, offline, SSE, push | 1, 5, 6, 7 |
| 4 Dữ liệu | 3, 5 |
| 5 Quyền | 4, 5 (test), 8–11 (ẩn nút) |
| 6.1 Bắt đầu sử dụng / mời | 4, 8 |
| 6.2–6.4 Hôm nay / ghi / lịch sử / thống kê | 1, 9 |
| 6.5 Cùng chăm | 1, 5, 6, 10 |
| 6.6 Tiêm chủng | 1, 2, 6, 11 |
| 6.7 Thương hiệu | 7 |
| 7 Lỗi, xuất/xoá, sao lưu | 3, 5, 6, 12 |
| 8 Kiểm thử, 9 DoD | 1–6 (unit/API), 12 |
