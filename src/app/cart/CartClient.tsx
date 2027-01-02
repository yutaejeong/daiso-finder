"use client";

import { css } from "@styled-system/css";
import {
  IconArrowLeft,
  IconDownload,
  IconMinus,
  IconPhotoX,
  IconPlus,
  IconShoppingCart,
  IconTrash,
} from "@tabler/icons-react";
import Link from "next/link";
import { FavoriteBranchButton } from "@/components/FavoriteBranchButton";
import { ImageWithFallback } from "@/components/ImageWithFallback";
import { ScrollArea } from "@/components/ScrollArea";
import { SiteLogo } from "@/components/SiteLogo";
import { statusIconClass, statusTitleClass } from "@/components/statusStyles";
import { useIsHydrated, useLocalStore } from "@/hooks/useLocalStore";
import {
  type CartItem,
  type CartView,
  MAX_CART_QUANTITY,
  cartStore,
  cartTotals,
  cartViewStore,
  groupCartByBranch,
  removeCartItem,
  setCartQuantity,
} from "@/lib/cart";
import { favoriteBranchStore } from "@/lib/favoriteBranches";
import { trackEvent } from "@/lib/gtag";
import { CART_IMPORT_PATH } from "@/lib/mallCart";
import { describeShelf, formatFloor } from "@/lib/shelf";

const VIEWS: { value: CartView; label: string }[] = [
  { value: "branch", label: "매장별" },
  { value: "all", label: "전체" },
];

const listClass = css({ listStyle: "none", margin: 0, padding: 0 });

const cardClass = css({
  flexShrink: 0,
  backgroundColor: "var(--surface)",
  border: "1px solid var(--line)",
  borderRadius: "var(--radius-lg)",
  boxShadow: "var(--shadow-1)",
});

const textButtonClass = css({
  flexShrink: 0,
  minHeight: "36px",
  padding: "0 8px",
  color: "var(--muted)",
  fontSize: "0.8125rem",
  fontWeight: 600,
  backgroundColor: "transparent",
  border: "none",
  borderRadius: "8px",
  cursor: "pointer",
  "@media (hover: hover)": {
    "&:hover": { color: "var(--ink)", backgroundColor: "var(--surface-2)" },
  },
});

const stepButtonClass = css({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: "36px",
  height: "36px",
  padding: 0,
  color: "var(--ink-2)",
  backgroundColor: "transparent",
  border: "none",
  cursor: "pointer",
  "&:disabled": { color: "var(--line-strong)", cursor: "not-allowed" },
});

const formatWon = (price: number) => `${price.toLocaleString()}원`;

/** 되돌릴 수 없으므로 한 번 묻고 비운다. `branch` 가 없으면 전부. */
function clearCart(branch?: { code: string; name: string }) {
  const message = branch
    ? `${branch.name}에서 담은 상품을 모두 뺄까요?`
    : "장바구니를 모두 비울까요?";
  if (!window.confirm(message)) return;
  trackEvent("cart_clear", {
    scope: branch ? "branch" : "all",
    branch_code: branch?.code,
  });
  cartStore.update((items) =>
    branch ? items.filter((item) => item.branchCode !== branch.code) : [],
  );
}

