import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  APPS_IN_TOSS_SEARCH_SOURCE,
  DEFAULT_APPS_IN_TOSS_APP_NAME,
  appsInTossAppNames,
  appsInTossCorsHeaders,
  appsInTossOrigins,
  isAppsInTossCorsPath,
  isAppsInTossOrigin,
} from "@/lib/appsInToss";
import { RELAXED_KEYWORD_HEADER, RELAXED_STEP_HEADER } from "@/lib/searchQuery";
import { SEARCH_SOURCE_HEADER } from "@/lib/searchLog";

test("the default app name matches apps-in-toss.config.ts", () => {
  // 콘솔 업로드는 설정 파일의 appName 으로, CORS 는 서버 기본값으로 정해진다.
  // 둘이 어긋나면 번들은 올라가도 API 호출이 모두 CORS 로 막힌다.
  const config = readFileSync(
    new URL("../apps-in-toss/apps-in-toss.config.ts", import.meta.url),
    "utf8",
  );
  const match = config.match(/appName:\s*"([^"]+)"/);
  assert.ok(match, "appName not found in apps-in-toss.config.ts");
  assert.equal(match[1], DEFAULT_APPS_IN_TOSS_APP_NAME);
});

test("allows the four documented mini-app origins", () => {
  assert.deepEqual(appsInTossOrigins("daiso-finder"), [
    "https://daiso-finder.apps.tossmini.com",
    "https://daiso-finder.private-apps.tossmini.com",
    "https://daiso-finder.web.tossmini.com",
    "https://daiso-finder.private-web.tossmini.com",
  ]);
  for (const origin of appsInTossOrigins("daiso-finder")) {
    assert.equal(isAppsInTossOrigin(origin, ["daiso-finder"]), true);
  }
});

test("rejects every other origin", () => {
  const names = ["daiso-finder"];
  for (const origin of [
    null,
    undefined,
    "",
    "null",
    "https://www.daiso-finder.kr",
    "https://evil.apps.tossmini.com",
    "http://daiso-finder.apps.tossmini.com",
    "https://daiso-finder.apps.tossmini.com.evil.example",
    "https://daiso-finder.apps.tossmini.com:8443",
  ]) {
    assert.equal(isAppsInTossOrigin(origin, names), false, String(origin));
  }
});

test("app names come from APPS_IN_TOSS_APP_NAME, with junk dropped", () => {
  assert.deepEqual(appsInTossAppNames(undefined), [
    DEFAULT_APPS_IN_TOSS_APP_NAME,
  ]);
  assert.deepEqual(appsInTossAppNames(""), [DEFAULT_APPS_IN_TOSS_APP_NAME]);
  assert.deepEqual(appsInTossAppNames("daiso-finder, daiso-finder-dev"), [
    "daiso-finder",
    "daiso-finder-dev",
  ]);
  // 출처 문자열에 그대로 들어가므로 점·슬래시가 든 값은 버린다.
  assert.deepEqual(appsInTossAppNames("evil.example/x"), [
    DEFAULT_APPS_IN_TOSS_APP_NAME,
  ]);
});

test("CORS covers only the endpoints the mini-app calls", () => {
  for (const path of [
    "/api/branches/search",
    "/api/branches/11199",
    "/api/products",
    "/api/products/1050831",
    "/api/popular/branches",
    "/api/popular/products",
  ]) {
    assert.equal(isAppsInTossCorsPath(path), true, path);
  }
  for (const path of [
    "/api/views",
    "/api/mcp",
    "/api/health/daiso",
    "/api/sandbox/branches/search",
    "/api/branches/11199/extra",
    "/api/popular/other",
  ]) {
    assert.equal(isAppsInTossCorsPath(path), false, path);
  }
});

test("CORS headers allow the source header and expose the relaxed keyword", () => {
  const headers = appsInTossCorsHeaders(
    "https://daiso-finder.apps.tossmini.com",
  );
  assert.equal(
    headers["Access-Control-Allow-Origin"],
    "https://daiso-finder.apps.tossmini.com",
  );
  assert.equal(headers["Access-Control-Allow-Credentials"], undefined);
  const allowed = headers["Access-Control-Allow-Headers"].toLowerCase();
  assert.ok(allowed.includes(SEARCH_SOURCE_HEADER));
  const exposed = headers["Access-Control-Expose-Headers"].toLowerCase();
  assert.ok(exposed.includes(RELAXED_KEYWORD_HEADER));
  assert.ok(exposed.includes(RELAXED_STEP_HEADER));
  assert.equal(APPS_IN_TOSS_SEARCH_SOURCE, "toss");
});
