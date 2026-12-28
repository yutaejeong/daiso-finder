import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createLocalStore } from "@/lib/localStore";

const parseList = (value) => (Array.isArray(value) ? value : []);

function fakeWindow({ blocked = false } = {}) {
  const data = new Map();
  const target = new EventTarget();
  return {
    data,
    localStorage: {
      getItem: (key) => data.get(key) ?? null,
      setItem(key, value) {
        if (blocked) throw new Error("QuotaExceededError");
        data.set(key, value);
      },
    },
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    /** 다른 탭이 저장소를 바꾼 상황 */
    changeFromOtherTab(key, value) {
      data.set(key, value);
      target.dispatchEvent(Object.assign(new Event("storage"), { key }));
    },
  };
}

afterEach(() => {
  delete globalThis.window;
});

test("on the server the store is empty", () => {
  assert.deepEqual(createLocalStore("k", [], parseList).get(), []);
});

test("updates are stored, announced, and keep a stable reference", () => {
  globalThis.window = fakeWindow();
  const store = createLocalStore("k", [], parseList);
  let calls = 0;
  const unsubscribe = store.subscribe(() => calls++);

  store.update((list) => [...list, 1]);
  assert.equal(window.data.get("k"), "[1]");
  assert.equal(calls, 1);
  // useSyncExternalStore loops forever if an unchanged value gets a new reference.
  assert.equal(store.get(), store.get());

  store.update((list) => list);
  assert.equal(calls, 1, "no change, no announcement");

  unsubscribe();
  store.update(() => []);
  assert.equal(calls, 1);
});

test("changes from another tab are picked up", () => {
  globalThis.window = fakeWindow();
  const store = createLocalStore("k", [], parseList);
  let calls = 0;
  store.subscribe(() => calls++);
  window.changeFromOtherTab("other", "[9]");
  assert.equal(calls, 0);
  window.changeFromOtherTab("k", "[1,2]");
  assert.equal(calls, 1);
  assert.deepEqual(store.get(), [1, 2]);
});

test("broken JSON reads as empty and can be overwritten", () => {
  globalThis.window = fakeWindow();
  window.data.set("k", "{not json");
  const store = createLocalStore("k", [], parseList);
  assert.equal(store.get(), store.get());
  assert.deepEqual(store.get(), []);
  store.update((list) => [...list, 1]);
  assert.deepEqual(store.get(), [1]);
});

test("when storage is blocked the value lives for this tab", () => {
  globalThis.window = fakeWindow({ blocked: true });
  const store = createLocalStore("k", [], parseList);
  store.update((list) => [...list, 1]);
  store.update((list) => [...list, 2]);
  assert.deepEqual(store.get(), [1, 2]);
});
