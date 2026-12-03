import { timingSafeEqual } from 'node:crypto';
import { transact } from './plans.mjs';

export async function verifyAccountPassword(user, password, hashPassword) {
  const key = await hashPassword(password, user?.salt || 'invalid-user', 32);
  if (!key) return 'busy';
  if (
    !user ||
    user.disabled_at ||
    !timingSafeEqual(key, Buffer.from(user.hash, 'hex'))
  )
    return 'invalid';
  return 'verified';
}

export function createAccountSession(
  db,
  { userId, tokenDigest, previousTokenDigest, issuedAt, maxAge },
) {
  return transact(db, () => {
    const current = db
      .prepare('SELECT id,username,disabled_at FROM users WHERE id=?')
      .get(userId);
    if (!current || current.disabled_at) return null;
    db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(
      issuedAt,
      previousTokenDigest,
    );
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
      tokenDigest,
      current.id,
      issuedAt + maxAge,
    );
    return current;
  });
}
