/**
 * 브라우저에서 실행되는 Sentry 초기화. 이 파일은 Sentry 웹팩 플러그인이
 * 클라이언트 번들 맨 앞에 끼워 넣는다(파일 이름을 바꾸면 안 된다).
 *
 * 공통 옵션은 `src/lib/sentry.ts` 가 만든다. DSN 이 없으면 꺼진 채로 둔다.
 */

import * as Sentry from "@sentry/nextjs";
import { CLIENT_ALLOW_URLS, baseSentryOptions } from "@/lib/sentry";

// 세션 리플레이는 기본으로 켜지 않는다. 번들이 커지고 화면에 검색어가 그대로
// 찍히므로, 필요해지면 docs/sentry.md 의 안내대로 integrations 에 추가한다.
Sentry.init({
  ...baseSentryOptions(),
  // 브라우저가 끼워 넣은 스크립트에서 난 오류는 받지 않는다. 서버 쪽 프레임은
  // `/_next/` 경로가 아니므로 이 옵션은 브라우저 설정에만 둔다.
  allowUrls: CLIENT_ALLOW_URLS,
  // 세션 집계(Release Health)는 페이지를 열거나 옮길 때마다 `/monitoring` 요청을
  // 하나씩 보내 CDN 요청 수를 늘린다. 방문 집계는 GA4 가 하므로 끈다. 오류와
  // 트레이스는 그대로 올라간다(docs/vercel-cost.md).
  integrations: (defaults) =>
    defaults.filter((integration) => integration.name !== "BrowserSession"),
});
