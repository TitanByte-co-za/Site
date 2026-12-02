CREATE TABLE company_roles (
  uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('super_admin','admin','project_manager','sales','technical','management_readonly')),
  created_at TEXT NOT NULL
);
CREATE TABLE company_enquiries (
  id INTEGER PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  service TEXT NOT NULL,
  goal TEXT NOT NULL,
  business TEXT NOT NULL DEFAULT '',
  budget TEXT NOT NULL DEFAULT '',
  requirements TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','in_progress','waiting','converted','closed')),
  assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
  privacy_notice_version TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX company_enquiries_status_created ON company_enquiries(status, created_at DESC);
CREATE INDEX company_enquiries_expiry ON company_enquiries(expires_at);
CREATE INDEX company_enquiries_assignee ON company_enquiries(assigned_to, status);
CREATE TABLE company_enquiry_notes (
  id INTEGER PRIMARY KEY,
  enquiry_id INTEGER NOT NULL REFERENCES company_enquiries(id) ON DELETE CASCADE,
  author_uid INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX company_enquiry_notes_enquiry ON company_enquiry_notes(enquiry_id, created_at);
CREATE TABLE company_notification_outbox (
  id INTEGER PRIMARY KEY,
  enquiry_id INTEGER NOT NULL REFERENCES company_enquiries(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('staff_enquiry_alert')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed')),
  created_at TEXT NOT NULL,
  UNIQUE(enquiry_id, kind)
);
CREATE TABLE company_audit_log (
  id INTEGER PRIMARY KEY,
  actor_uid INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
