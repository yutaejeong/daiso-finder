"use client";

import {
  ErrorModalProvider,
  useErrorModal,
} from "@/contexts/ErrorModalContext";
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { startPwaInstallCapture } from "@/lib/pwaInstall";
import { useEffect, useState } from "react";

function QueryProvider({ children }: { children: React.ReactNode }) {
  const { showError } = useErrorModal();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({
          onError: (error, query) => {
            if (query.meta?.suppressGlobalError) {
              return;
            }

            const detail =
              error.cause && typeof error.cause === "string"
                ? error.cause
                : undefined;
            showError(
              error.message || "오류가 발생했습니다. 다시 시도해주세요.",
              detail,
            );
          },
        }),
        mutationCache: new MutationCache({
          onError: (error) => {
            const detail =
              error.cause && typeof error.cause === "string"
                ? error.cause
                : undefined;
            showError(
              error.message || "오류가 발생했습니다. 다시 시도해주세요.",
              detail,
            );
          },
        }),
        defaultOptions: {
          queries: {
            retry: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

export default function Provider({ children }: { children: React.ReactNode }) {
  // 설치 안내는 /install 에만 있지만, 브라우저의 설치 가능 신호는 처음 연 화면에서
  // 한 번만 오므로 앱 전체에서 미리 받아 둔다.
  useEffect(() => {
    startPwaInstallCapture();
  }, []);

  return (
    <ErrorModalProvider>
      <QueryProvider>{children}</QueryProvider>
    </ErrorModalProvider>
  );
}
