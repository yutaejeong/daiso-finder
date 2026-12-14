"use client";

import { trackEvent } from "@/lib/gtag";
import { css } from "@styled-system/css";
import { IconExternalLink, IconShoppingBag } from "@tabler/icons-react";
import type { ReactNode } from "react";

/**
 * 매장에 재고가 없을 때 다이소몰(온라인몰)로 넘겨 보내는 버튼. 새 탭으로 열어 이
 * 화면(검색 결과·다른 지점 목록)을 잃지 않게 한다.
 *
 * GA 는 `daisomall_click`(`source`, `branch_code`, 그리고 `product_id` 또는
 * `keyword`/`empty_reason`)이다. 외부 링크라 `outbound_click` 도 같이 남는다.
 */
export function DaisoMallLink({
  href,
  children,
  eventParams,
}: {
  href: string;
  children: ReactNode;
  eventParams: Record<string, string | number | boolean | undefined>;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackEvent("daisomall_click", eventParams)}
      className={`btn btn-soft ${css({
        width: "100%",
        whiteSpace: "normal",
        textAlign: "center",
        wordBreak: "keep-all",
        textDecoration: "none",
      })}`}
    >
      <IconShoppingBag
        aria-hidden="true"
        width={18}
        height={18}
        className={css({ flexShrink: 0 })}
      />
      <span>{children}</span>
      <IconExternalLink
        aria-hidden="true"
        width={16}
        height={16}
        className={css({ flexShrink: 0, color: "var(--muted)" })}
      />
      <span className="sr-only">(새 탭에서 열림)</span>
    </a>
  );
}
