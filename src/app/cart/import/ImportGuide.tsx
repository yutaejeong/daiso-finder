"use client";

import { css } from "@styled-system/css";
import { IconCheck } from "@tabler/icons-react";
import { useState } from "react";
import { MALL_CART_URL, parsePastedCart } from "@/lib/mallCart";

const cardClass = css({
  flexShrink: 0,
  padding: "16px",
  backgroundColor: "var(--surface)",
  border: "1px solid var(--line)",
  borderRadius: "var(--radius-lg)",
  boxShadow: "var(--shadow-1)",
});

const headingClass = css({ margin: "0 0 4px", fontSize: "1rem" });

const textClass = css({
  margin: 0,
  color: "var(--ink-2)",
  fontSize: "0.875rem",
  lineHeight: 1.6,
  wordBreak: "keep-all",
});

function MallCartLink() {
  return (
    <a
      href={MALL_CART_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={css({ color: "var(--brand)", fontWeight: 700 })}
    >
      다이소몰 장바구니
    </a>
  );
}

function PasteCard({ onItems }: { onItems: (ids: string[]) => void }) {
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);

  const submit = (value: string, html?: string) => {
    const items = parsePastedCart(value, html);
    setFailed(items.length === 0);
    if (items.length > 0) onItems(items);
  };

  return (
    <section className={cardClass} aria-labelledby="import-paste">
      <h2 id="import-paste" className={headingClass}>
        복사해서 붙여넣기
      </h2>
      <p className={textClass}>
        <MallCartLink />
        에서 상품 목록을 선택해 복사한 뒤 붙여 넣으세요. 상품 링크나 7자리 상품
        번호도 돼요. 수량은 1개로 담겨요.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(text);
        }}
        className={css({ marginTop: "12px" })}
      >
        <textarea
          aria-label="다이소몰에서 복사한 내용"
          aria-describedby={failed ? "import-paste-error" : undefined}
          aria-invalid={failed}
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onPaste={(event) => {
            // 상품 번호는 보이는 글자가 아니라 링크·이미지 주소에 있어서 HTML 을 읽는다.
            const html = event.clipboardData.getData("text/html");
            if (html) submit(event.clipboardData.getData("text/plain"), html);
          }}
          placeholder="여기에 붙여 넣기"
          className={`form-control ${css({ resize: "vertical" })}`}
        />
        {failed && (
          <p
            id="import-paste-error"
            role="alert"
            className={css({
              margin: "8px 0 0",
              color: "var(--danger)",
              fontSize: "0.875rem",
              wordBreak: "keep-all",
            })}
          >
            상품 번호를 찾지 못했어요. 상품 사진까지 함께 선택해 복사하거나 상품
            번호를 직접 적어 보세요.
          </p>
        )}
        <button
          type="submit"
          disabled={!text.trim()}
          className={`btn ${css({ marginTop: "10px", width: "100%" })}`}
        >
          상품 찾기
        </button>
      </form>
    </section>
  );
}

/** 1단계. 다이소몰 장바구니의 상품 번호를 받아 온다. */
export function ImportGuide({
  onPaste,
}: {
  onPaste: (ids: string[]) => void;
}) {
  return (
    <>
      <PasteCard onItems={onPaste} />
      <p
        className={css({
          display: "flex",
          gap: "6px",
          margin: 0,
          color: "var(--muted)",
          fontSize: "0.8125rem",
          lineHeight: 1.6,
          wordBreak: "keep-all",
        })}
      >
        <IconCheck
          aria-hidden="true"
          width={16}
          height={16}
          className={css({ flexShrink: 0, marginTop: "3px" })}
        />
        상품 번호만 가져와요. 다이소몰 아이디, 비밀번호, 주소는 받지 않고
        다이소몰 장바구니도 바뀌지 않아요.
      </p>
    </>
  );
}
