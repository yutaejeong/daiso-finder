"use client";

import { SimplifiedBranch } from "@/app/api/branches/types";
import {
  ProductDetailResponse,
  SimplifiedProductInfo,
} from "@/app/api/products/types";
import { AddToCartButton } from "@/components/AddToCartButton";
import { AppHeader } from "@/components/AppHeader";
import { AppShell } from "@/components/AppShell";
import { ImageViewerDialog } from "@/components/ImageViewerDialog";
import { DaisoMallLink } from "@/components/DaisoMallLink";
import { ScrollArea } from "@/components/ScrollArea";
import { daisoMallProductUrl } from "@/lib/daisoMall";
import { css } from "@styled-system/css";
import {
  IconArrowLeft,
  IconBuildingStore,
  IconMapPin,
  IconPhotoX,
  IconStairs,
} from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { trackEvent } from "@/lib/gtag";
import { trackJourneyStep, trackProductFound } from "@/lib/journey";
import { formatFloor } from "@/lib/shelf";
import { sendViewBeacon } from "@/lib/viewBeacon";

interface Props {
  code: string;
  productId: string;
  branch: SimplifiedBranch;
  product: SimplifiedProductInfo | null;
}

export function ProductClient({ code, productId, branch, product }: Props) {
  const name = product?.name ?? null;
  const image = product?.image ?? null;
  const price = product?.price ?? null;
  const { data, isLoading, isError, error, refetch, isFetching } =
    useQuery<ProductDetailResponse>({
      queryKey: ["product-detail", code, productId],
      queryFn: async () => {
        const params = new URLSearchParams({ branchCode: code });
        const res = await fetch(
          `/api/products/${productId}?${params.toString()}`,
        );
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(
            body?.error || "상품 정보를 불러오는 중 오류가 발생했습니다.",
            { cause: body?.detail },
          );
        }
        return res.json();
      },
      meta: { suppressGlobalError: true },
    });

  const stock = data?.stock ?? null;
  const stairNo = data?.stairNo ?? null;
  const zoneNo = data?.zoneNo ?? null;
  const otherBranches = data?.otherBranches ?? [];
  // 응답을 받았고 이 매장 재고가 0 일 때만. 조회 중·오류일 때는 품절로 보지 않는다.
  const isOutOfStock = data !== undefined && (data.stock ?? 0) <= 0;

  // 상품 상세 도달. 목록에서 눌러 들어왔든 링크로 바로 들어왔든 한 번만 남긴다.
  const reportedViewRef = useRef<string | null>(null);
  useEffect(() => {
    const key = `${code}:${productId}`;
    if (reportedViewRef.current === key) return;
    reportedViewRef.current = key;
    trackJourneyStep("product_view", {
      branch_code: code,
      product_id: productId,
      product_name: name ?? undefined,
    });
    // 인기 상품 집계용. GA4 와 별개로 서버 로그에 남긴다.
    sendViewBeacon({
      type: "product_view",
      branchCode: code,
      productId,
      productName: name,
    });
  }, [code, productId, name]);

  // 재고·진열 위치까지 확인한 순간이 이 서비스의 목적 달성 지점이다.
  // 위치를 못 받았거나 품절이면 여기까지 와서 이탈한 것으로 읽어야 한다.
  const reportedResultRef = useRef<string | null>(null);
  useEffect(() => {
    if (isLoading || isFetching) return;
    if (!isError && data === undefined) return;

    const key = `${code}:${productId}`;
    if (reportedResultRef.current === key) return;
    reportedResultRef.current = key;

    if (isError) {
      trackEvent("product_detail_error", {
        branch_code: code,
        product_id: productId,
        message: error?.message?.slice(0, 100),
      });
      return;
    }

    const hasLocation = stairNo !== null && zoneNo !== null;
    trackJourneyStep("product_located", {
      branch_code: code,
      product_id: productId,
      has_location: hasLocation,
      is_out_of_stock: isOutOfStock,
      stock: stock ?? 0,
      other_branch_count: otherBranches.length,
    });
    // 위치를 못 받았거나 품절이면 단계는 밟았어도 목적은 이루지 못한 것이다.
    if (hasLocation && !isOutOfStock) {
      trackProductFound("detail", {
        branch_code: code,
        product_id: productId,
      });
    }
  }, [
    code,
    productId,
    isLoading,
    isFetching,
    isError,
    error,
    data,
    stairNo,
    zoneNo,
    stock,
    isOutOfStock,
    otherBranches.length,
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
        <AppHeader />

        <Link
          href={`/branch/${code}`} prefetch={false}
          className={css({
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            marginBottom: "14px",
            padding: "6px 12px 6px 8px",
            color: "var(--ink-2)",
            fontSize: "0.8125rem",
            fontWeight: 600,
            backgroundColor: "var(--surface)",
            border: "1px solid var(--line)",
            borderRadius: "999px",
            boxShadow: "var(--shadow-1)",
            width: "fit-content",
            maxWidth: "100%",
          })}
        >
          <IconArrowLeft
            width={16}
            height={16}
            aria-hidden="true"
            className={css({ flexShrink: 0 })}
          />
          <span
            className={css({
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            })}
          >
            <mark
              className={css({
                backgroundColor: "transparent",
                backgroundImage: "none",
                color: "inherit",
                padding: 0,
              })}
            >
              {branch.name}
            </mark>
            <span> 상품 검색으로 돌아가기</span>
          </span>
        </Link>

        <ScrollArea viewportClassName={css({ gap: "14px" })}>
          {/* 상품 헤더 */}
          <article
            className={css({
              display: "flex",
              gap: "14px",
              padding: "16px",
              backgroundColor: "var(--surface)",
              borderRadius: "var(--radius-lg)",
              border: "1px solid var(--line)",
              boxShadow: "var(--shadow-1)",
            })}
          >
            {image ? (
              <ImageViewerDialog
                src={image}
                alt={name ?? "상품 이미지"}
                thumbnailWidth={96}
                thumbnailHeight={128}
                onOpen={() =>
                  trackEvent("product_image_zoom", {
                    branch_code: code,
                    product_id: productId,
                  })
                }
              />
            ) : (
              <div
                aria-hidden="true"
                className={css({
                  width: "96px",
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
                <IconPhotoX width={40} height={40} />
              </div>
            )}
            <div
              className={css({
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: "8px",
              })}
            >
              <h1
                className={css({
                  fontSize: "1.05rem",
                  fontWeight: "bold",
                  wordBreak: "keep-all",
                  lineHeight: 1.4,
                  color: "var(--ink)",
                  margin: 0,
                })}
              >
                {name ?? "상품 상세"}
              </h1>
              {price !== null && (
                <p
                  className={css({
                    color: "var(--ink)",
                    fontSize: "1.25rem",
                    fontWeight: "bold",
                    margin: 0,
                    fontVariantNumeric: "tabular-nums",
                  })}
                >
                  {price.toLocaleString()}원
                </p>
              )}
            </div>
          </article>

          {/* 현재 지점 재고/위치 */}
          <section
            className={css({
              padding: "16px",
              backgroundColor: "var(--surface)",
              borderRadius: "var(--radius-lg)",
              border: "1px solid var(--line)",
              boxShadow: "var(--shadow-1)",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            })}
          >
            <h2
              className={css({
                fontSize: "1rem",
                fontWeight: "bold",
                margin: 0,
                display: "flex",
                alignItems: "center",
                gap: "6px",
              })}
            >
              <IconBuildingStore
                width={20}
                height={20}
                color="var(--brand)"
                aria-hidden="true"
              />
              <span>
                <mark>{branch.name}</mark> 재고·위치
              </span>
            </h2>

            <div
              className={css({
                display: "flex",
                flexWrap: "wrap",
                gap: "12px",
              })}
            >
              <div
                className={css({
                  flex: "1 1 120px",
                  backgroundColor: "var(--surface-2)",
                  borderRadius: "var(--radius)",
                  padding: "12px",
                  textAlign: "center",
                })}
              >
                <p
                  className={css({
                    fontSize: "0.75rem",
                    color: "var(--muted)",
                    margin: "0 0 4px",
                  })}
                >
                  재고
                </p>
                <p
                  className={css({
                    fontSize: "1.25rem",
                    fontWeight: "black",
                    color: stock && stock > 0 ? "var(--brand)" : "var(--muted)",
                    margin: 0,
                    fontVariantNumeric: "tabular-nums",
                  })}
                >
                  {stock === null
                    ? isLoading
                      ? "조회 중..."
                      : "-"
                    : stock > 0
                      ? `${stock}개 이하`
                      : "품절"}
                </p>
              </div>
              <div
                className={css({
                  flex: "1 1 120px",
                  backgroundColor: "var(--surface-2)",
                  borderRadius: "var(--radius)",
                  padding: "12px",
                  textAlign: "center",
                })}
                aria-label={
                  stairNo !== null && zoneNo !== null
                    ? `진열 위치: ${stairNo < 0 ? `지하${-stairNo}층` : `${stairNo}층`} ${zoneNo}구역`
                    : "진열 위치 정보 없음"
                }
              >
                <p
                  className={css({
                    fontSize: "0.75rem",
                    color: "var(--muted)",
                    margin: "0 0 4px",
                  })}
                >
                  진열 위치
                </p>
                {stairNo !== null && zoneNo !== null ? (
                  <p
                    className={css({
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "10px",
                      margin: 0,
                    })}
                  >
                    <span
                      className={css({
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "3px",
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
                          fontWeight: "black",
                          fontSize: "1.25rem",
                          color: "var(--brand)",
                          lineHeight: 1,
                          fontVariantNumeric: "tabular-nums",
                        })}
                      >
                        {formatFloor(stairNo)}
                      </span>
                    </span>
                    <span
                      className={css({
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "3px",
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
                          backgroundColor: "var(--brand)",
                          color: "#fff",
                          padding: "2px 8px",
                          borderRadius: "4px",
                          fontSize: "1rem",
                          fontWeight: "bold",
                          lineHeight: 1.2,
                          fontVariantNumeric: "tabular-nums",
                        })}
                      >
                        {zoneNo}
                      </span>
                    </span>
                  </p>
                ) : (
                  <p
                    className={css({
                      fontSize: "1rem",
                      color: "var(--muted)",
                      margin: 0,
                    })}
                  >
                    {isLoading ? "조회 중..." : "정보 없음"}
                  </p>
                )}
              </div>
            </div>

            {/* 위치까지 알아야 담을 수 있다. 품절이거나 조회에 실패하면 감춘다. */}
            {product && !isError && !isOutOfStock && (
              <AddToCartButton
                source="detail"
                disabled={data === undefined}
                item={{
                  productId,
                  branchCode: code,
                  branchName: branch.name,
                  name: product.name,
                  price: product.price,
                  image: product.image,
                  stairNo,
                  zoneNo,
                }}
                className="w-100"
              />
            )}

            {isOutOfStock && (
              <div
                className={css({
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                })}
              >
                <p
                  className={css({
                    margin: 0,
                    fontSize: "0.875rem",
                    lineHeight: 1.5,
                    color: "var(--ink-2)",
                    wordBreak: "keep-all",
                  })}
                >
                  이 매장에는 지금 재고가 없어요. 다이소몰에서 온라인으로 주문할
                  수 있는지 확인해 보세요.
                </p>
                <DaisoMallLink
                  href={daisoMallProductUrl(productId)}
                  eventParams={{
                    source: "product_detail",
                    branch_code: code,
                    product_id: productId,
                  }}
                >
                  다이소몰에서 이 상품 보기
                </DaisoMallLink>
              </div>
            )}
          </section>

          {/* 다른 지점 재고 */}
          <section
            className={css({
              padding: "16px",
              backgroundColor: "var(--surface)",
              borderRadius: "var(--radius-lg)",
              border: "1px solid var(--line)",
              boxShadow: "var(--shadow-1)",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            })}
          >
            <h2
              className={css({
                fontSize: "1rem",
                fontWeight: "bold",
                margin: 0,
                display: "flex",
                alignItems: "center",
                gap: "6px",
              })}
            >
              <IconMapPin
                width={20}
                height={20}
                color="var(--brand)"
                aria-hidden="true"
              />
              <span>이 상품이 있는 다른 지점</span>
            </h2>

            {isError ? (
              <div
                role="alert"
                className={css({
                  textAlign: "center",
                  padding: "20px 8px",
                  color: "var(--ink-2)",
                })}
              >
                <p className={css({ margin: "0 0 12px" })}>{error.message}</p>
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="btn btn-red"
                >
                  다시 시도
                </button>
              </div>
            ) : isLoading || isFetching ? (
              <p
                role="status"
                aria-live="polite"
                className={css({
                  textAlign: "center",
                  color: "var(--muted)",
                  padding: "16px 0",
                  margin: 0,
                })}
              >
                주변 지점 재고를 확인하고 있어요...
              </p>
            ) : otherBranches.length === 0 ? (
              <p
                className={css({
                  textAlign: "center",
                  color: "var(--muted)",
                  padding: "16px 0",
                  margin: 0,
                })}
              >
                주변에 이 상품이 있는 다른 지점을 찾지 못했어요.
              </p>
            ) : (
              <ul
                className={css({
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                })}
              >
                {otherBranches.map((other, index) => (
                  <li key={other.code}>
                    <Link
                      href={`/branch/${other.code}/product/${productId}`}
                      prefetch={false}
                      onClick={() =>
                        trackEvent("other_branch_click", {
                          from_branch_code: code,
                          branch_code: other.code,
                          product_id: productId,
                          result_position: index + 1,
                          distance_km: other.distanceKm ?? undefined,
                        })
                      }
                      className={css({
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        padding: "12px",
                        backgroundColor: "var(--surface-2)",
                        borderRadius: "var(--radius)",
                        border: "1px solid var(--line)",
                        textDecoration: "none",
                        color: "inherit",
                        transition:
                          "border-color 150ms ease, transform 150ms ease",
                        _active: { transform: "scale(0.985)" },
                        "@media (hover: hover)": {
                          "&:hover": { borderColor: "var(--line-strong)" },
                        },
                      })}
                    >
                      <div className={css({ minWidth: 0 })}>
                        <p
                          className={css({
                            fontWeight: "bold",
                            fontSize: "0.95rem",
                            color: "var(--ink)",
                            margin: "0 0 2px",
                            wordBreak: "keep-all",
                          })}
                        >
                          {other.name}
                        </p>
                        <p
                          className={css({
                            fontSize: "0.8125rem",
                            color: "var(--muted)",
                            margin: 0,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          })}
                        >
                          {other.distanceKm !== null
                            ? `${other.distanceKm.toFixed(1)}km · `
                            : ""}
                          {other.address}
                        </p>
                      </div>
                      <span
                        className={css({
                          flexShrink: 0,
                          fontSize: "0.875rem",
                          fontWeight: "bold",
                          color: "var(--brand)",
                          fontVariantNumeric: "tabular-nums",
                        })}
                      >
                        재고 {other.stock}개 이하
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </ScrollArea>
      </main>
    </AppShell>
  );
}
