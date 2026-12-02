ALTER TABLE recurring ADD COLUMN template_document_id INTEGER REFERENCES documents(id);
CREATE INDEX reminder_due on documents(due,bid) WHERE kind='Invoice' AND archived=0 AND status IN ('issued','sent');
