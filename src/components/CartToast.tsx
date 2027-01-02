"use client";

import { css } from "@styled-system/css";
import { IconCheck } from "@tabler/icons-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/gtag";

const CART_ADD_EVENT = "daiso-finder:cart-add";
const TOAST_MS = 3500;

/** 상품을 담았다고 알린다. 화면 어디에 있든 CartToast 가 받아서 띄운다. */
export function announceCartAdd() {
  window.dispatchEvent(new Event(CART_ADD_EVENT));
}

/**
 * 담은 직후 장바구니로 가는 길. 매장 화면은 결과를 내리면 윗줄(장바구니 링크)이
 * 화면 밖으로 나가므로, 여기서 바로 갈 수 있게 한다.
 */
export function CartToast() {
  // 연달아 담으면 타이머를 처음부터 다시 잰다. 0 이면 숨김.
  const [shownAt, setShownAt] = useState(0);

  useEffect(() => {
    const show = () => setShownAt(Date.now());
    window.addEventListener(CART_ADD_EVENT, show);
    return () => window.removeEventListener(CART_ADD_EVENT, show);
  }, []);

  useEffect(() => {
    if (!shownAt) return;
    const timer = setTimeout(() => setShownAt(0), TOAST_MS);
    return () => clearTimeout(timer);
  }, [shownAt]);

  return (
    // 알림 영역은 늘 두어야 화면 읽기 프로그램이 나중에 들어온 문구를 읽는다.
    <div role="status" aria-live="polite">
      {shownAt > 0 && (
        <div
          className={css({
            position: "fixed",
            bottom: "calc(var(--fab-bottom) + var(--fab-lift) + 58px)",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 1000,
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "4px 6px 4px 16px",
            backgroundColor: "rgba(21, 22, 26, 0.92)",
            color: "#ffffff",
            fontSize: "0.875rem",
            fontWeight: 600,
            borderRadius: "9999px",
            boxShadow: "var(--shadow-2)",
            animation: "toastIn 200ms ease-out",
            whiteSpace: "nowrap",
          })}
        >
          <IconCheck
            aria-hidden="true"
            width={18}
            height={18}
            stroke={2.5}
            color="#4ade80"
          />
          <span>장바구니에 담았어요</span>
          <Link
            href="/cart" prefetch={false}
            onClick={() => {
              trackEvent("cart_open", { source: "toast" });
              setShownAt(0);
            }}
            className={css({
              display: "inline-flex",
              alignItems: "center",
              minHeight: "36px",
              padding: "0 12px",
              borderRadius: "9999px",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
            })}
          >
            보기
          </Link>
        </div>
      )}
    </div>
  );
}
