CREATE TABLE partner_article_votes (
  slug TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  PRIMARY KEY (slug, voter_hash)
) WITHOUT ROWID;

CREATE TABLE partner_voter_signing_key (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  secret BLOB NOT NULL
);

INSERT INTO partner_voter_signing_key (id, secret) VALUES (1, randomblob(32));
