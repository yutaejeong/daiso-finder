"use client";

import { SimplifiedBranch } from "@/app/api/branches/types";
import { useCallback, useEffect, useState } from "react";
import {
  RECENT_BRANCHES_STORAGE_KEY as STORAGE_KEY,
  syncRecentBranchesFlag,
} from "@/lib/recentBranches";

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

function readFromStorage(): SimplifiedBranch[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSimplifiedBranch).slice(0, MAX_RECENT_BRANCHES);
  } catch {
    return [];
  }
}

function writeToStorage(branches: SimplifiedBranch[]): void {
  syncRecentBranchesFlag(branches.length);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(branches));
  } catch {
    // localStorage may be unavailable (private mode); silently ignore
  }
}

export function useRecentBranches() {
  const [recentBranches, setRecentBranches] = useState<SimplifiedBranch[]>([]);

  useEffect(() => {
    const stored = readFromStorage();
    // 인라인 스크립트는 배열 길이만 보므로, 모양이 깨진 항목만 있었다면 여기서 거둔다.
    syncRecentBranchesFlag(stored.length);
    setRecentBranches(stored);
  }, []);

  const addRecentBranch = useCallback((branch: SimplifiedBranch) => {
    setRecentBranches((prev) => {
      const filtered = prev.filter((b) => b.code !== branch.code);
      const next = [branch, ...filtered].slice(0, MAX_RECENT_BRANCHES);
      writeToStorage(next);
      return next;
    });
  }, []);

  const removeRecentBranch = useCallback((code: string) => {
    setRecentBranches((prev) => {
      const next = prev.filter((b) => b.code !== code);
      writeToStorage(next);
      return next;
    });
  }, []);

  return { recentBranches, addRecentBranch, removeRecentBranch };
}
