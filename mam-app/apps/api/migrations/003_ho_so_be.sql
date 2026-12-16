-- Hồ sơ bé: nhóm máu, chiều dài lúc sinh, dị ứng (đều không bắt buộc)
ALTER TABLE children
  ADD COLUMN IF NOT EXISTS blood_type TEXT CHECK (blood_type IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  ADD COLUMN IF NOT EXISTS birth_length_mm INT CHECK (birth_length_mm BETWEEN 200 AND 650),
  ADD COLUMN IF NOT EXISTS allergies TEXT CHECK (char_length(allergies) <= 300);
