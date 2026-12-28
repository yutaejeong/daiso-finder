import {
  apiErrorResponse,
  getOnlyMethodNotAllowed,
  internalError,
  missingParameter,
  upstreamErrorOrNull,
} from "@/lib/apiError";
import { fetchProductById } from "@/lib/daisoProducts";
import { selStoreDisplay, selStoreStock } from "@/lib/daisoStock";
import {
  type CartImportProduct,
  type CartImportResponse,
  IMPORT_CHUNK_SIZE,
  isProductId,
} from "@/lib/mallCart";

export const dynamic = "force-dynamic";

const toNumberOrNull = (value: string | undefined) => {
  const number = parseInt(value ?? "");
  return isNaN(number) ? null : number;
};

/** 위치를 못 읽어도 상품은 담을 수 있어야 하므로 실패하면 위치만 비운다. */
async function fetchPlacement(pdNo: string, strCd: string) {
  try {
    const placement = (await selStoreDisplay({ pdNo, strCd })).data?.[0];
    return {
      stairNo: toNumberOrNull(placement?.stairNo),
      zoneNo: toNumberOrNull(placement?.zoneNo),
    };
  } catch (error) {
    console.error("진열 정보 조회 오류:", error);
    return { stairNo: null, zoneNo: null };
  }
}

/**
 * 다이소몰 장바구니에서 가져온 상품 번호들을 한 매장의 재고·진열 위치로 바꾼다.
 * `/api/products/[id]` 를 상품마다 부르면 다이소 호출이 상품당 4~5번이라 따로 둔다.
 * 재고는 한 번에, 상품 정보는 상품마다, 진열 위치는 재고가 있는 것만 조회한다.
 * 웹 UI 전용이라 OpenAPI 문서와 `/api` 목록에는 넣지 않는다.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const branchCode = searchParams.get("branchCode");
  const ids = Array.from(
    new Set((searchParams.get("ids") ?? "").split(",").filter(Boolean)),
  );

  if (!branchCode || ids.length === 0) {
    return missingParameter(
      "매장과 상품 정보가 필요합니다.",
      "The `branchCode` and `ids` query parameters are required.",
      "Retry with ?branchCode=<store code>&ids=<product number>,<product number>.",
    );
  }

  if (ids.length > IMPORT_CHUNK_SIZE || !ids.every(isProductId)) {
    return apiErrorResponse({
      status: 400,
      code: "invalid_parameter",
      error: "상품 번호 형식이 올바르지 않습니다.",
      message: `\`ids\` must be 1-${IMPORT_CHUNK_SIZE} comma-separated product numbers.`,
      hint: `Split the list into requests of at most ${IMPORT_CHUNK_SIZE} product numbers.`,
    });
  }

  try {
    const stockResponse = await selStoreStock(
      ids.map((pdNo) => ({ pdNo, strCd: branchCode })),
    );
    const stockById = new Map(
      (stockResponse.data ?? []).map((item) => [
        item.pdNo,
        toNumberOrNull(item.stck) ?? 0,
      ]),
    );

    const products = await Promise.all(
      ids.map(async (id): Promise<CartImportProduct> => {
        const stock = stockById.get(id) ?? 0;
        const [info, placement] = await Promise.all([
          fetchProductById(id),
          stock > 0
            ? fetchPlacement(id, branchCode)
            : { stairNo: null, zoneNo: null },
        ]);
        return {
          id,
          name: info?.name ?? null,
          price: info?.price ?? 0,
          image: info?.image ?? null,
          stock,
          ...placement,
        };
      }),
    );

    return Response.json({ products } satisfies CartImportResponse, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const upstream = upstreamErrorOrNull(
      error,
      "Verify the branchCode and product numbers, then retry after a short delay.",
    );
    if (upstream) return upstream;

    console.error("API 오류:", error);
    return internalError(error, "Retry the request after a short delay.");
  }
}

export const POST = getOnlyMethodNotAllowed;
export const PUT = getOnlyMethodNotAllowed;
export const PATCH = getOnlyMethodNotAllowed;
export const DELETE = getOnlyMethodNotAllowed;
