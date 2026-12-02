CREATE TABLE meet_rooms (
  id TEXT PRIMARY KEY,
  host INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  config TEXT NOT NULL CHECK(json_valid(config)),
  password TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  scheduled INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  ended INTEGER,
  started INTEGER,
  locked INTEGER NOT NULL DEFAULT 0,
  presenter TEXT,
  create_key TEXT,
  UNIQUE(host,create_key)
) STRICT;
CREATE INDEX meet_room_history ON meet_rooms(host,created DESC);
CREATE INDEX meet_room_expiry ON meet_rooms(expires,ended);

CREATE TABLE meet_members (
  room TEXT NOT NULL REFERENCES meet_rooms(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  browser TEXT NOT NULL,
  uid INTEGER REFERENCES users(id),
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('host','moderator','participant','guest')),
  status TEXT NOT NULL CHECK(status IN ('waiting','admitted','rejected','removed','left')),
  created INTEGER NOT NULL,
  activity INTEGER NOT NULL,
  joined INTEGER,
  left_at INTEGER,
  sid TEXT,
  seconds INTEGER NOT NULL DEFAULT 0,
  share INTEGER,
  mic INTEGER NOT NULL DEFAULT 1,
  raised INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(room,id),
  UNIQUE(room,browser)
) STRICT;
CREATE UNIQUE INDEX meet_account_member ON meet_members(room,uid) WHERE uid IS NOT NULL;
CREATE INDEX meet_member_admission ON meet_members(room,status,activity);
CREATE TABLE meet_events (
  id INTEGER PRIMARY KEY,
  room TEXT NOT NULL REFERENCES meet_rooms(id) ON DELETE CASCADE,
  actor TEXT,
  action TEXT NOT NULL,
  target TEXT,
  created INTEGER NOT NULL
) STRICT;
CREATE INDEX meet_event_history ON meet_events(room,id);
CREATE TABLE meet_chat (
  id TEXT PRIMARY KEY,
  room TEXT NOT NULL REFERENCES meet_rooms(id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  created INTEGER NOT NULL
) STRICT;
CREATE INDEX meet_chat_room ON meet_chat(room,created);
CREATE TABLE meet_webhooks (id TEXT PRIMARY KEY, created INTEGER NOT NULL) STRICT;
CREATE TABLE meet_disabled (uid INTEGER PRIMARY KEY REFERENCES users(id), created INTEGER NOT NULL) STRICT;
