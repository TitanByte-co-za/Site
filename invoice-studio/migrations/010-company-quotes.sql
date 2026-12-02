CREATE TABLE company_quotes (
  id INTEGER PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES company_customers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','review')),
  currency TEXT,
  vat_rate_bps INTEGER CHECK(vat_rate_bps IS NULL OR (vat_rate_bps>=0 AND vat_rate_bps<=10000)),
  subtotal_cents INTEGER,
  vat_cents INTEGER,
  total_cents INTEGER,
  expires_on TEXT,
  terms_version TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX company_quotes_customer ON company_quotes(customer_id,created_at DESC);
CREATE INDEX company_quotes_expiry ON company_quotes(expires_at);
CREATE TABLE company_quote_lines (
  id INTEGER PRIMARY KEY,
  quote_id INTEGER NOT NULL REFERENCES company_quotes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  quantity_milli INTEGER NOT NULL CHECK(quantity_milli>0),
  unit_price_cents INTEGER CHECK(unit_price_cents IS NULL OR unit_price_cents>=0),
  UNIQUE(quote_id,position)
);
CREATE TABLE company_quote_versions (
  id INTEGER PRIMARY KEY,
  quote_id INTEGER NOT NULL REFERENCES company_quotes(id) ON DELETE CASCADE,
  author_uid INTEGER REFERENCES users(id) ON DELETE SET NULL,
  snapshot TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX company_quote_versions_quote ON company_quote_versions(quote_id,id);
