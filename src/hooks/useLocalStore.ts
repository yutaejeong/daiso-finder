"use client";

import { useSyncExternalStore } from "react";
import type { LocalStore } from "@/lib/localStore";

/** 저장소 값을 읽고, 바뀌면 다시 그린다. 하이드레이션 첫 렌더에서는 빈 값이다. */
export function useLocalStore<T>(store: LocalStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, () => store.empty);
}

const subscribeNever = () => () => {};

/**
 * 브라우저 저장소를 읽을 수 있는 렌더인지. 서버 HTML 과 하이드레이션 첫 렌더에서는
 * false 라서, "비어 있음" 과 "아직 모름" 을 가를 때 쓴다.
 */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}
