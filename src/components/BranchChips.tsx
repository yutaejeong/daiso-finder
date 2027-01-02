"use client";

import { css } from "@styled-system/css";
import { IconHistory, IconStar, IconX } from "@tabler/icons-react";
import clsx from "clsx";
import Link from "next/link";
import { type ReactNode, useEffect } from "react";
import { FavoriteBranchButton } from "@/components/FavoriteBranchButton";
import { useLocalStore } from "@/hooks/useLocalStore";
import {
  recentBranchStore,
  removeRecentBranch,
  useRecentBranches,
} from "@/hooks/useRecentBranches";
import { favoriteBranchStore } from "@/lib/favoriteBranches";
import { trackEvent } from "@/lib/gtag";
import { syncRecentBranchesFlag } from "@/lib/recentBranches";

const chipButtonClass = css({ width: "28px", height: "28px" });

function ChipLabel({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={css({
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        flexShrink: 0,
        color: "var(--muted)",
        fontSize: "0.8125rem",
        fontWeight: 600,
      })}
    >
      {children}
    </span>
  );
}

/** 홈 검색창 위의 한 줄. 즐겨찾는 매장을 먼저, 그다음 최근 본 매장을 보여 준다. */
export function BranchChips() {
  const favorites = useLocalStore(favoriteBranchStore);
  const allRecent = useRecentBranches();
  const recent = allRecent.filter(
    (branch) => !favorites.some(({ code }) => code === branch.code),
  );

  // 인라인 스크립트가 단 표식을 실제 목록에 맞춘다. 하이드레이션 첫 렌더의 빈 값이
  // 아니라 저장소를 직접 읽어야 자리가 한 번 접혔다 펴지지 않는다.
  useEffect(() => {
    syncRecentBranchesFlag(
      favoriteBranchStore.get().length + recentBranchStore.get().length,
    );
  }, [favorites, allRecent]);

  return (
    // 칩 줄이 없을 때도 빈 상자를 둔다. 저장된 매장이 있으면 HTML 을 읽는 동안 이
    // 상자가 칩 줄 높이만큼 자리를 잡아(src/lib/recentBranches.ts), 하이드레이션 뒤
    // 칩이 들어와도 아래 목록이 밀리지 않는다.
    <div className="recent-branches-slot">
      {favorites.length + recent.length > 0 && (
        <nav
          aria-label="즐겨찾는 매장과 최근 본 매장"
          className={clsx(
            "scroll-hidden",
            css({
              display: "flex",
              alignItems: "center",
              gap: "8px",
              overflowX: "auto",
              // overflow-x 가 auto 면 overflow-y 도 auto 로 계산돼 flex 아이템의
              // 최소 높이가 0 이 된다. 화면이 낮으면 이 줄이 눌려서 세로로 스크롤되고
              // 칩이 위아래로 잘리므로, 줄어들지 않게 하고 세로 스크롤은 막는다.
              overflowY: "hidden",
              flexShrink: 0,
              // 칩 그림자가 잘리지 않도록 안쪽 여백을 두고 바깥으로 당긴다.
              margin: "0 -6px 12px",
              padding: "4px 6px",
              WebkitMaskImage:
                "linear-gradient(90deg, transparent 0, #000 10px, #000 calc(100% - 22px), transparent 100%)",
              maskImage:
                "linear-gradient(90deg, transparent 0, #000 10px, #000 calc(100% - 22px), transparent 100%)",
            }),
          )}
        >
          {favorites.length > 0 && (
            <ChipLabel>
              <IconStar width={15} height={15} />
              즐겨찾기
            </ChipLabel>
          )}
          {favorites.map((branch) => (
            <span key={branch.code} className="chip">
              <Link
                href={`/branch/${branch.code}`}
                prefetch={false}
                onClick={() =>
                  trackEvent("favorite_branch_click", {
                    branch_code: branch.code,
                    branch_name: branch.name,
                  })
                }
              >
                {branch.name}
              </Link>
              <FavoriteBranchButton
                branch={branch}
                source="home"
                className={chipButtonClass}
              />
            </span>
          ))}
          {recent.length > 0 && (
            <ChipLabel>
              <IconHistory width={15} height={15} />
              최근
            </ChipLabel>
          )}
          {recent.map((branch) => (
            <span key={branch.code} className="chip">
              <Link
                href={`/branch/${branch.code}`}
                prefetch={false}
                onClick={() =>
                  trackEvent("recent_branch_click", {
                    branch_code: branch.code,
                    branch_name: branch.name,
                  })
                }
              >
                {branch.name}
              </Link>
              <button
                type="button"
                aria-label={`${branch.name} 최근 본 매장에서 제거`}
                onClick={() => {
                  removeRecentBranch(branch.code);
                  trackEvent("recent_branch_remove", {
                    branch_code: branch.code,
                  });
                }}
                className={clsx(
                  chipButtonClass,
                  css({
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 0,
                    border: "none",
                    borderRadius: "50%",
                    backgroundColor: "transparent",
                    color: "var(--muted)",
                    cursor: "pointer",
                    "@media (hover: hover)": {
                      "&:hover": {
                        color: "var(--ink)",
                        backgroundColor: "var(--surface-2)",
                      },
                    },
                  }),
                )}
              >
                <IconX aria-hidden="true" width={14} height={14} />
              </button>
            </span>
          ))}
        </nav>
      )}
    </div>
  );
}
