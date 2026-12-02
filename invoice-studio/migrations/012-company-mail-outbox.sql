ALTER TABLE company_notification_outbox RENAME TO company_notification_outbox_v1;
CREATE TABLE company_notification_outbox (
  id INTEGER PRIMARY KEY,
  enquiry_id INTEGER NOT NULL REFERENCES company_enquiries(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('staff_enquiry_alert')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','sent','failed','uncertain')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
  last_error_category TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(enquiry_id, kind)
);
INSERT INTO company_notification_outbox(id,enquiry_id,kind,status,created_at,updated_at)
SELECT id,enquiry_id,kind,status,created_at,created_at FROM company_notification_outbox_v1;
DROP TABLE company_notification_outbox_v1;
CREATE INDEX company_notification_outbox_pending ON company_notification_outbox(status,id);
