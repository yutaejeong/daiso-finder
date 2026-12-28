"use client";

import { css } from "@styled-system/css";
import { IconSearch } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { SimplifiedBranch } from "@/app/api/branches/types";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useRecentBranches } from "@/hooks/useRecentBranches";
import {
  type FavoriteBranch,
  favoriteBranchStore,
} from "@/lib/favoriteBranches";
import { BRANCH_SEARCH_CACHE } from "@/lib/queryCache";
import { SEARCH_SOURCE_HEADER } from "@/lib/searchLog";

const MAX_RESULTS = 5;

async function searchBranches(keyword: string): Promise<SimplifiedBranch[]> {
  const params = new URLSearchParams({
    keyword,
    currentPage: "1",
    pageSize: String(MAX_RESULTS),
  });
  const response = await fetch(`/api/branches/search?${params}`, {
    headers: { [SEARCH_SOURCE_HEADER]: "web" },
  });
  if (!response.ok) throw new Error("매장을 찾지 못했어요.");
  return response.json();
}

const listClass = css({
  display: "flex",
  flexWrap: "wrap",
  gap: "8px",
  margin: "0 0 12px",
  padding: 0,
  listStyle: "none",
});

const optionClass = css({
  minHeight: "40px",
  fontSize: "0.875rem",
  "&[aria-pressed=true]": {
    color: "var(--brand)",
    backgroundColor: "var(--brand-tint)",
    borderColor: "var(--brand)",
  },
});

/** 2단계. 즐겨찾는·최근 본 매장에서 고르거나 이름으로 찾는다. */
export function BranchPicker({
  selected,
  onSelect,
}: {
  selected: FavoriteBranch | null;
  onSelect: (branch: FavoriteBranch) => void;
}) {
  const favorites = useLocalStore(favoriteBranchStore);
  const recent = useRecentBranches();
  const [input, setInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const { data, isError, isFetching } = useQuery({
    queryKey: ["cart-import-branches", keyword],
    enabled: keyword !== "",
    refetchOnWindowFocus: false,
    ...BRANCH_SEARCH_CACHE,
    meta: { suppressGlobalError: true },
    queryFn: () => searchBranches(keyword),
  });

  // 검색했으면 검색 결과만, 아니면 고른 매장·즐겨찾기·최근 순으로 보여 준다.
  const candidates: FavoriteBranch[] = keyword
    ? data ?? []
    : [...(selected ? [selected] : []), ...favorites, ...recent];
  const options = candidates.filter(
    ({ code }, index) =>
      candidates.findIndex((other) => other.code === code) === index,
  );

  return (
    <section
      aria-labelledby="import-branch"
      className={css({ flexShrink: 0 })}
    >
      <h2
        id="import-branch"
        className={css({ margin: "0 0 10px", fontSize: "1rem" })}
      >
        어느 매장에서 살까요?
      </h2>
      {options.length > 0 && (
        <ul className={listClass}>
          {options.map((branch) => (
            <li key={branch.code}>
              <button
                type="button"
                aria-pressed={branch.code === selected?.code}
                onClick={() => {
                  onSelect({ code: branch.code, name: branch.name });
                  setKeyword("");
                  setInput("");
                }}
                className={`btn ${optionClass}`}
              >
                {branch.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setKeyword(input.trim());
        }}
        className={css({ display: "flex", gap: "8px" })}
      >
        <input
          type="search"
          aria-label="매장 이름"
          placeholder="매장 이름이나 주소"
          enterKeyHint="search"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          className="form-control"
        />
        <button
          type="submit"
          aria-label="매장 검색"
          disabled={isFetching || !input.trim()}
          className="btn btn-icon"
        >
          <IconSearch aria-hidden="true" width={20} height={20} />
        </button>
      </form>
      <p
        role="status"
        className={css({
          margin: "6px 0 0",
          color: "var(--muted)",
          fontSize: "0.8125rem",
        })}
      >
        {isFetching && <span>매장을 찾는 중이에요</span>}
        {isError && !isFetching && (
          <span>매장을 찾지 못했어요. 잠시 후 다시 검색해 주세요.</span>
        )}
        {!isFetching && data?.length === 0 && <span>검색 결과가 없어요.</span>}
      </p>
    </section>
  );
}
