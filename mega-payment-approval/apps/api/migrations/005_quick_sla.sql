-- Phase 5: duyệt nhanh qua email (liên kết một lần + PIN) và nhắc quá hạn tự động

-- Liên kết duyệt nhanh: chỉ lưu băm của token; mỗi (bước, người duyệt) một liên kết, hết hạn, dùng một lần
CREATE TABLE quick_tokens (
  id          SERIAL PRIMARY KEY,
  token_hash  TEXT NOT NULL UNIQUE,
  request_id  INT NOT NULL REFERENCES payment_requests(id) ON DELETE CASCADE,
  step_id     INT NOT NULL REFERENCES request_steps(id) ON DELETE CASCADE,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX quick_tokens_step ON quick_tokens (step_id) WHERE used_at IS NULL;

-- Cấu hình hệ thống do Admin chỉnh trong giao diện
CREATE TABLE app_settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  updated_by  INT REFERENCES users(id),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO app_settings (key, value) VALUES
  ('sla',   '{"enabled": true, "approvalHours": 24, "repeatHours": 24, "escalateHours": 72, "accountingHours": 48, "sendFrom": 8, "sendTo": 18, "sundays": false}'),
  ('quick', '{"enabled": true, "validHours": 48}');

ALTER TABLE request_steps
  ADD COLUMN last_reminded_at TIMESTAMPTZ,
  ADD COLUMN reminder_count   INT NOT NULL DEFAULT 0,
  ADD COLUMN escalated_at     TIMESTAMPTZ;
ALTER TABLE payment_requests
  ADD COLUMN acc_reminded_at     TIMESTAMPTZ,
  ADD COLUMN acc_reminder_count  INT NOT NULL DEFAULT 0;
