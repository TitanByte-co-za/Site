CREATE TABLE subscription_addons (
  uid INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('meet','signature')),
  tier TEXT NOT NULL CHECK(tier IN ('elite','pro','starter','free')),
  starts TEXT NOT NULL, ends TEXT NOT NULL CHECK(ends>=starts),
  PRIMARY KEY(uid,kind)
) STRICT;
CREATE TABLE signature_addon_exports (
  id INTEGER PRIMARY KEY, uid INTEGER NOT NULL REFERENCES users(id),
  cycle TEXT NOT NULL, created TEXT NOT NULL
) STRICT;
CREATE INDEX signature_addon_cycle ON signature_addon_exports(uid,cycle);
CREATE TABLE meet_host_time (
  id INTEGER PRIMARY KEY, room TEXT NOT NULL, uid INTEGER NOT NULL REFERENCES users(id),
  started INTEGER NOT NULL, expires INTEGER NOT NULL, ended INTEGER
) STRICT;
CREATE INDEX meet_host_time_user ON meet_host_time(uid,started);
CREATE UNIQUE INDEX meet_host_time_open ON meet_host_time(room) WHERE ended IS NULL;
INSERT INTO meet_host_time(room,uid,started,expires,ended)
  SELECT id,host,started,expires,ended FROM meet_rooms WHERE started IS NOT NULL;
CREATE TRIGGER meet_host_time_start AFTER UPDATE OF started ON meet_rooms
WHEN OLD.started IS NULL AND NEW.started IS NOT NULL
BEGIN
  INSERT INTO meet_host_time(room,uid,started,expires) VALUES(NEW.id,NEW.host,NEW.started,NEW.expires);
END;
CREATE TRIGGER meet_host_time_transfer AFTER UPDATE OF host ON meet_rooms
WHEN OLD.host<>NEW.host AND NEW.started IS NOT NULL AND NEW.ended IS NULL
BEGIN
  UPDATE meet_host_time SET ended=CAST(unixepoch('subsec')*1000 AS INTEGER) WHERE room=NEW.id AND ended IS NULL;
  INSERT INTO meet_host_time(room,uid,started,expires)
    VALUES(NEW.id,NEW.host,CAST(unixepoch('subsec')*1000 AS INTEGER),NEW.expires);
END;
CREATE TRIGGER meet_host_time_end AFTER UPDATE OF ended ON meet_rooms
WHEN OLD.ended IS NULL AND NEW.ended IS NOT NULL
BEGIN
  UPDATE meet_host_time SET ended=NEW.ended WHERE room=NEW.id AND ended IS NULL;
END;
