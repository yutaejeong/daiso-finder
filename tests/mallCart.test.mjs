import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import {
  buildImportBookmarklet,
  chunk,
  isProductId,
  mergeImportedItems,
  parseImportHash,
  parsePastedCart,
} from "@/lib/mallCart";
import { GET } from "@/app/api/cart-import/route";
import { resetPreAuthCache } from "@/lib/daisoStock";

/** 다이소몰 화면을 흉내 낸 전역에서 북마크를 누른다. */
function runBookmarklet($nuxt, hostname = "www.daisomall.co.kr") {
  const alerts = [];
  const location = { hostname, href: "" };
  const code = decodeURIComponent(
    buildImportBookmarklet("https://www.daiso-finder.kr").replace(
      /^javascript:/,
      "",
    ),
  );
  vm.runInNewContext(code, {
    location,
    alert: (message) => alerts.push(message),
    window: { $nuxt },
  });
  return { href: location.href, alerts };
}

const row = (spbkNo, pdNo, spbkQy, extra = {}) => ({
  spbkNo,
  pdNo,
  spbkQy,
  ...extra,
});

test("the bookmarklet hands over only product numbers and quantities", () => {
  const shared = row(1, "1019373", 2, { exhPdNm: "이름", mbMngNo: "M1" });
  const { href, alerts } = runBookmarklet({
    $children: [
      {
        spbkList: [shared, row(2, "1031244", "3")],
        // 같은 줄이 목록과 상품 컴포넌트 양쪽에 있어도 한 번만 센다.
        $children: [{ item: shared, $children: [] }],
      },
      // 추천 상품에는 장바구니 번호가 없다.
      { item: { pdNo: "9999999" } },
    ],
  });
  assert.deepEqual(alerts, []);
  assert.equal(
    href,
    "https://www.daiso-finder.kr/cart/import#items=1019373x2,1031244x3",
  );
  assert.deepEqual(parseImportHash(new URL(href).hash), [
    { productId: "1019373", quantity: 2 },
    { productId: "1031244", quantity: 3 },
  ]);
});

