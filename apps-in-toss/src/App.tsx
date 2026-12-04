import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Navigate,
  Outlet,
  RouterProvider,
  ScrollRestoration,
  createBrowserRouter,
} from "react-router-dom";
import { BranchScreen } from "./screens/BranchScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { ProductScreen } from "./screens/ProductScreen";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 출시 가이드: 실패 직후 무제한 재시도 금지. 한 번만 다시 시도한다.
      retry: 1,
      // 토스 앱을 오갈 때마다 다시 부르지 않는다(매장·재고는 분 단위로 충분).
      refetchOnWindowFocus: false,
      // 상품 화면에서 돌아왔을 때 검색을 다시 하지 않도록 결과를 오래 둔다.
      gcTime: 30 * 60 * 1000,
    },
  },
});

function Layout() {
  return (
    <>
      <Outlet />
      {/* 새 화면은 맨 위에서, 뒤로가기는 보던 위치에서 시작한다. */}
      <ScrollRestoration />
    </>
  );
}

/**
 * 경로는 웹 사이트와 같다. 콘솔의 "주요 기능" 에는
 * `intoss://<appName>` + 이 경로를 등록한다(docs/apps-in-toss.md).
 */
const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <HomeScreen /> },
      { path: "/branch/:code", element: <BranchScreen /> },
      { path: "/branch/:code/product/:id", element: <ProductScreen /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
