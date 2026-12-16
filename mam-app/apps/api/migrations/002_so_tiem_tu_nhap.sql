-- Tiêm chủng chuyển sang sổ tiêm do bố mẹ tự nhập: bỏ mã lịch TCMR tự sinh
UPDATE child_vaccinations SET name = schedule_code, updated_at = now() WHERE name IS NULL;
-- bản ghi chỉ để chỉnh lịch tự sinh (không có ngày) không còn ý nghĩa
UPDATE child_vaccinations SET deleted_at = now(), updated_at = now()
 WHERE due_date IS NULL AND given_at IS NULL AND deleted_at IS NULL;
DROP INDEX IF EXISTS child_vaccinations_code;
ALTER TABLE child_vaccinations DROP COLUMN schedule_code;
ALTER TABLE child_vaccinations ALTER COLUMN name SET NOT NULL;
