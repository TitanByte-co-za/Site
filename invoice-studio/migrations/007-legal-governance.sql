CREATE TABLE legal_documents (
  checksum TEXT PRIMARY KEY,
  html TEXT NOT NULL
);

CREATE TABLE legal_acceptances (
  id TEXT PRIMARY KEY,
  uid INTEGER NOT NULL REFERENCES users(id),
  document_id TEXT NOT NULL,
  document_version TEXT NOT NULL,
  accepted_at TEXT NOT NULL,
  transaction_ref TEXT NOT NULL DEFAULT '',
  acceptance_method TEXT NOT NULL,
  document_sha256 TEXT NOT NULL REFERENCES legal_documents(checksum),
  UNIQUE(uid, document_id, document_version, transaction_ref)
);

CREATE TABLE privacy_request_events (
  id INTEGER PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES privacy_requests(id),
  recorded_at TEXT NOT NULL,
  stage TEXT NOT NULL,
  case_reference TEXT,
  due_on TEXT,
  outcome TEXT
);
