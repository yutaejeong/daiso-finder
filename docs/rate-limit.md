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
| `/api/products/[id]`, **상품 하나당 전체** | 분당 20 | 제한 없음 |

- 넘으면 라우트까지 가지 않고 429 `rate_limited` + `Retry-After` 로 끝난다(다이소 호출 0회).
- 상품당 한도는 IP 를 돌려 쓰는 스크래퍼를 잡기 위한 것이다. 브라우저는 국내 통신사 CGNAT 때문에
  IP 를 공유하므로 IP 한도를 4배로 준다.
- 카운터는 미들웨어 인스턴스 메모리에 있어 리전·인스턴스마다 따로 센다. 전역 한도가 아니라
  다이소로 가는 증폭을 끊는 1차 방어선이다.
- `/api/mcp` 는 자기 API 를 서버에서 `fetch` 로 다시 부르므로 MCP 도구 호출도 Vercel(AWS) IP,
  `node` UA 로 들어와 같은 한도를 받는다.
- 긴급히 끄려면 Vercel 환경 변수 `API_RATE_LIMIT=off` 를 넣고 재배포한다.

## 사전 인증 차단기 (`src/lib/daisoStock.ts`)

`/auth/request` 가 실패하면 15초(`PRE_AUTH_FAILURE_COOLDOWN_MS`) 동안 다이소에 다시 묻지 않고
같은 오류로 바로 끝낸다. 요청마다 다시 두드리면 다이소 쪽 차단이 길어진다.
`/api/products/[id]` 는 재고 조회 실패를 더 이상 삼키지 않고 `upstream_error` 로 답한다.

## Vercel Firewall (엣지 요청 자체를 줄이기)

앱 한도는 함수 실행과 다이소 호출을 막지만, 요청은 이미 엣지에 도착한 뒤라 CDN 엣지 요청 수는
줄지 않는다. 그건 Vercel Firewall 규칙으로 막는다(대시보드 → 프로젝트 → Firewall → Configure
→ New Rule).

- **If** Request Path `Matches expression` `^/api/(products|branches)/` **AND**
  User Agent `Equals` `node`
- **Then** Rate Limit, Fixed Window 60s, 30 requests, key `IP Address`, follow-up action `Deny`

주의: User Agent 가 `node` 이거나 AS Number 가 Amazon(16509, 14618)인 요청을 통째로 `Deny` 하면
자기 자신을 부르는 `/api/mcp` 와 `daiso-finder-cli`(Node `fetch`, UA `node`)도 함께 막힌다.
Deny 대신 Rate Limit 을 쓴다.
