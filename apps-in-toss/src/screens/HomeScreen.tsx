import {
  IconCurrentLocation,
  IconSearch,
  IconX,
} from "@tabler/icons-react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { formatDaisoBranchName } from "@/lib/branchNames";
import {
  branchSearchModeToParams,
  parseBranchSearchMode,
} from "@/lib/searchParams";
import {
  BRANCH_PAGE_SIZE,
  type BranchQuery,
  fetchPopularBranches,
  searchBranches,
} from "../api";
import { BranchCard } from "../components/BranchCard";
import { LoadMore } from "../components/LoadMore";
import { Status, errorMessage } from "../components/Status";
import { getCurrentPosition } from "../location";
import { useRecentBranches } from "../recentBranches";

const POPULAR_BRANCH_LIMIT = 8;

interface PageParam {
  page: number;
  /** 첫 페이지가 고쳐 찾은 검색어로 나왔으면 다음 페이지도 그 검색어로 받는다. */
  keyword?: string;
}

/**
 * 첫 화면: 매장 이름 검색, 내 주변 매장, 최근 본 매장, 많이 찾는 매장.
 * 검색 조건은 웹과 같은 쿼리스트링(?q= / ?lat=&lng=)에 두어 뒤로가기로
 * 결과가 되살아나고, `intoss://daiso-finder?q=강남` 같은 딥링크로도 열린다.
 */
