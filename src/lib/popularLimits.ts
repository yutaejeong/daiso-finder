/**
 * 화면별 인기 순위 개수. 서버 컴포넌트(홈 page.tsx)와 클라이언트 훅
 * (`src/hooks/usePopular.ts`)이 같은 값을 써야 해서 SDK·서버 코드를 import 하지
 * 않는 이 파일에 둔다. `src/lib/popular.ts` 는 서버 전용 조회 코드를 끌고 오므로
 * 클라이언트에서 값으로 import 하면 안 된다.
 */

/** 홈 첫 화면의 "요즘 많이 찾는 매장" */
export const HOME_POPULAR_BRANCH_LIMIT = 8;

/** 매장 화면의 인기 상품 */
export const BRANCH_POPULAR_PRODUCT_LIMIT = 6;
