import { createHmac } from "node:crypto";
import { RateLimitBucket } from "./models.js";

export function createMongoRateLimiter({ windows, keyPrefix, model = RateLimitBucket, hashSecret }) {
  if (!Array.isArray(windows) || windows.length === 0 || windows.some(({ durationMs, maxRequests }) => !Number.isFinite(durationMs) || durationMs <= 0 || !Number.isInteger(maxRequests) || maxRequests < 1)) {
    throw new TypeError("Rate limiter windows need a positive duration and request limit.");
  }
  if (typeof keyPrefix !== "string" || !keyPrefix.trim()) throw new TypeError("Rate limiter keyPrefix must be a non-empty string.");
  if (hashSecret !== undefined && (typeof hashSecret !== "string" || hashSecret.length < 16)) throw new TypeError("A stable rate-limit hash secret is required.");

  const prefix = keyPrefix.trim();
  return {
    async allow(identifier, nowMs = Date.now()) {
      const safeIdentifier = String(identifier ?? "unknown").slice(0, 256);
      const secret = hashSecret ?? (process.env.RATE_LIMIT_HASH_SECRET || process.env.MONGODB_URI);
      if (typeof secret !== "string" || secret.length < 16) throw new Error("Set RATE_LIMIT_HASH_SECRET or MONGODB_URI before using database-backed rate limits.");
      const keyHash = createHmac("sha256", secret).update(`${prefix}:${safeIdentifier}`).digest("hex");
      for (const { durationMs, maxRequests } of windows) {
        const startMs = Math.floor(nowMs / durationMs) * durationMs;
        const windowStart = new Date(startMs);
        const expiresAt = new Date(startMs + (durationMs * 2));
        const filter = { keyHash, windowStart };
        const update = {
          $inc: { count: 1 },
          $setOnInsert: { keyHash, windowStart, expiresAt },
        };

        let bucket;
        try {
          bucket = await model.findOneAndUpdate(filter, update, { upsert: true, new: true, setDefaultsOnInsert: true }).lean().exec();
        } catch (error) {
          // Concurrent first requests can race to insert the unique bucket. The
          // loser retries as a normal atomic increment against the winner.
          if (error?.code !== 11000) throw error;
          bucket = await model.findOneAndUpdate(filter, { $inc: { count: 1 } }, { new: true }).lean().exec();
        }
        if (!bucket || bucket.count > maxRequests) return false;
      }
      return true;
    },
  };
}
