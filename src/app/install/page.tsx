import type { Metadata } from "next";
import type { Icon } from "@tabler/icons-react";
import {
  IconCirclePlus,
  IconDeviceDesktopDown,
  IconDeviceMobile,
  IconDotsVertical,
  IconShare3,
  IconSquareCheck,
} from "@tabler/icons-react";
import { css } from "@styled-system/css";
import {
  ContentPage,
  headingClass,
  listClass,
  paragraphClass,
  sectionClass,
} from "@/components/ContentPage";
import { InstallAppAction } from "@/components/InstallAppAction";
import { SITE_NAME } from "@/lib/site";

const TITLE = `${SITE_NAME} 앱으로 설치하기`;
const DESCRIPTION =
  "다이소 파인더를 iPhone·Android·PC 홈 화면에 추가해 앱처럼 쓰는 방법을 안내합니다. 앱스토어 설치나 가입이 필요 없습니다.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/install" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/install",
    siteName: SITE_NAME,
    locale: "ko_KR",
    type: "website",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: TITLE,
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/opengraph-image"],
  },
};

interface Step {
  icon: Icon;
  text: string;
}

const IOS_STEPS: Step[] = [
  {
    icon: IconShare3,
    text: "Safari 화면 아래(iPad 는 위)의 공유 버튼을 누릅니다.",
  },
  {
    icon: IconCirclePlus,
    text: "메뉴에서 '홈 화면에 추가'를 고릅니다. 안 보이면 목록을 아래로 내려 보세요.",
  },
  {
    icon: IconDeviceMobile,
    text: "오른쪽 위 '추가'를 누르면 홈 화면에 다이소 파인더 아이콘이 생깁니다.",
  },
];

const ANDROID_STEPS: Step[] = [
  {
    icon: IconDotsVertical,
    text: "Chrome 은 오른쪽 위 메뉴(⋮), 삼성 인터넷은 아래 메뉴(≡)를 누릅니다.",
  },
  {
    icon: IconCirclePlus,
    text: "'앱 설치' 또는 '홈 화면에 추가'를 고릅니다.",
  },
  {
    icon: IconDeviceMobile,
    text: "'설치'를 누르면 홈 화면과 앱 목록에 아이콘이 생깁니다.",
  },
];

const DESKTOP_STEPS: Step[] = [
  {
    icon: IconDeviceDesktopDown,
    text: "Chrome·Edge 주소창 오른쪽 끝의 설치 아이콘을 누릅니다. 없으면 메뉴의 '앱 설치'를 찾아보세요.",
  },
  {
    icon: IconSquareCheck,
    text: "'설치'를 누르면 다이소 파인더가 별도 창으로 열리고 바탕 화면·시작 메뉴에 추가됩니다.",
  },
];

const stepListClass = css({
  display: "flex",
  flexDirection: "column",
  gap: "12px",
  margin: 0,
  padding: 0,
  listStyle: "none",
});

const stepItemClass = css({
  display: "flex",
  alignItems: "flex-start",
  gap: "12px",
  fontSize: "0.9375rem",
  lineHeight: 1.6,
  color: "var(--ink-2)",
  wordBreak: "keep-all",
});

const stepNumberClass = css({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
  width: "26px",
  height: "26px",
  borderRadius: "50%",
  backgroundColor: "var(--brand)",
  color: "white",
  fontWeight: 700,
  fontSize: "0.8125rem",
});

function StepList({ steps }: { steps: Step[] }) {
  return (
    <ol className={stepListClass}>
      {steps.map((step, index) => {
        const StepIcon = step.icon;
        return (
          <li key={step.text} className={stepItemClass}>
            <span className={stepNumberClass} aria-hidden="true">
              {index + 1}
            </span>
            <StepIcon
              aria-hidden="true"
              width={22}
              height={22}
              className={css({
                color: "var(--brand)",
                flexShrink: 0,
                marginTop: "2px",
              })}
            />
            <span>{step.text}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** 앵커(#ios 등)로 넘어왔을 때 고정 헤더에 제목이 가리지 않도록 */
const anchoredSectionClass = `${sectionClass} ${css({ scrollMarginTop: "80px" })}`;

export default function InstallPage() {
  return (
    <ContentPage
      title={TITLE}
      lead="홈 화면에 추가하면 다이소 파인더를 앱처럼 바로 열 수 있습니다. 앱스토어 설치나 가입이 필요 없고, 저장 공간도 거의 차지하지 않습니다."
    >
      <section className={sectionClass} aria-label="이 기기에서 설치">
        <InstallAppAction />
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>설치하면 좋은 점</h2>
        <ul className={listClass}>
          <li>홈 화면 아이콘 한 번으로 매장 검색 화면이 바로 열립니다.</li>
          <li>주소창 없이 전체 화면으로 열려 결과 목록을 더 넓게 봅니다.</li>
          <li>최근 본 매장 목록이 그대로 이어집니다.</li>
          <li>
            웹사이트를 바로가기로 추가하는 방식이라 가입·권한 요청이 따로
            없습니다.
          </li>
        </ul>
      </section>

      <section id="ios" className={anchoredSectionClass}>
        <h2 className={headingClass}>iPhone·iPad (Safari)</h2>
        <StepList steps={IOS_STEPS} />
        <p className={paragraphClass}>
          카카오톡·네이버 앱 안에서 열었다면 먼저 &apos;다른 브라우저로
          열기&apos;로 Safari 에서 연 뒤 따라 하세요. iOS 16.4 이상의 Chrome
          에서도 공유 메뉴에 같은 항목이 있습니다.
        </p>
      </section>

      <section id="android" className={anchoredSectionClass}>
        <h2 className={headingClass}>Android (Chrome·삼성 인터넷)</h2>
        <StepList steps={ANDROID_STEPS} />
      </section>

      <section id="desktop" className={anchoredSectionClass}>
        <h2 className={headingClass}>PC (Chrome·Edge)</h2>
        <StepList steps={DESKTOP_STEPS} />
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>삭제하려면</h2>
        <p className={paragraphClass}>
          휴대폰에서는 홈 화면 아이콘을 길게 눌러 삭제하고, PC 에서는 앱 창의
          메뉴에서 &apos;제거&apos;를 고르면 됩니다. 삭제해도 웹사이트는 그대로
          쓸 수 있습니다.
        </p>
      </section>
    </ContentPage>
  );
}
