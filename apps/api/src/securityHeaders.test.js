import test from "node:test";
import assert from "node:assert/strict";
import { securityHeaders } from "./securityHeaders.js";

test("security headers set browser hardening headers without blocking local CORS", () => {
  const values = new Map();
  securityHeaders({}, { setHeader: (key, value) => values.set(key, value) }, () => {});
  assert.equal(values.get("X-Content-Type-Options"), "nosniff");
  assert.equal(values.get("X-Frame-Options"), "DENY");
  assert.equal(values.get("Referrer-Policy"), "no-referrer");
  assert.equal(values.get("Permissions-Policy"), "camera=(), microphone=(), geolocation=()");
  assert.equal(values.get("Cross-Origin-Resource-Policy"), "same-site");
  assert.equal(values.has("Access-Control-Allow-Origin"), false);
});

test("strict transport security is emitted only for production", () => {
  const original = process.env.NODE_ENV;
  try {
    const values = new Map();
    process.env.NODE_ENV = "production";
    securityHeaders({}, { setHeader: (key, value) => values.set(key, value) }, () => {});
    assert.equal(values.get("Strict-Transport-Security"), "max-age=31536000; includeSubDomains");
    assert.match(values.get("Content-Security-Policy"), /script-src 'self'/);
    assert.match(values.get("Content-Security-Policy"), /frame-ancestors 'none'/);
    process.env.NODE_ENV = "development";
    const devValues = new Map();
    securityHeaders({}, { setHeader: (key, value) => devValues.set(key, value) }, () => {});
    assert.equal(devValues.has("Strict-Transport-Security"), false);
    assert.equal(devValues.has("Content-Security-Policy"), false);
  } finally {
    if (original === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original;
  }
});
