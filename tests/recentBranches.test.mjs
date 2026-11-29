import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import {
  RECENT_BRANCHES_BOOT_SCRIPT,
  RECENT_BRANCHES_FLAG,
  RECENT_BRANCHES_STORAGE_KEY,
} from "@/lib/recentBranches";

// The inline script runs before first paint on the home page and only flags
// <html> so CSS can reserve the recent-stores row. It must never throw.
function runBootScript(stored) {
  const attributes = new Map();
  const context = {
    localStorage: {
      getItem: (key) => (key === RECENT_BRANCHES_STORAGE_KEY ? stored : null),
    },
    document: {
      documentElement: {
        setAttribute: (name, value) => attributes.set(name, value),
      },
    },
  };
  vm.runInNewContext(RECENT_BRANCHES_BOOT_SCRIPT, context);
  return attributes;
}

test("the boot script flags <html> only when recent stores are stored", () => {
  assert.equal(
    runBootScript('[{"code":"10528"}]').has(RECENT_BRANCHES_FLAG),
    true,
  );
  assert.equal(runBootScript("[]").has(RECENT_BRANCHES_FLAG), false);
  assert.equal(runBootScript(null).has(RECENT_BRANCHES_FLAG), false);
  assert.equal(runBootScript('{"code":"1"}').has(RECENT_BRANCHES_FLAG), false);
});

test("the boot script swallows broken storage", () => {
  assert.equal(runBootScript("{not json").size, 0);
  assert.doesNotThrow(() =>
    vm.runInNewContext(RECENT_BRANCHES_BOOT_SCRIPT, {
      localStorage: {
        getItem() {
          throw new Error("SecurityError");
        },
      },
      document: {},
    }),
  );
});
