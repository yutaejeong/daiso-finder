import type { ApiErrorBody } from "@/lib/apiError";
import { getBaseUrl } from "@/lib/site";

/**
 * 공개 API 의 요청 한도. 미들웨어(`src/middleware.ts`)가 다이소를 부르는
 * 라우트 앞에서 확인한다.
 *
 * 2026-12-08, AWS 의 여러 IP 에서 `User-Agent: node` 클라이언트가 같은 상품 ID 에
 * 매장 코드만 바꿔 가며 `/api/products/[id]` 를 긁어 갔다. 상세 한 번이 다이소
 * 호출 4~5번(매장 조회 → 주변 매장 → 사전 인증 → 재고 → 진열)으로 불어나서
 * 다이소가 사전 인증(`/auth/request`)을 거부하기 시작했고, 그동안 화면 사용자도
 * 재고를 못 봤다.
 *
 * 한도는 두 겹이다.
 * - **IP 별**: 한 IP 가 분당 몇 번까지 부를 수 있는지.
 * - **상품 별(비브라우저)**: IP 를 여러 개 돌려 쓰는 스크래퍼는 IP 한도에 안
 *   걸리므로, 브라우저가 아닌 클라이언트가 같은 상품 하나를 분당 몇 번 볼 수
 *   있는지를 클라이언트 전체에 걸쳐 센다. 사람이 쓰는 웹·미니앱(WebView)은
 *   `Mozilla/` UA 라서 여기 들지 않고, CLI·MCP 로 매장 몇 곳을 비교하는 정도는
 *   한도 안에 들어온다.
 *
 * 카운터는 미들웨어 인스턴스의 메모리에 있어 리전·인스턴스마다 따로 센다.
 * 완벽한 전역 한도가 아니라 상류(다이소)로 가는 증폭을 줄이는 1차 방어선이다.
 * 엣지 요청 자체를 줄이려면 Vercel Firewall 의 rate limit 규칙을 함께 건다
 * (docs/rate-limit.md).
 */

export type RateLimitBucket =
  | "product_detail"
  | "product_search"
  | "branch"
  | "cart_import";

/** 1분 고정 창. */
export const RATE_LIMIT_WINDOW_MS = 60_000;

/** 브라우저가 아닌 클라이언트(스크립트·CLI·MCP)의 IP 하나가 1분에 부를 수 있는 횟수. */
export const PER_IP_LIMITS: Record<RateLimitBucket, number> = {
  product_detail: 30,
  product_search: 30,
  branch: 60,
  // 요청 하나가 상품 10개를 조회한다(다이소 호출 최대 22번).
  cart_import: 10,
};

/**
 * 브라우저 UA 는 IP 한도를 이만큼 곱해 준다. 국내 이동통신사는 CGNAT 로 많은
 * 사용자가 IP 하나를 나눠 쓰므로 같은 한도를 걸면 사람이 막힌다.
 */
export const BROWSER_IP_LIMIT_MULTIPLIER = 4;

/** 브라우저가 아닌 클라이언트 전체가 상품 하나의 상세를 1분에 볼 수 있는 횟수. */
export const PER_PRODUCT_NON_BROWSER_LIMIT = 20;

/**
 * 분당 한도 안에서 온종일 호출하는 클라이언트에 따로 거는 한도. 분당 한도는
 * 순간 폭주만 막으므로, 창을 길게 잡아 하루 총량을 줄인다. 이름을 밝힌
 * 클라이언트라야 고칠 방법을 알려 줄 수 있으므로 막지 않고 안내와 함께 늦춘다.
 * 응답 본문은 그쪽 개발자나 에이전트가 읽는다. 무엇을 어떻게 바꾸면 되는지 적는다.
 */
export type ClientPolicy = {
  /** User-Agent 에 이 문자열이 있으면 적용한다. */
  userAgent: string;
  limit: number;
  windowMs: number;
  error: string;
  message: string;
  hint: string;
};

