"use client";

import type { SimplifiedBranch } from "@/app/api/branches/types";
import { DaisoMallLink } from "@/components/DaisoMallLink";
import { daisoMallSearchUrl } from "@/lib/daisoMall";
import { trackEvent } from "@/lib/gtag";
import {
  type EmptyNearbyReason,
  formatDistance,
  nearbySearchParams,
  pickNearbyDirectBranches,
} from "@/lib/nearbyDirect";
import { searchKeywordToParams } from "@/lib/searchParams";
import { css } from "@styled-system/css";
import { IconChevronRight } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";

function useNearbyDirectBranches(branch: SimplifiedBranch, enabled: boolean) {
  const params = nearbySearchParams(branch);
  return useQuery({
    queryKey: ["nearby-direct", branch.code],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/branches/search?${params}`, {
        signal,
      });
      if (!response.ok) return [];
      const branches: SimplifiedBranch[] = await response.json();
      return pickNearbyDirectBranches(branch, branches);
    },
    enabled: enabled && params !== null,
    staleTime: 60 * 60 * 1000,
    meta: { suppressGlobalError: true },
  });
}

const keywordClass = css({ color: "var(--ink)" });

/** 0건 이유마다 다른 안내. 가맹점은 재고가 공개되지 않는 것이고, 직영점은 재고가 없는 것이다. */
function emptyCopy(
  reason: EmptyNearbyReason,
  branchName: string,
  keyword: string,
): { title: string; body: ReactNode } {
  const quoted = <strong className={keywordClass}>{keyword}</strong>;
  switch (reason) {
    case "no_stock_data":
      return {
        title: "이 매장은 재고 정보가 공개되지 않는 경우가 많아요",
        body: (
          <>
            <span>{branchName}</span>
            <span>
              은 가맹·입점 매장이라 다이소몰에 재고가 올라오지 않아요. ‘
            </span>
            {quoted}
            <span>’ 재고는 가까운 직영점에서 확인해 보세요.</span>
          </>
        ),
      };
    case "not_in_store":
      return {
        title: "이 매장에는 지금 재고가 없어요",
        body: (
          <>
            <span>‘</span>
            {quoted}
            <span>’ 상품은 다이소몰에 있지만 </span>
            <span>{branchName}</span>
            <span>
              에는 재고가 남아 있지 않아요. 가까운 직영점에서 같은 검색어로
              찾아보세요.
            </span>
          </>
        ),
      };
    case "unknown":
      return {
        title: "이 매장에서는 재고를 찾지 못했어요",
        body: (
          <>
            <span>{branchName}</span>
            <span>에서 ‘</span>
            {quoted}
            <span>
              ’ 재고가 있는 상품을 찾지 못했어요. 가까운 직영점에서 같은 검색어로
              찾아보세요.
            </span>
          </>
        ),
      };
  }
}

/**
 * 상품 검색이 0건일 때 "검색 결과가 없습니다" 대신 보여 준다. 같은 검색어를 들고
 * 가까운 직영점으로 넘어가게 한다. 이유(`reason`)는 `emptyNearbyReason()` 이 정한다.
 *
 * 가맹·입점 매장에서 누르면 `franchise_nearby_click`, 직영점에서 누르면
 * `empty_nearby_click` 이다. 가맹점 이벤트는 2026-11-30 부터 쌓인 추세를 끊지 않으려고
 * 이름을 그대로 둔다.
 */
export function EmptyResultNearbyStores({
  branch,
  keyword,
  reason,
}: {
  branch: SimplifiedBranch;
  keyword: string;
  reason: EmptyNearbyReason;
}) {
  const { data: nearby, isPending } = useNearbyDirectBranches(branch, true);
  const query = searchKeywordToParams(keyword).toString();
  const copy = emptyCopy(reason, branch.name, keyword);

  return (
    <section
      role="status"
      aria-live="polite"
      className={`card ${css({
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        padding: "16px",
      })}`}
    >
      <div
        className={css({
          display: "flex",
          flexDirection: "column",
          gap: "4px",
        })}
      >
        <h2
          className={css({
            margin: 0,
            fontSize: "1rem",
            fontWeight: 800,
            color: "var(--ink)",
            wordBreak: "keep-all",
          })}
        >
          {copy.title}
        </h2>
        <p
          className={css({
            margin: 0,
            fontSize: "0.875rem",
            lineHeight: 1.6,
            color: "var(--ink-2)",
            wordBreak: "keep-all",
          })}
        >
          {copy.body}
        </p>
      </div>

      {isPending ? (
        <p
          key="loading"
          className={css({
            margin: 0,
            fontSize: "0.875rem",
            color: "var(--muted)",
          })}
        >
          가까운 직영점을 찾는 중이에요…
        </p>
      ) : nearby && nearby.length > 0 ? (
        <ul
          key="list"
          className={css({
            margin: 0,
            padding: 0,
            listStyle: "none",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          })}
        >
          {nearby.map(({ branch: target, distanceKm }, index) => (
            <li key={target.code}>
              <Link
                href={`/branch/${target.code}${query ? `?${query}` : ""}`}
                prefetch={false}
                onClick={() =>
                  reason === "no_stock_data"
                    ? trackEvent("franchise_nearby_click", {
                        branch_code: branch.code,
                        to_branch_code: target.code,
                        keyword,
                        result_position: index + 1,
                        result_count: nearby.length,
                      })
                    : trackEvent("empty_nearby_click", {
                        branch_code: branch.code,
                        to_branch_code: target.code,
                        keyword,
                        result_position: index + 1,
                        result_count: nearby.length,
                        empty_reason: reason,
                      })
                }
                className={css({
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  minHeight: "48px",
                  padding: "8px 12px",
                  borderRadius: "var(--radius)",
                  border: "1px solid var(--line)",
                  backgroundColor: "var(--surface)",
                  color: "var(--ink)",
                  textDecoration: "none",
                  "@media (hover: hover)": {
                    "&:hover": { borderColor: "var(--line-strong)" },
                  },
                })}
              >
                <span className={css({ flex: 1, minWidth: 0 })}>
                  <strong
                    className={css({ display: "block", fontSize: "0.9375rem" })}
                  >
                    {target.name}에서 찾기
                  </strong>
                  <span
                    className={css({
                      display: "block",
                      fontSize: "0.8125rem",
                      color: "var(--muted)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    })}
                  >
                    {distanceKm !== null && (
                      <span>{formatDistance(distanceKm)} · </span>
                    )}
                    <span>{target.address}</span>
                  </span>
                </span>
                <IconChevronRight
                  aria-hidden="true"
                  width={18}
                  height={18}
                  className={css({ flexShrink: 0, color: "var(--muted)" })}
                />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p key="none" className={css({ margin: 0, fontSize: "0.875rem" })}>
          <Link
            href="/" prefetch={false}
            className={css({
              color: "var(--brand)",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
            })}
          >
            다른 매장 고르기
          </Link>
        </p>
      )}

      <div
        className={css({
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          paddingTop: "12px",
          borderTop: "1px solid var(--line)",
        })}
      >
        <p
          className={css({
            margin: 0,
            fontSize: "0.875rem",
            color: "var(--ink-2)",
            wordBreak: "keep-all",
          })}
        >
          매장에 가지 않고 온라인으로 주문할 수도 있어요.
        </p>
        <DaisoMallLink
          href={daisoMallSearchUrl(keyword)}
          eventParams={{
            source: "empty_search",
            branch_code: branch.code,
            keyword,
            empty_reason: reason,
          }}
        >
          <span>다이소몰에서 ‘</span>
          <span>{keyword}</span>
          <span>’ 찾기</span>
        </DaisoMallLink>
      </div>
    </section>
  );
}
