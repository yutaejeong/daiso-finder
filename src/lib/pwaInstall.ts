/**
 * PWA 설치 상태. 홈 화면 하단에 떠 있던 설치 배너(조회 3,366명 중 설치 30명)를
 * 걷어내고 설치 안내를 /install 페이지로 옮기면서, 어느 화면에서 들어오든
 * 브라우저가 한 번만 보내는 `beforeinstallprompt` 를 놓치지 않도록 모듈 단위로
 * 잡아 둔다. `startPwaInstallCapture()` 는 provider 가 앱 시작 때 부른다.
 *
 * 플랫폼 판별(`classifyInstallPlatform`)은 브라우저 API 없이 돌아가서 테스트가
 * 직접 불러 쓴다.
 */
import { trackEvent } from "@/lib/gtag";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * - `ios-safari`: 공유 → 홈 화면에 추가
 * - `ios-other`: iOS 의 Chrome·Firefox 등. iOS 16.4 부터 공유 메뉴에 같은 항목이 있다.
 * - `android`: Chrome·삼성 인터넷 메뉴의 "앱 설치"/"홈 화면에 추가"
 * - `desktop`: Chrome·Edge 주소창의 설치 아이콘
 */
export type InstallPlatform =
  | "ios-safari"
  | "ios-other"
  | "android"
  | "desktop";

export function classifyInstallPlatform(
  userAgent: string,
  maxTouchPoints = 0,
): InstallPlatform {
  // iPadOS 13+ Safari 는 데스크톱 맥으로 자신을 소개한다. 터치 지점으로 가른다.
  const isIOS =
    /iPad|iPhone|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (isIOS) {
    return /CriOS|FxiOS|EdgiOS|OPiOS|KAKAOTALK|NAVER|Instagram|FBAN|Line\//.test(
      userAgent,
    )
      ? "ios-other"
      : "ios-safari";
  }
  if (/Android/.test(userAgent)) return "android";
  return "desktop";
}

export interface PwaInstallSnapshot {
  /** 클라이언트에서 상태를 읽었는지. 서버 렌더와 첫 하이드레이션에서는 false. */
  ready: boolean;
  platform: InstallPlatform | null;
  /** 이미 홈 화면 앱(standalone)으로 실행 중인지 */
  standalone: boolean;
  /** 브라우저가 설치 창을 띄울 수 있는 상태인지(`beforeinstallprompt` 를 받아 둠) */
  canPrompt: boolean;
  /** 이 방문 중에 설치가 끝났는지 */
  installed: boolean;
}

const SERVER_SNAPSHOT: PwaInstallSnapshot = {
  ready: false,
  platform: null,
  standalone: false,
  canPrompt: false,
  installed: false,
};

let snapshot: PwaInstallSnapshot = SERVER_SNAPSHOT;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let started = false;
const listeners = new Set<() => void>();

function update(patch: Partial<PwaInstallSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

function isStandalone(): boolean {
  if (window.matchMedia?.("(display-mode: standalone)").matches) return true;
  return (
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
    true
  );
}

export function startPwaInstallCapture() {
  if (started || typeof window === "undefined") return;
  started = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    // 브라우저 기본 미니 안내줄 대신 /install 의 버튼에서 띄운다.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    update({ canPrompt: true });
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    update({ canPrompt: false, installed: true });
    trackEvent("pwa_installed");
  });

  update({
    ready: true,
    platform: classifyInstallPlatform(
      window.navigator.userAgent,
      window.navigator.maxTouchPoints,
    ),
    standalone: isStandalone(),
  });
}

export function subscribePwaInstall(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPwaInstallSnapshot() {
  return snapshot;
}

export function getPwaInstallServerSnapshot() {
  return SERVER_SNAPSHOT;
}

/** 브라우저 설치 창을 띄운다. 띄울 수 없으면 false. */
export async function promptPwaInstall(): Promise<boolean> {
  const deferred = deferredPrompt;
  if (!deferred) return false;
  deferredPrompt = null;
  update({ canPrompt: false });
  await deferred.prompt();
  const choice = await deferred.userChoice;
  trackEvent("pwa_install_prompt_result", { outcome: choice.outcome });
  return true;
}
