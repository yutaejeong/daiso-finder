import { Link } from "react-router-dom";
import type { ProductSummary } from "../productState";

export function formatPrice(price: number) {
  return `${price.toLocaleString("ko-KR")}원`;
}

/** 진열 위치 문구. 웹과 같이 음수 층은 지하로, 위치는 "구역" 으로 쓴다. */
export function placeLabel(stairNo: number | null, zoneNo: number | null) {
  if (!stairNo && !zoneNo) return null;
  const parts = [];
  if (stairNo) parts.push(stairNo < 0 ? `지하${-stairNo}층` : `${stairNo}층`);
  if (zoneNo) parts.push(`${zoneNo}구역`);
  return parts.join(" ");
}

export function ProductCard({
  branchCode,
  product,
  stock,
  stairNo,
  zoneNo,
}: {
  branchCode: string;
  product: ProductSummary;
  stock?: number;
  stairNo?: number | null;
  zoneNo?: number | null;
}) {
  const place = placeLabel(stairNo ?? null, zoneNo ?? null);
  return (
    <li>
      <Link
        to={`/branch/${encodeURIComponent(branchCode)}/product/${encodeURIComponent(product.id)}`}
        state={{ product }}
        className="card ait-card-link"
      >
        <div className="card-body ait-card-row">
          {product.image ? (
            <img
              className="ait-thumb"
              src={product.image}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ) : (
            <span className="ait-thumb" aria-hidden />
          )}
          <div>
            <p className="ait-card-name">{product.name}</p>
            <p className="ait-price">{formatPrice(product.price)}</p>
            {typeof stock === "number" || place ? (
              <p className="ait-card-meta">
                {typeof stock === "number" ? `재고 ${stock}개` : null}
                {typeof stock === "number" && place ? " · " : null}
                {place ? <span className="ait-place">{place}</span> : null}
              </p>
            ) : null}
          </div>
        </div>
      </Link>
    </li>
  );
}
