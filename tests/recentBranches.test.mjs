import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import {
  FAVORITE_BRANCHES_STORAGE_KEY,
  RECENT_BRANCHES_BOOT_SCRIPT,
  RECENT_BRANCHES_FLAG,
  RECENT_BRANCHES_STORAGE_KEY,
} from "@/lib/recentBranches";

// The inline script runs before first paint on the home page and only flags
// <html> so CSS can reserve the recent-stores row. It must never throw.
function runBootScript(stored, favorites = null) {
  const attributes = new Map();
  const context = {
    localStorage: {
      getItem: (key) =>
        ({
          [RECENT_BRANCHES_STORAGE_KEY]: stored,
          [FAVORITE_BRANCHES_STORAGE_KEY]: favorites,
        })[key] ?? null,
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

test("favorite stores reserve the row too, even if recent stores are broken", () => {
  const favorites = '[{"code":"10528","name":"강남역점"}]';
  assert.equal(runBootScript(null, favorites).has(RECENT_BRANCHES_FLAG), true);
  assert.equal(
    runBootScript("{not json", favorites).has(RECENT_BRANCHES_FLAG),
    true,
  );
  assert.equal(
    runBootScript('[{"code":"1"}]', "{not json").has(RECENT_BRANCHES_FLAG),
    true,
  );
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
