-- Phase 3: ngân sách (theo công ty × phòng ban × hạng mục × tháng), cờ vượt ngân sách

CREATE TABLE budgets (
  id               SERIAL PRIMARY KEY,
  company_id       INT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  department_id    INT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  category_id      INT NOT NULL REFERENCES expense_categories(id) ON DELETE CASCADE,
  year             INT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  month            INT NOT NULL CHECK (month BETWEEN 1 AND 12),
  amount           NUMERIC(18,0) NOT NULL CHECK (amount >= 0),
  block_on_exceed  BOOLEAN NOT NULL DEFAULT FALSE,   -- TRUE: chặn gửi phiếu khi vượt; FALSE: chỉ cảnh báo
  note             TEXT,
  updated_by       INT REFERENCES users(id),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, department_id, category_id, year, month)
);
CREATE INDEX budgets_lookup ON budgets (company_id, year, month);

-- Phiếu đã gửi ở trạng thái vượt ngân sách (không chặn) được gắn cờ để người duyệt thấy
ALTER TABLE payment_requests
  ADD COLUMN over_budget  BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN budget_note  JSONB;

CREATE INDEX request_lines_category ON request_lines (category_id);
CREATE INDEX payment_requests_submitted ON payment_requests (company_id, submitted_at);
