import type { SimplifiedProduct } from "@/app/api/products/types";
import { type CartItem, isSameCartItem } from "@/lib/cart";
import { DAISO_MALL_ORIGIN } from "@/lib/daisoMall";

/**
 * 다이소몰(온라인몰) 장바구니를 우리 장바구니로 가져오는 순수 함수들.
 *
 * 다이소몰에는 외부에 여는 로그인(OAuth)도 공유 링크도 없고, API 는 자기 출처만
 * CORS 로 허용한다. 아이디·비밀번호나 세션을 우리가 받는 방식은 쓰지 않는다. 그래서
 * 사용자가 장바구니 화면에서 복사해 붙여 넣은 내용(HTML)의 링크·이미지 주소에서
 * **상품 번호만** 찾는다. 수량은 알 수 없다. 이름·가격·이미지는 번호로 다시 조회한다.
 */

/** `/api/cart-import` 의 한 상품. */
export interface CartImportProduct extends Omit<SimplifiedProduct, "name"> {
  /** 상품 정보를 찾지 못하면 null */
  name: string | null;
}

export interface CartImportResponse {
  products: CartImportProduct[];
}

export const MALL_CART_URL = `${DAISO_MALL_ORIGIN}/or/orc/SCR_ORC_0001`;
export const CART_IMPORT_PATH = "/cart/import";

/** 한 번에 가져오는 상품 수. 상품마다 다이소 호출이 최대 2번이라 상한을 둔다. */
export const MAX_IMPORT_ITEMS = 50;
/** `/api/cart-import` 요청 하나에 담는 상품 수. */
export const IMPORT_CHUNK_SIZE = 10;

const PRODUCT_ID = /^\d{5,10}$/;

export function isProductId(value: string) {
  return PRODUCT_ID.test(value);
}

function matchAll(text: string, pattern: RegExp) {
  return Array.from(text.matchAll(pattern), (match) => match);
}

/** 상품 상세 링크. PC 는 SCR_PDR_0001, 모바일은 SCR_PDL_0001 이다. */
const PRODUCT_LINK = /SCR_PD[RL]_0001[^"'\s<>]*?[?&;]pdNo=(\d{5,10})[^"'\s<>]*/g;
/** 상품 이미지 파일명은 `임의20자 + 상품번호_00_00 + 같은 임의20자` 다. */
const PRODUCT_IMAGE = /\/([A-Za-z0-9]{20})(\d{5,10})_\d{2}_\d{2}\1/g;

/**
 * 장바구니 화면에서 복사한 내용에서 상품 번호를 찾는다.
 *
 * 화면 전체를 복사하면 아래쪽 추천 상품도 딸려 온다.
 * - PC: 장바구니 상품의 링크에만 배송 방법(`dlvChip`)이 붙는다.
 * - 모바일: 장바구니 상품에는 링크 주소가 없어 이미지로만 알 수 있고, 추천 상품에는
 *   링크가 있다. 그래서 링크에 없는 이미지를 고른다.
 * 둘 다 아니면 찾은 것을 모두 돌려준다. 담기 전에 사용자가 목록을 확인한다.
 */
export function parsePastedCart(text: string, html = ""): string[] {
  const source = `${html}\n${text}`;
  const links = matchAll(source, PRODUCT_LINK);
  const cartLinks = links.filter(([url]) => url.includes("dlvChip="));
  const linkIds = links.map((match) => match[1]);
  const imageIds = matchAll(source, PRODUCT_IMAGE).map((match) => match[2]);
  const unlinked = imageIds.filter((id) => !linkIds.includes(id));

  let ids: string[];
  if (cartLinks.length > 0) ids = cartLinks.map((match) => match[1]);
  else if (unlinked.length > 0) ids = unlinked;
  else if (linkIds.length > 0) ids = linkIds;
  // 상품 번호만 적은 경우. 가격(2,000원)·날짜와 겹치지 않는 7자리만 받는다.
  else ids = text.split(/\D+/).filter((digits) => digits.length === 7);

  return Array.from(new Set(ids));
}

export function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

/**
 * 가져온 상품을 장바구니에 합친다. 이미 있는 상품은 자리와 수량을 지키고 가격·위치만
 * 새로 쓴다. 그래서 여러 번 가져와도 수량이 불어나지 않는다. 새 상품은 1개로 담는다.
 */
export function mergeImportedItems(
  items: CartItem[],
  imported: Omit<CartItem, "quantity">[],
): CartItem[] {
  const updated = items.map((item) => {
    const match = imported.find((other) => isSameCartItem(other, item));
    return match ? { ...match, quantity: item.quantity } : item;
  });
  const added = imported
    .filter((other) => !items.some((item) => isSameCartItem(item, other)))
    .map((item) => ({ ...item, quantity: 1 }));
  return [...added, ...updated];
}
