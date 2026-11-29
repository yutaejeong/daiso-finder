import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { ARD_MEDIA_TYPES, buildArdManifest } from "@/lib/ardManifest";
import { MCP_TOOLS } from "@/lib/mcpTools";

/**
 * ARD v0.91 매니페스트 검사. 규칙은 스펙 저장소의
 * spec/schemas/ard-entry.schema.json(ArdManifest/ArdEntry)과
 * conformance/bin/conformance-test 에서 옮겨 왔다 — Lighthouse `ard-schema` 감사가
 * 이 conformance 스위트의 JavaScript 포팅을 돌린다.
 * https://github.com/ards-project/ard-spec
 */

const root = new URL("../", import.meta.url);
const read = (relative) => readFileSync(new URL(relative, root), "utf8");

const BASE = "https://www.daiso-finder.kr";
const manifest = buildArdManifest(BASE);

// ard-entry.schema.json 의 identifier pattern 그대로.
const URN_PATTERN =
  /^urn:air:[a-zA-Z0-9.-]+:(?:[a-zA-Z0-9._~!$&'()*+,;=@/-]|%[0-9a-fA-F]{2})+(:(?:[a-zA-Z0-9._~!$&'()*+,;=@/-]|%[0-9a-fA-F]{2})+)?$/;

// conformance-test 의 STANDARD_MEDIA_TYPES. 이 밖의 application/* 은 info,
// 그 외(text/plain 등)는 경고라 점수가 0.9 로 떨어진다.
const STANDARD_MEDIA_TYPES = new Set([
  "application/ai-catalog+json",
  "application/agent-card+json",
  "application/a2a-agent-card+json",
  "application/mcp-server-card+json",
  "application/agent-skills+json",
  "application/agent-skills+md",
  "application/agent-skills+zip",
  "application/agent-skills+gzip",
  'text/markdown; profile="urn:air:agent-skills"',
  "application/agent-plugins+zip",
  "application/agent-plugins+gzip",
  "application/ai-registry",
  "application/ai-registry+json",
]);
const STANDARD_BASE_TYPES = new Set(
  [...STANDARD_MEDIA_TYPES].map((type) => type.split(";")[0]),
);
const DEPRECATED_MEDIA_TYPES = new Set(["application/mcp-server+json"]);

const STRING_ARRAY_FIELDS = [
  "representativeQueries",
  "capabilities",
  "tags",
];

test("ARD manifest has the required top-level shape", () => {
  assert.equal(typeof manifest, "object");
  assert.ok(Array.isArray(manifest.entries), "entries must be an array");
  assert.ok(manifest.entries.length > 0, "entries must not be empty");
  // 최상위 collections 는 v0.91 에서 빠졌고 경고 대상이다.
  assert.equal("collections" in manifest, false);
  // 응답 본문으로 나갈 때 깨지지 않는지 왕복해 본다.
  assert.deepEqual(JSON.parse(JSON.stringify(manifest)), manifest);
});

test("every ARD entry passes the conformance checks without warnings", () => {
  const identifiers = new Set();

  for (const [index, entry] of manifest.entries.entries()) {
    const label = entry.displayName || entry.identifier || `Entry #${index}`;

    for (const field of ["identifier", "displayName", "type"]) {
      assert.equal(typeof entry[field], "string", `[${label}] ${field}`);
      assert.ok(entry[field].length > 0, `[${label}] empty ${field}`);
    }

    assert.match(entry.identifier, URN_PATTERN, `[${label}] identifier`);
    assert.ok(
      entry.identifier.startsWith("urn:air:www.daiso-finder.kr:"),
      `[${label}] identifier must be anchored to the publisher host`,
    );
    assert.ok(!identifiers.has(entry.identifier), `[${label}] duplicate id`);
    identifiers.add(entry.identifier);

    // url 과 data 는 정확히 하나만.
    assert.notEqual("url" in entry, "data" in entry, `[${label}] url xor data`);
    assert.equal(typeof entry.url, "string", `[${label}] url`);
    assert.doesNotThrow(() => new URL(entry.url), `[${label}] url is a URI`);

    const type = entry.type;
    const baseType = type.split(";")[0].trim().toLowerCase();
    assert.ok(!DEPRECATED_MEDIA_TYPES.has(baseType), `[${label}] deprecated`);
    if (STANDARD_BASE_TYPES.has(baseType)) {
      assert.ok(
        STANDARD_MEDIA_TYPES.has(type),
        `[${label}] standard type '${type}' has wrong parameters`,
      );
    } else {
      assert.match(
        baseType,
        /^application\//,
        `[${label}] '${type}' is neither a standard ARD type nor application/*`,
      );
    }

    for (const field of STRING_ARRAY_FIELDS) {
      if (field in entry) {
        assert.ok(Array.isArray(entry[field]), `[${label}] ${field} array`);
        for (const value of entry[field]) {
          assert.equal(typeof value, "string", `[${label}] ${field} item`);
        }
      }
    }

    const queries = entry.representativeQueries;
    assert.ok(Array.isArray(queries), `[${label}] representativeQueries`);
    assert.ok(
      queries.length >= 2 && queries.length <= 5,
      `[${label}] needs 2-5 representativeQueries, has ${queries.length}`,
    );

    if ("trustManifest" in entry) {
      assert.equal(typeof entry.trustManifest.identity, "string");
    }
  }
});

