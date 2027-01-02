const { withSentryConfig } = require("@sentry/nextjs/config");

/** @type {import('next').NextConfig} */
const withPWA = require("next-pwa")({
  dest: "public",
});

const WEBMCP_ORIGIN_TRIAL_TOKEN = process.env.WEBMCP_ORIGIN_TRIAL_TOKEN?.trim();

function sharedHeaders() {
  const headers = [
    {
      key: "Link",
      value: [
        '</llms.txt>; rel="describedby"; type="text/plain"',
        '</agent-instructions.md>; rel="help"; type="text/markdown"',
        '</openapi.json>; rel="service-desc"; type="application/json"',
        '</.well-known/mcp.json>; rel="service-desc"; type="application/json"',
        '</developers>; rel="service-doc"; type="text/html"',
        '</.well-known/api-catalog>; rel="api-catalog"',
        '</.well-known/mcp/server-card.json>; rel="service-desc"; type="application/json"',
        '</sitemap.xml>; rel="sitemap"',
        '</.well-known/agent-skills/index.json>; rel="describedby"',
        '</.well-known/ard.json>; rel="ard"; type="application/json"',
      ].join(", "),
    },
    {
      key: "Origin-Agent-Cluster",
      value: "?1",
    },
    {
      key: "Permissions-Policy",
      value: "tools=(self)",
    },
    // 아래는 PageSpeed(Lighthouse) 권장사항의 보안 헤더 점검을 따른다.
    // 이 사이트를 다른 사이트가 iframe 으로 감싸 클릭을 가로채지 못하게 한다.
    // XFO 는 frame-ancestors 를 모르는 옛 브라우저용이다.
    {
      key: "X-Frame-Options",
      value: "DENY",
    },
    // script-src 까지 잠그는 엄격한 CSP 는 nonce 가 필요해 정적 페이지를 전부
    // 동적 렌더링으로 바꿔야 하므로 두지 않는다. 지금은 스크립트와 무관하고
    // 깨질 일이 없는 지시어만 둔다(우리 페이지 안의 지도 iframe 과도 무관하다).
    {
      key: "Content-Security-Policy",
      value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
    },
    // 다른 출처 창이 window.opener 로 이 창에 닿지 못하게 한다. 이 사이트가
    // 여는 외부 링크(쿠팡·GitHub 등)는 모두 noopener 라 영향이 없다.
    {
      key: "Cross-Origin-Opener-Policy",
      value: "same-origin",
    },
    // Vercel 기본값(max-age=63072000)에 includeSubDomains 를 더한다. preload 는
    // 누구나 hstspreload.org 에 도메인을 올릴 수 있게 되는, 되돌리기 어려운
    // 약속이라 일부러 넣지 않았다.
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    },
  ];

  if (WEBMCP_ORIGIN_TRIAL_TOKEN) {
    headers.push({
      key: "Origin-Trial",
      value: WEBMCP_ORIGIN_TRIAL_TOKEN,
    });
  }

  return headers;
}

const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  // Next 는 node_modules 를 기본 브라우저 대상(Safari 12 등)으로 내려 주지 않는다.
  // TanStack Query v5 는 `#private()` 클래스 메서드를 그대로 배포하는데, Safari 15
  // 미만은 이 문법을 해석하지 못해 청크 전체가 SyntaxError 로 죽는다
  // (DAISO-FINDER-V/W/X: iOS 14.7 Safari, `/branch/:code`). 이 두 패키지만 SWC 로
  // 다시 내린다. 빌드 결과에 비공개 메서드가 남지 않는지는 docs/sentry.md 참고.
  transpilePackages: ["@tanstack/query-core", "@tanstack/react-query"],
  experimental: {
    // src/instrumentation.ts 를 켜는 스위치. Next 15 부터는 기본값이다.
    instrumentationHook: true,
    outputFileTracingIncludes: {
      "/opengraph-image": [
        "./src/app/NotoSansCJKkr-Regular.otf",
        "./public/logo.svg",
      ],
      "/branch/[code]/opengraph-image": [
        "./src/app/NotoSansCJKkr-Regular.otf",
        "./public/logo.svg",
      ],
      "/branch/[code]/product/[id]/opengraph-image": [
        "./src/app/NotoSansCJKkr-Regular.otf",
        "./public/logo.svg",
      ],
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.daisomall.co.kr",
      },
    ],
    // 다이소 CDN 은 Cache-Control 을 주지 않아 기본 TTL 이 짧고, 만료될 때마다 같은
    // 사진을 다시 변환한다(2026-12 기준 변환의 약 절반). 파일 이름에 해시가 있어
    // 사진이 바뀌면 주소도 바뀌므로 31일 동안 다시 변환하지 않는다.
    minimumCacheTTL: 2678400,
    // 폭마다 따로 변환·과금된다. 화면의 썸네일(48~84px)은 96 과 256 이면 충분해
    // 48·64 를 빼고 96 으로 합친다.
    imageSizes: [96, 128, 256, 384],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: sharedHeaders(),
      },
      // public/ 파일의 기본값은 max-age=0 이라 방문할 때마다 재검증 요청이 온다.
      // 304 도 CDN 요청 수로 센다(docs/vercel-cost.md). 아이콘은 내용이 바뀌면 최대
      // 일주일 늦게 보인다.
      {
        source: "/:file(.*icon.*\\.png|favicon\\.ico|logo\\.svg)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800" },
        ],
      },
      {
        source: "/manifest.json",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
      // 여기에 HTML 페이지용 Vary 규칙을 두지 말 것. Next 14 는 앱 라우터 페이지를
      // 렌더할 때 Vary 를 RSC 값들로 다시 써서 headers() 규칙도, 미들웨어가 설정한
      // 값도 모두 덮어쓴다(같은 블록의 Link 등 다른 헤더는 정상 적용된다).
      // 규칙을 남겨두면 적용되는 것처럼 보여 오해를 부르므로 제거했다.
      // 대신 협상된 Markdown 응답을 no-store 로 내려 공유 캐시가 두 표현을
      // 섞지 못하게 막는다. src/app/md/route.ts 참고.
    ];
  },
};

/**
 * Sentry 빌드 설정. 소스맵 업로드는 SENTRY_AUTH_TOKEN 이 있을 때만 한다.
 * 토큰 없이 빌드해도(로컬, PR CI) 경고 한 줄 없이 그대로 성공해야 한다.
 * 자세한 설정은 docs/sentry.md 참고.
 */
module.exports = withSentryConfig(withPWA(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  // 이 프로젝트의 Sentry 조직은 EU 리전(ingest.de.sentry.io)이다. 업로드 기본값은
  // sentry.io 라서 그대로 두면 소스맵만 조용히 실패한다.
  sentryUrl: process.env.SENTRY_URL || "https://de.sentry.io",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  // 스택 트레이스를 원본 코드로 되돌리려면 소스맵이 필요하다. 업로드한 뒤에는
  // 빌드 결과물에서 지워 브라우저로 원본 코드가 새어 나가지 않게 한다.
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
    deleteSourcemapsAfterUpload: true,
  },
  widenClientFileUpload: true,
  // 브라우저에서 Sentry 로 바로 나가는 요청은 광고·추적 차단기에 흔히 막힌다.
  // 같은 도메인의 이 경로로 우회시켜 클라이언트 오류가 통째로 사라지지 않게 한다.
  // 서버가 대신 전달하므로 미들웨어를 태울 이유도 없다(src/middleware.ts 참고).
  tunnelRoute: "/monitoring",
  webpack: {
    // Sentry 자체 디버그 로거는 번들에서 뺀다.
    treeshake: { removeDebugLogging: true },
  },
});
