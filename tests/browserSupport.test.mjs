import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const ROOT = new URL("..", import.meta.url).pathname;
const CHUNKS_DIR = join(ROOT, ".next", "static", "chunks");

/**
 * 클래스 비공개 메서드 정의(`#name(`). Safari 15 미만은 이 문법을 해석하지 못해
 * 청크 하나가 통째로 SyntaxError 로 죽는다(DAISO-FINDER-V/W/X, iOS 14.7).
 * 축약된 번들에서 메서드 정의는 `}`·`;`·`{`·`,` 바로 뒤에 온다. 비공개 필드
 * 읽기(`this.#x`)와 `in` 검사(`#x in o`)는 앞이 `.` 나 공백이라 걸리지 않는다.
 */
const PRIVATE_METHOD = /[,{;}]#[A-Za-z_$][\w$]*\(/;

function jsFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return jsFiles(path);
    }
    return path.endsWith(".js") ? [path] : [];
  });
}

test("next.config.js transpiles the TanStack Query packages", () => {
  const config = require(join(ROOT, "next.config.js"));

  // 두 패키지 모두 `#private()` 메서드를 그대로 배포한다. 하나만 넣으면 나머지
  // 하나가 든 청크가 옛 Safari 에서 그대로 깨진다.
  for (const name of ["@tanstack/query-core", "@tanstack/react-query"]) {
    assert.ok(
      config.transpilePackages?.includes(name),
      `transpilePackages must include ${name}`,
    );
  }
});

test(
  "the client build ships no private class methods",
  {
    skip: existsSync(CHUNKS_DIR)
      ? false
      : "no .next build; run `pnpm build` first to check the client chunks",
  },
  () => {
    const offenders = jsFiles(CHUNKS_DIR)
      .filter((path) => PRIVATE_METHOD.test(readFileSync(path, "utf8")))
      .map((path) => path.slice(CHUNKS_DIR.length + 1));

    assert.deepEqual(
      offenders,
      [],
      "these chunks contain `#private()` methods, which Safari < 15 cannot parse; " +
        "add the package that ships them to transpilePackages in next.config.js",
    );
  },
);
