import type { SimplifiedProduct } from "@/app/api/products/types";
import { type CartItem, MAX_CART_QUANTITY, isSameCartItem } from "@/lib/cart";
import { DAISO_MALL_ORIGIN } from "@/lib/daisoMall";

/**
 * 다이소몰(온라인몰) 장바구니를 우리 장바구니로 가져오는 순수 함수들.
 *
 * 다이소몰에는 외부에 여는 로그인(OAuth)도 공유 링크도 없고, API 는 자기 출처만
 * CORS 로 허용한다. 아이디·비밀번호나 세션을 우리가 받는 방식은 쓰지 않는다. 그래서
 * 사용자의 브라우저가 이미 열어 둔 장바구니 화면에서 **상품 번호와 수량만** 받는다.
 *
 * 1. 북마크(북마클릿): 화면이 들고 있는 목록을 읽어 `/cart/import#items=` 로 넘긴다.
 *    해시는 서버로 전송되지 않는다.
 * 2. 붙여넣기: 화면에서 복사한 내용(HTML)의 링크·이미지 주소에서 상품 번호를 찾는다.
 *
 * 이름·가격·이미지는 넘겨받지 않고 번호로 다시 조회한다. 링크만 만들면 누구나 해시를
 * 채울 수 있으므로 화면에 그대로 그릴 값을 받지 않는다.
 */
export interface MallCartItem {
  productId: string;
  /** 붙여넣기로는 수량을 알 수 없다. */
  quantity: number | null;
}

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

/** 같은 상품이 택배·픽업 탭에 나뉘어 있으면 수량을 더한다. */
function mergeItems(items: MallCartItem[]): MallCartItem[] {
  const merged = new Map<string, MallCartItem>();
  for (const { productId, quantity } of items) {
    const before = merged.get(productId)?.quantity ?? null;
    merged.set(productId, {
      productId,
      quantity:
        quantity === null && before === null
          ? null
          : Math.min(MAX_CART_QUANTITY, (before ?? 0) + (quantity ?? 0)),
    });
  }
  return Array.from(merged.values());
}

/** 북마크가 넘긴 `#items=1019373x2,1031244x1`. 모르는 모양은 버린다. */
export function parseImportHash(hash: string): MallCartItem[] {
  const raw = new URLSearchParams(hash.replace(/^#/, "")).get("items") ?? "";
  return mergeItems(
    raw.split(",").flatMap((part) => {
      const match = /^(\d{5,10})x(\d{1,5})$/.exec(part);
      if (!match) return [];
      return [
        { productId: match[1], quantity: Math.max(1, Number(match[2])) },
      ];
    }),
  );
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
export function parsePastedCart(text: string, html = ""): MallCartItem[] {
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

  return mergeItems(ids.map((productId) => ({ productId, quantity: null })));
}

/**
 * 다이소몰 장바구니 화면에서 누르는 북마크의 주소(`javascript:`).
 *
 * 다이소몰은 Nuxt 2(Vue 2)라 화면 컴포넌트가 `window.$nuxt` 아래에 매달려 있고,
 * 장바구니 상품만 장바구니 번호(`spbkNo`)를 갖는다. API 를 따로 부르지 않고 화면에
 * 이미 있는 목록만 읽으며, 회원번호·배송지는 건드리지 않는다. 박스 상품은 화면의
 * 링크와 같이 묶음 번호(`grpPdNo`)를 쓴다.
 *
 * 다이소몰 화면 안에서 실행되므로 옛 브라우저도 읽을 수 있는 문법만 쓴다.
 */
export function buildImportBookmarklet(origin: string): string {
  const target = JSON.stringify(`${origin}${CART_IMPORT_PATH}#items=`);
  const code = `(function(){
if(!/(^|\\.)daisomall\\.co\\.kr$/.test(location.hostname)){alert("다이소몰 장바구니 화면에서 눌러 주세요.");return}
var seen={},out=[];
function add(i){
if(!i||!i.spbkNo||!i.pdNo||seen[i.spbkNo])return;
seen[i.spbkNo]=1;
out.push((i.spbkPkgYn==="Y"&&i.grpPdNo||i.pdNo)+"x"+(parseInt(i.spbkQy,10)||1))
}
function walk(v){
if(!v)return;
[].concat(v.spbkList||[],v.item||[]).forEach(add);
(v.$children||[]).forEach(walk)
}
walk(window.$nuxt);
if(!out.length){alert("가져올 상품을 찾지 못했어요. 다이소몰에 로그인하고 장바구니 화면을 연 다음 눌러 주세요.");return}
location.href=${target}+out.join(",")
})()`;
  return `javascript:${encodeURIComponent(code.replace(/\n/g, ""))}`;
}

export function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

/**
 * 가져온 상품을 장바구니에 합친다. 이미 있는 상품은 자리를 지키고 가격·위치를 새로
 * 쓰며, 다이소몰 수량을 알면 그 수량으로 맞춘다. 그래서 여러 번 가져와도 수량이
 * 불어나지 않는다. 수량을 모르면(붙여넣기) 있던 수량을 둔다.
 */
export function mergeImportedItems(
  items: CartItem[],
  imported: (Omit<CartItem, "quantity"> & { quantity: number | null })[],
): CartItem[] {
  const updated = items.map((item) => {
    const match = imported.find((other) => isSameCartItem(other, item));
    return match
      ? { ...match, quantity: match.quantity ?? item.quantity }
      : item;
  });
  const added = imported
    .filter((other) => !items.some((item) => isSameCartItem(item, other)))
    .map((item) => ({ ...item, quantity: item.quantity ?? 1 }));
  return [...added, ...updated];
}
