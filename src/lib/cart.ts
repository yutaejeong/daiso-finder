import type { SimplifiedProduct } from "@/app/api/products/types";
import type { FavoriteBranch } from "@/lib/favoriteBranches";
import { createLocalStore } from "@/lib/localStore";

/**
 * 장바구니. 온라인 주문이 아니라 "이 매장에 가면 살 것" 목록이라 상품이 아닌
 * 매장 + 상품이 한 줄이다. 진열 위치가 매장마다 다르기 때문이다.
 *
 * 회원이 없으므로 브라우저(localStorage)에만 둔다. 가격과 진열 위치는 담을 때의
 * 값이다. 장바구니를 열 때마다 상품별로 다시 조회하면 다이소 호출이 상품 수의
 * 4~5배로 불어난다(docs/rate-limit.md). 지금 재고는 상품을 눌러 상세에서 본다.
 */
export interface CartItem
  extends Pick<
    SimplifiedProduct,
    "name" | "price" | "image" | "stairNo" | "zoneNo"
  > {
  productId: string;
  branchCode: string;
  branchName: string;
  quantity: number;
}

export type CartItemKey = Pick<CartItem, "branchCode" | "productId">;

/** 장바구니 화면의 보기. `branch` 는 매장별, `all` 은 전체. */
export type CartView = "branch" | "all";

export interface CartBranchGroup {
  code: string;
  name: string;
  isFavorite: boolean;
  items: CartItem[];
}

export const CART_STORAGE_KEY = "cart";
export const CART_VIEW_STORAGE_KEY = "cart-view";
export const MAX_CART_QUANTITY = 99;

export function isSameCartItem(a: CartItemKey, b: CartItemKey) {
  return a.branchCode === b.branchCode && a.productId === b.productId;
}

function clampQuantity(quantity: number) {
  return Math.min(MAX_CART_QUANTITY, Math.max(1, Math.trunc(quantity)));
}

function isNumberOrNull(value: unknown) {
  return value === null || Number.isFinite(value);
}

function isCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.productId === "string" &&
    typeof v.branchCode === "string" &&
    typeof v.branchName === "string" &&
    typeof v.name === "string" &&
    Number.isFinite(v.price) &&
    Number.isFinite(v.quantity) &&
    (v.image === null || typeof v.image === "string") &&
    isNumberOrNull(v.stairNo) &&
    isNumberOrNull(v.zoneNo)
  );
}

export function parseCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isCartItem)
    .map((item) => ({ ...item, quantity: clampQuantity(item.quantity) }));
}

/** 새로 담은 것이 맨 앞. 이미 있으면 수량은 두고 가격·위치만 새 값으로 바꾼다. */
export function addCartItem(
  items: CartItem[],
  added: Omit<CartItem, "quantity">,
): CartItem[] {
  if (items.some((item) => isSameCartItem(item, added))) {
    return items.map((item) =>
      isSameCartItem(item, added)
        ? { ...added, quantity: item.quantity }
        : item,
    );
  }
  return [{ ...added, quantity: 1 }, ...items];
}

export function removeCartItem(
  items: CartItem[],
  key: CartItemKey,
): CartItem[] {
  return items.filter((item) => !isSameCartItem(item, key));
}

export function setCartQuantity(
  items: CartItem[],
  key: CartItemKey,
  quantity: number,
): CartItem[] {
  return items.map((item) =>
    isSameCartItem(item, key)
      ? { ...item, quantity: clampQuantity(quantity) }
      : item,
  );
}

/** 층 → 구역 순. 매장을 한 번 돌면서 담을 수 있는 순서다. 위치를 모르면 맨 뒤. */
function compareShelf(a: CartItem, b: CartItem) {
  const aKnown = a.stairNo !== null && a.zoneNo !== null;
  const bKnown = b.stairNo !== null && b.zoneNo !== null;
  if (!aKnown || !bKnown) return Number(bKnown) - Number(aKnown);
  return a.stairNo! - b.stairNo! || a.zoneNo! - b.zoneNo!;
}

/** 매장별로 묶는다. 즐겨찾는 매장이 (별을 누른 순서대로) 먼저, 나머지는 최근에 담은 순. */
export function groupCartByBranch(
  items: CartItem[],
  favorites: FavoriteBranch[],
): CartBranchGroup[] {
  const groups = new Map<string, CartBranchGroup>();
  for (const item of items) {
    const group = groups.get(item.branchCode);
    if (group) {
      group.items.push(item);
    } else {
      groups.set(item.branchCode, {
        code: item.branchCode,
        name: item.branchName,
        isFavorite: favorites.some(({ code }) => code === item.branchCode),
        items: [item],
      });
    }
  }

  const all = Array.from(groups.values());
  all.forEach((group) => group.items.sort(compareShelf));
  return [
    ...favorites.flatMap(({ code }) => groups.get(code) ?? []),
    ...all.filter((group) => !group.isFavorite),
  ];
}

export function cartTotals(items: CartItem[]) {
  return items.reduce(
    (total, item) => ({
      quantity: total.quantity + item.quantity,
      price: total.price + item.price * item.quantity,
    }),
    { quantity: 0, price: 0 },
  );
}

export const cartStore = createLocalStore<CartItem[]>(
  CART_STORAGE_KEY,
  [],
  parseCart,
);

export const cartViewStore = createLocalStore<CartView>(
  CART_VIEW_STORAGE_KEY,
  "branch",
  (value) => (value === "all" ? "all" : "branch"),
);
