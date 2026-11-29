import { HomeClient } from "./HomeClient";
import { AppShell } from "@/components/AppShell";
import type { InitialPopular } from "@/hooks/usePopular";
import {
  buildPopularBranches,
  cachedResolved,
  fetchPopularSnapshot,
  type PopularBranch,
  type PopularList,
} from "@/lib/popular";
import { HOME_POPULAR_BRANCH_LIMIT } from "@/lib/popularLimits";
import { RECENT_BRANCHES_BOOT_SCRIPT } from "@/lib/recentBranches";

/**
 * 홈은 정적 페이지로 두고 10분마다 다시 만든다(ISR). 인기 매장 집계가 매시간
 * 갱신되므로 이보다 자주 만들 이유가 없다.
 */
export const revalidate = 600;

/**
 * "요즘 많이 찾는 매장" 을 HTML 에 미리 그려 넣는다. 예전에는 하이드레이션 뒤에야
 * `/api/popular/branches` 를 불러서, 첫 화면의 대부분을 차지하는 이 목록이
 * 모바일 Lighthouse 기준 4초 가까이 늦게 떠 Speed Index 를 끌어내렸다.
 *
 * 인기 순위는 부가 정보라 실패하면 null 을 돌려주고, 그때는 클라이언트가 예전처럼
 * 마운트 뒤에 불러온다. 빈 목록도 null 로 넘겨야 클라이언트가 다시 시도한다.
 */
async function loadPopularBranches(): Promise<InitialPopular<
  PopularList<PopularBranch>
> | null> {
  try {
    const list = await cachedResolved(
      // `/api/popular/branches?limit=8` 과 같은 키라 서버 메모리 캐시를 함께 쓴다.
      `branches:${HOME_POPULAR_BRANCH_LIMIT}`,
      async () =>
        buildPopularBranches(
          await fetchPopularSnapshot(undefined, { revalidate }),
          HOME_POPULAR_BRANCH_LIMIT,
        ),
    );
    return list.items.length > 0 ? { list, fetchedAt: Date.now() } : null;
  } catch (error) {
    console.error("홈 인기 매장 미리 읽기 실패:", error);
    return null;
  }
}

/**
 * 홈은 검색에만 집중한다. 서비스 설명·사용법·API 안내는 /about 으로 옮겼고,
 * 하단에는 사이트 링크 한 줄만 남긴다(AppShell 의 footer).
 */
export default async function Home() {
  const initialPopularBranches = await loadPopularBranches();

  return (
    <AppShell footer>
      {/* 최근 본 매장 칩 줄의 자리를 첫 페인트 전에 잡는다(src/lib/recentBranches.ts). */}
      <script
        dangerouslySetInnerHTML={{ __html: RECENT_BRANCHES_BOOT_SCRIPT }}
      />
      <HomeClient initialPopularBranches={initialPopularBranches} />
    </AppShell>
  );
}
