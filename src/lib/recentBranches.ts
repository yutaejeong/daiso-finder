/**
 * 최근 본 매장 저장 키와, 홈 첫 화면에서 그 줄의 자리를 미리 잡아 두는 장치.
 *
 * 최근 본 매장은 localStorage 에 있어서 서버는 모르고, 클라이언트도 하이드레이션이
 * 끝난 뒤에야 읽는다. 그사이 서버가 그려 둔 인기 매장 목록이 먼저 보이다가 칩 줄이
 * 끼어들면 검색창과 목록 전체가 아래로 밀린다(CLS). 그래서 HTML 을 읽는 도중에
 * 도는 짧은 인라인 스크립트(`RECENT_BRANCHES_BOOT_SCRIPT`)가 저장된 매장이 있는지만
 * 보고 `<html>` 에 표식을 달고, globals.css 의 `.recent-branches-slot` 이 그 표식이
 * 있을 때 빈 자리를 칩 줄 높이만큼 비워 둔다.
 *
 * 이 파일은 서버 컴포넌트(홈 page.tsx)와 클라이언트 훅이 함께 쓰므로 "use client"
 * 를 붙이지 않는다.
 */

export const RECENT_BRANCHES_STORAGE_KEY = "recent-branches";

/** 저장된 최근 매장이 있을 때 `<html>` 에 다는 속성 */
export const RECENT_BRANCHES_FLAG = "data-recent-branches";

/**
 * 첫 페인트 전에 실행되는 인라인 스크립트. 무엇이 실패해도 조용히 넘어간다
 * (자리를 못 잡으면 예전처럼 칩 줄이 나중에 끼어들 뿐이다).
 */
export const RECENT_BRANCHES_BOOT_SCRIPT = `try{var r=JSON.parse(localStorage.getItem(${JSON.stringify(
  RECENT_BRANCHES_STORAGE_KEY,
)})||"[]");if(Array.isArray(r)&&r.length>0)document.documentElement.setAttribute(${JSON.stringify(
  RECENT_BRANCHES_FLAG,
)},"")}catch(e){}`;

/** 목록이 바뀔 때 표식을 실제 목록에 맞춘다. 마지막 칩을 지우면 빈자리도 거둔다. */
export function syncRecentBranchesFlag(count: number) {
  if (typeof document === "undefined") return;
  document.documentElement.toggleAttribute(RECENT_BRANCHES_FLAG, count > 0);
}
