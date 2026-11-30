"use client";

import type { SimplifiedBranch } from "@/app/api/branches/types";
import { trackEvent } from "@/lib/gtag";
import {
  formatDistance,
  nearbySearchParams,
  pickNearbyDirectBranches,
} from "@/lib/nearbyDirect";
import { searchKeywordToParams } from "@/lib/searchParams";
import { css } from "@styled-system/css";
import { IconChevronRight, IconInfoCircle } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

const noticeClass = css({
  margin: 0,
  display: "flex",
  alignItems: "flex-start",
  gap: "8px",
  padding: "10px 12px",
  borderRadius: "var(--radius)",
  backgroundColor: "var(--surface-2)",
  color: "var(--ink-2)",
  fontSize: "0.875rem",
  lineHeight: 1.5,
  wordBreak: "keep-all",
});

/** 가맹·입점 매장 화면 위쪽, 주소 아래에 붙는 한 줄 안내 */
export function FranchiseStoreHint() {
  return (
    <p className={`${noticeClass} ${css({ marginBottom: "18px" })}`}>
      <IconInfoCircle
        aria-hidden="true"
        width={18}
        height={18}
        className={css({ flexShrink: 0, marginTop: "1px" })}
      />
      <span>
        가맹·입점 매장이라 다이소몰에 재고가 공개되지 않는 경우가 많아요. 상품이
        안 나오면 가까운 직영점 재고를 확인해 보세요.
      </span>
    </p>
  );
}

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

/**
 * 가맹·입점 매장에서 상품 검색이 0건일 때 "검색 결과가 없습니다" 대신 보여 준다.
 * 같은 검색어를 들고 가까운 직영점으로 넘어가게 한다.
 */
export function FranchiseEmptyResult({
  branch,
  keyword,
}: {
  branch: SimplifiedBranch;
  keyword: string;
}) {
  const { data: nearby, isPending } = useNearbyDirectBranches(branch, true);
  const query = searchKeywordToParams(keyword).toString();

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
          이 매장은 재고 정보가 공개되지 않는 경우가 많아요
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
          <span>{branch.name}</span>
          <span>
            은 가맹·입점 매장이라 다이소몰에 재고가 올라오지 않아요. ‘
          </span>
          <strong className={css({ color: "var(--ink)" })}>{keyword}</strong>
          <span>’ 재고는 가까운 직영점에서 확인해 보세요.</span>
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
                onClick={() =>
                  trackEvent("franchise_nearby_click", {
                    branch_code: branch.code,
                    to_branch_code: target.code,
                    keyword,
                    result_position: index + 1,
                    result_count: nearby.length,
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
            href="/"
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
    </section>
  );
}
