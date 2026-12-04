DROP INDEX company_quotes_status;
CREATE INDEX company_quotes_status_created
  ON company_quotes(status,created_at DESC,id DESC);
