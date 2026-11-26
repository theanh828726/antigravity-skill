-- Phase 4: chỉ mục cho các truy vấn dashboard / hộp duyệt / báo cáo khi dữ liệu lớn (hàng chục nghìn phiếu)
CREATE INDEX IF NOT EXISTS request_steps_request_round ON request_steps (request_id, round, step_no);
CREATE INDEX IF NOT EXISTS request_steps_acted_by ON request_steps (acted_by) WHERE acted_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS payment_requests_dept_month ON payment_requests (company_id, department_id, submitted_at) WHERE status IN ('pending','approved','paid');
CREATE INDEX IF NOT EXISTS payment_requests_pending ON payment_requests (company_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS payment_requests_approved ON payment_requests (company_id, approved_at) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS request_events_actor ON request_events (actor_id);
CREATE INDEX IF NOT EXISTS email_logs_created ON email_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_created ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS delegations_active ON delegations (delegator_id, delegate_id) WHERE active;
CREATE INDEX IF NOT EXISTS user_companies_company_role ON user_companies (company_id, role);