function CartRow({
  item,
  showBranch,
}: {
  item: CartItem;
  showBranch: boolean;
}) {
  const { stairNo, zoneNo } = item;
  const changeQuantity = (quantity: number) =>
    cartStore.update((items) => setCartQuantity(items, item, quantity));

  return (
    <li
      className={css({
        display: "flex",
        gap: "12px",
        padding: "14px",
        "& + &": { borderTop: "1px solid var(--line)" },
      })}
    >
      {item.image ? (
        <ImageWithFallback
          src={item.image}
          alt=""
          width={60}
          height={80}
          className={css({
            flexShrink: 0,
            width: "60px",
            height: "80px",
            objectFit: "cover",
            borderRadius: "8px",
            backgroundColor: "var(--surface-2)",
          })}
        />
      ) : (
        <div
          aria-hidden="true"
          className={css({
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            width: "60px",
            height: "80px",
            color: "var(--muted)",
            borderRadius: "8px",
            backgroundColor: "var(--surface-2)",
          })}
        >
          <IconPhotoX width={26} height={26} />
        </div>
      )}
      <div className={css({ flex: 1, minWidth: 0 })}>
        {showBranch && (
          <p
            className={css({
              margin: "0 0 2px",
              color: "var(--muted)",
              fontSize: "0.75rem",
              fontWeight: 600,
            })}
          >
            {item.branchName}
          </p>
        )}
        <Link
          href={`/branch/${item.branchCode}/product/${item.productId}`}
          prefetch={false}
          onClick={() =>
            trackEvent("cart_item_click", {
              branch_code: item.branchCode,
              product_id: item.productId,
            })
          }
          className={css({
            display: "block",
            color: "var(--ink)",
            fontSize: "0.9375rem",
            fontWeight: 700,
            lineHeight: 1.4,
            wordBreak: "keep-all",
            overflowWrap: "anywhere",
          })}
        >
          {item.name}
        </Link>
        {stairNo !== null && zoneNo !== null ? (
          <p
            aria-label={describeShelf(stairNo, zoneNo)}
            className={css({
              margin: "4px 0 0",
              color: "var(--brand)",
              fontSize: "0.9375rem",
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
            })}
          >
            {formatFloor(stairNo)} · {zoneNo}구역
          </p>
        ) : (
          <p
            className={css({
              margin: "4px 0 0",
              color: "var(--muted)",
              fontSize: "0.8125rem",
            })}
          >
            진열 위치 정보 없음
          </p>
        )}
        <div
          className={css({
            display: "flex",
            alignItems: "center",
            gap: "8px",
            marginTop: "8px",
          })}
        >
          <div
            role="group"
            aria-label={`${item.name} 수량`}
            className={css({
              display: "inline-flex",
              alignItems: "center",
              border: "1px solid var(--line-strong)",
              borderRadius: "10px",
            })}
          >
            <button
              type="button"
              aria-label="수량 줄이기"
              disabled={item.quantity <= 1}
              onClick={() => changeQuantity(item.quantity - 1)}
              className={stepButtonClass}
            >
              <IconMinus aria-hidden="true" width={16} height={16} />
            </button>
            <span
              aria-live="polite"
              className={css({
                minWidth: "22px",
                textAlign: "center",
                fontSize: "0.9375rem",
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
              })}
            >
              {item.quantity}
            </span>
            <button
              type="button"
              aria-label="수량 늘리기"
              disabled={item.quantity >= MAX_CART_QUANTITY}
              onClick={() => changeQuantity(item.quantity + 1)}
              className={stepButtonClass}
            >
              <IconPlus aria-hidden="true" width={16} height={16} />
            </button>
          </div>
          <strong
            className={css({
              flex: 1,
              textAlign: "right",
              fontVariantNumeric: "tabular-nums",
            })}
          >
            {formatWon(item.price * item.quantity)}
          </strong>
          <button
            type="button"
            aria-label={`${item.name} 장바구니에서 빼기`}
            onClick={() => {
              cartStore.update((items) => removeCartItem(items, item));
              trackEvent("cart_remove", {
                branch_code: item.branchCode,
                product_id: item.productId,
                product_name: item.name,
                source: "cart",
              });
            }}
            className={css({
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              width: "36px",
              height: "36px",
              marginRight: "-8px",
              padding: 0,
              color: "var(--muted)",
              backgroundColor: "transparent",
              border: "none",
              borderRadius: "50%",
              cursor: "pointer",
              "@media (hover: hover)": {
                "&:hover": {
                  color: "var(--danger)",
                  backgroundColor: "var(--surface-2)",
                },
              },
            })}
          >
            <IconTrash aria-hidden="true" width={18} height={18} />
          </button>
        </div>
      </div>
    </li>
  );
}

function EmptyCart() {
  return (
    <section
      className={css({
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "18px",
        textAlign: "center",
      })}
    >
      <span className={statusIconClass}>
        <IconShoppingCart aria-hidden="true" width={34} height={34} />
      </span>
      <div>
        <h2 className={statusTitleClass}>장바구니가 비어 있어요</h2>
        <p className="text-muted">
          매장에서 상품을 검색해 담으면
          <br />
          진열 위치 순서로 모아 보여드려요.
        </p>
      </div>
      <div className={css({ display: "grid", gap: "8px" })}>
        <Link href="/" prefetch={false} className="btn btn-red">
          매장 찾기
        </Link>
        <Link href={CART_IMPORT_PATH} prefetch={false} className="btn">
          <IconDownload aria-hidden="true" width={18} height={18} />
          다이소몰 장바구니 가져오기
        </Link>
      </div>
    </section>
  );
}

