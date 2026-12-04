CREATE TABLE company_customer_contacts (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES company_customers(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 100),
  contact_title TEXT NOT NULL DEFAULT '' CHECK(length(contact_title) <= 100),
  email TEXT NOT NULL DEFAULT '' CHECK(length(email) <= 254),
  phone TEXT NOT NULL DEFAULT '' CHECK(length(phone) <= 32),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK(email <> '' OR phone <> '')
);
CREATE INDEX company_customer_contacts_customer
  ON company_customer_contacts(customer_id,created_at DESC,id DESC);
