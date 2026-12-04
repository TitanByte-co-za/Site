CREATE TABLE company_customer_communications (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES company_customers(id) ON DELETE CASCADE,
  author_uid INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  channel TEXT NOT NULL CHECK(channel IN ('email','phone','meeting','other')),
  direction TEXT NOT NULL CHECK(direction IN ('inbound','outbound','internal')),
  summary TEXT NOT NULL CHECK(length(summary) BETWEEN 2 AND 1000),
  created_at TEXT NOT NULL
);
CREATE INDEX company_customer_communications_customer
  ON company_customer_communications(customer_id,created_at DESC,id DESC);
