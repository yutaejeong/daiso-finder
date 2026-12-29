# API 요청 한도

2026-12-08, AWS 의 여러 IP 에서 `User-Agent: node` 클라이언트가 같은 상품 ID 에 매장 코드만
바꿔 가며 `/api/products/[id]` 와 `/api/branches/search` 를 긁어 갔다. 상세 한 번이 다이소 호출
4~5번으로 불어나서 다이소가 사전 인증(`/auth/request`)을 거부했고(`Daiso API 인증에 실패했습니다`),
그동안 상세 응답은 200 `stock: 0` 으로 나가 사용자에게 품절처럼 보였다.

## 앱 안의 한도 (`src/lib/rateLimit.ts`, `src/middleware.ts`)

| 대상 | 자동화 클라이언트 | 브라우저(`Mozilla/` UA) |
|---|---|---|
| `/api/products/[id]`, IP 당 | 분당 30 | 분당 120 |
| `/api/products`, IP 당 | 분당 30 | 분당 120 |
| `/api/branches/*`, IP 당 | 분당 60 | 분당 240 |
| `/api/cart-import`, IP 당 | 분당 10 | 분당 40 |
| `/api/products/[id]`, **상품 하나당 전체** | 분당 20 | 제한 없음 |

- 넘으면 라우트까지 가지 않고 429 `rate_limited` + `Retry-After` 로 끝난다(다이소 호출 0회).
- 상품당 한도는 IP 를 돌려 쓰는 스크래퍼를 잡기 위한 것이다. 브라우저는 국내 통신사 CGNAT 때문에
  IP 를 공유하므로 IP 한도를 4배로 준다.
- 카운터는 미들웨어 인스턴스 메모리에 있어 리전·인스턴스마다 따로 센다. 전역 한도가 아니라
  다이소로 가는 증폭을 끊는 1차 방어선이다.
- `/api/mcp` 는 자기 API 를 서버에서 `fetch` 로 다시 부르므로 MCP 도구 호출도 Vercel(AWS) IP 로
  들어와 자동화 클라이언트 한도를 받는다. UA 는 `daiso-finder-mcp`(`MCP_SELF_FETCH_USER_AGENT`)다.
- `/api/cart-import`(다이소몰 장바구니 가져오기)는 요청 하나가 상품 10개까지 조회해 다이소를 최대
  22번 부른다(인증 1 + 재고 1 + 상품 정보 10 + 진열 10). 다이소에 상품 정보를 묶어서 주는 API 가
  없어서다. 화면은 상품을 50개까지만 받고 10개씩 차례로 보낸다.
- 긴급히 끄려면 Vercel 환경 변수 `API_RATE_LIMIT=off` 를 넣고 재배포한다.

### 클라이언트별 한도 (`CLIENT_POLICIES`)

분당 한도는 순간 폭주만 막는다. 분당 한도 안에서 온종일 부르는 클라이언트는 User-Agent 이름으로
골라 더 긴 창의 한도를 건다. 모든 IP 와 경로를 합쳐 센다. 429 본문의 `error`·`message`·`hint` 에
이유와 고칠 방법을 적어 그쪽 개발자나 에이전트가 읽게 한다. Vercel Firewall 규칙으로는 본문을
바꿀 수 없어 앱에서 한다.

| User-Agent | 한도 | 이유 |
|---|---|---|
| `DonghaeDaisoWatch` | 10분에 10회 | 하루 약 4,500회(비브라우저 호출의 약 80%, 2026-12-29). 매장 4곳(10489·11255·11016·10570)을 상품마다 따로 조회한다. 10489 로 한 번 부르면 나머지는 `otherBranches` 에 나온다 |

- 카운터가 인스턴스 메모리에 있어 실제로는 한도보다 조금 더 통과할 수 있다.
- 이름을 바꾸면 피할 수 있다. 그때는 일반 한도가 걸린다.
- 호출이 줄면 항목을 지운다.

## 사전 인증 차단기 (`src/lib/daisoStock.ts`)

