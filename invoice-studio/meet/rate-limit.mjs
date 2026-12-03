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
  const take = (key, { limit, windowMs = 60000 }) => {
    const at = clock();
    let entry = entries.get(key);
    if (entry && entry.until <= at) {
      entries.delete(key);
      entry = null;
    }
    if (!entry && entries.size >= maxKeys) {
      if (at >= nextCapacityPurgeAt) purgeExpired(at);
      if (entries.size >= maxKeys) return null;
    }
    entry ??= { count: 0, until: at + windowMs };
    if (entry.count >= limit) return null;
    entry.count++;
    entries.set(key, entry);
    return entry;
  };
  return {
    purgeExpired,
    reserve(key, options) {
      const entry = take(key, options);
      if (!entry) return null;
      let released = false;
      return () => {
        if (released) return false;
        released = true;
        if (entries.get(key) !== entry || entry.count <= 0) return false;
        entry.count--;
        return true;
      };
    },
    hit(key, options) {
      return Boolean(take(key, options));
    },
  };
}
