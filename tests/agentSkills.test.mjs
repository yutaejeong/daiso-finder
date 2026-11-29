import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AGENT_SKILLS } from "@/lib/agentSkills";

const root = new URL("../", import.meta.url);


function digestOf(skill) {
  const content = readFileSync(
    new URL(`public/.well-known/agent-skills/${skill}/SKILL.md`, root),
    "utf8",
  ).replace(/\r\n?/g, "\n");
  return createHash("sha256").update(content).digest("hex");
}

/** 인덱스에 적힌 digest 는 SKILL.md 가 바뀌면 함께 갱신돼야 한다. */
test("published skill digests match the files on disk", () => {
  assert.deepEqual(
    AGENT_SKILLS.map((skill) => skill.name),
    ["search-stores", "search-products"],
  );
  for (const skill of AGENT_SKILLS) {
    assert.equal(
      skill.digest,
      `sha256:${digestOf(skill.name)}`,
      `stale digest for ${skill.name}; update src/lib/agentSkills.ts`,
    );
  }
});

test("each skill file declares the required front matter", () => {
  for (const skill of ["search-stores", "search-products"]) {
    const content = readFileSync(
      new URL(`public/.well-known/agent-skills/${skill}/SKILL.md`, root),
      "utf8",
    );
    assert.match(content, new RegExp(`^---\\r?\\nname: ${skill}\\r?\\n`));
    assert.match(content, /^description: .{40,}$/m);
  }
});
