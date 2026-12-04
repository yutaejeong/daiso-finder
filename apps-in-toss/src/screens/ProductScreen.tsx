import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router-dom";
import { formatDaisoBranchName } from "@/lib/branchNames";
import { fetchBranch, fetchProductDetail } from "../api";
import { formatPrice, placeLabel } from "../components/ProductCard";
import { Status, errorMessage } from "../components/Status";
import { readProductState } from "../productState";

/**
 * 상품 화면: 고른 매장의 재고·층·구역, 그리고 근처에서 재고가 있는 매장.
 * 상품 이름·가격·이미지는 목록에서 넘겨받는다(src/productState.ts).
 */
export function ProductScreen() {
  const { code = "", id = "" } = useParams();
  const location = useLocation();
  const product = readProductState(location.state);
  const summary = product?.id === id ? product : null;

  const branch = useQuery({
    queryKey: ["branch", code],
    queryFn: ({ signal }) => fetchBranch(code, signal),
    staleTime: 60 * 60 * 1000,
  });

  const detail = useQuery({
    queryKey: ["product", id, code],
    queryFn: ({ signal }) => fetchProductDetail(id, code, signal),
    staleTime: 60 * 1000,
  });

  const branchName = branch.data
    ? formatDaisoBranchName(branch.data.name)
    : "이 매장";
  const place = detail.data
    ? placeLabel(detail.data.stairNo, detail.data.zoneNo)
    : null;

  return (
    <main className="ait-screen">
      {summary?.image ? (
        <img className="ait-product-hero" src={summary.image} alt="" />
      ) : null}
      <h1 className="ait-title">{summary?.name ?? `상품 ${id}`}</h1>
      <p className="ait-subtitle">
        {summary ? `${formatPrice(summary.price)} · ` : null}상품 번호 {id}
      </p>

      {detail.isPending ? (
        <Status title={`${branchName}의 재고를 확인하고 있어요`} />
      ) : detail.isError ? (
        <Status
          title="재고를 불러오지 못했어요"
          onRetry={() => detail.refetch()}
        >
          {errorMessage(detail.error)}
        </Status>
      ) : (
        <>
          <div className="ait-stat-grid">
            <div className="ait-stat">
              <span>{branchName} 재고</span>
              <strong>{detail.data.stock}개</strong>
            </div>
            <div className="ait-stat">
              <span>진열 위치</span>
              <strong className={place ? "ait-place" : undefined}>
                {place ?? "정보 없음"}
              </strong>
            </div>
          </div>

          {detail.data.stock === 0 ? (
            <p className="ait-notice">
              지금 {branchName}에는 재고가 없어요. 아래 근처 매장을 확인해
              보세요.
            </p>
          ) : null}

          <h2 className="ait-section-title">근처에서 재고가 있는 매장</h2>
          {detail.data.otherBranches.length === 0 ? (
            <p className="ait-muted-box">근처 매장에는 재고가 없어요.</p>
          ) : (
            <ul className="ait-list">
              {detail.data.otherBranches.map((other) => (
                <li key={other.code}>
                  <Link
                    to={`/branch/${encodeURIComponent(other.code)}/product/${encodeURIComponent(id)}`}
                    state={summary ? { product: summary } : undefined}
                    className="card ait-card-link"
                  >
                    <div className="card-body">
                      <p className="ait-card-name">
                        {formatDaisoBranchName(other.name)}
                      </p>
                      <p className="ait-card-meta">
                        재고 {other.stock}개
                        {other.distanceKm !== null
                          ? ` · ${other.distanceKm.toFixed(1)}km`
                          : null}
                      </p>
                      <p className="ait-card-meta">{other.address}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <p className="ait-footnote">
        재고와 진열 위치는 다이소몰에 공개된 정보라 매장 상황과 다를 수 있어요.
      </p>
    </main>
  );
}
