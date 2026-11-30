"use client";

import {
  getPwaInstallServerSnapshot,
  getPwaInstallSnapshot,
  promptPwaInstall,
  subscribePwaInstall,
} from "@/lib/pwaInstall";
import { useSyncExternalStore } from "react";

/** `src/lib/pwaInstall.ts` 의 설치 상태를 컴포넌트에서 읽는다. */
export function usePWAInstall() {
  const state = useSyncExternalStore(
    subscribePwaInstall,
    getPwaInstallSnapshot,
    getPwaInstallServerSnapshot,
  );
  return { ...state, promptInstall: promptPwaInstall };
}
