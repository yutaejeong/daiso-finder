import assert from "node:assert/strict";
import { test } from "node:test";
import { API_ERROR_CODES } from "@/lib/apiError";
import { MCP_TOOLS } from "@/lib/mcpTools";

/**
 * 실제로 구동 중인 서버를 대상으로 하는 엔드투엔드 확인.
 * `pnpm build && pnpm start` 후 DAISO_E2E_BASE_URL 을 주고 실행한다.
 * 값이 없으면 단위 테스트만 돌도록 전체를 건너뛴다.
 */
const BASE = process.env.DAISO_E2E_BASE_URL?.replace(/\/$/, "");
const options = { skip: BASE ? false : "set DAISO_E2E_BASE_URL to run" };

function url(path) {
  return `${BASE}${path}`;
}

async function getJson(path, init) {
  const response = await fetch(url(path), init);
  const text = await response.text();
  return { response, body: text ? JSON.parse(text) : null };
}

test(
  "home page ships the search shell and site links without JavaScript",
  options,
  async () => {
    const response = await fetch(url("/"));
    assert.equal(response.status, 200);

    const html = await response.text();

    // 홈은 검색 화면만 남기고, 설명 문구는 /about 으로 옮겼다.
    assert.match(html, /<h1[^>]*>/);
    assert.match(html, /role="search"/);
    assert.match(html, /application\/ld\+json/);
    assert.match(html, /"@type":"Organization"/);
    // 푸터의 최소 링크. 소개·개발자 포털은 여기서 이어진다.
    assert.match(html, /href="\/about"/);
    assert.match(html, /href="\/developers"/);
    assert.match(html, /href="\/privacy"/);
    assert.match(html, /href="\/install"/);
    // 설치 안내는 /install 로 옮겼다. 화면을 가리는 배너가 돌아오면 안 된다.
    assert.doesNotMatch(html, /aria-label="앱 설치 안내"/);
    // 안전 영역(노치·홈 인디케이터)까지 페이지를 확장한다는 선언.
    assert.match(html, /<meta name="viewport"[^>]*viewport-fit=cover/);
  },
);

test(
  "about page carries the service copy moved off the home page",
  options,
  async () => {
    const html = await (await fetch(url("/about"))).text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");

    for (const phrase of [
      "이렇게 사용하세요",
      "많이 찾는 다이소 매장",
      "데이터 출처와 정확도",
      "AI 에이전트를 위한",
    ]) {
      assert.ok(text.includes(phrase), `/about is missing "${phrase}"`);
    }
    assert.match(html, /href="\/branch\/\d+"/);
  },
);

test("trust anchor pages carry real content", options, async () => {
  for (const path of [
    "/about",
    "/install",
    "/contact",
    "/privacy",
    "/developers",
  ]) {
    const response = await fetch(url(path));
    assert.equal(response.status, 200, `${path} returned ${response.status}`);

    const text = (await response.text())
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    assert.ok(text.length > 500, `${path} only has ${text.length} chars`);
  }
});

test("markdown negotiation varies on Accept", options, async () => {
  const response = await fetch(url("/"), {
    headers: { Accept: "text/markdown" },
  });

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/markdown/);
  assert.match(response.headers.get("vary"), /accept/i);
  assert.match(await response.text(), /## 언제 쓰나요/);
});

test(
  "the negotiated markdown variant is never shared-cached",
  options,
  async () => {
    // 앱 라우터 페이지 응답의 Vary 는 Next 가 덮어써서 HTML 표현에 Accept 를 넣을 수
    // 없다. 대신 Markdown 표현을 저장 불가로 내려 공유 캐시가 두 표현을 섞지 못하게
    // 한다. 이 보장이 깨지면 브라우저가 raw Markdown 을 받을 수 있다.
    for (const path of ["/", "/privacy", "/developers"]) {
      const response = await fetch(url(path), {
        headers: { Accept: "text/markdown" },
      });

      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /text\/markdown/);
      assert.match(
        response.headers.get("cache-control") ?? "",
        /no-store/,
        `${path} markdown variant is storable by shared caches`,
      );
      assert.match(response.headers.get("vary"), /accept/i);
    }
  },
);

