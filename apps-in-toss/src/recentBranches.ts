import { useCallback, useState } from "react";
import type { SimplifiedBranch } from "@/app/api/branches/types";
import { RECENT_BRANCHES_STORAGE_KEY } from "@/lib/recentBranches";

/**
 * 최근 본 매장. 웹의 src/hooks/useRecentBranches.ts 와 같은 키·모양으로
 * localStorage 에 둔다(출처가 달라 실제로 공유되지는 않는다). 미니앱 출처는
 * SDK 3.1.0 부터 고정이라 다시 열어도 남아 있다(공식 문서 "SDK 3.x 마이그레이션").
 */
const MAX_RECENT_BRANCHES = 5;

function isBranch(value: unknown): value is SimplifiedBranch {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.code === "string" &&
    typeof v.name === "string" &&
    typeof v.address === "string" &&
    typeof v.lat === "number" &&
    typeof v.lng === "number" &&
    typeof v.openTime === "string" &&
    typeof v.closeTime === "string"
  );
}

function read(): SimplifiedBranch[] {
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(RECENT_BRANCHES_STORAGE_KEY) ?? "[]",
    );
    return Array.isArray(parsed)
      ? parsed.filter(isBranch).slice(0, MAX_RECENT_BRANCHES)
      : [];
  } catch {
    return [];
  }
}

function write(branches: SimplifiedBranch[]) {
  try {
    window.localStorage.setItem(
      RECENT_BRANCHES_STORAGE_KEY,
      JSON.stringify(branches),
    );
  } catch {
    // 저장소를 못 쓰면 이번 실행 동안만 기억한다.
  }
}

export function useRecentBranches() {
  // SSR 이 없으므로 첫 렌더에서 바로 읽는다(빈 줄이 끼어드는 깜빡임이 없다).
  const [recentBranches, setRecentBranches] = useState(read);

  const addRecentBranch = useCallback((branch: SimplifiedBranch) => {
    setRecentBranches((prev) => {
      const next = [branch, ...prev.filter((b) => b.code !== branch.code)].slice(
        0,
        MAX_RECENT_BRANCHES,
      );
      write(next);
      return next;
    });
  }, []);

  const removeRecentBranch = useCallback((code: string) => {
    setRecentBranches((prev) => {
      const next = prev.filter((b) => b.code !== code);
      write(next);
      return next;
    });
  }, []);

  return { recentBranches, addRecentBranch, removeRecentBranch };
}
