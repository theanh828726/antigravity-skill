-- Phase 2: song ngữ, workflow duyệt theo chức danh, ủy quyền, email, kế toán

-- ===== Song ngữ cho danh mục (name = English mặc định, name_vi = Tiếng Việt) =====
ALTER TABLE companies          ADD COLUMN name_vi TEXT;
ALTER TABLE departments        ADD COLUMN name_vi TEXT;
ALTER TABLE positions          ADD COLUMN name_vi TEXT;
ALTER TABLE expense_categories ADD COLUMN name_vi TEXT;
ALTER TABLE form_templates     ADD COLUMN name_vi TEXT, ADD COLUMN description_vi TEXT;
ALTER TABLE users              ADD COLUMN lang TEXT NOT NULL DEFAULT 'en' CHECK (lang IN ('en','vi'));

-- ===== Luồng duyệt theo chức danh của người đề nghị (tối đa 3 cấp) =====
-- approver_type: dept_head | branch_director | chief_accountant | finance_director | ceo
CREATE TABLE approval_chain_steps (
  id             SERIAL PRIMARY KEY,
  position_id    INT NOT NULL REFERENCES positions(id) ON DELETE CASCADE,
  step_no        INT NOT NULL CHECK (step_no BETWEEN 1 AND 3),
  approver_type  TEXT NOT NULL CHECK (approver_type IN ('dept_head','branch_director','chief_accountant','finance_director','ceo')),
  UNIQUE (position_id, step_no)
);

-- Ảnh chụp luồng duyệt tại thời điểm gửi (mỗi lần gửi = 1 round)
-- status: waiting | pending | approved | returned | rejected | skipped
CREATE TABLE request_steps (
  id                    SERIAL PRIMARY KEY,
  request_id            INT NOT NULL REFERENCES payment_requests(id) ON DELETE CASCADE,
  round                 INT NOT NULL,
  step_no               INT NOT NULL,
  approver_type         TEXT NOT NULL,
  status                TEXT NOT NULL DEFAULT 'waiting',
  acted_by              INT REFERENCES users(id),
  on_behalf_of          INT REFERENCES users(id),
  acted_at              TIMESTAMPTZ,
  note                  TEXT,
  activated_at          TIMESTAMPTZ,
  UNIQUE (request_id, round, step_no)
);
CREATE INDEX request_steps_pending ON request_steps (status) WHERE status = 'pending';

-- ===== Ủy quyền duyệt =====
CREATE TABLE delegations (
  id            SERIAL PRIMARY KEY,
  delegator_id  INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delegate_id   INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_date     DATE NOT NULL,
  to_date       DATE NOT NULL,
  note          TEXT,
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (delegator_id <> delegate_id),
  CHECK (to_date >= from_date)
);

-- ===== Email =====
CREATE TABLE email_templates (
  code         TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  subject_en   TEXT NOT NULL,
  body_en      TEXT NOT NULL,
  subject_vi   TEXT NOT NULL,
  body_vi      TEXT NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- status: queued | sent | failed | logged (chưa cấu hình SMTP: chỉ lưu nội dung)
CREATE TABLE email_logs (
  id             BIGSERIAL PRIMARY KEY,
  request_id     INT REFERENCES payment_requests(id) ON DELETE SET NULL,
  user_id        INT REFERENCES users(id) ON DELETE SET NULL,
  to_email       TEXT NOT NULL,
  lang           TEXT NOT NULL,
  template_code  TEXT NOT NULL,
  subject        TEXT NOT NULL,
  body           TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'queued',
  attempts       INT NOT NULL DEFAULT 0,
  error          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at        TIMESTAMPTZ
);
CREATE INDEX email_logs_queue ON email_logs (status, created_at) WHERE status = 'queued';

-- ===== Kế toán xử lý =====
ALTER TABLE payment_requests
  ADD COLUMN approved_at TIMESTAMPTZ,
  ADD COLUMN paid_at     TIMESTAMPTZ,
  ADD COLUMN paid_by     INT REFERENCES users(id),
  ADD COLUMN voucher_no  TEXT,
  ADD COLUMN pay_note    TEXT;
CREATE INDEX payment_requests_accounting ON payment_requests (company_id, status, accountant_id);
