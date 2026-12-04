import { useEffect, useRef } from "react";

/**
 * 목록 끝에 닿으면 다음 페이지를 부른다. 스크롤 이벤트마다 부르지 않도록
 * IntersectionObserver 하나로만 감시한다.
 */
export function LoadMore({
  hasMore,
  loading,
  onLoadMore,
}: {
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(onLoadMore);
  callback.current = onLoadMore;

  useEffect(() => {
    const node = ref.current;
    if (!node || !hasMore || loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) callback.current();
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading]);

  if (!hasMore) return null;
  return (
    <>
      <div ref={ref} className="ait-sentinel" aria-hidden />
      {loading ? <p className="ait-status">더 불러오는 중…</p> : null}
    </>
  );
}
