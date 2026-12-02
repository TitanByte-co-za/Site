CREATE TABLE company_customers (
  id INTEGER PRIMARY KEY,
  source_enquiry_id INTEGER NOT NULL UNIQUE REFERENCES company_enquiries(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  business TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'prospect' CHECK(status IN ('prospect','active','inactive')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX company_customers_name ON company_customers(name COLLATE NOCASE);
CREATE INDEX company_customers_expiry ON company_customers(expires_at);
CREATE TABLE company_customer_notes (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES company_customers(id) ON DELETE CASCADE,
  author_uid INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX company_customer_notes_customer ON company_customer_notes(customer_id,created_at);