test("markdown negotiation preserves trust-page content", options, async () => {
  const response = await fetch(url("/privacy"), {
    headers: { Accept: "text/markdown" },
  });

  assert.equal(response.status, 200);
  const markdown = await response.text();
  assert.match(markdown, /# 다이소 파인더 개인정보 처리방침/);
  assert.match(markdown, /## 위치 정보/);
  assert.match(markdown, /Google Analytics/);
});

test("OpenAPI spec is served as JSON and YAML", options, async () => {
  for (const path of ["/openapi.json", "/api/openapi.json"]) {
    const { response, body } = await getJson(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /application\/json/);
    assert.equal(body.openapi, "3.1.0");
    assert.ok(body.paths["/api/branches/search"].get.operationId);
  }

  for (const path of ["/openapi.yaml", "/api/openapi.yaml"]) {
    const response = await fetch(url(path));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /yaml/);
    assert.match(await response.text(), /^openapi: 3\.1\.0$/m);
  }
});

test(
  "unknown API routes answer with structured JSON, not HTML",
  options,
  async () => {
    const { response, body } = await getJson("/api/does-not-exist");

    assert.equal(response.status, 404);
    assert.match(response.headers.get("content-type"), /application\/json/);
    assert.equal(body.code, "route_not_found");
    assert.ok(API_ERROR_CODES.includes(body.code));
    assert.ok(body.hint);
    assert.ok(body.documentation);
  },
);

test("parameter validation errors are structured JSON", options, async () => {
  const { response, body } = await getJson("/api/branches/search");

  assert.equal(response.status, 400);
  assert.equal(body.code, "missing_parameter");
  assert.match(body.message, /keyword/);
  assert.ok(body.hint);
});

test(
  "unsupported methods use the structured API error shape",
  options,
  async () => {
    const { response, body } = await getJson("/api/products", {
      method: "POST",
    });

    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "GET, HEAD, OPTIONS");
    assert.equal(body.code, "method_not_allowed");
    assert.ok(body.hint);
  },
);

test(
  "the API index lists every operation and discovery document",
  options,
  async () => {
    const { response, body } = await getJson("/api");

    assert.equal(response.status, 200);
    assert.equal(body.authentication.required, false);
    assert.ok(body.endpoints.length >= 6);
    for (const endpoint of body.endpoints) {
      assert.ok(endpoint.operationId);
      assert.ok(endpoint.description);
    }
    for (const key of [
      "openapiJson",
      "developerPortal",
      "mcpManifest",
      "sandbox",
    ]) {
      assert.ok(body.documentation[key], `missing ${key}`);
    }
  },
);

test("sandbox answers from fixtures without an API key", options, async () => {
  const stores = await getJson("/api/sandbox/branches/search?keyword=강남");
  assert.equal(stores.response.status, 200);
  assert.equal(stores.body[0].code, "11199");

  const store = await getJson("/api/sandbox/branches/11199");
  assert.equal(store.body.name, "강남역점");

  const missing = await getJson("/api/sandbox/branches/00000");
  assert.equal(missing.response.status, 404);
  assert.equal(missing.body.code, "not_found");

  const products = await getJson(
    "/api/sandbox/products?branchCode=11199&keyword=수세미",
  );
  assert.equal(products.response.status, 200);
  assert.ok(products.body.products.length > 0);

  const invalid = await getJson("/api/sandbox/products?keyword=수세미");
  assert.equal(invalid.response.status, 400);
  assert.equal(invalid.body.code, "missing_parameter");

  const availability = await getJson(
    "/api/sandbox/products/1019373?branchCode=11199",
  );
  assert.equal(availability.response.status, 200);
  assert.equal(availability.body.stock, 12);
  assert.equal(availability.body.stairNo, 1);
  assert.ok(availability.body.otherBranches.length > 0);
});

