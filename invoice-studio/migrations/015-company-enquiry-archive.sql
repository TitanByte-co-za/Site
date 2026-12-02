ALTER TABLE company_enquiries ADD COLUMN archived_at TEXT;
CREATE INDEX company_enquiries_archive_status ON company_enquiries(archived_at,status,created_at DESC);
