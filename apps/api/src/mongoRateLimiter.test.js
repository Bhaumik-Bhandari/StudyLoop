import assert from "node:assert/strict";
import test from "node:test";
import { createMongoRateLimiter } from "./mongoRateLimiter.js";

function createBucketModel({ simulateInsertRace = false } = {}) {
  const buckets = new Map();
  const calls = [];
  let racePending = simulateInsertRace;
  return {
    buckets,
    calls,
    findOneAndUpdate(filter, update, options = {}) {
      calls.push(filter);
      return {
        lean() { return this; },
        async exec() {
          const key = `${filter.keyHash}:${filter.windowStart.getTime()}`;
          let bucket = buckets.get(key);
          if (!bucket && options.upsert && racePending) {
            racePending = false;
            buckets.set(key, { ...update.$setOnInsert, count: 0 });
            throw Object.assign(new Error("simulated unique-index race"), { code: 11000 });
          }
          if (!bucket && options.upsert) {
            bucket = { ...update.$setOnInsert, count: 0 };
            buckets.set(key, bucket);
          }
          if (!bucket) return null;
          bucket.count += update.$inc.count;
          return { ...bucket };
        },
      };
    },
  };
}

test("Mongo rate limits share counters between instances and hash requester identifiers", async () => {
  const model = createBucketModel();
  const settings = { windows: [{ durationMs: 1_000, maxRequests: 2 }], keyPrefix: "auth", model, hashSecret: "a-stable-secret-for-tests-only" };
  const firstInstance = createMongoRateLimiter(settings);
  const secondInstance = createMongoRateLimiter(settings);

  assert.equal(await firstInstance.allow("203.0.113.10", 100), true);
  assert.equal(await secondInstance.allow("203.0.113.10", 200), true);
  assert.equal(await firstInstance.allow("203.0.113.10", 300), false);
  assert.match(model.calls[0].keyHash, /^[a-f0-9]{64}$/);
  assert.equal(model.calls[0].keyHash.includes("203.0.113.10"), false);
  assert.equal(model.buckets.size, 1);
});

test("Mongo rate limit buckets reset at fixed-window boundaries", async () => {
  const model = createBucketModel();
  const limiter = createMongoRateLimiter({
    windows: [{ durationMs: 100, maxRequests: 1 }],
    keyPrefix: "focus",
    model,
    hashSecret: "a-stable-secret-for-tests-only",
  });

  assert.equal(await limiter.allow("user", 99), true);
  assert.equal(await limiter.allow("user", 99), false);
  assert.equal(await limiter.allow("user", 100), true);
  assert.equal(model.buckets.size, 2);
});

test("Mongo rate limiter retries a concurrent first-bucket insert", async () => {
  const model = createBucketModel({ simulateInsertRace: true });
  const limiter = createMongoRateLimiter({
    windows: [{ durationMs: 1_000, maxRequests: 2 }],
    keyPrefix: "invite",
    model,
    hashSecret: "a-stable-secret-for-tests-only",
  });

  assert.equal(await limiter.allow("client", 10), true);
  assert.equal(model.calls.length, 2);
  assert.equal([...model.buckets.values()][0].count, 1);
});

test("Mongo rate limiter rejects invalid windows and missing runtime secrets", async () => {
  assert.throws(() => createMongoRateLimiter({ windows: [], keyPrefix: "auth", hashSecret: "long-enough-secret-for-tests" }), TypeError);
  assert.throws(() => createMongoRateLimiter({ windows: [{ durationMs: 100, maxRequests: 1 }], keyPrefix: "auth", hashSecret: "short" }), TypeError);
  const previousSecret = process.env.RATE_LIMIT_HASH_SECRET;
  const previousMongoUri = process.env.MONGODB_URI;
  delete process.env.RATE_LIMIT_HASH_SECRET;
  delete process.env.MONGODB_URI;
  try {
    const limiter = createMongoRateLimiter({ windows: [{ durationMs: 100, maxRequests: 1 }], keyPrefix: "auth", model: createBucketModel() });
    await assert.rejects(limiter.allow("client", 1), /Set RATE_LIMIT_HASH_SECRET or MONGODB_URI/);
  } finally {
    if (previousSecret === undefined) delete process.env.RATE_LIMIT_HASH_SECRET;
    else process.env.RATE_LIMIT_HASH_SECRET = previousSecret;
    if (previousMongoUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = previousMongoUri;
  }
});
