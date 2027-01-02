# Vercel 사용량 줄이기

2026-12-30 12:00 ~ 2027-01-02 00:00 UTC 의 `vercel metrics` 실측을 근거로 한다.

## 왜 CDN 요청 수를 먼저 보나

Pro 플랜의 Flat Rate CDN 은 **월 100만 요청**까지 포함이고, 한 주기 합계가 넘으면 다음
주기부터 상위 단계(월 $20 추가)로 올라갈 수 있다. 함수·이미지·빌드 비용은 매달 포함된
$20 크레딧에서 먼저 빠지므로, 실제 청구액에 먼저 닿는 것은 CDN 요청 수다. 캐시 적중과
304 도 한 건으로 센다.

## 적용한 것

| 원인 | 실측 | 조치 |
|---|---|---|
| 목록의 `<Link>` prefetch | RSC prefetch 7,971건(CDN 의 약 10%). 상품 페이지 함수 호출 5,676건 중 5,314건 | 매장·상품 목록 링크에 `prefetch={false}` |
| Sentry 세션 집계 | `/monitoring` 7,220건(약 9%, 오류·트레이스 포함) | 브라우저의 `BrowserSession` 통합 제거 |
| 헤더·푸터·로고·장바구니 링크 prefetch | 2,776건(약 3.4%) | 모든 `<Link>` 에 `prefetch={false}` |
| 아이콘·로고·manifest 재검증 | `max-age=0` 이라 방문마다 요청 | `Cache-Control` 지정(`next.config.js`) |
| 이미지 재변환 | 7일간 `/_next/image` 가 MISS 6,455 · STALE 6,316 · HIT 3,829 | `images.minimumCacheTTL` 31일, 48·64px 폭 제거 |

## 지켜야 할 것

- `<Link>` 를 새로 만들면 `prefetch={false}` 를 붙인다(`tests/vercelCost.test.mjs` 가 지킨다).
  정적 페이지도 CDN 요청으로 세고, 상품 페이지는 prefetch 한 건이 함수 호출 한 건이다.
- `favicon.ico` 는 `public/` 에 둔다. `src/app/` 에 두면 Next 가 `max-age=0` 으로 내려
  `next.config.js` 의 캐시 헤더가 듣지 않는다.
- `unoptimized` 로 바꾸지 않는다. 다이소 원본 사진은 평균 1.2MB 다.
- 상품 페이지를 ISR 로 바꾸는 것은 이득이 적다. 매장 × 상품 조합이라 적중률이 낮고
  ISR 쓰기가 늘어난다.