test("MCP endpoint speaks Streamable HTTP JSON-RPC", options, async () => {
  const init = await fetch(url("/api/mcp"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18" },
    }),
  });

  assert.equal(init.status, 200);
  assert.ok(init.headers.get("mcp-session-id"), "no session id issued");
  const initBody = JSON.parse(await init.text());
  assert.equal(initBody.result.protocolVersion, "2025-06-18");

  const list = await fetch(url("/api/mcp"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
  });
  const listBody = JSON.parse(await list.text());
  assert.deepEqual(
    listBody.result.tools.map((tool) => tool.name).sort(),
    MCP_TOOLS.map((tool) => tool.name).sort(),
  );

  const notification = await fetch(url("/api/mcp"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    }),
  });
  assert.equal(notification.status, 202);

  const sse = await fetch(url("/api/mcp"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "ping" }),
  });
  assert.match(sse.headers.get("content-type"), /text\/event-stream/);
  const sseBody = await sse.text();
  assert.match(sseBody, /^event: message$/m);
  assert.equal(JSON.parse(sseBody.split("data: ")[1]).id, 3);

  // 서버→클라이언트 스트림은 없다. 열어 두면 클라이언트가 끝없이 재연결한다.
  for (const accept of [
    "text/event-stream",
    "text/event-stream, application/json",
  ]) {
    const stream = await fetch(url("/api/mcp"), { headers: { Accept: accept } });
    assert.equal(stream.status, 405, accept);
    assert.match(stream.headers.get("allow"), /POST/);
    assert.equal((await stream.json()).code, "method_not_allowed");
  }
  const metadata = await getJson("/api/mcp");
  assert.equal(metadata.response.status, 200);
  assert.ok(metadata.body.tools.length > 0);

  const malformed = await fetch(url("/api/mcp"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "not json",
  });
  assert.equal(malformed.status, 400);
  assert.equal(JSON.parse(await malformed.text()).error.code, -32700);

  const failedToolCall = await fetch(url("/api/mcp"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "search_stores", arguments: {} },
    }),
  });
  const failedToolBody = JSON.parse(await failedToolCall.text());
  assert.equal(failedToolBody.result.isError, true);
  assert.match(failedToolBody.result.content[0].text, /missing_parameter/);
});

test("discovery documents are reachable", options, async () => {
  const jsonDocuments = [
    "/.well-known/mcp.json",
    "/.well-known/mcp/server-card.json",
    "/.well-known/api-catalog",
    "/.well-known/agent-skills/index.json",
    "/.well-known/ard.json",
    "/.well-known/ai-catalog.json",
    "/.well-known/oauth-protected-resource",
    "/.well-known/oauth-authorization-server",
  ];

  for (const path of jsonDocuments) {
    const { response, body } = await getJson(path);
    assert.equal(response.status, 200, `${path} returned ${response.status}`);
    assert.ok(body, `${path} returned an empty body`);
  }

  const manifest = (await getJson("/.well-known/mcp.json")).body;
  assert.equal(manifest.remotes[0].type, "streamable-http");
  assert.match(manifest.remotes[0].url, /\/api\/mcp$/);

  const textDocuments = [
    ["/llms.txt", /## When to use this/],
    ["/agent-instructions.md", /## When to use this/],
    ["/auth.md", /익명/],
    ["/robots.txt", /Sitemap:/],
    ["/sitemap.xml", /<loc>/],
    ["/.well-known/agent-skills/search-stores/SKILL.md", /Search Daiso Stores/],
  ];

  for (const [path, pattern] of textDocuments) {
    const response = await fetch(url(path));
    assert.equal(response.status, 200, `${path} returned ${response.status}`);
    assert.match(await response.text(), pattern, `${path} content mismatch`);
  }
});

test(
  "robots.txt keeps the discovery documents crawlable",
  options,
  async () => {
    const robots = await (await fetch(url("/robots.txt"))).text();

    assert.match(robots, /^Allow: \/api\/openapi\.json$/m);
    assert.match(robots, /^Allow: \/api\/sandbox$/m);
    assert.match(robots, /^Disallow: \/api\/$/m);
    assert.match(robots, /^Sitemap: https?:\/\/.+\/sitemap\.xml$/m);
    assert.match(robots, /^Agentmap: https?:\/\/.+\/\.well-known\/ard\.json$/m);
  },
);

test(
  "the sitemap advertises the new trust and developer pages",
  options,
  async () => {
    const xml = await (await fetch(url("/sitemap.xml"))).text();

    for (const path of ["/developers", "/about", "/contact", "/privacy"]) {
      assert.ok(xml.includes(path), `sitemap is missing ${path}`);
    }

    // 배포할 때마다 매장 전체가 바뀐 것처럼 보이면 크롤러가 모두 다시 가져간다.
    const branch = xml.match(/<url>\s*<loc>[^<]*\/branch\/[\s\S]*?<\/url>/)?.[0];
    assert.ok(branch, "sitemap lists no stores");
    assert.doesNotMatch(branch, /<lastmod>/);
  },
);