test("ARD entries come from the shared sources of truth", () => {
  const mcp = manifest.entries.find(
    (entry) => entry.type === ARD_MEDIA_TYPES.mcpServerCard,
  );
  assert.ok(mcp, "MCP server card entry");
  assert.equal(mcp.url, `${BASE}/.well-known/mcp/server-card.json`);
  assert.deepEqual(
    mcp.capabilities,
    MCP_TOOLS.map((tool) => tool.name),
  );

  const openApi = manifest.entries.find(
    (entry) => entry.type === ARD_MEDIA_TYPES.openApi,
  );
  assert.ok(openApi, "OpenAPI entry");
  assert.equal(openApi.url, `${BASE}/openapi.json`);
  assert.ok(openApi.capabilities.includes("searchStores"));

  const skillUrls = manifest.entries
    .filter((entry) => entry.type === ARD_MEDIA_TYPES.agentSkillMarkdown)
    .map((entry) => entry.url);
  assert.deepEqual(skillUrls, [
    `${BASE}/.well-known/agent-skills/search-stores/SKILL.md`,
    `${BASE}/.well-known/agent-skills/search-products/SKILL.md`,
  ]);
});

/** 배포 경로가 public/ 의 정적 파일이나 src/app 의 route/page 로 존재하는지. */
function routeExists(pathname) {
  const trimmed = pathname.replace(/^\//, "");
  const candidates = [
    `public/${trimmed}`,
    `src/app/${trimmed}/route.ts`,
    `src/app/${trimmed}/page.tsx`,
  ];
  return candidates.some((candidate) => existsSync(new URL(candidate, root)));
}

test("every URL in the ARD manifest resolves to a route that exists", () => {
  for (const entry of manifest.entries) {
    const url = new URL(entry.url);
    assert.equal(url.origin, BASE, `${entry.url} must stay on the site`);
    assert.ok(routeExists(url.pathname), `no route serves ${url.pathname}`);
  }
});

test("ARD manifest is served at the current and the legacy well-known path", () => {
  assert.ok(routeExists("/.well-known/ard.json"));
  assert.ok(routeExists("/.well-known/ai-catalog.json"));
  // 이전 경로는 같은 핸들러를 다시 내보내기만 한다.
  assert.match(
    read("src/app/.well-known/ai-catalog.json/route.ts"),
    /export \{ GET \} from "\.\.\/ard\.json\/route"/,
  );
});

test("ARD manifest is advertised the way §5.1 consumers look for it", () => {
  // robots.txt 의 Agentmap 지시어와 rel="ard" Link 헤더(Lighthouse 1차 발견 경로).
  assert.match(
    read("src/app/robots.txt/route.ts"),
    /^Agentmap: \$\{base\}\/\.well-known\/ard\.json$/m,
  );
  assert.match(
    read("next.config.js"),
    /'<\/\.well-known\/ard\.json>; rel="ard"; type="application\/json"'/,
  );
});

test("the URN publisher drops the port of a local base URL", () => {
  const local = buildArdManifest("http://localhost:3000");
  for (const entry of local.entries) {
    assert.match(entry.identifier, URN_PATTERN);
    assert.ok(entry.identifier.startsWith("urn:air:localhost:"));
    assert.ok(entry.url.startsWith("http://localhost:3000/"));
  }
});
