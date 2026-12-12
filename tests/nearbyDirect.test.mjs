import assert from "node:assert/strict";
import { test } from "node:test";
import {
  emptyNearbyReason,
  formatDistance,
  haversineKm,
  nearbySearchParams,
  pickNearbyDirectBranches,
} from "@/lib/nearbyDirect";

const store = (code, lat, lng, directlyOperated) => ({
  code,
  name: `${code}점`,
  lat,
  lng,
  address: "서울특별시 강남구",
  openTime: "10:00",
  closeTime: "22:00",
  directlyOperated,
});

test("haversine distance is roughly right", () => {
  // 강남역 ↔ 명동 약 8km
  const km = haversineKm(
    { lat: 37.4979, lng: 127.0276 },
    { lat: 37.5636, lng: 126.9827 },
  );
  assert.ok(km > 7.5 && km < 9, String(km));
});

test("only directly operated stores are suggested, nearest first, without the origin", () => {
  const origin = store("41247", 37.5, 127.0, false);
  const picked = pickNearbyDirectBranches(origin, [
    origin,
    store("40001", 37.5001, 127.0, false),
    store("10003", 37.53, 127.0, true),
    store("10001", 37.51, 127.0, true),
    store("10002", 37.52, 127.0, true),
    store("10004", 37.54, 127.0, true),
  ]);
  assert.deepEqual(
    picked.map((p) => p.branch.code),
    ["10001", "10002", "10003"],
  );
  assert.ok(picked[0].distanceKm > 1 && picked[0].distanceKm < 1.3);
});

test("stores without coordinates never get a location search", () => {
  // 다이소 데이터에는 좌표가 0,0 인 매장이 있다(롯데마트시화점).
  assert.equal(nearbySearchParams(store("71087", 0, 0, false)), null);
  const params = nearbySearchParams(store("41247", 36.11, 128.18, false));
  assert.equal(params.get("curLttd"), "36.11");
  assert.equal(params.get("curLitd"), "128.18");
  assert.equal(params.get("keyword"), null);
});

test("distances read naturally", () => {
  assert.equal(formatDistance(0.42), "420m");
  assert.equal(formatDistance(3.456), "3.5km");
});

test("franchise stores always get nearby direct stores", () => {
  assert.equal(
    emptyNearbyReason({ directlyOperated: false, scanned: 0 }),
    "no_stock_data",
  );
  assert.equal(emptyNearbyReason({ directlyOperated: false }), "no_stock_data");
});

test("direct stores get nearby stores when the product exists but is out of stock here", () => {
  // 손난로처럼 다이소몰에 상품은 있는데 이 매장 재고가 0인 경우
  assert.equal(
    emptyNearbyReason({ directlyOperated: true, scanned: 24 }),
    "not_in_store",
  );
  // 이 필드가 없던 시절의 매장 캐시는 직영점처럼 다룬다.
  assert.equal(
    emptyNearbyReason({ directlyOperated: undefined, scanned: 3 }),
    "not_in_store",
  );
});

test("no nearby stores when the keyword matches nothing anywhere", () => {
  // 훑은 상품이 0개면 다른 매장에서 찾아도 0건이다.
  assert.equal(emptyNearbyReason({ directlyOperated: true, scanned: 0 }), null);
});

test("a restored result without a scan count still offers nearby stores", () => {
  assert.equal(emptyNearbyReason({ directlyOperated: true }), "unknown");
});
