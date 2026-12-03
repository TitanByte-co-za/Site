CREATE TABLE signature_addon_generations (
  uid INTEGER PRIMARY KEY REFERENCES users(id),
  generation TEXT NOT NULL UNIQUE
) STRICT;
