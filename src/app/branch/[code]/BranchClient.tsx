"use client";

import { SimplifiedBranch } from "@/app/api/branches/types";
import {
  ProductApiResponse,
  ProductSearchProgress,
  SimplifiedProduct,
} from "@/app/api/products/types";
import { AddToCartButton } from "@/components/AddToCartButton";
import { AppHeader } from "@/components/AppHeader";
import { AppShell } from "@/components/AppShell";
import { BranchLocationDialog } from "@/components/BranchLocationDialog";
import { EmptyResultNearbyStores } from "@/components/EmptyResultNearbyStores";
import { FavoriteBranchButton } from "@/components/FavoriteBranchButton";
import { FranchiseStoreHint } from "@/components/FranchiseStoreNotice";
import { PopularProducts } from "@/components/PopularProducts";
import { Search } from "@/components/Search";
import { usePopularProducts } from "@/hooks/usePopular";
import { addRecentBranch } from "@/hooks/useRecentBranches";
import { useUrlSearchParams } from "@/hooks/useUrlSearchParams";
import { trackEvent } from "@/lib/gtag";
import {
  markSearchStarted,
  trackJourneyStep,
  trackProductFound,
  trackSearchError,
  trackSearchResult,
} from "@/lib/journey";
import { emptyNearbyReason } from "@/lib/nearbyDirect";
import { fetchProductsWithProgress } from "@/lib/productSearchStream";
import { PRODUCT_SEARCH_CACHE } from "@/lib/queryCache";
import { parseSearchKeyword, searchKeywordToParams } from "@/lib/searchParams";
import { parseProductNumber } from "@/lib/searchQuery";
import { sendViewBeacon } from "@/lib/viewBeacon";
import { css } from "@styled-system/css";
import {
  IconClock,
  IconInfoCircle,
  IconMapPin,
  IconPhotoX,
  IconStairs,
} from "@tabler/icons-react";
import {
  InfiniteData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import { ImageWithFallback } from "@/components/ImageWithFallback";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

interface Props {
  code: string;
  initialBranch: SimplifiedBranch | null;
}

/**
 * 상품 검색 페이지 번호. 첫 페이지가 0건이라 서버가 검색어를 고쳐서 찾았으면
 * (`relaxed`) 다음 페이지도 그 검색어로 이어서 받아야 같은 목록이 이어진다.
 * 캐시에 남은 결과로 돌아와도 맞도록 ref 가 아니라 페이지 인자에 싣는다.
 */
interface ProductPageParam {
  page: number;
  keyword?: string;
}

export function BranchClient({ code, initialBranch }: Props) {
  const [searchInput, setSearchInput] = useState("");
  // 검색어는 URL 에 두어야 뒤로/앞으로 가기로 결과가 그대로 돌아온다.
  const [params, setParams] = useUrlSearchParams();
  const keyword = useMemo(() => parseSearchKeyword(params), [params]);
  const [progress, setProgress] = useState<ProductSearchProgress | null>(null);
  // 첫 페이지를 채우느라 훑어본 상품 수. 0건 결과의 원인을 가르는 데 쓴다.
  // GA 용(ref)은 보낸 뒤 비우고, 화면용(state)은 어느 검색의 값인지 함께 둔다.
  const scannedRef = useRef<number | undefined>(undefined);
  const [scan, setScan] = useState<{ key: string; scanned: number } | null>(
    null,
  );
  const router = useRouter();

  // 뒤로/앞으로 가기로 검색어가 바뀌면 입력창도 함께 되돌린다.
  useEffect(() => {
    if (keyword) {
      setSearchInput(keyword);
    }
  }, [keyword]);

  const { data: branch } = useQuery<SimplifiedBranch>({
    queryKey: ["branch", code],
    queryFn: async () => {
      const res = await fetch(`/api/branches/${code}`);
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          body?.error || "매장 정보를 불러오는 중 오류가 발생했습니다.",
          { cause: body?.detail },
        );
      }
      return res.json();
    },
    initialData: initialBranch ?? undefined,
  });

  useEffect(() => {
    if (branch) addRecentBranch(branch);
  }, [branch]);

  // 매장 페이지 도달. 검색 결과에서 눌러 들어왔든 검색엔진에서 바로
  // 들어왔든 여기서 한 번만 기록해야 퍼널 수치가 어긋나지 않는다.
  const reportedBranchRef = useRef<string | null>(null);
  useEffect(() => {
    if (reportedBranchRef.current === code) return;
    reportedBranchRef.current = code;
    trackJourneyStep("branch_view", {
      branch_code: code,
      branch_name: branch?.name,
      // 서버에서 받아온 매장 정보 없이 열렸다면 이름조차 못 보여준 상태다.
      has_branch_info: Boolean(initialBranch),
    });
    // 인기 매장 집계용. GA4 와 별개로 서버 로그에 남긴다.
    sendViewBeacon({ type: "branch_view", branchCode: code });
  }, [code, branch?.name, initialBranch]);

  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isError,
    isFetchingNextPage,
    isFetching,
    refetch,
  } = useInfiniteQuery<
    ProductApiResponse,
    Error,
    InfiniteData<ProductApiResponse>,
    ["products", string, string],
    ProductPageParam
  >({
    queryKey: ["products", code, keyword],
    queryFn: async ({ pageParam, signal }) => {
      const page = pageParam.page;
      const searchKey = `${code}:${keyword}`;
      const params = new URLSearchParams({
        keyword: pageParam.keyword ?? keyword,
        currentPage: page.toString(),
        branchCode: code,
      });

      setProgress({
        found: 0,
        target: 10,
        percent: 0,
        page,
        scanned: 0,
      });
      // 다음 페이지 불러오기는 같은 검색이라 걸린 시간·훑은 수를 새로 재지 않는다.
      if (page === 1) {
        markSearchStarted("product");
        scannedRef.current = undefined;
      }

      try {
        return await fetchProductsWithProgress(params, {
          signal,
          onProgress: (next) => {
            if (page === 1) {
              // 원래 검색어가 0건이면 서버가 대문자로 다시 찾으며 훑은 수를 0부터
              // 다시 센다. 둘 중 하나라도 상품을 훑었으면 "그런 상품 없음" 이 아니다.
              scannedRef.current = Math.max(
                scannedRef.current ?? 0,
                next.scanned,
              );
              setScan((prev) => ({
                key: searchKey,
                scanned:
                  prev?.key === searchKey
                    ? Math.max(prev.scanned, next.scanned)
                    : next.scanned,
              }));
            }
            setProgress(next);
          },
        });
      } finally {
        setProgress(null);
      }
    },
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage.hasMore) return undefined;
      return {
        page: lastPage.nextPage,
        keyword: allPages[0]?.relaxed?.keyword,
      };
    },
    enabled: !!keyword,
    meta: { suppressGlobalError: true },
    // 상품 상세를 보고 뒤로 돌아왔을 때 다시 검색하지 않도록 캐시를 오래 둔다.
    ...PRODUCT_SEARCH_CACHE,
    initialPageParam: { page: 1 },
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    trackEvent("product_search", { keyword: searchInput, branch_code: code });
    trackJourneyStep("product_search", {
      keyword: searchInput,
      branch_code: code,
    });

    // 상품 번호를 넣은 것은 그 상품을 찾겠다는 분명한 뜻이다. 검색어로 훑으면
    // 73% 가 0건이었으므로(검색 로그 분석), 상세 화면으로 바로 보낸다. 상세는
    // 이 매장의 재고·진열 위치와, 없을 때의 다른 매장까지 보여준다.
    const productNumber = parseProductNumber(searchInput);
    if (productNumber) {
      trackEvent("product_number_jump", {
        branch_code: code,
        product_id: productNumber,
      });
      router.push(`/branch/${code}/product/${productNumber}`);
      return;
    }

    setParams(searchKeywordToParams(searchInput));
  };

  const products = data?.pages.flatMap((page) => page.products) || [];
  const relaxed = data?.pages[0]?.relaxed;
  // 가맹·입점 매장은 재고를 거의 공개하지 않는다. 이 필드가 없던 시절의 캐시
  // (undefined)는 직영점처럼 다룬다.
  const isFranchise = branch?.directlyOperated === false;
  const isEmptyResult =
    Boolean(keyword) &&
    !isFetching &&
    !isError &&
    data !== undefined &&
    products.length === 0;
  // 0건이면 가까운 직영점에서 같은 검색어로 찾게 한다. 다이소몰에 그런 상품이 아예
  // 없으면(훑은 상품 0개) 다른 매장도 0건이라 띄우지 않는다.
  const nearbyReason =
    isEmptyResult && branch
      ? emptyNearbyReason({
          directlyOperated: branch.directlyOperated,
          scanned:
            scan?.key === `${code}:${keyword}` ? scan.scanned : undefined,
        })
      : null;
  // 검색 전 화면에서만 이 매장에서 많이 찾는 상품을 보여준다.
  const popular = usePopularProducts(code, !keyword).data;
  const popularProducts = popular?.items ?? [];
  const showPopular = !keyword && popularProducts.length > 0;

  // 상품 검색 결과가 도착한 시점. 재고가 없어 0건으로 끝나는 경우가 잦고,
  // 그 자리가 이 서비스에서 가장 깊은 이탈 지점이라 따로 남긴다.
  const reportedSearchRef = useRef<string | null>(null);
  useEffect(() => {
    if (!keyword || isFetching) return;
    if (!isError && data === undefined) return;

    const searchKey = `${code}:${keyword}`;
    if (reportedSearchRef.current === searchKey) return;
    reportedSearchRef.current = searchKey;

    // 캐시에서 꺼낸 결과면 이번에 훑은 수가 없다. 이전 검색 값이 섞이지 않게 비운다.
    const scanned = scannedRef.current;
    scannedRef.current = undefined;
    // 스트림 검색은 시작하자마자 진행률을 한 번 보내므로, 훑은 수가 없으면
    // 상세를 보고 돌아와 캐시된 결과를 다시 본 경우다.
    const isRestored = scanned === undefined;

    if (isError) {
      trackSearchError("product", error, { keyword, branch_code: code });
      return;
    }

    const resultCount =
      data?.pages.flatMap((page) => page.products).length ?? 0;
    const relaxedSearch = data?.pages[0]?.relaxed;
    trackSearchResult("product", {
      result_count: resultCount,
      keyword,
      branch_code: code,
      scanned_count: scanned,
      directly_operated: branch?.directlyOperated,
      ...(relaxedSearch && {
        relaxed_step: relaxedSearch.step,
        relaxed_keyword: relaxedSearch.keyword,
      }),
    });
    trackJourneyStep("product_results", {
      result_count: resultCount,
      keyword,
      branch_code: code,
      is_restored: isRestored,
    });
    // 결과 카드마다 층·구역이 보이므로 목록이 뜬 것만으로 위치를 찾은 셈이다.
    if (resultCount > 0) {
      trackProductFound("list", {
        result_count: resultCount,
        keyword,
        branch_code: code,
        is_restored: isRestored,
      });
    }
  }, [
    code,
    keyword,
    isFetching,
    isError,
    error,
    data,
    branch?.directlyOperated,
  ]);

  return (
    <AppShell>
      <main
        className={css({
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minHeight: 0,
        })}
      >
        <Search
          scrollHeader={
            <>
              <AppHeader />
              <h1
                className={css({
                  marginBottom: "14px",
                  display: "flex",
                  flexWrap: "wrap",
                  columnGap: "0.25em",
                  fontSize: "1.5rem",
                  wordBreak: "keep-all",
                })}
              >
                <span>
                  <mark>{branch?.name}</mark>의
                </span>
                <span>상품을 찾아드려요.</span>
              </h1>
              <address
                className={css({
                  width: "100%",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                  backgroundColor: "var(--surface)",
                  borderRadius: "var(--radius-lg)",
                  border: "1px solid var(--line)",
                  boxShadow: "var(--shadow-1)",
                  padding: "14px 16px",
                  marginBottom: "18px",
                  fontStyle: "normal",
                })}
              >
                <div className={css({ display: "flex", gap: "10px" })}>
                  <IconMapPin
                    aria-hidden="true"
                    width={18}
                    height={18}
                    className={css({
                      flexShrink: 0,
                      marginTop: "2px",
                      color: "var(--brand)",
                    })}
                  />
                  <div className={css({ flex: 1, minWidth: 0 })}>
                    <strong className="sr-only">주소</strong>
                    {branch && <BranchLocationDialog branch={branch} />}
                  </div>
                  {branch && (
                    <FavoriteBranchButton
                      branch={branch}
                      source="branch"
                      className={css({
                        width: "40px",
                        height: "40px",
                        // 카드 안쪽 여백으로 넓혀, 주소 줄 높이를 키우지 않는다.
                        margin: "-8px -10px -8px 0",
                      })}
                    />
                  )}
                </div>
                <div
                  className={css({
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    color: "var(--ink-2)",
                  })}
                >
                  <IconClock
                    aria-hidden="true"
                    width={18}
                    height={18}
                    className={css({ flexShrink: 0, color: "var(--brand)" })}
                  />
                  <strong className="sr-only">영업시간</strong>
                  <span className={css({ fontVariantNumeric: "tabular-nums" })}>
                    <time dateTime={branch?.openTime}>{branch?.openTime}</time>
                    <span className={css({ margin: "0 6px" })}>~</span>
                    <time dateTime={branch?.closeTime}>
                      {branch?.closeTime}
                    </time>
                  </span>
                </div>
              </address>
              {isFranchise && <FranchiseStoreHint />}
            </>
          }
          title="상품을 검색해보세요"
          placeholder="상품명을 입력해주세요"
          searchInput={searchInput}
          onSearchInputChange={setSearchInput}
          onSubmit={handleSearch}
          isFetching={isFetching}
          progressPercent={progress?.percent}
          progressLabel={
            progress
              ? `${branch?.name ?? "매장"}에서 ${Math.min(progress.found, progress.target)}/${progress.target}개 확인`
              : undefined
          }
          hasResults={
            products.length > 0 || showPopular || nearbyReason !== null
          }
          keyword={keyword}
          searchButtonLabel="상품 검색"
          toolName="search_store_products"
          toolDescription={`Search product stock, price, floor, and zone in ${branch?.name ?? "the current Daiso store"}.`}
          toolParamDescription="Product name to search in the current store"
          errorMessage={isError ? error.message : undefined}
          onRetry={keyword ? () => refetch() : undefined}
          scrollRestorationKey={keyword ? `products:${code}:${keyword}` : null}
        >
          {showPopular && (
            <PopularProducts
              branchCode={code}
              products={popularProducts}
              scope={popular?.scope ?? "overall"}
            />
          )}
          {nearbyReason && branch && (
            <EmptyResultNearbyStores
              branch={branch}
              keyword={keyword}
              reason={nearbyReason}
            />
          )}
          {relaxed && products.length > 0 && (
            <p
              role="status"
              className={css({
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
              })}
            >
              <IconInfoCircle
                aria-hidden="true"
                width={18}
                height={18}
                className={css({ flexShrink: 0, marginTop: "1px" })}
              />
              <span>
                <span>‘{keyword}’ 결과가 없어 </span>
                <strong className={css({ color: "var(--ink)" })}>
                  “{relaxed.keyword}”
                </strong>
                <span>
                  {" "}
                  검색 결과를 보여드려요 (영문 대문자로 바꿔 찾았어요)
                </span>
              </span>
            </p>
          )}
          {products.map((product: SimplifiedProduct, index: number) => (
            <article
              key={product.id}
              className={css({
                position: "relative",
                padding: "14px",
                backgroundColor: "var(--surface)",
                borderRadius: "var(--radius-lg)",
                border: "1px solid var(--line)",
                boxShadow: "var(--shadow-1)",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                transition:
                  "border-color 150ms ease, box-shadow 150ms ease, transform 150ms ease",
                "&:has(a:active)": { transform: "scale(0.985)" },
                "@media (hover: hover)": {
                  "&:hover": {
                    borderColor: "var(--line-strong)",
                    boxShadow: "var(--shadow-hover)",
                  },
                },
              })}
            >
              <h2
                className={css({
                  fontSize: "0.95rem",
                  fontWeight: "bold",
                  wordBreak: "keep-all",
                  lineHeight: 1.4,
                  color: "var(--ink)",
                  margin: 0,
                })}
              >
                {/* 카드 전체가 상세로 가는 링크다. 버튼(담기)을 링크 안에 넣을 수 없어서
                    링크를 제목에 두고 누르는 영역만 카드 크기로 편다. */}
                <Link
                  href={`/branch/${code}/product/${product.id}`}
                  prefetch={false}
                  onClick={() =>
                    trackEvent("product_detail_view", {
                      branch_code: code,
                      product_id: product.id,
                      product_name: product.name,
                      result_position: index + 1,
                      result_count: products.length,
                      keyword,
                    })
                  }
                  className={css({
                    _after: {
                      content: '""',
                      position: "absolute",
                      inset: 0,
                      borderRadius: "var(--radius-lg)",
                    },
                  })}
                >
                  {product.name}
                </Link>
              </h2>
              <div
                className={css({
                  display: "flex",
                  gap: "12px",
                  alignItems: "stretch",
                })}
              >
                {product.image ? (
                  <ImageWithFallback
                    src={product.image}
                    alt={product.name}
                    width={84}
                    height={112}
                    className={css({
                      borderRadius: "var(--radius-sm)",
                      objectFit: "cover",
                      flexShrink: 0,
                      aspectRatio: "3 / 4",
                      backgroundColor: "var(--surface-2)",
                    })}
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className={css({
                      width: "84px",
                      aspectRatio: "3 / 4",
                      backgroundColor: "var(--surface-2)",
                      borderRadius: "var(--radius-sm)",
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--muted)",
                    })}
                  >
                    <IconPhotoX width={36} height={36} />
                  </div>
                )}
                <div
                  className={css({
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: "4px",
                    minWidth: 0,
                  })}
                >
                  <div
                    className={css({
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: "8px",
                    })}
                  >
                    <div
                      className={css({
                        display: "flex",
                        flexDirection: "column",
                        gap: "2px",
                      })}
                    >
                      <p
                        className={css({
                          color: "var(--ink)",
                          fontSize: "1.125rem",
                          fontWeight: "bold",
                          margin: 0,
                          fontVariantNumeric: "tabular-nums",
                        })}
                      >
                        {product.price.toLocaleString()}원
                      </p>
                      <p
                        className={css({
                          color: "var(--muted)",
                          fontSize: "0.8125rem",
                          margin: 0,
                        })}
                      >
                        재고 {product.stock}개 이하
                      </p>
                    </div>
                    {branch && (
                      <AddToCartButton
                        source="list"
                        position={index + 1}
                        item={{
                          productId: product.id,
                          branchCode: code,
                          branchName: branch.name,
                          name: product.name,
                          price: product.price,
                          image: product.image,
                          stairNo: product.stairNo,
                          zoneNo: product.zoneNo,
                        }}
                        className={css({
                          // 카드 전체를 덮은 링크 위로 올린다.
                          position: "relative",
                          zIndex: 1,
                          flexShrink: 0,
                          minHeight: "38px",
                          padding: "0 12px",
                          fontSize: "0.8125rem",
                          borderRadius: "999px",
                        })}
                      />
                    )}
                  </div>
                  {product.stairNo !== null && product.zoneNo !== null ? (
                    <div
                      className={css({
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        columnGap: "12px",
                        rowGap: "4px",
                        alignSelf: "flex-end",
                      })}
                      aria-label={`진열 위치: ${product.stairNo < 0 ? `지하${-product.stairNo}층` : `${product.stairNo}층`} ${product.zoneNo}구역`}
                    >
                      <span
                        className={css({
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        })}
                      >
                        <IconStairs
                          width={16}
                          height={16}
                          stroke={2.25}
                          color="var(--muted)"
                          aria-hidden="true"
                        />
                        <span
                          className={css({
                            fontSize: "0.75rem",
                            fontWeight: 500,
                            color: "var(--muted)",
                            marginRight: "3px",
                          })}
                          aria-hidden="true"
                        >
                          층
                        </span>
                        <span
                          className={css({
                            fontWeight: "black",
                            fontSize: "1.25rem",
                            color: "var(--brand)",
                            lineHeight: 1,
                            fontVariantNumeric: "tabular-nums",
                          })}
                        >
                          {product.stairNo < 0
                            ? `B${-product.stairNo}`
                            : `${product.stairNo}F`}
                        </span>
                      </span>
                      <span
                        className={css({
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        })}
                      >
                        <IconMapPin
                          width={16}
                          height={16}
                          stroke={2.25}
                          color="var(--muted)"
                          aria-hidden="true"
                        />
                        <span
                          className={css({
                            fontSize: "0.75rem",
                            fontWeight: 500,
                            color: "var(--muted)",
                            marginRight: "3px",
                          })}
                          aria-hidden="true"
                        >
                          구역
                        </span>
                        <span
                          className={css({
                            backgroundColor: "var(--brand)",
                            color: "#fff",
                            padding: "3px 9px",
                            borderRadius: "8px",
                            fontSize: "1rem",
                            fontWeight: "bold",
                            lineHeight: 1.2,
                            fontVariantNumeric: "tabular-nums",
                          })}
                        >
                          {product.zoneNo}
                        </span>
                      </span>
                    </div>
                  ) : (
                    <span
                      className={css({
                        alignSelf: "flex-end",
                        fontSize: "0.8125rem",
                        color: "var(--muted)",
                      })}
                    >
                      진열 위치 정보 없음
                    </span>
                  )}
                </div>
              </div>
            </article>
          ))}
          {hasNextPage && (
            <button
              onClick={() => {
                fetchNextPage();
                trackEvent("product_load_more", { branch_code: code });
              }}
              disabled={isFetchingNextPage}
              className={css({
                minHeight: "44px",
                marginTop: "6px",
                color: "var(--ink-2)",
                fontWeight: 700,
                backgroundColor: "var(--surface)",
                border: "1px solid var(--line-strong)",
                borderRadius: "var(--radius)",
                cursor: "pointer",
                "&:disabled": { opacity: 0.5, cursor: "not-allowed" },
              })}
            >
              {isFetchingNextPage ? "로딩 중..." : "더 보기"}
            </button>
          )}
        </Search>
      </main>
    </AppShell>
  );
}