`/auth/request` 가 실패하면 15초(`PRE_AUTH_FAILURE_COOLDOWN_MS`) 동안 다이소에 다시 묻지 않고
같은 오류로 바로 끝낸다. 요청마다 다시 두드리면 다이소 쪽 차단이 길어진다.
`/api/products/[id]` 는 재고 조회 실패를 더 이상 삼키지 않고 `upstream_error` 로 답한다.

## Vercel Firewall (엣지 요청 자체를 줄이기)

앱 한도는 함수 실행과 다이소 호출을 막지만, 요청은 이미 엣지에 도착한 뒤라 CDN 엣지 요청 수는
줄지 않는다. 그건 Vercel Firewall 규칙으로 막는다. 규칙은 대시보드(프로젝트 → Firewall → Rules)에만
있고 저장소에는 없으니, 바꾸면 이 표도 같이 고친다. 2026-12-08 게시본(버전 #3):

| 규칙 | 조건 | 한도 (키: IP, Fixed Window) |
|---|---|---|
| Rate limit API requests from Node.js | Request Path `Matches expression` `^/api/(products\|branches)(/\|$)` **AND** User Agent `Contains` `node` | 60초에 10회 → 429 |
| Rate limit product polling by non-browser clients | Request Path `Starts with` `/api/products/` **AND** User Agent `Does not contain` `Mozilla` | 60초에 30회 → 429 |

- 방화벽 429 는 본문이 `Too Many Requests` 텍스트이고 `X-Vercel-Mitigated: deny` 가 붙는다(JSON 아님).
- 두 번째 규칙은 이름을 붙인 스크립트(예: `daiso-personal-tool`, Cloudflare IP)까지 잡는다.
  브라우저와 웹 UI 는 UA 에 `Mozilla` 가 있어 영향이 없다.
- 첫 번째 규칙이 UA 에 `node` 가 들어 있는지로 판별하므로, 우리 클라이언트는 그 단어 없는 UA 를 보낸다:
  CLI 는 1.1.0 부터 `daiso-finder-cli/<버전>`, MCP 자기 호출은 `daiso-finder-mcp`. 둘 다 테스트가 지킨다.
  1.1.0 이전 CLI 는 아직 `node` 로 나가 분당 10회를 받는다.
- 짧은 시간에 수백 건을 한 IP 에서 보내면(규칙 검증 포함) Vercel 시스템 규칙이 그 IP 에 Challenge 를
  걸어 브라우저 외 요청이 한동안 403 이 된다(Firewall → Persistent Actions). 검증은 몇십 건으로 끝낸다.

주의: User Agent 가 `node` 이거나 AS Number 가 Amazon(16509, 14618)인 요청을 통째로 `Deny` 하면
1.1.0 이전 `daiso-finder-cli` 사용자가 함께 막힌다. Deny 대신 Rate Limit 을 쓴다.

## 함수 호출 급증 (2026-12-29)

Vercel 이 `Function invocation volume spike` 를 알렸다. Sentry 트레이스(표본 10% 추정치)로 본 원인은 둘이다.

| 원인 | 규모 | 조치 |
|---|---|---|
| ClaudeBot 이 사이트맵의 매장 페이지를 한꺼번에 크롤링. `/branch/[code]` 가 요청마다 렌더링됐다 | 19:49~19:54 KST 에 약 1,800건, 최대 분당 약 650건 | 매장 페이지 ISR(7일), 사이트맵 매장 항목의 `lastmod` 제거, robots.txt `Crawl-delay: 1` |
| `GET /api/mcp` 가 SSE 스트림을 열고 60초 뒤 끊어 `codex-mcp-client` 가 끝없이 재연결 | 12-28 부터 하루 약 1만 3천 건(평소의 약 10배), 건당 60초 | SSE GET 에 405(MCP 스펙의 "스트림 없음") |

페이지 요청마다 돌던 미들웨어도 `Accept: text/markdown` 일 때만 돌게 했다(`has` 조건).

- ISR 캐시는 배포하면 비므로 배포 직후 첫 크롤링은 매장마다 함수를 한 번씩 부른다.
- `Crawl-delay` 는 지키는 크롤러에만 듣는다. 안 지키는 크롤러가 문제면 Vercel Firewall 에서 막는다.
