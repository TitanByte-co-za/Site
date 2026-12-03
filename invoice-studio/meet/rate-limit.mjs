export function createRateLimiter({
  maxKeys = 20000,
  clock = Date.now,
  purgeIntervalMs = 1000,
} = {}) {
  const entries = new Map();
  let nextCapacityPurgeAt = 0;
  const purgeExpired = (at = clock()) => {
    let removed = 0;
    for (const [key, entry] of entries)
      if (entry.until <= at) {
        entries.delete(key);
        removed++;
      }
    nextCapacityPurgeAt = Math.max(nextCapacityPurgeAt, at + purgeIntervalMs);
    return removed;
  };
  return {
    purgeExpired,
    release(key) {
      const entry = entries.get(key);
      if (!entry || entry.count <= 0) return false;
      entry.count--;
      return true;
    },
    hit(key, { limit, windowMs = 60000 }) {
      const at = clock();
      let entry = entries.get(key);
      if (entry && entry.until <= at) {
        entries.delete(key);
        entry = null;
      }
      if (!entry && entries.size >= maxKeys) {
        if (at >= nextCapacityPurgeAt) purgeExpired(at);
        if (entries.size >= maxKeys) return false;
      }
      entry ??= { count: 0, until: at + windowMs };
      if (entry.count >= limit) return false;
      entry.count++;
      entries.set(key, entry);
      return true;
    },
  };
}
