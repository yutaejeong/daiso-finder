import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_CART_QUANTITY,
  addCartItem,
  cartTotals,
  groupCartByBranch,
  parseCart,
  removeCartItem,
  setCartQuantity,
} from "@/lib/cart";
import { parseFavoriteBranches, toggleFavorite } from "@/lib/favoriteBranches";

const item = (branchCode, productId, extra = {}) => ({
  branchCode,
  branchName: `${branchCode}점`,
  productId,
  name: `상품 ${productId}`,
  price: 1000,
  image: null,
  stairNo: 1,
  zoneNo: 1,
  ...extra,
});

const ids = (items) => items.map(({ productId }) => productId);

test("the same product in two stores is two cart lines", () => {
  let cart = addCartItem([], item("A", "1"));
  cart = addCartItem(cart, item("B", "1"));
  assert.equal(cart.length, 2);
  assert.equal(cart[0].branchCode, "B", "newest first");

  cart = removeCartItem(cart, { branchCode: "A", productId: "1" });
  assert.deepEqual(
    cart.map(({ branchCode }) => branchCode),
    ["B"],
  );
});

test("adding again keeps the quantity and refreshes price and shelf", () => {
  let cart = addCartItem([], item("A", "1"));
  cart = setCartQuantity(cart, cart[0], 3);
  cart = addCartItem(cart, item("A", "1", { price: 2000, zoneNo: 9 }));
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 3);
  assert.equal(cart[0].price, 2000);
  assert.equal(cart[0].zoneNo, 9);
});

test("quantity stays within 1 and the maximum", () => {
  const cart = addCartItem([], item("A", "1"));
  assert.equal(setCartQuantity(cart, cart[0], 0)[0].quantity, 1);
  assert.equal(
    setCartQuantity(cart, cart[0], 1000)[0].quantity,
    MAX_CART_QUANTITY,
  );
});

test("a store's items follow the walking order: floor, zone, unknown last", () => {
  const cart = [
    item("A", "unknown", { stairNo: null, zoneNo: null }),
    item("A", "2F-1", { stairNo: 2, zoneNo: 1 }),
    item("A", "1F-20", { stairNo: 1, zoneNo: 20 }),
    item("A", "B1-5", { stairNo: -1, zoneNo: 5 }),
    item("A", "1F-3", { stairNo: 1, zoneNo: 3 }),
  ];
  const [group] = groupCartByBranch(cart, []);
  assert.deepEqual(ids(group.items), [
    "B1-5",
    "1F-3",
    "1F-20",
    "2F-1",
    "unknown",
  ]);
  assert.equal(cart[0].productId, "unknown", "the stored order is untouched");
});

test("favorite stores come first, then the most recently used", () => {
  const cart = [item("A", "1"), item("B", "1"), item("C", "1"), item("D", "1")];
  const groups = groupCartByBranch(cart, [
    { code: "D", name: "D점" },
    { code: "not-in-cart", name: "없음" },
    { code: "B", name: "B점" },
  ]);
  assert.deepEqual(
    groups.map(({ code, isFavorite }) => [code, isFavorite]),
    [
      ["D", true],
      ["B", true],
      ["A", false],
      ["C", false],
    ],
  );
});

test("totals count every unit", () => {
  assert.deepEqual(
    cartTotals([
      item("A", "1", { quantity: 2 }),
      item("B", "2", { quantity: 1, price: 5000 }),
    ]),
    { quantity: 3, price: 7000 },
  );
  assert.deepEqual(cartTotals([]), { quantity: 0, price: 0 });
});

test("stored values of an unknown shape are dropped", () => {
  const good = item("A", "1", { quantity: 2 });
  assert.deepEqual(
    parseCart([
      good,
      null,
      "x",
      { ...good, price: "1000" },
      { productId: "1" },
    ]),
    [good],
  );
  assert.deepEqual(parseCart({ items: [] }), []);
  assert.deepEqual(
    parseFavoriteBranches([{ code: "1", name: "a" }, { code: 1 }, null]),
    [{ code: "1", name: "a" }],
  );
});

test("toggling a favorite adds it at the end and removes it again", () => {
  const a = { code: "A", name: "A점" };
  const b = { code: "B", name: "B점", address: "저장하지 않는 값" };
  const both = toggleFavorite([a], b);
  assert.deepEqual(both, [a, { code: "B", name: "B점" }]);
  assert.deepEqual(toggleFavorite(both, a), [{ code: "B", name: "B점" }]);
});
