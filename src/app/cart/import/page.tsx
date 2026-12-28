import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { CartImportClient } from "./CartImportClient";

export const metadata: Metadata = {
  title: "다이소몰 장바구니 가져오기",
  description:
    "다이소몰 장바구니에 담아 둔 상품을 가져와 매장 재고와 진열 위치를 확인하세요.",
  alternates: { canonical: "/cart/import" },
  // 장바구니와 마찬가지로 내용이 방문자의 브라우저에만 있다.
  robots: {
    index: false,
    follow: true,
    googleBot: { index: false, follow: true },
  },
};

export default function CartImportPage() {
  return (
    <AppShell>
      <CartImportClient />
    </AppShell>
  );
}
