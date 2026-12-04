# 다이소 파인더 — 앱인토스 미니앱

토스 앱 안에서 열리는 다이소 파인더 정적 번들이다. 루트 Next.js 앱과 따로 설치·빌드한다.
등록 절차, 출시 체크리스트 대응, 콘솔 입력 초안은 [`../docs/apps-in-toss.md`](../docs/apps-in-toss.md) 에 있다.

```bash
pnpm install
pnpm dev        # http://localhost:5173 (AIT devtools 로 SDK 모킹)
pnpm build      # dist/ + daiso-finder.ait
pnpm deploy     # 콘솔 업로드 (AIT_API_KEY 필요)
```

- `apps-in-toss.config.ts` — appName, 위치 권한, 네비게이션 바, WebView 옵션
- `src/api.ts` — 배포 사이트 API 호출(검색어 수집 표식 `x-search-source: toss`)
- `src/screens/` — 홈 / 매장 / 상품 화면
- `assets/` — 콘솔에 올릴 로고(600×600)와 스크린샷(636×1048)
