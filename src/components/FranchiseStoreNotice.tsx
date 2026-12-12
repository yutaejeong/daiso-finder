"use client";

import { css } from "@styled-system/css";
import { IconInfoCircle } from "@tabler/icons-react";

const noticeClass = css({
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
  wordBreak: "keep-all",
});

/** 가맹·입점 매장 화면 위쪽, 주소 아래에 붙는 한 줄 안내 */
export function FranchiseStoreHint() {
  return (
    <p className={`${noticeClass} ${css({ marginBottom: "18px" })}`}>
      <IconInfoCircle
        aria-hidden="true"
        width={18}
        height={18}
        className={css({ flexShrink: 0, marginTop: "1px" })}
      />
      <span>
        가맹·입점 매장이라 다이소몰에 재고가 공개되지 않는 경우가 많아요. 상품이
        안 나오면 가까운 직영점 재고를 확인해 보세요.
      </span>
    </p>
  );
}
