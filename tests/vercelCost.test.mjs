import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const SRC = new URL("../src/", import.meta.url);

test("store and product links do not prefetch", () => {
  const offenders = [];
  for (const file of readdirSync(SRC, { recursive: true })) {
    if (!file.endsWith(".tsx")) continue;
    const source = readFileSync(new URL(file.replaceAll("\\", "/").replaceAll("[", "%5B").replaceAll("]", "%5D"), SRC), "utf8");
    // 목록으로 그리는 링크만 본다. 상품 상세의 "매장으로" 링크(`/branch/${code}`)와
    // 소개 페이지의 고정 목록은 수가 적어 그대로 둔다.
    for (const [tag] of source.matchAll(/<Link\b[^>]*?href=\{`\/branch\/\$\{\w+\.\w+\}[\s\S]*?>/g)) {
      if (file.includes("about")) continue;
      if (!tag.includes("prefetch={false}")) offenders.push(`${file}: ${tag.slice(0, 80)}`);
    }
  }
  assert.deepEqual(offenders, []);
});