export function CartClient() {
  const items = useLocalStore(cartStore);
  const view = useLocalStore(cartViewStore);
  const favorites = useLocalStore(favoriteBranchStore);
  const isHydrated = useIsHydrated();
  const totals = cartTotals(items);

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
        <Link href="/" prefetch={false} className="cart-link">
          <IconArrowLeft aria-hidden="true" width={16} height={16} />
          <span>매장 찾기</span>
        </Link>
      </div>
      <div
        className={css({
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0,
          marginBottom: "14px",
        })}
      >
        <h1 className={css({ margin: 0, fontSize: "1.5rem" })}>장바구니</h1>
        {items.length > 0 && (
          <Link
            href={CART_IMPORT_PATH} prefetch={false}
            className={css({
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              minHeight: "36px",
              color: "var(--ink-2)",
              fontSize: "0.8125rem",
              fontWeight: 600,
            })}
          >
            <IconDownload aria-hidden="true" width={16} height={16} />
            다이소몰에서 가져오기
          </Link>
        )}
      </div>

      {/* 저장소를 읽기 전에는 비었는지 알 수 없으므로 아무것도 그리지 않는다. */}
      {isHydrated && items.length === 0 && <EmptyCart />}
      {items.length > 0 && (
        <>
          <fieldset className="segmented">
            <legend className="sr-only">보기 방식</legend>
            {VIEWS.map(({ value, label }) => (
              <label key={value}>
                <input
                  type="radio"
                  name="cart-view"
                  value={value}
                  checked={view === value}
                  onChange={() => {
                    cartViewStore.update(() => value);
                    trackEvent("cart_view_change", { view: value });
                  }}
                  className="sr-only"
                />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>

          <ScrollArea viewportClassName={css({ gap: "12px" })}>
            {view === "branch" ? (
              groupCartByBranch(items, favorites).map((group) => (
                <section
                  key={group.code}
                  aria-labelledby={`cart-branch-${group.code}`}
                  className={cardClass}
                >
                  <div
                    className={css({
                      display: "flex",
                      alignItems: "center",
                      gap: "2px",
                      padding: "8px 8px 8px 14px",
                      borderBottom: "1px solid var(--line)",
                    })}
                  >
                    <div className={css({ flex: 1, minWidth: 0 })}>
                      <h2
                        id={`cart-branch-${group.code}`}
                        className={css({
                          margin: 0,
                          fontSize: "1rem",
                          fontWeight: 800,
                          wordBreak: "keep-all",
                        })}
                      >
                        <Link href={`/branch/${group.code}`} prefetch={false}>
                          {group.name}
                        </Link>
                      </h2>
                      <p
                        className={css({
                          margin: 0,
                          color: "var(--muted)",
                          fontSize: "0.8125rem",
                          fontVariantNumeric: "tabular-nums",
                        })}
                      >
                        상품 {group.items.length}개 ·{" "}
                        {formatWon(cartTotals(group.items).price)}
                      </p>
                    </div>
                    <FavoriteBranchButton branch={group} source="cart" />
                    <button
                      type="button"
                      onClick={() => clearCart(group)}
                      aria-label={`${group.name} 상품 비우기`}
                      className={textButtonClass}
                    >
                      비우기
                    </button>
                  </div>
                  <ul className={listClass}>
                    {group.items.map((item) => (
                      <CartRow
                        key={item.productId}
                        item={item}
                        showBranch={false}
                      />
                    ))}
                  </ul>
                </section>
              ))
            ) : (
              <>
                <div
                  className={css({
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: "-8px",
                    color: "var(--muted)",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                  })}
                >
                  <span>최근 담은 순</span>
                  <button
                    type="button"
                    onClick={() => clearCart()}
                    className={textButtonClass}
                  >
                    모두 비우기
                  </button>
                </div>
                <div className={cardClass}>
                  <ul className={listClass}>
                    {items.map((item) => (
                      <CartRow
                        key={`${item.branchCode}:${item.productId}`}
                        item={item}
                        showBranch
                      />
                    ))}
                  </ul>
                </div>
              </>
            )}
          </ScrollArea>

          <div
            className={css({
              flexShrink: 0,
              paddingTop: "12px",
              borderTop: "1px solid var(--line)",
            })}
          >
            <p
              className={css({
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                margin: "0 0 4px",
                fontVariantNumeric: "tabular-nums",
              })}
            >
              <span className={css({ color: "var(--ink-2)", fontWeight: 600 })}>
                총 {totals.quantity}개
              </span>
              <strong className={css({ fontSize: "1.25rem" })}>
                {formatWon(totals.price)}
              </strong>
            </p>
            <p
              className={css({
                margin: 0,
                color: "var(--muted)",
                fontSize: "0.75rem",
                wordBreak: "keep-all",
              })}
            >
              가격과 진열 위치는 담을 때 기준이에요. 지금 재고는 상품을 눌러
              확인하세요.
            </p>
          </div>
        </>
      )}
    </main>
  );
}
