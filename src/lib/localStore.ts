/**
 * localStorage 값 하나를 여러 컴포넌트가 함께 보는 작은 저장소.
 *
 * 장바구니처럼 헤더 개수·담기 버튼·장바구니 화면이 같은 값을 보는 경우, 컴포넌트마다
 * `useState` 로 읽으면 한쪽에서 바꿔도 다른 쪽은 모른다. 여기서는 값을 바꾸면
 * 구독자 모두에게 알리고, 다른 탭에서 바꾼 값도 `storage` 이벤트로 따라간다.
 * React 쪽은 `src/hooks/useLocalStore.ts` 로 읽는다.
 */
export interface LocalStore<T> {
  /** 지금 값. 내용이 같으면 같은 참조를 돌려준다(useSyncExternalStore 의 조건). */
  get(): T;
  /** 서버와 하이드레이션 첫 렌더에 쓰는 값. */
  readonly empty: T;
  update(change: (current: T) => T): void;
  subscribe(listener: () => void): () => void;
}

/**
 * @param parse 저장된 JSON 을 믿을 수 있는 값으로 거른다. 예전 버전이 쓴 값이나 깨진
 *   값이 들어올 수 있으므로 모르는 모양은 버려야 한다.
 */
export function createLocalStore<T>(
  key: string,
  empty: T,
  parse: (value: unknown) => T,
): LocalStore<T> {
  const listeners = new Set<() => void>();
  let raw: string | null = null;
  let value = empty;
  // 저장이 막힌 브라우저(시크릿 창·용량 초과)에서는 이 탭이 열려 있는 동안만 기억한다.
  let memoryOnly = false;

  const get = (): T => {
    if (memoryOnly || typeof window === "undefined") return value;
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== raw) {
        raw = stored;
        value = stored === null ? empty : parse(JSON.parse(stored));
      }
    } catch {
      value = empty;
    }
    return value;
  };

  const notify = () => listeners.forEach((listener) => listener());
  const onStorage = (event: StorageEvent) => {
    // key 가 null 이면 저장소 전체를 비운 것이다.
    if (event.key === key || event.key === null) notify();
  };

  return {
    get,
    empty,
    update(change) {
      const next = change(get());
      if (next === value) return;
      const serialized = JSON.stringify(next);
      try {
        window.localStorage.setItem(key, serialized);
        raw = serialized;
        memoryOnly = false;
      } catch {
        memoryOnly = true;
      }
      value = next;
      notify();
    },
    subscribe(listener) {
      if (listeners.size === 0) window.addEventListener("storage", onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          window.removeEventListener("storage", onStorage);
        }
      };
    },
  };
}
