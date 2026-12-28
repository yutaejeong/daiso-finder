import type { SimplifiedBranch } from "@/app/api/branches/types";
import { createLocalStore } from "@/lib/localStore";
import { FAVORITE_BRANCHES_STORAGE_KEY } from "@/lib/recentBranches";

/** 즐겨찾는 매장. 이름은 별을 누른 때의 값이고, 매장 화면은 코드로 다시 조회한다. */
export type FavoriteBranch = Pick<SimplifiedBranch, "code" | "name">;

export function parseFavoriteBranches(value: unknown): FavoriteBranch[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is FavoriteBranch =>
      typeof item?.code === "string" && typeof item?.name === "string",
  );
}

/** 있으면 빼고, 없으면 맨 뒤에 붙인다. 늘 가는 매장의 자리가 바뀌지 않게 한다. */
export function toggleFavorite(
  favorites: FavoriteBranch[],
  branch: FavoriteBranch,
): FavoriteBranch[] {
  const rest = favorites.filter(({ code }) => code !== branch.code);
  return rest.length < favorites.length
    ? rest
    : [...favorites, { code: branch.code, name: branch.name }];
}

export const favoriteBranchStore = createLocalStore<FavoriteBranch[]>(
  FAVORITE_BRANCHES_STORAGE_KEY,
  [],
  parseFavoriteBranches,
);
