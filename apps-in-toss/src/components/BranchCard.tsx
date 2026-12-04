import { Link } from "react-router-dom";
import type { SimplifiedBranch } from "@/app/api/branches/types";
import { formatDaisoBranchName } from "@/lib/branchNames";

export function BranchCard({ branch }: { branch: SimplifiedBranch }) {
  return (
    <li>
      <Link
        to={`/branch/${encodeURIComponent(branch.code)}`}
        state={{ branch }}
        className="card ait-card-link"
      >
        <div className="card-body">
          <p className="ait-card-name">
            {formatDaisoBranchName(branch.name)}
            {branch.directlyOperated === false ? (
              <span className="ait-badge">가맹</span>
            ) : null}
          </p>
          <p className="ait-card-meta">{branch.address}</p>
          {branch.openTime && branch.closeTime ? (
            <p className="ait-card-meta">
              영업 {branch.openTime} ~ {branch.closeTime}
            </p>
          ) : null}
        </div>
      </Link>
    </li>
  );
}
