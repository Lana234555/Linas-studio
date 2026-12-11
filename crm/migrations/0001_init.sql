-- Lina's Studio CRM — first database schema.
-- All times are ISO-8601 UTC strings (e.g. 2026-12-08T10:00:00.000Z).

CREATE TABLE users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  email       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name        TEXT NOT NULL DEFAULT '',
  role        TEXT NOT NULL DEFAULT 'manager' CHECK (role IN ('admin','manager','teacher')),
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Halls (rooms) of the studio. equipment = subjects that can be taught there.
CREATE TABLE halls (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  sqm         INTEGER,
  capacity    INTEGER,
  equipment   TEXT NOT NULL DEFAULT 'vocal',
  features    TEXT,
  price_hour  INTEGER,
  color       TEXT,
  sort        INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1
);

-- Teachers. subjects = comma list (vocal, piano, drums, guitar).
CREATE TABLE teachers (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  subjects    TEXT NOT NULL,
  online      INTEGER NOT NULL DEFAULT 1,
  offline     INTEGER NOT NULL DEFAULT 1,
  email       TEXT,
  phone       TEXT,
  color       TEXT,
  photo       TEXT,
  work_hours  TEXT,                    -- JSON {"1":"10:00-21:00",…}; 0 = Sunday; "" = day off
  sort        INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE clients (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  phone       TEXT,
  email       TEXT,
  telegram    TEXT,
  telegram_id TEXT,
  instagram   TEXT,
  instagram_id TEXT,
  birthday    TEXT,
  tags        TEXT,
  language    TEXT DEFAULT 'ru',
  last_message_at TEXT,
  unread      INTEGER NOT NULL DEFAULT 0,
  source      TEXT,
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_clients_phone ON clients(phone);
CREATE INDEX idx_clients_email ON clients(email);
CREATE UNIQUE INDEX idx_clients_tg ON clients(telegram_id) WHERE telegram_id IS NOT NULL;
CREATE UNIQUE INDEX idx_clients_ig ON clients(instagram_id) WHERE instagram_id IS NOT NULL;

-- Leads = incoming requests (site form, Instagram, Telegram, phone…)
CREATE TABLE leads (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id       INTEGER REFERENCES clients(id),
  name            TEXT NOT NULL,
  phone           TEXT,
  email           TEXT,
  contact_pref    TEXT,
  subject         TEXT,
  format_pref     TEXT,
  message         TEXT,
  source          TEXT NOT NULL DEFAULT 'manual',
  status          TEXT NOT NULL DEFAULT 'new'
                  CHECK (status IN ('new','in_progress','trial','won','lost')),
  assigned_to     TEXT,
  next_action_at  TEXT,
  lost_reason     TEXT,
  ip_hash         TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_leads_status ON leads(status, created_at);
CREATE INDEX idx_leads_ip ON leads(ip_hash, created_at);

-- Conversation history with a lead / client (any channel)
CREATE TABLE messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id      INTEGER REFERENCES leads(id),
  client_id    INTEGER REFERENCES clients(id),
  direction    TEXT NOT NULL CHECK (direction IN ('in','out','note','draft')),
  channel      TEXT NOT NULL DEFAULT 'note',
  body         TEXT NOT NULL,
  status       TEXT,
  external_id  TEXT,
  ai           INTEGER NOT NULL DEFAULT 0,
  author_email TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_messages_lead ON messages(lead_id, created_at);
CREATE INDEX idx_messages_client ON messages(client_id, created_at);

-- Regular students: same weekday and time every week
CREATE TABLE series (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id   INTEGER NOT NULL REFERENCES clients(id),
  teacher_id  INTEGER REFERENCES teachers(id),
  hall_id     INTEGER REFERENCES halls(id),
  kind        TEXT NOT NULL DEFAULT 'lesson',
  subject     TEXT,
  format      TEXT NOT NULL DEFAULT 'offline',
  weekday     INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),  -- 0 = Sunday (local time)
  start_time  TEXT NOT NULL,           -- 'HH:MM' local time
  duration    INTEGER NOT NULL DEFAULT 60,
  starts_on   TEXT NOT NULL,           -- 'YYYY-MM-DD'
  ends_on     TEXT,
  price       INTEGER,
  active      INTEGER NOT NULL DEFAULT 1,
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Bookings: lessons, trial lessons (teacher, offline in a hall or online) and hall rentals
CREATE TABLE events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL DEFAULT '',
  kind        TEXT NOT NULL DEFAULT 'lesson' CHECK (kind IN ('lesson','trial','hall','block')),
  teacher_id  INTEGER REFERENCES teachers(id),
  hall_id     INTEGER REFERENCES halls(id),
  subject     TEXT,
  format      TEXT NOT NULL DEFAULT 'offline' CHECK (format IN ('offline','online')),
  price       INTEGER,
  starts_at   TEXT NOT NULL,
  ends_at     TEXT NOT NULL,
  client_id   INTEGER REFERENCES clients(id),
  lead_id     INTEGER REFERENCES leads(id),
  notes       TEXT,
  status      TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('pending','scheduled','done','cancelled')),
  series_id   INTEGER REFERENCES series(id),
  source      TEXT,
  external_id TEXT,                    -- e.g. row key in the Google Sheet
  public_token TEXT,                   -- for the client's calendar file link
  cancelled_at TEXT,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_events_time ON events(starts_at);
CREATE INDEX idx_events_status ON events(status, starts_at);
CREATE UNIQUE INDEX idx_events_external ON events(external_id) WHERE external_id IS NOT NULL;
CREATE INDEX idx_events_teacher ON events(teacher_id, starts_at);
CREATE INDEX idx_events_hall ON events(hall_id, starts_at);
CREATE UNIQUE INDEX idx_events_series ON events(series_id, starts_at) WHERE series_id IS NOT NULL;

-- Reminders / tasks for staff
CREATE TABLE reminders (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  due_at      TEXT NOT NULL,
  lead_id     INTEGER REFERENCES leads(id),
  client_id   INTEGER REFERENCES clients(id),
  event_id    INTEGER REFERENCES events(id),
  assigned_to TEXT,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done')),
  auto_key    TEXT UNIQUE,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  done_at     TEXT
);
CREATE INDEX idx_reminders_due ON reminders(status, due_at);

-- Message templates for automatic messages
CREATE TABLE templates (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  key      TEXT NOT NULL UNIQUE,
  name     TEXT NOT NULL,
  channel  TEXT NOT NULL DEFAULT 'any',
  body     TEXT NOT NULL,
  active   INTEGER NOT NULL DEFAULT 1
);

-- Automatic messages waiting to be sent (Telegram / e-mail / SMS later)
CREATE TABLE outbox (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  channel       TEXT NOT NULL,
  to_address    TEXT,
  client_id     INTEGER REFERENCES clients(id),
  lead_id       INTEGER REFERENCES leads(id),
  event_id      INTEGER REFERENCES events(id),
  template_key  TEXT,
  body          TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed','skipped','manual')),
  send_after    TEXT NOT NULL,
  attempts      INTEGER NOT NULL DEFAULT 0,
  broadcast_id  INTEGER,
  message_id    INTEGER,
  error         TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  sent_at       TEXT,
  UNIQUE (event_id, template_key)
);
CREATE INDEX idx_outbox_status ON outbox(status, send_after);

-- Mass messages (розсилки)
CREATE TABLE broadcasts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  audience    TEXT NOT NULL,           -- JSON filter
  recipients  INTEGER NOT NULL DEFAULT 0,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Key/value settings (Google Sheet id, last sync time, …)
CREATE TABLE settings (
  key    TEXT PRIMARY KEY,
  value  TEXT
);

-- Documents (files will live in Cloudflare R2; here only the card)
CREATE TABLE documents (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  kind        TEXT,
  client_id   INTEGER REFERENCES clients(id),
  lead_id     INTEGER REFERENCES leads(id),
  r2_key      TEXT,
  url         TEXT,
  notes       TEXT,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Who did what (audit log)
CREATE TABLE activity (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor      TEXT,
  action     TEXT NOT NULL,
  entity     TEXT,
  entity_id  INTEGER,
  details    TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_activity_time ON activity(created_at);

INSERT INTO templates (key, name, channel, body) VALUES
  ('lesson_reminder', 'Нагадування про заняття (за 24 год)', 'any',
   'Здравствуйте, {name}! Напоминаем о занятии: {title} — {date} в {time}, {place}. Преподаватель: {teacher}. До встречи в Lina''s Music Studio! Если планы изменились, пожалуйста, напишите нам.'),
  ('new_lead_ack', 'Відповідь на нову заявку', 'any',
   'Здравствуйте, {name}! Спасибо за заявку в Lina''s Music Studio. Мы свяжемся с вами в ближайшее время.'),
  ('booking_received', 'Клієнт сам записався (чекає підтвердження)', 'any',
   'Здравствуйте, {name}! Мы получили вашу запись: {title} — {date} в {time}, {place}. Администратор скоро подтвердит её.'),
  ('booking_confirmed', 'Запис підтверджено', 'any',
   'Готово, {name}! Ваша запись подтверждена: {title} — {date} в {time}, {place}. Преподаватель: {teacher}. Добавить в календарь: {calendar}'),
  ('hot_window', 'Гаряче вікно (оголошення)', 'any',
   '🔥 Освободилось место: {subject} с преподавателем {teacher}, {date} в {time} ({place}). Напишите нам, чтобы записаться!');

INSERT INTO settings (key, value) VALUES
  ('reminder_hours', '24'),
  ('booking_days_ahead', '21'),
  ('booking_min_lead_minutes', '120'),
  ('series_weeks_ahead', '8'),
  ('sheet_id', ''),
  ('sheet_export_tab', 'CRM Розклад'),
  ('sheet_import_tab', 'Записи з таблиці');

INSERT INTO halls (name, sqm, capacity, equipment, features, price_hour, color, sort) VALUES
  ('Jazz',    20, 6,  'vocal,piano,guitar',       'Колонка, мікрофон, фортепіано Roland, планшет з мінусами, Wi-Fi', 70, '#00c4b3', 1),
  ('Blues',   10, 3,  'vocal,guitar',             'Акустична обробка, звукоізоляція, запис голосу',               70, '#5b8def', 2),
  ('Country', 20, 8,  'vocal,piano,guitar',       'Фортепіано, групові заняття, вокал',                           70, '#d4a017', 3),
  ('Rock',    30, 15, 'vocal,piano,drums,guitar', 'Електронні барабани, фортепіано, світло, до 15 осіб',          70, '#e5534b', 4);

INSERT INTO teachers (name, subjects, color, photo, sort) VALUES
  ('Лина Поверга',     'vocal',             '#d4a017', 'photo/teachers/lina.jpg',     1),
  ('Катерина Корниюк', 'vocal,piano',       '#a970ff', 'photo/teachers/kateryna.jpg', 2),
  ('Елена Люшневская', 'vocal,piano,drums', '#ff7aa8', 'photo/teachers/ilona.jpg',    3),
  ('Сергей Панасенко', 'guitar',            '#4fc3f7', 'photo/teachers/sergey.jpg',   4);
