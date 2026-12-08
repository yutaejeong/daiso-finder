import { AGENT_SKILLS, agentSkillPath } from "@/lib/agentSkills";
import { MCP_TOOLS } from "@/lib/mcpTools";
import { API_VERSION, buildOpenApiDocument } from "@/lib/openapi";
import { SITE_NAME_EN } from "@/lib/site";

/**
 * Agentic Resource Discovery (ARD) 매니페스트. `/.well-known/ard.json` 과
 * 이전 이름인 `/.well-known/ai-catalog.json` 이 이 문서를 그대로 내려준다.
 *
 * 형식은 ARD v0.91 (https://agenticresourcediscovery.org/spec/) 의
 * `ArdManifest`/`ArdEntry` JSON Schema 를 따른다:
 * - 최상위에는 `entries` 배열만 필수이고, 나머지 멤버는 ARD 가 무시한다.
 * - 항목마다 `identifier`(urn:air:<publisher>:<name>[:<kind>]), `displayName`,
 *   `type`(미디어 타입), 그리고 `url`/`data` 중 정확히 하나가 필수다.
 * - `representativeQueries` 는 2~5개가 권장이며, 빠지면 Lighthouse `ard-schema`
 *   감사가 경고(0.9점)를 준다.
 *
 * `type` 은 표준 ARD 미디어 타입이나 `application/*` 확장 타입만 쓴다. llms.txt 처럼
 * `text/plain` 인 문서는 표준 목록 밖이라 경고가 나므로 항목에 넣지 않는다(llms.txt 는
 * Lighthouse 의 별도 감사가 따로 찾는다).
 */
export const ARD_SPEC_VERSION = "0.91";

export const ARD_MEDIA_TYPES = {
  mcpServerCard: "application/mcp-server-card+json",
  agentSkillMarkdown: 'text/markdown; profile="urn:air:agent-skills"',
  /** 표준 ARD 타입이 아닌 application/* 확장 타입. ARD 는 등록 없이 허용한다. */
  openApi: "application/vnd.oai.openapi+json",
} as const;

export type ArdEntry = {
  identifier: string;
  displayName: string;
  type: string;
  url: string;
  description: string;
  representativeQueries: string[];
  capabilities?: string[];
  tags?: string[];
  version?: string;
};

export type ArdManifest = {
  specVersion: string;
  entries: ArdEntry[];
};

/** OpenAPI 문서의 모든 operationId. capabilities 토큰으로 쓴다. */
function openApiOperationIds(baseUrl: string): string[] {
  const document = buildOpenApiDocument(baseUrl) as {
    paths?: Record<string, Record<string, { operationId?: unknown }>>;
  };
  const ids: string[] = [];
  for (const operations of Object.values(document.paths ?? {})) {
    for (const operation of Object.values(operations)) {
      if (typeof operation?.operationId === "string") {
        ids.push(operation.operationId);
      }
    }
  }
  return ids;
}

export function buildArdManifest(baseUrl: string): ArdManifest {
  const base = baseUrl.replace(/\/$/, "");
  // URN 의 publisher 는 포트 없는 호스트 이름이어야 한다(콜론은 구성 요소 구분자).
  const publisher = new URL(base).hostname.toLowerCase();
  const urn = (name: string, kind: string) =>
    `urn:air:${publisher}:${name}:${kind}`;

  const entries: ArdEntry[] = [
    {
      identifier: urn("daiso-finder", "mcp-server"),
      displayName: `${SITE_NAME_EN} MCP server`,
      type: ARD_MEDIA_TYPES.mcpServerCard,
      url: `${base}/.well-known/mcp/server-card.json`,
      description:
        "Keyless, read-only MCP server (JSON-RPC 2.0 over Streamable HTTP at /api/mcp) for finding Daiso stores in Korea and checking in-store product stock, price, and floor/zone location.",
      representativeQueries: [
        "근처 다이소 매장 찾아줘",
        "Is this product in stock at the Daiso near Gangnam station?",
        "다이소 매장에서 상품이 몇 층 어디에 있는지 알려줘",
      ],
      capabilities: MCP_TOOLS.map((tool) => tool.name),
      tags: ["daiso", "store-locator", "inventory", "korea", "mcp"],
      version: "1.0.0",
    },
    {
      identifier: urn("daiso-finder", "openapi"),
      displayName: `${SITE_NAME_EN} REST API`,
      type: ARD_MEDIA_TYPES.openApi,
      url: `${base}/openapi.json`,
      description:
        "OpenAPI 3.1 description of the free, keyless Daiso Finder REST API: store search by keyword or coordinates, store details, in-store product stock and shelf location, and a fixture-backed sandbox.",
      representativeQueries: [
        "다이소 매장 검색 API",
        "REST API for Daiso store product stock in Korea",
        "다이소 상품 재고와 진열 위치를 조회하는 API",
      ],
      capabilities: openApiOperationIds(base),
      tags: ["daiso", "openapi", "rest", "korea"],
      version: API_VERSION,
    },
    ...AGENT_SKILLS.map(
      (skill): ArdEntry => ({
        identifier: urn(`skills/${skill.name}`, "skill"),
        displayName: skill.title,
        type: ARD_MEDIA_TYPES.agentSkillMarkdown,
        url: `${base}${agentSkillPath(skill.name)}`,
        description: skill.description,
        representativeQueries: [...skill.representativeQueries],
        capabilities: [skill.name],
        tags: ["daiso", "agent-skill"],
      }),
    ),
  ];

  return { specVersion: ARD_SPEC_VERSION, entries };
}

export const ARD_RESPONSE_HEADERS = {
  "Cache-Control": "public, max-age=3600",
  "Access-Control-Allow-Origin": "*",
} as const;
