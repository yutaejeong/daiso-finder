"use client";

import { IconShoppingCart } from "@tabler/icons-react";
import Link from "next/link";
import { SiteLogo } from "@/components/SiteLogo";
import { useLocalStore } from "@/hooks/useLocalStore";
import { cartStore } from "@/lib/cart";
import { trackEvent } from "@/lib/gtag";

/** 앱 화면(홈·매장·상품) 맨 윗줄. 로고와, 담은 상품 수가 붙은 장바구니 링크. */
export function AppHeader() {
  const count = useLocalStore(cartStore).length;

  return (
    <div className="app-header">
      <SiteLogo />
      <Link
        href="/cart" prefetch={false}
        className="cart-link"
        aria-label={count > 0 ? `장바구니, 상품 ${count}개` : "장바구니"}
        onClick={() => trackEvent("cart_open", { source: "header", count })}
      >
        <IconShoppingCart aria-hidden="true" width={18} height={18} />
        <span>장바구니</span>
        {count > 0 && <span className="cart-link__count">{count}</span>}
      </Link>
    </div>
  );
}