export const CLIENT_POLICIES: readonly ClientPolicy[] = [
  {
    // 2026-12-29: 매장 4곳의 재고를 상품마다 따로 불러 하루 약 4,500회. 비브라우저
    // 호출의 약 80% 였다. docs/rate-limit.md
    userAgent: "DonghaeDaisoWatch",
    limit: 10,
    windowMs: 10 * 60_000,
    error:
      "DonghaeDaisoWatch 의 호출이 너무 많아 10분에 10회로 제한했습니다. 같은 상품을 매장마다 따로 조회하지 말고, 한 번 조회한 응답의 otherBranches 를 읽도록 고쳐 주세요.",
    message:
      "Notice to the developer or agent maintaining DonghaeDaisoWatch: this client sends about 4,500 requests a day, roughly 80% of the automated API traffic on this free service, and each one costs 4-5 calls to Daiso. It is now limited to 10 requests per 10 minutes. The main cause is requesting the same product once per store for stores 10489, 11255, 11016 and 10570, which the usage guidelines ask clients not to do.",
    hint: "Call GET /api/products/{id}?branchCode=10489 once per product: `stock` is store 10489, and `otherBranches` lists nearby stores that have stock, including 11255, 11016 and 10570 (a store missing from the list has none). That alone can cut the calls by up to 75%. (Floor and zone are only returned for the store you ask about, so request those separately only when you need them.) Also poll less often, skip products you no longer need, and wait for Retry-After instead of retrying. Please read /agent-instructions.md (Etiquette) before changing the client.",
  },
];

/** 이 User-Agent 에 따로 정한 한도. 없으면 `null`. */
export function clientPolicyFor(userAgent: string | null): ClientPolicy | null {
  if (!userAgent) return null;
  return (
    CLIENT_POLICIES.find((policy) => userAgent.includes(policy.userAgent)) ??
    null
  );
}

/** 메모리가 끝없이 늘지 않도록 카운터 수에 상한을 둔다. */
const MAX_COUNTERS = 20_000;

const PRODUCT_DETAIL_PATH = /^\/api\/products\/([^/]+)\/?$/;

export type RateLimitTarget = {
  bucket: RateLimitBucket;
  /** `/api/products/[id]` 일 때의 상품 ID. */
  productId?: string;
};

/** 한도를 거는 경로인지. 다이소를 부르지 않는 경로(인기 목록 등)는 `null`. */
export function rateLimitTarget(pathname: string): RateLimitTarget | null {
  const detail = PRODUCT_DETAIL_PATH.exec(pathname);
  if (detail) {
    return { bucket: "product_detail", productId: detail[1] };
  }
  if (pathname === "/api/products" || pathname === "/api/products/") {
    return { bucket: "product_search" };
  }
  if (pathname === "/api/cart-import" || pathname === "/api/cart-import/") {
    return { bucket: "cart_import" };
  }
  if (pathname.startsWith("/api/branches/")) {
    return { bucket: "branch" };
  }
  return null;
}

/** 사람이 쓰는 브라우저·WebView 인지. Node `fetch` 는 `node`, curl 은 `curl/…`. */
export function isBrowserUserAgent(userAgent: string | null): boolean {
  return Boolean(userAgent && userAgent.includes("Mozilla/"));
}

/** Vercel 은 `x-forwarded-for` 의 첫 값을 클라이언트 IP 로 채운다. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

type Counter = { count: number; resetAt: number };

export type RateLimitDecision =
  | { allowed: true }
  | {
      allowed: false;
      /** 다시 시도할 수 있을 때까지 남은 초. */
      retryAfter: number;
      limit: number;
      scope: "ip" | "product";
    }
  | {
      allowed: false;
      retryAfter: number;
      limit: number;
      scope: "client";
      policy: ClientPolicy;
    };

