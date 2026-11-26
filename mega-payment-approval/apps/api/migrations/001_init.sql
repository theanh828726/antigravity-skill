-- MEGA Payment Approval - Phase 1 schema

CREATE TABLE companies (
  id          SERIAL PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  address     TEXT,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE departments (
  id          SERIAL PRIMARY KEY,
  company_id  INT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code        TEXT NOT NULL,
  name        TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (company_id, code)
);

-- Chức danh: cấp duyệt sẽ suy ra từ chức danh (Phase 2)
CREATE TABLE positions (
  id          SERIAL PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  level       INT  NOT NULL DEFAULT 1,
  active      BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE users (
  id                SERIAL PRIMARY KEY,
  email             TEXT NOT NULL UNIQUE,
  full_name         TEXT NOT NULL,
  password_hash     TEXT NOT NULL,
  pin_hash          TEXT,
  pin_failed        INT NOT NULL DEFAULT 0,
  pin_locked_until  TIMESTAMPTZ,
  position_id       INT REFERENCES positions(id),
  department_id     INT REFERENCES departments(id),
  home_company_id   INT REFERENCES companies(id),
  is_admin          BOOLEAN NOT NULL DEFAULT FALSE,
  active            BOOLEAN NOT NULL DEFAULT TRUE,
  must_change_pw    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Vai trò theo từng công ty
-- requester | approver | accountant | chief_accountant | finance_director | ceo
CREATE TABLE user_companies (
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id  INT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  role        TEXT NOT NULL,
  PRIMARY KEY (user_id, company_id, role)
);

CREATE TABLE expense_categories (
  id          SERIAL PRIMARY KEY,
  company_id  INT REFERENCES companies(id) ON DELETE CASCADE, -- NULL = dùng chung
  code        TEXT NOT NULL,
  name        TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE UNIQUE INDEX expense_categories_uq ON expense_categories (COALESCE(company_id, 0), code);

CREATE TABLE form_templates (
  id                  SERIAL PRIMARY KEY,
  company_id          INT REFERENCES companies(id) ON DELETE CASCADE, -- NULL = dùng chung
  code                TEXT NOT NULL UNIQUE,
  name                TEXT NOT NULL,
  description         TEXT,
  fields              JSONB NOT NULL DEFAULT '[]'::jsonb,
  require_attachment  BOOLEAN NOT NULL DEFAULT FALSE,
  active              BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE code_counters (
  company_id  INT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  year        INT NOT NULL,
  seq         INT NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, year)
);

-- draft | pending | returned | rejected | approved | paid | cancelled
-- returned & rejected đều cho phép người đề nghị chỉnh sửa và gửi lại
CREATE TABLE payment_requests (
  id                     SERIAL PRIMARY KEY,
  code                   TEXT UNIQUE,
  company_id             INT NOT NULL REFERENCES companies(id),
  template_id            INT REFERENCES form_templates(id),
  requester_id           INT NOT NULL REFERENCES users(id),
  department_id          INT REFERENCES departments(id),
  title                  TEXT NOT NULL,
  payee_name             TEXT,
  payee_bank             TEXT,
  payee_account          TEXT,
  description            TEXT,
  due_date               DATE,
  form_data              JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_amount           NUMERIC(18,0) NOT NULL DEFAULT 0,
  currency               TEXT NOT NULL DEFAULT 'VND',
  status                 TEXT NOT NULL DEFAULT 'draft',
  current_step           INT NOT NULL DEFAULT 0,
  round                  INT NOT NULL DEFAULT 1,
  accountant_id          INT REFERENCES users(id),
  accountant_preferred   BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at           TIMESTAMPTZ,
  completed_at           TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX payment_requests_company_status ON payment_requests (company_id, status);
CREATE INDEX payment_requests_requester ON payment_requests (requester_id);

CREATE TABLE request_lines (
  id           SERIAL PRIMARY KEY,
  request_id   INT NOT NULL REFERENCES payment_requests(id) ON DELETE CASCADE,
  category_id  INT REFERENCES expense_categories(id),
  description  TEXT NOT NULL,
  amount       NUMERIC(18,0) NOT NULL DEFAULT 0,
  vat_rate     NUMERIC(5,2) NOT NULL DEFAULT 0,
  sort         INT NOT NULL DEFAULT 0
);
CREATE INDEX request_lines_request ON request_lines (request_id);

CREATE TABLE attachments (
  id           SERIAL PRIMARY KEY,
  request_id   INT NOT NULL REFERENCES payment_requests(id) ON DELETE CASCADE,
  filename     TEXT NOT NULL,
  stored_name  TEXT NOT NULL,
  mime         TEXT,
  size         INT NOT NULL DEFAULT 0,
  uploaded_by  INT REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Lịch sử xử lý: nền tảng cho timeline workflow và thống kê thời gian xử lý
CREATE TABLE request_events (
  id           SERIAL PRIMARY KEY,
  request_id   INT NOT NULL REFERENCES payment_requests(id) ON DELETE CASCADE,
  actor_id     INT REFERENCES users(id),
  action       TEXT NOT NULL,   -- created|updated|submitted|resubmitted|approved|returned|rejected|cancelled|assigned|paid
  from_status  TEXT,
  to_status    TEXT,
  step         INT,
  round        INT,
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX request_events_request ON request_events (request_id, created_at);

CREATE TABLE audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INT REFERENCES users(id),
  action      TEXT NOT NULL,
  entity      TEXT,
  entity_id   TEXT,
  detail      JSONB,
  ip          TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
