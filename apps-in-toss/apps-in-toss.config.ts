import { defineConfig } from "@apps-in-toss/web-framework/config";

/**
 * 앱인토스 미니앱 설정. 형식은 공식 문서 "기존 웹 프로젝트에 SDK 연동하기"·
 * "WebView의 속성 제어하기"·"네비게이션 바 설정"을 따른다(SDK 3.x).
 * https://developers-apps-in-toss.toss.im/ai-vibe-coding/tutorials/webview.md
 */
export default defineConfig({
  // 콘솔에 등록한 appName 과 반드시 같아야 업로드된다. 한 번 등록하면 바꿀 수 없고,
  // `intoss://daiso-finder` 딥링크와 번들 출처(https://daiso-finder.apps.tossmini.com)
  // 가 이 값으로 정해진다. 다른 이름으로 등록했다면 여기와 서버의
  // APPS_IN_TOSS_APP_NAME(src/lib/appsInToss.ts) 을 함께 바꾼다.
  appName: "daiso-finder",
  // "내 주변 매장" 에서 Device.getLocation 을 쓴다. 권한은 버튼을 누를 때만 묻고,
  // 거부해도 매장 이름 검색은 그대로 된다(비게임 출시 가이드).
  permissions: [{ name: "geolocation", access: "access" }],
  navigationBar: {
    // 하위 화면(매장·상품)에서 돌아갈 수 있게 토스 공통 뒤로가기 버튼을 쓴다.
    // 화면 안에 자체 뒤로가기 버튼은 두지 않는다(둘이 함께 보이면 반려 사유).
    withBackButton: true,
    // 앱 이름·로고는 콘솔에 등록한 값으로 네비게이션 바가 그린다.
    withTitle: true,
  },
  webView: {
    // 목록 끝에서 당겨 새로고침하면 검색 중이던 화면이 처음으로 돌아가 버린다.
    pullToRefreshEnabled: false,
    overScrollMode: "content",
  },
  webBundleDir: "dist",
});
