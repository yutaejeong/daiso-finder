import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BROWSER_IP_LIMIT_MULTIPLIER,
  CLIENT_POLICIES,
  PER_IP_LIMITS,
  PER_PRODUCT_NON_BROWSER_LIMIT,
  RATE_LIMIT_WINDOW_MS,
  RateLimiter,
  clientIp,
  clientPolicyFor,
  isBrowserUserAgent,
  rateLimitTarget,
  rateLimitedResponse,
} from "@/lib/rateLimit";
import { API_ERROR_CODES } from "@/lib/apiError";

const CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";

function clock(start = 1_000_000) {
  let now = start;
  return {
    now: () => now,
    advance: (ms) => {
      now += ms;
    },
  };
}

test("only the routes that call Daiso are limited", () => {
  assert.deepEqual(rateLimitTarget("/api/products/1031244"), {
    bucket: "product_detail",
    productId: "1031244",
  });
  assert.deepEqual(rateLimitTarget("/api/products"), {
    bucket: "product_search",
  });
  assert.deepEqual(rateLimitTarget("/api/branches/search"), { bucket: "branch" });
  assert.deepEqual(rateLimitTarget("/api/branches/10224"), { bucket: "branch" });
  assert.deepEqual(rateLimitTarget("/api/cart-import"), {
    bucket: "cart_import",
  });
  assert.equal(rateLimitTarget("/api/popular/branches"), null);
  assert.equal(rateLimitTarget("/api/sandbox/products/1"), null);
  assert.equal(rateLimitTarget("/api/views"), null);
});

test("browser detection treats node fetch and curl as automated", () => {
  assert.equal(isBrowserUserAgent(CHROME), true);
  assert.equal(isBrowserUserAgent("node"), false);
  assert.equal(isBrowserUserAgent("curl/8.5.0"), false);
  assert.equal(isBrowserUserAgent(null), false);
});

test("client IP comes from the first x-forwarded-for hop", () => {
  assert.equal(
    clientIp(new Headers({ "x-forwarded-for": "3.1.2.3, 10.0.0.1" })),
    "3.1.2.3",
  );
  assert.equal(clientIp(new Headers({ "x-real-ip": "3.4.5.6" })), "3.4.5.6");
  assert.equal(clientIp(new Headers()), "unknown");
});

test("one automated IP is cut off after the per-IP limit and recovers next window", () => {
  const time = clock();
  const limiter = new RateLimiter(time.now);
  const target = { bucket: "branch" };

  for (let i = 0; i < PER_IP_LIMITS.branch; i++) {
    assert.equal(limiter.check(target, "3.1.2.3", "node").allowed, true);
  }
  const blocked = limiter.check(target, "3.1.2.3", "node");
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.scope, "ip");
  assert.equal(blocked.retryAfter, 60);

  // 다른 IP 는 영향받지 않는다.
  assert.equal(limiter.check(target, "3.9.9.9", "node").allowed, true);

  time.advance(RATE_LIMIT_WINDOW_MS);
  assert.equal(limiter.check(target, "3.1.2.3", "node").allowed, true);
});

test("browsers behind a shared (CGNAT) IP get a larger per-IP allowance", () => {
  const limiter = new RateLimiter(clock().now);
  const target = { bucket: "product_search" };
  const limit = PER_IP_LIMITS.product_search * BROWSER_IP_LIMIT_MULTIPLIER;

  for (let i = 0; i < limit; i++) {
    assert.equal(limiter.check(target, "211.1.1.1", CHROME).allowed, true);
  }
  assert.equal(limiter.check(target, "211.1.1.1", CHROME).allowed, false);
});

test("rotating IPs on one product is caught by the per-product limit", () => {
  const limiter = new RateLimiter(clock().now);
  const target = { bucket: "product_detail", productId: "1031244" };

  for (let i = 0; i < PER_PRODUCT_NON_BROWSER_LIMIT; i++) {
    assert.equal(limiter.check(target, `3.0.0.${i}`, "node").allowed, true);
  }
  const blocked = limiter.check(target, "3.0.0.250", "node");
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.scope, "product");

  // 사람(브라우저)과 다른 상품은 계속 통과한다.
  assert.equal(limiter.check(target, "211.1.1.1", CHROME).allowed, true);
  assert.equal(
    limiter.check({ ...target, productId: "1024881" }, "3.0.0.1", "node").allowed,
    true,
  );
});

test("429 body follows the shared error shape and carries Retry-After", async () => {
  assert.ok(API_ERROR_CODES.includes("rate_limited"));

  const response = rateLimitedResponse({
    allowed: false,
    retryAfter: 42,
    limit: 30,
    scope: "ip",
  });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "42");
  assert.equal(response.headers.get("cache-control"), "no-store");

  const body = await response.json();
  assert.equal(body.code, "rate_limited");
  assert.equal(body.status, 429);
  for (const key of ["error", "message", "hint", "documentation"]) {
    assert.equal(typeof body[key], "string", key);
  }
});

test("a client with its own policy is slowed over a longer window and told why", async () => {
  const time = clock();
  const limiter = new RateLimiter(time.now);
  const userAgent = "DonghaeDaisoWatch/3.0";
  const policy = clientPolicyFor(userAgent);
  const detail = { bucket: "product_detail", productId: "1031244" };

  // 상품·경로·IP 를 바꿔도 한 클라이언트로 센다.
  for (let i = 0; i < policy.limit; i++) {
    const target = i % 2 ? { bucket: "product_search" } : detail;
    assert.equal(limiter.check(target, `3.0.0.${i}`, userAgent).allowed, true);
  }
  const blocked = limiter.check(detail, "3.0.0.250", userAgent);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.scope, "client");

  // 분당 창이 지나도 풀리지 않고, 다른 클라이언트는 영향받지 않는다.
  time.advance(RATE_LIMIT_WINDOW_MS);
  assert.equal(limiter.check(detail, "3.0.0.1", userAgent).allowed, false);
  assert.equal(limiter.check(detail, "3.0.0.1", "my-app/1.0").allowed, true);
  assert.equal(limiter.check(detail, "3.0.0.1", CHROME).allowed, true);

  const response = rateLimitedResponse(blocked);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "600");
  const body = await response.json();
  assert.equal(body.code, "rate_limited");
  assert.equal(body.status, 429);
  assert.match(body.message, /DonghaeDaisoWatch/);
  assert.match(body.hint, /otherBranches/);
  assert.match(body.hint, /agent-instructions\.md/);

  time.advance(policy.windowMs);
  assert.equal(limiter.check(detail, "3.0.0.1", userAgent).allowed, true);
});

test("client policies never match our own clients or browsers", () => {
  assert.ok(CLIENT_POLICIES.length > 0);
  for (const userAgent of [
    CHROME,
    "daiso-finder-cli/1.1.0 (+https://daiso-finder.kr)",
    "daiso-finder-mcp (+https://daiso-finder.kr/developers)",
    "node",
    null,
  ]) {
    assert.equal(clientPolicyFor(userAgent), null, String(userAgent));
  }
});