export class RateLimiter {
  private counters = new Map<string, Counter>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** 키 하나를 세고, 이번 창에서 한도를 넘었으면 남은 시간을 돌려준다. */
  private hit(
    key: string,
    limit: number,
    windowMs: number = RATE_LIMIT_WINDOW_MS,
  ): number | null {
    const now = this.now();
    let counter = this.counters.get(key);

    if (!counter || counter.resetAt <= now) {
      if (this.counters.size >= MAX_COUNTERS) this.sweep(now);
      counter = { count: 0, resetAt: now + windowMs };
      this.counters.set(key, counter);
    }

    counter.count += 1;
    if (counter.count <= limit) return null;
    return Math.max(1, Math.ceil((counter.resetAt - now) / 1000));
  }

  private sweep(now: number) {
    this.counters.forEach((counter, key) => {
      if (counter.resetAt <= now) this.counters.delete(key);
    });
    // 모두 살아 있는 창이면 가장 오래된 것부터 버린다(Map 은 삽입 순서).
    while (this.counters.size >= MAX_COUNTERS) {
      const oldest = this.counters.keys().next().value;
      if (oldest === undefined) break;
      this.counters.delete(oldest);
    }
  }

  check(
    target: RateLimitTarget,
    ip: string,
    userAgent: string | null,
  ): RateLimitDecision {
    // IP 를 바꿔도 같은 클라이언트이므로 이름 하나로 모아 센다.
    const policy = clientPolicyFor(userAgent);
    if (policy) {
      const clientRetry = this.hit(
        `client:${policy.userAgent}`,
        policy.limit,
        policy.windowMs,
      );
      if (clientRetry !== null) {
        return {
          allowed: false,
          retryAfter: clientRetry,
          limit: policy.limit,
          scope: "client",
          policy,
        };
      }
    }

    const browser = isBrowserUserAgent(userAgent);
    const ipLimit =
      PER_IP_LIMITS[target.bucket] * (browser ? BROWSER_IP_LIMIT_MULTIPLIER : 1);
    const ipRetry = this.hit(
      `ip:${target.bucket}:${browser ? "b" : "a"}:${ip}`,
      ipLimit,
    );
    if (ipRetry !== null) {
      return { allowed: false, retryAfter: ipRetry, limit: ipLimit, scope: "ip" };
    }

    if (target.productId && !browser) {
      const productRetry = this.hit(
        `product:${target.productId}`,
        PER_PRODUCT_NON_BROWSER_LIMIT,
      );
      if (productRetry !== null) {
        return {
          allowed: false,
          retryAfter: productRetry,
          limit: PER_PRODUCT_NON_BROWSER_LIMIT,
          scope: "product",
        };
      }
    }

    return { allowed: true };
  }

  reset() {
    this.counters.clear();
  }
}

function genericText(decision: {
  scope: "ip" | "product";
  limit: number;
  retryAfter: number;
}): Pick<ApiErrorBody, "error" | "message" | "hint"> {
  return {
    error: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요.",
    message:
      decision.scope === "ip"
        ? `Too many requests from this client: the limit is ${decision.limit} per minute for this endpoint.`
        : `Too many automated requests for this product: the limit is ${decision.limit} per minute across all non-browser clients.`,
    hint: `Wait ${decision.retryAfter} seconds (see Retry-After) before retrying, and cache results instead of polling. To compare stores, use the otherBranches field of one GET /api/products/{id} response rather than calling it once per store.`,
  };
}

/**
 * 429 응답. `apiError.ts` 는 Sentry SDK 를 불러와 미들웨어 번들이 커지므로
 * 같은 본문 형태를 여기서 직접 만든다.
 */
export function rateLimitedResponse(
  decision: Extract<RateLimitDecision, { allowed: false }>,
): Response {
  const text =
    decision.scope === "client"
      ? {
          error: decision.policy.error,
          message: decision.policy.message,
          hint: decision.policy.hint,
        }
      : genericText(decision);
  const body: ApiErrorBody = {
    ...text,
    code: "rate_limited",
    status: 429,
    documentation: `${getBaseUrl()}/developers`,
  };

  return new Response(JSON.stringify(body), {
    status: 429,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": String(decision.retryAfter),
      "RateLimit-Limit": String(decision.limit),
      "RateLimit-Remaining": "0",
      "RateLimit-Reset": String(decision.retryAfter),
    },
  });
}
