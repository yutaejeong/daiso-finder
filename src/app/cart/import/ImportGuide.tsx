"use client";

import { css } from "@styled-system/css";
import { IconBookmark, IconCheck, IconCopy } from "@tabler/icons-react";
import { useCallback, useState } from "react";
import { useIsHydrated } from "@/hooks/useLocalStore";
import {
  MALL_CART_URL,
  type MallCartItem,
  buildImportBookmarklet,
  parsePastedCart,
} from "@/lib/mallCart";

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

const stepsClass = css({
  margin: "8px 0 0",
  paddingLeft: "20px",
  color: "var(--ink-2)",
  fontSize: "0.875rem",
  lineHeight: 1.7,
  wordBreak: "keep-all",
  listStyle: "decimal",
});

/** 북마크바로 끌어다 놓을 수 있는 기기(마우스)와 없는 기기(터치)의 안내를 가른다. */
const dragOnlyClass = css({
  "@media not all and (hover: hover) and (pointer: fine)": { display: "none" },
});
const touchOnlyClass = css({
  "@media (hover: hover) and (pointer: fine)": { display: "none" },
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

/** PC 는 북마크바로 끌어다 놓는 버튼, 휴대폰은 북마크 주소로 붙여 넣을 코드. */
function BookmarkletCard() {
  const isHydrated = useIsHydrated();
  const [message, setMessage] = useState("");
  // React 는 href 의 `javascript:` 주소를 경고하고 다음 버전에서는 막는다.
  // 끌어다 놓을 주소가 필요한 자리라 요소에 직접 넣는다.
  const setBookmarkletHref = useCallback((link: HTMLAnchorElement | null) => {
    link?.setAttribute("href", buildImportBookmarklet(window.location.origin));
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        buildImportBookmarklet(window.location.origin),
      );
      setMessage("코드를 복사했어요. 북마크의 주소 칸에 붙여 넣으세요.");
    } catch {
      setMessage("복사하지 못했어요. 브라우저의 클립보드 권한을 확인해 주세요.");
    }
  };

  return (
    <section className={cardClass} aria-labelledby="import-bookmark">
      <h2 id="import-bookmark" className={headingClass}>
        북마크로 가져오기
      </h2>
      <p className={textClass}>
        한 번 만들어 두면 다음부터는 한 번만 눌러 수량까지 가져와요. 보고 있는
        탭(택배·픽업)의 상품만 가져오니 탭마다 눌러 주세요.
      </p>
      <div className={dragOnlyClass}>
        <ol className={stepsClass}>
          <li>아래 버튼을 북마크바로 끌어다 놓으세요.</li>
          <li>
            <MallCartLink />를 열고 그 북마크를 누르세요.
          </li>
        </ol>
        {isHydrated && (
          <a
            ref={setBookmarkletHref}
            draggable
            onClick={(event) => {
              event.preventDefault();
              setMessage("누르지 말고 북마크바로 끌어다 놓으세요.");
            }}
            className={`btn btn-red ${css({ marginTop: "12px", cursor: "grab" })}`}
          >
            <IconBookmark aria-hidden="true" width={18} height={18} />
            다이소 파인더로 가져오기
          </a>
        )}
      </div>
      <div className={touchOnlyClass}>
        <ol className={stepsClass}>
          <li>아래 버튼으로 코드를 복사하세요.</li>
          <li>
            이 화면을 북마크에 추가한 뒤, 북마크를 편집해 이름은 ‘가져오기’,
            주소는 복사한 코드로 바꾸세요.
          </li>
          <li>
            같은 브라우저에서 <MallCartLink />를 열고 북마크를 누르세요. 안드로이드
            크롬은 주소창에 ‘가져오기’를 입력해 나온 북마크를 누르면 돼요.
          </li>
        </ol>
        <button
          type="button"
          onClick={copy}
          className={`btn btn-red ${css({ marginTop: "12px" })}`}
        >
          <IconCopy aria-hidden="true" width={18} height={18} />
          코드 복사
        </button>
      </div>
      <p role="status" className={textClass}>
        {message}
      </p>
    </section>
  );
}

function PasteCard({ onItems }: { onItems: (items: MallCartItem[]) => void }) {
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
            상품 번호를 찾지 못했어요. 상품 사진까지 함께 선택해 복사하거나 위의
            북마크를 써 보세요.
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
  onPaste: (items: MallCartItem[]) => void;
}) {
  return (
    <>
      <BookmarkletCard />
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
        상품 번호와 수량만 가져와요. 다이소몰 아이디, 비밀번호, 주소는 받지 않고
        다이소몰 장바구니도 바뀌지 않아요.
      </p>
    </>
  );
}
