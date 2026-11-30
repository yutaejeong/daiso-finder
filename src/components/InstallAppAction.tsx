"use client";

import { usePWAInstall } from "@/hooks/usePWAInstall";
import { trackEvent } from "@/lib/gtag";
import type { InstallPlatform } from "@/lib/pwaInstall";
import { css } from "@styled-system/css";
import { IconCircleCheck, IconDownload } from "@tabler/icons-react";

const PLATFORM_COPY: Record<
  InstallPlatform,
  { label: string; anchor: string; note?: string }
> = {
  "ios-safari": { label: "iPhone·iPad Safari", anchor: "#ios" },
  "ios-other": {
    label: "iPhone·iPad",
    anchor: "#ios",
    note: "공유 메뉴에 '홈 화면에 추가'가 보이지 않으면 Safari 로 이 페이지를 열어 주세요. 카카오톡·네이버 앱 안에서는 '다른 브라우저로 열기'를 먼저 누르면 됩니다.",
  },
  android: { label: "Android", anchor: "#android" },
  desktop: { label: "PC", anchor: "#desktop" },
};

const boxClass = css({
  display: "flex",
  alignItems: "center",
  gap: "14px",
  // 기기 판별 전후로 높이가 달라지지 않게 자리를 잡아 둔다.
  minHeight: "76px",
  padding: "14px 16px",
  "@media (max-width: 479px)": {
    flexDirection: "column",
    alignItems: "stretch",
  },
});

const textClass = css({
  flex: 1,
  minWidth: 0,
  margin: 0,
  fontSize: "0.9375rem",
  lineHeight: 1.6,
  color: "var(--ink-2)",
  wordBreak: "keep-all",
  "& strong": { color: "var(--ink)" },
});

const buttonClass = css({
  flexShrink: 0,
  minHeight: "44px",
  padding: "0 18px",
  justifyContent: "center",
});

/** /install 맨 위의 "이 기기에서 바로 설치" 상자. 설치 단계 본문은 서버에서 그린다. */
export function InstallAppAction() {
  const { ready, platform, standalone, canPrompt, installed, promptInstall } =
    usePWAInstall();

  if (!ready || !platform) {
    return (
      <div key="pending" className={`card ${boxClass}`} aria-hidden="true" />
    );
  }

  if (standalone || installed) {
    return (
      <div key="done" className={`card ${boxClass}`} role="status">
        <IconCircleCheck
          aria-hidden="true"
          width={28}
          height={28}
          className={css({ color: "var(--brand)", flexShrink: 0 })}
        />
        <p className={textClass}>
          {standalone ? (
            <span key="standalone">
              <strong>이미 앱으로 실행 중이에요.</strong> 홈 화면 아이콘으로
              바로 열 수 있습니다.
            </span>
          ) : (
            <span key="installed">
              <strong>설치했어요.</strong> 이제 홈 화면 아이콘으로 열어 보세요.
            </span>
          )}
        </p>
      </div>
    );
  }

  const copy = PLATFORM_COPY[platform];

  if (canPrompt) {
    return (
      <div key="prompt" className={`card ${boxClass}`}>
        <p className={textClass}>
          <strong>이 브라우저에서 바로 설치할 수 있어요.</strong> 버튼을 누르면
          브라우저의 설치 창이 열립니다.
        </p>
        <button
          type="button"
          className={`btn btn-red ${buttonClass}`}
          onClick={() => {
            trackEvent("pwa_install_page_click", {
              platform,
              method: "prompt",
            });
            void promptInstall();
          }}
        >
          <IconDownload aria-hidden="true" width={18} height={18} />
          지금 설치하기
        </button>
      </div>
    );
  }

  // 각 상태의 상자는 key 로 통째로 갈아 끼운다. 브라우저 번역이 바꿔 둔 텍스트
  // 노드를 React 가 하나씩 지우려다 실패하는 일을 막는다(translationSafeJsx 테스트 참고).
  return (
    <div key="instructions" className={`card ${boxClass}`}>
      <p className={textClass}>
        <strong>{copy.label}</strong> 에서 보고 계세요. 아래 안내대로 홈 화면에
        추가하면 됩니다.
        {copy.note && (
          <span
            className={css({
              display: "block",
              marginTop: "6px",
              fontSize: "0.875rem",
            })}
          >
            {copy.note}
          </span>
        )}
      </p>
      <a
        href={copy.anchor}
        className={`btn btn-red ${buttonClass}`}
        onClick={() =>
          trackEvent("pwa_install_page_click", {
            platform,
            method: "instructions",
          })
        }
      >
        설치 방법 보기
      </a>
    </div>
  );
}
