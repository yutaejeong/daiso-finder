# 앱인토스(토스 앱 미니앱) — 서버 쪽

다이소 파인더는 토스 앱 안의 미니앱으로도 나간다. 미니앱 번들(화면)은 별도 저장소
**[`daiso-finder-apps-in-toss`](https://github.com/yutaejeong/daiso-finder-apps-in-toss)** 에 있고, 토스 디자인 시스템(TDS)으로 그린 Vite + React
정적 SPA 다. 콘솔 등록 절차·출시 체크리스트 대응·콘솔 입력 초안도 그 저장소의
`docs/registration.md` 에 있다.

이 저장소가 맡는 것은 미니앱이 부르는 **공개 API 와 그 CORS** 뿐이다. 미니앱 전용 서버는
없다.

```
토스 앱 ── WebView ── https://daiso-finder.apps.tossmini.com   ← daiso-finder-apps-in-toss 의 .ait 번들
                          │  fetch (CORS, x-search-source: toss)
                          ▼
                     https://www.daiso-finder.kr/api/...        ← 이 저장소(Next.js, Vercel)
                          │
                          ▼
                       다이소몰 API
```

## 왜 Next 앱을 그대로 올리지 않나

비게임 출시 가이드의 "보안 및 안정성" 항목 때문이다.

- **SSR 금지** — CSR 또는 SSG 만 된다. 이 사이트는 ISR·API 라우트·미들웨어를 쓴다.
- **토스 도메인 밖 렌더링 금지** — 사이트를 WebView/iframe 으로 감싸거나
  `location.replace` 로 넘기는 방식은 반려된다. 번들이 `*.tossmini.com` 에서 직접
  그려야 한다.
- 토스 앱 안의 화면은 TDS 로 그리는 것이 권장된다. 웹 화면(PandaCSS·자체 토큰)과
  디자인 시스템이 달라서 코드를 나눴다.

그래서 화면은 정적 번들로 따로 만들고, 데이터는 이 서버의 공개 API 로 받는다
(자주 묻는 질문 "서버 사용이 꼭 필요한가요?").

## CORS

`src/middleware.ts` 가 `src/lib/appsInToss.ts` 의 출처에만 CORS 를 연다. 그 밖의 출처에는
헤더를 붙이지 않으므로 다른 웹사이트가 브라우저에서 이 API 를 끌어다 쓰는 길은 지금처럼
막혀 있다. `*` 로 넓히지 않는다.

| 환경변수 | 설명 |
| --- | --- |
| `APPS_IN_TOSS_APP_NAME` | 콘솔에 등록한 appName. 쉼표로 여러 개(예: `daiso-finder,daiso-finder-dev`). 비우면 `daiso-finder`. |

허용 출처는 appName 마다 공식 문서
([SDK 3.x](https://developers-apps-in-toss.toss.im/documentation/integration/sdk-3.x.md),
[자주 묻는 질문](https://developers-apps-in-toss.toss.im/guide/faq.md) "외부 API 호출 시 CORS
에러")의 네 가지다.

- `https://<appName>.apps.tossmini.com` — 실제 서비스(SDK 3.1.0+)
- `https://<appName>.private-apps.tossmini.com` — 콘솔 QR 테스트(SDK 3.1.0+)
- `https://<appName>.web.tossmini.com`, `https://<appName>.private-web.tossmini.com` — SDK 3.0.x 번들

CORS 가 열리는 경로는 미니앱이 부르는 것뿐이다: `/api/branches/search`,
`/api/branches/{code}`, `/api/products`, `/api/products/{id}`,
`/api/popular/{branches,products}`. 미니앱이 새 API 를 부르게 되면 `CORS_PATHS` 와
미들웨어 `matcher` 를 함께 넓힌다.

- 허용 출처의 사전 요청(OPTIONS)은 미들웨어가 204 로 끝낸다. 미니앱이
  `x-search-source` 헤더를 보내므로 사전 요청이 생긴다.
- 매장 검색의 고쳐 찾은 검색어(`x-search-relaxed-keyword`/`-step`)를 읽을 수 있게
  `Access-Control-Expose-Headers` 로 연다.
- `Vary: Origin` 은 라우트 응답에서는 Next 14 가 RSC 값으로 덮어써서 붙지 않는다. 대신
  미들웨어가 CDN 캐시보다 앞에서 요청마다 돌기 때문에 캐시된 인기 목록에도 요청한 출처의
  헤더가 붙는다.
- 쿠키·인증을 쓰지 않으므로 `Access-Control-Allow-Credentials` 는 두지 않는다.

배포 후 확인:

```bash
curl -si -X OPTIONS \
  -H "Origin: https://daiso-finder.private-apps.tossmini.com" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: x-search-source" \
  "https://www.daiso-finder.kr/api/branches/search" | grep -i access-control
```

미니앱의 QR 테스트는 이 변경이 운영에 나간 뒤에 해야 API 가 열린다.

## appName

콘솔에 등록하는 appName 은 한 번 정하면 바꿀 수 없고, 번들 출처와 `intoss://<appName>`
딥링크가 이 값으로 정해진다. 서버 기본값(`DEFAULT_APPS_IN_TOSS_APP_NAME = "daiso-finder"`)과
미니앱 저장소의 `apps-in-toss.config.ts` 가 같아야 한다. 다른 이름으로 등록했다면 둘을 함께
바꾸거나 `APPS_IN_TOSS_APP_NAME` 으로 덮어쓴다.

## 검색어·조회 수집

- 미니앱은 검색 요청에 `x-search-source: toss` 를 붙여서 시트에 `toss` 유입 경로로
  남는다(`docs/search-logs.md`).
- 미니앱은 `/api/views` 조회 비콘을 보내지 않는다(서버가 다른 출처 비콘을 버린다). 그래서
  인기 매장·상품 순위는 지금처럼 웹 조회로만 만들어진다.
- 미니앱에는 GA4·Sentry 를 넣지 않았다. 토스 콘솔 대시보드가 기본 지표를 준다.
