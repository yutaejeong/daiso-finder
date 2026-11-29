"use client";

import { useQuery } from "@tanstack/react-query";
import type {
  PopularBranch,
  PopularList,
  PopularProductList,
} from "@/lib/popular";
import {
  BRANCH_POPULAR_PRODUCT_LIMIT,
  HOME_POPULAR_BRANCH_LIMIT,
} from "@/lib/popularLimits";

/**
 * 인기 순위는 매시간 갱신되고 화면의 부가 정보다. 탭 복귀나 재마운트마다 다시
 * 부르지 않고, 실패해도 오류 화면 없이 목록만 비운다.
 */
const POPULAR_QUERY_OPTIONS = {
  staleTime: 10 * 60 * 1000,
  gcTime: 30 * 60 * 1000,
  refetchOnWindowFocus: false,
  retry: false,
  meta: { suppressGlobalError: true },
} as const;

async function fetchList<L>(path: string): Promise<L> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`인기 순위를 불러오지 못했습니다. (${response.status})`);
  }
  return response.json();
}

/** 서버가 HTML 에 미리 그려 넣은 인기 순위와 그 순위를 읽은 시각(ms). */
export interface InitialPopular<L> {
  list: L;
  fetchedAt: number;
}

/**
 * 최근 많이 본 매장. `enabled` 가 false 면 요청하지 않는다.
 *
 * `initial` 은 홈 page.tsx 가 서버에서 읽어 넘긴 값이다. 그대로 첫 렌더에 쓰므로
 * 하이드레이션을 기다리지 않고 목록이 HTML 에 들어 있고, 읽은 시각이 staleTime 을
 * 넘었으면 React Query 가 뒤에서 조용히 새로 받는다.
 */
export function usePopularBranches(
  enabled: boolean,
  limit = HOME_POPULAR_BRANCH_LIMIT,
  initial?: InitialPopular<PopularList<PopularBranch>> | null,
) {
  return useQuery<PopularList<PopularBranch>>({
    queryKey: ["popular", "branches", limit],
    queryFn: () => fetchList(`/api/popular/branches?limit=${limit}`),
    enabled,
    initialData: initial?.list,
    initialDataUpdatedAt: initial?.fetchedAt,
    ...POPULAR_QUERY_OPTIONS,
  });
}

/** 한 매장에서 최근 많이 본 상품. 순위가 없는 매장은 전체 인기 상품이 온다. */
export function usePopularProducts(
  branchCode: string,
  enabled: boolean,
  limit = BRANCH_POPULAR_PRODUCT_LIMIT,
) {
  return useQuery<PopularProductList>({
    queryKey: ["popular", "products", branchCode, limit],
    queryFn: () =>
      fetchList(
        `/api/popular/products?branchCode=${encodeURIComponent(branchCode)}&limit=${limit}`,
      ),
    enabled,
    ...POPULAR_QUERY_OPTIONS,
  });
}
