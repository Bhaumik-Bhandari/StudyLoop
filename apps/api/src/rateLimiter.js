export function createRateLimiter({ windows, maxKeys = 1_000 }) {
  if (!Array.isArray(windows) || windows.length === 0 || windows.some((window) => !Number.isFinite(window.durationMs) || window.durationMs <= 0 || !Number.isInteger(window.maxRequests) || window.maxRequests < 1)) {
    throw new TypeError("Rate limiter windows need a positive duration and request limit.");
  }
  if (!Number.isInteger(maxKeys) || maxKeys < 1) throw new TypeError("Rate limiter maxKeys must be a positive integer.");
  const buckets = new Map();

  function allow(key, now = Date.now()) {
    const normalizedKey = String(key || "unknown");
    let bucket = buckets.get(normalizedKey);
    if (!bucket) {
      if (buckets.size >= maxKeys) {
        for (const [candidate, entry] of buckets) {
          const expired = entry.windows.every((window, index) => now - window.startedAt >= windows[index].durationMs);
          if (expired) buckets.delete(candidate);
        }
      }
      while (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value);
      bucket = { windows: windows.map(() => ({ startedAt: now, count: 0 })) };
    } else {
      buckets.delete(normalizedKey);
    }

    bucket.windows.forEach((entry, index) => {
      if (now - entry.startedAt >= windows[index].durationMs) {
        entry.startedAt = now;
        entry.count = 0;
      }
      entry.count += 1;
    });
    buckets.set(normalizedKey, bucket);
    return bucket.windows.every((entry, index) => entry.count <= windows[index].maxRequests);
  }

  return { allow, get size() { return buckets.size; } };
}
