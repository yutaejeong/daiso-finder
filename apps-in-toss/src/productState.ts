/**
 * 상품 화면으로 넘기는 상품 요약. 공개 API 의 상품 상세 응답에는 이름·가격·
 * 이미지가 없어서, 목록에서 고른 상품의 값을 라우터 state 로 넘겨 쓴다.
 * 딥링크로 바로 열면 state 가 없으므로 화면은 상품 번호만으로도 동작해야 한다.
 */
export interface ProductSummary {
  id: string;
  name: string;
  price: number;
  image: string | null;
}

export function readProductState(state: unknown): ProductSummary | null {
  const product = (state as { product?: unknown } | null)?.product;
  if (!product || typeof product !== "object") return null;
  const p = product as Record<string, unknown>;
  if (
    typeof p.id !== "string" ||
    typeof p.name !== "string" ||
    typeof p.price !== "number"
  ) {
    return null;
  }
  return {
    id: p.id,
    name: p.name,
    price: p.price,
    image: typeof p.image === "string" ? p.image : null,
  };
}
