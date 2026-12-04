import { fileURLToPath, URL } from "node:url";
import aitDevtools from "@apps-in-toss/devtools/unplugin";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

/** 배포된 사이트. 미니앱 번들은 이 주소의 공개 API 를 부른다. */
const DEFAULT_API_BASE_URL = "https://www.daiso-finder.kr";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const apiBaseUrl = (env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL).replace(
    /\/$/,
    "",
  );

  return {
    // 딥링크(intoss://daiso-finder/branch/...)로 하위 경로에서 열려도 자산을
    // 찾을 수 있게 절대 경로로 둔다.
    base: "/",
    plugins: [aitDevtools.vite(), react()],
    resolve: {
      alias: {
        // 웹 앱(../src)의 순수 모듈(검색어 처리·타입 등)을 그대로 함께 쓴다.
        // 패키지를 import 하는 모듈(Next·Sentry·React 훅 등)은 가져오지 않는다.
        "@": fileURLToPath(new URL("../src", import.meta.url)),
      },
    },
    define: {
      __API_BASE_URL__: JSON.stringify(apiBaseUrl),
    },
    server: {
      port: 5173,
      // 개발 중에는 같은 출처로 보이게 API 를 프록시한다. 배포 번들은
      // *.apps.tossmini.com 에서 apiBaseUrl 로 직접 부르고, 서버가 그 출처에만
      // CORS 를 연다(src/middleware.ts).
      proxy: {
        "/api": { target: apiBaseUrl, changeOrigin: true },
      },
    },
    build: {
      outDir: "dist",
      emptyOutDir: true,
      // 토스 앱 WebView(iOS 15+, Android Chrome 최신) 기준.
      target: "es2020",
    },
  };
});
