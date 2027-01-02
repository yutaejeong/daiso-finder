import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "src");

test("no link prefetches (docs/vercel-cost.md)", () => {
  const offenders = [];
  let links = 0;
  for (const file of readdirSync(SRC, { recursive: true })) {
    if (!file.endsWith(".tsx")) continue;
    // 여는 태그의 끝(`>`)은 onClick 의 `=>` 와 가르기 어려워, 다음 `<` 앞까지를 본다.
    for (const part of readFileSync(join(SRC, file), "utf8").split(/<Link(?=\s)/).slice(1)) {
      links += 1;
      const tag = part.split("<")[0];
      if (!tag.includes("prefetch={false}")) {
        offenders.push(`${file}: ${tag.trim().slice(0, 60)}`);
      }
    }
  }
  assert.ok(links > 0);
  assert.deepEqual(offenders, []);
});

test("favicon.ico is served from public/ so the cache header applies", () => {
  assert.ok(existsSync(join(ROOT, "public", "favicon.ico")));
  assert.ok(!existsSync(join(SRC, "app", "favicon.ico")));
});
