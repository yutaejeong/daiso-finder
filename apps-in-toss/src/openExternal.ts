import { Device } from "@apps-in-toss/web-framework";

/**
 * 토스 밖(지도 앱 등)으로 여는 링크. 미니앱 WebView 안에서 다른 사이트를 띄우는
 * 것은 출시 가이드 위반이므로 SDK 로 기기 브라우저·앱에 넘긴다. 서비스 오픈
 * 정책 2-2 의 "단순 정보 확인을 위한 타사 웹사이트 이동" 에 해당하는 용도에만
 * 쓴다. 브라우저 개발 환경처럼 브리지가 없으면 새 창으로 연다.
 */
export async function openExternal(url: string) {
  try {
    await Device.openURL(url);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

/** 매장 위치를 네이버 지도 검색으로 연다. */
export function naverMapSearchUrl(query: string) {
  return `https://map.naver.com/p/search/${encodeURIComponent(query)}`;
}
