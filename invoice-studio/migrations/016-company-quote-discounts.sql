ALTER TABLE company_quotes ADD COLUMN discount_cents INTEGER
  CHECK(discount_cents IS NULL OR discount_cents BETWEEN 0 AND 9007199254740991);
