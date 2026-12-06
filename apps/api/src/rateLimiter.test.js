import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter } from "./rateLimiter.js";

test("rate limiter enforces multiple windows and resets them at their own boundaries", () => {
  const limiter = createRateLimiter({ windows: [{ durationMs: 100, maxRequests: 2 }, { durationMs: 1_000, maxRequests: 4 }] });
  assert.equal(limiter.allow("client", 0), true);
  assert.equal(limiter.allow("client", 1), true);
  assert.equal(limiter.allow("client", 2), false);
  assert.equal(limiter.allow("client", 101), true);
  assert.equal(limiter.allow("client", 102), false);
  assert.equal(limiter.allow("client", 1_001), true);
});

test("rate limiter removes expired buckets and keeps its key count bounded", () => {
  const limiter = createRateLimiter({ windows: [{ durationMs: 100, maxRequests: 1 }], maxKeys: 2 });
  limiter.allow("a", 0);
  limiter.allow("b", 0);
  limiter.allow("c", 1);
  assert.equal(limiter.size, 2);
  limiter.allow("d", 200);
  assert.equal(limiter.size, 1);
});

test("rate limiter rejects invalid configuration", () => {
  assert.throws(() => createRateLimiter({ windows: [] }), TypeError);
  assert.throws(() => createRateLimiter({ windows: [{ durationMs: 0, maxRequests: 3 }] }), TypeError);
});