export function HomeScreen() {
  const [params, setParams] = useSearchParams();
  const mode = parseBranchSearchMode(params);
  const [input, setInput] = useState(
    mode?.type === "keyword" ? mode.keyword : "",
  );
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const { recentBranches, removeRecentBranch } = useRecentBranches();

  // 뒤로가기로 검색어가 바뀌면 입력창도 따라간다.
  useEffect(() => {
    if (mode?.type === "keyword") setInput(mode.keyword);
  }, [mode?.type === "keyword" ? mode.keyword : null]); // eslint-disable-line react-hooks/exhaustive-deps

  const query: BranchQuery | null = mode;
  const result = useInfiniteQuery({
    queryKey: ["branches", query],
    enabled: query !== null,
    initialPageParam: { page: 1 } as PageParam,
    queryFn: ({ pageParam, signal }) => {
      const q =
        query?.type === "keyword" && pageParam.keyword
          ? { type: "keyword" as const, keyword: pageParam.keyword }
          : (query as BranchQuery);
      return searchBranches(q, pageParam.page, signal);
    },
    getNextPageParam: (lastPage, pages, lastParam) =>
      lastPage.branches.length < BRANCH_PAGE_SIZE
        ? undefined
        : {
            page: lastParam.page + 1,
            keyword: pages[0]?.relaxed?.keyword ?? lastParam.keyword,
          },
  });

  const popular = useQuery({
    queryKey: ["popular", "branches", POPULAR_BRANCH_LIMIT],
    queryFn: ({ signal }) => fetchPopularBranches(POPULAR_BRANCH_LIMIT, signal),
    enabled: query === null,
    staleTime: 10 * 60 * 1000,
  });

  const branches = result.data?.pages.flatMap((page) => page.branches) ?? [];
  const relaxed = result.data?.pages[0]?.relaxed ?? null;
  const busy = result.isFetching && !result.isFetchingNextPage;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const keyword = input.trim();
    if (!keyword) return;
    setLocationError(null);
    setParams(branchSearchModeToParams({ type: "keyword", keyword }));
  }

  async function onLocate() {
    setLocating(true);
    setLocationError(null);
    const position = await getCurrentPosition();
    setLocating(false);
    if (!position.ok) {
      setLocationError(
        position.reason === "denied"
          ? "위치 권한이 없어 주변 매장을 찾지 못했어요. 매장 이름으로 검색해 주세요."
          : "현재 위치를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
      return;
    }
    setInput("");
    setParams(
      branchSearchModeToParams({
        type: "location",
        lat: position.lat,
        lng: position.lng,
      }),
    );
  }

  return (
    <main className="ait-screen">
      <h1 className="ait-title">어느 다이소에서 찾을까요?</h1>
      <p className="ait-subtitle">
        매장을 고르면 상품의 재고와 진열 위치를 알려드려요.
      </p>

      <div className="ait-sticky">
        <form className="input-group" role="search" onSubmit={onSubmit}>
          <input
            className="form-control"
            type="search"
            inputMode="search"
            enterKeyHint="search"
            placeholder="매장 이름이나 동네"
            aria-label="매장 검색어"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            disabled={busy}
          />
          <button
            type="submit"
            className="btn btn-red btn-icon"
            aria-label="매장 검색"
            disabled={busy || !input.trim()}
          >
            <IconSearch size={22} aria-hidden />
          </button>
          <button
            type="button"
            className="btn btn-soft btn-icon"
            aria-label="내 주변 매장 찾기"
            onClick={onLocate}
            disabled={busy || locating}
          >
            <IconCurrentLocation size={22} aria-hidden />
          </button>
        </form>
      </div>

      {locationError ? <p className="ait-notice">{locationError}</p> : null}

      {recentBranches.length > 0 ? (
        <>
          <h2 className="ait-section-title">최근 본 매장</h2>
          <div className="ait-chips">
            {recentBranches.map((branch) => (
              <span key={branch.code} className="ait-chip">
                <Link
                  to={`/branch/${encodeURIComponent(branch.code)}`}
                  state={{ branch }}
                >
                  {formatDaisoBranchName(branch.name)}
                </Link>
                <button
                  type="button"
                  aria-label={`${branch.name} 최근 목록에서 지우기`}
                  onClick={() => removeRecentBranch(branch.code)}
                >
                  <IconX size={16} aria-hidden />
                </button>
              </span>
            ))}
          </div>
        </>
      ) : null}

      {query === null ? (
        popular.data && popular.data.items.length > 0 ? (
          <>
            <h2 className="ait-section-title">요즘 많이 찾는 매장</h2>
            <ul className="ait-list">
              {popular.data.items.map((item) => (
                <li key={item.code}>
                  <Link
                    to={`/branch/${encodeURIComponent(item.code)}`}
                    className="card ait-card-link"
                  >
                    <div className="card-body">
                      <p className="ait-card-name">
                        {formatDaisoBranchName(item.name)}
                      </p>
                      <p className="ait-card-meta">{item.address}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null
      ) : (
        <>
          <h2 className="ait-section-title">
            {query.type === "location" ? "내 주변 매장" : "검색 결과"}
          </h2>
          {relaxed ? (
            <p className="ait-muted-box">
              ‘{query.type === "keyword" ? query.keyword : ""}’ 결과가 없어 ‘
              {relaxed.keyword}’(으)로 찾았어요.
            </p>
          ) : null}
          {result.isPending ? (
            <Status title="매장을 찾고 있어요" />
          ) : result.isError ? (
            <Status
              title="매장을 불러오지 못했어요"
              onRetry={() => result.refetch()}
            >
              {errorMessage(result.error)}
            </Status>
          ) : branches.length === 0 ? (
            <Status title="찾는 매장이 없어요">
              ‘강남역’처럼 매장 이름의 한 부분이나 동네 이름으로 검색해 보세요.
            </Status>
          ) : (
            <>
              <ul className="ait-list">
                {branches.map((branch) => (
                  <BranchCard key={branch.code} branch={branch} />
                ))}
              </ul>
              <LoadMore
                hasMore={result.hasNextPage}
                loading={result.isFetchingNextPage}
                onLoadMore={() => result.fetchNextPage()}
              />
            </>
          )}
        </>
      )}

      <p className="ait-footnote">
        다이소 파인더는 아성다이소의 공식 서비스가 아닌 개인 오픈소스
        프로젝트예요. 재고와 진열 위치는 다이소몰에 공개된 정보라 매장 상황과 다를
        수 있어요.
      </p>
    </main>
  );
}