test("a box product uses the number its cart link uses", () => {
  const { href } = runBookmarklet({
    spbkList: [
      row(1, "1000001", 12, { spbkPkgYn: "Y", grpPdNo: "1019373" }),
    ],
  });
  assert.match(href, /#items=1019373x12$/);
});

test("the bookmarklet explains itself instead of navigating", () => {
  for (const result of [
    runBookmarklet({ $children: [] }),
    runBookmarklet(undefined),
    runBookmarklet({ spbkList: [row(1, "1019373", 1)] }, "daisomall.co.kr.evil.test"),
  ]) {
    assert.equal(result.href, "");
    assert.equal(result.alerts.length, 1);
  }
});

test("the hash is parsed defensively", () => {
  assert.deepEqual(parseImportHash(""), []);
  assert.deepEqual(parseImportHash("#other=1"), []);
  assert.deepEqual(
    parseImportHash("#items=1019373x1,<b>x1,12x1,1031244,1019373x2,1031244x0"),
    [
      // 택배·픽업 탭에 나뉜 같은 상품은 더한다.
      { productId: "1019373", quantity: 3 },
      { productId: "1031244", quantity: 1 },
    ],
  );
  assert.equal(parseImportHash("#items=1019373x99999")[0].quantity, 99);
});

const ids = (items) => items.map(({ productId }) => productId);
const image = (id) =>
  `<img src="https://cdn.daisomall.co.kr/file/PD/20231130/2lhAobMpY0XbJQJ2Xc1J${id}_00_002lhAobMpY0XbJQJ2Xc1J.jpg/dims/resize/300">`;

test("a PC paste keeps the cart rows and drops recommendations", () => {
  const html = `
    <a href="https://www.daisomall.co.kr/pd/pdr/SCR_PDR_0001?pdNo=1019373&amp;dlvChip=01">${image("1019373")}</a>
    <a href="https://www.daisomall.co.kr/pd/pdr/SCR_PDR_0001?dlvChip=01&amp;pdNo=1031244">이름</a>
    <a href="https://www.daisomall.co.kr/pd/pdr/SCR_PDR_0001?pdNo=1055555">${image("1055555")}</a>`;
  assert.deepEqual(parsePastedCart("이름 2,000원", html), [
    { productId: "1019373", quantity: null },
    { productId: "1031244", quantity: null },
  ]);
});

test("a mobile paste falls back to the product images", () => {
  const html = `
    <a href="https://prdm.daisomall.co.kr/or/orc/SCR_ORC_0001">${image("1019373")}</a>
    <a href="https://prdm.daisomall.co.kr/pd/pdl/SCR_PDL_0001?pdNo=1055555">${image("1055555")}</a>`;
  assert.deepEqual(ids(parsePastedCart("", html)), ["1019373"]);
});

test("product links and bare product numbers work as plain text", () => {
  assert.deepEqual(
    ids(
      parsePastedCart(
        "https://www.daisomall.co.kr/pd/pdr/SCR_PDR_0001?pdNo=1019373\nhttps://prdm.daisomall.co.kr/pd/pdl/SCR_PDL_0001?pdNo=1031244&recmYn=N",
      ),
    ),
    ["1019373", "1031244"],
  );
  assert.deepEqual(ids(parsePastedCart("1019373, 1031244 1019373")), [
    "1019373",
    "1031244",
  ]);
  assert.deepEqual(parsePastedCart("수납함 2,000원 2026-12-29 01012345678"), []);
});

const cartItem = (productId, quantity, extra = {}) => ({
  productId,
  branchCode: "A",
  branchName: "A점",
  name: productId,
  price: 1000,
  image: null,
  stairNo: 1,
  zoneNo: 1,
  quantity,
  ...extra,
});

test("importing twice does not pile up quantities", () => {
  const cart = [
    cartItem("1", 5),
    cartItem("2", 4),
    cartItem("1", 7, { branchCode: "B" }),
  ];
  const imported = [
    cartItem("3", null),
    cartItem("1", 2, { price: 2000 }),
    cartItem("2", null),
  ];
  const once = mergeImportedItems(cart, imported);
  assert.deepEqual(
    once.map((item) => [item.branchCode, item.productId, item.quantity]),
    [
      ["A", "3", 1],
      ["A", "1", 2],
      ["A", "2", 4],
      ["B", "1", 7],
    ],
  );
  assert.equal(once[1].price, 2000);
  assert.deepEqual(mergeImportedItems(once, imported), once);
});

test("helpers", () => {
  assert.deepEqual(chunk([1, 2, 3], 2), [[1, 2], [3]]);
  assert.deepEqual(chunk([], 2), []);
  assert.equal(isProductId("021903709"), true);
  assert.equal(isProductId("1019373x"), false);
});

const request = (query) =>
  new Request(`https://www.daiso-finder.kr/api/cart-import?${query}`);

test("the route rejects bad input before calling Daiso", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", () => {
    throw new Error("must not be called");
  });
  const cases = [
    ["ids=1019373", "missing_parameter"],
    ["branchCode=10224&ids=", "missing_parameter"],
    ["branchCode=10224&ids=abc", "invalid_parameter"],
    [
      `branchCode=10224&ids=${Array.from({ length: 11 }, (_, i) => 1000000 + i)}`,
      "invalid_parameter",
    ],
  ];
  for (const [query, code] of cases) {
    const response = await GET(request(query));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, code);
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("the route asks for a shelf only when the store has stock", async (t) => {
  resetPreAuthCache();
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push(pathname);
    if (pathname === "/auth/request")
      return new Response("jwt", { headers: { "x-dm-uid": "uid" } });
    if (pathname === "/pd/pdh/selStrPkupStck")
      return Response.json({
        data: [{ pdNo: "1019373", strCd: "10224", stck: "4" }],
      });
    if (pathname === "/pdo/selIntPdStDispInfo")
      return Response.json({ data: [{ stairNo: "-1", zoneNo: "12" }] });
    return Response.json({
      data:
        body.pdNo === "1019373"
          ? { pdNo: body.pdNo, pdNm: "이름표", pdPrc: "1000" }
          : null,
    });
  });

  const response = await GET(
    request("branchCode=10224&ids=1019373,1031244,1019373"),
  );
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).products, [
    {
      id: "1019373",
      name: "이름표",
      price: 1000,
      image: null,
      stock: 4,
      stairNo: -1,
      zoneNo: 12,
    },
    {
      id: "1031244",
      name: null,
      price: 0,
      image: null,
      stock: 0,
      stairNo: null,
      zoneNo: null,
    },
  ]);
  assert.equal(
    calls.filter((path) => path === "/pdo/selIntPdStDispInfo").length,
    1,
  );
  resetPreAuthCache();
});
