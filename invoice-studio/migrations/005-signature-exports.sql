CREATE TABLE IF NOT EXISTS signature_claims (
  uid INTEGER NOT NULL REFERENCES users(id),
  day TEXT NOT NULL,
  request_id TEXT NOT NULL,
  digest TEXT NOT NULL,
  PRIMARY KEY (uid, day, request_id)
) STRICT;
