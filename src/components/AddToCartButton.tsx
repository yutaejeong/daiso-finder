"use client";

import { css } from "@styled-system/css";
import { IconCheck, IconShoppingCartPlus } from "@tabler/icons-react";
import clsx from "clsx";
import { announceCartAdd } from "@/components/CartToast";
import { useLocalStore } from "@/hooks/useLocalStore";
import {
  type CartItem,
  addCartItem,
  cartStore,
  isSameCartItem,
  removeCartItem,
} from "@/lib/cart";
import { trackEvent } from "@/lib/gtag";

interface Props {
  item: Omit<CartItem, "quantity">;
  /** 어디서 담았는지(GA). 검색 결과 목록이거나 상품 상세. */
  source: "list" | "detail";
  /** 결과 목록에서 몇 번째 상품인지(GA). */
  position?: number;
  disabled?: boolean;
  className?: string;
}

/** 담기 ↔ 담김. 한 번 더 누르면 뺀다. 수량은 장바구니 화면에서 바꾼다. */
export function AddToCartButton({
  item,
  source,
  position,
  disabled,
  className,
}: Props) {
  const inCart = useLocalStore(cartStore).some((other) =>
    isSameCartItem(other, item),
  );

  const toggle = () => {
    cartStore.update((items) =>
      inCart ? removeCartItem(items, item) : addCartItem(items, item),
    );
    trackEvent(inCart ? "cart_remove" : "cart_add", {
      branch_code: item.branchCode,
      product_id: item.productId,
      product_name: item.name,
      source,
      result_position: position,
    });
    if (!inCart) announceCartAdd();
  };

  return (
    <button
      type="button"
      aria-pressed={inCart}
      aria-label={`${item.name} 장바구니에 담기`}
      disabled={disabled}
      onClick={toggle}
      className={clsx(
        "btn",
        css({
          "&[aria-pressed=true]": {
            color: "var(--brand)",
            backgroundColor: "var(--brand-tint)",
            borderColor: "var(--brand)",
          },
        }),
        className,
      )}
    >
      {inCart ? (
        <IconCheck aria-hidden="true" width={18} height={18} stroke={2.5} />
      ) : (
        <IconShoppingCartPlus aria-hidden="true" width={18} height={18} />
      )}
      <span>
        {source === "detail" ? "장바구니에 " : ""}
        {inCart ? "담김" : "담기"}
      </span>
    </button>
  );
}
