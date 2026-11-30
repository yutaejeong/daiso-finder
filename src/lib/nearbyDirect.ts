/**
 * 가맹·입점 매장(`directlyOperated: false`)에서 상품을 찾는 사람을 가까운 직영점으로
 * 이어 주는 순수 함수들. 가맹점은 다이소몰에 재고를 거의 공개하지 않아서, 2026-11
 * GA 기준 상품 검색 0건의 22% 가 결과가 한 번도 나온 적 없는 가맹점에서 나왔다.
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

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`;
}
