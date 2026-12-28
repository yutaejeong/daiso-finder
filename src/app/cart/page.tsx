import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { CartClient } from "./CartClient";

export const metadata: Metadata = {
  title: "장바구니",
  description: "매장별로 담아 둔 상품의 진열 위치와 합계 금액을 확인하세요.",
  alternates: { canonical: "/cart" },
  // 내용이 방문자의 브라우저에만 있어 검색엔진이 볼 것이 없다.
  robots: {
    index: false,
    follow: true,
    googleBot: { index: false, follow: true },
  },
};

export default function CartPage() {
  return (
    <AppShell>
      <CartClient />
    </AppShell>
  );
}
