/**
 * 매장에 재고가 없을 때 넘겨 보낼 다이소몰(온라인몰) 주소.
 *
 * 두 경로 모두 2026-12-14 에 실제로 열어 확인했다(HTML 200).
 * - 상품 상세: `/pd/pdr/SCR_PDR_0001?pdNo=` — 매장 재고 API 의 상품 번호와 같은 값이다.
 * - 검색 결과: `/ds/dst/SCR_DST_0015?searchTerm=` — 다이소몰 헤더 검색창이 보내는 화면.
 *   `/ssn/search/Search` 는 이름이 비슷하지만 JSON API 라 사람에게 보여 줄 수 없다.
 */
export const DAISO_MALL_ORIGIN = "https://www.daisomall.co.kr";

export function daisoMallProductUrl(productId: string): string {
  const params = new URLSearchParams({ pdNo: productId });
  return `${DAISO_MALL_ORIGIN}/pd/pdr/SCR_PDR_0001?${params.toString()}`;
}

export function daisoMallSearchUrl(keyword: string): string {
  const params = new URLSearchParams({ searchTerm: keyword.trim() });
  return `${DAISO_MALL_ORIGIN}/ds/dst/SCR_DST_0015?${params.toString()}`;
}
