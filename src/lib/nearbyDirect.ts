/**
 * 상품 검색이 0건인 매장에서 가까운 직영점으로 이어 주는 순수 함수들.
 *
 * 처음에는 가맹·입점 매장(`directlyOperated: false`)만 대상이었다. 가맹점은 다이소몰에
 * 재고를 거의 공개하지 않아서, 2026-11 GA 기준 상품 검색 0건의 22% 가 결과가 한 번도
 * 나온 적 없는 가맹점에서 나왔다. 2026-12-13 GA 분석에서 직영점도 손난로(0건 75%)·
 * 충전기(62%) 같은 겨울 수요 상품이 자주 비어서 직영점의 0건에도 넓혔다.
 */
import type { SimplifiedBranch } from "@/app/api/branches/types";

export interface NearbyDirectBranch {
  branch: SimplifiedBranch;
  /** 좌표가 없는 매장끼리는 거리를 모른다 */
  distanceKm: number | null;
}

function hasCoordinates(branch: Pick<SimplifiedBranch, "lat" | "lng">) {
  // 다이소 매장 데이터에는 좌표가 0,0 으로 비어 있는 매장이 있다(예: 롯데마트시화점).
  return (
    Number.isFinite(branch.lat) &&
    Number.isFinite(branch.lng) &&
    !(branch.lat === 0 && branch.lng === 0)
  );
}

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * 근처 매장 검색(`/api/branches/search`)에 쓸 조건. 좌표 검색만 쓴다. 키워드
 * 검색은 검색어 로그 시트에 사람이 친 검색처럼 남기 때문이다. 좌표가 없으면 null.
 */
export function nearbySearchParams(
  branch: SimplifiedBranch,
): URLSearchParams | null {
  if (!hasCoordinates(branch)) return null;
  return new URLSearchParams({
    curLttd: String(branch.lat),
    curLitd: String(branch.lng),
    pageSize: "10",
  });
}

/** 후보 중 직영점만 골라 가까운 순으로 `limit` 곳. 자기 자신은 뺀다. */
export function pickNearbyDirectBranches(
  origin: SimplifiedBranch,
  candidates: SimplifiedBranch[],
  limit = 3,
): NearbyDirectBranch[] {
  const originHasCoordinates = hasCoordinates(origin);
  return candidates
    .filter(
      (candidate) =>
        candidate.code !== origin.code && candidate.directlyOperated === true,
    )
    .map((candidate) => ({
      branch: candidate,
      distanceKm:
        originHasCoordinates && hasCoordinates(candidate)
          ? haversineKm(origin, candidate)
          : null,
    }))
    .sort(
      (a, b) =>
        (a.distanceKm ?? Number.POSITIVE_INFINITY) -
        (b.distanceKm ?? Number.POSITIVE_INFINITY),
    )
    .slice(0, limit);
}

/**
 * 0건 화면에 가까운 직영점을 띄우는 이유. 띄우지 않을 때는 null.
 * - `no_stock_data`: 가맹·입점 매장이라 재고가 공개되지 않는다.
 * - `not_in_store`: 다이소몰에 그런 상품은 있는데(훑은 상품이 있다) 이 매장에 재고가 없다.
 * - `unknown`: 직영점인데 훑은 수를 모른다(상세를 보고 돌아와 캐시된 결과를 다시 본 경우).
 *
 * 훑은 상품이 0개면 다이소몰에 그런 상품이 아예 없다는 뜻이라(오타·합성어 등) 다른
 * 매장에서 찾아도 똑같이 0건이다. 그때는 직영점을 권하지 않는다.
 */
export type EmptyNearbyReason = "no_stock_data" | "not_in_store" | "unknown";

export function emptyNearbyReason({
  directlyOperated,
  scanned,
}: {
  /** 이 필드가 없던 시절의 매장 캐시(undefined)는 직영점처럼 다룬다. */
  directlyOperated?: boolean;
  /** 첫 페이지를 채우느라 훑어본 카탈로그 상품 수 */
  scanned?: number;
}): EmptyNearbyReason | null {
  if (directlyOperated === false) return "no_stock_data";
  if (scanned === undefined) return "unknown";
  return scanned > 0 ? "not_in_store" : null;
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`;
}
