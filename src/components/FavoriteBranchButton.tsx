"use client";

import { css } from "@styled-system/css";
import { IconStar, IconStarFilled } from "@tabler/icons-react";
import clsx from "clsx";
import { useLocalStore } from "@/hooks/useLocalStore";
import {
  type FavoriteBranch,
  favoriteBranchStore,
  toggleFavorite,
} from "@/lib/favoriteBranches";
import { trackEvent } from "@/lib/gtag";

interface Props {
  branch: FavoriteBranch;
  /** 어느 화면에서 눌렀는지(GA). */
  source: "home" | "branch" | "cart";
  className?: string;
}

/** 즐겨찾는 매장 별. 스타일을 주지 않으면 36px 원형 아이콘 버튼이다. */
export function FavoriteBranchButton({ branch, source, className }: Props) {
  const isFavorite = useLocalStore(favoriteBranchStore).some(
    ({ code }) => code === branch.code,
  );
  const Icon = isFavorite ? IconStarFilled : IconStar;

  return (
    <button
      type="button"
      aria-pressed={isFavorite}
      aria-label={`${branch.name} 즐겨찾기`}
      title="즐겨찾기"
      onClick={() => {
        favoriteBranchStore.update((prev) => toggleFavorite(prev, branch));
        trackEvent(
          isFavorite ? "favorite_branch_remove" : "favorite_branch_add",
          {
            branch_code: branch.code,
            branch_name: branch.name,
            source,
          },
        );
      }}
      className={clsx(
        css({
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          padding: 0,
          border: "none",
          borderRadius: "50%",
          backgroundColor: "transparent",
          color: "var(--muted)",
          cursor: "pointer",
          "&[aria-pressed=true]": { color: "var(--star)" },
          "@media (hover: hover)": {
            "&:hover": { backgroundColor: "var(--surface-2)" },
          },
        }),
        className ?? css({ width: "36px", height: "36px" }),
      )}
    >
      <Icon aria-hidden="true" width="55%" height="55%" />
    </button>
  );
}
