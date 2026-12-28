"use client";

import { SimplifiedBranch } from "@/app/api/branches/types";
import { useLocalStore } from "@/hooks/useLocalStore";
import { createLocalStore } from "@/lib/localStore";
import { RECENT_BRANCHES_STORAGE_KEY } from "@/lib/recentBranches";

const MAX_RECENT_BRANCHES = 5;

function isSimplifiedBranch(value: unknown): value is SimplifiedBranch {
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

export const recentBranchStore = createLocalStore<SimplifiedBranch[]>(
  RECENT_BRANCHES_STORAGE_KEY,
  [],
  (value) =>
    Array.isArray(value)
      ? value.filter(isSimplifiedBranch).slice(0, MAX_RECENT_BRANCHES)
      : [],
);

export function addRecentBranch(branch: SimplifiedBranch) {
  recentBranchStore.update((prev) =>
    [branch, ...prev.filter((b) => b.code !== branch.code)].slice(
      0,
      MAX_RECENT_BRANCHES,
    ),
  );
}

export function removeRecentBranch(code: string) {
  recentBranchStore.update((prev) => prev.filter((b) => b.code !== code));
}

export function useRecentBranches() {
  return useLocalStore(recentBranchStore);
}
