CREATE TABLE subscriptions (
  uid INTEGER PRIMARY KEY REFERENCES users(id), plan TEXT NOT NULL CHECK(plan IN ('elite','pro','starter','free')),
  interval TEXT NOT NULL CHECK(interval IN ('month','year')), starts TEXT NOT NULL, ends TEXT NOT NULL CHECK(ends>starts)
) STRICT;
CREATE TABLE credit_exports (
  id INTEGER PRIMARY KEY, uid INTEGER NOT NULL REFERENCES users(id), day TEXT NOT NULL, cycle TEXT NOT NULL,
  bucket TEXT NOT NULL CHECK(bucket IN ('daily','monthly')), purpose TEXT NOT NULL, created TEXT NOT NULL
) STRICT;
CREATE INDEX credit_by_user ON credit_exports(uid, bucket, cycle, day);
CREATE TABLE businesses (
  id INTEGER PRIMARY KEY, uid INTEGER NOT NULL REFERENCES users(id), name TEXT NOT NULL, details TEXT NOT NULL,
  next_invoice INTEGER NOT NULL DEFAULT 1, next_quote INTEGER NOT NULL DEFAULT 1, next_credit INTEGER NOT NULL DEFAULT 1
) STRICT;
CREATE INDEX businesses_owner ON businesses(uid,id);
CREATE TABLE customers (
  id INTEGER PRIMARY KEY, bid INTEGER NOT NULL REFERENCES businesses(id), name TEXT NOT NULL, email TEXT NOT NULL,
  details TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, UNIQUE(bid,id)
) STRICT;
CREATE INDEX customer_search ON customers(bid,archived,name COLLATE NOCASE);
CREATE UNIQUE INDEX customer_duplicate ON customers(bid,name COLLATE NOCASE,email COLLATE NOCASE) WHERE archived=0;
CREATE TABLE catalogue (
  id INTEGER PRIMARY KEY, bid INTEGER NOT NULL REFERENCES businesses(id), name TEXT NOT NULL,
  sku TEXT NOT NULL, details TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX catalogue_search ON catalogue(bid,archived,name COLLATE NOCASE);
CREATE TABLE documents (
  id INTEGER PRIMARY KEY, bid INTEGER NOT NULL REFERENCES businesses(id), customer_id INTEGER,
  kind TEXT NOT NULL CHECK(kind IN ('Invoice','Quote')), number TEXT, status TEXT NOT NULL,
  issued TEXT NOT NULL, due TEXT NOT NULL, currency TEXT NOT NULL,
  total INTEGER NOT NULL, vat INTEGER NOT NULL, snapshot TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
  source INTEGER UNIQUE REFERENCES documents(id), UNIQUE(bid,kind,number),
  FOREIGN KEY(bid,customer_id) REFERENCES customers(bid,id)
) STRICT;
CREATE INDEX document_activity ON documents(bid,kind,issued,id);
CREATE INDEX document_customer ON documents(bid,customer_id,issued);
CREATE TABLE document_versions (
  id INTEGER PRIMARY KEY, document_id INTEGER NOT NULL REFERENCES documents(id), at TEXT NOT NULL, snapshot TEXT NOT NULL
) STRICT;
CREATE INDEX version_document ON document_versions(document_id,id);
CREATE TABLE payments (
  id INTEGER PRIMARY KEY, document_id INTEGER NOT NULL REFERENCES documents(id), cents INTEGER NOT NULL CHECK(cents>0),
  paid_on TEXT NOT NULL, method TEXT NOT NULL, reference TEXT NOT NULL
) STRICT;
CREATE INDEX payments_document ON payments(document_id,paid_on);
CREATE TABLE reversals (
  payment_id INTEGER PRIMARY KEY REFERENCES payments(id), reversed_on TEXT NOT NULL, reason TEXT NOT NULL
) STRICT;
CREATE TABLE credit_notes (
  id INTEGER PRIMARY KEY, document_id INTEGER NOT NULL REFERENCES documents(id), bid INTEGER NOT NULL REFERENCES businesses(id),
  number TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents>0), vat INTEGER NOT NULL CHECK(vat>=0 AND vat<=cents),
  issued TEXT NOT NULL, reason TEXT NOT NULL, UNIQUE(bid,number)
) STRICT;
CREATE INDEX notes_document ON credit_notes(document_id,issued);
CREATE TABLE recurring (
  id INTEGER PRIMARY KEY, bid INTEGER NOT NULL REFERENCES businesses(id), customer_id INTEGER NOT NULL,
  next_date TEXT NOT NULL, end_date TEXT NOT NULL, frequency TEXT NOT NULL, interval_count INTEGER NOT NULL,
  anchor INTEGER NOT NULL, status TEXT NOT NULL, template TEXT NOT NULL, auto_email INTEGER NOT NULL, payment_days INTEGER NOT NULL,
  FOREIGN KEY(bid,customer_id) REFERENCES customers(bid,id)
) STRICT;
CREATE INDEX recurring_queue ON recurring(status,next_date,id);
CREATE INDEX recurring_business ON recurring(bid,status);
CREATE TABLE job_runs (
  schedule_id INTEGER NOT NULL REFERENCES recurring(id), occurrence TEXT NOT NULL, status TEXT NOT NULL,
  document_id INTEGER REFERENCES documents(id), message TEXT NOT NULL, at TEXT NOT NULL,
  PRIMARY KEY(schedule_id,occurrence)
) STRICT;
CREATE TABLE reminder_settings (
  bid INTEGER PRIMARY KEY REFERENCES businesses(id), offsets TEXT NOT NULL, template TEXT NOT NULL, enabled INTEGER NOT NULL
) STRICT;
CREATE TABLE email_jobs (
  id INTEGER PRIMARY KEY, document_id INTEGER NOT NULL REFERENCES documents(id), job_key TEXT UNIQUE NOT NULL,
  kind TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL, updated TEXT NOT NULL
) STRICT;
CREATE INDEX email_queue ON email_jobs(status,id);
CREATE TABLE invoice_links (
  token_hash TEXT PRIMARY KEY, document_id INTEGER NOT NULL REFERENCES documents(id), expires TEXT NOT NULL
) STRICT;
CREATE INDEX invoice_link_expiry ON invoice_links(expires);
CREATE TABLE audit_events (
  id INTEGER PRIMARY KEY, bid INTEGER NOT NULL REFERENCES businesses(id), action TEXT NOT NULL, record_id INTEGER, at TEXT NOT NULL
) STRICT;
CREATE INDEX audit_business ON audit_events(bid,id);
CREATE TABLE privacy_requests (
  id INTEGER PRIMARY KEY, uid INTEGER NOT NULL REFERENCES users(id), action TEXT NOT NULL, at TEXT NOT NULL,
  detail TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
) STRICT;
