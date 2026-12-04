import { IconClock, IconMapPin, IconSearch } from "@tabler/icons-react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import type { SimplifiedBranch } from "@/app/api/branches/types";
import type { ProductSearchProgress } from "@/app/api/products/types";
import { formatDaisoBranchName } from "@/lib/branchNames";
import { parseSearchKeyword, searchKeywordToParams } from "@/lib/searchParams";
import { parseProductNumber } from "@/lib/searchQuery";
import { fetchBranch, fetchPopularProducts, searchProducts } from "../api";
import { LoadMore } from "../components/LoadMore";
import { ProductCard } from "../components/ProductCard";
import { Status, errorMessage } from "../components/Status";
import { naverMapSearchUrl, openExternal } from "../openExternal";
import { useRecentBranches } from "../recentBranches";

const POPULAR_PRODUCT_LIMIT = 6;

interface PageParam {
  page: number;
  /** 첫 페이지가 대문자로 고쳐 찾은 검색어면 다음 페이지도 그 검색어로 받는다. */
  keyword?: string;
}

function readBranchState(state: unknown): SimplifiedBranch | null {
  const branch = (state as { branch?: SimplifiedBranch } | null)?.branch;
  return branch && typeof branch.code === "string" ? branch : null;
}

/**
 * 매장 화면: 매장 정보와 매장 안 상품 검색. 결과는 이 매장에 재고가 있는 상품만,
 * 층·구역 위치와 함께 보인다. 검색어는 `?q=` 에 두어 상품 화면에서 돌아와도
 * 그대로 남는다.
 */
