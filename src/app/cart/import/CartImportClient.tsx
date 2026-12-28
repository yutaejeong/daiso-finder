"use client";

import { css } from "@styled-system/css";
import { IconArrowLeft, IconPhotoX } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ImageWithFallback } from "@/components/ImageWithFallback";
import { ScrollArea } from "@/components/ScrollArea";
import { SiteLogo } from "@/components/SiteLogo";
import { cartStore } from "@/lib/cart";
import type { FavoriteBranch } from "@/lib/favoriteBranches";
import { trackEvent } from "@/lib/gtag";
import {
  type CartImportProduct,
  type CartImportResponse,
  IMPORT_CHUNK_SIZE,
  MAX_IMPORT_ITEMS,
  type MallCartItem,
  chunk,
  mergeImportedItems,
  parseImportHash,
} from "@/lib/mallCart";
import { PRODUCT_SEARCH_CACHE } from "@/lib/queryCache";
import { formatFloor } from "@/lib/shelf";
import { BranchPicker } from "./BranchPicker";
import { ImportGuide } from "./ImportGuide";

/** 다이소에 요청이 몰리지 않도록 묶음을 하나씩 차례로 조회한다. */
async function lookUp(branchCode: string, ids: string[]) {
  const products: CartImportProduct[] = [];
  for (const part of chunk(ids, IMPORT_CHUNK_SIZE)) {
    const params = new URLSearchParams({ branchCode, ids: part.join(",") });
    const response = await fetch(`/api/cart-import?${params}`);
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.error || "상품을 조회하지 못했어요.");
    }
    products.push(...((await response.json()) as CartImportResponse).products);
  }
  return products;
}

const isAvailable = (product: CartImportProduct) =>
  product.stock > 0 && product.name !== null;

const noteClass = css({
  margin: 0,
  color: "var(--muted)",
  fontSize: "0.8125rem",
  lineHeight: 1.6,
  wordBreak: "keep-all",
});

function ProductRow({
  product,
  quantity,
  checked,
  onToggle,
}: {
  product: CartImportProduct;
  quantity: number | null;
  checked: boolean;
  onToggle: () => void;
}) {
  const available = isAvailable(product);
  const { stairNo, zoneNo } = product;

  return (
    <li className={css({ "& + &": { borderTop: "1px solid var(--line)" } })}>
      <label
        className={css({
          display: "flex",
          alignItems: "center",
          gap: "12px",
          padding: "12px 14px",
          cursor: "pointer",
          "&:has(input:disabled)": { cursor: "default", opacity: 0.65 },
        })}
      >
        <input
          type="checkbox"
          checked={available && checked}
          disabled={!available}
          onChange={onToggle}
          className={css({
            flexShrink: 0,
            width: "20px",
            height: "20px",
            accentColor: "var(--brand)",
          })}
        />
        {product.image ? (
          <ImageWithFallback
            src={product.image}
            alt=""
            width={48}
            height={64}
            className={css({
              flexShrink: 0,
              width: "48px",
              height: "64px",
              objectFit: "cover",
              borderRadius: "8px",
              backgroundColor: "var(--surface-2)",
            })}
          />
        ) : (
          <span
            aria-hidden="true"
            className={css({
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              width: "48px",
              height: "64px",
              color: "var(--muted)",
              borderRadius: "8px",
              backgroundColor: "var(--surface-2)",
            })}
          >
            <IconPhotoX width={22} height={22} />
          </span>
        )}
        <span className={css({ flex: 1, minWidth: 0 })}>
          <span
            className={css({
              display: "block",
              fontSize: "0.9375rem",
              fontWeight: 700,
              lineHeight: 1.4,
              wordBreak: "keep-all",
              overflowWrap: "anywhere",
            })}
          >
            {product.name ?? `상품 번호 ${product.id}`}
          </span>
          <span
            className={css({
              display: "block",
              color: "var(--muted)",
              fontSize: "0.8125rem",
              fontVariantNumeric: "tabular-nums",
            })}
          >
            {product.name === null
              ? "상품 정보를 찾지 못했어요"
              : `${product.price.toLocaleString()}원 · ${quantity ?? 1}개`}
          </span>
          {available && (
            <span
              className={css({
                display: "block",
                color: "var(--brand)",
                fontSize: "0.875rem",
                fontWeight: 800,
                fontVariantNumeric: "tabular-nums",
              })}
            >
              {stairNo !== null && zoneNo !== null
                ? `${formatFloor(stairNo)} · ${zoneNo}구역 · `
                : ""}
              재고 {product.stock}개
            </span>
          )}
        </span>
      </label>
    </li>
  );
}

function ProductSection({
  title,
  products,
  items,
  excluded,
  onToggle,
}: {
  title: string;
  products: CartImportProduct[];
  items: MallCartItem[];
  excluded: string[];
  onToggle: (id: string) => void;
}) {
  if (products.length === 0) return null;
  return (
    <section className={css({ flexShrink: 0 })}>
      <h2 className={css({ margin: "0 0 8px", fontSize: "1rem" })}>
        {title} {products.length}개
      </h2>
      <ul
        className={css({
          margin: 0,
          padding: 0,
          listStyle: "none",
          backgroundColor: "var(--surface)",
          border: "1px solid var(--line)",
          borderRadius: "var(--radius-lg)",
          boxShadow: "var(--shadow-1)",
        })}
      >
        {products.map((product) => (
          <ProductRow
            key={product.id}
            product={product}
            quantity={
              items.find(({ productId }) => productId === product.id)
                ?.quantity ?? null
            }
            checked={!excluded.includes(product.id)}
            onToggle={() => onToggle(product.id)}
          />
        ))}
      </ul>
    </section>
  );
}

