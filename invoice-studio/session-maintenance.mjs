export function purgeExpiredSessions(db, now = Date.now()) {
  if (!Number.isSafeInteger(now) || now < 0)
    throw new RangeError('Session cleanup time must be a nonnegative integer.');
  return db.prepare('DELETE FROM sessions WHERE expires<=?').run(now).changes;
}
