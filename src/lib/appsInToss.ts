/**
 * 앱인토스(토스 앱 안의 미니앱) 번들이 이 서비스의 API 를 부를 때 필요한 값들.
 *
 * 미니앱은 별도 저장소(daiso-finder-apps-in-toss)의 정적 번들로 출시되고, 토스가 정한 출처
 * (`https://<appName>.apps.tossmini.com` 등)에서 열린다. 그래서 번들이 부르는
 * `/api/...` 는 다른 출처 요청이 되고, 아래 출처만 CORS 로 허용한다.
 * 출처 목록은 공식 문서(SDK 3.x 마이그레이션 · 자주 묻는 질문 "외부 API 호출 시
 * CORS 에러")를 따른다. 자세한 흐름은 docs/apps-in-toss.md 참고.
 *
 * 이 파일은 미들웨어(엣지 런타임)와 테스트가 함께 쓰므로 SDK·Node 전용 코드를
 * import 하지 않는다.
 */

/**
 * 앱인토스 콘솔에 등록하는 appName. 한 번 등록하면 바꿀 수 없고, 출처 도메인과
 * `intoss://<appName>` 딥링크가 모두 이 값으로 정해진다.
 * 미니앱 저장소의 `apps-in-toss.config.ts` 의 `appName` 과 같아야 한다.
 */
export const DEFAULT_APPS_IN_TOSS_APP_NAME = "daiso-finder";

/** 콘솔이 받아들이는 appName 모양(케밥 케이스) */
const APP_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * 콘솔에서 다른 appName 으로 등록하게 되면 배포 환경변수
 * `APPS_IN_TOSS_APP_NAME` 으로 덮어쓴다(쉼표로 여러 개, 예: 개발용 앱과 운영 앱).
 * 모양이 틀린 값은 버린다 — 출처 문자열에 그대로 들어가기 때문이다.
 */
export function appsInTossAppNames(
  raw: string | undefined = process.env.APPS_IN_TOSS_APP_NAME,
): string[] {
  const names = (raw ?? "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter((name) => APP_NAME_PATTERN.test(name));
  return names.length > 0 ? names : [DEFAULT_APPS_IN_TOSS_APP_NAME];
}

/**
 * 미니앱이 열리는 출처. SDK 3.1.0 이상은 `apps`/`private-apps`(QR 테스트),
 * 3.0.x 는 `web`/`private-web` 이다. 3.0.x 번들로 되돌릴 일이 생겨도 깨지지
 * 않게 문서 권고대로 네 가지를 모두 허용한다.
 */
export function appsInTossOrigins(appName: string): string[] {
  return [
    `https://${appName}.apps.tossmini.com`,
    `https://${appName}.private-apps.tossmini.com`,
    `https://${appName}.web.tossmini.com`,
    `https://${appName}.private-web.tossmini.com`,
  ];
}

export function isAppsInTossOrigin(
  origin: string | null | undefined,
  appNames: string[] = appsInTossAppNames(),
): boolean {
  if (!origin) return false;
  return appNames.some((name) => appsInTossOrigins(name).includes(origin));
}

/**
 * 미니앱 번들이 부르는 경로. 웹 화면 전용인 `/api/views`(조회 비콘)는 다른 출처
 * 요청을 일부러 버리므로 넣지 않는다.
 */
const CORS_PATHS = [
  /^\/api\/branches\/search$/,
  /^\/api\/branches\/[^/]+$/,
  /^\/api\/products$/,
  /^\/api\/products\/[^/]+$/,
  /^\/api\/popular\/(?:branches|products)$/,
];

export function isAppsInTossCorsPath(pathname: string): boolean {
  return CORS_PATHS.some((pattern) => pattern.test(pathname));
}

/** 미니앱이 검색어 수집에서 스스로를 밝히는 `x-search-source` 값 */
export const APPS_IN_TOSS_SEARCH_SOURCE = "toss";

/**
 * 허용한 출처에 붙이는 CORS 응답 헤더.
 * - `x-search-source` 를 보내므로 사전 요청(preflight)이 생긴다.
 * - 매장 검색은 고쳐 찾은 검색어를 응답 헤더로 알려 주므로 읽을 수 있게 연다.
 * - 쿠키·인증을 쓰지 않으므로 `Allow-Credentials` 는 두지 않는다.
 */
export function appsInTossCorsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Accept, Content-Type, x-search-source",
    "Access-Control-Expose-Headers":
      "x-search-relaxed-keyword, x-search-relaxed-step",
    "Access-Control-Max-Age": "600",
  };
}