export function CartImportClient() {
  const router = useRouter();
  const [items, setItems] = useState<MallCartItem[]>([]);
  const [isTruncated, setIsTruncated] = useState(false);
  const [branch, setBranch] = useState<FavoriteBranch | null>(null);
  const [excluded, setExcluded] = useState<string[]>([]);

  const load = (found: MallCartItem[], method: "bookmark" | "paste") => {
    setItems(found.slice(0, MAX_IMPORT_ITEMS));
    setIsTruncated(found.length > MAX_IMPORT_ITEMS);
    setExcluded([]);
    trackEvent("mall_cart_load", { method, item_count: found.length });
  };

  // 북마크가 넘긴 목록. 읽은 뒤 주소에서 지워 새로고침·공유에 남지 않게 한다.
  useEffect(() => {
    const readHash = () => {
      const found = parseImportHash(window.location.hash);
      if (found.length === 0) return;
      window.history.replaceState(null, "", window.location.pathname);
      load(found, "bookmark");
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  const ids = items.map(({ productId }) => productId);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["cart-import", branch?.code, ids],
    enabled: branch !== null && ids.length > 0,
    refetchOnWindowFocus: false,
    ...PRODUCT_SEARCH_CACHE,
    meta: { suppressGlobalError: true },
    queryFn: async () => {
      const products = await lookUp(branch!.code, ids);
      trackEvent("mall_cart_check", {
        branch_code: branch!.code,
        item_count: ids.length,
        result_count: products.filter(isAvailable).length,
      });
      return products;
    },
  });

  const available = data?.filter(isAvailable) ?? [];
  const unavailable = data?.filter((product) => !isAvailable(product)) ?? [];
  const chosen = available.filter(({ id }) => !excluded.includes(id));

  const addToCart = () => {
    if (!branch) return;
    cartStore.update((cart) =>
      mergeImportedItems(
        cart,
        chosen.map((product) => ({
          productId: product.id,
          branchCode: branch.code,
          branchName: branch.name,
          name: product.name ?? "",
          price: product.price,
          image: product.image,
          stairNo: product.stairNo,
          zoneNo: product.zoneNo,
          quantity:
            items.find(({ productId }) => productId === product.id)?.quantity ??
            null,
        })),
      ),
    );
    trackEvent("mall_cart_add", {
      branch_code: branch.code,
      item_count: chosen.length,
    });
    router.push("/cart");
  };

  return (
    <main
      className={css({
        display: "flex",
        flexDirection: "column",
        flex: 1,
        minHeight: 0,
      })}
    >
      <div className="app-header">
        <SiteLogo />
        <Link href="/cart" className="cart-link">
          <IconArrowLeft aria-hidden="true" width={16} height={16} />
          <span>장바구니</span>
        </Link>
      </div>
      <h1
        className={css({
          marginBottom: "14px",
          fontSize: "1.5rem",
          wordBreak: "keep-all",
        })}
      >
        다이소몰 장바구니 가져오기
      </h1>

      <ScrollArea viewportClassName={css({ gap: "16px" })}>
        {items.length === 0 ? (
          <ImportGuide onPaste={(found) => load(found, "paste")} />
        ) : (
          <>
            <div
              className={css({
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                flexShrink: 0,
              })}
            >
              <p className={css({ margin: 0, fontWeight: 700 })}>
                다이소몰에서 상품 {items.length}개를 찾았어요
              </p>
              <button
                type="button"
                onClick={() => setItems([])}
                className={`btn ${css({ minHeight: "36px", fontSize: "0.8125rem" })}`}
              >
                다시 가져오기
              </button>
            </div>
            {isTruncated && (
              <p className={noteClass}>
                한 번에 {MAX_IMPORT_ITEMS}개까지 가져와서 나머지는 뺐어요.
              </p>
            )}
            <BranchPicker selected={branch} onSelect={setBranch} />
            <div role="status" className={css({ flexShrink: 0 })}>
              {isFetching && (
                <p className={noteClass}>
                  {branch?.name}에서 재고와 진열 위치를 찾는 중이에요
                </p>
              )}
              {!isFetching && data && available.length === 0 && (
                <p className={noteClass}>
                  이 매장에는 재고가 확인되는 상품이 없어요. 가맹점은 재고를
                  공개하지 않는 곳이 많으니 다른 매장도 골라 보세요.
                </p>
              )}
            </div>
            {error && !isFetching && (
              <div role="alert" className={css({ flexShrink: 0 })}>
                <p className={css({ margin: "0 0 8px" })}>{error.message}</p>
                <button type="button" onClick={() => refetch()} className="btn">
                  다시 시도
                </button>
              </div>
            )}
            {!isFetching && (
              <>
                <ProductSection
                  title="살 수 있는 상품"
                  products={available}
                  items={items}
                  excluded={excluded}
                  onToggle={(id) =>
                    setExcluded((prev) =>
                      prev.includes(id)
                        ? prev.filter((other) => other !== id)
                        : [...prev, id],
                    )
                  }
                />
                <ProductSection
                  title="이 매장에 없는 상품"
                  products={unavailable}
                  items={items}
                  excluded={excluded}
                  onToggle={() => {}}
                />
              </>
            )}
          </>
        )}
      </ScrollArea>

      {items.length > 0 && available.length > 0 && !isFetching && (
        <div
          className={css({
            flexShrink: 0,
            paddingTop: "12px",
            borderTop: "1px solid var(--line)",
          })}
        >
          <button
            type="button"
            disabled={chosen.length === 0}
            onClick={addToCart}
            className={`btn btn-red ${css({ width: "100%" })}`}
          >
            {chosen.length}개 장바구니에 담기
          </button>
        </div>
      )}
    </main>
  );
}
