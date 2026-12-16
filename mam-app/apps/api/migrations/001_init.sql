CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE families (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE family_members (
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('parent','caregiver')),
  nickname TEXT,
  color TEXT NOT NULL DEFAULT '#4E8B57',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (family_id, user_id)
);
CREATE INDEX family_members_user ON family_members(user_id);

CREATE TABLE invites (
  token_hash TEXT PRIMARY KEY,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('parent','caregiver')),
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by INT REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE children (
  id UUID PRIMARY KEY,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  birth_date DATE NOT NULL,
  sex TEXT CHECK (sex IN ('male','female')),
  birth_weight_g INT,
  color TEXT NOT NULL DEFAULT '#4E8B57',
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX children_sync ON children(family_id, updated_at);

CREATE TABLE care_logs (
  id UUID PRIMARY KEY,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  data JSONB NOT NULL DEFAULT '{}',
  note TEXT,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX care_logs_sync ON care_logs(family_id, updated_at);
CREATE INDEX care_logs_child_time ON care_logs(child_id, started_at);

CREATE TABLE task_templates (
  id UUID PRIMARY KEY,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  time_of_day TEXT NOT NULL,
  assignee_id INT REFERENCES users(id) ON DELETE SET NULL,
  repeat TEXT NOT NULL CHECK (repeat IN ('daily','none')),
  active BOOLEAN NOT NULL DEFAULT true,
  start_date DATE NOT NULL,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX task_templates_sync ON task_templates(family_id, updated_at);

CREATE TABLE care_tasks (
  id UUID PRIMARY KEY,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  time TEXT NOT NULL,
  shift TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  assignee_id INT REFERENCES users(id) ON DELETE SET NULL,
  template_id UUID REFERENCES task_templates(id) ON DELETE SET NULL,
  done_at TIMESTAMPTZ,
  done_by INT REFERENCES users(id) ON DELETE SET NULL,
  log_id UUID,
  note TEXT,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX care_tasks_sync ON care_tasks(family_id, updated_at);
CREATE INDEX care_tasks_due ON care_tasks(date, time) WHERE done_at IS NULL AND deleted_at IS NULL;

CREATE TABLE child_vaccinations (
  id UUID PRIMARY KEY,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  schedule_code TEXT,
  name TEXT,
  due_date DATE,
  status TEXT NOT NULL CHECK (status IN ('planned','done','skipped')),
  given_at DATE,
  vaccine_brand TEXT,
  lot_no TEXT,
  place TEXT,
  reaction JSONB,
  note TEXT,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX child_vaccinations_sync ON child_vaccinations(family_id, updated_at);
CREATE UNIQUE INDEX child_vaccinations_code ON child_vaccinations(child_id, schedule_code) WHERE schedule_code IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE user_settings (
  user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  push_tasks BOOLEAN NOT NULL DEFAULT true,
  push_vaccines BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE push_subscriptions (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications_sent (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, ref)
);