export function BranchScreen() {
  const { code = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const keyword = parseSearchKeyword(params);
  const [input, setInput] = useState(keyword);
  const [progress, setProgress] = useState<ProductSearchProgress | null>(null);
  const { addRecentBranch } = useRecentBranches();

  const initialBranch = readBranchState(location.state);
  const branchQuery = useQuery({
    queryKey: ["branch", code],
    queryFn: ({ signal }) => fetchBranch(code, signal),
    initialData:
      initialBranch?.code === code ? initialBranch : undefined,
    staleTime: 60 * 60 * 1000,
  });
  const branch = branchQuery.data;

  useEffect(() => {
    if (branch) addRecentBranch(branch);
  }, [branch, addRecentBranch]);

  useEffect(() => {
    setInput(keyword);
  }, [keyword]);

  const products = useInfiniteQuery({
    queryKey: ["products", code, keyword],
    enabled: keyword.length > 0,
    initialPageParam: { page: 1 } as PageParam,
    queryFn: async ({ pageParam, signal }) => {
      setProgress(null);
      try {
        return await searchProducts(
          code,
          pageParam.keyword ?? keyword,
          pageParam.page,
          { onProgress: setProgress, signal },
        );
      } finally {
        setProgress(null);
      }
    },
    getNextPageParam: (lastPage, pages) =>
      lastPage.hasMore
        ? {
            page: lastPage.nextPage,
            keyword: pages[0]?.relaxed?.keyword,
          }
        : undefined,
    staleTime: 5 * 60 * 1000,
  });

  const popular = useQuery({
    queryKey: ["popular", "products", code, POPULAR_PRODUCT_LIMIT],
    queryFn: ({ signal }) =>
      fetchPopularProducts(code, POPULAR_PRODUCT_LIMIT, signal),
    enabled: keyword.length === 0,
    staleTime: 10 * 60 * 1000,
  });

  const items = products.data?.pages.flatMap((page) => page.products) ?? [];
  const relaxed = products.data?.pages[0]?.relaxed ?? null;
  const busy = products.isFetching && !products.isFetchingNextPage;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const value = input.trim();
    if (!value) return;
    // 7자리 상품 번호를 넣으면 검색하지 않고 바로 상품 화면으로 간다.
    const productNumber = parseProductNumber(value);
    if (productNumber) {
      navigate(
        `/branch/${encodeURIComponent(code)}/product/${productNumber}`,
      );
      return;
    }
    setParams(searchKeywordToParams(value));
  }

  if (branchQuery.isError && !branch) {
    return (
      <main className="ait-screen">
        <Status
          title="매장 정보를 불러오지 못했어요"
          onRetry={() => branchQuery.refetch()}
        >
          {errorMessage(branchQuery.error)}
        </Status>
      </main>
    );
  }

  const branchName = branch ? formatDaisoBranchName(branch.name) : "매장";

  return (
    <main className="ait-screen">
      <h1 className="ait-title">{branchName}</h1>
      {branch ? (
        <div className="ait-info">
          <div>
            <IconMapPin size={18} aria-hidden />
            <span>{branch.address}</span>
          </div>
          {branch.openTime && branch.closeTime ? (
            <div>
              <IconClock size={18} aria-hidden />
              <span>
                영업 {branch.openTime} ~ {branch.closeTime}
              </span>
            </div>
          ) : null}
          <div>
            <button
              type="button"
              className="btn"
              onClick={() => openExternal(naverMapSearchUrl(branchName))}
            >
              지도에서 위치 보기
            </button>
          </div>
        </div>
      ) : (
        <p className="ait-subtitle">매장 정보를 불러오고 있어요.</p>
      )}

      {branch?.directlyOperated === false ? (
        <p className="ait-notice">
          가맹점이에요. 가맹점은 다이소몰에 재고를 거의 공개하지 않아 상품이
          검색되지 않을 수 있어요. 가까운 직영점에서 찾아보세요.
        </p>
      ) : null}

      <div className="ait-sticky">
        <form className="input-group" role="search" onSubmit={onSubmit}>
          <input
            className="form-control"
            type="search"
            inputMode="search"
            enterKeyHint="search"
            placeholder="상품 이름이나 상품 번호 7자리"
            aria-label="상품 검색어"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            disabled={busy}
          />
          <button
            type="submit"
            className="btn btn-red btn-icon"
            aria-label="상품 검색"
            disabled={busy || !input.trim()}
          >
            <IconSearch size={22} aria-hidden />
          </button>
        </form>
        {busy ? (
          <div
            className="ait-progress"
            role="progressbar"
            aria-label="재고 확인 진행률"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress?.percent ?? 0}
          >
            <span style={{ width: `${Math.max(progress?.percent ?? 0, 5)}%` }} />
          </div>
        ) : null}
      </div>

      {keyword.length === 0 ? (
        popular.data && popular.data.items.length > 0 ? (
          <>
            <h2 className="ait-section-title">
              {popular.data.scope === "branch"
                ? "이 매장에서 많이 찾는 상품"
                : "요즘 많이 찾는 상품"}
            </h2>
            <ul className="ait-list">
              {popular.data.items.map((item) => (
                <ProductCard key={item.id} branchCode={code} product={item} />
              ))}
            </ul>
          </>
        ) : (
          <p className="ait-muted-box">
            찾는 상품을 검색하면 이 매장의 재고와 진열 위치(층·구역)를
            알려드려요.
          </p>
        )
      ) : (
        <>
          <h2 className="ait-section-title">재고가 있는 상품</h2>
          {relaxed ? (
            <p className="ait-muted-box">
              ‘{keyword}’ 결과가 없어 ‘{relaxed.keyword}’(으)로 찾았어요.
            </p>
          ) : null}
          {products.isPending ? (
            <Status title="이 매장의 재고를 확인하고 있어요">
              {progress
                ? `상품 ${progress.scanned}개를 확인했어요.`
                : "잠시만 기다려 주세요."}
            </Status>
          ) : products.isError ? (
            <Status
              title="상품을 불러오지 못했어요"
              onRetry={() => products.refetch()}
            >
              {errorMessage(products.error)}
            </Status>
          ) : items.length === 0 ? (
            <Status title="이 매장에 재고가 있는 상품이 없어요">
              {branch?.directlyOperated === false
                ? "가맹점은 재고를 공개하지 않는 경우가 많아요."
                : "다른 이름으로 검색하거나 가까운 다른 매장을 찾아보세요."}
            </Status>
          ) : (
            <>
              <ul className="ait-list">
                {items.map((product) => (
                  <ProductCard
                    key={product.id}
                    branchCode={code}
                    product={product}
                    stock={product.stock}
                    stairNo={product.stairNo}
                    zoneNo={product.zoneNo}
                  />
                ))}
              </ul>
              <LoadMore
                hasMore={products.hasNextPage}
                loading={products.isFetchingNextPage}
                onLoadMore={() => products.fetchNextPage()}
              />
            </>
          )}
        </>
      )}
    </main>
  );
}
