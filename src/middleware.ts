import { NextRequest, NextResponse } from "next/server";
import {
  appsInTossCorsHeaders,
  isAppsInTossCorsPath,
  isAppsInTossOrigin,
} from "@/lib/appsInToss";
import { appendVary } from "@/lib/vary";

/**
 * 앱인토스 미니앱(`*.apps.tossmini.com`)이 부르는 공개 API 에 CORS 를 연다.
 * 허용 출처가 아니면 헤더를 붙이지 않으므로 다른 웹사이트가 브라우저에서
 * 이 API 를 끌어다 쓰는 길은 지금처럼 막혀 있다. src/lib/appsInToss.ts 참고.
 */
function handleApiCors(request: NextRequest) {
  if (!isAppsInTossCorsPath(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const origin = request.headers.get("origin");
  const allowed = isAppsInTossOrigin(origin);

  if (request.method === "OPTIONS" && allowed && origin) {
    // 허용 출처의 사전 요청은 여기서 끝낸다. 그 밖의 OPTIONS 는 지금처럼
    // 라우트가 답한다.
    return new NextResponse(null, {
      status: 204,
      headers: { ...appsInTossCorsHeaders(origin), Vary: "Origin" },
    });
  }

  // 미들웨어는 CDN 캐시보다 앞에서 요청마다 돌므로 캐시된 응답(인기 목록의
  // s-maxage)에도 요청한 출처에 맞는 헤더가 붙는다. 여기서 `Vary: Origin` 을
  // 붙여도 Next 14 가 라우트 응답의 Vary 를 RSC 값으로 다시 써서 버려지므로
  // 두지 않는다(페이지의 Vary 와 같은 사정, CLAUDE.md 참고).
  const response = NextResponse.next();
  if (allowed && origin) {
    for (const [key, value] of Object.entries(appsInTossCorsHeaders(origin))) {
      response.headers.set(key, value);
    }
  }
  return response;
}

export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return handleApiCors(request);
  }

  const accept = request.headers.get("accept") ?? "";

  if (accept.includes("text/markdown")) {
    const url = request.nextUrl.clone();
    const originalPath = request.nextUrl.pathname;
    url.pathname = "/md";
    url.searchParams.set("path", originalPath);
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-daiso-markdown-path", originalPath);
    const rewritten = NextResponse.rewrite(url, {
      request: { headers: requestHeaders },
    });
    rewritten.headers.set("Vary", appendVary(rewritten.headers.get("Vary")));
    return rewritten;
  }

  // HTML 표현에는 Vary 를 붙이지 않는다. matcher 가 잡는 경로는 모두 앱 라우터
  // 페이지이고, Next 는 렌더 시점에 Vary 를 RSC 값들로 다시 쓰면서 미들웨어가
  // set/append 한 값을 버린다(rewrite 로 바꿔도 동일). 협상된 Markdown 쪽을
  // no-store 로 내려 두 표현이 공유 캐시에서 섞이지 않게 한다.
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next|md|monitoring|favicon|manifest|sitemap|robots|\\.well-known|.*\\..*).*)",
    // 앱인토스 미니앱이 부르는 API 만. 나머지 /api 경로는 위 함수가 그대로 통과시킨다.
    "/api/branches/:path*",
    "/api/products/:path*",
    "/api/products",
    "/api/popular/:path*",
  ],
};
