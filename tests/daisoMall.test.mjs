import assert from "node:assert/strict";
import { test } from "node:test";
import { daisoMallProductUrl, daisoMallSearchUrl } from "@/lib/daisoMall";

test("daisoMallProductUrl points at the Daiso Mall product page", () => {
  assert.equal(
    daisoMallProductUrl("1045163"),
    "https://www.daisomall.co.kr/pd/pdr/SCR_PDR_0001?pdNo=1045163",
  );
});

test("daisoMallSearchUrl encodes and trims the keyword", () => {
  const url = new URL(daisoMallSearchUrl("  손 난로 & 핫팩 "));
  assert.equal(url.origin, "https://www.daisomall.co.kr");
  assert.equal(url.pathname, "/ds/dst/SCR_DST_0015");
  assert.equal(url.searchParams.get("searchTerm"), "손 난로 & 핫팩");
});
