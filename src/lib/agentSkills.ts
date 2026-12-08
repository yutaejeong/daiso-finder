/**
 * 에이전트 스킬 목록. `/.well-known/agent-skills/index.json` 과
 * `/.well-known/ard.json` 이 같은 목록을 쓰도록 한 곳에 둔다.
 *
 * 파일은 `public/.well-known/agent-skills/<name>/SKILL.md` 에 있고, SKILL.md 를
 * 고치면 여기의 digest 도 함께 바꿔야 한다(tests/agentSkills.test.mjs 가 확인한다).
 */
export const AGENT_SKILLS = [
  {
    name: "search-stores",
    title: "Search Daiso stores",
    description:
      "Search for Daiso stores in Korea by keyword or GPS coordinates via GET /api/branches/search",
    digest:
      "sha256:ffabe3dac8353f2f432af57c4074f07b1fd9f257bf0a355155430423afe45226",
    representativeQueries: [
      "강남역 근처 다이소 매장 찾아줘",
      "Find the nearest Daiso store to my location",
      "부산 서면에 다이소 있어?",
    ],
  },
  {
    name: "search-products",
    title: "Search in-store Daiso products",
    description:
      "Search product stock and shelf location in a specific Daiso store via GET /api/products",
    digest:
      "sha256:44ad6ed9ccc3bb356f85de4f3e3850f3c66c28083f5af3471c62c0eb04814110",
    representativeQueries: [
      "다이소 강남본점에 수납박스 재고 있어?",
      "Which floor is the phone charger on at this Daiso store?",
      "이 다이소 매장에서 건전지 가격이랑 진열 위치 알려줘",
    ],
  },
] as const;

export function agentSkillPath(name: string) {
  return `/.well-known/agent-skills/${name}/SKILL.md`;
}
