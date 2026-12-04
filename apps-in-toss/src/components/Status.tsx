import type { ReactNode } from "react";

/** 빈 결과·오류·로딩 안내. 다시 시도할 수 있으면 버튼을 함께 보인다. */
export function Status({
  title,
  children,
  onRetry,
}: {
  title: string;
  children?: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div className="ait-status" role="status">
      <strong>{title}</strong>
      {children}
      {onRetry ? (
        <div>
          <button type="button" className="btn" onClick={onRetry}>
            다시 시도
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function errorMessage(error: unknown) {
  return error instanceof Error && error.message
    ? error.message
    : "잠시 후 다시 시도해 주세요.";
}
